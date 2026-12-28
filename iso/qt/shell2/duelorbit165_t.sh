#!/bin/sh
# 1.6.5 (rudolfos-library docs/plan-flashpoint-stage-d.md Part D8): Rifthelm's pilots in the orbit over a Flashpoint battle, on a home
# network through Rudolf OS's relay. The Library's own tests with real pages (tests/rifthelm_airfight_browser_t.js: a battle's host and
# two pilots of one side, the lead leaving, a ship lost, the battle's end; tests/rifthelm_airpvp_browser_t.js: a pilot a side, each the
# other's enemy, and the runs they fly for the ground) with their Node relay swapped for rudolf-duel as built from this tree (run here
# as this user, on loopback). Every step of theirs must pass with it. Who hears whom, forged messages and the limits are in
# host/duel162_t.sh. Needs a rudolfos-library checkout next to this repository (or at RUDOLFOS_LIBRARY), Node with Playwright, python3
# and gcc. Ports 8874 and 8875.   sh duelorbit165_t.sh [airfight | airpvp]
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIBR=$(cd "${RUDOLFOS_LIBRARY:-$HERE/../../../../rudolfos-library}" 2>/dev/null && pwd)
[ -f "$LIBR/tests/rifthelm_airpvp_browser_t.js" ] || { echo "SKIP: no rudolfos-library checkout with pilots in orbit"; exit 0; }
T=$(mktemp -d /tmp/duelorbit165.XXXXXX); trap 'rm -rf "$T"' EXIT
. $SYS/../systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -o $T/rudolf-duel $SYS/rudolf-duel.c || { echo "FAIL: rudolf-duel does not build"; exit 1; }
bad=0
for t in ${1:-airfight airpvp}; do
	python3 - "$LIBR/tests/rifthelm_${t}_browser_t.js" "$T/$t.js" "$T/rudolf-duel" "$LIBR" <<'PY' || { echo "FAIL: the Library's $t test no longer starts its relay as this test expects (update duelorbit165_t.sh)"; bad=1; continue; }
import json, re, sys
src, out, duel, top = sys.argv[1:5]; s = open(src).read()
def swap(a, b):
    global s
    if s.count(a) != 1: sys.exit(1)
    s = s.replace(a, b)
# (a room goes by Flashpoint's number, which rudolf-duel is started for as the desktop does)
v = re.search(r"\bversion: *'([0-9.]+)'", open(top + '/apps/rudolf-rifthelm/www/flashpoint/flashpoint.js').read())
if not v: sys.exit(1)
swap("spawn('node', [path.join(TOP, 'tools/duel-relay/relay.mjs'), '--host', '127.0.0.1', '--port', String(RELAY)], {stdio: 'ignore'})",
     # (as root, rudolf-duel refuses to run unless told it is a test)
     "spawn(%s, ['serve', '--port', String(RELAY), '--code', 'HANDUE', '--v', %s, '--game', 'flashpoint', '--name', 'test', '--addr', '127.0.0.1', '--wait', '600'], {stdio: ['ignore', 'ignore', 'inherit'], env: Object.assign({RD_TEST_ROOT: '1', RD_CELLULAR: '/dev/null'}, process.env)})" % (json.dumps(duel), json.dumps(v.group(1))))
swap("TOP = path.join(__dirname, '..')", "TOP = " + json.dumps(top)); swap("require('./notices.js')", "require(%s)" % json.dumps(top + '/tests/notices.js'))
open(out, 'w').write(s)
PY
	o=$(cd $T && node $t.js 8874 $SHOTS 2>&1); echo "$o" | grep -E '^(PASS|FAIL)'
	if echo "$o" | grep -q '^FAIL' || ! echo "$o" | grep -Eq '^[0-9]+ passed, 0 failed'; then echo "FAIL: pilots in orbit through rudolf-duel ($t) $(echo "$o" | grep -m1 Error)"; bad=1; fi
	echo "$t: $(echo "$o" | tail -1)"
done
exit $bad
