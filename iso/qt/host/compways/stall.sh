P=$S/compproto; B=$S/b; export DISPLAY=:87; z() { timeout $1 tail -f /dev/null; }
xs() { Xvfb :87 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 & XP=$!; z 1; }
for v in "--same-loop --stall 500 --every 1500" "--stall 500 --every 1500"; do xs; $P --comp off --spawn 5 --load scroll --secs 9 >/dev/null & LP=$!; z 1.5; $B/compways $v --secs 6 --xpid $XP </dev/null | tail -1; kill $LP $XP; wait 2>/dev/null; done
echo "== the overlay and windows raised or made after it; the pointer; killing the compositor by its window from another connection"
xs; $B/w 100 100 600 400 cc0000 0 60 & z .5; mkfifo $S/ff 2>/dev/null; (sleep_=1; exec 3<>$S/ff; $B/compways --secs 60 --xpid $XP <$S/ff > $S/cw.out & echo $! > $S/cw.pid); z 1; OV=$(sed -n 's/up ovl=/0x/p' $S/cw.out)
$B/w 300 300 600 400 00cc00 0 60 & z .5; A=$(xdotool search --name testw | tail -1); xdotool windowraise $A; z .3
xwininfo -root -tree | grep -v child | sed -n 1,12p; echo overlay $OV; xdotool mousemove 350 350 getmouselocation; echo "pixels: $($P --probe 350,350 150,150)"
xwininfo -id $OV | grep -E 'Override|Map State|Corner|geometry'
echo "== wedged: what the screen does, and what XKillClient of the overlay / of a window of its own does"
$B/samp 3 350,350 1000,350 & SP=$!; z .3; echo wedge > $S/ff; z .4; xdotool windowmove $A 900 300; z .6; timeout 2 xkill -id $OV 2>&1 | tail -1; wait $SP
kill -9 $(cat $S/cw.pid); z .3; echo "after kill -9: $($P --probe 350,350 1000,350)"; kill $XP
