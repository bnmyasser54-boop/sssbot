# Phase-3 protocol notes

> **Status (2026-12-17):** Implemented & E2E-validated — `sro/world.ts` (parsers),
> `sro/packets.ts` (builders), `sro/BotBrain.ts` (loop), `sro/pk2.ts` + `sro/refdata.ts`
> (media.pk2 → refdata.json, auto-built next to the configured game client).
> E2E: `e2e-pk2` (synthetic archive roundtrip), `e2e-demo` (settings sync),
> `e2e-injected` (full brain scenario: charData → kill → loot → potion).

# Phase 3 — SRO protocol reference (from OasisBot/RSBot source)

Source: `Silkroad-Developer-Community/OasisBot` (repo id 1197494007, RSBot lives inside it).
Client type: **Rigid = enum value 15** (Japanese_Old0, Thailand1, Vietnam2, Taiwan_Old3,
Vietnam1934, Vietnam2745, Chinese_Old6, Chinese7, Global8, Turkey9, VTC_Game10, Taiwan11,
Korean12, Japanese13, RuSro14, **Rigid15**).

Consequences of Rigid=15:
- `>= Thailand` → exp = i64, group-spawn amount = u16 (Rigid excluded from u64 branch),
  serverTimestamp u32 in CharacterData, avatars collection present, item Rental present,
  berzerkLevel byte present, skill-cast has NO unknown byte (branch is `< Thailand`)
- `> Vietnam` → item Use TID = i32 (not u16), job2 bags present, collection themes present,
  hasRedArrow byte in State
- `> Chinese && != Japanese` → monster spawn trailing u32 after rarity
- Rigid special: CharacterData has extra `ReadBytes(12)`; NpcTalk uses the Vietnam..Chinese||Rigid branch

## Framing (already implemented in engine/src/sro/stream.ts)
`[u16 size][u16 opcode][payload]`, size includes opcode (2) + payload; total = size+2.

## Client → Server packets (builders needed)
| Purpose | Opcode | Payload (Rigid) |
|---|---|---|
| Move to position | **0x7021** | u8 1; u16 regionId; i16 XOffset; i16 ZOffset; i16 YOffset (offsets = tenths, truncated float ok). Response **0xB021** (movement update, also broadcast for other entities) |
| Select entity | **0x7045** | u32 uniqueId → resp 0xB045: u8 1 + u32 id |
| Deselect | **0x704B** | u32 uniqueId |
| Action execute (attack/pickup/skill) | **0x7074** | u8 1 (Execute); u8 type; params… — types: Attack=1, Pickup=2, Trace=3, Cast=4, Dispel=5; ActionTarget None=0 Entity=1 Area=2; Command Execute=1 Cancel=2 |
| ↳ basic attack | 0x7074 | `1, 1(Attack), 1(Entity), u32 targetId` (no skill id, no unknown byte for Rigid) |
| ↳ cast skill | 0x7074 | `1, 4(Cast), u32 skillId, 1(Entity), u32 targetId` (self-buff: same without targetId? verify) |
| ↳ pickup item | 0x7074 | `1, 2(Pickup), 1(Entity), u32 itemUniqueId` → resp 0xB074?: u8 actionState + u8 repeat |
| Use inventory item | **0x704C** | u8 slot; i32 tid (Rigid > Vietnam) → resp **0xB04C**: u8 == 1 |
| Enter berzerk | 0x70A7 | u8 1 → resp 0xB0A7 |

Position math (non-dungeon): worldX = (region.X - 135) * 192 + XOffset/10,
worldY = (region.Y - 92) * 192 + YOffset/10. Region = u16 (X=low byte, Y=high byte).
Dungeon flag: region.Id & 0x8000.

## Server → Client packets (parsers needed)
| Opcode | Meaning | Layout |
|---|---|---|
| **0x3013** | CharacterData chunk (append to buffer) | raw |
| **0x34A5** | CharacterData Begin (starts buffer) | — |
| **0x34A6** | CharacterData End (parse full buffer) | see below |
| **0x3015** | Single entity spawn | SpawnManager.Parse (see below) |
| **0x3017** | Group spawn begin | u8 type; u16 amount (Rigid!) |
| **0x3019** | Group spawn data | raw bytes → buffer |
| **0x3018** | Group spawn end | parse `amount` entities from buffer; type 0x01 = spawn (other cases: verify) |
| **0x3016** | Single despawn (death/leave) | u32 uniqueId |
| **0xB021** | Movement update | u32 uniqueId + Movement.MotionFromPacket |
| **0x3057** | Status update (HP/MP…) | u32 uniqueId; u16 updateSource; u8 flag (HP=1, MP=2, HPMP=3, BadEffect=4, Fellow=13); if flag&1: i32 hp; if&2: i32 mp … (entity-specific tails — player branch shown) |
| **0x3056** | Experience gain | u32 mobUniqueId; i64 amount (Rigid >= Thailand) |
| **0x303D** | Character stats | u32 physAtkMin, physAtkMax, magAtkMin, magAtkMax; u16 physDef, magDef, hitRate, parryRate; i32 maxHP, maxMP; u16 str, int |

### CharacterData End (0x34A6) parse order (Rigid)
```
u32 serverTimestamp
u32 modelId
u8 scale, u8 level, u8 maxLevel
i64 exp, u32 skillExp, u64 gold, u32 skillPoints, u16 statPoints, u8 berzerkPoints, u32 expChunk
i32 hp, i32 mp
u8 autoInvest
u8 dailyPK, u16 totalPK, u32 pkPenalty
u8 berzerkLevel          (>=Thailand)
u8 pvpFlag               (>Thailand)
-- >=Chinese block: u8 (≠Chinese), u32 vipUntil, u8; [Rigid: 12 bytes]; u8 serverCap; u16 (≠K/C/J)
CharacterInventory(packet)         ← Capacity u8, amount u8, items…
InventoryItemCollection avatars    (>=Thailand)
job2 bag, job2 bag                 (>Vietnam ×2)
Skills.FromPacket
QuestLog.FromPacket
u8 unknown
u32 collectionThemeCount (>Thailand) → each: u32,u32,u32
ParseBionicDetails(packet)         ← u32 uniqueId + Movement.FromPacket + State.Deserialize
name = ReadString
JobInfo.FromPacket
u8 pvpState, bool onTransport, bool inCombat
[>=Chinese: u8]  [onTransport→u32]  [>=Chinese: u32]  [>Vietnam: u8]  u8 pvpDress
… (tail not needed — stop after name if desired? NO: sequential only matters within this packet)
```

### Movement.FromPacket (spawn body)
`Position.FromPacket` (source): u16 region, f32 XOffset, f32 ZOffset, f32 YOffset, i16 angle
then u8 hasDestination; u8 movementType;
if hasDestination: `Position.FromPacketConditional(false)` (u16 region; non-dungeon: i16 X,i16 Z,i16 Y — NO worldId when flag false)
else: u8 spinFlag, i16 angle

### MotionFromPacket (0xB021)
u8 hasDestination → if dest: FromPacketConditional(false) else u8 + i16 angle;
u8 hasSource → if source: u16 region + (non-dungeon: i16/10, f32, i16/10) (dungeon: i32/10, f32, i32/10)

### State.Deserialize (Rigid)
u8 lifeState (**1=Alive,2=Dead** — `LifeState` enum, cast of the raw byte); u8 unk (>Thailand); u8 motionState; u8 bodyState; u8 hasRedArrow (>Vietnam193);
f32 walkSpeed, runSpeed, berzerkSpeed; u8 buffCount → each: u32 skillId, u32 token [, bool if record.Params contains 1701213281 — needs SkillData, else assume absent]

### SpawnManager.Parse (0x3015 / group type 0x01)
u32 refObjId (0xFFFFFFFF → spell area; 0xFFFFFFFE → +u32+u32)
lookup ref (CharacterData.txt / ItemData.txt):
- TypeID1=1, TypeID2=1 → PLAYER: SpawnedPlayer.Deserialize (scale u8, [>Japanese_Old: hwan u8], [>Thailand: pvpCape u8], autoInvest u8, [>Chinese: u8 archieve], [Taiwan: u32], invSize u8, itemCount u8 → each u32 itemId [+branch], … — complex, MVP: parse minimal? MUST be byte-exact for group spawns containing players…)
- TypeID1=1, TypeID2=2, TypeID3=1 → MONSTER: ParseBionicDetails + NpcTalk.Deserialize + Rarity u8 + [>Chinese&&!=Japanese: u32] + [TypeID4 2|3: u8]
- TypeID1=3 → ITEM drop: SpawnedItem.FromPacket (needs structure — fetch) + for non-group: dropSource u8 + DropUID u32 (non-RuSro)
- TypeID1=4 → portal
- non-group tail: TypeID1 1|4 → u8 motionState (1 Normal,3 Spawning,4 Running)

### ParseBionicDetails
u32 uniqueId; Movement.FromPacket; State.Deserialize

### NpcTalk.Deserialize (Rigid branch)
u8 flag; if&1: string; if&2: u8 count + count bytes; if&4: u8 + u32

## Inventory (CharacterInventory = InventoryItemCollection)
`u8 capacity; u8 amount; amount × InventoryItem.FromPacket`:
```
u8 slot
RentInfo.FromPacket (>Thailand)          ← NEED structure
u32 itemId → ItemData record (null → return null = DESYNC; need full ItemData!)
if IsEquip||IsFellowEquip||IsJobEquip:
   u8 optLevel, u64 attributes, u32 durability, u8 magicOptCount → MagicOptionInfo each ← NEED
   (>Thailand) Rigid bindingCount=4: 4× { u8 type, u8 amount → BindingOption.FromPacket(type) each } ← NEED
elif IsPet: u8 state; if != Inactive: u32 cosId, string name, [TypeID4==2: RentInfo | ≥Chinese_Old: u8 level], u8 buffCount → per {u8 t; t∈{0,20,6}: u32+u32 | t==5: u32+u32+u32+u8}
elif IsTransmonster: u32
elif IsMagicCube: u32
elif IsSpecialtyGoodBox: u32
elif IsStackable: u16 amount; (TypeID3==11&&TypeID4∈{1,2}: u8) | (TypeID3==14&&TypeID4==2: u8 n → n×(u32,u32)); if IsTrading: string
```

## Reference data (media.pk2, key "169841")
Path inside pk2: `server_dep\silkroad\textdata\` — CharacterData.txt, ItemData.txt, SkillData.txt, regioncode.txt …
For Rigid (>=Thailand) loader uses `LoadReferenceListFile` for CharacterData/ItemData: first file is a LIST of filenames (lines, `//` comments skipped), each loaded from same folder and parsed line-by-line.

RefObjCommon columns (tab-separated, `ReferenceParser` index):
0 Service (skip if0), 1 ID(u32), 2 CodeName, 3 ObjName, 5 NameStrID, 7 CashItem, 8 Bionic,
**9 TypeID1, 10 TypeID2, 11 TypeID3, 12 TypeID4**, 14 Country, 15 Rarity, 20 CanDrop, 24 CanUse, 32+ reqs…
RefObjChar/RefObjItem add more columns (MaxHealth etc — fetch when needed).

## PK2 format (RSBot.FileSystem — port to TS)
- Header 256 bytes: char[30] signature, i32 version, u8 encrypted, u8[16] checksum, u8[205] payload
- If encrypted: `blowfish.encode(ascii "Joymax Pak File")[0..3] == checksum[0..2]` (first 3 bytes) else wrong key
- Key: password "169841" (RSBot default Pk2Key) XOR salt `{03 F8 E4 44 88 99 3F 64 FE 35}`, take password.Length bytes → bfKey[6] = {0x32,0xCE,0xDD,0x7C,0xBC,0xA8}
- Blowfish standard (P+4S canonical pi tables), **ECB**: each8 bytes → l=u32 LE @x, r=u32 LE @x+4; encipher/decipher verbatim from RSBot (ROUND a ^= F(b) ^ P[n]; F = ((S0+S1)^S2)+S3 with byte0 = MSB)
- Blocks: root at **256**; block = **20 entries × 128 bytes = 2560** (blowfish-decode whole block if encrypted)
- Entry: u8 type (0 Nop,1 Folder,2 File), char[89] name, i64 creation, i64 modify, i64 dataPos, i32 size, i64 nextBlock, u8[2] pad
- Folder's child block = entry.DataPosition; block chain: entries[19].NextBlock (overflow blocks)
- File content: PLAIN bytes at DataPosition, length Size (no decrypt!)
- Path resolve: split by '\', folder entries matched case-insensitive prefix; root "" blocks = ReadBlocksAt(256)

## Death & resurrect (implemented)
- **LifeState** (State.Deserialize byte): `Alive=0x01`, `Dead=0x02` — enum cast, no offset.
- Self death detected via **0x3057** HP→0 (world sets `lifeState=2`; hp>0 restores `1`).
- **C→S 0x3053 [u8 mode]** resurrect request (DeadHandler reference):
  - `mode1` = resurrect at bind/save point (town) — used after `DeadTimeoutSeconds`
  - `mode 2` = resurrect at current spot (free; RSBot uses it for level <10 after5s)
  - optional first step in RSBot: use revive scroll TypeID(3,3,13,6) — skipped (MVP)
- Brain: on death log → after `deadDelay` (settings, default10s) send 0x3053
  (mode by level) → retry every10s until hp returns → resume loop (walks back
  to the training center via wander/move).

## Bot loop plan (BotBrain)
- center = self position at start (or training x/y later), radius from TrainingConfig
- every ~500ms: dead? → resurrect handling; HP% < hpPotion threshold → use potion (slot from inventory, tid family3-3-?); target = nearest alive monster within radius; out of melee (~7m?) → move; else select+attack (0x7074 basic) every ~1s; on target despawn → kill++, loot nearby drops (TypeID1=3 within pickup radius) via pickup action; exp from 0x3056; logs/stats → engine onChange
- Settings UI→engine: `account.settings` message {training, protection} persisted on Account
