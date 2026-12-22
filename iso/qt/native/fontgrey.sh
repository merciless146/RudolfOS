#!/bin/sh
# fontgrey.sh - (1.6.4 Part 27, the owner's choice (a), 2026-12-22) a check's machine draws text as Rudolf OS does: its own
# 12-unhinted-grayscale.conf (grey, unhinted) put in /etc/fonts/conf.d, for Chromium and Native alike, before a Native-against-
# Chromium comparison. For GitHub's runner (sudo); prints what fontconfig then answers for the desktop's sans-serif text.
# The file sets what the image's own does (read on the ThinkPad, 2026-12-22: antialias, no hinting, rgba none, lcdnone). No script
# in this repository writes it: most likely it came in with /etc/fonts from the machine a base layer was built on (mkrootfs.sh
# copies /etc/fonts whole; the build sandboxes Claude's sessions use have this very file). GitHub's
# runner's Ubuntu asks for subpixel text (10-sub-pixel-rgb.conf), which Chromium follows and Native draws grey in its page's
# composited layers: 2-4.5 % of a picture full of text. Chromium's pictures are still taken live in the same run; no limit and
# no reference changed. Subpixel text on Native: docs/plan-1.6.5.md Part 13.
# Copyright (C) 2026 Rudolf OS contributors.  GPL-2.0-or-later.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
sudo install -m 644 "$HERE/12-unhinted-grayscale.conf" /etc/fonts/conf.d/12-unhinted-grayscale.conf
sudo fc-cache -f >/dev/null
v=$(fc-match -v sans-serif | grep -E '^\s*(antialias|hinting|hintstyle|rgba|lcdfilter):' | tr -s ' \t' ' ' | tr '\n' ';')
echo "fontgrey.sh: sans-serif now$v"
case "$v" in *"rgba: 5"*|*"rgba: 0"*) ;; *) echo "fontgrey.sh: fontconfig still asks for subpixel text" >&2; exit 1;; esac
