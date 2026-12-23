#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 29; the owner, 2026-12-23): RAR and 7-Zip archives. rudolf-unarc (built here), the confined reader:
# its confinement tried, the kinds told by the first bytes, lists, extraction compared file by file, and every refusal (a name
# outside, an absolute one, a control character, one part of several, a password, a file larger than it says, a cut-off archive, a
# failed checksum, not an archive); as root it leaves root. Then the two scripts that use it: dlzip.sh (File Explorer and Archive
# Manager: list, and Extract here flat and beside) and games-import.sh (Emu's Add games). Made-up archives only: the 7-Zip ones made
# with 7z, the RAR ones written by hand (fixtures/mkrar.py). Needs gcc, libarchive-dev, 7z, python3.   sh unarc164_t.sh
SH=${SH:-sh}; HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
for c in gcc 7z python3; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
[ -e /usr/include/archive.h ] || { echo "SKIP: needs libarchive-dev"; exit 0; }
T=$(mktemp -d /tmp/unarc164.XXXXXX); trap 'rm -rf $T' EXIT; chmod 755 $T
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(printf '%s' "$3" | tr '\n' '|' | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
ROOT=0; [ "$(id -u)" = 0 ] && ROOT=1; ME=nobody; export UNARC_USER=$ME
U=$T/rudolf-unarc; gcc -O2 -Wall -Werror -o $U $SYS/rudolf-unarc.c -larchive 2>$T/cc || { cat $T/cc; echo "FAIL rudolf-unarc does not build"; exit 1; }
mine() { [ $ROOT = 1 ] && chown -R $ME "$@"; return 0; }
A=$T/a; mkdir -p $A $T/src/Sub $T/out; python3 $HERE/fixtures/mkrar.py $A
printf 'hello one\n' > $T/src/a.txt; printf 'snow\n' > "$T/src/Sub/naïve ☃.txt"; head -c 300000 /dev/urandom > $T/src/Sub/big.bin
(cd $T/src && 7z a -bso0 $A/plain.7z . && 7z a -bso0 -ms=on -mx=9 $A/solid.7z . && 7z a -bso0 -pSecret $A/pw.7z a.txt && 7z a -bso0 -pSecret -mhe=on $A/pwnames.7z a.txt) >/dev/null
# a 7-Zip archive whose packed bytes were changed: its file fails its checksum
(cd $T/src && 7z a -bso0 -mx=0 $A/bad.7z a.txt) >/dev/null; python3 -c "
import sys; b = bytearray(open(sys.argv[1], 'rb').read()); i = b.find(b'hello one'); b[i] ^= 1; open(sys.argv[1], 'wb').write(bytes(b))" $A/bad.7z
printf 'not an archive\n' > $A/text.rar; chmod -R a+rX $T
x() { d=$T/x; rm -rf $d; mkdir $d; mine $d; XO=$($U extract "$@" $d 2>&1); XR=$?; XF=$(cd $d && find . -type f | sort | tr '\n' ' '); }

# ---- the confinement
mkdir $T/ct; mine $T/ct; o=$($U confine-test $T/ct 2>&1)
ok "1. confined: nothing read, nothing written outside its folder, no link, no network, no program, no executable memory, no other process, nothing removed" "$([ "$(echo "$o" | grep -c 'refused$')" = 8 ] && ! echo "$o" | grep -q 'ALLOWED\|REFUSED' && echo "$o" | grep -qx 'write inside the folder: allowed' && echo 1)" "$o"
ok "1b. ...not as root, and with Landlock where the kernel has it" "$(echo "$o" | grep -qx 'user not root' && echo "$o" | grep -q '^landlock ' && echo 1)" "$o"
# ---- the kinds, by the first bytes
k=""; for f in five.rar four.rar part.rar part4.rar plain.7z text.rar; do k="$k $($U kind $A/$f)"; done
ok "2. kind: RAR 5, RAR 4, one part of several (both), 7-Zip, and not an archive whatever its name" "$([ "$k" = ' rar rar rar-part rar-part 7z no' ] && echo 1)" "$k"
# ---- lists
o=$($U list $A/five.rar); ok "3. a RAR 5's list: folders with /, sizes, a space and an accent in names" "$(echo "$o" | grep -qx 'e 0 Docs/' && echo "$o" | grep -qx 'e 6 Docs/read me.txt' && echo "$o" | grep -qx 'e 5 naïve.txt' && echo "$o" | tail -1 | grep -qx 'rc 0' && echo 1)" "$o"
o=$($U list $A/four.rar); ok "4. a RAR 4's: its Windows path as a path" "$(echo "$o" | grep -qx 'e 11 old/note.txt' && echo "$o" | grep -qx 'e 520 game.sfc' && echo 1)" "$o"
o=$($U list $A/solid.7z); ok "5. a 7-Zip's (solid)" "$(echo "$o" | grep -qx 'e 300000 Sub/big.bin' && echo "$o" | grep -qx 'e 5 Sub/naïve ☃.txt' && echo 1)" "$o"
# ---- extraction
x $A/plain.7z; ok "6. a 7-Zip extracted: the same files, byte for byte" "$([ $XR = 0 ] && diff -r $T/src $T/x >/dev/null && echo 1)" "$XO"
x $A/solid.7z; ok "7. ...a solid one too" "$([ $XR = 0 ] && diff -r $T/src $T/x >/dev/null && echo 1)" "$XO"
x $A/five.rar; ok "8. a RAR 5 extracted: every file, two names that differ in case both kept" "$([ $XR = 0 ] && [ "$(cat "$T/x/Docs/read me.txt")" = first ] && [ "$(cat $T/x/Docs/Readme.TXT)" = second ] && [ "$(stat -c %s "$T/x/MADE UP RACER.cdi")" = 520 ] && echo 1)" "$XO $XF"
x $A/four.rar; ok "9. a RAR 4 extracted" "$([ $XR = 0 ] && [ "$(cat $T/x/old/note.txt)" = 'from RAR 4' ] && echo 1)" "$XO $XF"
[ $ROOT = 1 ] && ok "9b. as root it left root: the files are the unpacker's user's" "$([ "$(stat -c %U $T/x/game.sfc)" = $ME ] && echo 1)" "$(ls -ln $T/x)"
printf 'Sub/big.bin\n' > $T/sel; x -j $A/solid.7z; XJ=$XF; d=$T/x; rm -rf $d; mkdir $d; mine $d; $U extract -j $A/solid.7z $d $T/sel >/dev/null 2>&1
ok "10. -j: every file at the top; with a list of names, only those" "$([ "$XJ" = './a.txt ./big.bin ./naïve ☃.txt ' ] && [ "$(ls $d)" = big.bin ] && echo 1)" "$XJ / $(ls $d)"
# ---- what is refused
x $A/outside.rar; ok "11. a name with ..: the whole archive refused, nothing outside the folder" "$([ $XR = 4 ] && [ "$(has "$XO" 'unarc outside ../escaped.txt')" = 1 ] && [ ! -e $T/escaped.txt ] && echo 1)" "$XO"
x $A/abs.rar; ok "12. an absolute path: refused, nothing written there" "$([ $XR = 4 ] && [ ! -e /tmp/abs.txt ] && echo 1)" "$XO"
x $A/ctl.rar; ok "13. a name with a new line in it: left out, the rest extracted" "$([ $XR = 0 ] && [ "$XF" = './fine.txt ' ] && echo 1)" "$XO $XF"
x $A/part.rar; ok "14. one part of an archive in several: said, nothing read" "$([ $XR = 2 ] && [ "$(has "$XO" 'unarc part')" = 1 ] && [ -z "$XF" ] && echo 1)" "$XO"
o=$($U list $A/pw.7z); o2=$($U list $A/pwnames.7z); x $A/pw.7z
ok "15. a password (the files', and the names' too): said by the list and by the extraction, nothing kept" "$([ "$(has "$o" 'unarc locked')$(has "$o2" 'unarc locked')$(has "$XO" 'unarc locked')" = 111 ] && [ $XR != 0 ] && echo 1)" "$o|$o2|$XO"
x $A/liar.rar; ok "16. a file larger than the archive says: stopped at what it said" "$([ $XR = 6 ] && [ "$(has "$XO" 'unarc toobig small.txt')" = 1 ] && [ "$(stat -c %s $T/x/small.txt 2>/dev/null || echo 0)" -le 10 ] && echo 1)" "$XO"
x $A/cut.rar; o=$($U list $A/cut.rar); ok "17. an archive cut short: damaged, said by the list too" "$([ $XR != 0 ] && [ "$(has "$XO" 'unarc damaged')$(has "$o" 'unarc damaged')" = 11 ] && echo 1)" "$XO|$o"
x $A/bad.7z; ok "18. a file that fails its checksum: said" "$([ $XR != 0 ] && [ "$(has "$XO" 'crc error')" = 1 ] && echo 1)" "$XO"
x $A/text.rar; ok "19. not an archive, whatever its name" "$([ $XR != 0 ] && [ "$(has "$XO" 'not a RAR or 7-Zip archive')" = 1 ] && echo 1)" "$XO"

# the two scripts, with GNU's tools and (as on Rudolf OS) with BusyBox's shell and tools
scripts() {
	# ---- dlzip.sh (File Explorer and Archive Manager), with rudolf-unarc in unzip's place
	cp $SYS/root/usr/lib/rudolf/dlzip.sh $T/dlzip.sh; P=$T/dlzip.sh; export DLZIP_UNARC=$U DLZIP_USER=$ME DLZIP_MARGIN_KB=0 DLZIP_OUT=$T/dz-out DLZIP_STOP=$T/dz-stop
	o=$($SH $P list $A/five.rar 2>&1); ok "$V 20. dlzip.sh list of a RAR: entries and the total" "$(echo "$o" | grep -qx 'entry 6 Docs/read me.txt' && echo "$o" | tail -1 | grep -qx 'total 5 538' && echo 1)" "$o"
	o=$($SH $P list $A/plain.7z 2>&1); ok "$V 21. ...of a 7-Zip" "$(echo "$o" | grep -qx 'entry 300000 Sub/big.bin' && echo "$o" | tail -1 | grep -qx 'total 4 300015' && echo 1)" "$o"
	o=$($SH $P list $A/pw.7z 2>&1); o2=$($SH $P list $A/part.rar 2>&1); o3=$($SH $P list $A/cut.rar 2>&1)
	ok "$V 22. ...a password, a part, a cut-off one: each a plain sentence" "$([ "$(has "$o" 'error This archive is protected by a password')$(has "$o2" 'error This is one part of an archive in several parts')$(has "$o3" 'error This archive is damaged or cut short')" = 111 ] && echo 1)" "$o|$o2|$o3"
	if [ $ROOT = 1 ]; then
		D=$T/acct; run() { rm -rf $D; mkdir -p $D; cp $A/$1 $D/$1; chown -R $ME $D; chmod 700 $D; printf '%s\n%s\n%s\n' "$D/$1" "$D" "$2" > $T/list; $SH $P extract $T/list 2>&1; }
		o=$(run five.rar flat); ok "$V 23. Extract here (flat) of a RAR: done, each file in the folder, as the desktop user" "$(echo "$o" | tail -1 | grep -qx 'done 4 538' && [ "$(cat "$D/read me.txt")" = first ] && [ -f "$D/MADE UP RACER.cdi" ] && [ "$(find $D -user root | wc -l)" = 0 ] && echo 1)" "$o $(ls -la $D)"
		o=$(run plain.7z beside); ok "$V 24. ...beside, of a 7-Zip: a folder named after it, its own folders inside, the same bytes" "$(echo "$o" | tail -1 | grep -qx 'done 3 300015' && diff -r $T/src $D/plain >/dev/null && echo 1)" "$o $(ls -la $D)"
		o=$(run outside.rar flat); ok "$V 25. ...an entry that points outside: refused before anything is unpacked" "$([ "$(has "$o" 'error This RAR file has an entry that points outside it (../escaped.txt)')" = 1 ] && [ "$(ls -A $D)" = outside.rar ] && echo 1)" "$o $(ls -A $D)"
		o=$(run bad.7z flat); ok "$V 26. ...a failed checksum: damaged, nothing extracted" "$([ "$(has "$o" 'is damaged: 1 file(s) in it fail their checksum (a.txt). Nothing was extracted.')" = 1 ] && [ "$(ls -A $D)" = bad.7z ] && echo 1)" "$o $(ls -A $D)"
		o=$(run liar.rar flat); ok "$V 27. ...a file larger than it says: said, nothing extracted" "$([ "$(has "$o" 'is larger than the archive says')" = 1 ] && [ "$(ls -A $D)" = liar.rar ] && echo 1)" "$o $(ls -A $D)"
		o=$(run pw.7z flat); ok "$V 28. ...a password: said" "$(has "$o" 'error This archive is protected by a password')" "$o"
	else echo "SKIP $V 23-28: dlzip.sh's extraction is rudolfd's (root)"; fi

	# ---- games-import.sh (Emu's Add games)
	G=$T/G-$V; S=$T/gs-$V; rm -rf $T/gtmp; mkdir -p $G $S; cp $A/five.rar $A/four.rar $A/gdi.rar $A/nogame.rar $A/part.rar $A/pw.7z $S/
	head -c 900 /dev/urandom > "$S/tiny game.nes"; (cd $S && 7z a -bso0 nes.7z "tiny game.nes" >/dev/null && rm "tiny game.nes")
	ls $S | sed "s#^#$S/#" > $T/glist; mkdir -p $T/gtmp
	o=$(GAMES_DIR=$G GAMES_TMP=$T/gtmp/u GAMES_TEST_SRC=$S GAMES_UNARC=$U $SH $SYS/root/usr/lib/rudolf/games-import.sh $T/glist 2>&1)
	ok "$V 29. Emu: a game in a RAR 5, in a RAR 4 and in a 7-Zip added, each to its console" "$([ "$(has "$o" 'added DC/MADE UP RACER.cdi')$(has "$o" 'added SNES/game.sfc')$(has "$o" 'added NES/tiny game.nes')" = 111 ] && [ "$(stat -c %s "$G/DC/MADE UP RACER.cdi")" = 520 ] && echo 1)" "$o"
	ok "$V 30. ...a disc as a .gdi with its track, from a RAR: a folder of its own" "$([ "$(has "$o" 'added DC/disc/disc.gdi')" = 1 ] && [ -f $G/DC/disc/track01.bin ] && echo 1)" "$o $(find $G/DC)"
	ok "$V 31. ...no game inside, one part of several, a password: skipped, each saying why" "$([ "$(has "$o" 'skip nogame.rar: no ')$(has "$o" 'skip part.rar: one part of an archive in several parts')$(has "$o" 'skip pw.7z: protected by a password')" = 111 ] && echo "$o" | tail -1 | grep -qx 'done 4 added, 3 skipped' && echo 1)" "$o"
	ok "$V 32. ...nothing left in its temporary folder" "$([ ! -e $T/gtmp/u ] && [ ! -e $T/gtmp/u.names ] && echo 1)" "$(ls -la $T/gtmp)"
}
V=gnu; scripts
if command -v busybox >/dev/null; then
	mkdir -p $T/bb; for a in sh awk sed grep head tail cut tr wc cat stat find sort mktemp df ln rm chmod id mkdir ls basename dirname; do ln -sf "$(command -v busybox)" $T/bb/$a; done
	V=busybox; SH="$T/bb/sh"; export DLZIP_TEST_PATH=$T/bb GAMES_TEST_PATH=$T/bb; scripts
else echo "SKIP busybox: not installed"; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
