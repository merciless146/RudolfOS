/*
 * compswitch.h - the native desktop's compositor: may it draw, and what happens after it failed (1.6.5, docs/plan-1.6.5.md Part 11,
 * item 4; the design is there). Nothing here draws, and nothing here needs the compositor's code or X: rudolf-native (native-compsw.inc)
 * and Settings include it. The compositor runs in a process of its own (compguard.h), so that its end is never the desktop's.
 *
 *   comp_wanted(acct, &why)   1: the compositor may start; 0: no, and why (a word of COMP_WHY). acct: the account's setting (1 on, 0 off,
 *                             -1 not chosen, or nobody signed in)
 *   comp_started()            called just before the first window is redirected: 0; -1: that could not be written down, so do not start
 *   comp_ok()                 the picture is right: some seconds after the start, and again whenever convenient (cheap)
 *   comp_failed(why)          it is off from here on; 1: noted as a failure, 0: not one that counts
 *   comp_stopped()            turned off by choice (the setting), not by a failure
 *   comp_again()              a person asks for it again after a failure
 *   comp_words(why)           why it is off, in plain words, for the health log
 *   comp_look(acct, &why, &n) for Settings: how it stands (COMP_OFF and why, COMP_NEXT, COMP_STARTING, COMP_ON), and nothing is changed by
 *                             looking (comp_wanted() is the desktop's alone: it counts starts and failures); n: the failures in a row
 * COMP_THREAD, defined before this: the compositor is a thread of the desktop's, not a process (see comp_state_no).
 *
 * The state is one line in ~/.rudolf-comp, a file of the desktop's own user. It can only ever keep the compositor OFF: no file there turns
 * on what the kernel's word, root's file or the account's setting turned off. A file that is not exactly as written here (broken, too long,
 * a link, another user's, writable by others) counts as "off". GPL-2.0-or-later.
 */
#ifndef COMPSWITCH_H
#define COMPSWITCH_H
#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/utsname.h>
#include <time.h>
#include <unistd.h>

/* THE ONE CONSTANT that decides what this build has. 0: there is no compositor:
   rudolf-native has nothing of it, and Settings › Display does not show its row. 1: it is there, off until an account turns it on, and the
   row is shown (since docs/compositor-1.6.5.md's third pull request). 2: the same, on by default: the owner's decision. */
#ifndef COMP_CORE
#define COMP_CORE 1
#endif
#ifndef COMP_CMDLINE
#define COMP_CMDLINE "/etc/rudolf/cmdline"          /* (the start-up options as the initramfs wrote them: never the boot menu's own text) */
#endif
#ifndef COMP_OFFFILE
#define COMP_OFFFILE "/persist/etc/rudolf-nocomp"   /* (root's) */
#endif
#ifndef COMP_BOOTID
#define COMP_BOOTID "/proc/sys/kernel/random/boot_id"
#endif
#ifndef COMP_LONG_S
#define COMP_LONG_S 600          /* a run this long, and right: the failures before it are forgotten */
#endif
#define COMP_FAILS_MAX 2         /* this many in a row: no longer tried by itself */
#define COMP_FN static __attribute__((unused))

enum { CW_NONE, CW_NOTBUILT, CW_KERNEL, CW_FILE, CW_SETTING, CW_STATE, CW_CRASH, CW_HANG, CW_BLACK, CW_START, CW_MEMORY, CW_ERROR, CW_SLOW, CW_REFUSED, CW_N };
static const char *const COMP_WHY[CW_N] = { "", "not-built", "kernel", "file", "setting", "state", "crash", "hang", "black", "start", "memory", "error", "slow", "refused" };
COMP_FN int comp_why(const char *w) { for (int i = 1; w && i < CW_N; i++) if (!strcmp(w, COMP_WHY[i])) return i; return CW_ERROR; }
COMP_FN const char *comp_words(const char *why)
{
	switch (why && *why ? comp_why(why) : CW_NONE) {
	case CW_NOTBUILT: return "this Rudolf OS has no compositor";
	case CW_KERNEL: return "the start-up option rudolf.nocomp turns it off";
	case CW_FILE: return "the file rudolf-nocomp in /persist/etc turns it off";
	case CW_SETTING: return "it is off in Settings, Display";
	case CW_STATE: return "its own note of how it went last time could not be read or written";
	case CW_CRASH: return "it ended by a fault";
	case CW_HANG: return "it stopped drawing while something on the screen changed";
	case CW_BLACK: return "the screen stayed black";
	case CW_START: return "it did not get through its first seconds";
	case CW_MEMORY: return "it took too much memory";
	case CW_ERROR: return "it ended by itself";
	case CW_SLOW: return "it was too slow";
	case CW_REFUSED: return "another program draws the screen, or the graphics server cannot do it";
	}
	return "";
}

/* the state: st 't' started and not confirmed yet, 'k' confirmed, 'o' off after a failure, 'a' a person asked for it again, '-' nothing going on */
typedef struct { char st; int fails, rest, why; uint32_t boot, build; long long at; } CompState;
static int comp_mine;            /* (this process started the compositor: a 't' in the file is its own) */
static long long comp_t0;        /* (when, monotonic seconds) */
static int comp_said;            /* (comp_ok: 1 confirmed, 2 the failures forgotten) */

COMP_FN long long comp_mono(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec; }
COMP_FN uint32_t comp_hash(uint32_t h, const void *p, size_t n) { const unsigned char *b = p; while (n--) h = (h ^ *b++) * 16777619u; return h; }
COMP_FN size_t comp_slurp(const char *p, char *b, size_t cap)
{
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NONBLOCK | O_NOCTTY); if (f < 0) return 0;
	size_t n = 0; ssize_t k; while (n < cap && ((k = read(f, b + n, cap - n)) > 0 || (k < 0 && errno == EINTR))) if (k > 0) n += (size_t)k;
	close(f); return n;
}
/* this start of the computer, and this Rudolf OS (its version, its kernel and this program): a failure is remembered against both; 0: not known */
COMP_FN uint32_t comp_boot(void) { char b[64]; size_t n = comp_slurp(COMP_BOOTID, b, sizeof b); uint32_t h = n ? comp_hash(2166136261u, b, n) : 0; return n && !h ? 1 : h; }
#ifndef COMP_BUILD
COMP_FN uint32_t comp_build(void)
{
	char b[64]; size_t n = comp_slurp("/usr/share/rudolf/VERSION", b, sizeof b); uint32_t h = comp_hash(2166136261u, b, n); struct utsname u; struct stat s;
	if (!uname(&u)) h = comp_hash(h, u.version, strlen(u.version));
	if (!stat("/usr/bin/rudolf-native", &s)) { long long v[2] = { s.st_size, s.st_mtime }; h = comp_hash(h, v, sizeof v); }
	return h;
}
#define COMP_BUILD comp_build()
#endif
COMP_FN int comp_path(char *p, size_t n, const char *end)
{
	const char *h = getenv("HOME"); if (!h || h[0] != '/') return -1;
	int k = snprintf(p, n, "%s/.rudolf-comp%s", h, end); return k > 0 && (size_t)k < n ? 0 : -1;
}
/* 1 read, 0 there is none (nothing ever failed), -1 there is one, and it is not ours or not whole */
COMP_FN int comp_read(CompState *s)
{
	memset(s, 0, sizeof *s); s->st = '-'; char p[PATH_MAX], b[161]; if (comp_path(p, sizeof p, "")) return -1;
	int f = open(p, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_NOCTTY | O_CLOEXEC); if (f < 0) return errno == ENOENT ? 0 : -1;
	struct stat t; size_t n = 0; ssize_t k = 0;
	if (fstat(f, &t) || !S_ISREG(t.st_mode) || t.st_uid != geteuid() || t.st_nlink != 1 || (t.st_mode & 022) || t.st_size < 1 || t.st_size >= (off_t)sizeof b) { close(f); return -1; }
	while (n < sizeof b - 1 && ((k = read(f, b + n, sizeof b - 1 - n)) > 0 || (k < 0 && errno == EINTR))) if (k > 0) n += (size_t)k;
	close(f); b[n] = 0; if (k < 0 || !n || strlen(b) != n) return -1;
	CompState r; char w[12]; int e = 0; memset(&r, 0, sizeof r);
	/* (every number's length is bounded, so none can overflow what holds it) */
	if (sscanf(b, "comp1 %c %1d %1d %11s %8x %8x %12lld\n%n", &r.st, &r.fails, &r.rest, w, &r.boot, &r.build, &r.at, &e) != 7 || !e || (size_t)e != n) return -1;
	if (!strchr("tkoa-", r.st) || r.fails < 0 || r.rest < 0) return -1;
	if (strcmp(w, "-")) { r.why = comp_why(w); if (strcmp(COMP_WHY[r.why], w)) return -1; }
	*s = r; return 1;
}
/* written anew beside it, on the disk before it takes the other's place: a start that takes the whole computer down is still remembered */
COMP_FN int comp_write(const CompState *s)
{
	char p[PATH_MAX], q[PATH_MAX], b[160]; if (comp_path(p, sizeof p, "") || comp_path(q, sizeof q, ".new")) return -1;
	int n = snprintf(b, sizeof b, "comp1 %c %d %d %s %08x %08x %lld\n", s->st, s->fails > 9 ? 9 : s->fails, s->rest, s->why ? COMP_WHY[s->why] : "-", s->boot, s->build, s->at);
	if (unlink(q) && errno != ENOENT) return -1;
	int f = open(q, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) return -1;
	int bad = write(f, b, (size_t)n) != n || fchmod(f, 0644) || fdatasync(f); if (close(f)) bad = 1;
	if (bad || rename(q, p)) { unlink(q); return -1; }
	return 0;
}
COMP_FN void comp_note_fail(CompState *s, int why)
{
	if (s->fails < 9) s->fails++;
	s->st = 'o'; s->why = why; s->rest = 1; s->boot = comp_boot(); s->build = COMP_BUILD; s->at = (long long)time(NULL);
}
/* the kernel's word: rudolf.nocomp, or rudolf.nocomp=1, a word by itself (=0 is not it) */
COMP_FN int comp_kernel_off(void)
{
	char b[4097]; size_t n = comp_slurp(COMP_CMDLINE, b, 4096); if (!n) n = comp_slurp("/proc/cmdline", b, 4096);
	b[n] = 0; char *sv = NULL; for (char *w = strtok_r(b, " \t\r\n", &sv); w; w = strtok_r(NULL, " \t\r\n", &sv)) if (!strcmp(w, "rudolf.nocomp") || !strcmp(w, "rudolf.nocomp=1")) return 1;
	return 0;
}
/* what the state says, brought up to date: a start that never got confirmed is a failure now; a start of the computer sat out is counted.
   0: it may be tried; else why not */
COMP_FN int comp_state_no(void)
{
	CompState s; int r = comp_read(&s); if (r < 0) return CW_STATE; if (!r) return 0;
	if (s.st == 't' && !comp_mine) { uint32_t was = s.boot; comp_note_fail(&s, CW_START); if (was != s.boot) s.rest = 0;   /* (found at the next start: this one is the one it sits out) */
		return comp_write(&s) ? CW_STATE : CW_START; }
#ifdef COMP_THREAD
	/* (the compositor a thread of the desktop's own: its fault ends the desktop, however long it had been right. The desktop started again
	   within the same start, and the one before did not say comp_stopped() as it left (on SIGTERM too): that is what happened) */
	if (s.st == 'k' && !comp_mine && s.boot == comp_boot()) { comp_note_fail(&s, CW_CRASH); return comp_write(&s) ? CW_STATE : CW_CRASH; }
#endif
	if (s.st != 'o') return 0;
	if (s.build != COMP_BUILD) { s.st = '-'; s.rest = 0; if (s.fails >= COMP_FAILS_MAX) s.fails = COMP_FAILS_MAX - 1; return comp_write(&s) ? CW_STATE : 0; }   /* (another Rudolf OS: one more try) */
	uint32_t b = comp_boot(); if (!b || s.boot == b) return s.why ? s.why : CW_ERROR;   /* (this very start) */
	if (s.fails >= COMP_FAILS_MAX) return s.why ? s.why : CW_ERROR;
	if (s.rest > 0) { s.rest--; s.boot = b; return comp_write(&s) ? CW_STATE : s.why ? s.why : CW_ERROR; }
	return 0;
}
COMP_FN int comp_wanted(int acct, const char **why)
{
	int w = CW_NONE; struct stat t;
	if (!COMP_CORE) w = CW_NOTBUILT;
	else if (comp_kernel_off()) w = CW_KERNEL;
	else if (!lstat(COMP_OFFFILE, &t) || (errno != ENOENT && errno != ENOTDIR)) w = CW_FILE;   /* (there, whatever it is; or it cannot be told) */
	else if (acct < 0 ? COMP_CORE < 2 : !acct) w = CW_SETTING;
	else w = comp_state_no();
	if (why) *why = COMP_WHY[w];
	return w == CW_NONE;
}
COMP_FN int comp_started(void)
{
	CompState s; if (comp_read(&s) < 0) return -1;
	s.st = 't'; s.rest = 0; if (s.why == CW_REFUSED) s.why = CW_NONE; s.boot = comp_boot(); s.build = COMP_BUILD; s.at = (long long)time(NULL); if (comp_write(&s)) return -1;
	comp_mine = 1; comp_t0 = comp_mono(); comp_said = 0; return 0;
}
COMP_FN void comp_ok(void)
{
	if (!comp_mine || comp_said == 2) return; int l = comp_mono() - comp_t0 >= COMP_LONG_S; if (comp_said && !l) return;
	CompState s; if (comp_read(&s) != 1) return;
	s.st = 'k'; if (l) { s.fails = 0; s.why = CW_NONE; } if (!comp_write(&s)) comp_said = l ? 2 : 1;
}
COMP_FN int comp_failed(const char *why)
{
	int w = comp_why(why); CompState s; int r = comp_read(&s), mine = comp_mine; comp_mine = 0;
	if (w == CW_REFUSED || w < CW_CRASH) { if (r == 1 && s.st == 't' && mine) { s.st = '-'; if (w == CW_REFUSED) s.why = w; comp_write(&s); } return 0; }   /* (nothing was drawn: no failure of its own; "refused" is kept for Settings to say) */
	if (r < 0) return 1;   /* (a file it cannot trust keeps it off by itself) */
	comp_note_fail(&s, w); comp_write(&s); return 1;
}
COMP_FN void comp_stopped(void)
{
	CompState s; if (comp_mine && comp_read(&s) == 1 && (s.st == 't' || s.st == 'k')) { s.st = '-'; comp_write(&s); }
	comp_mine = 0;
}
COMP_FN int comp_again(void)
{
	CompState s; int r = comp_read(&s); if (r < 0) memset(&s, 0, sizeof s); else if (!r || s.st != 'o') return 0;
	s.st = 'a'; s.rest = 0; return comp_write(&s);   /* (the failures stay counted: one more in a row, and only a person or an update brings it back) */
}
/* as comp_wanted() and comp_state_no(), in the same order, but only looked at: another process (Settings) may ask while it starts or runs */
enum { COMP_OFF, COMP_NEXT, COMP_STARTING, COMP_ON };   /* (COMP_NEXT: nothing keeps it off, and it has not started) */
COMP_FN int comp_look(int acct, const char **why, int *fails)
{
	int w = CW_NONE, is = COMP_NEXT; struct stat t; CompState s; memset(&s, 0, sizeof s);
	if (!COMP_CORE) w = CW_NOTBUILT;
	else if (comp_kernel_off()) w = CW_KERNEL;
	else if (!lstat(COMP_OFFFILE, &t) || (errno != ENOENT && errno != ENOTDIR)) w = CW_FILE;
	else if (acct < 0 ? COMP_CORE < 2 : !acct) w = CW_SETTING;
	else {
		int r = comp_read(&s); uint32_t b = comp_boot(); int now = b && s.boot == b;
		if (r < 0) w = CW_STATE;
		else if (!r) {}
		else if (s.st == 't') { if (now) is = COMP_STARTING; else w = CW_START; }
		else if (s.st == 'k') is = now ? COMP_ON : COMP_NEXT;
		else if (s.st == 'o') { if (s.build == COMP_BUILD && (!b || now || s.fails >= COMP_FAILS_MAX || s.rest > 0)) w = s.why ? s.why : CW_ERROR; }
		else if (s.why == CW_REFUSED && now) w = CW_REFUSED;
	}
	if (why) *why = COMP_WHY[w]; if (fails) *fails = s.fails;
	return w == CW_NONE ? is : COMP_OFF;
}
#endif
