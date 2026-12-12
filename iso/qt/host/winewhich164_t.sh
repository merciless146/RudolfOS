#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 5): which Wine is in use in Rudolf OS's Debian, and Rudolf OS's fixes in it, as
# rudolf-debian's status says them (rudolf-winewhich.h, built here alone with a stand-in Debian root and a stand-in /pkg):
# Debian's Wine and Rudolf OS's (a "+rudolf" version) told apart from dpkg's own record (libwine first, then wine64, then
# wine; removed packages and long description lines not misread); the record read with its links kept inside Debian's root
# (a link to a file of Rudolf OS's is not followed out; a FIFO does not block); the installed Library package of Debian
# packages that holds Wine named with its version and its fixes' lines (source/series), a link in its image not followed, a
# package of another kind or one without Wine ignored; then rudolf-debian's own status wired to it.   sh winewhich164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); S=$HERE/../../sys
W=$(mktemp -d /var/tmp/winewhich164.XXXXXX); P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1 - $3"; fi; }
trap 'rm -rf "$W"' EXIT
cat > $W/h.c <<X
#include "$S/rudolf-winewhich.h"
int main(int c, char **v) { if (c != 3) return 2; ww_status(stdout, strcmp(v[1], "-") ? v[1] : NULL, v[2]); return 0; }
X
gcc -O2 -Wall -Wextra -Werror -o $W/h $W/h.c 2>$W/cc; ok "0. rudolf-winewhich.h builds alone, with no warning" "$([ -x $W/h ] && echo 1)" "$(cat $W/cc)"
[ -x $W/h ] || { echo "$P passed, $F failed"; exit 1; }
R=$W/root; M=$W/pkg; mkdir -p $R/var/lib/dpkg $M
st() { printf '%s\n' "$@" > $R/var/lib/dpkg/status; }
run() { $W/h "${1:-$R}" "${2:-$M}"; }
LONG=$(head -c 3000 /dev/zero | tr '\0' 'x')

# 1. Debian's own Wine
st 'Package: wine' 'Status: install ok installed' 'Architecture: all' 'Version: 10.0~repack-6' '' \
   'Package: wine64' 'Status: install ok installed' 'Version: 10.0~repack-6' "Description: Windows API $LONG" " Package: libwine" '' \
   'Package: libwine' 'Status: install ok installed' 'Architecture: amd64' 'Version: 10.0~repack-6' ''
o=$(run); ok "1. Debian's own Wine: its version, from Debian" "$(echo "$o" | grep -qx 'winever=10.0~repack-6' && echo "$o" | grep -qx 'winefrom=debian' && echo 1)" "$o"
ok "1b. no Library package: nothing named" "$(echo "$o" | grep -q '^rw' || echo 1)" "$o"

# 2. Rudolf OS's Wine: libwine's version decides (wine's metapackage may lag, a removed libwine does not count)
st 'Package: wine' 'Status: install ok installed' 'Version: 10.0~repack-6' '' \
   'Package: libwine' 'Status: install ok installed' 'Architecture: amd64' 'Version: 10.0~repack-6+rudolf1' '' \
   'Package: libwine' 'Status: install ok installed' 'Architecture: i386' 'Version: 10.0~repack-6+rudolf1' ''
o=$(run); ok "2. Rudolf OS's Wine (libwine +rudolf1): winefrom=rudolf" "$(echo "$o" | grep -qx 'winever=10.0~repack-6+rudolf1' && echo "$o" | grep -qx 'winefrom=rudolf' && echo 1)" "$o"
st 'Package: libwine' 'Status: deinstall ok config-files' 'Version: 10.0~repack-6+rudolf1' '' 'Package: wine64' 'Status: hold ok installed' 'Version: 9.0~repack-4' ''
o=$(run); ok "2b. a removed libwine (config files only) is not the Wine in use: wine64's" "$(echo "$o" | grep -qx 'winever=9.0~repack-4' && echo "$o" | grep -qx 'winefrom=debian' && echo 1)" "$o"
st 'Package: winetricks' 'Status: install ok installed' 'Version: 20240105-1' '' 'Package: libwine-dev' 'Status: install ok installed' 'Version: 10.0~repack-6+rudolf1' ''
o=$(run); ok "2c. no Wine installed (only packages whose names start alike): nothing said" "$(echo "$o" | grep -q '^wine' || echo 1)" "$o"
st 'Package: libwine' 'Status: install ok installed' 'Version: 10.0;rm -rf /' ''
o=$(run); ok "2d. a version dpkg would never write is not passed on" "$(echo "$o" | grep -q '^wine' || echo 1)" "$o"

# 3. the record read inside Debian's root only
echo 'Package: libwine
Status: install ok installed
Version: 1.0+rudolf9
' > $W/outside
rm -f $R/var/lib/dpkg/status; ln -s $W/outside $R/var/lib/dpkg/status
o=$(run); ok "3. a link from Debian's record to a file outside Debian's root is not followed out" "$(echo "$o" | grep -q '1.0+rudolf9' || echo 1)" "$o"
rm -f $R/var/lib/dpkg/status; mkdir -p $R/x; printf 'Package: wine64\nStatus: install ok installed\nVersion: 8.0-1\n\n' > $R/x/st; ln -s /x/st $R/var/lib/dpkg/status
o=$(run); ok "3b. an absolute link inside Debian is resolved in Debian's root" "$(echo "$o" | grep -qx 'winever=8.0-1' && echo 1)" "$o"
rm -f $R/var/lib/dpkg/status; mkfifo $R/var/lib/dpkg/status
o=$(timeout 5 $W/h $R $M; echo "rc=$?"); ok "3c. a FIFO in its place: nothing said, and nothing waits" "$(echo "$o" | grep -qx 'rc=0' && ! echo "$o" | grep -q '^wine' && echo 1)" "$o"
rm -f $R/var/lib/dpkg/status
o=$(run - $M); ok "3d. Debian not set up: no Wine said" "$(echo "$o" | grep -q '^wine' || echo 1)" "$o"

# 4. the Library's package (rpk kind debs, as mounted under /pkg)
mkdir -p $M/rudolf-wine/source $M/rudolf-wine/debs $M/rudolf-emberreach $M/zz-other/source
printf 'name = rudolf-wine\nversion = 10.0~repack-6+rudolf1\nkind = debs\ntitle = Wine with Rudolf OS'"'"'s game fixes\ndebian = 13\ndebs = libwine wine wine32 wine64\nmain = wine wine64 wine32:i386\n' > $M/rudolf-wine/PKGINFO
printf '# Rudolf OS'"'"'s patches\n\n0001-win32u-measure-a-zero-or-negative-average-width.patch\tText in a font whose average width is stored as zero or negative is drawn upright, not mirrored (Starport GE'"'"'s window titles)\n0002-x.patch\n0003-y.patch\t  A second fix\twith a tab\033[31m and an escape\n' > $M/rudolf-wine/source/series
printf 'name = rudolf-emberreach\nversion = 1.0\nkind = webapp\n' > $M/rudolf-emberreach/PKGINFO
printf 'name = zz-other\nversion = 2.0+rudolf1\nkind = debs\ndebs = libfoo\n' > $M/zz-other/PKGINFO
st 'Package: libwine' 'Status: install ok installed' 'Version: 10.0~repack-6+rudolf1' ''
o=$(run); ok "4. the package that holds Wine named, with its version" "$(echo "$o" | grep -qx 'rwine=rudolf-wine' && echo "$o" | grep -qx 'rwver=10.0~repack-6+rudolf1' && echo 1)" "$o"
fx=$(echo "$o" | sed -n 's/^rwfixes=//p')
ok "4b. its fixes' lines, in series' order, a patch with no line left out" "$(printf '%s' "$fx" | awk -F'\t' '{print NF}' | grep -qx 2 && printf '%s' "$fx" | cut -f1 | grep -q '^Text in a font whose average width.*(Starport GE.s window titles)$' && echo 1)" "$fx"
ok "4c. a tab or other control character in a line is made a space (one fix each, nothing for a terminal)" "$(printf '%s' "$fx" | cut -f2 | grep -qx 'A second fix with a tab \[31m and an escape' && echo 1)" "$(printf '%s' "$fx" | od -c | head -5)"
ok "4d. a package of another kind, or of Debian packages without Wine, is not named" "$(echo "$o" | grep -c '^rwine=' | grep -qx 1 && ! echo "$o" | grep -q 'zz-other\|emberreach' && echo 1)" "$o"
mv $M/rudolf-wine/source/series $W/series; ln -s $W/series $M/rudolf-wine/source/series
o=$(run); ok "4e. a link in place of its series is not followed (the package is still named)" "$(echo "$o" | grep -qx 'rwine=rudolf-wine' && ! echo "$o" | grep -q '^rwfixes=' && echo 1)" "$o"
rm $M/rudolf-wine/source/series; mv $M/rudolf-wine/PKGINFO $W/pi; ln -s $W/pi $M/rudolf-wine/PKGINFO
o=$(run); ok "4f. nor a link in place of its PKGINFO (nothing named)" "$(echo "$o" | grep -q '^rw' || echo 1)" "$o"
rm -rf $M/rudolf-wine
o=$(run); ok "4g. the package removed (or disabled: rpk does not mount it): Debian's record alone" "$(echo "$o" | grep -qx 'winefrom=rudolf' && ! echo "$o" | grep -q '^rw' && echo 1)" "$o"
o=$(run $R $W/nopkg); ok "4h. no /pkg at all: Debian's record alone" "$(echo "$o" | grep -qx 'winefrom=rudolf' && echo 1)" "$o"

# 5. rudolf-debian's status prints them, and rudolfd passes every status line on
grep -q 'ww_status(stdout, installed() ? ROOT : NULL, PKG_MNT)' $S/rudolf-debian.c; a=$?
grep -q '#include "rudolf-winewhich.h"' $S/rudolf-debian.c; b=$?
ok "5. rudolf-debian status includes these lines (Debian's root only when it is set up)" "$([ $a = 0 ] && [ $b = 0 ] && echo 1)"
awk '/if \(!strcmp\(what, "status"\)\) \{/{f=1} f&&/DEBIAN_BIN " status/{g=1} f&&g&&/strtok_r\(o, "\\n"/{print "yes"; exit}' $S/rudolfd.c | grep -q yes; ok "5b. rudolfd's debian/status turns every KEY=VALUE line into JSON (no new request)" "$([ $? = 0 ] && echo 1)"
echo "$P passed, $F failed"; [ $F = 0 ]
