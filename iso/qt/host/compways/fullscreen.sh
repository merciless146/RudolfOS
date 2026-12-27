# a full-screen window drawing 60 times a second (compproto's scroll load made over a full-screen one is not full; so: glx-less "game" = once + video)
P=$S/compproto; B=$S/b; export DISPLAY=:87; z() { timeout $1 tail -f /dev/null; }; rm -f $S/fg; mkfifo $S/fg; exec 3<>$S/fg
for f in safe hole; do Xvfb :87 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 & XP=$!; z 1; $B/w 0 0 1920 1080 cc0000 1 60 & z .4; $B/once 0 0 1920 1080 0000cc 1 40 & z 1; $B/compways --secs 40 --fs $f --xpid $XP <$S/fg >$S/cw.out & z 1
echo "== $f: a small window (green) over a full-screen one, five times: the middle, a corner, inside the small one"; $B/samp 5 960,540 5,5 150,150 | tail -14 & SP=$!; for i in 1 2 3 4 5; do $B/w 100 100 300 200 00cc00 1 0.4 & z .8; done; wait $SP
echo quit > $S/fg; z .5; tail -1 $S/cw.out; kill $XP; z .5; done
