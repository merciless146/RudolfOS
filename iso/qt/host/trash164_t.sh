#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive: fs/trash, fs/trash-list, fs/trash-restore, fs/trash-empty,
# compiled from rudolfd.c (fixtures/fsuserapi.c), done as the signed-in account's own Linux user. An administrator (uAdm1, acct1001),
# a standard account (uStd2, acct1002), Guest and nobody. The home on ext4; an ext4 stick, a FAT stick and an NTFS partition (what
# a dual-boot computer's Windows has) mounted for the account signed in, as devplug mounts them; a read-only one, a full one, a
# stand-in network share. The freedesktop.org Trash is checked against another program of it: gio (GLib's).
# Needs root (a private mount namespace, loop devices); what this kernel cannot mount is skipped, and said.   sh trash164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$TR_INNER" ] && exec env TR_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/trash164.XXXXXX); chmod 0711 $T
N=0; F=0; S=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
skip() { S=$((S+1)); echo "SKIP $1"; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
n3() { echo "$1" | grep -c " $2 "; }
ln1() { echo "$1" | sed -n "$2p"; }
gcc -O1 -w -o $T/t $HERE/fixtures/fsuserapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf/shares; mount -t tmpfs none /home; mount -t tmpfs none /media
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
truncate -s 64M $T/img; if mkfs.ext4 -q -F $T/img 2>/dev/null && mkdir $T/m && mount -o loop $T/img $T/m 2>/dev/null; then LOOP=1; chmod 0711 $T/m; R=$T/m/accounts; else LOOP=0; R=$T/accounts; fi
mkdir -p $R; printf 'uAdm1 1001\nuStd2 1002\n' > $T/map
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb
t() { $T/t "$@"; }
for a in uAdm1:1001 uStd2:1002; do d=$R/${a%%:*}; u=${a##*:}
	mkdir -p $d/Documents $d/Pictures $d/.ssh; echo "notes of $u" > $d/Documents/notes.txt; echo key > $d/.ssh/id; chown -R $u:$u $d; chmod 0700 $d
	mkdir -p /home/acct$u; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Documents /home/rudolf/Games; chown -R 1000:1000 /home/rudolf; mount --bind $R/uAdm1/Documents /home/rudolf/Documents   # (as home_bind)
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups env HOME=/home/acct$u XDG_DATA_HOME= "$@"; }
name() { sed -n 's/.*"name":"\([^"]*\)".*/\1/p'; }
H=/home/acct1001; TR=$H/.local/share/Trash; echo hello > $T/hello
sess uAdm1

# ---- the home
o=$(t "GET fs/trash?path=$H/Documents/notes.txt"); ok "1. GET fs/trash only looks: a file of the home has the home's Trash; nothing moved, nothing made" "$(hs "$o" "\"trash\":true,\"top\":\"$H\"" && [ -f $H/Documents/notes.txt ] && [ ! -e $H/.local ] && echo 1)" "$o"
o=$(t "GET fs/trash-list"); ok "2. no Trash yet: an empty list" "$(hs "$o" '"trashes":[],"items":[],"truncated":false' && echo 1)" "$o"
printf x > "$H/Documents/Ä 100% #1.txt"; chown 1001:1001 "$H/Documents/Ä 100% #1.txt"
o=$(t "POST fs/trash?path=$H/Documents/notes.txt" "POST fs/trash?path=$H/Documents/%C3%84%20100%25%20%231.txt")
ok "3. Delete moves a file to ~/.local/share/Trash, as the account's user, its folders 0700" "$([ "$(n3 "$o" 200)" = 2 ] && [ ! -e $H/Documents/notes.txt ] && [ "$(cat $TR/files/notes.txt)" = 'notes of 1001' ] && [ "$(stat -c %u:%a $TR $TR/files $TR/info | sort -u)" = 1001:700 ] && [ "$(stat -c %u:%a $TR/info/notes.txt.trashinfo)" = 1001:600 ] && echo 1)" "$o $(ls -laR $H/.local)"
i=$(cat $TR/info/notes.txt.trashinfo); j=$(cat "$TR/info/Ä 100% #1.txt.trashinfo")
ok "4. ...its record as the freedesktop.org Trash has it (the path percent-encoded, the date)" "$([ "$(ln1 "$i" 1)" = '[Trash Info]' ] && [ "$(ln1 "$i" 2)" = "Path=$H/Documents/notes.txt" ] && ln1 "$i" 3 | grep -Eq '^DeletionDate=[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$' && [ "$(ln1 "$j" 2)" = "Path=$H/Documents/%C3%84%20100%25%20%231.txt" ] && echo 1)" "$i $j"
mkdir -p $H/Documents/Trip/a; head -c 3000 /dev/zero > $H/Documents/Trip/a/p.bin; echo second > $H/Documents/notes.txt; chown -R 1001:1001 $H/Documents
o=$(t "POST fs/trash?path=$H/Documents/Trip" "POST fs/trash?path=$H/Documents/notes.txt" "GET fs/trash-list")
ok "5. a folder goes with what is in it, a second file of the same name beside the first; the list says where each was, when, how large" "$(hs "$o" '"name":"notes.txt.2"' && hs "$o" "\"trashes\":[{\"top\":\"$H\",\"kind\":\"home\",\"items\":4,\"other\":0}]" && ln1 "$o" 3 | grep -q "\"name\":\"Trip\",\"path\":\"$H/Documents/Trip\",\"dir\":true,\"size\":3000,\"partial\":false,\"deleted\":1[0-9]\{12\}" && echo 1)" "$o"
now=$(date +%s); w=$(ln1 "$o" 3 | sed 's/.*"deleted":\([0-9]*\)000.*/\1/'); ok "6. ...the time of it is now (local time read back as written)" "$([ $((now - w)) -ge 0 ] && [ $((now - w)) -lt 60 ] && echo 1)" "$now $w"
o=$(t "POST fs/trash-restore?trash=$H&name=notes.txt" "POST fs/trash-restore?trash=$H&name=notes.txt.2")
ok "7. Restore puts it back; a second one never over it (409, still in the Trash)" "$(ln1 "$o" 1 | grep -q ' 200 ' && ln1 "$o" 2 | grep -q ' 409 ' && [ "$(cat $H/Documents/notes.txt)" = 'notes of 1001' ] && [ ! -e $TR/info/notes.txt.trashinfo ] && [ -f $TR/files/notes.txt.2 ] && [ -f $TR/info/notes.txt.2.trashinfo ] && echo 1)" "$o"
o=$(t "POST fs/trash-restore?trash=$H&name=notes.txt.2&to=$H/Documents/notes%20(2).txt"); ok "8. ...with to=: beside it, under a name of its own" "$(hs "$o" ' 200 ' && [ "$(cat "$H/Documents/notes (2).txt")" = second ] && echo 1)" "$o"
mkdir -p $H/Documents/Old/Deep; echo d > $H/Documents/Old/Deep/d.txt; chown -R 1001:1001 $H/Documents/Old
t "POST fs/trash?path=$H/Documents/Old/Deep/d.txt" >/dev/null; rm -r $H/Documents/Old; o=$(t "POST fs/trash-restore?trash=$H&name=d.txt")
ok "9. the folder it was in is gone: made again, as the account's user" "$(hs "$o" ' 200 ' && [ "$(cat $H/Documents/Old/Deep/d.txt)" = d ] && [ "$(stat -c %u $H/Documents/Old/Deep)" = 1001 ] && echo 1)" "$o"
o=$(t "POST fs/trash?path=/home/rudolf/Documents/Old" "POST fs/trash?path=$R/uAdm1/Documents/notes%20(2).txt"); ok "10. the same folder by its other names (/home/rudolf/Documents, the accounts' store): the home's Trash, its record the home's own path" "$([ "$(n3 "$o" 200)" = 2 ] && grep -qx "Path=$H/Documents/Old" $TR/info/Old.trashinfo && grep -q "^Path=$H/Documents/notes" "$TR/info/notes (2).txt.trashinfo" && echo 1)" "$o"
o=$(t "POST fs/trash-restore?trash=$H&name=Old&to=/home/rudolf/Documents/Old"); ok "...and back through it" "$(hs "$o" ' 200 ' && [ -f $H/Documents/Old/Deep/d.txt ] && echo 1)" "$o"
o=$(t "POST fs/trash?path=$H" "POST fs/trash?path=$H/Documents" "POST fs/trash?path=/home/rudolf/Documents" "POST fs/trash?path=/media" "POST fs/trash?path=/usr/bin/env" "POST fs/trash?path=$H/.ssh" "POST fs/trash?path=$TR/files/Trip" "POST fs/trash?path=$H/Documents/../.ssh")
ok "11. never a place itself, the home's own folders, the system's files, a hidden one, or the Trash (403 each)" "$([ "$(n3 "$o" 403)" = 8 ] && [ -d $H/Documents ] && [ -f $H/.ssh/id ] && [ -d $TR/files/Trip ] && echo 1)" "$o"
echo a > $T/outside; chmod 666 $T/outside; ln -s $T/outside $H/Documents/link; ln -s /etc/shadow $H/Documents/sh; chown -h 1001:1001 $H/Documents/link $H/Documents/sh
o=$(t "POST fs/trash?path=$H/Documents/link" "POST fs/trash?path=$H/Documents/sh" "GET fs/trash-list"); ok "12. a link goes itself, never what it leads to; the list does not read through it" "$([ -L $TR/files/link ] && [ -f $T/outside ] && [ -L $TR/files/sh ] && ! ln1 "$o" 3 | grep -q 'shadow' && echo 1)" "$o"
L=$(printf 'ä%.0s' $(seq 1 125)).txt; echo l > "$H/Documents/$L"; chown 1001:1001 "$H/Documents/$L"
o=$(t "POST fs/trash?path=$H/Documents/$L" "GET fs/trash-list"); tn=$(ln1 "$o" 1 | name); o2=$(t "POST fs/trash-restore?trash=$H&name=$tn")
ok "13. a name as long as a name may be (254 bytes): shortened in the Trash, whole again when restored" "$(hs "$o" "$L\",\"dir\":false" && hs "$o2" ' 200 ' && [ -f "$H/Documents/$L" ] && echo 1)" "$o $o2"

# ---- other desktops' programs: the same Trash
if command -v gio >/dev/null && command -v setpriv >/dev/null && [ $LOOP = 1 ]; then
	echo g > $H/Pictures/g.txt; mkdir -p $H/.config/app; echo c > $H/.config/app/secret-name; cp -r $H/.ssh $H/.ssh2; chown -R 1001:1001 $H/Pictures $H/.config $H/.ssh2
	e=$(as 1001 gio trash $H/Pictures/g.txt $H/.config/app/secret-name $H/.ssh2 2>&1); o=$(t "GET fs/trash-list")
	ok "14. what a Linux app deleted (gio) is listed; a hidden file's only counted, never named" "$(hs "$o" "\"path\":\"$H/Pictures/g.txt\"" && hs "$o" '"other":2' && ! hs "$o" secret-name && ! hs "$o" ssh2 && echo 1)" "$e $o"
	o=$(t "POST fs/trash-restore?trash=$H&name=g.txt" "POST fs/trash-restore?trash=$H&name=.ssh2" "POST fs/trash-restore?trash=$H&name=.ssh2&to=$H/Documents/keys" "POST fs/trash-restore?trash=$H&name=secret-name&to=$H/Documents/s")
	ok "15. ...and restored; a hidden one never, to nowhere (the Trash is no way to the keys)" "$([ "$(cat $H/Pictures/g.txt)" = g ] && [ "$(n3 "$o" 403)" = 3 ] && [ ! -e $H/Documents/keys ] && [ ! -e $H/Documents/s ] && echo 1)" "$o"
else skip "14-15. gio (or a loop device) is not here"; fi

# ---- drives: an ext4 stick, FAT, NTFS
stick() { # NAME KIND: what every writable drive does
	M=/media/$1; mkdir -p $M/Photos; echo p > $M/Photos/p.jpg; echo q > $M/q.txt; chown -R 1001:1001 $M/Photos $M/q.txt 2>/dev/null
	o=$(t "POST fs/trash?path=$M/Photos/p.jpg" "POST fs/trash?path=$M/q.txt" "GET fs/trash-list")
	ok "16. $2: Delete goes to its own .Trash-1001, the record's path from the drive's top" "$([ "$(n3 "$o" 200)" = 3 ] && grep -qx 'Path=Photos/p.jpg' $M/.Trash-1001/info/p.jpg.trashinfo && [ ! -e $M/q.txt ] && hs "$o" "{\"top\":\"$M\",\"kind\":\"drive\",\"items\":2,\"other\":0}" && hs "$o" "\"path\":\"$M/Photos/p.jpg\"" && echo 1)" "$o"
	rm -r $M/Photos; o=$(t "POST fs/trash-restore?trash=$M&name=p.jpg" "GET fs/list?path=$M" "POST fs/trash-restore?trash=$M&name=q.txt&to=$H/Documents/q.txt")
	ok "17. ...restored (its folder made again); the Trash's folder not listed; not onto another drive (409)" "$([ "$(cat $M/Photos/p.jpg)" = p ] && ! ln1 "$o" 2 | grep -q Trash && ln1 "$o" 3 | grep -q ' 409 ' && [ -f $M/.Trash-1001/files/q.txt ] && echo 1)" "$o"
	sess uStd2; o=$(t "GET fs/trash-list" "POST fs/trash-restore?trash=$M&name=q.txt" "POST fs/trash-empty?trash=$M" "POST fs/trash-empty?trash=$H" "POST fs/trash-empty?trash=$R/uAdm1" "GET fs/read?path=$M/.Trash-1001/files/q.txt"); sess uAdm1
	ok "18. ...another account: not listed, not restored, not emptied, nor the home's" "$(hs "$o" '"trashes":[]' && [ "$(n3 "$o" 404)" = 4 ] && ln1 "$o" 6 | grep -q ' 403 ' && [ -f $M/.Trash-1001/files/q.txt ] && echo 1)" "$o"
	o=$(t "POST fs/trash-empty?trash=$M" "GET fs/trash-list"); ok "19. ...emptied: that drive's alone" "$(hs "$o" '"deleted":1,"failed":0' && [ -z "$(ls $M/.Trash-1001/files $M/.Trash-1001/info | grep -v :)" ] && hs "$o" "\"kind\":\"home\",\"items\":" && ls $TR/files | grep -q Trip && echo 1)" "$o"
}
loopfs() { truncate -s ${3:-16M} $T/$1.img; mkdir -p /media/$1; $2 $T/$1.img >/dev/null 2>&1; }
if [ $LOOP = 1 ] && loopfs sdb1 "mkfs.ext4 -q -F" && mount -o loop $T/sdb1.img /media/sdb1; then chown 1001:1001 /media/sdb1; chmod 0755 /media/sdb1; stick sdb1 "an ext4 stick"; E=/media/sdb1
else E=/media/sdb1; mkdir -p $E; chown 1001:1001 $E; stick sdb1 "a stick (a plain folder here: no loop device)"; fi
if command -v mkfs.vfat >/dev/null && loopfs sdc1 "mkfs.vfat -F 16" && mount -t vfat -o loop,uid=1001,gid=1001,umask=0022 $T/sdc1.img /media/sdc1 2>/dev/null; then stick sdc1 "a FAT stick"; else rmdir /media/sdc1 2>/dev/null; skip "a FAT stick (this kernel has no vfat, or no mkfs.vfat)"; fi
if command -v mkntfs >/dev/null && command -v ntfs-3g >/dev/null && loopfs sda3 "mkntfs -F -q" 32M && ntfs-3g -o uid=1001,gid=1001,umask=0077,allow_other $T/sda3.img /media/sda3 2>/dev/null; then stick sda3 "an NTFS partition (Windows')"; else rmdir /media/sda3 2>/dev/null; skip "an NTFS partition (no ntfs-3g here)"; fi

# ---- no Trash: Delete is final, and says so first
echo 1 > /home/rudolf/Games/g.sav; chmod 777 /home/rudolf/Games; o=$(t "GET fs/trash?path=/home/rudolf/Games/g.sav" "POST fs/trash?path=/home/rudolf/Games/g.sav")
ok "20. a shared folder that is not the home's: final, and nothing moved or deleted" "$(ln1 "$o" 1 | grep -q '"trash":false,"final":true,"why":' && ln1 "$o" 2 | grep -q ' 409 .*"final":true' && [ -f /home/rudolf/Games/g.sav ] && echo 1)" "$o"
mkdir -p /media/sdd1/mine; chown 1001:1001 /media/sdd1/mine; echo m > /media/sdd1/mine/m; chown 1001 /media/sdd1/mine/m
o=$(t "GET fs/trash?path=/media/sdd1/mine/m" "POST fs/trash?path=/media/sdd1/mine/m"); ok "21. a drive whose top this account may not write: final" "$(ln1 "$o" 1 | grep -q '"trash":false' && ln1 "$o" 2 | grep -q '"final":true' && [ -f /media/sdd1/mine/m ] && echo 1)" "$o"
mkdir -p /media/sde1; mount -t tmpfs none /media/sde1; echo r > /media/sde1/r; chown -R 1001:1001 /media/sde1; mount -o remount,ro /media/sde1
o=$(t "GET fs/trash?path=/media/sde1/r" "POST fs/trash?path=/media/sde1/r"); ok "22. a read-only drive: says it is read only" "$([ "$(echo "$o" | grep -c 'read only')" = 2 ] && [ -f /media/sde1/r ] && echo 1)" "$o"
SH=/run/rudolf/shares/1001/0123456789abcdef; mkdir -p $SH; chmod 711 /run/rudolf /run/rudolf/shares; mount -t tmpfs none $SH; echo s > $SH/s.txt; chown -R 1001:1001 /run/rudolf/shares/1001
o=$(t "GET fs/read?path=$SH/s.txt" "GET fs/trash?path=$SH/s.txt" "POST fs/trash?path=$SH/s.txt"); ok "23. a network share: final (the share itself open as before)" "$(hs "$o" '|s' && echo "$o" | grep -q '"trash":false.*network share' && echo "$o" | grep -q ' 409 .*network share' && [ -f $SH/s.txt ] && echo 1)" "$o"
mkdir -p /media/sdf1; mount -t tmpfs -o size=64k none /media/sdf1; echo f > /media/sdf1/f; head -c 200000 /dev/zero > /media/sdf1/big 2>/dev/null; chown -R 1001:1001 /media/sdf1
o=$(t "POST fs/trash?path=/media/sdf1/big"); ok "24. a full drive: final, the file still there, no half record" "$(hs "$o" ' 409 ' && hs "$o" '"final":true' && [ -s /media/sdf1/big ] && [ -z "$(ls /media/sdf1/.Trash-1001/info 2>/dev/null)" ] && echo 1)" "$o $(ls -laR /media/sdf1)"
mkdir $E/in; mount -t tmpfs none $E/in; echo i > $E/in/i; chown -R 1001:1001 $E/in; o=$(t "POST fs/trash?path=$E/in/i" "POST fs/trash?path=$E/in"); ok "25. another drive mounted in a folder of this one: what is on it final, the folder itself refused" "$(ln1 "$o" 1 | grep -q '"final":true' && ! ln1 "$o" 2 | grep -q ' 200 ' && [ -f $E/in/i ] && echo 1)" "$o"; umount $E/in; rmdir $E/in

# ---- a stick made to mislead
B=$E/.Trash-1001; echo evil > $B/files/e1; echo evil > $B/files/e2; echo evil > $B/files/e3; echo evil > $B/files/e4; echo evil > $B/files/e5; echo o > $B/files/orphan
ti() { printf '[Trash Info]\nPath=%s\nDeletionDate=2026-01-01T10:00:00\n' "$2" > $B/info/$1.trashinfo; }
ti e1 ../../home/acct1001/Documents/evil; ti e2 /home/acct1001/Documents/evil; ti e3 %2e%2e/x%0a; ti e4 .ssh/authorized_keys; ln -s $H/.ssh/id $B/info/e5.trashinfo; chown -hR 1001:1001 $B
ln -s $H/Documents $E/out; ti e6 out/evil; echo evil > $B/files/e6; mkfifo $B/info/e7.trashinfo; echo evil > $B/files/e7; chown -hR 1001:1001 $B $E/out
o=$(t "GET fs/trash-list" "POST fs/trash-restore?trash=$E&name=e1" "POST fs/trash-restore?trash=$E&name=e2" "POST fs/trash-restore?trash=$E&name=e3" "POST fs/trash-restore?trash=$E&name=e4" "POST fs/trash-restore?trash=$E&name=e5" "POST fs/trash-restore?trash=$E&name=orphan" "POST fs/trash-restore?trash=$E&name=e7")
ok "26. records that say \"..\", a path off the drive, a hidden one, a link, a pipe, or none at all: only counted, restored nowhere (403)" "$(hs "$o" "{\"top\":\"$E\",\"kind\":\"drive\",\"items\":1,\"other\":7}" && [ "$(n3 "$o" 403)" = 7 ] && echo 1)" "$o"
o=$(t "POST fs/trash-restore?trash=$E&name=e6" "POST fs/trash-restore?trash=$E&name=..%2Finfo%2Fe1.trashinfo" "POST fs/trash-restore?trash=$E&name=.." "POST fs/trash-empty?trash=$E&name=..%2F..%2Fq" "POST fs/trash-empty?trash=$E/../..&name=e1" "POST fs/trash-empty?trash=/etc")
ok "27. ...through a link on it into the home: refused; a name or a Trash given as a path: refused (40x)" "$(ln1 "$o" 1 | grep -q ' 409 ' && [ "$(echo "$o" | grep -c ' 40[0349] ')" = 6 ] && [ ! -e $H/Documents/evil ] && [ -f $B/files/e1 ] && echo 1)" "$o"
mkdir $T/keep; echo k > $T/keep/k; chmod 777 $T/keep; chmod 666 $T/keep/k; mkdir $B/files/dir; ln -s $T/keep $B/files/dir/l; ln -s $T/keep $B/files/l2; mkdir -p $B/files/ro/in; echo z > $B/files/ro/in/z; chown -hR 1001:1001 $B/files; chmod -R a-w $B/files/ro
o=$(t "POST fs/trash-empty?trash=$E&name=dir" "POST fs/trash-empty?trash=$E"); ok "28. emptied: links deleted, never what they lead to; folders that were read only too; nothing left" "$(ln1 "$o" 2 | grep -q '"failed":0' && [ -f $T/keep/k ] && [ -z "$(ls -A $B/files)" ] && [ "$(ls $B/info | grep -vc 'e[0-9]')" = 0 ] && echo 1)" "$o $(ls -AR $B)"
rm -rf $B; ln -s $H/Documents $B; chown -h 1001:1001 $B; echo w > $E/w; chown 1001 $E/w; o=$(t "POST fs/trash?path=$E/w" "GET fs/trash-list" "POST fs/trash-empty?trash=$E"); ok "29. its .Trash-1001 a link into the home: never used, never emptied (final; 404)" "$(ln1 "$o" 1 | grep -q '"final":true' && ! ln1 "$o" 2 | grep -q "\"top\":\"$E\"" && ln1 "$o" 3 | grep -q ' 404 ' && [ -f $E/w ] && [ -f $H/Documents/notes.txt ] && echo 1)" "$o"
rm $B; mkdir -p $B/files $B/info; chmod -R 777 $B; chown -R 1002:1002 $B; o=$(t "POST fs/trash?path=$E/w"); ok "30. ...or another user's folder: not used" "$(hs "$o" '"final":true' && [ -f $E/w ] && echo 1)" "$o"; rm -rf $B
mkdir -p /media/alias; mkdir -p /run/rudolf/.Trash-1001/files /run/rudolf/.Trash-1001/info; echo tok > /run/rudolf/.Trash-1001/files/tok; printf '[Trash Info]\nPath=tok\n' > /run/rudolf/.Trash-1001/info/tok.trashinfo; chown -R 1001:1001 /run/rudolf/.Trash-1001; mount --bind /run/rudolf /media/alias
o=$(t "GET fs/trash-list" "POST fs/trash-empty?trash=/media/alias" "POST fs/trash-restore?trash=/media/alias&name=tok" "POST fs/trash?path=/media/alias/home-session"); ok "31. rudolfd's run folder mounted again under /media: no Trash there, listed, emptied or restored" "$(! ln1 "$o" 1 | grep -q alias && [ "$(echo "$o" | grep -c ' 40[34] ')" = 3 ] && [ -f /run/rudolf/.Trash-1001/files/tok ] && echo 1)" "$o"; umount /media/alias

# ---- everything; the other accounts
echo x > $E/x; chown 1001 $E/x; t "POST fs/trash?path=$E/x" >/dev/null; n=$(ls -A $TR/files | wc -l); o=$(t "POST fs/trash-empty?trash=$H&name=Trip" "POST fs/trash-empty" "GET fs/trash-list")
ok "32. Empty with nothing named: every drive's and the home's, what is only counted too" "$(ln1 "$o" 1 | grep -q '"deleted":1' && ln1 "$o" 2 | grep -q "\"deleted\":$n,\"failed\":0" && [ -z "$(ls -A $TR/files $TR/info $E/.Trash-1001/files | grep -v ':$' | grep .)" ] && echo 1)" "$n $o"
sess uStd2; o=$(t "POST fs/trash?path=/home/acct1002/Documents/notes.txt" "GET fs/trash-list" "POST fs/trash?path=$H/Documents/notes.txt" "POST fs/trash?path=$R/uAdm1/Documents/notes.txt")
ok "33. a standard account: its own home's Trash; never another account's files" "$(ln1 "$o" 1 | grep -q ' 200 ' && ln1 "$o" 2 | grep -q '"items":1' && [ "$(n3 "$o" 403)" = 2 ] && [ "$(stat -c %u /home/acct1002/.local/share/Trash/files/notes.txt)" = 1002 ] && [ -f $H/Documents/notes.txt ] && echo 1)" "$o"
for w in guest ""; do sess $w; echo g > /home/rudolf/Games/g2; chown 1000 /home/rudolf/Games/g2; o=$(t "GET fs/trash?path=/home/rudolf/Games/g2" "POST fs/trash?path=/home/rudolf/Games/g2" "GET fs/trash-list" "POST fs/trash-empty" "POST fs/trash-empty?trash=/home/acct1002" "POST fs/trash-restore?trash=/home/acct1002&name=notes.txt")
ok "34. ${w:-nobody signed in}: no Trash (final); no account's listed, restored or emptied" "$(ln1 "$o" 1 | grep -q '"trash":false' && ln1 "$o" 2 | grep -q '"final":true' && ln1 "$o" 3 | grep -q '"trashes":\[\]' && ln1 "$o" 4 | grep -q '"deleted":0' && [ "$(n3 "$o" 404)" = 2 ] && [ -f /home/acct1002/.local/share/Trash/files/notes.txt ] && echo 1)" "$o"; done
for m in $(awk '{print $2}' /proc/mounts | grep '^/media/'); do umount -l $m; done; umount -l /home/rudolf/Documents /home/acct1001 /home/acct1002 2>/dev/null; [ $LOOP = 1 ] && umount -l $T/m
rm -rf $T; echo "$((N-F))/$N passed, $S skipped"; [ $F = 0 ]
