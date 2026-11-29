#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 11, item 1): the graphics drivers the base layer lacked, from the build machine's
# Ubuntu 24.04 packages (installed on demand, as mkpipewire.sh's):
#   Vulkan (mesa-vulkan-drivers; the loader and NVK come from addnvk.sh, which runs first)
#     usr/lib/MA/libvulkan_radeon.so       RADV: AMD Radeon, GCN and newer (the Vivobook Go's Radeon 610M among them)
#     usr/lib/MA/libvulkan_intel.so        ANV: Intel, Skylake (2015) and newer, Arc
#     usr/lib/MA/libvulkan_intel_hasvk.so  HASVK: Intel Ivy Bridge to Broadwell (2012-2015)
#     usr/lib/MA/libvulkan_lvp.so          lavapipe: Vulkan on the processor, where no card has it (virtual machines)
#     usr/lib/MA/libVkLayer_MESA_device_select.so and its layer file: the right card first on a computer with two
#     usr/share/vulkan/icd.d/*.json, usr/share/vulkan/implicit_layer.d/*.json (each naming its library by full path)
#   Hardware video decoding (VA-API; libva itself is already in the base layer, mkrootfs.sh)
#     usr/lib/MA/dri/radeonsi_drv_video.so, r600_, nouveau_, virtio_gpu_   (mesa-va-drivers: AMD, older NVIDIA, VMs)
#     usr/lib/MA/dri/iHD_drv_video.so      (intel-media-va-driver: Intel Broadwell and newer; MIT)
# Nothing here is loaded until a program asks for Vulkan or for a video decoder, and then only the driver for the card the
# computer has: a driver for hardware that is not there is never used. Prints what it added, piece by piece and in all;
# fails, named, when a piece is missing or the whole is over its budget (48 MB).
#   sh addgpu.sh ROOT     (as root: ROOT is the base layer's tree)
# RUDOLF_NO_NVK (local test builds without Ubuntu's packages, never set in the workflow) skips it, as it skips addnvk.sh.
# GPL-2.0-or-later.
set -e
[ -n "$RUDOLF_NO_NVK" ] && { echo "addgpu: skipped (RUDOLF_NO_NVK)"; exit 0; }
ROOT=$1; [ -d "$ROOT" ] || { echo "usage: addgpu.sh ROOT"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
ML=/usr/lib/$MA
BUDGET=$((48 * 1024 * 1024))
PKGS="mesa-vulkan-drivers mesa-va-drivers"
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
# (RADV and ANV must be there; HASVK and lavapipe are said to be missing when this Mesa no longer builds them)
for d in radeon:RADV,AMD:1 intel:ANV,Intel:1 intel_hasvk:HASVK,older-Intel:0 lvp:lavapipe,the-processor:0; do
	n=${d%%:*}; w=${d#*:}; must=${w##*:}; w=${w%:*}
	j=$(icd "$n")
	[ -n "$j" ] || [ $must = 0 ] || { echo "addgpu: no ${n}_icd JSON in mesa-vulkan-drivers, whose Vulkan files are: $(echo "$ICDS" | tr '\n' ' ')"; exit 1; }
	[ -n "$j" ] || { echo "addgpu: Vulkan ($(echo "$w" | tr ',-' '  ')): not in this Mesa, left out"; continue; }
	add_json "$j" /usr/share/vulkan/icd.d "Vulkan ($(echo "$w" | tr ',-' '  '))"
done
for j in /usr/share/vulkan/implicit_layer.d/VkLayer_MESA_device_select*.json; do
	[ -f "$j" ] && add_json "$j" /usr/share/vulkan/implicit_layer.d "Vulkan's choice of card (Mesa's device select layer)"
done
# VA-API drivers: each file in dri/ ending _drv_video.so that the two packages hold (hard links in Mesa 25 count once)
VA=$(dpkg -L $(echo "$PKGS" | tr ' ' '\n' | grep -- '-va-driver') 2>/dev/null | grep '_drv_video\.so$' | sort -u)
[ -n "$VA" ] || { echo "addgpu: no VA-API driver in $(echo "$PKGS" | tr ' ' '\n' | grep -- '-va-driver' | tr '\n' ' ')"; exit 1; }
VB=0; seen=""
for f in $VA; do
	[ -e "$f" ] || continue; ino=$(stat -L -c %i "$f")
	r=$(add_lib "$f" "$ML/dri/")
	case " $seen " in *" $ino "*) ;; *) VB=$((VB + r)); seen="$seen $ino" ;; esac
	echo "addgpu: video decoding: $(basename "$f")"
done
TOTAL=$((TOTAL + VB)); echo "addgpu: video decoding: $((VB / 1024)) KB in all"
[ $TOTAL -lt $BUDGET ] || { echo "addgpu: the graphics drivers add $((TOTAL / 1024)) KB to the base layer: over their $((BUDGET / 1048576)) MB budget (docs/plan-1.6.3.md Part 11)"; exit 1; }
echo "addgpu: $((TOTAL / 1024)) KB added (the libraries they needed among them), of a $((BUDGET / 1048576)) MB budget"
