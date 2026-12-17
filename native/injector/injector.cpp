// Silkroad Hub — injector (x86 console exe)
//
// Usage: injector.exe <game.exe> [game args...]
//   1. creates the game process SUSPENDED
//   2. prints "PID=<pid>" immediately (engine matches the pipe HELLO on this)
//   3. injects silkroad_inject.dll via CreateRemoteThread(LoadLibraryA)
//   4. resumes the game and exits 0 (or prints "ERR ..." and exits non-zero)
//
// DLL path: env SILKHUB_DLL, else silkroad_inject.dll next to this exe.

#include <windows.h>
#include <tlhelp32.h>
#include <cstring>
#include <cstdlib>

#include <cstdio>
#include <string>
#include <vector>

namespace {

std::string ExeDir() {
    char buf[MAX_PATH] = {};
    GetModuleFileNameA(nullptr, buf, MAX_PATH);
    std::string s(buf);
    auto pos = s.find_last_of("\\/");
    return pos == std::string::npos ? std::string(".") : s.substr(0, pos);
}

[[noreturn]] void Fail(const char* msg, DWORD err, DWORD pid) {
    std::printf("ERR %s (win32=%lu pid=%lu)\n", msg, err, pid);
    std::fflush(stdout);
    ExitProcess(1);
}

}  // namespace

int main(int argc, char** argv) {
    if (argc < 2) {
        std::printf("usage: injector <game.exe> [game args...]\n");
        return 2;
    }

    std::string dll;
    char envBuf[MAX_PATH] = {};
    if (GetEnvironmentVariableA("SILKHUB_DLL", envBuf, MAX_PATH) > 0)
        dll = envBuf;
    else
        dll = ExeDir() + "\\silkroad_inject.dll";

    if (GetFileAttributesA(dll.c_str()) == INVALID_FILE_ATTRIBUTES) {
        std::printf("ERR dll not found: %s\n", dll.c_str());
        return 2;
    }

    // The engine publishes its per-process pipe name via SILKHUB_PIPE.
    // --pipe=<name> carries the engine's pipe name (bulletproof); it is NOT
    // forwarded to the game. Env is only a fallback.
    std::string pipeArg;
    std::vector<char*> fwd;  // game command line: exe + real game args
    for (int i = 1; i < argc; ++i) {
        const char* a = argv[i];
        if (std::strncmp(a, "--pipe=", 7) == 0 && a[7] != '\0') pipeArg = a + 7;
        else fwd.push_back(argv[i]);
    }
    const char* envPipe = pipeArg.empty() ? std::getenv("SILKHUB_PIPE") : pipeArg.c_str();
    const std::string pipeName = (envPipe && envPipe[0]) ? envPipe : "\\\\.\\pipe\\silkroad-hub";
    std::printf("INJ start pipe=%s\n", pipeName.c_str());
    std::fflush(stdout);
    // Native Win32 env set — the game (and the DLL inside it) inherit this
    // reliably regardless of how the engine spawned us.
    SetEnvironmentVariableA("SILKHUB_PIPE", pipeName.c_str());
    if (!WaitNamedPipeA(pipeName.c_str(), 3000)) {
        std::printf("ERR engine pipe not listening: %s (win32=%lu)\n", pipeName.c_str(), GetLastError());
        return 3;
    }

    // Command line: every game argument quoted, exe included — --pipe= filtered.
    std::string cl;
    for (size_t i = 0; i < fwd.size(); ++i) {
        if (i > 0) cl += ' ';
        cl += '"';
        cl += fwd[i];
        cl += '"';
    }
    std::vector<char> clBuf(cl.begin(), cl.end());
    clBuf.push_back('\0');

    STARTUPINFOA si{};
    si.cb = sizeof(si);
    PROCESS_INFORMATION pi{};

    // The game MUST run with its own folder as the working directory —
    // it loads media.pk2/data with relative paths and hangs on the splash
    // screen otherwise.
    std::string gamePath = argv[1];
    auto gpos = gamePath.find_last_of("\\/");
    std::string gameDir = gpos == std::string::npos ? std::string(".") : gamePath.substr(0, gpos);

    // A previous run's game (crash / failed attach) can hold the client's
    // single-instance mutex and make every new launch silently show nothing.
    {
        const char* base = (gpos == std::string::npos) ? argv[1] : argv[1] + gpos + 1;
        HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if (snap != INVALID_HANDLE_VALUE) {
            PROCESSENTRY32 pe{};
            pe.dwSize = sizeof(pe);
            while (Process32First(snap, &pe)) {
                if (pe.th32ProcessID != GetCurrentProcessId() &&
                    _stricmp(pe.szExeFile, base) == 0) {
                    HANDLE h = OpenProcess(PROCESS_TERMINATE, FALSE, pe.th32ProcessID);
                    if (h) {
                        TerminateProcess(h, 1);
                        CloseHandle(h);
                        std::printf("KILLED stale %s pid=%lu\n", pe.szExeFile,
                                    static_cast<unsigned long>(pe.th32ProcessID));
                    }
                }
            }
            CloseHandle(snap);
        }
    }

    if (!CreateProcessA(argv[1], clBuf.data(), nullptr, nullptr, FALSE, CREATE_SUSPENDED,
                        nullptr, gameDir.c_str(), &si, &pi)) {
        Fail("CreateProcessA", GetLastError(), 0);
    }

    // Announce the PID BEFORE injection: the DLL's pipe HELLO may arrive
    // while the main thread is still suspended.
    std::printf("PID=%lu\n", pi.dwProcessId);
    std::fflush(stdout);

    const size_t dllLen = dll.size() + 1;
    LPVOID remote = VirtualAllocEx(pi.hProcess, nullptr, dllLen, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!remote)
        Fail("VirtualAllocEx", GetLastError(), pi.dwProcessId);

    SIZE_T written = 0;
    if (!WriteProcessMemory(pi.hProcess, remote, dll.c_str(), dllLen, &written) || written != dllLen) {
        DWORD err = GetLastError();
        VirtualFreeEx(pi.hProcess, remote, 0, MEM_RELEASE);
        Fail("WriteProcessMemory", err, pi.dwProcessId);
    }

    HMODULE k32 = GetModuleHandleA("kernel32.dll");
    auto loadLibraryA = reinterpret_cast<LPTHREAD_START_ROUTINE>(GetProcAddress(k32, "LoadLibraryA"));
    if (!loadLibraryA) {
        VirtualFreeEx(pi.hProcess, remote, 0, MEM_RELEASE);
        Fail("GetProcAddress(LoadLibraryA)", GetLastError(), pi.dwProcessId);
    }

    HANDLE thread = CreateRemoteThread(pi.hProcess, nullptr, 0, loadLibraryA, remote, 0, nullptr);
    if (!thread) {
        DWORD err = GetLastError();
        VirtualFreeEx(pi.hProcess, remote, 0, MEM_RELEASE);
        Fail("CreateRemoteThread", err, pi.dwProcessId);
    }

    WaitForSingleObject(thread, 20000);
    DWORD loadResult = 0;
    GetExitCodeThread(thread, &loadResult);
    CloseHandle(thread);
    VirtualFreeEx(pi.hProcess, remote, 0, MEM_RELEASE);

    if (loadResult == 0) {  // LoadLibrary returned NULL in the target
        TerminateProcess(pi.hProcess, 1);
        Fail("LoadLibrary failed inside game process", 0, pi.dwProcessId);
    }

    if (ResumeThread(pi.hThread) == (DWORD)-1) {
        DWORD err = GetLastError();
        TerminateProcess(pi.hProcess, 1);
        Fail("ResumeThread", err, pi.dwProcessId);
    }

    std::printf("OK\n");
    std::fflush(stdout);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return 0;
}
