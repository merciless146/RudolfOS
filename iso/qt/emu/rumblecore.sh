#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 16, item 5): Emu's rumble test's made-up core (rumblecore.c) with iso/sys/emu/lr_api.c, as WebAssembly, twice:
# OUT/pcsx.wasm with this tree's lr_api.c, and OUT/old/pcsx.wasm with its rumble taken out, as a core built before rumble was there.
#   sh rumblecore.sh OUT WASI LIBRETRO-INCLUDE     (WASI: wasi-sysroot 22 and its builtins, as mkemu.sh's src/wasi; clang 18)
set -e
OUT=$1; W=$2; INC=$3; H=$(cd "$(dirname "$0")" && pwd); mkdir -p "$OUT/old"
LIBS=$W/lib/wasi/libclang_rt.builtins-wasm32.a
b() { clang --target=wasm32-wasi --sysroot="$W/wasi-sysroot" -O2 -Wall -Wno-unused-parameter -I"$INC" -mexec-model=reactor -nodefaultlibs -Wl,--export=malloc -Wl,--export=free -Wl,--export-memory \
	-Wl,--initial-memory=16777216 -Wl,--max-memory=67108864 -o "$2" "$H/rumblecore.c" "$1" -lc "$LIBS"; }
b "$H/../../sys/emu/lr_api.c" "$OUT/pcsx.wasm"
sed -e '/^EX(lr_rumble)/d' -e '/RETRO_ENVIRONMENT_GET_RUMBLE_INTERFACE/d' "$H/../../sys/emu/lr_api.c" > "$OUT/old/lr_api.c"
! grep -q 'EX(lr_rumble)\|GET_RUMBLE' "$OUT/old/lr_api.c"
b "$OUT/old/lr_api.c" "$OUT/old/pcsx.wasm"
ls -l "$OUT/pcsx.wasm" "$OUT/old/pcsx.wasm"
