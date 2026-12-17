#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): a file's permissions seen and changed (fs/perm), compiled from rudolfd.c
# (fixtures/fsuserapi.c). The account's own files as its own Linux user; anything else after an administrator's name and password,
# and then only the one file that was opened and checked; never the places File Explorer does not show, nor the read only ones.
# Ann an administrator (acct1001), Bob a standard account (acct1002), Guest and nobody. Needs root (a private mount namespace),
# node and a loop device; what this kernel cannot mount is skipped, and said.   sh fsperm164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FSP_INNER" ] && exec env FSP_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/fsperm164.XXXXXX); chmod 0711 $T
N=0; F=0; S=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1500)"; F=$((F+1)); fi; }
skip() { S=$((S+1)); echo "SKIP $1"; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
n3() { echo "$1" | grep -c " $2 "; }
ln1() { echo "$1" | sed -n "$2p"; }
m() { stat -c %u:%g:%a "$@" | tr '\n' ' ' | sed 's/ $//'; }
gcc -O1 -w -o $T/t $HERE/fixtures/fsuserapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); APW=$(k Ann pw); BPW=$(k Bob pw)
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf/shares; mount -t tmpfs none /home; mount -t tmpfs none /media; mkdir -p /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d;/^video:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group; echo 'video:x:44:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
# (stand-ins for the system's files the test tries to change, so that a fault it finds never changes this computer's own)
printf 'root:*:1::::::\n' > $T/shadow; chmod 600 $T/shadow; mount --bind $T/shadow /etc/shadow; echo host > $T/hostname; mount --bind $T/hostname /etc/hostname; cp /usr/bin/env $T/env; chmod 755 $T/env; mount --bind $T/env /usr/bin/env
R=$T/accounts; mkdir -p $R; printf '%s 1001\n%s 1002\n-uGone0000 1003\n' "$A" "$B" > $T/map
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb FSU_LS=$T/ls.json
t() { $T/t "$@"; }
for a in $A:1001 $B:1002; do d=$R/${a%%:*}; u=${a##*:}
	mkdir -p $d/Documents/Sub $d/Pictures $d/.ssh; echo "notes of $u" > $d/Documents/notes.txt; echo key > $d/.ssh/id; chown -R $u:$u $d; chmod 0700 $d $d/.ssh; chmod 0644 $d/Documents/notes.txt; chmod 0600 $d/.ssh/id
	mkdir -p /home/acct$u; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Documents /home/rudolf/Pictures /home/rudolf/Downloads /home/rudolf/Games; chown -R 1000:1000 /home/rudolf
mkdir -p $T/deb/etc; echo deb > $T/deb/etc/issue; echo 'root:$6$x' > $T/deb/etc/shadow; chmod 600 $T/deb/etc/shadow
mkdir -p /media/st1; chown 1001:1001 /media/st1
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
b() { printf '%s' "$1" > $T/b; }                                             # (a request's body)
adm() { node -e 'const b=JSON.parse(process.argv[1]);b.n=process.argv[2];b.p=process.argv[3];process.stdout.write(JSON.stringify(b))' "$1" "${2:-Ann}" "${3:-$APW}" > $T/b; }
health() { cat /persist/var/log/health.log /run/rudolf/health.log 2>/dev/null; }
H=/home/acct1001; D=$H/Documents; BH=/home/acct1002
sess $A

# ---- seen
o=$(t "GET fs/perm?path=$D/notes.txt")
ok "1. a file of the home: its mode, owner and group by name and by account, what the account may do, its own to change" "$(hs "$o" '"perms":true,"mode":"0644","owner":{"uid":1001,"user":"acct1001","account":"'$A'"},"group":{"gid":1001,"group":"acct1001","account":"'$A'"},"mine":true,"you":{"read":true,"write":true,"run":false},"change":"own"' && echo 1)" "$o"
ok "2. ...whom it can be given to: this computer's accounts and the desktop's user, never a removed account, root or a device group; its own groups marked" "$(hs "$o" '"owners":[{"user":"rudolf","account":""},{"user":"acct1001","account":"'$A'"},{"user":"acct1002","account":"'$B'"}]' && hs "$o" '"groups":[{"group":"rudolf","account":"","own":true},{"group":"acct1001","account":"'$A'","own":true},{"group":"acct1002","account":"'$B'","own":false}]' && echo 1)" "$o"
o=$(t "GET fs/perm?path=/etc/hostname" "GET fs/perm?path=/usr" "GET fs/perm?path=$T/deb/etc/issue" "GET fs/perm?path=/home/rudolf/Games" "GET fs/perm?path=$H")
ok "3. the system's and Debian's files: seen, read only here; the folders Rudolf OS sets up (a shared one, the home): seen, not to be changed" "$([ "$(echo "$o" | grep -c ' 200 .*"change":"no","why":')" = 5 ] && ln1 "$o" 1 | grep -q '"uid":0,"user":"root"' && ln1 "$o" 2 | grep -q '"dir":true' && ln1 "$o" 4 | grep -q 'sets this folder up' && echo 1)" "$o"
ln -s /etc/shadow $D/sh; ln -s notes.txt $D/l; ln -s $BH/Documents $D/bob; ln -s ../.ssh $D/keys; chown -h 1001:1001 $D/sh $D/l $D/bob $D/keys
o=$(t "GET fs/perm?path=$D/l" "GET fs/perm?path=$D/sh"); ok "4. a link: said to have none of its own, never followed" "$([ "$(echo "$o" | grep -c '"link":true,"perms":false,"change":"no","why":"a link')" = 2 ] && echo 1)" "$o"

# ---- the places never shown
b '{"mode":"0777"}'; P="/etc/shadow /etc/ssh/ssh_host_x /run/rudolf/home-session /persist/var/log $H/.ssh/id $H/.ssh $D/keys/id $D/bob/notes.txt $D/../.ssh/id $BH/Documents/notes.txt $T/deb/etc/shadow / /home /root /tmp /media/st1/../../etc/shadow"
a=; for p in $P; do set -- "$@" "GET fs/perm?path=$p" "POST fs/perm?path=$p <$T/b"; done; o=$(t "$@"); n=$#; set --
ok "5. never seen nor changed, by name, link or \"..\": /etc's secrets, rudolfd's state, hidden files, another account's home, / (403 each)" "$([ "$n" = 32 ] && [ "$(n3 "$o" 403)" = 32 ] && [ "$(m $H/.ssh/id $BH/Documents/notes.txt $T/deb/etc/shadow /etc/shadow)" = '1001:1001:600 1002:1002:644 0:0:600 0:0:600' ] && echo 1)" "$n $o"
adm '{"mode":"0777","owner":"acct1001"}'; for p in $P; do set -- "$@" "POST fs/perm?path=$p <$T/b"; done; o=$(t "$@"); set --
ok "6. ...nor with the administrator's right password" "$([ "$(n3 "$o" 403)" = 16 ] && ! hs "$o" prompt && [ "$(m $H/.ssh/id $BH/Documents/notes.txt $T/deb/etc/shadow /etc/shadow)" = '1001:1001:600 1002:1002:644 0:0:600 0:0:600' ] && echo 1)" "$o"
mkdir /media/alias /media/store; mount --bind /run/rudolf /media/alias; mount --bind $R /media/store
o=$(t "GET fs/perm?path=/media/alias" "POST fs/perm?path=/media/alias/home-session <$T/b" "POST fs/perm?path=/media/store/$B/Documents/notes.txt <$T/b" "GET fs/perm?path=/media/store/$A/.ssh/id" "POST fs/perm?path=/media/store <$T/b"); ok "7. ...nor where one of them is mounted a second time (by device and inode)" "$([ "$(n3 "$o" 403)" = 5 ] && [ "$(m $BH/Documents/notes.txt)" = 1002:1002:644 ] && echo 1)" "$o"
umount /media/alias /media/store; rmdir /media/alias /media/store

# ---- the account's own files
b '{"mode":"0640","group":"rudolf"}'; o=$(t "POST fs/perm?path=$D/notes.txt <$T/b")
ok "8. its own file: the mode and the group changed without a prompt, answered as it is afterwards" "$(hs "$o" ' 200 ' && hs "$o" '"mode":"0640"' && hs "$o" '"group":{"gid":1000,"group":"rudolf"' && [ "$(m $D/notes.txt)" = 1001:1000:640 ] && echo 1)" "$o"
chown 1001:1000 $D/Sub; chmod 2775 $D/Sub; b '{"mode":"750"}'; cp /bin/true $D/suid; chown 1001:1001 $D/suid; chmod 4755 $D/suid
o=$(t "POST fs/perm?path=$D/Sub <$T/b" "POST fs/perm?path=$D/suid <$T/b"); ok "9. a folder keeps its set-group bit; a file changed loses its set-user bit" "$([ "$(n3 "$o" 200)" = 2 ] && [ "$(m $D/Sub $D/suid)" = '1001:1000:2750 1001:1001:750' ] && echo 1)" "$o $(m $D/Sub $D/suid)"
i=0; o=; for x in '{"mode":"4755"}' '{"mode":"1777"}' '{"mode":"888"}' '{"mode":"64"}' '{"mode":"06440"}' '{"mode":"-644"}' '{"mode":""}' '{"owner":"root"}' '{"owner":"acct1003"}' '{"owner":"0"}' '{"group":"video"}' '{"group":"root"}' '{}' 'mode=0644' '[]' ''; do adm '{}'; [ "${x#\{}" != "$x" ] && [ "$x" != '{}' ] && adm "$x" || b "$x"; o="$o$(t "POST fs/perm?path=$D/notes.txt <$T/b")
"; i=$((i+1)); done
ok "10. no set-user, set-group or sticky bit, no root, no removed account, no device group (video), nothing malformed: 400, even with the administrator's password" "$([ "$(n3 "$o" 400)" = $i ] && [ "$(m $D/notes.txt)" = 1001:1000:640 ] && echo 1)" "$i $o"
b '{"mode":"0777"}'; o=$(t "POST fs/perm?path=$H <$T/b" "POST fs/perm?path=$R/$A <$T/b" "POST fs/perm?path=/home/rudolf/Games <$T/b" "POST fs/perm?path=/media <$T/b" "POST fs/perm?path=/usr/bin/env <$T/b" "POST fs/perm?path=/etc/hostname <$T/b" "POST fs/perm?path=$D/l <$T/b")
adm '{"mode":"0777"}'; o2=$(t "POST fs/perm?path=$H <$T/b" "POST fs/perm?path=/home/rudolf/Games <$T/b" "POST fs/perm?path=/media <$T/b" "POST fs/perm?path=/usr/bin/env <$T/b" "POST fs/perm?path=/etc/hostname <$T/b" "POST fs/perm?path=$D/sh <$T/b")
ok "11. the home itself, a shared folder itself, /media, the system's files, a link: never changed, with or without an administrator" "$([ "$(printf '%s\n%s\n' "$o" "$o2" | grep -c ' 40[39] ')" = 13 ] && ! hs "$o$o2" '"prompt"' && [ "$(stat -c %a $H /media /usr/bin/env $D/notes.txt | tr '\n' ' ')" = '700 1777 755 640 ' ] && echo 1)" "$o $o2 $(stat -c %a $H /media /usr/bin/env)"

# ---- what needs an administrator
echo r > /media/st1/root.txt; chmod 600 /media/st1/root.txt; chown 0:0 /media/st1/root.txt
b '{"mode":"0644","owner":"acct1001","group":"acct1001"}'; o=$(t "GET fs/perm?path=/media/st1/root.txt" "POST fs/perm?path=/media/st1/root.txt <$T/b")
ok "12. root's file on a drive: seen (read: no), to be changed by an administrator; without one 403 with prompt: admin, nothing changed" "$(ln1 "$o" 1 | grep -q '"you":{"read":false,"write":false,"run":false},"change":"admin"' && ln1 "$o" 2 | grep -q ' 403 .*"prompt":"admin"' && [ "$(m /media/st1/root.txt)" = 0:0:600 ] && echo 1)" "$o"
adm '{"mode":"0644","owner":"acct1001"}' Ann wrong; o=$(t "POST fs/perm?path=/media/st1/root.txt <$T/b"); adm '{"mode":"0644","owner":"acct1001"}' Bob "$BPW"; o2=$(t "POST fs/perm?path=/media/st1/root.txt <$T/b")
ok "13. a wrong password, or a standard account's own: refused, nothing changed" "$(hs "$o" 'Wrong password' && hs "$o2" ' 403 ' && hs "$o2" '"prompt":"admin"' && [ "$(m /media/st1/root.txt)" = 0:0:600 ] && echo 1)" "$o $o2"
adm '{"mode":"0640","owner":"acct1001","group":"rudolf"}'; o=$(t "POST fs/perm?path=/media/st1/root.txt <$T/b" "GET fs/read?path=/media/st1/root.txt")
ok "14. with the administrator's: the owner, the group and the mode changed, and the file opens" "$(ln1 "$o" 1 | grep -q ' 200 .*"mode":"0640".*"mine":true' && ln1 "$o" 2 | grep -q '|r' && [ "$(m /media/st1/root.txt)" = 1001:1000:640 ] && echo 1)" "$o"
ok "15. ...said in the security log: who, for whom, where, never the file's name nor the password" "$(health | grep -q "the permissions of a file on the drive st1 were changed for the account $A, with the administrator Ann's permission" && ! health | grep -q "root.txt\|$APW" && echo 1)" "$(health | tail -3)"
b '{"owner":"acct1002"}'; o=$(t "POST fs/perm?path=$D/notes.txt <$T/b"); b '{"group":"acct1002"}'; o2=$(t "POST fs/perm?path=$D/notes.txt <$T/b")
ok "16. its own file given to another account, or to a group it is not in: an administrator too" "$(hs "$o" '"prompt":"admin"' && hs "$o2" '"prompt":"admin"' && [ "$(m $D/notes.txt)" = 1001:1000:640 ] && echo 1)" "$o $o2"
cp /bin/true /media/st1/rs; chown 0:0 /media/st1/rs; chmod 6755 /media/st1/rs; mkdir /media/st1/rd; chmod 2755 /media/st1/rd; adm '{"owner":"acct1001"}'; o=$(t "POST fs/perm?path=/media/st1/rs <$T/b" "POST fs/perm?path=/media/st1/rd <$T/b")
ok "17. root's set-user program given to an account: its set-user and set-group bits gone; a folder keeps its set-group bit" "$([ "$(n3 "$o" 200)" = 2 ] && [ "$(m /media/st1/rs /media/st1/rd)" = '1001:0:755 1001:0:2755' ] && echo 1)" "$o $(m /media/st1/rs /media/st1/rd)"
# 1.6.4 (the review of #1330): a group is found by its name, never taken to be its user's number: acct1002's group moved to 1502
sed 's/^acct1002:x:1002:/acct1002:x:1502:/' $T/group > $T/g2; cat $T/g2 > $T/group;   # (in place: /etc/group is bound to it)
 echo g > /media/st1/gq; chown 1001:1001 /media/st1/gq
adm '{"group":"acct1002"}'; o=$(t "POST fs/perm?path=/media/st1/gq <$T/b"); b '{"group":"acct1002"}'; o2=$(t "GET fs/perm?path=/media/st1/gq")
ok "17b. a group's own number, not its user's: acct1002's group (1502) given, and named so" "$(hs "$o" ' 200 ' && [ "$(m /media/st1/gq)" = 1001:1502:644 ] && hs "$o2" '"group":{"gid":1502,"group":"acct1002"' && echo 1)" "$o $(m /media/st1/gq)"
sed 's/^acct1002:x:1502:/acct1002:x:1002:/' $T/group > $T/g2; cat $T/g2 > $T/group; rm -f /media/st1/gq
echo h > /media/st1/h1; ln /media/st1/h1 /media/st1/h2; echo o > /media/st1/o1; ln /media/st1/o1 /media/st1/o2; chown 1001 /media/st1/o1; adm '{"mode":"0666","owner":"acct1001"}'; o=$(t "GET fs/perm?path=/media/st1/h1" "POST fs/perm?path=/media/st1/h1 <$T/b"); adm '{"owner":"acct1002"}'; o2=$(t "POST fs/perm?path=/media/st1/o1 <$T/b"); b '{"mode":"0600"}'; o3=$(t "POST fs/perm?path=/media/st1/o1 <$T/b")
ok "18. a file with a second name (a hard link) is never changed by root (409); its owner may change its mode" "$(ln1 "$o" 1 | grep -q '"change":"no","why":"this file has a second name' && ln1 "$o" 2 | grep -q ' 409 ' && hs "$o2" ' 409 ' && hs "$o3" ' 200 ' && [ "$(m /media/st1/h1 /media/st1/o1)" = '0:0:644 1001:0:600' ] && echo 1)" "$o $o2 $o3 $(m /media/st1/h1 /media/st1/o1)"
mkdir -m 700 /media/st1/rp; echo x > /media/st1/rp/x; mkfifo /media/st1/ff; adm '{"mode":"0777"}'; o=$(t "POST fs/perm?path=/media/st1/rp/x <$T/b" "POST fs/perm?path=/media/st1/ff <$T/b" "POST fs/perm?path=/media/st1/none <$T/b"); ok "19. a file in a folder the account may not enter (403), a pipe (409), nothing there (404)" "$(ln1 "$o" 1 | grep -q ' 403 ' && ln1 "$o" 2 | grep -q ' 409 ' && ln1 "$o" 3 | grep -q ' 404 ' && [ "$(m /media/st1/rp/x)" = 0:0:644 ] && echo 1)" "$o"
# (a file swapped for a link to a secret, over and over, while an administrator's changes are made: the secret never changes)
echo secret > /run/rudolf/sec; chmod 600 /run/rudolf/sec; cat > $T/swap.sh <<'S'
while [ -e "$1/go" ]; do rm -f "$2/race"; ln -s /run/rudolf/sec "$2/race"; rm -f "$2/race"; echo r > "$2/race"; done
S
mkdir /media/st1/rc; chown 1001 /media/st1/rc; : > $T/go; adm '{"mode":"0666","owner":"acct1001"}'; sh $T/swap.sh $T /media/st1/rc & SW=$!
a=0; for i in $(seq 1 12); do set --; for j in 1 2 3 4 5 6 7 8 9 10; do set -- "$@" "POST fs/perm?path=/media/st1/rc/race <$T/b"; done; a=$((a + $(t "$@" | grep -c ' 200 '))); done; set --; rm $T/go; wait $SW
ok "20. a file swapped for a link to rudolfd's state while 120 changes are made: the state never reached ($a of them changed the file)" "$([ "$(m /run/rudolf/sec)" = 0:0:600 ] && [ $a -gt 0 ] && echo 1)" "$(m /run/rudolf/sec) $a"

# ---- another account's folder, the other accounts
t "ticket $B" >/dev/null; G=$(t "POST fs/open?acct=$B&t=0123456789abcdef0123456789abcdef" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'); adm '{"mode":"0777"}'
o=$(t "GET fs/perm?path=$R/$B/Documents/notes.txt" "GET fs/perm?path=$R/$B/Documents/notes.txt&grant=$G" "POST fs/perm?path=$R/$B/Documents/notes.txt&grant=$G <$T/b" "GET fs/perm?path=$R/$B/.ssh/id&grant=$G")
ok "21. another account's folder: seen only with the window's permission, never changed, its hidden files not seen" "$(ln1 "$o" 1 | grep -q ' 403 ' && ln1 "$o" 2 | grep -q '"user":"acct1002".*"change":"no","why":"another account' && ln1 "$o" 3 | grep -q ' 403 ' && ln1 "$o" 4 | grep -q ' 403 ' && [ "$(m $BH/Documents/notes.txt)" = 1002:1002:644 ] && echo 1)" "$o"
sess $B; echo a > /home/rudolf/Games/ann; chown 1001:1000 /home/rudolf/Games/ann; chmod 640 /home/rudolf/Games/ann; b '{"mode":"0664"}'; o=$(t "POST fs/perm?path=$BH/Documents/notes.txt <$T/b" "GET fs/perm?path=/home/rudolf/Games/ann" "POST fs/perm?path=/home/rudolf/Games/ann <$T/b" "GET fs/perm?path=$D/notes.txt")
adm '{"mode":"0664"}'; o2=$(t "POST fs/perm?path=/home/rudolf/Games/ann <$T/b")
ok "22. a standard account: its own file changed; another's in a shared folder only when an administrator types the password; the administrator's home never" "$(ln1 "$o" 1 | grep -q ' 200 ' && ln1 "$o" 2 | grep -q '"change":"admin"' && ln1 "$o" 3 | grep -q '"prompt":"admin"' && ln1 "$o" 4 | grep -q ' 403 ' && hs "$o2" ' 200 ' && [ "$(m $BH/Documents/notes.txt /home/rudolf/Games/ann)" = '1002:1002:664 1001:1000:664' ] && echo 1)" "$o $o2"
for w in guest ""; do sess $w; echo g > /home/rudolf/Games/g; chown 1000:1000 /home/rudolf/Games/g; chmod 644 /home/rudolf/Games/g; adm '{"mode":"0666"}'; o=$(t "GET fs/perm?path=/home/rudolf/Games/g" "POST fs/perm?path=/home/rudolf/Games/g <$T/b" "POST fs/perm?path=/home/rudolf/Games/ann <$T/b" "POST fs/perm?path=$BH/Documents/notes.txt <$T/b")
ok "23. ${w:-nobody signed in}: seen, nothing changed, with the administrator's password either" "$(ln1 "$o" 1 | grep -q '"change":"no","why"' && [ "$(n3 "$o" 403)" = 3 ] && [ "$(m /home/rudolf/Games/g)" = 1000:1000:644 ] && echo 1)" "$o"; done

# ---- drives
sess $A; adm '{"mode":"0600"}'; mkdir /media/ro1; mount -t tmpfs none /media/ro1; echo r > /media/ro1/r; chown -R 1001 /media/ro1; mount -o remount,ro /media/ro1; o=$(t "GET fs/perm?path=/media/ro1/r" "POST fs/perm?path=/media/ro1/r <$T/b")
ok "24. a read only drive: seen, not changed (409), and says so" "$(ln1 "$o" 1 | grep -q '"change":"no","why":"this drive is read only"' && ln1 "$o" 2 | grep -q ' 409 ' && echo 1)" "$o"
truncate -s 16M $T/e4; mkdir /media/sde1
if mkfs.ext4 -q -F $T/e4 2>/dev/null && mount -o loop $T/e4 /media/sde1 2>/dev/null; then
	b '{"owner":"acct1001","group":"rudolf","mode":"0775"}'; o=$(t "GET fs/perm?path=/media/sde1" "POST fs/perm?path=/media/sde1 <$T/b"); adm '{"owner":"acct1001","group":"rudolf","mode":"0775"}'; o2=$(t "POST fs/perm?path=/media/sde1 <$T/b" "POST fs/mkdir?path=/media/sde1/New")
	ok "25. an ext4 stick whose top is root's: an administrator gives it to the account, which may then write there" "$(ln1 "$o" 1 | grep -q '"change":"admin"' && ln1 "$o" 2 | grep -q '"prompt":"admin"' && [ "$(n3 "$o2" 200)" = 2 ] && [ "$(m /media/sde1)" = 1001:1000:775 ] && [ -d /media/sde1/New ] && echo 1)" "$o $o2"
else skip "an ext4 stick (no loop device here)"; fi
for fs in vfat ntfs; do
	truncate -s 16M $T/$fs; mkdir /media/$fs
	case $fs in vfat) mkfs.vfat $T/$fs >/dev/null 2>&1 && mount -o loop,uid=1001,gid=1001,umask=0022 $T/$fs /media/$fs 2>/dev/null;; ntfs) mkfs.ntfs -q -F $T/$fs >/dev/null 2>&1 && ntfs-3g -o uid=1001,gid=1001,umask=0077 $T/$fs /media/$fs 2>/dev/null;; esac || { skip "a $fs drive (this kernel has none, or no program for it)"; continue; }
	echo w > /media/$fs/w; adm '{"mode":"0600"}'; o=$(t "GET fs/perm?path=/media/$fs/w" "POST fs/perm?path=/media/$fs/w <$T/b")
	ok "26. a $fs drive: said to have no permissions of its own, nothing offered, nothing changed" "$(ln1 "$o" 1 | grep -q '"perms":false,"change":"no","why":"this drive has no permissions of its own' && ! hs "$o" '"mode"' && ln1 "$o" 2 | grep -q ' 409 ' && echo 1)" "$o"
done
for x in $(awk '{print $2}' /proc/mounts | grep '^/media/'); do umount -l $x; done; umount -l /home/acct1001 /home/acct1002 /etc/shadow /etc/hostname /usr/bin/env 2>/dev/null
rm -rf $T; echo "$((N-F))/$N passed, $S skipped"; [ $F = 0 ]
