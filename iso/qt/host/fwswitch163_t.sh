#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 13, item 8; the owner, 2026-11-30: "Go ahead and write the fix"). No handover where the drive can
# do without one: the start-up (iso/initramfs/init, fw_switch) puts the chosen system's own start-up file in the drive's EFI
# system partition and restarts through the firmware, rather than handing over (kexec); slotefi keeps each system's file.
# Run with made-up drives (the start-up's paths moved into a folder, the kernels' build strings, mount, kexec and the
# restart stood in for):
#   the installed system, an update being tried (not counted until its own kernel starts it), the drive's own system after
#   an update failed; its arrival (the mark and the old file removed, the try counted then); a switch that did not take;
#   never with a damaged or wrong file, another menu entry, Recovery mode, no room, another drive, or a third in a row.
# And slotefi: the file kept from the release's boot image only when signed by Rudolf OS and carrying the system's kernel;
# from the drive's own image when that is the system's; the drive's own system's; nothing written to the partition.
#   sh fwswitch163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); IN=$HERE/../../initramfs/init; LIB=$HERE/../../sys/root/usr/lib/rudolf
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT
awk '/^med_blk\(\) \{/{f=1} f{print} /^med_data\(\) \{/{exit}' "$IN" | grep '^med_disk()' > $W/md.sh
# (1.6.4 Part 4, step 1: the choice of system calls the start-up's praw and ho_initrd, the encrypted data partition's raw device and the
#  handover's extra initramfs: taken from the start-up as they are)
{ grep -E '^(praw|med_nc)\(\) \{' "$IN"; awk '/^ho_initrd\(\) \{/{f=1} f{print} f&&/; }$/{exit}' "$IN"; } > $W/cr.sh
awk '/^# ---- 1.6.3 \(docs\/plan-1.6.3.md Part 13, item 6/{f=1} /^# ---- new boot files staged/{f=0} f' "$IN" > $W/wd.sh
awk '/^# ---- which system to start/{f=1} /^# the media check/{f=0} f' "$IN" > $W/ch.sh
ok "1. the switch and the choice of system are the start-up's" "$(grep -q '^fw_switch() {' $W/wd.sh && grep -q 'fw_switch "\$FWT"' $W/ch.sh && grep -q '^med_disk()' $W/md.sh && echo 1)"
mkdir -p $W/bin
printf '#!/bin/sh\ncase "$1" in -v) echo "#1 SMP PREEMPT_DYNAMIC Sun Nov 30 02:20:18 UTC 2026";; -r) echo "6.18.65-rudolf";; esac\n' > $W/bin/uname; chmod +x $W/bin/uname
OWN="6.18.65-rudolf (runner@host) #1 SMP PREEMPT_DYNAMIC Sun Nov 30 02:20:18 UTC 2026"
OTHER="6.18.65-rudolf (runner@host) #1 SMP PREEMPT_DYNAMIC Fri Nov 27 11:02:41 UTC 2026"
THIRD="6.18.65-rudolf (runner@host) #1 SMP PREEMPT_DYNAMIC Mon Nov 23 09:00:00 UTC 2026"
# a kernel file as the bzImage header has it: its build string at 0x200 + the 16-bit field at 0x20E
kern() { python3 -c "
import struct,sys; b=bytearray(4096); s=sys.argv[2].encode(); b[0x20E:0x210]=struct.pack('<H',0x400); b[0x600:0x600+len(s)]=s; open(sys.argv[1],'wb').write(bytes(b))" "$1" "$2"; }
uki() { printf 'MZ uki of %s ... %s ...' "$2" "$2" > "$1"; }
cat > $W/stub.sh <<'EOS'
has() { case " $CMD " in *" $1 "*) return 0;; esac; return 1; }
say() { echo "SAY $*" >> $W/out; }; note() { echo "NOTE $*" >> $W/out; }
keeplog() { mkdir -p $W/p/var/log; echo "== $1" >> $W/p/var/log/boot-decisions.log; echo "LOG $1" >> $W/out; }
fail() { echo "FAIL" >> $W/out; exit 1; }; reboot() { echo "REBOOT" >> $W/out; echo "SLOT=$SLOT"; exit 0; }; sync() { :; }; sleep() { :; }
mount() { :; }; umount() { :; }; mount_media() { :; }; umount_media() { :; }; whole() { return 1; }; is_usb() { return 1; }
blkid() { echo "$1: UUID=\"u-1\" TYPE=\"ext4\""; }; disk_of() { echo "${1%[0-9]}"; }
part_lbl() { return 1; }   # (1.6.3 Part 12: no RUDOLFBOOT on these drives, Install here's layout; besidelayout163_t.sh has the other)
df() { echo "Filesystem 1K-blocks Used Available"; echo "esp 60000 1 ${FREEK:-40000}"; }
rudolf_kexec() { echo "KEXEC $*" >> $W/out; echo "SLOT=$SLOT"; exit 0; }
EOS
slot() { mkdir -p $W/p/os/system/$1; kern $W/p/os/system/$1/vmlinuz "$2"; : > $W/p/os/system/$1/complete; echo "serial 1" > $W/p/os/system/$1/manifest.txt; }
efi() { uki $W/p/os/system/$1/rudolf.efi "$2"; sha256sum $W/p/os/system/$1/rudolf.efi | cut -c1-64 > $W/p/os/system/$1/rudolf.efi.sha256; }
fresh() { rm -rf $W/p $W/m $W/out $W/esp; mkdir -p $W/p/os/system $W/p/var/log $W/m/rudolf $W/m/boot $W/esp/EFI/rudolf $W/esp/loader/entries
	kern $W/m/boot/vmlinuz "$OWN"; uki $W/esp/EFI/rudolf/rudolf.efi "$OWN"; printf 'title Start Rudolf OS\nsort-key a\nefi /EFI/rudolf/rudolf.efi\n' > $W/esp/loader/entries/rudolf-start.conf; : > $W/out; }
state() { printf 'good=%s\nprev=%s\nnext=%s\ntries=%s\nfailed=\n' "$1" "$2" "$3" "$4" > $W/p/os/system/state; }
run() { # run [ENTRY] [REC]: the start-up's sections; prints SLOT= CMD=
	E=${1-rudolf-start.conf}
	for f in wd ch; do sed "s#/mnt/persist#$W/p#g; s#/mnt/media#$W/m#g; s#/tmp/vmlinuz#$W/vmlinuz#g; s#/tmp/fwe#$W/esp#g; s#rudolf-kexec /#rudolf_kexec /#; s#echo 3 > /proc/sys/vm/drop_caches#true#; s#\[ -b \"\$_bp\" \]#[ -n \"\$_bp\" ]#g; s#\[ -d /sys/firmware/efi \]#true#; s#^official_check() {#official_check_real() {#" $W/$f.sh > $W/${f}2.sh; done
	PATH=$W/bin:$PATH W=$W ENTRY="$E" REC="$2" FREEK=$FREEK sh -c ". $W/stub.sh; . $W/md.sh; . $W/cr.sh; official_check() { RWHY=''; return 0; }
		CMD='quiet splash'; [ -n \"\$REC\" ] && CMD=\"\$CMD rudolf.recovery=1\"; PERSIST=/dev/sda3; MEDIA=\${MEDIAD:-/dev/sda}; SB=1; SLOT=''
		. $W/wd2.sh; . $W/ch2.sh; echo \"SLOT=\$SLOT\"; echo \"CMD=\$CMD\"" 2>>$W/err
}
st() { sed -n "s/^$1=//p" $W/p/os/system/state; }
esp_is() { cmp -s $W/esp/EFI/rudolf/rudolf.efi "$1"; }

# ---- the installed system, of another kernel, with its own file
fresh; slot a "$OTHER"; efi a "$OTHER"; state a "" "" 0; cp $W/esp/EFI/rudolf/rudolf.efi $W/was.efi; o=$(run)
ok "2. the installed system's kernel is not this one: its own start-up file put in, the old one kept on RUDOLFDATA first, a restart through the firmware, no handover" "$(esp_is $W/p/os/system/a/rudolf.efi && cmp -s $W/p/os/system/esp-was.efi $W/was.efi && grep -q REBOOT $W/out && ! grep -q KEXEC $W/out && [ "$(sed -n 's/^slot=//p' $W/p/os/system/fw-switch)" = a ] && [ "$(cat $W/p/os/system/fw-count)" = 1 ] && [ ! -e $W/esp/EFI/rudolf/rudolf.efi.new ] && echo 1)" "$(cat $W/out)"
# its arrival: now the kernel running is a's (the bundle's), simulated by swapping the build strings
cat > $W/bin/uname <<'EOF2'
#!/bin/sh
case "$1" in -v) echo "#1 SMP PREEMPT_DYNAMIC Fri Nov 27 11:02:41 UTC 2026";; -r) echo "6.18.65-rudolf";; esac
EOF2
: > $W/out; o=$(run)
ok "3. the next start, a's own kernel: the mark and the kept old file gone, slot a started here (no handover, no switch)" "$(echo "$o" | grep -qx SLOT=a && [ ! -e $W/p/os/system/fw-switch ] && [ ! -e $W/p/os/system/esp-was.efi ] && [ ! -e $W/p/os/system/fw-count ] && ! grep -q 'KEXEC\|REBOOT' $W/out && echo 1)" "$o $(cat $W/out)"
own() { printf '#!/bin/sh\ncase "$1" in -v) echo "%s";; -r) echo "6.18.65-rudolf";; esac\n' "#1 SMP PREEMPT_DYNAMIC $1" > $W/bin/uname; }
own "Sun Nov 30 02:20:18 UTC 2026"
# ---- an update being tried
fresh; slot a "$OWN"; slot b "$OTHER"; efi b "$OTHER"; state a "" b 2; o=$(run)
ok "4. an update of another kernel: its start-up file put in and a restart; its try not counted yet (2)" "$(esp_is $W/p/os/system/b/rudolf.efi && grep -q REBOOT $W/out && [ "$(st tries)" = 2 ] && [ "$(st next)" = b ] && ! grep -q KEXEC $W/out && echo 1)" "$(cat $W/out; cat $W/p/os/system/state)"
own "Fri Nov 27 11:02:41 UTC 2026"; : > $W/out; o=$(run)
ok "5. ...its own kernel starts it: tried here (rudolf.trying=1), the try counted now (1)" "$(echo "$o" | grep -qx SLOT=b && echo "$o" | grep -q rudolf.trying=1 && [ "$(st tries)" = 1 ] && ! grep -q 'KEXEC\|REBOOT' $W/out && echo 1)" "$o $(cat $W/out)"
# the update failed (no tries left): back to the installed system, through its own file
state a "" b 0; efi a "$OWN"; : > $W/out; o=$(run)
ok "6. the update given up: the installed system's own file put back, a restart, no handover" "$(esp_is $W/p/os/system/a/rudolf.efi && grep -q REBOOT $W/out && [ "$(st failed)" = "" ] && [ "$(st next)" = b ] && ! grep -q KEXEC $W/out && echo 1)" "$(cat $W/out; cat $W/p/os/system/state)"
# ---- the drive's own system (no installed system kept), after an update's file was put in
own "Fri Nov 27 11:02:41 UTC 2026"
fresh; slot b "$OTHER"; state "" "" "" 0; uki $W/p/os/system/disc.efi "$OWN"; sha256sum $W/p/os/system/disc.efi | cut -c1-64 > $W/p/os/system/disc.efi.sha256; o=$(run)
ok "7. nothing installed to start, the partition holding an update's file: the drive's own system's file put back, a restart" "$(esp_is $W/p/os/system/disc.efi && grep -q REBOOT $W/out && [ "$(sed -n 's/^slot=//p' $W/p/os/system/fw-switch)" = disc ] && echo 1)" "$(cat $W/out)"
# ---- a switch that did not take (the firmware started something else)
own "Sun Nov 30 02:20:18 UTC 2026"
fresh; slot a "$OTHER"; efi a "$OTHER"; state a "" "" 0; printf 'slot=a\nfrom=x\n' > $W/p/os/system/fw-switch; echo 1 > $W/p/os/system/fw-count; o=$(run)
ok "8. the file put in did not start (this kernel is not a's): no switch this start, the handover instead (as before), said" "$(grep -q KEXEC $W/out && ! grep -q REBOOT $W/out && [ ! -e $W/p/os/system/fw-switch ] && grep -q 'did not start' $W/out && echo 1)" "$(cat $W/out)"
# ---- never
never() { # LABEL setup...: no switch, the handover instead
	o=$(run "$ENT" "$RECV"); ok "$1" "$(! grep -q REBOOT $W/out && esp_is $W/was.efi && echo 1)" "$(cat $W/out)"; }
prep() { fresh; slot a "$OTHER"; efi a "$OTHER"; state a "" "" 0; cp $W/esp/EFI/rudolf/rudolf.efi $W/was.efi; ENT=rudolf-start.conf; RECV=""; FREEK=40000; MEDIAD=; }
prep; echo damaged >> $W/p/os/system/a/rudolf.efi; never "9. never with a damaged file (its sha256)"
prep; uki $W/p/os/system/a/rudolf.efi "$THIRD"; sha256sum $W/p/os/system/a/rudolf.efi | cut -c1-64 > $W/p/os/system/a/rudolf.efi.sha256; never "10. never with a file that does not carry the system's kernel"
prep; ENT=rudolf-debug.conf; never "11. never from another menu entry (Debug start)"
# a write that does not read back: the old file put back, the handover instead
prep; printf '#!/bin/sh\ncase "$*" in *rudolf.efi.new*) exit 1;; esac; exec /usr/bin/cmp "$@"\n' > $W/bin/cmp; chmod +x $W/bin/cmp; never "11b. a new file that does not read back: the old one put back, nothing else changed"; rm -f $W/bin/cmp
prep; FREEK=0; dd if=/dev/zero bs=1024 count=80 2>/dev/null >> $W/p/os/system/a/rudolf.efi; sha256sum $W/p/os/system/a/rudolf.efi | cut -c1-64 > $W/p/os/system/a/rudolf.efi.sha256; never "12. never without room for it in place of the old one (said)"; grep -q 'no room' $W/out || ok "12b. ...said" 0
prep; echo 2 > $W/p/os/system/fw-count; never "13. never a third switch in a row"
prep; export MEDIAD=/dev/sdb; never "14. never when the image was found on another drive than the data's"; unset MEDIAD
prep; RECV=1; o=$(run "$ENT" 1); ok "15. never in Recovery mode" "$(! grep -q REBOOT $W/out && echo 1)" "$(cat $W/out)"
prep; printf 'title x\nefi /EFI/rudolf/other.efi\n' > $W/esp/loader/entries/rudolf-start.conf; never "16. never when the menu's first entry does not start rudolf.efi"
ok "17. the start-up ran without errors" "$([ ! -s $W/err ] && echo 1)" "$(head -3 $W/err)"

# ---- slotefi
S=$W/s; mkdir -p $S/os/system/a $S/med/rudolf $S/med/boot $S/bi $S/bin
kern $S/os/system/a/vmlinuz "$OTHER"; : > $S/os/system/a/complete; echo "serial 2026113008" > $S/os/system/a/RELEASE
printf 'L\tvmlinuz\t1\tx\thttps://github.com/merciless146/RudolfOS/releases/download/r2026113008/vmlinuz\n' > $S/os/system/a/manifest.txt
printf 'good=a\nprev=\nnext=\ntries=0\nfailed=\n' > $S/os/system/state
kern $S/med/boot/vmlinuz "$OWN"; echo rudolf-1.1 > $S/med/rudolf/id; mkdir -p $S/med/esp/EFI/rudolf; uki $S/med/esp/EFI/rudolf/rudolf.efi "$OWN"
# the release's boot image (a folder): bootonly, the same id, the slot's kernel, its ESP with a bundle carrying it
mkimg() { rm -rf $S/img; mkdir -p $S/img/rudolf $S/img/boot $S/img/esp/EFI/rudolf; : > $S/img/rudolf/bootonly; echo rudolf-1.1 > $S/img/rudolf/id; echo recovery-installed > $S/img/rudolf/features; cp $S/os/system/a/vmlinuz $S/img/boot/vmlinuz; uki $S/img/esp/EFI/rudolf/rudolf.efi "$1"; }
printf '#!/bin/sh\nrm -rf "$2"; cp -r %s "$2"\n' "$S/img" > $S/bin/fetch; chmod +x $S/bin/fetch
printf '#!/bin/sh\n# open: TREE OUT -> TREE/esp copied to OUT\ncp -r "$1/esp/." "$2/"\n' > $S/bin/open; chmod +x $S/bin/open
printf '#!/bin/sh\n[ -z "$SIGBAD" ]\n' > $S/bin/sbv; chmod +x $S/bin/sbv
se() { rm -rf $S/bi/*; RUDOLF_SYSD=$S/os/system RUDOLF_MEDIA=$S/med RUDOLF_BOOTIMG=$S/bi RUDOLF_LIB=$LIB RUDOLF_FETCH=$S/bin/fetch RUDOLF_ISODIR=1 RUDOLF_TEST_OPENISO=$S/bin/open SBVERIFY=$S/bin/sbv sh $LIB/slotefi "$@"; }
mkimg "$OTHER"; o=$(se a 2>&1); r=$?
ok "18. slotefi a: its release's boot image fetched and checked, its bundle (signed, carrying the slot's kernel) kept with its sha256" "$([ $r = 0 ] && cmp -s $S/img/esp/EFI/rudolf/rudolf.efi $S/os/system/a/rudolf.efi && [ "$(cat $S/os/system/a/rudolf.efi.sha256)" = "$(sha256sum $S/os/system/a/rudolf.efi | cut -c1-64)" ] && echo 1)" "$r $o"
o=$(se a 2>&1); r=$?; ok "19. ...again: already there and right, nothing fetched" "$([ $r = 0 ] && [ -z "$(ls $S/bi)" ] && echo 1)" "$r $o"
rm -f $S/os/system/a/rudolf.efi*; o=$(SIGBAD=1 se a 2>&1); r=$?
ok "20. a bundle not signed by Rudolf OS: refused, nothing kept (2)" "$([ $r = 2 ] && [ ! -e $S/os/system/a/rudolf.efi ] && echo "$o" | grep -q 'not signed by Rudolf OS' && echo 1)" "$r $o"
mkimg "$THIRD"; o=$(se a 2>&1); r=$?
ok "21. a bundle carrying another kernel: refused, nothing kept" "$([ $r = 2 ] && [ ! -e $S/os/system/a/rudolf.efi ] && echo "$o" | grep -q 'does not carry' && echo 1)" "$r $o"
printf '#!/bin/sh\nexit 1\n' > $S/bin/fetch; o=$(se a 2>&1); r=$?
ok "22. offline: 2, nothing kept (the start-up hands over, as before)" "$([ $r = 2 ] && [ ! -e $S/os/system/a/rudolf.efi ] && echo 1)" "$r $o"
cp $S/os/system/a/vmlinuz $S/med/boot/vmlinuz; uki $S/med/esp/EFI/rudolf/rudolf.efi "$OTHER"; o=$(se a 2>&1); r=$?
ok "23. the drive's own image carries the slot's kernel: its own bundle kept, nothing fetched" "$([ $r = 0 ] && cmp -s $S/med/esp/EFI/rudolf/rudolf.efi $S/os/system/a/rudolf.efi && echo 1)" "$r $o"
kern $S/med/boot/vmlinuz "$OWN"; uki $S/med/esp/EFI/rudolf/rudolf.efi "$OWN"; o=$(se disc 2>&1); r=$?
ok "24. slotefi disc: the drive's own system's bundle kept (os/system/disc.efi); none for an image with boot files only" "$([ $r = 0 ] && cmp -s $S/med/esp/EFI/rudolf/rudolf.efi $S/os/system/disc.efi && : > $S/med/rudolf/bootonly && se disc >/dev/null 2>&1; [ $? = 1 ] && echo 1)" "$r $o"
ok "25. slotefi never writes to the EFI system partition; rudolf-update keeps an update's file before Ready; the session keeps them in the background" "$(! grep -q 'mount -t vfat -o rw' $LIB/slotefi && grep -q '"/usr/lib/rudolf/slotefi", (char \*)T' $HERE/../../sys/rudolf-update.c && grep -q '^slotefi_bg$' $LIB/session && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
