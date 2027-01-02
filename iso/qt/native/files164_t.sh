#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md, track A2 item 17 and "Track NF"; docs/plan-1.6.3.md Part 27): the native File Explorer, rudolf-files, against the
# page's in Chromium (files164_t.js: each view compared, the same orders and choices, a very large home, names made to break it, what it asks of
# rudolfd, its memory), built as the release builds it (iso/sys/ui/build.sh). Needs Xvfb, xdotool, ImageMagick, python3 with PIL, node with
# Playwright's Chromium, gcc and GTK 3's headers.   sh files164_t.sh [OUT] [CASES: look,behave,big,recent,odd,refuse,desktop,vision,side,list,hidden,address,search,tabs,lang,langlook,sure,make,shell,memory] [RUDOLF-FILES]
HERE=$(cd "$(dirname "$0")" && pwd); R=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/fx_t.XXXXXX); PORT=${FX_PORT:-8697}; DSP=${FX_DSP:-:97}
OUT=${1:-$T/out}; ONLY=$2; BIN=$3
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-files
	RUI_WERROR=1 sh $R/iso/sys/ui/build.sh $T/ui $BIN files 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	[ -s $T/cc ] && { echo "FAIL rudolf-files builds with warnings:"; cat $T/cc; exit 1; }
fi
# (the native shell, for the case that starts it from there: built here when WebKitGTK's headers are; FX_NATIVE: one built already)
if [ -z "$FX_NATIVE" ] && pkg-config --exists webkit2gtk-4.1 2>/dev/null; then gcc -O2 -Wno-deprecated-declarations -o $T/rudolf-native $R/iso/sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/ncc && export FX_NATIVE=$T/rudolf-native || { cat $T/ncc; echo "FAIL build rudolf-native"; exit 1; }; fi
# (lang: with the fonts Rudolf OS has alone, fonts-lang-test.conf; where Noto Sans CJK is not there, with whatever is)
FONTS=$HERE/fonts-test.conf; case ",${ONLY:-lang}," in *,lang*) if fc-list : family | grep -q 'Noto Sans CJK'; then FONTS=$T/fonts.conf; mkdir -p $T/fonts
	fc-list : file | sed 's/: *$//' | grep -E '/(DejaVuSans(-Bold)?\.ttf|NotoSansCJK-(Regular|Bold)\.ttc|TwemojiMozilla\.ttf|NotoColorEmoji\.ttf)$' | while read -r f; do ln -sf "$f" $T/fonts/; done
	sed "s#@DIR@#$T/fonts#" $HERE/fonts-lang-test.conf > $FONTS; echo "fonts: $(FONTCONFIG_FILE=$FONTS fc-list : file | sed "s#.*/##; s#:.*##" | sort -u | tr "\n" " ")"; fi;; esac
export FONTCONFIG_FILE=$FONTS; D=$T/d; mkdir -p $D; node $R/iso/qt/host/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
python3 - "$D" <<'Y'
import json, sys; D = sys.argv[1]; k = json.load(open(D + '/keys.json'))['Ann']
json.dump({'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin'}, open(D + '/session', 'w'))
Y
python3 $HERE/same_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
trap 'kill $RDP $XV 2>/dev/null; rm -rf $T/d $T/fonts $T/fonts.conf $T/ui $T/cc $T/ncc $T/rudolf-files $T/rudolf-native' EXIT
i=0; while [ $i -lt 40 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
node $HERE/files164_t.js $BIN $D $OUT $PORT $DSP $ONLY; r=$?
echo "pictures: $OUT"; exit $r
