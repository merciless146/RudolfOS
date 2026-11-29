#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 5, proof 2): the mount of an account's encrypted Oracle folder over its own websites' folder in
# the desktop's browser (rudolfd-webmount.inc), on a made-up profile laid out as Chromium lays it out (proof 1,
# oraencpart63_t.js), on a real ext4 drive with the encrypt feature as RUDOLFDATA has, inside a private mount namespace. The
# sign-in and sign-out are rudolfd's own (home_unlock, home_lock), the request is oracle/inpage as rudolfd answers it; with
# WM_VIA=helper the mount goes through the drives helper and drives-home, as on the system. Needs root (a loop device).
#   sh webmount163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$WM_INNER" ] && exec env WM_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/webmount.XXXXXX)
mkdir -p /run/rudolf && mount -t tmpfs none /run/rudolf || { echo "FAIL: no tmpfs for /run/rudolf"; exit 1; }
gcc -O1 -w -o $T/t $HERE/fixtures/webmount163.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
truncate -s 96M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
# the browser's profile (its user: 1000, the desktop's), the shell's storage key with a "/" in it, as Chromium 153 made it
P=$T/prof; KEY='iBw4gKKLGv6/+Dq5d6hFwFT4QyFRJrXtWxgKfGH65sJI='; EXT=$P/Default/Storage/ext
mkdir -p "$EXT/$KEY/def" && chown -R 1000:1000 $P && chmod 700 $P
t() { WEBPROF=$P WEBUID=1000 $T/t $R "$@"; }
# what rudolfd must compute: sha256("web-a" + the id), 6 bytes, upper-case hex (shell.js partName, tabs26.js rtPart)
B() { printf 'web-a%s' "$1" | sha256sum | cut -c1-12 | tr a-f A-F; }
BOSS=uBoss1234; KID=uKid5678; BB="$EXT/$KEY/$(B $BOSS)"; KB="$EXT/$KEY/$(B $KID)"
K1=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n'); K2=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
printf %s "$K1" > $T/k1; printf %s "$K2" > $T/k2
mounted() { grep -F " $1 " /proc/self/mountinfo | grep -v '^$' | wc -l; }
ok "0. the folder's name is computed as proof 1 measured it (web-a1 -> FB032D4B2A06)" "$([ "$(printf web-a1 | sha256sum | cut -c1-12 | tr a-f A-F)" = FB032D4B2A06 ] && echo 1)"

o=$(t "UNLOCK $BOSS $T/k1" "OWS $BOSS off" "POST oracle/inpage?acct=$BOSS")
ok "1. the setting off: refused (409), nothing mounted" "$([ "$(has "$o" ' 409 ')" = 1 ] && [ "$(mounted "$BB")" = 0 ] && echo 1)" "$o"
o=$(t "OWS $BOSS on" "POST oracle/inpage?acct=$KID" "POST oracle/inpage?acct=guest")
ok "2. another account than the one signed in, and Guest: refused (403, 400)" "$([ "$(has "$o" ' 403 ')" = 1 ] && [ "$(has "$o" ' 400 ')" = 1 ] && [ "$(mounted "$KB")" = 0 ] && echo 1)" "$o"
o=$(t "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS")
ok "3. the signed-in account with the setting on: mounted over exactly its own folder ($(B $BOSS))" "$([ "$(has "$o" '"mounted":true')" = 1 ] && [ "$(mounted "$BB")" = 1 ] && echo 1)" "$o $(grep webmount /proc/self/mountinfo; grep -F "$KEY" /proc/self/mountinfo)"
ok "4. ...with no programs, device files or set-user-ID (nosuid, nodev, noexec)" "$(grep -F " $BB " /proc/self/mountinfo | grep -q 'nosuid,nodev,noexec' && echo 1)" "$(grep -F " $BB " /proc/self/mountinfo)"
ok "5. ...its folder the browser user's, made inside the account's encrypted Oracle folder" "$([ -d $T/m/oracle/$BOSS/inpage ] && [ "$(stat -c %u:%a $T/m/oracle/$BOSS/inpage)" = 1000:700 ] && echo 1)" "$(ls -la $T/m/oracle/$BOSS 2>&1)"
mkdir -p "$BB/Local Storage/leveldb"; echo 'cookie=boss-secret-63' > "$BB/Cookies"; echo 'ls=boss-secret-63' > "$BB/Local Storage/leveldb/000003.log"
ok "6. what the browser writes there lands in the encrypted folder" "$(grep -q boss-secret-63 $T/m/oracle/$BOSS/inpage/Cookies && echo 1)" "$(ls -la $T/m/oracle/$BOSS/inpage 2>&1)"
o=$(t "POST oracle/inpage?acct=$BOSS"); ok "7. asked again: already, still one mount" "$([ "$(has "$o" ' 200 ')" = 1 ] && [ "$(mounted "$BB")" = 1 ] && echo 1)" "$o"
o=$(t "POST oracle/inpage?acct=uboss1234"); ok "7a. the id in another case is the same account (the page's lower case): the mount the session's spelling" "$([ "$(has "$o" ' 200 ')" = 1 ] && [ "$(mounted "$BB")" = 1 ] && echo 1)" "$o"

o=$(t "LOCK $BOSS")
ok "8. sign-out: the mount is taken away" "$([ "$(mounted "$BB")" = 1 ] && ! grep -F " $BB " /proc/self/mountinfo | grep -q " - ext4 " && echo 1)" "$o $(grep -F " $BB " /proc/self/mountinfo)"
ok "9. ...and a read-only seal is in its place: nothing written there by name reaches the clear profile" "$(! (echo x > "$BB/new" ) 2>/dev/null && [ -z "$(ls -A "$BB")" ] && echo 1)" "$(ls -la "$BB" 2>&1)"
ok "10. ...the account's websites are unreadable on the drive, also to root (the key taken out)" "$(! grep -rqa boss-secret $T/m 2>/dev/null && [ ! -e $T/m/oracle/$BOSS/inpage ] && echo 1)" "$(ls $T/m/oracle/$BOSS 2>&1 | head -3)"
ok "11. ...and nothing of them under the seal, in the clear profile" "$(umount "$BB" && ! grep -rqa boss-secret $P && echo 1)" "$(ls -la "$BB" 2>&1)"
# (the seal taken away by hand in 11: put the state back as the sign-out left it)
o=$(t "UNLOCK $BOSS $T/k1" "POST oracle/inpage?acct=$BOSS")
ok "12. signed in again: mounted again, the websites are back" "$([ "$(has "$o" ' 200 ')" = 1 ] && grep -q boss-secret-63 "$BB/Cookies" && echo 1)" "$o"
t "LOCK $BOSS" >/dev/null
o=$(t "UNLOCK $BOSS $T/k1" "GET oracle/inpage?acct=$BOSS")
ok "13. signed in with the seal from the last sign-out: sealed until the mount" "$([ "$(has "$o" '"sealed":true')" = 1 ] && echo 1)" "$o"
o=$(t "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS")
ok "14. ...the mount replaces the seal (beneath it first, then the seal taken away): one mount, the websites back" "$([ "$(has "$o" '"mounted":true,"sealed":false')" = 1 ] && [ "$(mounted "$BB")" = 1 ] && grep -q boss-secret-63 "$BB/Cookies" && echo 1)" "$o $(grep -F " $BB " /proc/self/mountinfo)"
# a file still open in the browser at sign-out: the browser is started again (Chromium only), the key wiped once it lets go
echo chromium > /run/rudolf/desktop-engine; rm -f /run/rudolf/shell-switch
python3 -c 'import fcntl,sys,time; f=open(sys.argv[1],"r+"); fcntl.lockf(f, fcntl.LOCK_EX); open(sys.argv[2],"w").write("1"); time.sleep(30)' "$BB/Cookies" $T/locked & LP=$!
for i in 1 2 3 4 5 6 7 8 9 10; do [ -e $T/locked ] && break; timeout 0.3 tail -f /dev/null; done
o=$(t "LOCK $BOSS")
ok "15. sign-out with the browser still holding a file: the desktop's browser is started again (shell-switch) and it is said" "$([ -e /run/rudolf/shell-switch ] && grep -q 'started again to let go' /run/rudolf/health.log && echo 1)" "$o $(cat /run/rudolf/health.log 2>&1 | tail -2)"
ok "16. ...the file it held is still readable to it until then (as with Oracle's own window), and nothing new reaches it by name" "$(head -c 40 /proc/$LP/fd/3 2>/dev/null | grep -q boss-secret && ! (echo x > "$BB/Cookies2") 2>/dev/null && echo 1)" "$(ls -la /proc/$LP/fd 2>&1 | tail -2)"
kill $LP 2>/dev/null; wait $LP 2>/dev/null; timeout 5 tail -f /dev/null
ok "17. ...once it has let go, the key is wiped by itself: the names unreadable" "$([ ! -e $T/m/oracle/$BOSS/inpage ] && echo 1)" "$(ls $T/m/oracle/$BOSS 2>&1 | head -3)"
rm -f /run/rudolf/desktop-engine /run/rudolf/shell-switch
# the setting off at the next sign-in: the seal is taken away, the partition is the clear profile's again
o=$(t "UNLOCK $BOSS $T/k1" "OWS $BOSS off" "LOCK $BOSS" "UNLOCK $BOSS $T/k1" "GET oracle/inpage?acct=$BOSS")
ok "18. signed in with the setting off: no seal, the clear folder writable again" "$([ "$(has "$o" '"mounted":false,"sealed":false')" = 1 ] && [ "$(mounted "$BB")" = 0 ] && touch "$BB/clear" && echo 1)" "$o $(grep -F " $BB " /proc/self/mountinfo)"
# the clear folder already open in the browser (the setting was off earlier in this start): refused, said why
python3 -c 'import fcntl,sys,time; f=open(sys.argv[1],"w"); fcntl.lockf(f, fcntl.LOCK_EX); open(sys.argv[2],"w").write("1"); time.sleep(30)' "$BB/clear" $T/locked2 & LP=$!
for i in 1 2 3 4 5 6 7 8 9 10; do [ -e $T/locked2 ] && break; timeout 0.3 tail -f /dev/null; done
o=$(t "OWS $BOSS on" "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS")
ok "19. the browser already has the clear folder open: refused (409), why kept for the page and System health" "$([ "$(has "$o" ' 409 ')" = 1 ] && [ "$(has "$o" 'already has this account')" = 1 ] && [ "$(mounted "$BB")" = 0 ] && grep -q 'stay in a window of their own' /run/rudolf/health.log && echo 1)" "$o"
kill $LP 2>/dev/null; wait $LP 2>/dev/null; rm -f "$BB/clear"
o=$(t "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS")
ok "19a. let go: mounted, the why forgotten" "$([ "$(has "$o" '"mounted":true,"sealed":false,"why":""')" = 1 ] && echo 1)" "$o"
# a second account signs in while the first one's mount is still there (no sign-out between): the first is taken away first
o=$(t "UNLOCK $KID $T/k2" "OWS $KID on" "POST oracle/inpage?acct=$KID")
ok "20. another account signs in: its own folder mounted, the first one's taken away (sealed): never both" "$([ "$(has "$o" ' 200 ')" = 1 ] && [ "$(mounted "$KB")" = 1 ] && ! grep -F " $BB " /proc/self/mountinfo | grep -q ' - ext4 ' && echo 1)" "$o $(grep -F "$KEY" /proc/self/mountinfo)"
echo kid-secret-63 > "$KB/Cookies"
ok "21. ...the second account's websites in its own encrypted folder, none of the first's reachable from its folder" "$(grep -q kid-secret-63 $T/m/oracle/$KID/inpage/Cookies && ! grep -rqa boss-secret "$KB" && echo 1)"
o=$(t "POST oracle/inpage?acct=$BOSS"); ok "22. ...and the first account's is refused now (not signed in)" "$([ "$(has "$o" ' 403 ')" = 1 ] && echo 1)" "$o"
t "LOCK $KID" "LOCK $BOSS" >/dev/null
# links and other mounts in the profile: never followed, never mounted over
for w in prof ext key bucket; do
	rm -rf $T/elsewhere; mkdir -p $T/elsewhere/Default/Storage/ext/"$KEY"/def "$T/elsewhere/$(B $BOSS)"; chown -R 1000:1000 $T/elsewhere
	case $w in
		prof) mv $P $T/prof.real; ln -s $T/elsewhere $P;;
		ext) mv $EXT $T/ext.real; ln -s $T/elsewhere/Default/Storage/ext $EXT;;
		key) mv "$EXT/iBw4gKKLGv6" $T/key.real; ln -s $T/elsewhere/Default/Storage/ext/iBw4gKKLGv6 "$EXT/iBw4gKKLGv6";;
		bucket) t "UNLOCK $BOSS $T/k1" >/dev/null; umount "$BB" 2>/dev/null; rm -rf "$BB"; ln -s "$T/elsewhere/$(B $BOSS)" "$BB";;
	esac
	o=$(t "UNLOCK $BOSS $T/k1" "OWS $BOSS on" "POST oracle/inpage?acct=$BOSS")
	ok "23. a link in the profile ($w) is not followed: refused, nothing mounted anywhere" "$([ "$(has "$o" ' 409 ')" = 1 ] && ! grep -q "$T/elsewhere" /proc/self/mountinfo && ! grep -F "$KEY" /proc/self/mountinfo | grep -q ' - ext4 ' && echo 1)" "$o $(grep -F "$T" /proc/self/mountinfo)"
	case $w in prof) rm $P; mv $T/prof.real $P;; ext) rm $EXT; mv $T/ext.real $EXT;; key) rm "$EXT/iBw4gKKLGv6"; mv $T/key.real "$EXT/iBw4gKKLGv6";; bucket) rm "$BB";; esac
	t "LOCK $BOSS" >/dev/null
done
mkdir -p $T/other; mount -t tmpfs none "$EXT"
o=$(t "UNLOCK $BOSS $T/k1" "POST oracle/inpage?acct=$BOSS"); umount "$EXT"
ok "24. another mount on the way (over Storage/ext): not crossed, refused" "$([ "$(has "$o" ' 409 ')" = 1 ] && echo 1)" "$o"
mkdir -p "$BB"; chown 1000:1000 "$BB"; mount -t tmpfs none "$BB"
o=$(t "POST oracle/inpage?acct=$BOSS"); umount "$BB"
ok "25. something else already mounted over the account's folder: not mounted over, refused" "$([ "$(has "$o" 'something else is mounted')" = 1 ] && echo 1)" "$o"
K2ND=iSecondShellKey$(printf 'A%.0s' $(seq 29))=; [ ${#K2ND} = 45 ] || echo "FAIL the second key's length"
mkdir -p "$EXT/$K2ND/def"; chown -R 1000:1000 "$EXT/$K2ND"
o=$(t "POST oracle/inpage?acct=$BOSS"); rm -rf "$EXT/$K2ND"
ok "26. two shells' storages: which one is not guessed, refused" "$([ "$(has "$o" 'more than one')" = 1 ] && echo 1)" "$o"
chown 1001 "$EXT"; o=$(t "POST oracle/inpage?acct=$BOSS"); chown 1000 "$EXT"
ok "27. a folder on the way that is not the browser user's: refused" "$([ "$(has "$o" ' 409 ')" = 1 ] && echo 1)" "$o"
mv "$EXT/$KEY/def" "$EXT/$KEY/nodef"; o=$(t "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS"); mv "$EXT/$KEY/nodef" "$EXT/$KEY/def"
ok "28. the shell has no storage yet: refused, and why is said" "$([ "$(has "$o" 'no storage of its own')" = 1 ] && [ "$(has "$o" '"why":"the shell has made no storage')" = 1 ] && echo 1)" "$o"
o=$(t "POST oracle/inpage?acct=$BOSS"); ok "29. (all put back: it mounts)" "$([ "$(has "$o" ' 200 ')" = 1 ] && echo 1)" "$o"
t "LOCK $BOSS" >/dev/null
# rudolfd's record and the restart's file, where the desktop's user might have put its own: never trusted, never followed
t "UNLOCK $BOSS $T/k1" >/dev/null; mv /run/rudolf/webmount /run/rudolf/webmount.real; mkdir /run/rudolf/webmount; chown 1000 /run/rudolf/webmount
o=$(t "POST oracle/inpage?acct=$BOSS"); rmdir /run/rudolf/webmount; mv /run/rudolf/webmount.real /run/rudolf/webmount
ok "29a. a record folder that is not root's: refused before anything is mounted" "$([ "$(has "$o" ' 500 ')" = 1 ] && ! grep -F " $BB " /proc/self/mountinfo | grep -q ' - ext4 ' && echo 1)" "$o"
o=$(t "POST oracle/inpage?acct=$BOSS"); echo chromium > /run/rudolf/desktop-engine; echo keep > $T/victim; ln -sf $T/victim /run/rudolf/shell-switch
python3 -c 'import fcntl,sys,time; f=open(sys.argv[1],"r+"); fcntl.lockf(f, fcntl.LOCK_EX); open(sys.argv[2],"w").write("1"); time.sleep(20)' "$BB/Cookies" $T/locked3 & LP=$!
for i in 1 2 3 4 5 6 7 8 9 10; do [ -e $T/locked3 ] && break; timeout 0.3 tail -f /dev/null; done
o=$(t "LOCK $BOSS"); kill $LP 2>/dev/null; wait $LP 2>/dev/null; rm -f /run/rudolf/shell-switch /run/rudolf/desktop-engine
ok "29b. a link put where the restart's file goes is not followed (root writes nothing through it), and it is said" "$([ "$(cat $T/victim)" = keep ] && grep -q 'could not be told to start again' /run/rudolf/health.log && echo 1)" "$o $(cat $T/victim)"
timeout 4 tail -f /dev/null
o=$(t "POST oracle/inpage?acct=$BOSS"); ok "30. nobody signed in: refused (not even the sign-in screen may)" "$([ "$(has "$o" ' 403 ')" = 1 ] && echo 1)" "$o"
if [ "$WM_VIA" = helper ]; then
	mkdir -p $T/root; CF="-O1 -w -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
	gcc $CF -o $T/root/drives $HERE/../../sys/rudolf-drives.c && gcc $CF -o $T/root/drives-home $HERE/../../sys/rudolf-drives-home.c -lz && gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/th $HERE/fixtures/webmount163.c -lz || { echo "FAIL build the helpers"; exit 1; }
	printf 'RR_TEST_DIR=%s\nRR_TEST_HOMEROOT=%s\nRR_TEST_NOBIND=1\nRR_TEST_AUON=0\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_WEBPROF=%s\nRR_TEST_WEBUID=1000\n' $T/root $R $T/aumap $T/rrhealth $P > $T/rr.conf
	th() { WEBPROF=$P WEBUID=1000 $T/th $R "$@"; }
	o=$(th "UNLOCK $BOSS $T/k1" "POST oracle/inpage?acct=$BOSS" "GET oracle/inpage?acct=$BOSS")
	ok "31. (through the drives helper and drives-home) mounted" "$([ "$(has "$o" '"mounted":true')" = 1 ] && [ "$(mounted "$BB")" = 1 ] && echo 1)" "$o"
	o=$(th "LOCK $BOSS"); ok "32. (through the helper) taken away at sign-out, sealed" "$(! grep -F " $BB " /proc/self/mountinfo | grep -q ' - ext4 ' && [ "$(mounted "$BB")" = 1 ] && echo 1)" "$o"
	o=$($T/root/drives web-mount 'u../x' 2>&1; echo "st=$?"); ok "33. (the helper) a name that is no account's: refused before drives-home" "$([ "$(has "$o" 'st=2')" = 1 ] && echo 1)" "$o"
fi
grep -F " $T/" /proc/self/mountinfo | cut -d" " -f5 | sort -r | while read -r M; do umount -l "$(printf "$M")" 2>/dev/null; done
umount -l $T/m 2>/dev/null; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
