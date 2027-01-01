#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 3; the numbers: docs/latency-1.6.5.md): the native desktop makes its wallpaper, its apps' pictures and its icons again only when they are other ones.
# This tree's rudolf-native and the same source built with -DAGAIN_EACH (all of it made anew at every change of any setting, as before) with the stand-in rudolfd under Xvfb:
#   - the screen is the same, point for point, after each of a row of changes: colours, patterns, drawn backgrounds light and dark, a picture of one's own and how it fits, another picture,
#     one that comes late or takes another's place at the same address, none, the accent colour, the display scaling, an app's new picture, an icon more;
#   - while a program saves something every second, or the theme is switched: how often the wallpaper was made, and how long the drawing thread was away from the keys and clicks (loophold.c).
#   sh again165_t.sh        AGAIN165_KEEP=DIR: the pictures; AGAIN165_OUT=FILE: the numbers; AGAIN165_OLD=RUDOLF-NATIVE: compared with that one instead (main's). Port 8676, display :99.
# Needs Xvfb, xdotool, imagemagick, node, python3 with PIL and numpy, gcc, WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/again165.XXXXXX) || exit 1; PORT=${AGAIN165_PORT:-8676}; DSP=${AGAIN165_DSP:-:99}; W=1920; H=1080; NP=; RDP=; XV=
K=${AGAIN165_KEEP:-$T/keep}; mkdir -p $K; OUT=${AGAIN165_OUT:-$T/out}; : > $OUT; trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -shared -fPIC -o $T/loophold.so $HERE/fixtures/loophold.c -ldl || { echo "FAIL loophold builds"; exit 1; }
for b in now each; do gcc -O2 -Wall -Werror -Wno-misleading-indentation -Wno-deprecated-declarations $([ $b = each ] && echo -DAGAIN_EACH) $AGAIN165_CFLAGS -o $T/$b $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build $b"; exit 1; }; done
[ -z "$AGAIN165_OLD" ] || cp "$AGAIN165_OLD" $T/each
# pictures of one's own: three of a camera's kind (soft, with grain), of another shape than the screen, so how they fit shows
python3 - $T <<'P' || exit 1
import sys, numpy as np
from PIL import Image
r = np.random.default_rng(7)
for k in 'abc':
    im = np.asarray(Image.fromarray(r.integers(0, 255, (9, 16, 3)).astype('uint8')).resize((1600, 1200), 3)).astype(int) + r.integers(-9, 9, (1200, 1600, 1))
    Image.fromarray(im.clip(0, 255).astype('uint8')).save('%s/%s.jpg' % (sys.argv[1], k), quality=90)
P
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/gamemode-off; echo '{}' > $D/cells.json
# set 'JSON' [WALLPAPER THERE]: the account's settings, with these over the first ones
set_() { python3 -I -c "
import json,sys; o={'s':{'bs':'solid','b1':'#6699bb','b2':'#224466','tb':'bottom','accent':'#2563eb','h24':True,'df':'ymd','dm':'light','trs':'none','trm':'none','scale':100},'pins':['notepad'],'notes':2,'wallpaper':sys.argv[2]=='1','sys':{'sson':False,'ssmin':1,'lockss':True,'lockmin':0}}
o['s'].update(json.loads(sys.argv[1])); print(json.dumps(o))" "$1" "${2:-0}" > $D/settings.new; mv $D/settings.new $D/settings.json; }
saved() { touch $D/settings.json; }   # (a program saved something of its own: "gen" goes up, the settings are the same)
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
export LIBGL_ALWAYS_SOFTWARE=1 DISPLAY=$DSP; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
CAT=$D/apps.uAnnA1b2.json
# the catalogue changed as a page gives it anew: ED is Python, c the catalogue
cat_() { python3 -I -c "
import json,sys; p=sys.argv[1]; c=json.load(open(p)); c['dt']=c.get('dt',0)+1000
$1
json.dump(c,open(p+'.new','w'))" $CAT && mv $CAT.new $CAT; }
go() {   # BUILD
	[ -z "$NP" ] || { kill $NP; wait $NP 2>/dev/null; }; BLD=$1; unlink $D/state 2>/dev/null; cp $T/a.jpg $D/wall.jpg; set_ '{}'
	[ ! -f $T/cat.json ] || cp $T/cat.json $CAT
	(cd $D && HOME=$D LD_PRELOAD=$T/loophold.so LOOPHOLD=$T/$1.hold RUDOLF_NATIVE_STATE=$D/state exec $T/$1 --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!
	w8 pwfield 400; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 300; w8 "[ -s $CAT ]" 200; w8 '! grep -q "^toast " $D/state' 200; nap 8
	[ -f $T/cat.json ] || cp $CAT $T/cat.json; xdotool mousemove 1900 5
	HL=$T/$1.hold.$(pgrep -P $NP -x $1 || echo $NP); [ -s $HL ] || HL=$(ls -S $T/$1.hold.* | head -1); }
shot() { nap ${2:-4.5}; import -silent -window root "$K/$BLD-$1.png"; }   # (the desktop looks every 3 s)
made() { st made | cut -d' ' -f1; }; used() { st made | cut -d' ' -f2; }
held() { tail -n +$((L0 + 1)) $HL | awk '{print $2}' | sort -rn | awk '{s += $1; if (NR == 1) m = $1; if (NR == 4) q = $1} END {printf "%d %d %d", s, m + .5, q + .5}'; }
# (ms in all, the longest, the fourth longest. What is made anew at each look comes 7 times in 20 s; a shared machine holds any program up now and then, once or twice, for 20 to 45 ms: seen with both builds)
since() { L0=$(wc -l < $HL); }

pics() {
	shot solid; set_ '{"b1":"#aa3355"}'; shot colour; set_ '{"bs":"checker"}'; shot checker; set_ '{"bs":"gradient","accent":"#16a34a"}'; shot gradient
	set_ '{"dyn":"alpine"}'; shot drawn; set_ '{"dyn":"alpine","dm":"dark"}'; shot drawndark; set_ '{"dyn":"alpine","scale":125}'; shot scale; set_ '{"dyn":"lake","dm":"dark","rmotion":true}'; shot lights; set_ '{"dyn":"lake","dm":"dark","rmotion":true,"accent":"#dc2626"}'; shot lights2
	set_ '{"wpimg":"p1"}' 0; shot late0; set_ '{"wpimg":"p1"}' 1; shot late1
	set_ '{"wpimg":"p1","wpfit":"center","b1":"#112233"}' 1; shot centre; set_ '{"wpimg":"p1","wpfit":"tile","scale":150}' 1; shot tile
	cp $T/b.jpg $D/wall.jpg; set_ '{"wpimg":"p2"}' 1; shot another; cp $T/c.jpg $D/wall.jpg; saved; shot inplace
	set_ '{"wpimg":"p2","tb":"top"}' 1; shot top; set_ '{"wpimg":"p2","wpfit":"stretch","scale":90}' 1; shot stretch; set_ '{}'; shot none
	set_ '{"b1":"#446688"}'; cat_ "k=[k for k in c['icons']]; c['icons'][k[0]],c['icons'][k[1]],c['icons'][k[2]]=c['icons'][k[1]],c['icons'][k[2]],c['icons'][k[0]]"; saved; shot pictures
	cat_ "d=dict(c['desk'][1]); d.update(n='One more',cell='One more'); c['desk'].append(d)"; saved; shot more; cat_ "c['desk'].pop(); c['desk'].pop(0)"; saved; shot fewer; }
for b in now each; do go $b; pics
	# ---- what it costs
	cp $T/a.jpg $D/wall.jpg; for k in solid drawn own; do case $k in solid) j='{}'; w=0;; drawn) j='{"dyn":"alpine"}'; w=0;; own) j='{"wpimg":"p9"}'; w=1;; esac
		set_ "$j" $w; nap 7; m=$(made); u=$(used); since; i=0; while [ $i -lt 20 ]; do saved; nap 1; i=$((i+1)); done; nap 3.5; h=$(held); eval "${b}_$k='$h $(($(made) - m)) $(($(used) - u))'"
		echo "$b, $k: a program saves something each second, 20 s: the drawing thread away $h ms (in all, the longest, the fourth longest); the wallpaper made $(($(made) - m)) times, a catalogue used $(($(used) - u))" | tee -a $OUT; done
	[ $b = each ] || { printf '{"lsync":250,"desktop/apps":250,"desktop/wallpaper":250}' > $D/slow.new; mv $D/slow.new $D/slow.json; nap 1; since; i=0; while [ $i -lt 12 ]; do saved; nap 1; i=$((i+1)); done; nap 3.5; late=$(held); printf '{}' > $D/slow.json
		echo "$b, own: the same for 12 s, rudolfd's answers 250 ms late: away $late ms" | tee -a $OUT; }
done
cat > $T/off.py <<'P'
import sys, numpy as np
from PIL import Image
a, b = (np.asarray(Image.open(f).convert('RGB')).astype(int) for f in sys.argv[1:3]); h = a.shape[0] - 90   # (not the taskbar, below or at the top: its clock)
d = np.abs(a[90:h] - b[90:h]).max(axis=2); y, x = np.nonzero(d); print(len(x), int(d.max()), (int(x.min()), int(y.min()), int(x.max()), int(y.max())) if len(x) else '')
P
P='solid colour checker gradient drawn drawndark scale lights lights2 late0 late1 centre tile another inplace top stretch none pictures more fewer'
bad=; for p in $P; do o=$(python3 $T/off.py $K/now-$p.png $K/each-$p.png); [ "${o%% *}" = 0 ] || bad="$bad $p: $o;"; done; ok "the same points as with everything made anew, after each of 21 changes" "$([ -z "$bad" ] && echo 1)" "$bad"
bad=; q=; for p in $P; do [ -z "$q" ] || { o=$(python3 $T/off.py $K/now-$p.png $K/now-$q.png); [ "${o%% *}" -gt 300 ] || bad="$bad $q to $p: $o;"; }; q=$p; done; ok "...and each of them was a change to see" "$([ -z "$bad" ] && echo 1)" "$bad"
x=; for k in solid drawn own; do eval "v=\$now_$k"; set -- $v; [ "$4" = 0 ] && [ "$5" = 0 ] || x="$x $k: $v;"; done; ok "a program that saves something of its own: the wallpaper and the catalogue are left as they are" "$([ -z "$x" ] && echo 1)" "$x"
x=; for k in drawn own; do eval "v=\$now_$k; e=\$each_$k"; set -- $v $e; [ $(($3 * 2)) -lt $8 ] && [ $(($1 * 3)) -lt $6 ] || x="$x $k: $v, before $e;"; done; ok "...and the drawing thread is away less than half as long at a time (the fourth longest), less than a third in all (now $now_drawn; $now_own; before $each_drawn; $each_own)" "$([ -z "$x" ] && echo 1)" "$x"
ok "...nor does it wait when rudolfd takes 250 ms to say what the catalogue, the picture and the icons' workspaces are ($late ms)" "$(set -- $late; [ $2 -lt 100 ] && echo 1)" "$late"
echo "$((N - R))/$N"; exit $R
