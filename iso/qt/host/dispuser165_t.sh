#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 8, items 1 and 4): rudolf-display is not root. Started by the session's own functions on an X server
# with authorization, as the user rdisplay:
#   A  the user, the device rules, who is in its group (nobody)
#   B  who it is (/proc/PID/status), what is open in it; the window manager works; its files, rudolfd's reading of them, the old names
#   C  taken over (fixtures/disptaken165.h runs in its place): nothing of root's or an account's is reached, and what it leaves in its
#      folder is not followed; the next start clears it and ends what it left running
#   D  the keys: rudolfd's own listener: the twelve commands from rdisplay, nothing from anybody else, nothing else, not without end
#   E  each right taken away in turn before the first desktop: as root, said in the health log, and it works; after that never as root,
#      whatever happens to it
#   F  hostile windows (fixtures/hostwin165.c) against a build with the address sanitizer
#   H  (item 2) its fence: up, both walls; taken over behind it (disptaken165.h, disp_fenced): nothing but its own work is left; a day's work
#      with nothing refused, then with each entry of the fence's lists taken out in turn: noticed each time, so none is there for nothing;
#      the switch; a kernel without one of the walls; /dev/input made anew
#   G  (DISPUSER_HOST=1: a throw-away machine with /dev/uhid) a real keyboard plugged in, before and later
# Needs root, Xvfb, xinput, strace, python3, gcc and the X headers. Private folders (a mount namespace); stops only what it started.
#   sudo sh dispuser165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; SES=$SYS/root/usr/lib/rudolf/session
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -n "$DU_INNER" ] || exec env DU_INNER=1 unshare -m sh "$0"
command -v Xvfb >/dev/null && command -v xinput >/dev/null || { echo "FAIL needs Xvfb and xinput"; exit 1; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
nap() { timeout "$1" tail -f /dev/null; }
w8() { k=0; while [ $k -lt ${2:-60} ]; do eval "$1" && return 0; nap 0.1; k=$((k+1)); done; return 1; }
# ---- A. the rules
R=$SYS/root; U=$R/usr/lib/udev/rules.d/90-rudolf.rules
A=$(mktemp -d); mkdir -p $A/etc; printf 'root:x:0:0::/:/bin/sh\n' > $A/etc/passwd; printf 'root:x:0:\ninput:x:101:\n' > $A/etc/group
o=$(sh $HERE/../../systools/adddisplay.sh $A && sh $HERE/../../systools/adddisplay.sh $A && cat $A/etc/passwd $A/etc/group); [ "$(echo "$o" | grep -c '^rdisplay:')" = 2 ] && echo "$o" | grep -qx 'rdisplay:x:960:960:The display (rudolf-display):/nonexistent:/bin/false' && echo "$o" | grep -qx 'rdisplay:x:960:'; ok "A1. the user: no home, no shell, a group of its own with nobody in it; added once" $? "$o"
sed -i 's/^rdisplay:x:960:$/rdisplay:x:960:acct1001/' $A/etc/group; ! sh $HERE/../../systools/adddisplay.sh $A >/dev/null; ok "A2. ...a system with somebody in that group is not built" $?
grep -q 'adddisplay.sh' $HERE/../../systools/ci_release.sh && grep -q 'adddisplay.sh' $HERE/../../mkrootfs.sh; ok "A3. ...both builds add it" $?
a=$(grep -n '^SUBSYSTEM=="input", GROUP="0", MODE="0640"$' $U | cut -d: -f1); b=$(grep -n '^SUBSYSTEM=="input", KERNEL=="event\[0-9\]\*", GROUP="960"$' $U | cut -d: -f1); c=$(grep -n 'ENV{RUDOLF_PAD}=="1", GROUP="1000", MODE="0660"$' $U | cut -d: -f1); d=$(grep -n 'ENV{RUDOLF_PAD}=="1", OWNER="960"$' $U | cut -d: -f1)
[ -n "$a" ] && [ "$a" -lt "$b" ] && [ "$b" -lt "$c" ] && [ "$c" -lt "$d" ]; ok "A4. udev: every keyboard, mouse and touchscreen the group 960's; then a controller the accounts' group's, 960 its owner" $? "$a $b $c $d"
! grep -v '^#' $U | grep -E 'SUBSYSTEM=="input"' | grep -qE 'GROUP="(101|44)"'; ok "A5. ...never the groups input (101) or video (44), which every account is in" $?
grep -qx 'input/event\[0-9\]+ 0:960 640 \*/usr/lib/rudolf/joyperm' $R/etc/mdev.conf; ok "A6. ...the same without udev (mdev.conf)" $?
! sed -n 's/^static const char \*const AU_GROUPS.*{\(.*\)}.*/\1/p' $SYS/rudolfd-users.inc | grep -q rdisplay; ok "A7. no account is put in it (rudolfd's AU_GROUPS)" $?
rm -rf $A
# ---- a stand-in system: private /run, /persist, /home, /dev/input, /etc/passwd and group, /usr/lib/rudolf
mkdir -p /persist /home /usr/lib/rudolf /dev/input
mount -t tmpfs -o mode=0755 none /run; T=/run/t; mkdir -p $T/bin $T/iso /run/rudolf/inhibit; mount --bind "$HERE/../.." $T/iso; cd $T; HERE=$T/iso/qt/host; SYS=$T/iso/sys; SES=$SYS/root/usr/lib/rudolf/session   # (the sources may be in /home)
for m in /persist /home /usr/lib/rudolf; do mount -t tmpfs -o mode=0755 none $m; done
chmod 1733 /run/rudolf/inhibit
cp /etc/passwd $T/passwd; cp /etc/group $T/group; sed -i '/^rdisplay:/d; /^rudolf:/d; /^acct1001:/d' $T/passwd $T/group
echo 'rudolf:x:1000:1000::/:/bin/sh' >> $T/passwd; echo 'acct1001:x:1001:1001::/:/bin/sh' >> $T/passwd; cp $T/passwd $T/passwd.without
echo 'rdisplay:x:960:960::/nonexistent:/bin/false' >> $T/passwd; echo 'rdisplay:x:960:' >> $T/group; cp $T/passwd $T/passwd.with
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
[ "$DISPUSER_HOST" = 1 ] && { mkdir -p $T/real; mount --bind /dev/input $T/real; }
mount -t tmpfs -o mode=0755 none /dev/input; mknod /dev/input/event0 c 1 3; chmod 640 /dev/input/event0; mknod /dev/input/event1 c 1 3; chown 0:1000 /dev/input/event1; chmod 660 /dev/input/event1
for s in hotkey power desktop-priority desktop-safe; do printf '#!/bin/sh\necho "%s $* $(id -u)" >> /run/did\n' $s > /usr/lib/rudolf/$s; done
printf '#!/bin/sh\necho "$*" >> /run/health\n' > $T/bin/rudolfd; chmod 755 $T/bin/rudolfd
mkdir -p /persist/accounts /home/acct1001; echo s > /persist/secret; echo s > /home/acct1001/secret; chmod 700 /persist /persist/accounts /home/acct1001; chown 1001 /home/acct1001; echo t > /run/rudolf/token; chmod 600 /run/rudolf/token; echo log > /run/rudolf/session.log
printf 'int geteuid(void),setuid(int);int main(){return setuid(0)==0&&geteuid()==0?0:1;}' > $T/suid.c; gcc -w -o /run/suid $T/suid.c; chmod 4755 /run/suid; mount -o remount,suid /run
L=/usr/lib/$(gcc -print-multiarch); cc() { o=$1; shift; gcc -O1 -w -o $o "$@" -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm; }
cc $T/bin/rudolf-display $SYS/rudolf-display.c || { echo "FAIL build"; exit 1; }
# (taken over just after it became the user: where its real work begins)
sed 's|^int main(int argc|#include "'$HERE'/fixtures/disptaken165.h"\n&|; s|^	/\* (a word it does not know, or one without|	if (geteuid() == 960) disp_taken();\n&|' $SYS/rudolf-display.c > $T/taken.c; grep -q 'geteuid() == 960) disp_taken' $T/taken.c || { echo "FAIL the place to take over was not found"; exit 1; }
cc $T/taken $T/taken.c || { echo "FAIL build (taken over)"; exit 1; }
gcc -O1 -w -o $T/keys $HERE/fixtures/dispkeys165.c -lz || { echo "FAIL build (rudolfd's keys)"; exit 1; }
gcc -O2 -o $T/xc $HERE/fixtures/xwmclient.c -lX11 && gcc -O1 -w -fsanitize=address,undefined -fno-sanitize-recover=undefined -o $T/asan $SYS/rudolf-display.c -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm && gcc -O1 -w -o $T/hostwin $HERE/fixtures/hostwin165.c -lX11 || { echo "FAIL build (clients)"; exit 1; }
PATH=$T/bin:$PATH; export DISPLAY=:74 XAUTHORITY=/run/rudolf/xauth; LEFT=; DISP=
trap 'kill -9 $DISP $LEFT 2>/dev/null; umount -l /etc/passwd /etc/group 2>/dev/null' EXIT
rudolf-display --xcookie /run/rudolf/xauth
Xvfb :74 -screen 0 1280x800x24 -nolisten tcp -auth /run/rudolf/xauth -noreset +extension XTEST >/dev/null 2>&1 & LEFT="$LEFT $!"; w8 'rudolf-display --xsize >/dev/null 2>&1' 100
{ sed -n '/^x_allow() {$/,/^}$/p; /^DISPAS=""/p; /^disp_start() {$/,/^}$/p; /^disp_as_root() {/,/^}$/p; /^disp_fence() {$/,/^}$/p; /^disp_settle() {$/,/^}$/p; /^disp_keep() {$/,/^}$/p' $SES; } > $T/fns.sh; XAUTH="-auth x"; XAUTHF=/run/rudolf/xauth; . $T/fns.sh
x_allow > $T/xa; [ ! -s $T/xa ]; ok "B1. the display is given to rdisplay beside root and the desktop's user" $? "$(cat $T/xa)"
DISPARGS=--input; new() { DISPAS=; DISPN=; DISPSAID=; : > /run/health; : > /run/did; disp_start; disp_settle > $T/settle 2>&1; }
st() { sed -n "s/^$1:[[:space:]]*//p" /proc/$DISP/status | tr '\t' ' '; }
isuser() { [ "$(st Uid)" = "960 960 960 960" ] && [ "$(st Gid)" = "960 960 960 960" ] && [ -z "$(st Groups | tr -d ' ')" ] && [ "$(st NoNewPrivs)" = 1 ] && [ "$(cat /proc/$DISP/status | grep -c '^Cap[A-Z][a-z]*:	0*$')" = 5 ]; }
work() { $T/xc app > $T/app.log 2>&1 & AP=$!; w8 '[ -s $T/app.log ] && grep -q "$(sed -n "s/^id 0x//p" $T/app.log | head -1)" /run/rudolf/display/windows 2>/dev/null'; WR=$?; kill $AP; wait $AP 2>/dev/null; return $WR; }
# ---- B. as it is started
new; isuser; ok "B2. rudolf-display is rdisplay: that user and group alone, no capability in any set, no new privileges" $? "$(grep -E 'Uid|Gid|Groups|Cap|NoNew' /proc/$DISP/status) $(cat $T/settle)"
[ "$DISPAS" = user ] && [ ! -s /run/health ] && ! grep -q "as root" $T/settle && grep -q "rudolf-display: monitors" $T/settle; ok "B3. ...the session settles on that at once, nothing in the health log, its first words in the session's" $? "$DISPAS $(cat /run/health $T/settle)"
[ "$(tr '\0' ' ' < /proc/$DISP/cmdline)" = "rudolf-display --user --input " ] && [ "$(cat /proc/$DISP/comm)" = rudolf-display ]; ok "B4. its name is still its first argument (BusyBox's pgrep and pkill find it by that)" $?
work; ok "B5. it is the window manager: a new app window is managed and in its list" $? "$(cat $T/app.log /run/rudolf/display/windows /run/rudolf/display/log 2>&1)"
[ "$(stat -c '%U %a' /run/rudolf/display)" = "rdisplay 755" ] && [ "$(stat -c '%u:%g %a' /dev/input/event0 /dev/input/event1 /run/rudolf/inhibit | tr '\n' ' ')" = "0:960 640 960:1000 660 0:960 1773 " ]; ok "B6. what it is given: its folder, the input devices (a controller as its owner), the list of the apps that hold the screen on" $? "$(stat -c '%u:%g %a %n' /run/rudolf/display /dev/input/* /run/rudolf/inhibit)"
o=$(for n in inputs input-ms lid-switch screen-off monitors windows winprog wm wmask desktop-window-gone; do readlink /run/rudolf/$n; done | tr '\n' ' '); [ "$(echo $o | wc -w)" = 10 ] && [ -z "$(echo "$o" | tr ' ' '\n' | grep -v '^display/')" ] && [ -s /run/rudolf/monitors ]; ok "B7. the names before 1.6.5 are links into it" $? "$o"
rudolf-display --read monitors | grep -q '^{"key":"screen","monitors":\[{"name":"screen","x":0,"y":0,"w":1280,"h":800'; ok "B8. root's scripts read it (--read monitors)" $? "$(rudolf-display --read monitors)"
$T/xc app > $T/app.log 2>&1 & AP=$!; w8 'grep -q "^id" $T/app.log'; W=$(sed -n 's/^id 0x//p' $T/app.log | head -1)
w8 '[ "$($T/keys now)" = "win $W" ]'; ok "B9. what is shown, as rudolfd has it: the new window" $? "$($T/keys now) want win $W"
$T/keys put desktop; o=$($T/keys now); [ "$o" = desktop ]; ok "B10. ...the desktop asked for: so at once, before the window manager has done it" $? "$o"
w8 '[ "$(cat /run/rudolf/display/wm)" = desktop ] && [ "$(cat /run/rudolf/display/wm-seen)" = "$(stat -c %i /run/rudolf/wm-ask | sed "s/.*/x/" >/dev/null; cat /run/rudolf/display/wm-seen)" ]'; $T/keys put "win $W 10 50 400 300"; w8 'grep -q "^win $W 10 50" /run/rudolf/display/wm'; xwininfo -id 0x$W 2>/dev/null | grep -q 'Absolute upper-left X:  10'; ok "B11. ...the window at the place the desktop gives" $? "$(cat /run/rudolf/display/wm); $(xwininfo -id 0x$W | grep Absolute)"
echo "close $W" > /run/rudolf/wmcmd; w8 'grep -q -i delete $T/app.log || ! kill -0 $AP 2>/dev/null' 30; ok "B12. ...and closed when the desktop asks" $? "$(cat $T/app.log)"
kill $AP 2>/dev/null; wait $AP 2>/dev/null; w8 '[ "$($T/keys now)" = desktop ]'
! rudolf-display --xallow 2>/dev/null && ! rudolf-display --user 2>/dev/null && ! rudolf-display bogus 2>/dev/null && [ "$(stat -c %U /run/rudolf/display)" = rdisplay ] && isuser; ok "B14. root running it with words that mean nothing: refused, the folder and the running one left alone" $? "$(stat -c %U /run/rudolf/display)"
# started again: what was shown is kept
$T/xc app > $T/app.log 2>&1 & AP=$!; w8 'grep -q "^id" $T/app.log'; W=$(sed -n 's/^id 0x//p' $T/app.log | head -1); w8 '[ "$($T/keys now)" = "win $W" ]'; echo "close 1" > /run/rudolf/wmcmd; nap 0.5
D0=$DISP; kill $DISP; wait $DISP 2>/dev/null; disp_keep; w8 '[ -e /run/rudolf/display/ready ]'; isuser && [ "$($T/keys now)" = "win $W" ] && [ $DISP != $D0 ]; ok "B13. ended (System health's restart): started again as rdisplay, with the same window shown" $? "$($T/keys now) want $W"
kill $AP; wait $AP 2>/dev/null
# ---- D. the keys (before C: a working one)
$T/keys serve > $T/keys.log 2>&1 & KP=$!; LEFT="$LEFT $KP"; w8 '[ -S /run/rudolf/display-ask ]'
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups --no-new-privs "$@"; }
chmod 755 $T $T/keys; [ "$(stat -c '%u:%g %a' /run/rudolf/display-ask)" = "0:960 620" ]; ok "D1. rudolfd's socket: root's, open to rdisplay's group alone" $? "$(stat -c '%u:%g %a' /run/rudolf/display-ask)"
: > /run/did; for k in 1 2 3 4 5 6 7 8 9 10 11 12; do as 960 $T/keys ask $k > $T/o; done; w8 '[ $(wc -l < /run/did) = 12 ]'
o=$(sort /run/did | tr '\n' ','); [ "$o" = "desktop-priority on 0,desktop-safe keys 0,hotkey brightness down 0,hotkey brightness up 0,hotkey mic mute 0,hotkey volume down 0,hotkey volume mute 0,hotkey volume up 0,power apply 0,power button 0,power lid closed 0,power lid open 0," ]; ok "D2. rdisplay asks for the twelve: each done, as root" $? "$o"
grep -qx taskmgr /run/rudolf/events; ok "D3. ...Ctrl+Alt+Del's also tells the desktop to open Task Manager" $? "$(cat /run/rudolf/events 2>&1)"
nap 1.2; : > /run/did; : > /run/health; o="$(as 1000 $T/keys ask 1) $(as 1001 $T/keys ask 1) $(as 65534 $T/keys ask 1)"; o2=$($T/keys ask 1; setpriv --reuid 1001 --regid 960 --clear-groups $T/keys ask 1); nap 0.5; [ "$o" = "Permission denied Permission denied Permission denied" ] && [ ! -s /run/did ]; ok "D4. the desktop's user, an account and nobody cannot reach it; root, and an account given the group, reach it and are refused" $? "$o / $o2 / $(cat /run/did)"
for k in 0 13 200 255; do as 960 $T/keys ask $k >/dev/null; done; as 960 $T/keys ask 1 >/dev/null; nap 0.5; [ "$(cat /run/did)" = "hotkey volume up 0" ]; ok "D5. a number that is none of them: nothing, and the next one is answered" $? "$(cat /run/did)"
nap 1.2; : > /run/did; as 960 $T/keys ask 1 300 >/dev/null; nap 1; n=$(wc -l < /run/did); [ $n -ge 10 ] && [ $n -le 45 ]; ok "D6. 300 at once: at most 15 a second done ($n)" $?
nap 1; : > /run/did; pkill -9 -P $KP 2>/dev/null; w8 'as 960 $T/keys ask 2 >/dev/null; [ -s /run/did ]' 80; ok "D7. its listener ended: rudolfd starts another" $? "$(cat /run/did $T/keys.log)"
# ---- C. taken over
sh -c 'exec tail -f /dev/null' & V=$!; LEFT="$LEFT $V"; echo $V > /run/victim
rm -f /run/rudolf/display-ask.x; cp $T/bin/rudolf-display $T/good; kill $DISP; wait $DISP 2>/dev/null; cp $T/taken $T/bin/rudolf-display.n; mv $T/bin/rudolf-display.n $T/bin/rudolf-display; new
w8 'grep -qx done /run/rudolf/display/log'; o=$(cat /run/rudolf/display/log); [ "$(echo "$o" | grep -c '^no ')" -ge 15 ] && ! echo "$o" | grep -q '^CAN'; ok "C1. taken over, it reaches nothing of root's or an account's: $(echo "$o" | grep -c '^no ') ways tried" $? "$o"
kill -0 $V; ok "C2. ...and another's program runs on" $?
cp $T/good $T/bin/rudolf-display.n; mv $T/bin/rudolf-display.n $T/bin/rudolf-display
o=$(for f in windows wmask winprog input-ms inputs ../xauth; do timeout 3 $T/keys read $f || echo waited; done | tr '\n' ' '); [ "$o" = "refused refused refused refused refused refused " ]; ok "C3. what it left in its folder is not followed by rudolfd: a link to the X cookie, a pipe, 3 MB, a folder" $? "$o"
! timeout 3 rudolf-display --read windows >/dev/null && ! timeout 3 rudolf-display --read wmask > /dev/null; ok "C4. ...nor by root's scripts" $?
o=$(timeout 60 sh $SYS/root/usr/lib/rudolf/selftest 2>/dev/null | grep -a ' windows'); echo "$o" | grep -q '^SKIP windows'; ok "C4a. ...nor by the self-test, whose answer the desktop shows (a link to the X cookie as the list of windows)" $? "$o"
! rudolf-display --read monitors > $T/o; ok "C5. ...a list of monitors with a tag in it is not passed on to the desktop" $? "$(cat $T/o)"
o=$($T/keys now); [ "$o" = desktop ] || [ "$o" = "$(cat /run/rudolf/wm-ask 2>/dev/null)" ]; ok "C6. ...\"win 1; reboot\" as what is shown: not passed on" $? "$o"
K=$(for p in /proc/[0-9]*; do grep -q '^Uid:	960	' $p/status 2>/dev/null && echo ${p#/proc/}; done | tr '\n' ' '); D0=$DISP
: > /run/fight; nap 0.5   # (one of them now ends whatever its user runs, root's helper that comes to end them too: root ends it all the same)
kill -9 $DISP; wait $DISP 2>/dev/null; disp_keep; w8 '[ -e /run/rudolf/display/ready ]'
o=$(for p in $K; do [ $p = $D0 ] || { [ -e /proc/$p ] && ! grep -q '^State:	Z' /proc/$p/status && echo $p; }; done); [ "$(echo $K | wc -w)" -ge 2 ] && [ -z "$o" ] && isuser && [ -f /run/rudolf/display/windows -o ! -e /run/rudolf/display/windows ] && [ ! -p /run/rudolf/display/wmask ]; ok "C7. started again: the process it had left behind is ended, though it fights back ($K before), the folder is new" $? "$o; $(ls -la /run/rudolf/display)"
rm -f /run/fight
work; ok "C8. ...and the window manager works" $? "$(cat /run/rudolf/display/log)"
[ "$(cat /etc/passwd | md5sum)" = "$(md5sum < $T/passwd.with)" ] && [ "$(cat /run/rudolf/token)" = t ]; ok "C9. nothing of root's was changed" $?
# ---- E. each right taken away
root_() { [ "$DISPAS" = root ] && [ "$(st Uid)" = "0 0 0 0" ] && grep -q '^--health security the display (rudolf-display) could not run as its own user' /run/health; }
kill -9 $DISP; wait $DISP 2>/dev/null
cat $T/passwd.without > $T/passwd; read U0 _ < /proc/uptime; new; read U1 _ < /proc/uptime; root_ && [ $((${U1%.*} - ${U0%.*})) -le 1 ] && work; ok "E1. no such user: as root at once, said in the health log, and it works" $? "$DISPAS $(cat /run/health $T/settle)"
: > /run/did; [ -s /run/rudolf/display/monitors ] && [ "$(stat -c %u /run/rudolf/display)" = 0 ]; ok "E2. ...its folder root's then" $?
kill -9 $DISP; wait $DISP 2>/dev/null; cat $T/passwd.with > $T/passwd
# (Permission to use the display)
rudolf-display --xdeny rdisplay; new; root_ && work; ok "E3. the display not given to it: as root" $? "$DISPAS $(cat /run/health $T/settle)"; kill -9 $DISP; wait $DISP 2>/dev/null; rudolf-display --xallow rdisplay
mount -o remount,ro /dev/input; chmod 600 /dev/input/event0 2>/dev/null; mount -o remount,rw /dev/input; chown 0:0 /dev/input/event0; mount -o remount,ro /dev/input; new; root_ && grep -q 'may not open its devices' /run/health && work; ok "E4. an input device it may not open, and root cannot give it: as root" $? "$DISPAS $(cat /run/health $T/settle)"
kill -9 $DISP; wait $DISP 2>/dev/null; mount -o remount,rw /dev/input
chown 0:0 /run/rudolf/inhibit; chmod 1733 /run/rudolf/inhibit; mount --bind /run/rudolf/inhibit /run/rudolf/inhibit; mount -o remount,bind,ro /run/rudolf/inhibit
new; isuser && work && grep -q 'cannot be seen' /run/rudolf/display/log; ok "E5. the list of the apps that hold the screen on, not to be read: not worth root; its log says so" $? "$DISPAS $(cat /run/health $T/settle /run/rudolf/display/log)"; kill -9 $DISP; wait $DISP 2>/dev/null; umount /run/rudolf/inhibit
mkdir -p $T/fm; rm -rf /run/rudolf/display; mkdir /run/rudolf/display; mount --bind $T/fm /run/rudolf/display; new; root_; ok "E6. its folder not to be made: as root" $? "$DISPAS $(cat /run/health $T/settle)"
kill -9 $DISP; wait $DISP 2>/dev/null; umount /run/rudolf/display
printf '#!/bin/sh\n[ "$1" = --user ] && { trap "" TERM; while :; do timeout 1 tail -f /dev/null; done; }\nexec %s/good "$@"\n' $T > $T/bin/rudolf-display.n; chmod 755 $T/bin/rudolf-display.n; mv $T/bin/rudolf-display.n $T/bin/rudolf-display; new; root_; ok "E7. started as its user, but never ready: as root after 5 s" $? "$DISPAS $(cat /run/health $T/settle)"
kill -9 $DISP; wait $DISP 2>/dev/null; cp $T/good $T/bin/rudolf-display.n; mv $T/bin/rudolf-display.n $T/bin/rudolf-display
# after the first desktop: never root again
new; isuser; ok "E8. all there again: as rdisplay" $? "$DISPAS $(cat /run/health $T/settle)"
bad=; for i in 1 2 3 4; do kill -9 $DISP; wait $DISP 2>/dev/null; chmod 0 /run/rudolf/display; disp_keep; disp_settle; w8 '[ -e /run/rudolf/display/ready ]'; isuser && [ "$DISPAS" = user ] || bad="$bad $i"; done; [ -z "$bad" ] && grep -q '^--health crash .*3 times' /run/health; ok "E9. ended four times, its folder closed each time: as rdisplay each time, said once in the health log" $? "$bad $(cat /run/health)"
rudolf-display --xdeny rdisplay; kill -9 $DISP; wait $DISP 2>/dev/null; disp_keep; disp_settle; nap 1; [ "$DISPAS" = user ] && [ "$(st Uid)" = "960 960 960 960" ]; ok "E10. the display taken from it later: it is not root's to get back" $? "$DISPAS $(st Uid)"
rudolf-display --xallow rdisplay; w8 '[ -e /run/rudolf/display/ready ]' 120; ok "E11. ...given back: it goes on by itself" $? "$(cat /run/rudolf/display/log)"
: > /run/health; mknod /dev/input/event2 c 1 3; chmod 600 /dev/input/event2; w8 '[ -e /run/rudolf/display/denied ]' 60; o=$(rudolf-display --read denied); disp_keep; [ "$o" = event2 ] && [ "$(stat -c %g:%a /dev/input/event2)" = 960:640 ] && grep -q 'may not open one of its devices (event2 ): they are given' /run/health; ok "E12. a device that comes later without its owner: given to it by the session within its next look, and said" $? "$o $(stat -c %g:%a /dev/input/event2) $(cat /run/health)"
nap 3; [ ! -e /run/rudolf/display/denied ] && isuser; ok "E13. ...and that is over" $? "$(ls /run/rudolf/display)"
kill -9 $DISP; wait $DISP 2>/dev/null
# ---- F. hostile windows
rudolf-display --xallow rdisplay; $T/asan --input > $T/asan.log 2>&1 & DISP=$!; nap 1.5; $T/hostwin 12 > $T/hw.log 2>&1; nap 0.5; kill -0 $DISP && ! grep -qE 'Sanitizer|runtime error' $T/asan.log; ok "F1. $(cat $T/hw.log): rudolf-display goes on, no memory error" $? "$(grep -E -A12 'Sanitizer|runtime error' $T/asan.log | head -30)"
o=$(awk -F'\t' 'NF != 6' /run/rudolf/display/windows | head -3); [ -z "$o" ]; ok "F2. ...each window is one line of the list, whatever it calls itself" $? "$o"
kill -9 $DISP; wait $DISP 2>/dev/null
# ---- H. the fence (item 2)
cp -a /etc $T/etc 2>/dev/null; mount --bind $T/etc /etc   # (rudolf-monitors is put there)
fence() { [ "$(rudolf-display --read fence)" = "$1" ]; }
put() { cp $1 $T/bin/rudolf-display.n; mv $T/bin/rudolf-display.n $T/bin/rudolf-display; }
off_() { kill -9 $DISP 2>/dev/null || :; wait $DISP 2>/dev/null; }
new; isuser && [ "$(st Seccomp)" = 2 ] && [ "$(st Seccomp_filters)" = 2 ] && fence "files calls" && grep -q 'fence: files calls' $T/settle && [ ! -s /run/health ] && [ "$(cat /run/rudolf/display-as)" = "rdisplay fence: files calls" ]; ok "H1. as it is started: behind both walls, said in the session's log, nothing in the health log" $? "$(st Seccomp) $(st Seccomp_filters) $(rudolf-display --read fence) $(cat $T/settle /run/health)"; off_
# taken over behind it; then the same with the first wall, the second and the third left out: the test must notice
sed 's|^int main(int argc|#include "'$HERE'/fixtures/disptaken165.h"\n&|; s|^	fence_up();.*|	fence_up(); if (geteuid() == 960) disp_fenced();|' $SYS/rudolf-display.c > $T/fenced.c; grep -q 'disp_fenced();' $T/fenced.c || { echo "FAIL the place behind the fence was not found"; exit 1; }
echo x > /run/world; echo x > /run/openfile; chmod 666 /run/openfile; mkdir -p /run/opendir; chmod 777 /run/opendir; echo "bottom 48" > /run/rudolf/strut
tkn() { put $1; rm -f /run/victim2 /run/rudolf/victim2 /run/opendir/*; new; setpriv --reuid 960 --regid 960 --clear-groups sh -c 'exec tail -f /dev/null' & V2=$!; echo $V2 > /run/rudolf/victim2; echo $V2 > /run/victim2; w8 "cat /run/rudolf/display/log /run/opendir/log 2>/dev/null | grep -qx done" 100; o=$(cat /run/rudolf/display/log /run/opendir/log 2>/dev/null); kill -0 $V2; VR=$?; kill -9 $V2 2>/dev/null; wait $V2 2>/dev/null; off_; }
cc $T/fenced $T/fenced.c || { echo "FAIL build (behind the fence)"; exit 1; }
tkn $T/fenced; n=$(echo "$o" | grep -c '^no '); [ $n -ge 24 ] && ! echo "$o" | grep -q '^CAN\|^LOST' && [ "$(echo "$o" | grep -c '^still ')" = 4 ] && [ $VR = 0 ]; ok "H2. taken over behind it: no program, process, network, file or signal of its own ($n ways tried); its own work goes on" $? "$o"
for W in files calls words; do
	mkdir -p $T/m; cp $SYS/rudolf-*.h $SYS/rudolf-*.inc $SYS/rrcompat.h $SYS/cursor24.h $T/m/ 2>/dev/null
	case $W in files) sed -i 's/int rc = cf_landlock(.*/int rc = 0; (void)r; (void)n;/' $T/m/rudolf-display-fence.inc;; calls) sed -i 's/ || cf_seccomp(c, n, NULL, 0, 1, fence_mode))/ || !n)/' $T/m/rudolf-display-fence.inc;; words) sed -i 's/if (fence_words(fence_mode) || /if (/' $T/m/rudolf-display-fence.inc;; esac
	! cmp -s $T/m/rudolf-display-fence.inc $SYS/rudolf-display-fence.inc || { ok "H3 $W: the wall was not found" 1; continue; }
	cp $T/fenced.c $T/m/fenced.c; gcc -O1 -w -o $T/fenced.$W $T/m/fenced.c -I$T/m -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm; tkn $T/fenced.$W; n=$(echo "$o" | grep -c '^CAN'); [ $n -ge 1 ] || ! echo "$o" | grep -qx done; ok "H3. ...without the wall \"$W\": this test notices ($n)" $? "$o"; done
# a day's work, with stand-in devices
gcc -O1 -w -shared -fPIC -o $T/shim.so $HERE/fixtures/evshim165.c && sed 's/mins \* 60000LL/mins * 2000LL/' $SYS/rudolf-display.c > $T/day.c && ! cmp -s $T/day.c $SYS/rudolf-display.c && cc $T/day -include $HERE/fixtures/fencewithout165.h $T/day.c || { echo "FAIL build (a day's work)"; exit 1; }
D=/sys/devices/system; mount -t tmpfs none $D; mkdir $D/bl $D/ac; echo 0 > $D/bl/bl_power; echo Mains > $D/ac/type; echo 1 > $D/ac/online
for c in backlight power_supply; do mkdir -p $T/class/$c; done; ln -s ../../devices/system/bl $T/class/backlight/bl; ln -s ../../devices/system/ac $T/class/power_supply/ac; mount --bind $T/class /sys/class
rm -f /dev/input/event*; mkfifo -m 640 /dev/input/event5; mkfifo -m 644 /dev/input/event6; chown 0:960 /dev/input/event5 /dev/input/event6; chown 0:960 /dev/input/event5; exec 5<>/dev/input/event5 6<>/dev/input/event6
cp $(readlink -f $(command -v tail)) $T/rudolf-portal; chmod 755 $T/rudolf-portal; setpriv --reuid 1001 --regid 1001 --clear-groups $T/rudolf-portal -f /dev/null & PO=$!; LEFT="$LEFT $PO"
ev() { python3 $HERE/fixtures/evsend165.py "$@"; }; key() { ev /dev/input/event5 1 $1 1 1 $1 0; }
put $T/day; printf '#!/bin/sh\n[ "$1" = --user ] || exec %s/day "$@"\nPATH=%s/d:$PATH; exec strace -D -f -o /run/trace -E LD_PRELOAD=%s/shim.so rudolf-display "$@"\n' $T $T $T > $T/bin/w; mkdir -p $T/d; cp $T/day $T/d/rudolf-display; chmod 755 $T/bin/w; mv $T/bin/w $T/bin/rudolf-display
# says the first thing that does not work, or nothing
day() {
	read X0 _ < /proc/uptime; X0=$((${X0%.*} % 700))   # (another place each time: what was shown is kept from one start to the next)
	rm -f /etc/rudolf-monitors /run/rudolf/wm-ask /run/rudolf/wmcmd; echo 0 > $D/bl/bl_power; echo 1 > $D/ac/online; echo flags=8 > /run/rudolf/inhibit/1001-$PO-1; chown 1001 /run/rudolf/inhibit/1001-$PO-1; printf 'screen=1\n' > /run/rudolf/power-now
	new; echo $DISP > $T/daypid; [ "$DISPAS" = user ] || { echo "the start"; return; }   # (its number: this is run in a shell of its own)
	w8 'grep -q Stand-in /run/rudolf/display/inputs 2>/dev/null' 20 || { echo "the devices"; return; }
	: > /run/did; key 30; w8 '[ -s /run/rudolf/display/input-ms ]' 20 || { echo "a key"; return; }
	key 115; w8 'grep -q "volume up" /run/did' 20 || { echo "the volume key"; return; }
	$T/xc app > $T/app.log 2>&1 & AP=$!; w8 '[ -s $T/app.log ] && grep -q "$(sed -n "s/^id 0x//p" $T/app.log | head -1)" /run/rudolf/display/windows 2>/dev/null' 30; R=$?; W=$(sed -n 's/^id 0x//p' $T/app.log | head -1)
	[ $R = 0 ] && { XY=$((X0 + $$ % 7)); echo "win $W $XY 50 400 300" > /run/rudolf/wm-ask; w8 'grep -q "^win $W $XY 50" /run/rudolf/display/wm' 20; R=$?; }; echo "close $W" > /run/rudolf/wmcmd; nap 0.5; kill $AP; wait $AP 2>/dev/null; [ $R = 0 ] || { echo "an app's window"; return; }
	echo 0 > $D/ac/online; w8 'grep -q "power apply" /run/did' 40 || { echo "the charger"; return; }
	key 30; nap 4; [ "$(cat /run/rudolf/display/screen-off 2>/dev/null)" != 1 ] || { echo "an app that holds the screen on"; return; }
	rm -f /run/rudolf/inhibit/1001-$PO-1; w8 '[ "$(cat /run/rudolf/display/screen-off 2>/dev/null)" = 1 ] && [ "$(cat $D/bl/bl_power)" = 4 ]' 60 || { echo "the screen off"; return; }
	key 30; w8 '[ "$(cat /run/rudolf/display/screen-off)" = 0 ] && [ "$(cat $D/bl/bl_power)" = 0 ]' 20 || { echo "the screen on again"; return; }
	ev /dev/input/event6 5 0 1; w8 'grep -q "power lid closed" /run/did' 20 || { echo "the lid"; return; }
	echo "# x" > /etc/rudolf-monitors; nap 1.5; kill -0 $DISP 2>/dev/null || { echo "it ended"; return; }
	kill $DISP; w8 '! kill -0 $DISP 2>/dev/null || grep -q "^State:	Z" /proc/$DISP/status 2>/dev/null' 20 || echo "its end"
}
# (what the kernel refused once the fence was up: EPERM from it, EACCES from Landlock)
refused() { sed -n '/display\/fence"/,$p' /run/trace | grep -aE '= -1 (EPERM|EACCES)' | sed 's/^[0-9]* *//; s/ = .*//' | cut -c1-90 | sort | uniq -c | head -5; }
rm -f /run/without; o=$(day); o2=$(refused); [ -z "$o$o2" ]; ok "H4. a day's work behind the fence (keys, the volume, an app's window, the charger, the screen off and on, an app that holds it on, the lid, the monitors, its end): all of it, and nothing refused" $? "$o / $o2 / $(cat /run/rudolf/display/log)"
# the calls made behind the fence, against the list
sed -n '/display\/fence"/,$p' /run/trace | sed -n 's/^[0-9]* *\([a-z0-9_]*\)(.*/\1/p' | sort -u > $T/used
SEEN=$(sed -n '/\/\* 1\. /,/define FENCE_SEEN/p' $SYS/rudolf-display-fence.inc | sed '/^#else/,/^#endif/d; /^#ifdef/d' | grep -o 'SYS_[a-z0-9_]*' | sed 's/SYS_//'); [ "$(echo "$SEEN" | wc -l)" = "$(sed -n 's/^#define FENCE_SEEN \([0-9]*\).*/\1/p' $SYS/rudolf-display-fence.inc)" ]; ok "H5. the list's first part has as many calls as it says" $? "$SEEN"
dayoff() { D9=$(cat $T/daypid); kill -9 $D9 2>/dev/null; w8 "[ ! -e /proc/$D9 ] || grep -q '^State:	Z' /proc/$D9/status 2>/dev/null" 30; }
dayoff; i=0; bad=; said=; for c in $SEEN; do echo $((100 + i)) > /run/without; o=$(day); o2=$(refused | head -1); dayoff; [ -n "$o$o2" ] && said="$said $c: ${o:-refused};" || bad="$bad $c"; i=$((i+1)); done; [ -z "$bad" ] && [ $i -ge 19 ]; ok "H6. each of its $i calls taken out in turn: noticed each time" $? "not noticed:$bad"; echo "  ($said )"
i=0; bad=; said=; for c in $(sed -n '/^static const struct cf_rule FENCE_FILES/,/^};/p' $SYS/rudolf-display-fence.inc | sed -n 's/^	{ \([^,]*\),.*/\1/p' | tr -d ' "'); do echo $i > /run/without; o=$(day); o2=$(refused | head -1); dayoff; [ -n "$o$o2" ] && said="$said $c: ${o:-refused};" || bad="$bad $c"; i=$((i+1)); done; [ -z "$bad" ] && [ $i = 8 ]; ok "H7. each of its $i folders taken out in turn: noticed each time" $? "not noticed:$bad"; echo "  ($said )"
rm -f /run/without; exec 5>&- 6>&-; rm -f /dev/input/event5 /dev/input/event6; umount /sys/class $D; mknod /dev/input/event0 c 1 3; rm -f /run/rudolf/power-now
# the switch, rudolfd's own
put $T/good; mkdir -p /persist/etc; echo off > /persist/etc/rudolf-confine; new; isuser && [ "$(st Seccomp)" = 0 ] && fence off && [ ! -s /run/health ] && work; ok "H8. switched off (the word rudolfd's confinement has): no fence, rdisplay all the same" $? "$(st Seccomp) $(cat /run/rudolf/display/log /run/health)"; off_
echo log > /persist/etc/rudolf-confine; tkn $T/fenced; echo "$o" | grep -q '^CAN\|^suid' || ! echo "$o" | grep -qx done; ok "H9. ...\"log\": nothing refused" $? "$o"; rm -f /persist/etc/rudolf-confine
# a kernel without one of them
for w in "files:__NR_landlock_create_ruleset:calls" "calls:SYS_seccomp:files"; do N1=${w%%:*}; W=${w##*:}; X=${w#*:}; X=${X%:*}; cp $SYS/rudolf-*.h $SYS/rudolf-*.inc $T/m/; sed -i "s/syscall($X,/syscall(9999,/g" $T/m/rudolf-confine.h $T/m/rudolf-display-fence.inc
	gcc -O1 -w -o $T/m/rd -I$T/m -x c - -x none -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm < $SYS/rudolf-display.c && put $T/m/rd; new; isuser && fence "$W" && grep -q '^--health security the display (rudolf-display) runs as its own user, but its fence is not whole' /run/health && work; ok "H10. a kernel that cannot hold its $N1: the other wall stands ($W), as rdisplay, said in the health log, and it works" $? "$(rudolf-display --read fence) $(cat /run/health /run/rudolf/display/log)"; off_; done
put $T/good; new; mount -t tmpfs -o mode=0755 none /dev/input; mknod /dev/input/event0 c 1 3; w8 '! kill -0 $DISP 2>/dev/null' 60; wait $DISP; R=$?; grep -q 'another folder now' /run/rudolf/display/log; o=$?; disp_keep; w8 '[ -e /run/rudolf/display/ready ]'; [ $R = 4 ] && [ $o = 0 ] && isuser && [ "$(stat -c %g /dev/input/event0)" = 960 ] && fence "files calls"; ok "H11. /dev/input made anew (the kernel's way when the last device goes): started again for it, as rdisplay behind the fence" $? "$R $o $(cat /run/rudolf/display/log)"; off_; umount /dev/input
# ---- G. a real keyboard
if [ "$DISPUSER_HOST" = 1 ] && [ -e /dev/uhid ]; then
	umount /dev/input; mount --bind $T/real /dev/input; mount -o remount,rw /dev/input 2>/dev/null
	stdbuf -oL xinput test-xi2 --root > $T/x 2>/dev/null & LEFT="$LEFT $!"
	new; isuser; ok "G1. with this machine's own devices: as rdisplay" $? "$DISPAS $(cat /run/health $T/settle)"
	( while :; do disp_keep; nap 1; done ) & KK=$!; LEFT="$LEFT $KK"
	sed 's/^SEEN = .*/SEEN = 7/' $HERE/madeup165.py > $T/mk.py; python3 $T/mk.py hid; grep -qa RawKeyPress $T/x; ok "G2. a keyboard plugged in later (this machine's udev gives it another owner; the session gives it to rdisplay) types" $? "$(cat /run/rudolf/display/log /run/health)"
	: > /run/did; python3 $T/mk.py media; w8 '[ -s /run/did ]' 30; grep -q '^hotkey volume up 0$' /run/did; ok "G3. a volume key: asked of rudolfd by rdisplay, done as root" $? "$(cat /run/did /run/rudolf/display/log)"
	kill $KK
else echo "SKIP G: a real keyboard (DISPUSER_HOST=1 on a throw-away machine with /dev/uhid)"; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
