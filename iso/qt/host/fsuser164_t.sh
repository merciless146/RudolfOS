#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): rudolfd's file requests (fs/...) done as the signed-in account's own Linux user,
# never as root, compiled from rudolfd.c (fixtures/fsuserapi.c). Each account's view of a real file system: an administrator
# (uAdm1, acct1001), a standard account (uStd2, acct1002), Guest and nobody signed in (the desktop's user, 1000), and a third
# account (uOth3, acct1003) whose encrypted folder only an administrator may read, after the administrator prompt, read only,
# never while it is locked. The places never shown (rudolfd's state, the keyring and keys, /etc's secrets, Debian's, the X
# cookie) are tried by name, through links and with "..". Needs root (a private mount namespace; a loop device with ext4's
# encryption for the locked folder, else that case is skipped).   sh fsuser164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FSU_INNER" ] && exec env FSU_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/fsuser.XXXXXX); chmod 0711 $T   # (as /persist: each account's user walks through it)
N=0; F=0; S=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
skip() { S=$((S+1)); echo "SKIP $1"; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
gcc -O1 -w -o $T/t $HERE/fixtures/fsuserapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
c=$HERE/../../sys   # (read before /home is covered)
SRC=$(grep -q 'if (fsu_become()) { reply_err' $c/rudolfd-fsuser.inc && grep -q 'if (!setresuid(0, 0, 0) || !setuid(0)) return -1;' $c/rudolfd-fsuser.inc && [ "$(grep -c 'fs_do(r, op)' $c/rudolfd-fsuser.inc)" = 1 ] && ! grep -q 'sha256sum </proc' $c/rudolfd.c && echo 1)
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home; mount -t tmpfs none /media
# the accounts' users, as au_install writes them (each in its own group and in rudolf, the devices' and shared folders' group)
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002 1003; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002,acct1003' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
# the accounts' folders: on ext4 with encryption when a loop device is there (the locked folder), else a plain folder
truncate -s 64M $T/img; ENC=0
if mkfs.ext4 -q -F -O encrypt $T/img 2>/dev/null && mkdir $T/m && mount -o loop $T/img $T/m 2>/dev/null; then ENC=1; chmod 0711 $T/m; R=$T/m/accounts; else R=$T/accounts; fi
mkdir -p $R; printf 'uAdm1 1001\nuStd2 1002\nuOth3 1003\n' > $T/map
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb FSU_LS=$T/ls.json
printf '%s' '{"data":{"bd95user":"{\"accts\":[{\"id\":\"uAdm1\",\"n\":\"Ann\",\"r\":\"admin\",\"h\":\"x\"},{\"id\":\"uStd2\",\"n\":\"Bob\",\"r\":\"user\",\"h\":\"x\"}]}"}}' > $T/ls.json
t() { $T/t "$@"; }
K1=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n'); K3=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
if [ $ENC = 1 ]; then t "unlock uAdm1 $K1" "unlock uOth3 $K3" >/dev/null; fi
mkdir -p $R/uAdm1 $R/uStd2 $R/uOth3
for a in uAdm1:1001 uStd2:1002 uOth3:1003; do d=$R/${a%%:*}; u=${a##*:}
	mkdir -p $d/Documents $d/.local/share/keyrings $d/.rudolf; echo secret > $d/.local/share/keyrings/login.keyring; echo key > $d/.rudolf/filekey
	echo "notes of $u" > $d/Documents/notes.txt; chown -R $u:$u $d; chmod 0700 $d; chmod 0600 $d/Documents/notes.txt
	mkdir -p /home/acct$u; mount --bind $d /home/acct$u; done
# the shared folders (the desktop user's), a FAT stick as devplug mounted it for 1.6.4 Part 20 item 2's core (uid 1000, gid rudolf, umask 0002; since the dual-boot follow-up, for the account signed in: fxdrive164_t.sh)
mkdir -p /home/rudolf/Documents /home/rudolf/Pictures /home/rudolf/Downloads /home/rudolf/Games/SNES; chown -R 1000:1000 /home/rudolf; chmod 0755 /home/rudolf/Games
echo cookie > /home/rudolf/.Xauthority; echo '{"accounts":1}' > /home/rudolf/.rudolf-ls.json
mkdir -p /media/sdb1/sys; chown 1000:1000 /media/sdb1; chmod 0775 /media/sdb1; echo root-only > /media/sdb1/sys/rootfile; chmod 0600 /media/sdb1/sys/rootfile
# rudolfd's state and the X cookie (never reached), Debian's root
echo tok > /run/rudolf/token; echo xc > /run/rudolf/xauth; mkdir -p $T/deb/usr/bin $T/deb/etc $T/deb/opt $T/deb/root
echo deb > $T/deb/usr/bin/deb-tool; echo 'root:$6$x' > $T/deb/etc/shadow; echo 'Debian' > $T/deb/etc/issue; echo r > $T/deb/root/r
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
H=/home/acct1001; echo hello > $T/hello

# ---- the administrator's own view
sess uAdm1
o=$(t "GET fs/list?path=$H" "POST fs/write?path=$H/Documents/new.txt <$T/hello" "POST fs/mkdir?path=$H/Documents/Sub" "GET fs/read?path=$H/Documents/new.txt")
ok "1. the account's home: listed, written, a folder made, read back" "$(echo "$o" | sed -n 1p | grep -q '"name":"Documents"' && hs "$o" '"message":"saved"' && hs "$o" '"created"' && echo "$o" | sed -n 4p | grep -q '|hello' && echo 1)" "$o"
ok "2. ...made by the account's own user (acct1001) and its own group, never root" "$([ "$(stat -c %u:%g:%a $H/Documents/new.txt)" = 1001:1001:644 ] && [ "$(stat -c %u $H/Documents/Sub)" = 1001 ] && echo 1)" "$(stat -c '%u:%g:%a %n' $H/Documents/new.txt $H/Documents/Sub)"
o=$(t "GET fs/list?path=$H")
ok "3. ...its hidden files (the keyring, .rudolf) not listed" "$(! hs "$o" '.local' && ! hs "$o" '.rudolf' && echo 1)" "$o"
chown root:root $H/Documents/new.txt; chmod 0600 $H/Documents/new.txt
o=$(t "GET fs/read?path=$H/Documents/new.txt" "GET fs/read?path=/media/sdb1/sys/rootfile" "POST fs/delete?path=/media/sdb1/sys/rootfile")
ok "4. the files' own permissions decide: root's 0600 files refused (403), even in the home and on a drive; nothing deleted by root's right" "$([ "$(echo "$o" | grep -c ' 403 ')" -ge 2 ] && [ -f /media/sdb1/sys/rootfile ] && echo "$o" | sed -n 3p | grep -q ' 403 ' && echo 1)" "$o"
o=$(t "POST fs/write?path=/media/sdb1/stick.txt <$T/hello" "GET fs/read?path=/media/sdb1/stick.txt")
ok "5. a drive mounted for every account (gid rudolf, 0775): written and read as before" "$(hs "$o" '"saved"' && hs "$o" '|hello' && [ "$(stat -c %u /media/sdb1/stick.txt)" = 1001 ] && echo 1)" "$o"
o=$(t "GET fs/list?path=/usr/bin" "GET fs/read?path=/etc/hostname" "GET fs/list?path=$T/deb/usr/bin" "GET fs/read?path=$T/deb/etc/issue")
ok "6. the system's folders and Debian's: read" "$([ "$(echo "$o" | grep -c ' 200 ')" = 4 ] && echo 1)" "$o"
o=$(t "POST fs/write?path=/etc/rudolf-x <$T/hello" "POST fs/mkdir?path=/usr/x" "POST fs/delete?path=/etc/hostname" "POST fs/write?path=$T/deb/etc/x <$T/hello" "POST fs/copy?from=/etc/hostname&to=/usr/h")
ok "7. ...read only: nothing written, made or deleted there" "$([ "$(echo "$o" | grep -c ' 403 ')" = 5 ] && [ ! -e /etc/rudolf-x ] && [ -f /etc/hostname ] && echo 1)" "$o"
o=$(t "POST fs/copy?from=/etc/hostname&to=$H/Documents/hostname.txt")
ok "8. ...and copied from there into the home" "$(hs "$o" '"copied"' && cmp -s /etc/hostname $H/Documents/hostname.txt && echo 1)" "$o"
o=$(t "GET fs/list?path=/" "GET fs/list?path=/home" "GET fs/list?path=/root" "GET fs/list?path=/tmp" "GET fs/list?path=/home/acct1002" "GET fs/read?path=/home/acct1002/Documents/notes.txt")
ok "9. nothing else: /, /home, /root, /tmp, another account's home by its Linux name (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 6 ] && echo 1)" "$o"

# ---- the places never shown: by name, by link, by ".."
ln -s /etc/shadow $H/Documents/shadow; ln -s /run/rudolf/token $H/Documents/token; ln -s /run/rudolf/xauth $H/Documents/xc
ln -s ../.local/share/keyrings $H/Documents/kr; ln -s $R/uOth3 $H/Documents/other; ln -s /home/rudolf/.Xauthority /media/sdb1/xa
ln -s /home/rudolf/.rudolf-ls.json /home/rudolf/Documents/ls.json; ln -s $T/deb/root /media/sdb1/debroot; ln -s ../.rudolf $H/Documents/rk
chown -h 1001:1001 $H/Documents/*
o=$(t "GET fs/read?path=/etc/shadow" "GET fs/read?path=/etc/gshadow" "GET fs/read?path=/run/rudolf/token" "GET fs/read?path=/run/rudolf/xauth" "GET fs/read?path=$H/.local/share/keyrings/login.keyring" "GET fs/read?path=$H/.rudolf/filekey" "GET fs/read?path=$T/deb/etc/shadow" "GET fs/list?path=$T/deb/root" "GET fs/read?path=/home/rudolf/.Xauthority" "GET fs/read?path=/home/rudolf/.rudolf-ls.json" "GET fs/read?path=/persist/etc/rudolf/account-users")
ok "10. by name: /etc's shadow and gshadow, rudolfd's token, the X cookie, the keyring, the account's keys, Debian's shadow and /root, the desktop's cookie and record, /persist/etc (403 each)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 11 ] && echo 1)" "$o"
o=$(t "GET fs/read?path=$H/Documents/shadow" "GET fs/read?path=$H/Documents/token" "GET fs/read?path=$H/Documents/xc" "GET fs/read?path=$H/Documents/kr/login.keyring" "GET fs/list?path=$H/Documents/kr" "GET fs/read?path=$H/Documents/other/Documents/notes.txt" "GET fs/read?path=/media/sdb1/xa" "GET fs/read?path=/home/rudolf/Documents/ls.json" "GET fs/list?path=/media/sdb1/debroot" "GET fs/read?path=$H/Documents/rk/filekey" "GET fs/hash?path=$H/Documents/kr/login.keyring" "POST fs/copy?from=$H/Documents/kr/login.keyring&to=/media/sdb1/k")
ok "11. through links: each leads nowhere (403/404), copied nowhere" "$([ "$(echo "$o" | grep -c ' 40[34] ')" = 12 ] && [ ! -e /media/sdb1/k ] && echo 1)" "$o"
o=$(t "GET fs/list?path=$H/Documents")
ok "12. ...and listed as links, without their targets' sizes" "$(hs "$o" '"name":"shadow","dir":false,"size":0,"mtime":0,"bad":"link"' && hs "$o" '"name":"kr","dir":false,"size":0,"mtime":0,"bad":"link"' && echo 1)" "$o"
o=$(t "GET fs/read?path=$H/../acct1002/Documents/notes.txt" "GET fs/read?path=/media/sdb1/../../etc/shadow" "GET fs/list?path=$H/Documents/.." "GET fs/read?path=$H/./.rudolf/filekey" "GET fs/read?path=$H//.rudolf/filekey" "GET fs/list?path=$R/uAdm1/../uOth3")
ok "13. with \"..\", \".\" or \"//\": refused as written (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 6 ] && echo 1)" "$o"
o=$(t "GET fs/list?path=$H/Documents/kr/.." "GET fs/search?path=$H&q=keyring" "POST fs/tree?path=$H")
ok "14. a search and a tree of the home name none of them" "$(echo "$o" | sed -n 1p | grep -q ' 403 ' && ! echo "$o" | sed -n 2,3p | grep -q 'login.keyring\|filekey' && echo 1)" "$o"
o=$(t "POST fs/delete?path=$H" "POST fs/delete?path=/media/sdb1" "POST fs/delete?path=/home/rudolf/Games" "POST fs/delete?path=$H/Documents/kr")
ok "15. a place itself is never deleted (the home, a drive, a shared folder); a link is deleted, not what it leads to" "$([ "$(echo "$o" | head -3 | grep -c ' 403 ')" = 3 ] && echo "$o" | sed -n 4p | grep -q deleted && [ -f $H/.local/share/keyrings/login.keyring ] && echo 1)" "$o"

# ---- the shared folders that stay the desktop user's (Emu's Games)
o=$(t "POST fs/write?path=/home/rudolf/Games/SNES/x.sav <$T/hello" "POST fs/write?path=/home/rudolf/Games/a.sav <$T/hello")
ok "16. Emu's Games: the rudolf group's with the set-group bit, so the account saves there; SNES (the desktop user's 0755) stays its own" "$(echo "$o" | sed -n 1p | grep -q ' 403 ' && echo "$o" | sed -n 2p | grep -q saved && [ "$(stat -c %a:%g /home/rudolf/Games)" = 2775:1000 ] && [ "$(stat -c %u:%g /home/rudolf/Games/a.sav)" = 1001:1000 ] && echo 1)" "$o $(stat -c '%a %g' /home/rudolf/Games)"

# ---- another account's folder
o=$(t "GET fs/list?path=$R/uOth3/Documents" "GET fs/read?path=$R/uOth3/Documents/notes.txt")
ok "17. another account's folder: refused without the administrator prompt (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && hs "$o" 'administrator prompt' && echo 1)" "$o"
t "ticket uOth3" >/dev/null
o=$(t "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef"); G=$(echo "$o" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p')
ok "18. after the prompt: its one-time answer turned into one window's permission (fs/open: 32 hex digits)" "$([ ${#G} = 32 ] && hs "$o" "\"path\":\"$R/uOth3\"" && echo 1)" "$o"
o2=$(t "GET fs/list?path=$R/uOth3/Documents&grant=$G" "GET fs/read?path=$R/uOth3/Documents/notes.txt&grant=$G" "GET fs/hash?path=$R/uOth3/Documents/notes.txt&grant=$G")
ok "...with it: listed and read, as uOth3's own user (its 0600 file)" "$(echo "$o2" | sed -n 1p | grep -q '"name":"notes.txt"' && echo "$o2" | sed -n 2p | grep -q '|notes of 1003' && hs "$o2" '"sha256"' && echo 1)" "$o2"
o=$(t "GET fs/list?path=$R/uOth3/Documents" "GET fs/list?path=$R/uOth3/Documents&grant=00112233445566778899aabbccddeeff" "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef" "GET fs/list?path=$R/uOth3/Documents&t=0123456789abcdef0123456789abcdef")
ok "18b. another window (no permission, a made-up one), the same answer again, or the answer itself as a permission: refused (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 4 ] && echo 1)" "$o"
o=$(t "POST fs/write?path=$R/uOth3/Documents/x&grant=$G <$T/hello" "POST fs/delete?path=$R/uOth3/Documents/notes.txt&grant=$G" "POST fs/mkdir?path=$R/uOth3/D&grant=$G" "POST fs/move?from=$R/uOth3/Documents/notes.txt&to=$R/uOth3/n&grant=$G" "POST fs/copy?from=$R/uOth3/Documents/notes.txt&to=$H/Documents/n&grant=$G")
ok "19. ...read only: nothing written, deleted, made, moved or copied out by rudolfd (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 5 ] && [ -f $R/uOth3/Documents/notes.txt ] && [ ! -e $R/uOth3/Documents/x ] && echo 1)" "$o"
o=$(t "GET fs/read?path=$R/uOth3/.rudolf/filekey&grant=$G" "GET fs/read?path=$R/uOth3/.local/share/keyrings/login.keyring&grant=$G" "GET fs/list?path=$R/uOth3&grant=$G")
ok "20. ...never its keys or keyring; its hidden files not listed" "$(echo "$o" | sed -n 1,2p | grep -c ' 403 ' | grep -q 2 && ! echo "$o" | sed -n 3p | grep -q '.rudolf\|.local' && echo 1)" "$o"
o=$(t "GET fs/places")
ok "21. fs/places: the home (write), the shared folders, the drives, the system and Debian (read only), the other accounts' folders (uOth3 open)" "$(hs "$o" '"who":"account","user":"acct1001"' && hs "$o" "\"path\":\"$H\",\"kind\":\"home\",\"write\":true" && hs "$o" '"path":"/usr","kind":"system","write":false' && hs "$o" '"kind":"debian"' && hs "$o" '"path":"/media","kind":"drives"' && hs "$o" '"id":"uOth3"' && hs "$o" '"open":true' && echo 1)" "$o"
o=$(t "POST fs/release?grant=$G" "GET fs/list?path=$R/uOth3/Documents&grant=$G" "GET fs/places")
ok "22. fs/release (its window closed): refused again; no longer open" "$(hs "$o" '"closed"' && echo "$o" | sed -n 2p | grep -q ' 403 ' && echo "$o" | sed -n 3p | grep -q '"open":false' && echo 1)" "$o"
t "ticket uOth3" >/dev/null; G=$(t "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'); sess uAdm1
o=$(t "GET fs/list?path=$R/uOth3/Documents&grant=$G")
ok "22b. a permission ends with the session: a new sign-in of the same account refuses the old window's (403)" "$(hs "$o" ' 403 ' && echo 1)" "$o"
if [ $ENC = 1 ]; then
	t "ticket uOth3" >/dev/null; G=$(t "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'); t "lock uOth3" >/dev/null; t "ticket uOth3" >/dev/null
	o=$(t "GET fs/list?path=$R/uOth3/Documents&grant=$G" "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef")
	ok "23. a locked encrypted folder: never, even with a window's permission, and no new one (423)" "$([ "$(echo "$o" | grep -c ' 423 ')" = 2 ] && echo 1)" "$o"
	t "unlock uOth3 $K3" >/dev/null
else skip "23. a locked encrypted folder (no loop device with ext4's encryption here)"; fi

# ---- the places never shown, mounted a second time (by device and inode): rudolfd's run folder, Debian's /etc, the accounts' store
mkdir -p /media/alias /media/etc2 /media/store; mount --bind /run/rudolf /media/alias; mount --bind $T/deb/etc /media/etc2; mount --bind $R /media/store
o=$(t "GET fs/read?path=/media/alias/token" "GET fs/list?path=/media/alias" "GET fs/hash?path=/media/alias/xauth" "GET fs/read?path=/media/etc2/shadow" "GET fs/list?path=/media/store" "GET fs/read?path=/media/store/uOth3/Documents/notes.txt" "GET fs/read?path=/media/store/uAdm1/.rudolf/filekey" "GET fs/tree?path=/media/alias" "GET fs/search?path=/media/store&q=notes")
ok "30. a second mount of rudolfd's run folder, Debian's shadow, the accounts' store: nothing read, listed or searched there (403 each)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 9 ] && ! hs "$o" '|tok' && ! hs "$o" 'notes of' && echo 1)" "$o"
o=$(t "GET fs/read?path=/media/etc2/issue" "GET fs/list?path=/media")
ok "...what else is there still read (Debian's issue); /media lists the drive and Debian's /etc, never the run folder or the store" "$(hs "$o" '|Debian' && hs "$o" '"name":"etc2"' && hs "$o" '"name":"sdb1"' && ! hs "$o" '"name":"alias"' && ! hs "$o" '"name":"store"' && echo 1)" "$o"
o=$(t "POST fs/write?path=/media/alias/x <$T/hello" "POST fs/mkdir?path=/media/alias/d" "POST fs/delete?path=/media/alias/token" "POST fs/copy?from=$H/Documents/hostname.txt&to=/media/alias/h" "POST fs/move?from=/media/alias/token&to=$H/Documents/t" "POST fs/copy?from=/media/alias/token&to=$H/Documents/t2")
ok "...nothing written, made, deleted, copied or moved there either (403, said as not reachable)" "$([ "$(echo "$o" | grep -c ' 403 .*not a place this account can reach')" = 6 ] && [ -f /run/rudolf/token ] && [ ! -e /run/rudolf/x ] && [ ! -e $H/Documents/t2 ] && echo 1)" "$o"
umount /media/alias /media/etc2 /media/store

# ---- a standard account, Guest, nobody
sess uStd2
o=$(t "ticket uOth3")
o=$(t "GET fs/list?path=/home/acct1002/Documents" "GET fs/read?path=/home/acct1002/Documents/notes.txt")
ok "24. a standard account: its own home, as acct1002" "$([ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && echo 1)" "$o"
o=$(t "GET fs/list?path=$R/uOth3/Documents&grant=deadbeefdeadbeefdeadbeefdeadbeef" "GET fs/list?path=$R/uAdm1" "GET fs/list?path=$H/Documents" "GET fs/read?path=$R/uAdm1/Documents/notes.txt")
ok "25. ...never another account's folder, nor the administrator's home (403; a made-up answer counts for nothing)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 4 ] && echo 1)" "$o"
# ---- 1.6.5: Wine's own C: drive, the account's: a place of its own, read and written, but for Wine's windows folder
sess uAdm1; C=$H/.wine/drive_c; G=$C/users/rudolf/StarportGE; mkdir -p $G/data $C/windows/system32 "$C/Program Files" "$C/ProgramData"; echo MZ > $G/Launcher.exe; echo d > $G/data/a.ogg; echo dll > $C/windows/system32/kernel32.dll; echo reg > $H/.wine/system.reg
ln -s /home/rudolf/Documents $C/users/rudolf/Documents; ln -s /etc/shadow $C/users/rudolf/evil; ln -s ../../../../.local/share/keyrings $C/users/rudolf/kr; chown -hR 1001:1001 $H/.wine
o=$(t "GET fs/places" "GET fs/list?path=$C" "GET fs/list?path=$C/users/rudolf")
ok "31. Wine's C: in fs/places once, written; listed, the program in it; what leads to a secret is a link that is not followed" "$(hs "$o" "\"path\":\"$C\",\"kind\":\"wine\",\"write\":true" && [ "$(echo "$o" | sed -n 1p | grep -o '"kind":"wine"' | wc -l)" = 1 ] && echo "$o" | sed -n 2p | grep -q '"name":"windows"' && echo "$o" | sed -n 3p | grep -q '"name":"StarportGE","dir":true' && echo "$o" | sed -n 3p | grep -q '"name":"evil"[^}]*"bad":"link"' && echo 1)" "$o"
o=$(t "GET fs/read?path=$C/users/rudolf/evil" "GET fs/list?path=$C/users/rudolf/kr" "GET fs/read?path=$H/.wine/system.reg" "GET fs/list?path=$H/.wine" "GET fs/read?path=$C/../../.local/share/keyrings/login.keyring")
ok "32. ...nothing else hidden through it: a link to a secret, the keyring, the rest of .wine (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 5 ] && echo 1)" "$o"
o=$(t "POST fs/delete?path=$C/windows/system32/kernel32.dll" "POST fs/trash?path=$C/windows" "POST fs/move?from=$C/windows&to=$C/w2" "POST fs/write?path=$C/windows/x <$T/hello" "POST fs/trash?path=$C/users/rudolf" "POST fs/delete?path=$C/users" "POST fs/move?from=$C/users&to=$C/u2" "POST fs/trash?path=$C" "POST fs/delete?path=$C")
ok "33. ...Wine's windows folder read only; the drive and its first folders never deleted or moved themselves (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 9 ] && [ -f $C/windows/system32/kernel32.dll ] && [ -d $G ] && echo 1)" "$o"
o=$(t "POST fs/trash?path=$G" "GET fs/trash-list"); n=$(echo "$o" | sed -n 1p | grep -c ' 200 ')
ok "34. a program there: moved to the account's Trash, listed with where it was, nothing left behind" "$([ "$n" = 1 ] && [ ! -e $G ] && [ -f $H/.local/share/Trash/files/StarportGE/data/a.ogg ] && hs "$o" 'StarportGE' && echo 1)" "$o"
sess uStd2; o=$(t "GET fs/list?path=$C" "GET fs/places")
ok "35. ...another account's never; an account without Wine has no such place" "$(echo "$o" | sed -n 1p | grep -q ' 403 ' && ! hs "$o" '"kind":"wine"' && echo 1)" "$o"
# ---- 1.6.5: all=1: everything on the disk, read only, but for the secrets, which are only named
sess uAdm1; P=/persist; mkdir -p $P; mount -t tmpfs none $P; chmod 755 $P; mkdir -p $P/ai $P/etc/rudolf $P/var/log $P/home/rudolf/.config/chromium $P/home/rudolf/Games $P/debian.debs $P/debian/usr/lib/.build-id $P/os $P/pkg/.rudolf-x; chmod 700 $P/debian.debs
printf model > $P/ai/model.bin; echo k > $P/etc/rudolf/key; echo rec > $P/home/rudolf/.rudolf-ls.json; echo c > $P/home/rudolf/.config/chromium/Cookies; echo b > $P/debian/usr/lib/.build-id/x; echo s > $P/pkg/.rudolf-x/s; ln -s /etc/shadow $P/os/evil; ln -s ../etc/rudolf/key $P/os/evil2
mkdir -p $H/.config/app/.deep $H/.config/gh $H/.ssh $H/.cache $H/Project/.git $H/Downloads/.quarantine; printf conf > $H/.config/app/settings; echo tok > $H/.config/gh/hosts.yml; echo pk > $H/.ssh/id; echo cred > $H/.git-credentials; echo cr > $H/Project/.git-credentials; echo g > $H/Project/.git/config; echo v > $H/Downloads/.quarantine/virus; chown -R 1001:1001 $H/.config $H/.ssh $H/.cache $H/Project $H/Downloads $H/.git-credentials
sec() { echo "$1" | grep -q "\"name\":\"$2\"[^}]*\"bad\":\"secret\""; }
o=$(t "GET fs/list?path=$H" "GET fs/list?path=$H&all=1" "GET fs/list?path=$H/.config&all=1" "GET fs/read?path=$H/.config/app/settings&all=1" "GET fs/list?path=$H/Project&all=1" "GET fs/list?path=$H/Downloads&all=1"); l1=$(echo "$o" | sed -n 1p); l2=$(echo "$o" | sed -n 2p); l3=$(echo "$o" | sed -n 3p)
ok "36. the home with all=1: its hidden folders listed and read; without it as before; .ssh, .git-credentials and .rudolf only named" "$(! hs "$l1" '.config' && hs "$l2" '"name":".config","dir":true,"size"' && ! sec "$l2" .config && sec "$l2" .ssh && sec "$l2" .git-credentials && sec "$l2" .rudolf && sec "$l3" gh && echo "$o" | sed -n 4p | grep -q '|conf' && echo "$o" | sed -n 5p | grep -q '"name":".git","dir":true,"size":[0-9]*,"mtime":[1-9]' && sec "$(echo "$o" | sed -n 5p)" .git-credentials && sec "$(echo "$o" | sed -n 6p)" .quarantine && echo 1)" "$o"
o=$(t "GET fs/read?path=$H/.ssh/id&all=1" "GET fs/read?path=$H/.git-credentials&all=1" "GET fs/read?path=$H/.config/gh/hosts.yml&all=1" "GET fs/list?path=$H/.rudolf&all=1" "GET fs/read?path=$H/.local/share/keyrings/login.keyring&all=1" "GET fs/read?path=$H/Downloads/.quarantine/virus&all=1" "GET fs/read?path=$H/Project/.git-credentials&all=1" "POST fs/copy?from=$H/.ssh/id&to=$H/Documents/id&all=1")
ok "37. ...the secrets themselves never read, listed or copied (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 8 ] && [ ! -e $H/Documents/id ] && echo 1)" "$o"
o=$(t "POST fs/write?path=$H/.config/app/settings&all=1 <$T/hello" "POST fs/delete?path=$H/.config/app/settings&all=1" "POST fs/trash?path=$H/.config&all=1" "POST fs/mkdir?path=$H/.config/x&all=1" "POST fs/move?from=$H/.config/app&to=$H/Documents/app&all=1" "POST fs/copy?from=$H/Documents/hostname.txt&to=$H/.config/h&all=1" "POST fs/copy?from=$H/.config/app/settings&to=$H/Documents/settings&all=1")
ok "38. ...read only: nothing hidden written, deleted, made or moved; copied out of there" "$([ "$(echo "$o" | grep -c ' 403 ')" = 6 ] && [ "$(cat $H/.config/app/settings)" = conf ] && [ "$(cat $H/Documents/settings)" = conf ] && echo 1)" "$o"
o=$(t "GET fs/list?path=$P&all=1" "GET fs/read?path=$P/ai/model.bin&all=1" "GET fs/list?path=$P/home/rudolf&all=1" "GET fs/list?path=$P/debian/usr/lib&all=1" "GET fs/list?path=$P/pkg&all=1" "GET fs/places" "GET fs/list?path=$P/os&all=1"); l1=$(echo "$o" | sed -n 1p); l3=$(echo "$o" | sed -n 3p)
ok "39. an administrator: the whole disk with all=1; its records, what root alone may open, the desktop's own store only named" "$(hs "$l1" '"name":"ai","dir":true,"size"' && ! sec "$l1" ai && sec "$l1" etc && sec "$l1" var && sec "$l1" debian.debs && echo "$o" | sed -n 2p | grep -q '|model' && hs "$l3" '"name":"Games"' && sec "$l3" .config && sec "$l3" .rudolf-ls.json && ! sec "$(echo "$o" | sed -n 4p)" .build-id && sec "$(echo "$o" | sed -n 5p)" .rudolf-x && hs "$o" '"path":"/persist","kind":"disk","write":false' && echo "$o" | sed -n 7p | grep -q '"name":"evil2"[^}]*"bad":"link"' && echo 1)" "$o"
o=$(t "GET fs/list?path=$P" "GET fs/list?path=$P/etc&all=1" "GET fs/read?path=$P/etc/rudolf/key&all=1" "GET fs/read?path=$P/home/rudolf/.rudolf-ls.json&all=1" "GET fs/read?path=$P/home/rudolf/.config/chromium/Cookies&all=1" "GET fs/read?path=$P/os/evil&all=1" "GET fs/read?path=$P/os/evil2&all=1" "POST fs/write?path=$P/ai/x&all=1 <$T/hello" "POST fs/delete?path=$P/ai/model.bin&all=1" "GET fs/list?path=/&all=1" "GET fs/list?path=/run/rudolf&all=1" "GET fs/list?path=$P/debian.debs&all=1")
ok "40. ...only with it, only to read, never a secret, through a link or by name (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 12 ] && [ -f $P/ai/model.bin ] && echo 1)" "$o"
sess uStd2; o=$(t "GET fs/list?path=$P&all=1" "GET fs/read?path=$P/ai/model.bin&all=1" "GET fs/places" "GET fs/list?path=/home/acct1002&all=1" "GET fs/list?path=$H&all=1"); sess guest; o2=$(t "GET fs/list?path=$P&all=1" "GET fs/list?path=$H&all=1" "GET fs/list?path=/home/rudolf/Documents&all=1")
ok "41. a standard account: its own hidden files, not the disk; Guest: neither" "$([ "$(echo "$o" | grep -c ' 403 ')" = 3 ] && ! hs "$o" '"kind":"disk"' && sec "$(echo "$o" | sed -n 4p)" .rudolf && [ "$(echo "$o2" | grep -c ' 40[03] ')" = 2 ] && echo 1)" "$o $o2"
umount $P; rmdir $P 2>/dev/null
# (1.6.5, docs/plan-1.6.5.md Part 18, item 4: File Explorer's free space: the folder's own disk's, as df has it, said with its list)
sess uAdm1; mkdir -p /media/sdb2; mount -t tmpfs -o size=24m none /media/sdb2; head -c 5000000 /dev/zero > /media/sdb2/five.bin; chown -R 1000:1000 /media/sdb2; chmod 0775 /media/sdb2
room() { df -B1 --output=avail,size "$1" | awk 'NR==2{printf "],\"free\":%s,\"total\":%s}", $1, $2}'; }
o=$(t "GET fs/list?path=/media/sdb2"); w=$(room /media/sdb2)
ok "47. a drive's list says the room on that drive, exactly as df does" "$(hs "$o" "$w" && hs "$w" '"total":25165824' && echo 1)" "$w / $o"
o=$(t "GET fs/list?path=$H/Documents"); w=$(room $H/Documents)
ok "48. ...the home's folder: its own disk's room, not the drive's" "$(hs "$o" "$w" && echo 1)" "$w / $(echo "$o" | tail -c 200)"
o=$(t "GET fs/list?path=/etc/ssl/private" "GET fs/list?path=$H/.ssh" "GET fs/list?path=$R/uOth3" "GET fs/list?path=/run/rudolf")
ok "49. ...a place refused says nothing of its disk" "$([ "$(echo "$o" | grep -c ' 403 ')" = 4 ] && ! hs "$o" '"free"' && echo 1)" "$o"
umount /media/sdb2; rmdir /media/sdb2
sess guest
o=$(t "GET fs/list?path=$R/uOth3/Documents" "GET fs/list?path=$H" "GET fs/read?path=/home/acct1002/Documents/notes.txt" "POST fs/release?acct=uOth3" "POST fs/open?acct=uOth3&t=0123456789abcdef0123456789abcdef")
ok "26. Guest: no account's folder or home, no permission (40x), says why" "$([ "$(echo "$o" | grep -c ' 40[03] ')" = 5 ] && hs "$o" 'Guest cannot' && echo 1)" "$o"
o=$(t "GET fs/list?path=/home/rudolf/Documents" "POST fs/write?path=/home/rudolf/Documents/g.txt <$T/hello" "GET fs/places")
ok "27. ...the shared folders as the desktop's user (1000); its places, no others" "$(hs "$o" '"saved"' && [ "$(stat -c %u /home/rudolf/Documents/g.txt)" = 1000 ] && hs "$o" '"who":"guest","user":"rudolf"' && hs "$o" '"others":[]' && echo 1)" "$o"
sess ""
o=$(t "GET fs/list?path=$R/uAdm1" "GET fs/read?path=/media/sdb1/sys/rootfile" "GET fs/list?path=/home/rudolf/Pictures")
ok "28. nobody signed in: the desktop's user, never root (an account's folder and root's file refused)" "$(echo "$o" | sed -n 1,2p | grep -c ' 403 ' | grep -q 2 && echo "$o" | sed -n 3p | grep -q ' 200 ' && echo 1)" "$o"
# ---- the source: never root for a file's read, write, list, delete, copy or move
ok "29. the source: fs_do runs only in the child that became the user (setgroups, setresgid, setresuid, then no way back)" "$SRC"
umount /home/acct1001 /home/acct1002 /home/acct1003 2>/dev/null; [ $ENC = 1 ] && umount $T/m
rm -rf $T; echo "$((N-F))/$N passed${S:+, $S skipped}"; [ $F = 0 ]
