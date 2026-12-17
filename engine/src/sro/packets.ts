/**
 * C→S packet builders (opcodes verified against OasisBot reference —
 * independent rewrite, no code copied). Framing is applied by the caller
 * (SroStreamParser/buildPacket in sro/stream.ts).
 *
 * Wire layout: [u8 cmd=1 Execute][u8 ActionType][u8 ActionTarget][params]
 */

export function worldToRegion(x: number, y: number): { region: number; ox: number; oy: number } {
  const sectorX = Math.floor(x / 192) + 135;
  const sectorY = Math.floor(y / 192) + 92;
  const region = ((sectorY & 0xff) << 8) | (sectorX & 0xff);
  const ox = Math.round((x - (sectorX - 135) * 192) * 10);
  const oy = Math.round((y - (sectorY - 92) * 192) * 10);
  return { region, ox, oy };
}

export function regionToWorld(region: number, ox: number, oy: number): { x: number; y: number } {
  const sectorX = region & 0xff;
  const sectorY = (region >> 8) & 0xff;
  return { x: (sectorX - 135) * 192 + ox / 10, y: (sectorY - 92) * 192 + oy / 10 };
}

function u16(v: number): number[] { return [v & 0xff, (v >> 8) & 0xff]; }
function u32(v: number): number[] { return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]; }
function i16(v: number): number[] { return u16(v < 0 ? v + 0x10000 : v); }

export const OP_MOVE = 0x7021;
export const OP_SELECT = 0x7045;
export const OP_DESELECT = 0x704b;
export const OP_ACTION = 0x7074;
export const OP_USE_ITEM = 0x704c;
export const OP_BERZERK = 0x70a7;

/** 0x7021 move payload: [u8 1][u16 region][i16 offX][i16 offZ][i16 offY] tenths of world unit */
export function buildMove(x: number, y: number, z: number): number[] {
  const { region, ox, oy } = worldToRegion(x, y);
  return [1, ...u16(region), ...i16(ox), ...i16(oy), ...i16(Math.round(z * 10))];
}

/** 0x7045 select target payload: [u32 uniqueId] */
export function buildSelect(uniqueId: number): number[] {
  return u32(uniqueId);
}

/** 0x704B deselect payload: [u32 uniqueId] */
export function buildDeselect(uniqueId: number): number[] {
  return u32(uniqueId);
}

export const ActionCmd = { Execute: 1 } as const;
export const ActionType = { BasicAttack: 1, Pickup: 2, SkillCast: 4 } as const;
export const ActionTarget = { Entity: 1 } as const;

/** 0x7074 action: [u8 cmd][u8 type][u8 target][params] */
function buildAction(type: number, params: number[]): number[] {
  return [ActionCmd.Execute, type, ActionTarget.Entity, ...params];
}

/** auto-attack a monster: [1,1,1,u32 target] */
export function buildBasicAttack(targetId: number): number[] {
  return buildAction(ActionType.BasicAttack, u32(targetId));
}

/** pickup a ground item: [1,2,1,u32 uid] */
export function buildPickup(itemUniqueId: number): number[] {
  return buildAction(ActionType.Pickup, u32(itemUniqueId));
}

/** cast skill at target: [1,4,u32 skillId,1,u32 target] (Rigid: no pre-target u8) */
export function buildCastSkill(skillId: number, targetId: number): number[] {
  return buildAction(ActionType.SkillCast, [...u32(skillId), ActionTarget.Entity, ...u32(targetId)]);
}

/** 0x704C use inventory item: [u8 slot][i32 templateId] — returns true on 0xB04C byte1==1 */
export function buildUseItem(slot: number, templateId: number): number[] {
  return [slot, ...u32(templateId)];
}

export const OP_RESURRECT = 0x3053;

/**
 * 0x3053 resurrect request (C→S, from DeadHandler reference):
 *   mode1 = resurrect at bind/save point (town)
 *   mode2 = resurrect at current spot (free, used for level <10)
 * Payload: [u8 mode]. Only accepted while actually dead.
 */
export function buildResurrect(mode: 1 | 2): number[] {
  return [mode];
}

/** 0x70A7 berzerk toggle: [u8 on] */
export function buildBerzerk(on: boolean): number[] {
  return [on ? 1 : 0];
}
