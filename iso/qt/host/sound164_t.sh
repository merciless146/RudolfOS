#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 19, "Sound starts every time"): /usr/lib/rudolf/sound's start, its background settle and its
# checks, with stand-ins for su, pulseaudio, pactl, pgrep, pkill and rudolfd, and for /proc/asound:
#   1-4   a server that answers at once: start returns at once, ALSA's file for the start gone, the cards opened
#   5-10  a slow server: start returns within its 3 s (here 1 s), ALSA's default plays into nothing meanwhile, the server is
#         waited for in the background; Chromium's audio service that started meanwhile is started again, an older one not
#   11-13 a server that fails once: started again; one that hangs with its cards: the third try without them, the cards after
#   14-17 a server that never answers: given up after its tries, ALSA's file gone, Chromium's sound on the card, System health
#   18-20 a busy card (who holds it is said), opened by the check once it is free; a late card; hotplug tries a busy card again
#   21-24 an HDMI default with nothing plugged in and an analog card there: the analog output, what plays moved; an HDMI
#         output that is there is left alone; headphones plugged in come before the speakers
#   25-28 a muted default at 0 %: unmuted and at 100 % after the start; not once the person set the volume, not after sleep
#   29-31 a server that stopped: the check starts it again, twice a start at most, then says so in System health
#   32    the session checks the sound when the computer wakes; 33 the timed checks run from the background
#   34-35 Restart sound stops the running server first (the system's pgrep is BusyBox's, without -u, and so is the stand-in
#         here); a server still starting is given a second wait before it is started again
#   37-39 (functions check F7) the server alone may have the priority its settings ask for: realtime 5 and nice -11, no higher
#         (the limits themselves, as the server and everything else started by the script find them); where the limits may not
#         be set, it starts as before. That the server's threads then have it: sound164_q.py 10-12
# Needs root (a private /run). Never stops a process it did not start: the stand-in Chromium audio services are its own.
[ "$(id -u)" = 0 ] && [ -z "$SPT_INNER" ] && exec env SPT_INNER=1 unshare -m sh -c 'mount -t tmpfs none /run && mkdir -p /run/rudolf && exec sh "$0"' "$0"
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys/root/usr/lib/rudolf/sound; SESS=$HERE/../../sys/root/usr/lib/rudolf/session
T=$(mktemp -d); trap 'pkill_own; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
B=$T/bin; mkdir -p $B; export ST=$T/state SPT_T=$T; RUNR=/run/rudolf; SOCKF=/run/user/1000/pulse/native
cat > $B/su <<'X'
#!/bin/sh
while [ $# -gt 1 ]; do shift; done; exec sh -c "$1"
X
# the server: $ST/pa-fail (how many starts fail), $ST/hang-cards (with cards in its file it never answers), $ST/pa-delay. The
# running server is a sleep of the test's own ($ST/pa-pid), which the script stops with kill; every stand-in is in $T/kids
cat > $B/pulseaudio <<'X'
#!/bin/sh
echo $$ >> $SPT_T/kids
awk '/^Max nice|^Max realtime prio/{print $1, $2, $(NF-1), $NF}' /proc/$$/limits > $ST/pa-limits; export SPT_INPA=1
F=$(echo "$@" | sed 's/.*-F \([^ ]*\).*/\1/'); grep -c 'module-alsa-card' "$F" >> $ST/launches
c=$(cat $ST/pa-fail 2>/dev/null); if [ "${c:-0}" -gt 0 ]; then echo $((c - 1)) > $ST/pa-fail; exit 1; fi
sleep 600 </dev/null >/dev/null 2>&1 & PP=$!; echo $PP >> $SPT_T/kids; echo $PP > $ST/pa-pid
grep -q 'module-alsa-card' "$F" && [ -e $ST/hang-cards ] && exit 0
[ -s $ST/pa-delay ] && sleep "$(cat $ST/pa-delay)"
# (stopped while it started: no socket)
[ -d /proc/$PP ] && [ "$(cut -d' ' -f3 /proc/$PP/stat 2>/dev/null)" != Z ] || exit 1
mkdir -p "$XDG_RUNTIME_DIR/pulse"; python3 -c 'import socket,sys; s=socket.socket(socket.AF_UNIX); s.bind(sys.argv[1])' "$XDG_RUNTIME_DIR/pulse/native"
sed -n 's/^load-module module-alsa-card //p' "$F" | while read -r a; do pactl load-module module-alsa-card $a; done >/dev/null 2>&1
exit 0
X
# pactl: answers only while the socket is there. $ST/sinks: card TAB name TAB mute TAB volume TAB active port TAB port=avail,...
# (a card's sinks are there once its module is)
cat > $B/pactl <<'X'
#!/bin/sh
echo "pactl $*" >> $ST/log
[ -n "$SPT_INPA" ] || awk '/^Max nice|^Max realtime prio/{print $1, $2, $(NF-1), $NF}' /proc/$$/limits >> $ST/pactl-limits   # (the stand-in server's own calls left out)
[ -S "$XDG_RUNTIME_DIR/pulse/native" ] || exit 1
vis() { awk -F'\t' 'NR==FNR { if ($2 == "module-alsa-card" && match($3, /device_id=[0-9]+/)) L[substr($3, RSTART + 10, RLENGTH - 10)] = 1; next } ($1 == "-" || ($1 in L))' $ST/mods $ST/sinks; }
case "$1 $2" in
"info ") echo "Server Name: pulseaudio"; echo "Default Sink: $(cat $ST/dsink 2>/dev/null)";;
"list short") case "$3" in
	modules) cat $ST/mods;;
	sinks) vis | awk -F'\t' '{print NR "\t" $2 "\tmodule-alsa-card.c\ts16le 2ch 48000Hz\tSUSPENDED"}';;
	sources) vis | awk -F'\t' '$2 ~ /^alsa_output/ {n = $2; sub(/^alsa_output/, "alsa_input", n); sub(/\.[^.]*$/, ".analog-stereo", n); print NR "\t" n}' | sort -u -k2,2;;
	sink-inputs) cat $ST/inputs 2>/dev/null;;
	esac;;
"list sinks") vis | awk -F'\t' '{ printf "Sink #%d\n\tState: SUSPENDED\n\tName: %s\n\tDescription: %s\n\tDriver: module-alsa-card.c\n\tMute: %s\n\tVolume: front-left: 65536 /  %s%% / 0.00 dB,   front-right: 65536 /  %s%% / 0.00 dB\n\t        balance 0.00\n\tProperties:\n\t\talsa.card = \"%s\"\n\t\tdevice.description = \"x\"\n\tPorts:\n", NR, $2, $2, $3, $4, $4, $1
	n = split($6, P, ","); for (i = 1; i <= n; i++) { split(P[i], Q, "="); av = Q[2] == "no" ? "not available" : Q[2] == "yes" ? "available" : "availability unknown"
		printf "\t\t%s: Port %s (type: %s, priority: %d, %s)\n\t\t\tPart of profile(s): output:x\n", Q[1], Q[1], (Q[1] ~ /hdmi/ ? "HDMI" : "Speaker"), 100 - i, av }
	printf "\tActive Port: %s\n\tFormats:\n\t\tpcm\n\n", $5 }';;
"load-module module-alsa-card") shift 2; d=$(echo "$*" | sed 's/.*device_id=\([0-9]*\).*/\1/')
	[ -e $ST/busy-$d ] && { echo "Failure: Module initialization failed"; exit 1; }
	case " $* " in *" use_ucm=0 "*) ;; *) [ -e $ST/ucmfail-$d ] && exit 1;; esac
	i=$(cat $ST/next); echo $((i + 1)) > $ST/next; printf '%s\tmodule-alsa-card\t%s\n' "$i" "$*" >> $ST/mods; echo $i;;
"unload-module "*) awk -F'\t' -v m="$2" '$1 != m' $ST/mods > $ST/m2; mv $ST/m2 $ST/mods;;
"set-default-sink "*) echo "$2" > $ST/dsink;;
"set-sink-mute "*) m=no; [ "$3" = 1 ] && m=yes; awk -F'\t' -v OFS='\t' -v n="$2" -v m=$m '$2 == n {$3 = m} 1' $ST/sinks > $ST/s2; mv $ST/s2 $ST/sinks;;
"set-sink-volume "*) v=${3%\%}; awk -F'\t' -v OFS='\t' -v n="$2" -v v=$v '$2 == n {$4 = v} 1' $ST/sinks > $ST/s2; mv $ST/s2 $ST/sinks;;
"move-sink-input "*) echo "$2 $3" >> $ST/moved;;
esac
exit 0
X
# pgrep, BusyBox's as in the system (no -u): the server ($ST/pa-pid while it runs) and Chromium's audio services ($ST/chrome-pids:
# the test's own sleeps). pkill: BusyBox's has no -u either; the script uses neither
cat > $B/pgrep <<'X'
#!/bin/sh
for a; do case "$a" in -u*) echo "pgrep: invalid option -- 'u'" >&2; echo "-u $*" >> $SPT_T/bad-u; exit 1;; esac; done
al() { [ -d /proc/$1 ] && [ "$(cut -d' ' -f3 /proc/$1/stat 2>/dev/null)" != Z ]; }
case "$*" in *"-x pulseaudio"*) p=$(cat $ST/pa-pid 2>/dev/null); [ -n "$p" ] && al $p && echo $p && exit 0; exit 1;;
*AudioService*) [ -s $ST/chrome-pids ] || exit 1; for p in $(cat $ST/chrome-pids); do [ -d /proc/$p ] && echo $p; done; exit 0;; esac
exit 1
X
cat > $B/pkill <<'X'
#!/bin/sh
echo "pkill $*" >> $SPT_T/bad-u; echo "pkill: invalid option -- 'u'" >&2; exit 1
X
cat > $B/rudolfd <<'X'
#!/bin/sh
echo "$*" >> $ST/health
X
chmod +x $B/*
A=$T/asound; mkdir -p $A/card0 $A/card1 $A/card2; touch $A/card0/pcm0p $A/card1/pcm0p
cards2() { cat > $A/cards <<'Y'
 0 [NVidia         ]: HDA-Intel - HDA NVidia
                      HDA NVidia at 0xf7080000 irq 17
 1 [PCH            ]: HDA-Intel - HDA Intel PCH
                      HDA Intel PCH at 0xf7130000 irq 34
Y
}
export RUDOLF_TEST_ANYUID=1 RUDOLF_TEST_PATH=$B RUDOLF_TEST_ASOUND=$A RUDOLF_SOUND_WAIT=5 RUDOLF_SOUND_SETTLE=0 RUDOLF_TEST_ALSAD=$T/alsa \
	RUDOLF_SOUND_CHECKS= RUDOLF_SOUND_PAUSE=0 RUDOLF_SOUND_RESUME_WAIT=0 RUDOLF_SOUND_FIRST=10 RUDOLF_SOUND_BACKOFF="1 1 1"
G=$T/alsa/99-rudolf-sound-starting.conf
# a fresh computer: no server, the stand-ins' state empty, the desktop's HDMI (card 0) and the board's analog output (card 1)
fresh() {
	pkill_own; rm -rf $ST /run/user/1000/pulse; find $RUNR -maxdepth 1 -type f -delete; mkdir -p $ST; : > $ST/mods; : > $ST/log; echo 0 > $ST/next; cards2
	printf '0\talsa_output.card0.hdmi-stereo\tno\t100\thdmi-output-0\thdmi-output-0=no\n1\talsa_output.card1.analog-stereo\tno\t100\tanalog-output-speaker\tanalog-output-speaker=unknown,analog-output-headphones=no\n-\tauto_null\tno\t100\t-\t\n' > $ST/sinks
}
# (only what this test started: everything it ran carries SPT_T=$T in its environment (the script's background jobs too, and
#  a restart a check started), and its stand-ins are in $T/kids)
pkill_own() {
	for d in /proc/[0-9]*; do p=${d#/proc/}; [ "$p" = $$ ] && continue
		{ tr '\0' '\n' < $d/environ; } 2>/dev/null | grep -qx "SPT_T=$T" && kill $p 2>/dev/null; done
	for k in $(cat $T/kids 2>/dev/null); do kill $k 2>/dev/null; done; : > $T/kids
}
waitfor() { i=0; while [ $i -lt $((${2:-10} * 10)) ]; do eval "$1" && return 0; sleep 0.1; i=$((i + 1)); done; return 1; }
chrome() { sleep 120 </dev/null >/dev/null 2>&1 & CP=$!; echo $CP >> $T/kids; echo $CP >> $ST/chrome-pids; }
alive() { [ -d /proc/$1 ] && [ "$(cut -d' ' -f3 /proc/$1/stat 2>/dev/null)" != Z ] && echo 1 || echo 0; }
now() { cut -d' ' -f1 /proc/uptime; }
# the stand-in server stopped (as if it had crashed)
pa_kill() { p=$(cat $ST/pa-pid 2>/dev/null); [ -n "$p" ] && kill $p 2>/dev/null; rm -f $SOCKF; }
el() { awk -v a="$(now)" -v b="$1" 'BEGIN{printf "%.2f", a - b}'; }

# ---- 1-4 a server that answers at once
fresh; t0=$(now); sh $S start >$T/out 2>&1; r=$?; d=$(el $t0)
ok "1. start returns at once (0) when the server answers ($d s)" "$([ $r = 0 ] && awk -v d=$d 'BEGIN{exit !(d < 1.5)}' && echo 1)" "$r $d $(cat $T/out)"
ok "2. ALSA's file for the start is gone once the server has its socket" "$([ ! -e $G ] && echo 1)" "$(ls $T/alsa)"
waitfor '[ -e $RUNR/sound-ready ]' 5
ok "3. the background: state up, both cards opened (PulseAudio's own profiles)" "$([ "$(cat $RUNR/sound-state)" = up ] && [ "$(grep -c 'use_ucm=0' $ST/mods)" = 2 ] && echo 1)" "$(cat $RUNR/sound-state) $(cat $ST/mods)"
ok "4. sound.log says when it answered" "$(grep -q 'the server answers (.* s after the start, try 1)' $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"

# ---- 5-10 a slow server (2 s; the desktop waits 1 s here)
fresh; echo 2 > $ST/pa-delay; chrome; OLD=$CP; sleep 0.8
t0=$(now); sh $S start >$T/out 2>&1; r=$?; d=$(el $t0)
ok "5. a slow server: start still returns within its wait ($d s)" "$([ $r = 0 ] && awk -v d=$d 'BEGIN{exit !(d < 1.6)}' && echo 1)" "$r $d"
ok "6. ...the desktop goes on with ALSA's default playing into nothing (the card left to the server)" "$([ -e $G ] && grep -q 'pcm.!default { type null }' $G && [ "$(cat $RUNR/sound-state)" = starting ] && echo 1)" "$(cat $G 2>&1)"
chrome; NEW=$CP
waitfor '[ -e $RUNR/sound-ready ]' 20   # (12-10: 8 s was too short on a busy runner; the background's backoff waits on its own)
ok "7. the server answered later, in the background; the file gone, the cards open" "$([ "$(cat $RUNR/sound-state)" = up ] && [ ! -e $G ] && [ "$(wc -l < $ST/mods)" = 2 ] && echo 1)" "$(cat $RUNR/sound.log)"
waitfor '[ "$(alive $NEW)" = 0 ]' 2
ok "8. Chromium's audio service that started meanwhile (on ALSA) is started again" "$([ "$(alive $NEW)" = 0 ] && grep -q "process $NEW) started before the server answered: started again, now through the server" $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"
ok "9. ...one from before this start is left alone" "$(alive $OLD)"
ok "10. ...and only once (no line for it twice)" "$([ "$(grep -c "process $NEW)" $RUNR/sound.log)" = 1 ] && echo 1)"

# ---- 11-13 a server that fails once; one that hangs on its cards
fresh; echo 1 > $ST/pa-fail; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 8
ok "11. a server that failed to start is started again" "$([ "$(cat $RUNR/sound-state)" = up ] && [ "$(wc -l < $ST/launches)" = 2 ] && grep -q 'starting it again (try 2)' $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"
fresh; : > $ST/hang-cards; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 12
ok "12. one that hangs with its cards: the third try is without them" "$([ "$(cat $RUNR/sound-state)" = up ] && [ "$(sed -n 3p $ST/launches)" = 0 ] && grep -q 'try 3, without the cards' $RUNR/sound.log && echo 1)" "$(cat $ST/launches | tr '\n' ' ') $(cat $RUNR/sound.log)"
ok "13. ...and each card is opened after it" "$([ "$(wc -l < $ST/mods)" = 2 ] && echo 1)" "$(cat $ST/mods)"

# ---- 14-17 a server that never answers
fresh; echo 99 > $ST/pa-fail; sh $S start >/dev/null 2>&1; chrome; C=$CP
waitfor '[ "$(cat $RUNR/sound-state)" = failed ]' 12
ok "14. given up after its tries (about a minute; 4 here)" "$([ "$(cat $RUNR/sound-state)" = failed ] && [ "$(wc -l < $ST/launches)" = 4 ] && echo 1)" "$(cat $RUNR/sound.log)"
ok "15. ...ALSA's file gone: programs play on the card itself, as without the server" "$([ ! -e $G ] && echo 1)"
waitfor '[ "$(alive $C)" = 0 ]' 2
ok "16. ...Chromium's audio service started again, so it opens the card" "$([ "$(alive $C)" = 0 ] && grep -q 'now on the card itself' $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"
ok "17. ...System health says so, with what to try" "$(grep -q "hardware sound: the sound server could not be started (4 tries in about a minute). Try Task Manager's Restart sound" $ST/health && echo 1)" "$(cat $ST/health 2>&1)"

# ---- 18-20 a busy card, a late card, hotplug's tries
fresh; : > $ST/busy-1; mkdir -p $T/proc/4242/fd; ln -s /dev/snd/pcmC1D0p $T/proc/4242/fd/9; echo chrome > $T/proc/4242/comm
RUDOLF_TEST_PROC=$T/proc sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 5
ok "18. a busy card: not opened, and who holds it said" "$([ "$(grep -c 'device_id=1 ' $ST/mods)" = 0 ] && grep -q 'card 1 could not be opened (held by chrome, 4242)' $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"
rm -f $ST/busy-1; printf ' 2 [Headset        ]: USB-Audio - USB Headset\n                      Logitech USB Headset at usb-0000:00:14.0-2\n' >> $A/cards; touch $A/card2/pcm0p
sh $S check >/dev/null 2>&1
ok "19. the check opens it once it is free, and a card that came late" "$([ "$(grep -c 'device_id=1 ' $ST/mods)" = 1 ] && [ "$(grep -c 'device_id=2 ' $ST/mods)" = 1 ] && grep -q 'check (start): card 1 open' $RUNR/sound.log && grep -q 'check (start): card 2 open' $RUNR/sound.log && echo 1)" "$(cat $ST/mods; cat $RUNR/sound.log)"
printf ' 3 [Device         ]: USB-Audio - USB Audio Device\n                      C-Media USB Audio at usb-0000:00:14.0-3\n' >> $A/cards; mkdir -p $A/card3; touch $A/card3/pcm0p $ST/busy-3
RUDOLF_SOUND_PAUSE=1 MDEV=snd/controlC3 ACTION=add sh $S hotplug; sleep 0.5; rm -f $ST/busy-3; waitfor 'grep -q "device_id=3 " $ST/mods' 4
ok "20. hotplug: a card busy at first is tried again" "$(grep -q 'device_id=3 ' $ST/mods && echo 1)" "$(cat $ST/mods)"

# ---- 21-24 the default output
fresh; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 5
echo alsa_output.card0.hdmi-stereo > $ST/dsink; printf '7\talsa_output.card0.hdmi-stereo\tprotocol-native.c\tChromium\n' > $ST/inputs; : > $ST/moved
sh $S check >/dev/null 2>&1
ok "21. an HDMI default with nothing plugged in, an analog card there: the analog output becomes the default" "$([ "$(cat $ST/dsink)" = alsa_output.card1.analog-stereo ] && grep -q 'the default output was alsa_output.card0.hdmi-stereo (nothing is plugged into it): now alsa_output.card1.analog-stereo' $RUNR/sound.log && echo 1)" "$(cat $ST/dsink) $(cat $RUNR/sound.log)"
ok "22. ...and what plays moves to it" "$(grep -qx '7 alsa_output.card1.analog-stereo' $ST/moved && echo 1)" "$(cat $ST/moved)"
sed -i 's/hdmi-output-0=no/hdmi-output-0=yes/' $ST/sinks; echo alsa_output.card0.hdmi-stereo > $ST/dsink; sh $S check >/dev/null 2>&1
ok "23. an HDMI output with a screen that plays sound: left as it is" "$([ "$(cat $ST/dsink)" = alsa_output.card0.hdmi-stereo ] && echo 1)" "$(cat $ST/dsink)"
sed -i 's/hdmi-output-0=yes/hdmi-output-0=no/; s/analog-output-headphones=no/analog-output-headphones=yes/' $ST/sinks
printf '2\talsa_output.card2.headphones\tno\t100\tanalog-output-headphones\tanalog-output-headphones=yes\n' >> $ST/sinks
printf ' 2 [Headset        ]: USB-Audio - USB Headset\n                      Logitech USB Headset at usb-0000:00:14.0-2\n' >> $A/cards; touch $A/card2/pcm0p
sh $S check >/dev/null 2>&1
ok "24. headphones plugged in come before the speakers" "$([ "$(cat $ST/dsink)" = alsa_output.card2.headphones ] && echo 1)" "$(cat $ST/dsink) $(cat $RUNR/sound.log)"

# ---- 25-28 muted, at nothing
fresh; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 5
echo alsa_output.card1.analog-stereo > $ST/dsink; sed -i 's/^\(1\talsa_output.card1.analog-stereo\t\)no\t100/\1yes\t0/' $ST/sinks
sh $S check resume >/dev/null 2>&1
ok "25. after sleep the person's mute is theirs" "$(grep -q 'card1.analog-stereo	yes	0' $ST/sinks && grep -q 'the computer woke' $RUNR/sound.log && echo 1)" "$(cat $ST/sinks)"
: > $RUNR/volume-set; sh $S check >/dev/null 2>&1
ok "26. ...and after the start once the person has set the volume" "$(grep -q 'card1.analog-stereo	yes	0' $ST/sinks && echo 1)" "$(cat $ST/sinks)"
rm -f $RUNR/volume-set; sh $S check >/dev/null 2>&1
ok "27. otherwise the check after the start unmutes the default output" "$(grep -q 'card1.analog-stereo	no	' $ST/sinks && grep -q 'was muted: unmuted' $RUNR/sound.log && echo 1)" "$(cat $ST/sinks)"
ok "28. ...and puts it at 100 % from 0" "$(grep -q 'card1.analog-stereo	no	100' $ST/sinks && grep -q 'was at 0%: 100%' $RUNR/sound.log && echo 1)" "$(cat $ST/sinks)"

# ---- 29-31 a server that stopped
fresh; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 5
pa_kill; sh $S check >/dev/null 2>&1; r=$?
waitfor '[ -S $SOCKF ]' 5
ok "29. the check starts a server that stopped again" "$([ $r = 2 ] && [ "$(cat $RUNR/sound-restarts)" = 1 ] && [ -S $SOCKF ] && grep -q 'check (start): the server does not answer: started again' $RUNR/sound.log && echo 1)" "$r $(cat $RUNR/sound.log)"
pkill_own; waitfor '[ -e $RUNR/sound-ready ]' 5; pa_kill; sh $S check >/dev/null 2>&1; waitfor '[ -S $SOCKF ]' 5
pkill_own; pa_kill; echo 99 > $ST/pa-fail; : > $ST/health; sh $S check >/dev/null 2>&1; r=$?
ok "30. twice a start at most" "$([ $r = 1 ] && [ "$(cat $RUNR/sound-restarts)" = 2 ] && echo 1)" "$r $(cat $RUNR/sound-restarts)"
ok "31. ...then System health says so" "$(grep -q 'hardware sound: the sound server stopped and could not be started again' $ST/health && echo 1)" "$(cat $ST/health)"
pkill_own

# ---- 33 the timed checks themselves (15, 30 and 60 s; 1 and 2 here), run from the background job
fresh; (cd $T && RUDOLF_SOUND_CHECKS="1 2" sh $S start >/dev/null 2>&1); waitfor '[ -e $RUNR/sound-ready ]' 5
echo alsa_output.card1.analog-stereo > $ST/dsink; sed -i 's/^\(1\talsa_output.card1.analog-stereo\t\)no/\1yes/' $ST/sinks
waitfor 'grep -q "card1.analog-stereo	no	" $ST/sinks' 4
ok "33. the timed checks run after the start, in the background (and leave nothing behind)" "$(grep -q 'card1.analog-stereo	no	' $ST/sinks && waitfor '[ ! -e $RUNR/sound-settle.pid ]' 3 && [ ! -e $T/0 ] && echo 1)" "$(cat $ST/sinks; ls $T)"

# ---- 34-35 Restart sound; a slow server
fresh; sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 5; P1=$(cat $ST/pa-pid)
sh $S restart >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 8; P2=$(cat $ST/pa-pid)
ok "34. Restart sound stops the running server, then starts one that answers" "$([ "$(alive $P1)" = 0 ] && [ "$P2" != "$P1" ] && [ "$(alive $P2)" = 1 ] && [ "$(cat $RUNR/sound-state)" = up ] && [ ! -s $SPT_T/bad-u ] && echo 1)" "$P1 $P2 $(cat $SPT_T/bad-u 2>&1) $(cat $RUNR/sound.log)"
fresh; echo 1.8 > $ST/pa-delay; RUDOLF_SOUND_FIRST=5 sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 8
ok "35. a server still starting is given a second wait, not started again" "$([ "$(cat $RUNR/sound-state)" = up ] && [ "$(wc -l < $ST/launches)" = 1 ] && grep -q 'still starting after .* s: given longer' $RUNR/sound.log && echo 1)" "$(cat $RUNR/sound.log)"
ok "36. no pgrep or pkill with -u anywhere above (BusyBox's have none)" "$([ ! -s $SPT_T/bad-u ] && echo 1)" "$(cat $SPT_T/bad-u 2>&1)"
pkill_own

# ---- 37-39 the server's priority. (The image's BusyBox has ulimit -e and -r; dash, the shell here, has no -e, so this one start
# is run by bash, which has both. Not by this machine's BusyBox: its shell takes its own su and pgrep, never the stand-ins)
if (ulimit -r 5) 2>/dev/null; then
	SH37=sh; bash -c '(ulimit -e 31) && (ulimit -r 5)' 2>/dev/null && SH37=bash
	LIM() { awk '/^Max nice|^Max realtime prio/{print $1, $2, $(NF-1), $NF}' "$@" | sort -u | tr '\n' ','; }; D=$(LIM /proc/$$/limits)
	W="Max nice 31 31,Max realtime 5 5,"; [ "$SH37" = sh ] && W="$(echo "$D" | sed 's/Max realtime.*//')Max realtime 5 5,"
	fresh; rm -f $ST/pactl-limits; $SH37 $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 8
	L=$(sort -u $ST/pa-limits | tr '\n' ',')
	ok "37. the server may have realtime 5 and nice -11 (a limit of 31), and no more ($SH37)" "$([ "$L" = "$W" ] && echo 1)" "$L, expected $W"
	L=$(sort -u $ST/pactl-limits | tr '\n' ',')
	ok "38. nothing else the script starts gets them" "$([ -n "$L" ] && [ "$L" = "$D" ] && echo 1)" "$L, this shell: $D"
	pkill_own
else echo "SKIP 37-38: may not raise a limit here"; fi
if command -v setpriv >/dev/null; then
	fresh; setpriv --bounding-set -sys_resource --inh-caps -sys_resource sh $S start >/dev/null 2>&1; waitfor '[ -e $RUNR/sound-ready ]' 8
	ok "39. where the limits may not be raised, the server starts as before" "$([ "$(cat $RUNR/sound-state)" = up ] && [ "$(wc -l < $ST/launches)" = 1 ] && echo 1)" "$(cat $RUNR/sound.log)"
	pkill_own
fi

# ---- 32 the session
ok "32. the session checks the sound when the computer wakes" "$(grep -A3 'woke after' $SESS | grep -q '/usr/lib/rudolf/sound check resume' && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
