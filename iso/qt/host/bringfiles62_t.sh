#!/bin/sh
# 1.6.2 (docs/plan-1.6.2.md Part 27): Bring your files (bringfiles.sh) on disk images made here: an old disk with an EFI
# partition and Windows on NTFS (a Users tree with two people, Public and Default, OneDrive, AppData, programs), a
# dirty and a hibernated NTFS, an ext4 Linux with /home and XDG folders, a "Mac" (APFS: the message only), a BitLocker
# volume (cryptsetup's own test image, if it can be downloaded: the recovery key checked); the USB drives FAT32 images.
# Found and sized; nothing on the old disk written (its loop devices are read-only, its images' SHA-256 the same);
# copied and checked; the install's guard refusing until the copy (or "erase without keeping"); a cancelled copy
# marking nothing; a drive that fills up and the next one continuing; FAT32's 4 GB limit; the copy brought into an
# account's folder as the account's user (names that clash kept side by side, a file changed on the drive refused).
# Needs root (loop devices, mount), ntfs-3g (the old disk's NTFS through FUSE here: the kernel's ntfs3 in Rudolf OS),
# mkfs.vfat. RUDOLF_TEST_PATH=DIR runs the script with BusyBox's tools (as Rudolf OS has them).
#   sh bringfiles62_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); R=$(cd "$HERE/../../.." && pwd); BF=$R/iso/sys/root/usr/lib/rudolf/bringfiles.sh
T=$(mktemp -d); chmod 755 "$T"; P=0; F=0; LOOPS=
cleanup() { for m in $(awk -v t="$T/" 'index($2,t)==1 {print $2}' /proc/mounts | sort -r); do umount "$m" 2>/dev/null || umount -l "$m" 2>/dev/null; done
	for l in $LOOPS; do losetup -d "$l" 2>/dev/null; done; rm -rf "$T"; }
trap cleanup EXIT; [ -n "$KEEP" ] && trap "" EXIT
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 ($3)"; fi; }
for x in mkntfs ntfs-3g mkfs.vfat mkfs.ext4 losetup python3; do command -v $x >/dev/null || { echo "FAIL $x is missing (apt-get install ntfs-3g dosfstools e2fsprogs)"; exit 1; }; done
export RUDOLF_BRING_STATE=$T/state RUDOLF_BRING_SYS=$T/sys RUDOLF_BRING_DEV=$T/dev RUDOLF_BRING_MEDIA=$T/media RUDOLF_BRING_NTFS=ntfs-3g
gcc -O2 -Wall -Werror -o $T/gpt $R/iso/sys/rudolf-gpt.c || { echo "FAIL rudolf-gpt.c does not build"; exit 1; }; chmod 755 $T/gpt; export RUDOLF_BRING_GPT=$T/gpt
mkdir -p $T/sys/block $T/sys/class/block $T/dev $T/media $T/img
J() { python3 -c "import json,sys; d=json.loads(open(sys.argv[1]).read().split('RESULT ',1)[-1]); print(eval(sys.argv[2]))" "$@" 2>&1; }
# a fake disk NAME with partitions (image files): sysfs entries and device links to read-only loop devices
disk() { n=$1; shift; mkdir -p $T/sys/block/$n; echo 2097152 > $T/sys/block/$n/size; head -c 1048576 /dev/urandom > $T/img/$n.hdr
	l=$(losetup -fr --show $T/img/$n.hdr); LOOPS="$LOOPS $l"; ln -sf $l $T/dev/$n; i=1
	for im in "$@"; do p=${n}p$i; mkdir -p $T/sys/block/$n/$p $T/sys/class/block/$p; echo $i > $T/sys/block/$n/$p/partition
		l=$(losetup -fr --show "$im"); LOOPS="$LOOPS $l"; ln -sf $l $T/dev/$p; i=$((i + 1)); done; }
usb() { n=$1; truncate -s ${2}M $T/img/$n.img; mkfs.ext4 -q -F -L USB$n -m 0 $T/img/$n.img   # (the drives ext4 here: this kernel has no FAT; FAT32's limit is tested with RUDOLF_BRING_TESTFS)
	mkdir -p $T/media/$n; mount -o loop,rw $T/img/$n.img $T/media/$n; }
mk() { # mk IMG: an NTFS image, its tree made by the function named $2 (in the image mounted rw at $T/w)
	truncate -s ${3:-200}M "$1"; mkntfs -F -Q -q -L Windows "$1" >/dev/null 2>&1; mkdir -p $T/w; ntfs-3g "$1" $T/w || return 1; ( cd $T/w && $2 ); umount $T/w; }
win_tree() {
	mkdir -p Windows/System32 "Program Files/App" Users/Ann/Documents/Taxes Users/Ann/Pictures/Trip Users/Ann/Desktop Users/Ann/AppData/Local/Temp \
		Users/Ann/OneDrive/Documents Users/Ann/OneDrive/Notes "Users/Ann/Saved Games" Users/Ann/Music Users/Bob/Videos Users/Public/Documents Users/Default/Documents '$Recycle.Bin'
	echo k > Windows/System32/kernel32.dll; echo a > "Program Files/App/app.exe"; echo t > Users/Ann/AppData/Local/Temp/x.txt
	echo letter > "Users/Ann/Documents/Letter to Mary.docx"; echo taxes > Users/Ann/Documents/Taxes/return.pdf; echo i > Users/Ann/Documents/setup.exe
	echo d > Users/Ann/Pictures/desktop.ini; for i in 1 2 3 4 5; do head -c 300000 /dev/urandom > Users/Ann/Pictures/Trip/IMG_000$i.JPG; done
	echo note > Users/Ann/Desktop/todo.txt; echo od > Users/Ann/OneDrive/Documents/budget.xlsx; echo n > Users/Ann/OneDrive/Notes/n.txt
	echo s > "Users/Ann/Saved Games/save1.sav"; echo reg > Users/Ann/NTUSER.DAT; echo song > Users/Ann/Music/song.mp3
	head -c 900000 /dev/urandom > Users/Bob/Videos/birthday.mp4; head -c 70000000 /dev/urandom > Users/Bob/Videos/long.mp4; echo p > Users/Public/Documents/shared.txt; echo x > Users/Default/Documents/default.txt
	head -c 64 /dev/zero > hiberfil.sys; echo pf > pagefile.sys; }
win_hib() { win_tree; printf 'HIBR' | dd of=hiberfil.sys conv=notrunc 2>/dev/null; }
mk $T/img/win.img win_tree || { echo "FAIL ntfs-3g could not mount the NTFS image here"; exit 1; }
cp $T/img/win.img $T/img/dirty.img; mk $T/img/hib.img win_hib
# the dirty flag set on $Volume (MFT record 3, $VOLUME_INFORMATION's flags), as Windows leaves it when not shut down
python3 - "$T/img/dirty.img" <<'E'
import sys, struct
f = open(sys.argv[1], 'r+b'); b = f.read(512)
bps, spc = struct.unpack_from('<HB', b, 11); cl = bps * spc; mft = struct.unpack_from('<q', b, 48)[0]; c = struct.unpack_from('<b', b, 64)[0]
rs = 2 ** -c if c < 0 else c * cl; off = mft * cl + 3 * rs; f.seek(off); r = bytearray(f.read(rs))
uo, uc = struct.unpack_from('<HH', r, 4); usn = r[uo:uo + 2]
for i in range(1, uc): r[i * 512 - 2:i * 512] = r[uo + 2 * i:uo + 2 * i + 2]
a = struct.unpack_from('<H', r, 20)[0]
while True:
    t, l = struct.unpack_from('<II', r, a)
    if t == 0x70: co = struct.unpack_from('<H', r, a + 20)[0]; fl = struct.unpack_from('<H', r, a + co + 10)[0]; struct.pack_into('<H', r, a + co + 10, fl | 1); break
    a += l
for i in range(1, uc): r[uo + 2 * i:uo + 2 * i + 2] = r[i * 512 - 2:i * 512]; r[i * 512 - 2:i * 512] = usn
f.seek(off); f.write(r)
mm = struct.unpack_from('<q', b, 56)[0]; f.seek(mm * cl + 3 * rs); f.write(r)   # ($MFTMirr has the record too)
E
truncate -s 32M $T/img/efi.img; mkfs.vfat -n EFI $T/img/efi.img >/dev/null
# Linux: ext4 with /etc/os-release and /home/carol (German XDG folder names), a cache and a link
mkdir -p $T/lin/etc $T/lin/home/carol/Dokumente $T/lin/home/carol/Bilder $T/lin/home/carol/.config $T/lin/home/carol/.cache $T/lin/home/carol/Projekte $T/lin/home/carol/Desktop
echo 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"' > $T/lin/etc/os-release
printf 'XDG_DOCUMENTS_DIR="$HOME/Dokumente"\nXDG_PICTURES_DIR="$HOME/Bilder"\n' > $T/lin/home/carol/.config/user-dirs.dirs
echo brief > $T/lin/home/carol/Dokumente/brief.odt; head -c 200000 /dev/urandom > $T/lin/home/carol/Bilder/katze.png; echo c > $T/lin/home/carol/.cache/c
echo code > $T/lin/home/carol/Projekte/main.c; ln -s /etc $T/lin/home/carol/Dokumente/etc-link
truncate -s 32M $T/img/lin.img; mkfs.ext4 -q -F -d $T/lin $T/img/lin.img
# a Mac: an APFS container (its superblock's magic is all the scan reads)
truncate -s 8M $T/img/mac.img; printf 'NXSB' | dd of=$T/img/mac.img bs=1 seek=32 conv=notrunc 2>/dev/null
for i in win dirty hib lin; do sha256sum $T/img/$i.img | cut -c1-64 > $T/img/$i.sum0; done
disk old0 $T/img/efi.img $T/img/win.img; disk dty0 $T/img/dirty.img; disk hib0 $T/img/hib.img; disk lin0 $T/img/lin.img; disk mac0 $T/img/mac.img
BFX() { sh $BF "$@"; }

# ---- 1. what is found
BFX scan old0 > $T/s1 2>&1; r=$?
ok "1. the old disk scanned (Windows on its second partition)" "$( [ $r = 0 ] && [ "$(J $T/s1 "d['found'] and d['systems'][0]['os']+'/'+d['systems'][0]['part']+'/'+d['systems'][0]['state']")" = windows/old0p2/ok ] && echo 1)" "rc $r $(tail -3 $T/s1)"
ok "2. its people: Ann, Bob and Public; not Default" "$( [ "$(J $T/s1 "','.join(sorted(p['name'] for p in d['systems'][0]['people']))")" = Ann,Bob,Public ] && echo 1)" "$(J $T/s1 "d['systems'][0]['people']")"
AF=$(J $T/s1 "','.join(f['k']+':'+str(f['files']) for p in d['systems'][0]['people'] if p['name']=='Ann' for f in p['folders'])")
ok "3. Ann's folders, sized: Desktop 1, Documents 3 (with OneDrive's), Pictures 5 (no desktop.ini), Music 1, Other 2 (Saved Games, OneDrive's Notes; no AppData, NTUSER.DAT)" "$( [ "$AF" = "Desktop:1,Documents:3,Pictures:5,Music:1,Other:2" ] && echo 1)" "$AF"
ok "4. the sizes in bytes (Pictures 1,500,000)" "$( [ "$(J $T/s1 "[f['bytes'] for p in d['systems'][0]['people'] if p['name']=='Ann' for f in p['folders'] if f['k']=='Pictures'][0]")" = 1500000 ] && echo 1)" "$(J $T/s1 "d['total']")"
ok "4b. Bob's videos: 2 files (a 70 MB one: copied in pieces)" "$( [ "$(J $T/s1 "[f['files'] for p in d['systems'][0]['people'] if p['name']=='Bob' for f in p['folders']][0]")" = 2 ] && echo 1)" ""
ok "5. mounted read-only, without programs, device files or set-user-ID" "$(grep " $T/state/m/old0p2 " /proc/mounts | grep -q 'ro,nosuid,nodev,noexec\|ro,nosuid,nodev,noexec' && echo 1)" "$(grep $T/state/m /proc/mounts)"
BFX scan dty0 > $T/s2 2>&1; BFX scan hib0 > $T/s3 2>&1
ok "6. a dirty NTFS (not shut down): found, read read-only, said" "$( [ "$(J $T/s2 "d['systems'][0]['state']")" = dirty ] && echo 1)" "$(tail -2 $T/s2)"
ok "7. a hibernated Windows (or Fast Startup): said" "$( [ "$(J $T/s3 "d['systems'][0]['state']")" = hibernated ] && echo 1)" "$(tail -2 $T/s3)"
BFX scan lin0 > $T/s4 2>&1
ok "8. Linux: Debian's name, carol, her XDG folders (Dokumente as Documents, Bilder as Pictures), Projekte under Other, no .cache, no link" "$( [ "$(J $T/s4 "d['systems'][0]['os']+'|'+d['systems'][0]['name']+'|'+','.join(p['name']+':'+'+'.join(f['k']+str(f['files']) for f in p['folders']) for p in d['systems'][0]['people'])")" = 'linux|Debian GNU/Linux 12 (bookworm)|carol:Documents1+Pictures1+Other1' ] && echo 1)" "$(J $T/s4 "d['systems']")"
BFX scan mac0 > $T/s5 2>&1
ok "9. a Mac (APFS): found as a disk Rudolf OS cannot read (the page says how to copy on the Mac)" "$( [ "$(J $T/s5 "str(d['found'])+d['locked'][0]['kind']")" = Trueapfs ] && echo 1)" "$(tail -2 $T/s5)"

# ---- 2. the installation's guard, a cancelled copy, the copy, then the guard again
BFX guard /dev/old0 > $T/g1 2>&1; r=$?
ok "10. the install refused (12) before the files are kept or the person chose" "$( [ $r = 12 ] && grep -q 'Nothing was erased' $T/g1 && echo 1)" "rc $r $(cat $T/g1)"
usb usb0 160
ID_ANN=$(J $T/s1 "[p['id'] for p in d['systems'][0]['people'] if p['name']=='Ann'][0]"); ID_BOB=$(J $T/s1 "[p['id'] for p in d['systems'][0]['people'] if p['name']=='Bob'][0]")
DST="$T/media/usb0/Rudolf OS - Bring your files/Old computer 2026-11-22"
L() { printf '%s continue=%s\n%s\n' "$1" "$2" "$3" > $T/list; shift 3; for s in "$@"; do printf '%s\n' "$s" >> $T/list; done; }
TB=$(printf '\t')
L old0 0 "$DST" "$ID_ANN${TB}Documents" "$ID_ANN${TB}Pictures" "$ID_ANN${TB}Desktop" "$ID_ANN${TB}Music" "$ID_ANN${TB}Other" "$ID_BOB${TB}Videos"
# (cancelled: the stop file made while it copies; a copying file is never left)
( BFX copy $T/list > $T/c0 2>&1; echo $? > $T/c0.rc ) & CP=$!
for i in $(seq 1 200); do grep -q 'to copy into' $T/c0 2>/dev/null && break; timeout 0.05 tail -f /dev/null; done; BFX cancel >/dev/null; wait $CP
r=$(cat $T/c0.rc); BFX guard /dev/old0 > $T/g2 2>&1; g=$?
ok "11. a cancelled copy (in the middle of a 70 MB file): stopped (130), nothing marked: the install still refused" "$( [ "$r" = 130 ] && [ $g = 12 ] && [ -z "$(find "$T/media/usb0" -name '*.part')" ] && echo 1)" "rc $r guard $g $(tail -2 $T/c0)"
rm -f $T/state/old0.copied
BFX scan old0 > /dev/null 2>&1; BFX copy $T/list > $T/c1 2>&1; r=$?
ok "12. copied and checked (read back from the drive): 0" "$( [ $r = 0 ] && grep -q '^Copied and checked: 14 files' $T/c1 && echo 1)" "rc $r $(tail -4 $T/c1)"
ok "13. the folders on the drive: Ann/Documents/Taxes/return.pdf, Ann/Documents/OneDrive/budget.xlsx, Ann/Other/Saved Games, Bob/Videos" "$( [ -f "$DST/Ann/Documents/Taxes/return.pdf" ] && [ -f "$DST/Ann/Documents/OneDrive/budget.xlsx" ] && [ -f "$DST/Ann/Other/Saved Games/save1.sav" ] && [ -f "$DST/Ann/Other/OneDrive/Notes/n.txt" ] && [ -f "$DST/Bob/Videos/birthday.mp4" ] && echo 1)" "$(cd "$DST" && find . -type f | tr '\n' ' ')"
ok "14. only personal files: no setup.exe, desktop.ini, AppData, NTUSER.DAT, Windows" "$( [ -z "$(cd "$DST" && find . -iname '*.exe' -o -iname desktop.ini -o -iname appdata -o -iname 'ntuser*' -o -iname windows)" ] && echo 1)" ""
ok "15. bring.sha256 lists each file with its SHA-256, and it matches" "$( [ "$(grep -c . "$DST/bring.sha256")" = 14 ] && (cd "$DST" && sed 's/^\([0-9a-f]*\)  [0-9]*  /\1  /' bring.sha256 | sha256sum -c --quiet) && grep -q "^person	Ann	Ann$" "$DST/bring.txt" && echo 1)" "$(head -3 "$DST/bring.sha256")"
ok "16. the progress lines for the page" "$(grep -q '^PROGRESS 14 14 ' $T/c1 && echo 1)" "$(grep PROGRESS $T/c1 | tail -1)"
BFX guard /dev/old0 > $T/g3 2>&1; r=$?
ok "17. the install allowed after the copy (0), the old disk closed (unmounted)" "$( [ $r = 0 ] && ! grep -q "$T/state/m/old0p2 " /proc/mounts && echo 1)" "rc $r $(cat $T/g3)"
# ---- 3. a drive that fills up, then the next one; FAT32's 4 GB
usb usb1 34; usb usb2 128; A=$(df -Pk $T/media/usb1 | awk 'NR==2 {print $4}'); dd if=/dev/zero of="$T/media/usb1/filler" bs=1K count=$((A - 2600)) 2>/dev/null
BFX scan old0 > /dev/null 2>&1
D1="$T/media/usb1/Rudolf OS - Bring your files/Old computer"; L old0 0 "$D1" "$ID_ANN${TB}Pictures" "$ID_BOB${TB}Videos"
BFX copy $T/list > $T/c2 2>&1; r=$?
n1=$(grep -c . "$D1/bring.sha256" 2>/dev/null)
BFX guard /dev/old0 > /dev/null 2>&1; g=$?
ok "18. the drive full: 28, what is on it checked ($n1 files), the install still refused" "$( [ $r = 28 ] && grep -q 'The drive is full' $T/c2 && [ "${n1:-0}" -gt 0 ] && [ $g = 12 ] && grep -q '^last 0$' "$D1/bring.txt" && echo 1)" "rc $r guard $g $(tail -3 $T/c2)"
BFX scan old0 > /dev/null 2>&1
D2="$T/media/usb2/Rudolf OS - Bring your files/Old computer"; L old0 1 "$D2" "$ID_ANN${TB}Pictures" "$ID_BOB${TB}Videos"
BFX copy $T/list > $T/c3 2>&1; r=$?; n2=$(grep -c . "$D2/bring.sha256" 2>/dev/null)
BFX guard /dev/old0 > /dev/null 2>&1; g=$?
ok "19. continued on the next drive: the rest ($n1 + $n2 = 7), then the install allowed" "$( [ $r = 0 ] && [ $((n1 + n2)) = 7 ] && [ $g = 0 ] && echo 1)" "rc $r guard $g $(tail -3 $T/c3)"
BFX scan old0 > /dev/null 2>&1; fat4g() { truncate -s 4300000000 Users/Bob/Videos/long.mp4; }
big_tree() { win_tree; rm -f hiberfil.sys; fat4g; }; mk $T/img/big.img big_tree; disk big0 $T/img/big.img
BFX scan big0 > $T/s6 2>&1; IDB=$(J $T/s6 "[p['id'] for p in d['systems'][0]['people'] if p['name']=='Bob'][0]")
L big0 0 "$T/media/usb2/Rudolf OS - Bring your files/Big" "$IDB${TB}Videos"; RUDOLF_BRING_TESTFS=vfat BFX copy $T/list > $T/c4 2>&1; r=$?
ok "20. FAT32 (said as one) and a file over 4 GB: said before copying (27), nothing copied" "$( [ $r = 27 ] && grep -q 'long.mp4' $T/c4 && [ ! -e "$T/media/usb2/Rudolf OS - Bring your files/Big/Bob" ] && echo 1)" "rc $r $(tail -3 $T/c4)"
BFX close big0
# ---- 4. "erase without keeping"; the destination checks
BFX scan lin0 > /dev/null 2>&1; BFX guard /dev/lin0 > /dev/null 2>&1; g1=$?; BFX decide lin0 erase > /dev/null; BFX guard /dev/lin0 > /dev/null 2>&1; g2=$?
ok "21. erase without keeping: refused before (12), allowed after the choice (0)" "$( [ $g1 = 12 ] && [ $g2 = 0 ] && echo 1)" "$g1 $g2"
BFX scan old0 > /dev/null 2>&1
L old0 0 "$T/media/usb0/elsewhere" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c5 2>&1; r1=$?
mkdir -p "$T/media/usb0/x"; ln -s /tmp "$T/media/usb0/Rudolf OS - Bring your files/lnk" 2>/dev/null
L old0 0 "$T/media/usb0/Rudolf OS - Bring your files/lnk" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c6 2>&1; r2=$?
L old0 0 "$DST" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c8 2>&1; r3=$?
mkdir -p "$T/media/usb0/Rudolf OS - Bring your files/Planted"; ln -s /etc "$T/media/usb0/Rudolf OS - Bring your files/Planted/Ann"
L old0 0 "$T/media/usb0/Rudolf OS - Bring your files/Planted" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c9 2>&1; r4=$?
L old0 0 "$DST-2" "p999${TB}Desktop" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c7 2>&1; r5=$?   # (each ends the copy by itself: 1.6.5, the review of #1680)
L old0 0 "$DST-3" "$ID_ANN${TB}../../etc" "$ID_ANN${TB}Desktop"; BFX copy $T/list > $T/c7b 2>&1; r6=$?
ok "22. only into the copy's folder on a drive, never through a link (nor one planted inside), never over an earlier copy; a person or folder the scan did not find is not copied" "$( [ $r1 = 2 ] && [ $r2 = 2 ] && [ $r3 = 2 ] && grep -q 'already holds a copy' $T/c8 && [ $r4 = 2 ] && [ ! -e /etc/Desktop ] && [ $r5 = 2 ] && [ $r6 = 2 ] && grep -q 'Not a person: p999' $T/c7 && grep -q 'Not a folder' $T/c7b && echo 1)" "$r1 $r2 $(cat $T/c6 | tail -1) $(head -3 $T/c7)"
BFX close old0; BFX close dty0; BFX close hib0; BFX close lin0
SAME=1; for i in win dirty hib lin; do [ "$(sha256sum $T/img/$i.img | cut -c1-64)" = "$(cat $T/img/$i.sum0)" ] || SAME=0; done
ok "23. nothing on the old disks changed (their images' SHA-256 as before)" "$SAME" ""
# ---- 5. BitLocker (cryptsetup's own test image: its recovery key and password)
if command -v cryptsetup >/dev/null && [ -n "${BITLK_IMAGES:-}" ] && [ -f "$BITLK_IMAGES/bitlk-aes-xts-128.img" ]; then
	disk blk0 "$BITLK_IMAGES/bitlk-aes-xts-128.img"; BFX scan blk0 > $T/s7 2>&1
	# (1.6.4 Part 9, item 4: the unlock is the one encryption helper's, drives-home crypt-open, built here for the host: the key
	#  checked by cryptsetup, no mapping made, as RUDOLF_BRING_TESTKEY did before; the same answers and statuses)
	printf 'RR_TEST_DEV=%s\nRR_TEST_SYS=%s\nRR_TEST_CRYPT_CHECKONLY=1\n' $T/dev $T/sys > $T/cr.conf
	gcc -O2 -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/cr.conf\"" -o $T/drives-home $R/iso/sys/rudolf-drives-home.c -lz 2>/dev/null || echo "FAIL drives-home could not be built"
	export RUDOLF_CRYPT=$T/drives-home
	ok "24. BitLocker: found as locked" "$( [ "$(J $T/s7 "d['locked'][0]['kind']+'/'+d['locked'][0]['part']")" = bitlocker/blk0p1 ] && echo 1)" "$(tail -2 $T/s7)"
	echo 111111-222222 | RUDOLF_BRING_TESTKEY=1 BFX unlock blk0p1 > $T/u1 2>&1; r1=$?
	echo '235818 357951 253979 013365 241120 245575 342914 591910' | RUDOLF_BRING_TESTKEY=1 BFX unlock blk0p1 > $T/u2 2>&1; r2=$?
	echo '235818357951253979013365241120245575342914591910' | RUDOLF_BRING_TESTKEY=1 BFX unlock blk0p1 > /dev/null 2>&1; r3=$?
	ok "25. the recovery key: a wrong one refused (3), the right one opens it (typed with spaces, or without dashes)" "$( [ $r1 = 3 ] && [ $r2 = 0 ] && [ $r3 = 0 ] && echo 1)" "$r1 $r2 $r3 $(cat $T/u1 $T/u2)"
	echo '111111-222222-333333-444444-555555-666666-777777-888888' | RUDOLF_BRING_TESTKEY=1 BFX unlock blk0p1 > $T/u4 2>&1; r4=$?
	echo 'not the password' | RUDOLF_BRING_TESTKEY=1 BFX unlock blk0p1 > $T/u5 2>&1; r5=$?
	ok "25b. (1.6.2 Part 27's BitLocker) a whole recovery key that is wrong (cryptsetup: 1, saying nothing) and a wrong password (2): \"That key does not open it.\" (3), not \"could not be opened here\"" "$( [ $r4 = 3 ] && [ $r5 = 3 ] && grep -q 'does not open it' $T/u4 && echo 1)" "$r4 $r5 $(cat $T/u4 $T/u5)"
	ok "26. the key is stored nowhere (not in the state folder)" "$( ! grep -rqs 235818 $T/state && echo 1)" ""
else echo "NOTE BitLocker not tested here (cryptsetup or BITLK_IMAGES missing)"; fi
# ---- 6. after installing: the copies found, one person's files brought into an account's folder (as its user)
BFX found > $T/f1 2>&1
ok "27. the copies on the plugged-in drives found: who and how much" "$(python3 -c "
import json,sys; d=json.load(open('$T/f1')); s=[x for x in d['sets'] if x['dir'].endswith('Old computer 2026-11-22')][0]
print(1 if s['system']=='windows' and s['last'] and sorted((p['name'],p['files']) for p in s['people'])==[('Ann',12),('Bob',2)] else 0)" 2>&1)" "$(cat $T/f1)"
H=$T/home; mkdir -p $H/Documents $H/Pictures $H/Desktop $H/Music $H/Videos $H/Downloads $H/.rudolf
echo "my own letter" > "$H/Documents/Letter to Mary.docx"; cp "$DST/Ann/Desktop/todo.txt" $H/Desktop/todo.txt; chown -R 4321:4321 $H
U="setpriv --reuid=4321 --regid=4321 --clear-groups"; cp $BF $T/bf.sh; chmod 755 $T/bf.sh   # (the account's user may not read the checkout: GitHub's runner's home is 0750)
$U env RUDOLF_BRING_MEDIA=$T/media RUDOLF_BRING_STATE=$T/state sh $T/bf.sh import "$DST" Ann $H > $T/i1 2>&1; r=$?
ok "28. brought in as the account's user: Documents, Pictures, Desktop, Music; Other into Documents/From the old computer" "$( [ $r = 0 ] && [ -f $H/Documents/Taxes/return.pdf ] && [ -f $H/Pictures/Trip/IMG_0003.JPG ] && [ -f $H/Music/song.mp3 ] && [ -f "$H/Documents/From the old computer/Saved Games/save1.sav" ] && [ "$(stat -c %u $H/Documents/Taxes/return.pdf)" = 4321 ] && echo 1)" "rc $r $(tail -3 $T/i1)"
ok "29. a name that clashes kept side by side; the same file already there not copied twice" "$( [ "$(cat "$H/Documents/Letter to Mary.docx")" = "my own letter" ] && [ -f "$H/Documents/Letter to Mary (from the old computer).docx" ] && [ ! -e "$H/Desktop/todo (from the old computer).txt" ] && grep -q '1 already there' $T/i1 && echo 1)" "$(ls $H/Documents $H/Desktop | tr '\n' ' ')"
ok "30. the list of what came in, for the antivirus (.rudolf/bring-imported.txt)" "$( [ "$(grep -c . $H/.rudolf/bring-imported.txt)" = 11 ] && grep -qx 'Pictures/Trip/IMG_0001.JPG' $H/.rudolf/bring-imported.txt && echo 1)" "$(cat $H/.rudolf/bring-imported.txt | head -3)"
echo changed >> "$DST/Bob/Videos/birthday.mp4"
$U env RUDOLF_BRING_MEDIA=$T/media RUDOLF_BRING_STATE=$T/state sh $T/bf.sh import "$DST" Bob $H > $T/i2 2>&1; r=$?
ok "31. a file changed on the drive since it was checked: not brought in, said" "$( [ $r = 3 ] && grep -q 'birthday.mp4 (changed on the drive' $T/i2 && [ ! -e $H/Videos/birthday.mp4 ] && echo 1)" "rc $r $(tail -2 $T/i2)"
$U env RUDOLF_BRING_MEDIA=$T/media sh $T/bf.sh import /etc Ann $H > $T/i3 2>&1; r1=$?; $U env RUDOLF_BRING_MEDIA=$T/media sh $T/bf.sh import "$DST" .. $H > /dev/null 2>&1; r2=$?
ok "32. only a copy under the drives, only a person of the copy" "$( [ $r1 = 2 ] && [ $r2 = 2 ] && echo 1)" "$r1 $r2"
# ---- 8. (1.6.5, docs/plan-1.6.5.md Part 9, item 10) straight from Windows beside Rudolf OS, open under /media for the account's own user alone
mkdir -p $T/media/nv0p3; ntfs-3g -o ro,uid=4321,gid=4321,umask=0077,allow_other $T/img/win.img $T/media/nv0p3; H2=$T/home2; mkdir -p $H2/Documents $H2/Pictures; echo "my own letter" > "$H2/Documents/Letter to Mary.docx"; echo note > $H2/Documents/keep.txt; chown -R 4321:4321 $H2
UB() { $U env RUDOLF_TEST_PATH=${RUDOLF_TEST_PATH:-} RUDOLF_BRING_MEDIA=$T/media RUDOLF_BRING_STATE=$T/state sh $T/bf.sh "$@"; }
UB look nv0p3 > $T/k1 2>&1; r=$?
ok "34. look: the same people and folders as the installer's scan finds, sized, by the account's own user" "$( [ $r = 0 ] && [ "$(J $T/k1 "d['os']+'|'+d['state']+'|'+'|'.join(sorted(p['name']+':'+','.join(f['k']+str(f['files']) for f in p['folders']) for p in d['people']))")" = 'windows|ok|Ann:Desktop1,Documents3,Pictures5,Music1,Other2|Bob:Videos2|Public:Documents1' ] && echo 1)" "rc $r $(tail -2 $T/k1)"
UB take nv0p3 Ann Documents,Pictures,Other $H2 > $T/k2 2>&1; r=$?
ok "35. take: the folders asked for alone, where they belong, the account's own; a name that clashes kept side by side; no programs, no AppData" "$( [ $r = 0 ] && [ "$(cd $H2 && find . -type f ! -path './.rudolf/*' | sort | tr '\n' '|')" = './Documents/From the old computer/OneDrive/Notes/n.txt|./Documents/From the old computer/Saved Games/save1.sav|./Documents/Letter to Mary (from the old computer).docx|./Documents/Letter to Mary.docx|./Documents/OneDrive/budget.xlsx|./Documents/Taxes/return.pdf|./Documents/keep.txt|./Pictures/Trip/IMG_0001.JPG|./Pictures/Trip/IMG_0002.JPG|./Pictures/Trip/IMG_0003.JPG|./Pictures/Trip/IMG_0004.JPG|./Pictures/Trip/IMG_0005.JPG|' ] && [ "$(cat "$H2/Documents/Letter to Mary.docx")" = "my own letter" ] && cmp -s $H2/Pictures/Trip/IMG_0002.JPG $T/media/nv0p3/Users/Ann/Pictures/Trip/IMG_0002.JPG && [ "$(stat -c %u $H2/Documents/Taxes/return.pdf)" = 4321 ] && echo 1)" "rc $r $(tail -3 $T/k2) $(cd $H2 && find . -type f | sort | tr '\n' ' ')"
ok "36. ...said for the page in one line, and listed for the antivirus" "$( [ "$(J $T/k2 "(d['files'],d['same'],d['bad'],d['online'])")" = '(10, 0, 0, 0)' ] && grep -q '^PROGRESS 10 10 ' $T/k2 && [ "$(grep -c . $H2/.rudolf/bring-imported.txt)" = 10 ] && echo 1)" "$(tail -3 $T/k2)"
UB take nv0p3 Ann Documents,Pictures,Other $H2 > $T/k3 2>&1; r=$?
ok "37. again: what is there already is not copied twice, the one kept side by side neither" "$( [ $r = 0 ] && [ "$(J $T/k3 "(d['files'],d['same'])")" = '(0, 10)' ] && echo 1)" "rc $r $(tail -2 $T/k3)"
r1=$(UB take nv0p3 Nobody Documents $H2 >/dev/null 2>&1; echo $?); r2=$(UB take nv0p3 'Ann/../Bob' Videos $H2 >/dev/null 2>&1; echo $?); r3=$(UB take nv0p3 Ann 'Documents,Windows' $H2 >/dev/null 2>&1; echo $?); r4=$(UB take nv0p3 Ann ../x $H2 >/dev/null 2>&1; echo $?); r5=$(UB look usb9 >/dev/null 2>&1; echo $?); ln -s nv0p3 $T/media/lnk; r6=$(UB look lnk >/dev/null 2>&1; echo $?); rm $T/media/lnk
ok "38. refused: a person who is not there, a path for one, a folder that is not one of the seven, a partition that is not open, a link to one" "$( [ "$r1$r2$r3$r4$r5$r6" = 222222 ] && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6"
r1=$(setpriv --reuid=4322 --regid=4322 --clear-groups env RUDOLF_BRING_MEDIA=$T/media RUDOLF_BRING_STATE=$T/state sh $T/bf.sh look nv0p3 2>&1; echo $?)
ok "39. another account's user reads nothing of it" "$(echo "$r1" | grep -q 'not open for this account' && [ "$(echo "$r1" | tail -1)" = 2 ] && echo 1)" "$r1"
mkdir -p $T/state; : > $T/state/stop; UB take nv0p3 Bob Videos $H2 > $T/k4 2>&1; r=$?; rm -f $T/state/stop
( n=0; while [ $n -lt 400 ]; do [ -s $H2/Videos/long.mp4.part ] && break; n=$((n + 1)); perl -e 'select undef,undef,undef,0.01' 2>/dev/null; done; : > $T/state/stop ) & UB take nv0p3 Bob Videos $H2 > $T/k5 2>&1; r2=$?; wait; rm -f $T/state/stop
ok "40. stopped, also in the middle of a large file: 130, nothing half written left behind" "$( [ $r = 130 ] && { [ $r2 = 130 ] || [ $r2 = 0 ]; } && [ -z "$(find $H2 -name '*.part')" ] && grep -q '^Stopped' $T/k4 && echo 1)" "$r $r2 $(tail -2 $T/k5)"
UB take nv0p3 Bob Videos $H2 > $T/k6 2>&1; r=$?; ok "41. the rest after a stop: the 70 MB file in pieces, whole" "$( [ $r = 0 ] && cmp -s $H2/Videos/long.mp4 $T/media/nv0p3/Users/Bob/Videos/long.mp4 && grep -q '^PROGRESS ' $T/k6 && echo 1)" "rc $r $(tail -2 $T/k6)"
umount $T/media/nv0p3
ok "42. nothing in Windows changed (the image's SHA-256 as before)" "$( [ "$(sha256sum $T/img/win.img | cut -c1-64)" = "$(cat $T/img/win.sum0)" ] && echo 1)" ""
# a home with less room than the files need; files kept online only (OneDrive), a file that cannot be read, a hibernated Windows
mkdir -p $T/media/nv0p4/Windows $T/media/nv0p4/Users/Eve/Documents $T/media/nv0p4/Users/Eve/Videos $T/small; printf HIBR > $T/media/nv0p4/hiberfil.sys; truncate -s 5000000 $T/media/nv0p4/Users/Eve/Documents/online.docx; echo real > $T/media/nv0p4/Users/Eve/Documents/real.docx; dd if=/dev/zero of=$T/media/nv0p4/Users/Eve/Documents/zeros.bin bs=8192 count=1 2>/dev/null
echo no > $T/media/nv0p4/Users/Eve/Documents/closed.docx; head -c 3000000 /dev/urandom > $T/media/nv0p4/Users/Eve/Videos/v.mp4; mount --bind $T/media/nv0p4 $T/media/nv0p4; chown -R 4321:4321 $T/media/nv0p4; chown 0:0 $T/media/nv0p4/Users/Eve/Documents/closed.docx; chmod 600 $T/media/nv0p4/Users/Eve/Documents/closed.docx
mount -t tmpfs -o size=66m,mode=755,uid=4321,gid=4321 none $T/small; mkdir $T/small/Documents; chown 4321:4321 $T/small/Documents
UB take nv0p4 Eve Documents,Videos $T/small > $T/k7 2>&1; r=$?; ok "43. not enough room (64 MB are left free): 28, said, nothing copied" "$( [ $r = 28 ] && grep -q '^Not enough room: 8 MB' $T/k7 && [ -z "$(find $T/small -type f)" ] && echo 1)" "rc $r $(tail -2 $T/k7)"
H3=$T/home3; mkdir -p $H3/Documents; chown -R 4321:4321 $H3; UB look nv0p4 > $T/k8 2>&1; UB take nv0p4 Eve Documents,Videos $H3 > $T/k9 2>&1; r=$?
ok "44. a file kept online only is counted, never brought in as an empty one; one that cannot be read is said (3); a hibernated Windows too" "$( [ $r = 3 ] && [ "$(J $T/k9 "(d['files'],d['bad'],d['online'])")" = '(3, 1, 1)' ] && [ ! -e $H3/Documents/online.docx ] && [ -f $H3/Documents/real.docx ] && [ "$(stat -c %s $H3/Documents/zeros.bin)" = 8192 ] && [ ! -e $H3/Documents/closed.docx ] && [ -z "$(find $H3 -name '*.part')" ] && grep -q 'closed.docx' $T/k9 && [ "$(J $T/k8 "d['state']")" = hibernated ] && echo 1)" "rc $r $(tail -5 $T/k9) $(ls $H3/Documents | tr '\n' ' ')"
# ---- 9. (1.6.5, the review of #1664) nothing of the account's own is written over: not a file named as the one being copied is until it is whole
# (NAME.part, as a browser names an unfinished download), nor one a program makes there meanwhile (a stand-in for cat makes it)
H4=$T/home4; mkdir -p $H4/Documents $T/mw; printf 'unfinished' > $H4/Documents/real.docx.part; printf '#!/bin/sh\ncase "$*" in *real.docx) echo made meanwhile > "$MW";; esac\nexec /bin/cat "$@"\n' > $T/mw/cat; chmod 755 $T/mw/cat; chown -R 4321:4321 $H4
UB take nv0p4 Eve Documents $H4 > $T/k10 2>&1; r=$?
ok "45. take: a NAME.part of the account's own stays as it was, and the file comes in beside it" "$( [ $r = 3 ] && [ "$(cat $H4/Documents/real.docx.part 2>/dev/null)" = unfinished ] && [ "$(cat $H4/Documents/real.docx)" = real ] && [ "$(find $H4 -name '*.part' | wc -l)" = 1 ] && echo 1)" "rc $r $(ls $H4/Documents | tr '\n' ' ')"
rm $H4/Documents/real.docx; MW=$H4/Documents/real.docx RUDOLF_TEST_PATH=$T/mw${RUDOLF_TEST_PATH:+:$RUDOLF_TEST_PATH} UB take nv0p4 Eve Documents $H4 > $T/k11 2>&1; r=$?
ok "46. ...a file a program makes there while the copy is on its way stays, the copy beside it" "$( [ $r = 3 ] && [ "$(cat $H4/Documents/real.docx)" = 'made meanwhile' ] && [ "$(cat "$H4/Documents/real (from the old computer).docx" 2>/dev/null)" = real ] && echo 1)" "rc $r $(ls $H4/Documents | tr '\n' ' ')"
H5=$T/home5; mkdir -p $H5/Documents/Taxes; printf 'unfinished' > $H5/Documents/Taxes/return.pdf.part; chown -R 4321:4321 $H5; chmod 755 $T/state; chown 0:0 $T/state; : > $T/state/stop
UB import "$DST" Ann $H5 > $T/i4 2>&1; r=$?; rm -f $T/state/stop; UB import "$DST" Ann $H5 > $T/i5 2>&1; r2=$?
ok "47. import: stopped, it says so (130, never 0: the page would take the copy for brought in); a NAME.part of the account's own stays" "$( [ $r = 130 ] && grep -q '^Stopped: 0 of' $T/i4 && [ $r2 = 0 ] && [ "$(cat $H5/Documents/Taxes/return.pdf.part 2>/dev/null)" = unfinished ] && [ -s $H5/Documents/Taxes/return.pdf ] && [ "$(find $H5 -name '*.part' | wc -l)" = 1 ] && echo 1)" "rc $r $r2 $(tail -2 $T/i4) $(ls $H5/Documents/Taxes | tr '\n' ' ')"
# ---- 10. (1.6.5, the review of #1672) what is asked for goes where it belongs, whole, or is said. Windows' partition here is a folder in memory
# (names with a line break cannot be made through ntfs-3g)
W5=$T/media/nv0p5; mkdir -p $W5; mount -t tmpfs none $W5; E5=$W5/Users/Eve; mkdir -p $W5/Windows $E5/Documents $E5/.config; H6=$T/home6; mkdir -p $H6/Documents $T/mw2; chown -R 4321:4321 $H6
python3 - $E5 <<'E'
import os, sys
u = sys.argv[1]; d = u + '/Documents/x\n5\t..'; os.makedirs(d + '/.config'); open(d + '/.config/evil', 'w').write('evil\n'); open(u + '/.config/evil', 'w').write('evil\n')
open(u + '/Documents/a\tb.txt', 'w').write('tab\n'); open(u + '/Documents/ok.txt', 'w').write('ok\n')
for n in (250, 252, 255): open(u + '/Documents/' + 'n' * (n - 4) + '.txt', 'w').write('long\n')
E
UB take nv0p5 Eve Documents $H6 > $T/k12 2>&1; r=$?
ok "48. a folder with a line break in its name puts nothing outside the folder it is for; it, and a file with a tab in its name, are said (3)" "$( [ $r = 3 ] && [ ! -e $H6/.config ] && [ -f $H6/Documents/ok.txt ] && [ "$(J $T/k12 "d['bad']")" = 2 ] && [ "$(grep -c 'in its name)' $T/k12)" = 2 ] && echo 1)" "rc $r $(cd $H6 && find . -type f | cut -c1-60 | tr '\n' ' ')"
ok "49. names of 250 to 255 bytes, too long to add .part to, come in too" "$( [ "$(find $H6/Documents -name 'nnn*.txt' | wc -l)" = 3 ] && [ "$(find $H6 -name '*.part' | wc -l)" = 0 ] && echo 1)" "$(ls $H6/Documents | cut -c1-20 | tr '\n' ' ')"
rm -rf $E5/Documents/* $H6/Documents/*; echo mine > $E5/Documents/r.txt; echo mine > $E5/Documents/d.txt
# (a program that makes the name in the very moment before the file gets it: a stand-in for what gives it, ln here, mv before; then with no second names)
for x in ln mv; do printf '#!/bin/sh\ncase "$*" in *Documents/r.txt*) [ -e "$HH/r.txt" ] || echo theirs > "$HH/r.txt";; *Documents/d.txt*) [ -e "$HH/d.txt" ] || mkdir "$HH/d.txt";; esac\n[ %s = "$NOX" ] && exit 1\nPATH=${PATH#*:}; exec %s "$@"\n' $x $x > $T/mw2/$x; chmod 755 $T/mw2/$x; done
for nox in none ln; do rm -rf $H6/Documents/*; HH=$H6/Documents NOX=$nox RUDOLF_TEST_PATH=$T/mw2${RUDOLF_TEST_PATH:+:$RUDOLF_TEST_PATH} UB take nv0p5 Eve Documents $H6 > $T/k13.$nox 2>&1; r=$?
	ok "50. a file or a folder made there in the last moment stays, the copy beside it ($([ $nox = ln ] && echo 'a drive without second names' || echo 'as on the disk'))" "$( [ $r = 0 ] && [ "$(cat $H6/Documents/r.txt)" = theirs ] && [ -d $H6/Documents/d.txt ] && [ -z "$(ls -A $H6/Documents/d.txt)" ] && [ "$(cat "$H6/Documents/r (from the old computer).txt")" = mine ] && [ "$(cat "$H6/Documents/d (from the old computer).txt")" = mine ] && [ -z "$(find $H6 -name '*.part')" ] && echo 1)" "rc $r $(cd $H6 && find Documents | tr '\n' ' ')"; done
rm -rf $E5/Documents/* $H6/Documents/*; i=0; while [ $i -lt 300 ]; do i=$((i + 1)); echo $i > "$E5/Documents/a file with quite a long name, number $i.txt"; done
mkdir $T/tmpf; mount -t tmpfs -o size=12k,mode=1777 none $T/tmpf; export TMPDIR=$T/tmpf
UB take nv0p5 Eve Documents $H6 > $T/k14 2>&1; r=$?; n=$(find $H6/Documents -type f | wc -l)
D6="$T/media/nv0p5/Rudolf OS - Bring your files/Old"; mkdir -p "$D6/Eve"; cp -r $E5/Documents "$D6/Eve/"; printf 'rudolf-bring 1\nperson\tEve\tEve\n' > "$D6/bring.txt"
( cd "$D6" && find Eve -type f -exec sha256sum {} + | sed 's/^\([0-9a-f]*\)  /\1  SZ  /' | while IFS= read -r l; do f=${l#*  SZ  }; printf '%s  %s  %s\n' "${l%%  *}" "$(stat -c %s "$f")" "$f"; done > bring.sha256 )
UB import "$D6" Eve $H6 > $T/i6 2>&1; r2=$?; unset TMPDIR; n2=$(find $H6/Documents -type f | wc -l)
ok "51. no room for the list of files (/tmp full): said, not done with a part of them (take, import)" "$( [ $r = 1 ] && [ $r2 = 1 ] && [ $n = 0 ] && [ $n2 = 0 ] && grep -q '^There is no room for the list' $T/k14 && grep -q '^There is no room for the list' $T/i6 && echo 1)" "rc $r $r2, files $n $n2"
H7=$T/home7; mkdir $H7; mount -t tmpfs -o size=1m,mode=755,uid=4321,gid=4321 none $H7; mkdir $H7/Documents; chown 4321:4321 $H7/Documents
UB import "$D6" Eve $H7 > $T/i7 2>&1; r=$?; n=$(find $H7/Documents -type f | wc -l)
ok "52. import: the computer's disk full in the middle: stopped (130) and said so, not taken for done; nothing half written; each that is there is on the antivirus's list" "$( [ $r = 130 ] && [ $n -gt 0 ] && [ $n -lt 300 ] && grep -q "^Stopped: this computer's disk is full. $n of 300 files" $T/i7 && [ -z "$(find $H7 -name '*.part')" ] && [ "$(grep -c . $H7/.rudolf/bring-imported.txt)" = $n ] && echo 1)" "rc $r, $n files; $(tail -1 $T/i7)"
rm -rf $H6/Documents/*; printf '#!/bin/sh\n[ -e "$D6/bring.sha256" ] && mv "$D6" "$D6.out"\nexit 0\n' > $T/mw2/touch; chmod 755 $T/mw2/touch; rm $T/mw2/mv $T/mw2/ln; chmod 777 "${D6%/*}" "$D6"; export D6
RUDOLF_TEST_PATH=$T/mw2${RUDOLF_TEST_PATH:+:$RUDOLF_TEST_PATH} UB import "$D6" Eve $H6 > $T/i8 2>&1; r=$?
ok "53. import: the drive taken out in the middle: stopped (130) and said so, not taken for done" "$( [ $r = 130 ] && grep -q '^Stopped: the drive was taken out. 1 of 300 files' $T/i8 && echo 1)" "rc $r; $(tail -1 $T/i8)"
# (the installer's own copy: the same list; what is not on it would be erased with the disk)
rm -rf $T/tmpf/*; mkdir -p $T/lin2/home/dora/.config $T/lin2/etc; cp $T/lin/etc/os-release $T/lin2/etc/; mkdir $T/lin2/home/dora/Documents; i=0; while [ $i -lt 200 ]; do i=$((i + 1)); echo $i > "$T/lin2/home/dora/Documents/a file with quite a long name, number $i.txt"; done
truncate -s 32M $T/img/lin2.img; mkfs.ext4 -q -F -d $T/lin2 $T/img/lin2.img; disk lin2 $T/img/lin2.img; usb sdu1 32; sh $BF scan lin2 > /dev/null 2>&1; pid=$(cut -f2 $T/state/lin2.people | head -1)
printf 'lin2 continue=0\n%s\n%s\tDocuments\n' "$T/media/sdu1/Rudolf OS - Bring your files/Full" $pid > $T/list9; TMPDIR=$T/tmpf sh $BF copy $T/list9 > $T/c9 2>&1; r=$?; sh $BF guard /dev/lin2 > /dev/null 2>&1; g=$?
ok "54. copy: no room for the list of files: said (1), and the install still refused" "$( [ $r = 1 ] && [ $g = 12 ] && [ ! -e $T/state/lin2.copied ] && grep -q '^There is no room for the list' $T/c9 && echo 1)" "rc $r guard $g $(tail -2 $T/c9)"
# ---- 11. (1.6.5, the review of #1680) three ways the installer's copy could be taken for done with files missing: the disk is erased after it
TOPD="Rudolf OS - Bring your files"; rm -rf $T/tmpf/*; mount -o remount,size=400k $T/tmpf; mkdir -p $T/w4 $T/two/home/fred/Documents $T/two/home/fred/.config $T/two/etc $T/lin2/home/dora/Pictures
cp $T/lin/etc/os-release $T/two/etc/; echo f > $T/two/home/fred/Documents/only.txt; echo p > $T/lin2/home/dora/Pictures/p.png; truncate -s 32M $T/img/two.img $T/img/lin3.img; mkfs.ext4 -q -F -d $T/two $T/img/two.img; mkfs.ext4 -q -F -d $T/lin2 $T/img/lin3.img
disk two0 $T/img/lin3.img $T/img/two.img; usb sdu2 32; sh $BF scan two0 > /dev/null 2>&1; pd=$(awk -F'\t' '$4=="dora" {print $2}' $T/state/two0.people); pf=$(awk -F'\t' '$4=="fred" {print $2}' $T/state/two0.people)
head -c 385000 /dev/zero > $T/tmpf/hog; printf '#!/bin/sh\ncase "$(pwd)" in */Pictures) rm -f %s/tmpf/hog;; esac\nPATH=${PATH#*:}; exec find "$@"\n' $T > $T/w4/find; chmod 755 $T/w4/find
printf 'two0 continue=0\n%s\n%s\tDocuments\n%s\tPictures\n' "$T/media/sdu2/$TOPD/A" $pd $pd > $T/list10; TMPDIR=$T/tmpf RUDOLF_TEST_PATH=$T/w4${RUDOLF_TEST_PATH:+:$RUDOLF_TEST_PATH} sh $BF copy $T/list10 > $T/c10 2>&1; r=$?; sh $BF guard /dev/two0 > /dev/null 2>&1; g=$?
ok "55. copy: /tmp full while the list is made and free again a moment later: said (1), the install refused" "$( [ $r = 1 ] && [ $g = 12 ] && [ ! -e $T/state/two0.partial ] && grep -q '^There is no room for the list' $T/c10 && echo 1)" "rc $r guard $g; $(tail -2 $T/c10 | cut -c1-200)"
umount $T/state/m/two0p2; printf 'two0 continue=0\n%s\n%s\tDocuments\n%s\tDocuments\n' "$T/media/sdu2/$TOPD/B" $pd $pf > $T/list11; sh $BF copy $T/list11 > $T/c11 2>&1; r=$?; sh $BF guard /dev/two0 > /dev/null 2>&1; g=$?
ok "56. copy: a person's partition closed since the disk was looked at: said (2) and nothing copied, not all but that person's files and done" "$( [ $r = 2 ] && [ $g = 12 ] && [ ! -e $T/state/two0.copied ] && tail -1 $T/c11 | grep -q "^fred's folder is not open any more" && echo 1)" "rc $r guard $g; $(tail -1 $T/c11)"
# (many small files with long names: their list is larger than the 1 MB left free)
mkdir -p $T/gi/etc $T/gi/home/gina/.config $T/gi/home/gina/Documents; cp $T/lin/etc/os-release $T/gi/etc/; python3 -c "import sys
for i in range(6000): open(f'{sys.argv[1]}/{i:05d}' + 'n' * 220 + '.txt', 'w').write('x\n')" $T/gi/home/gina/Documents
truncate -s 64M $T/img/gi.img; mkfs.ext4 -q -F -N 9000 -d $T/gi $T/img/gi.img; disk big0 $T/img/gi.img; truncate -s 48M $T/img/sdu3.img; mkfs.ext4 -q -F -N 9000 -m 0 $T/img/sdu3.img; mkdir -p $T/media/sdu3; mount -o loop,rw $T/img/sdu3.img $T/media/sdu3
fr=$(df -Pk $T/media/sdu3 | awk 'NR==2 {print $4}'); head -c $(((fr - 21500) * 1024)) /dev/zero > $T/media/sdu3/filler; sync; sh $BF scan big0 > /dev/null 2>&1; pg=$(cut -f2 $T/state/big0.people | head -1); DG="$T/media/sdu3/$TOPD/C"
printf 'big0 continue=0\n%s\n%s\tDocuments\n' "$DG" $pg > $T/list12; sh $BF copy $T/list12 > $T/c12 2>&1; r=$?; n=$(find "$DG" -name '0*.txt' | wc -l); nl=$(grep -c . "$DG/bring.sha256")
ok "57. copy: a drive that fills up has room for the list of what is on it: every file there is on the list, so that it is brought in" "$( [ $r = 28 ] && [ $n -gt 3000 ] && [ $n = $nl ] && [ "$(grep -c . $T/state/big0.done)" = $n ] && echo 1)" "rc $r, $n files, $nl on the list, $(grep -c . $T/state/big0.done) counted"
# (and when it cannot be written all the same: the drive full by another program's hand, a stand-in for cp and cat)
printf '#!/bin/sh\ncase "$*" in *bring.sha256*) exit 1;; esac\nPATH=${PATH#*:}; exec cp "$@"\n' > $T/w4/cp; chmod 755 $T/w4/cp; sh $BF scan two0 > /dev/null 2>&1
printf 'two0 continue=0\n%s\n%s\tPictures\n' "$T/media/sdu2/$TOPD/D" $pd > $T/list13; RUDOLF_TEST_PATH=$T/w4${RUDOLF_TEST_PATH:+:$RUDOLF_TEST_PATH} sh $BF copy $T/list13 > $T/c13 2>&1; r=$?; sh $BF guard /dev/two0 > /dev/null 2>&1; g=$?
ok "58. copy: the list could not be written on the drive: said (1), the install refused" "$( [ $r = 1 ] && [ $g = 12 ] && [ ! -e $T/state/two0.copied ] && tail -1 $T/c13 | grep -q '^The list of the files could not be written' && echo 1)" "rc $r guard $g; $(tail -1 $T/c13)"
# ---- 12. (1.6.5, the review of #1682) more ways the installer's copy was taken for done with files missing. An old disk that is failing: blocks on it are
# written over after the scan, so that the kernel itself says that a folder cannot be read
mkdir -p $T/fl/Windows $T/fl/Users/Ann/Documents $T/fl/Users/Ann/Music $T/fl/Users/Ann/Pictures/old $T/fl/Users/Ann/Videos $T/fl/Users/Eve/Documents $T/fl/Users/Eve/Holiday; echo a > $T/fl/Users/Ann/Documents/a.txt; echo m > $T/fl/Users/Ann/Music/m.mp3
echo o > $T/fl/Users/Ann/Pictures/old/o.png; truncate -s 8192 $T/fl/Users/Ann/Videos/cloud.mp4; echo v > $T/fl/Users/Ann/Videos/v.mp4; echo e > $T/fl/Users/Eve/Documents/e.txt; echo h > $T/fl/Users/Eve/Holiday/h.txt
FL=$T/img/fl.img; truncate -s 32M $FL; mkfs.ext4 -q -F -b 4096 -d $T/fl $FL; disk fl0 $FL; sh $BF scan fl0 > /dev/null 2>&1; pa=$(awk -F'\t' '$4=="Ann" {print $2}' $T/state/fl0.people); pe=$(awk -F'\t' '$4=="Eve" {print $2}' $T/state/fl0.people)
umount $T/state/m/fl0p1; for d in /Users/Eve /Users/Ann/Pictures/old; do head -c 4096 /dev/urandom | dd of=$FL bs=4096 seek=$(debugfs -R "blocks $d" $FL 2>/dev/null | tr -d ' ') conv=notrunc 2>/dev/null; done; debugfs -w -R 'clri /Users/Ann/Music' $FL > /dev/null 2>&1
sync; echo 3 > /proc/sys/vm/drop_caches; blockdev --flushbufs $T/dev/fl0p1; mount -t ext4 -o ro,noload $T/dev/fl0p1 $T/state/m/fl0p1
# FC NAME FOLDER...: Ann's Documents and FOLDER... ("PERSON KEY") copied into NAME: r its status, g the guard's after it, the words in $T/cf
FC() { n=$1; shift; { printf 'fl0 continue=0\n%s\n%s\tDocuments\n' "$T/media/sdu2/$TOPD/$n" $pa; for x; do printf '%s\t%s\n' $x; done; } > $T/listf; sh $BF copy $T/listf > $T/cf 2>&1; r=$?; sh $BF guard /dev/fl0 > /dev/null 2>&1; g=$?
	sh $BF scan fl0 > /dev/null 2>&1; }
FC E1 "$pe Documents" "$pe Other"
ok "59. copy: a person's folder that the disk no longer lets be listed: said (3), the install refused until the person agrees; not the others' files, and done" "$( ! ls -A $T/state/m/fl0p1/Users/Eve > /dev/null 2>&1 && [ $r = 3 ] && [ $g = 12 ] && grep -q 'Users/Eve ' $T/cf && echo 1)" "rc $r guard $g; $(tail -2 $T/cf)"
FC E2 "$pa Music"
ok "60. copy: a chosen folder that is there and cannot be opened: the same" "$( [ ! -e $T/state/m/fl0p1/Users/Ann/Music ] && [ $r = 3 ] && [ $g = 12 ] && grep -q 'Ann/Music' $T/cf && echo 1)" "rc $r guard $g; $(tail -2 $T/cf)"
FC E3 "$pa Videos"
ok "61. copy: a OneDrive file kept online only (its size, and nothing of it on the disk): not copied as zeros and called checked, but said (3)" "$( [ $r = 3 ] && [ $g = 12 ] && grep -q 'Ann/Videos/cloud.mp4' $T/cf && [ -f "$T/media/sdu2/$TOPD/E3/Ann/Videos/v.mp4" ] && [ ! -e "$T/media/sdu2/$TOPD/E3/Ann/Videos/cloud.mp4" ] && ! grep -q cloud "$T/media/sdu2/$TOPD/E3/bring.sha256" && echo 1)" "rc $r guard $g; $(tail -2 $T/cf)"
rm -rf $T/tmpf/*; mkdir -p $T/w5; printf '#!/bin/sh\nPATH=${PATH#*:}; case "$(pwd)" in */Pictures) cat /dev/zero > %s/tmpf/hog 2>/dev/null;; esac; find "$@"; r=$?; rm -f %s/tmpf/hog; exit $r\n' $T $T > $T/w5/find; chmod 755 $T/w5/find
OT=$RUDOLF_TEST_PATH; export RUDOLF_TEST_PATH=$T/w5${OT:+:$OT} TMPDIR=$T/tmpf; FC E4 "$pa Pictures"; export RUDOLF_TEST_PATH=$OT; unset TMPDIR
ok "62. copy: /tmp full just when a folder that cannot be read is to be written down: said all the same (3)" "$( [ $r = 3 ] && [ $g = 12 ] && grep -q 'Ann/Pictures' $T/cf && echo 1)" "rc $r guard $g; $(tail -2 $T/cf)"
mkdir -p $T/de/etc $T/de/home/hans/.config $T/de/home/hans/Dokumente $T/de/home/hans/Documents $T/de/home/hans/Arbeit/Bilder $T/de/home/hans/Bilder; cp $T/lin/etc/os-release $T/de/etc/
printf 'XDG_DOCUMENTS_DIR="$HOME/Dokumente"\nXDG_PICTURES_DIR="$HOME/Arbeit/Bilder"\n' > $T/de/home/hans/.config/user-dirs.dirs
echo 1 > $T/de/home/hans/Dokumente/brief.odt; echo 2 > $T/de/home/hans/Documents/letter.odt; echo 3 > $T/de/home/hans/Arbeit/Bilder/b.png; echo 4 > $T/de/home/hans/Bilder/alt.png
truncate -s 32M $T/img/de.img; mkfs.ext4 -q -F -d $T/de $T/img/de.img; disk de0 $T/img/de.img; sh $BF scan de0 > /dev/null 2>&1; ph=$(cut -f2 $T/state/de0.people)
{ printf 'de0 continue=0\n%s\n' "$T/media/sdu2/$TOPD/F"; for k in Desktop Documents Pictures Music Videos Downloads Other; do printf '%s\t%s\n' $ph $k; done; } > $T/list15; sh $BF copy $T/list15 > $T/c15 2>&1; r=$?
ok "63. copy: a home whose folders have other names (German), with a \"Documents\" and an old \"Bilder\" beside them: every folder chosen, every file copied" "$( [ $r = 0 ] && [ "$(find "$T/media/sdu2/$TOPD/F/hans" -type f | sed 's|.*/||' | sort -u | tr '\n' ' ')" = 'alt.png b.png brief.odt letter.odt ' ] && echo 1)" "rc $r; $(cd "$T/media/sdu2/$TOPD/F" && find hans -type f | tr '\n' ' ')"
# ---- 7. the same "Only personal files" as Copy to another drive
DC=$R/iso/sys/root/usr/lib/rudolf/drivecopy.sh
ok "33. the lists of what is left out are drivecopy.sh's" "$( [ "$(grep '^PF=' $BF)" = "$(grep '^PF=' $DC)" ] && [ "$(grep '^PX=' $BF)" = "$(grep '^PX=' $DC)" ] && echo 1)" ""
echo "$P passed, $F failed"; [ $F = 0 ]
