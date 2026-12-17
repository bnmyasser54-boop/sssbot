# Silkroad Hub — Architecture

## Why not the old design?

OasisBot (and RSBot before it) is built on **static singletons** — `Game`, `Kernel`,
`PacketManager` are all `static`, so one process can only ever represent **one
account**. Multi-account there means N separate windows/processes with no hub.

Silkroad Hub is **instance-based from the first line**: a `SessionManager` owns N
independent `Session` objects inside one process, and every message carries an
account id. That is what makes browser-style tabs possible.

```
┌──────────────────────────────────────────────────────────────┐
│  Tauri shell (Rust — thin window/lifecycle wrapper)          │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  React UI                                              │  │
│  │  [Hub] [Tab: account A] [Tab: account B] [+]           │  │
│  │   ↕ WebSocket JSON (shared/protocol.ts)                │  │
│  └────────────────────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  Engine (Node + TS)   ← single source of truth         │  │
│  │   SessionManager                                         │  │
│  │     ├─ Session #1 ─ state machine ─ bot brain (P3)      │  │
│  │     ├─ Session #2        │                              │  │
│  │     └─ Session #N        ▼                              │  │
│  │   Transport interface (Phase 2: injected DLL pipe,      │  │
│  │                        Phase 4: direct TCP clientless)  │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Session lifecycle

```
stopped → launching → connecting → authenticating → ingame
   ▲                                            │
   └────────────── stop / error ◄───────────────┘
```

Phase 1 runs `MockSession` behind this interface (demo simulation so the whole
UI can be built and tested end-to-end). Phase 2 adds `InjectedSession` that
talks to the in-game DLL — the UI and protocol do not change.

## Wire protocol

JSON messages over WebSocket, typed once in `shared/protocol.ts` and imported
by both sides (`@shared/protocol` in the UI, relative import in the engine).

- client → engine: `hello`, `account.add/remove/start/stop`, `hub.startAll/stopAll`, `logs.clear`
- engine → client: `hello.ok`, `account.added/updated/removed`, `account.log`, `logs.cleared`, `error`

Dev/preview connects to a **relative** path (`/engine`) which the Vite dev
server proxies to `127.0.0.1:4789`, so no hardcoded localhost ever reaches the
browser. Inside Tauri it connects to loopback directly.

## Persistence

`engine/data/accounts.json` — account definitions only. Sessions never survive
a restart (everything comes back `stopped`), and passwords are never written
outside this local file.

## Phase 2 — injection transport (why it is required)

Zenger Online (iSRO "Rigid" client) **drops the connection when a proxy sits
between client and server**, so a MITM-proxy architecture is out. What shipped:

1. `native/dll/` — C++ **x86** DLL (compiled with zig, no MSVC/Detours license
   concerns): IAT-hooks `WSASend/WSARecv/send/recv/connect/WSAConnect` plus
   `GetQueuedCompletionStatus`/`WSAGetOverlappedResult` so both blocking and
   overlapped receives are captured. The DLL is a dumb transport — it only
   forwards raw stream chunks.
2. `native/injector/` — creates the game process suspended, announces its PID,
   injects the DLL via `CreateRemoteThread(LoadLibraryA)`, resumes.
3. DLL ↔ engine over **one named pipe** (`\\.\pipe\silkroad-hub`), framed as
   `[u32 len][u8 type][payload]`; the HELLO frame carries the game PID so the
   engine routes each connection to its `InjectedSession` (N games, N sessions
   in one process).
4. `engine/src/sro/stream.ts` parses the SRO wire format
   (`[u16 size][u16 opcode][payload]`, size excludes itself) and drives the
   session states: first C→S packet → authenticating, `0xA102` payload ≠ 1 →
   error, `0xB001` (character selection "ready") → ingame.
5. Outbound injection (engine → DLL `SEND` command) is already framed — Phase 3
   plugs the bot brain into it.

Clientless (Phase 4) becomes another transport behind the same interface — no
UI changes, which is exactly why the seam exists.

## Roadmap

| Phase | Deliverable |
|---|---|
| 1 ✅ | Hub + tabs + multi-session engine + live UI |
| 2 ✅ | Injected transport: C++ x86 DLL + injector + named pipe + SRO framing parser (E2E tested) |
| 3 | Bot brain modules: training, pickup, protection, buffs, town loop |
| 4 | Clientless transport (direct TCP), profile import from OasisBot configs |
