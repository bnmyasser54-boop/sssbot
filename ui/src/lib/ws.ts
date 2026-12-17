import type { ClientMsg, ServerMsg } from '@shared/protocol';
import { ENGINE_DEFAULT_PORT, ENGINE_WS_PATH } from '@shared/protocol';

type Listener = (msg: ServerMsg) => void;

const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let retries = 0;
let started = false;

function resolveUrl(): string {
  // Inside Tauri the engine runs on loopback; in the browser (dev/preview)
  // we go through a relative path so the dev server can proxy it.
  const w = window as unknown as { __TAURI_INTERNALS__?: unknown };
  if (w.__TAURI_INTERNALS__) {
    return `ws://127.0.0.1:${ENGINE_DEFAULT_PORT}${ENGINE_WS_PATH}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${ENGINE_WS_PATH}`;
}

/** Subscribe to engine messages. Returns an unsubscribe function. */
export function onEngineMessage(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function dispatch(msg: ServerMsg): void {
  for (const cb of listeners) {
    try {
      cb(msg);
    } catch (err) {
      console.error('[ws] listener error', err);
    }
  }
}

export function connectEngine(): void {
  if (started) return;
  started = true;
  open();
}

function open(): void {
  let ws: WebSocket;
  try {
    ws = new WebSocket(resolveUrl());
  } catch {
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    retries = 0;
    ws.send(JSON.stringify({ type: 'hello' } satisfies ClientMsg));
  };

  ws.onmessage = (ev) => {
    try {
      dispatch(JSON.parse(String(ev.data)) as ServerMsg);
    } catch (err) {
      console.error('[ws] bad message', err);
    }
  };

  ws.onclose = () => {
    if (socket === ws) socket = null;
    scheduleReconnect();
  };

  ws.onerror = () => ws.close();
}

function scheduleReconnect(): void {
  const first = retries === 0;
  retries += 1;
  if (first) dispatch({ type: 'error', message: 'Engine connection lost — retrying…' });
  const delay = Math.min(500 + retries * 700, 5000);
  setTimeout(open, delay);
}

export function send(msg: ClientMsg): void {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(msg));
  } else {
    console.warn('[ws] not connected — message dropped', msg.type);
  }
}
