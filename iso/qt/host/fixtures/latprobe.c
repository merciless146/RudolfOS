/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 1): how long an input takes to be on the screen, seen from outside: whichever engine draws the
 * desktop (Native, Lite, Chromium), with a compositor or without. An input is made with XTest and a small part of the screen is read over and
 * over (XGetImage on the root window: what is on the screen, whoever drew it) until it has changed.
 *
 *   latprobe --region X,Y,W,H --do "ACTIONS" [--undo "ACTIONS"] [--pre "ACTIONS"] [--post "ACTIONS"] [--n N] [--name TAG]
 *            [--min PIXELS] [--quiet MS] [--gap MS] [--rounds R] [--nap MS] [--each]
 *   ACTIONS   separated by ";": key NAME (an X keysym: a, BackSpace, Escape, Super_L) | click X Y | press X Y | move X Y | release | wheel up, wheel down (one notch) | wait MS
 *             The clock starts just before the last action of --do is sent (the ones before it only bring the pointer there).
 *   --region  the part of the screen that must change (kept away from a blinking caret); --min pixels of it by more than 24 in a colour (8)
 *   --undo    puts it back, not timed; then the part must be still for --quiet ms (80) before the next, and a wait of --gap ms (60) and up to
 *             one more refresh, never the same (so that no answer is in step with the screen's own clock)
 *   --nap     between two looks at the screen (0.1): 1 while the computer is busy, so that the looking does not keep the X server busy itself
 *   --rounds  the N taken in R rounds of their own: each round's median says how steady the number is
 *   --idle    before each input nothing is done or looked at for so many ms (the part read before that): what a person finds who comes back to a
 *             computer whose memory other programs used meanwhile; --limit the ms an input may take to be seen (1000); --lock latprobe's own memory kept
 *   --probe X,Y ...   print those points' colours (RRGGBB), then end
 * One JSON line: n, missed (no change within a second), first_ms (to the first change: p50, p95, min, max), last_ms (to the last change
 * before the part was still: an opening animation's end), round_p50 (each round's median) and spread_ms (the largest less the smallest).
 * Exit 0; 1 when more than a tenth was missed; 2 no display or no XTest.
 *   gcc -O2 -Wall [-static] -o latprobe latprobe.c -lXtst -lXext -lX11 [-lxcb -lXau -lXdmcp -lXi]                 GPL-2.0-or-later. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/keysym.h>
#include <X11/extensions/XTest.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>

static Display *D; static Window ROOT; static int RX, RY, RW = 1, RH = 1, MINP = 8;
static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static void nap(double ms) { if (ms > 0) usleep((useconds_t)(ms * 1000)); }
static double act(const char *s)   /* the time just before the last action was sent */
{
	char b[1000], *sv = NULL; snprintf(b, sizeof b, "%s", s ? s : ""); double t = now_ms();
	for (char *a = strtok_r(b, ";", &sv); a; a = strtok_r(NULL, ";", &sv)) {
		char w[16] = "", k[64] = ""; int x = 0, y = 0; while (*a == ' ') a++; if (sscanf(a, "%15s", w) != 1) continue;
		if (!strcmp(w, "wait")) { XSync(D, False); nap(atof(a + 4)); continue; }
		if (!strcmp(w, "key") && sscanf(a, "%*s %63s", k) == 1) { KeySym ks = XStringToKeysym(k); KeyCode c = ks ? XKeysymToKeycode(D, ks) : 0; if (!c) { fprintf(stderr, "latprobe: no key %s\n", k); exit(2); }
			t = now_ms(); XTestFakeKeyEvent(D, c, True, 0); XTestFakeKeyEvent(D, c, False, 0); XFlush(D); continue; }
		if (!strcmp(w, "wheel") && sscanf(a, "%*s %63s", k) == 1) { int b = k[0] == 'u' ? 4 : 5; t = now_ms(); XTestFakeButtonEvent(D, b, True, 0); XTestFakeButtonEvent(D, b, False, 0); XFlush(D); continue; }
		if (!strcmp(w, "release")) { t = now_ms(); XTestFakeButtonEvent(D, 1, False, 0); XFlush(D); continue; }
		if (sscanf(a, "%*s %d %d", &x, &y) != 2) { fprintf(stderr, "latprobe: not an action: %s\n", a); exit(2); }
		if (strcmp(w, "move")) { XTestFakeMotionEvent(D, -1, x, y, 0); XSync(D, False); nap(30); }   /* (there first: what the pointer lights up is not what is timed) */
		t = now_ms();
		if (!strcmp(w, "move")) XTestFakeMotionEvent(D, -1, x, y, 0);
		else { XTestFakeButtonEvent(D, 1, True, 0); if (!strcmp(w, "click")) XTestFakeButtonEvent(D, 1, False, 0); }
		XFlush(D);
	}
	return t;
}
static unsigned *grab(unsigned *to)
{
	XImage *i = XGetImage(D, ROOT, RX, RY, RW, RH, AllPlanes, ZPixmap); if (!i) return NULL;
	for (int y = 0; y < RH; y++) for (int x = 0; x < RW; x++) to[y * RW + x] = (unsigned)XGetPixel(i, x, y) & 0xffffff;
	XDestroyImage(i); return to;
}
static int differ(const unsigned *a, const unsigned *b)
{
	int n = 0; for (int i = 0; i < RW * RH; i++) if (a[i] != b[i]) for (int s = 0; s < 24; s += 8) if (abs((int)(a[i] >> s & 255) - (int)(b[i] >> s & 255)) > 24) { n++; break; }
	return n;
}
/* until the part has been the same for quiet ms (at most 3 s) */
static void still(unsigned *a, unsigned *b, double quiet) { double t0 = now_ms(), t = t0; grab(a); while (now_ms() - t < quiet && now_ms() - t0 < 3000) { nap(4); grab(b); if (memcmp(a, b, RW * RH * sizeof *a)) { memcpy(a, b, RW * RH * sizeof *a); t = now_ms(); } } }
static int dcmp(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
static double pct(const double *v, int n, double p) { static double s[20000]; if (!n) return -1; memcpy(s, v, n * sizeof *s); qsort(s, n, sizeof *s, dcmp); return s[(int)(p * (n - 1) + .5)]; }
int main(int argc, char **argv)
{
	const char *doit = NULL, *undo = NULL, *pre = NULL, *post = NULL, *name = "-"; int N = 30, R = 1, each = 0; double quiet = 80, gap = 60, look = .1, idle = 0, limit = 1000;
	if (!(D = XOpenDisplay(NULL))) { fprintf(stderr, "latprobe: no display\n"); return 2; } ROOT = DefaultRootWindow(D);
	for (int i = 1; i < argc; i++) { const char *a = argv[i], *v = i + 1 < argc ? argv[i + 1] : "";
		if (!strcmp(a, "--probe")) { for (i++; i < argc; i++) if (sscanf(argv[i], "%d,%d", &RX, &RY) == 2) { unsigned p = 0; grab(&p); printf("%s%06x", i > 2 ? " " : "", p); } puts(""); return 0; }
		if (!strcmp(a, "--each")) { each = 1; continue; } if (!strcmp(a, "--lock")) { if (mlockall(MCL_CURRENT | MCL_FUTURE)) perror("latprobe: --lock"); continue; } i++;
		if (!strcmp(a, "--region")) { if (sscanf(v, "%d,%d,%d,%d", &RX, &RY, &RW, &RH) != 4 || RW < 1 || RH < 1 || RW * RH > 4000000) return 2; }
		else if (!strcmp(a, "--do")) doit = v; else if (!strcmp(a, "--undo")) undo = v; else if (!strcmp(a, "--pre")) pre = v; else if (!strcmp(a, "--post")) post = v; else if (!strcmp(a, "--name")) name = v;
		else if (!strcmp(a, "--n")) N = atoi(v); else if (!strcmp(a, "--rounds")) R = atoi(v); else if (!strcmp(a, "--min")) MINP = atoi(v); else if (!strcmp(a, "--quiet")) quiet = atof(v); else if (!strcmp(a, "--gap")) gap = atof(v); else if (!strcmp(a, "--nap")) look = atof(v); else if (!strcmp(a, "--idle")) idle = atof(v); else if (!strcmp(a, "--limit")) limit = atof(v);
		else { fprintf(stderr, "latprobe: %s?\n", a); return 2; } }
	int e, x; if (!XTestQueryExtension(D, &e, &e, &x, &x)) { fprintf(stderr, "latprobe: no XTest\n"); return 2; }
	if (!doit) { fprintf(stderr, "latprobe: --do\n"); return 2; } if (N > 1000) N = 1000; if (N < 1) N = 1; if (R > 20) R = 20; if (R < 1) R = 1;
	unsigned *base = malloc(RW * RH * sizeof *base), *cur = malloc(RW * RH * sizeof *cur), *was = malloc(RW * RH * sizeof *was); if (!base || !cur || !was || !grab(base)) return 2;
	static double first[20000], last[20000], round50[20]; int n = 0, missed = 0, rn = 0; unsigned rnd = 12345;
	act(pre); XSync(D, False);
	for (int r = 0; r < R; r++) { int from = n;
		for (int i = 0; i < N; i++) {
			still(base, cur, quiet); rnd = rnd * 1103515245u + 12345u; nap(gap + (rnd >> 16) % 1667 / 100.0); grab(base); nap(idle);
			double t0 = act(doit), t1 = -1, tl = -1; memcpy(was, base, RW * RH * sizeof *was);
			for (;;) { grab(cur); double t = now_ms();
				if (memcmp(cur, was, RW * RH * sizeof *was)) { if (t1 >= 0) tl = t; memcpy(was, cur, RW * RH * sizeof *was); }
				if (t1 < 0 && differ(base, cur) >= MINP) t1 = tl = t;
				if (t1 < 0 ? t - t0 > limit : t - tl > quiet || t - t0 > limit + 2000) break;
				nap(look); }
			if (t1 < 0) missed++; else { first[n] = t1 - t0; last[n++] = tl - t0; }
			if (undo) { act(undo); XSync(D, False); }
		}
		if (n > from) round50[rn++] = pct(first + from, n - from, .5);
	}
	act(post); XSync(D, False);
	double lo = rn ? round50[0] : -1, hi = lo; for (int i = 1; i < rn; i++) { if (round50[i] < lo) lo = round50[i]; if (round50[i] > hi) hi = round50[i]; }
	printf("{\"name\":\"%s\",\"n\":%d,\"missed\":%d,\"first_ms\":{\"p50\":%.2f,\"p95\":%.2f,\"min\":%.2f,\"max\":%.2f},\"last_ms\":{\"p50\":%.2f,\"p95\":%.2f},\"round_p50\":[", name, n, missed, pct(first, n, .5), pct(first, n, .95), pct(first, n, 0), pct(first, n, 1), pct(last, n, .5), pct(last, n, .95));
	for (int i = 0; i < rn; i++) printf("%s%.2f", i ? "," : "", round50[i]);
	printf("],\"spread_ms\":%.2f", hi - lo); if (each) { printf(",\"each\":["); for (int i = 0; i < n; i++) printf("%s%.2f", i ? "," : "", first[i]); printf("]"); } printf("}\n");
	return missed * 10 > N * R ? 1 : 0;
}
