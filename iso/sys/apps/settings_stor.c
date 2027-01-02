/*
 * rudolf-settings: Storage and backup (settings25.js storPanel, with dl27.js's Downloads kept on the disk, storage56.js's On this
 * computer's disk and The Trash, grow64.js's Rudolf OS's partition and Make Rudolf OS larger…, rename56.js's Find duplicates…,
 * stick30.js's Back up to a USB stick and Make a Rudolf OS USB stick, keep29.js's Keep files on this drive). 1.6.3,
 * docs/plan-1.6.3.md Part 3 (PR 7b); grow64.js, 1.6.4's Part 9, item 1.
 * What the page itself knows (the browser storage's estimate, the account's files in C:, the Trash, the Downloads kept on the disk) is
 * worked out by the native desktop's hidden page (storage56.js storSnap, asked through the shell: "stor OP") and kept in the page's
 * storage, bd95stor:ACCT, which this page reads; what needs the page (Empty the Trash, a download's Delete, the old items' rule) is done
 * there too ("stor OP ARG"), and what it opens (File Explorer, the duplicates, a backup, a restore, the App Store's Linux apps, Steam,
 * Emu, the Trash, a download, a backup to a drive) in a page of one action ("storgo W ARG"). rudolfd's parts are drawn here: storage,
 * storage/measure, keepfiles, disks, info, sys/status, install/images, stick/info, sys/urlcheck, mkstick (with the administrator's
 * prompt and the size typed, as stkConfirm), the job followed as stkJob and stkProgress follow it. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "settings.h"

static char *fmt_b(double b)
{
	if (!(b >= 0)) return g_strdup("NaN GB"); if (b < 1024) return g_strdup_printf("%.0f B", b); if (b < 1048576) return g_strdup_printf("%.1f KB", b / 1024);
	if (b < 1073741824) return g_strdup_printf("%.2f MB", b / 1048576); return g_strdup_printf("%.1f GB", b / 1073741824);
}
static char *gb(double b) { return g_strdup_printf("%.1f GB", b / 1e9); }   /* (stkGB) */
static double tw(const char *t, double px, int wt) { double w = 0; s_lines(t ? t : "", px, wt, 0, &w); return w; }
static double sp_w(void) { double sp, a1; s_lines("a a", 13, 400, 0, &sp); s_lines("aa", 13, 400, 0, &a1); return sp - a1; }
static double word_max(const char *t, double px, int wt) { double m = 0; char **w = g_regex_split_simple("\\s+", t ? t : "", 0, 0); for (int i = 0; w[i]; i++) if (*w[i]) m = fmax(m, tw(w[i], px, wt)); g_strfreev(w); return m; }
static int REDRAWING;
static void redraw(void) { REDRAWING = 1; set_show_keep("stor"); REDRAWING = 0; }
static void ask(const char *a) { rui_shell(SW, a); set_note("%s", a); }
static int jb(RuiJ *o, const char *k) { RuiJ *v = o ? rui_jprop(o, k) : NULL; return v && ((rui_jtype(v) == 1 && rui_jval(v)) || (rui_jtype(v) == 2 && rui_jval(v)) || (rui_jtype(v) == 3 && *rui_jsval(v))); }
static double jnum(RuiJ *o, const char *k) { RuiJ *v = o ? rui_jprop(o, k) : NULL; return v && rui_jtype(v) == 2 ? rui_jval(v) : NAN; }
static RuiJ *post(const char *path, char *err, size_t en)
{
	char p[600], *out = NULL; snprintf(p, sizeof p, "/api/%s", path); int c = rui_http("POST", p, NULL, 0, &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; g_free(out); set_note("POST %s %d", path, c);
	if (c != 200 || !j) { if (err) snprintf(err, en, "%s", j ? set_jstr(j, "error", "Request failed") : "rudolfd did not answer"); rui_jfree(j); return NULL; } return j;
}
static RuiJ *get(const char *path) { char p[300]; snprintf(p, sizeof p, "/api/%s", path); return rui_get(p); }

/* ================================================================== a .tmt of the page's, up to four columns (CSS's automatic table
   layout: each column between its narrowest and widest contents), each cell writing, an icon and a name in bold over small writing
   (storage56.js's lines), a bar (.stbar, 80px), or a button; a cell's writing at the right when asked */
enum { C_TEXT, C_LINE, C_BAR, C_BTN };
typedef struct { int k, right; char *t, *icon, *b, *s; double frac; GtkWidget *w; const char *col; } TCell;   /* (col: a bar's own colour, "#rrggbb"; the accent's without) */
static void hexc(cairo_t *cr, const char *h) { unsigned v = (unsigned)strtoul(h + 1, NULL, 16); cairo_set_source_rgb(cr, (v >> 16 & 255) / 255.0, (v >> 8 & 255) / 255.0, (v & 255) / 255.0); }
typedef struct { TCell c[4]; } TRow;
typedef struct { GtkWidget *a; GArray *rows; int nc; double cw[4], W; } NTab;
static void cell_mm(TCell *c, double *mn, double *mx)
{
	switch (c->k) {
	case C_TEXT: *mx = tw(c->t, 13, 400); *mn = word_max(c->t, 13, 400); break;
	case C_LINE: *mx = fmax(tw(c->icon, 13, 400) + sp_w() + tw(c->b, 13, 700), tw(c->s, 10.8333, 400)); *mn = fmax(fmax(tw(c->icon, 13, 400), word_max(c->b, 13, 700)), word_max(c->s, 10.8333, 400)); break;
	case C_BAR: *mx = *mn = 82; break;
	/* (the page's button: its label, 3 px 10 px of padding and a 1 px border -- 22 px. GTK's own natural width is 2 px more,
	   and in a table those 2 px are what decide whether the label wraps: the page's "Open Emu" wraps at the 4th column's width) */
	default: *mx = c->w ? tw(gtk_button_get_label(GTK_BUTTON(c->w)), 13, 400) + 22 : 0; *mn = c->w ? fmin(*mx, word_max(gtk_button_get_label(GTK_BUTTON(c->w)), 13, 400) + 22) : 0;
		if (c->w && g_object_get_data(G_OBJECT(c->w), "w2")) { double w2 = p_nat_w(g_object_get_data(G_OBJECT(c->w), "w2")); *mx += sp_w() + w2; *mn = fmax(*mn, w2); } break; }
	*mx += 12; *mn += 12;
}
static void ntab_cols(NTab *t, double W)
{
	double mn[4] = { 0 }, mx[4] = { 0 }, smn = 0, smx = 0;
	for (guint i = 0; i < t->rows->len; i++) { TRow *r = &g_array_index(t->rows, TRow, i); for (int c = 0; c < t->nc; c++) { double a, b; cell_mm(&r->c[c], &a, &b); mn[c] = fmax(mn[c], a); mx[c] = fmax(mx[c], b); } }
	for (int c = 0; c < t->nc; c++) { smn += mn[c]; smx += mx[c]; }
	for (int c = 0; c < t->nc; c++) t->cw[c] = smx <= W ? mx[c] + (W - smx) * mx[c] / fmax(1, smx) : mn[c] + fmax(0, W - smn) * (smx - smn > 0 ? (mx[c] - mn[c]) / (smx - smn) : 1.0 / t->nc);
	t->W = W;
}
/* (a button whose label wraps: the page's own height, 15 px a line inside 3 px of padding top and bottom and a 1 px border --
   23 px for one line, as GTK's is. GTK's own wrapped height is taken at the label's natural width (its lines 16 px apart, 15 px
   more than the page's for "Open Emu"), which made the row 17 px taller than Chromium's and pushed all of Storage below it down) */
static double btn_page_h(TCell *c, double w)
{
	const char *l = gtk_button_get_label(GTK_BUTTON(c->w)); int n = s_lines(l, 13, 400, w - 22, NULL); if (n < 1) n = 1;
	return 15 * n + 2 * 3 + 2 * 1;
}
static double btn_h(TCell *c, double w) { if (!c->w) return 0; double nw = p_nat_w(c->w);
	if (nw <= w + .5) return p_nat_h(c->w);
	return btn_page_h(c, w); }
static double cell_h(TCell *c, double w)
{
	switch (c->k) { case C_TEXT: return s_lines(c->t, 13, 400, w, NULL) * 15; case C_LINE: return 15 + (c->s && *c->s ? s_lines(c->s, 10.8333, 400, w, NULL) : 1) * 15; case C_BAR: return 10; default: return btn_h(c, w); }
}
static double row_h(NTab *t, TRow *r) { double h = 0; for (int c = 0; c < t->nc; c++) h = fmax(h, cell_h(&r->c[c], t->cw[c] - 12)); return h + 9; }
static double ntab_lay(void *d, double x, double y, double w)
{
	NTab *t = d; ntab_cols(t, w); double h = 0;
	for (guint i = 0; i < t->rows->len; i++) { TRow *r = &g_array_index(t->rows, TRow, i); double rh = row_h(t, r), cx = 0;
		for (int c = 0; c < t->nc; c++) { TCell *e = &r->c[c]; if (e->k == C_BTN && e->w) { double bw = fmin(p_nat_w(e->w), t->cw[c] - 12), bh = btn_h(e, t->cw[c] - 12);
				p_place(e->w, x + cx + 6, y + h + (rh - 1 - bh) / 2, bw, bh); GtkWidget *w2 = g_object_get_data(G_OBJECT(e->w), "w2"); if (w2) p_place(w2, x + cx + 6 + bw + sp_w(), y + h + (rh - 1 - p_nat_h(w2)) / 2, 0, 0); if (bw < p_nat_w(e->w) - .5) { GtkWidget *l = gtk_bin_get_child(GTK_BIN(e->w)); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); gtk_label_set_justify(GTK_LABEL(l), GTK_JUSTIFY_CENTER); } }
			cx += t->cw[c]; }
		h += rh; }
	p_place(t->a, x, y, w, MAX(1, h)); return h;
}
static gboolean ntab_draw(GtkWidget *wg, cairo_t *cr, gpointer d)
{
	NTab *t = d; double W = gtk_widget_get_allocated_width(wg) / s_z(), y = 0; if (fabs(W - t->W) > .1) ntab_cols(t, W);
	for (guint i = 0; i < t->rows->len; i++) { TRow *r = &g_array_index(t->rows, TRow, i); double rh = row_h(t, r), cx = 0;
		s_col(cr, "td", 1); cairo_rectangle(cr, 0, y + rh - 1, W, 1); cairo_fill(cr);
		for (int c = 0; c < t->nc; c++) { TCell *e = &r->c[c]; double cw = t->cw[c] - 12, ch = cell_h(e, cw), top = y + (rh - 1 - ch) / 2; s_col(cr, "fg", 1);
			if (e->k == C_TEXT) { if (e->right) { int n = s_lines(e->t, 13, 400, cw, NULL); if (n == 1) s_text(cr, e->t, cx + 6 + cw - tw(e->t, 13, 400), top, 13, 400, 0, 15);
					else { PangoLayout *l = s_layout(e->t, 13, 400, cw); pango_layout_set_alignment(l, PANGO_ALIGN_RIGHT); double z = s_z(); cairo_save(cr); cairo_scale(cr, 1 / z, 1 / z); cairo_move_to(cr, (cx + 6) * z, top * z); pango_cairo_show_layout(cr, l); cairo_restore(cr); g_object_unref(l); } }
				else s_text(cr, e->t, cx + 6, top, 13, 400, cw, 15); }
			else if (e->k == C_LINE) { s_text(cr, e->icon, cx + 6, top, 13, 400, 0, 15); s_text(cr, e->b, cx + 6 + tw(e->icon, 13, 400) + sp_w(), top, 13, 700, 0, 15);
				cairo_save(cr); cairo_push_group(cr); s_text(cr, e->s, cx + 6, top + 15 + (15 - 13) / 2.0 + .5, 10.8333, 400, cw, 15); cairo_pop_group_to_source(cr); cairo_paint_with_alpha(cr, .7); cairo_restore(cr); }
			else if (e->k == C_BAR) { double bx = cx + 6, by = top; s_rrect(cr, bx + .5, by + .5, 81, 9, 4.5); rui_color(cr, "bg2", 1); cairo_fill_preserve(cr); rui_color(cr, "bd", 1); cairo_set_line_width(cr, 1); cairo_stroke(cr);
				cairo_save(cr); s_rrect(cr, bx + 1, by + 1, 80, 8, 4); cairo_clip(cr); if (e->col) hexc(cr, e->col); else rui_color(cr, "ac", 1); cairo_rectangle(cr, bx + 1, by + 1, 80 * e->frac, 8); cairo_fill(cr); cairo_restore(cr); }
			cx += t->cw[c]; }
		y += rh; }
	return FALSE;
}
static NTab *ntab(int nc) { NTab *t = g_new0(NTab, 1); t->nc = nc; t->rows = g_array_new(FALSE, TRUE, sizeof(TRow)); t->a = gtk_drawing_area_new(); g_signal_connect(t->a, "draw", G_CALLBACK(ntab_draw), t); p_put(t->a); return t; }
static TRow *nrow(NTab *t) { TRow r; memset(&r, 0, sizeof r); g_array_append_val(t->rows, r); return &g_array_index(t->rows, TRow, t->rows->len - 1); }
static void ctext(TCell *c, const char *s) { c->k = C_TEXT; c->t = g_strdup(s ? s : ""); }

/* (.stbar: 14 px inside its 1px border, round, the accent's fill) */
static double bar_lay(void *d, double x, double y, double w) { p_place(d, x, y, w, 16); return 16; }
static gboolean bar_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)d; double W = gtk_widget_get_allocated_width(w) / s_z(), f = GPOINTER_TO_INT(g_object_get_data(G_OBJECT(w), "f")) / 1e6; s_rrect(cr, .5, .5, W - 1, 15, 7.5); rui_color(cr, "bg2", 1); cairo_fill_preserve(cr); rui_color(cr, "bd", 1); cairo_set_line_width(cr, 1); cairo_stroke(cr);
	cairo_save(cr); s_rrect(cr, 1, 1, W - 2, 14, 7); cairo_clip(cr); rui_color(cr, "ac", 1); cairo_rectangle(cr, 1, 1, (W - 2) * f, 14); cairo_fill(cr); cairo_restore(cr); return FALSE;
}
static void p_bar(double frac, double mt) { GtkWidget *a = gtk_drawing_area_new(); g_object_set_data(G_OBJECT(a), "f", GINT_TO_POINTER((int)lround(fmax(0, fmin(1, frac)) * 1e6))); g_signal_connect(a, "draw", G_CALLBACK(bar_draw), NULL); p_put(a); p_custom(bar_lay, a, mt, 0); }

/* buttons in a .rmrow (flex, wrapping, gap 8 px) */
typedef struct { GtkWidget *b[8]; int n; } BRow;
static double brow_lay(void *d, double x, double y, double w)
{
	BRow *r = d; double cx = 0, cy = 0, lh = 0;
	for (int k = 0; k < r->n; k++) { double bw = p_nat_w(r->b[k]), bh = p_nat_h(r->b[k]); if (cx > 0 && cx + bw > w + .5) { cx = 0; cy += lh + 8; lh = 0; } p_place(r->b[k], x + cx, y + cy, 0, 0); cx += bw + 8; lh = fmax(lh, bh); }
	return cy + lh;
}
static GtkWidget *bbtn(BRow *r, const char *l, int pri, GCallback cb, void *d, const char *name) { GtkWidget *b = rui_button(l, pri); if (cb) g_signal_connect(b, "clicked", cb, d); p_put(b); if (name) p_label_named(name, b); r->b[r->n++] = b; return b; }

/* .acr rows (grid: 1fr 110px 90px, gap 8, 4px above and below, a line under): the writing, a button (its words wrap in 110 px) */
typedef struct { GtkWidget *a; char *t[8]; GtkWidget *b[8], *b2[8]; int n; } Acr;   /* (b2: Part 16's second button) */
static double acr_bh(GtkWidget *b) { if (!b) return 0; return p_nat_w(b) > 110.5 ? 23 + 15 * (s_lines(gtk_button_get_label(GTK_BUTTON(b)), 13, 400, 88, NULL) - 1) : 23; }
/* (.acr's writing is a plain cell of the body's font: 14 px at mono14, wrapping in its column, not 13 px on one line) */
static double acr_cw(Acr *r, int i, double w) { return w - 110 - 90 - 16 - (r->b2[i] ? 118 : 0); }
static double acr_th(Acr *r, int i, double w) { return MAX(1, s_lines(r->t[i], RUI.fs, 400, acr_cw(r, i, w), NULL)) * s_lh(RUI.fs, 400); }
static double acr_rh(Acr *r, int i, double w) { double bh = fmax(acr_bh(r->b[i]), acr_bh(r->b2[i])); return fmax(acr_th(r, i, w), bh) + 8 + 1; }
static double acr_lay(void *d, double x, double y, double w)
{
	Acr *r = d; double cy = 0;
	for (int i = 0; i < r->n; i++) { double h = acr_rh(r, i, w), cw = acr_cw(r, i, w); GtkWidget *bs[2] = { r->b[i], r->b2[i] };
		for (int k = 0; k < 2; k++) if (bs[k] && p_nat_w(bs[k]) > 110.5) { GtkWidget *l = gtk_bin_get_child(GTK_BIN(bs[k])); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); gtk_label_set_justify(GTK_LABEL(l), GTK_JUSTIFY_CENTER); }
		double ch = h - 9; for (int k = 0; k < 2; k++) if (bs[k]) { double bh = acr_bh(bs[k]); p_place(bs[k], x + cw + 8 + (k == 0 && r->b2[i] ? 118 : 0), y + cy + 4 + (ch - bh) / 2, 110, bh); } cy += h; }
	p_place(r->a, x, y, w, MAX(1, cy)); return cy;
}
static gboolean acr_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	Acr *r = d; double W = gtk_widget_get_allocated_width(w) / s_z(), cy = 0;
	for (int i = 0; i < r->n; i++) { double h = acr_rh(r, i, W), th = acr_th(r, i, W), lh = s_lh(RUI.fs, 400); s_col(cr, "acr", 1); cairo_rectangle(cr, 0, cy + h - 1, W, 1); cairo_fill(cr); s_col(cr, "fg", 1);
		s_text(cr, r->t[i], 0, cy + 4 + (h - 9 - th) / 2, RUI.fs, 400, acr_cw(r, i, W), lh); cy += h; }
	return FALSE;
}
static Acr *acr(void) { Acr *r = g_new0(Acr, 1); r->a = gtk_drawing_area_new(); g_signal_connect(r->a, "draw", G_CALLBACK(acr_draw), r); p_put(r->a); return r; }
static GtkWidget *acr_row(Acr *r, const char *t, const char *b, GCallback cb, void *d, const char *name)
{
	if (r->n >= 8) return NULL; r->t[r->n] = g_strdup(t); GtkWidget *x = rui_button(b, 0); g_signal_connect(x, "clicked", cb, d); p_put(x); if (name) p_label_named(name, x); r->b[r->n++] = x; return x;
}
/* (Part 16: a second button in the row just added, to the first's left) */
static GtkWidget *acr_second(Acr *r, const char *b, GCallback cb, void *d, const char *name)
{
	if (!r->n || r->n > 8) return NULL; GtkWidget *x = rui_button(b, 0); g_signal_connect(x, "clicked", cb, d); p_put(x); if (name) p_label_named(name, x); r->b2[r->n - 1] = x; return x;
}

/* ================================================================== the page's own figures (bd95stor:ACCT), asked again of the hidden
   page when the page opens and after each change made there; drawn again when the new ones come */
static RuiJ *SNAP; static double SNAP_T, ASKED_T; static guint POLL;
static void snap_load(void) { rui_jfree(SNAP); char k[120]; snprintf(k, sizeof k, "bd95stor:%s", ACCT); RuiJ *o = set_ls_get(k); SNAP = NULL; if (o) { char *s = NULL; GString *b = g_string_new(NULL); set_jw(b, rui_jprop(o, "x")); s = g_string_free(b, FALSE); SNAP = rui_jparse(s); g_free(s); rui_jfree(o); } }
static int POLLN, COUNTING;   /* (COUNTING: the folders not opened yet are being counted: the figures that answer it are waited for, up to 2 minutes) */
static gboolean snap_poll(gpointer d)
{
	(void)d; char k[120]; snprintf(k, sizeof k, "bd95stor:%s", ACCT); RuiJ *o = set_ls_get(k); double t = o ? jnum(rui_jprop(o, "x"), "t") : NAN; if (COUNTING && o && strcmp(set_jstr(rui_jprop(o, "x"), "op", ""), "count")) t = NAN; rui_jfree(o);
	if (t == t && t > SNAP_T) { POLL = 0; COUNTING = 0; set_note("snap fresh %.0f", t); if (!strcmp(set_page(), "stor")) redraw(); return G_SOURCE_REMOVE; } if (++POLLN > (COUNTING ? 240 : 16)) { POLL = 0; if (COUNTING) { COUNTING = 0; if (!strcmp(set_page(), "stor")) redraw(); } return G_SOURCE_REMOVE; } return G_SOURCE_CONTINUE;
}
static void snap_ask(const char *op, const char *arg)
{
	char a[300]; snprintf(a, sizeof a, "stor %s%s%s", op, arg ? " " : "", arg ? arg : ""); ask(a); ASKED_T = set_now(); POLLN = 0; if (!POLL) POLL = g_timeout_add(500, snap_poll, NULL);
}
static void go(const char *w, const char *arg) { char a[300]; snprintf(a, sizeof a, "storgo %s%s%s", w, arg ? " " : "", arg ? arg : ""); ask(a); }

/* ================================================================== the top: the browser storage's bar and line; Your home folder */
static void on_empty(GtkButton *b, gpointer d) { (void)b; (void)d; snap_ask("emptytrash", NULL); }
static void on_go(GtkButton *b, gpointer d) { (void)b; go(d, NULL); }
/* (1.6.4, F2: Count the folders not opened yet, done by the hidden page, home56.js hdCount) */
static void on_count(GtkButton *b, gpointer d) { (void)d; COUNTING = 1; gtk_button_set_label(b, "Counting…"); gtk_widget_set_sensitive(GTK_WIDGET(b), FALSE); snap_ask("count", NULL); }
static void top_sec(void)
{
	/* (1.6.4, F3: the desktop's own store only for an account whose files are in it, in the page's own words (storTop); nothing for one on the disk) */
	const char *top = set_jstr(SNAP, "top", ""); double used = jnum(SNAP, "used"), quota = jnum(SNAP, "quota");
	if (*top) { p_bar(quota > 0 ? fmax(.01, used / quota) : .01, 0); p_label_named("sti2", p_msg(top, 0)); }
	p_h4("Your home folder"); NTab *t = ntab(3); RuiJ *h = rui_jprop(SNAP, "home");
	for (int i = 0; h && i < rui_jlen(h); i++) { RuiJ *e = rui_jat(h, i); TRow *r = nrow(t); ctext(&r->c[0], rui_jsval(rui_jat(e, 0)) ? rui_jsval(rui_jat(e, 0)) : ""); const char *fw = rui_jsval(rui_jat(e, 3)), *sw = rui_jsval(rui_jat(e, 4));   /* (the page's own words: "Not counted yet" for a folder not opened yet, never "0 file(s)") */
		char *f = fw ? g_strdup(fw) : g_strdup_printf("%.0f file(s)", rui_jval(rui_jat(e, 1))), *s = sw ? g_strdup(sw) : fmt_b(rui_jval(rui_jat(e, 2))); ctext(&r->c[1], f); ctext(&r->c[2], s); g_free(f); g_free(s); }
	if (SNAP) { TRow *r = nrow(t); ctext(&r->c[0], "Trash"); char *f = g_strdup_printf("%.0f item(s)", jnum(SNAP, "trN")), *s = fmt_b(jnum(SNAP, "trB")); ctext(&r->c[1], f); ctext(&r->c[2], s); g_free(f); g_free(s); }
	p_custom(ntab_lay, t, 0, 0);
	BRow *r = g_new0(BRow, 1); bbtn(r, "Empty the Trash", 0, G_CALLBACK(on_empty), NULL, "et"); bbtn(r, "Open File Explorer", 0, G_CALLBACK(on_go), "home", "ex");
	if (ACCT[0] && jb(SNAP, "dups")) bbtn(r, "Find duplicates…", 0, G_CALLBACK(on_go), "dups", "dup56");
	if (jnum(SNAP, "un") > 0) { GtkWidget *c = bbtn(r, COUNTING ? "Counting…" : "Count the folders not opened yet", 0, G_CALLBACK(on_count), NULL, "hcn"); if (COUNTING) gtk_widget_set_sensitive(c, FALSE); }
	p_custom(brow_lay, r, 14, 0);
}

/* ================================================================== Downloads kept on the disk (dl27.js) */
static void on_dlopen(GtkButton *b, gpointer d) { (void)b; go("dlopen", d); }
static void on_dldel(GtkButton *b, gpointer d) { (void)b; snap_ask("dldel", d); }
static void dl_sec(void)
{
	RuiJ *dl = rui_jprop(SNAP, "dl"); if (!dl || rui_jtype(dl) != 4) return;
	p_h4("Downloads kept on the disk"); double tot = 0; for (int i = 0; i < rui_jlen(dl); i++) tot += rui_jval(rui_jat(rui_jat(dl, i), 1));
	char *tt = fmt_b(tot); GString *m = g_string_new(NULL); g_string_printf(m, "%d file(s), %s.", rui_jlen(dl), tt); g_free(tt);
	RuiJ *sp = get("dl/space"); if (sp && jnum(sp, "total") > 0) { char *f = fmt_b(jnum(sp, "free")), *t = fmt_b(jnum(sp, "total")); g_string_append_printf(m, " The disk has %s free of %s.%s", f, t, jb(sp, "live") ? " Running live: they are kept in memory and gone after you shut down." : ""); g_free(f); g_free(t); } rui_jfree(sp);
	p_msg_m(m->str, 0, 10, 13); g_string_free(m, TRUE);
	NTab *t = ntab(rui_jlen(dl) ? 3 : 1);
	if (!rui_jlen(dl)) ctext(&nrow(t)->c[0], "None. Downloads larger than 1.5 MB are kept here.");
	for (int i = 0; i < rui_jlen(dl) && i < 40; i++) { RuiJ *e = rui_jat(dl, i); const char *n = rui_jsval(rui_jat(e, 0)) ? rui_jsval(rui_jat(e, 0)) : ""; TRow *r = nrow(t); ctext(&r->c[0], n); char *s = fmt_b(rui_jval(rui_jat(e, 1))); ctext(&r->c[1], s); g_free(s);
		r->c[2].k = C_BTN; r->c[2].w = rui_button("Open", 0); char *k = g_strdup(n); g_signal_connect_data(r->c[2].w, "clicked", G_CALLBACK(on_dlopen), k, (GClosureNotify)(void (*)(void))g_free, 0); p_put(r->c[2].w);
		/* (Delete beside it: the same cell, as the page's "Open Delete") */
		GtkWidget *x = rui_button("Delete", 0); g_signal_connect_data(x, "clicked", G_CALLBACK(on_dldel), g_strdup(n), (GClosureNotify)(void (*)(void))g_free, 0); p_put(x); g_object_set_data(G_OBJECT(r->c[2].w), "w2", x); }
	p_custom(ntab_lay, t, 0, 0);
}

/* ================================================================== On this computer's disk (storage56.js storDisk) */
/* 1.6.4: one bar for the whole disk, a colour for each kind, and a legend (storage56.js's STOR_GROUPS, STOR_LINES and STOR_MINE; the
   colours are styles25.css's --sg-*, light then dark) */
#define NGRP 10
#define NLINE 14
static const char *const GROUPS[NGRP][4] = {   /* (the group, its name, its colour light and dark) */
	{ "files", "Your files", "#257de0", "#338ced" }, { "downloads", "Downloads", "#f47230", "#e76624" }, { "linux", "Linux apps", "#00b894", "#00a888" }, { "steam", "Steam's games", "#f2a600", "#d28e05" },
	{ "wine", "Windows apps", "#ee7fac", "#e24d8b" }, { "emu", "Emu's games", "#008a17", "#0aac23" }, { "system", "The system", "#6a4ce2", "#9887ef" }, { "trash", "The Trash", "#ec4647", "#eb6263" },
	{ "others", "Other accounts", "#6b7280", "#94a3b8" }, { "rest", "Everything else", "#a3a9b3", "#64748b" } };
static const char *const LINES[NLINE][5] = {   /* (STOR_LINES: the line, its icon, name and small writing, its group) */
	{ "files", "📄", "Your files", "Desktop, Documents, Pictures, Music and Videos", "files" }, { "home", "📁", "Other folders in your home", "folders that you or a program put beside them", "files" },
	{ "others", "👥", "Other accounts' files", "", "others" }, { "downloads", "⬇️", "Downloads", "yours, and what Linux apps download", "downloads" },
	{ "trash", "🗑️", "The Trash", "files waiting until the Trash is emptied", "trash" }, { "flatpak", "🐧", "Linux apps", "App Store apps and their data", "linux" }, { "steam", "🎮", "Steam's games", "inside the Steam app", "steam" },
	{ "wine", "🪟", "Windows apps", "programs for Windows and what they keep", "wine" },
	{ "debian", "🐧", "Linux (Debian)", ".deb packages and Windows programs (Wine)", "linux" }, { "games", "🕹️", "Emu's games", "", "emu" }, { "ai", "🦌", "Blitzen's model", "the offline assistant", "system" },
	{ "updates", "🔄", "The system", "Rudolf OS, and its spare copy for updates and going back", "system" }, { "appdata", "🧩", "Apps' settings and caches", "what apps keep in your home folder", "rest" },
	{ "rest", "⚙️", "Everything else", "the browser's cache, settings and logs", "rest" } };
static const char *const MINE[9][2] = { { "files", "files" }, { "home", "home" }, { "appdata", "appdata" }, { "wine", "wine" }, { "trash", "trash" }, { "downloads", "downloads" }, { "steam", "steam" }, { "games", "games" }, { "flatpak", "linux" } };
static int grp_of(const char *g) { for (int i = 0; i < NGRP; i++) if (!strcmp(GROUPS[i][0], g)) return i; return NGRP - 1; }
static const char *grp_col(int g) { return GROUPS[g][RUI.dark ? 3 : 2]; }
/* the bar (.stbar.sdb: .stseg parts, each its share of the bar's inside, 3 px at least, 2 px between) and the legend (.stleg: a
   wrapping row, 14 px between and 4 px between rows, of a 10 px swatch, the name and the size in bold, 12 px writing on 15 px lines) */
typedef struct { GtkWidget *bar, *leg; int n, g[NGRP]; double frac[NGRP], bytes[NGRP], total, lw; char *name[NGRP + 1], *size[NGRP + 1]; double lx[NGRP + 1], ly[NGRP + 1]; } SegBar;
static double seg_w(SegBar *b, int i, double W) { return fmax(3, b->frac[i] * (W - 2)); }
static gboolean segbar_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	SegBar *b = d; double W = gtk_widget_get_allocated_width(w) / s_z(), x = 1; s_rrect(cr, .5, .5, W - 1, 15, 7.5); rui_color(cr, "bg2", 1); cairo_fill_preserve(cr); rui_color(cr, "bd", 1); cairo_set_line_width(cr, 1); cairo_stroke(cr);
	cairo_save(cr); s_rrect(cr, 1, 1, W - 2, 14, 7); cairo_clip(cr);
	for (int i = 0; i < b->n; i++) { double sw = seg_w(b, i, W); hexc(cr, grp_col(b->g[i])); cairo_rectangle(cr, x, 1, sw, 14); cairo_fill(cr); x += sw + 2; }
	cairo_restore(cr); return FALSE;
}
static gboolean segbar_tip(GtkWidget *w, int x, int y, gboolean kb, GtkTooltip *tip, gpointer d)
{
	(void)y; (void)kb; SegBar *b = d; double W = gtk_widget_get_allocated_width(w) / s_z(), px = x / s_z(), cx = 1;
	for (int i = 0; i < b->n; i++) { double sw = seg_w(b, i, W); if (px >= cx && px < cx + sw + 2) { double p = b->total > 0 ? b->bytes[i] / b->total * 100 : 0; char pc[32];
			if (p >= 10) snprintf(pc, sizeof pc, "%.0f %%", p); else if (p >= .1) snprintf(pc, sizeof pc, "%.1f %%", p); else snprintf(pc, sizeof pc, "under 0.1 %%");
			char *t = g_strdup_printf("%s: %s (%s of the disk)", rui_tr(b->name[i]), b->size[i], pc); gtk_tooltip_set_text(tip, t); g_free(t); return TRUE; } cx += sw + 2; }
	return FALSE;
}
static double leg_item_w(SegBar *b, int i) { return 15 + tw(b->name[i], 12, 400) + 5 + tw(b->size[i], 12, 700); }
static double segleg_place(SegBar *b, double w) { double cx = 0, cy = 0; b->lw = w; if (b->n < 0) return 0; for (int i = 0; i <= b->n; i++) { double iw = leg_item_w(b, i); if (cx > 0 && cx + iw > w + .5) { cx = 0; cy += 15 + 4; } b->lx[i] = cx; b->ly[i] = cy; cx += iw + 14; } b->lw = w; return cy + 15; }
static double segbar_lay(void *d, double x, double y, double w) { SegBar *b = d; p_place(b->bar, x, y, w, 16); double h = segleg_place(b, w); p_place(b->leg, x, y + 16 + 6, w, h); return 16 + 6 + h + 4; }
static gboolean segleg_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	SegBar *b = d; double W = gtk_widget_get_allocated_width(w) / s_z(); if (fabs(W - b->lw) > .1) segleg_place(b, W);
	for (int i = 0; i <= b->n; i++) { double x = b->lx[i], y = b->ly[i];
		if (i < b->n) { s_rrect(cr, x, y + 2.5, 10, 10, 2); hexc(cr, grp_col(b->g[i])); cairo_fill(cr); }
		else { s_rrect(cr, x, y + 2.5, 10, 10, 2); rui_color(cr, "bg2", 1); cairo_fill(cr); s_rrect(cr, x + .5, y + 3, 9, 9, 1.5); rui_color(cr, "bd", 1); cairo_set_line_width(cr, 1); cairo_stroke(cr); }
		s_col(cr, "fg", 1); s_text(cr, b->name[i], x + 15, y, 12, 400, 0, 15); s_text(cr, b->size[i], x + 15 + tw(b->name[i], 12, 400) + 5, y, 12, 700, 0, 15); }
	return FALSE;
}
/* (v: each line's bytes, by LINES' order; total and free: the disk's) */
static void p_segbar(const double *v, double total, double freeb)
{
	SegBar *b = g_new0(SegBar, 1); b->total = total; double gb[NGRP] = { 0 }; for (int k = 0; k < NLINE; k++) gb[grp_of(LINES[k][4])] += v[k];
	for (int g = 0; g < NGRP; g++) if (gb[g] > 0) { int i = b->n++; b->g[i] = g; b->bytes[i] = gb[g]; b->frac[i] = total > 0 ? gb[g] / total : 0; b->name[i] = g_strdup(rui_tr(GROUPS[g][1])); b->size[i] = fmt_b(gb[g]); }
	if (total > 0) { b->name[b->n] = g_strdup(rui_tr("Free")); b->size[b->n] = fmt_b(freeb == freeb ? freeb : 0); } else b->n = -1;   /* (not measured yet: an empty bar and no legend, as the page) */
	b->bar = gtk_drawing_area_new(); g_signal_connect(b->bar, "draw", G_CALLBACK(segbar_draw), b); gtk_widget_set_has_tooltip(b->bar, TRUE); g_signal_connect(b->bar, "query-tooltip", G_CALLBACK(segbar_tip), b); p_put(b->bar); p_label_named("sdb", b->bar);
	b->leg = gtk_drawing_area_new(); g_signal_connect(b->leg, "draw", G_CALLBACK(segleg_draw), b); p_put(b->leg); p_label_named("stleg", b->leg);
	GString *a = g_string_new("What fills the disk"); for (int i = 0; i < b->n; i++) g_string_append_printf(a, "%s %s %s", i ? "," : ":", b->name[i], b->size[i]); if (b->n >= 0) g_string_append_printf(a, ", free %s", b->size[b->n]);
	AtkObject *ao = gtk_widget_get_accessible(b->bar); if (ao) atk_object_set_name(ao, a->str); g_string_free(a, TRUE);
	p_custom(segbar_lay, b, 0, 0);
}
static RuiJ *SDJ; static guint SDPOLL;
static gboolean sd_poll(gpointer d) { (void)d; RuiJ *j = get("storage"); if (!j) { SDPOLL = 0; return G_SOURCE_REMOVE; } int m = jb(j, "measuring"); rui_jfree(SDJ); SDJ = j; redraw(); if (!m) { SDPOLL = 0; return G_SOURCE_REMOVE; } return G_SOURCE_CONTINUE; }
static void sd_measure(void) { char er[200]; RuiJ *j = post("storage/measure", er, sizeof er); if (j) { rui_jfree(SDJ); SDJ = j; if (jb(j, "measuring") && !SDPOLL) SDPOLL = g_timeout_add(1500, sd_poll, NULL); } }
static void on_measure(GtkButton *b, gpointer d) { (void)b; (void)d; sd_measure(); redraw(); }
static void on_sda(GtkButton *b, gpointer d) { (void)b; const char *k = d;
	if (!strcmp(k, "files") || !strcmp(k, "home")) go("home", NULL); else if (!strcmp(k, "downloads")) go("dl", NULL); else if (!strcmp(k, "trash")) go("trash", NULL); else if (!strcmp(k, "flatpak")) go("applinux", NULL);
	else if (!strcmp(k, "steam")) go("steam", NULL); else if (!strcmp(k, "games")) go("emu", NULL); else if (!strcmp(k, "debian") || !strcmp(k, "wine")) set_show("apps"); }
static int my_disk_acct(void)
{
	RuiJ *o = set_ls_get("bd95user"); RuiJ *u = o ? rui_jprop(o, "x") : NULL; int d = 0; if (u && rui_jtype(u) == 3) { RuiJ *p = rui_jparse(rui_jsval(u)); RuiJ *a = rui_jprop(p, "accts");
		for (int i = 0; a && i < rui_jlen(a); i++) if (!strcmp(set_jstr(rui_jat(a, i), "id", ""), ACCT)) d = jb(rui_jat(a, i), "disk"); rui_jfree(p); }
	else if (u) { RuiJ *a = rui_jprop(u, "accts"); for (int i = 0; a && i < rui_jlen(a); i++) if (!strcmp(set_jstr(rui_jat(a, i), "id", ""), ACCT)) d = jb(rui_jat(a, i), "disk"); }
	rui_jfree(o); return d;
}
static void disk_sec(void)
{
	p_h4("On this computer's disk"); if (!SDJ) { SDJ = get("storage"); RuiJ *r = rui_jprop(SDJ, "result"); if (!r || set_now() - jnum(r, "time") > 600) sd_measure(); }
	RuiJ *r = rui_jprop(SDJ, "result"); double v[NLINE] = { 0 };
	if (r) { RuiJ *it = rui_jprop(r, "items"), *ac = rui_jprop(r, "accounts"), *me = NULL;   /* (storLines: this account's own, line by line; the other accounts' whole folders one line) */
		if (my_disk_acct()) for (int i = 0; ac && i < rui_jlen(ac); i++) if (!strcmp(set_jstr(rui_jat(ac, i), "id", ""), ACCT)) me = rui_jat(ac, i);
		for (int k = 0; k < NLINE; k++) { double x = jnum(it, LINES[k][0]); v[k] = x == x ? x : 0; }
		v[2] = 0; if (me) for (int m = 0; m < 9; m++) { double o = 0; for (int i = 0; ac && i < rui_jlen(ac); i++) { RuiJ *a = rui_jat(ac, i); if (a == me) continue; double x = jnum(a, MINE[m][1]); if (x == x) o += x; }
			for (int k = 0; k < NLINE; k++) if (!strcmp(LINES[k][0], MINE[m][0])) v[k] = fmax(0, v[k] - o); v[2] += o; } }
	if (!r) { p_label_named("sdm", p_msg(jb(SDJ, "measuring") ? "Measuring… (a large Steam library takes a little while)" : SDJ ? "Not measured yet." : "Measuring…", 0)); p_segbar(v, 0, 0); }
	else { RuiJ *dk = rui_jprop(r, "disk"); double u = jnum(dk, "used"), t = jnum(dk, "total"), f = jnum(dk, "free"); char *a = fmt_b(u == u ? u : 0), *b = fmt_b(t == t ? t : 0), *c = fmt_b(f == f ? f : 0), tm[32]; time_t tt = (time_t)jnum(r, "time"); struct tm lt; localtime_r(&tt, &lt); strftime(tm, sizeof tm, "%I:%M %p", &lt);
		char *m = g_strdup_printf("%s used of %s · %s free · measured %s%s", a, b, c, tm, jb(SDJ, "measuring") ? " · measuring again…" : ""); p_label_named("sdm", p_msg(m, 0)); g_free(m); g_free(a); g_free(b); g_free(c);
		p_segbar(v, t == t ? t : 0, f); }
	NTab *t = ntab(4);
	if (r) {
		int ord[NLINE], n = 0; for (int k = 0; k < NLINE; k++) if (v[k] > 0) ord[n++] = k;
		for (int i = 1; i < n; i++) for (int j = i; j > 0 && v[ord[j]] > v[ord[j - 1]]; j--) { int x = ord[j]; ord[j] = ord[j - 1]; ord[j - 1] = x; }
		double mx = n ? v[ord[0]] : 1;
		for (int i = 0; i < n; i++) { int k = ord[i]; TRow *w = nrow(t); w->c[0].k = C_LINE; w->c[0].icon = g_strdup(LINES[k][1]); w->c[0].b = g_strdup(LINES[k][2]); w->c[0].s = g_strdup(LINES[k][3]);
			w->c[1].k = C_BAR; w->c[1].frac = fmax(.01, v[k] / mx); w->c[1].col = grp_col(grp_of(LINES[k][4])); char *s = fmt_b(v[k]); ctext(&w->c[2], s); w->c[2].right = 1; g_free(s); w->c[3].k = C_BTN;
			const char *l = !strcmp(LINES[k][0], "files") || !strcmp(LINES[k][0], "home") || !strcmp(LINES[k][0], "downloads") ? "Open" : !strcmp(LINES[k][0], "trash") ? "Open the Trash" : !strcmp(LINES[k][0], "flatpak") || !strcmp(LINES[k][0], "debian") || !strcmp(LINES[k][0], "wine") ? "Manage"
				: !strcmp(LINES[k][0], "steam") && *set_jstr(SNAP, "steam", "") ? "Open Steam" : !strcmp(LINES[k][0], "games") && *set_jstr(SNAP, "emu", "") ? "Open Emu" : NULL;
			if (l) { w->c[3].w = rui_button(l, 0); g_signal_connect(w->c[3].w, "clicked", G_CALLBACK(on_sda), (gpointer)LINES[k][0]); p_put(w->c[3].w); char nm[24]; snprintf(nm, sizeof nm, "sda_%s", LINES[k][0]); p_label_named(nm, w->c[3].w); } } }
	p_custom(ntab_lay, t, 0, 0);
	BRow *b = g_new0(BRow, 1); bbtn(b, "Measure again", 0, G_CALLBACK(on_measure), NULL, "sda"); p_custom(brow_lay, b, 14, 0);
}

/* ================================================================== The Trash (storage56.js's): how long items stay (bd95trauto:ACCT) */
static int TRDEL_ASKED;
static void on_trad(const char *v, void *d) { (void)d; char k[120]; snprintf(k, sizeof k, "bd95trauto:%s", ACCT); set_ls_set(k, v); set_note("svj %s %s", k, v); TRDEL_ASKED = 1; snap_ask("trauto", NULL); }
typedef struct { GtkWidget *a, *s; } TradRow;
static double trad_lay(void *d, double x, double y, double w)
{
	(void)w; TradRow *r = d; const char *t = "Delete items in the Trash for good once they are older than"; double lw = tw(t, 13, 400); p_place(r->a, x, y, lw + 2, 25); p_place(r->s, x + lw + sp_w(), y, 0, 0); return 25;
}
static gboolean trad_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)w; (void)d; s_col(cr, "fg", 1); s_text(cr, "Delete items in the Trash for good once they are older than", 0, 5, 13, 400, 0, 15); return FALSE; }
static void trash_sec(void)
{
	p_h4("The Trash"); double n = jnum(SNAP, "trN"), b = jnum(SNAP, "trB"); GString *m = g_string_new(NULL); double del = jnum(SNAP, "trDel");
	if (TRDEL_ASKED && del == del && del > 0) g_string_append_printf(m, "%.0f old item%s deleted. ", del, del == 1 ? " was" : "s were");
	if (n > 0) { char *s = fmt_b(b); g_string_append_printf(m, "%.0f item%s in your Trash, %s.", n, n == 1 ? "" : "s", s); g_free(s); } else g_string_append(m, "Your Trash is empty.");
	p_label_named("tras", p_msg_m(m->str, 0, 10, 13)); g_string_free(m, TRUE);
	static const char *const V[5] = { "0", "1", "14", "30", "60" }, *const L[5] = { "Never", "1 day", "14 days", "30 days", "60 days" };
	double days = jnum(SNAP, "trAuto"); char cur[16]; snprintf(cur, sizeof cur, "%.0f", days == days ? days : 0);
	TradRow *r = g_new0(TradRow, 1); r->a = gtk_drawing_area_new(); g_signal_connect(r->a, "draw", G_CALLBACK(trad_draw), NULL); p_put(r->a); r->s = s_select(V, L, 5, cur, on_trad, NULL); s_select_width(r->s, 0); p_put(r->s); p_label_named("trad", r->s);
	if (!ACCT[0] || jb(SNAP, "guest")) gtk_widget_set_sensitive(r->s, FALSE);
	p_custom(trad_lay, r, 0, 0); p_custom_find("Delete items in the Trash for good once they are older than", 0);
}

/* ================================================================== Files saved by apps (1.6.5, docs/plan-1.6.5.md Part 27; appsave165.js's): bd95savewhere:ACCT */
static const char SVW_L[] = "When an app saves a file";
static void on_svws(const char *v, void *d) { (void)d; char k[120]; snprintf(k, sizeof k, "bd95savewhere:%s", ACCT); set_ls_set(k, v); set_note("svj %s %s", k, v); }
static double svw_lay(void *d, double x, double y, double w) { (void)w; TradRow *r = d; double lw = tw(SVW_L, 13, 400); p_place(r->a, x, y, lw + 2, 25); p_place(r->s, x + lw + sp_w(), y, 0, 0); return 25; }
static gboolean svw_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)w; (void)d; s_col(cr, "fg", 1); s_text(cr, SVW_L, 0, 5, 13, 400, 0, 15); return FALSE; }
static void saves_sec(void)
{
	p_h4("Files saved by apps");
	p_label_named("svwm", p_msg_m("Songs fit in Music, pictures in Pictures, videos in Videos and documents in Documents. A file that fits none of them, such as a game's save or a backup, is always asked about, and so is a key or a password. What a website downloads in Oracle goes to Downloads.", 0, 10, 13));
	static const char *const V[3] = { "1", "2", "3" }, *const L[3] = { "Ask where, starting in the folder that fits", "Save it in the folder that fits", "Ask the first time for each app, then save there" };
	char k[120]; snprintf(k, sizeof k, "bd95savewhere:%s", ACCT); RuiJ *c = set_ls_get(k); const double m = jnum(c, "x"); const char *cur = m == 2 ? "2" : m == 3 ? "3" : "1";
	TradRow *r = g_new0(TradRow, 1); r->a = gtk_drawing_area_new(); g_signal_connect(r->a, "draw", G_CALLBACK(svw_draw), NULL); p_put(r->a); r->s = s_select(V, L, 3, cur, on_svws, NULL); s_select_width(r->s, 0); p_put(r->s); p_label_named("svws", r->s); rui_jfree(c);
	if (!ACCT[0] || jb(SNAP, "guest")) gtk_widget_set_sensitive(r->s, FALSE);
	p_custom(svw_lay, r, 0, 0); p_custom_find(SVW_L, 0);
}

/* ================================================================== Rudolf OS's own partition (1.6.4, docs/plan-1.6.4.md Part 9, item 1;
   grow64.js): its size from grow.sh's plan (install/grow-plan: "part N FIRST LAST MIB"), and Make Rudolf OS larger…, which is
   allowed only where the plan can be done and opens the page's own window in a page of one action ("storgo grow"), so it looks
   and works exactly as in Chromium; when that window's grow ends the row is read again (grow_tick), as the page's growRefresh
   does. No drive is named: only the RUDOLFDATA Rudolf OS runs from can be grown. */
static RuiJ *GROW;
static int grow_mib(double *mib)
{
	char **ls = g_strsplit(set_jstr(GROW, "plan", ""), "\n", -1); *mib = -1; int has = 0;
	for (int i = 0; ls[i] && !has; i++) { long long a, b, m; if (!strncmp(ls[i], "part ", 5) && sscanf(ls[i], "part %*d %lld %lld %lld", &a, &b, &m) == 3) { *mib = (double)m; has = 1; } }
	g_strfreev(ls); return has;
}
static char *grow_gb(double mib) { double v = mib / 1024; return v >= 10 ? g_strdup_printf("%.0f GB", v) : g_strdup_printf("%.1f GB", v); }
static char *grow_words(const char *t, int why)   /* (the plan without the lines meant for the page; why: not the size's line again) */
{
	GString *o = g_string_new(NULL); char **ls = g_strsplit(t ? t : "", "\n", -1); int n = 0;
	int lines = 0; for (int i = 0; ls[i]; i++) { char *l = g_strstrip(ls[i]); if (*l && !g_regex_match_simple("^(part|after|other|table) ", l, 0, 0)) lines++; }
	for (int i = 0; ls[i]; i++) { char *l = ls[i]; if (!*l || g_regex_match_simple("^(part|after|other|table) ", l, 0, 0)) continue; if (why && lines > 1 && !n++) continue; if (o->len) g_string_append_c(o, '\n'); g_string_append(o, l); }   /* (growWhy: the first line left out only when there are more) */
	g_strfreev(ls); char *r = g_strdup(o->str); g_string_free(o, TRUE); return r;
}
/* (the job that window starts, followed here too: when it ends the row is read again, so it shows the partition's new size, as
   grow64.js's growRefresh does in Chromium. A job still recorded from an earlier grow is not taken for this one: only a grow
   seen running, then ended, counts; nothing asked of it in ten minutes means its window was closed) */
static guint GROWT; static int GROWN, GROWSEEN;
static gboolean grow_tick(gpointer d)
{
	(void)d; RuiJ *j = get("job"); if (!j) { GROWT = 0; return G_SOURCE_REMOVE; }
	int mine = !strcmp(set_jstr(j, "name", ""), "grow"), run = jb(j, "running"); double st = jnum(j, "status"); rui_jfree(j);
	if (mine && run) GROWSEEN = 1;
	if (GROWSEEN && !run) { GROWT = 0; set_note("grow done %.0f", st); if (!strcmp(set_page(), "stor")) redraw(); return G_SOURCE_REMOVE; }
	if (!GROWSEEN && ++GROWN > 600) { GROWT = 0; return G_SOURCE_REMOVE; }   /* (its window was closed: nothing was grown) */
	return G_SOURCE_CONTINUE;
}
/* (straight to the page's window, as Chromium's button does: its one administrator prompt is the window's own, before anything is
   changed, and rudolfd checks it. A prompt here as well asked for the password twice on Native and once on Chromium.) */
static void on_grow(GtkButton *b, gpointer d) { (void)b; (void)d; rui_shell(SW, "storgo grow"); set_note("storgo grow"); GROWSEEN = 0; GROWN = 0; if (!GROWT) GROWT = g_timeout_add(1000, grow_tick, NULL); }
static void grow_sec(void)
{
	if (!GROW) return; const char *plan = set_jstr(GROW, "plan", ""); double mib = 0;
	/* (growPaint: no partition in the plan, its words or "could not be read", a div.msg: 10 px above, none below) */
	if (!grow_mib(&mib)) { char *w = grow_words(plan, 0); p_label_named("grow", p_msg_m(*w ? w : "Rudolf OS's partition could not be read.", 0, 10, 0)); g_free(w); return; }
	char *g = grow_gb(mib), *t = g_strdup_printf("Rudolf OS's partition: %s", g); g_free(g);
	Acr *a = acr(); GtkWidget *b = acr_row(a, t, "Make Rudolf OS larger…", G_CALLBACK(on_grow), NULL, "grow"); p_custom(acr_lay, a, 0, 0); g_free(t);
	if (b) gtk_widget_set_sensitive(b, jb(GROW, "can"));
	if (!jb(GROW, "can")) { char *w = grow_words(plan, 1); p_msg_m(w, 0, 10, 0); g_free(w); }
}

/* ================================================================== Backup (storPanel's, with stick30.js's Back up to a USB stick) */
static RuiJ *INFO, *DISKS, *UST, *IMGS;
/* the disc images in the signed-in account's Downloads (install/images): Make a stick's choices */
static RuiJ *stk_imgs(void) { char p[160]; char *e = g_uri_escape_string(ACCT, NULL, FALSE); snprintf(p, sizeof p, "install/images%s%s", ACCT[0] ? "?acct=" : "", ACCT[0] ? e : ""); g_free(e); return get(p); }
static const char *own_disk(char *b, size_t n)   /* (stkDisk(info.mediaDev)) */
{
	const char *m = set_jstr(INFO, "mediaDev", ""); if (!strncmp(m, "/dev/", 5)) m += 5; snprintf(b, n, "%s", m);
	if (g_regex_match_simple("^(nvme\\d+n\\d+|mmcblk\\d+)p\\d+$", b, 0, 0)) *strrchr(b, 'p') = 0; else if (g_regex_match_simple("^(sd|vd)[a-z]+\\d+$", b, 0, 0)) { char *p = b + strlen(b); while (p > b && g_ascii_isdigit(p[-1])) *--p = 0; }
	return b;
}
/* Back up here's steps under the button, as the page shows them (.stkbm): the page of one action that writes the backup keeps each
   step in bd95stkbm:ACCT; the button stays greyed until the last one */
static char *STKBM; static double STKBM_T; static guint STKBM_POLL, STKBM_N;
static RuiJ *stkbm_get(void) { char k[120]; snprintf(k, sizeof k, "bd95stkbm:%s", ACCT); RuiJ *o = set_ls_get(k); RuiJ *x = o ? rui_jprop(o, "x") : NULL;
	char *s = NULL; if (x) { GString *b = g_string_new(NULL); set_jw(b, x); s = g_string_free(b, FALSE); } rui_jfree(o); RuiJ *r = s ? rui_jparse(s) : NULL; g_free(s); return r; }
static gboolean stkbm_poll(gpointer d)
{
	(void)d; RuiJ *j = stkbm_get(); double t = jnum(j, "t"); int done = 0, ch = 0;
	if (t == t && t > STKBM_T) { STKBM_T = t; g_free(STKBM); STKBM = g_strdup(set_jstr(j, "m", "")); done = jb(j, "done"); ch = 1; }
	rui_jfree(j); if (done || ++STKBM_N > 2400) { STKBM_POLL = 0; ch = 1; }   /* (20 minutes at most) */
	if (ch && !strcmp(set_page(), "stor")) redraw();
	return STKBM_POLL ? G_SOURCE_CONTINUE : G_SOURCE_REMOVE;
}
static void on_stkbak(GtkButton *b, gpointer d)
{
	(void)b; RuiJ *j = stkbm_get(); STKBM_T = jnum(j, "t"); if (STKBM_T != STKBM_T) STKBM_T = 0; rui_jfree(j);
	g_free(STKBM); STKBM = g_strdup("Making the backup…"); STKBM_N = 0; go("stkbak", d); if (!STKBM_POLL) STKBM_POLL = g_timeout_add(500, stkbm_poll, NULL); redraw();
}
static void backup_sec(void)
{
	p_h4("Backup"); p_msg_m("A backup contains every account's files (still encrypted), settings and apps.", 0, 10, 13);
	p_msg_m("\x03<b>Back up everything</b>: a backup file to keep somewhere safe (another drive, a stick, the cloud); restore it here or on another Rudolf OS.", 0, 10, 13);
	BRow *r = g_new0(BRow, 1); bbtn(r, "Back up everything…", 1, G_CALLBACK(on_go), "backup", "bk"); bbtn(r, "Restore a backup…", 0, G_CALLBACK(on_go), "restore", "rs"); p_custom(brow_lay, r, 14, 0);
	if (INFO) { char *t; if (jb(INFO, "live")) t = g_strdup("Running live: nothing is kept after you shut down. Install Rudolf OS or add a RUDOLFDATA partition to keep your work.");
		else { char *f = fmt_b(jnum(INFO, "persistFree")), *a = fmt_b(jnum(INFO, "persistTotal")); t = g_strdup_printf("Saved on the RUDOLFDATA partition: %s free of %s.", f, a); g_free(f); g_free(a); }
		p_label_named("sti3", p_msg(t, 0)); g_free(t); } else p_msg("", 0);
	p_msg_m("\x03<b>Back up to a USB stick</b>: the same backup, written straight to a plugged-in drive (in its RUDOLF-BACKUP folder, with a checksum). Use it before reinstalling or when moving to a new computer: a new Rudolf OS finds it and offers to restore it when it first starts.", 0, 10, 13);
	char od[64]; own_disk(od, sizeof od); RuiJ *dl = rui_jprop(DISKS, "disks"); Acr *a = NULL; int nb = 0;
	for (int i = 0; dl && i < rui_jlen(dl); i++) { RuiJ *k = rui_jat(dl, i); if (!jb(k, "removable") || !strcmp(set_jstr(k, "name", ""), od)) continue; RuiJ *ps = rui_jprop(k, "partitions");
		for (int q = 0; ps && q < rui_jlen(ps); q++) { RuiJ *p = rui_jat(ps, q); const char *fs = set_jstr(p, "fs", ""), *lb = set_jstr(p, "label", "");
			if (!*fs || !strcmp(fs, "iso9660") || !strcmp(fs, "swap") || !strcmp(lb, "RUDOLFDATA") || !strcmp(lb, "RUDOLF EFI")) continue;
			if (!a) a = acr(); char *g = gb(jnum(p, "bytes")), *t = g_strdup_printf("🔌 %s — %s — %s (%s)", *lb ? lb : set_jstr(p, "name", ""), *set_jstr(k, "model", "") ? set_jstr(k, "model", "") : "USB drive", g, fs), nm[16];
			snprintf(nm, sizeof nm, "stkb%d", nb++); { GtkWidget *x = acr_row(a, t, "Back up here", G_CALLBACK(on_stkbak), g_strdup(set_jstr(p, "name", "")), nm); if (x && STKBM_POLL) gtk_widget_set_sensitive(x, FALSE); } g_free(g); g_free(t); } }
	if (a) p_custom(acr_lay, a, 0, 0); else p_msg_m("Plug in a USB stick or drive to back up to.", 0, 10, 13);
	p_msg(STKBM ? STKBM : "", 0); if (STKBM) set_note("stkbm shown %s", STKBM);
	p_msg_m("\x03<b>A Rudolf OS stick with your files</b>: Update and recovery › Make a Rudolf OS USB stick, with “Also copy my files and settings”. Use it to take Rudolf OS itself, with your files, to another computer.", 0, 10, 13);
}

/* ================================================================== Make a Rudolf OS USB stick (stick30.js stkSection 'make')
   (1.6.3, the owner, 2026-11-29: in Update and recovery alone, not in Backup too: page_upd calls stick_sec_upd) */
static void stk_redraw(void) { set_show_keep("upd"); }
static const char *const BOOTOLD = "This computer started from a disc made before Rudolf OS supported Secure Boot (1.2.2). A stick made from it will not start with Secure Boot on: choose a downloaded image instead.";
static char *SKV;          /* (the choice: "@address", "" this Rudolf OS, or an image's path) */
static int SKF, SKBUSY;    /* (Also copy my files; a stick being made) */
static char *SKPT, *SKOK, *SKJ; static double SKP = -1;   /* (the progress line, the end's line, the job's lines; the bar's percent, <0 hidden) */
static RuiJ *img_of(const char *v) { RuiJ *l = rui_jprop(IMGS, "images"); for (int i = 0; v && *v && l && i < rui_jlen(l); i++) if (!strcmp(set_jstr(rui_jat(l, i), "path", ""), v)) return rui_jat(l, i); return NULL; }
static char *img_label(RuiJ *x) { double p = jnum(x, "parts"); return p == p && p ? g_strdup_printf("%s (%.0f parts, not joined yet)", set_jstr(x, "name", ""), p) : g_strdup(set_jstr(x, "name", "")); }
static char *stk_what(const char *v)
{
	if (!strcmp(v, "@address")) return g_strdup("The newest Rudolf OS from the update address, downloaded first and checked against its signature; then the same as below.");
	if (!*v) return g_strdup_printf("This Rudolf OS as it is on this computer%s: the stick starts on its own on any computer and keeps its own files.", jb(INFO, "updateInstalled") ? ", with its updates" : "");
	RuiJ *im = img_of(v); const char *n = im ? set_jstr(im, "name", "") : strrchr(v, '/') ? strrchr(v, '/') + 1 : v;
	if (im && g_regex_match_simple("-boot\\.iso$", n, G_REGEX_CASELESS, 0)) return g_strdup_printf("Boot files only (%s): the start-up files come from that image, and Rudolf OS itself from this computer.", n);
	return g_strdup_printf("A whole disc image (%s): everything on the stick comes from that file.", n);
}
static char *too_small(RuiJ *k) { double b = jnum(k, "bytes"); RuiJ *im = img_of(SKV); if (b < 1.8e9) return g_strdup("Too small: Rudolf OS needs a stick of at least 1.8 GB. Nothing is written.");
	double ib = im ? jnum(im, "bytes") : NAN; if (ib == ib && ib && b < ib + 256e6) { char *g = gb(ib + 256e6), *t = g_strdup_printf("Too small for %s: it needs about %s. Nothing is written.", set_jstr(im, "name", ""), g); g_free(g); return t; } return NULL; }
static void on_stks(const char *v, void *d) { (void)d; g_free(SKV); SKV = g_strdup(v); stk_redraw(); }
static void on_stkf(int on, void *d) { (void)d; SKF = on; }
/* (STK_STEPS: the job's lines as the bar's steps) */
static const struct { const char *re; int v; const char *w; } STEPS[] = { { "^Getting the latest", 2, "Downloading the latest Rudolf OS" }, { "^Step 1/5", 5, "Writing Rudolf OS to the stick" }, { "^Step 2/5", 45, "Checking what was written" },
	{ "^The copy matches", 70, "Checked: the copy matches" }, { "^Step 3/5", 72, "Making its partitions" }, { "^Step [45]/5", 78, "Making its partitions" },
	/* (1.6.3, the Dell: stick30.js's, the system's copy said) */ { "^Copying the installed system|^Copying this Rudolf OS's installed updates", 80, "Copying its system: the longest step (several minutes on a slow stick)" },
	{ "^Checking the installed system", 84, "Checking its system" }, { "^Copying the official recovery system|^The stick's Recovery mode", 86, "Adding the official recovery system" },
	{ "^Checking the new stick", 88, "Checking the new stick" }, { "^Copying your files", 92, "Copying your files and settings" }, { "^Done:", 100, "Done" } };
static char *SKLAB; static int SKCHK; static double SKT0; static char SKDISK[32];
static void stk_show(void) { double s = set_now() - SKT0; char left[64] = ""; if (SKP >= 5 && SKP < 100 && s >= 10) { int r = (int)fmax(1, round(s * (100 - SKP) / SKP / 60)); snprintf(left, sizeof left, " · about %d minute%s left", r, r == 1 ? "" : "s"); }
	g_free(SKPT); SKPT = g_strdup_printf("%s (%.0f %%)%s", SKLAB ? SKLAB : "Starting…", SKP, left); }
static int SKSEEN;
static gboolean stk_tick(gpointer d)
{
	(void)d; RuiJ *j = get("job"); if (!j) return G_SOURCE_CONTINUE; const char *log = set_jstr(j, "log", ""); char **ls = g_strsplit(log, "\n", -1); int n = g_strv_length(ls);
	for (; SKSEEN < n - 1; SKSEEN++) { const char *l = ls[SKSEEN]; for (guint i = 0; i < G_N_ELEMENTS(STEPS); i++) if (g_regex_match_simple(STEPS[i].re, l, 0, 0) && STEPS[i].v >= SKP) { SKP = STEPS[i].v; g_free(SKLAB); SKLAB = g_strdup(STEPS[i].w); if (STEPS[i].v == 70) SKCHK = 1; } }
	g_strfreev(ls); g_free(SKJ); SKJ = g_strdup(log); stk_show();
	double st = jnum(j, "status"); if (!jb(j, "running") && st == st && st >= 0) { int ok = st == 0; if (ok) { SKP = 100; g_free(SKLAB); SKLAB = g_strdup("Done"); stk_show(); }
		g_free(SKOK); SKOK = g_strdup(ok ? (SKCHK ? "✅ Checked: what is on the stick matches. It is safe to remove the stick now." : "✅ It is safe to remove the stick now.") : "❌ The stick could not be made (see the messages below). A stick that was being written is cleared, so it is never left half-made.");
		char *ll = g_strstrip(g_strdup(log)), *p = strrchr(ll, '\n');
		if (ok) { char *b = g_strdup_printf("%s can be removed. Start a computer from it with its boot menu (Esc or F8 on ASUS, often F12); Recovery mode on it starts this computer's Rudolf OS with safe settings.%s", SKDISK, strstr(log, "Warning: the stick gets this drive") ? " (Its boot files are older than this system: connect to the internet and make it again for Recovery mode.)" : ""); set_notify("The Rudolf OS USB stick is ready", b, 0); g_free(b); }
		else set_notify("The stick could not be made", *ll ? (p ? p + 1 : ll) : "See Settings › Storage and backup.", 1);
		g_free(ll); SKBUSY = 0; rui_jfree(j); stk_redraw(); return G_SOURCE_REMOVE; }
	rui_jfree(j); stk_redraw(); return G_SOURCE_CONTINUE;
}
static void stk_go(RuiJ *k)
{
	char *e = g_uri_escape_string(SKV, NULL, FALSE), *p = g_strdup_printf("mkstick?disk=%s&confirm=%s&image=%s&files=%d", set_jstr(k, "name", ""), set_jstr(k, "name", ""), e, SKF ? 1 : 0), er[400]; g_free(e);
	SKBUSY = 1; g_free(SKJ); SKJ = g_strdup(""); g_free(SKOK); SKOK = NULL; SKP = 0; g_free(SKLAB); SKLAB = NULL; SKCHK = 0; SKSEEN = 0; SKT0 = set_now(); snprintf(SKDISK, sizeof SKDISK, "%s", set_jstr(k, "name", "")); stk_show();
	RuiJ *j = post(p, er, sizeof er); g_free(p); if (!j) { SKBUSY = 0; SKP = -1; g_free(SKJ); SKJ = g_strdup(er); stk_redraw(); return; } rui_jfree(j); stk_redraw(); g_timeout_add(900, stk_tick, NULL);
}
/* (stkConfirm: the administrator types the size shown) */
static void cf_changed(GtkEditable *e, gpointer d) { char *v = g_strstrip(g_ascii_strup(gtk_entry_get_text(GTK_ENTRY(e)), -1)), *w = g_ascii_strup(d, -1); GRegex *re = g_regex_new("\\s+", 0, 0, NULL); char *v2 = g_regex_replace_literal(re, v, -1, 0, " ", 0, NULL); g_regex_unref(re);
	gtk_dialog_set_response_sensitive(GTK_DIALOG(gtk_widget_get_toplevel(GTK_WIDGET(e))), GTK_RESPONSE_OK, !strcmp(v2, w)); g_free(v); g_free(v2); g_free(w); }
static int stk_confirm(RuiJ *k)
{
	char *sz = gb(jnum(k, "bytes")); GtkWidget *dl = gtk_dialog_new_with_buttons(rui_tr("Erase this drive?"), GTK_WINDOW(SW->win), GTK_DIALOG_MODAL | GTK_DIALOG_DESTROY_WITH_PARENT, rui_tr("Cancel"), GTK_RESPONSE_CANCEL, rui_tr("Erase and make the stick"), GTK_RESPONSE_OK, NULL);
	GtkWidget *ca = gtk_dialog_get_content_area(GTK_DIALOG(dl)); gtk_container_set_border_width(GTK_CONTAINER(ca), 12);
	GString *pl = g_string_new(NULL); RuiJ *ps = rui_jprop(k, "partitions"); for (int i = 0; ps && i < rui_jlen(ps); i++) { RuiJ *p = rui_jat(ps, i); const char *fs = set_jstr(p, "fs", ""), *lb = set_jstr(p, "label", ""); if (!*fs) continue; if (pl->len) g_string_append(pl, ", "); if (*lb) g_string_append_printf(pl, "“%s” (%s)", lb, fs); else g_string_append(pl, fs); }
	char *t1 = g_strdup_printf("%s — %s — %s", set_jstr(k, "name", ""), *set_jstr(k, "model", "") ? set_jstr(k, "model", "") : "USB drive", sz), *t2 = pl->len ? g_strdup_printf("Everything on it is erased: %s, with its files and name. If it is open in File Explorer, Rudolf OS closes it first.", pl->str) : g_strdup("Everything on it is erased."), *t3 = g_strdup_printf("To go on, type its size: %s", sz);
	const char *ts[3] = { t1, t2, t3 }; for (int i = 0; i < 3; i++) { GtkWidget *l = gtk_label_new(ts[i]); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); gtk_label_set_max_width_chars(GTK_LABEL(l), 60); gtk_box_pack_start(GTK_BOX(ca), l, FALSE, FALSE, 4); }
	GtkWidget *e = rui_entry(NULL); g_signal_connect(e, "changed", G_CALLBACK(cf_changed), sz); gtk_widget_set_size_request(e, (int)lround(120 * s_z()), -1); gtk_widget_set_halign(e, GTK_ALIGN_START); gtk_box_pack_start(GTK_BOX(ca), e, FALSE, FALSE, 4);
	gtk_dialog_set_response_sensitive(GTK_DIALOG(dl), GTK_RESPONSE_OK, FALSE); gtk_widget_show_all(dl); p_label_named("stki", e); set_note("ask stkconfirm %s", sz); set_state_soon();
	int ok = gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_OK; gtk_widget_destroy(dl); g_free(t1); g_free(t2); g_free(t3); g_string_free(pl, TRUE); g_free(sz); return ok;
}
static RuiJ *SKK;   /* (the drive being asked about) */
static void stk_allowed(int ok, void *d) { (void)d; if (!ok || !SKK) return; if (!stk_confirm(SKK)) return; stk_go(SKK); }
static void stk_make(RuiJ *k)
{
	SKK = k; char *g = gb(jnum(k, "bytes")), *r = g_strdup_printf("Make a Rudolf OS USB stick on %s (%s, %s). Everything on it is erased.", set_jstr(k, "name", ""), set_jstr(k, "model", ""), g); set_note("elevate %s", r); rui_elevate_for(SW, r, "mkstick", stk_allowed, NULL); g_free(g); g_free(r);
}
static void other_ok(int ok, void *d) { (void)d; if (ok && SKK) stk_make(SKK); }
static void on_stkmake(GtkButton *b, gpointer d)
{
	(void)b; RuiJ *dl = rui_jprop(DISKS, "disks"), *k = NULL; for (int i = 0; dl && i < rui_jlen(dl); i++) if (!strcmp(set_jstr(rui_jat(dl, i), "name", ""), d)) k = rui_jat(dl, i); if (!k) return; char *ts = too_small(k); if (ts) { g_free(ts); return; }
	if (strcmp(SKV, "@address")) { stk_make(k); return; }
	/* (the update address's release checked first, as Settings' Check this address; another person's build said so before anything is erased) */
	const char *url = set_jstr(UST, "url", ""); char *e = g_uri_escape_string(url, NULL, FALSE), *p = g_strdup_printf("sys/urlcheck?url=%s", e), er[400]; g_free(e); g_free(SKJ); SKJ = g_strdup_printf("Checking %s …", url); stk_redraw();
	RuiJ *ck = post(p, er, sizeof er); g_free(p); if (!ck) { g_free(SKJ); SKJ = g_strdup(er); stk_redraw(); return; }
	GString *L = g_string_new(NULL); RuiJ *ln = rui_jprop(ck, "lines"); int noboot = 0;
	for (int i = 0; ln && i < rui_jlen(ln); i++) { RuiJ *x = rui_jat(ln, i); const char *lv = rui_jsval(rui_jat(x, 0)) ? rui_jsval(rui_jat(x, 0)) : "", *t = rui_jsval(rui_jat(x, 1)) ? rui_jsval(rui_jat(x, 1)) : "";
		g_string_append_printf(L, "%s%s%s", i ? "\n" : "", !strcmp(lv, "ok") ? "✅ " : !strcmp(lv, "warn") ? "⚠️ " : "❌ ", t); if (strstr(t, "no boot image")) noboot = 1; }
	g_free(SKJ); SKJ = g_string_free(L, FALSE); stk_redraw(); const char *key = set_jstr(ck, "key", "");
	if (!jb(ck, "good") && strcmp(key, "other")) { set_notify("Make a stick", "The update address is not set up properly (see the lines above), so no stick is made from it.", 1); rui_jfree(ck); return; }
	if (noboot) { set_notify("Make a stick", "That release has no boot image, so a stick cannot be made from it.", 1); rui_jfree(ck); return; }
	if (!strcmp(key, "other")) { SKK = k; char *r = g_strdup_printf("This is another build of Rudolf OS (Rudolf OS %s, key %s), from %s. The stick will get its updates from there, not from this computer's. With Secure Boot on it starts only where its maker's Secure Boot key is trusted. Its Recovery mode is the official Rudolf OS. Make the stick with it?", set_jstr(ck, "version", ""), set_jstr(ck, "fpr", ""), url);
		rui_elevate(SW, r, other_ok, NULL); g_free(r); rui_jfree(ck); return; }
	rui_jfree(ck); stk_make(k);
}
static char *stk_info_text(RuiJ *j)
{
	if (!j || !jb(j, "rudolf") || !rui_jprop(j, "info")) return NULL; RuiJ *i = rui_jprop(j, "info"); char v[4][80]; const char *ks[4] = { "image", "system", "rescue", "" };
	for (int q = 0; q < 3; q++) { RuiJ *x = rui_jprop(i, ks[q]); const char *ver = set_jstr(x, "version", ""); snprintf(v[q], sizeof v[q], *ver ? "Rudolf OS %s" : "Rudolf OS", ver); }
	int sys = rui_jprop(i, "system") && rui_jtype(rui_jprop(i, "system")) == 5, res = rui_jprop(i, "rescue") && rui_jtype(rui_jprop(i, "rescue")) == 5;
	if (!jb(i, "bootonly")) { if (sys) return g_strdup_printf("On it: a whole disc image (%s), updated to %s. It starts on its own.", v[0], v[1]); return g_strdup_printf("On it: a whole disc image (%s). It starts on its own.", v[0]); }
	if (sys && res) return g_strdup_printf("On it: a full rescue stick, %s, with its rescue system (%s).", v[1], v[2]);
	if (sys) return g_strdup_printf("On it: %s, without a rescue system (made before 1.5.8). Make it again to add one.", v[1]);
	if (res) return g_strdup_printf("On it: only its rescue system (%s) can start. Make it again.", v[2]);
	return g_strdup_printf("On it: boot files only (%s), with no system: it cannot start on its own. Make it again.", v[0]);
}
static void stick_sec(void);
static void on_fmt(GtkButton *b, gpointer d);   /* (Part 16: Format…, defined with the block below page_stor's page) */
void stick_sec_upd(void)
{
	rui_jfree(INFO); INFO = get("info"); rui_jfree(DISKS); DISKS = get("disks"); rui_jfree(UST); UST = get("sys/status"); rui_jfree(IMGS); IMGS = stk_imgs();
	stick_sec();
}
static void stick_sec(void)
{
	p_h4("Make a Rudolf OS USB stick");
	p_msg_m("Puts Rudolf OS on a USB stick or memory card (1.8 GB or more) that starts on any computer and keeps its files. Everything on that drive is erased.", 0, 10, 13);
	p_msg_m("\x03It is also a <b>rescue stick</b> for this computer: start from it and choose <b>Recovery mode</b> in its menu to start this computer's own Rudolf OS with safe settings (the Chromium desktop engine, no shell, safe graphics); a normal start runs the stick's own Rudolf OS. The stick gets the boot files of this Rudolf OS, downloaded when this drive's are older (Help › Starting from a USB stick).", 0, 10, 13);
	p_msg_m("\x03" "Each stick is a <b>full rescue stick</b>: this computer's system is copied onto it and kept a second time as its <b>rescue system</b>, which the stick's own updates never change, so it can always start. The stick's size is checked before anything is erased, and a stick that could not be finished is cleared, never left half-made.", 0, 10, 13);
	const char *v[24], *l[24]; char *own[24]; int n = 0, no = 0; const char *url = set_jstr(UST, "url", ""); RuiJ *pv = rui_jprop(INFO, "persistent");
	if (*url && !(pv && rui_jtype(pv) == 1 && !rui_jval(pv))) { v[n] = "@address"; own[no++] = g_strdup_printf("The latest from the update address (%s)", !strncmp(url, "https://", 8) ? url + 8 : url); l[n++] = own[no - 1]; }
	v[n] = ""; own[no++] = g_strdup_printf("This Rudolf OS %s%s", rui_version(), jb(INFO, "updateInstalled") ? " (with its updates)" : ""); l[n++] = own[no - 1];
	RuiJ *im = rui_jprop(IMGS, "images"); for (int i = 0; im && i < rui_jlen(im) && n < 22; i++) { RuiJ *x = rui_jat(im, i); if (jb(x, "boot")) continue; char *lb = img_label(x); v[n] = set_jstr(x, "path", ""); own[no++] = g_strdup_printf("%s (Downloads)", lb); l[n++] = own[no - 1]; g_free(lb); }
	if (!SKV) SKV = g_strdup(v[0]); { int have = 0; for (int i = 0; i < n; i++) if (!strcmp(v[i], SKV)) have = 1; if (!have) { g_free(SKV); SKV = g_strdup(v[0]); } }
	Cell *c = p_r2("Rudolf OS to put on it"); GtkWidget *s = s_select(v, l, n, SKV, on_stks, NULL); c_add(c, s, 0, 0, 1); p_label_named("stks", s); for (int i = 0; i < no; i++) g_free(own[i]);
	{ char *w = stk_what(SKV); p_label_named("stkw", p_msg_m(w, 0, 10, 13)); g_free(w); }
	if (jnum(INFO, "bootSecure") == 0 && !*SKV) p_msg_m(BOOTOLD, 0, 10, 13);
	p_label_named("stkf", p_check("Also copy my files and settings (Linux apps are not copied)", SKF, on_stkf, NULL));
	char od[64]; own_disk(od, sizeof od); RuiJ *dl = rui_jprop(DISKS, "disks"); Acr *a = NULL; int nt = 0, adm = set_admin();
	for (int i = 0; dl && i < rui_jlen(dl); i++) { RuiJ *k = rui_jat(dl, i); if (!jb(k, "removable") || jnum(k, "bytes") < 1.8e9 || !strcmp(set_jstr(k, "name", ""), od)) continue;
		int iso = 0; RuiJ *ps = rui_jprop(k, "partitions"); for (int q = 0; ps && q < rui_jlen(ps); q++) if (!strcmp(set_jstr(rui_jat(ps, q), "fs", ""), "iso9660")) iso = 1;
		if (!a) a = acr(); char *g = gb(jnum(k, "bytes")), *t = g_strdup_printf("🔌 %s — %s — %s%s", set_jstr(k, "name", ""), *set_jstr(k, "model", "") ? set_jstr(k, "model", "") : "USB drive", g, iso ? " (an older Rudolf OS stick)" : ""), nm[16];
		snprintf(nm, sizeof nm, "stkm%d", nt++); GtkWidget *b = acr_row(a, t, "Make the stick…", G_CALLBACK(on_stkmake), g_strdup(set_jstr(k, "name", "")), nm); char *ts = too_small(k); if (b) gtk_widget_set_sensitive(b, adm && !ts && !SKBUSY); g_free(g); g_free(t);
		/* (1.6.3 Part 16: a stick that holds a Rudolf OS made an ordinary stick again) */
		if (iso && strcmp(ROLE, "guest")) { char fn[20]; snprintf(fn, sizeof fn, "stkfmt%d", nt - 1); acr_second(a, "Format…", G_CALLBACK(on_fmt), g_strdup(set_jstr(k, "name", "")), fn); }
		if (iso || ts) { p_custom(acr_lay, a, 0, 0); a = NULL; if (iso) { char q2[80]; snprintf(q2, sizeof q2, "stick/info?disk=%s", set_jstr(k, "name", "")); RuiJ *j = get(q2); char *it = stk_info_text(j); if (it) p_msg(it, 0); g_free(it); rui_jfree(j); }
			if (ts) p_msg(ts, 0); } g_free(ts); }
	if (a) p_custom(acr_lay, a, 0, 0);
	if (!nt) p_msg_m("Plug in a USB stick or memory card of 1.8 GB or more (not the one Rudolf OS runs from), then open this page again.", 0, 10, 13);
	if (!adm && nt) p_msg_m("An administrator can make a stick.", 0, 10, 13);
	if (SKP >= 0) { p_bar(SKP / 100, 0); p_label_named("stkpt", p_msg(SKPT ? SKPT : "Starting…", 0)); }
	if (SKOK) p_label_named("stkok", p_msg_m(SKOK, 0, 10, 13));
	if (SKJ && *SKJ) p_label_named("stkj", p_msg_m(SKJ, 0, 13, 13));
}

/* ================================================================== Keep files on this drive (keep29.js) */
static void on_restart(GtkButton *b, gpointer d) { (void)b; (void)d; char er[200]; RuiJ *j = post("power?action=reboot", er, sizeof er); rui_jfree(j); }
static void keep_sec(void)
{
	RuiJ *s = get("keepfiles"); if (!s) return; const char *why = set_jstr(s, "reason", "");
	if (!jb(s, "possible") && !jb(s, "pending") && strstr(why, "already keeps")) { rui_jfree(s); return; }
	p_h4("Keep files on this drive");
	if (jb(s, "pending")) { p_msg_m("Ready: restart Rudolf OS to finish. Everything you made in this session moves onto the drive.", 0, 10, 13); BRow *r = g_new0(BRow, 1); bbtn(r, "Restart now", 1, G_CALLBACK(on_restart), NULL, "kfr"); p_custom(brow_lay, r, 14, 0); }
	else if (jb(s, "possible")) { char *f = fmt_b(jnum(s, "freeBytes")), *t = g_strdup_printf("Rudolf OS is running live. This drive has %s of free space after Rudolf OS: use it to keep your files, settings and apps. Rudolf OS itself is not changed.", f); p_msg_m(t, 0, 10, 13); g_free(f); g_free(t);
		BRow *r = g_new0(BRow, 1); GtkWidget *b = bbtn(r, "Keep my files on this drive…", 1, G_CALLBACK(on_go), "keep", "kfm"); gtk_widget_set_sensitive(b, set_admin()); p_custom(brow_lay, r, 14, 0); }
	else { char *t = g_strdup_printf("Your files cannot be kept on this drive: %s.", *why ? why : "unknown reason"); p_msg_m(t, 0, 10, 13); g_free(t); }
	rui_jfree(s);
}


/* ================================================================== 1.6.3 Part 16 (the owner, 2026-11-30): Format a USB stick — the
   dialogs and menus of this page. desktop/format163.js is the same on the page (Chromium and Lite, and Native's File Explorer is
   that page in its own window); these words and steps are the page's, so both editions are alike. rudolfd's requests are Claude's
   share (PR #899, docs/api.md "Format a USB stick"): drives/format-info?dev= says what is on the drive and whether it may be
   formatted, drives/format?dev=&fs=&label=&mode=quick|zero[&confirm=rescue] does it, and the job "format" says how it goes
   (PROGRESS, READY, its last line). No password: any signed-in account may format a removable drive, a Rudolf OS stick after its
   own rescue question; the Guest session is offered none of it (rudolfd refuses it as well). */
static const char *const FK[4] = { "fat32", "exfat", "ntfs", "ext4" };
static const char *const FKL[4] = { "FAT32", "exFAT", "NTFS", "ext4" };
static const char *const FKW[4] = { "every computer, camera and TV reads it; no file over 4 GB", "large files; Windows, macOS and most TVs", "Windows", "Linux only" };
static RuiJ *FMT_INFO; static GtkWidget *FMT_DL, *FMT_OK, *FMT_NAME, *FMT_CONF, *FMT_BAR, *FMT_MSG;
static char FMT_DEV[40], FMT_KIND[8], FMT_READY[40]; static int FMT_ZERO, FMT_SEEN, FMT_LOCK, FMT_TICK, FMT_FIN, FMT_BUSY;
static char *upn(const char *t) { char *v = g_ascii_strup(t ? t : "", -1), *w = g_strstrip(v), *r = g_strdup(w); g_free(v); return r; }
/* (1.6.3 Part 16's review: the kinds are asked one by one -- `kinds` holds what this Rudolf OS can make, and the list below
   showed all four whenever the suggested one was allowed) */
static int fmt_has(RuiJ *st, const char *want) { RuiJ *k = rui_jprop(st, "kinds"); for (int i = 0; k && i < rui_jlen(k); i++) { const char *v = rui_jsval(rui_jat(k, i)); if (v && !strcmp(v, want)) return 1; } return 0; }
static int fmt_kind_ok(RuiJ *st) { return fmt_has(st, FMT_KIND); }
static int fmt_max(RuiJ *st) { RuiJ *m = rui_jprop(st, "labelMax"), *v = m ? rui_jprop(m, FMT_KIND) : NULL; double n = v && rui_jtype(v) == 2 ? rui_jval(v) : 0; return n > 0 ? (int)n : 11; }
static char *fmt_name(void) { return upn(gtk_entry_get_text(GTK_ENTRY(FMT_NAME))); }
static void fmt_check(void)
{
	char *a = fmt_name(), *b = upn(gtk_entry_get_text(GTK_ENTRY(FMT_CONF)));
	gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK, !FMT_LOCK && !FMT_FIN && !FMT_BUSY && *a && !strcmp(a, b)); g_free(a); g_free(b);
}
static void fmt_rules(void)
{
	gtk_entry_set_max_length(GTK_ENTRY(FMT_NAME), fmt_max(rui_jprop(FMT_INFO, "stick")));
	if (!strcmp(FMT_KIND, "fat32")) { char *v = g_ascii_strup(gtk_entry_get_text(GTK_ENTRY(FMT_NAME)), -1); gtk_entry_set_text(GTK_ENTRY(FMT_NAME), v); g_free(v); }
	{ char *n = fmt_name(); gtk_label_set_text(GTK_LABEL(g_object_get_data(G_OBJECT(FMT_CONF), "lb")), n); g_free(n); }
	fmt_check();
}
static void on_fname(GtkEditable *e, gpointer d) { (void)e; (void)d; fmt_rules(); }
static void on_fconf(GtkEditable *e, gpointer d) { (void)e; (void)d; fmt_check(); }
static void on_fkind(GtkToggleButton *b, gpointer d)
{
	(void)d; if (!gtk_toggle_button_get_active(b)) return; snprintf(FMT_KIND, sizeof FMT_KIND, "%s", (const char *)g_object_get_data(G_OBJECT(b), "k")); fmt_rules();
}
static void on_fzero(GtkToggleButton *b, gpointer d) { (void)d; FMT_ZERO = gtk_toggle_button_get_active(b); }
/* the Rudolf OS stick's own question, answered by the person: only then is confirm=rescue sent */
static int fmt_question(const char *q)
{
	GtkWidget *dl = gtk_dialog_new_with_buttons("Format this stick?", GTK_WINDOW(SW->win), GTK_DIALOG_MODAL | GTK_DIALOG_DESTROY_WITH_PARENT,
		"No", GTK_RESPONSE_CANCEL, "Yes, format it", GTK_RESPONSE_YES, NULL);
	GtkWidget *ca = gtk_dialog_get_content_area(GTK_DIALOG(dl)); gtk_container_set_border_width(GTK_CONTAINER(ca), 12);
	GtkWidget *l = gtk_label_new(q); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); gtk_label_set_max_width_chars(GTK_LABEL(l), 60);
	gtk_box_pack_start(GTK_BOX(ca), l, FALSE, FALSE, 4); gtk_widget_show_all(dl); set_note("ask fmtrescue");
	int r = gtk_dialog_run(GTK_DIALOG(dl)); gtk_widget_destroy(dl); return r == GTK_RESPONSE_YES;
}
static void fmt_start(int rescue);
static gboolean fmt_tick(gpointer d)
{
	(void)d; RuiJ *j = get("job"); if (!j) return G_SOURCE_CONTINUE;
	char *log = g_strdup(set_jstr(j, "log", "")); char **ls = g_strsplit(log, "\n", -1); int n = g_strv_length(ls);
	for (; FMT_SEEN < n - 1; FMT_SEEN++) { const char *l = ls[FMT_SEEN]; long long done = 0, tot = 0; int sec = 0;
		/* (1.6.3 Part 16's review: every real stick is over 2 GiB, which an int cannot hold; and PROGRESS's third number
		   is format.sh's `date - T0`, the seconds gone by, so the time left is that share of the bytes still to write) */
		if (sscanf(l, "PROGRESS %lld %lld %d", &done, &tot, &sec) == 3) { double pc = tot > 0 ? 100.0 * (double)done / (double)tot : 0; char *m, *a = fmt_b((double)done), *b = fmt_b((double)tot);
			if (pc > 99) pc = 99; gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(FMT_BAR), pc / 100);
			long long left = (sec > 0 && done > 0) ? (long long)((double)sec * (double)(tot - done) / (double)done + 0.5) : 0;
			if (left > 0) { char *ls2 = left >= 120 ? g_strdup_printf("about %lld minutes left", (left + 30) / 60) : g_strdup_printf("about %lld seconds left", left);
				m = g_strdup_printf("Erasing every byte: %.0f %% (%s of %s) · %s", pc, a, b, ls2); g_free(ls2); }
			else m = g_strdup_printf("Erasing every byte: %.0f %%", pc);
			gtk_label_set_text(GTK_LABEL(FMT_MSG), m); g_free(m); g_free(a); g_free(b); }
		else if (!strncmp(l, "READY ", 6)) snprintf(FMT_READY, sizeof FMT_READY, "%s", g_strstrip((char *)l + 6));
		else if (!strncmp(l, "Step ", 5)) { int st = atoi(l + 5); gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(FMT_BAR), st / 3.0 * 0.99);
			gtk_label_set_text(GTK_LABEL(FMT_MSG), st == 1 ? "Making the partition table" : st == 2 ? "Making the file system" : "Checking what was made"); } }
	g_strfreev(ls);
	double st = jnum(j, "status");
	if (!jb(j, "running") && st == st && st >= 0) {
		char *ll = g_strstrip(g_strdup(log)), *p = strrchr(ll, '\n'), *last = p ? p + 1 : ll, *m;
		int ok = st == 0; if (!*last) last = ok ? "The drive is ready." : "The drive could not be formatted.";
		/* (format.sh's fail() already ends with "format it again.": say it once) */
		const char *sfx = "format it again."; size_t ll2 = strlen(last), sl = strlen(sfx); int has = ll2 >= sl;
		for (size_t i = 0; has && i < sl; i++) if (g_ascii_tolower(last[ll2 - sl + i]) != sfx[i]) has = 0;
		m = ok ? g_strdup_printf("✅ %s", last) : (st >= 10 && st <= 13 && !has) ? g_strdup_printf("❌ %s Format it again.", last) : g_strdup_printf("❌ %s", last);
		gtk_label_set_text(GTK_LABEL(FMT_MSG), m); g_free(m);
		if (ok) { gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(FMT_BAR), 1);
			set_notify("The drive is formatted", last, 0);
			if (*FMT_READY) { char a[80]; snprintf(a, sizeof a, "explorer-drive %s", FMT_READY); rui_shell(SW, a); } }
		else set_notify("The drive could not be formatted", last, 1);
		{ GtkWidget *k = gtk_dialog_get_widget_for_response(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK), *c = gtk_dialog_get_widget_for_response(GTK_DIALOG(FMT_DL), GTK_RESPONSE_CANCEL);
			if (k) gtk_widget_hide(k); if (c) { gtk_button_set_label(GTK_BUTTON(c), "Done"); gtk_widget_set_sensitive(c, TRUE); } }
		FMT_FIN = 1; FMT_LOCK = 0; FMT_TICK = 0; g_free(ll); rui_jfree(j); g_free(log); return G_SOURCE_REMOVE; }
	rui_jfree(j); g_free(log); return G_SOURCE_CONTINUE;
}
/* the request, the page's own: a rescue question on 409 "need":"rescue" (asked once, and only the person's Yes sends it) */
static void fmt_start(int rescue)
{
	/* (1.6.3 Part 16's review: the drive is read once more, just before it is erased -- another stick under the same name
	   is not the one the person checked -- and the name is escaped, so a name with & or a space cannot add confirm=rescue
	   or mode=zero to the request) */
	if (!rescue) { char pp[200], *ee = g_uri_escape_string(FMT_DEV, NULL, FALSE); snprintf(pp, sizeof pp, "drives/format-info?dev=%s", ee); g_free(ee);
		RuiJ *now = get(pp), *n2 = now ? rui_jprop(now, "stick") : NULL, *o2 = FMT_INFO ? rui_jprop(FMT_INFO, "stick") : NULL;
		RuiJ *np = n2 ? rui_jprop(n2, "parts") : NULL, *op = o2 ? rui_jprop(o2, "parts") : NULL;
		int diff = !n2 || !o2 || jnum(n2, "bytes") != jnum(o2, "bytes") || strcmp(set_jstr(n2, "model", ""), set_jstr(o2, "model", "")) != 0
			|| (np ? rui_jlen(np) : 0) != (op ? rui_jlen(op) : 0);
		if (now) rui_jfree(now);
		if (diff) { gtk_label_set_text(GTK_LABEL(FMT_MSG), "The drive changed while this was open: close this and choose it again. Nothing was changed.");
			FMT_LOCK = 0; fmt_check(); return; } }
	char *d = g_uri_escape_string(FMT_DEV, NULL, FALSE), *f = g_uri_escape_string(FMT_KIND, NULL, FALSE), *l = fmt_name();
	char *ln = g_uri_escape_string(*l ? l : "USB STICK", NULL, FALSE);
	char *p = g_strdup_printf("drives/format?dev=%s&fs=%s&label=%s&mode=%s%s", d, f, ln, FMT_ZERO ? "zero" : "quick", rescue ? "&confirm=rescue" : "");
	g_free(ln);
	char q[700], *out = NULL; snprintf(q, sizeof q, "/api/%s", p); int c = rui_http("POST", q, NULL, 0, &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; g_free(out);
	set_note("POST %s %d", p, c);
	if (c != 200 || !j) {
		const char *need = j ? set_jstr(j, "need", "") : "", *e = j ? set_jstr(j, "error", "") : "rudolfd did not answer";
		if (!rescue && !strcmp(need, "rescue")) { int yes = fmt_question(e); rui_jfree(j); g_free(p); g_free(d); g_free(f); g_free(l);
			gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_CANCEL, TRUE);
			if (yes) { fmt_start(1); return; }
			gtk_label_set_text(GTK_LABEL(FMT_MSG), "Nothing was changed."); FMT_LOCK = 0; fmt_check(); return; }
		{ char *m = g_strdup_printf("Nothing was changed: %s", *e ? e : "request failed"); gtk_label_set_text(GTK_LABEL(FMT_MSG), m); g_free(m); }
		rui_jfree(j); g_free(p); g_free(d); g_free(f); g_free(l); FMT_LOCK = 0; gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_CANCEL, TRUE); fmt_check(); return; }
	rui_jfree(j); g_free(p); g_free(d); g_free(f); g_free(l);
	FMT_SEEN = 0; FMT_READY[0] = 0; FMT_LOCK = 1; gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK, FALSE);
	/* (1.6.3 Part 16's review: Close is off while the job runs, as the page's is -- it used to end the dialog with the
	   job's timer still writing to the destroyed bar and message) */
	gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_CANCEL, FALSE);
	gtk_widget_show(FMT_BAR); gtk_progress_bar_set_fraction(GTK_PROGRESS_BAR(FMT_BAR), 0); gtk_label_set_text(GTK_LABEL(FMT_MSG), "Starting…");
	if (!FMT_TICK) FMT_TICK = g_timeout_add(900, fmt_tick, NULL);
}
static void on_fmt_response(GtkDialog *d, gint r, gpointer u)
{
	(void)u; if (r != GTK_RESPONSE_OK) return; g_signal_stop_emission_by_name(G_OBJECT(d), "response");
	if (FMT_LOCK || FMT_FIN) return;
	FMT_LOCK = 1; fmt_start(0);
}
/* the dialog: what is on the drive, its kind and name, Quick or Erase every byte, the name typed; then the job's bar */
static void fmt_dialog(const char *dev)
{
	char p[200], *e = g_uri_escape_string(dev, NULL, FALSE); snprintf(p, sizeof p, "drives/format-info?dev=%s", e); g_free(e);
	rui_jfree(FMT_INFO); FMT_INFO = get(p); set_note("GET %s %d", p, FMT_INFO ? 200 : 0);
	if (!FMT_INFO) { set_notify("Format", "rudolfd did not answer.", 1); return; }
	RuiJ *st = rui_jprop(FMT_INFO, "stick"); if (!st) st = FMT_INFO;
	snprintf(FMT_DEV, sizeof FMT_DEV, "%s", dev); FMT_READY[0] = 0; FMT_ZERO = 0; FMT_SEEN = 0; FMT_LOCK = 0; FMT_FIN = 0; FMT_TICK = 0;
	FMT_BUSY = *set_jstr(FMT_INFO, "busy", "") ? 1 : 0;
	FMT_DL = gtk_dialog_new_with_buttons("Format this drive?", GTK_WINDOW(SW->win), GTK_DIALOG_MODAL | GTK_DIALOG_DESTROY_WITH_PARENT,
		"Close", GTK_RESPONSE_CANCEL, "Format", GTK_RESPONSE_OK, NULL);
	GtkWidget *ca = gtk_dialog_get_content_area(GTK_DIALOG(FMT_DL)); gtk_container_set_border_width(GTK_CONTAINER(ca), 12);
	GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 2); gtk_box_pack_start(GTK_BOX(ca), box, FALSE, FALSE, 0);
	/* (what is on it now: size, model, its partitions with their names, kinds and sizes, and what it holds) */
	/* (can:false shows rudolfd's why and nothing else, as the contract says) */
	int canFmt = jb(FMT_INFO, "can");
	GString *sm = g_string_new(NULL); char *sz = gb(jnum(st, "bytes")); g_string_append(sm, sz); g_free(sz);
	if (*set_jstr(st, "model", "")) g_string_append_printf(sm, " · %s", set_jstr(st, "model", ""));
	g_string_append(sm, ". ");
	RuiJ *ps = rui_jprop(st, "parts"); if (ps && rui_jlen(ps)) { g_string_append(sm, "On it: ");
		for (int i = 0; i < rui_jlen(ps); i++) { RuiJ *q = rui_jat(ps, i); const char *lb = set_jstr(q, "label", ""), *fs = set_jstr(q, "fs", ""); char *b = fmt_b(jnum(q, "bytes")), *f2 = g_ascii_strup(fs, -1);
			if (i) g_string_append(sm, ", "); g_string_append_printf(sm, "%s%s%s%s (%s) %s", set_jstr(q, "dev", "?"), *lb ? " “" : "", *lb ? lb : "", *lb ? "”" : "", *fs ? f2 : "no file system", b);
			g_free(b); g_free(f2); }
		g_string_append(sm, "."); } else g_string_append(sm, "On it: nothing; the whole drive is empty.");
	if (jb(st, "rudolf")) g_string_append(sm, " This is a Rudolf OS stick."); if (jb(st, "image")) g_string_append(sm, " This is a disc image written by another program.");
	if (canFmt) { GtkWidget *l = gtk_label_new(sm->str); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); gtk_label_set_max_width_chars(GTK_LABEL(l), 70);
		p_label_named("fmtsum", l); gtk_box_pack_start(GTK_BOX(box), l, FALSE, FALSE, 2); }
	g_string_free(sm, TRUE);
	if (!jb(FMT_INFO, "can")) { GtkWidget *l = gtk_label_new(set_jstr(FMT_INFO, "why", "This drive may not be formatted.")); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE);
		gtk_label_set_max_width_chars(GTK_LABEL(l), 70); p_label_named("fmtwhy", l); gtk_box_pack_start(GTK_BOX(box), l, FALSE, FALSE, 2);
		gtk_widget_show_all(FMT_DL); gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK, FALSE);
		set_note("ask fmt denied"); gtk_dialog_run(GTK_DIALOG(FMT_DL)); gtk_widget_destroy(FMT_DL); rui_jfree(FMT_INFO); FMT_INFO = NULL; return; }
	if (FMT_BUSY) { char *m = g_strdup_printf("Wait until Rudolf OS has finished “%s”.", set_jstr(FMT_INFO, "busy", ""));
		GtkWidget *l = gtk_label_new(m); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_label_set_line_wrap(GTK_LABEL(l), TRUE); p_label_named("fmtbusy", l); gtk_box_pack_start(GTK_BOX(box), l, FALSE, FALSE, 2); g_free(m); }
	/* the kinds this Rudolf OS can make, the size's suggestion chosen */
	const char *sg = set_jstr(st, "suggest", ""); FMT_KIND[0] = 0;
	if (*sg) { snprintf(FMT_KIND, sizeof FMT_KIND, "%s", sg); if (!fmt_kind_ok(st)) FMT_KIND[0] = 0; }
	if (!*FMT_KIND) { RuiJ *k = rui_jprop(st, "kinds"); if (k && rui_jlen(k)) snprintf(FMT_KIND, sizeof FMT_KIND, "%s", rui_jsval(rui_jat(k, 0)) ? rui_jsval(rui_jat(k, 0)) : ""); }
	{ GtkWidget *kb = gtk_box_new(GTK_ORIENTATION_VERTICAL, 1), *g1 = NULL, *sug = NULL;
		GtkWidget *h = gtk_label_new("Kind"); gtk_label_set_xalign(GTK_LABEL(h), 0); gtk_box_pack_start(GTK_BOX(kb), h, FALSE, FALSE, 2);
		for (int i = 0; i < 4; i++) { if (!fmt_has(st, FK[i])) continue; char *t = g_strdup_printf("%s — %s", FKL[i], FKW[i]); GtkWidget *r = g1 ? gtk_radio_button_new_with_label_from_widget(GTK_RADIO_BUTTON(g1), t) : gtk_radio_button_new_with_label(NULL, t);
			g_free(t); g_object_set_data(G_OBJECT(r), "k", (gpointer)FK[i]); g_signal_connect(r, "toggled", G_CALLBACK(on_fkind), NULL); gtk_box_pack_start(GTK_BOX(kb), r, FALSE, FALSE, 0);
			if (!g1) g1 = r; if (!strcmp(FK[i], FMT_KIND)) sug = r; }
		if (!g1) { GtkWidget *l = gtk_label_new("Rudolf OS has no way to make a file system here: format this drive on another computer."); gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_box_pack_start(GTK_BOX(kb), l, FALSE, FALSE, 2); }
		else if (sug) gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(sug), TRUE);
		gtk_box_pack_start(GTK_BOX(box), kb, FALSE, FALSE, 4); }
	/* the name: its default, the kind's limit, FAT32's in capitals as typed */
	{ GtkWidget *nb = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8), *l = gtk_label_new("Name");
		FMT_NAME = rui_entry("USB STICK"); gtk_widget_set_size_request(FMT_NAME, (int)lround(180 * s_z()), -1);
		g_signal_connect(FMT_NAME, "changed", G_CALLBACK(on_fname), NULL); gtk_box_pack_start(GTK_BOX(nb), l, FALSE, FALSE, 0); gtk_box_pack_start(GTK_BOX(nb), FMT_NAME, FALSE, FALSE, 0);
		p_label_named("fmtname", FMT_NAME); gtk_box_pack_start(GTK_BOX(box), nb, FALSE, FALSE, 4); }
	/* Quick (a new partition table and an empty file system) or Erase every byte (for a stick being given away: slow) */
	{ GtkWidget *q = gtk_radio_button_new_with_label(NULL, "Quick — a new partition table and an empty file system"), *z = gtk_radio_button_new_with_label_from_widget(GTK_RADIO_BUTTON(q), "Erase every byte — for a stick being given away: slow");
		g_signal_connect(z, "toggled", G_CALLBACK(on_fzero), NULL); gtk_box_pack_start(GTK_BOX(box), q, FALSE, FALSE, 2); gtk_box_pack_start(GTK_BOX(box), z, FALSE, FALSE, 2);
		p_label_named("fmtquick", q); p_label_named("fmtzero", z); }
	/* the name typed again */
	{ GtkWidget *l = gtk_label_new(""), *h = gtk_label_new("To go on, type its name:"), *cb = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
		gtk_label_set_xalign(GTK_LABEL(l), 0); gtk_box_pack_start(GTK_BOX(cb), h, FALSE, FALSE, 0); gtk_box_pack_start(GTK_BOX(cb), l, FALSE, FALSE, 0); gtk_box_pack_start(GTK_BOX(box), cb, FALSE, FALSE, 4);
		FMT_CONF = rui_entry(NULL); gtk_widget_set_size_request(FMT_CONF, (int)lround(180 * s_z()), -1); g_object_set_data(G_OBJECT(FMT_CONF), "lb", l);
		g_signal_connect(FMT_CONF, "changed", G_CALLBACK(on_fconf), NULL); gtk_box_pack_start(GTK_BOX(box), FMT_CONF, FALSE, FALSE, 0); p_label_named("fmtconf", FMT_CONF); }
	FMT_BAR = gtk_progress_bar_new(); gtk_box_pack_start(GTK_BOX(box), FMT_BAR, FALSE, FALSE, 6); p_label_named("fmtbar", FMT_BAR);
	FMT_MSG = gtk_label_new(""); gtk_label_set_xalign(GTK_LABEL(FMT_MSG), 0); gtk_label_set_line_wrap(GTK_LABEL(FMT_MSG), TRUE); gtk_label_set_max_width_chars(GTK_LABEL(FMT_MSG), 70);
	gtk_box_pack_start(GTK_BOX(box), FMT_MSG, FALSE, FALSE, 2); p_label_named("fmtmsg", FMT_MSG);
	gtk_widget_show_all(FMT_DL); gtk_widget_hide(FMT_BAR);
	FMT_OK = gtk_dialog_get_widget_for_response(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK);
	g_signal_connect(FMT_DL, "response", G_CALLBACK(on_fmt_response), NULL);
	fmt_rules(); gtk_dialog_set_response_sensitive(GTK_DIALOG(FMT_DL), GTK_RESPONSE_OK, FALSE); gtk_entry_set_text(GTK_ENTRY(FMT_CONF), "");
	set_note("ask fmt %s", FMT_DEV);
	gtk_dialog_run(GTK_DIALOG(FMT_DL));
	if (FMT_TICK) { g_source_remove(FMT_TICK); FMT_TICK = 0; }   /* (nothing of the timer is left looking at a destroyed dialog) */
	gtk_widget_destroy(FMT_DL); rui_jfree(FMT_INFO); FMT_INFO = NULL; FMT_FIN = 0; FMT_LOCK = 0; FMT_BUSY = 0;
}
static void on_fmt(GtkButton *b, gpointer d) { (void)b; fmt_dialog((const char *)d); if (!strcmp(set_page(), "stor") || !strcmp(set_page(), "upd")) set_show_keep(set_page()); }
/* Settings › Storage and backup › Drives: Format… beside each removable drive */
static void drv_sec(void)
{
	if (!strcmp(ROLE, "guest")) return;
	p_h4("Drives");
	p_msg_m("USB sticks and memory cards plugged into this computer. Formatting one erases everything on it and makes it an ordinary empty drive, which any computer, camera or TV can use.", 0, 10, 13);
	char od[64]; own_disk(od, sizeof od); RuiJ *dl = rui_jprop(DISKS, "disks"); Acr *a = NULL; int n = 0;
	for (int i = 0; dl && i < rui_jlen(dl); i++) { RuiJ *k = rui_jat(dl, i); if (!jb(k, "removable") || !strcmp(set_jstr(k, "name", ""), od)) continue;
		if (!a) a = acr(); int iso = 0; RuiJ *ps = rui_jprop(k, "partitions"); const char *lb = "";
		for (int q = 0; ps && q < rui_jlen(ps); q++) { RuiJ *x = rui_jat(ps, q); if (!strcmp(set_jstr(x, "fs", ""), "iso9660")) iso = 1; if (!*lb && *set_jstr(x, "label", "")) lb = set_jstr(x, "label", ""); }
		char *g = gb(jnum(k, "bytes")), *t = g_strdup_printf("🔌 %s — %s — %s%s%s%s%s", set_jstr(k, "name", ""), *set_jstr(k, "model", "") ? set_jstr(k, "model", "") : "USB drive", g,
			*lb ? " — “" : "", *lb ? lb : "", *lb ? "”" : "", iso ? " (a Rudolf OS stick)" : "");
		char nm[16]; snprintf(nm, sizeof nm, "drv%d", n++); acr_row(a, t, "Format…", G_CALLBACK(on_fmt), g_strdup(set_jstr(k, "name", "")), nm); g_free(g); g_free(t); }
	if (a) p_custom(acr_lay, a, 0, 0); else p_msg_m("Plug in a USB stick or memory card, then open this page again.", 0, 10, 13);
}

void page_stor(void)
{
	snap_load(); SNAP_T = jnum(SNAP, "t"); if (SNAP_T != SNAP_T) SNAP_T = 0;
	if (!REDRAWING) snap_ask("measure", NULL);   /* (the figures worked out again each time the page opens, as the page counts them each time it is drawn) */
	rui_jfree(INFO); INFO = get("info"); rui_jfree(DISKS); DISKS = get("disks"); rui_jfree(UST); UST = get("sys/status"); rui_jfree(IMGS); IMGS = stk_imgs();
	rui_jfree(GROW); GROW = get("install/grow-plan");
	p_h3("Storage and backup"); top_sec(); dl_sec(); disk_sec(); trash_sec(); saves_sec(); grow_sec(); drv_sec(); backup_sec(); keep_sec();
}
