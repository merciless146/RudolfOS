#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives", item 2's rest): an internal partition (Windows' on a dual-boot
# computer, another disk inside it) opens only after the administrator prompt, for the account signed in and that sign-in only;
# FAT, exFAT and NTFS drives are mounted for the account signed in (its own user and group) and again for the next; Windows not
# shut down fully opens read only and says why; USB drives and SD cards stay open to every account; the live system as before.
# The whole chain: rudolfd's own code (fixtures/fxdriveapi.c: mount, fs/..., the disks' fields), the real drives helper (built
# with -DRR_TEST), devplug itself, over a stand-in /sys, blkid, mount and umount (no real drive is mounted: what devplug asks of
# mount is recorded, a drive's folder holds made-up files). Accounts as the page makes them (fixtures/deskls.js: Ann an
# administrator, Bob a standard account). Needs root (a private mount namespace) and node.   sh fxdrive164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v node >/dev/null || { echo "SKIP: needs node"; exit 0; }
[ -z "$FXD_INNER" ] && exec env FXD_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys
T=$(mktemp -d /tmp/fxdrive.XXXXXX); chmod 0711 $T
# (everything from the tree copied or built first: /home is covered below, and this tree may be under it)
cp $SYSD/root/usr/lib/rudolf/devplug $T/devplug; DP=$T/devplug
SRC35=$([ "$(grep -c 'fsu_drive_owner_sync()' $SYSD/rudolfd-home.inc)" = 3 ] && [ "$(grep -c 'fsu_drive_owner_sync()' $SYSD/rudolfd-desktop.inc)" = 2 ] && grep -q 'fsu_drive_owner_sync();   /\* (1.6.4 Part 20: the drives mounted for whoever' $SYSD/rudolfd.c && echo 1 || echo 0)
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
hasnt() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /media; mkdir -p /persist; mount -t tmpfs none /persist
touch /run/rudolf/persistent
# the accounts' users (as au_install writes them)
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); APW=$(k Ann pw); BPW=$(k Bob pw)
printf '%s 1001\n%s 1002\n-uGone0000 1003\n' "$A" "$B" > $T/map

# ---- a stand-in /sys: sda inside (EFI, Windows' NTFS, a second NTFS, a Linux ext4), sdb a USB stick, mmcblk0 an SD card,
# nvme0n1 the disk Rudolf OS runs from
S=$T/sys; mkdir -p $S/class/block $S/block
disk() { d=$1 bus=$2; shift 2; mkdir -p $S/devices/$bus/$d $S/block/$d; echo 0 > $S/block/$d/removable; ln -s ../../devices/$bus/$d $S/block/$d/device
	[ "$bus" = mmc ] && echo SD > $S/devices/$bus/$d/type; ln -s ../../block/$d $S/class/block/$d
	for p in "$@"; do mkdir -p $S/block/$d/$p; : > $S/block/$d/$p/partition; echo 2097152 > $S/block/$d/$p/size; ln -s ../../block/$d/$p $S/class/block/$p; done; }
disk sda pci0000:00/ata1 sda1 sda3 sda4 sda5; disk sdb pci0000:00/usb1/1-1 sdb1; disk mmcblk0 mmc mmcblk0p1; disk nvme0n1 pci0000:00/nvme nvme0n1p2
mkdir -p $T/bin $T/lib $T/root
printf 'sda1|vfat|SYSTEM\nsda3|ntfs|Windows\nsda4|ntfs|Data\nsda5|ext4|linuxhome\nsdb1|vfat|STICK\nmmcblk0p1|exfat|CARD\nnvme0n1p2|ext4|RUDOLFDATA\n' > $T/blk
cat > $T/bin/blkid <<EOF
#!/bin/sh
n=\${1#/dev/}; l=\$(grep "^\$n|" $T/blk) || exit 2
echo "\$1: LABEL=\"\$(echo "\$l" | cut -d'|' -f3)\" UUID=\"1234\" TYPE=\"\$(echo "\$l" | cut -d'|' -f2)\""
EOF
cat > $T/bin/mount <<EOF
#!/bin/sh
# (devplug's own form: mount [-t KIND] -o OPTIONS DEVICE FOLDER) recorded; a device in rwfail refuses read and write (Windows not shut down)
t=; o=; while [ \$# -gt 2 ]; do case "\$1" in -t) t=\$2; shift 2;; -o) o=\$2; shift 2;; *) shift;; esac; done
n=\${1#/dev/}; echo "mount \$n \$o" >> $T/mountlog
case "\$o" in rw,*) grep -qx "\$n" $T/rwfail 2>/dev/null && exit 32;; esac
echo "\$1 \$2 \${t:-auto} \$o 0 0" >> $T/mounts
EOF
cat > $T/bin/umount <<EOF
#!/bin/sh
lz=; [ "\$1" = -l ] && { lz=1; shift; }
[ -z "\$lz" ] && grep -qx "\$1" $T/busy 2>/dev/null && exit 1
grep -q " \$1 " $T/mounts || exit 1
grep -v " \$1 " $T/mounts > $T/mounts.n; mv $T/mounts.n $T/mounts; echo "umount\${lz:+ -l} \$1" >> $T/mountlog
EOF
chmod +x $T/bin/*
echo '/dev/nvme0n1p2 /persist ext4 rw 0 0' > $T/mounts; : > $T/mountlog; : > $T/busy; : > $T/rwfail
cat > $T/lib/devplug <<EOF
#!/bin/sh
exec env PATH=$T/bin:/usr/sbin:/usr/bin:/sbin:/bin RUDOLF_SYS=$S RUDOLF_MOUNTS=$T/mounts RUDOLF_AUMAP=$T/map RUDOLF_FG=1 sh $DP "\$@"
EOF
chmod +x $T/lib/devplug
printf 'RR_TEST_SYS=%s\nRR_TEST_LIB=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\n' $S $T/lib $T/map $T/helper.log > $T/rr.conf
gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYSD/rudolf-drives.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (helper)"; exit 1; }
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -DFSU_SYS="\"$S\"" -o $T/t $HERE/fixtures/fxdriveapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /home
R=$T/accounts; mkdir -p $R/$A $R/$B /home/acct1001 /home/acct1002 /home/rudolf; chown 1001:1001 $R/$A /home/acct1001; chown 1002:1002 $R/$B /home/acct1002
t() { $T/t $R $T/ls.json "$@"; }
export FSU_MAP=$T/map
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; timeout 1.1 tail -f /dev/null; }
mlog() { cat $T/mountlog; : > $T/mountlog; }
rec() { cat /run/rudolf/drives/$1 2>/dev/null; }
H=/persist/var/log/health.log

# ---- nobody signed in: a USB stick plugged in
sess ""
env ACTION=add SUBSYSTEM=block MDEV=sdb1 $T/lib/devplug; o=$(mlog)
ok "1. nobody signed in: a FAT stick plugged in is mounted for the desktop's user (uid and gid 1000, umask 0022)" "$(has "$o" 'mount sdb1 rw,nosuid,nodev,noexec,uid=1000,gid=1000,umask=0022')$(has "$(rec sdb1)" '"internal":false,"owner":1000')" "$o $(rec sdb1)"
env ACTION=add SUBSYSTEM=block MDEV=sda3 $T/lib/devplug; o=$(mlog)
ok "2. ...a partition inside the computer is never mounted by itself" "$([ -z "$o" ] && [ ! -e /run/rudolf/drives/sda3 ] && echo 1 || echo 0)" "$o"
o=$(t "POST mount?dev=sda3"); ok "3. ...nor asked for with nobody signed in (403), the helper not asked" "$(has "$o" ' 403 ')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
sess guest; o=$(t "POST mount?dev=sda3"); ok "4. Guest: refused (403)" "$(has "$o" ' 403 ')$(has "$o" 'Guest')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"

# ---- Bob (a standard account) signs in
sess $B; t SYNC >/dev/null; o=$(mlog)
ok "5. Bob signs in: the stick is mounted again for his own user and group (1002)" "$(has "$o" 'umount /media/sdb1')$(has "$o" 'uid=1002,gid=1002,umask=0022')$(has "$(rec sdb1)" '"owner":1002')" "$o"
o=$(t "POST mount?dev=sda3"); ok "6. Bob opens Windows' partition: 403, the administrator prompt asked for (prompt: admin), nothing mounted" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$(has "$o" '"internal":true')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
body Bob "$BPW"; o=$(t "POST mount?dev=sda3 <$T/b"); ok "7. ...with his own password (not an administrator's): refused" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
body Ann "wrong"; o=$(t "POST mount?dev=sda3 <$T/b"); ok "8. ...an administrator's name with a wrong password: refused" "$(has "$o" ' 403 ')$(has "$o" 'Wrong password')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
body Ann "$APW"; o=$(t "GET mount?dev=sda3 <$T/b"); ok "9. ...asked with GET: 405" "$(has "$o" ' 405 ')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
o=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog)
ok "10. ...Ann (an administrator) answers the prompt: mounted for Bob alone (uid and gid 1002, umask 0077)" "$(has "$o" ' 200 ')$(has "$m" 'mount sda3 rw,nosuid,nodev,noexec,uid=1002,gid=1002,umask=0077')" "$o $m"
ok "11. ...recorded as internal, for Bob's user and this sign-in; the security log says who allowed it" "$(has "$(rec sda3)" '"internal":true,"owner":1002,"sess":"')$(grep -q "sda3 inside this computer was opened for the account $B, with the administrator Ann" $H && echo 1 || echo 0)" "$(rec sda3) $(tail -2 $H)"
o=$(t "PART sda3" "PART sdb1" "PART mmcblk0p1"); ok "12. GET disks' fields: sda3 internal, open, Bob's; the stick and the SD card not internal" "$(echo "$o" | sed -n 1p | grep -q '"internal":true,"readonly":false,"mine":true' && echo 1 || echo 0)$(echo "$o" | sed -n 2p | grep -q '"internal":false' && echo 1 || echo 0)$(echo "$o" | sed -n 3p | grep -q '"internal":false' && echo 1 || echo 0)" "$o"
mkdir -p /media/sda3/Users/Win; echo private > /media/sda3/Users/Win/letter.txt; chown -R 1002:1002 /media/sda3/Users; chmod -R go-rwx /media/sda3/Users
o=$(t "GET fs/list?path=/media/sda3/Users/Win" "GET fs/list?path=/media" "GET fs/read?path=/media/sda3/Users/Win/letter.txt")
ok "13. ...Bob's File Explorer lists and reads it (as his own user), and /media lists it" "$(echo "$o" | sed -n 1p | grep -q 'letter.txt' && echo 1 || echo 0)$(echo "$o" | sed -n 2p | grep -q '"name":"sda3"' && echo 1 || echo 0)$(echo "$o" | sed -n 3p | grep -q 'private' && echo 1 || echo 0)" "$o"
$T/root/drives mount sda5 2>$T/e; r=$?; ok "14. the drives helper's plain mount of an internal partition (no prompt): refused by devplug (status 3), nothing mounted" "$([ $r = 3 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)$(has "$(cat $T/e)" 'administrator prompt')" "$r $(cat $T/e)"
o=$(t "POST mount?dev=sdb1" "POST mount?dev=mmcblk0p1"); m=$(mlog)
ok "15. USB drives and SD cards stay open to every account, no prompt: the card mounted for Bob (exFAT, 1002, 0022)" "$([ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && echo 1 || echo 0)$(has "$m" 'mount mmcblk0p1 rw,nosuid,nodev,noexec,uid=1002,gid=1002,umask=0022')" "$o $m"
$T/root/drives umount mmcblk0p1 >/dev/null 2>&1; : > $T/mountlog

# ---- Ann signs in (another sign-in)
sess $A; chmod -R go+rX /media/sda3/Users   # (as an ext4 drive's files may be: their own permissions would let anyone read them)
o=$(t "GET fs/list?path=/media/sda3/Users/Win" "GET fs/list?path=/media" "GET fs/read?path=/media/sda3/Users/Win/letter.txt")
ok "16. Ann signed in, before the drives are handed over: Bob's open Windows partition is not hers (refused, not even listed)" "$(echo "$o" | sed -n 1p | grep -q ' 403 ' && echo 1 || echo 0)$(hasnt "$(echo "$o" | sed -n 2p)" '"name":"sda3"')$(echo "$o" | sed -n 2p | grep -q '"name":"sdb1"' && echo 1 || echo 0)$(echo "$o" | sed -n 3p | grep -q ' 403 ' && echo 1 || echo 0)$(hasnt "$o" private)" "$o"
# (1.6.4 Part 20, item 5: nor its Trash, even one under her own user's name there)
chmod 755 /media/sda3; mkdir -p /media/sda3/.Trash-1001/files /media/sda3/.Trash-1001/info; echo t > /media/sda3/.Trash-1001/files/t; printf '[Trash Info]\nPath=t\n' > /media/sda3/.Trash-1001/info/t.trashinfo; chown -R 1001:1001 /media/sda3/.Trash-1001
o=$(t "GET fs/trash-list" "POST fs/trash-empty?trash=/media/sda3" "POST fs/trash-empty"); ok "16b. ...nor its Trash: not listed, not emptied" "$(echo "$o" | sed -n 1p | grep -q sda3 && echo 0 || echo 1)$(echo "$o" | sed -n 2p | grep -q ' 404 ' && echo 1 || echo 0)$([ -f /media/sda3/.Trash-1001/files/t ] && echo 1 || echo 0)" "$o"; rm -r /media/sda3/.Trash-1001
mkdir -p /home/acct1001/Windows; mount --bind /media/sda3 /home/acct1001/Windows
o=$(t "GET fs/list?path=/home/acct1001/Windows/Users/Win" "GET fs/read?path=/home/acct1001/Windows/Users/Win/letter.txt")
ok "17. ...nor through the same folder bound into her own home (refused by device and inode)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && echo 1 || echo 0)$(hasnt "$o" 'private')" "$o"
umount /home/acct1001/Windows
o=$(t "PART sda3"); ok "18. ...GET disks says it is not hers (mine: false)" "$(has "$o" '"mine":false')" "$o"
t SYNC >/dev/null; m=$(mlog)
ok "19. Ann's sign-in hands the drives over: the internal partition unmounted (opened for another sign-in), the stick mounted for Ann" "$(has "$m" 'umount /media/sda3')$([ ! -e /run/rudolf/drives/sda3 ] && echo 1 || echo 0)$(has "$m" 'mount sdb1 rw,nosuid,nodev,noexec,uid=1001,gid=1001,umask=0022')$(grep -q '"a":"remove".*"dev":"sda3"' /run/rudolf/events && echo 1 || echo 0)" "$m"
rm -rf /media/sda3; mkdir -p /media/sda3
echo sda4 > $T/rwfail; o=$(t "POST mount?dev=sda4 <$T/b"); m=$(mlog)
ok "20. Ann opens another NTFS partition with her own administrator's password; Windows did not shut down fully: read only" "$(has "$o" ' 200 ')$(has "$m" 'mount sda4 ro,nosuid,nodev,noexec,uid=1001,gid=1001,umask=0077')$(has "$(rec sda4)" '"readonly":true')" "$o $m"
o=$(t "PART sda4"); ok "21. ...and says why (turn off Fast Startup in Windows to save here)" "$(has "$(rec sda4)" 'Fast Startup')$(has "$o" '"why":"Windows did not shut down fully')$(has "$o" '"mine":true')" "$o"
: > $T/rwfail
o=$(t "POST mount?dev=sda5 <$T/b"); m=$(mlog)
ok "22. an internal ext4 partition: mounted with its own owners (no uid option), internal, Ann's" "$(has "$o" ' 200 ')$(has "$m" 'mount sda5 rw,nosuid,nodev,noexec')$(hasnt "$m" 'uid=')$(has "$(rec sda5)" '"internal":true,"owner":1001')" "$o $m"
o=$(t "POST mount?dev=nvme0n1p2 <$T/b"); ok "23. the disk Rudolf OS runs from: refused even after the prompt" "$(hasnt "$o" ' 200 ')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"

# ---- signed out, with a file still open on the stick
echo /media/sdb1 > $T/busy; sess ""; t SYNC >/dev/null; m=$(mlog)
ok "24. Ann signs out: her internal partitions unmounted; the stick with a file open is left as it was (still hers)" "$(has "$m" 'umount /media/sda4')$(has "$m" 'umount /media/sda5')$([ ! -e /run/rudolf/drives/sda4 ] && [ ! -e /run/rudolf/drives/sda5 ] && echo 1 || echo 0)$(has "$(rec sdb1)" '"owner":1001')" "$m"
: > $T/busy; t SYNC >/dev/null; m=$(mlog); ok "25. ...closed, the next hand-over mounts it for the desktop's user again" "$(has "$m" 'uid=1000,gid=1000,umask=0022')$(has "$(rec sdb1)" '"owner":1000')" "$m"
echo /media/sda3 > $T/busy; sess $B; o=$(t "POST mount?dev=sda3 <$T/b"); sess ""; t SYNC >/dev/null; m=$(mlog)
ok "26. an internal partition with a file still open at the sign-out is unmounted lazily (nothing new reaches it)" "$(has "$m" 'umount -l /media/sda3')$([ ! -e /run/rudolf/drives/sda3 ] && echo 1 || echo 0)" "$m"
: > $T/busy

# ---- the drives helper and devplug themselves
$T/root/drives mount-internal sda3 >/dev/null 2>$T/e; r=$?
ok "27. the helper's mount-internal with nobody signed in: refused, said in the health log" "$([ $r = 2 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)$(grep -q 'no account signed in' $T/helper.log && echo 1 || echo 0)" "$r $(cat $T/e)"
sess $B; $T/root/drives mount-internal sda3 7 >/dev/null 2>&1; r1=$?; $T/root/drives mount-internal 'sda3;id' >/dev/null 2>&1; r2=$?
$T/lib/devplug mount-internal sda3 0 2>/dev/null; r3=$?; $T/lib/devplug mount-internal sda3 abc 2>/dev/null; r4=$?
ok "28. ...an owner given as an argument, a bad name, root or not a number: refused" "$([ $r1 = 2 ] && [ $r2 = 2 ] && [ $r3 = 2 ] && [ $r4 = 2 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)" "$r1 $r2 $r3 $r4"
printf '%s 1002\n%s 1001\n' "-$B" "$A" > $T/map; $T/root/drives mount-internal sda3 >/dev/null 2>&1; r=$?
ok "29. ...a removed account (its line in the account list): refused" "$([ $r = 2 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)" "$r"
printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map
$T/root/drives mount-internal sda3 >/dev/null 2>&1; $T/root/drives mount-internal sda3 >/dev/null 2>&1; r=$?; m=$(mlog)
ok "30. ...opened for Bob twice: mounted once, the second answered as done" "$([ $r = 0 ] && [ "$(echo "$m" | grep -c 'mount sda3')" = 1 ] && echo 1 || echo 0)" "$r $m"
sess $A; $T/root/drives mount-internal sda3 >/dev/null 2>$T/e; r=$?
ok "31. ...still open for Bob's sign-in when Ann asks: not handed over (refused until it is closed)" "$([ $r != 0 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)$(has "$(rec sda3)" '"owner":1002')" "$r $(cat $T/e)"
t SYNC >/dev/null; : > $T/mountlog
# (1.6.5, docs/plan-1.6.5.md Part 9, item 10: opened to copy from it only)
sess $B; body Ann "$APW"; o=$(t "POST mount?dev=sda3&ro=1"); n0=$(mlog); o2=$(t "POST mount?dev=sda3&ro=1 <$T/b"); m=$(mlog)
ok "31b. ro=1: the same administrator prompt, then mounted read only and never tried for writing; its record says so and why" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$([ -z "$n0" ] && echo 1 || echo 0)$(has "$o2" ' 200 ')$(has "$m" 'mount sda3 ro')$(hasnt "$m" 'mount sda3 rw')$(has "$(rec sda3)" '"readonly":true')$(has "$(rec sda3)" 'opened to copy files from it')" "$o $o2 $m $(rec sda3)"
printf '#!/bin/sh\necho "bf $* uid=$(id -u)"\n' > $T/lib/bringfiles.sh; chmod 755 $T/lib/bringfiles.sh; mkdir -p /media/sda3
o=$(t "POST bring/look?acct=$B&part=sda3"); j=$(cat /run/rudolf/job.log 2>/dev/null); o2=$(t "POST bring/take?acct=$B&part=sda3&person=Ann%20B&what=Documents,Music"); j2=$(cat /run/rudolf/job.log 2>/dev/null)
ok "31c. bring/look and bring/take for the account signed in: the script run as its own Linux user" "$(has "$o$o2" ' 200 ')$(has "$j" 'bf look sda3 uid=1002')$(has "$j2" "bf take sda3 Ann B Documents,Music ")$(has "$j2" 'uid=1002')" "$o $o2 $j $j2"
rm -f /run/rudolf/job.*; o=$(t "POST bring/look?acct=$A&part=sda3" "POST bring/take?acct=$A&part=sda3&person=Ann&what=Music"); o2=$(t "POST bring/look?acct=$B&part=../etc" "POST bring/take?acct=$B&part=sda3&person=a%2Fb&what=Music" "POST bring/take?acct=$B&part=sda3&person=Ann" "GET bring/look?acct=$B&part=sda3")
ok "31d. ...another account's: 403; a path, a name with a slash, no folders, a GET: 400; no job begun" "$([ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && [ "$(echo "$o2" | grep -c ' 400 ')" = 4 ] && [ ! -e /run/rudolf/job.name ] && echo 1 || echo 0)" "$o $o2"
t SYNC >/dev/null; sess ""; t SYNC >/dev/null; : > $T/mountlog

# ---- the live system: as before
rm -f /run/rudolf/persistent; sess ""
o=$(t "POST mount?dev=sda5"); m=$(mlog)
ok "32. the live system (nothing saved): an internal partition opens as before, no prompt, not recorded as internal" "$(has "$o" ' 200 ')$(has "$m" 'mount sda5 rw')$(has "$(rec sda5)" '"internal":false')" "$o $m"
o=$(t "PART sda5"); ok "33. ...GET disks: not internal there" "$(has "$o" '"internal":false')" "$o"
$T/root/drives umount sda5 >/dev/null 2>&1; touch /run/rudolf/persistent

# ---- the sources
ok "34. devplug no longer mounts FAT/NTFS for the rudolf group with umask 0002 (every account's)" "$(! grep -q 'uid=1000,gid=1000,umask=0002' $DP && echo 1 || echo 0)"
ok "35. rudolfd hands the drives over at each sign-in, sign-out, Guest's start and its own start" "$SRC35"

umount /etc/passwd /etc/group 2>/dev/null; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
