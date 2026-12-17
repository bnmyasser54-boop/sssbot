import type { Account, ChatChannel, LogLevel, Stats } from '../types';
import { ACTIVITY_TEMPLATES, INCOMING_CHAT, LOOT_NAMES, MOBS_BY_REGION, RUNNING_LOGS } from '../data/mock';
import { getCharacter } from './hub';
import { clamp, jitter, pick, randInt } from './format';

export interface TickLog {
  level: LogLevel;
  text: string;
}

export interface TickUpdate {
  id: string;
  activity: string;
  hp: number;
  stats: Partial<Stats>;
  logs: TickLog[];
  chat: { channel: ChatChannel; from: string; text: string } | null;
}

function fill(template: string, mobName: string): string {
  return template
    .replaceAll('{mob}', mobName)
    .replaceAll('{dmg}', String(randInt(1800, 7200)))
    .replaceAll('{exp}', String(randInt(900, 2400)))
    .replaceAll('{gold}', String(randInt(1200, 4800)))
    .replaceAll('{item}', pick(LOOT_NAMES))
    .replaceAll('{n}', String(randInt(6, 24)));
}

/** Builds one simulation step for every account whose bot is currently running. */
export function buildTick(accounts: Account[]): TickUpdate[] {
  const updates: TickUpdate[] = [];
  for (const account of accounts) {
    if (account.bot !== 'running') continue;
    const character = getCharacter(account);
    if (!character) continue;

    const mobs = MOBS_BY_REGION[account.training.region] ?? MOBS_BY_REGION.Donwhang;
    const mob = pick(mobs.filter((m) => m.type !== 'unique'));
    const activity = fill(pick(ACTIVITY_TEMPLATES), mob.name);

    const kills = Math.random() < 0.65 ? randInt(1, 2) : 0;
    const gold = kills * randInt(900, 1700);
    const exp = kills * randInt(700, 1400);

    const logs: TickLog[] = [];
    if (Math.random() < 0.85) {
      const line = pick(RUNNING_LOGS);
      logs.push({ level: line.level, text: fill(line.text, mob.name) });
    }

    const chat =
      Math.random() < 0.22
        ? (() => {
            const c = pick(INCOMING_CHAT);
            return { channel: c.channel as ChatChannel, from: c.from, text: c.text };
          })()
        : null;

    const level = character.level;
    const baseExp = account.stats.expPerHour || 4200 * level;
    const baseGold = account.stats.goldPerHour || 12500 * level;
    const baseKills = account.stats.killsPerHour || 7 * level;
    const baseItems = account.stats.itemsPerHour || 0.6 * level;
    const baseSp = account.stats.spPerHour || 190 * level;

    updates.push({
      id: account.id,
      activity,
      hp: clamp(character.hp + randInt(-8, 7), 48, 100),
      stats: {
        kills,
        goldGained: gold,
        expGained: exp,
        spGained: kills * randInt(12, 34),
        itemsLooted: Math.random() < 0.15 ? 1 : 0,
        seconds: 2.5,
        expPerHour: jitter(baseExp, 0.03),
        goldPerHour: jitter(baseGold, 0.03),
        killsPerHour: jitter(baseKills, 0.03),
        itemsPerHour: jitter(baseItems, 0.04),
        spPerHour: jitter(baseSp, 0.03),
      },
      logs,
      chat,
    });
  }
  return updates;
}
