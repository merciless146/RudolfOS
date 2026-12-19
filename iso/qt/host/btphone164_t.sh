#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 21, item 10): a phone over Bluetooth. bluealsa's profile flags with and without
# a2dp-sink in its help; a connected phone that sends sound gets a PulseAudio source of its own (bt_phone_MAC,
# listed by sound mics) and a loopback to the computer's output, and both go when the phone disconnects or stops
# sending sound; without PulseAudio, bluealsa-aplay runs in /run/rudolf's own loop. Stand-ins for su, pactl,
# bluetoothctl, bluealsa and bluealsa-aplay.
# sh btphone164_t.sh   (a few seconds)
HERE=$(cd "$(dirname "$0")" && pwd); BT=$HERE/../../sys/root/usr/lib/rudolf/bluetooth; SND=$HERE/../../sys/root/usr/lib/rudolf/sound
T=$(mktemp -d)
cleanup() {
	for f in $T/run/bt-phones.pid $T/run/bluealsa-aplay.loop $T/run/bluealsa-aplay.pid $T/run/bt-callmode.pid; do
		[ -e "$f" ] && kill "$(cat "$f" 2>/dev/null)" 2>/dev/null
	done
	rm -rf "$T"
}
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
B=$T/bin; export ST=$T/state; mkdir -p "$B" "$T/run" "$ST"
PH=DC:F0:90:56:8E:AE
cat > "$B/su" <<'X'
#!/bin/sh
while [ $# -gt 1 ]; do shift; done; exec sh -c "$1"
X
cat > "$B/bluealsa" <<'X'
#!/bin/sh
[ "$1" = --help ] && cat "$ST/bluealsa-help"
exit 0
X
cat > "$B/bluealsa-aplay" <<'X'
#!/bin/sh
echo "aplay $*" >> "$ST/aplay.log"
case "$*" in *-L*) cat "$ST/pcms" 2>/dev/null; exit 0;; esac
sleep 30
X
cat > "$B/bluetoothctl" <<X
#!/bin/sh
case "\$1" in
devices) for m in \$(cat "$ST/btcon" 2>/dev/null); do echo "Device \$m x"; done;;
info) case "\$2" in
	$PH) printf 'Device $PH\\n\\tAlias: REDMAGIC 9 Pro\\n\\tIcon: phone\\n\\tUUID: Audio Source                (0000110a-0000-1000-8000-00805f9b34fb)\\n\\tUUID: Handsfree Audio Gateway   (0000111f-0000-1000-8000-00805f9b34fb)\\n\\tUUID: Headset AG                (00001112-0000-1000-8000-00805f9b34fb)\\n';;
	esac;;
esac
X
cat > "$B/pactl" <<'X'
#!/bin/sh
echo "pactl $*" >> "$ST/log"
arg() { echo "$1" | tr ' ' '\n' | sed -n "s/^$2=//p" | head -1; }
case "$1 $2 $3" in
"list short modules") cat "$ST/mods" 2>/dev/null;;
"list sources"*)
	i=0
	while IFS='	' read -r id name args; do
		case "$name" in
		module-alsa-source)
			sn=$(arg "$args" source_name); d="Sound source"
			case "$sn" in bt_phone_*) d="Phone";; esac
			printf 'Source #%s\n\tName: %s\n\tDescription: %s\n' "$id" "$sn" "$d";;
		esac
	done < "$ST/mods";;
"info "*) echo "Default Source: bt_phone_x";;
"load-module "*)
	[ -e "$ST/fail-$2" ] && exit 1
	i=$(cat "$ST/next" 2>/dev/null || echo 1); echo $((i+1)) > "$ST/next"; n=$2; shift 2
	printf '%s\t%s\t%s\n' "$i" "$n" "$*" >> "$ST/mods"; echo "$i";;
"unload-module "*)
	awk -F'\t' -v m="$2" '$1!=m' "$ST/mods" > "$ST/mods.tmp"; mv "$ST/mods.tmp" "$ST/mods";;
esac
exit 0
X
chmod +x "$B"/*
export RUDOLF_TEST_PATH=$B RUDOLF_RUN=$T/run RUDOLF_SOUND_RUN=$T/run
export RUDOLF_BLUETOOTHCTL=$B/bluetoothctl RUDOLF_BLUEALSA_APLAY=$B/bluealsa-aplay
export RUDOLF_BT_PHONEPOLL=0.2 RUDOLF_BT_CALLPOLL=0.2
# a stand-in for the sound server's socket
python3 -c 'import socket,sys; socket.socket(socket.AF_UNIX).bind(sys.argv[1])' "$T/pulse.sock"
export RUDOLF_PULSE_SOCK=$T/pulse.sock
reset() { : > "$ST/mods"; : > "$ST/log"; : > "$ST/aplay.log"; echo 1 > "$ST/next"; : > "$ST/btcon"; : > "$ST/pcms"; }
phone_pcm() {
	printf 'bluealsa:DEV=%s,PROFILE=a2dp,SRV=org.bluealsa\n    REDMAGIC 9 Pro, phone, capture\n    A2DP (SBC): S16_LE 2 channels 44100 Hz\n' "$PH"
}

# ---- the profile flags bluealsa is started with (its help lists each role or not)
reset
printf 'Usage: bluealsa [OPTION]...\n  -p, --profile=NAME  a2dp-source hfp-ag hsp-ag a2dp-sink\n' > "$ST/bluealsa-help"
o=$(sh "$BT" profiles)
ok "1. bluealsa's help has hfp-ag and a2dp-sink: all four profiles, a2dp-source first" "$([ "$o" = "-p a2dp-source -p hfp-ag -p hsp-ag -p a2dp-sink" ] && echo 1)" "$o"
printf 'Usage: bluealsa [OPTION]...\n  -p, --profile=NAME  a2dp-source hfp-ag hsp-ag\n' > "$ST/bluealsa-help"
o=$(sh "$BT" profiles)
ok "2. ...without a2dp-sink (an older bluealsa): no a2dp-sink, the headset profiles stay" "$([ "$o" = "-p a2dp-source -p hfp-ag -p hsp-ag" ] && echo 1)" "$o"
printf 'Usage: bluealsa [OPTION]...\n  -p, --profile=NAME  a2dp-source a2dp-sink\n' > "$ST/bluealsa-help"
o=$(sh "$BT" profiles)
ok "3. ...without hfp-ag: the receiving role is still added, no headset profiles" "$([ "$o" = "-p a2dp-source -p a2dp-sink" ] && echo 1)" "$o"

# ---- a phone sending its sound: its own source and a loopback to the computer's output
reset; echo "$PH" > "$ST/btcon"; phone_pcm > "$ST/pcms"
sh "$BT" audio >/dev/null
M=$(cat "$ST/mods")
ok "4. a phone sending sound: its own PulseAudio source (bt_phone_MAC, bluealsa's capture)" "$(echo "$M" | grep -q "module-alsa-source.*device=bluealsa:DEV=$PH,PROFILE=a2dp source_name=bt_phone_DC_F0_90_56_8E_AE " && echo 1)" "$M"
ok "5. ...played to the computer's output through module-loopback" "$(echo "$M" | grep -q 'module-loopback.*source=bt_phone_DC_F0_90_56_8E_AE' && echo 1)" "$M"
m=$(sh "$SND" mics)
ok "6. Settings' microphones list the phone's source (sound mics)" "$(echo "$m" | grep -q '^bt_phone_DC_F0_90_56_8E_AE	' && echo 1)" "$m"
sleep 0.4; W=$(cat "$T/run/bt-phones.pid" 2>/dev/null)
ok "7. the phone's watcher runs while it is connected" "$([ -n "$W" ] && kill -0 "$W" 2>/dev/null && echo 1)" "$W"
# the phone stays connected but its sound stops (the capture PCM goes away): source and loopback are removed at once
: > "$ST/pcms"
for i in $(seq 20); do [ ! -s "$ST/mods" ] && break; sleep 0.2; done
ok "8. the phone stops sending sound (its PCM goes): the source and the loopback are removed" "$([ ! -s "$ST/mods" ] && echo 1)" "$(cat "$ST/mods")"
# sound starts again: they come back once, not twice
phone_pcm > "$ST/pcms"; sh "$BT" audio >/dev/null; sleep 0.3
M=$(cat "$ST/mods"); o=$(sh "$BT" audio)
ok "9. ...sound again: source and loopback come back once, not twice" "$([ "$(grep -c 'bt_phone_' "$ST/mods")" = 2 ] && [ "$(grep -c 'source_name=bt_phone_' "$ST/mods")" = 1 ] && [ "$(grep -c 'module-loopback.*bt_phone_' "$ST/mods")" = 1 ] && echo 1)" "$M"
# the phone disconnects: watcher removes both and ends
: > "$ST/btcon"
for i in $(seq 20); do [ ! -s "$ST/mods" ] && [ ! -e "$T/run/bt-phones.pid" ] && break; sleep 0.2; done
ok "10. the phone disconnects: its source and loopback are removed, the watcher stops" "$([ ! -s "$ST/mods" ] && [ ! -e "$T/run/bt-phones.pid" ] && echo 1)" "$(cat "$ST/mods") $(ls "$T/run")"

# ---- without PulseAudio: bluealsa-aplay plays the phone's sound to ALSA's default output, in its own loop
reset; export RUDOLF_PULSE_SOCK=$T/no-pulse.sock
echo "$PH" > "$ST/btcon"; phone_pcm > "$ST/pcms"
sh "$BT" audio >/dev/null; sleep 0.5
ok "11. no PulseAudio socket: bluealsa-aplay --profile-a2dp runs in its own restart loop" "$([ -e "$T/run/bluealsa-aplay.loop" ] && grep -q -- 'aplay --profile-a2dp' "$ST/aplay.log" && echo 1)" "$(cat "$ST/aplay.log" 2>/dev/null) $(ls "$T/run")"
: > "$ST/btcon"
for i in $(seq 20); do [ ! -e "$T/run/bluealsa-aplay.loop" ] && [ ! -e "$T/run/bt-phones.pid" ] && break; sleep 0.2; done
ok "12. the phone disconnects: the loop and its player end, and the watcher stops" "$([ ! -e "$T/run/bluealsa-aplay.loop" ] && [ ! -e "$T/run/bt-phones.pid" ] && echo 1)" "$(ls "$T/run")"
# (1.6.4 review of #1360) PulseAudio comes up while the phone plays through bluealsa-aplay: the player goes, the source
# and loopback come; and a phone left connected costs no pactl (no su) while nothing changes
reset; rm -f "$T/no-pulse.sock"; echo "$PH" > "$ST/btcon"; phone_pcm > "$ST/pcms"
sh "$BT" audio >/dev/null; sleep 0.5
a1=$([ -e "$T/run/bluealsa-aplay.loop" ] && echo 1)
python3 -c 'import socket,sys; socket.socket(socket.AF_UNIX).bind(sys.argv[1])' "$T/no-pulse.sock"
for i in $(seq 25); do [ ! -e "$T/run/bluealsa-aplay.loop" ] && grep -q 'module-loopback' "$ST/mods" && break; sleep 0.2; done
ok "13. PulseAudio comes up while bluealsa-aplay plays the phone: the player stops, the phone's source and loopback load" "$([ "$a1" = 1 ] && [ ! -e "$T/run/bluealsa-aplay.loop" ] && grep -q 'source_name=bt_phone_' "$ST/mods" && grep -q 'module-loopback' "$ST/mods" && echo 1)" "aplay before: $a1; $(ls "$T/run"); $(cat "$ST/mods")"
sleep 0.5; c1=$(grep -c . "$ST/log"); sleep 1.2; c2=$(grep -c . "$ST/log")
ok "14. ...the phone stays connected and nothing changes: no pactl (no su) in six looks" "$([ "$c1" = "$c2" ] && echo 1)" "pactl calls $c1 then $c2"
: > "$ST/btcon"
for i in $(seq 20); do [ ! -s "$ST/mods" ] && [ ! -e "$T/run/bt-phones.pid" ] && break; sleep 0.2; done
ok "15. ...it disconnects: the change is seen, its source and loopback go, the watcher stops" "$([ ! -s "$ST/mods" ] && [ ! -e "$T/run/bt-phones.pid" ] && echo 1)" "$(cat "$ST/mods") $(ls "$T/run")"
echo "$((N-F))/$N passed"; [ $F = 0 ]
