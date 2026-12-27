# compways: the ways to build the native desktop's compositor, measured (1.6.5 Part 11)
Never to be merged. The numbers and what was chosen are in docs/compositor-1.6.5.md. Rough scripts, kept so that the numbers can be taken again.

    export S=$(mktemp -d); mkdir $S/b; cp * $S/b; cd $S/b
    for f in w once samp d32 sel; do gcc -O2 -o $f $f.c -lX11; done; gcc -O2 -shared -fPIC -o pl.so pl.c -ldl
    gcc -O2 -Wno-deprecated-declarations -o csd csd.c $(pkg-config --cflags --libs gtk+-3.0)
    gcc -O2 -o compways compways.c $(pkg-config --cflags --libs cairo cairo-xcb) -lxcb -lxcb-composite -lxcb-damage -lxcb-present -lxcb-render -lxcb-render-util -lxcb-shape -lxcb-xfixes -lpthread
    # $S/compproto: iso/qt/host/fixtures/compproto.c built; $S/rudolf-native: rudolf-native built

painters.sh (what is painted, by what) · stall.sh (its own thread or not; the overlay) · fullscreen.sh · screen_memory.sh (the screen's size; windows not shown) · d32 (32-bit windows in 24-bit frames)
· shell_turns.sh with PRE=$S/b/pl.so (how long the shell's thread is away from its loop) · announced.sh (_NET_WM_CM_S0 owned). nat.sh starts the native desktop signed in (run from the repository).
