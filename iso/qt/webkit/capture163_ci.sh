#!/bin/sh
# Rudolf OS 1.6.3.261129 (checklist V1, V2, V3, V5; devlink 000665-000669): the Native desktop's capture path on a base
# layer itself, in a chroot, as the session starts it. On the 1.6.3.261129 build the Vivobook ran no PipeWire, Camera found
# no camera and the Voice Recorder could not start; each of those faults fails here:
#   1. the session's own `sound start` (this tree's, put into the layer) starts PulseAudio, then PipeWire and WirePlumber
#      as the desktop user, and both are still running 3 s later, with their log the desktop user's (261129: the shell
#      could not open /run/rudolf/pipewire.log and started neither; WirePlumber quit without its Lua, without the session
#      bus, and with its Bluetooth monitor, which needs systemd-logind)
#   2. the layer's WebKit, in capprobe163 (rudolf-native's capture setup, sys/capfix.h included), on capture163.html with
#      a PulseAudio test microphone: getUserMedia({audio: true}) opens it, its level is not silence, MediaRecorder with
#      no type records sound (the Recorder), and a picture with the microphone records as video (the Camera's videos)
#   3. the camera's way into WebKit, v4l2deviceprovider (libgstvideo4linux2.so), loads with the layer's libraries
#      (there is no camera on a build machine; the owner's checklist V2/V3 covers a real one)
# and, for the record only (not a failure), what the recording is without capfix.h's sample rate.
#   sh capture163_ci.sh ROOT CAPPROBE [DISPLAY]
# ROOT: an unpacked base layer that addwebkit.sh has run on (it is changed: this tree's sound and camera scripts and
# mkpipewire.sh are put into it). CAPPROBE: capprobe163 built here. DISPLAY: an X server reachable through ROOT's
# /tmp/.X11-unix (default :99). Needs root (sudo), the build machine's Ubuntu 24.04 packages (mkpipewire.sh installs its
# own). Stops only the processes it started in ROOT. Port 8603. GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..
R=$1; P=$2; DPY=${3:-:99}
[ -d "$R/usr/lib" ] && [ -x "$P" ] || { echo "usage: capture163_ci.sh ROOT CAPPROBE [DISPLAY]"; exit 2; }
R=$(cd "$R" && pwd); SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
NP=0; NF=0
ok() { if [ "$2" = 1 ]; then NP=$((NP+1)); echo "PASS $1"; else NF=$((NF+1)); echo "FAIL $1 - $3"; fi; }
# this tree's session scripts and PipeWire in the layer (a release's layer has its own, older ones)
$SUDO install -m 0755 "$ISO/sys/root/usr/lib/rudolf/sound" "$R/usr/lib/rudolf/sound"
$SUDO install -m 0755 "$ISO/sys/root/usr/lib/rudolf/camera" "$R/usr/lib/rudolf/camera"
PWO=$($SUDO sh "$ISO/systools/mkpipewire.sh" "$R" 2>&1) || { echo "FAIL 0. mkpipewire.sh - $PWO"; echo "0 passed, 1 failed"; exit 1; }
echo "mkpipewire: $PWO"
for d in proc sys dev tmp/.X11-unix run/rudolf run/user/1000 home/rudolf etc/rudolf; do $SUDO mkdir -p "$R/$d"; done
$SUDO chmod 1777 "$R/tmp"
mountpoint -q "$R/proc" || $SUDO mount -t proc proc "$R/proc"
mountpoint -q "$R/dev" || $SUDO mount --rbind /dev "$R/dev"
mountpoint -q "$R/tmp/.X11-unix" || $SUDO mount --bind /tmp/.X11-unix "$R/tmp/.X11-unix"
$SUDO chown 1000:1000 "$R/run/user/1000" "$R/home/rudolf"; $SUDO chmod 700 "$R/run/user/1000"
echo "rudolf.test=1" | $SUDO tee "$R/etc/rudolf/cmdline" >/dev/null
$SUDO mkdir -p "$R/tmp/noasound"   # (no sound cards: the test microphone below is PulseAudio's own)
$SUDO install -m 0755 "$P" "$R/tmp/capprobe163"
# the session, as rudolf/session starts it: the session bus, then the sound server (which starts PipeWire)
$SUDO chroot "$R" /bin/su -s /bin/sh rudolf -c "dbus-daemon --session --fork --nopidfile --address=unix:path=/run/user/1000/bus" >/dev/null 2>&1
SOUT=$($SUDO chroot "$R" /bin/sh -c "HOME=/root DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus RUDOLF_TEST_ASOUND=/tmp/noasound /usr/lib/rudolf/sound start" 2>&1); SRC=$?
# (1.6.3: HOME as the session has it, rudolf-init's /root; without it the runner's /home/runner reached PulseAudio, which
#  could not make /home/runner/.config/pulse in the layer: "Daemon startup failed", and nothing after it ran)
timeout 3 tail -f /dev/null 2>/dev/null || sleep 3
mine() { for p in $(pgrep -u 1000 -x "$1" 2>/dev/null); do [ "$($SUDO readlink /proc/$p/root)" = "$R" ] && echo $p; done; }
PWLOG=$($SUDO cat "$R/run/rudolf/pipewire.log" 2>/dev/null | grep -v -i 'bus\|rtkit\|realtime' | head -5 | tr '\n' '|')
# (1.6.3: these two stat the desktop user's runtime folder, which is theirs alone -- 0700, as systemd makes
#  /run/user/UID (this script makes it so above). The harness itself runs as the build user, who may not enter it,
#  so `test -S` there said "no socket" while PulseAudio and PipeWire were answering the desktop user's own pactl
#  and WebKit below; $SUDO stats it, as 1d already did. The assertions are unchanged.)
ok "1a. sound start: PulseAudio answers" "$([ $SRC = 0 ] && $SUDO test -S "$R/run/user/1000/pulse/native" && echo 1)" "exit $SRC: $SOUT | pulse.log: $($SUDO tail -n 8 "$R/run/rudolf/pulse.log" 2>&1 | tr '\n' '|')"   # (1.6.3: why PulseAudio made no socket, in the run's own words)
ok "1b. PipeWire runs as the desktop user, with its socket" "$([ -n "$(mine pipewire)" ] && $SUDO test -S "$R/run/user/1000/pipewire-0" && echo 1)" "no pipewire process in the layer: $PWLOG"
ok "1c. WirePlumber still runs 3 s after it was started" "$([ -n "$(mine wireplumber)" ] && echo 1)" "it quit: $PWLOG"
ok "1d. pipewire.log is the desktop user's" "$([ "$($SUDO stat -c %u "$R/run/rudolf/pipewire.log" 2>/dev/null)" = 1000 ] && echo 1)" "$($SUDO ls -l "$R/run/rudolf/pipewire.log" 2>&1)"
# a test microphone (a 440 Hz tone) as the default source, as the computer's own would be
$SUDO chroot "$R" /bin/su -s /bin/sh rudolf -c "XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native pactl load-module module-sine-source source_name=testmic >/dev/null && XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native pactl set-default-source testmic" 2>&1
(cd "$HERE" && timeout 300 python3 -m http.server 8603 --bind 127.0.0.1 >/dev/null 2>&1 &)
timeout 2 tail -f /dev/null 2>/dev/null || sleep 2
probe() {  # $1: extra environment
	$SUDO chroot "$R" /bin/su -s /bin/sh rudolf -c "$1 XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus HOME=/home/rudolf DISPLAY=$DPY LIBGL_ALWAYS_SOFTWARE=1 timeout 70 /tmp/capprobe163 http://127.0.0.1:8603/capture163.html 60" 2>/dev/null | grep -E '^(DONE|TIMEOUT)' | tail -1
}
T=$(probe ""); echo "capture: $T"
v() { echo "${T#DONE }" | tr '|' '\n' | sed -n "s/^ *$1=\([^ ]*\).*/\1/p" | head -1; }
ok "2a. the microphone opens (getUserMedia({audio: true}), as the Voice Recorder asks)" "$([ "$(v mic)" = ok ] && echo 1)" "$T"
ok "2b. its level is not silence (the Recorder's meter)" "$(L=$(v level); [ -n "$L" ] && [ "$L" -gt 8 ] 2>/dev/null && echo 1)" "$T"
ok "2c. MediaRecorder with no type records sound (the Voice Recorder: V1)" "$(B=$(v rec); [ -n "$B" ] && [ "$B" -gt 1000 ] 2>/dev/null && echo 1)" "$T"
ok "2d. a picture with the microphone records as video (the Camera's videos: V3)" "$(B=$(v video); [ -n "$B" ] && [ "$B" -gt 1000 ] 2>/dev/null && echo 1)" "$T"
# the camera's provider: there is no camera here, so its plug-in is asked of the layer's dynamic linker
G=$(ls -d "$R"/usr/lib/*/gstreamer-1.0 2>/dev/null | head -1); G=${G#"$R"}
LD=$($SUDO chroot "$R" /lib64/ld-linux-x86-64.so.2 --list "$G/libgstvideo4linux2.so" 2>&1)
ok "3. the camera's v4l2deviceprovider (libgstvideo4linux2.so) loads with the layer's libraries" "$([ -e "$R$G/libgstvideo4linux2.so" ] && ! echo "$LD" | grep -q 'not found\|cannot open' && echo 1)" "$(echo "$LD" | grep 'not found\|cannot open\|No such' | head -3)"
N=$(probe "CAPPROBE_NOFIX=1"); echo "NOTE without sys/capfix.h's sample rate: $N"
# only what this run started in ROOT
for n in wireplumber pipewire pulseaudio dbus-daemon; do for p in $(mine $n); do $SUDO kill $p 2>/dev/null; done; done
echo "$NP passed, $NF failed"; [ $NF = 0 ]
