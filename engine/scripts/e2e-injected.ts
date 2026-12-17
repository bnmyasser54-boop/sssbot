// E2E test of the INJECTED pipeline (no Windows needed):
//   InjectedSession → PipeHub (unix socket) → fake DLL → scripted SRO frames
// Asserts the full state ladder: launching → connecting → authenticating → ingame,
// then stop() → stopped + game process killed.
//
// Run: npx tsx engine/scripts/e2e-injected.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, type ChildProcess } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import type { Account } from '../../shared/protocol.js';
import { PipeHub } from '../src/pipe.js';
import { InjectedSession } from '../src/session/InjectedSession.js';

// paths.ts captures ENGINE_DATA_DIR at import time — the caller must export it
// before running this script (see package.json test:e2e script).
const dataDir = process.env.ENGINE_DATA_DIR;
if (!dataDir) {
  console.error('ENGINE_DATA_DIR must be set before running this test');
  process.exit(2);
}
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(
  path.join(dataDir, 'config.json'),
  JSON.stringify({ mode: 'injected', gamePath: '/bin/sleep-fake', injectorPath: '' }),
);
// refdata for the brain/world parsers (normally produced by the pk2 loader)
fs.writeFileSync(
  path.join(dataDir, 'refdata.json'),
  JSON.stringify({
    20001: { id: 20001, type1: 1, type2: 2, type3: 1, type4: 1, codeName: 'MOB_SCORPION_01', objName: 'Scorpion' },
    90000001: { id: 90000001, type1: 3, type2: 3, type3: 1, type4: 1, codeName: 'ITEM_ETC_HP_POTION_01', objName: 'HP Potion' },
    800001: { id: 800001, type1: 3, type2: 3, type3: 5, type4: 0, codeName: 'ITEM_GOLD_01', objName: 'Gold' },
  }),
);

const pipePath = path.join(dataDir, 'test.sock');
const hub = new PipeHub(pipePath);

const account: Account = {
  id: 'test',
  name: 'Test',
  username: 'tester',
  server: 'Zenger Online',
  state: 'stopped',
  stats: {
    charName: 'Test',
    level: 1,
    exp: 0,
    expNeeded: 5000,
    gold: 0,
    kills: 0,
    uptimeSec: 0,
    location: 'Constantinople',
  },
  settings: { protection: { deadDelay: 1 } }, // resurrect after1s in this test
  createdAt: Date.now(),
};

const states: string[] = [];
const logs: string[] = [];
const onChange = () => {
  if (states[states.length - 1] !== account.state) states.push(account.state);
};
const onLog = (_level: string, msg: string) => logs.push(msg);

let gameProc: ChildProcess | undefined;
let fakeDll: ChildProcess | undefined;

const session = new InjectedSession(
  account as never,
  onChange as never,
  onLog as never,
  {
    hub,
    launch: () =>
      new Promise<number>((resolve, reject) => {
        // stand-in for the injected game process
        gameProc = spawn('node', ['-e', 'setInterval(()=>{}, 1<<30)'], { stdio: 'ignore' });
        gameProc.once('error', reject);
        gameProc.once('spawn', () => {
          const pid = gameProc!.pid!;
          // stand-in for the DLL inside the game
          fakeDll = spawn('node', [path.join(__dirname, 'fake-dll.mjs'), pipePath, String(pid)], {
            stdio: ['ignore', 'inherit', 'inherit'],
          });
          resolve(pid);
        });
      }),
    kill: (pid) => {
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        /* gone */
      }
    },
  },
);

const fail = (msg: string): never => {
  console.error(`\u274C ${msg}`);
  console.error('states:', states.join(' → '));
  console.error('logs:', logs);
  gameProc?.kill('SIGKILL');
  fakeDll?.kill('SIGKILL');
  hub.close();
  process.exit(1);
};

async function waitFor(state: string, timeoutMs = 8000): Promise<void> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (account.state === state) return;
    if (account.state === 'error') fail(`hit error state: ${account.lastError}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  fail(`timeout waiting for state '${state}'`);
}

console.log('>> start()');
session.start();
await waitFor('connecting');
console.log('   ✓ connecting');

await waitFor('authenticating');
console.log('   ✓ authenticating (login request seen)');

await waitFor('ingame', 10000);
console.log('   ✓ ingame (0xA102 ok + 0xB001)');

if (!logs.some((l) => l.includes('Gateway login accepted'))) fail('missing login-accepted log');
if (!logs.some((l) => l.includes('World entry confirmed'))) fail('missing world-entry log');
if (!logs.some((l) => l.includes('DLL attached'))) fail('missing DLL-attached log');
if (!logs.some((l) => l.includes('Gateway login sent'))) fail('missing gateway-login-sent log');
if (!logs.some((l) => l.includes('selecting "Hero"'))) fail('missing char-select log');

// ---- bot brain scenario: kill a mob, loot, drink a potion --------------
console.log('>> brain scenario (kill → loot → potion)');
const scenarioDeadline = Date.now() + 30_000;
const want = () =>
  account.stats.kills >= 1 &&
  account.stats.exp >= 1200 &&
  logs.some((l) => l.includes('pickup')) &&
  logs.some((l) => l.toLowerCase().includes('potion'));
while (!want() && Date.now() < scenarioDeadline) {
  if (account.state === 'error') fail(`hit error state: ${account.lastError}`);
  await new Promise((r) => setTimeout(r, 100));
}
if (account.stats.kills < 1) fail(`expected kill, kills=${account.stats.kills}; logs: ${logs.slice(-12).join(' | ')}`);
console.log(`   ✓ kill counted (${account.stats.kills})`);
if (account.stats.exp < 1200) fail(`expected exp>=1200, got ${account.stats.exp}`);
console.log(`   ✓ exp synced (${account.stats.exp})`);
if (!logs.some((l) => l.includes('pickup'))) fail('missing pickup log');
console.log('   ✓ loot picked up');
if (!logs.some((l) => l.toLowerCase().includes('potion'))) fail('missing potion log');
console.log('   ✓ HP potion used');
if (!logs.some((l) => l.includes('character data'))) fail('missing character-data log');
console.log('   ✓ character data parsed');

// ---- death →0x3053 resurrect ------------------------------------------
console.log('>> death → resurrect');
const resDeadline = Date.now() + 15_000;
while (!logs.some((l) => l.includes('resurrect request')) && Date.now() < resDeadline) {
  if (account.state === 'error') fail(`hit error state: ${account.lastError}`);
  await new Promise((r) => setTimeout(r, 100));
}
if (!logs.some((l) => l.includes('died'))) fail('missing died log');
console.log('   ✓ death detected (LifeState.Dead)');
if (!logs.some((l) => l.includes('resurrect request'))) fail(`missing resurrect log; last: ${logs.slice(-8).join(' | ')}`);
console.log('   ✓ resurrect request sent (0x3053)');

const pid = gameProc!.pid!;
console.log('>> stop()');
session.stop();
if (account.state !== 'stopped') fail(`expected stopped, got ${account.state}`);

await new Promise((r) => setTimeout(r, 300));
try {
  process.kill(pid, 0);
  fail('game process still alive after stop()');
} catch {
  console.log('   ✓ game process killed');
}

hub.close();
console.log('\u2705 E2E injected pipeline PASSED');
console.log('   ladder:', states.join(' → '));
process.exit(0);
