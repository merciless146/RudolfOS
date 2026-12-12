#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, items 6 and 7): "DVD playback (libdvdcss)" end to end, on things made here from nothing.
# No libdvdcss and no CSS code anywhere: a STAND-IN source (libdvdcss-9.9.9: libdvdcss's file names and functions, reading
# sectors as they are and clearing the test disc's "scrambled" marks, which is all css.iso has) is served from this computer
# (port 8641) as VideoLAN's server would serve the real one, and TinyCC's real bundle (tccbundle.sh) builds it.
#   P. rpk's kind dvdcss (throwaway keys): the Library-signed package refused without an administrator (--dvdcss), installed
#      with one, never mounted where an account sees TinyCC, rpk run refused; rudolf-dvdcss build run after it; an outside
#      developer's, one holding anything else, a link in tcc/, another name, another processor, a bad pin: refused
#   B. rudolf-dvdcss (built with -DRR_TEST: its folders, the address and its users from here): the source fetched, checked
#      against the pin and built by TinyCC as its own user; the library root:reader 0440 with its SHA-256 beside it, the work
#      folders gone; status; the build's confinement (confine-test: the internet, this computer's ports, local sockets,
#      ptrace, files outside its folder, the library's folder, another program, root again); a download that is not the
#      pinned one refused (nothing built, the library kept); a source that reaches for a file outside its folder fails
#   R. rudolf-discread with the built library: loaded only after its hash check; the protected test disc then plays; DVD_AUTH
#      allowed to the library before css_lock() and refused after it (the region can never be set), seccomp only to narrow;
#      a library with a byte changed, one someone else may write, a link, a record that is not a SHA-256: each refused, said,
#      and the disc told as protected again
#   X. libdvdcss 1.6.0's way: a .tar.xz release and the package's own source list (dvdcss_archive, dvdcss_sources)
#   U. rpk remove: the built library and its folders gone
# Needs root (loop mounts, users), gcc, git (TinyCC's source, unless TCCBUNDLE names a bundle), mksquashfs, wget, tar,
# python3 with cryptography, and discread164_t.sh's tools (FFmpeg's and libdvdread's headers, dvdauthor, spumux, genisoimage).
#   sh dvdcss164_t.sh            (TCCBUNDLE=DIR: a bundle tccbundle.sh made already)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc git mksquashfs wget tar python3 pkg-config ffmpeg ffprobe dvdauthor spumux genisoimage bzip2 xz; do command -v $t >/dev/null || { echo "SKIP: $t is missing"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$(cd "$HERE/../.." && pwd); SYS=$ISO/sys; TOOL=$ISO/pkgtools/rpk-tool.py
T=$(mktemp -d /var/tmp/dc164.XXXXXX); chmod 755 $T; HTTP=
cleanup() { [ -n "$HTTP" ] && kill $HTTP 2>/dev/null; for m in $(grep " $T/" /proc/mounts | cut -d" " -f2); do umount -d $m 2>/dev/null; done; rm -rf $T; }
[ -n "$KEEP" ] || trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
yes_if() { if eval "$1"; then echo 1; else echo 0; fi; }
j() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(eval(sys.argv[2]))" "$@" 2>&1; }
frames() { ffprobe -v error -count_frames -select_streams v -show_entries stream=nb_read_frames -of csv=p=0 "$1" 2>/dev/null; }

. $ISO/systools/hardflags.sh
gcc -O2 -o $T/rpk $SYS/rpk.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build (rpk)"; exit 1; }
gcc -O2 $HARD -Wall -DRR_TEST -o $T/dvdcss-t $SYS/rudolf-dvdcss.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolf-dvdcss)"; exit 1; }
gcc -O2 $HARD -Wall -o $T/dvdcss $SYS/rudolf-dvdcss.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolf-dvdcss)"; exit 1; }
gcc -O2 $HARD -Wall -o $T/discread $SYS/rudolf-discread.c $(pkg-config --cflags --libs dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter) 2>$T/cc || { cat $T/cc; echo "FAIL build (reader)"; exit 1; }
chmod 755 $T/discread
python3 $ISO/systools/hardcheck.py $T/dvdcss >$T/hc 2>&1; ok "0. rudolf-dvdcss built hardened" "$(has "$(cat $T/hc)" 'hardened (')" "$(cat $T/hc)"
if [ -n "$TCCBUNDLE" ]; then cp -r "$TCCBUNDLE" $T/bundle; else sh $ISO/systools/tccbundle.sh $T/bundle >$T/tb.log 2>&1 || { cat $T/tb.log; echo "FAIL TinyCC's bundle could not be made"; exit 1; }; fi
GLIBC=$(ldd --version | head -1 | grep -o '[0-9]*\.[0-9]*$')
sh $HERE/discmedia164.sh $T/m >$T/media.log 2>&1 || { cat $T/media.log; echo "FAIL the discs could not be made"; exit 1; }
M=$T/m

# ---------- the stand-in source (no CSS code: plain reads; "decrypting" clears css.iso's scrambled marks, all it has)
mksrc() { d=$T/src/$1/libdvdcss-$2/src; rm -rf $T/src/$1; mkdir -p $d/dvdcss
	cat > $d/dvdcss/dvdcss.h <<'H'
typedef struct dvdcss_s *dvdcss_t;
#define DVDCSS_READ_DECRYPT (1 << 0)
dvdcss_t dvdcss_open(const char *psz_target);
dvdcss_t dvdcss_open_stream(void *p_stream, void *p_stream_cb);
int dvdcss_close(dvdcss_t);
int dvdcss_seek(dvdcss_t, int i_blocks, int i_flags);
int dvdcss_read(dvdcss_t, void *p_buffer, int i_blocks, int i_flags);
char *dvdcss_error(const dvdcss_t);
int dvdcss_is_scrambled(dvdcss_t);
#include "version.h"
H
	cat > $d/libdvdcss.c <<'C'
#include "config.h"
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <linux/cdrom.h>
#include "dvdcss/dvdcss.h"
struct dvdcss_s { int fd; };
char *dvdcss_interface_2 = DVDCSS_VERSION_STRING;
dvdcss_t dvdcss_open(const char *t)
{
	int fd = open(t, O_RDONLY); if (fd < 0) return NULL;
	/* the reader's filter: CSS's requests allowed while the keys are got (a file answers "not a drive", ENOTTY), refused (EPERM) after */
	dvd_struct s; memset(&s, 0, sizeof s); s.type = DVD_STRUCT_COPYRIGHT;
	int r = ioctl(fd, DVD_READ_STRUCT, &s); fprintf(stderr, "stand-in: DVD_READ_STRUCT %s\n", r < 0 && errno == EPERM ? "refused" : "allowed");
	dvd_authinfo a; memset(&a, 0, sizeof a); a.type = DVD_LU_SEND_AGID;
	r = ioctl(fd, DVD_AUTH, &a); fprintf(stderr, "stand-in: DVD_AUTH %s\n", r < 0 && errno == EPERM ? "refused" : "allowed");
	struct dvdcss_s *d = malloc(sizeof *d); if (!d) { close(fd); return NULL; } d->fd = fd; return d;
}
dvdcss_t dvdcss_open_stream(void *s, void *cb) { (void)s; (void)cb; return NULL; }
int dvdcss_close(dvdcss_t d) { close(d->fd); free(d); return 0; }
int dvdcss_seek(dvdcss_t d, int b, int f) { (void)f; return lseek(d->fd, (off_t)b * 2048, SEEK_SET) < 0 ? -1 : b; }
static void unmark(unsigned char *s)
{
	if (s[0] || s[1] || s[2] != 1 || s[3] != 0xba) return;
	int o = 14 + (s[13] & 7);
	if (s[o] == 0 && s[o + 1] == 0 && s[o + 2] == 1 && s[o + 3] == 0xbb) o += 6 + (s[o + 4] << 8 | s[o + 5]);
	if (o + 7 > 2048 || s[o] || s[o + 1] || s[o + 2] != 1) return;
	unsigned id = s[o + 3];
	if ((id >= 0xe0 && id <= 0xef) || (id >= 0xc0 && id <= 0xdf) || id == 0xbd) s[o + 6] &= ~0x30;
}
int dvdcss_read(dvdcss_t d, void *buf, int n, int f)
{
	ssize_t r = read(d->fd, buf, (size_t)n * 2048); if (r < 0) return -1;
	int k = (int)(r / 2048);
	if (f & DVDCSS_READ_DECRYPT) for (int i = 0; i < k; i++) unmark((unsigned char *)buf + 2048 * i);
	return k;
}
char *dvdcss_error(const dvdcss_t d) { (void)d; return ""; }
int dvdcss_is_scrambled(dvdcss_t d) { (void)d; return 0; }
C
	for f in device css ioctl error; do printf '#include "config.h"\nint rudolf_standin_%s;\n' $f > $d/$f.c; done
	[ -n "${3:-}" ] && printf '#include "%s"\n' "$3" >> $d/css.c
	mkdir -p $T/www/$2; tar -C $T/src/$1 --owner=0 --group=0 -cjf $T/www/$2/libdvdcss-$2.tar.bz2 libdvdcss-$2
	sha256sum $T/www/$2/libdvdcss-$2.tar.bz2 | cut -d' ' -f1; }
SHA=$(mksrc good 9.9.9)
echo 'int outside_the_build;' > $T/outside.h; chmod 644 $T/outside.h
SHA_OUT=$(mksrc reach 9.9.8 $T/outside.h)
# (libdvdcss 1.6.0's way: .tar.xz, and more files than 1.4.3's five, named by the package's dvdcss_sources)
mksrc_xz() { mksrc $1 $2 >/dev/null; d=$T/src/$1/libdvdcss-$2/src; rm $T/www/$2/libdvdcss-$2.tar.bz2
	printf '#include "config.h"\nint rudolf_standin_cpxm_%s(void) { return 1; }\n' x > $d/cpxm.c; printf '#include "config.h"\nint rudolf_standin_libdvdcpxm(void) { return 2; }\n' > $d/libdvdcpxm.c
	printf 'never built: not in the package list\n' > $d/notlisted.c
	sed -i 's|#include "version.h"|#include "dvdcss/version.h"|' $d/dvdcss/dvdcss.h   # (1.6.0's dvdcss.h)
	tar -C $T/src/$1 --owner=0 --group=0 -cJf $T/www/$2/libdvdcss-$2.tar.xz libdvdcss-$2; sha256sum $T/www/$2/libdvdcss-$2.tar.xz | cut -d' ' -f1; }
SHA_XZ=$(mksrc_xz xz 9.9.7)
XZSRC='dvdcss_archive = tar.xz
dvdcss_sources = libdvdcss.c device.c css.c ioctl.c error.c cpxm.c libdvdcpxm.c
'
python3 -m http.server 8641 --bind 127.0.0.1 --directory $T/www >$T/http.log 2>&1 & HTTP=$!

# ---------- the package (throwaway keys)
python3 $TOOL keygen $T/sys >/dev/null; python3 $TOOL keygen $T/lib >/dev/null; python3 $TOOL keygen $T/dev >/dev/null
# NAME VERSION DVDCSS SHA KEY OUT [EXTRA-PKGINFO] [CERT] [RAW]
mkpkg() { d=$T/p/$1-$2; rm -rf $d; mkdir -p $d/source; cp -r $T/bundle $d/tcc; echo "TinyCC's source would be here" > $d/source/README
	printf '/* the test config.h */\n#define VERSION RUDOLF_DVDCSS_VERSION\n' > $d/config.h
	printf 'name = %s\nversion = %s\nkind = dvdcss\ntitle = DVD playback (libdvdcss)\nsummary = test\nlicense = LGPL-2.1-or-later\ndvdcss = %s\ndvdcss_sha256 = %s\nglibc = %s\narch = %s\n%s' \
		$1 $2 $3 $4 "$GLIBC" "$(uname -m)" "${7:-}" > $d/PKGINFO
	[ -n "${PKGHOOK:-}" ] && eval "$PKGHOOK"
	[ -n "${8:-}" ] && C="--cert $8" || C=""
	if [ -n "${9:-}" ]; then python3 - "$TOOL" "$d" "$6" "$T/$5/rpk-signing.key" <<'P'
import importlib.util, sys
s = importlib.util.spec_from_file_location('rt', sys.argv[1]); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
m.check_info = lambda i, w: None; m.build(sys.argv[2], sys.argv[3], sys.argv[4])
P
	else python3 $TOOL build $d $6 --key $T/$5/rpk-signing.key $C >/dev/null; fi; }
BU=64954; RG=64953
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources RPK_HEALTH=""
export RPK_DVDCSS=$T/dvdcss-t RUDOLF_DVDCSS_DIR=$T/lib-out RUDOLF_DVDCSS_BUILD=$T/build RUDOLF_DVDCSS_RPK=$T/rpk RUDOLF_DVDCSS_UIDS=$BU:$RG \
	RUDOLF_DVDCSS_URL=http://127.0.0.1:8641 RUDOLF_DVDCSS_WGET=$(command -v wget) RUDOLF_DVDCSS_TAR=/bin/tar
: > $T/sources
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY all_proxy ALL_PROXY   # (the stand-in server is this computer)
L=$T/lib-out
mkpkg rudolf-dvdcss 9.9.9-1 9.9.9 $SHA lib $T/good.rpk

# ---------------------------------------------------------------- P. rpk
o=$($T/rpk install-file $T/good.rpk 2>&1); r=$?
ok "P1. without an administrator (--dvdcss) DVD playback is refused, nothing stored" $(yes_if "[ $r != 0 ] && [ ! -e $T/root/store/rudolf-dvdcss.rpk ]")$(has "$o" "an administrator installs it") "$r $o"
o=$($T/rpk install-file --dvdcss $T/good.rpk 2>&1); r=$?
ok "P2. with one, the Library-signed package installs (kind dvdcss, the Library's)" $(yes_if "[ $r = 0 ] && grep -qx 'kind = dvdcss' $T/root/db/rudolf-dvdcss.info && grep -qx 'signed = library' $T/root/db/rudolf-dvdcss.info") "$r $o"
ok "P3. ...never mounted where an account would see TinyCC" $(yes_if "! grep -q ' $T/mnt/rudolf-dvdcss ' /proc/mounts && [ ! -e $T/mnt/rudolf-dvdcss/tcc/tcc ]") "$(grep $T /proc/mounts)"
o2=$($T/rpk run rudolf-dvdcss 2>&1); ok "P4. rpk run refuses it" $(yes_if "[ $? != 0 ]")$(has "$o2" "nothing in it is run from here") "$o2"
ok "P5. rpk ran rudolf-dvdcss build after the install, which fetched and built it" "$(has "$o" "SHA-256 is the one VideoLAN published")$(has "$o" "Built libdvdcss 9.9.9 here")" "$o"
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/x.rpk; python3 $TOOL cert $T/dev.cert --key $T/lib/rpk-signing.key --name Dev --github dev --pubkey $(cat $T/dev/rpk-signing.pub) --prefix rudolf- >/dev/null
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA dev $T/dev.rpk "" $T/dev.cert
r=""; for c in "dev.rpk:outside developer"; do o=$($T/rpk install-file --dvdcss $T/${c%%:*} 2>&1); r="$r$([ $? != 0 ] && echo 1)$(has "$o" "${c#*:}")"; done
ok "P6. an outside developer's DVD playback package is refused" "$r" "$o"
PKGHOOK='mkdir -p $d/bin; echo x > $d/bin/x' mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b1.rpk
PKGHOOK='ln -s /etc/passwd $d/tcc/include/passwd.h' mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b2.rpk
PKGHOOK='rm $d/tcc/tcc' mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b3.rpk
mkpkg rudolf-dvdcss2 1 9.9.9 $SHA lib $T/b4.rpk "" "" raw
PKGHOOK='sed -i "s/^arch = .*/arch = mips/" $d/PKGINFO' mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b5.rpk "" "" raw
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 notahash lib $T/b6.rpk "" "" raw
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b7.rpk "dvdcss_archive = zip
" "" raw
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b8.rpk "dvdcss_sources = libdvdcss.c css.c ../../outside.c
" "" raw
mkpkg rudolf-dvdcss 9.9.9-2 9.9.9 $SHA lib $T/b9.rpk "dvdcss_sources = device.c error.c
" "" raw
r=""; out=""; for c in "b1:holds only PKGINFO, config.h, tcc/ and source/" "b2:other than folders and plain files" "b3:no compiler" "b4:only the Library's rudolf-dvdcss" "b5:processor" "b6:pinned SHA-256" \
	"b7:archive (dvdcss_archive" "b8:source list (dvdcss_sources" "b9:source list (dvdcss_sources"; do
	o=$($T/rpk install-file --dvdcss $T/${c%%:*}.rpk 2>&1); r="$r$([ $? != 0 ] && echo 1)$(has "$o" "${c#*:}")"; out="$out | $o"; done
ok "P7. refused: anything else in it, a link in tcc/, no compiler, another name, another processor, a pin that is not a SHA-256, an archive other than tar.bz2/tar.xz, a source list reaching outside src/ or without libdvdcss.c and css.c" "$r" "$out"
ok "P8. ...and the installed one is unchanged" $(yes_if "grep -qx 'version = 9.9.9-1' $T/root/db/rudolf-dvdcss.info") "$(cat $T/root/db/rudolf-dvdcss.info)"

# ---------------------------------------------------------------- B. rudolf-dvdcss
ok "B1. the library and its record: root's, the reader's group, 0440, in a 0750 folder; the record its SHA-256" \
	"$(yes_if "[ \"\$(stat -c '%u:%g %a' $L/libdvdcss.so.2)\" = '0:$RG 440' ] && [ \"\$(stat -c '%u:%g %a' $L/libdvdcss.so.2.sha256)\" = '0:$RG 440' ] && [ \"\$(stat -c '%u:%g %a' $L)\" = '0:$RG 750' ] && [ \"\$(cat $L/libdvdcss.so.2.sha256)\" = \"\$(sha256sum $L/libdvdcss.so.2 | cut -d' ' -f1)\" ]")" "$(ls -la $L)"
ok "B2. ...a shared library with libdvdcss's name, built by TinyCC from the stand-in" "$(yes_if "readelf -d $L/libdvdcss.so.2 | grep -q 'SONAME.*libdvdcss.so.2' && nm -D $L/libdvdcss.so.2 | grep -q ' T dvdcss_open$'")" "$(readelf -d $L/libdvdcss.so.2 2>&1 | head -5)"
ok "B3. the build's folders are gone (the work folder emptied by its own user), nothing left of the download" "$(yes_if "[ ! -e $T/build/work ] && [ ! -e $T/build/pkg ] && [ ! -e $T/build/dl ]")" "$(ls -la $T/build)"
$T/dvdcss-t status >$T/st.json; ok "B4. status: installed, 9.9.9 (package 9.9.9-1), its SHA-256" "$(j $T/st.json "d['installed'] and d['version']=='9.9.9' and d['package']=='9.9.9-1' and len(d['sha256'])==64 and d['last']=='ok'" | grep -c '^True$')" "$(cat $T/st.json)"
$T/dvdcss-t confine-test >$T/ct 2>&1; rc=$?
ok "B5. the build's confinement: its own user; the internet, this computer's ports, local sockets, ptrace, other files, the library's folder, /tmp, another program and root all refused; its own folder written" \
	"$([ $rc = 0 ] && echo 1)$(has "$(cat $T/ct)" "user $BU, group $BU")$(yes_if "! grep -q ALLOWED $T/ct")$(has "$(cat $T/ct)" 'connect to the internet: refused')$(has "$(cat $T/ct)" 'connect to this computer: refused')$(has "$(cat $T/ct)" 'a local socket (rudolfd')$(has "$(cat $T/ct)" 'start another program: refused')$(has "$(cat $T/ct)" 'write its own folder: ok')$(has "$(cat $T/ct)" 'confined')" "$(cat $T/ct)"
# (the release's tar is busybox's, the same program as its /bin/sh: 12-11's sweep found the shell startable. Here tar is made
#  that one program, and the compile's own layer must still refuse the shell and tar)
SH=$(readlink -f /bin/sh); RUDOLF_DVDCSS_TAR=$SH $T/dvdcss-t confine-test >$T/ct2 2>&1; rc=$?
ok "B5b. ...with tar the same program as /bin/sh (busybox's, as in the release): the shell and tar refused once the source is unpacked" \
	"$([ $rc = 0 ] && echo 1)$(yes_if "! grep -q ALLOWED $T/ct2")$(has "$(cat $T/ct2)" 'start another program: refused')$(has "$(cat $T/ct2)" 'start tar once the source is unpacked')" "$(cat $T/ct2)"
ok "B6. ...and the real program (no test settings) refuses to run as anyone but root" "$(yes_if "! setpriv --reuid=65534 --regid=65534 --clear-groups $T/dvdcss build >/dev/null 2>&1")" ""
B0=$(cat $L/libdvdcss.so.2.sha256)
cp $T/www/9.9.9/libdvdcss-9.9.9.tar.bz2 $T/keep.tbz; printf 'x' >> $T/www/9.9.9/libdvdcss-9.9.9.tar.bz2
o=$($T/dvdcss-t build 2>&1); r=$?
ok "B7. a download that is not the pinned one: refused, nothing built, the library kept" "$([ $r != 0 ] && echo 1)$(has "$o" "is not the libdvdcss 9.9.9 VideoLAN published")$(yes_if "[ \"\$(cat $L/libdvdcss.so.2.sha256)\" = '$B0' ] && [ ! -e $T/build/work ]")" "$o"
cp $T/keep.tbz $T/www/9.9.9/libdvdcss-9.9.9.tar.bz2
mkpkg rudolf-dvdcss 9.9.9-3 9.9.8 $SHA_OUT lib $T/reach.rpk
o=$($T/rpk install-file --dvdcss $T/reach.rpk 2>&1)
ok "B8. a source that includes a file outside its folder: TinyCC cannot read it (Landlock), nothing built, the library kept" "$(has "$o" "TinyCC could not build libdvdcss")$(has "$o" "outside.h")$(yes_if "[ \"\$(cat $L/libdvdcss.so.2.sha256)\" = '$B0' ]")" "$o"
o=$($T/rpk install-file --dvdcss $T/good.rpk 2>&1); o=$($T/dvdcss-t build 2>&1)
ok "B9. built again from the pinned source: the same bytes (reproducible), the same record" "$(yes_if "[ \"\$(cat $L/libdvdcss.so.2.sha256)\" = '$B0' ]")" "$o"

# ---------------------------------------------------------------- X. libdvdcss 1.6.0's way: a .tar.xz and the package's source list
mkpkg rudolf-dvdcss 9.9.7-1 9.9.7 $SHA_XZ lib $T/xz.rpk "$XZSRC"
o=$($T/rpk install-file --dvdcss $T/xz.rpk 2>&1); r=$?
ok "X1. a package naming a .tar.xz and seven sources (dvdcss.h reading dvdcss/version.h, as 1.6.0's): fetched as libdvdcss-9.9.7.tar.xz, its SHA-256 the pinned one, built confined" \
	"$([ $r = 0 ] && echo 1)$(has "$o" "SHA-256 is the one VideoLAN published")$(has "$o" "Built libdvdcss 9.9.7 here")$(has "$(cat $T/http.log)" 'GET /9.9.7/libdvdcss-9.9.7.tar.xz')" "$r $o"
ok "X2. ...every listed file in the library (cpxm.c, libdvdcpxm.c too), the unlisted one not" \
	"$(yes_if "nm -D $L/libdvdcss.so.2 | grep -q ' T rudolf_standin_cpxm_x$' && nm -D $L/libdvdcss.so.2 | grep -q ' T rudolf_standin_libdvdcpxm$' && nm -D $L/libdvdcss.so.2 | grep -q ' T dvdcss_open$'")" "$(nm -D $L/libdvdcss.so.2 2>&1 | head)"
$T/dvdcss-t status >$T/st.json; ok "X3. status: libdvdcss 9.9.7, package 9.9.7-1" "$(j $T/st.json "d['installed'] and d['version']=='9.9.7' and d['package']=='9.9.7-1' and d['last']=='ok'" | grep -c '^True$')" "$(cat $T/st.json)"
ok "X4. nothing of the build left (the .tar.xz, the source, the work folder)" "$(yes_if "[ ! -e $T/build/work ] && [ ! -e $T/build/dl ] && [ ! -e $T/build/pkg ]")" "$(ls -la $T/build)"
B1=$(cat $L/libdvdcss.so.2.sha256)
PKGHOOK='sed -i "s/^dvdcss_sources = .*/dvdcss_sources = libdvdcss.c css.c missing.c/" $d/PKGINFO' mkpkg rudolf-dvdcss 9.9.7-2 9.9.7 $SHA_XZ lib $T/xz2.rpk "$XZSRC"
o=$($T/rpk install-file --dvdcss $T/xz2.rpk 2>&1)
ok "X5. a listed file the release does not have: nothing built, the library kept" "$(has "$o" "the source has no src/libdvdcss-9.9.7/src/missing.c")$(yes_if "[ \"\$(cat $L/libdvdcss.so.2.sha256)\" = '$B1' ]")" "$o"

# ---------------------------------------------------------------- R. the reader with it
R() { RUDOLF_DISCREAD_TEST=1 RUDOLF_DISCREAD_DVDCSS=$1 $T/discread "$2" 3<"$3" "$4" "$5" "$6"; }
RD() { d=$1; shift; RUDOLF_DISCREAD_TEST=1 RUDOLF_DISCREAD_DVDCSS=$d $T/discread "$@"; }
RD $L confine-test 3<$M/dvd.iso >$T/rc 2>&1
ok "R1. the reader loads it (checked) and stays confined: the drive's region can never be set, no filter that undoes anything" \
	"$(has "$(cat $T/rc)" 'dvdcss: loaded')$(has "$(cat $T/rc)" "set the drive's region (DVD_AUTH): refused")$(has "$(cat $T/rc)" 'write a DVD structure: refused')$(has "$(cat $T/rc)" 'seccomp with a flag): refused')$(yes_if "! grep -q ALLOWED $T/rc")$(has "$(cat $T/rc)" 'confined')" "$(cat $T/rc)"
RD $L info 3<$M/css.iso >$T/ci.json 2>$T/e
ok "R2. info on the protected test disc: DVD playback in use, nothing left scrambled" "$(j $T/ci.json "d['ok'] and d['dvdcss']==True and d['protected']==False" | grep -c '^True$')" "$(cat $T/ci.json $T/e)"
RD $L play-dvd 1 1 1 3<$M/css.iso >$T/cs.webm 2>$T/e; rc=$?; fr=$(frames $T/cs.webm)
ok "R3. the protected test disc plays (title 1, 180 frames) through the built library" "$([ $rc = 0 ] && echo 1)$([ "${fr:-0}" -ge 177 ] && [ "${fr:-0}" -le 183 ] && echo 1)" "rc=$rc frames=$fr $(cat $T/e)"
ok "R4. CSS's requests reached the library while the keys were got (DVD_READ_STRUCT, DVD_AUTH allowed by the filter)" "$(has "$(cat $T/e)" 'stand-in: DVD_READ_STRUCT allowed')$(has "$(cat $T/e)" 'stand-in: DVD_AUTH allowed')" "$(cat $T/e)"
RD $T/none play-dvd 1 1 1 3<$M/css.iso >$T/n.webm 2>$T/e; rc=$?
ok "R5. without it: the protected disc told as such, never played" "$([ $rc != 0 ] && echo 1)$(has "$(cat $T/e)" 'it needs DVD playback (libdvdcss) to play')" "rc=$rc $(cat $T/e)"
bad() { rm -rf $T/l2; cp -a $L $T/l2; eval "$1"; RD $T/l2 confine-test 3<$M/dvd.iso >$T/rc 2>&1; RD $T/l2 play-dvd 1 1 1 3<$M/css.iso >$T/n.webm 2>$T/e; rc=$?
	echo "$(has "$(cat $T/rc)" "dvdcss: refused: $2")$(has "$(cat $T/e)" 'was not loaded')$([ $rc != 0 ] && echo 1)$(has "$(cat $T/e)" 'it needs DVD playback (libdvdcss) to play')"; }
ok "R6. a byte of the library changed: refused (not the SHA-256 recorded), said, the disc told as protected" "$(bad 'printf "\\001" | dd of=$T/l2/libdvdcss.so.2 bs=1 seek=4000 conv=notrunc 2>/dev/null' 'it is not the library that was built here')" "$(cat $T/rc $T/e)"
ok "R7. a library its group may write: refused" "$(bad 'chmod 0460 $T/l2/libdvdcss.so.2' "the library or its record is not root's alone")" "$(cat $T/rc $T/e)"
ok "R8. the library a link (to the real one): refused" "$(bad 'mv $T/l2/libdvdcss.so.2 $T/l2/real.so; ln -s real.so $T/l2/libdvdcss.so.2' "the library or its record is not root's alone")" "$(cat $T/rc $T/e)"
ok "R9. a record that is not a SHA-256: refused" "$(bad 'chmod 640 $T/l2/libdvdcss.so.2.sha256; echo nothex > $T/l2/libdvdcss.so.2.sha256' 'its recorded SHA-256 is not one')" "$(cat $T/rc $T/e)"
ok "R10. a folder someone else may write: refused" "$(bad 'chmod 0770 $T/l2' 'its folder')" "$(cat $T/rc $T/e)"

# ---------------------------------------------------------------- U. removal
o=$($T/rpk remove rudolf-dvdcss 2>&1)
$T/dvdcss-t status >$T/st.json
ok "U1. rpk remove: the package, the built library, its record and the build's folders gone" "$(yes_if "[ ! -e $L ] && [ ! -e $T/build ] && [ ! -e $T/root/store/rudolf-dvdcss.rpk ]")$(j $T/st.json "not d['installed']" | grep -c '^True$')" "$o $(ls -la $L $T/build 2>&1)"
echo "$((N-F))/$N passed"
[ $F = 0 ]
