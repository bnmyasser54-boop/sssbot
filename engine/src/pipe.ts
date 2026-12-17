import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import os from 'node:os';

/**
 * The DLL inside the game connects OUT to a well-known named pipe; the engine
 * listens. One hub per engine process; each connection announces its game PID
 * in a HELLO frame and is routed to the InjectedSession that launched it.
 *
 * Frame: [u32 payloadLen][u8 type][payload]  (same wire format both ways)
 *   dll → engine: 1 HELLO {u32 pid}, 2 C2S, 3 S2C, 4 EVENT
 *   engine → dll: 0x10 SEND, 0x11 PING, 0x12 PONG
 */

export const MSG_HELLO = 1;
export const MSG_C2S = 2;
export const MSG_S2C = 3;
export const MSG_EVENT = 4;
export const MSG_SEND_CMD = 0x10;
export const MSG_PING = 0x11;
export const MSG_PONG = 0x12;

export interface PipeSessionHandlers {
  onData(type: number, payload: Buffer): void;
  onClose(): void;
  /** Fired when the DLL's HELLO was routed to this session (attach confirmed). */
  onHello?: () => void;
}

let cachedPipePath: string | undefined;

export function defaultPipePath(): string {
  // External override (tests) still wins.
  if (process.env.SILKHUB_PIPE) return process.env.SILKHUB_PIPE;
  if (cachedPipePath) return cachedPipePath;
  // Unique per engine process: Windows pipe names are machine-global, so a
  // stale engine or a stale game's DLL from a previous run must never hijack
  // this session's connection. Deliberately NOT written into process.env —
  // mutating env in bun on Windows corrupts the child-process environment
  // block (spawn produced zero output). The name travels via argv instead.
  cachedPipePath = process.platform === 'win32'
    ? `\\\\.\\pipe\\silkroad-hub-${process.pid}`
    : path.join(os.tmpdir(), `silkroad-hub-${process.pid}.sock`);
  return cachedPipePath;
}

/** Same value defaultPipePath() resolves to — for spawn argv etc. */
export function getPipePath(): string {
  return defaultPipePath();
}

export function encodeFrame(type: number, payload: Buffer = Buffer.alloc(0)): Buffer {
  const frame = Buffer.alloc(5 + payload.length);
  frame.writeUInt32LE(payload.length, 0);
  frame[4] = type;
  payload.copy(frame, 5);
  return frame;
}

export class PipeHub {
  private server?: net.Server;
  private readonly waiters = new Map<number, PipeSessionHandlers>();
  private readonly sockets = new Map<number, net.Socket>();
  private readonly pending = new Map<number, net.Socket>(); // HELLO'd before the session registered
  private listening = false;

  constructor(readonly pipePath: string = defaultPipePath()) {}

  /** Start listening (idempotent). Windows named pipe / unix socket fallback. */
  ensureListening(): Promise<void> {
    if (this.listening) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (process.platform !== 'win32') {
        // stale socket file from a previous run would block listen()
        try {
          if (fs.existsSync(this.pipePath)) fs.unlinkSync(this.pipePath);
        } catch {
          /* ignore */
        }
      }
      const server = net.createServer((socket) => this.onConnection(socket));
      server.once('error', (err) => {
        if (!this.listening) reject(err);
      });
      server.listen(this.pipePath, () => {
        this.server = server;
        this.listening = true;
        console.log(`[engine] pipe hub listening on ${this.pipePath}`);
        resolve();
      });
    });
  }

  /**
   * Route a game process' pipe to `handlers`. Returns a detach function.
   * A reconnect from the same PID replaces the previous socket.
   */
  attach(pid: number, handlers: PipeSessionHandlers): () => void {
    this.waiters.set(pid, handlers);
    const queued = this.pending.get(pid);
    if (queued) {
      this.pending.delete(pid);
      this.bindSocket(pid, queued, handlers);
    }
    return () => {
      if (this.waiters.get(pid) === handlers) this.waiters.delete(pid);
      const sock = this.sockets.get(pid);
      if (sock && this.waiters.get(pid) === undefined) {
        this.sockets.delete(pid);
        sock.destroy();
      }
    };
  }

  send(pid: number, type: number, payload?: Buffer): boolean {
    const sock = this.sockets.get(pid);
    if (!sock || sock.destroyed) return false;
    return sock.write(encodeFrame(type, payload));
  }

  close(): void {
    for (const sock of this.sockets.values()) sock.destroy();
    this.sockets.clear();
    this.server?.close();
  }

  /* ------------------------------ internals ------------------------------ */

  private onConnection(socket: net.Socket): void {
    let buf = Buffer.alloc(0);
    let pid: number | undefined;

    const fail = () => {
      socket.destroy();
    };

    socket.on('data', (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (buf.length < 5) return;
        const plen = buf.readUInt32LE(0);
        if (plen > 1 << 20) return fail();
        if (buf.length < 5 + plen) return;
        const type = buf[4];
        const payload = buf.subarray(5, 5 + plen);
        buf = buf.subarray(5 + plen);

        if (pid === undefined) {
          if (type !== MSG_HELLO || payload.length < 4) return fail();
          pid = payload.readUInt32LE(0);
          const waiter = this.waiters.get(pid);
          console.log(`[engine] pipe HELLO: game pid ${pid} ${waiter ? '-> session attached' : '-> no session yet (held)'}`);
          if (waiter) this.bindSocket(pid, socket, waiter);
          else {
            // Session not registered yet — hold the socket briefly.
            this.pending.set(pid, socket);
          }
          continue;
        }

        const handlers = this.waiters.get(pid);
        if (handlers) handlers.onData(type, Buffer.from(payload));
      }
    });

    const onClose = () => {
      if (pid !== undefined) {
        if (this.sockets.get(pid) === socket) this.sockets.delete(pid);
        if (this.pending.get(pid) === socket) this.pending.delete(pid);
        const handlers = this.waiters.get(pid);
        if (handlers && this.sockets.get(pid) === undefined) handlers.onClose();
      }
    };
    socket.on('close', onClose);
    socket.on('error', onClose);
  }

  private bindSocket(pid: number, socket: net.Socket, handlers: PipeSessionHandlers): void {
    const prev = this.sockets.get(pid);
    if (prev && prev !== socket) prev.destroy();
    this.sockets.set(pid, socket);
    handlers.onHello?.();
  }
}

let shared: PipeHub | undefined;
export function getHub(): PipeHub {
  if (!shared) shared = new PipeHub();
  return shared;
}
