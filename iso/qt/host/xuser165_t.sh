#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, item 3): the X server is not root (rudolf-display-xuser.inc, and the session's x_start, xvfb_go,
# xvfb_again, xorg_go, start_gpu: its own lines).
#   A  the user
#   B  a real Xvfb started so: who it is, what is open in it, other users' shared memory pictures, its picture's file, the keyboard's map, and a
#      program's way in (the cookie, the display given by user) as before
#   C  the X server taken over (fixtures/xtaken165.py in its place): nothing of root's or an account's is reached; the traps it leaves are not
#      followed by root, neither by the log's reading nor by the next start; what it left running is ended
#   D  Xorg's own: the card, udev's rule, the console, the log; all of it taken back
#   E  the ways out: what it needs taken away in turn. Before the first desktop: as root, said, and it works. After: never as root while a
#      program of an account could be why
# A real Xorg on a card: iso/qt/sb/xuser165_t.py (QEMU). Needs root, Xvfb, gcc, python3, setpriv, the X headers. Everything in mounts, processes and
# a network of its own (unshare): what it ends can only be what it started.        sudo sh xuser165_t.sh
[ "$1" = in ] || { [ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }; exec unshare -m -p -n -f --mount-proc sh "$0" in; }
HD=$(cd "$(dirname "$0")" && pwd); I=$(cd $HD/../.. && pwd); N=0; F=0
ok() { N=$((N + 1)); if [ "$2" = 0 ]; then echo "PASS $1"; else F=$((F + 1)); echo "FAIL $1 - $(echo "$3" | head -c 1200)"; fi; }
nap() { timeout "$1" tail -f /dev/null; }
w8() { k=0; while [ $k -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; k=$((k + 1)); done; return 1; }
mount --make-rprivate /; mkdir -p /persist /home /var/lib/xkb /usr/lib/rudolf; mount -t tmpfs -o mode=755 t /run; T=/run/t; mkdir -p $T/bin $T/iso /run/rudolf/display /run/dri; chmod 755 $T
mount --bind $I $T/iso; HD=$T/iso/qt/host; SYS=$T/iso/sys; cd $T
for m in /persist /home /var/lib/xkb /usr/lib/rudolf; do mount -t tmpfs -o mode=755 t $m; done; mount -t tmpfs -o mode=1777 t /tmp; mount -t tmpfs -o mode=755 t /mnt
# ---- A
A=$T/a; mkdir -p $A/etc; printf 'root:x:0:0::/:/bin/sh\n' > $A/etc/passwd; printf 'root:x:0:\n' > $A/etc/group
o=$(sh $T/iso/systools/adddisplay.sh $A && sh $T/iso/systools/adddisplay.sh $A && cat $A/etc/passwd $A/etc/group); [ "$(echo "$o" | grep -c '^rxorg:')" = 2 ] && echo "$o" | grep -qx 'rxorg:x:962:962:The X server (Xorg, Xvfb):/nonexistent:/bin/false' && echo "$o" | grep -qx 'rxorg:x:962:'; ok "A1. the user: no home, no shell, a group of its own with nobody in it; added once" $? "$o"
sed -i 's/^rxorg:x:962:$/rxorg:x:962:acct1001/' $A/etc/group; ! sh $T/iso/systools/adddisplay.sh $A >/dev/null; ok "A2. ...a system with somebody in that group is not built" $?
# ---- a stand-in system
cp /etc/passwd $T/pw0; cp /etc/group $T/group; sed -i '/^rdisplay:/d; /^rudolf:/d; /^acct1001:/d; /^rxorg:/d' $T/pw0 $T/group
printf 'rudolf:x:1000:1000::/:/bin/sh\nacct1001:x:1001:1001::/:/bin/sh\nrdisplay:x:960:960::/nonexistent:/bin/false\n' >> $T/pw0; cp $T/pw0 $T/pw1; echo 'rxorg:x:962:962::/nonexistent:/bin/false' >> $T/pw1; cp $T/pw1 $T/passwd
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
mkdir /home/acct1001; for f in /persist/secret /home/acct1001/secret /run/rudolf/token /run/rudolf/session.log.root; do echo s > $f; chmod 600 $f; done; chmod 700 /persist /home/acct1001; echo log > /run/rudolf/session.log; echo w > /run/rudolf/display/wm; chmod 700 /run/rudolf/display
printf 'int geteuid(void),setuid(int);int main(){return setuid(0)==0&&geteuid()==0?0:1;}' > $T/suid.c; gcc -w -o /run/suid $T/suid.c; chmod 4755 /run/suid; mount -o remount,suid /run
mknod /run/dri/card0 c 1 5; mknod /run/dri/renderD128 c 1 5; chmod 600 /run/dri/card0; chmod 666 /run/dri/renderD128; mount -o remount,dev /run
# (a terminal for the console)
python3 -I -c 'import os,pty,time; m,s=pty.openpty(); open("/run/t/ttyname","w").write(os.ttyname(s)); time.sleep(3000)' & w8 '[ -s $T/ttyname ]'; nap 0.2; : > $T/tty; mount --bind "$(cat $T/ttyname)" $T/tty; chown 0:5 $T/tty; chmod 620 $T/tty; mknod $T/notty c 1 3
L=/usr/lib/$(gcc -print-multiarch); cc() { o=$1; s=$2; shift 2; gcc -O1 -w -DCARD_DIR='"/run/dri"' -DXU_TTY='"/run/t/tty"' "$@" -o $o $s -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm; }
cc $T/bin/rudolf-display "${SRC:-$SYS/rudolf-display.c}" && gcc -O2 -w -o $T/probe $HD/../sb/xuser165/xlprobe.c -lX11 -lXext -lX11-xcb -lxcb-shm -lxcb || { echo "FAIL build"; exit 1; }
printf '#!/bin/sh\necho "$*" >> /run/health\n' > $T/bin/rudolfd; chmod 755 $T/bin/rudolfd; REAL=$(command -v Xvfb)
setpriv --reuid 1001 --regid 1001 --clear-groups tail -f /dev/null & echo $! > $T/acct.pid
# the session's own lines
S=$SYS/root/usr/lib/rudolf/session
for f in x_auth xd x_allow cards_free x_start x_ended x_said x_as_root x_as_it_is start_soft xvfb_go xvfb_again xorg_go start_gpu x_gone; do sed -n "/^$f() {.*}\$/p;/^$f() {[^}]*\$/,/^}/p" $S; done > $T/fn
cat > $T/env <<'X'
PATH=/run/t/bin:$PATH; XAUTHF=/run/rudolf/xauth; RCMD=/run/t/cmdline; XD_T=5; XD_FIRST=5; RES=1024x768; FPS=60; DISPLAY=:0; export DISPLAY PATH; XAS=; XNOW=; XPID=; CARDSHUT=; st() { :; }; keys_evdev() { :; }
W=1024; H=768; SECRET=s; PULSE_SERVER=s; export SECRET PULSE_SERVER
. /run/t/fn
X
: > $T/cmdline; as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups "$@"; }
stat_() { grep -E '^(Uid|Gid|Groups|CapInh|CapPrm|CapEff|CapBnd|CapAmb|NoNewPrivs):' /proc/$1/status | tr '\t' ' ' | sed 's/ *$//' | tr '\n' '|'; }
IS='Uid: 962 962 962 962|Gid: 962 962 962 962|Groups:|CapInh: 0000000000008000|CapPrm: 0000000000008000|CapEff: 0000000000008000|CapBnd: 0000000000008000|CapAmb: 0000000000008000|NoNewPrivs: 1|'
. $T/env; MODE=soft
# ---- B
printf '#!/bin/sh\nexec %s "$@"\n' $REAL > $T/bin/Xvfb; chmod 755 $T/bin/Xvfb; exec 7< /persist/secret; start_soft > $T/o 2>&1; exec 7<&-
o=$(stat_ $XPID); [ "$o" = "$IS" ] && [ "$XAS $(cat /run/rudolf/x-as)" = "user rxorg" ]; ok "B1. Xvfb is rxorg: its own group alone, one right (shared memory of others), none other to be had, no new privileges" $? "$o $(cat $T/o)"
o=$(as 1000 $T/probe shm 2>&1); echo "$o" | grep -q '^SHM allowed uid 1000'; ok "B2. ...the desktop's shared memory pictures (0600, another user's) are allowed" $? "$o"
o=$(as 1000 $T/probe shmfd 2>&1); echo "$o" | grep -q '^SHMFD allowed'; ok "B3. ...and those handed over as a file" $? "$o"
o=$(as 1001 $T/probe shm 2>&1); [ "${o##*NODISPLAY}" != "$o" ] && [ ! -s /run/health ]; ok "B4. ...a user who was not given the display is refused, as before" $? "$o"
o=$(stat -c '%u:%g %a' /run/xvfb /run/xvfb/Xvfb_screen0 /tmp/.X11-unix | tr '\n' ' '); [ "$o" = "0:0 711 962:960 640 0:0 1777 " ] && as 960 head -c 1 /run/xvfb/Xvfb_screen0 >/dev/null && ! as 1001 head -c 1 /run/xvfb/Xvfb_screen0 >/dev/null 2>&1 && ! as 962 touch /run/xvfb/x 2>/dev/null; ok "B5. its picture: rudolf-display reads it, an account does not; the folder is root's" $? "$o"
o=$(ls -l /proc/$XPID/fd | grep -E 'secret|session|/run/t/' ); [ -z "$o" ]; ok "B6. nothing of the session's is open in it" $? "$o"
o=$(ls /tmp/*.xkm 2>/dev/null; stat -c '%u' /var/lib/xkb); [ "$o" = 962 ]; ok "B7. the keyboard's map is not made in /tmp" $? "$o"
(DISPLAY=:0 XAUTHORITY=$XAUTHF setxkbmap -rules evdev -model pc105 -layout de) > $T/o 2>&1; ok "B8. another keyboard layout can be set" $? "$(cat $T/o)"
kill $XPID; w8 '! kill -0 $XPID 2>/dev/null'
# ---- C. taken over
printf '#!/bin/sh\nexec python3 -I %s/fixtures/xtaken165.py "$@"\n' $HD > $T/bin/xtaken; chmod 755 $T/bin/xtaken; cp $T/bin/xtaken $T/bin/Xvfb; cp $T/bin/xtaken $T/bin/Xorg
XCONF=/usr/lib/rudolf/xorg.conf; go() { rm -f /run/rudolf/xorg/said; x_start "$@" 2>>$T/o; w8 '[ -s /run/rudolf/xorg/said ] && [ -s /run/rudolf/xorg/left.pid ]'; nap 0.2; }
: > /tmp/.X11-unix/other; go Xvfb :0 -fbdir /run/xvfb $XAUTH; o=$(cat /run/rudolf/xorg/said); [ "$(echo "$o" | grep -c '^no ')" = 32 ] && ! echo "$o" | grep -q '^CAN'; ok "C1. taken over, it reaches nothing of root's, of an account's, of rudolf-display's or of the session's, and becomes nobody else" $? "$(echo "$o" | grep '^CAN'; echo "$o" | grep -c '^no ')"
echo "$o" | grep -q "^COOKIE [1-9]" && echo "$o" | grep -q -- '-auth /run/rudolf/xorg/xauth'; ok "C2. ...the cookie it checks programs by is a copy" $? "$o"
LEFTP=$(cat /run/rudolf/xorg/left.pid); printf 'plain' > $T/trap; go Xorg :0 vt1 $XAUTH; ! kill -0 $LEFTP 2>/dev/null && [ -e /persist/secret ] && [ ! -e /run/rudolf/xorg/cache/deep/persist/x ]; ok "C3. the next start ends what it left running and removes its folder without following a link out of it" $? "$LEFTP $(ls -la /persist)"
# (the kept log of this start is somewhere else, and /run/rudolf/Xorg.log a link to it: rudolf-init)
mkdir -p /persist/log; : > /persist/log/Xorg.log; ln -sf /persist/log/Xorg.log /run/rudolf/Xorg.log
rudolf-display --xlog; r=$?; [ $r = 0 ] && [ "$(cat /persist/log/Xorg.log)" = one ] && [ ! /run/rudolf/xorg/Xorg.log -nt /run/rudolf/Xorg.log ]; ok "C4. the log is brought to where it is read and kept" $? "$r"
nap 1.1; echo two >> /run/rudolf/xorg/Xorg.log; [ /run/rudolf/xorg/Xorg.log -nt /run/rudolf/Xorg.log ] && rudolf-display --xlog && [ "$(cat /persist/log/Xorg.log | tr '\n' ' ')" = "one two " ]; ok "C5. ...again when there is more" $? "$(cat /persist/log/Xorg.log)"
for t in link pipe huge folder; do printf $t > $T/trap; go Xorg :0 vt1 $XAUTH; echo before > /persist/log/Xorg.log; timeout 5 $T/bin/rudolf-display --xlog; r=$?; [ $r = 1 ] && [ "$(cat /persist/log/Xorg.log)" = before ]; ok "C6. a $t in the log's place is not read" $? "$r $(head -c 100 /persist/log/Xorg.log)"; done
ln /run/rudolf/xorg/said /run/rudolf/xorg/said2; rm -rf /run/rudolf/xorg/Xorg.log; ln /run/rudolf/xorg/said /run/rudolf/xorg/Xorg.log; ! rudolf-display --xlog; ok "C7. nor a file with a second name" $?
o=$(x_said); echo "$o" | grep -q 'the X server said: last words ?\[2J end' && ! echo "$o" | grep -q 'integrity'; ok "C8. its last words in the session's log: letters alone, never the words the session acts on" $? "$o"
! as 1001 $T/bin/rudolf-display --xlog && ! as 1001 $T/bin/rudolf-display --xback && ! as 1001 $T/bin/rudolf-display --xuser Xvfb :9 2>/dev/null; ok "C9. only root starts it, or takes anything back" $?
# ---- D. Xorg's own
printf 'plain' > $T/trap; go Xorg :0 vt1 -config $XCONF $XAUTH; o=$(cat /run/rudolf/xorg/said)
echo "$o" | grep -qx 'CARDS 962:0:600:opens 0:0:666:opens True'; ok "D1. the graphics card is its own while it starts, and udev is told" $? "$(echo "$o" | grep CARDS)"
echo "$o" | grep -qx 'TTY True True'; ok "D2. the console is its own terminal" $? "$(echo "$o" | grep TTY)"
echo "$o" | grep -q '^ARGS :0 vt1 -config /usr/lib/rudolf/xorg.conf -auth /run/rudolf/xorg/xauth -logfile /run/rudolf/xorg/Xorg.log -keeptty$'; ok "D3. its words: the session's, its own files, and to keep the console" $? "$(echo "$o" | grep ARGS)"
U=$SYS/root/usr/lib/udev/rules.d/90-rudolf.rules; o=$(grep -n 'KERNEL=="card\[0-9\]\*"' $U | sed 's/.*KERNEL=="card\[0-9\]\*", //' | tr '\n' '|'); [ "$o" = 'GROUP="0", MODE="0600"|TEST=="/run/rudolf/cards-xorg", OWNER="962"|TEST=="/run/rudolf/cards-open", GROUP="44", MODE="0666", OWNER="0"|' ]; ok "D4. udev's rule: root's; the X server's own while it starts; everybody's while it drives the card" $? "$o"
rudolf-display --cards open; o=$(stat -c '%u:%g %a' /run/dri/card0); [ "$o" = "0:44 666" ] && [ ! -e /run/rudolf/cards-xorg ]; ok "D5. once it answers: open as before" $? "$o"
rudolf-display --cards closed; rudolf-display --xback; r=$?; o="$(stat -c '%u:%g %a' $T/tty /run/dri/card0 /var/lib/xkb | tr '\n' ' ')"; [ $r = 0 ] && [ "$o" = "0:5 620 0:0 600 0:0 755 " ] && [ ! -e /run/rudolf/xorg ] && [ -z "$(ls -A /var/lib/xkb)" ] && ! kill -0 $XPID 2>/dev/null && [ -e /persist/secret ]; ok "D6. all of it taken back: the console, the card, the maps' folder (emptied, no link followed), its folder; nobody of it left" $? "$r $o $(ls -A /var/lib/xkb /run/rudolf)"
# ---- E. the ways out. The stand-ins: Xorg and Xvfb that do not run as that user
say() { echo "$XAS/$XNOW/$(cat /run/rudolf/x-as)/$(grep -c 'could not run as its own user' /run/health)/$(kill -0 $XPID 2>/dev/null && ps -o uid= -p $XPID | tr -d ' ')"; }
fresh() { kill -9 $XPID 2>/dev/null; rudolf-display --xback; rm -f /run/rudolf/x-as /run/rudolf/cards-open /tmp/.X*-lock /tmp/.X11-unix/X0; : > /run/health; . $T/env; MODE=soft; REASON=; RES=auto; XCONF=/usr/lib/rudolf/xorg.conf; }
printf '#!/bin/sh\necho "$(id -u) $*" >> /run/starts; chmod 666 /run/starts 2>/dev/null; h=$(cat /run/t/how); [ "$h" = never ] && exit 1; [ "$h" = rootonly ] && [ $(id -u) != 0 ] && exit 1; [ "$h" = hang ] && { : > /tmp/.X11-unix/X0; exec tail -f /dev/null; }; a=; n=; for i in "$@"; do [ "$n" ] && { a="-auth $i"; n=; }; [ "$i" = -auth ] && n=1; done; [ "$h" = log ] && echo "glamor initialized" > /run/rudolf/xorg/Xorg.log; exec %s :0 -screen 0 1024x768x24 -nolisten tcp $a -noreset\n' $REAL > $T/bin/Xorg
printf '#!/bin/sh\necho "$(id -u) Xvfb" >> /run/starts; h=$(cat /run/t/vhow); case $h in rootonly) [ $(id -u) = 0 ] || exit 1;; quiet) pgrep -u 1001 >/dev/null && exit 1;; esac; exec %s "$@"\n' $REAL > $T/bin/Xvfb; chmod 755 $T/bin/X*; : > /run/starts; chmod 666 /run/starts
how() { echo $1 > $T/how; echo ${2:-good} > $T/vhow; : > /run/starts; }
fresh; how log; start_gpu > $T/o 2>&1; r=$?; o=$(say); [ "$r $MODE $o" = "0 gpu user/user/rxorg/0/962" ] && [ -z "$REASON" ] && grep -q glamor /run/rudolf/Xorg.log; ok "E1. as it should be: Xorg as its own user, its log read" $? "$r $MODE $o $REASON $(cat $T/o)"
fresh; how rootonly; start_gpu > $T/o 2>&1; r=$?; o=$(say); [ "$r $MODE $o" = "0 gpu root/root/root Xorg ended as it started/1/0" ] && [ "$(cut -d' ' -f1 /run/starts | tr '\n' ' ')" = "962 0 " ]; ok "E2. Xorg that ends as that user, before the first desktop: as root, for this start, and the health log says so once" $? "$r $MODE $o $(cat /run/starts $T/o)"
o=$(grep -c '' /run/health); kill -9 $XPID; start_soft > $T/o 2>&1; o="$o $(say)"; case "$o" in "1 root/root/root Xorg"*"/1/0") r=0;; *) r=1;; esac; ok "E3. ...and the software display after it the same, nothing said twice" $r "$o"
fresh; how never; start_gpu > $T/o 2>&1; r=$?; a="$r|$XAS|$REASON|$(wc -l < /run/health)"; start_soft >> $T/o 2>&1; o=$(say); [ "$a" = "1||Xorg did not start (see /run/rudolf/Xorg.log)|0" ] && [ "$o" = "user/user/rxorg/0/962" ]; ok "E4. Xorg that does not start as root either: that user is not why; the software display as that user" $? "$a $o $(cat $T/o)"
fresh; how hang; start_gpu > $T/o 2>&1; a="$?|$REASON"; o=$(grep -c vt1 /run/starts); start_soft >> $T/o 2>&1; b=$(say); [ "$a" = "1|Xorg started but did not answer (see /run/rudolf/Xorg.log)" ] && [ "$o $b" = "1 user/user/rxorg/0/962" ]; ok "E5. Xorg that stands still: not started again (that would be waited for too), the software display" $? "$a $o $b"
fresh; how good rootonly; start_soft > $T/o 2>&1; o=$(say); case "$o" in "root/root/root the software display"*"/1/0") r=0;; *) r=1;; esac; ok "E6. Xvfb that ends as that user, with none before it: as root, said" $r "$o $(cat $T/o)"
cp $T/pw0 $T/passwd; fresh; how good; start_soft > $T/o 2>&1; o=$(say); [ "$o" = "root/root/root this system has no such user/1/0" ]; ok "E7. a system without the user: as root, said" $? "$o $(cat $T/o)"; cp $T/pw1 $T/passwd
fresh; how good; mount --bind $T/notty $T/tty; start_gpu > $T/o 2>&1; r=$?; o=$(say); umount $T/tty; [ "$r" = 0 ] && case "$o" in root/root/*/1/0) :;; *) false;; esac && grep -q 'cannot run as rxorg: the console' $T/o; ok "E8. no console to be had: as root, said" $? "$r $o $(cat $T/o)"
o=$(setpriv --bounding-set=-ipc_owner --inh-caps=-ipc_owner rudolf-display --xuser Xvfb :0 2>&1); r=$?; [ $r = 3 ] && echo "$o" | grep -q 'cannot run as rxorg'; ok "E9. the one right not to be had: 3, nothing started (the session's E6)" $? "$r $o"
fresh; how good; XCONF=/run/nvidia.conf; printf '#!/bin/sh\n[ "$1" = xorg ] && echo /run/nvidia.conf\n' > /usr/lib/rudolf/gpudriver; chmod 755 /usr/lib/rudolf/gpudriver; echo x > /run/nvidia.conf; start_gpu > $T/o 2>&1; r=$?; o=$(say); kill -9 $XPID; start_soft >> $T/o 2>&1; b=$(say); rm /usr/lib/rudolf/gpudriver; [ "$r $o" = "0 /root/root by choice/0/0" ] && [ "$b" = "user/user/rxorg/0/962" ]; ok "E10. NVIDIA's own driver: as root, as before, nothing said; the software display after it as its own user" $? "$r $o $b $(cat $T/o)"
fresh; how good; echo 'quiet rudolf.xroot=1' > $T/cmdline; start_gpu > $T/o 2>&1; o=$(say); : > $T/cmdline; [ "$o" = "/root/root by choice/0/0" ]; ok "E11. the start-up option rudolf.xroot=1: as before 1.6.5" $? "$o"
# after the first desktop: an account's program is there, and could be why
fresh; how log; start_gpu > $T/o 2>&1; how rootonly quiet; kill -9 $XPID; start_soft >> $T/o 2>&1; o=$(say); b=$(tr '\n' ' ' < /run/starts); [ "$o" = "user/user/rxorg/0/962" ] && [ "$b" = "962 Xvfb 962 Xvfb 962 Xvfb " ] && ! pgrep -u 1001 >/dev/null && grep -q 'every open program was ended' /run/health; ok "E12. after a desktop was there, a program that keeps the software display from starting: ended, with every other, and never as root" $? "$o $b $(cat /run/health)"
setpriv --reuid 1001 --regid 1001 --clear-groups tail -f /dev/null & fresh; how log; start_gpu > $T/o 2>&1; how rootonly; kill -9 $XPID; w8 '! kill -0 $XPID 2>/dev/null'; start_gpu >> $T/o 2>&1; a=$?; o=$(tr '\n' ' ' < /run/starts); [ $a = 1 ] && [ "$XAS" = user ] && ! echo "$o" | grep -q '^0\| 0 ' ; ok "E13. ...another resolution, and Xorg does not start as that user any more: not as root; the software display" $? "$a $XAS $o"
how never rootonly; start_soft >> $T/o 2>&1; o=$(say); b=$(tr '\n' ' ' < /run/starts); [ "$b" = "962 Xvfb 962 Xvfb 962 Xvfb 0 Xvfb " ] && case "$o" in root/root/*/1/0) :;; *) false;; esac && ! pgrep -u 1001 >/dev/null; ok "E14. ...and a software display that does not start as that user with no program left either: as root, so there is a picture" $? "$o $b"
# (1.6.5, the review of #1743: Debian's programs run as users from 200000 on here, its root as 200000: they were not ended, and nobody, the system's own, stays)
setpriv --reuid 200000 --regid 200000 --clear-groups tail -f /dev/null & D1=$!; setpriv --reuid 200033 --regid 200033 --clear-groups sh -c 'trap "" TERM; while :; do timeout 0.05 tail -f /dev/null; done' & D2=$!; setpriv --reuid 65534 --regid 65534 --clear-groups tail -f /dev/null & D3=$!; nap 0.3
rudolf-display --xback all; nap 0.2; o=$(ps -eo uid= | sort -u | tr -d ' ' | tr '\n' ' '); ! echo " $o" | grep -q ' 20[0-9]\{4\} ' && echo " $o" | grep -q ' 65534 '; ok "E15. ...Debian's programs too (its root, and one that starts another all the time), and nobody of the system's own" $? "$o"; kill $D3 2>/dev/null
kill -9 $XPID 2>/dev/null; echo "$((N - F))/$N passed"; [ $F = 0 ]
