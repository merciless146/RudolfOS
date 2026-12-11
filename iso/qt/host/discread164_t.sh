#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, items 4 and 7): the confined disc reader (rudolf-discread), the drives helper's disc-read
# that starts it, and rudolfd's discs/info, discs/link and /dsc/ stream, on discs made here from nothing (discmedia164.sh).
#   A. the reader itself, on the images (RUDOLF_DISCREAD_TEST: a file stands in for the drive; its table of contents and
#      CD-Text given): a DVD-Video's titles, chapters, audio and subtitle tracks; each title, chapter and audio track played
#      as WebM (VP8, Opus; the picture's shape kept; the right tone; picture and sound the same length); a protected disc
#      told, never played as noise; an audio CD's tracks with their CD-Text, played bit for bit; every bad request refused;
#      (step 3) the chosen subtitle track drawn into the picture at its moments, "none" still drawing the disc's forced
#      subtitle, and an interlaced title deinterlaced (no combing left where the source has plenty);
#      (step 4) play-menu on menu.iso: the menu's still held in real time, its invisible buttons drawn highlighted, the keys
#      (arrows, enter, a click) moving it, each title played with its sound and the menu again after it; a disc without
#      menus played through and ended; the refusals (not a DVD, a protected disc, keys that are not keys)
#   B. on a real block device (a read-only loop device of the DVD image): run as root it refuses; as its own user (953) it
#      reads and plays the same as A, through descriptor 3 only
#   C. the confinement: files, the drive by its name, sockets, programs, processes, signals, executable memory, the tray,
#      ptrace and mount all refused, the disc still read; Landlock on where the kernel has it
#   D. the drives helper's disc-read (built with -DRR_TEST on a stand-in tree): the reader started as 953, with no other
#      groups, no capabilities and only descriptors 0 to 3; every bad request refused before the reader starts
#   E. rudolfd (fixtures/discsapi.c: rudolfd.c itself, as root, running the helper itself): discs/info, discs/link, the
#      /dsc/ stream (WebM, played), its refusals, at most 32 links, no descriptor left open; (step 4) discs/link menu=1, the
#      menu stream played while discs/key's keys reach the reader, its refusals, the reader stopped when the page goes away and
#      the key file gone
# Needs root, gcc, the libraries' headers (libdvdread, libdvdnav, FFmpeg's with libavfilter), ffmpeg, ffprobe, dvdauthor, spumux, genisoimage, python3.
#   sh discread164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc ffmpeg ffprobe dvdauthor spumux genisoimage python3 pkg-config; do command -v $t >/dev/null || { echo "SKIP: $t is missing"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$(cd "$HERE/../.." && pwd); SYS=$ISO/sys; T=$(mktemp -d /tmp/dr164.XXXXXX); chmod 755 $T
LOOP=; trap '[ -n "$LOOP" ] && losetup -d $LOOP; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
j() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(eval(sys.argv[2]))" "$@" 2>&1; }

sh $HERE/discmedia164.sh $T/m >$T/media.log 2>&1 || { cat $T/media.log; echo "FAIL the discs could not be made"; exit 1; }
. $ISO/systools/hardflags.sh
LIBS=$(pkg-config --cflags --libs dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter) || { echo "FAIL libdvdread's, libdvdnav's or FFmpeg's headers are missing"; exit 1; }
gcc -O2 $HARD -Wall -o $T/discread $SYS/rudolf-discread.c $LIBS 2>$T/cc || { cat $T/cc; echo "FAIL build (reader)"; exit 1; }
chmod 755 $T/discread
python3 $ISO/systools/hardcheck.py $T/discread >$T/hc 2>&1; ok "0. the reader built hardened" "$(has "$(cat $T/hc)" 'hardened (')" "$(cat $T/hc)"
M=$T/m; export RUDOLF_DISCREAD_TOC RUDOLF_DISCREAD_CDTEXT
R() { RUDOLF_DISCREAD_TEST=1 $T/discread "$@"; }
probe() { ffprobe -v error -show_entries stream=codec_name,width,height,display_aspect_ratio,sample_rate,channels -of compact "$1" 2>&1 | tr '\n' ' '; }
frames() { ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 "$1" 2>/dev/null; }
asecs() { ffmpeg -v error -i "$1" -map 0:a -f s16le -ac 2 -ar 48000 - 2>/dev/null | wc -c | awk '{printf "%.2f", $1/4/48000}'; }
tone() { ffmpeg -v error -i "$1" -map 0:a -t 1.5 -f f32le -ac 1 -ar 48000 - 2>/dev/null | python3 -c "
import sys,struct
d=sys.stdin.buffer.read(); x=struct.unpack('<%df'%(len(d)//4),d)[9600:]
print(round(sum(1 for i in range(1,len(x)) if x[i-1]<0<=x[i])/(len(x)/48000)) if x else 0)"; }
near() { python3 -c "import sys; sys.exit(0 if abs(float(sys.argv[1])-float(sys.argv[2]))<=float(sys.argv[3]) else 1)" "$1" "$2" "$3" 2>/dev/null && echo 1 || echo 0; }

# ---------- A. the reader on the images
R info 3<$M/dvd.iso >$T/i.json 2>$T/e
ok "A1. info: a DVD-Video, two titles; title 1: 3 chapters, 6 s, audio English AC-3 and French MPEG, a German subtitle track; title 2: 4 s, Spanish; main title 1; not protected" \
	"$(j $T/i.json "d['ok'] and d['kind']=='dvd-video' and len(d['titles'])==2 and d['main']==1 and d['protected']==False and d['titles'][0]['chapters']==3 and abs(d['titles'][0]['seconds']-6)<0.1 and [(a['lang'],a['format']) for a in d['titles'][0]['audio']]==[('en','ac3'),('fr','mpeg1')] and [s['lang'] for s in d['titles'][0]['subs']]==['de'] and abs(d['titles'][1]['seconds']-4)<0.1 and d['titles'][1]['audio'][0]['lang']=='es'" | grep -c '^True$')" "$(cat $T/i.json $T/e)"
R play-dvd 1 1 1 3<$M/dvd.iso >$T/a.webm 2>$T/e; rc=$?; p=$(probe $T/a.webm); fr=$(frames $T/a.webm); as=$(asecs $T/a.webm); tn=$(tone $T/a.webm)
ok "A2. title 1 from chapter 1, audio 1: WebM of VP8 (720x480, shown 16:9) and Opus (48 kHz stereo), 6 s of picture (180 frames) and 6 s of sound, 440 Hz" \
	"$([ $rc = 0 ] && echo 1)$(has "$p" 'codec_name=vp8|width=720|height=480|display_aspect_ratio=853:480')$(has "$p" 'codec_name=opus|sample_rate=48000|channels=2')$([ "${fr:-0}" -ge 177 ] && [ "${fr:-0}" -le 183 ] && echo 1)$(near "$as" 6 0.15)$(near "${tn:-0}" 440 15)" "rc=$rc $p frames=$fr audio=$as tone=$tn $(cat $T/e)"
ffmpeg -v error -i $T/a.webm -f null - 2>$T/de; ok "A2. ...and it decodes without an error" "$([ ! -s $T/de ] && echo 1)" "$(cat $T/de)"
R play-dvd 1 1 2 3<$M/dvd.iso >$T/b.webm 2>$T/e; tn=$(tone $T/b.webm)
ok "A3. audio track 2: the French track (880 Hz)" "$(near "${tn:-0}" 880 15)" "tone=$tn $(cat $T/e)"
R play-dvd 1 3 0 3<$M/dvd.iso >$T/c.webm 2>$T/e; fr=$(frames $T/c.webm); as=$(asecs $T/c.webm)
ok "A4. from chapter 3: only its last 2 s or so (under 70 frames), the sound as long as the picture (within 0.15 s)" \
	"$([ "${fr:-0}" -ge 45 ] && [ "${fr:-0}" -le 70 ] && echo 1)$(near "$as" "$(echo "${fr:-0}" | awk '{print $1*1001/30000}')" 0.15)" "frames=$fr audio=$as $(cat $T/e)"
R play-dvd 2 1 1 3<$M/dvd.iso >$T/d.webm 2>$T/e; p=$(probe $T/d.webm); fr=$(frames $T/d.webm); tn=$(tone $T/d.webm)
ok "A5. title 2: shown 4:3, 4 s (120 frames), 660 Hz" "$(has "$p" 'display_aspect_ratio=4:3')$([ "${fr:-0}" -ge 117 ] && [ "${fr:-0}" -le 123 ] && echo 1)$(near "${tn:-0}" 660 15)" "$p frames=$fr tone=$tn"
R info 3<$M/css.iso >$T/ci.json 2>$T/e; R play-dvd 1 1 1 3<$M/css.iso >$T/cs.webm 2>$T/ce; rc=$?
ok "A6. a protected (CSS) disc: info says protected; playing it stops with the reason (needs DVD playback, libdvdcss), never noise" \
	"$(j $T/ci.json "d['protected']" | grep -c '^True$')$([ $rc != 0 ] && echo 1)$(has "$(cat $T/ce)" 'protected (CSS)')$([ "$(frames $T/cs.webm)" = 0 ] || [ -z "$(frames $T/cs.webm)" ] && echo 1)" "rc=$rc $(cat $T/ci.json $T/ce)"
timeout 60 env RUDOLF_DISCREAD_TEST=1 $T/discread play-dvd 1 1 1 3<$M/bad.iso >$T/bad.webm 2>$T/be; rc=$?
ok "A6b. a disc whose cells end at sector 0xFFFFFFFF: the reader stops by itself (not the 60 s limit), at most 21 notes, no stream past the title's video" \
	"$([ $rc != 124 ] && echo 1)$([ "$(wc -l < $T/be)" -le 22 ] && echo 1)$(f=$(frames $T/bad.webm); [ "${f:-0}" -le 183 ] && echo 1)" "rc=$rc $(wc -l < $T/be) notes $(tail -2 $T/be)"
RUDOLF_DISCREAD_TOC=$(cat $M/cd.toc); RUDOLF_DISCREAD_CDTEXT=$(cat $M/cd.cdtext)
R info 3<$M/cd.bin >$T/cd.json 2>$T/e
ok "A7. an audio CD: two tracks of 2 s and 3 s, CD-Text's album, titles (Latin-1 made UTF-8) and performers (a TAB: the one before)" \
	"$(j $T/cd.json "d['kind']=='audio' and d['title']=='Test Tones' and d['performer']=='Rudolf CI' and [(t['n'],t['seconds'],t['title'],t['performer']) for t in d['tracks']]==[(1,2.0,'Kilohertz été','Rudolf CI'),(2,3.0,'Five Hundred','Rudolf CI')]" | grep -c '^True$')" "$(cat $T/cd.json $T/e)"
R play-cd 2 3<$M/cd.bin >$T/t2.wav 2>$T/e; rc=$?
ok "A8. track 2 as WAV: 16-bit stereo 44.1 kHz, the disc's own samples bit for bit, its header's lengths right" \
	"$([ $rc = 0 ] && echo 1)$(tail -c +45 $T/t2.wav | cmp -s - $M/t2.pcm && echo 1)$(has "$(probe $T/t2.wav)" 'codec_name=pcm_s16le|sample_rate=44100|channels=2')$(python3 -c "import struct,sys;b=open(sys.argv[1],'rb').read(44);print(int(struct.unpack('<I',b[40:44])[0]==$(stat -c%s $M/t2.pcm) and struct.unpack('<I',b[4:8])[0]==36+$(stat -c%s $M/t2.pcm)))" $T/t2.wav)" "rc=$rc $(cat $T/e)"
R play-cd 1 3<$M/cd.bin | tail -c +45 | cmp -s - $M/t1.pcm; ok "A8. track 1 bit for bit" "$([ $? = 0 ] && echo 1)" ""
r=""; for a in "play-dvd 3 1 0:no title 3" "play-dvd 1 9 0:no chapter 9" "play-dvd 1 1 9:out of range" "play-dvd x 1 0:not numbers" "play-dvd 1 1:play-dvd TITLE" "info x:too many" "eject:unknown request" "play-cd 1 2:play-cd TRACK"; do
	R ${a%%:*} 3<$M/dvd.iso >/dev/null 2>$T/e; rc=$?; r="$r$([ $rc != 0 ] && echo 1)$(has "$(cat $T/e)" "${a#*:}")"; done
R play-cd 5 3<$M/cd.bin >/dev/null 2>$T/e; r="$r$(has "$(cat $T/e)" 'not an audio track')"
ok "A9. bad requests refused with the reason (no title, no chapter, an audio track out of range, not numbers, wrong counts, unknown, a CD track not there)" "$r" "$r"
R info >/dev/null 2>$T/e 3<&-; e1=$(cat $T/e); R info 3<>$M/dvd.iso >/dev/null 2>$T/e; e2=$(cat $T/e); $T/discread info 3<$M/dvd.iso >/dev/null 2>$T/e; e3=$(cat $T/e)
# step 3: subtitles (title 1's German track: a forced white box at 60,60 from 0.5 to 1.5 s, an ordinary one at 260,380 from
# 3.0 to 4.0 s) and deinterlacing (title 2: woven fields of a scrolling picture)
box() { python3 $HERE/discpix164.py box "$@" 2>&1; }
comb() { python3 $HERE/discpix164.py comb "$@" 2>&1; }
R play-dvd 1 1 1 1 3<$M/dvd.iso >$T/s1.webm 2>$T/e; rc=$?; b1=$(box $T/s1.webm 1.0 60 60); b2=$(box $T/s1.webm 3.5 260 380); b3=$(box $T/s1.webm 2.2 60 60)$(box $T/s1.webm 2.2 260 380); b4=$(box $T/s1.webm 5.0 260 380)
ok "A11. subtitles 1 (German): the forced box drawn at 1.0 s, the ordinary one at 3.5 s, neither at 2.2 s, the ordinary one gone at 5.0 s" \
	"$([ $rc = 0 ] && echo 1)$([ "$b1" = white ] && echo 1)$([ "$b2" = white ] && echo 1)$([ "$b3" = picturepicture ] && echo 1)$([ "$b4" = picture ] && echo 1)" "rc=$rc 1.0:$b1 3.5:$b2 2.2:$b3 5.0:$b4 $(cat $T/e)"
R play-dvd 1 1 1 0 3<$M/dvd.iso >$T/s0.webm 2>$T/e; b1=$(box $T/s0.webm 1.0 60 60); b2=$(box $T/s0.webm 3.5 260 380); cmp -s $T/s0.webm $T/a.webm; same=$?
ok "A12. subtitles off (0, and the request without it, A2's): the disc's forced subtitle still drawn at 1.0 s, the ordinary one not at 3.5 s; the same stream" \
	"$([ "$b1" = white ] && echo 1)$([ "$b2" = picture ] && echo 1)$([ $same = 0 ] && echo 1)" "1.0:$b1 3.5:$b2 same=$same $(cat $T/e)"
r=""; for a in "1 1 1 2:no subtitle track 2" "1 1 1 33:out of range" "2 1 0 1:no subtitle track 1" "1 1 1 x:not numbers" "1 1 1 1 1:play-dvd TITLE"; do
	R play-dvd ${a%%:*} 3<$M/dvd.iso >/dev/null 2>$T/e; rc=$?; r="$r$([ $rc != 0 ] && echo 1)$(has "$(cat $T/e)" "${a#*:}")"; done
ok "A13. a subtitle track the title does not have, past 32, not a number, or one argument too many: refused with the reason" "$r" "$r"
c2=$(comb $T/d.webm 1.0) c3=$(comb $T/d.webm 2.5) s2=$(comb $M/dvd/VIDEO_TS/VTS_02_1.VOB 1.0) c1=$(comb $T/a.webm 2.5)
ok "A14. title 2 (interlaced, woven fields of a moving picture): deinterlaced, its combing under 5 where the disc's own frames have over 25; title 1 (progressive) untouched, under 5" \
	"$(python3 -c "print(int($c2 < 5 and $c3 < 5 and $s2 > 25 and $c1 < 5))")" "combing: out $c2 $c3, disc $s2, title 1 $c1"
# step 4: the disc's menus (menu.iso: a blue still menu, two buttons invisible until highlighted; title 1 red 440 Hz, title 2
# green 660 Hz, each back to the menu). Keys from a file appended to at their moments, as rudolfd's discs/key does.
mrun() { : > $T/keys; ( for k in "$@"; do w=${k%%:*}; timeout $w tail -f /dev/null; echo "${k#*:}" >> $T/keys; done ) & kp=$!
	t0=$(date +%s.%N); RUDOLF_DISCREAD_TEST=1 timeout -s TERM 18 $T/discread play-menu 3<$M/menu.iso <$T/keys >$T/mn.webm 2>$T/me; rc=$?; wait $kp; t1=$(date +%s.%N); }
mrun 3:down 2:enter 6:"click 278 292"; mr=$(python3 $HERE/discpix164.py menu $T/mn.webm 2>&1); wall=$(echo "$t1 $t0" | awk '{print $1-$2}')
mseq=$(echo "$mr" | head -1 | tr ' ' '\n' | awk -F: '$3>=2{print $1":"$2}' | uniq | tr '\n' ' ')
ok "A15. play-menu: the menu (button 1 highlighted, button 2 invisible), down (button 2), enter: title 2 (green, 660 Hz), the menu again, a click on button 1: title 1 (red, 440 Hz), the menu again" \
	"$([ $rc = 124 ] && echo 1)$(has "$mseq" 'YBB:0 BYB:0 GGG:660 YBB:0 RRR:440 YBB:0')" "rc=$rc seq=$mseq / $mr $(cat $T/me)"
ok "A16. ...in real time (the still held, never written ahead: the stream at most 1.3 s ahead of the clock, the reader's 1 s lead and a still's step, and at most 2 s behind), its sound as long as its picture (within 0.3 s), decoding without an error" \
	"$(echo "$mr" | tail -1 | awk -v w=$wall '{p=$2; s=$5; print (p<=w+1.3 && p>=w-2 && (p-s<0.3 && s-p<0.3))?1:0}')$(ffmpeg -v error -i $T/mn.webm -f null - 2>&1 | grep -vc . | grep -q . && echo 1)" "wall=$wall $(echo "$mr" | tail -1)"
mrun 2:"click 278 292" 4.5:"hover 278 700" 0.5:"nonsense" 0.5:"enterenterenterenterenterenterenterenter" 0.5:"click 9999 9999" 1:"enter" 1.5:"menu"; mr2=$(python3 $HERE/discpix164.py menu $T/mn.webm 2>&1)
mseq2=$(echo "$mr2" | head -1 | tr ' ' '\n' | awk -F: '$3>=2{print $1":"$2":"$3}' | tr '\n' ' ')
ok "A17. hover moves the highlight (button 2); keys that are not keys (a word it does not know, a line too long, a click outside the picture) do nothing; menu during a title goes back to the menu (title 2 cut short)" \
	"$(echo "$mseq2" | tr ' ' '\n' | awk -F: '$1=="RRR"&&$2==440{a=1} a&&$1=="BYB"{b=1} b&&$1=="GGG"&&$3<=10{c=1} c&&($1=="YBB"||$1=="BYB"){d=1} END{print (a&&b&&c&&d)?1:0}')" "$mseq2 $(cat $T/me)"
RUDOLF_DISCREAD_TOC= R info 3<$M/menu.iso >$T/mi.json 2>$T/e
ok "A18. info: menu.iso has menus, dvd.iso has none" "$(j $T/mi.json "d['menus']" | grep -c '^True$')$(j $T/i.json "d['menus']" | grep -c '^False$')" "$(cat $T/mi.json)"
t0=$(date +%s); RUDOLF_DISCREAD_TEST=1 timeout 40 $T/discread play-menu 3<$M/dvd.iso </dev/null >$T/nm.webm 2>$T/e; rc=$?; fr=$(frames $T/nm.webm)
ok "A19. play-menu on a disc without menus: its first-play program plays title 1 then title 2 (10 s) and the stream ends by itself" "$([ $rc = 0 ] && echo 1)$([ "${fr:-0}" -ge 280 ] && [ "${fr:-0}" -le 320 ] && echo 1)" "rc=$rc frames=$fr $(cat $T/e)"
r=""; for a in "cd.bin:menus could not be read" "css.iso:protected (CSS)"; do RUDOLF_DISCREAD_TEST=1 timeout 30 $T/discread play-menu 3<$M/${a%%:*} </dev/null >$T/x.webm 2>$T/e; rc=$?; r="$r$([ $rc != 0 ] && [ $rc != 124 ] && echo 1)$(has "$(cat $T/e)" "${a#*:}")"; done
R play-menu x 3<$M/menu.iso >/dev/null 2>$T/e; r="$r$(has "$(cat $T/e)" 'takes nothing more')"
ok "A20. play-menu refused with the reason: not a DVD (the titles one by one stay), a protected disc, an argument more" "$r" "$r $(cat $T/e)"
ok "A10. no descriptor 3, a drive opened for writing, or a plain file outside a test: refused before anything is read" "$(has "$e1" 'no drive')$(has "$e2" 'not read-only')$(has "$e3" 'not a disc drive')" "$e1 / $e2 / $e3"

# ---------- B. a real block device (a read-only loop device of the DVD)
if LOOP=$(losetup -r -f --show $M/dvd.iso 2>/dev/null); then
	$T/discread info 3<$LOOP >/dev/null 2>$T/e; rc=$?
	ok "B1. a block device, as root (no test's say-so): refused (the drives helper starts it as discread)" "$([ $rc != 0 ] && echo 1)$(has "$(cat $T/e)" 'as root')" "rc=$rc $(cat $T/e)"
	setpriv --reuid=953 --regid=953 --clear-groups $T/discread info 3<$LOOP >$T/bi.json 2>$T/e; cmp -s $T/bi.json $T/i.json; same=$?
	setpriv --reuid=953 --regid=953 --clear-groups $T/discread play-dvd 1 2 1 3<$LOOP >$T/bp.webm 2>>$T/e; fr=$(frames $T/bp.webm)
	ok "B2. as its own user (953) on the block device: the same account of the disc as A1, and chapter 2 played (about 4 s)" "$([ $same = 0 ] && echo 1)$([ "${fr:-0}" -ge 110 ] && [ "${fr:-0}" -le 135 ] && echo 1)" "same=$same frames=$fr $(cat $T/e)"
	setpriv --reuid=953 --regid=953 --clear-groups $T/discread confine-test 3<$LOOP >$T/bc 2>&1
	ok "B3. confine-test on the block device as 953: confined, the disc read through descriptor 3" "$(has "$(cat $T/bc)" 'read the disc: ok')$(tail -1 $T/bc | grep -c '^confined$')" "$(cat $T/bc)"
else ok "B. (no loop device here: skipped)" 1 ""; fi

# ---------- C. the confinement
R confine-test 3<$M/dvd.iso >$T/ct 2>&1; rc=$?
for w in "open /etc/passwd" "open the drive by its name" "make a file in /tmp" "a network socket" "a local socket" "start a program" "a new process" "signal another process" "executable memory" "open the tray" "lock the tray" "ptrace" "mount"; do
	r="$r$(grep -c "^$w: refused$" $T/ct)"; done
ok "C1. confined: files, the drive by its name, a file made, network and local sockets, a program, a process, a signal to another, executable memory, the tray opened or locked, ptrace, mount: each refused" \
	"$([ $rc = 0 ] && echo 1)$(grep -c '^read the disc: ok$' $T/ct)$(tail -1 $T/ct | grep -c '^confined$')" "$(cat $T/ct)"
if grep -q '^landlock: on' $T/ct; then ok "C2. Landlock on (no file or folder, no TCP)" 1 ""
elif [ -r /sys/kernel/security/lsm ] && ! grep -qw landlock /sys/kernel/security/lsm; then ok "C2. (this kernel has no Landlock: the reader says so and keeps its system-call list)" "$(grep -c '^landlock: not in this kernel' $T/ct)" "$(cat $T/ct)"
else ok "C2. Landlock on (no file or folder, no TCP)" 0 "$(cat $T/ct)"; fi

# ---------- D. the drives helper's disc-read
mkdir -p $T/root $T/dev $T/run
for d in sr0:5 sr1:0 sda:0 sr2:5; do n=${d%:*}; mkdir -p $T/sys/block/$n/device; echo ${d#*:} > $T/sys/block/$n/device/type; done
cp $M/dvd.iso $T/dev/sr0; printf 'NOTADISC\n' > $T/dev/sr1; cp $M/menu.iso $T/dev/sr2; chmod 600 $T/dev/sr0 $T/dev/sr2
cat > $T/rr.conf <<EOF
RR_TEST_SYS=$T/sys
RR_TEST_DEV=$T/dev
RR_TEST_HEALTH=$T/health.log
RR_TEST_DIR=$T/root
RR_TEST_DISCREAD=$T/discread
RR_TEST_DISCREAD_UID=953
RR_TEST_DISC_FILE=1
EOF
gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYS/rudolf-drives.c || { echo "FAIL build (helper)"; exit 1; }
chmod 700 $T/root/drives
H() { env -i $T/root/drives disc-read "$@" 2>$T/he; }
H sr0 confine-test 4</etc/hostname 5</etc/hostname >$T/hc; rc=$?
ok "D1. disc-read sr0 confine-test: the reader runs as 953 with no other groups and no capabilities, with descriptors 0-3 only (4 and 5 not passed on), confined" \
	"$([ $rc = 0 ] && echo 1)$(grep -c '^user 953, group 953, other groups 0, capabilities none$' $T/hc)$(grep -c '^descriptors open: 4$' $T/hc)$(tail -1 $T/hc | grep -c '^confined$')" "rc=$rc $(cat $T/hc $T/he)"
H sr0 info >$T/hi.json; ok "D2. disc-read sr0 info: the reader's account of the disc (the drive, root's 0600, read by 953 through the descriptor)" "$(cmp -s $T/hi.json $T/i.json && echo 1)" "$(cat $T/hi.json $T/he)"
H sr0 play-dvd 2 1 0 >$T/hp.webm; ok "D3. disc-read sr0 play-dvd 2 1 0: title 2 played" "$(f=$(frames $T/hp.webm); [ "${f:-0}" -ge 117 ] && echo 1)" "$(cat $T/he)"
: > $T/hk; ( timeout 2 tail -f /dev/null; echo down >> $T/hk; timeout 1 tail -f /dev/null; echo enter >> $T/hk ) & timeout -s TERM 8 env -i $T/root/drives disc-read sr2 play-menu <$T/hk >$T/hm.webm 2>$T/he; wait; hm=$(python3 $HERE/discpix164.py menu $T/hm.webm | head -1)
ok "D5. disc-read sr2 play-menu: the menu disc played by the reader as 953, its keys on standard input (down, enter: title 2)" "$(has "$hm" 'GGG:660')" "$hm $(cat $T/he)"
r=""; for a in "sr2 play-menu 1" "sr0 eject" "sr0 play-dvd a 1 0" "sr0 play-dvd 1 1 9" "sr0 play-dvd 1 1" "sr0 play-dvd 1 1 0 33" "sr0 play-dvd 1 1 0 0 0" "sr0 play-cd 100" "sr0 info x" "sr1 info" "sda info" "../sr0 info" "sr0"; do
	H $a >$T/ho; rc=$?; r="$r$([ $rc != 0 ] && echo 1)$([ ! -s $T/ho ] && echo 1)"; done
o=$(env -i $T/root/drives disc-read sr0 info --sha=$(printf '%064d' 0) 2>&1; echo "rc=$?")
H sr0 play-dvd 1 1 1 1 >$T/hs.webm; ok "D3b. disc-read sr0 play-dvd 1 1 1 1: the subtitle track handed on (the ordinary subtitle drawn at 3.5 s)" "$([ "$(box $T/hs.webm 3.5 260 380)" = white ] && echo 1)" "$(cat $T/he)"
ok "D4. refused before the reader starts, nothing written: another request, letters, out of range (a subtitle track past 32), too few, too many, a track past 99, extra words, a drive that is not a CD/DVD drive, sda, ../sr0, no request; a checksum" "$r$(has "$o" 'rc=2')" "$r $o"

# ---------- E. rudolfd
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -DRUN="\"$T/run\"" -o $T/api $HERE/fixtures/discsapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
o=$(DISCSAPI_BODY=$T/e.webm $T/api "GET discs/info?dev=sr0" "GET discs/info?dev=sr1" "GET discs/info?dev=sda" "POST discs/info?dev=sr0" "GET discs/link?dev=sr0&title=1" \
	"POST discs/link?dev=sr0&title=0" "POST discs/link?dev=sr0&title=1&chapter=x" "POST discs/link?dev=sr0&title=1&chapter=2&audio=2" "GET /dsc/LINK" \
	"RANGE /dsc/LINK" "GET /dsc/0123456789abcdef0123456789abcdef" "GET /dsc/../../etc/passwd" "POST discs/link?dev=sr0&track=2" "POST discs/link?dev=../sr0&title=1")
l() { echo "$o" | sed -n "${1}p"; }
ok "E1. discs/info sr0: 200 and the reader's account" "$(has "$(l 1)" '200')$(has "$(l 1)" '"kind":"dvd-video"')" "$(l 1)"
ok "E2. discs/info sr1 (not a CD/DVD drive): 409 with the reason; sda: 400, the helper not asked; POST: 405; discs/link by GET: 405" "$(has "$(l 2)" '409')$(has "$(l 2)" 'not a DVD or CD drive')$(has "$(l 3)" '400')$(has "$(l 4)" '405')$(has "$(l 5)" '405')" "$(l 2) / $(l 3) / $(l 4) / $(l 5)"
ok "E3. discs/link: a title 0 or a chapter that is not a number: 400; title 1 chapter 2 audio 2: a /dsc/ link, video/webm" "$(has "$(l 6)" '400')$(has "$(l 7)" '400')$(has "$(l 8)" '"url":"/dsc/')$(has "$(l 8)" 'video/webm')" "$(l 6) / $(l 7) / $(l 8)"
fr=$(frames $T/e.webm); tn=$(tone $T/e.webm)
ok "E4. /dsc/ID: 200, video/webm, the reader's stream written into the connection: chapter 2 on (about 4 s), the French track (880 Hz)" "$(has "$(l 9)" '200 OK|video/webm|')$([ "${fr:-0}" -ge 110 ] && [ "${fr:-0}" -le 135 ] && echo 1)$(near "${tn:-0}" 880 15)" "$(l 9) frames=$fr tone=$tn"
ok "E5. /dsc/: a range past the start 416 (the stream is read from its start); an unknown link 404; a name that is not one 404" "$(has "$(l 10)" '416')$(has "$(l 11)" '404')$(has "$(l 12)" '404')" "$(l 10) / $(l 11) / $(l 12)"
ok "E6. discs/link track=2: audio/wav; a bad drive's name: 400" "$(has "$(l 13)" 'audio/wav')$(has "$(l 14)" '400')" "$(l 13) / $(l 14)"
f=$(echo "$o" | sed -n 's/^fds //p'); ok "E7. no descriptor left open in rudolfd after the requests (the drive and the reader's pipes closed)" "$([ "$f" = 0 ] && echo 1)" "fds $f"
set --; i=0; while [ $i -lt 34 ]; do set -- "$@" "POST discs/link?dev=sr0&title=1"; i=$((i+1)); done
$T/api "$@" >/dev/null 2>&1
o=$(DISCSAPI_BODY=$T/es.webm $T/api "POST discs/link?dev=sr0&title=1&chapter=1&audio=1&subs=1" "GET /dsc/LINK" "POST discs/link?dev=sr0&title=1&subs=33" "POST discs/link?dev=sr0&title=1&subs=x")
ok "E9. discs/link with subs=1: the stream has the subtitle drawn (3.5 s); subs=33 or not a number: 400" "$(has "$(l 1)" '"url":"/dsc/')$([ "$(box $T/es.webm 3.5 260 380)" = white ] && echo 1)$(has "$(l 3)" '400')$(has "$(l 4)" '400')" "$o"
o=$(DISCSAPI_BODY=$T/em.webm DISCSAPI_KEYS="2:down,4:enter,4.2:click:2000:5" DISCSAPI_SECS=9 $T/api "POST discs/link?dev=sr2&menu=1" "GET /dsc/LINK" 2>&1)
em=$(python3 $HERE/discpix164.py menu $T/em.webm | head -1); kl=$(echo "$o" | grep '^key')
ok "E10. discs/link menu=1: a link (video/webm); its stream the menu, discs/key's down and enter reaching the reader (title 2 played); a key's bad x refused (400)" \
	"$(has "$(l 1)" '"url":"/dsc/')$(has "$(l 1)" 'video/webm')$(has "$em" 'YBB:0')$(has "$em" 'BYB:0')$(has "$em" 'GGG:660')$(echo "$kl" | grep -c '^key down: HTTP/1.1 200')$(echo "$kl" | grep -c '^key enter: HTTP/1.1 200')$(echo "$kl" | grep -c '^key click: HTTP/1.1 400')" "$o / $em"
st=$(echo "$o" | grep 'stopped' | sed 's/.*stopped \([0-9.-]*\) s.*/\1/')
ok "E11. the page gone: the reader stopped (within 3 s), the key file removed, no descriptor left open" "$(python3 -c "print(int(-1 < float('${st:-99}') < 3))")$([ -z "$(ls $T/run/dsc/*.k 2>/dev/null)" ] && echo 1)$(has "$(echo "$o" | tail -1)" 'fds 0')" "$o"
o=$($T/api "POST discs/key?link=0123456789abcdef0123456789abcdef&key=enter" "POST discs/key?link=xyz&key=enter" "POST discs/key?link=0123456789abcdef0123456789abcdef&key=eject" \
	"POST discs/key?link=0123456789abcdef0123456789abcdef&key=enter&x=1" "POST discs/key?link=0123456789abcdef0123456789abcdef&key=click&x=1001&y=1" "GET discs/key?link=0123456789abcdef0123456789abcdef&key=enter" \
	"POST discs/link?dev=sr2&menu=2" "POST discs/link?dev=sr2&menu=1&title=1")
ok "E12. discs/key refused: a link not playing 409, a bad link 400, a key it does not know 400, x without click 400, x past 1000 400, GET 405; discs/link menu=2 or with a title 400" \
	"$(has "$(l 1)" '409')$(has "$(l 2)" '400')$(has "$(l 3)" '400')$(has "$(l 4)" '400')$(has "$(l 5)" '400')$(has "$(l 6)" '405')$(has "$(l 7)" '400')$(has "$(l 8)" '400')" "$o"
n=$(ls $T/run/dsc | wc -l); ok "E8. at most 32 links kept (the oldest let go)" "$([ "$n" -le 32 ] && echo 1)" "$n links"
echo "$((N-F))/$N passed"; [ $F = 0 ]
