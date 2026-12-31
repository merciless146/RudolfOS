#!/bin/sh
# 1.6.5 (the owner's Asus, 2026-12-31): the computer's own clock beside Windows. rudolf-power.c built for tests, with a stand-in hwclock and ntpd
# and a hardware clock that is a file (/sys/class/rtc/rtc0/since_epoch: what it holds, read as if it were UTC, as the kernel's own does).
# No clock of this computer is touched.   sh rtc165_t.sh        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d); trap 'rm -rf $T' EXIT; P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $3"; fi; }
gcc -O2 -Wall -Wextra -Wno-format-truncation -Werror -DRR_TEST -o $T/power $SYS/rudolf-power.c || { echo "FAIL build"; exit 1; }
[ -f /usr/share/zoneinfo/America/Chicago ] || { echo "SKIP: no time zones here (tzdata)"; exit 0; }
R=$T/sys/class/rtc/rtc0; mkdir -p $R $T/run $T/etc $T/persist/etc $T/bin; RTC=$R/since_epoch
export RR_TEST_SYS=$T/sys RR_TEST_RUN=$T/run RR_TEST_ETC=$T/etc RR_TEST_PERSIST=$T/persist RR_TEST_BIN=$T/bin
# hwclock -w -u|-l: the clock as it would be after it (the same date and time, read as UTC)
cat > $T/bin/hwclock <<X
#!/bin/sh
echo "\$*" >> $T/calls
[ "\$2" = -l ] && date -u -d "\$(TZ=:$T/etc/localtime date '+%F %T')" +%s > $RTC || date +%s > $RTC
X
printf '#!/bin/sh\nexit 0\n' > $T/bin/ntpd; chmod 755 $T/bin/*
now() { date +%s; }; off() { r=$(cat $RTC); d=$((r - $(now))); echo $(((d + (d < 0 ? -30 : 30)) / 60)); }   # (minutes the clock is from UTC)
calls() { cat $T/calls 2>/dev/null | tr '\n' '|'; rm -f $T/calls; }; kept() { grep -v '^off ' $T/persist/etc/rudolf-rtc 2>/dev/null | tr '\n' '|'; }
zone() { $T/power timezone "$1" > /dev/null; }
L=$((($(date -u -d "$(TZ=America/Chicago date '+%F %T')" +%s) - $(date +%s) - 30) / 60))   # (Chicago's minutes from UTC today)
fresh() { rm -rf $T/run/* $T/persist/etc/* $T/etc/* $T/calls; touch $T/run/persistent; }
fresh; zone America/Chicago; now > $RTC; $T/power clock-sync; c=$(calls); ok "1. no Windows: UTC, as before" "$([ "$c" = '-w -u|' ] && [ "$(off)" = 0 ] && [ "$(kept)" = 'left utc|' ] && echo 1)" "$c $(off) $(kept)"
fresh; zone America/Chicago; now > $RTC; $T/power clock-sync windows; c=$(calls); ok "2. Windows there: local time" "$([ "$c" = '-w -l|' ] && [ "$(off)" = $L ] && [ "$(kept)" = 'left local|' ] && echo 1)" "$c $(off) want $L $(kept)"
# the next start: rudolf-init read it as UTC
n=$(now); o=$(RR_TEST_NOW=$((n + L * 60)) $T/power clock-start); ok "3. the next start reads it right" "$([ "$o" = $n ] && echo 1)" "$o want $n"
o=$(RR_TEST_NOW=$n $T/power clock-start); ok "4. once a start: a second time changes nothing" "$([ -z "$o" ] && echo 1)" "$o"
rm $T/run/clock-started; touch $T/run/clock-floored; o=$(RR_TEST_NOW=$n $T/power clock-start); ok "5. a clock that had lost its time and was put to the release's day is left alone" "$([ -z "$o" ] && echo 1)" "$o"
$T/power clock-sync windows; calls > /dev/null; ok "6. set again: nothing taken for another system's doing" "$([ "$(kept)" = 'left local|' ] && echo 1)" "$(kept)"
now > $RTC; $T/power clock-sync windows; c=$(calls); ok "7. a Windows told to keep UTC wrote it: UTC from now on" "$([ "$c" = '-w -u|' ] && [ "$(kept)" = 'left utc|found utc|' ] && [ "$(off)" = 0 ] && echo 1)" "$c $(kept)"
rm -f $T/run/clock-started $T/run/clock-floored; o=$(RR_TEST_NOW=$n $T/power clock-start); ok "8. and the next start leaves it as read" "$([ -z "$o" ] && echo 1)" "$o"
echo $(($(now) + L * 60)) > $RTC; $T/power clock-sync windows; c=$(calls); ok "9. that Windows back at local time: followed again" "$([ "$c" = '-w -l|' ] && [ "$(kept)" = 'left local|found local|' ] && echo 1)" "$c $(kept)"
fresh; zone America/Chicago; echo $(($(now) + L * 60)) > $RTC; $T/power clock-sync; c=$(calls); ok "10. local time found, and Windows not in the firmware's list (a computer in BIOS mode): local time" "$([ "$c" = '-w -l|' ] && [ "$(kept)" = 'left local|found local|' ] && echo 1)" "$c $(kept)"
fresh; zone America/Chicago; echo 1451606400 > $RTC; $T/power clock-sync; c=$(calls); ok "11. a clock with a flat battery teaches nothing" "$([ "$c" = '-w -u|' ] && [ "$(kept)" = 'left utc|' ] && echo 1)" "$c $(kept)"
fresh; now > $RTC; $T/power clock-sync windows; c=$(calls); ok "12. the time zone not known (a stick's first start) beside Windows: not written" "$([ -z "$c" ] && [ ! -e $T/persist/etc/rudolf-rtc ] && echo 1)" "$c $(kept)"
$T/power clock-sync; c=$(calls); ok "13. and without Windows: UTC" "$([ "$c" = '-w -u|' ] && echo 1)" "$c"
fresh; zone America/Chicago; rm -f $T/run/persistent; now > $RTC; $T/power clock-sync windows; calls > /dev/null; ok "14. from a stick: kept for this start only" "$([ -s $T/run/rudolf-rtc ] && [ ! -e $T/persist/etc/rudolf-rtc ] && echo 1)" "$(ls $T/run $T/persist/etc)"
fresh; zone America/Chicago; now > $RTC; $T/power clock-write windows; c0=$(calls); $T/power clock-sync windows; calls > /dev/null; zone Asia/Tokyo; $T/power clock-write windows; c=$(calls)
ok "15. another time zone chosen: the clock goes with it, but not before the time has come from the internet" "$([ -z "$c0" ] && [ "$c" = '-w -l|' ] && [ "$(off)" = 540 ] && echo 1)" "$c0 / $c $(off)"
zone Europe/London; [ "$(TZ=Europe/London date +%z)" = +0000 ] && { now > $RTC; $T/power clock-sync windows; calls > /dev/null; ok "16. on UTC itself nothing is learned" "$([ "$(kept)" = 'left local|' ] && echo 1)" "$(kept)"; }
b=; for a in "clock-sync x" "clock-sync windows x" "clock-write x" "clock-start x" "clock-set 5 x" "clock-set windows"; do $T/power $a > /dev/null 2>&1; [ $? = 2 ] || b="$b $a"; done; ok "17. other words refused" "$([ -z "$b" ] && [ -z "$(calls)" ] && echo 1)" "$b"
# 1.6.5 (the review of #1688). boot SECONDS: the next start (a new /run); what it takes the clock for, which reads SECONDS as UTC
boot() { rm -rf $T/run/*; touch $T/run/persistent; RR_TEST_NOW=$1 $T/power clock-start; }
fresh; zone America/Chicago; now > $RTC; $T/power clock-sync windows; boot $(cat $RTC) > /dev/null; zone Asia/Tokyo; $T/power clock-write windows; o=$(boot $(cat $RTC)); d=$((o - $(now)))
ok "19. started without the internet and another time zone chosen: the next start is right too, not off by the two zones' 14 or 15 hours" "$([ $d -gt -30 ] && [ $d -lt 30 ] && echo 1)" "off by $d s; $(kept)"
fresh; zone America/Chicago; now > $RTC; $T/power clock-sync windows; echo "fail 1" > $T/run/time-sync; zone Asia/Tokyo; $T/power clock-write windows; ok "20. ...and after a later try for the time that failed" "$([ "$(off)" = 540 ] && echo 1)" "$(off)"
# a zone that is UTC in one half of the year (London, Lisbon): zone files of our own, the clocks changing in the middle of the test
mkdir -p $T/zi/Test; python3 - $T/zi/Test/Winter $T/zi/Test/Summer <<'X'
import struct, sys
for p, off in ((sys.argv[1], 0), (sys.argv[2], 3600)):
    h = lambda v: b'TZif2' + bytes(15) + struct.pack('>6l', 0, 0, 0, 0, 1, 4); d = struct.pack('>lBB', off, 0, 0) + b'TST\0'
    open(p, 'wb').write(h(1) + d + h(1) + d + (b'\nTST0\n' if not off else b'\nTST-1\n'))
X
export RR_TEST_ZONEINFO=$T/zi; fresh; zone Test/Winter; now > $RTC; $T/power clock-sync windows; ln -sf $T/zi/Test/Summer $T/etc/localtime; $T/power clock-sync windows; calls > /dev/null; o1=$(off); k1=$(kept)
now > $RTC; $T/power clock-sync windows; c=$(calls); unset RR_TEST_ZONEINFO
ok "21. London when summer time has begun: the clock Rudolf OS itself left in winter's local time (UTC) is not a Windows told to keep UTC" "$([ "$k1" = 'left local|' ] && [ "$o1" = 60 ] && echo 1)" "$k1 $o1"
ok "22. ...and a Windows that is told so is still found" "$([ "$c" = '-w -u|' ] && echo 1)" "$c $(kept)"
I=$SYS/root/sbin/rudolf-init; ok "18. the start-up asks for it after the time zone, once" "$([ "$(grep -c 'root/power clock-start' $I)" = 1 ] && [ $(grep -n 'root/power timezone' $I | head -1 | cut -d: -f1) -lt $(grep -n 'root/power clock-start' $I | cut -d: -f1) ] && echo 1)"
echo "$P passed, $F failed"; [ $F = 0 ]
