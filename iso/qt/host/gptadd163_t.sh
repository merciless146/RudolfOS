#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3, the writing step; option B): rudolf-gptadd adds Rudolf OS's two partitions
# (RUDOLFBOOT, an EFI system partition of its own, and RUDOLFDATA) in a drive's free area and changes nothing else. On
# made-up drives (fixtures/mkgpt.py; and sgdisk's own tables where sgdisk is installed): only the four sectors that hold the
# two headers and the new entries change, libblkid (partx) and rudolf-gpt both read the new table, sgdisk verifies it; and
# every refusal leaves the drive exactly as it was: a table other than the plan's, a damaged or MBR or hybrid table, a
# partition over another or outside the usable area or not on whole MiB, the two over each other, no empty entry, a kind or
# name it does not take. --dry-run opens the drive read-only (strace).   sh gptadd163_t.sh   (needs gcc, python3, partx)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..
for t in gcc python3 partx; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; N=0; F=0
e() { printf "%s\n" "$*"; }
ok() { N=$((N+1)); if [ "$2" = 1 ]; then printf "PASS %s\n" "$1"; else printf "FAIL %s%s\n" "$1" "${3:+ - $3}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Wextra -Werror -o "$W/ga" "$ISO/sys/rudolf-gptadd.c" && gcc -O2 -Wall -Werror -o "$W/g" "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
tab() { "$W/g" list "$1" 1 | awk '$1=="table"{print $2":"$3}'; }
ch() { cmp -l "$1" "$2" | awk -v s="${3:-512}" '{print int(($1-1)/s)}' | uniq | tr '\n' ' ' | sed 's/ $//'; }   # the sectors that differ
A() { "$W/ga" "$@" 2>&1; echo "rc=$?"; }

# ---- Windows' drive, room made in Disk Management: RUDOLFBOOT (256 MiB) and RUDOLFDATA in the free area
mk "$W/win.img" 1024 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:900:100:Recovery
cp "$W/win.img" "$W/win0.img"; X=$(tab "$W/win.img")
o=$(A "$W/win.img" --expect "$X" --add 854016:1378303:esp:RUDOLFBOOT --add 1378304:1843199:linux:RUDOLFDATA)
ok "1. Windows' drive: the two partitions added as entries 5 and 6, in the free area" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^added 5 854016 1378303 esp ' && e "$o" | grep -q '^added 6 1378304 1843199 linux ' && echo 1)" "$o"
ok "2. ...and nothing else changed: only the two headers and the one sector of entries in each copy" "$([ "$(ch "$W/win0.img" "$W/win.img")" = "1 3 2097120 2097151" ] && echo 1)" "$(ch "$W/win0.img" "$W/win.img")"
p=$(partx -s -g -o NR,START,END,TYPE,NAME "$W/win.img" | awk '{print $1, $2, $3, $4, $5}' | tr '\n' ';')
ok "3. libblkid (partx) reads the new table: the four of Windows' as they were, RUDOLFBOOT an EFI system partition, RUDOLFDATA a Linux file system" \
  "$(e "$p" | grep -q '^1 2048 206847 c12a7328-f81f-11d2-ba4b-00a0c93ec93b EFI_system_partition;2 206848 239615 e3c9e316-0b5c-4db8-817d-f92df00215ae Microsoft_reserved_partition;3 239616 854015 ebd0a0a2-b9e5-4433-87c0-68b6b72699c7 Basic_data_partition;4 1843200 2047999 de94bba4-06d1-4d40-a16a-bfd50179d6ac Recovery;5 854016 1378303 c12a7328-f81f-11d2-ba4b-00a0c93ec93b RUDOLFBOOT;6 1378304 1843199 0fc63daf-8483-4772-8e79-3d69d8477de4 RUDOLFDATA;$' && echo 1)" "$p"
l=$("$W/g" list "$W/win.img" 1)
ok "4. ...and so does rudolf-gpt, which checks both copies whole; the table line it prints is the one the writer printed" "$(e "$l" | grep -q '^part 5 854016 1378303 esp RUDOLFBOOT$' && e "$l" | grep -q '^part 6 1378304 1843199 linux RUDOLFDATA$' && ! e "$l" | grep -q '^bad' && [ "table $(tab "$W/win.img" | tr : ' ')" = "$(e "$o" | grep '^table ')" ] && echo 1)" "$l"
cp "$W/win0.img" "$W/win3.img"; o3=$(A "$W/win3.img" --expect "$X" --add 854016:1378303:esp:RUDOLFBOOT --add 1378304:1640447:linux:RUDOLFMEDIA --add 1640448:1843199:linux:RUDOLFDATA)
ok "4b. the three of 2026-12-01 (RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA) as entries 5, 6 and 7, and again only the headers and one sector of entries in each copy" "$(e "$o3" | grep -q '^rc=0$' && e "$o3" | grep -q '^added 7 1640448 1843199 linux ' && [ "$(ch "$W/win0.img" "$W/win3.img")" = "1 3 2097120 2097151" ] && "$W/g" list "$W/win3.img" 1 | grep -q '^part 6 1378304 1640447 linux RUDOLFMEDIA$' && echo 1)" "$o3 $(ch "$W/win0.img" "$W/win3.img")"
X3=$("$W/g" list "$W/win3.img" 1 | awk '$1=="table"{print $2 ":" $3}'); cp "$W/win3.img" "$W/win3b.img"
o4=$(A "$W/win3b.img" --expect "$X3" --remove 3; A "$W/win3b.img" --expect "$X3" --remove 1)
ok "4c. --remove: Windows' own partition (3) and its EFI system partition (1) are never taken out, the drive unchanged" "$([ "$(e "$o4" | grep -c '^rc=4$')" = 2 ] && e "$o4" | grep -q 'partition 3 is not one of Rudolf OS.s own' && cmp -s "$W/win3.img" "$W/win3b.img" && echo 1)" "$o4"
o4=$(A "$W/win3b.img" --expect "$X3" --remove 5 --remove 6 --remove 7)
ok "4d. --remove 5 6 7 (Rudolf OS's three): taken out, and the drive is byte for byte as before they were added" "$(e "$o4" | grep -q '^rc=0$' && e "$o4" | grep -q '^removed 7 RUDOLFDATA$' && cmp -s "$W/win0.img" "$W/win3b.img" && echo 1)" "$o4"
G=$(e "$o" | awk '/^added/{print $6}' | tr '\n' ' ')
ok "5. each new partition has a GUID of its own (version 4), unlike every other" "$(set -- $G; [ "$1" != "$2" ] && e "$1 $2" | grep -qE '^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12} [0-9A-F]{8}-[0-9A-F]{4}-4' && [ "$(partx -s -g -o UUID "$W/win.img" | sort -u | wc -l)" = 6 ] && echo 1)" "$G"
if command -v sgdisk >/dev/null; then v=$(sgdisk -v "$W/win.img" 2>&1); ok "6. sgdisk verifies the new table: no problems" "$(e "$v" | grep -q 'No problems found' && echo 1)" "$v"
else ok "6. (sgdisk not installed here: verified by libblkid and rudolf-gpt above)" 1; fi
o=$(A "$W/win.img" --expect "$X" --add 2048000:2095103:linux:SECOND); S1=$(cksum < "$W/win.img")
ok "7. the plan's old table again (it has moved since): refused, the drive unchanged" "$(e "$o" | grep -q '^rc=3$' && e "$o" | grep -q 'not the one the plan read' && e "$o" | grep -q '^Nothing was written.$' && [ "$(cksum < "$W/win.img")" = "$S1" ] && echo 1)" "$o"

# ---- every refusal leaves the drive as it was
cp "$W/win0.img" "$W/r.img"; R=$(tab "$W/r.img"); S0=$(cksum < "$W/r.img")
same() { [ "$(cksum < "$W/r.img")" = "$S0" ]; }
o=$(A "$W/r.img" --expect "$R" --add 851968:1378303:esp:RUDOLFBOOT)
ok "8. a partition over Windows' (by one MiB): refused, nothing written" "$(e "$o" | grep -q '^rc=4$' && e "$o" | grep -q 'lies over partition 3' && same && echo 1)" "$o"
o=$(A "$W/r.img" --expect "$R" --add 854017:1378303:esp:RUDOLFBOOT; A "$W/r.img" --expect "$R" --add 854016:1378302:esp:RUDOLFBOOT)
ok "9. not on whole MiB (its start, or its end): refused" "$([ "$(e "$o" | grep -c '^rc=4$')" = 2 ] && e "$o" | grep -q 'does not start and end on whole MiB' && same && echo 1)" "$o"
o=$(A "$W/r.img" --expect "$R" --add 2097152:2101247:linux:OUT; A "$W/r.img" --expect "$R" --add 0:2047:linux:MBR)
ok "10. outside the usable area (past the backup table, or over the MBR and the primary table): refused" "$([ "$(e "$o" | grep -c '^rc=4$')" = 2 ] && e "$o" | grep -q 'outside the drive.s usable space' && same && echo 1)" "$o"
o=$(A "$W/r.img" --expect "$R" --add 854016:1378303:esp:RUDOLFBOOT --add 1376256:1843199:linux:RUDOLFDATA)
ok "11. the two over each other: refused, neither written" "$(e "$o" | grep -q '^rc=4$' && e "$o" | grep -q 'over each other' && same && echo 1)" "$o"
o=$(A "$W/r.img" --expect "$R" --add 854016:1378303:ntfs:X; A "$W/r.img" --expect "$R" --add 854016:1378303:esp:; A "$W/r.img" --expect "$R" --add "854016:1378303:esp:$(printf 'A\033B')"; A "$W/r.img" --expect "$R" --add 854016:1378303:esp:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijk)
ok "12. a kind other than esp or linux, an empty name, a name with an escape, a name of 37: each refused (usage)" "$([ "$(e "$o" | grep -c '^rc=2$')" = 4 ] && same && echo 1)" "$o"
o=$(A "$W/r.img" --expect "$R" --add 854016:1378303:esp:A --add 1378304:1574911:linux:B --add 1574912:1705983:linux:C --add 1705984:1843199:linux:D)
ok "13. a fourth partition: refused (three at most: RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA)" "$(e "$o" | grep -q '^rc=2$' && e "$o" | grep -q 'at most three' && same && echo 1)" "$o"
for b in bad-header bad-entries bad-backup no-backup backup-moved overlap hybrid; do mk "$W/$b.img" 256 --$b esp:1:20 windows:21:100; done; mk "$W/mbr.img" 64 --mbr
o=; for b in bad-header bad-entries bad-backup no-backup backup-moved overlap hybrid mbr; do c0=$(cksum < "$W/$b.img"); o="$o$(A "$W/$b.img" --expect 00000000:00000000 --add 245760:262143:linux:X | tr '\n' ' ')"; [ "$(cksum < "$W/$b.img")" = "$c0" ] || o="$o CHANGED:$b"; o="$o
"; done
ok "14. a damaged table (either header, either copy of the entries, the backup moved, two partitions over each other), an MBR or a hybrid MBR: refused, each drive unchanged" "$([ "$(e "$o" | grep -c 'rc=3')" = 8 ] && ! e "$o" | grep -q CHANGED && e "$o" | grep -q 'hybrid MBR' && echo 1)" "$o"
# the backup entries made to differ from the primary while each copy's own CRC... the header's CRC names the primary's: refused
cp "$W/win0.img" "$W/d.img"; printf 'X' | dd of="$W/d.img" bs=1 seek=$((2097120 * 512 + 600)) conv=notrunc status=none; c0=$(cksum < "$W/d.img")
o=$(A "$W/d.img" --expect "$(tab "$W/win0.img")" --add 854016:1378303:esp:RUDOLFBOOT)
ok "15. the backup's entries not the primary's: refused, unchanged" "$(e "$o" | grep -q '^rc=3$' && [ "$(cksum < "$W/d.img")" = "$c0" ] && echo 1)" "$o"
# no empty entry: 128 partitions of 1 MiB
a=; for i in $(seq 1 128); do a="$a data:$i:1"; done; mk "$W/full.img" 256 $a; c0=$(cksum < "$W/full.img")
o=$(A "$W/full.img" --expect "$(tab "$W/full.img")" --add 409600:411647:linux:X)
ok "16. every one of the 128 entries in use: refused, unchanged" "$(e "$o" | grep -q '^rc=4$' && e "$o" | grep -q 'no empty entry' && [ "$(cksum < "$W/full.img")" = "$c0" ] && echo 1)" "$o"

# ---- --dry-run, 4096-byte sectors, a table sgdisk made
o=$(A "$W/r.img" --expect "$R" --dry-run --add 854016:1378303:esp:RUDOLFBOOT --add 1378304:1843199:linux:RUDOLFDATA)
ok "17. --dry-run says what it would add, and writes nothing" "$(e "$o" | grep -q '^would-add 5 854016 1378303 esp ' && e "$o" | grep -q '^would-add 6 ' && e "$o" | grep -q '^rc=0$' && same && echo 1)" "$o"
if command -v strace >/dev/null; then st=$(strace -f -e trace=openat,open,creat "$W/ga" "$W/r.img" --expect "$R" --dry-run --add 854016:1378303:esp:RUDOLFBOOT 2>&1 >/dev/null | grep 'r\.img')
	ok "18. ...opening the drive read-only (strace)" "$(e "$st" | grep -q 'O_RDONLY' && ! e "$st" | grep -qE 'O_RDWR|O_WRONLY' && echo 1)" "$st"
else ok "18. (strace not installed here)" 1; fi
# a drive of 4096-byte sectors, as a loop device (root only: elsewhere this case is skipped)
mk "$W/k.img" 1024 --sector4k esp:1:100 windows:101:300; cp "$W/k.img" "$W/k0.img"
L=$(losetup -f --show -b 4096 "$W/k.img" 2>/dev/null)
if [ -b "$L" ]; then
	# in 4096-byte sectors 1 MiB is 256 sectors: the free area from 401 MiB
	o=$(A "$L" --expect "$(tab "$L")" --add 102656:168191:esp:RUDOLFBOOT --add 168192:261887:linux:RUDOLFDATA); l=$("$W/g" list "$L" 1); losetup -d "$L"
	ok "19. 4096-byte sectors (a loop device, opened O_EXCL): added, and only the headers and the entries' sectors changed" "$(e "$o" | grep -q '^rc=0$' && [ "$(ch "$W/k0.img" "$W/k.img" 4096 | wc -w)" = 4 ] && e "$l" | grep -q '^part 4 168192 261887 linux RUDOLFDATA$' && echo 1)" "$o / $(ch "$W/k0.img" "$W/k.img" 4096)"
else ok "19. (no loop device here, for 4096-byte sectors)" 1; fi
if command -v sgdisk >/dev/null; then
	truncate -s 1G "$W/sg.img"; sgdisk -n 1:1M:+100M -t 1:EF00 -c 1:EFI -n 2:0:+300M -t 2:8300 -c 2:root "$W/sg.img" >/dev/null 2>&1; cp "$W/sg.img" "$W/sg0.img"
	F2=$("$W/g" list "$W/sg.img" 256 | awk '$1=="free"{print $2, $3; exit}'); set -- $F2
	o=$(A "$W/sg.img" --expect "$(tab "$W/sg.img")" --add "$1:$(($1 + 524287)):esp:RUDOLFBOOT" --add "$(($1 + 524288)):$2:linux:RUDOLFDATA"); v=$(sgdisk -v "$W/sg.img" 2>&1)
	ok "20. a table sgdisk made (another Linux's): added, sgdisk verifies it, its two partitions unchanged" "$(e "$o" | grep -q '^rc=0$' && e "$v" | grep -q 'No problems found' && [ "$(sgdisk -i 1 "$W/sg.img" | md5sum)" = "$(sgdisk -i 1 "$W/sg0.img" | md5sum)" ] && [ "$(sgdisk -i 2 "$W/sg.img" | md5sum)" = "$(sgdisk -i 2 "$W/sg0.img" | md5sum)" ] && echo 1)" "$o / $v"
else ok "20. (sgdisk not installed here: its tables are checked on CI)" 1; fi
# --tell N (1.6.4, the install-beside QEMU check found grow.sh's partx -u missing from the base layer): the kernel told the size
# RUDOLFDATA has in the table, the drive not written; only RUDOLFDATA, only a drive (root only: a loop device with partitions)
mk "$W/t.img" 1024 esp:1:100 rudolfdata:101:300:RUDOLFDATA
G2=$(python3 -I -c "import sys,uuid; f=open(sys.argv[1],'rb'); f.seek(1024+128+16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())" "$W/t.img")
o=$(A "$W/t.img" --tell 2)
ok "21. --tell on a drive's image (no partitions in a kernel): refused (usage)" "$(e "$o" | grep -q '^rc=2$' && echo 1)" "$o"
L=$(losetup -f --show -P "$W/t.img" 2>/dev/null)
if [ -b "$L" ] && [ -b "${L}p2" ]; then
	o=$(A "$L" --expect "$(tab "$L")" --grow 2:1230847 --guid "$G2"); s1=$(cat /sys/class/block/${L##*/}p2/size); c1=$(cksum < "$L")
	o2=$(A "$L" --tell 2); s2=$(cat /sys/class/block/${L##*/}p2/size); o3=$(A "$L" --tell 1); o4=$(A "$L" --tell 2 --expect 1:2); c2=$(cksum < "$L"); losetup -d "$L"
	ok "22. --tell 2 after a grow: the kernel sees RUDOLFDATA's new size (300 to 500 MiB), nothing written; --tell 1 (not RUDOLFDATA) refused (4), --tell with anything else refused (2)" \
	  "$(e "$o" | grep -q '^grown 2 821247 1230847$' && [ "$s1" = 614400 ] && e "$o2" | grep -q '^told 2 206848 1230847$' && e "$o2" | grep -q '^rc=0$' && [ "$s2" = 1024000 ] && e "$o3" | grep -q '^rc=4$' && e "$o4" | grep -q '^rc=2$' && [ "$c1" = "$c2" ] && echo 1)" "$o / $s1 / $o2 / $s2 / $o3 / $o4"
else [ -n "$L" ] && losetup -d "$L"; ok "22. (no loop device with partitions here: --tell is checked on CI)" 1; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
