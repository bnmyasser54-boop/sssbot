// Silkroad Hub — transport DLL (x86)
//
// Runs inside the game process. Dumb pipe transport:
//   * IAT-hooks winsock (WSASend/WSARecv/send/recv/connect/WSAConnect) and
//     IOCP completion (GetQueuedCompletionStatus / WSAGetOverlappedResult)
//     so BOTH blocking and async receives are captured.
//   * Forwards raw stream chunks to the engine over \\.\pipe\silkroad-hub
//     and accepts engine commands (packet injection lands in Phase 3).
//
// Frame: [u32 payloadLen][u8 type][payload]
//   1 HELLO   {u32 pid}
//   2 C2S     raw bytes the game sent
//   3 S2C     raw bytes the game received
//   4 EVENT   {u8 code, u8 detailLen, detail[]}  code:1=connecting 2=connected 3=failed
// engine -> dll:
//   0x10 SEND {raw packet bytes}   (Phase 3)
//   0x11 PING -> replies 0x12 PONG

#include <winsock2.h>
#include <windows.h>
#include <ws2tcpip.h>
#include <psapi.h>

#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <unordered_map>
#include <vector>

namespace {

constexpr const char* kPipeName = "\\\\.\\pipe\\silkroad-hub";

// Diagnostic trail in %TEMP% — the engine surfaces its tail on attach timeout
// so a broken pipe/hook shows exactly where the DLL stopped.
void StatusLine(const char* msg) {
    char dir[MAX_PATH] = {};
    if (GetTempPathA(MAX_PATH, dir) == 0) return;
    const std::string path = std::string(dir) + "silkroad-hub-dll.log";
    HANDLE h = CreateFileA(path.c_str(), FILE_APPEND_DATA, FILE_SHARE_READ, nullptr,
                           OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) return;
    char line[224];
    const int n = std::snprintf(line, sizeof(line), "[t+%lus] %s\r\n",
                                static_cast<unsigned long>(GetTickCount() / 1000), msg);
    DWORD written = 0;
    if (n > 0) WriteFile(h, line, static_cast<DWORD>(n), &written, nullptr);
    CloseHandle(h);
}

constexpr uint8_t MSG_HELLO = 1;
constexpr uint8_t MSG_C2S = 2;
constexpr uint8_t MSG_S2C = 3;
constexpr uint8_t MSG_EVENT = 4;
constexpr uint8_t MSG_SEND_CMD = 0x10;
constexpr uint8_t MSG_PING = 0x11;
constexpr uint8_t MSG_PONG = 0x12;

HANDLE g_pipe = INVALID_HANDLE_VALUE;
CRITICAL_SECTION g_pipeCs;
CRITICAL_SECTION g_mapCs;
bool g_hooksInstalled = false;
bool g_specPatched[8] = {};
volatile LONG g_running = 1;
SOCKET g_gameSocket = INVALID_SOCKET;

/* ------------------------------ originals ------------------------------- */

using fn_WSASend = int(WSAAPI*)(SOCKET, LPWSABUF, DWORD, LPDWORD, DWORD, LPWSAOVERLAPPED, LPWSAOVERLAPPED_COMPLETION_ROUTINE);
using fn_WSARecv = int(WSAAPI*)(SOCKET, LPWSABUF, DWORD, LPDWORD, LPDWORD, LPWSAOVERLAPPED, LPWSAOVERLAPPED_COMPLETION_ROUTINE);
using fn_send = int(WSAAPI*)(SOCKET, const char*, int, int);
using fn_recv = int(WSAAPI*)(SOCKET, char*, int, int);
using fn_connect = int(WSAAPI*)(SOCKET, const sockaddr*, int);
using fn_WSAConnect = int(WSAAPI*)(SOCKET, const sockaddr*, int, LPWSABUF, LPWSABUF, LPQOS, LPQOS);
using fn_GQCS = BOOL(WINAPI*)(HANDLE, LPDWORD, PULONG_PTR, LPOVERLAPPED*, DWORD);
using fn_WSAGetOverlappedResult = BOOL(WSAAPI*)(SOCKET, LPWSAOVERLAPPED, LPDWORD, BOOL, LPDWORD);

fn_WSASend p_WSASend = nullptr;
using fn_GetProcAddress = FARPROC(WINAPI*)(HMODULE, LPCSTR);
fn_GetProcAddress p_GetProcAddress = nullptr;
fn_WSARecv p_WSARecv = nullptr;
fn_send p_send = nullptr;
fn_recv p_recv = nullptr;
fn_connect p_connect = nullptr;
fn_WSAConnect p_WSAConnect = nullptr;
fn_GQCS p_GQCS = nullptr;
fn_WSAGetOverlappedResult p_WSAGetOverlappedResult = nullptr;

struct RecvCtx {
    std::vector<WSABUF> bufs;
};
std::unordered_map<WSAOVERLAPPED*, RecvCtx> g_recvMap;

/* -------------------------------- pipe ---------------------------------- */

bool PipeSend(uint8_t type, const void* payload, uint32_t len) {
    if (g_pipe == INVALID_HANDLE_VALUE) return false;
    std::vector<uint8_t> frame(5 + len);
    std::memcpy(frame.data(), &len, 4);
    frame[4] = type;
    if (len && payload) std::memcpy(frame.data() + 5, payload, len);

    EnterCriticalSection(&g_pipeCs);
    HANDLE pipe = g_pipe;
    DWORD written = 0;
    BOOL ok = FALSE;
    if (pipe != INVALID_HANDLE_VALUE)
        ok = WriteFile(pipe, frame.data(), (DWORD)frame.size(), &written, nullptr);
    LeaveCriticalSection(&g_pipeCs);
    return ok && written == frame.size();
}

void PipeSendEvent(uint8_t code, const char* detail) {
    uint8_t dlen = detail ? (uint8_t)std::min<size_t>(255, std::strlen(detail)) : 0;
    std::vector<uint8_t> payload(2 + dlen);
    payload[0] = code;
    payload[1] = dlen;
    if (dlen) std::memcpy(payload.data() + 2, detail, dlen);
    PipeSend(MSG_EVENT, payload.data(), (uint32_t)payload.size());
}

void ForwardBuffers(uint8_t type, LPWSABUF bufs, DWORD count, DWORD bytes) {
    if (!bufs || !count || !bytes) return;
    std::vector<uint8_t> out;
    out.reserve(bytes);
    for (DWORD i = 0; i < count && out.size() < bytes; ++i) {
        if (!bufs[i].buf || !bufs[i].len) continue;
        size_t need = bytes - out.size();
        size_t take = need < bufs[i].len ? need : bufs[i].len;
        out.insert(out.end(), bufs[i].buf, bufs[i].buf + take);
    }
    if (!out.empty()) PipeSend(type, out.data(), (uint32_t)out.size());
}

/* --------------------------- overlapped tracking ------------------------- */

void TrackRecv(LPWSAOVERLAPPED ov, LPWSABUF bufs, DWORD count) {
    if (!ov || !bufs || !count) return;
    RecvCtx ctx;
    ctx.bufs.assign(bufs, bufs + count);
    EnterCriticalSection(&g_mapCs);
    g_recvMap[ov] = std::move(ctx);
    LeaveCriticalSection(&g_mapCs);
}

// Returns true when this overlapped belonged to our tracked WSARecv.
bool TakeRecvCtx(LPWSAOVERLAPPED ov, RecvCtx* out) {
    EnterCriticalSection(&g_mapCs);
    auto it = g_recvMap.find(ov);
    if (it == g_recvMap.end()) {
        LeaveCriticalSection(&g_mapCs);
        return false;
    }
    *out = std::move(it->second);
    g_recvMap.erase(it);
    LeaveCriticalSection(&g_mapCs);
    return true;
}

/* -------------------------------- hooks --------------------------------- */

int WSAAPI Hook_WSASend(SOCKET s, LPWSABUF buffers, DWORD count, LPDWORD sent, DWORD flags,
                        LPWSAOVERLAPPED ov, LPWSAOVERLAPPED_COMPLETION_ROUTINE cr) {
    g_gameSocket = s; // most-recent active socket — command routing target
    if (buffers && count) {
        DWORD total = 0;
        for (DWORD i = 0; i < count; ++i) total += buffers[i].len;
        ForwardBuffers(MSG_C2S, buffers, count, total);
    }
    return p_WSASend(s, buffers, count, sent, flags, ov, cr);
}

int WSAAPI Hook_WSARecv(SOCKET s, LPWSABUF buffers, DWORD count, LPDWORD recvd, LPDWORD flags,
                        LPWSAOVERLAPPED ov, LPWSAOVERLAPPED_COMPLETION_ROUTINE cr) {
    if (!ov && !cr) {
        // Blocking receive — data is valid right after the call returns.
        int r = p_WSARecv(s, buffers, count, recvd, flags, nullptr, nullptr);
        if (r == 0 && recvd && *recvd)
            ForwardBuffers(MSG_S2C, buffers, count, *recvd);
        return r;
    }
    if (!ov) {
        // Completion-routine style (APC) — pass through, capture not possible here.
        return p_WSARecv(s, buffers, count, recvd, flags, ov, cr);
    }
    // Overlapped — completion is observed via GetQueuedCompletionStatus /
    // WSAGetOverlappedResult hooks.
    TrackRecv(ov, buffers, count);
    return p_WSARecv(s, buffers, count, recvd, flags, ov, cr);
}

int WSAAPI Hook_send(SOCKET s, const char* buf, int len, int flags) {
    g_gameSocket = s;
    if (buf && len > 0) PipeSend(MSG_C2S, buf, (uint32_t)len);
    return p_send(s, buf, len, flags);
}

int WSAAPI Hook_recv(SOCKET s, char* buf, int len, int flags) {
    int r = p_recv(s, buf, len, flags);
    if (r > 0) PipeSend(MSG_S2C, buf, (uint32_t)r);
    return r;
}

void DescribeEndpoint(const sockaddr* name, char* out, size_t outLen) {
    out[0] = '\0';
    if (!name) return;
    if (name->sa_family == AF_INET) {
        const auto* in = reinterpret_cast<const sockaddr_in*>(name);
        char ip[INET_ADDRSTRLEN] = {};
        inet_ntop(AF_INET, &in->sin_addr, ip, sizeof(ip));
        std::snprintf(out, outLen, "%s:%u", ip, ntohs(in->sin_port));
    } else if (name->sa_family == AF_INET6) {
        const auto* in6 = reinterpret_cast<const sockaddr_in6*>(name);
        char ip[INET6_ADDRSTRLEN] = {};
        inet_ntop(AF_INET6, &in6->sin6_addr, ip, sizeof(ip));
        std::snprintf(out, outLen, "[%s]:%u", ip, ntohs(in6->sin6_port));
    }
}

int WSAAPI Hook_connect(SOCKET s, const sockaddr* name, int namelen) {
    char detail[80];
    DescribeEndpoint(name, detail, sizeof(detail));
    PipeSendEvent(1, detail);
    int r = p_connect(s, name, namelen);
    g_gameSocket = s;
    PipeSendEvent(r == 0 ? 2 : 3, r == 0 ? detail : "connect failed");
    return r;
}

int WSAAPI Hook_WSAConnect(SOCKET s, const sockaddr* name, int namelen, LPWSABUF callerData,
                           LPWSABUF calleeData, LPQOS sqos, LPQOS gqos) {
    char detail[80];
    DescribeEndpoint(name, detail, sizeof(detail));
    PipeSendEvent(1, detail);
    int r = p_WSAConnect(s, name, namelen, callerData, calleeData, sqos, gqos);
    g_gameSocket = s;
    PipeSendEvent(r == 0 ? 2 : 3, r == 0 ? detail : "connect failed");
    return r;
}

BOOL WINAPI Hook_GetQueuedCompletionStatus(HANDLE port, LPDWORD bytes, PULONG_PTR key,
                                           LPOVERLAPPED* ovl, DWORD timeout);
BOOL WSAAPI Hook_WSAGetOverlappedResult(SOCKET s, LPWSAOVERLAPPED ov, LPDWORD bytes, BOOL wait, LPDWORD flags);

// The game resolves several winsock functions dynamically (GetProcAddress /
// delay-load) — an IAT patch alone misses them. Intercept resolution and
// hand back our detours; originals are captured on first sight.
FARPROC WINAPI Hook_GetProcAddress(HMODULE mod, LPCSTR name) {
    FARPROC real = p_GetProcAddress ? p_GetProcAddress(mod, name) : nullptr;
    if (!name || !real) return real;
    HMODULE ws2 = GetModuleHandleA("ws2_32.dll");
    HMODULE k32 = GetModuleHandleA("kernel32.dll");
    if (mod != ws2 && mod != k32) return real;

    struct Entry { const char* n; void* hook; void** orig; };
    static const Entry map[] = {
        {"WSASend", reinterpret_cast<void*>(Hook_WSASend), reinterpret_cast<void**>(&p_WSASend)},
        {"WSARecv", reinterpret_cast<void*>(Hook_WSARecv), reinterpret_cast<void**>(&p_WSARecv)},
        {"send", reinterpret_cast<void*>(Hook_send), reinterpret_cast<void**>(&p_send)},
        {"recv", reinterpret_cast<void*>(Hook_recv), reinterpret_cast<void**>(&p_recv)},
        {"connect", reinterpret_cast<void*>(Hook_connect), reinterpret_cast<void**>(&p_connect)},
        {"WSAConnect", reinterpret_cast<void*>(Hook_WSAConnect), reinterpret_cast<void**>(&p_WSAConnect)},
        {"WSAGetOverlappedResult", reinterpret_cast<void*>(Hook_WSAGetOverlappedResult),
         reinterpret_cast<void**>(&p_WSAGetOverlappedResult)},
        {"GetQueuedCompletionStatus", reinterpret_cast<void*>(Hook_GetQueuedCompletionStatus),
         reinterpret_cast<void**>(&p_GQCS)},
    };
    for (const auto& e : map) {
        if (std::strcmp(name, e.n) == 0) {
            if (e.orig && !*e.orig) *e.orig = reinterpret_cast<void*>(real);
            return reinterpret_cast<FARPROC>(e.hook);
        }
    }
    return real;
}

BOOL WINAPI Hook_GetQueuedCompletionStatus(HANDLE port, LPDWORD bytes, PULONG_PTR key,
                                           LPOVERLAPPED* ovl, DWORD timeout) {
    BOOL r = p_GQCS(port, bytes, key, ovl, timeout);
    if (r && ovl && *ovl && bytes && *bytes) {
        RecvCtx ctx;
        if (TakeRecvCtx(*ovl, &ctx))
            ForwardBuffers(MSG_S2C, ctx.bufs.data(), (DWORD)ctx.bufs.size(), *bytes);
    }
    return r;
}

BOOL WSAAPI Hook_WSAGetOverlappedResult(SOCKET s, LPWSAOVERLAPPED ov, LPDWORD bytes, BOOL wait, LPDWORD flags) {
    BOOL r = p_WSAGetOverlappedResult(s, ov, bytes, wait, flags);
    if (r && ov && bytes && *bytes) {
        RecvCtx ctx;
        if (TakeRecvCtx(ov, &ctx))
            ForwardBuffers(MSG_S2C, ctx.bufs.data(), (DWORD)ctx.bufs.size(), *bytes);
    }
    return r;
}

/* ------------------------------- IAT patch ------------------------------ */

bool PatchIat(HMODULE module, const char* dllName, const char* funcName, void* hook, void** original) {
    auto* dos = reinterpret_cast<IMAGE_DOS_HEADER*>(module);
    if (dos->e_magic != IMAGE_DOS_SIGNATURE) return false;
    auto* nt = reinterpret_cast<IMAGE_NT_HEADERS*>(reinterpret_cast<uint8_t*>(module) + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE) return false;
    const auto& dir = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!dir.VirtualAddress) return false;

    auto* imp = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(reinterpret_cast<uint8_t*>(module) + dir.VirtualAddress);
    for (; imp->Name; ++imp) {
        const char* name = reinterpret_cast<const char*>(reinterpret_cast<uint8_t*>(module) + imp->Name);
        if (_stricmp(name, dllName) != 0) continue;

        auto* thunk = imp->OriginalFirstThunk
            ? reinterpret_cast<IMAGE_THUNK_DATA*>(reinterpret_cast<uint8_t*>(module) + imp->OriginalFirstThunk)
            : nullptr;
        auto* iat = reinterpret_cast<IMAGE_THUNK_DATA*>(reinterpret_cast<uint8_t*>(module) + imp->FirstThunk);

        for (DWORD i = 0; iat[i].u1.Function; ++i) {
            if (thunk && IMAGE_SNAP_BY_ORDINAL(thunk[i].u1.Ordinal)) continue;
            if (thunk) {
                auto* ibn = reinterpret_cast<IMAGE_IMPORT_BY_NAME*>(reinterpret_cast<uint8_t*>(module) + thunk[i].u1.AddressOfData);
                if (std::strcmp(reinterpret_cast<const char*>(ibn->Name), funcName) != 0) continue;
            } else {
                // No original thunk: resolve by address against the export table.
                HMODULE hDll = GetModuleHandleA(dllName);
                if (!hDll) return false;
                void* proc = reinterpret_cast<void*>(GetProcAddress(hDll, funcName));
                if (!proc || reinterpret_cast<void*>(iat[i].u1.Function) != proc) continue;
            }

            DWORD oldProtect = 0;
            if (!VirtualProtect(&iat[i].u1.Function, sizeof(ULONG_PTR), PAGE_READWRITE, &oldProtect)) return false;
            if (original) *original = reinterpret_cast<void*>(iat[i].u1.Function);
            iat[i].u1.Function = reinterpret_cast<ULONG_PTR>(hook);
            VirtualProtect(&iat[i].u1.Function, sizeof(ULONG_PTR), oldProtect, &oldProtect);
            return true;
        }
    }
    return false;
}

struct HookSpec {
    const char* dll;
    const char* func;
    void* hook;
    void** original;
    bool required;
};

void InstallHooks() {
    if (g_hooksInstalled) return;
    g_hooksInstalled = true;

    static HookSpec specs[] = {
        {"ws2_32.dll", "WSASend", reinterpret_cast<void*>(Hook_WSASend), reinterpret_cast<void**>(&p_WSASend), true},
        {"ws2_32.dll", "WSARecv", reinterpret_cast<void*>(Hook_WSARecv), reinterpret_cast<void**>(&p_WSARecv), false},
        {"ws2_32.dll", "send", reinterpret_cast<void*>(Hook_send), reinterpret_cast<void**>(&p_send), true},
        {"ws2_32.dll", "recv", reinterpret_cast<void*>(Hook_recv), reinterpret_cast<void**>(&p_recv), false},
        {"ws2_32.dll", "connect", reinterpret_cast<void*>(Hook_connect), reinterpret_cast<void**>(&p_connect), false},
        {"ws2_32.dll", "WSAConnect", reinterpret_cast<void*>(Hook_WSAConnect), reinterpret_cast<void**>(&p_WSAConnect), false},
        {"kernel32.dll", "GetQueuedCompletionStatus", reinterpret_cast<void*>(Hook_GetQueuedCompletionStatus),
         reinterpret_cast<void**>(&p_GQCS), false},
        {"ws2_32.dll", "WSAGetOverlappedResult", reinterpret_cast<void*>(Hook_WSAGetOverlappedResult),
         reinterpret_cast<void**>(&p_WSAGetOverlappedResult), false},
        {"kernel32.dll", "GetProcAddress", reinterpret_cast<void*>(Hook_GetProcAddress),
         reinterpret_cast<void**>(&p_GetProcAddress), true},
    };

    HMODULE modules[256];
    DWORD needed = 0;
    HMODULE self = nullptr;
    GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                       reinterpret_cast<LPCSTR>(&InstallHooks), &self);
    EnumProcessModules(GetCurrentProcess(), modules, sizeof(modules), &needed);
    DWORD count = needed / sizeof(HMODULE);

    int patched = 0;
    for (size_t si = 0; si < sizeof(specs) / sizeof(specs[0]); ++si) {
        const auto& spec = specs[si];
        bool done = false;
        for (DWORD m = 0; m < count && !done; ++m) {
            if (modules[m] == self) continue;
            if (PatchIat(modules[m], spec.dll, spec.func, spec.hook, spec.original)) {
                done = true;
                ++patched;
            }
        }
        // Fallback: patch the main module explicitly even if enumeration missed it.
        if (!done && PatchIat(GetModuleHandleA(nullptr), spec.dll, spec.func, spec.hook, spec.original)) {
            done = true;
            ++patched;
        }
        g_specPatched[si] = done;
    }
    static const char* kNames[] = {"WSASend", "WSARecv", "send", "recv", "connect", "WSAConnect", "GQCS", "WSAGetOverlapped", "GetProcAddr"};
    std::string list;
    for (size_t i = 0; i < sizeof(specs) / sizeof(specs[0]); ++i) {
        list += kNames[i];
        list += g_specPatched[i] ? "+ " : "- ";
    }
    char hookMsg[200];
    std::snprintf(hookMsg, sizeof(hookMsg), "hooks %d/9: %s", patched, list.c_str());
    StatusLine(hookMsg);
}

/* ------------------------------ worker ---------------------------------- */

void HandleCommand(uint8_t type, const std::vector<uint8_t>& payload) {
    switch (type) {
        case MSG_PING:
            PipeSend(MSG_PONG, nullptr, 0);
            break;
        case MSG_SEND_CMD:
            // Phase 3: inject a packet into the game's outbound stream.
            if (g_gameSocket != INVALID_SOCKET && !payload.empty() && p_send)
                p_send(g_gameSocket, reinterpret_cast<const char*>(payload.data()), (int)payload.size(), 0);
            break;
        default:
            break;
    }
}

DWORD WINAPI WorkerThread(LPVOID) {
    // The engine publishes a per-process pipe name via SILKHUB_PIPE so a
    // stale session can never hijack this connection (fallback: fixed name).
    const char* envPipe = std::getenv("SILKHUB_PIPE");
    const std::string pipeName = (envPipe && envPipe[0]) ? envPipe : kPipeName;
    {
        char m[160];
        std::snprintf(m, sizeof(m), "worker started (pipe=%s)", pipeName.c_str());
        StatusLine(m);
    }
    unsigned attempt = 0;
    while (InterlockedCompareExchange(&g_running, 1, 1) == 1) {
        HANDLE pipe = CreateFileA(pipeName.c_str(), GENERIC_READ | GENERIC_WRITE, 0, nullptr, OPEN_EXISTING, 0, nullptr);
        if (pipe == INVALID_HANDLE_VALUE) {
            ++attempt;
            if (attempt % 15 == 1) {  // every ~6s
                char m[80];
                std::snprintf(m, sizeof(m), "pipe connect retry #%u (win32=%lu)", attempt, GetLastError());
                StatusLine(m);
            }
            Sleep(400);
            continue;
        }
        DWORD mode = PIPE_READMODE_BYTE;
        SetNamedPipeHandleState(pipe, &mode, nullptr, nullptr);

        EnterCriticalSection(&g_pipeCs);
        g_pipe = pipe;
        LeaveCriticalSection(&g_pipeCs);

        const uint32_t pid = GetCurrentProcessId();
        PipeSend(MSG_HELLO, &pid, sizeof(pid));
        StatusLine("pipe connected + HELLO sent");

        // Diagnostic SILKHUB_NO_HOOKS=1: connect the pipe but never touch
        // the game's IAT — isolates hooks vs injection as the stall cause.
        char noHooksBuf[8] = {};
        const bool noHooks =
            GetEnvironmentVariableA("SILKHUB_NO_HOOKS", noHooksBuf, sizeof(noHooksBuf)) > 0 &&
            noHooksBuf[0] == '1';
        if (noHooks) {
            StatusLine("hooks skipped (SILKHUB_NO_HOOKS=1)");
        } else {
            // Hooks go in LATE: patching the IAT while the game's loader is
            // still resolving imports (first few hundred ms) stalled the
            // loading screen. The game's first network use comes after loading.
            Sleep(3000);
            InstallHooks();
        }

        std::vector<uint8_t> payload;
        while (InterlockedCompareExchange(&g_running, 1, 1) == 1) {
            uint8_t hdr[5];
            DWORD rd = 0;
            if (!ReadFile(pipe, hdr, 5, &rd, nullptr) || rd != 5) break;
            uint32_t plen = 0;
            std::memcpy(&plen, hdr, 4);
            if (plen > (1u << 20)) break;
            payload.assign(plen, 0);
            if (plen > 0 && (!ReadFile(pipe, payload.data(), plen, &rd, nullptr) || rd != plen)) break;
            HandleCommand(hdr[4], payload);
        }

        EnterCriticalSection(&g_pipeCs);
        if (g_pipe == pipe) {
            CloseHandle(g_pipe);
            g_pipe = INVALID_HANDLE_VALUE;
        }
        LeaveCriticalSection(&g_pipeCs);
        Sleep(800);
    }
    return 0;
}

}  // namespace

BOOL APIENTRY DllMain(HMODULE hModule, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(hModule);
        InitializeCriticalSection(&g_pipeCs);
        InitializeCriticalSection(&g_mapCs);
        CreateThread(nullptr, 0, WorkerThread, nullptr, 0, nullptr);
    } else if (reason == DLL_PROCESS_DETACH) {
        InterlockedExchange(&g_running, 0);
    }
    return TRUE;
}
