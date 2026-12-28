/* Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): what wm165_t.py does inside the guest, as root: a keyboard and a mouse of
 * its own (HID devices through root's /dev/uhid, where a Bluetooth LE keyboard comes from: since #1539 rudolf-display takes no typing
 * from what a program makes up through /dev/uinput, and a lid switch cannot be made this way), and the time rudolf-display takes from the kernel's event to the program's window. Tests only.
 *   wmtool keys STEP...     a keyboard of its own is plugged in, does the steps and is unplugged:
 *                             29+56+111  these keys pressed in turn, let go in reverse;  hold:MS:29+56+14  the last held MS
 *                             wait:MS
 *   wmtool hot FILE N       the volume-up key N times, each timed until FILE has grown (a stand-in hotkey script's one line)
 *   wmtool lat N            N times each: a key, a small pointer movement and a click on a window of its own, each timed from the
 *                           write to the made-up device to the X event; and (unless Native is the window manager) N/5 places given
 *                           as the desktop gives them (/run/rudolf/wm-ask; before 1.6.5 wm), timed to the window's new place. Microseconds
 *   wmtool paint SECS       a window repainted whole, 60 times a second: how many times it could be (the software display's copy)
 *   wmtool fast SECS        the same as often as the screen's server takes it (a program's own frame rate)
 *   wmtool win CLASS SECS   an app window of that class, left there
 *   wmtool now              the clock, as strace -ttt writes it
 * Build: gcc -O2 -o wmtool wmtool.c -lX11. GPL-2.0-or-later. */
#include <dlfcn.h>
#include <X11/Xatom.h>
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <fcntl.h>
#include <linux/input.h>
#include <linux/uhid.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

static long long us(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000000LL + t.tv_nsec / 1000; }
static int fd = -1;
static const unsigned char KBD[] = {   /* 1 a keyboard, 2 the consumer keys, 3 the power key, 4 the microphone's mute */
	0x05,0x01,0x09,0x06,0xA1,0x01,0x85,0x01,0x05,0x07,0x19,0xE0,0x29,0xE7,0x15,0x00,0x25,0x01,0x75,0x01,0x95,0x08,0x81,0x02,0x75,0x08,0x95,0x06,0x26,0xFF,0x00,0x19,0x00,0x2A,0xFF,0x00,0x81,0x00,0xC0,
	0x05,0x0C,0x09,0x01,0xA1,0x01,0x85,0x02,0x15,0x00,0x26,0xFF,0x03,0x19,0x00,0x2A,0xFF,0x03,0x75,0x10,0x95,0x01,0x81,0x00,0xC0,
	0x05,0x01,0x09,0x80,0xA1,0x01,0x85,0x03,0x15,0x00,0x25,0x01,0x19,0x81,0x29,0x83,0x75,0x01,0x95,0x03,0x81,0x02,0x75,0x05,0x95,0x01,0x81,0x01,0xC0,
	0x05,0x0C,0x09,0x01,0xA1,0x01,0x85,0x04,0x05,0x0B,0x09,0x2F,0x15,0x00,0x25,0x01,0x75,0x01,0x95,0x01,0x81,0x02,0x75,0x07,0x81,0x01,0xC0 };
static const unsigned char MOUSE[] = { 0x05,0x01,0x09,0x02,0xA1,0x01,0x09,0x01,0xA1,0x00,0x05,0x09,0x19,0x01,0x29,0x03,0x15,0x00,0x25,0x01,0x75,0x01,0x95,0x03,0x81,0x02,0x75,0x05,0x95,0x01,0x81,0x01,
	0x05,0x01,0x09,0x30,0x09,0x31,0x15,0x81,0x25,0x7F,0x75,0x08,0x95,0x02,0x81,0x06,0xC0,0xC0 };
static struct uhid_event U;
static void put(void) { if (write(fd, &U, sizeof U) != sizeof U) { perror("/dev/uhid"); exit(1); } }
static void report(const unsigned char *b, int n) { memset(&U, 0, sizeof U); U.type = UHID_INPUT2; U.u.input2.size = n; memcpy(U.u.input2.data, b, n); put(); }
/* the kernel's key code -> the HID usage: the page (7 keyboard, 12 consumer, 1 system, 11 telephony) and the number */
static const struct { int k, page, use; } US[] = { {KEY_A,7,4}, {KEY_B,7,5}, {KEY_C,7,6}, {KEY_J,7,0x0D}, {KEY_L,7,0x0F}, {KEY_ESC,7,0x29}, {KEY_BACKSPACE,7,0x2A}, {KEY_TAB,7,0x2B}, {KEY_DELETE,7,0x4C},
	{KEY_LEFTCTRL,7,0xE0}, {KEY_LEFTSHIFT,7,0xE1}, {KEY_LEFTALT,7,0xE2}, {KEY_LEFTMETA,7,0xE3}, {KEY_VOLUMEUP,12,0xE9}, {KEY_VOLUMEDOWN,12,0xEA}, {KEY_MUTE,12,0xE2},
	{KEY_BRIGHTNESSUP,12,0x6F}, {KEY_BRIGHTNESSDOWN,12,0x70}, {KEY_POWER,1,0x81}, {KEY_MICMUTE,11,0x2F} };
static void key(int k, int down)
{
	static unsigned char kb[8] = {1};
	for (size_t i = 0; i < sizeof US / sizeof *US; i++) if (US[i].k == k) {
		int u = US[i].use;
		if (US[i].page == 7) { if (u >= 0xE0) { if (down) kb[1] |= 1 << (u - 0xE0); else kb[1] &= ~(1 << (u - 0xE0)); } else for (int j = 2; j < 8; j++) { if (down && !kb[j]) { kb[j] = u; break; } if (!down && kb[j] == u) kb[j] = 0; } report(kb, 8); }
		else if (US[i].page == 12) { unsigned char b[3] = {2, down ? u & 255 : 0, down ? u >> 8 : 0}; report(b, 3); }
		else { unsigned char b[2] = {US[i].page == 1 ? 3 : 4, down ? 1 : 0}; report(b, 2); }
		return; }
	fprintf(stderr, "wmtool: no key %d\n", k); exit(1);
}
static void mouse(int button, int dx) { unsigned char b[3] = {button, (unsigned char)dx, 0}; report(b, 3); }
static void device(const char *name, int m)
{
	fd = open("/dev/uhid", O_RDWR); if (fd < 0) { perror("/dev/uhid"); exit(1); }
	memset(&U, 0, sizeof U); U.type = UHID_CREATE2; snprintf((char *)U.u.create2.name, sizeof U.u.create2.name, "%s", name);
	U.u.create2.bus = BUS_BLUETOOTH; U.u.create2.vendor = 0x1209; U.u.create2.product = m ? 0x0c43 : 0x0c42; U.u.create2.rd_size = m ? sizeof MOUSE : sizeof KBD; memcpy(U.u.create2.rd_data, m ? MOUSE : KBD, U.u.create2.rd_size);
	put(); usleep(3500000);   /* (rudolf-display looks for new devices every 2 s) */
}
static void gone(void) { usleep(200000); memset(&U, 0, sizeof U); U.type = UHID_DESTROY; put(); close(fd); fd = -1; }

static void combo(const char *s, int hold)
{
	int k[8], n = 0; char b[128]; snprintf(b, sizeof b, "%s", s);
	for (char *t = strtok(b, "+"); t && n < 8; t = strtok(NULL, "+")) k[n++] = atoi(t);
	for (int i = 0; i < n; i++) { key(k[i], 1); usleep(30000); }
	usleep(hold * 1000);
	for (int i = n; i-- > 0;) { key(k[i], 0); usleep(30000); }
	usleep(300000);
}
static int keys(int n, char **a)
{
	device("WM165 keyboard", 0);
	for (int i = 0; i < n; i++) {
		if (!strncmp(a[i], "wait:", 5)) usleep(atoi(a[i] + 5) * 1000);
		else if (!strncmp(a[i], "hold:", 5)) { char *c = strchr(a[i] + 5, ':'); if (c) combo(c + 1, atoi(a[i] + 5)); }
		else combo(a[i], 40);
	}
	gone(); return 0;
}
static long size_of(const char *f) { struct stat st; return stat(f, &st) ? 0 : (long)st.st_size; }
static int cmp(const void *a, const void *b) { long long x = *(const long long *)a, y = *(const long long *)b; return x < y ? -1 : x > y; }
static void say(const char *k, long long *v, int n, int lost)
{
	if (!n) { printf("LAT %s n=0 lost=%d\n", k, lost); return; }
	qsort(v, n, sizeof *v, cmp); printf("LAT %s n=%d lost=%d p50=%lld p95=%lld p99=%lld max=%lld\n", k, n, lost, v[n / 2], v[n * 95 / 100], v[n * 99 / 100], v[n - 1]);
}
static int hot(const char *f, int N)
{
	long long *v = calloc(N + 1, sizeof *v); int n = 0, lost = 0; device("WM165 keyboard", 0);
	for (int i = 0; i < N; i++) {
		long was = size_of(f); long long t = us(), end = t + 1000000; key(KEY_VOLUMEUP, 1); while (size_of(f) == was && us() < end) usleep(50);
		if (size_of(f) == was) lost++; else v[n++] = us() - t;
		key(KEY_VOLUMEUP, 0); usleep(130000);
	}
	say("hotkey", v, n, lost); gone(); return 0;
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
/* Native: its sign-in screen keeps the keyboard and lies over every window since 1.6.5 (Part 11), as it should. So there the event is seen as X
   gets it (XInput's raw events, which no grab holds back), not in this program's window: 0 when it is so */
static int raw_op;
static int raw_on(void)
{
	void *h = dlopen("libXi.so.6", RTLD_NOW); int ev, er, ma = 2, mi = 2; unsigned char b[3] = {0}; struct { int dev, len; unsigned char *mask; } m = {1, sizeof b, b};   /* (XIEventMask, XIAllMasterDevices) */
	int (*ver)(Display *, int *, int *) = h ? (int (*)(Display *, int *, int *))dlsym(h, "XIQueryVersion") : NULL; int (*sel)(Display *, Window, void *, int) = h ? (int (*)(Display *, Window, void *, int))dlsym(h, "XISelectEvents") : NULL;
	if (!ver || !sel || !XQueryExtension(d, "XInputExtension", &raw_op, &ev, &er) || ver(d, &ma, &mi)) { raw_op = 0; printf("LAT: no XInput 2\n"); return -1; }
	for (int i = 13; i <= 17; i += 2) b[i >> 3] |= 1 << (i & 7);   /* XI_RawKeyPress, XI_RawButtonPress, XI_RawMotion */
	sel(d, DefaultRootWindow(d), &m, 1); XSync(d, False); return 0;
}
/* the next event of this type, within ms; its time of arrival, or -1 */
static long long got(int type, int ms, XEvent *e)
{
	long long end = us() + ms * 1000LL; int raw = type == KeyPress ? 13 : type == ButtonPress ? 15 : 17;
	for (;;) {
		while (XPending(d)) { XNextEvent(d, e); if (raw_op ? e->type == GenericEvent && e->xcookie.extension == raw_op && e->xcookie.evtype == raw : e->type == type) return us(); }
		long long left = end - us(); if (left <= 0) return -1;
		struct pollfd p = {ConnectionNumber(d), POLLIN, 0}; poll(&p, 1, (int)(left / 1000) + 1);
	}
}
static void drain(void) { XEvent e; XSync(d, False); while (XPending(d)) XNextEvent(d, &e); }
static int lat(int N)
{
	long long *v = calloc(N + 1, sizeof *v); int n = 0, lost = 0; XEvent e; Window w = mkwin("WM165Lat"); usleep(3000000);
	int native = !access("/run/rudolf/wm-native", F_OK); if (native) raw_on();
	XSetInputFocus(d, w, RevertToParent, CurrentTime); XSync(d, False);
	device("WM165 lat keyboard", 0); drain();
	for (int i = 0; i < N; i++) {
		long long t = us(); key(KEY_J, 1); long long g = got(KeyPress, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		key(KEY_J, 0); usleep(12000 + rand() % 9000); drain();
	}
	say("key", v, n, lost); gone();
	Window r, c; int rx, ry, wx, wy; unsigned m; XWindowAttributes a; XGetWindowAttributes(d, w, &a);
	XTranslateCoordinates(d, w, DefaultRootWindow(d), a.width / 2, a.height / 2, &rx, &ry, &c); XWarpPointer(d, None, DefaultRootWindow(d), 0, 0, 0, 0, rx, ry); XSync(d, False);
	device("WM165 lat mouse", 1); drain(); n = lost = 0;
	for (int i = 0; i < N; i++) {
		long long t = us(); mouse(0, i & 1 ? 9 : -9); long long g = got(MotionNotify, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		usleep(12000 + rand() % 9000); drain();
	}
	say("move", v, n, lost); n = lost = 0;
	for (int i = 0; i < N; i++) {
		long long t = us(); mouse(1, 0); long long g = got(ButtonPress, 1000, &e); if (g < 0) { if (++lost > 20) break; } else v[n++] = g - t;
		mouse(0, 0); usleep(12000 + rand() % 9000); drain();
	}
	say("click", v, n, lost); gone();
	XQueryPointer(d, DefaultRootWindow(d), &r, &c, &rx, &ry, &wx, &wy, &m);
	if (native) { printf("LAT place native: rudolf-native is the window manager\n"); return 0; }
	n = lost = 0;
	for (int i = 0; i < N / 5; i++) {   /* (as rudolfd writes it for the desktop: apps/show) */
		int x = 80 + (i % 7) * 11, y = 90 + (i % 5) * 9; long long t = us(), g = -1, end = t + 2000000;
		FILE *f = fopen(access("/run/rudolf/display", F_OK) ? "/run/rudolf/wm" : "/run/rudolf/wm-ask", "w"); if (!f) break; fprintf(f, "win %lx %d %d 640 420", (unsigned long)w, x, y); fclose(f);
		while (us() < end) { long long q = got(ConfigureNotify, 300, &e); if (q > 0) { Window ch; int ax, ay; XTranslateCoordinates(d, w, DefaultRootWindow(d), 0, 0, &ax, &ay, &ch); if (ax == x && ay == y) { g = q; break; } } }
		if (g < 0) lost++; else v[n++] = g - t;
		usleep(30000 + rand() % 20000);
	}
	say("place", v, n, lost); return 0;
}
static int paint(int secs, int fast)
{
	Window w = mkwin("WM165Paint"); usleep(3000000); XWindowAttributes a; XGetWindowAttributes(d, w, &a); GC g = XCreateGC(d, w, 0, NULL);
	long long t0 = us(), next = t0; int n = 0;
	while (us() - t0 < secs * 1000000LL) { XSetForeground(d, g, (unsigned)rand() & 0xffffff); XFillRectangle(d, w, g, 0, 0, a.width, a.height); XSync(d, False); n++; if (fast) continue; next += 16667; long long l = next - us(); if (l > 0) usleep(l); }
	printf("%s %d times in %d s, %dx%d\n", fast ? "FAST" : "PAINT", n, secs, a.width, a.height); return 0;
}
int main(int argc, char **argv)
{
	setvbuf(stdout, NULL, _IOLBF, 0);
	if (argc > 1 && !strcmp(argv[1], "now")) { struct timespec t; clock_gettime(CLOCK_REALTIME, &t); printf("%lld.%06ld\n", (long long)t.tv_sec, t.tv_nsec / 1000); return 0; }
	if (argc > 2 && !strcmp(argv[1], "keys")) return keys(argc - 2, argv + 2);
	if (argc > 3 && !strcmp(argv[1], "hot")) return hot(argv[2], atoi(argv[3]));
	if (argc > 2 && !strcmp(argv[1], "lat")) return lat(atoi(argv[2]));
	if (argc > 2 && !strcmp(argv[1], "paint")) return paint(atoi(argv[2]), 0);
	if (argc > 2 && !strcmp(argv[1], "fast")) return paint(atoi(argv[2]), 1);
	if (argc > 3 && !strcmp(argv[1], "win")) { mkwin(argv[2]); long long e = us() + atoi(argv[3]) * 1000000LL; XEvent x; while (us() < e) got(-1, 500, &x); return 0; }
	fprintf(stderr, "wmtool keys STEP... | hot FILE N | lat N | paint SECS | win CLASS SECS\n"); return 2;
}
