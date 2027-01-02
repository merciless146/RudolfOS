#!/bin/sh
# 1.6.5: patch 0002's test (iso/wine/patches/0002-ws2_32-keep-a-finished-threads-hostent.patch). Starport GE crashed in Wine when it connected: it
# looks its server up in a thread of its own and reads the answer after that thread has ended, and Wine had freed it and used the memory again.
# hostthread.c, built here with mingw-w64, does the same with "localhost": nothing leaves this computer, and nothing of a game is used.
#   EXPECT=kept (the default): Rudolf's Wine, the patch applied.    EXPECT=lost: an unpatched Wine, to show that the test sees the fault.
# Needs: wine (or WINE=path), a mingw-w64 compiler (MINGW=...: x86_64-w64-mingw32-gcc, or i686-w64-mingw32-gcc for the 32-bit part, which is the
# game's). No display. As root, Wine runs as the test user `negavg`. It stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd); WINE=${WINE:-wine}; MINGW=${MINGW:-x86_64-w64-mingw32-gcc}; EXPECT=${EXPECT:-kept}; PASS=0; FAIL=0
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; printf '   got: %s\n' "$3"; fi; }
case $EXPECT in kept|lost) ;; *) echo "EXPECT is kept or lost"; exit 2;; esac
for c in "$WINE" "$MINGW"; do command -v "$c" >/dev/null 2>&1 || { echo "SKIP: needs $c"; exit 0; }; done
T=$(mktemp -d /tmp/hostthread.XXXXXX); chmod 755 "$T"; WUSER=
if [ "$(id -u)" = 0 ]; then WUSER=negavg; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; fi
asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }
"$MINGW" -O1 -Wall -o "$T/hostthread.exe" "$H/hostthread.c" -lws2_32 -lpsapi 2>"$T/cc" || { cat "$T/cc"; echo "FAIL the program's build"; rm -rf "$T"; exit 1; }
mkdir "$T/pfx"; [ -n "$WUSER" ] && chown -R "$WUSER" "$T"
B=$(command -v "$WINE"); WSRV=${WINESERVER:-}
for w in "$WSRV" "$(dirname "$B")/server/wineserver" "$(dirname "$B")/wineserver" "$(dirname "$B")/wineserver64" "$(command -v wineserver 2>/dev/null)"; do [ -n "$w" ] && [ -x "$w" ] && { WSRV=$w; break; }; done
echo "- $("$B" --version 2>/dev/null), $MINGW"
WENV="HOME='$T' WINEPREFIX='$T/pfx' WINEDEBUG=fixme-all WINEDLLOVERRIDES='mscoree,mshtml='"
asuser "$WENV timeout 300 '$B' wineboot -i >'$T/boot.log' 2>&1; HOME='$T' WINEPREFIX='$T/pfx' timeout 180 '$WSRV' -w >>'$T/boot.log' 2>&1"
[ -f "$T/pfx/system.reg" ] || { echo "FAIL the prefix"; tail -15 "$T/boot.log"; rm -rf "$T"; exit 1; }
run() { asuser "cd '$T' && $WENV timeout 300 '$B' '$T/hostthread.exe' ${1:-} 2>'$T/err'; echo \"exit \$?\"" | tr -d '\r' | tr '\n' ' '; }
o=$(run)
if [ "$EXPECT" = kept ]; then
	ok "an address looked up by a thread that has ended can still be read, also after 60 more" "$(case $o in *"kept exit 0 "*) echo 1;; esac)" "$o $(tail -3 "$T/err")"
	o=$(run many); ok "3000 such threads: the memory does not grow ($o)" "$(case $o in *"exit 0 "*) echo 1;; esac)" "$o $(tail -3 "$T/err")"
else ok "an unpatched Wine has written over it (the fault the patch mends)" "$(case $o in *"lost"*"exit 1 "*) echo 1;; esac)" "$o $(tail -3 "$T/err")"; fi
asuser "HOME='$T' WINEPREFIX='$T/pfx' timeout 30 '$WSRV' -k" >/dev/null 2>&1; rm -rf "$T"
echo "hostthread_t: $PASS passed, $FAIL failed (expected: $EXPECT)"; [ "$FAIL" = 0 ]
