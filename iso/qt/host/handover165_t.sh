#!/bin/sh
# 1.6.5 (the owner's Asus, 2027-01-01: a photo chosen in Discord: "file cannot be empty"): the Rudolf portal hands a chosen file to a
# Flatpak app whose closed space does not show it. This tree's rudolf-portal on a private session bus, the stand-in app (portalstand.c)
# in a space of its own (bwrap: no home, only its own folder, /.flatpak-info, Flatpak's note of the instance), an account's home apart
# from /home/rudolf, whose Pictures are the account's (a bind, as rudolfd makes them). The desktop's answers are played by hand.
#   1. a file it cannot see: the app is given a path that is there in its space, whole; nothing else of the folder is
#   2. an app that may see the account's Pictures: that path, nothing copied   3. an app outside Flatpak: the path as it was
#   4. a save: what the app writes comes to where the person chose, also when written again, also put there by a rename
#   5. an opened file the app writes: brought back; changed meanwhile by another: kept, the app's beside it
#   6. links the app made in its own folder are not followed   7. the copies go after the app   8. cancelled: as before
# Needs root (namespaces), gcc, GLib's headers, dbus-daemon, bwrap.   sh handover165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd)
if [ "$HAND165_NS" != 1 ]; then
	[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
	for c in dbus-daemon unshare bwrap; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
	exec env HAND165_NS=1 unshare -m --propagation private sh "$0" "$@"
fi
T=$(mktemp -d /tmp/hand165.XXXXXX); PIDS=""
CP=; # (built before /home is covered: the repository may be in it, as on GitHub's runner)
gcc -O2 -w -o $T/rp ${PORTAL_C:-$HERE/../../sys/rudolf-portal.c} $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto || { echo "FAIL build rudolf-portal"; exit 1; }
gcc -O2 -static -o $T/ps $HERE/../portalstand.c || { echo "FAIL build portalstand"; exit 1; }
mkdir -p /run/rudolf && mount -t tmpfs -o mode=755 none /run/rudolf && mount -t tmpfs -o mode=755 none /home || { echo "FAIL: no private folders"; exit 1; }
trap '[ -n "$CP" ] && kill -9 $CP; for p in $PIDS; do kill $p 2>/dev/null; done; umount /home/rudolf/Pictures 2>/dev/null; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-60} ]; do eval "$1" && return 0; timeout 0.1 tail -f /dev/null; i=$((i+1)); done; return 1; }
H=/home/acct1002; A=org.example.Chat; APPD=$H/.var/app/$A
mkdir -p $H/Pictures /home/rudolf/Pictures $APPD/cache $T/rt/.flatpak/77; chmod 700 $T/rt; mount --bind $H/Pictures /home/rudolf/Pictures
head -c 2013408 /dev/urandom > "$H/Pictures/my photo.png"; echo other > $H/Pictures/other.png
export HOME=$H XDG_RUNTIME_DIR=$T/rt DBUS_SESSION_BUS_ADDRESS=unix:path=$T/rt/bus RUDOLF_PORTAL_HAND_KEEP=1 PORTALSTAND_HOLD=1
dbus-daemon --session --fork --nopidfile --print-pid --address=$DBUS_SESSION_BUS_ADDRESS > $T/dpid; PIDS="$(cat $T/dpid)"
$T/rp > $T/rp.log 2>&1 & PIDS="$PIDS $!"
R=/run/rudolf/portal; w8 'grep -q ready $T/rp.log'
printf '[Application]\nname=%s\n\n[Instance]\ninstance-id=77\n' $A > $T/info
BB=$(command -v busybox) || { echo "SKIP: needs busybox"; exit 0; }
# the app: its space stays (sh); the stand-in asks in it and keeps its place on the bus while it runs; "in" runs something in the same space
space() {   # more bwrap arguments
	rm -f $T/pid $T/rt/.flatpak/77/bwrapinfo.json; mkdir -p $T/app
	bwrap --die-with-parent --unshare-pid --tmpfs / --dir /tmp --proc /proc --dev /dev --ro-bind /usr /usr --ro-bind-try /lib /lib --ro-bind-try /lib64 /lib64 --ro-bind $BB /bin/busybox --symlink busybox /bin/sh --ro-bind $T/ps /bin/ps1 --ro-bind $T/info /.flatpak-info \
		--bind $T/rt/bus $T/rt/bus --bind $APPD $APPD --bind $T/app /log "$@" --setenv PORTALSTAND_DIR /log --info-fd 3 /bin/sh -c 'while :; do /bin/busybox sleep 1; done' 3> $T/rt/.flatpak/77/bwrapinfo.json & SP=$!; PIDS="$PIDS $SP"
	w8 'grep -q child-pid $T/rt/.flatpak/77/bwrapinfo.json'; CP=$(sed -n 's/.*"child-pid": *\([0-9]*\).*/\1/p' $T/rt/.flatpak/77/bwrapinfo.json); w8 '[ -e /proc/$CP/root/log ] && [ -e /proc/$CP/root/.flatpak-info ]'; }
in_() { nsenter -t $CP -m -p -r -w env PORTALSTAND_DIR=/log DBUS_SESSION_BUS_ADDRESS=$DBUS_SESSION_BUS_ADDRESS "$@"; }
reqs() { ls $R/req 2>/dev/null | grep '\.json$' | sed 's/\.json$//' | while read i; do grep -q '"kind":"notify"' $R/req/$i.json || echo $i; done; }
answer() { printf '%s' "$2" > $R/resp/$1.json.t && mv $R/resp/$1.json.t $R/resp/$1.json && rm -f $R/req/$1.json; }
# ask WORD URI [NAME]: the stand-in asks, the desktop answers URI; U the path it was given, and it stays on the bus (HOLD) until let go
ask() { : > $T/app/portalstand.log; in_ /bin/ps1 $1 $3 > $T/out 2>&1 & AP=$!; PIDS="$PIDS $AP"; w8 '[ -n "$(reqs)" ]' 50; id=$(reqs | head -1); answer $id "$2"; w8 'grep -q "response\|error" $T/app/portalstand.log' 80
	L=$(cat $T/app/portalstand.log); U=$(echo "$L" | sed -n "s/.*'file:\/\/\([^']*\)'.*/\1/p" | sed 's/%20/ /g'); }
let() { touch $T/app/go; wait $AP 2>/dev/null; rm -f $T/app/go; }
files() { find $APPD -type f -path '*rudolf-files*' 2>/dev/null | wc -l; }

space
P='/home/rudolf/Pictures/my%20photo.png'
ask open "{\"response\":0,\"uris\":[\"file://$P\"]}"
want=$(sha256sum < "$H/Pictures/my photo.png"); got=$(in_ /bin/busybox cat "$U" 2>/dev/null | sha256sum)
ok "1a. a photo the app's space does not show: it is given a path that is there, with every byte, under its name" "$([ "$want" = "$got" ] && [ "${U##*/}" = "my photo.png" ] && echo 1)" "$U $L $(cat $T/rp.log)"
ok "1b. that one file only: nothing else of the folder" "$(! in_ /bin/busybox ls /home/rudolf >/dev/null 2>&1 && [ "$(files)" = 1 ] && echo 1)" "$(files)"
in_ /bin/sh -c "cat '$U' > /dev/null"
timeout 0.5 tail -f /dev/null; ok "1c. only read: the original untouched, no second file" "$([ "$(ls $H/Pictures | wc -l)" = 2 ] && [ "$want" = "$(sha256sum < "$H/Pictures/my photo.png")" ] && echo 1)" "$(ls -la $H/Pictures)"
# ---- 5. it is written by the app
in_ /bin/sh -c "echo edited > '$U'"; w8 '[ "$(cat "$H/Pictures/my photo.png")" = edited ]' 40
ok "5a. an opened file the app writes: brought back to the original" "$([ "$(cat "$H/Pictures/my photo.png")" = edited ] && [ "$(ls $H/Pictures | wc -l)" = 2 ] && echo 1)" "$(ls -la $H/Pictures) $(cat $T/rp.log)"
timeout 0.2 tail -f /dev/null; echo "by another program" > "$H/Pictures/my photo.png"; in_ /bin/sh -c "echo edited-2 > '$U'"; w8 '[ -e "$H/Pictures/my photo (2).png" ]' 40
ok "5b. the original changed meanwhile: it is kept, the app's beside it" "$([ "$(cat "$H/Pictures/my photo.png")" = "by another program" ] && [ "$(cat "$H/Pictures/my photo (2).png")" = edited-2 ] && echo 1)" "$(ls -la $H/Pictures)"
let; w8 '[ "$(files)" = 0 ]' 50
ok "7. the app gone: its copies go" "$([ "$(files)" = 0 ] && [ -z "$(ls $APPD/cache/rudolf-files)" ] && echo 1)" "$(find $APPD) $(cat $T/rp.log)"
# ---- 4. saving
ask save '{"response":0,"uris":["file:///home/rudolf/Pictures/from%20chat.txt"]}' "from_chat.txt"
in_ /bin/sh -c "echo one > '$U'"; w8 '[ "$(cat "$H/Pictures/from chat.txt" 2>/dev/null)" = one ]' 40
ok "4a. a save: what the app writes comes to where the person chose" "$([ "$(cat "$H/Pictures/from chat.txt" 2>/dev/null)" = one ] && echo 1)" "$U $L $(cat $T/rp.log)"
in_ /bin/sh -c "echo two > '${U%/*}/x.part'; mv '${U%/*}/x.part' '$U'"; w8 '[ "$(cat "$H/Pictures/from chat.txt")" = two ]' 40
ok "4b. ...written again through a rename (a browser's download): that too, and no part left beside it" "$([ "$(cat "$H/Pictures/from chat.txt")" = two ] && [ -z "$(find $H/Pictures -name '.rudolf-*')" ] && echo 1)" "$(ls -la $H/Pictures)"
echo secret > $H/private.txt; rm -f "$U"; ln -s $H/private.txt "$U"; in_ /bin/sh -c "echo x > '${U%/*}/y'; rm '${U%/*}/y'"; ln -s $H/private.txt "${U%/*}/z"; mv "${U%/*}/z" "$U"; timeout 1 tail -f /dev/null
ok "6a. a link in its place is not followed (nothing of the account's brought out)" "$([ "$(cat "$H/Pictures/from chat.txt")" = two ] && echo 1)" "$(cat "$H/Pictures/from chat.txt")"
let; w8 '[ -z "$(ls $APPD/cache/rudolf-files)" ]' 50; ok "6b. ...and what it points to stays when the copies go" "$([ "$(cat $H/private.txt)" = secret ] && echo 1)" ""
rm -rf $APPD/cache/rudolf-files; mkdir $H/victim; ln -s $H/victim $APPD/cache/rudolf-files
ask open '{"response":0,"uris":["file:///home/rudolf/Pictures/other.png"]}'; let
ok "6c. the app's folder for copies made a link elsewhere: nothing is written there, and it is said" "$([ -z "$(ls -A $H/victim)" ] && echo "$L" | grep -q 'response 2' && grep -q 'could not be handed' $T/rp.log && echo 1)" "$(ls -A $H/victim) $L"
rm -f $APPD/cache/rudolf-files
# ---- 8. cancelled
ask open '{"response":1}'; let
ok "8. cancelled: the answer as before, no copy" "$(echo "$L" | grep -q "response 1, .*'uris'" && [ "$(files)" = 0 ] && echo 1)" "$L"
kill -9 $CP; kill $SP; wait $SP 2>/dev/null
# ---- 2. it may see the account's Pictures
space --bind $H/Pictures $H/Pictures
ask open '{"response":0,"uris":["file:///home/rudolf/Pictures/other.png"]}'; let
ok "2a. an app that may see the account's Pictures: that path, nothing copied" "$([ "$U" = $H/Pictures/other.png ] && [ "$(files)" = 0 ] && echo 1)" "$U $L"
ask save '{"response":0,"uris":["file:///home/rudolf/Pictures/new.png"]}' new.png; let
ok "2b. ...and saves there itself" "$([ "$U" = $H/Pictures/new.png ] && echo 1)" "$U"
kill -9 $CP; kill $SP; wait $SP 2>/dev/null
space --ro-bind $H/Pictures $H/Pictures
ask save '{"response":0,"uris":["file:///home/rudolf/Pictures/new.png"]}' new.png; in_ /bin/sh -c "echo ro > '$U'"; w8 '[ "$(cat $H/Pictures/new.png 2>/dev/null)" = ro ]' 40; let
ok "2c. one that may only read them: saved through its own folder" "$([ "$(cat $H/Pictures/new.png 2>/dev/null)" = ro ] && echo 1)" "$U"
kill -9 $CP; kill $SP; wait $SP 2>/dev/null
w8 '[ "$(files)" = 0 ]' 50
# ---- 3. not a Flatpak app
mkdir -p $T/app; export PORTALSTAND_DIR=$T/app; in_() { shift; $T/ps "$@"; }
ask open "{\"response\":0,\"uris\":[\"file://$P\"]}"; let
ok "3. an app outside Flatpak: the path as it was" "$([ "$U" = "/home/rudolf/Pictures/my photo.png" ] && [ "$(files)" = 0 ] && echo 1)" "$U $L"
echo "handover165_t: $((N-F))/$N passed"; [ $F = 0 ]
