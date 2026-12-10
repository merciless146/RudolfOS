#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, items 2 to 4): the start-up's (iso/initramfs/init) steps for an encrypted RUDOLFDATA, its
# own functions taken from it as they are and run with rudolf-unlock played (the program itself: unlock164_t.sh and, with the
# console and the device mapper, unlock164_q.sh), on a stand-in /dev and /sys in a mount namespace of their own:
#   - which volume: only the start drive's LUKS2 RUDOLFDATA (partition 3 first, then any other: beside another system),
#     never a disc's, never another drive's; the start drive counts as one with its own RUDOLFDATA;
#   - opened once: with the key handed over when there is one (rudolf-unlock key; no prompt), else the prompt; the handed-over
#     key's file removed either way; the saved data chosen is then that mapping, whatever rudolf.persist names;
#   - (step 3) the restart through the firmware (fw_switch) asks once more, and says why: its mark on the drive's EFI system
#     partition (partition 2, or RUDOLFBOOT beside another system) is found at the prompt, said and removed; none, no line;
#   - the handover: the key goes with each of the three handovers (an update's, Recovery mode's, the official recovery
#     system's) as an extra initramfs after the recovery file's own one, 0600; nothing of it is left before the system starts
#     or when the start stops; which drive PERSIST is on is its partition's, not its mapping's;
#   - (step 4) Recovery mode from a USB stick on an encrypted computer: the system handed over to is told the computer's own
#     boot image as its media (own_media, med_nc), and a start-up handed a key whose media's drive has no volume tries it on
#     the first internal drive's volume alone, never a prompt.
# Needs root (a mount namespace: unshare), busybox or coreutils.   sh initcrypt164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v unshare >/dev/null || { echo "SKIP: needs unshare"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); IN=$HERE/../../initramfs/init; T=$(mktemp -d /tmp/ic164.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
# the functions, as the start-up has them (each from its first line to where its braces close)
fn() { awk -v n="$1" 'BEGIN{p="^" n "\\(\\) \\{"} $0 ~ p {f=1} f{print; o+=gsub(/\{/,"{"); o-=gsub(/\}/,"}"); if (o<=0) exit}' "$IN"; }
{ for f in parts_of med_disk med_data part_lbl lbl typ iso_on whole disk_of part3 is_data luks_of esp_of fw_note ho_forget ho_initrd open_data praw choose_persist med_nc own_media has; do fn $f; done; echo 'FWNOTE=EFI/rudolf/fw-switch-asks'; } > $T/f.sh
for f in luks_of esp_of fw_note ho_forget ho_initrd open_data praw choose_persist med_nc own_media; do grep -q "^$f() {" $T/f.sh || echo "FAIL the start-up has no $f()"; done
sed -i -e "s#/tmp/#@T@/tmp/#g" -e "s#/etc/rudolf-volkey#@T@/etc/rudolf-volkey#g" -e "s#/etc/rudolf-kexec-initrd#@T@/etc/rudolf-kexec-initrd#g" -e "s#@T@#$T#g" $T/f.sh
mkdir -p $T/bin $T/etc $T/tmp $T/fake
# rudolf-unlock played: probe answers for the partitions listed in $T/luks; key and open as $T/keyrc and $T/openrc say; each call logged
cat > $T/bin/rudolf-unlock <<X
#!/bin/sh
echo "\$*" >> $T/calls
case "\$1" in
probe) grep -qx "\$2" $T/luks 2>/dev/null;;
key) rm -f "\$4"; r=\$(cat $T/keyrc 2>/dev/null || echo 0); [ "\$r" = 0 ] && : > $T/tmp/rudolf-volkey.cpio; exit \$r;;
open) r=\$(cat $T/openrc 2>/dev/null || echo 0); [ "\$r" = 0 ] && : > $T/tmp/rudolf-volkey.cpio; exit \$r;;
forget) rm -f $T/tmp/rudolf-volkey.cpio;;
esac
X
cat > $T/bin/mount <<X
#!/bin/sh
# (the EFI system partition played: a vfat mount is a bind of \$T/esp/NAME; a remount is logged)
case "\$*" in "-t vfat -o ro "*) [ -d $T/esp/\${5##*/} ] || exit 32; exec /bin/mount --bind $T/esp/\${5##*/} "\$6";; "-o remount,rw"*) echo "remount \$3" >> $T/calls; exit 0;; esac
exec /bin/mount "\$@"
X
printf '#!/bin/sh\nexit 0\n' > $T/bin/clear; printf '#!/bin/sh\necho "LABEL=\\"$(cat %s/lbl/$(basename $1) 2>/dev/null)\\" TYPE=\\"$(cat %s/typ/$(basename $1) 2>/dev/null)\\""\n' $T $T > $T/bin/blkid
sed -i 's#echo "LABEL#echo "x: LABEL#' $T/bin/blkid; chmod 755 $T/bin/*
mkdir -p $T/lbl $T/typ
# (step 4: the target's own block for a key handed over from Recovery mode on a stick, taken from the start-up as it is)
awk '/^if ! has rudolf.nopersist=1 && \[ ! -e \/dev\/mapper\/rudolfdata \] && \[ -s \/etc\/rudolf-volkey \]; then$/{f=1} f{print} f&&/^fi$/{exit}' $IN | sed "s#/etc/rudolf-volkey#$T/etc/rudolf-volkey#g" > $T/rk.sh
cat > $T/run.sh <<X
#!/bin/sh
# (in a mount namespace of its own: a stand-in /dev and /sys/class/block)
mount -t tmpfs none /dev && mount -t tmpfs none $T/fake && mkdir -p $T/fake/block && mount --bind $T/fake/block /sys/class/block || exit 9
mkdir -p /dev/mapper
dev() { mknod /dev/\$1 b 8 \$2 2>/dev/null; }
disk() { mkdir -p /sys/class/block/\$1; }
part() { mkdir -p /sys/class/block/\$1/\$2 && : > /sys/class/block/\$1/\$2/partition; mkdir -p /sys/class/block/\$2; dev \$2 \$3; }
disk sda; dev sda 0; part sda sda1 1; part sda sda2 2; part sda sda3 3
disk sdb; dev sdb 16; part sdb sdb1 17; part sdb sdb3 19
disk nvme0n1; dev nvme0n1 32; part nvme0n1 nvme0n1p1 33; part nvme0n1 nvme0n1p5 37
mknod /dev/sr0 b 11 0
export PATH=$T/bin:\$PATH CMD=""
. $T/f.sh
note() { :; }; say() { :; }
is_usb() { grep -qx "\${1##*/}" $T/usb 2>/dev/null; }
eval "\$1"
X
chmod 755 $T/run.sh
ns() { unshare -m --propagation private sh $T/run.sh "$@" 2>&1; }
printf '/dev/sda3\n/dev/nvme0n1p5\n/dev/sdb1\n' > $T/luks
r=$(ns 'for m in /dev/sda /dev/sda1 /dev/nvme0n1 /dev/nvme0n1p1 /dev/sdb /dev/sr0 ""; do echo "[$m] $(luks_of "$m" || echo none)"; done')
ok "1. luks_of: the start drive's encrypted RUDOLFDATA, partition 3 first (/dev/sda, and from its partition 1), another number beside another system (nvme0n1p5); none on a disc or with no media; another drive's (sdb1) only for sdb itself" "$([ "$(echo $r)" = "[/dev/sda] /dev/sda3 [/dev/sda1] /dev/sda3 [/dev/nvme0n1] /dev/nvme0n1p5 [/dev/nvme0n1p1] /dev/nvme0n1p5 [/dev/sdb] /dev/sdb1 [/dev/sr0] none [] none" ] && echo 1)" "$r"
r=$(ns 'med_data /dev/sda && echo yes || echo no')
ok "2. the start drive with an encrypted RUDOLFDATA counts as one with its own (find_media takes it at once, as a plain one)" "$([ "$r" = yes ] && echo 1)" "$r"
: > $T/calls; echo k > $T/etc/rudolf-volkey; echo 0 > $T/keyrc
r=$(ns 'open_data /dev/sda3; echo "rc=$? map=$CRYPT_MAP raw=$CRYPT_RAW"')
ok "3. open_data with the key handed over: rudolf-unlock key, no prompt; its file removed; the mapping /dev/mapper/rudolfdata, its partition sda3" "$([ "$r" = "rc=0 map=/dev/mapper/rudolfdata raw=/dev/sda3" ] && [ "$(cat $T/calls)" = "key /dev/sda3 rudolfdata $T/etc/rudolf-volkey" ] && [ ! -e $T/etc/rudolf-volkey ] && echo 1)" "$r / $(cat $T/calls)"
: > $T/calls; echo k > $T/etc/rudolf-volkey; echo 3 > $T/keyrc; echo 0 > $T/openrc
r=$(ns 'open_data /dev/sda3; echo "rc=$? map=$CRYPT_MAP"')
ok "4. a key handed over that does not open it: the prompt asks (rudolf-unlock open), the file removed all the same" "$([ "$r" = "rc=0 map=/dev/mapper/rudolfdata" ] && [ "$(sed -n 2p $T/calls)" = "open /dev/sda3 rudolfdata" ] && [ ! -e $T/etc/rudolf-volkey ] && echo 1)" "$r / $(cat $T/calls)"
: > $T/calls; echo 3 > $T/openrc
r=$(ns 'open_data /dev/sda3; echo "rc=$? map=[$CRYPT_MAP]"')
ok "5. no key at the prompt (3): not opened, nothing chosen in its place" "$([ "$r" = "rc=3 map=[]" ] && echo 1)" "$r"
r=$(ns 'CMD="rudolf.slot=a rudolf.persist=1234"; SLOT=a; CRYPT_MAP=/dev/mapper/rudolfdata; MEDIA=/dev/sdb; choose_persist; CRYPT_MAP=; echo "[$(choose_persist)]"')
ok "6. choose_persist: the opened volume first, whatever rudolf.persist names or other drives hold" "$([ "$(echo $r)" = "/dev/mapper/rudolfdata []" ] && echo 1)" "$r"
r=$(ns 'CRYPT_MAP=/dev/mapper/rudolfdata; CRYPT_RAW=/dev/sda3; PERSIST=$CRYPT_MAP; echo $(praw) $(disk_of $(praw)); PERSIST=/dev/sdb3; praw')
ok "7. praw: which partition PERSIST is on (the encrypted volume's own partition, for its drive and its EFI system partition)" "$([ "$(echo $r)" = "/dev/sda3 /dev/sda /dev/sdb3" ] && echo 1)" "$r"
rm -f $T/etc/rudolf-kexec-initrd $T/tmp/* 2>/dev/null   # (tmp/fwn, fw_note's folder, stays)
r0=$(ns 'echo "[$(ho_initrd)]"'); printf 'REC' > $T/etc/rudolf-kexec-initrd; r1=$(ns 'echo "[$(ho_initrd)]"')
printf 'KEY' > $T/tmp/rudolf-volkey.cpio; r2=$(ns 'echo "[$(ho_initrd)]"'); c2=$(cat $T/tmp/ho-initrd 2>/dev/null); m2=$(stat -c %a $T/tmp/ho-initrd 2>/dev/null)
rm -f $T/etc/rudolf-kexec-initrd; r3=$(ns 'ho_initrd'); c3=$(cat $T/tmp/ho-initrd 2>/dev/null)
ok "8. ho_initrd: nothing to hand over: none; Recovery's own: it; a volume open: the key after Recovery's own (one file, 0600), or alone" "$([ "$r0" = "[]" ] && [ "$r1" = "[$T/etc/rudolf-kexec-initrd]" ] && [ "$r2" = "[$T/tmp/ho-initrd]" ] && [ "$c2" = RECKEY ] && [ "$m2" = 600 ] && [ "$r3" = "$T/tmp/ho-initrd" ] && [ "$c3" = KEY ] && echo 1)" "$r0 $r1 $r2 [$c2] $m2 $r3 [$c3]"
: > $T/calls; echo k > $T/etc/rudolf-volkey; ns 'ho_forget' >/dev/null
ok "9. ho_forget: the handover's file and the key handed over removed, rudolf-unlock forget run" "$([ ! -e $T/tmp/ho-initrd ] && [ ! -e $T/etc/rudolf-volkey ] && [ ! -e $T/tmp/rudolf-volkey.cpio ] && grep -qx forget $T/calls && echo 1)" "$(ls $T/tmp $T/etc) $(cat $T/calls)"
mkdir -p $T/esp/sda2/EFI/rudolf $T/esp/nvme0n1p1/EFI/rudolf; echo RUDOLFBOOT > $T/lbl/nvme0n1p1
r=$(ns 'echo $(esp_of /dev/sda3) $(esp_of /dev/nvme0n1p5); echo "[$(esp_of /dev/sdb1)]"')
ok "13. esp_of: the encrypted partition's EFI system partition: partition 2 of Install here's drive (sda3 -> sda2), RUDOLFBOOT beside another system (nvme0n1p5 -> nvme0n1p1); none for another number with no RUDOLFBOOT" "$([ "$(echo $r)" = "/dev/sda2 /dev/nvme0n1p1 []" ] && echo 1)" "$r"
: > $T/calls; echo 0 > $T/openrc; : > $T/esp/sda2/EFI/rudolf/fw-switch-asks
r=$(ns 'say() { echo "SAY $*"; }; open_data /dev/sda3; echo "rc=$?"')
m=$(ls $T/esp/sda2/EFI/rudolf)
ok "14. after fw_switch's restart (its mark on the EFI system partition): the prompt says why it asks again, then asks; the mark removed (the partition remounted to write)" "$(echo "$r" | grep -q '^SAY Rudolf OS: asking again because the computer has just restarted through its firmware' && echo "$r" | grep -q '^rc=0$' && [ -z "$m" ] && grep -q '^remount ' $T/calls && grep -qx 'open /dev/sda3 rudolfdata' $T/calls && echo 1)" "$r / [$m] / $(cat $T/calls)"
: > $T/calls; : > $T/esp/nvme0n1p1/EFI/rudolf/fw-switch-asks
r=$(ns 'say() { echo "SAY $*"; }; open_data /dev/sda3; echo "rc=$?"; open_data /dev/nvme0n1p5; echo "rc=$?"')
m=$(ls $T/esp/nvme0n1p1/EFI/rudolf)
ok "15. ...and an ordinary start says nothing more (sda: no mark); beside another system the mark is RUDOLFBOOT's" "$([ "$(echo "$r" | grep -c '^SAY ')" = 1 ] && [ "$(echo "$r" | head -1)" = rc=0 ] && [ -z "$m" ] && [ "$(grep -c '^open ' $T/calls)" = 2 ] && echo 1)" "$r / [$m] / $(cat $T/calls)"
fs=$(awk '/^fw_switch\(\) \{/{f=1} f{print} f&&/^}/{exit}' $IN)
ok "16. fw_switch leaves its mark only for an encrypted drive, after the new start-up file is in place and before its restart" "$(echo "$fs" | grep -q '\[ -n "$CRYPT_MAP" \] && { : > $_e/$FWNOTE; sync; }' && [ "$(echo "$fs" | grep -n 'FWNOTE' | cut -d: -f1)" -gt "$(echo "$fs" | grep -n 'mv -f $_r.new $_r' | cut -d: -f1)" ] && [ "$(echo "$fs" | grep -n 'FWNOTE' | cut -d: -f1)" -lt "$(echo "$fs" | grep -n 'reboot -f' | cut -d: -f1)" ] && echo 1)" "$(echo "$fs" | grep -n 'FWNOTE\|reboot')"
# ---- step 4: Recovery mode from a USB stick on an encrypted computer
echo iso9660 > $T/typ/sda1; echo iso9660 > $T/typ/nvme0n1p5; echo iso9660 > $T/typ/sdb
r=$(ns 'echo "[$(own_media /dev/sda)] [$(own_media /dev/nvme0n1)] [$(own_media /dev/sdb)]"; rm -f /dev/sdb1; echo "[$(own_media /dev/sdb)]"')
ok "17. own_media: the computer's own boot image: a partition 1 holding it (sda1), else the whole drive when the image is at its start (Install here's: partition 1 cleared), else its ISO 9660 partition beside another system (nvme0n1p5)" "$([ "$(echo $r)" = "[/dev/sda1] [/dev/nvme0n1p5] [/dev/sdb] [/dev/sdb]" ] && echo 1)" "$r"
rm -f $T/typ/sdb; r=$(ns 'echo "[$(own_media /dev/sdb)]"')
ok "17b. ...nothing when the drive has none" "$([ "$r" = "[]" ] && echo 1)" "$r"
rm -f $T/typ/nvme0n1p5
r=$(ns ': > /sys/class/block/sdb1/partition; : > /sys/class/block/sda1/partition; MEDIA=/dev/sdb1; echo "[$(med_nc)]"; MEDIA=/dev/sdb; echo "[$(med_nc)]"; MEDIA=; echo "[$(med_nc)]"; RMED=/dev/sda1; MEDIA=/dev/sdb1; echo "[$(med_nc)]"; RMED=/dev/nvme0n1; echo "[$(med_nc)]"')
ok "18. med_nc: this start's media (a partition: rudolf.mediadev=, a whole drive: rudolf.mediadisk=, none: nothing), or the computer's own image once Recovery mode from a stick opened its drive (RMED, likewise)" "$([ "$(echo $r)" = "[ rudolf.mediadev=/dev/sdb1] [ rudolf.mediadisk=/dev/sdb] [] [ rudolf.mediadev=/dev/sda1] [ rudolf.mediadisk=/dev/nvme0n1]" ] && echo 1)" "$r"
printf '/dev/sda3\n' > $T/luks; echo sdb > $T/usb; : > $T/calls; echo k > $T/etc/rudolf-volkey; echo 0 > $T/keyrc
r=$(ns ". $T/rk.sh; echo \"map=\$CRYPT_MAP raw=\$CRYPT_RAW\"")
ok "19. a key handed over whose media's drive has none (the stick's): the first internal drive's volume opened with it (rudolf-unlock key), no prompt; the file gone" "$([ "$r" = "map=/dev/mapper/rudolfdata raw=/dev/sda3" ] && [ "$(grep -v '^probe' $T/calls)" = "key /dev/sda3 rudolfdata $T/etc/rudolf-volkey" ] && [ ! -e $T/etc/rudolf-volkey ] && echo 1)" "$r / $(cat $T/calls)"
: > $T/calls; echo k > $T/etc/rudolf-volkey; echo 3 > $T/keyrc
r=$(ns ". $T/rk.sh; echo \"map=[\$CRYPT_MAP]\"")
ok "20. ...a key that does not open it: nothing mapped, no prompt (never rudolf-unlock open), no second volume tried" "$([ "$r" = "map=[]" ] && ! grep -q '^open' $T/calls && [ "$(grep -c '^key' $T/calls)" = 1 ] && echo 1)" "$r / $(cat $T/calls)"
: > $T/calls; printf 'sda\nsdb\n' > $T/usb; echo k > $T/etc/rudolf-volkey; echo 0 > $T/keyrc
r1=$(ns ". $T/rk.sh; echo \"map=[\$CRYPT_MAP]\""); c1=$(grep -c '^key' $T/calls); rm -f $T/etc/rudolf-volkey; : > $T/usb
r2=$(ns ". $T/rk.sh; echo \"map=[\$CRYPT_MAP]\""); c2=$(grep -c '^key' $T/calls)
r3=$(ns "echo k > $T/etc/rudolf-volkey; mkdir -p /dev/mapper; : > /dev/mapper/rudolfdata; . $T/rk.sh; echo \"map=[\$CRYPT_MAP]\""); c3=$(grep -c '^key' $T/calls)
ok "21. ...never a USB drive's (only USB drives: none tried), nothing without a key handed over, nothing once a volume is open" "$([ "$r1$r2$r3" = "map=[]map=[]map=[]" ] && [ "$c1$c2$c3" = 000 ] && echo 1)" "$r1 $r2 $r3 $c1 $c2 $c3"
rm -f $T/etc/rudolf-volkey $T/usb; printf '/dev/sda3\n/dev/nvme0n1p5\n/dev/sdb1\n' > $T/luks
nm=$(grep -c 'NC="$NC$(med_nc)"' $IN); sb=$(awk '/^if \[ -n "\$REC" \] && \[ -z "\$SLOT" \] && \[ -n "\$MEDIA" \] && is_usb/{f=1} f{print} f&&/^fi$/{exit}' $IN)
ok "22. the start-up's three handovers name their media with med_nc; Recovery mode from a stick sets RMED only once the computer's drive opened" "$([ "$nm" = 3 ] && ! grep -q 'NC="$NC rudolf.media' $IN && echo "$sb" | grep -q '\[ -n "$LQ" \] && RMED=$(own_media "$(disk_of "$LQ")")' && [ "$(echo "$sb" | grep -n 'open_data "$LQ" ||' | cut -d: -f1)" -lt "$(echo "$sb" | grep -n 'RMED=' | cut -d: -f1)" ] && echo 1)" "$nm"
# ---- where the steps are in the start-up
k=$(grep -c 'rudolf-kexec /tmp/vmlinuz' $IN); kh=$(grep -c 'rudolf-kexec /tmp/vmlinuz "$NC" $(ho_initrd)' $IN)
ok "10. each of the start-up's handovers (an update's, Recovery mode's, the official recovery system's) passes the key's initramfs" "$([ "$k" = 3 ] && [ "$kh" = 3 ] && echo 1)" "$k $kh"
lf=$(grep -n '^ho_forget   #' $IN | cut -d: -f1); ld=$(grep -n '^mount --move /dev /newroot/dev' $IN | cut -d: -f1); lu=$(grep -n 'open_data "$_q" ||' $IN | head -1 | cut -d: -f1); lc=$(grep -n '^	P=$(choose_persist)' $IN | head -1 | cut -d: -f1)
ok "11. nothing of the key is left for the system (ho_forget before the system's /dev is moved, and when a start stops); the volume is opened before the saved data is chosen; its partition is told to the system" "$([ -n "$lf" ] && [ "$lf" -lt "$ld" ] && grep -q '^fail() { keeplog "stopped"; ho_forget;' $IN && [ "$lu" -lt "$lc" ] && grep -q 'echo "$CRYPT_RAW" > /newroot/etc/rudolf/persist-raw' $IN && echo 1)" "$lf $ld $lu $lc"
sh -n $IN; ok "12. the start-up's script is valid sh" "$([ $? = 0 ] && echo 1)" ""
echo "$((N-F))/$N passed"; [ $F = 0 ]
