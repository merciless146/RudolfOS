#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, "Windows on Rudolf OS's own disk"; track DO; the owner, 2026-12-21: "Yes, set it up"): on a
# computer with Windows and Rudolf OS on one disk (Install beside), Windows' partition opens as any partition inside the computer
# does (#1307: the administrator prompt, read only when Windows was not shut down fully, for one sign-in, closed at the sign-out),
# and nothing else of that disk ever does: its EFI system partition, Microsoft Reserved, Windows Recovery, an OEM's partition the
# platform needs, RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA (plain and encrypted) stay refused with today's words.
# The disk is real: a GPT disk image laid out as Install beside leaves it (sgdisk), each partition made with its own file system,
# on loop devices (the whole disk on one, each partition on one of its own, as the kernel's partitions would be); devplug reads it
# with the real blkid and the real rudolf-gpt (built here) through a stand-in /sys that names it sda. The whole chain as in
# fxdrive164_t.sh: rudolfd's own code (fixtures/fxdriveapi.c), the real drives helper (built with -DRR_TEST), devplug itself;
# mount and umount stand in (what devplug asks of them is recorded: nothing is mounted). Accounts as the page makes them
# (fixtures/deskls.js: Ann an administrator, Bob a standard account).
# Needs root (a private mount namespace, loop devices), node, gcc, sgdisk, mkfs.vfat, mkntfs, ntfslabel, mkfs.ext4, e2label,
# genisoimage; cryptsetup for the encrypted cases.   sh owndisk164_t.sh
# (OWN_REQUIRE=1, as CI runs it: a missing tool or loop device fails rather than skips)
skip() { [ -n "$OWN_REQUIRE" ] && { echo "FAIL (OWN_REQUIRE): $1"; exit 1; }; echo "SKIP: $1"; exit 0; }
[ "$(id -u)" = 0 ] || skip "needs root"
for c in node gcc sgdisk mkfs.vfat mkntfs ntfslabel mkfs.ext4 e2label genisoimage losetup blkid; do command -v $c >/dev/null || skip "needs $c"; done
[ -z "$OWN_INNER" ] && exec env OWN_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys
T=$(mktemp -d /tmp/owndisk.XXXXXX); chmod 0711 $T
# (everything from the tree copied or read first: /home is covered below, and this tree may be under it)
cp $SYSD/root/usr/lib/rudolf/devplug $T/devplug; DP=$T/devplug
SRC3=$(grep -qF 'fsu_own_is_disk(f[1]) ? "\"system\":true," : ""' $SYSD/rudolfd.c && grep -qF 'fsu_own_load();   /* (1.6.4 Part 20, track DO' $SYSD/rudolfd.c && echo 1 || echo 0)
SRC37=$(grep -q "Windows on Rudolf OS's own disk" $HERE/../../../docs/plan-1.6.4.md && echo 1 || echo 0)
N=0; F=0; LOOPS=""
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
hasnt() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
# (only the loop devices this test made are ever let go)
bye() { for l in $LOOPS; do losetup -d $l 2>/dev/null; done; umount /etc/passwd /etc/group 2>/dev/null; [ -n "$OWN_KEEP" ] && { echo "kept: $T"; return; }; rm -rf $T; }
trap bye EXIT
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /media; mkdir -p /persist; mount -t tmpfs none /persist
touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); APW=$(k Ann pw); BPW=$(k Bob pw)
printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map

# ---- the disk, as Install beside leaves it beside Windows (1.6.3 Part 12, item 3: Windows' own four partitions first, then
# RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA in its free area), and an OEM's tools partition the platform needs (attribute bit 0)
IMG=$T/disk.img; truncate -s 320M $IMG
sgdisk -n1:0:+34M -t1:EF00 -c1:"EFI system partition" -n2:0:+16M -t2:0C01 -c2:"Microsoft reserved partition" \
	-n3:0:+64M -t3:0700 -c3:"Basic data partition" -n4:0:+32M -t4:2700 -c4:"Basic data partition" \
	-n5:0:+34M -t5:EF00 -c5:RUDOLFBOOT -n6:0:+8M -t6:8300 -c6:RUDOLFMEDIA -n7:0:+48M -t7:8300 -c7:RUDOLFDATA \
	-n8:0:+16M -t8:0700 -c8:"Tools" -A8:set:0 -n9:0:+16M -t9:8300 -c9:"Mint" $IMG >/dev/null || { echo "FAIL sgdisk"; exit 1; }
LD=$(losetup -f --show $IMG) || skip "no loop device"; LOOPS=$LD
pstart() { sgdisk -i$1 $IMG | sed -n 's/^First sector: \([0-9]*\).*/\1/p'; }
pend() { sgdisk -i$1 $IMG | sed -n 's/^Last sector: \([0-9]*\).*/\1/p'; }
for i in 1 2 3 4 5 6 7 8 9; do a=$(pstart $i); b=$(pend $i)
	l=$(losetup -f --show -o $((a * 512)) --sizelimit $(((b - a + 1) * 512)) $IMG) || skip "not enough loop devices"
	LOOPS="$LOOPS $l"; echo "sda$i $l" >> $T/loops; echo $((b - a + 1)) > $T/size$i; done
lp() { awk -v n="$1" '$1==n {print $2}' $T/loops; }
mkfs.vfat -F 32 -n SYSTEM $(lp sda1) >/dev/null 2>&1 && mkntfs -Q -F -L Windows $(lp sda3) >/dev/null 2>&1 && mkntfs -Q -F -L Recovery $(lp sda4) >/dev/null 2>&1 &&
	mkfs.vfat -F 32 -n RUDOLFBOOT $(lp sda5) >/dev/null 2>&1 && mkfs.ext4 -q -L RUDOLFDATA $(lp sda7) && mkntfs -Q -F -L Tools $(lp sda8) >/dev/null 2>&1 && mkfs.ext4 -q -L Mint $(lp sda9) || { echo "FAIL the file systems"; exit 1; }
mkdir -p $T/iso; echo x > $T/iso/x; genisoimage -quiet -V RUDOLF -o $T/m.iso $T/iso 2>/dev/null && dd if=$T/m.iso of=$(lp sda6) bs=1M conv=fsync 2>/dev/null || { echo "FAIL RUDOLFMEDIA"; exit 1; }
RGUID=$(sgdisk -i7 $IMG | sed -n 's/^Partition unique GUID: //p')

# ---- a stand-in /sys naming that disk sda (inside the computer, on a SATA port), each partition with its number
S=$T/sys; mkdir -p $S/class/block $S/block $S/devices/pci0000:00/ata1/sda
mkdir -p $S/block/sda; echo 0 > $S/block/sda/removable; ln -s ../../devices/pci0000:00/ata1/sda $S/block/sda/device; ln -s ../../block/sda $S/class/block/sda
for i in 1 2 3 4 5 6 7 8 9; do mkdir -p $S/block/sda/sda$i/holders; echo $i > $S/block/sda/sda$i/partition; cp $T/size$i $S/block/sda/sda$i/size; ln -s ../../block/sda/sda$i $S/class/block/sda$i; done
mkdir -p $T/bin $T/lib $T/root $T/etc
gcc -O2 -Wall -Werror -o $T/rudolf-gpt $SYSD/rudolf-gpt.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (rudolf-gpt)"; exit 1; }
# (devplug's blkid and rudolf-gpt, on the loop devices: /dev/sdaN is that partition's, /dev/sda the disk's)
cat > $T/bin/blkid <<EOF
#!/bin/sh
n=\${1#/dev/}; l=\$(awk -v n="\$n" '\$1==n {print \$2}' $T/loops); [ -n "\$l" ] || exit 2
o=\$(/sbin/blkid -c /dev/null "\$l" 2>/dev/null || /usr/sbin/blkid -c /dev/null "\$l") || exit 2; echo "\$o" | sed "s#^\$l:#\$1:#"
EOF
cat > $T/bin/rudolf-gpt <<EOF
#!/bin/sh
[ "\$2" = /dev/sda ] || exit 1; exec $T/rudolf-gpt "\$1" $LD "\$3"
EOF
cat > $T/bin/mount <<EOF
#!/bin/sh
t=; o=; while [ \$# -gt 2 ]; do case "\$1" in -t) t=\$2; shift 2;; -o) o=\$2; shift 2;; *) shift;; esac; done
n=\${1#/dev/}; echo "mount \$n \$o" >> $T/mountlog
case "\$o" in rw,*) grep -qx "\$n" $T/rwfail 2>/dev/null && exit 32;; esac
echo "\$1 \$2 \${t:-auto} \$o 0 0" >> $T/mounts
EOF
cat > $T/bin/umount <<EOF
#!/bin/sh
lz=; [ "\$1" = -l ] && { lz=1; shift; }
grep -q " \$1 " $T/mounts || exit 1
grep -v " \$1 " $T/mounts > $T/mounts.n; mv $T/mounts.n $T/mounts; echo "umount\${lz:+ -l} \$1" >> $T/mountlog
EOF
chmod +x $T/bin/*
# (Rudolf OS runs from RUDOLFDATA, sda7: /persist; its GPT GUID recorded at install)
echo '/dev/sda7 /persist ext4 rw 0 0' > $T/mounts; : > $T/mountlog; : > $T/rwfail; : > $T/swaps
echo "$RGUID" > $T/guid
cat > $T/lib/devplug <<EOF
#!/bin/sh
exec env PATH=$T/bin:/usr/sbin:/usr/bin:/sbin:/bin RUDOLF_SYS=$S RUDOLF_MOUNTS=$T/mounts RUDOLF_AUMAP=$T/map RUDOLF_FG=1 RUDOLF_SWAPS=$T/swaps RUDOLF_ETC=$T/etc RUDOLF_GUIDREC=$T/guid sh ${OWN_DEBUG:+-x} $DP "\$@"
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
OTHERS="sda1 sda2 sda4 sda5 sda6 sda7 sda8"
OWN="this is Rudolf OS's own disk"
# every other partition of the disk, asked as File Explorer asks (with an administrator's answer in the body): each 403 with
# today's words and no prompt, and nothing mounted. Prints the answers that were not
others() { for p in $OTHERS; do o=$(t "POST mount?dev=$p <$T/b"); case "$o" in *" 403 "*"\"$OWN\""*) case "$o" in *prompt*) echo "$p: $o";; esac;; *) echo "$p: $o";; esac; done; m=$(mlog); [ -n "$m" ] && echo "mounted: $m"; }

# ---- what the disk is
o=$($T/rudolf-gpt part $LD 4); ok "0. the disk as Install beside leaves it, read by rudolf-gpt part: Windows Recovery's kind and type, an OEM partition's attribute bit 0" "$(has "$o" ' winrecovery ')$(has "$o" 'DE94BBA4-06D1-4D40-A16A-BFD50179D6AC')$(has "$($T/rudolf-gpt part $LD 8)" '0000000000000001')$(has "$($T/rudolf-gpt part $LD 3)" ' windows Basic_data_partition EBD0A0A2-B9E5-4433-87C0-68B6B72699C7 ')" "$o"
o=$($T/lib/devplug own-parts); ok "1. devplug own-parts: sda is Rudolf OS's own disk, and of it only Windows' partition (sda3) and another Linux system's (sda9) would open" "$([ "$o" = "$(printf 'disk sda\npart sda3\npart sda9')" ] && echo 1 || echo 0)" "$o"
o=$(t OWN "PART sda3" "PART sda1" "PART sda7"); ok "2. rudolfd's GET disks: the disk is \"system\", sda3 \"opens\" and is internal; the EFI system partition and RUDOLFDATA do not open" "$(echo "$o" | sed -n 1p | grep -qx 'OWN disk:sda part:sda3 part:sda9' && echo 1 || echo 0)$(echo "$o" | sed -n 2p | grep -q '"internal":true,"opens":true' && echo 1 || echo 0)$(hasnt "$(echo "$o" | sed -n 3,4p)" opens)" "$o"
ok "3. ...and GET disks says it of the disk itself (rudolfd.c api_disks: \"system\":true from the helper's own-parts)" "$SRC3"

# ---- nobody, Guest
sess ""; o=$(t "POST mount?dev=sda3"); ok "4. nobody signed in: Windows' partition refused (403), nothing mounted" "$(has "$o" ' 403 ')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
sess guest; o=$(t "POST mount?dev=sda3"); ok "5. Guest: refused (403, Guest's words), nothing mounted" "$(has "$o" ' 403 ')$(has "$o" 'Guest cannot open a drive inside this computer')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"

# ---- Bob (a standard account)
sess $B; t SYNC >/dev/null; : > $T/mountlog
o=$(t "POST mount?dev=sda3"); ok "6. Bob opens Windows' partition: 403, the administrator prompt asked for, nothing mounted" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
body Bob "$BPW"; o=$(t "POST mount?dev=sda3 <$T/b"); ok "7. ...with his own password (a standard account's): refused, nothing mounted" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
body Ann "$APW"; o=$(others); ok "8. every other partition of the disk (EFI system, MSR, Windows Recovery, RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA, the OEM's), even with an administrator's answer: 403 \"$OWN\", no prompt, nothing mounted" "$([ -z "$o" ] && echo 1 || echo 0)" "$o"
for p in $OTHERS; do $T/root/drives mount-internal $p >/dev/null 2>$T/e.$p; echo "$p $? $(cat $T/e.$p)"; done > $T/hel
ok "9. ...and the drives helper's mount-internal itself (no rudolfd in front): devplug refuses each, the same words" "$([ "$(grep -c " 1 $OWN\$" $T/hel)" = 7 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)" "$(cat $T/hel)"
$T/root/drives mount sda3 2>$T/e; r=$?; ok "10. the helper's plain mount of Windows' partition (no prompt): status 3, it opens after the administrator prompt; nothing mounted" "$([ $r = 3 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)$(has "$(cat $T/e)" 'administrator prompt')" "$r $(cat $T/e)"
$T/root/drives mount sda1 2>$T/e; r=$?; ok "11. ...and of the EFI system partition: refused as before (status 1, \"$OWN\")" "$([ $r = 1 ] && [ -z "$(mlog)" ] && echo 1 || echo 0)$(has "$(cat $T/e)" "$OWN")" "$r $(cat $T/e)"
body Ann "$APW"; o=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog)
ok "12. Ann (an administrator) answers the prompt: Windows' partition mounted for Bob alone (uid and gid 1002, umask 0077), read and write" "$(has "$o" ' 200 ')$(has "$m" 'mount sda3 rw,nosuid,nodev,noexec,uid=1002,gid=1002,umask=0077')" "$o $m"
ok "13. ...recorded as internal, for Bob's user and this sign-in; the security log says who allowed it" "$(has "$(rec sda3)" '"internal":true,"owner":1002,"sess":"')$(grep -q "sda3 inside this computer was opened for the account $B, with the administrator Ann" $H && echo 1 || echo 0)" "$(rec sda3)"
o=$(others); o2=$($T/lib/devplug own-parts)
ok "14. with Windows' partition open under /media, the disk is still Rudolf OS's own: every other partition still refused, own-parts unchanged" "$([ -z "$o" ] && echo 1 || echo 0)$(has "$o2" 'disk sda')$([ "$(echo "$o2" | grep -c '^part ')" = 2 ] && echo 1 || echo 0)" "$o | $o2"
mkdir -p /media/sda3/Users/Win; echo private > /media/sda3/Users/Win/letter.txt; chown -R 1002:1002 /media/sda3/Users; chmod -R go-rwx /media/sda3/Users
o=$(t "GET fs/list?path=/media/sda3/Users/Win" "GET fs/read?path=/media/sda3/Users/Win/letter.txt")
ok "15. ...Bob's File Explorer lists and reads it" "$(echo "$o" | sed -n 1p | grep -q 'letter.txt' && echo 1 || echo 0)$(echo "$o" | sed -n 2p | grep -q private && echo 1 || echo 0)" "$o"

# ---- Ann signs in
sess $A; chmod -R go+rX /media/sda3/Users
o=$(t "GET fs/list?path=/media/sda3/Users/Win" "GET fs/read?path=/media/sda3/Users/Win/letter.txt" "PART sda3")
ok "16. Ann signed in: Bob's open Windows partition is not hers (refused, GET disks says not mine)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && echo 1 || echo 0)$(hasnt "$o" private)$(has "$o" '"mine":false')" "$o"
t SYNC >/dev/null; m=$(mlog)
ok "17. ...her sign-in closes it (devplug owner: unmounted, \"remove\" said)" "$(has "$m" 'umount /media/sda3')$([ ! -e /run/rudolf/drives/sda3 ] && echo 1 || echo 0)$(grep -q '"a":"remove".*"dev":"sda3"' /run/rudolf/events && echo 1 || echo 0)" "$m"
rm -rf /media/sda3
echo sda3 > $T/rwfail; o=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog)
ok "18. Windows not shut down fully (Fast Startup): Ann opens it with her own password, read only" "$(has "$o" ' 200 ')$(has "$m" 'mount sda3 ro,nosuid,nodev,noexec,uid=1001,gid=1001,umask=0077')$(has "$(rec sda3)" '"readonly":true')" "$o $m"
o=$(t "PART sda3"); ok "19. ...and says why (turn off Fast Startup in Windows to save here)" "$(has "$o" '"why":"Windows did not shut down fully')$(has "$o" '"mine":true')$(has "$o" '"opens":true')" "$o"
: > $T/rwfail
# ---- another Linux system's partition (ext4) beside them: read only, its journal not played back (the owner, 2026-12-22)
o=$(t "POST mount?dev=sda9"); ok "19a. another Linux system's partition: the administrator prompt first, nothing mounted" "$(has "$o" ' 403 ')$(has "$o" '"prompt":"admin"')$([ -z "$(mlog)" ] && echo 1 || echo 0)" "$o"
o=$(t "POST mount?dev=sda9 <$T/b"); m=$(mlog); o2=$(t "PART sda9")
ok "19b. ...after it, mounted read only with noload, never tried for writing; GET disks says read only and why" "$(has "$o" ' 200 ')$([ "$m" = "mount sda9 ro,nosuid,nodev,noexec,noload" ] && echo 1 || echo 0)$(has "$o2" '"readonly":true')$(has "$o2" '"why":"this partition belongs to another Linux system')" "$o $m $o2"
t "POST umount?dev=sda9" >/dev/null 2>&1; $T/root/drives umount sda9 2>/dev/null; rm -f /run/rudolf/drives/sda9; grep -v '^/dev/sda9 ' $T/mounts > $T/m9; cp $T/m9 $T/mounts; rmdir /media/sda9 2>/dev/null; : > $T/mountlog
# (what those options do, with the kernel's own ext4: a journal left unplayed, as by a system asleep, is not written)
J=$T/j.img; truncate -s 16M $J; mkfs.ext4 -q -L Mint $J; debugfs -w -R "feature needs_recovery" $J >/dev/null 2>&1; mkdir -p $T/jm; h1=$(sha256sum < $J)
if JL=$(losetup -f --show $J 2>/dev/null) && LOOPS="$LOOPS $JL" && /bin/mount -t ext4 -o ro,nosuid,nodev,noexec,noload $JL $T/jm 2>/dev/null; then
	/bin/umount $T/jm; sync; h2=$(sha256sum < $J); /bin/mount -t ext4 -o ro,nosuid,nodev,noexec $JL $T/jm 2>/dev/null && /bin/umount $T/jm; sync; h3=$(sha256sum < $J)
	ok "19c. a real ext4 with an unplayed journal: not one byte changed with noload (\"ro\" alone does change it)" "$([ "$h1" = "$h2" ] && echo 1 || echo 0)$([ "$h1" != "$h3" ] && echo 1 || echo 0)" "$h1 $h2 $h3"
else [ -n "$OWN_REQUIRE" ] && ok "19c. ext4 mounted here" 0; echo "SKIP 19c: ext4 cannot be mounted here"; fi
sess ""; t SYNC >/dev/null; m=$(mlog)
ok "20. Ann signs out: Windows' partition closed (unmounted, its record gone)" "$(has "$m" 'umount /media/sda3')$([ ! -e /run/rudolf/drives/sda3 ] && echo 1 || echo 0)" "$m"
rm -rf /media/sda3

# ---- what does not change the answer: a crafted label, names, a link
sess $A
ntfslabel $(lp sda4) Windows >/dev/null 2>&1; o=$($T/lib/devplug own-parts)
ok "21. Windows Recovery given Windows' name (its label): still refused (its type, DE94BBA4)" "$(hasnt "$o" 'part sda4')" "$o"
ntfslabel $(lp sda4) Recovery >/dev/null 2>&1
e2label $(lp sda7) Windows; sgdisk -c7:"Basic data partition" -t7:0700 $LD >/dev/null 2>&1; o=$($T/lib/devplug own-parts)
ok "22. RUDOLFDATA renamed (its label and GPT name Windows', its type basic data): still refused (in use as /persist)" "$(hasnt "$o" 'part sda7')$(has "$o" 'part sda3')" "$o"
grep -v ' /persist ' $T/mounts > $T/m2; cp $T/mounts $T/m.keep; cp $T/m2 $T/mounts; echo /dev/sda7 > $T/etc/persist; o=$($T/lib/devplug own-parts)
ok "23. ...and not mounted: still refused (/etc/rudolf/persist names it; the disk still Rudolf OS's own)" "$(hasnt "$o" 'part sda7')$(has "$o" 'disk sda')" "$o"
rm -f $T/etc/persist; printf '/dev/sdb2 /persist ext4 rw 0 0\n/dev/sda5 /run/rudolf/boot vfat ro 0 0\n' > $T/mounts; o=$($T/lib/devplug own-parts)
ok "24. ...nor recorded there: still refused (its GPT GUID, recorded at install)" "$(hasnt "$o" 'part sda7')$(has "$o" 'part sda3')" "$o"
cp $T/m.keep $T/mounts; e2label $(lp sda7) RUDOLFDATA; sgdisk -c7:RUDOLFDATA -t7:8300 $LD >/dev/null 2>&1
ntfslabel $(lp sda3) RUDOLFDATA >/dev/null 2>&1; o=$($T/lib/devplug own-parts); o2=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog)
ok "25. Windows' partition labelled RUDOLFDATA: refused (a label naming Rudolf OS only ever refuses), nothing mounted" "$(hasnt "$o" 'part sda3')$(has "$o2" "$OWN")$([ -z "$m" ] && echo 1 || echo 0)" "$o | $o2"
ntfslabel $(lp sda3) 'Win" TYPE="vfat' >/dev/null 2>&1; o=$($T/lib/devplug own-parts); ntfslabel $(lp sda3) Windows >/dev/null 2>&1
ok "26. ...a label crafted to look like another kind (Win\" TYPE=\"vfat): read as NTFS all the same, the answer unchanged" "$(has "$o" 'part sda3')" "$o"
ln -s ../../block/sda/sda1 $S/class/block/winlink; $T/root/drives mount-internal winlink >/dev/null 2>$T/e; r=$?; m=$(mlog); rm $S/class/block/winlink
ok "27. a name linking to the EFI system partition (not the kernel's): not opened, nothing mounted" "$([ $r != 0 ] && [ -z "$m" ] && echo 1 || echo 0)" "$r $(cat $T/e)"
ln -s /persist /media/sda3; o=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog); rm /media/sda3
ok "28. Windows' folder under /media made a link elsewhere (to /persist): not mounted there" "$(hasnt "$o" ' 200 ')$([ -z "$m" ] && echo 1 || echo 0)" "$o $m"
o=$(t "POST mount?dev=sda <$T/b"); $T/root/drives eject sda 2>$T/e; r=$?; m=$(mlog)
ok "29. the whole disk: never opened, never ejected (\"$OWN\"), nothing mounted" "$(hasnt "$o" ' 200 ')$(has "$o" "$OWN")$([ $r = 1 ] && [ -z "$m" ] && echo 1 || echo 0)$(has "$(cat $T/e)" "$OWN")" "$o $r $(cat $T/e)"
echo '/dev/sda3 /mnt/win ntfs3 rw 0 0' >> $T/mounts; o=$($T/lib/devplug own-parts); o2=$(t "POST mount?dev=sda3 <$T/b"); cp $T/m.keep $T/mounts
ok "30. Windows' partition already mounted elsewhere (not by File Explorer): refused" "$(hasnt "$o" 'part sda3')$(has "$o2" "$OWN")" "$o | $o2"
mkdir -p $S/block/sda/sda3/holders/dm-3; o=$($T/lib/devplug own-parts); rmdir $S/block/sda/sda3/holders/dm-3
echo '/dev/sda3 partition 4194300 0 -2' > $T/swaps; o2=$($T/lib/devplug own-parts); : > $T/swaps
ok "31. ...held by the device mapper, or used as swap: refused" "$(hasnt "$o" 'part sda3')$(hasnt "$o2" 'part sda3')" "$o | $o2"

# ---- the live system: as before (no prompt; the disk Rudolf OS runs from refused)
rm -f /run/rudolf/persistent; sess ""
o=$(t "POST mount?dev=sda3"); m=$(mlog); o2=$($T/lib/devplug own-parts)
ok "32. the live system: Windows' partition on Rudolf OS's own disk refused as before, nothing mounted, own-parts names nothing to open" "$(hasnt "$o" ' 200 ')$([ -z "$m" ] && echo 1 || echo 0)$(hasnt "$o2" 'part ')" "$o $m | $o2"
touch /run/rudolf/persistent

# ---- encrypted: RUDOLFDATA a LUKS volume (Install beside --encrypt), /persist its mapping
if command -v cryptsetup >/dev/null; then
	printf 'not-a-real-passphrase-164' | cryptsetup luksFormat --type luks2 --pbkdf pbkdf2 --pbkdf-force-iterations 1000 -q --label RUDOLFDATA $(lp sda7) - >/dev/null 2>&1
	if [ "$(blkid -c /dev/null -s TYPE -o value $(lp sda7))" = crypto_LUKS ]; then
		mkdir -p $S/block/dm-0/dm $S/block/sda/sda7/holders/dm-0; echo rudolfdata > $S/block/dm-0/dm/name
		echo '/dev/mapper/rudolfdata /persist ext4 rw 0 0' > $T/mounts; echo /dev/mapper/rudolfdata > $T/etc/persist; echo /dev/sda7 > $T/etc/persist-raw
		o=$($T/lib/devplug own-parts); sess $B; body Ann "$APW"; o2=$(others)
		ok "33. encrypted (LUKS2 RUDOLFDATA, /persist its mapping): the disk is still Rudolf OS's own, only Windows' partition and the other Linux system's would open; RUDOLFDATA and the rest refused" "$([ "$o" = "$(printf 'disk sda\npart sda3\npart sda9')" ] && echo 1 || echo 0)$([ -z "$o2" ] && echo 1 || echo 0)" "$o | $o2"
		rm -f $T/etc/persist $T/etc/persist-raw; o=$($T/lib/devplug own-parts)
		ok "34. ...known by its mapping alone (no record in /etc/rudolf): the same" "$([ "$o" = "$(printf 'disk sda\npart sda3\npart sda9')" ] && echo 1 || echo 0)" "$o"
		o=$(t "POST mount?dev=sda3 <$T/b"); m=$(mlog); o2=$(t "POST mount?dev=sda7 <$T/b")
		ok "35. ...Windows' partition opens after the prompt for Bob; RUDOLFDATA (LUKS) refused" "$(has "$o" ' 200 ')$(has "$m" 'mount sda3 rw,nosuid,nodev,noexec,uid=1002,gid=1002,umask=0077')$(has "$o2" "$OWN")" "$o $m | $o2"
		sess ""; t SYNC >/dev/null; mlog >/dev/null
	else [ -n "$OWN_REQUIRE" ] && ok "33. cryptsetup made a LUKS volume" 0; echo "SKIP 33-35: cryptsetup could not make a LUKS volume here"; fi
else [ -n "$OWN_REQUIRE" ] && ok "33. cryptsetup is here" 0; echo "SKIP 33-35: no cryptsetup"; fi

# ---- a damaged table: nothing of the disk opens
dd if=/dev/zero of=$LD bs=512 count=1 seek=$(( $(stat -c %s $IMG) / 512 - 1 )) conv=notrunc,fsync 2>/dev/null; o=$($T/lib/devplug own-parts)
ok "36. the GPT's backup copy damaged (rudolf-gpt believes neither): nothing of Rudolf OS's own disk opens" "$(has "$o" 'disk sda')$(hasnt "$o" 'part ')" "$o"

# ---- the sources
ok "37. the plan writes the rules down (Part 20, \"Windows on Rudolf OS's own disk\")" "$SRC37"
echo "$((N-F))/$N passed"; [ $F = 0 ]
