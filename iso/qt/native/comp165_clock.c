/* 1.6.5 Part 11, item 2 (comppics165_t.js): a test's clock for rudolf-native, to hold a transition at a fixed moment.
 * LD_PRELOAD'ed into the test's own rudolf-native only (not into WebKit's helper processes, and never into the real
 * desktop): g_get_monotonic_time() is the clock Native's transitions read. The control file (COMP165_CLOCK) holds:
 *   F            freeze at the value now shown, write it to COMP165_CLOCK.now
 *   H <us>       hold at <us> (frozen)
 *   R <us>       run on from <us>, real time
 *   (no file or anything else: the real monotonic clock, untouched)
 * The status file gets the held value whenever the command changes. Test use only; no other process sees it. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

typedef long long gint64;
static gint64 (*real_gmt)(void);
static int inited, active;
static char ctl[512];
static int mode;            /* 0 real, 1 hold, 2 run */
static gint64 hold_v, run_v, run_real;
static char last[64];

static gint64 real_mono(void)
{
	struct timespec ts; clock_gettime(CLOCK_MONOTONIC, &ts);
	return (gint64)ts.tv_sec * 1000000 + ts.tv_nsec / 1000;
}
static void init_shim(void)
{
	inited = 1;
	real_gmt = (gint64 (*)(void))dlsym(RTLD_NEXT, "g_get_monotonic_time");
	const char *p = getenv("COMP165_CLOCK");
	if (!p || !*p) return;
	char exe[512]; ssize_t n = readlink("/proc/self/exe", exe, sizeof exe - 1);
	if (n <= 0) return; exe[n] = 0;
	const char *b = strrchr(exe, '/'); b = b ? b + 1 : exe;
	if (strstr(b, "WebKit") || strstr(b, "webprocess") || strstr(b, "WebProcess")) return;   /* WebKit's own helper processes: the real clock */
	snprintf(ctl, sizeof ctl, "%s", p);
	active = 1;
	mode = 0;
}
static void status(gint64 v)
{
	/* (written aside and renamed: the test never reads half a number) */
	char s[600], t[620]; snprintf(s, sizeof s, "%s.now", ctl); snprintf(t, sizeof t, "%s.tmp", s); FILE *f = fopen(t, "w");
	if (f) { fprintf(f, "%lld\n", v); fclose(f); rename(t, s); }
}
static void read_ctl(gint64 real)
{
	char s[600]; snprintf(s, sizeof s, "%s", ctl); FILE *f = fopen(s, "r");
	if (!f) { if (mode == 1 || mode == 2) { mode = 0; } return; }
	char buf[96] = {0}; size_t n = fread(buf, 1, sizeof buf - 1, f); fclose(f); buf[n] = 0;
	if (strlen(buf) > 60) buf[60] = 0;
	for (char *p = buf; *p; p++) if (*p == '\n' || *p == '\r') { *p = 0; break; }
	if (!buf[0] || !strcmp(buf, last)) return;   /* (empty or half a write: keep the mode as it was) */
	snprintf(last, sizeof last, "%s", buf);
	gint64 cur = mode == 2 ? run_v + (real - run_real) : mode == 1 ? hold_v : real;
	if (buf[0] == 'F') { mode = 1; hold_v = cur; status(hold_v); return; }
	if (buf[0] == 'H' && buf[1] == ' ') { mode = 1; hold_v = atoll(buf + 2); return; }
	if (buf[0] == 'R' && buf[1] == ' ') { mode = 2; run_v = atoll(buf + 2); run_real = real; return; }
	if (buf[0] == 'X') { mode = 0; return; }
	/* (anything else: a partial command; keep the mode) */
}
gint64 g_get_monotonic_time(void)
{
	if (!inited) init_shim();
	if (!active) { if (!real_gmt) real_gmt = (gint64 (*)(void))dlsym(RTLD_NEXT, "g_get_monotonic_time"); return real_gmt(); }
	gint64 real = real_mono();
	read_ctl(real);
	if (mode == 1) return hold_v;
	if (mode == 2) return run_v + (real - run_real);
	return real;
}
