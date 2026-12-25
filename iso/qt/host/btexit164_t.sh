#!/bin/sh
# 1.6.4 (the owner's functions check of 2026-12-24: "bluetoothctl stopped (segmentation fault)" at least 4 times): the real bluetoothctl on its
# way out. BlueZ 5.72's reads its list of inputs after freeing it (sys/btctl-keep.c says where) and crashes now and then, its answer lost.
# MALLOC_PERTURB_ (glibc: freed memory overwritten at once) makes now and then every time, so each check here is certain:
# bluetoothctl by itself, then each short command of /usr/lib/rudolf/bluetooth, against a stand-in for bluetoothd (fixtures/fakebluez.py).
# Needs bluez, python3-dbus, python3-gi, dbus-daemon and gcc.   sh btexit164_t.sh   (a few seconds; no root)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; B=$ISO/sys/root/usr/lib/rudolf/bluetooth
for x in bluetoothctl dbus-daemon gcc; do command -v $x >/dev/null || { echo "FAIL $x is missing"; exit 1; }; done
PY=; for p in python3 /usr/bin/python3 /usr/bin/python3.12; do $p -c "import dbus; from gi.repository import GLib" 2>/dev/null && { PY=$p; break; }; done; [ -n "$PY" ] || { echo "FAIL python3-dbus or python3-gi is missing"; exit 1; }
T=$(mktemp -d); BP=; DP=; SP=; AP=
trap 'kill $BP $DP $SP $AP 2>/dev/null; rm -rf "$T"' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
mkdir -p $T/run $T/sys/hci0 $T/bd $T/home
. $ISO/systools/hardflags.sh
gcc -O2 $HARD_CC -fPIC -shared -Wall -Wextra -Werror -Wl,-z,relro,-z,now -Wl,--strip-all -o $T/btctl-keep.so $ISO/sys/btctl-keep.c || { echo "FAIL btctl-keep.so did not build"; exit 1; }
gcc -O2 -fPIC -shared -Wall -o $T/hci.so $HERE/fixtures/fakehci.c -ldl || exit 1
cat > $T/bus.conf <<X
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><listen>unix:path=$T/bus</listen><auth>EXTERNAL</auth><policy context="default"><allow user="*"/><allow own="*"/><allow send_destination="*"/><allow receive_sender="*"/></policy></busconfig>
X
dbus-daemon --config-file=$T/bus.conf --nofork --nopidfile 2>/dev/null & BP=$!
i=0; while [ ! -S $T/bus ] && [ $i -lt 50 ]; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done
$PY $HERE/fixtures/fakebluez.py $T/bus 2>$T/bluez.log & DP=$!
cp "$(command -v sleep)" $T/bd/bluetoothd; $T/bd/bluetoothd 300 & SP=$!   # (the script asks whether a bluetoothd runs)
# (the script's bluetoothctl: the real one, with a management socket, freed memory overwritten, and how each run ended noted)
cat > $T/btctl <<X
#!/bin/sh
echo "\$1 \${LD_PRELOAD:-none}" >> $T/runs
LD_PRELOAD="\$LD_PRELOAD $T/hci.so" MALLOC_PERTURB_=165 HOME=$T/home bluetoothctl "\$@"; r=\$?
echo "\$r \$*" >> $T/ends; exit \$r
X
chmod +x $T/btctl
export RUDOLF_BLUETOOTHCTL=$T/btctl RUDOLF_BT_SYSFS=$T/sys RUDOLF_RUN=$T/run RUDOLF_BT_BUS=$T/bus DBUS_SYSTEM_BUS_ADDRESS=unix:path=$T/bus
export RUDOLF_BTCTL_KEEP=$T/btctl-keep.so
i=0; while [ $i -lt 50 ]; do LD_PRELOAD="$T/btctl-keep.so $T/hci.so" timeout 3 bluetoothctl show 2>/dev/null | grep -q 'Controller 00:11' && break; timeout 0.1 tail -f /dev/null; i=$((i+1)); done
ok "1. the stand-in for bluetoothd answers the real bluetoothctl" $([ $i -lt 50 ] && echo 1 || echo 0) "$(cat $T/bluez.log)"
o=$(RUDOLF_BTCTL_KEEP=/none sh $B status 2>/dev/null); e=$(cut -d' ' -f1 $T/ends | sort -u | tr '\n' ' ')
if [ "$e" = "139 " ]; then ok "2. without btctl-keep.so each run of this bluetoothctl crashes on its way out (139)" 1; else echo "NOTE 2. this bluetoothctl ($(bluetoothctl --version)) ends well by itself ($e): sys/btctl-keep.c can go"; fi
: > $T/ends; : > $T/runs; s=$(sh $B status)
ok "3. status: the adapter on, both devices, their names and the battery" $(echo "$s" | python3 -c '
import json, sys; j = json.load(sys.stdin); d = {x["mac"]: x for x in j["devices"]}
print(1 if j["powered"] and len(d) == 2 and d["DC:F0:90:56:8E:AE"]["name"] == "A phone" and d["AA:BB:CC:DD:EE:10"]["battery"] == 80 and all(x["connected"] and x["paired"] for x in d.values()) else 0)' 2>/dev/null || echo 0) "$s"
for i in 1 2 3; do sh $B status; done >/dev/null; sh $B visible >/dev/null; sh $B on >/dev/null 2>&1 & w=$!; timeout 5 tail --pid=$w -f /dev/null; sh $B scan 1 >/dev/null
bad=$(grep -E '^(1[2-9][0-9]) ' $T/ends)
ok "4. status, visible, on and scan: no run of bluetoothctl ends by a signal ($(wc -l < $T/ends) runs)" $([ -z "$bad" ] && [ $(wc -l < $T/ends) -ge 15 ] && echo 1 || echo 0) "$bad"
ok "5. ...each with btctl-keep.so" $(grep -qv 'btctl-keep.so' $T/runs && echo 0 || echo 1) "$(grep -v btctl-keep $T/runs | head -3)"
: > $T/runs; sh $B agent-run >/dev/null 2>&1 & AP=$!
i=0; while ! grep -q . $T/runs && [ $i -lt 60 ]; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done
ok "6. the pairing agent, which stays, without it" $([ "$(cat $T/runs)" = " none" ] && echo 1 || echo 0) "$(cat $T/runs)"
: > $T/run/bluetooth-stop
echo "$((N-F))/$N passed"; [ $F = 0 ]
