import type { Account, LogLevel } from '../../../shared/protocol.js';

const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

const COMBAT_LOGS = [
  'Killed Iron Spider',
  'Killed Stone Golem',
  'Killed Red Orc Fighter',
  'Killed Arachnida',
  'Killed Bandertrap',
] as const;

const IDLE_LOGS = [
  'Auto-potion used (HP 45%)',
  'Inventory sweep — sold junk items',
  'Target switched: next mob in radius',
  'Route waypoint reached',
  'Buff refreshed: Sword Mastery',
  'Waiting for respawn…',
  'Auto-run engaged to farming spot',
] as const;

const LOOT_LOGS = [
  'Picked up: Small HP Potion x3',
  'Picked up: Armband of Greed',
  'Picked up: Gold +780',
  'Picked up: Shard (White)',
  'Picked up: Elixir x2',
] as const;

/**
 * Demo session — simulates a full bot lifecycle so the UI (tabs, hub, logs,
 * stats) can be built and tested end-to-end before the real injected transport
 * lands in Phase 2. Every Session in Phase 2 implements this same surface.
 */
export class MockSession {
  private timers: ReturnType<typeof setTimeout>[] = [];
  private tick?: ReturnType<typeof setInterval>;

  constructor(
    private readonly account: Account,
    private readonly onChange: () => void,
    private readonly onLog: (level: LogLevel, msg: string) => void,
  ) {}

  get running(): boolean {
    return this.account.state !== 'stopped' && this.account.state !== 'error';
  }

  start(): void {
    if (this.running) return;
    this.clearTimers();
    const a = this.account;
    a.lastError = undefined;

    this.setState('launching');
    this.onLog('info', 'Launching Silkroad client (rigid build)…');

    this.timers.push(
      setTimeout(() => {
        this.setState('connecting');
        this.onLog('info', `Connecting to ${a.server} gateway…`);
      }, 1100),
    );

    this.timers.push(
      setTimeout(() => {
        this.setState('authenticating');
        this.onLog('info', `Authenticating "${a.username}"…`);
      }, 2600),
    );

    this.timers.push(
      setTimeout(() => {
        this.setState('ingame');
        this.onLog('success', `Logged in — "${a.stats.charName}" entered the world`);
        this.onLog('info', 'Bot engine attached · demo simulation active');
        this.startTick();
      }, 3900),
    );
  }

  stop(): void {
    if (!this.running) return;
    this.clearTimers();
    this.setState('stopped');
    this.onLog('warn', 'Session stopped by user');
  }

  private startTick(): void {
    this.tick = setInterval(() => {
      const s = this.account.stats;
      s.uptimeSec += 2;

      const roll = Math.random();
      if (roll < 0.45) {
        const kills = 1 + Math.floor(Math.random() * 2);
        const gain = kills * (600 + Math.floor(Math.random() * 900));
        s.kills += kills;
        s.exp += gain;
        this.onLog('game', `${pick(COMBAT_LOGS)} · +${gain.toLocaleString('en-US')} exp`);
      } else if (roll < 0.7) {
        const gold = 200 + Math.floor(Math.random() * 900);
        s.gold += gold;
        this.onLog('game', `${pick(LOOT_LOGS)} · +${gold.toLocaleString('en-US')} gold`);
      } else if (roll < 0.92) {
        this.onLog('info', pick(IDLE_LOGS));
      }

      while (s.exp >= s.expNeeded) {
        s.exp -= s.expNeeded;
        s.level += 1;
        s.expNeeded = Math.round(s.expNeeded * 1.15);
        this.onLog('success', `LEVEL UP → Lv ${s.level}  (next at ${s.expNeeded.toLocaleString('en-US')} exp)`);
        if (s.level % 10 === 0) s.location = s.level >= 60 ? 'Jangan Outskirts' : 'Constantinople';
      }

      this.onChange();
    }, 2000);
  }

  private setState(state: Account['state']): void {
    this.account.state = state;
    this.onChange();
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    if (this.tick) clearInterval(this.tick);
    this.tick = undefined;
  }
}
