#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): Make Rudolf OS larger (grow.sh, rudolf-gptadd --grow) on a drive's image laid
# out as Windows lays one out with Rudolf OS's three partitions beside it, on loop devices with RUDOLFDATA's ext4 mounted
# (the grow is online, as while Rudolf OS runs): the plan; the grow; every byte outside RUDOLFDATA unchanged but the end of
# its entry and the four checksums; its file system grown while mounted, its files there; a stop after the table and after
# the kernel, finished by the next start's "finish"; the refusals (another RUDOLFDATA's GUID, none recorded, an encrypted
# one, an MBR drive, too much, a bad size), each changing nothing; rudolf-gptadd --grow's own refusals.
# Needs root (loop devices with partitions, mount), gcc, python3, e2fsprogs, util-linux's partx.   sh grow164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 mkfs.ext4 resize2fs tune2fs partx losetup; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf
W=$(mktemp -d); LP=
cleanup() { umount $W/m 2>/dev/null; [ -n "$LP" ] && { partx -d $LP 2>/dev/null; losetup -d $LP 2>/dev/null; }; rm -rf "$W"; }; trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 700)}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Werror -o $W/gptadd "$ISO/sys/rudolf-gptadd.c" && gcc -O2 -Wall -Werror -o $W/gpt "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
guid() { python3 -I - "$1" "$2" <<'X'
import sys, struct, uuid
f = open(sys.argv[1], 'rb'); f.seek(1024 + (int(sys.argv[2]) - 1) * 128 + 16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())
X
}
# Windows (ESP, MSR, C:, its recovery), 1 GB freed in Windows after Rudolf OS was installed (before it), Rudolf OS's three, then 4 GB free
mk $W/d.img 6144 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:417:50:Recovery \
	esp:1500:32:RUDOLFBOOT linux:1532:16:RUDOLFMEDIA rudolfdata:1548:300:RUDOLFDATA
guid $W/d.img 7 > $W/rec
export GROW_GPT=$W/gpt GROW_GPTADD=$W/gptadd GROW_GUID=$W/rec GROW_NOHEALTH=1
attach() { LP=$(losetup -f --show $W/d.img) && partx -a $LP 2>/dev/null; PD=${LP}p7 && i=0 && while [ ! -b $PD ] && [ $i -lt 20 ]; do i=$((i+1)); timeout 0.2 tail -f /dev/null; done; mkdir -p $W/m; }
restart() { umount $W/m; partx -d $LP; losetup -d $LP; attach; mount $PD $W/m; }   # (the next start: the kernel reads the table again)
# (can this kernel grow a mounted ext4 at all? Not every sandbox lets it: then the online cases are left to GitHub's runner)
truncate -s 400M $W/p.img; mkfs.ext4 -q -F $W/p.img 200M; PL=$(losetup -f --show $W/p.img); mkdir -p $W/pm; mount $PL $W/pm; resize2fs $PL >/dev/null 2>&1
ONLINE=$([ "$(tune2fs -l $PL | awk -F: '/^Block count/{gsub(/ /,"",$2);print $2}')" -gt 51200 ] && echo 1); umount $W/pm; losetup -d $PL
[ -n "$ONLINE" ] || [ -z "$GROW_NEED_ONLINE" ] || { echo "FAIL this kernel does not grow a mounted ext4, and GROW_NEED_ONLINE asks for the online cases"; exit 1; }
[ -n "$ONLINE" ] || echo "NOTE this kernel does not grow a mounted ext4 (resize2fs: permission denied): the online cases are not run here"
attach; [ -b $PD ] || { echo "SKIP: the loop drive's partitions did not appear (partx)"; exit 0; }
mkfs.ext4 -q -F -L RUDOLFDATA $PD && mount $PD $W/m && echo "my file" > $W/m/keep.txt && sync || { echo "FAIL setup"; exit 1; }
GR() { GROW_PERSIST=$PD sh "$LIB/grow.sh" "$@" 2>&1; echo "rc=$?"; }
fsb() { tune2fs -l $PD | awk -F: '/^Block count/{gsub(/ /,"",$2);c=$2} /^Block size/{gsub(/ /,"",$2);s=$2} END{print int(c*s/1048576)}'; }
psz() { echo $(( $(cat /sys/class/block/${PD##*/}/size) / 2048 )); }
tsz() { $W/gpt list $LP 1 | awk '$1=="part" && $2==7{print ($4 - $3 + 1) / 2048}'; }
# (the drive outside RUDOLFDATA, byte for byte, except the end of its entry and the checksums: written in both copies)
snap() { sync; python3 -I - $W/d.img "$1" <<'X'
import sys, hashlib
f = open(sys.argv[1], 'rb'); M = 1 << 20; n = f.seek(0, 2) // 512
h = lambda a, b: (f.seek(a), f.read(b - a))[1]
def table(lba, ent):
    f.seek(lba * 512); x = bytearray(f.read(512)); x[16:20] = x[88:92] = b'\0\0\0\0'; f.seek(ent * 512); e = bytearray(f.read(16384)); e[6 * 128 + 40:6 * 128 + 48] = b'\0' * 8; return bytes(x) + bytes(e)
out = hashlib.sha256(h(0, 512) + table(1, 2) + h(34 * 512, 1548 * M) + table(n - 1, n - 33)).hexdigest()
open(sys.argv[2], 'w').write(out)
X
}
o=$(GR plan)
ok "1. the plan: RUDOLFDATA (partition 7, 300 MiB), 4 GB free right after it; the 1 GB freed before it shown as not usable, and why" "$(echo "$o" | grep -q '^part 7 3170304 3784703 300$' && echo "$o" | grep -q '^after 4295$' && echo "$o" | grep -q '^other ' && echo "$o" | grep -q 'can grow by up to 4 GB' && echo "$o" | grep -q 'moving a partition.s start is not done' && echo "$o" | grep -q '^rc=0$' && echo 1)" "$o"
# the refusals: each changes nothing
snap $W/s0
r1=$(GR apply 5 | tail -1); r2=$(GR apply 0 | tail -1); r3=$(GR apply x1 | tail -1)
python3 -I -c "import uuid;print(str(uuid.uuid4()).upper())" > $W/other; r4=$(GROW_GUID=$W/other GR apply max | tr '\n' ' ')
r5=$(GROW_GUID=$W/none GR apply max | tail -1); r6=$(GROW_PERSIST=/dev/mapper/rudolfdata sh $LIB/grow.sh apply max 2>&1; echo "rc=$?"); r6=$(echo $r6)
mk $W/mbr.img 64 --mbr; r7=$(GROW_PERSIST=/dev/loop99p1 GROW_TESTIMG=$W/mbr.img sh $LIB/grow.sh plan 2>&1; echo "rc=$?")
snap $W/s1
ok "2. refused, nothing changed: more than the free space after it (5), a size of 0 or not a number (2), another drive's RUDOLFDATA (its GUID not the one recorded: 5), none recorded (5), an encrypted one (6), an MBR drive (5)" "$([ "$r1 $r2 $r3" = "rc=5 rc=2 rc=2" ] && echo "$r4" | grep -q 'not the one recorded.*rc=5' && [ "$r5" = rc=5 ] && echo "$r6" | grep -q 'encrypted.*rc=6' && echo "$r7" | grep -q 'fills this drive already' && echo "$r7" | grep -q 'rc=5' && [ "$(cat $W/s0)" = "$(cat $W/s1)" ] && echo 1)" "$r1 $r2 $r3 / $r4 / $r5 / $r6 / $r7"
o=$(GROW_STOP=table GR apply 1); snap $W/s2
ok "3. a stop after the table (8): its entry's end moved (1324 MiB), the kernel and the file system as they were (300)" "$(echo "$o" | grep -q '^rc=8$' && [ "$(tsz)" = 1324 ] && [ "$(psz)" = 300 ] && [ "$(fsb)" = 300 ] && echo 1)" "$o / $(tsz) $(psz) $(fsb)"
ok "4. ...nothing else written: the MBR, both headers but their checksums, every other entry, RUDOLFDATA's own entry but its end, and every sector before it" "$([ "$(cat $W/s0)" = "$(cat $W/s2)" ] && [ "$($W/gpt list $LP 1 | awk '$1=="part" && $2==7{print $3}')" = 3170304 ] && echo 1)"
restart
if [ -n "$ONLINE" ]; then
	o=$(GR finish)
	ok "5. ...the next start's finish grows the file system into it (1324 MiB), mounted, its files there" "$(echo "$o" | grep -q '^rc=0$' && [ "$(psz)" = 1324 ] && [ "$(fsb)" -ge 1308 ] && grep -qs '^my file$' $W/m/keep.txt && echo 1)" "$o / $(psz) $(fsb)"
	F1=$(fsb); o=$(GR finish); ok "6. ...and finish with nothing to do does nothing" "$(echo "$o" | grep -q '^rc=0$' && [ "$(fsb)" = "$F1" ] && echo 1)" "$o"
	o=$(GR apply 1)
	ok "7. grown by 1 GB while mounted: the table, the kernel (rudolf-gptadd --tell), the file system online; its files there" "$(echo "$o" | grep -q '^rc=0$' && [ "$(psz)" = 2348 ] && [ "$(fsb)" -ge 2332 ] && grep -qs '^my file$' $W/m/keep.txt && mountpoint -q $W/m && echo 1)" "$o / $(psz) $(fsb)"
	o=$(GROW_STOP=kernel GR apply 1); o2=$(GR finish)
	ok "8. a stop after the kernel was told (8): finish grows the file system into it" "$(echo "$o" | grep -q '^rc=8$' && echo "$o2" | grep -q '^rc=0$' && [ "$(psz)" = 3372 ] && [ "$(fsb)" -ge 3356 ] && echo 1)" "$o / $o2 / $(psz) $(fsb)"
	# (a 6144 MiB image: its last 33 sectors hold the backup entries and header, so the last usable sector is 12582878 and
	#  the last whole MiB ends at sector 12580863, 6143 MiB; RUDOLFDATA starts at 1548 MiB: 6143 - 1548 = 4595, case 1's 300 + 4295)
	o=$(GR apply max)
	ok "9. max: into all the free space after it, to the drive's last whole MiB" "$(echo "$o" | grep -q '^rc=0$' && [ "$(psz)" = 4595 ] && [ "$(fsb)" -ge 4578 ] && echo 1)" "$o / $(psz) $(fsb)"
	o=$(GR plan); ok "10. then the plan says it cannot grow now (5), and still shows the space before it as not usable" "$(echo "$o" | grep -q '^rc=5$' && echo "$o" | grep -q 'cannot grow now' && echo "$o" | grep -q 'cannot be used' && echo 1)" "$o"
else
	o=$(GR apply 1)
	ok "5. (a kernel that cannot grow a mounted ext4) the table and the kernel grown, the file system not: said so (9), never called done" "$(echo "$o" | grep -q '^rc=9$' && echo "$o" | grep -q 'not grown' && [ "$(psz)" = 2348 ] && [ "$(fsb)" = 300 ] && echo 1)" "$o / $(psz) $(fsb)"
fi
umount $W/m; partx -d $LP; losetup -d $LP; LP=
# rudolf-gptadd --grow's own rules, on an image with a partition after RUDOLFDATA
mk $W/g.img 4096 esp:1:100:EFI_system_partition windows:117:300:Basic_data_partition rudolfdata:1548:300:RUDOLFDATA data:2000:100:Basic_data_partition
X=$($W/gpt list $W/g.img 1 | awk '$1=="table"{print $2 ":" $3}'); G3=$(guid $W/g.img 3); G2=$(guid $W/g.img 2); c0=$(cksum < $W/g.img)
A() { $W/gptadd $W/g.img --expect "$X" "$@" >/dev/null 2>&1; echo $?; }
o="$(A --grow 2:1048575 --guid $G2) $(A --grow 3:3000000 --guid $G3) $(A --grow 3:3784703 --guid $G3) $(A --grow 3:4000000 --guid $G3) $(A --grow 3:4198399 --guid $G3) $(A --grow 3:4005887 --guid $G2) $(A --grow 3:4005887) $(A --grow 3:4005887 --guid $G3 --add 9000000:9002047:linux:X)"
ok "10. rudolf-gptadd --grow refuses: another system's partition (4), smaller or the same (4, 4), not on a whole MiB (4), over the partition after it (4), a GUID not its own (4), without --guid or with --add (2); nothing written" "$([ "$o" = "4 4 4 4 4 4 2 2" ] && [ "$(cksum < $W/g.img)" = "$c0" ] && echo 1)" "$o"
o=$($W/gptadd $W/g.img --expect "$X" --grow 3:4095999 --guid $G3); L=$($W/gpt list $W/g.img 1)
ok "11. ...and grows it up to the partition after it: its end alone; the table checks whole afterwards" "$(echo "$o" | grep -q "^grown 3 3784703 4095999$" && echo "$L" | grep -q "^part 3 3170304 4095999 " && echo "$L" | grep -q "^part 4 4096000 " && ! echo "$L" | grep -q '^bad' && echo 1)" "$o / $L"
echo "$((N-F))/$N passed"; [ $F = 0 ]
