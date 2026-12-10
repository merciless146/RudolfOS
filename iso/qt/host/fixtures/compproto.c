/* 1.6.4 Part 15, item 1: the compositor's measure, before anything is built into rudolf-native.
 * A prototype X11 compositor (XComposite redirects every top-level window, XDamage says what changed, XRender paints the screen
 * from the windows' pictures into a back buffer and then onto Composite's overlay window, the X Present extension paces it to the
 * screen's refresh, a 60 Hz timer where Present is missing), with the loads it is measured under and the numbers it reports.
 *
 *   compproto [--comp on|off] [--load idle|scroll|video|type] [--secs N] [--spawn N] [--xpid PID] [--change] [--fullscreen]
 *             [--maxed] [--hold FILE] [--name TAG]
 *   COMPPROTO_NO_PRESENT=1: paced by the 60 Hz timer, Present left unused
 *
 *   --comp on       composite the screen (off: no compositor, the same loads: the numbers to compare against)
 *   --load          idle: nothing changes; scroll: an 800x500 window scrolls 4 pixels every 16 ms (XCopyArea + the new strip);
 *                   video: a 640x360 picture replaced 30 times a second (XPutImage); type: a letter drawn every 250 ms in a small
 *                   window, timed from the moment it is drawn to the moment it is on the screen (with the compositor: the paint
 *                   that carried it, finished; without: the drawing itself, finished) -- what the compositor adds to "a key typed
 *                   to the letter drawn"
 *   --spawn N       N windows of the tool's own, sized as apps are (the host test, where there are no apps); 0 in QEMU (real apps)
 *   --xpid PID      the X server: its memory (VmRSS) and processor time read from /proc before, during and after
 *   --change        (test) one spawned window repainted half way through: the screen must show it by the next frames
 *   --fullscreen    (test) one spawned window the whole screen's size on top: left unredirected (item 4's rule)
 *   --maxed         the spawned windows all maximized: the worst case for memory
 *   --probe X,Y ... (test) print the screen's pixel at each point as RRGGBB (the root's picture: what is on the screen), then end
 *   --hold FILE     (test) once running, write FILE and wait until it is removed (the host test reads the screen meanwhile)
 * One JSON line on stdout: the phase's numbers. Exit 0; 3 if another compositor holds the screen (the redirect refused: never a
 * crash); 2 on a missing extension or display. Nothing is changed when it ends: X undoes a client's redirection when it goes. */
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/Xatom.h>
#include <X11/extensions/Xcomposite.h>
#include <X11/extensions/Xdamage.h>
#include <X11/extensions/Xrender.h>
#include <X11/extensions/Xfixes.h>
#include <X11/extensions/shape.h>
#include <X11/extensions/Xpresent.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/resource.h>

static double now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static int xerr_code, xerr_req;
static int on_xerr(Display *d, XErrorEvent *e) { (void)d; xerr_code = e->error_code; xerr_req = e->request_code; return 0; }

/* ---- /proc: the X server's memory and time */
static long rss_kb(int pid)
{
	if (pid <= 0) return -1; char p[64], l[256]; snprintf(p, sizeof p, "/proc/%d/status", pid); FILE *f = fopen(p, "r"); if (!f) return -1; long v = -1;
	while (fgets(l, sizeof l, f)) if (!strncmp(l, "VmRSS:", 6)) { v = atol(l + 6); break; }
	fclose(f); return v;
}
static double cpu_s(int pid)
{
	if (pid <= 0) return -1; char p[64], b[2048]; snprintf(p, sizeof p, "/proc/%d/stat", pid); FILE *f = fopen(p, "r"); if (!f) return -1;
	size_t n = fread(b, 1, sizeof b - 1, f); fclose(f); b[n] = 0; char *q = strrchr(b, ')'); if (!q) return -1;
	unsigned long ut = 0, st = 0; /* fields after ')': state(3) ... utime(14) stime(15) */
	if (sscanf(q + 2, "%*c %*d %*d %*d %*d %*d %*u %*u %*u %*u %*u %lu %lu", &ut, &st) != 2) return -1;
	return (double)(ut + st) / sysconf(_SC_CLK_TCK);
}
static double self_cpu_s(void) { struct rusage r; getrusage(RUSAGE_SELF, &r); return r.ru_utime.tv_sec + r.ru_stime.tv_sec + (r.ru_utime.tv_usec + r.ru_stime.tv_usec) / 1e6; }

/* ---- numbers */
#define MAXS 200000
static double frames[MAXS]; static int nframes;
static double lats[4096]; static int nlats;
static int dcmp(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return x < y ? -1 : x > y; }
static double pct(double *v, int n, double p) { if (!n) return -1; qsort(v, n, sizeof *v, dcmp); int i = (int)(p * (n - 1) + 0.5); return v[i]; }

/* ---- the compositor */
typedef struct Win { Window id; int x, y, w, h, bw, depth, mapped, redirected_off; Visual *vis; Damage dmg; Pixmap pix; Picture pic; int argb; struct Win *next; } Win;
static Display *D; static int SCR, SW, SH; static Window ROOT, OVL; static Picture OVLPIC, BACKPIC; static Pixmap BACKPIX;
static Win *wins; static XserverRegion DIRTY; static int dirty_any, restack = 1, damage_ev, comp_on;
static Window tool_win[16]; static int ntool;  /* the loads' own windows: not counted as an app's, still composited */
static Window unredir; static long pix_bytes, pix_peak; static int present_fell_back;

static Win *find(Window w) { for (Win *p = wins; p; p = p->next) if (p->id == w) return p; return NULL; }
static void win_release(Win *p)
{
	if (p->pic) { XRenderFreePicture(D, p->pic); p->pic = 0; }
	if (p->pix) { XFreePixmap(D, p->pix); p->pix = 0; }
}
static void win_bind(Win *p)
{
	win_release(p); if (!p->mapped || p->redirected_off) return;
	xerr_code = 0; p->pix = XCompositeNameWindowPixmap(D, p->id); XSync(D, False); if (xerr_code) { p->pix = 0; return; }
	XRenderPictFormat *f = XRenderFindVisualFormat(D, p->vis); if (!f) return;
	p->argb = f->type == PictTypeDirect && f->direct.alphaMask;
	XRenderPictureAttributes pa = { .subwindow_mode = IncludeInferiors }; p->pic = XRenderCreatePicture(D, p->pix, f, CPSubwindowMode, &pa);
}
static void add_rect(int x, int y, int w, int h) { XRectangle r = { x, y, w, h }; XserverRegion t = XFixesCreateRegion(D, &r, 1); XFixesUnionRegion(D, DIRTY, DIRTY, t); XFixesDestroyRegion(D, t); dirty_any = 1; }
static void rebuild(void)
{
	Window r, par, *k = NULL; unsigned n = 0; if (!XQueryTree(D, ROOT, &r, &par, &k, &n)) return;
	Win *old = wins, *list = NULL, **tail = &list;
	for (unsigned i = 0; i < n; i++) {
		if (k[i] == OVL) continue;
		XWindowAttributes a; xerr_code = 0; if (!XGetWindowAttributes(D, k[i], &a) || xerr_code || a.class == InputOnly) continue;
		Win *p = NULL, **pp = &old; for (; *pp; pp = &(*pp)->next) if ((*pp)->id == k[i]) { p = *pp; *pp = p->next; break; }
		int was_mapped = p ? p->mapped : 0, ow = p ? p->w : 0, oh = p ? p->h : 0;
		if (!p) { p = calloc(1, sizeof *p); p->id = k[i]; p->dmg = XDamageCreate(D, k[i], XDamageReportNonEmpty); }
		int moved = p->x != a.x || p->y != a.y;
		if (was_mapped && (moved || ow != a.width || oh != a.height)) add_rect(p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw);
		p->x = a.x; p->y = a.y; p->w = a.width; p->h = a.height; p->bw = a.border_width; p->depth = a.depth; p->vis = a.visual;
		p->mapped = a.map_state == IsViewable;
		if (p->mapped && (!was_mapped || ow != a.width || oh != a.height || !p->pic)) win_bind(p);
		if (!p->mapped) win_release(p);
		if (p->mapped != was_mapped || moved || ow != a.width || oh != a.height) add_rect(p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw);
		p->next = NULL; *tail = p; tail = &p->next;
	}
	if (k) XFree(k);
	for (Win *p = old; p; ) { Win *nx = p->next; if (p->mapped) add_rect(p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw); win_release(p); xerr_code = 0; XDamageDestroy(D, p->dmg); free(p); p = nx; }
	wins = list;
	/* item 4's rule: the topmost window the whole screen's size, opaque, is drawn straight to the screen, unredirected */
	Win *top = NULL; for (Win *p = wins; p; p = p->next) if (p->mapped) top = p;
	Window want = top && !top->argb && top->x <= 0 && top->y <= 0 && top->x + top->w + 2 * top->bw >= SW && top->y + top->h + 2 * top->bw >= SH ? top->id : 0;
	if (want != unredir) {
		if (unredir) { Win *u = find(unredir); XCompositeRedirectWindow(D, unredir, CompositeRedirectManual); if (u) { u->redirected_off = 0; win_bind(u); } add_rect(0, 0, SW, SH); }
		if (want) { XCompositeUnredirectWindow(D, want, CompositeRedirectManual); Win *u = find(want); if (u) { u->redirected_off = 1; win_release(u); } }
		/* the overlay must not hide the full-screen window: emptied while it is drawn straight, whole again after */
		if (want) { XserverRegion e = XFixesCreateRegion(D, NULL, 0); XFixesSetWindowShapeRegion(D, OVL, ShapeBounding, 0, 0, e); XFixesDestroyRegion(D, e); }
		else XFixesSetWindowShapeRegion(D, OVL, ShapeBounding, 0, 0, None);
		unredir = want; XSync(D, False);
	}
	pix_bytes = 0; for (Win *p = wins; p; p = p->next) if (p->pix) pix_bytes += (long)(p->w + 2 * p->bw) * (p->h + 2 * p->bw) * 4;
	if (pix_bytes > pix_peak) pix_peak = pix_bytes;
	restack = 0;
}
static int PRESENT; static unsigned long PSERIAL = 1;
static double paint(void)
{
	double t0 = now_ms();
	if (unredir) { XFixesSetRegion(D, DIRTY, NULL, 0); dirty_any = 0; return -1; }   /* nothing of ours on the screen meanwhile */
	XFixesSetPictureClipRegion(D, BACKPIC, 0, 0, DIRTY);
	XRenderColor bg = { 0, 0, 0, 0xffff }; XRenderFillRectangle(D, PictOpSrc, BACKPIC, &bg, 0, 0, SW, SH);
	for (Win *p = wins; p; p = p->next) if (p->mapped && p->pic)
		XRenderComposite(D, p->argb ? PictOpOver : PictOpSrc, p->pic, None, BACKPIC, 0, 0, 0, 0, p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw);
	if (PRESENT)   /* the back buffer to the screen at its next refresh (vsync): only what changed; Present's completion says when */
		XPresentPixmap(D, OVL, BACKPIX, PSERIAL++, None, DIRTY, 0, 0, None, None, None, PresentOptionNone, 0, 0, 0, NULL, 0);
	else { XFixesSetPictureClipRegion(D, OVLPIC, 0, 0, DIRTY); XRenderComposite(D, PictOpSrc, BACKPIC, None, OVLPIC, 0, 0, 0, 0, 0, 0, SW, SH); }
	XFixesSetRegion(D, DIRTY, NULL, 0); dirty_any = 0;
	XSync(D, False); return now_ms() - t0;
}

/* ---- the loads (their own connection: an app's, not the compositor's) */
static Display *C; static GC CG; static Window LW; static int LWW, LWH; static XImage *VIM; static unsigned frame_no;
static Window mkwin(int x, int y, int w, int h, unsigned long px, int over)
{
	XSetWindowAttributes a = { .background_pixel = px, .override_redirect = over, .event_mask = ExposureMask };
	Window w0 = XCreateWindow(C, RootWindow(C, DefaultScreen(C)), x, y, w, h, 0, CopyFromParent, InputOutput, CopyFromParent, CWBackPixel | CWOverrideRedirect | CWEventMask, &a);
	XStoreName(C, w0, "compproto"); XMapRaised(C, w0); return w0;
}
static void fill(Window w, unsigned long px, int x, int y, int ww, int hh) { XSetForeground(C, CG, px); XFillRectangle(C, w, CG, x, y, ww, hh); }

int main(int argc, char **argv)
{
	const char *load = "idle", *hold = NULL, *tag = ""; int secs = 10, spawn = 0, xpid = 0, change = 0, fullscreen = 0, maxed = 0;
	if (argc > 2 && !strcmp(argv[1], "--probe")) {
		Display *d = XOpenDisplay(NULL); if (!d) return 2; Window r = DefaultRootWindow(d);
		for (int i = 2; i < argc; i++) { int x, y; if (sscanf(argv[i], "%d,%d", &x, &y) != 2) return 2; XImage *im = XGetImage(d, r, x, y, 1, 1, AllPlanes, ZPixmap);
			printf("%s%06lx", i > 2 ? " " : "", im ? XGetPixel(im, 0, 0) & 0xffffff : 0); if (im) XDestroyImage(im); }
		printf("\n"); return 0;
	}
	for (int i = 1; i < argc; i++) {
		if (!strcmp(argv[i], "--comp") && i + 1 < argc) comp_on = !strcmp(argv[++i], "on");
		else if (!strcmp(argv[i], "--load") && i + 1 < argc) load = argv[++i];
		else if (!strcmp(argv[i], "--secs") && i + 1 < argc) secs = atoi(argv[++i]);
		else if (!strcmp(argv[i], "--spawn") && i + 1 < argc) spawn = atoi(argv[++i]);
		else if (!strcmp(argv[i], "--xpid") && i + 1 < argc) xpid = atoi(argv[++i]);
		else if (!strcmp(argv[i], "--hold") && i + 1 < argc) hold = argv[++i];
		else if (!strcmp(argv[i], "--name") && i + 1 < argc) tag = argv[++i];
		else if (!strcmp(argv[i], "--change")) change = 1;
		else if (!strcmp(argv[i], "--fullscreen")) fullscreen = 1;
		else if (!strcmp(argv[i], "--maxed")) maxed = 1;
		else { fprintf(stderr, "compproto: unknown %s\n", argv[i]); return 2; }
	}
	D = XOpenDisplay(NULL); C = XOpenDisplay(NULL); if (!D || !C) { fprintf(stderr, "compproto: no display\n"); return 2; }
	XSetErrorHandler(on_xerr); SCR = DefaultScreen(D); ROOT = RootWindow(D, SCR); SW = DisplayWidth(D, SCR); SH = DisplayHeight(D, SCR);
	int ev, er, mj, mn, dmg_err, has_present = 0, pre_op = 0;
	if (!XCompositeQueryExtension(D, &ev, &er) || !XCompositeQueryVersion(D, &mj, &mn) || (mj == 0 && mn < 2)) { printf("{\"err\":\"no Composite 0.2\"}\n"); return 2; }
	if (!XDamageQueryExtension(D, &damage_ev, &dmg_err) || !XFixesQueryExtension(D, &ev, &er) || !XRenderQueryExtension(D, &ev, &er)) { printf("{\"err\":\"no Damage, XFixes or Render\"}\n"); return 2; }
	{ int pe, perr; has_present = XPresentQueryExtension(D, &pre_op, &pe, &perr); }
	CG = XCreateGC(C, RootWindow(C, DefaultScreen(C)), 0, NULL);

	/* the apps (host test): five windows as an app's sizes go, each its own colour */
	static const unsigned long cols[] = { 0xc03030, 0x30a040, 0x3050c0, 0xc0a020, 0x9030b0, 0x20a0a0, 0x808080, 0xe07020 };
	Window apps[16]; int na = 0;
	for (int i = 0; i < spawn && i < 8; i++) {
		int w = SW * (90 - 12 * i) / 100, h = SH * (85 - 12 * i) / 100, x = 20 + 40 * i, y = 20 + 30 * i;
		if (maxed) { w = SW; h = SH - 40; x = 0; y = 0; }   /* the worst case for memory: every app maximized (the taskbar's 40 px left) */
		apps[na] = mkwin(x, y, w, h, cols[i], 0); na++;
	}
	if (fullscreen) apps[na++] = mkwin(0, 0, SW, SH, 0x204060, 1);
	XSync(C, False);

	/* the load's window, on top of everything (its own: not managed, so no frame is drawn around it) */
	int is_scroll = !strcmp(load, "scroll"), is_video = !strcmp(load, "video"), is_type = !strcmp(load, "type");
	if (is_scroll) { LWW = 800 < SW - 40 ? 800 : SW - 40; LWH = 500 < SH - 40 ? 500 : SH - 40; }
	else if (is_video) { LWW = 640; LWH = 360; }
	else if (is_type) { LWW = 320; LWH = 60; }
	if (LWW) { LW = mkwin(SW - LWW - 30, 40, LWW, LWH, 0xffffff, 1); tool_win[ntool++] = LW; XSync(C, False); }
	if (is_video) { char *b = malloc((size_t)LWW * LWH * 4); VIM = XCreateImage(C, DefaultVisual(C, DefaultScreen(C)), DefaultDepth(C, DefaultScreen(C)), ZPixmap, 0, b, LWW, LWH, 32, 0); }

	/* the X server's memory before the compositor takes the screen (redirecting makes every window's picture at once) */
	XSync(C, False); { double w0 = now_ms(); while (now_ms() - w0 < 300) { while (XPending(C)) { XEvent e; XNextEvent(C, &e); } usleep(20000); } }
	long rss0 = rss_kb(xpid), rss_peak = rss0; double xcpu0 = cpu_s(xpid), cpu0 = self_cpu_s();
	/* the compositor takes the screen */
	int refused = 0;
	if (comp_on) {
		xerr_code = 0; XCompositeRedirectSubwindows(D, ROOT, CompositeRedirectManual); XSync(D, False);
		if (xerr_code) refused = 1;
		else {
			XSelectInput(D, ROOT, SubstructureNotifyMask | ExposureMask);
			OVL = XCompositeGetOverlayWindow(D, ROOT);
			XserverRegion none = XFixesCreateRegion(D, NULL, 0); XFixesSetWindowShapeRegion(D, OVL, ShapeInput, 0, 0, none); XFixesDestroyRegion(D, none);
			XRenderPictFormat *vf = XRenderFindVisualFormat(D, DefaultVisual(D, SCR));
			OVLPIC = XRenderCreatePicture(D, OVL, vf, 0, NULL);
			BACKPIX = XCreatePixmap(D, ROOT, SW, SH, DefaultDepth(D, SCR)); BACKPIC = XRenderCreatePicture(D, BACKPIX, vf, 0, NULL);
			DIRTY = XFixesCreateRegion(D, NULL, 0); add_rect(0, 0, SW, SH);
			if (has_present && !getenv("COMPPROTO_NO_PRESENT")) { XPresentSelectInput(D, OVL, PresentCompleteNotifyMask); PRESENT = 1; }
		}
	}
	if (refused) { printf("{\"name\":\"%s\",\"comp\":\"refused\",\"err\":\"another compositor holds the screen\"}\n", tag); fflush(stdout); return 3; }

	double t_start = now_ms(), t_end = t_start + secs * 1000.0, next_load = t_start, next_tick = t_start, pending_t0 = -1, last_msc_t = 0;
	int waiting_msc = 0, use_present = comp_on && PRESENT, msc_frames = 0, held = 0, changed = 0, xfd = ConnectionNumber(D), cfd = ConnectionNumber(C);
	int damage_seen = 0, scroll_y = 0; double carried_t0 = -1, next_rss = 0;
	if (comp_on) rebuild();
	while (now_ms() < t_end || (hold && held == 1)) {
		double t = now_ms();
		if (hold && !held && t > t_start + 1500) { FILE *f = fopen(hold, "w"); if (f) { fprintf(f, "%d %d\n", SW, SH); fclose(f); } held = 1; }
		if (hold && held == 1 && access(hold, F_OK)) held = 2;
		if (hold && held == 1 && t > t_start + 60000) held = 2;
		if (change && !changed && t > t_start + secs * 500.0 && na) { fill(apps[0], 0xf0f0f0, 0, 0, 200, 200); XFlush(C); changed = 1; }
		/* the load: one step when it is due */
		if (LW && t >= next_load) {
			if (is_scroll) { XCopyArea(C, LW, LW, CG, 0, 4, LWW, LWH - 4, 0, 0); scroll_y += 4;
				for (int r = 0; r < 4; r++) { int line = (scroll_y + r) % 24; fill(LW, line < 16 ? ((line * 13 + scroll_y / 24 * 37) % 200 + 40) * 0x010101 : 0xffffff, 0, LWH - 4 + r, LWW, 1); }
				next_load += 16.6; }
			else if (is_video) { frame_no++; for (int y = 0; y < LWH; y++) { unsigned *row = (unsigned *)(VIM->data + (size_t)y * VIM->bytes_per_line);
					for (int x = 0; x < LWW; x++) row[x] = ((x + frame_no * 3) & 255) << 16 | ((y + frame_no * 2) & 255) << 8 | (((x ^ y) + frame_no) & 255); }
				XPutImage(C, LW, CG, VIM, 0, 0, 0, 0, LWW, LWH); next_load += 33.3; }
			else if (is_type) { fill(LW, 0xffffff, 0, 0, LWW, LWH); XSetForeground(C, CG, 0x000000); char s[2] = { 'a' + frame_no++ % 26, 0 };
				XDrawString(C, LW, CG, 10 + (frame_no % 20) * 14, 36, s, 1);
				if (comp_on) { XFlush(C); if (pending_t0 < 0) pending_t0 = t; }
				else { XSync(C, False); if (nlats < 4096) lats[nlats++] = now_ms() - t; }
				next_load += 250; }
			XFlush(C);
			if (next_load < t) next_load = t;
		}
		while (XPending(C)) { XEvent e; XNextEvent(C, &e); }
		/* the compositor: what changed, then a paint once per refresh */
		if (comp_on) {
			while (XPending(D)) {
				XEvent e; XNextEvent(D, &e);
				if (e.type == damage_ev + XDamageNotify) {
					XDamageNotifyEvent *de = (XDamageNotifyEvent *)&e; Win *p = find(de->drawable); damage_seen++;
					XserverRegion part = XFixesCreateRegion(D, NULL, 0); XDamageSubtract(D, de->damage, None, part);
					if (p && p->mapped && !p->redirected_off) { XFixesTranslateRegion(D, part, p->x + p->bw, p->y + p->bw); XFixesUnionRegion(D, DIRTY, DIRTY, part); dirty_any = 1; }
					XFixesDestroyRegion(D, part);
				} else if (e.type == CreateNotify || e.type == DestroyNotify || e.type == MapNotify || e.type == UnmapNotify || e.type == ConfigureNotify || e.type == ReparentNotify || e.type == CirculateNotify) restack = 1;
				else if (e.type == Expose && e.xexpose.window == ROOT) add_rect(0, 0, SW, SH);
				else if (e.type == GenericEvent && use_present && e.xcookie.extension == pre_op && XGetEventData(D, &e.xcookie)) {
					if (e.xcookie.evtype == PresentCompleteNotify) { waiting_msc = 0; msc_frames++; last_msc_t = now_ms();
						if (carried_t0 >= 0) { if (nlats < 4096) lats[nlats++] = last_msc_t - carried_t0; carried_t0 = -1; } }
					XFreeEventData(D, &e.xcookie);
				}
			}
			if (restack) rebuild();
			/* a paint when something changed and the last one is on the screen (Present) or a refresh's time has passed (the timer):
			   at most once per refresh, nothing at all while nothing changes */
			if (use_present && waiting_msc && now_ms() - last_msc_t > 500) { use_present = PRESENT = 0; waiting_msc = 0; present_fell_back = 1; } /* Present stopped answering: the timer */
			int due = use_present ? !waiting_msc : t >= next_tick;
			if (due && dirty_any) {
				double ft = paint(); if (ft >= 0 && nframes < MAXS) frames[nframes++] = ft;
				if (ft < 0) pending_t0 = -1;   /* drawn straight: nothing of ours to wait for */
				else if (use_present) { waiting_msc = 1; last_msc_t = now_ms(); if (pending_t0 >= 0) { carried_t0 = pending_t0; pending_t0 = -1; } }
				else { next_tick = now_ms() + 1000.0 / 60; if (pending_t0 >= 0) { if (nlats < 4096) lats[nlats++] = now_ms() - pending_t0; pending_t0 = -1; } }
			}
		}
		if (t >= next_rss) { long r = rss_kb(xpid); if (r > rss_peak) rss_peak = r; next_rss = t + 250; }
		/* wait for the next thing: an event on either connection, the load's step, the timer */
		double wake = t_end; if (LW && next_load < wake) wake = next_load; if (comp_on && !use_present && dirty_any && next_tick < wake) wake = next_tick;
		int to = (int)(wake - now_ms()); if (to < 0) to = 0; if (to > 50) to = 50;
		if (XPending(D) || XPending(C)) continue;
		struct pollfd pf[2] = { { xfd, POLLIN, 0 }, { cfd, POLLIN, 0 } }; poll(pf, 2, to);
	}
	double el = (now_ms() - t_start) / 1000.0, xcpu = cpu_s(xpid), cpu = self_cpu_s(); long rss1 = rss_kb(xpid);
	int nw = 0, nr = 0; for (Win *p = wins; p; p = p->next) if (p->mapped) { nw++; if (p->pix) nr++; }
	long backb = comp_on ? (long)SW * SH * 4 : 0; int nf = nframes, nl = nlats;
	double f50 = pct(frames, nf, .5), f95 = pct(frames, nf, .95), fmax = nf ? frames[nf - 1] : -1;
	double l50 = pct(lats, nl, .5), l95 = pct(lats, nl, .95);
	printf("{\"name\":\"%s\",\"comp\":\"%s\",\"load\":\"%s\",\"secs\":%.2f,\"screen\":[%d,%d],\"present\":%s,\"paced_by\":\"%s\","
	       "\"present_fell_back\":%s,\"windows\":%d,\"redirected\":%d,\"unredirected_fullscreen\":%s,\"pixmaps_mb\":%.2f,\"pixmaps_peak_mb\":%.2f,\"backbuffer_mb\":%.2f,"
	       "\"frames\":%d,\"fps\":%.1f,\"frame_ms_p50\":%.3f,\"frame_ms_p95\":%.3f,\"frame_ms_max\":%.3f,\"damage_events\":%d,"
	       "\"latency_n\":%d,\"latency_ms_p50\":%.3f,\"latency_ms_p95\":%.3f,"
	       "\"self_cpu_pct\":%.2f,\"x_cpu_pct\":%.2f,\"x_rss_mb_start\":%.1f,\"x_rss_mb_peak\":%.1f,\"x_rss_mb_end\":%.1f,\"apps_spawned\":%d}\n",
	       tag, comp_on ? "on" : "off", load, el, SW, SH, has_present ? "true" : "false", !comp_on ? "none" : use_present ? "present" : "timer", present_fell_back ? "true" : "false",
	       nw, nr, unredir ? "true" : "false", pix_bytes / 1048576.0, pix_peak / 1048576.0, backb / 1048576.0,
	       nf, nf / el, f50, f95, fmax, damage_seen, nl, l50, l95,
	       100 * (cpu - cpu0) / el, xpid > 0 ? 100 * (xcpu - xcpu0) / el : -1, rss0 / 1024.0, rss_peak / 1024.0, rss1 / 1024.0, na);
	fflush(stdout);
	return 0;
}
