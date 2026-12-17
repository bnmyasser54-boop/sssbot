/**
 * Bot brain: the Phase-3 gameplay loop —
 * wander in training area → target nearest monster → approach → basic attack
 * → pick nearby loot → HP/MP potion protection → death handling (log + wait).
 *
 * All game I/O goes through BrainActions so the same brain drives the
 * fake-server E2E and the real injected client.
 */

import type { World, MonsterEntity, ItemEntity } from './world';

export interface BrainSettings {
  /** radius (world units) around the start position */
  trainingRadius: number;
  hpPotion: { enabled: boolean; value: number }; // percent
  mpPotion: { enabled: boolean; value: number };
  deadDelay: number; // seconds before escalating a death
}

export interface BrainActions {
  move(x: number, y: number, z: number): void;
  select(id: number): void;
  attack(id: number): void;
  pickup(id: number): void;
  useItem(slot: number, templateId: number): void;
  /**0x3053: mode1 = bind point, mode2 = current spot */
  resurrect(mode: 1 | 2): void;
  log(level: 'info' | 'warn' | 'error', msg: string): void;
  onKill(): void;
  onExp(amount: number): void;
  onLoot(name: string): void;
}

const TICK_MS = 500;
const ATTACK_INTERVAL_MS = 900;
const MOVE_INTERVAL_MS = 400;
const WANDER_INTERVAL_MS = 4000;
const POTION_COOLDOWN_MS = 1500;
const ATTACK_RANGE = 8;      // world units (~meters)
const ACQUIRE_RANGE = 60;    // from center
const LOOT_RANGE = 12;       // from self
const POTION_HP_TID = { type1: 3, type2: 3, type3: 1, type4: 1 };
const POTION_MP_TID = { type1: 3, type2: 3, type3: 1, type4: 2 };

export class BotBrain {
  running = false;
  private center: { x: number; y: number; z: number } | null = null;
  private targetId: number | null = null;
  private selectedId: number | null = null;
  private lastAttackAt = 0;
  private lastMoveAt = 0;
  private lastWanderAt = 0;
  private lastPotionAt = 0;
  private lastResurrectAt = 0;
  private lastPickupAt = 0;
  private deadSince: number | null = null;
  private lastDeathLogAt = 0;
  kills = 0;
  expGained = 0;

  constructor(
    private readonly world: World,
    private readonly actions: BrainActions,
    private readonly getSettings: () => BrainSettings,
    private readonly now: () => number = Date.now,
  ) {}

  start(): void {
    const self = this.world.self;
    if (!self) { this.actions.log('warn', 'brain: waiting for character data'); return; }
    this.center = { x: self.pos.x, y: self.pos.y, z: self.pos.z };
    this.running = true;
    this.deadSince = null;
    this.actions.log('info', `brain: training area @ (${this.center.x.toFixed(0)}, ${this.center.y.toFixed(0)}) r=${this.getSettings().trainingRadius}`);
  }

  stop(): void {
    this.running = false;
    if (this.selectedId !== null) this.selectedId = null;
    this.targetId = null;
    this.actions.log('info', 'brain: stopped');
  }

  /** world despawn hook: a vanished target counts as a kill */
  onDespawn(id: number): void {
    if (id === this.targetId) {
      const wasMonster = true; // target is only ever a monster
      this.targetId = null;
      this.selectedId = null;
      if (wasMonster) {
        this.kills += 1;
        this.actions.onKill();
        this.actions.log('info', `kill #${this.kills}`);
      }
    }
  }

  gainExp(amount: number): void {
    this.expGained += amount;
    this.actions.onExp(amount);
  }

  tick(): void {
    if (!this.running) return;
    const s = this.getSettings();
    const self = this.world.self;
    if (!self || !this.center) return;

    const t = this.now();

    // --- death handling: wait deadDelay →0x3053 resurrect request -------
    if (self.lifeState === 2) {
      if (this.deadSince === null) {
        this.deadSince = t;
        this.targetId = null;
        this.selectedId = null;
        this.actions.log('warn', 'died — waiting to resurrect');
      } else if (t - this.deadSince >= s.deadDelay * 1000 && t - this.lastResurrectAt > 10_000) {
        this.lastResurrectAt = t;
        const mode: 1 | 2 = self.level < 10 ? 2 : 1;
        this.actions.resurrect(mode);
        this.actions.log('warn', `resurrect request → ${mode === 1 ? 'bind point' : 'current spot'} (retry in 10s if no answer)`);
      }
      return;
    }
    this.deadSince = null;

    // --- potion protection ---------------------------------------------
    if (t - this.lastPotionAt > POTION_COOLDOWN_MS) {
      if (this.tryPotion(self.hp, self.maxHp, s.hpPotion, POTION_HP_TID, 'HP', t)) {
        // consumed
      } else if (this.tryPotion(self.mp, self.maxMp, s.mpPotion, POTION_MP_TID, 'MP', t)) {
        // consumed
      }
    }

    // --- loot first (only when close) -----------------------------------
    if (this.targetId === null && t - this.lastPickupAt > 800) {
      const item = this.world.nearestItem(self.pos.x, self.pos.y, LOOT_RANGE);
      if (item) {
        this.lastPickupAt = t;
        this.actions.pickup(item.uniqueId);
        this.actions.log('info', `pickup ${item.ref.objName || item.ref.codeName}`);
        return;
      }
    }

    // --- target management ----------------------------------------------
    if (this.targetId !== null) {
      const tgt = this.world.entities.get(this.targetId) as MonsterEntity | undefined;
      if (!tgt || !tgt.alive || tgt.kind !== 'monster') {
        this.targetId = null;
        this.selectedId = null;
      } else {
        const dx = tgt.pos.x - this.center.x, dy = tgt.pos.y - this.center.y;
        if (dx * dx + dy * dy > ACQUIRE_RANGE * ACQUIRE_RANGE) {
          this.targetId = null;
          this.selectedId = null;
        }
      }
    }

    if (this.targetId === null) {
      const mob = this.world.nearestMonster(this.center.x, this.center.y, s.trainingRadius);
      if (mob) {
        this.targetId = mob.uniqueId;
        this.actions.log('info', `target: ${mob.name} (${mob.ref.codeName})`);
      }
    }

    if (this.targetId !== null) {
      const tgt = this.world.entities.get(this.targetId) as MonsterEntity;
      const dx = tgt.pos.x - self.pos.x, dy = tgt.pos.y - self.pos.y;
      const dist = Math.hypot(dx, dy);

      if (dist > ATTACK_RANGE) {
        if (t - this.lastMoveAt > MOVE_INTERVAL_MS) {
          this.lastMoveAt = t;
          this.actions.move(tgt.pos.x, tgt.pos.y, tgt.pos.z);
        }
        return;
      }

      // in range: select once, then auto-attack on interval
      if (this.selectedId !== tgt.uniqueId) {
        this.selectedId = tgt.uniqueId;
        this.actions.select(tgt.uniqueId);
      }
      if (t - this.lastAttackAt > ATTACK_INTERVAL_MS) {
        this.lastAttackAt = t;
        this.actions.attack(tgt.uniqueId);
      }
      return;
    }

    // --- no target: wander inside the training radius ---------------------
    if (t - this.lastWanderAt > WANDER_INTERVAL_MS) {
      this.lastWanderAt = t;
      const r = s.trainingRadius * Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      const x = this.center.x + r * Math.cos(a);
      const y = this.center.y + r * Math.sin(a);
      this.lastMoveAt = t;
      this.actions.move(x, y, this.center.z);
      this.actions.log('info', `wander → (${x.toFixed(0)}, ${y.toFixed(0)})`);
    }
  }

  private tryPotion(
    cur: number, max: number,
    cfg: { enabled: boolean; value: number },
    tid: { type1: number; type2: number; type3: number; type4: number },
    label: string, t: number,
  ): boolean {
    if (!cfg.enabled || max <= 0) return false;
    if (100 * cur / max > cfg.value) return false;
    const self = this.world.self;
    if (!self) return false;
    const pot = self.inventory.find((i) =>
      i.ref.type1 === tid.type1 && i.ref.type2 === tid.type2 &&
      i.ref.type3 === tid.type3 && i.ref.type4 === tid.type4);
    if (!pot) {
      if (t - this.lastPotionAt > 10000) {
        this.lastPotionAt = t;
        this.actions.log('warn', `${label} potion needed but none in inventory`);
      }
      return false;
    }
    this.lastPotionAt = t;
    this.actions.useItem(pot.slot, pot.itemId);
    this.actions.log('info', `${label} potion → slot ${pot.slot} (${100 * cur / max | 0}%)`);
    return true;
  }

  /** interval so the caller can schedule tick() */
  static readonly TICK_MS = TICK_MS;
}

export type { MonsterEntity, ItemEntity };
