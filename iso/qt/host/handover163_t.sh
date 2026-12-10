#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 13, item 6; the owner, 2026-11-30: a Dell Latitude 5400 that stopped at the logo at every
# start after an update, in Recovery mode, and after a fresh install given a stick's updates). The start-up's handover
# (kexec) to an installed system, as it is in iso/initramfs/init, run with made-up drives (its paths moved into a folder,
# the kernel's build string, kexec and the mounts stood in for):
#  - a slot whose kernel is the very one running starts here, with no handover; another kernel is handed over to, with a mark;
#  - a mark whose system never wrote its start is counted, and after 2 the computer starts without handovers: an update of
#    another kernel waits (not tried, not counted), the system that starts is one of this kernel's, else the drive's own;
#  - Recovery mode and the official recovery start-up file the same way;
# and Install here gives the new drive the start-up files of the system it copied (oscopy.sh os_bootfor), Settings puts
# back those of the update waiting, and System health says so.   sh handover163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); IN=$HERE/../../initramfs/init; LIB=$HERE/../../sys/root/usr/lib/rudolf; RD=$HERE/../../sys/rudolfd.c
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT
# the watchdog and the choice of system, from the start-up as it is; its drives in W
awk '/^# ---- 1.6.3 \(docs\/plan-1.6.3.md Part 13, item 6/{f=1} /^# ---- new boot files staged/{f=0} f' "$IN" > $W/wd.sh
awk '/^# ---- which system to start/{f=1} /^# the media check/{f=0} f' "$IN" > $W/ch.sh
# (1.6.4 Part 4, step 1: the choice of system calls the start-up's praw and ho_initrd, the encrypted data partition's raw device and the
#  handover's extra initramfs: taken from the start-up as they are)
{ grep -E '^(praw|med_nc)\(\) \{' "$IN"; awk '/^ho_initrd\(\) \{/{f=1} f{print} f&&/; }$/{exit}' "$IN"; } > $W/cr.sh
ok "1. the watchdog and the choice of system are the start-up's" "$(grep -q '^own_build() {' $W/wd.sh && grep -q '^start_here() {' $W/wd.sh && grep -q 'rudolf-kexec' $W/ch.sh && echo 1)"
mkdir -p $W/bin
printf '#!/bin/sh\ncase "$1" in -v) echo "#1 SMP PREEMPT_DYNAMIC Sun Nov 30 02:20:18 UTC 2026";; -r) echo "6.18.9-rudolf";; esac\n' > $W/bin/uname; chmod +x $W/bin/uname
OWN="6.18.9-rudolf (runner@host) #1 SMP PREEMPT_DYNAMIC Sun Nov 30 02:20:18 UTC 2026"
OTHER="6.18.9-rudolf (runner@host) #1 SMP PREEMPT_DYNAMIC Fri Nov 27 11:02:41 UTC 2026"
cat > $W/stub.sh <<'EOS'
has() { case " $CMD " in *" $1 "*) return 0;; esac; return 1; }
say() { echo "SAY $*" >> $W/out; }; note() { echo "NOTE $*" >> $W/out; }
keeplog() { mkdir -p $W/p/var/log; echo "== $1" >> $W/p/var/log/boot-decisions.log; echo "LOG $1" >> $W/out; }
fail() { echo "FAIL" >> $W/out; exit 1; }; reboot() { exit 0; }; sync() { :; }; sleep() { :; }
mount() { :; }; umount() { :; }; mount_media() { :; }; umount_media() { :; }; whole() { return 1; }; is_usb() { return 1; }
blkid() { echo "$1: UUID=\"u-1\" TYPE=\"ext4\""; }; disk_of() { echo "${1%[0-9]}"; }
rudolf_kexec() { echo "KEXEC $*" >> $W/out; echo "SLOT=$SLOT"; exit 0; }
EOS
# a drive: KIND own|other per slot, MEDIA kernel and whether it has boot files only
slot() { mkdir -p $W/p/os/system/$1; echo "x $2 y" > $W/p/os/system/$1/vmlinuz; : > $W/p/os/system/$1/complete; echo "serial 1" > $W/p/os/system/$1/manifest.txt; }
fresh() { rm -rf $W/p $W/m $W/out; mkdir -p $W/p/os/system $W/p/var/log $W/m/rudolf $W/m/boot; echo "x $OTHER y" > $W/m/boot/vmlinuz; : > $W/out; }
state() { printf 'good=%s\nprev=%s\nnext=%s\ntries=%s\nfailed=\n' "$1" "$2" "$3" "$4" > $W/p/os/system/state; }
run() { # run SLOT REC OFFREC: the watchdog, then the choice; prints SLOT= CMD=
	sed "s#/mnt/persist#$W/p#g; s#/mnt/media#$W/m#g; s#/tmp/vmlinuz#$W/vmlinuz#g" $W/wd.sh > $W/wd2.sh
	sed "s#/mnt/persist#$W/p#g; s#/mnt/media#$W/m#g; s#/tmp/vmlinuz#$W/vmlinuz#g; s#^official_check() {#official_check_real() {#; s#rudolf-kexec /#rudolf_kexec /#" $W/ch.sh > $W/ch2.sh
	PATH=$W/bin:$PATH W=$W SLOT="$1" REC="$2" OFFREC="$3" sh -c ". $W/stub.sh; . $W/cr.sh; official_check() { RWHY=''; return 0; }
		CMD='quiet splash'; [ -n \"\$REC\" ] && CMD=\"\$CMD rudolf.recovery=1\"; PERSIST=/dev/sda3; MEDIA=/dev/sda1; SB=1; OKEY=$W/okey
		. $W/wd2.sh; . $W/ch2.sh; echo \"SLOT=\$SLOT\"; echo \"CMD=\$CMD\"" 2>>$W/err
}
st() { sed -n "s/^$1=//p" $W/p/os/system/state; }

# ---- the normal start
fresh; slot a "$OWN"; state a "" "" 0; o=$(run)
ok "2. the installed system's kernel is the one running: it starts here, with no handover (its options, no rudolf.t0)" "$(echo "$o" | grep -qx SLOT=a && echo "$o" | grep -q '^CMD=.*rudolf.slot=a' && ! echo "$o" | grep -q rudolf.t0 && ! grep -q KEXEC $W/out && grep -q 'starting slot a in this kernel' $W/out && echo 1)" "$o $(cat $W/out)"
fresh; slot a "$OTHER"; state a "" "" 0; o=$(run)
ok "3. another kernel: handed over to (kexec), and a mark left after the start-up's log line" "$(grep -q 'KEXEC .*rudolf.slot=a' $W/out && grep -qx slot=a $W/p/os/system/handover && [ $W/p/os/system/handover -nt $W/p/var/log/boot-decisions.log ] || [ ! $W/p/var/log/boot-decisions.log -nt $W/p/os/system/handover ] && echo 1)" "$(cat $W/out)"
# the handover never arrived: nothing written since the mark
touch -d '2026-11-30 10:00' $W/p/var/log/boot-decisions.log; touch -d '2026-11-30 10:01' $W/p/os/system/handover
o=$(run)
ok "4. the next start: the handover never reached its system -> counted (1), handed over again" "$([ "$(cat $W/p/os/system/handover-fails)" = 1 ] && grep -q 'never reached its system (1 in a row' $W/out && grep -q KEXEC $W/out && [ ! -e $W/p/os/system/no-handover ] && echo 1)" "$(cat $W/out)"
touch -d '2026-11-30 10:00' $W/p/var/log/boot-decisions.log; touch -d '2026-11-30 10:02' $W/p/os/system/handover
: > $W/out; o=$(run)
ok "5. twice in a row: this computer starts without handovers (no-handover kept); nothing else of this kernel here: handed over still, the last resort" "$([ "$(cat $W/p/os/system/handover-fails)" = 2 ] && [ -s $W/p/os/system/no-handover ] && grep -q 'handing over again' $W/out && grep -q KEXEC $W/out && echo 1)" "$(cat $W/out)"
# the drive's own image is this kernel's: it starts, no handover
touch -d '2026-11-30 10:00' $W/p/var/log/boot-decisions.log; touch -d '2026-11-30 10:03' $W/p/os/system/handover
echo "x $OWN y" > $W/m/boot/vmlinuz; : > $W/out; o=$(run)
ok "6. no handovers, the drive's own image is this kernel's: it starts (the system on this drive), no kexec" "$(echo "$o" | grep -qx SLOT= && ! grep -q KEXEC $W/out && grep -q 'starting the system on this drive' $W/out && echo 1)" "$o $(cat $W/out)"
: > $W/m/rudolf/bootonly; : > $W/out; o=$(run)
ok "7. ... but with boot files only (no system of its own): the handover still, the last resort" "$(grep -q KEXEC $W/out && echo 1)" "$(cat $W/out)"
rm -f $W/m/rudolf/bootonly
# an update waiting, of another kernel, on a computer without handovers: it waits, not tried, not counted
fresh; slot a "$OWN"; slot b "$OTHER"; state a "" b 2; echo 2 > $W/p/os/system/handover-fails; : > $W/out; o=$(run)
ok "8. no handovers, an update of another kernel waiting: the installed one (this kernel's) starts here; the update keeps its 2 tries" "$(echo "$o" | grep -qx SLOT=a && ! grep -q KEXEC $W/out && [ "$(st next)" = b ] && [ "$(st tries)" = 2 ] && grep -q 'update in slot b waiting' $W/out && echo 1)" "$o $(cat $W/out; cat $W/p/os/system/state)"
# once the start-up files are the update's: tried here
fresh; slot a "$OTHER"; slot b "$OWN"; state a "" b 2; echo 2 > $W/p/os/system/handover-fails; : > $W/out; o=$(run)
ok "9. the start-up files now the update's: it is tried here (rudolf.trying=1, a try counted), no handover" "$(echo "$o" | grep -qx SLOT=b && echo "$o" | grep -q 'rudolf.trying=1' && [ "$(st tries)" = 1 ] && ! grep -q KEXEC $W/out && echo 1)" "$o $(cat $W/out)"
# without the no-handover mark, an update of another kernel is handed over to as before (its try counted)
fresh; slot a "$OWN"; slot b "$OTHER"; state a "" b 2; o=$(run)
ok "10. a computer whose handovers arrive: an update of another kernel is handed over to, as before (tries 2 -> 1)" "$(grep -q 'KEXEC .*rudolf.slot=b.*rudolf.trying=1' $W/out && [ "$(st tries)" = 1 ] && echo 1)" "$(cat $W/out)"
# the handover arrived (its system wrote its start after the mark): the count is cleared
fresh; slot a "$OTHER"; state a "" "" 0; echo 1 > $W/p/os/system/handover-fails; echo x > $W/p/os/system/no-handover; echo slot=a > $W/p/os/system/handover
touch -d '2026-11-30 10:00' $W/p/os/system/handover; echo "start" > $W/p/var/log/shutdown.log; touch -d '2026-11-30 10:01' $W/p/var/log/shutdown.log
: > $W/out; o=$(run)
ok "11. the handover arrived (rudolf-init wrote its start after the mark, older slots too): the count and no-handover cleared" "$([ "$(cat $W/p/os/system/handover-fails)" = 0 ] && [ ! -e $W/p/os/system/no-handover ] && echo 1)" "$(cat $W/out)"
fresh; echo slot=a > $W/p/os/system/handover; echo 1 > $W/p/os/system/handover-fails; o=$(run a)
ok "12. a slot's own kernel (this version's start-up) clears the mark and the count as it arrives" "$([ ! -e $W/p/os/system/handover ] && [ "$(cat $W/p/os/system/handover-fails)" = 0 ] && echo 1)"
# ---- Recovery mode
fresh; slot a "$OTHER"; slot r "$OWN"; : > $W/p/os/system/r/official; state a "" "" 0; o=$(run "" 1)
ok "13. Recovery mode: the official recovery system r, this kernel's: here, no handover" "$(echo "$o" | grep -qx SLOT=r && ! grep -q KEXEC $W/out && echo 1)" "$o $(cat $W/out)"
fresh; slot a "$OTHER"; slot r "$OTHER"; : > $W/p/os/system/r/official; state a "" "" 0; o=$(run "" 1)
ok "14. Recovery mode, another kernel: handed over, with the mark" "$(grep -q 'KEXEC .*rudolf.slot=r' $W/out && grep -qx slot=r $W/p/os/system/handover && echo 1)" "$(cat $W/out)"
fresh; slot a "$OWN"; slot r "$OTHER"; : > $W/p/os/system/r/official; state a "" "" 0; echo 2 > $W/p/os/system/handover-fails; o=$(run "" 1)
ok "15. Recovery mode with no handovers: the first of r, good, prev that is this kernel's (a), here" "$(echo "$o" | grep -qx SLOT=a && ! grep -q KEXEC $W/out && echo 1)" "$o $(cat $W/out)"
fresh; slot r "$OWN"; o=$(run "" 1 1)
ok "16. the official recovery start-up file, r this kernel's: here, rudolf.official=1 (its layers then checked with the official key)" "$(echo "$o" | grep -qx SLOT=r && echo "$o" | grep -q 'rudolf.official=1' && ! grep -q KEXEC $W/out && echo 1)" "$o $(cat $W/out)"
fresh; slot r "$OTHER"; o=$(run "" 1 1)
ok "17. the official recovery start-up file, r of another kernel: handed over, with the mark" "$(grep -q 'KEXEC .*rudolf.slot=r rudolf.official=1' $W/out && grep -qx slot=r $W/p/os/system/handover && echo 1)" "$(cat $W/out)"
ok "18. the start-up ran without errors" "$([ ! -s $W/err ] && echo 1)" "$(head -3 $W/err)"

# ---- Install here: the new drive gets the start-up files of the system it copied
mkdir -p $W/i/os/system/a $W/i/media/boot $W/i/media/rudolf $W/i/bi; echo "good=a" > $W/i/os/system/a/../state; echo "K-NEW" > $W/i/os/system/a/vmlinuz
printf 'L\tvmlinuz\t1\tx\thttps://github.com/merciless146/RudolfOS/releases/download/r2026113008/vmlinuz\n' > $W/i/os/system/a/manifest.txt
echo "serial 2026113008" > $W/i/os/system/a/RELEASE; echo "rudolf-1.1" > $W/i/media/rudolf/id; echo "K-OLD" > $W/i/media/boot/vmlinuz
# the "download": a boot image (a folder: RUDOLF_ISODIR) with the system's kernel
printf '#!/bin/sh\nmkdir -p "$2/rudolf" "$2/boot"; : > "$2/rudolf/bootonly"; echo rudolf-1.1 > "$2/rudolf/id"; echo recovery-installed > "$2/rudolf/features"; cp %s "$2/boot/vmlinuz"\n' "$W/i/os/system/a/vmlinuz" > $W/i/fetch; chmod +x $W/i/fetch
printf '#!/bin/sh\necho "$*" > %s/bf.args; echo done\n' "$W/i" > $W/i/bf; chmod +x $W/i/bf
bf() { rm -f $W/i/bf.args; RUDOLF_MEDIA=$W/i/media RUDOLF_BOOTIMG=$W/i/bi RUDOLF_FETCH=$1 RUDOLF_ISODIR=1 RUDOLF_BOOTFILES=$W/i/bf sh -c "set -e; . $LIB/oscopy.sh; os_bootfor /dev/sdz $W/i && echo rc=0 || echo rc=\$?"; }
o=$(bf $W/i/fetch)
ok "19. Install here: the image's kernel is not the copied system's: its boot image fetched, checked, its files put on the new drive" "$(grep -q "boot-2026113008.iso /dev/sdz" $W/i/bf.args && echo "$o" | grep -q "the system's own" && echo "$o" | grep -q rc=0 && echo 1)" "$o"
rm -rf $W/i/bi/*; o=$(bf /bin/false)
ok "20. offline: said, never fatal (set -e), nothing written; 3 for Install here to warn plainly (1.6.3)" "$([ ! -e $W/i/bf.args ] && echo "$o" | grep -q 'could not be had' && echo "$o" | grep -q rc=3 && echo 1)" "$o"
cp $W/i/os/system/a/vmlinuz $W/i/media/boot/vmlinuz; o=$(bf $W/i/fetch)
ok "21. the image's kernel is already the system's: nothing fetched or written" "$([ ! -e $W/i/bf.args ] && [ -z "$(echo "$o" | grep -v rc=0)" ] && echo 1)" "$o"
ok "22. Install here calls it after copying (not for Make a stick or another image), and bootfiles.sh takes its image" "$(grep -q 'os_bootfor "\$DEV" /mnt/newdata' $LIB/install.sh && grep -q '/persist/os/bootimg/boot-\[0-9\]\*.iso) ;;' $LIB/bootfiles.sh && echo 1)"
# ---- Settings and System health
ok "23. Put back the official start-up files: with no handovers, the update waiting's (else the installed one's), from any system" "$(grep -q 'os/system/no-handover", F_OK)' $RD && grep -q 'nx\[8\]' $RD && grep -q 'if \[ ! -e /persist/os/system/no-handover \]; then' $LIB/bootfiles.sh && echo 1)"
ok "24. System health says it at each start, with what to do" "$(grep -q 'handovers to the installed system never arrived' $RD && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
