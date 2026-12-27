#!/bin/sh
# 1.6.1 (the owner, 2026-11-20): ZIP files kept on the disk (downloads larger than 1.5 MB, in the account's folder
# /home/rudolf/Downloads/.accounts/<id>/): what is inside them, and Extract here. Run by rudolfd (rudolfd-dlzip.inc).
#   dlzip.sh list ZIP        "entry SIZE NAME" per entry (NAME ends in / for a folder), at most 20000, then "more";
#                            then "total ENTRIES BYTES"; "error ..." when it is not a ZIP; (1.6.3 Part 26, item 6) then "damaged N
#                            NAMES" when N files fail their checksum (tested up to DLZIP_TEST_MAX bytes; the extraction checks the rest)
#   dlzip.sh extract LIST    (rudolfd's job) LIST: line 1 the ZIP, line 2 the folder it is in, line 3 its way (1.6.3 Part 10,
#                            item 1: "flat" -- the account's Downloads folder, as before, or nothing -- or "beside"); for "into"
#                            (1.6.4 Part 5, item 1) line 4 the folder the person chose and line 5 what happens to a name already
#                            there ("replace" or "keep", keep when there is no line). Checks
#                            the free space for the unpacked size first, unpacks it into a fresh hidden folder there
#                            (.unzip-XXXXXX, which dl/home does not list), removes what is not a file or a folder (links), then:
#                            FLAT: moves each file into the account's folder under a free name ("name (2).ext", as rudolfd's
#                            dl_unique), as every reference names a file there; BESIDE: moves the whole unpacked folder into a
#                            free folder named after the ZIP ("game", "game (2)"), as the ZIP's own folders and names are; INTO:
#                            moves each of the ZIP's own top-level names into the folder the person chose, one rename each, a name
#                            already there replaced or given the next free one as they answered. BESIDE and INTO say where with
#                            "dest FOLDER", and which names of it this extraction put there with "top NAME" (the page's antivirus
#                            reads, quarantines and deletes only inside one of those, never in another file of that folder).
#                            Either way: "progress I N NAME" while unpacking, "dir PATH" for
#                            each folder, "file PATH<tab>NAME ON THE DISK<tab>SIZE" for each file (INTO: PATH the name in the
#                            ZIP, so a top-level name given a free name here is still the ZIP's); ends "done FILES BYTES",
#                            "stopped FILES BYTES" (Cancel) or "error MESSAGE". The same lines (but progress) go to OUT.
#                            (1.6.5, track A2 item 11: Extract selected) line 6 "names", then one name of a file in the archive a
#                            line: only those are unpacked (unzip given each as its own pattern, every wildcard escaped; a RAR's or a
#                            7-Zip's through rudolf-unarc's list of names), and whatever else is found unpacked is removed before
#                            anything leaves the hidden folder. A name the archive does not hold refuses the whole request.
#   dlzip.sh cat ZIP NAME LEN (1.6.5, track A2 item 11: a preview) the first LEN bytes (at most 8 MB) of the file NAME in the ZIP on
#                            standard output, as the desktop user; "error ..." and 3 when it is not there, is a folder, the ZIP is
#                            protected by a password, or it is a RAR or a 7-Zip (shown once extracted)
# The ZIP is never read or unpacked as root: as the desktop user (su), with its names given as arguments, never in a
# command line. Entries with ".." or an absolute path refuse the whole ZIP; links are removed, never followed.
# GPL-2.0-or-later.
# test hooks (iso/qt/host/dlzip161_t.sh): DLZIP_TEST_PATH, DLZIP_USER (who unpacks, default rudolf), DLZIP_MARGIN_KB (free
# space kept besides the files, default 100 MB), DLZIP_STOP, DLZIP_OUT
export PATH=${DLZIP_TEST_PATH:+$DLZIP_TEST_PATH:}/usr/sbin:/usr/bin:/sbin:/bin
MAX=20000; TAB=$(printf '\t'); NL='
'
# 1.6.4 (docs/plan-1.6.4.md Part 29): a RAR or a 7-Zip archive is listed and unpacked by rudolf-unarc, the confined reader, in
# unzip's place; told by the file's first bytes (rudolf-unarc kind), never by its name. Everything else here is the ZIP's own.
UNARC=${DLZIP_UNARC:-/usr/lib/rudolf/rudolf-unarc}; KW=ZIP
kind() { k=no; [ -x "$UNARC" ] && k=$("$UNARC" kind "$1" 2>/dev/null); case "$k" in rar|rar-part|7z) ;; *) k=no;; esac; echo "$k"; }
# what rudolf-unarc said in place of a list or of files ("unarc WHY ..."), as a sentence
unarc_why() { case "$1" in
	locked*) echo "This archive is protected by a password. Rudolf OS cannot open those.";;
	part*) echo "This is one part of an archive in several parts. Rudolf OS opens only archives that are one file.";;
	memory*) echo "This archive needs more memory to unpack than Rudolf OS allows for one.";;
	toomany*) echo "This archive holds more than 100,000 files and folders, more than Rudolf OS unpacks.";;
	toobig\ *) echo "A file in this archive (${1#toobig }) is larger than the archive says, so it is not extracted.";;
	outside\ *) echo "This archive has an entry that points outside it (${1#outside }), so it is not extracted.";;
	*) echo "This archive is damaged or cut short, so it is not extracted.";; esac; }
# the entries' lines of unzip -l (Info-ZIP's and BusyBox's: "SIZE DATE TIME NAME"), whole names, as games-import.sh reads them
entries() { case "$(kind "$1")" in rar|rar-part|7z) "$UNARC" list "$1" 2>/dev/null; return;; esac
	{ unzip -l "$1" 2>/dev/null; echo "rc $?"; } | awk '
	$1 ~ /^[0-9]+$/ && $2 ~ /^[0-9][0-9-]*[0-9]$/ && $3 ~ /^[0-9][0-9]*:[0-9][0-9]$/ && NF >= 4 { s = $1; sub(/^ *[0-9]+ +[^ ]+ +[^ ]+ +/, ""); print "e " s " " $0; next }
	/^rc [0-9]+$/ { print }'; }
# (1.6.3 Part 26, item 6) a ZIP's checksums, read with unzip -t: "damaged N NAMES" (the first three, ", " between) when N files
# fail theirs (Info-ZIP names each; BusyBox's stops at the first, so 1) or the archive itself is broken; nothing when it is whole
tested() { { unzip -t "$1" </dev/null 2>&1; echo "rc $?"; } | awk '
	/ bad CRC / { n++; x = $0; sub(/^ *testing: */, "", x); sub(/ +bad CRC .*$/, "", x); if (n <= 3) w = w (w == "" ? "" : ", ") x; next }
	/crc error/ { n++; next }
	/^rc [0-9]+$/ { rc = $2 }
	END { if (n) print "damaged " n " " w; else if (rc == 2 || rc == 3) print "damaged 0" }'; }
# (1.6.5, docs/plan-1.6.4.md track A2 item 10) a ZIP protected by a password: "LOCKED FILES" -- how many of its entries are encrypted
# (bit 0 of each one's flags) and how many files (names not ending in /) it holds -- read from its central directory, ZIP64's too,
# as the desktop user (never as root: list and unpack are its); "0 0" when that cannot be read (the reading goes on as before).
# BusyBox's unzip lists such a ZIP up to its first encrypted file and then stops ("zip flag 1 (encryption) is not supported"), so it
# read as "not a ZIP, or damaged" or as a list cut short; Info-ZIP's listed it whole and failed only when extracting. Neither can
# open one here: it is said at once instead. The bytes come through dd and od (BusyBox has both), one entry's 46 bytes kept at a
# time, so a ZIP of 100,000 entries costs no more memory than one of three; at most 64 MB of directory is read.
zbytes() { dd if="$1" bs=65536 iflag=skip_bytes,count_bytes skip="$2" count="$3" 2>/dev/null | od -An -v -tu1; }
zlocked() { zs=$(stat -c %s "$1" 2>/dev/null) || { echo "0 0"; return; }
	zt=65557; [ "$zs" -lt $zt ] && zt=$zs; [ "$zt" -ge 22 ] || { echo "0 0"; return; }
	# the end record (the last "PK 5 6" with its whole 22 bytes there): where the directory starts and how long it is. Its start
	# is taken as the end record's place less its length, so a ZIP behind other bytes (a self-extracting one) is read rightly too
	zw=$(zbytes "$1" $((zs - zt)) $zt | awk -v base=$((zs - zt)) '
		{ for (i = 1; i <= NF; i++) b[n++] = $i + 0 }
		function u(p, k,   v, j) { v = 0; for (j = k - 1; j >= 0; j--) v = v * 256 + b[p + j]; return v }
		END { for (p = n - 22; p >= 0; p--) if (b[p] == 80 && b[p+1] == 75 && b[p+2] == 5 && b[p+3] == 6) break
			if (p < 0) { print "no"; exit }
			cs = u(p + 12, 4); co = u(p + 16, 4)
			if (cs != 4294967295 && co != 4294967295 && u(p + 10, 2) != 65535) { printf "dir %.0f %.0f\n", base + p - cs, cs; exit }
			# ZIP64: its locator just before, which gives where its own end record is
			if (p < 20 || !(b[p-20] == 80 && b[p-19] == 75 && b[p-18] == 6 && b[p-17] == 7)) { print "no"; exit }
			printf "z64 %.0f %.0f\n", base + p - 20, u(p - 12, 8) }')
	set -- "$1" $zw
	case "$2" in
	dir) zo=$3; zc=$4;;
	z64) # the ZIP64 end record: where the locator says, or just before the locator (behind other bytes)
		zl=$3; zso=$4
		for zp in $((zl - 56)) "$zso"; do
			zw=$(zbytes "$1" "$zp" 56 | awk '{ for (i = 1; i <= NF; i++) b[n++] = $i + 0 }
				function u(p, k,   v, j) { v = 0; for (j = k - 1; j >= 0; j--) v = v * 256 + b[p + j]; return v }
				END { if (n == 56 && b[0] == 80 && b[1] == 75 && b[2] == 6 && b[3] == 6) printf "%.0f %.0f\n", u(40, 8), u(48, 8) }')
			[ -n "$zw" ] && break
		done
		[ -n "$zw" ] || { echo "0 0"; return; }
		# (found just before the locator: the directory ends where that record starts; found where the locator said: as it says)
		set -- "$1" $zw; zc=$2; zo=$((zp - zc)); [ "$zp" = $((zl - 56)) ] || zo=$3;;
	*) echo "0 0"; return;;
	esac
	[ "$zo" -ge 0 ] 2>/dev/null && [ "$zc" -gt 0 ] 2>/dev/null || { echo "0 0"; return; }
	[ "$zc" -le 67108864 ] || zc=67108864
	# each entry: "PK 1 2", its flags at 8, the lengths of its name, extra field and comment at 28, 30 and 32; a folder's name ends in /
	zbytes "$1" "$zo" "$zc" | awk '
		function done1() { if (!k) return; if (lastc != 47) f++; k = 0 }
		{ for (i = 1; i <= NF; i++) { v = $i + 0
			if (sk) { sk--; if (nl) { nl--; lastc = v }; continue }
			h[c++] = v
			if (c == 46) { c = 0
				if (!(h[0] == 80 && h[1] == 75 && h[2] == 1 && h[3] == 2)) { stop = 1; exit }
				done1(); k = 1; lastc = 0
				if (h[8] % 2) l++
				nl = h[28] + h[29] * 256; sk = nl + h[30] + h[31] * 256 + h[32] + h[33] * 256 } } }
		END { done1(); print l + 0, f + 0 }'; }
# the sentence for one: every file, or how many of them
zlocked_say() { zp=""; [ "$1" -lt "$2" ] && zp=" ($1 of its $2 files)"
	echo "This archive is protected by a password$zp. Rudolf OS cannot open password-protected ZIP files yet."; }
as_user() {   # verb args...: this script again as the desktop user (never as root)
	if [ "$(id -u)" = 0 ]; then su -s /bin/sh "${DLZIP_USER:-rudolf}" -c 'PATH=$1; export PATH; shift; exec /bin/sh "$0" "$@"' "$0" "$PATH" "$@" </dev/null
	else /bin/sh "$0" "$@" </dev/null; fi; }
# (1.6.5, track A2 item 11) a name as unzip's own pattern that matches only itself: its wildcards ([ ] * ?) and backslashes escaped,
# and a first "-" (which unzip would take for an option); Info-ZIP's unzip and BusyBox's (fnmatch) read the escapes alike
ZESC='s/[][*?\\]/\\&/g; s/^-/\\-/'; zesc() { printf '%s\n' "$1" | sed "$ZESC"; }
fail() { m=$*; [ "$KW" = ZIP ] || m=$(printf '%s' "$m" | sed "s/ZIP/$KW/g"); echo "error $m"; exit 3; }
case "$1" in
list) [ "$(id -u)" = 0 ] && { as_user list "$2"; exit $?; }
	[ -f "$2" ] || fail "The file is not there any more."
	LK=$(kind "$2")
	# (1.6.5, track A2 item 10) one protected by a password said at once, before its list
	if [ "$LK" = no ]; then set -- "$1" "$2" $(zlocked "$2"); [ "${3:-0}" = 0 ] || fail "$(zlocked_say "$3" "$4")"; fi
	entries "$2" | awk -v max=$MAX '
		/^e / { n++; s = $2; b += s; if (n <= max) { sub(/^e [0-9]+ /, ""); print "entry " s " " $0 } else more = 1; next }
		/^rc / { rc = $2 }
		/^unarc / { why = substr($0, 7) }
		END { if (why != "") { print "unarc " why; exit 4 } if (!n && rc) { print "error This file is not a ZIP archive, or it is damaged."; exit 3 } if (more) print "more"; printf "total %d %.0f\n", n, b }' > "${TMPDIR:-/tmp}/.dlzip-list.$$"; lrc=$?
	why=$(sed -n 's/^unarc //p' "${TMPDIR:-/tmp}/.dlzip-list.$$" | head -1)
	if [ -n "$why" ]; then rm -f "${TMPDIR:-/tmp}/.dlzip-list.$$"; echo "error $(unarc_why "$why")"; exit 3; fi
	cat "${TMPDIR:-/tmp}/.dlzip-list.$$"; rm -f "${TMPDIR:-/tmp}/.dlzip-list.$$"; [ $lrc = 0 ] || exit $lrc
	[ "$LK" = no ] || exit 0   # (a RAR's or a 7-Zip's checksums are tested as it is extracted)
	# (1.6.3 Part 26, item 6) its checksums too, for an archive up to DLZIP_TEST_MAX (128 MB: a second or two, within rudolfd's
	# time for a list); a larger one is tested as it is extracted, which keeps nothing of a damaged one either
	[ "$(stat -c %s "$2" 2>/dev/null || echo 0)" -le "${DLZIP_TEST_MAX:-134217728}" ] && tested "$2"
	exit 0 ;;
cat|catu) # (as root: again as the desktop user, the name behind "n:", since su would take a name beginning with "-" for an option of its own)
	[ "$1" = cat ] && [ "$(id -u)" = 0 ] && { as_user catu "$2" "n:$3" "$4"; exit $?; }
	[ -f "$2" ] || fail "The file is not there any more."
	CZ=$2; CN=$3; CL=$4; [ "$1" = catu ] && CN=${CN#n:}; case "$CL" in ""|*[!0-9]*) CL=1048576;; esac; [ "$CL" -le 8388608 ] || CL=8388608
	case "$CN" in ""|*/) fail "Choose a file in the archive, not a folder.";; esac
	[ "$(kind "$CZ")" = no ] || fail "A file in a RAR or a 7-Zip archive is shown once it is extracted: tick it and choose Extract selected."
	set -- $(zlocked "$CZ"); [ "${1:-0}" = 0 ] || fail "$(zlocked_say "$1" "$2")"
	# the name must be one of the archive's own, whole (never a pattern that reaches others)
	cs=$(entries "$CZ" | CN="$CN" awk '/^e / { s = $2; sub(/^e [0-9]+ /, ""); if ($0 == ENVIRON["CN"]) { print s; f = 1; exit } } END { if (!f) print "none" }')
	[ "$cs" != none ] || fail "That file is not in the archive."
	[ "$cs" = 0 ] || [ "$(unzip -p "$CZ" "$(zesc "$CN")" 2>/dev/null | head -c 1 | wc -c)" -gt 0 ] || fail "That file could not be read from the archive."
	unzip -p "$CZ" "$(zesc "$CN")" 2>/dev/null | head -c "$CL"
	exit 0 ;;
extract)
	[ "$(id -u)" = 0 ] || fail "This is rudolfd's."
	L=$2; [ -f "$L" ] && [ ! -L "$L" ] || fail "No request."
	Z=$(sed -n 1p "$L"); D=$(sed -n 2p "$L"); M=$(sed -n 3p "$L"); I=$(sed -n 4p "$L"); S=$(sed -n 5p "$L"); [ -n "$M" ] || M=flat
	case "$M" in beside|into) ;; *) I=""; S="";; esac
	# (1.6.5, track A2 item 11) the names chosen (Extract selected): a file of their own that the desktop user may read, removed at the end
	NF=""; if [ "$(sed -n 6p "$L")" = names ]; then
		NF=$(mktemp "${TMPDIR:-/tmp}/.dlzip-names.XXXXXX") || { rm -f "$L"; fail "The names chosen could not be kept."; }
		trap 'rm -f "$NF"' EXIT; sed -n '7,$p' "$L" | grep -v '^$' > "$NF"; chmod 600 "$NF"; chown "${DLZIP_USER:-rudolf}" "$NF" 2>/dev/null
		[ -s "$NF" ] || { rm -f "$L"; fail "No file was chosen."; }
	fi
	rm -f "$L"
	OUT=${DLZIP_OUT:-/run/rudolf/dlzip.files}; STOP=${DLZIP_STOP:-/run/rudolf/dlzip.stop}
	rm -f "$OUT"; (umask 077; : > "$OUT")
	NZ="The ZIP is not in that folder."; [ "$M" = flat ] && NZ="The ZIP is not in the account's folder."
	case "$Z" in "$D"/*) ;; *) echo "error $NZ" | tee -a "$OUT"; exit 3;; esac
	case "${Z#"$D"/}" in */*|.*|"") echo "error $NZ" | tee -a "$OUT"; exit 3;; esac
	{ [ -d "$D" ] && [ ! -L "$D" ] && [ -f "$Z" ] && [ ! -L "$Z" ]; } || { echo "error The ZIP is not there any more." | tee -a "$OUT"; exit 3; }
	# the desktop user's lines, each kept in OUT too (but progress, which only the window shows)
	{ as_user unpack "$Z" "$D" "$STOP" "$M" "$I" "$S" "$NF"; echo "rc $?"; } | while IFS= read -r l; do
		case "$l" in "rc "*) exit "${l#rc }";; esac
		printf '%s\n' "$l"
		case "$l" in progress\ *) ;; *) printf '%s\n' "$l" >> "$OUT";; esac
	done
	exit $? ;;
unpack) ;;
*) echo "usage: dlzip.sh list ZIP | cat ZIP NAME LEN | extract LIST"; exit 2;;
esac

# ---- as the desktop user: unpack ZIP into a hidden folder in DIR, then move each file flat into DIR
[ "$(id -u)" = 0 ] && fail "Not as root."
Z=$2; D=$3; STOP=$4; M=${5:-flat}; I=${6:-}; S=${7:-}; NF=${8:-}; umask 077
[ -z "$NF" ] || [ -r "$NF" ] || fail "The names chosen could not be read."
FOLD="The account's folder"; [ "$M" = beside ] && FOLD="The ZIP's folder"; [ "$M" = into ] && FOLD="The folder you chose"
case "$S" in replace|keep) ;; *) S=keep;; esac
if [ "$M" = into ]; then
	[ -n "$I" ] && [ -d "$I" ] && [ ! -L "$I" ] || fail "The folder you chose is not there any more."
	[ -w "$I" ] || fail "That folder cannot be written."
fi
[ -f "$Z" ] || fail "The ZIP is not there any more."
K=$(kind "$Z"); case "$K" in rar|rar-part) KW="RAR file";; 7z) KW="7-Zip file";; esac
# (1.6.5, track A2 item 10) one protected by a password: said, nothing unpacked (unzip failed on it, or stopped part-way)
if [ "$K" = no ]; then zk=$(zlocked "$Z"); case "$zk" in "0 "*|"") ;; *) fail "$(zlocked_say $zk)";; esac; fi
U=""; trap '[ -n "$U" ] && rm -rf "$U" "$U.paths" "$U.out" "$U.st" "$U.bad" "$U.pat" "$U".tops-* "$U".roots-* 2>/dev/null' EXIT; trap 'exit 5' INT TERM HUP
W=$(mktemp "$D/.unzip-list-XXXXXX") || fail "$FOLD cannot be written."
entries "$Z" > "$W"
why=$(sed -n 's/^unarc //p' "$W" | head -1); [ -z "$why" ] || { rm -f "$W"; fail "$(unarc_why "$why")"; }
rc=$(sed -n 's/^rc //p' "$W" | head -1); N=$(awk '/^e / && !/\/$/ {n++} END {print n+0}' "$W")
if [ "$N" = 0 ] && ! grep -q '^e ' "$W"; then rm -f "$W"; [ "$rc" = 0 ] && fail "The ZIP is empty." || fail "This file is not a ZIP archive, or it is damaged."; fi
# an entry with ".." or an absolute path (also as Windows writes them) refuses the whole ZIP: it was made to write elsewhere
bad=$(sed -n 's/^e [0-9]* //p' "$W" | grep -E -m1 '(^|[/\\])\.\.([/\\]|$)|^[/\\]|^[A-Za-z]:')
[ -z "$bad" ] || { rm -f "$W"; fail "This ZIP has an entry that points outside it ($bad), so it is not extracted."; }
# (1.6.5, track A2 item 11) Extract selected: only the files chosen are counted, and each must be one of the archive's own files
if [ -n "$NF" ]; then
	awk 'NR == FNR { w[$0] = 1; next } /^e / { n = $0; sub(/^e [0-9]+ /, "", n); if ((n in w) && n !~ /\/$/) { if (!(n in z) || $2 + 0 > z[n]) z[n] = $2 + 0 } }
		END { k = 0; for (x in z) printf "e %.0f %s\n", z[x], x; for (x in w) if (!(x in z)) k++; print "missing " k }' "$NF" "$W" > "$W.sel"
	miss=$(sed -n 's/^missing //p' "$W.sel")
	[ "${miss:-1}" = 0 ] || { rm -f "$W" "$W.sel"; fail "$miss of the files chosen are not files of this ZIP: nothing was extracted."; }
	sed -n '/^e /p' "$W.sel" > "$W"; rm -f "$W.sel"; N=$(awk 'END {print NR}' "$W")
fi
BYTES=$(awk '/^e / {b += $2} END {printf "%.0f", b}' "$W"); BIG=$(awk '/^e / && $2 > m {m = $2} END {printf "%.0f", m}' "$W"); rm -f "$W"
# the free space for the unpacked size first (and room to spare: DLZIP_MARGIN_KB)
FD=$D; [ "$M" = into ] && FD=$I
FREE=$(df -Pk "$FD" 2>/dev/null | awk 'NR==2 {print $4}')
NEED=$(( BYTES / 1024 + 1 + ${DLZIP_MARGIN_KB:-102400} ))
[ -n "$FREE" ] && [ "$FREE" -ge "$NEED" ] 2>/dev/null || fail "Not enough free space: the files inside need $(( BYTES / 1048576 + 1 )) MB, and the disk has $(( ${FREE:-0} / 1024 )) MB free."
U=$(mktemp -d "$FD/.unzip-XXXXXX") || fail "$FOLD cannot be written."
RU=$(cd "$U" && pwd -P)
# (1.6.5, track A2 item 11) the names chosen, each its own escaped pattern, 200 to one unzip (no list of names on a command line grows
# past what one may hold); the worst of their ends is the end
zsel() { zr=0; zk=0; set --
	while IFS= read -r zn; do set -- "$@" "$zn"; zk=$((zk+1))
		if [ $zk -ge 200 ]; then unzip -o "$Z" "$@" -d "$U" </dev/null; zx=$?; [ $zx -le $zr ] || zr=$zx; set --; zk=0
			{ [ $zx -ge 128 ] || [ -e "$STOP" ] || [ -e "$U.st" ]; } && return $zr; fi
	done < "$U.pat"
	if [ $zk -gt 0 ]; then unzip -o "$Z" "$@" -d "$U" </dev/null; zx=$?; [ $zx -le $zr ] || zr=$zx; fi
	return $zr; }
# no file unzip writes may grow larger than the largest the ZIP says it holds (a ZIP that lies about its sizes stops there)
LIM=$(( BIG / 512 + 2 ))
echo "total $N $BYTES"
# unpack, a progress line for each file. A path unzip names outside the folder stops it (it never should: ".." and absolute
# paths were refused above, and both unzips make links last)
rm -f "$U.st"; [ -z "$NF" ] || sed "$ZESC" "$NF" > "$U.pat" || fail "The names chosen could not be read."   # (before the limit on what unzip may write)
{ cd "$U" && (ulimit -f $LIM 2>/dev/null; [ "$K" = no ] || exec "$UNARC" extract "$Z" "$U" ${NF:+"$NF"}; [ -z "$NF" ] || { zsel; exit $?; }; exec unzip -o "$Z" -d "$U") 2>&1; echo "rc $?"; } | { i=0; while IFS= read -r l; do
	case "$l" in
	*"inflating: "*|*"extracting: "*)
		f=${l#*ing: }; f=${f%"${f##*[! ]}"}
		# (1.6.3 Part 26, item 6) Info-ZIP says a file's checksum failed on its own line: kept, the line's tail taken off
		case "$f" in *" bad CRC "*) f=${f%% bad CRC *}; f=${f%"${f##*[! ]}"}; bc=1;; *) bc=0;; esac
		f=${f#"$RU"/}; f=${f#"$U"/}; f=${f#./}
		[ $bc = 1 ] && printf '%s\n' "$f" >> "$U.bad"; last=$f
		case "$f" in /*|../*|*/../*|..) echo "outside $f" > "$U.st"; exit 4;; esac
		printf '%s\n' "$f" >> "$U.paths"; i=$((i+1)); echo "progress $i $N $f"
		[ -e "$STOP" ] && { echo stopped > "$U.st"; exit 5; } ;;
	"unarc "*) [ "$K" = no ] || echo "$l" > "$U.st";;
	*"crc error"*) printf '%s\n' "${last:-?}" >> "$U.bad";;   # (BusyBox's, after the file it was writing; it stops there)
	"rc "*) exit "${l#rc }";; esac
done; }; urc=$?
st=$(cat "$U.st" 2>/dev/null)
# (1.6.3 Part 26, item 6) a damaged archive is named as damaged, and nothing of it is kept: it was unpacked into the hidden folder
# only, which goes with it (BusyBox's unzip ends with 1 then, which was taken for a warning, and the files before it were kept)
if [ -s "$U.bad" ]; then
	nb=$(wc -l < "$U.bad"); w=$(head -3 "$U.bad" | awk '{ printf "%s%s", (NR > 1 ? ", " : ""), $0 }')
	[ "$nb" -gt 3 ] && w="$w, ..."
	fail "This ZIP is damaged: $nb file(s) in it fail their checksum ($w). Nothing was extracted."
fi
case "$st" in unarc\ *) fail "$(unarc_why "${st#unarc }")";; esac
[ "$K" = no ] || [ "$urc" = 0 ] || fail "This ZIP could not be unpacked: it may be damaged."
case "$st" in outside\ *) fail "unzip wrote ${st#outside } outside the folder: the ZIP is not extracted.";; stopped) echo "stopped 0 0"; exit 0;; esac
[ "$urc" -le 1 ] 2>/dev/null || fail "The ZIP could not be unpacked (unzip stopped with $urc): it may be damaged, protected by a password, or a file in it larger than it says."
# links (and anything else that is not a file or a folder) are removed, never followed; a file unzip wrote through a link that was
# there while it unpacked would be outside the folder: refused
chmod -R u+rwX "$U" 2>/dev/null
k=$(find "$U" ! -type f ! -type d | wc -l)
if [ "$k" != 0 ]; then
	find "$U" -type l > "$U.out"
	while IFS= read -r lk; do r=${lk#"$U"/}
		awk -v p="$r/" 'index($0, p) == 1 {f = 1} END {exit !f}' "$U.paths" 2>/dev/null && fail "A file in the ZIP was written through a link in it ($r): the ZIP is not extracted."
	done < "$U.out"
	find "$U" ! -type f ! -type d -exec rm -f {} \;
	echo "removed $k links or special files (only files and folders are extracted)"
fi
# names the lines cannot carry (a new line or a tab in them) are left out, said so with how many ("left N", 1.6.3 Part 26, item 2:
# the window's summary counts them)
k=$(find "$U" -mindepth 1 \( -name "*$NL*" -o -name "*$TAB*" \) -prune -exec rm -rf {} \; -exec echo x \; | wc -l)
[ "$k" = 0 ] || echo "left $k names with a new line or a tab in them"
# (1.6.5, track A2 item 11) Extract selected: whatever was unpacked that is not one of the files chosen is removed here, in the hidden
# folder, before anything leaves it (a pattern that reached another file, a reader that unpacked more); then the folders left empty.
# No name holds a new line here any more (just above), so each line is one whole path, and only one inside the hidden folder is removed
if [ -n "$NF" ]; then
	find "$U" -type f | UP="$U/" awk 'NR == FNR { w[$0] = 1; next } { u = ENVIRON["UP"]; if (index($0, u) != 1) next; if (!((substr($0, length(u) + 1)) in w)) print }' "$NF" - |
		while IFS= read -r f; do case "$f" in "$U"/*) rm -f "$f";; esac; done
	find "$U" -mindepth 1 -depth -type d -exec rmdir {} \; 2>/dev/null
	k=$(find "$U" -type f | wc -l); [ "$k" -gt 0 ] || fail "None of the files chosen could be extracted."
	k=$((N - k)); [ "$k" -le 0 ] || echo "left $k of the files chosen that could not be extracted"
fi
if [ "$M" = beside ] || [ "$M" = into ]; then
	chmod -R go= "$U" 2>/dev/null
	rm -f "$U.paths" "$U.out" "$U.st" "$U.pat"
	if [ "$M" = beside ]; then
		# the folder beside the ZIP, named after it: one rename, so nothing of it is there half-written
		bn=${Z##*/}; case "$bn" in *.[Zz][Ii][Pp]|*.[Rr][Aa][Rr]|*.7[Zz]) bn=${bn%.*};; esac
		case "$bn" in ""|.*) bn=unzipped;; esac
		to=$bn; k=2
		while [ -e "$D/$to" ] || [ -L "$D/$to" ]; do [ $k -lt 10000 ] || fail "There is no free name beside the ZIP for its folder."; to="$bn ($k)"; k=$((k+1)); done
		mv "$U" "$D/$to" || fail "The folder could not be put beside the ZIP."
		U=""; L=$D/$to
	else
		# into the folder the person chose: each of the ZIP's own top-level names, one rename each. A name already there is
		# replaced (the older one removed first) or given the next free one, as they answered. Nothing of the tree is copied.
		L=$I; T=$(mktemp "$U.tops-XXXXXX") || fail "$FOLD cannot be written."
		R=$(mktemp "$U.roots-XXXXXX") || fail "$FOLD cannot be written."
		find "$U" -mindepth 1 -maxdepth 1 > "$T"
		put=0
		while IFS= read -r e; do
			b=${e##*/}; to=$b; k=2
			# the next free name before the extension, as the flat move's ("readme (2).txt"), never after it
			case "$b" in ?*.*) st=${b%.*}; ex=.${b##*.};; *) st=$b; ex="";; esac
			if [ -e "$L/$to" ] || [ -L "$L/$to" ]; then
				if [ "$S" = replace ]; then
					rm -rf "$L/$to" || fail "$b could not be replaced."
				else
					while [ -e "$L/$to" ] || [ -L "$L/$to" ]; do
						[ $k -lt 10000 ] || fail "There is no free name for $b in that folder."
						to="$st ($k)$ex"; k=$((k+1))
					done
				fi
			fi
			mv "$e" "$L/$to" || fail "$b could not be put in that folder."
			echo "top $to"; printf '%s\t%s\n' "$b" "$to" >> "$R"; put=$((put+1))
		done < "$T"
		rm -rf "$U" "$U.pat" "$T"; U=""
		[ "$put" -gt 0 ] || fail "The ZIP holds nothing to put in that folder."
	fi
	echo "dest $L"
	if [ "$M" = beside ]; then
		find "$L" -mindepth 1 -maxdepth 1 | while IFS= read -r e; do echo "top ${e##*/}"; done
		find "$L" -mindepth 1 -type d | sort | while IFS= read -r d; do echo "dir ${d#"$L"/}"; done
	else
		# only what this extraction put there -- the names it moved in and what is under them, never what the folder already held
		while IFS="$TAB" read -r zt dt; do [ -d "$L/$dt" ] && find "$L/$dt" -type d; done < "$R" | sort | while IFS= read -r d; do echo "dir ${d#"$L"/}"; done
	fi
	W=$(mktemp "$D/.unzip-files-XXXXXX") || fail "$FOLD cannot be written."
	if [ "$M" = beside ]; then
		find "$L" -type f -exec stat -c '%s %n' {} + > "$W"
	else
		# the name in the ZIP first (what the page reads as the file in it, as the antivirus names it), then the name on the disk:
		# a top-level name given the next free one changes only there
		while IFS="$TAB" read -r zt dt; do d=$L/$dt
			if [ -f "$d" ]; then printf '%s\t%s\t%s\n' "$(stat -c %s "$d")" "$zt" "$dt"
			elif [ -d "$d" ]; then find "$d" -type f | while IFS= read -r f; do r=${f#"$L/"}; printf '%s\t%s\t%s\n' "$(stat -c %s "$f")" "$zt/${r#"$dt"/}" "$r"; done; fi
		done < "$R" > "$W"
	fi
	n=0; nb=0
	if [ "$M" = beside ]; then
		while IFS= read -r l; do
			s=${l%% *}; f=${l#* }; r=${f#"$L"/}
			n=$((n+1)); nb=$((nb+s))
			printf 'file %s\t%s\t%s\n' "$r" "$r" "$s"
		done < "$W"
	else
		while IFS="$TAB" read -r s zr dr; do
			n=$((n+1)); nb=$((nb+s))
			printf 'file %s\t%s\t%s\n' "$zr" "$dr" "$s"
		done < "$W"
	fi
	rm -f "$W" ${R:+"$R"}
	echo "done $n $nb"
	exit 0
fi
find "$U" -mindepth 1 -type d | sort | while IFS= read -r d; do echo "dir ${d#"$U"/}"; done
# each file moved FLAT into the account's folder, under a free name: a second name (ln), which never overwrites, so a name taken
# meanwhile goes on to the next one; the hidden folder, removed at the end, takes the first names with it
chmod -R go= "$U" 2>/dev/null
n=0; b=0
find "$U" -type f -exec stat -c '%s %n' {} + > "$U.out"
fits() { [ ${#1} -le 63 ] || [ "$(printf %s "$1" | wc -c)" -le 255 ]; }   # (63 letters of 4 bytes at most: no need to count)
while IFS= read -r l; do
	[ -e "$STOP" ] && { echo "stopped $n $b"; exit 0; }
	s=${l%% *}; f=${l#* }; r=${f#"$U"/}; nm=${f##*/}; case "$nm" in .*) nm="_$nm";; esac
	# (1.6.3 Part 26, item 2) the name kept as it is, however long: cut only where the file system refuses it (255 bytes, with
	# the free name's " (2)"), and then to "file" with its extension, as before
	case "$nm" in ?*.*) stem=${nm%.*}; ext=.${nm##*.};; *) stem=$nm; ext="";; esac
	[ ${#ext} -le 16 ] || { stem=$nm; ext=""; }
	to=$nm; k=2; fits "$to" || to="file$ext"
	until ln "$f" "$D/$to" 2>/dev/null; do [ $k -lt 10000 ] || { to=""; break; }; to="$stem ($k)$ext"; fits "$to" || to="file ($k)$ext"; k=$((k+1)); done
	[ -n "$to" ] || { echo "skip $r: no free name"; continue; }
	n=$((n+1)); b=$((b+s))
	printf 'file %s\t%s\t%s\n' "$r" "$to" "$s"
done < "$U.out"
rm -rf "$U" "$U.paths" "$U.out" "$U.st" "$U.pat"; U=""
echo "done $n $b"
