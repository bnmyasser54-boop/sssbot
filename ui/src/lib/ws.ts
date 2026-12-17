import type { ClientMsg, ServerMsg } from '@shared/protocol';
import { ENGINE_DEFAULT_PORT, ENGINE_WS_PATH } from '@shared/protocol';
import { useStore } from '../state/store';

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

function dispatch(msg: ServerMsg): void {
  const s = useStore.getState();
  switch (msg.type) {
    case 'hello.ok':
      s.hydrate(msg);
      break;
    case 'account.added':
    case 'account.updated':
      s.upsertAccount(msg.account);
      break;
    case 'account.removed':
      s.removeAccountLocal(msg.id);
      break;
    case 'account.log':
      s.pushLog(msg.id, msg.entry);
      break;
    case 'logs.cleared':
      s.clearLogsLocal(msg.id);
      break;
    case 'error':
      console.warn('[engine]', msg.message);
      break;
  }
}

export function connectEngine(): void {
  if (started) return;
  started = true;
  open();
}

function open(): void {
  const url = resolveUrl();
  let ws: WebSocket;
  try {
    ws = new WebSocket(url);
  } catch {
    scheduleReconnect();
    return;
  }
  socket = ws;

  ws.onopen = () => {
    retries = 0;
    useStore.getState().setConn('connecting');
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

  ws.onerror = () => {
    ws.close();
  };
}

function scheduleReconnect(): void {
  const s = useStore.getState();
  const first = retries === 0;
  retries += 1;
  s.setConn(first ? 'offline' : 'connecting');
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
