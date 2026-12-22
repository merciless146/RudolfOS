#!/bin/bash
# track C2's measurement on GitHub's runner: the Gamepad API on Chromium, bare WebKitGTK, Lite (rudolf-webkit), Native
H=$(cd "$(dirname "$0")" && pwd); R=$1; mkdir -p $R; R=$(cd $R && pwd); REPO=$H/../../..
python3 $H/srv.py 8600 $R & SRV=$!
Xvfb :86 -screen 0 1280x800x24 -nolisten tcp & XV=$!; export DISPLAY=:86; timeout 2 tail -f /dev/null
run() { # name, command...
  local n=$1; shift; echo "== $n"; sudo python3 $H/vpads.py 22 > $R/$n.pads.log 2>&1 & VP=$!; timeout 2 tail -f /dev/null
  ls -l /dev/input/ > $R/$n.nodes.txt; timeout 40 "$@" > $R/$n.engine.log 2>&1; echo "exit $?" >> $R/$n.engine.log
  wait $VP; timeout 1 tail -f /dev/null; ls $R; }
sudo python3 $H/uhidpad.py 200 > $R/uhid.log 2>&1 & UH=$!
run chromium node $H/chr.js "http://127.0.0.1:8600/?ms=19000#chromium" 21000
run webkitgtk python3 $H/wk.py "http://127.0.0.1:8600/?ms=19000#webkitgtk" 21000
gcc -O2 -Wno-deprecated-declarations -o /tmp/rudolf-webkit $REPO/iso/sys/rudolf-webkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) && \
 run lite timeout 24 /tmp/rudolf-webkit "http://127.0.0.1:8600/?ms=19000#lite"
gcc -O2 -Wno-misleading-indentation -Wno-deprecated-declarations -o /tmp/rudolf-native $REPO/iso/sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$R/native.cc && \
 { cp $H/page.html $H/page0.html; sed -i 's/location.hash.slice(1)||.x./"native"/; s/get(.ms.)||20000/get("ms")||19000/' $H/page.html; run native timeout 24 /tmp/rudolf-native --base=http://127.0.0.1:8600; cp $H/page0.html $H/page.html; }
sudo kill $UH 2>/dev/null; kill $SRV $XV
for f in $R/*.json; do echo "### $f"; python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(json.dumps(d,indent=1)[:6000])" $f; done
grep -h -i -E "gamepad|manette|permission|udev|joy|hidraw" $R/*.engine.log | cut -c1-220 | sort | uniq -c | sort -rn | head -60; cat $R/uhid.log; udevadm info -q property -n /dev/input/js0 2>/dev/null | head -30; ls -l /dev/hidraw* /dev/input
