#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2, first piece): Chromium installs Rudolf OS's own CRX3 files from the update address
# rudolfd will serve on loopback -- and only when the policy names them. This is the question the design rests on: the desktop's
# Chromium must keep Ruffle for Oracle and the web frames extension (by CRX, not --load-extension, which any blocking policy
# refuses -- oraextpol63_t.sh) while refusing every other extension itself.
# A stand-in extension (a content script that asks the test's server for /ran, so the server alone shows it running) is packed
# with iso/systools/mkcrx.py and a throw-away key, its update.xml served from http://127.0.0.1:8723/ext, and the policy file put
# through each form; the page's load is watched. Prints FOUND lines; PASS when the forms behave as the plan needs them to.
#   POLICY_DIR="DIR..." [CHROME=...] [WAIT=SECONDS] sh oracrx63_t.sh     (Chromium for Testing: /etc/opt/chrome_for_testing/policies/managed;
#   the snap and Debian's Chromium: /etc/chromium/policies/managed). Port 8723.
HERE=$(cd "$(dirname "$0")" && pwd); MK=$HERE/../../systools/mkcrx.py
CH=${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}; PD=${POLICY_DIR:-/etc/opt/chrome_for_testing/policies/managed}
for d in $PD; do mkdir -p $d 2>/dev/null; done
for d in $PD; do [ -w "$d" ] || { echo "SKIP: the policy folder $d is not writable (root, or made writable for the test)"; exit 0; }; done
[ -x "$CH" ] || [ -x "$(command -v "$CH")" ] || { echo "SKIP: no Chromium"; exit 0; }
command -v openssl >/dev/null || { echo "SKIP: no openssl"; exit 0; }
T=$(mktemp -d /tmp/oracrx.XXXXXX); chmod 755 $T
case "$CH" in /snap/*) NOSB=''; [ "$(id -u)" = 0 ] && NOSB=--no-sandbox; T2=$(mktemp -d $HOME/oracrx.XXXXXX); T=$T2; chmod 755 $T;; *) NOSB=--no-sandbox;; esac
mkdir -p $T/ext $T/pub
trap 'for d in $PD; do rm -f $d/oracrx63.json; done; kill $S 2>/dev/null; rm -rf $T' EXIT

# the stand-in: a content script on the test's own pages that asks the server for /ran
printf '{"manifest_version":3,"name":"Stand-in","version":"1.0","content_scripts":[{"matches":["http://127.0.0.1/*"],"js":["c.js"],"run_at":"document_start"}]}\n' > $T/ext/manifest.json
echo 'fetch("/ran")' > $T/ext/c.js
python3 $MK key $T/k.pem >/dev/null && PACKED=$(python3 $MK pack $T/ext $T/pub/stand-in.crx $T/k.pem) || { echo "FAIL: the packer did not run"; exit 1; }
ID=$(echo "$PACKED" | cut -d' ' -f1); echo "FOUND packed $PACKED"
python3 $MK update $T/pub http://127.0.0.1:8723/ext $T/pub/stand-in.crx.json >/dev/null || { echo "FAIL: no update.xml"; exit 1; }
sleep 1
echo "FOUND update.xml: $(tr -d '\n' < $T/pub/update.xml | sed 's/> *</></g')"

# one server: the pages and /ran, and everything else as a file of $T/pub (update.xml, the CRX), as rudolfd's address will be
python3 - $T <<'P' &
import http.server, os, sys
T = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        p = s.path.split('?')[0]
        if p == '/page':
            open(os.path.join(T, 'log'), 'a').write('/page\n')
            s.send_response(200); s.send_header('Content-Type', 'text/html'); s.end_headers(); s.wfile.write(b'<p>page'); return
        if p == '/ran':
            open(os.path.join(T, 'log'), 'a').write('/ran\n'); s.send_response(200); s.end_headers(); s.wfile.write(b'ok'); return
        f = os.path.join(T, 'pub', os.path.basename(p))          # update.xml, stand-in.crx: only files of the address's folder
        if p.startswith('/ext/') and os.path.isfile(f):
            open(os.path.join(T, 'log'), 'a').write(p + '\n')
            b = open(f, 'rb').read(); s.send_response(200)
            s.send_header('Content-Type', 'application/x-chrome-extension' if f.endswith('.crx') else 'text/xml')
            s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b); return
        open(os.path.join(T, 'log'), 'a').write('MISS ' + p + '\n')
        s.send_response(404); s.end_headers()
    def log_message(*a): pass
http.server.HTTPServer(('127.0.0.1', 8723), H).serve_forever()
P
S=$!; timeout 2 tail -f /dev/null

UPD=http://127.0.0.1:8723/ext/update.xml
R=''
for c in none forcelist settings settings-nosources wrongid blocked; do
	for d in $PD; do rm -f $d/oracrx63.json; done; rm -f $T/log
	case $c in
		none) echo '{"ShowHomeButton":true}';;
		forcelist) printf '{"ExtensionInstallForcelist":["%s;%s"]}\n' "$ID" "$UPD";;
		# the policy the desktop's Chromium is meant to carry: every other extension refused by Chromium itself, ours forced in
		settings) printf '{"ExtensionSettings":{"*":{"installation_mode":"blocked"},"%s":{"installation_mode":"force_installed","update_url":"%s"}},"ExtensionInstallSources":["http://127.0.0.1:8723/ext/*"]}\n' "$ID" "$UPD";;
		settings-nosources) printf '{"ExtensionSettings":{"*":{"installation_mode":"blocked"},"%s":{"installation_mode":"force_installed","update_url":"%s"}}}\n' "$ID" "$UPD";;
		wrongid) printf '{"ExtensionInstallForcelist":["%s;%s"]}\n' "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" "$UPD";;
		blocked) echo '{"ExtensionSettings":{"*":{"installation_mode":"blocked"}}}';;
	esac > $T/pol; for d in $PD; do cp $T/pol $d/oracrx63.json; done
	# once to let Chromium install what the policy names (a content script cannot run in a page that was loaded before its
	# extension existed), then again on the same profile to load the page where it should run
	$CH --user-data-dir=$T/prof-$c --no-first-run --no-default-browser-check $NOSB about:blank >$T/err-$c 2>&1 & C=$!
	timeout ${WAIT:-20} tail -f /dev/null
	kill $C 2>/dev/null; timeout 3 tail -f /dev/null; kill -9 $C 2>/dev/null
	u1=$(grep -c '^/ext/update.xml' $T/log 2>/dev/null); x1=$(grep -c '^/ext/stand-in.crx' $T/log 2>/dev/null)
	rm -f $T/log
	$CH --user-data-dir=$T/prof-$c --no-first-run --no-default-browser-check $NOSB http://127.0.0.1:8723/page >$T/err2-$c 2>&1 & C=$!
	timeout ${WAIT:-20} tail -f /dev/null
	kill $C 2>/dev/null; timeout 3 tail -f /dev/null; kill -9 $C 2>/dev/null
	grep -i 'crx\|extension.*install\|install.*extension' $T/err-$c 2>/dev/null | head -3
	p=$(grep -c '^/page' $T/log 2>/dev/null); r=$(grep -c '^/ran' $T/log 2>/dev/null)
	p=${p:-0}; r=${r:-0}; u=${u1:-0}; x=${x1:-0}
	echo "FOUND $c: asked for update.xml $u, fetched the CRX $x (at its install), then the page loaded $p and the extension's script ran $r"
	g=0; [ $x -ge 1 ] && [ $r -ge 1 ] && g=1                         # installed: it fetched it, and then it ran
	[ $x = 0 ] && [ $r = 0 ] && g=0                                   # nothing installed: it fetched nothing, nothing ran
	R="$R $c=$g"
done
echo "FOUND $("$CH" --version 2>/dev/null)"
# what the desktop needs: with the policy naming it, Chromium asks for update.xml, fetches the CRX and the extension runs
# (1 for each); without being named (no policy, another ID, or only "*" blocked) it neither asks nor runs (0).
for c in forcelist settings; do case " $R " in *" $c=1"*) :;; *) echo "FAIL: $c did not install ours$R"; exit 1;; esac; done
for c in none wrongid blocked; do case " $R " in *" $c=0"*) :;; *) echo "FAIL: $c installed something, or asked where it should not$R"; exit 1;; esac; done
echo PASS
