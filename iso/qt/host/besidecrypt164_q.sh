#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, items 1 and 3): Rudolf OS installed beside another system with RUDOLFDATA encrypted, then
# grown while it runs, on a real device mapper, in QEMU: a small guest (this host's kernel with dm-crypt, loop, FAT and ISO 9660;
# BusyBox, dash, cryptsetup and e2fsprogs with their libraries; drives-home built as the release builds it; rudolf-unlock static
# as in the initramfs; the scripts as they are) with a 6 GiB drive laid out as Windows lays one out, room made in Disk
# Management, and the release stood in for (a boot image made by the release's own writer, mkimage.py; a system of made-up
# layers), as besideinst163_t.sh stands it in.
#   1. install.sh beside --encrypt refuses a short passphrase, the drive untouched;
#   2. install.sh beside --encrypt --size 1 installs: Windows' four partitions as they were (their bytes), RUDOLFBOOT a FAT with
#      the start-up files, unencrypted, RUDOLFMEDIA the boot image, RUDOLFDATA (7, a Linux partition) a LUKS2 volume labelled RUDOLFDATA, keyslots 0
#      and 1, no mapping left; the recovery key only in /run/rudolf/install/recovery-key (0600), in none of the output;
#   3. the installer's last page: crypt-test-recovery vda7 takes the recovery key, not the passphrase;
#   4. the start-up's own helpers (luks_of, from initramfs/init) find vda7 from the boot image's partition (RUDOLFMEDIA), and
#      rudolf-unlock takes the passphrase for it; Windows' partitions are not taken for it;
#   5. opened (as the start-up maps it: the key in the kernel's keyring), the file system inside holds the release's system and
#      the record of RUDOLFDATA's own GPT partition GUID;
#   6. the running system on it (/etc/rudolf/persist the mapping, persist-raw vda7): grow.sh plan says it is encrypted and how much
#      it can grow;
#   7. grow.sh apply without a key refused (2), with a wrong key refused (3): the table, the volume and the file system unchanged;
#   8. grow.sh apply 1 with the passphrase: the table's entry, the kernel, the volume (crypt-resize) and the file system online,
#      each the next one's size; the file there, /persist mounted throughout; Windows' partitions as they were;
#   9. a stop after the kernel was told (8): the volume closed and opened again as the next start opens it (its mapping fills
#      the partition), and grow.sh finish grows the file system into it;
#  10. apply max with the recovery key typed without its dashes: into all the free space after it; then the plan says it
#      cannot grow; the drive's table checks whole; the newest passphrase still opens it after a close.
# Needs: qemu-system-x86_64, a kernel in /boot with its modules (dm-crypt, loop, vfat, isofs), busybox (static), dash,
# cryptsetup, e2fsprogs, gcc, python3, cpio, zstd (modules kept compressed). Slow without KVM (10 to 20 minutes: each key is a
# real Argon2id).   sh besidecrypt164_q.sh
for t in qemu-system-x86_64 gcc cryptsetup mke2fs python3 cpio dash blkid mountpoint; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
BB=$(command -v busybox); [ -n "$BB" ] && file -L "$BB" 2>/dev/null | grep -q 'statically linked' || BB=/bin/busybox
[ -x "$BB" ] || { echo "SKIP: needs a static busybox"; exit 0; }
KV=${KV:-$(ls /lib/modules 2>/dev/null | sort -V | tail -1)}; KERN=${KERN:-/boot/vmlinuz-$KV}
[ -r "$KERN" ] || { echo "SKIP: no readable kernel ($KERN)"; exit 0; }
DMC=$(modinfo -k "$KV" -F filename dm-crypt 2>/dev/null | head -1)
[ -n "$DMC" ] || { echo "SKIP: no dm-crypt for $KV"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys; LIB=$SYS/root/usr/lib/rudolf
W=$(mktemp -d /tmp/bc164q.XXXXXX); trap '[ -n "$KEEP" ] || rm -rf $W' EXIT   # (KEEP=1: the guest's console kept)
R=$W/root; mkdir -p $R/bin $R/sbin $R/lib $R/lib64 $R/usr/lib/rudolf/root $R/usr/bin $R/proc $R/sys $R/dev $R/run $R/persist $R/tmp $R/mods $R/etc/rudolf $R/t/lib $R/t/efi/efivars $R/t/m $R/t/sdl
. $ISO/systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -Wno-format-truncation -Wno-misleading-indentation -Wno-unused-result -o $R/usr/lib/rudolf/root/drives-home $SYS/rudolf-drives-home.c -Wl,-Bstatic -lz -Wl,-Bdynamic 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build"; exit 1; }
gcc -O2 $HARD_STATIC -o $R/bin/rudolf-unlock $SYS/rudolf-unlock.c -lpthread 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (rudolf-unlock)"; exit 1; }
gcc -O2 -static -o $R/usr/bin/rudolf-gptadd $SYS/rudolf-gptadd.c && gcc -O2 -static -o $R/usr/bin/rudolf-gpt $SYS/rudolf-gpt.c || { echo "FAIL build (gpt)"; exit 1; }
cp "$BB" $R/bin/busybox
for a in mount umount mkdir cat echo grep sed awk tr cut head tail ls rm cp sync poweroff insmod sleep printf wc test seq dd blockdev df stat od sha256sum \
	mdev basename date cmp find chown chmod env cpio readlink touch mv tee id ln uname true false expr dirname sort uniq xargs \
	mkdosfs diff du timeout losetup mktemp; do ln -sf busybox $R/bin/$a; done
printf '#!/bin/sh\nexec busybox mkdosfs "$@"\n' > $R/sbin/mkfs.vfat; chmod 755 $R/sbin/mkfs.vfat   # (BusyBox's, as mkfs.vfat)
# (util-linux's blkid and mountpoint, as the base layer has them: BusyBox here may be built without them)
for p in $(command -v cryptsetup) $(command -v mke2fs) $(command -v tune2fs) $(command -v resize2fs) $(command -v dash) $(command -v blkid) $(command -v mountpoint) $R/usr/lib/rudolf/root/drives-home; do
	case $p in $R/*) ;; *) mkdir -p $R$(dirname $p); cp $p $R$p;; esac
	ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
done
cp $(command -v dash) $R/bin/dash
# (the scripts' /bin/sh is dash, as on many systems: BusyBox's own shell would take its mke2fs applet before e2fsprogs')
ln -sf dash $R/bin/sh
ln -sf $(command -v mke2fs) $R/sbin/mkfs.ext4 2>/dev/null
for l in $(ldconfig -p 2>/dev/null | awk '/libgcc_s.so.1 .*x86-64/{print $NF}' | head -1); do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
MI=0
addmod() { f=$(modinfo -k "$KV" -F filename "$1" 2>/dev/null | head -1); case $f in /*) ;; *) return 0;; esac
	[ -e "$R/mods/.$1" ] && return 0; : > "$R/mods/.$1"
	for d in $(modinfo -k "$KV" -F depends "$1" | tr , ' '); do addmod "$d"; done
	MI=$((MI + 1)); o=$R/mods/$(printf %02d $MI)-$1.ko
	case $f in *.zst) zstd -qdc "$f" > "$o";; *.xz) xz -dc "$f" > "$o";; *.gz) gzip -dc "$f" > "$o";; *) cp "$f" "$o";; esac; }
for m in virtio_pci virtio_blk dm-mod dm-crypt loop isofs fat vfat nls_cp437 nls_iso8859-1 nls_utf8; do addmod $m; done
# ---- the scripts as they are (devplug and the health log played: their own tests are elsewhere)
for f in install.sh beside.sh besideinst.sh oscopy.sh grow.sh; do cp $LIB/$f $R/t/lib/; done
printf '#!/bin/sh\nexit 0\n' > $R/usr/lib/rudolf/devplug; chmod 755 $R/t/lib/* $R/usr/lib/rudolf/devplug
# the start-up's own helpers, from initramfs/init as they are
awk '/^lbl\(\) \{/{f=1} f&&/^find_media\(\) \{/{exit} f{print}' "$ISO/initramfs/init" > $R/t/init-helpers.sh
# ---- the release, stood in for (as besideinst163_t.sh): its boot image (boot files only) and its system
mkdir -p $W/T/BOOT $W/T/EFI $W/T/RUDOLF $R/t/rel
python3 -I - "$ISO/mkimage.py" $W <<'X'
import sys, importlib.util
s = importlib.util.spec_from_file_location('mk', sys.argv[1]); mk = importlib.util.module_from_spec(s); s.loader.exec_module(mk)
w = sys.argv[2]; m = bytearray(440); m[100:104] = b'RBMB'; open(w + '/mbr.bin', 'wb').write(m)
b = bytearray(2048); b[100:104] = b'RBTB'; open(w + '/T/BOOT/RBOOT.BIN', 'wb').write(b)
open(w + '/T/BOOT/VMLINUZ', 'wb').write(b'kernel of release 7' * 300)
for n, x in [('shim', b'S' * 9000), ('mm', b'M' * 5000), ('grub', b'G' * 3000), ('start', b'R' * 20000), ('rec', b'C' * 20000), ('cer', b'cert'), ('conf', b'title Start Rudolf OS\nefi /EFI/rudolf/rudolf.efi\n')]: open(w + '/' + n, 'wb').write(x)
mk.fat_image(w + '/T/EFI/EFIBOOT.IMG', [[w + '/shim', 'EFI/BOOT/BOOTX64.EFI'], [w + '/mm', 'EFI/BOOT/mmx64.efi'], [w + '/grub', 'EFI/BOOT/grubx64.efi'], [w + '/start', 'EFI/rudolf/rudolf.efi'], [w + '/rec', 'EFI/rudolf/recovery.efi'], [w + '/cer', 'EFI/rudolf/rudolf.cer'], [w + '/conf', 'loader/entries/rudolf-start.conf']])
open(w + '/T/RUDOLF/ID', 'w').write('x164\n'); open(w + '/T/RUDOLF/BOOTONLY', 'w').write('')
mk.fat_image(w + '/wesp.img', [[w + '/shim', 'EFI/Microsoft/Boot/bootmgfw.efi'], [w + '/shim', 'EFI/Boot/bootx64.efi']])   # (Windows' own EFI system partition)
X
python3 -I "$ISO/mkimage.py" iso $R/t/rel/boot.iso $W/T --mbr $W/mbr.bin --boot BOOT/RBOOT.BIN --kernel BOOT/VMLINUZ --efi EFI/EFIBOOT.IMG >/dev/null || { echo "FAIL the boot image"; exit 1; }
cp $W/T/EFI/EFIBOOT.IMG $R/t/efiboot.img
mkdir -p $R/t/rel/os/system/a; for l in vmlinuz base.sfs chromium.sfs modules.sfs desktop.sfs; do head -c 300000 /dev/urandom > $R/t/rel/os/system/a/$l; done
printf 'serial 7\nversion 1.6.4\n' > $R/t/rel/os/system/a/RELEASE; echo 1 > $R/t/rel/os/system/a/complete; echo good=a > $R/t/rel/os/system/state; echo url=https://example.invalid/stable > $R/t/rel/os/update.conf
cat > $R/t/fetch <<'X'
#!/bin/sh
cp -a /t/rel/. "$2/"; echo "$1" > "$2/source"; echo '{"ok":true,"serial":7,"version":"1.6.4","key":"official","fpr":"x"}'
X
chmod 755 $R/t/fetch
# ---- the drive: Windows' four partitions with something in each, 4 GiB, room made (the free area between Windows and its recovery)
python3 -I "$HERE/fixtures/mkgpt.py" $W/d.img 6144 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:5900:100:Recovery
python3 -I - $W/d.img <<'X'
import sys, random
f = open(sys.argv[1], 'r+b'); r = random.Random(7)
for a, n in [(1, 100), (101, 16), (117, 300), (5900, 100)]:
    f.seek(a << 20); f.write(bytes(r.getrandbits(8) for _ in range(65536)) * (n * 16))
X
dd if=$W/wesp.img of=$W/d.img bs=1M seek=1 conv=notrunc status=none
cat > $R/init <<'INIT'
#!/bin/sh
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev; mount -t tmpfs run /run; mount -t tmpfs tmp /tmp
mkdir -p /dev/mapper; for m in /mods/*.ko; do [ -f "$m" ] && insmod "$m" 2>/dev/null; done
DH=/usr/lib/rudolf/root/drives-home; PW='correct horse battery'
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3" | head -c 6000; echo; F=$((F+1)); fi; }
i=0; while [ ! -b /dev/vda4 ] && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done; echo
ok "0. the guest: Windows' four partitions, the device mapper, loop devices" "$([ -b /dev/vda4 ] && [ -e /dev/mapper/control ] && grep -qw vfat /proc/filesystems && grep -qw iso9660 /proc/filesystems && echo 1)" "$(ls /dev/vd* /dev/mapper 2>&1 | tr '\n' ' ') $(cat /proc/filesystems | tr '\n' ' ')"
wsum() { for n in 1 2 3 4; do dd if=/dev/vda$n bs=1M count=16 2>/dev/null | sha256sum | cut -c1-12; done | tr '\n' ' '; }
tbl() { rudolf-gpt list /dev/vda 1 | awk '$1=="part"'; }
S0=$(wsum); T0=$(tbl)
export RUDOLF_LIB=/t/lib BESIDE_LIB=/t/lib BESIDE_FETCH=/t/fetch BESIDE_RECFETCH=true BESIDE_VERIFY=true BESIDE_SDL=/t/sdl BESIDE_URL=https://example.invalid/stable \
	BESIDE_MNT=/t/m BESIDE_NOEFI=1 BESIDE_EFI=/t/efi BESIDE_MEDIA=/dev/sdz BESIDE_BOOTIMG=/t/efiboot.img BESIDE_MIN_MIB=256 BESIDE_BOOT_MIB=64 BESIDE_MEDIA_MIB=32 \
	BF_FORCE_POWER=1 RUDOLF_CRYPT=$DH
o=$(printf '%s\n' short | dash /t/lib/install.sh beside --encrypt /dev/vda --size 1 2>&1; echo "rc=$?")
ok "1. install.sh beside --encrypt: a passphrase under 8 characters refused (2), the drive untouched" "$(echo "$o" | grep -q 'too short' && echo "$o" | grep -q 'rc=2$' && [ "$(tbl)" = "$T0" ] && [ "$(wsum)" = "$S0" ] && echo 1)" "$o"
o=$(printf '%s\n' "$PW" | dash /t/lib/install.sh beside --encrypt /dev/vda --size 1 2>&1; echo "rc=$?")
RK=$(cat /run/rudolf/install/recovery-key 2>/dev/null); P=$(tbl | awk '{print $2, $5, $6}' | tr '\n' ';')
ok "2. installed beside Windows, encrypted: Windows' four partitions as they were, then RUDOLFBOOT (5), RUDOLFMEDIA (6), RUDOLFDATA (7)" "$(echo "$o" | grep -q 'rc=0$' && echo "$o" | grep -q 'Rudolf OS is installed beside the other systems' && echo "$o" | grep -q 'RUDOLFDATA (partition 7) is encrypted' && [ "$P" = "1 esp EFI_system_partition;2 msr Microsoft_reserved_partition;3 data Basic_data_partition;4 winrecovery Recovery;5 esp RUDOLFBOOT;6 linux RUDOLFMEDIA;7 linux RUDOLFDATA;" ] && [ "$(wsum)" = "$S0" ] && echo 1)" "$o / $P"
ok "3. RUDOLFDATA a LUKS2 volume labelled RUDOLFDATA, keyslots 0 and 1; RUDOLFBOOT a FAT (unencrypted: the firmware reads it), RUDOLFMEDIA the boot image; no mapping left open" "$(cryptsetup luksDump /dev/vda7 | grep -q '^Label:[[:space:]]*RUDOLFDATA' && [ "$(cryptsetup luksDump /dev/vda7 | grep -Ec '^  [01]: luks2')" = 2 ] && blkid /dev/vda5 | grep -q 'TYPE="vfat"' && blkid /dev/vda6 | grep -q 'TYPE="iso9660"' && [ -z "$(ls /dev/mapper | grep -v control)" ] && echo 1)" "$(blkid /dev/vda5 /dev/vda6 /dev/vda7) / $(ls /dev/mapper)"
ok "4. the recovery key (8 groups of 6) only in /run/rudolf/install/recovery-key (0600), in none of the install's output" "$(echo "$RK" | grep -Eq '^[0-9]{6}(-[0-9]{6}){7}$' && [ "$(stat -c %a /run/rudolf/install/recovery-key)" = 600 ] && ! echo "$o" | grep -q "$RK" && ! echo "$o" | grep -q "$(echo $RK | tr -d -)" && ! echo "$o" | grep -q "$PW" && echo 1)" "[$RK]"
r1=$(printf '%s\n' "$PW" | $DH crypt-test-recovery vda7; echo "rc=$?"); r2=$(printf '%s\n' "$RK" | $DH crypt-test-recovery vda7; echo "rc=$?")
ok "5. the installer's last page: crypt-test-recovery vda7 takes the recovery key (0), not the passphrase (3); the kept copy removed" "$(echo "$r1" | grep -q 'rc=3' && echo "$r2" | grep -q 'rc=0' && [ ! -e /run/rudolf/install/recovery-key ] && echo 1)" "$r1 / $r2"
. /t/init-helpers.sh
q=$(luks_of /dev/vda6); t=$(printf '%s\n' "$PW" | rudolf-unlock test "$q" 2>&1); n=0; for x in 1 2 3 4 5 6; do rudolf-unlock probe /dev/vda$x >/dev/null 2>&1 && n=$((n + 1)); done
ok "6. the start-up: luks_of from the boot image's partition (vda6) finds vda7; rudolf-unlock takes the passphrase for it; no other partition is taken for it" "$([ "$q" = /dev/vda7 ] && echo "$t" | grep -q 'slot 0' && [ $n = 0 ] && echo 1)" "$q / $t / $n"
G7=$(od -An -tx1 -j $((1024 + 6 * 128 + 16)) -N16 /dev/vda | tr -s ' \n' ' ' | awk '{printf "%s%s%s%s-%s%s-%s%s-%s%s-%s%s%s%s%s%s\n", $4,$3,$2,$1,$6,$5,$8,$7,$9,$10,$11,$12,$13,$14,$15,$16}' | tr a-f A-F)
printf '%s' "$PW" | cryptsetup open --key-file=- /dev/vda7 rudolfdata 2>/tmp/e; mount -t ext4 /dev/mapper/rudolfdata /persist 2>>/tmp/e
ok "7. opened, its key in the kernel's keyring: the release's system inside, slot a complete, and the record of RUDOLFDATA's own GPT partition GUID" "$([ -e /persist/os/system/a/complete ] && cmp -s /persist/os/system/a/base.sfs /t/rel/os/system/a/base.sfs && [ -n "$(cat /persist/etc/rudolfdata.guid)" ] && [ "$(cat /persist/etc/rudolfdata.guid)" = "$G7" ] && cryptsetup status rudolfdata | grep -q 'key location:[[:space:]]*keyring' && echo 1)" "$(cat /tmp/e) / $(cat /persist/etc/rudolfdata.guid 2>&1) / $G7"
r=$(printf '%s\n' "$RK" | $DH crypt-test-recovery; echo "rc=$?")
ok "7b. the running system's helper finds that volume by the record and the drive's table (Check the recovery key: 0)" "$(echo "$r" | grep -q 'rc=0' && echo 1)" "$r"
echo "my file" > /persist/keep.txt; sync
# ---- the running system on it
echo /dev/mapper/rudolfdata > /etc/rudolf/persist; echo /dev/vda7 > /etc/rudolf/persist-raw; export GROW_NOHEALTH=1
GR() { dash /t/lib/grow.sh "$@" 2>&1; echo "rc=$?"; }
psz() { echo $(( $(cat /sys/class/block/vda7/size) / 2048 )); }
msz() { echo $(( $(blockdev --getsize64 /dev/mapper/rudolfdata) / 1048576 )); }
fsz() { tune2fs -l /dev/mapper/rudolfdata 2>/dev/null | awk -F: '/^Block count/{c=$2+0} /^Block size/{z=$2+0} END{print int(c*z/1048576)}'; }
o=$(GR plan)
ok "8. grow.sh plan: RUDOLFDATA (partition 7, encrypted) is 1.0 GB, free space right after it, the key asked for" "$(echo "$o" | grep -q 'partition 7 of /dev/vda, encrypted) is 1.0 GB' && echo "$o" | grep -q 'Rudolf OS can grow by up to 4 GB' && echo "$o" | grep -q 'passphrase or the recovery key is asked' && echo "$o" | grep -q 'rc=0$' && echo 1)" "$o"
p0=$(psz); m0=$(msz); f0=$(fsz); T1=$(tbl)
o1=$(GR apply 1 </dev/null); o2=$(printf '%s\n' 'not the passphrase' | GR apply 1)
ok "9. apply without a key refused (2), with a wrong one refused (3): the table, the volume and the file system unchanged" "$(echo "$o1" | grep -q 'rc=2$' && echo "$o2" | grep -q 'rc=3$' && echo "$o2" | grep -q 'does not open' && [ "$(tbl)" = "$T1" ] && [ "$(psz) $(msz) $(fsz)" = "$p0 $m0 $f0" ] && echo 1)" "$o1 / $o2 / $(psz) $(msz) $(fsz) vs $p0 $m0 $f0"
o=$(printf '%s\n' "$PW" | GR apply 1); p1=$(psz); m1=$(msz); f1=$(fsz)
ok "10. apply 1 with the passphrase, online: the partition 1 GiB larger, the volume its partition less its header, the file system grown into it; the file there, /persist mounted throughout; Windows as it was" "$(echo "$o" | grep -q 'rc=0$' && [ $p1 = $((p0 + 1024)) ] && [ $m1 = $((m0 + 1024)) ] && [ $f1 -ge $((m1 - 16)) ] && [ "$(cat /persist/keep.txt)" = 'my file' ] && mountpoint -q /persist && [ "$(wsum)" = "$S0" ] && echo 1)" "$o / $p0 $m0 $f0 -> $p1 $m1 $f1"
RKN=$(echo "$RK" | tr -d -)
o=$(printf '%s\n' "$RKN" | GROW_STOP=kernel GR apply 1); p2=$(psz); m2=$(msz)
umount /persist && cryptsetup close rudolfdata && printf '%s' "$PW" | cryptsetup open --key-file=- /dev/vda7 rudolfdata && mount -t ext4 /dev/mapper/rudolfdata /persist; m3=$(msz)
o2=$(GR finish); f3=$(fsz)
ok "11. a stop after the kernel was told (8): the next start's mapping fills the partition, and finish grows the file system into it" "$(echo "$o" | grep -q 'rc=8$' && [ $p2 = $((p1 + 1024)) ] && [ $m2 = $m1 ] && [ $m3 = $((m1 + 1024)) ] && echo "$o2" | grep -q 'rc=0$' && [ $f3 -ge $((m3 - 16)) ] && [ "$(cat /persist/keep.txt)" = 'my file' ] && echo 1)" "$o / $o2 / $p2 $m2 $m3 $f3"
o=$(printf '%s\n' "$RKN" | GR apply max); p4=$(psz); m4=$(msz); f4=$(fsz); o2=$(GR plan)
ok "12. apply max with the recovery key typed without its dashes: into all the free space after it (up to Windows' recovery partition); then the plan says it cannot grow" "$(echo "$o" | grep -q 'rc=0$' && [ $p4 -gt $p2 ] && [ $f4 -ge $((m4 - 16)) ] && echo "$o2" | grep -q 'cannot grow now' && echo "$o2" | grep -q 'rc=5$' && [ "$(wsum)" = "$S0" ] && ! rudolf-gpt list /dev/vda 1 | grep -q '^bad' && [ "$(rudolf-gpt list /dev/vda 1 | awk '$1=="part" && $2==4 {print $3}')" = $((5900 * 2048)) ] && echo 1)" "$o / $o2 / $p4 $m4 $f4"
umount /persist && cryptsetup close rudolfdata; t=$(printf '%s\n' "$PW" | rudolf-unlock test /dev/vda7 2>&1)
ok "13. closed: the passphrase still opens it (slot 0), as the start-up will ask for it" "$(echo "$t" | grep -q 'slot 0' && echo 1)" "$t"
echo "RESULT $((N-F))/$N"
sync; poweroff -f
INIT
chmod 755 $R/init
(cd $R && find . | cpio -o -H newc 2>/dev/null | gzip -1) > $W/initrd.gz
ACC=tcg; [ -w /dev/kvm ] && ACC=kvm
timeout ${QTIMEOUT:-2400} qemu-system-x86_64 -machine q35,accel=$ACC -cpu max -m ${QMEM:-2048} -smp 2 -nographic -no-reboot \
	-kernel $KERN -initrd $W/initrd.gz -append "console=ttyS0 panic=-1 quiet rdinit=/init" \
	-drive file=$W/d.img,format=raw,if=virtio > $W/console.txt 2>&1
grep -E '^(PASS|FAIL|NOTE|RESULT)' $W/console.txt | tr -d '\r'
grep -q '^RESULT' $W/console.txt || { echo "FAIL the guest did not finish:"; tail -30 $W/console.txt; exit 1; }
R2=$(grep '^RESULT' $W/console.txt | tr -d '\r'); [ "$(echo $R2 | awk '{split($2,a,"/"); print (a[1]==a[2])}')" = 1 ]
