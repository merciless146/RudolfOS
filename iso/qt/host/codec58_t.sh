#!/bin/sh
# 1.5.8: a sound chip that did not answer at start-up ("no codecs initialized"; the Vivobook's speakers after forced
# power-offs) is reset once (sound codec-check), and the self-test says so, or says to restart, then to shut down fully.   sh codec58_t.sh
# 1.6.4 (docs/plan-1.6.4.md Part 19, item 6; the ThinkPad's chip that no reset reaches): 9-15, "sound nochip BOOTID" in rudolfd's events
# and the marker (/run/rudolf/sound-nochip, the start's boot_id) only when the chip still does not answer after the reset: not when the
# reset worked, not for a missing card (no "no codecs initialized"), not for a graphics card's HDMI sound, not twice in a start, not
# from the sound check after the computer wakes; and rudolfd's events answer carries the marker (its code, read here).
HERE=$(cd "$(dirname "$0")" && pwd); SO=$HERE/../../sys/root/usr/lib/rudolf/sound; ST=$HERE/../../sys/root/usr/lib/rudolf/selftest
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
A=0000:03:00.6; mkdir -p $W/pci/$A $W/drv $W/run $W/bin
printf '[    3.430471] snd_hda_intel %s: Codec #0 probe error; disabling it...\n[    3.430481] snd_hda_intel %s: no codecs initialized\n' $A $A > $W/dmesg
printf '#!/bin/sh\necho "$*" >> %s/health\n' $W > $W/bin/rudolfd; chmod 755 $W/bin/rudolfd
# a stand-in driver: binding makes the card (as a chip that answers this time would)
cat > $W/bin/watch.sh <<'X'
W=$1; A=$2; while [ ! -s $W/drv/bind ]; do sleep 0.1; done; mkdir -p $W/pci/$A/sound/card1
X
run() { RUDOLF_TEST_PATH=$W/bin RUDOLF_TEST_DMESG=$W/dmesg RUDOLF_TEST_PCI=$W/pci RUDOLF_TEST_DRV=$W/drv RUDOLF_TEST_RUN=$W/run RUDOLF_SOUND_RESET_WAIT=4 sh $SO codec-check; }
sh $W/bin/watch.sh $W $A & o=$(run)
ok "1. the chip is let go of and taken again by its driver" $([ "$(cat $W/drv/unbind)" = $A ] && [ "$(cat $W/drv/bind)" = $A ]; echo $?) "$o"
ok "2. it works now: said in System health" $(echo "$o" | grep -q 'reset, it works now' && grep -q 'hardware the sound chip did not answer at start-up; it was reset and works now' $W/health; echo $?) "$o"
: > $W/drv/bind; o=$(run); ok "3. once per start" $([ ! -s $W/drv/bind ] && [ -z "$o" ]; echo $?) "$o"
rm -rf $W/run/* $W/pci/$A/sound; : > $W/health; o=$(run)
ok "4. still silent: System health says to restart, then to shut down fully" $(grep -q 'restart the computer; if there is still no sound, shut it down fully' $W/health; echo $?) "$o"
mkdir -p $W/sysx/bus/pci; ln -s $W/pci $W/sysx/bus/pci/devices; o=$(ST_SYS=$W/sysx ST_RUN=$W/r ST_PERSIST=$W/pp ST_HOME=$W/h ST_DEV=$W/d ST_PROC=$W/proc ST_DMESG=$W/dmesg sh $ST 2>/dev/null)
ok "5. self-test: a chip with no card is named, with what to do" $(echo "$o" | grep -q "FAIL sound-chip - the sound chip did not answer at start-up ($A): restart the computer; if there is still no sound, shut it down fully"; echo $?) "$(echo "$o" | grep sound)"
mkdir -p $W/pci/$A/sound/card1; o=$(ST_SYS=$W/sysx ST_RUN=$W/r ST_PERSIST=$W/pp ST_HOME=$W/h ST_DEV=$W/d ST_PROC=$W/proc ST_DMESG=$W/dmesg sh $ST 2>/dev/null)
ok "6. ...and one that was reset passes" $(echo "$o" | grep -q 'PASS sound-chip - it did not answer at start-up, and was reset'; echo $?)
echo '[ 1.0] snd_hda_intel 0000:03:00.1: bound' > $W/dmesg; o=$(ST_SYS=$W/sysx ST_RUN=$W/r ST_PERSIST=$W/pp ST_HOME=$W/h ST_DEV=$W/d ST_PROC=$W/proc ST_DMESG=$W/dmesg sh $ST 2>/dev/null)
ok "7. every chip answered: passes" $(echo "$o" | grep -q 'PASS sound-chip - every sound chip answered'; echo $?)
grep -q 'sound codec-check' $HERE/../../sys/root/sbin/rudolf-init; ok "8. rudolf-init runs it after start-up" $?
# --- 1.6.4 Part 19, item 6 ---
echo 'c0ffee00-1234-4abc-8def-0123456789ab' > $W/bootid
run2() { RUDOLF_TEST_BOOTID=$W/bootid run; }
ev() { cat $W/run/events 2>/dev/null; }
printf '[    3.430471] snd_hda_intel %s: Codec #0 probe error; disabling it...\n[    3.430481] snd_hda_intel %s: no codecs initialized\n' $A $A > $W/dmesg
rm -rf $W/run/* $W/pci/$A/sound; : > $W/drv/bind; o=$(run2)
ok "9. still silent: \"sound nochip\" in rudolfd's events, with the start's id" $([ "$(ev)" = 'sound nochip c0ffee00-1234-4abc-8def-0123456789ab' ]; echo $?) "$(ev) / $o"
ok "10. ...and the marker kept for a desktop or an account that comes later" $([ "$(cat $W/run/sound-nochip)" = c0ffee00-1234-4abc-8def-0123456789ab ] && [ "$(stat -c %a $W/run/sound-nochip)" = 644 ]; echo $?) "$(ls -l $W/run)"
ok "11. the System health line stays" $(grep -q 'restart the computer; if there is still no sound, shut it down fully' $W/health; echo $?)
rm -f $W/run/codec-reset-*; : > $W/run/events; o=$(run2)
ok "12. once per start: not written again" $([ ! -s $W/run/events ]; echo $?) "$(ev)"
rm -rf $W/run/*; sh $W/bin/watch.sh $W $A & : > $W/drv/bind; o=$(run2); wait
ok "13. the reset worked: no event, no marker" $([ ! -e $W/run/events ] && [ ! -e $W/run/sound-nochip ]; echo $?) "$(ev) / $o"
rm -rf $W/run/* $W/pci/$A/sound; echo '[ 1.0] snd_hda_intel 0000:03:00.6: bound' > $W/dmesg; o=$(run2)
H=0000:01:00.1; mkdir -p $W/pci/0000:01:00.0 $W/pci/$H; echo 0x030000 > $W/pci/0000:01:00.0/class; echo 0x040300 > $W/pci/$H/class
printf '[ 2.0] snd_hda_intel %s: no codecs initialized\n' $H >> $W/dmesg; o2=$(run2)
ok "14. no speaker chip that failed (a missing card; a graphics card's HDMI sound): no event, no marker" $([ ! -e $W/run/events ] && [ ! -e $W/run/sound-nochip ] && echo "$o2" | grep -q 'HDMI or DisplayPort'; echo $?) "$(ev) / $o / $o2"
grep -q 'codec-check' $SO && ! sed -n '/^check)/,/;;$/p' $SO | grep -q 'nochip'; c1=$?
grep -q 'ev_nochip(&s); sadd(&s, "}")' $HERE/../../sys/rudolfd.c && [ "$(grep -c 'ev_nochip(&s)' $HERE/../../sys/rudolfd.c)" = 2 ] && grep -q 'RUN "/sound-nochip"' $HERE/../../sys/rudolfd.c; c2=$?
ok "15. only codec-check (the start) writes it, never the check after a wake; rudolfd's two events answers carry the marker" $([ $c1 = 0 ] && [ $c2 = 0 ]; echo $?) "$c1 $c2"

echo "$P/$((P+F)) passed"; [ $F = 0 ]
