import type { EngineConfig } from '@shared/protocol';

export type PageKey =
  | 'general'
  | 'training'
  | 'skills'
  | 'protection'
  | 'party'
  | 'inventory'
  | 'items'
  | 'map'
  | 'statistics'
  | 'chat'
  | 'log';

export type Connection = 'offline' | 'connecting' | 'online';
export type BotState = 'stopped' | 'starting' | 'running' | 'stopping';
export type LogLevel = 'normal' | 'debug' | 'warning' | 'error';
export type ChatChannel = 'global' | 'party' | 'private' | 'notice';
export type Weapon = 'spear' | 'sword' | 'bow' | 'glaive' | 'dagger' | 'staff';
export type ItemIcon =
  | 'sword'
  | 'spear'
  | 'bow'
  | 'shield'
  | 'armor'
  | 'helm'
  | 'potion'
  | 'scroll'
  | 'gem'
  | 'stone'
  | 'elixir'
  | 'arrow'
  | 'ring'
  | 'ticket';
export type Rarity = 'common' | 'rare' | 'seal-star' | 'seal-moon' | 'seal-sun' | 'nova' | 'legend';

export interface Character {
  id: string;
  name: string;
  level: number;
  build: string;
  weapon: Weapon;
  portrait: string | null;
  guild: string;
  hp: number;
  mp: number;
  exp: number;
  maxHp: number;
  maxMp: number;
}

export interface LogEntry {
  id: string;
  time: string;
  level: LogLevel;
  text: string;
}

export interface ChatMessage {
  id: string;
  time: string;
  channel: ChatChannel;
  from: string;
  text: string;
  self?: boolean;
}

export interface Stats {
  expPerHour: number;
  goldPerHour: number;
  killsPerHour: number;
  itemsPerHour: number;
  spPerHour: number;
  kills: number;
  deaths: number;
  goldGained: number;
  itemsLooted: number;
  expGained: number;
  spGained: number;
  levelUps: number;
  seconds: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  kind: string;
  plus?: number;
  degree: number;
  rarity: Rarity;
  qty: number;
  value: number;
  icon: ItemIcon;
  durability: number;
}

export interface PartyMember {
  id: string;
  name: string;
  level: number;
  role: string;
  hp: number;
  mp: number;
  distance: number;
  leader?: boolean;
}

export interface Threshold {
  enabled: boolean;
  value: number;
}

export interface TrainingConfig {
  x: number;
  y: number;
  radius: number;
  region: string;
  noEnemy: 'center' | 'walk';
  avoid: string[];
  avoidBehavior: 'walk' | 'center' | 'counter';
  walkscript: string;
  useMount: boolean;
  castBuffs: boolean;
  speedDrug: boolean;
  useReverse: boolean;
  berzerkFull: boolean;
  berzerkCount: number;
  ignorePillar: boolean;
  counterAttack: boolean;
}

export interface ProtectionConfig {
  hpPotion: Threshold;
  mpPotion: Threshold;
  vigorHp: Threshold;
  vigorMp: Threshold;
  skillHp: Threshold;
  skillMp: Threshold;
  skillName: string;
  universalPills: boolean;
  pillSkill: boolean;
  petHp: Threshold;
  petHunger: Threshold;
  revivePet: boolean;
  autoSummonPet: boolean;
  backToTown: string[];
  deadDelay: number;
  increaseInt: number;
  increaseStr: number;
  statPointsWhenStopped: boolean;
}

export interface SkillsConfig {
  enabled: Record<string, boolean>;
  buffs: Record<string, boolean>;
  imbue: 'none' | 'fire' | 'cold' | 'lightning';
  ordered: boolean;
  castBuffsFirst: boolean;
  resurrect: boolean;
}

export interface ItemsConfig {
  pickGold: boolean;
  pickItems: boolean;
  onlyFiltered: boolean;
  minDegree: string;
  pickupDelay: number;
  filter: Record<string, boolean>;
  buyPotions: boolean;
  buyAmmo: boolean;
  shopLimit: number;
}

export interface GeneralConfig {
  autoLogin: boolean;
  loginDelay: number;
  autoStartBot: boolean;
  autoCharSelect: 'none' | 'first' | 'higher';
  autoHideClient: boolean;
  stayConnected: boolean;
  clientless: boolean;
  clientVisible: boolean;
  captcha: string;
  staticCaptcha: boolean;
  pendingAutoHide: boolean;
  pendingLogs: boolean;
  pendingNotify: boolean;
  pendingAt: number;
}

export interface Account {
  id: string;
  username: string;
  /** Display name chosen in the hub (tab title fallback when out of game). */
  name?: string;
  password: string;
  server: string;
  gateway: string;
  client: string;
  connection: Connection;
  loginStep: number;
  bot: BotState;
  characters: Character[];
  activeCharacterId: string | null;
  general: GeneralConfig;
  training: TrainingConfig;
  protection: ProtectionConfig;
  skills: SkillsConfig;
  items: ItemsConfig;
  inventory: InventoryItem[];
  gold: number;
  sp: number;
  str: number;
  int: number;
  stats: Stats;
  activity: string;
  logs: LogEntry[];
  chat: ChatMessage[];
  party: PartyMember[];
}

export interface Toast {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'warning';
}

export interface ConfirmRequest {
  kind: 'close';
  accountId: string;
}

export interface HubState {
  accounts: Account[];
  activeId: string | 'all';
  page: PageKey;
  sidebarCollapsed: boolean;
  toasts: Toast[];
  confirm: ConfirmRequest | null;
  addOpen: boolean;
  /** Engine config (demo vs injected client) — hydrated from the engine. */
  config: EngineConfig | null;
}
