#!/bin/sh
# docs/plan-1.6.4.md Part 28, item 1a: who may open a controller, with the real udev and the kernel's own HID drivers.
# Made-up HID devices through uhid (a pad, a keyboard, a mouse, a FIDO security key, a pad and keyboard in one, and a
# PlayStation-style pad's numbers, which its own driver takes); a listener on udev's netlink group (as Chromium's and
# libmanette's are) looks at each node the moment udev announces it:
#   1. a pad's event node and hidraw node are already the devices' group's (1000, 0660) when the listener hears of them
#      (before 1.6.4, joyperm ran in the background and libmanette's one look came too early);
#   2. a keyboard's and a mouse's: event nodes root's and the group 960's, rudolf-display's own user (0640; 1.6.5 Part 8), hidraw root's (0600); a pad that is also a keyboard: its hidraw
#      root's, and no node of it that types is group 1000's;
#   3. a FIDO key's hidraw is group 1000's (Chromium's WebAuthn and Debian's programs);
#   4. a PlayStation-style pad's hidraw, made by its driver before its input devices, is group 1000's (its numbers);
#      skipped where this kernel has no hid-playstation;
#   5. afterwards, no hidraw node of this machine is group 1000's unless joyperm calls it a pad's or a key's.
# It installs joyperm and the rules' input and hidraw lines into this machine's udev, so it runs only on a throw-away
# machine (GitHub's runner: pads-check.yml), as root, with RUDOLF_PADS_HOST=1.   sudo RUDOLF_PADS_HOST=1 sh pads164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys/root
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1500)"; F=$((F+1)); fi; }
[ "$RUDOLF_PADS_HOST" = 1 ] && [ "$(id -u)" = 0 ] && command -v udevadm >/dev/null || { echo "SKIP: needs root, udev and RUDOLF_PADS_HOST=1 (a throw-away machine)"; exit 0; }
modprobe uhid 2>/dev/null; [ -e /dev/uhid ] || { echo "FAIL no /dev/uhid"; exit 1; }
T=$(mktemp -d /tmp/pads164.XXXXXX)
RT=/etc/udev/rules.d/90-rudolf-pads-test.rules
trap 'rm -rf $T; rm -f $RT; udevadm control --reload' EXIT
install -D -m 755 $SYS/usr/lib/rudolf/joyperm /usr/lib/rudolf/joyperm
grep -E '^(SUBSYSTEM=="input"|KERNEL=="hidraw)' $SYS/usr/lib/udev/rules.d/90-rudolf.rules | grep -v 'udev-run' > $RT
cat $RT; udevadm control --reload
python3 $HERE/pads164.py mon 40 $T/seen.json & MON=$!
for i in $(seq 50); do [ -e $T/seen.json.ready ] && break; timeout 0.1 tail -f /dev/null; done
P=; for k in pad keyboard mouse fido padkbd known; do python3 $HERE/pads164.py uhid $k 12 & P="$P $!"; timeout 1 tail -f /dev/null; done
timeout 14 tail -f /dev/null
# 5: while they are still here, every hidraw node that is group 1000's
bad=; for h in /dev/hidraw*; do [ -e "$h" ] || continue; [ "$(stat -c %g "$h")" = 1000 ] || continue
	/usr/lib/rudolf/joyperm hidraw ${h##*/} >/dev/null || bad="$bad $h($(sed -n 's/^HID_NAME=//p' /sys/class/hidraw/${h##*/}/device/uevent))"; done
wait $P 2>/dev/null; kill $MON 2>/dev/null; wait $MON 2>/dev/null
S=$T/seen.json; cat $S; echo
q() { python3 -c "import json,sys; s=json.load(open('$S')); print(' '.join(sorted(set($1))))"; }
# what each made-up device's nodes were at the moment udev announced them ("add" only)
ev() { q "'%s:%s' % (x['gid'], x['mode']) for x in s if x['action'] == 'add' and (x['name'] + ' ').startswith('Rudolf test $1 ') and x['node'].startswith('/dev/input/event')$2"; }
hr() { q "'%s:%s' % (x['gid'], x['mode']) for x in s if x['action'] == 'add' and (x['name'] + ' ').startswith('Rudolf test $1 ') and x['node'].startswith('/dev/hidraw')"; }
ok "1. a pad's event node: the devices' group's (1000, 0660) when udev announces it" "$([ "$(ev pad)" = 1000:660 ] && echo 1)" "$(ev pad)"
ok "...its hidraw node too (its input device is a controller)" "$([ "$(hr pad)" = 1000:660 ] && echo 1)" "$(hr pad)"
ok "2. a keyboard: its event node rudolf-display's to read (group 960, 0640), its hidraw root's (0600)" "$([ "$(ev keyboard)" = 960:640 ] && [ "$(hr keyboard)" = 0:600 ] && echo 1)" "$(ev keyboard) / $(hr keyboard)"
ok "...a mouse likewise" "$([ "$(ev mouse)" = 960:640 ] && [ "$(hr mouse)" = 0:600 ] && echo 1)" "$(ev mouse) / $(hr mouse)"
ok "...a pad that is also a keyboard: its hidraw root's; none of its nodes that types is group 1000's" "$([ "$(hr padkbd)" = 0:600 ] && [ -z "$(ev padkbd " and x['kbd'] and x['gid'] not in (0, 960)")" ] && [ -n "$(ev padkbd)" ] && echo 1)" "$(hr padkbd) / $(ev padkbd) / typing at 1000: $(ev padkbd " and x['kbd'] and x['gid'] not in (0, 960)")"
ok "3. a FIDO security key's hidraw: the devices' group's" "$([ "$(hr fido)" = 1000:660 ] && echo 1)" "$(hr fido)"
k=$(q "'%s:%s' % (x['gid'], x['mode']) for x in s if x['action'] == 'add' and x['node'].startswith('/dev/hidraw') and x['name'] in ('Rudolf test known', 'Sony Interactive Entertainment DualSense Wireless Controller')")
if [ -n "$k" ]; then ok "4. a PlayStation-style pad's hidraw, before its driver's input devices: the devices' group's (by its numbers)" "$([ "$k" = 1000:660 ] && echo 1)" "$k"
else echo "SKIP 4: this kernel's own driver for the PlayStation-style pad made no hidraw node for it"; fi
ok "5. no hidraw node of this machine is group 1000's unless it is a pad's or a security key's" "$([ -z "$bad" ] && echo 1)" "$bad"
echo "$((N-F))/$N passed"; [ $F = 0 ]
