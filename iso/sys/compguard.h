/*
 * compguard.h - the native desktop's compositor in a process of its own, and somebody who notices when it fails (1.6.5,
 * docs/plan-1.6.5.md Part 11, item 4). A fault, a hang or a leak in the drawing then ends that process, never the desktop: the X server
 * itself undoes a client's redirection when the client goes, so every window is on the screen again, drawn straight, as today.
 *
 *   rudolf-native ---- the keeper ---- the compositor (body)
 *
 * The keeper is forked at the top of main(), while there is one thread and no GTK, X or graphics library in use, so what it forks later
 * starts clean. It waits, and wakes for: a word from the desktop (S start, X stop, C look at the picture once), the compositor's end, one
 * look some seconds after a start, one word after COMP_LONG_S. Nothing else: no timer while nothing happens.
 *   to the desktop, a byte each: K the picture is right, L ... and has been for COMP_LONG_S, Q stopped as asked, 'a' + CW_x it failed
 * The compositor calls cg_take() just before it redirects the windows (what is slow, it does before), cg_woke() when poll() returns, cg_painted() after each paint and cg_sleep(something still to be painted) before
 * poll(). Between a wake and a sleep with nothing left to paint a timer of the kernel's runs: the compositor stuck anywhere, or a change
 * not on the screen after CG_HANG_S, and the kernel ends it (SIGALRM). Asleep with nothing to paint, no timer is set.
 * GPL-2.0-or-later.
 */
#ifndef COMPGUARD_H
#define COMPGUARD_H
#include "compswitch.h"
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <dlfcn.h>
#include <poll.h>
#include <signal.h>
#include <sys/mman.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/wait.h>

#define CG_HANG_S 5              /* a change not painted for so long: it hangs */
#define CG_FIRST_S 10            /* it may take so long to get ready (a busy start); the windows are on the screen meanwhile */
#define CG_TAKE_S 3              /* from the windows redirected to the first picture: the screen shows nothing right in between */
#define CG_LOOK_S 3              /* the picture is looked at so long after the start, and the look may take so long */
#ifndef CG_LONG_S
#define CG_LONG_S (COMP_LONG_S + 1)
#endif
#define CG_MEM_MB 200            /* its own memory (the windows' pictures are the X server's) */
#define CG_X_REFUSED 3           /* body's return: another compositor, or the X server cannot */
#define CG_X_MEMORY 71
#define CG_X_SLOW 72

typedef struct { volatile unsigned frames; volatile long long took; } CgShared;
static CgShared *CG_SH; static int cg_armed; static long long cg_memt;

/* ---- the compositor's side */
static void cg_timer(int s) { struct itimerval t; memset(&t, 0, sizeof t); t.it_value.tv_sec = s; setitimer(ITIMER_REAL, &t, NULL); cg_armed = s != 0; }
COMP_FN void cg_take(void) { CG_SH->took = comp_mono(); cg_timer(CG_TAKE_S); }
COMP_FN void cg_woke(void) { if (!cg_armed) cg_timer(CG_HANG_S); }
COMP_FN void cg_painted(void) { CG_SH->frames++; if (cg_armed) cg_timer(CG_HANG_S); }
COMP_FN void cg_sleep(int left)
{
	long long n = comp_mono();
	if (n > cg_memt) { cg_memt = n; char b[64]; size_t k = comp_slurp("/proc/self/statm", b, sizeof b - 1); b[k] = 0; long v = 0, r = 0, sh = 0;
		if (sscanf(b, "%ld %ld %ld", &v, &r, &sh) == 3 && (r - sh) * (sysconf(_SC_PAGESIZE) / 1024) > CG_MEM_MB * 1024L) _exit(CG_X_MEMORY); }
	if (left) { if (!cg_armed) cg_timer(CG_HANG_S); } else if (cg_armed) cg_timer(0);
}

/* ---- the look: is the screen black where the windows are not? 64 points of it, each window's own pixel there beside the screen's; the
   pixels are looked at and forgotten. In a process of its own with a time limit: a compositor that holds the X server is found too.
   0 right (or nothing to tell by), 1 black */
static int cg_xerr(Display *d, XErrorEvent *e) { (void)d; (void)e; return 0; }
static int cg_lit(Display *d, Drawable w, int x, int y, Visual *v)
{
	XImage *i = XGetImage(d, w, x, y, 1, 1, AllPlanes, ZPixmap); if (!i) return -1;
	unsigned long p = XGetPixel(i, 0, 0); XDestroyImage(i); if (!v || !v->red_mask) return -1;
	int m = 0; unsigned long k[3] = { v->red_mask, v->green_mask, v->blue_mask };
	for (int c = 0; c < 3; c++) { int q = (int)((double)(p & k[c]) / (double)k[c] * 255); if (q > m) m = q; }
	return m > 24;
}
static int cg_look(void)
{
	Display *d = XOpenDisplay(NULL); if (!d) return 0;
	XSetErrorHandler(cg_xerr); void *h = dlopen("libXcomposite.so.1", RTLD_NOW | RTLD_LOCAL); Pixmap (*name)(Display *, Window) = NULL;
	if (h) *(void **)&name = dlsym(h, "XCompositeNameWindowPixmap");
	if (!name) return 0;
	int sc = DefaultScreen(d), W = DisplayWidth(d, sc), H = DisplayHeight(d, sc), lit = 0, own = 0; Window root = RootWindow(d, sc), r, p, *c = NULL; unsigned n = 0;
	if (!XQueryTree(d, root, &r, &p, &c, &n) || !n) return 0;
	XWindowAttributes *a = calloc(n, sizeof *a); Pixmap *px = calloc(n, sizeof *px); if (!a || !px) return 0;
	for (unsigned i = 0; i < n; i++) if (!XGetWindowAttributes(d, c[i], &a[i])) a[i].map_state = IsUnmapped;
	for (int k = 0; k < 64; k++) {
		int x = (2 * (k % 8) + 1) * W / 16, y = (2 * (k / 8) + 1) * H / 16;
		for (int i = (int)n - 1; i >= 0; i--) {
			int wx = x - a[i].x, wy = y - a[i].y, b = 2 * a[i].border_width; if (a[i].map_state != IsViewable || a[i].class != InputOutput || wx < 0 || wy < 0 || wx >= a[i].width + b || wy >= a[i].height + b) continue;
			if (!px[i]) { px[i] = name(d, c[i]); XSync(d, False); }
			own += px[i] && cg_lit(d, px[i], wx, wy, a[i].visual) == 1; break;   /* (no picture of its own: drawn straight, or gone meanwhile) */
		}
		if (cg_lit(d, root, x, y, DefaultVisual(d, sc)) != 0) lit++;
	}
	return !lit && own >= 8;
}
/* 0 right, else why not */
static int cg_picture(void)
{
	pid_t p = fork(); if (p < 0) return 0;
	if (!p) { alarm(CG_LOOK_S); _exit(cg_look()); }
	int st = 0; while (waitpid(p, &st, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(st) ? WEXITSTATUS(st) == 1 ? CW_BLACK : 0 : WIFSIGNALED(st) && WTERMSIG(st) == SIGALRM ? CW_HANG : 0;
}

/* ---- the keeper */
static void cg_child(int (*body)(void))
{
	prctl(PR_SET_PDEATHSIG, SIGKILL); prctl(PR_SET_NAME, "rudolf-comp");
	/* (memory runs out: this one first, never an app with somebody's work in it) */
	int f = open("/proc/self/oom_score_adj", O_WRONLY | O_CLOEXEC); if (f >= 0) { if (write(f, "900", 3) < 0) {} close(f); }
	sigset_t s; sigemptyset(&s); sigprocmask(SIG_SETMASK, &s, NULL); signal(SIGALRM, SIG_DFL); signal(SIGPIPE, SIG_IGN);
	cg_memt = comp_mono(); cg_timer(CG_FIRST_S); int r = body(); fflush(NULL); _exit(r ? r : 1);
}
static int cg_why(int st)
{
	if (WIFSIGNALED(st)) return WTERMSIG(st) == SIGALRM ? CG_SH->frames ? CW_HANG : CW_START : WTERMSIG(st) == SIGKILL ? CW_MEMORY : CW_CRASH;   /* (killed, and not by us: the kernel, out of memory) */
	return WEXITSTATUS(st) == CG_X_REFUSED ? CW_REFUSED : WEXITSTATUS(st) == CG_X_MEMORY ? CW_MEMORY : WEXITSTATUS(st) == CG_X_SLOW ? CW_SLOW : CW_ERROR;
}
static void cg_say(int s, char c) { while (send(s, &c, 1, MSG_NOSIGNAL) < 0 && errno == EINTR) {} }
/* starts one; *end can be read when it has ended, however it did (only it has the other side open) */
static pid_t cg_run(int s, int (*body)(void), int *end)
{
	int e[2]; if (pipe2(e, O_CLOEXEC)) return 0;
	CG_SH->frames = 0; CG_SH->took = 0; pid_t k = fork(); if (!k) { close(e[0]); close(s); cg_child(body); }
	close(e[1]); if (k < 0) { close(e[0]); return 0; }
	*end = e[0]; return k;
}
static void cg_keeper(int s, int (*body)(void))
{
	pid_t kid = 0; int end = -1, looked = 0, longed = 0, again = 0; long long t0 = 0;
	prctl(PR_SET_NAME, "rudolf-compkeep"); signal(SIGCHLD, SIG_DFL); signal(SIGPIPE, SIG_IGN);
	for (;;) {
		int wait = -1; long long up = comp_mono() - t0;
		if (kid && !looked) wait = up < CG_LOOK_S ? (int)(CG_LOOK_S - up) * 1000 : 500;   /* (half a second at a time only until its first picture) */
		else if (kid && !longed) wait = up < CG_LONG_S ? (int)(CG_LONG_S - up) * 1000 : 0;
		struct pollfd p[2] = { { s, POLLIN, 0 }, { end, POLLIN, 0 } }; int n = poll(p, end >= 0 ? 2 : 1, wait), why = 0, st = 0; if (n < 0) { if (errno == EINTR) continue; _exit(1); }
		if (p[0].revents) {
			char c; ssize_t k = recv(s, &c, 1, 0); if (k < 0 && errno == EINTR) continue; if (k <= 0) { if (kid) kill(kid, SIGKILL); _exit(0); }   /* (the desktop has ended) */
			if (c == 'S' && !kid) { again = 5; if (!(kid = cg_run(s, body, &end))) cg_say(s, 'a' + CW_ERROR); t0 = comp_mono(); looked = longed = 0; continue; }
			if (c == 'X' && kid) { kill(kid, SIGKILL); while (waitpid(kid, &st, 0) < 0 && errno == EINTR) {} kid = 0; close(end); end = -1; cg_say(s, 'Q'); continue; }
			if (c == 'C' && kid && looked) why = cg_picture();
		}
		else if (end >= 0 && p[1].revents) {
			while (waitpid(kid, &st, 0) < 0 && errno == EINTR) {} kid = 0; close(end); end = -1; why = cg_why(st);
			if (why == CW_REFUSED && again-- > 0) { usleep(300000); if ((kid = cg_run(s, body, &end))) { t0 = comp_mono(); looked = longed = 0; continue; } }   /* (the one before it, just ended, may still have the screen: the X server is told a moment later) */
			/* (the whole graphics server gone takes the desktop with it: then there is nobody to tell, and no failure of this one) */
			struct pollfd q = { s, POLLRDHUP, 0 }; poll(&q, 1, 300); if (q.revents & (POLLRDHUP | POLLHUP)) _exit(0);
			cg_say(s, (char)('a' + why)); continue;
		}
		else if (kid && !looked && comp_mono() - t0 >= CG_LOOK_S && CG_SH->frames) { looked = 1; why = cg_picture(); if (!why) cg_say(s, 'K'); }
		else if (kid && looked && !longed && comp_mono() - t0 >= CG_LONG_S) { longed = 1; cg_say(s, 'L'); }
		else if (kid && !looked && !CG_SH->frames && (comp_mono() - t0 > CG_FIRST_S || (CG_SH->took && comp_mono() - CG_SH->took > CG_TAKE_S))) why = CW_START;   /* (asleep over an empty screen) */
		if (why && kid) { kill(kid, SIGKILL); while (waitpid(kid, &st, 0) < 0 && errno == EINTR) {} kid = 0; close(end); end = -1; cg_say(s, (char)('a' + why)); }
	}
}
/* the desktop's side: called at the top of main(), before a thread, GTK or X: the keeper's socket (non-blocking, close-on-exec), or -1 */
COMP_FN int cg_open(int (*body)(void))
{
	int v[2]; void *m = mmap(NULL, sizeof(CgShared), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0); if (m == MAP_FAILED) return -1;
	CG_SH = m; if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, v)) return -1;
	pid_t me = getpid(), p = fork(); if (p < 0) { close(v[0]); close(v[1]); return -1; }
	if (!p) { close(v[0]); prctl(PR_SET_PDEATHSIG, SIGKILL); if (getppid() != me) _exit(0); cg_keeper(v[1], body); }
	close(v[1]); fcntl(v[0], F_SETFL, O_NONBLOCK); return v[0];
}
COMP_FN int cg_tell(int s, char c) { ssize_t k; while ((k = send(s, &c, 1, MSG_NOSIGNAL)) < 0 && errno == EINTR) {} return k == 1 ? 0 : -1; }
#endif
