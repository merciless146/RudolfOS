#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): USB devices held while the screen is locked and a new keyboard asked
# about, on the host:
#   1. /usr/lib/rudolf/usbhold on a stand-in /sys (RUDOLF_TEST_SYS: buses, devices with their descriptors) and a stand-in
#      /proc/bus/input/devices: lock, plug, unlock, asker, allow, deny, forget, json, names refused;
#   2. the devices helper (rudolf-devices.c "usb"): what it hands on and what it refuses;
#   3. rudolfd's usb/hold requests through api() (fixtures/usbholdapi.c), asking the helper as with rudolf-rootd, and the
#      native desktop's lock file refusing the page's unlock.
# The real kernel with QEMU's USB hot-plug is usbhold164_qemu.py. Parts 2 and 3 need root (rudolfd runs the helper
# itself only as root) and gcc.   sh usbhold164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIB=$SYS/root/usr/lib/rudolf
T=$(mktemp -d /tmp/uh164.XXXXXX); chmod 755 $T
trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
eq() { [ "$1" = "$2" ] && echo 1 || echo 0; }

# ---- 1. the script on a stand-in /sys
S=$T/sys; U=$S/bus/usb/devices; mkdir -p $U $T/run $T/persist/etc
export RUDOLF_TEST_SYS=$S RUDOLF_TEST_RUN=$T/run RUDOLF_TEST_PERSIST=$T/persist RUDOLF_TEST_INPUT=$T/input
bus() { mkdir -p $U/$1; echo "$2" > $U/$1/authorized_default; echo 1 > $U/$1/authorized; }
# a device: NAME CLASS PROTOCOL PRODUCT SERIAL (its descriptors: the device's 18 bytes, a configuration, one interface)
dev() { mkdir -p $U/$1; echo 0 > $U/$1/authorized; echo 1234 > $U/$1/idVendor; echo 5678 > $U/$1/idProduct; echo "Maker" > $U/$1/manufacturer; echo "$4" > $U/$1/product; echo "$5" > $U/$1/serial
	printf '\022\001\000\002\000\000\000\100\064\022\170\126\000\001\001\002\003\001\011\002\031\000\001\001\000\240\062\011\004\000\000\001\'"$(printf %03o $2)"'\000\'"$(printf %03o $3)"'\000' > $U/$1/descriptors; }
psk() { printf 'I: Bus=0011\nN: Name="AT Translated Set 2 keyboard"\nH: Handlers=sysrq kbd event0 leds\nB: EV=120013\n\nI: Bus=0019\nN: Name="Power Button"\nH: Handlers=kbd event1\nB: EV=3\n\n' > $T/input; }
nokb() { printf 'I: Bus=0019\nN: Name="Power Button"\nH: Handlers=kbd event1\nB: EV=3\n\nI: Bus=0003\nN: Name="Mouse"\nH: Handlers=mouse0 event2\nB: EV=17\n\n' > $T/input; }
H=$LIB/usbhold; a() { cat $U/$1/authorized; }
bus usb1 -1; bus usb2 1; psk
o=$($H boot); ok "boot: nothing held, buses untouched" $(eq "$(cat $U/usb1/authorized_default $U/usb2/authorized_default | tr '\n' ' ')" "-1 1 ")
j=$($H json); ok "json: unlocked, nobody asking, a keyboard working" $(has "$j" '"locked":false,"asker":false,"keyboard":true,"held":[]')
nokb; ok "json: the power button and a mouse are not a keyboard" $(has "$($H json)" '"keyboard":false'); psk
ok "lock" $(eq "$($H lock)" locked)
ok "locked: every bus holds new devices" $(eq "$(cat $U/usb1/authorized_default $U/usb2/authorized_default | tr '\n' ' ')" "0 0 ")
ok "locked: the buses' defaults kept to put back" $(eq "$(cat $T/run/usbhold/prev-usb1)" -1)
dev 1-1 8 80 "Stick" S1; ACTION=add DEVPATH=/devices/pci/usb1/1-1 $H plug
ok "a stick plugged in while locked waits" $(eq "$(a 1-1)" 0)
dev 1-2 3 1 "Keyboard" K1; ACTION=add DEVPATH=/devices/pci/usb1/1-2 $H plug
ok "a keyboard plugged in while locked waits (a keyboard is working)" $(eq "$(a 1-2)" 0)
dev 1-4 3 2 "Mouse" M1; ACTION=add DEVPATH=/devices/pci/usb1/1-4 $H plug
j=$($H json); ok "json: locked, three held, named with their kinds" $(has "$j" '"locked":true')$(has "$j" '{"dev":"1-1","name":"Maker Stick (USB drive)"}')$(has "$j" '"Maker Keyboard (Keyboard)"')$(has "$j" '"Maker Mouse (Input device)"')
ok "events: held" $(has "$(cat $T/run/events)" 'usb {"a":"held","dev":"1-1"}')
ACTION=add DEVPATH=/devices/pci/usb1/1-1 $H plug; ok "the same event twice holds it once" $(eq "$(grep -c '^1-1|' $T/run/usbhold/held)" 1)
o=$($H unlock)
ok "unlock: all let in, said with what they were" $(has "$o" '"in":["Maker Stick (USB drive)","Maker Keyboard (Keyboard)","Maker Mouse (Input device)"],"asked":[]')
ok "unlock: they are in" $(eq "$(a 1-1)$(a 1-2)$(a 1-4)" 111)
ok "unlock: the buses' defaults put back" $(eq "$(cat $U/usb1/authorized_default $U/usb2/authorized_default | tr '\n' ' ')" "-1 1 ")
ok "unlock: nothing held is left" $([ ! -e $T/run/usbhold/held ] && [ ! -e $T/run/usbhold/prev-usb1 ] && echo 1)
ok "unlock: each let in said in its event with its name, for the native desktop's line (1.6.4 Part 13, the dialogs)" $(has "$(cat $T/run/events)" 'usb {"a":"in","held":true,"name":"Maker Stick (USB drive)","dev":"1-1"}')
ok "events: every one is JSON" $(sed -n 's/^usb //p' $T/run/events | python3 -c 'import sys,json; [json.loads(l) for l in sys.stdin]' 2>/dev/null && echo 1 || echo 0)
# a keyboard into a computer with none, while locked: in at once (so the screen can be unlocked)
nokb; $H lock >/dev/null; dev 1-3 3 1 "Board" K2; ACTION=add DEVPATH=/devices/pci/usb1/1-3 $H plug
ok "locked, no keyboard working: a keyboard is let in at once" $(eq "$(a 1-3)" 1)
ok "... and kept" $(has "$(cat $T/persist/etc/usb-keyboards)" '1234:5678:K2 Maker Board')
dev 1-5 8 80 "Stick2" S2; ACTION=add DEVPATH=/devices/pci/usb1/1-5 $H plug
ok "locked, no keyboard working: a stick still waits" $(eq "$(a 1-5)" 0)
$H unlock >/dev/null; psk
# a desktop that asks
ok "asker on" $(eq "$($H asker on)" on)
ok "asker on: new devices wait for a decision" $(eq "$(cat $U/usb1/authorized_default)" 0)
dev 1-6 8 80 "Stick3" S3; ACTION=add DEVPATH=/devices/pci/usb1/1-6 $H plug
ok "asker on: a stick is let in at once" $(eq "$(a 1-6)" 1)
dev 1-7 3 1 "Rubber" R1; ACTION=add DEVPATH=/devices/pci/usb1/1-7 $H plug
j=$($H json)
ok "asker on: a new keyboard waits and is asked about" $(eq "$(a 1-7)" 0)$(has "$j" '"ask":{"dev":"1-7","name":"Maker Rubber","id":"1234:5678:R1","kind":"Keyboard"}')
ok "events: ask" $(has "$(cat $T/run/events)" 'usb {"a":"ask","dev":"1-7"}')
dev 1-8 3 1 "Second" R2; ACTION=add DEVPATH=/devices/pci/usb1/1-8 $H plug
ok "one question at a time: the oldest" $(has "$($H json)" '"ask":{"dev":"1-7"')
ok "deny" $(eq "$($H deny 1-7)" "not allowed")
ok "... it stays out; the next is asked" $(eq "$(a 1-7)" 0)$(has "$($H json)" '"ask":{"dev":"1-8"')
o=$($H allow 1-6); ok "a device not asked about is refused" $([ $? = 2 ] && echo 1)$(has "$o" "that device was not asked about")
ok "a denied one cannot be allowed (no longer asked)" $($H allow 1-7 >/dev/null; [ $? = 2 ] && echo 1)
ok "allow" $(eq "$($H allow 1-8)" allowed)
ok "... it is in, kept, nothing asked" $(eq "$(a 1-8)" 1)$(has "$(cat $T/persist/etc/usb-keyboards)" '1234:5678:R2 Maker Second')$(has "$($H json)" '"ask":null')
ACTION=remove DEVPATH=/devices/pci/usb1/1-7 $H plug; rm -rf $U/1-7
dev 1-7 3 1 "Rubber" R1; ACTION=add DEVPATH=/devices/pci/usb1/1-7 $H plug
ok "unplugged and plugged in again: a 'no' is forgotten, asked again" $(has "$($H json)" '"ask":{"dev":"1-7"')
rm -rf $U/1-8; dev 1-9 3 1 "Second" R2; ACTION=add DEVPATH=/devices/pci/usb1/1-9 $H plug
ok "a kept keyboard is let in by itself" $(eq "$(a 1-9)" 1)
nokb; rm -rf $U/1-7; ACTION=remove DEVPATH=/devices/pci/usb1/1-7 $H plug; dev 1-10 3 1 "Only" O1; ACTION=add DEVPATH=/devices/pci/usb1/1-10 $H plug
ok "asker on, no keyboard working: the first keyboard is let in and kept" $(eq "$(a 1-10)" 1)$(has "$(cat $T/persist/etc/usb-keyboards)" '1234:5678:O1')
psk; dev 1-11 3 1 "Late" L1; ACTION=add DEVPATH=/devices/pci/usb1/1-11 $H plug
ok "asker off: the waiting keyboard is let in (nobody can answer)" $(eq "$($H asker off)" off)$(eq "$(a 1-11)" 1)
ok "asker off: the buses' defaults put back" $(eq "$(cat $U/usb1/authorized_default)" -1)
# locked with a desktop that asks: the keyboard asked at unlock, the rest let in
$H asker on >/dev/null; $H lock >/dev/null; dev 1-12 3 1 "Duck" D1; ACTION=add DEVPATH=/devices/pci/usb1/1-12 $H plug; dev 1-13 8 80 "Stick4" S4; ACTION=add DEVPATH=/devices/pci/usb1/1-13 $H plug
o=$($H unlock)
ok "locked then unlocked, a desktop asks: the stick in, the keyboard asked" $(has "$o" '"in":["Maker Stick4 (USB drive)"],"asked":["Maker Duck (Keyboard)"]')$(eq "$(a 1-12)$(a 1-13)" 01)
ok "... the buses stay holding (a desktop asks)" $(eq "$(cat $U/usb1/authorized_default)" 0)
# a bus that comes while locked
bus usb3 1; ACTION=add DEVPATH=/devices/pci/usb3 $H plug
ok "a bus that comes while the desktop asks gets the same default" $(eq "$(cat $U/usb3/authorized_default)" 0)
$H asker off >/dev/null
ok "... and its own back" $(eq "$(cat $U/usb3/authorized_default)" 1)
# names
for b in ../1-1 1-1/../../x "1-1;id" usb1 1- -1 1-1. 1-1..2 1-1-2 ""; do ok "a device named '$b' is refused" $($H allow "$b" >/dev/null 2>&1; [ $? = 2 ] && echo 1); done
ok "forget" $(eq "$($H forget 1234:5678:R2)" forgotten)$([ "$(grep -c R2 $T/persist/etc/usb-keyboards)" = 0 ] && echo 1)
ok "forget: a bad id refused" $($H forget 'x y' >/dev/null; [ $? = 2 ] && echo 1)
ok "json is JSON" $($H json | python3 -c 'import json,sys; json.load(sys.stdin); print(1)' 2>/dev/null)
ok "a plug event for a device not there does nothing" $(ACTION=add DEVPATH=/devices/x/9-9 $H plug; echo 1)
ok "unknown command refused" $($H nonsense >/dev/null; [ $? = 2 ] && echo 1)

# ---- 2 and 3: the devices helper and rudolfd (root)
if [ "$(id -u)" != 0 ] || ! command -v gcc >/dev/null; then echo "SKIP parts 2 and 3: need root and gcc"; else
mkdir -p $T/root $T/lib $T/desk
cat > $T/rr.conf <<EOF
RR_TEST_LIB=$T/lib
RR_TEST_HEALTH=$T/health.log
RR_TEST_DIR=$T/root
EOF
# (the helper gives a script no environment: a stand-in that sets the test's places and runs the real one)
printf '#!/bin/sh\nRUDOLF_TEST_SYS=%s RUDOLF_TEST_RUN=%s RUDOLF_TEST_PERSIST=%s RUDOLF_TEST_INPUT=%s exec %s "$@"\n' $S $T/run $T/persist $T/input $H > $T/lib/usbhold; chmod 755 $T/lib/usbhold
CF="-O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
gcc $CF -o $T/root/devices $SYS/rudolf-devices.c || { echo "FAIL build (helper)"; exit 1; }; chmod 700 $T/root/devices
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/api $HERE/fixtures/usbholdapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
DV=$T/root/devices
ok "helper: usb json" $(has "$($DV usb json)" '"ok":true')
for bad in "usb json x" "usb lock x" "usb asker maybe" "usb asker" "usb allow ../1-1" "usb allow 1-1;id" "usb deny" "usb forget a/b" "usb nonsense"; do
	ok "helper refuses: $bad" $($DV $bad >/dev/null 2>&1; [ $? = 2 ] && echo 1); done
ok "helper: refusals said in the health log (Security)" $(has "$(cat $T/health.log)" 'the devices helper refused')
api() { $T/api $T/desk "$@"; }
o=$(api "GET usb/hold"); ok "GET usb/hold" $(has "$o" '200')$(has "$o" '"locked":false')
o=$(api "POST usb/hold/lock" "GET usb/hold"); ok "POST usb/hold/lock" $(has "$o" '"locked":true')
dev 1-20 8 80 "Api" A1; ACTION=add DEVPATH=/devices/pci/usb1/1-20 $H plug
: > $T/desk/native-locked
o=$(api "POST usb/hold/unlock"); ok "the page's unlock refused while the native desktop's screen is locked" $(has "$o" ' 423 ')$(eq "$(a 1-20)" 0)
rm -f $T/desk/native-locked
o=$(api "POST usb/hold/unlock"); ok "POST usb/hold/unlock lets it in, says what" $(has "$o" '"in":["Maker Api (USB drive)"]')$(eq "$(a 1-20)" 1)
o=$(api "POST usb/hold/asker?on=1"); ok "asker?on=1" $(has "$o" '200')$(eq "$(cat $T/run/usbhold/asker 2>/dev/null; echo x)" x)
dev 1-21 3 1 "Duck2" D2; ACTION=add DEVPATH=/devices/pci/usb1/1-21 $H plug
o=$(api "GET usb/hold"); ok "GET usb/hold: the question" $(has "$o" '"ask":{"dev":"1-21"')
o=$(api "POST usb/hold/allow?dev=1-20"); ok "allow of a device not asked about: 409" $(has "$o" ' 409 ')
o=$(api "POST usb/hold/allow?dev=../x" "POST usb/hold/deny?dev=1-21;x" "POST usb/hold/asker?on=2" "POST usb/hold/forget?id=a%20b" "POST usb/hold/what" "PUT usb/hold/allow?dev=1-21")
ok "bad requests refused (400, 400, 400, 400, 404, PUT 405)" $(eq "$(echo "$o" | sed -n 's/^HTTP\/1.[01] \([0-9]*\).*/\1/p' | tr '\n' ' ')" "400 400 400 400 404 405 ")
ok "... and the keyboard still waits" $(eq "$(a 1-21)" 0)
dev 1-22 3 1 "Duck3" D3; ACTION=add DEVPATH=/devices/pci/usb1/1-22 $H plug
o=$(api "POST usb/hold/deny?dev=1-22"); ok "deny?dev=" $(has "$o" '200')$(eq "$(a 1-22)" 0)
o=$(api "POST usb/hold/asker?on=0"); ok "asker?on=0" $(has "$o" '200')
fi
echo "$((N-F))/$N"; [ $F = 0 ]
