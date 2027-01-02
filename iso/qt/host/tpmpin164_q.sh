#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, item 5): the TPM with a PIN, at the start, in QEMU with swtpm (a TPM 2.0 in software, as
# QEMU's tpm-tis device): a small guest (this host's kernel, dm-crypt, BusyBox, cryptsetup and e2fsprogs with their libraries,
# drives-home and disktpm built as the release builds them, rudolf-unlock static as in the initramfs) whose drive has Install
# here's layout (an MBR, RUDOLFDATA a LUKS2 volume in entry 3, keyslot 0 the passphrase, 1 the recovery key, its record
# luks:UUID inside). The console is the guest's serial port, typed into from here.
#   1. the running system's helper sets the PIN (crypt-tpm-pin, Secure Boot's variable on): keyslot 2 and the token;
#   2. the start-up's prompt asks for the PIN: a wrong one refused and counted ("N more"), the right one opens it ("Opened with
#      the PIN"), mapped as the passphrase maps it; the key kept for the handover, so an update's restart (rudolf-unlock key)
#      opens it with no prompt;
#   3. PCR 7 changed (Secure Boot's keys): the prompt says why and asks for the passphrase, which opens it; the helper says
#      "changed", and the PIN is set again with the recovery key;
#   4. the new PIN opens it at the prompt;
#   5. the lockout: wrong PINs until the TPM stops taking them, said; the passphrase opens it all the same.
# Needs: qemu-system-x86_64, swtpm, a kernel in /boot with its modules (dm-crypt) and the TPM's TIS driver built in, busybox
# (static), cryptsetup, e2fsprogs, gcc, python3, cpio.   sh tpmpin164_q.sh
for t in qemu-system-x86_64 swtpm gcc cryptsetup mke2fs python3 cpio; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
BB=$(command -v busybox); [ -n "$BB" ] && file -L "$BB" 2>/dev/null | grep -q 'statically linked' || BB=/bin/busybox
[ -x "$BB" ] || { echo "SKIP: needs a static busybox"; exit 0; }
KV=${KV:-$(ls /lib/modules 2>/dev/null | sort -V | tail -1)}; KERN=${KERN:-/boot/vmlinuz-$KV}
[ -r "$KERN" ] || { echo "SKIP: no readable kernel ($KERN)"; exit 0; }
DMC=$(modinfo -k "$KV" -F filename dm-crypt 2>/dev/null | head -1)
[ -n "$DMC" ] || { echo "SKIP: no dm-crypt for $KV"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys
W=$(mktemp -d /tmp/tp164q.XXXXXX); STP=; trap 'kill $STP 2>/dev/null; [ -n "$KEEP" ] || rm -rf $W' EXIT   # (KEEP=1: the guest's console kept)
R=$W/root; mkdir -p $R/bin $R/sbin $R/lib $R/lib64 $R/usr/lib/rudolf/root $R/usr/bin $R/proc $R/sys $R/dev $R/run $R/persist $R/tmp $R/mods $R/mnt
. $ISO/systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -Wno-format-truncation -Wno-misleading-indentation -Wno-unused-result -o $R/usr/lib/rudolf/root/drives-home $SYS/rudolf-drives-home.c -Wl,-Bstatic -lz -Wl,-Bdynamic 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build"; exit 1; }
gcc -O2 $HARD -o $R/usr/lib/rudolf/root/disktpm $SYS/rudolf-unlock.c -lpthread 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (disktpm)"; exit 1; }
gcc -O2 $HARD_STATIC -o $R/bin/rudolf-unlock $SYS/rudolf-unlock.c -lpthread 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (rudolf-unlock)"; exit 1; }
gcc -O2 -static -o $R/bin/tpmext $ISO/qt/sb/tpmext.c 2>$W/cc.err || { tail -5 $W/cc.err; echo "FAIL build (tpmext)"; exit 1; }
cp "$BB" $R/bin/busybox
for a in sh mount umount mkdir cat echo grep sed awk tr cut head tail ls rm cp sync poweroff insmod sleep printf wc test seq dd blockdev stat od sha256sum \
	mdev basename mountpoint cmp find env cpio readlink touch mv tee id ln uname true false expr dirname sort xargs; do ln -sf busybox $R/bin/$a; done
for p in $(command -v cryptsetup) $(command -v mke2fs) $R/usr/lib/rudolf/root/drives-home $R/usr/lib/rudolf/root/disktpm; do
	case $p in $R/*) ;; *) mkdir -p $R$(dirname $p); cp $p $R$p;; esac
	ldd $p 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i ~ /^\//) print $i }' | while read -r l; do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
done
for l in $(ldconfig -p 2>/dev/null | awk '/libgcc_s.so.1 .*x86-64/{print $NF}' | head -1); do mkdir -p $R$(dirname $l); cp -L $l $R$l; done
MI=0
addmod() { f=$(modinfo -k "$KV" -F filename "$1" 2>/dev/null | head -1); case $f in /*) ;; *) return 0;; esac
	[ -e "$R/mods/.$1" ] && return 0; : > "$R/mods/.$1"
	for d in $(modinfo -k "$KV" -F depends "$1" | tr , ' '); do addmod "$d"; done
	MI=$((MI + 1)); o=$R/mods/$(printf %02d $MI)-$1.ko
	case $f in *.zst) zstd -qdc "$f" > "$o";; *.xz) xz -dc "$f" > "$o";; *.gz) gzip -dc "$f" > "$o";; *) cp "$f" "$o";; esac; }
for m in virtio_pci virtio_blk dm-mod dm-crypt tpm_tis; do addmod $m; done
# the drive: Install here's layout (an MBR: the image's own place, the EFI system partition, RUDOLFDATA in entry 3, type 0x83)
truncate -s 400M $W/d.img
python3 -I - $W/d.img <<'X'
import sys
m = bytearray(512); m[510:512] = b'\x55\xaa'
def ent(i, t, start, n): e = 446 + 16 * i; m[e + 4] = t; m[e + 8:e + 12] = start.to_bytes(4, 'little'); m[e + 12:e + 16] = n.to_bytes(4, 'little')
ent(0, 0x00, 0, 0); ent(1, 0xef, 2048, 20480); ent(2, 0x83, 22528, 400 * 2048 - 22528)
f = open(sys.argv[1], 'r+b'); f.write(m); f.close()
X
cat > $R/init <<'INIT'
#!/bin/sh
export PATH=/bin:/sbin:/usr/bin:/usr/sbin
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev; mount -t tmpfs run /run; mount -t tmpfs tmp /tmp
mkdir -p /dev/mapper; for m in /mods/*.ko; do [ -f "$m" ] && insmod "$m" 2>/dev/null; done
DH=/usr/lib/rudolf/root/drives-home; PW='correct horse battery'; RK=123456-234567-345678-456789-567890-678901-789012-890123
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3" | head -c 1500; echo; F=$((F+1)); fi; }
i=0; while { [ ! -b /dev/vda3 ] || [ ! -c /dev/tpmrm0 ]; } && [ $i -lt 50 ]; do sleep 0.2; i=$((i+1)); done; echo
# Secure Boot's variable, as the firmware gives it with Secure Boot on (this guest starts without a firmware of that kind)
mount -t tmpfs none /sys/firmware; mkdir -p /sys/firmware/efi/efivars; printf '\006\000\000\000\001' > /sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c
# RUDOLFDATA as an encrypted Install here leaves it (crypt-make's keyslots; PBKDF2 here, so that TCG does not take minutes a key)
printf '%s' "$PW" | cryptsetup luksFormat -q --type luks2 --label RUDOLFDATA --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --key-slot 0 --key-file=- /dev/vda3
printf '%s' "$PW" > /tmp/k0; printf '%s' "$RK" > /tmp/k1; cryptsetup luksAddKey -q --key-slot 1 --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --key-file=/tmp/k0 /dev/vda3 /tmp/k1; rm -f /tmp/k0 /tmp/k1
U=$(cryptsetup luksUUID /dev/vda3)
printf '%s' "$PW" | cryptsetup open --key-file=- /dev/vda3 rudolfdata; @MKE2FS@ -q -t ext4 /dev/mapper/rudolfdata; mount -t ext4 /dev/mapper/rudolfdata /persist
mkdir -p /persist/etc; echo "luks:$U" > /persist/etc/rudolfdata.guid; echo yes > /persist/etc/installed
tpmext 7 9 >/dev/null   # (this guest's firmware may measure nothing of Secure Boot: 1.6.5 sets no PIN then)
o=$($DH crypt-tpm-status); ok "0. the running system: encrypted, a TPM, no PIN yet" "$(echo "$o" | grep -q '"chip":true,"pin":false,"state":"none"' && echo 1)" "$o"
o=$(printf '%s\n%s\n' "$PW" 4711235 | $DH crypt-tpm-pin; echo "rc=$?"); s=$($DH crypt-tpm-status)
ok "1. Settings' request (crypt-tpm-pin): set, through /dev/tpmrm0; keyslots 0, 1 and 2, the token; the state ready" "$(echo "$o" | grep -q '^set' && echo "$o" | grep -q 'rc=0' && [ "$(cryptsetup luksDump /dev/vda3 | grep -Ec '^  [012]: luks2')" = 3 ] && cryptsetup luksDump /dev/vda3 | grep -q 'rudolf-tpm2' && echo "$s" | grep -q '"state":"ok"' && echo 1)" "$o / $s"
umount /persist; cryptsetup close rudolfdata
# ---- the start-up's prompt (the console is this guest's serial port, typed into by the test)
echo "NOTE step pin"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null; st=$(cryptsetup status rudolfdata 2>&1)
ok "2. the prompt asks for the PIN; a wrong one refused, the right one opens /dev/mapper/rudolfdata (LUKS2, the key in the kernel's keyring); the files inside" "$([ $rc = 0 ] && [ -s /persist/etc/installed ] && echo "$st" | grep -q 'type:[[:space:]]*LUKS2' && echo "$st" | grep -q 'key location:[[:space:]]*keyring' && echo 1)" "$rc $(cat /tmp/ue) / $st"
mkdir -p /tmp/x; (cd /tmp/x && cpio -id < /tmp/rudolf-volkey.cpio 2>/dev/null); umount /persist; cryptsetup close rudolfdata
cp /tmp/x/etc/rudolf-volkey /tmp/k1; rudolf-unlock key /dev/vda3 rudolfdata /tmp/k1 2>/tmp/e1; r1=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null
ok "3. the update's restart: the key kept for the handover opens it with no prompt (rudolf-unlock key)" "$([ $r1 = 0 ] && [ -s /persist/etc/installed ] && [ ! -e /tmp/k1 ] && echo 1)" "$r1 $(cat /tmp/e1)"
rudolf-unlock forget; umount /persist; cryptsetup close rudolfdata
# ---- PCR 7 changed: Secure Boot's keys
tpmext 7 1 >/dev/null
echo "NOTE step changed"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null
ok "4. PCR 7 changed: the prompt says why and asks for the passphrase, which opens it" "$([ $rc = 0 ] && [ -s /persist/etc/installed ] && echo 1)" "$rc $(cat /tmp/ue)"
s=$($DH crypt-tpm-status); o=$(printf '%s\n%s\n' "$(echo $RK | tr -d -)" 90210733 | $DH crypt-tpm-pin; echo "rc=$?"); s2=$($DH crypt-tpm-status)
ok "5. the running system: \"changed\"; the PIN set again with the recovery key; ready again" "$(echo "$s" | grep -q '"state":"changed"' && echo "$o" | grep -q 'rc=0' && echo "$s2" | grep -q '"state":"ok"' && echo 1)" "$s / $o / $s2"
rudolf-unlock forget; umount /persist; cryptsetup close rudolfdata
echo "NOTE step pin2"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null
ok "6. the new PIN opens it at the prompt" "$([ $rc = 0 ] && [ -s /persist/etc/installed ] && echo 1)" "$rc $(cat /tmp/ue)"
rudolf-unlock forget; umount /persist; cryptsetup close rudolfdata
echo "NOTE step lockout"
rudolf-unlock open /dev/vda3 rudolfdata 2>/tmp/ue; rc=$?; mount -t ext4 /dev/mapper/rudolfdata /persist 2>/dev/null; s=$($DH crypt-tpm-status)
ok "7. the lockout: wrong PINs until the TPM stops taking them; then the passphrase opens it; the helper says \"locked\"" "$([ $rc = 0 ] && [ -s /persist/etc/installed ] && echo "$s" | grep -q '"state":"locked"' && echo 1)" "$rc $(cat /tmp/ue) / $s"
umount /persist 2>/dev/null; cryptsetup close rudolfdata 2>/dev/null
echo "RESULT $((N-F))/$N"
sync; poweroff -f
INIT
sed -i "s|@MKE2FS@|$(command -v mke2fs)|" $R/init; chmod 755 $R/init   # (BusyBox's sh would take its own mke2fs applet for a bare name)
(cd $R && find . | cpio -o -H newc 2>/dev/null | gzip -1) > $W/initrd.gz
mkdir -p $W/tpm; swtpm socket --tpm2 --tpmstate dir=$W/tpm --ctrl type=unixio,path=$W/tpm/sock > $W/swtpm.log 2>&1 & STP=$!
i=0; while [ ! -S $W/tpm/sock ] && [ $i -lt 40 ]; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
ACC=tcg; [ -w /dev/kvm ] && ACC=kvm
python3 -I - "$W" "$KERN" "$ACC" "${QTIMEOUT:-1800}" <<'PY'
import subprocess, sys, time, os, select
w, kern, acc, limit = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
q = subprocess.Popen(['qemu-system-x86_64', '-machine', 'q35,accel=' + acc, '-cpu', 'max', '-m', '1024', '-smp', '2', '-nographic', '-no-reboot',
                      '-kernel', kern, '-initrd', w + '/initrd.gz', '-append', 'console=ttyS0 panic=-1 quiet rdinit=/init',
                      '-chardev', 'socket,id=chrtpm,path=' + w + '/tpm/sock', '-tpmdev', 'emulator,id=tpm0,chardev=chrtpm', '-device', 'tpm-tis,tpmdev=tpm0',
                      '-drive', 'file=' + w + '/d.img,format=raw,if=virtio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
log = open(w + '/console.txt', 'wb'); buf = b''; t0 = time.time(); seen = 0
# what to type at each prompt of each step
plan = {b'pin': [b'1234567', b'4711235'], b'changed': [b'correct horse battery'], b'pin2': [b'90210733'], b'lockout': None}
step = None; n = 0
while time.time() - t0 < limit:
    r, _, _ = select.select([q.stdout], [], [], 1)
    if r:
        c = os.read(q.stdout.fileno(), 4096)
        if not c: break
        log.write(c); log.flush(); buf += c
    i = buf.rfind(b'NOTE step ')
    if i >= 0:
        j = buf.find(b'\n', i)
        if j > 0:
            s = buf[i + 10:j].strip()
            if s != step: step = s; n = 0; seen = buf.count(b'press Enter: ')
    k = buf.count(b'press Enter: ')
    if step is not None and k > seen:
        seen = k; n += 1; time.sleep(0.5)
        if n > 12: break   # (a prompt that keeps asking: the step failed; the console says how)
        if step == b'lockout':
            tail = buf[buf.rfind(b'NOTE step lockout'):]
            ans = b'correct horse battery' if (b'stopped taking PINs' in tail or b'now stops taking PINs' in tail) else b'1111111'
        else:
            p = plan.get(step) or [b'']; ans = p[min(n, len(p)) - 1]
        q.stdin.write(ans + b'\n'); q.stdin.flush()
    if (b'RESULT ' in buf and buf.rstrip().endswith(b'reboot: Power down')) or q.poll() is not None:
        break
try: q.kill()
except Exception: pass
PY
C=$W/console.txt; tr -d '\r' < $C > $C.u
grep -E '^(PASS|FAIL|RESULT)' $C.u
sec() { sed -n "/NOTE step $1\$/,/NOTE step\\|RESULT/p" $C.u; }
HF=0; say() { if [ "$1" = 1 ]; then echo "PASS $2"; else echo "FAIL $2"; echo "$3" | tail -14; HF=$((HF+1)); fi; }
x=$(sec pin); ok=1
echo "$x" | grep -q 'Type the PIN (or the passphrase, or the recovery key)' || ok=0; echo "$x" | grep -q 'That PIN is wrong (try 1). The TPM takes [0-9]* more wrong one' || ok=0; echo "$x" | grep -q 'Opened with the PIN.' || ok=0
say $ok "8. the prompt asked for the PIN, said the wrong one was wrong and how many more the TPM takes, and opened with the right one" "$x"
x=$(sec changed); ok=1
echo "$x" | grep -q "Secure Boot's settings or keys have changed since the PIN was set" || ok=0; echo "$x" | grep -q 'Type its passphrase (or its recovery key)' || ok=0; echo "$x" | grep -q '^Opened.$' || ok=0
say $ok "9. PCR 7 changed: the prompt said why, asked for the passphrase (not the PIN) and opened with it" "$x"
x=$(sec lockout); ok=1
echo "$x" | grep -q 'The TPM now stops taking PINs for a while\|The TPM has stopped taking PINs for a while' || ok=0; echo "$x" | grep -q '^Opened.$' || ok=0
say $ok "10. the lockout: said, and the passphrase opened it" "$x"
grep -q '^RESULT' $C.u || { echo "FAIL the guest did not finish:"; tail -30 $C.u; exit 1; }
[ $HF = 0 ] && ! grep -q '^FAIL' $C.u && grep '^RESULT' $C.u | awk '{split($2,a,"/"); exit !(a[1]==a[2])}'
