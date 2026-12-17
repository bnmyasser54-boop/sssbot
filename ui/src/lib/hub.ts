import type { Account, Character } from '../types';
import { TRAINING_AREAS } from '../data/mock';

export function getCharacter(account: Account): Character | null {
  return account.characters.find((c) => c.id === account.activeCharacterId) ?? null;
}

export function inGame(account: Account): boolean {
  return account.connection === 'online' && getCharacter(account) !== null;
}

export type StatusTone = {
  key: 'offline' | 'connecting' | 'online' | 'running';
  label: string;
  dot: string;
  text: string;
  border: string;
  bg: string;
  solid: string;
  hex: string;
};

export function accountStatus(account: Account): StatusTone {
  if (account.bot === 'running' || account.bot === 'starting') {
    return {
      key: 'running',
      label: account.bot === 'starting' ? 'Starting' : 'Running',
      dot: 'bg-ok',
      text: 'text-ok',
      border: 'border-ok/40',
      bg: 'bg-ok/10',
      solid: 'bg-ok',
      hex: '#2fb368',
    };
  }
  if (account.connection === 'connecting') {
    return {
      key: 'connecting',
      label: 'Connecting',
      dot: 'bg-warn',
      text: 'text-warn',
      border: 'border-warn/40',
      bg: 'bg-warn/10',
      solid: 'bg-warn',
      hex: '#e9a23b',
    };
  }
  if (account.connection === 'online' && account.activeCharacterId) {
    return {
      key: 'online',
      label: 'Online',
      dot: 'bg-accent',
      text: 'text-accent-2',
      border: 'border-accent/40',
      bg: 'bg-accent/10',
      solid: 'bg-accent',
      hex: '#2f9cf5',
    };
  }
  return {
    key: 'offline',
    label: 'Offline',
    dot: 'bg-faint',
    text: 'text-muted',
    border: 'border-line-2',
    bg: 'bg-white/[0.03]',
    solid: 'bg-faint',
    hex: '#6a6a75',
  };
}

export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function regionOf(account: Account) {
  return TRAINING_AREAS.find((t) => t.region === account.training.region) ?? TRAINING_AREAS[0];
}

/** Stable mock position: close to the training centre but unique per character. */
export function currentPosition(account: Account) {
  const h = hashString(`${account.id}:${account.activeCharacterId ?? 'none'}`);
  const area = regionOf(account);
  return {
    x: area.x + (h % 41) - 20,
    y: area.y + ((h >> 3) % 41) - 20,
  };
}

export function accountLabel(account: Account): string {
  return getCharacter(account)?.name ?? account.name ?? account.username ?? 'New account';
}
