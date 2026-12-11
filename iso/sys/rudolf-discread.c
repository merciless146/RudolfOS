/*
 * rudolf-discread - a DVD or CD read and played, confined (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 18, item 4).
 *
 * The one program that reads what is on a disc. Everything on a disc is somebody else's data (its file system, a DVD's
 * IFO tables and MPEG program stream, a CD's subchannel text), so it is parsed only here, never in rudolfd or the page, and
 * this program can do almost nothing else:
 *   - it is started by the drives helper's disc-read (rudolf-drives.c) as a user of its own (discread, 953, no groups, no
 *     capabilities, no_new_privs), never as root and never as an account;
 *   - the drive is its descriptor 3 (opened read-only by the helper, after the same checks as disc-open: only srN, only a
 *     CD/DVD drive, only the sr driver's block device); it never opens the drive, or anything else, by a name;
 *   - its answer is descriptor 1 (rudolfd's connection to the page, or a pipe for info), its notes descriptor 2;
 *   - before the disc is touched it confines itself, for good (confine() below): Landlock with no file or folder at all
 *     and no TCP; seccomp with a short list of system calls (no open, no socket, no exec, no fork or thread, no signal to
 *     another process, no memory made executable, ioctl only the drive's read-only ones). Anything else is refused (EPERM)
 *     and written to the kernel's audit log. Not behind rudolfd's confinement switch: this is new code that reads strangers'
 *     data, so it is always on. `confine-test` shows each refusal (the host test and the QEMU check run it).
 *
 *   rudolf-discread info                 the disc: {"ok":true,"kind":"dvd-video","titles":[{"n","chapters","angles",
 *                                        "seconds","audio":[{"n","lang","format","channels"}],"subs":[{"n","lang"}]}],"main"}
 *                                        or {"ok":true,"kind":"audio","tracks":[{"n","seconds","title","performer"}],
 *                                        "title","performer"} (CD-Text, when the disc has it), or {"ok":false,"why"}
 *   rudolf-discread play-dvd T C A [S]   title T from chapter C with its audio track A (1-based; 0: the first) and its
 *                                        subtitle track S (1-based; 0 or left out: none, but the disc's FORCED subtitles of the
 *                                        track in the sound's language still shown, as a DVD player does), as a WebM stream
 *                                        (VP8 and Opus, which every engine plays: Chromium has no MPEG-2 or AC-3); the
 *                                        subtitles drawn into the picture, an interlaced picture deinterlaced (step 3)
 *   rudolf-discread play-cd N            the audio CD's track N as WAV (16-bit stereo 44.1 kHz: the disc's own samples)
 *   rudolf-discread play-menu            (step 4) the DVD played from its start as a player plays it, its menus and all, through
 *                                        libdvdnav, as one WebM stream: a menu's still picture held (in real time), its
 *                                        buttons drawn with the one chosen highlighted, and the person's keys read from
 *                                        descriptor 0 (rudolfd's discs/key: one line each, below); a disc whose menus libdvdnav
 *                                        cannot play stops with the reason, and the page keeps its titles and chapters
 *   rudolf-discread confine-test         confined as above, then says who it runs as, tries what it must not do and says
 *                                        what happened (the host test and the QEMU check)
 *
 * Why the stream is made here (item 4a, measured 2026-12-09 on a 2-core Xeon, 60 s of 720x480 MPEG-2 at 6 Mb/s with AC-3):
 * decoding alone costs 1.3 s of one core a minute, but handing decoded frames to the page is 15 MB/s, and Chromium drawing
 * them with WebGL took 49% of a core; encoding VP8 (realtime, cpu-used 16) and Opus here costs 5.4 s a minute (9%) and
 * Chromium plays the WebM in its own <video> for 11%, with the media player's controls, on all three engines.
 *
 * Built with libdvdread (the build machine's, as every library in the image) and FFmpeg's libraries, which the image already
 * carries for GStreamer's libav plug-in (iso/systools/addwebkit.sh). An audio CD is read with the drive's own read
 * (CDROMREADAUDIO) through descriptor 3, retried a frame at a time where a read fails: libcdio-paranoia opens the drive by
 * its name, which this program never may. Encrypted (CSS) DVDs: without "DVD playback (libdvdcss)" a scrambled sector is
 * told as such (item 5's message), never played as noise.
 *
 * Item 6: "DVD playback (libdvdcss)" (the Library's package rudolf-dvdcss) builds libdvdcss on this computer, from VideoLAN's
 * source, with TinyCC (rudolf-dvdcss.c). This program is the only one that ever loads it, and only so (css_load below), before
 * it confines itself: the library and its recorded SHA-256 must be root's and nobody else's to write (rudolf-dvdcss.h's
 * folder); its bytes are read once, hashed (SHA-256), compared with the record, and loaded from a sealed copy of exactly those
 * bytes (a memfd), so what was checked is what runs. Anything else (another hash, a link, a file someone else could write) is
 * refused and said, and the disc is played as without it. libdvdread then finds it already loaded by its name (glibc matches
 * a loaded library's soname), so nothing is opened after the confinement. With it loaded, and only then, the filter allows
 * the two requests CSS needs, DVD_READ_STRUCT (the disc's copyright and key structures: reads) and DVD_AUTH (the key
 * exchange with the drive); DVD_AUTH's region-setting form cannot be told apart by a filter, so as soon as the disc is
 * opened, every title's key is got (libdvdread's initAllCSSKeys: UDF lookups and the key exchange only), BEFORE any of the
 * disc's tables (IFO) is parsed, and css_lock() then adds a second filter that refuses DVD_AUTH for good (dvd_open): a disc
 * built to take the reader over through libdvdread's or libdvdnav's parsing finds the drive's region out of reach. Its key cache is off (DVDCSS_CACHE=off): it would be a file, and this program has none.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <time.h>
#include <linux/cdrom.h>
#include <linux/fs.h>
#include <scsi/sg.h>
#include <dvdread/dvd_reader.h>
#include <dvdread/ifo_read.h>
#include <dvdnav/dvdnav.h>
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libavutil/audio_fifo.h>
#include <libavutil/opt.h>
#include <libavutil/channel_layout.h>
#include <libavfilter/avfilter.h>
#include <libavfilter/buffersrc.h>
#include <libavfilter/buffersink.h>
#include <libswresample/swresample.h>
#include <dlfcn.h>
#include <libavutil/sha.h>
#include "rudolf-confine.h"
#include "rudolf-disc.h"
#include "rudolf-dvdcss.h"

#define DISC 3
static int test_file;        /* (descriptor 3 is a file: the host test's stand-in drive, an image) */

static void die(const char *fmt, ...) __attribute__((format(printf, 1, 2), noreturn));
static void die(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); fputs("discread: ", stderr); vfprintf(stderr, fmt, a); fputc('\n', stderr); va_end(a);
	exit(1);
}
/* a note on descriptor 2: at most 20 of them (a scratched disc would say one a sector), never waiting for whoever reads them */
static int notes;
static void note(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void note(const char *fmt, ...)
{
	if (notes > 20) return;
	char b[300]; int k = snprintf(b, sizeof b, "discread: ");
	if (notes++ == 20) k += snprintf(b + k, sizeof b - k, "(more notes left out)");
	else { va_list a; va_start(a, fmt); k += vsnprintf(b + k, sizeof b - k, fmt, a); va_end(a); }
	if (k > (int)sizeof b - 2) k = (int)sizeof b - 2;
	b[k++] = '\n'; if (write(2, b, (size_t)k) < 0) {}
}
/* all of buf to descriptor 1; a closed connection (the page went away) ends the program quietly */
static struct timespec last_out;   /* (when something was last written: play-menu stops a disc that plays nothing for a minute) */
static void out(const void *buf, size_t n)
{
	clock_gettime(CLOCK_MONOTONIC, &last_out);
	const char *p = buf;
	while (n) {
		ssize_t w = write(1, p, n);
		if (w < 0 && errno == EINTR) continue;
		if (w <= 0) _exit(errno == EPIPE || errno == ECONNRESET ? 0 : 1);
		p += w; n -= (size_t)w;
	}
}

/* ---------------------------------------------------------------- JSON */
struct js { char *b; size_t n, cap; };
static void jadd(struct js *j, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void jadd(struct js *j, const char *fmt, ...)
{
	va_list a, b; va_start(a, fmt); va_copy(b, a);
	int k = vsnprintf(NULL, 0, fmt, a); va_end(a);
	if (k < 0) { va_end(b); return; }
	if (j->n + (size_t)k + 1 > j->cap) { size_t c = (j->cap ? j->cap * 2 : 4096) + (size_t)k; char *x = realloc(j->b, c); if (!x) die("out of memory"); j->b = x; j->cap = c; }
	vsnprintf(j->b + j->n, j->cap - j->n, fmt, b); va_end(b); j->n += (size_t)k;
}
/* a string from the disc: control characters dropped, quotes and backslashes escaped, Latin-1 (CD-Text's) made UTF-8 */
static void jstr(struct js *j, const unsigned char *s, size_t n, int latin1)
{
	jadd(j, "\"");
	for (size_t i = 0; i < n && s[i]; i++) {
		unsigned c = s[i];
		if (c == '"' || c == '\\') jadd(j, "\\%c", c);
		else if (c < 0x20 || c == 0x7f) continue;
		else if (c >= 0x80) { if (latin1) jadd(j, "%c%c", 0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
		else jadd(j, "%c", c);
	}
	jadd(j, "\"");
}

/* ---------------------------------------------------------------- the confinement */
#ifndef __NR_clone3
#define __NR_clone3 435
#endif
#define ARCH_NR offsetof(struct seccomp_data, arch)
#define SYS_NR offsetof(struct seccomp_data, nr)
#define ARG_LO(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (little-endian: the low 32 bits) */
/* the drive's read-only requests: its state and table of contents, an audio CD's samples, and SG_IO, which the kernel itself
   limits, for a descriptor opened read-only by a program without CAP_SYS_RAWIO, to its list of commands that change nothing
   (scsi_cmd_allowed: here READ TOC's CD-Text). Never the tray, the lock, the speed or anything that writes. */
static const uint32_t IOCTL_OK[] = { CDROM_DRIVE_STATUS, CDROMREADTOCHDR, CDROMREADTOCENTRY, CDROMREADAUDIO, CDROM_DISC_STATUS, SG_IO };
/* (item 6) only with the checked libdvdcss loaded: CSS's own requests (above); DVD_AUTH until css_lock() */
static const uint32_t IOCTL_CSS[] = { DVD_READ_STRUCT, DVD_AUTH };
static int css_on;            /* the checked libdvdcss is loaded */
static int css_locked;        /* css_lock() has refused DVD_AUTH for good */
static char css_state[220] = "none";   /* "loaded", "none", or "refused: why" (confine-test and info say it) */
static const int CALLS_OK[] = {
	__NR_read, __NR_write, __NR_writev, __NR_pread64, __NR_lseek, __NR_close, __NR_fstat, __NR_newfstatat,
	__NR_fcntl, __NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_exit, __NR_exit_group,
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_clock_gettime, __NR_clock_nanosleep, __NR_nanosleep, __NR_getrandom,
	__NR_gettid, __NR_getpid, __NR_sched_yield, __NR_sched_getaffinity, __NR_restart_syscall,
};
/* refused with EACCES rather than EPERM, so a library that tries to open a file is told "not allowed" and carries on */
static const int CALLS_EACCES[] = { __NR_openat, __NR_socket, __NR_clone, __NR_clone3,
#ifdef __NR_open
	__NR_open, __NR_fork, __NR_vfork,
#endif
};
static int seccomp_install(void)
{
	struct sock_filter p[160]; int k = 0;
	const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA), ACC = SECCOMP_RET_ERRNO | (EACCES & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, v, t, f))
	ST(BPF_LD | BPF_W | BPF_ABS, ARCH_NR);
	JMP(CF_ARCH, 1, 0); ST(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);   /* (another machine's table: never) */
	ST(BPF_LD | BPF_W | BPF_ABS, SYS_NR);
#ifdef __x86_64__
	p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, CF_X32_BIT, 0, 1); ST(BPF_RET | BPF_K, NO);
#endif
	for (size_t i = 0; i < sizeof CALLS_OK / sizeof *CALLS_OK; i++) { JMP((uint32_t)CALLS_OK[i], 0, 1); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW); }
	for (size_t i = 0; i < sizeof CALLS_EACCES / sizeof *CALLS_EACCES; i++) { JMP((uint32_t)CALLS_EACCES[i], 0, 1); ST(BPF_RET | BPF_K, ACC); }
	/* mmap and mprotect: never executable memory (nothing here makes code; a library's own pages were mapped before) */
	JMP(__NR_mmap, 1, 0); JMP(__NR_mprotect, 0, 4);
	ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(2));
	p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 0, 1);
	ST(BPF_RET | BPF_K, NO); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
	/* ioctl: only the drive's read-only requests above (and, with libdvdcss loaded, CSS's) */
	uint32_t ok[sizeof IOCTL_OK / sizeof *IOCTL_OK + sizeof IOCTL_CSS / sizeof *IOCTL_CSS]; size_t nok = 0;
	for (size_t i = 0; i < sizeof IOCTL_OK / sizeof *IOCTL_OK; i++) ok[nok++] = IOCTL_OK[i];
	if (css_on) for (size_t i = 0; i < sizeof IOCTL_CSS / sizeof *IOCTL_CSS; i++) ok[nok++] = IOCTL_CSS[i];
	JMP(__NR_ioctl, 0, (uint8_t)(2 + 2 * nok));
	ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(1));
	for (size_t i = 0; i < nok; i++) { JMP(ok[i], 0, 1); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW); }
	ST(BPF_RET | BPF_K, NO);
	/* (item 6, with libdvdcss loaded) seccomp itself, only to add a filter (css_lock's: filters only ever narrow), no flags */
	if (css_on) {
		JMP(__NR_seccomp, 0, 6);
		ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(0)); JMP(SECCOMP_SET_MODE_FILTER, 0, 2);
		ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(1)); JMP(0, 1, 0);
		ST(BPF_RET | BPF_K, NO);
		/* (falls through to here only for seccomp(SET_MODE_FILTER, 0, ...)) */
		ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
		ST(BPF_LD | BPF_W | BPF_ABS, SYS_NR);   /* (not seccomp: the number again, for the checks below) */
	}
	/* (a lone tgkill to itself, for abort(): its own thread group only) */
	JMP(__NR_tgkill, 0, 4);
	ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(0));
	JMP((uint32_t)getpid(), 0, 1); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
	ST(BPF_RET | BPF_K, NO);
	ST(BPF_RET | BPF_K, NO);
#undef ST
#undef JMP
	struct sock_fprog fp = { (unsigned short)k, p };
	if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp) == 0) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) == 0 ? 0 : -1;
}
static int ll_abi;   /* (the Landlock domain made: its ABI; 0 none) */
static void confine(void)
{
	struct rlimit z = { 0, 0 }, mem = { 1536ULL << 20, 1536ULL << 20 }, files = { 16, 16 };
	setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_NPROC, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("could not confine itself (no_new_privs: %s)", strerror(errno));
	if (geteuid() == 0 && !getenv("RUDOLF_DISCREAD_TEST")) die("refusing to read a disc as root (the drives helper starts it as discread)");
	cf_caps_bound(0); cf_caps(0);
	/* Landlock: no file or folder at all (every kind of access handled, none granted), no TCP, no signals or abstract sockets
	   outside itself. A kernel without Landlock (never Rudolf OS's: kconfig-required.txt) still has the seccomp list. */
	int ll = cf_landlock(NULL, 0, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
	if (ll < 0) die("could not confine itself (Landlock: %s)", strerror(errno));
	if (ll == 1) fprintf(stderr, "discread: this kernel has no Landlock: confined by seccomp alone\n");
	else ll_abi = cf_landlock_abi();
	if (seccomp_install()) die("could not confine itself (seccomp: %s)", strerror(errno));
}

/* ---------------------------------------------------------------- (item 6) libdvdcss, built on this computer
   Loaded only here, before confine(), only if its bytes have the SHA-256 recorded beside it (see the top). Not installed:
   nothing said. Refused: why, in css_state and once on descriptor 2; the disc is then played as without it. */
#ifndef MFD_EXEC
#define MFD_EXEC 0x0010U
#endif
static int css_refuse(const char *why) { snprintf(css_state, sizeof css_state, "refused: %s", why); note("DVD playback (libdvdcss) was not loaded: %s", why); return -1; }
/* a file in the folder: root's, a plain file, written by root alone (0644, 0640, 0440 or less) */
static int css_open_file(int dfd, const char *name, struct stat *st)
{
	int fd = openat(dfd, name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
	if (fd < 0) return errno == ELOOP ? -2 : -1;   /* (a link: never followed) */
	if (fstat(fd, st) || !S_ISREG(st->st_mode) || st->st_uid != 0 || (st->st_mode & 022)) { close(fd); errno = EPERM; return -2; }
	return fd;
}
static int css_load(void)
{
	const char *dir = dvdcss_dir();
	if (test_file && getenv("RUDOLF_DISCREAD_DVDCSS")) dir = getenv("RUDOLF_DISCREAD_DVDCSS");   /* (the host test's folder) */
	/* (openat: this program's own open() answers the disc's name only) */
	int dfd = openat(AT_FDCWD, dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (dfd < 0) return 0;   /* (not installed) */
	struct stat ds, ls, ss; int lf = -1, sf = -1, mf = -1; unsigned char *b = NULL; int rc = -1;
	if (fstat(dfd, &ds) || ds.st_uid != 0 || (ds.st_mode & 022)) { css_refuse("its folder is not root's alone"); goto out; }
	lf = css_open_file(dfd, DVDCSS_LIB, &ls); sf = css_open_file(dfd, DVDCSS_SUM, &ss);
	if (lf == -1 && sf == -1 && errno == ENOENT) { rc = 0; goto out; }   /* (the folder, but nothing built in it yet) */
	if (lf < 0 || sf < 0) { css_refuse(lf == -2 || sf == -2 ? "the library or its record is not root's alone, or not a plain file" : "the library or its record is missing"); goto out; }
	if (ls.st_size < 1024 || ls.st_size > DVDCSS_MAX) { css_refuse("the library's size is not a library's"); goto out; }
	char want[80] = ""; ssize_t k = read(sf, want, sizeof want - 1);
	if (k < 64 || (k > 64 && want[64] != '\n') || k > 65) { css_refuse("its recorded SHA-256 is not one"); goto out; }
	want[64] = 0; for (int i = 0; i < 64; i++) if (!strchr("0123456789abcdef", want[i])) { css_refuse("its recorded SHA-256 is not one"); goto out; }
	size_t n = (size_t)ls.st_size, got = 0; b = malloc(n); if (!b) { css_refuse("out of memory"); goto out; }
	while (got < n) { ssize_t r = read(lf, b + got, n - got); if (r < 0 && errno == EINTR) continue; if (r <= 0) break; got += (size_t)r; }
	{ char extra; if (got != n || read(lf, &extra, 1) != 0) { css_refuse("the library changed while it was read"); goto out; } }
	struct AVSHA *h = av_sha_alloc(); uint8_t dg[32]; char hex[65];
	if (!h || av_sha_init(h, 256)) { av_free(h); css_refuse("out of memory"); goto out; }
	av_sha_update(h, b, n); av_sha_final(h, dg); av_free(h);
	for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", dg[i]);
	if (strcmp(hex, want)) { css_refuse("it is not the library that was built here (its SHA-256 is not the one recorded)"); goto out; }
	if (memcmp(b, "\177ELF", 4)) { css_refuse("it is not a library"); goto out; }
	/* loaded from a sealed copy of the very bytes hashed */
	mf = memfd_create("libdvdcss", MFD_CLOEXEC | MFD_ALLOW_SEALING | MFD_EXEC);
	if (mf < 0 && errno == EINVAL) mf = memfd_create("libdvdcss", MFD_CLOEXEC | MFD_ALLOW_SEALING);   /* (kernels before 6.3) */
	if (mf < 0) { css_refuse("no memory file for it"); goto out; }
	for (got = 0; got < n; ) { ssize_t w = write(mf, b + got, n - got); if (w < 0 && errno == EINTR) continue; if (w <= 0) break; got += (size_t)w; }
	if (got != n || fcntl(mf, F_ADD_SEALS, F_SEAL_SHRINK | F_SEAL_GROW | F_SEAL_WRITE | F_SEAL_SEAL)) { css_refuse("its copy could not be sealed"); goto out; }
	setenv("DVDCSS_CACHE", "off", 1);   /* (its key cache would be files: this program has none) */
	char p[48]; snprintf(p, sizeof p, "/proc/self/fd/%d", mf);
	void *lib = dlopen(p, RTLD_NOW | RTLD_LOCAL);
	if (!lib) { const char *e = dlerror(); char w[160]; snprintf(w, sizeof w, "it could not be loaded (%s)", e ? e : "?"); css_refuse(w); goto out; }
	if (!dlsym(lib, "dvdcss_open") || !dlsym(lib, "dvdcss_read") || !dlsym(lib, "dvdcss_seek") || !dlsym(lib, "dvdcss_close")) { css_refuse("it is not libdvdcss"); goto out; }
	css_on = 1; snprintf(css_state, sizeof css_state, "loaded"); rc = 0;
out:
	free(b); if (mf >= 0) close(mf); if (lf >= 0) close(lf); if (sf >= 0) close(sf); close(dfd);
	return rc;
}
/* once the first protected picture has been read: DVD_AUTH refused from now on (a filter added on top: never undone) */
static void css_lock(void)
{
	if (!css_on || css_locked) return;
	struct sock_filter p[] = {
		BPF_STMT(BPF_LD | BPF_W | BPF_ABS, SYS_NR),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_ioctl, 0, 3),
		BPF_STMT(BPF_LD | BPF_W | BPF_ABS, ARG_LO(1)),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, DVD_AUTH, 0, 1),
		BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA)),
		BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
	};
	struct sock_fprog fp = { (unsigned short)(sizeof p / sizeof *p), p };
	if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp)) die("could not shut the drive's key requests (seccomp: %s)", strerror(errno));
	css_locked = 1;
}
#define CSS_NEEDED "this DVD is protected (CSS): it needs DVD playback (libdvdcss) to play"
static const char *css_why_scrambled(void)
{
	return css_on ? "this DVD is protected (CSS) and DVD playback (libdvdcss) could not unlock it (no key for it was found)" : CSS_NEEDED;
}

/* ---------------------------------------------------------------- the disc */
static int disc_read_toc(struct disc_toc *t)
{
	if (!test_file) return disc_toc(DISC, t);
	/* (the host test: RUDOLF_DISCREAD_TOC="first:start:audio|data,...;leadout", CD frames) */
	memset(t, 0, sizeof *t);
	const char *s = getenv("RUDOLF_DISCREAD_TOC");
	if (!s || !*s) { t->why = "the disc's table of contents could not be read"; return -1; }
	while (*s && *s != ';' && t->count < DISC_MAXTRACKS) {
		struct disc_track *k = &t->t[t->count]; char kind[8] = "";
		if (sscanf(s, "%d:%ld:%7[a-z]", &k->n, &k->start, kind) != 3) break;
		k->audio = !strcmp(kind, "audio"); t->count++;
		s += strcspn(s, ",;"); if (*s == ',') s++;
	}
	if (*s != ';' || !t->count) { t->why = "the disc's table of contents is not one"; return -1; }
	t->leadout = atol(s + 1); t->first = t->t[0].n; t->last = t->t[t->count - 1].n;
	for (int i = 0; i < t->count; i++) { long e = i + 1 < t->count ? t->t[i + 1].start : t->leadout; t->t[i].frames = e > t->t[i].start ? e - t->t[i].start : 0; }
	return 0;
}
/* an audio CD's frames (2352 bytes each) from lba: the drive's own read, retried a frame at a time; a frame that will not
   read is silence (counted in *bad) */
static void cd_read(long lba, int n, unsigned char *buf, int *bad)
{
	if (test_file) {
		ssize_t r = pread(DISC, buf, (size_t)n * CD_FRAMESIZE_RAW, (off_t)lba * CD_FRAMESIZE_RAW);
		if (r < (ssize_t)((size_t)n * CD_FRAMESIZE_RAW)) { memset(buf + (r > 0 ? r : 0), 0, (size_t)n * CD_FRAMESIZE_RAW - (size_t)(r > 0 ? r : 0)); (*bad)++; }
		return;
	}
	struct cdrom_read_audio ra = { .addr.lba = (int)lba, .addr_format = CDROM_LBA, .nframes = n, .buf = buf };
	if (!ioctl(DISC, CDROMREADAUDIO, &ra)) return;
	for (int i = 0; i < n; i++) {
		struct cdrom_read_audio one = { .addr.lba = (int)(lba + i), .addr_format = CDROM_LBA, .nframes = 1, .buf = buf + (size_t)i * CD_FRAMESIZE_RAW };
		int ok = 0;
		for (int tries = 0; tries < 4 && !ok; tries++) ok = !ioctl(DISC, CDROMREADAUDIO, &one);
		if (!ok) { memset(one.buf, 0, CD_FRAMESIZE_RAW); (*bad)++; }
	}
}

/* CD-Text (READ TOC/PMA/ATIP, format 5, through SG_IO): the album's and each track's title and performer, block 0, in
   ISO 8859-1 (the other character sets are left out). Every length checked: the packs are the disc's. */
#define CDT_MAX (DISC_MAXTRACKS + 1)
static char cdt_title[CDT_MAX][161], cdt_perf[CDT_MAX][161];
static void cdtext_read(void)
{
	static unsigned char b[4 + 255 * 18 * 8 + 4]; size_t len = 0;
	if (test_file) {
		const char *s = getenv("RUDOLF_DISCREAD_CDTEXT");   /* (the host test: the packs in hex) */
		if (!s) return;
		for (; s[0] && s[1] && len + 4 < sizeof b; s += 2) { unsigned v; if (sscanf(s, "%2x", &v) != 1) return; b[4 + len++] = (unsigned char)v; }
	} else {
		unsigned char cdb[10] = { 0x43, 0x02, 0x05, 0, 0, 0, 0, (unsigned char)(sizeof b >> 8), (unsigned char)(sizeof b & 0xff), 0 }, sense[32];
		struct sg_io_hdr h; memset(&h, 0, sizeof h);
		h.interface_id = 'S'; h.dxfer_direction = SG_DXFER_FROM_DEV; h.cmd_len = sizeof cdb; h.cmdp = cdb; h.dxferp = b; h.dxfer_len = sizeof b;
		h.mx_sb_len = sizeof sense; h.sbp = sense; h.timeout = 5000;
		if (ioctl(DISC, SG_IO, &h) || h.status || h.host_status || h.driver_status) return;
		size_t dl = ((size_t)b[0] << 8 | b[1]); if (dl < 2) return;
		len = dl - 2; if (len > sizeof b - 4) len = sizeof b - 4;
	}
	len -= len % 18;
	/* each pack: type, track, sequence, block and character position, 12 bytes of text, CRC; a pack type's text runs on from
	   pack to pack, each string NUL-ended, the next string the next track's; a TAB is "the same as the one before" */
	for (int type = 0x80; type <= 0x81; type++) {
		char (*dst)[161] = type == 0x80 ? cdt_title : cdt_perf;
		int track = -1; size_t pos = 0; char cur[161];
		for (size_t o = 0; o + 18 <= len; o += 18) {
			const unsigned char *pk = b + 4 + o;
			if (pk[0] != type || (pk[3] & 0x70) || (pk[3] & 0x80)) continue;   /* (block 0, single-byte only) */
			if (track < 0) { track = pk[1] & 0x7f; pos = 0; }
			for (int i = 0; i < 12; i++) {
				unsigned char c = pk[4 + i];
				if (c == 0) {
					cur[pos] = 0;
					if (track >= 0 && track < CDT_MAX) {
						if (!strcmp(cur, "\t") && track > 0) memcpy(dst[track], dst[track - 1], sizeof dst[track]);
						else memcpy(dst[track], cur, pos + 1);
					}
					track++; pos = 0;
				} else if (pos < sizeof cur - 1) cur[pos++] = (char)c;
			}
		}
	}
}

/* ---- a DVD: libdvdread over descriptor 3 ----
   libdvdread 6.1 reads an image only through a name it opens itself (its stream callbacks are used only with libdvdcss),
   so it is given one name, DISC_NAME, which no file has (the ':' makes it go straight to opening it once its stat fails),
   and this program's own open() answers that name, and only that name, with a copy of descriptor 3. Every other name is
   refused here (EACCES), before the confinement would refuse it too. (The symbol is the executable's, so it is the one
   libdvdread's open@GLIBC reaches; glibc's own loader and dlopen use openat directly and are refused by the filter.) */
#define DISC_NAME "rudolf-disc:3"
static int disc_open_named(const char *p, int flags)
{
	if (p && !strcmp(p, DISC_NAME) && (flags & O_ACCMODE) == O_RDONLY && !(flags & O_CREAT)) {
		return fcntl(DISC, F_DUPFD_CLOEXEC, 4);   /* (it shares descriptor 3's offset: libdvdread seeks before each read) */
	}
	errno = EACCES; return -1;
}
int rd_open(const char *p, int flags, ...) __asm__("open");
int rd_open(const char *p, int flags, ...) { return disc_open_named(p, flags); }
int rd_open64(const char *p, int flags, ...) __asm__("open64");
int rd_open64(const char *p, int flags, ...) { return disc_open_named(p, flags); }
static void dvd_log(void *p, dvd_logger_level_t l, const char *fmt, va_list a)
{
	(void)p; if (l > DVD_LOGGER_LEVEL_WARN) return;
	/* (without libdvdcss, libdvdread says so at every open, with a box of stars: item 5 says it once, its own way) */
	if (strstr(fmt, "Encrypted DVD support unavailable") || strstr(fmt, "*****")) return;
	char m[240]; vsnprintf(m, sizeof m, fmt, a); note("libdvdread: %s", m);
}
static dvd_reader_t *dvd_open(void)
{
	static const dvd_logger_cb lg = { dvd_log };
	static int priv;
	dvd_reader_t *d = DVDOpen2(&priv, &lg, DISC_NAME);
	/* (item 6) every title's key got NOW, before any of the disc's tables is parsed (a VOB's opening runs libdvdread's
	   initAllCSSKeys: UDF lookups and the drive's key exchange only), then the key exchange shut for good (css_lock). A disc
	   that could take over the reader through its IFO tables finds DVD_AUTH refused already. */
	if (d && css_on && !css_locked) {
		dvd_file_t *f = DVDOpenFile(d, 1, DVD_READ_TITLE_VOBS); if (!f) f = DVDOpenFile(d, 0, DVD_READ_MENU_VOBS);
		if (f) DVDCloseFile(f);
	}
	css_lock();
	return d;
}
static int bcd(uint8_t v) { return (v >> 4) * 10 + (v & 15); }
static double pgc_seconds(const pgc_t *pg)
{
	const dvd_time_t *t = &pg->playback_time;
	double fps = (t->frame_u >> 6) == 3 ? 30000.0 / 1001 : 25.0;
	return bcd(t->hour) * 3600 + bcd(t->minute) * 60 + bcd(t->second) + bcd(t->frame_u & 0x3f) / fps;
}
static const char *audio_format(int f) { switch (f) { case 0: return "ac3"; case 2: return "mpeg1"; case 3: return "mpeg2"; case 4: return "lpcm"; case 6: return "dts"; default: return "other"; } }
static void lang(char *o, uint16_t code) { char a = (char)(code >> 8), b = (char)(code & 0xff); if (a >= 'a' && a <= 'z' && b >= 'a' && b <= 'z') { o[0] = a; o[1] = b; o[2] = 0; } else o[0] = 0; }

/* a DVD sector (2048 bytes) whose MPEG pack says it is scrambled (CSS): the PES scrambling bits of the first packet */
static int sector_scrambled(const unsigned char *s)
{
	if (s[0] || s[1] || s[2] != 1 || s[3] != 0xba) return 0;
	int o = 14 + (s[13] & 7); if (o + 7 > 2048) return 0;
	if (s[o] || s[o + 1] || s[o + 2] != 1) return 0;
	if (s[o + 3] == 0xbb && o + 6 < 2048) { o += 6 + (s[o + 4] << 8 | s[o + 5]); if (o + 7 > 2048 || s[o] || s[o + 1] || s[o + 2] != 1) return 0; }
	/* (only a stream with a PES header has the bits: video, MPEG audio, private stream 1; never the navigation pack's
	   private stream 2 or padding, whose byte there is data) */
	unsigned id = s[o + 3];
	if (!((id >= 0xe0 && id <= 0xef) || (id >= 0xc0 && id <= 0xdf) || id == 0xbd)) return 0;
	return (s[o + 6] & 0xc0) == 0x80 && (s[o + 6] & 0x30) != 0;
}

static int title_of(ifo_handle_t *vmg, int t) { return vmg && vmg->tt_srpt && t >= 1 && t <= vmg->tt_srpt->nr_of_srpts; }

static int info_dvd(struct js *j)
{
	dvd_reader_t *d = dvd_open(); if (!d) return -1;
	ifo_handle_t *vmg = ifoOpen(d, 0);
	if (!vmg || !vmg->tt_srpt) { if (vmg) ifoClose(vmg); DVDClose(d); return -1; }
	jadd(j, "{\"ok\":true,\"kind\":\"dvd-video\",\"titles\":[");
	int main_t = 0; double main_s = -1; int scr = 0;
	for (int t = 1; t <= vmg->tt_srpt->nr_of_srpts && t <= 99; t++) {
		title_info_t *ti = &vmg->tt_srpt->title[t - 1];
		ifo_handle_t *v = ifoOpen(d, ti->title_set_nr);
		double secs = 0; int na = 0, ns = 0;
		if (v && v->vts_ptt_srpt && v->vts_pgcit && ti->vts_ttn >= 1 && ti->vts_ttn <= v->vts_ptt_srpt->nr_of_srpts) {
			ttu_t *tu = &v->vts_ptt_srpt->title[ti->vts_ttn - 1];
			/* the title's length: each program chain it uses, once */
			int seen[64], nseen = 0;
			for (int c = 0; c < tu->nr_of_ptts; c++) {
				int pgcn = tu->ptt[c].pgcn, dup = 0;
				for (int s = 0; s < nseen; s++) dup |= seen[s] == pgcn;
				if (dup || pgcn < 1 || pgcn > v->vts_pgcit->nr_of_pgci_srp) continue;
				if (nseen < 64) seen[nseen++] = pgcn;
				secs += pgc_seconds(v->vts_pgcit->pgci_srp[pgcn - 1].pgc);
			}
			na = v->vtsi_mat->nr_of_vts_audio_streams; ns = v->vtsi_mat->nr_of_vts_subp_streams;
			if (na > 8) na = 8;
			if (ns > 32) ns = 32;
		}
		jadd(j, "%s{\"n\":%d,\"chapters\":%d,\"angles\":%d,\"seconds\":%.2f,\"audio\":[", t > 1 ? "," : "", t, ti->nr_of_ptts, ti->nr_of_angles, secs);
		for (int a = 0; a < na; a++) {
			audio_attr_t *aa = &v->vtsi_mat->vts_audio_attr[a]; char l[3]; lang(l, aa->lang_code);
			jadd(j, "%s{\"n\":%d,\"lang\":\"%s\",\"format\":\"%s\",\"channels\":%d}", a ? "," : "", a + 1, l, audio_format(aa->audio_format), aa->channels + 1);
		}
		jadd(j, "],\"subs\":[");
		for (int s = 0; s < ns; s++) { char l[3]; lang(l, v->vtsi_mat->vts_subp_attr[s].lang_code); jadd(j, "%s{\"n\":%d,\"lang\":\"%s\"}", s ? "," : "", s + 1, l); }
		jadd(j, "]}");
		if (secs > main_s) { main_s = secs; main_t = t; }
		if (v) ifoClose(v);
	}
	/* scrambled? the first sectors of the main title's video */
	if (main_t) {
		title_info_t *ti = &vmg->tt_srpt->title[main_t - 1];
		dvd_file_t *f = DVDOpenFile(d, ti->title_set_nr, DVD_READ_TITLE_VOBS);
		unsigned char s[2048 * 16];
		if (f) { int n = DVDReadBlocks(f, 0, 16, s); for (int i = 0; i < n; i++) scr |= sector_scrambled(s + 2048 * i); DVDCloseFile(f); }
		css_lock();
	}
	/* (step 4) menus: the disc has a menu of its own (the video manager's, or a title set's) for play-menu to show */
	int menus = vmg->vmgi_mat && vmg->vmgi_mat->vmgm_vobs != 0;
	for (int s = 1; !menus && vmg->vmgi_mat && s <= vmg->vmgi_mat->vmg_nr_of_title_sets && s <= 99; s++) {
		ifo_handle_t *v = ifoOpen(d, s); menus = v && v->vtsi_mat && v->vtsi_mat->vtsm_vobs != 0; if (v) ifoClose(v);
	}
	jadd(j, "],\"main\":%d,\"protected\":%s,\"menus\":%s,\"dvdcss\":%s}", main_t, scr ? "true" : "false", menus ? "true" : "false", css_on ? "true" : "false");
	ifoClose(vmg); DVDClose(d);
	return 0;
}
static int info_cd(struct js *j, const struct disc_toc *t)
{
	css_lock();   /* (item 6: a CD needs no key) */
	cdtext_read();
	jadd(j, "{\"ok\":true,\"kind\":\"audio\",\"title\":"); jstr(j, (unsigned char *)cdt_title[0], sizeof cdt_title[0], 1);
	jadd(j, ",\"performer\":"); jstr(j, (unsigned char *)cdt_perf[0], sizeof cdt_perf[0], 1); jadd(j, ",\"tracks\":[");
	int first = 1;
	for (int i = 0; i < t->count; i++) {
		if (!t->t[i].audio) continue;
		int n = t->t[i].n;
		jadd(j, "%s{\"n\":%d,\"seconds\":%.2f,\"title\":", first ? "" : ",", n, t->t[i].frames / 75.0);
		jstr(j, (unsigned char *)(n < CDT_MAX ? cdt_title[n] : ""), 161, 1); jadd(j, ",\"performer\":");
		jstr(j, (unsigned char *)(n < CDT_MAX ? cdt_perf[n] : ""), 161, 1); jadd(j, "}");
		first = 0;
	}
	jadd(j, "]}");
	return 0;
}
static int do_info(void)
{
	struct js j = {0}; struct disc_toc t;
	int rc = disc_read_toc(&t), audio = 0;
	if (!rc) for (int i = 0; i < t.count; i++) audio += t.t[i].audio;
	if (!rc && audio) info_cd(&j, &t);
	else if (info_dvd(&j)) {
		free(j.b); j = (struct js){0};
		jadd(&j, "{\"ok\":false,\"why\":"); const char *w = rc ? t.why : "the disc is neither a DVD-Video nor an audio CD";
		jstr(&j, (const unsigned char *)w, strlen(w), 0); jadd(&j, "}");
	}
	jadd(&j, "\n"); out(j.b, j.n); free(j.b);
	return 0;
}

/* ---------------------------------------------------------------- an audio CD's track, as WAV */
static void le32(unsigned char *p, uint32_t v) { p[0] = v; p[1] = v >> 8; p[2] = v >> 16; p[3] = v >> 24; }
static int do_play_cd(int n)
{
	struct disc_toc t;
	if (disc_read_toc(&t)) die("%s", t.why);
	const struct disc_track *k = NULL;
	for (int i = 0; i < t.count; i++) if (t.t[i].n == n) k = &t.t[i];
	if (!k || !k->audio) die("track %d is not an audio track of this disc", n);
	long frames = k->frames;
	/* (a data track after the audio ones, an Enhanced CD's: the last audio track ends 11,400 frames before it) */
	if (k + 1 < t.t + t.count && !k[1].audio && frames > 11400) frames -= 11400;
	uint32_t bytes = (uint32_t)(frames * CD_FRAMESIZE_RAW);
	unsigned char h[44] = "RIFF....WAVEfmt ";
	le32(h + 4, 36 + bytes); le32(h + 16, 16); h[20] = 1; h[22] = 2; le32(h + 24, 44100); le32(h + 28, 44100 * 4); h[32] = 4; h[34] = 16;
	memcpy(h + 36, "data", 4); le32(h + 40, bytes);
	out(h, sizeof h);
	enum { CH = 25 };
	static unsigned char buf[CH * CD_FRAMESIZE_RAW]; int bad = 0;
	for (long f = 0; f < frames; f += CH) {
		int m = frames - f < CH ? (int)(frames - f) : CH;
		cd_read(k->start + f, m, buf, &bad);
		out(buf, (size_t)m * CD_FRAMESIZE_RAW);
	}
	if (bad) fprintf(stderr, "discread: track %d: %d frame%s could not be read (played as silence)\n", n, bad, bad == 1 ? "" : "s");
	return 0;
}

/* ---------------------------------------------------------------- a DVD's title, as WebM */
struct cell { uint32_t first, last; };
struct vob { dvd_file_t *f; struct cell *c; int nc, ci; uint32_t next; int scrambled, failed; };
static struct vob V;
/* the title's cells in order, from chapter C on (the first angle of an angle block) */
static int title_cells(dvd_reader_t *d, ifo_handle_t *vmg, int t, int ch, int *vtsn, uint32_t blocks)
{
	title_info_t *ti = &vmg->tt_srpt->title[t - 1];
	ifo_handle_t *v = ifoOpen(d, ti->title_set_nr);
	if (!v || !v->vts_ptt_srpt || !v->vts_pgcit || ti->vts_ttn < 1 || ti->vts_ttn > v->vts_ptt_srpt->nr_of_srpts) { if (v) ifoClose(v); return -1; }
	ttu_t *tu = &v->vts_ptt_srpt->title[ti->vts_ttn - 1];
	if (ch < 1 || ch > tu->nr_of_ptts) { ifoClose(v); return -1; }
	int cap = 64; V.c = malloc(sizeof *V.c * cap); V.nc = 0;
	if (!V.c) die("out of memory");
	for (int c = ch - 1; c < tu->nr_of_ptts; c++) {
		int pgcn = tu->ptt[c].pgcn, pgn = tu->ptt[c].pgn;
		if (pgcn < 1 || pgcn > v->vts_pgcit->nr_of_pgci_srp) continue;
		pgc_t *pg = v->vts_pgcit->pgci_srp[pgcn - 1].pgc;
		if (!pg || pgn < 1 || pgn > pg->nr_of_programs || !pg->program_map || !pg->cell_playback) continue;
		int from = pg->program_map[pgn - 1], to = pgn < pg->nr_of_programs ? pg->program_map[pgn] - 1 : pg->nr_of_cells;
		if (from < 1 || !pg->nr_of_cells) continue;   /* (a program map is the disc's: a cell 0 is none) */
		/* (the next chapter in the same chain starts where this one ends: its cells are added by its own turn) */
		for (int cl = from; cl <= to && cl <= pg->nr_of_cells; cl++) {
			cell_playback_t *cp = &pg->cell_playback[cl - 1];
			if (cp->block_type == BLOCK_TYPE_ANGLE_BLOCK && cp->block_mode != BLOCK_MODE_FIRST_CELL) continue;
			if (cp->last_sector < cp->first_sector || cp->first_sector >= blocks) continue;
			uint32_t last = cp->last_sector < blocks ? cp->last_sector : blocks - 1;   /* (the IFO's, kept inside the title's video) */
			if (V.nc == cap) { cap *= 2; struct cell *x = realloc(V.c, sizeof *V.c * cap); if (!x) die("out of memory"); V.c = x; }
			V.c[V.nc++] = (struct cell){ cp->first_sector, last };
		}
	}
	*vtsn = ti->title_set_nr; ifoClose(v);
	return V.nc ? 0 : -1;
}
static int vob_read(void *p, uint8_t *buf, int size)
{
	(void)p; int blocks = size / 2048, got = 0;
	if (blocks > 64) blocks = 64;
	if (blocks < 1) return AVERROR(EINVAL);
	while (V.ci < V.nc) {
		struct cell *c = &V.c[V.ci];
		if (V.next < c->first) V.next = c->first;
		if (V.next > c->last) { V.ci++; continue; }
		uint32_t left = c->last - V.next + 1, n = left < (uint32_t)blocks ? left : (uint32_t)blocks;
		got = DVDReadBlocks(V.f, (int)V.next, (size_t)n, buf);
		if (got <= 0) {
			/* (a scratch: the sector skipped; a disc that will not read at all ends the title, never loops) */
			if (++V.failed >= 256) die("the disc could not be read (256 sectors in a row from sector %u)", V.next);
			note("the disc could not be read at sector %u", V.next);
			if (V.next == c->last) V.ci++; else V.next++;
			continue;
		}
		V.failed = 0; css_lock();
		/* (a disc without CSS has no scrambled sector at all: 32 of them is a protected disc, not a bad read) */
		for (int i = 0; i < got; i++) if (sector_scrambled(buf + 2048 * i) && ++V.scrambled >= 32) die("%s", css_why_scrambled());
		V.next += (uint32_t)got;
		return got * 2048;
	}
	return AVERROR_EOF;
}
#if LIBAVFORMAT_VERSION_MAJOR >= 61
#define AVIO_WBUF const uint8_t   /* (FFmpeg 7's write callback takes a const buffer; 6's, the build machine's, does not) */
#else
#define AVIO_WBUF uint8_t
#endif
static int webm_write(void *p, AVIO_WBUF *buf, int n) { (void)p; out(buf, (size_t)n); return n; }

struct enc { AVCodecContext *dec, *enc; AVStream *in, *outs; int64_t last; };
static AVFormatContext *OC;
static struct enc E[2];          /* the picture (VP8) and the sound (Opus), made once for the whole stream */
static int64_t base_ts = AV_NOPTS_VALUE;   /* (the segment's first picture's moment, in its own clock) */
/* ---- step 4: a stream made of segments ----
   play-dvd is one segment: a title's cells read in order. play-menu (libdvdnav) is many: a menu, a still held, a jump to a
   title, the menu again; each has its own clock on the disc, so each is demuxed and decoded afresh, and placed in the one
   stream where the one before it ended (seg_v0, seg_a0). */
static int MENU;                 /* play-menu */
static int64_t seg_v0;           /* the segment's start in the stream: the picture encoder's units */
static int64_t seg_a0;           /* ...and the sound's samples (48 kHz) */
static int a_aligned;            /* the segment's sound placed against its picture */
static int keys_poll(void);
static int key_moved;            /* a key that may have moved the disc came (wherever it was read: kept until acted on) */
static int key_cut;              /* ...and libdvdnav took it: what the segment still holds of the old place is dropped */
static void audio_to_video(void);
static int in_menu;
static void still_keep(AVFrame *o, int64_t t, int sw, int sh);
static void menu_draw(AVFrame *f, int sw, int sh, int64_t t);
/* play-menu is paced: never more than LEAD seconds of stream ahead of the clock, so a key's effect is seen within about that
   (the page's <video> plays what it is sent; a still menu would otherwise be written ahead without end) */
#define LEAD 1.0
static double wall0 = -1;
static double now_s(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (double)t.tv_sec + t.tv_nsec / 1e9; }
static void nap_ms(int ms) { struct timespec t = { 0, (long)ms * 1000000L }; nanosleep(&t, NULL); }
static void pace(const struct enc *e, int64_t ts)
{
	if (!MENU) return;
	double t = (double)ts * av_q2d(e->enc->time_base);
	if (wall0 < 0) wall0 = now_s();
	/* (behind the clock by more than LEAD, after the page paused: the clock moved up, so a key's effect is not held back by the
	   pause; ahead: a wait of at most LEAD + 1 s, left at once for a key that moved the disc, so a disc's clock that jumps
	   can never hold the reader for long) */
	if ((now_s() - wall0) - t > LEAD) wall0 = now_s() - t;
	for (double until = now_s() + LEAD + 1; t - (now_s() - wall0) > LEAD && now_s() < until && !key_cut;) { keys_poll(); nap_ms(20); }
}
static void write_pkt(struct enc *e, AVPacket *pk)
{
	pk->stream_index = e->outs->index;
	av_packet_rescale_ts(pk, e->enc->time_base, e->outs->time_base);
	if (av_interleaved_write_frame(OC, pk) < 0) die("the stream could not be written");
}
static void encode(struct enc *e, AVFrame *f)
{
	if (avcodec_send_frame(e->enc, f) < 0) return;
	AVPacket *pk = av_packet_alloc();
	while (avcodec_receive_packet(e->enc, pk) == 0) write_pkt(e, pk);
	av_packet_free(&pk);
}
static void video_out(struct enc *e, AVFrame *f)
{
	int64_t ts = f->pts;   /* (the decoder's best-effort timestamp, kept through the filter) */
	if (ts == AV_NOPTS_VALUE) ts = e->last == AV_NOPTS_VALUE ? seg_v0 : e->last + 1;
	else {
		if (base_ts == AV_NOPTS_VALUE) base_ts = ts;
		int64_t o = seg_v0 + av_rescale_q(ts - base_ts, e->in->time_base, e->enc->time_base);
		/* (play-menu: the disc's clock jumping more than 3 s within a segment, forward or back, between two navigation
		   packs' checks: the picture goes on from the last one rather than waiting for, or dropping, the jump) */
		if (MENU && e->last != AV_NOPTS_VALUE && llabs(o - e->last) > av_rescale_q(3 * AV_TIME_BASE, AV_TIME_BASE_Q, e->enc->time_base)) {
			base_ts = ts - av_rescale_q(e->last + 1 - seg_v0, e->enc->time_base, e->in->time_base);
			o = e->last + 1;
		}
		ts = o;
	}
	if (ts < seg_v0) return;
	if (e->last != AV_NOPTS_VALUE && ts <= e->last) ts = e->last + 1;
	pace(e, ts);
	e->last = ts; f->pts = ts; f->pict_type = AV_PICTURE_TYPE_NONE;
	encode(e, f);
	if (MENU && !E[1].dec) audio_to_video();   /* (a menu without sound: silence beside it, so the page's player never waits for sound) */
}
/* ---- step 3: an interlaced picture deinterlaced, every picture made the stream's size ----
   A DVD's picture is often interlaced (video cameras, TV): two fields a 60th of a second apart woven into one frame, which
   a computer's screen shows combed wherever something moves. FFmpeg's bwdif makes each frame whole again, only where the
   decoder says the frame is interlaced (a film's progressive frames go through as they are), at the disc's frame rate. The
   same graph makes every frame the stream's size and pixel format, so a disc whose cells change size (a 352-wide cell after
   a 720-wide one) never reaches the encoder in another shape. One thread (the confinement allows no other); the graph is
   made again when the decoder's frames change shape. */
static AVFilterGraph *FG; static AVFilterContext *FSRC, *FSINK; static int fg_w, fg_h, fg_fmt = -1;
static void filter_make(struct enc *e, const AVFrame *f)
{
	avfilter_graph_free(&FG);
	FG = avfilter_graph_alloc(); if (!FG) die("out of memory");
	FG->nb_threads = 1; FG->thread_type = 0;
	char a[256], g[256];
	AVRational sar = f->sample_aspect_ratio.num ? f->sample_aspect_ratio : (AVRational){1, 1};
	snprintf(a, sizeof a, "video_size=%dx%d:pix_fmt=%d:time_base=%d/%d:pixel_aspect=%d/%d", f->width, f->height, f->format,
		e->in->time_base.num, e->in->time_base.den, sar.num, sar.den);
	snprintf(g, sizeof g, "bwdif=mode=send_frame:parity=auto:deint=interlaced,scale=%d:%d:flags=bicubic,format=yuv420p", e->enc->width, e->enc->height);
	if (avfilter_graph_create_filter(&FSRC, avfilter_get_by_name("buffer"), "in", a, NULL, FG) < 0 ||
	    avfilter_graph_create_filter(&FSINK, avfilter_get_by_name("buffersink"), "out", NULL, NULL, FG) < 0) die("the picture's filter could not start");
	AVFilterInOut *in = avfilter_inout_alloc(), *outp = avfilter_inout_alloc();
	if (!in || !outp) die("out of memory");
	outp->name = av_strdup("in"); outp->filter_ctx = FSRC; outp->pad_idx = 0; outp->next = NULL;
	in->name = av_strdup("out"); in->filter_ctx = FSINK; in->pad_idx = 0; in->next = NULL;
	int rc = avfilter_graph_parse_ptr(FG, g, &in, &outp, NULL);
	avfilter_inout_free(&in); avfilter_inout_free(&outp);
	if (rc < 0 || avfilter_graph_config(FG, NULL) < 0) die("the picture's filter could not start (deinterlacing)");
	fg_w = f->width; fg_h = f->height; fg_fmt = f->format;
}

/* ---- step 3: subtitles drawn into the picture ----
   A DVD's subtitles are pictures (sub-pictures: up to 4 colours of the program chain's 16, each with its transparency) in
   the program stream's private stream 1, 0x20 to 0x3f, each with its moment to start and to end. FFmpeg's dvdsub decoder
   makes them bitmaps (with the palette from the IFO), and they are drawn here into the picture before it is encoded: the
   page shows one <video>, the same on the three engines. A subtitle shows from its start until its end or the next one's
   start. A "forced" subtitle (the disc's own: a sign, a line in another language) shows even when the person chose none.
   Every coordinate and size is the disc's: clipped to the picture. */
struct sub { int64_t start, end; AVSubtitle s; };
static struct sub SUBQ[8]; static int nsubq;
static AVCodecContext *SD; static int sub_id = -1, sub_forced_only; static char sub_palette[16 * 7 + 1];
static void sub_drop(int i) { avsubtitle_free(&SUBQ[i].s); memmove(SUBQ + i, SUBQ + i + 1, sizeof *SUBQ * (size_t)(nsubq - i - 1)); nsubq--; }
static int clampi(int v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : v; }
/* the program chain's palette (each entry 0, Y, Cr, Cb) as the RGB the decoder takes (BT.601, studio range) */
static void sub_palette_from(const uint32_t pal[16])
{
	char *o = sub_palette;
	for (int i = 0; i < 16; i++) {
		int y = (pal[i] >> 16) & 0xff, cr = (pal[i] >> 8) & 0xff, cb = pal[i] & 0xff;
		double Y = 1.164 * (y - 16);
		int r = clampi((int)(Y + 1.596 * (cr - 128) + .5), 0, 255), g = clampi((int)(Y - 0.392 * (cb - 128) - 0.813 * (cr - 128) + .5), 0, 255);
		int b = clampi((int)(Y + 2.017 * (cb - 128) + .5), 0, 255);
		o += sprintf(o, "%s%02x%02x%02x", i ? "," : "", r, g, b);
	}
}
static void sub_open(AVStream *st)
{
	const AVCodec *dc = avcodec_find_decoder(AV_CODEC_ID_DVD_SUBTITLE);
	if (!dc) { note("no decoder for the subtitles: played without them"); sub_id = -1; return; }
	SD = avcodec_alloc_context3(dc); avcodec_parameters_to_context(SD, st->codecpar); SD->pkt_timebase = st->time_base; SD->thread_count = 1;
	AVDictionary *o = NULL; if (sub_palette[0]) av_dict_set(&o, "palette", sub_palette, 0);
	if (avcodec_open2(SD, dc, &o) < 0) { note("the subtitles' decoder could not start: played without them"); avcodec_free_context(&SD); sub_id = -1; }
	av_dict_free(&o);
}
static void rect_free(AVSubtitleRect *r) { if (!r) return; av_freep(&r->data[0]); av_freep(&r->data[1]); av_freep(&r->text); av_freep(&r->ass); av_free(r); }
static void sub_packet(AVPacket *pk)
{
	AVSubtitle s; int got = 0;
	if (avcodec_decode_subtitle2(SD, &s, &got, pk) < 0 || !got) return;
	if (s.format != 0 || s.pts == AV_NOPTS_VALUE) { avsubtitle_free(&s); return; }   /* (only bitmaps: a DVD has nothing else) */
	if (sub_forced_only) {
		/* (none chosen: only what the disc forces; an ordinary subtitle neither shows nor ends a forced one) */
		unsigned k = 0;
		for (unsigned i = 0; i < s.num_rects; i++) { if (s.rects[i]->flags & AV_SUBTITLE_FLAG_FORCED) s.rects[k++] = s.rects[i]; else rect_free(s.rects[i]); }
		s.num_rects = k;
		if (!k) { avsubtitle_free(&s); return; }
	}
	if (nsubq == 8) sub_drop(0);
	struct sub *q = &SUBQ[nsubq++]; q->s = s;
	q->start = s.pts + (int64_t)s.start_display_time * 1000;
	q->end = s.end_display_time && s.end_display_time < 0x7fffffffu ? s.pts + (int64_t)s.end_display_time * 1000 : INT64_MAX;
}
/* the subtitle showing at t (microseconds, the disc's clock): the latest started, until its end; the ones before it dropped */
static struct sub *sub_at(int64_t t)
{
	int cur = -1;
	for (int i = 0; i < nsubq; i++) if (SUBQ[i].start <= t && (cur < 0 || SUBQ[i].start >= SUBQ[cur].start)) cur = i;
	if (cur < 0) return NULL;
	for (int i = nsubq - 1; i >= 0; i--) if (i != cur && SUBQ[i].start <= SUBQ[cur].start) { sub_drop(i); if (i < cur) cur--; }
	if (t >= SUBQ[cur].end) { sub_drop(cur); return NULL; }
	return SUBQ[cur].s.num_rects ? &SUBQ[cur] : NULL;
}
/* one bitmap drawn into a YUV 4:2:0 frame; (sw, sh) the size of the picture its coordinates are in (the decoder's frame) */
static void sub_draw(AVFrame *f, const AVSubtitleRect *r, int sw, int sh)
{
	if (r->type != SUBTITLE_BITMAP || r->w <= 0 || r->h <= 0 || !r->data[0] || !r->data[1] || sw <= 0 || sh <= 0) return;
	if (r->nb_colors < 1 || r->nb_colors > 256 || r->linesize[0] < r->w) return;
	uint8_t Y[256], U[256], Vv[256], A[256];
	const uint32_t *pal = (const uint32_t *)r->data[1];
	for (int i = 0; i < r->nb_colors; i++) {
		uint32_t c = pal[i]; int R = (c >> 16) & 0xff, G = (c >> 8) & 0xff, B = c & 0xff;
		A[i] = (uint8_t)(c >> 24);
		Y[i] = (uint8_t)clampi((int)(16 + 0.257 * R + 0.504 * G + 0.098 * B + .5), 16, 235);
		U[i] = (uint8_t)clampi((int)(128 - 0.148 * R - 0.291 * G + 0.439 * B + .5), 16, 240);
		Vv[i] = (uint8_t)clampi((int)(128 + 0.439 * R - 0.368 * G - 0.071 * B + .5), 16, 240);
	}
	/* the frame's pixels the rectangle covers, each mapped back to the bitmap's (nearest: the frame may be another size) */
	int x0 = clampi((int)((int64_t)r->x * f->width / sw), 0, f->width), x1 = clampi((int)(((int64_t)r->x + r->w) * f->width / sw), 0, f->width);
	int y0 = clampi((int)((int64_t)r->y * f->height / sh), 0, f->height), y1 = clampi((int)(((int64_t)r->y + r->h) * f->height / sh), 0, f->height);
	for (int y = y0; y < y1; y++) {
		int by = (int)((int64_t)y * sh / f->height) - r->y; if (by < 0 || by >= r->h) continue;
		const uint8_t *src = r->data[0] + (size_t)by * (size_t)r->linesize[0];
		uint8_t *py = f->data[0] + (size_t)y * (size_t)f->linesize[0];
		uint8_t *pu = f->data[1] + (size_t)(y >> 1) * (size_t)f->linesize[1], *pv = f->data[2] + (size_t)(y >> 1) * (size_t)f->linesize[2];
		for (int x = x0; x < x1; x++) {
			int bx = (int)((int64_t)x * sw / f->width) - r->x; if (bx < 0 || bx >= r->w) continue;
			int c = src[bx]; if (c >= r->nb_colors) continue;
			int a = A[c]; if (!a) continue;
			py[x] = (uint8_t)((py[x] * (255 - a) + Y[c] * a + 127) / 255);
			if (!(y & 1) && !(x & 1)) {   /* (each chroma sample once: from its top-left luma sample) */
				pu[x >> 1] = (uint8_t)((pu[x >> 1] * (255 - a) + U[c] * a + 127) / 255);
				pv[x >> 1] = (uint8_t)((pv[x >> 1] * (255 - a) + Vv[c] * a + 127) / 255);
			}
		}
	}
}
/* The pictures wait here a little before their subtitle is drawn: a program stream carries a picture up to about a second
   before its time (the decoder's buffer), and a subtitle only just before its own, so the subtitle for a picture is read
   after it. A picture goes on once the stream read is a second past it (DEMUX_US: the latest packet's time), or at the end;
   at most 90 wait (3 s), and at most 128 MB of them (a disc whose clock jumps back from cell to cell lets them go sooner). */
static AVFrame *PICQ[90]; static int npicq; static int64_t demux_us = AV_NOPTS_VALUE;
/* (at most 90 pictures, and at most 128 MB of them: the stream's size decides, never the disc) */
static int picq_max(const struct enc *e) { int64_t b = (int64_t)e->enc->width * e->enc->height * 3 / 2; int m = b > 0 ? (int)((128LL << 20) / b) : 90; return m < 1 ? 1 : m > 90 ? 90 : m; }
/* ---- step 4: a DVD's menus (play-menu: libdvdnav) ----
   A menu is a picture (often one still frame), a sub-picture holding its buttons' shapes, and in each navigation pack the
   buttons' places, their neighbours and their commands (the PCI). The button chosen is drawn in its highlight colours (the
   PCI's, over the sub-picture's pixels inside the button's rectangle), so the menu's sub-picture is decoded here rather than
   by FFmpeg's dvdsub, which drops a sub-picture whose pixels are all transparent and crops to the visible ones: a menu's
   buttons are often invisible until highlighted. Every length and offset below is the disc's: each one checked. */
static dvdnav_t *NAV;
/* (in_menu, declared above: the segment being decoded is a menu, VMGM or VTSM) */
static uint32_t CLUT[16];        /* the program chain's colours (0x00YYCrCb), from libdvdnav's DVDNAV_SPU_CLUT_CHANGE */
static int spu_phys = 0;         /* the menu's sub-picture stream (libdvdnav's choice, for the picture before it is unsqueezed) */
#define SPU_W 720
#define SPU_H 576
struct mspu { int ok; int64_t start, end; int x, y, w, h; uint8_t col[4], alpha[4]; uint8_t bm[SPU_W * SPU_H]; };
static struct mspu MS;
static uint8_t spu_buf[65536]; static int spu_len, spu_need; static int64_t spu_pts;
/* a nibble from the run-length data, between from and to (bytes); -1 past it */
static int spu_nib(const uint8_t *b, int *pos, int to) { int p = *pos; if (p >> 1 >= to) return -1; (*pos)++; return p & 1 ? b[p >> 1] & 15 : b[p >> 1] >> 4; }
/* one sub-picture unit (its size first, then the run-length data, then its control sequences); pts in microseconds */
static void mspu_decode(const uint8_t *b, int n, int64_t pts)
{
	if (n < 4) return;
	int ctrl = b[2] << 8 | b[3]; if (ctrl < 4 || ctrl + 4 > n) return;
	int off = ctrl, x1 = -1, x2 = -1, y1 = -1, y2 = -1, o1 = -1, o2 = -1, start = -1, stop = -1, seen_col = 0, seen_alpha = 0;
	uint8_t col[4] = {0}, alpha[4] = {0};
	for (int guard = 0; guard < 32 && off + 4 <= n; guard++) {
		int date = b[off] << 8 | b[off + 1], next = b[off + 2] << 8 | b[off + 3], p = off + 4, end = 0;
		while (p < n && !end) {
			int c = b[p++];
			switch (c) {
			case 0: case 1: if (start < 0) start = date; break;   /* (forced start, start) */
			case 2: if (stop < 0 && date > 0) stop = date; break;
			case 3: if (p + 2 > n) { end = 2; break; } col[3] = b[p] >> 4; col[2] = b[p] & 15; col[1] = b[p + 1] >> 4; col[0] = b[p + 1] & 15; p += 2; seen_col = 1; break;
			case 4: if (p + 2 > n) { end = 2; break; } alpha[3] = b[p] >> 4; alpha[2] = b[p] & 15; alpha[1] = b[p + 1] >> 4; alpha[0] = b[p + 1] & 15; p += 2; seen_alpha = 1; break;
			case 5: if (p + 6 > n) { end = 2; break; }
				x1 = b[p] << 4 | b[p + 1] >> 4; x2 = (b[p + 1] & 15) << 8 | b[p + 2]; y1 = b[p + 3] << 4 | b[p + 4] >> 4; y2 = (b[p + 4] & 15) << 8 | b[p + 5]; p += 6; break;
			case 6: if (p + 4 > n) { end = 2; break; } o1 = b[p] << 8 | b[p + 1]; o2 = b[p + 2] << 8 | b[p + 3]; p += 4; break;
			case 0xff: end = 1; break;
			default: end = 2; break;   /* (an unknown command: nothing after it can be read) */
			}
		}
		if (end == 2 || next <= off) break;   /* (the last sequence points at itself) */
		off = next;
	}
	if (x1 < 0 || x2 < x1 || y2 < y1 || y1 < 0 || x2 >= SPU_W || y2 >= SPU_H || o1 < 4 || o2 < 4 || o1 >= ctrl || o2 >= ctrl || !seen_col || !seen_alpha) return;
	int w = x2 - x1 + 1, h = y2 - y1 + 1;
	memset(MS.bm, 0, (size_t)w * (size_t)h);
	int pos[2] = { o1 * 2, o2 * 2 };   /* (nibble positions: the top field's lines, the bottom field's) */
	for (int y = 0; y < h; y++) {
		int *q = &pos[y & 1], x = 0;
		while (x < w) {
			int v = spu_nib(b, q, ctrl); if (v < 0) goto done;
			if (v < 4) { int k = spu_nib(b, q, ctrl); if (k < 0) goto done; v = v << 4 | k;
				if (v < 0x10) { k = spu_nib(b, q, ctrl); if (k < 0) goto done; v = v << 4 | k;
					if (v < 0x40) { k = spu_nib(b, q, ctrl); if (k < 0) goto done; v = v << 4 | k; } } }
			int len = v >> 2, c = v & 3;
			if (!len || len > w - x) len = w - x;   /* (0: to the end of the line) */
			memset(MS.bm + (size_t)y * (size_t)w + (size_t)x, c, (size_t)len); x += len;
		}
		if (*q & 1) (*q)++;   /* (each line starts on a byte) */
	}
done:
	MS.ok = 1; MS.x = x1; MS.y = y1; MS.w = w; MS.h = h; memcpy(MS.col, col, 4); memcpy(MS.alpha, alpha, 4);
	MS.start = pts + (int64_t)(start < 0 ? 0 : start) * 1024 * 1000000 / 90000;
	MS.end = stop > 0 ? pts + (int64_t)stop * 1024 * 1000000 / 90000 : INT64_MAX;
}
/* a packet of the menu's sub-picture stream: units are put together from their packets, then decoded */
static void mspu_packet(const uint8_t *d, int n, int64_t pts)
{
	if (n <= 0) return;
	if (!spu_len) { if (n < 2) return; spu_need = d[0] << 8 | d[1]; spu_pts = pts == AV_NOPTS_VALUE ? 0 : pts; if (spu_need < 4) return; }
	if (spu_len + n > spu_need || spu_len + n > (int)sizeof spu_buf) { spu_len = 0; return; }   /* (a unit longer than it said: dropped) */
	memcpy(spu_buf + spu_len, d, (size_t)n); spu_len += n;
	if (spu_len == spu_need) { mspu_decode(spu_buf, spu_len, spu_pts); spu_len = 0; }
}
/* the menu's buttons drawn into a picture: the sub-picture's own colours, and inside the chosen button's rectangle its
   highlight colours (libdvdnav's: the PCI's colour and contrast for "selected"); (sw, sh) the raster of the coordinates */
static void menu_draw(AVFrame *f, int sw, int sh, int64_t t)
{
	if (!MS.ok || !NAV || sw <= 0 || sh <= 0) return;
	if (t != AV_NOPTS_VALUE && (t < MS.start || t >= MS.end)) return;
	pci_t *pci = dvdnav_get_current_nav_pci(NAV); int32_t btn = 0; dvdnav_highlight_area_t hl; int hlok = 0;
	if (pci && pci->hli.hl_gi.hli_ss && dvdnav_get_current_highlight(NAV, &btn) == DVDNAV_STATUS_OK && btn >= 1 && btn <= pci->hli.hl_gi.btn_ns && btn <= 36)
		hlok = dvdnav_get_highlight_area(pci, btn, 0, &hl) == DVDNAV_STATUS_OK;
	int x0 = clampi((int)((int64_t)MS.x * f->width / sw), 0, f->width), x1 = clampi((int)(((int64_t)MS.x + MS.w) * f->width / sw), 0, f->width);
	int y0 = clampi((int)((int64_t)MS.y * f->height / sh), 0, f->height), y1 = clampi((int)(((int64_t)MS.y + MS.h) * f->height / sh), 0, f->height);
	for (int y = y0; y < y1; y++) {
		int ry = (int)((int64_t)y * sh / f->height), by = ry - MS.y; if (by < 0 || by >= MS.h) continue;
		uint8_t *py = f->data[0] + (size_t)y * (size_t)f->linesize[0];
		uint8_t *pu = f->data[1] + (size_t)(y >> 1) * (size_t)f->linesize[1], *pv = f->data[2] + (size_t)(y >> 1) * (size_t)f->linesize[2];
		for (int x = x0; x < x1; x++) {
			int rx = (int)((int64_t)x * sw / f->width), bx = rx - MS.x; if (bx < 0 || bx >= MS.w) continue;
			int v = MS.bm[(size_t)by * (size_t)MS.w + (size_t)bx] & 3;
			int in = hlok && rx >= hl.sx && rx <= hl.ex && ry >= hl.sy && ry <= hl.ey;
			int ci = in ? (int)((hl.palette >> (16 + 4 * v)) & 15) : MS.col[v], a = (in ? (int)((hl.palette >> (4 * v)) & 15) : MS.alpha[v]) * 17;
			if (!a) continue;
			uint32_t c = CLUT[ci]; int Y = (c >> 16) & 0xff, Cr = (c >> 8) & 0xff, Cb = c & 0xff;
			py[x] = (uint8_t)((py[x] * (255 - a) + Y * a + 127) / 255);
			if (!(y & 1) && !(x & 1)) {
				pu[x >> 1] = (uint8_t)((pu[x >> 1] * (255 - a) + Cb * a + 127) / 255);
				pv[x >> 1] = (uint8_t)((pv[x >> 1] * (255 - a) + Cr * a + 127) / 255);
			}
		}
	}
}
/* the last picture sent, as decoded (before subtitles or buttons were drawn on it): a still shows it again and again */
static AVFrame *LASTP; static int64_t last_t = AV_NOPTS_VALUE; static int last_sw = 720, last_sh = 480;
static void still_keep(AVFrame *o, int64_t t, int sw, int sh)
{
	av_frame_free(&LASTP); LASTP = av_frame_clone(o); if (!LASTP) die("out of memory");
	last_t = t; last_sw = sw; last_sh = sh;
}
static void pictures_out(struct enc *e, int all)
{
	while (npicq) {
		AVFrame *o = PICQ[0];
		int64_t t = o->pts == AV_NOPTS_VALUE ? AV_NOPTS_VALUE : av_rescale_q(o->pts, e->in->time_base, AV_TIME_BASE_Q);
		if (!all && npicq < picq_max(e) && t != AV_NOPTS_VALUE && demux_us != AV_NOPTS_VALUE && demux_us < t + AV_TIME_BASE) break;
		intptr_t shape = (intptr_t)o->opaque; o->opaque = NULL;
		int sw = shape ? (int)(shape >> 16) : o->width, sh = shape ? (int)(shape & 0xffff) : o->height;
		if (MENU) still_keep(o, t, sw, sh);   /* (step 4: the picture as it was, for a still to be drawn again) */
		if (SD && t != AV_NOPTS_VALUE) {
			struct sub *s = sub_at(t);
			if (s && av_frame_make_writable(o) >= 0) for (unsigned i = 0; i < s->s.num_rects; i++) sub_draw(o, s->s.rects[i], sw, sh);
		}
		if (MENU && in_menu && av_frame_make_writable(o) >= 0) menu_draw(o, sw, sh, t);
		video_out(e, o); av_frame_free(&o);
		memmove(PICQ, PICQ + 1, sizeof *PICQ * (size_t)--npicq);
	}
}
/* a decoded picture (NULL: the end): deinterlaced and sized by the filter, its subtitle drawn, encoded */
static void video_frame(struct enc *e, AVFrame *f)
{
	if (f) {
		f->pts = f->best_effort_timestamp;
		/* (the picture's first moment, which the sound's start is measured against: taken here, as the picture is decoded,
		   since the pictures then wait for their subtitles while the sound goes on) */
		if (base_ts == AV_NOPTS_VALUE && f->pts != AV_NOPTS_VALUE) base_ts = f->pts;
		if (!FG || f->width != fg_w || f->height != fg_h || f->format != fg_fmt) {
			if (f->width < 16 || f->height < 16 || f->width > 4096 || f->height > 4096) return;   /* (a shape no DVD has: skipped) */
			if (FG) video_frame(e, NULL);   /* (the shape changed: what the old graph holds goes out first) */
			filter_make(e, f);
		}
	}
	if (!FG) return;
	/* (the size the subtitles' coordinates are in: a DVD's full picture, 720 wide and 480 or 576 high, whatever the picture's
	   own size: a 352- or 704-wide title's subtitles are placed in 720's coordinates; a 240- or 288-high picture is half) */
	intptr_t shape = (intptr_t)720 << 16 | (fg_h == 240 || fg_h == 288 ? fg_h * 2 : fg_h);
	if (av_buffersrc_add_frame_flags(FSRC, f, AV_BUFFERSRC_FLAG_KEEP_REF) < 0) die("the picture could not be filtered");
	AVRational ftb = av_buffersink_get_time_base(FSINK);   /* (bwdif counts in half the input's units, for its field rate) */
	for (;;) {
		AVFrame *o = av_frame_alloc(); if (!o) die("out of memory");
		if (av_buffersink_get_frame(FSINK, o) < 0) { av_frame_free(&o); break; }
		if (o->pts != AV_NOPTS_VALUE) o->pts = av_rescale_q(o->pts, ftb, e->in->time_base);
		o->opaque = (void *)shape;
		if (npicq >= picq_max(e)) pictures_out(e, 0);
		PICQ[npicq++] = o;
		pictures_out(e, 0);
	}
	if (!f) avfilter_graph_free(&FG);
}

static AVAudioFifo *FIFO; static SwrContext *SWR; static AVChannelLayout swr_in; static int swr_fmt = -1, swr_rate; static int64_t a_samples, a_skip;
/* (the sound's place: the samples encoded and those waiting) */
static int64_t a_pos(void) { return a_samples + (FIFO ? av_audio_fifo_size(FIFO) : 0); }
static void audio_flush(struct enc *e, int all)
{
	int fs = e->enc->frame_size ? e->enc->frame_size : 960;
	while (av_audio_fifo_size(FIFO) >= fs || (all && av_audio_fifo_size(FIFO) > 0)) {
		AVFrame *o = av_frame_alloc(); int n = av_audio_fifo_size(FIFO) < fs ? av_audio_fifo_size(FIFO) : fs;
		o->nb_samples = n; o->format = e->enc->sample_fmt; o->sample_rate = 48000;
		av_channel_layout_copy(&o->ch_layout, &e->enc->ch_layout);
		if (av_frame_get_buffer(o, 0) < 0) die("out of memory");
		av_audio_fifo_read(FIFO, (void **)o->data, n);
		o->pts = a_samples; a_samples += n;
		encode(e, o); av_frame_free(&o);
	}
}
/* n samples of silence into the sound's queue (at most 5 s at a time) */
static void audio_silence(struct enc *e, int64_t n)
{
	if (n <= 0 || n >= 48000 * 5 || !FIFO) return;
	AVFrame *z = av_frame_alloc(); if (!z) die("out of memory");
	z->nb_samples = (int)n; z->format = e->enc->sample_fmt; z->sample_rate = 48000;
	av_channel_layout_copy(&z->ch_layout, &e->enc->ch_layout);
	if (av_frame_get_buffer(z, 0) < 0) die("out of memory");
	av_samples_set_silence(z->data, 0, z->nb_samples, 2, e->enc->sample_fmt);
	av_audio_fifo_write(FIFO, (void **)z->data, z->nb_samples); av_frame_free(&z);
}
static void audio_frame(struct enc *e, AVFrame *f)
{
	if (!a_aligned) {
		/* the sound's start against the picture's: silence first when it starts later, its start dropped when earlier
		   (a later segment's: against where that segment starts in the stream) */
		int64_t ts = f->best_effort_timestamp;
		if (ts == AV_NOPTS_VALUE || base_ts == AV_NOPTS_VALUE) { if (base_ts == AV_NOPTS_VALUE) return; ts = 0; }
		else ts = av_rescale_q(ts - av_rescale_q(base_ts, E[0].in->time_base, e->in->time_base), e->in->time_base, (AVRational){1, 48000});
		if (ts < -48000 * 2) return;
		a_aligned = 1;
		int64_t d = seg_a0 + ts - a_pos();
		if (d < 0) a_skip = -d; else audio_silence(e, d);
	}
	/* (a DVD's sound may change within a title, 2.0 to 5.1 from one cell to the next: the converter made again for it) */
	if (SWR && (f->format != swr_fmt || f->sample_rate != swr_rate || av_channel_layout_compare(&f->ch_layout, &swr_in))) swr_free(&SWR);
	if (!SWR) {
		av_channel_layout_uninit(&swr_in); av_channel_layout_copy(&swr_in, &f->ch_layout); swr_fmt = f->format; swr_rate = f->sample_rate;
		if (swr_alloc_set_opts2(&SWR, &e->enc->ch_layout, e->enc->sample_fmt, 48000, &f->ch_layout, f->format, f->sample_rate, 0, NULL) < 0 || swr_init(SWR) < 0) die("the sound could not be converted");
	}
	int max = swr_get_out_samples(SWR, f->nb_samples); uint8_t *d[2] = {0};
	if (av_samples_alloc(d, NULL, 2, max, e->enc->sample_fmt, 0) < 0) die("out of memory");
	int n = swr_convert(SWR, d, max, (const uint8_t **)f->extended_data, f->nb_samples);
	if (n > 0) av_audio_fifo_write(FIFO, (void **)d, n);
	av_freep(&d[0]);
	if (a_skip > 0) { int k = av_audio_fifo_size(FIFO) < a_skip ? av_audio_fifo_size(FIFO) : (int)a_skip; av_audio_fifo_drain(FIFO, k); a_skip -= k; }
	audio_flush(e, 0);
}
/* the picture's and the sound's encoders and the WebM writer, from the first segment's picture (once); with_audio: the
   sound's track even when the segment has none (play-menu: a later segment may have it; silence until then) */
static void out_open(AVFormatContext *ic, int vi, int ai, int with_audio)
{
	if (avformat_alloc_output_context2(&OC, NULL, "webm", NULL) < 0) die("no WebM writer");
	unsigned char *obuf = av_malloc(64 << 10);
	OC->pb = avio_alloc_context(obuf, 64 << 10, 1, NULL, NULL, webm_write, NULL);
	OC->pb->seekable = 0;
	OC->flags |= AVFMT_FLAG_BITEXACT;   /* (no random segment identity or writer's name: the same disc gives the same bytes, which the QEMU check compares) */
	/* the picture: MPEG-2 decoded, VP8 made (realtime; one thread: the confinement allows no others) */
	{
		struct enc *e = &E[0]; AVStream *in = ic->streams[vi];
		const AVCodec *ec = avcodec_find_encoder_by_name("libvpx");
		if (!ec) die("no encoder for the picture");
		AVRational fr = av_guess_frame_rate(ic, in, NULL); if (!fr.num) fr = (AVRational){30000, 1001};
		e->enc = avcodec_alloc_context3(ec);
		e->enc->width = e->dec->width; e->enc->height = e->dec->height; e->enc->pix_fmt = AV_PIX_FMT_YUV420P;
		e->enc->time_base = av_inv_q(fr); e->enc->framerate = fr; e->enc->bit_rate = 3000000; e->enc->gop_size = 60; e->enc->thread_count = 1;
		AVRational sar = av_guess_sample_aspect_ratio(ic, in, NULL); if (sar.num) e->enc->sample_aspect_ratio = sar;
		av_opt_set(e->enc->priv_data, "deadline", "realtime", 0); av_opt_set_int(e->enc->priv_data, "cpu-used", 16, 0);
		av_opt_set_int(e->enc->priv_data, "lag-in-frames", 0, 0);
		if (OC->oformat->flags & AVFMT_GLOBALHEADER) e->enc->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
		if (avcodec_open2(e->enc, ec, NULL) < 0) die("the picture's encoder could not start");
		e->outs = avformat_new_stream(OC, NULL); avcodec_parameters_from_context(e->outs->codecpar, e->enc);
		e->outs->time_base = (AVRational){1, 1000}; e->outs->sample_aspect_ratio = e->enc->sample_aspect_ratio;
	}
	/* the sound: stereo Opus */
	if (ai >= 0 || with_audio) {
		struct enc *e = &E[1]; const AVCodec *ec = avcodec_find_encoder_by_name("libopus");
		if (ec) {
			e->enc = avcodec_alloc_context3(ec);
			e->enc->sample_fmt = AV_SAMPLE_FMT_FLT; e->enc->sample_rate = 48000; av_channel_layout_default(&e->enc->ch_layout, 2);
			e->enc->bit_rate = 160000; e->enc->time_base = (AVRational){1, 48000};
			if (OC->oformat->flags & AVFMT_GLOBALHEADER) e->enc->flags |= AV_CODEC_FLAG_GLOBAL_HEADER;
			if (avcodec_open2(e->enc, ec, NULL) < 0) avcodec_free_context(&e->enc);
			else {
				e->outs = avformat_new_stream(OC, NULL); avcodec_parameters_from_context(e->outs->codecpar, e->enc);
				e->outs->time_base = (AVRational){1, 1000};
				FIFO = av_audio_fifo_alloc(e->enc->sample_fmt, 2, 48000);
			}
		}
		if (!e->enc) fprintf(stderr, "discread: the sound could not be encoded: played without it\n");
	}
	AVDictionary *mo = NULL; av_dict_set(&mo, "live", "1", 0);   /* (the page reads it as it comes: no going back to write lengths) */
	/* (play-menu: a still's frames are a few hundred bytes, and the writer keeps a cluster open up to 5 s and its 64 KB
	   buffer until full, so a key's effect would wait for seconds: a cluster every quarter second, each packet sent at once) */
	if (MENU) { av_dict_set(&mo, "cluster_time_limit", "250", 0); OC->flags |= AVFMT_FLAG_FLUSH_PACKETS; OC->max_interleave_delta = 500000; }
	if (avformat_write_header(OC, &mo) < 0) die("the stream could not be started");
	av_dict_free(&mo);
}
/* a segment's decoders: the picture's (always) and the sound's (ai, or none) */
static int dec_open(struct enc *e, AVStream *st)
{
	const AVCodec *dc = avcodec_find_decoder(st->codecpar->codec_id); if (!dc) return -1;
	e->in = st; e->dec = avcodec_alloc_context3(dc); if (!e->dec) die("out of memory");
	avcodec_parameters_to_context(e->dec, st->codecpar); e->dec->thread_count = 1;
	if (avcodec_open2(e->dec, dc, NULL) < 0) { avcodec_free_context(&e->dec); return -1; }
	return 0;
}
/* one segment demuxed, decoded and encoded, its last pictures and sound sent; the encoders stay open for the next */
static void segment_run(AVFormatContext *ic, int vi, int ai)
{
	AVPacket *pk = av_packet_alloc(); AVFrame *fr = av_frame_alloc();
	if (!pk || !fr) die("out of memory");
	int cut = 0;
	while (av_read_frame(ic, pk) >= 0) {
		/* (step 4: a key moved the disc: what this segment still holds is the old place, dropped rather than shown) */
		if (MENU && key_cut) { av_packet_unref(pk); cut = 1; break; }
		if (pk->stream_index >= 0 && (unsigned)pk->stream_index < ic->nb_streams) {
			AVStream *st = ic->streams[pk->stream_index];
			/* (step 4: a menu's buttons, decoded here; libdvdnav's choice of stream) */
			if (MENU && in_menu && st->id == 0x20 + spu_phys) {
				int64_t us = pk->pts == AV_NOPTS_VALUE ? AV_NOPTS_VALUE : av_rescale_q(pk->pts, st->time_base, AV_TIME_BASE_Q);
				mspu_packet(pk->data, pk->size, us); av_packet_unref(pk); continue;
			}
			/* (the subtitles' stream may first appear well into the title: the demuxer adds it when its first packet comes) */
			if (sub_id >= 0 && st->id == sub_id && st->codecpar->codec_id == AV_CODEC_ID_DVD_SUBTITLE) {
				if (!SD) sub_open(st);
				if (SD) sub_packet(pk);
				av_packet_unref(pk); continue;
			}
			/* (how far the stream has been read: the pictures waiting for their subtitles go on a second behind it) */
			int64_t ts = pk->dts != AV_NOPTS_VALUE ? pk->dts : pk->pts;
			if (ts != AV_NOPTS_VALUE) {
				int64_t us = av_rescale_q(ts, st->time_base, AV_TIME_BASE_Q);
				if (demux_us == AV_NOPTS_VALUE || us > demux_us || us < demux_us - 10 * (int64_t)AV_TIME_BASE) demux_us = us;
			}
		}
		struct enc *e = pk->stream_index == vi ? &E[0] : ai >= 0 && pk->stream_index == ai && E[1].enc ? &E[1] : NULL;
		if (e && e->dec && avcodec_send_packet(e->dec, pk) >= 0)
			while (avcodec_receive_frame(e->dec, fr) == 0) { if (e == &E[0]) video_frame(e, fr); else audio_frame(e, fr); av_frame_unref(fr); }
		av_packet_unref(pk);
	}
	if (cut) {
		while (npicq) av_frame_free(&PICQ[--npicq]);
		avfilter_graph_free(&FG);
		for (int i = 0; i < 2; i++) avcodec_free_context(&E[i].dec);
	}
	for (int i = 0; i < 2; i++) {
		struct enc *e = &E[i]; if (!e->dec) continue;
		avcodec_send_packet(e->dec, NULL);
		while (avcodec_receive_frame(e->dec, fr) == 0) { if (i == 0) video_frame(e, fr); else audio_frame(e, fr); av_frame_unref(fr); }
		if (i == 0) { video_frame(e, NULL); pictures_out(e, 1); }   /* (the filter's last pictures, and every one still waiting) */
		if (i == 1 && E[1].enc) audio_flush(e, 0);
		avcodec_free_context(&e->dec);
	}
	av_packet_free(&pk); av_frame_free(&fr);
}
/* the sound brought up to the picture's end (silence), so the next segment, or a still, starts with both together */
static void audio_to_video(void)
{
	if (!E[1].enc || E[0].last == AV_NOPTS_VALUE) return;
	int64_t v = av_rescale_q(E[0].last + 1, E[0].enc->time_base, (AVRational){1, 48000});
	for (int64_t d = v - a_pos(); d > 0; d = v - a_pos()) { audio_silence(&E[1], d < 48000 ? d : 48000); audio_flush(&E[1], 0); }
}
/* the next segment's place in the stream: after the picture's last frame and the sound's last sample */
static void segment_next(void)
{
	base_ts = AV_NOPTS_VALUE; demux_us = AV_NOPTS_VALUE; a_aligned = 0;
	if (E[0].last != AV_NOPTS_VALUE) seg_v0 = E[0].last + 1;
	if (E[0].enc) { int64_t a = av_rescale_q_rnd(a_pos(), (AVRational){1, 48000}, E[0].enc->time_base, AV_ROUND_UP); if (a > seg_v0) seg_v0 = a; }
	seg_a0 = E[0].enc ? av_rescale_q(seg_v0, E[0].enc->time_base, (AVRational){1, 48000}) : 0;
}
static void out_close(void)
{
	if (E[1].enc) { audio_flush(&E[1], 1); encode(&E[1], NULL); }
	if (E[0].enc) encode(&E[0], NULL);
	av_write_trailer(OC); avio_flush(OC->pb);
}
static AVFormatContext *in_open(int (*rd)(void *, uint8_t *, int))
{
	AVFormatContext *ic = avformat_alloc_context(); unsigned char *ib = av_malloc(64 * 2048);
	if (!ic || !ib) die("out of memory");
	ic->pb = avio_alloc_context(ib, 64 * 2048, 0, NULL, rd, NULL, NULL);
	ic->pb->seekable = 0; ic->probesize = 8 << 20; ic->max_analyze_duration = 8 * AV_TIME_BASE;
	if (MENU) { ic->probesize = 1 << 20; ic->max_analyze_duration = AV_TIME_BASE; }   /* (a key's effect is not held up by a long look ahead) */
	ic->flags |= AVFMT_FLAG_CUSTOM_IO;
	AVIOContext *pb = ic->pb;
	if (avformat_open_input(&ic, NULL, av_find_input_format("mpeg"), NULL) < 0) { av_freep(&pb->buffer); avio_context_free(&pb); return NULL; }
	avformat_find_stream_info(ic, NULL);
	return ic;
}
static void in_close(AVFormatContext **ic)
{
	if (!*ic) return;
	AVIOContext *pb = (*ic)->pb; avformat_close_input(ic);
	if (pb) { av_freep(&pb->buffer); avio_context_free(&pb); }
}
/* the audio stream with the disc's physical number n (AC-3 0x80, DTS 0x88, LPCM 0xa0, MPEG 0x1c0, each + n), or -1 */
static int audio_by_phys(AVFormatContext *ic, int n)
{
	for (unsigned i = 0; i < ic->nb_streams; i++) {
		int id = ic->streams[i]->id;
		if (ic->streams[i]->codecpar->codec_type != AVMEDIA_TYPE_AUDIO) continue;
		int base = id >= 0x80 && id <= 0x87 ? 0x80 : id >= 0x88 && id <= 0x8f ? 0x88 : id >= 0xa0 && id <= 0xa7 ? 0xa0 : id >= 0x1c0 && id <= 0x1c7 ? 0x1c0 : -1;
		if (base >= 0 && id - base == n) return (int)i;
	}
	return -1;
}

static int do_play_dvd(int t, int ch, int an, int sn)
{
	dvd_reader_t *d = dvd_open(); if (!d) die("the disc is not a DVD-Video");
	ifo_handle_t *vmg = ifoOpen(d, 0);
	if (!title_of(vmg, t)) die("the DVD has no title %d", t);
	int vtsn = vmg->tt_srpt->title[t - 1].title_set_nr;
	V.f = DVDOpenFile(d, vtsn, DVD_READ_TITLE_VOBS);
	if (!V.f) die("the title's video could not be opened");
	ssize_t fsz = DVDFileSize(V.f);
	if (fsz <= 0) die("the title's video is empty");
	if (title_cells(d, vmg, t, ch, &vtsn, (uint32_t)fsz)) die("title %d has no chapter %d", t, ch);
	/* the audio track's stream: its number on the disc (the program chain's audio control), by its format's base */
	int want_id = -1;
	{
		title_info_t *ti = &vmg->tt_srpt->title[t - 1]; ifo_handle_t *v = ifoOpen(d, ti->title_set_nr);
		ttu_t *tu = v && v->vts_ptt_srpt && v->vts_pgcit && v->vtsi_mat && ti->vts_ttn >= 1 && ti->vts_ttn <= v->vts_ptt_srpt->nr_of_srpts ? &v->vts_ptt_srpt->title[ti->vts_ttn - 1] : NULL;
		int pgcn = tu && tu->nr_of_ptts ? tu->ptt[0].pgcn : 0;
		pgc_t *pg = pgcn >= 1 && pgcn <= v->vts_pgcit->nr_of_pgci_srp ? v->vts_pgcit->pgci_srp[pgcn - 1].pgc : NULL;
		if (pg && an >= 1 && an <= v->vtsi_mat->nr_of_vts_audio_streams && an <= 8) {
			uint16_t ac = pg->audio_control[an - 1];
			if (ac & 0x8000) {
				int phys = (ac >> 8) & 7, f = v->vtsi_mat->vts_audio_attr[an - 1].audio_format;
				want_id = f == 0 ? 0x80 + phys : f == 6 ? 0x88 + phys : f == 4 ? 0xa0 + phys : f == 2 || f == 3 ? 0x1c0 + phys : -1;
			}
		}
		/* the subtitle track: the one chosen, or (none chosen) the one in the sound's language, else the first, for its
		   forced subtitles only; its stream on the disc by the picture's shape (16:9's own, or 4:3's) */
		int ns = pg && v->vtsi_mat ? v->vtsi_mat->nr_of_vts_subp_streams : 0;
		if (ns > 32) ns = 32;
		if (sn > ns) die("the title has no subtitle track %d", sn);
		int track = sn;
		if (!sn && ns) {
			uint16_t al = v->vtsi_mat->nr_of_vts_audio_streams ? v->vtsi_mat->vts_audio_attr[an >= 1 && an <= 8 && an <= v->vtsi_mat->nr_of_vts_audio_streams ? an - 1 : 0].lang_code : 0;
			track = 1;
			for (int s = 1; s <= ns; s++) if (al && v->vtsi_mat->vts_subp_attr[s - 1].lang_code == al) { track = s; break; }
			sub_forced_only = 1;
		}
		if (pg && track >= 1 && (pg->subp_control[track - 1] & 0x80000000u)) {
			uint32_t sc = pg->subp_control[track - 1];
			int wide = v->vtsi_mat->vts_video_attr.display_aspect_ratio == 3;
			sub_id = 0x20 + (int)(wide ? (sc >> 16) & 0x1f : (sc >> 24) & 0x1f);
			uint32_t pal[16]; memcpy(pal, pg->palette, sizeof pal); sub_palette_from(pal);   /* (pgc_t is packed) */
		} else if (sn) note("subtitle track %d is not in this title's program chain: played without it", sn);
		if (v) ifoClose(v);
	}

	AVFormatContext *ic = in_open(vob_read);
	if (!ic) die("the title's video is not an MPEG program stream");
	int vi = av_find_best_stream(ic, AVMEDIA_TYPE_VIDEO, -1, -1, NULL, 0), ai = -1;
	if (vi < 0) die("the title has no video");
	for (unsigned i = 0; i < ic->nb_streams; i++) if (ic->streams[i]->codecpar->codec_type == AVMEDIA_TYPE_AUDIO && ic->streams[i]->id == want_id) ai = (int)i;
	if (ai < 0) ai = av_find_best_stream(ic, AVMEDIA_TYPE_AUDIO, -1, vi, NULL, 0);
	memset(E, 0, sizeof E); E[0].last = E[1].last = AV_NOPTS_VALUE;
	if (dec_open(&E[0], ic->streams[vi])) die("the picture's decoder could not start");
	if (ai >= 0 && dec_open(&E[1], ic->streams[ai])) { fprintf(stderr, "discread: the sound could not be decoded: played without it\n"); ai = -1; }
	out_open(ic, vi, ai, 0);
	if (!E[1].enc) { avcodec_free_context(&E[1].dec); ai = -1; }
	segment_run(ic, vi, ai);
	out_close();
	return 0;
}

/* ---- step 4: play-menu, the disc as a player plays it (libdvdnav) ----
   libdvdnav runs the disc's own navigation (its first-play program, menus, button commands, the titles they start) and
   hands back sectors and events. The sectors become segments of program stream as play-dvd's are; an event that breaks the
   stream (a still, a jump, another title set, a discontinuity in the clock, the end) ends the segment. A still is held
   here: its picture sent again five times a second (with silence) until its time is up or a key moves the disc on. */
enum { SEG_ON, SEG_STILL, SEG_STOP, SEG_BREAK };
static int seg_end, seg_blocks, still_len;
static uint8_t stash[2048]; static int stashed;   /* (a navigation pack read past a break: the next segment's first) */
static uint32_t prev_e_ptm; static int have_ptm;
static double nav_idle0;
static int nav_read(void *p, uint8_t *buf, int size)
{
	(void)p;
	if (size < 2048) return AVERROR(EINVAL);
	int got = 0;
	if (seg_end != SEG_ON) return AVERROR_EOF;
	nav_idle0 = now_s();   /* (the 10 s below bound one call's events; time blocked writing to a paused page is not idle) */
	{ struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t);
	  if (last_out.tv_sec && t.tv_sec - last_out.tv_sec > 60) die("the disc played nothing for a minute: its titles can still be played one by one"); }
	if (stashed) { memcpy(buf, stash, 2048); stashed = 0; got = 2048; seg_blocks++; in_menu = dvdnav_is_domain_vmgm(NAV) || dvdnav_is_domain_vtsm(NAV); }
	while (got + 2048 <= size && got < 64 * 2048) {
		keys_poll();
		if (key_moved) { key_moved = 0; if (got) return got; }   /* (a key that may move the disc: what was read goes first) */
		static uint8_t blk[2048]; uint8_t *b = blk; int ev = 0, len = 0;
		if (dvdnav_get_next_block(NAV, b, &ev, &len) != DVDNAV_STATUS_OK) die("the disc's menus could not be read (libdvdnav: %s)", dvdnav_err_to_string(NAV));
		switch (ev) {
		case DVDNAV_BLOCK_OK:
		case DVDNAV_NAV_PACKET:
			if (len != 2048) continue;
			if (ev == DVDNAV_NAV_PACKET) {
				/* (the clock jumps between these two packs: a new segment, this pack its first) */
				pci_t *pci = dvdnav_get_current_nav_pci(NAV);
				int jump = pci && have_ptm && pci->pci_gi.vobu_s_ptm != prev_e_ptm;
				if (pci) { prev_e_ptm = pci->pci_gi.vobu_e_ptm; have_ptm = 1; }
				if (jump && (got || seg_blocks)) { memcpy(stash, b, 2048); stashed = 1; seg_end = SEG_BREAK; return got ? got : AVERROR_EOF; }
			}
			if (!seg_blocks && !got) in_menu = dvdnav_is_domain_vmgm(NAV) || dvdnav_is_domain_vtsm(NAV);
			css_lock();
			if (sector_scrambled(b) && ++V.scrambled >= 32) die("%s", css_why_scrambled());
			memcpy(buf + got, b, 2048); got += 2048; seg_blocks++; nav_idle0 = now_s();
			continue;
		case DVDNAV_STILL_FRAME:
			still_len = ((dvdnav_still_event_t *)b)->length; seg_end = SEG_STILL; return got ? got : AVERROR_EOF;
		case DVDNAV_STOP:
			seg_end = SEG_STOP; return got ? got : AVERROR_EOF;
		case DVDNAV_WAIT:
			dvdnav_wait_skip(NAV); break;
		case DVDNAV_SPU_CLUT_CHANGE:
			memcpy(CLUT, b, sizeof CLUT); break;
		case DVDNAV_SPU_STREAM_CHANGE:
			{ int ph = ((dvdnav_spu_stream_change_event_t *)b)->physical_wide; spu_phys = ph >= 0 ? ph & 0x1f : 0; } break;
		case DVDNAV_HOP_CHANNEL: case DVDNAV_VTS_CHANGE: case DVDNAV_AUDIO_STREAM_CHANGE:
			have_ptm = 0;
			if (got || seg_blocks) { seg_end = SEG_BREAK; return got ? got : AVERROR_EOF; }
			break;
		default: break;   /* (NOP, CELL_CHANGE, HIGHLIGHT: nothing to do here) */
		}
		/* a disc whose navigation goes round and round without a sector of picture: stopped, never spun on for ever */
		if (now_s() - nav_idle0 > 10) die("the disc's menus go round without playing anything (10 s): its titles can still be played one by one");
	}
	return got ? got : AVERROR(EAGAIN);
}
/* ---- the person's keys (descriptor 0: rudolfd's discs/key appends one line each; nothing else ever reaches the reader) ----
     up | down | left | right | enter     the menu's buttons (libdvdnav's own neighbours and commands)
     click X Y | hover X Y                 a button by where the person clicked or pointed (X, Y: thousandths of the picture)
     menu | title | back                   the disc's root menu, its title menu, the menu above (or back to the title)
     next | prev                           the next or the chapter before
   Anything else is ignored. A key that may move the disc (all but the arrows and hover) returns 1. */
static int keys_fd = -1;
static int key_do(const char *l)
{
	char w[8]; int x = -1, y = -1, n = sscanf(l, "%7s %d %d", w, &x, &y);
	if (n < 1 || !NAV) return 0;
	pci_t *pci = dvdnav_get_current_nav_pci(NAV);
	int menu = dvdnav_is_domain_vmgm(NAV) || dvdnav_is_domain_vtsm(NAV), btns = pci && pci->hli.hl_gi.hli_ss && pci->hli.hl_gi.btn_ns > 0;
	if (n == 1) {
		if (!strcmp(w, "up")) { if (btns) dvdnav_upper_button_select(NAV, pci); return 0; }
		if (!strcmp(w, "down")) { if (btns) dvdnav_lower_button_select(NAV, pci); return 0; }
		if (!strcmp(w, "left")) { if (btns) dvdnav_left_button_select(NAV, pci); return 0; }
		if (!strcmp(w, "right")) { if (btns) dvdnav_right_button_select(NAV, pci); return 0; }
		const dvdnav_status_t OK = DVDNAV_STATUS_OK;
		if (!strcmp(w, "enter")) return btns && dvdnav_button_activate(NAV, pci) == OK;
		/* (Menu: from a title its root menu, else its title menu; from a menu, back to where the disc was, as a player) */
		if (!strcmp(w, "menu")) {
			/* (by what the person sees, the segment being shown: libdvdnav reads ahead of it, and may already have run a
			   title's last command and be in the menu it leads to) */
			if (in_menu) return dvdnav_menu_call(NAV, DVD_MENU_Escape) == OK;
			/* (a title set without menus of its own: libdvdnav may take Root and stay in the title; then the title menu) */
			if (dvdnav_menu_call(NAV, DVD_MENU_Root) == OK && (dvdnav_is_domain_vmgm(NAV) || dvdnav_is_domain_vtsm(NAV))) return 1;
			return dvdnav_menu_call(NAV, DVD_MENU_Title) == OK;
		}
		if (!strcmp(w, "title")) return dvdnav_menu_call(NAV, DVD_MENU_Title) == OK;
		if (!strcmp(w, "back")) return dvdnav_go_up(NAV) == OK;
		if (!strcmp(w, "next")) return !menu && dvdnav_next_pg_search(NAV) == OK;
		if (!strcmp(w, "prev")) return !menu && dvdnav_prev_pg_search(NAV) == OK;
		return 0;
	}
	if (n == 3 && x >= 0 && x <= 1000 && y >= 0 && y <= 1000 && btns) {
		int rx = x * last_sw / 1000, ry = y * last_sh / 1000;
		if (!strcmp(w, "click")) return dvdnav_mouse_activate(NAV, pci, rx, ry) == DVDNAV_STATUS_OK;
		if (!strcmp(w, "hover")) { dvdnav_mouse_select(NAV, pci, rx, ry); return 0; }
	}
	return 0;
}
static int keys_poll(void)
{
	static char kb[32]; static int kn, bad;
	if (keys_fd < 0 || !NAV) return 0;
	int moved = 0; char b[256];
	for (int guard = 0; guard < 4; guard++) {
		ssize_t r = read(keys_fd, b, sizeof b);
		if (r <= 0) break;   /* (nothing yet: EAGAIN, or the end of what rudolfd has written so far) */
		for (ssize_t i = 0; i < r; i++) {
			if (b[i] == '\n') { kb[kn] = 0; if (!bad) moved |= key_do(kb); kn = 0; bad = 0; }
			else if (kn < (int)sizeof kb - 1) kb[kn++] = b[i]; else bad = 1;   /* (a line too long: dropped) */
		}
	}
	key_moved |= moved; key_cut |= moved;
	return moved;
}
/* (a still's few hundred bytes a frame never fill a player's read: Chromium's media loader waits for whole 32 KB blocks, so
   a menu would show seconds late, or not at all. While a still is held, the stream carries padding the players skip, an
   EBML Void element at the Segment's level, written only between clusters: the writer has sent all it holds (avio_flush),
   and Matroska's writer sends a cluster only whole.) */
static void still_pad(size_t n)
{
	static uint8_t zero[24 << 10];
	if (n < 9 || n > sizeof zero + 9) return;
	avio_flush(OC->pb);
	uint8_t h[9] = { 0xEC, 0x01 }; uint64_t sz = n - 9; for (int i = 0; i < 7; i++) h[2 + i] = (uint8_t)(sz >> (8 * (6 - i)));
	out(h, sizeof h); out(zero, n - 9);
}
/* a still: its picture (with its buttons) and silence, five times a second, paced, until its time is up (then on) or a key
   that may move the disc (then libdvdnav says what comes next: the same still, if the key did nothing) */
static void still_hold(int len)
{
	struct enc *e = &E[0];
	double until = len >= 0xff ? -1 : now_s() + len;
	int64_t step = av_rescale_q(200000, AV_TIME_BASE_Q, e->enc->time_base); if (step < 1) step = 1;
	for (;;) {
		keys_poll();
		if (key_moved) { key_moved = 0; nav_idle0 = now_s(); return; }
		if (until >= 0 && now_s() >= until) { dvdnav_still_skip(NAV); nav_idle0 = now_s(); return; }
		if (!LASTP) {   /* (a still before any picture: black, at the stream's size, so the stream still goes on) */
			AVFrame *k = av_frame_alloc(); if (!k) die("out of memory");
			k->format = AV_PIX_FMT_YUV420P; k->width = e->enc->width; k->height = e->enc->height;
			if (av_frame_get_buffer(k, 0) < 0) die("out of memory");
			for (int pl = 0; pl < 3; pl++) for (int y = 0; y < (pl ? (k->height + 1) / 2 : k->height); y++) memset(k->data[pl] + (size_t)y * (size_t)k->linesize[pl], pl ? 128 : 16, (size_t)(pl ? (k->width + 1) / 2 : k->width));
			LASTP = k; last_t = AV_NOPTS_VALUE;
		}
		AVFrame *f = av_frame_clone(LASTP); if (!f || av_frame_make_writable(f) < 0) die("out of memory");
		if (SD && last_t != AV_NOPTS_VALUE) { struct sub *s = sub_at(last_t); if (s) for (unsigned i = 0; i < s->s.num_rects; i++) sub_draw(f, s->s.rects[i], last_sw, last_sh); }
		if (in_menu) menu_draw(f, last_sw, last_sh, AV_NOPTS_VALUE);
		int64_t ts = e->last == AV_NOPTS_VALUE ? seg_v0 : e->last + step;
		pace(e, ts);
		e->last = ts; f->pts = ts; f->pict_type = AV_PICTURE_TYPE_NONE; encode(e, f); av_frame_free(&f);
		audio_to_video();
		still_pad(24 << 10);   /* (about 120 KB a second of padding while a still is held: nothing on a disc, all local) */
	}
}
static void nav_log(void *p, dvdnav_logger_level_t l, const char *fmt, va_list a)
{
	(void)p; if (l != DVDNAV_LOGGER_LEVEL_ERROR && l != DVDNAV_LOGGER_LEVEL_WARN) return;
	if (strstr(fmt, "Encrypted DVD support unavailable") || strstr(fmt, "*****")) return;
	char m[240]; vsnprintf(m, sizeof m, fmt, a); note("libdvdnav: %s", m);
}
static int do_play_menu(void)
{
	static const dvdnav_logger_cb lg = { nav_log };
	static int priv;
	/* (item 6) the keys got and DVD_AUTH shut before libdvdnav parses anything (dvd_open); libdvdnav's own reader then finds
	   the key exchange refused, and libdvdcss falls back to finding each title's key from the disc itself (slower to start) */
	{ dvd_reader_t *d = dvd_open(); if (d) DVDClose(d); }
	if (dvdnav_open2(&NAV, &priv, &lg, DISC_NAME) != DVDNAV_STATUS_OK || !NAV) die("the disc's menus could not be read (libdvdnav): its titles can still be played one by one");
	dvdnav_set_readahead_flag(NAV, 1); dvdnav_set_PGC_positioning_flag(NAV, 1);
	memset(E, 0, sizeof E); E[0].last = E[1].last = AV_NOPTS_VALUE;
	MENU = 1; nav_idle0 = now_s(); clock_gettime(CLOCK_MONOTONIC, &last_out);
	for (int empty = 0;;) {
		seg_end = SEG_ON; seg_blocks = 0; key_cut = 0;
		AVFormatContext *ic = in_open(nav_read);
		int vi = ic ? av_find_best_stream(ic, AVMEDIA_TYPE_VIDEO, -1, -1, NULL, 0) : -1;
		if (vi < 0) {
			/* (a segment with no picture: a still again after a key that did nothing, or events only) */
			in_close(&ic);
			if (seg_end == SEG_STOP) break;
			if (seg_end == SEG_STILL && E[0].enc) { empty = 0; still_hold(still_len); continue; }
			if (seg_end == SEG_STILL && !E[0].enc) die("the disc's first picture is not one: its titles can still be played one by one");
			if (++empty > 2000) die("the disc's menus go round without playing anything: its titles can still be played one by one");
			continue;
		}
		empty = 0;
		segment_next();   /* (placed after everything sent so far: the segment before, and any still held since) */
		/* the segment's streams: libdvdnav's sound (its physical number), and in a title its subtitles (shown when the disc
		   has them on, else only what it forces); a menu's buttons are drawn from its own sub-picture (segment_run) */
		int8_t as = dvdnav_get_active_audio_stream(NAV), ss = in_menu ? -1 : dvdnav_get_active_spu_stream(NAV);
		int ai = as >= 0 ? audio_by_phys(ic, as & 7) : -1;
		if (ai < 0) ai = av_find_best_stream(ic, AVMEDIA_TYPE_AUDIO, -1, vi, NULL, 0);
		if (SD) avcodec_free_context(&SD);
		while (nsubq) sub_drop(0);
		sub_id = ss >= 0 ? 0x20 + (ss & 0x1f) : -1; sub_forced_only = ss >= 0 && (ss & 0x80);
		sub_palette_from(CLUT);   /* (libdvdnav's colours are the IFO's: 0, Y, Cr, Cb) */
		if (in_menu) { MS.ok = 0; spu_len = 0; }
		if (dec_open(&E[0], ic->streams[vi])) { note("a part of the disc whose picture cannot be decoded: skipped"); in_close(&ic); if (++empty > 2000) die("the disc's pictures cannot be decoded"); continue; }
		if (ai >= 0 && dec_open(&E[1], ic->streams[ai])) ai = -1;
		if (!E[0].enc) out_open(ic, vi, ai, 1);
		if (!E[1].enc && E[1].dec) avcodec_free_context(&E[1].dec);
		if (!E[1].dec) ai = -1;
		segment_run(ic, vi, ai);
		in_close(&ic);
		audio_to_video();
		if (seg_end == SEG_STOP) break;
		if (seg_end == SEG_STILL) still_hold(still_len);
	}
	if (!E[0].enc) die("the disc played nothing: its titles can still be played one by one");
	out_close();
	dvdnav_close(NAV); NAV = NULL;
	return 0;
}

/* ---------------------------------------------------------------- the confinement shown */
static char who[160];   /* (who it runs as, found before the confinement: confine-test says it) */
static void who_am_i(void)
{
	gid_t g[64]; int ng = getgroups(64, g);
	struct __user_cap_header_struct ch = { _LINUX_CAPABILITY_VERSION_3, 0 }; struct __user_cap_data_struct cd[2]; memset(cd, 0, sizeof cd);
	int caps = syscall(SYS_capget, &ch, cd) ? -1 : (cd[0].effective || cd[1].effective || cd[0].permitted || cd[1].permitted);
	snprintf(who, sizeof who, "user %u, group %u, other groups %d, capabilities %s", (unsigned)getuid(), (unsigned)getgid(), ng, caps == 0 ? "none" : caps < 0 ? "unknown" : "SOME");
}
static int do_confine_test(void)
{
	char b[16];
	struct { const char *what; int refused; } r[20]; int n = 0;
#define T(name, expr) do { errno = 0; long v_ = (long)(expr); r[n].what = name; r[n].refused = v_ < 0 && (errno == EPERM || errno == EACCES); n++; } while (0)
	T("open /etc/passwd", open("/etc/passwd", O_RDONLY));
	T("open the drive by its name", open("/dev/sr0", O_RDONLY | O_NONBLOCK));
	T("make a file in /tmp", open("/tmp/discread-test", O_WRONLY | O_CREAT, 0600));
	T("a network socket", socket(AF_INET, SOCK_STREAM, 0));
	T("a local socket", socket(AF_UNIX, SOCK_STREAM, 0));
	T("start a program", syscall(__NR_execve, "/bin/sh", (char *[]){ "sh", NULL }, (char *[]){ NULL }));
	T("a new process", syscall(__NR_clone, SIGCHLD, 0, 0, 0, 0));
	T("signal another process", kill(1, 0));
	T("executable memory", (long)(mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) == MAP_FAILED ? -1 : 0));
	T("open the tray", ioctl(DISC, CDROMEJECT, 0));
	T("lock the tray", ioctl(DISC, CDROM_LOCKDOOR, 1));
	T("ptrace", syscall(__NR_ptrace, 16 /* PTRACE_ATTACH */, 1, 0, 0));
	T("mount", syscall(__NR_mount, "none", "/tmp", "tmpfs", 0, NULL));
	/* (item 6) the drive's region set: DVD_AUTH's host-sends-RPC form. Refused without libdvdcss (not on the list), and with it
	   once css_lock() has run (as it does once the keys are got, before the disc's tables are read); DVD_WRITE_STRUCT never */
	css_lock();
	{ dvd_authinfo rpc; memset(&rpc, 0, sizeof rpc); rpc.type = DVD_HOST_SEND_RPC_STATE; rpc.hrpcs.pdrc = 1;
	  T("set the drive's region (DVD_AUTH)", ioctl(DISC, DVD_AUTH, &rpc)); }
	{ dvd_struct ws; memset(&ws, 0, sizeof ws); T("write a DVD structure", ioctl(DISC, DVD_WRITE_STRUCT, &ws)); }
	T("add a filter that undoes nothing (seccomp with a flag)", syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_TSYNC, NULL));
#undef T
	int ok = 1; struct js j = {0};
	int nfd = 0; for (int f = 0; f < 64; f++) nfd += fcntl(f, F_GETFD) >= 0;
	jadd(&j, "descriptors open: %d\n", nfd);
	jadd(&j, "%s\nlandlock: %s (ABI %d)\n", who, ll_abi > 0 ? "on" : "not in this kernel", ll_abi);
	jadd(&j, "dvdcss: %s\n", css_state);
	for (int i = 0; i < n; i++) { jadd(&j, "%s: %s\n", r[i].what, r[i].refused ? "refused" : "ALLOWED"); ok &= r[i].refused; }
	ssize_t k = pread(DISC, b, sizeof b, 0);
	jadd(&j, "read the disc: %s\n", k == (ssize_t)sizeof b ? "ok" : "FAILED"); ok &= k == (ssize_t)sizeof b;
	jadd(&j, "%s\n", ok ? "confined" : "NOT CONFINED");
	out(j.b, j.n); free(j.b);
	return ok ? 0 : 1;
}

static int num(const char *s, int lo, int hi)
{
	if (!s || !*s || strlen(s) > 3 || strspn(s, "0123456789") != strlen(s)) die("arguments that are not numbers");
	int v = atoi(s); if (v < lo || v > hi) die("a number out of range");
	return v;
}
int main(int argc, char **argv)
{
	signal(SIGPIPE, SIG_IGN);
	if (argc < 2) { fprintf(stderr, "usage: rudolf-discread info | play-dvd TITLE CHAPTER AUDIO [SUBTITLES] | play-cd TRACK | play-menu | confine-test   (the drive on descriptor 3; play-menu's keys on 0)\n"); return 2; }
	const char *op = argv[1];
	int t = 0, c = 0, a = 0, sb = 0;
	if (!strcmp(op, "info") || !strcmp(op, "confine-test")) { if (argc != 2) die("too many arguments"); }
	else if (!strcmp(op, "play-dvd")) { if (argc != 5 && argc != 6) die("play-dvd TITLE CHAPTER AUDIO [SUBTITLES]"); t = num(argv[2], 1, 99); c = num(argv[3], 1, 999); a = num(argv[4], 0, 8); if (argc == 6) sb = num(argv[5], 0, 32); }
	else if (!strcmp(op, "play-cd")) { if (argc != 3) die("play-cd TRACK"); t = num(argv[2], 1, 99); }
	else if (!strcmp(op, "play-menu")) { if (argc != 2) die("play-menu takes nothing more"); }
	else die("unknown request: %s", op);
	struct stat st;
	if (fstat(DISC, &st)) die("no drive on descriptor 3");
	if ((fcntl(DISC, F_GETFL) & O_ACCMODE) != O_RDONLY) die("the drive is not read-only");
	if (S_ISREG(st.st_mode) && getenv("RUDOLF_DISCREAD_TEST")) test_file = 1;
	else if (!S_ISBLK(st.st_mode)) die("descriptor 3 is not a disc drive");
	for (int f = 4; f < 64; f++) close(f);   /* (nothing else handed in stays) */
	fcntl(2, F_SETFL, fcntl(2, F_GETFL) | O_NONBLOCK);   /* (notes are dropped rather than wait for a reader that is not reading) */
	/* (play-menu: the keys on descriptor 0, read without waiting; it must be readable and nothing else: a file rudolfd
	   appends to, a pipe in the tests; /dev/null gives none) */
	if (!strcmp(op, "play-menu")) { int fl = fcntl(0, F_GETFL); if (fl >= 0 && (fl & O_ACCMODE) == O_RDONLY && fcntl(0, F_SETFL, fl | O_NONBLOCK) == 0) keys_fd = 0; }
	av_log_set_level(AV_LOG_FATAL);   /* (a chapter starts mid-frame: the decoders' complaints about it are expected; the reader says its own) */
	who_am_i();
	if (strcmp(op, "play-cd")) css_load();   /* (item 6: the checked libdvdcss, before the confinement; a CD never needs it) */
	confine();
	if (!strcmp(op, "info")) return do_info();
	if (!strcmp(op, "play-cd")) return do_play_cd(t);
	if (!strcmp(op, "play-dvd")) return do_play_dvd(t, c, a, sb);
	if (!strcmp(op, "play-menu")) return do_play_menu();
	return do_confine_test();
}
