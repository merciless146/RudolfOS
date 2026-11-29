#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 11, its last piece): Native's and Lite's WebKit decode video on the graphics card through
# GStreamer's "va" plug-in, which systools/addwebkit.sh puts in a folder of its own (usr/lib/MA/gstreamer-1.0-va), so it is
# found only when the session adds that folder (GST_PLUGIN_PATH, Settings' "full": gpudec163_t.sh checks that rule). Asked of
# a tree addwebkit.sh has filled, from inside it (a chroot: nothing from this machine but the gst-inspect-1.0 brought in for
# the test, and taken out again): the plug-in is not in GStreamer's own folder; GStreamer does not see it without the
# folder and loads it with it; every library it needs is in the tree. A runner has no graphics card, so the plug-in loads
# with no decoders (it registers them per VA-API device it can open): real decoding is the owner's check on the Vivobook.
#   sudo sh vagst163_t.sh ROOT       (root: for chroot; needs gst-inspect-1.0 here, apt-get install gstreamer1.0-tools)
R=$1; [ -d "$R/usr/lib" ] || { echo "usage: vagst163_t.sh ROOT"; exit 2; }
command -v gst-inspect-1.0 >/dev/null || { echo "vagst163_t: no gst-inspect-1.0 here (apt-get install gstreamer1.0-tools)"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
CH=$(command -v chroot); ML=/usr/lib/$MA; VA=$ML/gstreamer-1.0-va; GS=$ML/gstreamer-1.0
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
ok "1. the va plug-in is in its own folder (${VA#/usr/lib/})" "$([ -f "$R$VA/libgstva.so" ] && echo 1)"
ok "2. ...and not in GStreamer's own plug-in folder, where every WebKit would load it" "$([ ! -e "$R$GS/libgstva.so" ] && echo 1)"
# the tool, its loader (a tree made from nothing has none) and a registry of the test's own, inside the tree
T=/tmp/vagst-test.$$; $([ -w "$R" ] || echo sudo) mkdir -p "$R$T"; trap 'rm -rf "$R$T"' EXIT
LD=$(ldd "$(command -v gst-inspect-1.0)" | awk '/ld-linux/{print $1}' | head -1)
cp -L "$(command -v gst-inspect-1.0)" "$R$T/"; cp -L "$LD" "$R$T/ld.so"
for l in $(ldd "$(command -v gst-inspect-1.0)" | awk '/=>/{print $3}'); do [ -e "$R$ML/${l##*/}" ] || [ -e "$R$l" ] || cp -L "$l" "$R$T/"; done
gi() {   # gst-inspect-1.0 run inside the tree, GStreamer's plug-ins only the tree's own; $1: GST_PLUGIN_PATH (or "")
	# (the variables pass through chroot, which is this machine's: LD_LIBRARY_PATH names folders inside the tree only)
	env -i HOME=$T GST_REGISTRY=$T/registry.bin GST_REGISTRY_FORK=no GST_PLUGIN_SYSTEM_PATH=$GS ${1:+GST_PLUGIN_PATH=$1} \
		LD_LIBRARY_PATH=$ML:$T $CH "$R" $T/ld.so $T/gst-inspect-1.0 "$2" 2>&1
}
O=$(gi "" va); ok "3. without the folder (every setting but \"full\"): GStreamer has no va plug-in" "$(echo "$O" | grep -q "No such element or plugin 'va'" && echo 1)" "$(echo "$O" | head -3 | tr '\n' ' ')"
O=$(gi "$VA" va); ok "4. with it (the session's GST_PLUGIN_PATH on \"full\"): the plug-in loads, from that folder" "$(echo "$O" | grep -qE "Filename +$VA/libgstva.so" && echo 1)" "$(echo "$O" | head -3 | tr '\n' ' ')"
echo "$O" | grep -E "Version|features" | sed 's/^ */     /'
O=$(gi "" playback); ok "5. ...and taking the folder away again leaves the registry without it, the rest as it was (decodebin3 there)" "$(gi "" va | grep -q "No such element" && echo "$O" | grep -q decodebin3 && echo 1)"
O=$(env -i LD_LIBRARY_PATH=$ML $CH "$R" $T/ld.so --list $VA/libgstva.so 2>&1)
ok "6. every library the plug-in needs is in the tree (libva, libva-drm, libgstva-1.0, libgstcodecs, libgudev)" "$(echo "$O" | grep -q 'not found' || { echo "$O" | grep -q 'libva-drm.so.2 =>' && echo "$O" | grep -q 'libgstva-1.0.so.0 =>' && echo 1; })" "$(echo "$O" | grep 'not found' | tr '\n' ' ')"
ok "7. the VA-API drivers' folder the plug-in's libva looks in is the one addgpu.sh fills (${ML#/usr/lib/}/dri)" "$(strings "$R$ML/libva.so.2" 2>/dev/null | grep -qx "$ML/dri" && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
