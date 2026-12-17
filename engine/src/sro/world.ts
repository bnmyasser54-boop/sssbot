/**
 * S→C world parsing + state (Rigid/iSRO-2015 layouts — specs from the
 * OasisBot reference, independently reimplemented in TypeScript).
 *
 * Every parser walks a Cursor; any structural failure throws ParseError and
 * the caller abandons the remainder of THAT packet only (packets are
 * self-contained, so a bad group spawn can never desync later packets).
 */

import { regionToWorld } from './packets';

export class ParseError extends Error {}

export class Cursor {
  pos = 0;
  constructor(public readonly buf: Uint8Array) {}
  get left(): number { return this.buf.length - this.pos; }
  private need(n: number): void {
    if (this.pos + n > this.buf.length) throw new ParseError(`underrun need=${n} left=${this.left}`);
  }
  u8(): number { this.need(1); return this.buf[this.pos++]; }
  u16(): number { this.need(2); const v = this.buf[this.pos] | (this.buf[this.pos + 1] << 8); this.pos += 2; return v; }
  i16(): number { const v = this.u16(); return v > 0x7fff ? v - 0x10000 : v; }
  u32(): number { this.need(4); const v = (this.buf[this.pos] | (this.buf[this.pos + 1] << 8) | (this.buf[this.pos + 2] << 16) | (this.buf[this.pos + 3] << 24)) >>> 0; this.pos += 4; return v; }
  i32(): number { const v = this.u32(); return v | 0; }
  i64(): number {
    const lo = this.u32(), hi = this.u32();
    return hi * 0x100000000 + lo; // exp/gold magnitudes fit doubles fine
  }
  f32(): number { this.need(4); const v = new DataView(this.buf.buffer, this.buf.byteOffset + this.pos, 4).getFloat32(0, true); this.pos += 4; return v; }
  bool(): number { return this.u8(); }
  /** u16 length + bytes (codepage latin — names/paths are ASCII in practice) */
  str(): string {
    const n = this.u16();
    this.need(n);
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.buf[this.pos + i]);
    this.pos += n;
    return s;
  }
  bytes(n: number): Uint8Array { this.need(n); const b = this.buf.subarray(this.pos, this.pos + n); this.pos += n; return b; }
}

export interface RefObj {
  id: number;
  type1: number; type2: number; type3: number; type4: number;
  codeName: string;
  objName: string;
}
export interface RefData { get(id: number): RefObj | undefined; }

export interface InvItem {
  slot: number;
  itemId: number;
  ref: RefObj;
  /** stackable count (potions etc.) */
  count: number;
}

export interface Pos { x: number; y: number; z: number; region: number; }

export interface EntityBase { uniqueId: number; ref: RefObj; pos: Pos; }
export interface MonsterEntity extends EntityBase {
  kind: 'monster'; name: string; level: number; hp: number; maxHp: number;
  alive: boolean; rarity: number;
}
export interface ItemEntity extends EntityBase {
  kind: 'item'; gold: number; hasOwner: boolean; rarity: number; optLevel: number;
}
export interface NpcEntity extends EntityBase { kind: 'npc'; name: string; }
export interface PlayerEntity extends EntityBase { kind: 'player'; name: string; }
export interface OtherEntity extends EntityBase { kind: 'other'; }
export type Entity = MonsterEntity | ItemEntity | NpcEntity | PlayerEntity | OtherEntity;

export interface SelfState {
  uniqueId: number;
  pos: Pos;
  hp: number; maxHp: number;
  mp: number; maxMp: number;
  level: number;
  exp: number;
  gold: number;
  name: string;
  lifeState: number; // LifeState:1=Alive,2=Dead
  inventory: InvItem[];
}

export interface WorldEvents {
  onSpawn?(e: Entity): void;
  onDespawn?(id: number, e: Entity | undefined): void;
  onExp?(mobId: number, amount: number): void;
  onSelfVitals?(): void;
  onLog?(level: 'info' | 'warn' | 'error', msg: string): void;
}

const OP = {
  CHAR_BEGIN: 0x34a5, CHAR_CHUNK: 0x3013, CHAR_END: 0x34a6,
  SPAWN: 0x3015, DESPAWN: 0x3016,
  GROUP_BEGIN: 0x3017, GROUP_DATA: 0x3019, GROUP_END: 0x3018,
  MOVE: 0xb021, STATUS: 0x3057, EXP: 0x3056, STATS: 0x303d,
};

/** Movement.FromPacket (spawn body): Position + hasDest + moveType + dest/spin */
function parseMovement(cur: Cursor): Pos {
  const pos = parsePosition(cur);
  const hasDest = cur.u8();
  cur.u8(); // movementType
  if (hasDest) parsePositionConditional(cur);
  else { cur.u8(); cur.i16(); } // spinFlag + angle
  return pos;
}

/** Position.FromPacket: u16 region + f32×3 (X,Z,Y) + i16 angle */
function parsePosition(cur: Cursor): Pos {
  const region = cur.u16();
  const x = cur.f32(), z = cur.f32(), y = cur.f32();
  cur.i16(); // angle
  const w = regionToWorld(region, x * 10, y * 10);
  return { x: w.x, y: w.y, z, region };
}

/** Position.FromPacketConditional(false): u16 region + i16×3 (worldId omitted) */
function parsePositionConditional(cur: Cursor): Pos {
  const region = cur.u16();
  const ix = cur.i16(), iz = cur.i16(), iy = cur.i16();
  const w = regionToWorld(region, ix, iy);
  return { x: w.x, y: w.y, z: iz / 10, region };
}

/** State.Deserialize (Rigid): life/unk/motion/body/red + speeds + buffs */
function parseState(cur: Cursor): { life: number; motion: number } {
  const life = cur.u8();
  cur.u8(); // unk (>Thailand)
  const motion = cur.u8();
  cur.u8(); // bodyState
  cur.u8(); // hasRedArrow (>Vietnam193)
  cur.f32(); cur.f32(); cur.f32(); // walk/run/berzerk speeds
  const buffCount = cur.u8();
  for (let i = 0; i < buffCount; i++) {
    cur.u32(); cur.u32(); // skillId + token (trailing bool skipped: needs SkillData)
  }
  return { life, motion };
}

/** ParseBionicDetails: u32 uniqueId + Movement + State */
function parseBionic(cur: Cursor): { uniqueId: number; pos: Pos; life: number; motion: number } {
  const uniqueId = cur.u32();
  const pos = parseMovement(cur);
  const st = parseState(cur);
  return { uniqueId, pos, life: st.life, motion: st.motion };
}

function parsePositionFromSpawn(cur: Cursor): Pos {
  return parsePosition(cur);
}

// ---------------------------------------------------------------- inventory

/** RentInfo (Rigid > Thailand): u32 type + per-type fields */
function parseRent(cur: Cursor): void {
  const type = cur.u32();
  switch (type) {
    case 1: cur.u16(); cur.u32(); cur.u32(); break;
    case 2: cur.u16(); cur.u16(); cur.u32(); break;
    case 3: cur.u16(); cur.u16(); cur.u32(); cur.u32(); cur.u32(); break;
    default: break; // type0 → nothing
  }
}

const isEquip = (r: RefObj) => r.type1 === 1 && r.type2 === 1;
const isStackable = (r: RefObj) => r.type2 === 3;
const isPet = (r: RefObj) => r.type2 === 2 && r.type3 === 1;
const isTransmonster = (r: RefObj) => r.type2 === 2 && r.type3 === 2;
const isMagicCube = (r: RefObj) => r.type2 === 2 && r.type3 === 3;
const isTrading = (r: RefObj) => isStackable(r) && r.type3 === 8;
const isGoodBox = (r: RefObj) => isTrading(r) && r.type4 === 3;

/**
 * InventoryItem.FromPacket — returns null when the item id is unknown to
 * refdata (would desync the stream: caller must treat as fatal for the packet).
 */
function parseInventoryItem(cur: Cursor, ref: RefData): InvItem {
  const slot = cur.u8();
  parseRent(cur);
  const itemId = cur.u32();
  const rec = ref.get(itemId);
  if (!rec) throw new ParseError(`unknown item template ${itemId} (load ItemData)`);
  let count = 1;
  if (isEquip(rec)) {
    cur.u8(); // equip slot
    // Rigid: 4 binding options with fixed count
    for (let i = 0; i < 4; i++) { cur.u8(); cur.u32(); cur.u32(); }
    cur.u8(); // optLevel
    cur.u8(); // optGrade
    const bindCount = cur.u8();
    for (let i = 0; i < bindCount; i++) { cur.u8(); cur.u32(); cur.u32(); }
    const magicCount = cur.u8();
    for (let i = 0; i < magicCount; i++) { cur.u32(); cur.u32(); }
  } else if (isPet(rec)) {
    cur.u8(); // petOptLevel
    if (rec.type4 === 5) {
      // petItemParse: slotId, petType, expType, exp, expToNext, status, level, prevType
      cur.u32(); cur.u8(); cur.u8(); cur.u32(); cur.u32(); cur.u32(); cur.u8(); cur.u8();
      // Rigid recursive: petItemParse + prevPetLevel
      cur.u32(); cur.u8(); cur.u8(); cur.u32(); cur.u32(); cur.u32(); cur.u8(); cur.u8(); cur.u8();
    }
    cur.u32(); // prevItemId
  } else if (isTransmonster(rec)) {
    cur.u8(); cur.u32(); cur.u32();
  } else if (isMagicCube(rec)) {
    cur.u8();
  } else if (isGoodBox(rec)) {
    cur.u32();
  } else if (isStackable(rec)) {
    count = cur.u8();
    for (let i = 0; i < count; i++) cur.u32();
  }
  return { slot, itemId, ref: rec, count };
}

function parseInventory(cur: Cursor, ref: RefData): InvItem[] {
  const capacity = cur.u8();
  const amount = cur.u8();
  void capacity;
  const items: InvItem[] = [];
  for (let i = 0; i < amount; i++) items.push(parseInventoryItem(cur, ref));
  return items;
}

// ---------------------------------------------------------------- spawning

function spawnRecord(cur: Cursor, ref: RefData, group: boolean): Entity {
  const refObjId = cur.u32();
  if (refObjId === 0xffffffff) throw new ParseError('spell-area marker');
  if (refObjId === 0xfffffffe) { cur.u32(); cur.u32(); throw new ParseError('spell-area marker2'); }
  const rec = ref.get(refObjId);
  if (!rec) throw new ParseError(`unknown refObj ${refObjId}`);

  const t1 = rec.type1, t2 = rec.type2, t3 = rec.type3, t4 = rec.type4;

  if (t1 === 1 && t2 === 1) {
    // PLAYER: scale, hwan(>JO), pvpCape(>TH), autoInvest, arch(>CN), inv items…
    cur.u8(); cur.u8(); cur.u8(); cur.u8(); cur.u8(); cur.u8();
    const invSize = cur.u8();
    void invSize;
    const itemCount = cur.u8();
    for (let i = 0; i < itemCount; i++) {
      const itemId = cur.u32();
      const itemRec = ref.get(itemId);
      if (!itemRec) throw new ParseError(`unknown player item ${itemId}`);
      // player inventory item branch — same shape as InventoryItem minus slot/rent
      if (isEquip(itemRec)) {
        cur.u8();
        for (let b = 0; b < 4; b++) { cur.u8(); cur.u32(); cur.u32(); }
        cur.u8(); cur.u8();
        const bc = cur.u8();
        for (let b = 0; b < bc; b++) { cur.u8(); cur.u32(); cur.u32(); }
        const mc = cur.u8();
        for (let b = 0; b < mc; b++) { cur.u32(); cur.u32(); }
      } else if (isStackable(itemRec)) {
        const c = cur.u8();
        for (let b = 0; b < c; b++) cur.u32();
      } else if (isPet(itemRec)) {
        cur.u8(); if (itemRec.type4 === 5) { cur.u32(); cur.u8(); cur.u8(); cur.u32(); cur.u32(); cur.u32(); cur.u8(); cur.u8(); cur.u32(); cur.u8(); cur.u8(); cur.u8(); } cur.u32();
      } else if (isTransmonster(itemRec)) { cur.u8(); cur.u32(); cur.u32(); }
      else if (isMagicCube(itemRec)) { cur.u8(); }
      else if (isGoodBox(itemRec)) { cur.u32(); }
    }
    // skills: same loop as Skills.FromPacket
    cur.u8();
    while (cur.u8() === 1) { cur.u32(); cur.u8(); }
    cur.u8();
    while (cur.u8() === 1) { cur.u32(); cur.u8(); }
    // name, position, bionic state — SpawnedPlayer.Deserialize tail
    const name = cur.str();
    const pos = parsePositionFromSpawn(cur);
    const st = parseState(cur);
    void st; void name;
    if (!group) { cur.u8(); } // motionState tail for type1|4 single spawn
    return { uniqueId: 0, ref: rec, pos, kind: 'player', name } as PlayerEntity;
  }

  if (t1 === 1 && t2 === 2 && t3 === 1) {
    // MONSTER
    const b = parseBionic(cur);
    // NpcTalk: u8 hasText, [u8 hasAction, u32 actionNpc] (Rigid branch)
    const hasText = cur.u8();
    if (hasText === 1) {
      cur.str(); // npcText
      const hasAction = cur.u8();
      if (hasAction === 1) cur.u32();
    }
    const rarity = cur.u8();
    cur.u32(); // >Chinese && !Japanese (Rigid: present)
    if (t4 === 2 || t4 === 3) cur.u8();
    if (!group) cur.u8(); // motionState tail
    const e: MonsterEntity = {
      kind: 'monster', uniqueId: b.uniqueId, ref: rec, pos: b.pos,
      name: rec.objName, level: 1, hp: 100, maxHp: 100,
      alive: b.life !== 2, rarity, // LifeState.Dead =2
    };
    return e;
  }

  if (t1 === 3) {
    // GROUND ITEM
    let optLevel = 0, gold = 0, ownerName = '';
    const isGold = isStackable(rec) && rec.type3 === 5 && rec.type4 === 0;
    const isQuest = isStackable(rec) && rec.type3 === 9;
    if (isEquip(rec)) optLevel = cur.u8();
    else if (isGold) gold = cur.u32();
    else if (isQuest || isTrading(rec)) ownerName = cur.str();
    const uniqueId = cur.u32();
    const pos = parsePositionFromSpawn(cur);
    const hasOwner = cur.u8() !== 0;
    if (hasOwner) cur.u32();
    const rarity = cur.u8();
    if (!group) { cur.u8(); cur.u32(); } // dropSource + dropUID (non-RuSro)
    void ownerName;
    const e: ItemEntity = { kind: 'item', uniqueId, ref: rec, pos, gold, hasOwner, rarity, optLevel };
    return e;
  }

  if (t1 === 4) {
    // PORTAL
    const hasDest = cur.u8();
    if (hasDest) parsePositionConditional(cur);
    if (!group) cur.u8(); // motionState tail
    return { kind: 'other', uniqueId: 0, ref: rec, pos: { x: 0, y: 0, z: 0, region: 0 } };
  }

  // NPC default: bionic + talk
  const b = parseBionic(cur);
  const hasText = cur.u8();
  if (hasText === 1) {
    cur.str();
    const hasAction = cur.u8();
    if (hasAction === 1) cur.u32();
  }
  if (!group) cur.u8();
  return { kind: 'npc', uniqueId: b.uniqueId, ref: rec, pos: b.pos, name: rec.objName };
}

// ---------------------------------------------------------------- character

function parseCharacterData(cur: Cursor, ref: RefData): SelfState {
  cur.u32(); // serverTimestamp
  cur.u32(); // modelId
  cur.u8(); // scale
  const level = cur.u8();
  cur.u8(); // maxLevel
  const exp = cur.i64();
  cur.u32(); // skillExp
  const gold = cur.i64();
  cur.u32(); // skillPoints
  cur.u16(); // statPoints
  cur.u8(); // berzerkPoints
  cur.u32(); // expChunk
  const hp = cur.i32();
  const mp = cur.i32();
  cur.u8(); // autoInvest
  cur.u8(); cur.u16(); cur.u32(); // dailyPK, totalPK, pkPenalty
  cur.u8(); // berzerkLevel (>=Thailand)
  cur.u8(); // pvpFlag (>Thailand)
  // >=Chinese block (Rigid: yes): u8, u32 vip, u8, [Rigid: 12 bytes], u8 cap, u16
  cur.u8(); cur.u32(); cur.u8(); cur.bytes(12); cur.u8(); cur.u16();
  const inventory = parseInventory(cur, ref);
  parseInventory(cur, ref); // avatars (>=Thailand)
  parseInventory(cur, ref); // job2 bag (>Vietnam)
  parseInventory(cur, ref); // job2 bag 2
  // Skills.FromPacket
  cur.u8();
  while (cur.u8() === 1) { cur.u32(); cur.u8(); }
  cur.u8();
  while (cur.u8() === 1) { cur.u32(); cur.u8(); }
  // QuestLog.FromPacket
  const doneCount = cur.u16();
  for (let i = 0; i < doneCount; i++) cur.u32();
  const activeCount = cur.u8();
  for (let i = 0; i < activeCount; i++) {
    cur.u32(); // questId
    cur.u8(); cur.u8(); // achievement, requiredShare (>=Chinese: +2 unknowns)
    cur.u8(); cur.u8();
    const qtype = cur.u8();
    if (qtype & 0x04) cur.i32(); // Time
    if (qtype & 0x08) cur.u8(); // Status
    if (qtype & 0x10) {
      const oc = cur.u8();
      for (let j = 0; j < oc; j++) {
        cur.u8(); cur.u8(); cur.str();
        const tc = cur.u8();
        for (let k = 0; k < tc; k++) cur.u32();
      }
    }
    if (qtype & 0x40) {
      const nc = cur.u8();
      for (let j = 0; j < nc; j++) cur.u32();
    }
  }
  cur.u8(); // unknown
  const themeCount = cur.u32(); // >Thailand
  for (let i = 0; i < themeCount; i++) { cur.u32(); cur.u32(); cur.u32(); }
  // ParseBionicDetails
  const b = parseBionic(cur);
  const name = cur.str();
  // JobInfo (>Vietnam): name, title, rank, type, level, exp(i64)
  cur.str(); cur.u8(); cur.u8(); cur.u8(); cur.u8(); cur.i64();
  const state: SelfState = {
    uniqueId: b.uniqueId, pos: b.pos, hp, maxHp: hp, mp, maxMp: mp,
    level, exp, gold, name, lifeState: b.life, inventory,
  };
  // Tail (flags vary; nothing after it is needed): tolerate early end.
  try {
    cur.u8(); // pvpState
    const onTransport = cur.u8() !== 0;
    cur.u8(); // inCombat
    cur.u8(); // >=Chinese unknown
    if (onTransport) cur.u32();
    cur.u32(); // >=Chinese
    cur.u8(); // >Vietnam
    cur.u8(); // pvpDress
  } catch { /* end of packet — fine */ }
  return state;
}

// ---------------------------------------------------------------- world

export class World {
  entities = new Map<number, Entity>();
  self: SelfState | null = null;
  private charBuf: Uint8Array[] = [];
  private group: { type: number; amount: number; buf: number[] } | null = null;

  constructor(private readonly ref: RefData, private readonly ev: WorldEvents) {}

  reset(): void {
    this.entities.clear();
    this.self = null;
    this.charBuf = [];
    this.group = null;
  }

  private log(level: 'info' | 'warn' | 'error', msg: string): void {
    this.ev.onLog?.(level, msg);
  }

  handle(opcode: number, payload: Uint8Array): void {
    try {
      switch (opcode) {
        case OP.CHAR_BEGIN: this.charBuf = []; return;
        case OP.CHAR_CHUNK: this.charBuf.push(payload); return;
        case OP.CHAR_END: {
          const total = this.charBuf.reduce((n, b) => n + b.length, 0);
          const merged = new Uint8Array(total);
          let off = 0;
          for (const b of this.charBuf) { merged.set(b, off); off += b.length; }
          this.charBuf = [];
          const st = parseCharacterData(new Cursor(merged), this.ref);
          this.self = st;
          this.ev.onSelfVitals?.();
          this.log('info', `character data: ${st.name} lv${st.level} hp ${st.hp}/${st.maxHp} gold ${st.gold} inv ${st.inventory.length}`);
          return;
        }
        case OP.SPAWN: {
          const e = spawnRecord(new Cursor(payload), this.ref, false);
          if (e.uniqueId) { this.entities.set(e.uniqueId, e); this.ev.onSpawn?.(e); }
          return;
        }
        case OP.DESPAWN: {
          const cur = new Cursor(payload);
          const id = cur.u32();
          const e = this.entities.get(id);
          this.entities.delete(id);
          this.ev.onDespawn?.(id, e);
          return;
        }
        case OP.GROUP_BEGIN: {
          const cur = new Cursor(payload);
          this.group = { type: cur.u8(), amount: cur.u16(), buf: [] };
          return;
        }
        case OP.GROUP_DATA: {
          if (this.group) for (const b of payload) this.group.buf.push(b);
          return;
        }
        case OP.GROUP_END: {
          const g = this.group;
          this.group = null;
          if (!g) return;
          const cur = new Cursor(new Uint8Array(g.buf));
          for (let i = 0; i < g.amount; i++) {
            try {
              if (g.type === 0x01) {
                const e = spawnRecord(cur, this.ref, true);
                if (e.uniqueId) { this.entities.set(e.uniqueId, e); this.ev.onSpawn?.(e); }
              } else if (g.type === 0x02) {
                const id = cur.u32();
                const e = this.entities.get(id);
                this.entities.delete(id);
                this.ev.onDespawn?.(id, e);
              } else {
                this.log('warn', `group type 0x${g.type.toString(16)} ignored`);
                break;
              }
            } catch (err) {
              this.log('warn', `group spawn parse failed at index ${i}: ${(err as Error).message}`);
              break; // abandon remainder of THIS group only
            }
          }
          return;
        }
        case OP.MOVE: {
          const cur = new Cursor(payload);
          const id = cur.u32();
          // MotionFromPacket: hasDest → Conditional; hasSource → region + i16/10,f32,i16/10
          const hasDest = cur.u8();
          if (hasDest) parsePositionConditional(cur);
          else { cur.u8(); cur.i16(); }
          const hasSource = cur.u8();
          if (hasSource) {
            const region = cur.u16();
            const sx = cur.i16() / 10;
            const sz = cur.f32();
            const sy = cur.i16() / 10;
            const w = regionToWorld(region, sx * 10, sy * 10);
            const target = id === this.self?.uniqueId ? this.self : this.entities.get(id);
            if (target) { target.pos.x = w.x; target.pos.y = w.y; target.pos.z = sz; target.pos.region = region; }
          }
          return;
        }
        case OP.STATUS: {
          const cur = new Cursor(payload);
          const id = cur.u32();
          cur.u16(); // source
          const mask = cur.u8();
          const isSelf = id === this.self?.uniqueId;
          if (mask === 1 || mask === 3) {
            const hp = cur.i32();
            if (isSelf && this.self) {
              this.self.hp = hp;
              this.self.lifeState = hp > 0 ? 1 : 2; // LifeState:1=Alive,2=Dead
              this.ev.onSelfVitals?.();
            }
            else if (!isSelf) {
              const t = this.entities.get(id);
              if (t && t.kind === 'monster') { t.hp = hp; if (hp <= 0) t.alive = false; }
            }
          }
          if (mask === 2 || mask === 3) {
            const mp = cur.i32();
            if (isSelf && this.self) { this.self.mp = mp; this.ev.onSelfVitals?.(); }
          }
          return;
        }
        case OP.EXP: {
          const cur = new Cursor(payload);
          const id = cur.u32();
          const amount = cur.i64();
          this.ev.onExp?.(id, amount);
          return;
        }
        case OP.STATS: return; // attack/def numbers — not needed by the brain
        default: return;
      }
    } catch (err) {
      if (err instanceof ParseError) {
        this.log('error', `parse 0x${opcode.toString(16)} failed: ${err.message}`);
      } else {
        throw err;
      }
    }
  }

  /** nearest alive monster within radius of center */
  nearestMonster(cx: number, cy: number, radius: number): MonsterEntity | null {
    let best: MonsterEntity | null = null;
    let bestD = radius * radius;
    for (const e of this.entities.values()) {
      if (e.kind !== 'monster' || !e.alive) continue;
      const dx = e.pos.x - cx, dy = e.pos.y - cy;
      const d = dx * dx + dy * dy;
      if (d <= bestD) { bestD = d; best = e; }
    }
    return best;
  }

  /** nearest loot item near a point */
  nearestItem(cx: number, cy: number, radius: number): ItemEntity | null {
    let best: ItemEntity | null = null;
    let bestD = radius * radius;
    for (const e of this.entities.values()) {
      if (e.kind !== 'item') continue;
      const dx = e.pos.x - cx, dy = e.pos.y - cy;
      const d = dx * dx + dy * dy;
      if (d <= bestD) { bestD = d; best = e; }
    }
    return best;
  }
}
