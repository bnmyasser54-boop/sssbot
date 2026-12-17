// Windows-only smoke test: Bun's net server on a Windows named pipe.
// The whole injection pipeline depends on this (engine listens on
// \\.\pipe\silkroad-hub, the DLL connects as a client). CI runs this on
// windows-latest so a Bun regression is caught before a release.
// Run: bun run engine/scripts/pipe-smoke.ts
import net from 'node:net';

if (process.platform !== 'win32') {
  console.log('skip: named pipes are Windows-only');
  process.exit(0);
}

const PIPE = `\\\\.\\pipe\\silkroad-hub-smoke-${process.pid}`;
const fail = (msg: string): never => {
  console.error(`❌ ${msg}`);
  process.exit(1);
};

setTimeout(() => fail('timeout'), 15_000).unref?.();

const server = net.createServer((sock) => {
  sock.on('data', (d: Buffer) => {
    // frame: [u32 len][u8 type][payload] — expect HELLO(type1) with pid42
    if (d.length >= 9 && d[4] === 1 && d.readUInt32LE(5) === 42) {
      // reply with a PONG frame (type0x12, empty payload)
      sock.write(Buffer.from([0, 0, 0, 0, 0x12]));
      setTimeout(() => {
        sock.end();
        server.close();
      }, 50);
    }
  });
});

await new Promise<void>((resolve, reject) => {
  server.once('error', reject);
  server.listen(PIPE, () => resolve());
}).catch((e) => fail(`server listen failed: ${e}`));
console.log('   ✓ server listening on named pipe');

const client = net.connect(PIPE);
await new Promise<void>((resolve, reject) => {
  client.once('connect', () => resolve());
  client.once('error', reject);
}).catch((e) => fail(`client connect failed: ${e}`));
console.log('   ✓ client connected');

client.write(Buffer.from([4, 0, 0, 0, 1, 42, 0, 0, 0])); // HELLO pid=42
const reply = await new Promise<Buffer>((resolve) => client.once('data', (d: Buffer) => resolve(d)));
client.end();

if (reply.length < 5 || reply[4] !== 0x12) fail(`bad reply: ${reply.toString('hex')}`);
console.log('   ✓ HELLO → PONG roundtrip');
console.log('✅ Windows named-pipe smoke PASSED (bun net)');
process.exit(0);
