// Silkroad Hub — shared protocol between UI and Engine
// Both sides import this file so message shapes can never drift apart.

export type SessionState =
  | 'stopped'
  | 'launching'
  | 'connecting'
  | 'authenticating'
  | 'ingame'
  | 'error';

export interface AccountStats {
  charName: string;
  level: number;
  exp: number;
  expNeeded: number;
  gold: number;
  kills: number;
  uptimeSec: number;
  location: string;
}

export interface Account {
  id: string;
  /** display name — also used as the tab title */
  name: string;
  username: string;
  server: string;
  state: SessionState;
  stats: AccountStats;
  lastError?: string;
  createdAt: number;
}

export type LogLevel = 'info' | 'success' | 'warn' | 'error' | 'game';

export interface LogEntry {
  id: number;
  t: number;
  level: LogLevel;
  msg: string;
}

/* ----------------------------- client → engine ---------------------------- */

export type ClientMsg =
  | { type: 'hello'; token?: string }
  | { type: 'account.add'; name: string; username: string; password: string; server: string }
  | { type: 'account.remove'; id: string }
  | { type: 'account.start'; id: string }
  | { type: 'account.stop'; id: string }
  | { type: 'hub.startAll' }
  | { type: 'hub.stopAll' }
  | { type: 'logs.clear'; id: string };

/* ----------------------------- engine → client ---------------------------- */

export type ServerMsg =
  | { type: 'hello.ok'; engine: string; demo: boolean; accounts: Account[] }
  | { type: 'account.added'; account: Account }
  | { type: 'account.updated'; account: Account }
  | { type: 'account.removed'; id: string }
  | { type: 'account.log'; id: string; entry: LogEntry }
  | { type: 'logs.cleared'; id: string }
  | { type: 'error'; message: string };

export const ENGINE_WS_PATH = '/engine';
export const ENGINE_DEFAULT_PORT = 4789;
