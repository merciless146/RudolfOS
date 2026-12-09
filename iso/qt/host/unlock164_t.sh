#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, items 2 and 3): the start-up's own unlock (iso/sys/rudolf-unlock.c), built as the release
# builds it (static), checked against volumes cryptsetup made, on files (no device mapper here: the mapping itself, the
# console's prompt and the handover are unlock164_q.sh's, in QEMU).
#   - probe: a LUKS2 volume labelled RUDOLFDATA, and nothing else (another label, LUKS1, a file system, nothing);
#   - test: every key derivation cryptsetup writes (Argon2id, its default; Argon2i; PBKDF2-SHA256), one, two and four lanes,
#     XTS with 256- and 512-bit keys: the passphrase opens its keyslot, the recovery key (with its dashes, without, with
#     spaces) its own, a wrong key nothing (3); every keyslot found, whatever its number;
#   - the header: the first copy damaged, the second is used; both damaged, or a JSON area changed after its checksum,
#     nothing (2); a keyslot whose cipher Rudolf OS does not read is not taken for a wrong key (2, never a guess);
#   - key: the volume key handed over is checked against the header's digest before anything (a wrong one: 3), and its
#     file is overwritten and removed whatever happens.
# Needs gcc, cryptsetup, python3.   sh unlock164_t.sh   (~10 s: each Argon2 case is a real one, at small memory)
for t in gcc cryptsetup python3; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/ul164.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
. $HERE/../../systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD_STATIC -o $T/ru $SYS/rudolf-unlock.c -lpthread 2> $T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
PW='correct horse battery'; RK=123456-234567-345678-456789-567890-678901-789012-890123
# mk FILE KDF [FORMAT...]: a volume with the passphrase in keyslot 0 and the recovery key in keyslot 1, as crypt-make makes one
# (KDF: the key derivation's options, for both keyslots; FORMAT: the volume's own, at luksFormat only)
mk() { f=$1; k=$2; shift 2; truncate -s 24M $f
	printf '%s' "$PW" | cryptsetup luksFormat -q --type luks2 --label RUDOLFDATA --key-slot 0 --key-file=- $k "$@" $f >/dev/null 2>$T/mkerr || { cat $T/mkerr; return 1; }
	printf '%s' "$RK" > $T/rk; printf '%s' "$PW" | cryptsetup luksAddKey -q --key-slot 1 --key-file=- $k $f $T/rk >/dev/null 2>>$T/mkerr || { cat $T/mkerr; return 1; }; }
U() { printf '%s\n' "$2" | $T/ru test "$1" 2>/dev/null; echo "rc=$?"; }
FAST="--pbkdf argon2id --pbkdf-memory 32768 --pbkdf-parallel 4 --pbkdf-force-iterations 4"

mk $T/a.img "$FAST" || { echo "FAIL cryptsetup"; exit 1; }
truncate -s 24M $T/other.img; printf '%s' "$PW" | cryptsetup luksFormat -q --type luks2 --label SOMETHING --key-file=- $FAST $T/other.img
truncate -s 24M $T/l1.img; printf '%s' "$PW" | cryptsetup luksFormat -q --type luks1 --key-file=- --iter-time 10 $T/l1.img
truncate -s 8M $T/ext.img; mke2fs -q -t ext4 -L RUDOLFDATA $T/ext.img 2>/dev/null || truncate -s 8M $T/ext.img
p1=$($T/ru probe $T/a.img; echo "rc=$?"); p2=$($T/ru probe $T/other.img; echo "rc=$?"); p3=$($T/ru probe $T/l1.img; echo "rc=$?"); p4=$($T/ru probe $T/ext.img; echo "rc=$?"); p5=$($T/ru probe $T/none 2>/dev/null; echo "rc=$?")
ok "1. probe: a LUKS2 volume labelled RUDOLFDATA (its UUID said); another label, LUKS1, an ext4 file system labelled RUDOLFDATA, nothing: not it (1)" "$([ "$p1" = "$(cryptsetup luksUUID $T/a.img)
rc=0" ] && [ "$p2 $p3 $p4 $p5" = "rc=1 rc=1 rc=1 rc=1" ] && echo 1)" "$p1 / $p2 / $p3 / $p4 / $p5"
r1=$(U $T/a.img "$PW"); r2=$(U $T/a.img "$RK"); r3=$(U $T/a.img "$(echo $RK | tr -d -)"); r4=$(U $T/a.img "$(echo $RK | tr - ' ')"); r5=$(U $T/a.img "not it"); r6=$(U $T/a.img "${RK%?}0")
ok "2. Argon2id, four lanes (cryptsetup's default kind): the passphrase opens keyslot 0; the recovery key keyslot 1, with its dashes, without, with spaces; a wrong key, a recovery key one digit off: 3" "$([ "$(echo $r1 $r2 $r3 $r4 $r5 $r6)" = "slot 0 rc=0 slot 1 rc=0 slot 1 rc=0 slot 1 rc=0 rc=3 rc=3" ] && echo 1)" "$(echo $r1 / $r2 / $r3 / $r4 / $r5 / $r6)"
r=$(U $T/other.img "$PW"); ok "3. a LUKS2 volume with another label is not Rudolf OS's: test refuses it (1) whatever the key" "$([ "$r" = "rc=1" ] && echo 1)" "$r"
mk $T/b.img "--pbkdf argon2i --pbkdf-memory 16384 --pbkdf-parallel 1 --pbkdf-force-iterations 4" || echo "(argon2i)"
mk $T/c.img "--pbkdf pbkdf2 --pbkdf-force-iterations 1000 --hash sha256" || echo "(pbkdf2)"
mk $T/d.img "--pbkdf argon2id --pbkdf-memory 20000 --pbkdf-parallel 2 --pbkdf-force-iterations 4" --cipher aes-xts-plain64 --key-size 256 --sector-size 512 || echo "(xts-256)"
r=; for f in b c d; do r="$r $(U $T/$f.img "$PW" | tr '\n' ' ')$(U $T/$f.img "$RK" | tr '\n' ' ')$(U $T/$f.img nope | tr '\n' ' ')"; done
ok "4. Argon2i, one lane; PBKDF2-SHA256; Argon2id at two lanes with a memory not a multiple of the lanes' blocks, XTS-256 and 512-byte sectors: each key opens its own keyslot, a wrong one nothing" "$([ "$(echo $r)" = "slot 0 rc=0 slot 1 rc=0 rc=3 slot 0 rc=0 slot 1 rc=0 rc=3 slot 0 rc=0 slot 1 rc=0 rc=3" ] && echo 1)" "$(echo $r)"
# (keyslots in other places: the passphrase moved to keyslot 5, the recovery key's removed)
cp $T/a.img $T/e.img; printf '%s' "$PW" > $T/pw; printf '%s' "$RK" | cryptsetup luksAddKey -q --key-slot 5 --key-file=- $FAST $T/e.img $T/pw >/dev/null 2>&1
printf '%s' "$PW" | cryptsetup luksKillSlot -q --key-file=- $T/e.img 0 >/dev/null 2>&1; printf '%s' "$PW" | cryptsetup luksKillSlot -q --key-file=- $T/e.img 1 >/dev/null 2>&1
r=$(U $T/e.img "$PW"; U $T/e.img "$RK")
ok "5. keyslots found wherever they are (the passphrase in keyslot 5 only; the recovery key's gone)" "$([ "$(echo $r)" = "slot 5 rc=0 rc=3" ] && echo 1)" "$(echo $r)"
# ---- the header's two copies
HS=$(python3 -I -c "import sys,struct;f=open(sys.argv[1],'rb');f.seek(8);print(struct.unpack('>Q',f.read(8))[0])" $T/a.img)
cp $T/a.img $T/f.img; dd if=/dev/zero of=$T/f.img bs=512 count=1 conv=notrunc 2>/dev/null; r1=$(U $T/f.img "$PW")
cp $T/a.img $T/g.img; dd if=/dev/zero of=$T/g.img bs=512 count=1 conv=notrunc 2>/dev/null; dd if=/dev/zero of=$T/g.img bs=512 seek=$((HS / 512)) count=1 conv=notrunc 2>/dev/null; r2=$(U $T/g.img "$PW")
cp $T/a.img $T/h.img; python3 -I - $T/h.img $HS <<'X'
import sys
f = open(sys.argv[1], 'r+b'); hs = int(sys.argv[2])
for off in (0, hs):   # in both copies, the JSON's digest iterations changed: the checksums no longer match
    f.seek(off + 4096); j = f.read(hs - 4096); i = j.find(b'"iterations":'); f.seek(off + 4096 + i + 13); f.write(b'9')
X
r3=$(U $T/h.img "$PW")
ok "6. the header: the first copy wiped, the second opens it; both wiped, or the JSON changed in both after its checksum: nothing (2)" "$([ "$(echo $r1 $r2 $r3)" = "slot 0 rc=0 rc=2 rc=2" ] && echo 1)" "$(echo $r1 / $r2 / $r3)"
mk $T/k.img "--pbkdf pbkdf2 --pbkdf-force-iterations 1000 --keyslot-cipher aes-cbc-essiv:sha256 --keyslot-key-size 256" 2>/dev/null
r=$(U $T/k.img "$PW"); ks=$(cryptsetup luksDump $T/k.img | grep -c 'Cipher:.*aes-cbc-essiv')
ok "7. a keyslot whose cipher this start-up does not read: \"cannot be read\" (2), never \"wrong passphrase\"" "$([ "$ks" -ge 1 ] && [ "$r" = "rc=2" ] && echo 1)" "$r ($ks)"
# ---- key: the volume key handed over (the volume is a file here, so a right key ends at the mapping: 5)
printf '%s' "$PW" | cryptsetup luksDump --dump-volume-key --volume-key-file $T/vk.bin -q --key-file=- $T/a.img >/dev/null 2>&1
cp $T/vk.bin $T/k1; $T/ru key $T/a.img rudolfdata $T/k1 2>$T/e1; r1=$?; head -c 64 /dev/urandom > $T/k2; $T/ru key $T/a.img rudolfdata $T/k2 2>$T/e2; r2=$?
head -c 10 /dev/urandom > $T/k3; $T/ru key $T/a.img rudolfdata $T/k3 2>/dev/null; r3=$?; cp $T/vk.bin $T/k4; $T/ru key $T/other.img rudolfdata $T/k4 2>/dev/null; r4=$?
ok "8. key: the right volume key passes the header's digest (then the mapping: no device mapper here, 5); a random one, a short one: 3; another volume: 1; each key's file removed" "$([ "$r1 $r2 $r3 $r4" = "5 3 3 1" ] && grep -q 'does not open' $T/e2 && [ ! -e $T/k1 ] && [ ! -e $T/k2 ] && [ ! -e $T/k3 ] && [ ! -e $T/k4 ] && [ -s $T/vk.bin ] && echo 1)" "$r1 $r2 $r3 $r4 / $(cat $T/e1 $T/e2)"
ok "9. the program is static (it runs in the initramfs, before any library exists)" "$(file -L $T/ru 2>/dev/null | grep -Eq 'static(-pie)? linked|statically linked' && echo 1)" "$(file -L $T/ru)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
