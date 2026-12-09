#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Rudolf OS beside another system on one GPT drive has partitions of its own
# numbered after the other system's: RUDOLFBOOT (its EFI system partition), RUDOLFMEDIA (its boot image, ISO 9660) and
# RUDOLFDATA. The start-up (initramfs/init), Replace the boot files (bootfiles.sh), the start-up files' check (espcheck) and
# rudolfd's firmware entry find them by what they are on that drive, never by number; Install here's layout (2 the EFI system
# partition, 3 RUDOLFDATA) is still looked for first, as before. On real loop drives (partx), and rudolfd in a private mount
# namespace with a stand-in /sys and EFI variables.   sh besidelayout163_t.sh   (root; gcc, python3, mke2fs, partx; ~5 s)
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; LIB=$ISO/sys/root/usr/lib/rudolf; IN=$ISO/initramfs/init
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (loop drives, a private mount namespace)"; exit 0; }
for t in gcc python3 mke2fs partx losetup blkid unshare; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d); LOOPS=; trap 'for l in $LOOPS; do partx -d "$l" 2>/dev/null; losetup -d "$l" 2>/dev/null; done; rm -rf "$W"' EXIT
N=0; F=0; e() { printf '%s\n' "$*"; }
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
mk() { python3 -I "$HERE/fixtures/mkgpt.py" "$@"; }
# a FAT file system labelled L (the release's own writer, mkimage.py), with FILES (SRC:PATH) in it, into partition P's place
fat() { out=$1; label=$2; shift 2; python3 -I - "$ISO/mkimage.py" "$out" "$label" "$@" <<'X'
import sys, importlib.util
s = importlib.util.spec_from_file_location('mk', sys.argv[1]); mk = importlib.util.module_from_spec(s); s.loader.exec_module(mk)
mk.fat_image(sys.argv[2], [a.split(':', 1) for a in sys.argv[4:]], label=sys.argv[3].encode().ljust(11)[:11])
X
}
# a minimal ISO 9660 volume (its primary volume descriptor and the set's end), as blkid knows one
iso() { python3 -I - "$1" <<'X'
import sys
f = open(sys.argv[1], 'wb'); f.truncate(1 << 20); pvd = bytearray(2048); pvd[0] = 1; pvd[1:6] = b'CD001'; pvd[6] = 1
pvd[40:72] = b'RUDOLF_OS'.ljust(32); f.seek(16 * 2048); f.write(pvd); t = bytearray(2048); t[0] = 255; t[1:6] = b'CD001'; t[6] = 1; f.write(t)
X
}
put() { dd if="$2" of="$1" bs=1M seek="$3" conv=notrunc status=none; }

# ---- the drive beside Windows: Windows' four partitions, then Rudolf OS's three (5 RUDOLFBOOT, 6 RUDOLFMEDIA, 7 RUDOLFDATA)
mk $W/bes.img 512 esp:1:16:EFI_system_partition msr:17:16:Microsoft_reserved_partition windows:33:96:Basic_data_partition winrecovery:129:32:Recovery \
	esp:161:32:RUDOLFBOOT linux:193:16:RUDOLFMEDIA linux:209:128:RUDOLFDATA
printf 'shim' > $W/shim; printf 'menu' > $W/grub; printf 'start' > $W/r; printf 'rec' > $W/rc
fat $W/rbt.img RUDOLFBOOT $W/shim:EFI/BOOT/BOOTX64.EFI $W/grub:EFI/BOOT/grubx64.efi $W/r:EFI/rudolf/rudolf.efi $W/rc:EFI/rudolf/recovery.efi
fat $W/wesp.img SYSTEM $W/shim:EFI/Microsoft/Boot/bootmgfw.efi
iso $W/med.img; mke2fs -q -F -t ext4 -L RUDOLFDATA $W/data.img 16M
put $W/bes.img $W/wesp.img 1; put $W/bes.img $W/rbt.img 161; put $W/bes.img $W/med.img 193; put $W/bes.img $W/data.img 209
B=$(losetup -f --show $W/bes.img) && LOOPS="$LOOPS $B" && partx -a "$B" 2>/dev/null
# ---- Install here's layout, for comparison: 2 an EFI system partition, 3 RUDOLFDATA (an MBR, as layout.sh makes it)
python3 -I - $W/inst.img <<'X'
import sys, struct
f = open(sys.argv[1], 'wb'); f.truncate(96 << 20); M = 2048
e = lambda t, a, n: struct.pack('<B3sB3sII', 0, b'\0\0\0', t, b'\0\0\0', a, n)
f.write(b'\0' * 440 + bytes.fromhex('6a5ba9d4') + b'\0\0' + bytes(16) + e(0xef, M, 16 * M) + e(0x83, 32 * M, 48 * M) + bytes(16) + b'\x55\xaa')
X
mke2fs -q -F -t ext4 -L RUDOLFDATA $W/d2.img 16M; put $W/inst.img $W/d2.img 32; fat $W/e2.img "RUDOLF EFI" $W/r:EFI/rudolf/rudolf.efi; put $W/inst.img $W/e2.img 1
I=$(losetup -f --show $W/inst.img) && LOOPS="$LOOPS $I" && partx -a "$I" 2>/dev/null
[ -b ${B}p7 ] && [ -b ${I}p3 ] || { echo "SKIP: the loop drives' partitions did not appear (partx)"; exit 0; }

# ---- 1. the start-up's helpers (initramfs/init, as it is)
awk '/^lbl\(\) \{/{f=1} f&&/^med_blk\(\) \{/{exit} f{print}' "$IN" > $W/h.sh
awk '/^med_disk\(\) \{/{f=1} f{print} f&&/^find_media\(\) \{/{exit}' "$IN" | sed '$d' >> $W/h.sh
awk '/^disk_of\(\) \{/' "$IN" >> $W/h.sh; awk '/^fw_esp\(\) \{/{f=1} f{print} f&&/esac; \}$/{exit}' "$IN" >> $W/h.sh
awk '/^praw\(\) \{/' "$IN" >> $W/h.sh   # (1.6.4 Part 4 step 1: fw_esp asks praw for PERSIST's own partition)
ok "1. the start-up's own helpers (part_lbl, iso_on, more_data, med_data, fw_esp) are taken from it" "$(grep -q '^part_lbl() {' $W/h.sh && grep -q '^iso_on() {' $W/h.sh && grep -q '^more_data() {' $W/h.sh && grep -q '^med_data() {' $W/h.sh && grep -q '^fw_esp() {' $W/h.sh && echo 1)" "$(head -c 600 $W/h.sh)"
H() { sh -c ". $W/h.sh; $*" 2>/dev/null; }
o="$(H part_lbl $B RUDOLFDATA 3) $(H part_lbl $B RUDOLFBOOT) $(H iso_on $B) $(H med_data ${B}p6 \&\& echo data)"
ok "2. beside Windows: RUDOLFDATA (7), RUDOLFBOOT (5) and the boot image (6) found by what they are; the image's drive has its RUDOLFDATA" "$([ "$o" = "${B}p7 ${B}p5 ${B}p6 data" ] && echo 1)" "$o"
o="$(H part_lbl $I RUDOLFDATA 3) [$(H part_lbl $I RUDOLFBOOT)] [$(H iso_on $I)]"
ok "3. Install here's layout as before: RUDOLFDATA is partition 3; no RUDOLFBOOT, no image in another partition" "$([ "$o" = "${I}p3 [] []" ] && echo 1)" "$o"
o=$(H more_data); o2=$(H iso_parts)
ok "4. the scans of every RUDOLFDATA and every boot image take Rudolf OS's beside Windows too, never Install here's partition 3 twice" "$(e "$o" | grep -qx "${B}p7" && ! e "$o" | grep -qx "${I}p3" && e "$o2" | grep -qx "${B}p6" && echo 1)" "$o / $o2"
o="$(sh -c ". $W/h.sh; PERSIST=${B}p7; fw_esp")"; o2="$(sh -c ". $W/h.sh; PERSIST=/dev/nvme0n1p3; fw_esp")"
ok "5. the EFI system partition the start-up file switch writes into: RUDOLFBOOT beside Windows, never Windows' own (1); Install here's partition 2 as before" "$([ "$o" = "${B}p5" ] && [ "$o2" = /dev/nvme0n1p2 ] && echo 1)" "$o / $o2"
ok "6. the start-up looks for boot images in other partitions after the first partitions and before whole drives, and keeps the old choices first" "$(grep -q 'MEDIA_DEVS:-/dev/sr\* /dev/sd?1 /dev/nvme?n?p1 /dev/vd?1 /dev/mmcblk?p1 \$(iso_parts) /dev/sd? ' "$IN" && grep -q 'is_data "\$(part3 "\$D")" && { part3 "\$D"; return; }' "$IN" && grep -q 'part_lbl "\$D" RUDOLFDATA && return;; esac' "$IN" && grep -q '_im=\$(iso_on "\$D") && PM=\$_im' "$IN" && [ "$(grep -c '\$(more_data); do' "$IN")" = 3 ] && echo 1)"

# ---- 2. Replace the boot files (bootfiles.sh) and the start-up files' check (espcheck)
awk '/^esp_part\(\) \{/{f=1} f{print} f&&/^beside_disk\(\) \{/{exit}' "$LIB/bootfiles.sh" > $W/b.sh
o="$(sh -c ". $W/b.sh; esp_part $B; beside_disk $B && echo beside; esp_part $I; beside_disk $I || echo whole")"
ok "7. bootfiles.sh: beside Windows the start-up files go into RUDOLFBOOT (5), never partition 2 (Windows' own); Install here's drive as before" "$([ "$(e "$o" | tr '\n' ' ')" = "${B}p5 beside ${I}p2 whole " ] && echo 1)" "$o"
ok "8. bootfiles.sh: the area at the start of a drive beside another system is never rebuilt (refused before anything), nor when the files have no room; files, stage and write take that drive" "$(grep -q 'beside_disk "\$D" && die "Rudolf OS is beside another system on \$D: the area at the drive.s start is the other system.s' "$LIB/bootfiles.sh" && grep -q '\[ -n "\$BES" \] && die "RUDOLFBOOT has no room' "$LIB/bootfiles.sh" && grep -q '\[ -n "\$BES" \] || \[ -n "\$(inst_table "\$D")" \] || die' "$LIB/bootfiles.sh" && grep -q 'beside_disk "\$DISK"; } || die' "$LIB/bootfiles.sh" && grep -q 'beside_disk "\$DEV" || \[ -n "\$(inst_table "\$DEV")" \]' "$LIB/bootfiles.sh" && echo 1)"
ES() { WD=$W unshare -m sh -c "mount -t tmpfs none /etc/rudolf 2>/dev/null || { mkdir -p $W/er; mount --bind $W/er /etc/rudolf; }; echo $1 > /etc/rudolf/persist; SBVERIFY=true sh $LIB/espcheck status" 2>&1; }
mkdir -p /etc/rudolf 2>/dev/null
if grep -qw vfat /proc/filesystems || { modprobe vfat 2>/dev/null && grep -qw vfat /proc/filesystems; }; then
	o=$(ES ${B}p7); o2=$(ES ${I}p3)
	ok "9. espcheck: beside Windows it checks the start-up files in RUDOLFBOOT itself (both there and signed); elsewhere the image's own EFI image, as before" "$([ "$o" = "start=official recovery=official" ] && [ "$o2" = "start=missing recovery=missing" ] && echo 1)" "$o / $o2"
else echo "SKIP 9. espcheck on RUDOLFBOOT: this kernel has no FAT file system (it runs on GitHub's runner)"; fi

# ---- 3. rudolfd's firmware entry: HD(5,GPT,<RUDOLFBOOT's GUID>,start,size)/\EFI\BOOT\BOOTX64.EFI, first; Windows' kept
gcc -O2 -w -o $W/rudolfd "$ISO/sys/rudolfd.c" -lz || { echo "FAIL rudolfd not built"; exit 1; }
cp $W/bes.img $W/disk
G=$(python3 -I - $W/disk <<'X'
import sys, struct
f = open(sys.argv[1], 'rb'); f.seek(1024); e = f.read(128 * 128)
for i in range(128):
    r = e[i*128:(i+1)*128]
    if r[56:56+20].decode('utf-16-le').rstrip('\0') == 'RUDOLFBOOT': print(i + 1, r[16:32].hex(), *struct.unpack('<QQ', r[32:48]))
X
)
set -- $G; PN=$1; GUID=$2; PA=$3; PB=$4
python3 -I - $W/vars <<'X'
import sys, os, struct
d = sys.argv[1]; os.makedirs(d); G = '8be4df61-93ca-11d2-aa0d-00e098032b8c'
def var(n, b): open(f'{d}/{n}-{G}', 'wb').write(struct.pack('<I', 7) + b)
def node(t, s, b): return bytes([t, s]) + struct.pack('<H', len(b) + 4) + b
fil = lambda p: node(4, 4, (p + '\0').encode('utf-16-le')); end = bytes([0x7f, 0xff, 4, 0])
def opt(t, p): return struct.pack('<IH', 1, len(p)) + (t + '\0').encode('utf-16-le') + p
var('Boot0000', opt('Windows Boot Manager', node(4, 1, struct.pack('<IQQ', 1, 2048, 32768) + bytes(16) + bytes([2, 2])) + fil('\\EFI\\Microsoft\\Boot\\bootmgfw.efi') + end))
var('BootOrder', struct.pack('<H', 0)); var('BootCurrent', struct.pack('<H', 0))
X
D="$W/sys/devices/pci0000:00/0000:00:02.2/0000:01:00.0/nvme/nvme0/nvme0n1"
mkdir -p $W/sys/devices/pci0000:00/firmware_node "$D/queue" "$D/nvme0n1p$PN" "$D/nvme0n1p7" $W/sys/block $W/sys/class/block $W/sys/firmware/efi/efivars
echo 0 > $W/sys/devices/pci0000:00/firmware_node/uid; echo 1 > $D/nsid; echo 0 > $D/removable; echo 512 > $D/queue/logical_block_size
echo 7 > $D/nvme0n1p7/partition; echo $PN > $D/nvme0n1p$PN/partition
ln -s ../devices/pci0000:00/0000:00:02.2/0000:01:00.0/nvme/nvme0/nvme0n1 $W/sys/block/nvme0n1
ln -s ../../devices/pci0000:00/0000:00:02.2/0000:01:00.0/nvme/nvme0/nvme0n1/nvme0n1p7 $W/sys/class/block/nvme0n1p7
cat > $W/in.sh <<'X'
W=$WD; mount --bind $W/sys /sys; mount --bind $W/vars /sys/firmware/efi/efivars
mkdir -p $W/run $W/persist/var/log; mount --bind $W/run /run; mkdir -p /run/rudolf; touch /run/rudolf/persistent
mkdir -p /persist; mount --bind $W/persist /persist
cp -a /etc $W/etc2 2>/dev/null; mount --bind $W/etc2 /etc; mkdir -p /etc/rudolf; echo /dev/nvme0n1p7 > /etc/rudolf/persist
mount -t tmpfs none /dev 2>/dev/null; touch /dev/nvme0n1; mount --bind $W/disk /dev/nvme0n1
"$@"
X
RD() { WD=$W unshare -m -n sh $W/in.sh "$@" 2>&1; }
dump() { python3 -I - $W/vars <<'X'
import sys, os, struct
d = sys.argv[1]; out = []
for n in sorted(os.listdir(d)):
    b = open(f'{d}/{n}', 'rb').read()[4:]; k = n.split('-')[0]
    if k == 'BootOrder': out.append(k + '=' + ','.join('%04X' % x for x in struct.unpack('<%dH' % (len(b) // 2), b)))
    elif k.startswith('Boot') and k != 'BootCurrent':
        j = 6
        while j + 1 < len(b) and (b[j] or b[j + 1]): j += 2
        t = b[6:j].decode('utf-16-le'); i = j + 2; pl = struct.unpack('<H', b[4:6])[0]; p = b[i:i + pl]
        out.append(f'{k} "{t}" {p.hex()}')
print('\n'.join(out))
X
}
WANT=$(python3 -I -c "
import struct,sys; n,g,a,b=int(sys.argv[1]),bytes.fromhex(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
node=lambda t,s,x: bytes([t,s])+struct.pack('<H',len(x)+4)+x
print((node(4,1,struct.pack('<IQQ',n,a,b-a+1)+g+bytes([2,2]))+node(4,4,'\\\\EFI\\\\BOOT\\\\BOOTX64.EFI\0'.encode('utf-16-le'))+bytes([0x7f,0xff,4,0])).hex())" $PN $GUID $PA $PB)
o=$(RD $W/rudolfd --boot-entry fix); v=$(dump)
ok "10. rudolfd beside Windows: a \"Rudolf OS\" entry naming RUDOLFBOOT (partition $PN, its own GUID, start and size) and \\EFI\\BOOT\\BOOTX64.EFI, never the drive alone; first in the order, Windows' entry kept after it" "$(e "$v" | grep -q "^Boot0001 \"Rudolf OS\" $WANT$" && e "$v" | grep -q '^Boot0000 "Windows Boot Manager"' && e "$v" | grep -q '^BootOrder=0001,0000$' && e "$o" | grep -q "beside another system on /dev/nvme0n1: its start-up files are in partition $PN (RUDOLFBOOT)" && echo 1)" "$o / $v / want $WANT"
o=$(RD $W/rudolfd --boot-entry check); v2=$(dump)
ok "11. ...checked again: right, nothing changed" "$(e "$o" | grep -q '"Rudolf OS" is right' && [ "$v" = "$v2" ] && echo 1)" "$o"
cp $W/inst.img $W/disk; rm -f $W/sys/class/block/nvme0n1p7; mkdir -p $W/sys/class/block/nvme0n1p3; o=$(RD sh -c "echo /dev/nvme0n1p3 > /etc/rudolf/persist; $W/rudolfd --boot-entry check")
ok "12. Install here's drive is still taken as before (partition 3, its MBR layout), not as beside another system" "$(! e "$o" | grep -q 'beside another system' && e "$o" | grep -q 'The drive: /dev/nvme0n1' && echo 1)" "$o"
# install.sh beside makes the entry for the drive it has just installed, from the USB stick: rudolfd --boot-entry beside PART
cp $W/bes.img $W/disk; rm -rf $W/sys/class/block/nvme0n1p3; ln -s ../../devices/pci0000:00/0000:00:02.2/0000:01:00.0/nvme/nvme0/nvme0n1/nvme0n1p7 $W/sys/class/block/nvme0n1p7
rm -f $W/vars/Boot0001-* $W/vars/Boot0002-*; python3 -I -c "import struct,sys; open(sys.argv[1]+'/BootOrder-8be4df61-93ca-11d2-aa0d-00e098032b8c','wb').write(struct.pack('<IH',7,0))" $W/vars
o=$(RD sh -c "rm -f /run/rudolf/persistent; echo /dev/sdz3 > /etc/rudolf/persist; $W/rudolfd --boot-entry beside /dev/nvme0n1p7; echo rc=\$?"); v=$(dump)
ok "13. rudolfd --boot-entry beside RUDOLFDATA (from the stick, the new drive's): its entry made for RUDOLFBOOT and first, whatever the running system's own files are" "$(e "$o" | grep -q '^rc=0$' && e "$v" | grep -q "^Boot0001 \"Rudolf OS\" $WANT$" && e "$v" | grep -q '^BootOrder=0001,0000$' && echo 1)" "$o / $v"
o=$(RD sh -c "$W/rudolfd --boot-entry unbeside /dev/nvme0n1; echo rc=\$?"); v3=$(dump)
ok "13b. rudolfd --boot-entry unbeside (Remove Rudolf OS from this drive): the entry naming its RUDOLFBOOT taken out and out of the order, Windows' kept" "$(e "$o" | grep -q '^rc=0$' && e "$o" | grep -q '^Boot0001 taken out' && ! e "$v3" | grep -q 'Rudolf OS' && e "$v3" | grep -q '^Boot0000 "Windows Boot Manager"' && e "$v3" | grep -q '^BootOrder=0000$' && echo 1)" "$o / $v3"
RD sh -c "$W/rudolfd --boot-entry beside /dev/nvme0n1p7" >/dev/null; v=$(dump)
cp $W/inst.img $W/disk; o=$(RD sh -c "$W/rudolfd --boot-entry beside /dev/nvme0n1p7; echo rc=\$?")
ok "14. ...and refused for a drive without Rudolf OS beside another system (no RUDOLFBOOT), nothing written" "$(e "$o" | grep -q '^rc=2$' && e "$o" | grep -q 'is not RUDOLFDATA beside another system' && [ "$(dump)" = "$v" ] && echo 1)" "$o"
e "$((N-F))/$N passed"; [ $F = 0 ]
