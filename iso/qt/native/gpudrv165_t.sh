#!/bin/sh
# 1.6.5: Settings › Display › Graphics driver on the native desktop (settings_disp.c sec_gpudrv), which had none: as gpudrv61.js's on the page,
# with a stand-in rudolfd: nothing without an NVIDIA card; an older card; the one button (the administrator, the job's lines, chosen for the next
# start, Restart now), refused and offline; found again when Settings is opened meanwhile; the choice; Steam's hint.
#   sh gpudrv165_t.sh [RUDOLF-SETTINGS]     GPUDRV165_KEEP=DIR: the pictures (the page's beside them)
# Needs Xvfb, xdotool, ImageMagick, node, gcc and GTK 3's headers; Playwright's Chromium for the page's pictures.       GPL-2.0-or-later.
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/gpudrv165.XXXXXX); DSP=${GPUDRV165_DSP:-:96}; BIN=$1
[ -n "$BIN" ] || { BIN=$T/rudolf-settings; sh $HERE/../../sys/ui/build.sh $T/ui $BIN settings 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }; }
Xvfb $DSP -screen 0 1280x900x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; trap 'kill $XV 2>/dev/null; rm -rf $T' EXIT
i=0; while [ $i -lt 60 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
DISPLAY=$DSP FONTCONFIG_FILE=$HERE/fonts-test.conf node $HERE/gpudrv165_t.js "$BIN" $T
