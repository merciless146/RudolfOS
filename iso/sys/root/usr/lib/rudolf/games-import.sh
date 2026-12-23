#!/bin/sh
# Emu's game library: copy Game Boy (and Color, Advance), SNES, DS, Nintendo 64, Dreamcast, (1.6.1) Genesis / Mega Drive
# and PlayStation games into /home/rudolf/Games/<GB|SNES|DS|N64|DC|MD|PS1>, unpacking ZIP files and
# (1.6.1) a Dreamcast disc as one file (.cdi, .chd) goes in DC/; one as a .gdi with its track files goes in a folder of
# its own, DC/<name>/, the .gdi and every track it names (from beside it);
# (1.6.1) a PlayStation disc as a .cue goes the same way in PS1/<name>/, with the files it names; a .chd is a Dreamcast
# disc when it says it is a GD-ROM, a PlayStation one otherwise; a .bin is a Genesis game when it says SEGA where its
# header is (a disc's track otherwise, which comes with its .cue); BIOS files (scph*.bin) go in PS1/BIOS;
# skipping games that are already there. Run by rudolfd as a background job.   GPL-2.0-or-later.
# 1.6.4 (docs/plan-1.6.4.md Part 26): NES games (.nes) go in NES/; a Famicom Disk System game (.fds, it needs a BIOS) and the
# games of consoles Emu does not play are skipped saying which console's they are, by their names alone (a ZIP of them too).
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 1): the library is the signed-in account's own ~/Games (bound there by rudolfd), and this
# runs as the account's user, so what it writes is the account's; as root only for the shared library (an account not moved yet).
#   games-import.sh LIST-FILE      (one source path per line, from /media/... or the shared folders)
export PATH=${GAMES_TEST_PATH:+$GAMES_TEST_PATH:}/usr/sbin:/usr/bin:/sbin:/bin
# test hooks (iso/qt/host/gamesimport_t.sh): GAMES_DIR, GAMES_TMP, GAMES_TEST_SRC (one more allowed place), GAMES_TEST_PATH
G=${GAMES_DIR:-/home/rudolf/Games}; L=$1
for s in GB NES SNES DS MD PS1; do mkdir -p $G/$s/Saves $G/$s/States; done; mkdir -p $G/N64 $G/DC $G/PS1/BIOS
# (the shared library's owner, only as root; a file already the desktop user's keeps its change time: rudolfd-games.inc)
own() { [ "$(id -u)" = 0 ] || return 0; chown -R 1000:1000 "$1"; }
[ "$(id -u)" != 0 ] || find $G ! -user 1000 ! -type l -exec chown -h 1000:1000 {} + 2>/dev/null
N=$(grep -c . "$L"); i=0; added=0; skipped=0; T=${GAMES_TMP:-/run/rudolf/games-unzip}; UN=${GAMES_UNARC:-/usr/lib/rudolf/rudolf-unarc}
sys_of() {   # name, file
	case "$(echo "$1" | tr A-Z a-z)" in *.gb|*.gbc|*.gba) echo GB;; *.nes) echo NES;; *.sfc|*.smc) echo SNES;; *.nds) echo DS;; *.z64|*.n64|*.v64) echo N64;; *.cdi) echo DC;;
	*.md|*.gen|*.smd) echo MD;; *.pbp) echo PS1;; scph*.bin|psxonpsp*.bin) echo PS1/BIOS;;
	*.bin) [ "$(dd if="$2" bs=1 skip=256 count=4 2>/dev/null)" = SEGA ] && echo MD;;
	*.chd) chd_kind "$2";; esac; }
# (1.6.4) a known console's game Emu does not play, by its name only: which console's it is
other_of() {
	case "$(printf '%s' "$1" | tr A-Z a-z)" in *.fds) echo "a Famicom Disk System game";; *.sms) echo "a Master System game";;
	*.gg) echo "a Game Gear game";; *.pce) echo "a PC Engine game";; *.a26) echo "an Atari 2600 game";; *.lnx) echo "an Atari Lynx game";;
	*.ws|*.wsc) echo "a WonderSwan game";; *.ngp|*.ngc) echo "a Neo Geo Pocket game";; esac; }
WHAT="Game Boy, NES, SNES, DS, N64, Dreamcast, Genesis or PlayStation game"
# (1.6.1) a CHD's first metadata entry: CHGD for a Dreamcast GD-ROM; CHT2, CHTR, CHCD for a CD. The metadata's place is
# 8 bytes (big-endian) at 0x30 in version 5, at 0x24 in versions 3 and 4
chd_kind() {
	v=$(od -An -tx1 -j12 -N4 "$1" 2>/dev/null | tr -d ' \n'); case "$v" in 00000005) o=48;; 0000000[34]) o=36;; *) return;; esac
	m=$(od -An -tx1 -j$o -N8 "$1" 2>/dev/null | tr -d ' \n'); [ -n "$m" ] || return
	t=$(dd if="$1" bs=1 skip=$((0x$m)) count=4 2>/dev/null)
	case "$t" in CHGD) echo DC;; CHT2|CHTR|CHCD) echo PS1;; esac; }
# (1.6.1) the files a .cue names: FILE "name" BINARY (or WAVE), the name maybe without quotes
cue_tracks() { tr -d '\r' < "$1" | sed -n -e 's/^[[:space:]]*FILE[[:space:]]*"\([^"]*\)".*$/\1/p' -e 's/^[[:space:]]*FILE[[:space:]]*\([^" ][^ ]*\)[[:space:]][[:space:]]*[A-Za-z0-9]*[[:space:]]*$/\1/p'; }
# (1.6.1) the track files a .gdi names: its lines after the first are "N LBA TYPE SIZE FILE OFFSET", FILE maybe in quotes
gdi_tracks() { tail -n +2 "$1" | tr -d '\r' | sed -n 's/^ *[0-9][0-9]* *[0-9][0-9]* *[0-9][0-9]* *[0-9][0-9]* *"\{0,1\}\([^"]*[^" ]\)"\{0,1\} *[0-9-][0-9]* *$/\1/p'; }
place_gdi() {   # the .gdi (or .cue), its name: a folder with it and its tracks
	b=$(basename "$2" | sed 's/\.[^.]*$//'); src=$(dirname "$1")
	case "$(echo "$2" | tr A-Z a-z)" in *.cue) Y=PS1; T0=$(cue_tracks "$1");; *) Y=DC; T0=$(gdi_tracks "$1");; esac; D=$G/$Y/$b
	if [ -f "$D/$2" ] && [ "$(stat -c %s "$D/$2")" = "$(stat -c %s "$1")" ]; then echo "skip $2: already in the library"; skipped=$((skipped+1)); return; fi
	[ -n "$T0" ] || { echo "skip $2: no tracks named in it"; skipped=$((skipped+1)); return; }
	SZ=0; miss=""
	while IFS= read -r t; do case "$t" in */*) miss="$t"; break;; esac; [ -f "$src/$t" ] || { miss="$t"; break; }; SZ=$((SZ + $(stat -c %s "$src/$t"))); done <<EOF
$T0
EOF
	[ -z "$miss" ] || { echo "skip $2: its track $miss is not beside it"; skipped=$((skipped+1)); return; }
	[ "$(df -Pk $G | awk 'NR==2{print $4}')" -gt $(( SZ / 1024 + 102400 )) ] || { echo "skip $2: not enough free space"; skipped=$((skipped+1)); return; }
	rm -rf "$D.part"; mkdir -p "$D.part" && cp "$1" "$D.part/$2" || { rm -rf "$D.part"; echo "skip $2: copy failed"; skipped=$((skipped+1)); return; }
	echo "$T0" | while IFS= read -r t; do cp "$src/$t" "$D.part/$t" || exit 1; done || { rm -rf "$D.part"; echo "skip $2: copy failed"; skipped=$((skipped+1)); return; }
	rm -rf "$D"; mv "$D.part" "$D" && own "$D" && { echo "added $Y/$b/$2"; added=$((added+1)); }
}
place() {   # file, name
	case "$(echo "$2" | tr A-Z a-z)" in *.gdi|*.cue) place_gdi "$1" "$2"; return;; esac
	S=$(sys_of "$2" "$1"); [ -n "$S" ] || { o=$(other_of "$2"); case "$(echo "$2" | tr A-Z a-z)" in *.bin) echo "skip $2: a disc's track (add its .cue)";;
		*) if [ -n "$o" ]; then echo "skip $2: $o: Emu does not play these"; else echo "skip $2: not a $WHAT"; fi;; esac; skipped=$((skipped+1)); return; }
	D=$G/$S/$2; SZ=$(stat -c %s "$1")
	if [ -f "$D" ] && [ "$(stat -c %s "$D")" = "$SZ" ]; then echo "skip $2: already in the library"; skipped=$((skipped+1)); return; fi
	SUM=$(sha256sum "$1" | cut -d' ' -f1)
	for e in $G/$S/*; do [ -f "$e" ] && [ "$(stat -c %s "$e")" = "$SZ" ] && [ "$(sha256sum "$e" | cut -d' ' -f1)" = "$SUM" ] && { echo "skip $2: same game as $(basename "$e")"; skipped=$((skipped+1)); return; }; done
	[ "$(df -Pk $G | awk 'NR==2{print $4}')" -gt $(( SZ / 1024 + 102400 )) ] || { echo "skip $2: not enough free space"; skipped=$((skipped+1)); return; }
	cp "$1" "$D.part" && mv "$D.part" "$D" && own "$D" && { echo "added $S/$2"; added=$((added+1)); } || { rm -f "$D.part"; echo "skip $2: copy failed"; skipped=$((skipped+1)); }
}
while IFS= read -r src || [ -n "$src" ]; do
	[ -n "$src" ] || continue; i=$((i+1)); n=$(basename "$src")
	case "$src" in /media/*|/home/rudolf/Downloads/*|/home/rudolf/Documents/*|"${GAMES_TEST_SRC:-/nonexistent}"/*) ;; *) echo "skip $n: not an allowed place"; continue;; esac
	case "$src" in */../*) continue;; esac
	[ -f "$src" ] || { echo "skip $n: not found"; continue; }
	echo "progress $i $N $n"
	case "$(echo "$n" | tr A-Z a-z)" in
	*.rar|*.7z)
		# 1.6.4 (docs/plan-1.6.4.md Part 29): a RAR or a 7-Zip archive, as a ZIP: listed and unpacked by rudolf-unarc, the confined
		# reader (as root, the shared library's case, it becomes the user unarc first); only the games in it are unpacked
		rm -rf $T $T.names; mkdir -p $T
		[ -x "$UN" ] || { echo "skip $n: this version of Rudolf OS cannot open RAR or 7-Zip archives"; skipped=$((skipped+1)); continue; }
		lst=$("$UN" list "$src" 2>/dev/null); why=$(printf '%s\n' "$lst" | sed -n 's/^unarc \([a-z]*\).*/\1/p' | head -1)
		case "$why" in "") ;; locked) echo "skip $n: protected by a password, which Rudolf OS cannot open";; part) echo "skip $n: one part of an archive in several parts (Emu opens archives that are one file)";;
			*) echo "skip $n: damaged, or not an archive Emu can open";; esac
		[ -z "$why" ] || { rm -rf $T; skipped=$((skipped+1)); continue; }
		names=$(printf '%s\n' "$lst" | sed -n 's/^e [0-9]* //p' | grep -v '/$')
		inner=$(printf '%s\n' "$names" | grep -iE '\.(gb|gbc|gba|nes|sfc|smc|nds|z64|n64|v64|cdi|chd|gdi|md|gen|smd|bin|cue|pbp)$')
		if [ -z "$inner" ]; then o=""; e=""
			while IFS= read -r f; do o=$(other_of "$f"); [ -n "$o" ] && { e=$(printf '%s' "${f##*.}" | tr A-Z a-z); break; }; done <<EOF
$names
EOF
			rm -rf $T; if [ -n "$o" ]; then echo "skip $n: no game Emu plays inside, only $o (.$e): Emu does not play these"; else echo "skip $n: no $WHAT inside"; fi
			skipped=$((skipped+1)); continue; fi
		need=$(printf '%s\n' "$lst" | awk '/^e / {b += $2} END {printf "%.0f", b / 1024 + 102400}')
		[ "$(df -Pk $T | awk 'NR==2{print $4}')" -gt "$need" ] 2>/dev/null || { rm -rf $T; echo "skip $n: not enough free space to unpack it"; skipped=$((skipped+1)); continue; }
		set=""; if echo "$inner" | grep -qiE '\.(gdi|cue)$'; then set=1; ur=$("$UN" extract -j "$src" $T 2>/dev/null | grep -v '^ extracting: ')
		else printf '%s\n' "$inner" > $T.names; ur=$("$UN" extract -j "$src" $T $T.names 2>/dev/null | grep -v '^ extracting: '); rm -f $T.names; fi
		case "$ur" in "rc 0") ;; *) rm -rf $T; case "$ur" in *"crc error"*) echo "skip $n: damaged (a file in it fails its checksum)";; *"unarc locked"*) echo "skip $n: protected by a password, which Rudolf OS cannot open";; *) echo "skip $n: damaged, it could not be unpacked";; esac
			skipped=$((skipped+1)); continue;; esac
		for f in $T/*; do [ -f "$f" ] || continue; case "$(echo "$f" | tr A-Z a-z)" in *.bin|*.raw|*.wav) [ -n "$set" ] && continue;; esac; place "$f" "$(basename "$f")"; done
		rm -rf $T ;;
	*.zip)
		rm -rf $T; mkdir -p $T
		# 1.5.2: the whole name (names with spaces were cut at the first space), and Game Boy games too
		names=$(unzip -l "$src" 2>/dev/null | awk 'NR>3 && $1 ~ /^[0-9]+$/ && NF>=4 {sub(/^ *[0-9]+ +[^ ]+ +[^ ]+ +/, ""); print}')
		inner=$(printf '%s\n' "$names" | grep -iE '\.(gb|gbc|gba|nes|sfc|smc|nds|z64|n64|v64|cdi|chd|gdi|md|gen|smd|bin|cue|pbp)$')
		# (1.6.4) nothing Emu plays: which known console's game is inside, if one is (its name and extension only)
		if [ -z "$inner" ]; then o=""; e=""
			while IFS= read -r f; do o=$(other_of "$f"); [ -n "$o" ] && { e=$(printf '%s' "${f##*.}" | tr A-Z a-z); break; }; done <<EOF
$names
EOF
			rm -rf $T; if [ -n "$o" ]; then echo "skip $n: no game Emu plays inside, only $o (.$e): Emu does not play these"; else echo "skip $n: no $WHAT inside"; fi
			skipped=$((skipped+1)); continue; fi
		# (1.6.1) a .gdi (1.6.1: or .cue) set: everything in the ZIP, for its tracks, which are then not games of their own
		set=""; if echo "$inner" | grep -qiE '\.(gdi|cue)$'; then set=1; unzip -o -j "$src" -d $T >/dev/null 2>&1
		else echo "$inner" | while IFS= read -r f; do unzip -o -j "$src" "$f" -d $T >/dev/null 2>&1; done; fi
		for f in $T/*; do [ -f "$f" ] || continue; case "$(echo "$f" | tr A-Z a-z)" in *.bin|*.raw|*.wav) [ -n "$set" ] && continue;; esac; place "$f" "$(basename "$f")"; done
		rm -rf $T ;;
	*) place "$src" "$n" ;;
	esac
done < "$L"
rm -f "$L" 2>/dev/null
echo "done $added added, $skipped skipped"
