#!/usr/bin/env python3
"""GStreamer's "inter" plug-in (libgstinter.so) takes interleaved sound only (Rudolf OS 1.6.4, functions check F5).

The Native desktop mixes each window's sounds with WebKit's own mixer (WEBKIT_GST_ENABLE_AUDIO_MIXER, rudolf-native.c), which
hands every sound through this plug-in: an interaudiosink into an interaudiosrc. The source cuts what it gets into pieces of its
own length, as interleaved sound (left, right, left, right...), and says so in its caps; the sink's caps name no layout, so it
also took sound with each channel stored by itself (all of the left, then all of the right), as Web Audio and FFmpeg's decoders
(AAC, MP3) make it. Those buffers were then cut in the wrong places: every 256 samples of a tone in Task Manager's check went
back 128, a crackle all through it.

The remedy is the layout named in the sink's caps, as the source has it: WebKit's audioconvert, already in front of the sink, then
interleaves the sound. It is a change of that one text in the file, made to fit in its place: formats no program here makes
(24 bits in 32 and 20 bits, unsigned) go from the list to make the room. No code changes, so it is the same for x86-64 and ARM64.

    gstinter.py FILE           changes FILE in place (nothing, if it names the layout already)
    gstinter.py --check FILE   says whether it does: exit 0 yes, 1 no

A file whose text is not the one known here is refused (exit 2), so a new GStreamer is looked at rather than shipped unmended.
GPL-2.0-or-later."""
import os
import sys

HEAD = b"audio/x-raw, format = (string) { "
LAYOUT = b", layout = (string) interleaved"
SPARE = b", U24_32LE, U24_32BE", b", U20LE, U20BE"


def sink(d):
    """(position, text) of every caps text of raw sound in the file that names no layout, and how many name the interleaved one"""
    bare, named, i = [], 0, d.find(HEAD)
    while i >= 0:
        t = d[i:d.index(b"\0", i)]
        if LAYOUT.strip(b", ") in t:
            named += 1
        elif b"layout" not in t:
            bare.append((i, t))
        i = d.find(HEAD, i + len(t))
    return bare, named


def main(a):
    check = a[:1] == ["--check"]
    a = a[1:] if check else a
    if len(a) != 1:
        print("usage: gstinter.py [--check] FILE", file=sys.stderr)
        return 2
    with open(a[0], "rb") as f:
        d = f.read()
    bare, named = sink(d)
    if not bare and named:
        print("gstinter: the sound's layout is named already")
        return 0
    if check:
        print("gstinter: the sink takes sound of any layout")
        return 1
    if len(bare) != 1 or named != 1:
        print(f"gstinter: {a[0]} is not the plug-in known here ({len(bare)} caps without a layout, {named} with it; 1 and 1 "
              "expected): see systools/gstinter.py", file=sys.stderr)
        return 2
    i, t = bare[0]
    n = t
    for s in SPARE:
        n = n.replace(s, b"")
    n += LAYOUT
    if len(n) > len(t):
        print("gstinter: no room for the layout in the caps' text", file=sys.stderr)
        return 2
    d = d[:i] + n.ljust(len(t)) + d[i + len(t):]
    tmp = a[0] + ".new"
    with open(tmp, "wb") as f:
        f.write(d)
    os.chmod(tmp, os.stat(a[0]).st_mode & 0o7777)
    os.replace(tmp, a[0])
    print("gstinter: the sound mixer's way in takes interleaved sound only")
    return 0


sys.exit(main(sys.argv[1:]))
