#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 15, item 1): the compositor's measure, its prototype (fixtures/compproto.c) checked under Xvfb
# before its numbers are believed: it paints the screen from the windows' pictures (each window's own colour where it shows), a
# window's change reaches the screen, under Present and under the 60 Hz timer; a full-screen window on top is left unredirected and
# drawn straight; a second compositor is refused without a crash; when it ends the windows are on the screen again, never black;
# nothing is painted while nothing changes; at most one paint per refresh; five maximized windows inside the 60 MB budget, counted
# and as the X server's own memory grew. Then the numbers: each load (idle, scroll, video, type) without and with the compositor,
# written to comp164-host.json (COMP164_OUT=FILE) and printed. Xvfb is a computer without a graphics card, as QEMU's is; the
# owner's Vivobook and ThinkPad are item 1's real measure.  GPL-2.0-or-later.
#   sh comp164_t.sh          (Xvfb, the X extensions' static libraries: libxcomposite-dev libxdamage-dev libxfixes-dev
#                             libxpresent-dev libxrender-dev libx11-dev)
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/comp164.XXXXXX)
XPIDS=""
cleanup() { for p in $XPIDS; do kill "$p" 2>/dev/null; done; rm -rf "$T"; }
trap cleanup EXIT
CC=${CC:-gcc}; OUT=${COMP164_OUT:-$PWD/comp164-host.json}
R=0; ok() { echo "PASS $1"; }; no() { echo "FAIL $1${2:+ - $2}"; R=1; }
LIBS="-lXpresent -lXcomposite -lXdamage -lXfixes -lXrender -lXext -lX11 -lxcb -lXau -lXdmcp"
# (static: the same program is put into a release in QEMU, whose libraries are its own)
$CC -O2 -Wall -Wno-misleading-indentation -static -o $T/compproto "$HERE/fixtures/compproto.c" $LIBS 2>$T/cc
[ -x $T/compproto ] && ok "0. the prototype builds (static)" || { cat $T/cc; no "0. the prototype builds"; exit 1; }
P=$T/compproto
# an X display of our own: the first free number from 86 up (never one that is in use)
xstart() {
	n=86; while [ -e /tmp/.X11-unix/X$n ] || [ -e /tmp/.X$n-lock ]; do n=$((n + 1)); done
	Xvfb :$n -screen 0 1920x1080x24 -nolisten tcp >$T/xvfb$n.log 2>&1 & XP=$!; XPIDS="$XPIDS $XP"
	i=0; while [ ! -e /tmp/.X11-unix/X$n ] && [ $i -lt 100 ]; do timeout 0.1 tail -f /dev/null; i=$((i + 1)); done
	DISPLAY=:$n; export DISPLAY
}
xstop() { kill $XP 2>/dev/null; wait $XP 2>/dev/null; XPIDS=$(echo "$XPIDS" | sed "s/ $XP\b//"); }
holdwait() { i=0; while [ ! -e "$1" ] && [ $i -lt 200 ]; do timeout 0.1 tail -f /dev/null; i=$((i + 1)); done; }
# the five spawned windows (as compproto places them): a point of each that no later one covers, and its colour
PTS="1738,928 1547,828 1357,728 1166,629 976,529"; COLS="c03030 30a040 3050c0 c0a020 9030b0"

xstart
# ---- 1. without a compositor: the windows' colours where they show (what the compositor must give back)
$P --comp off --spawn 5 --secs 3 --hold $T/h0 --name base >$T/base.json & CP=$!; holdwait $T/h0
got=$($P --probe $PTS); rm -f $T/h0; wait $CP
[ "$got" = "$COLS" ] && ok "1. without a compositor: each window's colour where it shows ($got)" || no "1. without a compositor: each window's colour" "$got"

# ---- 2. with it (Present): the screen painted from the windows' pictures, a window's change on the screen
for mode in present timer; do
	[ $mode = timer ] && export COMPPROTO_NO_PRESENT=1
	$P --comp on --spawn 5 --secs 2 --change --hold $T/h1 --name $mode >$T/$mode.json & CP=$!; holdwait $T/h1
	got=$($P --probe $PTS); chg=$($P --probe 30,30 230,30); rm -f $T/h1; wait $CP; unset COMPPROTO_NO_PRESENT
	paced=$(python3 -c "import json;print(json.load(open('$T/$mode.json'))['paced_by'])" 2>/dev/null)
	[ "$got" = "$COLS" ] && [ "$paced" = $mode ] && ok "2. composited ($mode): each window's colour where it shows" || no "2. composited ($mode)" "$got paced=$paced $(cat $T/$mode.json)"
	# (window 0 at 20,20 had 200x200 of its top left repainted light grey half way through: on the screen; just past it, not)
	[ "$chg" = "f0f0f0 c03030" ] && ok "3. composited ($mode): a window's change reached the screen" || no "3. composited ($mode): a window's change" "$chg"
done

# ---- 4. a full-screen window on top: unredirected, drawn straight (the overlay out of its way)
$P --comp on --spawn 2 --fullscreen --secs 2 --hold $T/h2 --name fs >$T/fs.json & CP=$!; holdwait $T/h2
got=$($P --probe 960,540 10,10); rm -f $T/h2; wait $CP
python3 -c "import json,sys;d=json.load(open('$T/fs.json'));sys.exit(0 if d['unredirected_fullscreen'] else 1)" && [ "$got" = "204060 204060" ] \
	&& ok "4. a full-screen window on top: left unredirected, on the screen ($got)" || no "4. a full-screen window unredirected" "$got $(cat $T/fs.json)"

# ---- 5. a second compositor refused, the first unharmed; 6. when it ends, the windows on the screen again
$P --comp off --spawn 1 --secs 30 --hold $T/app --name app >/dev/null & AP=$!; holdwait $T/app
$P --comp on --secs 3 --name first >$T/first.json & CP=$!; timeout 1 tail -f /dev/null
$P --comp on --secs 1 --name second >$T/second.json; rc=$?
mid=$($P --probe 1738,927); wait $CP; rcf=$?
[ $rc = 3 ] && grep -q '"comp":"refused"' $T/second.json && [ $rcf = 0 ] && [ "$mid" = c03030 ] \
	&& ok "5. a second compositor refused (exit 3, no crash), the first still painting" || no "5. a second compositor refused" "rc=$rc first=$rcf mid=$mid $(cat $T/second.json)"
after=$($P --probe 1738,927 960,540); rm -f $T/app; wait $AP
[ "$after" = "c03030 c03030" ] && ok "6. when the compositor ends: the window on the screen again, nothing black ($after)" || no "6. after the compositor ends" "$after"
xstop

# ---- 7. the numbers: each load without and with, on a fresh X server each time (its memory from its start)
: >$T/all.jsonl
for load in idle scroll video type; do
	for c in off on; do
		xstart; $P --comp $c --load $load --spawn 5 --secs ${COMP164_SECS:-6} --xpid $XP --name "$c-$load" >>$T/all.jsonl; xstop
	done
done
xstart; $P --comp on --load idle --spawn 5 --maxed --secs 3 --xpid $XP --name on-maxed >>$T/all.jsonl; xstop
python3 - $T/all.jsonl "$OUT" <<'PY'
import json, sys
rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
json.dump({'where': 'Xvfb 1920x1080x24 (no graphics card)', 'phases': rows}, open(sys.argv[2], 'w'), indent=1)
print(f"{'phase':12} {'paced':8} {'fps':>5} {'frame p50/p95 ms':>17} {'latency p50/p95 ms':>19} {'self %':>6} {'X %':>5} {'pixmaps+back MB':>15} {'X RSS +MB':>9}")
for d in rows:
    print(f"{d['name']:12} {d['paced_by']:8} {d['fps']:5.1f} {d['frame_ms_p50']:8.2f}/{d['frame_ms_p95']:<8.2f} {d['latency_ms_p50']:9.2f}/{d['latency_ms_p95']:<9.2f} {d['self_cpu_pct']:6.2f} {d['x_cpu_pct']:5.1f} "
          f"{d['pixmaps_peak_mb'] + d['backbuffer_mb']:15.1f} {d['x_rss_mb_peak'] - d['x_rss_mb_start']:9.1f}")
PY
J() { python3 -c "import json,sys;r={d['name']:d for d in map(json.loads,open('$T/all.jsonl'))};print($1)"; }
[ "$(J "int(r['on-idle']['frames'] <= 2 and r['on-idle']['self_cpu_pct'] < 2)")" = 1 ] \
	&& ok "7. nothing painted while nothing changes ($(J "r['on-idle']['frames']") frame(s), $(J "r['on-idle']['self_cpu_pct']") % of a processor)" || no "7. idle" "$(J "r['on-idle']")"
[ "$(J "int(r['on-scroll']['fps'] <= 61 and r['on-scroll']['fps'] >= 40 and r['on-video']['fps'] >= 25)")" = 1 ] \
	&& ok "8. at most one paint per refresh (scroll $(J "r['on-scroll']['fps']") fps, video $(J "r['on-video']['fps']") fps)" || no "8. paced" "$(J "(r['on-scroll']['fps'], r['on-video']['fps'])")"
[ "$(J "int(r['on-maxed']['pixmaps_peak_mb'] + r['on-maxed']['backbuffer_mb'] <= 60 and r['on-maxed']['x_rss_mb_peak'] - r['on-maxed']['x_rss_mb_start'] <= 60)")" = 1 ] \
	&& ok "9. five maximized windows: $(J "round(r['on-maxed']['pixmaps_peak_mb'] + r['on-maxed']['backbuffer_mb'], 1)") MB counted, the X server $(J "round(r['on-maxed']['x_rss_mb_peak'] - r['on-maxed']['x_rss_mb_start'], 1)") MB more: inside the 60 MB budget" \
	|| no "9. memory budget" "$(J "r['on-maxed']")"
[ "$(J "int(0 < r['on-type']['latency_n'] and r['on-type']['latency_ms_p95'] < 50)")" = 1 ] \
	&& ok "10. a letter drawn reaches the screen: $(J "r['on-type']['latency_ms_p50']") ms (p50) with the compositor, $(J "r['off-type']['latency_ms_p50']") ms without" || no "10. latency" "$(J "r['on-type']")"
echo "numbers: $OUT"
exit $R
