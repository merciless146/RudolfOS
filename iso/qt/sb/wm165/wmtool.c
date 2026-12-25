/* Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): what wm165_t.py does inside the guest, as root: made-up keyboards, mice and
 * lid switches (uinput), and the time rudolf-display takes from the kernel's event to the program's window. Tests only.
 *   wmtool keys STEP...     a keyboard of its own is plugged in, does the steps and is unplugged:
 *                             29+56+111  these keys pressed in turn, let go in reverse;  hold:MS:29+56+14  the last held MS
 *                             lid:1 lid:0  the lid shut, opened;  wait:MS
 *   wmtool lat N            N times each: a key, a small pointer movement and a click on a window of its own, each timed from the
 *                           write to the made-up device to the X event; and (unless Native is the window manager) N/5 places given
 *                           as the desktop gives them (/run/rudolf/wm), timed to the window's new place. Microseconds
 *   wmtool paint SECS       a window repainted whole, 60 times a second: how many times it could be (the software display's copy)
 *   wmtool win CLASS SECS   an app window of that class, left there
 *   wmtool now              the clock, as strace -ttt writes it
 * Build: gcc -O2 -o wmtool wmtool.c -lX11. GPL-2.0-or-later. */
#include <X11/Xatom.h>
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <fcntl.h>
#include <linux/uinput.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>

static long long us(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000LL + t.tv_nsec / 1000; }
static int fd = -1;
static void ev(int t, int c, int v) { struct input_event e; memset(&e, 0, sizeof e); e.type = t; e.code = c; e.value = v; if (write(fd, &e, sizeof e) != sizeof e) perror("write"); }
static void syn(void) { ev(EV_SYN, SYN_REPORT, 0); }
static void device(const char *name, int mouse, int lid)
{
	fd = open("/dev/uinput", O_WRONLY | O_NONBLOCK); if (fd < 0) { perror("/dev/uinput"); exit(1); }
	ioctl(fd, UI_SET_EVBIT, EV_KEY); ioctl(fd, UI_SET_EVBIT, EV_SYN);
	if (mouse) { ioctl(fd, UI_SET_EVBIT, EV_REL); ioctl(fd, UI_SET_RELBIT, REL_X); ioctl(fd, UI_SET_RELBIT, REL_Y); for (int b = BTN_LEFT; b <= BTN_MIDDLE; b++) ioctl(fd, UI_SET_KEYBIT, b); }
	else for (int k = 1; k < 249; k++) ioctl(fd, UI_SET_KEYBIT, k);
	if (lid) { ioctl(fd, UI_SET_EVBIT, EV_SW); ioctl(fd, UI_SET_SWBIT, SW_LID); }
	struct uinput_user_dev u; memset(&u, 0, sizeof u); snprintf(u.name, sizeof u.name, "%s", name);
	u.id.bustype = BUS_VIRTUAL; u.id.vendor = 0x5244; u.id.product = mouse ? 2 : lid ? 3 : 1;
	if (write(fd, &u, sizeof u) != sizeof u || ioctl(fd, UI_DEV_CREATE) < 0) { perror("uinput"); exit(1); }
	usleep(3500000);   /* (rudolf-display looks for new devices every 2 s) */
}
static void gone(void) { usleep(200000); ioctl(fd, UI_DEV_DESTROY); close(fd); fd = -1; }

static void combo(const char *s, int hold)
{
	int k[8], n = 0; char b[128]; snprintf(b, sizeof b, "%s", s);
	for (char *t = strtok(b, "+"); t && n < 8; t = strtok(NULL, "+")) k[n++] = atoi(t);
	for (int i = 0; i < n; i++) { ev(EV_KEY, k[i], 1); syn(); usleep(30000); }
	usleep(hold * 1000);
	for (int i = n; i-- > 0;) { ev(EV_KEY, k[i], 0); syn(); usleep(30000); }
	usleep(300000);
}
static int keys(int n, char **a)
{
	int lid = 0; for (int i = 0; i < n; i++) if (!strncmp(a[i], "lid:", 4)) lid = 1;
	device(lid ? "WM165 lid" : "WM165 keyboard", 0, lid);
	for (int i = 0; i < n; i++) {
		if (!strncmp(a[i], "wait:", 5)) usleep(atoi(a[i] + 5) * 1000);
		else if (!strncmp(a[i], "lid:", 4)) { ev(EV_SW, SW_LID, atoi(a[i] + 4)); syn(); usleep(300000); }
		else if (!strncmp(a[i], "hold:", 5)) { char *c = strchr(a[i] + 5, ':'); if (c) combo(c + 1, atoi(a[i] + 5)); }
		else combo(a[i], 40);
	}
	gone(); return 0;
}

static Display *d;
static int xerr(Display *x, XErrorEvent *e) { (void)x; (void)e; return 0; }
static Window mkwin(const char *cls)
{
	if (!(d = XOpenDisplay(NULL))) { fprintf(stderr, "no display\n"); exit(1); }
	XSetErrorHandler(xerr); int s = DefaultScreen(d);
	Window w = XCreateSimpleWindow(d, RootWindow(d, s), 60, 60, 700, 500, 0, 0, 0x305070);
	/* (Native: its sign-in screen covers every app's window, so this one is put above, outside its window manager) */
	if (!access("/run/rudolf/wm-native", F_OK)) { XSetWindowAttributes sa = {0}; sa.override_redirect = True; XChangeWindowAttributes(d, w, CWOverrideRedirect, &sa); }
	XClassHint h = {(char *)"wm165", (char *)cls}; XSetClassHint(d, w, &h); XStoreName(d, w, "WM165 test window");
	XSelectInput(d, w, KeyPressMask | ButtonPressMask | PointerMotionMask | StructureNotifyMask); XMapRaised(d, w); XFlush(d); return w;
}
/* the next event of this type, within ms; its time of arrival, or -1 */
static long long got(int type, int ms, XEvent *e)
{
	long long end = us() + ms * 1000LL;
	for (;;) {
		while (XPending(d)) { XNextEvent(d, e); if (e->type == type) return us(); }
		long long left = end - us(); if (left <= 0) return -1;
		struct pollfd p = {ConnectionNumber(d), POLLIN, 0}; poll(&p, 1, (int)(left / 1000) + 1);
	}
}
static int cmp(const void *a, const void *b) { long long x = *(const long long *)a, y = *(const long long *)b; return x < y ? -1 : x > y; }
static void say(const char *k, long long *v, int n, int lost)
{
	if (!n) { printf("LAT %s n=0 lost=%d\n", k, lost); return; }
	qsort(v, n, sizeof *v, cmp); printf("LAT %s n=%d lost=%d p50=%lld p95=%lld p99=%lld max=%lld\n", k, n, lost, v[n / 2], v[n * 95 / 100], v[n * 99 / 100], v[n - 1]);
}
static void drain(void) { XEvent e; XSync(d, False); while (XPending(d)) XNextEvent(d, &e); }
static int lat(int N)
{
	long long *v = calloc(N + 1, sizeof *v); int n = 0, lost = 0; XEvent e; Window w = mkwin("WM165Lat"); usleep(3000000);
	int native = !access("/run/rudolf/wm-native", F_OK);
	XSetInputFocus(d, w, RevertToParent, CurrentTime); XSync(d, False);
	device("WM165 lat keyboard", 0, 0); drain();
	for (int i = 0; i < N; i++) {
		long long t = us(); ev(EV_KEY, KEY_J, 1); syn(); long long g = got(KeyPress, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		ev(EV_KEY, KEY_J, 0); syn(); usleep(12000 + rand() % 9000); drain();
	}
	say("key", v, n, lost); gone();
	Window r, c; int rx, ry, wx, wy; unsigned m; XWindowAttributes a; XGetWindowAttributes(d, w, &a);
	XTranslateCoordinates(d, w, DefaultRootWindow(d), a.width / 2, a.height / 2, &rx, &ry, &c); XWarpPointer(d, None, DefaultRootWindow(d), 0, 0, 0, 0, rx, ry); XSync(d, False);
	device("WM165 lat mouse", 1, 0); drain(); n = lost = 0;
	for (int i = 0; i < N; i++) {
		long long t = us(); ev(EV_REL, REL_X, i & 1 ? 9 : -9); syn(); long long g = got(MotionNotify, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		usleep(12000 + rand() % 9000); drain();
	}
	say("move", v, n, lost); n = lost = 0;
	for (int i = 0; i < N; i++) {
		long long t = us(); ev(EV_KEY, BTN_LEFT, 1); syn(); long long g = got(ButtonPress, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		ev(EV_KEY, BTN_LEFT, 0); syn(); usleep(12000 + rand() % 9000); drain();
	}
	say("click", v, n, lost); gone();
	XQueryPointer(d, DefaultRootWindow(d), &r, &c, &rx, &ry, &wx, &wy, &m);
	if (native) { printf("LAT place native: rudolf-native is the window manager\n"); return 0; }
	n = lost = 0;
	for (int i = 0; i < N / 5; i++) {   /* (as rudolfd writes it for the desktop: apps/show) */
		int x = 80 + (i % 7) * 11, y = 90 + (i % 5) * 9; long long t = us(), g = -1, end = t + 2000000;
		FILE *f = fopen("/run/rudolf/wm", "w"); if (!f) break; fprintf(f, "win %lx %d %d 640 420", (unsigned long)w, x, y); fclose(f);
		while (us() < end) { long long q = got(ConfigureNotify, 300, &e); if (q > 0) { Window ch; int ax, ay; XTranslateCoordinates(d, w, DefaultRootWindow(d), 0, 0, &ax, &ay, &ch); if (ax == x && ay == y) { g = q; break; } } }
		if (g < 0) lost++; else v[n++] = g - t;
		usleep(30000 + rand() % 20000);
	}
	say("place", v, n, lost); return 0;
}
static int paint(int secs)
{
	Window w = mkwin("WM165Paint"); usleep(3000000); XWindowAttributes a; XGetWindowAttributes(d, w, &a); GC g = XCreateGC(d, w, 0, NULL);
	long long t0 = us(), next = t0; int n = 0;
	while (us() - t0 < secs * 1000000LL) { XSetForeground(d, g, (unsigned)rand() & 0xffffff); XFillRectangle(d, w, g, 0, 0, a.width, a.height); XSync(d, False); n++; next += 16667; long long l = next - us(); if (l > 0) usleep(l); }
	printf("PAINT %d times in %d s, %dx%d\n", n, secs, a.width, a.height); return 0;
}
int main(int argc, char **argv)
{
	setvbuf(stdout, NULL, _IOLBF, 0);
	if (argc > 1 && !strcmp(argv[1], "now")) { struct timespec t; clock_gettime(CLOCK_REALTIME, &t); printf("%lld.%06ld\n", (long long)t.tv_sec, t.tv_nsec / 1000); return 0; }
	if (argc > 2 && !strcmp(argv[1], "keys")) return keys(argc - 2, argv + 2);
	if (argc > 2 && !strcmp(argv[1], "lat")) return lat(atoi(argv[2]));
	if (argc > 2 && !strcmp(argv[1], "paint")) return paint(atoi(argv[2]));
	if (argc > 3 && !strcmp(argv[1], "win")) { mkwin(argv[2]); long long e = us() + atoi(argv[3]) * 1000000LL; XEvent x; while (us() < e) got(-1, 500, &x); return 0; }
	fprintf(stderr, "wmtool keys STEP... | lat N | paint SECS | win CLASS SECS\n"); return 2;
}
