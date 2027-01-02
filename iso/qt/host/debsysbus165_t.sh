#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 2): the system D-Bus in Debian, to read (rudolf-sysbus.c, placed by rudolf-debian). First its readers
# under AddressSanitizer and UBSan, whole and broken, and what its two processes can still do once confined. Then a stand-in Debian made of this
# computer's programs, in a network of its own, an account signed in, and a stand-in for Rudolf OS's own system bus with BlueZ on it, which
# writes down every call it gets: what a program of Debian's reads, what it is refused, what reaches BlueZ (one question, nothing else), what is
# never told, a program that misbehaves, who has the bus and who has not, and that nothing of it stays when Debian ends.
# With nmcli, udisksctl and bluetoothctl here, those as well.
#   sudo sh debsysbus165_t.sh [HOW-MANY]   (root; gcc, libglib2.0-dev, libssl-dev, dbus-daemon, dbus-send, gdbus, python3, unshare, setpriv, ip)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys; FX=$HERE/fixtures
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc dbus-daemon dbus-send gdbus python3 unshare setpriv ip pkg-config; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
T=$(mktemp -d /tmp/debsysbus165.XXXXXX); chmod 755 "$T"; trap 'rm -rf "$T"' EXIT; . "$ISO/systools/hardflags.sh"
b() { gcc "$@" 2>"$T/cc.txt" || { cat "$T/cc.txt"; echo "FAIL build $*"; exit 1; }; }
b -g -O1 -w -fsanitize=address,undefined -fno-sanitize-recover=all -o "$T/fz" "$FX/sysbus.c"; b -O1 -w -o "$T/walls" "$FX/sysbus.c"
b -O2 -w $HARD "-DSF_BLOCK=\"$T/block\"" "-DSF_BT=\"$T/bt\"" "-DSF_BUS=\"$T/realbus\"" -DSF_BTRETRY=1500 -o "$T/rudolf-sysbus" "$SYS/rudolf-sysbus.c"
b -O2 -w "-DSYSBUS_BIN=\"$T/rudolf-sysbus\"" '-DSVC_BIN="/nonexistent"' -o "$T/rudolf-debian" "$SYS/rudolf-debian.c" -lcrypto -ldl
for f in bluezstub netmon; do b -O1 -w -o "$T/$f" "$FX/$f.c" $(pkg-config --cflags --libs gio-2.0); done
cat > "$T/cl.py" <<'P'
import socket, struct, sys, os, array, time, ctypes
# (the socket is in Debian, which only root can look into from here: held open as root, then connected to as the account's user)
os.setgroups([]); HELD = os.open(sys.argv[1], os.O_PATH); os.setresgid(1001, 1001, 1001); os.setresuid(1001, 1001, 1001); ctypes.CDLL(None).prctl(4, 1, 0, 0, 0); sys.argv[1] = '/proc/self/fd/%d' % HELD
def pad(b, a): return b + b'\0' * (-len(b) % a)
def st(s): s = s.encode(); return struct.pack('<I', len(s)) + s + b'\0'
def msg(dest, path, iface, member, sig='', body=b'', serial=1, typ=1, body_len=None, flags=0):
    f = b''
    for c, s, v in ((1, 'o', path), (2, 's', iface), (3, 's', member), (6, 's', dest), (8, 'g', sig)):
        if v: f = pad(f, 8) + bytes([c, 1]) + s.encode() + b'\0' + (bytes([len(v)]) + v.encode() + b'\0' if s == 'g' else st(v))
    return pad(b'l' + bytes([typ, flags, 1]) + struct.pack('<III', len(body) if body_len is None else body_len, serial, len(f)) + f, 8) + body
def con(p, hello=True):
    s = socket.socket(socket.AF_UNIX); s.settimeout(6); s.connect(p); s.sendall(b'\0AUTH EXTERNAL 31303030\r\nNEGOTIATE_UNIX_FD\r\nBEGIN\r\n')
    b = b''
    while b.count(b'\r\n') < 2:
        g = s.recv(4096)
        if not g: raise EOFError
        b += g
    if hello: s.sendall(msg(B, '/', B, 'Hello')); s.recv(65536)
    return s
B = 'org.freedesktop.DBus'; NM = 'org.freedesktop.NetworkManager'
def gone(s):
    s.settimeout(4)
    try:
        while s.recv(65536): pass
        return 1
    except ConnectionResetError: return 1
    except socket.timeout: return 0
def asks(s, n=7):
    s.sendall(msg(B, '/', B, 'GetId', serial=n)); r = b''
    while b'52756f6c' not in r:
        g = s.recv(65536)
        if not g: return 0
        r += g
    return 1
P
unshare -mn --propagation private sh -s "$T" "${1:-200000}" <<'EOF'
T=$1; HM=$2; N=0; F=0; R="$T/rudolf-debian"; D=/persist/debian; PIDS=
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(printf '%s' "${3:-}" | head -c 1200)"; F=$((F+1)); fi; }
nap() { timeout "$1" tail -f /dev/null; }
has() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
trap '"$R" stop >/dev/null 2>&1; kill -9 $PIDS 2>/dev/null' EXIT
# ---- the readers, and the walls
o=$("$T/fz" bluez 1 "$HM" 2>&1); r=$?; ok "1. BlueZ's list, $HM times broken: $(echo "$o" | tail -1), nothing read out of bounds" "$([ $r = 0 ] && echo 1)" "$o"
ok "2. ...the whole one: the adapter, and the paired device with its battery; not the neighbour, not how near, nor its maker's bytes; a broken name made whole" "$(has "$o" 'dev_1' && has "$o" 'Percentage' && ! has "$o" NEIGHBOUR && ! has "$o" dev_2 && ! has "$o" RSSI && ! has "$o" secret && ! has "$o" Manufacturer && ! has "$o" MediaControl && has "$o" 'Mine?????? 日' && echo 1)" "$o"
o=$("$T/fz" msgs 1 "$HM" 2>&1); r=$?; ok "3. what programs send, $HM times, whole and broken: $(echo "$o" | tail -1)" "$([ $r = 0 ] && echo 1)" "$o"
o=$("$T/walls" walls); ok "4. the process that speaks with programs, confined: no file, no new socket, no program, no signal, no way back to root; it can only answer" "$([ "$o" = 'read-etc=0 read-shadow=0 write-etc=0 read-sys=0 write-sys=0 unix-socket=0 fork=0 exec=0 kill=0 ptrace=0 mount=0 root-again=0 setns=0 say=1 ' ] && echo 1)" "$o"
o=$("$T/walls" gwalls); ok "5. the one that gathers: /sys to read and a socket, and no more" "$([ "$o" = 'read-etc=0 read-shadow=0 write-etc=0 read-sys=1 write-sys=0 unix-socket=1 fork=0 exec=0 kill=0 ptrace=0 mount=0 root-again=0 setns=0 say=1 ' ] && echo 1)" "$o"
# ---- a computer: its network, drives, Bluetooth and its own system bus
mount -t sysfs s /sys; ip link set lo up; ip link add net0 type veth peer name net0p; ip addr add 10.9.9.1/24 dev net0; ip link set net0 up; ip link set net0p up; ip route add default via 10.9.9.2
mkdir -p "$T/bt/hci0" "$T/block/nvme0n1/device" "$T/block/nvme0n1/nvme0n1p1" "$T/block/loop0" "$T/block/.real/usb1/sda/device" "$T/block/.real/usb1/sda/sda1"; ln -s "$T/block/.real/usb1/sda" "$T/block/sda"
w() { printf '%s\n' "$2" > "$T/block/$1"; }; w nvme0n1/size 1000000; w nvme0n1/dev 259:0; w nvme0n1/removable 0; w nvme0n1/ro 0; w nvme0n1/device/model 'FAST DISK   '; w nvme0n1/device/serial SECRET123; w nvme0n1/nvme0n1p1/partition 1; w nvme0n1/nvme0n1p1/size 5000; w nvme0n1/nvme0n1p1/start 2048; w nvme0n1/nvme0n1p1/dev 259:1
w sda/size 2000; w sda/dev 8:0; w sda/removable 1; w sda/ro 0; w sda/device/vendor 'ACME'; w sda/device/model 'Stick'; w sda/sda1/partition 1; w sda/sda1/size 1000; w sda/sda1/start 63; w sda/sda1/dev 8:1; w loop0/size 9
printf '<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd"><busconfig><type>system</type><listen>unix:path=%s/realbus</listen><auth>EXTERNAL</auth><policy context="default"><allow own="*"/><allow send_destination="*"/><allow eavesdrop="true"/><allow user="*"/></policy></busconfig>' "$T" > "$T/bus.conf"
DB=$(dbus-daemon --config-file="$T/bus.conf" --fork --nopidfile --print-pid); PIDS="$PIDS $DB"; RB="unix:path=$T/realbus"
facts() { printf "{'/org/bluez/hci0': {'org.bluez.Adapter1': {'Address': <'00:11:22:33:44:55'>, 'Name': <'box'>, 'Powered': <%s>}}, '/org/bluez/hci0/dev_AA': {'org.bluez.Device1': {'Address': <'AA:AA:AA:AA:AA:AA'>, 'Name': <'My headphones'>, 'Alias': <'My headphones'>, 'Adapter': <objectpath '/org/bluez/hci0'>, 'Paired': <true>, 'Connected': <%s>, 'RSSI': <int16 -40>}, 'org.bluez.Battery1': {'Percentage': <byte 0x50>}}, '/org/bluez/hci0/dev_BB': {'org.bluez.Device1': {'Address': <'BB:BB:BB:BB:BB:BB'>, 'Name': <'Neighbour TV'>, 'Adapter': <objectpath '/org/bluez/hci0'>, 'Paired': <false>}}%s}" "$1" "$2" "${3:-}" > "$T/facts.tmp"; mv "$T/facts.tmp" "$T/facts"; }
facts true false; : > "$T/asked"; DBUS_SYSTEM_BUS_ADDRESS=$RB "$T/bluezstub" "$T/facts" "$T/asked" > "$T/stub.log" 2>&1 & BZ=$!; PIDS="$PIDS $BZ"
for i in $(seq 50); do grep -q ready "$T/stub.log" && break; nap 0.1; done
# ---- a stand-in Debian of this computer's programs (Debian's root is 200000), and an account signed in
cp /etc/passwd "$T/passwd"; cp /etc/group "$T/group"; for u in 1001 1002; do grep -q "^[^:]*:x:$u:" "$T/passwd" || { echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> "$T/passwd"; echo "acct$u:x:$u:" >> "$T/group"; }; done; mount --bind "$T/passwd" /etc/passwd; mount --bind "$T/group" /etc/group
mkdir -p /persist; for m in /persist /home /run; do mount -t tmpfs -o mode=0755 t $m; done; mkdir -p /run/rudolf/pulse /persist/home/rudolf
mkdir -p $D/bin $D/usr/bin $D/usr/local/bin $D/usr/share/dbus-1 $D/etc/skel $D/proc $D/sys $D/dev $D/tmp $D/run $D/var $D/home/rudolf $D/root $D/lib/x86_64-linux-gnu; ln -s /run $D/var/run
for x in sh cat id sleep env ls mkdir rm timeout dbus-send dbus-daemon gdbus nmcli udisksctl bluetoothctl; do command -v $x >/dev/null || continue; p=$(readlink -f "$(command -v $x)"); cp -L "$p" $D/bin/$x; for l in $(ldd "$p" 2>/dev/null | grep -o '/[^ ]*'); do mkdir -p $D$(dirname $l); cp -L $l $D$l; cp -L $l $D/lib/x86_64-linux-gnu/ 2>/dev/null; done; done; cp -L $D/bin/env $D/usr/bin/env
cp "$T/netmon" $D/bin/; for l in $(ldd "$T/netmon" | grep -o '/[^ ]*'); do cp -L $l $D/lib/x86_64-linux-gnu/ 2>/dev/null; done
printf 'root:x:0:0::/root:/bin/sh\nmessagebus:x:100:100::/:/bin/sh\nrudolf:x:1000:1000::/home/rudolf:/bin/sh\n' > $D/etc/passwd; printf 'root:x:0:\nmessagebus:x:100:\nrudolf:x:1000:\n' > $D/etc/group; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready; chown -hR 200000:200000 $D; chown 1000:1000 $D/home/rudolf
signin() { mkdir -p /persist/accounts/$2 /home/acct$1 /run/user/$1; chown $1:$1 /persist/accounts/$2 /run/user/$1; chmod 700 /persist/accounts/$2 /run/user/$1; mount --bind /persist/accounts/$2 /home/acct$1; printf 'DISPLAY=:0\nHOME=/home/acct%s\nUSER=acct%s\nLOGNAME=acct%s\nXDG_RUNTIME_DIR=/run/user/%s\n' $1 $1 $1 $1 > /run/rudolf/acct-session.env; echo $2 > /run/rudolf/home-session; }
signin 1001 uAnnA1b2
u() { "$R" run -- "$@" 2>&1; }; r() { "$R" run --root -- "$@" 2>&1; }
c() { dest=$1; path=$2; m=$3; shift 3; u dbus-send --system --print-reply --reply-timeout=6000 --dest=$dest $path $m "$@"; }
BUS=org.freedesktop.DBus; P=$BUS.Properties; NM=org.freedesktop.NetworkManager; UD=org.freedesktop.UDisks2; LG=org.freedesktop.login1; OM=$BUS.ObjectManager.GetManagedObjects
o=$(c $BUS / $BUS.ListNames); K=$(cat /run/rudolf/debian/init.pid 2>/dev/null); S=/proc/$K/root/run/dbus/system_bus_socket; SP=$(cat /run/rudolf/debian/sysbus.pid 2>/dev/null); GP=$(pgrep -P "${SP:-0}")
ok "6. a program in Debian finds the system bus where every Linux has it, with its four services on it" "$(has "$o" '"org.bluez"' && has "$o" "\"$NM\"" && has "$o" "\"$UD\"" && has "$o" "\"$LG\"" && [ "$(echo "$o" | grep -c '"org\.')" = 5 ] && echo 1)" "$o $("$R" run -- ls -l /run/dbus 2>&1)"
ok "7. ...its socket is a file of Debian's own, Debian's root's, in Debian only" "$([ "$(stat -c '%u %a' "$S")" = '200000 666' ] && [ "$(stat -c %u "/proc/$K/root/run/dbus")" = 200000 ] && [ ! -e /run/dbus ] && echo 1)" "$(stat -c '%u %a' "$S")"
q() { sed -n "s/^$2:[ \t]*//p" /proc/$1/status | tr '\t' ' '; }
ok "8. ...and its two processes run outside Debian: one as its own user (964), both with no capability, no new ones, and a list of calls" "$([ "$(q $SP Uid)" = '964 964 964 964' ] && [ "$(q $SP Groups)" = '' ] && [ "$(q $GP Name)" = sysbus-facts ] && for p in $SP $GP; do [ "$(q $p CapPrm)$(q $p CapEff)$(q $p CapBnd)" = 000000000000000000000000000000000000000000000000 ] && [ "$(q $p NoNewPrivs)$(q $p Seccomp)" = 12 ] || echo no; done | grep -q no || echo 1)" "$(cat /proc/$SP/status /proc/$GP/status | grep -E 'Name|Uid|Cap|NoNew|Secc')"
# ---- Bluetooth
o=$(c org.bluez / $OM); ok "9. Bluetooth: the adapter, the paired headphones and their battery; not the neighbour's television, nor how near anything is" "$(has "$o" '00:11:22:33:44:55' && has "$o" 'My headphones' && has "$o" 'byte 80' && ! has "$o" Neighbour && ! has "$o" 'dev_BB' && ! has "$o" RSSI && echo 1)" "$o"
o=$(u gdbus call --system --dest org.bluez --object-path /org/bluez/hci0/dev_AA --method $P.GetAll org.bluez.Device1); ok "...one device asked for by GLib's own tool" "$(has "$o" "'Name': <'My headphones'>" && echo 1)" "$o"
bad=; no() { o=$("$@"); has "$o" AccessDenied && has "$o" 'Refused by Rudolf OS: a Linux program can read this here, not change it' || bad="$bad [$*: $o]"; }
for who in u r; do for a in "/org/bluez/hci0/dev_AA org.bluez.Device1.Connect" "/org/bluez/hci0/dev_AA org.bluez.Device1.Pair" "/org/bluez/hci0/dev_AA org.bluez.Device1.Disconnect" "/org/bluez/hci0 org.bluez.Adapter1.StartDiscovery" "/org/bluez/hci0 org.bluez.Adapter1.RemoveDevice objpath:/org/bluez/hci0/dev_AA" "/org/bluez/hci0 $P.Set string:org.bluez.Adapter1 string:Powered variant:boolean:false"; do set -- $a; no $who dbus-send --system --print-reply --dest=org.bluez "$@"; done; done
ok "10. pairing, connecting, removing, searching, switching off: each refused, the account's programs and Debian's root alike, in one plain line" "$([ -z "$bad" ] && echo 1)" "$bad"
o=$(sort -u "$T/asked"); ok "11. ...and nothing of it reached BlueZ: it was only ever asked for its list" "$([ "$o" = "$BUS.ObjectManager.GetManagedObjects /" ] && echo 1)" "$o"
# ---- the network
o=$(c $NM /org/freedesktop/NetworkManager $P.GetAll string:$NM); ok "12. the network: connected, and by which adapter" "$(echo "$o" | tr -d '\n ' | grep -q '"Connectivity"variantuint324' && has "$o" '802-3-ethernet' && echo 1)" "$o"
bad=; for a in "$NM.Enable boolean:false" "$NM.DeactivateConnection objpath:/org/freedesktop/NetworkManager/ActiveConnection/2" "$NM.Sleep boolean:true" "$NM.AddAndActivateConnection" "$P.Set string:$NM string:WirelessEnabled variant:boolean:false"; do no c $NM /org/freedesktop/NetworkManager $a; done; no c $NM /org/freedesktop/NetworkManager/Settings $NM.Settings.AddConnection
ok "13. ...disconnecting, joining and switching it are refused" "$([ -z "$bad" ] && ip route | grep -q default && echo 1)" "$bad"
b4=$(u env DBUS_SYSTEM_BUS_ADDRESS=unix:path=/nonexistent netmon 1); o=$(u netmon 1); ok "14. GLib tells a program the same of the network as it did without the bus (online, whole)" "$([ "$(echo "$b4" | head -1)" = GNetworkMonitorNetlink ] && [ "$(echo "$o" | head -1)" = GNetworkMonitorNM ] && [ "$(echo "$b4" | sed -n 2p)" = "$(echo "$o" | sed -n 2p)" ] && has "$o" 'available=1 connectivity=4 metered=0' && echo 1)" "$b4 / $o"
(u netmon 9 > "$T/nm.out") & W=$!; nap 2; ip route del default; nap 2.5; ip route add default via 10.9.9.2; wait $W; o=$(cat "$T/nm.out"); ok "15. ...and when the network goes and comes back, a program that waits is told both" "$([ "$(sed -n '2,$p' "$T/nm.out" | cut -d' ' -f1,2 | uniq | tr '\n' ,)" = 'available=1 connectivity=4,available=0 connectivity=1,available=1 connectivity=4,' ] && echo 1)" "$o"
# ---- drives
o=$(c $UD /org/freedesktop/UDisks2 $OM); ok "16. drives: both, with their partitions, sizes and what is on USB; no serial number, no loop device" "$(has "$o" 'FAST DISK"' && has "$o" '"ACME"' && has "$o" 'block_devices/nvme0n1p1' && has "$o" 'uint64 512000000' && has "$o" '"usb"' && ! has "$o" SECRET123 && ! has "$o" loop0 && echo 1)" "$o"
bad=; for a in "sda1 $UD.Filesystem.Mount" "sda $UD.Block.Format" "nvme0n1 $UD.Block.OpenDevice"; do set -- $a; no c $UD /org/freedesktop/UDisks2/block_devices/$1 $2; done; no c $UD /org/freedesktop/UDisks2/drives/sda $UD.Drive.Eject; ok "17. ...mounting, formatting, opening and ejecting are refused" "$([ -z "$bad" ] && echo 1)" "$bad"
# ---- the session
o=$(c $LG /org/freedesktop/login1 $LG.Manager.ListSessions; c $LG /org/freedesktop/login1/session/self $P.Get string:$LG.Session string:Name; c $LG /org/freedesktop/login1 $LG.Manager.CanReboot); ok "18. the session: one, the person's as Debian knows them (the account's own name is not told); may it restart the computer: no" "$(has "$o" 'session/_31' && has "$o" 'uint32 1000' && has "$o" '"rudolf"' && has "$o" '"no"' && ! has "$o" acct1001 && echo 1)" "$o"
bad=; for a in PowerOff Reboot Suspend LockSessions; do no c $LG /org/freedesktop/login1 $LG.Manager.$a boolean:false; done; no c $LG /org/freedesktop/login1 $LG.Manager.Inhibit string:sleep string:x string:y string:block; ok "19. ...restarting, sleeping, locking and holding it awake are refused" "$([ -z "$bad" ] && echo 1)" "$bad"
# ---- everything else
bad=; for d in org.freedesktop.ModemManager1 org.bluealsa org.freedesktop.PolicyKit1 org.freedesktop.systemd1 org.freedesktop.UPower; do o=$(c $d / $BUS.Peer.Ping); has "$o" ServiceUnknown || bad="$bad [$d: $o]"; done; o=$(r dbus-send --system --print-reply --dest=$BUS / $BUS.RequestName string:org.bluez uint32:4); has "$o" AccessDenied || bad="$bad [name: $o]"; o=$(c $BUS / $BUS.Monitoring.BecomeMonitor array:string: uint32:0); has "$o" AccessDenied || bad="$bad [watch: $o]"
ok "20. any other service is not there, and no program, Debian's root neither, can take a name on the bus or watch the others" "$([ -z "$bad" ] && echo 1)" "$bad"
o=$(r dbus-send --print-reply --system --type=method_call --dest=$BUS / $BUS.ReloadConfig; c $NM /org/freedesktop/NetworkManager $NM.state); ok "20b. what a package's installation asks the bus (read your settings again) is no error, and changes nothing" "$(has "$o" 'method return' && has "$o" 'uint32 70' && ! has "$o" Error && echo 1)" "$o"
# ---- what changes is told
(u timeout 9 gdbus monitor --system --dest org.bluez > "$T/mon" 2>&1) & W=$!; nap 2; facts false true ", '/org/bluez/hci0/dev_CC': {'org.bluez.Device1': {'Name': <'New mouse'>, 'Paired': <true>}}"; kill -USR1 $BZ; nap 2; facts false true; kill -USR1 $BZ; nap 2.5; facts true false; wait $W; o=$(cat "$T/mon")
ok "21. a program that waits is told what changed: switched off, connected, a device paired and one removed" "$(has "$o" "'Powered': <false>" && has "$o" "'Connected': <true>" && has "$o" InterfacesAdded && has "$o" 'New mouse' && has "$o" InterfacesRemoved && ! has "$o" Neighbour && echo 1)" "$o"
# ---- at rest
nap 1; sw() { cat /proc/$SP/status /proc/$GP/status | sed -n 's/^voluntary_ctxt_switches:[ \t]*//p' | tr '\n' ' '; }; a=$(sw); ip link set net0p mtu 1400; ip route del default; ip route add default via 10.9.9.2; kill -USR1 $BZ; nap 3; o=$(sw); ok "22. with no program connected neither process wakes, whatever changes (and together they keep $(awk '/^Pss_Anon/{s+=$2} END{print s}' /proc/$SP/smaps_rollup /proc/$GP/smaps_rollup) kB of their own)" "$([ "$a" = "$o" ] && echo 1)" "$a / $o"
# ---- a program that misbehaves
A="env PYTHONPATH=$T python3"; fds() { ls /proc/$SP/fd | wc -l; }
o=$($A - "$S" <<'P'
import sys; from cl import *; p = sys.argv[1]; r = []
s = con(p); s.sendall(msg(B, '/', B, 'GetId', 's', b'', body_len=120 << 20)); r.append(gone(s))                     # says it is 120 MB
s = con(p); s.sendall(b'\xff' * 64); r.append(gone(s))                                                             # no D-Bus
s = socket.socket(socket.AF_UNIX); s.connect(p); s.sendall(b'\0BEGIN\r\n'); r.append(gone(s))                     # never signed in
s = socket.socket(socket.AF_UNIX); s.connect(p); s.sendall(b'\0' + b'A' * 9000); r.append(gone(s))                # a sign-in with no end
s = con(p, False); s.sendall(msg(NM, '/org/freedesktop/NetworkManager', NM, 'GetDevices')); r.append(b'AccessDenied' in s.recv(65536))   # before Hello
s = con(p); f = os.open('/dev/null', os.O_RDONLY); s.sendmsg([msg(B, '/', B, 'GetId', serial=5)], [(socket.SOL_SOCKET, socket.SCM_RIGHTS, array.array('i', [f] * 200))]); r.append(asks(s))   # files sent along
t = con(p); x = con(p); t.settimeout(3); x.sendall(msg(':1.100', '/', 'a.b', 'Hi', typ=4)); x.sendall(msg('org.bluez', '/', BUS if False else B, 'NameOwnerChanged', 'sss', pad(pad(st('a'), 4) + st('b'), 4) + st('c'), typ=4)); r.append(asks(t))   # signals to others
print(r)
P
); ok "23. a message that says it is 120 MB, none at all, a sign-in with no end, a question before its time, 200 files sent along, signals at others: each is let go or refused" "$([ "$(echo "$o" | tr -d ' ' | sed 's/True/1/g')" = '[1,1,1,1,1,1,1]' ] && echo 1)" "$o"
nap 0.5; n0=$(fds); $A - "$S" > "$T/flood" 2>&1 <<'P' &
import sys; from cl import *; p = sys.argv[1]; L = []
for i in range(300):
    try: s = socket.socket(socket.AF_UNIX); s.connect(p); s.settimeout(3); L.append(s)
    except OSError: break
import time; time.sleep(1); up = 0
for s in L:
    try: s.sendall(b'\0AUTH EXTERNAL 31303030\r\n'); up += s.recv(64)[:2] == b'OK'
    except OSError: pass
print(up, flush=True); time.sleep(5)
P
W=$!; nap 3; o=$(r dbus-send --system --print-reply --dest=$BUS / $BUS.GetId); ok "24. an account's program that connects 300 times gets $(cat "$T/flood") of 192 places, and Debian's root still gets in" "$([ "$(cat "$T/flood")" = 144 ] && has "$o" 52756f6c && echo 1)" "$(cat "$T/flood") $o"
kill $W 2>/dev/null; wait $W 2>/dev/null; nap 1; o=$($A - "$S" <<'P'
import sys; from cl import *; p = sys.argv[1]; s = con(p); q = msg('org.freedesktop.UDisks2', '/org/freedesktop/UDisks2', B + '.ObjectManager', 'GetManagedObjects', serial=9); n = 0; s.settimeout(3)
try:
    while n < 20000: s.sendall(q * 20); n += 20
except OSError as e: pass
t = con(p); print(n < 20000, asks(t))
P
); ok "25. one that asks and never reads is let go, and the next is answered" "$([ "$o" = 'True 1' ] && echo 1)" "$o"
nap 1; ok "26. ...and after all that the same process runs, with no file left open" "$([ "$(cat /run/rudolf/debian/sysbus.pid)" = "$SP" ] && [ -e /proc/$SP ] && [ "$(fds)" -le "$n0" ] && echo 1)" "$(fds) $n0"
# ---- BlueZ stuck, gone, and back
kill -STOP $BZ; a=$(date +%s%N); o=$(c $NM /org/freedesktop/NetworkManager $NM.state); z=$(( ($(date +%s%N) - a) / 1000000 )); kill -CONT $BZ; ok "27. BlueZ does not answer: the rest does after $z ms" "$(has "$o" 'uint32 70' && [ $z -lt 4000 ] && echo 1)" "$o"
(u timeout 9 dbus-send --system --print-reply --dest=$BUS / $BUS.GetId >/dev/null; u timeout 8 gdbus monitor --system --dest org.bluez > "$T/mon" 2>&1) & W=$!; nap 2.5; kill $BZ; nap 1.5; o2=$(c $BUS / $BUS.NameHasOwner string:org.bluez); DBUS_SYSTEM_BUS_ADDRESS=$RB "$T/bluezstub" "$T/facts" "$T/asked" > "$T/stub.log" 2>&1 & BZ=$!; PIDS="$PIDS $BZ"; wait $W; o=$(cat "$T/mon"); ok "28. BlueZ ends and starts again: its name goes and comes back, and who waits is told" "$(has "$o2" 'boolean false' && has "$o" 'does not have an owner' && echo "$o" | tail -3 | grep -q 'is owned by' && echo 1)" "$o2 / $o"
# ---- who has it, and who has not
cat > $D/bin/wine <<'S'
#!/bin/sh
{ dbus-send --system --print-reply --dest=org.freedesktop.DBus / org.freedesktop.DBus.GetId 2>&1; echo end; } > /home/rudolf/.wine/drive_c/out
S
chmod 755 $D/bin/wine; H=/persist/accounts/uAnnA1b2; mkdir -p $H/.wine/drive_c $H/.local/share/applications/wine; printf '[Desktop Entry]\nType=Application\nName=Game\nExec=env WINEPREFIX="/home/rudolf/.wine" wine C:\\\\game.exe\n' > $H/.local/share/applications/wine/game.desktop; chown -R 1001:1001 $H
game() { rm -f $H/.wine/drive_c/out; "$R" launch "$1" > "$T/launch" 2>&1; for i in $(seq 40); do grep -q end $H/.wine/drive_c/out 2>/dev/null && break; nap 0.1; done; cat $H/.wine/drive_c/out 2>&1; }
ID=$("$R" apps 2>/dev/null | grep -o '"id":"[^"]*","name":"Game"' | cut -d'"' -f4); o=$(game "$ID"); ok "29. a Windows program started from the desktop has no system bus, as before" "$(has "$o" end && has "$o" 'Failed to open connection' && ! has "$o" 52756f6c && echo 1)" "id=$ID $o $(cat "$T/launch" /run/rudolf/debian/*.log 2>/dev/null)"
o=$("$R" run --nonet --only /home/rudolf/.wine -- dbus-send --system --print-reply --dest=$BUS / $BUS.GetId 2>&1); ok "30. a program that Blitzen runs has none either" "$(! has "$o" 52756f6c && [ -n "$o" ] && echo 1)" "$o"
# Debian's own dbus-daemon, started by its root, as could be done before
r mkdir -p /etc/dbus-1 >/dev/null; r sh -c 'echo "<busconfig><type>system</type><listen>unix:path=/run/dbus/system_bus_socket</listen><auth>EXTERNAL</auth><policy context=\"default\"><allow user=\"*\"/><allow own=\"*\"/><allow send_destination=\"*\"/><allow eavesdrop=\"true\"/></policy></busconfig>" > /etc/dbus-1/own.conf; exec dbus-daemon --config-file=/etc/dbus-1/own.conf --fork --nopidfile' > "$T/own" 2>&1; o=$(c $BUS / $BUS.GetId; u dbus-send --system --print-reply --dest=$BUS / $BUS.RequestName string:org.example.Mine uint32:0); w2=$(game "$ID")
ok "31. Debian's root can still start a dbus-daemon of its own in its place: programs get that one, and a Windows program too, as before" "$(has "$o" 'string "' && ! has "$o" 52756f6c && has "$o" 'uint32 1' && has "$w2" 'string "' && echo 1)" "$(cat "$T/own") $o / $w2"
# ---- the tools people use, when they are here
"$R" stop; u id >/dev/null; SP=$(cat /run/rudolf/debian/sysbus.pid); GP=$(pgrep -P "$SP"); X="u env LC_ALL=C timeout 10"
if command -v nmcli >/dev/null; then o=$($X nmcli -t -f STATE,CONNECTIVITY general 2>/dev/null; $X nmcli -t -f DEVICE,TYPE,STATE device 2>/dev/null; $X nmcli networking off 2>&1); ok "32. nmcli: connected, full, the adapter; and \"networking off\" is refused" "$(has "$o" 'connected:full' && has "$o" 'net0:ethernet:connected' && has "$o" 'access denied' && echo 1)" "$o"; else echo "NOT TRIED 32. nmcli is not here"; fi
if command -v udisksctl >/dev/null; then o=$($X udisksctl status 2>&1; $X udisksctl info -b /dev/sda1 2>&1); ok "33. udisksctl: both drives, and a partition" "$(has "$o" 'FAST DISK' && has "$o" 'ACME Stick' && has "$o" 'Partition:' && echo 1)" "$o"; else echo "NOT TRIED 33. udisksctl is not here"; fi
if command -v bluetoothctl >/dev/null; then o=$($X bluetoothctl devices 2>&1; $X bluetoothctl show 2>&1; $X bluetoothctl connect AA:AA:AA:AA:AA:AA 2>&1); ok "34. bluetoothctl: the adapter and the paired device; connecting is refused" "$(has "$o" 'My headphones' && ! has "$o" Neighbour && has "$o" 'Powered: yes' && has "$o" 'Failed to connect' && echo 1)" "$o"; else echo "NOT TRIED 34. bluetoothctl is not here"; fi
# ---- its end
"$R" stop; nap 0.3; ok "35. Debian stopped: both processes are gone, and their notes" "$([ ! -e /proc/$SP/exe ] && [ ! -e /proc/$GP/exe ] && [ ! -e /run/rudolf/debian/sysbus.pid ] && echo 1)" "$(ps -eo pid,comm | grep -i sysbus)"
u id >/dev/null; SP=$(cat /run/rudolf/debian/sysbus.pid); GP=$(pgrep -P "${SP:-0}"); [ -e /proc/$SP ] && [ -e /proc/$GP ] && kill -9 "$(cat /run/rudolf/debian/init.pid)"; nap 0.7; ok "36. Debian's first process ends by itself: they end with it" "$([ -n "$GP" ] && ! readlink /proc/$SP/exe >/dev/null && ! readlink /proc/$GP/exe >/dev/null && echo 1)" "$SP $GP $(ps -eo pid,comm | grep -i sysbus)"
"$R" stop; u id > /dev/null; O=$(cat /run/rudolf/debian/sysbus.pid); signin 1002 uBobB2c3; o=$(c $BUS / $BUS.ListNames; c $BUS / $BUS.GetConnectionUnixUser string:org.bluez); SP=$(cat /run/rudolf/debian/sysbus.pid); ok "37. another account signs in: the first one's ends, and that account has its own" "$(has "$o" org.bluez && [ "$O" != "$SP" ] && ! readlink /proc/$O/exe >/dev/null && tr '\0' ' ' < /proc/$SP/cmdline | grep -q ' 1002 $' && echo 1)" "$o"
rm -f /run/rudolf/acct-session.env /run/rudolf/home-session; o=$(u ls /run/dbus; c $BUS / $BUS.GetId); ok "38. nobody signed in, and a guest: no system bus, and no process for it" "$(! has "$o" 52756f6c && [ ! -e /run/rudolf/debian/sysbus.pid ] && ! readlink /proc/$SP/exe >/dev/null && echo 1)" "$o"
o=$(sort -u "$T/asked"); ok "39. all through, BlueZ was only ever asked for its list" "$([ "$o" = "$BUS.ObjectManager.GetManagedObjects /" ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ "$F" = 0 ]
EOF
