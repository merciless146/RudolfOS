#!/bin/sh
# 1.6.2 (docs/plan-1.6.2.md Part 30): Rifthelm (Ember Reach until the Library's 0.9.0) itself dueling on a LAN through Rudolf OS's relay. The Library's own
# two-page test (rudolfos-library tests/emberreach_duel_net_browser_t.js: two Chromium pages, the desktop's lanHost and
# lanFind answered as Rudolf OS would) with its LAN relay, relay.mjs --lan, swapped for rudolf-duel as built from this
# tree (run here as this user, on loopback). Every step of the Library's test must pass with it: the LAN duel, found and
# joined, and the service stopped after. Needs a rudolfos-library checkout next to this repository (or at
# RUDOLFOS_LIBRARY), Node with Playwright, python3 and gcc. Ports 8860-8862.   sh duelgame62_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIBR=${RUDOLFOS_LIBRARY:-$HERE/../../../../rudolfos-library}
# (1.6.2: the game is Rifthelm since the Library's 0.9.0, its files renamed; an older checkout still has Ember Reach's names)
for N in rifthelm emberreach; do [ -f $LIBR/tests/${N}_duel_net_browser_t.js ] && break; done
LIBR=$(cd "$LIBR" 2>/dev/null && pwd)
TEST=$LIBR/tests/${N}_duel_net_browser_t.js; APP=$LIBR/apps/rudolf-$N/www
[ -f "$TEST" ] || { echo "SKIP: no rudolfos-library checkout with Rifthelm's (Ember Reach's) network duels (0.5.2)"; exit 0; }
GID=$(sed -n "s/^const NET = {proto: [0-9]*, game: '\([a-z0-9-]*\)'.*/\1/p" $APP/net.js); [ -n "$GID" ] || GID=ember-reach   # the game's network id
T=$(mktemp -d /tmp/duelgame62.XXXXXX); trap 'rm -rf "$T"' EXIT
. $SYS/../systools/hardflags.sh 2>/dev/null
gcc -O2 $HARD -o $T/rudolf-duel $SYS/rudolf-duel.c || { echo "FAIL: rudolf-duel does not build"; exit 1; }
VER=$(sed -n "s/^const BUILD = {name: '[^']*', version: '\([^']*\)'};/\1/p" $APP/play.js)
LINE="const lan = spawn('node', [path.join(TOP, 'tools/duel-relay/relay.mjs'), '--port', String(LAN), '--host', '127.0.0.1', '--lan', 'HANDUE'], {stdio: 'ignore'});"
grep -qF "$LINE" $TEST || { echo "FAIL: the Library's test no longer starts its LAN relay as this test expects (update duelgame62_t.sh)"; exit 1; }
# (as root, rudolf-duel refuses to run unless told it is a test)
NEW="const lan = spawn('$T/rudolf-duel', ['serve', '--port', String(LAN), '--code', 'HANDUE', '--v', '$VER', '--game', '$GID', '--name', 'test', '--addr', '127.0.0.1', '--wait', '600'], {stdio: ['ignore', 'ignore', 'inherit'], env: Object.assign({RD_TEST_ROOT: '1'}, process.env)});"
python3 - "$TEST" "$T/t.js" "$LINE" "$NEW" "$LIBR" <<'PY'
import sys
src, out, line, new, top = sys.argv[1:6]
s = open(src).read().replace(line, new).replace("TOP = path.join(__dirname, '..')", "TOP = " + repr(top)).replace("require('./", "require('" + top + "/tests/")   # (what it takes from beside it: notices.js)
open(out, 'w').write(s)
PY
o=$(cd $T && node t.js 8860 2>&1); echo "$o" | grep -E '^(PASS|FAIL)'
echo "$o" | grep -q '^FAIL' && { echo "FAIL: Rifthelm's duels through rudolf-duel"; exit 1; }
echo "$o" | grep -q '^PASS 18\. LAN' || { echo "FAIL: the LAN step did not run: $(echo "$o" | grep -m1 Error)"; exit 1; }
echo "$o" | tail -1
