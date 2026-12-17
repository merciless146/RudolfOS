#!/bin/sh
# 1.5.7 (plan stage 5): rudolf-selftest on a stand-in computer (its /sys, /run/rudolf, /persist, /home/rudolf, /dev and
# /proc moved into a folder): each check passes when things are as they should be, fails when they are not, and is
# skipped when it does not apply; the script changes nothing.   sh selftest_t.sh (root, for the camera's group)
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys/root/usr/lib/rudolf/selftest
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; NP=0; NF=0
ok() { if [ "$2" = 1 ]; then NP=$((NP+1)); echo "PASS $1"; else NF=$((NF+1)); echo "FAIL $1 - $3"; fi; }
has() { echo "$OUT" | grep -q "$1"; }
export ST_SYS=$W/sys ST_RUN=$W/run ST_PERSIST=$W/persist ST_HOME=$W/home ST_DEV=$W/dev ST_PROC=$W/proc ST_LISTENERS=$HERE/../../sys/root/usr/share/rudolf/listeners   # (1.5.9: see listeners59_t.sh)
A=$ST_PERSIST/accounts/u-ann
mkdir -p $ST_RUN $ST_PERSIST/var/log $ST_PERSIST/etc $ST_HOME $ST_DEV $ST_PROC/self $A $ST_SYS/class/power_supply/BAT0 $ST_SYS/block/zram0 $ST_SYS/fs/cgroup/desktop $ST_SYS/class/net/eth0
for f in Documents Pictures Music Videos Downloads; do mkdir -p $A/$f; ln -s $A/$f $ST_HOME/$f; done   # (a link stands for the bind)
touch $ST_RUN/persistent; echo u-ann > $ST_RUN/home-session
: > $ST_PERSIST/var/log/rudolfd.log; : > $ST_PERSIST/var/log/rudolfd.log.1; ln -s $ST_PERSIST/var/log/rudolfd.log $ST_RUN/rudolfd.log
printf '{"t":1,"k":"start","m":"x"}\n' > $ST_PERSIST/var/log/health.log
mkdir -p $W/store/.incoming; ln -s $W/store $ST_RUN/dl
mkdir -p $ST_PROC/100; echo rudolfd > $ST_PROC/100/comm; : > $ST_PROC/self/mountinfo
# Debian, running, seeing the account's folders
mkdir -p $ST_PERSIST/debian $ST_RUN/debian $ST_PROC/200 $W/debroot/home/rudolf; touch $ST_PERSIST/debian/.rudolf-ready; echo 200 > $ST_RUN/debian/init.pid; echo debian-init > $ST_PROC/200/comm
for f in Documents Pictures Music Videos; do ln -s $A/$f $W/debroot/home/rudolf/$f; done; ln -s $W/debroot $ST_PROC/200/root
touch $ST_DEV/video0 $ST_DEV/video1; chgrp video $ST_DEV/video0 $ST_DEV/video1; chmod 660 $ST_DEV/video0 $ST_DEV/video1
echo care=80 > $ST_PERSIST/etc/power.conf; echo 80 > $ST_SYS/class/power_supply/BAT0/charge_control_end_threshold
echo 3221225472 > $ST_SYS/block/zram0/disksize; printf 'Filename Type Size Used Priority\n/dev/zram0 partition 3145724 0 100\n' > $ST_PROC/swaps
echo 'cpu memory' > $ST_SYS/fs/cgroup/cgroup.controllers; echo 805306368 > $ST_SYS/fs/cgroup/desktop/memory.low; echo 4242 > $ST_SYS/fs/cgroup/desktop/cgroup.procs
# 1.5.7: Linux apps and games: /dev/fd and the like, a controller, Flatpak, Debian with Wine, the windows on screen
for n in fd stdin stdout stderr; do ln -s /proc/self/fd $ST_DEV/$n; done
export ST_JOYPERM=$HERE/../../sys/root/usr/lib/rudolf/joyperm ST_FLATPAK=$W/flatpak ST_FLATPAK_BIN=/bin/sh
mkdir -p $ST_DEV/input $ST_SYS/class/input/event3/device/capabilities $ST_SYS/class/input/event0/device/capabilities
echo '3ff000000000000 0 0 0 0' > $ST_SYS/class/input/event3/device/capabilities/key; echo '0 0 0 0 0' > $ST_SYS/class/input/event0/device/capabilities/key
touch $ST_DEV/input/event3 $ST_DEV/input/event0 $ST_DEV/input/js0; chgrp 1000 $ST_DEV/input/event3; chmod 660 $ST_DEV/input/event3; chmod 600 $ST_DEV/input/event0
mkdir -p $W/flatpak/app/com.valvesoftware.Steam $W/flatpak/app/com.discordapp.Discord $ST_PERSIST/flatpak $ST_PERSIST/debian/usr/bin; touch $ST_PERSIST/debian/usr/bin/wine; chmod 755 $ST_PERSIST/debian/usr/bin/wine
printf '0x1\t0\tsteam\tsteamwebhelper\t0\tSteam\n0x2\t0\tsteam_app_945360\tsteam_app_945360\t1\tAmong Us\n' > $ST_RUN/windows
echo 'MemTotal:        3145728 kB' > $ST_PROC/meminfo
mkdir -p $ST_PROC/sys/kernel/yama; echo 1 > $ST_PROC/sys/kernel/yama/ptrace_scope   # (1.5.9: Yama on, as the kernel is built)
mkdir -p $ST_PROC/sys/fs; for g in protected_hardlinks protected_symlinks protected_fifos protected_regular; do echo 1 > $ST_PROC/sys/fs/$g; done   # (1.6.4: as rudolf-init sets them)
find $W -newer $W/sys -type f 2>/dev/null | sort > $W/before; sleep 1
OUT=$(sh $S); RC=$?
ok "1. everything as it should be: no failure, exit 0" "$([ $RC = 0 ] && ! echo "$OUT" | grep -q ^FAIL && echo 1)" "$OUT"
ok "2. ...the folders, Debian's view, the camera, the battery limit, memory and the logs pass" "$(has 'PASS folders' && has 'PASS debian' && has 'PASS camera - 2 camera' && has 'PASS battery-limit - charging stops at 80 %' && has 'PASS compressed-memory - 3072 MiB' && has 'PASS desktop-memory - the desktop keeps 768 MiB, with its browser in it' && has 'PASS logs - .* (1 earlier' && has 'PASS rudolfd' && has 'PASS downloads-folder' && echo 1)" "$OUT"
ok "3b. 1.5.7: /dev/fd, the controller, Flatpak, Debian with Wine, the windows and the compressed memory's size pass" "$(has 'PASS dev-fd' && has 'PASS controllers - 1 controller(s), 1 joystick device(s), usable by games' && has 'PASS flatpak - 2 Linux app(s) installed' && has 'PASS debian-wine - Debian is set up, with Wine' && has 'PASS windows - 2 app window(s) on screen, 1 full screen: steam steam_app_945360' && has 'PASS compressed-memory - 3072 MiB (auto), in use' && echo 1)" "$OUT"
ok "3. ...no Wi-Fi adapter: skipped; a summary line" "$(has 'SKIP wifi - no Wi-Fi adapter' && echo "$OUT" | tail -1 | grep -q '^[0-9]* passed, 0 failed, [0-9]* skipped$' && echo 1)" "$OUT"
ok "4. it changed nothing" "$([ -z "$(find $W -newer $W/before -type f 2>/dev/null)" ] && echo 1)" "$(find $W -newer $W/before)"
# what went wrong on the Vivobook during 1.5.6, each made again
rm $ST_HOME/Music; mkdir $ST_HOME/Music                                         # a bind missing
rm $W/debroot/home/rudolf/Pictures; mkdir $W/debroot/home/rudolf/Pictures       # Debian sees its own Pictures
chgrp root $ST_DEV/video1; chmod 600 $ST_DEV/video1                             # the camera for the system only (1.5.6)
echo care=70 > $ST_PERSIST/etc/power.conf                                        # 70 % asked, 80 % kept
touch -d '3 days ago' $W/store/.incoming/old.crdownload                          # an old partial download
rm $ST_RUN/rudolfd.log; : > $ST_RUN/rudolfd.log                                  # rudolfd's log in /run only
rm $ST_DEV/stderr; chgrp root $ST_DEV/input/event3; chmod 600 $ST_DEV/input/event3   # (1.5.6: no /dev/stderr; a controller for root only)
echo 1610612736 > $ST_SYS/block/zram0/disksize                                       # half the memory while Automatic is set
echo 0 > $ST_SYS/fs/cgroup/desktop/memory.low
OUT=$(sh $S); RC=$?
ok "5. problems: exit 1" "$([ $RC = 1 ] && echo 1)" "$OUT"
ok "6b. 1.5.7: ...the missing /dev/stderr, the controller for root only, the compressed memory's size" "$(has 'FAIL dev-fd - missing: /dev/stderr' && has 'FAIL controllers - not usable by games: event3(0 600)' && has 'FAIL compressed-memory - 1536 MiB, but auto means 3072 MiB' && echo 1)" "$OUT"
ok "6. ...each named: the missing bind, Debian's Pictures, the camera, the battery limit, the partial download, the log, the desktop's memory" "$(has 'FAIL folders - Linux apps do not see the account.s: Music' && has 'FAIL debian - .*: Pictures' && has 'FAIL camera - not usable by apps: video1(root 600)' && has 'FAIL battery-limit - set to 70 %, the battery keeps 80 %' && has 'FAIL downloads-partial - 1 unfinished' && has 'FAIL logs' && has 'FAIL desktop-memory' && echo 1)" "$OUT"
echo 805306368 > $ST_SYS/fs/cgroup/desktop/memory.low; ln -s /proc/self/fd $ST_DEV/stderr; rm -f $ST_DEV/input/*; echo 3221225472 > $ST_SYS/block/zram0/disksize
# a live start, nobody signed in, no camera, no battery, Debian not set up
rm -rf $ST_RUN/persistent $ST_RUN/home-session $ST_DEV/video* $ST_SYS/class/power_supply/BAT0 $ST_PERSIST/debian/.rudolf-ready
OUT=$(sh $S); RC=$?
ok "7. a live start with nothing to check: skipped, not failed" "$([ $RC = 0 ] && has 'SKIP storage - a live start' && has 'SKIP folders - nobody is signed in' && has 'SKIP camera - no camera' && has 'SKIP battery-limit - no battery' && has 'SKIP debian - Linux (Debian) is not set up' && echo 1)" "$OUT"
ok "8. rudolfd answers it (GET selftest), and rudolf-selftest is a command" "$(grep -q 'if (!strcmp(p, "selftest"))' $HERE/../../sys/rudolfd.c && [ "$(readlink $HERE/../../sys/root/usr/bin/rudolf-selftest)" = ../lib/rudolf/selftest ] && [ -x $S ] && echo 1)" ""
# 1.5.7: the Lite engine's libraries (the Vivobook: no libGLESv2.so.2, so Lite closed as it started)
printf '#!/bin/sh\n' > $W/rudolf-webkit; chmod 755 $W/rudolf-webkit; mkdir -p $W/lib/webkit2gtk-4.1; printf '#!/bin/sh\n' > $W/lib/webkit2gtk-4.1/WebKitWebProcess; chmod 755 $W/lib/webkit2gtk-4.1/WebKitWebProcess
for l in libEGL.so.1 libGLdispatch.so.0 libepoxy.so.0; do : > $W/lib/$l; done
OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib sh $S)
ok "9. 1.5.7: the Lite engine without libGLESv2.so.2: named" "$(has 'FAIL lite-engine - missing: libGLESv2.so.2' && echo 1)" "$OUT"
: > $W/lib/libGLESv2.so.2; OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib sh $S)
ok "10. ...with it: passes" "$(has 'PASS lite-engine' && echo 1)" "$OUT"
# 1.5.8: Mesa's GLX (without it GTK finds no OpenGL and WebKit turns its hardware acceleration off)
ok "11. 1.5.8: without Mesa's GLX: lite-gpu names it" "$(has 'FAIL lite-gpu - missing: libGLX_mesa.so.0 libxcb-glx.so.0' && echo 1)" "$OUT"
: > $W/lib/libGLX_mesa.so.0; : > $W/lib/libxcb-glx.so.0; OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib sh $S)
ok "12. ...with it: passes" "$(has 'PASS lite-gpu' && echo 1)" "$OUT"
# 1.6.3 (findings N35): the capture plug-ins (the microphone's level meters build deinterleave, MediaRecorder builds
# uritranscodebin), asked of the image: each missing named. And the camera's (plan Part 9): WebKitGTK captures only through
# PipeWire, so the plug-in and the daemon are asked for too -- with either missing, a failure that names it.
printf '#!/bin/sh\n' > $W/pipewire; chmod 755 $W/pipewire
mkdir -p $W/lib/gstreamer-1.0; : > $W/lib/gstreamer-1.0/libgstinterleave.so; : > $W/lib/gstreamer-1.0/libgsttranscode.so
OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib ST_PIPEWIRE=$W/pipewire sh $S)
ok "12a. 1.6.3: the microphone's plug-ins there, no PipeWire plug-in: the camera's plug-in is named" "$(has 'FAIL capture - the microphone and the Recorder have their plug-ins, but the pipewire plug-in is missing' && echo 1)" "$OUT"
: > $W/lib/gstreamer-1.0/libgstpipewire.so; OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib ST_PIPEWIRE=$W/none sh $S)
ok "12b. ...with the plug-in, no PipeWire daemon: the daemon is named" "$(has 'the PipeWire daemon is missing: the camera cannot capture' && echo 1)" "$OUT"
OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib ST_PIPEWIRE=$W/pipewire sh $S)
ok "12c. ...with both: passes, naming all three" "$(has 'PASS capture - the microphone' && has 'interleave, transcode, PipeWire' && [ "$(echo "$OUT" | grep -c 'capture - ')" = 1 ] && echo 1)" "$OUT"
mv $W/lib/gstreamer-1.0/libgsttranscode.so $W/lib/gstreamer-1.0/.t; OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib ST_PIPEWIRE=$W/pipewire sh $S)
ok "12d. ...no transcode plug-in (the Recorder): a failure, named" "$(has 'FAIL capture - missing: transcode' && ! has 'missing: interleave' && echo 1)" "$OUT"
mv $W/lib/gstreamer-1.0/.t $W/lib/gstreamer-1.0/libgsttranscode.so; mv $W/lib/gstreamer-1.0/libgstinterleave.so $W/lib/gstreamer-1.0/.i
OUT=$(ST_WEBKIT=$W/rudolf-webkit ST_LIBDIR=$W/lib ST_PIPEWIRE=$W/pipewire sh $S)
ok "12e. ...no interleave plug-in (the level meters): a failure, named" "$(has 'FAIL capture - missing: interleave' && ! has 'missing: transcode' && echo 1)" "$OUT"
mv $W/lib/gstreamer-1.0/.i $W/lib/gstreamer-1.0/libgstinterleave.so
OUT=$(ST_WEBKIT=$W/none ST_LIBDIR=$W/lib sh $S)
ok "12f. ...no Lite engine in this build: skipped, not failed" "$(has 'SKIP capture - not in this Rudolf OS' && echo 1)" "$OUT"
# 1.5.9 (plan 7.2): the camera in use by an app, switched off, or connected without its driver
touch $ST_DEV/video0; chgrp video $ST_DEV/video0; chmod 660 $ST_DEV/video0; mkdir -p $ST_PROC/300/fd; echo zoom > $ST_PROC/300/comm; ln -s $ST_DEV/video0 $ST_PROC/300/fd/7
OUT=$(sh $S); ok "13. 1.5.9: the camera in use: which app has it" "$(has 'PASS camera - 1 camera device(s), usable by apps (in use now by zoom)' && echo 1)" "$OUT"
rm -rf $ST_DEV/video0 $ST_PROC/300; : > $ST_RUN/camera-off
OUT=$(sh $S); ok "14. ...switched off in Privacy: said so" "$(has 'SKIP camera - no camera: it is switched off' && echo 1)" "$OUT"
rm -f $ST_RUN/camera-off; mkdir -p $ST_SYS/bus/usb/devices/1-2; echo 'usb:v04F2pB6D9d0001dcEFdsc02dp01ic0Eisc01ip00in00' > $ST_SYS/bus/usb/devices/1-2/modalias
OUT=$(sh $S); ok "15. ...a USB camera without its driver: a failure, named" "$(has 'FAIL camera - a camera is connected but has no driver' && echo 1)" "$OUT"
# 1.5.9 (plan Part 1): a cellular modem: ModemManager running, its rules read, the modem found (a stand-in mmcli)
OUT=$(sh $S); ok "16. 1.5.9: no modem: skipped" "$(has 'SKIP modem - no cellular modem' && echo 1)" "$OUT"
touch $ST_DEV/cdc-wdm0; OUT=$(sh $S); ok "17. ...a modem without ModemManager running: a failure" "$(has 'FAIL modem - a modem is there .*cdc-wdm0.* but ModemManager is not running' && echo 1)" "$OUT"
mkdir -p $ST_PROC/400 $W/mbin; echo ModemManager > $ST_PROC/400/comm; echo 'x Invalid rule match, wrong match type' > $ST_RUN/modem.log
printf '#!/bin/sh\n[ "$1" = -L ] && echo "    /org/freedesktop/ModemManager1/Modem/0 [Quectel] EG25"\n' > $W/mbin/mmcli; chmod +x $W/mbin/mmcli
OUT=$(PATH=$W/mbin:$PATH sh $S); ok "18. ...its rules not read: named" "$(has 'FAIL modem - ModemManager could not read its port rules' && echo 1)" "$OUT"
: > $ST_RUN/modem.log; OUT=$(PATH=$W/mbin:$PATH sh $S); ok "19. ...found: passes" "$(has 'PASS modem - 1 modem(s) found by ModemManager' && echo 1)" "$OUT"
# 1.5.9 (plan 8.3): which system runs (a stand-in rudolf-update status)
OUT=$(ST_UPDATE=$W/none sh $S); ok "20. no system updates (a test disc): skipped" "$(has 'SKIP build - no system updates' && echo 1)" "$OUT"
U=$W/upd; st() { printf '#!/bin/sh\necho %s\n' "'$1'" > $U; chmod +x $U; }
st '{"ok":true,"current":{"serial":2026111414,"version":"1.5.9"},"signer":"official","signerKey":"UqTqXIW8vtITjwoMix+MkFVZ0GAee9+kOS1WBIs/3mo=","developer":false,"recoveryOfficial":true}'
OUT=$(ST_UPDATE=$U sh $S); ok "21. ...the official build: passes, says so" "$(has 'PASS build - Official Rudolf OS$' && echo 1)" "$OUT"
st '{"ok":true,"signer":"custom","signerKey":"kRBDN3Ys6i49gblu504quUt7NZHGZj/kexNTb6uoenY=","developer":true,"recoveryOfficial":false}'
OUT=$(ST_UPDATE=$U sh $S); ok "22. ...a custom build: said with its key, not a failure" "$(has 'PASS build - Custom build, signed by key kRBDN3Ys… in Developer mode; Recovery mode starts the official Rudolf OS' && echo 1)" "$OUT"
st '{"ok":true,"signer":"unknown","signerKey":null,"developer":false,"recoveryOfficial":false}'
OUT=$(ST_UPDATE=$U sh $S); ok "23. ...not from a signed release: skipped" "$(has 'SKIP build - not started from a signed release' && echo 1)" "$OUT"
# 1.6.3 (plan Part 11, item 3): the graphics card's line -- its kernel driver, and for it a Vulkan driver and a video decoder
G=$W/gpu; mkdir -p $G/lib/dri $G/icd $G/drv/amdgpu $G/drv/i915 $ST_SYS/class/drm/card0/device
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "24. no graphics card driver: the gpu line is skipped" "$(has 'SKIP gpu - no graphics card driver is loaded' && echo 1)" "$OUT"
ln -s $G/drv/amdgpu $ST_SYS/class/drm/card0/device/driver
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "25. an AMD card (amdgpu) with neither: both named" "$(has 'FAIL gpu - card: amdgpu; no Vulkan driver for amdgpu (radeon_icd) no video decoder for amdgpu (radeonsi_drv_video.so)' && echo 1)" "$OUT"
: > $G/icd/radeon_icd.json; : > $G/lib/dri/radeonsi_drv_video.so; echo gpu > $ST_RUN/display-mode
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "26. ...with both, the display on the card but not \"full\": Chromium and Native decode on the processor, said so" "$(has 'PASS gpu - card: amdgpu; has Vulkan video (Chromium and the Native desktop.s WebKit decode video on the processor' && echo 1)" "$OUT"
echo AcceleratedVideoDecodeLinuxGL > $ST_RUN/vafeat
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "27. ...and with Chromium's decoding on (the session's vafeat) but no va plug-in: Native's on the processor, said so" "$(has 'PASS gpu - card: amdgpu; has Vulkan video (Chromium decodes video on it; the Native desktop.s WebKit on the processor: no va plug-in in this image)' && echo 1)" "$OUT"
mkdir -p $G/vagst; : > $G/vagst/libgstva.so; echo $G/vagst > $ST_RUN/vagst
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "27b. ...with the session's vagst naming the plug-in's folder: both decode on the card, said so" "$(has 'PASS gpu - card: amdgpu; has Vulkan video (Chromium and the Native desktop.s WebKit decode video on it)' && echo 1)" "$OUT"
rm -f $ST_RUN/vagst
mkdir -p $ST_SYS/class/drm/card1/device; ln -s $G/drv/i915 $ST_SYS/class/drm/card1/device/driver
OUT=$(ST_LIBDIR=$G/lib ST_VKD=$G/icd sh $S); ok "28. a second card (Intel, i915) without its drivers: the failure names that card" "$(has 'FAIL gpu - card: amdgpu i915; no Vulkan driver for i915 (intel_icd) no video decoder for i915 (iHD_drv_video.so)' && echo 1)" "$OUT"
rm -rf $ST_SYS/class/drm $ST_RUN/vafeat; echo soft > $ST_RUN/display-mode
# 1.6.4 (the review of #1330): the link guards: on as rudolf-init sets them (case 2's run), a failure naming each one off
OUT=$(sh $S); ok "29. the link guards on: pass" "$(has 'PASS link-guards' && echo 1)" "$OUT"
echo 0 > $ST_PROC/sys/fs/protected_symlinks; rm -f $ST_PROC/sys/fs/protected_regular
OUT=$(sh $S); ok "30. one off and one the kernel lacks: the failure names both" "$(has 'FAIL link-guards - off: fs.protected_symlinks=0 fs.protected_regular=none' && echo 1)" "$OUT"
echo 1 > $ST_PROC/sys/fs/protected_symlinks; echo 1 > $ST_PROC/sys/fs/protected_regular
echo "$NP/$((NP+NF)) passed"; [ $NF = 0 ]
