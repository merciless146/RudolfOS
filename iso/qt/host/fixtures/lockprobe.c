/* 1.6.5 (docs/plan-1.6.5.md Part 11): what a program can do to the lock screen, for lock165_t.sh. Three things in one:
 *   lockprobe win [-o] [-a] [-r] [-f] [-s] X Y W H RRGGBB SECS     a window of that colour, there for SECS; each key it is given is printed ("key XX")
 *      -o override-redirect (a menu's or a tooltip's kind)   -a asks for the keyboard by the window manager (_NET_ACTIVE_WINDOW), 10 times a second
 *      -r raises itself 10 times a second   -f takes the keyboard itself (XSetInputFocus) once, after a second   -F the same 10 times a second   -s full screen (_NET_WM_STATE)
 *   lockprobe see SECS X,Y ...      the screen's colours there, read without a pause; a line "MS-from-start COUNT COLOUR..." for each run of the same, then "looks COUNT MS"
 *   lockprobe keys WINDOW SECS     how long after that window is shown it has the keyboard, in ms ("never" when it does not get it)
 *   gcc -O2 -o lockprobe lockprobe.c -lX11        GPL-2.0-or-later. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/Xatom.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static int quiet(Display *d, XErrorEvent *e) { (void)d; (void)e; return 0; }   /* (the keyboard asked for by a window not shown: BadMatch) */
static int see(Display *d, int n, char **v)
{
	double secs = atof(v[0]) * 1e3, t0 = now(), at = 0; char last[400] = ""; long run = 0, all = 0; Window r = DefaultRootWindow(d);
	while (now() - t0 < secs) {
		char s[400] = ""; for (int i = 1; i < n && i < 30; i++) { int x = 0, y = 0; char b[16]; if (sscanf(v[i], "%d,%d", &x, &y) != 2) return 1; XImage *m = XGetImage(d, r, x, y, 1, 1, AllPlanes, ZPixmap); if (!m) return 1;
			snprintf(b, sizeof b, " %06lx", XGetPixel(m, 0, 0) & 0xffffff); strcat(s, b); XDestroyImage(m); }
		all++; if (strcmp(s, last)) { if (run) printf("%.1f %ld%s\n", at, run, last); strcpy(last, s); run = 0; at = now() - t0; } run++; }
	printf("%.1f %ld%s\nlooks %ld %.1f\n", at, run, last, all, now() - t0); return 0;
}
static int keys(Display *d, Window w, double secs)
{
	double end = now() + secs * 1e3, t = 0; int was = 1;
	while (now() < end) { XWindowAttributes a; Window f = None; int rv, vis = XGetWindowAttributes(d, w, &a) && a.map_state == IsViewable; XGetInputFocus(d, &f, &rv);
		if (vis && !was) t = now();
		was = vis; if (vis && t > 0 && f == w) { printf("%.1f\n", now() - t); return 0; } }
	puts("never"); return 0;
}
int main(int n, char **v)
{
	Display *d = XOpenDisplay(NULL); if (!d || n < 3) return 1; XSetErrorHandler(quiet); setvbuf(stdout, NULL, _IOLBF, 0);
	if (!strcmp(v[1], "see")) return see(d, n - 2, v + 2);
	if (!strcmp(v[1], "keys")) return n < 4 ? 1 : keys(d, strtoul(v[2], NULL, 0), atof(v[3]));
	int i = 2, o = 0, a = 0, r = 0, f = 0, s = 0; for (; i < n && v[i][0] == '-' && v[i][1] >= 'A'; i++) switch (v[i][1]) { case 'o': o = 1; break; case 'a': a = 1; break; case 'r': r = 1; break; case 'f': f = 1; break; case 'F': f = 2; break; case 's': s = 1; break; }
	if (n - i < 6) return 1;
	Window root = DefaultRootWindow(d);
	XSetWindowAttributes at = {0}; at.background_pixel = strtoul(v[i + 4], NULL, 16); at.override_redirect = o; at.event_mask = KeyPressMask;
	Window w = XCreateWindow(d, root, atoi(v[i]), atoi(v[i + 1]), atoi(v[i + 2]), atoi(v[i + 3]), 0, CopyFromParent, InputOutput, CopyFromParent, CWBackPixel | CWOverrideRedirect | CWEventMask, &at);
	XStoreName(d, w, "lockprobe"); if (s) { Atom fs = XInternAtom(d, "_NET_WM_STATE_FULLSCREEN", False); XChangeProperty(d, w, XInternAtom(d, "_NET_WM_STATE", False), XA_ATOM, 32, PropModeReplace, (unsigned char *)&fs, 1); }
	XMapRaised(d, w); XFlush(d); printf("window %lx\n", w); double end = now() + atof(v[i + 5]) * 1e3; int k = 0;
	while (now() < end) { XEvent e; while (XPending(d)) { XNextEvent(d, &e); if (e.type == KeyPress) printf("key %lx\n", XLookupKeysym(&e.xkey, 0)); }
		if (++k % 20 == 0) { if (a) { XEvent c = {0}; c.xclient.type = ClientMessage; c.xclient.window = w; c.xclient.message_type = XInternAtom(d, "_NET_ACTIVE_WINDOW", False); c.xclient.format = 32; c.xclient.data.l[0] = 1;
				XSendEvent(d, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &c); }
			if (r) XRaiseWindow(d, w);
			if (f && (k == 200 || f == 2)) XSetInputFocus(d, w, RevertToPointerRoot, CurrentTime);
			XFlush(d); }
		usleep(5000); }
	return 0;
}
