#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-19, beta r2026121921: "It is stuck in a loop": the sign-in screen and "Real browser tabs
# are ready" again and again). The shell that failed at the morning's start came unchanged with the next beta; the session kept to
# the desktop page (the failure remembered for this bundle), but rudolfd's shell request said "failed": false, so the page asked for
# the shell, the browser started again without it, and the page asked again.
#   - rudolfd's "failed" (shell_failed_now, compiled from rudolfd.c) agrees with the session's own refusal (shell_usable's
#     failure checks, from the session) in every case;
#   - the page's move to the shell (shellOffer, from shell26.js) restarts the browser by itself at most once in 10 minutes;
#   - turning the real tabs on (the root helper's "screen shell on", rudolf-screen.c, built with -DRR_TEST) gives a shell that failed
#     before one more try, which the session then takes (the owner, 2026-12-19: "Try real tabs again" in Settings, both engines).
# No root needed; gcc and node.   sh shellloop164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SESSION=$ISO/sys/root/usr/lib/rudolf/session; RD=$ISO/sys/rudolfd.c
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
mkdir -p $W/run $W/persist/etc $W/www/iwa
# ---- rudolfd's answer, compiled
{ echo '#include <stdio.h>'; echo '#include <stdlib.h>'; echo '#include <string.h>'; echo '#include <unistd.h>'
  awk '/^static char \*slurp\(const char \*path, size_t \*len\)$/{p=1} p{print} p&&/^}$/{exit}' "$RD"
  awk '/^static int shell_failed_now\(void\)$/{p=1} p{print} p&&/^}$/{exit}' "$RD"
  echo 'int main(void) { putchar(shell_failed_now() ? 49 : 48); return 0; }'; } > $W/t.c
gcc -w -DRUN="\"$W/run\"" -DWWW="\"$W/www\"" -DPERSIST="\"$W/persist\"" -o $W/t $W/t.c 2>$W/cc
ok '1. rudolfd'"'"'s shell_failed_now builds on its own (with slurp)' $([ -x $W/t ]; echo $?) "$(head -c 400 $W/cc)"
# ---- the session's refusal, from its own functions
R="s#/persist/etc/#$W/persist/etc/#g; s#/run/rudolf/#$W/run/#g; s#/usr/share/rudolf/www/iwa/#$W/www/iwa/#g"
{ grep '^shell_\(sha\|retry_ok\)()' "$SESSION"; awk '/^shell_failed_same\(\) \{$/{p=1} p{print} p&&/^}$/{p=0}' "$SESSION"; } | sed -e "$R" > $W/lib.sh
. $W/lib.sh
refused() { if [ -e $W/run/shell-failed ] || { shell_failed_same && ! shell_retry_ok; }; then echo 1; else echo 0; fi; }
ok '2. the session'"'"'s checks are here (shell_sha, shell_failed_same, shell_retry_ok) and shell_usable still uses them' \
  $(grep -q 'shell_failed_same && ! shell_retry_ok && return 1' "$SESSION" && grep -q '\[ -e /run/rudolf/shell-failed \] && return 1' "$SESSION" && type shell_failed_same >/dev/null && type shell_retry_ok >/dev/null; echo $?)
case_() {  # name, then the files: sha failed retry runnote (- for none)
	rm -f $W/www/iwa/shell.sha $W/persist/etc/rudolf-shell.failed $W/persist/etc/rudolf-shell.retry $W/run/shell-failed
	[ "$2" = - ] || echo "$2" > $W/www/iwa/shell.sha; [ "$3" = - ] || echo "$3" > $W/persist/etc/rudolf-shell.failed
	[ "$4" = - ] || echo "$4" > $W/persist/etc/rudolf-shell.retry; [ "$5" = - ] || touch $W/run/shell-failed
	a=$($W/t); b=$(refused)
	ok "$1: rudolfd says $a, the session refuses: $b (want $6)" $([ "$a" = "$6" ] && [ "$b" = "$6" ]; echo $?)
}
case_ '3. the ThinkPad: this bundle failed at an earlier start, the same bundle again, no repair' bx bx - - 1
case_ '4. nothing failed' bx - - - 0
case_ '5. a new bundle (the failure was an older one'"'"'s)' by bx - - 0
case_ '6. this bundle failed, then repaired (its retry earned)' bx bx bx - 0
case_ '7. a retry for an older bundle does not count' bx bx bw - 1
case_ '8. this start'"'"'s note (the session gave up on the shell now)' bx - - x 1
case_ '9. no bundle on the system: nothing remembered matches' - bx - - 0
# ---- the page: shellOffer, run with stand-ins
cat > $W/page.js <<'EOF'
const fs = require('fs'), src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/async function shellOffer\(\) \{[\s\S]*?\n\}\n/); if (!m) { console.log('NOFUNC'); process.exit(0); }
const store = {}; let switches = 0, notes = 0, now = 1e12;
global.localStorage = { getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v) } };
global.RD = { engine: 'chromium' }; global.SHELL = null; global.ld = k => k == 'bd95setup' ? 1 : 0;
global.document = { getElementById: () => null, createElement: () => ({ style: {} }), body: { appendChild() {} } };
global.ttUi = () => ''; global.performance = { now: () => 5000 }; global.notify = () => { notes++ };
global.rd = async () => ({ id: 'x', on: true, failed: false, active: false, ready: true, installed: true });
global.rdPost = async p => { if (p == 'shell/switch') switches++ };
global.setTimeout = f => f(); Date.now = () => now;
eval(m[0].replace('async function shellOffer', 'global.shellOffer = async function'));
(async () => {
	await shellOffer(); const a = switches;                 // the first start: the move to the shell
	now += 30000; await shellOffer(); const b = switches;   // back on the desktop page 30 s later: not again
	now += 11 * 60000; await shellOffer(); const c = switches;   // 11 minutes on: may try once more
	global.rd = async () => ({ id: 'x', on: true, failed: true, active: false, ready: true, installed: true });
	now += 11 * 60000; await shellOffer(); const d = switches;   // rudolfd says failed: never
	console.log([a, b, c, d].join(' '));
})();
EOF
o=$(node $W/page.js "$ISO/../desktop/shell26.js" 2>&1)
ok '10. the page moves to the shell once (the first start)' $([ "$(echo $o | cut -d' ' -f1)" = 1 ]; echo $?) "$o"
ok '11. ...back on the desktop page 30 s later: no second restart (the loop)' $([ "$(echo $o | cut -d' ' -f2)" = 1 ]; echo $?) "$o"
ok '12. ...10 minutes on it may try once more' $([ "$(echo $o | cut -d' ' -f3)" = 2 ]; echo $?) "$o"
ok '13. ...and never while rudolfd says the shell failed' $([ "$(echo $o | cut -d' ' -f4)" = 2 ]; echo $?) "$o"
# ---- "Try real tabs again": the root helper's screen shell on
gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$W/rr.conf\"" -I$ISO/sys -o $W/screen $ISO/sys/rudolf-screen.c 2>$W/cc2
ok '14. the root helper (rudolf-screen.c) builds for the test' $([ -x $W/screen ]; echo $?) "$(head -c 400 $W/cc2)"
mkdir -p $W/etcx; on() { RR_TEST_RUN=$W/run RR_TEST_ETC=$W/etcx RR_TEST_PERSIST=$W/persist RR_TEST_IWA=$W/www/iwa RR_TEST_HEALTH=$W/health.log $W/screen shell "$1" </dev/null >/dev/null 2>&1; }
fresh() { rm -f $W/persist/etc/rudolf-shell.retry $W/run/shell-failed; echo "$1" > $W/www/iwa/shell.sha; echo "$2" > $W/persist/etc/rudolf-shell.failed; }
touch $W/run/persistent; fresh bx bx
ok '15. the ThinkPad'"'"'s case: the session refuses the shell before' $([ "$(refused)" = 1 ]; echo $?)
on on; ok '16. turning the real tabs on earns this bundle one more try (rudolf-shell.retry), and the setting is on' $([ "$(cat $W/persist/etc/rudolf-shell.retry 2>/dev/null)" = bx ] && grep -qx on $W/etcx/rudolf-shell; echo $?)
ok '17. ...which the session takes at the desktop'"'"'s next start (shell_retry_ok), and rudolfd no longer says failed' $([ "$(refused)" = 0 ] && [ "$($W/t)" = 0 ]; echo $?)
fresh bx bw; on on; ok '18. a failure remembered for another bundle: nothing written (that bundle is tried anyway)' $([ ! -e $W/persist/etc/rudolf-shell.retry ]; echo $?)
fresh bx bx; on off; ok '19. turning them off: no retry' $([ ! -e $W/persist/etc/rudolf-shell.retry ]; echo $?)
rm -f $W/run/persistent; fresh bx bx; on on; ok '20. running live (not installed): nothing written in /persist' $([ ! -e $W/persist/etc/rudolf-shell.retry ]; echo $?)
touch $W/run/persistent; fresh 'b x;rm' 'b x;rm'; on on; ok '21. a shell.sha that is not one word: nothing written' $([ ! -e $W/persist/etc/rudolf-shell.retry ]; echo $?)
ok '22. Settings offers "Try real tabs again" on both engines when the real tabs failed (signin26.js, settings_web.c)' \
  $(grep -q "sishtry" "$ISO/../desktop/signin26.js" && grep -q "st.failed && st.on && !st.active" "$ISO/../desktop/signin26.js" && grep -q '"Try real tabs again"' "$ISO/sys/apps/settings_web.c"; echo $?)
echo "$P passed, $F failed"; [ $F = 0 ]
