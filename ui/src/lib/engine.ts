// Bridge between the engine wire protocol (shared/protocol.ts) and the
// reference UI's richer Account model. Engine is the source of truth for
// session state, stats and logs; everything else is UI-side dressing.
import type { Account as EngineAccount, SessionState } from '@shared/protocol';
import type { Account, LogLevel, Stats } from '../types';
import type { LogLevel as EngineLogLevel } from '@shared/protocol';
import { createAccount, generateCharacters, seedChat } from '../data/mock';

export interface MappedState {
  connection: Account['connection'];
  bot: Account['bot'];
  loginStep: number;
  activity: string;
  online: boolean;
}

export function mapConnection(state: SessionState): MappedState {
  switch (state) {
    case 'launching':
      return { connection: 'connecting', bot: 'stopped', loginStep: 0, activity: 'Launching client…', online: false };
    case 'connecting':
      return { connection: 'connecting', bot: 'stopped', loginStep: 1, activity: 'Connecting to gateway…', online: false };
    case 'authenticating':
      return { connection: 'connecting', bot: 'stopped', loginStep: 3, activity: 'Authenticating…', online: false };
    case 'ingame':
      return { connection: 'online', bot: 'running', loginStep: 4, activity: 'Entering world…', online: true };
    case 'error':
      return { connection: 'offline', bot: 'stopped', loginStep: 0, activity: 'Connection error', online: false };
    default:
      return { connection: 'offline', bot: 'stopped', loginStep: 0, activity: 'Offline', online: false };
  }
}

export function mapLogLevel(level: EngineLogLevel): LogLevel {
  switch (level) {
    case 'warn':
      return 'warning';
    case 'error':
      return 'error';
    default:
      return 'normal';
  }
}

/** Build the UI-side account skeleton for a freshly added engine account. */
export function fromEngineAccount(acc: EngineAccount): Account {
  const mapped = mapConnection(acc.state);
  const ui = createAccount({
    id: acc.id,
    username: acc.username,
    server: acc.server,
    gateway: 'Gateway 1',
    client: 'Rigid (iSRO 2015)',
    connection: mapped.connection,
    bot: mapped.bot,
    region: 'Jangan',
    gold: acc.stats.gold,
    activity: mapped.activity,
    logs: [],
  });
  ui.loginStep = mapped.loginStep;
  ui.stats = deriveStats(ui.stats, acc.stats);
  return ui;
}

/** Engine counters → the statistics shape the Statistics page renders. */
export function deriveStats(prev: Stats, s: EngineAccount['stats']): Stats {
  const seconds = s.uptimeSec;
  const perHour = (v: number) => (seconds > 0 ? Math.round((v / seconds) * 3600) : 0);
  return {
    ...prev,
    kills: s.kills,
    goldGained: s.gold,
    expGained: s.exp,
    seconds,
    expPerHour: perHour(s.exp),
    goldPerHour: perHour(s.gold),
    killsPerHour: perHour(s.kills),
  };
}

/**
 * Characters/chat appear the first time the session reaches the world —
 * mirroring how the reference app materialises them after login.
 */
export function enterWorldPatch(fresh: Account, acc: EngineAccount): Partial<Account> {
  const patch: Partial<Account> = {};
  const characters = fresh.characters.length ? fresh.characters : generateCharacters(fresh.username || acc.name);
  patch.characters = characters;
  patch.activeCharacterId = fresh.activeCharacterId ?? characters[0]?.id ?? null;

  const main = characters.find((c) => c.id === patch.activeCharacterId) ?? characters[0];
  if (main) {
    // Keep the character level in sync with the engine's live level.
    patch.characters = characters.map((c) => (c.id === main.id ? { ...c, level: acc.stats.level } : c));
    if (!fresh.chat.length) patch.chat = seedChat(main.name, main.name);
  }
  patch.activity = `Idle in ${fresh.training.region}`;
  return patch;
}
