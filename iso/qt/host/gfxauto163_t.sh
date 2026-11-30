#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 11; the owner, 2026-11-29: "the full graphics default"): with nothing chosen in Settings the
# graphics setting is "auto", which the session makes "full" on AMD's and Intel's cards that came up sound and "games"
# everywhere else, on trial (a start that drew on the card and never reached the desktop keeps it "games" from then on).
# The session's own gfx_auto, run as the session runs it with its paths in this test's folder; then rudolfd's and the root
# helper's word for it.   sh gfxauto163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SE=$HERE/../../sys/root/usr/lib/rudolf/session; RD=$HERE/../../sys/rudolfd.c; SC=$HERE/../../sys/rudolf-screen.c
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT; mkdir -p $W/run/rudolf $W/persist/etc
awk '/^GFXA=/{f=1} f{print} f&&/^gfx_auto_ok\(\)/{exit}' "$SE" | sed "s#/persist/etc#$W/persist/etc#g; s#/run/rudolf/#$W/run/rudolf/#g" > $W/ga.sh
ok "1. the session decides it in one place (gfx_auto, before display-mode is written), and the default with nothing chosen is auto" \
  "$([ -s $W/ga.sh ] && grep -q 'SETTING=${SETTING:-auto}' "$SE" && grep -B1 'echo $MODE > /run/rudolf/display-mode; echo "$REASON"' "$SE" | head -1 | grep -q '^	gfx_auto$' && echo 1)"
# run MODE REASON GPU FIRST [persistent]: prints the setting it chose, then what it wrote
export GFX_CHECKED=$HERE/../../sys/root/usr/lib/rudolf/gfx-checked
run() { echo "$3" > $W/run/rudolf/gpu; rm -f $W/run/rudolf/persistent; [ -n "$5" ] && : > $W/run/rudolf/persistent
	SETTING=auto MODE=$1 REASON=$2 FIRST=$4 sh -c ". $W/ga.sh; gfx_auto; echo \"\$SETTING\""; }
ok "2. AMD's card (amdgpu) on the card with nothing wrong: full" "$([ "$(run gpu '' amdgpudrmfb 1)" = full ] && grep -q '^full a graphics card checked on real hardware (amdgpudrmfb)' $W/run/rudolf/display-auto && echo 1)" "$(cat $W/run/rudolf/display-auto)"
ok "3. Intel's (i915, xe): games until checked on real hardware (Part 13: a Dell's UHD 620)" "$([ "$(run gpu '' i915drmfb 1)" = games ] && [ "$(run gpu '' xedrmfb 1)" = games ] && echo 1)"
ok "4. NVIDIA's (nouveau, nvidia), a virtual machine's (virtio_gpu, qxl): games, and why" \
  "$([ "$(run gpu '' nouveaudrmfb 1)" = games ] && [ "$(run gpu '' nvidia 1)" = games ] && [ "$(run gpu '' virtio_gpudrmfb 1)" = games ] && [ "$(run gpu '' qxldrmfb 1)" = games ] && grep -q 'checked on real hardware' $W/run/rudolf/display-auto && echo 1)" "$(cat $W/run/rudolf/display-auto)"
ok "5. the software display (Xorg did not start, recovery, safe graphics): games" "$([ "$(run soft 'started in recovery or safe graphics mode' amdgpudrmfb 1)" = games ] && grep -q 'not drawing the screen' $W/run/rudolf/display-auto && echo 1)"
ok "6. Xorg on the card but without glamor (a REASON): games" "$([ "$(run gpu 'Xorg is running but without glamor acceleration (see Xorg.log)' amdgpudrmfb 1)" = games ] && echo 1)"
ok "7. a choice made in Settings is left alone (games, full, soft), and nothing is written" \
  "$(rm -f $W/run/rudolf/display-auto; for v in games full soft; do [ "$(echo amdgpudrmfb > $W/run/rudolf/gpu; SETTING=$v MODE=gpu REASON= FIRST=1 sh -c ". $W/ga.sh; gfx_auto; echo \"\$SETTING\"")" = $v ] || exit; done; [ ! -e $W/run/rudolf/display-auto ] && echo 1)"
# the trial
rm -f $W/persist/etc/*; run gpu '' amdgpudrmfb 1 p >/dev/null
ok "8. installed, drawing on the card: the trial is marked" "$([ -e $W/persist/etc/rudolf-display-auto.trying ] && echo 1)"
ok "9. live (nothing kept): no trial file" "$(rm -f $W/persist/etc/*; run gpu '' amdgpudrmfb 1 >/dev/null; [ ! -e $W/persist/etc/rudolf-display-auto.trying ] && echo 1)"
rm -f $W/persist/etc/*; run gpu '' amdgpudrmfb 1 p >/dev/null
: > $W/run/rudolf/heartbeat; sh -c ". $W/ga.sh; gfx_auto_ok"; rm -f $W/run/rudolf/heartbeat
ok "10. the desktop answered: the trial is over, and the next start is full again" "$([ ! -e $W/persist/etc/rudolf-display-auto.trying ] && [ "$(run gpu '' amdgpudrmfb 1 p)" = full ] && echo 1)"
ok "11. a desktop started again in the same start (FIRST=0) with the trial still open: still full, not called a failure" "$([ "$(run gpu '' amdgpudrmfb 0 p)" = full ] && [ ! -e $W/persist/etc/rudolf-display-auto.failed ] && echo 1)"
ok "12. the next start finds the trial still open (the desktop never answered): games, and marked failed" \
  "$([ "$(run gpu '' amdgpudrmfb 1 p)" = games ] && [ -e $W/persist/etc/rudolf-display-auto.failed ] && [ ! -e $W/persist/etc/rudolf-display-auto.trying ] && grep -q 'did not answer' $W/run/rudolf/display-auto && echo 1)" "$(cat $W/run/rudolf/display-auto)"
ok "13. ...and from then on games, saying why, with no new trial" "$([ "$(run gpu '' amdgpudrmfb 1 p)" = games ] && [ ! -e $W/persist/etc/rudolf-display-auto.trying ] && grep -q 'choose in Settings to try again' $W/run/rudolf/display-auto && echo 1)" "$(cat $W/run/rudolf/display-auto)"
ok "14. the desktop's loop ends the trial when it answers" "$(grep -q 'gpu_ok; gfx_auto_ok; chrome_card_ok; shell_switch_limit' "$SE" && echo 1)"
# rudolfd and the root helper
ok "15. rudolfd: auto is a mode Settings may choose, the default it reports, with what it chose and why" \
  "$(grep -q 'strcmp(m, "auto") && strcmp(m, "soft") && strcmp(m, "games") && strcmp(m, "full")' "$RD" && grep -q 'sjson(&s, want && \*want ? want : "auto")' "$RD" && grep -q 'sadd(&s, ",\\"autoWhy\\":")' "$RD" && echo 1)"
ok "16. a choice made in Settings ends the trial (the root helper and rudolfd's own path), so auto chosen again tries the card again" \
  "$(grep -q 'rudolf-display-auto.failed", PERSIST); unlink(t)' "$SC" && grep -q 'unlink(PERSIST "/etc/rudolf-display-auto.failed")' "$RD" && grep -q 'strcmp(a\[0\], "auto") && strcmp(a\[0\], "soft")' "$SC" && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
