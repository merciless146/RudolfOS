/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): the loads the desktop is timed beside, what they get done meanwhile, and who goes first.
 * Tests only, never part of a release (sb/lag165_q.py, host/lag165_t.sh).
 *   load165 burn FILE [N]     N programs that only compute, each in a session of its own (as programs started from a menu are), until killed;
 *                             a step (about 1 ms of work) done adds one to FILE
 *   load165 build FILE [N]    N of what a build is: one short program after another (each touches 8 MB and computes about 5 ms); each adds one
 *   load165 game FILE         a game: 60 frames a second, 6 ms of work each; FILE counts the frames, and those later than 33 ms after the last
 *   load165 copy FILE A B     file A copied to B, over and over; FILE counts the MB read. Each time both are on the disk, not in memory, before the next
 *   load165 write FILE B MB   B written with so many MB, over and over (a download, a recording); MB
 *   load165 scan FILE DIR     every file in DIR read, over and over (a search, a virus scan, a backup); MB, files
 *   load165 count FILE        prints FILE's two counts
 *   load165 folder DIR        a folder opened: every file in DIR read once, one after another; prints how long it took and how many
 *   load165 save DIR N        a small file saved N times (written, made sure of, given its name), a fifth of a second between; prints the median, the
 *                             slowest but one in twenty, and the slowest, in ms
 *   load165 prio NICE PID...  every thread of each PID to that priority
 *   load165 first CMD ...     CMD as a real-time program (FIFO 10): the measuring itself is never what waits
 *   gcc -O2 -Wall [-static] -o load165 load165.c                                                       GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <dirent.h>
#include <fcntl.h>
#include <ftw.h>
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
/* the disk's loads (disk165_q.py): a part of a file read or written at a time, and put out of memory at the end, so that the disk is what works */
static uint64_t *CNT; static char BUF[1 << 20];
static int put_out(int fd, int wr) { int e = wr ? fsync(fd) : 0; posix_fadvise(fd, 0, 0, POSIX_FADV_DONTNEED); return close(fd) | e; }
static int one_file(const char *f, const struct stat *st, int t, struct FTW *w)
{
	(void)st; (void)w; if (t != FTW_F) return 0;
	int fd = open(f, O_RDONLY); if (fd < 0) return 0;
	for (ssize_t n; (n = read(fd, BUF, sizeof BUF)) > 0; ) if (CNT) { static uint64_t b; b += n; CNT[0] = b >> 20; }
	if (CNT) CNT[1]++;
	return put_out(fd, 0) * 0;
}
static int by_size(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return x < y ? -1 : x > y; }
static void writes(const char *b, const char *a, uint64_t mb)
{
	int o = open(b, O_WRONLY | O_CREAT | O_TRUNC, 0644), i = a ? open(a, O_RDONLY) : -1; if (o < 0 || (a && i < 0)) { perror(b); exit(2); }
	for (uint64_t k = 0; a || k < mb; k++) { ssize_t n = a ? read(i, BUF, sizeof BUF) : (ssize_t)sizeof BUF; if (n <= 0) break; if (write(o, BUF, n) != n) { perror(b); exit(2); } CNT[0]++; }
	if (a) put_out(i, 0);
	if (put_out(o, 1)) { perror(b); exit(2); }
}
int main(int argc, char **argv)
{
	const char *w = argc > 2 ? argv[1] : "";
	if (!strcmp(w, "count")) { uint64_t *c = counts(argv[2], 0); printf("%llu %llu\n", (unsigned long long)c[0], (unsigned long long)c[1]); return 0; }
	if (!strcmp(w, "first")) { struct sched_param p = { .sched_priority = 10 }; if (sched_setscheduler(0, SCHED_FIFO | SCHED_RESET_ON_FORK, &p)) { perror("load165: first"); return 2; } execvp(argv[2], argv + 2); perror(argv[2]); return 2; }
	if (!strcmp(w, "prio") && argc > 3) { int bad = 0;
		for (int i = 3; i < argc; i++) { char d[64]; snprintf(d, sizeof d, "/proc/%s/task", argv[i]); DIR *t = opendir(d); if (!t) { bad++; continue; }
			for (struct dirent *e; (e = readdir(t)); ) { int id = atoi(e->d_name); if (id > 0 && setpriority(PRIO_PROCESS, id, atoi(argv[2]))) bad++; }
			closedir(t); }
		return bad ? 1 : 0; }
	if (!strcmp(w, "folder")) { static uint64_t c[2]; CNT = c; double t = now_ms(); nftw(argv[2], one_file, 16, FTW_PHYS); printf("%.1f %llu\n", now_ms() - t, (unsigned long long)c[1]); return 0; }
	if (!strcmp(w, "save") && argc > 3) { int n = atoi(argv[3]); double *d = calloc(n > 0 ? n : 1, sizeof *d); char a[512], b[512]; snprintf(a, sizeof a, "%s/save.tmp", argv[2]); snprintf(b, sizeof b, "%s/save.txt", argv[2]);
		for (int i = 0; i < n; i++) { double t = now_ms(); int fd = open(a, O_WRONLY | O_CREAT | O_TRUNC, 0644); if (fd < 0 || write(fd, BUF, 4096) != 4096 || fsync(fd) || close(fd) || rename(a, b)) { perror(a); return 2; } d[i] = now_ms() - t; usleep(200000); }
		qsort(d, n, sizeof *d, by_size); if (n > 0) printf("%.1f %.1f %.1f\n", d[n / 2], d[(int)(n * .95)], d[n - 1]);
		return 0; }
	if ((!strcmp(w, "copy") && argc > 4) || (!strcmp(w, "write") && argc > 4) || (!strcmp(w, "scan") && argc > 3)) {
		memset(BUF, 0x5a, sizeof BUF); CNT = counts(argv[2], 1);
		for (;;) if (*w == 'c') writes(argv[4], argv[3], 0); else if (*w == 'w') writes(argv[3], NULL, strtoull(argv[4], NULL, 10)); else if (nftw(argv[3], one_file, 16, FTW_PHYS)) { perror(argv[3]); return 2; } }
	if (strcmp(w, "burn") && strcmp(w, "build") && strcmp(w, "game")) { fprintf(stderr, "load165: burn|build|game|count FILE, prio NICE PID..., first CMD\n"); return 2; }
	uint64_t *c = counts(argv[2], 1); int n = argc > 3 ? atoi(argv[3]) : 1;
	for (int i = 0; i < n; i++) if (!fork()) { prctl(PR_SET_PDEATHSIG, SIGKILL); setsid();
		if (!strcmp(w, "burn")) for (;;) { step(); __atomic_add_fetch(c, 1, __ATOMIC_RELAXED); }
		if (!strcmp(w, "build")) for (;;) { pid_t k = fork(); if (!k) { char *m = malloc(8 << 20); if (m) memset(m, 1, 8 << 20); for (int j = 0; j < 5; j++) step(); _exit(0); } if (k > 0) waitpid(k, NULL, 0); __atomic_add_fetch(c, 1, __ATOMIC_RELAXED); }
		double t = now_ms(), last = t;
		for (;;) { work(6); double e = now_ms(); if (e - last > 33.4) c[1]++; last = e; c[0]++; t += 1000 / 60.; double s = t - now_ms(); if (s > 0) usleep((useconds_t)(s * 1000)); else if (s < -50) t = now_ms(); }
	}
	for (;;) pause();
}
