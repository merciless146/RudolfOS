#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): a DVD or CD drive recognized, and each disc going in told. devplug on a stand-in
# /sys (an Intel AHCI controller as the HP EliteDesk 800 G1's, with a disk and a disc drive on two of its six ports) and
# stand-ins for cdrom_id, blkid, mount, umount and eject:   sh discs164_t.sh
#   the drive listed (GET discs), the kernel asked to look for discs (events_poll_msecs); a data disc, a DVD-Video, an audio
#   CD, a blank disc; each told once (a repeated change says nothing); out again (an "eject", never a "remove"); the eject
#   (File Explorer's, the request's, the drive's button through udev) unmounts first, refuses while a file is open, opens
#   the tray and never takes the drive away; the disc Rudolf OS started from left alone; a USB drive unplugged; why no drive
#   is seen (no drive on any port, a drive that answered, a controller without a driver, no ports); and the rules that give
#   the drive to root and the cdrom group, which no account is in.
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$HERE/../../..; D=$TOP/iso/sys/root/usr/lib/rudolf/devplug
T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in 1|11|111) set -- "$1" 1 "$3";; esac; if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
js() { node -e "$1" "$2" 2>/dev/null || echo 0; }
S=$T/sys; B=$T/bin; mkdir -p $S/bus/pci/devices $S/class/ata_port $S/block $S/module/block/parameters $S/drivers/ahci $B $T/run $T/media
echo 0 > $S/module/block/parameters/events_dfl_poll_msecs
: > $T/mounts; : > $T/calls
# the controller: Intel 8 Series/C220 AHCI (8086:8c02, as Q87's), six ports; a disk on ata1, the disc drive on ata2
C=$S/devices/pci0000:00/0000:00:1f.2; mkdir -p $C; echo 0x010601 > $C/class; echo 0x8086 > $C/vendor; echo 0x8c02 > $C/device
ln -s $S/drivers/ahci $C/driver; ln -s $C $S/bus/pci/devices/0000:00:1f.2
port() {  # N class(ata|atapi|none) speed
	local a=$C/ata$1; mkdir -p $a/link$1/ata_link/link$1 $a/link$1/dev$1.0/ata_device/dev$1.0 $S/class/ata_port/ata$1
	echo "$3" > $a/link$1/ata_link/link$1/sata_spd; echo $2 > $a/link$1/dev$1.0/ata_device/dev$1.0/class; ln -s $a $S/class/ata_port/ata$1/device
}
port 1 ata "6.0 Gbps"; port 2 atapi "1.5 Gbps"; for i in 3 4 5 6; do port $i none "<unknown>"; done
drive() {  # sr0 under ata2, as the kernel shows one
	local d=$C/ata2/host1/target1:0:0/1:0:0:0; mkdir -p $d/block/sr0; echo 5 > $d/type; echo "HL-DT-ST" > $d/vendor; echo "DVDRAM GHB0N    " > $d/model
	echo 1 > $d/block/sr0/removable; echo 0 > $d/block/sr0/size; echo -1 > $d/block/sr0/events_poll_msecs; echo 0 > $d/delete
	ln -s $d $d/block/sr0/device; ln -s $d/block/sr0 $S/block/sr0
}
drive
# the stand-ins: cdrom_id prints T/disc (the disc's KEY=VALUE lines) or opens the tray; blkid prints T/blkid; mount and
# umount keep T/mounts (T/busy: a file is open); mount puts T/content's files on the disc; eject is noted
cat > $B/cdrom_id <<EOF
#!/bin/sh
echo "cdrom_id \$*" >> $T/calls
[ "\$1" = --eject-media ] && exit 0
echo ID_CDROM=1; echo ID_CDROM_DVD=1; [ -f $T/disc ] && cat $T/disc; exit 0
EOF
cat > $B/blkid <<EOF
#!/bin/sh
[ -s $T/blkid ] && { cat $T/blkid; exit 0; }; exit 2
EOF
cat > $B/mount <<EOF
#!/bin/sh
echo "mount \$*" >> $T/calls
for a; do pd=\$mp; mp=\$a; done
case "\$pd" in /dev/sr*) ;; *) exit 1;; esac
[ -f $T/mountfail ] && exit 32
echo "\$pd \$mp iso9660 ro,nosuid,nodev,noexec 0 0" >> $T/mounts; [ -d $T/content ] && cp -r $T/content/. "\$mp/"; exit 0
EOF
cat > $B/umount <<EOF
#!/bin/sh
echo "umount \$*" >> $T/calls
for a; do mp=\$a; done
[ -f $T/busy ] && [ "\$1" != -l ] && exit 1
grep -v " \$mp " $T/mounts > $T/m2; mv $T/m2 $T/mounts; rm -rf "\$mp"/* 2>/dev/null; exit 0
EOF
cat > $B/eject <<EOF
#!/bin/sh
echo "eject \$*" >> $T/calls
# (T/ejectbusy N: busy N more times; T/ejectstuck: never opens)
[ -f $T/ejectstuck ] && { echo "eject: \$1: Device or resource busy" >&2; exit 1; }
n=\$(cat $T/ejectbusy 2>/dev/null || echo 0); [ "\$n" -gt 0 ] && { echo \$((n - 1)) > $T/ejectbusy; echo "eject: \$1: Device or resource busy" >&2; exit 1; }
: > $T/disc; exit 0
EOF
chmod 755 $B/*
export PATH=$B:$PATH RUDOLF_SYS=$S RUDOLF_RUN=$T/run RUDOLF_MEDIA=$T/media RUDOLF_MOUNTS=$T/mounts RUDOLF_CDROM_ID=$B/cdrom_id RUDOLF_EJECT=$B/eject RUDOLF_FG=1
ev() { ACTION=$1 SUBSYSTEM=block MDEV=sr0 DEVPATH=/block/sr0 sh $D; }
events() { cat $T/run/events 2>/dev/null; }
rec() { cat $T/run/discs/sr0 2>/dev/null; }
calls() { cat $T/calls; : > $T/calls; }

# 1. the drive at start-up (udev's add), no disc: listed, the kernel asked to look every 2 s
ev add; c=$(calls)
ok "1. the drive's add: recorded with no disc (kind none), its model, not on USB" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.t=='disc'&&j.dev=='sr0'&&j.kind=='none'&&j.model=='HL-DT-ST DVDRAM GHB0N'&&j.usb===false&&j.boot===false?'1':'0')" "$(rec)") "$(rec)"
ok "1. the kernel is asked to look for discs every 2 s (its default 0, the drive's -1)" $([ "$(cat $S/block/sr0/events_poll_msecs)" = 2000 ] && echo 1 || echo 0) "$(cat $S/block/sr0/events_poll_msecs)"
echo -1 > $S/block/sr0/events_poll_msecs; echo 2000 > $S/module/block/parameters/events_dfl_poll_msecs; ev change; calls >/dev/null
ok "1. not when the kernel's default already looks (udev's 60-block.rules)" $([ "$(cat $S/block/sr0/events_poll_msecs)" = -1 ] && echo 1 || echo 0)
l=$(sh $D discs)
ok "1. GET discs: the drive, no reason to show (why empty), the six ports with the disk and the disc drive" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.ok&&j.drives.length==1&&j.drives[0].dev=='sr0'&&j.why===''&&j.ports.length==6&&j.ports.filter(p=>p.device=='disk').length==1&&j.ports.find(p=>p.port=='ata2').device=='atapi'&&j.ports[0].link=='6.0 Gbps'&&j.controllers[0].mode=='AHCI'&&j.controllers[0].driver=='ahci'&&j.controllers[0].id=='8086:8c02'?'1':'0')" "$l") "$l"

# 2. a data disc goes in (a CD-R of files): mounted read-only, announced as a drive and as a disc
: > $T/run/events
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD_R=1\nID_CDROM_MEDIA_STATE=complete\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc
echo '/dev/sr0: LABEL="PHOTOS 2019" TYPE="iso9660"' > $T/blkid; echo 1468006 > $S/block/sr0/size
ev change; c=$(calls); e=$(events)
ok "2. a data disc: mounted read-only, without programs, device files or set-user-ID, as the kind blkid read" $(has "$c" "mount -t iso9660 -o ro,nosuid,nodev,noexec /dev/sr0 $T/media/sr0") "$c"
ok "2. its record: kind data, a CD, its name and size, where it is" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.kind=='data'&&j.media=='cd'&&j.label=='PHOTOS 2019'&&j.fs=='iso9660'&&j.path=='$T/media/sr0'&&j.bytes==751619072&&j.datatracks==1?'1':'0')" "$(rec)") "$(rec)"
ok "2. the desktop told: a drive added (read-only, disc data) and the disc" $([ "$(echo "$e" | grep -c '"a":"add","t":"drive","dev":"sr0".*"readonly":true,"disc":"data"')" = 1 ] && [ "$(echo "$e" | grep -c '"a":"disc"')" = 1 ] && echo 1 || echo 0) "$e"
ok "2. File Explorer's list has it (devplug list)" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.drives.some(d=>d.dev=='sr0'&&d.readonly===true)?'1':'0')" "$(sh $D list)")
: > $T/run/events; ev change; c=$(calls)
ok "2. the same disc's change again: nothing said, not mounted again" $([ -z "$(events)" ] && [ "$(has "$c" "mount -t")" = 0 ] && echo 1 || echo 0) "$(events) $c"

# 3. out again (the tray opened by hand, mdev's way): unmounted, an "eject" (never "remove"), kind none
: > $T/disc; : > $T/blkid; echo 0 > $S/block/sr0/size; : > $T/run/events
ev change; c=$(calls); e=$(events)
ok "3. the disc out: its mount taken away, its folder gone" $([ "$(has "$c" "umount $T/media/sr0")" = 1 ] && [ ! -d $T/media/sr0 ] && [ ! -s $T/mounts ] && echo 1 || echo 0) "$c"
ok "3. the desktop told it may be taken (eject, not remove), and the disc's kind none" $([ "$(echo "$e" | grep -c '"a":"eject","t":"drive","dev":"sr0"')" = 1 ] && [ "$(echo "$e" | grep -c '"a":"remove"')" = 0 ] && [ "$(has "$(rec)" '"kind":"none"')" = 1 ] && [ ! -f $T/run/drives/sr0 ] && echo 1 || echo 0) "$e"

# 4. a DVD-Video (VIDEO_TS): kind dvd-video, a DVD, mounted
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_DVD=1\nID_CDROM_MEDIA_STATE=complete\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc
echo '/dev/sr0: LABEL="HOLIDAY" TYPE="udf"' > $T/blkid; echo 8000000 > $S/block/sr0/size
mkdir -p $T/content/VIDEO_TS; : > $T/content/VIDEO_TS/VIDEO_TS.IFO
ev change; c=$(calls)
ok "4. a DVD-Video: kind dvd-video, a DVD, UDF, mounted read-only" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.kind=='dvd-video'&&j.media=='dvd'&&j.fs=='udf'&&j.label=='HOLIDAY'?'1':'0')" "$(rec)")$(has "$c" "mount -t udf -o ro") "$(rec) $c"
# 4b. another disc in its place between two looks (no change seen in between): the old mount goes first
rm -rf $T/content; printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_DVD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc
echo '/dev/sr0: LABEL="BACKUP" TYPE="udf"' > $T/blkid; echo 9000000 > $S/block/sr0/size; : > $T/run/events
ev change; c=$(calls); e=$(events)
ok "4b. another disc in its place: the old one unmounted and ejected for the desktop, the new one mounted and added" $([ "$(has "$c" "umount $T/media/sr0")" = 1 ] && [ "$(echo "$e" | grep -c '"a":"eject".*HOLIDAY')" = 1 ] && [ "$(echo "$e" | grep -c '"a":"add".*BACKUP')" = 1 ] && [ "$(has "$(rec)" '"kind":"data"')" = 1 ] && echo 1 || echo 0) "$c $e"

# 5. the eject (the request's and File Explorer's: devplug eject sr0)
: > $T/run/events; o=$(sh $D eject sr0 2>&1); r=$?; c=$(calls); e=$(events)
ok "5. eject: unmounted first, then the tray opened (eject /dev/sr0)" $([ $r = 0 ] && [ "$(echo "$c" | grep -n "umount $T/media/sr0" | cut -d: -f1)" -lt "$(echo "$c" | grep -n "eject /dev/sr0" | cut -d: -f1)" ] && echo 1 || echo 0) "$r $o $c"
ok "5. eject: the drive is never taken away (device/delete untouched), the record says no disc, an eject told" $([ "$(cat $S/block/sr0/device/delete)" = 0 ] && [ "$(has "$(rec)" '"kind":"none"')" = 1 ] && [ "$(echo "$e" | grep -c '"a":"eject"')" = 1 ] && echo 1 || echo 0) "$(rec) $e"
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_DVD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc   # (the same disc pushed back in)
ev add; touch $T/busy; o=$(sh $D eject sr0 2>&1); r=$?; c=$(calls)
ok "5. eject while a file on the disc is open: refused, saying so, the tray not opened, still mounted" $([ $r != 0 ] && [ "$(has "$o" "a file on the disc is still open")" = 1 ] && [ "$(has "$c" "eject /dev/sr0")" = 0 ] && grep -q " $T/media/sr0 " $T/mounts && echo 1 || echo 0) "$r $o $c"
rm -f $T/busy

# 5b. the kernel's eject busy for a moment after the unmount: tried again; a tray that never opens: said, with why
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc; echo '/dev/sr0: LABEL="X" TYPE="iso9660"' > $T/blkid
ev change; echo 2 > $T/ejectbusy; calls >/dev/null; o=$(sh $D eject sr0 2>&1); r=$?; c=$(calls)
ok "5b. eject busy twice after the unmount: tried again, then open (third try), the record says no disc" $([ $r = 0 ] && [ "$(echo "$c" | grep -c "^eject /dev/sr0")" = 3 ] && [ "$(has "$(rec)" '"kind":"none"')" = 1 ] && echo 1 || echo 0) "$r $o $c"
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc; ev change; touch $T/ejectstuck; calls >/dev/null
o=$(sh $D eject sr0 2>&1); r=$?; c=$(calls); rm -f $T/ejectstuck
ok "5b. a tray that never opens (cdrom_id's own eject tried too, the disc still there): refused, saying why" $([ $r != 0 ] && [ "$(has "$o" "the drive did not open (eject: /dev/sr0: Device or resource busy)")" = 1 ] && [ "$(echo "$c" | grep -c "^eject /dev/sr0")" = 5 ] && [ "$(has "$c" "cdrom_id --eject-media /dev/sr0")" = 1 ] && echo 1 || echo 0) "$r $o $c"
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc; ev change

# 6. the drive's button (udev: change with DISK_EJECT_REQUEST, the tray locked by 60-cdrom_id.rules): the same eject
DISK_EJECT_REQUEST=1 ev change; c=$(calls)
ok "6. the drive's eject button: unmounted, then opened" $([ "$(has "$c" "umount $T/media/sr0")" = 1 ] && [ "$(has "$c" "eject /dev/sr0")" = 1 ] && [ ! -s $T/mounts ] && echo 1 || echo 0) "$c"

# 7. an audio CD (tracks, no file system) and a blank disc: told, nothing mounted
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD=1\nID_CDROM_MEDIA_STATE=complete\nID_CDROM_MEDIA_TRACK_COUNT_AUDIO=12\n' > $T/disc; : > $T/blkid; echo 0 > $S/block/sr0/size
: > $T/run/events; ev change; c=$(calls)
ok "7. an audio CD: kind audio, a CD, its 12 tracks, nothing mounted, no drive in File Explorer" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.kind=='audio'&&j.media=='cd'&&j.audio==12&&j.path==''?'1':'0')" "$(rec)")$([ "$(has "$c" "mount -t")" = 0 ] && [ ! -f $T/run/drives/sr0 ] && echo 1 || echo 0) "$(rec) $c"
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_DVD_R=1\nID_CDROM_MEDIA_STATE=blank\n' > $T/disc
ev change
ok "7. a blank DVD-R: kind blank" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.kind=='blank'&&j.media=='dvd'?'1':'0')" "$(rec)") "$(rec)"
# (cdrom_id's lines are read, never run: a value with a shell's characters stays a value)
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_TRACK_COUNT_AUDIO=$(touch %s/ran)\n' "$T" > $T/disc
ev change
ok "7. cdrom_id's lines are read as values, never run" $([ ! -e $T/ran ] && [ "$(has "$(rec)" '"audio":0')" = 1 ] && echo 1 || echo 0) "$(rec)"

# 8. the disc Rudolf OS started from: recorded as such, not mounted again, never ejected here
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_DVD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc
echo '/dev/sr0: LABEL="RUDOLF" TYPE="iso9660"' > $T/blkid; echo "/dev/sr0 /live/media iso9660 ro 0 0" > $T/mounts; : > $T/calls
ev change; c=$(calls); o=$(sh $D eject sr0 2>&1); r=$?; c2=$(calls)
ok "8. the disc Rudolf OS started from: boot, not mounted again, the eject refused" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.boot===true&&j.path==''?'1':'0')" "$(rec)")$([ "$(has "$c" "mount -t")" = 0 ] && [ $r != 0 ] && [ "$(has "$o" "started from")" = 1 ] && [ "$(has "$c2" "eject /dev")" = 0 ] && echo 1 || echo 0) "$(rec) $c $o $c2"
: > $T/mounts

# 9. a USB disc drive unplugged: its records gone, a remove told
printf 'ID_CDROM_MEDIA=1\nID_CDROM_MEDIA_CD=1\nID_CDROM_MEDIA_TRACK_COUNT_DATA=1\n' > $T/disc; echo '/dev/sr0: LABEL="X" TYPE="iso9660"' > $T/blkid
ev change; : > $T/run/events; ev remove; e=$(events)
ok "9. the drive itself gone: unmounted, its records gone, the drive and the disc removed for the desktop" $([ ! -f $T/run/discs/sr0 ] && [ ! -f $T/run/drives/sr0 ] && [ ! -s $T/mounts ] && [ "$(echo "$e" | grep -c '"a":"remove"')" = 2 ] && echo 1 || echo 0) "$e"

# 10. why no drive is seen (the drive's port off in the firmware's setup: its link down, nothing answering)
rm $S/block/sr0; echo none > $C/ata2/link2/dev2.0/ata_device/dev2.0/class; echo "<unknown>" > $C/ata2/link2/ata_link/link2/sata_spd; l=$(sh $D discs)
ok "10. no drive, the ports seen: what to check (the firmware's setup, HP's F10, the cables), the six ports and the one disk" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.drives.length==0&&/6 disk ports \(1 with a disk\)/.test(j.why)&&/F10/.test(j.why)&&/cables/.test(j.why)?'1':'0')" "$l") "$l"
echo atapi > $C/ata3/link3/dev3.0/ata_device/dev3.0/class; l=$(sh $D discs)
ok "10. a drive that answered (ATAPI) but no drive made of it: said, with the system report" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.atapi==1&&/answered/.test(j.why)&&/system report/.test(j.why)?'1':'0')" "$l") "$l"
echo none > $C/ata3/link3/dev3.0/ata_device/dev3.0/class; rm $C/driver; l=$(sh $D discs)
ok "10. a disk controller without a driver: named" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(/0000:00:1f.2\) has no driver/.test(j.why)&&j.controllers[0].driver==''?'1':'0')" "$l") "$l"
ln -s $S/drivers/ahci $C/driver; rm -rf $S/class/ata_port/*; l=$(sh $D discs)
ok "10. no ports at all (a laptop with NVMe only): a USB disc drive suggested" $(js "const j=JSON.parse(process.argv[1]);process.stdout.write(j.ports.length==0&&/USB disc drive/.test(j.why)?'1':'0')" "$l") "$l"
ok "10. devplug eject and mount refuse a name that is not one" $(sh $D eject 'sr0;x' 2>/dev/null; [ $? = 2 ] && echo 1 || echo 0)

# 11. the rules: root's and the cdrom group's (24), 0660, devplug on add, change (discs) and remove; no account in cdrom
R=$TOP/iso/sys/root/usr/lib/udev/rules.d/90-rudolf.rules
ok "11. udev: srN root:cdrom 0660, devplug for add, change and remove" $(grep -q '^SUBSYSTEM=="block", KERNEL=="sr\[0-9\]\*", GROUP="24", MODE="0660", ACTION=="add|change|remove", RUN+="/usr/lib/rudolf/udev-run /usr/lib/rudolf/devplug"$' $R && echo 1 || echo 0)
ok "11. mdev (the fallback): the same owner, mode and script" $(grep -q '^-sr\[0-9\]+ 0:24 660 \*/usr/lib/rudolf/devplug$' $TOP/iso/sys/root/etc/mdev.conf && echo 1 || echo 0)
ok "11. the cdrom group has no member, and no account's Linux user is put in it" $(grep -q '^cdrom:x:24:$' $TOP/iso/mkrootfs.sh && ! grep -q '^cdrom:x:24:.' $TOP/iso/mkrootfs.sh && ! grep -qi 'cdrom' $TOP/iso/sys/rudolf-accounts.c $TOP/iso/sys/rudolfd-users.inc && echo 1 || echo 0)
ok "11. the release's build stops without cdrom_id, 60-cdrom_id.rules or 60-block.rules" $(grep -q 'cdrom_id /usr/lib/udev/rules.d/60-cdrom_id.rules /usr/lib/udev/rules.d/60-block.rules' $TOP/iso/systools/ci_release.sh && echo 1 || echo 0)
echo "$((N-F))/$N passed"; [ $F = 0 ]
