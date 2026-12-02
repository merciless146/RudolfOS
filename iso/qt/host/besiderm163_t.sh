#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Remove Rudolf OS from a drive it was installed on beside other systems
# (install.sh beside --remove DISK --yes, besiderm.sh), on a drive's image laid out as Windows lays one out with Rudolf OS's
# three partitions beside it: only those three are taken out (by name and kind), each one's start cleared first; Windows'
# partitions byte for byte as they were, the table exactly the one before Rudolf OS was installed; every refusal changes
# nothing.   sh besiderm163_t.sh   (gcc, python3, mke2fs, blkid; about 2 s)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf
for t in gcc python3 mke2fs blkid; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; N=0; F=0; e() { printf '%s\n' "$*"; }
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Werror -o $W/gptadd "$ISO/sys/rudolf-gptadd.c" && gcc -O2 -Wall -Werror -o $W/gpt "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
mk $W/win.img 1024 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:900:100:Recovery
python3 -I - $W/win.img <<'X'
import sys, random
f = open(sys.argv[1], 'r+b'); r = random.Random(3)
for a, n in [(1, 100), (101, 16), (117, 300), (900, 100)]: f.seek(a << 20); f.write(bytes(r.getrandbits(8) for _ in range(65536)) * (n * 16))
X
sums() { python3 -I - "$1" <<'X'
import sys, hashlib
f = open(sys.argv[1], 'rb'); o = []
for a, n in [(1, 100), (101, 16), (117, 300), (900, 100)]: f.seek(a << 20); o.append(hashlib.sha256(f.read(n << 20)).hexdigest()[:16])
print(' '.join(o))
X
}
S0=$(sums $W/win.img); L0=$($W/gpt list $W/win.img 1)
# Rudolf OS beside it, as install.sh beside leaves it: RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA (an ext4 at its start)
cp $W/win.img $W/bes.img; X=$(e "$L0" | awk '$1=="table"{print $2 ":" $3}')
$W/gptadd $W/bes.img --expect "$X" --add 854016:985087:esp:RUDOLFBOOT --add 985088:1050623:linux:RUDOLFMEDIA --add 1050624:1843199:linux:RUDOLFDATA >/dev/null || { echo "FAIL setup"; exit 1; }
mke2fs -q -F -t ext4 -L RUDOLFDATA $W/data.img 32M && dd if=$W/data.img of=$W/bes.img bs=512 seek=1050624 conv=notrunc status=none
printf 'RUDOLFMEDIA-IMAGE' | dd of=$W/bes.img bs=512 seek=985088 conv=notrunc status=none
export RUDOLF_LIB=$LIB BESIDE_GPT=$W/gpt BESIDE_GPTADD=$W/gptadd BESIDE_MEDIA=/dev/sdz BESIDE_NOEFI=1
R() { sh "$LIB/install.sh" beside --remove "$@" 2>&1; echo "rc=$?"; }
c0=$(cksum < $W/bes.img)
o=$(R $W/bes.img; R $W/bes.img --no)
ok "1. without --yes: refused (usage), nothing changed" "$([ "$(e "$o" | grep -c '^rc=2$')" = 2 ] && e "$o" | grep -q 'everything Rudolf OS keeps on DISK is erased' && [ "$(cksum < $W/bes.img)" = "$c0" ] && echo 1)" "$o"
o=$(BESIDE_MEDIA=$W/bes.img R $W/bes.img --yes)
ok "2. the drive Rudolf OS runs from: refused, nothing changed" "$(e "$o" | grep -q '^rc=3$' && e "$o" | grep -q 'start from a Rudolf OS USB stick' && [ "$(cksum < $W/bes.img)" = "$c0" ] && echo 1)" "$o"
c1=$(cksum < $W/win.img); o=$(R $W/win.img --yes)
ok "3. a drive with no Rudolf OS beside another system: refused, nothing changed" "$(e "$o" | grep -q '^rc=5$' && [ "$(cksum < $W/win.img)" = "$c1" ] && echo 1)" "$o"
cp $W/win.img $W/fake.img; $W/gptadd $W/fake.img --expect "$X" --add 854016:1843199:linux:Basic_data_partition >/dev/null
python3 -I - $W/fake.img <<'X'
import sys, struct, zlib
f = open(sys.argv[1], 'r+b'); f.seek(1024 + 4 * 128); e = bytearray(f.read(128))
e[0:16] = bytes.fromhex('a2a0d0ebe5b9334487c068b6b72699c7')   # (Windows' data kind, named RUDOLFDATA: not Rudolf OS's)
e[56:128] = 'RUDOLFDATA'.encode('utf-16-le').ljust(72, b'\0'); f.seek(1024 + 4 * 128); f.write(e)
f.seek(1024); ents = f.read(128 * 128); f.seek(512); h = bytearray(f.read(92)); struct.pack_into('<I', h, 88, zlib.crc32(ents)); struct.pack_into('<I', h, 16, 0); struct.pack_into('<I', h, 16, zlib.crc32(bytes(h))); f.seek(512); f.write(h)
X
c2=$(cksum < $W/fake.img); o=$(R $W/fake.img --yes)
ok "4. a partition named RUDOLFDATA that is not of Rudolf OS's kind is not taken for one (refused: no Rudolf OS there), nothing changed" "$(e "$o" | grep -q '^rc=[56]$' && [ "$(cksum < $W/fake.img)" = "$c2" ] && echo 1)" "$o"
cp $W/bes.img $W/bad.img; printf 'xx' | dd of=$W/bad.img bs=1 seek=$((1024 + 5 * 128 + 40)) conv=notrunc status=none; c3=$(cksum < $W/bad.img); o=$(R $W/bad.img --yes)
ok "5. a table that cannot be trusted (an entry changed behind its checksum): refused, nothing changed" "$(e "$o" | grep -q '^rc=6$' && [ "$(cksum < $W/bad.img)" = "$c3" ] && echo 1)" "$o"
o=$(R $W/bes.img --yes); L1=$($W/gpt list $W/bes.img 1)
ok "6. removed: Rudolf OS's three partitions taken out, the table exactly the one before it was installed, Windows' four partitions byte for byte as they were" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q 'partitions 5 (RUDOLFBOOT), 6 (RUDOLFMEDIA) and 7 (RUDOLFDATA); the drive.s 4 other partitions are left as they are' && [ "$L1" = "$L0" ] && [ "$(sums $W/bes.img)" = "$S0" ] && echo 1)" "$o / $L1"
ok "7. ...each one's start cleared first: no file system or boot image is seen where they were" "$(! dd if=$W/bes.img bs=512 skip=1050624 count=65536 status=none | blkid -p - 2>/dev/null | grep -q ext4 && [ -z "$(dd if=$W/bes.img bs=512 skip=985088 count=1 status=none | tr -d '\0')" ] && echo 1)"
ok "8. ...and it says the space is unallocated, and that Extend Volume reaches it only when nothing lies between (never promised)" "$(e "$o" | grep -q 'Its space (483 MiB) is unallocated now' && e "$o" | grep -q 'Extend Volume reaches it only when nothing lies between' && echo 1)" "$o"
ok "9. besiderm.sh clears only the three partitions it found by name and kind, from the table's own places, then takes out only them" "$(grep -q 'fp RUDOLFBOOT esp' $LIB/besiderm.sh && grep -q 'fp RUDOLFDATA "linux rudolfdata"' $LIB/besiderm.sh && grep -q -- '--remove "\$P1" --remove "\$P2" --remove "\$P3"' $LIB/besiderm.sh && [ "$(grep -c 'of="\$DEV"' $LIB/besiderm.sh)" = 1 ] && echo 1)"
e "$((N-F))/$N passed"; [ $F = 0 ]
