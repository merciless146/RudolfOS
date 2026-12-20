#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 11, item 1): systools/addgpu.sh -- AMD's and Intel's Vulkan drivers, Vulkan on the processor,
# Mesa's choice of card, and hardware video decoding (VA-API) -- packed into a base layer tree from the build machine's Ubuntu
# packages, as the release packs them. The tree is seeded with what the base layer already has (Mesa's libgallium and the
# Vulkan loader with what they need), so the budget counts only what the drivers add. Needs root and Ubuntu's packages
# (CI: gpu-check.yml); says SKIP without them.   sudo sh gpu163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..
MA=$(gcc -print-multiarch 2>/dev/null || echo x86_64-linux-gnu); ML=/usr/lib/$MA
ls $ML/libgallium-*.so >/dev/null 2>&1 && [ -e $ML/libvulkan.so.1 ] || { echo "SKIP: no Mesa or Vulkan loader here (apt-get install libgl1-mesa-dri libvulkan1)"; exit 0; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(echo "$3" | head -c 1500)}"; F=$((F+1)); fi; }
R=$(mktemp -d); trap 'rm -rf $R' EXIT; mkdir -p $R$ML $R/lib/$MA
# the seed: what the base layer has before addgpu.sh (mkrootfs.sh's Mesa and addnvk.sh's loader, with what they need)
for f in $ML/libgallium-*.so $ML/libvulkan.so.1; do cp -L $f $R$ML/; for l in $(ldd $f | awk '/=>/{print $3}'); do [ -e $R$ML/$(basename $l) ] || cp -L $l $R$ML/; done; done
for l in $(ldd /bin/sh | awk '/=>/{print $3}'); do cp -L $l $R$ML/ 2>/dev/null || true; done
before=$(find $R -type f | sort)
O=$(sh $ISO/systools/addgpu.sh $R 2>&1); RC=$?
echo "$O" | sed 's/^/    /'
ok "1. addgpu.sh packs the drivers, within its budget" "$([ $RC = 0 ] && echo "$O" | grep -q 'KB added .* of a 96 MB budget' && echo 1)" "$O"
ok "2. AMD's (RADV) and Intel's (ANV) Vulkan drivers, each named by its full path where Rudolf OS keeps it" "$(for n in radeon intel; do j=$(ls $R/usr/share/vulkan/icd.d/${n}_icd.json $R/usr/share/vulkan/icd.d/${n}_icd.${MA%%-*}.json 2>/dev/null | head -1); p=$(sed -n 's/.*"library_path": *"\([^"]*\)".*/\1/p' $j 2>/dev/null); [ -n "$p" ] && [ "${p#/}" != "$p" ] && [ -f "$R$p" ] || exit; done; echo 1)" "$(ls -l $R/usr/share/vulkan/icd.d/ 2>&1)"
bad=""; for f in $(find $R$ML -name 'libvulkan_*.so' -o -name 'libVkLayer_*.so' -o -name '*_drv_video.so'); do
	m=$(LD_LIBRARY_PATH=$R$ML ldd $f 2>&1 | awk '/not found/{print $1} /=>/{print $3}' | while read -r l; do case "$l" in $R/*) ;; /*) [ -e "$R$ML/$(basename $l)" ] || echo "$l";; *) echo "$l";; esac; done)
	[ -z "$m" ] || bad="$bad $(basename $f):[$m]"; done
ok "3. every driver finds every library it needs inside the tree" "$([ -z "$bad" ] && echo 1)" "$bad"
# (the runner has no AMD or Intel card, so no device answers: what is checked is that the Vulkan loader, reading the tree's own
#  JSON files, opens the tree's own copy of each driver, and that each loads with no error)
if command -v vulkaninfo >/dev/null; then
	JS=""; for j in $R/usr/share/vulkan/icd.d/radeon_icd*.json $R/usr/share/vulkan/icd.d/intel_icd*.json; do [ -f "$j" ] || continue
		sed "s#\"library_path\": *\"\([^\"]*\)\"#\"library_path\": \"$R\\1\"#" "$j" > "${j%.json}.here.json"; JS="$JS${JS:+:}${j%.json}.here.json"; done
	V=$(VK_LOADER_DEBUG=driver VK_DRIVER_FILES=$JS VK_ICD_FILENAMES=$JS LD_LIBRARY_PATH=$R$ML timeout 60 vulkaninfo --summary 2>&1)
	rm -f $R/usr/share/vulkan/icd.d/*.here.json
	ok "4. the Vulkan loader opens the tree's own RADV and ANV, and both load (no device answers: the runner has no card)" "$(echo "$V" | grep -q "$R$ML/libvulkan_radeon.so" && echo "$V" | grep -q "$R$ML/libvulkan_intel.so" && ! echo "$V" | grep -i -E 'failed to (load|open)|cannot open shared|undefined symbol' >/dev/null && echo 1)" "$(echo "$V" | head -40)"
else echo "SKIP 4: no vulkaninfo (apt-get install vulkan-tools)"; fi
ok "5. hardware video decoding: Mesa's VA-API driver for AMD, and Intel's" "$([ -e $R$ML/dri/radeonsi_drv_video.so ] && { [ "$MA" != x86_64-linux-gnu ] || [ -e $R$ML/dri/iHD_drv_video.so ]; } && echo 1)" "$(ls $R$ML/dri 2>&1)"
ok "5b. libpci.so.3, which Chromium's GPU process names the card with (without it VA-API opens no render node; 1.6.4 Part 21, item 12), and what it needs" "$([ -f $R$ML/libpci.so.3 ] && ! LD_LIBRARY_PATH=$R$ML ldd $R$ML/libpci.so.3 2>&1 | grep -q 'not found' && echo "$O" | grep -q 'the card.s name for Chromium: libpci.so.3' && echo 1)" "$(ls -l $R$ML/libpci* 2>&1)"
new=$(find $R -type f | sort > $R.after; echo "$before" | comm -13 - $R.after; rm -f $R.after)
odd=$(echo "$new" | grep -v -E '\.so(\.[0-9.]+)?$|/usr/share/vulkan/(icd|implicit_layer)\.d/[^/]+\.json$' | grep -v '\.here\.json$' || true)
ok "6. only libraries and their JSON files are added: no program, nothing that starts by itself" "$([ -z "$odd" ] && echo 1)" "$odd"
# (what the image grows by: the added files, hard links once, packed with xz as the release's squashfs layers are)
NEWF=$(echo "$new" | grep -v '\.here\.json$'); RAW=$(du -cb --apparent-size $NEWF 2>/dev/null | tail -1 | cut -f1)
XZB=$(cd / && echo "$NEWF" | sed "s#^$R/##" | tar -C $R -cf - -T - 2>/dev/null | xz -6 -T0 | wc -c)
echo "    the drivers: $((RAW / 1048576)) MB of files, $((XZB / 1048576)) MB packed (xz)"
ok "6b. ...and they add about 30 MB or less to the image, packed" "$([ "$XZB" -gt 0 ] && [ "$XZB" -lt 37748736 ] && echo 1)" "$((XZB / 1048576)) MB"
C=$ISO/systools/ci_release.sh
ok "7. the release runs it right after addnvk.sh (the loader first), and a change to it rebuilds the base layer" "$(grep -q 'systools/addnvk.sh "$W/broot"' $C && [ "$(grep -n 'addgpu.sh' $C | grep -v BSRC | head -1 | cut -d: -f1)" -gt "$(grep -n 'systools/addnvk.sh "$W/broot"' $C | cut -d: -f1)" ] && grep -q 'BSRC=.*systools/addgpu.sh' $C && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
