#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 19, item 3): Settings › Display › Drivers, the driver manager's requests.
#  - /usr/lib/rudolf/gpudriver on a stand-in /sys with a stand-in rpk (nothing installed or downloaded): the offer (listed for
#    this system, version, download size, licence, installed), the first start's once-only offer from Part 13's hardware
#    profile, install as one job with its steps (and offline: the open driver stays, and it says so; not published yet; a
#    refused package), "Use the open driver again" removing the extension only after a start on the open driver reached the
#    desktop, saying the space freed (never while NVIDIA's driver is in use, nor before such a start).
#  - rudolfd's gpu/driver requests (fixtures/gpuapi.c, accounts made as the page makes them, a stand-in gpudriver): install
#    and use-open only for an administrator whose password rudolfd checks; a standard account, a wrong password or none
#    refused; install a job; offered for anyone; an unknown action refused; nothing from the page reaches the command.
# The first part needs nothing; the second needs root (tmpfs on /run and /persist in a private mount namespace) and node.
#   sh gpudrv163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); G=$HERE/../../sys/root/usr/lib/rudolf/gpudriver
T=$(mktemp -d /tmp/gpudrv163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
mkdir -p $T/bin; printf '#!/bin/sh\nexit 0\n' > $T/bin/insmod; cp $T/bin/insmod $T/bin/rmmod; chmod +x $T/bin/*
# the stand-in rpk: RPKMODE says what the lists and the network are (listed, unlisted, offline, refused)
cat > $T/rpk <<EOF
#!/bin/sh
echo "rpk \$*" >> $T/rpk.log; M=\$(cat $T/mode)
inst=null; [ -f $T/db/nvidia-driver.info ] && inst='"595.112.07"'
case "\$1" in
refresh) [ "\$M" = offline ] && { echo "  could not download the package list"; exit 0; }; exit 0;;
sysext-offer) case "\$M" in
	offline) echo '{"ok":true,"name":"nvidia-driver","kernel":"6.18.9-rudolf","listed":false,"available":false,"installed":'\$inst'}';;
	unlisted) echo '{"ok":true,"name":"nvidia-driver","kernel":"6.18.9-rudolf","listed":true,"available":false,"installed":'\$inst'}';;
	*) echo '{"ok":true,"name":"nvidia-driver","kernel":"6.18.9-rudolf","listed":true,"available":true,"version":"595.112.07","size":214958080,"title":"NVIDIA'"'"'s graphics driver","license":"MIT/GPL-2.0 (the open kernel modules), NVIDIA Software License (the other files, redistributed unmodified)","installed":'\$inst'}';; esac;;
install) [ "\$M" = refused ] && { echo "Getting nvidia-driver"; echo "  refused: a system extension must be signed by Rudolf OS's release key"; exit 1; }
	[ "\$M" = dlfail ] && { echo "Getting nvidia-driver"; echo "  download failed"; exit 1; }
	mkdir -p $T/db $T/store; echo "kind = sysext" > $T/db/nvidia-driver.info; head -c 3145728 /dev/zero > $T/store/nvidia-driver.rpk; echo "Installed the system extension nvidia-driver 595.112.07";;
remove) rm -f $T/db/nvidia-driver.info $T/store/nvidia-driver.rpk; echo "Removed";;
esac
EOF
chmod +x $T/rpk
export PATH=$T/bin:$PATH GPU_NOMOUNT=1 GPU_SYS=$T/sys GPU_RUN=$T/run GPU_PERSIST=$T/persist GPU_EXT=$T/ext GPU_CMDLINE=$T/cmdline \
	GPU_LIST=$T/list GPU_MODROOT=$T/mods GPU_MODDIR=$T/mods/extra/nvidia GPU_RPK=$T/rpk GPU_HWP=$T/hwp GPU_PKGDB=$T/db GPU_PKGSTORE=$T/store GPU_SXOFF=$T/off
printf '# test\n10de:2684\tNVIDIA GeForce RTX 4090\n' > $T/list
card() { rm -rf $T/sys; mkdir -p $T/sys/bus/pci/devices/$1; d=$T/sys/bus/pci/devices/$1; echo 0x030000 > $d/class; echo 0x$2 > $d/vendor; echo 0x$3 > $d/device; echo 1 > $d/boot_vga; }
reset() { rm -rf $T/run $T/persist $T/ext $T/db $T/store $T/rpk.log $T/hwp; mkdir -p $T/run $T/persist $T/ext $T/mods/kernel/drivers/gpu/drm/nouveau $T/mods/extra/nvidia
	echo quiet > $T/cmdline; echo nouveau > $T/mods/kernel/drivers/gpu/drm/nouveau/nouveau.ko; printf 'start\tnone installed\n' > $T/ext/state; echo listed > $T/mode; }
st() { sh $G status; }
if [ "$1" != api ]; then
reset; card 0000:01:00.0 10de 2684
# 1.6.5: Steam's hint; the driver installed but the open one in use: NVIDIA's OpenGL, EGL and Vulkan are not asked first
export GPU_FLATPAK=$T/fp; S=$(st); ok "0. no Steam: no hint" "$(has "$S" '"steam":false,"offerSteam":false')" "$S"
mkdir -p $T/fp/app/com.valvesoftware.Steam; S=$(st); ok "...Steam there, the card can, the open driver: to be said once" "$(has "$S" '"steam":true,"offerSteam":true')" "$S"
sh $G offered >/dev/null; S=$(st); ok "...and then no more" "$(has "$S" '"steam":true,"offerSteam":false')" "$S"
mkdir -p $T/gl/usr/share/glvnd/egl_vendor.d $T/gl/usr/share/vulkan/icd.d; echo '{}' > $T/gl/usr/share/glvnd/egl_vendor.d/10_nvidia.json; echo '{}' > $T/gl/usr/share/vulkan/icd.d/nvidia_icd.json
GPU_GLROOT=$T/gl sh $G boot >/dev/null 2>&1; C=$(cat $T/run/gpu-covered 2>/dev/null); ok "...the open driver at the start: NVIDIA's EGL and Vulkan files covered" "$(has "$C" 10_nvidia.json)$(has "$C" nvidia_icd.json)" "$C"
# (the review, 2026-12-31) left out after a start that never answered, then NVIDIA's driver chosen: that is trying it again. Else the next start
# finds the extension left out and goes back to the open driver, and the choice can never be made
reset; card 0000:01:00.0 10de 2684; mkdir -p $T/off; echo "the desktop did not come up at the last start" > $T/off/nvidia-driver; echo other > $T/off/usbprint
sh $G set open >/dev/null; a=$([ -s $T/off/nvidia-driver ] && echo 1 || echo 0); sh $G set nvidia >/dev/null; ok "...chosen after it was left out: tried again at the next start (it alone, and not by choosing the open one)" "$a$([ ! -e $T/off/nvidia-driver ] && [ -s $T/off/usbprint ] && echo 1 || echo 0)" "$(ls $T/off)"
export GPU_FLATPAK=$T/none; reset; card 0000:01:00.0 10de 2684
S=$(st); ok "1. the offer: listed for this system, its version, download size and licence, not installed" "$(has "$S" '"offer":{"ok":true,"name":"nvidia-driver"')$(has "$S" '"version":"595.112.07","size":214958080')$(has "$S" 'NVIDIA Software License')$(has "$S" '"installed":null')" "$S"
ok "...status reads only the lists kept here (no refresh, no download)" "$(grep -q 'refresh\|install' $T/rpk.log && echo 0 || echo 1)" "$(cat $T/rpk.log)"
printf 'cpu=x\npci=10de:2684\nengine=kept\n' > $T/hwp; S=$(st)
ok "2. the first start's offer: the hardware profile found an eligible card" "$(has "$S" '"offerOnce":true')" "$S"
sh $G offered >/dev/null; S=$(st); ok "...once: shown, it is not offered again" "$(has "$S" '"offerOnce":false')" "$S"
rm -f $T/persist/gpu-driver.offered; printf 'pci=10de:1b80\n' > $T/hwp; S=$(st); ok "...not for a card NVIDIA's driver is not offered for (a GeForce 10)" "$(has "$S" '"offerOnce":false')" "$S"
printf 'pci=8086:46a8\n' > $T/hwp; S=$(st); ok "...nor for another maker's card" "$(has "$S" '"offerOnce":false')" "$S"
# install
echo offline > $T/mode; O=$(sh $G install); r=$?
ok "3. install offline: the open driver stays, and it says so" "$([ $r = 3 ] && echo 1)$(has "$O" 'offline: the list of drivers could not be read (no network?): the open driver stays')$([ "$(cat $T/persist/gpu-driver 2>/dev/null || echo open)" = open ] && echo 1)" "$r $O"
echo unlisted > $T/mode; O=$(sh $G install); r=$?
ok "...not published for this system yet: the same, saying so" "$([ $r = 3 ] && echo 1)$(has "$O" 'not published for this system yet')" "$r $O"
echo dlfail > $T/mode; O=$(sh $G install); r=$?
ok "...a download that did not finish: offline, the open driver stays" "$([ $r = 3 ] && echo 1)$(has "$O" 'offline: the download did not finish')$([ ! -e $T/persist/gpu-driver ] && echo 1)" "$r $O"
echo refused > $T/mode; O=$(sh $G install); r=$?
ok "...a package rpk refuses (not the release key's): an error, nothing chosen" "$([ $r = 1 ] && echo 1)$(has "$O" "error: NVIDIA's driver could not be installed: refused: a system extension must be signed by Rudolf OS's release key")$([ ! -e $T/persist/gpu-driver ] && echo 1)" "$r $O"
echo listed > $T/mode; O=$(sh $G install); r=$?
ok "4. install: one job, its steps said, installed and chosen for the next start" "$([ $r = 0 ] && echo 1)$(has "$O" 'step 1/3')$(has "$O" 'step 2/3 downloading and checking')$(has "$O" 'step 3/3')$(has "$O" 'done: ')$([ "$(cat $T/persist/gpu-driver)" = nvidia ] && echo 1)" "$r $O"
ok "...through rpk install --system (its checks: the release key, this base and kernel)" "$(grep -qx 'rpk install --system nvidia-driver' $T/rpk.log && echo 1)" "$(cat $T/rpk.log)"
S=$(st); ok "...status: installed, chosen; the first start's offer no longer made" "$(has "$S" '"installed":"595.112.07"')$(has "$S" '"choice":"nvidia"')$(has "$S" '"offerOnce":false')" "$S"
card 0000:00:02.0 8086 46a8; O=$(sh $G install); r=$?; card 0000:01:00.0 10de 2684
ok "...refused for a computer without an eligible card" "$([ $r = 1 ] && echo 1)$(has "$O" 'error: this computer has no NVIDIA graphics card')" "$r $O"
# use the open driver again
printf 'start\twith extensions\nnvidia-driver\t595.112.07\tin-use\t\n' > $T/ext/state; echo nvidia > $T/run/gpu-driver
S=$(sh $G use-open); ok "5. Use the open driver again: the open driver from the next start, the removal waiting" "$(has "$S" '"choice":"open"')$(has "$S" '"removing":true')$([ -f $T/db/nvidia-driver.info ] && echo 1)" "$S"
sh $G good; ok "...not removed while NVIDIA's driver is still in use (this start)" "$([ -f $T/db/nvidia-driver.info ] && [ -e $T/persist/gpu-driver.remove ] && echo 1)"
rm -f $T/run/gpu-driver; rm -f $T/run/gpu-health; sh $G good; S=$(st)
ok "...a start on the open driver reached the desktop: removed, and the space freed said" "$([ ! -f $T/db/nvidia-driver.info ] && echo 1)$(has "$S" '"removing":false')$(has "$S" '"removed":{"at":')$(has "$S" '"freed":3145728')" "$S"
ok "...said in the health log" "$(grep -q "NVIDIA's driver removed after a start on the open driver: 3 MB freed" $T/run/gpu-health && echo 1)" "$(cat $T/run/gpu-health 2>&1)"
S=$(sh $G use-open); ok "...with nothing installed it waits for nothing" "$(has "$S" '"removing":false')" "$S"
echo listed > $T/mode; sh $G install >/dev/null; sh $G use-open >/dev/null; sh $G set nvidia >/dev/null; rm -f $T/run/gpu-driver; sh $G good
ok "...choosing NVIDIA's driver again before that start cancels the removal" "$([ -f $T/db/nvidia-driver.info ] && [ ! -e $T/persist/gpu-driver.remove ] && echo 1)"
ok "6. the session lets gpudriver good run on the open driver too (the removal)" "$(grep -q 'gpu_ok() { \[ -e /run/rudolf/heartbeat \] && \[ -x /usr/lib/rudolf/gpudriver \]' $HERE/../../sys/root/usr/lib/rudolf/session && echo 1)"
fi

# rudolfd's requests
if [ "$(id -u)" = 0 ] && command -v node >/dev/null && [ -z "$GD_INNER" ]; then exec env GD_INNER=1 GD_N=$N GD_F=$F unshare -m sh "$0" api; fi
if [ "$1" = api ]; then N=$GD_N; F=$GD_F
	mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
	printf '#!/bin/sh\necho "gpudriver $*" >> %s/api.log\necho "{\\"ok\\":true,\\"said\\":\\"$1\\"}"\n' $T > $T/fakegd; chmod 755 $T/fakegd
	gcc -O1 -w -DGPU_SH="\"$T/fakegd\"" -o $T/api $HERE/fixtures/gpuapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build of the API"; exit 1; }
	node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json >/dev/null || { echo "FAIL node"; exit 1; }
	api() { $T/api $T/ls.json "$@"; }; : > $T/api.log
	o=$(api "GET gpu/driver"); ok "7. rudolfd: GET gpu/driver is gpudriver's status" "$(has "$o" '200 OK')$(grep -qx 'gpudriver status' $T/api.log && echo 1)" "$o"
	printf '{"n":"Bob","p":"bob-pass"}' > $T/b; o=$(api "POST gpu/driver/install <$T/b" "POST gpu/driver/use-open <$T/b")
	ok "...install and Use the open driver again: a standard account is refused" "$(has "$o" '403')$(has "$o" 'only an administrator')$(grep -q 'install\|use-open' $T/api.log && echo 0 || echo 1)" "$o"
	printf '{"n":"Ann","p":"wrong"}' > $T/b; o=$(api "POST gpu/driver/install <$T/b" "POST gpu/driver/install" "POST gpu/driver/use-open")
	ok "...a wrong password, or none, too" "$(has "$o" 'Wrong password')$(grep -q 'install\|use-open' $T/api.log && echo 0 || echo 1)$([ "$(echo "$o" | grep -c '403')" = 3 ] && echo 1)" "$o"
	printf '{"n":"Ann","p":"pw-ann \303\274"}' > $T/b; o=$(api "POST gpu/driver/install <$T/b"); for i in 1 2 3 4 5 6 7 8 9 10; do [ -e /run/rudolf/job.status ] && break; timeout 0.3 tail -f /dev/null; done
	ok "...an administrator with the password: install as a job (job.name nvidia-driver), in the health log" "$(has "$o" '200')$(grep -qx 'gpudriver install' $T/api.log && echo 1)$(grep -qx nvidia-driver /run/rudolf/job.name && echo 1)$(grep -q "NVIDIA's driver: download and installation asked by Ann" /persist/var/log/health.log && echo 1)" "$o $(cat $T/api.log)"
	o=$(api "POST gpu/driver/use-open <$T/b"); ok "...and Use the open driver again" "$(has "$o" '"said":"use-open"')$(grep -qx 'gpudriver use-open' $T/api.log && echo 1)" "$o"
	o=$(api "POST gpu/driver/offered"); ok "...the first start's offer marked shown without a password (it only stops the offer)" "$(has "$o" '"said":"offered"')" "$o"
	o=$(api "POST gpu/driver/remove <$T/b" "POST gpu/driver/install%20x <$T/b" "GET gpu/driver/install"); n=$(grep -c . $T/api.log)
	ok "...an unknown action, or a GET of an action, refused; nothing from the page reaches the command" "$(has "$o" 'unknown graphics driver action')$(has "$o" 'use POST')$([ "$n" = 4 ] && echo 1)" "$o $(cat $T/api.log)"
fi
[ "$(id -u)" = 0 ] && command -v node >/dev/null || echo "SKIP 7. rudolfd's requests (needs root)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
