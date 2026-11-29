#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2): the desktop's Chromium's extension policy -- Ruffle for Oracle and the web frames
# extension force-installed from the update address rudolfd serves (http://127.0.0.1:8731/ext/update.xml), every other extension
# refused by Chromium itself. Three pieces, and this checks all three:
#   iso/systools/mkcrx-ext.sh     packs both extensions with the owner's two keys and writes update.xml + the two policies
#       (policy.json for the desktop page, policy-shell.json -- Ruffle only -- for the shell, whose Oracle tabs are real pages);
#       without the keys it packs nothing, says so and exits 0, which is where 1.6.3 stands until the owner makes them
#   iso/sys/root/usr/lib/rudolf/extpolicy   puts that policy where Chromium reads it, or takes it away and says why
#   iso/sys/root/usr/lib/rudolf/session     calls it at every start and passes no --load-extension when it is in place
# The Chrome part (CI, needs a writable policy folder and Xvfb) puts the generated policy through a real Chromium with the two
# CRXs served from a local address: both install and run, and a stand-in extension cannot be installed. Port 8724.
#   POLICY_DIR="DIR..." [CHROME=...] [WAIT=SECONDS] sh extpol63_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); MK=$HERE/../../systools/mkcrx.py; MX=$HERE/../../systools/mkcrx-ext.sh
EP=$HERE/../../sys/root/usr/lib/rudolf/extpolicy; SES=$HERE/../../sys/root/usr/lib/rudolf/session
PD=${POLICY_DIR:-/etc/chromium/policies/managed}
command -v openssl >/dev/null || { echo "SKIP: no openssl"; exit 0; }
command -v python3 >/dev/null || { echo "SKIP: no python3"; exit 0; }
for f in "$MK" "$MX" "$EP" "$SES"; do [ -s "$f" ] || { echo "SKIP: ${f##*/} is not there"; exit 0; }; done
T=$(mktemp -d /tmp/extpol63.XXXXXX) || exit 1; F=0; N=0
trap 'rm -rf "$T"; [ -n "$P" ] && [ "$P" != "$T" ] && rm -rf "$P"; [ -n "$S" ] && kill $S 2>/dev/null; for d in $PD; do rm -f $d/extpol63.json; done' EXIT INT TERM
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1"; F=$((F+1)); fi; }
has() { grep -q -- "$1" "$2"; }

# ---- the build's half: two throw-away keys stand in for the owner's (never a real one: this is a test, and no key of the owner's
# is read, written or printed anywhere here)
openssl genrsa -out $T/r.pem 2048 2>/dev/null; openssl genrsa -out $T/f.pem 2048 2>/dev/null
CRX_KEY_RUFFLE=$(cat $T/r.pem) CRX_KEY_FRAMES=$(cat $T/f.pem) sh "$MX" "$T/dest" > $T/mx.txt 2>&1; ok "1. with the two keys, the release step packs both extensions and the policy" $?
M=0; for f in ruffle.crx frames.crx ruffle.crx.json frames.crx.json update.xml policy.json policy-shell.json; do [ -s "$T/dest/$f" ] || { M=1; echo "   missing: $f"; }; done
[ $M = 0 ]; ok "2. both CRXs, their metadata, update.xml and the two policies are all there" $?
RID=$(python3 $MK id $T/r.pem); FID=$(python3 $MK id $T/f.pem)
[ "$RID" != "$FID" ]; ok "3. one key an extension: the two IDs differ ($RID, $FID)" $?
has "codebase='http://127.0.0.1:8731/ext/ruffle.crx'" $T/dest/update.xml && has "codebase='http://127.0.0.1:8731/ext/frames.crx'" $T/dest/update.xml \
	&& has "$RID" $T/dest/update.xml && has "$FID" $T/dest/update.xml
ok "4. update.xml names both from the address rudolfd serves (127.0.0.1:8731)" $?
python3 - $T/dest/policy.json "$RID" "$FID" <<'P' > $T/p.txt 2>&1; ok "5. policy.json blocks every other extension and forces the two from the same address" $?
import json, sys
p = json.load(open(sys.argv[1]))['ExtensionSettings']
assert p['*']['installation_mode'] == 'blocked', p['*']
for eid in sys.argv[2:]:
    assert p[eid]['installation_mode'] == 'force_installed', p[eid]
    assert p[eid]['update_url'] == 'http://127.0.0.1:8731/ext/update.xml', p[eid]
assert len(p) == 3, p
P
python3 - $T/dest/policy-shell.json "$RID" "$FID" <<'P' > $T/ps.txt 2>&1; ok "6. with the shell, Ruffle only (Oracle's tabs are real pages; the frames extension has been left out since 1.5.x)" $?
import json, sys
p = json.load(open(sys.argv[1]))['ExtensionSettings']
assert p['*']['installation_mode'] == 'blocked'
assert sys.argv[2] in p and sys.argv[3] not in p, sorted(p)
P

# a rename cannot move an extension in or out of the shell's policy: what decides it is the extension's own metadata
cp -a $T/dest $T/rn; mv $T/rn/frames.crx $T/rn/webframes.crx
python3 - $T/rn/frames.crx.json <<'P'
import json, sys
j = json.load(open(sys.argv[1])); j['crx'] = 'webframes.crx'
json.dump(j, open(sys.argv[1], 'w'), indent=1, sort_keys=True)
P
python3 $MK update $T/rn http://127.0.0.1:8731/ext $T/rn/ruffle.crx.json $T/rn/frames.crx.json >/dev/null 2>&1
python3 - $T/rn/policy.json $T/rn/policy-shell.json "$RID" "$FID" <<'P' > $T/rn.txt 2>&1
import json, sys
both = json.load(open(sys.argv[1]))['ExtensionSettings']
shell = json.load(open(sys.argv[2]))['ExtensionSettings']
assert sys.argv[3] in both and sys.argv[4] in both, sorted(both)
assert sys.argv[3] in shell, sorted(shell)
assert sys.argv[4] not in shell, sorted(shell)
P
ok "6b. renaming the CRX changes nothing: the frames extension is still out of the shell's policy (its metadata says so)" $?
# and a JSON that does not say stops the build, rather than being guessed either way
python3 - $T/rn/frames.crx.json <<'P'
import json, sys
j = json.load(open(sys.argv[1])); j.pop('shell', None)
json.dump(j, open(sys.argv[1], 'w'), indent=1, sort_keys=True)
P
rm -f $T/rn/policy.json $T/rn/policy-shell.json
python3 $MK update $T/rn http://127.0.0.1:8731/ext $T/rn/ruffle.crx.json $T/rn/frames.crx.json > $T/rn2.txt 2>&1; r=$?
[ $r != 0 ] && has 'does not say what the shell does' $T/rn2.txt
ok "6c. a CRX whose metadata does not say what the shell does is refused, never guessed" $?

# ---- the start's half: extpolicy, and the session that calls it
EXTPOL_SRC=$T/dest EXTPOL_DIR=$T/mad sh "$EP" desktop > $T/e1.txt 2>&1; ok "7. extpolicy puts the policy where Chromium reads it" $?
cmp -s $T/dest/policy.json $T/mad/rudolf-ext.json; ok "8. byte for byte what the build wrote (no rewriting on the device)" $?
has "2 forced" $T/e1.txt && has "every other extension refused" $T/e1.txt; ok "9. and says what it did: two forced, every other refused" $?
EXTPOL_SRC=$T/dest EXTPOL_DIR=$T/mad sh "$EP" desktop > $T/e2.txt 2>&1; ok "10. a second start leaves it alone" $?
has "unchanged" $T/e2.txt; ok "11. and says so" $?
EXTPOL_SRC=$T/dest EXTPOL_DIR=$T/mad sh "$EP" shell > $T/e3.txt 2>&1 && cmp -s $T/dest/policy-shell.json $T/mad/rudolf-ext.json
ok "12. with the shell, the shell's policy (Ruffle only)" $?
mkdir -p $T/none; EXTPOL_SRC=$T/none EXTPOL_DIR=$T/mad sh "$EP" desktop > $T/e4.txt 2>&1; r=$?
[ $r = 1 ] && [ ! -e $T/mad/rudolf-ext.json ]; ok "13. with no CRX and no policy (the keys are not made), it takes an older policy away and exits 1" $?
has "CRX_KEY_RUFFLE" $T/e4.txt && has "CRX_KEY_FRAMES" $T/e4.txt && has "not made yet" $T/e4.txt
ok "14. and says why, naming the two keys" $?
sh "$EP" sideways >/dev/null 2>&1; [ $? = 2 ]; ok "15. a mode it does not have is refused" $?
[ -x "$EP" ]; ok "16. extpolicy is executable in the image" $?
has "/etc/chromium/policies/managed" "$EP"; ok "17. it writes into the folder Chromium reads (the same one rudolf.json and rudolf-shell.json are in)" $?
# the session: the policy on every start, and no --load-extension while it is in place
has "extpolicy desktop" "$SES" && has "extpolicy shell" "$SES"; ok "18. the session asks for the policy at every start (desktop page, or shell)" $?
A=$(grep -c -- '--load-extension=' "$SES"); B=$(grep -c -- 'RFLAG="--load-extension=\|EXTFLAG="--load-extension=' "$SES")
[ "$A" = "$B" ] && [ "$A" -ge 2 ]; ok "19. no start passes --load-extension of its own: every one of them is a flag the policy empties" $?
[ "$(grep -c -- '\$EXTFLAG --disable\|\$RFLAG --disable' "$SES")" = 3 ]
ok "20. all three (the desktop's, Oracle's, the Tor windows') take the flag that the policy empties" $?
# the release step with no keys: nothing packed, nothing installed, and it does not fail the release
mkdir -p $T/nokey; sh "$MX" $T/nokey > $T/mx2.txt 2>&1; r=$?
[ $r = 0 ] && [ -z "$(ls $T/nokey)" ] && has "not packed" $T/mx2.txt && has "CRX_KEY_RUFFLE" $T/mx2.txt
ok "21. without the owner's keys the release packs nothing, says so, writes nothing, and does not fail" $?

# ---- the release's half: what the release step writes reaches the image layer the release builds
# ci_release.sh's base branch copies the whole tree once (its own "cp -a sys/root/." line), and base-remove.txt does not take
# any of this back out -- so the same copy, done here on a copy of the tree, is what the CRXs travel by.
CR=$HERE/../../systools/ci_release.sh
has 'cp -a sys/root/.' "$CR"; ok "21b. the base layer is the whole sys/root tree, copied over (not a list of files)" $?
grep -q '^usr/lib/rudolf/ext' $HERE/../../systools/base-remove.txt && B=1 || B=0
cp -a $HERE/../../sys/root $T/root && CRX_KEY_RUFFLE=$(cat $T/r.pem) CRX_KEY_FRAMES=$(cat $T/f.pem) sh "$MX" $T/root/usr/lib/rudolf/ext > $T/mx3.txt 2>&1
cp -a $T/root/. $T/broot/ 2>/dev/null
[ $B = 0 ] && for f in ruffle.crx frames.crx update.xml policy.json policy-shell.json; do [ -s $T/broot/usr/lib/rudolf/ext/$f ] || { echo "   missing from the base layer: $f"; B=1; }; done
[ $B = 0 ] && EXTPOL_SRC=$T/broot/usr/lib/rudolf/ext EXTPOL_DIR=$T/mad3 sh "$EP" desktop >/dev/null 2>&1 && [ -s $T/mad3/rudolf-ext.json ]
ok "21c. what the release step writes is in the base layer's tree, and the desktop's policy comes out of it" $?

# ---- Chromium's half (CI: needs a writable policy folder and Xvfb)
CH=${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}
for d in $PD; do mkdir -p $d 2>/dev/null; done
W=1; for d in $PD; do [ -w "$d" ] || W=0; done
if [ $W = 0 ]; then echo "SKIP 22-26: the policy folder $PD is not writable (root, or made writable for the test)"; else
[ -x "$CH" ] || [ -x "$(command -v "$CH")" ] || { echo "SKIP 22-26: no Chromium"; CH=""; }
fi
if [ -n "$CH" ] && [ $W = 1 ]; then
UPD=http://127.0.0.1:8724/ext/update.xml
# the same build's policy, for the test's own address: the ids and the shape are the ones the desktop will read
python3 - "$T/dest/policy.json" "$T/pol.json" "$UPD" <<'P'
import json, sys
p = json.load(open(sys.argv[1]))
for k, v in p['ExtensionSettings'].items():
    if 'update_url' in v: v['update_url'] = sys.argv[3]
json.dump(p, open(sys.argv[2], 'w'), indent=1, sort_keys=True)
P
# a stand-in: unpacked, and the script it runs asks the test's server, so the server alone shows it running
mkdir -p $T/standin; echo 'fetch("/ran-standin")' > $T/standin/c.js
printf '{"manifest_version":3,"name":"Stand-in","version":"1.0","content_scripts":[{"matches":["http://127.0.0.1/*"],"js":["c.js"],"run_at":"document_start"}]}\n' > $T/standin/manifest.json
# both of ours get a content script of their own, so "installed" is "it ran"
for e in ruffle frames; do mkdir -p $T/$e-dir; echo "fetch(\"/ran-$e\")" > $T/$e-dir/c.js
	printf '{"manifest_version":3,"name":"%s","version":"1.0","content_scripts":[{"matches":["http://127.0.0.1/*"],"js":["c.js"],"run_at":"document_start"}]}\n' "$e" > $T/$e-dir/manifest.json
	done
mkdir -p $T/pub; openssl genrsa -out $T/ruffle.pem 2048 2>/dev/null; openssl genrsa -out $T/frames.pem 2048 2>/dev/null
for e in ruffle frames; do python3 $MK pack $T/$e-dir $T/pub/$e.crx $T/$e.pem >/dev/null || { echo "FAIL: the packer did not run"; exit 1; }; done
python3 $MK update $T/pub http://127.0.0.1:8724/ext $T/pub/ruffle.crx.json $T/pub/frames.crx.json >/dev/null
python3 - "$T/pub/policy.json" "$T/pol.json" "$UPD" <<'P'
import json, sys
p = json.load(open(sys.argv[1]))
for k, v in p['ExtensionSettings'].items():
    if 'update_url' in v: v['update_url'] = sys.argv[3]
json.dump(p, open(sys.argv[2], 'w'), indent=1, sort_keys=True)
P
python3 - $T <<'P' &
import http.server, os, sys
T = sys.argv[1]
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s):
        p = s.path.split('?')[0]
        if p in ('/page', '/ran-ruffle', '/ran-frames', '/ran-standin'):
            open(os.path.join(T, 'log'), 'a').write(p + '\n'); s.send_response(200); s.end_headers(); s.wfile.write(b'<p>x'); return
        f = os.path.join(T, 'pub', os.path.basename(p))
        if p.startswith('/ext/') and os.path.isfile(f):
            open(os.path.join(T, 'log'), 'a').write(p + '\n')
            b = open(f, 'rb').read(); s.send_response(200)
            s.send_header('Content-Type', 'application/x-chrome-extension' if f.endswith('.crx') else 'text/xml')
            s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b); return
        s.send_response(404); s.end_headers()
    def log_message(*a): pass
http.server.HTTPServer(('127.0.0.1', 8724), H).serve_forever()
P
S=$!; timeout 2 tail -f /dev/null
# as root Chromium refuses its sandbox and exits at once (the snap wraps its own): everywhere else --no-sandbox, as the other
# Chromium checks here do. The snap has a /tmp of its own, so a profile (and an unpacked extension) it must read live under
# $HOME, not in this script's /tmp: everything it touches goes through $P.
case "$CH" in
	/snap/*) NOSB=""; [ "$(id -u)" = 0 ] && NOSB=--no-sandbox
		P=$(mktemp -d "$HOME/extpol63.XXXXXX") || P=$T; chmod 755 "$P"; cp -r $T/standin "$P/" 2>/dev/null ;;
	*) NOSB=--no-sandbox; P=$T ;;
esac
run() { for d in $PD; do cp "$1" $d/extpol63.json; done; rm -f $T/log
	$CH --user-data-dir=$P/prof$2 --no-first-run --no-default-browser-check $NOSB $3 about:blank >$T/err$2 2>&1 & C=$!
	timeout ${WAIT:-20} tail -f /dev/null; kill $C 2>/dev/null; timeout 3 tail -f /dev/null; kill -9 $C 2>/dev/null
	cp -f $T/log $T/install$2.log 2>/dev/null      # what the install pass asked the address for
	rm -f $T/log                                   # then the page, where an installed extension runs
	$CH --user-data-dir=$P/prof$2 --no-first-run --no-default-browser-check $NOSB $3 http://127.0.0.1:8724/page >$T/err2$2 2>&1 & C=$!
	timeout ${WAIT:-20} tail -f /dev/null; kill $C 2>/dev/null; timeout 3 tail -f /dev/null; kill -9 $C 2>/dev/null; }
run $T/pol.json -ours ""
r=$(grep -c '^/ran-ruffle' $T/log 2>/dev/null); f=$(grep -c '^/ran-frames' $T/log 2>/dev/null)
u=$(grep -c '^/ext/update.xml' $T/install-ours.log 2>/dev/null); x=$(grep -c '^/ext/.*\.crx' $T/install-ours.log 2>/dev/null)
echo "FOUND the policy alone: asked for update.xml $u, fetched $x CRX, Ruffle ran $r, the frames extension ran $f"
[ "${u:-0}" -ge 1 ] && [ "${x:-0}" -ge 2 ] && [ "${r:-0}" -ge 1 ] && [ "${f:-0}" -ge 1 ]; ok "22. Chromium installs both from the policy's address and they run" $?
[ "${u:-0}" = 0 ] && { echo "   Chromium's own words:"; head -4 $T/err-ours 2>/dev/null | sed 's/^/     /'; }
other=$(grep '^/ext/' $T/install-ours.log 2>/dev/null | grep -v 'update\.xml$' | grep -v '\.crx$' | wc -l)
[ "${other:-0}" = 0 ] && [ "${u:-0}" -ge 1 ]
ok "23. and asks the address only for update.xml and the two CRXs, nothing else" $?
run $T/pol.json "-standin" "--load-extension=$P/standin"
st=$(grep -c '^/ran-standin' $T/log 2>/dev/null); pg=$(grep -c '^/page' $T/log 2>/dev/null)
echo "FOUND with a stand-in passed to --load-extension: the page loaded $pg, the stand-in ran $st"
[ "${st:-0}" = 0 ]; ok "24. a stand-in extension cannot be installed or run: the policy refuses it" $?
m=$(grep -ci 'administrator' $T/err2-standin 2>/dev/null); [ -z "$m" ] && m=$(grep -ci 'administrator' $T/err-standin 2>/dev/null)
echo "FOUND the stand-in was passed with --load-extension and the policy refused it (Chromium's \"administrator\" said $m time(s) in its log)"
echo "FOUND $("$CH" --version 2>/dev/null)"
fi
echo "$(( N - F ))/$N passed"; [ $F = 0 ] || { echo "FAILED $F"; exit 1; }
