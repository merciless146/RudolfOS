#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 4, step 2): the one encryption helper's writing modes on a real device mapper, in
# QEMU: a small guest (this host's own kernel, dm-crypt, BusyBox, cryptsetup and e2fsprogs with their libraries, and
# drives-home built as the release builds it, not the host tests' build) on a GPT drive with RUDOLFDATA and free space after it.
#   1. crypt-make on RUDOLFDATA (the installer's record of its GUID in /run/rudolf/install): the recovery key said once;
#   2. the volume opened with the passphrase (cryptsetup's own default: the volume key in the kernel's keyring, as Part 4's
#      start-up step will open it), ext4 inside, mounted as /persist with the GUID's record, a file written;
#   3. crypt-test-recovery: the recovery key opens; the passphrase is not taken for it;
#   4. the table grown (rudolf-gptadd --grow, the kernel told), then crypt-resize: without a key refused, a wrong key 3, with
#      the passphrase the mapping made as large as the partition (checked by its size); the file system grown online after;
#      a second grow with the recovery key typed without its dashes;
#   5. crypt-passphrase while /persist is in use, with the passphrase and then with the recovery key; the volume closed and
#      opened again with the newest passphrase only, the file still there;
#   6. RUDOLFDATA is never opened by crypt-open, and crypt-make refuses it while it is open.
# Needs: qemu-system-x86_64, a kernel in /boot with its modules (dm-crypt), busybox (static), cryptsetup, e2fsprogs, gcc, zstd
# (for modules kept compressed), python3. Slow without KVM (a few minutes).   sh cryptwrite164_q.sh
for t in qemu-system-x86_64 gcc cryptsetup mke2fs resize2fs python3 cpio; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
BB=$(command -v busybox); [ -n "$BB" ] && file -L "$BB" 2>/dev/null | grep -q 'statically linked' || BB=/bin/busybox
[ -x "$BB" ] || { echo "SKIP: needs a static busybox"; exit 0; }
KV=${KV:-$(ls /lib/modules 2>/dev/null | sort -V | tail -1)}; KERN=${KERN:-/boot/vmlinuz-$KV}
[ -r "$KERN" ] || { echo "SKIP: no readable kernel ($KERN)"; exit 0; }
DMC=$(modinfo -k "$KV" -F filename dm-crypt 2>/dev/null | head -1)
[ -n "$DMC" ] || { echo "SKIP: no dm-crypt for $KV"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys
W=$(mktemp -d /tmp/cw164q.XXXXXX); trap 'rm -rf $W' EXIT
R=$W/root; mkdir -p $R/bin $R/sbin $R/lib $R/lib64 $R/usr/lib/rudolf/root $R/usr/bin $R/proc $R/sys $R/dev $R/run $R/persist $R/tmp $R/mods
. $ISO/systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -Wno-format-truncation -Wno-misleading-indentation -Wno-unused-result -o $R/usr/lib/rudolf/root/drives-home $SYS/rudolf-drives-home.c -Wl,-Bstatic -lz -Wl,-Bdynamic 2>$W/cc.err || { cat $W/cc.err | tail -5; echo "FAIL build"; exit 1; }
gcc -O2 -static -o $R/usr/bin/rudolf-gptadd $SYS/rudolf-gptadd.c && gcc -O2 -static -o $R/usr/bin/rudolf-gpt $SYS/rudolf-gpt.c || { echo "FAIL build (gpt)"; exit 1; }
cp "$BB" $R/bin/busybox; for a in sh mount umount mkdir cat echo grep sed awk tr cut head tail ls rm cp sync poweroff insmod sleep printf wc test seq dd blockdev df stat; do ln -sf busybox $R/bin/$a; done
# programs with their libraries, at the same paths
for p in $(command -v cryptsetup) $(command -v mke2fs) $(command -v resize2fs) $(command -v tune2fs) $R/usr/lib/rudolf/root/drives-home; do
	case $p in $R/*) ;; *) mkdir -p $R$(dirname $p); cp $p $R$p;; esac
	ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
done
ln -sf $(command -v mke2fs) $R/sbin/mkfs.ext4 2>/dev/null
# (libgcc_s: opened by the C library itself when a thread ends, so ldd does not list it)
for l in $(ldconfig -p 2>/dev/null | awk '/libgcc_s.so.1 .*x86-64/{print $NF}' | head -1); do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
# (the modules the guest needs that this kernel does not build in, each after what it depends on: /mods/NN-name.ko)
MI=0
addmod() { f=$(modinfo -k "$KV" -F filename "$1" 2>/dev/null | head -1); case $f in /*) ;; *) return 0;; esac
	[ -e "$R/mods/.$1" ] && return 0; : > "$R/mods/.$1"
	for d in $(modinfo -k "$KV" -F depends "$1" | tr , ' '); do addmod "$d"; done
	MI=$((MI + 1)); o=$R/mods/$(printf %02d $MI)-$1.ko
	case $f in *.zst) zstd -qdc "$f" > "$o";; *.xz) xz -dc "$f" > "$o";; *.gz) gzip -dc "$f" > "$o";; *) cp "$f" "$o";; esac; }
for m in virtio_pci virtio_blk dm-mod dm-crypt; do addmod $m; done
# the drive: an ESP, Windows, RUDOLFDATA (3, 64 MiB), then 120 MiB free right after it
python3 -I $HERE/fixtures/mkgpt.py $W/d.img 256 esp:1:32:EFI_system_partition windows:33:40:Basic_data_partition rudolfdata:73:64:RUDOLFDATA
G3=$(python3 -I -c "import sys,uuid;f=open(sys.argv[1],'rb');f.seek(1024+2*128+16);print(str(uuid.UUID(bytes_le=f.read(16))).upper())" $W/d.img)
cat > $R/init <<'INIT'
#!/bin/sh
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev; mount -t tmpfs run /run; mount -t tmpfs tmp /tmp
mkdir -p /dev/mapper; for m in /mods/*.ko; do [ -f "$m" ] && insmod "$m" 2>/dev/null; done
DH=/usr/lib/rudolf/root/drives-home; G=$(cat /guid); PW='correct horse battery'; PW2='a second passphrase'; PW3='after the recovery key'
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
i=0; while [ ! -b /dev/vda3 ] && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done
ok "0. the guest: RUDOLFDATA (vda3) and the device mapper" "$([ -b /dev/vda3 ] && [ -e /dev/mapper/control ] && echo 1)" "$(ls /dev/vd* /dev/mapper 2>&1 | tr '\n' ' ')"
mkdir -p /run/rudolf/install; echo "$G" > /run/rudolf/install/rudolfdata.guid
O=$(printf '%s\n' "$PW" | $DH crypt-make vda3 2>/tmp/e1); rc=$?; RK=$(echo "$O" | sed -n 's/^recovery //p')
ok "1. crypt-make on RUDOLFDATA: made, the recovery key said once (8 groups of 6 digits)" "$([ $rc = 0 ] && [ "$(echo "$O" | tail -1)" = made ] && echo "$RK" | grep -Eq '^[0-9]{6}(-[0-9]{6}){7}$' && echo 1)" "$rc $O $(cat /tmp/e1)"
printf '%s' "$PW" | cryptsetup open --key-file=- /dev/vda3 rudolfdata 2>/tmp/e2; rc=$?
mkfs.ext4 -q -L RUDOLFDATA /dev/mapper/rudolfdata 2>>/tmp/e2 && mount -t ext4 /dev/mapper/rudolfdata /persist && mkdir -p /persist/etc && echo "$G" > /persist/etc/rudolfdata.guid && echo "my file" > /persist/keep.txt && sync
ok "2. opened with the passphrase (the volume key in the kernel's keyring), ext4 inside, mounted as /persist" "$([ $rc = 0 ] && grep -q ' /persist ext4 ' /proc/mounts && echo 1)" "$rc $(cat /tmp/e2)"
r1=$(printf '%s\n' "$RK" | $DH crypt-test-recovery; echo "rc=$?"); r2=$(printf '%s\n' "$PW" | $DH crypt-test-recovery; echo "rc=$?")
ok "3. crypt-test-recovery: the recovery key opens; the passphrase is not taken for it (3)" "$(echo "$r1" | grep -q 'rc=0' && echo "$r2" | grep -q 'rc=3' && echo 1)" "$r1 / $r2"
dmn=$(basename $(readlink -f /sys/class/block/$(ls /sys/class/block | grep '^dm-' | head -1))); dms() { cat /sys/class/block/$dmn/size; }; pts() { cat /sys/class/block/vda3/size; }
fsk() { tune2fs -l /dev/mapper/rudolfdata 2>/dev/null | awk -F: '/^Block count/{c=$2+0} /^Block size/{z=$2+0} END{print int(c*z/1024)}'; }
grow() { L=$(rudolf-gpt list /dev/vda 1); TB=$(echo "$L" | awk '$1=="table"{print $2 ":" $3}'); B=$(echo "$L" | awk '$1=="part" && $2==3 {print $4}')
	rudolf-gptadd /dev/vda --expect "$TB" --grow 3:$((B + $1)) --guid "$G" >/dev/null 2>&1 && rudolf-gptadd /dev/vda --tell 3 >/dev/null 2>&1; }
d0=$(dms); f0=$(fsk); grow 65536; p1=$(pts)
r0=$(printf '' | cryptsetup resize rudolfdata 2>&1 </dev/null; echo "rc=$?")
r1=$(printf '' | $DH crypt-resize; echo "rc=$?"); r2=$(printf '%s\n' 'not it' | $DH crypt-resize; echo "rc=$?"); d1=$(dms)
r3=$(printf '%s\n' "$PW" | $DH crypt-resize; echo "rc=$?"); d2=$(dms)
echo "NOTE cryptsetup resize with no key, the volume key in the keyring: $(echo $r0)"
ok "4. the table grown by 32 MiB and the kernel told; crypt-resize without a key refused (2), a wrong key 3, the mapping unchanged by them" "$([ "$p1" -gt "$((d0 + 32768))" ] && echo "$r1" | grep -q 'rc=2' && echo "$r2" | grep -q 'rc=3' && [ "$d1" = "$d0" ] && echo 1)" "$p1 $d0 $d1 / $r1 / $r2"
ok "5. crypt-resize with the passphrase: the mapping now covers the whole partition but its header (checked by its size)" "$(echo "$r3" | grep -q "^resized $d2\$" && echo "$r3" | grep -q 'rc=0' && [ "$d2" = $((p1 - 32768)) ] && echo 1)" "$r3 / $p1 $d2"
resize2fs /dev/mapper/rudolfdata >/dev/null 2>&1; f1=$(fsk)
ok "6. the file system grown online into it, the file still there" "$([ "$f1" -gt $((f0 + 30000)) ] && [ "$(cat /persist/keep.txt)" = 'my file' ] && echo 1)" "$f0 $f1"
grow 131072; p2=$(pts); r4=$(printf '%s\n' "$(echo $RK | tr -d -)" | $DH crypt-resize; echo "rc=$?"); d3=$(dms)
ok "7. a second grow, crypt-resize with the recovery key typed without its dashes" "$(echo "$r4" | grep -q 'rc=0' && [ "$d3" = $((p2 - 32768)) ] && [ "$p2" -gt "$p1" ] && echo 1)" "$r4 / $p2 $d3"
r5=$(printf '%s\n%s' "$PW" "$PW2" | $DH crypt-passphrase; echo "rc=$?"); r6=$(printf '%s\n%s' "$RK" "$PW3" | $DH crypt-passphrase; echo "rc=$?")
ok "8. crypt-passphrase while /persist is in use: with the passphrase, then with the recovery key" "$(echo "$r5" | grep -q '^changed' && echo "$r5" | grep -q 'rc=0' && echo "$r6" | grep -q '^changed' && echo "$r6" | grep -q 'rc=0' && echo 1)" "$r5 / $r6"
umount /persist && cryptsetup close rudolfdata
# (only the status: cryptsetup says its warnings, such as a keyslot's memory against the guest's, on standard output)
t1=$(printf '%s' "$PW" | cryptsetup open --test-passphrase --key-file=- /dev/vda3 >/dev/null 2>&1; echo $?); t2=$(printf '%s' "$PW2" | cryptsetup open --test-passphrase --key-file=- /dev/vda3 >/dev/null 2>&1; echo $?)
printf '%s' "$PW3" | cryptsetup open --key-file=- /dev/vda3 rudolfdata 2>/dev/null && mount -t ext4 /dev/mapper/rudolfdata /persist; t3=$(cat /persist/keep.txt 2>/dev/null)
ok "9. closed and opened again: the newest passphrase opens it, the two before it do not; the file is there" "$([ "$t1 $t2" = "2 2" ] && [ "$t3" = 'my file' ] && echo 1)" "$t1 $t2 $t3"
r7=$(printf '%s\n' "$PW3" | $DH crypt-open vda3; echo "rc=$?"); r8=$(printf '%s\n' "$PW3" | $DH crypt-make vda3; echo "rc=$?")
ok "10. RUDOLFDATA is never opened by crypt-open; crypt-make refuses it while it is open" "$(echo "$r7" | grep -q 'rc=2' && echo "$r8" | grep -q 'in use' && echo "$r8" | grep -q 'rc=2' && echo 1)" "$r7 / $r8"
echo "RESULT $((N-F))/$N"
umount /persist 2>/dev/null; sync; poweroff -f
INIT
chmod 755 $R/init; echo "$G3" > $R/guid
(cd $R && find . | cpio -o -H newc 2>/dev/null | gzip -1) > $W/initrd.gz
ACC=tcg; [ -w /dev/kvm ] && ACC=kvm
timeout ${QTIMEOUT:-900} qemu-system-x86_64 -machine q35,accel=$ACC -cpu max -m ${QMEM:-2048} -smp 2 -nographic -no-reboot \
	-kernel $KERN -initrd $W/initrd.gz -append "console=ttyS0 panic=-1 quiet rdinit=/init" \
	-drive file=$W/d.img,format=raw,if=virtio > $W/console.txt 2>&1
grep -E '^(PASS|FAIL|NOTE|RESULT)' $W/console.txt | tr -d '\r'
grep -q '^RESULT' $W/console.txt || { echo "FAIL the guest did not finish:"; tail -20 $W/console.txt; exit 1; }
R2=$(grep '^RESULT' $W/console.txt | tr -d '\r'); [ "$(echo $R2 | awk '{split($2,a,"/"); print (a[1]==a[2])}')" = 1 ]
