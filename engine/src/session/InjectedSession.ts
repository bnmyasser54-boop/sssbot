import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Account, LogLevel } from '../../../shared/protocol.js';
import { loadConfig } from '../config.js';
import {
  getPipePath,
  MSG_C2S,
  MSG_EVENT,
  MSG_S2C,
  MSG_SEND_CMD,
  PipeHub,
  getHub,
} from '../pipe.js';
import {
  OPCODE_CHARACTER_SELECTION,
  OPCODE_CHAR_JOIN,
  OPCODE_CHAR_LIST,
  OPCODE_LOGIN_GLOBAL,
  OPCODE_LOGIN_RESPONSE,
  OPCODE_SERVER_LIST,
  SroStreamParser,
} from '../sro/stream.js';
import { buildPacket } from '../sro/stream.js';
import { World, type RefData, type RefObj } from '../sro/world.js';
import { Pk2Reader } from '../sro/pk2.js';
import { buildRefData, writeRefData } from '../sro/refdata.js';
import { BotBrain, type BrainSettings } from '../sro/BotBrain.js';
import {
  OP_MOVE, OP_SELECT, OP_ACTION, OP_USE_ITEM, OP_RESURRECT,
  buildMove, buildSelect, buildBasicAttack, buildPickup, buildUseItem, buildResurrect,
} from '../sro/packets.js';

/** Injected session — drives the REAL game client through the injected DLL. */
export interface InjectedDeps {
  /** Launch the game + DLL; resolves with the game PID. */
  launch?: (
    gamePath: string,
    injectorPath: string,
    onExit: (code: number | null) => void,
  ) => Promise<number>;
  /** Terminate the game process. */
  kill?: (pid: number) => void;
  hub?: PipeHub;
}

type State = Account['state'];

const RANK: Record<string, number> = {
  stopped: 0,
  launching: 1,
  connecting: 2,
  authenticating: 3,
  ingame: 4,
};

const ATTACH_TIMEOUT_MS = 45_000;

export class InjectedSession {
  private pid?: number;
  private detach?: () => void;
  private attachTimer?: ReturnType<typeof setTimeout>;
  private locale = 0;
  private serverId: number | undefined;
  private loginSent = false;
  private charSelectSent = false;
  private killed = false;
  private generation = 0;
  private readonly c2s = new SroStreamParser('c2s');
  private readonly s2c = new SroStreamParser('s2c');
  private readonly hub: PipeHub;
  private readonly launch: NonNullable<InjectedDeps['launch']>;
  private readonly killProc: NonNullable<InjectedDeps['kill']>;
  private readonly world: World;
  private readonly brain: BotBrain;
  private brainTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly account: Account,
    private readonly onChange: () => void,
    private readonly onLog: (level: LogLevel, msg: string) => void,
    deps: InjectedDeps = {},
  ) {
    this.hub = deps.hub ?? getHub();
    this.launch = deps.launch ?? defaultLaunch;
    this.killProc = deps.kill ?? defaultKill;
    this.world = new World(loadRefData(), {
      onDespawn: (id) => this.brain.onDespawn(id),
      onExp: (_id, amount) => this.brain.gainExp(amount),
      onLog: (level, msg) => this.onLog(level === 'warn' ? 'warn' : level === 'error' ? 'error' : 'info', msg),
      onSelfVitals: () => this.syncStats(),
    });
    this.brain = new BotBrain(
      this.world,
      {
        move: (x, y, z) => this.sendGame(OP_MOVE, buildMove(x, y, z)),
        select: (id) => this.sendGame(OP_SELECT, buildSelect(id)),
        attack: (id) => this.sendGame(OP_ACTION, buildBasicAttack(id)),
        pickup: (id) => this.sendGame(OP_ACTION, buildPickup(id)),
        useItem: (slot, tid) => this.sendGame(OP_USE_ITEM, buildUseItem(slot, tid)),
        resurrect: (mode) => this.sendGame(OP_RESURRECT, buildResurrect(mode)),
        log: (level, msg) => this.onLog(level, msg),
        onKill: () => { this.account.stats.kills += 1; this.onChange(); },
        onExp: (amount) => {
          this.account.stats.exp += amount;
          if (this.world.self) this.world.self.exp += amount;
          this.onChange();
        },
        onLoot: () => { /* inventory lives in world.self */ },
      },
      () => this.brainSettings(),
    );
  }

  get running(): boolean {
    return this.account.state !== 'stopped' && this.account.state !== 'error';
  }

  start(): void {
    if (this.running) return;
    this.cleanup(true); // a previous errored attempt may still hold a game process
    const a = this.account;
    a.lastError = undefined;
    this.killed = false;
    this.c2s.reset();
    this.s2c.reset();
    this.world.reset();
    this.brain.stop();
    this.loginSent = false;
    this.charSelectSent = false;
    this.serverId = undefined;
    this.locale = 0;
    this.setState('launching');

    const cfg = loadConfig();
    if (!cfg.gamePath) {
      this.fail('No game client path configured — set it in General → Game client');
      return;
    }
    this.onLog('info', `Launching ${cfg.gamePath}`);

    const gen = ++this.generation;
    const alive = () => gen === this.generation && !this.killed;

    // Diagnostic plain launch: no injector, no DLL — isolates whether the
    // injection path itself stalls the loading screen.
    if (loadConfig().launchMode === 'plain') {
      this.onLog('warn', 'Plain launch (no injection) — diagnostic mode: no auto-login, no brain');
      try {
        const child = spawn(cfg.gamePath, [], { cwd: path.dirname(cfg.gamePath), stdio: 'ignore' });
        child.on('error', (err) => this.fail(`Plain launch failed: ${err.message}`));
        child.on('exit', (code) => {
          if (!alive()) return;
          this.pid = undefined;
          this.onLog('warn', `Game process exited (code ${code ?? '?'})`);
        });
        if (child.pid !== undefined) {
          this.pid = child.pid;
          this.onLog('info', `Plain game process started (pid ${child.pid})`);
          this.setState('connecting');
        }
      } catch (err) {
        this.fail(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    void this.hub
      .ensureListening()
      .then(() => {
        this.onLog('info', `pipe hub listening (${this.hub.pipePath})`);
        return this.killStaleGame(cfg.gamePath);
      })
      .then(() => {
        return this.launch(cfg.gamePath, cfg.injectorPath, (code) => {
          if (alive()) this.onInjectorExit(code);
        });
      })
      .then((pid) => {
        if (!alive()) {
          // session was stopped while the injector was running — clean up
          if (pid) this.killProc(pid);
          return;
        }
        this.pid = pid;
        this.onLog('info', `Game process started (pid ${pid}) — waiting for injected DLL…`);
        this.setState('connecting');

        this.detach = this.hub.attach(pid, {
          onData: (type, payload) => {
            if (alive()) this.onPipeData(type, payload);
          },
          onClose: () => {
            if (alive()) this.onPipeClose();
          },
          onHello: () => {
            if (alive()) this.onDllAttached();
          },
        });

        this.attachTimer = setTimeout(() => {
          if (alive() && (this.account.state === 'connecting' || this.account.state === 'launching')) {
            // Kill the game so a stuck splash screen never holds the
            // single-instance mutex, and surface the DLL's own trail.
            const stuckPid = this.pid;
            this.pid = undefined;
            if (stuckPid !== undefined) {
              this.killProc(stuckPid);
              this.onLog('warn', `game process ${stuckPid} terminated (DLL never connected)`);
            }
            const trail = readDllStatusTrail();
            this.fail(
              'Injected DLL did not connect — check silkroad_inject.dll is next to injector.exe'
              + (trail ? `\nDLL trail: ${trail}` : ''),
            );
          }
        }, ATTACH_TIMEOUT_MS);
      })
      .catch((err: unknown) => {
        if (!alive()) return;
        this.fail(err instanceof Error ? err.message : String(err));
      });
  }

  /** Close a stale game instance (holds the client's single-instance mutex). */
  private killStaleGame(gamePath: string): Promise<void> {
    if (process.platform !== 'win32') return Promise.resolve();
    return new Promise((resolve) => {
      const base = path.basename(gamePath);
      let settled = false;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      try {
        const k = spawn('taskkill', ['/IM', base, '/F'], { stdio: 'ignore' });
        k.on('exit', (code) => {
          if (code === 0) this.onLog('warn', `stale ${base} terminated before launch`);
          done();
        });
        k.on('error', done);
      } catch { done(); }
      setTimeout(done, 3000);
    });
  }

  stop(): void {
    if (this.account.state === 'stopped' && !this.pid) return;
    this.killed = true;
    this.cleanup(true);
    this.setState('stopped');
    this.onLog('warn', 'Session stopped by user');
  }

  /** Detach the pipe and (optionally) terminate the game process. */
  private cleanup(killGame: boolean): void {
    if (this.brainTimer !== undefined) { clearInterval(this.brainTimer); this.brainTimer = undefined; }
    this.brain.stop();
    this.clearAttachTimer();
    this.detach?.();
    this.detach = undefined;
    if (killGame && this.pid !== undefined) {
      this.killProc(this.pid);
      this.onLog('warn', `Game process ${this.pid} terminated`);
    }
    this.pid = undefined;
  }

  private sendGame(opcode: number, payload: number[]): void {
    if (this.pid === undefined || payload.length === 0) return;
    this.hub.send(this.pid, MSG_SEND_CMD, buildPacket(opcode, Buffer.from(payload)));
  }

  private brainSettings(): BrainSettings {
    const s = this.account.settings;
    return {
      trainingRadius: s?.training?.radius ?? 80,
      hpPotion: { enabled: s?.protection?.hpPotion?.enabled ?? true, value: s?.protection?.hpPotion?.value ?? 60 },
      mpPotion: { enabled: s?.protection?.mpPotion?.enabled ?? true, value: s?.protection?.mpPotion?.value ?? 30 },
      deadDelay: s?.protection?.deadDelay ?? 10,
    };
  }

  private syncStats(): void {
    const self = this.world.self;
    if (!self) return;
    const st = this.account.stats;
    if (self.name) st.charName = self.name;
    st.level = self.level;
    st.exp = self.exp;
    st.gold = self.gold;
    st.location = `${self.pos.x.toFixed(0)}, ${self.pos.y.toFixed(0)}`;
    this.onChange();
  }

  /* ---------------------------- pipe traffic ----------------------------- */

  private onPipeData(type: number, payload: Buffer): void {
    this.clearAttachTimer();
    if (type === MSG_C2S) {
      const { packets, error } = this.c2s.push(payload);
      if (error) this.onLog('warn', `protocol: ${error}`);
      for (const p of packets) this.onPacket(p.dir, p.opcode, p.payload);
    } else if (type === MSG_S2C) {
      const { packets, error } = this.s2c.push(payload);
      if (error) this.onLog('warn', `protocol: ${error}`);
      for (const p of packets) this.onPacket(p.dir, p.opcode, p.payload);
    } else if (type === MSG_EVENT) {
      const code = payload[0];
      const detail = payload.length > 2 ? payload.subarray(2, 2 + payload[1]).toString('utf8') : '';
      if (code === 1) {
        this.advance('connecting');
        this.onLog('info', `Gateway connection → ${detail || '…'}`);
      } else if (code === 2) {
        this.onLog('info', `Socket connected (${detail})`);
      } else if (code === 3) {
        this.fail(`Gateway connect failed${detail ? `: ${detail}` : ''}`);
      }
    }
  }

  private onPacket(dir: 'c2s' | 's2c', opcode: number, payload: Buffer): void {
    if (dir === 'c2s') {
      if (this.account.state !== 'ingame') {
        if (this.advance('authenticating') && this.account.state === 'authenticating') {
          this.onLog('info', `Authenticating "${this.account.username}"…`);
        }
      }
      return;
    }

    // server → client
    this.world.handle(opcode, payload);
    if (opcode === OPCODE_LOGIN_RESPONSE) {
      const code = payload.length > 0 ? payload[0] : 0xff;
      if (code === 1) {
        this.onLog('success', 'Gateway login accepted — character list received');
      } else {
        this.fail(`Login rejected by gateway (code 0x${code.toString(16)})`);
      }
    } else if (opcode === OPCODE_CHARACTER_SELECTION) {
      if (this.advance('ingame')) {
        this.onLog('success', 'World entry confirmed — session is live');
      }
    } else if (opcode === OPCODE_SERVER_LIST) {
      this.onServerList(payload);
    } else if (opcode === OPCODE_CHAR_LIST) {
      this.onCharList(payload);
    }

    // character data arrived → brain takes over
    if (this.world.self && !this.brain.running && this.account.state === 'ingame') {
      this.brain.start();
      this.brainTimer ??= setInterval(() => this.brain.tick(), BotBrain.TICK_MS);
    }
  }

  /** HELLO routed by the pipe hub — injection is confirmed; stop the attach timer. */
  private onDllAttached(): void {
    this.clearAttachTimer();
    this.onLog('success', 'DLL attached — injection confirmed');
  }

  /** S→C 0xA101: pick the configured server and fire the gateway login. */
  private onServerList(payload: Buffer): void {
    if (this.loginSent || this.account.state === 'ingame') return;
    try {
      let o = 0;
      const u8 = () => payload[o++];
      const u16 = () => { const v = payload.readUInt16LE(o); o += 2; return v; };
      const str = () => { const n = u16(); const t = payload.toString('latin1', o, o + n); o += n; return t; };
      while (o < payload.length && u8() !== 0) { u8(); str(); } // regions
      const servers: { id: number; name: string }[] = [];
      while (o < payload.length && u8() === 1) {
        const id = u16();
        const name = str();
        u8(); // status (Rigid >= Chinese: no capacity fields)
        servers.push({ id, name });
      }
      if (servers.length === 0) {
        this.onLog('warn', 'Server list empty — cannot log in');
        return;
      }
      const want = (this.account.server || '').toLowerCase();
      const pick = servers.find((x) => x.name.toLowerCase() === want) ?? servers[0];
      this.serverId = pick.id;
      this.onLog('info', `Servers: ${servers.map((x) => x.name).join(', ')} → "${pick.name}" (id ${pick.id})`);
      this.sendGatewayLogin(pick.id);
    } catch (err) {
      this.onLog('warn', `server list parse failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  /** C→S 0x610A — Rigid/iSRO gateway login (locale, user, pass, shard, channel). */
  private sendGatewayLogin(serverId: number): void {
    if (this.loginSent) return;
    this.loginSent = true;
    if (!this.locale) this.locale = this.readLocale();
    const user = Buffer.from(this.account.username || '', 'latin1');
    const pass = Buffer.from(this.account.password || '', 'latin1');
    const buf = Buffer.concat([
      Buffer.from([this.locale & 255]),
      Buffer.from([user.length & 255, user.length >> 8]), user,
      Buffer.from([pass.length & 255, pass.length >> 8]), pass,
      Buffer.from([serverId & 255, serverId >> 8]),
      Buffer.from([0]), // channel
    ]);
    this.sendRaw(OPCODE_LOGIN_GLOBAL, buf);
    this.onLog('info', `Gateway login sent for "${this.account.username}" (server ${serverId}, locale ${this.locale})`);
  }

  /** Locale byte = first byte of DIVISIONINFO.TXT inside the game's media.pk2. */
  private readLocale(): number {
    try {
      const pk2Path = findMediaPk2(loadConfig().gamePath);
      if (!pk2Path) return 0;
      const reader = new Pk2Reader(pk2Path);
      const data = reader.readFile('DIVISIONINFO.TXT');
      try { reader.close?.(); } catch { /* ignore */ }
      if (data && data.length > 0) return data[0];
    } catch (err) {
      this.onLog('warn', `locale read failed: ${err instanceof Error ? err.message : err}`);
    }
    return 0;
  }

  /** S→C 0xB007: pick a character and send the join request. */
  private onCharList(payload: Buffer): void {
    if (this.charSelectSent || this.account.state === 'ingame') return;
    try {
      let o = 0;
      const u8 = () => payload[o++];
      const u16 = () => { const v = payload.readUInt16LE(o); o += 2; return v; };
      const u32 = () => { const v = payload.readUInt32LE(o); o += 4; return v; };
      const str = () => { const n = u16(); const t = payload.toString('latin1', o, o + n); o += n; return t; };
      const type = u8();
      const result = u8();
      if (type !== 2 || result !== 1) {
        this.onLog('warn', `character list ignored (type=${type} result=${result})`);
        return;
      }
      const count = u8();
      const names: string[] = [];
      for (let i = 0; i < count; i++) {
        u32();                 // model
        const name = str();
        str();                 // extra string (>= Chinese)
        o += 1 + 1;            // scale, level
        o += 8;                // exp (u64)
        o += 2 + 2 + 2;        // str, int, stat points
        o += 4;                // skill points (>= Chinese_Old)
        o += 4 + 4;            // hp, mp
        o += 2;                // region (>= Chinese_Old)
        const deleting = u8() !== 0;
        if (deleting) o += 4;  // time till deletion
        o += 4;                // last logout (>= Chinese)
        o += 1;                // has guild
        if (u8() === 0x01) str(); // grant name
        o += 1;                // academy
        const items = u8(); o += items * 5;
        const avatars = u8(); o += avatars * 5;
        if (!deleting) names.push(name);
      }
      if (names.length === 0) {
        this.onLog('warn', 'Character list has no selectable characters');
        return;
      }
      const preferred = this.account.stats?.charName;
      const pick = preferred && names.includes(preferred) ? preferred : names[0];
      this.charSelectSent = true;
      const nb = Buffer.from(pick, 'latin1');
      this.sendRaw(OPCODE_CHAR_JOIN, Buffer.concat([Buffer.from([nb.length & 255, nb.length >> 8]), nb]));
      this.onLog('info', `Characters [${names.join(', ')}] — selecting "${pick}"`);
    } catch (err) {
      this.onLog('warn', `character list parse failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  private sendRaw(opcode: number, buf: Buffer): void {
    if (this.pid === undefined || buf.length === 0) return;
    this.hub.send(this.pid, MSG_SEND_CMD, buildPacket(opcode, buf));
  }

  private onPipeClose(): void {
    this.clearAttachTimer();
    if (this.killed || this.account.state === 'stopped' || this.account.state === 'error') return;
    this.fail('Transport to the game was lost (DLL disconnected)');
  }

  private onInjectorExit(code: number | null): void {
    if (this.killed || code === 0 || code === null) return;
    this.fail(`Injector exited with code ${code}`);
  }

  /* -------------------------------- helpers ------------------------------ */

  private advance(state: State): boolean {
    const cur = RANK[this.account.state] ?? 0;
    if ((RANK[state] ?? 0) <= cur) return false;
    this.setState(state);
    return true;
  }

  private fail(message: string): void {
    this.clearAttachTimer();
    this.account.lastError = message;
    this.setState('error');
    this.onLog('error', message);
  }

  private setState(state: State): void {
    this.account.state = state;
    this.onChange();
  }

  private clearAttachTimer(): void {
    if (this.attachTimer) {
      clearTimeout(this.attachTimer);
      this.attachTimer = undefined;
    }
  }
}

/* --------------------------- default deps (win) -------------------------- */

/** tail of the DLL's %TEMP% diagnostic trail (empty when absent) */
function readDllStatusTrail(): string {
  try {
    const file = path.join(os.tmpdir(), 'silkroad-hub-dll.log');
    if (!fs.existsSync(file)) return '';
    const text = fs.readFileSync(file, 'utf8').trim();
    const lines = text.split(/\r?\n/).filter(Boolean);
    return lines.slice(-6).join(' | ');
  } catch {
    return '';
  }
}

function defaultLaunch(
  gamePath: string,
  injectorPath: string,
  onExit: (code: number | null) => void,
): Promise<number> {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(gamePath)) {
      reject(new Error(`Game client not found: ${gamePath}`));
      return;
    }
    const exe = resolveInjector(injectorPath);
    if (!exe) {
      reject(new Error('injector.exe not found (set its path in General → Game client)'));
      return;
    }

    const pipePath = getPipePath();
    let exeStat = '';
    try {
      const st = fs.statSync(exe);
      exeStat = ` (${st.size}B)`;
    } catch { exeStat = ' (STAT FAILED)'; }
    console.log(`[launch] spawning ${exe}${exeStat} pipe=${pipePath}`);
    // Pipe name travels via argv (bulletproof); env passed as a FRESH object
    // — never rely on mutated process.env in bun/Windows child spawning.
    const args = [gamePath, `--pipe=${pipePath}`];
    if (loadConfig().noHooks) args.push('--no-hooks');
    const child = spawn(exe, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, SILKHUB_PIPE: pipePath },
    });
    console.log(`[launch] injector child pid=${child.pid ?? 'NONE'} — waiting for PID line`);
    let resolved = false;
    let out = '';

    // Watchdog: silence from the injector must become a visible error, never
    // an eternal 'waiting' state.
    const watchdog = setTimeout(() => {
      if (resolved) return;
      resolved = true;
      const trail = readDllStatusTrail();
      const pid = child.pid;
      const finish = (state: string) => {
        try { child.kill(); } catch { /* already gone */ }
        reject(new Error(
          `Injector produced no output within 15s (child pid=${pid ?? 'NONE'}, process=${state}, last output: ${JSON.stringify(out.slice(-160))})`
          + (trail ? ` | DLL trail: ${trail}` : ''),
        ));
      };
      if (pid !== undefined && process.platform === 'win32') {
        // Is the child actually running (held by AV?) or already gone?
        let tl = '';
        try {
          const t = spawn('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { stdio: ['ignore', 'pipe', 'ignore'] });
          t.stdout?.on('data', (d: Buffer) => { tl += d.toString('utf8'); });
          const safety = setTimeout(() => finish('unknown (tasklist timeout)'), 3000);
          t.on('exit', () => { clearTimeout(safety); finish(tl.includes(String(pid)) ? 'RUNNING — held before main (AV?)' : 'GONE — terminated at creation (AV?)'); });
          t.on('error', () => { clearTimeout(safety); finish('unknown (tasklist failed)'); });
        } catch { finish('unknown'); }
      } else {
        finish(pid === undefined ? 'never created' : 'n/a');
      }
    }, 15_000);

    child.stdout?.on('data', (chunk: Buffer) => {
      out += chunk.toString('utf8');
      const lines = out.split(/\r?\n/);
      out = lines.pop() ?? ''; // keep the trailing partial line
      for (const line of lines) {
        const m = /^PID=(\d+)$/.exec(line.trim());
        if (m && !resolved) {
          resolved = true;
          clearTimeout(watchdog);
          resolve(Number(m[1]));
        } else if (line.trim()) {
          console.log(`[injector] ${line.trim()}`);
        }
      }
    });
    let errBuf = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      errBuf += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(watchdog);
      if (!resolved) { resolved = true; reject(err); }
    });
    child.on('exit', (code) => {
      clearTimeout(watchdog);
      onExit(code);
      if (!resolved) {
        resolved = true;
        reject(new Error(`Injector failed${errBuf ? `: ${errBuf.trim()}` : ` (exit ${code})`}`));
      }
    });
  });
}

function resolveInjector(configured: string): string | undefined {
  const candidates = [
    configured,
    process.env.SILKHUB_INJECTOR ?? '',
    path.join(path.dirname(process.execPath), 'injector.exe'),
    path.join(process.cwd(), 'native', 'dist', 'injector.exe'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function defaultKill(pid: number): void {
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGKILL');
    }
  } catch {
    /* already gone */
  }
}

/** locate media.pk2 next to the configured game client */
function findMediaPk2(gamePath: string): string | null {
  if (!gamePath) return null;
  const gameDir = fs.existsSync(gamePath) && fs.statSync(gamePath).isDirectory()
    ? gamePath
    : path.dirname(gamePath);
  for (const cand of ['media.pk2', path.join('media', 'media.pk2'), path.join('Media', 'media.pk2')]) {
    const p = path.join(gameDir, cand);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/** refdata.json (engine data dir) — auto-built from media.pk2 when missing. */
function loadRefData(): RefData {
  try {
    const dir = process.env.ENGINE_DATA_DIR ?? 'data';
    const file = path.join(dir, 'refdata.json');
    if (!fs.existsSync(file)) {
      const pk2Path = findMediaPk2(loadConfig().gamePath);
      if (pk2Path) {
        console.log(`[engine] building refdata from ${pk2Path}…`);
        const t0 = Date.now();
        const reader = new Pk2Reader(pk2Path);
        const built = buildRefData(reader);
        reader.close();
        writeRefData(built, file);
        console.log(`[engine] refdata built in ${Date.now() - t0} ms`);
      }
    }
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, RefObj>;
      const map = new Map<number, RefObj>();
      for (const [k, v] of Object.entries(raw)) map.set(Number(k), v);
      console.log(`[engine] refdata: ${map.size} objects`);
      return { get: (id) => map.get(id) };
    }
    console.warn('[engine] no refdata.json and no media.pk2 found — character parse will fail');
  } catch (err) {
    console.error('[engine] refdata load failed:', err);
  }
  return { get: () => undefined };
}
