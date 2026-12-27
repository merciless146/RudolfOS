/* 1.6.5 Part 11, item 4: a stand-in for the native desktop's compositor, for the tests alone (compsw165_t.sh, native_compsw165_t.sh,
 * compsw165_q.py): put into a test's build of rudolf-native with -DCOMP_CORE=2 -DCOMP_STANDIN='"...compstand.inc"', never into a release's.
 * It takes the screen as a compositor does (every window redirected, the overlay painted from the windows' pictures) and paints a square of
 * one colour, 00c853, 24x24 at the top left, so a picture shows whether it is the one drawing. It draws everything again at each change:
 * simple, not fast. What it does wrong is a word in $HOME/compstand, read when it starts and before every paint, so a test can write the word
 * and then change something on the screen:
 *   ok | crash | hang | leak | black | exit | grab (holds the X server) | nopaint (takes the screen, never paints) | refuse
 * Every start is a line in $HOME/compstand.log (its process, the word). GPL-2.0-or-later. */
#include <X11/extensions/Xcomposite.h>
#include <X11/extensions/Xdamage.h>
#include <X11/extensions/Xfixes.h>
#include <X11/extensions/Xrender.h>
#include <X11/extensions/shape.h>
static int st_err; static int st_xerr(Display *d, XErrorEvent *e) { (void)d; st_err = e->error_code; return 0; }
static void st_word(char *w, size_t n) { char p[512]; snprintf(p, sizeof p, "%s/compstand", getenv("HOME")); size_t k = comp_slurp(p, w, n - 1); w[k] = 0; w[strcspn(w, " \r\n")] = 0; if (!*w) snprintf(w, n, "ok"); }
typedef struct { Window w; Damage d; } StWin;
static int comp_body(void)
{
	char w[24], p[512]; st_word(w, sizeof w);
	snprintf(p, sizeof p, "%s/compstand.log", getenv("HOME")); FILE *lf = fopen(p, "a"); if (lf) { fprintf(lf, "%d %s\n", (int)getpid(), w); fclose(lf); }
	if (!strcmp(w, "refuse")) return CG_X_REFUSED;
	Display *D = XOpenDisplay(NULL); if (!D) return CG_X_REFUSED;
	XSetErrorHandler(st_xerr); int sc = DefaultScreen(D), W = DisplayWidth(D, sc), H = DisplayHeight(D, sc), dev, der, a, b; Window root = RootWindow(D, sc);
	if (!XCompositeQueryExtension(D, &a, &b) || !XDamageQueryExtension(D, &dev, &der) || !XFixesQueryExtension(D, &a, &b)) return CG_X_REFUSED;
	cg_take(); st_err = 0; XCompositeRedirectSubwindows(D, root, CompositeRedirectManual); XSync(D, False); if (st_err) return CG_X_REFUSED;
	XSelectInput(D, root, SubstructureNotifyMask); Window ov = XCompositeGetOverlayWindow(D, root);
	XserverRegion none = XFixesCreateRegion(D, NULL, 0); XFixesSetWindowShapeRegion(D, ov, ShapeInput, 0, 0, none);
	XRenderPictFormat *vf = XRenderFindVisualFormat(D, DefaultVisual(D, sc)); Picture op = XRenderCreatePicture(D, ov, vf, 0, NULL);
	Pixmap back = XCreatePixmap(D, root, W, H, DefaultDepth(D, sc)); Picture bp = XRenderCreatePicture(D, back, vf, 0, NULL);
	static StWin L[512]; int n = 0, left = 1; struct pollfd pf = { ConnectionNumber(D), POLLIN, 0 };
	for (;;) {
		while (XPending(D)) { XEvent e; XNextEvent(D, &e); left = 1;
			if (e.type == dev + XDamageNotify) XDamageSubtract(D, ((XDamageNotifyEvent *)&e)->damage, None, None); }
		if (left) {
			st_word(w, sizeof w);
			if (!strcmp(w, "crash")) { volatile int *z = NULL; *z = 1; }
			if (!strcmp(w, "hang")) for (;;) pause();
			if (!strcmp(w, "grab")) { XGrabServer(D); XSync(D, False); CG_SH->frames++; cg_timer(0); for (;;) pause(); }   /* (it says it paints, and holds everybody else) */
			if (!strcmp(w, "exit")) return 0;
			static int leaked; if (!strcmp(w, "leak")) for (; leaked < 260; leaked++) { char *m = malloc(1 << 20); if (m) memset(m, 1, 1 << 20); }
			if (!strcmp(w, "nopaint")) { cg_timer(0); for (;;) pause(); }
			XRenderColor bg = { 0, 0, 0, 0xffff }, mk = { 0, 0xc8c8, 0x5353, 0xffff }; XRenderFillRectangle(D, PictOpSrc, bp, &bg, 0, 0, W, H);
			Window r, par, *c = NULL; unsigned nc = 0; if (strcmp(w, "black") && XQueryTree(D, root, &r, &par, &c, &nc)) {
				for (unsigned i = 0; i < nc; i++) {
					XWindowAttributes t; if (c[i] == ov || !XGetWindowAttributes(D, c[i], &t) || t.class != InputOutput) continue;
					int k = 0; while (k < n && L[k].w != c[i]) k++;
					if (k == n && n < 512) { L[n].w = c[i]; L[n++].d = XDamageCreate(D, c[i], XDamageReportNonEmpty); }
					if (t.map_state != IsViewable) continue;
					st_err = 0; Pixmap px = XCompositeNameWindowPixmap(D, c[i]); XSync(D, False); if (st_err || !px) continue;
					XRenderPictFormat *f = XRenderFindVisualFormat(D, t.visual); XRenderPictureAttributes pa; pa.subwindow_mode = IncludeInferiors; Picture q = XRenderCreatePicture(D, px, f, CPSubwindowMode, &pa);
					XserverRegion g = XFixesCreateRegionFromWindow(D, c[i], WindowRegionBounding); XFixesTranslateRegion(D, g, t.x + t.border_width, t.y + t.border_width); XFixesSetPictureClipRegion(D, bp, 0, 0, g);
					XRenderComposite(D, f && f->direct.alphaMask ? PictOpOver : PictOpSrc, q, None, bp, 0, 0, 0, 0, t.x, t.y, t.width + 2 * t.border_width, t.height + 2 * t.border_width);
					XFixesSetPictureClipRegion(D, bp, 0, 0, None); XFixesDestroyRegion(D, g); XRenderFreePicture(D, q); XFreePixmap(D, px);
				}
				if (c) XFree(c);
				XRenderFillRectangle(D, PictOpSrc, bp, &mk, 0, 0, 24, 24);
			}
			XRenderComposite(D, PictOpSrc, bp, None, op, 0, 0, 0, 0, 0, 0, W, H); XSync(D, False); cg_painted(); left = 0; continue;   /* (what came in meanwhile first) */
		}
		cg_sleep(0); poll(&pf, 1, -1); cg_woke();
	}
}
