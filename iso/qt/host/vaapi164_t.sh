#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 21, item 12; the owner's ThinkPad, 2026-12-20): Chromium's hardware video decoding never
# started ("VADisplayStateSingleton::PreSandboxInitialization() ... failed to find a suitable render node"), so every video was
# decoded by the processor (87-90 °C). The cause: Chromium's GPU process learns the graphics card from ANGLE, which reads its
# PCI vendor and device through libpci.so.3 (dlopen; gpu_info_util/SystemInfo_libpci.cpp), and Rudolf OS had no libpci. The
# card was 0000:0000, and VA-API opens only the render node of the card that matches it (media/gpu/vaapi/vaapi_wrapper.cc), so
# none. What can be checked without the card: the files (libpci in the base layer, from both the release's path and the full
# build's; the release's layer check asks for it), the environment (LIBVA_DRIVERS_PATH: the base layer's driver folder, only
# with the features), the switches (the sandbox never weakened, the features' names), the device permissions (render nodes
# readable and writable by the account), libva kept with Chromium only when the snap's is newer, an unchanged Chromium's
# kept layer refreshed when the snap's newer libva differs from it, and ANGLE's scan itself through libpci where this
# machine has it.   sh vaapi164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SE=$ISO/sys/root/usr/lib/rudolf/session
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(echo "$3" | head -c 1200)}"; F=$((F+1)); fi; }
W=$(mktemp -d); trap 'rm -rf $W' EXIT
G=$ISO/systools/addgpu.sh; M=$ISO/mkrootfs.sh; C=$ISO/systools/ci_release.sh; L=$ISO/systools/layercheck.sh; CF=$ISO/systools/chromium_fetch.sh

# ---- the files
ok "1. the release's base layer gets libpci.so.3: addgpu.sh installs libpci3 on the build machine and copies it with what it needs" \
	"$(grep -q '^PKGS="mesa-vulkan-drivers mesa-va-drivers libpci3"$' $G && grep -q '^PL=$ML/libpci.so.3; \[ -e "$PL" \] || { echo "addgpu: $PL is missing' $G && grep -q '^r=$(add_lib "$PL" "$ML/"); TOTAL=$((TOTAL + r))' $G && echo 1)"
ok "2. ...counted in its budget, before the budget is checked, and a change to addgpu.sh rebuilds the base layer" \
	"$([ "$(grep -n 'add_lib "$PL"' $G | cut -d: -f1)" -lt "$(grep -n '^\[ $TOTAL -lt $BUDGET \]' $G | cut -d: -f1)" ] && grep -q 'systools/addgpu.sh) | sha256sum' $C && echo 1)"
ok "3. the full build's root (mkrootfs.sh) has it too, with the libraries Chromium opens at run time, and says so when missing" \
	"$(grep -E '^for l in .* libva\.so\.2 libva-drm\.so\.2 libpci\.so\.3 ' $M >/dev/null && grep -q 'libpci.so.3 is missing (apt-get install libpci3)' $M && echo 1)"
# the release's layer check: a layer with a VA-API driver and no libpci is refused; with it, passes
if command -v mksquashfs >/dev/null && command -v unsquashfs >/dev/null; then
	T=$W/t; mkdir -p $T/usr/bin $T/usr/lib/x86_64-linux-gnu/dri $T/usr/lib/x86_64-linux-gnu/spa-0.2/v4l2 $T/etc/wireplumber/main.lua.d
	for f in usr/bin/pipewire usr/bin/wireplumber; do printf '#!/bin/sh\n' > $T/$f; chmod 755 $T/$f; done
	for f in usr/lib/x86_64-linux-gnu/spa-0.2/v4l2/libspa-v4l2.so etc/wireplumber/main.lua.d/51-no-alsa.lua etc/wireplumber/main.lua.d/51-no-bluez.lua \
		usr/lib/x86_64-linux-gnu/liblua5.4.so.0 usr/lib/x86_64-linux-gnu/dri/radeonsi_drv_video.so usr/lib/x86_64-linux-gnu/libva.so.2 usr/lib/x86_64-linux-gnu/libva-drm.so.2; do : > $T/$f; done
	mksquashfs $T $W/a.sfs -quiet -no-progress -noappend >/dev/null 2>&1; A=$(sh $L $W/a.sfs 2>&1)
	: > $T/usr/lib/x86_64-linux-gnu/libpci.so.3; mksquashfs $T $W/b.sfs -quiet -no-progress -noappend >/dev/null 2>&1; B=$(sh $L $W/b.sfs 2>&1)
	rm $T/usr/lib/x86_64-linux-gnu/libpci.so.3 $T/usr/lib/x86_64-linux-gnu/dri/radeonsi_drv_video.so; mksquashfs $T $W/c.sfs -quiet -no-progress -noappend >/dev/null 2>&1; CC=$(sh $L $W/c.sfs 2>&1)
	ok "4. the release's layer check refuses a base layer with a VA-API driver and no libpci.so.3, takes it with one" "$(echo "$A" | grep -q 'libpci.so.3 (Chromium' && echo "$B" | grep -q '^PASS' && echo 1)" "$A / $B"
	ok "5. ...and does not ask for it of a layer without a VA-API driver (pipewire-check's tree)" "$(echo "$CC" | grep -q '^PASS' && echo 1)" "$CC"
else echo "SKIP 4-5: no squashfs-tools here (apt-get install squashfs-tools)"; fi

# ---- the environment
awk '/^\tVAFEAT=""$/{f=1} f{print} f&&/LIBVA_DRIVERS_PATH/{exit}' "$SE" | sed "s#/usr/lib/\*/dri#$W/lib/*/dri#g; s#/run/rudolf/#$W/run/#g" > $W/va.sh
mkdir -p $W/run $W/lib/x86_64-linux-gnu/dri
e() { MODE=$1 SETTING=$2 sh -c ". $W/va.sh; echo \"\${LIBVA_DRIVERS_PATH:-none}\""; }
ok "6. no VA-API driver in the image: no LIBVA_DRIVERS_PATH" "$([ "$(e gpu full)" = none ] && echo 1)" "$(e gpu full)"
: > $W/lib/x86_64-linux-gnu/dri/radeonsi_drv_video.so
ok "7. a driver, the card drawing, \"full\": LIBVA_DRIVERS_PATH is the base layer's driver folder, exported" "$([ "$(e gpu full)" = $W/lib/x86_64-linux-gnu/dri ] && grep -q '^	\[ -n "\$VADIR" \] && export LIBVA_DRIVERS_PATH="\$VADIR"$' "$SE" && echo 1)" "$(e gpu full)"
ok "8. ...and none with SwiftShader (the software display, games, soft), where Chromium does not decode on the card" "$([ "$(e soft full)" = none ] && [ "$(e gpu games)" = none ] && [ "$(e gpu soft)" = none ] && echo 1)"
ok "9. the desktop's Chromium, Native and Lite start through su as the account's user without clearing the environment" \
	"$(! grep -E 'su (-|-l|--login) ' "$SE" | grep -q chrome && ! grep -q 'env -i' "$SE" && grep -q 'su -s /bin/sh rudolf -c "exec $LAUNCH /opt/chromium/chrome --rudolf-kiosk' "$SE" && echo 1)"

# ---- the switches: the sandbox is never weakened, the features are the ones this Chromium knows
ok "10. no Chromium started without its sandbox or its GPU sandbox (--no-sandbox, --disable-gpu-sandbox, --disable-seccomp)" \
	"$(! grep -nE -- '--(no-sandbox|disable-gpu-sandbox|disable-seccomp-filter-sandbox|disable-setuid-sandbox)' "$SE" && echo 1)"
ok "11. the features: VaapiVideoDecoder and the Linux GL ones (Chromium 124 and newer), and nothing forcing a render node" \
	"$(grep -q 'VAFEAT=",AcceleratedVideoDecodeLinuxGL,AcceleratedVideoDecodeLinuxZeroCopyGL,AcceleratedVideoEncoder,VaapiVideoDecodeLinuxGL,VaapiVideoDecoder,VaapiVideoEncoder"' "$SE" && ! grep -qE -- '--(render-node-override|hardware-video-device-path)' "$SE" && echo 1)"

# ---- the device permissions
R=$ISO/sys/root/usr/lib/udev/rules.d/90-rudolf.rules
ok "12. render nodes are the account's to open read-write (VA-API opens /dev/dri/renderD* before the sandbox)" "$(grep -q 'SUBSYSTEM=="drm", KERNEL=="card\[0-9\]\*|renderD\[0-9\]\*", GROUP="44", MODE="0666"' $R && echo 1)"

# ---- libva with Chromium: the snap's, only when newer and when chrome runs on the snap's C library
awk '/^\t# 1.6.4 \(docs\/plan-1.6.4.md Part 21, item 12\): VA-API/{f=1} f{print} f&&/the snap carries none of its own/{exit}' $CF | sed "s#/usr/lib/\$VM/libva.so.2\")#$W/sys/libva.so.2\")#" > $W/cf.sh
ok "13. chromium_fetch.sh decides it in one block, after the C library is bundled" "$([ -s $W/cf.sh ] && [ "$(grep -n 'Part 21, item 12' $CF | head -1 | cut -d: -f1)" -gt "$(grep -n 'patchelf --set-interpreter' $CF | cut -d: -f1)" ] && grep -q "$W/sys/libva.so.2" $W/cf.sh && echo 1)"
snap() {   # $1: the snap's libva version (four digits) or "" for none; makes $W/c.snap
	rm -rf $W/sn; mkdir -p $W/sn/usr/lib/x86_64-linux-gnu/chromium-browser
	[ -n "$1" ] && { : > $W/sn/usr/lib/x86_64-linux-gnu/libva.so.2.$1.0; : > $W/sn/usr/lib/x86_64-linux-gnu/libva-drm.so.2.$1.0
		ln -s libva.so.2.$1.0 $W/sn/usr/lib/x86_64-linux-gnu/libva.so.2; ln -s libva-drm.so.2.$1.0 $W/sn/usr/lib/x86_64-linux-gnu/libva-drm.so.2; }
	rm -f $W/c.snap; mksquashfs $W/sn $W/c.snap -quiet -no-progress -noappend >/dev/null 2>&1; }
run() {   # $1: glibc bundled (1) or not; prints what is beside chrome
	rm -rf $W/out $W/va; mkdir -p $W/out; [ "$1" = 1 ] && mkdir -p $W/out/glibc
	W=$W OUT=$W/out ARCH=amd64 bash -c ". $W/cf.sh" 2>$W/cf.err; ls $W/out | grep libva | tr '\n' ' '; }
if command -v mksquashfs >/dev/null; then
	mkdir -p $W/sys; : > $W/sys/libva.so.2.2000.0; ln -sf libva.so.2.2000.0 $W/sys/libva.so.2
	snap 2200; o=$(run 1); ok "14. the snap's libva newer (2.22 over 2.20) and chrome on the snap's C library: both kept beside chrome" "$([ "$o" = "libva-drm.so.2 libva.so.2 " ] && [ ! -L $W/out/libva.so.2 ] && echo 1)" "[$o] $(cat $W/cf.err)"
	o=$(run 0); ok "15. ...but not when chrome runs on this machine's C library" "$([ -z "$o" ] && echo 1)" "[$o] $(cat $W/cf.err)"
	snap 2000; o=$(run 1); ok "16. the snap's not newer: the system's serves" "$([ -z "$o" ] && echo 1)" "[$o] $(cat $W/cf.err)"
	snap ""; o=$(run 1); ok "17. the snap has none: the system's serves" "$([ -z "$o" ] && grep -q 'carries none' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	# the snap carries no libva of its own (the real one since core26): its GPU content snap's (mesa-2604), from the store
	{ echo 'store_snap() { [ "$1" = mesa-2604 ] && [ -s "$W/g.stand" ] && cp "$W/g.stand" "$2" && echo 26.0.3-snap278; }'; cat $W/cf.sh; } > $W/cfg.sh
	gsnap() {   # $1: the provider's libva version, or "" for a provider without one; $2: the plug's provider name
		rm -rf $W/sn $W/gp $W/g.stand; mkdir -p $W/sn/meta $W/sn/usr/lib/chromium-browser $W/gp/mesa-2604/usr/lib/x86_64-linux-gnu $W/gp/mesa-2604/usr/lib/i386-linux-gnu/dri
		printf 'name: chromium\nbase: core26\napps:\n  chromium:\n    plugs:\n    - opengl\nplugs:\n  gtk-3-themes:\n    interface: content\n    default-provider: gtk-common-themes\n  gpu-2604:\n    interface: content\n    target: $SNAP/gpu-2604\n    default-provider: %s\n  desktop:\n    mount-host-font-cache: false\n' "$2" > $W/sn/meta/snap.yaml
		mksquashfs $W/sn $W/c.snap -quiet -no-progress -noappend >/dev/null 2>&1
		D=$W/gp/mesa-2604/usr/lib/x86_64-linux-gnu
		[ -n "$1" ] && { printf 'va%s' "$1" > $D/libva.so.2.$1.0; printf 'drm%s' "$1" > $D/libva-drm.so.2.$1.0; ln -s libva.so.2.$1.0 $D/libva.so.2; ln -s libva-drm.so.2.$1.0 $D/libva-drm.so.2
			: > $D/libva-x11.so.2.$1.0; : > $W/gp/mesa-2604/usr/lib/i386-linux-gnu/libva.so.2.$1.0; : > $D/../x86_64-linux-gnu/libgallium.so; }
		mksquashfs $W/gp $W/g.stand -quiet -no-progress -noappend >/dev/null 2>&1; }
	grun() { rm -rf $W/out $W/va $W/vm $W/vg $W/g.snap; mkdir -p $W/out; [ "$1" = 1 ] && mkdir -p $W/out/glibc
		W=$W OUT=$W/out ARCH=amd64 bash -c ". $W/cfg.sh" 2>$W/cf.err; ls $W/out | grep libva | tr '\n' ' '; }
	gsnap 2300 mesa-2604; o=$(grun 1)
	ok "17b. the snap has no libva but its gpu-2604 plug's provider (mesa-2604) has 2.23: its libva.so.2 and libva-drm.so.2 kept beside chrome, real files, nothing else" \
		"$([ "$o" = "libva-drm.so.2 libva.so.2 " ] && [ ! -L $W/out/libva.so.2 ] && [ "$(cat $W/out/libva.so.2)" = va2300 ] && [ "$(cat $W/out/libva-drm.so.2)" = drm2300 ] && grep -q 'GPU content snap mesa-2604 26.0.3-snap278' $W/cf.err && grep -q 'the snap.s (2300) is newer than this machine.s (2000)' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	o=$(grun 0); ok "17c. ...not when chrome runs on this machine's C library (the provider is not even fetched)" "$([ -z "$o" ] && ! grep -q 'GPU content snap' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	gsnap 2000 mesa-2604; o=$(grun 1); ok "17d. ...a provider's libva not newer than the system's: the system's serves" "$([ -z "$o" ] && grep -q 'is not newer' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	gsnap "" mesa-2604; o=$(grun 1); ok "17e. ...a provider without libva: the system's serves" "$([ -z "$o" ] && grep -q 'carries none' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	gsnap 2300 'mesa-2604;x'; o=$(grun 1); ok "17f. ...a provider name that is not a plain snap name is never fetched" "$([ -z "$o" ] && ! grep -q 'GPU content snap' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	gsnap 2300 other-gpu; o=$(grun 1); ok "17g. ...a provider the store does not have: said, and the system's serves" "$([ -z "$o" ] && grep -q 'could not be fetched' $W/cf.err && echo 1)" "[$o] $(cat $W/cf.err)"
	ok "18. mkrootfs.sh lists what the kept libva needs (chrome's own program loader), so the base layer has it" "$(grep -q 'opt/chromium/libvk_swiftshader.so opt/chromium/libva.so.2 opt/chromium/libva-drm.so.2; do' $M && echo 1)"
else echo "SKIP 14-18: no squashfs-tools here"; fi

# ---- an unchanged Chromium's kept layer is refreshed when chromium_fetch.sh brought the snap's newer libva
# (follow-up of 2026-12-20: r2026122003 kept Chromium 159's layer from before this step, so it still loaded the system's
# libva 2.20 and logged "Installed VAAPI version is too old. min supported version: 1.23 installed version: 1.20")
ok "20. ci_release.sh checks an unchanged Chromium's kept layer for the snap's newer libva before keeping it" \
	"$(grep -Fq 'if [ "$NV" = "$CH" ]; then' $C && grep -Fq 'chromium_libva_changed "$W/new/chromium.sfs" "$W/chrome" || { echo "Chromium $NV unchanged"; return 0; }' $C && ! grep -Fq '[ "$NV" = "$CH" ] && { echo "Chromium $NV unchanged"; return 0; }' $C && echo 1)"
if command -v mksquashfs >/dev/null && command -v unsquashfs >/dev/null; then
	awk '/^chromium_libva_changed\(\) \{/{f=1} f{print} f&&/^\}/{exit}' "$C" > $W/libva_fn.sh
	mkdir -p $W/lc/opt/chromium $W/newc $W/newd $W/newnone
	printf chrome > $W/lc/opt/chromium/chrome
	printf v1 > $W/newc/libva.so.2; printf d1 > $W/newc/libva-drm.so.2
	mksquashfs $W/lc $W/l0.sfs -quiet -no-progress -noappend >/dev/null 2>&1
	printf v1 > $W/lc/opt/chromium/libva.so.2; printf d1 > $W/lc/opt/chromium/libva-drm.so.2
	mksquashfs $W/lc $W/l1.sfs -quiet -no-progress -noappend >/dev/null 2>&1
	rm $W/lc/opt/chromium/libva-drm.so.2
	mksquashfs $W/lc $W/l2.sfs -quiet -no-progress -noappend >/dev/null 2>&1
	printf v1 > $W/newd/libva.so.2; printf d2 > $W/newd/libva-drm.so.2
	chk() { sh -c ". $W/libva_fn.sh; chromium_libva_changed \"\$1\" \"\$2\" && echo changed || echo same" _ "$1" "$2"; }
	m=$(chk $W/l0.sfs $W/newc); s=$(chk $W/l1.sfs $W/newc); m1=$(chk $W/l2.sfs $W/newc); d=$(chk $W/l1.sfs $W/newd); n=$(chk $W/l1.sfs $W/newnone)
	ok "21. ...the layer is refreshed when either snap libva file is missing or different, and kept when both are already there" \
		"$([ "$m" = changed ] && [ "$s" = same ] && [ "$m1" = changed ] && [ "$d" = changed ] && [ "$n" = same ] && echo 1)" \
		"missing=$m same=$s one-missing=$m1 different=$d no-snap-libva=$n"
else echo "SKIP 21: no squashfs-tools here (apt-get install squashfs-tools)"; fi
ok "22. ...the release notes name the unchanged Chromium's newer libva, and the start test and new-version note stay" \
	"$(grep -Fq 'NOTES+=("Chromium $NV (with newer libva)")' $C && grep -Fq 'NOTES+=("Chromium $NV")' $C && grep -Fq 'did not start inside Rudolf OS' $C && echo 1)"

# ---- ANGLE's own scan through libpci (gpu_info_util/SystemInfo_libpci.cpp), where this machine has libpci and its headers:
# each display-class PCI device with its vendor and device, as sysfs has them (on a machine with no display device: none)
if [ -n "$(ls /usr/include/pci/pci.h /usr/include/*/pci/pci.h 2>/dev/null)" ] && [ -d /sys/bus/pci ] && command -v cc >/dev/null; then
	PL=$(ls /usr/lib/*/libpci.so.3 2>/dev/null | head -1)
	cat > $W/scan.c <<'EOF'
#include <dlfcn.h>
#include <stdio.h>
#include <pci/pci.h>
int main(int c, char **v) {
	void *h = dlopen(v[1], RTLD_LAZY); if (!h) { printf("dlopen: %s\n", dlerror()); return 2; }
	struct pci_access *(*al)(void) = dlsym(h, "pci_alloc"); void (*in)(struct pci_access *) = dlsym(h, "pci_init");
	void (*sc)(struct pci_access *) = dlsym(h, "pci_scan_bus"); int (*fi)(struct pci_dev *, int) = dlsym(h, "pci_fill_info");
	void (*cl)(struct pci_access *) = dlsym(h, "pci_cleanup");
	if (!al || !in || !sc || !fi || !cl) return 3;
	struct pci_access *a = al(); in(a); sc(a);
	for (struct pci_dev *d = a->devices; d; d = d->next) { fi(d, PCI_FILL_IDENT | PCI_FILL_CLASS);
		if (d->device_class >> 8 == PCI_BASE_CLASS_DISPLAY && d->vendor_id && d->device_id) printf("%04x:%04x\n", d->vendor_id, d->device_id); }
	cl(a); return 0; }
EOF
	if cc -o $W/scan $W/scan.c -ldl 2>$W/cc.err; then
		got=$($W/scan "$PL" | sort); want=$(for d in /sys/bus/pci/devices/*; do case "$(cat $d/class)" in 0x03*) printf '%s:%s\n' "$(sed 's/^0x//' $d/vendor)" "$(sed 's/^0x//' $d/device)";; esac; done | sort)
		ok "19. ANGLE's scan through libpci.so.3 names every graphics card as sysfs does (here: ${want:-none})" "$([ "$got" = "$want" ] && echo 1)" "libpci [$got] sysfs [$want]"
	else echo "SKIP 19: the scan did not build ($(head -c 200 $W/cc.err))"; fi
else echo "SKIP 19: no libpci headers or no /sys/bus/pci here (apt-get install libpci-dev)"; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
