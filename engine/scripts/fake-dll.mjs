// Fake DLL — mimics native/dll/dll.cpp over the test pipe (unix socket).
// Usage: node fake-dll.mjs <pipePath> <pid>
// Sends a scripted login→world-entry sequence, deliberately chunk-split.
import net from 'node:net';

const [pipePath, pidArg] = process.argv.slice(2);
const pid = Number(pidArg);

const frame = (type, payload = Buffer.alloc(0)) => {
  const f = Buffer.alloc(5 + payload.length);
  f.writeUInt32LE(payload.length, 0);
  f[4] = type;
  payload.copy(f, 5);
  return f;
};

const packet = (opcode, payload = Buffer.alloc(0)) => {
  const size = 2 + payload.length;
  const p = Buffer.alloc(4 + payload.length);
  p.writeUInt16LE(size, 0);
  p.writeUInt16LE(opcode, 2);
  payload.copy(p, 4);
  return p;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sock = net.connect(pipePath);

sock.on('error', (e) => {
  console.error('fake-dll pipe error:', e.message);
  process.exit(1);
});

await new Promise((r) => sock.once('connect', r));

// HELLO with the game pid
sock.write(frame(1, Buffer.from([pid & 255, (pid >> 8) & 255, (pid >> 16) & 255, (pid >> 24) & 255])));
await sleep(80);

// EVENT: connecting to gateway
sock.write(frame(4, Buffer.concat([Buffer.from([1, 9]), Buffer.from('127.0.0.1:443')])));
await sleep(60);

// C→S gateway login request — split mid-frame to exercise reassembly
const loginReq = frame(2, packet(0x6102, Buffer.from([0x02, 0x04, 0x00, 0x64, 0x65, 0x6d, 0x6f, 0x00])));
sock.write(loginReq.subarray(0, 3));
await sleep(30);
sock.write(loginReq.subarray(3));

await sleep(80);
// S→C login response: success
sock.write(frame(3, packet(0xa102, Buffer.from([0x01, 0x00]))));
await sleep(60);
// S→C character selection: ready → world entered
sock.write(frame(3, packet(0xb001, Buffer.from('READY'))));

// keep the pipe alive a moment so the engine can drain the writes
await sleep(200);
sock.end();
