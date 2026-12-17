export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-US');

export const fmtGold = (n: number): string => {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return fmtInt(n);
};

export const fmtUptime = (sec: number): string => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
};

export const fmtClock = (t: number): string => {
  const d = new Date(t);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

export const xpPct = (exp: number, needed: number): number =>
  needed <= 0 ? 0 : Math.min(100, Math.max(0, (exp / needed) * 100));

export const cls = (...parts: Array<string | false | null | undefined>): string =>
  parts.filter(Boolean).join(' ');

/** Deterministic warm gradient per account name so avatars feel personal. */
export const avatarStyle = (name: string): { background: string } => {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { background: `linear-gradient(135deg, hsl(${h} 78% 62%), hsl(${(h + 42) % 360} 72% 52%))` };
};
