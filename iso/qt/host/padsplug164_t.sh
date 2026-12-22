#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 28, item 1d; track C2): game controllers connecting, on a stand-in /sys.
#   1. /usr/lib/rudolf/pads: a controller that comes gets the lowest free player number, its record, its own player lights set
#      as its driver shows them (five PlayStation-style lights, four Switch-style ones, the Xbox-style ring), its battery read,
#      and the "pad" event the desktop says "Controller connected" from; one that goes, its "remove" event and its number freed;
#      a keyboard, a mouse, a typing pad: nothing; another device's lights (a keyboard's Caps Lock, a light of another device
#      named like a player light, a wireless receiver's four rings) never written; json; led refuses what is not a controller.
#   2. joyperm under mdev tells pads (its stand-in) of a controller's event node coming and going, never of a keyboard's.
#   3. (root and gcc) the devices helper ("pads": what it hands on, what it refuses) and rudolfd's pads/list and pads/led
#      (iso/qt/host/fixtures/usbholdapi.c: rudolfd's api() itself).
#   sh padsplug164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; H=$SYS/root/usr/lib/rudolf/pads
T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if echo "$2" | grep -qx '1\{1,\}'; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
eq() { [ "$1" = "$2" ] && echo 1 || echo 0; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
S=$T/sys; mkdir -p $S/class/input $S/class/leds $S/class/power_supply $T/run $T/lib
cp $SYS/root/usr/lib/rudolf/joyperm $T/lib/joyperm
export RUDOLF_TEST_SYS=$S RUDOLF_TEST_RUN=$T/run RUDOLF_TEST_LIB=$T/lib
PADKEYS="3fff000000000000 0 0 0 0"; KBD="1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe"
# input EVENT PARENT-DIR NAME BUS VENDOR PRODUCT KEYS: an input device under PARENT (a HID device or a USB interface)
input() { e=$1 par=$S/devices/$2; i=$par/input/in_$1; mkdir -p $i/id $i/capabilities
	echo "$3" > $i/name; echo $4 > $i/id/bustype; echo $5 > $i/id/vendor; echo $6 > $i/id/product; echo "$7" > $i/capabilities/key
	ln -sfn $par $i/device; mkdir -p $S/class/input/$e; ln -sfn $i $S/class/input/$e/device; }
# led NAME PARENT-DIR: a light under the class, whose parent is that device
led() { mkdir -p $S/class/leds/$1; ln -sfn $S/devices/$2 $S/class/leds/$1/device; echo 9 > $S/class/leds/$1/brightness; }
lv() { for l in "$@"; do printf '%s' "$(cat $S/class/leds/$l/brightness)"; done; }
bat() { mkdir -p $S/class/power_supply/$1; ln -sfn $S/devices/$2 $S/class/power_supply/$1/device; echo Device > $S/class/power_supply/$1/scope; echo $3 > $S/class/power_supply/$1/capacity; echo $4 > $S/class/power_supply/$1/status; }
plug() { MDEV=input/$1 ACTION=$2 sh $H plug; }
lastev() { tail -n 1 $T/run/events 2>/dev/null; }
rec() { cat $T/run/pads/$1 2>/dev/null; }

# ---- 1. pads
# a PlayStation-style pad over USB (hid-playstation: its gamepad, touchpad and motion devices under its HID device; five lights)
input event5 usb1/1-1/1-1:1.3/0003:054C:0CE6.0001 "Sony Interactive Entertainment DualSense Wireless Controller" 0003 054c 0ce6 "$PADKEYS"
input event6 usb1/1-1/1-1:1.3/0003:054C:0CE6.0001 "Sony Interactive Entertainment DualSense Wireless Controller Touchpad" 0003 054c 0ce6 "e520 10000 0 0 0 0"
for k in 1 2 3 4 5; do led in_event5:white:player-$k usb1/1-1/1-1:1.3/0003:054C:0CE6.0001; done
bat ps-controller-battery-aa usb1/1-1/1-1:1.3/0003:054C:0CE6.0001 80 Charging
plug event5 add
ok "a PlayStation-style pad: player 1, its record" $(eq "$(rec event5)" "1|playstation|054c:0ce6|usb|Sony Interactive Entertainment DualSense Wireless Controller")
ok "... its event: add, player 1, kind, battery 80 charging, lights" $(eq "$(lastev)" 'pad {"a":"add","id":"event5","player":1,"name":"Sony Interactive Entertainment DualSense Wireless Controller","kind":"playstation","vp":"054c:0ce6","bus":"usb","battery":80,"charging":true,"lights":true}')
ok "... the event is JSON" $(lastev | cut -c5- | python3 -c 'import json,sys; json.load(sys.stdin); print(1)' 2>/dev/null)
ok "... its lights as hid-playstation shows player 1 (the middle one)" $(eq "$(lv in_event5:white:player-1 in_event5:white:player-2 in_event5:white:player-3 in_event5:white:player-4 in_event5:white:player-5)" 00100)
plug event6 add; ok "its touchpad (not a controller): no record, no event" $([ ! -f $T/run/pads/event6 ] && [ "$(grep -c event6 $T/run/events)" = 0 ] && echo 1 || echo 0)
# a Switch-style pad over Bluetooth (hid-nintendo: four lights, its battery)
input event7 hci0/hci0:12/0005:057E:2009.0002 "Nintendo Switch Pro Controller" 0005 057e 2009 "ff00000000 0 0 0 0 0 0 7fdb000000000000 0 0 0 0"
for k in 1 2 3 4; do led 0005:057E:2009.0002:green:player-$k hci0/hci0:12/0005:057E:2009.0002; done
bat nintendo_switch_controller_battery_bb hci0/hci0:12/0005:057E:2009.0002 50 Discharging
plug event7 add
ok "a Switch-style pad by Bluetooth: player 2, bus bluetooth, battery 50" $(has "$(lastev)" '"id":"event7","player":2,"name":"Nintendo Switch Pro Controller","kind":"switch","vp":"057e:2009","bus":"bluetooth","battery":50,"charging":false,"lights":true')
ok "... its lights as hid-nintendo shows player 2 (the first two)" $(eq "$(lv 0005:057E:2009.0002:green:player-1 0005:057E:2009.0002:green:player-2 0005:057E:2009.0002:green:player-3 0005:057E:2009.0002:green:player-4)" 1100)
ok "... the PlayStation-style pad's lights untouched" $(eq "$(lv in_event5:white:player-3)" 1)
# an Xbox-style pad over USB (xpad: its input device under the USB interface, its ring under the USB device; no battery)
input event8 usb1/1-2/1-2:1.0 "Microsoft X-Box 360 pad" 0003 045e 028e "7cdb000000000000 0 0 0 0"
led xpad0 usb1/1-2
plug event8 add
ok "an Xbox-style pad: player 3, no battery (null), its ring" $(has "$(lastev)" '"id":"event8","player":3,"name":"Microsoft X-Box 360 pad","kind":"xbox","vp":"045e:028e","bus":"usb","battery":null,"charging":false,"lights":true')
ok "... its ring as xpad shows player 3 (4: the third quarter flashes, then stays)" $(eq "$(lv xpad0)" 4)
# a wireless receiver: four pads' rings under the one USB device, nothing tells which is which: none set
input event9 usb1/1-3/1-3:1.0 "Xbox 360 Wireless Receiver" 0003 045e 0719 "7cdb000000000000 0 0 0 0"
for k in 1 2 3 4; do led xpad$k usb1/1-3; done
plug event9 add
ok "a wireless receiver's pad: player 4, no lights said, its four rings untouched" $(has "$(lastev)" '"player":4,')$(has "$(lastev)" '"lights":false')$(eq "$(lv xpad1 xpad2 xpad3 xpad4)" 9999)
# a keyboard (with its Caps Lock light), a keyboard that has gamepad buttons, a light named like a player light of another device
input event1 i8042/serio0 "AT Translated Set 2 keyboard" 0011 0001 0001 "$KBD"; led input3::capslock i8042/serio0
input event10 usb1/1-4/1-4:1.0/0003:1234:5678.0003 "Typing pad" 0003 1234 5678 "7cdb000000000000 0 0 0 fffffffffffffffe"
led other:white:player-1 usb1/1-5/1-5:1.0/0003:AAAA:BBBB.0004
n0=$(wc -l < $T/run/events); plug event1 add; plug event10 add
ok "a keyboard and a typing pad: no record, no event" $([ ! -f $T/run/pads/event1 ] && [ ! -f $T/run/pads/event10 ] && eq "$(wc -l < $T/run/events)" $n0)
ok "led: a keyboard refused (status 2), its Caps Lock light untouched" $(sh $H led event1 1 >/dev/null; [ $? = 2 ] && echo 1 || echo 0)$(eq "$(lv input3::capslock)" 9)
for b in "event5 9" "event5 x" "event5 -1" "../event5 1" "event5/../event1 1" "event 1" "event12345 1" "mouse0 1" "event5"; do
	ok "led refuses '$b'" $(sh $H led $b >/dev/null 2>&1; [ $? = 2 ] && echo 1); done
ok "no light of another device was written (other:white:player-1)" $(eq "$(lv other:white:player-1)" 9)
# json
J=$(sh $H json)
ok "json is JSON, four controllers, players 1-4, no keyboard, no touchpad" $(echo "$J" | python3 -c '
import json,sys; j=json.load(sys.stdin); p=j["pads"]
print(1 if j["ok"] and sorted(x["id"] for x in p)==["event5","event7","event8","event9"] and sorted(x["player"] for x in p)==[1,2,3,4] else 0)' 2>/dev/null)
# led: the PlayStation-style pad made player 4 (Emu's Controls window will do this), then off
o=$(sh $H led event5 4); ok "led event5 4: set, its lights as player 4, its record player 4" $(eq "$o" set)$(eq "$(lv in_event5:white:player-1 in_event5:white:player-2 in_event5:white:player-3 in_event5:white:player-4 in_event5:white:player-5)" 11011)$(eq "$(rec event5 | cut -d'|' -f1)" 4)
o=$(sh $H led event5 0); ok "led event5 0: its lights off, its record kept" $(eq "$(lv in_event5:white:player-1 in_event5:white:player-2 in_event5:white:player-3 in_event5:white:player-4 in_event5:white:player-5)" 00000)$(eq "$(rec event5 | cut -d'|' -f1)" 4)
o=$(sh $H led event9 1); ok "led on the receiver's pad: no lights" $(eq "$o" "no lights")
sh $H led event5 1 >/dev/null
# going: its event, its number free for the next
rm -rf $S/class/input/event7; plug event7 remove
ok "the Switch-style pad goes: its remove event (player 2), its record gone" $(eq "$(lastev)" 'pad {"a":"remove","id":"event7","player":2,"name":"Nintendo Switch Pro Controller","kind":"switch","vp":"057e:2009","bus":"bluetooth"}')$([ ! -f $T/run/pads/event7 ] && echo 1 || echo 0)
n0=$(wc -l < $T/run/events); plug event1 remove; ok "a keyboard going: nothing" $(eq "$(wc -l < $T/run/events)" $n0)
input event11 usb1/1-6/1-6:1.0/0003:1209:0C2A.0005 "HID gamepad" 0003 1209 0c2a "$PADKEYS"
plug event11 add; ok "a new pad takes the freed number 2, kind other" $(has "$(lastev)" '"id":"event11","player":2,"name":"HID gamepad","kind":"other"')
# a record whose device went without its remove event does not keep its number
rm -rf $S/class/input/event8; input event12 usb1/1-7/1-7:1.0/0003:1209:0C2B.0006 "Another gamepad" 0003 1209 0c2b "$PADKEYS"
plug event12 add; ok "a missed remove: its number (3) given again, its record gone" $(has "$(lastev)" '"id":"event12","player":3')$([ ! -f $T/run/pads/event8 ] && echo 1 || echo 0)
# a name with quotes, a backslash and a bar is cleaned (JSON and the record stay whole)
input event13 usb1/1-8/1-8:1.0/0003:1209:0C2C.0007 'Bad "pad" \x|y' 0003 1209 0c2c "$PADKEYS"
plug event13 add; ok "a name with quotes, a backslash, a bar: cleaned" $(lastev | cut -c5- | python3 -c 'import json,sys; v=json.load(sys.stdin); print(1 if v["name"]=="Bad pad xy" else 0)' 2>/dev/null)$(eq "$(rec event13 | cut -d'|' -f5)" "Bad pad xy")
ok "plug: a name that is not an event node, an unknown action: nothing" $(n0=$(wc -l < $T/run/events); MDEV=input/js0 ACTION=add sh $H plug; MDEV=../x ACTION=add sh $H plug; MDEV=input/event5 ACTION=change sh $H plug; eq "$(wc -l < $T/run/events)" $n0)
ok "unknown command: status 2" $(sh $H nonsense 2>/dev/null; [ $? = 2 ] && echo 1 || echo 0)

# ---- 2. joyperm under mdev tells pads
printf '#!/bin/sh\necho "$ACTION $MDEV $1" >> %s/padcalls\n' $T > $T/stubpads; chmod 755 $T/stubpads
mkdir -p $T/dev/input; for e in event5 event1 js0; do touch $T/dev/input/$e; done
RUDOLF_TEST_PADS=$T/stubpads RUDOLF_TEST_DEV=$T/dev MDEV=input/event5 ACTION=add sh $T/lib/joyperm
RUDOLF_TEST_PADS=$T/stubpads RUDOLF_TEST_DEV=$T/dev MDEV=input/event1 ACTION=add sh $T/lib/joyperm
RUDOLF_TEST_PADS=$T/stubpads RUDOLF_TEST_DEV=$T/dev MDEV=input/event5 ACTION=remove sh $T/lib/joyperm
timeout 2 tail -f /dev/null
ok "mdev: joyperm tells pads of a controller coming and going, not of a keyboard" $(eq "$(sort $T/padcalls 2>/dev/null | tr '\n' ';')" "add input/event5 plug;remove input/event5 plug;")
R=$SYS/root/usr/lib/udev/rules.d/90-rudolf.rules
ok "90-rudolf.rules: pads plug for a controller's event node (RUDOLF_PAD), and for any event node going" $(grep -q 'KERNEL=="event\[0-9\]\*", ACTION=="add", ENV{RUDOLF_PAD}=="1", RUN+="/usr/lib/rudolf/udev-run /usr/lib/rudolf/pads plug"' $R && grep -q 'KERNEL=="event\[0-9\]\*", ACTION=="remove", RUN+="/usr/lib/rudolf/udev-run /usr/lib/rudolf/pads plug"' $R && echo 1)

# ---- 3. the devices helper and rudolfd
if [ "$(id -u)" != 0 ] || ! command -v gcc >/dev/null; then echo "SKIP part 3: needs root and gcc"; else
mkdir -p $T/root $T/hlib $T/desk
printf 'RR_TEST_LIB=%s\nRR_TEST_HEALTH=%s\nRR_TEST_DIR=%s\n' $T/hlib $T/health.log $T/root > $T/rr.conf
# (the helper gives a script no environment: a stand-in that sets the test's places and runs the real one)
printf '#!/bin/sh\nRUDOLF_TEST_SYS=%s RUDOLF_TEST_RUN=%s RUDOLF_TEST_LIB=%s exec sh %s "$@"\n' $S $T/run $T/lib $H > $T/hlib/pads; chmod 755 $T/hlib/pads
gcc -O2 -Wall -Werror -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/devices $SYS/rudolf-devices.c || { echo "FAIL build (helper)"; exit 1; }; chmod 700 $T/root/devices
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/api $HERE/fixtures/usbholdapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
DV=$T/root/devices
ok "helper: pads json" $(has "$($DV pads json)" '"id":"event5"')
ok "helper: pads led event7... of a pad that went: not a controller (2)" $($DV pads led event7 1 >/dev/null 2>&1; [ $? = 2 ] && echo 1 || echo 0)
for bad in "pads json x" "pads led" "pads led event5" "pads led event5 9" "pads led event5 12" "pads led ../event5 1" "pads led event5;id 1" "pads led event12345 1" "pads led event5 1 x" "pads nonsense"; do
	ok "helper refuses: $bad" $($DV $bad >/dev/null 2>&1; [ $? = 2 ] && echo 1); done
ok "helper: refusals said in the health log (Security)" $(has "$(cat $T/health.log)" "the devices helper refused a controller's lights")
api() { $T/api $T/desk "$@"; }
o=$(api "GET pads/list"); ok "GET pads/list: 200, the controllers" $(has "$o" ' 200 ')$(has "$o" '"id":"event5"')$(has "$o" '"id":"event13"')
ok "... no keyboard in it" $(eq "$(has "$o" '"id":"event1"')" 0)
o=$(api "POST pads/led?dev=event5&player=2"); ok "POST pads/led?dev=event5&player=2: set, its lights as player 2" $(has "$o" ' 200 ')$(has "$o" 'set')$(eq "$(lv in_event5:white:player-1 in_event5:white:player-2 in_event5:white:player-3 in_event5:white:player-4 in_event5:white:player-5)" 01010)
o=$(api "POST pads/led?dev=event1&player=1"); ok "POST pads/led for a keyboard: 400, its light untouched" $(has "$o" ' 400 ')$(eq "$(lv input3::capslock)" 9)
o=$(api "POST pads/led?dev=../event5&player=1" "POST pads/led?dev=event5&player=9" "POST pads/led?dev=event5" "GET pads/led?dev=event5&player=1" "POST pads/list" "GET pads/what")
ok "bad requests refused (400, 400, 400, GET 405, POST 405, 404)" $(eq "$(echo "$o" | sed -n 's/^HTTP\/1.[01] \([0-9]*\).*/\1/p' | tr '\n' ' ')" "400 400 400 405 405 404 ")
fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
