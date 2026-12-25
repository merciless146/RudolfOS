#!/bin/sh
# 1.6.5 (rudolfos-library docs/plan-flashpoint-stage-d.md Part D11, step 3): the games' voice on a home network through Rudolf OS's
# relay. The Library's own test with real pages (tests/rifthelm_voice_browser_t.js: a wing of four closed-off frames, tones in place
# of speech coded as Opus, sent, put in order, played and measured) with its Node relay swapped for rudolf-duel as built from this
# tree (run here as this user, on loopback). Every step of the Library's test must pass with it. Who hears whom, forged pieces and
# the limits are in host/duel162_t.sh. Needs a rudolfos-library checkout next to this repository (or at RUDOLFOS_LIBRARY), Node with
# Playwright, python3 and gcc. Ports 8870 and 8871.   sh duelvoice165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIBR=$(cd "${RUDOLFOS_LIBRARY:-$HERE/../../../../rudolfos-library}" 2>/dev/null && pwd)
TEST=$LIBR/tests/rifthelm_voice_browser_t.js; [ -f "$TEST" ] || { echo "SKIP: no rudolfos-library checkout with the games' voice"; exit 0; }
T=$(mktemp -d /tmp/duelvoice165.XXXXXX); trap 'rm -rf "$T"' EXIT
. $SYS/../systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -o $T/rudolf-duel $SYS/rudolf-duel.c || { echo "FAIL: rudolf-duel does not build"; exit 1; }
python3 - "$TEST" "$T/t.js" "$T/rudolf-duel" "$LIBR" <<'PY' || { echo "FAIL: the Library's test no longer starts and stops its relay as this test expects (update duelvoice165_t.sh)"; exit 1; }
import json, sys
src, out, duel, top = sys.argv[1:5]; s = open(src).read()
def swap(a, b):
    global s
    if s.count(a) != 1: sys.exit(1)
    s = s.replace(a, b)
swap("const {serve} = await import(path.join(ROOT, 'tools/duel-relay/relay.mjs')), R = await serve({port: PORT + 1, host: '127.0.0.1'});",
     # (as root, rudolf-duel refuses to run unless told it is a test)
     "const R = require('child_process').spawn(%s, ['serve', '--port', String(PORT + 1), '--code', 'HANDUE', '--v', '1.0', '--game', 'rifthelm', '--name', 'test', '--addr', '127.0.0.1', '--wait', '600'], {stdio: ['ignore', 'pipe', 'inherit'], env: Object.assign({RD_TEST_ROOT: '1', RD_CELLULAR: '/dev/null'}, process.env)}); await new Promise((y, n) => { R.stdout.once('data', y); R.once('exit', () => n(new Error('rudolf-duel did not start'))) });" % json.dumps(duel))
swap("R.server.close(); R.server.closeAllConnections && R.server.closeAllConnections();", "R.kill();")
swap("ROOT = path.join(__dirname, '..')", "ROOT = " + json.dumps(top)); swap("require('./notices.js')", "require(%s)" % json.dumps(top + '/tests/notices.js'))
open(out, 'w').write(s)
PY
o=$(cd $T && node t.js 8870 2>&1); echo "$o" | grep -E '^(PASS|FAIL)'
echo "$o" | grep -q '^FAIL' && { echo "FAIL: the games' voice through rudolf-duel"; exit 1; }
echo "$o" | grep -q '^PASS 11\.' || { echo "FAIL: the test did not finish: $(echo "$o" | grep -m1 Error)"; exit 1; }
echo "$o" | tail -1
