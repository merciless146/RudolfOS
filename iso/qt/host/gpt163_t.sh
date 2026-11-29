#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3, step 1): rudolf-gpt reads what is on a drive -- the GPT (both copies checked),
# each partition's kind (Windows, BitLocker, its recovery, the EFI system partition, another Linux, Rudolf OS's own data), the
# unallocated areas large enough for Rudolf OS, and an EFI system partition's FAT (its room, the folders in \EFI\) -- and
# writes nothing. Made-up drives (fixtures/mkgpt.py: small sparse files; every CRC32 right unless a case breaks one); where
# sgdisk, mkfs.vfat and mtools are there, tables and file systems made by those tools too, so the reader is checked against a
# writer that is not its own.   sh gpt163_t.sh   (about a second)
HERE=$(cd "$(dirname "$0")" && pwd); SRC=$HERE/../../sys/rudolf-gpt.c
command -v gcc >/dev/null && command -v python3 >/dev/null || { echo "SKIP: needs gcc and python3"; exit 0; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then printf "PASS %s\n" "$1"; else printf "FAIL %s%s\n" "$1" "${3:+ - $3}"; F=$((F+1)); fi; }
. "$HERE/../../systools/hardflags.sh"
gcc -O2 -Wall -Wextra -Werror $HARD -o "$W/g" "$SRC" 2>"$W/cc" || { cat "$W/cc"; echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
G=$W/g
TOOLS=1; for t in sgdisk mkfs.vfat mmd mcopy minfo; do command -v $t >/dev/null || TOOLS=0; done

# a laptop as it comes, made small: EFI 100 MB, MSR 16 MB, Windows, its recovery at the end, and room made in Disk Management
mk "$W/a.img" 4096 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:1800:Basic_data_partition winrecovery:3000:500:Recovery
o=$($G list "$W/a.img" 256)
ok "1. Windows' own layout: the drive, each partition by kind and name" "$(echo "$o" | grep -q '^disk 8388608 512 gpt$' && echo "$o" | grep -q '^part 1 2048 206847 esp EFI_system_partition$' && echo "$o" | grep -q '^part 2 .* msr ' && echo "$o" | grep -q '^part 3 239616 3926015 windows Basic_data_partition$' && echo "$o" | grep -q '^part 4 6144000 7167999 winrecovery Recovery$' && echo 1)" "$o"
ok "2. ...the space Disk Management freed, between Windows and its recovery, from a whole MiB, whole MiB only; and after the last" "$(echo "$o" | grep -q '^free 3926016 6143999 1083$' && echo "$o" | grep -q '^free 7168000 8386559 595$' && [ "$(echo "$o" | grep -c '^free ')" = 2 ] && echo 1)" "$o"
o=$($G list "$W/a.img")
ok "3. ...and by default only an area of 16 GB or more: none here" "$(! echo "$o" | grep -q '^free ' && echo 1)" "$o"
mk "$W/big.img" 40960 esp:1:100 msr:101:16 windows:117:20000 winrecovery:40000:900
o=$($G list "$W/big.img")
ok "4. a 40 GB drive (sparse) with 19 GB made free: that one area, by default" "$([ "$(echo "$o" | grep -c '^free ')" = 1 ] && echo "$o" | grep -q '^free 41199616 81919999 19883$' && echo 1)" "$o"
o=$($G list "$W/a.img" 1)
ok "5. a smaller minimum lists the small gaps too, never the space before the first MiB" "$(echo "$o" | grep '^free ' | awk '$2 < 2048{bad=1} END{exit bad}' && [ "$(echo "$o" | grep -c '^free ')" -ge 2 ] && echo 1)" "$o"
mk "$W/b.img" 1024 esp:1:260 msr:261:16 bitlocker:277:500 rudolfdata:777:200
o=$($G list "$W/b.img" 1)
ok "6. BitLocker (its first bytes, not its type) and a Rudolf OS data partition already there: each said as what it is" "$(echo "$o" | grep -q '^part 3 .* bitlocker ' && echo "$o" | grep -q '^part 4 .* rudolfdata ' && echo 1)" "$o"
mk "$W/c.img" 1024 esp:1:100 fat:101:100 data:201:100 linux:301:100 swap:401:100
o=$($G list "$W/c.img" 1)
ok "7. a FAT data partition, an empty basic data one, another Linux and its swap: none taken for Windows" "$(echo "$o" | grep -q '^part 2 .* fat ' && echo "$o" | grep -q '^part 3 .* data ' && echo "$o" | grep -q '^part 4 .* linux ' && echo "$o" | grep -q '^part 5 .* swap ' && ! echo "$o" | grep -q windows && echo 1)" "$o"
all=; for b in bad-header bad-entries overlap bad-backup no-backup backup-moved; do mk "$W/$b.img" 1024 --$b esp:1:100 windows:101:200; all="$all$($G list "$W/$b.img" 1; echo "rc=$?")
"; done
ok "8. a damaged table (either header's or entries' checksum, the backup missing, damaged or not at the end, two partitions overlapping): said so, exit 1, no partition and no free area" "$(echo "$all" | grep -q "^bad the GPT header's checksum" && echo "$all" | grep -q "^bad the partition entries' checksum" && echo "$all" | grep -q '^bad two partitions overlap' && echo "$all" | grep -q '^bad the backup GPT header is missing or damaged' && [ "$(echo "$all" | grep -c '^bad the backup GPT header is missing')" = 2 ] && echo "$all" | grep -q "^bad the backup GPT is not at the drive's end" && [ "$(echo "$all" | grep -c '^rc=1$')" = 6 ] && ! echo "$all" | grep -q '^free \|^part ' && echo 1)" "$all"
mk "$W/m.img" 64 --mbr; o=$($G list "$W/m.img"); mk "$W/h.img" 1024 --hybrid esp:1:100 windows:101:200; o2=$($G list "$W/h.img" 1)
ok "9. an old MBR drive: said so and nothing else; a hybrid MBR beside a GPT: noted" "$([ "$o" = 'disk 131072 512 mbr' ] && echo "$o2" | grep -q '^note hybrid-mbr$' && echo 1)" "$o / $o2"
mk "$W/full.img" 1024 esp:1:100 windows:101:900; o=$($G list "$W/full.img" 64)
ok "10. no room made: no free area" "$(! echo "$o" | grep -q '^free ' && echo 1)" "$o"
python3 -I - "$W/n.img" <<'P'
import sys, struct, zlib, uuid
f = open(sys.argv[1], 'wb'); n = 64 * 2048; f.truncate(n * 512)
e = bytearray(128 * 128); e[0:128] = uuid.UUID('EBD0A0A2-B9E5-4433-87C0-68B6B72699C7').bytes_le + uuid.uuid4().bytes_le + struct.pack('<QQQ', 2048, 4095, 0) + 'Name\nwith\x1b[31m escape'.encode('utf-16-le').ljust(72, b'\0')
d = uuid.uuid4().bytes_le; c = zlib.crc32(bytes(e)) & 0xffffffff
def h(my, alt, pe):
    b = bytearray(struct.pack('<8sIIIIQQQQ16sQIII', b'EFI PART', 0x10000, 92, 0, 0, my, alt, 34, n - 34, d, pe, 128, 128, c))
    b[16:20] = struct.pack('<I', zlib.crc32(bytes(b)) & 0xffffffff); return bytes(b)
f.seek(446); f.write(struct.pack('<B3sB3sII', 0, b'\0\0\0', 0xEE, b'\0\0\0', 1, n - 1)); f.seek(510); f.write(b'\x55\xaa')
f.seek(512); f.write(h(1, n - 1, 2)); f.seek(1024); f.write(bytes(e)); f.seek((n - 33) * 512); f.write(bytes(e)); f.write(h(n - 1, 1, n - 33))
P
o=$($G list "$W/n.img")
ok "11. a partition's name is one line of plain text, whatever it holds (a new line, an escape)" "$(echo "$o" | grep -q '^part 1 2048 4095 data Name?with?\[31m_escape$' && [ "$(echo "$o" | wc -l)" = 3 ] && echo 1)" "$o"

if [ $TOOLS = 1 ]; then
	# a table made by sgdisk, not by this test: read as sgdisk reads it
	truncate -s 2G "$W/s.img"; sgdisk -n 1:1M:+260M -t 1:EF00 -c 1:EFI -n 2:0:+16M -t 2:0C01 -n 3:0:+700M -t 3:0700 -c "3:Basic data partition" -n 4:-600M:0 -t 4:8300 -c 4:ubuntu "$W/s.img" >/dev/null 2>&1
	o=$($G list "$W/s.img" 1); s=$(sgdisk -p "$W/s.img"); ours=$(echo "$o" | awk '/^part/{print $2, $3, $4}' | tr '\n' ' '); theirs=$(echo "$s" | awk '$1 ~ /^[0-9]+$/{print $1, $2, $3}' | tr '\n' ' ')
	big=$(sgdisk -v "$W/s.img" | sed -n 's/.*the largest of which is \([0-9]*\).*/\1/p')
	ok "12. sgdisk's own table: every partition where sgdisk says, its free area the largest sgdisk names (to a MiB), the Linux one said as Linux, the empty basic data one as data" "$([ "$ours" = "$theirs" ] && echo "$o" | awk -v b="$big" '/^free/{m=$4*2048; if (m<=b && b-m<2048) f=1} END{exit !f}' && echo "$o" | grep -q '^part 4 .* linux ubuntu$' && echo "$o" | grep -q '^part 3 .* data Basic_data_partition$' && echo 1)" "$o / $ours / $theirs / $big"
	# every partition type sgdisk knows by code that the reader names, so each GUID is checked against a table not its own
	truncate -s 256M "$W/k.img"; a=; i=1; for c in ef00 0c01 0700 2700 8300 8200 8304 8305 8302 8306 8e00 8309 fd00 ea00 a503; do a="$a -n $i:0:+8M -t $i:$c"; i=$((i+1)); done
	sgdisk $a "$W/k.img" >/dev/null 2>&1; o=$($G list "$W/k.img" 1 | awk '/^part/{printf "%s ", $5}')
	ok "12b. each kind by its type, as sgdisk writes it: EFI, Microsoft reserved, basic data, Windows RE, Linux (file system, swap, both roots, /home, /srv, LVM, LUKS, RAID, XBOOTLDR), a BSD's as another" "$([ "$o" = 'esp msr data winrecovery linux swap linux linux linux linux linux linux linux linux other ' ] && echo 1)" "$o"
	# an EFI system partition as Windows leaves it, made by mkfs.vfat and mtools, in partition 1 of drive a
	head -c 1500000 /dev/urandom > "$W/bm.efi"
	mkfs.vfat -C -F 32 -n SYSTEM "$W/esp.img" 102400 >/dev/null && mmd -i "$W/esp.img" ::/EFI ::/EFI/Microsoft ::/EFI/Microsoft/Boot ::/EFI/Boot ::/EFI/ubuntu "::/EFI/A long folder name" && mcopy -i "$W/esp.img" "$W/bm.efi" ::/EFI/Microsoft/Boot/bootmgfw.efi
	dd if="$W/esp.img" of="$W/a.img" bs=1M seek=1 conv=notrunc status=none
	o=$($G esp "$W/a.img" 1); fr=$(minfo -i "$W/esp.img" :: | sed -n 's/^free clusters=//p')
	ok "13. an EFI system partition's room (the free clusters minfo counts) and each system's folder in \\EFI\\, by its long name" "$(echo "$o" | grep -q "^fat FAT32 512 [0-9]* $fr\$" && echo "$o" | grep -qx 'efi Microsoft' && echo "$o" | grep -qx 'efi Boot' && echo "$o" | grep -qx 'efi ubuntu' && echo "$o" | grep -qx 'efi A long folder name' && [ "$(echo "$o" | grep -c '^efi ')" = 4 ] && echo 1)" "$o / minfo $fr"
	o=$($G esp "$W/a.img" 3; echo "rc=$?"; $G esp "$W/a.img" 7; echo "rc=$?"; cp "$W/a.img" "$W/ae.img"; printf '\001' | dd of="$W/ae.img" bs=1 seek=1100 conv=notrunc status=none; $G esp "$W/ae.img" 1; echo "rc=$?")
	ok "14. not an EFI system partition, no such partition, or the table damaged: refused, nothing of the file system read" "$(echo "$o" | grep -q '^bad that partition is not an EFI system partition' && echo "$o" | grep -q '^bad there is no such partition' && echo "$o" | grep -q "^bad the partition entries' checksum" && [ "$(echo "$o" | grep -c '^rc=1$')" = 3 ] && ! echo "$o" | grep -q '^fat \|^efi ' && echo 1)" "$o"
	for t in 12 16; do mkfs.vfat -C -F $t "$W/e$t.img" $([ $t = 12 ] && echo 4000 || echo 40000) >/dev/null; mmd -i "$W/e$t.img" ::/EFI ::/EFI/BOOT ::/loader; mcopy -i "$W/e$t.img" "$W/bm.efi" ::/EFI/BOOT/BOOTX64.EFI; done
	o12=$($G fat "$W/e12.img"); o16=$($G fat "$W/e16.img")
	# (each: the file's 733 clusters of 2048 bytes and the three folders' one each are used; the rest is free)
	ok "15. FAT12 and FAT16 (a release's start-up image is FAT12): their room, and every file with its size and path" "$(echo "$o12" | grep -q '^fat FAT12 2048 1988 1252$' && echo "$o12" | grep -qx 'file 1500000 EFI/BOOT/BOOTX64.EFI' && echo "$o16" | grep -q '^fat FAT16 2048 19951 19215$' && echo "$o16" | grep -qx 'file 1500000 EFI/BOOT/BOOTX64.EFI' && echo 1)" "$o12 / $o16"
	cp "$W/esp.img" "$W/loop.img"; python3 -I - "$W/loop.img" <<'P'
import sys, struct
f = open(sys.argv[1], 'r+b'); b = f.read(512); rsvd = struct.unpack_from('<H', b, 14)[0]
f.seek(rsvd * 512 + 4 * 2); f.write(struct.pack('<I', 2))   # the root folder's cluster (2) says its next is itself
P
	cp "$W/esp.img" "$W/z.img"; printf '\000\000' | dd of="$W/z.img" bs=1 seek=11 conv=notrunc status=none
	cp "$W/esp.img" "$W/sm.img"; truncate -s 20M "$W/sm.img"
	o=$(timeout 10 $G fat "$W/loop.img"; echo "rc=$?"; $G fat "$W/z.img"; echo "rc=$?"; $G fat "$W/sm.img"; echo "rc=$?")
	ok "16. a damaged FAT: a loop in a folder's clusters ends (not hangs), impossible numbers and a file system larger than its partition are refused" "$(echo "$o" | grep -q '^bad a folder of the FAT file system cannot be read' && echo "$o" | grep -q "^bad the FAT file system's numbers are not possible" && echo "$o" | grep -q '^bad the FAT file system is larger than its partition' && [ "$(echo "$o" | grep -c '^rc=1$')" = 3 ] && echo 1)" "$o"
else
	for i in 12 13 14 15 16; do echo "SKIP $i. (needs sgdisk, mkfs.vfat and mtools)"; done
fi

# it writes nothing: each image is the same afterwards, the program opens every file read-only (strace, where there is one),
# and its source has no call that writes to a file
mk "$W/w.img" 256 esp:1:100 msr:101:16 windows:117:50 winrecovery:200:20
[ -f "$W/esp.img" ] && dd if="$W/esp.img" of="$W/w.img" bs=1M seek=1 conv=notrunc status=none
mk "$W/wb.img" 64 --bad-entries esp:1:10 windows:11:20
sum0=$(sha256sum "$W/w.img" "$W/wb.img" | sha256sum)
$G list "$W/w.img" >/dev/null; $G list "$W/w.img" 1 >/dev/null; $G esp "$W/w.img" 1 >/dev/null; $G list "$W/wb.img" >/dev/null; $G esp "$W/wb.img" 1 >/dev/null
st=1; if command -v strace >/dev/null; then
	strace -f -qq -e trace=openat,open,creat,write,pwrite64,pwritev,pwritev2,writev,truncate,ftruncate,fallocate -o "$W/tr" $G esp "$W/w.img" 1 >/dev/null 2>&1 || true
	grep -q 'w.img' "$W/tr" && ! grep -E 'w\.img.*O_(WRONLY|RDWR|CREAT|TRUNC)|creat\(|truncate|fallocate' "$W/tr" | grep -q . && ! grep -E '(write|writev|pwrite64|pwritev2?)\(([3-9]|[1-9][0-9])' "$W/tr" | grep -q . || st=0
fi
ok "17. it writes nothing: the drives are the same afterwards, every file opened read-only and nothing written but its output (strace), and no write in its code" "$([ "$(sha256sum "$W/w.img" "$W/wb.img" | sha256sum)" = "$sum0" ] && [ $st = 1 ] && grep -q 'O_RDONLY | O_CLOEXEC' "$SRC" && ! sed 's|/\*.*\*/||; s|^ \*.*||' "$SRC" | grep -E '\b(pwrite|pwritev|write|fwrite|fputs?\s*\([^)]*,\s*[a-z]+\)|O_RDWR|O_WRONLY|O_CREAT|ftruncate|mount)\b' | grep -v 'fputs\?(.*stdout)' | grep -q . && echo 1)" "$(cat "$W/tr" 2>/dev/null | grep -v ENOENT | head -20)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
