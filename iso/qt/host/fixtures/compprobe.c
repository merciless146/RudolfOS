/* 1.6.5 (docs/plan-1.6.5.md Part 11): what programs do around the native desktop's compositor, for comp165_t.sh.
 *   compprobe win [-3] [-e] X Y W H COLOUR SECS   an override-redirect window of that colour (-3: 32 bits deep, COLOUR is AARRGGBB, its colours already
 *                                                 multiplied by AA as such windows' are; -e: only an ellipse of it, X's shape)
 *   compprobe busy X Y W H PER-SEC SECS           a window that draws itself another colour so many times a second; its last colour is printed at the end
 *   compprobe live X Y W H PER-SEC SECS           a program's own window: thin lines, and on them so many times a second a small square of another colour somewhere else, and
 *                                                 one that is always at 40 40. SIGUSR1: it stops drawing, and goes on
 *   compprobe deep X Y W H AARRGGBB PER-SEC SECS  a program's own window of 32 bits, as GTK 4's and a see-through terminal's: that colour (as win -3's), and so many times a
 *                                                 second a line across its middle in another one
 *   compprobe many N W H SECS                     N windows of that size, drawn, one over the other
 *   compprobe full [-3] [-b N] BG FG PER-SEC SECS      a program's own window, full screen: FG, drawn when X asks for it and so many times a second (0: only then), on a
 *                                                 background BG that X puts there first (seen: the program had to draw again). SIGUSR1: in and out of full screen;
 *                                                 SIGUSR2: it closes. -b N: its _NET_WM_BYPASS_COMPOSITOR
 *   compprobe sync [-n] MS FULL SMALL SECS        a program's own window that takes MS to draw itself at a new size, as a page does: the colour FULL full screen, SMALL else, and until then what was there.
 *                                                 It says when it has (_NET_WM_SYNC_REQUEST, the window managers' way); -n: it never does. SIGUSR1: in and out of full screen; its requests are counted
 *   compprobe alert X Y W H SECS                  a window as one of the desktop's own native apps has it; SIGUSR1: it asks for the visual sound alert, as Settings does when that is ticked
 *   compprobe kept WINDOW                         1 when the X server keeps a picture of that window (or of the one of the desktop's around it), 0 when it is drawn straight
 *   compprobe inner WINDOW                        1 when the X server keeps a picture of that window by itself, beside the one of what it is in
 *   compprobe cm                                  1 when a compositor says that it is here (_NET_WM_CM_S0), else 0
 *   compprobe forge WINDOW SECS                   events as the X server sends them, made up: that window hidden, moved away, gone; again and again
 *   compprobe own SECS | redirect SECS            another compositor: it holds _NET_WM_CM_S0 | it has every window redirected
 *   gcc -O2 -o compprobe compprobe.c -lX11 -lXext -lXcomposite        GPL-2.0-or-later. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/extensions/shape.h>
#include <X11/extensions/Xcomposite.h>
#include <X11/extensions/sync.h>
#include <X11/Xatom.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
static volatile sig_atomic_t toggle, bye; static int nerr;
static void sig(int s) { if (s == SIGUSR1) toggle = 1; else bye = 1; }
static int count(Display *d, XErrorEvent *e) { (void)d; (void)e; nerr++; return 0; }
static int quiet(Display *d, XErrorEvent *e) { (void)d; (void)e; return 0; }
static void rest(double s) { usleep((useconds_t)(s * 1e6)); }
static Window mk(Display *d, int x, int y, int w, int h, unsigned long col, int deep)
{
	XSetWindowAttributes a = {0}; a.override_redirect = True; a.background_pixel = col; a.border_pixel = 0; XVisualInfo v; int s = DefaultScreen(d);
	if (!deep) return XCreateWindow(d, RootWindow(d, s), x, y, (unsigned)w, (unsigned)h, 0, CopyFromParent, InputOutput, CopyFromParent, CWOverrideRedirect | CWBackPixel, &a);
	if (!XMatchVisualInfo(d, s, 32, TrueColor, &v)) return None;
	a.colormap = XCreateColormap(d, RootWindow(d, s), v.visual, AllocNone);
	return XCreateWindow(d, RootWindow(d, s), x, y, (unsigned)w, (unsigned)h, 0, 32, InputOutput, v.visual, CWOverrideRedirect | CWBackPixel | CWBorderPixel | CWColormap, &a);
}
/* a program's own window; DEEP: of 32 bits */
static Window own(Display *d, int x, int y, int w, int h, unsigned long bg, int deep)
{
	XSetWindowAttributes a = {0}; a.background_pixel = bg; a.border_pixel = 0; XVisualInfo v; int s = DefaultScreen(d); if (!deep || !XMatchVisualInfo(d, s, 32, TrueColor, &v)) return XCreateSimpleWindow(d, RootWindow(d, s), x, y, (unsigned)w, (unsigned)h, 0, 0, bg);
	a.colormap = XCreateColormap(d, RootWindow(d, s), v.visual, AllocNone); return XCreateWindow(d, RootWindow(d, s), x, y, (unsigned)w, (unsigned)h, 0, 32, InputOutput, v.visual, CWBackPixel | CWBorderPixel | CWColormap, &a);
}
int main(int n, char **v)
{
	Display *d = XOpenDisplay(NULL); if (!d || n < 2 || (n < 3 && strcmp(v[1], "cm"))) return 1; XSetErrorHandler(quiet); setvbuf(stdout, NULL, _IOLBF, 0); Window root = DefaultRootWindow(d); const char *op = v[1]; int i = 2, deep = 0, el = 0;
	for (; i < n && v[i][0] == '-' && (v[i][1] == '3' || v[i][1] == 'e') && !v[i][2]; i++) if (v[i][1] == 'e') el = 1; else deep = 1;
	if (!strcmp(op, "win") && n - i >= 6) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); Window x = mk(d, atoi(v[i]), atoi(v[i + 1]), w, h, strtoul(v[i + 4], NULL, 16), deep);
		if (el) { Pixmap m = XCreatePixmap(d, x, (unsigned)w, (unsigned)h, 1); GC g = XCreateGC(d, m, 0, NULL); XFillRectangle(d, m, g, 0, 0, (unsigned)w, (unsigned)h); XSetForeground(d, g, 1); XFillArc(d, m, g, 0, 0, (unsigned)w, (unsigned)h, 0, 360 * 64); XShapeCombineMask(d, x, ShapeBounding, 0, 0, m, ShapeSet); }
		XMapRaised(d, x); XSync(d, False); printf("window %lx\n", x); rest(atof(v[i + 5])); return 0; }
	if (!strcmp(op, "busy") && n - i >= 6) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); Window x = mk(d, atoi(v[i]), atoi(v[i + 1]), w, h, 0, 0); XMapRaised(d, x); GC g = XCreateGC(d, x, 0, NULL); XSync(d, False); printf("window %lx\n", x);
		double per = atof(v[i + 4]); long k = 0, all = (long)(per * atof(v[i + 5])); unsigned long c = 0; for (; k < all; k++) { c = (unsigned long)(0x100000 + k * 0x010305) & 0xffffff; XSetForeground(d, g, c); XFillRectangle(d, x, g, 0, 0, (unsigned)w, (unsigned)h); XFlush(d); rest(1 / per); }
		XSync(d, False); printf("last %06lx\n", c); rest(3); return 0; }
	if (!strcmp(op, "live") && n - i >= 6) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); unsigned q = 7; double per = atof(v[i + 4]), left = atof(v[i + 5]), next = 0; signal(SIGUSR1, sig); Window x = XCreateSimpleWindow(d, root, atoi(v[i]), atoi(v[i + 1]), (unsigned)w, (unsigned)h, 0, 0, 0xffffff); XStoreName(d, x, "live"); XSelectInput(d, x, ExposureMask);
		Pixmap m = XCreatePixmap(d, root, (unsigned)w, (unsigned)h, (unsigned)DefaultDepth(d, DefaultScreen(d))); GC g = XCreateGC(d, m, 0, NULL); XSetForeground(d, g, 0xf8f8f8); XFillRectangle(d, m, g, 0, 0, (unsigned)w, (unsigned)h);
		XSetForeground(d, g, 0x203040); for (int k = 0; k < w + h; k += 7) { XDrawLine(d, m, g, k, 0, k - h, h); if (k < w && k % 3 == 0) XDrawLine(d, m, g, k, 0, k, h / 2); }
		XMapWindow(d, x); XSync(d, False); printf("window %lx\n", x); int still = per <= 0;
		for (; left > 0; left -= .002, next -= .002) {
			XEvent e; int all = 0; while (XPending(d)) { XNextEvent(d, &e); if (e.type == Expose) all = 1; } if (toggle) { toggle = 0; still = !still; }
			if (all) XCopyArea(d, m, x, g, 0, 0, (unsigned)w, (unsigned)h, 0, 0);
			if (!still && next <= 0) { next = 1 / per; int at[2][2]; for (int k = 0; k < 2; k++) at[k][0] = at[k][1] = 40;
				q = q * 1103515245u + 12345; at[1][0] = (int)(q >> 8) % (w - 13); q = q * 1103515245u + 12345; at[1][1] = (int)(q >> 8) % (h - 13); XSetForeground(d, g, (q >> 4) & 0xffffff);
				for (int k = 0; k < 2; k++) { unsigned z = k ? 13 : 60; XFillRectangle(d, m, g, at[k][0], at[k][1], z, z); XCopyArea(d, m, x, g, at[k][0], at[k][1], z, z, at[k][0], at[k][1]); } }
			XFlush(d); rest(.002); }
		return 0; }
	if (!strcmp(op, "deep") && n - i >= 7) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); unsigned long col = strtoul(v[i + 4], NULL, 16); double per = atof(v[i + 5]), left = atof(v[i + 6]), next = 0; long k = 0;
		XSizeHints z = {0}; z.flags = USPosition; Window x = own(d, atoi(v[i]), atoi(v[i + 1]), w, h, 0, 1); XStoreName(d, x, "deep"); XSetWMNormalHints(d, x, &z); XClassHint ch = { "deep", "deep" }; XSetClassHint(d, x, &ch); XSelectInput(d, x, ExposureMask | StructureNotifyMask); GC g = XCreateGC(d, x, 0, NULL); XMapWindow(d, x); XSync(d, False); printf("window %lx\n", x);
		for (; left > 0; left -= .002, next -= .002) {
			XEvent e; int all = 0; while (XPending(d)) { XNextEvent(d, &e); if (e.type == Expose) all = 1; if (e.type == ConfigureNotify && (e.xconfigure.width != w || e.xconfigure.height != h)) { w = e.xconfigure.width; h = e.xconfigure.height; all = 1; } }
			if (all) { XSetForeground(d, g, col); XFillRectangle(d, x, g, 0, 0, (unsigned)w, (unsigned)h); }
			if (per > 0 && next <= 0) { next = 1 / per; k++; XSetForeground(d, g, 0xff000000ul | (unsigned long)(k * 0x030507 & 0xffffff)); XFillRectangle(d, x, g, 40, h / 2, (unsigned)w - 80, 20); }
			XFlush(d); rest(.002); }
		return 0; }
	if (!strcmp(op, "full")) {
		long by = 0; if (n - i >= 2 && !strcmp(v[i], "-b")) { by = atol(v[i + 1]); i += 2; } if (n - i < 4) return 1;
		unsigned long bg = strtoul(v[i], NULL, 16), fg = strtoul(v[i + 1], NULL, 16); double per = atof(v[i + 2]), left = atof(v[i + 3]), next = 0; signal(SIGUSR1, sig); signal(SIGUSR2, sig);
		Window x = own(d, 200, 150, 700, 500, bg, deep); Atom st = XInternAtom(d, "_NET_WM_STATE", False), fs = XInternAtom(d, "_NET_WM_STATE_FULLSCREEN", False);
		XStoreName(d, x, "game"); XChangeProperty(d, x, st, XA_ATOM, 32, PropModeReplace, (unsigned char *)&fs, 1); if (by) XChangeProperty(d, x, XInternAtom(d, "_NET_WM_BYPASS_COMPOSITOR", False), XA_CARDINAL, 32, PropModeReplace, (unsigned char *)&by, 1);
		XSelectInput(d, x, ExposureMask); GC g = XCreateGC(d, x, 0, NULL); XSetForeground(d, g, fg); XMapWindow(d, x); XSync(d, False); printf("window %lx\n", x);
		for (; left > 0 && !bye; left -= .002, next -= .002) {
			XEvent e; int draw = 0; while (XPending(d)) { XNextEvent(d, &e); if (e.type == Expose) draw = 1; } if (per > 0 && next <= 0) { draw = 1; next = 1 / per; }
			if (draw) XFillRectangle(d, x, g, 0, 0, 9000, 9000);
			if (toggle) { toggle = 0; memset(&e, 0, sizeof e); e.xclient.type = ClientMessage; e.xclient.window = x; e.xclient.message_type = st; e.xclient.format = 32; e.xclient.data.l[0] = 2; e.xclient.data.l[1] = (long)fs; XSendEvent(d, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &e); }
			XFlush(d); rest(.002); }
		return 0; }
	if (!strcmp(op, "sync")) {
		int mute = 0, ev, er, mj, mn, w = 700, h = 500, due = -1; if (!strcmp(v[i], "-n")) { mute = 1; i++; } if (n - i < 4 || !XSyncQueryExtension(d, &ev, &er) || !XSyncInitialize(d, &mj, &mn)) return 1; signal(SIGUSR1, sig);
		int ms = atoi(v[i]); unsigned long full = strtoul(v[i + 1], NULL, 16), small = strtoul(v[i + 2], NULL, 16); double left = atof(v[i + 3]); XSyncValue z; XSyncIntToValue(&z, 0); XID k = XSyncCreateCounter(d, z); int has = 0;
		Window x = own(d, 200, 150, w, h, 0, 0); XSetWindowBackgroundPixmap(d, x, None); Atom st = XInternAtom(d, "_NET_WM_STATE", False), fs = XInternAtom(d, "_NET_WM_STATE_FULLSCREEN", False), sr = XInternAtom(d, "_NET_WM_SYNC_REQUEST", False);
		XSizeHints sh = {0}; sh.flags = USPosition; XSetWMNormalHints(d, x, &sh); XStoreName(d, x, "sync"); XSetWMProtocols(d, x, &sr, 1); XChangeProperty(d, x, XInternAtom(d, "_NET_WM_SYNC_REQUEST_COUNTER", False), XA_CARDINAL, 32, PropModeReplace, (unsigned char *)&k, 1);
		XSetWindowAttributes at = {0}; at.bit_gravity = NorthWestGravity; XChangeWindowAttributes(d, x, CWBitGravity, &at); XSelectInput(d, x, ExposureMask | StructureNotifyMask); GC g = XCreateGC(d, x, 0, NULL); XMapWindow(d, x); XSync(d, False); printf("window %lx\n", x); unsigned long col = small;
		for (; left > 0; left -= .002) {
			XEvent e; int draw = 0; while (XPending(d)) { XNextEvent(d, &e); if (e.type == Expose && due < 0) draw = 1; if (e.type == ConfigureNotify && (e.xconfigure.width != w || e.xconfigure.height != h)) { w = e.xconfigure.width; h = e.xconfigure.height; due = ms / 2; }
				if (e.type == ClientMessage && (Atom)e.xclient.data.l[0] == sr) { has = 1; XSyncIntsToValue(&z, (unsigned)e.xclient.data.l[2], (int)e.xclient.data.l[3]); puts("asked"); } }
			if (due >= 0 && --due < 0) { draw = 2; col = w >= DisplayWidth(d, DefaultScreen(d)) ? full : small; } if (draw) { XSetForeground(d, g, col); XFillRectangle(d, x, g, 0, 0, 9000, 9000); } if (draw == 2 && has && !mute) XSyncSetCounter(d, k, z);
			if (toggle) { toggle = 0; memset(&e, 0, sizeof e); e.xclient.type = ClientMessage; e.xclient.window = x; e.xclient.message_type = st; e.xclient.format = 32; e.xclient.data.l[0] = 2; e.xclient.data.l[1] = (long)fs; XSendEvent(d, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &e); }
			XFlush(d); rest(.002); }
		return 0; }
	if (!strcmp(op, "alert") && n - i >= 5) {
		signal(SIGUSR1, sig); Window x = own(d, 0, 0, atoi(v[i + 2]), atoi(v[i + 3]), 0x777777, 0); XClassHint ch = { "rudolf-settings", "Rudolf" }; XSetClassHint(d, x, &ch); XStoreName(d, x, "alert"); XMapWindow(d, x); XMoveWindow(d, x, atoi(v[i]), atoi(v[i + 1])); XSync(d, False); printf("window %lx\n", x); Atom q = XInternAtom(d, "_RUDOLF_ASK", False);
		for (double left = atof(v[i + 4]); left > 0; left -= .01) { if (toggle) { toggle = 0; XChangeProperty(d, x, q, XInternAtom(d, "UTF8_STRING", False), 8, PropModeReplace, (const unsigned char *)"vflash notify", 13); XEvent e; memset(&e, 0, sizeof e); e.xclient.type = ClientMessage; e.xclient.window = x; e.xclient.message_type = q;
				e.xclient.format = 32; XSendEvent(d, root, False, SubstructureRedirectMask | SubstructureNotifyMask, &e); } XSync(d, False); rest(.01); }
		return 0; }
	if (!strcmp(op, "cm")) { printf("%d\n", XGetSelectionOwner(d, XInternAtom(d, "_NET_WM_CM_S0", False)) != None); return 0; }
	if (!strcmp(op, "inner")) { XSetErrorHandler(count); Pixmap m = XCompositeNameWindowPixmap(d, strtoul(v[2], NULL, 16)); XSync(d, False); if (!nerr) XFreePixmap(d, m); printf("%d\n", !nerr); return 0; }
	if (!strcmp(op, "kept")) {
		Window w = strtoul(v[2], NULL, 16), r, p, *k; unsigned c; for (;;) { if (!XQueryTree(d, w, &r, &p, &k, &c)) return 1; if (k) XFree(k); if (p == r) break; w = p; }
		XSetErrorHandler(count); Pixmap m = XCompositeNameWindowPixmap(d, w); XSync(d, False); if (!nerr) XFreePixmap(d, m); printf("%d\n", !nerr); return 0; }
	if (!strcmp(op, "many") && n - i >= 4) {
		int k = atoi(v[i]); for (int j = 0; j < k; j++) { Window x = mk(d, 0, 0, atoi(v[i + 1]), atoi(v[i + 2]), 0x204060 + (unsigned long)j * 0x101010, 0); XMapRaised(d, x); XClearWindow(d, x); }
		XSync(d, False); puts("there"); rest(atof(v[i + 3])); return 0; }
	if (!strcmp(op, "forge") && n - i >= 2) {
		Window w = strtoul(v[i], NULL, 0); double s = atof(v[i + 1]);
		for (double t = 0; t < s; t += .01) { XEvent e; memset(&e, 0, sizeof e); e.type = UnmapNotify; e.xunmap.event = root; e.xunmap.window = w; XSendEvent(d, root, False, SubstructureNotifyMask, &e);
			memset(&e, 0, sizeof e); e.type = ConfigureNotify; e.xconfigure.event = root; e.xconfigure.window = w; e.xconfigure.x = -5000; e.xconfigure.width = e.xconfigure.height = 10; XSendEvent(d, root, False, SubstructureNotifyMask, &e);
			memset(&e, 0, sizeof e); e.type = DestroyNotify; e.xdestroywindow.event = root; e.xdestroywindow.window = w; XSendEvent(d, root, False, SubstructureNotifyMask, &e); XFlush(d); rest(.01); }
		puts("sent"); return 0; }
	if (!strcmp(op, "own")) { Window x = mk(d, -9, -9, 1, 1, 0, 0); XSetSelectionOwner(d, XInternAtom(d, "_NET_WM_CM_S0", False), x, CurrentTime); XSync(d, False); puts("mine"); rest(atof(v[2])); return 0; }
	if (!strcmp(op, "redirect")) { XCompositeRedirectSubwindows(d, root, CompositeRedirectManual); XSync(d, False); puts("mine"); rest(atof(v[2])); return 0; }
	return 1;
}
