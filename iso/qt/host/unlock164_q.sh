#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 to 4): full-disk encryption at install and at the start, on a real device mapper,
# in QEMU: a small guest (this host's kernel, dm-crypt, BusyBox, cryptsetup and e2fsprogs with their libraries, drives-home
# built as the release builds it, rudolf-unlock static as in the initramfs) with a blank 1.3 GB drive and a Rudolf OS disc
# image made by the release's own writer (mkimage.py). The console is the guest's serial port, typed into from here.
#   1. install.sh --encrypt refuses a short passphrase, the drive untouched;
#   2. install.sh --encrypt installs: the image, Install here's MBR, RUDOLFDATA a LUKS2 volume (keyslot 0 the passphrase, 1 a
#      recovery key) with ext4 inside, checked where partition 3 is; the recovery key in no output and on no drive, only in
#      /run/rudolf/install/recovery-key (root's, memory); no mapping left open;
#   3. the installer's last page: crypt-test-recovery PART takes that key and not the passphrase;
#   4. the start-up's prompt (rudolf-unlock open, on the console): a wrong passphrase refused, said, nothing mapped; the
#      right one opens /dev/mapper/rudolfdata, as cryptsetup would (LUKS2, the cipher, a 512-bit key in the kernel's keyring,
#      the data offset, the size) and named as the helper expects (CRYPT-LUKS2-<uuid>-rudolfdata);
#   5. the file system inside holds what the installer wrote, and the record "luks:UUID";
#   6. the running system's helper finds that volume under /persist (crypt-test-recovery, crypt-passphrase while in use);
#   7. the handover: the volume key kept for a kexec'd kernel as an extra initramfs (etc/rudolf-volkey, 0400; the volume's
#      own key, byte for byte); rudolf-unlock key opens with it, no prompt, its file removed; a changed key opens nothing;
#      rudolf-unlock forget leaves no copy;
#   8. the recovery key at the prompt (typed without its dashes) opens it, after the passphrase was changed.
# Needs: qemu-system-x86_64, a kernel in /boot with its modules (dm-crypt), busybox (static), cryptsetup, e2fsprogs, gcc,
# python3, cpio, zstd (for modules kept compressed). Slow without KVM (10 to 20 minutes: each key is a real Argon2id).
#   sh unlock164_q.sh
for t in qemu-system-x86_64 gcc cryptsetup mke2fs python3 cpio; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
BB=$(command -v busybox); [ -n "$BB" ] && file -L "$BB" 2>/dev/null | grep -q 'statically linked' || BB=/bin/busybox
[ -x "$BB" ] || { echo "SKIP: needs a static busybox"; exit 0; }
KV=${KV:-$(ls /lib/modules 2>/dev/null | sort -V | tail -1)}; KERN=${KERN:-/boot/vmlinuz-$KV}
[ -r "$KERN" ] || { echo "SKIP: no readable kernel ($KERN)"; exit 0; }
DMC=$(modinfo -k "$KV" -F filename dm-crypt 2>/dev/null | head -1)
[ -n "$DMC" ] || { echo "SKIP: no dm-crypt for $KV"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys; LIB=$SYS/root/usr/lib/rudolf
W=$(mktemp -d /tmp/ul164q.XXXXXX); trap '[ -n "$KEEP" ] || rm -rf $W' EXIT   # (KEEP=1: the guest's console kept)
R=$W/root; mkdir -p $R/bin $R/sbin $R/lib $R/lib64 $R/usr/lib/rudolf/root $R/usr/bin $R/proc $R/sys $R/dev $R/run $R/persist $R/tmp $R/mods $R/mnt $R/t/lib $R/t/etc $R/t/os $R/t/live $R/t/diag
. $ISO/systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -Wno-format-truncation -Wno-misleading-indentation -Wno-unused-result -o $R/usr/lib/rudolf/root/drives-home $SYS/rudolf-drives-home.c -Wl,-Bstatic -lz -Wl,-Bdynamic 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build"; exit 1; }
gcc -O2 $HARD_STATIC -o $R/bin/rudolf-unlock $SYS/rudolf-unlock.c -lpthread 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (rudolf-unlock)"; exit 1; }
cp "$BB" $R/bin/busybox
for a in sh mount umount mkdir cat echo grep sed awk tr cut head tail ls rm cp sync poweroff insmod sleep printf wc test seq dd blockdev df stat od sha256sum \
	mdev basename date mountpoint cmp find chown chmod env cpio readlink touch mv tee id ln uname true false expr dirname sort uniq xargs blkid mktemp; do ln -sf busybox $R/bin/$a; done
for p in $(command -v cryptsetup) $(command -v mke2fs) $(command -v tune2fs) $R/usr/lib/rudolf/root/drives-home; do
	case $p in $R/*) ;; *) mkdir -p $R$(dirname $p); cp $p $R$p;; esac
	ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
done
ln -sf $(command -v mke2fs) $R/sbin/mkfs.ext4 2>/dev/null
# (install.sh runs in dash, as /bin/sh is on many systems: BusyBox's own shell would take its mke2fs applet before e2fsprogs')
for p in $(command -v dash); do cp $p $R/bin/dash; ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $R$(dirname $l); cp -L $l $R$l; done; done
for l in $(ldconfig -p 2>/dev/null | awk '/libgcc_s.so.1 .*x86-64/{print $NF}' | head -1); do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
MI=0
addmod() { f=$(modinfo -k "$KV" -F filename "$1" 2>/dev/null | head -1); case $f in /*) ;; *) return 0;; esac
	[ -e "$R/mods/.$1" ] && return 0; : > "$R/mods/.$1"
	for d in $(modinfo -k "$KV" -F depends "$1" | tr , ' '); do addmod "$d"; done
	MI=$((MI + 1)); o=$R/mods/$(printf %02d $MI)-$1.ko
	case $f in *.zst) zstd -qdc "$f" > "$o";; *.xz) xz -dc "$f" > "$o";; *.gz) gzip -dc "$f" > "$o";; *) cp "$f" "$o";; esac; }
for m in virtio_pci virtio_blk dm-mod dm-crypt; do addmod $m; done
# ---- install.sh's own: the scripts as they are, Bring your files' guard and devplug played (their own tests are elsewhere)
for f in install.sh layout.sh oscopy.sh; do cp $LIB/$f $R/t/lib/; done
printf '#!/bin/sh\nexit 0\n' > $R/t/lib/devplug; printf '#!/bin/sh\nexit 0\n' > $R/t/lib/bringfiles.sh; chmod 755 $R/t/lib/*
# a Rudolf OS disc image (the release's own writer), as the running drive's image
mkdir -p $W/T/BOOT $W/T/EFI $W/T/RUDOLF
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
python3 -I "$ISO/mkimage.py" iso $R/t/media.iso $W/T --mbr $W/mbr.bin --boot BOOT/RBOOT.BIN --kernel BOOT/VMLINUZ --efi EFI/EFIBOOT.IMG >/dev/null || { echo "FAIL the disc image"; exit 1; }
echo /t/media.iso > $R/t/etc/media
truncate -s 1300M $W/d.img
cat > $R/init <<'INIT'
#!/bin/sh
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev; mount -t tmpfs run /run; mount -t tmpfs tmp /tmp
mkdir -p /dev/mapper; for m in /mods/*.ko; do [ -f "$m" ] && insmod "$m" 2>/dev/null; done
DH=/usr/lib/rudolf/root/drives-home; PW='correct horse battery'; PW2='a passphrase changed in use'
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3" | head -c 1500; echo; F=$((F+1)); fi; }
i=0; while [ ! -b /dev/vda ] && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done; echo
ENV="RUDOLF_LIB=/t/lib RUDOLF_ETC=/t/etc RUDOLF_OSD=/t/os RUDOLF_MEDIA=/t/live RUDOLF_DIAG=/t/diag BF_FORCE_POWER=1 RUDOLF_CRYPT=$DH"
h0=$(dd if=/dev/vda bs=1M count=2 2>/dev/null | sha256sum)
o=$(printf '%s\n' 'short' | env $ENV dash /t/lib/install.sh --encrypt /dev/vda 2>&1; echo "rc=$?")
ok "1. install.sh --encrypt: a passphrase under 8 characters refused (2), the drive untouched" "$(echo "$o" | grep -q 'too short' && echo "$o" | grep -q 'rc=2' && [ "$(dd if=/dev/vda bs=1M count=2 2>/dev/null | sha256sum)" = "$h0" ] && echo 1)" "$o"
o=$(printf '%s\n' "$PW" | env $ENV dash /t/lib/install.sh --encrypt /dev/vda 2>&1; echo "rc=$?")
RK=$(cat /run/rudolf/install/recovery-key 2>/dev/null); U=$(cryptsetup luksUUID /dev/vda3 2>/dev/null)
ok "2. install.sh --encrypt: installed and checked; RUDOLFDATA (vda3, MBR entry 3, type 0x83) a LUKS2 volume labelled RUDOLFDATA, keyslots 0 and 1; no mapping left open" "$(echo "$o" | grep -q 'rc=0' && echo "$o" | grep -q 'Checked: /dev/vda3 is RUDOLFDATA.*(encrypted)' && [ "$(dd if=/dev/vda bs=1 skip=482 count=1 2>/dev/null | od -An -tx1 | tr -d ' ')" = 83 ] && cryptsetup luksDump /dev/vda3 | grep -q '^Label:[[:space:]]*RUDOLFDATA' && [ "$(cryptsetup luksDump /dev/vda3 | grep -Ec '^  [01]: luks2')" = 2 ] && [ -z "$(ls /dev/mapper | grep -v control)" ] && echo 1)" "$o / $(ls /dev/mapper)"
ok "3. the recovery key (8 groups of 6) only in /run/rudolf/install/recovery-key (0600), in none of install.sh's output" "$(echo "$RK" | grep -Eq '^[0-9]{6}(-[0-9]{6}){7}$' && [ "$(stat -c %a /run/rudolf/install/recovery-key)" = 600 ] && ! echo "$o" | grep -q "$RK" && ! echo "$o" | grep -q "$(echo $RK | tr -d -)" && echo 1)" "[$RK] $(stat -c %a /run/rudolf/install/recovery-key)"
r1=$(printf '%s\n' "$RK" | $DH crypt-test-recovery vda3; echo "rc=$?"); r2=$(printf '%s\n' "$PW" | $DH crypt-test-recovery vda3; echo "rc=$?")
ok "4. the installer's last page: crypt-test-recovery vda3 takes the recovery key (0), not the passphrase (3)" "$(echo "$r1" | grep -q 'rc=0' && echo "$r2" | grep -q 'rc=3' && echo 1)" "$r1 / $r2"
echo "NOTE-RK $(echo $RK | tr -d -)"
# ---- the start-up's prompt: the console is this guest's serial port, typed into by the test (a wrong key first, then the right one)
echo "NOTE the start-up's prompt follows"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?
st=$(cryptsetup status rudolfdata 2>&1); dmu=$(cat /sys/class/block/dm-0/dm/uuid 2>/dev/null)
ok "5. the prompt: the right passphrase (after a wrong one) opens /dev/mapper/rudolfdata, as cryptsetup would: LUKS2, aes-xts-plain64, a 512-bit key in the kernel's keyring, named CRYPT-LUKS2-<uuid>-rudolfdata" "$([ $rc = 0 ] && [ -b /dev/mapper/rudolfdata ] && echo "$st" | grep -q 'type:[[:space:]]*LUKS2' && echo "$st" | grep -q 'cipher:[[:space:]]*aes-xts-plain64' && echo "$st" | grep -q 'keysize:[[:space:]]*512 bits' && echo "$st" | grep -q 'key location:[[:space:]]*keyring' && [ "$dmu" = "CRYPT-LUKS2-$(echo $U | tr -d -)-rudolfdata" ] && echo 1)" "$rc $(cat /tmp/ue) / $st / $dmu"
mine=$(echo "$st" | grep -E 'offset:|size:|sector size:' | tr -s ' ')
mount -t ext4 /dev/mapper/rudolfdata /persist 2>/tmp/me; rec=$(cat /persist/etc/rudolfdata.guid 2>/dev/null)
ok "6. inside: the file system the installer filled (etc/installed), and its record luks:UUID" "$([ -s /persist/etc/installed ] && [ "$rec" = "luks:$U" ] && echo 1)" "$rec / $U / $(cat /tmp/me) / $(ls /persist /persist/etc 2>&1)"
cp /persist/etc/rudolfdata.guid /tmp/own.guid
r1=$(printf '%s\n' "$RK" | $DH crypt-test-recovery; echo "rc=$?"); r2=$(printf '%s\n%s' "$PW" "$PW2" | $DH crypt-passphrase; echo "rc=$?")
t2=$(printf '%s\n' "$PW2" | rudolf-unlock test /dev/vda3 2>&1); t1=$(printf '%s\n' "$PW" | rudolf-unlock test /dev/vda3 2>&1; echo "rc=$?")
ok "7. the running system's helper finds the volume under /persist by its record: crypt-test-recovery, then crypt-passphrase while in use (the new one opens keyslot 0, the old one nothing)" "$(echo "$r1" | grep -q 'rc=0' && echo "$r2" | grep -q '^changed' && [ "$t2" = 'slot 0' ] && echo "$t1" | grep -q 'rc=3' && echo 1)" "$r1 / $r2 / $t2 / $t1"
ls -l /tmp/rudolf-volkey.cpio > /tmp/l 2>&1; mkdir -p /tmp/x; (cd /tmp/x && cpio -id < /tmp/rudolf-volkey.cpio 2>/dev/null); vk=$(od -An -tx1 -v /tmp/x/etc/rudolf-volkey | tr -d ' \n')
printf '%s' "$PW2" | cryptsetup luksDump --dump-volume-key -q --key-file=- /dev/vda3 > /tmp/d 2>&1; ck=$(sed -n '/MK dump:\|Volume key:/,$p' /tmp/d | sed 's/^[^:]*://' | tr -d ' \n\t' | tr A-F a-f)
ok "8. the handover: /tmp/rudolf-volkey.cpio (0600) holds etc/rudolf-volkey, 0400, the volume's own 64-byte key" "$(grep -q '^-rw-------' /tmp/l && [ "$(stat -c %a /tmp/x/etc/rudolf-volkey)" = 400 ] && [ ${#vk} = 128 ] && [ "$vk" = "$ck" ] && echo 1)" "$(cat /tmp/l) / $vk / $ck / $(head -c 300 /tmp/d)"
umount /persist; cryptsetup close rudolfdata; cp /tmp/x/etc/rudolf-volkey /tmp/k1; chmod 600 /tmp/k1
od -An -tx1 -v /tmp/k1 | tr -d ' \n' | sed 's/^../00/' > /tmp/k2hex; : > /tmp/k2; for h in $(sed 's/../& /g' /tmp/k2hex); do printf "\\$(printf %03o 0x$h)" >> /tmp/k2; done
rudolf-unlock key /dev/vda3 rudolfdata /tmp/k2 2>/tmp/e2; r2=$?; m2=$(ls /dev/mapper | grep -v control)
rudolf-unlock key /dev/vda3 rudolfdata /tmp/k1 2>/tmp/e1; r1=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null
ok "9. rudolf-unlock key: a changed key opens nothing (3, no mapping); the key handed over opens it with no prompt; both files removed" "$([ $r2 = 3 ] && [ -z "$m2" ] && [ $r1 = 0 ] && [ -s /persist/etc/installed ] && [ ! -e /tmp/k1 ] && [ ! -e /tmp/k2 ] && echo 1)" "$r2 [$m2] $(cat /tmp/e2) / $r1 $(cat /tmp/e1)"
rudolf-unlock forget; ok "10. rudolf-unlock forget: no copy of the key left for the system" "$([ ! -e /tmp/rudolf-volkey.cpio ] && echo 1)" "$(ls -l /tmp)"
umount /persist; cryptsetup close rudolfdata
printf '%s' "$PW2" | cryptsetup open --key-file=- /dev/vda3 rudolfdata 2>/dev/null; theirs=$(cryptsetup status rudolfdata | grep -E 'offset:|size:|sector size:' | tr -s ' '); cryptsetup close rudolfdata
ok "11. cryptsetup's own mapping of the volume: the same offset, size and sector size as the start-up's" "$([ -n "$mine" ] && [ "$mine" = "$theirs" ] && echo 1)" "$mine / $theirs"
echo "NOTE the start-up's prompt follows, for the recovery key"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null
ok "12. the prompt: the recovery key, typed without its dashes, opens it (the passphrase changed since)" "$([ $rc = 0 ] && [ -s /persist/etc/installed ] && echo 1)" "$rc $(cat /tmp/ue)"
umount /persist 2>/dev/null; cryptsetup close rudolfdata 2>/dev/null
echo "RESULT $((N-F))/$N"
sync; poweroff -f
INIT
chmod 755 $R/init
(cd $R && find . | cpio -o -H newc 2>/dev/null | gzip -1) > $W/initrd.gz
ACC=tcg; [ -w /dev/kvm ] && ACC=kvm
# the console: read here, and typed into when the prompt asks (a wrong passphrase, then the right one; later the recovery key)
python3 -I - "$W" "$KERN" "$ACC" "${QTIMEOUT:-2400}" <<'PY'
import subprocess, sys, time, os, select
w, kern, acc, limit = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
q = subprocess.Popen(['qemu-system-x86_64', '-machine', 'q35,accel=' + acc, '-cpu', 'max', '-m', '2048', '-smp', '2', '-nographic', '-no-reboot',
                      '-kernel', kern, '-initrd', w + '/initrd.gz', '-append', 'console=ttyS0 panic=-1 quiet rdinit=/init',
                      '-drive', 'file=' + w + '/d.img,format=raw,if=virtio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
log = open(w + '/console.txt', 'wb'); buf = b''; asked = 0; rk = None; prompts = 0; t0 = time.time(); fed = set()
answers = None
while time.time() - t0 < limit:
    r, _, _ = select.select([q.stdout], [], [], 1)
    if r:
        c = os.read(q.stdout.fileno(), 4096)
        if not c: break
        log.write(c); log.flush(); buf += c
    if rk is None and b'NOTE-RK ' in buf:
        i = buf.index(b'NOTE-RK ') + 8; j = buf.find(b'\n', i)
        if j > 0: rk = buf[i:j].strip()
    n = buf.count(b'Type its passphrase')
    if n > prompts:
        prompts = n
        # the first prompt: a wrong passphrase, then the right one; the second prompt (after "for the recovery key"): the recovery key
        seq = {1: b'not the passphrase\n', 2: b'correct horse battery\n', 3: (rk or b'') + b'\n'}
        time.sleep(0.5); q.stdin.write(seq.get(n, b'\n')); q.stdin.flush()
    if b'RESULT ' in buf and buf.rstrip().endswith(b'reboot: Power down') or q.poll() is not None:
        break
try: q.kill()
except Exception: pass
PY
grep -E '^(PASS|FAIL|NOTE|RESULT)' $W/console.txt | tr -d '\r' | grep -v '^NOTE-RK'
grep -q 'That passphrase does not open it (try 1)' $W/console.txt && echo "PASS 13. the prompt said the wrong passphrase does not open it, and asked again" || echo "FAIL 13. the prompt did not say the wrong passphrase does not open it"
grep -q '^RESULT' $W/console.txt || { echo "FAIL the guest did not finish:"; tail -30 $W/console.txt; exit 1; }
R2=$(grep '^RESULT' $W/console.txt | tr -d '\r'); [ "$(echo $R2 | awk '{split($2,a,"/"); print (a[1]==a[2])}')" = 1 ] && grep -q 'That passphrase does not open it (try 1)' $W/console.txt
