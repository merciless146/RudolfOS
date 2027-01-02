#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 13, item 1; measuring only): which text is drawn with coloured (subpixel) smoothing where fontconfig asks for it, part by part,
# in Chromium as the session runs it (in a window, drawn by the processor: same_t.sh's SAME_HEAD) and in Native. The same states are drawn under a fontconfig
# asking for rgb and under one asking for none; what differs between the two follows the setting. Rudolf OS's own setting is none.
#   1. Chromium follows it at all here (if it does not, the rest says nothing);
#   2. the page inside a window of Native's follows it as Chromium's does (at least half of the same points; the rest is printed);
#   and the table, for the record: the shell's own text (title bars, icons' names, the taskbar, the lock screen) does not follow it, the pop-ups' is grey in both.
#   sh subpix165_t.sh [OUT] [CASE,...] [RUDOLF-NATIVE]     SAME_COMPOS=1: with Native's compositor on. SUBPIX165_CFLAGS=-DSHELL_RGBA: the shell's text following it
#   too, everywhere (a trial: it is not in any build). Ports and displays as same_t.sh's, and :184 for Chromium.          GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/subpix165.XXXXXX) || exit 1; OUT=${1:-$T/out}; C=${2:-desk,desk-menu,menu,lock,fly-cal,toast,title-dark,explorer,help,widgets}; BIN=$3; HD=${SUBPIX165_DSP:-:184}; XV=; R=0
for c in Xvfb xdotool import node; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done; python3 -c 'import PIL, numpy' 2>/dev/null || { echo "SKIP: needs python3's PIL and numpy"; exit 0; }
trap 'kill $XV 2>/dev/null; rm -rf "${T:?}"' EXIT; mkdir -p "$OUT"; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; R=1; fi; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native; gcc -O2 -Wall -Werror -Wno-misleading-indentation -Wno-deprecated-declarations $SUBPIX165_CFLAGS -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build"; exit 1; }; fi
for v in rgb none; do printf '<?xml version="1.0"?>\n<fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><match target="font"><edit name="rgba" mode="assign"><const>%s</const></edit><edit name="lcdfilter" mode="assign"><const>%s</const></edit></match></fontconfig>\n' \
	$v $([ $v = rgb ] && echo lcddefault || echo lcdnone) > $T/$v.conf; done
Xvfb $HD -screen 0 ${SAME_W:-1920}x${SAME_H:-1080}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; i=0; while [ $i -lt 60 ] && ! DISPLAY=$HD xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i + 1)); done
# (same_t.sh's own verdicts are printed, not counted: under rgb the shell's text differs, which is what is measured)
for v in none rgb; do SAME_HEAD=$HD FONTCONFIG_FILE=$T/$v.conf sh $HERE/same_t.sh "$OUT/$v" $C $BIN > "$OUT/$v.log" 2>&1; echo "== fontconfig asks for $v"; grep -E '^(PASS|FAIL)' "$OUT/$v.log" | cut -c1-110; done
python3 $HERE/subpix165.py "$OUT" | tee "$OUT/table.txt"
set -- $(awk '/\.win page/ {a += $3; b += $4; if ($6 != "%") next; s += $3 * $5 / 100} END {print a + 0, b + 0, int(s)}' "$OUT/table.txt")
ok "1. Chromium follows fontconfig here ($1 points in windows' pages)" "$([ "$1" -gt 2000 ] && echo 1)" "$*"
ok "2. a window's page on Native follows it as Chromium's does ($3 of these in Native too, $2 in all)" "$([ "$1" -gt 2000 ] && [ $(($3 * 2)) -gt "$1" ] && echo 1)" "$*"
exit $R
