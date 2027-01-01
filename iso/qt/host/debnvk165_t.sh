#!/bin/sh
# 1.6.5 (the owner's Asus, RTX 3080 on the open driver: Linux and Windows programs' windows were stripes): rudolf-debian's own
# env_for() gives Debian's programs Mesa's newer NVIDIA driver (NOUVEAU_USE_ZINK=1) on a nouveau card of Turing or later whose
# driver Debian has, and nothing anywhere else. /sys and Debian's libraries stand in.   sh debnvk165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf $T' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 - '$2', not '$3'"; F=$((F+1)); fi; }
cat > $T/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$HERE/../../sys/rudolf-debian.c"
int main(int c, char **v) { (void)v; env_for(c > 1, "/"); printf("%s", getenv("NOUVEAU_USE_ZINK") ? getenv("NOUVEAU_USE_ZINK") : ""); return 0; }
X
gcc -O1 -w -o $T/h $T/h.c -DSYS_DRM="\"$T/drm\"" -DDEB_LIBS="\"$T/lib\"" -lcrypto -ldl || { echo "FAIL build"; exit 1; }
card() { mkdir -p $T/drm/card$1/device; ln -sfn ../../../bus/pci/drivers/$2 $T/drm/card$1/device/driver; echo $3 > $T/drm/card$1/device/device; }
none() { rm -rf $T/drm; }; L=$T/lib/x86_64-linux-gnu; L3=$T/lib/i386-linux-gnu; mkdir -p $L $L3/dri; : > $L/libvulkan_nouveau.so; : > $L3/libvulkan_nouveau.so
card 0 nouveau 0x2216; ok "1. an RTX 3080 on the open driver: the newer one" "$($T/h)" 1
ok "2. ...for Debian's root's programs too" "$($T/h root)" 1
none; card 0 nouveau 0x1e04; ok "3. an RTX 2080 Ti (the first of them)" "$($T/h)" 1
none; card 0 nouveau 0x1b80; ok "4. a GTX 1080: as before" "$($T/h)" ""
none; card 0 nvidia 0x2216; ok "5. NVIDIA's own driver: as before" "$($T/h)" ""
none; card 0 i915 0x9a49; ok "6. Intel: as before" "$($T/h)" ""
none; card 0 amdgpu 0x73df; ok "7. AMD: as before" "$($T/h)" ""
none; card 0 i915 0x9a49; card 1 nouveau 0x2520; ok "8. a laptop's second card, an RTX 3060: the newer one (Intel's programs do not read it)" "$($T/h)" 1
none; card 0 nouveau 0x2216; card 1 nouveau 0x1b80; ok "9. an older one beside it: as before" "$($T/h)" ""
none; card 0 nouveau 0x2216; rm $L3/libvulkan_nouveau.so; ok "10. Debian's 32-bit half without it: as before" "$($T/h)" ""
rm -r $L3; ok "11. no 32-bit half at all: the newer one" "$($T/h)" 1
rm $L/libvulkan_nouveau.so; ok "12. Debian without it: as before" "$($T/h)" ""
none; ok "13. no card (a virtual machine): as before" "$($T/h)" ""
echo "$((N-F))/$N passed"; [ $F = 0 ]
