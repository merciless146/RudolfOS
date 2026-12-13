#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): "This computer", read as the account's own user. rudolfd's file requests
# (rudolfd-fsuser.inc, through fixtures/fxuserapi.c: rudolfd.c's own code, each request in a process of its own as main's fork
# makes it) on a real ext4 drive with the encrypt feature, the accounts made as the page makes them (fixtures/deskls.js: Ann an
# administrator, Bob a standard account, their real folder keys), and their Linux users (acct2001, acct2002; never uid 1001, the runner itself on GitHub):
#   - each account's view (Ann the administrator, Bob a standard account, Guest, nobody): what is shown, refused and prompted;
#     the process really that user afterwards (its ids, no capability, undumpable, rudolfd's token and rudolf-rootd gone);
#   - the never-places never reached by any path, link, ".." or second mount, even a file the account owns (its keyring);
#   - the files' own permissions decide: the home written as the account, the system's folders read only, the shared folders
#     as the desktop's user, a copy between two users' folders;
#   - another account's folder: only for the administrator signed in, after the prompt (fs/admit), read only, as that account,
#     until fs/admit-end; never while locked; never for a standard account or Guest;
#   - the real rudolfd with its confinement on (seccomp, Landlock, the narrow capabilities): the same requests answered;
#   - devplug mounts FAT, exFAT and NTFS writable by the desktop's group (a FAT image, when mkfs.vfat is there).
# Needs root (a loop device and a private mount namespace), gcc, node and curl.   sh fxuser164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FX164_INNER" ] && exec env FX164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/fx164.XXXXXX); chmod 755 $T
mount --make-rprivate / 2>/dev/null
RDP=
trap 'for p in $RDP; do kill $p 2>/dev/null; done; umount -l /media /home /persist /run /usr/share/rudolf/www 2>/dev/null; umount $T/m 2>/dev/null; rm -rf $T' EXIT
# (everything from the source tree first: /home is this test's own below, and the tree may be under it, as on GitHub's runners)
gcc -O1 -w -o $T/t $HERE/fixtures/fxuserapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
printf '#!/bin/sh\nexit 0\n' > $T/ru; chmod 755 $T/ru
[ -n "$FX164_NO_DAEMON" ] || gcc -O2 -w -DRU_BIN="\"$T/ru\"" -o $T/rudolfd $SYS/rudolfd.c -lz || { echo "FAIL build rudolfd"; exit 1; }
sed -n '/^mount_part()/,/^}/p' $SYS/root/usr/lib/rudolf/devplug > $T/mount_part
[ -n "$FX164_NO_DAEMON" ] || { mkdir -p /usr/share/rudolf/www && mount --bind $HERE/../../www /usr/share/rudolf/www; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); APW=$(k Ann pw); BPW=$(k Bob pw)
printf %s "$(k Ann home)" > $T/ka; printf %s "$(k Bob home)" > $T/kb
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
not() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
code() { echo "$1" | head -1 | cut -d' ' -f2; }
t() { $T/t $T/etc $T/ls.json "$@"; }
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }

# ---- the computer: /run, /home and /media of this namespace's own, /persist an ext4 drive with the encrypt feature
mount -t tmpfs none /run; mkdir -p /run/rudolf /run/user; touch /run/rudolf/persistent
truncate -s 64M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir -p $T/m /persist /media
mount -o loop $T/img /persist 2>/dev/null || { echo "SKIP: no loop device"; exit 0; }
mkdir -p /persist/etc/rudolf /persist/debian/usr/share /persist/debian/etc /persist/var/log
printf 'uAnnA1b2 2001 moved\nuBobC3d4 2002 moved\n' > /persist/etc/rudolf/account-users; echo 'records' > /persist/etc/rudolf/secret
echo 'debian' > /persist/debian/usr/share/d.txt; echo 'x' > /persist/debian/etc/shadow; chmod 644 /persist/debian/etc/shadow
mount -t tmpfs none /home; mount -t tmpfs none /media
mkdir -p $T/etc; cat > $T/etc/passwd <<'EOF'
root:x:0:0:root:/root:/bin/sh
rudolf:x:1000:1000:Rudolf OS:/home/rudolf:/bin/sh
acct2001:x:2001:2001:Rudolf OS account uAnnA1b2:/home/acct2001:/bin/sh
acct2002:x:2002:2002:Rudolf OS account uBobC3d4:/home/acct2002:/bin/sh
EOF
cat > $T/etc/group <<'EOF'
root:x:0:root,acct2001
audio:x:29:rudolf,acct2001,acct2002
rudolf:x:1000:acct2001,acct2002
acct2001:x:2001:
acct2002:x:2002:
EOF
# the accounts' folders, opened with their own keys as the sign-in screen does (nobody signed in yet)
o=$(t "H POST home/unlock?acct=$A <$T/ka" "H POST home/unlock?acct=$B <$T/kb")
ok "0. Ann's and Bob's encrypted folders made and opened" "$([ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && [ -d /persist/accounts/$A/Documents ] && echo 1)" "$o"
AH=/persist/accounts/$A; BH=/persist/accounts/$B
echo 'Ann wrote this' > $AH/Documents/a.txt; mkdir -p $AH/.local/share/keyrings $AH/.rudolf; echo 'ann secret' > $AH/.local/share/keyrings/login.keyring; echo 'state' > $AH/.rudolf/x
echo 'bashrc' > $AH/.bashrc
ln -s /run/rudolf $AH/Documents/l-run; ln -s /persist/etc $AH/Documents/l-etc; ln -s ../.local/share/keyrings/login.keyring $AH/Documents/l-key
ln -s $BH $AH/Documents/l-bob; ln -s /etc/shadow $AH/Documents/l-shadow; ln -s /usr/share $AH/Documents/l-usr; ln -s ../.local/share/keyrings $AH/Documents/l-kdir
chown -R 2001:2001 $AH; chmod 700 $AH
echo 'Bob wrote this' > $BH/Documents/b.txt; chmod 600 $BH/Documents/b.txt; echo 'bob keyring' > $BH/.rudolf/k; chown -R 2002:2002 $BH; chmod 700 $BH
# Ann signed in: her folder her Linux user's home, her Documents also over the desktop's /home/rudolf/Documents
mkdir -p /home/acct2001 /home/acct2002 /home/rudolf; mount --bind $AH /home/acct2001
mkdir -p /home/rudolf/Documents /home/rudolf/Games /home/rudolf/Downloads/.incoming /home/rudolf/Pictures
echo '{}' > /home/rudolf/.rudolf-ls.json; echo 'g' > /home/rudolf/Games/g0.txt; chown 1000:1000 /home/rudolf /home/rudolf/Documents /home/rudolf/Games /home/rudolf/Games/g0.txt /home/rudolf/Downloads /home/rudolf/Pictures; chmod 700 /home/rudolf
mount --bind $AH/Documents /home/rudolf/Documents
signin() { printf '%s\n' "$1" > /run/rudolf/home-session; rm -f /run/rudolf/guest-session; printf 'DISPLAY=:0\nHOME=/home/%s\nUSER=%s\n' "$2" "$2" > /run/rudolf/acct-session.env; }
signin $A acct2001
# a drive (FAT's stand-in: root's, the desktop's group may write) and RUDOLFDATA mounted a second time as a drive
mkdir /media/stick /media/alias; mount -t tmpfs -o mode=0775,uid=0,gid=1000 none /media/stick; mount --bind /persist /media/alias
H=/persist/var/log/health.log

# ---- Ann (an administrator) signed in
o=$(t "GET fs/places")
ok "1. places: Ann's home, her user, an administrator, Bob's folder offered (open), the system's and Debian's folders" "$(has "$o" '"home":"/home/acct2001"')$(has "$o" '"user":"acct2001"')$(has "$o" '"admin":true')$(has "$o" "\"id\":\"$B\"")$(has "$o" '"locked":false')$(has "$o" '"/usr"')$(has "$o" '/persist/debian/usr')" "$o"
o=$(t "GET fs/list?path=/home/acct2001/Documents")
ok "2. her Documents listed, as her own user (uid 2001, no capability, undumpable, rudolfd's token and rudolf-rootd gone)" "$(has "$o" '"name":"a.txt"')$(has "$o" '#cred uid=2001 euid=2001 fsuid=2001 gid=2001 caps=0000000000000000 dump=0 token=0 rootfd=-1')" "$o"
ok "...the links into never-places shown as links, nothing of what they lead to" "$(has "$o" '"name":"l-run","dir":false,"size":0,"mtime":0,"bad":"link"')$(has "$o" '"name":"l-key","dir":false,"size":0,"mtime":0,"bad":"link"')$(has "$o" '"name":"l-etc","dir":false,"size":0,"mtime":0,"bad":"link"')" "$o"
o=$(t "GET fs/list?path=/home/acct2001"); o2=$(t "GET fs/list?path=/home/acct2001&hidden=1")
ok "3. her home: no dot names; with hidden=1 her .bashrc and .local, never .rudolf" "$(has "$o" '"Documents"')$(not "$o" '.bashrc')$(has "$o2" '"name":".bashrc"')$(has "$o2" '"name":".local"')$(not "$o2" '".rudolf"')" "$o / $o2"
o=$(t "GET fs/list?path=/home/acct2001/.local/share&hidden=1"); ok "...nor her keyring's folder in .local/share" "$(has "$o" ' 200 ')$(not "$o" 'keyrings')" "$o"
o=$(t "GET fs/read?path=/home/acct2001/Documents/a.txt"); ok "4. a file read, as her user" "$(has "$o" 'Ann wrote this')$(has "$o" '#cred uid=2001 euid=2001')" "$o"
i=0
for p in /home/acct2001/.local/share/keyrings/login.keyring /home/acct2001/Documents/l-key /home/acct2001/Documents/l-kdir/login.keyring /home/acct2001/.rudolf/x \
	/run/rudolf/home-keys/$A /home/acct2001/Documents/l-run/home-session /persist/etc/rudolf/account-users /home/acct2001/Documents/l-etc/rudolf/account-users \
	/etc/shadow /home/acct2001/Documents/l-shadow /persist/debian/etc/shadow /home/rudolf/.rudolf-ls.json /home/rudolf/Downloads/.incoming \
	/media/alias/etc/rudolf/account-users /media/alias/accounts/$B/Documents/b.txt /home/acct2001/Documents/l-bob/Documents/b.txt $BH/Documents/b.txt \
	/home/acct2001/../acct2002 /home/acct2001/Documents/../.rudolf/x /root /run/user; do
	i=$((i+1)); o=$(t "GET fs/read?path=$p" "GET fs/list?path=$p" "GET fs/hash?path=$p")
	ok "5.$i. never reached: $p (read, list, hash)" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 3 ] && echo 1)$(not "$o" 'ann secret')$(not "$o" 'records')$(not "$o" 'Bob wrote this')$(not "$o" 'uAnnA1b2 2001')" "$o"
done
o=$(t "GET fs/list?path=/media/alias"); ok "6. RUDOLFDATA mounted again as a drive: its records and the accounts' store not even listed" "$(has "$o" ' 200 ')$(not "$o" '"etc"')$(not "$o" '"accounts"')$(has "$o" '"debian"')" "$o"
o=$(t "GET fs/tree?path=/home/acct2001" "GET fs/search?path=/home/acct2001&q=key" "GET fs/search?path=/media/alias&q=account")
ok "7. tree and search: no dot name, no link, no never-place" "$(not "$o" 'login.keyring')$(not "$o" '.rudolf')$(not "$o" 'account-users')$(has "$o" '"p":"Documents/a.txt"')" "$o"
o=$(t "GET fs/list?path=/etc" "GET fs/read?path=/etc/hostname" "GET fs/read?path=/persist/debian/usr/share/d.txt")
ok "8. the system's folders and Debian's read (no shadow, gshadow or sudoers listed)" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && echo 1)$(not "$o" '"name":"shadow"')$(not "$o" '"name":"gshadow"')$(has "$o" 'debian')" "$o"
o=$(t "POST fs/write?path=/etc/rudolf-x <$T/ka" "POST fs/mkdir?path=/usr/x" "POST fs/delete?path=/etc/hostname" "POST fs/write?path=/persist/debian/usr/x <$T/ka")
ok "...and never written there (read only)" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 4 ] && echo 1)$([ ! -e /etc/rudolf-x ] && echo 1)" "$o"
echo 'new' > $T/new
o=$(t "POST fs/write?path=/home/acct2001/Documents/n.txt <$T/new" "POST fs/mkdir?path=/home/acct2001/Documents/d" "POST fs/write?path=/home/rudolf/Documents/legacy.txt <$T/new")
ok "9. written in her home as her own user: the files are hers (also through the desktop's /home/rudolf/Documents, hers)" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && echo 1)$([ "$(stat -c %u $AH/Documents/n.txt)$(stat -c %u $AH/Documents/d)$(stat -c %u $AH/Documents/legacy.txt)" = 200120012001 ] && echo 1)" "$o"
o=$(t "POST fs/write?path=/home/acct2001/.local/share/keyrings/login.keyring <$T/new" "POST fs/write?path=/home/acct2001/.rudolf/y <$T/new" "POST fs/delete?path=/home/acct2001/.local/share/keyrings/login.keyring" "POST fs/write?path=/home/acct2001/Documents/l-kdir/z <$T/new" "POST fs/write?path=/home/acct2001/Documents/x.rudolf-tmp <$T/new")
ok "...never her keyring or rudolfd's own names, not even through a link" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 [45]0[03]')" = 5 ] && echo 1)$([ "$(cat $AH/.local/share/keyrings/login.keyring)" = 'ann secret' ] && [ ! -e $AH/.local/share/keyrings/z ] && echo 1)" "$o"
o=$(t "POST fs/write?path=/home/rudolf/Games/g1.txt <$T/new" "POST fs/copy?from=/home/acct2001/Documents/a.txt&to=/home/rudolf/Games/a.txt" "POST fs/move?from=/home/acct2001/Documents/n.txt&to=/home/rudolf/Games/n.txt")
ok "10. the shared Games folder as the desktop's user (1000); a copy from her home into it read as her, written as it; a move between two users: copy, then delete (409)" "$(has "$(echo "$o" | sed -n 1p)" ' 200 ')$(has "$(echo "$o" | sed -n 3p)" ' 200 ')$(has "$(echo "$o" | sed -n 5p)" ' 409 ')$([ "$(stat -c %u /home/rudolf/Games/g1.txt)$(stat -c %u /home/rudolf/Games/a.txt)" = 10001000 ] && [ "$(cat /home/rudolf/Games/a.txt)" = 'Ann wrote this' ] && echo 1)" "$o"
o=$(t "POST fs/copy?from=/home/rudolf/Games/g0.txt&to=/home/acct2001/Documents/g0.txt" "POST fs/move?from=/home/acct2001/Documents/n.txt&to=/home/acct2001/n.txt" "POST fs/copy?from=/home/acct2001/Documents/l-key&to=/home/acct2001/k.txt" "POST fs/copy?from=/home/acct2001/.local/share/keyrings/login.keyring&to=/home/acct2001/k.txt")
ok "...back into her home (hers), a move inside it; never a link or her keyring copied out" "$(has "$(echo "$o" | sed -n 1p)" ' 200 ')$(has "$(echo "$o" | sed -n 3p)" ' 200 ')$(has "$(echo "$o" | sed -n 5p)" ' 404 ')$(has "$(echo "$o" | sed -n 7p)" ' 403 ')$([ "$(stat -c %u $AH/Documents/g0.txt)" = 2001 ] && [ ! -e $AH/k.txt ] && echo 1)" "$o"
o=$(t "POST fs/write?path=/media/stick/s.txt <$T/new" "GET fs/list?path=/media/stick" "POST fs/delete?path=/media/stick/s.txt")
ok "11. a drive (root's, the desktop's group writes): written, listed and deleted as her user" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && echo 1)$(has "$o" 's.txt')" "$o"
o=$(t "GET fs/list?path=/" "GET fs/read?path=/")
ok "12. / lists the reachable top folders only; nothing read there" "$(has "$o" '"name":"usr"')$(has "$o" '"name":"media"')$(not "$o" '"name":"run"')$(not "$o" '"name":"persist"')$(not "$o" '"name":"root"')$(has "$(echo "$o" | sed -n 3p)" ' 403 ')" "$o"
o=$(t "GET fs/hash?path=/home/acct2001/Documents/a.txt"); want=$(sha256sum $AH/Documents/a.txt | cut -c1-64)
ok "13. hash made in rudolfd itself (no program started), as her user" "$(has "$o" "\"sha256\":\"$want\"")" "$o"

# ---- another account's folder
o=$(t "GET fs/list?path=$BH/Documents" "GET fs/read?path=$BH/Documents/b.txt")
ok "14. Bob's folder without a permission: refused, the administrator prompt asked for (why admin)" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403.*"why":"admin"')" = 2 ] && echo 1)$(not "$o" 'Bob wrote this')" "$o"
body Ann wrong; o=$(t "POST fs/admit?acct=$B <$T/b"); ok "15. a wrong password: refused, no permission" "$(has "$o" ' 403 ')$(not "$o" '"t":')" "$o"
body Bob "$BPW"; o=$(t "POST fs/admit?acct=$B <$T/b"); ok "...a standard account's own password: refused" "$(has "$o" ' 403 ')$(not "$o" '"t":')" "$o"
body Ann "$APW"; o=$(t "POST fs/admit?acct=$A <$T/b"); ok "...her own folder: none needed (400)" "$(has "$o" ' 400 ')" "$o"
o=$(t "GET fs/admit?acct=$B"); ok "...asked with GET: 405" "$(has "$o" ' 405 ')" "$o"
o=$(t "POST fs/admit?acct=$B <$T/b"); G=$(echo "$o" | sed -n 's/.*"t":"\([0-9a-f]*\)".*/\1/p')
ok "16. her password: a permission for this window (32 hex digits), said in the security log, no password written" "$(has "$o" ' 200 ')$([ ${#G} = 32 ] && echo 1)$(grep -q "administrator Ann opened the account $B's folder in File Explorer, read only" $H && echo 1)$(! grep -rq "$APW" /persist/var/log /run/rudolf 2>/dev/null && echo 1)" "$o"
o=$(t "GET fs/list?path=$BH/Documents&grant=$G" "GET fs/read?path=$BH/Documents/b.txt&grant=$G")
ok "17. with it: Bob's folder listed and his file (0600, his) read, as HIS user (2002), read only" "$(has "$o" '"name":"b.txt"')$(has "$o" 'Bob wrote this')$(has "$o" '#cred uid=2002 euid=2002')$(has "$o" '"zone":"other","readonly":true')" "$o"
o=$(t "POST fs/write?path=$BH/Documents/x.txt&grant=$G <$T/new" "POST fs/delete?path=$BH/Documents/b.txt&grant=$G" "POST fs/mkdir?path=$BH/x&grant=$G" "POST fs/move?from=$BH/Documents/b.txt&to=/home/acct2001/b.txt&grant=$G")
ok "...never written, deleted or moved" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 4 ] && echo 1)$([ -e $BH/Documents/b.txt ] && [ ! -e $BH/Documents/x.txt ] && echo 1)" "$o"
o=$(t "POST fs/copy?from=$BH/Documents/b.txt&to=/home/acct2001/b-copy.txt&grant=$G"); ok "...copied out into her own home (read as his, written as hers)" "$(has "$o" ' 200 ')$([ "$(stat -c %u $AH/b-copy.txt)" = 2001 ] && echo 1)" "$o"
o=$(t "GET fs/read?path=$BH/.rudolf/k&grant=$G" "GET fs/list?path=$BH&grant=$G&hidden=1" "GET fs/read?path=$BH/Documents/b.txt&grant=00112233445566778899aabbccddeeff")
ok "...never his .rudolf; a made-up permission refused" "$(has "$(echo "$o" | sed -n 1p)" ' 403 ')$(not "$(echo "$o" | sed -n 3p)" '.rudolf')$(has "$(echo "$o" | sed -n 5p)" ' 403 ')$(not "$o" 'bob keyring')" "$o"
o=$(t "POST fs/admit-end?grant=$G" "GET fs/read?path=$BH/Documents/b.txt&grant=$G"); ok "18. the window closed (admit-end): the permission gone" "$(has "$(echo "$o" | sed -n 1p)" ' 200 ')$(has "$(echo "$o" | sed -n 3p)" ' 403 ')" "$o"
o=$(t "POST fs/admit?acct=$B <$T/b"); G=$(echo "$o" | sed -n 's/.*"t":"\([0-9a-f]*\)".*/\1/p')
rm /run/rudolf/home-session; o2=$(t "H POST home/lock?acct=$B"); signin $A acct2001
o=$(t "GET fs/read?path=$BH/Documents/b.txt&grant=$G" "POST fs/admit?acct=$B <$T/b")
ok "19. Bob's folder locked (his key out): read refused even with a permission, and no new one (423, why locked)" "$(has "$o2" ' 200 ')$([ "$(echo "$o" | grep -c '^HTTP/1.1 423.*"why":"locked"')" = 2 ] && echo 1)$(not "$o" 'Bob wrote this')" "$o2 / $o"
o=$(t "GET fs/places"); ok "...shown locked in places" "$(has "$o" '"locked":true')" "$o"
rm /run/rudolf/home-session; o=$(t "H POST home/unlock?acct=$B <$T/kb"); signin $A acct2001
o=$(t "POST fs/admit?acct=$B <$T/b"); G=$(echo "$o" | sed -n 's/.*"t":"\([0-9a-f]*\)".*/\1/p'); signin $A acct2001
o=$(t "GET fs/read?path=$BH/Documents/b.txt&grant=$G"); ok "20. a permission ends with the session: a new sign-in of the same account refuses the old window's" "$(has "$o" ' 403 ')" "$o"

# ---- Bob (a standard account) signed in
umount /home/rudolf/Documents; mount --bind $BH /home/acct2002; mount --bind $BH/Documents /home/rudolf/Documents; signin $B acct2002
o=$(t "GET fs/places" "GET fs/list?path=/home/acct2002/Documents" "GET fs/list?path=/home/rudolf/Documents")
ok "21. Bob: his home, as his user; no other account offered; the desktop's Documents is his" "$(has "$o" '"home":"/home/acct2002"')$(has "$o" '"admin":false')$(has "$o" '"others":[]')$(has "$o" '#cred uid=2002')$([ "$(echo "$o" | grep -c '"name":"b.txt"')" = 2 ] && echo 1)" "$o"
o=$(t "GET fs/list?path=$AH/Documents" "GET fs/list?path=/home/acct2001/Documents"); body Ann "$APW"; o2=$(t "POST fs/admit?acct=$A <$T/b")
ok "...Ann's folder refused, no prompt offered; an administrator's password typed in his session gives none" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 2 ] && echo 1)$(not "$o" '"why":"admin"')$(has "$o2" ' 403 ')$(not "$o2" '"t":')" "$o / $o2"

# ---- Guest, then nobody
rm -f /run/rudolf/home-session /run/rudolf/acct-session.env; umount /home/rudolf/Documents; touch /run/rudolf/guest-session
o=$(t "GET fs/places" "GET fs/list?path=/home/rudolf/Games" "GET fs/list?path=/home/acct2002" "GET fs/list?path=$BH" "GET fs/read?path=/run/rudolf/guest-session"); body Ann "$APW"; o2=$(t "POST fs/admit?acct=$B <$T/b")
ok "22. Guest: the desktop's user (1000), no home of an account, the shared Games; no account's folder; no prompt" "$(has "$o" '"guest":true')$(has "$o" '"uid":1000')$(has "$o" '"home":""')$(has "$o" '"g0.txt"')$(has "$o" '#cred uid=1000')$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 3 ] && echo 1)$(has "$o2" ' 403 ')" "$o / $o2"
rm -f /run/rudolf/guest-session
o=$(t "GET fs/list?path=/home/rudolf/Documents" "POST fs/write?path=/home/rudolf/Documents/n0.txt <$T/new" "GET fs/read?path=$AH/Documents/a.txt")
ok "23. nobody signed in: the desktop's own folders as its user; no account's folder" "$(has "$(echo "$o" | sed -n 3p)" ' 200 ')$([ "$(stat -c %u /home/rudolf/Documents/n0.txt)" = 1000 ] && echo 1)$(has "$(echo "$o" | sed -n 5p)" ' 403 ')" "$o"

# ---- the real rudolfd, its confinement on: the same requests answered by the narrow process
if [ -z "$FX164_NO_DAEMON" ]; then
	cp -a /etc $T/realetc && cat $T/etc/passwd >> $T/realetc/passwd && grep -v '^root:\|^audio:' $T/etc/group >> $T/realetc/group && mount --bind $T/realetc /etc
	cp $T/ls.json /home/rudolf/.rudolf-ls.json
	mount --bind $AH/Documents /home/rudolf/Documents; signin $A acct2001
	mkdir -p $T/cg; : > $T/cg/cgroup.procs
	env RUDOLFD_CONFINE=on RUDOLFD_DESKTOP_CG=$T/cg RUDOLFD_DESKTOP_UID=65534 $T/rudolfd > $T/rd.log 2>&1 & RDP=$!
	i=0; while [ $i -lt 120 ] && ! curl -s -o /dev/null http://127.0.0.1:8080/favicon.png; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
	TOK=$(curl -s http://127.0.0.1:8080/ | sed -n 's/.*token"*:"\([0-9a-f]*\)".*/\1/p' | head -1)
	api() { curl -s -w ' %{http_code}' -H "X-Rudolf-Token: $TOK" "$@"; }
	signin $A acct2001
	o=$(api "http://127.0.0.1:8080/api/fs/list?path=/home/acct2001/Documents"; echo; api "http://127.0.0.1:8080/api/fs/read?path=/home/acct2001/Documents/a.txt"; echo
		api -X POST --data-binary @$T/new "http://127.0.0.1:8080/api/fs/write?path=/home/acct2001/Documents/real.txt"; echo
		api "http://127.0.0.1:8080/api/fs/hash?path=/home/acct2001/Documents/a.txt"; echo
		api "http://127.0.0.1:8080/api/fs/read?path=/home/acct2001/Documents/l-key"; echo
		api "http://127.0.0.1:8080/api/fs/read?path=/home/acct2001/.local/share/keyrings/login.keyring"; echo
		api -X POST "http://127.0.0.1:8080/api/fs/copy?from=/home/acct2001/Documents/a.txt&to=/home/rudolf/Games/real-a.txt")
	ok "24. the real rudolfd, confinement on: list, read, write, hash and a copy between two users answered by the narrow process; the keyring refused" "$(has "$o" '"a.txt"')$(has "$o" 'Ann wrote this')$(has "$o" '"saved"')$(has "$o" "\"sha256\":\"$want\"")$([ "$(echo "$o" | grep -c ' 403$')" = 2 ] && echo 1)$(has "$o" '"copied"')$([ "$(stat -c %u $AH/Documents/real.txt 2>/dev/null)$(stat -c %u /home/rudolf/Games/real-a.txt 2>/dev/null)" = 20011000 ] && echo 1)" "$o $(tail -5 $T/rd.log)"
	ok "...and nothing it did refused by its own filter (confine.log)" "$(! grep -q 'refused system call' /persist/var/log/confine.log /run/rudolf/confine.log 2>/dev/null && echo 1)" "$(cat /persist/var/log/confine.log /run/rudolf/confine.log 2>/dev/null | tail -5)"
	kill $RDP 2>/dev/null; wait $RDP 2>/dev/null; RDP=
fi

# ---- devplug: FAT, exFAT and NTFS writable by the desktop's group
o=$(cat $T/mount_part)
ok "25. devplug mounts FAT, exFAT and NTFS with the desktop's group able to write (else as before)" "$(has "$o" 'vfat|msdos|exfat|ntfs|ntfs3) o=",uid=0,gid=1000,dmask=0002,fmask=0113"')$(has "$o" 'noexec$o /dev/$p')" "$o"
if command -v mkfs.vfat >/dev/null; then
	truncate -s 8M $T/fat; mkfs.vfat $T/fat >/dev/null; mkdir $T/fm; mount -o loop,rw,nosuid,nodev,noexec,uid=0,gid=1000,dmask=0002,fmask=0113 $T/fat $T/fm
	o=$(setpriv --reuid=2001 --regid=2001 --groups=1000 sh -c "echo x > $T/fm/f.txt && mkdir $T/fm/d && touch -d @1700000000 $T/fm/f.txt && echo done" 2>&1); umount $T/fm
	ok "...a FAT stick so mounted: an account's user (in the desktop's group) writes, makes folders and sets times" "$(has "$o" done)" "$o"
fi
echo "$((N - F))/$N passed"; [ $F = 0 ]
