#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): the graphics cards' own nodes (rudolf-display --cards, the session's calls of it, udev's rule).
# No card is needed: a node of /dev/zero's stands for it, and a file lock for driving it (as the kernel's "DRM master" it belongs to what was
# opened, not to a process: it lives on in a mapping, or in a socket nobody reads). The real thing: iso/qt/sb/wm165_t.py, RUNS=cards.
#   sudo sh cardnode165_t.sh        Needs root, gcc, the X headers, python3, setpriv. Mounts and processes of its own (unshare): what it ends as an
#   account's (user 1001 and up) can only be what it started, never the machine's (GitHub's runner is user 1001).
[ "$1" = in ] || exec unshare -m -p -f --mount-proc sh "$0" in
H=$(cd "$(dirname "$0")" && pwd); SYS=$H/../../sys; P=0; F=0
ok() { n=$1; shift; if [ "$1" = 0 ]; then P=$((P + 1)); echo "PASS $n"; else F=$((F + 1)); echo "FAIL $n: $2"; fi; }
rest() { timeout "$1" tail -f /dev/null; }
mount --make-rprivate /; mount -t tmpfs t /run; mkdir -p /run/rudolf /run/t /run/dri; T=/run/t; chmod 755 $T /run/dri
D=/run/dri; mknod $D/card0 c 1 5; mknod $D/card1 c 1 7; mknod $D/renderD128 c 1 5; mknod $D/card0x c 1 5; chmod 666 $D/*; : > $T/other; chmod 640 $T/other; ln -s $T/other $D/card7
cat > $T/shim.c <<'C'
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <stdarg.h>
#include <sys/file.h>
#include <sys/ioctl.h>
int ioctl(int f, unsigned long r, ...) { va_list a; va_start(a, r); void *p = va_arg(a, void *); va_end(a);
	if (r == _IO('d', 0x1e)) { if (!flock(f, LOCK_EX | LOCK_NB)) return 0; errno = EBUSY; return -1; }
	return ((int (*)(int, unsigned long, void *))dlsym(RTLD_NEXT, "ioctl"))(f, r, p); }
C
cat > $T/hold.py <<'C'
import fcntl, mmap, os, socket, sys, time
f = os.open('/run/dri/card0', os.O_RDWR); how = sys.argv[1]
if how != 'open': fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
if how == 'map': m = mmap.mmap(f, 4096, mmap.MAP_PRIVATE)
if how == 'map': os.closerange(3, 200)
if how == 'socket': a, b = socket.socketpair(socket.AF_UNIX); socket.send_fds(a, [b'x'], [f]); os.close(f)
if how == 'thread':
    import ctypes, threading; up = threading.Event()
    def own(): ctypes.CDLL(None).unshare(0x400); up.set(); time.sleep(300)   # (CLONE_FILES)
    threading.Thread(target=own, daemon=True).start(); up.wait(); os.close(f)
print('HELD', flush=True); time.sleep(300)
C
L=/usr/lib/$(gcc -print-multiarch); gcc -O2 -w -DCARD_DIR='"/run/dri"' -o $T/rd "${SRC:-$SYS/rudolf-display.c}" -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm && gcc -O2 -w -shared -fPIC -o $T/shim.so $T/shim.c -ldl || { echo "FAIL build"; exit 1; }
rd() { LD_PRELOAD=$T/shim.so $T/rd --cards "$1" 2>$T/err; }
modes() { stat -c '%n %u:%g %a' $D/card0 $D/card1 $D/renderD128 $D/card0x $T/other | sed 's#.*/##' | tr '\n' ' '; }
PIDS=; trap 'for p in $PIDS; do kill -9 $p 2>/dev/null; done' EXIT
hold() { : > $T/h.$1.$2; setpriv --reuid $1 --regid $1 --groups 44 python3 -I $T/hold.py $2 > $T/h.$1.$2 2>&1 & HP=$!; PIDS="$PIDS $HP"; i=0; while ! grep -q HELD $T/h.$1.$2 && [ $i -lt 100 ]; do i=$((i + 1)); rest 0.05; done; grep -q HELD $T/h.$1.$2 || echo "  (the holder did not start: $(cat $T/h.$1.$2))"; }
alive() { [ "$(cut -d' ' -f3 /proc/$1/stat 2>/dev/null)" ] && ! grep -q '^State:.Z' /proc/$1/status 2>/dev/null; }
rd open; r=$?; a=$(modes); ok "1. open: the cards are everybody's, as before 1.6.5, and udev is told" $([ $r = 0 ] && [ -e /run/rudolf/cards-open ] && [ "$a" = "card0 0:44 666 card1 0:44 666 renderD128 0:0 666 card0x 0:0 666 other 0:0 640 " ]; echo $?) "$r $a"
rd closed; r=$?; a=$(modes); ok "2. closed: root's alone, the render node as it was, nothing through a link, no other name" $([ $r = 0 ] && [ ! -e /run/rudolf/cards-open ] && [ "$a" = "card0 0:0 600 card1 0:0 600 renderD128 0:0 666 card0x 0:0 666 other 0:0 640 " ]; echo $?) "$r $a"
setpriv --reuid 1001 --regid 1001 --groups 29,44,101,1000 sh -c "head -c 1 $D/card0" >/dev/null 2>&1; ok "3. an account's program, in the groups it has, cannot open it" $([ $? != 0 ]; echo $?)
setpriv --reuid 1001 --regid 1001 --clear-groups $T/rd --cards open 2>/dev/null; r=$?; ok "4. nor ask for it to be opened: root's alone" $([ $r = 2 ] && [ ! -e /run/rudolf/cards-open ]; echo $?) $r
$T/rd --cards other; ok "5. another word does nothing" $([ $? = 2 ]; echo $?)
rd free; ok "6. free, nobody driving: 0, at once" $? "$(cat $T/err)"
rd open; hold 1001 open; O=$HP; rd free; r=$?; alive $O; b=$?; ok "7. a program that has the card open is ended (it may have driven it, and may again), and nothing is said of a take-over" $([ $r = 0 ] && [ $b != 0 ] && grep -q "user 1001 still had" $T/err; echo $?) "$r $b $(cat $T/err)"
rd open; hold 1002 fd; A=$HP; rd free; r=$?; alive $A; b=$?; ok "8. a program that took the card over is ended, and said (4)" $([ $r = 4 ] && [ $b != 0 ] && grep -q "user 1002" $T/err; echo $?) "$r $b $(cat $T/err)"
rd open; hold 1003 map; A=$HP; if ls -l /proc/$A/fd | grep -q card0; then echo "  (still open as a file)"; fi; rd free; r=$?; alive $A; b=$?; ok "9. ...one that keeps it only by its memory, the file closed" $([ $r = 4 ] && [ $b != 0 ] && grep -q "user 1003 still had" $T/err; echo $?) "$r $b $(cat $T/err)"
rd open; hold 1006 thread; A=$HP; ls -l /proc/$A/fd | grep -q card0 && echo "  (the process itself shows it)"; rd free; r=$?; alive $A; b=$?; ok "9b. ...one that has it in a thread's own table" $([ $r = 4 ] && [ $b != 0 ] && grep -q "user 1006 still had" $T/err; echo $?) "$r $b $(cat $T/err)"
rd open; setpriv --reuid 1000 --regid 1000 --clear-groups tail -f /dev/null & X=$!; setpriv --reuid 960 --regid 960 --clear-groups tail -f /dev/null & Y=$!; PIDS="$PIDS $X $Y"
hold 1005 socket; A=$HP; rd free; r=$?; alive $A; b=$?; alive $X && alive $Y; c=$?; ok "10. ...one that hid it in a socket nobody reads: every program of the accounts ended, the desktop's and the system's users' not" $([ $r = 4 ] && [ $b != 0 ] && [ $c = 0 ]; echo $?) "$r $b $c $(cat $T/err)"
python3 -I $T/hold.py fd > $T/h.root & A=$!; PIDS="$PIDS $A"; rest 1; (rest 1; kill -9 $A) & rd free; r=$?; ok "11. a program of root's that has it (Xorg ending) is waited for, not ended by this" $([ $r = 0 ]; echo $?) "$r $(cat $T/err)"
rd open; hold 962 fd; A=$HP; rd free; r=$?; alive $A; b=$?; ok "11b. the X server's own user's (962, on its way out) is ended, and is no take-over" $([ $r = 0 ] && [ $b != 0 ] && [ ! -s $T/err ]; echo $?) "$r $b $(cat $T/err)"
# the session's part, its own lines, with stand-ins
sed -n '/^cards_free() {/,/^}/p' $SYS/root/usr/lib/rudolf/session > $T/cf; grep -q 'cards free' $T/cf || echo "FAIL the session's lines not found"
cat > $T/s.sh <<'C'
rudolf-display() { echo "D $*" >> $T/calls; [ "$2" = free ] && return $RC; return 0; }
rudolfd() { echo "H $*" | cut -c1-60 >> $T/calls; }
C
sed "s#rudolf-display #rudolf_display #g; s#rudolfd --health#rudolf_d --health#g" $T/cf > $T/cf2; sed -i 's/^rudolf-display()/rudolf_display()/; s/^rudolfd()/rudolf_d()/' $T/s.sh
sess() { : > $T/calls; (T=$T; RC=$1; CARDSHUT=$2; . $T/s.sh; . $T/cf2; cards_free >/dev/null; echo "[$CARDSHUT]" >> $T/calls); tr '\n' ' ' < $T/calls; }
rm -f /run/rudolf/cards-open; a=$(sess 0 ""); ok "12. the session: the software display from the start: closed, and no card touched" $([ "$a" = "D --cards closed [] " ]; echo $?) "$a"
touch /run/rudolf/cards-open; a=$(sess 0 ""); ok "13. ...after Xorg: looked at; nobody had it: nothing said" $([ "$a" = "D --cards free [] " ]; echo $?) "$a"
a=$(sess 4 ""); ok "14. ...somebody had: in the health log" $(echo "$a" | grep -q 'H --health security a program took'; echo $?) "$a"
a=$(sess 1 1); ok "15. ...somebody still has: said, with what to do" $(echo "$a" | grep -q 'H --health security another program still'; echo $?) "$a"
S=$SYS/root/usr/lib/rudolf/session; line() { grep -n "$1" $S | head -1 | cut -d: -f1; }
a="$(sed -n '/^start_soft() {/,/^}/p' $S | grep -n 'cards_free' | cut -d: -f1) $(sed -n '/^start_soft() {/,/^}/p' $S | grep -n 'xvfb_go' | cut -d: -f1)"; ok "16. the session closes them before the software display starts" $(set -- $a; [ "$1" -lt "$2" ]; echo $?) "$a"
a=$(sed -n '/^display_restart() {/,/^}/p' $S | sed -n 's/.*cards closed.*/closed/p; s/.*; kill \$XPID.*/kill/p; s/^	display_up$/up/p' | tr '\n' ' '); ok "17. another resolution: closed before Xorg is ended" $([ "$a" = "closed kill up " ]; echo $?) "$a"
echo "$P passed, $F failed"; [ $F = 0 ]
