import path from 'node:path';

// cwd-based so the compiled engine (spawned next to its exe) keeps data
// beside itself, while `npm run dev -w engine` keeps it in engine/data.
export const DATA_DIR = process.env.ENGINE_DATA_DIR ?? path.join(process.cwd(), 'data');
export const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
export const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
