#!/bin/sh
# 1.6.4 Part 17, item 2 (docs/plan-1.6.4.md): WebRTC's IP handling policy, which the session gives every Chromium that shows Oracle's
# tabs. In a network namespace of its own, this computer has a private address (192.168.77.2/24, its default route through .1: a home
# network's), which a site must not be given:
#   1. the session: oracle_chrome and Standard's desktop Chromium carry RTCPOL (default_public_interface_only), tor_chrome
#      disable_non_proxied_udp, each by the switch Chromium reads (--webrtc-ip-handling-policy; no "--force-…" left); and
#      fp164_chromium.js's flags are the session's
#   2. without the policy (FP_RTC=0), Chromium's own tabs give the private address (so this setup can show it: what item 1 found)
#   3. with the session's flags: no address of this computer's in Chromium's own tabs (normal, private), a Tor window with the command
#      line's policy alone (no Preferences, FP_TOR_PREFS=0), and Oracle's real tabs (the shell's <controlledframe>s: an account's
#      and a private window's, fp164_shell.js); no host candidate at all
# Needs root (unshare: a network namespace), ip, Xvfb, python3, gcc, python3-cryptography and node with Playwright's Chromium (CHROME).
#   sh fp164_rtc_t.sh      (ports 8674-8676 and display :171, inside its own network namespace; stops only what it started)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in ip unshare Xvfb python3 gcc node; do command -v $x >/dev/null || { echo "SKIP: needs $x"; exit 0; }; done
node -e "require('playwright')" 2>/dev/null || { echo "SKIP: needs Playwright"; exit 0; }
[ -z "$FPRTC_INNER" ] && exec env FPRTC_INNER=1 unshare -n sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); S=$REPO/iso/sys/root/usr/lib/rudolf/session
T=$(mktemp -d /tmp/fp164rtc.XXXXXX); P=8674; DSP=:171; PIDS=""
cleanup() { for p in $PIDS; do kill $p 2>/dev/null; done; pkill -f "$T/" 2>/dev/null; rm -rf $T; }
trap cleanup EXIT; trap "exit 1" INT TERM
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
ip link set lo up
ip link add fr0 type veth peer name fr1 2>/dev/null || { echo "SKIP: no veth adapters here"; exit 0; }
ip addr add 192.168.77.2/24 dev fr0; ip addr add 192.168.77.1/24 dev fr1; ip link set fr0 up; ip link set fr1 up
ip route add default via 192.168.77.1 dev fr0

# 1. the session
fn() { sed -n "/^$1() {/,/^}/p" $S; }
pol=$(sed -n 's/^RTCPOL=//p' $S)
ok "1. the session: RTCPOL is WebRTC's IP handling policy, default public interface only" "$([ "$pol" = --webrtc-ip-handling-policy=default_public_interface_only ] && echo 1)" "$pol"
ok "1. oracle_chrome (Oracle's own Chromium: Native's, the encrypted setting's) gives it" "$(fn oracle_chrome | grep -q ' \$RTCPOL ' && echo 1)"
ok "1. Standard's desktop Chromium (its shell holds Oracle's tabs) gives it" "$(grep -A12 'exec \$LAUNCH /opt/chromium/chrome --rudolf-kiosk --class=RudolfDesktop' $S | grep -q ' \$RTCPOL ' && echo 1)"
ok "1. tor_chrome: disable_non_proxied_udp, by the switch Chromium reads" "$(fn tor_chrome | grep -q -- '--webrtc-ip-handling-policy=disable_non_proxied_udp' && echo 1)"
ok "1. no --force-webrtc-ip-handling-policy left (Chromium has no such switch)" "$(grep -q -- '--force-webrtc' $S || echo 1)"
fl=$(cd $HERE && node -e "const F=require('./fp164_chromium.js');console.log(F.ORACLE.join(' ')+'|'+F.TOR.join(' '))" x x x)
ok "1. the test's flags are the session's (fp164_chromium.js)" "$(echo "$fl" | grep -q -- "$pol.*|.*--webrtc-ip-handling-policy=disable_non_proxied_udp" && echo 1)" "$fl"

python3 $HERE/fp164_srv.py $P $T/out --socks $((P + 1)) --desk $((P + 2)) $T/out/desk.html > $T/srv.log 2>&1 & PIDS="$PIDS $!"
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & PIDS="$PIDS $!"
i=0; until grep -q ready $T/srv.log 2>/dev/null || [ $i -gt 40 ]; do timeout 0.25 tail -f /dev/null; i=$((i + 1)); done
timeout 1 tail -f /dev/null
# what a set of answers gave: every WebRTC address and candidate type, one line each (file: addresses kinds types)
rtc() { for f in "$@"; do [ -s "$f" ] || { echo "$(basename $f) MISSING"; continue; }
	python3 -c "import json,sys;v=json.load(open(sys.argv[1]))['surfaces']['webrtc']['v'];print(sys.argv[1].split('/')[-1],v.get('addresses'),v.get('kinds'),v.get('types'))" "$f"; done; }
none() { echo "$1" | grep -q MISSING && return 1; echo "$1" | cut -d' ' -f2- | grep -q -E '192\.168\.77\.|private|mdns|loopback|host' && return 1; return 0; }

# 2. without the policy (the answers are posted to the server's folder, $T/out, and moved aside after)
D=$T/out
FP_RTC=0 DISPLAY=$DSP timeout 300 node $HERE/fp164_chromium.js $P $((P + 1)) $D "${CHROME:--}" normal > $T/before.log 2>&1
r=$(rtc $D/chromium-normal-s1-a.json $D/chromium-normal-s1-b.json)
ok "2. without the policy, Chromium's own tabs give this computer's private address (this setup can show it)" "$(echo "$r" | grep -c '192\.168\.77\.2' | grep -qx 2 && echo 1)" "$r $(tail -5 $T/before.log)"
mv $D $T/before; mkdir -p $D

# 3. with the session's flags
FP_TOR_PREFS=0 DISPLAY=$DSP timeout 400 node $HERE/fp164_chromium.js $P $((P + 1)) $D "${CHROME:--}" > $T/with.log 2>&1
for m in normal private tor; do
	r=$(rtc $D/chromium-$m-s1-a.json $D/chromium-$m-s1-b.json $D/chromium-$m-s2-a.json $D/chromium-$m-s2-b.json)
	w="Chromium's own tabs, $m windows"; [ $m = tor ] && w="a Tor window with the command line's policy alone (no Preferences)"
	ok "3. $w: no address of this computer's, no host candidate (two sites, two sessions)" "$(none "$r" && echo 1)" "$r $(tail -5 $T/with.log)"
done
# fp164_shell.js PORT SOCKS DESKPORT OUT [CHROME] [RUDOLF-LAUNCH] [MODES] (since items 3 and 4: the real shell, its desktop the stand-in on DESKPORT)
DISPLAY=$DSP timeout 300 node $HERE/fp164_shell.js $P $((P + 1)) $((P + 2)) $D "${CHROME:--}" - normal > $T/shell.log 2>&1
for m in normal private; do
	r=$(rtc $D/shell-$m-s1-a.json $D/shell-$m-s1-b.json $D/shell-$m-s2-a.json $D/shell-$m-s2-b.json)
	w="an account's"; [ $m = private ] && w="a private window's"
	ok "3. Oracle's real tabs (the shell's controlled frames), $w: no address of this computer's, no host candidate" "$(none "$r" && echo 1)" "$r $(tail -8 $T/shell.log)"
done
echo "$((N - F))/$N passed"; [ $F = 0 ]
