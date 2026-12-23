#!/bin/sh
# 1.6.4 (the privacy policy, 2026-12-23): what the Chromium Rudolf OS ships asks of others by itself, started with the session's own
# switches (iso/sys/root/usr/lib/rudolf/session, oracle_chrome) and policies, one page of this computer's open and nothing touched, for
# MINUTES. Prints the list (chromiumnet164.py).
#   sh chromiumnet164.sh CHROME [MINUTES]    PLAIN=1: Chromium as it is, without Rudolf OS's switches and dictionary (for comparison);
#   otherwise it fails when Chromium asks for what plan-1.6.4 Part 21, item 16 stopped. xvfb, python3; the policies in place already
EXE=$1; MIN=${2:-6}; HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'kill $W 2>/dev/null; rm -rf $T' EXIT
mkdir -p $T/www; echo '<!doctype html><title>t</title><textarea autofocus>hello</textarea>' > $T/www/index.html
R=$HERE/../../sys/root; Q=""; AF=""; NO='time/1/current|/dict/|ListAccounts|www\.google\.com|content-autofill'
if [ -z "$PLAIN" ]; then SPELL_OWN=$(cd $R/usr/share/rudolf/spell && pwd) sh $R/usr/lib/rudolf/spell link $T/p
	Q=$(sed -n 's/^QUIET=//p' $R/usr/lib/rudolf/session); [ -n "$Q" ] || { echo "the session has no QUIET"; exit 1; }; AF=,AutofillServerCommunication; fi
(cd $T/www && exec python3 -m http.server 8674 --bind 127.0.0.1 >/dev/null 2>&1) & W=$!
timeout $((MIN * 60)) xvfb-run -a "$EXE" --no-sandbox --user-data-dir=$T/p --log-net-log=$T/net.json --no-first-run --no-default-browser-check \
	--noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-translate --password-store=basic \
	--disable-features=Translate,MediaRouter,DialMediaRouteProvider,OptimizationHints,PrivacySandboxSettings4,Vulkan,WebGPUService,SkiaGraphite,OptimizationGuideOnDeviceModel,FedCm$AF \
	--disable-gpu $Q http://127.0.0.1:8674/ >$T/out 2>&1
[ -s $T/net.json ] || { tail -20 $T/out; echo "Chromium did not run"; exit 1; }
"$EXE" --version 2>/dev/null; python3 "$HERE/chromiumnet164.py" $T/net.json > $T/list; cat $T/list
[ -n "$PLAIN" ] || ! grep -E "$NO" $T/list >/dev/null || { echo "FAIL: Chromium asks Google again:"; grep -E "$NO" $T/list; exit 1; }
