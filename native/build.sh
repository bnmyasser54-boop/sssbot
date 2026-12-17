#!/usr/bin/env bash
# Cross-compile the native layer (x86 Windows) without MSVC/mingw:
#   pip install ziglang   (zig is a self-contained cross toolchain)
# Output: native/dist/silkroad_inject.dll + native/dist/injector.exe
# Works on Linux/macOS/Windows(Git-Bash) — detects python3/python.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist
mkdir -p dist

PY="$(command -v python3 || command -v python || true)"
[ -n "$PY" ] || { echo "python3 (or python) required"; exit 1; }

if ! "$PY" -m ziglang version >/dev/null 2>&1; then
  echo "installing ziglang..."
  "$PY" -m pip install --quiet ziglang
fi

echo ">> building silkroad_inject.dll (x86-windows-gnu)"
"$PY" -m ziglang c++ -target x86-windows-gnu -O2 -std=c++17 -fno-exceptions -fno-rtti \
    -shared -o dist/silkroad_inject.dll dll/dll.cpp \
    -lws2_32 -lpsapi

echo ">> building injector.exe (x86-windows-gnu)"
"$PY" -m ziglang c++ -target x86-windows-gnu -O2 -std=c++17 -fno-exceptions -fno-rtti \
    -o dist/injector.exe injector/injector.cpp

echo ">> done:"
ls -la dist/
