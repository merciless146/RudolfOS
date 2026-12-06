/* 1.6.3 (docs/plan-1.6.3.md Part 29, item 5): a stand-in for a heavy program, for wshold163_q.py's measurement in QEMU. It holds N MiB
   of memory as a program's is: a third random (pictures, compressed data: does not compress), a third text (compresses well), a third
   touched but mostly empty (as a program's buffers). SIGUSR1: it reads every page again (the program used once more after Restore) and
   writes "used SECONDS" to its file. memhog MIB FILE   (prints its pid to FILE first) */
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
static unsigned char *M; static size_t N; static volatile sig_atomic_t again; static void on_usr1(int s) { (void)s; again = 1; }
int main(int argc, char **argv)
{
	if (argc < 3) return 2; N = (size_t)atol(argv[1]) << 20; M = malloc(N); if (!M) return 1;
	unsigned long long x = 88172645463325252ULL; const char *t = "the quick brown fox jumps over the lazy dog: a window, a workspace, its memory; ";
	size_t tl = strlen(t), mb = 1 << 20;
	for (size_t i = 0; i < N; i += mb) { size_t e = i + mb < N ? i + mb : N; int k = (int)((i / mb) % 3);
		if (k == 0) for (size_t j = i; j < e; j += 8) { x ^= x << 13; x ^= x >> 7; x ^= x << 17; memcpy(M + j, &x, e - j < 8 ? e - j : 8); }
		else if (k == 1) for (size_t j = i; j < e; j++) M[j] = (unsigned char)t[j % tl];
		else for (size_t j = i; j < e; j += 4096) M[j] = 1; }
	FILE *f = fopen(argv[2], "w"); if (f) { fprintf(f, "%d\n", (int)getpid()); fclose(f); }
	signal(SIGUSR1, on_usr1);
	for (;;) { pause(); if (again) { again = 0; struct timespec a, b; clock_gettime(CLOCK_MONOTONIC, &a); volatile unsigned s = 0;
			for (size_t j = 0; j < N; j += 4096) s += M[j]; clock_gettime(CLOCK_MONOTONIC, &b);
			f = fopen(argv[2], "a"); if (f) { fprintf(f, "used %.3f\n", (b.tv_sec - a.tv_sec) + (b.tv_nsec - a.tv_nsec) / 1e9); fclose(f); } } }
}
