#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 1): the input delay on the native desktop, measured, and the measure itself checked (docs/latency-1.6.5.md
# has the numbers). Under Xvfb (no graphics card), with the stand-in rudolfd: a click on an icon, a key in Notepad, the Start menu by its
# button and by the Super key, a key in its search, a window dragged (the window at its new place; the desktop behind it drawn again).
# Each is timed from outside (fixtures/latprobe.c: XTest, then the screen read until it changes) and by rudolf-native itself
# (RUDOLF_NATIVE_LAT), and the two must agree. Also: nothing typed on the sign-in or the lock screen is counted.
#   sh lag165_t.sh [RUDOLF-NATIVE]     LAG165_N=20 LAG165_ROUNDS=5  LAG165_OUT=lag165-host.json  LAG165_W=1920 LAG165_H=1080
# LAG165_OUTSIDE=1: from outside alone, the readout never turned on: one build against another, one from before 1.6.5 too, on equal terms
# (the readout, on, can cost up to about 1 ms itself; the tests' state file is written in both, since only the readout holds it back)
# LAG165_LOADS="cpu build game" (LAG165_TURNS=6, LAG165_NICE="-5 -10"): instead, letters, the Start menu and drags while the computer is busy, the system as it is and with the desktop
# at a higher priority (Part 6, item 6) in turns (fixtures/loadcases.py; root, for the priorities).
# ...and with LAG165_COMP=1 LAG165_RT="rr": all of the desktop at -5 as the session starts it, and beside that the compositor alone real-time (round robin, 1) in turns;
# "-10": at -10 instead; "rr+x": the X server real-time too, to see where the time goes (never meant for a release)
# LAG165_COMP=1: with the desktop's compositor on (Part 6, item 2); LAG165_VBL=59.94: on a screen that is refreshed so often (Xorg's dummy driver with fixtures/vbldrv.c;
# root, xserver-xorg-dev), as a graphics card's is; Xvfb's X server only makes a refresh up. The compositor's own count goes to LAG165_OUT.comp
# Needs Xvfb, xdotool, node, python3, gcc, libxtst-dev and WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/lag165.XXXXXX); PORT=${LAG165_PORT:-8652}; DSP=${LAG165_DSP:-:92}; W=${LAG165_W:-1920}; H=${LAG165_H:-1080}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null || { echo "SKIP: needs Xvfb and xdotool"; exit 0; }
OUT=${LAG165_OUT:-$PWD/lag165-host.json}; BIN=$1; NP=; RDP=; XV=
AGF=/proc/sys/kernel/sched_autogroup_enabled; AG0=; trap 'kill $NP $RDP $XV 2>/dev/null; [ -n "$AG0" ] && echo $AG0 > $AGF; rm -rf $T' EXIT
# (Rudolf OS's kernel shares the processors among programs, not among sessions first: this one the same meanwhile, from before the desktop starts)
[ -n "$LAG165_LOADS" ] && [ "$(cat $AGF 2>/dev/null)" = 1 ] && [ -w $AGF ] && { AG0=1; echo 0 > $AGF; }
gcc -O2 -Wall -Wextra -Werror -o $T/latprobe $HERE/fixtures/latprobe.c -lXtst -lXext -lX11 || { echo "FAIL latprobe builds"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"'"${LAG165_COMP:+,\"compos\":true}"'},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false}' > $D/settings.json
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
if [ -n "$LAG165_VBL" ]; then
	mkdir -p $T/m/drivers; gcc -O2 -fPIC -shared $(pkg-config --cflags xorg-server) -o $T/m/drivers/dummy_drv.so $HERE/fixtures/vbldrv.c || { echo "FAIL vbldrv builds"; exit 1; }
	printf 'Section "Files"\n ModulePath "%s,/usr/lib/xorg/modules"\nEndSection\nSection "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Modes "%s"\n  Virtual %s\n EndSubSection\nEndSection\n' $T/m ${W}x${H} "$W $H" > $T/xorg.conf
	VBL_HZ=$LAG165_VBL VBL_LOG=$OUT.vbl Xorg $DSP -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!
else Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; fi
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 'xdotool getmouselocation >/dev/null 2>&1' 40; python3 $HERE/fixtures/xkeys.py --hold $DSP
LATF=$D/lat; [ -n "$LAG165_OUTSIDE" ] && LATF=
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_LAT=$LATF exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; R=1; fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
total() { awk -v k=$1 '$1 == k {print $3}' $D/lat 2>/dev/null | grep . || echo 0; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
w8 pwfield 160; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin calc" $D/state' 80; ok "1. signed in on the native desktop" "$([ "$(st user)" = Ann ] && echo 1)" "$(head -5 $D/state; tail -3 $T/native.log)"
timeout 2 tail -f /dev/null; [ -n "$LAG165_OUTSIDE" ] || ok "2. the keys typed on the sign-in screen are not timed, nor counted" "$([ "$(total key)" = 0 ] && echo 1)" "$(cat $D/lat 2>/dev/null)"
cat > $T/run.py <<'PY'
import json, os, subprocess, sys, time
sys.path.insert(0, sys.argv[1]); import lagcases as L
D, probe, out, N, R = sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), int(sys.argv[6]); part = sys.argv[7]; rows = json.load(open(out))['cases'] if part == 'rest' else []
def lat():
    time.sleep(.7)
    try: return open(D + '/lat').read()
    except OSError: return ''
open(D + '/lat.hold', 'w').close(); st = open(D + '/state').read(); P = L.places(st); m0 = os.stat(D + '/state').st_mtime_ns
rows += L.run(L.first(P) if part == 'first' else L.rest(P), lambda a: subprocess.run(probe + ' ' + a, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout, lat, N, R)
held = os.stat(D + '/state').st_mtime_ns == m0; os.remove(D + '/lat.hold')
json.dump({'where': f"Xvfb {P['w']}x{P['h']}x24, no graphics card, {os.cpu_count()} processors", 'held': held, 'cases': rows}, open(out, 'w'), indent=1)
if part == 'rest': print(L.table(rows))
PY
go() { python3 $T/run.py $HERE/fixtures $D $T/latprobe "$OUT" ${LAG165_N:-20} ${LAG165_ROUNDS:-5} $1; }
go first
xdotool mousemove $(( $(st "dicon 0 0" | cut -d' ' -f1) + 42 )) $(( $(st "dicon 0 0" | cut -d' ' -f2) + 30 )) click --repeat 2 --delay 80 1
w8 'grep -q "^app notepad .* Notepad$" $D/state && [ "$(st wopen)" = 0 ]' 80; timeout 4 tail -f /dev/null
ok "3. Notepad is open" "$(grep -q '^client .* app=notepad' $D/state && echo 1)" "$(grep '^app\|^client\|^dicon' $D/state)"
if [ -n "$LAG165_LOADS" ]; then
	[ -z "$LAG165_COMP" ] || w8 '[ "$(st compositor)" = "1 ok" ]' 80 || { echo "FAIL the compositor is not on: $(st compositor)"; exit 1; }
	gcc -O2 -Wall -Wextra -Werror -o $T/load165 $HERE/fixtures/load165.c || { echo "FAIL load165 builds"; exit 1; }
	[ -z "$LAG165_RT" ] || gcc -O2 -o $T/compprobe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite || { echo "FAIL compprobe builds"; exit 1; }
	python3 - $HERE/fixtures $D/state $T "$OUT" "$XV" "$(pgrep -P $NP -x rudolf-native || echo $NP)" <<'PY'
import json, os, subprocess, sys
sys.path.insert(0, sys.argv[1]); import lagcases as L, loadcases as B
T, out, xv, nat = sys.argv[3:7]; P = L.places(open(sys.argv[2]).read())
sh = lambda c: subprocess.run(['sh', '-c', c], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout
probe = lambda a: sh(f'{T}/load165 first {T}/latprobe --nap 1 {a}')
def under(p): return [p] + [q for k in sh(f'pgrep -P {p}').split() for q in under(k)]
desk = ' '.join([xv] + under(nat))   # (the X server, the desktop, its pages and its compositor: what desktop-first puts first)
ways = [('as it is', '', '')] + [(f'at {n}', f'{T}/load165 prio {n} {desk}', f'{T}/load165 prio 0 {desk}') for n in os.environ.get('LAG165_NICE', '-5').split()]
if os.environ.get('LAG165_RT'):   # (all of them at -5 in every way, as the session starts them; the compositor alone given more)
    c = [p for p in under(nat) if open(f'/proc/{p}/comm').read() == 'rudolf-comp\n']
    if len(c) != 1 or subprocess.run(['chrt', '--version'], stdout=subprocess.DEVNULL).returncode: sys.exit(f'FAIL no compositor, or no chrt: {c}')
    c = c[0]; sh(f'{T}/load165 prio -5 {desk}'); w = {'-10': (f'{T}/load165 prio -10 {c}', f'{T}/load165 prio -5 {c}'), 'rr': (f'chrt -R -r -p 1 {c}; chrt -p {c}', f'chrt -o -p 0 {c}; {T}/load165 prio -5 {c}'),
        'rr+x': (f'chrt -R -r -p 1 {c}; chrt -R -r -p 1 {xv}', f'chrt -o -p 0 {c}; chrt -o -p 0 {xv}; {T}/load165 prio -5 {c} {xv}')}
    ways = [('all at -5', '', '')] + [({'-10': 'comp. -10', 'rr': 'comp. RR 1', 'rr+x': 'and X RR 1'}[k], *w[k]) for k in os.environ['LAG165_RT'].split()]
N = 2 * os.cpu_count(); LD = {'idle': '', 'cpu': f'{T}/load165 burn FILE {N}', 'build': f'{T}/load165 build FILE {N}', 'game': f'{T}/load165 game FILE', 'pages': f'nice -n -5 {T}/load165 burn FILE {N}'}   # (pages: the desktop's own pages and helpers, which have its priority)
loads = os.environ['LAG165_LOADS'].split(); turns = int(os.environ.get('LAG165_TURNS', '2'))
print(B.HEAD); r = B.run(P, probe, sh, ways, [(k, LD[k], f'pkill -f "{T}/load165 [bg]"') for k in loads], T, lambda s: print(s, flush=True), os.environ.get('LAG165_N', '15'), os.environ.get('LAG165_ROUNDS', '2'), turns)
B.summary(r)
# the compositor's own count while a window draws itself 400 times a second (a video, a game in a window): pictures a second, and those a refresh late
if os.environ.get('LAG165_RT') and turns:
    import re, time
    def count(): m = re.match(r'paints (\d+) .* missed (\d+)', open(sys.argv[2] + '.comp').read()); return int(m[1]), int(m[2]), time.time()
    S = {}; print(f"\nmoving pictures, 10 s each: {'load':6} {'way':12} | pictures a second, the turns | a refresh late, the turns | done a second")
    for k in loads:
        f = f'{T}/still-{k}'
        if LD[k]: sh(f'(setsid {LD[k].replace("FILE", f)} >/dev/null 2>&1 </dev/null &) ; sleep 3')
        for t in range(turns):
            for name, on, off in (ways if t % 2 == 0 else ways[::-1]):
                if on: sh(on)
                b = subprocess.Popen([T + '/compprobe', 'busy', '1300', '300', '400', '300', '400', '13'], stdout=subprocess.DEVNULL); time.sleep(1.5); c = lambda: int((sh(f'{T}/load165 count {f} 2>/dev/null') or '0').split()[0]) if LD[k] else 0
                a, d0 = count(), c(); time.sleep(10); z, d1 = count(), c(); b.wait(); S.setdefault((k, name), []).append((round((z[0] - a[0]) / (z[2] - a[2]), 1), z[1] - a[1], round((d1 - d0) / (z[2] - a[2]), 1)))
                if off: sh(off)
        if LD[k]: sh(f'pkill -f "{T}/load165 [bg]"')
    for (k, name), v in S.items(): print(f"{'':28}{k:6} {name:12} | {' '.join(f'{x[0]:5.1f}' for x in v)} | {' '.join(f'{x[1]:4d}' for x in v)} | {' '.join(f'{x[2]:7.1f}' for x in v)}")
    r += [{'load': k, 'way': n, 'moving': v} for (k, n), v in S.items()]
json.dump(r, open(out, 'w'), indent=1)
PY
	r=$?; [ -z "$LAG165_COMP" ] || { ok "the compositor ran all the while" "$([ "$(st compositor)" = "1 ok" ] && echo 1)" "$(st compositor) $(tail -3 $T/native.log)"; cat $D/state.comp; r=$((r + R)); }; exit $r
fi
go rest
J() { python3 -c "import json,sys;o=json.load(open('$OUT'));r=o['cases'];print($1)"; }
ok "4. every input was seen on the screen (7 cases, none missed more than once in twenty)" "$(J "int(len(r)==7 and all(d['n'] and d['missed']*20<=d['n'] for d in r))")" "$(J "[(d['name'],d['n'],d['missed'],d.get('error')) for d in r]")"
ok "5. the numbers are steady: each case's rounds within 4 ms or a quarter of each other" "$(J "int(all(d['n'] and d['spread_ms']<=max(4,d['first_ms']['p50']/4) for d in r))")" "$(J "[(d['name'],d['round_p50']) for d in r]")"
if [ -z "$LAG165_OUTSIDE" ]; then
	ok "6. the desktop's own file for the tests was not written while anything was timed" "$(J "int(o['held'])")"
	# (the Start menu's own figure ends at its first frame, the opening animation's, which shows nothing yet; behind a dragged window the desktop is drawn a frame later)
	ok "7. rudolf-native's own figures agree with what is seen from outside, within 5 ms (icon, Notepad, search, drag)" "$(J "int(all('inside' in d and abs(d['inside']['p50']-d['first_ms']['p50'])<=5 for d in r if d['name'] in ('click-icon','key-app','key-search','drag')))")" "$(J "[(d['name'],d['first_ms']['p50'],d.get('inside')) for d in r]")"
	ok "8. ...and the Start menu's, by its button and by the Super key, are there and no longer than outside's" "$(J "int(all('inside' in d and 0<d['inside']['p50']<=d['first_ms']['p50']+1 for d in r if d['name'][:4]=='menu'))")" "$(J "[(d['name'],d['first_ms']['p50'],d.get('inside')) for d in r]")"
	xdotool mousemove 900 700; k0=$(total key); xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 40; w8 pwfield 40; timeout 1 tail -f /dev/null; k0=$(total key)
	xdotool type --delay 40 'wrong'; xdotool key Return; timeout 2 tail -f /dev/null
	ok "9. the keys typed on the lock screen are not timed, nor counted" "$([ "$(st locked)" = 1 ] && [ -n "$(st signmsg)" ] && [ "$(total key)" = "$k0" ] && echo 1)" "locked=$(st locked) msg=$(st signmsg) $k0 -> $(total key)"
fi
[ -z "$LAG165_COMP" ] || { ok "10. the compositor ran all the while" "$([ "$(st compositor)" = "1 ok" ] && echo 1)" "$(st compositor) $(tail -3 $T/native.log)"; cat $D/state.comp | tee "$OUT.comp"; }
echo "numbers: $OUT"; exit $R
