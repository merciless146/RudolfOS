DSP=:85; PORT=8665; . $S/b/nat.sh; B=$S/b; CH=$(NODE_PATH=$(npm root -g) node -e "console.log(require('playwright').chromium.executablePath())")
for sel in 0 1; do [ $sel = 1 ] && { $B/sel & SL=$!; z .5; }; echo "== _NET_WM_CM_S0 owned: $sel"
$B/csd & CP=$!; z 2; w=$(xdotool search --name '^Csd$' | tail -1); xprop -id $w _GTK_FRAME_EXTENTS _MOTIF_WM_HINTS; xwininfo -id $w | grep -E 'geometry|Depth|Width|Height' ; grep -E 'clientcsd|testw|Csd' $D/state | head -4; import -window root $S/sel-csd-$sel.png; kill $CP
rm -rf $D/chp; $CH --no-sandbox --user-data-dir=$D/chp --no-first-run --window-size=700,450 --window-position=100,100 --app=data:text/html,hello >/dev/null 2>&1 & CP=$!; z 6; w=$(xdotool search --onlyvisible --class chrom | tail -1); xprop -id $w _GTK_FRAME_EXTENTS _MOTIF_WM_HINTS; xwininfo -id $w | grep -E 'Depth|Width|Height'; grep '^client' $D/state | tail -2; import -window root $S/sel-ch-$sel.png; kill $CP; z 1; done
kill $NP $RDP $XV $SL
