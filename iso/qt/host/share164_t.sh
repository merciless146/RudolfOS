#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 11): the HP desktop's report of 2026-12-19: a FOLDER dragged from a network share into Rudolf OS
# did nothing (its files did). What File Explorer asks of rudolfd for a folder that it does not ask for a file -- fs/tree, then fs/read of
# each file below it, and for a move fs/delete of each file and folder -- answered by rudolfd's own fs/ code (fixtures/fsuserapi.c, as the
# signed-in account's Linux user) on a share mounted as Rudolf OS mounts one: the drives helper's share-mount (rudolf-drives.c, -DRR_TEST)
# through the kernel's SMB client, from Samba in a network namespace, a share called "John's Stuff" (an apostrophe and a space, as his),
# its folders' names with them too. Without Samba or the kernel's SMB client here, the same checks on a mount of its own (said, not
# skipped), so the fs/ side still runs; GitHub's runner (shares-check.yml's host job) has both.
# Needs root (private mount and process namespaces).   sh share164_t.sh      GPL-2.0-or-later.
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
nap() { timeout $1 tail -f /dev/null; }
if [ -z "$SH164_INNER" ]; then
	# ---- outside: the server (Samba in a namespace of its own on a bridge), when there is one
	T=$(mktemp -d /tmp/sh164.XXXXXX); chmod 755 $T; U=john164t; PIDS=""; SMB=0
	cleanup() { for p in $PIDS; do kill $p 2>/dev/null; done; ip netns del nas164 2>/dev/null; ip link del br164 2>/dev/null; userdel $U 2>/dev/null; rm -rf $T; }
	trap cleanup EXIT
	mkdir -p "$T/srv/Documents/Bob's Photos 2024/sub dir"; echo alpha > "$T/srv/Documents/Bob's Photos 2024/a.txt"; echo "beta, it's here" > "$T/srv/Documents/Bob's Photos 2024/sub dir/it's b.txt"
	echo loose > "$T/srv/Documents/loose.txt"; head -c 300000 /dev/urandom > "$T/srv/Documents/Bob's Photos 2024/photo 1.jpg"
	PW=$(openssl rand -hex 8 2>/dev/null || echo pw164pw164)
	if command -v smbd >/dev/null && command -v ip >/dev/null && (grep -qw cifs /proc/filesystems || modprobe cifs 2>/dev/null) && grep -qw cifs /proc/filesystems; then
		useradd -M -s /bin/false $U 2>/dev/null; chown -R $U "$T/srv"
		ip link add br164 type bridge && ip addr add 192.168.164.1/24 dev br164 && ip link set br164 up
		ip netns add nas164; ip link add vnas164 type veth peer name enas164; ip link set vnas164 master br164 up; ip link set enas164 netns nas164
		ip -n nas164 addr add 192.168.164.2/24 dev enas164; ip -n nas164 link set enas164 up; ip -n nas164 link set lo up
		mkdir -p $T/s/priv $T/s/lock $T/s/state $T/s/cache $T/s/pid $T/s/ncalrpc $T/s/log /run/samba
		cat > $T/s/smb.conf <<EOF
[global]
 workgroup = HOME164
 netbios name = DADDIO-MINT
 server role = standalone server
 interfaces = 192.168.164.2
 bind interfaces only = yes
 lock directory = $T/s/lock
 state directory = $T/s/state
 cache directory = $T/s/cache
 private dir = $T/s/priv
 pid directory = $T/s/pid
 ncalrpc dir = $T/s/ncalrpc
 log file = $T/s/log/%m.log
 disable netbios = yes
 server min protocol = SMB2_10
 server max protocol = SMB3
[John's Stuff]
 path = $T/srv
 valid users = $U
 read only = no
EOF
		printf '%s\n%s\n' "$PW" "$PW" | smbpasswd -c $T/s/smb.conf -s -a $U >/dev/null 2>&1
		setsid ip netns exec nas164 smbd -s $T/s/smb.conf -F --no-process-group > $T/smbd.log 2>&1 & PIDS="$PIDS $!"
		for i in $(seq 1 30); do timeout 1 bash -c '</dev/tcp/192.168.164.2/445' 2>/dev/null && SMB=1 && break; nap 1; done
	fi
	[ $SMB = 1 ] || echo "NOTE: no Samba or no kernel SMB client here: the fs/ checks run on a mount of its own instead of a share"
	SH164_INNER=1 SH164_T=$T SH164_SMB=$SMB SH164_PW=$PW SH164_U=$U unshare -mpf --mount-proc sh "$0"; r=$?
	exit $r
fi
# ---- inside: a private /run, /home and /media; the share mounted as Rudolf OS mounts it; rudolfd's fs/ asked as the page asks
T=$SH164_T; W=/mnt
mount --make-rprivate /; mount -t tmpfs -o mode=0711 none $W
gcc -O1 -w -o $W/t $HERE/fixtures/fsuserapi.c -lz 2>$W/cc || { cat $W/cc; echo "FAIL build rudolfd's fs/ (fsuserapi.c)"; exit 1; }
# (built before /run, /home and /media are covered below: on GitHub's runner the sources are under /home/runner and vanish with it)
if [ "$SH164_SMB" = 1 ]; then gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$W/rr.conf\"" -o $W/drives $SYS/rudolf-drives.c 2>$W/cc || { cat $W/cc; echo "FAIL build the drives helper"; exit 1; }; fi
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home; mount -t tmpfs none /media
cp /etc/passwd $W/passwd; cp /etc/group $W/group
grep -q '^rudolf:' $W/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $W/passwd
echo "acct2001:x:2001:2001::/home/acct2001:/bin/sh" >> $W/passwd; echo "acct2001:x:2001:" >> $W/group
sed -i '/^rudolf:/d' $W/group; echo 'rudolf:x:1000:acct2001' >> $W/group
mount --bind $W/passwd /etc/passwd; mount --bind $W/group /etc/group
R=$W/accounts; mkdir -p $R/uAdm1/Documents; chown -R 2001:2001 $R/uAdm1; chmod 700 $R/uAdm1; mkdir -p /home/acct2001; mount --bind $R/uAdm1 /home/acct2001
mkdir -p /home/rudolf/Documents /home/rudolf/Pictures /home/rudolf/Downloads /home/rudolf/Games; chown -R 1000:1000 /home/rudolf
printf 'uAdm1 2001\n' > $W/map; export FSU_ROOT=$R FSU_MAP=$W/map FSU_DEBIAN=$W/deb
echo uAdm1 > /run/rudolf/home-session
ID=0123456789abcdef; SP=/run/rudolf/shares/2001/$ID
if [ "$SH164_SMB" = 1 ]; then
	printf 'RR_TEST_RUN=/run/rudolf\nRR_TEST_AUMAP=%s/map\nRR_TEST_HEALTH=%s/health.log\nRR_TEST_DIR=%s/root\nRR_TEST_SHARES=/run/rudolf/shares\n' $W $W $W > $W/rr.conf; mkdir -p $W/root
	o=$(printf '%s\n%s\n\n' "$SH164_U" "$SH164_PW" | $W/drives share-mount 2001 $ID 192.168.164.2 DADDIO-MINT.local "John's Stuff" 3 0 2>&1)
	ok "1. \\\\DADDIO-MINT.local\\John's Stuff opened as Rudolf OS opens a share (the drives helper's share-mount, SMB 3, the kernel's SMB client), for the account's user" "$(echo "$o" | grep -q '^mounted' && awk -v p=$SP '$2==p' /proc/mounts | grep -q ' cifs ' && [ "$(stat -c %u $SP)" = 2001 ] && echo 1)" "$o $(awk -v p=$SP '$2==p' /proc/mounts)"
else
	mkdir -p /run/rudolf/shares/2001/$ID; chown 2001:2001 /run/rudolf/shares/2001; chmod 700 /run/rudolf/shares/2001; chmod 711 /run/rudolf/shares
	mount -t tmpfs -o uid=2001,gid=2001,mode=0700 none $SP && cp -a $T/srv/. $SP/ && chown -R 2001:2001 $SP
	ok "1. (no Samba here) the share's folder: a mount of its own, the account's" "$([ "$(stat -c %u $SP)" = 2001 ] && echo 1)" "$(ls -la $SP)"
fi
enc() { python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe="~()*!.'"'"'"))' "$1"; }   # (as encodeURIComponent: an apostrophe left as it is)
t() { $W/t "$@"; }
B="$SP/Documents/Bob's Photos 2024"
o=$(t "GET fs/list?path=$(enc $SP/Documents)")
ok "2. fs/list of the share's Documents: the folder Bob's Photos 2024 is a folder (and so draggable), the file a file" "$(echo "$o" | grep -q '^HTTP/1.1 200' && echo "$o" | grep -qF "{\"name\":\"Bob's Photos 2024\",\"dir\":true" && echo "$o" | grep -qF '{"name":"loose.txt","dir":false,"size":6' && ! echo "$o" | grep -q '"bad"' && echo 1)" "$o"
o=$(t "POST fs/tree?path=$(enc "$B")")
ok "3. POST fs/tree of the folder (what a folder's transfer asks first): every file and folder below it, with sizes" "$(echo "$o" | grep -q '^HTTP/1.1 200' && echo "$o" | grep -qF '{"p":"a.txt","dir":false,"size":6' && echo "$o" | grep -qF '{"p":"sub dir","dir":true' && echo "$o" | grep -qF "{\"p\":\"sub dir/it's b.txt\",\"dir\":false,\"size\":16" && echo "$o" | grep -qF '{"p":"photo 1.jpg","dir":false,"size":300000' && echo 1)" "$o"
o=$(t "GET fs/read?path=$(enc "$B/sub dir/it's b.txt")"); h=$(t "GET fs/hash?path=$(enc "$B/photo 1.jpg")"); want=$(sha256sum "$B/photo 1.jpg" | cut -c1-64)
ok "4. fs/read of a file two folders down (an apostrophe in its name) and fs/hash of another: what is on the server" "$(echo "$o" | grep -q "^HTTP/1.1 200 OK|beta, it's here" && echo "$h" | grep -q "$want" && echo 1)" "$o $h $want"
o=$(t "POST fs/mkdir?path=$(enc "$SP/Documents/Ann's copy")" "POST fs/copy?from=$(enc "$B/a.txt")&to=$(enc "$SP/Documents/Ann's copy/a.txt")" "POST fs/move?from=$(enc "$SP/Documents/Ann's copy")&to=$(enc "$SP/Documents/Ann's copy 2")")
ok "5. a folder made on the share, a file copied into it, the folder renamed (a move on the same share)" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 200')" = 3 ] && [ -f "$SP/Documents/Ann's copy 2/a.txt" ] && echo 1)" "$o"
# a move's last step: the originals deleted, files first, then the folders deepest first (xfer61.js xfRDeleteTree)
o=$(t "POST fs/delete?path=$(enc "$B/a.txt")" "POST fs/delete?path=$(enc "$B/photo 1.jpg")" "POST fs/delete?path=$(enc "$B/sub dir/it's b.txt")" "POST fs/delete?path=$(enc "$B/sub dir")" "POST fs/delete?path=$(enc "$B")")
ok "6. a moved folder's originals deleted as File Explorer deletes them: each file, then each folder" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 200')" = 5 ] && [ ! -e "$B" ] && echo 1)" "$o"
if [ "$SH164_SMB" = 1 ]; then
	ok "7. ...and on the server: the folder gone, the copy there, its owner the share's user" "$([ ! -e "$T/srv/Documents/Bob's Photos 2024" ] && [ "$(stat -c %U "$T/srv/Documents/Ann's copy 2/a.txt")" = "$SH164_U" ] && echo 1)" "$(ls -la "$T/srv/Documents" 2>&1)"
	o=$($W/drives share-umount 2001 $ID 2>&1); ok "8. closed (share-umount)" "$(echo "$o" | grep -q '1 closed' && ! awk -v p=$SP '$2==p' /proc/mounts | grep -q . && echo 1)" "$o"
fi
echo "$((N - F))/$N passed"; [ $F = 0 ]
