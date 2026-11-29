#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2): pack Ruffle for Oracle and the web frames extension with the owner's two signing
# keys, and write, beside them, the files the update address serves and the policy the desktop's Chromium reads.
# **The owner's keys, and only theirs**: CRX_KEY_RUFFLE and CRX_KEY_FRAMES, one key an extension (an extension's ID is its
# key's), made offline and kept in the "release" environment's secrets. Each is written to a 0600 file here, used, and removed;
# neither is printed, and nothing but the public half reaches the output (the extension ids in update.xml and the policy).
# **Nothing can be installed until they are made.** Without both -- today -- nothing is packed, it says so and exits 0: the image
# gets no CRX and no policy, /usr/lib/rudolf/extpolicy says why at every start, and the desktop's Chromium keeps loading its own
# unpacked copies with --load-extension, exactly as before 1.6.3.
#   CRX_KEY_RUFFLE=... CRX_KEY_FRAMES=... sh mkcrx-ext.sh [DEST]
#     DEST (default iso/sys/root/usr/lib/rudolf/ext): rudolfd serves update.xml and the CRXs from /usr/lib/rudolf/ext (Part 7,
#     step 1), and extpolicy copies policy-ruffle.json from there to /etc/chromium/policies/managed, where every Chromium on the
#     computer reads it, and builds the desktop page's own folder out of policy.json (the two extensions, for that one window).
HERE=$(cd "$(dirname "$0")" && pwd); DEST=${1:-$HERE/../sys/root/usr/lib/rudolf/ext}; SRC=$HERE/../sys/root/usr/lib/rudolf
URL=http://127.0.0.1:8731/ext
if [ -z "$CRX_KEY_RUFFLE" ] || [ -z "$CRX_KEY_FRAMES" ]; then
	echo "extensions: not packed -- CRX_KEY_RUFFLE and CRX_KEY_FRAMES are the owner's two offline keys (the \"release\" environment's secrets). Until they are made there is no CRX to install, no policy, and the desktop keeps its two unpacked copies"
	exit 0
fi
W=$(mktemp -d /tmp/mkcrx-ext.XXXXXX) || exit 1
trap 'rm -rf "$W"' EXIT INT TERM
printf '%s\n' "$CRX_KEY_RUFFLE" > $W/ruffle.pem; printf '%s\n' "$CRX_KEY_FRAMES" > $W/frames.pem; chmod 600 $W/ruffle.pem $W/frames.pem
mkdir -p "$DEST" || exit 1
python3 "$HERE/mkcrx.py" pack "$SRC/ruffle-ext" "$DEST/ruffle.crx" $W/ruffle.pem || exit 1
# the web frames extension is left out when the shell is on (Oracle's tabs are real pages then, and an extension that strips
# frame protections has no business on them): said here, in its metadata, because that is what the policy reads
python3 "$HERE/mkcrx.py" pack "$SRC/frames" "$DEST/frames.crx" $W/frames.pem --shell-excluded || exit 1
python3 "$HERE/mkcrx.py" update "$DEST" "$URL" "$DEST/ruffle.crx.json" "$DEST/frames.crx.json" || exit 1
