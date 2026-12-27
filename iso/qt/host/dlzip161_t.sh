#!/bin/sh
# 1.6.1 (the owner, 2026-11-20): ZIP files kept on the disk, listed and extracted (/usr/lib/rudolf/dlzip.sh). Made-up ZIPs
# made here (nested folders, a ".." entry, an absolute path, a link, a file written through a link, a name clash, not
# enough space); with Info-ZIP's unzip and GNU tools, and with BusyBox's unzip and tools (as Rudolf OS has them), as gamesimport_t.sh. As root the
# unpacking is done as another user (nobody here, rudolf on Rudolf OS), which is checked.   sh dlzip161_t.sh
SH=${SH:-sh}; HERE=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d /tmp/dlzip161.XXXXXX); trap 'rm -rf $T' EXIT; chmod 755 $T
cp $HERE/../../sys/root/usr/lib/rudolf/dlzip.sh $T/dlzip.sh; P=$T/dlzip.sh
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(printf '%s' "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
hasq() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
ROOT=0; [ "$(id -u)" = 0 ] && ROOT=1; ME=nobody
mkdir -p $T/bb $T/z; BBOX=${BBOX:-$(command -v busybox)}; [ -n "$BBOX" ] && for a in unzip find stat sort awk sed grep mktemp df ln rm chmod wc cat head tail cut tr id mkdir dd od; do ln -s "$BBOX" $T/bb/$a; done
# the made-up ZIPs (python's zipfile, which writes names as given: "..", absolute paths, links)
python3 -I - $T/z <<'EOF'
import sys, zipfile, os
d = sys.argv[1]
def link(z, name, target):
    i = zipfile.ZipInfo(name); i.create_system = 3; i.external_attr = (0o120777 << 16); z.writestr(i, target)
with zipfile.ZipFile(d + '/game.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('Made Up Game/', ''); z.writestr('Made Up Game/readme.txt', 'Read me first\n')
    z.writestr('Made Up Game/data/level 1.dat', os.urandom(3000)); z.writestr('Made Up Game/data/deep/x.bin', os.urandom(5000))
    z.writestr('Made Up Game/empty/', ''); z.writestr('readme.txt', 'the other readme\n'); z.writestr('.hidden', 'dot file\n')
    z.writestr('notes (2).txt', 'n\n')
with zipfile.ZipFile(d + '/dotdot.zip', 'w') as z:
    z.writestr('ok.txt', 'fine'); z.writestr('../escape.txt', 'escaped')
with zipfile.ZipFile(d + '/abs.zip', 'w') as z:
    z.writestr('ok.txt', 'fine'); z.writestr(d + '/abs-escape.txt', 'escaped')
with zipfile.ZipFile(d + '/link.zip', 'w') as z:
    z.writestr('a.txt', 'a'); link(z, 'passwd-link', '/etc/passwd'); link(z, 'up', '..')
with zipfile.ZipFile(d + '/through.zip', 'w') as z:
    link(z, 'evil', d + '/outside'); z.writestr('evil/pwned.txt', 'through the link')
with zipfile.ZipFile(d + '/big.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('zeros.bin', b'\0' * (6 << 20))
with zipfile.ZipFile(d + '/many.zip', 'w') as z:
    for k in range(20005): z.writestr('f/%05d.txt' % k, '')
open(d + '/notzip.zip', 'w').write('this is not a zip archive\n')
# 1.6.3 Part 26, item 2: a long name kept whole on the disk, one past the file system's 255 bytes with a free name, a tab in a name
with zipfile.ZipFile(d + '/names.zip', 'w') as z:
    z.writestr('L' * 250 + '.txt', 'long'); z.writestr('tab\there.txt', 'tab'); z.writestr('ok.txt', 'ok')
# 1.6.3 Part 26, item 6: a damaged ZIP -- one byte of its first file's data flipped, so that file fails its checksum (compressed:
# BusyBox's unzip checks the checksums of compressed files only, never of stored ones)
with zipfile.ZipFile(d + '/damaged.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('first.txt', 'hello world ' * 100); z.writestr('sub/second.txt', 'second'); z.writestr('third.txt', 'third')
b = bytearray(open(d + '/damaged.zip', 'rb').read()); b[30 + len('first.txt') + 10] ^= 1; open(d + '/damaged.zip', 'wb').write(bytes(b))
# 1.6.5 (track A2 item 10): ZIPs protected by a password -- the flag (bit 0) set on entries, in their local and central records (the
# bytes themselves are not encrypted: only the flag is read, and neither unzip can open one here); all of them, one of three, a ZIP64 of
# 70,000 entries with one so marked, the first behind 3000 other bytes (as a self-extracting ZIP). The real ZipCrypto of Info-ZIP's zip
# is made below when zip is there.
import struct
def lock(path, out, only=None):
    b = bytearray(open(path, 'rb').read()); n = 0; i = b.find(b'PK\x01\x02')
    while i >= 0 and b[i:i+4] == b'PK\x01\x02':
        if only is None or n == only:
            b[i+8] |= 1; lo = struct.unpack('<I', b[i+42:i+46])[0]; b[lo+6] |= 1
        nl, el, cl = struct.unpack('<HHH', b[i+28:i+34]); i += 46 + nl + el + cl; n += 1
    open(out, 'wb').write(bytes(b))
with zipfile.ZipFile(d + '/plain3.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('secret.txt', 'secret words ' * 50); z.writestr('sub/', ''); z.writestr('sub/b.txt', 'b'); z.writestr('c.txt', 'c')
lock(d + '/plain3.zip', d + '/locked.zip'); lock(d + '/plain3.zip', d + '/lockone.zip', 0)
open(d + '/locksfx.zip', 'wb').write(b'MZ made-up self-extractor ' + b'\0' * 3000 + open(d + '/locked.zip', 'rb').read())
with zipfile.ZipFile(d + '/many64.zip', 'w') as z:
    for k in range(70000): z.writestr('g/%05d.txt' % k, '')
lock(d + '/many64.zip', d + '/lock64.zip', 12345)
# names in any script (the owner, 2026-12-27): as a PC writes them and as a Mac does (letters and marks apart), and an emoji of several
import unicodedata as ud
L = ['日本語.txt', '中文文件.txt', 'Отчёт.txt', '한국어.txt', 'ภาษาไทย.txt', 'हिन्दी.txt', 'تقرير.txt', 'דוח.txt', 'Ελλάδα.txt', '🎮 game.txt', '👨‍👩‍👧 family.txt', '🇯🇵.txt'] + [ud.normalize('NFD', n) for n in ('café.txt', '데이터.txt', 'データ.txt')]
with zipfile.ZipFile(d + '/lang.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for n in L: z.writestr(n, 'body of ' + n)
open(d + '/lang.names', 'w', encoding='utf-8').write('\n'.join(L) + '\n')
# 1.6.5 (the review of #1606): a file whose name on the disk is not its name in the ZIP (./dot.txt), a name held twice, the second much
# larger, and 1,000 files of 20 KB (Cancel during Extract selected)
import warnings; warnings.simplefilter('ignore')
with zipfile.ZipFile(d + '/odd.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('./dot.txt', 'dot'); z.writestr('plain.txt', 'plain')
with zipfile.ZipFile(d + '/dup.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('a.txt', 'small'); z.writestr('a.txt', 'L' * 3000000); z.writestr('b.txt', 'b')
with zipfile.ZipFile(d + '/slow.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for k in range(1000): z.writestr('f/%05d.txt' % k, 'x' * 20000)
with zipfile.ZipFile(d + '/empty.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('nothing.txt', '')
# 1.6.5 (track A2 item 11): names that are unzip's own wildcards, a first "-", and their look-alikes beside them (Extract selected, a preview)
with zipfile.ZipFile(d + '/sel.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('w/x[1].txt', 'bracket'); z.writestr('w/x1.txt', 'plain one'); z.writestr('st*r.txt', 'star'); z.writestr('stXr.txt', 'not star')
    z.writestr('-x.txt', 'dash'); z.writestr('a?b.txt', 'question'); z.writestr('aXb.txt', 'not question'); z.writestr('w/deep/keep.txt', 'deep')
EOF
if command -v zip >/dev/null; then (cd $T/z && mkdir -p w && echo secret > w/s.txt && echo two > w/t.txt && cd w && zip -q -P made-up-pw ../crypt.zip s.txt t.txt); fi
LOCKSAY='Rudolf OS cannot open password-protected ZIP files yet.'
mkdir -p $T/z/outside
for U in infozip busybox; do
	if [ $U = busybox ]; then [ -e $T/bb/unzip ] || { echo "SKIP busybox: not installed"; continue; }; export DLZIP_TEST_PATH=$T/bb; else unset DLZIP_TEST_PATH; fi
	A=$T/acct-$U; rm -rf $A; mkdir -p $A; [ $ROOT = 1 ] && chown $ME $A; chmod 700 $A
	export DLZIP_OUT=$T/out-$U DLZIP_STOP=$T/stop-$U DLZIP_USER=$ME DLZIP_MARGIN_KB=0
	run() { cp $T/z/$1 $A/$1; [ $ROOT = 1 ] && chown $ME $A/$1; printf '%s\n%s\n' "$A/$1" "$A" > $T/list; $SH $P extract $T/list 2>&1; }
	# listing
	o=$($SH $P list $T/z/game.zip 2>&1)
	ok "$U: list: names, sizes, folders (ending in /), nested" "$(echo "$o" | grep -qx 'entry 0 Made Up Game/' && echo "$o" | grep -qx 'entry 3000 Made Up Game/data/level 1.dat' && echo "$o" | grep -qx 'entry 5000 Made Up Game/data/deep/x.bin' && echo 1)" "$o"
	ok "$U: list: the total" "$(echo "$o" | tail -1 | grep -qx 'total 8 8042' && echo 1)" "$o"
	o=$($SH $P list $T/z/many.zip 2>&1)
	ok "$U: list: at most 20,000 entries, then more" "$([ "$(echo "$o" | grep -c '^entry ')" = 20000 ] && echo "$o" | grep -qx more && echo "$o" | tail -1 | grep -qx 'total 20005 0' && echo 1)" "$(echo "$o" | tail -3)"
	o=$($SH $P list $T/z/notzip.zip 2>&1); ok "$U: list: not a ZIP says so" "$(has "$o" 'error This file is not a ZIP archive')" "$o"
	# extract: nested folders, flat on the disk, names that clash, a dot file
	echo 'already here' > $A/readme.txt; [ $ROOT = 1 ] && chown $ME $A/readme.txt
	o=$(run game.zip); rc=$?
	ok "$U: extract: done, the count and bytes" "$([ $rc = 0 ] && echo "$o" | tail -1 | grep -qx 'done 6 8042' && echo 1)" "$o"
	ok "$U: progress lines (i of n, the name)" "$(echo "$o" | grep -q '^progress [0-9]* 6 Made Up Game/data/level 1.dat$' && echo 1)" "$o"
	ok "$U: folders as in the ZIP (the empty one too)" "$(echo "$o" | grep -qx 'dir Made Up Game/data/deep' && echo "$o" | grep -qx 'dir Made Up Game/empty' && echo 1)" "$o"
	ok "$U: each file flat in the account's folder, the same bytes" "$(echo "$o" | grep -q "^file Made Up Game/data/level 1.dat	level 1.dat	3000$" && [ -f "$A/level 1.dat" ] && [ "$(stat -c %s "$A/level 1.dat")" = 3000 ] && [ -f $A/x.bin ] && echo 1)" "$o"
	ok "$U: a name already there gets the next free one (name (2).ext), never overwritten" "$(echo "$o" | grep -q '^file readme.txt	readme (3).txt	17$\|^file readme.txt	readme (2).txt	17$' && [ "$(cat $A/readme.txt)" = 'already here' ] && [ -f "$A/readme (2).txt" ] && [ -f "$A/readme (3).txt" ] && echo 1)" "$(ls $A; echo "$o")"
	ok "$U: ...and one named like that already ('notes (2).txt' kept as it is)" "$(echo "$o" | grep -q '^file notes (2).txt	notes (2).txt	2$' && echo 1)" "$o"
	ok "$U: a dot file is not hidden on the disk (_.hidden)" "$(echo "$o" | grep -q '^file .hidden	_.hidden	9$' && [ -f $A/_.hidden ] && echo 1)" "$o"
	ok "$U: the hidden folder is gone, nothing else left" "$([ -z "$(ls -A $A | grep '^\.')" ] && echo 1)" "$(ls -A $A)"
	ok "$U: the lines kept for rudolfd (no progress lines)" "$(grep -q '^file Made Up Game/readme.txt	' $DLZIP_OUT && ! grep -q '^progress' $DLZIP_OUT && tail -1 $DLZIP_OUT | grep -qx 'done 6 8042' && echo 1)" "$(cat $DLZIP_OUT)"
	[ $ROOT = 1 ] && ok "$U: unpacked as the desktop user, not as root" "$([ "$(stat -c %U "$A/level 1.dat")" = $ME ] && [ "$(find $A -user root | wc -l)" = 0 ] && echo 1)" "$(ls -ln $A)"
	# 1.6.3 Part 26, item 2: names kept as they are, cut only where the file system refuses them; what is left out said with a count
	L240=$(printf 'L%.0s' $(seq 250)); : > "$A/$L240.txt"; [ $ROOT = 1 ] && chown $ME "$A/$L240.txt"
	o=$(run names.zip)
	ok "$U: a 254-letter name taken already: its free name would pass 255 bytes, so it is cut to file (2).txt (only then), said in its line" "$(echo "$o" | grep -q "^file $L240.txt	file (2).txt	4$" && [ "$(cat "$A/file (2).txt")" = long ] && [ ! -s "$A/$L240.txt" ] && echo 1)" "$(echo "$o" | grep -v progress | cut -c1-120)"
	if [ $U = busybox ]; then ok "$U: a name with a tab in it is left out and counted (left 1)" "$(echo "$o" | grep -qx 'left 1 names with a new line or a tab in them' && grep -qx 'left 1 names with a new line or a tab in them' $DLZIP_OUT && [ -f $A/ok.txt ] && echo 1)" "$o"
	else ok "$U: a tab in a name is written by Info-ZIP itself as ^I (nothing left out)" "$(! echo "$o" | grep -q '^left ' && echo 1)" "$o"; fi
	rm -f "$A/$L240.txt" "$A/file (2).txt" "$A/ok.txt" $A/tab*
	# 1.6.3 Part 26, item 6: a damaged archive named as damaged, before anything is written
	o=$($SH $P list $T/z/damaged.zip 2>&1)
	if [ $U = busybox ]; then ok "$U: list: a damaged ZIP says so (damaged 1: BusyBox stops at the first)" "$(echo "$o" | grep -q '^damaged 1' && echo "$o" | grep -q '^total 3 ' && echo 1)" "$o"
	else ok "$U: list: a damaged ZIP says so, naming the file (damaged 1 first.txt)" "$(echo "$o" | grep -qx 'damaged 1 first.txt' && echo "$o" | grep -q '^total 3 ' && echo 1)" "$o"; fi
	o=$($SH $P list $T/z/game.zip 2>&1); ok "$U: list: a whole ZIP says nothing of it" "$(! echo "$o" | grep -q '^damaged' && echo 1)" "$o"
	o=$(DLZIP_TEST_MAX=10 $SH $P list $T/z/damaged.zip 2>&1); ok "$U: list: past DLZIP_TEST_MAX it is not tested there (the extraction does)" "$(! echo "$o" | grep -q '^damaged' && echo 1)" "$o"
	before=$(ls -A $A | sort | tr '\n' ' ')
	o=$(run damaged.zip); ok "$U: extract: refused as damaged, the file named, nothing extracted (no file of it, no hidden folder)" "$(echo "$o" | tail -1 | grep -q '^error This ZIP is damaged: 1 file(s) in it fail their checksum (first.txt)\. Nothing was extracted\.$' && [ "$(ls -A $A | grep -v '^damaged.zip$' | sort | tr '\n' ' ')" = "$before" ] && echo 1)" "$o $(ls -A $A)"
	B2=$T/dmg; rm -rf $B2; mkdir -p $B2; [ $ROOT = 1 ] && chown $ME $B2; cp $T/z/damaged.zip $B2/; [ $ROOT = 1 ] && chown $ME $B2/damaged.zip
	o=$(printf '%s\n%s\n%s\n' "$B2/damaged.zip" "$B2" beside > $T/list; $SH $P extract $T/list 2>&1)
	ok "$U: beside: no folder made for a damaged ZIP, nothing hidden left" "$(echo "$o" | tail -1 | grep -q '^error This ZIP is damaged' && [ "$(ls -A $B2)" = damaged.zip ] && echo 1)" "$o $(ls -A $B2)"
	# 1.6.5 (track A2 item 10): a ZIP protected by a password, said as such at once (BusyBox's unzip stopped at its first such file, so it
	# read as "not a ZIP" or as a list cut short; Info-ZIP's listed it whole and failed only at Extract), nothing extracted
	o=$($SH $P list $T/z/locked.zip 2>&1); ok "$U: list: a ZIP protected by a password says so, before any list" "$([ "$o" = "error This archive is protected by a password. $LOCKSAY" ] && echo 1)" "$o"
	o=$($SH $P list $T/z/lockone.zip 2>&1); ok "$U: list: ...one of its three files: how many said" "$([ "$o" = "error This archive is protected by a password (1 of its 3 files). $LOCKSAY" ] && echo 1)" "$o"
	o=$($SH $P list $T/z/locksfx.zip 2>&1); ok "$U: list: ...behind other bytes (a self-extracting ZIP)" "$([ "$o" = "error This archive is protected by a password. $LOCKSAY" ] && echo 1)" "$o"
	t0=$(date +%s%N); o=$($SH $P list $T/z/lock64.zip 2>&1); t1=$(date +%s%N); echo "  ($U: the ZIP64 of 70,000 entries read in $(( (t1 - t0) / 1000000 )) ms)"
	ok "$U: list: ...a ZIP64 of 70,000 entries, one of them" "$([ "$o" = "error This archive is protected by a password (1 of its 70000 files). $LOCKSAY" ] && echo 1)" "$o"
	o=$($SH $P list $T/z/many64.zip 2>&1); ok "$U: list: the same ZIP64 with no password listed as before" "$(echo "$o" | tail -1 | grep -qx 'total 70000 0' && echo 1)" "$(echo "$o" | tail -2)"
	o=$($SH $P list $T/z/plain3.zip 2>&1); ok "$U: list: a ZIP with no password as before" "$(echo "$o" | grep -q '^total 4 ' && ! hasq "$o" password && echo 1)" "$o"
	if [ -f $T/z/crypt.zip ]; then o=$($SH $P list $T/z/crypt.zip 2>&1); ok "$U: list: a ZIP made by zip -P (real ZipCrypto)" "$([ "$o" = "error This archive is protected by a password. $LOCKSAY" ] && echo 1)" "$o"; fi
	before=$(ls -A $A | sort | tr '\n' ' ')
	o=$(run locked.zip); ok "$U: extract: refused, said, nothing extracted (no file of it, no hidden folder)" "$(echo "$o" | tail -1 | grep -qx "error This archive is protected by a password. $LOCKSAY" && grep -qx "error This archive is protected by a password. $LOCKSAY" $DLZIP_OUT && [ "$(ls -A $A | grep -v '^locked.zip$' | sort | tr '\n' ' ')" = "$before" ] && echo 1)" "$o $(ls -A $A)"
	o=$(run lockone.zip); ok "$U: extract: one of three protected: refused whole, nothing of the other two written" "$(hasq "$o" '(1 of its 3 files)' && [ ! -e $A/c.txt ] && [ ! -e $A/b.txt ] && [ "$(ls -A $A | grep -v '^lock' | sort | tr '\n' ' ')" = "$before" ] && echo 1)" "$o $(ls -A $A)"
	rm -f $A/locked.zip $A/lockone.zip
	B3=$T/lockb; rm -rf $B3; mkdir -p $B3; [ $ROOT = 1 ] && chown $ME $B3; cp $T/z/locked.zip $B3/; [ $ROOT = 1 ] && chown $ME $B3/locked.zip
	o=$(printf '%s\n%s\n%s\n' "$B3/locked.zip" "$B3" beside > $T/list; $SH $P extract $T/list 2>&1)
	ok "$U: beside: no folder made for it, nothing hidden left" "$(hasq "$o" "$LOCKSAY" && [ "$(ls -A $B3)" = locked.zip ] && echo 1)" "$o $(ls -A $B3)"
	# refused
	# (BusyBox's unzip drops ".." and a leading "/" from the names itself, also in its list: those land inside the folder)
	o=$(run dotdot.zip); if [ $U = busybox ]; then ok "$U: an entry with .. lands inside (BusyBox drops the ..)" "$(echo "$o" | grep -q '^file escape.txt	escape.txt	7$' && echo 1)" "$o"
	else ok "$U: an entry with .. refuses the ZIP" "$(has "$o" 'error This ZIP has an entry that points outside it (../escape.txt)')" "$o"; ok "$U: ...nothing of it written" "$([ ! -e $A/ok.txt ] && echo 1)"; fi
	ok "$U: ...nothing written outside" "$([ ! -e $T/escape.txt ] && [ ! -e $T/z/escape.txt ] && echo 1)" "$(ls $T)"
	o=$(run abs.zip); if [ $U = busybox ]; then ok "$U: an absolute path lands inside (BusyBox drops the /)" "$(echo "$o" | grep -q '^file tmp/.*/abs-escape.txt	abs-escape.txt	7$' && echo 1)" "$o"
	else ok "$U: an absolute path refuses the ZIP" "$(has "$o" 'error This ZIP has an entry that points outside it (/')" "$o"; fi
	ok "$U: ...nothing written outside" "$([ ! -e $T/z/abs-escape.txt ] && echo 1)"
	o=$(run link.zip); ok "$U: links are removed, never followed; the files are extracted" "$(hasq "$o" 'removed 2 links' && echo "$o" | tail -1 | grep -qx 'done 1 1' && [ ! -e $A/passwd-link ] && [ ! -e $A/up ] && [ "$(find $A -type l | wc -l)" = 0 ] && echo 1)" "$o"
	o=$(run through.zip); ok "$U: a file meant to be written through a link lands inside, the link removed" "$([ ! -e $T/z/outside/pwned.txt ] && [ "$(find $A -type l | wc -l)" = 0 ] && echo 1)" "$o"
	o=$(run notzip.zip); ok "$U: not a ZIP: said so" "$(has "$o" 'error This file is not a ZIP archive')" "$o"
	o=$(DLZIP_MARGIN_KB=999999999999; run big.zip); ok "$U: not enough free space for the unpacked size: refused before unpacking" "$(hasq "$o" 'error Not enough free space: the files inside need 7 MB' && [ ! -e $A/zeros.bin ] && [ -z "$(ls -A $A | grep '^\.')" ] && echo 1)" "$o"
	# Cancel: the stop file
	: > $DLZIP_STOP; o=$(run many.zip); rm -f $DLZIP_STOP
	ok "$U: Cancel stops it, the hidden folder removed" "$(hasq "$o" 'stopped ' && [ -z "$(ls -A $A | grep '^\.')" ] && [ ! -d $A/f ] && echo 1)" "$(echo "$o" | tail -3)"
	o=$(printf '%s\n%s\n' "/etc/passwd" "$A" > $T/list; $SH $P extract $T/list 2>&1); ok "$U: a ZIP outside the account's folder: refused" "$(has "$o" "error The ZIP is not in the account's folder")" "$o"
	# 1.6.3 Part 10, item 1: beside (a ZIP at a path, unpacked into a new folder named after it next to it)
	B=$T/beside; rm -rf $B; mkdir -p $B; [ $ROOT = 1 ] && chown $ME $B
	runb() { cp $T/z/$1 $B/$1; [ $ROOT = 1 ] && chown $ME $B/$1; printf '%s\n%s\n%s\n' "$B/$1" "$B" beside > $T/list; $SH $P extract $T/list 2>&1; }
	o=$(runb game.zip)
	ok "$U: beside: a new folder named after the ZIP, its own folders and names inside" "$(echo "$o" | grep -qx "dest $B/game" && [ -f "$B/game/Made Up Game/readme.txt" ] && [ -f "$B/game/.hidden" ] && [ -d "$B/game/Made Up Game/empty" ] && [ ! -e "$B/Made Up Game" ] && [ -f $B/game.zip ] && echo 1)" "$o $(ls -A $B)"
	ok "$U: beside: dirs and files with their paths in that folder, done; nothing hidden left" "$(echo "$o" | grep -qx 'dir Made Up Game/data/deep' && echo "$o" | grep -q "^file Made Up Game/data/level 1.dat	Made Up Game/data/level 1.dat	3000$" && echo "$o" | tail -1 | grep -qx 'done 6 8042' && [ -z "$(ls -A $B | grep '^\.')" ] && echo 1)" "$o $(ls -A $B)"
	ok "$U: beside: a second time, the next free folder (game (2))" "$(runb game.zip >/dev/null; [ -d "$B/game (2)/Made Up Game/data" ] && [ -f "$B/game/Made Up Game/readme.txt" ] && echo 1)" "$(ls -A $B)"
	[ $ROOT = 1 ] && ok "$U: beside: unpacked as the desktop user, not as root" "$([ "$(stat -c %U "$B/game/readme.txt")" = $ME ] && [ -z "$(find $B/game -user root)" ] && echo 1)" "$(ls -ln $B/game)"
	[ $ROOT = 1 ] && { o=$(su -s /bin/sh $ME -c "sh $P extract $T/list" 2>&1); ok "$U: extract is root's (rudolfd's job) only" "$(has "$o" "error This is rudolfd's")" "$o"; }
	# 1.6.4 Part 5, item 1: into the folder the person chose (its own top-level names, one already there replaced or kept)
	I=$T/into; rm -rf $I; mkdir -p $I/dest; [ $ROOT = 1 ] && chown -R $ME $I
	runi() { cp $T/z/$1 $I/$1; [ $ROOT = 1 ] && chown $ME $I/$1; printf '%s\n%s\n%s\n%s\n%s\n' "$I/$1" "$I" into "$I/dest" "${2:-keep}" > $T/list; $SH $P extract $T/list 2>&1; }
	echo 'mine' > $I/dest/mine.txt; [ $ROOT = 1 ] && chown $ME $I/dest/mine.txt
	o=$(runi game.zip); rc=$?
	ok "$U: into: the ZIP's own names in the folder chosen, said with dest and top" "$([ $rc = 0 ] && echo "$o" | grep -qx "dest $I/dest" && echo "$o" | grep -qx 'top Made Up Game' && echo "$o" | grep -qx 'top .hidden' && [ -f "$I/dest/Made Up Game/readme.txt" ] && [ -f "$I/dest/.hidden" ] && [ ! -e "$I/Made Up Game" ] && echo 1)" "$o $(ls -A $I/dest)"
	ok "$U: into: only what it put there is listed and counted, never a file that was already there" "$(echo "$o" | grep -q '^file Made Up Game/data/level 1.dat	Made Up Game/data/level 1.dat	3000$' && ! echo "$o" | grep -q 'mine.txt' && echo "$o" | tail -1 | grep -qx 'done 6 8042' && echo 1)" "$o"
echo 'the old one' > "$I/dest/Made Up Game/mine.txt"
	o=$(runi game.zip replace)
	ok "$U: into: a name already there replaced -- one folder, the old one's own files gone" "$(echo "$o" | grep -qx 'top Made Up Game' && [ ! -e "$I/dest/Made Up Game (2)" ] && [ ! -e "$I/dest/Made Up Game/mine.txt" ] && [ -f "$I/dest/Made Up Game/data/deep/x.bin" ] && echo 1)" "$o $(ls -A $I/dest)"
	o=$(runi game.zip keep)
	ok "$U: into: a name already there kept -- the next free one ('Made Up Game (2)', 'readme (2).txt'), the old one as it is" "$(echo "$o" | grep -qx 'top Made Up Game (2)' && [ -f "$I/dest/Made Up Game (2)/readme.txt" ] && [ -f "$I/dest/Made Up Game/readme.txt" ] && echo "$o" | grep -q '^file readme.txt	readme (2).txt	17$' && echo 1)" "$o $(ls -A $I/dest)"
	# 1.6.5 (track A2 item 11): a preview (cat: one file's first bytes) and Extract selected (line 6 "names", then the names) -- each name
	# only itself, never the wildcard it looks like
	o=$($SH $P cat $T/z/sel.zip 'w/x[1].txt' 100 2>&1); ok "$U: cat: one file's bytes, a name with [ ] in it (not w/x1.txt, which the pattern x[1] matches)" "$([ "$o" = bracket ] && echo 1)" "$o"
	o=$($SH $P cat $T/z/sel.zip 'st*r.txt' 100 2>&1); ok "$U: cat: a name with * in it is only itself" "$([ "$o" = star ] && echo 1)" "$o"
	o=$($SH $P cat $T/z/sel.zip 'a?b.txt' 100 2>&1); ok "$U: cat: a name with ? in it is only itself" "$([ "$o" = question ] && echo 1)" "$o"
	o=$($SH $P cat $T/z/sel.zip '-x.txt' 100 2>&1); ok "$U: cat: a name beginning with - is a name, not an option" "$([ "$o" = dash ] && echo 1)" "$o"
	n=$($SH $P cat $T/z/big.zip zeros.bin 1000 2>/dev/null | wc -c); ok "$U: cat: at most LEN bytes (1000 of a 6 MB file)" "$([ "$n" = 1000 ] && echo 1)" "$n"
	n=$($SH $P cat $T/z/big.zip zeros.bin 99999999999 2>/dev/null | wc -c); ok "$U: cat: never past 8 MB, whatever is asked (the whole 6 MB here)" "$([ "$n" = 6291456 ] && echo 1)" "$n"
	o=$($SH $P cat $T/z/sel.zip 'w/x?.txt' 100 2>&1); rc=$?; ok "$U: cat: a pattern that is no name of the archive: refused (nothing read)" "$([ $rc = 3 ] && [ "$o" = 'error That file is not in the archive.' ] && echo 1)" "$rc $o"
	o=$($SH $P cat $T/z/sel.zip 'w/' 100 2>&1); ok "$U: cat: a folder: refused" "$(has "$o" 'error Choose a file in the archive, not a folder.')" "$o"
	o=$($SH $P cat $T/z/locked.zip 'secret.txt' 100 2>&1); ok "$U: cat: a ZIP protected by a password: said" "$([ "$o" = "error This archive is protected by a password. $LOCKSAY" ] && echo 1)" "$o"
	runs() { M1=$1; Z1=$2; shift 2; cp $T/z/$Z1 $S1/$Z1; [ $ROOT = 1 ] && chown $ME $S1/$Z1; { printf '%s\n%s\n%s\n' "$S1/$Z1" "$S1" "$M1"; if [ "$M1" = into ]; then printf '%s\nkeep\n' "$S1/dest"; else printf '\n\n'; fi; echo names; printf '%s\n' "$@"; } > $T/list; $SH $P extract $T/list 2>&1; }
	S1=$T/sel-$U; rm -rf $S1; mkdir -p $S1/dest; [ $ROOT = 1 ] && chown -R $ME $S1
	o=$(runs flat sel.zip 'w/x[1].txt' 'st*r.txt'); rc=$?
	ok "$U: names: only the two files chosen, flat, with [ ] and * taken as themselves (not w/x1.txt, not stXr.txt)" "$([ $rc = 0 ] && echo "$o" | grep -q '^total 2 11$' && echo "$o" | tail -1 | grep -qx 'done 2 11' && [ "$(cat "$S1/x[1].txt")" = bracket ] && [ "$(cat "$S1/st*r.txt")" = star ] && [ ! -e $S1/x1.txt ] && [ ! -e $S1/stXr.txt ] && [ ! -e $S1/-x.txt ] && echo 1)" "$o $(ls -A $S1)"
	ok "$U: names: no hidden folder left, nor the list of names" "$([ -z "$(ls -A $S1 | grep '^\.')" ] && [ -z "$(ls -A ${TMPDIR:-/tmp} | grep '^\.dlzip-names')" ] && echo 1)" "$(ls -A $S1)"
	o=$(runs beside game.zip 'Made Up Game/data/level 1.dat')
	ok "$U: names, beside: one file out of the ZIP, in its own folder, nothing else (no empty folder, no other file)" "$(echo "$o" | grep -qx "dest $S1/game" && echo "$o" | tail -1 | grep -qx 'done 1 3000' && [ "$(find "$S1/game" -type f | wc -l)" = 1 ] && [ -f "$S1/game/Made Up Game/data/level 1.dat" ] && [ ! -e "$S1/game/Made Up Game/empty" ] && echo 1)" "$o $(find $S1/game)"
	o=$(runs into sel.zip '-x.txt' 'a?b.txt')
	ok "$U: names, into: the two chosen in the folder chosen, said with top (not aXb.txt)" "$(echo "$o" | grep -qx 'top -x.txt' && echo "$o" | grep -qx 'top a?b.txt' && ! echo "$o" | grep -q '^top aXb' && [ "$(cat "$S1/dest/a?b.txt")" = question ] && [ ! -e $S1/dest/aXb.txt ] && echo 1)" "$o $(ls -A $S1/dest)"
	before=$(ls -A $S1 | sort | tr '\n' ' ')
	o=$(runs flat sel.zip 'w/x1.txt' 'w/not-there.txt'); rc=$?
	ok "$U: names: one the ZIP does not hold refuses the whole request, nothing extracted" "$([ $rc = 3 ] && echo "$o" | tail -1 | grep -qx 'error 1 of the files chosen are not files of this ZIP: nothing was extracted.' && [ ! -e $S1/x1.txt ] && [ "$(ls -A $S1 | sort | tr '\n' ' ')" = "$before" ] && echo 1)" "$o $(ls -A $S1)"
	o=$(runs flat sel.zip 'w/'); ok "$U: names: a folder is no file to choose: refused" "$(hasq "$o" 'error 1 of the files chosen are not files of this ZIP' && echo 1)" "$o"
	o=$(runs flat sel.zip 'w/x?.txt'); ok "$U: names: a pattern is no name of the ZIP: refused, nothing extracted" "$(hasq "$o" 'error 1 of the files chosen are not files of this ZIP' && [ ! -e $S1/x1.txt ] && echo 1)" "$o"
	o=$(runs beside many.zip $(seq -f 'f/%05g.txt' 0 249)); ok "$U: names: 250 of 20,005 (two unzips of 200 and 50), exactly those" "$(echo "$o" | tail -1 | grep -qx 'done 250 0' && [ "$(find "$S1/many" -type f | wc -l)" = 250 ] && [ -f "$S1/many/f/00249.txt" ] && [ ! -e "$S1/many/f/00250.txt" ] && echo 1)" "$(echo "$o" | tail -2)"
	# names in any script, with the BusyBox of a Rudolf OS build (BBOX=...: Ubuntu's own is made to write "?" for them, as Info-ZIP's needs a
	# language set)
	if [ $U = busybox ] && [ -n "$BBOX_OURS" ]; then
		o=$($SH $P list $T/z/lang.zip 2>&1 | sed -n 's/^entry [0-9]* //p'); ok "$U: list: names in any script, each as it is ($(wc -l < $T/z/lang.names) of them)" "$([ "$o" = "$(cat $T/z/lang.names)" ] && echo 1)" "$o"
		k=0; bad=; while IFS= read -r n; do [ "$($SH $P cat $T/z/lang.zip "$n" 200 2>&1)" = "body of $n" ] && k=$((k+1)) || bad="$bad [$n]"; done < $T/z/lang.names
		ok "$U: cat: each of them previewed by its name" "$([ $k = "$(wc -l < $T/z/lang.names)" ] && echo 1)" "$bad"
		n=$(sed -n 1p $T/z/lang.names); m=$(tail -1 $T/z/lang.names); o=$(runs beside lang.zip "$n" "$m"); ok "$U: names: two of them chosen, a PC's and a Mac's: those two extracted" "$(echo "$o" | grep -q '^done 2 ' && ! echo "$o" | grep -q '^left' && echo 1)" "$o"
	fi
	# the review of #1606: nothing chosen is left out without a word; Cancel stops the unzips still to come; the limit on a file's size is
	# the largest of a name held twice; a preview that reads nothing of a file that holds something says so
	o=$(runs beside odd.zip ./dot.txt plain.txt); ok "$U: names: a file chosen that could not be extracted is said (left 1), the other extracted" "$(echo "$o" | grep -q '^left 1 of the files chosen' && echo "$o" | tail -1 | grep -qx 'done 1 5' && echo 1)" "$o"
	o=$(runs beside dup.zip a.txt b.txt); ok "$U: names: a name the ZIP holds twice, the second larger: extracted, whole" "$(echo "$o" | tail -1 | grep -qx 'done 2 3000001' && echo 1)" "$o"
	touch $T/stop; o=$(DLZIP_STOP=$T/stop runs beside slow.zip $(seq -f 'f/%05g.txt' 0 999)); rm -f $T/stop
	ok "$U: names: Cancel: said, nothing kept, no list of names or patterns left" "$(echo "$o" | tail -1 | grep -qx 'stopped 0 0' && [ ! -e $S1/slow ] && [ -z "$(ls -A $S1 | grep '^\.')" ] && echo 1)" "$(echo "$o" | tail -2) $(ls -A $S1)"
	mkdir -p $T/cnt; printf '#!/bin/sh\ncase "$1" in -o) echo x >> %s/n; chmod 666 %s/n 2>/dev/null;; esac\nexec %s "$@"\n' $T/cnt $T/cnt "$(PATH=${DLZIP_TEST_PATH:+$DLZIP_TEST_PATH:}$PATH command -v unzip)" > $T/cnt/unzip; chmod 777 $T/cnt; chmod 755 $T/cnt/unzip; rm -f $T/cnt/n
	touch $T/stop; o=$(DLZIP_STOP=$T/stop DLZIP_TEST_PATH=$T/cnt${DLZIP_TEST_PATH:+:$DLZIP_TEST_PATH} runs beside slow.zip $(seq -f 'f/%05g.txt' 0 999)); rm -f $T/stop
	ok "$U: names: Cancel stops the unzips still to come (1 of the 5 for 1,000 files)" "$([ "$(wc -l < $T/cnt/n)" = 1 ] && echo 1)" "$(wc -l < $T/cnt/n) $(echo "$o" | tail -1)"
	o=$($SH $P cat $T/z/empty.zip nothing.txt 100 2>&1); rc=$?; ok "$U: cat: an empty file is empty, not an error" "$([ $rc = 0 ] && [ -z "$o" ] && echo 1)" "$rc $o"
	mkdir -p $T/none; printf '#!/bin/sh\ncase "$1" in -p) exit 11;; esac\nexec %s "$@"\n' "$(PATH=${DLZIP_TEST_PATH:+$DLZIP_TEST_PATH:}$PATH command -v unzip)" > $T/none/unzip; chmod 755 $T/none $T/none/unzip
	o=$(DLZIP_TEST_PATH=$T/none${DLZIP_TEST_PATH:+:$DLZIP_TEST_PATH} $SH $P cat $T/z/plain3.zip c.txt 100 2>&1); rc=$?; ok "$U: cat: a file unzip gives nothing of is an error, not an empty file" "$([ $rc = 3 ] && [ "$o" = 'error That file could not be read from the archive.' ] && echo 1)" "$rc $o"
	o=$(printf '%s\n%s\n%s\n%s\n' "$I/game.zip" "$I" into "$I/not-there" keep > $T/list; $SH $P extract $T/list 2>&1); ok "$U: into: a folder that is not there: refused, nothing unpacked" "$(has "$o" 'error The folder you chose is not there any more')" "$o"
done
# a real disk too small (as root: a 4 MB tmpfs in a mount namespace of its own) and the 100 MB kept free by default
if [ $ROOT = 1 ] && command -v unshare >/dev/null; then
	mkdir -p $T/small; o=$(unset DLZIP_MARGIN_KB; DLZIP_OUT=$T/out-s DLZIP_STOP=$T/stop-s DLZIP_USER=$ME unshare -m sh -c 'mount -t tmpfs -o size=4m none "$1" && mkdir "$1/a" && chown nobody "$1/a" && cp "$2" "$1/a/big.zip" && chown nobody "$1/a/big.zip" && printf "%s\n%s\n" "$1/a/big.zip" "$1/a" > "$3" && sh "$4" extract "$3"; ls -A "$1/a"' sh $T/small $T/z/big.zip $T/list $P 2>&1)
	ok "a small disk: not enough space, nothing unpacked" "$(hasq "$o" 'error Not enough free space' && [ "$(echo "$o" | tail -1)" = big.zip ] && echo 1)" "$o"
fi
ok "the script names no ZIP entry in a command line (no eval, su with arguments)" "$(! grep -n 'eval\|su .*-c "' $P >/dev/null && echo 1)" "$(grep -n 'eval\|su .*-c "' $P)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
