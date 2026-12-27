# painters, occlusion, loop; loads from compproto (its own windows and load, no compositor)
P=$S/compproto; B=$S/b
xs() { Xvfb :87 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 & XP=$!; timeout 1 tail -f /dev/null; }
export DISPLAY=:87
for round in 1 2; do for load in scroll video; do for v in "--painter raw --occl 0" "--painter raw --occl 1" "--painter cairo --occl 1"; do
 xs; $P --comp off --spawn 5 --maxed --load $load --secs 9 >/dev/null & LP=$!; timeout 1.5 tail -f /dev/null; echo -n "$load "; $B/compways $v --secs 6 --xpid $XP </dev/null | tail -1; kill $LP $XP; wait 2>/dev/null; done; done; done
