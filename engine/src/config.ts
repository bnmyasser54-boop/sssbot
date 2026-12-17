import fs from 'node:fs';
import type { EngineConfig } from '../../shared/protocol.js';
import { CONFIG_FILE, DATA_DIR } from './paths.js';

export const DEFAULT_CONFIG: EngineConfig = {
  mode: 'injected',
  gamePath: '',
  injectorPath: '',
  launchMode: 'inject',
  noHooks: false,
};

/** Engine configuration — persisted to data/config.json (never in git). */
export function loadConfig(): EngineConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as Partial<EngineConfig>;
      return {
        mode: raw.mode === 'demo' ? 'demo' : 'injected',
        gamePath: typeof raw.gamePath === 'string' ? raw.gamePath : '',
        injectorPath: typeof raw.injectorPath === 'string' ? raw.injectorPath : '',
        launchMode: raw.launchMode === 'plain' ? 'plain' : 'inject',
        noHooks: raw.noHooks === true,
      };
    }
  } catch (err) {
    console.error('[engine] failed to load config.json:', err);
  }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(patch: Partial<EngineConfig>): EngineConfig {
  const next: EngineConfig = { ...loadConfig(), ...patch };
  if (next.mode !== 'demo' && next.mode !== 'injected') next.mode = 'injected';
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    console.error('[engine] failed to persist config.json:', err);
  }
  return next;
}
