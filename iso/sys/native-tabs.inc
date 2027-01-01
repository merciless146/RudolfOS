/*
 * native-tabs.inc - 1.6.5 (docs/plan-1.6.5.md Part 24, items 3, 4 and 5; the owner's handwritten notes, 2026-12-30), the native desktop's half
 * of it: a taskbar tab, dragged, as the page's (desktop/tabdrag165.js). Included by rudolf-native.c after native-tiles.inc.
 *
 * - Along the taskbar, whichever side it is on: the tab goes with the pointer and the others make room. Its place changes only when it is let
 *   go there (tbd_put): on its way to somewhere else nothing has changed places.
 * - 12 px past the taskbar's edge it is a square with the app's icon under the pointer; its place closes. Back over the taskbar it is a tab again.
 * - Let go: on a workspace's button or preview, the window goes there as it is (ws_drop); on another monitor's taskbar, into the workspace shown
 *   there, at that place; anywhere else it opens there at its normal size, its title bar under the pointer, whole on the screen (tbd_land).
 * - Escape, the lock screen, the screen saver or the Power dialog: the tab is back where it was, nothing changed (tbd_gone), the square gone
 *   before the lock screen is drawn.
 *
 * ws_drag_* (rudolf-native.c) has the press, the 8 px, the keyboard for Escape, and the workspace's button or preview under the pointer, as for
 * a window or an icon. The taskbar is painted from CLIENTS as always; while a tab is dragged the painting asks here where each goes (tbd_row, tbd_at).
 *
 * The square is a small window above all others. With the compositor it is see-through, drawn once, and only moved. Without it, what is behind it
 * is taken from the windows' own pictures (comp_behind): put together off the screen and copied in the same breath as the window moves, so its
 * shadow never drags the old place's picture along. GPL-2.0-or-later.
 */
#define TBD_OFF 12   /* (the page's pixels past the taskbar's edge) */
enum { TBD_HOME, TBD_ROW, TBD_GONE };
/* each taskbar's tabs as they were painted last, in the page's units along it: the first's place, one's size, the room between two */
static struct { Client *c[96]; int n; double at, size, gap, end; } TBR[3];
static struct { int on, k, out, how, j, rx, ry, ww, wh, x, y, s; double grab, pos; Client *c; Window w; GtkWidget *win, *area; cairo_surface_t *pic; Pixmap pm; GPtrArray *held; Cursor cur; } TBD;

static int tbd_col(void) { return tb_side() != 0; }
static int tbd_i(const Client *c, int k) { for (int i = 0; i < TBR[k].n; i++) if (TBR[k].c[i] == c) return i; return -1; }

/* ---- the taskbar's painting */
/* this taskbar's tabs L, from AT on, each SIZE long: noted; the one dragged painted last, over the others */
static GList *tbd_row(GList *l, double at, double size, double gap, double end)
{
	if (!WM_OK || MONK_CUR > 2) return l; int k = MONK_CUR, n = 0; for (GList *x = l; x && n < 96 && at + n * (size + gap) + size <= end + .01; x = x->next) TBR[k].c[n++] = x->data; TBR[k].n = n; TBR[k].at = at; TBR[k].size = size; TBR[k].gap = gap; TBR[k].end = end;
	if (TBD.on && TBD.k == k && g_list_find(l, TBD.c)) { l = g_list_remove(l, TBD.c); l = g_list_append(l, TBD.c); } return l;
}
/* where tab C is painted now; -1: nowhere (past the end, or a square meanwhile) */
static double tbd_at(const Client *c, double at)
{
	if (!TBD.on || TBD.k != MONK_CUR) return at; int k = TBD.k, i = tbd_i(c, k), d = tbd_i(TBD.c, k); if (i < 0) return -1; double step = TBR[k].size + TBR[k].gap; at = TBR[k].at + i * step; if (d < 0) return at;
	if (TBD.how == TBD_GONE) return i == d ? -1 : i > d ? at - step : at;
	if (TBD.how == TBD_ROW) { if (i == d) return TBD.pos; if (i < d && i >= TBD.j) return at + step; if (i > d && i <= TBD.j) return at - step; } return at;
}
/* (styles25.css #tasks button.drag: opacity .6, outline 2px dashed in the accent colour, cut where the row of tabs ends, along it and across; in whole points of the screen, as Chromium's) */
static int tbd_dim(cairo_t *cr, const Client *c) { if (!TBD.on || TBD.k != MONK_CUR || c != TBD.c) return 0; cairo_push_group(cr); return 1; }
static void tbd_dimmed(cairo_t *cr, double x, double y, double w, double h, double rad)
{
	snap(&x, &y, &w, &h); double at = TBR[TBD.k].at, to = TBR[TBD.k].end - at, lw = floor(2 * Z), on = lw < 3 ? 3 * lw : 2 * lw, off = lw < 3 ? 2 * lw : lw, W = w * Z + lw, H = h * Z + lw, r = rad > 0 ? rad * Z + lw / 2 : 0;
	double len = 2 * (W - 2 * r) + 2 * (H - 2 * r) + 2 * M_PI * r, n = floor(len / (on + off)), g0 = (len - n * on) / n, g1 = (len - (n + 1) * on) / (n + 1), d[2] = { on, g1 <= 0 || fabs(g0 - off) < fabs(g1 - off) ? g0 : g1 };
	cairo_save(cr); if (tbd_col()) cairo_rectangle(cr, x, at, w, to); else cairo_rectangle(cr, at, y, to, h); cairo_clip(cr); cairo_scale(cr, 1 / Z, 1 / Z);
	rrect(cr, x * Z - lw / 2, y * Z - lw / 2, W, H, r); srca(cr, ca(accent(), 1)); cairo_set_line_width(cr, lw); cairo_set_dash(cr, d, 2, 0); cairo_stroke(cr); cairo_restore(cr);
	cairo_pop_group_to_source(cr); cairo_paint_with_alpha(cr, .6);
}
static void tbd_redraw(void) { GtkWidget *a = ws_bar_area(TBD.k); if (a) gtk_widget_queue_draw(a); }

/* ---- the square */
static gboolean tbd_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)d; if (!TBD.pic) return TRUE; if (pop_see(gtk_widget_get_toplevel(w))) { cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE); cairo_set_source_surface(cr, TBD.pic, 0, 0); cairo_paint(cr); return TRUE; }
	if (TBD.pm) { cairo_surface_t *s = cairo_xlib_surface_create(DPY, TBD.pm, DefaultVisual(DPY, DefaultScreen(DPY)), TBD.ww, TBD.wh); cairo_set_source_surface(cr, s, 0, 0); cairo_paint(cr); cairo_surface_destroy(s); } return TRUE;
}
/* its picture: the box and its shadow (.tbsq: 0 6px 18px #0008), the app's picture at 60 % or its sign */
#define TBD_PAD 28
static void tbd_pic(void)
{
	Client *c = TBD.c; AppWin *a = c->app; const App *ap = a ? app_find(a->k) : c->ak[0] || c->nk[0] ? app_find(c->ak[0] ? c->ak : c->nk) : NULL; GdkPixbuf *px = a && a->pix ? a->pix : app_pix(ap); double s = TBD.s;
	TBD.ww = TBD.wh = (int)ceil((s + 2 * TBD_PAD) * Z); cairo_surface_t *m = cairo_image_surface_create(CAIRO_FORMAT_A8, TBD.ww, TBD.wh); cairo_t *cr = cairo_create(m); cairo_scale(cr, Z, Z); rrect(cr, TBD_PAD, TBD_PAD + 6, s, s, 8); cairo_set_source_rgba(cr, 0, 0, 0, 1); cairo_fill(cr); cairo_destroy(cr); a8_blur(m, 4.5 * Z);   /* (a8_blur blurs twice as far as the sigma it is given) */
	TBD.pic = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, TBD.ww, TBD.wh); cr = cairo_create(TBD.pic); cairo_set_source_rgba(cr, 0, 0, 0, 136 / 255.0); cairo_mask_surface(cr, m, 0, 0); cairo_surface_destroy(m); cairo_scale(cr, Z, Z);
	Box b; memset(&b, 0, sizeof b); b.bg = cx("#1f2937", 1); b.bw = fmax(1, floor(Z)) / Z; b.bc = ca(accent(), 1); b.rad = 8; box_paint(cr, TBD_PAD, TBD_PAD, s, s, &b);
	double in = (s - 2) * .6, at = TBD_PAD + (s - in) / 2;
	if (px) pix_at(cr, px, at, at, in, 0);
	else { char t[64] = ""; const char *ic = a ? a->icon : ap ? ap->icon : ""; if (ic[0]) snprintf(t, sizeof t, "%s", ic); else { const char *q = a ? a->title : c->title; while (*q == ' ') q++; gunichar u = g_utf8_get_char_validated(q, -1); if (u && u < 0x110000) t[g_unichar_to_utf8(u, t)] = 0; }   /* (the title's first letter) */
		double w = css_width(cr, t, UIFAM, 400, 22); css_text(cr, t, UIFAM, 400, 22, TBD_PAD + (s - w) / 2, TBD_PAD, s, cx("#e5e7eb", 1), 0); }
	cairo_destroy(cr);
}
/* what is on the screen behind it, and it, on the screen in one go */
static void tbd_put_on(void)
{
	Window w = xid_of(TBD.win); if (!w) return; if (pop_see(TBD.win)) { XMoveWindow(DPY, w, TBD.x, TBD.y); XRaiseWindow(DPY, w); XFlush(DPY); return; }
	int scr = DefaultScreen(DPY); cairo_surface_t *s = cairo_xlib_surface_create(DPY, TBD.pm, DefaultVisual(DPY, scr), TBD.ww, TBD.wh); cairo_t *cr = cairo_create(s);
	if (!comp_behind(cr, w, TBD.x, TBD.y, TBD.ww, TBD.wh, TBD.held)) { srca(cr, cx("#1f2937", 1)); cairo_paint(cr); } cairo_set_source_surface(cr, TBD.pic, 0, 0); cairo_paint(cr); cairo_destroy(cr); cairo_surface_flush(s); cairo_surface_destroy(s);
	XMoveWindow(DPY, w, TBD.x, TBD.y); XRaiseWindow(DPY, w); XCopyArea(DPY, TBD.pm, w, DefaultGC(DPY, scr), 0, 0, TBD.ww, TBD.wh, 0, 0); XFlush(DPY);
}
static void tbd_hide(void)
{
	GtkWidget *b = ws_bar_area(TBD.k); if (TBD.cur) { if (b && gtk_widget_get_window(b)) XUndefineCursor(DPY, GDK_WINDOW_XID(gtk_widget_get_window(gtk_widget_get_toplevel(b)))); XFreeCursor(DPY, TBD.cur); TBD.cur = None; }
	if (!TBD.pic) return; if (pop_see(TBD.win)) pop_swap(); gtk_widget_hide(TBD.win); XSync(DPY, False); if (TBD.held) comp_release(TBD.held); cairo_surface_destroy(TBD.pic); TBD.pic = NULL; if (TBD.pm) { XFreePixmap(DPY, TBD.pm); TBD.pm = None; }
}
static void tbd_square(int rx, int ry)
{
	int first = !TBD.pic; if (first) {
		TBD.s = (int)fmax(32, fmin(64, tbd_col() ? 22 + 8 : BARH / Z)); tbd_pic();
		if (!TBD.win) { TBD.win = gtk_window_new(GTK_WINDOW_POPUP); gtk_window_set_title(GTK_WINDOW(TBD.win), "Taskbar tab"); TBD.area = gtk_drawing_area_new(); gtk_container_add(GTK_CONTAINER(TBD.win), TBD.area); g_signal_connect(TBD.area, "draw", G_CALLBACK(tbd_draw), NULL); } }
	TBD.x = (int)lround(round(rx / Z - TBD.s / 2.0) * Z) - (int)lround(TBD_PAD * Z); TBD.y = (int)lround(round(ry / Z - TBD.s / 2.0) * Z) - (int)lround(TBD_PAD * Z); if (!first) { tbd_put_on(); return; }
	if (!pop_live(TBD.win)) { if (!TBD.held) TBD.held = g_ptr_array_new(); int w = SW, h = SH; for (int k = 1; k < NMON; k++) { w = MAX(w, MON[k].x + MON[k].w); h = MAX(h, MON[k].y + MON[k].h); }
		comp_behind(NULL, 0, 0, 0, w, h, TBD.held);   /* (each window's own picture kept by the X server from now on, before the square covers any: it leaves no trail) */
		TBD.pm = XCreatePixmap(DPY, ROOT, TBD.ww, TBD.wh, DefaultDepth(DPY, DefaultScreen(DPY))); }
	gtk_widget_set_size_request(TBD.area, TBD.ww, TBD.wh); gtk_window_resize(GTK_WINDOW(TBD.win), TBD.ww, TBD.wh); gtk_window_move(GTK_WINDOW(TBD.win), TBD.x, TBD.y); gtk_widget_realize(TBD.win);
	{ cairo_region_t *g = cairo_region_create(); gdk_window_input_shape_combine_region(gtk_widget_get_window(TBD.win), g, 0, 0); cairo_region_destroy(g); gdk_window_set_background_pattern(gtk_widget_get_window(TBD.win), NULL); }
	gtk_widget_show_all(TBD.win); tbd_put_on();
	TBD.cur = cur_load("grabbing", 52 /* XC_fleur */); { GtkWidget *b = ws_bar_area(TBD.k); if (TBD.cur && b) XDefineCursor(DPY, GDK_WINDOW_XID(gtk_widget_get_window(gtk_widget_get_toplevel(b))), TBD.cur); }
}

/* ---- the drag */
/* the press on tab C of this taskbar (ws_drag_arm has it too) */
static void tbd_take(Client *c, const Hit *h, double x, double y) { tbd_end(); TBD.c = c; TBD.w = c->w; TBD.k = MONK_CUR; TBD.grab = (tbd_col() ? y - h->y : x - h->x) / Z; }
/* nothing is dragged any more: every tab in its place */
static void tbd_end(void)
{
	if (!TBD.c) return; int was = TBD.on; tbd_hide(); TBD.on = TBD.out = TBD.how = 0; TBD.j = -1; TBD.c = NULL; if (was) { HOVER = -1; HOV_K[0] = HOV_A[0] = 0; bar_redraw(); state_write(); }
}
/* (before the lock screen, the screen saver or the Power dialog; the window closed meanwhile) */
static void tbd_gone(void) { if (!TBD.c) return; if (ws_drag_kind() == WSD_MIN) { ws_drag_reset(); ws_prev_hide(); } PRESS = -1; PRS_K[0] = PRS_A[0] = 0; tbd_end(); }
/* the place on taskbar K for a pointer P along it, the one dragged (SKIP) not counted: past the middle of a tab, it is after it */
static int tbd_place(int k, int skip, double p)
{
	int n = 0; for (int i = 0; i < TBR[k].n; i++) { double m = TBR[k].at + i * (TBR[k].size + TBR[k].gap) + TBR[k].size / 2; if (i != skip && (i < skip ? p >= m : p > m)) n++; } return n;
}
static int tbd_over(int rx, int ry) { return ws_btn_at(rx, ry, NULL) || ws_in_prev(rx, ry) || wsa_n_at(rx, ry, NULL); }
/* each move of the pointer (the screen's pixels); 0: no tab is being dragged */
static int tbd_move(int rx, int ry)
{
	if (!TBD.c || !WSD.on || WSD.kind != WSD_MIN) return 0; int k = TBD.k, b[4], i;
	if (!g_list_find(CLIENTS, TBD.c) || TBD.c->w != TBD.w || (i = tbd_i(TBD.c, k)) < 0 || !ws_bar_rect(k, b)) { tbd_gone(); return 0; }
	int first = !TBD.on, how = TBD.how, j = TBD.j; double pos = TBD.pos, off = fmax(fmax(b[0] - rx, rx - b[0] - b[2]), fmax(b[1] - ry, ry - b[1] - b[3])) / Z; TBD.on = 1; TBD.rx = rx; TBD.ry = ry;
	TBD.out = off > (TBD.out ? 0 : TBD_OFF); TBD.j = -1;
	if (TBD.out) { TBD.how = TBD_GONE; tbd_square(rx, ry); }
	else { tbd_hide(); if (tbd_over(rx, ry)) TBD.how = TBD_HOME;
		else { double p = (tbd_col() ? ry - b[1] : rx - b[0]) / Z, a = TBR[k].at, z = a + (TBR[k].n - 1) * (TBR[k].size + TBR[k].gap); TBD.how = TBD_ROW; TBD.j = tbd_place(k, i, p); TBD.pos = fmax(a, fmin(z, p - TBD.grab)); } }
	/* (the page's :hover while a button is held: the tab itself, and nothing else of the taskbar) */
	HOV_BAR = k; HOVER = -2; if (TBD.how == TBD_ROW) { snprintf(HOV_K, sizeof HOV_K, "win"); snprintf(HOV_A, sizeof HOV_A, "%lx", (unsigned long)TBD.w); } else HOV_K[0] = HOV_A[0] = 0;
	if (first || how != TBD.how || j != TBD.j || (TBD.how == TBD_ROW && pos != TBD.pos)) tbd_redraw(); else if (STATEF) state_write();
	return 1;
}
/* C's tab put at place J of taskbar K, counted without it */
static void tab_last(Client *c) { CLIENTS = g_list_remove(CLIENTS, c); CLIENTS = g_list_append(CLIENTS, c); client_list(); bar_redraw(); }
static void tbd_put(Client *c, int k, int j)
{
	Client *r[96]; int n = 0; for (int i = 0; i < TBR[k].n; i++) if (TBR[k].c[i] != c && g_list_find(CLIENTS, TBR[k].c[i])) r[n++] = TBR[k].c[i];
	if (!n) return; CLIENTS = g_list_remove(CLIENTS, c); int at = j < n ? g_list_index(CLIENTS, r[MAX(0, j)]) : g_list_index(CLIENTS, r[n - 1]) + 1; CLIENTS = g_list_insert(CLIENTS, c, at); client_list(); bar_redraw(); state_write();
}
/* C opens at RX RY at its normal size, its title bar under the pointer, whole on the screen; on another monitor, in the workspace shown there */
static void tbd_land(Client *c, int rx, int ry)
{
	if (c->full) { wm_focus(c); return; } lp_stop(c);
	if (NMON > 1) for (int k = 0; k < NMON; k++) if (rx >= MON[k].x && rx < MON[k].x + MON[k].w && ry >= MON[k].y && ry < MON[k].y + MON[k].h && MON[k].ws != c->ws) { ws_move(c, MON[k].ws); break; }
	if (c->max) wm_maximise_now(c, 0);
	int j = mon_k(c), top = desk_top(); double dw = desk_w() + (j ? MON[j].w - SW : 0), dh = (tb_side() || !strcmp(S.tb, "top") ? SH - top : SH - TOPRES - BARH + (int)lround(4 * Z)) + (j ? MON[j].h - SH : 0);   /* (the page's #desk, as max_geom has it) */
	int m8 = (int)lround(8 * Z), mw = (int)lround(200 * Z), mh = (int)lround(120 * Z);
	if (fw_of(c) > dw - m8) c->cw = MAX(mw, (int)dw - m8) - 2 * BW; if (fh_of(c) > dh - m8) c->ch = MAX(mh, (int)dh - m8) - th_of(c) - BW;
	double x = (rx - mon_ox(c) - desk_left()) / Z, y = (ry - mon_oy(c) - top) / Z, w = fw_of(c) / Z, h = fh_of(c) / Z, th = (th_of(c) - BW) / Z / 2;
	c->x = desk_left() + (int)lround(round(fmax(0, fmin(dw / Z - w, x - w / 2))) * Z); c->y = top + (int)lround(round(fmax(0, fmin(dh / Z - h, y - th))) * Z);
	place(c); frame_draw(c); tell_geom(c); if (c->min) { frame_unmin(c); net_state_sync(c); } wm_focus(c); desk_shadows(); state_write();
}
/* let go: 0 it was no drag (a click); else the drag's */
static int tbd_release(int rx, int ry, Time t)
{
	Client *c = TBD.c; if (!c) return ws_drag_release(rx, ry, t); int esc = WSD.esc, drag = tbd_move(rx, ry); if (!TBD.c) return 1;
	int k = TBD.k, out = TBD.out, j = TBD.j, i = tbd_i(c, k), over = tbd_over(rx, ry); tbd_end(); int r = ws_drag_release(rx, ry, t); if (!drag || esc || over) return r;
	if (!out) { if (j >= 0 && j != i) tbd_put(c, k, j); return 2; }
	for (int q = 0; q < (NMON > 1 ? NMON : 1); q++) { int b[4]; if (q == k || !ws_bar_rect(q, b) || rx < b[0] || rx >= b[0] + b[2] || ry < b[1] || ry >= b[1] + b[3]) continue;
		int at = tbd_place(q, -1, (tbd_col() ? ry - b[1] : rx - b[0]) / Z); ws_move(c, MON[q].ws); tbd_put(c, q, at); return 2; }
	tbd_land(c, rx, ry); return 2;
}
/* (the tests' view) */
static void tbd_state(GString *s)
{
	if (WSD.over) g_string_append_printf(s, "wslit %d\n", WSD.over); static const char *const H[] = { "home", "row", "square" }; if (!TBD.on) { g_string_append(s, "tbdrag -\n"); return; }
	g_string_append_printf(s, "tbdrag %s %d %d", H[TBD.how], TBD.j, TBD.k); if (TBD.pic) g_string_append_printf(s, " %d %d %d", TBD.x + (int)lround(TBD_PAD * Z), TBD.y + (int)lround(TBD_PAD * Z), (int)lround(TBD.s * Z)); g_string_append_c(s, '\n');
}
