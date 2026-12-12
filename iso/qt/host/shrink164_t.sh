#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Make Rudolf OS smaller (shrink.sh, rudolf-gptadd --shrink) on a drive's image laid
# out as Windows lays one out with Rudolf OS's three partitions beside it (a sparse file, RUDOLFDATA 30 GiB), on loop devices:
# the plan (mounted, as the running system reads it; Recovery mode or not); the request (Recovery mode only, inside the limits,
# root's 0600, with the GUID recorded at install) and its cancel; the start-up's run (unmounted): refused while mounted, for a
# size its files no longer leave room for, for another RUDOLFDATA's GUID (each changing nothing), then done: the file system
# checked and made smaller, the table's entry ending where asked, its files there, every byte outside RUDOLFDATA unchanged but
# the end of its entry and the checksums, the space after it free; the result said once (report); rudolf-gptadd --shrink's own
# refusals (larger, not on a whole MiB, cutting into the file system, another partition, without --keep).
# Needs root (loop devices with partitions, mount), gcc, python3, e2fsprogs, util-linux's partx.   sh shrink164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 mkfs.ext4 resize2fs e2fsck tune2fs partx losetup fallocate; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf
W=$(mktemp -d); LP=
cleanup() { umount $W/m 2>/dev/null; [ -n "$LP" ] && { partx -d $LP 2>/dev/null; losetup -d $LP 2>/dev/null; }; rm -rf "$W"; }; trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 900)}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Werror -o $W/gptadd "$ISO/sys/rudolf-gptadd.c" && gcc -O2 -Wall -Werror -o $W/gpt "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
guid() { python3 -I - "$1" "$2" <<'X'
import sys, uuid
f = open(sys.argv[1], 'rb'); f.seek(1024 + (int(sys.argv[2]) - 1) * 128 + 16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())
X
}
# Windows (ESP, MSR, C:, its recovery), Rudolf OS's three (RUDOLFDATA 30 GiB), then 4 GiB free; a 40 GiB sparse image
mk $W/d.img 40960 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:417:50:Recovery \
	esp:1500:32:RUDOLFBOOT linux:1532:16:RUDOLFMEDIA rudolfdata:1548:30720:RUDOLFDATA
guid $W/d.img 7 > $W/rec; mkdir -p $W/os $W/m
printf 'rudolf.boot=uefi\n' > $W/cmd; printf 'rudolf.boot=uefi rudolf.recovery=1\n' > $W/cmdrec
export SHRINK_GPT=$W/gpt SHRINK_GPTADD=$W/gptadd SHRINK_GUIDREC=$W/rec SHRINK_OS=$W/os SHRINK_NOHEALTH=1 SHRINK_MNT=$W/m SHRINK_CMDLINE=$W/cmd
LP=$(losetup -f --show $W/d.img) && partx -a $LP 2>/dev/null; PD=${LP}p7; i=0; while [ ! -b $PD ] && [ $i -lt 20 ]; do i=$((i+1)); timeout 0.2 tail -f /dev/null; done
[ -b $PD ] || { echo "SKIP: the loop drive's partitions did not appear (partx)"; exit 0; }
mkfs.ext4 -q -F -L RUDOLFDATA -E lazy_itable_init=1,nodiscard $PD && mount $PD $W/m || { echo "FAIL setup"; exit 1; }
mkdir -p $W/m/home/u && head -c 3000000 /dev/urandom > $W/m/home/u/photo.jpg && echo "my file" > $W/m/keep.txt && fallocate -l 6G $W/m/home/u/big.bin && sync
SUM=$(cd $W/m && find . -type f ! -name big.bin | sort | xargs sha256sum | sha256sum)
SH() { SHRINK_PERSIST=$PD sh "$LIB/shrink.sh" "$@" 2>&1; echo "rc=$?"; }
o=$(SH plan)
ok "1. the plan, not in Recovery mode: RUDOLFDATA (partition 7, 30 GiB), what its files use (about 6 GB), from 16 to 29 GB; Recovery mode only (5)" "$(echo "$o" | grep -q '^part 7 3170304 66084863 30720$' && echo "$o" | grep -q '^min 16$' && echo "$o" | grep -q '^max 29$' && echo "$o" | grep -q '^recovery 0$' && echo "$o" | grep -q 'from Recovery mode only' && echo "$o" | grep -q '^rc=5$' && echo 1)" "$o"
o=$(SHRINK_CMDLINE=$W/cmdrec SH plan)
ok "2. ...in Recovery mode it can be done (0)" "$(echo "$o" | grep -q '^recovery 1$' && echo "$o" | grep -q 'can be made from 16 GB to 29 GB' && echo "$o" | grep -q '^rc=0$' && echo 1)" "$o"
r1=$(SH ask 20 | tr '\n' ' '); r2=$(SHRINK_CMDLINE=$W/cmdrec SH ask 15 | tr '\n' ' '); r3=$(SHRINK_CMDLINE=$W/cmdrec SH ask 30 | tr '\n' ' '); r4=$(SHRINK_CMDLINE=$W/cmdrec SH ask 2x | tr '\n' ' ')
ok "3. the request refused outside Recovery mode (4), under 16 GB or not smaller (5), not a number (2): none written" "$(echo "$r1" | grep -q 'Recovery mode only.*rc=4' && echo "$r2" | grep -q 'from 16 GB to 29 GB, not 15 GB.*rc=5' && echo "$r3" | grep -q 'not 30 GB.*rc=5' && echo "$r4" | grep -q 'rc=2' && [ ! -e $W/os/shrink.request ] && echo 1)" "$r1 / $r2 / $r3 / $r4"
o=$(SHRINK_CMDLINE=$W/cmdrec SH ask 20)
ok "4. asked in Recovery mode (20 GB): os/shrink.request, 0600, its size, RUDOLFDATA's recorded GUID and its number; the plan shows it waiting" "$(echo "$o" | grep -q '^asked 20$' && echo "$o" | grep -q 'next start, before Recovery mode' && [ "$(stat -c %a $W/os/shrink.request)" = 600 ] && grep -qx 'size=20' $W/os/shrink.request && grep -qx "guid=$(cat $W/rec)" $W/os/shrink.request && grep -qx 'part=7' $W/os/shrink.request && SH plan | grep -q '^pending 20$' && echo 1)" "$o / $(stat -c '%a %U' $W/os/shrink.request 2>&1) / $(cat $W/os/shrink.request 2>&1 | tr '\n' ' ') / rec $(cat $W/rec) / $(SH plan | grep -e '^pending' -e '^rc=')"
o=$(SH cancel); ok "5. cancelled: the request gone" "$(echo "$o" | grep -q '^cancelled$' && [ ! -e $W/os/shrink.request ] && echo 1)" "$o"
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
RUN() { SHRINK_PERSIST=$PD SHRINK_GB=$1 SHRINK_GUID=${2:-$(cat $W/rec)} sh "$LIB/shrink.sh" run 2>&1; echo "rc=$?"; }
fsb() { tune2fs -l $PD | awk -F: '/^Block count/{gsub(/ /,"",$2);c=$2} /^Block size/{gsub(/ /,"",$2);s=$2} END{print int(c*s/1048576)}'; }
tend() { $W/gpt list $LP 1 | awk '$1=="part" && $2==7{print $4}'; }
o=$(RUN 20); ok "6. the run refused while RUDOLFDATA is mounted (5)" "$(echo "$o" | grep -q 'is mounted' && echo "$o" | grep -q '^rc=5$' && echo 1)" "$o"
fallocate -l 13G $W/m/home/u/more.bin; sync; umount $W/m; snap $W/s0; E0=$(tend)
o=$(RUN 16)
ok "7. a size its files no longer leave room for (about 19 GB used: at least 22 GB) refused after the check (5): the file system and the table unchanged" "$(echo "$o" | grep -q 'need more room now: it must stay at least 22 GB' && echo "$o" | grep -q '^rc=5$' && [ "$(fsb)" = 30720 ] && [ "$(tend)" = "$E0" ] && echo 1)" "$o"
python3 -I -c "import uuid;print(str(uuid.uuid4()).upper())" > $W/other
o=$(RUN 25 "$(cat $W/other)"); snap $W/s1
ok "8. another RUDOLFDATA's GUID refused before anything is made smaller (5): the file system and the drive unchanged" "$(echo "$o" | grep -q 'not the one recorded' && echo "$o" | grep -q '^rc=5$' && [ "$(fsb)" = 30720 ] && [ "$(cat $W/s0)" = "$(cat $W/s1)" ] && echo 1)" "$o"
mount $PD $W/m && rm -f $W/m/home/u/more.bin && umount $W/m
o=$(RUN 17); snap $W/s2
ok "9. made 17 GB: checked, the file system made smaller (17408 MiB), the table's entry ending at 17 GiB from its start" "$(echo "$o" | grep -q '^rc=0$' && echo "$o" | grep -q 'is 17 GB now: 13 GB freed' && [ "$(fsb)" = 17408 ] && [ "$(tend)" = $((3170304 + 17 * 2097152 - 1)) ] && echo 1)" "$o / $(fsb) $(tend)"
ok "10. ...nothing else written: the MBR, both headers but their checksums, every other entry, RUDOLFDATA's own entry but its end, every sector before it" "$([ "$(cat $W/s0)" = "$(cat $W/s2)" ] && [ "$($W/gpt list $LP 1 | awk '$1=="part" && $2==7{print $3}')" = 3170304 ] && ! $W/gpt list $LP 1 | grep -q '^bad' && echo 1)"
partx -u $LP 2>/dev/null; i=0; while [ "$(cat /sys/class/block/${PD##*/}/size)" != $((17 * 2097152)) ] && [ $i -lt 20 ]; do i=$((i+1)); timeout 0.2 tail -f /dev/null; done
e2fsck -f -n $PD >$W/fsck 2>&1; R=$?; mount $PD $W/m
ok "11. ...the file system checks clean in its smaller partition, and every file is there" "$([ $R = 0 ] && [ "$(cd $W/m && find . -type f ! -name big.bin | sort | xargs sha256sum | sha256sum)" = "$SUM" ] && [ "$(stat -c %s $W/m/home/u/big.bin)" = 6442450944 ] && echo 1)" "$(cat $W/fsck)"
o=$(SHRINK_CMDLINE=$W/cmdrec SH plan)
ok "12. the plan afterwards: 17 GB, the space after it free (the freed 13 GB lands right after it)" "$(echo "$o" | grep -q '^part 7 3170304 38821887 17408$' && echo "$o" | grep -q '^max 16$' && $W/gpt list $LP 1 | grep -q '^free 38821888 ' && echo 1)" "$o / $($W/gpt list $LP 1)"
echo "done 2026-12-11T10:00Z Rudolf OS's partition is 17 GB now" > $W/os/shrink.result; r1=$(SH report); r2=$(ls $W/os); r3=$(SH report)
ok "13. report: the result said once (shrink.result.told), then nothing" "$(echo "$r1" | grep -q '^rc=0$' && echo "$r2" | grep -q 'shrink.result.told' && echo "$r3" | grep -q '^rc=0$' && SH plan | grep -q '^result done ' && echo 1)" "$r1 / $r2"
umount $W/m; partx -d $LP; losetup -d $LP; LP=
# rudolf-gptadd --shrink's own rules, on an image with a partition after RUDOLFDATA
mk $W/g.img 4096 esp:1:100:EFI_system_partition windows:117:300:Basic_data_partition rudolfdata:1548:1000:RUDOLFDATA data:3000:100:Basic_data_partition
X=$($W/gpt list $W/g.img 1 | awk '$1=="table"{print $2 ":" $3}'); G3=$(guid $W/g.img 3); G2=$(guid $W/g.img 2); c0=$(cksum < $W/g.img)
A() { $W/gptadd $W/g.img --expect "$X" "$@" >/dev/null 2>&1; echo $?; }
# (RUDOLFDATA: sectors 3170304-5218303; 500 MiB from its start ends at 4194303)
o="$(A --shrink 2:300000 --guid $G2 --keep 300000) $(A --shrink 3:5218303 --guid $G3 --keep 4000000) $(A --shrink 3:5300000 --guid $G3 --keep 4000000) $(A --shrink 3:4194000 --guid $G3 --keep 4000000) $(A --shrink 3:4194303 --guid $G3 --keep 4194304) $(A --shrink 3:4194303 --guid $G3 --keep 9000000) $(A --shrink 3:3170303 --guid $G3 --keep 3170303) $(A --shrink 3:4194303 --guid $G2 --keep 4000000) $(A --shrink 3:4194303 --guid $G3) $(A --grow 3:6000000 --guid $G3 --keep 1) $(A --shrink 3:4194303 --guid $G3 --keep 4000000 --add 9000000:9002047:linux:X)"
ok "14. rudolf-gptadd --shrink refuses: another system's partition (4), the same or larger (4, 4), not on a whole MiB (4), cutting into the file system (4), --keep outside it (4), before its start (4), a GUID not its own (4), without --keep or --keep with --grow (2, 2), with --add (2); nothing written" "$([ "$o" = "4 4 4 4 4 4 4 4 2 2 2" ] && [ "$(cksum < $W/g.img)" = "$c0" ] && echo 1)" "$o"
o=$($W/gptadd $W/g.img --expect "$X" --shrink 3:4194303 --guid $G3 --keep 4194303 --dry-run); c1=$(cksum < $W/g.img)
o2=$($W/gptadd $W/g.img --expect "$X" --shrink 3:4194303 --guid $G3 --keep 4194303); L=$($W/gpt list $W/g.img 1)
ok "15. ...--dry-run writes nothing; then its end alone moved back to the file system's last sector; the table checks whole, the space after it free" "$(echo "$o" | grep -q '^would-shrink 3 5218303 4194303$' && [ "$c1" = "$c0" ] && echo "$o2" | grep -q '^shrunk 3 5218303 4194303$' && echo "$L" | grep -q '^part 3 3170304 4194303 ' && echo "$L" | grep -q '^free 4194304 6143999 ' && ! echo "$L" | grep -q '^bad' && echo 1)" "$o / $o2 / $L"
echo "$((N-F))/$N passed"; [ $F = 0 ]
