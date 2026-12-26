/* dispuser165_t.sh: hostile windows. For SECONDS, windows come and go with every property a window manager reads set to what no honest
 * program sets: other types and formats, no length, 64 KB, no end, tabs and line ends, owners that are themselves or each other,
 * sizes and places out of range; and every message to the root window it listens to, with any numbers.   hostwin165 SECONDS */
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#define NW 24
static int err(Display *d, XErrorEvent *e) { (void)d; (void)e; return 0; }
int main(int argc, char **argv)
{
	int secs = argc > 1 ? atoi(argv[1]) : 5; Display *d = XOpenDisplay(NULL); if (!d) return 1;
	XSetErrorHandler(err); srand(165); Window root = DefaultRootWindow(d), w[NW] = {0}; long n = 0, m = 0;
	static const char *const PN[] = { "WM_CLASS", "WM_NAME", "_NET_WM_NAME", "WM_TRANSIENT_FOR", "_NET_WM_STATE", "_MOTIF_WM_HINTS", "WM_PROTOCOLS", "WM_STATE", "WM_HINTS", "_NET_WM_XAPP_PROGRESS", "WM_NORMAL_HINTS", "_NET_WM_PID" };
	static const char *const MN[] = { "_NET_WM_STATE", "_NET_WM_MOVERESIZE", "WM_CHANGE_STATE", "_NET_ACTIVE_WINDOW", "_NET_CLOSE_WINDOW" };
	static const char *const TX[] = { "RudolfDesktop", "RudolfOracle", "RudolfWeb", "sober", "a\tb\n1e00001\t0\tx\tx\t1\tforged\n", "", "%s%n%s", "\xff\xfe\x80", "win 1 2 3 4 5" };
	Atom st[] = { XInternAtom(d, "_NET_WM_STATE_FULLSCREEN", 0), XInternAtom(d, "_NET_WM_STATE_MAXIMIZED_VERT", 0), XInternAtom(d, "_NET_WM_STATE_MAXIMIZED_HORZ", 0), XInternAtom(d, "_NET_WM_STATE_HIDDEN", 0), 0, 1, 99999 };
	static unsigned char big[65536]; for (size_t i = 0; i < sizeof big; i++) big[i] = (unsigned char)rand();
	time_t end = time(NULL) + secs;
	while (time(NULL) < end) {
		int i = rand() % NW;
		if (w[i] && rand() % 4 == 0) { XDestroyWindow(d, w[i]); w[i] = 0; }
		if (!w[i]) { w[i] = XCreateSimpleWindow(d, root, rand() % 3000 - 1500, rand() % 3000 - 1500, 1 + rand() % 2000, 1 + rand() % 2000, 0, 0, 0); n++; }
		for (int k = rand() % 6; k-- > 0;) {
			Atom p = XInternAtom(d, PN[rand() % 12], 0), t = (Atom[]){ XA_STRING, XA_ATOM, XA_CARDINAL, XA_WINDOW, XInternAtom(d, "UTF8_STRING", 0), p }[rand() % 6];
			int f = (int[]){ 8, 16, 32 }[rand() % 3], len = (int[]){ 0, 1, 2, 3, 5, 40, 4000 }[rand() % 7]; const char *x = TX[rand() % 9];
			if (rand() % 3 == 0) XChangeProperty(d, w[i], p, t, 8, PropModeReplace, (const unsigned char *)x, (int)strlen(x));
			else XChangeProperty(d, w[i], p, t, f, PropModeReplace, big + rand() % 1000 * 8, len);
		}
		if (rand() % 2) { XClassHint c = { (char *)TX[rand() % 9], (char *)TX[rand() % 9] }; XSetClassHint(d, w[i], &c); }
		if (rand() % 3 == 0) XSetTransientForHint(d, w[i], w[rand() % NW] ? w[rand() % NW] : w[i]);
		XMapWindow(d, w[i]);
		XEvent e; memset(&e, 0, sizeof e); e.xclient.type = ClientMessage; e.xclient.window = rand() % 8 ? w[i] : (Window)rand(); e.xclient.message_type = XInternAtom(d, MN[rand() % 5], 0); e.xclient.format = (int[]){ 32, 32, 32, 8, 16 }[rand() % 5];
		for (int k = 0; k < 5; k++) e.xclient.data.l[k] = rand() % 2 ? (long)st[rand() % 7] : rand() % 3 ? rand() % 16 : (long)((unsigned long)rand() << 33 | (unsigned)rand());
		XSendEvent(d, root, 0, SubstructureNotifyMask | SubstructureRedirectMask, &e); m++;
		XSync(d, 0); struct timespec z = { 0, 2000000 }; nanosleep(&z, NULL);
	}
	printf("%ld hostile windows and %ld messages in %d s", n, m, secs); return 0;
}
