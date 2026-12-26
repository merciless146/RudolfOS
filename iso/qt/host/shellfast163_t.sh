#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 2, item a): Chromium mode's 90-second white screen. Every Chromium start on the owner's
# ThinkPad took ~105 s: the shell (an Isolated Web App) failed 6 s in (its window gone; Chromium: "Failed to parse integrity
# block: FILE_ERROR_FAILED"), and the session only fell back to the desktop page 90 s later, with no heartbeat. Now: the
# session falls back as soon as rudolf-display notes the desktop's window gone (with no heartbeat yet), and remembers the
# shell's failure across starts (under /persist, by the shell bundle's own sha) until a new shell arrives.
# The session's own functions, run with stand-ins; no root needed.   sh shellfast163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SESSION=$ISO/sys/root/usr/lib/rudolf/session; DISPLAY_C=$ISO/sys/rudolf-display.c
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p $W/run/display $W/etc $W/iwa $W/prof/Default/iwa/abc
# the session's functions, with /run/rudolf, /persist/etc and the shell's folder this test's own
{
  grep '^shell_\(sha\|forget\|retry_ok\|retry_take\)()' "$SESSION"
  awk '/^shell_(failed_same|remember|window_gone|usable|retry_mark|ok)\(\) \{$/{p=1} p{print} p&&/^}$/{p=0}' "$SESSION"
} | sed -e "s#\([^t]\)/etc/rudolf-shell#\1$W/etc/rudolf-shell#g" -e "s#/persist/etc/#$W/etc/#g" -e "s#/run/rudolf/#$W/run/#g" \
  -e "s#/usr/share/rudolf/www/iwa/#$W/iwa/#g" -e "s#/home/rudolf/.rudolf-shell-ready#$W/ready#g" > $W/lib.sh
ok '1. the session still has the pieces this test runs (shell_usable, the record, the window note)' \
  $(grep -q '^shell_sha() {' $W/lib.sh && grep -q '^shell_failed_same() {' $W/lib.sh && grep -q '^shell_remember() {' $W/lib.sh && grep -q '^shell_window_gone() {' $W/lib.sh && grep -q '^shell_usable() {' $W/lib.sh; echo $?)
. $W/lib.sh
: > $W/cmdline; RCMD=$W/cmdline; PROFILE=$W/prof; SHELLID=$(awk 'BEGIN{for(i=0;i<56;i++)printf "a"}')   # (56, as the shell's id)
printf '%s\n' "$SHELLID" > $W/prof/Default/iwa/abc/main.swbn; touch $W/ready; echo bundle-one > $W/iwa/shell.sha; rm -f $W/run/persistent
ok '2. the shell installed, the desktop ready, no record: the shell is used' $(shell_usable; echo $?)
# ---- the remembered failure
touch $W/run/persistent; echo bundle-one > $W/etc/rudolf-shell.failed
ok '3. the shell failed with this very bundle at an earlier start: it is not asked again this start' $(shell_failed_same; echo $?)
ok '...and shell_usable says no' $([ "$(shell_usable; echo $?)" = 1 ]; echo $?)
echo bundle-two > $W/iwa/shell.sha
ok '4. a new shell bundle (an update wrote a new shell.sha): tried again at once' $([ "$(shell_failed_same; echo $?)" = 1 ] && shell_usable; echo $?)
shell_forget; ok '...and the record goes when it is tried' $([ ! -e $W/etc/rudolf-shell.failed ]; echo $?)
echo bundle-one > $W/iwa/shell.sha; echo bundle-one > $W/etc/rudolf-shell.failed; shell_remember
ok '5. shell_remember keeps the bundle sha itself (the note says which shell failed)' $([ "$(cat $W/etc/rudolf-shell.failed)" = bundle-one ]; echo $?)
rm -f $W/run/persistent $W/etc/rudolf-shell.failed; shell_remember; ok '...and writes nothing on a disc that has no /persist' $([ ! -e $W/etc/rudolf-shell.failed ]; echo $?)
# ---- the window gone (rudolf-display's note), and the fallback it allows
rm -f $W/etc/rudolf-shell.failed $W/run/display/desktop-window-gone $W/run/heartbeat
ok '6. no note: nothing is decided on it' $([ "$(shell_window_gone; echo $?)" = 1 ]; echo $?)
touch $W/run/display/desktop-window-gone; ok '7. the window has just gone: not at once (2 s, so a window Chromium makes again is not taken for a failure)' $([ "$(shell_window_gone; echo $?)" = 1 ]; echo $?)
touch -d '3 seconds ago' $W/run/display/desktop-window-gone 2>/dev/null || touch -t "$(date -d '3 seconds ago' +%Y%m%d%H%M.%S)" $W/run/display/desktop-window-gone
ok '...3 s later: it has gone' $(shell_window_gone; echo $?)
touch $W/run/heartbeat; ok '8. the desktop answered (a heartbeat): the note is not used against it' $([ "$(shell_window_gone; echo $?)" = 0 ] && [ -e $W/run/heartbeat ]; echo $?)
# the session's own wait, as its loop runs it every 2 s (the same test the session makes), with the stand-in display writing
# the note 6 s in and no heartbeat: the fallback comes at ~10 s, never at 90
rm -f $W/run/heartbeat $W/run/display/desktop-window-gone
( sleep 6; touch $W/run/display/desktop-window-gone ) & DISP=$!
sleep 300 & BR=$!
SHELLON=1; START_T=0; NOW=0; FALLBACK=
for i in 1 2 3 4 5 6; do sleep 2; NOW=$((i * 2))
  if [ $SHELLON = 1 ] && [ ! -e $W/run/heartbeat ] && { [ $((NOW - START_T)) -gt 90 ] || shell_window_gone; }; then FALLBACK=$NOW; break; fi
done
ok "9. the shell's window gone at 6 s, no heartbeat: the desktop page at ${FALLBACK:-never} s (within ~10 s, not 90)" $([ -n "$FALLBACK" ] && [ "$FALLBACK" -ge 6 ] && [ "$FALLBACK" -le 12 ]; echo $?)
kill $BR $DISP 2>/dev/null; wait 2>/dev/null
# ---- and the session is wired to them
ok '10. the session falls back on the note as well as the 90 s wait' $(grep -q 'NOW - START_T)) -gt 90 ] || shell_window_gone' "$SESSION"; echo $?)
ok '11. ...and remembers the failure where the session gives the shell up' $(grep -q 'touch /run/rudolf/shell-failed; shell_remember' "$SESSION" && grep -q 'shell_failed_same && ! shell_retry_ok && return 1' "$SESSION"; echo $?)
ok '12. ...and tries a new shell again (its record forgotten once it answers: 1.6.4, shellgone164_t.sh)' $(grep -q 'a new shell bundle ($(shell_sha)) - trying the shell again"' "$SESSION" && grep -q 'shell_ok; desk_up_mark' "$SESSION"; echo $?)
ok '13. rudolf-display notes the desktop window gone, and clears the note when it is back' \
  $(grep -q 'desktop-window-gone' "$DISPLAY_C" && [ "$(grep -c 'desktop-window-gone' "$DISPLAY_C")" -ge 2 ]; echo $?)
if command -v gcc >/dev/null 2>&1; then gcc -fsyntax-only -Wno-misleading-indentation "$DISPLAY_C" 2>$W/cc; ok '14. rudolf-display builds without an error' $? "$(head -3 $W/cc)"; else echo 'SKIP 14 (no gcc)'; fi
echo "$P/$((P+F)) passed"; [ $F = 0 ]
