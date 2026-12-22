#!/bin/sh
# 1.5.4: joyperm gives game controllers to the desktop user and leaves keyboards, mice and touchpads alone, from the
# key bitmaps real devices report (/sys/class/input/eventN/device/capabilities/key). A stand-in /sys and /dev.
HERE=$(cd "$(dirname "$0")" && pwd); J=$HERE/../../sys/root/usr/lib/rudolf/joyperm
T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
export RUDOLF_TEST_SYS=$T/sys RUDOLF_TEST_DEV=$T/dev; mkdir -p $T/dev/input
dev() { mkdir -p $T/sys/class/input/$1/device/capabilities; echo "$2" > $T/sys/class/input/$1/device/capabilities/key; touch $T/dev/input/$1; chmod 640 $T/dev/input/$1; }
dev event1 "1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe"     # a laptop keyboard
dev event2 "1f0000 0 0 0 0"                                                     # a mouse
dev event3 "e520 10000 0 0 0 0"                                                 # a touchpad
dev event4 "7cdb000000000000 0 0 0 0"                                           # an Xbox controller (xpad)
dev event5 "3fff000000000000 0 0 0 0"                                           # a DualSense (hid-playstation)
dev event6 "ff00000000 0 0 0 0 0 0 7fdb000000000000 0 0 0 0"                    # a Switch Pro controller with extra triggers
dev event7 "ffffffff 0 0 0 0 0 0 0 0 0 0 0"                                     # a dance mat: extra triggers only (0x2c0-)
dev event8 "10000000000 0 0 0 0"                                                # a joystick: BTN_TRIGGER (0x120) only
dev event9 "0"                                                                  # a sensor with no keys
dev event11 "7cdb000000000000 0 0 0 fffffffffffffffe"                           # 1.6.4: a keyboard that is also a gamepad
for c in "event1:1:keyboard" "event2:1:mouse" "event3:1:touchpad" "event4:0:Xbox controller" "event5:0:DualSense" \
         "event6:0:Switch Pro controller" "event7:0:extra triggers only" "event8:0:joystick" "event9:1:no keys" \
         "event11:1:a keyboard with gamepad buttons (it types, so it is no controller's)"; do
	e=${c%%:*}; r=${c#*:}; want=${r%%:*}; what=${r#*:}
	sh $J check $e; got=$?; [ $got != 0 ] && got=1
	ok "$what: $( [ $want = 0 ] && echo a controller || echo not a controller)" "$([ $got = $want ] && echo 1)" "exit $got"
done
id -u | grep -qx 0 && {
	MDEV=input/event4 ACTION=add sh $J; MDEV=event1 ACTION=add sh $J
	ok "mdev: the controller is the desktop user's (group 1000, 660)" "$([ "$(stat -c %g:%a $T/dev/input/event4)" = 1000:660 ] && echo 1)" "$(stat -c %g:%a $T/dev/input/event4)"
	ok "mdev: the keyboard stays root's" "$([ "$(stat -c %g:%a $T/dev/input/event1)" = 0:640 ] && echo 1)" "$(stat -c %g:%a $T/dev/input/event1)"
}
MDEV=input/event10 ACTION=add sh $J; ok "a device that has gone: nothing happens" "$([ $? = 0 ] && echo 1)"
# 1.6.4 (docs/plan-1.6.4.md Part 28, item 1a): raw HID devices. hid DIR HID_ID DESCRIPTOR-HEX [INPUT-KEYS...]
hid() { n=$1; d=$T/sys/class/hidraw/$n/device; mkdir -p $d; echo "HID_ID=$2" > $d/uevent; for b in $(echo $3 | sed 's/\(..\)/\1 /g'); do printf "\\$(printf %o 0x$b)"; done > $d/report_descriptor
	shift 3; i=0; for k in "$@"; do mkdir -p $d/input/input$i/capabilities; echo "$k" > $d/input/input$i/capabilities/key; i=$((i+1)); done
	touch $T/dev/$n; chmod 600 $T/dev/$n; }
GP=05010905a101; KB=05010906a101; MS=05010902a101; FI=06d0f10901a101
hid hidraw0 0003:00001209:00000C2A $GP "3fff000000000000 0 0 0 0"                  # a generic USB pad, hid-generic (input first)
hid hidraw1 0003:0000054C:00000CE6 $GP                                            # a PlayStation-style pad, before hid-playstation's inputs
hid hidraw2 0005:0000057E:00002009 $GP                                            # a Switch-style pad over Bluetooth, before hid-nintendo's
hid hidraw3 0003:000028DE:00001142 0600ff0901a101                                 # a Steam-style wireless receiver's own interface
hid hidraw4 0003:0000046D:0000C52B $KB "1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe"   # a keyboard's receiver
hid hidraw5 0003:0000046D:0000C077 $MS "1f0000 0 0 0 0"                            # a mouse
hid hidraw6 0003:00001050:00000407 $FI                                            # a FIDO security key
hid hidraw7 0003:00001234:00005678 $GP "7cdb000000000000 0 0 0 0" "1000000000007 ff9f207ac14057ff febeffdfffefffff fffffffffffffffe"   # pad and keyboard in one
hid hidraw8 0006:0000054C:00000CE6 $GP                                            # a known pad's numbers on another bus (virtual): not trusted
hid hidraw9 0003:00001234:00005678 0600ff0901a101                                 # an unknown vendor's device with no input devices
hid hidraw10 0003:0000054C:00000CE6 $GP "3fff000000000000 0 0 0 0" "e520 10000 0 0 0 0" "0"   # the same pad later: gamepad, touchpad, motion
for c in "hidraw0:pad:a generic pad (its input device a controller)" "hidraw1:pad:a PlayStation-style pad before its driver's input devices (its numbers)" \
         "hidraw2:pad:a Switch-style pad over Bluetooth (its numbers)" "hidraw3:pad:a Steam-style receiver's own interface (its numbers)" \
         "hidraw4::a keyboard's receiver" "hidraw5::a mouse" "hidraw6:fido:a FIDO security key (usage page 0xF1D0)" \
         "hidraw7::a device that is a pad and a keyboard" "hidraw8::a known pad's numbers on a virtual bus" "hidraw9::an unknown device without input devices" \
         "hidraw10:pad:a PlayStation-style pad with its touchpad and motion sensors"; do
	n=${c%%:*}; r=${c#*:}; want=${r%%:*}; what=${r#*:}
	got=$(sh $J hidraw $n); u=$(sh $J udev $n)
	ok "hidraw: $what: ${want:-root's}" "$([ "$got" = "$want" ] && [ "$u" = "$([ -n "$want" ] && echo RUDOLF_HIDRAW=$want)" ] && echo 1)" "got '$got', udev '$u'"
done
got=$(ID_FIDO_TOKEN=1 sh $J udev hidraw9); ok "hidraw: udev's own fido_id (ID_FIDO_TOKEN=1) counts" "$([ "$got" = RUDOLF_HIDRAW=fido ] && echo 1)" "$got"
ok "udev: a controller's event node: RUDOLF_PAD=1; a keyboard's, a mouse's, the keyboard-gamepad's: nothing" "$([ "$(sh $J udev event4)" = RUDOLF_PAD=1 ] && [ -z "$(sh $J udev event1)$(sh $J udev event2)$(sh $J udev event11)" ] && echo 1)"
ok "udev: anything else (a name it does not know, a device gone): nothing, and success" "$(o=$(sh $J udev mouse0; sh $J udev hidraw99; sh $J udev event99); [ -z "$o" ] && sh $J udev event99 && echo 1)"
id -u | grep -qx 0 && {
	MDEV=hidraw0 ACTION=add sh $J; MDEV=hidraw4 ACTION=add sh $J; MDEV=hidraw6 ACTION=add sh $J
	ok "mdev: a pad's and a security key's hidraw are the desktop user's (1000, 660); a keyboard's stays root's (600)" "$([ "$(stat -c %g:%a $T/dev/hidraw0)$(stat -c %g:%a $T/dev/hidraw6)$(stat -c %g:%a $T/dev/hidraw4)" = 1000:6601000:6600:600 ] && echo 1)" "$(stat -c %n=%g:%a $T/dev/hidraw0 $T/dev/hidraw6 $T/dev/hidraw4)"
}
ok "mdev.conf: hidraw root's (0600) and joyperm run for it; no hidraw line gives group 1000" "$(grep -q '^hidraw\.\* 0:0 600 \*/usr/lib/rudolf/joyperm$' $HERE/../../sys/root/etc/mdev.conf && ! grep -q '^hidraw.* 0:1000' $HERE/../../sys/root/etc/mdev.conf && echo 1)"
R=$HERE/../../sys/root/usr/lib/udev/rules.d/90-rudolf.rules
ok "90-rudolf.rules: joyperm asked at once (IMPORT{program}), never in the background; hidraw root's unless joyperm says pad or fido" "$(grep -q 'IMPORT{program}="/usr/lib/rudolf/joyperm udev %k"' $R && ! grep -q 'udev-run /usr/lib/rudolf/joyperm' $R && grep -q '^KERNEL=="hidraw\[0-9\]\*", GROUP="0", MODE="0600"$' $R && grep -q 'ENV{RUDOLF_HIDRAW}=="pad|fido", GROUP="1000", MODE="0660"' $R && [ "$(grep -c 'hidraw.*GROUP="1000"' $R)" = 1 ] && echo 1)"
ok "mdev.conf runs it for event devices, before the rule for other input devices" "$(awk '/joyperm/{a=NR} /^input\/\.\* /{b=NR} END{print (a && b && a<b)?1:0}' $HERE/../../sys/root/etc/mdev.conf)"
# 1.6.4 (docs/plan-1.6.4.md Part 28, item 1b): joydev is on (Chromium reads a pad through /dev/input/jsN): a pad's jsN is given as
# its event node is, a keyboard-gamepad's is not (jsN/device is the same input device as eventN/device)
dev js0 "7cdb000000000000 0 0 0 0"; dev js1 "7cdb000000000000 0 0 0 fffffffffffffffe"
ok "udev: a controller's joystick node (js0): RUDOLF_PAD=1; the keyboard-gamepad's (js1): nothing" "$([ "$(sh $J udev js0)" = RUDOLF_PAD=1 ] && [ -z "$(sh $J udev js1)" ] && echo 1)" "$(sh $J udev js0)/$(sh $J udev js1)"
id -u | grep -qx 0 && {
	MDEV=input/js0 ACTION=add sh $J; MDEV=input/js1 ACTION=add sh $J
	ok "mdev: the controller's js0 is the desktop user's (1000, 660), the keyboard-gamepad's js1 stays root's (640)" "$([ "$(stat -c %g:%a $T/dev/input/js0)/$(stat -c %g:%a $T/dev/input/js1)" = 1000:660/0:640 ] && echo 1)" "$(stat -c %g:%a $T/dev/input/js0)/$(stat -c %g:%a $T/dev/input/js1)"
}
echo "$((N-F))/$N passed"; [ $F = 0 ]
