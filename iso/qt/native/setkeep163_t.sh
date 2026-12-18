#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-04 19:21 CST: in the native Settings, System Settings' time zone applied, and the account's
# saved settings became that one value: the background, the picture, the dark mode and the rest all gone, the desktop drawn with its
# defaults). The native Settings (rudolf-settings) against a stand-in rudolfd that holds the account's settings (a background of its
# own, a time zone, dark mode) and, when told, cannot give them (HTTP 500, or a value that is not an object); 24-hour ticked and Apply
# pressed for real (xdotool) on System Settings, and confirmed:
#   1. the settings read: Apply saves them all back, only 24-hour changed (the background, the time zone, dark mode kept)
#   2. the settings could not be read (500): nothing saved, and the footer says so (not "Settings applied.")
#   3. the value read is not an object (the page's storage damaged): the same
#   4. the account has no settings yet (none under its key): the last settings (bd95set) taken, as the page does, and saved
#   5, 6. (1.6.4, docs/plan-1.6.4.md Part 22) Personalize, the same program started as rudolf-personalize: Night light ticked and Apply
#      pressed on its Night light page saves the account's settings back with it on, the rest kept; and saves nothing when they could not be read
# Needs Xvfb, xdotool, python3, gcc and GTK 3's headers.   sh setkeep163_t.sh [RUDOLF-SETTINGS]   (port 8619, display :87)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/setkeep163.XXXXXX); PORT=${SETKEEP_PORT:-8619}; DSP=${SETKEEP_DSP:-:87}; PIDS=""
trap 'for p in $PIDS; do kill $p 2>/dev/null; done; [ -n "$KEEP" ] || rm -rf $T' EXIT
for c in Xvfb xdotool python3; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
BIN=$1; if [ -z "$BIN" ]; then BIN=$T/rudolf-settings; (cd $HERE/../.. && sh sys/ui/build.sh $T/ui $BIN settings) >$T/cc 2>&1 || { tail -20 $T/cc; echo "FAIL build"; exit 1; }; fi
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
cat > $T/rd.py <<'P'
import http.server, json, sys, os, urllib.parse
T, port = sys.argv[1], int(sys.argv[2])
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def j(self, o, code=200):
        b = json.dumps(o).encode(); self.send_response(code); self.send_header('content-type', 'application/json'); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == '/':
            b = b'<html><script type="application/json" id="rudolfd-boot">{"token":"tok"}</script></html>'; self.send_response(200); self.send_header('content-length', str(len(b))); self.end_headers(); return self.wfile.write(b)
        if self.headers.get('X-Rudolf-Token') != 'tok': return self.j({'ok': False}, 403)
        if u.path == '/api/desktop/session': return self.j({'id': 'u1', 'n': 'ann', 'r': 'admin'})
        if u.path == '/api/lsync':
            mode = open(T + '/mode').read().strip(); k = q.get('key', [''])[0]
            with open(T + '/gets', 'a') as f: f.write(k + '\n')
            if mode == 'fail': return self.j({'ok': False, 'error': 'busy'}, 500)
            ls = json.load(open(T + '/ls.json'))
            if mode == 'bad' and k == 'bd95set:u1': return self.j({'ok': True, 'gen': 1, 'v': '{"bg":"#123456",'})
            v = ls.get(k); return self.j({'ok': True, 'gen': 1, 'v': v})
        return self.j({'ok': True})
    def do_POST(self):
        n = int(self.headers.get('content-length', 0)); b = self.rfile.read(n).decode()
        if self.headers.get('X-Rudolf-Token') != 'tok': return self.j({'ok': False}, 403)
        if self.path.startswith('/api/lsync'):
            with open(T + '/posts', 'a') as f: f.write(b + '\n')
        return self.j({'ok': True})
http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
P
SET='{"bg":"#123456","wpname":"Pagoda","dm":"dark","tz":"America/Chicago","h24":false,"accent":"#16a34a"}'
python3 -c "import json,sys; json.dump({'bd95set:u1': sys.argv[1], 'bd95set': json.dumps({'bg':'#654321','tz':'Europe/Paris'})}, open('$T/ls.json','w'))" "$SET"
echo ok > $T/mode
python3 -I $T/rd.py $T $PORT & PIDS="$PIDS $!"
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & PIDS="$PIDS $!"
w8 'python3 -c "import socket;socket.create_connection((\"127.0.0.1\",$PORT),1)" 2>/dev/null && DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1' 50
export DISPLAY=$DSP RUI_BASE=http://127.0.0.1:$PORT LC_ALL=C.UTF-8 NO_AT_BRIDGE=1 TZ=UTC RUDOLF_SET_WWW=$HERE/../../www
rect() { awk -v n="$1" '$1=="rect"&&$2==n{print int($3+$5/2), int($4+$6/2); exit}' $T/state 2>/dev/null; }
click() { xy=$(rect "$1"); [ -n "$xy" ] && xdotool mousemove $xy click 1 && timeout 0.6 tail -f /dev/null; }
ln -sfn "$(cd "$(dirname "$BIN")" && pwd)/$(basename "$BIN")" $T/rudolf-personalize   # (Personalize: the same program by that name, as the release links it)
run() {   # run MODE [PROGRAM PAGE BOX]: System Settings opened, 24-hour ticked, Apply pressed (or PROGRAM at PAGE, BOX ticked)
	echo $1 > $T/mode; rm -f $T/posts $T/state $T/gets; P=${2:-$BIN}; PG=${3:-sys}; BX=${4:-h24}
	RUDOLF_SET_STATE=$T/state $P $PG > $T/set.log 2>&1 & S=$!; PIDS="$PIDS $S"
	w8 '[ -n "$(rect $BX)" ] && [ -n "$(rect apply)" ] && grep -q "^page $PG" $T/state' 75; timeout 1 tail -f /dev/null
	click $BX; click apply; w8 "grep -q '^rect dialog' $T/state" 25; xdotool key Return; timeout 1.5 tail -f /dev/null   # (Apply asks first: Confirm, its default)
	FOOT=$(grep '^act footer' $T/state | tail -1); kill $S 2>/dev/null; wait $S 2>/dev/null
	POST=$(cat $T/posts 2>/dev/null); }
saved() { echo "$POST" | python3 -c 'import json,sys
l=[x for x in sys.stdin.read().split("\n") if x.strip()]
if not l: print("none"); sys.exit()
o=json.loads(l[-1])["set"]; print(json.dumps(json.loads(o.get("bd95set:u1","{}")), sort_keys=True))'; }
run ok; s=$(saved)
ok "1. read: Apply saves the account's settings back with 24-hour on, the rest kept (its background, picture, dark mode, time zone)" "$(echo "$s" | python3 -c 'import json,sys; o=json.loads(sys.stdin.read()); print(1 if o.get("h24") is True and o.get("bg")=="#123456" and o.get("wpname")=="Pagoda" and o.get("dm")=="dark" and o.get("tz")=="America/Chicago" and o.get("accent")=="#16a34a" else 0)' 2>&1)" "$s / $FOOT / $(tail -3 $T/set.log)"
run fail
ok "2. the settings could not be read (rudolfd answered 500): nothing saved, and the footer says so" "$([ -z "$POST" ] && echo "$FOOT" | grep -q 'refused' && grep -q 'could not be read (HTTP 500' $T/set.log && echo 1)" "posts: $POST / $FOOT / $(tail -3 $T/set.log)"
run bad
ok "3. the value read is not an object (damaged): nothing saved, the footer says so" "$([ -z "$POST" ] && echo "$FOOT" | grep -q 'refused' && grep -q 'not an object this reader takes' $T/set.log && echo 1)" "posts: $POST / $FOOT / $(tail -3 $T/set.log)"
python3 -c "import json; json.dump({'bd95set': json.dumps({'bg':'#654321','tz':'Europe/Paris'})}, open('$T/ls.json','w'))"
run ok; s=$(saved)
ok "4. the account has no settings of its own yet: the last settings taken (as the page does) and saved with 24-hour on" "$(echo "$s" | python3 -c 'import json,sys; o=json.loads(sys.stdin.read()); print(1 if o.get("h24") is True and o.get("bg")=="#654321" and o.get("tz")=="Europe/Paris" else 0)' 2>&1)" "$s / $FOOT"
python3 -c "import json,sys; json.dump({'bd95set:u1': sys.argv[1], 'bd95set': json.dumps({'bg':'#654321','tz':'Europe/Paris'})}, open('$T/ls.json','w'))" "$SET"
run ok $T/rudolf-personalize night nl; s=$(saved)
ok "5. Personalize (rudolf-personalize) › Night light: Apply saves the account's settings back with night light on, the rest kept (its background, picture, dark mode, time zone)" "$(echo "$s" | python3 -c 'import json,sys; o=json.loads(sys.stdin.read()); print(1 if o.get("nl") is True and o.get("bg")=="#123456" and o.get("wpname")=="Pagoda" and o.get("dm")=="dark" and o.get("tz")=="America/Chicago" else 0)' 2>/dev/null)" "$s / $FOOT"
run fail $T/rudolf-personalize night nl
ok "6. ...the settings could not be read (500): Personalize saves nothing, and its footer says so" "$([ -z "$POST" ] && echo "$FOOT" | grep -q 'refused' && grep -q 'could not be read (HTTP 500' $T/set.log && echo 1)" "posts: $POST / $FOOT / $(tail -3 $T/set.log)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
