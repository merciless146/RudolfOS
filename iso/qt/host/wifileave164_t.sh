#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 16, item 5): the owner's ThinkPad left its Wi-Fi three times in a minute (2026-12-20,
# "deauthenticating ... by local choice (Reason: 3=DEAUTH_LEAVING)") with nothing saying what asked, and ran two udhcpc
# for each of its Ethernet ports.
#   A. wifi.sh never starts a second wpa_supplicant beside one that is running but slow to answer (two on one adapter
#      throw each other off the network), and says in wifi.log what asked for each disconnect, join and restart.
#   B. wifi-event names each time the Wi-Fi leaves its network: the kernel's words, what in Rudolf OS asked (or that
#      nothing did), the adapter down, rfkill, wpa_supplicant's ignore list, the driver's messages; a health line.
#   C. netplug starts one udhcpc an adapter, however many times (start-up and udev's "add" at once) it is asked.
# Stand-ins for wpa_supplicant, wpa_cli, ip, udhcpc, dmesg and the health log; a stand-in /sys. Needs root (a private
# /run, in a mount namespace), as wifiadapter_t.sh.   sh wifileave164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (a private /run)"; exit 0; }
[ -z "$WLT_INNER" ] && exec env WLT_INNER=1 unshare -m sh -c 'mount -t tmpfs none /run && mkdir -p /run/rudolf && exec sh "$0"' "$0"
HERE=$(cd "$(dirname "$0")" && pwd); L=$HERE/../../sys/root/usr/lib/rudolf
T=$(mktemp -d); B=$T/bin; mkdir -p $B $T/state $T/run; LOG=$T/log; : > $LOG; export T LOG
# (only what this test started is stopped: the stand-ins' processes, found by this test's own folder)
cleanup() { for d in /proc/[0-9]*; do tr '\0' '\n' < $d/cmdline 2>/dev/null | grep -qF "$T/" && kill "${d#/proc/}" 2>/dev/null; done; rm -rf $T; }
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }

# ---- A. wifi.sh
# wpa_supplicant: WPA_STAYS=1 runs on (the one already there); otherwise it records that it was started
cat > $B/wpa_supplicant <<'X'
#!/bin/sh
[ "$WPA_STAYS" = 1 ] && { while :; do sleep 1; done; }
echo "start wpa_supplicant $*" >> $LOG
X
# wpa_cli: ping answers PONG only after $T/state/busy (a count) has run down; other commands are logged
cat > $B/wpa_cli <<'X'
#!/bin/sh
while [ $# -gt 0 ]; do case "$1" in -p) shift 2;; -i) I=$2; shift 2;; -a|-P) shift 2;; -B) shift;; *) break;; esac; done
case "$1" in
ping) b=$(cat $T/state/busy 2>/dev/null || echo 0); if [ "$b" = forever ]; then echo FAIL; elif [ "$b" -gt 0 ]; then echo $((b - 1)) > $T/state/busy; echo FAIL; else echo PONG; fi ;;
status) printf 'wpa_state=COMPLETED\nssid=Home\nbssid=bc:96:e5:88:1f:d9\nid=0\n' ;;
list_networks) printf 'network id / ssid / bssid / flags\n0\tHome\tany\t[CURRENT]\n' ;;
get_network) [ "$3" = bgscan ] && echo '"simple:30:-78:86400"' || echo FAIL ;;
"") echo "events $I" >> $LOG ;;
*) echo "wpa_cli $*" >> $LOG; echo OK ;;
esac
X
cat > $B/ip <<'X'
#!/bin/sh
case "$*" in "link show "*) echo "3: $3: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500";; *) echo "ip $*" >> $LOG;; esac
X
printf '#!/bin/sh\nexit 1\n' > $B/mountpoint; printf '#!/bin/sh\ntrue\n' > $B/iw
chmod +x $B/*
S=$T/sys; NET=$S/class/net; mkdir -p $NET/wlan0/wireless $S/devices/pci0000:00/0000:02:00.0 $S/bus/drivers/rtw_8822ce
ln -s $S/bus/drivers/rtw_8822ce $S/devices/pci0000:00/0000:02:00.0/driver; ln -s $S/devices/pci0000:00/0000:02:00.0 $NET/wlan0/device
echo e0:0a:f6:53:20:8f > $NET/wlan0/address
export RUDOLF_TEST_PATH=$B RUDOLF_WIFI_NET=$NET RUDOLF_WIFI_SEL=$T/wifi-adapter RUDOLF_WIFI_OFF=$T/radios-off RUDOLF_WIFI_PI=$T/ignore RUDOLF_WIFI_BANDS=$T/bands-off
WS="sh $L/wifi.sh"; R=/run/rudolf; starts() { grep -c "^start wpa_supplicant" $LOG; }
# the wpa_supplicant already running for wlan0 (as at start-up), with its pid file
WPA_STAYS=1 $B/wpa_supplicant -B -s -i wlan0 -c $R/wifi.conf -D nl80211 -P $R/wpa-wlan0.pid </dev/null >/dev/null 2>&1 &
echo $! > $R/wpa-wlan0.pid; sleep 0.3
# its event listener, running (a process of this test's)
sh -c 'while :; do sleep 1; done' "$T/listener" & echo $! > $R/wpa-ev-wlan0.pid
echo 2 > $T/state/busy; o=$($WS status 2>&1)
ok "A1. running but slow to answer (two pings): no second wpa_supplicant is started beside it" $([ "$(starts)" = 0 ] && echo 1 || echo 0) "$(cat $LOG)"
ok "A2. ...and the status comes once it answers" $(has "$o" "wpa_state=COMPLETED") "$o"
: > $R/wifi.log; o=$($WS status 2>&1)
ok "A3. an ordinary status asks nothing of the network and says nothing in wifi.log" $([ ! -s $R/wifi.log ] && [ "$(starts)" = 0 ] && echo 1 || echo 0) "$(cat $R/wifi.log)"
echo forever > $T/state/busy; t0=$(date +%s); o=$($WS scan 2>&1); rc=$?; t1=$(date +%s)
ok "A4. running and not answering at all: still not started again, and said (after about 8 s)" $([ "$(starts)" = 0 ] && [ $rc = 4 ] && [ $((t1 - t0)) -le 12 ] && grep -q "running but did not answer for 8 s: left as it is, not started again" $R/wifi.log && echo 1 || echo 0) "rc=$rc $((t1 - t0)) s; $o; $(cat $R/wifi.log)"
ok "A5. ...the person is told it is busy" $(has "$o" "The Wi-Fi service is busy") "$o"
kill $(cat $R/wpa-wlan0.pid); rm -f $R/wpa-wlan0.pid; sleep 0.2; echo 1 > $T/state/busy; : > $R/wifi.log
o=$($WS status 2>&1)
ok "A6. not running: it is started, and that is said" $([ "$(starts)" = 1 ] && grep -q "was not running: started" $R/wifi.log && echo 1 || echo 0) "$(cat $LOG; cat $R/wifi.log)"
echo 0 > $T/state/busy; : > $R/wifi.log
o=$($WS disconnect wlan0 2>&1)
ok "A7. a disconnect is said in wifi.log with what asked for it" $(grep -q "wlan0: disconnect (asked by " $R/wifi.log && echo 1 || echo 0) "$(cat $R/wifi.log)"
ok "A8. ...and kept, with its time, for wifi-event" $(awk -v n="$(date +%s)" '{exit !($1 >= n - 5 && $1 <= n)}' $R/wifi-asked-wlan0 && grep -q " disconnect (asked by " $R/wifi-asked-wlan0 && echo 1 || echo 0) "$(cat $R/wifi-asked-wlan0)"
RUDOLF_WIFI_ASKER="the hotspot (turned off)" $WS reconnect wlan0 >/dev/null 2>&1
ok "A9. the caller that says what it is is named (the hotspot)" $(grep -q "reconnect (joins only when off the network) (asked by the hotspot (turned off))" $R/wifi.log && echo 1 || echo 0) "$(cat $R/wifi.log)"
kill $(cat $R/wpa-ev-wlan0.pid); sleep 0.2; : > $R/wifi.log; $WS status >/dev/null 2>&1
ok "A10. the event listener found stopped is started again, and that is said" $(grep -q "event listener (wpa_cli) had stopped: started again" $R/wifi.log && grep -q "^events wlan0" $LOG && echo 1 || echo 0) "$(cat $R/wifi.log)"

# ---- B. wifi-event: naming each departure
E=$T/ev; mkdir -p $E/run $E/sys/class/rfkill/rfkill0
echo wlan > $E/sys/class/rfkill/rfkill0/type; echo 0 > $E/sys/class/rfkill/rfkill0/soft; echo 0 > $E/sys/class/rfkill/rfkill0/hard
mkdir -p $E/sys/class/net/wlan0; ln -s $S/devices/pci0000:00/0000:02:00.0 $E/sys/class/net/wlan0/device
EB=$T/ebin; mkdir -p $EB
printf '#!/bin/sh\ncat $T/dmesg 2>/dev/null\n' > $EB/dmesg
cat > $EB/wpa_cli <<'X'
#!/bin/sh
while [ $# -gt 0 ]; do case "$1" in -p|-i) shift 2;; *) break;; esac; done
case "$1" in status) echo "wpa_state=SCANNING";; bssid_ignore) cat $T/wign 2>/dev/null;; *) echo OK;; esac
X
cat > $EB/ip <<'X'
#!/bin/sh
case "$*" in "link show "*) if [ -e $T/down ]; then echo "3: wlan0: <BROADCAST,MULTICAST> mtu 1500"; else echo "3: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500"; fi;; esac
X
printf '#!/bin/sh\necho "$1|$2" >> $T/health\n' > $EB/health
chmod +x $EB/*
export WIFI_EVENT_PATH=$EB:/usr/bin:/bin WIFI_EVENT_RUN=$E/run WIFI_EVENT_GRACE=1 WIFI_EVENT_RETRY=1 WIFI_EVENT_PERSIST=$T/epi WIFI_EVENT_OFF=$T/eoff WIFI_EVENT_HEALTH=$EB/health WIFI_EVENT_SYS=$E/sys
EV="sh $L/wifi-event"; WL=$E/run/wifi.log
echo "$(date +%s) disconnect (asked by the desktop or Settings (a request to rudolfd: network < rudolf-rootd))" > $E/run/wifi-asked-wlan0
cat > $T/dmesg <<'X'
[   10.780866] wlan0: associated
[ 2690.829080] wlan0: deauthenticating from bc:96:e5:88:1f:d9 by local choice (Reason: 3=DEAUTH_LEAVING)
X
$EV wlan0 DISCONNECTED
ok "B1. the kernel's own words for the departure are in wifi.log" $(grep -q "the Wi-Fi left its network (wlan0: deauthenticating from bc:96:e5:88:1f:d9 by local choice (Reason: 3=DEAUTH_LEAVING))" $WL && echo 1 || echo 0) "$(cat $WL)"
ok "B2. ...with what in Rudolf OS asked for it (the disconnect, a moment before)" $(grep -q "asked by Rudolf OS: disconnect (asked by the desktop or Settings" $WL && echo 1 || echo 0) "$(cat $WL)"
ok "B3. ...and a health line (network)" $(grep -q "^network|the Wi-Fi left its network (wlan0: deauthenticating" $T/health && echo 1 || echo 0) "$(cat $T/health)"
# the ThinkPad's case: nothing asked (the last request a minute ago), wpa_supplicant set the access point aside, the driver spoke
echo "$(( $(date +%s) - 60 )) reconnect (asked by start-up)" > $E/run/wifi-asked-wlan0; echo "bc:96:e5:88:1f:d9" > $T/wign
cat >> $T/dmesg <<'X'
[ 2700.100000] wlan0: associated
[ 2709.000000] rtw_8822ce 0000:02:00.0: failed to send h2c command
[ 2710.500000] wlan0: deauthenticating from bc:96:e5:88:1f:d9 by local choice (Reason: 3=DEAUTH_LEAVING)
X
: > $WL; $EV wlan0 DISCONNECTED
ok "B4. nothing in Rudolf OS asked: that is said" $(grep -q "nothing in Rudolf OS asked for it in the 30 s before" $WL && echo 1 || echo 0) "$(cat $WL)"
ok "B5. ...wpa_supplicant's ignore list is named (a join or its key exchange that did not finish)" $(grep -q "wpa_supplicant set bc:96:e5:88:1f:d9 aside" $WL && echo 1 || echo 0) "$(cat $WL)"
ok "B6. ...and the driver's message from just before" $(grep -q "its driver (rtw_8822ce) said: rtw_8822ce 0000:02:00.0: failed to send h2c command" $WL && echo 1 || echo 0) "$(cat $WL)"
rm -f $T/wign; : > $WL; touch $T/down; echo 1 > $E/sys/class/rfkill/rfkill0/soft; $EV wlan0 DISCONNECTED
ok "B7. a departure the kernel said nothing new about is not given an earlier one's words" $(grep -q "(the kernel said nothing about it)" $WL && echo 1 || echo 0) "$(cat $WL)"
ok "B8. ...the adapter down and its radio switched off are said" $(grep -q "the adapter was down; its radio was switched off (rfkill, by software)" $WL && echo 1 || echo 0) "$(cat $WL)"
rm -f $T/down; echo 0 > $E/sys/class/rfkill/rfkill0/soft
for i in $(seq 30); do $EV wlan0 DISCONNECTED; done
ok "B9. at most 30 health lines a start; every one in wifi.log" $([ "$(grep -c '^network|' $T/health)" = 30 ] && [ "$(grep -c 'left its network' $WL)" = 31 ] && echo 1 || echo 0) "$(grep -c '^network|' $T/health) $(grep -c 'left its network' $WL)"
WPA_ID=0 $EV wlan0 DISCONNECTED now
ok "B10. switching adapters (now) is not counted as leaving (wifi.sh said it)" $([ "$(grep -c 'left its network' $WL)" = 31 ] && echo 1 || echo 0) "$(grep -c 'left its network' $WL)"
sleep 1.5

# ---- C. netplug: one udhcpc an adapter
C=$T/np; mkdir -p $C/run $C/bin $C/sys/class/net/eth0 $C/sys/devices/pci0000:00/0000:01:00.0 $C/sys/bus/drivers/r8169
ln -s $C/sys/bus/drivers/r8169 $C/sys/devices/pci0000:00/0000:01:00.0/driver; ln -s $C/sys/devices/pci0000:00/0000:01:00.0 $C/sys/class/net/eth0/device
# udhcpc: writes its pid file at once (as udhcpc does), asks for half a second, then goes on in the background
cat > $C/bin/udhcpc <<'X'
#!/bin/sh
if [ "$UDS_CHILD" = 1 ]; then echo $$ > "$PF"; while :; do sleep 1; done; fi
for a; do [ "$prev" = -p ] && PF=$a; prev=$a; done
UDS_CHILD=1 PF=$PF setsid "$0" "$@" </dev/null >/dev/null 2>&1 &
sleep 0.5; echo "udhcpc $*" >> $LOG
X
printf '#!/bin/sh\ntrue\n' > $C/bin/ip; chmod +x $C/bin/*
NPE="RUDOLF_SYS=$C/sys RUDOLF_RUN=$C/run RUDOLF_ETC=$C/etc RUDOLF_VAR=$C/var PATH=$C/bin:$PATH"
dh() { n=0; for d in /proc/[0-9]*; do [ "$(cat $d/comm 2>/dev/null)" = udhcpc ] && tr '\0' '\n' < $d/cmdline 2>/dev/null | grep -qxF "$C/run/udhcpc/$1.pid" && n=$((n+1)); done; echo $n; }
env $NPE ACTION=add INTERFACE=eth0 sh $L/netplug & env $NPE ACTION=add INTERFACE=eth0 sh $L/netplug & wait
ok "C1. start-up's and udev's \"add\" for one adapter at the same moment: one udhcpc" $([ "$(dh eth0)" = 1 ] && echo 1 || echo 0) "$(dh eth0) running"
env $NPE ACTION=add INTERFACE=eth0 sh $L/netplug
ok "C2. ...asked again later: still one" $([ "$(dh eth0)" = 1 ] && echo 1 || echo 0) "$(dh eth0) running"
env $NPE ACTION=remove INTERFACE=eth0 sh $L/netplug; sleep 0.3
ok "C3. the adapter gone: its udhcpc stops" $([ "$(dh eth0)" = 0 ] && echo 1 || echo 0) "$(dh eth0) running"
env $NPE ACTION=add INTERFACE=eth0 sh $L/netplug
ok "C4. ...and it starts again when the adapter comes back" $([ "$(dh eth0)" = 1 ] && echo 1 || echo 0) "$(dh eth0) running"
echo "$((N-F))/$N passed"; [ $F = 0 ]
