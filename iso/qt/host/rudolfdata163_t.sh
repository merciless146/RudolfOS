#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 13, item 6): how the Dell's first Install here left its drive without RUDOLFDATA, and the fix.
# install.sh wrote the new partition table, then "blockdev --rereadpt DISK || true" and only "[ -b DISK3 ]". While an old
# partition of the drive is open (a mount the scripts do not see, a BitLocker mapping, a program, swap), the kernel refuses to
# re-read the table (EBUSY) and keeps the OLD partitions; the old partition 3 (Windows' C: on a drive Windows laid out) passed
# the check, RUDOLFDATA was made and filled THERE, and Install here said "installed". At the next start the kernel read the new
# table: partition 3, right after the image, had no RUDOLFDATA. Reproduced here with 1.6.2's install.sh on a loop drive laid
# out as Windows lays one out; then the fixed one: refused before anything is erased; installed and checked when nothing holds
# the drive; a stale view, a partition that never appears, and a final check that finds no RUDOLFDATA where the table puts it,
# each said and the drive's start cleared, never "installed".
# Where the kernel has the MBR and GPT readers (GitHub's runner) the real kernel re-reads, and a partition is held open for
# real; where it has not (some sandboxes), the re-read is played by partx and "busy" stands in for the held partition.
#   sh rudolfdata163_t.sh   (root; python3, mke2fs, partx, losetup, blkid; ~30 s)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf; IN=$ISO/initramfs/init
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (loop drives)"; exit 0; }
for t in python3 mke2fs partx losetup blkid; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); L=; trap 'exec 7<&- 2>/dev/null; [ -n "$L" ] && { partx -d $L 2>/dev/null; losetup -d $L 2>/dev/null; }; rm -rf "$W"' EXIT
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | tail -c 900)}"; F=$((F+1)); fi; }
BD=$(command -v blockdev)

# ---- a Rudolf OS disc image (the release's own writer, mkimage.py), as the stick's running image
mkdir -p $W/T/BOOT $W/T/EFI $W/T/RUDOLF $W/bin $W/etc $W/os $W/live $W/mnt $W/bring
python3 -I - "$ISO/mkimage.py" $W <<'X'
import sys, importlib.util
s = importlib.util.spec_from_file_location('mk', sys.argv[1]); mk = importlib.util.module_from_spec(s); s.loader.exec_module(mk)
w = sys.argv[2]; m = bytearray(440); m[100:104] = b'RBMB'; open(w + '/mbr.bin', 'wb').write(m)
b = bytearray(2048); b[100:104] = b'RBTB'; open(w + '/T/BOOT/RBOOT.BIN', 'wb').write(b)
open(w + '/T/BOOT/VMLINUZ', 'wb').write(b'kernel 6.18' * 3000)
for n, x in [('shim', b'S' * 9000), ('start', b'R' * 20000)]: open(w + '/' + n, 'wb').write(x)
mk.fat_image(w + '/T/EFI/EFIBOOT.IMG', [[w + '/shim', 'EFI/BOOT/BOOTX64.EFI'], [w + '/start', 'EFI/rudolf/rudolf.efi']])
open(w + '/T/RUDOLF/ID', 'w').write('rudolf-test\n')
X
python3 -I "$ISO/mkimage.py" iso $W/media.iso $W/T --mbr $W/mbr.bin --boot BOOT/RBOOT.BIN --kernel BOOT/VMLINUZ --efi EFI/EFIBOOT.IMG >/dev/null || { echo "FAIL the disc image"; exit 1; }
echo $W/media.iso > $W/etc/media

# ---- the kernel: does it read MBR and GPT tables itself? (else partx plays the re-read)
python3 -I "$HERE/fixtures/mkgpt.py" $W/probe.img 8 data:1:2 && L=$(losetup -f --show -P $W/probe.img) || { echo "SKIP: no loop device"; exit 0; }
REAL=; [ -e /sys/class/block/${L##*/}p1/partition ] && REAL=1; losetup -d $L; L=; rm -f $W/probe.img
echo "(the kernel re-reads tables itself: ${REAL:-no, partx plays it})"
printf '#!/bin/sh\nexit 0\n' > $W/bin/mdev
if [ -z "$REAL" ]; then cat > $W/bin/blockdev <<X
#!/bin/sh
# the kernel's BLKRRPART, played: refused while a partition is open (busy), or (silent) "done" with the old partitions kept
case "\$1" in --rereadpt)
	[ -e $W/busy ] && { echo "blockdev: ioctl error on BLKRRPART: Device or resource busy" >&2; exit 1; }
	[ -e $W/silent ] && exit 0
	partx -d "\$2" 2>/dev/null; partx -a "\$2" 2>/dev/null; [ -e $W/nop3 ] && partx -d --nr 3 "\$2" 2>/dev/null; exit 0;;
esac
exec $BD "\$@"
X
else cat > $W/bin/blockdev <<X
#!/bin/sh
# the real kernel's BLKRRPART; (silent, nop3: a re-read that keeps the old partitions, or loses partition 3, played)
# (nop3 on a host with udev: its own re-read after install.sh's writes, and its probe of the new partitions right after ours,
#  are let finish first; partx -d is refused while that probe holds partition 3, so it is tried until partition 3 is gone)
case "\$1" in --rereadpt) [ -e $W/silent ] && exit 0
	[ -e $W/nop3 ] && { udevadm settle 2>/dev/null; $BD --rereadpt "\$2" || exit 1; udevadm settle 2>/dev/null; i=0
		while [ -e /sys/class/block/\${2##*/}p3 ] && [ \$i -lt 50 ]; do partx -d --nr 3 "\$2" 2>/dev/null || timeout 0.1 tail -f /dev/null; i=\$((i+1)); done
		[ -e /sys/class/block/\${2##*/}p3 ] && echo "(the test could not take partition 3 away)" >&2; exit 0; };;
esac
exec $BD "\$@"
X
fi
# (lose: the new RUDOLFDATA's first blocks never reached the drive, as a failing drive or a USB bridge's lost cache would do)
UM=$(command -v umount)
cat > $W/bin/umount <<X
#!/bin/sh
$UM "\$@"; r=\$?; [ -s $W/lose ] && case "\$1" in *mnt/newdata) dd if=/dev/zero of="\$(cat $W/lose)" bs=4096 count=1 conv=notrunc,fsync 2>/dev/null;; esac; exit \$r
X
chmod +x $W/bin/*
export PATH=$W/bin:$PATH

# ---- a drive as Windows lays one out (its EFI system partition, MSR, C:, recovery), as the Dell's Kingston likely was
WIN_C=117   # MiB: where Windows' partition 3 (C:) starts
fresh() {
	exec 7<&- 2>/dev/null; rm -f $W/busy $W/silent $W/nop3 $W/lose
	[ -n "$L" ] && { partx -d $L 2>/dev/null; losetup -d $L; L=; }
	python3 -I "$HERE/fixtures/mkgpt.py" $W/disk.img 1600 esp:1:100 msr:101:16 windows:$WIN_C:1380 winrecovery:1497:100
	if [ -n "$REAL" ]; then L=$(losetup -f --show -P $W/disk.img); else L=$(losetup -f --show $W/disk.img) && partx -a $L 2>/dev/null; fi
	[ -b ${L}p3 ] || { echo "SKIP: the loop drive's partitions did not appear"; exit 0; }
	# Bring your files, as the page does it first: the disk looked at, the person chooses to erase it
	RUDOLF_BRING_STATE=$W/bring sh $LIB/bringfiles.sh scan ${L##*/} >/dev/null 2>&1; RUDOLF_BRING_STATE=$W/bring sh $LIB/bringfiles.sh decide ${L##*/} erase >/dev/null 2>&1
}
# a partition of the drive held open (what kept the Dell's old table in the kernel is not known: see the plan)
hold() { exec 7<${L}p1; [ -n "$REAL" ] || : > $W/busy; }
release() { exec 7<&-; rm -f $W/busy $W/silent $W/nop3; }
# the next start: the kernel reads the table on the drive
restart() { release; blockdev --flushbufs $L 2>/dev/null; if [ -n "$REAL" ]; then $BD --rereadpt $L; else partx -d $L 2>/dev/null; partx -a $L 2>/dev/null; fi; }
lbl() { blkid -p -s LABEL -o value "$1" 2>/dev/null; }
sb() { sh -c ". $LIB/layout.sh; layout_sb $1 $2"; }
ENV="RUDOLF_LIB=$LIB RUDOLF_ETC=$W/etc RUDOLF_OSD=$W/os RUDOLF_MEDIA=$W/live RUDOLF_BRING_STATE=$W/bring RUDOLF_DIAG=$W/diag BF_FORCE_POWER=1"
# (install.sh's own folder for the new drive, moved into the test's)
sed "s#/mnt/newdata#$W/mnt/newdata#g" $LIB/install.sh > $W/install.sh
inst() { env $ENV sh "$1" "$L" 2>&1; echo "rc=$?"; }
# the start-up's own helpers (initramfs/init, as it is): does it find RUDOLFDATA on this drive?
awk '/^lbl\(\) \{/{f=1} f&&/^med_blk\(\) \{/{exit} f{print}' "$IN" > $W/h.sh
awk '/^med_disk\(\) \{/{f=1} f{print} f&&/^find_media\(\) \{/{exit}' "$IN" | sed '$d' >> $W/h.sh
startup_data() { sh -c ". $W/h.sh; med_data $L && echo yes || echo no" 2>/dev/null; }

# ---- 1.6.2's install.sh (iso/qt/host/fixtures/install-1.6.2.sh: the Dell's first Install here), its paths moved here
sed -e "s#/usr/lib/rudolf/#$LIB/#g" -e "s#/etc/rudolf/media#$W/etc/media#" -e "s#/mnt/newdata#$W/mnt/newdata#g" -e "s#/persist/os#$W/os#g" \
	"$HERE/fixtures/install-1.6.2.sh" > $W/install-162.sh
fresh; hold
o=$(inst $W/install-162.sh)
ok "1. 1.6.2's Install here on a drive with an old partition held open: it says installed (rc 0)" "$(echo "$o" | grep -q '^rc=0$' && echo "$o" | grep -q 'Rudolf OS is installed on' && echo 1)" "$o"
restart
OLDC=$((WIN_C * 2048)); S=$(sb $L $OLDC); NEWP3=$(cat /sys/class/block/${L##*/}p3/start 2>/dev/null)
ok "2. ...at the next start the drive's partition 3 (sector $NEWP3, right after the image) has no RUDOLFDATA, and the start-up finds none on the drive" "$([ "$(lbl ${L}p3)" != RUDOLFDATA ] && [ "$(startup_data)" = no ] && echo 1)" "label=$(lbl ${L}p3) startup=$(startup_data)"
ok "3. ...RUDOLFDATA, with what Install here wrote, went where the OLD partition 3 (Windows' C:, sector $OLDC) was" "$([ "${S% *}" = RUDOLFDATA ] && [ "$NEWP3" != "$OLDC" ] && echo 1)" "sb=[$S] newp3=$NEWP3"
fresh
o=$(inst $W/install-162.sh); restart
ok "4. 1.6.2's, nothing held: RUDOLFDATA is partition 3 (so only a held partition gives the Dell's drive)" "$(echo "$o" | grep -q '^rc=0$' && [ "$(lbl ${L}p3)" = RUDOLFDATA ] && [ "$(startup_data)" = yes ] && echo 1)" "$o"

# ---- the fixed install.sh
fresh; hold; blockdev --flushbufs $L; A=$(sha256sum < $W/disk.img)
o=$(inst $W/install.sh); blockdev --flushbufs $L
ok "5. now: an old partition held open: refused before anything is written (rc 4), said, the drive byte for byte as it was" "$(echo "$o" | grep -q '^rc=4$' && echo "$o" | grep -q 'is in use: a partition on it is still open' && echo "$o" | grep -q 'Nothing was changed' && ! echo "$o" | grep -q 'Step 1/5' && [ "$(sha256sum < $W/disk.img)" = "$A" ] && echo 1)" "$o"
D=$W/diag/install-${L##*/}.txt
ok "5b. ...what the kernel saw kept for the owner (its partitions, the table on the drive), and named" "$(grep -q "^${L##*/}p3 $((WIN_C * 2048)) " $D && grep -q 'in use: a partition on it is still open' $D && echo "$o" | grep -q "What the computer saw is kept in $D" && echo 1)" "$(cat $D 2>/dev/null | head -20)"
release
o=$(inst $W/install.sh); R=$(echo "$o" | grep -c '^rc=0$'); restart
ok "6. ...closed, Install here again: installed, checked on the drive itself; the start-up finds RUDOLFDATA as partition 3" "$([ $R = 1 ] && echo "$o" | grep -q '^Checked: .*is RUDOLFDATA, where the partition table puts it' && echo "$o" | grep -q 'Rudolf OS is installed on' && [ "$(lbl ${L}p3)" = RUDOLFDATA ] && [ "$(startup_data)" = yes ] && echo 1)" "$o"
ok "7. ...and nothing was made where the old partition 3 was" "$(S=$(sb $L $OLDC); [ -z "$S" ] && echo 1)" "$(sb $L $OLDC)"
# (on a real kernel the old view only stays while a partition is held: udev re-reads a drive's table itself whenever a writer
#  closes it, so there the "silent" re-read is played with a partition held open, as the Dell's was)
fresh; : > $W/silent; [ -n "$REAL" ] && exec 7<${L}p1
o=$(inst $W/install.sh); restart
ok "8. a re-read that reports success but keeps the old partitions: not installed (rc 6), why said, mke2fs never run on the old partition 3" "$(echo "$o" | grep -q '^rc=6$' && echo "$o" | grep -q 'was NOT installed on .*the kernel still has the old partition' && ! echo "$o" | grep -q 'Step 4/5' && [ -z "$(sb $L $OLDC)" ] && echo 1)" "$o"
ok "9. ...the drive's start cleared: no Rudolf OS image, no table on it, so no start takes it for an installed Rudolf OS" "$([ "$(dd if=$L bs=1M count=1 2>/dev/null | tr -d '\000' | wc -c)" = 0 ] && ! blkid -p $L 2>/dev/null | grep -q iso9660 && echo 1)" "$(blkid -p $L)"
fresh; : > $W/nop3
o=$(inst $W/install.sh)
ok "10. partition 3 never appears: not installed (rc 6), said, after a few seconds' wait (never the old '[ -b ]' alone)" "$(echo "$o" | grep -q '^rc=6$' && echo "$o" | grep -q 'partition 3 did not appear' && echo 1)" "$o"
fresh; echo ${L}p3 > $W/lose
o=$(inst $W/install.sh); rm -f $W/lose
ok "10b. the copy done, but RUDOLFDATA's start never reached the drive: the check on the drive itself finds it; not installed (rc 10), the start cleared" "$(echo "$o" | grep -q '^rc=10$' && echo "$o" | grep -q 'was NOT installed on .*the check after the copy found where the table puts partition 3 there is no RUDOLFDATA' && ! echo "$o" | grep -q 'Rudolf OS is installed' && [ "$(dd if=$L bs=1M count=1 2>/dev/null | tr -d '\000' | wc -c)" = 0 ] && echo 1)" "$o"

# ---- the final check (layout_verify), on a file: the drive as the next start will see it
python3 -I - $W/v.img <<'X'
import sys, struct
f = open(sys.argv[1], 'wb'); f.truncate(64 << 20)
e = lambda t, a, n: struct.pack('<B3sB3sII', 0, b'\0\0\0', t, b'\0\0\0', a, n)
f.write(b'\0' * 440 + b'\x11\x22\x33\x44' + b'\0\0' + bytes(16) + e(0xef, 64, 2048) + e(0x83, 4096, 100000) + bytes(16) + b'\x55\xaa')
X
mke2fs -q -F -t ext4 -L RUDOLFDATA -U 0a0b0c0d-0e0f-1011-1213-141516171819 -E offset=$((4096 * 512)) $W/v.img 40M 2>/dev/null
mkdir -p $W/sys/class/block/v.img3; echo 4096 > $W/sys/class/block/v.img3/start
V() { RUDOLF_SYS=$W/sys sh -c ". $LIB/layout.sh; layout_verify $W/v.img 4096 100000 ${1:-0a0b0c0d0e0f10111213141516171819} && echo ok || echo \"no: \$LAYOUT_WHY\"" 2>&1; }
o1=$(V); o2=$(V ffffffffffffffffffffffffffffffff); mke2fs -q -F -t ext4 -L OTHER -E offset=$((4096 * 512)) $W/v.img 40M 2>/dev/null; o3=$(V)
printf '\x00\x10\x00\x00' | dd of=$W/v.img bs=1 seek=486 conv=notrunc 2>/dev/null; o4=$(V)
ok "11. the final check: RUDOLFDATA where entry 3 puts it, the one just filled: ok; another file system, another label, or entry 3 moved: refused, said" "$([ "$o1" = ok ] && echo "$o2" | grep -q 'not the one just filled' && echo "$o3" | grep -q 'no RUDOLFDATA file system (an ext4 one labelled OTHER)' && echo "$o4" | grep -q "third entry is not RUDOLFDATA's" && echo 1)" "[$o1] [$o2] [$o3] [$o4]"
mkdir -p $W/sys/block/sdz/sdz3/holders/dm-0; : > $W/sys/block/sdz/sdz3/partition
o=$(RUDOLF_SYS=$W/sys sh -c ". $LIB/layout.sh; layout_free /dev/sdz && echo free || echo \"no: \$LAYOUT_WHY\"")
ok "12. a partition opened as an encrypted volume (BitLocker, Bring your files): refused before anything is written, named" "$(echo "$o" | grep -q 'no: sdz3 is in use by dm-0' && echo 1)" "$o"

# ---- names, and errors swallowed
o=$(sh -c ". $LIB/layout.sh; for d in /dev/sda /dev/nvme0n1 /dev/mmcblk0 /dev/loop3 /dev/vdb; do layout_part3 \$d; done" | tr '\n' ' ')
s=$(sh -c "$(awk '/^part3\(\) \{/' "$IN"); for d in /dev/sda /dev/nvme0n1 /dev/mmcblk0 /dev/loop3 /dev/vdb; do part3 \$d; done" | tr '\n' ' ')
ok "13. SATA, NVMe, memory card, loop and virtual drives: Install here's partition 3 is the one the start-up opens (no naming difference)" "$([ "$o" = "/dev/sda3 /dev/nvme0n1p3 /dev/mmcblk0p3 /dev/loop3p3 /dev/vdb3 " ] && [ "$o" = "$s" ] && echo 1)" "[$o] [$s]"
IS=$LIB/install.sh
ok "14. install.sh: no re-read whose failure is let through, and its checks in order (free, table, re-read, mke2fs, final check, installed)" "$(! grep -q 'rereadpt.*|| true' $IS && l() { grep -n "$1" $IS | head -1 | cut -d: -f1; } && [ "$(l '^layout_free')" -lt "$(l 'Step 1/5')" ] && [ "$(l '^layout_reread')" -lt "$(l '^mke2fs')" ] && [ "$(l '^layout_verify')" -lt "$(l 'Rudolf OS is installed on')" ] && echo 1)"
ok "15. keepfiles.sh: mke2fs's failure is said (its '||' had slipped into a comment)" "$(grep -q '^	mke2fs .*"\$P" || { echo "Could not create the file system."; exit 4; }' $LIB/keepfiles.sh && echo 1)"

echo "$((N - F))/$N passed"; [ $F = 0 ]
