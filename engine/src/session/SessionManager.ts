import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import type { AccountSettings,
  Account,
  ClientMsg,
  EngineConfig,
  LogLevel,
  LogEntry,
  ServerMsg,
} from '../../../shared/protocol.js';
import { loadConfig, saveConfig } from '../config.js';
import { ACCOUNTS_FILE, DATA_DIR } from '../paths.js';
import { InjectedSession } from './InjectedSession.js';
import { MockSession } from './MockSession.js';

const ENGINE_VERSION = '0.1.0-phase2';
const LOG_CAP = 500;

type AddMsg = Extract<ClientMsg, { type: 'account.add' }>;

/** Both session kinds expose this surface. */
type AnySession = MockSession | InjectedSession;

interface PersistedState {
  version: number;
  accounts: Account[];
}

/**
 * Owns every account, its session and its log stream. Instance-based on
 * purpose: N accounts live side by side inside one process (unlike the old
 * static-singleton design that forced one window per account).
 */
export class SessionManager {
  private readonly accounts = new Map<string, Account>();
  private readonly order: string[] = [];
  private readonly sessions = new Map<string, AnySession>();
  private readonly logs = new Map<string, LogEntry[]>();
  private logSeq = 1;

  constructor(private readonly emit: (msg: ServerMsg) => void) {
    this.load();
  }

  hello(): ServerMsg {
    const config = loadConfig();
    return {
      type: 'hello.ok',
      engine: ENGINE_VERSION,
      demo: config.mode === 'demo',
      config,
      accounts: this.order.map((id) => this.accounts.get(id)!).filter(Boolean),
    };
  }

  getConfig(): EngineConfig {
    return loadConfig();
  }

  setConfig(patch: Partial<EngineConfig>): EngineConfig {
    const config = saveConfig(patch);
    this.emit({ type: 'config', config });
    console.log(
      `[engine] mode → ${config.mode === 'injected' ? 'INJECTED (real client)' : 'DEMO (simulation)'}`,
    );
    return config;
  }

  /* ------------------------------- commands ------------------------------- */

  add(input: AddMsg): Account {
    const name = input.name.trim();
    const username = input.username.trim();
    if (!name) throw new Error('Account name is required');
    if (!username) throw new Error('Username is required');
    if (name.length > 32) throw new Error('Account name is too long');
    if ([...this.accounts.values()].some((a) => a.username === username && a.server === input.server)) {
      throw new Error(`"${username}" already exists on ${input.server}`);
    }

    const account: Account = {
      id: randomUUID(),
      name,
      username,
      server: input.server.trim() || 'Zenger Online',
      state: 'stopped',
      stats: {
        charName: name,
        level: 1,
        exp: 0,
        expNeeded: 5000,
        gold: 12_500,
        kills: 0,
        uptimeSec: 0,
        location: 'Constantinople',
      },
      createdAt: Date.now(),
    };

    this.accounts.set(account.id, account);
    this.order.push(account.id);
    this.persist();
    this.emit({ type: 'account.added', account });
    this.log(account.id, 'success', `Account "${name}" added (${account.server})`);
    return account;
  }

  remove(id: string): void {
    const account = this.accounts.get(id);
    if (!account) return;
    this.sessions.get(id)?.stop();
    this.sessions.delete(id);
    this.logs.delete(id);
    this.accounts.delete(id);
    const idx = this.order.indexOf(id);
    if (idx !== -1) this.order.splice(idx, 1);
    this.persist();
    this.emit({ type: 'account.removed', id });
  }

  start(id: string): void {
    const account = this.accounts.get(id);
    if (!account) throw new Error('Unknown account');
    this.sessionFor(id).start();
  }

  stop(id: string): void {
    const account = this.accounts.get(id);
    if (!account) throw new Error('Unknown account');
    this.sessions.get(id)?.stop();
  }

  startAll(): void {
    for (const id of this.order) {
      const account = this.accounts.get(id);
      if (account && account.state === 'stopped') this.start(id);
    }
  }

  stopAll(): void {
    for (const [, session] of this.sessions) session.stop();
  }

  clearLogs(id: string): void {
    this.logs.set(id, []);
    this.emit({ type: 'logs.cleared', id });
  }

  /* -------------------------------- internals ----------------------------- */

  private sessionFor(id: string): AnySession {
    const account = this.accounts.get(id)!;
    const cfg = loadConfig();
    const wantInjected = cfg.mode === 'injected' && cfg.gamePath.trim().length > 0;

    let session = this.sessions.get(id);
    if (session && (session instanceof InjectedSession) !== wantInjected) {
      // mode switched since this session was created — rebuild it
      session.stop();
      this.sessions.delete(id);
      session = undefined;
    }
    if (!session) {
      const onChange = () => this.emit({ type: 'account.updated', account });
      const onLog = (level: LogLevel, msg: string) => this.log(id, level, msg);
      session = wantInjected
        ? new InjectedSession(account, onChange, onLog)
        : new MockSession(account, onChange, onLog);
      this.sessions.set(id, session);
    }
    return session;
  }


  private log(id: string, level: LogLevel, msg: string): void {
    const entry: LogEntry = { id: this.logSeq++, t: Date.now(), level, msg };
    let list = this.logs.get(id);
    if (!list) {
      list = [];
      this.logs.set(id, list);
    }
    list.push(entry);
    if (list.length > LOG_CAP) list.splice(0, list.length - LOG_CAP);
    this.emit({ type: 'account.log', id, entry });
  }

  /* ------------------------------ persistence ----------------------------- */

  private load(): void {
    try {
      if (fs.existsSync(ACCOUNTS_FILE)) {
        const raw = JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')) as PersistedState;
        for (const account of raw.accounts ?? []) {
          account.state = 'stopped'; // sessions never survive a restart
          this.accounts.set(account.id, account);
          this.order.push(account.id);
        }
        console.log(`[engine] restored ${this.order.length} account(s) from ${ACCOUNTS_FILE}`);
        return;
      }
    } catch (err) {
      console.error('[engine] failed to load accounts.json:', err);
    }
    this.seedDemo();
    this.persist();
  }

  private seedDemo(): void {
    const demo = [
      { name: 'Blade Master', username: 'demo.blade' },
      { name: 'Warlock', username: 'demo.warlock' },
    ];
    for (const d of demo) {
      const account: Account = {
        id: randomUUID(),
        name: d.name,
        username: d.username,
        server: 'Zenger Online',
        state: 'stopped',
        stats: {
          charName: d.name.replace(/\s+/g, ''),
          level: 42,
          exp: 14_320,
          expNeeded: 24_000,
          gold: 1_284_900,
          kills: 3_417,
          uptimeSec: 0,
          location: 'Constantinople',
        },
        createdAt: Date.now(),
      };
      this.accounts.set(account.id, account);
      this.order.push(account.id);
    }
    console.log('[engine] seeded 2 demo accounts');
  }

  setSettings(id: string, patch: AccountSettings): void {
    const account = this.accounts.get(id);
    if (!account) return;
    const prev = account.settings ?? {};
    account.settings = {
      training: patch.training ? { ...prev.training, ...patch.training } : prev.training,
      protection: patch.protection ? { ...prev.protection, ...patch.protection } : prev.protection,
    };
    this.persist();
    this.log(id, 'info', 'Bot settings synced from UI');
    this.emit({ type: 'account.updated', account });
  }

  private persist(): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const state: PersistedState = {
        version: 1,
        accounts: this.order.map((id) => this.accounts.get(id)!).filter(Boolean),
      };
      fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.error('[engine] failed to persist accounts:', err);
    }
  }
}
