// E2E test of the DEMO pipeline over the real WebSocket server:
//   hello → account.add → account.start → lifecycle → stop → remove
// Run: ENGINE_DATA_DIR=<tmp> npx tsx engine/scripts/e2e-demo.ts
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const dataDir = process.env.ENGINE_DATA_DIR;
if (!dataDir) {
  console.error('ENGINE_DATA_DIR must be set before running this test');
  process.exit(2);
}
fs.mkdirSync(dataDir, { recursive: true });
// Fresh state each run — the tmp dir persists between local runs.
fs.rmSync(path.join(dataDir, 'config.json'), { force: true });
fs.rmSync(path.join(dataDir, 'accounts.json'), { force: true });

const PORT = Number(process.env.TEST_PORT || 4791);
const URL = `ws://127.0.0.1:${PORT}/engine`;

const fail = (msg: string): never => {
  console.error(`\u274C ${msg}`);
  process.exit(1);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { Server } = await import('../src/server.js');
  new Server(PORT).start();
  await sleep(300);

  const ws = new WebSocket(URL);
  const inbox: any[] = [];
  const waiters: { pred: (m: any) => boolean; resolve: (m: any) => void }[] = [];

  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    inbox.push(msg);
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].pred(msg)) {
        waiters[i].resolve(msg);
        waiters.splice(i, 1);
      }
    }
  });

  const next = (pred: (m: any) => boolean, ms = 8000, label = 'message') =>
    new Promise<any>((resolve, reject) => {
      const found = inbox.find(pred);
      if (found) return resolve(found);
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${label}`)), ms);
      waiters.push({
        pred,
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        },
      });
    });

  const send = (m: any) => ws.send(JSON.stringify(m));
  await new Promise((r) => ws.once('open', r));

  // hello
  const hello = await next((m) => m.type === 'hello.ok', 5000, 'hello.ok');
  if (!Array.isArray(hello.accounts)) fail('hello.ok.accounts missing');
  if (hello.config?.mode !== 'injected') fail('expected injected default config');
  console.log('   \u2713 hello.ok (injected default, config present)');

  // config round-trip: switch to demo mode explicitly
  send({ type: 'config.set', patch: { mode: 'demo' } });
  await next((m) => m.type === 'config' && m.config.mode === 'demo', 5000, 'config.set echo');
  send({ type: 'config.get' });
  const cfg = await next((m) => m.type === 'config', 5000, 'config');
  if (cfg.config.mode !== 'demo') fail('config.get mode');
  console.log('   \u2713 config.get / config.set');

  // add account
  send({
    type: 'account.add',
    name: 'E2E Runner',
    username: 'e2e.runner',
    server: 'Zenger Online',
    password: '',
    gateway: '',
    clientVersion: '1.0.0',
  });
  const added = await next((m) => m.type === 'account.added', 5000, 'account.added');
  const id: string = added.account.id;

  // start → full lifecycle
  send({ type: 'account.start', id });
  await next((m) => m.type === 'account.updated' && m.account.id === id && m.account.state === 'launching', 5000, 'launching');
  console.log('   \u2713 launching');
  await next((m) => m.type === 'account.updated' && m.account.id === id && m.account.state === 'ingame', 8000, 'ingame');
  console.log('   \u2713 ingame (demo lifecycle)');

  // settings sync UI → engine (Training/Protection reach the brain)
  send({ type: 'account.settings', id, settings: { training: { radius: 42 }, protection: { hpPotion: { enabled: true, value: 33 } } } });
  await next((m) => m.type === 'account.updated' && m.account.id === id &&
    m.account.settings?.training?.radius === 42 &&
    m.account.settings?.protection?.hpPotion?.value === 33, 5000, 'account.settings');
  console.log('   \u2713 account.settings (training+protection)');

  // stop
  send({ type: 'account.stop', id });
  await next((m) => m.type === 'account.updated' && m.account.id === id && m.account.state === 'stopped', 5000, 'stopped');
  console.log('   \u2713 stopped');

  // cleanup
  send({ type: 'account.remove', id });
  await next((m) => m.type === 'account.removed' && m.id === id, 5000, 'account.removed');
  console.log('   \u2713 removed');

  ws.close();
  console.log('\u2705 E2E demo pipeline PASSED');
  process.exit(0);
}

main().catch((err) => fail(err.message));
