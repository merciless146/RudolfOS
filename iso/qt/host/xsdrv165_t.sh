#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): the steps by which File Explorer replaces a file on a drive (desktop/xsdrv165.js rdSwap), asked of the
# real rudolfd (compiled from rudolfd.c: fixtures/fsuserapi.c), as the signed-in account's own user, on an ext4 stick, a FAT stick and an NTFS
# partition, and where there is no Trash. The page's tests take them against a stand-in (fixtures/xsdrv_rd.py); what it answers is checked here.
# Needs root (a private mount namespace, loop devices); what this kernel cannot mount is skipped, and said.   sh xsdrv165_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$XS_INNER" ] && exec env XS_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/xsdrv165.XXXXXX); chmod 0711 $T; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $3"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
ln1() { echo "$1" | sed -n "$2p"; }
gcc -O1 -w -o $T/t $HERE/fixtures/fsuserapi.c -lz 2>$T/cc && gcc -shared -fPIC -w -o $T/race.so $HERE/fixtures/race_shim.c -ldl 2>>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
chmod 755 $T/race.so; mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf/shares; mount -t tmpfs none /home; mount -t tmpfs none /media
cp /etc/passwd $T/passwd; cp /etc/group $T/group; grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
echo "acct1001:x:1001:1001::/home/acct1001:/bin/sh" >> $T/passwd; echo "acct1001:x:1001:" >> $T/group; sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
R=$T/accounts; mkdir -p $R/uAdm1/Documents; echo 'uAdm1 1001' > $T/map; chown -R 1001:1001 $R/uAdm1; chmod 711 $R; mkdir -p /home/acct1001; mount --bind $R/uAdm1 /home/acct1001
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb; echo uAdm1 > /run/rudolf/home-session
t() { $T/t "$@"; }
swap() { # TOP NAME TRASH(1|0)
	M=$1; mkdir -p $M/Box $M/Src; echo 'old a' > $M/Box/a.txt; echo 'new a' > $M/Src/a.txt; chown -R 1001:1001 $M/Box $M/Src 2>/dev/null
	NW="a%20(new%20k3x9z).txt"; OL="a%20(old%20k3x9z).txt"
	o=$(t "POST fs/copy?from=$M/Src/a.txt&to=$M/Box/$NW" "GET fs/hash?path=$M/Src/a.txt" "GET fs/hash?path=$M/Box/$NW" "GET fs/list?path=$M/Box")
	ok "$2: the new file beside the old one under a name of its own, its SHA-256 the source's; both are listed" "$([ "$(ln1 "$o" 2)" = "$(ln1 "$o" 3)" ] && hs "$(ln1 "$o" 2)" '"sha256":"' && hs "$(ln1 "$o" 4)" '"name":"a (new k3x9z).txt"' && hs "$(ln1 "$o" 4)" '"name":"a.txt"' && [ "$(cat $M/Box/a.txt)" = 'old a' ] && echo 1)" "$o"
	o=$(t "POST fs/move?from=$M/Box/$NW&to=$M/Box/a.txt" "POST fs/copy?from=$M/Src/a.txt&to=$M/Box/a.txt"); ok "$2: while the old one is there, neither a rename nor a copy takes its name (409)" "$([ "$(echo "$o" | grep -c ' 409 ')" = 2 ] && [ "$(cat $M/Box/a.txt)" = 'old a' ] && echo 1)" "$o"
	if [ $3 = 1 ]; then
		o=$(t "GET fs/trash?path=$M/Box/a.txt" "POST fs/trash?path=$M/Box/a.txt" "GET fs/trash?path=$M/Box/a.txt" "POST fs/move?from=$M/Box/$NW&to=$M/Box/a.txt" "GET fs/trash?path=$M/Src/a.txt" "GET fs/trash-list")
		n=$(ln1 "$o" 2 | sed 's/.*"name":"\([^"]*\)".*/\1/'); ok "$2: the old one into the Trash (gone: GET fs/trash says 404), the new one to its name; the list says where the old one was" "$(hs "$(ln1 "$o" 1)" '"trash":true' && hs "$(ln1 "$o" 3)" ' 404 ' && hs "$(ln1 "$o" 5)" ' 200 ' && [ "$(cat $M/Box/a.txt)" = 'new a' ] && hs "$(ln1 "$o" 6)" "\"path\":\"$M/Box/a.txt\"" && [ "$(ls $M/Box | wc -l)" = 1 ] && echo 1)" "$o"
		o=$(t "POST fs/trash-restore?trash=$M&name=$n"); [ "$(cat $M/Box/a.txt)" = 'new a' ] && r1=1; o2=$(t "POST fs/trash?path=$M/Box/a.txt" "POST fs/trash-restore?trash=$M&name=$n")
		ok "$2: Undo: the old one never comes back over the new one (409); with the new one in the Trash it does" "$(hs "$o" ' 409 ' && [ "$r1" = 1 ] && [ "$(cat $M/Box/a.txt)" = 'old a' ] && echo 1)" "$o $o2"
	else
		o=$(t "GET fs/trash?path=$M/Box/a.txt" "POST fs/trash?path=$M/Box/a.txt"); ok "$2: no Trash: said before, and nothing moved" "$(hs "$(ln1 "$o" 1)" '"trash":false,"final":true' && hs "$(ln1 "$o" 2)" ' 409 ' && [ "$(cat $M/Box/a.txt)" = 'old a' ] && echo 1)" "$o"
		o=$(t "POST fs/move?from=$M/Box/a.txt&to=$M/Box/$OL" "POST fs/move?from=$M/Box/$NW&to=$M/Box/a.txt" "POST fs/delete?path=$M/Box/$OL"); ok "$2: the old one under another name, the new one to its name, then the old one deleted" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && [ "$(cat $M/Box/a.txt)" = 'new a' ] && [ "$(ls $M/Box | wc -l)" = 1 ] && echo 1)" "$o"
	fi
	mkdir -p $M/Empty $M/Full; echo h > $M/Full/.hidden; chown -R 1001:1001 $M/Empty $M/Full 2>/dev/null; o=$(t "POST fs/delete?path=$M/Empty" "POST fs/delete?path=$M/Full"); ok "$2: a folder emptied by a move goes; one with a hidden file left in it stays" "$([ ! -d $M/Empty ] && [ -f $M/Full/.hidden ] && echo 1)" "$o"
	rm -f $M/Box/b.txt $M/Box/c.txt; echo n > $M/Src/n.txt; chown 1001:1001 $M/Src/n.txt 2>/dev/null
	o=$(RACE_AT=$M/Box/b.txt LD_PRELOAD=$T/race.so $T/t "POST fs/move?from=$M/Src/n.txt&to=$M/Box/b.txt"); o2=$(RACE_AT=$M/Box/c.txt LD_PRELOAD=$T/race.so $T/t "POST fs/copy?from=$M/Src/n.txt&to=$M/Box/c.txt")
	ok "$2: a file that another program puts there between the look and the rename is not gone over (409), by a move or a copy" "$(hs "$o" ' 409 ' && hs "$o2" ' 409 ' && [ "$(cat $M/Box/b.txt)" = "another program's" ] && [ "$(cat $M/Box/c.txt)" = "another program's" ] && [ -f $M/Src/n.txt ] && ! ls $M/Box | grep -q rudolf-tmp && echo 1)" "$o $o2 $(cat $M/Box/b.txt $M/Box/c.txt)"
}
loopfs() { truncate -s ${3:-16M} $T/$1.img; mkdir -p /media/$1; $2 $T/$1.img >/dev/null 2>&1; }
if loopfs sdb1 "mkfs.ext4 -q -F -N 30000" 64M && mount -o loop $T/sdb1.img /media/sdb1 2>/dev/null; then K="an ext4 stick"; else K="a stick (a plain folder here: no loop device)"; fi; chown 1001:1001 /media/sdb1; swap /media/sdb1 "$K" 1
if loopfs sdc1 "mkfs.vfat -F 16" && mount -t vfat -o loop,uid=1001,gid=1001,umask=0022 $T/sdc1.img /media/sdc1 2>/dev/null; then swap /media/sdc1 "a FAT stick" 1
	echo one > /media/sdc1/Box/README.TXT; o=$(t "POST fs/copy?from=/media/sdc1/Src/a.txt&to=/media/sdc1/Box/Readme.txt"); ok "a FAT stick: README.TXT and Readme.txt are one name to it (409)" "$(hs "$o" ' 409 ' && [ "$(cat /media/sdc1/Box/README.TXT)" = one ] && echo 1)" "$o"
else rmdir /media/sdc1 2>/dev/null; echo "SKIP a FAT stick (this kernel has no vfat, or no mkfs.vfat)"; fi
if command -v ntfs-3g >/dev/null && loopfs sda3 "mkntfs -F -q" 32M && ntfs-3g -o uid=1001,gid=1001,umask=0077,allow_other $T/sda3.img /media/sda3 2>/dev/null; then swap /media/sda3 "an NTFS partition" 1; else rmdir /media/sda3 2>/dev/null; echo "SKIP an NTFS partition (no ntfs-3g, or no FUSE here)"; fi
SH=/run/rudolf/shares/1001/0123456789abcdef; mkdir -p $SH; chmod 711 /run/rudolf /run/rudolf/shares; mount -t tmpfs none $SH; chown -R 1001:1001 /run/rudolf/shares/1001
swap $SH "a network share's folder" 0
M=/media/sdb1; mkdir -p $M/Wide $M/Deep; for i in $(seq 1 150); do mkdir $M/Wide/d$i; echo x > $M/Wide/d$i/f; done; for i in $(seq 1 15); do mkdir $M/Deep/$i; (cd $M/Deep/$i && seq 1 1400 | xargs touch); done 2>/dev/null; chown -R 1001:1001 $M/Wide $M/Deep
$T/t "POST fs/tree?path=$M/Wide" > $T/wide; ok "fs/tree of a folder with 150 folders in it: what is in every one of them (it left out all but 64, so a copy did too)" "$([ "$(grep -o '/f"' $T/wide | wc -l)" = 150 ] && grep -q '"more":false}' $T/wide && echo 1)" "$(grep -o '/f"' $T/wide | wc -l) $(tail -c 80 $T/wide)"
$T/t "POST fs/tree?path=$M/Deep" > $T/deep; ok "...and one of more than 20,000 entries says that there is more" "$(grep -q '"more":true}' $T/deep && echo 1)" "$(tail -c 80 $T/deep) $(ls $M/Deep/15 | wc -l)"
umount /media/sda3 /media/sdc1 /media/sdb1 $SH 2>/dev/null; rm -rf $T 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
