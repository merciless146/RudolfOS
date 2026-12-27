# start native desktop signed in: . nat.sh DSP PORT  (D, NP, RDP, XV)
R=$(git rev-parse --show-toplevel); S=${S:?}; F=$R/iso/qt/host/fixtures
D=$S/d$PORT; rm -rf $D; mkdir -p $D
node $F/deskls.js $D/ls.json $D/keys.json; PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false}' > $D/settings.json
python3 $F/native_rd.py $PORT $D > $D/rd.log 2>&1 & RDP=$!
if [ -z "$NOX" ]; then Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; fi
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
z() { timeout $1 tail -f /dev/null; }
w8 'xdotool getmouselocation >/dev/null 2>&1' 40; python3 $F/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state LD_PRELOAD=$PRE exec ${BIN:-$S/rudolf-native} --size=${SZ:-1280x800} --draw=soft --base=http://127.0.0.1:$PORT > $D/native.log 2>&1) & NP=$!
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
w8 pwfield 160; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin calc" $D/state' 80 && echo signed in
z 2
