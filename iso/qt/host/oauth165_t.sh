#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): the shared sign-in to Google, Microsoft and Dropbox, against stand-ins only (fixtures/oauthserver.py).
# The whole chain as a computer has it: rudolfd's own requests (fixtures/fxdriveapi.c: oauth...), rudolf-rootd with its confinement ON, the accounts
# helper (the keeper), a RELEASE build of rudolf-oauth as its own user (961), the real rudolf-portal on real gnome-keyring-daemons, an account each.
# In mount, network and process namespaces of its own: the services' real names lead to the stand-in on its own port 443, whose authority is the test's, and
# 127.0.0.1:905 is this test's alone. curl stands for the browser; OA_WEB=1: only the three engines instead (part W). Ann an administrator (1001), Bob (1002).
# Part M takes each protection out of rudolf-oauth or the keeper and shows that its check then fails.
# Needs root, gcc, node, python3, openssl, curl, gnome-keyring, dbus, libglib2.0-dev, zlib1g-dev.   sh oauth165_t.sh   (OA_ONLY=1: without part M)
# OA_WEB=1 (or mut: the engines' own protection taken out): needs Xvfb, WebKitGTK's headers, python3-cryptography and Chromium (CHROME; Playwright's by default) too.
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in node gcc pkg-config python3 openssl setpriv su curl ip gnome-keyring-daemon dbus-daemon; do command -v $t >/dev/null || { echo "FAIL: needs $t"; exit 1; }; done
[ -z "$OA_INNER" ] && exec env OA_INNER=1 unshare -m -n -p -f --kill-child --mount-proc sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/oauth165.XXXXXX); chmod 0711 $T
N=0; F=0; CT=8641; PIDS=
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1500)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
nap() { timeout "$1" tail -f /dev/null; }
unset HTTPS_PROXY HTTP_PROXY https_proxy http_proxy ALL_PROXY NO_PROXY no_proxy
ip link set lo up; { ip link add rudolf0 type dummy 2>/dev/null || ip link add rudolf0 type veth peer name rudolf1; } && ip addr add 10.90.5.1/24 dev rudolf0 && ip link set rudolf0 up   # (an address besides lo's: without one GLib and Chromium take the computer to be offline)
. $HERE/../../systools/hardflags.sh
LISTS=$(python3 $HERE/../../systools/confinepure.py 2>&1; python3 $HERE/../../systools/winapi.py 2>&1)

# ---- the places
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mkdir -p /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log /persist/etc; touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group; cp /etc/shadow $T/shadow 2>/dev/null || : > $T/shadow
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::$T/h/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; echo "acct$u:*:19000:0:99999:7:::" >> $T/shadow; done; chmod 600 $T/shadow
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group; mount --bind $T/shadow /etc/shadow
printf '127.0.0.1 localhost accounts.google.com oauth2.googleapis.com login.microsoftonline.com www.dropbox.com api.dropboxapi.com evil.example\n' > $T/hosts; mount --bind $T/hosts /etc/hosts
(cd $T && openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 2 -subj "/CN=Rudolf test authority" && openssl req -newkey rsa:2048 -nodes -keyout srv.key -out srv.csr -subj "/CN=stand-in" \
 && printf 'subjectAltName=DNS:accounts.google.com,DNS:oauth2.googleapis.com,DNS:login.microsoftonline.com,DNS:www.dropbox.com,DNS:api.dropboxapi.com\n' > ext && openssl x509 -req -in srv.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out srv.crt -days 2 -extfile ext \
 && openssl req -x509 -newkey rsa:2048 -nodes -keyout self.key -out self.crt -days 2 -subj "/CN=stand-in" -addext "$(cat ext)") >$T/ssl.log 2>&1 || { cat $T/ssl.log; echo "FAIL openssl"; exit 1; }
[ -e /etc/ssl/certs/ca-certificates.crt ] || { echo "FAIL no ca-certificates"; exit 1; }
chmod 644 $T/ca.crt; mount --bind $T/ca.crt /etc/ssl/certs/ca-certificates.crt
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map

# (the sources, where every user of this test can read them)
mkdir -p $T/iso/sys $T/iso/qt/host; [ -z "$OA_WEB" ] || cp -r $HERE/../../shell $HERE/../../systools $T/iso/ && [ -z "$OA_WEB" ] || cp -r $HERE/../fp $T/iso/qt/; cp $SYSD/*.c $SYSD/*.h $SYSD/*.inc $T/iso/sys/; cp -r $SYSD/root $T/iso/sys/root; cp -r $HERE/fixtures $T/iso/qt/host/fixtures; mkdir $T/tools; cp $HERE/../../systools/hardcheck.py $T/tools/
# ---- the programs
mkdir -p $T/root $T/srv; R=$T/accounts
printf '# a comment\ngoogle test-google-id.apps.example test-google-notsecret\nmicrosoft 00000000-1111-2222-3333-444444444444\ndropbox testdropboxkey\n' > $T/clients; echo on > $T/confine
conf() { printf 'RR_TEST_HOMEROOT=%s\nRR_TEST_DIR=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_OAUTH=%s\nRR_TEST_OAUTH_CLIENTS=%s\nRR_TEST_CONFINE_FILE=%s\nRR_TEST_OAUTH_LOG=%s\nRR_TEST_OAUTH_OFFER=%s\nRR_TEST_LAUNCHD=/nonexistent\n' $R $T/root $T/map $T/health ${1:-$T/rudolf-oauth} ${2:-$T/clients} $T/confine $T/oauth.log "${OFFER-files mail}" > $T/rr.conf; }
conf; CF="-O1 -w -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
gcc -O2 $HARD -Wall -Wextra -o $T/rudolf-oauth $T/iso/sys/rudolf-oauth.c -ldl -lpthread 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolf-oauth)"; exit 1; }
[ -s $T/cc ] && { cat $T/cc; echo "FAIL a warning in rudolf-oauth"; F=1; }
python3 $T/tools/hardcheck.py $T/rudolf-oauth > $T/hc 2>&1; ok "0. rudolf-oauth is built hardened, as a release builds it" "$(hs "$(cat $T/hc)" 'hardened (' && echo 1)" "$(cat $T/hc)"
gcc $CF -DAU_PORTAL="\"$T/rp\"" -o $T/root/accounts $T/iso/sys/rudolf-accounts.c -lz && gcc $CF -o $T/rootd $T/iso/sys/rudolf-rootd.c && gcc -O1 -w -DOAUTH_OFFER='"files mail"' -DRD_ROOT_DIR="\"$T/root\"" -DAU_PORTAL="\"$T/rp\"" -o $T/t $T/iso/qt/host/fixtures/fxdriveapi.c -lz \
 && gcc -O1 -w -o $T/rp $T/iso/sys/rudolf-portal.c $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto && gcc -O1 -Wall -o $T/prog $T/iso/qt/host/fixtures/oauthprog.c || { echo "FAIL build"; exit 1; }
chmod 700 $T/root/accounts; chmod 755 $T/rudolf-oauth $T/rp

# ---- the accounts: their folders, session buses and keyrings
mkdir -p /run/user $T/h; chmod 711 $T/h
for x in $A:1001 $B:1002; do d=$R/${x%%:*}; u=${x##*:}; mkdir -p $d $T/h/acct$u /run/user/$u; chown $u:$u $d /run/user/$u; chmod 700 $d /run/user/$u; mount --bind $d $T/h/acct$u
	cat > $T/bus$u.conf <<EOC
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><keep_umask/><listen>unix:path=/run/user/$u/bus</listen><auth>EXTERNAL</auth>
<policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOC
	chmod 644 $T/bus$u.conf; printf 'HOME=%s\nXDG_RUNTIME_DIR=/run/user/%s\nDBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/%s/bus\n' $T/h/acct$u $u $u > $T/env.$u
	setpriv --reuid $u --regid $u --clear-groups env -i PATH=$PATH dbus-daemon --config-file=$T/bus$u.conf --nofork --nopidfile > $T/bus$u.log 2>&1 & PIDS="$PIDS $!"
done
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups env -i PATH=$PATH HOME=$T/h/acct$u XDG_RUNTIME_DIR=/run/user/$u DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$u/bus "$@"; }
nap 0.5; for u in 1001 1002; do as $u sh $T/iso/sys/root/usr/lib/rudolf/keyring start > $T/kr$u.log 2>&1 & PIDS="$PIDS $!"; done
for u in 1001 1002; do for i in $(seq 80); do as $u $T/rp --keyring-all oauth >/dev/null 2>&1 && break; nap 0.25; done; done

# ---- the stand-in services
serve() { python3 $T/iso/qt/host/fixtures/oauthserver.py 443 $1 $2 $CT $T/srv > $T/srv.out 2>&1 & SP=$!; for i in $(seq 50); do grep -q ready $T/srv.out && return 0; nap 0.1; done; cat $T/srv.out; return 1; }
serve $T/srv.crt $T/srv.key || { echo "FAIL the stand-in did not start"; exit 1; }
ctl() { curl -s --noproxy '*' "http://127.0.0.1:$CT/$1"; }
mode() { ctl "mode?$1" >/dev/null; }

trap 'kill $SP $PIDS 2>/dev/null; nap 0.5; umount -l $T/h/acct1001 $T/h/acct1002 2>/dev/null; [ -n "$OA_KEEP" ] || rm -rf $T' EXIT   # (its own process namespace ends with it: nothing of it is left)
t() { FSU_MAP=$T/map $T/rootd $T/t $R $T/ls.json "$@" 2>>$T/err | tee -a $T/api.log; }
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session /run/rudolf/acct-session.env; nap 1.1; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session; [ "$1" = $A ] && cp $T/env.1001 /run/rudolf/acct-session.env || cp $T/env.1002 /run/rudolf/acct-session.env;; esac; }
jf() { echo "$1" | sed -n "s/.*\"$2\":\"\([^\"]*\)\".*/\1/p" | head -1; }
# a sign-in begun: O (the address), W (its number)
start() { SO=$(t "POST oauth/start?service=$1&use=${2:-files}"); O=$(jf "$SO" open); W=$(jf "$SO" wait); [ -n "$O" ] && [ -n "$W" ]; }
cu() { curl -s --noproxy '*' --cacert $T/ca.crt -m 20 "$@"; }
hd() { sed -n "s/^$1: //Ip" "$2" | tr -d '\r' | head -1; }
# the browser: from the address to the service and to the answer's address, which is left in CB; its cookie in CK
go() { cu -D $T/h0 -o /dev/null "$O"; CK=$(hd set-cookie $T/h0 | cut -d';' -f1); cu -b "$CK" -D $T/h1 -o /dev/null "$O/go"; L1=$(hd location $T/h1); cu -D $T/h2 -o $T/b2 "$L1"; CB=$(hd location $T/h2); CK=$(hd set-cookie $T/h1 | cut -d';' -f1); [ -n "$CB" ]; }
ans() { cu -b "$CK" -o $T/page -w '%{http_code}' "$@"; }
st() { for i in $(seq ${3:-100}); do WO=$(t "GET oauth/wait?wait=$W"); hs "$WO" "\"state\":\"$2\"" && return 0; [ "$2" = waiting ] || { hs "$WO" '"state":"waiting"' || hs "$WO" '"state":"ask"' || return 1; }; nap 0.1; done; return 1; }
over() { for i in $(seq 250); do flock -n /run/rudolf/oauth/.live true 2>/dev/null && return 0; nap 0.1; done; return 1; }
end() { t "POST oauth/cancel?wait=$W" >/dev/null; over; }
signin() { start $1 $2 && go && [ "$(ans "$CB")" = 200 ] && st $W ask && KO=$(t "POST oauth/keep?wait=$W") && over; }
kr() { as $1 $T/rp --keyring-all oauth 2>/dev/null; }
# a process list with every command line and environment, taken again and again while things happen
cat > $T/watch.py <<'X'
import glob, sys, time
seen = set(); out = open(sys.argv[1], 'ab')
while True:
    for p in glob.glob('/proc/[0-9]*'):
        for f in ('cmdline', 'environ'):
            try: b = open(p + '/' + f, 'rb').read()
            except OSError: continue
            if b and b not in seen: seen.add(b); out.write(b.replace(b'\0', b' ') + b'\n'); out.flush()
    time.sleep(0.01)
X
python3 $T/watch.py $T/procs & PIDS="$PIDS $!"

# ---- W. the engines, each with the three services: what Standard's and Native's Oracle use (the real shell's real tabs), Chromium as a window of its own
# (where Lite, and Standard without real tabs, open a website), and WebKitGTK (Lite's own engine). The stand-in shows a page whose button is pressed.
if [ -n "$OA_WEB" ]; then
	sess $A; CHROME=${CHROME:-$(node -e "console.log(require('playwright').chromium.executablePath())")}; X=":$((90 + $$ % 9))"; Xvfb $X -screen 0 1280x800x24 -nolisten tcp > $T/x.log 2>&1 & PIDS="$PIDS $!"; export DISPLAY=$X; nap 1
	gcc -O1 -w -o $T/wk $T/iso/qt/host/fixtures/oauthwebkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) || { echo "FAIL build (WebKitGTK)"; exit 1; }
	# (OA_WEB=mut: the same with the shells' oaTab and oa_tab taken out: then the password is read, so the check at the end does look)
	if [ $OA_WEB = mut ]; then sed -i 's/^function oaTab(t, url) {.*/function oaTab() {}/' $T/iso/shell/shell.js; sed -i 's/^static void oa_set(tab \*t, int on)$/static void oa_set(tab *t, int on) { (void)t; (void)on; }\nstatic void __attribute__((unused)) oa_set_out(tab *t, int on)/' $T/iso/sys/rudolf-webkit.c; fi
	gcc -O1 -w -o $T/rwk $T/iso/sys/rudolf-webkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) || { echo "FAIL build (rudolf-webkit)"; exit 1; }
	mkdir -p $T/web $T/lite $T/wh; python3 $T/iso/qt/host/fixtures/oauthlite.py $T/rwk $T/lite > $T/lite.log 2>&1 & PIDS="$PIDS $!"; node $T/iso/qt/host/fixtures/oauthshell.js $T $T/web "$CHROME" > $T/shell.log 2>&1 & PIDS="$PIDS $!"; for i in $(seq 300); do [ -e $T/web/up ] && break; nap 0.2; done
	for i in $(seq 100); do [ -e $T/lite/up ] && break; nap 0.2; done; e_lite() { echo "$O" > $T/lite/open.x; mv $T/lite/open.x $T/lite/open; }
	e_tab() { echo "$O" > $T/web/open.x; mv $T/web/open.x $T/web/open; }
	e_win() { HOME=$T/wh timeout 40 "$CHROME" --no-sandbox --user-data-dir=$T/wh/$1 --ignore-certificate-errors --no-first-run --disable-gpu "$O" >/dev/null 2>&1 & BP=$!; }
	e_wk() { HOME=$T/wh WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 timeout 40 dbus-run-session -- $T/wk "$O" "http://$([ $1 = google ] && echo 127.0.0.1 || echo localhost):905/signin/$1" 30 > $T/wk.$1 2>&1 & BP=$!; }
	if [ $OA_WEB = mut ]; then for e in tab:web lite:lite; do mode google=page; start google; e_${e%%:*}; st $W ask 300; end; o=$(cat $T/${e#*:}/ev 2>/dev/null); ok "M. without the shell's look at where the tab is (${e%%:*}): the password typed at the service is read" "$(hs "$o" 'typed-at-the-service' && echo 1)" "$o $WO"; done
		touch $T/web/stop $T/lite/stop; nap 1; echo "$((N - F))/$N passed"; [ $F = 0 ]; exit; fi
	for e in tab:"Oracle's real tabs (Standard, Native)" win:"a window of Chromium's (Lite; Standard without real tabs)" wk:"WebKitGTK" lite:"Lite's real tabs (rudolf-webkit)"; do for s in google microsoft dropbox; do
		mode "$s=page"; BP=; start $s; e_${e%%:*} $s; st $W ask 300; o=$WO; t "POST oauth/keep?wait=$W" >/dev/null; hs "$o" ask || end; over; o2=$(t "GET oauth"); [ -z "$BP" ] || { kill $BP 2>/dev/null; wait $BP 2>/dev/null; }
		ok "W. ${e#*:}, $s: the whole sign-in" "$(hs "$o" '"name":"ann@example.org"' && hs "$o2" "\"service\":\"$s\"" && echo 1)" "$o $(ctl log | tail -3) $(cat $T/wk.$s 2>/dev/null) $(tail -5 $T/shell.log $T/web/chrome.log 2>/dev/null)"
		for i in $(echo "$o2" | grep -o '"id":"[0-9a-f]\{16\}"' | cut -d'"' -f4); do t "POST oauth/remove?id=$i" >/dev/null; done; done; done
	# (Oracle's own password manager: nothing of a password typed at the service in a sign-in; the same form at the same site outside one is told, so the looking works)
	for e in tab:web:"the shell" lite:lite:"rudolf-webkit"; do D=${e#*:}; D=${D%%:*}; o=$(cat $T/$D/ev 2>/dev/null); O=https://accounts.google.com/pwpage; e_${e%%:*}; for i in $(seq 100); do grep -q pwsave $T/$D/ev 2>/dev/null && break; nap 0.1; done; o2=$(cat $T/$D/ev 2>/dev/null)
		ok "W. ${e##*:}: a password typed at the service during a sign-in is not read, so none is offered to be kept; in an ordinary tab it still is" "$([ -z "$o" ] && hs "$o2" '"ev":"pwsave"' && hs "$o2" 'typed-at-the-service' && echo 1)" "$o / $o2 $(tail -3 $T/$D/wk.log 2>/dev/null)"; done
	mode google=no; start google; e_tab; st $W failed 200; ok "W. said no to, in a real tab: said" "$(hs "$WO" '"why":"no"' && echo 1)" "$WO"; over
	x=$(ctl log | grep 'GET .*scope=' | grep -v 'ref=$'); ok "W. no engine tells the service where the person came from (no referrer)" "$([ -z "$x" ] && echo 1)" "$x"
	touch $T/web/stop $T/lite/stop; nap 1; echo "$((N - F))/$N passed"; [ $F = 0 ]; exit
fi

# ---- A. rudolf-oauth alone, confined
o=$(setpriv --reuid 961 --regid 961 --clear-groups $T/rudolf-oauth confine-test 2>&1)
ok "1. rudolf-oauth confines itself: no file but the name service's, TCP out to 443 and 53 only, no port opened, no local or raw socket, no program, no process, no signal, no executable memory" \
	"$(hs "$o" 'uid 961 groups 0' && hs "$o" 'open /etc/hosts: ALLOWED' && hs "$o" 'connect to port 80: Permission denied' && hs "$o" 'connect to rudolfd: Permission denied' && hs "$o" 'open a port: Permission denied' && [ "$(echo "$o" | grep -c ALLOWED)" = 1 ] && [ "$(echo "$o" | wc -l)" = 17 ] && echo 1)" "$o"
o=$($T/rudolf-oauth confine-test 2>&1; echo "rc $?"; $T/rudolf-oauth 2>&1; echo "rc $?"; setpriv --reuid 961 --regid 961 --clear-groups $T/rudolf-oauth renew 2>&1 </dev/null; echo "rc $?")
ok "2. ...never as root, and never without its keeper" "$(hs "$o" 'as root' && hs "$o" 'without its keeper' && [ "$(echo "$o" | grep -c 'rc 0')" = 0 ] && echo 1)" "$o"
o=$(setpriv --reuid 1001 --regid 1001 --clear-groups python3 -c "
import socket
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEPORT,1); s.bind(('127.0.0.1',905))" 2>&1 | tail -1)
ok "3. a program of the account cannot take the port the answer comes to (905)" "$(hs "$o" 'Permission denied' && echo 1)" "$o"

# ---- B. who may
sess ""; o=$(t "GET oauth" "POST oauth/start?service=google&use=files" "GET oauth/wait?wait=00112233445566778899aabbccddeeff" "POST oauth/keep?wait=00112233445566778899aabbccddeeff" "POST oauth/remove?id=0011223344556677")
ok "4. nobody signed in: nothing listed, nothing begun, kept or removed (403)" "$(hs "$o" '"who":"nobody","services":[],"signins":[]' && [ "$(echo "$o" | grep -c ' 403 ')" = 4 ] && echo 1)" "$o"
sess guest; o=$(t "GET oauth" "POST oauth/start?service=google&use=files" "POST oauth/cancel?wait=00112233445566778899aabbccddeeff"); ok "5. Guest: the same" "$(hs "$o" '"who":"guest"' && [ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && echo 1)" "$o"
o=$($T/root/accounts oauth-list 2>&1; $T/root/accounts oauth-open google files 2>&1); ok "6. ...the keeper refuses by itself too, whoever asks it" "$([ "$(echo "$o" | grep -c '^!nobody')" = 2 ] && echo 1)" "$o"
sess $A; conf "" $T/iso/sys/root/usr/share/rudolf/oauth-clients; o=$(t "GET oauth" "POST oauth/start?service=google&use=files"); conf
ok "7. as Rudolf OS is today (its own file of IDs, empty): no service is ready, and a sign-in says so (409 noid)" "$(hs "$o" '"id":"google","mail":true,"ready":false' && ! hs "$o" '"ready":true' && hs "$o" '"why":"noid"' && echo 1)" "$o"
o=$(t "GET oauth" "POST oauth/start?service=evil&use=files" "POST oauth/start?service=dropbox&use=mail" "POST oauth/start?service=google" "GET oauth/start?service=google&use=files" "POST oauth/wait?wait=x" "GET oauth/wait?wait=../../x" "POST oauth/token?id=1")
ok "8. what is not a request: another service, mail at Dropbox, no use (400); the wrong method (405); a number that is not one (400); a token asked for (404: there is no such request)" \
	"$([ "$(echo "$o" | grep -c ' 400 ')" = 4 ] && [ "$(echo "$o" | grep -c ' 405 ')" = 2 ] && [ "$(echo "$o" | grep -c ' 404 ')" = 1 ] && [ "$(echo "$o" | grep -o '"ready":true' | wc -l)" = 3 ] && echo 1)" "$o"

OFFER=; conf; o=$(t "GET oauth" "POST oauth/start?service=google&use=files"); OFFER=files; conf; o2=$(t "GET oauth" "POST oauth/start?service=google&use=mail"); unset OFFER; conf; o3=$(t "GET oauth?offer=1")
ok "8a. what nothing in Rudolf OS uses is not offered, and cannot be begun whoever asks (409 unused); as the source has it today that is everything" "$(hs "$o" '"offer":[]' && hs "$o" '"why":"unused"' && hs "$o2" '"offer":["files"]' && hs "$o2" '"why":"unused"' && hs "$o3" '{"ok":true,"offer":["files","mail"]}' && grep -q '^#define OAUTH_OFFER ""$' $T/iso/sys/rudolfd-oauth.inc && echo 1)" "$o $o2 $o3"
x=; n=0; for l in en es pt fr de ru zh ja ko xx; do o=$(t "POST oauth/start?service=google&use=files&lang=$l"); W=$(jf "$o" wait); cu -o $T/lg.$l http://127.0.0.1:905/; grep -q "<html lang=\"$([ $l = xx ] && echo en || echo $l)\">" $T/lg.$l || x="$x $l"; end; done; n=$(cat $T/lg.?? | sed 's/<!DOCTYPE/\n<!DOCTYPE/g' | sed 's/<html lang="..">//' | grep '<h1>' | sort -u | wc -l)
ok "8b. the pages it shows in the browser are in the desktop's language, each of the nine; another word for one: English" "$([ -z "$x" ] && [ $n = 9 ] && grep -q '<h1>Hier ist nichts</h1>' $T/lg.de && cmp -s $T/lg.en $T/lg.xx && echo 1)" "$x $n"

# ---- C. each service, whole
c=; for s in google:files microsoft:files dropbox:files google:mail microsoft:mail; do
	ctl clear >/dev/null; signin ${s%:*} ${s#*:}; r=$?; l=$(ctl log); hs "$l" refused && r=9
	[ $r = 0 ] && hs "$KO" '"ok":true' && hs "$WO" '"name":"ann@example.org"' || c="$c $s($r $SO $WO $KO $(echo "$l" | tail -5))"
	echo "$s: $(echo "$l" | tr '\n' ';')" >> $T/asked; done
ok "9. the whole sign-in with Google, Microsoft and Dropbox, for files and for mail: the address, the service, the answer, whose account it is, kept; the stand-ins refuse nothing" "$([ -z "$c" ] && echo 1)" "$c"
a=$(cat $T/asked); ok "10. each asks only for its own use's permissions; Microsoft is sent no secret, Google its own" \
	"$(hs "$(grep google:files $T/asked)" 'scope=openid email https://www.googleapis.com/auth/drive ' && ! grep files: $T/asked | grep -q 'IMAP\|mail.google' && ! grep mail: $T/asked | grep -q 'Files\.\|auth/drive' && ! grep microsoft $T/asked | grep -q client_secret && grep google $T/asked | grep -q client_secret && echo 1)" "$a"
o=$(t "GET oauth"); ok "11. the list: five sign-ins, their service, use and name, nothing else" "$([ "$(echo "$o" | grep -o '"state":"ok"' | wc -l)" = 5 ] && [ "$(echo "$o" | grep -o '"name":"ann@example.org"' | wc -l)" = 5 ] && echo 1)" "$o"
o=$(kr 1001); L=$T/h/acct1001/.local/share/keyrings/login.keyring
ok "12. kept in Ann's keyring, one entry each, sealed: nothing of a token, a name or the service's number to be read there, by her own programs either" \
	"$([ "$(echo "$o" | grep -c '^o1:[0-9a-f]\{16\}:')" = 5 ] && ! ctl issued | grep -qF -f - $L && ! hs "$o$(cat $L)" ann@ && ! hs "$(cat $L)" 987654321012 && grep -q 'Sign-in to Google (files)' $L && echo 1)" "$(echo "$o" | cut -c1-60)"
ok "13. the key that seals them is root's alone (0600), and File Explorer never shows its folder" "$([ "$(stat -c '%u %a %s' /persist/etc/rudolf/oauth.key)" = '0 600 32' ] && grep -q '^static const char \*const FSU_DENY.*PERSIST "/etc"' $T/iso/sys/rudolfd-fsuser.inc && echo 1)" "$(ls -la /persist/etc/rudolf)"

# ---- D. answers that are not the service's
start google; go; J="$CB"
bad() { r=$(ans "$@"); [ "$r" = 400 ] || [ "$r" = 404 ] || echo "$r: $*"; }
CODE=$(echo "$J" | sed 's/.*code=\([^&]*\).*/\1/'); STA=$(echo "$J" | sed 's/.*state=\([^&]*\).*/\1/'); G="http://127.0.0.1:905/signin/google"; I=iss=https%3A%2F%2Faccounts.google.com
x=$(bad "$G?code=$CODE&state=$(echo $STA | tr 0-9a-f 1-9a-f0)&$I"; bad "$G?code=$CODE&$I"; bad "$G?code=$CODE&state=$STA&state=$STA&$I"; bad "$G?code=$CODE&code=$CODE&state=$STA&$I"; bad "$G?code=&state=$STA&$I"; bad "$G?state=$STA&$I"
	bad "$G?code=$CODE&state=$STA"; bad "$G?code=$CODE&state=$STA&iss=https%3A%2F%2Fevil.example"; bad "http://127.0.0.1:905/signin/microsoft?code=$CODE&state=$STA"; bad -H 'Host: evil.example:905' "$J"; bad -H 'Host: localhost:905' "$J"
	bad -H 'Origin: https://evil.example' "$J"; bad -H 'Sec-Fetch-Mode: no-cors' "$J"; bad -X POST -d x=1 "$J"; bad "$G/x?code=$CODE&state=$STA&$I"; bad "$G?code=$CODE%00&state=$STA&$I"; r=$(cu -o $T/page2 -w '%{http_code}' "$J"); [ $r = 400 ] || echo "no cookie: $r")
o=$(t "GET oauth/wait?wait=$W"); ok "14. refused, and the sign-in goes on: a wrong, missing or doubled state, a doubled or empty code, Google's iss missing or another's, another service's path, another Host, an Origin, a request that is no navigation, POST, a zero byte, no cookie" "$([ -z "$x" ] && hs "$o" '"state":"waiting"' && echo 1)" "$x $o"
ok "15. ...and nothing of what was sent is in the answer; no script, no-store, no referrer, default-src 'none'" "$(cu -D $T/h3 -o $T/page3 "$G?code=%3Cscript%3Ezz&state=zz"; ! grep -q 'zz\|<script' $T/page3 && ! grep -qF "$CODE" $T/page $T/page2 && grep -qi "content-security-policy: default-src 'none'; style-src" $T/h3 && grep -qi 'cache-control: no-store' $T/h3 && grep -qi 'referrer-policy: no-referrer' $T/h3 && ! grep -qi access-control $T/h3 && echo 1)" "$(cat $T/h3)"
r=$(ans "$J"); r2=$(ans "$J"); st $W ask; ok "16. the right answer is taken once: a second time nobody is there, and the port is closed" "$([ $r = 200 ] && [ "$r2" = 000 ] && ! grep -qi ':0389 00000000:0000 0A' /proc/net/tcp && echo 1)" "$r $r2"
o=$(t "POST oauth/cancel?wait=$W"); over; o2=$(t "POST oauth/keep?wait=$W" "GET oauth/wait?wait=$W"); ok "17. 'Not me': given up, nothing kept; that number answers no more (410)" "$(hs "$o" '"ok":true' && hs "$o2" ' 410 ' && hs "$o2" cancelled && [ "$(kr 1001 | wc -l)" = 5 ] && echo 1)" "$o $o2"
start google; go; for i in $(seq 20); do ans "$G?code=x&state=y" >/dev/null; done; st $W failed; ok "18. twenty wrong answers end the sign-in" "$(hs "$WO" '"why":"wrong"' && over && echo 1)" "$WO"
start google; cu -o /dev/null "$O"; cu -o /dev/null "$O"; go; J=$CB; a=$(hd location $T/h1); rb=$(cu -b "$CK" -o /dev/null -D $T/h3 -w '%{http_code}' "$O/go"); l=$(hd location $T/h3); r=$(ans "$J"); st $W ask; end; x=$WO
start google; go; r2=$(cu -o $T/page -w '%{http_code}' "$O"); st $W failed; y=$WO; over; start google; cu -D $T/h4 -o /dev/null "$O"; go; r3=$(cu -b "$(hd set-cookie $T/h4 | cut -d';' -f1)" -o $T/page -w '%{http_code}' "$O/go"); st $W failed
ok "19. /begin is for one browser: loaded twice before (a real tab does), it is whole; gone back to, it leads on to the same; once a browser has it, another's asking (with a cookie from before, or none) spoils the sign-in and ends it" \
	"$([ $r = 200 ] && [ $rb = 302 ] && [ -n "$l" ] && [ "$l" = "$a" ] && hs "$x" ask && [ $r2$r3 = 400400 ] && hs "$y" '"why":"spoiled"' && hs "$WO" '"why":"spoiled"' && over && echo 1)" "$r $rb $r2 $r3 $x $y $WO"
start google; x=$(bad "http://127.0.0.1:905/begin/00112233445566778899aabbccddeeff"; bad "$O/go"; bad -b rudolf_signin=x "$O/go"; bad -H 'Sec-Fetch-Mode: no-cors' "$O"; bad -H 'Host: a.example' "$O"; bad "http://127.0.0.1:905/"; bad "http://127.0.0.1:905/favicon.ico"; bad "$G?code=x&state=")
ok "20. ...a guessed number, a page's picture of it, an answer before it began: refused" "$([ -z "$x" ] && go && hs "$CB" "$G?code=" && echo 1)" "$x"; end
h=$(cat $T/h0 $T/h1); ok "21. the address given to the browser: state and nonce (256 bits), S256, no referrer, the cookie HttpOnly and Lax; the verifier and the secret are not in it" "$(echo "$h" | grep -q 'state=[0-9a-f]\{64\}&code_challenge=[A-Za-z0-9_-]\{43\}&code_challenge_method=S256&nonce=[0-9a-f]\{64\}' && [ "$(echo "$h" | grep -ci '^set-cookie: rudolf_signin=[0-9a-f]\{64\}; Path=/\(signin\|begin/[0-9a-f]*\); HttpOnly; SameSite=Lax')" = 2 ] && ! hs "$h" notsecret && ! hs "$h" verifier && echo 1)" "$h"
start google; python3 - <<'X' > $T/slow
import socket, time
c = []
for i in range(12):
    s = socket.create_connection(('127.0.0.1', 905)); s.send(b'GET / HTTP/1.1\r\nHost: '); c.append(s)
s = socket.create_connection(('127.0.0.1', 905)); s.send(b'A' * 9000); s.settimeout(3)
try: print(s.recv(100)[:12])
except Exception as e: print(type(e).__name__)
time.sleep(0.2)
X
go; r=$(ans "$CB"); st $W ask; ok "22. connections that say nothing, and 9000 bytes that are no request, do not hold the sign-in up" "$([ "$r" = 200 ] && hs "$WO" ask && echo 1)" "$r $WO $(cat $T/slow)"; end

# ---- E. what the service says
why() { mode "$2"; start $1 $4; go; r=$(ans "$CB"); st $W ${5:-failed} 200; over; mode ""; hs "$WO" "\"why\":\"$3\"" || echo "$1 $2: $WO"; }
x=$(why google google=no no; why google google=serr service; why google google=partial partial; why google google=garbage proto; why google google=huge proto; why google google=deep proto; why google google=redirect service; why google google=down busy; why google google=drop noanswer
	why google google=badnonce who; why google google=badaud who; why google google=badiss who; why google google=oldid who; why google google=badname who; why google google=twice who; why microsoft microsoft=badtid who; why microsoft microsoft=norenew norenew)
ok "23. said no to; an error; a permission left out; an answer that is garbage, endless, a thousand deep, a redirect elsewhere, 503 or cut off; an id_token of another nonce, app, issuer, time, directory or name: each ends the sign-in with its reason, and keeps nothing" "$([ -z "$x" ] && [ "$(kr 1001 | wc -l)" = 5 ] && ! grep -q evil $T/srv/log && echo 1)" "$x"
kill $SP; wait $SP 2>/dev/null; o=
serve $T/self.crt $T/self.key; PO=$(ctl log | grep -c POST); start google; cu -D $T/h0 -o /dev/null "$O"; CK=$(hd set-cookie $T/h0 | cut -d";" -f1); cu -b "$CK" -D $T/h1 -o /dev/null "$O/go"; cu -k -D $T/h2 -o /dev/null "$(hd location $T/h1)"; CB=$(hd location $T/h2); ans "$CB" >/dev/null; st $W failed; over
ok "24. a service whose certificate this computer does not trust: nothing is sent to it (certificate)" "$(hs "$WO" '"why":"certificate"' && [ "$PO" = "$(ctl log | grep -c POST)" ] && echo 1)" "$WO"
kill $SP; wait $SP 2>/dev/null; serve $T/srv.crt $T/srv.key; start google; go; kill $SP; wait $SP 2>/dev/null; ans "$CB" >/dev/null; st $W failed; over; ok "25. the network lost in the middle: said (noanswer), nothing kept" "$(hs "$WO" '"why":"noanswer"' && [ "$(kr 1001 | wc -l)" = 5 ] && echo 1)" "$WO"
serve $T/srv.crt $T/srv.key

# ---- F. one at a time, another account, the end of a session
start google; o=$(t "POST oauth/start?service=dropbox&use=files"); ok "26. a second sign-in while one waits: told so (busy)" "$(hs "$o" '"why":"busy"' && echo 1)" "$o"
W1=$W; go; J=$CB; sess $B; o=$(t "GET oauth/wait?wait=$W1" "POST oauth/keep?wait=$W1"); over; r=$(ans "$J"); sess $A; o2=$(t "GET oauth/wait?wait=$W1")
ok "27. signed out and another account signed in: the sign-in ends, the late answer finds nobody, and its number is no good to Bob, nor to Ann's next session (403)" "$([ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && [ "$r" = 000 ] && hs "$o2" ' 403 ' && echo 1)" "$o $r $o2"
python3 -c "
import socket,time
s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); s.bind(('0.0.0.0',905)); s.listen(1); print('up',flush=True); time.sleep(3)" > $T/hold & nap 1; o=$(t "POST oauth/start?service=google&use=files"); wait $!
ok "28. the port taken (by a program of root's): said, nothing begun" "$(hs "$o" '"why":"port"' && echo 1)" "$o"
z=0; x=; for n in 1 2 3; do CB=; r=; start google && go; r=$(ans "$CB"); st $W ask && z=$((z+1)) || x="$x $n: $SO / $CB / $r / $WO"; end; done; ok "29. three sign-ins one right after the other: the port opens again at once" "$([ $z = 3 ] && echo 1)" "$z $x"
sess $B; o=$(t "GET oauth"); ok "30. Bob sees nothing of Ann's" "$(hs "$o" '"signins":[]' && echo 1)" "$o"
E1=$(kr 1001 | head -1); EID=$(echo "$E1" | cut -d: -f2); printf '%s\n' "$E1" | as 1002 $T/rp --keyring-store oauth-$EID stolen >/dev/null; o=$(t "GET oauth"); o2=$($T/prog $T/root/accounts $EID files 1002 T 2>&1)
ok "31. Ann's entry put into Bob's keyring does not open: listed as unreadable, no token from it; he can take it away" "$(hs "$o" "{\"id\":\"$EID\",\"state\":\"unreadable\"}" && hs "$o2" 'Eunreadable' && hs "$(t "POST oauth/remove?id=$EID")" '"ok":true' && [ -z "$(kr 1002)" ] && echo 1)" "$o $o2"
sess $A

# ---- G. tokens, for programs only
id() { t "GET oauth" | tr '{' '\n' | grep "\"service\":\"$1\",\"use\":\"$2\"" | sed 's/.*"id":"\([0-9a-f]*\)".*/\1/'; }
GF=$(id google files); GM=$(id google mail); MF=$(id microsoft files); MM=$(id microsoft mail); DF=$(id dropbox files)
o=$($T/prog $T/root/accounts $GF files 959 T T 2>&1); k1=$(echo "$o" | sed -n '1s/^A[0-9]* //p')
ok "32. a program root starts gets an access token over its own socket, and the same one while it lasts; never the renewal token" "$([ -n "$k1" ] && [ "$(echo "$o" | sed -n '2s/^A[0-9]* //p')" = "$k1" ] && [ "$(ctl "works?t=$k1")" = yes ] && ! hs "$o" gort && hs "$o" 'helper 0' && echo 1)" "$o"
o=$($T/prog $T/root/accounts $GM files 959 T; $T/prog $T/root/accounts $GF mail 959 T; $T/prog $T/root/accounts 0011223344556677 files 959 T); ok "33. a mail sign-in is not given for files, nor the other way, nor one there is not" "$([ "$(echo "$o" | grep -c '^Euse')" = 2 ] && hs "$o" Egone && echo 1)" "$o"
o=$($T/root/accounts oauth-give $GF files 2>&1; echo "rc $?"; python3 - $T/root/accounts $GF <<'X' 2>&1
import socket, subprocess, sys   # (what rudolf-rootd gives a helper: three descriptors, here sockets, and nothing above them)
a, b = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET); p = subprocess.run([sys.argv[1], 'oauth-give', sys.argv[2], 'files'], stdin=b, stdout=b, stderr=subprocess.PIPE); print(p.stderr, 'rc', p.returncode)
X
); ok "34. without a descriptor of its own (as rudolf-rootd starts a helper for rudolfd) nobody gets one" "$([ "$(echo "$o" | grep -c 'rc 2')" = 2 ] && ! hs "$o" 'at-' && echo 1)" "$o"
was=$(kr 1001 | grep ":$MF:"); o=$($T/prog $T/root/accounts $MF files 959 T); now=$(kr 1001 | grep ":$MF:"); o2=$($T/prog $T/root/accounts $MF files 959 T)
ok "35. Microsoft's new renewal token is kept in place of the old one, and works the next time" "$(hs "$o" 'A3599 at-' && [ "$was" != "$now" ] && [ -n "$now" ] && hs "$o2" 'A3599 at-' && echo 1)" "$o $o2"
ctl clear >/dev/null; mode life=200; o=$($T/prog $T/root/accounts $GF files 959 T T); n=$(ctl log | grep -c refresh_token); mode ""; ctl clear >/dev/null; o2=$($T/prog $T/root/accounts $GF files 959 T N 21 N); n2=$(ctl log | grep -c refresh_token)
ok "36. renewed five minutes early; a token the service refused is replaced (at most every 20 s)" "$([ $n = 2 ] && [ $n2 = 2 ] && [ "$(echo "$o2" | grep -c '^A')" = 3 ] && echo 1)" "$n $n2 $o $o2"
ctl clear >/dev/null; for i in 1 2 3 4; do $T/prog $T/root/accounts $MF files 959 T > $T/p$i & eval "Q$i=$!"; done; wait $Q1 $Q2 $Q3 $Q4; ok "37. four at once: one renewal at a time, each gets a token, the entry still opens" "$([ "$(cat $T/p1 $T/p2 $T/p3 $T/p4 | grep -c '^A3599 at-')" = 4 ] && hs "$($T/prog $T/root/accounts $MF files 959 T)" 'A3599' && echo 1)" "$(cat $T/p?)"
mode google=down; o=$($T/prog $T/root/accounts $GF files 959 T); mode google=drop; o="$o $($T/prog $T/root/accounts $GF files 959 T)"; mode ""; o2=$(t "GET oauth"); ok "38. the service down or not reached: said (busy, noanswer), nothing forgotten" "$(hs "$o" Ebusy && hs "$o" Enoanswer && ! hs "$o2" again && hs "$($T/prog $T/root/accounts $GF files 959 T)" A3599 && echo 1)" "$o $o2"
$T/prog $T/root/accounts $GF files 959 T 6 > $T/pg & Q=$!; nap 2; sess ""; nap 2; o=$(cat $T/pg); wait $Q; o=$(cat $T/pg); sess $A; ok "39. a sign-out ends the giving" "$(hs "$o" ENDED && hs "$o" 'helper 0' && echo 1)" "$o"
# the keyring gone while a new renewal token is to be kept (a full disk is the same to it): the access token is given all the same, the old one stays
mv $T/rp $T/rp.real; printf '#!/bin/sh\n[ "$1" = --keyring-store ] && exit 1\nexec %s "$@"\n' $T/rp.real > $T/rp; chmod 755 $T/rp; was=$(as 1001 $T/rp.real --keyring-lookup oauth-$MF); o=$($T/prog $T/root/accounts $MF files 959 T); mv $T/rp.real $T/rp; now=$(kr 1001 | grep ":$MF:"); o2=$($T/prog $T/root/accounts $MF files 959 T)
ok "40. a renewed sign-in that cannot be kept: the token is given, the one before it stays and works" "$(hs "$o" A3599 && [ "$was" = "$now" ] && hs "$o2" A3599 && echo 1)" "$o $o2"
start google; go; ans "$CB" >/dev/null; st $W ask; mv $T/rp $T/rp.real; printf '#!/bin/sh\n[ "$1" = --keyring-store ] && exit 1\nexec %s "$@"\n' $T/rp.real > $T/rp; chmod 755 $T/rp; o=$(t "POST oauth/keep?wait=$W"); mv $T/rp.real $T/rp; over; o2=$(t "GET oauth/wait?wait=$W")
ok "41. a sign-in that cannot be kept says so (keyring), never that it is connected" "$(hs "$o" '"why":"keyring"' && hs "$o2" '"state":"failed","why":"keyring"' && echo 1)" "$o $o2"

# ---- H. taken away
ctl clear >/dev/null; o=$(t "POST oauth/remove?id=$GF"); l=$(ctl log); o2=$($T/prog $T/root/accounts $GM mail 959 T)
ok "42. disconnected while the same Google account is connected for mail: only forgotten here, said (other), and the mail goes on" "$(hs "$o" '"back":"other"' && ! hs "$l" revoke && hs "$o2" A3599 && echo 1)" "$o $l $o2"
o=$(t "POST oauth/remove?id=$GM"); n=$(ctl 'live?s=google'); d=$(t "POST oauth/remove?id=$DF"); m=$(t "POST oauth/remove?id=$MF"); ok "43. the last of Google's: given back (none left there); Dropbox: given back; Microsoft: forgotten, and said that it has no address for it" \
	"$(hs "$o" '"back":"given"' && hs "$d" '"back":"given"' && [ "$(ctl 'live?s=dropbox')" = 0 ] && hs "$m" '"back":"noaddress"' && ctl log | grep -q 'POST google revoke' && ! kr 1001 | grep -q "$GM\|$GF\|$DF\|$MF" && [ "$(kr 1001 | wc -l)" = 1 ] && echo 1)" "$o $n $d $m"
signin dropbox; DF=$(id dropbox files); mode dropbox=down; o=$(t "POST oauth/remove?id=$DF" "POST oauth/remove?id=$DF"); mode ""; ok "44. the service not reached: forgotten here all the same, and said (unreached); a second time there is none (404)" "$(hs "$o" '"back":"unreached"' && hs "$o" '"why":"notfound"' && [ "$(kr 1001 | wc -l)" = 1 ] && echo 1)" "$o"
n=$(ctl 'live?s=google'); start google; go; ans "$CB" >/dev/null; st $W ask; n1=$(ctl 'live?s=google'); end; n2=$(ctl 'live?s=google'); ok "45. 'Not me' gives the permission back to the service" "$([ $n1 = $((n+1)) ] && [ $n2 = 0 ] && echo 1)" "$n $n1 $n2"
signin google files; start google mail; go; ans "$CB" >/dev/null; st $W ask; end; GF=$(id google files); ok "46. ...unless the same account is connected here already: that one goes on working" "$(hs "$($T/prog $T/root/accounts $GF files 959 T)" A3599 && echo 1)" "$(ctl log | tail -3)"
ctl kill >/dev/null; o=$($T/prog $T/root/accounts $GF files 959 T); o2=$(t "GET oauth"); o3=$($T/prog $T/root/accounts $GF files 959 T); ok "47. a service that has taken the permission back: again, said in the list, its token deleted, not asked for any more" "$(hs "$o" Eagain && hs "$o2" "\"id\":\"$GF\",\"service\":\"google\",\"use\":\"files\",\"name\":\"ann@example.org\",\"own\":false,\"state\":\"again\"" && hs "$o3" Eagain && echo 1)" "$o $o2"
signin google files; o=$(t "GET oauth"); ok "48. signed in again: the same entry, right again" "$(hs "$o" "\"id\":\"$GF\"" && ! hs "$o" again && [ "$(kr 1001 | grep -c ":$GF:")" = 1 ] && echo 1)" "$o"

# ---- the daemon itself, its confinement ON: the same requests over HTTP with its token, from its narrow processes, through rudolf-rootd
mkdir -p $T/cg /usr/share/rudolf/www; : > $T/cg/cgroup.procs; mount --bind $HERE/../../www /usr/share/rudolf/www
gcc -O1 -w -DOAUTH_OFFER='"files mail"' -DRD_ROOT_DIR="\"$T/root\"" -DAU_PORTAL="\"$T/rp\"" -o $T/rudolfd $T/iso/sys/rudolfd.c -lz || echo "FAIL build (rudolfd)"
RUDOLFD_CONFINE=on RUDOLFD_DESKTOP_CG=$T/cg $T/rootd $T/rudolfd > $T/rd.log 2>&1 & PIDS="$PIDS $!"; for i in $(seq 80); do curl -s --noproxy '*' -o /dev/null http://127.0.0.1:8080/favicon.png && break; nap 0.25; done
sess $A   # (rudolfd's start begins with nobody signed in)
TOK=$(curl -s --noproxy '*' http://127.0.0.1:8080/ | sed -n 's/.*token"*:"\([0-9a-f]*\)".*/\1/p' | head -1); api() { curl -s --noproxy '*' -m 40 -w ' %{http_code}\n' -X $1 ${3:--H X-Rudolf-Token:$TOK} "http://127.0.0.1:8080/api/$2" | tee -a $T/api.log; }
x=$(api GET oauth "-H X-a:b"); o=$(api POST "oauth/start?service=google&use=mail"); O=$(jf "$o" open); W=$(jf "$o" wait); go; ans "$CB" >/dev/null; for i in $(seq 100); do WO=$(api GET "oauth/wait?wait=$W"); hs "$WO" waiting || break; nap 0.1; done; o2=$(api POST "oauth/keep?wait=$W"); over; o3=$(api GET oauth)
ok "48b. the real rudolfd, confined: without its token refused; with it the whole sign-in, kept and listed" "$(hs "$x" ' 403' && [ -n "$TOK" ] && hs "$WO" '"state":"ask","name":"ann@example.org"' && hs "$o2" '{"ok":true} 200' && hs "$o3" '"service":"google","use":"mail"' && ! grep -q 'refused' $T/rd.log && echo 1)" "$x $o $WO $o2 $o3 $(tail -3 $T/rd.log)"

# ---- J. "Use my own ID": an ID the person registered with a service themselves (the stand-in's OWN)
OG=123456789012-own0own0own0.apps.googleusercontent.com; OM=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee; OD=ownkey0dropbox1; mkdir $T/typed; NOIDS=$T/iso/sys/root/usr/share/rudolf/oauth-clients
own() { printf '%s\n%s\n' "$2" "$3" > $T/typed/b; t "POST oauth/own?service=$1 <$T/typed/b"; }
forget() { : > $T/typed/none; t "POST oauth/own?service=$1 <$T/typed/none"; }
sv() { echo "$1" | grep -o "{\"id\":\"$2\",\"mail\"[^}]*}"; }   # (a service's line in the list)
for i in $(t "GET oauth" | grep -o '"id":"[0-9a-f]\{16\}"' | cut -d'"' -f4); do t "POST oauth/remove?id=$i" >/dev/null; done
x=; for w in ""  guest; do sess $w; o=$(own google $OG own-google-notsecret); hs "$o" ' 403 ' || x="$x $w: $o"; done; sess $A; o=$($T/root/accounts oauth-own evil </dev/null 2>&1; echo "rc $?"); o2=$(t "GET oauth/own?service=google" "POST oauth/own?service=evil")
ok "53. an ID of one's own is an account's alone: nobody and Guest refused (403), nothing kept; another service, or GET, is no request" "$([ -z "$x" ] && hs "$o" 'rc 2' && hs "$o2" ' 405 ' && hs "$o2" ' 400 ' && [ -z "$(kr 1001 | grep ^w1:)" ] && echo 1)" "$x $o $o2"
x=; w() { o=$(own "$1" "$2" "$3"); hs "$o" "\"why\":\"$4\"" || x="$x [$1 $2: $o]"; }
w google own-google-notsecret $OG badid; w google my-project-1234 abcdefgh1234 badid; w google "$OG.evil.example" abcdefgh1234 badid; w google https://$OG abcdefgh1234 badid; w google $OG "" badsecret; w google $OG "two words here" badsecret; w google "" abcdefgh1234 badid
w microsoft $OG "" badid; w microsoft aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeeg "" badid; w microsoft $OM a-secret-here nosecret; w dropbox $OM "" badid; w dropbox $OD a-secret-here nosecret; w google "$(printf 'a%.0s' $(seq 700))" x badid
printf '%s\0x\nabcdefgh1234\n' $OG > $T/typed/z; o=$(t "POST oauth/own?service=google <$T/typed/z"); hs "$o" badid || x="$x zero: $o"
ok "54. what is typed is looked at: a secret in the ID's place, a project's name, an address, another service's ID, a missing secret, one a service must never be sent (Microsoft, Dropbox), too long, a zero byte: each said, nothing kept" "$([ -z "$x" ] && [ -z "$(kr 1001 | grep ^w1:)" ] && echo 1)" "$x"
conf "" $NOIDS; o=$(own google "  $OG " "own-google-notsecret	"); own microsoft $OM "" >/dev/null; own dropbox $OD "" >/dev/null; o2=$(t "GET oauth"); L=$T/h/acct1001/.local/share/keyrings/login.keyring
ok "55. kept: with no ID of Rudolf OS's own all three services are ready now, the list says whose ID it is, never the secret" "$(hs "$o" '{"ok":true,"own":true,"used":0}' && hs "$o2" "{\"id\":\"google\",\"mail\":true,\"ready\":true,\"own\":\"$OG\"}" && hs "$(sv "$o2" microsoft)" "\"ready\":true,\"own\":\"$OM\"" && hs "$(sv "$o2" dropbox)" "\"ready\":true,\"own\":\"$OD\"" && ! hs "$o2" notsecret && echo 1)" "$o $o2"
ok "56. ...sealed in the keyring as the sign-ins are, under a name that says what it is: neither ID nor secret can be read there" "$([ "$(kr 1001 | grep -c '^w1:\(google\|microsoft\|dropbox\):')" = 3 ] && ! grep -qa "$OG\|notsecret\|$OM\|$OD" $L && ! kr 1001 | cut -d: -f3 | base64 -d 2>/dev/null | grep -qa 'own0\|notsecret' && grep -qa 'Own ID with Google' $L && echo 1)" "$(kr 1001 | cut -c1-40)"
c=; for s in google:files microsoft:files dropbox:files google:mail microsoft:mail; do ctl clear >/dev/null; signin ${s%:*} ${s#*:} && hs "$KO" '"ok":true' && l=$(ctl log) && ! hs "$l" refused && hs "$l" client=own && ! hs "$l" client=ours || c="$c $s($SO $WO $KO $(ctl log | tail -4))"
	case $s in google*) hs "$O" http://127.0.0.1:905/begin/ || c="$c $O";; *) hs "$O" http://localhost:905/begin/ || c="$c $O";; esac; done
o=$(t "GET oauth"); GF=$(id google files); o2=$($T/prog $T/root/accounts $GF files 959 T)
ok "57. the whole sign-in with each service, with the person's own ID and no other; said in the list; a program gets its token; the return address on 127.0.0.1 (Google), localhost (Microsoft, Dropbox)" "$([ -z "$c" ] && [ "$(echo "$o" | grep -o '"own":true,"state":"ok"' | wc -l)" = 5 ] && hs "$o2" A3599 && echo 1)" "$c $o $o2"
conf; ctl clear >/dev/null; start google; go; end; ok "58. Rudolf OS's own ID there too: the person's comes first" "$(hs "$(ctl log)" client=own && ! hs "$(ctl log)" client=ours && echo 1)" "$(ctl log)"
mode ownsecret=own-google-newsecret; o=$($T/prog $T/root/accounts $GF files 959 T); own google $OG own-google-newsecret >/dev/null; o2=$($T/prog $T/root/accounts $GF files 959 T); o3=$(t "GET oauth")
ok "59. its secret made anew at Google: said (client), nothing forgotten; typed again, the sign-ins there are go on" "$(hs "$o" Eclient && hs "$o2" A3599 && [ "$(echo "$o3" | grep -o '"own":true,"state":"ok"' | wc -l)" = 5 ] && echo 1)" "$o $o2 $o3"
own google $OG own-google-notsecret >/dev/null; mode ""
sess $B; o=$(t "GET oauth"); ok "60. Bob does not see Ann's" "$([ "$(echo "$o" | grep -o '"own":null' | wc -l)" = 3 ] && echo 1)" "$o"
own google 999999999999-bob0bob0.apps.googleusercontent.com bobs-secret-1234 >/dev/null; E=$(kr 1002 | grep '^w1:google'); sess $A; was=$(kr 1001 | grep '^w1:google'); printf '%s\n' "$E" | as 1001 $T/rp --keyring-store oauth-own-google x >/dev/null; o=$(t "GET oauth" "POST oauth/start?service=google&use=files"); printf 'w1:google:%s\n' "$(printf '            999-evil0evil0.apps.googleusercontent.com\nabcdefgh1234' | base64 -w0)" | as 1001 $T/rp --keyring-store oauth-own-google x >/dev/null; o2=$(t "GET oauth" "POST oauth/start?service=google&use=files")
ok "61. another ID put in its place by a program of Ann's (Bob's entry, or one it wrote): not opened, not taken, and Rudolf OS's not taken silently instead: said (ownlost)" "$(hs "$(sv "$o" google)" '"ready":false,"own":""' && hs "$o" '"why":"ownlost"' && hs "$(sv "$o2" google)" '"ready":false,"own":""' && hs "$o2" '"why":"ownlost"' && echo 1)" "$o $o2"
o=$(forget google); o2=$(t "GET oauth"); o3=$($T/prog $T/root/accounts $GF files 959 T); ctl clear >/dev/null; start google; go; end
ok "62. forgotten: said that two sign-ins still use it, which go on; the next one is with Rudolf OS's" "$(hs "$o" '{"ok":true,"own":false,"used":2}' && hs "$(sv "$o2" google)" '"ready":true,"own":null' && [ -z "$(kr 1001 | grep '^w1:google')" ] && hs "$o3" A3599 && hs "$(ctl log)" client=ours && echo 1)" "$o $o2 $o3 $(ctl log)"
conf "" $NOIDS; o=$(t "GET oauth" "POST oauth/start?service=google&use=files"); conf; o2=$(forget google); ok "63. ...and with none of Rudolf OS's: not ready, said (noid); forgetting what is not there is no fault" "$(hs "$(sv "$o" google)" '"ready":false,"own":null' && hs "$o" '"why":"noid"' && hs "$o2" '"own":false' && echo 1)" "$o $o2"
: > /run/rudolf/native-locked; o=$(own dropbox $OD ""; forget dropbox); rm -f /run/rudolf/native-locked; ok "64. not while the screen is locked (423)" "$([ "$(echo "$o" | grep -c ' 423 ')" = 2 ] && [ -n "$(kr 1001 | grep '^w1:dropbox')" ] && echo 1)" "$o"
printf '%s\n%s\n' $OG own-google-notsecret > $T/typed/b; x=$(api POST "oauth/own?service=google" "-H X-a:b --data-binary @$T/typed/b"); o=$(api POST "oauth/own?service=google" "-H X-Rudolf-Token:$TOK --data-binary @$T/typed/b"); o2=$(api GET oauth)
ok "65. the real rudolfd, confined: without its token refused; with it kept" "$(hs "$x" ' 403' && hs "$o" '"own":true' && hs "$(sv "$o2" google)" "\"own\":\"$OG\"" && ! grep -q refused $T/rd.log && echo 1)" "$x $o $o2 $(tail -3 $T/rd.log)"
ids() { OAUTH_CLIENTS="$1" python3 $HERE/../../systools/oauthids.py $T/ids 2>&1; echo "rc $?"; }
rm -f $T/ids; o=$(ids ""); [ -e $T/ids ] && o="made"; o2=$(ids "# ours
google $OG ids-not-a-secret
microsoft $OM
dropbox $OD"); conf "" $T/ids; forget google >/dev/null; o3=$(t "GET oauth"); conf; o4=$(ids "google $OG"; ids "microsoft $OM a-secret-here"; ids "dropbox $OD
dropbox $OD"; ids "googel $OG x")
ok "66. the release's own IDs (oauthids.py): none, no file; three, which the keeper reads; a line that is not right stops the build, said by its number and never with what it has" "$(hs "$o" 'rc 0' && hs "$o2" 'google, microsoft, dropbox' && [ "$(echo "$o3" | grep -o '"ready":true' | wc -l)" = 3 ] && [ "$(echo "$o4" | grep -c 'rc 1')" = 4 ] && ! hs "$o2$o4" own0 && ! hs "$o4" secret-here && echo 1)" "$o $o2 $o3 $o4"

# ---- I. nothing anywhere
for i in $(t "GET oauth" | grep -o '"id":"[0-9a-f]\{16\}"' | cut -d'"' -f4); do t "POST oauth/remove?id=$i" >/dev/null; done; sess $B; forget google >/dev/null; sess $A; for i in google microsoft dropbox; do forget $i >/dev/null; done; signin google files   # (as before this part)
rm -rf $T/typed $T/ids; ctl issued | sort -u > $T/srv/tokens; printf 'test-google-notsecret\nown-google-notsecret\nown-google-newsecret\n' >> $T/srv/tokens; n=$(wc -l < $T/srv/tokens); mkdir $T/look; cp $T/health $T/err $T/oauth.log $T/procs $T/api.log $T/look/ 2>/dev/null
grep -av '^[^ ]*curl \|^[^ ]*grep ' $T/look/procs > $T/look/procs2; mv $T/look/procs2 $T/look/procs   # (the "browser" has the code in its address and this test greps for names: curl's and grep's own lines here, not Rudolf OS's)
x=$(grep -rlF -f $T/srv/tokens $T/look /run /persist $R /tmp/fxdriveapi-* 2>/dev/null); c=$(printf 'at-canary-token' > $T/look/x; echo at-canary-token >> $T/srv/tokens; grep -rlF -f $T/srv/tokens $T/look)
ok "49. $n tokens and codes looked for in every request's answer, the logs, the health log, /run, /persist, the accounts' folders and every command line and environment there was: in none (and the search finds one that is put there)" "$([ $n -gt 40 ] && [ -z "$x" ] && hs "$c" /look/x && [ "$(wc -l < $T/look/procs)" -gt 60 ] && grep -q 'rudolf-oauth signin' $T/look/procs && echo 1)" "$n $x"
ok "50. the health log says the service and the use, never whose" "$(grep -q 'a sign-in to google (files): kept' $T/health && ! grep -aq 'ann@\|987654321012' $T/health $T/look/procs && echo 1)" "$(tail -5 $T/health; grep -ah 'ann@\|987654321012' $T/health $T/look/procs | cut -c1-300)"
o=$(ls -la /run/rudolf/oauth; stat -c '%a %U %n' /run/rudolf/oauth /run/rudolf/oauth/*); ok "51. rudolfd's record of a sign-in is root's (0700, 0600)" "$(hs "$o" '700 root /run/rudolf/oauth' && ! echo "$o" | grep '/oauth/' | grep -qv '^600 root' && echo 1)" "$o"
ok "52. rudolfd's lists are current (confinepure.py, winapi.py)" "$(echo "$LISTS" | grep -q '^confinepure: current' && echo "$LISTS" | grep -q '^winapi: current' && echo 1)" "$LISTS"
[ -s $T/oauth.log ] && { echo "(rudolf-oauth said:)"; head -5 $T/oauth.log; }

# ---- M. each protection taken out: its check has to fail then
if [ -z "$OA_ONLY" ]; then mkdir $T/typed
	mut() { python3 - "$1" "$2" "$3" > $T/mut.c <<X
import sys
s = open('$T/iso/sys/' + '$4').read(); a, b = sys.argv[2], sys.argv[3]; assert s.count(a) == 1, (sys.argv[1], s.count(a)); print(s.replace(a, b))
X
		[ $? = 0 ] || return 1; if [ "$4" = rudolf-oauth.c ]; then gcc -O1 -w -I$T/iso/sys -o $T/mut $T/mut.c -ldl -lpthread && chmod 755 $T/mut && conf $T/mut; fi; }
	m() { mut "$1" "$2" "$3" rudolf-oauth.c || { ok "M. $1" 0 "could not be built"; return; }; r=$(eval "$4" 2>&1; end); ok "M. without $1: $5" "$([ "$r" = 1 ] && echo 1)" "$r"; conf; mode ""; }
	al() { echo "$CB" | sed "$1"; }
	m "the state" '!same(v, STATE) || ' '' 'start google; go; [ "$(ans "$(al "s/state=[0-9a-f]*/state=zz/")")" = 200 ] && echo 1' "a forged answer is taken"
	m "the cookie" '|| !ck_has(r->cookie, CK)) return WRONG;' ') return WRONG;' 'start google; go; CK=x=y; [ "$(ans "$CB")" = 200 ] && echo 1' "another browser's answer is taken"
	m "Google's iss" 'if (S->iss &&' 'if (0 &&' 'start google; go; [ "$(ans "$(al "s/&iss=[^&]*//")")" = 200 ] && echo 1' "an answer without it is taken"
	m "the Host" 'S && vl == strlen(S->host) && !memcmp(v, S->host, vl) ? 1 : -1' '1' 'start google; go; [ "$(ans -H "Host: evil.example" "$CB")" = 200 ] && echo 1' "a name pointed at 127.0.0.1 reaches it"
	m "the path of each service" 'strcmp(r->path + 8, S->id) || ' '' 'start google; go; [ "$(ans "$(al "s/signin.google/signin\/dropbox/")")" = 200 ] && echo 1' "an answer for another service is taken"
	m "the one browser of /begin" 'return SPOILED;   /* (the same' 'return go ? GO : BEGIN_;   /* (the same' 'start google; go; [ "$(cu -o /dev/null -w "%{http_code}" "$O")" = 302 ] && echo 1' "a second program is led on"
	m "the limit of wrong answers" 'if (++wrong >= MAXWRONG)' 'if (0)' 'start google; go; for i in $(seq 25); do ans "$G?state=y&code=x" >/dev/null; done; st $W waiting 3 && echo 1' "they never end the sign-in"
	m "PKCE's challenge" 'challenge(VERIFIER, ch);' 'challenge("another", ch);' 'start google; go; ans "$CB" >/dev/null; st $W failed; hs "$WO" service && echo 1' "the stand-in refuses the exchange, so it does look at the verifier"
	m "the nonce" 'js_get(p, "nonce", 0, v, sizeof v) != 1 || !same(v, NONCE)' '0' 'mode google=badnonce; start google; go; ans "$CB" >/dev/null; st $W ask && echo 1' "another sign-in's id_token is taken"
	m "the app's own number in the id_token" ' || strcmp(v, CLIENT)) return -1;' ') return -1;' 'mode google=badaud; start google; go; ans "$CB" >/dev/null; st $W ask && echo 1' "another app's id_token is taken"
	m "Microsoft's directory" 'if (strcmp(iss, v)) return -1; }' '}' 'mode microsoft=badtid; start microsoft; go; ans "$CB" >/dev/null; st $W ask && echo 1' "another directory's is taken"
	m "the permissions compared" '|| !scopes_ok(MAIL ? S->need_mail : S->need_files, sc)' '' 'mode google=partial; start google; go; ans "$CB" >/dev/null; st $W ask && echo 1' "one left out is not noticed"
	m "the listener closed at the answer" 'close(LSN_FD);   /* (a second answer finds nobody) */' '' 'start google; go; ans "$CB" >/dev/null; st $W ask; python3 -c "import socket; socket.create_connection((\"127.0.0.1\",905),2)" && echo 1' "somebody still answers there"
	# (the keeper's: built as it is, one line changed)
	km() { mkdir -p $T/ks; cp $T/iso/sys/*.h $T/iso/sys/*.c $T/iso/sys/*.inc $T/ks/; python3 - "$2" "$3" <<X || { ok "M. $1" 0 "not found"; return; }
import sys
p = '$T/ks/rudolfd-oauth-keep.inc'; s = open(p).read(); assert s.count(sys.argv[1]) == 1, s.count(sys.argv[1]); open(p, 'w').write(s.replace(sys.argv[1], sys.argv[2]))
X
		mv $T/root/accounts $T/acc.real; gcc $CF -DAU_PORTAL="\"$T/rp\"" -o $T/root/accounts $T/ks/rudolf-accounts.c -lz; r=$(eval "$4" 2>&1); ok "M. without $1: $5" "$([ "$r" = 1 ] && echo 1)" "$r"; mv $T/acc.real $T/root/accounts; }
	km "the switch for what is used" 'if (!oauth_offers(use)) return oa_no("unused");' '' 'OFFER=; conf; start google files && end && echo 1; unset OFFER; conf' "a sign-in nothing uses is begun"
	km "the use compared" 'else if (strcmp(o.use, use)) why = "use"; ' '' 'signin google mail; hs "$($T/prog $T/root/accounts $(id google mail) files 959 T)" "A3599 at-" && echo 1' "a mail sign-in's token is given for files"
	km "the seal's account" 'snprintf(info, sizeof info, "%s\n%s", acct, id);' 'snprintf(info, sizeof info, "%s", id);' 'sess $B; signin google files >/dev/null; e=$(kr 1002 | head -1); i=$(echo "$e" | cut -d: -f2); sess $A; printf "%s\n" "$e" | as 1001 $T/rp --keyring-store oauth-$i x >/dev/null; t "GET oauth" | grep -q "\"id\":\"$i\",\"state\":\"unreadable\"" && echo 1' "the number, made from the account too, still refuses a moved entry (two locks)"
	km "the own ID's seal for one account" 'if (oa_seal_key(acct, w, k) ||' 'if (oa_seal_key("x", w, k) ||' 'own google $OG own-google-notsecret >/dev/null; hs "$(sv "$(t "GET oauth")" google)" "\"own\":\"\"" && echo 1' "one sealed for another account does not open (so the seal is looked at)"
	km "an own ID that does not open being said" 'has ? "ownlost" : oa_ours' '0 ? "ownlost" : oa_ours' 'printf "w1:google:AAAA\n" | as 1001 $T/rp --keyring-store oauth-own-google x >/dev/null; start google && end && echo 1; forget google >/dev/null' "another ID is taken without a word"
	km "the look at what is typed" 'return oa_print(sec, 200) && strlen(sec) >= 8 ? NULL : "badsecret";' 'return NULL;' 'hs "$(own google $OG "two words here")" "\"own\":true" && echo 1; forget google >/dev/null' "anything is kept as a secret"
	km "the secret as it is now" 'o->own) { if (' 'o->own) { if (0 && ' 'mode ""; own google $OG own-google-notsecret >/dev/null; signin google files; g=$(t "GET oauth" | tr "{" "\n" | sed -n "s/.*id\":\"\([0-9a-f]*\)\".*own\":true.*/\1/p" | head -1); mode ownsecret=own-google-newsecret; own google $OG own-google-newsecret >/dev/null; hs "$($T/prog $T/root/accounts $g files 959 T)" Eclient && echo 1; mode ""; t "POST oauth/remove?id=$g" >/dev/null; forget google >/dev/null' "a sign-in goes on with the old one, which the service refuses"
	km "the descriptor asked for" '!oa_fd3 || ' '' 'python3 -c "
import socket, subprocess
a, b = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET); a.send(b\"T\"); p = subprocess.Popen([\"$T/root/accounts\", \"oauth-give\", \"$(id google files)\", \"files\"], stdin=b, stdout=b, stderr=subprocess.DEVNULL); a.settimeout(20)
print(1 if a.recv(20000).startswith(b\"A\") else 0); a.close(); b.close(); p.wait()"' "a request of rudolfd's could have had a token"
fi
echo "$((N - F))/$N passed"; [ $F = 0 ]
