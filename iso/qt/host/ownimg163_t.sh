#!/bin/sh
# 1.6.3 (the owner, 2026-11-30, after the Dell: "implement the proper measures to prevent such a failure from ever happening
# again"). Install here gives the new drive the start-up files of the system it copies onto it, in the image's place
# (oscopy.sh os_ownimg, install.sh), never a stick's older ones; an internal drive is installed only on mains power or a
# battery above 50 %, said before anything is written; when the start-up files cannot be had the last line says so plainly
# (STARTUP-WARNING) and the page and Native show a warning, not "installed"; Replace the boot files rebuilds the start-up
# area when the EFI system partition is too small (bootfiles.sh files -> area_into), and checks a boot image it is given
# (verify). Stand-ins for the download and bootfiles.sh; no root.   sh ownimg163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); LIB=$HERE/../../sys/root/usr/lib/rudolf; W=$(mktemp -d); trap 'rm -rf $W' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
mkdir -p $W/os/system/a $W/media/rudolf $W/media/boot $W/bi
echo "K-NEW kernel" > $W/os/system/a/vmlinuz; printf 'good=a\nprev=\nnext=\ntries=0\nfailed=\n' > $W/os/system/state; : > $W/os/system/a/complete
for l in base chromium desktop modules; do echo $l > $W/os/system/a/$l.sfs; done
printf 'L\tvmlinuz\t1\tx\thttps://github.com/merciless146/RudolfOS/releases/download/r2026120102/vmlinuz\n' > $W/os/system/a/manifest.txt
echo "serial 2026120102" > $W/os/system/a/RELEASE; echo rudolf-1.1 > $W/media/rudolf/id; echo "K-OLD kernel" > $W/media/boot/vmlinuz
printf '#!/bin/sh\nmkdir -p "$2/rudolf" "$2/boot"; : > "$2/rudolf/bootonly"; echo rudolf-1.1 > "$2/rudolf/id"; echo recovery-installed > "$2/rudolf/features"; cp %s "$2/boot/vmlinuz"; : > "$2/marker"\n' "$W/os/system/a/vmlinuz" > $W/fetch; chmod +x $W/fetch
printf '#!/bin/sh\necho "$*" >> %s/bfs.args; [ -e %s/refuse ] && { echo "EFI/rudolf/rudolf.efi in the image is not signed as it should be."; exit 7; }; echo fine\n' $W $W > $W/bfs; chmod +x $W/bfs
own() { rm -rf $W/bi/*; RUDOLF_MEDIA=$W/media RUDOLF_FETCH=$1 RUDOLF_ISODIR=1 RUDOLF_BOOTFILES_SH=$W/bfs sh -c "set -e; . $LIB/oscopy.sh; os_ownimg $W/os $W/media $W/bi && echo rc=0 || echo rc=\$?" 2>&1; }
o=$(own $W/fetch)
ok "1. an older image (the Dell's stick: another kernel than the system's): the system's own boot image, fetched and checked" "$(echo "$o" | grep -q "^$W/bi/boot-2026120102.iso$" && echo "$o" | grep -q rc=0 && grep -q "^verify $W/bi/boot-2026120102.iso$" $W/bfs.args && echo 1)" "$o"
: > $W/refuse; o=$(own $W/fetch); rm -f $W/refuse
ok "2. ...not signed as it should be: refused (2), why said" "$(echo "$o" | grep -q rc=2 && echo "$o" | grep -q 'were refused (EFI/rudolf/rudolf.efi' && echo 1)" "$o"
o=$(own /bin/false)
ok "3. offline: 2, said (Install here warns plainly)" "$(echo "$o" | grep -q rc=2 && echo "$o" | grep -q 'could not be had' && echo 1)" "$o"
cp $W/os/system/a/vmlinuz $W/media/boot/vmlinuz; o=$(own $W/fetch)
ok "4. the image's own start-up starts the system already: 1, nothing fetched" "$(echo "$o" | grep -q rc=1 && [ -z "$(ls $W/bi)" ] && echo 1)" "$o"
echo "K-OLD kernel" > $W/media/boot/vmlinuz; rm -f $W/os/system/state; o=$(own $W/fetch)
ok "5. a drive with no installed system (its image is its system): 1" "$(echo "$o" | grep -q rc=1 && echo 1)" "$o"
printf 'good=a\nprev=\nnext=\ntries=0\nfailed=\n' > $W/os/system/state
# install.sh: in order, and the power check
IS=$LIB/install.sh
l() { grep -n "$1" $IS | head -1 | cut -d: -f1; }
ok "6. install.sh asks os_ownimg before anything is written, and writes that image (SRC) when it has one" "$([ "$(l 'os_ownimg "')" -lt "$(l '^echo "Step 1/5')" ] && grep -q '0) SRC=$_b; OWNIMG=1' $IS && echo 1)"
ok "7. ...then copies the system (and the official recovery system) and gives os_bootfor no second try" "$(grep -q 'if \[ -n "$OWNIMG" \] && \[ "$(os_running_bootonly)" = 0 \] && \[ -e "${RUDOLF_OSD:-/persist/os}/system/r/complete" \]' $IS && grep -q '\[ -z "$OWNIMG" \]; then' $IS && echo 1)"
sed -n '/^power_ok() {/,/^\t\[ \$_bat = 0 \]; }/p' $IS > $W/pw.sh
psu() { rm -rf $W/psu; mkdir -p $W/psu/AC $W/psu/BAT0; echo Mains > $W/psu/AC/type; echo $1 > $W/psu/AC/online; echo Battery > $W/psu/BAT0/type; echo $2 > $W/psu/BAT0/capacity; RUDOLF_PSU=$W/psu sh -c ". $W/pw.sh; power_ok && echo yes || echo no"; }
ok "8. power: the Dell's 37 % unplugged refused; plugged in, or above 50 %, allowed" "$([ "$(psu 0 37)" = no ] && [ "$(psu 1 37)" = yes ] && [ "$(psu 0 80)" = yes ] && echo 1)" "$(psu 0 37) $(psu 1 37) $(psu 0 80)"
ok "9. ...checked before anything is written, for an internal drive (not Make a stick), and said" "$([ "$(l 'power_ok || { echo "Connect the computer to power first')" -lt "$(l '^echo "Step 1/5')" ] && grep -q 'Nothing was changed."; exit 14; }' $IS && echo 1)"
ok "10. a start-up file that could not be made the system's: the last line is a STARTUP-WARNING, not \"installed\"" "$(grep -q 'echo "STARTUP-WARNING: Rudolf OS is installed on $DEV, but $WARN' $IS && grep -q 'return 3; fi' $LIB/oscopy.sh && echo 1)"
ok "11. the page and Native show it as a warning" "$(grep -q 'STARTUP-WARNING: (.\*)\$/m' $HERE/../../../desktop/settings25.js && grep -q 'strstr(ILOG->str, "STARTUP-WARNING: ")' $HERE/../../sys/apps/settings_upd.c && echo 1)"
# bootfiles.sh
BF=$LIB/bootfiles.sh
ok "12. Replace the boot files: no room in the EFI system partition: the start-up area rebuilt from the image (kept and put back if it does not check; never beside another system, besidelayout163_t.sh)" "$(grep -q 'return 10; fi' $BF && grep -q 'if \[ $_fr = 10 \]; then' $BF && grep -q '		area_into "$D"; return 0; fi' $BF && grep -q 'putting the old one back' $BF && echo 1)"
ok "13. ...checked on any drive (its table, El Torito entry, signed files), its firmware entry when it is this one's" "$(grep -q 'MODE=$1; D=${2:-$(sys_disk)}' $BF && grep -q 'if (cmd_check rescue "$D"); then' $BF && echo 1)"
ok "14. bootfiles.sh verify: an image's release list and every start-up file's signature" "$(grep -q '^verify) cmd_verify "$2";;' $BF && grep -q 'sig_ok "$BT/n/$f" || die' $BF && echo 1)"
sh -n $IS && sh -n $BF && sh -n $LIB/oscopy.sh; ok "15. the scripts parse" "$([ $? = 0 ] && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
