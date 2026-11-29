#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 6, installing beside Windows, step 1): rudolf-gpt reads what is on a drive -- the GPT, each
# partition's kind (Windows, BitLocker, its recovery, the EFI system partition, Rudolf OS's own data) and the unallocated areas
# large enough for Rudolf OS -- and writes nothing. Made-up drives (fixtures/mkgpt.py: sparse files, both CRC32s right unless
# a case breaks one).   sh gpt163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SRC=$HERE/../../sys/rudolf-gpt.c
command -v gcc >/dev/null && command -v python3 >/dev/null || { echo "SKIP: needs gcc and python3"; exit 0; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Werror -o $W/g $SRC 2>$W/cc || { cat $W/cc; echo "FAIL build"; exit 1; }
mk() { python3 -I $HERE/fixtures/mkgpt.py "$@"; }
G=$W/g
# a laptop as it comes: EFI 100 MB, MSR 16 MB, Windows, its recovery at the end -- and 40 GB made free in Disk Management
mk $W/a.img 262144 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:180000:Basic_data_partition winrecovery:221196:900:Recovery
o=$($G list $W/a.img)
ok "1. Windows' own layout: the drive, each partition by kind and name" "$(echo "$o" | grep -q '^disk 536870912 512 gpt$' && echo "$o" | grep -q '^part 1 2048 206847 esp EFI_system_partition$' && echo "$o" | grep -q '^part 2 .* msr ' && echo "$o" | grep -q '^part 3 .* windows Basic_data_partition$' && echo "$o" | grep -q '^part 4 .* winrecovery Recovery$' && echo 1)" "$o"
ok "2. ...and the space Disk Management freed, between Windows and its recovery, from a whole MiB" "$(echo "$o" | grep -q '^free 368885760 453005311 41076$' && echo 1)" "$o"
ok "3. ...the space after the last partition too, when there is 16 GB of it" "$(echo "$o" | grep -c '^free ' | grep -qx 1 && echo 1)" "$o"
o=$($G list $W/a.img 1)
ok "4. a smaller minimum (MIN_MIB) also lists the small gaps -- never the space before the first partition's MiB" "$(echo "$o" | grep '^free ' | awk '$2 < 2048{bad=1} END{exit bad}' && [ "$(echo "$o" | grep -c '^free ')" -ge 2 ] && echo 1)" "$o"
mk $W/b.img 131072 esp:1:260 msr:261:16 bitlocker:277:100000 rudolfdata:100277:20000
o=$($G list $W/b.img)
ok "5. BitLocker (its first bytes, not its type) and a Rudolf OS data partition already there: each said as what it is" "$(echo "$o" | grep -q '^part 3 .* bitlocker ' && echo "$o" | grep -q '^part 4 .* rudolfdata ' && echo 1)" "$o"
mk $W/c.img 65536 esp:1:100 fat:101:1000 data:1101:500 linux:1601:500
o=$($G list $W/c.img)
ok "6. a FAT data partition, an empty basic data partition and another Linux one are not taken for Windows" "$(echo "$o" | grep -q '^part 2 .* fat ' && echo "$o" | grep -q '^part 3 .* data ' && echo "$o" | grep -q '^part 4 .* linux ' && ! echo "$o" | grep -q windows && echo 1)" "$o"
for b in bad-header bad-entries overlap; do mk $W/$b.img 65536 --$b esp:1:100 windows:101:2000; done
o=$($G list $W/bad-header.img; $G list $W/bad-entries.img; $G list $W/overlap.img)
ok "7. a damaged table (the header's or the entries' checksum, two partitions overlapping) is said so, and no free area is offered" "$(echo "$o" | grep -q "^bad the GPT header's checksum" && echo "$o" | grep -q "^bad the partition entries' checksum" && echo "$o" | grep -q '^bad two partitions overlap' && ! echo "$o" | grep -q '^free ' && echo 1)" "$o"
mk $W/m.img 65536 --mbr; o=$($G list $W/m.img)
ok "8. an old MBR drive: said so (beside Windows needs GPT and UEFI), nothing else" "$([ "$o" = 'disk 134217728 512 mbr' ] && echo 1)" "$o"
mk $W/full.img 65536 esp:1:100 windows:101:65000; o=$($G list $W/full.img)
ok "9. no room made: no free area" "$(! echo "$o" | grep -q '^free ' && echo 1)" "$o"
sum0=$(sha256sum $W/a.img | cut -c1-64); $G list $W/a.img >/dev/null; $G list $W/a.img 1 >/dev/null
ok "10. it writes nothing: the drive is the same afterwards, and the program opens it read-only with no write in its code" "$([ "$(sha256sum $W/a.img | cut -c1-64)" = "$sum0" ] && grep -q 'O_RDONLY | O_CLOEXEC' $SRC && ! grep -E '\b(pwrite|write|fwrite|O_RDWR|O_WRONLY)\b' $SRC | grep -v '^ \*\|/\*' >/dev/null && echo 1)" "$(grep -n -E '\b(pwrite|write|fwrite|O_RDWR|O_WRONLY)\b' $SRC)"
python3 -I - $W/n.img <<'P'
import sys, struct, zlib, uuid
f = open(sys.argv[1], 'wb'); n = 65536 * 2048; f.truncate(n * 512)
e = bytearray(128 * 128); e[0:128] = uuid.UUID('EBD0A0A2-B9E5-4433-87C0-68B6B72699C7').bytes_le + uuid.uuid4().bytes_le + struct.pack('<QQQ', 2048, 4095, 0) + 'Name\nwith\x1b[31m escape'.encode('utf-16-le').ljust(72, b'\0')
h = bytearray(struct.pack('<8sIIIIQQQQ16sQIII', b'EFI PART', 0x10000, 92, 0, 0, 1, n - 1, 34, n - 34, uuid.uuid4().bytes_le, 2, 128, 128, zlib.crc32(bytes(e)) & 0xffffffff))
h[16:20] = struct.pack('<I', zlib.crc32(bytes(h)) & 0xffffffff)
f.seek(510); f.write(b'\x55\xaa'); f.seek(512); f.write(bytes(h)); f.seek(1024); f.write(bytes(e))
P
o=$($G list $W/n.img)
ok "11. a partition's name is one line of plain text, whatever it holds (a new line, an escape)" "$(echo "$o" | grep -q '^part 1 2048 4095 data Name?with?\[31m_escape$' && [ "$(echo "$o" | wc -l)" = 3 ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
