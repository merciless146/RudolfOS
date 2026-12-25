#!/bin/sh
# 1.6.4 (the owner's 2026-12-13 photos: the Claude app's upload showed GTK's own dialog, not Rudolf OS's): with an account signed
# in, Debian's programs reach the account's session bus through rudolf-debian's go-between ("debian-bus"). Inside Debian's user
# namespace the account's user is 1000, and libdbus (Chromium's, Electron's, Qt's) signs in by that number, which the account's
# bus (its own user, 1001 here) refuses; GIO sends none and got through. A real dbus-daemon as the account's user, a stand-in
# Debian made of this computer's programs (dbus-send, dbus-monitor, gdbus and their libraries):
#   1. the fault itself: libdbus in a user namespace where the account's user is 1000 is refused by the bus; GIO is not
#   2. through the go-between: libdbus inside Debian gets the bus (its id, the bus's own), GIO too
#   3. the go-between is the account's user's (never root), its socket the account's alone (0600), and it notes the Debian
#      program behind each connection (its own process id, in Debian's process namespace), the note gone with the connection
#   4. Debian stopped: the go-between, its socket and its notes gone
#   sh debbus164_t.sh   (root; private mount namespace; needs dbus-daemon, dbus-send, dbus-monitor, gdbus, unshare)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: run as root"; exit 0; }
for c in dbus-daemon dbus-send dbus-monitor gdbus unshare setpriv; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
W=$(mktemp -d); chmod 755 "$W"; trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o "$W/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto -ldl 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
gcc -O2 -w -I"$SYS" -o "$W/rudolf-portal" "$SYS/rudolf-portal.c" $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto 2>"$W/cc.txt" || { cat "$W/cc.txt"; exit 1; }
unshare -m --propagation private sh -s "$W" <<'EOF'
W=$1; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p /persist /home /run 2>/dev/null
mount -t tmpfs t /persist && mount -t tmpfs t /home && mount -t tmpfs t /run && mkdir -p /run/rudolf || { echo "cannot make the folders"; exit 1; }
mkdir -p /persist/home/rudolf /home/rudolf && mount --bind /persist/home/rudolf /home/rudolf; chown -R 1000:1000 /persist/home/rudolf
# a stand-in Debian with the D-Bus tools and their libraries (Debian's own root is 200000)
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/etc/skel $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root $D/usr/share/dbus-1
mkdir -p $D/lib/x86_64-linux-gnu
for b in sh cat id sleep env ls dbus-send dbus-monitor gdbus; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; cp -L $l $D/lib/x86_64-linux-gnu/ 2>/dev/null; done; done
echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' > $D/etc/passwd; echo 'rudolf:x:1000:' > $D/etc/group; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
chown -R 200000:200000 $D; chown 1000:1000 $D/home/rudolf
# the account's user (au_install's), so its bus knows who it is
cp /etc/passwd $W/passwd; cp /etc/group $W/group; echo 'acct1001:x:1001:1001::/home/acct1001:/bin/sh' >> $W/passwd; echo 'acct1001:x:1001:' >> $W/group
mount --bind $W/passwd /etc/passwd; mount --bind $W/group /etc/group
# an account signed in, its own session bus (a real dbus-daemon, as its user)
A=/persist/accounts/uAnnA1b2; mkdir -p $A; chown 1001:1001 $A; chmod 700 $A; mkdir -p /home/acct1001 && mount --bind $A /home/acct1001
mkdir -p /run/user/1001 /run/rudolf/pulse; chown 1001:1001 /run/user/1001; chmod 700 /run/user/1001
setpriv --reuid=1001 --regid=1001 --clear-groups dbus-daemon --session --fork --nopidfile --print-pid --address=unix:path=/run/user/1001/bus > $W/dpid 2>$W/derr
for i in 1 2 3 4 5 6 7 8 9 10; do [ -S /run/user/1001/bus ] && break; timeout 0.2 tail -f /dev/null; done
printf 'DISPLAY=:0\nHOME=/home/acct1001\nUSER=acct1001\nLOGNAME=acct1001\nXDG_RUNTIME_DIR=/run/user/1001\n' > /run/rudolf/acct-session.env; echo uAnnA1b2 > /run/rudolf/home-session
BUSID=$(setpriv --reuid=1001 --regid=1001 --clear-groups env DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1001/bus dbus-send --session --print-reply=literal --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.GetId 2>&1 | tr -d ' ')
# ---- 1. the fault: a user namespace where the account's user is 1000, the bus itself
o=$(setpriv --reuid=1001 --regid=1001 --clear-groups unshare -U --map-user=1000 --map-group=1000 env DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1001/bus timeout 10 dbus-send --session --print-reply=literal --reply-timeout=3000 --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.GetId 2>&1)
o2=$(setpriv --reuid=1001 --regid=1001 --clear-groups unshare -U --map-user=1000 --map-group=1000 env DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1001/bus timeout 10 gdbus call --session --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus --method org.freedesktop.DBus.GetId 2>&1)
ok "1. the fault: libdbus (dbus-send) where the account's user is 1000 is refused by the account's bus; GIO (gdbus) gets through" "$([ -n "$BUSID" ] && ! echo "$o" | grep -q "$BUSID" && echo "$o2" | grep -q "$BUSID" && echo 1)" "id=$BUSID / libdbus: $o / gio: $o2"
# ---- 2. through the go-between, from inside Debian
R="$W/rudolf-debian"
o=$($R run -- dbus-send --session --print-reply=literal --reply-timeout=5000 --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.GetId 2>&1 | tr -d ' ')
ok "2. inside Debian, libdbus (dbus-send) reaches the account's bus through the go-between: the bus's own id" "$([ -n "$BUSID" ] && [ "$o" = "$BUSID" ] && echo 1)" "id=$BUSID got: $o"
o=$($R run -- gdbus call --session --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus --method org.freedesktop.DBus.GetId 2>&1)
ok "...GIO (gdbus) as well" "$(echo "$o" | grep -q "$BUSID" && echo 1)" "$o"
o=$($R run -- dbus-send --session --print-reply=literal --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.GetConnectionUnixUser string:org.freedesktop.DBus 2>&1)
ok "...and a call with a reply of its own (the bus's user, 1001: the bus sees the account, never root)" "$(echo "$o" | grep -q 'uint32 1001' && echo 1)" "$o"
# ---- 3. the go-between itself, and its notes
G=$(cat /run/rudolf/debian/bus.pid 2>/dev/null)
ok "3. the go-between: the account's user's (1001, all its ids), named debian-bus; its socket the account's alone (0600)" "$([ -n "$G" ] && [ "$(cat /proc/$G/comm)" = debian-bus ] && [ "$(awk '/^Uid/{print $2$3$4$5}' /proc/$G/status)" = 1001100110011001 ] && [ "$(stat -c %a /run/rudolf/debian/bus.sock)" = 600 ] && [ "$(stat -c %u /run/rudolf/debian/bus.sock)" = 1001 ] && echo 1)" "pid=$G $(cat /proc/$G/status 2>/dev/null | grep -E '^(Name|Uid)') $(ls -ln /run/rudolf/debian)"
$R run --bg -- dbus-monitor --session; timeout 1.5 tail -f /dev/null
N=$(ls /run/rudolf/debian/bus 2>/dev/null | head -1); Q=$(cat /run/rudolf/debian/bus/$N 2>/dev/null)
ok "...it notes the Debian program behind a connection: its process (dbus-monitor, in Debian's own process namespace), by the name the bus gave it" "$(echo "$N" | grep -q '^:1\.' && [ "$(cat /proc/$Q/comm 2>/dev/null)" = dbus-monitor ] && [ "$(readlink /proc/$Q/ns/pid)" != "$(readlink /proc/self/ns/pid)" ] && echo 1)" "name=$N pid=$Q $(cat /proc/$Q/comm 2>/dev/null)"
pkill -x dbus-monitor; timeout 1 tail -f /dev/null
ok "...the note gone with the connection" "$([ ! -e "/run/rudolf/debian/bus/$N" ] && echo 1)" "$(ls /run/rudolf/debian/bus)"
# ---- 3b. rudolf-portal knows the Debian program behind the go-between: a game in Debian registers its own process (as it sees it,
# in Debian's process namespace) with game mode, which the portal turns into the system's process by the caller's: through the
# go-between that is the program's, not the go-between's, so the registration holds (0), as it did when GIO's reached the bus
mkdir -p $W/gm; chown 1001:1001 $W/gm; mkdir -p /run/rudolf/portal/req /run/rudolf/portal/resp; chmod 1733 /run/rudolf/portal/req /run/rudolf/portal/resp
setpriv --reuid=1001 --regid=1001 --clear-groups env DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1001/bus RUDOLF_GAMEREQ_DIR=$W/gm $W/rudolf-portal > $W/rp.log 2>&1 & RPP=$!
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do grep -q ready $W/rp.log 2>/dev/null && break; timeout 0.2 tail -f /dev/null; done
o=$($R run -- sh -c 'exec dbus-send --session --print-reply=literal --dest=org.freedesktop.portal.Desktop /org/freedesktop/portal/desktop org.freedesktop.portal.GameMode.RegisterGame int32:$$' 2>&1)
ok "3b. the portal knows the Debian program behind the go-between: a game in Debian registers itself with game mode (0, not -1)" "$(echo "$o" | grep -q 'int32 0' && echo 1)" "$o $(tail -3 $W/rp.log)"
kill $RPP 2>/dev/null
# ---- 4. Debian stopped
$R stop
# (asked again whether it is gone: it may be reaped between the two looks, as on GitHub on 2026-12-25)
ok "4. Debian stopped: the go-between (ended: here a zombie of this test's own shell until it is reaped), its socket and its notes gone" "$([ -n "$G" ] && { [ ! -e /proc/$G ] || grep -qs '^State:.*Z' /proc/$G/status || [ ! -e /proc/$G ]; } && [ ! -e /run/rudolf/debian/bus.sock ] && [ -z "$(ls /run/rudolf/debian/bus 2>/dev/null)" ] && echo 1)" "$(ls -l /run/rudolf/debian 2>&1)"
# ---- the desktop's own Debian (nobody signed in): no go-between, the bus as before
rm -f /run/rudolf/acct-session.env /run/rudolf/home-session; $R run -- id -u >/dev/null 2>&1
ok "5. nobody signed in: Debian is the desktop's user's, with no go-between" "$([ ! -e /run/rudolf/debian/bus.sock ] && [ "$(cat /run/rudolf/debian/init.uid)" = 1000 ] && echo 1)" "$(ls /run/rudolf/debian)"
$R stop; kill $(cat $W/dpid) 2>/dev/null
echo "$P/$((P+F)) passed"; [ $F = 0 ]
EOF
