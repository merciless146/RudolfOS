#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 8, item 2): "Make a new file key…" -- rudolfd's requests and the move under the new key
# (iso/sys/rudolfd-rekey.inc, fixtures/rekeyapi.c: rudolfd.c's own code) and the page's half (desktop/rekey64.js with acct50.js,
# fixtures/rekeypage.js: run as the page runs it, every request answered by that code), on a real ext4 drive with the encrypt feature.
# Test accounts only (Ann an administrator; Bob; Cat with two security keys, vfido.py's): never a real account's key.
#   - the key identifier rudolfd works out for a key is the kernel's;
#   - refused: nobody signed in, another account, Guest, a wrong password, an account whose files are not on the disk, too little
#     free space (before anything changes);
#   - made: the page keeps the password's copy and the administrators' copies of the NEW key, its old record sealed again; the
#     journal has no key in it that opens anything; the old folder untouched until the next sign-in;
#   - the next sign-in: files, folders, modes, owners, times, extended attributes, symbolic and hard links, a named pipe, a sparse
#     file and a 1 GB file kept; the websites' and the fingerprints' folders moved too; the old key gone from the kernel and its
#     folders deleted; the old key opening nothing in the new folder; the administrator's copy opening it;
#   - a stop (as a power cut) at every step: the next sign-in finishes or rolls back, never mixes;
#   - too little space at the sign-in: the account opens with its old key, and the move is done at the next one;
#   - the security keys: Cat's two keys required, a touch asked, the keys' copy of the new key opens with a touch, the move done.
# Needs root (a loop device, a private mount namespace), gcc, node; libfido2-dev and python3's cryptography for the keys' part.
#   sh rekey164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$RK164_INNER" ] && exec env RK164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/rekey164.XXXXXX); chmod 755 $T; PIDS=""
mount -t tmpfs none /run; mkdir -p /run/rudolf
trap 'for p in $PIDS; do kill $p 2>/dev/null; done; umount $T/m 2>/dev/null; rm -rf $T' EXIT
N=0; F=0
ok() { N=$((N+1)); if [ -n "$2" ] && [ -z "$(printf %s "$2" | tr -d 1)" ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
no() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
gcc -O1 -w -o $T/api $HERE/fixtures/rekeyapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
truncate -s 5G $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; mkdir -p $R $T/fido $T/rekey; LS=$T/ls.json; KV=$T/kv.json
export FIX="$T/api $R $LS $T/fido $T/rekey"
api() { $T/api $R $LS $T/fido $T/rekey "$@"; }
pg() { node $HERE/fixtures/rekeypage.js "$@"; }
jf() { node -e "let j;try{j=JSON.parse(process.argv[1])}catch(e){j=null};const v=(function(){return $2})();console.log(v===undefined?'':typeof v=='object'?JSON.stringify(v):v)" "$1"; }
body() { node -e "process.stdout.write(JSON.stringify(JSON.parse(process.argv[1])))" "$1" > $T/b; }
pg make $LS $T/keys.json $KV || { echo "FAIL node"; exit 1; }
cp $LS $T/ls.backup   # (a backup made now, before any new file key)
A=uAnnA1b2; B=uBobC3d4; C=uCatE5f6
home() { pg keys $LS "$1" "$2" | node -e "console.log(JSON.parse(require('fs').readFileSync(0)).home)"; }
BOBPW=bob-pass; KB0=$(home Bob $BOBPW); printf %s "$KB0" > $T/kb0
signin() { printf %s "$2" > $T/k; api "POST home/unlock?acct=$1&session=1 <$T/k"; }
signout() { api "POST home/lock?acct=$1" >/dev/null; }
# ---- 1. the key identifier
I1=$(api "KEYID $KB0"); o=$(signin $B "$KB0")
ok "1. rudolfd's identifier for a key is the kernel's (the folder's policy names it)" "$(has "$o" '"message":"made"')$([ "$I1" = "$(api "POLICY $R/$B")" ] && echo 1)" "$o $I1 $(api "POLICY $R/$B")"
# ---- what Bob keeps: every kind of thing a folder holds
mkdir -p $R/$B/Documents/Work/deep/deeper $R/$B/.rudolf
printf 'Dear diary' > $R/$B/Documents/diary.txt; chmod 640 $R/$B/Documents/diary.txt
printf '#!/bin/sh\necho hi\n' > $R/$B/Documents/run.sh; chmod 755 $R/$B/Documents/run.sh
printf 'secret' > $R/$B/Documents/Work/deep/deeper/plan.txt; chmod 600 $R/$B/Documents/Work/deep/deeper/plan.txt
ln -s ../diary.txt $R/$B/Documents/Work/link-to-diary; ln -s /etc/hostname $R/$B/Documents/abs-link
ln $R/$B/Documents/diary.txt $R/$B/Desktop/diary-hard
mkfifo $R/$B/Documents/pipe; chmod 620 $R/$B/Documents/pipe
setfattr -n user.rudolf.tag -v blue $R/$B/Documents/diary.txt 2>/dev/null || python3 -c "import os;os.setxattr('$R/$B/Documents/diary.txt','user.rudolf.tag',b'blue')"
truncate -s 300M $R/$B/Videos/sparse.bin; printf 'middle' | dd of=$R/$B/Videos/sparse.bin bs=1 seek=150000000 conv=notrunc 2>/dev/null
head -c ${RK_BIG:-1073741824} /dev/urandom > $R/$B/Videos/big.bin
chown -R 1000:1000 $R/$B; chown 1234:1235 $R/$B/Documents/run.sh; chown -h 1236:1237 $R/$B/Documents/abs-link
touch -h -d '2001-02-03 04:05:06' $R/$B/Documents/abs-link; touch -d '1999-12-31 23:59:58' $R/$B/Documents/diary.txt $R/$B/Documents/Work/deep
printf 'session=cookie-of-bob' > $T/m/oracle/$B/Cookies 2>/dev/null || { mkdir -p $T/m/oracle/$B; printf 'session=cookie-of-bob' > $T/m/oracle/$B/Cookies; }
o=$(api "FPMK $B"); ok "2. Bob's files, websites and a fingerprint, under his key" "$(has "$o" ok)$([ "$(api "POLICY $T/m/oracle/$B")" = "$I1" ] && [ "$(api "POLICY $T/m/fprint/$B")" = "$I1" ] && echo 1)" "$o"
# what each folder holds, compared after the move: names, kinds, modes, owners, sizes, times, link targets, link counts, xattrs, contents
manifest() { ( cd "$1" && find . -mindepth 1 | LC_ALL=C sort | while IFS= read -r f; do
	printf '%s %s %s %s:%s %s %s %s' "$f" "$(stat -c %F "$f")" "$(stat -c %a "$f")" "$(stat -c %u "$f")" "$(stat -c %g "$f")" "$(stat -c %Y "$f")" "$(stat -c %h "$f")" "$([ -L "$f" ] && readlink "$f")"
	[ -f "$f" ] && [ ! -L "$f" ] && printf ' %s %s' "$(stat -c %s "$f")" "$(sha256sum < "$f" | cut -c1-16)"
	[ ! -L "$f" ] && printf ' %s' "$(getfattr -d --absolute-names "$f" 2>/dev/null | grep -v '^#' | tr '\n' ' ')"
	echo; done ) }
command -v getfattr >/dev/null || getfattr() { :; }
manifest $R/$B > $T/man.home; manifest $T/m/oracle/$B > $T/man.web; manifest $T/m/fprint/$B > $T/man.fp
TOPB=$(stat -c '%a %u:%g' $R/$B)
# ---- 3-8: what is refused, before anything changes
signout $B
body '{"n":"Bob","p":"bob-pass"}'; o=$(api "POST home/rekey?acct=$B <$T/b"); ok "3. nobody signed in: refused" "$(has "$o" ' 403 ')$([ -z "$(ls $T/rekey)" ] && echo 1)" "$o"
signin $B "$KB0" >/dev/null
o=$(api "POST home/rekey?acct=$A <$T/b"); ok "4. another account than the one signed in (Bob signed in, Ann's asked): refused" "$(has "$o" ' 403 ')" "$o"
body '{"n":"Ann","p":"pw-ann ü"}'; o=$(api "POST home/rekey?acct=$B <$T/b"); ok "5. another account's name and password for Bob's folder (an administrator's): refused" "$(has "$o" ' 403 ')" "$o"
body '{"n":"Bob","p":"wrong"}'; o=$(api "POST home/rekey?acct=$B <$T/b"); ok "6. a wrong password: refused (and counted as the sign-in counts it)" "$(has "$o" ' 403 ')$(has "$o" 'incorrect')$([ -z "$(ls $T/rekey)" ] && echo 1)" "$o"
cp /run/rudolf/home-session $T/hs; printf guest > /run/rudolf/home-session; body '{"n":"Bob","p":"bob-pass"}'
o=$(api "POST home/rekey?acct=$B <$T/b"); ok "7. Guest signed in: refused" "$(has "$o" ' 403 ')" "$o"; cp $T/hs /run/rudolf/home-session
node -e "const f='$LS',l=require(f),u=JSON.parse(l.data.bd95user);delete u.accts.find(x=>x.n=='Bob').disk;l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))"
o=$(api "POST home/rekey?acct=$B <$T/b"); ok "8. an account whose files are not on the disk yet: refused" "$(has "$o" ' 409 ')$(has "$o" 'not on the disk')" "$o"
node -e "const f='$LS',l=require(f),u=JSON.parse(l.data.bd95user);u.accts.find(x=>x.n=='Bob').disk=1;l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))"
FREE=$(df -B1 --output=avail $T/m | tail -1); fallocate -l $((FREE - 900*1024*1024)) $T/m/filler
o=$(api "POST home/rekey?acct=$B <$T/b"); ok "9. too little free space (less than the files take): refused before anything changes, and the space it needs said" "$(has "$o" ' 507 ')$(has "$o" 'MB free')$([ -z "$(ls $T/rekey)" ] && echo 1)" "$o"
rm $T/m/filler
o=$(api "GET home/rekey?acct=$B"); ok "10. what Settings says first: no change waiting, the space the files take and what is free" "$(jf "$(echo "$o" | sed 's/^[^|]*|//')" 'j.state=="none"&&j.bytes>1073741824&&j.need>j.bytes&&j.free>j.need?1:0')" "$o"
# ---- 11-16: made (the page's half, then rudolfd's commit)
o=$(REKEY_TRACE=$T/trace pg rekey $LS $KV Bob $BOBPW); ok "11. made: the page's rkMake answers ok" "$(jf "$o" 'j&&j.ok?1:0')" "$o $(cat $T/trace)"
KB1=$(home Bob $BOBPW); I2=$(api "KEYID $KB1")
ok "12. the password's copy is the new key's; the old folder is untouched (its old key, its files) until the next sign-in" "$([ -n "$KB1" ] && [ "$KB1" != "$KB0" ] && [ "$(api "POLICY $R/$B")" = "$I1" ] && [ "$(cat $R/$B/Documents/diary.txt)" = 'Dear diary' ] && echo 1)" "$KB1"
FK0=$(node -e "console.log(require('$T/keys.json').Bob.fk)"); FK1=$(pg keys $LS Bob $BOBPW | node -e "console.log(JSON.parse(require('fs').readFileSync(0)).fk)")
J=$(cat $T/rekey/$B)
ok "13. the journal: rudolfd's, 0600, committed; no file key, folder key or other value in it that opens anything (old or new)" "$([ "$(stat -c %a $T/rekey/$B)" = 600 ] && [ "$(stat -c %a $T/rekey)" = 700 ] && echo 1)$(has "$J" '"state":"committed"')$(no "$J" "$FK0")$(no "$J" "$FK1")$(no "$J" "$KB0")$(no "$J" "$KB1")$(no "$J" "$(echo $KB1 | cut -c1-32)")" "$J"
o=$(pg admin $LS Ann 'pw-ann ü' Bob); ok "14. the administrator's copy is of the new key (made again by the page)" "$(jf "$o" 'j&&j.home=="'$KB1'"?1:0')" "$o"
o=$(pg kvopen $KV $B $FK1); o2=$(pg kvopen $KV $B $FK0)
ok "15. the page's record sealed with the file key (C:'s files from before the disk) opens with the new key, not the old" "$(has "$o" 'from before the disk')$(has "$o2" 'does not open')" "$o / $o2"
o=$(api "GET home/rekey?acct=$B"); ok "16. the change is waiting for the next sign-in" "$(has "$o" '"state":"committed"')" "$o"
# ---- 17-24: the next sign-in
signout $B
o=$(signin $B "$KB0"); ok "17. the old key at the sign-in (a record put back from before): refused, with the new key's password box for the page" "$(has "$o" ' 409 ')$(has "$o" '"rekeyed":true')$(has "$o" '"pb":{"iv"')$([ "$(api "STATUS $I1")" = 0 ] && echo 1)" "$o"
o=$(pg heal $LS Bob $BOBPW); ok "18. ...the page's sign-in step with a record from before takes that box and the new key (here the record is current: unchanged)" "$(jf "$o" 'j&&j.fk=="'$FK1'"&&j.loaded&&!j.changed?1:0')$(has "$o" 'Moving your files')" "$o"
t0=$(date +%s); o=$(signin $B "$KB1"); t1=$(date +%s)
ok "19. the new key at the sign-in: the account's folder opens under it ($((t1-t0)) s for 1.3 GB)" "$(has "$o" '"message":"unlocked"')$([ "$(api "POLICY $R/$B")" = "$I2" ] && echo 1)" "$o"
manifest $R/$B > $T/man.home2
ok "20. every file and folder kept: kinds, modes, owners, sizes, times, links (symbolic and hard), a named pipe, extended attributes, contents (1 GB file, a sparse file)" "$([ "$(grep -c . $T/man.home)" -ge 18 ] && cmp -s $T/man.home $T/man.home2 && echo 1)$([ "$(stat -c '%a %u:%g' $R/$B)" = "$TOPB" ] && echo 1)" "$(diff $T/man.home $T/man.home2 | head -20)"
ok "21. ...the sparse file stays sparse" "$([ "$(du -k $R/$B/Videos/sparse.bin | cut -f1)" -lt 1024 ] && echo 1)" "$(du -k $R/$B/Videos/sparse.bin)"
manifest $T/m/oracle/$B > $T/man.web2; manifest $T/m/fprint/$B > $T/man.fp2
ok "22. the websites' and the fingerprints' folders moved under the new key too, their contents kept" "$([ "$(api "POLICY $T/m/oracle/$B")" = "$I2" ] && [ "$(api "POLICY $T/m/fprint/$B")" = "$I2" ] && grep -q Cookies $T/man.web && grep -q right-index $T/man.fp && cmp -s $T/man.web $T/man.web2 && cmp -s $T/man.fp $T/man.fp2 && echo 1)" "$(diff $T/man.web $T/man.web2; diff $T/man.fp $T/man.fp2)"
ok "23. the old key is out of the kernel, the journal and every .rk- folder gone" "$([ "$(api "STATUS $I1")" = 0 ] && [ ! -e $T/rekey/$B ] && [ -z "$(ls -a $R $T/m/oracle $T/m/fprint | grep '^\.rk-')" ] && echo 1)" "$(api "STATUS $I1") $(ls -a $R $T/m/oracle $T/m/fprint)"
signout $B; o=$(api "ADDKEY $KB0"); ls $R/$B/Documents > $T/names 2>&1; cat $R/$B/Documents/diary.txt > $T/c 2>&1
ok "24. the old value opens nothing in the new folder (added to the kernel by hand: the names stay scrambled, the contents unreadable)" "$([ "$o" = "$I1" ] && echo 1)$(no "$(cat $T/names)" diary)$(no "$(cat $T/c)" 'Dear diary')" "$(cat $T/names) $(cat $T/c)"
api "RMKEY $I1" >/dev/null
o=$(pg admin $LS Ann 'pw-ann ü' Bob); KA=$(jf "$o" 'j.home'); printf %s "$KA" > $T/ka; o=$(api "POST home/unlock?acct=$B <$T/ka")
ok "25. the administrator's copy opens the moved folder" "$(has "$o" '"message":"unlocked"')" "$o"; signout $B
# ---- 26-35: a stop at each step
rekey_bob() { pg rekey $LS $KV Bob $BOBPW > $T/out; jf "$(cat $T/out)" 'j&&j.ok?1:0'; }
for st in copied:0 swapped:0 copied:1 swapped:1 copied:2 swapped:2 moved; do
	signin $B "$(home Bob $BOBPW)" >/dev/null; manifest $R/$B > $T/m0; K0=$(home Bob $BOBPW); I0=$(api "KEYID $K0")
	r=$(rekey_bob); signout $B; K1=$(home Bob $BOBPW); I1n=$(api "KEYID $K1")
	[ -n "$RK_DEBUG" ] && { echo "iter $st: K0 $I0 K1 $I1n r=$r pol=$(api "POLICY $R/$B") journal=$(cat $T/rekey/$B 2>&1 | cut -c1-120) out=$(cat $T/out)"; }
	printf %s "$K1" > $T/k; RUDOLFD_REKEY_STOP=$st api "POST home/unlock?acct=$B&session=1 <$T/k" > $T/o1; e=$?
	# after the stop: which key each of the three folders is under (never one mixed), and the next sign-in
	pol="$(api "POLICY $R/$B") $(api "POLICY $T/m/oracle/$B") $(api "POLICY $T/m/fprint/$B")"
	api "RMKEY $I0" >/dev/null; api "RMKEY $I1n" >/dev/null; rm -f /run/rudolf/home-session
	o=$(signin $B "$K1"); manifest $R/$B > $T/m1
	ok "26. a stop at '$st', then the next sign-in finishes the move: every file kept, all three folders under the new key, the old key and folders gone" "$r$(has "$o" '"message":"unlocked"')$(cmp -s $T/m0 $T/m1 && echo 1)$([ "$(api "POLICY $R/$B") $(api "POLICY $T/m/oracle/$B") $(api "POLICY $T/m/fprint/$B")" = "$I1n $I1n $I1n" ] && [ ! -e $T/rekey/$B ] && [ "$(api "STATUS $I0")" = 0 ] && [ -z "$(ls -a $R $T/m/oracle $T/m/fprint | grep '^\.rk-')" ] && echo 1)" "stop: $(cat $T/o1) / folders then: $pol (old $I0 new $I1n) / $o $(diff $T/m0 $T/m1 | head -5)"
	signout $B
done
# a stop before the change was kept: the page's request made the key, the page never kept its box (its record has the old one)
signin $B "$(home Bob $BOBPW)" >/dev/null; K0=$(home Bob $BOBPW); I0=$(api "KEYID $K0"); manifest $R/$B > $T/m0
body '{"n":"Bob","p":"bob-pass"}'; o=$(api "POST home/rekey?acct=$B <$T/b"); NF=$(jf "$(echo "$o" | sed 's/^[^|]*|//')" 'j.fk')
ok "27. rudolfd's half alone (the page stopped before keeping the new box): a change waits, not kept" "$(has "$(api "GET home/rekey?acct=$B")" '"state":"new"')$([ ${#NF} = 64 ] && echo 1)" "$o"
signout $B; o=$(signin $B "$K0")
ok "28. ...the next sign-in brings the old key: the change is dropped, everything as before" "$(has "$o" '"message":"unlocked"')$([ ! -e $T/rekey/$B ] && [ "$(api "POLICY $R/$B")" = "$I0" ] && echo 1)$(manifest $R/$B | cmp -s $T/m0 - && echo 1)" "$o"
# the page kept the box, then stopped before commit: the new key's box is in the record, so the change is the account's
body '{"n":"Bob","p":"bob-pass"}'; o=$(api "POST home/rekey?acct=$B <$T/b"); PB=$(jf "$(echo "$o" | sed 's/^[^|]*|//')" 'j.pb')
node -e "const f='$LS',l=require(f),u=JSON.parse(l.data.bd95user);u.accts.find(x=>x.n=='Bob').fk=JSON.parse(process.argv[1]);l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))" "$PB"
signout $B; K1=$(home Bob $BOBPW); I1n=$(api "KEYID $K1"); o=$(signin $B "$K1")
ok "29. the page kept the new box and stopped before commit: the next sign-in (with the new key) keeps the change and finishes it" "$(has "$o" '"message":"unlocked"')$([ ! -e $T/rekey/$B ] && [ "$(api "POLICY $R/$B")" = "$I1n" ] && [ "$(api "STATUS $I0")" = 0 ] && echo 1)$(manifest $R/$B | cmp -s $T/m0 - && echo 1)" "$o"
# ---- 30: too little space at the sign-in: the old key, the move again next time
r=$(rekey_bob); signout $B; K2=$(home Bob $BOBPW); I2n=$(api "KEYID $K2")
FREE=$(df -B1 --output=avail $T/m | tail -1); fallocate -l $((FREE - 300*1024*1024)) $T/m/filler
o=$(signin $B "$K2")
ok "30. too little space at the sign-in: the account still opens (its old folder, the old key from the journal), the change waits" "$r$(has "$o" '"message":"unlocked"')$([ "$(api "POLICY $R/$B")" = "$I1n" ] && [ -e $T/rekey/$B ] && [ "$(cat $R/$B/Documents/diary.txt)" = 'Dear diary' ] && [ "$(api "STATUS $I2n")" = 0 ] && echo 1)" "$o"
signout $B; rm $T/m/filler; o=$(signin $B "$K2")
ok "31. ...with the space back, the next sign-in moves it" "$(has "$o" '"message":"unlocked"')$([ "$(api "POLICY $R/$B")" = "$I2n" ] && [ ! -e $T/rekey/$B ] && [ "$(api "STATUS $I1n")" = 0 ] && echo 1)$(manifest $R/$B | cmp -s $T/m0 - && echo 1)" "$o"
signout $B
# ---- 32: Native's sign-in (desktop/login) with the change kept. (Here, as for an administrator's look, rudolfd's test build signs in
# without the session's binds, so it opens the files with the old key from the journal; the page's sign-in after it moves them.)
signin $B "$K2" >/dev/null; r=$(rekey_bob); signout $B; K3=$(home Bob $BOBPW); I3n=$(api "KEYID $K3")
mkdir -p $T/drun; body '{"n":"Bob","p":"bob-pass"}'; o=$(DESK_RUN=$T/drun api "POST desktop/login <$T/b")
ok "32. Native's sign-in with the change kept opens the files (the new key from the account's record)" "$r$(has "$o" '"ok":true')$([ "$(cat $R/$B/Documents/diary.txt)" = 'Dear diary' ] && echo 1)" "$o"
signout $B; o=$(signin $B "$K3")
ok "32a. ...and the account's own sign-in after it moves them" "$(has "$o" '"message":"unlocked"')$([ "$(api "POLICY $R/$B")" = "$I3n" ] && [ ! -e $T/rekey/$B ] && echo 1)$(manifest $R/$B | cmp -s $T/m0 - && echo 1)" "$o"
signout $B
# ---- 39-41: a backup from before the new keys, restored (the owner, 2026-12-07: "B first")
node -e "const fs=require('fs'),f='$T/ls.backup',l=JSON.parse(fs.readFileSync(f)),u=JSON.parse(l.data.bd95user);u.accts.find(x=>x.n=='Bob').last=4242;u.accts.find(x=>x.n=='Cat').disk=0;l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))"
cp $LS $T/ls.now; KNOW=$(home Bob $BOBPW); o=$(pg restore $LS $T/ls.backup); KAFT=$(home Bob $BOBPW)
ok "39. a backup from before Bob's new keys, restored: Bob keeps the key he has now (said), the rest of his record is the backup's" "$(jf "$o" 'j.kept.includes("Bob")?1:0')$([ -n "$KNOW" ] && [ "$KAFT" = "$KNOW" ] && [ "$KAFT" != "$KB0" ] && echo 1)$(node -e "const u=JSON.parse(require('$LS').data.bd95user);console.log(u.accts.find(x=>x.n=='Bob').last==4242?1:0)")" "$o"
o=$(signin $B "$KAFT"); ok "40. ...and his files open after it" "$(has "$o" '"message":"unlocked"')$([ "$(cat $R/$B/Documents/diary.txt)" = 'Dear diary' ] && echo 1)" "$o"; signout $B
ok "41. ...a backup whose sign-in fields are the same as now: nobody named" "$(jf "$(pg restore $T/ls.now $T/ls.now)" 'j.kept.length==0?1:0')" ""
cp $T/ls.now $LS
# ---- 33-38: the security keys (Cat: two of vfido.py's keys, required)
if python3 -c "import cryptography" 2>/dev/null && ldconfig -p | grep -q libfido2.so.1; then
	for k in C1 C2; do python3 $HERE/vfido.py $T/$k --listen unix:$T/$k.sock --ctl $T/$k.ctl --log $T/$k.log >$T/$k.out 2>&1 & PIDS="$PIDS $!"; done
	for i in $(seq 50); do [ -S $T/C2.ctl ] && [ -S $T/C1.sock ] && break; timeout 0.2 tail -f /dev/null; done
	fk() { RUDOLFD_FIDO_SOCKS="$1" api "$2"; }
	keepfks() { b=$(echo "$1" | sed 's/^[^|]*|//' | node -e "const j=JSON.parse(require('fs').readFileSync(0));console.log(j.fks?JSON.stringify(j.fks):'')"); [ -n "$b" ] && node -e "const f='$LS',l=require(f),u=JSON.parse(l.data.bd95user);u.accts.find(x=>x.n=='Cat').fks=JSON.parse(process.argv[1]);l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))" "$b"; }
	KC0=$(home Cat cat-pass); signin $C "$KC0" >/dev/null; printf 'Cat was here' > $R/$C/Documents/cat.txt; manifest $R/$C > $T/mc0; signout $C
	body '{"n":"Cat","p":"cat-pass","name":"First"}'; o=$(fk $T/C1.sock "POST keys/add <$T/b"); keepfks "$o"
	body '{"n":"Cat","p":"cat-pass","name":"Spare","k":true}'; o2=$(fk "$T/C2.sock" "POST keys/add <$T/b");
	body '{"n":"Cat","p":"cat-pass","on":true,"k":true}'; o3=$(fk $T/C1.sock "POST keys/require <$T/b")
	node -e "const f='$LS',l=require(f),u=JSON.parse(l.data.bd95user);const a=u.accts.find(x=>x.n=='Cat');delete a.fk;l.data.bd95user=JSON.stringify(u);require('fs').writeFileSync(f,JSON.stringify(l))"
	ok "33. Cat: two security keys, required (the password's copy of her file key gone)" "$(has "$o" '"ok":true')$(has "$o2" '"ok":true')$(has "$o3" '"ok":true')$(has "$o3" '"req":true')" "$o / $o2 / $o3"
	csign() { body '{"n":"Cat","p":"cat-pass","k":true}'; fk $T/$1.sock "POST keys/signin <$T/b" | sed 's/^[^|]*|//' | node -e "const j=JSON.parse(require('fs').readFileSync(0));console.log(j.fk||'')"; }
	CF0=$(csign C1); KC=$(node -e "const c=require('crypto');console.log(Buffer.from(c.hkdfSync('sha512',Buffer.from('$CF0','hex'),'rudolf-os home folder','$C',64)).toString('hex'))")
	signin $C "$KC" >/dev/null
	body '{"n":"Cat","p":"cat-pass"}'; o=$(fk "" "POST home/rekey?acct=$C <$T/b")
	ok "34. keys required: the new file key asks for a touch first (401, need key), nothing made" "$(has "$o" ' 401 ')$(has "$o" '"need":"key"')$([ ! -e $T/rekey/$C ] && echo 1)" "$o"
	o=$(FIX="$T/api $R $LS $T/fido $T/rekey" RUDOLFD_FIDO_SOCKS=$T/C2.sock pg rekey $LS $KV Cat cat-pass $CF0)
	ok "35. ...with a touch of the spare key: made (no password's copy to keep: the keys' copy is rudolfd's)" "$(jf "$o" 'j&&j.ok&&j.log.includes("touch")?1:0')" "$o"
	CF1=$(csign C1); CF1b=$(csign C2)
	ok "36. the keys' copy is the new key, through either key" "$([ ${#CF1} = 64 ] && [ "$CF1" != "$CF0" ] && [ "$CF1" = "$CF1b" ] && echo 1)" "$CF0 $CF1 $CF1b"
	signout $C; KC1=$(node -e "const c=require('crypto');console.log(Buffer.from(c.hkdfSync('sha512',Buffer.from('$CF1','hex'),'rudolf-os home folder','$C',64)).toString('hex'))")
	o=$(signin $C "$KC1"); manifest $R/$C > $T/mc1
	ok "37. ...and the next sign-in moves her files under it" "$(has "$o" '"message":"unlocked"')$([ "$(api "POLICY $R/$C")" = "$(api "KEYID $KC1")" ] && [ ! -e $T/rekey/$C ] && echo 1)$(cmp -s $T/mc0 $T/mc1 && echo 1)" "$o"
	o=$(pg admin $LS Ann 'pw-ann ü' Cat); ok "38. her administrator's copy is of the new key" "$(jf "$o" 'j&&j.home=="'$KC1'"?1:0')" "$o"
	signout $C
else echo "SKIP 33-38: needs libfido2 and python3's cryptography"; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
