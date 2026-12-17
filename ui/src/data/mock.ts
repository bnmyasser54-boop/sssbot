import {
  Backpack,
  ChartColumn,
  Compass,
  MessageSquare,
  Package,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Swords,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type {
  Account,
  Character,
  ChatChannel,
  ChatMessage,
  GeneralConfig,
  InventoryItem,
  ItemsConfig,
  ItemIcon,
  LogLevel,
  PageKey,
  PartyMember,
  ProtectionConfig,
  Rarity,
  SkillsConfig,
  Stats,
  TrainingConfig,
  Weapon,
} from '../types';

export interface PageDef {
  key: PageKey;
  label: string;
  description: string;
  inGame: boolean;
  icon: LucideIcon;
}

export const PAGES: PageDef[] = [
  { key: 'general', label: 'General', description: 'Account login, character selection and client settings', inGame: false, icon: UserRound },
  { key: 'training', label: 'Training', description: 'Training area, avoidance and berzerk behaviour', inGame: true, icon: Swords },
  { key: 'skills', label: 'Skills', description: 'Attack skills, imbue and active buffs', inGame: true, icon: Sparkles },
  { key: 'protection', label: 'Protection', description: 'Potion limits, bad status and return to town rules', inGame: true, icon: ShieldCheck },
  { key: 'party', label: 'Party', description: 'Party members, auto party and party buffing', inGame: true, icon: Users },
  { key: 'inventory', label: 'Inventory', description: 'Character inventory and item properties', inGame: true, icon: Backpack },
  { key: 'items', label: 'Items', description: 'Pickup settings, item filter and shopping', inGame: true, icon: Package },
  { key: 'map', label: 'Map', description: 'Minimap, current position and saved training areas', inGame: true, icon: Compass },
  { key: 'statistics', label: 'Statistics', description: 'Session tracking and per-hour prognosis', inGame: true, icon: ChartColumn },
  { key: 'chat', label: 'Chat', description: 'Global, party and private channels', inGame: true, icon: MessageSquare },
  { key: 'log', label: 'Log', description: 'Bot messages filtered by level', inGame: false, icon: ScrollText },
];

export const SERVERS = ['Zenger Online', 'Venice', 'Olympus', 'Troy', 'Sparta', 'Alexander', 'Aege'];
export const GATEWAYS = ['Gateway 1', 'Gateway 2', 'Gateway 3', 'Gateway 4'];
export const CLIENTS = [
  'Rigid (iSRO 2015)',
  'Vietnam (vSRO 188)',
  'Vietnam (vSRO 193)',
  'Global (iSRO)',
  'Turkey (TRSRO)',
  'Taiwan (Digeam)',
  'China (ICCGame)',
];
export const BOT_VERSION = '0.1.0';

export const DEGREES = Array.from({ length: 13 }, (_, i) => {
  const n = i + 1;
  const suffix = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${suffix} degree`;
});

export const LOGIN_STEPS = [
  'Connecting to gateway',
  'Authenticating credentials',
  'Loading character list',
  'Entering world',
];

export const AVOID_TYPES = [
  'General',
  'Champion',
  'Giant',
  'Party General',
  'Party Champion',
  'Party Giant',
  'Unique',
  'Strong',
  'Elite',
  'Party Elite',
];

export const TOWN_REASONS = [
  'Dead with delay of',
  'Stop bot when back in town',
  'No arrows / bolts left',
  'Full inventory',
  'Full pet inventory',
  'No HP Potions left',
  'No MP Potions left',
  'Equipment durability low',
  'Level up',
];

export interface TrainingArea {
  id: string;
  name: string;
  region: string;
  x: number;
  y: number;
  radius: number;
  mob: string;
  mobLevel: number;
}

export const TRAINING_AREAS: TrainingArea[] = [
  { id: 'donwhang', name: 'Mangyang Field', region: 'Donwhang', x: 362, y: 1204, radius: 80, mob: 'Mangyang', mobLevel: 86 },
  { id: 'taklamakan', name: 'Bunwang Camp', region: 'Taklamakan', x: -1412, y: 2060, radius: 90, mob: 'Bunwang', mobLevel: 98 },
  { id: 'roc', name: 'Mach Pass', region: 'Roc Mountain', x: 2230, y: -880, radius: 70, mob: "Demon 'El Mach'", mobLevel: 104 },
  { id: 'jangan', name: 'Tiger Gate', region: 'Jangan', x: 120, y: 340, radius: 60, mob: 'Tiger Girl', mobLevel: 20 },
  { id: 'hotan', name: 'Spider Valley', region: 'Hotan', x: -760, y: 1540, radius: 75, mob: 'White Spider', mobLevel: 72 },
];

export interface Mob {
  name: string;
  level: number;
  type: 'normal' | 'champion' | 'giant' | 'unique';
}

export const MOBS_BY_REGION: Record<string, Mob[]> = {
  Donwhang: [
    { name: 'Mangyang', level: 86, type: 'normal' },
    { name: 'Mangyang', level: 87, type: 'champion' },
    { name: 'Meotban', level: 84, type: 'normal' },
    { name: 'Earth Ghost', level: 88, type: 'giant' },
    { name: 'Uruchi', level: 40, type: 'unique' },
  ],
  Taklamakan: [
    { name: 'Bunwang', level: 98, type: 'normal' },
    { name: 'Small Bunwang', level: 95, type: 'normal' },
    { name: 'Bunwang', level: 99, type: 'champion' },
    { name: 'Scorpion', level: 100, type: 'giant' },
    { name: 'Captain Ivy', level: 80, type: 'unique' },
  ],
  'Roc Mountain': [
    { name: "Demon 'El Mach'", level: 104, type: 'normal' },
    { name: 'Mach', level: 102, type: 'normal' },
    { name: 'Mach', level: 103, type: 'champion' },
    { name: 'Demon', level: 105, type: 'giant' },
    { name: 'Yuno', level: 90, type: 'unique' },
  ],
  Jangan: [
    { name: 'Mangyang', level: 18, type: 'normal' },
    { name: 'Yeoowe', level: 16, type: 'normal' },
    { name: 'Bugghost', level: 20, type: 'champion' },
    { name: 'Tiger Girl', level: 20, type: 'unique' },
  ],
  Hotan: [
    { name: 'White Spider', level: 72, type: 'normal' },
    { name: 'Mu-hak', level: 74, type: 'normal' },
    { name: 'Tarim Lich', level: 75, type: 'champion' },
    { name: 'Isyutaru', level: 60, type: 'unique' },
  ],
};

export interface SkillDef {
  id: string;
  name: string;
  type: string;
  level: number;
  note: string;
}

export const SKILLS: Record<Weapon, SkillDef[]> = {
  spear: [
    { id: 'soul-spear', name: 'Soul Spear [2 Chains]', type: 'Attack', level: 90, note: 'Primary nuke' },
    { id: 'flame-wave', name: 'Flame Wave', type: 'Attack · AoE', level: 88, note: 'Knock-back' },
    { id: 'blood-blossom', name: 'Blood Blossom', type: 'Attack', level: 86, note: 'Bleed' },
    { id: 'soul-cut-spear', name: 'Soul Cut Spear', type: 'Attack', level: 84, note: '' },
    { id: 'firewall', name: 'Firewall', type: 'Field · Fire', level: 80, note: 'Cast at target position' },
    { id: 'ice-wall', name: 'Ice Wall', type: 'Field · Cold', level: 78, note: 'Freeze chance' },
    { id: 'chain-lightning', name: 'Chain Lightning', type: 'Attack · Lightning', level: 76, note: '' },
  ],
  sword: [
    { id: 'flame-sword-wind', name: 'Flame Sword Wind', type: 'Attack', level: 100, note: 'Primary nuke' },
    { id: 'sword-dance', name: 'Sword Dance', type: 'Attack · AoE', level: 98, note: 'Knock-down' },
    { id: 'bloody-fan', name: 'Bloody Fan', type: 'Attack', level: 96, note: 'Bleed' },
    { id: 'hidden-pipe', name: 'Hidden Pipe', type: 'Attack', level: 94, note: '' },
    { id: 'fire-wall-sword', name: 'Fire Wall', type: 'Field · Fire', level: 90, note: '' },
    { id: 'chain-thunder', name: 'Piercing Thunder', type: 'Attack · Lightning', level: 88, note: '' },
  ],
  bow: [
    { id: 'strong-bow', name: 'Strong Bow', type: 'Attack', level: 90, note: 'Primary attack' },
    { id: 'arrow-combo', name: 'Arrow Combo', type: 'Attack', level: 88, note: '2 hits' },
    { id: 'hawk-shot', name: 'Hawk Shot', type: 'Attack', level: 86, note: 'Long range' },
    { id: 'anti-devil-bow', name: "Anti Devil's Bow", type: 'Attack', level: 84, note: 'Stun chance' },
    { id: 'power-bow', name: 'Power', type: 'Buff', level: 82, note: 'STR increase' },
  ],
  glaive: [
    { id: 'cheolsalam', name: 'Heuksal Cheolsalam', type: 'Attack', level: 70, note: 'Primary attack' },
    { id: 'ghost-spear', name: 'Ghost Spear Attack', type: 'Attack', level: 68, note: '' },
    { id: 'chain-spear', name: 'Chain Spear', type: 'Attack', level: 66, note: 'Multi-hit' },
    { id: 'soul-spear-glaive', name: 'Soul Spear', type: 'Attack', level: 64, note: '' },
    { id: 'glaive-passive', name: 'Heuksal Mastery', type: 'Passive', level: 70, note: 'Always active' },
  ],
  dagger: [
    { id: 'soul-detonation', name: 'Soul Detonation', type: 'Attack', level: 60, note: 'Primary attack' },
    { id: 'stab', name: 'Stab', type: 'Attack', level: 58, note: '' },
    { id: 'stealth', name: 'Stealth', type: 'Buff', level: 56, note: 'Hidden movement' },
    { id: 'dagger-desire', name: 'Dagger Desire', type: 'Buff', level: 54, note: 'Critical rate' },
  ],
  staff: [
    { id: 'heal', name: 'Heal', type: 'Cure', level: 90, note: 'Party heal' },
    { id: 'recovery-division', name: 'Recovery Division', type: 'Cure · Field', level: 88, note: '' },
    { id: 'bless-spell', name: 'Bless Spell', type: 'Buff', level: 86, note: 'Damage reduction' },
    { id: 'holy-word', name: 'Holy Word', type: 'Buff', level: 84, note: 'Healing bonus' },
  ],
};

export interface BuffDef {
  id: string;
  name: string;
  school: string;
  desc: string;
}

export const BUFFS: BuffDef[] = [
  { id: 'grass-walk', name: 'Grass Walk', school: 'Fire', desc: '+60% movement speed' },
  { id: 'flame-body', name: 'Flame Body', school: 'Fire', desc: '+15% magical damage' },
  { id: 'cold-armor', name: 'Cold Armor', school: 'Cold', desc: '+20% physical defence' },
  { id: 'lion-shout', name: 'Lion Shout', school: 'Lightning', desc: '+12% parry ratio' },
  { id: 'holy-spell', name: 'Holy Spell', school: 'Cleric', desc: 'Cures bad status' },
];

export const IMBUES: { value: 'none' | 'fire' | 'cold' | 'lightning'; label: string }[] = [
  { value: 'none', label: 'No imbue' },
  { value: 'fire', label: 'Fire imbue' },
  { value: 'cold', label: 'Cold imbue' },
 { value: 'lightning', label: 'Lightning imbue' },
];

export const CURE_SKILLS = ['Heal', 'Holy Spell', 'Recovery Division', 'Orbital'];

export interface FilterItem {
  id: string;
  name: string;
  type: string;
  value: number;
}

export const ITEM_FILTER: FilterItem[] = [
  { id: 'gold', name: 'Gold', type: 'Currency', value: 0 },
  { id: 'seal-star', name: 'Seal of Star equipment', type: 'Equipment', value: 250000 },
  { id: 'seal-moon', name: 'Seal of Moon equipment', type: 'Equipment', value: 900000 },
  { id: 'seal-sun', name: 'Seal of Sun equipment', type: 'Equipment', value: 3200000 },
  { id: 'nova', name: 'Nova equipment', type: 'Equipment', value: 8000000 },
  { id: 'legend', name: 'Legend equipment', type: 'Equipment', value: 25000000 },
  { id: 'elixir', name: 'Elixir', type: 'Alchemy material', value: 2500000 },
  { id: 'magic-stone', name: 'Magic Stone', type: 'Alchemy material', value: 120000 },
  { id: 'attribute-stone', name: 'Attribute Stone', type: 'Alchemy material', value: 450000 },
  { id: 'lucky-stone', name: 'Lucky Stone', type: 'Alchemy material', value: 180000 },
  { id: 'return-scroll', name: 'Scroll of Return', type: 'Consumable', value: 1200 },
  { id: 'global-ticket', name: 'Global Chatting Ticket', type: 'Consumable', value: 35000 },
  { id: 'speed-potion', name: 'Speed Potion', type: 'Consumable', value: 8000 },
  { id: 'hp-potion', name: 'HP Recovery Potion', type: 'Consumable', value: 450 },
  { id: 'mp-potion', name: 'MP Recovery Potion', type: 'Consumable', value: 400 },
  { id: 'arrow', name: 'Arrow / Bolt', type: 'Ammo', value: 2 },
];

export const RARITY: Record<Rarity, { label: string; text: string; border: string; glow: string }> = {
  common: { label: 'Common', text: 'text-ink/80', border: 'border-line-2', glow: '' },
  rare: { label: 'Rare', text: 'text-accent-2', border: 'border-accent/50', glow: 'shadow-[0_0_12px_-2px_rgba(47,156,245,0.5)]' },
  'seal-star': { label: 'Seal of Star', text: 'text-accent-2', border: 'border-accent/60', glow: 'shadow-[0_0_14px_-2px_rgba(47,156,245,0.6)]' },
  'seal-moon': { label: 'Seal of Moon', text: 'text-unique', border: 'border-unique/60', glow: 'shadow-[0_0_14px_-2px_rgba(165,110,245,0.6)]' },
  'seal-sun': { label: 'Seal of Sun', text: 'text-warn', border: 'border-warn/60', glow: 'shadow-[0_0_14px_-2px_rgba(233,162,59,0.6)]' },
  nova: { label: 'Nova', text: 'text-[#2fc5b3]', border: 'border-[#2fc5b3]/60', glow: 'shadow-[0_0_14px_-2px_rgba(47,197,179,0.6)]' },
  legend: { label: 'Legend', text: 'text-bad', border: 'border-bad/60', glow: 'shadow-[0_0_14px_-2px_rgba(229,72,77,0.6)]' },
};

export const LOOT_NAMES = [
  'HP Recovery Potion (Medium)',
  'MP Recovery Potion (Medium)',
  'Magic Stone (INT)',
  'Lucky Stone',
  'Scroll of Return',
  'Elixir of Spear',
  'Speed Potion',
];

export const ACTIVITY_TEMPLATES = [
  'Attacking {mob}',
  'Attacking {mob}',
  'Moving to {mob}',
  'Searching for targets',
  'Returning to training area',
  'Casting buffs',
  'Looting nearby items',
  '{mob} defeated',
  'Berzerk mode active',
];

export const RUNNING_LOGS: { level: LogLevel; text: string }[] = [
  { level: 'debug', text: 'Path found to target ({n} nodes).' },
  { level: 'normal', text: 'Attacked {mob} for {dmg} damage.' },
  { level: 'normal', text: '{mob} died. +{exp} EXP, +{gold} gold' },
  { level: 'debug', text: 'Picked up: {item}' },
  { level: 'warning', text: 'HP below 60%, using HP potion.' },
  { level: 'normal', text: 'Cast Grass Walk on self.' },
  { level: 'debug', text: 'Avoiding Unique: Uruchi' },
  { level: 'error', text: 'Target lost - selecting a new target.' },
  { level: 'normal', text: 'Berzerk gauge full. Activating berzerk.' },
  { level: 'normal', text: 'Picked up: {item}' },
];

export const INCOMING_CHAT: { channel: ChatChannel; from: string; text: string }[] = [
  { channel: 'global', from: 'BazaarKing', text: 'WTB Seal of Moon blade, paying well' },
  { channel: 'global', from: 'Nyx', text: 'Anyone at Roc Mountain? Looking for a grind party.' },
  { channel: 'global', from: 'SilkRoad', text: 'Union recruiting active traders, pm for invite' },
  { channel: 'global', from: 'MasterLi', text: 'FGW runs every 2h, 1 tank spot left' },
  { channel: 'party', from: 'Kaelith', text: 'Next group in 10 seconds, buffs are up.' },
  { channel: 'party', from: 'Yuna', text: 'Mana circle placed, stay inside.' },
];

export const NAME_POOL: { name: string; level: number; build: string; weapon: Weapon; portrait: string | null; guild: string }[] = [
  { name: 'Ravena', level: 64, build: 'Dagger · Rogue', weapon: 'dagger', portrait: 'ravena', guild: 'Shadow Hand' },
  { name: 'Mistral', level: 71, build: 'STR Glaive · Heuksal', weapon: 'glaive', portrait: 'mistral', guild: 'Oasis' },
  { name: 'XiaoLong', level: 58, build: 'INT Sword · Bicheon', weapon: 'sword', portrait: null, guild: '' },
  { name: 'Moonlight', level: 97, build: 'INT Sword · Bicheon', weapon: 'sword', portrait: null, guild: 'Lunar' },
  { name: 'RyuKaze', level: 110, build: 'STR Bow · Pacheon', weapon: 'bow', portrait: null, guild: 'Skyward' },
  { name: 'Kaelith', level: 96, build: 'INT Staff · Cleric', weapon: 'staff', portrait: null, guild: 'Oasis' },
  { name: 'Tarkin', level: 88, build: 'STR Sword · Bicheon', weapon: 'sword', portrait: null, guild: 'Oasis' },
];

export function emptyStats(): Stats {
  return {
    expPerHour: 0,
    goldPerHour: 0,
    killsPerHour: 0,
    itemsPerHour: 0,
    spPerHour: 0,
    kills: 0,
    deaths: 0,
    goldGained: 0,
    itemsLooted: 0,
    expGained: 0,
    spGained: 0,
    levelUps: 0,
    seconds: 0,
  };
}

export function defaultTraining(region = 'Jangan'): TrainingConfig {
  return {
    x: 120,
    y: 340,
    radius: 60,
    region,
    noEnemy: 'walk',
    avoid: ['Unique'],
    avoidBehavior: 'walk',
    walkscript: '',
    useMount: true,
    castBuffs: true,
    speedDrug: false,
    useReverse: true,
    berzerkFull: true,
    berzerkCount: 5,
    ignorePillar: false,
    counterAttack: true,
  };
}

export function defaultProtection(): ProtectionConfig {
  return {
    hpPotion: { enabled: true, value: 60 },
    mpPotion: { enabled: true, value: 40 },
    vigorHp: { enabled: false, value: 35 },
    vigorMp: { enabled: false, value: 30 },
    skillHp: { enabled: false, value: 50 },
    skillMp: { enabled: false, value: 40 },
    skillName: 'Holy Spell',
    universalPills: true,
    pillSkill: false,
    petHp: { enabled: false, value: 50 },
    petHunger: { enabled: false, value: 30 },
    revivePet: false,
    autoSummonPet: false,
    backToTown: ['Stop bot when back in town', 'Full inventory', 'No HP Potions left', 'No MP Potions left', 'Equipment durability low'],
    deadDelay: 10,
    increaseInt: 0,
    increaseStr: 0,
    statPointsWhenStopped: true,
  };
}

export function defaultSkills(): SkillsConfig {
  const enabled: Record<string, boolean> = {};
  for (const list of Object.values(SKILLS)) for (const s of list) enabled[s.id] = s.type.startsWith('Attack') || s.type.startsWith('Field');
  const buffs: Record<string, boolean> = {};
  for (const b of BUFFS) buffs[b.id] = b.id !== 'holy-spell';
  return { enabled, buffs, imbue: 'fire', ordered: true, castBuffsFirst: true, resurrect: true };
}

export function defaultItems(): ItemsConfig {
  const filter: Record<string, boolean> = {};
  for (const f of ITEM_FILTER) filter[f.id] = f.value >= 120000;
  return {
    pickGold: true,
    pickItems: true,
    onlyFiltered: true,
    minDegree: DEGREES[10],
    pickupDelay: 400,
    filter,
    buyPotions: true,
    buyAmmo: false,
    shopLimit: 5000000,
  };
}

export function defaultGeneral(): GeneralConfig {
  return {
    autoLogin: true,
    loginDelay: 0,
    autoStartBot: false,
    autoCharSelect: 'first',
    autoHideClient: false,
    stayConnected: true,
    clientless: false,
    clientVisible: true,
    captcha: '',
    staticCaptcha: false,
    pendingAutoHide: true,
    pendingLogs: false,
    pendingNotify: true,
    pendingAt: 30,
  };
}

function item(
  name: string,
  kind: string,
  degree: number,
  rarity: Rarity,
  qty: number,
  value: number,
  icon: ItemIcon,
  plus?: number,
): InventoryItem {
  return { id: `itm-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, kind, degree, rarity, qty, value, icon, plus, durability: 60 + ((name.length * 7) % 40) };
}

export const WIND_INVENTORY: InventoryItem[] = [
  item('Sunlight Spear', 'Spear', 12, 'seal-sun', 1, 184000000, 'spear', 9),
  item('Moonlight Robe', 'Chest armor', 12, 'seal-moon', 1, 96000000, 'armor', 5),
  item('Nova Crown', 'Hat', 11, 'nova', 1, 142000000, 'helm', 3),
  item('Moonlight Ring', 'Ring', 11, 'seal-moon', 1, 38500000, 'ring', 4),
  item("Devil's Spirit (B)", 'Alchemy material', 0, 'legend', 1, 9800000, 'gem'),
  item("Devil's Tear", 'Alchemy material', 0, 'seal-sun', 1, 14000000, 'gem'),
  item('Elixir of Spear', 'Alchemy material', 0, 'rare', 3, 2500000, 'elixir'),
  item('Attribute Stone (Fire)', 'Alchemy material', 0, 'rare', 2, 450000, 'stone'),
  item('Darkness Stone', 'Alchemy material', 0, 'rare', 2, 620000, 'stone'),
  item('Magic Stone (INT)', 'Alchemy material', 0, 'common', 12, 120000, 'stone'),
  item('Lucky Stone', 'Alchemy material', 0, 'common', 4, 180000, 'gem'),
  item('Global Chatting Ticket', 'Consumable', 0, 'rare', 1, 35000, 'ticket'),
  item('Scroll of Return', 'Consumable', 0, 'common', 20, 1200, 'scroll'),
  item('Resurrection Scroll', 'Consumable', 0, 'common', 3, 2400, 'scroll'),
  item('Grass Walk Scroll', 'Consumable', 0, 'common', 5, 1800, 'scroll'),
  item('HP Recovery Potion (Large)', 'Consumable', 0, 'common', 87, 450, 'potion'),
  item('MP Recovery Potion (Large)', 'Consumable', 0, 'common', 64, 400, 'potion'),
  item('Speed Potion', 'Consumable', 0, 'common', 3, 8000, 'potion'),
];

export const NIGHT_INVENTORY: InventoryItem[] = [
  item('Starlight Bow', 'Bow', 11, 'seal-star', 1, 21000000, 'bow', 7),
  item('Nova Leather Armor', 'Chest armor', 11, 'nova', 1, 64000000, 'armor', 4),
  item('Arrow', 'Ammo', 0, 'common', 2400, 2, 'arrow'),
  item('Elixir of Bow', 'Alchemy material', 0, 'rare', 1, 2500000, 'elixir'),
  item('Lucky Stone', 'Alchemy material', 0, 'common', 2, 180000, 'gem'),
  item('Scroll of Return', 'Consumable', 0, 'common', 12, 1200, 'scroll'),
  item('HP Recovery Potion (Medium)', 'Consumable', 0, 'common', 42, 300, 'potion'),
  item('MP Recovery Potion (Medium)', 'Consumable', 0, 'common', 31, 260, 'potion'),
  item('Speed Potion', 'Consumable', 0, 'common', 2, 8000, 'potion'),
];

export const SILVER_INVENTORY: InventoryItem[] = [
  item('Moonlight Blade', 'Sword', 12, 'seal-moon', 1, 88000000, 'sword', 8),
  item('Seal of Star Shield', 'Shield', 12, 'seal-star', 1, 12400000, 'shield', 5),
  item('Moonlight Armor', 'Chest armor', 12, 'seal-moon', 1, 71000000, 'armor', 6),
  item('Legend Necklace', 'Necklace', 11, 'legend', 1, 31000000, 'ring'),
  item('Elixir of Sword', 'Alchemy material', 0, 'rare', 5, 2500000, 'elixir'),
  item('Magic Stone (INT)', 'Alchemy material', 0, 'common', 20, 120000, 'stone'),
  item('Attribute Stone (Cold)', 'Alchemy material', 0, 'rare', 3, 450000, 'gem'),
  item('Scroll of Return', 'Consumable', 0, 'common', 32, 1200, 'scroll'),
  item('HP Recovery Potion (Large)', 'Consumable', 0, 'common', 120, 450, 'potion'),
  item('MP Recovery Potion (Large)', 'Consumable', 0, 'common', 98, 400, 'potion'),
  item('Global Chatting Ticket', 'Consumable', 0, 'rare', 4, 35000, 'ticket'),
  item('Resurrection Scroll', 'Consumable', 0, 'common', 6, 2400, 'scroll'),
];

export function starterInventory(): InventoryItem[] {
  return [
    item('HP Recovery Potion (Small)', 'Consumable', 0, 'common', 20, 150, 'potion'),
    item('MP Recovery Potion (Small)', 'Consumable', 0, 'common', 15, 130, 'potion'),
    item('Scroll of Return', 'Consumable', 0, 'common', 5, 1200, 'scroll'),
    item('Lucky Stone', 'Alchemy material', 0, 'common', 1, 180000, 'gem'),
  ];
}

export const WIND_PARTY: PartyMember[] = [
  { id: 'p-kaelith', name: 'Kaelith', level: 96, role: 'Leader · Cleric', hp: 100, mp: 72, distance: 18, leader: true },
  { id: 'p-misuzu', name: 'Misuzu', level: 92, role: 'Wizard', hp: 84, mp: 55, distance: 24 },
  { id: 'p-tarkin', name: 'Tarkin', level: 88, role: 'Warrior', hp: 67, mp: 90, distance: 41 },
  { id: 'p-yuna', name: 'Yuna', level: 95, role: 'Bard', hp: 92, mp: 80, distance: 12 },
];

export const NIGHT_PARTY: PartyMember[] = [
  { id: 'p-orin', name: 'Orin', level: 84, role: 'Leader · Warrior', hp: 100, mp: 88, distance: 30, leader: true },
  { id: 'p-sable', name: 'Sable', level: 82, role: 'Wizard', hp: 95, mp: 60, distance: 26 },
];

export function seedChat(name: string, selfName: string): ChatMessage[] {
  const msgs: [ChatChannel, string, string][] = [
    ['notice', 'System', `${name} entered the game.`],
    ['global', 'GoldenFox', 'WTS Seal of Sun spear +9, 1.8b, pm me'],
    ['global', 'SwordMaster', 'Buying elixirs 2.5k each at Jangan stable'],
    ['party', 'Kaelith', 'Pull the next group to the rock, Yuna keeps the mana circle up.'],
    ['party', 'Misuzu', 'Ready. Buffs refreshed.'],
    ['private', 'Yuna', 'Need pills? I have a stack spare.'],
    ['global', 'Luna', 'Party for TG? need 1 wizard'],
    ['global', 'Karawan', 'Trade run Hotan -> Samarkand, 3 stars, full protection'],
  ];
  return msgs.map(([channel, from, text], i) => ({
    id: `msg-seed-${i}-${name}`,
    time: ['20:40:12', '20:40:31', '20:40:58', '20:41:02', '20:41:05', '20:41:19', '20:41:44', '20:42:10'][i],
    channel,
    from,
    text,
    self: from === selfName,
  }));
}

export function seedLogs(kind: 'running' | 'online' | 'offline' | 'empty'): { time: string; level: LogLevel; text: string }[] {
  if (kind === 'running') {
    return [
      { time: '20:38:55', level: 'normal', text: 'Connected to Gateway 1 (Venice).' },
      { time: '20:38:56', level: 'normal', text: 'Account windwalker authenticated.' },
      { time: '20:38:59', level: 'normal', text: 'Character WindWalker selected. Entering world...' },
      { time: '20:39:40', level: 'normal', text: 'Bot started with botbase "Training".' },
      { time: '20:39:40', level: 'normal', text: 'Training area set: X: 362 Y: 1,204 Radius: 80' },
      { time: '20:39:42', level: 'debug', text: 'Path found to target (14 nodes).' },
      { time: '20:39:45', level: 'normal', text: 'Attacked Mangyang for 4,820 damage.' },
      { time: '20:39:48', level: 'normal', text: 'Mangyang died. +1,240 EXP, +2,350 gold' },
      { time: '20:39:51', level: 'debug', text: 'Picked up: HP Recovery Potion (Medium)' },
      { time: '20:40:26', level: 'warning', text: 'HP below 60%, using HP potion.' },
      { time: '20:41:02', level: 'error', text: 'Unique "Uruchi" appeared nearby - avoidance triggered.' },
      { time: '20:41:19', level: 'normal', text: 'Cast Grass Walk on self.' },
      { time: '20:42:31', level: 'normal', text: 'Earth Ghost (Champion) selected as target.' },
      { time: '20:43:05', level: 'normal', text: 'Berzerk gauge full. Activating berzerk.' },
    ];
  }
  if (kind === 'online') {
    return [
      { time: '20:12:04', level: 'normal', text: 'Connected to Gateway 2 (Olympus).' },
      { time: '20:12:05', level: 'normal', text: 'Account nightshade authenticated.' },
      { time: '20:12:08', level: 'normal', text: 'Character NightShade selected. Entering world...' },
      { time: '20:12:10', level: 'normal', text: 'Bot is ready. Waiting for start.' },
    ];
  }
  if (kind === 'offline') {
    return [
      { time: '18:02:11', level: 'normal', text: 'Bot stopped.' },
      { time: '18:02:12', level: 'normal', text: 'Logged out.' },
    ];
  }
  return [{ time: '19:30:00', level: 'normal', text: 'Account added to the Hub. Enter login details to connect.' }];
}

export function createCharacter(def: { name: string; level: number; build: string; weapon: Weapon; portrait: string | null; guild: string }, id: string): Character {
  const maxHp = 900 + def.level * 95;
  const maxMp = 500 + def.level * 110;
  return { ...def, id, hp: 100, mp: 100, exp: 20 + ((def.level * 7) % 60), maxHp, maxMp };
}

export function createAccount(init: {
  id: string;
  username: string;
  password?: string;
  server?: string;
  gateway?: string;
  client?: string;
  characters?: Character[];
  activeCharacterId?: string | null;
  connection?: Account['connection'];
  bot?: Account['bot'];
  region?: string;
  inventory?: InventoryItem[];
  party?: PartyMember[];
  stats?: Stats;
  gold?: number;
  logs?: { time: string; level: LogLevel; text: string }[];
  chat?: ChatMessage[];
  activity?: string;
}): Account {
  const characters = init.characters ?? [];
  const active = init.activeCharacterId ?? null;
  const activeChar = characters.find((c) => c.id === active) ?? null;
  const training = defaultTraining(init.region ?? 'Jangan');
  const area = TRAINING_AREAS.find((a) => a.region === training.region);
  if (area) {
    training.x = area.x;
    training.y = area.y;
    training.radius = area.radius;
  }
  return {
    id: init.id,
    username: init.username,
    password: init.password ?? '',
    server: init.server ?? 'Venice',
    gateway: init.gateway ?? 'Gateway 1',
    client: init.client ?? CLIENTS[0],
    connection: init.connection ?? 'offline',
    loginStep: 0,
    bot: init.bot ?? 'stopped',
    characters,
    activeCharacterId: active,
    general: defaultGeneral(),
    training,
    protection: defaultProtection(),
    skills: defaultSkills(),
    items: defaultItems(),
    inventory: init.inventory ?? [],
    gold: init.gold ?? 0,
    sp: activeChar ? activeChar.level * 142 : 0,
    str: activeChar ? Math.round(activeChar.level * (activeChar.weapon === 'spear' || activeChar.weapon === 'sword' || activeChar.weapon === 'staff' ? 1.2 : 6.4)) : 0,
    int: activeChar ? Math.round(activeChar.level * (activeChar.weapon === 'spear' || activeChar.weapon === 'sword' || activeChar.weapon === 'staff' ? 6.4 : 1.2)) : 0,
    stats: init.stats ?? emptyStats(),
    activity: init.activity ?? (init.connection === 'online' ? `Idle in ${training.region}` : 'Offline'),
    logs: (init.logs ?? seedLogs('empty')).map((l, i) => ({ id: `log-${init.id}-${i}`, ...l })),
    chat: init.chat ?? [],
    party: init.party ?? [],
  };
}

export function createInitialAccounts(): Account[] {
  const windChars = [
    createCharacter({ name: 'WindWalker', level: 92, build: 'INT Spear · Bicheon (Fire)', weapon: 'spear', portrait: 'windwalker', guild: 'Oasis' }, 'char-wind'),
    createCharacter({ name: 'Mistral', level: 71, build: 'STR Glaive · Heuksal', weapon: 'glaive', portrait: 'mistral', guild: 'Oasis' }, 'char-mistral'),
  ];
  const nightChars = [
    createCharacter({ name: 'NightShade', level: 85, build: 'STR Bow · Pacheon', weapon: 'bow', portrait: 'nightshade', guild: 'Nightfall' }, 'char-night'),
  ];
  const silverChars = [
    createCharacter({ name: 'SilverMoon', level: 110, build: 'INT Sword · Bicheon (Cold)', weapon: 'sword', portrait: 'silvermoon', guild: 'Lunar' }, 'char-silver'),
    createCharacter({ name: 'LunarFox', level: 60, build: 'STR Glaive · Heuksal', weapon: 'glaive', portrait: null, guild: 'Lunar' }, 'char-fox'),
  ];

  return [
    createAccount({
      id: 'acc-wind',
      username: 'windwalker',
      password: 'silk1234',
      server: 'Venice',
      gateway: 'Gateway 1',
      client: CLIENTS[0],
      characters: windChars,
      activeCharacterId: 'char-wind',
      connection: 'online',
      bot: 'running',
      region: 'Donwhang',
      inventory: WIND_INVENTORY,
      party: WIND_PARTY,
      gold: 12480320,
      stats: {
        expPerHour: 412380, goldPerHour: 1284500, killsPerHour: 640, itemsPerHour: 52, spPerHour: 18400,
        kills: 1284, deaths: 0, goldGained: 2560400, itemsLooted: 104, expGained: 823000, spGained: 36800, levelUps: 0, seconds: 8045,
      },
      logs: seedLogs('running'),
      chat: seedChat('WindWalker', 'WindWalker'),
      activity: 'Attacking Mangyang',
    }),
    createAccount({
      id: 'acc-night',
      username: 'nightshade',
      password: 'ns-2024!',
      server: 'Olympus',
      gateway: 'Gateway 2',
      client: CLIENTS[2],
      characters: nightChars,
      activeCharacterId: 'char-night',
      connection: 'online',
      bot: 'stopped',
      region: 'Roc Mountain',
      inventory: NIGHT_INVENTORY,
      party: NIGHT_PARTY,
      gold: 3120400,
      stats: { ...emptyStats(), kills: 312, goldGained: 640200, expGained: 210400, itemsLooted: 29, seconds: 4350 },
      logs: seedLogs('online'),
      chat: seedChat('NightShade', 'NightShade'),
      activity: 'Idle in Roc Mountain',
    }),
    createAccount({
      id: 'acc-silver',
      username: 'silvermoon',
      password: 'moon#2211',
      server: 'Troy',
      gateway: 'Gateway 1',
      client: CLIENTS[0],
      characters: silverChars,
      activeCharacterId: null,
      connection: 'offline',
      region: 'Taklamakan',
      inventory: SILVER_INVENTORY,
      gold: 28900500,
      logs: seedLogs('offline'),
      activity: 'Offline',
    }),
    createAccount({
      id: 'acc-raven',
      username: 'raven',
      password: '',
      server: 'Sparta',
      gateway: 'Gateway 3',
      client: CLIENTS[3],
      characters: [],
      activeCharacterId: null,
      connection: 'offline',
      region: 'Jangan',
      logs: seedLogs('empty'),
      activity: 'Offline',
    }),
  ].map((account) =>
    // Fresh accounts ask for a character on first login instead of auto-selecting one.
    account.id === 'acc-raven' ? { ...account, general: { ...account.general, autoCharSelect: 'none' as const } } : account,
  );
}

export function generateCharacters(username: string): Character[] {
  const h = Math.abs([...username].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
  const count = 2 + (h % 2);
  const result: Character[] = [];
  for (let i = 0; i < count; i++) {
    const def = NAME_POOL[(h + i * 3) % NAME_POOL.length];
    const baseName = def.name;
    result.push(createCharacter(
      i === 0 ? { ...def, name: username ? username.charAt(0).toUpperCase() + username.slice(1) : baseName, guild: def.guild || 'Oasis' } : def,
      `gen-${username || 'new'}-${i}`,
    ));
  }
  return result;
}

export const PAGE_BY_KEY: Record<PageKey, PageDef> = Object.fromEntries(PAGES.map((p) => [p.key, p])) as Record<PageKey, PageDef>;
