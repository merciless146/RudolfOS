#!/bin/sh
# 1.6.4 (the privacy policy, 2026-12-23): what the Chromium Rudolf OS ships asks of others by itself, started with the session's own
# switches (iso/sys/root/usr/lib/rudolf/session, oracle_chrome) and policies, one page of this computer's open and nothing touched, for
# MINUTES. Prints the list (chromiumnet164.py). A measure, not a check: it fails only when Chromium does not run.
#   sh chromiumnet164.sh CHROME [MINUTES]   (OFF=Name,Name: these features off too; DICT=FILE.bdic: that spelling dictionary in the profile;
#   xvfb, python3; the policies already in /etc/chromium/policies/managed)
EXE=$1; MIN=${2:-6}; HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'kill $W 2>/dev/null; rm -rf $T' EXIT
mkdir -p $T/www; echo '<!doctype html><title>t</title><textarea autofocus>hello</textarea>' > $T/www/index.html
[ -z "$DICT" ] || { mkdir -p $T/p/Dictionaries && ln -s "$(realpath "$DICT")" $T/p/Dictionaries/; }
(cd $T/www && exec python3 -m http.server 8674 --bind 127.0.0.1 >/dev/null 2>&1) & W=$!
timeout ${SECS:-$((MIN * 60))} xvfb-run -a "$EXE" --no-sandbox --user-data-dir=$T/p --log-net-log=$T/net.json --no-first-run --no-default-browser-check \
	--noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-translate --password-store=basic \
	--disable-features=Translate,MediaRouter,DialMediaRouteProvider,OptimizationHints,PrivacySandboxSettings4,Vulkan,WebGPUService,SkiaGraphite,OptimizationGuideOnDeviceModel,FedCm${OFF:+,$OFF} \
	--disable-gpu $EXTRA http://127.0.0.1:8674/ >$T/out 2>&1
[ -s $T/net.json ] || { tail -20 $T/out; echo "Chromium did not run"; exit 1; }
"$EXE" --version 2>/dev/null; python3 "$HERE/chromiumnet164.py" $T/net.json
