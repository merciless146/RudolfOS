#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 3): keep where a program crashed. rudolf-settings segfaulted at least 8 times (health.log,
# 2026-12-03 and 2026-12-05 01:22:37), but its entry kept only the program's name ("rudolf-settings stopped (segmentation
# fault)"), and the kernel's line (segfault at … ip … in LIB[offset]) is rotated out of dmesg after 4 starts. The entry
# keeps the library and the offset now, as crash_list's do; only that, never memory contents or a program's arguments.
# rudolfd.c itself (crash_entry, what health_tick keeps for each of the kernel's crash lines), with fixture lines.
#   sh crashwhere163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SRC=$ISO/sys/rudolfd.c
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p "$W/run"
command -v gcc >/dev/null 2>&1 || { echo 'SKIP (no gcc)'; exit 0; }
gcc -O2 -w -DRUN="\"$W/run\"" -DPERSIST="\"$W/persist\"" -o "$W/t" $HERE/fixtures/crashwhere163.c -lz 2>"$W/cc" || { cat "$W/cc"; echo 'FAIL build'; exit 1; }
"$W/t" >"$W/out" 2>"$W/err"
H=$W/run/health.log
L=$(grep '"k":"crash"' "$H" 2>/dev/null)
S=$(printf '%s\n' "$L" | sed -n '/rudolf-settings/{p;q}')
C=$(printf '%s\n' "$L" | sed -n '/cmatrix/{p;q}')
ok '1. each crash line is one entry in health.log' $([ "$(printf '%s\n' "$L" | grep -c .)" = 2 ]; echo $?) "$(cat "$W/err") $(cat "$H" 2>/dev/null)"
ok '2. ...keeping the program and how it ended, as before' $(printf '%s' "$S" | grep -q '"m":"rudolf-settings stopped (segmentation fault'; echo $?) "$S"
ok '3. ...and where: the library and the offset inside it' $(printf '%s' "$S" | grep -q 'segmentation fault in libc.so.6+7f3c1a200000+1a0000)"'; echo $?) "$S"
ok '4. ...and nothing else of the kernel line (no ip, no sp, no error code, no memory)' $(! printf '%s' "$S$C" | grep -qE 'ip 0000|sp 0000|error [0-9]'; echo $?) "$S$C"
ok '5. a crash line with no library named reads exactly as it did before' $(printf '%s' "$C" | grep -q '"m":"cmatrix stopped (segmentation fault)"'; echo $?) "$C"
ok '6. health_tick keeps its entry for each crash line of the kernel through it' \
  $(grep -q 'crash_entry(b);' "$SRC" && ! grep -q 'health_add("crash", "%.*s stopped (%s)' "$SRC"; echo $?)
ok '7. crash_list and health_tick parse the place in one function' \
  $(grep -q 'crash_where(b, where, sizeof where)' "$SRC" && [ "$(grep -c 'crash_where(' "$SRC")" -ge 3 ]; echo $?)
ok '8. it reads only the library and the offset from the line (never contents or arguments)' \
  $(grep -q 'const char \*in = strstr(b, " in ")' "$SRC" && grep -q 'strcspn(off, ",]")' "$SRC"; echo $?)
gcc -fsyntax-only -Wall -Wno-misleading-indentation "$SRC" 2>"$W/cc2"; ok '9. rudolfd.c builds without an error' $? "$(head -3 "$W/cc2")"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
