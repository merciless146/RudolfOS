#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-19, beta r2026121918: a white screen, then the sign-in 111 s after start-up). The shell
# was put into the profile (rudolf-shellfix: the copy the system's own, byte for byte), but the desktop's Chromium, started
# 0.6 s later, read Chromium's record of it naming the old copy's folder, which the uninstall had removed: "Failed to parse
# integrity block: FILE_ERROR_FAILED", then "App is already installed"; the shell's window stayed, so the session waited its
# full 90 s and then remembered the bundle as failed (no shell until the next one). Now Chromium's own words in this start's
# log are seen at the watchdog's next look: the shell is installed again once per bundle and the browser started again with
# it; if it still cannot be read (or cannot be installed), the desktop page at once.
# The session's own functions and its watchdog's block, run with stand-ins; no root needed.   sh shellredo164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SESSION=$ISO/sys/root/usr/lib/rudolf/session
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p $W/run $W/etc $W/iwa
R="s#/persist/etc/#$W/etc/#g; s#-d /persist/etc #-d $W/etc #g; s#/run/rudolf/#$W/run/#g; s#/usr/share/rudolf/www/iwa/#$W/iwa/#g"
{
  grep '^shell_\(sha\|unreadable\|redo_tried\)()' "$SESSION"
  awk '/^shell_(remember|redo_mark)\(\) \{$/{p=1} p{print} p&&/^}$/{p=0}' "$SESSION"
} | sed -e "$R" > $W/lib.sh
# the watchdog's block, from its comment to the line before the 90 s fallback's comment, inside a one-pass loop (its break)
awk '/# 1.6.4: Chromium could not read the shell.s copy \(shell_unreadable\)/{p=1} /# the shell did not bring the desktop up/{p=0} p' "$SESSION" | sed -e "$R" > $W/block.sh
ok '1. the session has the pieces this test runs (shell_unreadable, shell_redo_tried/_mark, the watchdog block)' \
  $(for f in shell_unreadable shell_redo_tried shell_redo_mark shell_remember; do grep -q "^$f()" $W/lib.sh || exit 1; done; grep -q 'shell_reinstall' $W/block.sh && grep -q break $W/block.sh; echo $?)
. $W/lib.sh
# stand-ins: the browser and its killing, rudolfd's health line, the reinstall (its answer in $W/reinstall), the clock
pkill() { echo "pkill $*" >> $W/acts; }; kill() { return 1; }; sleep() { :; }
rudolfd() { echo "health $*" >> $W/acts; }
shell_reinstall() { echo reinstall >> $W/acts; return $(cat $W/reinstall); }
LOG=$W/session.log; B=1; echo bundle-x > $W/iwa/shell.sha; touch $W/run/persistent
watch() { : > $W/acts; for _ in 1; do . $W/block.sh; done; echo "round"; }   # (prints "round" whether or not it broke)
start() { rm -f $W/run/heartbeat $W/run/shell-failed; LOGL0=$(wc -l < $LOG 2>/dev/null); SHELLON=1; }
used() { [ ! -e $W/run/shell-failed ]; echo $?; }
# ---- an earlier start's line does not count
printf 'old start\n[1:1:ERROR:utils.cc:148] Failed to parse integrity block: FILE_ERROR_FAILED\n' > $LOG
start; echo 'a line of this start' >> $LOG; echo 0 > $W/reinstall; watch >/dev/null
ok '2. "Failed to parse integrity block" from an earlier start of the browser: nothing done' $([ ! -s $W/acts ]; echo $?) "$(cat $W/acts)"
# ---- the ThinkPad's start: this start's Chromium cannot read the copy
echo '[2601:2601:ERROR:components/webapps/isolated_web_apps/url_loading/utils.cc:148] Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG
watch >/dev/null
ok '3. this start'"'"'s Chromium cannot read the shell: the browser stopped, the shell installed again (rudolf-shellfix)' \
  $(grep -q 'pkill -f \[-\]-rudolf-kiosk' $W/acts && grep -q reinstall $W/acts; echo $?) "$(cat $W/acts)"
ok '...and the shell is used at the browser'"'"'s next start (not remembered as failed)' $(used | grep -qx 0 && [ ! -e $W/etc/rudolf-shell.failed ]; echo $?)
ok '...the reinstall is remembered for this bundle (in /persist and for this start)' $([ "$(cat $W/etc/rudolf-shell.redo)" = bundle-x ] && [ -e $W/run/shell-redo ]; echo $?)
ok '...and said in the health log' $(grep -q 'health browser .*shell could not be read' $W/acts; echo $?)
# the browser's next start with the shell: it still cannot be read
start; echo '[3001:3001:ERROR:utils.cc:148] Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '4. it still cannot be read: the desktop page at once, no second reinstall' $(! grep -q reinstall $W/acts && used | grep -qx 1; echo $?) "$(cat $W/acts)"
ok '...remembered as failed for this bundle (the starts after it: the desktop page until a new shell)' $([ "$(cat $W/etc/rudolf-shell.failed)" = bundle-x ]; echo $?)
# ---- the next computer start (the run note gone): the reinstall is not repeated for the same bundle
rm -f $W/run/shell-redo $W/etc/rudolf-shell.failed; start; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '5. a later start, the same bundle: no reinstall again (it did not help), the desktop page at once' $(! grep -q reinstall $W/acts && used | grep -qx 1; echo $?)
# ---- a new bundle earns its own reinstall; a reinstall that fails falls back at once
echo bundle-y > $W/iwa/shell.sha; rm -f $W/run/shell-redo; echo 1 > $W/reinstall
start; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '6. a new bundle: installed again once; the reinstall fails: the desktop page at once, remembered' \
  $(grep -q reinstall $W/acts && used | grep -qx 1 && [ "$(cat $W/etc/rudolf-shell.failed)" = bundle-y ]; echo $?)
# ---- what must not set it off
rm -f $W/run/shell-redo $W/etc/rudolf-shell.redo; echo 0 > $W/reinstall
start; touch $W/run/heartbeat; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '7. the shell has already answered (its heartbeat): nothing done' $([ ! -s $W/acts ]; echo $?)
start; SHELLON=0; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '8. the desktop page (no shell): nothing done' $([ ! -s $W/acts ]; echo $?)
start; LOGL0=; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '9. no start line count (LOGL0 unset): nothing done' $([ ! -s $W/acts ]; echo $?)
rm -f $W/run/persistent; start; echo 'Failed to parse integrity block: FILE_ERROR_FAILED' >> $LOG; watch >/dev/null
ok '10. no /persist (a live disc): installed again once, remembered for this start only' $(grep -q reinstall $W/acts && [ ! -e $W/etc/rudolf-shell.redo ] && [ -e $W/run/shell-redo ]; echo $?)
# ---- wiring
ok '11. the browser'"'"'s start notes the log'"'"'s length (LOGL0) before Chromium starts' \
  $(awk '/LOGL0=\$\(wc -l < \$LOG/{a=NR} /\/opt\/chromium\/chrome --rudolf-kiosk/{b=NR} END{exit !(a && b && a < b)}' "$SESSION"; echo $?)
ok '12. the block runs in the watchdog before its 90 s fallback; shell_fix uses the same reinstall' \
  $(awk '/shell_unreadable; then/{a=NR} /the shell did not bring the desktop up/{b=NR} END{exit !(a && b && a < b)}' "$SESSION" && grep -q '^			if shell_reinstall; then' "$SESSION"; echo $?)
ok '13. rudolf-shellfix waits for Chromium to let the profile go (its SingletonLock) before it ends' \
  $(grep -q 'SingletonLock' $ISO/sys/rudolf-shellfix.c && sh -n "$SESSION"; echo $?)
echo "$P/$((P+F)) passed"; [ $F = 0 ]
