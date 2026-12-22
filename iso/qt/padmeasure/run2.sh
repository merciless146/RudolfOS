#!/bin/bash
# second pass: Chromium with one kind at a time (its own log), Native's log
H=$(cd "$(dirname "$0")" && pwd); R=$1; mkdir -p $R; R=$(cd $R && pwd); REPO=$H/../../..
python3 $H/srv.py 8600 $R & SRV=$!
Xvfb :86 -screen 0 1280x800x24 -nolisten tcp 2>/dev/null & XV=$!; export DISPLAY=:86; timeout 2 tail -f /dev/null
for k in 0 1 2 3; do
  echo "== chromium kind $k"; sudo PADS=$k NOHOT=1 python3 $H/vpads.py 12 > /dev/null 2>&1 & VP=$!; timeout 2 tail -f /dev/null
  DEBUG=pw:browser timeout 30 node $H/chr.js "http://127.0.0.1:8600/?ms=8000#chr$k" 9000 > $R/chr$k.log 2>&1; wait $VP
  grep -i -E "gamepad|hid|udev|joy|evdev|nintendo|xbox|dualsense|dualshock" $R/chr$k.log | cut -c1-240 | sort | uniq -c | sort -rn | head -25
  python3 $H/sum.py $R/chr$k.json
done
gcc -O2 -Wno-misleading-indentation -Wno-deprecated-declarations -o /tmp/rudolf-native $REPO/iso/sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$R/native.cc; echo "native cc: $?"; tail -5 $R/native.cc
cp $H/page.html $H/page0.html; sed -i 's/location.hash.slice(1)||.x./"native"/' $H/page.html
sudo python3 $H/vpads.py 22 > /dev/null 2>&1 & VP=$!; timeout 2 tail -f /dev/null
timeout 26 /tmp/rudolf-native --base=http://127.0.0.1:8600 > $R/native.log 2>&1; echo "native exit $?"; wait $VP; cp $H/page0.html $H/page.html
grep -v -i "keysym\|xkbcomp" $R/native.log | head -40; python3 $H/sum.py $R/native.json
kill $SRV $XV
