#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 9): what a base layer itself must carry for the Native desktop to capture --
# not what the tree it was made from had, and not that mkrootfs.sh ran mkpipewire.sh. Asked of the packed layer, so a
# build that copied the files and then lost them in mklayers.sh (or repacked the wrong tree) is caught here.
#   usr/bin/pipewire                                  the daemon
#   usr/bin/wireplumber                               its session manager (the camera's monitor lives in it)
#   usr/lib/MA/spa-0.2/v4l2/libspa-v4l2.so            the camera's SPA plug-in
#   etc/wireplumber/.../51-no-alsa.{lua,conf}         the drop-in that keeps WirePlumber off the sound cards
#   etc/wireplumber/.../51-no-bluez.{lua,conf}        and off Bluetooth (it needs systemd-logind; 1.6.3.261129)
#   usr/lib/MA/liblua5.4.so.0                         WirePlumber's Lua: without it WirePlumber quits at once (261129)
# and, in a layer that carries WebKit, the GStreamer plug-ins Native's WebKit captures and records with (1.6.3.261129, devlink 000665-000669: WebKitGTK
# 2.52 puts PipeWire's device provider out of use and reaches PipeWire only through the xdg Camera portal, which Rudolf
# OS does not run, so its camera and microphone come from GStreamer's own device providers):
#   gstreamer-1.0/libgstvideo4linux2.so               the camera (v4l2deviceprovider, v4l2src)
#   gstreamer-1.0/libgstpulseaudio.so                 the microphone (pulsedeviceprovider, pulsesrc)
#   gstreamer-1.0/libgst{encoding,audiorate,voaacenc,x264}.so   MediaRecorder: encodebin2, and the only container
#                                                     this WebKit records (MP4) with its AAC and H.264 encoders
#   gstreamer-1.0-va/libgstva.so                      hardware video decoding (1.6.3 Part 11): GStreamer's va plug-in, in a
#                                                     folder of its own that the session adds only on Settings' "full",
#                                                     and never in gstreamer-1.0/, where every WebKit would load it
#   usr/lib/MA/libpci.so.3                         in a layer that carries a VA-API driver (addgpu.sh's): Chromium's GPU
#                                                     process learns the card from it, and without it VA-API opens no render
#                                                     node (1.6.4, docs/plan-1.6.4.md Part 21, item 12); libva.so.2 and
#                                                     libva-drm.so.2 with it
#   and no usr/bin/pipewire-pulse                     PulseAudio stays the sound server (the owner's choice, 2026-11-27)
#   sh layercheck.sh BASE.SFS
# Prints PASS with the sizes, or FAIL naming what is missing; exits 1 then, 2 when the image cannot be read.
# Needs unsquashfs (apt-get install squashfs-tools). GPL-2.0-or-later.
set -e
S=$1; [ -f "$S" ] || { echo "usage: layercheck.sh BASE.SFS"; exit 2; }
command -v unsquashfs >/dev/null 2>&1 || { echo "layercheck: unsquashfs is not installed here (apt-get install squashfs-tools)"; exit 2; }
L=$(mktemp); trap 'rm -f "$L"' EXIT
unsquashfs -lls "$S" > "$L" 2>/dev/null || { echo "layercheck: $S is not a squashfs image"; exit 2; }
bad=
# a regular, executable file in the layer (mkpipewire.sh copies with cp -L, so there is no symlink to follow)
exe() { grep -qE "^-..x.* squashfs-root$1\$" "$L" || bad="$bad $2"; }
any() { grep -qE " squashfs-root$1\$" "$L" || bad="$bad $2"; }
exe /usr/bin/pipewire "pipewire (the daemon)"
exe /usr/bin/wireplumber "wireplumber (the session manager)"
any '/usr/lib/[^/]+/spa-0\.2/v4l2/libspa-v4l2\.so' "the v4l2 SPA plug-in (libspa-v4l2.so)"
any '/etc/wireplumber/.*/51-no-alsa\.(lua|conf)' "the 51-no-alsa drop-in (WirePlumber must not take the sound cards)"
any '/etc/wireplumber/.*/51-no-bluez\.(lua|conf)' "the 51-no-bluez drop-in (WirePlumber quits without systemd-logind)"
any '/usr/lib/[^/]+/liblua5\.4\.so\.0' "liblua5.4.so.0 (WirePlumber's Lua scripting: it quits without it)"
# (asked of a layer that carries WebKit -- a release's always does; pipewire-check.yml packs PipeWire's tree alone)
WK=; grep -qE ' squashfs-root/usr/lib/[^/]+/webkit2gtk-4\.1/WebKitWebProcess$' "$L" && WK=1
if [ -n "$WK" ]; then
	for p in video4linux2:"the camera" pulseaudio:"the microphone" encoding:"MediaRecorder's encodebin2" audiorate:"MediaRecorder's audio" \
		voaacenc:"MediaRecorder's AAC (the Recorder)" x264:"MediaRecorder's H.264 (the Camera's videos)"; do
		any "/usr/lib/[^/]+/gstreamer-1\.0/libgst${p%%:*}\.so" "libgst${p%%:*}.so (${p#*:})"
	done
	any '/usr/lib/[^/]+/gstreamer-1\.0-va/libgstva\.so' "gstreamer-1.0-va/libgstva.so (Native's hardware video decoding, docs/plan-1.6.3.md Part 11)"
	grep -qE ' squashfs-root/usr/lib/[^/]+/gstreamer-1\.0/libgstva\.so$' "$L" && bad="$bad gstreamer-1.0/libgstva.so out of the plug-in folder (there every WebKit decodes on the card, whatever Settings say)"
fi
# (1.6.4 Part 21, item 12: asked of a layer that carries a VA-API driver, as every release's base layer does since 1.6.3 Part 11)
if grep -qE ' squashfs-root/usr/lib/[^/]+/dri/[^/]+_drv_video\.so$' "$L"; then
	any '/usr/lib/[^/]+/libpci\.so\.3' "libpci.so.3 (Chromium's GPU process names the card from it: without it no video is decoded on the card)"
	any '/usr/lib/[^/]+/libva\.so\.2' "libva.so.2 (VA-API)"; any '/usr/lib/[^/]+/libva-drm\.so\.2' "libva-drm.so.2 (VA-API on a render node)"
fi
if grep -qE ' squashfs-root/usr/bin/pipewire-pulse$' "$L"; then bad="$bad pipewire-pulse (PulseAudio must stay the sound server)"; fi
if [ -n "$bad" ]; then
	echo "layercheck: $S does not carry:$bad"
	echo "layercheck: the Native desktop cannot capture with this base layer (docs/plan-1.6.3.md Part 9): mkpipewire.sh adds"
	echo "layercheck: them in mkrootfs.sh and ci_release.sh; a layer made another way must add them too."
	exit 1
fi
echo "PASS $(basename "$S") carries PipeWire's daemon, WirePlumber, the camera's v4l2 SPA plug-in, the 51-no-alsa"
if [ -n "$WK" ]; then echo "     and 51-no-bluez drop-ins, WirePlumber's Lua, WebKit's capture and recording plug-ins, its va plug-in kept apart, and no pipewire-pulse"
else echo "     and 51-no-bluez drop-ins, WirePlumber's Lua, and no pipewire-pulse (no WebKit in this layer: its plug-ins not asked)"; fi
