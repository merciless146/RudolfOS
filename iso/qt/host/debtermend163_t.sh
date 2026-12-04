#!/bin/sh
# 1.6.3 (the owner, 2026-12-03: Debian's `hollywood` run in a Terminal kept going after its window closed: its tmux server, drawn
# nowhere, started cmatrix after cmatrix, each failing at once): a Terminal tab's programs end with the tab (rudolf-debian.c
# term_end_all). rudolf-debian's own terminal (pty), in its own sandbox, on a stand-in Debian made of this computer's programs (as
# debhome_t.sh), talked to on its socket as rudolfd does (W: typed, R: read, K: closed):
#   1. a program left running in the background, one that left the shell's session (setsid, as tmux's server does) and one
#      started with nohup are all running while the tab is open
#   2. the tab closed (K): all three end, within a few seconds
#   3. another tab's programs are not touched when the first closes
#   4. the shell ending (exit) ends what it left running too
#   5. a tab nobody asks for any more (its window went without closing it): ended after RUDOLF_TERM_IDLE seconds (5 here)
#   6. a program of the sandbox without the tab's mark (a graphical app, as `rudolf-debian launch` starts them) is never ended
# Needs root (a mount namespace of its own: /persist, /home and /run/rudolf are empty folders there), gcc, python3, bash.
#   sh debtermend163_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 bash setsid nohup sleep; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
cat > "$W/term.py" <<'P'
import socket, sys, time
def call(sid, line, data=b''):
    s = socket.socket(socket.AF_UNIX); s.connect('/run/rudolf/term/%s.sock' % sid); s.sendall(line.encode() + b'\n' + data)
    out = b''
    s.settimeout(8)
    try:
        while True:
            b = s.recv(65536)
            if not b: break
            out += b
    except socket.timeout: pass
    s.close(); return out
sid, op = sys.argv[1], sys.argv[2]
if op == 'type': t = sys.argv[3].encode() + b'\n'; print(call(sid, 'W %d' % len(t), t).decode().strip())
elif op == 'close': print(call(sid, 'K').decode().strip())
elif op == 'read': print(call(sid, 'R 0 0').decode(errors='replace'))
P
unshare -m --propagation private sh -s "$W" <<'EOF'
W=$1; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run/rudolf 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run/rudolf || { echo "cannot make the folders"; exit 1; }
mkdir -p /persist/home/rudolf /home/rudolf && mount --bind /persist/home/rudolf /home/rudolf
# a stand-in Debian of this computer's programs (Debian's own root is 200000, as rudolf-debian unpacks it)
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/etc $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root
for b in sh bash sleep setsid nohup cat env; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; done; done
echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' > $D/etc/passwd; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
chown -R 200000:200000 $D; chown 1000:1000 $D/home/rudolf; chmod 1777 $D/tmp
R="$W/rudolf-debian"; T="python3 -I $W/term.py"
# a sleep of the sandbox with this distinctive length, still there?
up() { for p in /proc/[0-9]*; do grep -qa "sleep.$1" $p/cmdline 2>/dev/null && [ "$(cut -d' ' -f3 $p/stat 2>/dev/null)" != Z ] && return 0; done; return 1; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
A=$($R pty tA 2>&1) && B=$($R pty tB 2>&1) || { echo "FAIL the terminals did not start: $A $B"; exit 1; }
w8 '[ -S /run/rudolf/term/tA.sock ] && [ -S /run/rudolf/term/tB.sock ]' 50
$T tA type 'sleep 7101 & setsid sleep 7102 & nohup sleep 7103 >/dev/null 2>&1 &' >/dev/null
$T tB type 'setsid sleep 7201 &' >/dev/null
w8 'up 7101 && up 7102 && up 7103 && up 7201' 50
ok "1. the tab's programs run while it is open: in the background, outside its session (setsid), with nohup" "$(up 7101 && up 7102 && up 7103 && echo 1)" "$($T tA read | tail -5)"
# 6's stand-in: a program of the sandbox started without a tab (as the graphical apps are)
$R run -- sh -c 'setsid sleep 7301 >/dev/null 2>&1 &' >/dev/null 2>&1; w8 'up 7301' 30
$T tA close >/dev/null
w8 '! up 7101 && ! up 7102 && ! up 7103' 50
ok "2. the tab closed: all three ended" "$(! up 7101 && ! up 7102 && ! up 7103 && echo 1)" "$(up 7101 && echo 7101) $(up 7102 && echo 7102) $(up 7103 && echo 7103)"
ok "3. another tab's program is not touched" "$(up 7201 && echo 1)"
ok "6. a program of the sandbox without a tab's mark is not touched" "$(up 7301 && echo 1)"
# 4. the shell ends by itself
$T tB type 'exit' >/dev/null
w8 '! up 7201' 60
ok "4. the shell ended (exit): what it left running ended too" "$(! up 7201 && echo 1)"
# 5. a tab nobody asks for any more
C=$(RUDOLF_TERM_IDLE=5 $R pty tC 2>&1); w8 '[ -S /run/rudolf/term/tC.sock ]' 50
$T tC type 'setsid sleep 7401 &' >/dev/null; w8 'up 7401' 30
ok "5a. a third tab's program runs" "$(up 7401 && echo 1)"
w8 '! up 7401' 75
ok "5b. nobody asked for the tab for 5 s (its window went without closing it): its program ended" "$(! up 7401 && echo 1)"
pkill -f 'sleep 7301' 2>/dev/null; $R stop >/dev/null 2>&1
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOF
