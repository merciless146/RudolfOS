/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 3; again165_t.sh): how long a GLib program's main thread is away from its events: while it is, no key and no click is answered. Preloaded; between the
   end of one wait for events (GLib's poll) and the beginning of the next. LOOPHOLD=FILE: a line "WHEN MS" (CLOCK_MONOTONIC, ms) for each time of 1 ms or more, in FILE.PID.
   gcc -O2 -shared -fPIC -o loophold.so loophold.c -ldl        GPL-2.0-or-later */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/syscall.h>
#include <time.h>
#include <unistd.h>
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
int poll(struct pollfd *p, nfds_t n, int ms)
{
	static int (*real)(struct pollfd *, nfds_t, int); static FILE *f; static double last;
	if (!real) *(void **)&real = dlsym(RTLD_NEXT, "poll");
	Dl_info d; const char *l = getenv("LOOPHOLD");
	if (!l || getpid() != syscall(SYS_gettid) || !dladdr(__builtin_return_address(0), &d) || !d.dli_fname || !strstr(d.dli_fname, "libglib")) return real(p, n, ms);
	if (!f) { char b[600]; snprintf(b, sizeof b, "%s.%d", l, getpid()); f = fopen(b, "a"); if (!f) return real(p, n, ms); setvbuf(f, NULL, _IOLBF, 0); }
	double t = now(); if (last && t - last >= 1) fprintf(f, "%.1f %.1f\n", last, t - last);
	int k = real(p, n, ms); last = now(); return k;
}
