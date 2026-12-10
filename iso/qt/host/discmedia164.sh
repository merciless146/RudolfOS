#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, items 4 and 7): the discs the reader's tests play, made here from nothing (FFmpeg's test
# patterns and tones, authored with dvdauthor; a CD-DA image of generated tones). No copyrighted content anywhere.
#   sh discmedia164.sh DIR    makes, in DIR:
#     dvd.iso       a DVD-Video named HOMEMOVIE: title 1 (16:9, 6 s, chapters at 0, 2 and 4 s; audio 1 AC-3 English 440 Hz,
#                   audio 2 MPEG French 880 Hz; a German subtitle track drawn with spumux: a FORCED subtitle from 0.5 to 1.5 s,
#                   a white box at 60,60 (200x60), and an ordinary one from 3.0 to 4.0 s, a white box at 260,380 (200x60)),
#                   title 2 (4:3, 4 s, INTERLACED: FFmpeg's test pattern scrolling 14 pixels a field, woven top field first, so
#                   a frame not deinterlaced is combed; AC-3 Spanish 660 Hz)
#     css.iso       the same with every video and audio packet marked scrambled (the PES scrambling bits), as a CSS disc
#                   looks to a reader without libdvdcss: nothing is encrypted, so it stands for a protected disc in a test only
#     menu.iso      (step 4) a DVD-Video with a menu, named MENUDISC: the video manager's menu a blue still picture held for
#                   ever, with two buttons drawn by spumux, INVISIBLE until highlighted (a menu whose sub-picture is all
#                   transparent: the case FFmpeg's dvdsub drops), the highlight a yellow box: button 1 at 100,100 (200x80) plays
#                   title 1 (red, 3 s, 440 Hz), button 2 at 100,260 (200x80) plays title 2 (green, 3 s, 660 Hz), each going
#                   back to the menu when it ends; the menu itself silent
#     bad.iso       the same with every cell's last sector 0xFFFFFFFF in its title sets' tables (a broken or hostile disc):
#                   the reader must stop, not read on for ever
#     cd.bin        an audio CD's two tracks as the drive reads them (2352-byte frames): 2 s of 1 kHz left and 300 Hz right,
#                   then 3 s of 500 Hz; cd.toc its table of contents (RUDOLF_DISCREAD_TOC's form), cd.cdtext its CD-Text packs
#                   in hex (album "Test Tones" by "Rudolf CI"; track 1 "Kilohertz été", track 2 "Five Hundred", the
#                   performer of track 2 a TAB: "the same as before"); t1.pcm and t2.pcm the tracks' own samples
# Needs ffmpeg, dvdauthor (and its spumux), genisoimage and python3.
set -e
D=$1; [ -n "$D" ] || { echo "usage: discmedia164.sh DIR"; exit 2; }
mkdir -p "$D"; cd "$D"
for t in ffmpeg dvdauthor spumux genisoimage python3; do command -v $t >/dev/null || { echo "discmedia164: $t is missing"; exit 3; }; done
export VIDEO_FORMAT=NTSC
Q="-hide_banner -loglevel error -y"
ffmpeg $Q -f lavfi -i testsrc=size=720x480:rate=30000/1001:duration=6 -f lavfi -i sine=frequency=440:sample_rate=48000:duration=6 \
	-f lavfi -i sine=frequency=880:sample_rate=48000:duration=6 -map 0:v -map 1:a -map 2:a -target ntsc-dvd -aspect 16:9 \
	-c:a:0 ac3 -b:a:0 192k -c:a:1 mp2 -b:a:1 192k t1.mpg
ffmpeg $Q -f lavfi -i testsrc=size=720x480:rate=60000/1001:duration=4 -f lavfi -i sine=frequency=660:sample_rate=48000:duration=4 \
	-vf "scroll=horizontal=0.02,tinterlace=mode=interleave_top,setfield=tff" -target ntsc-dvd -flags +ilme+ildct -top 1 -aspect 4:3 t2.mpg
# title 1's subtitles: two pictures (a white box, the rest transparent; full-frame RGBA PNGs written here) put in by spumux
python3 - <<'P'
import struct, zlib
def png(name, x0, y0, w, h):
    W, H = 720, 480; rows = b''
    for y in range(H):
        r = bytearray(W * 4)
        if y0 <= y < y0 + h:
            for x in range(x0, x0 + w): r[4 * x:4 * x + 4] = b'\xff\xff\xff\xff'
        rows += b'\0' + bytes(r)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(name, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(rows)) + ch(b'IEND', b''))
png('subf.png', 60, 60, 200, 60); png('subn.png', 260, 380, 200, 60)
P
cat > subs.xml <<'X'
<subpictures><stream>
<spu start="00:00:00.50" end="00:00:01.50" image="subf.png" force="yes"/>
<spu start="00:00:03.00" end="00:00:04.00" image="subn.png"/>
</stream></subpictures>
X
spumux -s 0 subs.xml < t1.mpg > t1s.mpg 2>spumux.log || { cat spumux.log; exit 1; }; mv t1s.mpg t1.mpg
cat > dvd.xml <<'E'
<dvdauthor dest="dvd"><vmgm/>
<titleset><titles><video aspect="16:9"/><audio lang="en"/><audio lang="fr"/><subpicture lang="de"/><pgc><vob file="t1.mpg" chapters="0,0:02,0:04"/></pgc></titles></titleset>
<titleset><titles><video aspect="4:3"/><audio lang="es"/><pgc><vob file="t2.mpg"/></pgc></titles></titleset>
</dvdauthor>
E
rm -rf dvd; dvdauthor -x dvd.xml >/dev/null 2>&1
genisoimage -quiet -dvd-video -V HOMEMOVIE -o dvd.iso dvd
python3 - <<'E'
# css.iso: every pack's first PES packet of video, MPEG audio or private stream 1 marked scrambled (bits 0x30 of its flags)
b = bytearray(open('dvd.iso', 'rb').read()); n = 0
for o in range(0, len(b), 2048):
    s = b[o:o + 14]
    if len(s) < 14 or s[:4] != b'\0\0\1\xba': continue
    p = o + 14 + (b[o + 13] & 7)
    if b[p:p + 4] == b'\0\0\1\xbb': p += 6 + (b[p + 4] << 8 | b[p + 5])
    if b[p:p + 3] != b'\0\0\1': continue
    sid = b[p + 3]
    if 0xe0 <= sid <= 0xef or 0xc0 <= sid <= 0xdf or sid == 0xbd:
        if b[p + 6] & 0xc0 == 0x80: b[p + 6] |= 0x10; n += 1
open('css.iso', 'wb').write(b); print('css.iso: %d packets marked scrambled' % n)
E
python3 - <<'E'
# bad.iso: each title set's IFO (and its backup), every program chain's cells ending at sector 0xFFFFFFFF
import struct
b = bytearray(open('dvd.iso', 'rb').read()); n = 0
for o in [i for i in range(0, len(b), 2048) if b[i:i + 12] == b'DVDVIDEO-VTS']:
    pgcit = struct.unpack('>I', b[o + 0xCC:o + 0xD0])[0] * 2048 + o
    for k in range(struct.unpack('>H', b[pgcit:pgcit + 2])[0]):
        po = pgcit + struct.unpack('>I', b[pgcit + 12 + 8 * k:pgcit + 16 + 8 * k])[0]
        cpo = po + struct.unpack('>H', b[po + 0xE8:po + 0xEA])[0]
        for c in range(b[po + 3]): e = cpo + 24 * c; b[e + 20:e + 24] = struct.pack('>I', 0xFFFFFFFF); n += 1
open('bad.iso', 'wb').write(b); print('bad.iso: %d cells made endless' % n)
E
# menu.iso (step 4): the menu's picture and its buttons (spumux: the normal picture all transparent, the highlight yellow boxes)
ffmpeg $Q -f lavfi -i color=c=0x2040a0:size=720x480:rate=30000/1001:duration=1 -f lavfi -i anullsrc=r=48000:cl=stereo -t 1 -target ntsc-dvd -aspect 4:3 menu0.mpg
ffmpeg $Q -f lavfi -i color=c=red:size=720x480:rate=30000/1001:duration=3 -f lavfi -i sine=frequency=440:sample_rate=48000:duration=3 -target ntsc-dvd -aspect 4:3 mt1.mpg
ffmpeg $Q -f lavfi -i color=c=green:size=720x480:rate=30000/1001:duration=3 -f lavfi -i sine=frequency=660:sample_rate=48000:duration=3 -target ntsc-dvd -aspect 4:3 mt2.mpg
python3 - <<'P'
import struct, zlib
def png(name, boxes, rgba):
    W, H = 720, 480; rows = b''
    for y in range(H):
        r = bytearray(W * 4)
        for (x0, y0, w, h) in boxes:
            if y0 <= y < y0 + h:
                for x in range(x0, x0 + w): r[4 * x:4 * x + 4] = rgba
        rows += b'\0' + bytes(r)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(name, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(rows)) + ch(b'IEND', b''))
B = [(100, 100, 200, 80), (100, 260, 200, 80)]
png('mnorm.png', B, b'\xff\xff\xff\x00'); png('mhi.png', B, b'\xff\xff\x00\xff'); png('msel.png', B, b'\xff\x00\x00\xff')
P
cat > menu.xml <<'X'
<subpictures><stream><spu start="00:00:00.00" force="yes" image="mnorm.png" highlight="mhi.png" select="msel.png">
<button name="b1" x0="100" y0="100" x1="299" y1="179" down="b2"/>
<button name="b2" x0="100" y0="260" x1="299" y1="339" up="b1"/>
</spu></stream></subpictures>
X
spumux -s 0 menu.xml < menu0.mpg > menu.mpg 2>spumux.log || { cat spumux.log; exit 1; }
cat > mdvd.xml <<'E'
<dvdauthor dest="mdvd">
<vmgm><fpc>jump menu 1;</fpc><menus><video format="ntsc" aspect="4:3"/><pgc entry="title"><vob file="menu.mpg" pause="inf"/>
<button name="b1">jump title 1;</button><button name="b2">jump title 2;</button></pgc></menus></vmgm>
<titleset><titles><video aspect="4:3"/><pgc><vob file="mt1.mpg"/><post>call vmgm menu 1;</post></pgc></titles></titleset>
<titleset><titles><video aspect="4:3"/><pgc><vob file="mt2.mpg"/><post>call vmgm menu 1;</post></pgc></titles></titleset>
</dvdauthor>
E
rm -rf mdvd; dvdauthor -x mdvd.xml >mdvd.log 2>&1 || { cat mdvd.log; exit 1; }
genisoimage -quiet -dvd-video -V MENUDISC -o menu.iso mdvd
ffmpeg $Q -f lavfi -i sine=frequency=1000:sample_rate=44100:duration=2 -f lavfi -i sine=frequency=300:sample_rate=44100:duration=2 \
	-filter_complex "[0][1]amerge=inputs=2" -f s16le -ac 2 t1.pcm
ffmpeg $Q -f lavfi -i sine=frequency=500:sample_rate=44100:duration=3 -f s16le -ac 2 t2.pcm
cat t1.pcm t2.pcm > cd.bin
python3 - <<'E'
import os
def packs(t, texts):
    data = b''.join(x.encode('latin-1') + b'\0' for x in texts); out = b''; starts = []; o = 0
    for x in texts: starts.append(o); o += len(x.encode('latin-1')) + 1
    for i in range(0, len(data), 12):
        tr = max(k for k, s in enumerate(starts) if s <= i)
        out += bytes([t, tr, len(out) // 18, 0]) + data[i:i + 12].ljust(12, b'\0') + b'\0\0'
    return out
open('cd.cdtext', 'w').write((packs(0x80, ["Test Tones", "Kilohertz été", "Five Hundred"]) + packs(0x81, ["Rudolf CI", "Rudolf CI", "\t"])).hex())
f1 = os.path.getsize('t1.pcm') // 2352; ft = os.path.getsize('cd.bin') // 2352
open('cd.toc', 'w').write('1:0:audio,2:%d:audio;%d' % (f1, ft))
E
ls -l dvd.iso css.iso bad.iso menu.iso cd.bin
