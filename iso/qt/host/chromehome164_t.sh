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
# (always without its sandbox, as Playwright starts every Chromium: on Ubuntu 23.10 and later (GitHub's runner) an unprivileged
#  Chromium has none -- "No usable sandbox!" -- and stops; this one only installs a local bundle on about:blank)
NS=--no-sandbox
# (a Chromium started cold, the first of the two on GitHub's runner, took longer than a fixed 25 s to install the shell, so the
#  control below saw no launcher; each run now waits until a launcher appears under WHERE, up to 90 s, then is stopped for good)
run() { WHERE=$1; NM=$2; shift 2; DISPLAY=$DSP timeout -k 5 100 "$@" $NS --user-data-dir=$W/prof-$NM --no-first-run --enable-features=IsolatedWebApps,IsolatedWebAppDevMode --install-isolated-web-app-from-file=$W/s.swbn about:blank >$W/chrome-$NM.log 2>&1 & RP=$!
	i=0; while [ $i -lt 90 ] && [ -z "$(find "$WHERE" -name 'chrome-*' 2>/dev/null | head -1)" ]; do timeout 1 tail -f /dev/null; i=$((i+1)); done
	timeout 3 tail -f /dev/null; kill $RP 2>/dev/null; pkill -KILL -f "user-data-dir=$W/prof-" 2>/dev/null; wait $RP 2>/dev/null; }
# (a warm-up: on a fresh GitHub runner the first Chromium started never installed the shell, whatever its home -- the control below
#  then saw nothing -- while every later one did; this one installs into a scratch home, and what it does is not counted)
WU=$W/warmup; mkdir -p $WU/Desktop $WU/.local/share $WU/.config $WU/.cache
run $WU warmup env HOME=$WU XDG_DATA_HOME=$WU/.local/share XDG_CONFIG_HOME=$WU/.config XDG_CACHE_HOME=$WU/.cache XDG_DESKTOP_DIR=$WU/Desktop "$CHROME"
# the "real" home, with a Desktop as the account's has
R=$W/real; mkdir -p $R/Desktop
# without the throwaway home: the launcher lands in the home (what happened on the laptop)
# (the home laid out as a desktop session's is, its variables pointing into it, as chromehome.sh does for the test's own: with only
#  HOME and XDG_DATA_HOME, GitHub's runner wrote the launchers elsewhere, so the control saw none)
mkdir -p $R/.local/share $R/.config $R/.cache
run $R control env HOME=$R XDG_DATA_HOME=$R/.local/share XDG_CONFIG_HOME=$R/.config XDG_CACHE_HOME=$R/.cache XDG_DESKTOP_DIR=$R/Desktop "$CHROME"
before=$(find $R -name 'chrome-*' | wc -l)
rm -rf $R; mkdir -p $R/Desktop
# with it: in the test's own folder, nothing in the real one
. "$HERE/fixtures/chromehome.sh"; chrome_home $W
run $CHOME own env HOME=$R $CHENV "$CHROME"   # (waits for the launcher in the throwaway home: if one went to the real home instead, 3 says so after 90 s)
after=$(find $R -name 'chrome-*' | wc -l); inown=$(find $CHOME -name 'chrome-*' | wc -l)
ok "2. (the check sees it) a Chromium installing the shell from its file in a home writes its launchers there" "$([ "$before" -gt 0 ] && echo 1)" "$before; its Chromium said: $(tail -c 600 $W/chrome-control.log 2>/dev/null | tr '\n' ' ')"
ok "3. with chromehome.sh's CHENV, nothing reaches the real home (its Desktop, applications and icons): all in the test's own" "$([ "$after" = 0 ] && [ "$inown" -gt 0 ] && echo 1)" "real $after, own $inown"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
