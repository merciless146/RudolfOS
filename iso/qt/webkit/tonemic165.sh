#!/bin/sh
# 1.6.5: a PulseAudio of its own whose default microphone is a steady 440 Hz tone, for the microphone's tests (gamemic165_ci.py, native/gamemic165_t.js).
# The tone is played into a sink in 30 ms steps and the microphone is that sink's sound: PulseAudio's own sine source gives its sound in blocks of
# 2 s, so a microphone opened on it is silent for up to 2 s (and more), which no real one is.
#   sh tonemic165.sh DIR     runs until it is stopped (start it in a process group of its own and stop the group); DIR/ready once it is there;
#   the server: PULSE_SERVER=unix:DIR/pulse.sock      GPL-2.0-or-later
D=$1; chmod 700 "$D"; export HOME="$D" XDG_RUNTIME_DIR="$D" PULSE_SERVER="unix:$D/pulse.sock"
pulseaudio -n --daemonize=no --exit-idle-time=-1 --use-pid-file=no --disable-shm=yes -L "module-native-protocol-unix auth-anonymous=1 socket=$D/pulse.sock" \
	-L "module-null-sink sink_name=out" -L "module-null-sink sink_name=tone" -L "module-remap-source master=tone.monitor source_name=testmic" >"$D/pulse.log" 2>&1 &
i=0; while [ $i -lt 40 ] && ! pactl info >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
pactl set-default-source testmic && pactl set-default-sink out || exit 1
python3 -c "
import math, struct, sys
sys.stdout.buffer.write(b''.join(struct.pack('<h', int(16000 * math.sin(2 * math.pi * 440 * i / 48000))) for i in range(48000)))" > "$D/tone.raw"
(while cat "$D/tone.raw"; do :; done) 2>/dev/null | pacat --playback --raw -d tone --rate=48000 --channels=1 --format=s16le --latency-msec=30 &
timeout 1 tail -f /dev/null; : > "$D/ready"; wait
