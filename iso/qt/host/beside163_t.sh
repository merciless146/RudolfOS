#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3, step 2): the plan of installing beside other systems on the same drive, as a dry
# run (install.sh beside --dry-run DISK, beside.sh), on made-up drives: Windows' own layout, a Linux made by sgdisk, and every
# refusal (not UEFI, MBR, empty, damaged, hybrid, no or two EFI system partitions, no room with and without BitLocker, an unreadable
# EFI system partition, a start-up image too large for RUDOLFBOOT, Rudolf OS already there, the running drive, a start-up image lacking a file). And it
# writes nothing: every drive the same afterwards, strace showing no file opened for writing and no tool that writes started.
# The start-up image is made by the release's own writer (iso/mkimage.py fat) from the real menu files.
#   sh beside163_t.sh   (needs gcc, python3, sgdisk, mkfs.vfat and mtools; strace for case 19; about 5 s)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf
for t in gcc python3 sgdisk mkfs.vfat mmd mcopy; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; N=0; F=0
e() { printf "%s\n" "$*"; }
ok() { N=$((N+1)); if [ "$2" = 1 ]; then printf "PASS %s\n" "$1"; else printf "FAIL %s%s\n" "$1" "${3:+ - $3}"; F=$((F+1)); fi; }
gcc -O2 -Wall -Werror -o "$W/g" "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
# an EFI system partition made by mkfs.vfat, with each folder given (FOLDER or FOLDER/FILE=BYTES), put into partition 1 at 1 MiB
esp() { img=$1; mb=$2; shift 2; rm -f "$W/e.img"; mkfs.vfat -C -F 32 -n SYSTEM "$W/e.img" $((mb * 1024)) >/dev/null; mmd -i "$W/e.img" ::/EFI
	for x in "$@"; do p=${x%%=*}; case "$x" in *=*) d=${p%/*};; *) d=$p;; esac
		q=; for c in $(e "$d" | tr / ' '); do q="$q/$c"; mmd -i "$W/e.img" "::/EFI$q" 2>/dev/null; done
		case "$x" in *=*) truncate -s "${x#*=}" "$W/f"; mcopy -o -i "$W/e.img" "$W/f" "::/EFI/$p";; esac; done
	dd if="$W/e.img" of="$img" bs=64k seek=16 conv=notrunc,sparse status=none; }
# this Rudolf OS's start-up image, as the release makes it: shim, MokManager, the menu, two kernel bundles, the certificate, the menu's files
mkboot() { out=$1; rec=${2-13000000}; for f in shim:1000000 mm:850000 grub:120000 rudolf:13000000 cer:900; do truncate -s "${f#*:}" "$W/${f%%:*}"; done
	a="$W/shim:EFI/BOOT/BOOTX64.EFI $W/mm:EFI/BOOT/mmx64.efi $W/grub:EFI/BOOT/grubx64.efi $W/rudolf:EFI/rudolf/rudolf.efi $W/cer:EFI/rudolf/rudolf.cer $ISO/boot/sb/loader/loader.conf:loader/loader.conf"
	[ -n "$rec" ] && { truncate -s "$rec" "$W/rec"; a="$a $W/rec:EFI/rudolf/recovery.efi"; }
	for e in "$ISO"/boot/sb/loader/entries/*.conf; do a="$a $e:loader/entries/$(basename "$e")"; done
	python3 -I "$ISO/mkimage.py" fat "$out" $a >/dev/null; }
mkboot "$W/boot.img"; mkboot "$W/boot-norec.img" ""
mkdir -p "$W/efi/efivars"; printf '\006\000\000\000\001' > "$W/efi/efivars/SecureBoot-8be4df61-93ca-11d0-aa0d-00e098032b8c"
export BESIDE_GPT="$W/g" BESIDE_EFI="$W/efi" BESIDE_BOOTIMG="$W/boot.img" BESIDE_MEDIA=/dev/sdz BESIDE_MIN_MIB=256 BESIDE_BOOT_MIB=64 BESIDE_MEDIA_MIB=32
B() { sh "$LIB/beside.sh" --dry-run "$@" 2>&1; echo "rc=$?"; }

# Windows as it comes, made small (the 16 GB minimum is 256 MiB here; case 3 keeps the real one): room made in Disk Management
mk "$W/win.img" 1024 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:900:100:Recovery
esp "$W/win.img" 100 Microsoft/Boot/bootmgfw.efi=1500000 Microsoft/Recovery Boot/bootx64.efi=1500000
o=$(B "$W/win.img")
ok "1. Windows' drive: every partition said and left as it is, the free area between Windows and its recovery, RUDOLFBOOT (5), RUDOLFMEDIA (6) and RUDOLFDATA (7) there and nothing outside it" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^  1\. EFI system partition, 100 MiB, "EFI system partition"' && e "$o" | grep -q '^  3\. Windows (NTFS), ' && e "$o" | grep -q '^  4\. Windows recovery' && e "$o" | grep -q '^Free area to use: .*(sectors 854016-1843199)' && e "$o" | grep -q '^  1\. A new partition 5, "RUDOLFBOOT" (EFI system partition, FAT, 64 MiB), sectors 854016-985087' && e "$o" | grep -q '^  2\. A new partition 6, "RUDOLFMEDIA" (32 MiB), sectors 985088-1050623' && e "$o" | grep -q '^  3\. A new partition 7, "RUDOLFDATA" .*sectors 1050624-1843199' && e "$o" | grep -q '^table [0-9a-f]\{8\}:[0-9a-f]\{8\}$' && e "$o" | grep -q '^part 5 854016 985087 esp RUDOLFBOOT$' && e "$o" | grep -q '^part 6 985088 1050623 linux RUDOLFMEDIA$' && e "$o" | grep -q '^part 7 1050624 1843199 linux RUDOLFDATA$' && echo 1)" "$o"
ok "2. ...the other system's EFI system partition read only, its folders named; RUDOLFBOOT with shim, MokManager, the menu and both kernel bundles; the firmware entry on RUDOLFBOOT; Secure Boot kept" "$(e "$o" | grep -q "^The other system's EFI system partition: partition 1, FAT32, 100 MiB\. Its folders in \\\\EFI\\\\: Microsoft, Boot\. Read only: Rudolf OS writes nothing in it\.$" && e "$o" | grep -q 'shimx64.efi (.*), mmx64.efi (.*), grubx64.efi (.*), rudolf.efi (12.4 MiB), recovery.efi (12.4 MiB), rudolf.cer' && e "$o" | grep -q 'Never written: any other partition, the EFI system partition 1 included (\\EFI\\Microsoft\\, \\EFI\\Boot\\), and the firmware.s Secure Boot keys' && e "$o" | grep -q 'boot entry "Rudolf OS" for \\EFI\\BOOT\\BOOTX64.EFI on partition 5' && e "$o" | grep -q '^Rudolf OS.s menu lists Rudolf OS only' && e "$o" | grep -q '^Secure Boot is on, and stays on' && e "$o" | tail -1 | grep -q '^rc=0' && e "$o" | grep -q '^The plan can be done. Nothing was written.$' && echo 1)" "$o"
mk "$W/big.img" 40960 esp:1:100 msr:101:16 windows:117:20000 winrecovery:40000:900; esp "$W/big.img" 100 Microsoft/Boot/bootmgfw.efi=1500000
o=$(BESIDE_MIN_MIB= B "$W/big.img"); o2=$(BESIDE_MIN_MIB= B "$W/win.img")
ok "3. the real minimum, 16 GB: a 40 GB drive with 19 GB made free is planned; the 483 MiB area above is refused" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q 'sectors 41396224-81919999' && e "$o2" | grep -q '^rc=27$' && e "$o2" | grep -q 'no free (unallocated) area of 16 GB or more on this drive: the largest is 483 MiB' && echo 1)" "$o / $o2"
# another Linux beside, its table made by sgdisk (not by this test's own writer)
truncate -s 1G "$W/lx.img"; sgdisk -n 1:1M:+100M -t 1:EF00 -c 1:EFI -n 2:0:+300M -t 2:8300 -c 2:root -n 3:0:+100M -t 3:8200 -c 3:swap "$W/lx.img" >/dev/null 2>&1
esp "$W/lx.img" 100 ubuntu/shimx64.efi=950000 ubuntu/grubx64.efi=2500000 BOOT/BOOTX64.EFI=950000 systemd/systemd-bootx64.efi=120000
o=$(B "$W/lx.img")
ok "4. a Linux (Ubuntu's folders, another systemd-boot's) beside, its table made by sgdisk: planned, its partitions and folders never written" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^  2\. Linux, ' && e "$o" | grep -q '^  3\. Linux swap' && e "$o" | grep -q 'new partition 4, "RUDOLFBOOT"' && e "$o" | grep -q 'new partition 5, "RUDOLFMEDIA"' && e "$o" | grep -q 'new partition 6, "RUDOLFDATA"' && e "$o" | grep -q 'Never written: any other partition, the EFI system partition 1 included (\\EFI\\ubuntu\\, \\EFI\\BOOT\\, \\EFI\\systemd\\), and' && echo 1)" "$o"
o=$(BESIDE_EFI=$W/none B "$W/win.img")
ok "5. a computer started the old way (no UEFI): refused" "$(e "$o" | grep -q '^rc=20$' && e "$o" | grep -q 'started Rudolf OS the old way' && echo 1)" "$o"
mk "$W/mbr.img" 64 --mbr; truncate -s 64M "$W/empty.img"
o=$(B "$W/mbr.img"; B "$W/empty.img")
ok "6. an MBR drive and an empty one: each refused in its own words" "$(e "$o" | grep -q '^rc=21$' && e "$o" | grep -q 'old (MBR) partition table' && e "$o" | grep -q '^rc=22$' && e "$o" | grep -q 'no partition table: there is no other system on it' && echo 1)" "$o"
for b in bad-entries bad-backup overlap; do mk "$W/$b.img" 1024 --$b esp:1:100 windows:101:300; done
o=$(B "$W/bad-entries.img"; B "$W/bad-backup.img"; B "$W/overlap.img")
ok "7. a damaged table (the entries' checksum, the backup, two partitions overlapping): refused, no free area offered" "$([ "$(e "$o" | grep -c '^rc=23$')" = 3 ] && e "$o" | grep -q "cannot be trusted: the partition entries' checksum" && e "$o" | grep -q 'cannot be trusted: the backup GPT header is missing or damaged' && e "$o" | grep -q 'cannot be trusted: two partitions overlap' && ! e "$o" | grep -q '^Free area' && echo 1)" "$o"
mk "$W/hy.img" 1024 --hybrid esp:1:100 windows:117:300; o=$(B "$W/hy.img")
ok "8. a hybrid MBR: refused" "$(e "$o" | grep -q '^rc=24$' && e "$o" | grep -q 'hybrid MBR' && echo 1)" "$o"
mk "$W/noesp.img" 1024 windows:1:300; mk "$W/twoesp.img" 1024 esp:1:100 esp:101:100 windows:201:300
o=$(B "$W/noesp.img"; B "$W/twoesp.img")
ok "9. no EFI system partition, or two: refused" "$([ "$(e "$o" | grep -c '^rc=25$')" = 2 ] && e "$o" | grep -q 'has no EFI system partition' && e "$o" | grep -q 'has 2 EFI system partitions' && echo 1)" "$o"
mk "$W/full.img" 1024 esp:1:100 msr:101:16 windows:117:900; mk "$W/fullbl.img" 1024 esp:1:100 msr:101:16 bitlocker:117:900
o=$(B "$W/full.img"); o2=$(B "$W/fullbl.img")
ok "10. no room made: refused, with how to make it in the other system; with BitLocker, its recovery key and Shrink Volume named" "$(e "$o" | grep -q '^rc=27$' && e "$o" | grep -q 'never shrinks, moves or resizes a partition' && e "$o" | grep -q 'Disk Management > Shrink Volume' && ! e "$o" | grep -q BitLocker && e "$o2" | grep -q '^rc=27$' && e "$o2" | grep -q 'encrypted with BitLocker: note its recovery key first (aka.ms/myrecoverykey)' && echo 1)" "$o / $o2"
mk "$W/blroom.img" 1024 esp:1:100 msr:101:16 bitlocker:117:300 winrecovery:900:100; esp "$W/blroom.img" 100 Microsoft/Boot/bootmgfw.efi=1500000
o=$(B "$W/blroom.img")
ok "11. BitLocker with room made: planned, with the recovery key's warning" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^  3\. Windows, encrypted with BitLocker' && e "$o" | grep -q '^BitLocker: Windows may ask for its recovery key once' && echo 1)" "$o"
mk "$W/tight.img" 1024 esp:1:100 msr:101:16 windows:117:300; esp "$W/tight.img" 100 Microsoft/Boot/bootmgfw.efi=1500000 Microsoft/Boot/big.bin=65000000
o=$(B "$W/tight.img")
o2=$(BESIDE_BOOT_MIB=16 B "$W/win.img")
ok "12. Windows' 100 MB EFI system partition nearly full is no obstacle (nothing goes into it); a start-up image larger than RUDOLFBOOT is refused" "$(e "$o" | grep -q '^rc=0$' && ! e "$o" | grep -q 'not enough room' && e "$o2" | grep -q '^rc=30$' && e "$o2" | grep -q 'is larger than RUDOLFBOOT (16 MiB)' && echo 1)" "$o / $o2"
mk "$W/nofat.img" 1024 esp:1:100 windows:117:300; o=$(B "$W/nofat.img")
ok "13. an EFI system partition with no FAT in it: refused" "$(e "$o" | grep -q '^rc=26$' && e "$o" | grep -q 'cannot be read: the EFI system partition holds no FAT file system' && echo 1)" "$o"
mk "$W/rd.img" 1024 esp:1:100 windows:117:300 rudolfdata:500:300; esp "$W/rd.img" 100 Microsoft
mk "$W/rf.img" 1024 esp:1:100 windows:117:300; esp "$W/rf.img" 100 Microsoft rudolf/rudolf.efi=1000
o=$(B "$W/rd.img"; B "$W/rf.img")
ok "14. Rudolf OS already on the drive (its RUDOLFDATA, or a \\EFI\\rudolf\\ folder): refused, left as it is" "$([ "$(e "$o" | grep -c '^rc=28$')" = 2 ] && e "$o" | grep -q 'already on this drive (its RUDOLFDATA, partition 3)' && e "$o" | grep -q 'already has a folder \\EFI\\rudolf\\' && echo 1)" "$o"
o=$(BESIDE_MEDIA=$W/win.img B "$W/win.img")
ok "15. the drive Rudolf OS runs from: refused" "$(e "$o" | grep -q '^rc=29$' && e "$o" | grep -q 'the drive Rudolf OS is running from' && echo 1)" "$o"
o=$(BESIDE_BOOTIMG=$W/boot-norec.img B "$W/win.img"; BESIDE_BOOTIMG=$W/none.img B "$W/win.img")
ok "16. a start-up image without Recovery's file, or none: refused (Recovery mode always starts the official stable)" "$([ "$(e "$o" | grep -c '^rc=30$')" = 2 ] && e "$o" | grep -q 'lacks EFI/rudolf/recovery.efi' && e "$o" | grep -q 'own start-up files cannot be read' && echo 1)" "$o"
mkdir -p "$W/lib"; cp "$LIB/beside.sh" "$W/lib/"; printf '#!/bin/sh\necho WHOLE-DISK-REACHED\n' > "$W/lib/oscopy.sh"; printf '#!/bin/sh\necho BESIDE-WRITER "$@"\n' > "$W/lib/besideinst.sh"; chmod +x "$W/lib/besideinst.sh" "$W/lib/beside.sh"
o=$(sh "$LIB/beside.sh" "$W/win.img"; echo "rc=$?"; RUDOLF_LIB=$W/lib sh "$LIB/install.sh" beside "$W/win.img" --size 20; echo "rc=$?"; RUDOLF_LIB=$W/lib sh "$LIB/install.sh" beside --dry-run "$W/win.img"; echo "rc=$?")
ok "17. beside.sh alone only plans (refused without --dry-run); install.sh beside --dry-run goes to the plan, install.sh beside DISK to the install beside (besideinst.sh), never to the whole-disk install" "$(e "$o" | grep -q '^beside.sh only plans, and writes nothing' && e "$o" | grep -q '^rc=2$' && e "$o" | grep -q "^BESIDE-WRITER $W/win.img --size 20$" && e "$o" | grep -q '^The plan can be done' && ! e "$o" | grep -q 'WHOLE-DISK-REACHED\|Step 1/5' && echo 1)" "$o"
ok "18. beside.sh has no command that writes, formats, mounts or changes a boot entry, and no redirection into a file" "$(! sed 's/#.*//' "$LIB/beside.sh" | grep -E '\b(dd|mkfs[.a-z0-9]*|mke2fs|sgdisk|sfdisk|gdisk|parted|wipefs|tune2fs|efibootmgr|mount|umount|mcopy|mmd|cp|mv|rm|tee|truncate|losetup|blockdev)\b' | grep -q . && ! sed "s/#.*//; s/'[^']*'//g" "$LIB/beside.sh" | sed 's/"[^"]*"//g' | grep -E '[0-9]?>>?[[:space:]]*[^&[:space:]]' | grep -v '>[[:space:]]*/dev/null' | grep -q . && echo 1)" "$(sed 's/#.*//' "$LIB/beside.sh" | grep -nE '\b(dd|mkfs|sgdisk|mount|cp|mv|rm|tee)\b|>>?[[:space:]]*[^&[:space:]/]')"
# it writes nothing: every drive the same, and (strace) no file opened for writing but /dev/null, no writing tool started
S0=$(sha256sum "$W/win.img" "$W/lx.img" "$W/rf.img" "$W/boot.img" | sha256sum)
for d in win lx rf bad-entries; do B "$W/$d.img" >/dev/null; done
st=1; if command -v strace >/dev/null; then
	strace -f -qq -e trace=openat,open,creat,execve,truncate,ftruncate -o "$W/tr" sh "$LIB/beside.sh" --dry-run "$W/win.img" >/dev/null 2>&1
	grep -E 'O_(WRONLY|RDWR|CREAT|TRUNC)' "$W/tr" | grep -v '"/dev/null"' | grep -q . && st=0
	grep -E 'execve\("[^"]*/(dd|mkfs[^"]*|mke2fs|sgdisk|sfdisk|parted|wipefs|tune2fs|efibootmgr|mount|umount|losetup|blockdev)"' "$W/tr" | grep -q . && st=0
	grep -q 'execve("[^"]*/g", \["[^"]*/g", "esp"' "$W/tr" || st=0
fi
ok "19. it writes nothing: the drives and the start-up image are the same afterwards; nothing opened for writing (strace); only rudolf-gpt reads them" "$([ "$(sha256sum "$W/win.img" "$W/lx.img" "$W/rf.img" "$W/boot.img" | sha256sum)" = "$S0" ] && [ $st = 1 ] && echo 1)" "$(grep -E 'O_(WRONLY|RDWR|CREAT)|execve' "$W/tr" 2>/dev/null | head -20)"
# the size (2026-12-01): from the minimum to the whole free area after RUDOLFBOOT and RUDOLFMEDIA, the rest left free after it
o=$(BESIDE_MIN_MIB= B "$W/big.img" --size 16); o2=$(BESIDE_MIN_MIB= B "$W/big.img" --size 15; BESIDE_MIN_MIB= B "$W/big.img" --size 21; B "$W/win.img" --size x)
ok "20. --size 16 on the 40 GB drive: RUDOLFDATA of exactly 16 GB, the rest of the free area (3.3 GB) left free right after it; the range said" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^part 7 41396224 74950655 linux RUDOLFDATA$' && e "$o" | grep -q 'can take from 16 GB to 19 GB of it; it takes 16 GB, and the rest (3.3 GB) stays free right after it' && echo 1)" "$o"
ok "21. a size under 16 GB or over the free area refused (32), a size not a number refused (usage)" "$([ "$(e "$o2" | grep -c '^rc=32$')" = 2 ] && e "$o2" | grep -q 'from 16 GB to 19 GB of this free area; 15 GB is not in that range' && e "$o2" | grep -q '^rc=2$' && echo 1)" "$o2"
o=$(BESIDE_MIN_MIB= B "$W/big.img")
ok "22. without --size: all of the free area, and how to leave some free said" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q 'it takes all of it (--size GB leaves the rest free' && echo 1)" "$o"
e "$((N-F))/$N passed"; [ $F = 0 ]
