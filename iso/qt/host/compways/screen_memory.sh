# the X screen made larger and smaller, and a second monitor, under Xorg's dummy driver; the overlay follows?
B=$S/b; export DISPLAY=:84; z() { timeout $1 tail -f /dev/null; }
printf 'Section "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Virtual 8192 4096\n EndSubSection\nEndSection\n' > $S/xorg.conf
Xorg :84 -config $S/xorg.conf -noreset -nolisten tcp -logfile $S/xorg.log >/dev/null 2>&1 & XP=$!; z 3
xrandr --output DUMMY0 --mode 1920x1080 --pos 0x0 --primary; $B/w 100 100 600 400 cc0000 0 60 & z .5
rm -f $S/ff; mkfifo $S/ff; exec 3<>$S/ff; $B/compways --secs 40 --xpid $XP <$S/ff >$S/cw.out & z 1; OV=$(sed -n 's/up ovl=/0x/p' $S/cw.out); xwininfo -id $OV | grep geometry
xrandr --addmode DUMMY1 1280x800 && xrandr --fb 3200x1080 --output DUMMY1 --mode 1280x800 --pos 1920x0; z 1; echo "after a second monitor:"; xwininfo -id $OV | grep geometry; xdpyinfo | grep dimensions; xwininfo -root | grep geometry
$B/w 2500 100 300 200 00cc00 1 20 & z 1; echo "a window on the second monitor: $($S/compproto --probe 2600,150 200,200)  (the bench keeps its first size)"; echo quit > $S/ff; z .5; cat $S/cw.out; kill $XP
echo "== the pictures of windows not shown: the X server's memory"
Xvfb :87 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 & XP=$!; z 1; export DISPLAY=:87; r() { awk '/VmRSS/{printf "%.1f MB", $2/1024}' /proc/$XP/status; }; echo "before $(r)"
for i in 1 2 3 4 5; do $B/w 0 0 1920 1040 ${i}03030 0 60 & done; z 1; echo "five maximized, no compositor $(r)"; $B/compways --secs 60 <$S/ff >$S/cw.out & z 1.5; echo "with it $(r)"
for w in $(xdotool search --name testw | tail -4); do xdotool windowunmap $w; done; z 1; echo "four unmapped (minimized or on another workspace) $(r)"; for w in $(xdotool search --name testw | tail -4); do xdotool windowmap $w; done; z 1; echo "mapped again $(r)"; echo quit > $S/ff; z .5; cat $S/cw.out; kill $XP
