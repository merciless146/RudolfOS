#!/bin/sh
# 1.6.4 Part 17, items 1 and 2 (docs/plan-1.6.4.md): Oracle's fingerprint, measured with Rudolf OS's own test page (fptest164.html; no
# outside service): Oracle's Chromium (fp164_chromium.js: Chromium's own tabs in normal, private and Tor windows, with the session's
# flags; Standard's and Native's Oracle are this Chromium), Oracle's real tabs in it (fp164_shell.js, "shell": the shell's
# <controlledframe>s, an account's and a private window's) and Lite's real rudolf-webkit tabs (fp164_lite.py: normal and private), each
# in two sessions on two sites
# (127.0.0.1 and 127.0.0.2), then checked and summed up (fp164_report.py, OUT/fp164.md). Needs Xvfb, python3, and node with
# Playwright's Chromium (CHROME, or Playwright's own) for Chromium; gcc and WebKitGTK's headers for Lite (or RUDOLF-WEBKIT given).
#   sh fp164_t.sh [OUT] [chromium,shell,lite] [RUDOLF-WEBKIT]   (ports 8670-8672 unless FP_PORT; display :170 unless FP_DSP; stops only what it started)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/fp164.XXXXXX); OUT=${1:-$T/out}; ENG=${2:-chromium,shell,lite}; BIN=$3
P=${FP_PORT:-8670}; DSP=${FP_DSP:-:170}; mkdir -p "$OUT" && cd "$OUT" && rm -rf ./*.json ./socks.log ./profile-normal ./profile-shell ./home-lite && cd - >/dev/null || exit 1; OUT=$(cd "$OUT" && pwd)
command -v Xvfb >/dev/null || { echo "SKIP: needs Xvfb"; exit 0; }
case ,$ENG, in *,lite,*) if [ -z "$BIN" ]; then
	if pkg-config --exists webkit2gtk-4.1 gtk+-3.0 2>/dev/null; then BIN=$T/rudolf-webkit
		gcc -O2 -w -o $BIN $HERE/../../sys/rudolf-webkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-webkit"; exit 1; }
	else echo "NOTE no WebKitGTK headers: Lite left out"; ENG=$(echo ,$ENG, | sed 's/,lite,/,/;s/^,//;s/,$//'); fi; fi;; esac
case ,$ENG, in *,chromium,*|*,shell,*) node -e "require('playwright')" 2>/dev/null || { echo "NOTE no Playwright: Chromium left out"; ENG=$(echo ,$ENG, | sed 's/,chromium,/,/;s/,shell,/,/;s/^,//;s/,$//'); };; esac
case ,$ENG, in *,shell,*) python3 -c 'import cryptography' 2>/dev/null && command -v gcc >/dev/null || { echo "NOTE no gcc or python3-cryptography (mkiwa.py): the shell's tabs left out"; ENG=$(echo ,$ENG, | sed 's/,shell,/,/;s/^,//;s/,$//'); };; esac
[ -n "$ENG" ] || { echo "SKIP: neither engine can run here"; exit 0; }
python3 $HERE/fp164_srv.py $P "$OUT" --socks $((P + 1)) --desk $((P + 2)) "$OUT/desk.html" > $T/srv.log 2>&1 & SV=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
trap 'kill $SV $XV 2>/dev/null; pkill -f "$T/" 2>/dev/null; rm -rf $T' EXIT
i=0; until grep -q ready $T/srv.log 2>/dev/null || [ $i -gt 40 ]; do timeout 0.25 tail -f /dev/null; i=$((i + 1)); done
timeout 1 tail -f /dev/null
case ,$ENG, in *,chromium,*) DISPLAY=$DSP timeout 600 node $HERE/fp164_chromium.js $P $((P + 1)) "$OUT" "${CHROME:--}";; esac
case ,$ENG, in *,shell,*) DISPLAY=$DSP timeout 300 node $HERE/fp164_shell.js $P "$OUT" "${CHROME:--}";; esac
case ,$ENG, in *,lite,*) DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1 timeout 600 python3 $HERE/fp164_lite.py "$BIN" $P $((P + 2)) "$OUT";; esac
python3 $HERE/fp164_report.py "$OUT" "$ENG"; r=$?
echo "answers and the summary: $OUT (fp164.md)"; exit $r
