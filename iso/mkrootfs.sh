#!/bin/bash
# Assemble the Rudolf OS root file system (later compressed to root.sfs).
# Usage: mkrootfs.sh OUTDIR WWWDIR
# GPL-2.0-or-later.
set -e
OUT=$(realpath -m "$1"); WWW=$(realpath "$2")
HERE=$(cd "$(dirname "$0")" && pwd)
SRC=$HERE/src
SYS=$HERE/sys
. "$HERE/systools/hardflags.sh"   # 1.5.9 (plan 15.5): the programs built hardened, as ci_release.sh builds them
CHROME=${CHROME_DIR:-/opt/pw-browsers/chromium-1194/chrome-linux}
# 1.5.9 (plan Part 3): the build machine's library folder (x86_64-linux-gnu, aarch64-linux-gnu), so the same script
# makes the ARM64 root file system on an ARM64 machine; its program loader (/lib64/ld-linux-x86-64.so.2,
# /lib/ld-linux-aarch64.so.1)
MA=${MA:-$(gcc -print-multiarch)}; [ -n "$MA" ] || MA=x86_64-linux-gnu
LDSO=$(ldd /bin/ls | awk '/ld-linux/ {print $1}' | head -1)
rm -rf "$OUT"; mkdir -p "$OUT"
cd "$OUT"
mkdir -p bin sbin usr/bin usr/sbin usr/lib usr/share etc dev proc sys run tmp root home/rudolf media mnt live persist opt var/lib/xkb var/log lib64
ln -s usr/lib lib
chmod 1777 tmp

# ---------- copy an ELF file and every library it needs
declare -A DONE
copy_deps() {
	local f
	for f in "$@"; do
		[ -e "$f" ] || continue
		ldd "$f" 2>/dev/null | awk '/=>/ {print $3} /^\t\/lib(64)?\// {print $1}' | while read -r l; do
			[ -n "$l" ] && [ -e "$l" ] || continue
			d="$OUT/usr/lib/$MA/${l##*/}"
			case "$l" in /lib64/*) d="$OUT/lib64/${l##*/}";; /lib/ld-*|/usr/lib/ld-*) d="$OUT/usr/lib/${l##*/}";; esac
			[ -e "$d" ] || cp -L "$l" "$d"
		done
	done
}
mkdir -p usr/lib/$MA
copy_deps /bin/ls   # glibc + loader first
case "$LDSO" in /lib64/*) cp -L "$LDSO" lib64/;; *) cp -L "$LDSO" usr/lib/;; esac
echo /usr/lib/$MA > etc/ld.so.conf

# ---------- BusyBox (static) provides the base tools
cp "$SRC/busybox/busybox" bin/busybox
for a in $("$SRC/busybox/busybox" --list-full); do
	[ -e "${a#/}" ] || ln -s /bin/busybox "${a#/}"
done

# ---------- X server, keyboard maps, fonts
for b in /usr/bin/Xvfb /usr/bin/xkbcomp /usr/bin/setxkbmap; do cp -L $b usr/bin/; done
copy_deps /usr/bin/Xvfb /usr/bin/xkbcomp /usr/bin/setxkbmap
mkdir -p usr/share/X11
cp -a /usr/share/X11/xkb usr/share/X11/
cp -a /usr/share/X11/locale usr/share/X11/ 2>/dev/null || true
cp -a /usr/share/X11/XErrorDB usr/share/X11/ 2>/dev/null || true
mkdir -p usr/share/fonts/truetype usr/share/fonts/opentype/noto
cp -a /usr/share/fonts/truetype/dejavu /usr/share/fonts/truetype/liberation usr/share/fonts/truetype/
cp -a /usr/share/fonts/truetype/noto usr/share/fonts/truetype/ 2>/dev/null || true
mkdir -p usr/share/fonts/truetype/freefont && cp /usr/share/fonts/truetype/freefont/FreeSans.ttf /usr/share/fonts/truetype/freefont/FreeSerif.ttf usr/share/fonts/truetype/freefont/   # symbols such as the power sign
cp /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc /usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc usr/share/fonts/opentype/noto/
# (1.6.2, item 3) the emoji font, so Chromium and Native draw the same pictures: Twemoji Mozilla's COLR outlines
# (Apache-2.0 font build, CC-BY-4.0 art; see libs/twemoji and LICENSES/TWEMOJI.TXT). It comes from the repo: Debian
# has no package for it, and without it the desktop shows boxes, or two different scalings of Noto's bitmap.
mkdir -p usr/share/fonts/truetype/twemoji && cp "$HERE/../libs/twemoji/TwemojiMozilla.ttf" usr/share/fonts/truetype/twemoji/
# (1.6.5) Runik, Rudolf OS's own typeface (libs/runik), for the native desktop and every program; ci_release.sh puts it into the base layer too
mkdir -p usr/share/fonts/truetype/runik && cp "$HERE/../libs/runik/"Runik-*.ttf usr/share/fonts/truetype/runik/
cp -a /etc/fonts etc/
mkdir -p usr/share/fontconfig && cp -a /usr/share/fontconfig/conf.avail usr/share/fontconfig/
cp -a /usr/share/alsa usr/share/
mkdir -p usr/share/glib-2.0/schemas
cp /usr/share/glib-2.0/schemas/gschemas.compiled usr/share/glib-2.0/schemas/ 2>/dev/null || true

# ---------- Chromium (locales trimmed to the Rudolf OS languages)
# (1.5.9: CHROME_DIR=none builds without it: the first ARM64 base layer, whose desktop engine is WebKitGTK; the
# Chromium layer comes on its own)
if [ "$CHROME" != none ]; then
	mkdir -p opt/chromium
	cp -a "$CHROME"/. opt/chromium/
	cd opt/chromium/locales
	for f in *.pak; do case $f in en-US.pak|de.pak|es.pak|fr.pak|pt-BR.pak|ru.pak|zh-CN.pak|ja.pak|ko.pak|ar.pak|he.pak) ;; *) rm -f "$f";; esac; done
	cd "$OUT"
	rm -f opt/chromium/chrome-wrapper opt/chromium/xdg-mime opt/chromium/xdg-settings opt/chromium/locales/*.info
	[ -d opt/chromium/glibc ] || strip opt/chromium/chrome opt/chromium/chrome_crashpad_handler 2>/dev/null || true   # (not after patchelf)
	[ -e opt/chromium/chrome_sandbox ] && chmod 4755 opt/chromium/chrome_sandbox
	if [ -d opt/chromium/glibc ]; then
		# 1.5.9: Chromium with its own C library (chromium_fetch.sh): its libraries listed by its own program loader,
		# and its C library left where it is (never copied over the system's)
		GL=$(ls opt/chromium/glibc/ld-linux*.so.* | head -1)
		for f in opt/chromium/chrome opt/chromium/chrome_crashpad_handler opt/chromium/libEGL.so opt/chromium/libGLESv2.so opt/chromium/libvk_swiftshader.so opt/chromium/libva.so.2 opt/chromium/libva-drm.so.2; do   # (1.6.4: the snap's libva, when chromium_fetch.sh kept it)
			[ -e "$f" ] || continue
			"$GL" --library-path "$PWD/opt/chromium/glibc:$PWD/opt/chromium" --list "$f" 2>/dev/null | awk '/=>/ {print $3}' | grep -v '/opt/chromium/' | while read -r l; do
				[ -n "$l" ] && [ -e "$l" ] || continue; d="$OUT/usr/lib/$MA/${l##*/}"; [ -e "$d" ] || cp -L "$l" "$d"; done
		done
	else copy_deps opt/chromium/chrome opt/chromium/chrome_crashpad_handler opt/chromium/libEGL.so opt/chromium/libGLESv2.so opt/chromium/libvk_swiftshader.so; fi
else echo "mkrootfs: CHROME_DIR=none: no Chromium in this root file system"; fi
find usr/lib/$MA -name "*.so*" -type f -exec strip --strip-unneeded {} + 2>/dev/null || true
# libraries Chromium opens at run time (file dialogs, NSS)
G=$(ls /usr/lib/$MA/libgtk-3.so.0 2>/dev/null || true)
if [ -n "$G" ]; then cp -L "$G" usr/lib/$MA/; copy_deps "$G"; fi
cp -a /usr/lib/$MA/nss usr/lib/$MA/ 2>/dev/null || true
for l in /usr/lib/$MA/libsoftokn3.so /usr/lib/$MA/libfreeblpriv3.so /usr/lib/$MA/libnssckbi.so; do [ -e "$l" ] && cp -L "$l" usr/lib/$MA/; done
mkdir -p usr/lib/$MA/gdk-pixbuf-2.0
cp -a /usr/lib/$MA/gdk-pixbuf-2.0/2.10.0 usr/lib/$MA/gdk-pixbuf-2.0/ 2>/dev/null || true
for l in usr/lib/$MA/gdk-pixbuf-2.0/2.10.0/loaders/*.so; do [ -e "$l" ] && copy_deps "$l"; done
# libraries Chromium dlopens for X11 (missing them makes the browser abort at start-up)
# 1.6.4 (docs/plan-1.6.4.md Part 21, item 12; the owner's ThinkPad, 2026-12-20: VA-API "failed to find a suitable render
# node", every video decoded by the processor): and libpci.so.3 (libpci3, pciutils' library: GPL-2.0-or-later, 80 KB),
# which ANGLE opens to learn the graphics card's PCI vendor and device (gpu_info_util/SystemInfo_libpci.cpp). Without it
# Chromium's GPU process knows the card as 0000:0000, and VA-API's pre-sandbox step, which opens only the render node of
# the card that matches it (media/gpu/vaapi/vaapi_wrapper.cc, VADisplayStateSingleton::PreSandboxInitialization), opens
# none: no hardware decoding on any computer. Ubuntu's own Chromium snap carries libpci3 for the same reason; the snap's
# usr/lib is not taken (chromium_fetch.sh), so it comes from the build machine like the rest of this list.
[ -e /usr/lib/$MA/libpci.so.3 ] || { apt-get install -y -qq libpci3 >/dev/null 2>&1 || true; }
[ -e /usr/lib/$MA/libpci.so.3 ] || echo "mkrootfs: libpci.so.3 is missing (apt-get install libpci3): Chromium will not decode video on the graphics card"
for l in libX11-xcb.so.1 libxcb-randr.so.0 libxcb-xfixes.so.0 libxcb-present.so.0 libxcb-sync.so.1 libxcb-dri3.so.0 libxshmfence.so.1 libXxf86vm.so.1 libva.so.2 libva-drm.so.2 libpci.so.3 libxcb-shm.so.0 libxcb-render.so.0 libxcb-xkb.so.1 libxkbcommon-x11.so.0 libXss.so.1 libXinerama.so.1 libXcursor.so.1 libXrender.so.1; do
	f=/usr/lib/$MA/$l; [ -e "$f" ] || continue
	[ -e "usr/lib/$MA/$l" ] || cp -L "$f" usr/lib/$MA/; copy_deps "$f"
done
mkdir -p usr/share/icons/Adwaita usr/share/icons/default
cp -a /usr/share/icons/Adwaita/cursors usr/share/icons/Adwaita/ 2>/dev/null || true
printf '[Icon Theme]\nName=Adwaita\n' > usr/share/icons/Adwaita/index.theme
printf '[Icon Theme]\nInherits=Adwaita\n' > usr/share/icons/default/index.theme
cp -a /usr/share/zoneinfo usr/share/ 2>/dev/null || true
mkdir -p usr/share/locale && cp /usr/share/locale/locale.alias usr/share/locale/ 2>/dev/null || true
mkdir -p etc/gtk-3.0 && printf '[Settings]\ngtk-cursor-theme-name=Adwaita\ngtk-font-name=DejaVu Sans 10\n' > etc/gtk-3.0/settings.ini
mkdir -p etc/ssl/certs && cp -L /etc/ssl/certs/ca-certificates.crt etc/ssl/certs/ 2>/dev/null || true

# ---------- disk tools for the installer
cp -L /usr/sbin/mke2fs usr/sbin/ && copy_deps /usr/sbin/mke2fs
# 1.5.0: the firewall (nft) and file encryption on RUDOLFDATA (tune2fs -O encrypt)
for b in /usr/sbin/nft /usr/sbin/tune2fs /usr/sbin/resize2fs /usr/sbin/e2fsck /usr/sbin/iw /usr/sbin/cryptsetup /usr/sbin/openvpn; do cp -L $b usr/sbin/ && copy_deps $b; done   # (1.5.9: iw, the Wi-Fi chip's bands; 1.6.2: cryptsetup, BitLocker read-only; openvpn, Part 33 step 3; 1.6.4 Part 5 item 2: e2fsck, shrink.sh)
# 1.5.1: Bluetooth: BlueZ and bluez-alsa (headphones), as the release build does (systools/ci_release.sh)
for x in $(for p in bluez bluez-alsa-utils libasound2-plugin-bluez; do dpkg -L $p; done 2>/dev/null | grep -E '/(bluetoothd|bluetoothctl|bluealsa|bluealsad|bluealsa-aplay)$|alsa-lib/libasound_module_(pcm|ctl)_bluealsa\.so$|alsa/alsa\.conf\.d/[^/]*bluealsa[^/]*\.conf$'); do
	[ -f "$x" ] || continue; mkdir -p ".$(dirname "$x")"; cp -L "$x" ".$x"; case "$x" in *.conf) ;; *) copy_deps "$x";; esac; done
mkdir -p usr/lib/rudolf && gcc -O2 $HARD_CC -fPIC -shared -Wl,-z,relro,-z,now -Wl,--strip-all -o usr/lib/rudolf/btctl-keep.so "$SYS/btctl-keep.c" || exit 1   # (1.6.4: bluetoothctl's way out)
cp -a /etc/mke2fs.conf etc/ 2>/dev/null || true
# 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick; format.sh): sfdisk, wipefs, partx, mkfs.fat, mkfs.exfat, mkntfs (as
# systools/ci_release.sh adds them; apt-get install fdisk dosfstools exfatprogs ntfs-3g on the build machine)
# (a tool missing is said and left out, never the end of the build: this script runs with set -e)
for b in sfdisk wipefs partx mkfs.fat mkfs.exfat mkntfs; do
	x=$(command -v $b 2>/dev/null || true); [ -n "$x" ] || { [ -x /usr/sbin/$b ] && x=/usr/sbin/$b; } || true
	if [ -n "$x" ]; then cp -L "$x" usr/sbin/; copy_deps "$x"; else echo "mkrootfs: $b is missing: Format a USB stick will lack it"; fi
done

# ---------- Rudolf OS system programs and scripts
gcc -O2 $HARD -o usr/bin/rudolf-display "$SYS/rudolf-display.c" -lX11 /usr/lib/$MA/libXtst.so.6 /usr/lib/$MA/libXfixes.so.3 /usr/lib/$MA/libXrandr.so.2 -lm
gcc -O2 $HARD -o usr/bin/rudolf-launch "$SYS/rudolf-launch.c"
# 1.6.4 (docs/plan-1.6.4.md Part 24): the account's cursor theme, drawn from the page's shapes (cairo, as Settings draws them)
python3 "$HERE/systools/mkcursor.py" --check "$SYS/cursor24.h" || exit 1
gcc -O2 $HARD -o usr/bin/rudolf-cursor "$SYS/rudolf-cursor.c" $(pkg-config --cflags --libs cairo) -lm || exit 1
gcc -O2 $HARD -o usr/bin/rudolf-memguard "$SYS/rudolf-memguard.c"
gcc -O2 $HARD -o usr/bin/rudolf-remote "$SYS/rudolf-remote.c" -lssl -lcrypto -lX11 -lXext /usr/lib/$MA/libXtst.so.6 -lz   # 1.5.0: remote access
gcc -O2 $HARD -o usr/bin/rudolfd "$SYS/rudolfd.c" -Wl,-Bstatic -lz -Wl,-Bdynamic
# 1.6.1 (docs/plan-1.6.1.md Part 11): rudolf-rootd and the root helpers it runs for rudolfd (root's only: 0700)
gcc -O2 $HARD -o usr/bin/rudolf-rootd "$SYS/rudolf-rootd.c"
# 1.6.4 (docs/plan-1.6.4.md Part 11, item 5): rudolf-launchd, which rudolf-rootd starts before rudolfd: the accounts' programs
# started outside rudolfd's filters (root's only: 0700; mklayers.sh makes the layer with -all-root)
mkdir -p usr/lib/rudolf && gcc -O2 $HARD -o usr/lib/rudolf/rudolf-launchd "$SYS/rudolf-launchd.c" && chmod 700 usr/lib/rudolf/rudolf-launchd
mkdir -p usr/lib/rudolf/root && chmod 755 usr/lib/rudolf/root
for h in drives updates accounts power network devices procs logs screen sound vpn; do gcc -O2 $HARD -o usr/lib/rudolf/root/$h "$SYS/rudolf-$h.c" -Wl,-Bstatic -lz -Wl,-Bdynamic && chmod 700 usr/lib/rudolf/root/$h; done   # (root's: mklayers.sh makes the layer with -all-root; zlib for the ones built from rudolfd.c)
# (1.6.1 drives part 2: the accounts' folders and sessions, rudolfd's own functions run by the drives helper only)
gcc -O2 $HARD -o usr/lib/rudolf/root/drives-home "$SYS/rudolf-drives-home.c" -Wl,-Bstatic -lz -Wl,-Bdynamic && chmod 700 usr/lib/rudolf/root/drives-home
# 1.6.4 (docs/plan-1.6.4.md Part 4, item 5): the TPM's side of the PIN for an encrypted RUDOLFDATA (rudolf-unlock, the start-up's
# own program, as the encryption helper's disktpm: tpm-seal, tpm-status, test-pin), run by drives-home only
gcc -O2 $HARD -o usr/lib/rudolf/root/disktpm "$SYS/rudolf-unlock.c" -lpthread && chmod 700 usr/lib/rudolf/root/disktpm
# 1.6.3 (docs/plan-1.6.3.md Part 2): fingerprint readers: libfprint and its list of readers it does not support
# (systools/mkfprint.sh), and the fprint helper built against it
sh "$HERE/systools/mkfprint.sh" "$OUT" >/dev/null   # (libfprint-2-dev installed on the build machine when missing)
gcc -O2 $HARD -o usr/lib/rudolf/root/fprint "$SYS/rudolf-fprint.c" $(pkg-config --cflags --libs libfprint-2) && chmod 700 usr/lib/rudolf/root/fprint
copy_deps usr/lib/rudolf/root/fprint
# 1.6.3 (docs/plan-1.6.3.md Part 32): the firmware list's helper, read-only (fwupdtool's get-devices and get-updates)
gcc -O2 $HARD -o usr/lib/rudolf/root/fwupd "$SYS/rudolf-fwupd.c" && chmod 700 usr/lib/rudolf/root/fwupd
# 1.6.4 (docs/plan-1.6.4.md Part 23): sharing a folder with other computers: the share server's helper, and Samba's smbd,
# pdbedit and smbstatus with their libraries (systools/mksamba.sh)
gcc -O2 $HARD -o usr/lib/rudolf/root/smb "$SYS/rudolf-smb.c" && chmod 700 usr/lib/rudolf/root/smb
# (and the finder the helper starts beside smbd as the share user: multicast DNS and WS-Discovery while sharing)
gcc -O2 $HARD -o usr/lib/rudolf/rudolf-smbad "$SYS/rudolf-smbad.c" && chmod 755 usr/lib/rudolf/rudolf-smbad
SMV=$(sh "$HERE/systools/mksamba.sh" "$OUT" 2>&1) && echo "samba: $SMV" || echo "mkrootfs: no share server ($SMV; apt-get install samba)"
gcc -O2 $HARD -o usr/bin/rpk "$SYS/rpk.c" -lcrypto
gcc -O2 $HARD -o usr/bin/rudolf-update "$SYS/rudolf-update.c" -lcrypto -ldl
gcc -O2 $HARD -o usr/bin/rudolf-print "$SYS/rudolf-print.c" -ldl
# 1.6.2 (docs/plan-1.6.2.md Part 35): network shares, the network's side (run by rudolfd as nobody)
gcc -O2 $HARD -o usr/bin/rudolf-shares "$SYS/rudolf-shares.c" -lcrypto
# 1.6.2 (docs/plan-1.6.2.md Part 30): the LAN game relay for two-player Library games (started by rudolfd as the account's user)
gcc -O2 $HARD -o usr/bin/rudolf-duel "$SYS/rudolf-duel.c"
# 1.6.2 (docs/plan-1.6.2.md Part 34): scanning: rudolf-scan, libsane (opened with dlopen) and sane-airscan (eSCL, WSD)
gcc -O2 $HARD -o usr/bin/rudolf-scan "$SYS/rudolf-scan.c" -ldl -lm -Wl,-Bstatic -lz -Wl,-Bdynamic
sh "$HERE/systools/mkscan.sh" "$OUT" || echo "mkrootfs: no scanning (apt-get install libsane1 sane-airscan)"
# 1.6.1 (docs/plan-1.6.1.md Part 9): the print queue, for the desktop and the Linux apps (CUPS's clients)
gcc -O2 $HARD -o usr/bin/rudolf-printq "$SYS/rudolf-printq.c" -Wl,-Bstatic -lz -Wl,-Bdynamic
gcc -O2 $HARD -o usr/bin/rudolf-devlink "$SYS/rudolf-devlink.c" -lcrypto -ldl
gcc -O2 $HARD -o usr/bin/rudolf-apps "$SYS/rudolf-apps.c" -lz
gcc -O2 $HARD -o usr/bin/rudolf-debian "$SYS/rudolf-debian.c" -lcrypto -ldl
gcc -O2 $HARD -o usr/bin/rudolf-fscheck "$SYS/rudolf-fscheck.c"
gcc -O2 $HARD -o usr/bin/rudolf-gpt "$SYS/rudolf-gpt.c"   # 1.6.3 Part 12, item 3: what is on a drive, read only
gcc -O2 $HARD -o usr/lib/rudolf/sbguard "$SYS/rudolf-sbguard.c" -lcrypto   # 1.6.4 Part 13, item 3: would a revocation stop the start?
gcc -O2 $HARD -o usr/bin/rudolf-gptadd "$SYS/rudolf-gptadd.c"   # 1.6.3 Part 12, item 3: the install-beside table writer (root only)
gcc -O2 $HARD -o usr/bin/rudolf-ai "$SYS/rudolf-ai.c" -lcrypto -ldl
# 1.6.0: what Blitzen looks up before it answers (the source, the logs, the activity kept, the web: plan Part 18)
gcc -O2 $HARD -o usr/bin/rudolf-know "$SYS/rudolf-know.c" -lcrypto -ldl -lm
# 1.6.0: GitHub for Blitzen as a developer's agent, and the devlink command (plan Part 19)
gcc -O2 $HARD -o usr/bin/rudolf-dev "$SYS/rudolf-dev.c" -lcrypto -ldl; ln -sf rudolf-dev usr/bin/devlink
# Blitzen's model engine (systools/mkllama.sh: llama.cpp's llama-server, static); the model is downloaded later
mkdir -p usr/lib/rudolf; [ -x "$SRC/llama-build/bin/llama-server" ] && cp "$SRC/llama-build/bin/llama-server" usr/lib/rudolf/
gcc -O2 $HARD -o usr/bin/rudolf-portal "$SYS/rudolf-portal.c" $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto
# 1.6.1 (docs/plan-1.6.1.md Part 20): the website data's key in the TPM, and Chromium's key store
gcc -O2 $HARD -o usr/bin/rudolf-webkey "$SYS/rudolf-webkey.c" $(pkg-config --cflags --libs gio-2.0) -lcrypto -ldl
# 1.6.0: xdg-open, xdg-email and the browser commands for Debian's programs (rudolf-debian binds it there; static)
gcc -O2 $HARD_STATIC -o usr/lib/rudolf/rudolf-open "$SYS/rudolf-open.c"
# 1.6.5 (plan-1.6.5 Part 10, item 1): packages' services inside Debian, and its systemctl (rudolf-debian binds it there; static)
gcc -O2 $HARD_STATIC -o usr/lib/rudolf/rudolf-svc "$SYS/rudolf-svc.c"
# speech: eSpeak NG 1.52.0 (built from src/espeak-ng, see BUILD.TXT) with the nine desktop languages only
ES=$SRC/espeak-ng/inst/usr
if [ -x $ES/bin/espeak-ng ]; then
	cp $ES/bin/espeak-ng usr/bin/; D=$ES/share/espeak-ng-data; mkdir -p usr/share/espeak-ng-data
	cp -a $D/phontab $D/phonindex $D/phondata $D/intonations $D/lang $D/voices usr/share/espeak-ng-data/
	for l in en es pt fr de ru cmn ja ko; do cp $D/${l}_dict usr/share/espeak-ng-data/; done
fi
# where this build looks for system updates (set UPDATE_URL when building releases)
mkdir -p etc/rudolf; printf "%s\n" "${UPDATE_URL:-}" > etc/rudolf/update-url
# 1.6.0 (plan Part 19): where this build comes from (sys/origin.h; GITHUB_REPOSITORY in a fork's workflow)
sh "$HERE/systools/origin.sh" > etc/rudolf/origin
gcc -O2 $HARD_STATIC -o usr/bin/cdp-eval "$SYS/cdp-eval.c"
cp -L /usr/lib/$MA/libXtst.so.6 usr/lib/$MA/
copy_deps usr/bin/rudolf-display usr/bin/rudolf-remote usr/bin/rudolfd usr/bin/rpk usr/bin/rudolf-update usr/bin/rudolf-apps usr/bin/rudolf-portal usr/bin/rudolf-webkey usr/bin/rudolf-debian usr/bin/rudolf-ai
cp -a "$SYS/root/." .
# 1.5.7 (plan Part 4): the Lite desktop engine (WebKitGTK), when this machine has it (the release workflow always does)
if pkg-config --exists webkit2gtk-4.1 gtk+-3.0 2>/dev/null; then
	# (1.5.9, plan Part 12: and rudolf-native, the native desktop engine's prototype)
	gcc -O2 $HARD -Wno-deprecated-declarations -o /tmp/rudolf-webkit.$$ "$SYS/rudolf-webkit.c" $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) &&
	gcc -O2 $HARD -Wno-deprecated-declarations -o /tmp/rudolf-native.$$ "$SYS/rudolf-native.c" $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm &&
	{ "$HERE/systools/addwebkit.sh" "$OUT" /tmp/rudolf-webkit.$$ /tmp/rudolf-native.$$ || exit 1; }; rm -f /tmp/rudolf-webkit.$$ /tmp/rudolf-native.$$
	# (1.6.2, docs/plan-1.6.2.md Part 39: the native apps, with librudolf-ui: GTK 3, which WebKitGTK brought)
	for a in "$SYS"/apps/*.c; do n=$(basename "$a" .c); case "$n" in *_*) continue;; esac; sh "$SYS/ui/build.sh" /tmp/rui.$$ usr/bin/rudolf-$n $n $HARD || exit 1; done; rm -rf /tmp/rui.$$
else echo "mkrootfs: no WebKitGTK here (libwebkit2gtk-4.1-dev): this build has no Lite desktop engine"; fi
mkdir -p usr/share/rudolf
cp -a "$WWW" usr/share/rudolf/www
[ -f "$HERE/VERSION" ] && cp "$HERE/VERSION" usr/share/rudolf/VERSION
date -u +%F > usr/share/rudolf/released   # 1.4.4: the clock floor (clockfloor)
sh "$HERE/systools/baseabi.sh" . > usr/share/rudolf/base-abi   # 1.6.0 (plan Part 13): for signed system extensions

# ---------- kernel modules (Wi-Fi and other optional drivers)
if [ -d "$HERE/modules/lib/modules" ]; then cp -a "$HERE/modules/lib/modules" usr/lib/; fi
KV=$(ls usr/lib/modules 2>/dev/null | head -1); [ -n "$KV" ] && chroot "$OUT" /bin/busybox depmod "$KV" || true
if [ -d "$HERE/firmware" ]; then mkdir -p usr/lib/firmware && cp -a "$HERE/firmware/." usr/lib/firmware/; fi
# Wi-Fi: wpa_supplicant + wpa_cli (wifibuild.sh), the firmware the Wi-Fi modules ask for, and the signed
# wireless regulatory database (which channels and power each country allows)
if [ -x "$SRC/wifi/wpa_supplicant" ]; then cp "$SRC/wifi/wpa_supplicant" "$SRC/wifi/wpa_cli" usr/sbin/; copy_deps usr/sbin/wpa_supplicant; fi
if [ -d "$SRC/linux-firmware" ] && [ -d "$HERE/modules" ]; then python3 "$HERE/systools/wififw.py" "$HERE/modules" "$SRC/linux-firmware" usr/lib/firmware >/dev/null; fi
if [ -f "$SRC/wireless-regdb/regulatory.db.p7s" ]; then mkdir -p usr/lib/firmware usr/share/doc/rudolf/wireless-regdb; cp "$SRC/wireless-regdb/regulatory.db" "$SRC/wireless-regdb/regulatory.db.p7s" usr/lib/firmware/; cp "$SRC/wireless-regdb/LICENSE" usr/share/doc/rudolf/wireless-regdb/ 2>/dev/null || true; fi

# ---------- graphics firmware for the GPU drivers (Intel, AMD, NVIDIA open driver)
FW=$SRC/linux-firmware
if [ -d "$FW" ]; then
	mkdir -p usr/lib/firmware usr/share/doc/rudolf/firmware
	for d in i915 xe amdgpu radeon nvidia; do [ -d "$FW/$d" ] && cp -a "$FW/$d" usr/lib/firmware/; done
	cp "$FW"/WHENCE "$FW"/LICENSE* "$FW"/LICENCE* usr/share/doc/rudolf/firmware/ 2>/dev/null || true
fi

# ---------- native Linux apps: Flatpak 1.18 + OSTree + bubblewrap (built by build_iso.sh), D-Bus, GnuPG
FPS=$SRC/fp/stage
if [ -x "$FPS/usr/bin/flatpak" ]; then
	cp -a "$FPS/usr/bin/flatpak" "$FPS/usr/bin/bwrap" usr/bin/
	mkdir -p usr/libexec usr/share/dbus-1 etc/profile.d etc/flatpak/remotes.d var/lib/flatpak
	cp -a "$FPS/usr/libexec/." usr/libexec/
	cp -a "$FPS/usr/lib/$MA/"libflatpak.so* "$FPS/usr/lib/$MA/"libostree-1.so* usr/lib/$MA/
	cp -a "$FPS/usr/share/flatpak" usr/share/
	cp -a "$FPS/usr/share/dbus-1/." usr/share/dbus-1/
	cp -a "$FPS/etc/profile.d/." etc/profile.d/ 2>/dev/null || true
	copy_deps usr/bin/flatpak usr/bin/bwrap usr/libexec/flatpak-* usr/libexec/revokefs-fuse \
		usr/lib/$MA/libflatpak.so.0 usr/lib/$MA/libostree-1.so.1
fi
for b in dbus-daemon dbus-uuidgen gpg gpgv gpgconf gpg-agent fusermount3; do
	[ -x /usr/bin/$b ] && cp -L /usr/bin/$b usr/bin/ && copy_deps usr/bin/$b
done
mkdir -p usr/share/dbus-1 var/lib/dbus
cp /usr/share/dbus-1/session.conf /usr/share/dbus-1/system.conf usr/share/dbus-1/ 2>/dev/null || true
# GLib looks for these schemas/modules only optionally; the shared-mime database helps app icons
[ -d /usr/share/mime ] && [ ! -d usr/share/mime ] && cp -a /usr/share/mime usr/share/ || true

# ---------- Xorg on the graphics card (built by xbuild.sh) + Mesa for glamor and DRI3 apps
XS=$SRC/xorg/stage
if [ -x "$XS/usr/bin/Xorg" ]; then
	cp -a "$XS/usr/bin/Xorg" usr/bin/
	mkdir -p usr/lib/xorg var/lib/xkb
	cp -a "$XS/usr/lib/xorg/modules" usr/lib/xorg/
	cp -a "$XS/usr/lib/$MA/"libxcvt.so* usr/lib/$MA/
	# Mesa 25 (all GPU drivers are in libgallium; dri/*.so and gbm/dri_gbm.so are small loaders)
	ML=/usr/lib/$MA
	mkdir -p usr/lib/$MA/dri usr/lib/$MA/gbm usr/share/glvnd/egl_vendor.d usr/share/drirc.d
	cp -a $ML/dri/. usr/lib/$MA/dri/
	cp -a $ML/gbm/dri_gbm.so usr/lib/$MA/gbm/
	cp -L $ML/libEGL.so.1 $ML/libEGL_mesa.so.0 $ML/libGLdispatch.so.0 $ML/libGL.so.1 $ML/libGLX.so.0 $ML/libgbm.so.1 $ML/libepoxy.so.0 usr/lib/$MA/
	for l in $ML/libgallium-*.so; do cp -L "$l" usr/lib/$MA/; done
	cp /usr/share/glvnd/egl_vendor.d/50_mesa.json usr/share/glvnd/egl_vendor.d/
	cp -a /usr/share/drirc.d/. usr/share/drirc.d/ 2>/dev/null || true
	copy_deps usr/bin/Xorg usr/lib/xorg/modules/*.so usr/lib/xorg/modules/drivers/*.so usr/lib/$MA/libgallium-*.so \
		usr/lib/$MA/dri/libdril_dri.so usr/lib/$MA/gbm/dri_gbm.so usr/lib/$MA/libEGL_mesa.so.0 \
		usr/lib/$MA/libEGL.so.1 usr/lib/$MA/libepoxy.so.0
fi

# ---------- sound server: PulseAudio 16.1 (built by sndbuild.sh)
SNS=$SRC/snd/stage
if [ -x "$SNS/usr/bin/pulseaudio" ]; then
	cp -a "$SNS/usr/bin/pulseaudio" "$SNS/usr/bin/pactl" usr/bin/
	mkdir -p usr/lib/$MA etc/pulse usr/share/pulseaudio
	cp -a "$SNS/usr/lib/$MA/"libpulse.so* "$SNS/usr/lib/$MA/"libpulse-simple.so* usr/lib/$MA/
	cp -a "$SNS/usr/lib/$MA/pulseaudio" usr/lib/$MA/
	cp -a "$SNS/etc/pulse/." etc/pulse/
	# only the session starts the sound server
	printf "\nautospawn = no\n" >> etc/pulse/client.conf
	cp -a "$SNS/usr/share/pulseaudio/." usr/share/pulseaudio/
	copy_deps usr/bin/pulseaudio usr/bin/pactl usr/lib/$MA/pulseaudio/*.so usr/lib/$MA/pulseaudio/modules/*.so
fi
[ -d /usr/share/alsa ] && [ ! -d usr/share/alsa/ucm2 ] && cp -a /usr/share/alsa/. usr/share/alsa/ 2>/dev/null || true
# ---------- 1.6.3 Part 9: PipeWire and WirePlumber, beside PulseAudio (WebKitGTK 2.52 captures the camera and the
# microphone's WebAudio path only through PipeWire). WirePlumber's ALSA monitor is off (systools/pwconf), so the sound
# cards stay PulseAudio's: see docs/plan-1.6.3.md Part 9
PWV=$(sh "$HERE/systools/mkpipewire.sh" "$OUT" 2>&1) || { echo "mkrootfs: $PWV"; exit 1; }
echo "pipewire: $PWV"

# ---------- configuration
cat > etc/passwd <<'E'
root:x:0:0:root:/root:/bin/sh
rudolf:x:1000:1000:Rudolf OS:/home/rudolf:/bin/sh
messagebus:x:100:102::/nonexistent:/bin/false
ai:x:950:950:Blitzen model engine:/persist/ai/cache:/bin/false
tor:x:951:951:Tor (Oracle's Tor windows):/run/rudolf/tor:/bin/false
print:x:952:952:Printing (rudolf-printq):/nonexistent:/bin/false
rudolf-smb:x:953:953:Sharing (Samba's passdb only; no login):/nonexistent:/bin/false
nobody:x:65534:65534:nobody:/:/bin/false
E
cat > etc/group <<'E'
root:x:0:
tty:x:5:
audio:x:29:rudolf
video:x:44:rudolf
input:x:101:
disk:x:6:
lp:x:7:print
kmem:x:15:
dialout:x:20:
cdrom:x:24:
tape:x:26:
render:x:990:
kvm:x:991:
sgx:x:992:
rudolf:x:1000:
messagebus:x:102:
ai:x:950:
tor:x:951:
print:x:952:
nogroup:x:65534:
rudolf-smb:x:953:
E
echo 'root:*:19000:0:99999:7:::' > etc/shadow; echo 'rudolf:*:19000:0:99999:7:::' >> etc/shadow; chmod 600 etc/shadow
DSV=$(sh "$HERE/systools/adddisplay.sh" "$OUT") || { echo "mkrootfs: $DSV"; exit 1; }   # 1.6.5 (docs/plan-1.6.5.md Part 8): rudolf-display's user
# 1.6.4 (docs/plan-1.6.4.md Part 29): the confined reader of RAR and 7-Zip archives (libarchive's readers), and its user (unarc, 958)
if [ -e /usr/include/archive.h ]; then
	gcc -O2 $HARD -o /tmp/rudolf-unarc.$$ "$SYS/rudolf-unarc.c" -larchive || { echo "mkrootfs: the archive reader did not build"; exit 1; }
	UAV=$(sh "$HERE/systools/addunarc.sh" "$OUT" /tmp/rudolf-unarc.$$) || { echo "mkrootfs: $UAV"; rm -f /tmp/rudolf-unarc.$$; exit 1; }; rm -f /tmp/rudolf-unarc.$$
	echo "archive reader: $UAV"
else echo "mkrootfs: no RAR or 7-Zip archives in this build (apt-get install libarchive-dev)"; fi
# 1.6.4 (docs/plan-1.6.4.md Part 18, item 4): the confined DVD and CD reader, libdvdread and libdvdnav (step 4: the menus), and its user (discread, 953). It
# uses FFmpeg's libraries, which the base has only with WebKit's GStreamer (addwebkit.sh, above): a build without WebKit (the
# ARM64 check's) has no disc reader, and says so. The release's own build (ci_release.sh) always has it, or stops.
if ls usr/lib/$MA/libavcodec.so.* >/dev/null 2>&1 && pkg-config --exists dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter 2>/dev/null; then
	gcc -O2 $HARD -o /tmp/rudolf-discread.$$ "$SYS/rudolf-discread.c" $(pkg-config --cflags --libs dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter) || { echo "mkrootfs: the disc reader did not build"; exit 1; }
	gcc -O2 $HARD -o /tmp/rudolf-dvdcss.$$ "$SYS/rudolf-dvdcss.c" -lcrypto || { echo "mkrootfs: DVD playback's builder did not build"; exit 1; }
	DRV=$(sh "$HERE/systools/adddiscread.sh" "$OUT" /tmp/rudolf-discread.$$ /tmp/rudolf-dvdcss.$$) || { echo "mkrootfs: $DRV"; rm -f /tmp/rudolf-discread.$$ /tmp/rudolf-dvdcss.$$; exit 1; }; rm -f /tmp/rudolf-discread.$$ /tmp/rudolf-dvdcss.$$
	echo "disc reader: $DRV"
else echo "mkrootfs: no disc reader in this build (FFmpeg's libraries come with WebKit's layer; apt-get install libdvdread-dev libdvdnav-dev libavformat-dev libavcodec-dev libavutil-dev libswresample-dev libavfilter-dev): DVDs and CDs are recognized, not played"; fi
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras by USB (MTP, PTP), and their program's user (phonefs, 955). libgphoto2
# links libxml2, libjpeg and ICU, which the base has only with WebKit's layer: without it (the ARM64 check's build) there is none, said here
if ls usr/lib/$MA/libxml2.so.* >/dev/null 2>&1 && pkg-config --exists libmtp libgphoto2 fuse3 2>/dev/null; then
	gcc -O2 $HARD -s -o /tmp/rudolf-phonefs.$$ "$SYS/rudolf-phonefs.c" $(pkg-config --cflags --libs libmtp libgphoto2 fuse3) -ldl -lpthread || { echo "mkrootfs: rudolf-phonefs did not build"; exit 1; }
	PHV=$(sh "$HERE/systools/addphone.sh" "$OUT" /tmp/rudolf-phonefs.$$) || { echo "mkrootfs: $PHV"; rm -f /tmp/rudolf-phonefs.$$; exit 1; }; rm -f /tmp/rudolf-phonefs.$$
	echo "phones and cameras: $PHV"
else echo "mkrootfs: no phones and cameras by USB in this build (apt-get install libmtp-dev libgphoto2-dev libfuse3-dev)"; fi
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth (obexd, what stands between it and the drives helper), and their user (obex,
# 956). obexd's libical links ICU, which the base has only with WebKit's layer, as above
if [ -x /usr/libexec/bluetooth/obexd ] && ls usr/lib/$MA/libicuuc.so.* >/dev/null 2>&1 && pkg-config --exists dbus-1 2>/dev/null; then
	gcc -O2 $HARD -s -o /tmp/rudolf-obex.$$ "$SYS/rudolf-obex.c" $(pkg-config --cflags --libs dbus-1) || { echo "mkrootfs: rudolf-obex did not build"; exit 1; }
	OBV=$(sh "$HERE/systools/addobex.sh" "$OUT" /tmp/rudolf-obex.$$) || { echo "mkrootfs: $OBV"; rm -f /tmp/rudolf-obex.$$; exit 1; }; rm -f /tmp/rudolf-obex.$$
	echo "files by Bluetooth: $OBV"
else echo "mkrootfs: no files by Bluetooth in this build (apt-get install bluez-obexd libdbus-1-dev)"; fi
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage (WebDAV, Nextcloud: rudolf-davfs, with the base layer's libcurl), and its user (davfs, 957)
if pkg-config --exists fuse3 2>/dev/null && ls usr/lib/$MA/libcurl.so.4* >/dev/null 2>&1; then
	gcc -O2 $HARD -s -o /tmp/rudolf-davfs.$$ "$SYS/rudolf-davfs.c" $(pkg-config --cflags --libs fuse3) -ldl -lpthread || { echo "mkrootfs: rudolf-davfs did not build"; exit 1; }
	CLV=$(sh "$HERE/systools/addcloud.sh" "$OUT" /tmp/rudolf-davfs.$$) || { echo "mkrootfs: $CLV"; rm -f /tmp/rudolf-davfs.$$; exit 1; }; rm -f /tmp/rudolf-davfs.$$
	echo "cloud storage: $CLV"
else echo "mkrootfs: no cloud storage in this build (apt-get install libfuse3-dev; libcurl comes with the base layer)"; fi
# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): the shared sign-in to Google, Microsoft and Dropbox (rudolf-oauth, with the base layer's libcurl), and its user (oauth, 961)
if ls usr/lib/$MA/libcurl.so.4* >/dev/null 2>&1; then
	gcc -O2 $HARD -s -o /tmp/rudolf-oauth.$$ "$SYS/rudolf-oauth.c" -ldl -lpthread || { echo "mkrootfs: rudolf-oauth did not build"; exit 1; }
	OAV=$(sh "$HERE/systools/addoauth.sh" "$OUT" /tmp/rudolf-oauth.$$) || { echo "mkrootfs: $OAV"; rm -f /tmp/rudolf-oauth.$$; exit 1; }; rm -f /tmp/rudolf-oauth.$$
	echo "sign-in to online services: $OAV"
else echo "mkrootfs: no sign-in to online services in this build (libcurl comes with the base layer)"; fi
<<<<<<< HEAD
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 2): the system D-Bus that Debian sees, to read (rudolf-sysbus), and its user (debbus, 964)
gcc -O2 $HARD -s -o /tmp/rudolf-sysbus.$$ "$SYS/rudolf-sysbus.c" || { echo "mkrootfs: rudolf-sysbus did not build"; exit 1; }
SBV=$(sh "$HERE/systools/addsysbus.sh" "$OUT" /tmp/rudolf-sysbus.$$) || { echo "mkrootfs: $SBV"; rm -f /tmp/rudolf-sysbus.$$; exit 1; }; rm -f /tmp/rudolf-sysbus.$$
echo "Debian's system bus: $SBV"
=======
# 1.6.5 (docs/plan-1.6.5.md Part 12): Dasher's mail helper (rudolf-mail, with the base layer's OpenSSL), and its user (rmail, 963); nothing starts it until Dasher is offered
if ls usr/lib/$MA/libssl.so.3* >/dev/null 2>&1 && [ -e /usr/include/openssl/ssl.h ]; then
	gcc -O2 $HARD -s -o /tmp/rudolf-mail.$$ "$SYS/rudolf-mail.c" -lssl -lcrypto || { echo "mkrootfs: rudolf-mail did not build"; exit 1; }
	RMV=$(sh "$HERE/systools/addmail.sh" "$OUT" /tmp/rudolf-mail.$$) || { echo "mkrootfs: $RMV"; rm -f /tmp/rudolf-mail.$$; exit 1; }; rm -f /tmp/rudolf-mail.$$
	echo "Dasher's mail helper: $RMV"
else echo "mkrootfs: no mail helper in this build (apt-get install libssl-dev; libssl comes with the base layer)"; fi
>>>>>>> origin/main
echo rudolf > etc/hostname
printf '127.0.0.1 localhost rudolf\n::1 localhost\n' > etc/hosts
printf 'hosts: files dns\npasswd: files\ngroup: files\n' > etc/nsswitch.conf
: > etc/resolv.conf
printf 'export PATH=/usr/sbin:/usr/bin:/sbin:/bin\nexport LANG=C.UTF-8\n' > etc/profile
chown -R 1000:1000 home/rudolf
ldconfig -r "$OUT" 2>/dev/null || true
# fontconfig cache so the first start does not scan every font
mkdir -p var/cache/fontconfig; fc-cache -s -y "$OUT" >/dev/null 2>&1 || true
# ---------- record which distribution packages the copied files came from (for licences / source offer)
python3 "$HERE/pkgmanifest.py" "$OUT" "$OUT/usr/share/doc/rudolf"
[ "$CHROME" = none ] || node "$HERE/credits.js" "$CHROME/resources.pak" usr/share/doc/rudolf/chromium-credits.txt >/dev/null
echo "Rudolf OS root file system: $(du -sh "$OUT" | cut -f1)"
