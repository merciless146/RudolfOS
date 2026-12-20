#!/bin/sh
# 1.6.4 (the owner's ThinkPad, 2026-12-19): a test's Chromium never writes into the real home. A Chromium that installs Rudolf
# OS's shell from its file writes a "Rudolf OS" launcher into its home's Desktop, applications and icons; six of them were
# left on the account's Desktop by tests run on the laptop. fixtures/chromehome.sh and .js give a test's Chromium a home of
# its own: checked here with a real Chromium, and every test that installs the shell from its file is checked to use them.
#   sh chromehome164_t.sh [CHROME]      (Xvfb; Playwright's Chromium unless CHROME is given)
set -u
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
# every test that installs the shell from its file gives its Chromium the throwaway home
L=$(grep -rl -- '--install-isolated-web-app-from-file' "$REPO/iso/qt" | grep -v chromehome164_t.sh | sort)
miss=$(for f in $L; do grep -q 'chromehome' "$f" || echo "${f#$REPO/}"; done)
ok "1. every test that installs the shell from its file ($(echo "$L" | wc -l) of them) uses chromehome" "$([ -n "$L" ] && [ -z "$miss" ] && echo 1)" "$miss"
CHROME=${1:-${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome ~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}}
if [ ! -x "$CHROME" ] || ! command -v Xvfb >/dev/null; then echo "SKIP 2-3: no Chromium or no Xvfb"; echo "$P/$((P+F)) passed"; [ $F = 0 ]; exit; fi
W=$(mktemp -d); DSP=${CH164_DSP:-:96}; trap 'kill $XP 2>/dev/null; rm -rf "$W"' EXIT
cp -a "$REPO/iso/shell" "$W/app"; python3 "$REPO/iso/systools/mkiwa.py" key "$W/k" >/dev/null && python3 "$REPO/iso/systools/mkiwa.py" build "$W/app" "$W/s.swbn" "$W/k" >/dev/null || { echo "FAIL the shell's bundle"; exit 1; }
Xvfb $DSP -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XP=$!; timeout 2 tail -f /dev/null
NS=; [ "$(id -u)" = 0 ] && NS=--no-sandbox
run() { DISPLAY=$DSP timeout 25 "$@" $NS --user-data-dir=$W/prof-$# --no-first-run --enable-features=IsolatedWebApps,IsolatedWebAppDevMode --install-isolated-web-app-from-file=$W/s.swbn about:blank >/dev/null 2>&1; }
# the "real" home, with a Desktop as the account's has
R=$W/real; mkdir -p $R/Desktop
# without the throwaway home: the launcher lands in the home (what happened on the laptop)
run env HOME=$R XDG_DATA_HOME=$R/.local/share "$CHROME"
before=$(find $R -name 'chrome-*' | wc -l)
rm -rf $R; mkdir -p $R/Desktop
# with it: in the test's own folder, nothing in the real one
. "$HERE/fixtures/chromehome.sh"; chrome_home $W
run env HOME=$R $CHENV "$CHROME" x
after=$(find $R -name 'chrome-*' | wc -l); inown=$(find $CHOME -name 'chrome-*' | wc -l)
ok "2. (the check sees it) a Chromium installing the shell from its file in a home writes its launchers there" "$([ "$before" -gt 0 ] && echo 1)" "$before"
ok "3. with chromehome.sh's CHENV, nothing reaches the real home (its Desktop, applications and icons): all in the test's own" "$([ "$after" = 0 ] && [ "$inown" -gt 0 ] && echo 1)" "real $after, own $inown"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
