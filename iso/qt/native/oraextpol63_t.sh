#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2, first): what Chromium's extension policies do to the extensions Rudolf OS's desktop loads
# itself with --load-extension (Ruffle for Oracle, the web frames extension). A stand-in extension (a content script that asks the test's
# server for /ran, so nothing but the server is needed to see it run; its ID fixed by a public key made here, the private half deleted at
# once) loaded with --load-extension into a real Chromium, under a managed policy file of each kind, and the page's load watched:
#   none, neutral (a policy unrelated to extensions), block (ExtensionInstallBlocklist "*"), settings (ExtensionSettings "*" blocked),
#   allow ("*" blocked, its ID allowed), allowset (ExtensionSettings: "*" blocked, its ID allowed), sources (ExtensionInstallSources empty,
#   BlockExternalExtensions, the Web Store's addresses blocked).
# **The page reloads itself** (up to 60 times, 0.4 s apart) until the extension's script answers: an unpacked --load-extension is
# registered while the first page is already committing, so that one load can miss the content script on a busy machine -- the
# race that once made this leg report 10 of 11 -- and a reload after registration gives it every time. What a case records is
# then whether the page loaded **at all** and whether the script **ever** ran (1 or 0, not a count), which is the same finding
# the plan records and cannot be lost to timing; a policy that stops Chromium's start still loads no page at all.
# Prints FOUND lines and a screenshot's text when a dialog stops Chromium; PASS when the findings are as recorded in the plan (the day a
# Chromium release changes them, this fails with what changed). A writable policy folder, Xvfb (xvfb-run), python3, openssl, ImageMagick's import optional.
#   CHROME=... POLICY_DIR="DIR..." [WAIT=SECONDS] [SHOTS=DIR] sh oraextpol63_t.sh     (Chromium for Testing: /etc/opt/chrome_for_testing/policies/managed; the snap and
#   Debian's Chromium: /etc/chromium/policies/managed). Port 8722.
CH=${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}; PD=${POLICY_DIR:-/etc/opt/chrome_for_testing/policies/managed}
for d in $PD; do mkdir -p $d 2>/dev/null; done; for d in $PD; do [ -w "$d" ] || { echo "SKIP: the policy folder $d is not writable (root, or made writable for the test)"; exit 0; }; done; [ -n "$PD" ] || { echo "SKIP: the policy folder $PD is not writable (root, or made writable for the test)"; exit 0; }
[ -x "$CH" ] || [ -x "$(command -v "$CH")" ] || { echo "SKIP: no Chromium"; exit 0; }
T=$(mktemp -d /tmp/oraextpol.XXXXXX); mkdir -p $T/ext; chmod 755 $T
case "$CH" in /snap/*) NOSB=''; [ "$(id -u)" = 0 ] && NOSB=--no-sandbox; H=$HOME; T2=$(mktemp -d $H/oraextpol.XXXXXX); cp -r $T/ext $T2/; T=$T2;; *) NOSB=--no-sandbox;; esac
trap 'for d in $PD; do rm -f $d/oraextpol63.json; done; kill $S 2>/dev/null; rm -rf $T' EXIT
openssl genrsa -out $T/k.pem 2048 2>/dev/null && openssl rsa -in $T/k.pem -pubout -outform DER -out $T/k.der 2>/dev/null; rm -f $T/k.pem
KEY=$(base64 -w0 $T/k.der); ID=$(python3 -c "import hashlib,sys;h=hashlib.sha256(open(sys.argv[1],'rb').read()).hexdigest()[:32];print(''.join(chr(97+int(c,16)) for c in h))" $T/k.der)
printf '{"manifest_version":3,"key":"%s","name":"Stand-in","version":"1.0","content_scripts":[{"matches":["http://127.0.0.1/*"],"js":["c.js"],"run_at":"document_start"}]}\n' "$KEY" > $T/ext/manifest.json
echo 'fetch("/ran")' > $T/ext/c.js
python3 - $T/log <<'P' &
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        open(sys.argv[1], 'a').write(s.path + '\n'); s.send_response(200); s.end_headers()
        # the page reloads itself so a load that missed the extension's registration is followed by one that has it (the
        # extension's own fetch of /ran is the only thing that says it ran; this script says nothing to the server)
        s.wfile.write(b'<p>x<script>let n=0;function a(){if(++n<60)setTimeout(()=>location.reload(),400)}a()</script>')
    def log_message(*a): pass
http.server.HTTPServer(('127.0.0.1', 8722), H).serve_forever()
P
S=$!; timeout 1 tail -f /dev/null
R=''
for c in none neutral block settings allow allowset sources; do
	for d in $PD; do rm -f $d/oraextpol63.json; done; rm -f $T/log
	case $c in
		neutral) echo '{"ShowHomeButton":true}';;
		block) echo '{"ExtensionInstallBlocklist":["*"]}';;
		settings) echo '{"ExtensionSettings":{"*":{"installation_mode":"blocked"}}}';;
		allow) echo "{\"ExtensionInstallBlocklist\":[\"*\"],\"ExtensionInstallAllowlist\":[\"$ID\"]}";;
		allowset) echo "{\"ExtensionSettings\":{\"*\":{\"installation_mode\":\"blocked\"},\"$ID\":{\"installation_mode\":\"allowed\"}}}";;
		sources) echo '{"ExtensionInstallSources":[],"BlockExternalExtensions":true,"URLBlocklist":["chromewebstore.google.com","chrome.google.com/webstore"]}';;
		*) echo '';;
	esac > $T/pol; [ -s $T/pol ] && for d in $PD; do cp $T/pol $d/oraextpol63.json; done
	$CH --user-data-dir=$T/prof-$c --no-first-run --no-default-browser-check $NOSB --load-extension=$T/ext http://127.0.0.1:8722/page >$T/err-$c 2>&1 & C=$!
	# to the answer or the deadline (WAIT, in fifths of a second); the page's own reload is what closes the startup race
	n=0; lim=$(( ${WAIT:-12} * 5 ))
	while [ $n -lt $lim ]; do
		r=$(grep -c '^/ran' $T/log 2>/dev/null); [ "${r:-0}" -gt 0 ] && break
		n=$((n+1)); timeout 0.2 tail -f /dev/null
	done
	command -v import >/dev/null && import -window root ${SHOTS:-$T}/shot-$c.png 2>/dev/null
	kill $C 2>/dev/null; timeout 3 tail -f /dev/null; kill -9 $C 2>/dev/null
	pn=$(grep -c '^/page' $T/log 2>/dev/null); rn=$(grep -c '^/ran' $T/log 2>/dev/null); pn=${pn:-0}; rn=${rn:-0}
	p=0; r=0; [ "$pn" -gt 0 ] && p=1; [ "$rn" -gt 0 ] && r=1
	echo "FOUND $c: the page loaded $pn time(s), the --load-extension's script ran $rn time(s)"; R="$R $c=$p$r"
done
echo "FOUND $("$CH" --version 2>/dev/null)"
# as recorded (docs/plan-1.6.3.md Part 7, step 2): any policy that blocks extensions ("*", by either policy, even with the extension's own
# ID allowed) refuses every --load-extension one ("Loading of unpacked extensions is disabled by the administrator") with a dialog that
# stops Chromium's start; the install sources' policy and the Web Store's addresses blocked leave it running
want=" none=11 neutral=11 block=00 settings=00 allow=00 allowset=00 sources=11"
[ "$R" = "$want" ] && echo PASS || { echo "FAIL: found$R, recorded$want"; exit 1; }
