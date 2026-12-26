#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-14, beta r2026121323): a white screen at start, until Ctrl+Alt+Backspace. The shell
# failed again ("Failed to parse integrity block: FILE_ERROR_FAILED", its window gone 4 s in), and two things kept the screen
# white: rudolf-display cleared its "the desktop's window has gone" note as soon as any Chromium window showed (the white one),
# so the session waited its full 90 s; and the start before had repaired the shell's copy (rudolf-shellfix exit 0) and forgotten
# the remembered failure, though the shell had not started since. Now the note is cleared only by the desktop's own window, and
# a failure is forgotten only when the shell has really answered (its heartbeat); a repair or a new bundle earns one try.
# The session's own functions, run with stand-ins; no root needed.   sh shellgone164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SESSION=$ISO/sys/root/usr/lib/rudolf/session; DISPLAY_C=$ISO/sys/rudolf-display.c
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
off() { [ "$1" = 0 ]; echo $?; }   # (0 when the shell is not used)
mkdir -p $W/run $W/etc $W/iwa $W/prof/Default/iwa/abc
{
  grep '^shell_\(sha\|forget\|retry_ok\|retry_take\)()' "$SESSION"
  awk '/^shell_(failed_same|remember|usable|retry_mark|ok)\(\) \{$/{p=1} p{print} p&&/^}$/{p=0}' "$SESSION"
} | sed -e "s#\([^t]\)/etc/rudolf-shell#\1$W/etc/rudolf-shell#g" -e "s#/persist/etc/#$W/etc/#g" -e "s#-d /persist/etc #-d $W/etc #g" -e "s#/run/rudolf/#$W/run/#g" \
  -e "s#/usr/share/rudolf/www/iwa/#$W/iwa/#g" -e "s#/home/rudolf/.rudolf-shell-ready#$W/ready#g" > $W/lib.sh
ok '1. the session has the pieces this test runs (shell_retry_ok/_mark/_take, shell_ok)' \
  $(for f in shell_retry_ok shell_retry_mark shell_retry_take shell_ok shell_usable shell_remember; do grep -q "^$f() {" $W/lib.sh || exit 1; done; echo 0)
# (2026-12-23: "[ -d /persist/etc ]", with no slash after it, was left as it was; a test machine has no such folder, so nothing
# was remembered and this test was red from its first day, the session itself being right)
ok '...and every path of theirs is this test'"'"'s own, none the machine'"'"'s' $(! grep -v '^[[:space:]]*#' $W/lib.sh | grep -q '[^A-Za-z0-9.]/persist\|/run/rudolf'; echo $?)
ok '...on a computer that keeps its settings, the folder they are kept in is made at the start (rudolf-init)' $(grep -q '^	mkdir -p .*/persist/etc' "$ISO/sys/root/sbin/rudolf-init"; echo $?)
. $W/lib.sh
: > $W/cmdline; RCMD=$W/cmdline; PROFILE=$W/prof; SHELLID=$(awk 'BEGIN{for(i=0;i<56;i++)printf "a"}')
printf '%s\n' "$SHELLID" > $W/prof/Default/iwa/abc/main.swbn; touch $W/ready $W/run/persistent; echo bundle-x > $W/iwa/shell.sha
# the session's start, as it chooses (the lines this test also checks are wired, case 12)
start() {
  rm -f $W/run/heartbeat; SHELLON=0
  shell_usable && SHELLON=1
  if [ $SHELLON = 1 ] && shell_failed_same && shell_retry_ok; then shell_retry_take; fi
}
# ---- the ThinkPad's evening
shell_remember   # the shell had failed with bundle-x at an earlier start
ok '2. a failure remembered: the desktop page' $(start; off $SHELLON)
# the repair (its copy had gone): rudolf-shellfix exit 0, then what the session does after it
shell_failed_same && shell_retry_mark
ok '3. a repair that worked keeps the failure (not forgotten), and earns one try' $([ -s $W/etc/rudolf-shell.failed ] && shell_retry_ok; echo $?)
start; ok '4. the next start tries the shell once' $([ $SHELLON = 1 ]; echo $?)
ok '...and takes its one try (the record still there)' $([ ! -e $W/etc/rudolf-shell.retry ] && [ -s $W/etc/rudolf-shell.failed ]; echo $?)
# that start never got there: Ctrl+Alt+Backspace (only /run/rudolf/shell-failed) or switched off at the white screen
ok '5. the start after a try that never answered: the desktop page, not white again' $(start; off $SHELLON)
# ---- the shell answers
shell_retry_mark; start; touch $W/run/heartbeat; shell_ok >/dev/null
ok '6. the shell answered (its heartbeat with the shell on): the failure is forgotten' $([ ! -e $W/etc/rudolf-shell.failed ] && [ ! -e $W/etc/rudolf-shell.retry ]; echo $?)
start; ok '...and the shell is used from then on' $([ $SHELLON = 1 ]; echo $?)
shell_remember; SHELLON=0; touch $W/run/heartbeat; shell_ok >/dev/null
ok '7. the desktop page answering (shell off) forgets nothing' $([ -s $W/etc/rudolf-shell.failed ]; echo $?)
# ---- a new bundle
echo bundle-y > $W/iwa/shell.sha; start
ok '8. a new shell bundle is tried, and the old record stays until it answers' $([ $SHELLON = 1 ] && [ -s $W/etc/rudolf-shell.failed ]; echo $?)
shell_remember; ok '...it fails: remembered by its own sha' $([ "$(cat $W/etc/rudolf-shell.failed)" = bundle-y ] && { start; off $SHELLON; } | grep -qx 0; echo $?)
echo bundle-x > $W/etc/rudolf-shell.retry
ok '9. a try earned by another bundle does not apply' $(start; off $SHELLON)
rm -f $W/run/persistent $W/etc/rudolf-shell.retry; shell_retry_mark
ok '10. no /persist (a live disc): nothing written' $([ ! -e $W/etc/rudolf-shell.retry ]; echo $?)
# ---- wiring
ok '11. the repair earns a try instead of forgetting' $(grep -q 'echo "$(date) shell replaced".*shell_failed_same && shell_retry_mark' "$SESSION" && ! grep -q 'shell replaced".*shell_forget' "$SESSION"; echo $?)
ok '12. the start takes the try once; a new bundle forgets nothing at the start; shell_ok runs with the watchdog' \
  $(grep -q 'shell_failed_same && shell_retry_ok; then echo .* shell_retry_take' "$SESSION" && ! grep -q 'trying the shell again"; shell_forget' "$SESSION" && grep -q 'shell_ok; desk_up_mark' "$SESSION"; echo $?)
ok '13. each browser start clears an earlier window note' $(grep -q '^	rm -f /run/rudolf/display/desktop-window-gone' "$SESSION"; echo $?)
# ---- rudolf-display: the note is cleared by the desktop's own window only
ok '14. rudolf-display clears the note only for the RudolfDesktop window (not any Chromium taken for it)' \
  $(grep -q 'desktop = own_desktop = kids\[i\]' "$DISPLAY_C" && grep -q 'if (own_desktop && gone_noted)' "$DISPLAY_C" && ! grep -q 'if (desktop && gone_noted)' "$DISPLAY_C"; echo $?)
# the same decision, compiled from rudolf-display's own lines, against a stand-in window list
cat > $W/t.c <<'C'
#include <stdio.h>
#include <string.h>
typedef unsigned long Window; enum { None = 0 };
static const char *cls[8]; static unsigned n;
static int class_has(Window w, const char *a, const char *b) { (void)b; return strcasestr(cls[w], a) != NULL; }
static int is_web(Window w) { (void)w; return 0; }
static int run(void) {
	Window kids[8]; for (unsigned i = 0; i < n; i++) kids[i] = i;
	Window desktop = None, chromium = None; Window own_desktop = None; (void)is_web;
	for (unsigned i = 0; i < n; i++) {
		if (class_has(kids[i], "rudolfdesktop", NULL)) { desktop = own_desktop = kids[i]; break; }
		if (!chromium && !is_web(kids[i]) && class_has(kids[i], "chrom", NULL)) chromium = kids[i];
	}
	if (!desktop) desktop = chromium;
	return own_desktop != None || (n && class_has(0, "rudolfdesktop", NULL));
}
int main(void) {
	cls[0] = "Chromium"; n = 1; int white = run();
	cls[0] = "RudolfDesktop"; n = 1; int back = run();
	printf("%d %d\n", white, back); return 0;
}
C
if command -v gcc >/dev/null 2>&1; then
  grep -q 'if (class_has(kids\[i\], "rudolfdesktop", NULL)) { desktop = own_desktop = kids\[i\]; break; }' "$DISPLAY_C"; same=$?
  gcc -o $W/t $W/t.c 2>$W/cc && R=$($W/t)
  ok "15. a plain Chromium window does not clear the note; the desktop's own does (got: ${R:-none})" $([ $same = 0 ] && [ "$R" = "0 1" ]; echo $?) "$(head -2 $W/cc)"
  gcc -fsyntax-only -Wno-misleading-indentation "$DISPLAY_C" 2>$W/cc2; ok '16. rudolf-display builds' $? "$(head -3 $W/cc2)"
else echo 'SKIP 15, 16 (no gcc)'; fi
sh -n "$SESSION"; ok '17. the session parses' $?
echo "$P/$((P+F)) passed"; [ $F = 0 ]
