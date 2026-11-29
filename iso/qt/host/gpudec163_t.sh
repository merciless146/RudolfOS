#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 11, item 2): Chromium decodes video on the graphics card (VA-API) only while its own drawing
# is on the card (Settings' "full", ANGLE on EGL) and a VA-API driver is in the image; with SwiftShader, after Xorg stops,
# and in every other mode nothing changes. The features go into the one --enable-features of each window the session starts
# (a second one would replace the first), and rudolfd's sign-in window takes them from RUN/vafeat as letters, digits and
# commas only. Native's and Lite's WebKit by the same rule (VAGST: GStreamer's va plug-in's folder in their GST_PLUGIN_PATH).
# The session's own lines, run as the session runs them.   sh gpudec163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SE=$HERE/../../sys/root/usr/lib/rudolf/session; RD=$HERE/../../sys/rudolfd.c
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT; mkdir -p $W/run/rudolf $W/dri
# the session's own lines for it, from "VAFEAT=" to the file it writes, with the paths moved into this test's folder
awk '/^\tVAFEAT=""$/{f=1} f{print} f&&/vafeat$/{exit}' "$SE" | sed "s#/usr/lib/\*/dri#$W/dri#; s#/run/rudolf/#$W/run/rudolf/#" > $W/va.sh
[ -s $W/va.sh ]; ok "1. the session decides it in one place (VAFEAT, written to /run/rudolf/vafeat)" "$([ -s $W/va.sh ] && echo 1)"
v() { MODE=$1 SETTING=$2 sh -c ". $W/va.sh; echo \"\$VAFEAT\""; }
ok "2. no VA-API driver in the image: nothing, whatever the setting" "$([ -z "$(v gpu full)" ] && echo 1)" "$(v gpu full)"
: > $W/dri/radeonsi_drv_video.so
ok "3. a driver, the card drawing and Settings' \"full\": the features" "$(v gpu full | grep -q '^,AcceleratedVideoDecodeLinuxGL,' && echo 1)" "$(v gpu full)"
ok "4. ...but not with SwiftShader: the software display, or the card with Settings' games or soft mode" "$([ -z "$(v soft full)" ] && [ -z "$(v gpu games)" ] && [ -z "$(v gpu soft)" ] && echo 1)"
MODE=gpu SETTING=full sh $W/va.sh; ok "5. ...and the file rudolfd's sign-in window reads has them, without the leading comma" "$(grep -q '^AcceleratedVideoDecodeLinuxGL,' $W/run/rudolf/vafeat && echo 1)" "$(cat $W/run/rudolf/vafeat)"
ok "6. every --enable-features the session passes ends with them (the three windows), and there is no other" "$([ "$(grep -c -- '--enable-features=' "$SE")" = 3 ] && [ "$(grep -c -- '--enable-features=SharedArrayBuffer,IsolatedWebApps$SHELLFEAT$VAFEAT ' "$SE")" = 3 ] && echo 1)"
ok "7. when Xorg stops and SwiftShader takes over, they go too (and the file is emptied)" "$(grep -A1 'GLFLAGS="--use-gl=angle --use-angle=swiftshader' "$SE" | grep -q 'VAFEAT=""; : > /run/rudolf/vafeat' && echo 1)"
grep -q 'strspn(v, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789,")' "$RD" && grep -q '" --enable-features=%.\*s", (int)k, v' "$RD" && grep -q 'Vulkan%s --disable-vulkan-surface%s ' "$RD"
ok "8. rudolfd's sign-in window: the file's letters, digits and commas only, as that window's one --enable-features" "$([ $? = 0 ] && echo 1)"
# Part 11's last piece: the Native and Lite desktops' WebKit by the same rule, through GStreamer's va plug-in in a folder of
# its own (addwebkit.sh; vagst163_t.sh checks the layer), added to the WebKit desktop's GST_PLUGIN_PATH only with VAFEAT
awk '/^\tVAFEAT=""$/{f=1} f{print} f&&/vagst$/{exit}' "$SE" | sed "s#/usr/lib/\*/dri#$W/dri#; s#/usr/lib/\*/gstreamer-1.0-va#$W/lib/*/gstreamer-1.0-va#; s#/run/rudolf/#$W/run/rudolf/#" > $W/vg.sh
g() { MODE=$1 SETTING=$2 sh -c ". $W/vg.sh; echo \"\$VAGST\""; }
ok "9. the session decides the WebKit desktop's in the same place (VAGST, written to /run/rudolf/vagst)" "$(grep -q 'VAGST=""; \[ -n "\$VAFEAT" \]' $W/vg.sh && echo 1)"
ok "10. no va plug-in in the image: nothing, even on \"full\"" "$([ -z "$(g gpu full)" ] && echo 1)" "$(g gpu full)"
mkdir -p $W/lib/x86_64-linux-gnu/gstreamer-1.0-va; : > $W/lib/x86_64-linux-gnu/gstreamer-1.0-va/libgstva.so
ok "11. the plug-in, a driver, the card drawing and \"full\": its folder" "$([ "$(g gpu full)" = $W/lib/x86_64-linux-gnu/gstreamer-1.0-va ] && echo 1)" "$(g gpu full)"
ok "12. ...but not where Chromium decodes on the processor: the software display, games, soft" "$([ -z "$(g soft full)" ] && [ -z "$(g gpu games)" ] && [ -z "$(g gpu soft)" ] && echo 1)"
rm $W/dri/radeonsi_drv_video.so; ok "13. ...nor without a VA-API driver in the image" "$([ -z "$(g gpu full)" ] && echo 1)" "$(g gpu full)"
: > $W/dri/radeonsi_drv_video.so; MODE=gpu SETTING=full sh $W/vg.sh
ok "14. the file the self-test reads names the folder" "$([ "$(cat $W/run/rudolf/vagst)" = $W/lib/x86_64-linux-gnu/gstreamer-1.0-va ] && echo 1)" "$(cat $W/run/rudolf/vagst)"
ok "15. both WebKit desktops (Native, Lite) start with it in their environment, and only they" "$([ "$(grep -c 'exec env $VLOG $WKVA /usr/bin/rudolf-\(native\|webkit\) --rudolf-kiosk' "$SE")" = 2 ] && [ "$(grep -c '\$WKVA' "$SE")" = 2 ] && grep -q '^[[:space:]]WKVA=; \[ -n "\$VAGST" \] && WKVA="GST_PLUGIN_PATH=\$VAGST"$' "$SE" && echo 1)"
ok "16. when Xorg stops, it goes with Chromium's (the file emptied; the desktop starts again without it)" "$(grep -A2 'GLFLAGS="--use-gl=angle --use-angle=swiftshader' "$SE" | grep -q 'VAGST=""; : > /run/rudolf/vagst' && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
