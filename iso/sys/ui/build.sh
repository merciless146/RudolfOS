#!/bin/sh
# librudolf-ui and a program that uses it, built as the release builds them (1.6.2, docs/plan-1.6.2.md Part 39):
#   sh build.sh WORKDIR OUTPUT SOURCE [GCC FLAGS...]
# WORKDIR gets mkui.py's header (the page's styles and language tables, rudolf-native's own code) and librudolf-ui's object;
# SOURCE is ui-sample (the test's sample window) or an app in iso/sys/apps (taskmgr: /usr/bin/rudolf-taskmgr): NAME.c with its parts,
# NAME_PART.c (settings: settings_about.c...), and, when there is one, NAME's own generated header made by mkNAME.py in WORKDIR
# (WORKDIR/NAME-gen.h: what the app reads from the page at build time, as mkui.py's). Extra flags (the
# release's hardening, systools/hardflags.sh) are given to every gcc. Fails on any warning with RUI_WERROR=1.
# A native program's FILE moves in 4 KB pages -- every load segment starts on one -- so a few dozen bytes of code can
# show as 4 or 8 KB in its size: the program's .text (readelf -S) is the measure of the code, not the file's.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); W=$1; OUT=$2; SRC=$3; shift 3
mkdir -p "$W"
python3 "$HERE/mkui.py" "$W/rui-gen.h"
case "$SRC" in ui-sample) S=$HERE/ui-sample.c;; *) S=$HERE/../apps/$SRC.c;; esac
[ -f "$S" ] || { echo "build.sh: no $S"; exit 1; }
case "$SRC" in ui-sample) ;; *) for p in "$HERE/../apps/${SRC}"_*.c; do [ -f "$p" ] && S="$S $p"; done
	G=$HERE/../apps/mk$SRC.py; [ -f "$G" ] && { python3 "$G" "$W/$SRC-gen.h" || exit 1; } ;; esac
WE=""; [ "${RUI_WERROR:-0}" = 1 ] && WE=-Werror
CF="-O2 -Wall -Wextra -Wno-unused-parameter -Wno-missing-field-initializers -Wno-sign-compare -Wno-misleading-indentation -Wno-deprecated-declarations $WE"
# 1.6.3 (docs/plan-1.6.3.md Part 3): Settings, all of its 22 pages in one program, is built for size. At -O2 it was 1126 KB,
# over a native app's 1 MB budget (systools/ci_release.sh, docs/plan-1.6.2.md Part 39); -Os with the sections nothing uses
# makes it 991 KB with every page, label and string kept. Measured on the same tree built as the release builds it (hardened,
# stripped, 2026-11-28): -O2 1126 KB, -O2 with the sections 1110, -Os 1003, -Os with the sections 991. Every caller of this
# script -- the release, the tests, native-apps-check.yml -- builds it the same way this way.
# (1.6.3 Part 3, native-settings-gaps: Display's previews drawn as the page draws them -- the lock screen's and the screen saver's
# Preview, the eight icons, the title bars' looks, Displays' arrangement, Choose from my files… -- took it from 1,039,752 bytes to
# 1,093,032, over the budget. Without the
# unwind tables (.eh_frame: what a C++ exception or a debugger's backtrace walks; Settings is C, throws nothing, and cancels no thread)
# it is 90 KB smaller: 2026-12-03, the same tree, 1,093,032 bytes with them and 1,002,920 without. The hardening (hardflags.sh) is all kept:
# the stack protector, FORTIFY_SOURCE, CET's branch protection, PIE, RELRO and BIND_NOW, as hardcheck.py checks)
# (1.6.3, the pre-beta sweep 2026-12-05: the Display Properties' preview of the transitions -- the page's trpvDraw, Part 18 item 3
# and Part 34 -- is the page's Litepoint scene code in C, and it took Settings from 1,027,408 bytes stripped to 1,043,792 here:
# on GitHub's runner, 1,011 KB to 1,031 KB, over the 1 MB budget (ci_release.sh step 12, native-apps-check.yml). The preview stays
# (Display Properties' suites are drawn on this desktop, so Settings must show them); the build gives the bytes back instead: linked
# with LTO (the whole program seen at once: -Os inlines less and dead code goes) and without the padding that puts code's and
# data's pages apart (-z noseparate-code). Measured the same day, the same tree, hardened and stripped: 1,043,792 bytes before,
# 1,027,440 after (text 562,312 -> 552,381 bytes). The hardening flags are untouched, and hardcheck.py checks them on every build.)
# (1.6.5: the Graphics driver section took it to 1,154,632 bytes, 1,199 over. Its tables of words are thousands of addresses to be put right at
# the start, 24 bytes each on the disk: packed (DT_RELR, which glibc reads since 2.36; the image's is the builder's, 2.39) it is 999,056,
# with the same hardening. x86-64 only: other linkers may not have it)
case "$SRC:$(uname -m)" in settings:x86_64) CF="$CF -Wl,-z,pack-relative-relocs";; esac
[ "$SRC" = settings ] && CF="$CF -Os -ffunction-sections -fdata-sections -Wl,--gc-sections -fno-asynchronous-unwind-tables -fno-unwind-tables -flto -Wl,-z,noseparate-code"
gcc $CF "$@" -I"$W" -I"$HERE" -c -o "$W/rudolf-ui.o" "$HERE/rudolf-ui.c" $(pkg-config --cflags gtk+-3.0 fontconfig)
gcc $CF "$@" -I"$W" -I"$HERE" -o "$OUT" $S "$W/rudolf-ui.o" $(pkg-config --cflags --libs gtk+-3.0 fontconfig) -lX11 -lm
