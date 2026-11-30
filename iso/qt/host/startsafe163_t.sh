#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 13; the owner, 2026-11-29: a Dell whose Chromium desktop, drawing on its Intel card, never came
# up, and Recovery mode no way back): no choice leaves a computer without a desktop. The session's own functions, run as the
# session runs them with their paths in this test's folder: Chromium drawing on the card gives way to software drawing (this
# start, the next ones, and after a start cut off at the logo); Chromium that never answers gives way to Native once set up,
# else Lite, in Recovery mode too; a choice in Settings tries the card again; Intel's cards are not drawn on by Automatic and
# get no video decoding until checked. And the session's loop calls each where it must.   sh startsafe163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SE=$ISO/sys/root/usr/lib/rudolf/session
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
e() { printf '%s\n' "$*"; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT; mkdir -p $W/run/rudolf $W/persist/etc $W/bin
printf '#!/bin/sh\necho "$*" >> %s/health\n' "$W" > $W/bin/rudolfd; chmod +x $W/bin/rudolfd
# the functions: native_setup_done, and Part 13's from CCF= to chrome_rescue's end
{ sed -n '/^native_setup_done() {/p' "$SE"; awk '/^CCF=/{f=1} f{print} f&&/^FAST=0; FIRST=1/{exit}' "$SE" | sed '$d'; } |
	sed "s#/persist/etc#$W/persist/etc#g; s#/run/rudolf/#$W/run/rudolf/#g; s#/usr/bin/rudolf-native#$W/bin/rudolf-native#; s#/usr/bin/rudolf-webkit#$W/bin/rudolf-webkit#" > $W/f.sh
CARD="--use-gl=angle --use-angle=gl-egl --enable-unsafe-swiftshader --ignore-gpu-blocklist"
SOFT="--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --disable-gpu-compositing"
# x: run lines after the functions, with ENGINE GLFLAGS set; prints ENGINE|GLFLAGS|VAFEAT
x() { PATH=$W/bin:$PATH RUDOLF_LS=$W/ls.json ENGINE=$1 GLFLAGS=$2 VAFEAT=",Vaapi" CFIRST=${3:-1} sh -c ". $W/f.sh; $4; echo \"\$ENGINE|\$GLFLAGS|\$VAFEAT\"" 2>&1 | tail -1; }
reset() { rm -rf $W/run/rudolf/* $W/persist/etc/* $W/health $W/ls.json; }
ok "1. the functions are in the session, before its main loop" "$(grep -q '^chrome_card_check() {' $W/f.sh && grep -q '^chrome_rescue() {' $W/f.sh && echo 1)"

# ---- 1. Chromium drawing on the card
reset; : > $W/run/rudolf/persistent
o=$(x chromium "$CARD" 1 chrome_card_check)
ok "2. Chromium drawing on the card at a new start: kept, and on trial (installed)" "$(e "$o" | grep -q "gl-egl" && [ -e $W/persist/etc/rudolf-chromium-card.trying ] && echo 1)" "$o"
o=$(x chromium "$CARD" 0 'chrome_card_give_up "no answer from it in 90 s"; chrome_card_check')
ok "3. no answer in 90 s: given up for this start and the next (failed kept), said in System health; the next try draws in software, no video decoding" "$(e "$o" | grep -q "swiftshader.*|$" && [ -e $W/run/rudolf/chromium-card-failed ] && [ -e $W/persist/etc/rudolf-chromium-card.failed ] && [ ! -e $W/persist/etc/rudolf-chromium-card.trying ] && grep -q 'did not come up drawing on the graphics card (no answer from it in 90 s)' $W/health && grep -q 'swiftshader' $W/run/rudolf/glflags && echo 1)" "$o"
rm -f $W/run/rudolf/chromium-card-failed; o=$(x chromium "$CARD" 1 chrome_card_check)
ok "4. ...and at the next start (the file kept): software from the start, no new trial" "$(e "$o" | grep -q swiftshader && [ ! -e $W/persist/etc/rudolf-chromium-card.trying ] && grep -q 'draws in software' $W/run/rudolf/display-reason && echo 1)" "$o"
reset; : > $W/run/rudolf/persistent; date > $W/persist/etc/rudolf-chromium-card.trying
o=$(x chromium "$CARD" 1 chrome_card_check)
ok "5. a start cut off at the logo (the trial still open at the next start): failed, software, said" "$(e "$o" | grep -q swiftshader && [ -e $W/persist/etc/rudolf-chromium-card.failed ] && grep -q 'at the last start' $W/health && echo 1)" "$o"
reset; : > $W/run/rudolf/persistent; x chromium "$CARD" 1 chrome_card_check >/dev/null; : > $W/run/rudolf/heartbeat
sh -c ". $W/f.sh; chrome_card_ok"
ok "6. the desktop answered drawing on the card: the trial is over, the card kept" "$([ ! -e $W/persist/etc/rudolf-chromium-card.trying ] && [ ! -e $W/persist/etc/rudolf-chromium-card.failed ] && echo 1)"
reset; o=$(x native "$CARD" 1 chrome_card_check); o2=$(x chromium "$SOFT" 1 chrome_card_check)
ok "7. nothing done for Native or Lite (their own drawing), nor for Chromium already in software" "$(e "$o" | grep -q gl-egl && e "$o2" | grep -q swiftshader && [ -z "$(ls $W/persist/etc)" ] && echo 1)" "$o / $o2"

# ---- 2. Chromium that never answers: another engine for this start
reset; : > $W/bin/rudolf-native; : > $W/bin/rudolf-webkit; chmod +x $W/bin/rudolf-native $W/bin/rudolf-webkit
printf '{"data":{"bd95setup":"1"}}\n' > $W/ls.json
o=$(x chromium "$SOFT" 1 'chrome_give_up "no answer from it in 90 s"; chrome_rescue')
ok "8. set up: Native for this start, said in System health; the person's choice not changed" "$(e "$o" | grep -q '^native|' && [ -e $W/run/rudolf/chromium-failed ] && grep -q 'another desktop engine is used for this start' $W/health && [ ! -e $W/persist/etc/rudolf-desktop-engine ] && echo 1)" "$o"
rm -f $W/ls.json; o=$(x chromium "$SOFT" 1 chrome_rescue)
ok "9. not set up yet: Lite (the same page, its setup wizard included), not Native (no wizard)" "$(e "$o" | grep -q '^webkit|' && echo 1)" "$o"
printf '{"data":{"bd95setup":"1"}}\n' > $W/ls.json; : > $W/run/rudolf/native-failed; o=$(x chromium "$SOFT" 1 chrome_rescue)
ok "10. Native failed this start too: Lite" "$(e "$o" | grep -q '^webkit|' && echo 1)" "$o"
: > $W/run/rudolf/webkit-failed; o=$(x chromium "$SOFT" 1 chrome_rescue)
ok "11. every engine failed: Chromium again, said in its log (nothing else to try)" "$(e "$o" | grep -q '^chromium|' && echo 1)" "$o"
reset; o=$(x chromium "$SOFT" 1 chrome_rescue)
ok "12. Chromium not failed: nothing changes" "$(e "$o" | grep -q '^chromium|' && echo 1)" "$o"

# ---- the session's loop, and the rest of Part 13
ok "13. the engine's rescue runs after the trial marks (a rescue engine is not put on trial), and the card's check right after the engine is said" "$(awk '/^\twebkit_trial_mark; native_trial_mark$/{getline; if ($1=="chrome_rescue") r=1} /echo \$ENGINE > \/run\/rudolf\/desktop-engine$/{getline; if ($1=="chrome_card_check") c=1} END{exit !(r&&c)}' "$SE" && echo 1)"
ok "14. the watchdog: the card given up after 90 s (300 s while busy), then Chromium itself, each only without the shell (the shell's own rule comes first)" "$(grep -q 'if \[ \$ENGINE = chromium \] && \[ \$SHELLON = 0 \] && chrome_card_on && \[ \$((NOW - START_T)) -gt 90 \]' "$SE" && grep -q 'if \[ \$ENGINE = chromium \] && \[ \$SHELLON = 0 \] && ! chrome_card_on && \[ ! -e /run/rudolf/chromium-failed \] && \[ \$((NOW - START_T)) -gt 90 \]' "$SE" && echo 1)"
ok "15. Recovery mode keeps the rescue (chrome_rescue does not look at rudolf.recovery=1; Native's and Lite's own choice does)" "$(! awk '/^chrome_rescue\(\) \{/{f=1} f{print} f&&/^}/{exit}' "$SE" | grep -q recovery && echo 1)"
ok "16. a choice in Settings ends the card's trial and its failure (rudolfd and the root helper)" "$(grep -q 'unlink(PERSIST "/etc/rudolf-chromium-card.failed")' $ISO/sys/rudolfd.c && grep -q 'rudolf-chromium-card.failed", PERSIST); unlink(t)' $ISO/sys/rudolf-screen.c && echo 1)"
ok "17. Automatic draws on AMD's cards only, and Intel's get no video decoding, until checked" "$(grep -q '^		amdgpu\*) SETTING=full;' "$SE" && ! grep -q 'i915\*|xe\*) SETTING=full' "$SE" && grep -q 'i915\*|xe\*) GPUVA=0;;' "$SE" && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
