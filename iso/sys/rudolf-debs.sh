# 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): Rudolf OS's packages of Debian packages (rpk's kind "debs": the Library's
# rudolf-wine) given to Debian's apt. Run inside Debian as Debian's root by rudolf-debian (debs_sync); its text is in
# rudolf-debs.h, made from this file by iso/systools/mkdebsh.py (edit this file, then run it; debs164_t.sh checks they match).
#   state            "have NAME VERSION" for each package given, "return NAME" for each still to be given back
#   add NAME [main]  fd 3: the folder rpk debs-export filled (its .deb files, .debs, .main, .version). Each .deb is checked
#                    (a package NAME lists, a +rudolf version, amd64, i386 or all, nothing a package list would misread),
#                    then they are a local package source (/var/lib/rudolf-debs/NAME) pinned above Debian's own for those
#                    packages only, and the ones installed now are taken from it; "main": the first time, with none of
#                    them installed, its main packages are installed
#   return NAME      the source and its pin removed, then Debian's own versions of what is installed from it put back; what
#                    cannot be got now (no network) is kept in .return-NAME and tried again at the next sync
set -u
L=/var/lib/rudolf-debs; E=/etc/apt; C=${1:-}; N=${2:-}
say() { echo "debs $*"; }
case "$C" in state) ;; *) case "$N" in ''|*[!a-z0-9_-]*) say "refused: not a package name"; exit 2;; esac;; esac
# the installed ones of a list of names: "BINARY-PACKAGE VERSION" lines
inst() { for p in $1; do dpkg-query -W -f='${binary:Package} ${Version} ${db:Status-Status}\n' "$p" 2>/dev/null; done | awk '$3 == "installed" {print $1, $2}'; }
case "$C" in
state)
	for d in "$L"/*/; do [ -f "$d.version" ] || continue; d=${d%/}; echo "have ${d##*/} $(head -n1 "$d/.version")"; done
	for r in "$L"/.return-*; do [ -f "$r" ] && echo "return ${r##*/.return-}"; done
	exit 0;;
add)
	S=/proc/self/fd/3
	[ -d "$S" ] && [ -f "$S/.debs" ] && [ -f "$S/.version" ] || { say "refused: nothing was handed over"; exit 2; }
	case "$(cat /etc/debian_version 2>/dev/null)" in 13*|trixie*) ;; *) say "refused: $N was built for Debian 13, and this Debian is $(cat /etc/debian_version 2>/dev/null)"; exit 2;; esac
	A=" $(head -n1 "$S/.debs") "; M=$(head -n1 "$S/.main" 2>/dev/null); V=$(head -n1 "$S/.version")
	mkdir -p "$L" && chmod 755 "$L" || exit 1
	T="$L/.new-$N"; rm -rf "$T"; mkdir "$T" || exit 1
	bad() { rm -rf "$T"; say "refused: $*"; exit 2; }
	k=0
	for f in "$S"/*.deb; do
		[ -f "$f" ] || continue; b=${f##*/}
		case "$b" in .*|*[!A-Za-z0-9._+~-]*) bad "a file name Rudolf OS does not take ($b)";; esac
		cp "$f" "$T/$b" || bad "$b could not be copied (is the disk full?)"
		c=$(dpkg-deb -f "$T/$b") || bad "$b is not a Debian package"
		p=$(dpkg-deb -f "$T/$b" Package); v=$(dpkg-deb -f "$T/$b" Version); a=$(dpkg-deb -f "$T/$b" Architecture)
		case "$A" in *" $p "*) ;; *) bad "$b is the package $p, which $N does not list";; esac
		case "$v" in *+rudolf[0-9]*) ;; *) bad "$b ($p $v) is not one of Rudolf OS's builds (+rudolf)";; esac
		case "$a" in amd64|i386|all) ;; *) bad "$b is for $a";; esac
		printf '%s\n' "$c" | grep -qiE '^(Filename|Size|MD5sum|SHA1|SHA256|SHA512):|^$' && bad "$b's own information has a line a package list would misread"
		{ printf '%s\n' "$c"; echo "Filename: ./$b"; echo "Size: $(stat -c %s "$T/$b")"; echo "SHA256: $(sha256sum "$T/$b" | cut -d' ' -f1)"; echo; } >> "$T/Packages"
		k=$((k+1))
	done
	[ $k -gt 0 ] || bad "$N holds no Debian packages"
	# (with the list's hash: apt takes a changed list only from a Release that names it)
	printf 'Origin: Rudolf OS\nLabel: %s\nSuite: rudolf\nCodename: rudolf\nDate: %s\nDescription: %s %s, from the Rudolf OS Library\nSHA256:\n %s %s Packages\n' "$N" "$(LC_ALL=C date -u '+%a, %d %b %Y %H:%M:%S UTC')" "$N" "$V" "$(sha256sum "$T/Packages" | cut -d' ' -f1)" "$(stat -c %s "$T/Packages")" > "$T/Release"
	printf '%s\n' "$V" > "$T/.version"; printf '%s\n' "$A" > "$T/.debs"
	F=1; [ -d "$L/$N" ] && F=0
	rm -rf "$L/.old-$N"; if [ $F = 0 ]; then mv "$L/$N" "$L/.old-$N" || bad "it could not be put in place"; fi
	mv "$T" "$L/$N" || bad "it could not be put in place"
	rm -rf "$L/.old-$N" "$L/.return-$N"; chmod -R a+rX "$L/$N"
	printf 'Types: deb\nURIs: file:%s/%s\nSuites: ./\nTrusted: yes\n' "$L" "$N" > "$E/sources.list.d/rudolf-$N.sources"
	printf 'Explanation: Rudolf OS: %s from the Rudolf OS Library, taken before Debian'"'"'s own (removed with it)\nPackage: %s\nPin: release o=Rudolf OS,l=%s\nPin-Priority: 1001\n' "$N" "$(echo $A)" "$N" > "$E/preferences.d/rudolf-$N"
	say "step Giving $N $V to Debian"
	apt-get update -q || say "note: Debian's own package lists could not all be fetched (no network?); $N's are in place"
	I=$(inst "$A" | cut -d' ' -f1); r=0
	if [ -n "$I" ]; then apt-get install -y -q --allow-downgrades -o Dpkg::Options::=--force-confold $I || r=1
	elif [ $F = 1 ] && [ -n "$M" ] && [ "${3:-}" = main ]; then
		case " $M " in *:i386*) dpkg --add-architecture i386 && apt-get update -q;; esac
		say "step Installing $M"; apt-get install -y -q --install-recommends $M || r=1
	fi
	U=$(inst "$A" | awk '$2 ~ /\+rudolf[0-9]/ {print $1 " " $2}' | tr '\n' ',')
	O=$(inst "$A" | awk '$2 !~ /\+rudolf[0-9]/ {print $1 " " $2}' | tr '\n' ',')
	[ -n "$O" ] && { say "note: still Debian's own: ${O%,}"; r=1; }
	if [ -n "$U" ]; then say "in use $N $V: ${U%,}"; else say "ready $N $V: Debian takes it when any of these is installed:$(echo "$A" | sed 's/  */ /g; s/ $//')"; fi
	apt-get clean
	exit $r;;
return)
	P=$(head -n1 "$L/$N/.debs" 2>/dev/null || head -n1 "$L/.return-$N" 2>/dev/null)
	rm -f "$E/sources.list.d/rudolf-$N.sources" "$E/preferences.d/rudolf-$N"
	[ -n "$P" ] || { rm -rf "$L/$N" "$L/.return-$N"; exit 0; }
	mkdir -p "$L" && printf '%s\n' "$P" > "$L/.return-$N" || exit 1
	rm -rf "$L/$N"
	say "step Giving Debian its own packages back"
	apt-get update -q || say "note: Debian's own package lists could not all be fetched (no network?)"
	B=""; X=""
	for b in $(inst "$P" | awk '$2 ~ /\+rudolf[0-9]/ {print $1}'); do
		# (Debian's candidate now that the source is gone: its newest, or what the person's own pins choose)
		v=$(apt-cache policy "$b" | awk '$1 == "Candidate:" {print $2; exit}')
		case "$v" in ''|'(none)'|*+rudolf[0-9]*) X="$X $b";; *) B="$B $b=$v";; esac
	done
	[ -z "$B" ] || apt-get install -y -q --allow-downgrades -o Dpkg::Options::=--force-confold $B || say "note: Debian's own could not all be installed now"
	K=$(inst "$P" | awk '$2 ~ /\+rudolf[0-9]/ {print $1}' | tr '\n' ' ')
	apt-get clean
	if [ -z "$K" ]; then rm -f "$L/.return-$N"; say "returned $N: Debian's own packages are back"; exit 0; fi
	say "kept $N: ${K% } stay Rudolf OS's until Debian's own can be got (tried again at Debian's next update)"; exit 1;;
esac
say "refused: state, add or return"; exit 2
