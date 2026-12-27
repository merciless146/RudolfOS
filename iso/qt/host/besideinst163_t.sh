#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3; the owner, 2026-12-01: "Implement"): install.sh beside DISK [--size GB]
# (besideinst.sh) on a real loop drive laid out as Windows lays one out, room made in Disk Management. The release stood in
# for (a boot image made by the release's own writer, mkimage.py, and a system of five made-up layers): nothing is written
# before the plan, the power, the release and its boot image are all right; the table, then RUDOLFBOOT, RUDOLFMEDIA and
# RUDOLFDATA; Windows' four partitions byte for byte as they were; a step that fails takes Rudolf OS's partitions out again,
# leaving the drive byte for byte as it was; the start-up's own helpers then find the three.
#   sh besideinst163_t.sh   (root; gcc, python3, mke2fs, partx; the whole install also needs mkfs.vfat and the kernel's FAT
#   and ISO 9660, as on GitHub's runner: without them only the refusals and the putting back are checked)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (loop drives)"; exit 0; }
for t in gcc python3 mke2fs partx losetup blkid; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); L=; trap '[ -n "$L" ] && { for m in $W/m/*; do umount $m 2>/dev/null; done; partx -d $L 2>/dev/null; losetup -d $L 2>/dev/null; }; rm -rf "$W"' EXIT
N=0; F=0; e() { printf '%s\n' "$*"; }
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
FULL=1; command -v mkfs.vfat >/dev/null && grep -qw vfat /proc/filesystems && grep -qw iso9660 /proc/filesystems || { modprobe vfat 2>/dev/null; modprobe isofs 2>/dev/null; }
command -v mkfs.vfat >/dev/null && grep -qw vfat /proc/filesystems && grep -qw iso9660 /proc/filesystems || FULL=
gcc -O2 -Wall -Werror -o $W/gptadd "$ISO/sys/rudolf-gptadd.c" && gcc -O2 -Wall -Werror -o $W/gpt "$ISO/sys/rudolf-gpt.c" || { echo "FAIL build"; exit 1; }

# ---- the release, stood in for: its boot image (boot files only: start-up files in efi/efiboot.img) and its system
mkdir -p $W/T/BOOT $W/T/EFI $W/T/RUDOLF $W/rel
python3 -I - "$ISO/mkimage.py" $W <<'X'
import sys, importlib.util
s = importlib.util.spec_from_file_location('mk', sys.argv[1]); mk = importlib.util.module_from_spec(s); s.loader.exec_module(mk)
w = sys.argv[2]; m = bytearray(440); m[100:104] = b'RBMB'; open(w + '/mbr.bin', 'wb').write(m)
b = bytearray(2048); b[100:104] = b'RBTB'; open(w + '/T/BOOT/RBOOT.BIN', 'wb').write(b)
open(w + '/T/BOOT/VMLINUZ', 'wb').write(b'kernel of release 7' * 300)
for n, x in [('shim', b'S' * 9000), ('mm', b'M' * 5000), ('grub', b'G' * 3000), ('start', b'R' * 20000), ('rec', b'C' * 20000), ('cer', b'cert'), ('conf', b'title Start Rudolf OS\nefi /EFI/rudolf/rudolf.efi\n')]: open(w + '/' + n, 'wb').write(x)
mk.fat_image(w + '/T/EFI/EFIBOOT.IMG', [[w + '/shim', 'EFI/BOOT/BOOTX64.EFI'], [w + '/mm', 'EFI/BOOT/mmx64.efi'], [w + '/grub', 'EFI/BOOT/grubx64.efi'], [w + '/start', 'EFI/rudolf/rudolf.efi'], [w + '/rec', 'EFI/rudolf/recovery.efi'], [w + '/cer', 'EFI/rudolf/rudolf.cer'], [w + '/conf', 'loader/entries/rudolf-start.conf']])
open(w + '/T/RUDOLF/ID', 'w').write('x163\n'); open(w + '/T/RUDOLF/BOOTONLY', 'w').write('')
mk.fat_image(w + '/wesp.img', [[w + '/shim', 'EFI/Microsoft/Boot/bootmgfw.efi'], [w + '/shim', 'EFI/Boot/bootx64.efi']])   # (Windows' own EFI system partition)
X
python3 -I "$ISO/mkimage.py" iso $W/rel/boot.iso $W/T --mbr $W/mbr.bin --boot BOOT/RBOOT.BIN --kernel BOOT/VMLINUZ --efi EFI/EFIBOOT.IMG >/dev/null || { echo "FAIL the boot image"; exit 1; }
mkdir -p $W/rel/os/system/a; for l in vmlinuz base.sfs chromium.sfs modules.sfs desktop.sfs; do head -c 300000 /dev/urandom > $W/rel/os/system/a/$l; done
printf 'serial 7\nversion 1.6.3\n' > $W/rel/os/system/a/RELEASE; echo 1 > $W/rel/os/system/a/complete; echo good=a > $W/rel/os/system/state; echo url=https://example.invalid/stable > $W/rel/os/update.conf
cat > $W/fetch <<X
#!/bin/sh
# stick-fetch URL DIR, stood in for: the release above, or a failure
[ -n "\$FETCH_FAIL" ] && { echo "The address does not answer."; exit 3; }
cp -a $W/rel/. "\$2/"; echo "\$1" > "\$2/source"; echo '{"ok":true,"serial":7,"version":"1.6.3","key":"official","fpr":"x"}'
X
chmod +x $W/fetch
# ---- the drive: Windows' four partitions with something in each, 1 GiB, room made (the free area between Windows and its recovery)
python3 -I "$HERE/fixtures/mkgpt.py" $W/disk.img 1024 esp:1:100:EFI_system_partition msr:101:16:Microsoft_reserved_partition windows:117:300:Basic_data_partition winrecovery:900:100:Recovery
python3 -I - $W/disk.img <<'X'
import sys, random
f = open(sys.argv[1], 'r+b'); r = random.Random(7)
for a, n in [(1, 100), (101, 16), (117, 300), (900, 100)]:
    f.seek(a << 20); f.write(bytes(r.getrandbits(8) for _ in range(65536)) * (n * 16))
X
dd if=$W/wesp.img of=$W/disk.img bs=1M seek=1 conv=notrunc status=none
sums() { python3 -I - $W/disk.img <<'X'
import sys, hashlib
f = open(sys.argv[1], 'rb'); o = []
for a, n in [(1, 100), (101, 16), (117, 300), (900, 100)]: f.seek(a << 20); o.append(hashlib.sha256(f.read(n << 20)).hexdigest()[:16])
print(' '.join(o))
X
}
S0=$(sums); cp $W/disk.img $W/disk0.img
L=$(losetup -f --show $W/disk.img) && partx -a $L 2>/dev/null
[ -b ${L}p3 ] || { echo "SKIP: the loop drive's partitions did not appear (partx)"; exit 0; }
mkdir -p $W/efi/efivars $W/m $W/sdl $W/psu
export RUDOLF_LIB=$LIB BESIDE_LIB=$LIB BESIDE_GPT=$W/gpt BESIDE_GPTADD=$W/gptadd BESIDE_FETCH=$W/fetch BESIDE_RECFETCH=true BESIDE_VERIFY=true BESIDE_SDL=$W/sdl \
	BESIDE_URL=https://example.invalid/stable BESIDE_MNT=$W/m BESIDE_NOEFI=1 BESIDE_EFI=$W/efi BESIDE_MEDIA=/dev/sdz BESIDE_BOOTIMG=$ISO/../nonexistent \
	BESIDE_MIN_MIB=256 BESIDE_BOOT_MIB=64 BESIDE_MEDIA_MIB=32 BF_FORCE_POWER=1
# (the plan reads this release's start-up files from its boot image's EFI image, as on a stick: here the FAT itself)
cp $W/T/EFI/EFIBOOT.IMG $W/efiboot.img; export BESIDE_BOOTIMG=$W/efiboot.img
I() { sh "$LIB/install.sh" beside "$@" 2>&1; echo "rc=$?"; }
same2() { [ "$(sums)" = "$S0" ] && [ "$($W/gpt list $L 1 | awk '$1=="part"' | wc -l)" = 4 ]; }

o=$(RUDOLF_PSU=$W/psu BF_FORCE_POWER= sh -c 'mkdir -p $RUDOLF_PSU/BAT0; echo Battery > $RUDOLF_PSU/BAT0/type; echo 37 > $RUDOLF_PSU/BAT0/capacity; sh '"$LIB"'/install.sh beside '"$L"' 2>&1; echo rc=$?')
ok "1. on battery at 37 %: refused before anything, the drive as it was" "$(e "$o" | grep -q '^rc=14$' && e "$o" | grep -q 'Connect the computer to power first' && same2 && echo 1)" "$o"
o=$(FETCH_FAIL=1 I $L)
ok "2. the release cannot be had (offline): refused, nothing written" "$(e "$o" | grep -q '^rc=16$' && e "$o" | grep -q 'Connect to the internet and try again. Nothing was written' && same2 && echo 1)" "$o"
o=$(BESIDE_VERIFY=false I $L)
ok "3. its boot image's start-up files not signed as they must be: refused, nothing written" "$(e "$o" | grep -q '^rc=16$' && e "$o" | grep -q 'Its boot image was refused' && same2 && echo 1)" "$o"
o=$(I $L --size 5000)
ok "4. a size the free area cannot hold: the plan's refusal (32), nothing written" "$(e "$o" | grep -q '^rc=32$' && same2 && echo 1)" "$o"
o=$(BESIDE_MKFAT=false I $L)
ok "5. a step after the table that fails (RUDOLFBOOT cannot be formatted): Rudolf OS's three partitions taken out again, the drive byte for byte as it was" "$(e "$o" | grep -q '^rc=42$' && e "$o" | grep -q 'taken out again: the drive is as it was' && same2 && cmp -s $W/disk.img $W/disk0.img && echo 1)" "$o"
ok "6. besideinst.sh: rudolf-gptadd --expect the plan's table, three partitions named RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA; taking out only those; never a command over the drive as a whole" "$(grep -q -- '--expect "\$TBL" --add "\$BA:\$BB:esp:RUDOLFBOOT" --add "\$MA:\$MB:linux:RUDOLFMEDIA" --add "\$DA:\$DB:linux:RUDOLFDATA"' $LIB/besideinst.sh && grep -q -- '--remove "\$P1" --remove "\$P2" --remove "\$P3"' $LIB/besideinst.sh && ! sed 's/#.*//' $LIB/besideinst.sh | grep -qE 'of="?\$DEV|mkfs[.a-z0-9]* [^|]*"?\$DEV"? |mke2fs [^|]*"\$DEV"|dd if=[^ ]* of="\$DEV"|wipefs|sgdisk|sfdisk|parted' && echo 1)"

if [ -n "$FULL" ]; then
	o=$(I $L)
	P=$($W/gpt list $L 1 | awk '$1=="part"{print $2, $5, $6}' | tr '\n' ';')
	ok "7. installed: Windows' four partitions as they were, then RUDOLFBOOT (5, an EFI system partition), RUDOLFMEDIA (6) and RUDOLFDATA (7)" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q 'Rudolf OS is installed beside the other systems' && [ "$P" = "1 esp EFI_system_partition;2 msr Microsoft_reserved_partition;3 data Basic_data_partition;4 winrecovery Recovery;5 esp RUDOLFBOOT;6 linux RUDOLFMEDIA;7 rudolfdata RUDOLFDATA;" ] && [ "$(sums)" = "$S0" ] && echo 1)" "$o / $P"
	mkdir -p $W/m/b $W/m/n $W/m/d $W/m/i
	mount -t vfat -o ro ${L}p5 $W/m/b && mount -t iso9660 -o ro,loop $W/rel/boot.iso $W/m/i && mount -t vfat -o ro,loop $W/m/i/efi/efiboot.img $W/m/n
	ok "8. RUDOLFBOOT: a FAT labelled RUDOLFBOOT holding exactly the boot image's start-up files (shim, the menu, rudolf.efi, recovery.efi, the menu's entries)" "$(blkid ${L}p5 | grep -q 'LABEL="RUDOLFBOOT"' && diff -r $W/m/n $W/m/b >/dev/null && [ -s $W/m/b/EFI/BOOT/BOOTX64.EFI ] && echo 1)" "$(blkid ${L}p5; diff -r $W/m/n $W/m/b | head -5)"
	umount $W/m/n $W/m/i $W/m/b
	IB=$(wc -c < $W/rel/boot.iso)
	ok "9. RUDOLFMEDIA: the boot image whole (ISO 9660, its first bytes the image's)" "$([ "$(head -c $IB ${L}p6 | sha256sum)" = "$(sha256sum < $W/rel/boot.iso)" ] && blkid ${L}p6 | grep -q 'TYPE="iso9660"' && echo 1)" "$(blkid ${L}p6)"
	mount -t ext4 -o ro ${L}p7 $W/m/d
	ok "10. RUDOLFDATA: ext4 labelled RUDOLFDATA, encryption ready; the release's system in slot a, complete and the same as the release's; its update address" "$(blkid ${L}p7 | grep -q 'LABEL="RUDOLFDATA"' && dumpe2fs -h ${L}p7 2>/dev/null | grep -q 'features:.*encrypt' && [ -e $W/m/d/os/system/a/complete ] && cmp -s $W/m/d/os/system/a/base.sfs $W/rel/os/system/a/base.sfs && grep -qx good=a $W/m/d/os/system/state && grep -q example.invalid $W/m/d/os/update.conf && [ -d $W/m/d/home/rudolf ] && echo 1)" "$(ls -R $W/m/d | head -20)"
	G7=$(python3 -I -c "import sys,uuid; f=open(sys.argv[1],'rb'); f.seek(1024+6*128+16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())" $L)
	ok "10b. (1.6.4 Part 9) RUDOLFDATA's own GPT partition GUID recorded at install (etc/rudolfdata.guid), so that only it is ever grown" "$([ "$(cat $W/m/d/etc/rudolfdata.guid 2>/dev/null)" = "$G7" ] && echo 1)" "$(cat $W/m/d/etc/rudolfdata.guid 2>/dev/null) / $G7"
	umount $W/m/d
	awk '/^lbl\(\) \{/{f=1} f&&/^med_blk\(\) \{/{exit} f{print}' "$ISO/initramfs/init" > $W/h.sh
	o=$(sh -c ". $W/h.sh; part_lbl $L RUDOLFDATA 3; part_lbl $L RUDOLFBOOT; iso_on $L")
	ok "11. the start-up's own helpers find the installed drive's three: RUDOLFDATA (7), RUDOLFBOOT (5), the boot image (6)" "$([ "$(e "$o" | tr '\n' ' ')" = "${L}p7 ${L}p5 ${L}p6 " ] && echo 1)" "$o"
	o=$(I $L)
	ok "12. a second time: refused by the plan (Rudolf OS is already on the drive), nothing changed" "$(e "$o" | grep -q '^rc=28$' && [ "$(sums)" = "$S0" ] && echo 1)" "$o"
else echo "SKIP 7-12. the whole install: needs mkfs.vfat and the kernel's FAT and ISO 9660 (on GitHub's runner)"; fi
# ---- (1.6.5) the boot image's check itself, not stood in for: bootfiles.sh verify, given the path besideinst.sh downloads to. (The
# checks above and beside63_q.py stand it in, and it refused that path, without a word, in every release until 1.6.5.) In a copy of the
# script /persist/os is a folder of this test's; the release list's check and sbverify are stood in for (sbverify: a file with BAD in it
# is not signed).
mkdir -p $W/vbin; printf '#!/bin/sh\necho ok\n' > $W/vbin/rudolf-update
printf '#!/bin/sh\nfor f; do :; done; grep -q BAD "$f" && exit 1; echo "signature 1"\n' > $W/vbin/sbverify; chmod +x $W/vbin/*
sed "s|^export PATH=|export PATH=$W/vbin:|; s|/persist/os/|$W/per/os/|g; s|/mnt/bfimg|$W/bfimg|g" $LIB/bootfiles.sh > $W/bootfiles.sh
DL=$(sed -n 's/^SDL=\${BESIDE_SDL:-\([^}]*\)}.*/\1/p' $LIB/besideinst.sh)/boot.iso; DLT=$W/per/${DL#/persist/}; mkdir -p "${DLT%/*}"
V() { cp "$1" "$DLT"; sh $W/bootfiles.sh verify "$DLT" 2>&1; echo "rc=$?"; }
head -c 100000 /dev/zero > $W/no.iso; o=$(V $W/no.iso)
ok "13. bootfiles.sh verify takes the release where besideinst.sh downloads it ($DL), and says why it refuses one that is no disc image" "$(e "$o" | grep -q '^rc=7$' && e "$o" | grep -q 'That file is not a disc image' && echo 1)" "$o"
if [ -n "$FULL" ]; then
	o=$(V $W/rel/boot.iso)
	ok "14. a whole boot image there is accepted" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q 'its start-up files signed' && echo 1)" "$o"
	printf 'BAD' > $W/bad; cat $W/start >> $W/bad
	python3 -I - "$ISO/mkimage.py" $W <<'X'
import sys, importlib.util
s = importlib.util.spec_from_file_location('mk', sys.argv[1]); mk = importlib.util.module_from_spec(s); s.loader.exec_module(mk); w = sys.argv[2]
mk.fat_image(w + '/T/EFI/EFIBOOT.IMG', [[w + '/shim', 'EFI/BOOT/BOOTX64.EFI'], [w + '/mm', 'EFI/BOOT/mmx64.efi'], [w + '/grub', 'EFI/BOOT/grubx64.efi'], [w + '/bad', 'EFI/rudolf/rudolf.efi'], [w + '/rec', 'EFI/rudolf/recovery.efi'], [w + '/cer', 'EFI/rudolf/rudolf.cer']])
X
	python3 -I "$ISO/mkimage.py" iso $W/bad.iso $W/T --mbr $W/mbr.bin --boot BOOT/RBOOT.BIN --kernel BOOT/VMLINUZ --efi EFI/EFIBOOT.IMG >/dev/null; o=$(V $W/bad.iso)
	ok "15. one with a start-up file not signed as it should be is refused, and the last line names the file" "$(e "$o" | grep -q '^rc=7$' && e "$o" | grep -v '^rc=' | tail -1 | grep -qi 'rudolf.efi in the image is not signed' && echo 1)" "$o"
else echo "SKIP 14-15. a whole boot image: needs mkfs.vfat and the kernel's FAT and ISO 9660"; fi
e "$((N-F))/$N passed"; [ $F = 0 ]
