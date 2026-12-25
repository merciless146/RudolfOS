#!/bin/sh
# 1.6.3 (the owner, 2026-11-29, a Dell installed new: "the setup wizard and then the alert for real Oracle browser pages
# before restarting to the sign-in screen ... the HIGHEST priority bug"). Two holes, each closed here and checked:
#  A. The session itself never starts the browser again for the shell before Rudolf OS is set up, whoever asks (an older
#     desktop page without shell26.js's guard included): shell_switch_setup_ok, run as the session runs it.
#  B. Install here from a drive whose disc image is whole but which runs installed updates (a stick from Make a USB stick, a
#     stick updated in Settings) carries those updates, so a new installation never runs the older disc image's desktop:
#     os_running_updated and os_carry from oscopy.sh, on made-up drives, and install.sh's use of them.
# Needs nothing but sh and coreutils.   sh setupguard163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); LIB=$HERE/../../sys/root/usr/lib/rudolf; SE=$LIB/session
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
e() { printf '%s\n' "$*"; }

# ---- A. the session
sed -n '/^native_setup_done() {/p' "$SE" > $W/s.sh; awk '/^shell_switch_setup_ok\(\) \{/{f=1} f{print} f&&/^}/{exit}' "$SE" >> $W/s.sh
mkdir -p $W/bin; printf '#!/bin/sh\necho "$*" >> %s/health\n' "$W" > $W/bin/rudolfd; chmod +x $W/bin/rudolfd
# the loop's own two lines for the request, with its paths in this test's folder; "pkill" stands for the restart
awk '/^\t\tif \[ -e \/run\/rudolf\/shell-switch \] && ! shell_switch_setup_ok; then/{print; getline; print; getline; print; exit}' "$SE" | sed "s#/run/rudolf/#$W/run/#g; s#pkill -f '\[-\]-rudolf-kiosk'.*#echo RESTARTED; fi#" > $W/loop.sh
mkdir -p $W/run
run() { : > $W/run/shell-switch; rm -f $W/health; PATH=$W/bin:$PATH RUDOLF_LS=$W/ls.json sh -c ". $W/s.sh; B=1; $(cat $W/loop.sh)" 2>&1; }
ok "1. the session checks setup before the shell's restart, in the loop, before the restart itself" "$([ -s $W/loop.sh ] && grep -q 'shell_switch_setup_ok' $W/s.sh && [ "$(grep -c '! shell_switch_setup_ok; then' "$SE")" = 1 ] && echo 1)" "$(cat $W/loop.sh)"
rm -f $W/ls.json; o=$(run)
ok "2. a new installation (nothing set up yet) asks for the shell: no restart, the request dropped, said in the log and in System health" "$(! e "$o" | grep -q RESTARTED && [ ! -e $W/run/shell-switch ] && e "$o" | grep -q 'before Rudolf OS was set up: not done, the setup wizard stays' && grep -q '^--health browser' $W/health && echo 1)" "$o"
printf '{"data":{"bd95user":"{\\"accts\\":[{\\"n\\":\\"admin\\"}]}"}}\n' > $W/ls.json; o=$(run)
ok "3. only the page's placeholder account (the wizard not finished): no restart" "$(! e "$o" | grep -q RESTARTED && echo 1)" "$o"
printf '{"data":{"bd95setup":"1"}}\n' > $W/ls.json; o=$(run)
ok "4. set up (the wizard's last step): the browser starts again with the shell, as before" "$(e "$o" | grep -q RESTARTED && [ ! -e $W/health ] && echo 1)" "$o"
ok "5. the page keeps its own guard too (not before bd95setup, nor before its steps after the first sign-in (1.6.5), never with the wizard on the screen)" "$(grep -q "if (!ld('bd95setup', 0) || ld('bd95oobe2', null) || document.getElementById('oobe')) return;" "$HERE/../../../desktop/shell26.js" && echo 1)"

# ---- B. Install here carries the running drive's updates
. "$LIB/oscopy.sh"
mkos() { d=$1; rm -rf "$d"; mkdir -p "$d"; case "$2" in *sys*) mkdir -p "$d/system/a" "$d/system/r"; echo good=a > "$d/system/state"; : > "$d/system/a/complete"
		for l in vmlinuz base.sfs chromium.sfs modules.sfs desktop.sfs; do echo "a-$l" > "$d/system/a/$l"; echo "r-$l" > "$d/system/r/$l"; done;; esac
	case "$2" in *page*) mkdir -p "$d/current"; echo '<html>new page</html>' > "$d/current/index.html";; esac
	case "$2" in *box*) mkdir -p "$d/debian" "$d/apps" "$d/blitzen"; echo box > "$d/debian/disk";; esac; }
mkos $W/none ""; mkos $W/ronly ""; mkdir -p $W/ronly/system/r; mkos $W/half ""; mkdir -p $W/half/system/a; echo good=a > $W/half/system/state
ok "6. a drive with no updates, only Recovery's copy, or a slot not complete: nothing to carry (the disc image is what it runs)" "$(! RUDOLF_OSD=$W/none os_running_updated && ! RUDOLF_OSD=$W/ronly os_running_updated && ! RUDOLF_OSD=$W/half os_running_updated && echo 1)"
mkos $W/sys "sys box"; mkos $W/pg "page"; mkos $W/both "sys page box"
ok "7. a system update with a good, complete slot, or a desktop update: carried" "$(RUDOLF_OSD=$W/sys os_running_updated && RUDOLF_OSD=$W/pg os_running_updated && echo 1)"
mkdir -p $W/new1; o=$(os_carry $W/new1 $W/both 2>&1); r=$?
ok "8. both: the system (checked slot by slot) and the desktop update are on the new drive, byte for byte" "$([ $r = 0 ] && os_check $W/new1 1 $W/both >/dev/null && cmp -s $W/both/current/index.html $W/new1/os/current/index.html && cmp -s $W/both/system/r/base.sfs $W/new1/os/system/r/base.sfs && echo 1)" "$o"
ok "9. ...and nothing else of the drive's os folder: not its Linux box, apps or Blitzen's model" "$([ ! -e $W/new1/os/debian ] && [ ! -e $W/new1/os/apps ] && [ ! -e $W/new1/os/blitzen ] && echo 1)" "$(ls $W/new1/os)"
mkdir -p $W/new2; o=$(os_carry $W/new2 $W/pg 2>&1); r=$?
ok "10. a desktop update alone: carried, no system folder made" "$([ $r = 0 ] && cmp -s $W/pg/current/index.html $W/new2/os/current/index.html && [ ! -e $W/new2/os/system ] && echo 1)" "$o"
mkdir -p $W/new3; o=$(os_carry $W/new3 $W/none 2>&1); r=$?
ok "11. nothing to carry: nothing written" "$([ $r = 0 ] && [ -z "$(ls -A $W/new3)" ] && echo 1)" "$o"
mkdir -p $W/new4; o=$(df() { printf 'Filesystem 1K-blocks Used Available\nx 1 1 100\n'; }; os_carry $W/new4 $W/both 2>&1); r=$?
ok "12. no room on the new drive: refused, with the reason (11)" "$([ $r = 11 ] && e "$o" | grep -q 'Not enough room for this Rudolf OS' && echo 1)" "$o"
IS=$LIB/install.sh
ok "13. install.sh carries them from a drive whose disc image is whole, after the image is written and before it is called installed; not for Make a stick or a chosen image" \
  "$(awk '/os_running_bootonly\)" = 0 \] && os_running_updated; then/{f=1} f&&/os_carry \/mnt\/newdata/{c=1} f&&/^fi$/{exit} END{exit !(f&&c)}' "$IS" && grep -q '^if \[ -z "\$MKSTICK" \] && \[ -z "\$2" \] && \[ "\$(os_running_bootonly)" = 0 \] && os_running_updated; then' "$IS" && [ "$(grep -n 'os_running_updated; then' "$IS" | cut -d: -f1)" -lt "$(grep -n '^echo "installed $(date)"' "$IS" | cut -d: -f1)" ] && echo 1)"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
