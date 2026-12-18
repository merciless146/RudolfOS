#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth. The whole chain: rudolfd's own code (fixtures/fxdriveapi.c: bt/files...), the
# real drives helper (built with -DRR_TEST), the real rudolf-obex and Ubuntu's real obexd as their own user (956), confined, in a file system of
# their own, on a system bus with the release's own policy (dbus-system.conf). In the place of BlueZ and of the phone: fixtures/obexpeer.py, and
# fixtures/btsock.c, which gives obexd Unix sockets for Bluetooth ones (this kernel may have no Bluetooth).
# (real BlueZ, real Bluetooth sockets between two virtual adapters, on a real kernel: btfiles164_q.py, QEMU.)
# Accounts: Ann an administrator (1001), Bob a standard account (1002). Needs root (a private mount namespace), node, gcc, python3-dbus,
# python3-gi, dbus-daemon, bluez-obexd, libdbus-1-dev.   sh btfiles164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in node gcc pkg-config python3 dbus-daemon; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -x /usr/libexec/bluetooth/obexd ] && pkg-config --exists dbus-1 || { echo "FAIL obexd or libdbus's headers are missing (apt-get install bluez-obexd libdbus-1-dev)"; exit 1; }
PY=""; for p in /usr/bin/python3 /usr/bin/python3.*; do case $p in *config*) continue;; esac; $p -c 'import dbus, gi' 2>/dev/null && { PY=$p; break; }; done; [ -n "$PY" ] || { echo "FAIL python3-dbus or python3-gi is missing"; exit 1; }
[ -z "$BT_INNER" ] && exec env BT_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/btfiles164.XXXXXX) || exit 1; chmod 0711 $T
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1500)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
nap() { timeout "$1" tail -f /dev/null; }
. $HERE/../../systools/hardflags.sh
mkdir -p $T/d $T/root; chmod 755 $T/d
gcc -O2 $HARD -Wall -Wextra -DOBEX_TEST -o $T/d/rudolf-obex $SYSD/rudolf-obex.c $(pkg-config --cflags --libs dbus-1) 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolf-obex)"; exit 1; }
[ -s $T/cc ] && { cat $T/cc; echo "FAIL a warning in rudolf-obex"; F=1; }
python3 $HERE/../../systools/hardcheck.py $T/d/rudolf-obex >$T/hc 2>&1; ok "0. rudolf-obex is built hardened" "$(hs "$(cat $T/hc)" 'hardened (' && echo 1)" "$(cat $T/hc)"
gcc -shared -fPIC -O1 -w -o $T/d/btsock.so $HERE/fixtures/btsock.c -ldl || { echo "FAIL build (stand-in sockets)"; exit 1; }

gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYSD/rudolf-drives.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (helper)"; exit 1; }
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/t $HERE/fixtures/fxdriveapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
cp $HERE/fixtures/obexpeer.py $SYSD/root/etc/rudolf/dbus-system.conf $T/   # (the checkout may be under /home, covered below)

mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf /run/dbus /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log /persist/etc/rudolf; touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group; echo 'obex:x:956:956::/nonexistent:/bin/false' >> $T/passwd; echo 'obex:x:956:' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); [ -n "$A" ] && [ -n "$B" ] || { echo "FAIL no accounts"; exit 1; }; printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map
R=$T/accounts; mount -t tmpfs none /home; mkdir -p $R; mount -t tmpfs -o size=900m none $R; chmod 755 $R; AH=$R/$A; BH=$R/$B
for x in $A:1001 $B:1002; do d=$R/${x%%:*}; u=${x##*:}; mkdir -p $d/Downloads $d/Pictures /home/acct$u; chown -R $u:$u $d; chmod 700 $d; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Downloads; chown -R 1000:1000 /home/rudolf; chmod 700 /home/rudolf
# ---- the paired devices, as BlueZ keeps them
BS=/persist/bluetooth/00:11:22:33:44:55; PH=AA:BB:CC:00:00:01; IP=AA:BB:CC:00:00:02; MS=AA:BB:CC:00:00:03; NO=AA:BB:CC:00:00:04
dev() { mkdir -p $BS/$1; printf '[General]\nName=%s\nClass=%s\nServices=%s\n%s\n' "$2" "$3" "$4" "$5" > $BS/$1/info; }
KEY=$(printf '\n[LinkKey]\nKey=0')
dev $IP iPhone 0x7a020c '0000110a-0000-1000-8000-00805f9b34fb;' "$KEY"; dev $MS Mouse 0x002580 '00001124-0000-1000-8000-00805f9b34fb;' "$KEY"; dev $NO Seen 0x5a020c '00001105-0000-1000-8000-00805f9b34fb;' ''
phone() { dev $PH 'Ann\s"Pixel"' 0x5a020c '0000110a-0000-1000-8000-00805f9b34fb;00001105-0000-1000-8000-00805f9b34fb;' "$KEY"; }
mkdir -p $T/sys/class/bluetooth/hci0
printf 'RR_TEST_SYS=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_LIB=%s\nRR_TEST_HOMEROOT=%s\nRR_TEST_DIR=%s\nRR_TEST_OBEX=%s\nRR_TEST_BIND=%s\nOBEX_TEST_PRELOAD=%s\nOBEX_TEST_DIR=%s\nRR_TEST_OBEXLOG=%s\n' $T/sys $T/map $T/health $T/sh $R $T/root $T/d/rudolf-obex $T/d $T/d/btsock.so $T/d $T/obexd.log > $T/rr.conf; [ -n "$OBEX_TEST_DEBUG" ] && echo OBEX_TEST_DEBUG=1 >> $T/rr.conf; : > $T/obexd.log; chmod 666 $T/obexd.log
mkdir -p $T/sh; printf '#!/bin/sh\necho "devplug $*" >> %s/devplug.log\n' $T > $T/sh/devplug; chmod 755 $T/sh/devplug
printf '#!/bin/sh\necho "$* left=$(ls /run/rudolf/btfiles 2>/dev/null | grep -Ec "^(recv|out-|t-)") stage=$(ls -d %s/*/.rudolf-bt 2>/dev/null | wc -l) procs=$(pgrep -c -u 956)" >> %s/home.log; echo locked\n' $R $T > $T/root/drives-home; chmod 755 $T/root/drives-home
t() { FSU_MAP=$T/map $T/t $R $T/ls.json "$@" 2>>$T/err; }
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; nap 1.1; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; t SYNC >/dev/null; }
peer() { $PY $T/obexpeer.py push $T/d "$@" 2>>$T/err; }
# the newest transfer's field, and waiting for a state
# (these keep to names of their own: _x, so a test's own s, o or p is never changed by them)
get() { t "GET bt/files" | sed 's/^[^|]*|//' | node -e 'const t=JSON.parse(require("fs").readFileSync(0,"utf8")).transfers[0]||{};console.log(t[process.argv[1]]??"")' "$1"; }
st() { for _i in $(seq ${2:-120}); do _s=$(get state); for _w in $1; do [ "$_s" = "$_w" ] && return 0; done; nap 0.1; done; return 1; }
# (receiving, and the obexd running now has offered BlueZ its service: the stand-in writes down its process)
on() { for _i in $(seq 100); do _p=$(pgrep -f 'obexd.*-r /in'); hs "$(t "GET bt/files")" '"receive":{"on":true' && [ -n "$_p" ] && grep -q "^profile .* $_p\$" $T/d/log 2>/dev/null && return 0; nap 0.1; done; return 1; }
off() { for _i in $(seq 60); do hs "$(t "GET bt/files")" "\"receive\":{\"on\":false,\"why\":\"$1\"" && return 0; nap 0.1; done; return 1; }
quiet() { for _i in $(seq 60); do pgrep -u 956 >/dev/null || return 0; nap 0.1; done; return 1; }
dbus-daemon --config-file=$T/dbus-system.conf --nofork --nopidfile >$T/bus.log 2>&1 & BUSP=$!
for i in $(seq 50); do [ -S /run/dbus/system_bus_socket ] && break; nap 0.1; done
$PY $T/obexpeer.py bluez $T/d >$T/bluez.log 2>&1 & BZP=$!
for i in $(seq 50); do [ -S $T/d/ctl ] && break; nap 0.1; done
bye() { $T/root/drives home-lock $A >/dev/null 2>&1; kill $BZP $BUSP 2>/dev/null; nap 0.5; [ -n "$KEEP" ] && cp $T/obexd.log $T/err $T/bluez.log $T/d/log $KEEP 2>/dev/null; for m in /home/acct1001 /home/acct1002 $R; do umount $m 2>/dev/null; done; rm -rf "${T:?}"; }
trap bye EXIT
D=$AH/Downloads; printf %s $PH > $T/d/peer
head -c 3000000 /dev/urandom > $T/photo; head -c 200000 /dev/urandom > $T/small

# ---- A. when files are received at all
sess ""; o=$(t "GET bt/files" "POST bt/files/send?mac=$PH <$T/map" "POST bt/files/receive?on=1" "POST bt/files/answer?id=00000000&ok=1")
ok "1. nobody signed in: nothing received, sent or answered (403), and no program runs" "$(hs "$o" '"on":false,"why":"nobody"' && [ "$(echo "$o" | grep -c ' 403 ')" = 3 ] && ! pgrep -u 956 >/dev/null && echo 1)" "$o"
sess $A; off device; a=$?; ok "2. Ann signed in, with an iPhone and a mouse paired: no device that sends files, so obexd does not run" "$([ $a = 0 ] && ! pgrep -u 956 >/dev/null && [ -e /run/rudolf/btfiles/recv ] && echo 1)" "$(t "GET bt/files")"
phone; on; a=$?; ok "3. a phone is paired: from then on files are received, without a new sign-in" "$([ $a = 0 ] && [ "$(grep -c '^profile' $T/d/log)" = 1 ] && grep -q '^profile 00001105' $T/d/log && echo 1)" "a=$a $(pgrep -af obex) $(t "GET bt/files"; cat $T/d/log $T/obexd.log $T/health)"
[ $F = 0 ] || { echo "btfiles164: nothing more can be tried"; exit 1; }
o=$(t "GET bt/files/devices"); ok "4. the paired devices: the phone takes files, the iPhone and the mouse do not, one only seen is not there" "$(hs "$o" "\"mac\":\"$PH\",\"name\":\"Ann _Pixel_\",\"takes\":true" && hs "$o" '"name":"iPhone","takes":false' && hs "$o" '"name":"Mouse","takes":false' && ! hs "$o" Seen && echo 1)" "$o"
o=""; for p in $(pgrep -u 956); do o="$o
$(tr '\0' ' ' < /proc/$p/cmdline)
$(grep -E '^(Uid|Gid|Groups|Cap|NoNew|Seccomp:)' /proc/$p/status)
missing $(ls /proc/$p/root/persist /proc/$p/root/home /proc/$p/root/proc /proc/$p/root/run/rudolf 2>&1 | grep -c 'No such')"; done
ok "5. rudolf-obex and obexd: the user 956, no groups, no capabilities, no new privileges, a filter, and a file system of their own without homes, /persist, /proc or rudolfd's folder" \
	"$([ "$(pgrep -c -u 956)" = 2 ] && hs "$o" 'obexd -n -p bluetooth,filesystem,opp -r /in' && [ "$(echo "$o" | grep -c '^Uid:	956	956	956	956')" = 2 ] && [ "$(echo "$o" | grep -Ec '^Groups:[ 	]*$')" = 2 ] && [ "$(echo "$o" | grep -E '^Cap(Prm|Eff|Inh|Amb)' | grep -vc 0000000000000000)" = 0 ] && [ "$(echo "$o" | grep -c 'NoNewPrivs:	1')" = 2 ] && [ "$(echo "$o" | grep -c 'Seccomp:	2')" = 2 ] && [ "$(echo "$o" | grep -c '^missing 4$')" = 2 ] && echo 1)" "$o"

# ---- B. a file offered
peer 'IMG 1.jpg' $T/photo > $T/o1 & P=$!; st asking; o=$(t "GET bt/files"); ls -A $AH/.rudolf-bt/in > $T/l; ls $D >> $T/l
ok "6. a photo offered by the phone: asked about, with the phone's name, the file's and its size; nothing of it is written yet" "$(hs "$o" '"device":"Ann _Pixel_","name":"IMG 1.jpg","state":"asking"' && hs "$o" '"size":3000000' && [ ! -s $T/l ] && grep -q 'btfile {"id":"[0-9a-f]*","dir":"in","state":"asking"}' /run/rudolf/events && echo 1)" "$o $(cat $T/l)"
I=$(get id); o=$(t "POST bt/files/answer?id=$I&ok=1"); st "done failed"; wait $P; o2=$(t "GET bt/files" "POST bt/files/answer?id=$I&ok=1")
ok "7. yes: whole in Ann's Downloads, hers, readable, its path said; the phone was told so; a second yes is too late (409)" "$(hs "$o" ' 200 ' && cmp -s $T/photo "$D/IMG 1.jpg" && [ "$(stat -c %u:%g:%a "$D/IMG 1.jpg")" = 1001:1001:644 ] && hs "$o2" "\"path\":\"$D/IMG 1.jpg\"" && hs "$o2" '"done":3000000' && hs "$o2" ' 409 ' && hs "$(cat $T/o1)" 'put a0' && [ -z "$(ls -A $AH/.rudolf-bt/in)" ] && echo 1)" "$o $o2 $(cat $T/o1) $(ls -la $D)"
o=$(t "GET fs/hash?path=$D/IMG 1.jpg" "GET fs/list?path=$AH/.rudolf-bt"); ok "8. File Explorer reads it there; the staging folder is none of its places (hidden: 403)" "$(hs "$o" "$(sha256sum < $T/photo | cut -d' ' -f1)" && hs "$o" ' 403 ' && echo 1)" "$o"
yes() { st asking && t "POST bt/files/answer?id=$(get id)&ok=1" >/dev/null; }   # (the newest is asked: yes)
peer 'IMG 1.jpg' $T/small > $T/o1 & P=$!; yes; st "done failed"; wait $P
ok "9. another of the same name: saved beside it, never over it" "$(cmp -s $T/photo "$D/IMG 1.jpg" && cmp -s $T/small "$D/IMG 1 (2).jpg" && hs "$(get path)" 'IMG 1 (2).jpg' && echo 1)" "$(ls -la $D) $(cat $T/o1)"
peer 'no.jpg' $T/small > $T/o1 & P=$!; st asking; t "POST bt/files/answer?id=$(get id)&ok=0" >/dev/null; st "refused failed"; s=$(get state); wait $P
ok "10. no: the phone is told it was refused, nothing is written" "$([ "$s" = refused ] && hs "$(cat $T/o1)" 'put c' && ! ls $D | grep -q no.jpg && [ -z "$(ls -A $AH/.rudolf-bt/in)" ] && echo 1)" "$s $(cat $T/o1) $(ls $D)"
peer 'late.jpg' $T/small > $T/o1 & P=$!; st asking; st "failed done" 600; s=$(get state); w=$(get why); wait $P
ok "11. no answer for 45 s: refused (obexd itself would have taken it), nothing written" "$([ "$s" = failed ] && hs "$w" 'not answered' && hs "$(cat $T/o1)" 'put c' && ! ls $D | grep -q late && echo 1)" "$s $w $(cat $T/o1)"
printf %s $NO > $T/d/peer; n=$(grep -c asking /run/rudolf/events); o=$(peer x.jpg $T/small); printf 'AA:BB:CC:99:99:99' > $T/d/peer; o="$o $(peer x.jpg $T/small)"; printf %s $PH > $T/d/peer
ok "12. a device that is not paired, and one BlueZ has never seen: refused without a question" "$([ "$(echo "$o" | grep -o 'put c[0-9]' | wc -l)" = 2 ] && [ "$(grep -c asking /run/rudolf/events)" = "$n" ] && [ "$(get name)" = late.jpg ] && echo 1)" "$o"
o=$(peer x $T/small get; peer x $T/small raw=ff0003; peer x $T/small raw=02ffff0100; peer '../../etc/cron.d/evil' $T/small)
ok "13. a phone that asks for a file instead, or sends nonsense: nothing given, obexd goes on; a name with \"/\" refused by obexd itself" "$(hs "$o" 'get c' && hs "$o" 'raw' && hs "$o" 'put c0' && [ "$(get name)" = late.jpg ] && [ "$(pgrep -c -u 956)" = 2 ] && echo 1)" "$o"
for n in '..\x5c..\x5cevil.exe' '.bashrc' 'photo\xe2\x80\xaegpj.exe' 'a\x09b\x0a"c".txt' "$(printf 'x%.0s' $(seq 300)).jpeg"; do peer "$n" $T/small > $T/o1 & P=$!; yes; st "done failed"; get name >> $T/names; wait $P; done
ok "14. hostile names made plain: the last part only, no dot in front, no control characters, none that turn the text around, its ending kept" "$([ "$(sed -n '1,4p' $T/names | tr '\n' '|')" = 'evil.exe|bashrc|photo_gpj.exe|a b _c_.txt|' ] && [ "$(sed -n 5p $T/names | wc -c)" = 201 ] && hs "$(sed -n 5p $T/names)" .jpeg && [ -z "$(ls -A $D | grep '^\.')" ] && [ ! -e $AH/.bashrc ] && echo 1)" "$(cat $T/names) $(ls -A $D)"
peer 'cut.bin' $T/photo cut=500000 > $T/o1 & P=$!; yes; st "failed done"; s=$(get state)$(get why); wait $P; peer 'lie.bin' $T/photo size=1000 > $T/o2 & P=$!; yes; st "failed done"; s2=$(get state)$(get why); wait $P; peer 'ab.bin' $T/photo abort=500000 > $T/o3 & P=$!; yes; st "failed done"; s3=$(get state); wait $P
ok "15. cut off half way, longer than it said, taken back: said, and none of it in Downloads or left in the staging folder" "$([ "$s" = 'failedit was cut off' ] && hs "$s2" failed && [ "$s3" = failed ] && ! ls $D | grep -Eq 'cut|lie|ab\.bin' && [ -z "$(ls -A $AH/.rudolf-bt/in)" ] && echo 1)" "$s|$s2|$s3 $(ls -A $D $AH/.rudolf-bt/in) $(cat $T/o1 $T/o2 $T/o3) $(t "GET bt/files" | cut -c1-900)"
on; peer 'unsaid.bin' $T/photo nosize > $T/o1 & P=$!; yes; st "failed done"; s=$(get state); wait $P; : > $T/empty; peer empty.txt $T/empty > $T/o2 & P=$!; yes; st "failed done"; s2=$(get state); wait $P
ok "16. a phone that does not say the size, and an empty file: taken" "$([ "$s" = done ] && cmp -s $T/photo $D/unsaid.bin && [ "$s2" = done ] && [ -e $D/empty.txt ] && [ ! -s $D/empty.txt ] && echo 1)" "$s $s2 $(cat $T/o1 $T/o2) $(get why)"
peer 'two1.bin' $T/small two=$T/photo > $T/o1 & P=$!; yes; for i in $(seq 80); do [ "$(get name)" = photo ] && break; nap 0.1; done; st asking; a=$?; t "POST bt/files/answer?id=$(get id)&ok=1" >/dev/null; st done; wait $P
ok "17. two files in one connection: each is asked about" "$([ $a = 0 ] && cmp -s $T/small $D/two1.bin && cmp -s $T/photo $D/photo && echo 1)" "$a $(cat $T/o1) $(ls $D)"
peer 'big.bin' $T/photo size=3000000000 > $T/o1 & P=$!; st "failed asking"; s=$(get state)$(get why); wait $P
ok "18. a file there is no room for: refused at once, said" "$(hs "$s" 'no room' && hs "$(cat $T/o1)" 'put c' && echo 1)" "$s $(cat $T/o1)"
peer 'slow.bin' $T/photo hold=4 > $T/o1 & P=$!; yes; st active; for i in $(seq 30); do [ "$(get done)" -gt 0 ] && break; nap 0.1; done; d=$(get done); o=$(t "POST bt/files/cancel?id=$(get id)"); st "cancelled done failed"; s=$(get state); wait $P
ok "19. stopped half way by Ann: how far it was is told, and nothing is left" "$([ "$d" -gt 0 ] && hs "$o" stopped && [ "$s" = cancelled ] && [ ! -e $D/slow.bin ] && echo 1)" "$d $o $s $(cat $T/o1) $(t "GET bt/files" | cut -c1-600)"

# ---- C. the lock, Bluetooth off, the setting, another sign-in
on; mkdir -p /run/rudolf/usbhold; : > /run/rudolf/usbhold/locked; off locked; a=$?; quiet; b=$?; o=$(peer x.jpg $T/small; t "POST bt/files/send?mac=$PH <$T/map")
rm /run/rudolf/usbhold/locked; on; c=$?; ok "20. the screen locked: obexd ends, nothing is offered or sent (423); unlocked: it is back" "$([ $a$b$c = 000 ] && hs "$o" ' 423 ' && ! hs "$o" 'put a0' && echo 1)" "$a$b$c $o"
peer 'lk.bin' $T/photo hold=3 > $T/o1 & P=$!; yes; st active; nap 0.5; : > /run/rudolf/usbhold/locked; st "done failed"; s=$(get state); off locked; a=$?; quiet; b=$?; wait $P; rm /run/rudolf/usbhold/locked; on
ok "21. a file on its way when the screen locks is let finish, then obexd ends" "$([ "$s$a$b" = done00 ] && cmp -s $T/photo $D/lk.bin && echo 1)" "$s $a $b $(cat $T/o1)"
peer 'lq.bin' $T/small > $T/o1 & P=$!; st asking; : > /run/rudolf/usbhold/locked; $T/root/drives bt-answer $(get id) yes 2>$T/e; a=$?; off locked; s=$(get state); wait $P; rm /run/rudolf/usbhold/locked; on
ok "21b. a question that waits when the screen locks: no yes is taken (4), and it ends" "$([ "$a" = 4 ] && hs "refused failed" "$s" && [ ! -e $D/lq.bin ] && ! hs "$(cat $T/o1)" 'put a0' && echo 1)" "$a $s $(cat $T/o1)"
: > /persist/etc/bluetooth-off; t SYNC >/dev/null; off bluetooth; a=$?; quiet; b=$?; rm /persist/etc/bluetooth-off; t SYNC > /dev/null; on; c=$?; ok "22. Bluetooth turned off: obexd ends; on again: back" "$([ $a$b$c = 000 ] && echo 1)" "$a$b$c"
o=$(t "POST bt/files/receive?on=0" "GET bt/files"); quiet; a=$?; sess $B; on; b=$?; sess $A; nap 1; o2=$(t "GET bt/files"); o3=$(t "POST bt/files/receive?on=1"); on; c=$?
ok "23. Ann turns receiving off: remembered for her, not for Bob; then on again" "$([ $a$b$c = 000 ] && hs "$o" '"on":false,"why":"off"' && hs "$o2" '"why":"off"' && [ ! -s /persist/etc/rudolf/bt-files-off ] && echo 1)" "$a$b$c $o $o2 $o3 $(cat /persist/etc/rudolf/bt-files-off)"
sess $B; on; o=$(t "GET bt/files"); peer b.jpg $T/small > $T/o1 & P=$!; yes; st done; wait $P; I=$(get id); sess $A; o2=$(t "GET bt/files" "POST bt/files/answer?id=$I&ok=1" "POST bt/files/cancel?id=$I")
ok "24. Bob signed in: Ann's transfers are not told; a file goes to his Downloads, as his; nor are his told to her" "$(hs "$o" '"transfers":[]' && cmp -s $T/small $BH/Downloads/b.jpg && [ "$(stat -c %u $BH/Downloads/b.jpg)" = 1002 ] && hs "$o2" '"transfers":[]' && [ "$(echo "$o2" | grep -c ' 409 ')" = 2 ] && [ ! -e $BH/.rudolf-bt ] && echo 1)" "$o $o2 $(ls -la $BH)"
sess guest; nap 1; o=$(t "GET bt/files" "POST bt/files/receive?on=1"); ok "25. Guest takes no files by Bluetooth" "$(hs "$o" '"why":"nobody"' && hs "$o" ' 403 ' && ! pgrep -u 956 >/dev/null && echo 1)" "$o"
sess $A; on; peer 'so.bin' $T/photo hold=20 > $T/o1 & P=$!; yes; st active; nap 0.5; : > $T/home.log; $T/root/drives home-lock $A >/dev/null; kill $P 2>/dev/null; wait $P
ok "26. a sign-out in the middle of one: all of it ended and deleted before the account's folder is locked" "$(hs "$(cat $T/home.log)" "lock $A left=0 stage=0 procs=0" && [ ! -e $D/so.bin ] && ! grep -q rudolf-obex /proc/mounts && echo 1)" "$(cat $T/home.log) $(ls -la $AH /run/rudolf/btfiles)"

# ---- D. sent to the phone
sess $A; on; G=$T/d/got; printf 'hello\n' > $AH/Pictures/note.txt; cp $T/photo "$AH/Pictures/Über 1.jpg"; chown -R 1001:1001 $AH/Pictures; chmod 600 $AH/Pictures/*
printf '%s\n%s\n' "/home/acct1001/Pictures/note.txt" "$AH/Pictures/Über 1.jpg" > $T/b1; o=$(t "POST bt/files/send?mac=$PH <$T/b1"); st "done failed" 300; o2=$(t "GET bt/files"); nap 0.5
ok "27. two of Ann's files sent to the phone, in one connection: whole, under their names; nothing left of the copies" "$(hs "$o" '"id":"' && hs "$o2" '"state":"done"' && hs "$o2" '"n":2,"of":2' && cmp -s $T/photo "$G/Über 1.jpg" && [ "$(cat $G/note.txt)" = hello ] && ! ls -d $AH/.rudolf-bt/out-* >/dev/null 2>&1 && echo 1)" "$o $o2 $(cat $T/d/log; ls -la $G $AH/.rudolf-bt; tail -5 $T/obexd.log)"
echo refuse > $T/d/mode; t "POST bt/files/send?mac=$PH <$T/b1" >/dev/null; st "done failed" 300; s=$(get state)$(get why); echo nosvc > $T/d/mode; t "POST bt/files/send?mac=$PH <$T/b1" >/dev/null; st "done failed" 300; s2=$(get why); echo cut > $T/d/mode; tail -1 $T/b1 > $T/b2; t "POST bt/files/send?mac=$PH <$T/b2" >/dev/null; st "done failed" 300; s3=$(get why)
ok "28. refused on the phone, a device that takes none now, one gone half way: each said in words" "$(hs "$s" 'failedthe device did not take it' && hs "$s2" 'does not take files' && hs "$s3" 'cut off' && echo 1)" "$s|$s2|$s3 $(t "GET bt/files" | cut -c1-1200)"
echo wait > $T/d/mode; t "POST bt/files/send?mac=$PH <$T/b1" >/dev/null; st waiting; a=$?; I=$(get id); p=$(pgrep -f 'obexd.*-r /out' | head -1); o2=$(grep -c system_bus /proc/$p/mountinfo); o=$(t "POST bt/files/cancel?id=$I"); st cancelled; b=$?; for i in $(seq 50); do pgrep -f 'obexd.*-r /out' >/dev/null || break; nap 0.1; done
ok "29. waiting for the yes on the phone, then stopped: its own obexd, without the system bus, ended" "$([ $a$b = 00 ] && [ -n "$p" ] && [ "$o2" = 0 ] && hs "$o" stopped && ! pgrep -f 'obexd.*-r /out' >/dev/null && echo 1)" "$a$b $o $o2"
for i in 1 2 3; do t "POST bt/files/send?mac=$PH <$T/b1" >/dev/null; done; o=$(t "POST bt/files/send?mac=$PH <$T/b1"); for i in $(t "GET bt/files" | grep -o '"id":"[0-9a-f]*"' | cut -d'"' -f4); do t "POST bt/files/cancel?id=$i" >/dev/null; done; rm $T/d/mode
for i in $(seq 80); do ls /run/rudolf/btfiles/out-* >/dev/null 2>&1 || break; nap 0.1; done; ok "30. at most three at a time (429)" "$(hs "$o" ' 429 ' && echo 1)" "$o"
echo x > $BH/secret; ln -s /etc/shadow $AH/Pictures/l; mkdir -p $AH/.ssh $AH/Pictures/fo; echo key > $AH/.ssh/id; chown -R 1001:1001 $AH/.ssh $AH/Pictures/fo; echo r > $AH/Pictures/root; chmod 600 $AH/Pictures/root
try() { printf '%s\n' "$@" > $T/b3; t "POST bt/files/send?mac=${M:-$PH} <$T/b3" | cut -d' ' -f2; }
n=$(grep -c '^offer' $T/d/log); o="$(try /etc/shadow; try $AH/Pictures/l; try $AH/.ssh/id; try $AH/Pictures/../.ssh/id; try $BH/secret; try /run/rudolf/home-session; try /persist/etc/rudolf/bt-files-off; try $AH/Pictures/root; try $AH/Pictures/fo; try $AH/Pictures/none; try $AH/Pictures/note.txt /etc/shadow; M=$IP; try $AH/Pictures/note.txt; M=$NO; try $AH/Pictures/note.txt; M=x; try $AH/Pictures/note.txt; M=; for i in $(seq 33); do cp $AH/Pictures/note.txt $AH/Pictures/n$i.txt; done; chown 1001 $AH/Pictures/n*.txt; try $(seq 33 | sed "s|.*|$AH/Pictures/n&.txt|"))"; : > $T/b3; o="$o $(t "POST bt/files/send?mac=$PH <$T/b3" "GET bt/files/send?mac=$PH" | cut -d' ' -f2)"; nap 1
ok "31. never sent: the system's secrets, by a path, a link or \"..\"; a hidden file, another account's, rudolfd's; one Ann may not read, a folder, one not there, one bad among good; to a device that takes none or is not paired; more than 32; none" "$([ "$(echo $o | cut -d' ' -f1-3,5-)" = '403 403 403 403 403 403 403 400 404 403 404 404 400 400 400 405' ] && hs '400 403' "$(echo $o | cut -d' ' -f4)" && [ "$(grep -c '^offer' $T/d/log)" = "$n" ] && ! ls $G | grep -Eq 'shadow|^l$|^id$|secret' && echo 1)" "$(echo $o) $(ls $G)"
$T/root/drives bt-send $PH </dev/null 2>$T/e; a=$?; $T/root/drives bt-send "$PH;x" 2>>$T/e; b=$?; $T/root/drives bt-answer zz yes 2>>$T/e; c=$?; $T/root/drives bt-answer 00000000 maybe 2>>$T/e; d=$?; $T/root/drives bt-files maybe 2>>$T/e; e=$?; $T/root/drives bt-x 2>>$T/e; f=$?
ok "32. ...the helper refuses by itself too" "$([ $a$b$c$d$e$f = 222222 ] && echo 1)" "$a$b$c$d$e$f $(cat $T/e)"
sess guest; echo g > /home/rudolf/Downloads/g.txt; chown 1000 /home/rudolf/Downloads/g.txt; try /home/rudolf/Downloads/g.txt >/dev/null; st "done failed" 300; s=$(get state); ok "33. Guest may send a file of its own" "$([ "$s" = done ] && [ "$(cat $G/g.txt)" = g ] && echo 1)" "$s $(get why)"

# ---- E. the confinement, the bus, a staging folder put there before
sess $A; on
o=$(unshare -m sh -c "mount -t tmpfs none /mnt; chown 956 /mnt; setpriv --reuid 956 --regid 956 --clear-groups --no-new-privs $T/d/rudolf-obex confine-test 4>/dev/null </dev/null" 2>&1)
ok "34. their confinement: files elsewhere, folders, links, modes, the internet, programs, processes, signals, keys, shared memory all refused to both (and Bluetooth, sockets and any file to rudolf-obex)" "$([ "$(echo "$o" | grep -c ': ')" -ge 40 ] && [ "$(echo "$o" | grep ALLOWED | grep -Evc '^(home|persist|proc|run/rudolf): ')" = 0 ] && echo 1)" "$o"
o=$(setpriv --reuid 956 --regid 956 --clear-groups $PY -c "
import dbus; b = dbus.SystemBus()
for f in (lambda: dbus.Interface(b.get_object('org.bluez', '/org/bluez', introspect=False), 'org.bluez.Adapter1').RemoveDevice(), lambda: b.call_blocking(':1.0', '/', 'x.y', 'Z', '', ()), lambda: dbus.Interface(b.get_object('org.bluez', '/org/bluez', introspect=False), 'org.bluez.ProfileManager1').RegisterProfile('/x', 'u', dbus.Dictionary({}, signature='sv'))):
    try: f(); print('went')
    except dbus.DBusException as e: print(e.get_dbus_name().split('.')[-1])
" 2>&1); ok "35. the system bus's policy: obexd's user may offer BlueZ its profile, and nothing else of BlueZ's" "$([ "$(echo $o)" = 'AccessDenied AccessDenied went' ] && ! grep -q REACHED $T/d/log && ! grep -i 'unknown user' $T/bus.log && echo 1)" "$o $(cat $T/bus.log)"
SF="${AH:?}/.rudolf-bt"; t "POST bt/files/receive?on=0" >/dev/null; quiet; nap 0.5; ln -s /etc "$SF"; t "POST bt/files/receive?on=1" >/dev/null; off folder; a=$?; s="$(ls -ld /etc)"; unlink "$SF"; mkdir "$SF"; chown 1001 "$SF"; t SYNC >/dev/null; nap 1; off folder; b=$?; rmdir "$SF"; t SYNC >/dev/null; on; c=$?
ok "36. a link or a folder of the account's own in the staging folder's place: not used, nothing received, until it is gone" "$([ $a$b$c = 000 ] && hs "$s" 'root root' && echo 1)" "$a$b$c $s"
kill -9 $(pgrep -f 'obexd.*-r /in'); nap 2; on; a=$?; peer after.jpg $T/small > $T/o1 & P=$!; yes; st "done failed"; s=$(get state); wait $P
ok "37. obexd crashes: started again by itself, and files come again" "$([ "$a$s" = 0done ] && cmp -s $T/small $D/after.jpg && echo 1)" "$a $s $(cat $T/o1) $(t "GET bt/files" | cut -c1-600) $(tail -4 $T/d/log) $(pgrep -af obex)"
ok "38. in System health: that a file came or went and by which device, no file's name" "$(grep -q 'a file from Ann _Pixel_ was saved' $T/health && grep -q '2 files were sent to Ann' $T/health && ! grep -q 'jpg\|note.txt\|\.bin' $T/health && echo 1)" "$(cat $T/health)"
ok "39. only the desktop's group reads what is under way" "$([ "$(stat -c '%u:%g:%a' /run/rudolf/btfiles)" = 0:1000:750 ] && [ "$(stat -c '%u:%g:%a' /run/rudolf/btfiles/t-$(get id))" = 0:1000:640 ] && echo 1)" "$(ls -la /run/rudolf/btfiles)"
P=$(pgrep -u 956 | tr '\n' ' ')$(sed 's/.*"pid":\([0-9]*\).*/\1/' /run/rudolf/btfiles/recv); m=0; for p in $P; do x=$(awk '/^Pss:/{s+=$2} END{print s+0}' /proc/$p/smaps_rollup); m=$((m+x)); done; echo "     while files are received: $m KB (proportional) in $(echo $P | wc -w) processes"
echo "btfiles164: $((N-F))/$N"; [ $F = 0 ]
