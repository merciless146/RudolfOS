/* rudolf-dvdcss.h - where "DVD playback (libdvdcss)" keeps the library it built on this computer (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 18, item 6). Shared by rudolf-dvdcss (the builder: root's), rpk (kind dvdcss) and rudolf-discread
 * (the only program that loads it, after checking it against the recorded SHA-256).
 *
 *   DIR/libdvdcss.so.2          the library, root:discread 0440 (written as .new, then renamed: never changed in place)
 *   DIR/libdvdcss.so.2.sha256   its SHA-256, 64 lower-case hex digits and a newline, root:discread 0440
 *   DIR/version                 "LIBDVDCSS_VERSION PACKAGE_VERSION BUILT_AT", root's, 0444 (for Settings and the media player)
 *   DIR                         root:discread 0750: no account can read it, only the reader's own user
 * DIR is /persist/var/lib/rudolf/dvdcss on a computer with a data partition (installed, or a stick's RUDOLFDATA) and
 * /run/rudolf/dvdcss on a live start without one (gone at shutdown, as the package itself is: rpk's root is in /run then).
 * GPL-2.0-or-later. */
#ifndef RUDOLF_DVDCSS_H
#define RUDOLF_DVDCSS_H
#include <unistd.h>

#define DVDCSS_PKG "rudolf-dvdcss"          /* the one package of kind dvdcss rpk takes */
#define DVDCSS_LIB "libdvdcss.so.2"
#define DVDCSS_SUM "libdvdcss.so.2.sha256"
#define DVDCSS_VER "version"
#define DVDCSS_MAX (4 << 20)                /* (libdvdcss built by TinyCC is about 50 KB: anything near this is not it) */
#define DVDCSS_READER_UID 953               /* discread (iso/systools/adddiscread.sh) */
#define DVDCSS_BUILD_UID 954                /* dvdcssbuild: the build's own user (adddiscread.sh) */
/* VideoLAN's own download server, and nothing else: the source is fetched only from there, and only as the version pinned */
#define DVDCSS_URL "https://download.videolan.org/pub/videolan/libdvdcss"

static inline const char *dvdcss_dir(void)
{
	return access("/run/rudolf/persistent", F_OK) ? "/run/rudolf/dvdcss" : "/persist/var/lib/rudolf/dvdcss";
}
static inline const char *dvdcss_build_dir(void)
{
	return access("/run/rudolf/persistent", F_OK) ? "/run/rudolf/dvdcss-build" : "/persist/var/lib/rudolf/dvdcss-build";
}
#endif
