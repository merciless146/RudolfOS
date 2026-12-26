#!/bin/sh
# 1.6.5: devices a program makes up (/dev/uinput, open to the signed-in account for Steam Input's controllers) are not somebody at the
# keyboard: rudolf-display takes no typing, pointing, power button, lid or Ctrl+Alt+Del from them; their media keys work (a Bluetooth
# headset's buttons come this way), a made-up controller still counts as input, and a HID keyboard made by root's /dev/uhid (as a
# Bluetooth LE one is) types, also with 40 made-up devices there. The same is first done with the check taken out of rudolf-display, so
# that a test that could see nothing fails. Also: the framebuffer and the software display's picture of the screen are root's alone.
# Needs root, uinput and uhid, Xvfb, xinput, gcc, X headers: a throw-away machine (GitHub's runner: madeup-check.yml).
#   sudo RUDOLF_MADEUP_HOST=1 sh madeup165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
if [ -z "$MADEUP_INNER" ]; then
	R=$SYS/root; U=$R/usr/lib/udev/rules.d/90-rudolf.rules; M=$R/etc/mdev.conf
	grep -q '^KERNEL=="fb\[0-9\]\*", GROUP="0", MODE="0600"' $U && ! grep -v '^#' $U | grep -q 'fb0'; ok "the framebuffer is root's alone (udev)" $?
	grep -qxF 'fb[0-9]+ 0:0 600' $M && ! grep -q '^fb0' $M; ok "...and mdev's" $?
	L=$(grep -n '^[^#]*mkdir -p /run/xvfb; chmod 700 /run/xvfb' $R/usr/lib/rudolf/session | cut -d: -f1); X=$(grep -n '^[^#]*Xvfb :0 .*-fbdir /run/xvfb' $R/usr/lib/rudolf/session | cut -d: -f1)
	[ -n "$L" ] && [ -n "$X" ] && [ "$L" -lt "$X" ]; ok "the software display's folder is root's alone before it starts" $? "$L $X"
	grep -q '^echo 16 > /proc/sys/kernel/sysrq' $R/sbin/rudolf-init; ok "the kernel's own SysRq keys only save the disks" $?
	[ "$RUDOLF_MADEUP_HOST" = 1 ] && [ "$(id -u)" = 0 ] || { echo "SKIP the devices: needs root and RUDOLF_MADEUP_HOST=1 (a throw-away machine)"; echo "$((N-F))/$N passed"; [ $F = 0 ]; exit; }
	MADEUP_INNER=1 unshare -m sh "$0"; I=$?; echo "$((N-F))/$N passed (settings)"; [ $F = 0 ] && [ $I = 0 ]; exit
fi
[ -e /dev/uinput ] && [ -e /dev/uhid ] || { echo "FAIL no /dev/uinput or /dev/uhid"; exit 1; }
T=$(mktemp -d); mkdir -p $T/run $T/lib /run/rudolf /usr/lib/rudolf; mount --bind $T/run /run/rudolf; mount --bind $T/lib /usr/lib/rudolf
for s in power hotkey desktop-priority desktop-safe; do printf '#!/bin/sh\necho "%s $*" >> %s/did\n' $s $T > $T/lib/$s; done
LIB=/usr/lib/x86_64-linux-gnu; cc() { gcc -O2 -w -o $1 $2 -I$SYS -lX11 $LIB/libXtst.so.6 $LIB/libXfixes.so.3 $LIB/libXrandr.so.2 -lm; }
sed 's|return strstr(t, "/devices/virtual/input/") != NULL;|return 0;|' $SYS/rudolf-display.c > $T/without.c
cmp -s $T/without.c $SYS/rudolf-display.c && { echo "FAIL the check to take out was not found"; exit 1; }
cc $T/without $T/without.c && cc $T/with $SYS/rudolf-display.c || { echo "FAIL build"; exit 1; }
export DISPLAY=:78; XV=; RD=; XI=; trap 'kill $RD $XI $XV 2>/dev/null; rm -rf $T' EXIT
Xvfb :78 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
for i in $(seq 50); do [ -e /tmp/.X11-unix/X78 ] && break; timeout 0.1 tail -f /dev/null; done
start() { echo desktop > /run/rudolf/wm; $T/$1 --input > $T/rd.log 2>&1 & RD=$!; stdbuf -oL xinput test-xi2 --root >> $T/x 2>/dev/null & XI=$!; timeout 1 tail -f /dev/null; }
stop() { kill $RD $XI; wait $RD $XI 2>/dev/null; }
do_() { : > $T/did; : > $T/x; rm -f /run/rudolf/display/input-ms; python3 $HERE/madeup165.py "$@" || echo "madeup165.py $1 failed"; cat $T/did; grep -aoE 'Raw(KeyPress|ButtonPress|Motion)' $T/x | sort | uniq -c; [ -s /run/rudolf/input-ms ] && echo counted; }
has() { echo "$o" | grep -q "$1"; }
quiet() { [ -z "$o" ]; }
start without; echo "- without the check:"
o=$(do_ keys); has RawKeyPress && has desktop-priority; ok "a made-up keyboard types, and opens Task Manager (Ctrl+Shift+Esc, taken where Ctrl+Alt+Del is)" $? "$o"
o=$(do_ power); has 'power button'; ok "a made-up power button is pressed" $? "$o"
o=$(do_ lid); has 'power lid closed'; ok "a made-up lid shuts" $? "$o"
o=$(do_ mouse); has RawMotion && has RawButtonPress; ok "a made-up mouse moves and clicks" $? "$o"
stop; start with; echo "- with it:"
for k in keys power lid mouse touch; do o=$(do_ $k); quiet; ok "made-up $k: nothing happens" $? "$o"; done
o=$(do_ media); has 'hotkey volume up' && has RawKeyPress; ok "a made-up headset's volume and play keys work" $? "$o"
o=$(do_ pad); has counted && ! has Raw && ! has power; ok "a made-up controller counts as input, and types and presses nothing" $? "$o"
o=$(do_ hid); has RawKeyPress && has counted; ok "a HID keyboard (as a Bluetooth LE one) types" $? "$o"
python3 $HERE/madeup165.py many 14 & MP=$!; timeout 5 tail -f /dev/null; o=$(do_ hid); has RawKeyPress; ok "...also plugged in after 40 made-up devices" $? "$o"; wait $MP
kill -0 $RD; ok "rudolf-display kept running" $? "$(cat $T/rd.log)"
echo "$((N-F))/$N passed (devices)"; [ $F = 0 ]
