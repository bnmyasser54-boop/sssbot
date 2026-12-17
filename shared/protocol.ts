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

export interface Threshold {
  enabled: boolean;
  value: number;
}

/** Per-account bot settings — UI (source of truth for editing) → engine (brain). */
export interface AccountSettings {
  training?: { x?: number; y?: number; radius?: number; region?: string };
  protection?: { hpPotion?: Threshold; mpPotion?: Threshold; deadDelay?: number };
}

export interface Account {
  id: string;
  /** display name — also used as the tab title */
  name: string;
  username: string;
  /** stored for gateway auto-login (personal-use tool, local file only) */
  password?: string;
  server: string;
  state: SessionState;
  stats: AccountStats;
  settings?: AccountSettings;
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

/** Engine configuration — demo simulation vs real injected client. */
export type EngineConfig = {
  mode: 'demo' | 'injected';
  /** Absolute path to the Silkroad client executable (injected mode). */
  gamePath: string;
  /** Optional override for injector.exe (defaults to next to the engine). */
  injectorPath: string;
  /** Diagnostic: 'plain' launches the game without any injection. */
  launchMode?: 'inject' | 'plain';
  /** Diagnostic: load silkroad_inject.dll but skip the winsock hooks. */
  noHooks?: boolean;
};

export type ClientMsg =
  | { type: 'hello'; token?: string }
  | { type: 'account.add'; name: string; username: string; password: string; server: string }
  | { type: 'account.remove'; id: string }
  | { type: 'account.start'; id: string }
  | { type: 'account.stop'; id: string }
  | { type: 'hub.startAll' }
  | { type: 'hub.stopAll' }
  | { type: 'logs.clear'; id: string }
  | { type: 'config.get' }
  | { type: 'config.set'; patch: Partial<EngineConfig> }
  | { type: 'account.settings'; id: string; settings: AccountSettings };

/* ----------------------------- engine → client ---------------------------- */

export type ServerMsg =
  | { type: 'hello.ok'; engine: string; demo: boolean; accounts: Account[]; config?: EngineConfig }
  | { type: 'account.added'; account: Account }
  | { type: 'account.updated'; account: Account }
  | { type: 'account.removed'; id: string }
  | { type: 'account.log'; id: string; entry: LogEntry }
  | { type: 'logs.cleared'; id: string }
  | { type: 'config'; config: EngineConfig }
  | { type: 'error'; message: string };

export const ENGINE_WS_PATH = '/engine';
export const ENGINE_DEFAULT_PORT = 4789;
