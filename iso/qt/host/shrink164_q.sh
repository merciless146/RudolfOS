#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Make Rudolf OS smaller, from Recovery mode, end to end in QEMU, on a real device mapper:
# a small guest (this host's kernel with dm-crypt, dm-verity and overlayfs; BusyBox static as the start-up's; the real rudolf-verity
# built as the start-up builds it, and a throwaway release key) runs the start-up's own lines (iso/initramfs/init, from SHQ= to the
# normal start's drop of a request, as they are) against two drives laid out as Windows lays one out with Rudolf OS beside it
# (RUDOLFDATA 20 GiB, sparse): vda's plain, vdb's encrypted (LUKS2, its volume's size "the whole partition", opened as the start-up
# opens it). The system's base layer is a real squashfs with its dm-verity tree and a release list signed by that key, kept on
# RUDOLFDATA in slot a as an installed system keeps it, holding BusyBox, e2fsprogs, cryptsetup, rudolf-gpt, rudolf-gptadd and
# shrink.sh as they are:
#   1. a request in Recovery mode (17 GB): the base layer copied into memory and checked, RUDOLFDATA unmounted, shrink.sh run in
#      that root; the start ends in a restart; os/shrink.result "done", the request gone; the table's entry ends 17 GiB after its
#      start, the file system fills it, checks clean, every file there; Windows' partitions and the rest of the drive as they were;
#   2. the same on the encrypted drive: after it, the volume opened again as the next start opens it is 17 GiB less its header, the
#      file system fills it, checks clean, every file there;
#   3. a base layer that does not pass its check (a byte changed after its list was signed): its tools are never used, the request
#      is taken away, "no", the drive unchanged, and the start still ends in a restart (its checked device would stand in the way);
#   4. a normal start (not Recovery mode) drops a request: "no", nothing changed, no restart;
#   5. a request for a size the files no longer leave room for (they use about 14 GB: at least 17 GB): "no", nothing changed.
# Needs: qemu-system-x86_64, a kernel with dm-crypt, dm-verity and overlayfs (a Rudolf OS release's vmlinuz: KERN=FILE NOMODS=1;
# or one in /boot with its modules), busybox (static), dash, cryptsetup, dmsetup, e2fsprogs, mksquashfs, gcc, python3 with
# cryptography, cpio, zstd.   KERN=vmlinuz NOMODS=1 sh shrink164_q.sh
for t in qemu-system-x86_64 gcc dash cryptsetup dmsetup fallocate mke2fs e2fsck resize2fs python3 cpio mksquashfs; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
python3 -c 'import cryptography' 2>/dev/null || { echo "SKIP: needs python3's cryptography"; exit 0; }
BB=$(command -v busybox); [ -n "$BB" ] && file -L "$BB" 2>/dev/null | grep -q 'statically linked' || BB=/bin/busybox
[ -x "$BB" ] || { echo "SKIP: needs a static busybox"; exit 0; }
KV=${KV:-$(ls /lib/modules 2>/dev/null | sort -V | tail -1)}; KERN=${KERN:-/boot/vmlinuz-$KV}   # (or KERN=… NOMODS=1: below)
[ -r "$KERN" ] || { echo "SKIP: no readable kernel ($KERN)"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys; LIB=$SYS/root/usr/lib/rudolf
W=$(mktemp -d /tmp/sh164q.XXXXXX); trap '[ -n "$KEEP" ] || rm -rf $W' EXIT   # (KEEP=1: the guest's console kept)
R=$W/root; B=$W/base
mkdir -p $R/bin $R/sbin $R/proc $R/sys $R/dev $R/run $R/tmp $R/mnt/persist $R/mnt/media $R/mods $R/etc $R/t
. $ISO/systools/hardflags.sh 2>/dev/null
gcc -O2 ${HARD_STATIC:--static} -o $R/bin/rudolf-verity $SYS/rudolf-verity.c 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (rudolf-verity)"; exit 1; }
# ---- the start-up's side: BusyBox's applets, as the initramfs has them (cryptsetup only to make and open the test's volume)
cp "$BB" $R/bin/busybox; for a in $("$BB" --list); do [ -e $R/bin/$a ] || ln -s busybox $R/bin/$a; done
copyto() { r=$1; shift; for p in "$@"; do mkdir -p $r$(dirname $p); cp -L $p $r$p
	ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $r$(dirname $l); cp -L $l $r$l; done; done; }
copyto $R $(command -v cryptsetup) $(command -v mke2fs) $(command -v e2fsck) $(command -v tune2fs) $(command -v dmsetup) $(command -v fallocate)
for l in $(ldconfig -p 2>/dev/null | awk '/libgcc_s.so.1 .*x86-64/{print $NF}' | head -1); do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
MI=0
addmod() { f=$(modinfo -k "$KV" -F filename "$1" 2>/dev/null | head -1); case $f in /*) ;; *) return 0;; esac
	[ -e "$R/mods/.$1" ] && return 0; : > "$R/mods/.$1"
	for d in $(modinfo -k "$KV" -F depends "$1" | tr , ' '); do addmod "$d"; done
	MI=$((MI + 1)); o=$R/mods/$(printf %02d $MI)-$1.ko
	case $f in *.zst) zstd -qdc "$f" > "$o";; *.xz) xz -dc "$f" > "$o";; *.gz) gzip -dc "$f" > "$o";; *) cp "$f" "$o";; esac; }
# (KERN=a Rudolf OS release's vmlinuz with NOMODS=1: its own kernel, everything built in; Ubuntu 24.04's 6.8 refuses its own
#  dm-verity module, "File exists", so the check runs on the release's kernel where it can)
[ -n "$NOMODS" ] || for m in virtio_pci virtio_blk dm-mod dm-crypt dm-verity overlay squashfs loop; do addmod $m; done
# the start-up's own lines, as they are: its helpers, then the whole of Part 5 item 2's block
awk '/^say\(\) \{/ || /^note\(\) \{/ {print} /^keeplog\(\) \{/{f=1} f{print} f&&/^}/{f=0}' "$ISO/initramfs/init" > $R/t/init-part.sh
awk '/^praw\(\) \{/{print} /^umount_media\(\) \{/{print}' "$ISO/initramfs/init" >> $R/t/init-part.sh
sed -n '/^SHQ=\/mnt\/persist\/os\/shrink.request/,/^elif \[ -n "\$PERSIST" \] && \[ -e \$SHQ \]/p' "$ISO/initramfs/init" >> $R/t/init-part.sh
grep -q '^shrink_now() {' $R/t/init-part.sh && grep -q '^shrink_end() {' $R/t/init-part.sh && grep -q '^praw() {' $R/t/init-part.sh && grep -q '^keeplog() {' $R/t/init-part.sh || { echo "FAIL the start-up's lines could not be taken"; exit 1; }
# ---- the system's base layer: BusyBox, e2fsprogs, cryptsetup, the GPT programs and shrink.sh, as the release's base layer has them
mkdir -p $B/bin $B/usr/bin $B/usr/sbin $B/usr/lib/rudolf $B/dev $B/proc $B/sys $B/tmp $B/run $B/persist
cp "$BB" $B/bin/busybox; for a in $("$BB" --list); do [ -e $B/bin/$a ] || ln -s busybox $B/bin/$a; done
copyto $B $(command -v e2fsck) $(command -v resize2fs) $(command -v tune2fs) $(command -v cryptsetup) $(command -v dash)
# (its /bin/sh a shell that goes by PATH, as the release's BusyBox, built without FEATURE_SH_STANDALONE, does: Ubuntu's BusyBox
#  would take its own tune2fs applet before e2fsprogs')
cp $(command -v dash) $B/bin/dash; ln -sf dash $B/bin/sh
for x in e2fsck resize2fs tune2fs cryptsetup; do p=$(command -v $x); [ "$p" = /usr/sbin/$x ] || { mkdir -p $B/usr/sbin; ln -sf $p $B/usr/sbin/$x; }; done
gcc -O2 -static -o $B/usr/bin/rudolf-gptadd $SYS/rudolf-gptadd.c && gcc -O2 -static -o $B/usr/bin/rudolf-gpt $SYS/rudolf-gpt.c || { echo "FAIL build (gpt)"; exit 1; }
cp $LIB/shrink.sh $B/usr/lib/rudolf/shrink.sh; chmod 755 $B/usr/lib/rudolf/shrink.sh
mksquashfs $B $R/t/base.sfs -all-root -noappend -quiet -no-progress >/dev/null && python3 -I $ISO/systools/verity.py add $R/t/base.sfs base >/dev/null || { echo "FAIL the base layer"; exit 1; }
python3 -I - $W $R/t $ISO/systools/verity.py <<'X' || { echo "FAIL the release list"; exit 1; }
import sys, base64, subprocess
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization
w, t, v = sys.argv[1:]
k = Ed25519PrivateKey.generate(); pub = k.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
open(t + '/keys', 'w').write(base64.b64encode(pub).decode() + '\n')
info = subprocess.check_output(['python3', '-I', v, 'info', t + '/base.sfs', 'base']).decode().split()
m = 'rudolf-system 1\nserial 2026121300\nversion 1.6.4\nV\tbase\t%s\t%s\t%s\n' % (info[0], info[1], info[2])
open(t + '/manifest.txt', 'w').write(m); open(t + '/manifest.sig', 'wb').write(k.sign(m.encode()))
X
# ---- the drives: Windows' four partitions with something in each, Rudolf OS's three, RUDOLFDATA 20 GiB, then 8 GiB free
for d in vda vdb; do
	python3 -I "$HERE/fixtures/mkgpt.py" $W/$d.img 32768 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:417:50:Recovery \
		esp:1500:32:RUDOLFBOOT linux:1532:16:RUDOLFMEDIA rudolfdata:1548:20480:RUDOLFDATA
	python3 -I - $W/$d.img <<'X'
import sys, random
f = open(sys.argv[1], 'r+b'); r = random.Random(7)
for a, n in [(1, 100), (101, 16), (117, 300), (417, 50)]:
    f.seek(a << 20); f.write(bytes(r.getrandbits(8) for _ in range(65536)) * 16)
X
done
cat > $R/init <<'INIT'
#!/bin/sh
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev; mount -t tmpfs run /run
mkdir -p /dev/mapper; for m in /mods/*.ko; do [ -f "$m" ] && { insmod "$m" 2>/tmp/insmod.err || echo "NOTE insmod ${m##*/}: $(cat /tmp/insmod.err)"; }; done
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3" | head -c 6000; echo; F=$((F+1)); fi; }
i=0; while [ ! -b /dev/vdb7 ] && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done; echo
ok "0. the guest: both drives' partitions, the device mapper, overlayfs, squashfs" "$([ -b /dev/vda7 ] && [ -b /dev/vdb7 ] && [ -e /dev/mapper/control ] && grep -qw overlay /proc/filesystems && grep -qw squashfs /proc/filesystems && echo 1)" "$(ls /dev/vd* | tr '\n' ' ') $(cat /proc/filesystems | tr '\n' ' ')"
# the start-up's state as it is when it reaches the layers in Recovery mode: slot a, its signed list, the start-up's keys
. /t/init-part.sh 2>/dev/null
guidof() { od -An -tx1 -j $((1024 + 6 * 128 + 16)) -N16 $1 | tr -s ' \n' ' ' | awk '{printf "%s%s%s%s-%s%s-%s%s-%s%s-%s%s%s%s%s%s\n", $4,$3,$2,$1,$6,$5,$8,$7,$9,$10,$11,$12,$13,$14,$15,$16}' | tr a-f A-F; }
wsum() { for n in 1 2 3 4; do dd if=/dev/$1$n bs=1M count=16 2>/dev/null | sha256sum | cut -c1-12; done | tr '\n' ' '; }
tend() { od -An -tu8 -j $((1024 + 6 * 128 + 40)) -N8 /dev/$1 | tr -d ' '; }
fsb() { /usr/sbin/tune2fs -l $1 | awk -F: '/^Block count/{c=$2+0} /^Block size/{z=$2+0} END{print int(c*z/1048576)}'; }
sums() { (cd /mnt/persist && find home keep.txt -type f | sort | xargs sha256sum | sha256sum | cut -c1-16); }
# reboot and sleep played: the start ends where the start-up would restart
reboot() { echo REBOOT >> /tmp/rebooted; }; sleep() { :; }; fail() { echo "the start would stop here" >> /tmp/rebooted; exit 0; }
setup() {   # $1 the device the file system is on; files, the slot with its base layer, the record of the partition's GUID
	/usr/sbin/mke2fs -q -F -t ext4 -L RUDOLFDATA -E lazy_itable_init=1,nodiscard $1 && mount -t ext4 $1 /mnt/persist || return 1
	mkdir -p /mnt/persist/home/u /mnt/persist/os/system/a /mnt/persist/etc
	head -c 4000000 /dev/urandom > /mnt/persist/home/u/photo.jpg; echo "my file" > /mnt/persist/keep.txt
	fallocate -l 1G /mnt/persist/home/u/big.bin
	cp /t/base.sfs /t/manifest.txt /t/manifest.sig /mnt/persist/os/system/a/; echo 1 > /mnt/persist/os/system/a/complete
	sync; }
ask() { printf 'size=%s\nguid=%s\npart=7\nasked=x\n' $1 $2 > /mnt/persist/os/shrink.request; chmod 600 /mnt/persist/os/shrink.request; sync; }
go() {   # Recovery mode's start reaching the block (REC set) or a normal one ($1 = normal)
	rm -f /tmp/rebooted; cd /
	# (what an earlier run's restart would have cleared: its checked device and loop device, and its memory)
	umount /mnt/shk 2>/dev/null; dmsetup remove rudolf-base 2>/dev/null; losetup -D 2>/dev/null; umount /mnt/shk 2>/dev/null
	( SLOT=a; SYSD=/mnt/persist/os/system; MAN=$SYSD/a/manifest.txt; MSIG=$SYSD/a/manifest.sig; VKEYS=/t/keys; MEDIA=""; MLOOP=""
	  REC=1; [ "$1" = normal ] && REC=""; . /t/block.sh ) > /tmp/go.out 2>&1
	grep -q " /mnt/persist " /proc/mounts || mount -t ext4 $PERSIST /mnt/persist; }
sed -n '/^SHQ=/,$p' /t/init-part.sh > /t/block.sh
# ---- 1. the plain drive
export PERSIST=/dev/vda7 CRYPT_MAP= CRYPT_RAW=
setup /dev/vda7; G=$(guidof /dev/vda); S0=$(wsum vda); H0=$(sums); E0=$(tend vda); ask 17 $G
go; R=$(cat /mnt/persist/os/shrink.result 2>&1); E1=$(tend vda)
ok "1. Recovery mode with a request (17 GB): its base layer checked and used, RUDOLFDATA made smaller, the start restarts; done, the request gone" "$(grep -q REBOOT /tmp/rebooted 2>/dev/null && echo "$R" | grep -q '^done .*is 17 GB now' && [ ! -e /mnt/persist/os/shrink.request ] && echo 1)" "$R / $(tail -15 /tmp/go.out)"
ok "2. ...the table's entry ends 17 GiB after its start, the file system fills it, every file there; Windows' partitions as they were" "$([ "$E1" = $((3170304 + 17 * 2097152 - 1)) ] && [ "$(fsb /dev/vda7)" = 17408 ] && [ "$(sums)" = "$H0" ] && [ "$(wsum vda)" = "$S0" ] && echo 1)" "$E0 -> $E1 / $(fsb /dev/vda7) / $(sums) vs $H0"
umount /mnt/persist; blockdev --rereadpt /dev/vda 2>/dev/null; /usr/sbin/e2fsck -f -n /dev/vda7 > /tmp/fsck 2>&1; RC=$?
ok "3. ...the kernel, reading the table again, sees a 17 GiB partition, and the file system checks clean in it" "$([ "$(cat /sys/class/block/vda7/size)" = $((17 * 2097152)) ] && [ $RC = 0 ] && echo 1)" "$(cat /sys/class/block/vda7/size) / $(cat /tmp/fsck)"
# ---- 4. a normal start drops a request
mount -t ext4 /dev/vda7 /mnt/persist; ask 16 $G; go normal; R=$(cat /mnt/persist/os/shrink.result)
ok "4. a normal start (not Recovery mode) drops the request: no, nothing changed, no restart" "$(echo "$R" | grep -q '^no .*started normally' && [ ! -e /mnt/persist/os/shrink.request ] && [ ! -e /tmp/rebooted ] && [ "$(tend vda)" = "$E1" ] && echo 1)" "$R"
# ---- 5. a base layer that does not pass its check
B0=$(od -An -tx1 -j 100 -N1 /mnt/persist/os/system/a/base.sfs | tr -d ' '); printf "\\$(printf %03o $(( (0x$B0 + 1) % 256 )))" | dd of=/mnt/persist/os/system/a/base.sfs bs=1 seek=100 conv=notrunc 2>/dev/null
ask 16 $G; go; R=$(cat /mnt/persist/os/shrink.result)
ok "5. a base layer changed after its list was signed: its tools never used, the request taken away, no; the drive unchanged; the start still restarts" "$(echo "$R" | grep -q '^no .*did not pass its check' && [ ! -e /mnt/persist/os/shrink.request ] && grep -q REBOOT /tmp/rebooted && [ "$(tend vda)" = "$E1" ] && [ "$(fsb /dev/vda7)" = 17408 ] && echo 1)" "$R / $(tail -5 /tmp/go.out)"
cp /t/base.sfs /mnt/persist/os/system/a/base.sfs; umount /mnt/persist
# ---- 6. the encrypted drive (its volume's size the whole partition's, opened as the start-up opens it)
printf 'correct horse battery' | cryptsetup luksFormat --type luks2 --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --label RUDOLFDATA -q /dev/vdb7 --key-file=- \
	&& printf 'correct horse battery' | cryptsetup open --key-file=- /dev/vdb7 rudolfdata || echo "FAIL the volume"
export PERSIST=/dev/mapper/rudolfdata CRYPT_MAP=/dev/mapper/rudolfdata CRYPT_RAW=/dev/vdb7
setup /dev/mapper/rudolfdata; G=$(guidof /dev/vdb); S0=$(wsum vdb); H0=$(sums); ask 17 $G
go; R=$(cat /mnt/persist/os/shrink.result 2>&1); E1=$(tend vdb)
ok "6. the encrypted drive, 17 GB: done, the table's entry ends 17 GiB after its start, Windows' partitions as they were" "$(grep -q REBOOT /tmp/rebooted 2>/dev/null && echo "$R" | grep -q '^done ' && [ "$E1" = $((3170304 + 17 * 2097152 - 1)) ] && [ "$(wsum vdb)" = "$S0" ] && [ "$(sums)" = "$H0" ] && echo 1)" "$R / $E1 / $(tail -15 /tmp/go.out)"
umount /mnt/persist; cryptsetup close rudolfdata; blockdev --rereadpt /dev/vdb 2>/dev/null
printf 'correct horse battery' | cryptsetup open --key-file=- /dev/vdb7 rudolfdata; MS=$(blockdev --getsize64 /dev/mapper/rudolfdata); /usr/sbin/e2fsck -f -n /dev/mapper/rudolfdata > /tmp/fsck 2>&1; RC=$?
mount -t ext4 /dev/mapper/rudolfdata /mnt/persist
ok "7. ...opened again as the next start opens it: the volume is 17 GiB less its 16 MiB header, the file system fills it exactly, checks clean, every file there" "$([ "$(cat /sys/class/block/vdb7/size)" = $((17 * 2097152)) ] && [ "$MS" = $((17 * 1073741824 - 16777216)) ] && [ "$(fsb /dev/mapper/rudolfdata)" = $((17 * 1024 - 16)) ] && [ $RC = 0 ] && [ "$(sums)" = "$H0" ] && echo 1)" "$MS / $(fsb /dev/mapper/rudolfdata) / $(cat /tmp/fsck)"
# ---- 8. a size the files no longer leave room for
fallocate -l 14G /mnt/persist/home/u/more.bin; sync; ask 16 $G; go; R=$(cat /mnt/persist/os/shrink.result)
ok "8. its files now use about 15 GB: a request for 16 GB is refused after the check (at least 18 GB), nothing changed" "$(echo "$R" | grep -q '^no .*need more room now' && [ "$(tend vdb)" = "$E1" ] && [ "$(fsb /dev/mapper/rudolfdata)" = $((17 * 1024 - 16)) ] && echo 1)" "$R / $(tail -8 /tmp/go.out)"
[ $F = 0 ] || dmesg | grep -i -e verity -e device-mapper -e overlay -e squashfs | tail -8 | sed 's/^/NOTE /'
echo "RESULT $((N-F))/$N"
umount /mnt/persist 2>/dev/null; sync; poweroff -f
INIT
chmod 755 $R/init
(cd $R && find . | cpio -o -H newc 2>/dev/null | gzip -1) > $W/initrd.gz
ACC=tcg; [ -w /dev/kvm ] && ACC=kvm
timeout ${QTIMEOUT:-2400} qemu-system-x86_64 -machine q35,accel=$ACC -cpu max -m ${QMEM:-2048} -smp 2 -nographic -no-reboot \
	-kernel $KERN -initrd $W/initrd.gz -append "console=ttyS0 panic=-1 quiet rdinit=/init" \
	-drive file=$W/vda.img,format=raw,if=virtio -drive file=$W/vdb.img,format=raw,if=virtio > $W/console.txt 2>&1
grep -E '^(PASS|FAIL|NOTE|RESULT)' $W/console.txt | tr -d '\r'
grep -q '^RESULT' $W/console.txt || { echo "FAIL the guest did not finish:"; tail -30 $W/console.txt; exit 1; }
R2=$(grep '^RESULT' $W/console.txt | tr -d '\r'); [ "$(echo $R2 | awk '{split($2,a,"/"); print (a[1]==a[2])}')" = 1 ]
