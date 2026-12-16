#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates: POST fs/watch, the open folders watched with inotify as the signed-in
# account's own Linux user, compiled from rudolfd.c (fixtures/fsuserapi.c) and read over a socket as a page reads it. An administrator
# (uAdm1, acct2001), a standard account (uStd2, acct2002), Guest and nobody, and a third account's folder (uOth3) with one window's
# permission. What a Linux app saves is told; what is hidden, or never shown, never is; the stream ends with the window, the
# session, the permission, or the folder's lock -- and a sign-out still wipes the encrypted folder's key at once, though a
# watch holds its inodes. Needs root (private mount and process namespaces, its scratch files on a tmpfs there that goes with it; a loop
# device with ext4's encryption, else those cases are skipped, and said).   sh fswatch164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FSW_INNER" ] && exec env FSW_INNER=1 unshare -mpf --mount-proc sh "$0" "$@"   # (its processes a world of their own: a sign-out here stops every process of the account's user, and can only see these)
HERE=$(cd "$(dirname "$0")" && pwd)
mount --make-rprivate / 2>/dev/null
T=/mnt; mount -t tmpfs -o mode=0711 none /mnt || { echo "SKIP: no private mount namespace"; exit 0; }
N=0; F=0; S=0; W=""; TB=$T/t
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
skip() { S=$((S+1)); echo "SKIP $1"; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; nap .1; i=$((i+1)); done; return 1; }
gcc -O1 -w -o $T/t $HERE/fixtures/fsuserapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
gcc -O1 -w -DFSW_LIFE=2 -o $T/t2 $HERE/fixtures/fsuserapi.c -lz || { echo "FAIL build"; exit 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home; mount -t tmpfs none /media
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 2001 2002 2003; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct2001,acct2002,acct2003' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
truncate -s 64M $T/img; ENC=0
if mkfs.ext4 -q -F -O encrypt $T/img 2>/dev/null && mkdir $T/m && mount -o loop $T/img $T/m 2>/dev/null; then ENC=1; chmod 0711 $T/m; R=$T/m/accounts; else R=$T/accounts; fi
mkdir -p $R; printf 'uAdm1 2001\nuStd2 2002\nuOth3 2003\n' > $T/map
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb
t() { $T/t "$@"; }
K1=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n'); K3=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
if [ $ENC = 1 ]; then t "unlock uAdm1 $K1" "unlock uOth3 $K3" > $T/unl; [ "$(grep -c 'UNLOCK 0' $T/unl)" = 2 ] || ENC=0; fi
mkdir -p $R/uAdm1 $R/uStd2 $R/uOth3
for a in uAdm1:2001 uStd2:2002 uOth3:2003; do d=$R/${a%%:*}; u=${a##*:}
	mkdir -p $d/Documents $d/Pictures $d/.ssh; echo "notes of $u" > $d/Documents/notes.txt; chown -R $u:$u $d; chmod 0700 $d
	mkdir -p /home/acct$u; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Documents /home/rudolf/Pictures /home/rudolf/Downloads /home/rudolf/Games /run/rudolf/shares; chown -R 1000:1000 /home/rudolf
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
H=/home/acct2001
# a window: w NAME QUERY FOLDER...   its lines in $T/NAME, its stream's process $P (the program in front of it $W)
w() { nm=$1; q=$2; shift 2; : > $T/$nm; : > $T/$nm.pid; printf '%s\n' "$@" > $T/$nm.b; $TB "watch $T/$nm $q $T/$nm.b" & W=$!; w8 "[ -s $T/$nm ]"; P=$(cat $T/$nm.pid); }
out() { tail -n +7 $T/$1; }            # (after the header and its blank line)
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups "$@"; }
gone() { w8 "! grep -q '^State:	[^ZX]' /proc/$1/status 2>/dev/null" ${2:-30}; }   # (ended: nobody's child here may wait to be taken)
shut() { kill $W; wait $W 2>/dev/null; }   # (the window closed)

# ---- what a Linux app does is told
sess uAdm1
w a - $H/Documents $H/Pictures /usr
ok "1. ready once every folder is watched; a stream of JSON lines, not kept, not sniffed" "$(grep -q '^HTTP/1.1 200 OK' $T/a && grep -q '^Content-Type: application/x-ndjson' $T/a && grep -q '^X-Content-Type-Options: nosniff' $T/a && ! grep -qi content-length $T/a && out a | head -1 | grep -qF "{\"ready\":true,\"folders\":[{\"path\":\"$H/Documents\"},{\"path\":\"$H/Pictures\"},{\"path\":\"/usr\"}],\"refused\":[]}" && echo 1)" "$(cat $T/a)"
ok "2. its process is the account's user, every id of it, never root, with no capability; its name says what it is; only the connection, the two inotify and its place open" "$([ "$(sed -n 's/^[UG]id:\t//p' /proc/$P/status | tr '\t' ' ' | sort -u)" = '2001 2001 2001 2001' ] && grep -q '^CapEff:	0000000000000000' /proc/$P/status && grep -q '^CapPrm:	0000000000000000' /proc/$P/status && [ "$(cat /proc/$P/comm)" = rudolf-fswatch ] && [ "$(ls /proc/$P/fd | grep -cvE '^[012]$')" = 4 ] && echo 1)" "$(grep -E 'Uid|Gid|Cap' /proc/$P/status) $(ls -l /proc/$P/fd)"
t0=$(date +%s%N); as 2001 sh -c "echo new > $H/Documents/saved.txt"; w8 "grep -q saved.txt $T/a" 30; t1=$(date +%s%N)
ok "3. a file a Linux app saves is told at once (under a second), one line, with its folder as the page named it" "$([ "$(out a | sed -n 2p)" = "{\"changed\":[{\"path\":\"$H/Documents\",\"names\":[\"saved.txt\"]}]}" ] && [ $(( (t1 - t0) / 1000000 )) -lt 1000 ] && echo 1)" "$(out a) $(( (t1 - t0) / 1000000 )) ms"
nap .6; n0=$(out a | wc -l); as 2001 sh -c "mv $H/Documents/saved.txt $H/Documents/second.txt; unlink $H/Documents/notes.txt; mkdir $H/Pictures/Trip; chmod 600 $H/Documents/second.txt"; w8 "grep -q Trip $T/a"; nap .7
o=$(out a | tail -n +$((n0+1))); ok "4. renamed, deleted, made and its permissions changed: in a line or two for both folders, each name once in it" "$([ "$(echo "$o" | wc -l)" -le 2 ] && hs "$o" '"saved.txt"' && hs "$o" '"second.txt"' && hs "$o" '"notes.txt"' && hs "$o" "{\"path\":\"$H/Pictures\",\"names\":[\"Trip\"]}" && [ "$(echo "$o" | head -1 | grep -o '"second.txt"' | wc -l)" = 1 ] && echo 1)" "$o"
nap .6; n0=$(out a | wc -l); as 2001 sh -c "echo x > $H/Documents/.hidden; mkdir $H/Documents/.ssh; echo part > $H/Documents/big.bin.rudolf-tmp"; nap 1
ok "5. a hidden name, or a file rudolfd is still writing: nothing said, not even that something changed" "$([ "$(out a | wc -l)" = "$n0" ] && echo 1)" "$(out a | tail -n +$((n0+1)))"
as 2001 mv $H/Documents/big.bin.rudolf-tmp $H/Documents/big.bin; w8 "grep -q big.bin $T/a"; ok "6. ...and its last step, the rename, is: the file, not the name it was written under" "$(out a | tail -1 | grep -qF '"names":["big.bin"]' && echo 1)" "$(out a | tail -1)"
nap .6; n0=$(out a | wc -l); as 2001 sh -c "cd $H/Documents; i=0; while [ \$i -lt 400 ]; do echo \$i > f\$i; i=\$((i+1)); done"; nap 1.3
o=$(out a | tail -n +$((n0+1))); ok "7. four hundred files at once: told as the whole folder, in a few lines" "$(hs "$o" "{\"path\":\"$H/Documents\",\"all\":true}" && [ "$(echo "$o" | wc -l)" -le 4 ] && echo 1)" "$(echo "$o" | cut -c1-300)"
as 2001 sh -c "echo q > '$H/Documents/a \"b\" \\é.txt'"; w8 "grep -q 'é.txt' $T/a"; ok "8. a name with quotes, a backslash and an accent is still JSON" "$(out a | tail -1 | python3 -c 'import json,sys; print(1 if json.loads(sys.stdin.read())["changed"][0]["names"] == ["a \"b\" \\é.txt"] else 0)' 2>&1)" "$(out a | tail -1)"
shut; ok "9. the window closed: its process ends" "$(gone $P && echo 1)" "$(cat /proc/$P/status 2>&1 | head -3)"

# ---- what may be watched: fs/list's places, nothing else
ln -s /run/rudolf $H/Documents/lrun; ln -s $H/.ssh $H/Documents/lssh; ln -s $H/Pictures $H/Documents/lpic; mkdir $H/Documents/closed; chmod 700 $H/Documents/closed   # (root's own, closed to the account)
mkdir -p /media/al /media/sdb1; mount --bind /run/rudolf /media/al
w b - $H/Pictures /run/rudolf /etc/ssl/private $H/.ssh $H/Documents/lrun $H/Documents/lssh $H/Documents/../.ssh /media/al /root relative $H/Documents/closed $H/Documents/second.txt $H/nothere
o=$(out b | head -1); ok "10. rudolfd's state, hidden folders, secrets, by link, by '..', mounted a second time, a folder closed to the account, a file, one not there: refused each, the good one watched" "$([ "$(echo "$o" | python3 -c 'import json,sys; j=json.loads(sys.stdin.read()); print(len(j["folders"]),len(j["refused"]),j["refused"][-1]["code"],sorted(set(x["code"] for x in j["refused"])))')" = '1 12 404 [403, 404]' ] && echo 1)" "$o"
shut; umount /media/al
printf '%s\n' $H/Pictures $R/uStd2/Documents > $T/b.b; o=$(t "POST fs/watch <$T/b.b")
ok "...and another account's folder in the same request refuses it whole (it needs the administrator prompt)" "$(hs "$o" ' 403 ' && hs "$o" 'after the administrator prompt' && echo 1)" "$o"
: > $T/e; seq 1 40 | sed "s|^|$H/|" > $T/many
o=$(t "POST fs/watch <$T/e" "POST fs/watch <$T/many" "GET fs/watch <$T/b.b"); ok "11. no folder, more than 32, a GET: refused" "$([ "$(echo "$o" | grep -c ' 400 ')" = 2 ] && echo "$o" | sed -n 3p | grep -q ' 405 ' && echo 1)" "$o"
w b - $H/Documents/lpic $H/Pictures/ $R/uAdm1/Pictures; as 2001 sh -c "echo > $H/Pictures/p.png"; w8 "grep -q p.png $T/b"
ok "12. one folder by three names (a link within the home, the accounts' store): each name told" "$(out b | sed -n 2p | python3 -c 'import json,sys; print(len([x for x in json.loads(sys.stdin.read())["changed"] if x["names"]==["p.png"]]))' 2>/dev/null | grep -qx 3 && echo 1)" "$(out b)"
shut

# ---- a folder that goes
as 2001 mkdir -p $H/Documents/A/B $H/Documents/C $H/Documents/D/E; mount -t tmpfs none /media/sdb1; chown 2001 /media/sdb1
w c - $H/Documents/A/B $H/Documents/C $H/Documents/D/E /media/sdb1; as 2001 rmdir $H/Documents/C; w8 "grep -q '/C\",\"why' $T/c"
as 2001 mv $H/Documents/A/B $H/Documents/A/B2; w8 "grep -q '/B\",\"why' $T/c"; umount /media/sdb1; u=$?; w8 "grep -q 'sdb1\",\"why' $T/c"
ok "13. deleted, renamed, its drive taken out (the watch does not hold the drive): each said, the others go on" "$([ $u = 0 ] && grep -qF "{\"gone\":\"$H/Documents/C\",\"why\":\"deleted\"}" $T/c && grep -qF "{\"gone\":\"$H/Documents/A/B\",\"why\":\"moved\"}" $T/c && grep -qF '{"gone":"/media/sdb1","why":"unmounted"}' $T/c && kill -0 $P && echo 1)" "umount=$u $(out c)"
as 2001 mv $H/Documents/D $H/Documents/.D; as 2001 sh -c "echo > $H/Documents/.D/E/secret-name"; gone $P
ok "14. a folder above it moved to a hidden place: gone, and no name of what happens there; with no folder left the stream ends" "$(! grep -q secret-name $T/c && grep -qF "/D/E\",\"why\":\"moved\"}" $T/c && grep -q '{"end":"gone"}' $T/c && echo 1)" "$(out c)"
wait $W; as 2001 mkdir $H/Documents/closed2; w c - $H/Documents/closed2 $H/Pictures; chown 0:0 $H/Documents/closed2; chmod 700 $H/Documents/closed2; echo > $H/Documents/closed2/roots; w8 "grep -q why $T/c"
ok "15. a folder closed to the account while it is watched: refused from then on, nothing in it named" "$(grep -qF '/closed2","why":"refused"}' $T/c && ! grep -q '"roots"' $T/c && echo 1)" "$(out c)"; shut

# ---- how many
w s1 - $H; P1=$P; W1=$W; w s2 - $H; W2=$W; P2=$P; w s3 - $H; W3=$W; P3=$P; echo $H > $T/one; o=$(t "POST fs/watch <$T/one"); kill $W1; gone $P1; w s4 - $H; W4=$W; P4=$P
ok "16. three streams on the computer, a fourth is refused (429), and one closed makes room" "$(hs "$o" 'too many windows' && hs "$o" ' 429 ' && grep -q '"ready":true' $T/s4 && echo 1)" "$o $(cat $T/s4)"
kill $W2 $W3 $W4; wait $W2 $W3 $W4 2>/dev/null; for p in $P2 $P3 $P4; do gone $p; done
TB=$T/t2; w l - $H; TB=$T/t; w8 "grep -q EOF $T/l" 40; ok "17. it ends after its time (an hour; here 2 s), to be asked for and checked again" "$(grep -q '{"end":"again"}' $T/l && gone $P && echo 1)" "$(out l)"

# ---- Guest, nobody, a standard account
sess ""; w g - $R/uAdm1/Documents; ok "18. nobody signed in: an account's folder is refused" "$(grep -q ' 403 ' $T/g && echo 1)" "$(cat $T/g)"; wait $W
sess guest; w g - /home/rudolf/Documents $H/Documents /media; as 1000 sh -c 'echo > /home/rudolf/Documents/gst'; w8 "grep -q gst $T/g"
ok "19. Guest: the shared folders and the drives, as the desktop's user (1000), never an account's home" "$(out g | head -1 | grep -qF "\"refused\":[{\"path\":\"$H/Documents\",\"code\":403" && grep -q '"gst"' $T/g && grep -q '^Uid:	1000	1000	1000	1000' /proc/$P/status && echo 1)" "$(out g)"
echo x > /run/rudolf/heartbeat; nap .3; a1=$(kill -0 $P && echo alive); rm -f /run/rudolf/guest-session; echo uStd2 > /run/rudolf/home-session; w8 "grep -q EOF $T/g" 10
ok "20. rudolfd's other files do not end it; Guest's session over, or an account's beginning: it ends at once" "$([ "$a1" = alive ] && grep -q '{"end":"session"}' $T/g && gone $P && echo 1)" "$a1 $(out g)"
echo $H/Documents > $T/b.b; echo $R/uAdm1/Documents > $T/b2.b; MG=00112233445566778899aabbccddeeff
o=$(for q in "?x=1 <$T/b.b" "?grant=$MG <$T/b.b" "?x=1 <$T/b2.b" "?grant=$MG <$T/b2.b"; do t "POST fs/watch$q"; done)   # (a process each, as rudolfd's connections are)
ok "21. a standard account: never the administrator's folders, with a made-up permission neither" "$([ "$(echo "$o" | grep -c ' 403 ')" = 4 ] && echo 1)" "$o"

# ---- another account's folder, with one window's permission
sess uAdm1; OT=$R/uOth3
gr() { tk=$(t "ticket uOth3" | sed 's/TICKET //'); t "POST fs/open?acct=uOth3&t=$tk" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
G=$(gr); w o grant=$G $OT/Documents $H/Documents; as 2003 sh -c "echo > $OT/Documents/theirs"; w8 "grep -q theirs $T/o"
ok "22. an administrator, with the window's permission: that account's folder, as its own user (2003), and in that stream nothing of the administrator's" "$([ ${#G} = 32 ] && grep -q '"theirs"' $T/o && grep -q '^Uid:	2003	2003	2003	2003' /proc/$P/status && out o | head -1 | grep -qF "\"refused\":[{\"path\":\"$H/Documents\",\"code\":403" && echo 1)" "$G $(out o)"
t "POST fs/release?grant=$G" >/dev/null; w8 "grep -q EOF $T/o" 10; ok "23. the window's permission released: it ends at once" "$(grep -q '{"end":"released"}' $T/o && gone $P && echo 1)" "$(out o)"
G=$(gr); sed -i "3s/.*/$(( $(date +%s) + 2 ))/" /run/rudolf/fs-grant/$G; w o grant=$G $OT/Documents; w8 "grep -q EOF $T/o" 40; o=$(t "POST fs/watch?grant=$G <$T/o.b")
ok "...one whose time is nearly over ends with it, and then gives no stream" "$(grep -q '{"end":"again"}' $T/o && hs "$o" ' 403 ' && echo 1)" "$(out o) $o"
if [ $ENC = 1 ]; then
	G=$(gr); w o grant=$G $OT/Documents; l=$(t "lock uOth3"); w8 "grep -q EOF $T/o" 10
	ok "24. that account's folder locked: it ends" "$(hs "$l" 'LOCK 0' && grep -q '{"end":"locked"}' $T/o && gone $P && echo 1)" "$l $(out o)"
	# a sign-out, with two windows of the account's own open: the key wiped at once, nothing left holding the folder; first that
	# a watch which did not end would hold it (root's, which no sign-out stops)
	umount /home/acct2001
	cat > $T/hold.py <<'PY'
import ctypes, sys, time
l = ctypes.CDLL(None); f = l.inotify_init(); print(l.inotify_add_watch(f, sys.argv[1].encode(), 0x100), flush=True); time.sleep(60)
PY
	python3 $T/hold.py $R/uAdm1/Documents > $T/hold & HP=$!; w8 "[ -s $T/hold ]"; l=$(t "lock uAdm1"); kill $HP; wait $HP 2>/dev/null
	ok "25. (the check itself: a watch left on the folder does keep its key from being wiped)" "$([ "$(cat $T/hold)" = 1 ] && [ "$l" = 'LOCK 0 busy' ] && echo 1)" "$l"
	nap 3; sess uAdm1; l0=$(t "unlock uAdm1 $K1"); ls $R/uAdm1/Documents >/dev/null
	w x - $R/uAdm1/Documents $R/uAdm1/Pictures; PX=$P; w y - $R/uAdm1; PY=$P
	l=$(t "lock uAdm1"); ok "26. a sign-out with two windows open: their processes stopped, the encrypted folder's key wiped at once (not 'files busy'), its names unreadable" "$([ "$l" = 'LOCK 0' ] && gone $PX 5 && gone $PY 5 && ! ls $R/uAdm1 | grep -q Documents && echo 1)" "$l0 $l $(ls $R/uAdm1 | head -3)"
else skip "24-26: no loop device with ext4's encryption here (a lock, a sign-out)"; fi
for p in $(jobs -p); do kill $p 2>/dev/null; done; wait 2>/dev/null
echo "$((N-F))/$N passed, $S skipped"; [ $F = 0 ]
