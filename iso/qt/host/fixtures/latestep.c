/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 2): a window that changes in two steps some ms apart, as what a key or a click changes does, and how long each takes to be on the screen (read
 * from the root window over and over, on a connection of its own, as latprobe.c does).
 *   latestep [--n N] [--step MS] [--at X,Y]       its last line: one JSON line: first_ms and second_ms, p50 and p95, each from its own drawing; missed: not seen within 300 ms
 * Between two rounds 60 to 110 ms, never the same: no answer is in step with the screen's own clock.      gcc -O2 latestep.c -lX11      GPL-2.0-or-later. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (double)t.tv_sec * 1e3 + (double)t.tv_nsec / 1e6; }
static Display *D, *E; static Window W; static GC G; static int X = 300, Y = 300;
static void fill(unsigned c) { XSetForeground(D, G, c); XFillRectangle(D, W, G, 0, 0, 200, 150); XSync(D, False); }
static unsigned px(void) { XImage *i = XGetImage(E, DefaultRootWindow(E), X + 90, Y + 70, 1, 1, AllPlanes, ZPixmap); unsigned p = i ? (unsigned)XGetPixel(i, 0, 0) & 0xffffff : 0; if (i) XDestroyImage(i); return p; }
static int cmp(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
static double pct(double *v, int n, double p) { if (!n) return -1; qsort(v, (size_t)n, sizeof *v, cmp); return v[(int)(p * (n - 1) + .5)]; }
int main(int argc, char **argv)
{
	int n = 60; double step = 6; for (int i = 1; i + 1 < argc; i += 2) { if (!strcmp(argv[i], "--n")) n = atoi(argv[i + 1]); else if (!strcmp(argv[i], "--step")) step = atof(argv[i + 1]); else if (!strcmp(argv[i], "--at")) sscanf(argv[i + 1], "%d,%d", &X, &Y); }
	if (n < 1 || n > 2000 || !(D = XOpenDisplay(NULL)) || !(E = XOpenDisplay(NULL))) return 2;
	XSetWindowAttributes a = { .override_redirect = True, .background_pixel = 0x101010 }; W = XCreateWindow(D, DefaultRootWindow(D), X, Y, 200, 150, 0, CopyFromParent, InputOutput, CopyFromParent, CWOverrideRedirect | CWBackPixel, &a);
	G = XCreateGC(D, W, 0, NULL); XMapRaised(D, W); XSync(D, False); usleep(500000);
	double *f = calloc((size_t)n, sizeof *f), *s = calloc((size_t)n, sizeof *s); int nf = 0, ns = 0, miss = 0; unsigned rnd = 4711; if (!f || !s) return 2;
	for (int i = 0; i < n; i++) {
		fill(0x101010); rnd = rnd * 1103515245u + 12345u; usleep(60000 + (rnd >> 16) % 50000);
		double t1 = now_ms(), t2 = 0, a1 = 0, a2 = 0; fill(0x20c040);
		while (!a2 && now_ms() - t1 < 300) { double t = now_ms(); if (!t2 && t - t1 >= step) { t2 = now_ms(); fill(0xd03050); } unsigned p = px(); t = now_ms(); if (p == 0x20c040 && !a1) a1 = t; if (p == 0xd03050) a2 = t; usleep(100); }
		if (a1) f[nf++] = a1 - t1; if (a2) s[ns++] = a2 - t2; else miss++;
	}
	/* (the first step is often never seen by itself: both are in one picture. first_n: how often it was) */
	printf("{\"n\":%d,\"missed\":%d,\"first_n\":%d,\"first_ms\":%.2f,\"second_ms\":{\"p50\":%.2f,\"p95\":%.2f}}\n", n, miss, nf, pct(f, nf, .5), pct(s, ns, .5), pct(s, ns, .95)); return miss * 10 > n;
}
