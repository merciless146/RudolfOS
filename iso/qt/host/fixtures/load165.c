/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): the loads the desktop is timed beside, what they get done meanwhile, and who goes first.
 * Tests only, never part of a release (sb/lag165_q.py, host/lag165_t.sh).
 *   load165 burn FILE [N]     N programs that only compute, each in a session of its own (as programs started from a menu are), until killed;
 *                             a step (about 1 ms of work) done adds one to FILE
 *   load165 own FILE [N]      the same, in the session it is started from (a page of the desktop's own)
 *   load165 build FILE [N]    N of what a build is: one short program after another (each touches 8 MB and computes about 5 ms); each adds one
 *   load165 game FILE         a game: 60 frames a second, 6 ms of work each; FILE counts the frames, and those later than 33 ms after the last
 *   load165 count FILE        prints FILE's two counts
 *   load165 prio NICE AUTO PID...   every thread of each PID to that nice, what it starts back at 0 (reset on fork), and its session's
 *                             share among sessions (autogroup) to AUTO ("-": left)
 *   load165 first CMD ...     CMD as a real-time program (FIFO 10): the measuring itself is never what waits
 *   gcc -O2 -Wall [-static] -o load165 load165.c                                                       GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <dirent.h>
#include <fcntl.h>
#include <sched.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static double cpu_ms(void) { struct timespec t; clock_gettime(CLOCK_THREAD_CPUTIME_ID, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static volatile uint64_t sink;
static void work(double ms) { double e = cpu_ms() + ms; do for (int i = 0; i < 20000; i++) sink = sink * 6364136223846793005ull + 1; while (cpu_ms() < e); }
/* (a set amount of work, not of time: what is counted is what got done) */
static void step(void) { for (int i = 0; i < 1000000; i++) sink = sink * 6364136223846793005ull + 1; }
static uint64_t *counts(const char *f, int make)
{
	int fd = open(f, make ? O_RDWR | O_CREAT | O_TRUNC : O_RDONLY, 0644); if (fd < 0 || (make && ftruncate(fd, 4096))) { perror(f); exit(2); }
	uint64_t *p = mmap(NULL, 4096, make ? PROT_READ | PROT_WRITE : PROT_READ, MAP_SHARED, fd, 0); if (p == MAP_FAILED) { perror(f); exit(2); } close(fd); return p;
}
int main(int argc, char **argv)
{
	const char *w = argc > 2 ? argv[1] : "";
	if (!strcmp(w, "count")) { uint64_t *c = counts(argv[2], 0); printf("%llu %llu\n", (unsigned long long)c[0], (unsigned long long)c[1]); return 0; }
	if (!strcmp(w, "first")) { struct sched_param p = { .sched_priority = 10 }; if (sched_setscheduler(0, SCHED_FIFO | SCHED_RESET_ON_FORK, &p)) { perror("load165: first"); return 2; } execvp(argv[2], argv + 2); perror(argv[2]); return 2; }
	if (!strcmp(w, "prio") && argc > 4) { int bad = 0;
		for (int i = 4; i < argc; i++) { char d[64]; snprintf(d, sizeof d, "/proc/%s/task", argv[i]); DIR *t = opendir(d); if (!t) { bad++; continue; } int n = 0;
			for (struct dirent *e; (e = readdir(t)); ) { int id = atoi(e->d_name); struct sched_param p = { 0 }; if (id < 1) continue; int pol = sched_getscheduler(id); if (pol != SCHED_OTHER && pol != (SCHED_OTHER | SCHED_RESET_ON_FORK)) continue;
				if (sched_setscheduler(id, SCHED_OTHER | SCHED_RESET_ON_FORK, &p) || setpriority(PRIO_PROCESS, id, atoi(argv[2]))) bad++; else n++; }
			closedir(t); snprintf(d, sizeof d, "/proc/%s/autogroup", argv[i]);
			if (strcmp(argv[3], "-")) { FILE *f = fopen(d, "w"); if (!f || fprintf(f, "%s", argv[3]) < 0 || fclose(f)) bad++; }
			printf("%s: %d threads%s", argv[i], n, i + 1 < argc ? ", " : "\n"); }
		return bad ? 1 : 0; }
	if (strcmp(w, "burn") && strcmp(w, "own") && strcmp(w, "build") && strcmp(w, "game")) { fprintf(stderr, "load165: burn|build|game|count FILE, prio NICE AUTO PID..., first CMD\n"); return 2; }
	uint64_t *c = counts(argv[2], 1); int n = argc > 3 ? atoi(argv[3]) : 1;
	for (int i = 0; i < n; i++) if (!fork()) { prctl(PR_SET_PDEATHSIG, SIGKILL); if (strcmp(w, "own")) setsid();
		if (!strcmp(w, "burn") || !strcmp(w, "own")) for (;;) { step(); __atomic_add_fetch(c, 1, __ATOMIC_RELAXED); }
		if (!strcmp(w, "build")) for (;;) { pid_t k = fork(); if (!k) { char *m = malloc(8 << 20); if (m) memset(m, 1, 8 << 20); for (int j = 0; j < 5; j++) step(); _exit(0); } if (k > 0) waitpid(k, NULL, 0); __atomic_add_fetch(c, 1, __ATOMIC_RELAXED); }
		double t = now_ms(), last = t;
		for (;;) { work(6); double e = now_ms(); if (e - last > 33.4) c[1]++; last = e; c[0]++; t += 1000 / 60.; double s = t - now_ms(); if (s > 0) usleep((useconds_t)(s * 1000)); else if (s < -50) t = now_ms(); }
	}
	for (;;) pause();
}
