#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 11, item 1): the graphics drivers the base layer lacked, from the build machine's
# Ubuntu 24.04 packages (installed on demand, as mkpipewire.sh's):
#   Vulkan (mesa-vulkan-drivers; the loader and NVK come from addnvk.sh, which runs first)
#     usr/lib/MA/libvulkan_radeon.so       RADV: AMD Radeon, GCN and newer (the Vivobook Go's Radeon 610M among them)
#     usr/lib/MA/libvulkan_intel.so        ANV: Intel, Skylake (2015) and newer, Arc
#     usr/lib/MA/libVkLayer_MESA_device_select.so and its layer file: the right card first on a computer with two
#     usr/share/vulkan/icd.d/*.json, usr/share/vulkan/implicit_layer.d/*.json (each naming its library by full path)
#   Hardware video decoding (VA-API; libva itself is already in the base layer, mkrootfs.sh)
#     usr/lib/MA/dri/radeonsi_drv_video.so and r600_, nouveau_, virtio_gpu_ (mesa-va-drivers: one driver, hard-linked)
#     usr/lib/MA/dri/iHD_drv_video.so      (intel-media-va-driver: Intel Broadwell and newer; MIT)
#   The graphics card's name for Chromium (1.6.4, docs/plan-1.6.4.md Part 21, item 12)
#     usr/lib/MA/libpci.so.3               (libpci3, pciutils' library; GPL-2.0-or-later, 80 KB): ANGLE opens it to read
#                                          the card's PCI vendor and device; without it Chromium's GPU process knows the card
#                                          as 0000:0000 and VA-API opens no render node (vaapi_wrapper.cc: only the active
#                                          card's), so no video was ever decoded on the card. Ubuntu's snap carries it too.
# Nothing here is loaded until a program asks for Vulkan or for a video decoder, and then only the driver for the card the
# computer has: a driver for hardware that is not there is never used. Prints what it added, piece by piece and in all;
# fails, named, when a piece is missing or the whole is over its budget (96 MB; about 30 MB compressed in the image).
#   sh addgpu.sh ROOT     (as root: ROOT is the base layer's tree)
# RUDOLF_NO_NVK (local test builds without Ubuntu's packages, never set in the workflow) skips it, as it skips addnvk.sh.
# GPL-2.0-or-later.
set -e
[ -n "$RUDOLF_NO_NVK" ] && { echo "addgpu: skipped (RUDOLF_NO_NVK)"; exit 0; }
ROOT=$1; [ -d "$ROOT" ] || { echo "usage: addgpu.sh ROOT"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
ML=/usr/lib/$MA
BUDGET=$((96 * 1024 * 1024))
PKGS="mesa-vulkan-drivers mesa-va-drivers libpci3"
[ "$MA" = x86_64-linux-gnu ] && PKGS="$PKGS intel-media-va-driver"
have() { dpkg -s "$1" >/dev/null 2>&1; }
need=""; for p in $PKGS; do have "$p" || need="$need $p"; done
[ -z "$need" ] || { apt-get update -qq && apt-get install -y -qq $need; } >/dev/null 2>&1 || true
for p in $PKGS; do have "$p" || { echo "addgpu: $p could not be installed on the build machine (apt-get install $PKGS)"; exit 1; }; done
mkdir -p "$ROOT$ML/dri" "$ROOT/usr/share/vulkan/icd.d" "$ROOT/usr/share/vulkan/implicit_layer.d"
TOTAL=0
sz() { stat -L -c %s "$1"; }
# a library and every library it needs that the tree lacks (counted with the piece that brought it)
add_lib() {   # $1: the library on this machine; $2: where it goes in ROOT; prints its bytes and its new dependencies'
	b=$(sz "$1"); cp -L "$1" "$ROOT$2"
	for l in $(ldd "$1" | awk '/=>/{print $3}' | sort -u); do
		n=$(basename "$l")
		[ -e "$ROOT$ML/$n" ] || [ -e "$ROOT/lib/$MA/$n" ] || [ -e "$ROOT/usr/lib/$n" ] || { cp -L "$l" "$ROOT$ML/"; b=$((b + $(sz "$l"))); echo "addgpu:   needs $n" >&2; }
	done
	miss=$(ldd "$1" | awk '/not found/{print $1}' | tr '\n' ' ')
	[ -z "$miss" ] || { echo "addgpu: $(basename "$1") needs libraries the build machine lacks: $miss" >&2; exit 1; }
	echo "$b"
}
# a Vulkan driver or layer by its JSON file: the file rewritten to name the library where Rudolf OS keeps it
add_json() {   # $1: the JSON file; $2: the folder it goes in (under ROOT); $3: what it is, for the report
	j=$1; [ -f "$j" ] || { echo "addgpu: $(basename "$j") is missing (apt-get install mesa-vulkan-drivers)"; exit 1; }
	lib=$(sed -n 's/.*"library_path": *"\([^"]*\)".*/\1/p' "$j" | head -1)
	case "$lib" in /*) ;; *) lib=$ML/$lib ;; esac
	[ -f "$lib" ] || { echo "addgpu: $(basename "$j") names $lib, which is not there"; exit 1; }
	b=$(add_lib "$lib" "$ML/")
	sed "s#\"library_path\": *\"[^\"]*\"#\"library_path\": \"$ML/$(basename "$lib")\"#" "$j" > "$ROOT$2/$(basename "$j")"
	TOTAL=$((TOTAL + b)); echo "addgpu: $3: $(basename "$lib"), $((b / 1024)) KB"
}
ARCH=${MA%%-*}
# a driver's JSON file by its name (Mesa names them NAME_icd.ARCH.json or, since 25, NAME_icd.json; the package's own list says)
ICDS=$(dpkg -L mesa-vulkan-drivers 2>/dev/null | grep '/icd\.d/.*\.json$' || true)
icd() { echo "$ICDS" | grep -E "/$1_icd(\.$ARCH)?\.json$" | head -1; }
# Which ones (measured on 2026-11-29, Mesa 25.2 on Ubuntu 24.04; docs/plan-1.6.3.md Part 11 has the numbers): RADV 14.9 MB and ANV 20.7 MB go in. HASVK (16.8 MB, Intel
# 2012-2015, which have OpenGL already) and lavapipe (11.6 MB, Vulkan on the processor) stay out: 28 MB for few computers.
for d in radeon:RADV,AMD intel:ANV,Intel; do
	n=${d%%:*}; w=${d#*:}
	j=$(icd "$n")
	[ -n "$j" ] || { echo "addgpu: no ${n}_icd JSON in mesa-vulkan-drivers, whose Vulkan files are: $(echo "$ICDS" | tr '\n' ' ')"; exit 1; }
	add_json "$j" /usr/share/vulkan/icd.d "Vulkan ($(echo "$w" | tr ',' ' '))"
done
for j in /usr/share/vulkan/implicit_layer.d/VkLayer_MESA_device_select*.json; do
	[ -f "$j" ] && add_json "$j" /usr/share/vulkan/implicit_layer.d "Vulkan's choice of card (Mesa's device select layer)"
done
# VA-API drivers. Mesa 25.2 builds ONE video driver (42.5 MB, measured) and names it per card with hard links, so AMD's
# (radeonsi, GCN and newer; r600, Radeon HD 2000-6000), older NVIDIA's (nouveau) and the virtual machines' (virtio_gpu) are
# one file in the tree too: the first is copied, the others linked to it, and squashfs keeps a hard link once. d3d12 (Windows'
# WSL only) is left out. Intel's iHD (13.9 MB with its libigdgmm) is a driver of its own.
VB=0; VAF=$(dpkg -L $(echo "$PKGS" | tr ' ' '\n' | grep -- '-va-driver') 2>/dev/null | grep '_drv_video\.so$' | sort -u)
first=""; fino=""
for n in radeonsi r600 nouveau virtio_gpu iHD; do
	[ "$n" = iHD ] && [ "$MA" != x86_64-linux-gnu ] && continue
	f=$(echo "$VAF" | grep "/${n}_drv_video\.so$" | head -1)
	[ -n "$f" ] && [ -e "$f" ] || { [ "$n" = radeonsi ] || [ "$n" = iHD ] || { echo "addgpu: video decoding: ${n}_drv_video.so is not in this Mesa, left out"; continue; }
		echo "addgpu: ${n}_drv_video.so is in neither $(echo "$PKGS" | tr ' ' '\n' | grep -- '-va-driver' | tr '\n' ' ')"; exit 1; }
	ino=$(stat -L -c %i "$f")
	if [ -n "$first" ] && [ "$ino" = "$fino" ]; then
		ln -f "$ROOT$ML/dri/$(basename "$first")" "$ROOT$ML/dri/$(basename "$f")"
		echo "addgpu: video decoding: ${n}_drv_video.so, the same driver as $(basename "$first") (a hard link: 0 KB)"; continue
	fi
	r=$(add_lib "$f" "$ML/dri/"); VB=$((VB + r))
	[ "$n" = radeonsi ] && { first=$f; fino=$ino; }
	echo "addgpu: video decoding: ${n}_drv_video.so, $((r / 1024)) KB"
done
TOTAL=$((TOTAL + VB)); echo "addgpu: video decoding: $((VB / 1024)) KB in all"
# (1.6.4 Part 21, item 12) libpci.so.3, which Chromium's ANGLE opens by that name (dlopen) to know which card is drawing
PL=$ML/libpci.so.3; [ -e "$PL" ] || { echo "addgpu: $PL is missing (apt-get install libpci3)"; exit 1; }
r=$(add_lib "$PL" "$ML/"); TOTAL=$((TOTAL + r)); echo "addgpu: the card's name for Chromium: libpci.so.3, $((r / 1024)) KB"
[ $TOTAL -lt $BUDGET ] || { echo "addgpu: the graphics drivers add $((TOTAL / 1024)) KB to the base layer: over their $((BUDGET / 1048576)) MB budget (docs/plan-1.6.3.md Part 11)"; exit 1; }
echo "addgpu: $((TOTAL / 1024)) KB added (the libraries they needed among them), of a $((BUDGET / 1048576)) MB budget"
