#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 13; the owner, 2026-11-29: a Dell installed from a stick made by Make a USB stick). Two drives
# with the same Rudolf OS image: the start-up's find_media (iso/initramfs/init), run with made-up drives in place of the real
# ones (mount_media, the image's id, RUDOLFDATA and the firmware's kind of drive stood in for), takes the one whose drive has its
# own RUDOLFDATA; with none that has, it gives a stick a few seconds and then takes the first, as before. And the session says
# in System health when the image and the files are on two drives (persist_where).   sh samedrive163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); IN=$HERE/../../initramfs/init; SE=$HERE/../../sys/root/usr/lib/rudolf/session
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT
# find_media and its helpers, from the start-up as it is
awk '/^med_blk\(\) \{/{f=1} f{print} f&&/^find_media\(\) \{/{g=1} g&&/^}/{exit}' "$IN" > $W/fm.sh
ok "1. find_media and its helpers are the start-up's" "$(grep -q '^med_data() {' $W/fm.sh && grep -q '^find_media() {' $W/fm.sh && grep -q 'MEDIA_DEVS' $W/fm.sh && echo 1)"
# stand-ins: DEVS "dev:id:data", a device is a block device when listed; its image id; partition 3 RUDOLFDATA when data=1
cat > $W/stub.sh <<'EOS'
med_blk() { for x in $DEVS; do [ "${x%%:*}" = "$1" ] && return 0; done; return 1; }
mount_media() { for x in $DEVS; do [ "${x%%:*}" = "$1" ] && { r=${x#*:}; echo "${r%%:*}" > $WD/id; MNT=$1; return 0; }; done; return 1; }
umount_media() { MNT=""; }
wrong_kind() { case "$1" in $SKIP) return 0;; esac; return 1; }
cat() { if [ "$1" = /mnt/media/rudolf/id ]; then command cat $WD/id; else command cat "$@"; fi; }
blkid() { d=$1; for x in $DEVS; do dv=${x%%:*}; case "$dv" in *[0-9]) b=$(med_disk "$dv");; *) b=$dv;; esac; case "$b" in *[0-9]) p3=${b}p3;; *) p3=${b}3;; esac
	[ "$p3" = "$d" ] && [ "${x##*:}" = 1 ] && { echo "$d: LABEL=\"RUDOLFDATA\" TYPE=\"ext4\""; return 0; }; done; echo "$d: TYPE=\"ext4\""; }
EOS
# the real [ -b ] for partition 3 is stood in for too: med_data's [ -b "$P3" ] -> listed or the data flag
fm() { ID=x163 WD=$W DEVS="$1" MEDIA_DEVS="$2" SKIP="${4:-none}" i=${3:-0} sh -c ". $W/fm.sh; . $W/stub.sh; med_data() { case \"\$1\" in /dev/sr*) return 1;; esac; D=\$(med_disk \"\$1\"); for x in \$DEVS; do dv=\${x%%:*}; [ \"\$(med_disk \"\$dv\")\" = \"\$D\" ] && [ \"\${x##*:}\" = 1 ] && return 0; done; return 1; }; find_media && echo \"MEDIA=\$MEDIA\" || echo none"; }
# the stand-in med_data is checked against the real one's rule below (case 2); find_media's choice is what is tested
ok "2. the real med_data: partition 3 of the image's drive, labelled RUDOLFDATA (sda1 -> sda3, nvme0n1 -> nvme0n1p3)" "$(grep -q 'case "\$D" in \*\[0-9\]) P3=\${D}p3;; \*) P3=\${D}3;; esac' $W/fm.sh && grep -q 'LABEL=' $W/fm.sh && echo 1)"
# the Dell: the internal drive (sda) with the image and no RUDOLFDATA, the stick (sdb) with the same image and its own
o=$(fm "/dev/sda1:x163:0 /dev/sdb1:x163:1" "/dev/sda1 /dev/sdb1")
ok "3. the Dell: the internal drive without RUDOLFDATA, the stick with its own: the stick is taken" "$([ "$o" = MEDIA=/dev/sdb1 ] && echo 1)" "$o"
o=$(fm "/dev/sda1:x163:1 /dev/sdb1:x163:1" "/dev/sda1 /dev/sdb1")
ok "4. an installed computer and a stick made from it, both with their own RUDOLFDATA: the first found, as before" "$([ "$o" = MEDIA=/dev/sda1 ] && echo 1)" "$o"
o=$(fm "/dev/sda1:x163:1 /dev/sdb1:x163:0" "/dev/sda1 /dev/sdb1")
ok "5. an installed computer and a Rufus stick (no RUDOLFDATA): the installed drive" "$([ "$o" = MEDIA=/dev/sda1 ] && echo 1)" "$o"
o=$(fm "/dev/sda1:x163:0" "/dev/sda1" 0); o2=$(fm "/dev/sda1:x163:0" "/dev/sda1" 5)
ok "6. only drives without RUDOLFDATA (a Rufus stick alone): not taken in the first 2.5 s (a stick may still appear), taken after" "$([ "$o" = none ] && [ "$o2" = MEDIA=/dev/sda1 ] && echo 1)" "$o / $o2"
o=$(fm "/dev/sda1:old1:1 /dev/sdb1:x163:0" "/dev/sda1 /dev/sdb1" 5)
ok "7. another image on the internal drive (a different Rudolf OS): only this image's drive, as before" "$([ "$o" = MEDIA=/dev/sdb1 ] && echo 1)" "$o"
o=$(fm "/dev/sr0:x163:0 /dev/sda1:x163:1" "/dev/sr0 /dev/sda1")
ok "8. a disc with this image: taken at once" "$([ "$o" = MEDIA=/dev/sr0 ] && echo 1)" "$o"
o=$(fm "/dev/sda1:x163:1 /dev/sdb1:x163:1" "/dev/sda1 /dev/sdb1" 0 /dev/sda1)
ok "9. the firmware said USB (the internal drive passed over): the stick, as before" "$([ "$o" = MEDIA=/dev/sdb1 ] && echo 1)" "$o"
o=$(fm "/dev/nvme0n1:x163:0 /dev/sdb1:x163:1" "/dev/sdb1 /dev/nvme0n1")
ok "10. an installed NVMe drive's whole-disk image without RUDOLFDATA and a stick with its own: the stick" "$([ "$o" = MEDIA=/dev/sdb1 ] && echo 1)" "$o"

# ---- the session: image and files on two drives, said
awk '/^persist_where\(\) \{/{f=1} f{print} f&&/^}/{exit}' "$SE" > $W/pw.sh; mkdir -p $W/etc $W/bin
printf '#!/bin/sh\necho "$*" >> %s/health\n' "$W" > $W/bin/rudolfd; chmod +x $W/bin/rudolfd; echo "quiet" > $W/cmd
pw() { echo "$1" > $W/etc/media; echo "$2" > $W/etc/persist; rm -f $W/health; PATH=$W/bin:$PATH RW_ETC=$W/etc RCMD=${3:-$W/cmd} sh -c ". $W/pw.sh; persist_where" >/dev/null; }
pw /dev/sda /dev/sdb3
ok "11. the image on sda, the files on sdb: said in System health, with what to do" "$(grep -q 'started from the drive /dev/sda, but its files, settings and updates are on another drive (/dev/sdb)' $W/health && echo 1)" "$(cat $W/health 2>&1)"
pw /dev/sda1 /dev/sda3; a=$([ -e $W/health ] && echo said); pw /dev/nvme0n1 /dev/nvme0n1p3; b=$([ -e $W/health ] && echo said)
pw /dev/sr0 /dev/sda3; c=$([ -e $W/health ] && echo said); echo "rudolf.recovery=1" > $W/rc; pw /dev/sdb /dev/sda3 $W/rc; d=$([ -e $W/health ] && echo said)
ok "12. the same drive (partitions or whole disk), a disc, or Recovery mode from a stick: nothing said" "$([ -z "$a$b$c$d" ] && echo 1)" "$a$b$c$d"
ok "13. the session says it once at its start, after the hardware profile" "$(grep -A1 '^hw_profile$' "$SE" | grep -q '^# 1.6.3 (Part 13; the owner, 2026-11-29: a Dell that ran' && grep -q '^persist_where$' "$SE" && echo 1)"
# 1.6.5 (the owner's Asus, 2026-12-31): an encrypted RUDOLFDATA is /dev/mapper/rudolfdata: the partition under it counts
mkdir -p $W/sys/class/block/dm-7/slaves/nvme0n1p9; export RW_SYS=$W/sys; pw /dev/nvme0n1p8 /dev/dm-7; a=$([ -e $W/health ] && echo said); pw /dev/sda1 /dev/dm-7
ok "14. an encrypted drive's own files: nothing said; on another drive than the image: said, by the drive's name" "$([ -z "$a" ] && grep -q 'another drive (/dev/nvme0n1)' $W/health && echo 1)" "$a $(cat $W/health 2>&1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
