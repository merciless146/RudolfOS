/* 1.6.5 (docs/plan-1.6.5.md Part 11): what programs do around the native desktop's compositor, for comp165_t.sh.
 *   compprobe win [-3] [-e] X Y W H COLOUR SECS   an override-redirect window of that colour (-3: 32 bits deep, COLOUR is AARRGGBB, its colours already
 *                                                 multiplied by AA as such windows' are; -e: only an ellipse of it, X's shape)
 *   compprobe busy X Y W H PER-SEC SECS           a window that draws itself another colour so many times a second; its last colour is printed at the end
 *   compprobe many N W H SECS                     N windows of that size, drawn, one over the other
 *   compprobe forge WINDOW SECS                   events as the X server sends them, made up: that window hidden, moved away, gone; again and again
 *   compprobe own SECS | redirect SECS            another compositor: it holds _NET_WM_CM_S0 | it has every window redirected
 *   gcc -O2 -o compprobe compprobe.c -lX11 -lXext -lXcomposite        GPL-2.0-or-later. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/extensions/shape.h>
#include <X11/extensions/Xcomposite.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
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
int main(int n, char **v)
{
	Display *d = XOpenDisplay(NULL); if (!d || n < 3) return 1; XSetErrorHandler(quiet); setvbuf(stdout, NULL, _IOLBF, 0); Window root = DefaultRootWindow(d); const char *op = v[1]; int i = 2, deep = 0, el = 0;
	for (; i < n && v[i][0] == '-' && (v[i][1] == '3' || v[i][1] == 'e') && !v[i][2]; i++) if (v[i][1] == 'e') el = 1; else deep = 1;
	if (!strcmp(op, "win") && n - i >= 6) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); Window x = mk(d, atoi(v[i]), atoi(v[i + 1]), w, h, strtoul(v[i + 4], NULL, 16), deep);
		if (el) { Pixmap m = XCreatePixmap(d, x, (unsigned)w, (unsigned)h, 1); GC g = XCreateGC(d, m, 0, NULL); XFillRectangle(d, m, g, 0, 0, (unsigned)w, (unsigned)h); XSetForeground(d, g, 1); XFillArc(d, m, g, 0, 0, (unsigned)w, (unsigned)h, 0, 360 * 64); XShapeCombineMask(d, x, ShapeBounding, 0, 0, m, ShapeSet); }
		XMapRaised(d, x); XSync(d, False); printf("window %lx\n", x); rest(atof(v[i + 5])); return 0; }
	if (!strcmp(op, "busy") && n - i >= 6) {
		int w = atoi(v[i + 2]), h = atoi(v[i + 3]); Window x = mk(d, atoi(v[i]), atoi(v[i + 1]), w, h, 0, 0); XMapRaised(d, x); GC g = XCreateGC(d, x, 0, NULL); XSync(d, False); printf("window %lx\n", x);
		double per = atof(v[i + 4]); long k = 0, all = (long)(per * atof(v[i + 5])); unsigned long c = 0; for (; k < all; k++) { c = (unsigned long)(0x100000 + k * 0x010305) & 0xffffff; XSetForeground(d, g, c); XFillRectangle(d, x, g, 0, 0, (unsigned)w, (unsigned)h); XFlush(d); rest(1 / per); }
		XSync(d, False); printf("last %06lx\n", c); rest(3); return 0; }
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
