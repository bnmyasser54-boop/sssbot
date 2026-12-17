import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMsg, ServerMsg } from '../../shared/protocol.js';
import { ENGINE_DEFAULT_PORT } from '../../shared/protocol.js';
import { SessionManager } from './session/SessionManager.js';

/**
 * Silkroad Hub engine — the single source of truth for every account session.
 * Phase 1 runs MockSession (demo simulation); Phase 2 plugs the injected
 * client transport in behind the same Session interface.
 */
export class Server {
  private readonly wss: WebSocketServer;
  private readonly manager: SessionManager;
  private readonly clients = new Set<WebSocket>();

  constructor(private readonly port: number = ENGINE_DEFAULT_PORT) {
    this.wss = new WebSocketServer({ port, host: '127.0.0.1' });
    this.manager = new SessionManager((msg) => this.broadcast(msg));
  }

  start(): void {
    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      console.log(`[engine] client connected (${this.clients.size} online)`);

      ws.send(JSON.stringify(this.manager.hello()));

      ws.on('message', (raw) => {
        let msg: ClientMsg;
        try {
          msg = JSON.parse(String(raw)) as ClientMsg;
        } catch {
          this.send(ws, { type: 'error', message: 'Malformed message' });
          return;
        }
        try {
          this.dispatch(ws, msg);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error('[engine] handler error:', message);
          this.send(ws, { type: 'error', message });
        }
      });

      ws.on('close', () => {
        this.clients.delete(ws);
        console.log(`[engine] client disconnected (${this.clients.size} online)`);
      });
      ws.on('error', () => this.clients.delete(ws));
    });

    const cfg = this.manager.getConfig();
    console.log(`[engine] Silkroad Hub engine listening on ws://127.0.0.1:${this.port}/engine`);
    console.log(
      `[engine] mode: ${cfg.mode === 'injected' ? `INJECTED (client: ${cfg.gamePath || 'no path set'})` : 'DEMO (mock sessions)'}`,
    );
  }

  private dispatch(ws: WebSocket, msg: ClientMsg): void {
    switch (msg.type) {
      case 'hello':
        this.send(ws, this.manager.hello());
        break;
      case 'account.add':
        this.manager.add(msg);
        break;
      case 'account.remove':
        this.manager.remove(msg.id);
        break;
      case 'account.start':
        this.manager.start(msg.id);
        break;
      case 'account.stop':
        this.manager.stop(msg.id);
        break;
      case 'hub.startAll':
        this.manager.startAll();
        break;
      case 'hub.stopAll':
        this.manager.stopAll();
        break;
      case 'logs.clear':
        this.manager.clearLogs(msg.id);
        break;
      case 'config.get':
        this.send(ws, { type: 'config', config: this.manager.getConfig() });
        break;
      case 'config.set':
        this.manager.setConfig(msg.patch);
        break;
      case 'account.settings':
        this.manager.setSettings(msg.id, msg.settings);
        break;
      default:
        this.send(ws, { type: 'error', message: `Unknown message type` });
    }
  }

  private send(ws: WebSocket, msg: ServerMsg): void {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  private broadcast(msg: ServerMsg): void {
    const data = JSON.stringify(msg);
    for (const ws of this.clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    }
  }
}
