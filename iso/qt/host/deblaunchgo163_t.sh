#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-04 21:11 CST: "Starport GE did not start (exit status 3)", and its window came a moment later
# and the game played: its launcher handed the game to Wine and ended with a status of its own). rudolf-debian launch on a stand-in
# Debian of this computer's programs (as debtermend163_t.sh):
#   1. a launcher that starts its program and ends at once with an error (3): no "did not start" message (the program it started
#      runs on, marked as this launch's)
#   2. a launcher that ends at once with an error and leaves nothing running: the message, as before
#   3. what the launch started still has its mark (RUDOLF_LAUNCH), and nothing of another launch is taken for it
# Needs root (a mount namespace of its own), gcc, python3.   sh deblaunchgo163_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc setsid sleep; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
unshare -m --propagation private sh -s "$W" <<'EOS'
W=$1; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run/rudolf 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run/rudolf || { echo "cannot make the folders"; exit 1; }
mkdir -p /persist/home/rudolf /home/rudolf && mount --bind /persist/home/rudolf /home/rudolf
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/etc $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root $D/usr/share/applications
for b in sh bash sleep setsid cat env; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; done; done
echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' > $D/etc/passwd; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
printf '[Desktop Entry]\nType=Application\nName=Handing over\nExec=/bin/sh -c "setsid sleep 7601 >/dev/null 2>&1 & exit 3"\n' > $D/usr/share/applications/handover.desktop
printf '[Desktop Entry]\nType=Application\nName=Ending\nExec=/bin/sh -c "echo err:module:failed >&2; exit 3"\n' > $D/usr/share/applications/ending.desktop
chown -R 200000:200000 $D; chown 1000:1000 $D/home/rudolf; chmod 1777 $D/tmp
R="$W/rudolf-debian"; A=$($R pty k0 2>&1)   # (the sandbox started, as a Terminal tab does)
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 '[ -S /run/rudolf/term/k0.sock ]' 50
up() { for p in /proc/[0-9]*; do grep -qa "sleep.$1" $p/cmdline 2>/dev/null && [ "$(cut -d' ' -f3 $p/stat 2>/dev/null)" != Z ] && return 0; done; return 1; }
reqs() { ls /run/rudolf/portal/req 2>/dev/null | grep -c '^lxfail-.*[0-9]\.json$'; }
$R launch handover >/dev/null 2>&1; w8 'up 7601' 30; timeout 7 tail -f /dev/null
ok "1. a launcher that hands its program over and ends with 3: no \"did not start\" (its program runs on)" "$(up 7601 && [ "$(reqs)" = 0 ] && echo 1)" "running: $(up 7601 && echo yes) requests: $(reqs)"
m=$(for p in /proc/[0-9]*; do grep -qa "sleep.7601" $p/cmdline 2>/dev/null && tr '\0' '\n' < $p/environ | grep '^RUDOLF_LAUNCH='; done | head -1)
ok "3. what the launch started carries its mark (RUDOLF_LAUNCH=PID-TIME)" "$(echo "$m" | grep -qE '^RUDOLF_LAUNCH=[0-9]+-[0-9]+$' && echo 1)" "$m"
$R launch ending >/dev/null 2>&1; w8 '[ "$(reqs)" -ge 1 ]' 75
ok "2. a launcher that ends with an error, nothing left running: the message, as before (one)" "$([ "$(reqs)" = 1 ] && echo 1)" "requests: $(reqs) $(ls /run/rudolf/portal/req 2>/dev/null)"
pkill -f 'sleep 7601' 2>/dev/null; $R stop >/dev/null 2>&1
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOS
