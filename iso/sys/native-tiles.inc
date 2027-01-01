/*
 * native-tiles.inc - 1.6.5 (docs/plan-1.6.5.md Part 24; the owner's handwritten notes, 2026-12-30), the native desktop's half of it: every
 * workspace's preview at once (item 1), as the page's (desktop/ws163.js, wsAllOpen). Included by rudolf-native.c after the single preview
 * (ws_prev_*), whose picture of a workspace it uses.
 *
 * Super+Shift+W: a tap opens them until the next tap; held for longer than 0.4 s, they close when the keys are let go. One for each open
 * workspace, in the buttons' order, with its number, in a row beside the taskbar (a column with it at a side), 6 px apart, as near their
 * buttons as fits; on a small screen all smaller together. With several monitors each taskbar shows them for itself. A click shows the
 * workspace (they stay), a right-click or the menu key gives its menu, windows, taskbar buttons and icons are dropped on them as on the
 * buttons; the arrows go from one to the next, Enter shows it, Escape closes them all, wherever the keyboard is.
 *
 * They lie over the programs' windows and under all else of the desktop's own (wsa_restack), and never over the lock screen: they are taken
 * away before it is shown (lock_ends), and nothing here shows them while lock_on(). The same for the screen saver and the Power dialog; over a
 * full-screen window the keys do nothing. The keyboard is theirs only until something else is clicked: it is given to them, never grabbed.
 *
 * What it costs: a workspace's picture is kept, and made again only when something in it changed (wsa_sig). Of the workspace shown, whose
 * windows draw when they like, it is made every 1.5 s, as the single preview's; with the compositor not at all: that one paints the windows
 * straight from the programs' own pictures, behind a hole for each (comp_thumbs). GPL-2.0-or-later.
 */
#define WSA_HOLD 400
#define WSA_MAX (3 * WS_MAX)
/* a preview: workspace N on taskbar K, its box in the page's units, its picture, and what the picture was made of */
typedef struct { int n, k; double X, Y, W, H, PW, PH; cairo_surface_t *pic; int px, py; char *sig; } WsaC;
/* a taskbar's: one window for all of them and their shadows; live: the compositor paints the shown windows' pictures */
typedef struct { GtkWidget *win, *area; int x, y, w, h, live; GdkPixbuf *bg; } WsaR;
static struct { WsaC c[WSA_MAX]; int nc, foc, has, kbd, hov, hin, hik, held, drawn; Time t0; KeyCode hold; guint held_t; gint64 m0, m1; WsaR r[3]; guint tiv, soon, tick; gint64 behind; GPtrArray *wins, *under[3]; Window ret; } WSA = { .foc = -1, .hov = -1 };
static Time WSA_KT; static KeyCode WSA_KC;   /* (the key pressed last, and when) */

static int wsa_full(void) { for (GList *l = CLIENTS; l; l = l->next) { Client *c = l->data; if (c->full && !c->off && !c->min && !c->hidden) return 1; } return 0; }
static int wsa_modal(void) { for (GList *l = WINS; l; l = l->next) { AppWin *a = l->data; if (a->modal && !a->hidden && !a->closing) return 1; } return 0; }
/* never over the lock screen, the sign-in screen, the screen saver or the Power dialog; not over a full-screen window */
static int wsa_may(void) { return WM_OK && USER_ID[0] && !lock_on() && !SAV_ON && !(PWR && gtk_widget_get_visible(PWR)) && !wsa_full(); }
static int wsa_wins(int n) { int k = 0; for (GList *l = CLIENTS; l; l = l->next) { Client *c = l->data; k += c->ws && !c->trans && !c->hidden && ws_of(c) == n; } return k; }
static void wsa_label(int n, char *o, size_t z)
{
	int w = wsa_wins(n); char c[24]; snprintf(c, sizeof c, "%d window%s", w, w == 1 ? "" : "s"); snprintf(o, z, "Workspace %d, %s%s%s", n, w ? c : "no windows", WS_SUS[n] ? ", suspended" : "", ws_ispri(n) ? ", priority" : "");
}
static GtkWidget *wsa_area(void) { return WSA.r[WSA_TIP - 1].area; }
static int wsa_on(const WsaC *c) { return (NMON > 1 ? MON[c->k].ws : WSC) == c->n; }

/* ---- where (wsAllPlace): O gets them, in the page's units. How many */
static int wsa_lay(WsaC *o)
{
	int m = 0, side = tb_side(), col = side != 0, top = !strcmp(S.tb, "top"); double g = 6;
	for (int k = 0; k < (NMON > 1 ? NMON : 1); k++) { int b[4], n0 = m, j, at = 0; if (!ws_bar_rect(k, b)) continue; double ratio = 0, mid = 0;
		int mx = 0, my = 0, mw = SW, mh = SH; if (k) { mx = MON[k].x - MON[0].x; my = MON[k].y - MON[0].y; mw = MON[k].w; mh = MON[k].h; }
		double vx = mx / Z, vy = my / Z, vw = mw / Z, vh = mh / Z, dw, dh, r[4];
		for (int n = 1; n <= NWS; n++) { if (!ws_isopen(n)) continue; memset(&o[m], 0, sizeof *o); o[m].n = n; o[m++].k = k; ws_desk(n, &j, &dw, &dh); ratio = fmax(ratio, dh / fmax(1, dw)); if (ws_btn_rect(k, n, r)) { mid += col ? r[1] + r[3] / 2 : r[0] + r[2] / 2; at++; } }
		int c = m - n0; if (!c) continue; mid = at ? mid / at / Z : col ? vy + vh / 2 : vx + vw / 2;
		double PW = fmax(40, fmin(200, floor(col ? ((vh - 8 - (c - 1) * g) / c - 10) / ratio - 1 : (vw - 8 - (c - 1) * g) / c - 10))), all = (c - 1) * g;
		for (int i = n0; i < m; i++) { ws_desk(o[i].n, &j, &dw, &dh); o[i].PW = PW; o[i].PH = round(dh * PW / fmax(1, dw)); o[i].W = PW + 10; o[i].H = o[i].PH + 10; all += col ? o[i].H : o[i].W; }
		double lo = (col ? vy : vx) + 4, hi = (col ? vy + vh : vx + vw) - 4 - all, p = round(fmax(lo, fmin(hi, mid - all / 2)));
		for (int i = n0; i < m; i++) { WsaC *q = &o[i]; q->X = round(side == 1 ? (b[0] + b[2]) / Z + g : side == 2 ? b[0] / Z - g - q->W : p); q->Y = round(col ? p : top ? (b[1] + b[3]) / Z + g : b[1] / Z - g - q->H); p += (col ? q->H : q->W) + g; } }
	return m;
}
/* taskbar K's window: its previews and their shadows, on its monitor, off the taskbar (whose buttons stay its own) */
static int wsa_box(int k, int o[4])
{
	double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; int b[4]; if (!ws_bar_rect(k, b)) return 0;
	for (int i = 0; i < WSA.nc; i++) { const WsaC *c = &WSA.c[i]; if (c->k != k) continue; x0 = fmin(x0, c->X); y0 = fmin(y0, c->Y); x1 = fmax(x1, c->X + c->W); y1 = fmax(y1, c->Y + c->H); }
	if (x1 < x0) return 0; int mx = 0, my = 0, mw = SW, mh = SH; if (k) { mx = MON[k].x - MON[0].x; my = MON[k].y - MON[0].y; mw = MON[k].w; mh = MON[k].h; }
	int a = (int)fmax(mx, floor((x0 - 30) * Z)), c = (int)fmax(my, floor((y0 - 30) * Z)), d = (int)fmin(mx + mw, ceil((x1 + 30) * Z)), e = (int)fmin(my + mh, ceil((y1 + 50) * Z)), side = tb_side();
	if (side == 1) a = MAX(a, b[0] + b[2]); else if (side == 2) d = MIN(d, b[0]); else if (!strcmp(S.tb, "top")) c = MAX(c, b[1] + b[3]); else e = MIN(e, b[1]);
	o[0] = a; o[1] = c; o[2] = MAX(1, d - a); o[3] = MAX(1, e - c); return 1;
}
static int wsa_at(int rx, int ry, int *k)
{
	for (int i = 0; WSA_ON && i < WSA.nc; i++) { const WsaC *c = &WSA.c[i]; if (rx >= c->X * Z && rx < (c->X + c->W) * Z && ry >= c->Y * Z && ry < (c->Y + c->H) * Z) { if (k) *k = c->k; return i + 1; } }
	return 0;
}
static int wsa_n_at(int rx, int ry, int *k) { int i = wsa_at(rx, ry, k); return i ? WSA.c[i - 1].n : 0; }

/* ---- their pictures */
static void wsa_queue(int i)   /* (one, with the ring around it) */
{
	if (i < 0 || i >= WSA.nc) return; const WsaC *c = &WSA.c[i]; const WsaR *r = &WSA.r[c->k]; if (!r->area) return; int x = (int)floor((c->X - 6) * Z) - r->x, y = (int)floor((c->Y - 6) * Z) - r->y;
	gtk_widget_queue_draw_area(r->area, x, y, (int)ceil((c->W + 12) * Z) + 2, (int)ceil((c->H + 12) * Z) + 2);
}
/* its shadow (0 8px 24px #0008), made once for a size */
static void wsa_shadow(cairo_t *cr, const WsaC *c)
{
	static cairo_surface_t *m; static int mw, mh; static double mz; int p = (int)ceil(38 * Z), w = (int)ceil(c->W * Z) + 2 * p, h = (int)ceil(c->H * Z) + 2 * p;
	if (!m || mw != w || mh != h || mz != Z) { if (m) cairo_surface_destroy(m); mw = w; mh = h; mz = Z; m = cairo_image_surface_create(CAIRO_FORMAT_A8, w, h); cairo_t *t = cairo_create(m); rrect(t, p, p, c->W * Z, c->H * Z, 8 * Z); cairo_set_source_rgba(t, 0, 0, 0, 1); cairo_fill(t); cairo_destroy(t); a8_blur(m, 6 * Z); }   /* (a8_blur blurs twice as far as the sigma it is given) */
	cairo_save(cr); cairo_rectangle(cr, c->X - 60, c->Y - 60, c->W + 120, c->H + 120); rrect(cr, c->X, c->Y, c->W, c->H, 8); cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD); cairo_clip(cr);
	cairo_scale(cr, 1 / Z, 1 / Z); cairo_set_source_rgba(cr, 0, 0, 0, 136 / 255.0); cairo_mask_surface(cr, m, round(c->X * Z) - p, round((c->Y + 8) * Z) - p); cairo_restore(cr);
}
static void wsa_ring(cairo_t *cr, const WsaC *c, double in, double out, RGBA q)
{
	cairo_save(cr); rrect(cr, c->X - out, c->Y - out, c->W + 2 * out, c->H + 2 * out, 8 + out); rrect(cr, c->X - in, c->Y - in, c->W + 2 * in, c->H + 2 * in, 8 + in); cairo_set_fill_rule(cr, CAIRO_FILL_RULE_EVEN_ODD); srca(cr, q); cairo_fill(cr); cairo_restore(cr);
}
/* one after the other, as the page has them: each one's shadow falls on those before it */
static gboolean wsa_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	int k = GPOINTER_TO_INT(d); WsaR *r = &WSA.r[k]; if (!WSA_ON) return TRUE; Window me = xid_of(gtk_widget_get_toplevel(w)); double q[4];
	/* (without the compositor: what is behind them as it is now, from the windows' own pictures, as behind a notification) */
	int see = pop_see(r->win), behind = !see && WSA.under[k] && comp_behind(cr, me, r->x, r->y, r->w, r->h, WSA.under[k]); if (!see && !behind && r->bg) { gdk_cairo_set_source_pixbuf(cr, r->bg, 0, 0); cairo_paint(cr); }
	cairo_save(cr); cairo_translate(cr, -r->x, -r->y); cairo_scale(cr, Z, Z); cairo_clip_extents(cr, q, q + 1, q + 2, q + 3);
	for (int i = 0; i < WSA.nc; i++) { const WsaC *c = &WSA.c[i]; if (c->k != k || c->X - 40 > q[2] || c->X + c->W + 40 < q[0]|| c->Y - 40 > q[3] || c->Y + c->H + 50 < q[1]) continue;
		int hi = WSA.hin == c->n && WSA.hik == k, foc = WSA.has && WSA.foc == i, pri = ws_ispri(c->n); char t[4]; snprintf(t, sizeof t, "%d", c->n); Box b; wsa_shadow(cr, c);
		if (hi || foc) { double o = foc && WSA.kbd ? 2 : 0; wsa_ring(cr, c, 0, 5, cx("#ffffff", 1)); wsa_ring(cr, c, o, o + 3, ca(accent(), 1)); }   /* (reached with the keys: 2 px off it, the page's :focus-visible) */ else if (WSA.hov == i) wsa_ring(cr, c, 0, 2, cx("#ffffff", 179 / 255.0));
		memset(&b, 0, sizeof b); b.bg = cx("#111827", 242 / 255.0); b.bw = pri ? 3 : 1; b.bc = pri ? cx(ws_pri_hex(), 1) : cx("#475569", 1); b.rad = 8; box_paint(cr, c->X, c->Y, c->W, c->H, &b);
		if (c->pic) { cairo_save(cr); cairo_scale(cr, 1 / Z, 1 / Z); cairo_rectangle(cr, c->px, c->py, cairo_image_surface_get_width(c->pic), cairo_image_surface_get_height(c->pic)); cairo_clip(cr);
			cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, c->pic, c->px, c->py); cairo_paint(cr); cairo_restore(cr); }   /* (its holes with it) */
		double tw = css_width(cr, t, SYSUI, 700, 12), bw = fmax(20, tw + 12), bx = c->X + b.bw + 8, by = c->Y + b.bw + 8;
		memset(&b, 0, sizeof b); b.bg = wsa_on(c) ? ca(accent(), 1) : cx("#111827", 1); b.bw = 1; b.bc = cx("#ffffff", 179 / 255.0); b.rad = 10; box_paint(cr, bx, by, bw, 20, &b); css_text(cr, t, SYSUI, 700, 12, bx + (bw - tw) / 2, by + 1, 18, cx("#ffffff", 1), 0); }
	cairo_restore(cr); if (behind) comp_behind_or_above(NULL, me, r->x, r->y, r->w, r->h, WSA.under[k], 1);
	return TRUE;
}
/* what preview C's picture is made of: the desktop's looks, the windows from the bottom up (ALL), and, where windows on the screen are drawn here, how often it has been looked at */
static char *wsa_sig(const WsaC *c, Client **all, int na)
{
	int j, shown = 0; double dw, dh; ws_desk(c->n, &j, &dw, &dh); GString *s = g_string_new(NULL); unsigned h = 5381; Settings l; memcpy(&l, &S, sizeof l); l.gen = 0; const unsigned char *p = (const unsigned char *)&l;   /* (gen goes up with anything any program saves) */
	for (size_t i = 0; i < sizeof S; i++) h = h * 33 + p[i];
	g_string_append_printf(s, "%g %g %g %g %g %d %d %p %s %u %d %d|", c->X, c->Y, c->PW, c->PH, Z, WS_SUS[c->n], WSA.r[c->k].live, (void *)(j > 0 ? MON[j].wsurf : WALL), j > 0 ? MON[j].wkey : WALL_KEY, h, is_dark(), APPS_N);
	for (int i = 0; i < na; i++) { Client *q = all[i]; if (ws_of(q) != c->n) continue; shown |= !q->off; g_string_append_printf(s, "%lx %d %d %d %d %d %d %s|", (unsigned long)q->frame, q->x, q->y, fw_of(q), fh_of(q), q->max * 4 + q->full * 2 + q->off, q->csd, q->title); if (WSA.r[c->k].live) g_string_append_c(s, comp_thumbed(2 + c->k, q->frame) ? 't' : '-'); }
	if (shown && !WSA.r[c->k].live) g_string_append_printf(s, "%u", WSA.tick);
	return g_string_free(s, FALSE);
}
static void wsa_make(WsaC *c)
{
	double x = (c->X + 5) * Z, y = (c->Y + 5) * Z; c->px = (int)floor(x); c->py = (int)floor(y); x -= c->px; y -= c->py; if (c->pic) cairo_surface_destroy(c->pic);
	c->pic = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, (int)ceil(x + c->PW * Z - .001), (int)ceil(y + c->PH * Z - .001)); cairo_t *cr = cairo_create(c->pic); srca(cr, cx("#111827", 242 / 255.0)); cairo_paint(cr);
	cairo_translate(cr, x, y); cairo_scale(cr, Z, Z); WSP_PIC = WSA.r[c->k].live ? 2 + c->k : 0; ws_prev_pic(cr, c->n, c->PW, c->PH); WSP_PIC = 0; cairo_destroy(cr); WSA.drawn++;
}
/* with the compositor: which windows' pictures it paints behind taskbar K's previews, and where */
static void wsa_thumbs(int k)
{
	NcThumb t[3 * 10]; double in[3][4]; int n = 0, nb = 0; memset(t, 0, sizeof t);
	for (int i = 0; WSA.r[k].live && i < WSA.nc && nb < 3; i++) { const WsaC *c = &WSA.c[i]; if (c->k != k || WS_SUS[c->n]) continue; int g = ws_thumbs_of(c->n, c->X, c->Y, c->PW, t + n, nb); if (!g) continue;
		in[nb][0] = Z * (c->X + 5); in[nb][1] = Z * (c->Y + 5); in[nb][2] = c->PW * Z; in[nb][3] = c->PH * Z; n += g; nb++; }
	comp_thumbs(2 + k, n ? WSA.r[k].win : NULL, 0, in, nb, n, t);
}
/* without it: the windows on the screen kept drawn whole by the X server while the previews are up, as the overview's */
static void wsa_keep(Client **all, int na)
{
	if (!xc_ok()) return; if (!WSA.wins) WSA.wins = g_ptr_array_new();
	for (int i = 0; i < na; i++) { Client *c = all[i]; int had = c->off || WSA.r[0].live; for (guint k = 0; k < WSA.wins->len && !had; k++) had = (Window)GPOINTER_TO_SIZE(g_ptr_array_index(WSA.wins, k)) == c->frame; if (!had) { comp_ref_new(c->frame); g_ptr_array_add(WSA.wins, GSIZE_TO_POINTER(c->frame)); } }
}
static int wsa_clients(Client **o, int max)   /* (as ws_prev_wins, of every workspace) */
{
	Window r, p, *k = NULL; unsigned m = 0; int n = 0; if (XQueryTree(DPY, ROOT, &r, &p, &k, &m)) for (unsigned i = 0; i < m && n < max; i++) { Client *c = client_of(k[i]); if (c && c->frame == k[i] && c->ws && !c->min && !c->hidden && c->wait != 1) o[n++] = c; }
	if (k) XFree(k); return n;
}

/* ---- showing them */
static void wsa_say(void)   /* (what a screen reader hears: the one the keyboard is on) */
{
	if (WSA.foc < 0 || WSA.foc >= WSA.nc || !WSA.has) return; char t[80]; wsa_label(WSA.c[WSA.foc].n, t, sizeof t); AtkObject *a = gtk_widget_get_accessible(WSA.r[WSA.c[WSA.foc].k].area); if (a) atk_object_set_name(a, t);
	if (!S.sr) return; for (GList *l = WINS; l; l = l->next) { AppWin *w = l->data; if (!w->view || w->closing || w->rest) continue;   /* (spoken by the page that is there, as every word of the desktop's reader is) */
		char js[160]; snprintf(js, sizeof js, "typeof announce=='function'&&announce('%s')", t); webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(w->view), js, -1, NULL, NULL, NULL, NULL, NULL); return; }
}
static void wsa_focus(int i)   /* the keyboard on preview I */
{
	if (i < 0 || i >= WSA.nc) return; int was = WSA.foc; WSA.foc = i; WSA.has = 1; wsa_queue(was); wsa_queue(i); GtkWidget *w = WSA.r[WSA.c[i].k].win; if (xid_of(w)) XSetInputFocus(DPY, xid_of(w), RevertToPointerRoot, CurrentTime); if (FOCUS) grab_clicks(FOCUS, 1);   /* (a click into the window in front gives it the keyboard again: wm_focus) */
	wsa_say(); state_write();
}
static void wsa_grab(int on)   /* Escape, wherever the keyboard is; given on to who has it when something lies over them (wsa_xkey) */
{
	static KeyCode kc; static const unsigned M[4] = { 0, LockMask, Mod2Mask, LockMask | Mod2Mask };
	if (on) kc = XKeysymToKeycode(DPY, XK_Escape); for (int m = 0; kc && m < 4; m++) { if (on) XGrabKey(DPY, kc, M[m], ROOT, False, GrabModeAsync, GrabModeSync); else XUngrabKey(DPY, kc, M[m], ROOT); } if (!on) kc = 0;
}
static void wsa_free(WsaC *c, int n) { for (int i = 0; i < n; i++) { if (c[i].pic) cairo_surface_destroy(c[i].pic); g_free(c[i].sig); c[i].pic = NULL; c[i].sig = NULL; } }
/* over the programs' windows and the overview, under the taskbar and everything else of the desktop's; a page's question lies over them */
static void wsa_restack(void)
{
	if (!WSA_ON) return; if (wsa_full()) { wsa_end(0); return; } Window r, p, *k = NULL, top = None; unsigned n = 0; int at = -1, ov = -1; if (!XQueryTree(DPY, ROOT, &r, &p, &k, &n)) return;
	for (unsigned i = 0; i < n; i++) { Client *c = client_of_frame(k[i]); int m = c && c->app && c->app->modal; if (m && at >= 0) break;
		int base = (c && !m) || k[i] == xid_of(OVWIN) || k[i] == xid_of(DESK); for (int j = 1; j < NMON && !base; j++) base = k[i] == xid_of(MON[j].wall); if (base) { top = k[i]; at = (int)i; } }
	for (int j = 0; j < 3; j++) { Window w = xid_of(WSA.r[j].win); if (!w || !top) continue; ov = -1; for (unsigned i = 0; i < n; i++) if (k[i] == w) ov = (int)i;
		int over = 0; for (int i = at + 1; i < ov; i++) { int mine = 0; for (int q = 0; q < 3; q++) mine |= k[i] == xid_of(WSA.r[q].win); XWindowAttributes a; over |= !mine && XGetWindowAttributes(DPY, k[i], &a) && a.map_state == IsViewable; }
		if (ov < at || over) XConfigureWindow(DPY, w, CWSibling | CWStackMode, &(XWindowChanges){ .sibling = top, .stack_mode = Above }); }
	if (k) XFree(k);
}
static gboolean wsa_key(GtkWidget *w, GdkEventKey *e, gpointer d); static gboolean wsa_press(GtkWidget *w, GdkEventButton *e, gpointer d); static gboolean wsa_motion(GtkWidget *w, GdkEventMotion *e, gpointer d); static gboolean wsa_leave(GtkWidget *w, GdkEventCrossing *e, gpointer d); static gboolean wsa_foc(GtkWidget *w, GdkEventFocus *e, gpointer d); static gboolean wsa_keyup(GtkWidget *w, GdkEventKey *e, gpointer d);
static void wsa_row(int k)   /* taskbar K's window, where it belongs */
{
	WsaR *r = &WSA.r[k]; int b[4]; if (!wsa_box(k, b)) { if (r->win) gtk_widget_hide(r->win); return; } int up = r->win && gtk_widget_get_visible(r->win);
	if (!r->win) { r->win = gtk_window_new(GTK_WINDOW_POPUP); gtk_window_set_title(GTK_WINDOW(r->win), "Workspace previews"); r->area = gtk_drawing_area_new(); gtk_container_add(GTK_CONTAINER(r->win), r->area);
		gtk_widget_add_events(r->area, GDK_BUTTON_PRESS_MASK | GDK_LEAVE_NOTIFY_MASK | GDK_POINTER_MOTION_MASK); gtk_widget_add_events(r->win, GDK_KEY_PRESS_MASK | GDK_KEY_RELEASE_MASK | GDK_FOCUS_CHANGE_MASK); AtkObject *a = gtk_widget_get_accessible(r->area); if (a) atk_object_set_role(a, ATK_ROLE_PUSH_BUTTON);
		g_signal_connect(r->area, "draw", G_CALLBACK(wsa_draw), GINT_TO_POINTER(k)); g_signal_connect(r->area, "button-press-event", G_CALLBACK(wsa_press), NULL); g_signal_connect(r->area, "motion-notify-event", G_CALLBACK(wsa_motion), NULL); g_signal_connect(r->area, "leave-notify-event", G_CALLBACK(wsa_leave), NULL);
		g_signal_connect(r->win, "key-press-event", G_CALLBACK(wsa_key), NULL); g_signal_connect(r->win, "key-release-event", G_CALLBACK(wsa_keyup), NULL); g_signal_connect(r->win, "focus-in-event", G_CALLBACK(wsa_foc), NULL); g_signal_connect(r->win, "focus-out-event", G_CALLBACK(wsa_foc), NULL); }
	if (up && b[0] == r->x && b[1] == r->y && b[2] == r->w && b[3] == r->h) return;
	r->x = b[0]; r->y = b[1]; r->w = b[2]; r->h = b[3];
	if (!up) { r->live = pop_live(r->win); if (r->bg) g_object_unref(r->bg); r->bg = pop_bg(r->win, 0, r->x, r->y, r->w, r->h); }
	if (!pop_see(r->win)) { if (!WSA.under[k]) WSA.under[k] = g_ptr_array_new(); if (!up) comp_behind(NULL, 0, r->x, r->y, r->w, r->h, WSA.under[k]); }   /* (redirected before they are covered) */
	gtk_widget_realize(r->win);   /* (its X window: comp_thumbs names it before it is shown) */
	gtk_widget_set_size_request(r->area, r->w, r->h); gtk_window_resize(GTK_WINDOW(r->win), r->w, r->h); gtk_window_move(GTK_WINDOW(r->win), r->x, r->y);
}
/* the previews there should be now, each made again only where something changed; FIRST: just opened */
static void wsa_sync(int first)
{
	if (!WSA_ON) return; if (!wsa_may()) { wsa_end(0); return; }
	static WsaC o[WSA_MAX]; Client *all[256]; int n = wsa_lay(o), na = wsa_clients(all, 256), fn = WSA.foc >= 0 ? WSA.c[WSA.foc].n : 0, fk = WSA.foc >= 0 ? WSA.c[WSA.foc].k : 0, moved = n != WSA.nc; if (!n) { wsa_end(0); return; }
	for (int i = 0; i < n; i++) { for (int j = 0; j < WSA.nc; j++) if (WSA.c[j].n == o[i].n && WSA.c[j].k == o[i].k) { o[i].pic = WSA.c[j].pic; o[i].sig = WSA.c[j].sig; o[i].px = WSA.c[j].px; o[i].py = WSA.c[j].py; WSA.c[j].pic = NULL; WSA.c[j].sig = NULL; moved |= WSA.c[j].X != o[i].X || WSA.c[j].Y != o[i].Y || i != j; } }
	wsa_free(WSA.c, WSA.nc); memcpy(WSA.c, o, sizeof o); WSA.nc = n; if (moved) WSA.hov = -1; int drawn = WSA.drawn;
	if (fn && moved) { int f = -1; for (int i = 0; i < n; i++) if (WSA.c[i].k == fk && (WSA.c[i].n == fn || f < 0)) f = i; WSA.foc = f < 0 ? 0 : f; }
	for (int k = 0; k < 3; k++) { wsa_row(k); WsaR *r = &WSA.r[k]; if (r->live) wsa_thumbs(k); }
	wsa_keep(all, na);
	for (int i = 0; i < n; i++) { char *s = wsa_sig(&WSA.c[i], all, na); if (WSA.c[i].pic && WSA.c[i].sig && !strcmp(s, WSA.c[i].sig)) { g_free(s); continue; } g_free(WSA.c[i].sig); WSA.c[i].sig = s; wsa_make(&WSA.c[i]); wsa_queue(i); }
	static unsigned looks; unsigned h = 0; for (int i = 0; i < n; i++) h = h * 31 + (unsigned)(wsa_on(&WSA.c[i]) + 2 * ws_ispri(WSA.c[i].n)); for (const char *c = S.accent; *c; c++) h = h * 31 + (unsigned char)*c; for (const char *c = ws_pri_hex(); *c; c++) h = h * 31 + (unsigned char)*c;
	if (first || moved || h != looks) for (int k = 0; k < 3; k++) { WsaR *r = &WSA.r[k]; int b[4]; if (!r->win || !wsa_box(k, b)) continue; gtk_widget_show_all(r->win); gdk_window_move_resize(gtk_widget_get_window(r->win), r->x, r->y, r->w, r->h);
		cairo_region_t *g = cairo_region_create(); for (int i = 0; i < n; i++) { const WsaC *c = &WSA.c[i]; if (c->k != k) continue; cairo_rectangle_int_t q = { (int)floor(c->X * Z) - r->x, (int)floor(c->Y * Z) - r->y, (int)ceil(c->W * Z), (int)ceil(c->H * Z) }; cairo_region_union_rectangle(g, &q); }
		gdk_window_input_shape_combine_region(gtk_widget_get_window(r->win), g, 0, 0); cairo_region_destroy(g); gtk_widget_queue_draw(r->area); }   /* (between them and in their shadows a click is for what is behind) */
	looks = h; if (first || moved) { wsa_restack(); if (WSA.has && !first) wsa_focus(WSA.foc); }
	if (moved || first || drawn != WSA.drawn) state_write();
}
static gboolean wsa_soon_t(gpointer d) { (void)d; WSA.soon = 0; wsa_sync(0); return G_SOURCE_REMOVE; }
static void wsa_soon(void) { if (WSA_ON && !WSA.soon) WSA.soon = g_timeout_add(30, wsa_soon_t, NULL); }
/* what is behind them has moved (a window dragged there): seen 20 times a second; with the compositor it is seen by itself */
static void wsa_behind(void)
{
	gint64 t = g_get_monotonic_time(); if (!WSA_ON || t - WSA.behind < 50000) return; WSA.behind = t; for (int k = 0; k < 3; k++) if (WSA.r[k].win && gtk_widget_get_visible(WSA.r[k].win) && !pop_see(WSA.r[k].win)) gtk_widget_queue_draw(WSA.r[k].area);
}
static gboolean wsa_tick(gpointer d)
{
	WSA.tiv = 0; if (!WSA_ON) return G_SOURCE_REMOVE; WSA.tick++; wsa_sync(0); if (!WSA_ON) return G_SOURCE_REMOVE; WSA.behind = 0; wsa_behind(); if (WSA_TIP && !d) ws_mem_start(WSP.n); WSA.tiv = g_timeout_add(1500, wsa_tick, NULL); return G_SOURCE_REMOVE;
}
static void wsa_tip(int i)   /* the memory of the one under the pointer (-1: none) */
{
	if (WSA_TIP) gtk_widget_set_tooltip_text(WSA.r[WSA_TIP - 1].area, NULL); WSA_TIP = 0; WSP.memgen++; if (i < 0) return;
	WSP.n = WSA.c[i].n; WSA_TIP = WSA.c[i].k + 1; WSP.mem[0] = 0; char t[32]; snprintf(t, sizeof t, "Workspace %d", WSP.n); gtk_widget_set_tooltip_text(WSA.r[WSA_TIP - 1].area, t); ws_mem_start(WSP.n);
}
static void wsa_open(void)
{
	if (WSA_ON || !wsa_may() || wsa_modal()) return; ws_prev_hide(); if (MENU && gtk_widget_get_visible(MENU)) menu_hide(); int rv; WSA.ret = None; XGetInputFocus(DPY, &WSA.ret, &rv);
	WSA_ON = 1; WSA.nc = 0; WSA.foc = WSA.hov = -1; WSA.hin = WSA.has = 0; WSA.kbd = 1; WSA.drawn = 0; WSA.tick++; wsa_sync(1); if (!WSA_ON) return;
	int k = NMON > 1 ? MAX(0, mon_of_ws(WSC)) : 0, f = 0; for (int i = 0; i < WSA.nc; i++) if (WSA.c[i].n == WSC && WSA.c[i].k == k) f = i;
	wsa_grab(1); XSync(DPY, False); wsa_focus(f); WSA.tiv = g_timeout_add(250, wsa_tick, GINT_TO_POINTER(1));   /* (once more when the windows have drawn what was under another) */
}
/* gone. BACK: by the keys, so the keyboard goes back to what had it */
static void wsa_end(int back)
{
	if (!WSA_ON) return; int had = WSA.has; wsa_tip(-1); WSA_ON = 0; WSA.hold = 0; if (WSA.held_t) { g_source_remove(WSA.held_t); WSA.held_t = 0; } WSA.has = 0; WSA.hin = 0; if (WSA.tiv) { g_source_remove(WSA.tiv); WSA.tiv = 0; } if (WSA.soon) { g_source_remove(WSA.soon); WSA.soon = 0; }
	wsa_grab(0); pop_swap(); for (int k = 0; k < 3; k++) { WsaR *r = &WSA.r[k]; if (r->win) gtk_widget_hide(r->win); if (r->live) { r->live = 0; comp_thumbs(2 + k, NULL, 0, NULL, 0, 0, NULL); } if (r->bg) { g_object_unref(r->bg); r->bg = NULL; } }
	XSync(DPY, False); for (int k = 0; k < 3; k++) if (WSA.under[k]) comp_release(WSA.under[k]); if (WSA.wins) comp_release(WSA.wins);
	wsa_free(WSA.c, WSA.nc); WSA.nc = 0; WSA.foc = WSA.hov = -1;
	if (had && !lock_on()) { if (FOCUS) { if (back) wm_focus(FOCUS); else { XSetInputFocus(DPY, FOCUS->w, RevertToPointerRoot, CurrentTime); grab_clicks(FOCUS, 0); } } else if (WSA.ret > PointerRoot) XSetInputFocus(DPY, WSA.ret, RevertToPointerRoot, CurrentTime); }
	state_write();
}
/* before the lock screen, the screen saver or the Power dialog: every preview, the single one too, and a tab being dragged (native-tabs.inc) */
static void wsa_gone(void) { tbd_gone(); ws_prev_hide(); ws_prev_leave(); wsa_end(0); }
/* the compositor ends, or the desktop's own magnifier comes: their windows' pictures are drawn here from now on (ws_prev_plain) */
static void wsa_plain(void)
{
	int was = 0; for (int k = 0; k < 3; k++) if (WSA.r[k].live) { was = 1; WSA.r[k].live = 0; comp_thumbs(2 + k, NULL, 0, NULL, 0, 0, NULL); } if (was) wsa_sync(0);
}
/* the one a workspace's button under the pointer, or a drag, would go to: lit */
static void wsa_hi(int n, int k) { if (!WSA_ON || (WSA.hin == n && WSA.hik == k)) return; for (int i = 0; i < WSA.nc; i++) if ((WSA.c[i].n == n && WSA.c[i].k == k) || (WSA.c[i].n == WSA.hin && WSA.c[i].k == WSA.hik)) wsa_queue(i); WSA.hin = n; WSA.hik = k; state_write(); }

/* ---- the keys */
/* a key let go: of the shortcut's, after more than 0.4 s, they close. X tells of it in one of three ways: a raw event (xi_raw), the shortcut's own grab (sc_key), or, once
   the keyboard is on the previews, a key let go there; and of a key by itself (F8, say) not always. So while it is held the keyboard is also looked at, 20 times a second;
   it was held for as long as it was last seen down (m1), not until it was looked at: where opening them took half a second, a tap of F8 was taken for a hold, and they closed at once */
static void wsa_let(int late) { if (!WSA.hold) return; WSA.hold = 0; if (WSA.held_t) { g_source_remove(WSA.held_t); WSA.held_t = 0; } if (WSA_ON && late) wsa_end(1); }
static void wsa_up(KeyCode kc, Time t) { if (WSA.hold && (kc == WSA.hold || IsModifierKey(XkbKeycodeToKeysym(DPY, kc, 0, 0)))) wsa_let(t - WSA.t0 > WSA_HOLD); }
static gboolean wsa_held(gpointer d)
{
	(void)d; char k[32]; XQueryKeymap(DPY, k); if (WSA.hold && (k[WSA.hold / 8] >> (WSA.hold % 8) & 1)) { WSA.m1 = g_get_monotonic_time(); return G_SOURCE_CONTINUE; } WSA.held_t = 0; wsa_let(WSA.m1 - WSA.m0 > WSA_HOLD * 1000); return G_SOURCE_REMOVE;
}
static void wsa_toggle(void)
{
	if (WSA_ON) { wsa_end(1); return; } gint64 m = g_get_monotonic_time(); KeyCode k = WSA_KC; Time t = WSA_KT; wsa_open(); if (!WSA_ON) return; WSA.hold = k; WSA.t0 = t; WSA.m0 = WSA.m1 = m; if (!WSA.held_t) WSA.held_t = g_timeout_add(50, wsa_held, NULL);
}
static int wsa_do(KeySym ks, unsigned st)
{
	int i = WSA.foc, n = WSA.nc; if (!WSA_ON || i < 0 || i >= n || (st & (ControlMask | Mod1Mask))) return 0; WsaC *c = &WSA.c[i]; WSA.kbd = 1;
	if (ks == XK_Right || ks == XK_Down) wsa_focus((i + 1) % n); else if (ks == XK_Left || ks == XK_Up) wsa_focus((i + n - 1) % n); else if (ks == XK_Home) wsa_focus(0); else if (ks == XK_End) wsa_focus(n - 1);
	else if (ks == XK_Return || ks == XK_KP_Enter || ks == XK_space) { int w = c->n, k = c->k; ws_show_on(k, w); for (i = 0; i < WSA.nc; i++) if (WSA.c[i].n == w && WSA.c[i].k == k) { wsa_focus(i); break; } }   /* (the window shown there took the keyboard: it stays here) */
	else if ((ks == XK_Menu || (ks == XK_F10 && (st & ShiftMask))) && !WSA.hold) { TBM_X = c->X * Z; TBM_Y = c->Y * Z; ws_menu(c->n, c->k); } else return 0;
	return 1;
}
static gboolean wsa_key(GtkWidget *w, GdkEventKey *e, gpointer d) { (void)w; (void)d; wsa_do(e->keyval, (e->state & GDK_CONTROL_MASK ? ControlMask : 0) | (e->state & GDK_MOD1_MASK ? Mod1Mask : 0) | (e->state & GDK_SHIFT_MASK ? ShiftMask : 0)); return TRUE; }
static gboolean wsa_keyup(GtkWidget *w, GdkEventKey *e, gpointer d) { (void)w; (void)d; wsa_up((KeyCode)e->hardware_keycode, e->time); return TRUE; }
/* first of all the desktop's keys (sc_key): 1 when taken */
static int wsa_xkey(XKeyEvent *e)
{
	KeySym ks = XkbKeycodeToKeysym(DPY, e->keycode, 0, 0);
	if (e->type == KeyRelease) { wsa_up(e->keycode, e->time); return 0; }
	WSA_KT = e->time; WSA_KC = e->keycode; if (!WSA_ON) return 0;
	if (ks == XK_Escape && !(e->state & (ControlMask | Mod1Mask | ShiftMask | Mod4Mask))) {
		if (OV_ON) { wsa_end(0); return 0; }   /* (both at once, as the page's) */
		int over = (MENU && gtk_widget_get_visible(MENU)) || FLK || AT_ON || DGK || wsa_modal() || kb_free(); XAllowEvents(DPY, over ? ReplayKeyboard : AsyncKeyboard, e->time); if (over) return !AT_ON;
		wsa_end(1); return 1; }
	if (WSA.hold == e->keycode) return 1;   /* (it repeats while it is held) */
	return WSA.hold && WSA.has && wsa_do(ks, e->state);
}

/* ---- the pointer */
static gboolean wsa_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)w; (void)d; int k, i = wsa_at((int)e->x_root, (int)e->y_root, &k) - 1; if (e->type != GDK_BUTTON_PRESS || i < 0) return TRUE; int n = WSA.c[i].n; WSA.kbd = 0; wsa_focus(i);
	if (e->button == 1) { snd_click(); ws_show_on(k, n); for (i = 0; i < WSA.nc; i++) if (WSA.c[i].n == n && WSA.c[i].k == k) { wsa_focus(i); break; } } else if (e->button == 3) { TBM_X = e->x_root; TBM_Y = e->y_root; ws_menu(n, k); }
	return TRUE;
}
static gboolean wsa_motion(GtkWidget *w, GdkEventMotion *e, gpointer d) { (void)w; (void)d; int i = wsa_at((int)e->x_root, (int)e->y_root, NULL) - 1; if (WSA_ON && i != WSA.hov) { int was = WSA.hov; WSA.hov = i; wsa_queue(was); wsa_queue(i); wsa_tip(i); } return FALSE; }
static gboolean wsa_leave(GtkWidget *w, GdkEventCrossing *e, gpointer d) { (void)w; (void)e; (void)d; if (WSA_ON && WSA.hov >= 0) { int was = WSA.hov; WSA.hov = -1; wsa_queue(was); wsa_tip(-1); } return FALSE; }
static gboolean wsa_foc(GtkWidget *w, GdkEventFocus *e, gpointer d)   /* (the keyboard went elsewhere, or came back) */
{
	(void)d; if (!WSA_ON) return FALSE; Window f = None; int rv, mine = WSA.foc >= 0 && WSA.r[WSA.c[WSA.foc].k].win == w; XGetInputFocus(DPY, &f, &rv);
	if (mine && !e->in && f == xid_of(w)) return FALSE;   /* (a key held by a grab, or a menu: it is still here) */
	if (mine && WSA.has != e->in) { WSA.has = e->in; wsa_queue(WSA.foc); state_write(); } return FALSE;
}

/* ---- a closed workspace's button (item 2: it has no preview): a plain tooltip that still says what it is */
static void ws_tip_bar(int n)
{
	static GtkWidget *was; GtkWidget *a = ws_bar_area(MONK_CUR); if (n && ws_isopen(n)) n = 0; if (n == WSB_TIP && was == a) return; if (was && was != a) gtk_widget_set_tooltip_text(was, NULL); g_set_weak_pointer(&was, a); WSB_TIP = n; if (!a) return;
	char t[40]; snprintf(t, sizeof t, "Workspace %d (closed)", n); gtk_widget_set_tooltip_text(a, n ? t : NULL); state_write();
}
/* (the tests' view) */
static void wsa_state(GString *s)
{
	g_string_append_printf(s, "wsall %d hold=%d has=%d drawn=%d\n", WSA_ON, WSA.hold != 0, WSA.has, WSA.drawn); if (WSB_TIP) g_string_append_printf(s, "wstip Workspace %d (closed)\n", WSB_TIP);
	for (int i = 0; WSA_ON && i < WSA.nc; i++) { const WsaC *c = &WSA.c[i]; char t[80]; wsa_label(c->n, t, sizeof t); g_string_append_printf(s, "wsprv %d %d %g %g %g %g on=%d foc=%d hi=%d live=%d|%s|%s\n", c->n, c->k, c->X * Z, c->Y * Z, c->W * Z, c->H * Z, wsa_on(c), WSA.has && WSA.foc == i, WSA.hin == c->n && WSA.hik == c->k, WSA.r[c->k].live, t, WSA_TIP == c->k + 1 && WSP.n == c->n ? WSP.mem : ""); }
}
