// Fake DLL — mimics native/dll/dll.cpp over the test pipe (unix socket).
// Usage: node fake-dll.mjs <pipePath> <pid>
// Scripted scenario:
//   login → world entry → character data (0x34A5/13/34A6) → group spawn ×2
//   then reacts to the BOT BRAIN: move→0xB021, select→0xB045, attack×2→
//   despawn+exp+item drop, pickup→despawn, low-HP status→ expects potion.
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

const u8 = (...v) => Buffer.from(v);
const u16 = (v) => { const b = Buffer.alloc(2); b.writeUInt16LE(v & 0xffff); return b; };
const i16 = (v) => { const b = Buffer.alloc(2); b.writeInt16LE(v); return b; };
const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
const i32 = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v); return b; };
const i64 = (v) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(v)); return b; };
const f32 = (v) => { const b = Buffer.alloc(4); b.writeFloatLE(v); return b; };
const str = (s) => Buffer.concat([u16(s.length), Buffer.from(s, 'ascii')]);
const cat = (...bs) => Buffer.concat(bs);

// ---- world coordinates ------------------------------------------------
const HOME = { region: (92 << 8) | 135, x: 0, y: 0 }; // sector (135,92) = world (0,0)
const pos = (x, y) => {
  const sx = Math.floor(x / 192) + 135;
  const sy = Math.floor(y / 192) + 92;
  const region = ((sy & 0xff) << 8) | (sx & 0xff);
  const ox = Math.round((x - (sx - 135) * 192) * 10);
  const oy = Math.round((y - (sy - 92) * 192) * 10);
  return { region, ox, oy };
};

const SELF_ID = 0x10000001;
const MOB_A = 0x20000001;
const MOB_B = 0x20000002;
const ITEM_ID = 0x30000001;
const REF_MOB = 20001;
const REF_POTION = 90000001;
const REF_GOLD = 800001;

// state tracked by the fake server
let selfPos = { x: HOME.x, y: HOME.y, z: 0, region: HOME.region };
let attacks = 0;
let potionsUsed = 0;
let itemAlive = false;
let mobBAlive = true;
const events = [];

// ---- packet builders --------------------------------------------------
const movement = (x, y, z) => {
  const p = pos(x, y);
  return cat(u16(p.region), f32(x), f32(z), f32(y), i16(0), u8(0), u8(0), u8(0), i16(0));
};
const state = () => cat(u8(1), u8(0), u8(0), u8(0), u8(0), f32(1), f32(1), f32(1), u8(0)); // LifeState.Alive=1
const bionic = (uid, x, y) => cat(u32(uid), movement(x, y), state());

const charData = () => cat(
  u32(1700000000),            // serverTimestamp
  u32(1000),                  // modelId
  u8(100),                    // scale
  u8(40), u8(110),            // level, maxLevel
  i64(123456),                // exp
  u32(0),                     // skillExp
  i64(9999),                  // gold
  u32(0), u16(0), u8(0), u32(0), // skillPoints, statPoints, berzerk, expChunk
  i32(800), i32(500),         // hp, mp
  u8(0),                      // autoInvest
  u8(0), u16(0), u32(0),      // dailyPK, totalPK, pkPenalty
  u8(0), u8(0),               // berzerkLevel, pvpFlag
  u8(0), u32(0), u8(0),       // >=Chinese block start
  Buffer.alloc(12),           // Rigid extra12 bytes
  u8(0), u16(0),              // serverCap, cap
  // inventory: 1 HP potion ×5 in slot 13
  u8(45), u8(1),
  u8(13), u32(0), u32(REF_POTION), u8(5), u32(1), u32(1), u32(1), u32(1), u32(1),
  u8(1), u8(0),               // avatars
  u8(1), u8(0),               // job2 bag
  u8(1), u8(0),               // job2 bag 2
  u8(0), u8(0), u8(0), u8(0), // skills: unknown + while-term + unknown + while-term
  u16(0), u8(0),              // quests:0 completed, 0 active
  u8(0), u32(0),              // unknown + collection themes
  bionic(SELF_ID, HOME.x, HOME.y),
  str('E2E Hero'),
  // JobInfo: name, title, rank, type, level, exp(i64)
  str(''), u8(0), u8(0), u8(0), u8(1), i64(0),
  u8(0), u8(0), u8(0),        // pvpState, onTransport, inCombat
  u8(0), u32(0), u8(0), u8(0), // >=Chinese, >=Chinese, >Vietnam, pvpDress
);

const monsterRecord = (uid, x, y) => cat(
  u32(REF_MOB), bionic(uid, x, y),
  u8(0),                      // NpcTalk: no text
  u8(0),                      // rarity
  u32(0),                     // >Chinese extra
);

const itemRecord = (x, y) => cat(
  u32(REF_GOLD),
  u32(500),                   // gold amount (IsGold branch)
  u32(ITEM_ID),
  movement(x, y),
  u8(0),                      // hasOwner
  u8(0),                      // rarity
  u8(0), u32(0),              // single-spawn tail: dropSource + dropUID
);

const send = (opcode, payload = Buffer.alloc(0)) => sock.write(frame(3, packet(opcode, payload)));

// ---- connection -------------------------------------------------------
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

// ---- engine-driven auto-login ----------------------------------------
// Watch C→S for the engine's gateway login (0x610A) and char join (0x7001).
let rxLogin = Buffer.alloc(0);
let loginBody = null;
let joinBody = null;
sock.on('data', (chunk) => {
  rxLogin = Buffer.concat([rxLogin, chunk]);
  for (;;) {
    if (rxLogin.length < 5) break;
    const len = rxLogin.readUInt32LE(0);
    if (rxLogin.length < 5 + len) break;
    const type = rxLogin[4];
    const payload = rxLogin.subarray(5, 5 + len);
    rxLogin = rxLogin.subarray(5 + len);
    if ((type !== 16 && type !== 2) || payload.length < 4) continue;
    const opcode = payload.readUInt16LE(2);
    const body = payload.subarray(4);
    if (opcode === 0x610a) {
      loginBody = Buffer.from(body);
      // echo as C2S — the real DLL's send-hook captures injected traffic too
      sock.write(frame(2, payload));
    }
    if (opcode === 0x7001) {
      joinBody = Buffer.from(body);
      sock.write(frame(2, payload));
    }
  }
});

const waitBuf = async (get, what) => {
  const t0 = Date.now();
  while (!get() && Date.now() - t0 < 5000) await sleep(50);
  if (!get()) {
    console.error(`[fake] timeout waiting for ${what}`);
    process.exit(1);
  }
};

// split first frame mid-way to exercise reassembly on the engine parser
const helloSplit = frame(1, Buffer.from([pid & 255, (pid >> 8) & 255, (pid >> 16) & 255, (pid >> 24) & 255]));
void helloSplit;

// S→C server list: region terminator + one server "E2E Server" id 42
const serverName = Buffer.from('E2E Server', 'latin1');
send(0xa101, cat(
  u8(0),                       // region loop terminator
  u8(1),                       // server present
  u16(42),                     // id
  u16(serverName.length), serverName,
  u8(0),                       // status (Rigid >= Chinese: no capacities)
  u8(0),                       // server loop terminator
));
await waitBuf(() => loginBody, 'engine 0x610A gateway login');
if (loginBody.length < 3 ||
    loginBody[loginBody.length - 3] !== 42 || loginBody[loginBody.length - 2] !== 0 ||
    loginBody[loginBody.length - 1] !== 0) {
  console.error('[fake] 0x610A missing serverId=42/channel:', loginBody.toString('hex'));
  process.exit(1);
}
if (!loginBody.includes(Buffer.from('tester', 'latin1'))) {
  console.error('[fake] 0x610A missing username "tester":', loginBody.toString('hex'));
  process.exit(1);
}
console.log('[fake] engine gateway login 0x610A OK (server 42, user tester)');
send(0xa102, Buffer.from([0x01, 0x00])); // login ok
await sleep(200); // keep 'authenticating' observable for the test ladder

// S→C character list: one character "Hero"
send(0xb007, cat(
  u8(2), u8(1), u8(1),          // type=lobby, result=ok, count=1
  i32(1700000000),              // model
  str('Hero'),                  // name
  str(''),                      // extra (>= Chinese)
  u8(100), u8(40),              // scale, level
  i64(123456),                  // exp
  u16(10), u16(10), u16(0),     // str, int, stat points
  i32(0),                       // skill points (>= Chinese_Old)
  i32(800), i32(500),           // hp, mp
  u16(0),                       // region (>= Chinese_Old)
  u8(0),                        // not deleting
  u32(0),                       // last logout (>= Chinese)
  u8(0),                        // has guild
  u8(0),                        // grant flag
  u8(0),                        // academy
  u8(0),                        // item count
  u8(0),                        // avatar count
));
await sleep(200); // hold 'authenticating' until the test observed it
await waitBuf(() => joinBody, 'engine 0x7001 character join');
const joinName = joinBody.subarray(2).toString('latin1'); // skip u16 length prefix
if (joinName !== 'Hero') {
  console.error('[fake] 0x7001 wrong character name:', joinBody.toString('hex'));
  process.exit(1);
}
console.log('[fake] engine character join 0x7001 OK (Hero)');
send(0xb001, Buffer.from('READY'));      // world entered

// ---- character data (chunked to exercise 0x34A5/0x3013/0x34A6) -------
await sleep(120);
const cd = charData();
send(0x34a5);
send(0x3013, cd.subarray(0, Math.floor(cd.length / 2)));
send(0x3013, cd.subarray(Math.floor(cd.length / 2)));
send(0x34a6);

// ---- group spawn: two monsters at (30,0) and (35,0) -------------------
await sleep(150);
const mobs = cat(monsterRecord(MOB_A, 30, 0), monsterRecord(MOB_B, 35, 0));
send(0x3017, cat(u8(1), u16(2))); // type=spawn, amount=2
send(0x3019, mobs);
send(0x3018);
events.push('spawned2');

// ---- react to the bot brain ------------------------------------------
let rx = Buffer.alloc(0);
sock.on('data', (chunk) => {
  rx = Buffer.concat([rx, chunk]);
  for (;;) {
    if (rx.length < 5) return;
    const len = rx.readUInt32LE(0);
    if (rx.length < 5 + len) return;
    const type = rx[4];
    const payload = rx.subarray(5, 5 + len);
    rx = rx.subarray(5 + len);
    if ((type !== 16 && type !== 2) || payload.length < 4) continue; // 16 = engine SEND
    const opcode = payload.readUInt16LE(2);
    const body = payload.subarray(4);
    handleC2S(opcode, body);
  }
});

function handleC2S(opcode, body) {
  if (opcode === 0x7021 && body.length >= 9) {
    // move: [u8 1][u16 region][i16 ox][i16 oy][i16 oz]
    const region = body.readUInt16LE(1);
    const ox = body.readInt16LE(3);
    const oy = body.readInt16LE(5);
    const oz = body.readInt16LE(7);
    const sx = region & 0xff;
    const sy = (region >> 8) & 0xff;
    selfPos = { region, x: (sx - 135) * 192 + ox / 10, y: (sy - 92) * 192 + oy / 10, z: oz / 10 };
    const rp = pos(selfPos.x, selfPos.y);
    // reply with our (updated) source position
    send(0xb021, cat(
      u32(SELF_ID),
      u8(0),                    // no destination → spin + angle
      u8(0), i16(0),
      u8(1),                    // hasSource
      u16(rp.region), i16(rp.ox), f32(selfPos.z), i16(rp.oy),
    ));
    events.push('move'); console.log('[fake] move → self', selfPos.x.toFixed(1), selfPos.y.toFixed(1));
  } else if (opcode === 0x7045 && body.length >= 4) {
    const id = body.readUInt32LE(0);
    send(0xb045, cat(u8(1), u32(id)));
    events.push('select'); console.log('[fake] select', id);
  } else if (opcode === 0x7074 && body.length >= 7) {
    const actionType = body[1];
    const id = body.readUInt32LE(3);
    if (actionType === 1) {
      attacks += 1;
      events.push('attack'); console.log('[fake] attack #' + attacks, 'target', id);
      if (attacks === 2 && mobBAlive) {
        mobBAlive = false;
        setTimeout(() => {
          send(0x3016, u32(id));              // mob despawns (kill)
          send(0x3056, cat(u32(id), i64(1200))); // exp gain
          send(0x3015, itemRecord(31, 1));    // loot drop near the fight
          itemAlive = true;
          events.push('killed'); console.log('[fake] killed + exp + drop');
          // and hurt the player to force a potion use
          setTimeout(() => {
            send(0x3057, cat(u32(SELF_ID), u16(0), u8(1), i32(120)));
            events.push('hurt');
          }, 600);
        }, 200);
      }
    } else if (actionType === 2) {
      send(0x3016, u32(id));                  // item picked up
      itemAlive = false;
      events.push('pickup'); console.log('[fake] pickup', id);
    }
  } else if (opcode === 0x704c && body.length >= 5) {
    potionsUsed += 1;
    events.push('potion'); console.log('[fake] potion used');
    // heal back so the brain stops chugging, then die to exercise resurrect
    setTimeout(() => send(0x3057, cat(u32(SELF_ID), u16(0), u8(1), i32(760))), 400);
    setTimeout(() => {
      send(0x3057, cat(u32(SELF_ID), u16(0), u8(1), i32(0))); // killing blow
      events.push('died');
      console.log('[fake] player died (hp=0)');
    }, 1400);
  } else if (opcode === 0x3053 && body.length >= 1) {
    // resurrect request — revive at bind point with hp restored
    events.push('resurrect');
    console.log('[fake] resurrect request, mode', body[0]);
    setTimeout(() => send(0x3057, cat(u32(SELF_ID), u16(0), u8(3), i32(700), i32(500))), 300);
  }
}

// keep the pipe alive while the brain runs (e2e asserts, then stops us)
await sleep(45_000);
void itemAlive;
