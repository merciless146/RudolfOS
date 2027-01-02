/*
 * native-comp.inc - the native desktop's compositor (1.6.5, docs/plan-1.6.5.md Part 11; the design: docs/compositor-1.6.5.md). Included by
 * native-compsw.inc, twice: near the top of rudolf-native.c for its names, before main() for the rest; nothing at all while compswitch.h's
 * COMP_CORE is 0. Two halves that share one page of memory and two eventfds:
 *   - the desktop's half (comp_lock, comp_drawn, comp_unlock): which windows may be seen while the computer is locked;
 *   - comp_body(): the compositor, in a process of its own (compguard.h), with its own connection to the X server. Every window that is a
 *     child of the root is kept off the screen by the X server; the screen is put together from their pictures on Composite's overlay, only
 *     where something changed that can be seen, once a refresh, and not at all while nothing changes.
 * A full-screen window (a game, a video) is left out of it: comp_full() says which windows are full screen and where; the X server draws
 * those straight on the screen, and the overlay is cut open over them (nc_direct).
 * The windows' shadows and their round corners are drawn here too (comp_shades says which windows have them), so that they fall on the windows
 * behind and not on the desktop alone. So are the small pictures of windows in the overview and in a workspace's preview (comp_thumbs says which and
 * where): right behind that window of the desktop's, which has a hole for each. The magnifier is the finished picture drawn larger round the
 * pointer (comp_magnify), so what may not be seen while locked is not in it either.
 * Display Properties' transitions of windows and menus are drawn here (comp_runs says which are running, since when and with what), at each picture's own time and from the page's own numbers
 * (litepoint.h): Fade and Zoom, a window or menu see-through or smaller; Reveal and LitePoint, only a part of it, and LitePoint's lines and points of light over everything, as bright as they are on the
 * page. One that has gone meanwhile, or has another size by now, is drawn from its last picture, which is kept for so long.
 * While the desktop changes something that takes more than one step (one pop-up for another, a window into or out of full screen whose program has not drawn itself at its new size yet), that part of the screen
 * stays as it is until it is done, a second at most, and the rest goes on (nc_freeze). The ring of the visual sound alerts is drawn here too (comp_ring), while locked as well: it shows a colour and nothing else.
 * The rule for the lock: from comp_lock() on, a window that is not on the desktop's list is never painted, whatever lies where.
 * The programs are not told that a compositor is here (the selection _NET_WM_CM_S0): Chromium would make every window 32 bits deep, and a full-screen one could not be drawn
 * straight any more (docs/compositor-1.6.5.md, 11 and 27). A program's window of 32 bits has a frame of 32 bits (comp_deep), so the X server keeps one picture of both; it is painted as
 * without a compositor all the same: nothing of the desktop is seen through it.
 * No picture is ever read: the X server is told what to draw from what. Nothing here takes a message from another program, and of the
 * others' windows only sizes, shapes and the order are looked at.
 * libxcb is looked up when the compositor starts (it is loaded already: Xlib's own), and the few requests of Composite, Damage, Fixes, Shape
 * and Present are written out below: no library more in the image, none more loaded, and the program links as before. GPL-2.0-or-later.
 */
#ifndef NC_NAMES
#define NC_NAMES
static void comp_lock(void); static void comp_drawn(void); static void comp_unlock(void); static void comp_listed(void); static int comp_hid(Window w); static void comp_full(void);
static int comp_pop(GtkWidget *w, int over); static int comp_see(GtkWidget *w); static void comp_swap(void); static int comp_size(void *client); static void comp_sized(void *app, unsigned no); static int comp_ring(int b);
static int comp_shading(void); static void comp_shades(void); static Visual *comp_deep(const XWindowAttributes *wa); static int comp_mags(void); static void comp_magnify(void); static void comp_runs(void); static void comp_back(Window f, Window clip);
typedef struct { double x, y, w, h, s, r; unsigned win; int box; } NcThumb;   /* a window's picture made small (comp_thumbs): its place on the screen, its scale; r: how round its corners are, where it lies over another's; box: which of its window's places for them it stays in */
static void comp_thumbs(int k, GtkWidget *w, int solid, const double in[][4], int nb, int n, const NcThumb *t); static int comp_thumbed(int k, Window f);
#else
#include <cairo/cairo-xcb.h>
#include <poll.h>
#include <sched.h>
#include <stdatomic.h>
#include <sys/eventfd.h>
#include <sys/sysinfo.h>
#include <sys/uio.h>
#include <xcb/render.h>
#include <xcb/xcb.h>
#include <xcb/xcbext.h>

#define NC_LIST 24               /* windows on the desktop's list */
#define NC_FULL 3                /* full-screen windows: one a monitor */
#define NC_OVER 9                /* small windows of the desktop's own that may lie over one */
#define NC_SHADES 256            /* windows with a shadow and round corners */
#define NC_LOCK_MS 500           /* the lock waits so long for its first picture; then the compositor is ended */
#define NC_THUMBS 32             /* windows in the overview */
#define NC_HOLD_MS 150           /* one pop-up goes and another comes: at most so long the whole screen waits for both; a next change within it begins it anew, so twice that in all */
#define NC_LATE_MS 1000          /* ...and after that the places of those two alone, at most so long from its beginning */
#define NC_SIZE_MS 300           /* a window goes into or out of full screen: its monitor stays as it is until the program has drawn itself at the new size, at most so long */
#define NC_SIZE_ACK 60           /* ...the desktop waits so long for a window drawn straight to be taken back first; else nothing is kept */
#define NC_RING_MS 700           /* the visual sound alerts' ring: gone in so long (base_v24.html, #vflash) */
#ifndef NC_SLOW_MS
#define NC_SLOW_MS 25            /* the middle one of NC_SLOW_N paints looked at, one in eight: slower than this, it ends itself */
#endif
#define NC_SLOW_N 15
#define NC_EARLY_MS 2.0          /* painted so long before the refresh, and one and a half times what a paint takes (nc_when) */
#define NC_EARLY_MOST 6.0        /* ...and at most so much more, when refreshes were missed */
#define NC_CLOCK_MS (1000 / 60.0)   /* no refresh to go by: a paint each so long, */
#define NC_BURST 2.0             /* and after a rest so many... */
#define NC_GAP_MS 3.0            /* ...with at least so long between them */
typedef struct { uint32_t win; int x, y, w, h; } NcFull;   /* (and its monitor) */
/* how the windows' shadows and corners look, the same for all of them, in points of the screen: the corner's radius, the shadow's blur (a Gaussian's sigma), how far it
   reaches, how far it is moved down, how dark it is; the window's edge: its width and colour */
typedef struct { double r, sigma, a, c[3]; int pad, dy, bw, zero; } NcLook;   /* (zero: nothing between the fields, as two are compared byte for byte) */
typedef struct { int x, y, w, h; } NcBox;
typedef struct { NcLook look; NcBox mon[3]; int n, zero; uint32_t win[NC_SHADES]; uint8_t f[NC_SHADES]; } NcShades;   /* f: 1 a shadow, 2 round corners, 4 times its monitor, and 16: a frame (every one; a full-screen one's is that alone) */
#define NC_THS 5                 /* windows of the desktop's with small pictures behind them: the overview, a workspace's preview, and (1.6.5 Part 24) every workspace's, one window a monitor */
#define NC_BOX 3                 /* ...in each: workspaces shown, one a monitor */
/* the small pictures behind one window of the desktop's own, bottom first; in: none reaches out of its own of these; solid: with them it hides all that is behind it */
typedef struct { NcBox in[NC_BOX]; uint32_t win; int n, solid, zero; NcThumb t[NC_THUMBS]; } NcThumbs;
/* a transition the compositor draws: the X window (a frame, a menu; 0: none, only light), the run's number, its kind and suite, whether it is played backward, when it began (us; 0: not yet, and
   nothing of the window is seen before), how long it takes (ms), where; in: where its light is seen. With them LitePoint's two colours, how bright it is (0 to 1) and how many points of the screen one of the page's is */
#define NC_RUNS 9
typedef struct { uint32_t win, no; int kind, su, back, zero; int64_t t0; double ms; LPGeo g; NcBox in; } NcRun;
typedef struct { int n, zero; double glow[3], core[3], br, z; NcRun r[NC_RUNS]; } NcRuns;
typedef struct { uint32_t win, no; NcBox in; } NcKeep;   /* a window that goes into or out of full screen, which time, and its monitor; WIN 0: none, or it is done */
typedef struct { int64_t t0; int w, h, b, zero; double c[3]; } NcRing;   /* the alert's ring: since when (us; 0: none), round which part of the screen, how wide, its colour */
typedef struct { double z; NcBox in; } NcMag;   /* the magnifier: how many times larger (0: off), and on which part of the screen */
typedef struct {
	atomic_uint seq, ack;  /* seq: odd while the desktop writes the list, else what was said last; ack: what the screen shows */
	int locked, n; uint32_t win[NC_LIST];
	int nf, no; NcFull full[NC_FULL]; uint32_t over[NC_OVER];
	atomic_llong hold;     /* since when the desktop is changing one pop-up for another (ms); 0: it is not */
	atomic_uint turns;     /* how often it has been done with that */
	NcShades sh; NcThumbs th[NC_THS]; NcMag mag; NcRuns run; NcKeep kp; NcRing ring;
} NcShared;
static NcShared *NC; static int NC_WAKE = -1, NC_ACK = -1;

/* ------------------------------------------------------------------ the desktop's half */
static int NC_LK = 1; static gulong NC_HOOK;   /* (counts as locked until cs_begin() has looked) */
static void comp_wake(int fd) { uint64_t one = 1; while (write(fd, &one, sizeof one) < 0 && errno == EINTR) {} }
/* the list, from the desktop's own variables: never from a title or a property, which any program can set. The lock screen, the other monitors'
   covers, and what is shown over them today; the desktop's own magnifier too (without a compositor, or until this one has the screen), which then leaves out what is not on the list (mag_draw) */
static int comp_list(uint32_t *w)
{
	GtkWidget *const o[] = {SIGN, PWR, SHWIN, DLBAN, DLASK, RMBAR, RMASK, OWIN, VCWIN, MAG_SELF ? MAGW : NULL, MON[1].cov, MON[2].cov}; int n = 0;
	G_STATIC_ASSERT(G_N_ELEMENTS(MON) == 3); G_STATIC_ASSERT(G_N_ELEMENTS(o) + G_N_ELEMENTS(VFW) <= NC_LIST);
	for (size_t i = 0; i < G_N_ELEMENTS(o); i++) if (o[i] && gtk_widget_get_window(o[i])) w[n++] = (uint32_t)GDK_WINDOW_XID(gtk_widget_get_window(o[i]));
	for (size_t i = 0; i < G_N_ELEMENTS(VFW); i++) if (VFW[i]) w[n++] = (uint32_t)VFW[i];
	return n;
}
/* the full-screen windows, one a monitor, as game mode has them (gm61_full): shown, and not the screen saver, which is painted so that the lock
   screen follows it in one picture. A program may ask not to be left out (_NET_WM_BYPASS_COMPOSITOR 2); looked at once, as it becomes full screen */
static NcFull NC_F[NC_FULL]; static int NC_NF, NC_GO;   /* (NC_GO: the compositor is being started) */
static int comp_fulls(NcFull *o)
{
	static Atom by; static struct { Window w; int no; } K[NC_FULL]; static int at; int n = 0;
	for (GList *l = CLIENTS; l && n < NC_FULL; l = l->next) { Client *c = l->data; if (!c->full || c->hidden || c->off || c->min || (c->app && !strcmp(c->app->k, "do-saver"))) continue;
		int k = 0; while (k < NC_FULL && K[k].w != c->w) k++;
		if (k == NC_FULL) { k = at; at = (at + 1) % NC_FULL; K[k].w = c->w; K[k].no = 0; if (!by) by = XInternAtom(DPY, "_NET_WM_BYPASS_COMPOSITOR", False);
			Atom t; int f; unsigned long m, a; unsigned char *d = NULL; if (XGetWindowProperty(DPY, c->w, by, 0, 1, False, XA_CARDINAL, &t, &f, &m, &a, &d) == Success && d) { K[k].no = m == 1 && f == 32 && *(unsigned long *)d == 2; XFree(d); } }
		if (!K[k].no) o[n++] = (NcFull){ (uint32_t)c->frame, mon_ox(c), mon_oy(c), NMON > 1 ? MON[mon_k(c)].w : SW, NMON > 1 ? MON[mon_k(c)].h : SH }; }
	for (int k = 0; k < NC_FULL; k++) { GList *l = CLIENTS; while (l && !(((Client *)l->data)->w == K[k].w && ((Client *)l->data)->full)) l = l->next; if (!l) K[k].w = 0; }
	return n;
}
static int comp_over(uint32_t *w)
{
	GtkWidget *const o[] = {TWIN, OWIN, VCWIN, RMBAR, DLBAN}; int n = 0; G_STATIC_ASSERT(G_N_ELEMENTS(o) + G_N_ELEMENTS(VFW) <= NC_OVER);
	for (size_t i = 0; i < G_N_ELEMENTS(o); i++) if (o[i] && gtk_widget_get_window(o[i])) w[n++] = (uint32_t)GDK_WINDOW_XID(gtk_widget_get_window(o[i]));
	for (size_t i = 0; i < G_N_ELEMENTS(VFW); i++) if (VFW[i]) w[n++] = (uint32_t)VFW[i];
	return n;
}
/* the windows' shadows and corners: every frame's but a full-screen one's; as frames_shadow() has them without a compositor. Whether a window is shown, whole or only
   in part (a transition), the compositor sees from the X server */
static NcShades NC_SH; static NcThumbs NC_TH[NC_THS]; static NcKeep NC_KP; static NcRing NC_RG;
static void comp_shaded(NcShades *o)
{
	const char *wb, *wtb, *wbd; memset(o, 0, sizeof *o); wt_names(&wb, &wtb, &wbd); RGBA e = S.hc ? cx("#ffffff", 1) : cx(wbd, 1);
	cairo_surface_t *t = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, 1, 1); cairo_t *cr = cairo_create(t); srca(cr, e); cairo_paint(cr); cairo_destroy(cr); cb_filter(t);   /* (the edge's colour as frame_surface has it: the colour vision's setting too) */
	cairo_surface_flush(t); const unsigned char *d = cairo_image_surface_get_data(t); o->look = (NcLook){ tw_rad() * Z, 14 * Z, .28, { d[2] / 255.0, d[1] / 255.0, d[0] / 255.0 }, (int)lround(40 * Z), (int)lround(10 * Z), BW, 0 }; cairo_surface_destroy(t);
	for (int k = 0; k < 3; k++) o->mon[k] = NMON > 1 && k < NMON ? (NcBox){ MON[k].x - MON[0].x, MON[k].y - MON[0].y, MON[k].w, MON[k].h } : (NcBox){ 0, 0, SW, SH };
	for (GList *l = CLIENTS; l && o->n < NC_SHADES; l = l->next) { Client *c = l->data; o->win[o->n] = (uint32_t)c->frame; o->f[o->n++] = (uint8_t)((c->full ? 0 : (c->trans ? 0 : 1) | (c->max ? 0 : 2)) | mon_k(c) << 2 | 16); }
}
/* the transitions running that the compositor draws, and a window about to be shown whose opening it will draw */
static void comp_run_list(NcRuns *o)
{
	G_STATIC_ASSERT(LP_RUNS + 1 <= NC_RUNS); memset(o, 0, sizeof *o);
	for (int i = 0; i < LP_RUNS; i++) { const LPRun *R = &LPR[i]; if (!R->on || !R->by || (!R->xw && R->su != TR_LP)) continue; NcRun *q = &o->r[o->n++]; q->win = (uint32_t)R->xw; q->no = R->no; q->kind = R->kind; q->su = R->su; q->back = R->back; q->t0 = R->t0; q->ms = lp_ms(R->kind, S.trspd); q->g = R->g; if (R->su != TR_LP) continue; double d[4]; lp_desk(R, d); q->in = (NcBox){ (int)lround(d[0]), (int)lround(d[1]), (int)lround(d[2]), (int)lround(d[3]) };
		if (!o->z) { RGB c[2]; lp_cols(&c[0], &c[1]); cairo_surface_t *t = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, 2, 1); cairo_t *cr = cairo_create(t); for (int k = 0; k < 2; k++) { cairo_set_source_rgb(cr, c[k].r, c[k].g, c[k].b); cairo_rectangle(cr, k, 0, 1, 1); cairo_fill(cr); } cairo_destroy(cr); cb_filter(t);   /* (the colour vision's setting too) */
			cairo_surface_flush(t); const unsigned char *p = cairo_image_surface_get_data(t); for (int k = 0; k < 3; k++) { o->glow[k] = p[2 - k] / 255.0; o->core[k] = p[6 - k] / 255.0; } cairo_surface_destroy(t); o->br = lp_br(); o->z = Z; } }
	if (LP_PRE) { NcRun *q = &o->r[o->n++]; q->win = (uint32_t)LP_PRE; q->kind = LP_C2C; q->su = TR_FADE; }
}
static int comp_shading(void) { return CS_ON; }
/* a program's window of 32 bits (GTK 4's, a see-through terminal's): its frame is made of the same kind, or the X server would keep a second picture of it inside the frame's. NULL: as every other */
static Visual *comp_deep(const XWindowAttributes *wa) { return CS_ON && CG_SH->took && wa->depth == 32 && wa->class == InputOutput ? wa->visual : NULL; }
static void comp_say(void)
{
	if (!NC || !(CS_ON || NC_GO)) return; NC_NF = comp_fulls(NC_F); comp_shaded(&NC_SH);   /* (off: nothing is looked at; comp_ready() says it all) */
	unsigned s = atomic_load(&NC->seq); atomic_store(&NC->seq, s + 1);
	NC->locked = NC_LK; NC->n = comp_list(NC->win); NC->nf = NC_NF; memcpy(NC->full, NC_F, sizeof NC_F); NC->no = NC_NF ? comp_over(NC->over) : 0; NC->sh = NC_SH; memcpy(NC->th, NC_TH, sizeof NC_TH); NC->mag = (NcMag){ MAG_ON && !MAG_SELF ? MAGZ : 0, { 0, 0, SW, SH } }; comp_run_list(&NC->run); NC->kp = NC_KP; NC->ring = NC_RG; atomic_store(&NC->seq, s + 2); if (CS_ON) comp_wake(NC_WAKE);
}
/* the overview (K 0), a workspace's preview (1) or monitor K - 2's previews: which windows' pictures are painted behind W, and where; none: N 0 */
static void comp_thumbs(int k, GtkWidget *w, int solid, const double in[][4], int nb, int n, const NcThumb *t)
{
	static NcThumbs o; memset(&o, 0, sizeof o); if (n > NC_THUMBS) n = NC_THUMBS;
	if (n > 0 && w && gtk_widget_get_window(w)) { for (int i = 0; i < nb && i < NC_BOX; i++) { int x = (int)floor(in[i][0] + .01), y = (int)floor(in[i][1] + .01); o.in[i] = (NcBox){ x, y, (int)ceil(in[i][0] + in[i][2] - .01) - x, (int)ceil(in[i][1] + in[i][3] - .01) - y }; }
		o.win = (uint32_t)GDK_WINDOW_XID(gtk_widget_get_window(w)); o.n = n; o.solid = solid; memcpy(o.t, t, (size_t)n * sizeof *t); }
	if (memcmp(&o, &NC_TH[k], sizeof o)) { if (n) comp_swap(); NC_TH[k] = o; comp_say(); }   /* (the holes and the pictures in one) */
}
static int comp_thumbed(int k, Window f) { for (int i = 0; i < NC_TH[k].n; i++) if (NC_TH[k].t[i].win == (unsigned)f) return 1; return 0; }
/* the magnifier: the compositor's while it has the screen; and said to it: on, off, another zoom, or the desktop draws it itself from here on (mag_self) */
static int comp_mags(void) { return NC && CS_ON && CG_SH->took; }
static void comp_magnify(void) { comp_say(); }
static void comp_runs(void) { if (NC && CS_ON) comp_say(); }
/* a window that closes: its program's own window goes first, and the X server would fill its place in the frame (F, and what cuts it, CLIP) with one colour before the compositor hears of it.
   With no background it leaves the last picture there, which is what fades away */
static void comp_back(Window f, Window clip) { if (!CS_ON) return; XSetWindowBackgroundPixmap(DPY, f, None); if (clip) XSetWindowBackgroundPixmap(DPY, clip, None); }
/* a window of the desktop's own made while locked, or over a game: on the list before it is shown (GTK makes the X window, "realize", and shows it after) */
static gboolean comp_made(GSignalInvocationHint *h, guint n, const GValue *v, gpointer d) { (void)h; (void)n; (void)d; if ((NC_LK || NC_NF) && GTK_IS_WINDOW(g_value_get_object(v))) comp_say(); return TRUE; }
static void comp_listed(void) { if (NC_LK || NC_NF) comp_say(); }
static int comp_hid(Window w)
{
	if (!CS_ON || !NC_LK) return 0; uint32_t l[NC_LIST]; int n = comp_list(l); for (int i = 0; i < n; i++) if (l[i] == w) return 0;
	return 1;
}
/* called wherever the windows' shadows may have changed (desk_shadows, and frames_redraw for how they look): said when they have. Some callers change the window only
   after it: looked at once more when this turn has ended */
static guint NC_SHT;
static void comp_shade_now(void) { static NcShades n; comp_shaded(&n); if (memcmp(&n, &NC_SH, sizeof n)) comp_say(); }
static gboolean comp_shade_late(gpointer d) { (void)d; NC_SHT = 0; if (CS_ON) comp_shade_now(); return G_SOURCE_REMOVE; }
static void comp_shades(void) { if (!CS_ON) return; comp_shade_now(); if (!NC_SHT) NC_SHT = g_idle_add_full(GDK_PRIORITY_REDRAW, comp_shade_late, NULL, NULL); }
static gboolean comp_late(gpointer d) { (void)d; if (CS_ON) cs_fail(CW_HANG); return G_SOURCE_REMOVE; }
/* waits until the screen shows what was said last, and no more. A compositor that does not get there in time is ended, and the X server has
   the screen again (the lock screen as it is without a compositor) */
static int comp_waits(int ms)   /* 0: not in time */
{
	unsigned s = atomic_load(&NC->seq); gint64 end = g_get_monotonic_time() + ms * 1000;
	while (atomic_load(&NC->ack) != s) {
		gint64 left = end - g_get_monotonic_time(); struct pollfd p = { NC_ACK, POLLIN, 0 }; uint64_t v;
		if (left <= 0) return 0;
		if (poll(&p, 1, (int)(left / 1000) + 1) > 0 && read(NC_ACK, &v, sizeof v) < 0 && errno != EAGAIN && errno != EINTR) return 1;
	}
	return 1;
}
static void comp_wait(void)
{
	if (!NC || !CS_ON || !CG_SH->took || comp_waits(NC_LOCK_MS)) return;   /* (it has not taken the screen: when it does, it reads the list first) */
	struct pollfd p = { CS_FD, POLLIN, 0 }; cg_tell(CS_FD, 'X'); poll(&p, 1, 300); CG_SH->took = 0; g_idle_add(comp_late, NULL);   /* (ended first; what is said about it comes after the lock screen) */
}
/* locked, or signed out: only the list from here on */
static void comp_lock(void) { NC_LK = 1; NC_KP.win = 0; if (NC) atomic_store(&NC->hold, 0); comp_say(); comp_wait(); }
/* the lock screen has been drawn (lock_drawn): on the screen too before the computer is put to sleep */
static void comp_drawn(void) { comp_say(); comp_wait(); }
static void comp_unlock(void) { NC_LK = 0; comp_say(); }
/* called whenever the order of the windows has been set (wm_restack) and before a full-screen window is placed: nothing unless one came, went or has
   another monitor. That one leaves full screen, is hidden or closes, the compositor sees by itself, from the X server */
static void comp_full(void)
{
	if (!NC || !CS_ON || NC_LK) return; NcFull f[NC_FULL]; int n = comp_fulls(f); if (n != NC_NF || memcmp(f, NC_F, (size_t)n * sizeof *f)) comp_say();
}
/* ---- a window goes into or out of full screen (wm_fullscreen), and its program draws itself at the new size some pictures later (3 to 9 of them): until then a piece of its old picture would stand in it. So its
   monitor is kept as it is, and then all of it changes in one picture, as in Chromium mode. Said before anything is changed; when the program has drawn is told by the app's page (comp_sized), and by
   another program's window as window managers ask for it (_NET_WM_SYNC_REQUEST: a number it sets once it has). One that says neither is not waited for */
typedef struct { int hi; unsigned lo; } NcSync;   /* (XSyncValue, of libXext, which GTK has loaded) */
static int (*NC_SYNCQ)(Display *, XID, NcSync *); static XID NC_KC; static NcSync NC_KV; static guint NC_KT; static gint64 NC_KEND;
static void comp_kept(void) { if (NC_KT) { g_source_remove(NC_KT); NC_KT = 0; } NC_KC = 0; if (!NC_KP.win) return; NC_KP.win = 0; comp_say(); }
static gboolean comp_kept_tick(gpointer d)
{
	(void)d; NcSync v; if (!NC_KP.win || g_get_monotonic_time() > NC_KEND || (NC_KC && (!NC_SYNCQ(DPY, NC_KC, &v) || (v.hi == NC_KV.hi && v.lo == NC_KV.lo)))) { NC_KT = 0; comp_kept(); return G_SOURCE_REMOVE; }
	return G_SOURCE_CONTINUE;
}
static void comp_sized(void *app, unsigned no)
{
	AppWin *a = app; if (!NC_KP.win || no != NC_KP.no) return; gtk_widget_queue_draw(a->view); gdk_window_process_updates(gtk_widget_get_window(a->win), TRUE); XSync(DPY, False); comp_kept();
}
static int comp_sync_ask(Client *c)   /* 1: its program will say so */
{
	static Atom sr, sc; static int have = -1; if (have < 0) { int ev, er, a, b; int (*q)(Display *, int *, int *) = (__typeof__(q))dlsym(RTLD_DEFAULT, "XSyncQueryExtension"), (*i)(Display *, int *, int *) = (__typeof__(i))dlsym(RTLD_DEFAULT, "XSyncInitialize");
		NC_SYNCQ = (__typeof__(NC_SYNCQ))dlsym(RTLD_DEFAULT, "XSyncQueryCounter"); have = q && i && NC_SYNCQ && q(DPY, &ev, &er) && i(DPY, &a, &b); sr = XInternAtom(DPY, "_NET_WM_SYNC_REQUEST", False); sc = XInternAtom(DPY, "_NET_WM_SYNC_REQUEST_COUNTER", False); }
	if (!have || !has_proto(c->w, sr)) return 0; Atom t; int f; unsigned long m, n; unsigned char *d = NULL; XID k = 0;
	if (XGetWindowProperty(DPY, c->w, sc, 0, 1, False, XA_CARDINAL, &t, &f, &m, &n, &d) == Success && d) { if (m == 1 && f == 32) k = *(unsigned long *)d; XFree(d); }
	if (!k || !NC_SYNCQ(DPY, k, &NC_KV)) return 0; if (!++NC_KV.lo) NC_KV.hi++; NC_KC = k;
	XEvent e = {0}; e.xclient.type = ClientMessage; e.xclient.window = c->w; e.xclient.message_type = A_PROTO; e.xclient.format = 32; e.xclient.data.l[0] = (long)sr; e.xclient.data.l[2] = (long)NC_KV.lo; e.xclient.data.l[3] = NC_KV.hi; XSendEvent(DPY, c->w, False, NoEventMask, &e); return 1;
}
/* its number, for the page to say back (page_fits); 0: nothing is kept, or not by a page's word */
static int comp_size(void *client)
{
	Client *c = client; comp_kept(); if (!NC || !CS_ON || !CG_SH->took || NC_LK || !c->opened || c->hidden || c->off || c->min || (c->app && (c->app->modal || !c->app->view)) || (c->max && strcmp(S.trs, "none") && !S.rmotion)) return 0;   /* (maximized, it goes back by a transition of its own) */
	int k = mon_k(c), st = 0; if (!c->app && !comp_sync_ask(c)) return 0; for (int i = 0; i < NC_NF; i++) st |= NC_F[i].win == (uint32_t)c->frame;
	NC_KP = (NcKeep){ (uint32_t)c->frame, NC_KP.no + 1, NMON > 1 && k < NMON ? (NcBox){ mon_ox(c), mon_oy(c), MON[k].w, MON[k].h } : (NcBox){ 0, 0, SW, SH } };
	comp_say(); if (st && !comp_waits(NC_SIZE_ACK)) { comp_kept(); return 0; }   /* (drawn straight, the X server would show it at its new place at once: taken back first) */
	NC_KEND = g_get_monotonic_time() + NC_SIZE_MS * 1000; NC_KT = g_timeout_add(NC_KC ? 8 : NC_SIZE_MS, comp_kept_tick, NULL); return c->app ? (int)NC_KP.no : 0;
}
/* the visual sound alerts' ring (vflash), B points wide round the first monitor. 0: the desktop's own four windows: with no compositor here, and over a game, which goes on being drawn straight under them */
static int comp_ring(int b)
{
	if (!NC || !CS_ON || !CG_SH->took || (NC_NF && !MAG_ON)) return 0; cairo_surface_t *t = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, 1, 1); cairo_t *cr = cairo_create(t); cairo_set_source_rgb(cr, 0xfa / 255.0, 0xcc / 255.0, 0x15 / 255.0); cairo_paint(cr); cairo_destroy(cr); cb_filter(t);
	cairo_surface_flush(t); const unsigned char *d = cairo_image_surface_get_data(t); NC_RG = (NcRing){ g_get_monotonic_time(), SW, SH, b, 0, { d[2] / 255.0, d[1] / 255.0, d[0] / 255.0 } }; cairo_surface_destroy(t); comp_say(); return 1;
}
/* ---- the desktop's pop-ups (rudolf-native.c, pop_bg): menus, the taskbar's pop-ups, notifications, dialogs, the indicator, Alt+Tab, a workspace's
   preview. While the compositor has the screen each is a window of 32 bits that draws itself and its shadow and nothing else, so what is behind
   it is seen as it is now. Its kind is chosen each time before it is shown; made another kind, GTK makes its X window anew. */
static int comp_see(GtkWidget *w) { GdkVisual *v = w ? gdk_screen_get_rgba_visual(gdk_screen_get_default()) : NULL; return v && gtk_widget_get_visual(w) == v; }
/* OVER: a small window that a game goes on under, drawn straight (nc_fits): there nothing could be mixed with it, so it stays as it was. (Magnified nothing is drawn straight, and a copy of the screen would be of the larger picture) */
static guint NC_SWAP; static int NC_SWAPS; static gint64 NC_SWAP0;
static int comp_pop(GtkWidget *w, int over)
{
	GdkScreen *s = gdk_screen_get_default(); GdkVisual *v = gdk_screen_get_rgba_visual(s); int on = v && CS_ON && CG_SH->took && !(over && NC_NF && !MAG_ON);
	if (on != comp_see(w)) { gtk_widget_hide(w); gtk_widget_unrealize(w); gtk_widget_set_visual(w, on ? v : gdk_screen_get_system_visual(s)); gtk_widget_set_app_paintable(w, on); }
#ifdef NC_TEST_LATE   /* (for comp165hold_t.sh alone: the desktop is held up when one has gone and the other is not there yet) */
	if (on && NC_SWAP) { XSync(DPY, False); usleep(NC_TEST_LATE * 1000); }
#endif
	if (on) comp_swap();   /* (it comes in one picture, drawn) */
	return on;
}
/* one goes, and perhaps another comes in this same turn of the desktop's: no picture with neither. The compositor waits until the turn has ended and
   what is there now has drawn itself, and never longer than NC_HOLD_MS; the lock never waits for it (nc_held) */
static gboolean comp_swapped(gpointer d)
{
	/* (the X server's word that a window has to draw itself is on its way: taken in first, or the window would be shown empty until it has) */
	(void)d; XSync(DPY, False); if (gdk_events_pending() && ++NC_SWAPS < 20) return G_SOURCE_CONTINUE;
	NC_SWAP = 0; NC_SWAPS = 0; GtkWidget *const o[] = {MENU, CMWIN, FLWIN, TWIN, OWIN, AWIN, WSP.win, DGWIN, PWR, OVWIN, WSA.r[0].win, WSA.r[1].win, WSA.r[2].win, TBD.win};
	for (size_t i = 0; i < G_N_ELEMENTS(o); i++) if (o[i] && gtk_widget_get_visible(o[i]) && comp_see(o[i])) gdk_window_process_updates(gtk_widget_get_window(o[i]), TRUE);
	XSync(DPY, False); atomic_fetch_add(&NC->turns, 1); atomic_store(&NC->hold, 0); comp_wake(NC_WAKE); return G_SOURCE_REMOVE;
}
static void comp_swap(void)
{
	if (!NC || !CS_ON || !CG_SH->took || NC_LK) return; gint64 t = g_get_monotonic_time() / 1000;
	/* (a busy computer: the next click is there before this turn has ended) */
	if (NC_SWAP) { if (t - NC_SWAP0 < NC_HOLD_MS) atomic_store(&NC->hold, t); return; }
	atomic_store(&NC->hold, NC_SWAP0 = t); NC_SWAP = g_idle_add_full(GDK_PRIORITY_REDRAW + 1, comp_swapped, NULL, NULL);
}
/* it has ended, or is about to: a see-through pop-up would be black around itself. Menus and pop-ups close, as for a press beside them; a dialog (with
   what was typed in it) and the notifications come again a moment later, once the windows under them have drawn, over a copy as before */
static int NC_AGAIN;
static gboolean comp_again_late(gpointer d)
{
	(void)d; int k = NC_AGAIN; NC_AGAIN = 0; if (lock_on()) return G_SOURCE_REMOVE;   /* (locked, now or meanwhile: nothing comes over the lock screen, or takes its keyboard) */
	if (k & 1) power_dialog();
	if ((k & 2) && DGK) { int a = DGALW; dg_open(DGK); DGALW = a; } if (k & 4) toast_place(); return G_SOURCE_REMOVE;
}
static int comp_up(GtkWidget *w) { return w && gtk_widget_get_visible(w) && comp_see(w); }
static void comp_pops_end(void)
{
	comp_kept(); NC_RG.t0 = 0; for (int i = 0; i < LP_RUNS; i++) if (LPR[i].on && LPR[i].by) lp_finish(&LPR[i]);   /* (the transitions end at once: the window or menu where it is, or gone) */
	for (GList *l = CLIENTS; l; l = l->next) { Client *c = l->data; XSetWindowBackground(DPY, c->frame, BlackPixel(DPY, DefaultScreen(DPY))); if (c->clip) XSetWindowBackground(DPY, c->clip, WhitePixel(DPY, DefaultScreen(DPY))); }
	desk_queue(); ov_plain(); if (MAG_ON && !MAG_SELF) mag_self(1);   /* (the shadows are the desktop's again, the overview's pictures, and the magnifier) */
	int k = 0; if (comp_up(MENU)) menu_hide(); if (comp_up(CMWIN)) cm_close(); if (comp_up(FLWIN)) fl_close(); if (comp_up(AWIN)) at_end(0); if (comp_up(WSP.win)) ws_prev_hide(); if (comp_up(WSA.r[0].win)) wsa_end(0); if (comp_up(TBD.win)) tbd_hide(); if (comp_up(OWIN)) gtk_widget_hide(OWIN);
	if (comp_up(PWR)) { k |= 1; pwr_close(); } if (comp_up(DGWIN)) { k |= 2; gdk_seat_ungrab(gdk_display_get_default_seat(gdk_display_get_default())); gtk_widget_hide(DGWIN); } if (comp_up(TWIN)) { k |= 4; gtk_widget_hide(TWIN); }
	if (k && !NC_AGAIN) g_timeout_add(150, comp_again_late, NULL); NC_AGAIN |= k;
}
/* before the first process is forked (cs_early) */
static int comp_share(void)
{
	void *m = mmap(NULL, sizeof *NC, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0); if (m == MAP_FAILED) return -1;
	NC_WAKE = eventfd(0, EFD_CLOEXEC | EFD_NONBLOCK); NC_ACK = eventfd(0, EFD_CLOEXEC | EFD_NONBLOCK); if (NC_WAKE < 0 || NC_ACK < 0) return -1;
	NC = m; NC->locked = 1; return 0;
}
/* before each start: what it reads first */
static void comp_ready(int first)
{
	if (first) { NC_LK = lock_on(); return; }
	if (!NC_HOOK) NC_HOOK = g_signal_add_emission_hook(g_signal_lookup("realize", GTK_TYPE_WIDGET), 0, comp_made, NULL, NULL);
	atomic_store(&NC->ack, 0); NC_KP.win = 0; NC_GO = 1; comp_say(); NC_GO = 0; for (GList *l = CLIENTS; l; l = l->next) { Client *c = l->data; XSetWindowBackgroundPixmap(DPY, c->frame, None); if (c->clip) XSetWindowBackgroundPixmap(DPY, c->clip, None); } desk_queue();   /* (drawn again without the shadows, which are the compositor's from here on) */
}
/* ---- a window's shadow: a blurred box, made once and small: its corners as they are, one line of each side drawn as long as the window needs. A window
   smaller than that has one of its own size. BOX: that small box's sides for a window of W x H; the picture is PAD larger on each side */
static int shd_side(const NcLook *k, int w) { int b = (int)floor(k->sigma * 3 * sqrt(2 * M_PI) / 4 + .5), l = 2 * ((int)ceil(k->r) + 3 * b) + 4; return w < l ? w : l; }   /* (3 * b: as far as a8_blur's three boxes reach) */
static cairo_surface_t *shd_make(const NcLook *k, int bw, int bh)
{
	cairo_surface_t *m = cairo_image_surface_create(CAIRO_FORMAT_A8, bw + 2 * k->pad, bh + 2 * k->pad); cairo_t *cr = cairo_create(m); rrect(cr, k->pad, k->pad, bw, bh, k->r); cairo_set_source_rgba(cr, 0, 0, 0, 1); cairo_fill(cr); cairo_destroy(cr); a8_blur(m, k->sigma); return m;
}
/* ...drawn for a box of W x H at X Y, with the clip and the operator set; ONLY: what has to be drawn (NULL: all) */
static void shd_put(cairo_t *cr, cairo_surface_t *m, const NcLook *k, int x, int y, int w, int h, double a, cairo_region_t *only)
{
	int s[2] = { shd_side(k, w), shd_side(k, h) }, full[2] = { w, h }, at[2][3], len[2][3], from[2][3], n[2];
	for (int i = 0; i < 2; i++) { int all = full[i] + 2 * k->pad, half = (s[i] + 2 * k->pad) / 2 - 1; if (s[i] == full[i]) { n[i] = 1; at[i][0] = from[i][0] = 0; len[i][0] = all; continue; }
		n[i] = 3; at[i][0] = from[i][0] = 0; len[i][0] = half; at[i][1] = from[i][1] = half; len[i][2] = s[i] + 2 * k->pad - half - 2; len[i][1] = all - half - len[i][2]; at[i][2] = half + len[i][1]; from[i][2] = half + 2; }
	for (int i = 0; i < n[0]; i++) for (int j = 0; j < n[1]; j++) { int lx = n[0] == 3 && i == 1, ly = n[1] == 3 && j == 1; if (lx && ly) continue;   /* (the middle: under the window) */
		cairo_rectangle_int_t c = { x - k->pad + at[0][i], y - k->pad + k->dy + at[1][j], len[0][i], len[1][j] }; if (only && cairo_region_contains_rectangle(only, &c) == CAIRO_REGION_OVERLAP_OUT) continue;
		cairo_pattern_t *p = cairo_pattern_create_for_surface(m); double fx = lx ? 1.0 / c.width : 1, fy = ly ? 1.0 / c.height : 1; cairo_matrix_t t; cairo_matrix_init(&t, fx, 0, 0, fy, from[0][i] - c.x * fx, from[1][j] - c.y * fy);
		cairo_pattern_set_matrix(p, &t); cairo_pattern_set_filter(p, CAIRO_FILTER_NEAREST); cairo_save(cr); cairo_rectangle(cr, c.x, c.y, c.width, c.height); cairo_clip(cr); cairo_set_source_rgba(cr, 0, 0, 0, a); cairo_mask(cr, p); cairo_restore(cr); cairo_pattern_destroy(p); }
}

/* ------------------------------------------------------------------ the X server, for the compositor's process alone */
#define NC_XCB(F) F(xcb_connect) F(xcb_connection_has_error) F(xcb_get_setup) F(xcb_setup_roots_iterator) F(xcb_generate_id) F(xcb_send_request) F(xcb_wait_for_reply) \
	F(xcb_get_extension_data) F(xcb_poll_for_event) F(xcb_poll_for_queued_event) F(xcb_request_check) F(xcb_flush) F(xcb_get_file_descriptor) F(xcb_change_window_attributes) \
	F(xcb_create_pixmap_checked) F(xcb_free_pixmap) F(xcb_create_gc) F(xcb_copy_area) F(xcb_poly_fill_rectangle) F(xcb_grab_server) F(xcb_ungrab_server) F(xcb_query_tree) F(xcb_query_tree_reply) \
	F(xcb_query_tree_children) F(xcb_query_tree_children_length) F(xcb_get_window_attributes) F(xcb_get_window_attributes_reply) F(xcb_get_geometry) F(xcb_get_geometry_reply) \
	F(xcb_get_input_focus) F(xcb_get_input_focus_reply) F(xcb_query_pointer) F(xcb_query_pointer_reply) F(xcb_get_selection_owner) F(xcb_get_selection_owner_reply) F(xcb_intern_atom) F(xcb_intern_atom_reply) \
	F(xcb_screen_allowed_depths_iterator) F(xcb_depth_next) F(xcb_depth_visuals_iterator) F(xcb_visualtype_next)
#define F(n) static __typeof__(n) *p_##n;
NC_XCB(F)
#undef F
static int nc_load(void)
{
	void *h = dlopen("libxcb.so.1", RTLD_NOW | RTLD_LOCAL); if (!h) return -1;
#define F(n) if (!(p_##n = (__typeof__(p_##n))dlsym(h, #n))) return -1;
	NC_XCB(F)
#undef F
	return 0;
}
static xcb_connection_t *C; static xcb_screen_t *CSC; static xcb_window_t CROOT, NOV;
static xcb_extension_t X_COMP = { "Composite", 0 }, X_DMG = { "DAMAGE", 0 }, X_FIX = { "XFIXES", 0 }, X_SHP = { "SHAPE", 0 }, X_PRE = { "Present", 0 }, X_INP = { "XInputExtension", 0 }, X_REN = { "RENDER", 0 };
/* one request of an extension: its number and what follows the first four bytes (numbers of 32 bits; the protocols' own layouts) */
static unsigned nc_req(xcb_extension_t *x, int op, int reply, int flags, const void *b, size_t n)
{
	uint8_t h[4] = {0}; struct iovec v[5]; memset(v, 0, sizeof v); v[2].iov_base = h; v[2].iov_len = 4; v[3].iov_base = (void *)(uintptr_t)b; v[3].iov_len = n;
	xcb_protocol_request_t r = { 2, x, (uint8_t)op, (uint8_t)!reply }; return p_xcb_send_request(C, flags, v + 2, &r);
}
#define NC_REQ(x, op, ...) nc_req(&x, op, 0, 0, (const uint32_t[]){ __VA_ARGS__ }, sizeof((const uint32_t[]){ __VA_ARGS__ }))
#define NC_ASK(x, op, ...) nc_req(&x, op, 1, 0, (const uint32_t[]){ __VA_ARGS__ }, sizeof((const uint32_t[]){ __VA_ARGS__ }))
static uint32_t *nc_reply(unsigned seq) { return p_xcb_wait_for_reply(C, seq, NULL); }
static void nc_void_err(unsigned seq, int *bad) { xcb_generic_error_t *e = p_xcb_request_check(C, (xcb_void_cookie_t){ seq }); if (e) { *bad = 1; free(e); } }
static uint32_t nc_region(int n, const xcb_rectangle_t *q)
{
	static uint32_t b[1 + 2 * 1024]; if (n > 1024) n = 1024; b[0] = p_xcb_generate_id(C); if (n) memcpy(b + 1, q, (size_t)n * sizeof *q);
	nc_req(&X_FIX, 5, 0, 0, b, 4 + (size_t)n * sizeof *q); return b[0];
}
static void nc_region_free(uint32_t r) { NC_REQ(X_FIX, 10, r); }
static xcb_visualtype_t *nc_visual(xcb_visualid_t v)
{
	for (xcb_depth_iterator_t d = p_xcb_screen_allowed_depths_iterator(CSC); d.rem; p_xcb_depth_next(&d))
		for (xcb_visualtype_iterator_t i = p_xcb_depth_visuals_iterator(d.data); i.rem; p_xcb_visualtype_next(&i)) if (i.data->visual_id == v) return i.data;
	return NULL;
}
/* 32 bits a point, and none of them see-through: how the picture of a desktop's frame of 32 bits is read, whatever its program says there. Render's own format; ID 0: the X server has none */
static xcb_render_pictforminfo_t NSOLID;
static void nc_solid_format(void)
{
	const xcb_query_extension_reply_t *x = p_xcb_get_extension_data(C, &X_REN); if (!x || !x->present) return;
	uint32_t *r = nc_reply(nc_req(&X_REN, XCB_RENDER_QUERY_PICT_FORMATS, 1, 0, NULL, 0)); if (!r) return; xcb_visualtype_t *v = nc_visual(CSC->root_visual); const xcb_render_pictforminfo_t *f = (const void *)(r + 8);
	for (uint32_t i = 0; v && i < r[2] && (i + 1) * sizeof *f <= r[1] * 4ul; i++) { const xcb_render_directformat_t *d = &f[i].direct; if (f[i].type == XCB_RENDER_PICT_TYPE_DIRECT && f[i].depth == 32 && !d->alpha_mask
		&& (uint32_t)d->red_mask << d->red_shift == v->red_mask && (uint32_t)d->green_mask << d->green_shift == v->green_mask && (uint32_t)d->blue_mask << d->blue_shift == v->blue_mask) { NSOLID = f[i]; break; } }
	free(r);
}

/* ------------------------------------------------------------------ the windows, in the X server's own order */
typedef struct NcWin { xcb_window_t id; int x, y, w, h, bw; unsigned map : 1, known : 1, draws : 1, deep : 1, argb : 1, hurt : 1, shape_old : 1, none : 1, direct : 1, want : 1, blank : 1, ghost : 1, moves : 1, gone : 1, gok : 1, cut : 1; xcb_visualid_t vis; uint32_t dmg; xcb_pixmap_t pix;
	cairo_surface_t *cs; cairo_region_t *shape; struct NcWin *up, *down; unsigned rq[3]; int sh;
	uint32_t no; double op, z, ax, ay; cairo_rectangle_int_t tb, cr; int gx, gy, gw, gh; cairo_surface_t *grp, *mip[4]; } NcWin;   /* (a transition, nc_step: ghost: not a window but the last picture of one, for the run no; moves: drawn as op, z, ax and ay say, last into tb; cut: only cr of it is seen (LitePoint, Reveal); gone: not seen now; grp: it with its
	shadow and corners as at rest, in gx gy gw gh of the screen, right while gok; mip: that a half, a quarter... as large) */   /* (known: its kind asked for; draws: it has a picture; deep: of 32 bits; argb: see-through, as such windows are but for the desktop's frames; none: it could not be had; direct: full screen, drawn by the X server; blank: see-through, shown again, and nothing drawn in it yet; sh: its shadow and corners, as in NcShades) */
static NcWin *NBOT, *NTOP; static int NW, NH, NLOCK, NLN, NPEND, NTIMER, NNEW; static uint32_t NLW[NC_LIST], NSEEN, NSERIAL; static xcb_pixmap_t BACK; static cairo_surface_t *BCS;
static xcb_gcontext_t NGC; static cairo_region_t *DIRT; static uint8_t EV_DMG, EV_SHP, OP_PRE, OP_INP; static int NSTAT = -1; static unsigned NPAINTS, NBUFS, NFELL, NLATE, NEMPTY;   /* (the tests' view: with RUDOLF_NATIVE_STATE only) */
static NcFull NFW[NC_FULL]; static uint32_t NOW[NC_OVER]; static int NFN, NON, NDIR; static unsigned NSWITCH; static cairo_region_t *NVIS;   /* (NVIS: what of the overlay is there; NULL: all of it) */
static NcThumbs NTH[NC_THS]; static struct { int w, h; cairo_surface_t *s; } NHALF[4];   /* (NHALF: a window's picture on the way to a small one, half as large each time; one set for all) */
static NcKeep NKP; static double NKPT; static int NKNEW, NKON, NKDONE, NHLATE; static unsigned NKEPT; static cairo_region_t *NHR, *NFL;   /* (nc_freeze: NKP: the window that goes into or out of full screen, since NKPT; NHR: where the pop-ups that are being changed were and will be; NFL: what has changed in what stays as it is) */
static NcRing NRG; static double NRO;   /* (the alert's ring, and how much of it is seen in the last picture) */
static NcMag NMG; static int NMX, NMY, NMSX, NMSY, NMOVE; static xcb_pixmap_t MPIX; static cairo_surface_t *MCS; static cairo_region_t *NLEFT;   /* (the magnifier: where the pointer is, and was when the larger picture was made; NMOVE: it has moved since; that picture; what changed outside of what is seen) */
static double NSENT, NTOOK[NC_SLOW_N]; static int NTN, NHAVE_PRE;
static int NCLK; static double NVB, NIV, NTICKT = -1e9, NASKT = -1e9, NPLAN, NCOST = 1, NEXTRA, NROOM = NC_BURST, NROOMT; static unsigned NMISS; static int NLOOK;   /* (nc_tick, nc_when) */
static double nc_now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static NcWin *nc_find(xcb_window_t w) { for (NcWin *p = NTOP; p; p = p->down) if (p->id == w && !p->ghost) return p; return NULL; }
static int nc_may(const NcWin *p) { if (!NLOCK) return 1; if (p->ghost) return 0; for (int i = 0; i < NLN; i++) if (NLW[i] == p->id) return 1; return 0; }   /* THE RULE */
static cairo_region_t *nc_reg(const NcWin *p)
{
	cairo_rectangle_int_t r = { p->x, p->y, p->w + 2 * p->bw, p->h + 2 * p->bw }; cairo_region_t *g = cairo_region_create_rectangle(&r); if (p->cut) cairo_region_intersect_rectangle(g, &p->cr); if (!p->shape) return g;
	cairo_region_translate(g, -p->x - p->bw, -p->y - p->bw); cairo_region_intersect(g, p->shape); cairo_region_translate(g, p->x + p->bw, p->y + p->bw); return g;
}
/* ---- the shadows and the round corners. A frame that shows only a part of itself (a transition: frame_shape) has neither, as in Chromium mode */
static NcShades NSH; static struct { int w, h; cairo_surface_t *s; } NSM[4]; static int NSMAT; static cairo_surface_t *NDISC, *NRING;   /* (the shadows made; a disc and its edge: the four corners in one) */
static int nc_whole_win(const NcWin *p) { cairo_rectangle_int_t r = { -p->bw, -p->bw, p->w + 2 * p->bw, p->h + 2 * p->bw }; return !p->shape || cairo_region_contains_rectangle(p->shape, &r) == CAIRO_REGION_OVERLAP_IN; }
static int nc_flag(uint32_t w) { for (int i = 0; i < NSH.n; i++) if (NSH.win[i] == w) return NSH.f[i]; return 0; }
static int nc_side(const NcWin *p) { int k = (int)ceil(NSH.look.r); return (p->sh & 2) && !p->argb && k > 0 && p->w >= 2 * k && p->h >= 2 * k && nc_whole_win(p) ? k : 0; }   /* (how large its corners are; 0: square) */
static void nc_corner(const NcWin *p, int k, int i, cairo_rectangle_int_t *c) { *c = (cairo_rectangle_int_t){ p->x + (i & 1 ? p->w - k : 0), p->y + (i & 2 ? p->h - k : 0), k, k }; }
static cairo_region_t *nc_corners(const NcWin *p, int k) { cairo_region_t *g = cairo_region_create(); for (int i = 0; i < 4; i++) { cairo_rectangle_int_t c; nc_corner(p, k, i, &c); cairo_region_union_rectangle(g, &c); } return g; }
/* where its shadow falls, on its own monitor; NULL: it has none */
static cairo_region_t *nc_shadow(const NcWin *p)
{
	const NcLook *k = &NSH.look; if (!(p->sh & 1) || p->argb || p->w < 1 || p->h < 1 || !nc_whole_win(p)) return NULL; const NcBox *b = &NSH.mon[(p->sh >> 2 & 3) % 3];
	cairo_rectangle_int_t r = { p->x - k->pad, p->y - k->pad + k->dy, p->w + 2 * k->pad, p->h + 2 * k->pad }, m = { b->x, b->y, b->w, b->h }; cairo_region_t *g = cairo_region_create_rectangle(&r); cairo_region_intersect_rectangle(g, &m); if (p->cut) cairo_region_intersect_rectangle(g, &p->cr); return g;
}
/* what of it hides all that is behind: nothing of a see-through one, not the corners of a round one */
static const NcThumbs *nc_thumbs(const NcWin *p) { if (!NLOCK) for (int k = 0; k < NC_THS; k++) if (NTH[k].n && NTH[k].win == p->id) return &NTH[k]; return NULL; }   /* (never while locked) */
static cairo_region_t *nc_solid(const NcWin *p) { if (p->moves) return cairo_region_create(); const NcThumbs *h = p->argb ? nc_thumbs(p) : NULL; if (p->argb && !(h && h->solid)) return cairo_region_create(); cairo_region_t *g = nc_reg(p); int k = nc_side(p); if (k) { cairo_region_t *c = nc_corners(p, k); cairo_region_subtract(g, c); cairo_region_destroy(c); } return g; }
static int nc_shown(const NcWin *p);
static void nc_box(const NcThumbs *h, int b, double x, double y, double w, double hh, cairo_rectangle_int_t *c)   /* (every point it touches, within the window's own place for them) */
{
	const NcBox *in = &h->in[b >= 0 && b < NC_BOX ? b : 0]; int x0 = MAX((int)floor(x + .001), in->x), y0 = MAX((int)floor(y + .001), in->y), x1 = MIN((int)ceil(x + w - .001), in->x + in->w), y1 = MIN((int)ceil(y + hh - .001), in->y + in->h); *c = (cairo_rectangle_int_t){ x0, y0, MAX(x1 - x0, 0), MAX(y1 - y0, 0) };
}
/* where P's small pictures change: all of each, or with G (on the screen, as P is) what of P has changed, and as far around it as making it small mixes */
static void nc_dirt_thumbs(const NcWin *p, cairo_region_t *g)
{
	for (int k = 0; k < NC_THS; k++) { const NcThumbs *h = &NTH[k]; if (!h->n || NLOCK) continue; const NcWin *o = nc_find(h->win); if (!o || !nc_shown(o)) continue;
		for (int i = 0; i < h->n; i++) { const NcThumb *t = &h->t[i]; if (t->win != p->id) continue; cairo_rectangle_int_t c, b; nc_box(h, t->box, t->x, t->y, t->w, t->h, &c); if (!g) { cairo_region_union_rectangle(DIRT, &c); continue; }
			for (int j = 0, n = cairo_region_num_rectangles(g); j < n; j++) { cairo_region_get_rectangle(g, j, &b); cairo_rectangle_int_t q; nc_box(h, t->box, t->x + (b.x - p->x) * t->s - 3, t->y + (b.y - p->y) * t->s - 3, b.width * t->s + 6, b.height * t->s + 6, &q);
				cairo_region_t *z = cairo_region_create_rectangle(&q); cairo_region_intersect_rectangle(z, &c); cairo_region_union(DIRT, z); cairo_region_destroy(z); } } }
}
static void nc_dirt(const NcWin *p)
{
	nc_dirt_thumbs(p, NULL); if (p->moves) cairo_region_union_rectangle(DIRT, &p->tb);
	if (!p->map || (p->known && !p->draws) || !nc_may(p)) return; cairo_region_t *g = nc_reg(p), *s = NLOCK ? NULL : nc_shadow(p); cairo_region_union(DIRT, g); cairo_region_destroy(g); if (s) { cairo_region_union(DIRT, s); cairo_region_destroy(s); }
}
/* ---- what stays on the screen as it is for a moment. The pop-ups changed one for another, when that takes longer than NC_HOLD_MS: where they were and where they come, so that there is never neither and never half of one; the rest
   of the screen goes on. And a monitor whose window goes into or out of full screen, until its program has drawn. What changes there meanwhile is painted in one, after it. Never while locked */
static void nc_hold_reg(const NcWin *p) { if (NLOCK || !atomic_load(&NC->hold) || (p->known && !p->argb)) return; cairo_region_t *g = nc_reg(p); cairo_region_union(NHR, g); cairo_region_destroy(g); }
static void nc_freeze(void)
{
	cairo_region_union(DIRT, NFL); cairo_region_destroy(NFL); NFL = cairo_region_create(); if (NLOCK || (!NKON && !NHLATE)) return;
	cairo_region_t *g = NHLATE ? cairo_region_copy(NHR) : cairo_region_create(); if (NKON) { cairo_rectangle_int_t r = { NKP.in.x, NKP.in.y, NKP.in.w, NKP.in.h }; cairo_region_union_rectangle(g, &r); }
	cairo_region_union(NFL, DIRT); cairo_region_intersect(NFL, g); cairo_region_subtract(DIRT, g); cairo_region_destroy(g);
}
static void nc_dirt_all(void) { cairo_rectangle_int_t r = { 0, 0, NW, NH }; cairo_region_union_rectangle(DIRT, &r); }
static void nc_clean(void) { cairo_region_destroy(DIRT); DIRT = cairo_region_create(); }
static void nc_ungroup(NcWin *p) { if (p->grp) cairo_surface_destroy(p->grp); p->grp = NULL; p->gok = 0; for (int i = 0; i < 4; i++) { if (p->mip[i]) cairo_surface_destroy(p->mip[i]); p->mip[i] = NULL; } }
static void nc_let_go(NcWin *p) { nc_ungroup(p); if (p->cs) { cairo_surface_finish(p->cs); cairo_surface_destroy(p->cs); p->cs = NULL; } if (p->pix) { p_xcb_free_pixmap(C, p->pix); p->pix = 0; } p->none = 0; }
static void nc_kind(NcWin *p) { unsigned a = p->deep && !(p->sh & 16); if (a == p->argb) return; p->argb = a; p->blank = 0; nc_let_go(p); NNEW = 1; }   /* (see-through or not, as it is and as the desktop says: its picture is read another way) */
static void nc_out(NcWin *p) { if (p->down) p->down->up = p->up; else NBOT = p->up; if (p->up) p->up->down = p->down; else NTOP = p->down; p->up = p->down = NULL; }
static void nc_above(NcWin *p, NcWin *s) { p->down = s; p->up = s ? s->up : NBOT; if (p->up) p->up->down = p; else NTOP = p; if (s) s->up = p; else NBOT = p; }
static NcWin *nc_new(xcb_window_t w) { if (w == NOV || nc_find(w)) return NULL; NcWin *p = calloc(1, sizeof *p); if (!p) _exit(CG_X_MEMORY); p->id = w; p->sh = nc_flag(w); nc_above(p, NTOP); return p; }
static void nc_forget(NcWin *p, int gone) { nc_dirt(p); NDIR -= p->direct; nc_let_go(p); if (p->dmg && !gone) NC_REQ(X_DMG, 2, p->dmg); if (p->shape) cairo_region_destroy(p->shape); nc_out(p); free(p); }

/* ---- the transitions' windows that have gone, or have another size by now: their last picture, at their place in the order, until the run is over; never while locked (nc_may, nc_step) */
static NcRuns NRN; static uint32_t NRSEEN, NUSED[16]; static int NUSEDAT, NRNEW, NRUNS;   /* (NRUNS: one is being drawn) */
static void nc_runs_look(void)
{
	unsigned s = atomic_load(&NC->seq); if (s == NRSEEN || (s & 1)) return; static NcRuns n; memcpy(&n, &NC->run, sizeof n); atomic_thread_fence(memory_order_acquire); if (atomic_load(&NC->seq) != s) return;   /* (being written: nc_said comes to it) */
	NRSEEN = s; if (n.n < 0 || n.n > NC_RUNS || !(n.br >= 0 && n.br <= 1) || !(n.z >= 0 && n.z < 16)) n.n = 0; for (int i = 0; i < n.n; i++) if (n.r[i].kind < 0 || n.r[i].kind >= LP_KINDS || n.r[i].su < 0 || n.r[i].su >= TR_SUITES || !(n.r[i].ms > 0)) { if (n.r[i].t0) n.n = 0; } if (memcmp(&n, &NRN, sizeof n)) { NRN = n; NRNEW = 1; }
}
static int nc_used(uint32_t no) { for (int i = 0; i < 16; i++) if (no && NUSED[i] == no) return 1; return 0; }
static int nc_closes(const NcRun *r) { return r->kind == LP_CLS || r->kind == LP_SMC || (r->back && (r->kind == LP_POP || r->kind == LP_CTX)); }
static int nc_sizes(const NcRun *r) { return r->kind == LP_MAX || r->kind == LP_RES; }
/* the run of a window (the newest), or of a last picture */
static const NcRun *nc_run_of(const NcWin *p)
{
	const NcRun *b = NULL; for (int i = 0; i < NRN.n; i++) { const NcRun *r = &NRN.r[i]; if (p->ghost ? r->no == p->no : r->win == p->id && !(nc_closes(r) && nc_used(r->no)) && (!b || !r->t0 || (b->t0 && r->no > b->no))) b = r; } return b;
}
static void nc_keep(NcWin *p)   /* P is about to lose its picture */
{
	nc_runs_look(); const NcRun *r = !NRN.n || NLOCK || p->ghost || !p->map || !p->cs || p->blank ? NULL : nc_run_of(p); if (!r || !r->t0 || !(nc_closes(r) || nc_sizes(r)) || nc_used(r->no)) return;
	NcWin *g = calloc(1, sizeof *g); if (!g) _exit(CG_X_MEMORY); *g = *p; g->id = 0; g->ghost = 1; g->no = r->no; g->dmg = 0; g->hurt = g->direct = g->want = g->shape_old = 0; g->moves = 0; memset(&g->tb, 0, sizeof g->tb); if (p->shape) g->shape = cairo_region_copy(p->shape);
	p->cs = NULL; p->pix = 0; p->grp = NULL; p->gok = 0; memset(p->mip, 0, sizeof p->mip); g->up = g->down = NULL; nc_above(g, p); NUSED[NUSEDAT++ % 16] = r->no; nc_dirt(g);
}
static void nc_watch(NcWin *p) { p->dmg = p_xcb_generate_id(C); NC_REQ(X_DMG, 1, p->dmg, p->id, 3 /* told once, until looked at */); }

/* what is not known yet of the windows that are shown: their kind, their shape, their picture. All asked in one go; each answer waited for once */
static void nc_learn(void)
{
	if (!NNEW) return; NNEW = 0; int any = 0;
	for (NcWin *p = NBOT; p; p = p->up) if (p->map && !p->known) { any = 1; p->rq[0] = p_xcb_get_window_attributes(C, p->id).sequence; p->rq[1] = p_xcb_get_geometry(C, p->id).sequence; }
	if (any) for (NcWin *p = NBOT; p; p = p->up) if (p->map && !p->known) {
		xcb_get_window_attributes_reply_t *a = p_xcb_get_window_attributes_reply(C, (xcb_get_window_attributes_cookie_t){ p->rq[0] }, NULL); xcb_get_geometry_reply_t *g = p_xcb_get_geometry_reply(C, (xcb_get_geometry_cookie_t){ p->rq[1] }, NULL);
		p->known = 1; if (a && g && a->_class == XCB_WINDOW_CLASS_INPUT_OUTPUT) { p->draws = 1; p->vis = a->visual; p->deep = g->depth == 32; nc_kind(p); p->shape_old = 1; nc_watch(p); NC_REQ(X_SHP, 6, p->id, 1); } free(a); free(g); }
	any = 0; for (NcWin *p = NBOT; p; p = p->up) if (p->map && p->draws && p->shape_old) { any = 1; p->rq[0] = NC_ASK(X_SHP, 5, p->id); p->rq[1] = NC_ASK(X_SHP, 8, p->id, 0); }
	if (any) for (NcWin *p = NBOT; p; p = p->up) if (p->map && p->draws && p->shape_old) {
		uint8_t *e = (uint8_t *)nc_reply(p->rq[0]); uint32_t *r = nc_reply(p->rq[1]); p->shape_old = 0; p->gok = 0; if (p->shape) { cairo_region_destroy(p->shape); p->shape = NULL; }
		if (e && r && e[8]) { p->shape = cairo_region_create(); xcb_rectangle_t *q = (xcb_rectangle_t *)(r + 8); uint32_t n = r[2]; if (n > r[1] / 2) n = r[1] / 2;
			for (uint32_t i = 0; i < n; i++) { cairo_rectangle_int_t c = { q[i].x, q[i].y, q[i].width, q[i].height }; cairo_region_union_rectangle(p->shape, &c); } }
		free(e); free(r); nc_dirt(p); }
	any = 0; for (NcWin *p = NBOT; p; p = p->up) if (p->map && p->draws && !p->pix && !p->none && !p->direct && nc_may(p)) { any = 1; p->pix = p_xcb_generate_id(C); p->rq[2] = nc_req(&X_COMP, 6, 0, XCB_REQUEST_CHECKED, (const uint32_t[]){ p->id, p->pix }, 8); }
	if (any) for (NcWin *p = NBOT; p; p = p->up) if (p->map && p->draws && p->pix && !p->cs) {
		int bad = 0; nc_void_err(p->rq[2], &bad); xcb_visualtype_t *v = bad ? NULL : nc_visual(p->vis); int w = p->w + 2 * p->bw, h = p->h + 2 * p->bw; if (v) p->cs = p->deep && !p->argb && NSOLID.id ? cairo_xcb_surface_create_with_xrender_format(C, CSC, p->pix, &NSOLID, w, h) : cairo_xcb_surface_create(C, p->pix, v, w, h);
		if (!p->cs || cairo_surface_status(p->cs)) { if (bad) p->pix = 0; nc_let_go(p); p->none = 1; } }   /* (gone or hidden meanwhile: its event is on the way) */
}
/* ---- when to paint (docs/plan-1.6.5.md Part 6, item 2; docs/latency-1.6.5.md). What a key or a click changes comes in several steps, some ms apart. Painted at the first,
   the rest waits for a refresh more; painted shortly before the refresh, all of it is in one picture.
   Present says with each picture when the refresh was and which (UST, MSC). An X server that has no refresh to go by (Xvfb; a graphics card without) makes one up: its time is then the
   very moment of asking and its number that time divided by 1/60 s (present_fake.c; 1 s while a monitor is off). Waiting for such a one brings nothing, and costs 8 to 25 ms: there the
   picture is put on the screen as soon as it is painted, after a rest NC_BURST times running and then 60 a second. */
#ifdef NC_AT_ONCE   /* (for the tests alone: painted at the first change and handed to Present whatever its clock is, as before 1.6.5's Part 6 item 2: late165_t.sh compares) */
static int nc_soft(void) { return !NHAVE_PRE || NTIMER; }
#else
static int nc_soft(void) { return !NHAVE_PRE || NTIMER || NCLK == 2; }
#endif
static void nc_tick(int own, uint64_t ust, uint64_t msc)
{
	static double t0; static uint64_t m0; static int again; double t = (double)ust / 1e3, now = nc_now(); NTICKT = now;
	/* (a question's answer that is no earlier than the question: made up, or a refresh came just between: asked once more. By its number too, which tells at the first picture; it is another once a monitor was off) */
	int up = !own && t >= NASKT; if (up && !again) { again = 1; NASKT = NTICKT = -1e9; return; } if (!own) again = 0;
	if (!ust || fabs(now - t) > 2000 || up || msc == (ust + 8333) / 16666 || msc == (ust + 500000) / 1000000) { NCLK = 2; NIV = 0; m0 = 0; return; }
	if (m0 && msc > m0 && msc - m0 <= 600) { double iv = (t - t0) / (double)(msc - m0); if (iv > 2 && iv < 60) NIV = iv; }
	NCLK = 1; NVB = t0 = t; m0 = msc;
	if (own && NPLAN > 0 && NIV > 0) { if (t > NPLAN + NIV / 2) { NMISS++; NEXTRA = NEXTRA + 1 < NC_EARLY_MOST ? NEXTRA + 1 : NC_EARLY_MOST; } else if (NEXTRA > 0) NEXTRA -= 1 / 600.; } NPLAN = 0;   /* (missed: a little sooner from now on, for some seconds) */
}
/* the time of the last refresh, asked for: before the first paint after a rest (the clocks drift), and now and then whether there is one at all by now */
static int nc_ask(double now)
{
	double old = nc_soft() ? 1000 : 100; if (!NHAVE_PRE || now - NTICKT < old || now - NASKT < old) return 0;
	NASKT = now; NC_REQ(X_PRE, 2, NOV, 0, 0, 0, 0, 0, 0, 0, 0); return 1;
}
static double nc_refresh(double now) { return NVB + (floor((now - NVB) / NIV) + 1) * NIV; }   /* (the next one) */
/* when what is due is to be painted; not after NOW: at once */
static double nc_when(double now)
{
	if (nc_soft()) {
		NROOM = fmin(NC_BURST, NROOM + (now - NROOMT) / NC_CLOCK_MS); NROOMT = now; double gap = NSENT + NC_GAP_MS;
		return NROOM >= 1 ? gap : fmax(gap, now + (1 - NROOM) * NC_CLOCK_MS + .05); }
#ifdef NC_AT_ONCE
	return now;
#endif
	/* (what comes later than that is painted at once: a small one can still be in this refresh, and were it not, no more is lost than by painting at once always; a process that comes late on a busy
	   computer paints then too, and never puts it off) */
	double v; return NCLK == 1 && NIV > 0 && (v = nc_refresh(now) - fmin(NCOST * 1.5 + NC_EARLY_MS + NEXTRA, NIV * .6)) > now ? v : now;
}
/* ---- the magnifier: the pointer's moves. The X server tells of them wherever the pointer is and whoever has it (XInput 2's raw events; of the moves alone, never of a key or a button), a mouse up to a
   thousand times a second: one is enough until the next paint, so the asking is taken back at the first and made anew when the pointer has been looked at */
static void nc_follow(int on) { NC_REQ(X_INP, 46, CROOT, 1, 1 | 1 << 16 /* all of the pointers there are; one number: */, on ? 1u << 17 | 1u << 22 | 1u << 23 /* moved; touched, a finger moved */ : 0); }
static void nc_mag_shown(void); static void nc_mag_gone(void);
static int nc_shown(const NcWin *p) { return p->map && p->cs && !p->blank && !p->gone && nc_may(p); }
static void nc_event(xcb_generic_event_t *e)
{
	if (e->response_type & 0x80) return;   /* (sent by a program, not by the X server: any could say a window has gone) */
	int t = e->response_type; NcWin *p;
	if (!t) { xcb_generic_error_t *r = (void *)e; if (r->resource_id == BACK || r->resource_id == NOV || (MPIX && r->resource_id == MPIX)) { fprintf(stderr, "rudolf-native: compositor: X error %d for its own picture\n", r->error_code); _exit(1); } return; }   /* (a window's: gone meanwhile) */
	if (t == EV_DMG) { if ((p = nc_find(((uint32_t *)e)[1]))) { p->hurt = 1; p->gok = 0; if (p->blank) { p->blank = 0; nc_dirt(p); } } return; }
	if (t == EV_SHP) { if (!((uint8_t *)e)[1] && (p = nc_find(((uint32_t *)e)[1]))) { nc_dirt(p); p->shape_old = 1; NNEW = 1; } return; }
	switch (t) {
	case XCB_CREATE_NOTIFY: { xcb_create_notify_event_t *c = (void *)e; if (c->parent == CROOT && (p = nc_new(c->window))) { p->x = c->x; p->y = c->y; p->w = c->width; p->h = c->height; p->bw = c->border_width; } break; }
	case XCB_DESTROY_NOTIFY: if ((p = nc_find(((xcb_destroy_notify_event_t *)e)->window))) nc_forget(p, 1); break;
	case XCB_REPARENT_NOTIFY: { xcb_reparent_notify_event_t *r = (void *)e; p = nc_find(r->window); if (r->parent != CROOT) { if (p) nc_forget(p, 0); } else if (!p && (p = nc_new(r->window))) { p->x = r->x; p->y = r->y;   /* (its size and border come with a look: X does not say them here) */
			xcb_get_geometry_reply_t *g = p_xcb_get_geometry_reply(C, p_xcb_get_geometry(C, p->id), NULL); if (g) { p->w = g->width; p->h = g->height; p->bw = g->border_width; free(g); } } break; }
	case XCB_MAP_NOTIFY: if ((p = nc_find(((xcb_map_notify_event_t *)e)->window)) && !p->map) { p->map = 1; NNEW = 1; nc_let_go(p); nc_dirt(p); nc_hold_reg(p);
			p->blank = p->known && p->argb && !p->hurt; } break;   /* (until it has drawn, its picture is what the X server found on the screen there: the menu before it, say) */
	case XCB_UNMAP_NOTIFY: if ((p = nc_find(((xcb_unmap_notify_event_t *)e)->window)) && p->map) { nc_dirt(p); nc_hold_reg(p); nc_keep(p); p->map = 0; nc_let_go(p); } break;
	case XCB_CONFIGURE_NOTIFY: { xcb_configure_notify_event_t *c = (void *)e;
		if (c->window == CROOT) { if (c->event == CROOT && (c->width != NW || c->height != NH)) { NW = c->width; NH = c->height; BCS = (cairo_surface_destroy(BCS), NULL); } break; }   /* (another size of the screen: a new back buffer, before the next paint) */
		if (c->event != CROOT || !(p = nc_find(c->window))) break; int size = c->width != p->w || c->height != p->h || c->border_width != p->bw, moved = c->x != p->x || c->y != p->y; NcWin *under = p->down; while (under && under->ghost) under = under->down; int order = (under ? under->id : 0) != c->above_sibling; if (!size && !moved && !order) break;
		if (size || moved) { nc_dirt(p); nc_hold_reg(p); } if (size) nc_keep(p); p->gok = 0; p->x = c->x; p->y = c->y; p->w = c->width; p->h = c->height; p->bw = c->border_width;
		if (order) { NcWin *s = c->above_sibling ? nc_find(c->above_sibling) : NULL; while (s && s->up && s->up->ghost && s->up != p) s = s->up; if (s != p) { nc_out(p); nc_above(p, c->above_sibling && !s ? NTOP : s); } }
		if (size) { nc_let_go(p); NNEW = 1; } if (size || moved) nc_hold_reg(p); nc_dirt(p); break; }
	case XCB_CIRCULATE_NOTIFY: { xcb_circulate_notify_event_t *c = (void *)e; if (c->event == CROOT && (p = nc_find(c->window))) { nc_out(p); nc_above(p, c->place == XCB_PLACE_ON_TOP ? NTOP : NULL); nc_dirt(p); } break; }
	case XCB_GE_GENERIC: if (((uint8_t *)e)[1] == OP_PRE && ((uint16_t *)e)[4] == 1 /* the picture is on the screen, or a question's answer (nc_ask) */) { uint64_t ust, msc; memcpy(&ust, (char *)e + 24, 8); memcpy(&msc, (char *)e + 36, 8); int own = !((uint8_t *)e)[10];
			if (!own || ((uint32_t *)e)[5] == NSERIAL) nc_tick(own, ust, msc); if (own && ((uint32_t *)e)[5] == NSERIAL) { NPEND = 0; NTIMER = 0; nc_mag_shown(); } }
		else if (((uint8_t *)e)[1] == OP_INP && !NMOVE && NMG.z) { NMOVE = 1; nc_follow(0); } break;   /* (the pointer has moved: told once, until it has been looked at) */
	default: break;
	}
}

/* ------------------------------------------------------------------ painting */
static void nc_rects(cairo_t *cr, cairo_region_t *g) { cairo_rectangle_int_t c; for (int i = 0, n = cairo_region_num_rectangles(g); i < n; i++) { cairo_region_get_rectangle(g, i, &c); cairo_rectangle(cr, c.x, c.y, c.width, c.height); } }
static int NPMAG;   /* (what was handed to Present last: 1 MPIX, 0 BACK, -1 one of another size, gone since) */
static int nc_back(void)
{
	/* (black first, as in nc_mag_gone: a picture of the old size may still wait for its refresh, and come after the lock's. nc_mag_shown then has all of it painted over) */
	if (BCS) { cairo_surface_destroy(BCS); BCS = NULL; } if (BACK) { p_xcb_poly_fill_rectangle(C, BACK, NGC, 1, &(xcb_rectangle_t){ 0, 0, 32767, 32767 }); p_xcb_free_pixmap(C, BACK); NPMAG = -1; } nc_mag_gone();
	BACK = p_xcb_generate_id(C); int bad = 0; nc_void_err(p_xcb_create_pixmap_checked(C, CSC->root_depth, BACK, CROOT, (uint16_t)NW, (uint16_t)NH).sequence, &bad); if (bad) { BACK = 0; return -1; }
	BCS = cairo_xcb_surface_create(C, BACK, nc_visual(CSC->root_visual), NW, NH); if (cairo_surface_status(BCS)) return -1;
	nc_clean(); cairo_region_destroy(NLEFT); NLEFT = cairo_region_create(); cairo_region_destroy(NFL); NFL = cairo_region_create(); NKON = 0; nc_dirt_all(); NPEND = 0; NTIMER = 0; NTN = 0; NBUFS++; return 0;
}
/* ---- the magnifier: BACK is the screen as it would be without it; MPIX is that made larger round the pointer, so that what is under the pointer stays there, and is what is put on the screen.
   Only what of BACK is seen in it is kept up to date: the rest waits in NLEFT */
static void nc_mag_gone(void)   /* (black first: should something still wait to show it, it shows nothing) */
{
	if (!MPIX) return; cairo_t *cr = cairo_create(MCS); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_rgb(cr, 0, 0, 0); cairo_paint(cr); cairo_destroy(cr); cairo_surface_flush(MCS); cairo_surface_finish(MCS); cairo_surface_destroy(MCS); MCS = NULL; p_xcb_free_pixmap(C, MPIX); MPIX = 0;
}
static void nc_mag_shown(void) { if (NPMAG != (NMG.z > 0)) nc_dirt_all(); NPMAG = NMG.z > 0; if (!NMG.z) nc_mag_gone(); }   /* (one picture was still on its way as the magnifier came or went, and another was put on the screen meanwhile, at the lock: that one again) */
static void nc_mag_there(void)
{
	if (MPIX) return; MPIX = p_xcb_generate_id(C); int bad = 0; nc_void_err(p_xcb_create_pixmap_checked(C, CSC->root_depth, MPIX, CROOT, (uint16_t)NW, (uint16_t)NH).sequence, &bad); if (bad) _exit(CG_X_MEMORY);
	MCS = cairo_xcb_surface_create(C, MPIX, nc_visual(CSC->root_visual), NW, NH); if (cairo_surface_status(MCS)) _exit(CG_X_MEMORY);
}
static void nc_mag_look(void)   /* where the pointer is; on another monitor: at that side of this one */
{
	if (!NMG.z) return; if (NMOVE) { NMOVE = 0; nc_follow(1); } xcb_query_pointer_reply_t *r = p_xcb_query_pointer_reply(C, p_xcb_query_pointer(C, CROOT), NULL); if (!r) return;
	NMX = CLAMP(r->root_x, NMG.in.x, NMG.in.x + NMG.in.w - 1); NMY = CLAMP(r->root_y, NMG.in.y, NMG.in.y + NMG.in.h - 1); free(r);
}
static void nc_mag_split(void)   /* what of DIRT is not seen goes to NLEFT, and what of NLEFT is seen comes from there */
{
	if (!NMG.z) return; const NcBox *b = &NMG.in; double z = NMG.z; cairo_rectangle_int_t in = { b->x, b->y, b->w, b->h }, all = { 0, 0, NW, NH }, v = { (int)floor(NMX - (NMX - b->x) / z) - 1, (int)floor(NMY - (NMY - b->y) / z) - 1, (int)ceil(b->w / z) + 4, (int)ceil(b->h / z) + 4 };
	cairo_region_t *g = cairo_region_create_rectangle(&all); cairo_region_subtract_rectangle(g, &in); cairo_region_union_rectangle(g, &v); cairo_region_union(NLEFT, DIRT); cairo_region_destroy(DIRT); DIRT = cairo_region_copy(NLEFT); cairo_region_intersect(DIRT, g);
	if (cairo_region_num_rectangles(NLEFT) > 128) { cairo_region_get_extents(NLEFT, &v); cairo_region_union_rectangle(NLEFT, &v); } cairo_region_subtract(NLEFT, g); cairo_region_destroy(g);
}
/* DIRT, painted into BACK, made larger in MPIX; it becomes what of MPIX is another */
static void nc_mag_paint(void)
{
	if (!NMG.z) return; const NcBox *b = &NMG.in; double z = NMG.z; cairo_rectangle_int_t in = { b->x, b->y, b->w, b->h }, c; int all = !MPIX || NMX != NMSX || NMY != NMSY; nc_mag_there(); NMSX = NMX; NMSY = NMY;
	cairo_region_t *g = cairo_region_create(), *o = cairo_region_copy(DIRT); cairo_region_subtract_rectangle(o, &in); if (all) cairo_region_union_rectangle(g, &in);
	else for (int i = 0, n = cairo_region_num_rectangles(DIRT); i < n; i++) { cairo_region_get_rectangle(DIRT, i, &c); int x0 = (int)floor(NMX + (c.x - 1 - NMX) * z), y0 = (int)floor(NMY + (c.y - 1 - NMY) * z), x1 = (int)ceil(NMX + (c.x + c.width + 1 - NMX) * z), y1 = (int)ceil(NMY + (c.y + c.height + 1 - NMY) * z);
		c = (cairo_rectangle_int_t){ x0, y0, x1 - x0, y1 - y0 }; cairo_region_union_rectangle(g, &c); }
	cairo_region_intersect_rectangle(g, &in); cairo_surface_mark_dirty(BCS);
	for (int i = 0; i < 2; i++) { cairo_region_t *p = i ? o : g; if (cairo_region_is_empty(p)) continue; cairo_t *cr = cairo_create(MCS); nc_rects(cr, p); cairo_clip(cr); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); if (!i) { cairo_translate(cr, NMX, NMY); cairo_scale(cr, z, z); cairo_translate(cr, -NMX, -NMY); }
		cairo_set_source_surface(cr, BCS, 0, 0); cairo_pattern_set_filter(cairo_get_source(cr), i ? CAIRO_FILTER_NEAREST : CAIRO_FILTER_BILINEAR); cairo_pattern_set_extend(cairo_get_source(cr), CAIRO_EXTEND_PAD); cairo_paint(cr); cairo_destroy(cr); }
	cairo_surface_flush(MCS); if (cairo_surface_status(MCS)) { fprintf(stderr, "rudolf-native: compositor: %s\n", cairo_status_to_string(cairo_surface_status(MCS))); _exit(1); } cairo_region_union(g, o); cairo_region_destroy(o); cairo_region_destroy(DIRT); DIRT = g;
}
/* DIRT without what lies wholly behind windows that hide it. From the windows' own damage, all of it asked for in one go */
static void nc_collect(void)
{
	NcWin *first = NULL; for (NcWin *p = NBOT; p; p = p->up) { p->rq[0] = 0; if (!p->hurt) continue; p->hurt = 0; if (!nc_shown(p)) { NC_REQ(X_DMG, 3, p->dmg, 0, 0); continue; }
		uint32_t r = nc_region(0, NULL); NC_REQ(X_DMG, 3, p->dmg, 0, r); p->rq[0] = NC_ASK(X_FIX, 19, r); nc_region_free(r); if (!first) first = p; }
	for (NcWin *p = first; p; p = p->up) { if (!p->rq[0]) continue; uint32_t *r = nc_reply(p->rq[0]); if (!r) continue;
		cairo_region_t *g = cairo_region_create(), *own = nc_reg(p); xcb_rectangle_t *q = (xcb_rectangle_t *)(r + 8);
		for (uint32_t i = 0; i < r[1] / 2; i++) { cairo_rectangle_int_t c = { q[i].x + p->x + p->bw, q[i].y + p->y + p->bw, q[i].width, q[i].height }; cairo_region_union_rectangle(g, &c); } free(r);
		cairo_region_intersect(g, own); cairo_region_destroy(own); nc_dirt_thumbs(p, g);
		for (NcWin *o = p->up; o && !cairo_region_is_empty(g); o = o->up) if (nc_shown(o) && (!o->argb || nc_thumbs(o))) { cairo_region_t *w = nc_solid(o); cairo_region_subtract(g, w); cairo_region_destroy(w); }
		cairo_region_union(DIRT, g); cairo_region_destroy(g); }
	cairo_rectangle_int_t all = { 0, 0, NW, NH }; cairo_region_intersect_rectangle(DIRT, &all); if (NVIS) cairo_region_intersect(DIRT, NVIS);
}
/* the look is another: the shadows and corners made for it, in the X server */
static void nc_look(void)
{
	for (int i = 0; i < 4; i++) { if (NSM[i].s) cairo_surface_destroy(NSM[i].s); NSM[i].s = NULL; } if (NDISC) cairo_surface_destroy(NDISC); if (NRING) cairo_surface_destroy(NRING); NDISC = NRING = NULL;
}
static cairo_surface_t *nc_there(cairo_surface_t *m)   /* (M, a small picture made here, kept by the X server) */
{
	int w = cairo_image_surface_get_width(m), h = cairo_image_surface_get_height(m); cairo_surface_t *s = cairo_surface_create_similar(BCS, CAIRO_CONTENT_ALPHA, w, h); cairo_t *cr = cairo_create(s); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, m, 0, 0); cairo_paint(cr); cairo_destroy(cr); cairo_surface_destroy(m); return s;
}
static void nc_paint_shadow(const NcWin *p, cairo_region_t *r)
{
	const NcLook *k = &NSH.look; int w = shd_side(k, p->w), h = shd_side(k, p->h), i = 0; while (i < 4 && !(NSM[i].s && NSM[i].w == w && NSM[i].h == h)) i++;
	if (i == 4) { i = NSMAT; NSMAT = (NSMAT + 1) % 4; if (NSM[i].s) cairo_surface_destroy(NSM[i].s); NSM[i].s = nc_there(shd_make(k, w, h)); NSM[i].w = w; NSM[i].h = h; }
	cairo_t *cr = cairo_create(BCS); nc_rects(cr, r); cairo_clip(cr); shd_put(cr, NSM[i].s, k, p->x, p->y, p->w, p->h, k->a, r); cairo_destroy(cr);
}
/* the corners of a round window: its picture within the disc, and the window's edge round it (a program's own window is square, and lies over the edge at the bottom) */
static void nc_paint_corners(const NcWin *p, int k, cairo_region_t *r)
{
	if (!NDISC) for (int i = 0; i < 2; i++) { cairo_surface_t *m = cairo_image_surface_create(CAIRO_FORMAT_A8, 2 * k, 2 * k); cairo_t *cr = cairo_create(m); double b = NSH.look.bw; rrect(cr, 0, 0, 2 * k, 2 * k, NSH.look.r);
		if (i) { rrect(cr, b, b, 2 * k - 2 * b, 2 * k - 2 * b, fmax(0, NSH.look.r - b)); cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD); } cairo_set_source_rgba(cr, 0, 0, 0, 1); cairo_fill(cr); cairo_destroy(cr); *(i ? &NRING : &NDISC) = nc_there(m); }
	for (int i = 0; i < 4; i++) { cairo_rectangle_int_t c; nc_corner(p, k, i, &c); if (cairo_region_contains_rectangle(r, &c) == CAIRO_REGION_OVERLAP_OUT) continue; cairo_t *cr = cairo_create(BCS); nc_rects(cr, r); cairo_clip(cr); cairo_rectangle(cr, c.x, c.y, k, k); cairo_clip(cr);
		int x = c.x - (i & 1 ? k : 0), y = c.y - (i & 2 ? k : 0); cairo_set_source_surface(cr, p->cs, p->x, p->y); cairo_mask_surface(cr, NDISC, x, y); cairo_set_source_rgb(cr, NSH.look.c[0], NSH.look.c[1], NSH.look.c[2]); cairo_mask_surface(cr, NRING, x, y); cairo_destroy(cr); }
}
/* a window's picture made small, what of it lies in R. Smaller than half: halved first until it is not, only the part that is needed, each point then being
   the middle of four; straight away, points would be left out, and thin lines come and go. A window without a picture is white, as without a compositor */
static void nc_paint_thumb(const NcThumbs *h, const NcThumb *t, double r, cairo_region_t *in)
{
	cairo_rectangle_int_t c, e, b; nc_box(h, t->box, t->x, t->y, t->w, t->h, &c); cairo_region_t *g = cairo_region_copy(in); cairo_region_intersect_rectangle(g, &c); NcWin *p = nc_find(t->win); int ok = p && nc_shown(p) && t->s > 0; double pw = 0, ph = 0;
	if (ok) { pw = p->w + 2 * p->bw; ph = p->h + 2 * p->bw; nc_box(h, t->box, t->x, t->y, pw * t->s, ph * t->s, &e); }
	if (!cairo_region_is_empty(g) && (!ok || p->argb || e.width < c.width || e.height < c.height)) { cairo_t *cr = cairo_create(BCS); nc_rects(cr, g); cairo_clip(cr); cairo_set_source_rgb(cr, 1, 1, 1); if (r) { rrect(cr, t->x, t->y, t->w, t->h, r); cairo_fill(cr); } else cairo_paint(cr); cairo_destroy(cr); }
	if (ok) cairo_region_intersect_rectangle(g, &e); if (!ok || cairo_region_is_empty(g)) { cairo_region_destroy(g); return; }
	double s = t->s; int n = 0, x0 = 0, y0 = 0; while (s < .5 && n < 4) { s *= 2; n++; } cairo_surface_mark_dirty(p->cs); cairo_surface_t *src = p->cs; cairo_region_get_extents(g, &b);
	if (n) { int m = 4 << n, x1 = MIN((int)ceil((b.x + b.width - t->x) / t->s) + m, (int)pw), y1 = MIN((int)ceil((b.y + b.height - t->y) / t->s) + m, (int)ph); x0 = MAX((int)floor((b.x - t->x) / t->s) - m, 0) & -(1 << n); y0 = MAX((int)floor((b.y - t->y) / t->s) - m, 0) & -(1 << n);
		for (int i = 0; i < n; i++) { int more = (3 << (n - 1 - i)) - 1, w = ((x1 - x0) >> (i + 1)) + 1 + more, hh = ((y1 - y0) >> (i + 1)) + 1 + more;   /* (more: what the next ones take in beyond it) */
			if (!NHALF[i].s || NHALF[i].w < w || NHALF[i].h < hh) { if (NHALF[i].s) cairo_surface_destroy(NHALF[i].s); NHALF[i].w = MAX(NHALF[i].w, w); NHALF[i].h = MAX(NHALF[i].h, hh); NHALF[i].s = cairo_surface_create_similar(BCS, CAIRO_CONTENT_COLOR_ALPHA, NHALF[i].w, NHALF[i].h); }
			cairo_t *cr = cairo_create(NHALF[i].s); cairo_rectangle(cr, 0, 0, w, hh); cairo_clip(cr); cairo_scale(cr, .5, .5); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, src, i ? 0 : -x0, i ? 0 : -y0); cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR); cairo_pattern_set_extend(cairo_get_source(cr), CAIRO_EXTEND_PAD);
			cairo_paint(cr); cairo_destroy(cr); src = NHALF[i].s; } }
	/* up to three quarters: four looks a quarter of a point to each side, mixed evenly; larger: one, which mixes enough (cairo's own "good" changes over there too) */
	int m = s < .75 && !p->argb && !r ? 4 : 1; cairo_t *cr = cairo_create(BCS); nc_rects(cr, g); cairo_clip(cr); if (r) { rrect(cr, t->x, t->y, t->w, t->h, r); cairo_clip(cr); }
	for (int i = 0; i < m; i++) { cairo_save(cr); cairo_translate(cr, t->x + (m > 1 ? (i & 1 ? .25 : -.25) : 0), t->y + (m > 1 ? (i & 2 ? .25 : -.25) : 0)); cairo_scale(cr, s, s); cairo_set_source_surface(cr, src, x0 >> n, y0 >> n);
		cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR); cairo_pattern_set_extend(cairo_get_source(cr), CAIRO_EXTEND_PAD); if (!i && !p->argb && !r) cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE);
		if (i) cairo_paint_with_alpha(cr, 1. / (i + 1)); else cairo_paint(cr); cairo_restore(cr); }
	cairo_destroy(cr); cairo_region_destroy(g);
}
/* all of them, from the bottom up. Their round corners are the holes in the window over them: only where one lies over another is it cut round here too, or the corner would hide that one */
static void nc_paint_thumbs(const NcThumbs *h, cairo_region_t *r)
{
	cairo_region_t *low = cairo_region_create();
	for (int i = 0; i < h->n; i++) { const NcThumb *t = &h->t[i]; cairo_rectangle_int_t c; if (t->r > 0) { cairo_region_t *a = cairo_region_copy(r), *b = cairo_region_copy(r); cairo_region_subtract(a, low); cairo_region_intersect(b, low); nc_paint_thumb(h, t, 0, a); nc_paint_thumb(h, t, t->r, b); cairo_region_destroy(a); cairo_region_destroy(b); }
		else nc_paint_thumb(h, t, 0, r); nc_box(h, t->box, t->x, t->y, t->w, t->h, &c); cairo_region_union_rectangle(low, &c); }
	cairo_region_destroy(low);
}
/* ---- a window or menu in a transition (Fade, Zoom). First as it is at rest, its shadow and round corners with it, in a picture of its own: made anew only where that has changed. That is drawn see-through
   as one, and smaller; under a half of its size from pictures half as large each time, as the small ones of the overview, so that no line comes and goes */
static void nc_group(NcWin *p)
{
	if (p->gok && p->grp) return; const NcLook *k = &NSH.look; int sh = (p->sh & 1) && !p->argb && nc_whole_win(p), w = p->w + 2 * p->bw, h = p->h + 2 * p->bw, c = nc_side(p); cairo_rectangle_int_t b = { p->x, p->y, w, h };
	if (sh) b = (cairo_rectangle_int_t){ p->x - k->pad, MIN(p->y - k->pad + k->dy, p->y), w + 2 * k->pad, h + MAX(k->pad - k->dy, 0) + k->pad + k->dy };
	if (p->grp && (p->gw != b.width || p->gh != b.height)) nc_ungroup(p); p->gx = b.x; p->gy = b.y; p->gw = b.width; p->gh = b.height; for (int i = 0; i < 4; i++) { if (p->mip[i]) cairo_surface_destroy(p->mip[i]); p->mip[i] = NULL; }
	if (!p->grp) p->grp = cairo_surface_create_similar(BCS, CAIRO_CONTENT_COLOR_ALPHA, b.width, b.height); cairo_surface_set_device_offset(p->grp, -b.x, -b.y);
	cairo_surface_t *back = BCS; BCS = p->grp; cairo_t *cr = cairo_create(BCS); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_rgba(cr, 0, 0, 0, 0); cairo_paint(cr); cairo_destroy(cr);
	cairo_region_t *g = cairo_region_create_rectangle(&b); if (sh) nc_paint_shadow(p, g); cairo_region_destroy(g); g = nc_reg(p); cairo_surface_mark_dirty(p->cs);
	if (c) { nc_paint_corners(p, c, g); cairo_region_t *q = nc_corners(p, c); cairo_region_subtract(g, q); cairo_region_destroy(q); }
	cr = cairo_create(BCS); nc_rects(cr, g); cairo_clip(cr); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, p->cs, p->x, p->y); cairo_paint(cr); cairo_destroy(cr); cairo_region_destroy(g);
	BCS = back; cairo_surface_set_device_offset(p->grp, 0, 0); p->gok = 1;
}
static void nc_paint_moved(NcWin *p, cairo_region_t *r)
{
	nc_group(p); cairo_surface_t *src = p->grp; double z = p->z; int n = 0;
	for (int w = p->gw, h = p->gh; z < .5 && n < 4; n++, z *= 2) { w = (w + 1) / 2; h = (h + 1) / 2; if (!p->mip[n]) { p->mip[n] = cairo_surface_create_similar(BCS, CAIRO_CONTENT_COLOR_ALPHA, w, h);
			cairo_t *cr = cairo_create(p->mip[n]); cairo_scale(cr, .5, .5); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, src, 0, 0); cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BILINEAR); cairo_paint(cr); cairo_destroy(cr); }
		src = p->mip[n]; }
	cairo_t *cr = cairo_create(BCS); nc_rects(cr, r); cairo_clip(cr); cairo_translate(cr, p->ax + p->z * (p->gx - p->ax), p->ay + p->z * (p->gy - p->ay)); if (p->z != 1) cairo_scale(cr, z, z);
	cairo_set_source_surface(cr, src, 0, 0); cairo_pattern_set_filter(cairo_get_source(cr), p->z == 1 ? CAIRO_FILTER_NEAREST : CAIRO_FILTER_BILINEAR); cairo_paint_with_alpha(cr, p->op); cairo_destroy(cr);
}
/* where P is drawn: with its shadow, which stays on its own monitor */
static cairo_region_t *nc_moved_reg(const NcWin *p)
{
	cairo_region_t *g = cairo_region_create_rectangle(&p->tb); if (!(p->sh & 1) || p->argb) return g; const NcBox *b = &NSH.mon[(p->sh >> 2 & 3) % 3]; cairo_rectangle_int_t m = { b->x, b->y, b->w, b->h }, w;
	w.x = (int)floor(p->ax + p->z * (p->x - p->ax)); w.y = (int)floor(p->ay + p->z * (p->y - p->ay)); w.width = (int)ceil(p->z * (p->w + 2 * p->bw)) + 1; w.height = (int)ceil(p->z * (p->h + 2 * p->bw)) + 1;
	cairo_region_t *a = cairo_region_create_rectangle(&m); cairo_region_union_rectangle(a, &w); cairo_region_intersect(g, a); cairo_region_destroy(a); return g;
}
/* ---- LitePoint's light: lines and points over everything that is on the screen, as lpPaint (litepoint60.js) draws them: a line of 4 points at a third of its brightness with one of 1.4 in it, a point's
   glow fading out to its edge with a white middle. What each run has of it now, and where that is seen */
static struct { LPScene o; cairo_rectangle_int_t in; } NLI[NC_RUNS]; static int NLIN; static struct { double glow[3], core[3], br, z; } NLC;   /* (NLC: how it looks: as it was drawn, since with the last run the desktop says no more of it) */
static void nc_light_reg(cairo_region_t *g)   /* (where it is; added to G) */
{
	for (int i = 0; i < NLIN; i++) { const LPScene *o = &NLI[i].o; cairo_region_t *a = cairo_region_create(); double h = 2 * NLC.z + 1;
		for (int k = 0; k < o->nl; k++) { const double *l = o->L[k]; double dx = l[2] - l[0], dy = l[3] - l[1]; int n = fabs(dx) > 1 && fabs(dy) > 1 ? 1 + (int)(hypot(dx, dy) / 32) : 1;   /* (a slanting one: not the whole box around it) */
			for (int j = 0; j < n; j++) { double ax = l[0] + dx * j / n, ay = l[1] + dy * j / n, bx = l[0] + dx * (j + 1) / n, by = l[1] + dy * (j + 1) / n; int x = (int)floor(fmin(ax, bx) - h), y = (int)floor(fmin(ay, by) - h);
				cairo_rectangle_int_t c = { x, y, (int)ceil(fmax(ax, bx) + h) - x, (int)ceil(fmax(ay, by) + h) - y }; cairo_region_union_rectangle(a, &c); } }
		for (int k = 0; k < o->np; k++) { const double *p = o->P[k]; double r = fmax(13 * p[2], 2.4 * fmax(.4, p[2])) * NLC.z + 1; int x = (int)floor(p[0] - r), y = (int)floor(p[1] - r); cairo_rectangle_int_t c = { x, y, (int)ceil(p[0] + r) - x, (int)ceil(p[1] + r) - y }; if (p[2] > 0) cairo_region_union_rectangle(a, &c); }
		cairo_region_intersect_rectangle(a, &NLI[i].in); cairo_region_union(g, a); cairo_region_destroy(a); }
}
static int nc_lit(const cairo_rectangle_int_t *m) { if (NRO > 0 && m->x < NRG.w && m->y < NRG.h) return 1; if (!NLIN) return 0; cairo_region_t *g = cairo_region_create(); nc_light_reg(g); int k = cairo_region_contains_rectangle(g, m) != CAIRO_REGION_OVERLAP_OUT; cairo_region_destroy(g); return k; }
static void nc_paint_lights(void)
{
	if (!NLIN || NLOCK) return; const double *g = NLC.glow, *q = NLC.core, br = NLC.br, z = NLC.z; cairo_t *cr = cairo_create(BCS); nc_rects(cr, DIRT); cairo_clip(cr);
	for (int i = 0; i < NLIN; i++) { const LPScene *o = &NLI[i].o; cairo_save(cr); cairo_rectangle(cr, NLI[i].in.x, NLI[i].in.y, NLI[i].in.width, NLI[i].in.height); cairo_clip(cr);
		for (int k = 0; k < o->nl; k++) { const double *l = o->L[k]; double dx = l[2] - l[0], dy = l[3] - l[1], a = l[4] * br; if (hypot(dx, dy) < .01 || a <= 0) continue;
			for (int j = 0; j < 2; j++) { double w = (j ? 1.4 : 4) * z, h = w / 2; if (j) cairo_set_source_rgba(cr, q[0], q[1], q[2], a); else cairo_set_source_rgba(cr, g[0], g[1], g[2], .35 * a);
				if (fabs(dx) < .01 || fabs(dy) < .01) { cairo_rectangle(cr, fmin(l[0], l[2]) - h, fmin(l[1], l[3]) - h, fabs(dx) + w, fabs(dy) + w); cairo_fill(cr); }
				else { cairo_set_line_cap(cr, CAIRO_LINE_CAP_SQUARE); cairo_set_line_width(cr, w); cairo_move_to(cr, l[0], l[1]); cairo_line_to(cr, l[2], l[3]); cairo_stroke(cr); } } }
		for (int k = 0; k < o->np; k++) { const double *p = o->P[k]; double R = 13 * p[2] * z, r = p[3] > 0 ? p[3] : 0, c[3] = { g[0] + (1 - g[0]) * r, g[1] + (70 / 255.0 - g[1]) * r, g[2] + (80 / 255.0 - g[2]) * r }; if (p[2] <= 0) continue;
			cairo_pattern_t *t = cairo_pattern_create_radial(p[0], p[1], 0, p[0], p[1], R); const double st[3][2] = {{0, .95}, {.25, .55}, {1, 0}}; for (int j = 0; j < 3; j++) cairo_pattern_add_color_stop_rgba(t, st[j][0], c[0], c[1], c[2], st[j][1] * br);
			cairo_set_source(cr, t); cairo_arc(cr, p[0], p[1], R, 0, 2 * M_PI); cairo_fill(cr); cairo_pattern_destroy(t); cairo_set_source_rgba(cr, 1, 1, 1, br); cairo_arc(cr, p[0], p[1], 2.4 * fmax(.4, p[2]) * z, 0, 2 * M_PI); cairo_fill(cr); }
		cairo_restore(cr); }
	cairo_destroy(cr);
}
/* the alert's ring: on top of everything, and while locked too, since who cannot hear the lock screen's sounds sees them; it is of one colour, whatever lies there */
static void nc_ring_dirt(void) { const NcRing *g = &NRG; cairo_rectangle_int_t r[4] = { { 0, 0, g->w, g->b }, { 0, g->h - g->b, g->w, g->b }, { 0, 0, g->b, g->h }, { g->w - g->b, 0, g->b, g->h } }; for (int i = 0; i < 4; i++) cairo_region_union_rectangle(DIRT, &r[i]); }
static void nc_paint_ring(void)
{
	if (!(NRO > 0)) return; const NcRing *g = &NRG; cairo_t *cr = cairo_create(BCS); nc_rects(cr, DIRT); cairo_clip(cr); cairo_rectangle(cr, 0, 0, g->w, g->h); cairo_rectangle(cr, g->b, g->b, g->w - 2 * g->b, g->h - 2 * g->b); cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD); cairo_set_source_rgba(cr, g->c[0], g->c[1], g->c[2], NRO); cairo_fill(cr); cairo_destroy(cr);
}
static double nc_ring_at(double t)   /* (1 to 0 over T, CSS's ease-out: cubic-bezier(0, 0, .58, 1)) */
{
	double a = 0, b = 1; for (int i = 0; i < 24; i++) { double m = (a + b) / 2; if (3 * (1 - m) * m * m * .58 + m * m * m < t) a = m; else b = m; } return 1 - (3 * (1 - a) * a * a + a * a * a);
}
static cairo_region_t *nc_cover(const NcWin *p)   /* (where it is seen, its shadow with it) */
{
	if (!p->map || (p->known && !p->draws)) return cairo_region_create(); cairo_region_t *g = nc_reg(p), *s = nc_shadow(p); if (s) { cairo_region_union(g, s); cairo_region_destroy(s); } return g;
}
/* the transitions as they are at the next picture's own time: what they draw, and where that is another place than before */
static void nc_step(void)
{
	NRUNS = 0; int any = NRN.n || NLIN || NRG.t0 || NRO > 0; for (NcWin *p = NBOT; p && !any; p = p->up) any = p->ghost || p->moves || p->gone || p->cut; if (!any) return;
	double now = nc_now(), us = (double)g_get_monotonic_time() + (!nc_soft() && NCLK == 1 && NIV > 0 ? (nc_refresh(now) - now) * 1e3 : 0);
	if (NRG.t0 || NRO > 0) { double t = (us - (double)NRG.t0) / (NC_RING_MS * 1e3), o = NRG.t0 && t < 1 ? nc_ring_at(fmax(t, 0)) : 0; if (o > 0) NRUNS = 1; else NRG.t0 = 0; if (o != NRO) nc_ring_dirt(); NRO = o; }
	nc_light_reg(DIRT); NLIN = 0; memcpy(NLC.glow, NRN.glow, sizeof NLC.glow); memcpy(NLC.core, NRN.core, sizeof NLC.core); NLC.br = NRN.br; NLC.z = NRN.z;
	for (int i = 0; i < NRN.n && !NLOCK; i++) { const NcRun *r = &NRN.r[i]; if (r->su != TR_LP || !r->t0) continue; double t = CLAMP((us - (double)r->t0) / (r->ms * 1e3), 0, 1); if (t >= 1) continue; NRUNS = 1; if (!(NRN.br > 0)) continue;
		tr_scene(r->su, r->kind, r->back ? 1 - t : t, &r->g, &NLI[NLIN].o); NLI[NLIN++].in = (cairo_rectangle_int_t){ r->in.x, r->in.y, MAX(r->in.w, 0), MAX(r->in.h, 0) }; }
	nc_light_reg(DIRT);
	for (NcWin *p = NBOT, *next; p; p = next) { next = p->up; const NcRun *r = NLOCK ? NULL : nc_run_of(p); int moves = 0, gone = 0, cut = 0; cairo_rectangle_int_t cr = { 0, 0, 0, 0 }; LPScene o; memset(&o, 0, sizeof o);
		if (r && !r->t0) gone = 1;
		else if (r) { double t = CLAMP((us - (double)r->t0) / (r->ms * 1e3), 0, 1); int end = t >= 1; if (r->back) t = 1 - t; tr_scene(r->su, r->kind, t, &r->g, &o); int kept = 0; for (NcWin *q = NBOT; q && nc_sizes(r); q = q->up) kept |= q->ghost && q->no == r->no;
			if (nc_sizes(r) && kept && p->ghost != !o.geo_to) gone = 1;   /* (the old size and the new one: one of the two) */
			else if (end) gone = nc_closes(r) || (r->kind == LP_MIN && !r->back);
			else if (r->su >= TR_FADE) moves = 1;
			else if ((cut = o.clip)) { int x0 = MAX((int)lround(o.cr.x), p->x), y0 = MAX((int)lround(o.cr.y), p->y), x1 = MIN((int)lround(o.cr.x + o.cr.w), p->x + p->w + 2 * p->bw), y1 = MIN((int)lround(o.cr.y + o.cr.h), p->y + p->h + 2 * p->bw); if (o.cr.w > .5 && o.cr.h > .5 && x1 > x0 && y1 > y0) cr = (cairo_rectangle_int_t){ x0, y0, x1 - x0, y1 - y0 }; }
			if (p->ghost && (end || (nc_sizes(r) && o.geo_to))) r = NULL; if (!end) NRUNS = 1; }
		if (p->ghost && !r) { cairo_region_union_rectangle(DIRT, &p->tb); nc_forget(p, 1); continue; }
		if (cut != p->cut || (cut && memcmp(&cr, &p->cr, sizeof cr))) { cairo_region_t *a = nc_cover(p); p->cut = cut; p->cr = cr; cairo_region_t *b = nc_cover(p); cairo_region_xor(a, b); cairo_region_union(DIRT, a); cairo_region_destroy(a); cairo_region_destroy(b); }   /* (only what came or went of it) */
		if (p->moves) cairo_region_union_rectangle(DIRT, &p->tb); if ((!p->moves && !p->gone && (moves || gone)) || ((p->moves || p->gone) && !moves && !gone)) { int m = p->moves; p->moves = 0; nc_dirt(p); p->moves = m; }
		p->gone = gone; p->moves = moves; if (!moves) { if (!p->ghost && p->grp && !gone) nc_ungroup(p); continue; }
		p->op = o.op; p->z = o.zoomed && o.zoom < .999 ? o.zoom : 1; p->ax = r->g.f.x + round(o.ax - r->g.f.x); p->ay = r->g.f.y + round(o.ay - r->g.f.y); if (p->op >= .999) p->op = 1;   /* (the point as whole points of the window, as the page's transform-origin) */
		const NcLook *k = &NSH.look; int m = (p->sh & 1) && !p->argb ? k->pad + k->dy : 0; double x0 = p->ax + p->z * (p->x - m - p->ax), y0 = p->ay + p->z * (p->y - m - p->ay), x1 = p->ax + p->z * (p->x + p->w + 2 * p->bw + m - p->ax), y1 = p->ay + p->z * (p->y + p->h + 2 * p->bw + m - p->ay);
		p->tb = (cairo_rectangle_int_t){ (int)floor(x0) - 1, (int)floor(y0) - 1, (int)ceil(x1) - (int)floor(x0) + 2, (int)ceil(y1) - (int)floor(y0) + 2 }; cairo_region_union_rectangle(DIRT, &p->tb); }
}
/* DIRT drawn into the back buffer: from the top window down, each gets the part it is the first to cover, and its shadow what is left around it; then those parts, from the bottom up */
static void nc_compose(void)
{
	static struct { NcWin *p; cairo_region_t *r; int sh; } *L; static int cap; int n = 0; cairo_region_t *rem = cairo_region_copy(DIRT);
	for (NcWin *p = NTOP; p && !cairo_region_is_empty(rem); p = p->down) { if (!nc_shown(p)) continue; int mv = p->moves && !NLOCK; cairo_region_t *g[2] = { mv ? nc_moved_reg(p) : nc_reg(p), NLOCK || mv ? NULL : nc_shadow(p) };
		for (int i = 0; i < 2; i++) { if (!g[i]) continue; cairo_region_intersect(g[i], rem); if (cairo_region_is_empty(g[i])) { cairo_region_destroy(g[i]); continue; }
			if (n == cap) { cap = cap ? cap * 2 : 64; L = realloc(L, (size_t)cap * sizeof *L); if (!L) _exit(CG_X_MEMORY); }
			L[n].p = p; L[n].sh = i; L[n++].r = g[i]; if (!i) { cairo_region_t *s = nc_solid(p); cairo_region_subtract(rem, s); cairo_region_destroy(s); } } }
	/* black where no window is; while locked, first of all everywhere: were a window's picture refused, what the back buffer held from before must not stay */
	cairo_region_t *blk = NLOCK ? DIRT : rem;
	if (!cairo_region_is_empty(blk)) { cairo_t *cr = cairo_create(BCS); nc_rects(cr, blk); cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_rgb(cr, 0, 0, 0); cairo_fill(cr); cairo_destroy(cr); }
	while (n--) { NcWin *p = L[n].p; if (p->moves && !NLOCK) { nc_paint_moved(p, L[n].r); cairo_region_destroy(L[n].r); continue; } if (L[n].sh) { nc_paint_shadow(p, L[n].r); cairo_region_destroy(L[n].r); continue; }
		const NcThumbs *h = nc_thumbs(p); if (h) nc_paint_thumbs(h, L[n].r);
		cairo_surface_mark_dirty(p->cs); int k = nc_side(p); if (k) { nc_paint_corners(p, k, L[n].r); cairo_region_t *c = nc_corners(p, k); cairo_region_subtract(L[n].r, c); cairo_region_destroy(c); if (cairo_region_is_empty(L[n].r)) { cairo_region_destroy(L[n].r); continue; } }
		cairo_t *cr = cairo_create(BCS); nc_rects(cr, L[n].r); cairo_clip(cr);
		cairo_set_operator(cr, p->argb ? CAIRO_OPERATOR_OVER : CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, p->cs, p->x, p->y); cairo_paint(cr); cairo_destroy(cr); cairo_region_destroy(L[n].r); }
	nc_paint_lights(); nc_paint_ring(); cairo_surface_flush(BCS); cairo_region_destroy(rem); if (cairo_surface_status(BCS)) { fprintf(stderr, "rudolf-native: compositor: %s\n", cairo_status_to_string(cairo_surface_status(BCS))); _exit(1); }
}
static void nc_wait(void) { free(p_xcb_get_input_focus_reply(C, p_xcb_get_input_focus(C), NULL)); }   /* (the X server has done everything asked so far) */
static void nc_count(void) { NPAINTS++; if (NSTAT < 0) return; for (NcWin *p = NBOT; p; p = p->up) if (p->map && p->blank) { NEMPTY++; break; }   /* (late: one pop-up for another took too long; empty: painted while a window shown had not drawn yet) */
	char b[300]; int n = snprintf(b, sizeof b, "paints %u buffers %u timer %u locked %d direct %d switches %u late %u empty %u kept %u clock %s %.2f early %.1f missed %u magnified %.1f at %d %d      \n", NPAINTS, NBUFS, NFELL, NLOCK, NDIR, NSWITCH, NLATE, NEMPTY, NKEPT, nc_soft() ? "none" : NCLK == 1 ? "refresh" : "?", NIV, NCOST * 1.5 + NC_EARLY_MS + NEXTRA, NMISS, NMG.z, NMX, NMY); if (pwrite(NSTAT, b, (size_t)n, 0) < 0) NSTAT = -1; }
/* the whole screen, now: not at the next refresh */
static void nc_whole(void) { nc_learn(); nc_step(); nc_dirt_all(); nc_collect(); nc_mag_look(); nc_compose(); cairo_region_destroy(NLEFT); NLEFT = cairo_region_create(); cairo_region_destroy(NFL); NFL = cairo_region_create(); NMSX = -1; nc_mag_paint(); nc_clean();
	if (MPIX && !NMG.z) p_xcb_copy_area(C, BACK, MPIX, NGC, 0, 0, 0, 0, (uint16_t)NW, (uint16_t)NH);   /* (the magnifier has just gone, and its last picture may still be on its way: it is this one too) */
	p_xcb_copy_area(C, NMG.z ? MPIX : BACK, NOV, NGC, 0, 0, 0, 0, (uint16_t)NW, (uint16_t)NH); nc_count(); }
static int nc_rlist(cairo_region_t *g, xcb_rectangle_t *q)   /* (up to 1024; more: the box around them) */
{
	int n = cairo_region_num_rectangles(g); cairo_rectangle_int_t c; if (n > 1024) { cairo_region_get_extents(g, &c); q[0] = (xcb_rectangle_t){ (int16_t)c.x, (int16_t)c.y, (uint16_t)c.width, (uint16_t)c.height }; return 1; }
	for (int i = 0; i < n; i++) { cairo_region_get_rectangle(g, i, &c); q[i] = (xcb_rectangle_t){ (int16_t)c.x, (int16_t)c.y, (uint16_t)c.width, (uint16_t)c.height }; } return n;
}
static void nc_put(const xcb_rectangle_t *q, int n) { for (int i = 0; i < n; i++) p_xcb_copy_area(C, NMG.z ? MPIX : BACK, NOV, NGC, q[i].x, q[i].y, q[i].x, q[i].y, q[i].width, q[i].height); }

/* ------------------------------------------------------------------ full-screen windows, drawn straight
   One that fills its monitor, with nothing over it there but small windows of the desktop's own (a toast, the volume), is given back to the X
   server: no picture of it is kept, nothing of it is copied, and it wakes nobody. The overlay is cut open over it, but for those small windows. Anything else over
   it, and the magnifier, takes it back until that has gone. ABOVE: what lies over it, all monitors */
static int nc_fits(const NcWin *p, const NcFull *f, cairo_region_t *above)
{
	cairo_rectangle_int_t m = { f->x, f->y, f->w, f->h }; if (NLOCK || NMG.z || !p || NKP.win == p->id || nc_run_of(p) || !p->map || !p->known || !p->draws || p->argb || m.width < 1 || m.height < 1 || m.x < 0 || m.y < 0 || m.x + m.width > NW || m.y + m.height > NH || nc_lit(&m)) return 0;
	cairo_region_t *g = nc_reg(p); int ok = cairo_region_contains_rectangle(g, &m) == CAIRO_REGION_OVERLAP_IN; cairo_region_destroy(g); long area = 0;
	for (const NcWin *q = p->up; q && ok; q = q->up) { if (!q->map || !q->draws) continue;
		g = nc_reg(q); cairo_region_union(above, g); cairo_region_intersect_rectangle(g, &m); int k = cairo_region_num_rectangles(g); if (!k) { cairo_region_destroy(g); continue; }
		int full = 0, own = 0; for (int i = 0; i < NFN; i++) full |= NFW[i].win == q->id && (NFW[i].x != f->x || NFW[i].y != f->y);   /* (another monitor's: its edge reaches over by a point) */
		for (int i = 0; i < NON; i++) own |= NOW[i] == q->id;
		if (own && !q->argb) for (int i = 0; i < k; i++) { cairo_rectangle_int_t c; cairo_region_get_rectangle(g, i, &c); area += (long)c.width * c.height; } else if (!full) ok = 0;
		cairo_region_destroy(g); }
	return ok && area <= (long)m.width * m.height / 4;
}
static void nc_direct(void)
{
	if (!NFN && !NVIS && !NDIR) return; nc_learn(); cairo_rectangle_int_t all = { 0, 0, NW, NH }; cairo_region_t *vis = cairo_region_create_rectangle(&all), *old; int chg = 0, n;
	for (NcWin *p = NBOT; p; p = p->up) p->want = 0;
	for (int i = 0; i < NFN; i++) { NcWin *p = nc_find(NFW[i].win); cairo_region_t *a = cairo_region_create(); if (nc_fits(p, &NFW[i], a)) { p->want = 1; cairo_region_t *h = nc_reg(p); cairo_region_subtract(h, a); cairo_region_subtract(vis, h); cairo_region_destroy(h); } cairo_region_destroy(a); }
	for (NcWin *p = NBOT; p; p = p->up) chg |= p->want != p->direct;
	old = NVIS ? NVIS : cairo_region_create_rectangle(&all); if (!chg && cairo_region_equal(old, vis)) { cairo_region_destroy(vis); if (!NVIS) cairo_region_destroy(old); return; }
	/* with the X server held: nobody sees a moment in between. A window that comes back is given its picture first (the X server takes it from the
	   screen), painted, and then covered; one that goes: the overlay opened first, so that what the X server puts there last is the window's picture */
	static xcb_rectangle_t q[1024]; p_xcb_grab_server(C);
	for (NcWin *p = NBOT; p; p = p->up) if (!p->want && p->direct) { NC_REQ(X_COMP, 1, p->id, 1); p->direct = 0; NDIR--; NSWITCH++; nc_watch(p); NNEW = 1; }
	cairo_region_t *add = cairo_region_copy(vis); if (!chg) cairo_region_subtract(add, old); cairo_region_union(DIRT, add); cairo_region_destroy(add); cairo_region_destroy(old);
	NVIS = cairo_region_equal(vis, old = cairo_region_create_rectangle(&all)) ? (cairo_region_destroy(vis), NULL) : vis; cairo_region_destroy(old); nc_learn(); nc_collect(); nc_freeze(); nc_mag_look(); nc_mag_split(); nc_compose(); nc_mag_paint();
	if (NVIS) { uint32_t r = nc_region(nc_rlist(NVIS, q), q); NC_REQ(X_FIX, 21, NOV, 0 /* the shape that is seen */, 0, r); nc_region_free(r); } else NC_REQ(X_FIX, 21, NOV, 0, 0, 0);
	for (NcWin *p = NBOT; p; p = p->up) if (p->want && !p->direct) { if (p->dmg) NC_REQ(X_DMG, 2, p->dmg); p->dmg = 0; p->hurt = 0; nc_let_go(p); NC_REQ(X_COMP, 3, p->id, 1); p->direct = 1; NDIR++; NSWITCH++; }
	n = nc_rlist(DIRT, q); nc_put(q, n); nc_clean(); p_xcb_ungrab_server(C); nc_count();
}
static int nc_by(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return x < y ? -1 : x > y; }
static void nc_frame(void)
{
	double t = nc_now(); nc_learn(); nc_step(); nc_collect(); nc_freeze(); nc_mag_look(); nc_mag_split(); if (cairo_region_is_empty(DIRT) && !(NMG.z && (NMX != NMSX || NMY != NMSY))) return;
	nc_compose(); nc_mag_paint(); static xcb_rectangle_t q[1024]; int n = nc_rlist(DIRT, q); nc_clean();
	NPLAN = 0; NLOOK = 0;
	if (!nc_soft()) { if (NCLK == 1 && NIV > 0) { double v = nc_refresh(t); if (v - t > NCOST + 1) NPLAN = v; } uint32_t u = nc_region(n, q), b[17] = { NOV, NMG.z ? MPIX : BACK, ++NSERIAL, 0, u, 0, 0, 0, 0, 2 /* copied, never this very buffer put on the screen: it is drawn into again */ };   /* (then the refresh: the next one) */
		nc_req(&X_PRE, 1, 0, 0, b, sizeof b); nc_region_free(u); NPEND = 1; NPMAG = NMG.z > 0; }
	else { nc_put(q, n); NROOM -= 1; }
	NSENT = t; nc_count(); cg_painted();
	if (NPAINTS % 8 == 0 && !NRUNS) { nc_wait(); NTOOK[NTN++] = nc_now() - t; NCOST = fmax(NCOST * .9, fmin(NTOOK[NTN - 1], NC_SLOW_MS)); if (NTN == NC_SLOW_N) { NTN = 0; qsort(NTOOK, NC_SLOW_N, sizeof *NTOOK, nc_by);
		if (NTOOK[NC_SLOW_N / 2] > NC_SLOW_MS && !NMG.z) { fprintf(stderr, "rudolf-native: compositor: a paint takes %.0f ms\n", NTOOK[NC_SLOW_N / 2]); _exit(CG_X_SLOW); } } }
}
/* which windows have a shadow and round corners, and how they look, when that is another */
static void nc_shades(const NcShades *n)
{
	if (!memcmp(n, &NSH, sizeof *n)) return; nc_runs_look(); int look = memcmp(&n->look, &NSH.look, sizeof n->look) || memcmp(n->mon, NSH.mon, sizeof n->mon); if (look) { nc_dirt_all(); nc_look(); }
	for (NcWin *p = NBOT; p; p = p->up) p->rq[1] = (unsigned)p->sh;
	for (NcWin *p = NBOT; p; p = p->up) { const NcRun *r = p->ghost ? NULL : nc_run_of(p); if (p->ghost || (r && r->t0 && nc_closes(r))) continue;   /* (one that closes: no window of the desktop's any more, and seen as it was) */ int f = 0; for (int i = 0; i < n->n && !f; i++) if (n->win[i] == p->id) f = n->f[i]; if (f != p->sh) { nc_dirt(p); p->rq[1] = (unsigned)f; } }
	NSH = *n; for (NcWin *p = NBOT; p; p = p->up) if (!p->ghost && p->rq[1] != (unsigned)p->sh) { p->sh = (int)p->rq[1]; p->gok = 0; nc_kind(p); nc_dirt(p); }
}
/* the overview or a preview came, went or is another: what it covers is painted anew. With neither, nothing is kept for them */
static void nc_thumbs_new(const NcThumbs *n)
{
	int any = 0; for (int k = 0; k < NC_THS; k++) { if (memcmp(&n[k], &NTH[k], sizeof *n)) { uint32_t w[2] = { NTH[k].win, n[k].win }; NTH[k] = n[k]; for (int i = 0; i < 2; i++) { NcWin *p = w[i] ? nc_find(w[i]) : NULL; if (p) nc_dirt(p); } } any |= NTH[k].n; }
	if (!any) for (int i = 0; i < 4; i++) { if (NHALF[i].s) cairo_surface_destroy(NHALF[i].s); NHALF[i].s = NULL; NHALF[i].w = NHALF[i].h = 0; }
}
static void nc_mag_new(NcMag m)
{
	if (!(m.z > 1 && m.z <= 16) || m.in.x < 0 || m.in.y < 0 || m.in.w < 1 || m.in.h < 1 || m.in.x > NW - m.in.w || m.in.y > NH - m.in.h) memset(&m, 0, sizeof m); if (!memcmp(&m, &NMG, sizeof m)) return;
	int was = NMG.z > 0; NMG = m; if (!was) { NMOVE = 1; NMSX = -1; } else if (!m.z) { if (!NMOVE) nc_follow(0); NMOVE = 0; } NMSX = -1; cairo_region_destroy(NLEFT); NLEFT = cairo_region_create(); nc_dirt_all(); NTN = 0; if (!m.z && !NPEND) nc_mag_gone();
}
/* what the desktop has said since the last look: 1 when it locked or unlocked, or the list is another. Before every paint */
static int64_t NRSAID;
static int nc_said(void)
{
	nc_runs_look(); unsigned s = atomic_load(&NC->seq); if (s == NSEEN) return 0; int lk = NLOCK, n = 0, nf = 0, no = 0; uint32_t w[NC_LIST], o[NC_OVER]; NcFull f[NC_FULL]; static NcShades sh; static NcThumbs th[NC_THS]; NcMag mg; NcKeep kp = NKP; NcRing rg = NRG;
	for (int i = 0; ; i++) { s = atomic_load(&NC->seq); if (!(s & 1)) { lk = NC->locked; n = NC->n; if (n < 0 || n > NC_LIST) n = 0; memcpy(w, NC->win, sizeof w); nf = NC->nf; no = NC->no; if (nf < 0 || nf > NC_FULL) nf = 0; if (no < 0 || no > NC_OVER) no = 0; memcpy(f, NC->full, sizeof f); memcpy(o, NC->over, sizeof o); sh = NC->sh; if (sh.n < 0 || sh.n > NC_SHADES) sh.n = 0; memcpy(th, NC->th, sizeof th); mg = NC->mag; kp = NC->kp; rg = NC->ring; for (int k = 0; k < NC_THS; k++) if (th[k].n < 0 || th[k].n > NC_THUMBS) th[k].n = 0; atomic_thread_fence(memory_order_acquire); if (atomic_load(&NC->seq) == s) break; }
		if (i > 200) { lk = 1; n = nf = no = 0; usleep(1000); break; } sched_yield(); }   /* (being written: a moment. The desktop stopped in the middle of it: nothing is shown, until it says more) */
	int was = NLOCK; NLOCK = lk != 0; NLN = n; memcpy(NLW, w, sizeof w); NFN = nf; NON = no; memcpy(NFW, f, sizeof f); memcpy(NOW, o, sizeof o); if (!(s & 1)) { NSEEN = s; nc_shades(&sh); nc_thumbs_new(th); nc_mag_new(mg);
		if (rg.t0 != NRSAID) { NRSAID = rg.t0; if (NRO > 0) nc_ring_dirt(); NRG = rg; if (rg.w < 1 || rg.h < 1 || rg.b < 1 || rg.b > 200 || rg.w > NW || rg.h > NH) NRG.t0 = 0; NRUNS = 1; }
		if (kp.win && kp.no != NKP.no) { NKP = kp; NKPT = nc_now(); NKNEW = 1; NKON = 0; } else if (!kp.win && NKP.win) { NKP.win = 0; NKEPT += (unsigned)NKON; NKON = NKNEW = 0; NKDONE = 1; } }
	if (NLOCK) { NKP.win = 0; NKON = NKNEW = NHLATE = 0; }
	if (was || NLOCK) { NNEW = 1; nc_dirt_all(); NTN = 0; } return was || NLOCK;
}
/* the desktop is changing one pop-up for another: how long that may still take, in ms; 0: it is not, or it takes too long. Never while locked */
static int nc_held(void)
{
	static long long out; long long h = atomic_load(&NC->hold), t = (long long)nc_now() - h; int l = NHLATE; NHLATE = 0; if (NLOCK || !h || t < 0 || t >= NC_LATE_MS) { if (!cairo_region_is_empty(NHR)) { cairo_region_destroy(NHR); NHR = cairo_region_create(); } return 0; }
	if (t < NC_HOLD_MS) { NHLATE = l; return NC_HOLD_MS - (int)t; } NHLATE = 1; if (h != out) { out = h; NLATE++; } return 0;   /* (from here on only where they are: nc_freeze) */
}
static int64_t nc_slept(void) { struct timespec a, b; clock_gettime(CLOCK_BOOTTIME, &a); clock_gettime(CLOCK_MONOTONIC, &b); return (a.tv_sec - b.tv_sec) * 1000LL + (a.tv_nsec - b.tv_nsec) / 1000000; }
static int comp_body(void)
{
	if (nc_load()) return CG_X_REFUSED;
	{ const char *f = getenv("RUDOLF_NATIVE_STATE"); char b[600]; if (f && (size_t)snprintf(b, sizeof b, "%s.comp", f) < sizeof b) NSTAT = open(b, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600); }
	 C = p_xcb_connect(NULL, NULL); if (p_xcb_connection_has_error(C)) return CG_X_REFUSED;
	CSC = p_xcb_setup_roots_iterator(p_xcb_get_setup(C)).data;   /* (this desktop's X servers have one screen) */ CROOT = CSC->root; NW = CSC->width_in_pixels; NH = CSC->height_in_pixels;
	/* a big screen with little memory: five windows as large as it, and the back buffer, over 120 MB on less than 6 GB */
	struct sysinfo m; if (!sysinfo(&m) && (double)m.totalram * m.mem_unit < 6e9 && 24.0 * NW * NH > 120e6) { fprintf(stderr, "rudolf-native: compositor: a %dx%d screen needs too much of this computer's memory\n", NW, NH); return CG_X_REFUSED; }
	const xcb_query_extension_reply_t *x; uint32_t *r; xcb_extension_t *const need[] = { &X_COMP, &X_DMG, &X_FIX, &X_SHP, &X_PRE, &X_INP }; const uint32_t ver[6][2] = {{0, 4}, {1, 1}, {5, 0}, {0, 0}, {1, 0}, {2 | 2 << 16, 0}};
	for (int i = 0; i < 6; i++) { x = p_xcb_get_extension_data(C, need[i]); if (!x || !x->present) { if (i == 4) continue; fprintf(stderr, "rudolf-native: compositor: the X server has no %s\n", need[i]->name); return CG_X_REFUSED; }
		if (i == 1) EV_DMG = x->first_event; if (i == 3) EV_SHP = x->first_event; if (i == 4) { OP_PRE = x->major_opcode; NHAVE_PRE = 1; } if (i == 5) OP_INP = x->major_opcode;
		r = nc_reply(nc_req(need[i], i == 5 ? 47 : 0, 1, 0, ver[i], i == 3 ? 0 : i == 5 ? 4 : 8)); int old = !r || (i == 5 && (r[2] & 0xffff) < 2) || (i == 0 && !r[2] && r[3] < 3) || (i == 2 && r[2] < 2); free(r); if (old) return CG_X_REFUSED; }
	xcb_intern_atom_reply_t *a = p_xcb_intern_atom_reply(C, p_xcb_intern_atom(C, 0, 13, "_NET_WM_CM_S0"), NULL);
	xcb_get_selection_owner_reply_t *so = a ? p_xcb_get_selection_owner_reply(C, p_xcb_get_selection_owner(C, a->atom), NULL) : NULL; int other = so && so->owner; free(a); free(so);
	if (other) { fprintf(stderr, "rudolf-native: compositor: another one is running\n"); return CG_X_REFUSED; }
	nc_solid_format(); DIRT = cairo_region_create(); NLEFT = cairo_region_create(); NHR = cairo_region_create(); NFL = cairo_region_create(); if (nc_back()) return CG_X_REFUSED;
	NGC = p_xcb_generate_id(C); p_xcb_create_gc(C, NGC, BACK, 0, NULL); uint32_t ev = XCB_EVENT_MASK_SUBSTRUCTURE_NOTIFY | XCB_EVENT_MASK_STRUCTURE_NOTIFY;
	/* the screen taken with the X server held: nobody sees a moment without a picture */
	cg_take(); nc_wait(); nc_said(); p_xcb_grab_server(C); int bad = 0; nc_void_err(nc_req(&X_COMP, 2, 0, XCB_REQUEST_CHECKED, (const uint32_t[]){ CROOT, 1 /* by hand: the X server draws them nowhere */ }, 8), &bad); if (bad) return CG_X_REFUSED;
	p_xcb_change_window_attributes(C, CROOT, XCB_CW_EVENT_MASK, &ev); if (!(r = nc_reply(NC_ASK(X_COMP, 7, CROOT)))) return 1; NOV = r[2]; free(r);
	uint32_t z = nc_region(0, NULL); NC_REQ(X_FIX, 21, NOV, 2 /* the shape that takes the pointer: nothing */, 0, z); nc_region_free(z);
	if (NHAVE_PRE) NC_REQ(X_PRE, 3, p_xcb_generate_id(C), NOV, 2 /* tell when it is on the screen */);
	xcb_get_geometry_reply_t *g = p_xcb_get_geometry_reply(C, p_xcb_get_geometry(C, CROOT), NULL); if (g && (g->width != NW || g->height != NH)) { NW = g->width; NH = g->height; if (nc_back()) return CG_X_REFUSED; } free(g);
	xcb_query_tree_reply_t *q = p_xcb_query_tree_reply(C, p_xcb_query_tree(C, CROOT), NULL); if (!q) return 1; xcb_window_t *k = p_xcb_query_tree_children(q); int nk = p_xcb_query_tree_children_length(q);
	for (int i = 0; i < nk; i++) { NcWin *p = nc_new(k[i]); if (p) { p->rq[0] = p_xcb_get_window_attributes(C, p->id).sequence; p->rq[1] = p_xcb_get_geometry(C, p->id).sequence; } } free(q);
	for (NcWin *p = NBOT; p; p = p->up) { xcb_get_window_attributes_reply_t *w = p_xcb_get_window_attributes_reply(C, (xcb_get_window_attributes_cookie_t){ p->rq[0] }, NULL); xcb_get_geometry_reply_t *h = p_xcb_get_geometry_reply(C, (xcb_get_geometry_cookie_t){ p->rq[1] }, NULL);
		if (w && h) { p->x = h->x; p->y = h->y; p->w = h->width; p->h = h->height; p->bw = h->border_width; p->map = w->map_state != XCB_MAP_STATE_UNMAPPED; } free(w); free(h); }
	NNEW = 1; nc_whole(); p_xcb_ungrab_server(C); nc_wait(); cg_painted(); atomic_store(&NC->ack, NSEEN); comp_wake(NC_ACK);
	int64_t slept = nc_slept(); unsigned turns = atomic_load(&NC->turns);
	for (;;) {
		xcb_generic_event_t *e; while ((e = p_xcb_poll_for_event(C))) { nc_event(e); free(e); }
		if (p_xcb_connection_has_error(C)) return 1;
		if (!BCS && nc_back()) return CG_X_MEMORY;
		int64_t s = nc_slept(); if (s - slept > 1000 || slept - s > 1000) { slept = s; nc_dirt_all(); NTN = 0; NTICKT = NASKT = -1e9; NTIMER = 0; NPEND = 0; }   /* (the computer slept: not every driver keeps the screen) */
		/* the lock first, and at once: whatever waits for a refresh shows the locked picture too then, as it is taken from the same buffer */
		int lk = nc_said(), held = nc_held(); unsigned k = atomic_load(&NC->turns);
		/* (one pop-up has been changed for another: what the X server has said of it may still be on its way, and is waited for, or the old one would be gone and the new one not known to have drawn) */
		if (k != turns && !lk) { turns = k; nc_wait(); continue; }
		if (NRNEW && !lk) { NRNEW = 0; NRUNS = 1; nc_wait(); continue; }   /* (a transition began or is over: likewise, a minimized window would be seen once more) */
		if (NKDONE && !lk) { NKDONE = 0; nc_wait(); continue; }   /* (the program has drawn: likewise) */
		if (NKON && nc_now() - NKPT > NC_SIZE_MS + 100) NKON = 0;   /* (the desktop, held up, has not said that its time is over) */
		if (!held || NKNEW) nc_direct();   /* (a full-screen window drawn straight: the overlay over it again before the lock's picture) */
		if (lk) { nc_whole(); nc_wait(); cg_painted(); atomic_store(&NC->ack, NSEEN); comp_wake(NC_ACK); continue; }
		if (NKNEW) { NKNEW = 0; NKON = 1; nc_wait(); atomic_store(&NC->ack, NSEEN); comp_wake(NC_ACK); }   /* (taken back, and its picture is in the back buffer: from here on its monitor stays as it is) */
		double now = nc_now(), fz = NKON ? NKPT + NC_SIZE_MS + 101 - now : -1; if (NHLATE) { double h = (double)atomic_load(&NC->hold) + NC_LATE_MS + 1 - now; if (fz < 0 || h < fz) fz = h; }
		if (!NKON && !NHLATE && !cairo_region_is_empty(NFL)) nc_freeze();   /* (over: what changed there is due) */
		if (NPEND && now - NSENT > 500) { NPEND = 0; NTIMER = 1; NFELL++; NTICKT = NASKT = -1e9; }   /* (Present says nothing: by the clock, until it does) */
		int due = NNEW || NMOVE || NRUNS || !cairo_region_is_empty(DIRT); for (NcWin *p = NBOT; p && !due; p = p->up) due = p->hurt;
		double wait = -1; if (!due) NLOOK = 0;
		if (due && !NPEND && !held) {
			/* (looked at first, once: what cannot be seen, a video behind a window, is not waited for) */
			if (!NLOOK && nc_when(now) > now) { NLOOK = 1; nc_learn(); nc_collect(); nc_freeze(); nc_mag_split(); if (cairo_region_is_empty(DIRT) && !NMOVE && !NRUNS) NLOOK = due = 0; }
			if (due && !nc_soft() && nc_ask(now)) { nc_wait(); continue; }
			if (due && (wait = nc_when(now) - now) <= 0) { unsigned was = NPAINTS; nc_frame(); due = 0; wait = -1; if (nc_soft() && NPAINTS != was) nc_ask(now);
				if (NRUNS && NPAINTS == was) wait = NIV > 0 ? NIV : NC_CLOCK_MS; } }   /* (a transition with nothing to draw at this very moment, its lines standing still: no picture's event comes, so it is looked at again a refresh later) */
		p_xcb_flush(C); if ((e = p_xcb_poll_for_queued_event(C))) { nc_event(e); free(e); continue; }
		if (NPEND) wait = fmax(500 - (nc_now() - NSENT), 0) + 1; if (held && (wait < 0 || wait > held)) wait = held; if (fz >= 0 && (wait < 0 || wait > fz)) wait = fz;
		struct timespec tw = { (time_t)(wait / 1000), (long)(fmod(fmax(wait, 0), 1000) * 1e6) };
		struct pollfd f[2] = {{ p_xcb_get_file_descriptor(C), POLLIN, 0 }, { NC_WAKE, POLLIN, 0 }}; cg_sleep(due); ppoll(f, 2, wait < 0 ? NULL : &tw, NULL); cg_woke(); if (f[1].revents) { uint64_t v; if (read(NC_WAKE, &v, sizeof v) < 0) {} }
	}
}
#endif
