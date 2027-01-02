/*
 * rudolf-settings: Display Properties (base_v24.html dispPanel0 and dispPanelS, with its modules: wallpaper31.js, aurora58.js, statue58.js,
 * lock58.js, settings25.js, settings31.js, accent56.js, wtint163.js, litepoint60.js, native25.js, gpudrv61.js, saver31.js, tablet58.js, mon61.js,
 * tbbtn59.js, tbprog61.js, titlebar59.js). 1.6.3, docs/plan-1.6.3.md Part 3, PR 5: IN PROGRESS (not yet in the test's pages, not yet
 * the page's whole). As the page: a working copy of DKEYS (the keys and defaults the live page has after every module:
 * desktop/settings-disp.json, read by mksettings.py) until Apply (secFooter), saved as persistS saves them (bd95set:ACCT).
 * Done so far: the backgrounds (each one's thumbnail from the page's own a/NAME.jpg), Appearance, Background style, Color 1 / Color 2,
 * Font, Font size, Window and Icon text colour, Icon size; and (1.6.4) every choice shows on the desktop at once, before Apply, as the page's live S does. PR 5's known differences closed (native-settings-gaps): the lock screen's
 * Preview, the icon style preview's eight icons, the title bar styles' looks, the screen saver's moving preview and its Preview,
 * Displays' arrangement of two or three monitors, and Choose from my files… for an account whose files are on the disk. 1.6.4 (docs/plan-1.6.4.md
 * Part 22): the look is Personalize's, its pages built here from the same rows (page_ps_*), each page's Apply on its own settings (PSKEYS);
 * Display Properties keeps the screen, the graphics card, the screen saver's start, tablet mode and the displays. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "settings.h"
#include "settings_comp.h"   /* (1.6.5 Part 11, item 4: "Use the desktop's compositor": nothing while compswitch.h's COMP_CORE is 0) */
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-const-variable"
#pragma GCC diagnostic ignored "-Wunused-variable"
#include "../litepoint.h"   /* (1.6.3 Part 18, item 3: the preview's scenes, the page's litepoint60.js in C) */
#include "settings-gen.h"
#pragma GCC diagnostic pop

/* ================================================================== the values: S and SC for DKEYS, each key's JSON */
#define NK ((int)G_N_ELEMENTS(DKEYS))
static char *W_[96], *C_[96]; static int KEEP;
static int ki(const char *k) { for (int i = 0; i < NK; i++) if (!strcmp(DKEYS[i][0], k)) return i; return -1; }
static char *jv(RuiJ *v)
{
	int t = rui_jtype(v); char b[64];
	if (t == 1) return g_strdup(rui_jval(v) ? "true" : "false");
	if (t == 2) { g_ascii_formatd(b, sizeof b, "%.15g", rui_jval(v)); return g_strdup(b); }
	if (t == 3) { char *e = set_jesc(rui_jsval(v)), *r = g_strdup_printf("\"%s\"", e); g_free(e); return r; }
	return NULL;
}
static void load(void) { RuiJ *o = set_stored(); for (int i = 0; i < NK; i++) { g_free(C_[i]); g_free(W_[i]); C_[i] = jv(rui_jprop(o, DKEYS[i][0])); W_[i] = C_[i] ? g_strdup(C_[i]) : NULL; } rui_jfree(o); }
static const char *eff(char **A, int i) { return A[i] ? A[i] : DKEYS[i][1]; }
static const char *g(const char *k) { int i = ki(k); return i < 0 ? "null" : eff(W_, i); }
static char *gs(const char *k) { const char *j = g(k); if (*j != '"') return g_strdup(j); char *w = g_strdup_printf("{\"x\":%s}", j); RuiJ *o = rui_jparse(w); g_free(w); char *r = g_strdup(set_jstr(o, "x", "")); rui_jfree(o); return r; }
static double gn(const char *k) { return g_ascii_strtod(g(k), NULL); }
/* (1.6.4 Part 22: which page has which setting, as the page's SECK: Personalize's pages each their own (PSKEYS), Display Properties the rest;
   Apply, Revert and Reset to defaults act on the page's own) */
static const char *pg_of(int i) { for (guint k = 0; k < G_N_ELEMENTS(PSKEYS); k++) if (!strcmp(PSKEYS[k][1], DKEYS[i][0])) return PSKEYS[k][0]; return "disp"; }
static int mine(int i) { return !strcmp(pg_of(i), set_page()); }
static int dirty(void) { for (int i = 0; i < NK; i++) if (mine(i) && strcmp(eff(W_, i), eff(C_, i))) return 1; return 0; }
static GtkWidget *PV[2];   /* (the title bars' and the icons' previews: drawn again at each change, as the page's live S) */
/* (1.6.4) Display Properties' choices on the desktop at once, before Apply, as the page's live S shows them: the whole working copy
   goes into the Settings window's _RUDOLF_PREV, which the native shell reads as it reads the page's preview (rudolf-native.c,
   native_prev and settings_load: the background, its picture, the colours, the appearance, the accent, the title bars, the icon size,
   the scaling); Apply, Revert, Reset to defaults or closing Settings: the saved ones again. The 10 ms collects the changes a slider
   or a colour picker makes in one go, as settings_acc.c's 120 ms does for its own. */
static guint PREV_T;
static void prev_push(void)
{
	if (!dirty()) { set_preview(NULL, NULL, -1); return; }
	const char **K = g_new0(const char *, NK), **V = g_new0(const char *, NK); for (int i = 0; i < NK; i++) { K[i] = DKEYS[i][0]; V[i] = eff(W_, i); }
	set_preview(K, V, NK); g_free(K); g_free(V);
}
static gboolean prev_now(gpointer d) { (void)d; PREV_T = 0; prev_push(); return G_SOURCE_REMOVE; }
static void prev_end(void) { if (PREV_T) { g_source_remove(PREV_T); PREV_T = 0; } set_preview(NULL, NULL, -1); }
static void set(const char *k, char *json) { int i = ki(k); if (i < 0) { g_free(json); return; } g_free(W_[i]); W_[i] = json; set_note("disp %s %s", k, json); p_footer_update(); set_state_soon(); for (int j = 0; j < 2; j++) if (PV[j]) gtk_widget_queue_draw(PV[j]); if (!PREV_T) PREV_T = g_timeout_add(10, prev_now, NULL); }
static void sets(const char *k, const char *v) { char *e = set_jesc(v); set(k, g_strdup_printf("\"%s\"", e)); g_free(e); }
static void commit(int all)
{
	const char **K = g_new0(const char *, NK), **V = g_new0(const char *, NK); int n = 0;
	for (int i = 0; i < NK; i++) { if (!mine(i) || (!all && !strcmp(eff(W_, i), eff(C_, i)))) continue; K[n] = DKEYS[i][0]; V[n] = eff(W_, i); n++; }
	if (n) set_store(K, V, n); set_note("persistS %s %d", set_page(), n); g_free(K); g_free(V);
	for (int i = 0; i < NK; i++) if (mine(i)) { g_free(C_[i]); C_[i] = g_strdup(eff(W_, i)); if (!W_[i]) W_[i] = g_strdup(C_[i]); }
	prev_end();   /* (applied: the saved settings are the desktop's, the same as the preview had them) */
}

/* ================================================================== the backgrounds (.dynw: four columns 8 px apart, each .dynb a button
   with its .dth thumbnail, 'center/cover', and its name in 11 px) */
static const char *www(void) { const char *w = getenv("RUDOLF_SET_WWW"); return w && *w ? w : "/usr/share/rudolf/www"; }
typedef struct { const char *k, *n, *th; GdkPixbuf *pb; GtkWidget *a; } Thumb;
static GPtrArray *TH;
static int light_now(void) { char *m = gs("dm"); int l = strcmp(m, "dark") != 0; g_free(m); return l; }   /* (dynResolve: locked modes; automatic as light until sunrise and sunset are worked out) */
static gboolean th_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	Thumb *t = d; double z = s_z(), W = gtk_widget_get_allocated_width(w) / z, H = gtk_widget_get_allocated_height(w) / z; char *cur = gs("dyn"); int on = !strcmp(cur, t->k); g_free(cur);
	cairo_save(cr); cairo_scale(cr, z, z);
	if (on) { s_col(cr, "ac", .267); s_rrect(cr, -2, -2, W + 4, H + 4, 10); cairo_fill(cr); }
	if (RUI.dark) s_col(cr, "bg2", 1); else cairo_set_source_rgb(cr, 1, 1, 1); s_rrect(cr, 0, 0, W, H, 8); cairo_fill(cr);
	if (on && !RUI.dark) s_col(cr, "ac", 1); else s_col(cr, "bd", 1); cairo_set_line_width(cr, 2); s_rrect(cr, 1, 1, W - 2, H - 2, 7); cairo_stroke(cr);
	/* (.dth: from (5, 5), the button's content's width and 6 px of padding and 2 of border each side, its content 3:2 (aspect-ratio): W + 6 by
	   (W - 10) * 2 / 3 + 16; its picture 'cover' over its padding box, drawn over its border box, radius 5; the button's padding box, radius 6,
	   clips its right side) */
	double tx = 5, ty = 5, tw = W - 10 + 16, th = (W - 10) * 2 / 3 + 16, px0 = tx + 2, py0 = ty + 2, pw = tw - 4, ph = th - 4; cairo_save(cr); s_rrect(cr, 2, 2, W - 4, H - 4, 6); cairo_clip(cr); s_rrect(cr, tx, ty, tw, th, 5); cairo_clip(cr);
	cairo_set_source_rgb(cr, 0xe5 / 255.0, 0xe7 / 255.0, 0xeb / 255.0); cairo_paint(cr);
	if (t->pb) { double iw = gdk_pixbuf_get_width(t->pb), ih = gdk_pixbuf_get_height(t->pb), sc = fmax(pw / iw, ph / ih); cairo_translate(cr, px0 + (pw - iw * sc) / 2, py0 + (ph - ih * sc) / 2); cairo_scale(cr, sc, sc); gdk_cairo_set_source_pixbuf(cr, t->pb, 0, 0); cairo_paint(cr); }
	else { cairo_set_source_rgb(cr, 107 / 255.0, 114 / 255.0, 128 / 255.0); double cw; s_lines("✕", 18, 400, 0, &cw); cairo_restore(cr); cairo_restore(cr); cairo_set_source_rgb(cr, 107 / 255.0, 114 / 255.0, 128 / 255.0);
		s_text(cr, "✕", tx + (tw - cw) / 2, ty + (th - s_lh(18, 400)) / 2, 18, 400, 0, 0); goto name; }
	cairo_restore(cr); cairo_restore(cr);
name:
	{ s_col(cr, "fg", 1); const char *n = rui_tr(t->n); double nw; s_lines(n, 11, 400, 0, &nw); s_text(cr, n, (W - nw) / 2, H - 5 - 12.6, 11, 400, 0, 12.65); }
	return TRUE;
}
static void th_redraw(void) { for (guint i = 0; TH && i < TH->len; i++) gtk_widget_queue_draw(((Thumb *)g_ptr_array_index(TH, i))->a); }
static gboolean th_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)w; Thumb *t = d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; sets("dyn", t->k);
	if (*t->k) { char *wp = gs("wpimg"); if (*wp) sets("wpimg", ""); g_free(wp); } th_redraw(); return TRUE;
}
/* (a .webp thumbnail: libwebp, opened when first needed, as GTK's picture loaders may have no WebP) */
static void px_free(guchar *p, gpointer d) { (void)d; free(p); }
static const char *WM; static size_t WN;
static GdkPixbuf *webp_load(const char *f)
{
	static void *lib; static int tried; typedef uint8_t *(*Dec)(const uint8_t *, size_t, int *, int *);
	if (!tried) { tried = 1; lib = dlopen("libwebp.so.7", RTLD_NOW | RTLD_LOCAL); }
	Dec dec = lib ? (Dec)dlsym(lib, "WebPDecodeRGBA") : NULL; gchar *b = NULL; gsize n = 0; if (!dec || (f && !g_file_get_contents(f, &b, &n, NULL))) return NULL;
	if (!f) { b = (gchar *)WM; n = WN; } int w = 0, h = 0; uint8_t *px = dec((const uint8_t *)b, n, &w, &h); if (f) g_free(b); if (!px) return NULL;
	return gdk_pixbuf_new_from_data(px, GDK_COLORSPACE_RGB, TRUE, 8, w, h, w * 4, px_free, NULL);
}
static GdkPixbuf *webp_mem(const char *b, size_t n) { WM = b; WN = n; return webp_load(NULL); }   /* (a .webp's bytes: Choose from my files…) */
static GdkPixbuf *www_pic(const char *rel) { if (!rel || !*rel) return NULL; char *f = g_build_filename(www(), rel, NULL); GdkPixbuf *p = g_str_has_suffix(f, ".webp") ? webp_load(f) : gdk_pixbuf_new_from_file(f, NULL); g_free(f); return p; }
static void th_free(gpointer p) { Thumb *t = p; if (t->pb) g_object_unref(t->pb); g_free(t); }
static void th_load(Thumb *t, int light)
{
	const SetDyn *d = NULL; for (guint i = 0; i < G_N_ELEMENTS(DYNS); i++) if (!strcmp(DYNS[i].k, t->k)) d = &DYNS[i];
	if (d) t->pb = www_pic(light ? d->tl : d->td);
}
/* (the dynamic background's picture as the page shows it, DYN's l or d, read again when it or the appearance changes) */
static GdkPixbuf *dyn_pic(void)
{
	static GdkPixbuf *pb; static char key[64]; char *dy = gs("dyn"), k[64]; int lt = light_now(); snprintf(k, sizeof k, "%d%s", lt, dy);
	if (strcmp(k, key)) { if (pb) g_object_unref(pb); pb = NULL; snprintf(key, sizeof key, "%s", k); for (guint i = 0; *dy && i < G_N_ELEMENTS(DYNS); i++) if (!strcmp(DYNS[i].k, dy)) pb = www_pic(lt ? DYNS[i].l : DYNS[i].d); }
	g_free(dy); return pb;
}
static double grid_lay(void *d, double x, double y, double w)
{
	int which = GPOINTER_TO_INT(d); double cw = (w - 3 * 8) / 4, h = (cw - 10) * 2 / 3 + 41.65; int n = 0;   /* (each button as tall as its .dth (3:2) and its name make it) */
	for (guint i = 0; i < TH->len; i++) { Thumb *t = g_ptr_array_index(TH, i); int live = !*t->k || ({ int L = 0; for (guint j = 0; j < G_N_ELEMENTS(DYNS); j++) if (!strcmp(DYNS[j].k, t->k)) L = DYNS[j].live; L; });
		if (live != !which) continue; p_place(t->a, x + (n % 4) * (cw + 8), y + (n / 4) * (h + 8), cw, h); n++; }
	return n ? ((n + 3) / 4) * (h + 8) - 8 : 0;
}
static Thumb *th_new(const char *k, const char *n, int light)
{
	Thumb *t = g_new0(Thumb, 1); t->k = k; t->n = n; th_load(t, light); t->a = gtk_drawing_area_new(); gtk_widget_add_events(t->a, GDK_BUTTON_PRESS_MASK); gtk_widget_set_tooltip_text(t->a, rui_tr(n));
	g_object_set_data_full(G_OBJECT(t->a), "th", t, th_free); g_signal_connect(t->a, "draw", G_CALLBACK(th_draw), t); g_signal_connect(t->a, "button-press-event", G_CALLBACK(th_press), t); p_put(t->a);
	char nm[40]; snprintf(nm, sizeof nm, "dyn-%s", *k ? k : "none"); p_label_named(nm, t->a); g_ptr_array_add(TH, t); return t;
}
/* (a block of the grid that is laid out by the page itself: the label at its left, centred, the block in the cell) */
typedef struct { const char *label; GtkWidget *la; double (*lay)(void *, double, double, double); void *d; } Row;
static gboolean rl_draw(GtkWidget *w, cairo_t *cr, gpointer d) { Row *r = d; s_col(cr, "fg", 1); double H = gtk_widget_get_allocated_height(w) / s_z(); int n = s_lines(rui_tr(r->label), 13, 400, 130, NULL); s_text(cr, rui_tr(r->label), 0, (H - n * s_lh(13, 400)) / 2, 13, 400, 130, 0); return TRUE; }
static double row_lay(void *d, double x, double y, double w) { Row *r = d; double h = r->lay(r->d, x + 140, y, w - 140); p_place(r->la, x, y, 130, h); return h; }
static void row(const char *label, double (*lay)(void *, double, double, double), void *d, double mb)
{
	Row *r = g_new0(Row, 1); r->label = label; r->lay = lay; r->d = d; r->la = gtk_drawing_area_new(); g_object_set_data_full(G_OBJECT(r->la), "row", r, g_free); g_signal_connect(r->la, "draw", G_CALLBACK(rl_draw), r); p_put(r->la);
	p_custom(row_lay, r, 0, mb); p_custom_find(label, 0);
}

/* ================================================================== the page's drop-downs, as the live page fills them (DSELS) */
static void on_sel(const char *v, void *d) { const char *k = d; const char *j = g(k); if (*j == '"') sets(k, v); else set(k, g_strdup(v)); }
static GtkWidget *dsel(const char *id, const char *k)
{
	const SetDSel *s = NULL; for (guint i = 0; i < G_N_ELEMENTS(DSELS); i++) if (!strcmp(DSELS[i].id, id)) s = &DSELS[i]; if (!s) return gtk_label_new(id);
	const char **v = g_new0(const char *, s->n), **l = g_new0(const char *, s->n); for (int i = 0; i < s->n; i++) { v[i] = s->o[i][0]; l[i] = s->o[i][1]; }
	char *cur = gs(k); GtkWidget *w = s_select(v, l, s->n, cur, on_sel, (gpointer)k); g_free(cur); g_free(v); g_free(l); p_label_named(id, w); return w;
}

static GtkWidget *dsel_cb(const char *id, const char *cur, void (*cb)(const char *, void *))
{
	const SetDSel *s = NULL; for (guint i = 0; i < G_N_ELEMENTS(DSELS); i++) if (!strcmp(DSELS[i].id, id)) s = &DSELS[i]; if (!s) return gtk_label_new(id);
	const char **v = g_new0(const char *, s->n), **l = g_new0(const char *, s->n); for (int i = 0; i < s->n; i++) { v[i] = s->o[i][0]; l[i] = s->o[i][1]; }
	GtkWidget *w = s_select(v, l, s->n, cur, cb, NULL); g_free(v); g_free(l); p_label_named(id, w); return w;
}
/* ================================================================== colours (input type=color) */
static void rgb_of(const char *h, double *r, double *g2, double *b) { unsigned v = 0; if (strlen(h) == 4) { unsigned a, bb, c; sscanf(h + 1, "%1x%1x%1x", &a, &bb, &c); v = a * 17 << 16 | bb * 17 << 8 | c * 17; } else sscanf(h + 1, "%6x", &v); *r = (v >> 16 & 255) / 255.0; *g2 = (v >> 8 & 255) / 255.0; *b = (v & 255) / 255.0; }
static gboolean colour_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	double z = s_z(), W = gtk_widget_get_allocated_width(w) / z, H = gtk_widget_get_allocated_height(w) / z, r, gg, b; char *v = gs(d); cairo_save(cr); cairo_scale(cr, z, z);
	cairo_set_source_rgb(cr, 0xef / 255.0, 0xef / 255.0, 0xef / 255.0); s_rrect(cr, .5, .5, W - 1, H - 1, 2); cairo_fill_preserve(cr);   /* (the page's colour inputs: Chromium's light button in dark too) */
	cairo_set_source_rgb(cr, 0x76 / 255.0, 0x76 / 255.0, 0x76 / 255.0); cairo_set_line_width(cr, 1); cairo_stroke(cr);
	rgb_of(v, &r, &gg, &b); cairo_set_source_rgb(cr, r, gg, b); cairo_rectangle(cr, 7, 5, W - 14, H - 10); cairo_fill_preserve(cr); cairo_set_source_rgb(cr, 0x77 / 255.0, 0x77 / 255.0, 0x77 / 255.0); cairo_stroke(cr);
	cairo_restore(cr); g_free(v); return TRUE;
}
static gboolean colour_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; const char *k = d; GtkWidget *dl = gtk_color_chooser_dialog_new(rui_tr("Color"), GTK_WINDOW(SW->win)); char *v = gs(k); GdkRGBA c; gdk_rgba_parse(&c, v); g_free(v);
	gtk_color_chooser_set_use_alpha(GTK_COLOR_CHOOSER(dl), FALSE); gtk_color_chooser_set_rgba(GTK_COLOR_CHOOSER(dl), &c); set_note("colour open %s", k);
	if (gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_OK) { gtk_color_chooser_get_rgba(GTK_COLOR_CHOOSER(dl), &c); char h[8]; snprintf(h, sizeof h, "#%02x%02x%02x", (int)lround(c.red * 255), (int)lround(c.green * 255), (int)lround(c.blue * 255)); sets(k, h);
		if ((!strcmp(k, "b1") || !strcmp(k, "b2")) && strcmp(g("dyn"), "\"\"")) { sets("dyn", ""); th_redraw(); } gtk_widget_queue_draw(w); }
	gtk_widget_destroy(dl); return TRUE;
}
static GtkWidget *colour(const char *k, double w)
{
	GtkWidget *a = gtk_drawing_area_new(); gtk_widget_set_can_focus(a, TRUE); gtk_widget_add_events(a, GDK_BUTTON_PRESS_MASK); gtk_widget_set_size_request(a, (int)lround(w * s_z()), (int)lround(27 * s_z()));
	g_signal_connect(a, "draw", G_CALLBACK(colour_draw), (gpointer)k); g_signal_connect(a, "button-press-event", G_CALLBACK(colour_press), (gpointer)k); p_label_named(k, a); return a;
}

/* ================================================================== the page's colour arithmetic (a11y25.js icRgb2hsl, icHsl2hex; accent56.js
   acVariant, acInk) and its icons (a11y25.js icSvg: IC_G's symbols on IC_STYLES' tiles, drawn as their SVG draws them) */
static unsigned hu(const char *h) { double r, g2, b; rgb_of(*h == '#' ? h : "#2563eb", &r, &g2, &b); return (unsigned)lround(r * 255) << 16 | (unsigned)lround(g2 * 255) << 8 | (unsigned)lround(b * 255); }
static void hsl(unsigned c, double *h, double *s, double *l)
{
	double r = (c >> 16) / 255.0, g2 = (c >> 8 & 255) / 255.0, b = (c & 255) / 255.0, mx = fmax(r, fmax(g2, b)), mn = fmin(r, fmin(g2, b)), d = mx - mn; *l = (mx + mn) / 2 * 100; *h = *s = 0;
	if (d > 0) { *s = (*l > 50 ? d / (2 - mx - mn) : d / (mx + mn)) * 100; *h = 60 * (mx == r ? (g2 - b) / d + (g2 < b ? 6 : 0) : mx == g2 ? (b - r) / d + 2 : (r - g2) / d + 4); }
}
static unsigned hslu(double h, double s, double l)
{
	h = fmod(fmod(h, 360) + 360, 360); s /= 100; l = fmax(0, fmin(100, l)) / 100; double a = s * fmin(l, 1 - l); unsigned c = 0;
	for (int n = 0; n < 3; n++) { double k = fmod((n ? 12 - 4 * n : 0) + h / 30, 12); c = c << 8 | (unsigned)lround(255 * (l - a * fmax(-1, fmin(k - 3, fmin(9 - k, 1))))); }
	return c;
}
static int GRAY;   /* (CSS's filter: grayscale(1) on what is drawn) */
static void rgbd(unsigned c, double *v) { for (int i = 0; i < 3; i++) v[i] = (c >> (16 - 8 * i) & 255) / 255.0; if (GRAY) v[0] = v[1] = v[2] = .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }
static void cu(cairo_t *cr, unsigned c, double a) { double v[3]; rgbd(c, v); cairo_set_source_rgba(cr, v[0], v[1], v[2], a); }
static void stop(cairo_pattern_t *p, double o, unsigned c, double a) { double v[3]; rgbd(c, v); cairo_pattern_add_color_stop_rgba(p, o, v[0], v[1], v[2], a); }
static unsigned mixu(unsigned a, unsigned b, double p) { unsigned c = 0; for (int s = 16; s >= 0; s -= 8) c |= (unsigned)lround((a >> s & 255) * p + (b >> s & 255) * (1 - p)) << s; return c; }
/* 1.6.3: Negative is the opposite hue made pale (lightness 82), or deep (26) for a light accent: accent56.js acVariant, rudolf-native.c variant */
static unsigned acv(unsigned c, int m) { if (m == 1) { double h, s, l; hsl(c, &h, &s, &l); return hslu(h + 180, s, l < 62 ? 82 : 26); } if (m == 2) { double h, s, l; hsl(c, &h, &s, &l); return hslu(h + 180, s, l); } return c; }
static unsigned ink(unsigned c) { double L[3]; rgbd(c, L); for (int i = 0; i < 3; i++) L[i] = L[i] <= .03928 ? L[i] / 12.92 : pow((L[i] + .055) / 1.055, 2.4); double Y = .2126 * L[0] + .7152 * L[1] + .0722 * L[2]; return 1.05 / (Y + .05) >= (Y + .05) / .05 ? 0xffffff : 0; }
/* (which of a drop-down's options a key holds: its place in the page's list) */
static int dsi(const char *id, const char *k) { char *v = gs(k); int r = 0; for (guint i = 0; i < G_N_ELEMENTS(DSELS); i++) if (!strcmp(DSELS[i].id, id)) for (int j = 0; j < DSELS[i].n; j++) if (!strcmp(DSELS[i].o[j][0], v)) r = j; g_free(v); return r; }
/* an SVG path's d (M L H V C Q A Z, absolute and relative) as cairo's; ends at '|' */
static const char *svgp(cairo_t *cr, const char *d)
{
	char c = 0; double x = 0, y = 0, sx = 0, sy = 0, a[7];
	for (;;) {
		while (*d == ' ' || *d == ',') d++; if (!*d || *d == '|') return d;
		if (g_ascii_isalpha(*d)) c = *d++;
		char u = g_ascii_toupper(c); int rel = c != u, n = u == 'Z' ? 0 : u == 'H' || u == 'V' ? 1 : u == 'C' ? 6 : u == 'A' ? 7 : u == 'Q' ? 4 : 2;
		for (int i = 0; i < n; i++) { while (*d == ' ' || *d == ',') d++; if (u == 'A' && (i == 3 || i == 4)) a[i] = *d++ - '0'; else { char *e; a[i] = g_ascii_strtod(d, &e); d = e; } }
		double ox = rel ? x : 0, oy = rel ? y : 0, ex = n > 1 ? ox + a[n - 2] : x, ey = n > 1 ? oy + a[n - 1] : y;
		if (u == 'Z') { cairo_close_path(cr); ex = sx; ey = sy; }
		else if (u == 'M') { cairo_move_to(cr, ex, ey); sx = ex; sy = ey; c = rel ? 'l' : 'L'; }
		else if (u == 'H') { ex = ox + a[0]; cairo_line_to(cr, ex, ey); }
		else if (u == 'V') { ey = oy + a[0]; cairo_line_to(cr, ex, ey); }
		else if (u == 'C') cairo_curve_to(cr, ox + a[0], oy + a[1], ox + a[2], oy + a[3], ex, ey);
		else if (u == 'Q') { double qx = ox + a[0], qy = oy + a[1]; cairo_curve_to(cr, x + 2 * (qx - x) / 3, y + 2 * (qy - y) / 3, ex + 2 * (qx - ex) / 3, ey + 2 * (qy - ey) / 3, ex, ey); }
		else if (u == 'A') {   /* (a circle's arc: rx = ry, no rotation, as the icons' are) */
			double dx = (x - ex) / 2, dy = (y - ey) / 2, d2 = dx * dx + dy * dy, r = fmax(a[0], sqrt(d2)), k = sqrt(fmax(0, (r * r - d2) / d2)) * (a[3] == a[4] ? -1 : 1), cx = k * dy + (x + ex) / 2, cy = -k * dx + (y + ey) / 2;
			(a[4] ? cairo_arc : cairo_arc_negative)(cr, cx, cy, r, atan2(y - cy, x - cx), atan2(ey - cy, ex - cx)); }
		else cairo_line_to(cr, ex, ey);
		x = ex; y = ey;
	}
}
/* IC_G's symbols the page shows here (the preview's eight; the title bars' ⚙️ and 📝 are gear and word): TYPE COLOUR [STROKE WIDTH] ':'
   DATA, '|' between: p a path, c a circle, r a rect (its rx), t the W; COLOUR g the symbol's (#fff), d its dark details (#334155), else
   the colour itself */
static const char *const ICG[8] = { "pg:M6 14h13l4 4h19v20H6z", "cg3:24 24 14|pg2.5:M10 24h28M24 10c-6 8-6 20 0 28M24 10c6 8 6 20 0 28", "pg:M14 8h15l8 8v26H14z|t2563eb:25.5 34 14",
	"pg:M20 12l16-4v22a5 5 0 11-3-4.6V14l-10 2.6V34a5 5 0 11-3-4.6z", "cg4:24 24 6|pg4:M24 8v6M24 34v6M8 24h6M34 24h6M12.7 12.7l4.2 4.2M31.1 31.1l4.2 4.2M12.7 35.3l4.2-4.2M31.1 16.9l4.2-4.2",
	"cg:24 24 14|cef4444:18 19 3|ceab308:26 16 3|c22c55e:31 22 3|c3b82f6:29 30 3|c94a3b8:19 29 3.5", "rg:12 8 24 32 3|rd:16 12 16 7 0|cd:18 25 2|cd:24 25 2|cd:30 25 2|cd:18 31 2|cd:24 31 2|cd:30 31 2",
	"pg3:M14 15h20l-2 25H16zM11 13h26M20 13v-3h8v3" };
static const unsigned ICB[8][2] = { { 0xf59e0b, 0xd97706 }, { 0x0ea5e9, 0x2563eb }, { 0x2563eb, 0x1e3a8a }, { 0xa855f7, 0x7e22ce }, { 0x64748b, 0x475569 }, { 0xec4899, 0xbe185d }, { 0x64748b, 0x334155 }, { 0x94a3b8, 0x64748b } };
static void glyph(cairo_t *cr, int k, unsigned g, int det)
{
	for (const char *s = ICG[k]; *s; ) {
		char t = *s++, *e, hx[7] = { 0 }; int one = *s == 'g' || *s == 'd'; memcpy(hx, s, one ? 0 : 6); unsigned c = *s == 'g' ? g : *s == 'd' ? (unsigned)det : (unsigned)strtoul(hx, NULL, 16); s += one ? 1 : 6;
		double w = g_ascii_strtod(s, &e), v[5]; s = e + 1; cairo_new_path(cr);
		if (t == 'p') s = svgp(cr, s); else for (int i = 0; i < (t == 'r' ? 5 : 3); i++) { v[i] = g_ascii_strtod(s, &e); s = e; }
		if (t == 'r') s_rrect(cr, v[0], v[1], v[2], v[3], v[4]); else if (t == 'c') cairo_arc(cr, v[0], v[1], v[2], 0, 2 * M_PI);
		cu(cr, c, 1);
		if (t == 't') { cairo_select_font_face(cr, "serif", CAIRO_FONT_SLANT_NORMAL, CAIRO_FONT_WEIGHT_BOLD); cairo_set_font_size(cr, v[2]); cairo_text_extents_t x; cairo_text_extents(cr, "W", &x); cairo_move_to(cr, v[0] - x.x_advance / 2, v[1]); cairo_show_text(cr, "W"); }
		else if (w > 0) { cairo_set_line_width(cr, w); cairo_stroke(cr); } else cairo_fill(cr);
		if (*s == '|') s++;
	}
}
static void sc(cairo_t *cr, double z, double cx, double cy) { cairo_translate(cr, cx, cy); cairo_scale(cr, z, z); cairo_translate(cr, -24, -24); }
static void fillg(cairo_t *cr, unsigned a, unsigned b, double y0, double y1) { cairo_pattern_t *p = cairo_pattern_create_linear(0, y0, 0, y1); stop(p, 0, a, 1); stop(p, 1, b, 1); cairo_set_source(cr, p); cairo_fill(cr); cairo_pattern_destroy(p); }
/* (icColors: the tile's two colours and the symbol's; with "Match icons to the wallpaper", ICDYN's: the wallpaper's hue, h + 1000 when dark) */
static double ICDH = -1;
static void icol(int k, unsigned *a, unsigned *b, unsigned *g, unsigned *det)
{
	*a = ICB[k][0]; *b = ICB[k][1]; *g = 0xffffff; *det = 0x334155; if (ICDH < 0) return;
	double oh, s, l; hsl(*a, &oh, &s, &l); int dk = ICDH >= 1000; double h = fmod(ICDH, 1000) + 180 + (oh / 360 - .5) * 48;
	if (dk) { *a = hslu(h, 72, 72); *b = hslu(h, 66, 58); *g = hslu(h, 60, 13); *det = 0xffffff; } else { *a = hslu(h, 70, 46); *b = hslu(h, 74, 31); }
}
/* (1.6.4) the kind of icons, a11y25.js's icStyleNow: 0 Rudolf icons, 1 Line icons (an account's Line (wireframe) style from before
   too, until the page has moved it), 2 Emoji */
static int ic_kind(void)
{
	char *k = gs("icons"), *st = gs("icstyle"); int r = !strcmp(k, "emoji") ? 2 : !strcmp(k, "line") || !strcmp(st, "line") ? 1 : 0; g_free(k); g_free(st); return r;
}
#define IC_LINE_ST 8   /* (icon()'s style for Line icons: icSvg's 'line', the Tabler outline set's paths, ICL) */
static int ic_style_now(void) { return ic_kind() == 1 ? IC_LINE_ST : dsi("dis", "icstyle"); }
/* (Rudolf icons chosen, the page's kind(): S.icons neither line nor emoji; Icon style and its preview are theirs) */
static int ic_rudolf(void) { char *k = gs("icons"); int r = strcmp(k, "line") && strcmp(k, "emoji"); g_free(k); return r; }
/* icon k (ICG's) at (x, y), sz px, in style st (IC_STYLES' place) */
static void icon(cairo_t *cr, int k, double x, double y, double sz, int st)
{
	unsigned a, b, g, det; icol(k, &a, &b, &g, &det); cairo_save(cr); cairo_translate(cr, x, y); cairo_scale(cr, sz / 48, sz / 48); cairo_set_miter_limit(cr, 4);
	switch (st) {
	case 1: s_rrect(cr, 2, 2, 44, 44, 9); cu(cr, a, 1); cairo_fill(cr); break;
	case 2: cairo_arc(cr, 24, 24, 22, 0, 2 * M_PI); fillg(cr, a, b, 2, 46); sc(cr, .84, 24, 24); break;
	case 3: s_rrect(cr, 3.5, 3.5, 41, 41, 11); cu(cr, a, 1); cairo_set_line_width(cr, 3); cairo_stroke(cr); sc(cr, .86, 24, 24); g = a; det = 0xffffff; break;
	case 4: sc(cr, 1.12, 24, 24); g = a; det = 0xffffff; break;
	case 5: s_rrect(cr, 2.5, 2.5, 43, 43, 12); cu(cr, a, .55); cairo_fill_preserve(cr); cu(cr, 0xffffff, .75); cairo_set_line_width(cr, 1.5); cairo_stroke(cr);
		svgp(cr, "M4 16 Q24 4 44 16 V9 Q44 4 38 4 H10 Q4 4 4 9 Z"); cu(cr, 0xffffff, .32); cairo_fill(cr); break;
	case 6: cairo_rectangle(cr, 3, 3, 42, 42); cu(cr, a, 1); cairo_fill(cr); cairo_set_line_width(cr, 3);
		for (int i = 0; i < 2; i++) { svgp(cr, i ? "M4.5 43.5 H43.5 V4.5" : "M4.5 43.5 V4.5 H43.5"); cu(cr, i ? 0 : 0xffffff, i ? .45 : .8); cairo_stroke(cr); } break;
	case 7: cairo_translate(cr, 24, 24); cairo_rotate(cr, -5 * M_PI / 180); cairo_translate(cr, -24, -24); s_rrect(cr, 4, 6, 40, 40, 10); cu(cr, 0, .22); cairo_fill(cr);
		s_rrect(cr, 2, 3, 42, 42, 10); cu(cr, 0xffffff, 1); cairo_fill(cr); s_rrect(cr, 5, 6, 36, 36, 8); fillg(cr, a, b, 6, 42); sc(cr, .78, 23, 24); break;
	case IC_LINE_ST:   /* (icSvg's: no tile; the lines white, or the wallpaper-matched colour; 1.75 wide on the 24 px grid, round) */
		cairo_translate(cr, 24, 24); cairo_scale(cr, 1.6667, 1.6667); cairo_translate(cr, -12, -12); cairo_new_path(cr); svgp(cr, ICL[k]);
		cu(cr, ICDH < 0 ? 0xffffff : a, 1); cairo_set_line_width(cr, 1.75); cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND); cairo_set_line_join(cr, CAIRO_LINE_JOIN_ROUND); cairo_stroke(cr);
		cairo_restore(cr); return;
	default: s_rrect(cr, 2, 2, 44, 44, 11); fillg(cr, a, b, 2, 46);
	}
	glyph(cr, k, g, det); cairo_restore(cr);
}


/* ================================================================== Northern lights (aurora58.js) and the Spirit Falls statue (statue58.js):
   .aurrow and .strow, 6 px under the row before, their .acrow lines (a check box or a word, then a drop-down 10 px after it, 25 px tall),
   their .msg 4 px under */
typedef struct { GtkWidget *ck, *sel, *msg, *lab2, *sel2; char *t; double mh; int statue; } Ext;
static Ext AUR, STA;
static char *st_text(void)
{
	char *a = gs("accent"); for (char *p = a; *p; p++) *p = g_ascii_tolower(*p); const char *an = NULL;
	for (guint i = 0; i < G_N_ELEMENTS(STOF); i++) if (!strcmp(STOF[i][0], a)) an = STOF[i][1];
	if (!an) { double r, gg, b, bd = 1e9; rgb_of(*a == '#' ? a : "#2563eb", &r, &gg, &b); an = "dog";
		for (guint i = 0; i < G_N_ELEMENTS(STOF); i++) { double r2, g2, b2; rgb_of(STOF[i][0], &r2, &g2, &b2); double d = pow((r - r2) * 255, 2) + pow((gg - g2) * 255, 2) + pow((b - b2) * 255, 2); if (d < bd) { bd = d; an = STOF[i][1]; } } }
	const char *nm = an; for (guint i = 0; i < G_N_ELEMENTS(STNAMES); i++) if (!strcmp(STNAMES[i][0], an)) nm = STNAMES[i][1]; g_free(a);
	return g_strdup_printf("The %s stands on the right bank. Each accent colour has its own statue: the twelve animals of the Chinese zodiac, a panda, an elephant, a leopard and a deer. Its carvings glow faintly in the accent colour, and at night paper lanterns rise into the sky in it: Normal is the accent colour; Negative is the opposite colour made pale (or deep, for a light accent); Complementary is the colour opposite it on the colour wheel.", nm);
}
static gboolean ext_msg_draw(GtkWidget *w, cairo_t *cr, gpointer d) { Ext *e = d; s_col(cr, "msg", 1); s_text(cr, e->t, 0, 0, 13, 400, gtk_widget_get_allocated_width(w) / s_z(), 0); return TRUE; }
static gboolean word_draw(GtkWidget *w, cairo_t *cr, gpointer d) { s_col(cr, "fg", 1); s_text(cr, rui_tr(d), 0, (gtk_widget_get_allocated_height(w) / s_z() - s_lh(13, 400)) / 2, 13, 400, 0, 0); return TRUE; }
static double wordw(const char *t) { double w; s_lines(rui_tr(t), 13, 400, 0, &w); return w; }
static double ext_lay(void *d, double x, double y, double w)
{
	Ext *e = d; double cy = y + 6, mh;
	if (!e->statue) { double cw = p_nat_w(e->ck); p_place(e->ck, x, cy + 3, 0, 0); p_place(e->sel, x + cw + 10, cy, 142, 25); }
	else { double ww = wordw("Glow"); p_place(e->ck, x, cy, ww + 1, 25); p_place(e->sel, x + ww + 10, cy, 142, 25); }
	cy += 25 + 4; mh = fmax(18, s_lines(e->t, 13, 400, w, NULL) * s_lh(13, 400)); p_place(e->msg, x, cy, w, mh); cy += mh;
	if (e->statue) { double ww = wordw("Sky lanterns at night"); p_place(e->lab2, x, cy, ww + 1, 25); p_place(e->sel2, x + ww + 10, cy, 142, 25); cy += 25; }
	return cy - y;
}
static void on_aur(int on, void *d) { (void)d; set("aur", g_strdup(on ? "true" : "false")); gtk_widget_set_sensitive(AUR.sel, on); }
static GtkWidget *word(const char *t) { GtkWidget *a = gtk_drawing_area_new(); g_signal_connect(a, "draw", G_CALLBACK(word_draw), (gpointer)t); return a; }
static GtkWidget *msgw(Ext *e) { GtkWidget *a = gtk_drawing_area_new(); g_signal_connect(a, "draw", G_CALLBACK(ext_msg_draw), e); return a; }
static double zero_lay(void *d, double x, double y, double w) { (void)d; (void)x; (void)y; (void)w; return 0; }
static void rows_ext(void)
{
	g_free(AUR.t); memset(&AUR, 0, sizeof AUR); AUR.t = g_strdup(rui_tr("The lights take the accent colour: Normal is the accent colour; Negative is the opposite colour made pale (or deep, for a light accent); Complementary is the colour opposite it on the colour wheel."));
	AUR.ck = rui_check("At night, with Glacier Lake", !strcmp(g("aur"), "true"), on_aur, NULL); AUR.sel = dsel("daurm", "aurm"); gtk_widget_set_sensitive(AUR.sel, !strcmp(g("aur"), "true")); AUR.msg = msgw(&AUR);
	p_put(AUR.ck); p_put(AUR.sel); p_put(AUR.msg); p_label_named("daur", AUR.ck); row("Northern lights", ext_lay, &AUR, 10); p_custom(zero_lay, NULL, 0, 0); p_custom_find("At night, with Glacier Lake", 0);
	g_free(STA.t); memset(&STA, 0, sizeof STA); STA.statue = 1; STA.t = st_text(); STA.ck = word("Glow"); STA.sel = dsel("dstm", "stm"); STA.msg = msgw(&STA); STA.lab2 = word("Sky lanterns at night"); STA.sel2 = dsel("dlnm", "lnm");
	p_put(STA.ck); p_put(STA.sel); p_put(STA.msg); p_put(STA.lab2); p_put(STA.sel2); row("Spirit Falls statue", ext_lay, &STA, 10);
}


/* ================================================================== Picture (wallpaper31.js): "None" or the picture (its thumbnail and name,
   Remove, Position), Choose from my files…, From this computer…. A picture of your own is kept as the page keeps it: a JPEG data URL in
   IndexedDB's rudolfos/kv as "wp:ID", which rudolfd mirrors for every engine (idbm/put, its file named by idbmName's FNV-1a), the ids
   kept in bd95wpids:ACCT; S.wpimg (the id), S.wpname and dyn '' in the working copy (wpUse) */
typedef struct { GtkWidget *none, *th, *nm, *bf, *bc, *br, *pos, *posl, *msg; char *t; GdkPixbuf *pb; char id[24]; } Pic;
static Pic PIC;
static char *idbm_name(const char *key)
{
	char *k = set_jesc(key), *s = g_strdup_printf("rudolfos%ckv%c\"%s\"", 0, 0, k); size_t n = 8 + 1 + 2 + 1 + strlen(k) + 2; guint64 h = 0xcbf29ce484222325ULL;
	for (size_t i = 0; i < n; i++) { h ^= (unsigned char)s[i]; h *= 0x100000001b3ULL; } g_free(s); g_free(k); return g_strdup_printf("%016" G_GINT64_MODIFIER "x", h);
}
static GdkPixbuf *wp_get(const char *id)
{
	char *key = g_strdup_printf("wp:%s", id), *f = idbm_name(key), path[80]; snprintf(path, sizeof path, "/api/idbm/get?f=%s", f); g_free(f); g_free(key);
	RuiJ *j = rui_get(path); const char *v = rui_jstr(j, "v"); GdkPixbuf *pb = NULL;
	if (v && g_str_has_prefix(v, "data:image")) { const char *c = strchr(v, ','); gsize n = 0; guchar *b = c ? g_base64_decode(c + 1, &n) : NULL; GdkPixbufLoader *l = gdk_pixbuf_loader_new();
		if (b && gdk_pixbuf_loader_write(l, b, n, NULL) && gdk_pixbuf_loader_close(l, NULL)) { pb = gdk_pixbuf_loader_get_pixbuf(l); if (pb) g_object_ref(pb); } else gdk_pixbuf_loader_close(l, NULL); g_object_unref(l); g_free(b); }
	rui_jfree(j); return pb;
}
static gboolean pic_msg_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; s_col(cr, "msg", 1); s_text(cr, PIC.t ? PIC.t : "", 0, 0, 13, 400, gtk_widget_get_allocated_width(w) / s_z(), 0); return TRUE; }
static gboolean pic_none_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; s_col(cr, "msg", 1); s_text(cr, rui_tr("None"), 0, (gtk_widget_get_allocated_height(w) / s_z() - s_lh(13, 400)) / 2, 13, 400, 0, 0); return TRUE; }
static gboolean pic_nm_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; char *n = gs("wpname"); s_col(cr, "fg", 1); s_text(cr, *n ? n : rui_tr("Picture"), 0, (gtk_widget_get_allocated_height(w) / s_z() - s_lh(13, 400)) / 2, 13, 400, 0, 0); g_free(n); return TRUE; }
static gboolean pic_th_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d; double z = s_z(); cairo_save(cr); cairo_scale(cr, z, z); s_rrect(cr, 0, 0, 64, 36, 4); cairo_clip(cr);
	if (PIC.pb) { double iw = gdk_pixbuf_get_width(PIC.pb), ih = gdk_pixbuf_get_height(PIC.pb), sc = fmax(64 / iw, 36 / ih); cairo_save(cr); cairo_translate(cr, (64 - iw * sc) / 2, (36 - ih * sc) / 2); cairo_scale(cr, sc, sc); gdk_cairo_set_source_pixbuf(cr, PIC.pb, 0, 0); cairo_paint(cr); cairo_restore(cr); }
	cairo_reset_clip(cr); s_col(cr, "bd", 1); cairo_set_line_width(cr, 1); s_rrect(cr, .5, .5, 63, 35, 3.5); cairo_stroke(cr); cairo_restore(cr); return TRUE;
}
static int pic_on(void) { char *w = gs("wpimg"); int on = *w && PIC.pb && !strcmp(w, PIC.id); g_free(w); return on; }
static double pic_lay(void *d, double x, double y, double w)
{
	(void)d; int on = pic_on(); double bh = p_nat_h(PIC.bf), cx = x, rowh = on ? fmax(38, bh) : bh;
	gtk_widget_set_visible(PIC.none, !on); gtk_widget_set_visible(PIC.th, on); gtk_widget_set_visible(PIC.nm, on); gtk_widget_set_visible(PIC.br, on); gtk_widget_set_visible(PIC.pos, on); gtk_widget_set_visible(PIC.posl, on);
	if (on) { p_place(PIC.th, cx, y + (rowh - 38) / 2 + 1, 64, 36); cx += 66 + 8; char *n = gs("wpname"); double nw = wordw(*n ? n : "Picture"); g_free(n); p_place(PIC.nm, cx, y + (rowh - 18) / 2, nw + 1, 18); cx += nw + 8; }
	else { double nw = wordw("None"); p_place(PIC.none, cx, y + (bh - 18) / 2, nw + 1, 18); cx += nw + 8; }
	p_place(PIC.bf, cx, y + (rowh - bh) / 2, 0, 0); cx += p_nat_w(PIC.bf) + 8; p_place(PIC.bc, cx, y + (rowh - bh) / 2, 0, 0); cx += p_nat_w(PIC.bc) + 8; if (on) p_place(PIC.br, cx, y + (rowh - bh) / 2, 0, 0);
	double cy = y + rowh; if (on) { double pw = wordw("Position"), sp = wordw("a a") - wordw("aa"); cy += 6; p_place(PIC.posl, x, cy, pw + 1, 25); p_place(PIC.pos, x + pw + sp, cy, 0, 25); cy += 25; }
	double mh = fmax(18, PIC.t && *PIC.t ? s_lines(PIC.t, 13, 400, w, NULL) * s_lh(13, 400) : 0); p_place(PIC.msg, x, cy + 4, w, mh); return cy + 4 + mh - y;
}
static void pic_say(const char *t) { g_free(PIC.t); PIC.t = g_strdup(rui_tr(t)); gtk_widget_queue_draw(PIC.msg); p_relayout(); set_note("wpm %s", t); }
/* (wpUse: the picture kept, only it and the one applied kept with it) */
static void pic_use(GdkPixbuf *src, const char *name)
{
	int sw = gdk_screen_get_width(gdk_screen_get_default()); double max = fmin(2560, fmax(1280, sw)), k = fmin(1, max / gdk_pixbuf_get_width(src));
	int w = MAX(1, (int)lround(gdk_pixbuf_get_width(src) * k)), h = MAX(1, (int)lround(gdk_pixbuf_get_height(src) * k));
	GdkPixbuf *bg = gdk_pixbuf_new(GDK_COLORSPACE_RGB, FALSE, 8, w, h); gdk_pixbuf_fill(bg, 0x000000ff);
	gdk_pixbuf_composite(src, bg, 0, 0, w, h, 0, 0, k, k, GDK_INTERP_BILINEAR, 255);
	gchar *buf = NULL; gsize n = 0; if (!gdk_pixbuf_save_to_buffer(bg, &buf, &n, "jpeg", NULL, "quality", "90", NULL)) { g_object_unref(bg); pic_say("This file is not a picture Rudolf OS can show."); return; }
	char *b64 = g_base64_encode((guchar *)buf, n); g_free(buf); char id[24]; snprintf(id, sizeof id, "%s", ""); { gint64 ms = g_get_real_time() / 1000; char t[24]; int i = 0; do { int dg = ms % 36; t[i++] = dg < 10 ? '0' + dg : 'a' + dg - 10; ms /= 36; } while (ms && i < 20); for (int q = 0; q < i; q++) id[q] = t[i - 1 - q]; id[i] = 0; }
	char *key = g_strdup_printf("wp:%s", id), *f = idbm_name(key), path[80], *body = g_strdup_printf("{\"db\":\"rudolfos\",\"store\":\"kv\",\"key\":\"%s\",\"v\":\"data:image/jpeg;base64,%s\"}", key, b64); g_free(b64);
	snprintf(path, sizeof path, "/api/idbm/put?f=%s", f); int c = rui_http("POST", path, body, strlen(body), NULL, NULL); set_note("POST idbm/put?f=%s %d (%s)", f, c, key); g_free(body); g_free(f); g_free(key);
	if (c != 200) { g_object_unref(bg); pic_say("The picture could not be kept."); return; }
	/* (the others go: only this one, the one shown and the one applied stay) */
	char wk[120]; snprintf(wk, sizeof wk, "bd95wpids:%s", ACCT); char *cur = gs("wpimg"), *ap = NULL; { int ci = ki("wpimg"); if (ci >= 0 && C_[ci]) { char *w2 = g_strdup_printf("{\"x\":%s}", C_[ci]); RuiJ *o = rui_jparse(w2); ap = g_strdup(set_jstr(o, "x", "")); rui_jfree(o); g_free(w2); } }
	RuiJ *ids = set_ls_get(wk), *L = rui_jprop(ids, "x"); for (int i = 0; rui_jtype(L) == 4 && i < rui_jlen(L); i++) { const char *x = rui_jsval(rui_jat(L, i)); if (!x || !strcmp(x, id) || !strcmp(x, cur) || (ap && !strcmp(x, ap))) continue;
		char *k2 = g_strdup_printf("wp:%s", x), *f2 = idbm_name(k2), p2[80]; snprintf(p2, sizeof p2, "/api/idbm/del?f=%s", f2); int c2 = rui_http("POST", p2, "", 0, NULL, NULL); set_note("POST idbm/del?f=%s %d (%s)", f2, c2, k2); g_free(k2); g_free(f2); }
	rui_jfree(ids); GString *keep = g_string_new("["); g_string_append_printf(keep, "\"%s\"", id); if (*cur && strcmp(cur, id)) g_string_append_printf(keep, ",\"%s\"", cur); if (ap && *ap && strcmp(ap, id) && strcmp(ap, cur)) g_string_append_printf(keep, ",\"%s\"", ap); g_string_append_c(keep, ']');
	set_ls_set(wk, keep->str); g_string_free(keep, TRUE); g_free(cur); g_free(ap);
	if (PIC.pb) g_object_unref(PIC.pb); PIC.pb = bg; snprintf(PIC.id, sizeof PIC.id, "%s", id); sets("wpimg", id); char nm[81]; snprintf(nm, sizeof nm, "%s", name ? name : "Picture"); sets("wpname", nm);
	if (strcmp(g("dyn"), "\"\"")) { sets("dyn", ""); th_redraw(); } pic_say(""); gtk_widget_queue_draw(PIC.th); gtk_widget_queue_draw(PIC.nm);
}
static void pic_computer(GtkButton *b, gpointer d)
{
	(void)b; (void)d; GtkWidget *dl = gtk_file_chooser_dialog_new(rui_tr("From this computer…"), GTK_WINDOW(SW->win), GTK_FILE_CHOOSER_ACTION_OPEN, rui_tr("Cancel"), GTK_RESPONSE_CANCEL, rui_tr("Open"), GTK_RESPONSE_ACCEPT, NULL);
	GtkFileFilter *f = gtk_file_filter_new(); gtk_file_filter_add_pixbuf_formats(f); gtk_file_chooser_set_filter(GTK_FILE_CHOOSER(dl), f); gtk_dialog_set_default_response(GTK_DIALOG(dl), GTK_RESPONSE_ACCEPT);
	const char *tp = getenv("RUDOLF_SET_PICK");   /* (the tests: the file the chooser would give) */
	char *fn = tp && *tp ? g_strdup(tp) : gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_ACCEPT ? gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dl)) : NULL; gtk_widget_destroy(dl); if (!fn) return;
	GdkPixbuf *pb = gdk_pixbuf_new_from_file(fn, NULL); if (!pb) pic_say("This file is not a picture Rudolf OS can show."); else { char *bn = g_path_get_basename(fn); pic_use(pb, bn); g_free(bn); g_object_unref(pb); } g_free(fn);
}
/* Choose from my files… (wallpaper31.js wpFromFiles: apps25a.js pickVfsFile's window, "Choose a picture for the desktop": ⬆, the folder's
   address, its folders and pictures (WP_RE), a double-click or Enter opening one, Cancel). The page's C: is its own storage, read by the
   page alone; an account whose files are on the disk (home56.js: C:\USERS\NAME is the view of rudolfd's /persist/accounts/ID) has them
   through rudolfd's home/tree and home/read, so this window shows that home, from Documents, as C: names it (the six folders in capitals,
   hidden files left out); it goes no higher than the home, as the rest of C: is the page's own. Other accounts are told so */
static struct { GtkWidget *w, *up, *addr; RuiTable *t; RuiJ *tree; char *cur; GPtrArray *nm; } PK;
static const char *const HDT[6][2] = { { "Desktop", "DESKTOP" }, { "Documents", "DOCUMENTS" }, { "Pictures", "PICTURES" }, { "Music", "MUSIC" }, { "Videos", "VIDEOS" }, { "Downloads", "DOWNLOADS" } };
static const char *cname(const char *rel, const char *n) { if (!*rel) for (int i = 0; i < 6; i++) if (!strcmp(HDT[i][0], n)) return HDT[i][1]; return n; }
static int wp_re(const char *n) { const char *e = strrchr(n, '.'); static const char *const X[] = { "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg" }; for (guint i = 0; e && i < G_N_ELEMENTS(X); i++) if (!g_ascii_strcasecmp(e + 1, X[i])) return 1; return 0; }
typedef struct { char *n, *c; int d; double s; } PkRow;
static int pk_pic(const char *n) { const char *e = strrchr(n, '.'); static const char *const X[] = { "png", "jpg", "jpeg", "gif", "webp" }; for (guint i = 0; e && i < G_N_ELEMENTS(X); i++) if (!g_ascii_strcasecmp(e + 1, X[i])) return 1; return 0; }   /* (fIcon's 🖼️) */
static gint pk_cmp(gconstpointer a, gconstpointer b) { const PkRow *p = *(PkRow *const *)a, *q = *(PkRow *const *)b; return p->d != q->d ? q->d - p->d : g_utf8_collate(p->c, q->c); }
static void pk_row_free(gpointer p) { PkRow *r = p; g_free(r->n); g_free(r->c); g_free(r); }
static void pk_draw(void)
{
	int ch = set_chome();   /* (1.6.5: no C: drive: "Home/Pictures", as the page's pShow writes it) */
	GString *a = g_string_new(ch ? "Home" : "C:\\USERS\\"); if (!ch) { char *u = g_ascii_strup(ME, -1); for (char *p = u; *p; p++) if (strchr("\\/:*?\"<>|", *p)) *p = '_'; g_string_append_printf(a, "%.40s", u); g_free(u); }
	if (*PK.cur) { char **pp = g_strsplit(PK.cur, "/", -1); for (int i = 0; pp[i]; i++) g_string_append_printf(a, ch ? "/%s" : "\\%s", ch || i ? pp[i] : cname("", pp[i])); g_strfreev(pp); }
	gtk_entry_set_text(GTK_ENTRY(PK.addr), a->str); gtk_widget_set_sensitive(PK.up, *PK.cur != 0);
	if (PK.nm) g_ptr_array_unref(PK.nm); PK.nm = g_ptr_array_new_with_free_func(pk_row_free); RuiJ *it = rui_jprop(PK.tree, "items"); size_t cl = strlen(PK.cur);
	for (int i = 0; i < rui_jlen(it); i++) { RuiJ *x = rui_jat(it, i); const char *p = rui_jstr(x, "p"); if (!p) continue; const char *n = p;
		if (cl) { if (strncmp(p, PK.cur, cl) || p[cl] != '/') continue; n = p + cl + 1; } if (strchr(n, '/') || *n == '.' || !*n) continue; int d = rui_jnum(x, "d", 0) > 0;
		if (!d && !wp_re(n)) continue; PkRow *r = g_new0(PkRow, 1); r->n = g_strdup(n); r->c = g_strdup(cname(PK.cur, n)); r->d = d; r->s = rui_jnum(x, "s", 0); g_ptr_array_add(PK.nm, r); }
	g_ptr_array_sort(PK.nm, pk_cmp); rui_table_clear(PK.t); GString *nt = g_string_new(NULL);
	for (guint i = 0; i < PK.nm->len; i++) { PkRow *r = g_ptr_array_index(PK.nm, i); char *c = g_strdup_printf("%s %s", r->d ? "📁" : r->s > 1.5 * 1048576 ? "💽" : pk_pic(r->c) ? "🖼️" : "📃", r->c);
		const char *cs[1] = { c }; rui_table_add(PK.t, cs, i); g_string_append_printf(nt, "%s%s", i ? "|" : "", r->c); g_free(c); }
	rui_table_done(PK.t); if (PK.nm->len) rui_table_select(PK.t, 0); set_note("pick %s rows %s", a->str, nt->str); g_string_free(nt, TRUE); g_string_free(a, TRUE);
}
static void (*PK_USE)(GdkPixbuf *, const char *), (*PK_SAY)(const char *);
static void pk_close(void) { if (PK.w) gtk_widget_destroy(PK.w); }
static void pk_gone(GtkWidget *w, gpointer d) { (void)w; (void)d; PK.w = NULL; rui_jfree(PK.tree); PK.tree = NULL; g_free(PK.cur); PK.cur = NULL; if (PK.nm) g_ptr_array_unref(PK.nm); PK.nm = NULL; }
static void pk_up(GtkButton *b, gpointer d) { (void)b; (void)d; char *s = strrchr(PK.cur, '/'); if (s) *s = 0; else *PK.cur = 0; pk_draw(); gtk_widget_grab_focus(rui_table_widget(PK.t)); }
static void pk_open(long id)
{
	if (id < 0 || id >= (long)PK.nm->len) return; PkRow *r = g_ptr_array_index(PK.nm, id);
	if (r->d) { char *c = *PK.cur ? g_strdup_printf("%s/%s", PK.cur, r->n) : g_strdup(r->n); g_free(PK.cur); PK.cur = c; pk_draw(); return; }
	void (*use)(GdkPixbuf *, const char *) = PK_USE ? PK_USE : pic_use; void (*tell)(const char *) = PK_USE ? PK_SAY : pic_say;   /* (1.6.5: for the desktop's picture, or the account's) */
	char *rel = *PK.cur ? g_strdup_printf("%s/%s", PK.cur, r->n) : g_strdup(r->n), *a = g_uri_escape_string(ACCT, NULL, FALSE), *p = g_uri_escape_string(rel, NULL, FALSE), *path = g_strdup_printf("/api/home/read?acct=%s&path=%s", a, p), *out = NULL, *nm = g_strdup(r->c); size_t n = 0;
	int c = rui_http("GET", path, NULL, 0, &out, &n); set_note("GET %s %d", path + 5, c); GdkPixbuf *pb = NULL; pk_close();
	if (c == 200 && out) { GdkPixbufLoader *l = gdk_pixbuf_loader_new(); if (gdk_pixbuf_loader_write(l, (guchar *)out, n, NULL) && gdk_pixbuf_loader_close(l, NULL) && (pb = gdk_pixbuf_loader_get_pixbuf(l))) g_object_ref(pb); else gdk_pixbuf_loader_close(l, NULL); g_object_unref(l); if (!pb) pb = webp_mem(out, n); }
	if (pb) { use(pb, nm); g_object_unref(pb); } else tell("This file is not a picture Rudolf OS can show.");
	g_free(out); g_free(path); g_free(p); g_free(a); g_free(rel); g_free(nm);
}
/* (a click chooses a row, a second on it soon after opens it: the page's dblclick; Enter opens the row chosen) */
static void pk_row(long id, int how, double x, double y, void *d)
{
	(void)x; (void)y; (void)d; static guint32 t0; static long id0 = -1; guint32 t = gtk_get_current_event_time(); int dc = 400; g_object_get(gtk_settings_get_default(), "gtk-double-click-time", &dc, NULL);
	if (how == 0 && id == id0 && t - t0 <= (guint32)dc) { id0 = -1; pk_open(id); return; } if (how == 0) { id0 = id; t0 = t; }
	if (how == 0 || how == 5) rui_table_select(PK.t, id); else if (how == 2) pk_open(id);
}
static gboolean pk_key(GtkWidget *w, GdkEventKey *e, gpointer d) { (void)d; if (e->keyval == GDK_KEY_Escape) { gtk_widget_destroy(w); return TRUE; } return FALSE; }
static void pk_cancel(GtkButton *b, gpointer d) { (void)b; (void)d; set_note("pick cancelled"); pk_close(); }
static void pk_ask(const char *title)
{
	if (PK.w) { gtk_window_present(GTK_WINDOW(PK.w)); return; }
	RuiJ *u = set_ls_get("bd95user"), *ac = rui_jprop(rui_jprop(u, "x"), "accts"); int disk = 0; for (int i = 0; i < rui_jlen(ac); i++) if (!g_strcmp0(rui_jstr(rui_jat(ac, i), "id"), ACCT)) disk = rui_jbool(rui_jat(ac, i), "disk"); rui_jfree(u);
	char *a = g_uri_escape_string(ACCT, NULL, FALSE), *q = g_strdup_printf("/api/home/tree?acct=%s", a); RuiJ *t = disk ? rui_get(q) : NULL; set_note("pick disk %d %s", disk, t ? "tree" : "none"); g_free(a); g_free(q);
	if (!t) { (PK_USE ? PK_SAY : pic_say)(PK_USE && !disk ? "Your files are in the desktop's own storage, which only the desktop opens: choose the picture in Chromium or Lite mode." : disk ? "Your files on the disk could not be read (rudolfd's home): sign out and in again, or use From this computer…." : "Your files are in the desktop's own storage, which only the desktop opens: choose from them in the desktop's Settings, or use From this computer…."); return; }
	double z = s_z(); PK.tree = t; PK.cur = g_strdup("Documents"); { int f = 0; RuiJ *it = rui_jprop(t, "items"); for (int i = 0; i < rui_jlen(it); i++) if (!g_strcmp0(rui_jstr(rui_jat(it, i), "p"), "Documents")) f = 1; if (!f) *PK.cur = 0; }
	PK.w = gtk_window_new(GTK_WINDOW_TOPLEVEL); gtk_window_set_title(GTK_WINDOW(PK.w), rui_tr(title)); gtk_window_set_transient_for(GTK_WINDOW(PK.w), GTK_WINDOW(SW->win)); gtk_window_set_modal(GTK_WINDOW(PK.w), TRUE);
	gtk_window_set_default_size(GTK_WINDOW(PK.w), (int)lround(520 * z), (int)lround(420 * z)); g_signal_connect(PK.w, "destroy", G_CALLBACK(pk_gone), NULL); g_signal_connect(PK.w, "key-press-event", G_CALLBACK(pk_key), NULL);
	int g = (int)lround(6 * z); GtkWidget *v = gtk_box_new(GTK_ORIENTATION_VERTICAL, g), *h = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, g), *f = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0); gtk_container_set_border_width(GTK_CONTAINER(v), (guint)lround(8 * z));
	PK.up = rui_button("⬆", 0); g_signal_connect(PK.up, "clicked", G_CALLBACK(pk_up), NULL); PK.addr = rui_entry(""); gtk_editable_set_editable(GTK_EDITABLE(PK.addr), FALSE);
	gtk_box_pack_start(GTK_BOX(h), PK.up, FALSE, FALSE, 0); gtk_box_pack_start(GTK_BOX(h), PK.addr, TRUE, TRUE, 0); gtk_box_pack_start(GTK_BOX(v), h, FALSE, FALSE, 0);
	PK.t = rui_table_new(1); rui_table_col(PK.t, 0, "", RUI_LEFT, 1); rui_table_nohead(PK.t, 1); rui_table_on(PK.t, pk_row, NULL, NULL); GtkWidget *tw = rui_table_widget(PK.t);
	gtk_box_pack_start(GTK_BOX(v), rui_scroller(tw), TRUE, TRUE, 0); GtkWidget *c = rui_button("Cancel", 0); g_signal_connect(c, "clicked", G_CALLBACK(pk_cancel), NULL); gtk_box_pack_end(GTK_BOX(f), c, FALSE, FALSE, 0); gtk_box_pack_start(GTK_BOX(v), f, FALSE, FALSE, 0);
	gtk_container_add(GTK_CONTAINER(PK.w), v); p_label_named("pkup", PK.up); p_label_named("pklist", tw); p_label_named("pkc", c); pk_draw(); gtk_widget_show_all(PK.w); gtk_widget_grab_focus(tw);
}
static void pic_files(GtkButton *b, gpointer d) { (void)b; (void)d; PK_USE = NULL; pk_ask("Choose a picture for the desktop"); }
void pk_choose(const char *title, void (*use)(GdkPixbuf *, const char *), void (*tell)(const char *)) { PK_USE = use; PK_SAY = tell; pk_ask(title); }   /* (settings_face.c) */
static void pic_remove(GtkButton *b, gpointer d) { (void)b; (void)d; sets("wpimg", ""); sets("wpname", ""); p_relayout(); }
static void on_wpfit(const char *v, void *d) { (void)d; sets("wpfit", v); }
static void row_pic(void)
{
	char *w = gs("wpimg"); if (*w && strcmp(w, PIC.id)) { if (PIC.pb) g_object_unref(PIC.pb); PIC.pb = wp_get(w); snprintf(PIC.id, sizeof PIC.id, "%s", PIC.pb ? w : ""); } g_free(w);
	PIC.none = gtk_drawing_area_new(); g_signal_connect(PIC.none, "draw", G_CALLBACK(pic_none_draw), NULL); PIC.msg = gtk_drawing_area_new(); g_signal_connect(PIC.msg, "draw", G_CALLBACK(pic_msg_draw), NULL);
	PIC.th = gtk_drawing_area_new(); g_signal_connect(PIC.th, "draw", G_CALLBACK(pic_th_draw), NULL); PIC.nm = gtk_drawing_area_new(); g_signal_connect(PIC.nm, "draw", G_CALLBACK(pic_nm_draw), NULL);
	g_free(PIC.t); PIC.t = NULL; PIC.bf = rui_button("Choose from my files…", 0); PIC.bc = rui_button("From this computer…", 0); PIC.br = rui_button("Remove", 0);
	g_signal_connect(PIC.bf, "clicked", G_CALLBACK(pic_files), NULL); g_signal_connect(PIC.bc, "clicked", G_CALLBACK(pic_computer), NULL); g_signal_connect(PIC.br, "clicked", G_CALLBACK(pic_remove), NULL);
	char *fit = gs("wpfit"); { const char *v[8], *l[8]; int n = 0; for (guint i = 0; i < G_N_ELEMENTS(WPFITS) && n < 8; i++, n++) { v[n] = WPFITS[i][0]; l[n] = WPFITS[i][1]; } PIC.pos = s_select(v, l, n, fit, on_wpfit, NULL); p_label_named("wpfit", PIC.pos); } g_free(fit);
	PIC.posl = word("Position"); p_put(PIC.posl); gtk_widget_set_no_show_all(PIC.posl, TRUE);
	p_put(PIC.none); p_put(PIC.th); p_put(PIC.nm); p_put(PIC.bf); p_put(PIC.bc); p_put(PIC.br); p_put(PIC.pos); p_put(PIC.msg);
	gtk_widget_set_no_show_all(PIC.th, TRUE); gtk_widget_set_no_show_all(PIC.nm, TRUE); gtk_widget_set_no_show_all(PIC.br, TRUE); gtk_widget_set_no_show_all(PIC.pos, TRUE);
	p_label_named("wpf", PIC.bf); p_label_named("wpc", PIC.bc); p_label_named("wpr", PIC.br); row("Picture", pic_lay, NULL, 10);
}

/* ================================================================== the desktop's background (bgCSS: a picture of your own, the dynamic background's
   picture, or Background style with Color 1 and Color 2) in a W x H box: the icon style preview's (.icprev takes the page's background) and,
   lock set, the lock screen's (lkPaint: over #0b1020, a style's pattern once over the whole box) */
static void pic_box(cairo_t *cr, GdkPixbuf *pb, double W, double H, int fit)
{
	double iw = gdk_pixbuf_get_width(pb), ih = gdk_pixbuf_get_height(pb), sx = fit == 0 ? fmax(W / iw, H / ih) : fit == 1 ? fmin(W / iw, H / ih) : fit == 2 ? W / iw : 1, sy = fit == 2 ? H / ih : sx;
	cairo_save(cr); if (fit < 4) cairo_translate(cr, (W - iw * sx) / 2, (H - ih * sy) / 2); cairo_scale(cr, sx, sy); gdk_cairo_set_source_pixbuf(cr, pb, 0, 0);
	cairo_pattern_set_extend(cairo_get_source(cr), fit == 4 ? CAIRO_EXTEND_REPEAT : CAIRO_EXTEND_NONE); cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD); cairo_paint(cr); cairo_restore(cr);
}
static void desk_bg(cairo_t *cr, double W, double H, int lock)
{
	char *dy = gs("dyn"), *f = gs("wpfit"), *b1 = gs("b1"), *b2 = gs("b2"); unsigned a = hu(b1), c = hu(b2); GdkPixbuf *pb = pic_on() ? PIC.pb : NULL; int fit = 0, st = dsi("bs", "bs"), lt = light_now();
	for (guint i = 0; i < G_N_ELEMENTS(WPFITS); i++) if (!strcmp(WPFITS[i][0], f)) fit = i;
	if (!pb) { fit = 0; pb = dyn_pic(); }
	cairo_save(cr); cairo_rectangle(cr, 0, 0, W, H); cairo_clip(cr); cu(cr, lock ? 0x0b1020 : pb && *dy && !pic_on() ? (lt ? 0xe5e7eb : 0) : a, 1); cairo_paint(cr);
	if (pb) pic_box(cr, pb, W, H, fit);
	else if (st == 1 || st == 2 || st == 3 || st == 7) {   /* (CSS's gradient lines: 135deg, 180deg; radial at 50% 40% to the farthest corner; 45deg, 16 px each) */
		double L = st == 2 ? H : (W + H) / M_SQRT2, dx = st == 2 ? 0 : M_SQRT1_2, dy2 = st == 2 ? 1 : st == 7 ? -M_SQRT1_2 : M_SQRT1_2, x0 = W / 2 - dx * L / 2, y0 = H / 2 - dy2 * L / 2;
		cairo_pattern_t *p = st == 3 ? cairo_pattern_create_radial(W / 2, H * .4, 0, W / 2, H * .4, hypot(W / 2, H * .6)) : cairo_pattern_create_linear(x0, y0, st == 7 ? x0 + dx * 32 : x0 + dx * L, st == 7 ? y0 + dy2 * 32 : y0 + dy2 * L);
		stop(p, 0, st == 3 ? c : a, 1); if (st == 7) { stop(p, .5, a, 1); stop(p, .5, c, 1); cairo_pattern_set_extend(p, CAIRO_EXTEND_REPEAT); } stop(p, 1, st == 3 ? a : c, 1); cairo_set_source(cr, p); cairo_paint(cr); cairo_pattern_destroy(p); }
	else if (st >= 4) {   /* (checker: 32 px tiles of four quarters; dots: a 3 px dot in each 20 px tile; grid: a line at the top and the left of each 24 px tile) */
		double T = st == 4 ? 32 : st == 5 ? 20 : 24, tw = lock ? W : T, th = lock ? H : T; cu(cr, c, 1);
		for (double y = 0; y < H; y += th) for (double x = 0; x < W; x += tw) {
			if (st == 4) { cairo_rectangle(cr, x + tw / 2, y + th / 2, tw / 2, th / 2); cairo_rectangle(cr, x, y, tw / 2, th / 2); cairo_fill(cr); }
			else if (st == 6) { cairo_rectangle(cr, x, y, tw, 1); cairo_rectangle(cr, x, y, 1, th); cairo_fill(cr); }
			else { cairo_save(cr); cairo_translate(cr, x + tw / 2, y + th / 2); cairo_scale(cr, 1, th / tw); cairo_pattern_t *p = cairo_pattern_create_radial(0, 0, 3, 0, 0, 4); stop(p, 0, c, 1); stop(p, 1, c, 0); cairo_set_source(cr, p); cairo_arc(cr, 0, 0, 4, 0, 2 * M_PI); cairo_fill(cr); cairo_pattern_destroy(p); cairo_restore(cr); } } }
	else if (lock) { cu(cr, a, 1); cairo_paint(cr); }
	cairo_restore(cr); g_free(dy); g_free(f); g_free(b1); g_free(b2);
}

/* (clockParts: the time as the settings write it, or the day: in their time zone, with the page's clock moved as theirs) */
static char *clk(int date)
{
	RuiJ *o = set_stored(); GTimeZone *z = g_time_zone_new_identifier(set_jstr(o, "tz", "UTC")); if (!z) z = g_time_zone_new_utc(); int h24 = rui_jbool(o, "h24");
	GDateTime *u = g_date_time_new_from_unix_utc((gint64)(set_now() + rui_jnum(o, "doff", 0) / 1000)), *t = g_date_time_to_timezone(u, z); int h = g_date_time_get_hour(t), m = g_date_time_get_minute(t); rui_jfree(o);
	char *r = date ? g_date_time_format(t, "%A, %B %-d") : h24 ? g_strdup_printf("%02d:%02d", h, m) : g_strdup_printf("%d:%02d %s", h % 12 ? h % 12 : 12, m, h < 12 ? "AM" : "PM");
	g_date_time_unref(u); g_date_time_unref(t); g_time_zone_unref(z); return r;
}

/* ================================================================== Lock and sign-in screen (lock58.js), inside the grid after the colours:
   for everyone (bd95sys's lk, saved at once by an administrator), Choose a picture… (bd95lkpic: a JPEG at most 1920 x 1080) */
static const char *const LKK[7] = { "bg", "color", "blur", "dim", "clock", "pos", "user" }, *const LKD[7] = { "\"desktop\"", "\"#1e3a8a\"", "0", "30", "\"large\"", "\"center\"", "true" };
static char *LKV[7]; static GtkWidget *LKBV, *LKDV;
static void lk_load(void)
{
	RuiJ *o = set_ls_get("bd95sys"), *l = rui_jprop(rui_jprop(o, "x"), "lk");
	for (int i = 0; i < 7; i++) { g_free(LKV[i]); RuiJ *v = rui_jprop(l, LKK[i]); LKV[i] = v ? jv(v) : NULL; if (!LKV[i]) LKV[i] = g_strdup(LKD[i]); } rui_jfree(o);
}
static char *lks(int i) { char *w = g_strdup_printf("{\"x\":%s}", LKV[i]); RuiJ *o = rui_jparse(w); g_free(w); char *r = g_strdup(rui_jtype(rui_jprop(o, "x")) == 3 ? set_jstr(o, "x", "") : LKV[i]); rui_jfree(o); return r; }
#define jw set_jw
/* (sysSave: bd95sys with its lk replaced, the rest kept as it is) */
static void lk_save(void)
{
	RuiJ *o = set_ls_get("bd95sys"), *x = rui_jprop(o, "x"); GString *b = g_string_new("{"); int n = 0;
	for (int i = 0; rui_jtype(x) == 5 && rui_jkey(x, i); i++) { const char *k = rui_jkey(x, i); if (!strcmp(k, "lk")) continue; char *e = set_jesc(k); g_string_append_printf(b, "%s\"%s\":", n++ ? "," : "", e); g_free(e); jw(b, rui_jprop(x, k)); }
	g_string_append_printf(b, "%s\"lk\":{", n ? "," : ""); for (int i = 0; i < 7; i++) g_string_append_printf(b, "%s\"%s\":%s", i ? "," : "", LKK[i], LKV[i]); g_string_append(b, "}}");
	set_ls_set("bd95sys", b->str); set_note("sysSave lk %s", b->str); g_string_free(b, TRUE); rui_jfree(o);
}
static void lk_set(int i, char *json) { if (!set_admin()) { g_free(json); return; } g_free(LKV[i]); LKV[i] = json; lk_save(); }
static void on_lksel(const char *v, void *d) { int i = GPOINTER_TO_INT(d); char *e = set_jesc(v); lk_set(i, g_strdup_printf("\"%s\"", e)); g_free(e); if (i == 0) { KEEP = 1; set_show(set_page()); } }
static void on_lkrng(double v, void *d) { int i = GPOINTER_TO_INT(d); char b[16]; snprintf(b, sizeof b, "%g", v); lk_set(i, g_strdup(b)); char t[24]; snprintf(t, sizeof t, i == 2 ? "%g px" : "%g %%", v); p_text_set(i == 2 ? LKBV : LKDV, t); }
static void on_lkuser(int on, void *d) { (void)d; lk_set(6, g_strdup(on ? "true" : "false")); }
static void lk_pick(GtkButton *b, gpointer d)
{
	(void)b; (void)d; GtkWidget *dl = gtk_file_chooser_dialog_new(rui_tr("Choose a picture…"), GTK_WINDOW(SW->win), GTK_FILE_CHOOSER_ACTION_OPEN, rui_tr("Cancel"), GTK_RESPONSE_CANCEL, rui_tr("Open"), GTK_RESPONSE_ACCEPT, NULL);
	GtkFileFilter *f = gtk_file_filter_new(); gtk_file_filter_add_pixbuf_formats(f); gtk_file_chooser_set_filter(GTK_FILE_CHOOSER(dl), f); gtk_dialog_set_default_response(GTK_DIALOG(dl), GTK_RESPONSE_ACCEPT);
	if (gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_ACCEPT) { char *fn = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dl)); GdkPixbuf *pb = fn ? gdk_pixbuf_new_from_file(fn, NULL) : NULL; g_free(fn);
		if (!pb) set_notify("Lock and sign-in screen", "That file is not a picture.", 1);
		else { int w = gdk_pixbuf_get_width(pb), h = gdk_pixbuf_get_height(pb); double sc = fmin(1, fmin(1920.0 / w, 1080.0 / h)); GdkPixbuf *s2 = gdk_pixbuf_scale_simple(pb, MAX(1, (int)lround(w * sc)), MAX(1, (int)lround(h * sc)), GDK_INTERP_BILINEAR);
			gchar *buf = NULL; gsize n = 0; if (gdk_pixbuf_save_to_buffer(s2, &buf, &n, "jpeg", NULL, "quality", "85", NULL)) { char *b64 = g_base64_encode((guchar *)buf, n), *j = g_strdup_printf("\"data:image/jpeg;base64,%s\"", b64);
				if (set_ls_set("bd95lkpic", j)) { lk_set(0, g_strdup("\"picture\"")); set_notify("Lock and sign-in screen", "Picture set.", 0); } else set_notify("Lock and sign-in screen", "The picture is too large to keep.", 1); g_free(j); g_free(b64); g_free(buf); }
			g_object_unref(s2); g_object_unref(pb); KEEP = 1; set_show(set_page()); } }
	gtk_widget_destroy(dl);
}
static gboolean lkcol_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; double z = s_z(), W = gtk_widget_get_allocated_width(w) / z, H = gtk_widget_get_allocated_height(w) / z, r, gg, b; char *v = lks(1); cairo_save(cr); cairo_scale(cr, z, z);
	cairo_set_source_rgb(cr, 0xef / 255.0, 0xef / 255.0, 0xef / 255.0); s_rrect(cr, .5, .5, W - 1, H - 1, 2); cairo_fill_preserve(cr); cairo_set_source_rgb(cr, .46, .46, .46); cairo_set_line_width(cr, 1); cairo_stroke(cr);
	rgb_of(v, &r, &gg, &b); cairo_set_source_rgb(cr, r, gg, b); cairo_rectangle(cr, 7, 5, W - 14, H - 10); cairo_fill(cr); cairo_restore(cr); g_free(v); return TRUE; }
static gboolean lkcol_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS || !set_admin()) return FALSE; GtkWidget *dl = gtk_color_chooser_dialog_new(rui_tr("A colour"), GTK_WINDOW(SW->win)); char *v = lks(1); GdkRGBA c; gdk_rgba_parse(&c, v); g_free(v);
	gtk_color_chooser_set_use_alpha(GTK_COLOR_CHOOSER(dl), FALSE); gtk_color_chooser_set_rgba(GTK_COLOR_CHOOSER(dl), &c);
	if (gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_OK) { gtk_color_chooser_get_rgba(GTK_COLOR_CHOOSER(dl), &c); char h[16]; snprintf(h, sizeof h, "\"#%02x%02x%02x\"", (int)lround(c.red * 255), (int)lround(c.green * 255), (int)lround(c.blue * 255)); lk_set(1, g_strdup(h)); gtk_widget_queue_draw(w); }
	gtk_widget_destroy(dl); return TRUE;
}
static GtkWidget *lksel(int i, const char *id) { const SetDSel *s = NULL; for (guint k = 0; k < G_N_ELEMENTS(DSELS); k++) if (!strcmp(DSELS[k].id, id)) s = &DSELS[k]; if (!s) return gtk_label_new(id);
	const char **v = g_new0(const char *, s->n), **l = g_new0(const char *, s->n); for (int k = 0; k < s->n; k++) { v[k] = s->o[k][0]; l[k] = s->o[k][1]; }
	char *cur = lks(i); GtkWidget *w = s_select(v, l, s->n, cur, on_lksel, GINT_TO_POINTER(i)); g_free(cur); g_free(v); g_free(l); p_label_named(id, w); gtk_widget_set_sensitive(w, set_admin()); return w; }
/* ================================================================== the page's full-screen layers (the lock screen's Preview, the screen saver's
   Preview, both position: fixed over the whole page): a window over the screen Settings is on, which takes the pointer and the keys until
   it closes */
static GtkWidget *ov_new(GdkRectangle *r, GCallback draw, GCallback input)
{
	GtkWidget *w = gtk_window_new(GTK_WINDOW_POPUP); GdkDisplay *dp = gdk_display_get_default(); gdk_monitor_get_geometry(gdk_display_get_monitor_at_window(dp, gtk_widget_get_window(SW->win)), r);
	gtk_window_move(GTK_WINDOW(w), r->x, r->y); gtk_widget_set_size_request(w, r->width, r->height); gtk_widget_set_app_paintable(w, TRUE);
	gtk_widget_add_events(w, GDK_KEY_PRESS_MASK | GDK_BUTTON_PRESS_MASK | GDK_POINTER_MOTION_MASK | GDK_SCROLL_MASK); g_signal_connect(w, "draw", draw, NULL);
	static const char *const E[4] = { "key-press-event", "button-press-event", "motion-notify-event", "scroll-event" }; for (int i = 0; i < 4; i++) g_signal_connect(w, E[i], input, NULL);
	gtk_widget_show(w); gdk_seat_grab(gdk_display_get_default_seat(dp), gtk_widget_get_window(w), GDK_SEAT_CAPABILITY_ALL, TRUE, NULL, NULL, NULL, NULL); return w;
}
/* (CSS's filter: blur(r px): three box blurs of a picture, each way, its edges held) */
static void blur(cairo_surface_t *s, double sg)
{
	cairo_surface_flush(s); int w = cairo_image_surface_get_width(s), h = cairo_image_surface_get_height(s), st = cairo_image_surface_get_stride(s) / 4, r = (int)((sqrt(4 * sg * sg + 1) - 1) / 2);
	guint32 *px = (guint32 *)cairo_image_surface_get_data(s), *t = g_new(guint32, MAX(w, h));
	for (int pass = 0; r > 0 && pass < 6; pass++) { int hz = pass % 2 == 0, n = hz ? w : h, m = hz ? h : w, dd = hz ? 1 : st;
		for (int j = 0; j < m; j++) { guint32 *L = px + (hz ? j * st : j); int sum[4] = { 0 };
			for (int i = -r - 1; i < r; i++) for (int c = 0; c < 4; c++) sum[c] += L[CLAMP(i, 0, n - 1) * dd] >> (8 * c) & 255;
			for (int i = 0; i < n; i++) { guint32 v = 0; for (int c = 0; c < 4; c++) { sum[c] += (L[MIN(i + r, n - 1) * dd] >> (8 * c) & 255) - (L[MAX(i - r - 1, 0) * dd] >> (8 * c) & 255); v |= (guint32)(sum[c] / (2 * r + 1)) << (8 * c); } t[i] = v; }
			for (int i = 0; i < n; i++) L[i * dd] = t[i]; } }
	g_free(t); cairo_surface_mark_dirty(s);
}
/* the lock screen's Preview (lock58.js .lkprev: #lkprevov with lkApply's layers): the background (the desktop's, the picture, or the colour)
   blurred and darkened, the clock and the day, the box with the account's picture and name; a click or a key closes it */
static gboolean lkp_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)d; double z = s_z(), W = gtk_widget_get_allocated_width(w) / z, H = gtk_widget_get_allocated_height(w) / z, bl = atof(LKV[2]); char *bg = lks(0), *ck = lks(4), *pos = lks(5), *tm = clk(0), *dd = clk(1); int user = !strcmp(LKV[6], "true");
	cairo_scale(cr, z, z); cairo_pattern_t *p = cairo_pattern_create_radial(W * .3, H * .2, 0, W * .3, H * .2, hypot(W * .7, H * .8)); stop(p, 0, 0x1e3a8a, 1); stop(p, 1, 0x020617, 1); cairo_set_source(cr, p); cairo_paint(cr); cairo_pattern_destroy(p);
	GdkPixbuf *pb = NULL; if (!strcmp(bg, "picture")) { RuiJ *o = set_ls_get("bd95lkpic"); const char *u = set_jstr(o, "x", ""), *c = strchr(u, ','); if (g_str_has_prefix(u, "data:image") && c) { gsize n; guchar *b = g_base64_decode(c + 1, &n); GdkPixbufLoader *l = gdk_pixbuf_loader_new();
			if (gdk_pixbuf_loader_write(l, b, n, NULL) && gdk_pixbuf_loader_close(l, NULL) && (pb = gdk_pixbuf_loader_get_pixbuf(l))) g_object_ref(pb); else gdk_pixbuf_loader_close(l, NULL); g_object_unref(l); g_free(b); } rui_jfree(o); }
	int col = !strcmp(bg, "color"); if (pb || col || !strcmp(bg, "desktop")) {   /* (the layer reaches 3 x the blur past each edge: inset: -3·blur px) */
		double e = 3 * bl, EW = W + 2 * e, EH = H + 2 * e; cairo_surface_t *s = cairo_image_surface_create(CAIRO_FORMAT_RGB24, (int)ceil(EW * z), (int)ceil(EH * z)); cairo_t *g = cairo_create(s); cairo_scale(g, z, z);
		if (pb) { cu(g, 0x0b1020, 1); cairo_paint(g); pic_box(g, pb, EW, EH, 0); g_object_unref(pb); } else if (col) { char *c = lks(1); cu(g, hu(c), 1); cairo_paint(g); g_free(c); } else desk_bg(g, EW, EH, 1);
		cairo_destroy(g); if (bl > 0) blur(s, bl * z); cairo_save(cr); cairo_scale(cr, 1 / z, 1 / z); cairo_set_source_surface(cr, s, -e * z, -e * z); cairo_paint(cr); cairo_restore(cr); cairo_surface_destroy(s); }
	cu(cr, 0, atof(LKV[3]) / 100); cairo_paint(cr);
	/* (a column, 6 px between: the clock (72 px, 200; Small 36 px), the day (18 px, 30 px under it; Small 14 px), the box (#0f172acc, radius 16, 22 px
	   inside, at least 280 px wide, its lines centred: 👤 at 54 px, the name at 20 px with 6 px around it, the .msg at 13 px 10 px under: the two margins between them one) */
	int sm = !strcmp(ck, "small"), on = strcmp(ck, "off"); double cp = sm ? 36 : 72, dp = sm ? 14 : 18, mw, nw, aw, cw = 0, dw = 0; const char *msg = rui_tr("Preview: click or press a key to close");
	s_lines(msg, 13, 400, 0, &mw); s_lines(ME, 20, 400, 0, &nw); s_lines("👤", 54, 400, 0, &aw); if (on) { s_lines(tm, cp, 200, 0, &cw); s_lines(dd, dp, 400, 0, &dw); }
	double bw = fmax(280, fmax(mw, user ? fmax(nw, aw) : 0)) + 44, bh = 44 + fmax(18, s_lh(13, 400)) + 10 + (user ? s_lh(54, 400) + s_lh(20, 400) + 6 : 0), th = (on ? s_lh(cp, 200) + 6 + s_lh(dp, 400) + 30 + 6 : 0) + bh;
	int left = strcmp(pos, "center") != 0; double x0 = W * .08, y = !strcmp(pos, "bottom") ? H - H * .08 - th : (H - th) / 2;
#define X(wd) (left ? x0 : (W - (wd)) / 2)
	if (on) { cu(cr, 0xe2e8f0, 1); s_text(cr, tm, X(cw), y, cp, 200, 0, 0); y += s_lh(cp, 200) + 6; cu(cr, 0xe2e8f0, .8); s_text(cr, dd, X(dw), y, dp, 400, 0, 0); y += s_lh(dp, 400) + 36; }
	double bx = X(bw); cu(cr, 0x0f172a, .8); s_rrect(cr, bx, y, bw, bh, 16); cairo_fill(cr); y += 22;
	if (user) { cu(cr, 0xe2e8f0, 1); if (!face_draw(cr, ACCT, bx + bw / 2, y + s_lh(54, 400) / 2, 60)) s_text(cr, "👤", bx + (bw - aw) / 2, y, 54, 400, 0, 0); y += s_lh(54, 400) + 6; s_text(cr, ME, bx + (bw - nw) / 2, y, 20, 400, 0, 0); y += s_lh(20, 400); }   /* (its 6 px under it falls in the .msg's 10 px) */
	cu(cr, RUI.dark ? 0x94a3b8 : 0xe2e8f0, .8); s_text(cr, msg, bx + (bw - mw) / 2, y + 10, 13, 400, 0, 0);
#undef X
	g_free(bg); g_free(ck); g_free(pos); g_free(tm); g_free(dd); return TRUE;
}
static GtkWidget *LKP;
static gboolean lkp_input(GtkWidget *w, GdkEvent *e, gpointer d) { (void)d; if (e->type == GDK_MOTION_NOTIFY || e->type == GDK_SCROLL) return TRUE; set_note("lock preview closed"); gtk_widget_destroy(w); LKP = NULL; return TRUE; }
static void lk_prev(GtkButton *b, gpointer d) { (void)b; (void)d; if (LKP) return; GdkRectangle r; LKP = ov_new(&r, G_CALLBACK(lkp_draw), G_CALLBACK(lkp_input)); set_note("lock preview %dx%d bg %s blur %s dim %s user %s", r.width, r.height, LKV[0], LKV[2], LKV[3], LKV[6]); }
static void rows_lock(void)
{
	lk_load(); int adm = set_admin(); char *bg = lks(0);
	{ Cell *c = p_r2("Background"); c_add(c, lksel(0, "lkbg"), 0, 0, 0);
		if (!strcmp(bg, "picture")) { GtkWidget *b = rui_button("Choose a picture…", 0); gtk_widget_set_sensitive(b, adm); g_signal_connect(b, "clicked", G_CALLBACK(lk_pick), NULL); c_add(c, b, wordw("a a") - wordw("aa"), 1, 0); p_label_named("lkpic", b); }
		if (!strcmp(bg, "color")) { GtkWidget *a = gtk_drawing_area_new(); gtk_widget_add_events(a, GDK_BUTTON_PRESS_MASK); gtk_widget_set_size_request(a, (int)lround(50 * s_z()), (int)lround(27 * s_z())); g_signal_connect(a, "draw", G_CALLBACK(lkcol_draw), NULL); g_signal_connect(a, "button-press-event", G_CALLBACK(lkcol_press), NULL); c_add(c, a, wordw("a a") - wordw("aa"), -1, 0); p_label_named("lkcol", a); }
		p_r2_more(c); }
	for (int i = 2; i <= 3; i++) { Cell *c = p_r2(i == 2 ? "Blur" : "Darken"); GtkWidget *r = s_range(0, i == 2 ? 20 : 80, 1, atof(LKV[i]), on_lkrng, GINT_TO_POINTER(i)); gtk_widget_set_size_request(r, (int)lround(129 * s_z()), (int)lround(16 * s_z())); gtk_widget_set_sensitive(r, adm);
		c_add(c, r, 2, 2, 0); p_label_named(i == 2 ? "lkblur" : "lkdim", r); char t[24]; snprintf(t, sizeof t, i == 2 ? "%s px" : "%s %%", LKV[i]); GtkWidget *v = c_text(c, t, 400); c_gap(v, 2 + wordw("a a") - wordw("aa")); c_dy(v, 6); if (i == 2) LKBV = v; else LKDV = v; p_r2_more(c); }
	{ Cell *c = p_r2("Clock"); c_add(c, lksel(4, "lkck"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Position"); c_add(c, lksel(5, "lkpos"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Account"); GtkWidget *k = c_check(c, "Show the account’s picture and name when locked", !strcmp(LKV[6], "true"), on_lkuser, NULL); gtk_widget_set_sensitive(k, adm); p_label_named("lkuser", k); p_r2_more(c); }
	{ Cell *c = p_r2(""); GtkWidget *b = rui_button("Preview", 0); g_signal_connect(b, "clicked", G_CALLBACK(lk_prev), NULL); c_add(c, b, 0, 0, 0); p_label_named("lkprev", b); }
	{ char *t = g_strdup_printf("%s%s", rui_tr("For everyone on this computer, on the lock screen and the sign-in page."), adm ? "" : rui_tr(" Only administrators can change it.")); p_msg(t, 0); g_free(t); }
	g_free(bg);
}


/* ================================================================== .sp25's Taskbar (settings31.js's group, tbbtn59.js's buttons, tbprog61.js's
   progress colour): each change a part of the working copy (liveSet) */
static GtkWidget *TBBACM, *TBPC, *TBPCC;
static void on_ck(int on, void *d) { const char *k = d; set(k, g_strdup(on ? "true" : "false")); if (!strcmp(k, "tbbac") && TBBACM) gtk_widget_set_sensitive(TBBACM, on); if (!strcmp(k, "aur") && AUR.sel) gtk_widget_set_sensitive(AUR.sel, on); }
static GtkWidget *dck(Cell *c, const char *k, const char *t) { GtkWidget *w = c ? c_check(c, t, !strcmp(g(k), "true"), on_ck, (gpointer)k) : rui_check(t, !strcmp(g(k), "true"), on_ck, (gpointer)k); p_label_named(k, w); return w; }
static int tbp_listed(const char *v) { for (guint i = 0; i < G_N_ELEMENTS(DSELS); i++) if (!strcmp(DSELS[i].id, "dtbpc")) for (int k = 0; k < DSELS[i].n; k++) if (!strcmp(DSELS[i].o[k][0], v) && strcmp(v, "custom")) return 1; return 0; }
static void on_tbpc(const char *v, void *d) { (void)d; if (!strcmp(v, "custom")) { char *cur = gs("tbpcol"); if (*cur != '#') { g_free(cur); cur = g_strdup("#16a34a"); } sets("tbpcol", cur); g_free(cur); } else sets("tbpcol", v); KEEP = 1; p_relayout(); if (TBPCC) gtk_widget_set_visible(TBPCC, !strcmp(v, "custom")); }
static void sec_taskbar(void)
{
	{ Cell *c = p_r2("Position"); c_add(c, dsel("tb", "tb"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Windows"); dck(c, "tbgroup", "Group windows of the same app"); c_line(c, 15); dck(c, "tiles", "Tile windows at the screen’s edges"); p_r2_more(c); }   /* (tiles: 1.6.5 Part 24, tile165.js) */
	{ Cell *c = p_r2("Style"); c_add(c, dsel("dtbs", "tbstyle"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Buttons"); c_add(c, dsel("dtbbs", "tbbstyle"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Button colours"); GtkWidget *k = rui_check("Match the theme colours", !strcmp(g("tbbac"), "true"), on_ck, (gpointer)"tbbac"); p_label_named("tbbac", k); g_object_set_data_full(G_OBJECT(k), "set-label", g_strdup(rui_tr("Match the theme colours")), g_free); c_add(c, k, 0, 3, 0); TBBACM = dsel("dtbbacm", "tbbacm"); gtk_widget_set_sensitive(TBBACM, !strcmp(g("tbbac"), "true"));
		c_add(c, TBBACM, 10, 0, 0); c_msg(c, "The start button, pinned apps, open windows, workspaces and the tray. Ticked: the accent colour (Normal, its Negative, or Complementary: the colour opposite it on the colour wheel); unticked: each style's own colours.", 2); p_r2_more(c); }
	{ Cell *c = p_r2("Progress colour"); char *cur = gs("tbpcol"); int listed = tbp_listed(cur); TBPC = dsel_cb("dtbpc", listed ? cur : "custom", on_tbpc); c_add(c, TBPC, 0, 0, 0);
		TBPCC = colour("tbpcol", 50); c_add(c, TBPCC, wordw("a a") - wordw("aa"), -1, 0); if (listed) gtk_widget_set_no_show_all(TBPCC, TRUE);
		c_msg(c, "The fill on a minimized window's taskbar button while it is doing something (a download, a page loading, a copy, an installation).", 2); g_free(cur); }
	/* (1.6.3 Part 29, item 4: ws163.js's Priority workspaces, S.wspri: a workspace's button when it has priority) */
	{ Cell *c = p_r2("Priority workspaces"); c_add(c, colour("wspri", 50), 0, 0, 0);
		c_msg(c, "The colour of a workspace's button when it has priority (its menu: Set workspace priority…). Up to three workspaces have it.", 2); }
}


/* (icWallColour: the wallpaper's main colour, the most common saturated hue of its picture made 32 x 32, or of the chosen colours) */
static void icdyn_now(void)
{
	ICDH = -1; if (strcmp(g("icdyn"), "true")) return; GdkPixbuf *pb = pic_on() ? PIC.pb : dyn_pic(); double v[3] = { 0 };
	if (pb) { GdkPixbuf *s = gdk_pixbuf_scale_simple(pb, 32, 32, GDK_INTERP_BILINEAR); int nc = gdk_pixbuf_get_n_channels(s), rs = gdk_pixbuf_get_rowstride(s); guchar *px = gdk_pixbuf_get_pixels(s); double bk[12][4] = { { 0 } };
		for (int i = 0; i < 1024; i++) { guchar *p = px + i / 32 * rs + i % 32 * nc; double h, s2, l; hsl(p[0] << 16 | p[1] << 8 | p[2], &h, &s2, &l); if (s2 < 15 || l < 10 || l > 92) continue;
			double w = s2 * (1 - fabs(l - 50) / 50), *q = bk[(int)(h / 30) % 12]; q[0] += w; for (int c = 0; c < 3; c++) q[c + 1] += p[c] * w; }
		int t = 0; for (int i = 1; i < 12; i++) if (bk[i][0] > bk[t][0]) t = i; for (int c = 0; c < 3; c++) v[c] = bk[t][0] > 0 ? bk[t][c + 1] / bk[t][0] : px[c]; g_object_unref(s); }
	else { char *a = gs("b1"), *b = gs("b2"), *bs = gs("bs"); double w = strcmp(bs, "solid") ? .4 : 0, x[3], y[3]; rgbd(hu(a), x); rgbd(hu(*b ? b : a), y); for (int c = 0; c < 3; c++) v[c] = 255 * (x[c] * (1 - w) + y[c] * w); g_free(a); g_free(b); g_free(bs); }
	double h, s, l; hsl((unsigned)lround(v[0]) << 16 | (unsigned)lround(v[1]) << 8 | (unsigned)lround(v[2]), &h, &s, &l);
	if (s < 12) { char *ac = gs("accent"); double s2, l2; hsl(hu(ac), &h, &s2, &l2); h += 180; g_free(ac); }
	ICDH = fmod(h, 360) + (light_now() ? 0 : 1000);   /* (dark: the page's appearance, dynResolve's) */
}
/* ================================================================== Title bars (titlebar59.js): Style, Colour and the two windows' preview
   (.twprev: 320 px, each window 36 px with a 1 px #9ca3af border, radius 8; the app's icon, its title and its three buttons). As twApply:
   Standard with Normal is the accent colour as ever; another style or colour (twcol) gives the active window's bar --twbg (the accent's
   variant; Monochrome its grey) with --twfg's writing, the other one muted (grayscale, Wireframe, Candy and Retro at 72 %) */
static void bar_path(cairo_t *cr, double y, double r) { cairo_new_path(cr); cairo_move_to(cr, 1, y + 35); cairo_arc(cr, 1 + r, y + 1 + r, r, M_PI, 1.5 * M_PI); cairo_arc(cr, 319 - r, y + 1 + r, r, 1.5 * M_PI, 2 * M_PI); cairo_line_to(cr, 319, y + 35); cairo_close_path(cr); }
static gboolean twprev_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d; double z = s_z(), h, sa, l; int dk = RUI.dark, st = dsi("dtws", "twstyle"), m = dsi("dtwm", "twacm"), on = st || m, ics = ic_style_now(), emo = ic_kind() == 2;
	char *acs = gs("accent"); unsigned ac = hu(acs), base = acv(ac, m), wbg = dk ? 0x0f172a : 0xffffff, pfg; g_free(acs); hsl(base, &h, &sa, &l); if (st == 2) { base = hslu(0, 0, l); hsl(base, &h, &sa, &l); }
	{ double v[4]; s_col(cr, "fg", 1); cairo_pattern_get_rgba(cairo_get_source(cr), v, v + 1, v + 2, v + 3); pfg = (unsigned)lround(v[0] * 255) << 16 | (unsigned)lround(v[1] * 255) << 8 | (unsigned)lround(v[2] * 255); }
	unsigned fg = ink(base), bt = hslu(h, sa, l + (l > 50 ? -10 : 10)), hi = hslu(h, sa, l + fmin(30, 96 - l)), lo = hslu(h, sa, l - fmin(30, l - 6)); double R = on && st == 4 ? 0 : 8; icdyn_now();
	for (int k = 0; k < 2; k++) { double y = k * 40; int act = k == 0; cairo_save(cr); cairo_scale(cr, z, z); cu(cr, wbg, 1); s_rrect(cr, 0, y, 320, 36, R); cairo_fill(cr); cairo_restore(cr);
		GRAY = on && !act && st != 2; int op = on && !act && (st == 1 || st == 3 || st == 4); if (op) cairo_push_group(cr); cairo_save(cr); cairo_scale(cr, z, z);
		unsigned bg = act || !dk ? ac : 0x1e293b, tc = dk && !act ? 0xcbd5e1 : 0xffffff, bc = dk ? 0xe2e8f0 : 0xffffff;
		if (on && act) bg = base, tc = fg; else if (on && st == 2) bg = mixu(base, 0x9ca3af, .35), tc = 0xffffff;
		if (on && st == 1) bg = mixu(base, wbg, .14), tc = dk ? 0xe2e8f0 : pfg;
		if (on) bc = st == 1 ? tc : act ? fg : st == 4 ? 0 : dk ? 0xe2e8f0 : tc;
		bar_path(cr, y, R ? 7 : 0);
		if (on && act && (st == 3 || st == 4)) { cairo_pattern_t *p = st == 3 ? cairo_pattern_create_linear(0, y + 1, 0, y + 35) : cairo_pattern_create_linear(1, 0, 319, 0);
			stop(p, 0, st == 3 ? hi : lo, 1); stop(p, st == 3 ? .48 : .45, base, 1); stop(p, 1, st == 3 ? lo : hi, 1); cairo_set_source(cr, p); cairo_fill(cr); cairo_pattern_destroy(p); }
		else { cu(cr, bg, 1); cairo_fill(cr); }
		if (on && st == 1) { cu(cr, base, 1); cairo_rectangle(cr, 1, y + 33, 318, 2); cairo_fill(cr); if (act) { bar_path(cr, y, 7); cairo_set_line_width(cr, 2); cairo_save(cr); cairo_clip_preserve(cr); cairo_stroke(cr); cairo_restore(cr); } }
		if (on && act && st == 3) { cairo_save(cr); bar_path(cr, y, 7); cairo_clip(cr); cu(cr, 0xffffff, .5); cairo_rectangle(cr, 1, y + 1, 318, 1); cairo_fill(cr); cairo_restore(cr); }
		/* (the buttons: 24 x 22, 3 px apart, 8 px from the right; Candy's 1 px margins, Retro's raised silver) */
		for (int b = 0; b < 3; b++) { double bx = st == 3 && on ? 228 + b * 29 : 233 + b * 27, by = y + 7;
			if (on && st == 1) { cu(cr, tc, .55); s_rrect(cr, bx + .5, by + .5, 23, 21, 2.5); cairo_set_line_width(cr, 1); cairo_stroke(cr); }
			else if (on && st == 3) { cu(cr, 0, .33); s_rrect(cr, bx, by + 1, 24, 22, 11); cairo_fill(cr); s_rrect(cr, bx, by, 24, 22, 11); cu(cr, bt, 1); cairo_fill_preserve(cr);
				cairo_pattern_t *p = cairo_pattern_create_linear(0, by, 0, by + 22); stop(p, 0, 0xffffff, .55); stop(p, .5, 0xffffff, .15); stop(p, .52, 0xffffff, 0); cairo_set_source(cr, p); cairo_fill(cr); cairo_pattern_destroy(p);
				cu(cr, 0xffffff, .7); cairo_save(cr); s_rrect(cr, bx, by, 24, 22, 11); cairo_clip(cr); cairo_rectangle(cr, bx, by, 24, 1); cairo_fill(cr); cairo_restore(cr); }
			else if (on && st == 4) { static const unsigned E[4] = { 0xdfdfdf, 0x808080, 0xffffff, 0x404040 }; cu(cr, 0xc0c0c0, 1); cairo_rectangle(cr, bx, by, 24, 22); cairo_fill(cr);
				for (int e = 0; e < 4; e++) { double t = 2 - e / 2; cu(cr, E[e], 1); if (e % 2 == 0) { cairo_rectangle(cr, bx, by, 24, t); cairo_rectangle(cr, bx, by, t, 22); } else { cairo_rectangle(cr, bx, by + 22 - t, 24, t); cairo_rectangle(cr, bx + 24 - t, by, t, 22); } cairo_fill(cr); } }
			else if (dk) { cu(cr, 0x1e293b, 1); s_rrect(cr, bx, by, 24, 22, 4); cairo_fill(cr); } }
		cairo_restore(cr);
		/* (the app's icon: ⚙️ and 📝, Rudolf's icons unless Emoji is chosen) */
		if (emo) { cu(cr, tc, 1); s_text(cr, act ? "⚙️" : "📝", 9, y + 10, 12, 400, 0, 16); }
		else { cairo_save(cr); cairo_scale(cr, z, z); GRAY |= on && st == 2; icon(cr, act ? 4 : 2, 9, y + 10, 16, ics); GRAY = on && !act && st != 2; cairo_restore(cr); }
		cu(cr, tc, 1); s_text(cr, rui_tr(act ? "Active window" : "Another window"), 28, y + 11, 12, on && st == 4 ? 700 : 600, 0, 14);
		const char *B[3] = { "_", "□", "✕" }; for (int b = 0; b < 3; b++) { double bw, bx = st == 3 && on ? 228 + b * 29 : 233 + b * 27; s_lines(B[b], 12, 600, 0, &bw); cu(cr, bc, 1); s_text(cr, B[b], bx + (24 - bw) / 2, y + 7 + 5, 12, 600, 0, 12); }
		if (op) { cairo_pop_group_to_source(cr); cairo_paint_with_alpha(cr, .72); }
		GRAY = 0; cairo_save(cr); cairo_scale(cr, z, z); cu(cr, dk ? 0x334155 : 0x9ca3af, 1); cairo_set_line_width(cr, 1); s_rrect(cr, .5, y + .5, 319, 35, R ? 7.5 : 0); cairo_stroke(cr); cairo_restore(cr); }
	return TRUE;
}
static void sec_titlebars(void)
{
	{ Cell *c = p_r2("Style"); c_add(c, dsel("dtws", "twstyle"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Colour"); c_add(c, dsel("dtwm", "twacm"), 0, 0, 0);
		c_msg(c, "The title bar of the window you are using takes the accent colour: Normal is the accent colour; Negative is the opposite colour made pale (or deep, for a light accent); Complementary is the colour opposite it on the colour wheel. The styles are the taskbar's.", 2);
		c_line(c, 6); GtkWidget *a = PV[0] = gtk_drawing_area_new(); g_signal_connect(a, "destroy", G_CALLBACK(gtk_widget_destroyed), &PV[0]); gtk_widget_set_size_request(a, (int)lround(320 * s_z()), (int)lround(76 * s_z())); g_signal_connect(a, "draw", G_CALLBACK(twprev_draw), NULL); c_add(c, a, 0, 0, 0); p_label_named("twprev", a); }
}


/* ================================================================== Colours and theme (settings25.js, accent56.js, litepoint60.js): the accent
   colour (its own colour and the 16 swatches), where it is used, the dark theme, the icons (.icprev's eight icons: icSvg's, below) */
static const unsigned SWC[16] = { 0xdc2626, 0xea580c, 0xd97706, 0xca8a04, 0x65a30d, 0x16a34a, 0x0d9488, 0x0891b2, 0x0284c7, 0x2563eb, 0x4f46e5, 0x9333ea, 0xc026d3, 0xdb2777, 0x92400e, 0x475569 };
static const char *const SWN[16] = { "Red", "Orange", "Amber", "Yellow", "Lime", "Green", "Teal", "Cyan", "Sky", "Blue", "Indigo", "Purple", "Fuchsia", "Pink", "Brown", "Slate" };
static GtkWidget *SWA, *LPV, *ACSEL[3], *LPACK, *TRWS, *TRMS, *LPBRR;
static gboolean sw_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d; double z = s_z(); cairo_save(cr); cairo_scale(cr, z, z);
	for (int i = 0; i < 16; i++) { double x = i * 24.7, r = 20.7 / 2; cairo_set_source_rgb(cr, (SWC[i] >> 16) / 255.0, (SWC[i] >> 8 & 255) / 255.0, (SWC[i] & 255) / 255.0); cairo_arc(cr, x + r, r, r, 0, 2 * M_PI); cairo_fill(cr);
		cairo_set_source_rgb(cr, 1, 1, 1); cairo_set_line_width(cr, 2); cairo_arc(cr, x + r, r, r - 1, 0, 2 * M_PI); cairo_stroke(cr); }
	cairo_restore(cr); return TRUE;
}
static gboolean sw_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; int i = (int)(e->x / s_z() / 24.7); if (i < 0 || i > 15) return TRUE;
	char h[16]; snprintf(h, sizeof h, "#%06x", SWC[i]); sets("accent", h); set_note("accent %s", SWN[i]); gtk_widget_queue_draw(w); if (SWA) gtk_widget_queue_draw(SWA); return TRUE;
}
static void on_lpbr(double v, void *d) { (void)d; char b[16]; snprintf(b, sizeof b, "%g", v); set("lpbr", g_strdup(b)); char t[16]; snprintf(t, sizeof t, "%g%%", v); p_text_set(LPV, t); }
/* (1.6.3 Part 18, item 3) the two transitions' choices, as Display Properties has them (litepoint60.js): the suite for
   windows and the suite for menus; LitePoint's own colour and light apply only while it is the windows' suite (the page
   hides those rows then too). Fade and Zoom are not drawn by this desktop yet (their pictures need a compositor), so they are
   named as not there, and LitePoint is what either chosen elsewhere gets here; Reveal is drawn (the shell's X shape clip), and
   None by itself: nothing to draw. */
static void lp_sync(void)
{
	int lp = !strcmp(g("trs"), "lp");
	if (LPACK) gtk_widget_set_sensitive(LPACK, lp);
	if (ACSEL[2]) gtk_widget_set_sensitive(ACSEL[2], lp && !strcmp(g("lpac"), "true"));
	if (LPBRR) gtk_widget_set_sensitive(LPBRR, lp);
}
static void on_trs(const char *v, void *d) { (void)d; set("trs", g_strdup_printf("\"%s\"", v)); lp_sync(); }
static void on_trm(const char *v, void *d) { (void)d; set("trm", g_strdup_printf("\"%s\"", v)); }
static void on_trspd(const char *v, void *d) { (void)d; set("trspd", g_strdup_printf("\"%s\"", v)); }
static char *tr_cur(const char *k) { char *v = gs(k); return strcmp(v, "lp") && strcmp(v, "fade") && strcmp(v, "zoom") && strcmp(v, "reveal") && strcmp(v, "none") ? (g_free(v), g_strdup("lp")) : v; }
static void on_acck(int on, void *d) { const char *k = d; set(k, g_strdup(on ? "true" : "false")); int i = !strcmp(k, "tbac") ? 0 : !strcmp(k, "icac") ? 1 : 2; if (ACSEL[i]) gtk_widget_set_sensitive(ACSEL[i], on); if (i == 2) lp_sync(); }
/* (.icprev: the desktop's background, 8 px around the eight 32 px icons, 6 px apart) */
static gboolean icprev_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; double z = s_z(), W = gtk_widget_get_allocated_width(w) / z;
	cairo_save(cr); cairo_scale(cr, z, z); s_rrect(cr, 0, 0, W, 48, 8); cairo_clip(cr); desk_bg(cr, W, 48, 0); icdyn_now(); int st = ic_style_now();
	for (int i = 0; i < 8; i++) icon(cr, i, 8 + i * 38, 8, 32, st); cairo_restore(cr); return TRUE; }
static double icprev_lay(void *d, double x, double y, double w) { p_place(d, x, y, w, 48); return 48; }
/* (1.6.3 Part 18, item 3) the panel's preview of the suites: the page's trpvDraw (desktop/litepoint60.js), a small window
   opening, minimizing, coming back and closing, then a small start menu opening and closing beside it, from litepoint.h's
   scenes. The native desktop draws LitePoint, Reveal and None (item 7; Part 34), so its preview draws those as chosen and
   LitePoint for Fade and Zoom; at rest the stage is empty, as the page's is, which is what the picture comparison sees. */
static const struct { int kind, back, hold; } TRPV_SEQ[] = {
	{ LP_C2C, 0, 0 }, { -1, 0, 140 }, { LP_MIN, 0, 0 }, { -1, 0, 120 }, { LP_MIN, 1, 0 }, { -1, 0, 160 },
	{ LP_CLS, 0, 0 }, { -1, 0, 140 }, { LP_SMO, 0, 0 }, { -1, 0, 220 }, { LP_SMC, 0, 0 } };
static GtkWidget *TRPVA;
static gint64 TRPV_T0;
static guint TRPV_SRC;
static int TRPV_ON, TRPV_K = -2, TRPV_B;
static double TRPV_T;
static void trpv_box(cairo_t *cr, double x, double y, double w, double h, double r, const double *fill, const double *line)
{
	if (w <= 0 || h <= 0) return;
	s_rrect(cr, x, y, w, h, r);
	cairo_set_source_rgba(cr, fill[0], fill[1], fill[2], fill[3]); cairo_fill_preserve(cr);
	if (line) { cairo_set_source_rgba(cr, line[0], line[1], line[2], line[3]); cairo_set_line_width(cr, .6); cairo_stroke(cr); }
	else cairo_new_path(cr);
}
/* (the taskbar's two buttons: the window's, lit as it drops in, and the start button) */
static void trpv_btn(cairo_t *cr, double x, double y, double w, double h, double lit)
{
	const double a[4] = { 0x22 / 255.0, 0x39 / 255.0, 0x4d / 255.0, 1 }, b[4] = { 0x33 / 255.0, 0x50 / 255.0, 0x6a / 255.0, 1 };
	const double f[4] = { 242 / 255.0, 247 / 255.0, 1, .55 * lit }, l[4] = { 205 / 255.0, 228 / 255.0, 1, lit };
	if (lit > 0) trpv_box(cr, x, y, w, h, 2, f, l); else trpv_box(cr, x, y, w, h, 2, a, b);
}
/* (1.6.3 Part 34, combined) the suite the preview draws, as the native desktop draws it: 1 Reveal, 2 None, and 0 LitePoint for
   LitePoint and for Fade and Zoom, which this desktop does not draw yet (as Settings names them) */
static int trpv_suite(int menu)
{
	char *v = gs(menu ? "trm" : "trs"); int r = !strcmp(v, "reveal") ? 1 : !strcmp(v, "none") ? 2 : 0; g_free(v); return r;
}
static gboolean trpv_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d;
	if (!TRPV_ON || TRPV_K < 0) return TRUE;
	cairo_scale(cr, s_z(), s_z());
	const LPRect W = { 18, 8, 96, 44 }, M = { 88, 6, 64, 44 }, ST = { 0, 0, 160, 64 };
	int menu = TRPV_K == LP_SMO || TRPV_K == LP_SMC;
	LPGeo G; G.f = menu ? M : W; G.s = ST; G.bx = menu ? 12 : 56; G.by = 58; G.dir = 0; G.corner = 0;
	LPScene sc; double tt = TRPV_B ? 1 - TRPV_T : TRPV_T; int su = trpv_suite(menu);
	if (su == 2) { memset(&sc, 0, sizeof sc); sc.geo_to = 1; }   /* (None: the small window or menu whole at once, nothing drawn) */
	else if (su == 1) lp_reveal_scene(TRPV_K, tt, &G, &sc);
	else lp_scene(TRPV_K, tt, &G, &sc);
	trpv_btn(cr, 49, 54, 14, 8, TRPV_K == LP_MIN ? sc.lit : 0);
	trpv_btn(cr, 6, 54, 12, 8, 0);
	cairo_save(cr);
	if (sc.clip) { cairo_rectangle(cr, sc.cr.x, sc.cr.y, sc.cr.w, sc.cr.h); cairo_clip(cr); }
	if (menu) {
		const double f[4] = { 0x10 / 255.0, 0x1f / 255.0, 0x2b / 255.0, 1 }, l[4] = { 0x2b / 255.0, 0x42 / 255.0, 0x56 / 255.0, 1 };
		trpv_box(cr, M.x, M.y, M.w, M.h, 3, f, l);
		cairo_set_source_rgba(cr, 0x26 / 255.0, 0x38 / 255.0, 0x4a / 255.0, 1); cairo_set_line_width(cr, .8);
		for (int i = 0; i < 3; i++) { double y = M.y + 11 + i * 10; cairo_move_to(cr, M.x + 8, y); cairo_line_to(cr, M.x + M.w - 10, y); cairo_stroke(cr); }
	} else {
		const double f[4] = { 0x12 / 255.0, 0x21 / 255.0, 0x2e / 255.0, 1 }, l[4] = { 0x2b / 255.0, 0x42 / 255.0, 0x56 / 255.0, 1 }, t[4] = { 0x1b / 255.0, 0x35 / 255.0, 0x50 / 255.0, 1 };
		const double dot[3][3] = { { 0xe0 / 255.0, 0x6c / 255.0, 0x75 / 255.0 }, { 0xe5 / 255.0, 0xc0 / 255.0, 0x7b / 255.0 }, { 0x98 / 255.0, 0xc3 / 255.0, 0x79 / 255.0 } };
		trpv_box(cr, W.x, W.y, W.w, W.h, 4, f, l); trpv_box(cr, W.x + 1, W.y + 1, W.w - 2, 10, 3, t, NULL);
		for (int i = 0; i < 3; i++) { cairo_set_source_rgb(cr, dot[i][0], dot[i][1], dot[i][2]); cairo_arc(cr, W.x + 8 + i * 7, W.y + 6, 1.7, 0, 7); cairo_fill(cr); }
	}
	cairo_restore(cr);
	/* (LitePoint's frame and its points, on the same stage -- the other suites draw none) */
	for (int i = 0; i < sc.nl; i++) { const double *L = sc.L[i];
		cairo_save(cr);
		cairo_set_line_width(cr, 3); cairo_set_source_rgba(cr, 205 / 255.0, 228 / 255.0, 1, L[4] * .35); cairo_move_to(cr, L[0], L[1]); cairo_line_to(cr, L[2], L[3]); cairo_stroke(cr);
		cairo_set_line_width(cr, 1.2); cairo_set_source_rgba(cr, 1, 1, 1, L[4]); cairo_move_to(cr, L[0], L[1]); cairo_line_to(cr, L[2], L[3]); cairo_stroke(cr);
		cairo_restore(cr); }
	for (int i = 0; i < sc.np; i++) { const double *P = sc.P[i]; if (P[2] <= 0) continue; double r = 7 * P[2];
		cairo_save(cr); cairo_pattern_t *g = cairo_pattern_create_radial(P[0], P[1], 0, P[0], P[1], r);
		cairo_pattern_add_color_stop_rgba(g, 0, 205 / 255.0, 228 / 255.0, 1, .95 * fmin(1, P[2]));
		cairo_pattern_add_color_stop_rgba(g, .25, 205 / 255.0, 228 / 255.0, 1, .55 * fmin(1, P[2]));
		cairo_pattern_add_color_stop_rgba(g, 1, 205 / 255.0, 228 / 255.0, 1, 0);
		cairo_set_source(cr, g); cairo_arc(cr, P[0], P[1], r, 0, 7); cairo_fill(cr); cairo_pattern_destroy(g);
		cairo_set_source_rgb(cr, 1, 1, 1); cairo_arc(cr, P[0], P[1], 1.6 * fmax(.4, P[2]), 0, 7); cairo_fill(cr); cairo_restore(cr); }
	return TRUE;
}
static gboolean trpv_tick(gpointer d)
{
	(void)d; double e = (g_get_monotonic_time() - TRPV_T0) / 1000.0; size_t j = 0; char *spd = gs("trspd");
	for (; j < G_N_ELEMENTS(TRPV_SEQ); j++) { double dur = TRPV_SEQ[j].kind < 0 ? TRPV_SEQ[j].hold : lp_ms(TRPV_SEQ[j].kind, spd); if (e <= dur) break; e -= dur; }
	if (j >= G_N_ELEMENTS(TRPV_SEQ)) { g_free(spd); TRPV_ON = 0; TRPV_K = -2; TRPV_SRC = 0; if (TRPVA) gtk_widget_queue_draw(TRPVA); return G_SOURCE_REMOVE; }
	if (TRPV_SEQ[j].kind < 0) TRPV_T = 1;
	else { TRPV_K = TRPV_SEQ[j].kind; TRPV_B = TRPV_SEQ[j].back; TRPV_T = e / lp_ms(TRPV_K, spd); }
	g_free(spd);
	if (TRPVA) gtk_widget_queue_draw(TRPVA);
	return G_SOURCE_CONTINUE;
}
static void trpv_play(GtkButton *b, gpointer d)
{
	(void)b; (void)d; if (!TRPVA) return;
	if (TRPV_SRC) g_source_remove(TRPV_SRC);
	TRPV_ON = 1; TRPV_K = -1; TRPV_B = 0; TRPV_T = 0; TRPV_T0 = g_get_monotonic_time();
	TRPV_SRC = g_timeout_add(16, trpv_tick, NULL); gtk_widget_queue_draw(TRPVA);
}
/* (what Fade and Zoom need on the native desktop; a build without a compositor names none: native_comprow165_t.sh 16) */
#if COMP_CORE
#define TR_WITH " (with the desktop's compositor)"
#else
#define TR_WITH " (not on the native desktop yet)"
#endif
static void sec_colours(void)
{
	{ Cell *c = p_r2("Window transitions"); char *cur = tr_cur("trs"); TRWS = dsel_cb("dtrs", cur, on_trs); g_free(cur); s_select_label(TRWS, 1, "Fade" TR_WITH); s_select_label(TRWS, 2, "Zoom" TR_WITH);
		c_add(c, TRWS, 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Menu transitions"); char *cur = tr_cur("trm"); TRMS = dsel_cb("dtrm", cur, on_trm); g_free(cur); s_select_label(TRMS, 1, "Fade" TR_WITH); s_select_label(TRMS, 2, "Zoom" TR_WITH);
		c_add(c, TRMS, 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Transition speed"); char *cur = gs("trspd"); c_add(c, dsel_cb("dtrspd", cur, on_trspd), 0, 0, 1); g_free(cur);   /* (1.6.4 Part 21) */
		c_msg(c, "Fast is the usual speed. Normal runs at 0.85 of it, so each transition takes a little longer. Slow runs at 0.65 of it, so each takes about half as long again. It changes how long windows and menus take to move, not what is drawn.", 2); p_r2_more(c); }
	{ Cell *c = p_r2("Preview"); GtkWidget *b = rui_button("Play", 0); g_signal_connect(b, "clicked", G_CALLBACK(trpv_play), NULL); c_add(c, b, 0, 0, 0); p_label_named("dtrpv", b);
		TRPVA = gtk_drawing_area_new(); g_signal_connect(TRPVA, "destroy", G_CALLBACK(gtk_widget_destroyed), &TRPVA); gtk_widget_set_size_request(TRPVA, (int)lround(160 * s_z()), (int)lround(64 * s_z())); g_signal_connect(TRPVA, "draw", G_CALLBACK(trpv_draw), NULL);
		c_add(c, TRPVA, 10, 0, 0); p_label_named("dtrpvc", TRPVA); p_r2_more(c); }
	{ Cell *c = p_r2("Accent colour"); SWA = colour("accent", 50); c_add(c, SWA, 0, 0, 0); GtkWidget *sw = gtk_drawing_area_new(); gtk_widget_add_events(sw, GDK_BUTTON_PRESS_MASK);
		gtk_widget_set_size_request(sw, (int)lround((16 * 24.7 - 4) * s_z()), (int)lround(20.7 * s_z())); g_signal_connect(sw, "draw", G_CALLBACK(sw_draw), NULL); g_signal_connect(sw, "button-press-event", G_CALLBACK(sw_press), NULL);
		c_add(c, sw, 6, 3.2, 0); p_label_named("acsw", sw); p_r2_more(c); }
	{ Cell *c = p_r2("Accent colour on"); static const char *const K[3][4] = { { "tbac", "The taskbar", "dtbacm", "tbacm" }, { "icac", "The desktop icons", "dicacm", "icacm" }, { "lpac", "The window transitions (LitePoint)", "dlpacm", "lpacm" } };
		for (int i = 0; i < 3; i++) { GtkWidget *k = rui_check(K[i][1], !strcmp(g(K[i][0]), "true"), on_acck, (gpointer)K[i][0]); p_label_named(K[i][0], k); if (i == 2) LPACK = k; g_object_set_data_full(G_OBJECT(k), "set-label", g_strdup(rui_tr(K[i][1])), g_free); c_add(c, k, 0, 3, 0); ACSEL[i] = dsel(K[i][2], K[i][3]); gtk_widget_set_sensitive(ACSEL[i], !strcmp(g(K[i][0]), "true")); c_add(c, ACSEL[i], 10, 0, 0); c_line(c, 0); }
		{ GtkWidget *l = c_label(c, "Window transitions' light", 2.5); (void)l; GtkWidget *r = s_range(0, 100, 5, gn("lpbr"), on_lpbr, NULL); LPBRR = r; gtk_widget_set_size_request(r, (int)lround(180 * s_z()), (int)lround(16 * s_z())); c_add(c, r, 12, 2, 0); p_label_named("lpbr", r);
			char t[16]; snprintf(t, sizeof t, "%g%%", gn("lpbr")); LPV = c_text(c, t, 400); c_gap(LPV, 12); c_dy(LPV, 2.5); }
		c_msg(c, "Normal is the accent colour; Negative is the opposite colour made pale (or deep, for a light accent); Complementary is the colour opposite it on the colour wheel. The desktop icons are Rudolf's own icons (apps' own pictures stay as they are). Window and menu animation: LitePoint draws points of light around a window; Fade fades the window in and out, growing it from 96 %; Zoom grows it out of where it was opened and shrinks it back into its taskbar button; Reveal uncovers it from its middle outward and covers it back inward; None leaves a window or menu as it is. The window transitions are white unless ticked; their light from Off to full (Reduce motion turns them off).", 2); p_r2_more(c); }
	{ Cell *c = p_r2("Colour the windows with the accent colour"); dck(c, "wtint", "Colour the windows with the accent colour"); c_msg(c, "The window colour is a pastel of the accent colour in the light theme and a deep tint in the dark one; the writing on windows stays as it is. High contrast turns it off. What a document, a spreadsheet, a picture or a website shows is never tinted.", 2); p_r2_more(c); }   /* (1.6.3 Part 36) */
	{ Cell *c = p_r2("Windows and menus"); dck(c, "darkui", "Use a dark theme when dark mode is on"); }
	(void)icprev_lay; lp_sync();
}
/* (1.6.4, the owner 2026-12-21: Rudolf icons, Line icons and Emoji side by side, a11y25.js's IC_KINDS; Icon style and its preview
   shown only with Rudolf icons: the page built again when the kind changes, the working copy kept) */
static gboolean ic_again(gpointer d) { (void)d; char k[16]; snprintf(k, sizeof k, "%s", set_page()); KEEP = 1; set_show_keep(k); return G_SOURCE_REMOVE; }
static void on_dic(const char *v, void *d) { (void)d; int was = ic_rudolf(); sets("icons", v); if (ic_rudolf() != was) g_idle_add(ic_again, NULL); }
/* (1.6.4 Part 22: Personalize › Text and icons' Icons, settings25.js's: the icons, their style and its preview, their colours) */
static void sec_icons(void)
{
	p_h4("Icons");
	{ Cell *c = p_r2("Icons"); char *cur = gs("icons"); c_add(c, dsel_cb("dic", *cur ? cur : "rudolf", on_dic), 0, 0, 1); g_free(cur); p_r2_more(c); }
	if (ic_rudolf()) { Cell *c = p_r2("Icon style"); c_add(c, dsel("dis", "icstyle"), 0, 0, 0); c_line(c, 6); GtkWidget *a = PV[1] = gtk_drawing_area_new(); g_signal_connect(a, "destroy", G_CALLBACK(gtk_widget_destroyed), &PV[1]); gtk_widget_set_size_request(a, -1, (int)lround(48 * s_z())); g_signal_connect(a, "draw", G_CALLBACK(icprev_draw), NULL); c_add(c, a, 0, 0, 1); p_label_named("icprev", a); p_r2_more(c); }   /* (1.6.4: Rudolf icons' own, as the page's kind()) */
	{ Cell *c = p_r2("Icon colours"); dck(c, "icdyn", "Match icons to the wallpaper"); c_msg(c, "Icons take the colour opposite the wallpaper’s main colour on the colour wheel, light on dark wallpapers and dark on light ones, and follow the dynamic wallpaper from day to night.", 2); }
}


/* ================================================================== bd95sys's other keys (sysSave), each written at once with the rest kept */
static void sys_set(const char *key, const char *json)
{
	RuiJ *o = set_ls_get("bd95sys"), *x = rui_jprop(o, "x"); GString *b = g_string_new("{"); int n = 0;
	for (int i = 0; rui_jtype(x) == 5 && rui_jkey(x, i); i++) { const char *k = rui_jkey(x, i); if (!strcmp(k, key)) continue; char *e = set_jesc(k); g_string_append_printf(b, "%s\"%s\":", n++ ? "," : "", e); g_free(e); jw(b, rui_jprop(x, k)); }
	char *e = set_jesc(key); g_string_append_printf(b, "%s\"%s\":%s}", n ? "," : "", e, json); g_free(e); set_ls_set("bd95sys", b->str); set_note("sysSave %s %s", key, json); g_string_free(b, TRUE); rui_jfree(o);
}
static char *sys_get(const char *key) { RuiJ *o = set_ls_get("bd95sys"), *v = rui_jprop(rui_jprop(o, "x"), key); char *r = v ? jv(v) : NULL; rui_jfree(o); return r; }

/* ================================================================== Night light (settings25.js), part of the working copy */
static void on_nlv(double v, void *d) { (void)d; char b[16]; snprintf(b, sizeof b, "%g", v); set("nlv", g_strdup(b)); }
static void sec_night(void)
{
	{ Cell *c = p_r2("Night light"); dck(c, "nl", "Warmer colours to reduce eye strain"); c_line(c, 15); dck(c, "nlsched", "Only from 8 PM to 7 AM"); p_r2_more(c); }
	{ Cell *c = p_r2("Strength"); GtkWidget *r = s_range(10, 100, 1, gn("nlv"), on_nlv, NULL); c_add(c, r, 2, 2, 1); c_line(c, 2); p_label_named("dnv", r); }
}

/* ================================================================== Screen saver (saver31.js): for everyone, saved at once by an administrator
   (bd95sys: sson, ssmin, ssstyle, sstime, lockss); the style moving in its 240 x 135 preview, and Preview: the saver on the whole screen until
   the pointer, a key or the wheel (ssLoop and SS_DRAW: drawn by the processor into a picture of the canvas' own size, at most 30 frames a
   second, the full screen's at most 1280 pixels wide) */
typedef struct { cairo_surface_t *s; GtkWidget *a; int st, w, h, n, time, tn[2]; guint id; gint64 t0, last; double acc, nx, x, y, vx, vy, hue, tmt, th[2], tr[2][7][8], (*p)[7]; char *tm; } Sv;
static double rnd(double a, double b) { return a + g_random_double() * (b - a); }
static double *sv_new(Sv *v) { double *q = v->p[v->n < 1599 ? v->n++ : v->n]; memset(q, 0, sizeof v->p[0]); return q; }
static void sv_init(Sv *v)
{
	int w = v->w, h = v->h, st = v->st; cairo_t *g = cairo_create(v->s); cu(g, st == 0 ? 0x020617 : 0, 1); cairo_paint(g); cairo_destroy(g); v->n = 0; v->acc = v->nx = 0;
	if (st == 0) for (int i = 0; i < lround(w * h / 4200.0); i++) { double *q = sv_new(v); q[0] = rnd(-1, 1); q[1] = rnd(-1, 1); q[2] = g_random_double(); }
	if (st == 1) { v->x = w / 2.0; v->y = h / 2.0; v->vx = w * .00004; v->vy = h * .00003; }
	if (st == 2) { double sz = round(h / 4.0); v->x = rnd(0, w - sz); v->y = rnd(0, h - sz); v->vx = w * .00022; v->vy = h * .00019; v->hue = rnd(0, 360); }
	if (st == 3) { v->nx = fmax(10, round(h / 40.0)); for (int i = 0; i < ceil(w / v->nx); i++) sv_new(v)[0] = rnd(-h, 0); }
	if (st == 4) for (int i = 0; i < 8; i++) { double *q = sv_new(v); q[0] = rnd(0, w); q[1] = rnd(0, h); q[2] = rnd(-1, 1) * w * .00025; q[3] = rnd(-1, 1) * h * .00025; if (i % 4 == 3) { v->th[i / 4] = rnd(0, 360); v->tn[i / 4] = 0; } }
	if (st == 5) for (int i = 0; i < lround(w / 40.0); i++) { double *q = sv_new(v); q[0] = rnd(0, w); q[1] = rnd(0, h); q[2] = rnd(h / 60.0, h / 14.0); q[3] = rnd(.02, .06) * h / 1000; q[4] = rnd(0, 6); q[5] = rnd(180, 300); }
	if (st == 6) for (int i = 0; i < 120; i++) { double *q = sv_new(v); q[0] = rnd(0, w); q[1] = rnd(0, h * .7); q[2] = rnd(.3, 1); }
}
/* (writing on the canvas: the system's sans-serif or monospace, at its baseline; centred, or from x) */
static void sv_text(cairo_t *g, const char *t, const char *fam, int wt, double px, double x, double y, int mid)
{
	PangoLayout *l = pango_cairo_create_layout(g); PangoFontDescription *f = pango_font_description_from_string(fam); pango_font_description_set_weight(f, wt); pango_font_description_set_absolute_size(f, px * PANGO_SCALE);
	pango_layout_set_font_description(l, f); pango_layout_set_text(l, t, -1); int w; pango_layout_get_size(l, &w, NULL); cairo_move_to(g, x - (mid ? w / 2.0 / PANGO_SCALE : 0), y - pango_layout_get_baseline(l) / (double)PANGO_SCALE);
	pango_cairo_show_layout(g, l); pango_font_description_free(f); g_object_unref(l);
}
static const char RAIN[] = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ0123456789ABCDEF<>{}=+*";
static void rain_ch(cairo_t *g, unsigned c, double fs, double x, double y) { int i = g_random_int_range(0, 38); char b[4] = { 0 }; memcpy(b, i < 15 ? RAIN + 3 * i : RAIN + 45 + i - 15, i < 15 ? 3 : 1); cu(g, c, 1); sv_text(g, b, "monospace", 400, fs, x, y, 0); }
static void sv_frame(Sv *v, double t, double dt)
{
	int w = v->w, h = v->h, st = v->st; cairo_t *g = cairo_create(v->s);
	if (st == 0) { cu(g, 0x020617, .35); cairo_paint(g); for (int i = 0; i < v->n; i++) { double *s = v->p[i]; s[2] -= dt * .00018; if (s[2] <= .01) { s[0] = rnd(-1, 1); s[1] = rnd(-1, 1); s[2] = 1; }
			double k = .5 / s[2], r = fmax(1, 1.6 / s[2] * w / 1280); cu(g, 0xe2e8f0, round((1 - s[2]) * 100) / 100); cairo_rectangle(g, w / 2.0 + s[0] * k * w / 2, h / 2.0 + s[1] * k * h / 2, r, r); cairo_fill(g); } }
	if (st == 1 || st == 2) { double sz = round(h / (st == 1 ? 6.0 : 4.0)), x0 = st == 1 ? sz * 1.6 : 0, x1 = w - (st == 1 ? x0 : sz), y0 = st == 1 ? sz : 0, y1 = h - (st == 1 ? sz * .8 : sz); int b = 0;
		cu(g, st == 1 ? 0x020617 : 0, 1); cairo_paint(g); v->x += v->vx * dt; v->y += v->vy * dt; if (v->x < x0 || v->x > x1) { v->vx = -v->vx; b = 1; } if (v->y < y0 || v->y > y1) { v->vy = -v->vy; b = 1; }
		v->x = fmax(x0, fmin(x1, v->x)); v->y = fmax(y0, fmin(y1, v->y));
		if (st == 1) { char *tm = clk(0), *dd = clk(1); cu(g, 0xe2e8f0, 1); sv_text(g, tm, "sans-serif", 300, sz, v->x, v->y, 1); cu(g, 0x94a3b8, 1); sv_text(g, dd, "sans-serif", 400, round(sz / 4), v->x, v->y + sz * .45, 1); g_free(tm); g_free(dd); }
		else { if (b) v->hue = fmod(v->hue + 67, 360); cu(g, hslu(v->hue, 80, 55), 1); cairo_arc(g, v->x + sz / 2, v->y + sz / 2, sz * .62, 0, 2 * M_PI); cairo_fill(g);
			static GdkPixbuf *lg; if (!lg) lg = s_logo_px(); if (lg) { cairo_translate(g, v->x, v->y); cairo_scale(g, sz / gdk_pixbuf_get_width(lg), sz / gdk_pixbuf_get_height(lg)); gdk_cairo_set_source_pixbuf(g, lg, 0, 0); cairo_paint(g); } } }
	if (st == 3 && (v->acc += dt) >= 50) { v->acc = 0; cu(g, 0, .12); cairo_paint(g); for (int i = 0; i < v->n; i++) { double *y = v->p[i], fs = v->nx;
			rain_ch(g, 0xd1fae5, fs, i * fs, *y); rain_ch(g, 0x22c55e, fs, i * fs, *y - fs); *y += fs; if (*y > h && g_random_double() > .97) *y = 0; } }
	if (st == 4) { cu(g, 0, 1); cairo_paint(g); cairo_set_line_width(g, fmax(1, w / 900.0)); for (int s = 0; s < 2; s++) { double (*T)[8] = v->tr[s]; memmove(T[1], T[0], 6 * sizeof T[0]); if (v->tn[s] < 7) v->tn[s]++;
			for (int j = 0; j < 4; j++) { double *q = v->p[s * 4 + j]; q[0] += q[2] * dt; q[1] += q[3] * dt; if (q[0] < 0 || q[0] > w) q[2] = -q[2]; if (q[1] < 0 || q[1] > h) q[3] = -q[3]; T[0][j * 2] = q[0]; T[0][j * 2 + 1] = q[1]; }
			v->th[s] = fmod(v->th[s] + dt * .02, 360); for (int i = 0; i < v->tn[s]; i++) { for (int j = 0; j < 4; j++) cairo_line_to(g, T[i][j * 2], T[i][j * 2 + 1]); cairo_close_path(g); cu(g, hslu(v->th[s], 90, 60), 1 - i / 7.0); cairo_stroke(g); } } }
	if (st == 5) { cairo_pattern_t *p = cairo_pattern_create_linear(0, 0, 0, h); stop(p, 0, 0x082f49, 1); stop(p, 1, 0x020617, 1); cairo_set_source(g, p); cairo_paint(g); cairo_pattern_destroy(p);
		for (int i = 0; i < v->n; i++) { double *b = v->p[i]; b[1] -= b[3] * dt; if (b[1] < -b[2]) { b[1] = h + b[2]; b[0] = rnd(0, w); } double x = b[0] + sin(t / 1400 + b[4]) * b[2] * .8;
			cairo_arc(g, x, b[1], b[2], 0, 2 * M_PI); cu(g, hslu(b[5], 70, 70), .18); cairo_fill_preserve(g); cu(g, hslu(b[5], 80, 80), .55); cairo_set_line_width(g, 1.5); cairo_stroke(g);
			cairo_arc(g, x - b[2] * .35, b[1] - b[2] * .35, b[2] * .18, 0, 2 * M_PI); cu(g, 0xffffff, .5); cairo_fill(g); } }
	if (st == 6) { cu(g, 0x020617, 1); cairo_paint(g); for (int i = 0; i < v->n; i++) { double *q = v->p[i]; cu(g, 0xffffff, round(q[2] * (.6 + .4 * sin(t / 900 + q[0])) * 100) / 100); cairo_rectangle(g, q[0], q[1], 1.5, 1.5); cairo_fill(g); }
		for (int k = 0; k < 3; k++) { unsigned c = hslu(k == 0 ? 140 : k == 1 ? 170 : 280, 85, 60); cairo_move_to(g, 0, h); for (int i = 0; i <= 48; i++) { double x = i * w / 48.0; cairo_line_to(g, x, h * (.35 + .08 * k) + sin(x / w * 6 + t / (2600 + k * 700) + k) * h * .07 + sin(x / w * 13 - t / 1900) * h * .025); }
			cairo_line_to(g, w, h); cairo_close_path(g); cairo_pattern_t *p = cairo_pattern_create_linear(0, h * .25, 0, h * .8); stop(p, 0, c, 0); stop(p, .25, c, .32); stop(p, 1, hslu(220, 60, 8), 0); cairo_set_source(g, p); cairo_fill(g); cairo_pattern_destroy(p); } }
	if (st == 7) { cu(g, 0, .2); cairo_paint(g); if (t > v->nx) { double *r = sv_new(v); r[0] = rnd(w * .15, w * .85); r[1] = h; r[3] = -rnd(.5, .75) * h / 1000; r[4] = rnd(h * .15, h * .45); r[5] = rnd(0, 360); r[6] = 1; v->nx = t + rnd(500, 1300); }
		for (int pass = 1; pass >= 0; pass--) for (int i = v->n - 1; i >= 0; i--) { double *q = v->p[i]; if (q[6] != pass) continue;
			if (pass) { q[1] += q[3] * dt; cu(g, 0xfde68a, 1); cairo_rectangle(g, q[0], q[1], 2, 4); cairo_fill(g); if (q[1] > q[4]) continue; double x = q[0], y = q[1], hue = q[5]; memcpy(q, v->p[--v->n], sizeof v->p[0]);
				for (int k = 0; k < 60; k++) { double a = k / 60.0 * 2 * M_PI, sp = rnd(.05, .18) * h / 1000, *s = sv_new(v); s[0] = x; s[1] = y; s[2] = cos(a) * sp; s[3] = sin(a) * sp; s[4] = 1; s[5] = hue; } }
			else { q[3] += .00012 * h / 1000 * dt; q[0] += q[2] * dt; q[1] += q[3] * dt; q[4] -= dt / 1600; if (q[4] <= 0) { memcpy(q, v->p[--v->n], sizeof v->p[0]); continue; } cu(g, hslu(q[5], 90, 65), round(q[4] * 100) / 100); cairo_rectangle(g, q[0], q[1], 2, 2); cairo_fill(g); } } }
	if (v->time && st != 1) { double fs = round(h / 12.0); if (!v->tm || t - v->tmt >= 1000) { g_free(v->tm); v->tm = clk(0); v->tmt = t; }
		cu(g, 0x020617, .55); sv_text(g, v->tm, "sans-serif", 600, fs, w / 2.0 + 2, h - fs * .9 + 2, 1); cu(g, 0xe2e8f0, 1); sv_text(g, v->tm, "sans-serif", 600, fs, w / 2.0, h - fs * .9, 1); }
	cairo_destroy(g);
}
static gboolean sv_tick(gpointer d) { Sv *v = d; gint64 n = g_get_monotonic_time() / 1000; if (!v->t0) v->t0 = v->last = n; double dt = n - v->last; v->last = n; sv_frame(v, n - v->t0, fmin(100, dt > 0 ? dt : 16)); gtk_widget_queue_draw(v->a); return TRUE; }
static void sv_stop(Sv *v) { if (v->id) g_source_remove(v->id); v->id = 0; if (v->s) cairo_surface_destroy(v->s); v->s = NULL; g_free(v->p); v->p = NULL; g_free(v->tm); v->tm = NULL; }
static void sv_start(Sv *v, GtkWidget *a, int st, int w, int h, int time)
{
	sv_stop(v); v->a = a; v->st = st; v->w = w; v->h = h; v->time = time; v->t0 = 0; v->p = g_malloc(1600 * sizeof v->p[0]); v->s = cairo_image_surface_create(CAIRO_FORMAT_RGB24, w, h); sv_init(v); v->id = g_timeout_add(33, sv_tick, v); sv_tick(v);
	set_note("saver %d %dx%d time %d", st, w, h, time);
}
/* (the canvas scaled to the box it is shown in) */
static void sv_paint(cairo_t *cr, Sv *v, double W, double H, double r)
{
	s_rrect(cr, 0, 0, W, H, r); cairo_clip(cr); cairo_set_source_rgb(cr, 0, 0, 0); cairo_paint(cr);
	if (v->s) { cairo_scale(cr, W / v->w, H / v->h); cairo_set_source_surface(cr, v->s, 0, 0); cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_GOOD); cairo_paint(cr); }
}
static Sv SVP, SVF; static GtkWidget *SSST, *SSTM;
static gboolean sspc_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)w; (void)d; double z = s_z(); cairo_scale(cr, z, z); sv_paint(cr, &SVP, 240, 135, 6); return TRUE; }
static int ss_style(void) { const char *v = s_select_get(SSST); for (guint k = 0; k < G_N_ELEMENTS(DSELS); k++) if (!strcmp(DSELS[k].id, "ssst")) for (int j = 0; j < DSELS[k].n; j++) if (!strcmp(DSELS[k].o[j][0], v)) return j; return 0; }
static void ss_again(void) { if (SVP.a) sv_start(&SVP, SVP.a, ss_style(), 240, 135, rui_check_get(SSTM)); }
static void sv_gone(GtkWidget *w, gpointer d) { Sv *v = d; if (v->a != w) return; sv_stop(v); v->a = NULL; }
static void on_sson(int on, void *d) { const char *k = d; if (set_admin()) sys_set(k, on ? "true" : "false"); if (!strcmp(k, "sstime")) ss_again(); }
static void on_ssmin(const char *v, void *d) { (void)d; if (set_admin()) sys_set("ssmin", v); }
static void on_ssst(const char *v, void *d) { (void)d; if (set_admin()) { char *e = set_jesc(v), *j = g_strdup_printf("\"%s\"", e); sys_set("ssstyle", j); g_free(j); g_free(e); } ss_again(); }
static int sys_bool(const char *k, int dflt) { char *v = sys_get(k); int r = v ? !strcmp(v, "true") : dflt; g_free(v); return r; }
/* (Preview: the saver over the whole screen, ended by the pointer moving, a click, a key or the wheel after 0.6 s, as saverStop) */
static gboolean ssf_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; sv_paint(cr, &SVF, gtk_widget_get_allocated_width(w), gtk_widget_get_allocated_height(w), 0); return TRUE; }
static gboolean ssf_input(GtkWidget *w, GdkEvent *e, gpointer d) { (void)e; (void)d; if (g_get_monotonic_time() / 1000 - SVF.t0 > 600) { set_note("saver ended"); gtk_widget_destroy(w); } return TRUE; }
static void ss_prev(GtkButton *b, gpointer d)
{
	(void)b; (void)d; if (SVF.a) return; GdkRectangle r; GtkWidget *w = ov_new(&r, G_CALLBACK(ssf_draw), G_CALLBACK(ssf_input)); double k = fmin(1, 1280.0 / fmax(1, r.width / s_z()));
	g_signal_connect(w, "destroy", G_CALLBACK(sv_gone), &SVF); sv_start(&SVF, w, ss_style(), (int)lround(r.width / s_z() * k), (int)lround(r.height / s_z() * k), sys_bool("sstime", 1));
}
/* (1.6.4 Part 22: Settings › Display Properties › Screen saver keeps whether it is on, when it starts and the password when it ends, the
   computer's lock; its look is Personalize's: sec_ssv) */
static void sec_saver(void)
{
	int adm = set_admin(); p_h4("Screen saver");
	{ Cell *c = p_r2("Screen saver"); GtkWidget *k = c_check(c, "On", sys_bool("sson", 0), on_sson, (gpointer)"sson"); gtk_widget_set_sensitive(k, adm); p_label_named("sson", k); p_r2_more(c); }
	{ Cell *c = p_r2("Start after"); char *v = sys_get("ssmin"); if (!v) v = g_strdup("10"); GtkWidget *s = dsel_cb("ssmin", v, on_ssmin); g_free(v);
		gtk_widget_set_sensitive(s, adm); c_add(c, s, 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Options"); GtkWidget *k2 = c_check(c, "Ask for the password when it ends", sys_bool("lockss", 1), on_sson, (gpointer)"lockss"); gtk_widget_set_sensitive(k2, adm); p_label_named("sslock", k2); }
	{ char *t = g_strdup_printf("%s%s", rui_tr("Drawn by the processor, not the graphics card. It does not start while something plays full screen, a game holds the mouse or a video plays, or while you use a game or a Linux app."), adm ? "" : rui_tr(" Only administrators can change it.")); p_msg(t, 0); g_free(t); }
}
/* (Personalize › Screen saver: its look, and a link to where the rest is, saver31.js's .ssgo) */
typedef struct { GtkWidget *a; char *t1, *t2, *t3; } SsGo;
static char *ssgo_markup(SsGo *m)
{
	char *a = g_markup_escape_text(m->t1, -1), *b = g_markup_escape_text(m->t2, -1), *c = g_markup_escape_text(m->t3, -1); char *r = g_strdup_printf("\x03%s<span foreground=\"%s\" underline=\"single\">%s</span>%s", a, RUI.dark ? "#9e9eff" : "#0000ee", b, c); g_free(a); g_free(b); g_free(c); return r;
}
static double ssgo_lay(void *d, double x, double y, double w) { SsGo *m = d; char *t = ssgo_markup(m); double h = fmax(18, s_lines(t, 13, 400, w, NULL) * s_lh(13, 400)); g_free(t); p_place(m->a, x, y, w, h); return h; }
static gboolean ssgo_draw(GtkWidget *w, cairo_t *cr, gpointer d) { char *t = ssgo_markup(d); s_col(cr, "msg", 1); s_text(cr, t, 0, 0, 13, 400, gtk_widget_get_allocated_width(w) / s_z(), 0); g_free(t); return TRUE; }
static gboolean ssgo_press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	SsGo *m = d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; char *t = ssgo_markup(m); PangoLayout *l = s_layout(t, 13, 400, gtk_widget_get_allocated_width(w) / s_z()); g_free(t);
	int idx, tr; double lh = s_lh(13, 400) * s_z(); int line = (int)(e->y / lh); PangoLayoutLine *ln = pango_layout_get_line_readonly(l, MIN(line, pango_layout_get_line_count(l) - 1));
	gboolean in = pango_layout_line_x_to_index(ln, (int)(e->x * PANGO_SCALE), &idx, &tr); const char *txt = pango_layout_get_text(l); long a = g_utf8_strlen(m->t1, -1), b = a + g_utf8_strlen(m->t2, -1), at = g_utf8_pointer_to_offset(txt, txt + idx);
	g_object_unref(l); if (in && at >= a && at < b) { rui_shell(SW, "open settings disp"); set_note("open settings disp"); } return TRUE;
}
static void ssgo_free(gpointer p) { SsGo *m = p; g_free(m->t1); g_free(m->t2); g_free(m->t3); g_free(m); }
static void sec_ssv(void)
{
	int adm = set_admin();
	{ Cell *c = p_r2("Style"); char *v = sys_get("ssstyle"), *cur = NULL; if (v) { char *w = g_strdup_printf("{\"x\":%s}", v); RuiJ *o = rui_jparse(w); cur = g_strdup(set_jstr(o, "x", "stars")); rui_jfree(o); g_free(w); } g_free(v);
		GtkWidget *s = SSST = dsel_cb("ssst", cur ? cur : "stars", on_ssst); g_free(cur); gtk_widget_set_sensitive(s, adm); c_add(c, s, 0, 0, 0);
		GtkWidget *b = rui_button("Preview", 0); g_signal_connect(b, "clicked", G_CALLBACK(ss_prev), NULL); c_add(c, b, wordw("a a") - wordw("aa"), 1, 0); p_label_named("ssprev", b);
		c_line(c, 6); GtkWidget *a = gtk_drawing_area_new(); gtk_widget_set_size_request(a, (int)lround(240 * s_z()), (int)lround(135 * s_z())); g_signal_connect(a, "draw", G_CALLBACK(sspc_draw), NULL); g_signal_connect(a, "destroy", G_CALLBACK(sv_gone), &SVP); SVP.a = a; c_add(c, a, 0, 0, 0); p_label_named("sspc", a); c_line(c, 3); p_r2_more(c); }
	{ Cell *c = p_r2("Options"); GtkWidget *k1 = SSTM = c_check(c, "Show the time (except with Clock)", sys_bool("sstime", 1), on_sson, (gpointer)"sstime"); p_label_named("sstime", k1); ss_again(); gtk_widget_set_sensitive(k1, adm); }
	{ SsGo *m = g_new0(SsGo, 1); m->t1 = g_strdup_printf("%s%s %s", rui_tr("For everyone on this computer."), adm ? "" : rui_tr(" Only administrators can change it."), rui_tr("Whether it is on, when it starts and the password when it ends are in"));
	  char *t1 = m->t1; m->t1 = g_strdup_printf("%s ", t1); g_free(t1); m->t2 = g_strdup(rui_tr("Settings › Display Properties › Screen saver")); m->t3 = g_strdup(".");
	  m->a = gtk_drawing_area_new(); g_object_set_data_full(G_OBJECT(m->a), "ssgo", m, ssgo_free); gtk_widget_add_events(m->a, GDK_BUTTON_PRESS_MASK);
	  g_signal_connect(m->a, "draw", G_CALLBACK(ssgo_draw), m); g_signal_connect(m->a, "button-press-event", G_CALLBACK(ssgo_press), m); p_put(m->a); p_label_named("ssgo", m->a); p_custom(ssgo_lay, m, 10, 0); }
}

/* ================================================================== Tablet mode (tablet58.js): S.tablet and SC.tablet kept at once (persistS) */
static GtkWidget *TABM;
static void on_tab(const char *v, void *d) { (void)d; char *e = set_jesc(v), *j = g_strdup_printf("\"%s\"", e); const char *K[1] = { "tablet" }, *V[1] = { j }; set_store(K, V, 1);
	int i = ki("tablet"); if (i >= 0) { g_free(W_[i]); W_[i] = g_strdup(j); g_free(C_[i]); C_[i] = g_strdup(j); } set_note("persistS tablet %s", j); g_free(j); g_free(e);
	p_text_set(TABM, rui_tr(!strcmp(v, "on") ? "Tablet mode is on: each window fills the screen, the taskbar is a dock, swipe up from the bottom for Start and in from the right for notifications." : "Tablet mode is off.")); }
static void sec_tablet(void)
{
	p_h4("Tablet mode"); char *cur = gs("tablet");
	{ Cell *c = p_r2("Tablet mode"); c_add(c, dsel_cb("dtab", cur, on_tab), 0, 0, 1); }
	TABM = p_msg(!strcmp(cur, "on") ? "Tablet mode is on: each window fills the screen, the taskbar is a dock, swipe up from the bottom for Start and in from the right for notifications." : "Tablet mode is off.", 2); g_free(cur);
}


/* ================================================================== Screen (settings25.js and display26.js screenUi): scaling and rotation in
   the working copy; the resolution and frame rate from rudolfd's screen, changed with their own Apply (screen?res=&fps=, confirmed) */
static RuiJ *SCR; static GtkWidget *DRES, *DFPS, *DSAP, *DRESM, *DFPSM, *DSMSG;
static const char *const SCR_RES[4] = { "1920x1080", "1366x768", "1280x720", "1024x576" }; static const int SCR_FPS[4] = { 120, 90, 60, 30 };
static char *scrx(const char *r) { char *o = g_strdup(r); char *x = strchr(o, 'x'); if (x) { char *t = g_strdup_printf("%.*s×%s", (int)(x - o), o, x + 1); g_free(o); return t; } return o; }
static int scr_gpu(void) { return !g_strcmp0(rui_jstr(SCR, "display"), "gpu"); }
static RuiJ *scr_mode(const char *res)
{
	RuiJ *ms = rui_jprop(rui_jprop(SCR, "modes"), "modes"); const char *nat = rui_jstr(rui_jprop(SCR, "modes"), "native"); const char *r = !strcmp(res, "auto") ? nat : res; if (!r || rui_jtype(ms) != 4) return NULL;
	for (int i = 0; i < rui_jlen(ms); i++) { RuiJ *m = rui_jat(ms, i); char b[32]; snprintf(b, sizeof b, "%gx%g", rui_jnum(m, "w", 0), rui_jnum(m, "h", 0)); if (!strcmp(b, r)) return m; }
	for (int i = 0; nat && i < rui_jlen(ms); i++) { RuiJ *m = rui_jat(ms, i); char b[32]; snprintf(b, sizeof b, "%gx%g", rui_jnum(m, "w", 0), rui_jnum(m, "h", 0)); if (!strcmp(b, nat)) return m; }
	return NULL;
}
static int scr_has(const char *res) { if (!strcmp(res, "auto")) return 1; RuiJ *ms = rui_jprop(rui_jprop(SCR, "modes"), "modes"); for (int i = 0; rui_jtype(ms) == 4 && i < rui_jlen(ms); i++) { RuiJ *m = rui_jat(ms, i); char b[32]; snprintf(b, sizeof b, "%gx%g", rui_jnum(m, "w", 0), rui_jnum(m, "h", 0)); if (!strcmp(b, res)) return 1; } return 0; }
static const char *scr_why(const char *res, int f)
{
	if (!scr_gpu()) return f > 60 ? "this screen is driven by the firmware, which refreshes it about 60 times a second; the graphics-card display (Settings › Display › Graphics) can go faster" : "";
	if (!scr_has(res)) return f > 60 ? "the monitor has no mode of this size, so the software display scales it, at up to 60 frames a second" : "";
	RuiJ *m = scr_mode(res), *hz = rui_jprop(m, "hz"); if (!m || rui_jtype(hz) != 4 || f == 60) return "";
	for (int i = 0; i < rui_jlen(hz); i++) if (fabs(rui_jval(rui_jat(hz, i)) - f) <= 2) return "";
	static char b[96]; snprintf(b, sizeof b, "the monitor does not offer %d Hz at this resolution", f); return b;
}
static void scr_fill(void);
static void on_dres(const char *v, void *d) { (void)v; (void)d; scr_fill(); }
static void on_dfps(const char *v, void *d) { (void)v; (void)d; scr_fill(); }
static void scr_fill(void)
{
	const char *res = s_select_get(DRES); char cur[8]; snprintf(cur, sizeof cur, "%s", s_select_get(DFPS)); GString *off = g_string_new(NULL); const char *why0 = NULL;
	for (int i = 0; i < 4; i++) { const char *w = scr_why(res, SCR_FPS[i]); char l[200]; snprintf(l, sizeof l, "%d fps%s", SCR_FPS[i], *w ? " (not available)" : SCR_FPS[i] == 60 ? " (default)" : SCR_FPS[i] == 30 ? " (saves power)" : "");
		s_select_label(DFPS, i, l); s_select_disable(DFPS, i, *w != 0); if (*w) { g_string_append_printf(off, "%s%d", off->len ? " and " : "", SCR_FPS[i]); if (!why0) why0 = w; } }
	int ok = 0; for (int i = 0; i < 4; i++) { char v[8]; snprintf(v, sizeof v, "%d", SCR_FPS[i]); if (!strcmp(v, cur) && !*scr_why(res, SCR_FPS[i])) ok = 1; } if (!ok) s_select_set(DFPS, "60");
	char *m = off->len ? g_strdup_printf("%s fps: %s.", off->str, why0) : g_strdup(""); p_text_set(DFPSM, m); g_free(m); g_string_free(off, TRUE);
	char fv[16]; g_ascii_formatd(fv, sizeof fv, "%g", rui_jnum(SCR, "fps", 60)); gtk_widget_set_sensitive(DSAP, !(!strcmp(s_select_get(DRES), set_jstr(SCR, "res", "auto")) && !strcmp(s_select_get(DFPS), fv)));
}
static void scr_go(int i, void *d)
{
	(void)d; if (i != 1) return; char p[96]; snprintf(p, sizeof p, "/api/screen?res=%s&fps=%s", s_select_get(DRES), s_select_get(DFPS)); char er[200] = ""; int c = rui_post(p, NULL, er, sizeof er); set_note("POST %s %d", p + 5, c);
	p_text_set(DSMSG, c == 200 ? rui_tr("Starting the display again…") : er);
}
static void scr_apply(GtkButton *b, gpointer d)
{
	(void)b; (void)d; const char *r = s_select_get(DRES); char *rx = scrx(r), *t = g_strdup_printf("The screen goes dark for a few seconds while the display starts again with %s at %s fps. Your files are saved; open Linux apps and the browser window for sign-in sites are closed. If the picture does not come back, wait: the previous setting returns by itself.", !strcmp(r, "auto") ? "the screen’s own resolution" : rx, s_select_get(DFPS));
	const char *const B[2] = { "Cancel", "Change" }; rui_confirm(SW, "Change the display?", t, B, 2, 1, scr_go, NULL); set_note("ask screen"); g_free(t); g_free(rx);
}
static void sec_screen(void)
{
	p_h4("Screen");
	{ Cell *c = p_r2("Display scaling"); c_add(c, dsel("dsc", "scale"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Rotation"); c_add(c, dsel("drt", "rot"), 0, 0, 1); p_r2_more(c); }
	if (SCR) rui_jfree(SCR); SCR = rui_get("/api/screen");
	if (!SCR) { Cell *c = p_r2("Resolution"); c_msg(c, "The screen settings could not be read", 0); p_r2_more(c); Cell *f = p_r2("Frame rate"); (void)f; return; }
	RuiJ *a = rui_jprop(SCR, "actual"); const char *panel = scr_gpu() && rui_jprop(SCR, "modes") ? rui_jstr(rui_jprop(SCR, "modes"), "native") : rui_jstr(a, "panel"); char pb[32]; if (!panel || !*panel) { snprintf(pb, sizeof pb, "%gx%g", rui_jnum(a, "w", 0), rui_jnum(a, "h", 0)); panel = pb; }
	{ Cell *c = p_r2("Resolution"); const char *v[5] = { "auto" }; char *l[5]; char *px = scrx(panel); l[0] = g_strdup_printf("Automatic (%s, the screen’s own)", px); g_free(px);
		for (int i = 0; i < 4; i++) { v[i + 1] = SCR_RES[i]; char *x = scrx(SCR_RES[i]); int nat = scr_gpu() && rui_jprop(SCR, "modes") ? scr_has(SCR_RES[i]) : !strcmp(SCR_RES[i], panel); l[i + 1] = g_strdup_printf("%s%s", x, nat ? "" : scr_gpu() ? " (scaled by the software display)" : " (scaled)"); g_free(x); }
		DRES = s_select(v, (const char *const *)l, 5, set_jstr(SCR, "res", "auto"), on_dres, NULL); for (int i = 0; i < 5; i++) g_free(l[i]); c_add(c, DRES, 0, 0, 0); p_label_named("dres", DRES);
		char *now = NULL; if (rui_jnum(a, "w", 0) > 0) { char wh[32]; snprintf(wh, sizeof wh, "%gx%g", rui_jnum(a, "w", 0), rui_jnum(a, "h", 0)); char *x = scrx(wh), *pn = scrx(set_jstr(a, "panel", "")); double hz = rui_jnum(a, "hz", 0); char hzs[48] = ""; if (hz > 0) snprintf(hzs, sizeof hzs, " at %d%s", (int)lround(hz), scr_gpu() ? " Hz" : " frames a second");
			char *sc = !g_strcmp0(rui_jstr(a, "kind"), "scaled") ? g_strdup_printf(", scaled to the %s screen with black bars where the shapes differ", pn) : g_strdup(""); now = g_strdup_printf("Now %s%s%s.", x, hzs, sc); g_free(x); g_free(pn); g_free(sc); }
		char *m = g_strdup_printf("%s%s", now ? now : "", rui_jbool(SCR, "persistent") ? "" : " Not installed: the setting lasts until Rudolf OS restarts."); DRESM = c_msg(c, m, 2); g_free(m); g_free(now); p_r2_more(c); }
	{ Cell *c = p_r2("Frame rate"); const char *v[4] = { "120", "90", "60", "30" }, *l[4] = { "120 fps", "90 fps", "60 fps", "30 fps" }; char fv[16]; g_ascii_formatd(fv, sizeof fv, "%g", rui_jnum(SCR, "fps", 60));
		DFPS = s_select(v, l, 4, fv, on_dfps, NULL); c_add(c, DFPS, 0, 0, 0); p_label_named("dfps", DFPS); DFPSM = c_msg(c, "", 2); c_line(c, 6);
		DSAP = rui_button("Apply", 1); gtk_widget_set_size_request(DSAP, -1, (int)lround(28 * s_z()));   /* (.rmrow stretches it to its .msg span: 28 px) */ g_signal_connect(DSAP, "clicked", G_CALLBACK(scr_apply), NULL); c_add(c, DSAP, 0, 0, 0); p_label_named("dsap", DSAP); DSMSG = c_text(c, "", 400); c_gap(DSMSG, 8); }
	scr_fill();
}

/* ================================================================== Graphics (native25.js): which display the graphics card drives (display?mode=) */
static GtkWidget *DGS;
static void gp_restart(void) { set_note("reboot asked"); }
static void on_dgp(const char *v, void *d)
{
	(void)d; (void)gp_restart; char p[64], *out = NULL; snprintf(p, sizeof p, "/api/display?mode=%s", v); int c = rui_http("POST", p, "", 0, &out, NULL); set_note("POST %s %d", p + 5, c); RuiJ *j = out ? rui_jparse(out) : NULL;
	const char *m = rui_jstr(j, c == 200 ? "message" : "error"); if (c == 200) { p_text_set(DGS, m ? m : ""); set_notify("Graphics", m ? m : "", 0); } else set_notify("Graphics", m ? m : "rudolfd did not answer", 1); rui_jfree(j); free(out);
}
static void sec_graphics(void)
{
	p_h4("Graphics"); RuiJ *r = rui_get("/api/display");
	Cell *c = p_r2("Graphics card"); GtkWidget *s = dsel_cb("dgp", r ? set_jstr(r, "setting", "auto") : "auto", on_dgp); c_add(c, s, 0, 0, 0);
	char *t; if (!r) t = g_strdup("Checking…"); else if (!rui_jbool(r, "xorg")) t = g_strdup("This Rudolf OS build has no Xorg; the software display is used.");
	else { const char *ac = set_jstr(r, "active", ""), *nm = !strcmp(ac, "gpu") ? "graphics card (Xorg)" : !strcmp(ac, "soft") ? "software display" : ac; const char *gp = rui_jstr(r, "gpu"), *re = rui_jstr(r, "reason");
		const char *au = set_jstr(r, "auto", ""), *aw = set_jstr(r, "autoWhy", ""); int isauto = !strcmp(set_jstr(r, "setting", "auto"), "auto") && *au;   /* (1.6.3: native25.js's "Automatic chose") */
		t = g_strdup_printf("Now using: %s%s%s%s%s%s%s%s%s", nm, gp && *gp ? " · driver " : "", gp && *gp ? gp : "", re && *re ? " · " : "", re && *re ? re : "",
			isauto ? " · Automatic chose " : "", isauto ? (!strcmp(au, "full") ? "games and the desktop" : "games and Linux apps") : "", isauto && *aw ? ": " : "", isauto && *aw ? aw : ""); }
	DGS = c_msg(c, t, 2); g_free(t); c_msg(c, "Changes take effect when Rudolf OS restarts. If the graphics card cannot be used, Rudolf OS falls back to the software display by itself.", 2); rui_jfree(r);
}

/* ---- Graphics driver (gpudrv61.js, 1.6.5: Native had none): the NVIDIA card's driver, and one button that has NVIDIA's own downloaded, installed
   and chosen for the next start (gpu/driver/install, a job whose lines are shown). Nothing here without an NVIDIA card */
static char *GDL; static int GDRUN, GDLIC; static GtkWidget *GDO;   /* (what is said under the buttons; the job runs; the licence shown) */
static void gd_again(void) { if (!strcmp(set_page(), "disp")) { KEEP = 1; set_show_keep("disp"); } }
static void gd_say(const char *t) { g_free(GDL); GDL = g_strdup(t); set_note("gd say %s", t); }
static void gd_lines(const char *log)   /* (gdLines) */
{
	GString *b = g_string_new(NULL); char **L = g_strsplit(log, "\n", -1);
	for (int i = 0; L[i]; i++) { char *l = L[i], *n = NULL, *e; if (g_str_has_prefix(l, "step ") && strlen(l) > 9) { n = g_strndup(l + 5, 3); l += 9; } else if (g_str_has_prefix(l, "done: ")) l += 6; else if (g_str_has_prefix(l, "error: ")) l += 7; else if (g_str_has_prefix(l, "offline: ")) l += 9; else continue;
		if (g_str_has_suffix(l, " bytes)") && (e = strrchr(l, '('))) e[-1] = 0; *l = g_ascii_toupper(*l); g_string_append_printf(b, "%s%s%s%s.", b->len ? "\n" : "", n ? n : "", n ? "  " : "", l); g_free(n); }
	g_strfreev(L); if (g_strcmp0(b->str, GDL)) gd_say(b->str); g_string_free(b, TRUE);
}
static gboolean gd_tick(gpointer d)
{
	(void)d; RuiJ *j = rui_get("/api/job"); if (!j) return G_SOURCE_CONTINUE; gd_lines(set_jstr(j, "log", "")); int run = rui_jbool(j, "running"); rui_jfree(j);
	if (GDO && GDL) p_text_set(GDO, GDL); if (run) return G_SOURCE_CONTINUE; GDRUN = 0; gd_again(); return G_SOURCE_REMOVE;
}
static void gd_follow(void) { GDRUN = 1; g_timeout_add(700, gd_tick, NULL); }
static void gd_cred(const char *n, const char *p, void *d)   /* (D: the choice; NULL: the download) */
{
	const char *to = d; if (!n) { gd_again(); return; } char *a = set_jesc(n), *q = set_jesc(p), *b = g_strdup_printf("{\"n\":\"%s\",\"p\":\"%s\"}", a, q), *out = NULL;
	int c = !to ? rui_http("POST", "/api/gpu/driver/install", b, strlen(b), &out, NULL) : *to == 'n' ? rui_http("POST", "/api/gpu/driver/set?to=nvidia", b, strlen(b), &out, NULL) : rui_http("POST", "/api/gpu/driver/set?to=open", b, strlen(b), &out, NULL);
	explicit_bzero(q, strlen(q)); explicit_bzero(b, strlen(b)); g_free(a); g_free(q); g_free(b); set_note("POST gd %s %d", to ? to : "install", c);
	RuiJ *j = out ? rui_jparse(out) : NULL; const char *er = c == 200 ? NULL : j && rui_jstr(j, "error") ? rui_jstr(j, "error") : "rudolfd did not answer";
	if (to) { set_notify("Graphics driver", er ? er : *to == 'n' ? "NVIDIA's driver is used from the next start." : "The open driver is used from the next start.", er != NULL); if (!er) g_clear_pointer(&GDL, g_free); } else { gd_say(er ? er : ""); if (!er) gd_follow(); }
	rui_jfree(j); free(out); gd_again();
}
static void on_gdsel(const char *v, void *d) { (void)d; int nv = *v == 'n'; rui_elevate_cred(SW, nv ? "Use NVIDIA's graphics driver from the next start" : "Use the open graphics driver from the next start", gd_cred, nv ? "nvidia" : "open"); set_note("ask gd %s", v); }
static void on_gdi(GtkButton *b, gpointer d) { (void)b; (void)d; rui_elevate_cred(SW, "Download NVIDIA's graphics driver and use it from the next start", gd_cred, NULL); set_note("ask gd install"); }
static void gd_boot(int i, void *d) { (void)d; if (i == 1) { int c = rui_http("POST", "/api/power?action=reboot", "", 0, NULL, NULL); set_note("POST reboot %d", c); } }
static void on_gdr(GtkButton *b, gpointer d) { (void)b; (void)d; static const char *const B[2] = { "Later", "Restart now" }; rui_confirm(SW, "Restart now", "Restart Rudolf OS now? Save your work first.", B, 2, 1, gd_boot, NULL); set_note("ask restart"); }
static void on_gdt(GtkButton *b, gpointer d) { (void)b; (void)d; GDLIC = !GDLIC; gd_again(); }
static void sec_gpudrv(void)
{
	RuiJ *s = rui_get("/api/gpu/driver"); const char *card = s ? rui_jstr(s, "card") : NULL; if (!card || !*card) { rui_jfree(s); return; }
	RuiJ *X = rui_jprop(s, "extension"), *O = rui_jprop(s, "offer"), *fb = rui_jprop(s, "fellBack"); const char *inst = rui_jstr(O, "installed"), *ch = set_jstr(s, "choice", "open"), *use = set_jstr(s, "inUse", "open"), *nm = set_jstr(s, "name", ""), *ver = set_jstr(s, "version", ""), *st = set_jstr(X, "state", "");
	int here = rui_jbool(X, "installed"), there = here || (inst && *inst), can = rui_jbool(s, "offered"), nv = !strcmp(ch, "nvidia"), other = strcmp(ch, use) != 0, steam = rui_jbool(s, "steam");
	if (can && !GDRUN) { RuiJ *j = rui_get("/api/job"); if (j && rui_jbool(j, "running") && !strcmp(set_jstr(j, "name", ""), "nvidia-driver")) { gd_lines(set_jstr(j, "log", "")); gd_follow(); } rui_jfree(j); }
	p_h4("Graphics driver"); Cell *c = p_r2("NVIDIA card"); static const char *const V[2] = { "open", "nvidia" }; const char *L[2] = { steam && can ? "Open (NVK): nouveau and Mesa" : "Open (NVK): nouveau and Mesa (recommended)", "NVIDIA's driver" };
	GtkWidget *w = s_select(V, L, 2, nv ? "nvidia" : "open", on_gdsel, NULL); p_label_named("gdsel", w); gtk_widget_set_sensitive(w, !GDRUN && ((can && there) || nv)); c_add(c, w, 0, 0, 0);
	char *t = g_strdup_printf("%s: now using %s%s%s.%s%s%s", *nm ? nm : card, !strcmp(use, "nvidia") ? "NVIDIA's driver" : "the open driver (NVK)", !strcmp(use, "nvidia") && *ver ? " " : "", !strcmp(use, "nvidia") ? ver : "", other ? " At the next start: " : "", !other ? "" : nv ? "NVIDIA's driver" : "the open driver", other ? "." : ""); c_msg(c, t, 2); set_note("gd %s", t); g_free(t); t = NULL;
	if (fb && rui_jstr(fb, "why")) { GDateTime *a = g_date_time_new_from_iso8601(set_jstr(fb, "at", ""), NULL), *lo = a ? g_date_time_to_local(a) : NULL; char *at = lo ? g_date_time_format(lo, "%-m/%-d/%Y, %-I:%M:%S %p") : g_strdup("?"); t = g_strdup_printf("Switched back to the open driver on %s: %s.", at, rui_jstr(fb, "why")); g_free(at); if (lo) g_date_time_unref(lo); if (a) g_date_time_unref(a); }
	else if (!can) t = g_strdup_printf("NVIDIA's driver is not offered here: %s.", set_jstr(s, "why", "")); else if (here && *st && strcmp(st, "in-use") && strcmp(st, "next")) t = g_strdup_printf("The NVIDIA driver extension is not in use (%s).", st);
	else if (steam && !nv && strcmp(use, "nvidia")) t = g_strdup("Steam is installed. If games look wrong, run slowly or do not start, try NVIDIA's driver.");
	if (t) { c_msg(c, t, 2); set_note("gd %s", t); } g_free(t);
	const char *B[3]; GCallback C[3]; int n = 0; char get[80]; double mb = rui_jnum(O, "size", 0) / 1048576; if (mb > 0) snprintf(get, sizeof get, "Get NVIDIA's driver (%.0f MB) and use it", mb); else snprintf(get, sizeof get, "Get NVIDIA's driver and use it");
	if (can && !there) { B[n] = GDRUN ? "Working…" : get; C[n++] = G_CALLBACK(on_gdi); } if (other && (there || !nv) && !GDRUN) { B[n] = "Restart now"; C[n++] = G_CALLBACK(on_gdr); } if (here) { B[n] = "NVIDIA's licence"; C[n++] = G_CALLBACK(on_gdt); }
	if (n) { GtkWidget *b = c_buttons(c, B, n, C, NULL); p_label_named("gdb", b); if (GDRUN && !there) gtk_widget_set_sensitive(b, FALSE); }
	GDO = NULL; if (GDRUN || (GDL && *GDL)) { GDO = c_msg(c, GDL && *GDL ? GDL : " ", 2); g_object_add_weak_pointer(G_OBJECT(GDO), (gpointer *)&GDO); }
	if (here && GDLIC) { char *o = NULL; int k = rui_http("GET", "/api/gpu/driver/licence", NULL, 0, &o, NULL); c_msg(c, k == 200 && o ? o : "The licence could not be read.", 2); free(o); }
	c_msg(c, "Changes take effect when Rudolf OS restarts. If NVIDIA's driver cannot be used, Rudolf OS goes back to the open driver by itself and says so. Recovery mode always uses the open driver. NVIDIA's driver comes with NVIDIA's own licence: Rudolf OS passes its files on unmodified, as its section 1.d allows, and it may be used only on GeForce and Titan cards (its 2.8).", 2); rui_jfree(s);
}

/* ================================================================== Displays (mon61.js monUi): up to three monitors as rudolfd's screen gives
   them (rudolf-display's list, "monitors": {key, monitors}), put in the page's order (monNorm: the main one first, then from the left, each
   showing a workspace of its own); their picture (each 1/40 of its size, the main one's border in the accent colour, its workspace in it),
   a row each (its name and size, the workspace it shows, Make main or ◀ Left, which keep the new order at once), and Keep this
   arrangement (screen/arrange?set=NAME=WS,...: screenctl arrange, kept for this set of monitors) */
typedef struct { char name[44]; double x, y, w, h; int ws, main; } Mon;
static Mon MN[3]; static int NM, MKEEP; static GtkWidget *MSEL[3], *MMSG;
static int mon_cmp(const void *a, const void *b) { const Mon *p = a, *q = b; return p->x != q->x ? (p->x > q->x) - (p->x < q->x) : (p->y > q->y) - (p->y < q->y); }
static void mon_read(void)
{
	RuiJ *ms = rui_jprop(rui_jprop(SCR, "monitors"), "monitors"); NM = 0;
	for (int i = 0; rui_jtype(ms) == 4 && i < rui_jlen(ms) && NM < 3; i++) { RuiJ *m = rui_jat(ms, i); Mon *o = &MN[NM]; o->w = rui_jnum(m, "w", 0); o->h = rui_jnum(m, "h", 0); if (!(o->w > 0 && o->h > 0)) continue;
		const char *n = rui_jstr(m, "name"); snprintf(o->name, sizeof o->name, "%.40s", n && *n ? n : "monitor"); o->x = rui_jnum(m, "x", 0); o->y = rui_jnum(m, "y", 0); o->ws = (int)rui_jnum(m, "ws", 0); o->main = rui_jbool(m, "main"); NM++; }
	qsort(MN, NM, sizeof MN[0], mon_cmp); int mi = 0; for (int i = 0; i < NM; i++) if (MN[i].main) { mi = i; break; }
	if (mi) { Mon t = MN[mi]; memmove(MN + 1, MN, mi * sizeof MN[0]); MN[0] = t; }
	int used = 0; for (int i = 0; i < NM; i++) { if (MN[i].ws < 1 || MN[i].ws > 3 || used >> MN[i].ws & 1) MN[i].ws = 0; else used |= 1 << MN[i].ws; }
	for (int i = 0; i < NM; i++) if (!MN[i].ws) for (int k = 1; k <= 3; k++) if (!(used >> k & 1)) { MN[i].ws = k; used |= 1 << k; break; }
	for (int i = 0; i < NM; i++) MN[i].main = !i;
}
static gboolean mpic_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)d; double z = s_z(), H = gtk_widget_get_allocated_height(w) / z, x = 0; cairo_scale(cr, z, z);
	for (int i = 0; i < NM; i++) { double mw = round(MN[i].w / 40) + 4, mh = round(MN[i].h / 40) + 4, y = H - mh;   /* (its size inside its 2 px border) */ char t[4]; snprintf(t, sizeof t, "%d", MN[i].ws);
		s_col(cr, i ? "bd" : "ac", 1); cairo_set_line_width(cr, 2); s_rrect(cr, x + 1, y + 1, mw - 2, mh - 2, 3); cairo_stroke(cr);
		double tw; s_lines(t, 13, 600, 0, &tw); s_col(cr, "fg", 1); s_text(cr, t, x + (mw - tw) / 2, y + (mh - s_lh(13, 600)) / 2, 13, 600, 0, 0); x += mw + 6; }
	return TRUE;
}
static double mpic_lay(void *d, double x, double y, double w) { (void)w; double W = -6, H = 0; for (int i = 0; i < NM; i++) { W += round(MN[i].w / 40) + 10; H = fmax(H, round(MN[i].h / 40) + 4); } p_place(d, x, y, W, H); return H; }
static double mkeep_lay(void *d, double x, double y, double w)
{
	GtkWidget **b = d; double bw = p_nat_w(b[0]), bh = p_nat_h(b[0]); p_place(b[0], x, y, bw, bh);
	p_place(b[1], x + bw + wordw("a a") - wordw("aa"), y + (bh - s_lh(13, 400)) / 2, fmax(1, w - bw - 8), s_lh(13, 400)); return bh;
}
static gboolean mmsg_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; const char *t = g_object_get_data(G_OBJECT(w), "t"); if (t) { s_col(cr, "msg", 1); s_text(cr, t, 0, 0, 13, 400, 0, 0); } return TRUE; }
static void mmsg(const char *t) { if (!MMSG) return; g_object_set_data_full(G_OBJECT(MMSG), "t", g_strdup(rui_tr(t)), g_free); gtk_widget_queue_draw(MMSG); set_note("dmonm %s", t); }
static gboolean mon_again(gpointer d) { MKEEP = !d; KEEP = 1; set_show_keep("disp"); return G_SOURCE_REMOVE; }
/* (monSave: the order and workspaces kept; the page's list read again 1.5 s later after Keep, drawn again as it was after Make main or ◀ Left) */
static void mon_save(const Mon *L, int again)
{
	GString *s = g_string_new(NULL); for (int i = 0; i < NM; i++) g_string_append_printf(s, "%s%s=%d", i ? "," : "", L[i].name, L[i].ws);
	char *e = g_uri_escape_string(s->str, NULL, FALSE), *p = g_strdup_printf("/api/screen/arrange?set=%s", e), er[200] = ""; int c = rui_post(p, NULL, er, sizeof er); set_note("POST %s %d", p + 5, c);
	if (c == 200) { mmsg("Kept for these displays."); g_timeout_add(1500, mon_again, GINT_TO_POINTER(again)); } else mmsg(*er ? er : "rudolfd did not answer");
	g_free(e); g_free(p); g_string_free(s, TRUE);
}
static void mon_cur(Mon *L) { for (int i = 0; i < NM; i++) { L[i] = MN[i]; L[i].ws = atoi(s_select_get(MSEL[i])); } }
static void on_msel(const char *v, void *d)
{
	int i = GPOINTER_TO_INT(d), n = atoi(v); for (int j = 0; j < NM; j++) if (j != i && atoi(s_select_get(MSEL[j])) == n) { char b[4]; snprintf(b, sizeof b, "%d", MN[i].ws); s_select_set(MSEL[j], b); }
	for (int j = 0; j < NM; j++) MN[j].ws = atoi(s_select_get(MSEL[j])); set_note("dmon %d %d %d", MN[0].ws, NM > 1 ? MN[1].ws : 0, NM > 2 ? MN[2].ws : 0);
}
static void on_mleft(GtkButton *b, gpointer d) { (void)b; int i = GPOINTER_TO_INT(d); Mon L[3]; mon_cur(L); Mon t = L[i - 1]; L[i - 1] = L[i]; L[i] = t; mon_save(L, 0); }
static void on_mkeep(GtkButton *b, gpointer d) { (void)b; (void)d; Mon L[3]; mon_cur(L); mon_save(L, 1); }
static void sec_displays(void)
{
	p_h4("Displays"); if (!MKEEP) mon_read(); MKEEP = 0; char *t; MMSG = NULL;
	if (NM < 2) { char sz[40] = ""; if (NM == 1) snprintf(sz, sizeof sz, " (%g×%g)", MN[0].w, MN[0].h);
		t = g_strdup_printf("One display%s. Plug in another monitor (up to three) and each shows one of the three workspaces, with its own wallpaper and taskbar.", sz); }
	else t = g_strdup_printf("%d displays, side by side from the left. The main display has the tray, the desktop’s icons and the Start menu; each display shows one of the three workspaces. Kept for this set of displays.", NM);
	GtkWidget *m = p_msg(t, 2); p_label_named("dmons", m); g_free(t); if (NM < 2) return;
	GtkWidget *a = gtk_drawing_area_new(); g_signal_connect(a, "draw", G_CALLBACK(mpic_draw), NULL); p_put(a); p_label_named("dmonpic", a); p_custom(mpic_lay, a, 8, 8);
	static const char *const V[3] = { "1", "2", "3" }, *const WL[3] = { "Workspace 1", "Workspace 2", "Workspace 3" };
	for (int i = 0; i < NM; i++) { char l[40], v[4], nm[12]; snprintf(l, sizeof l, "%s %d%s", rui_tr("Display"), i + 1, i ? "" : rui_tr(" (main)")); Cell *c = p_r2(l);
		c_dy(c_text(c, MN[i].name, 700), 5); snprintf(l, sizeof l, " · %g×%g · ", MN[i].w, MN[i].h); c_dy(c_text(c, l, 400), 5); snprintf(v, sizeof v, "%d", MN[i].ws);
		MSEL[i] = s_select(V, WL, 3, v, on_msel, GINT_TO_POINTER(i)); c_add(c, MSEL[i], 0, 0, 0); snprintf(nm, sizeof nm, "dmon%d", i); p_label_named(nm, MSEL[i]);
		GtkWidget *b = rui_button(i == 1 ? "Make main" : "◀ Left", 0); gtk_widget_set_tooltip_text(b, rui_tr(i == 1 ? "Make this the main display" : "Move to the left")); gtk_widget_set_sensitive(b, i > 0);
		g_signal_connect(b, "clicked", G_CALLBACK(on_mleft), GINT_TO_POINTER(i)); c_add(c, b, wordw("a a") - wordw("aa"), 0, 0); snprintf(nm, sizeof nm, "dmonl%d", i); p_label_named(nm, b); if (i < NM - 1) p_r2_more(c); }
	static GtkWidget *B[2]; B[0] = rui_button("Keep this arrangement", 1); g_signal_connect(B[0], "clicked", G_CALLBACK(on_mkeep), NULL); p_put(B[0]); p_label_named("dmonsave", B[0]);
	B[1] = MMSG = gtk_drawing_area_new(); g_signal_connect(MMSG, "draw", G_CALLBACK(mmsg_draw), NULL); g_signal_connect(MMSG, "destroy", G_CALLBACK(gtk_widget_destroyed), &MMSG); p_put(MMSG); p_custom(mkeep_lay, B, 0, 0);
}

/* ================================================================== the footer */
static void act(int what)
{
	if (what == 0) commit(0);
	else if (what == 1) { for (int i = 0; i < NK; i++) if (mine(i)) { g_free(W_[i]); W_[i] = C_[i] ? g_strdup(C_[i]) : NULL; } KEEP = 1; prev_end(); set_show(set_page()); p_footer_note("Changes reverted."); }   /* (the saved background again, before the page is drawn with it) */
	else { for (int i = 0; i < NK; i++) if (mine(i)) { g_free(W_[i]); W_[i] = g_strdup(DKEYS[i][1]); } comp_row_reset(); commit(1); KEEP = 1; set_show(set_page()); }
}
static GtkWidget *DMI;
static GtkWidget *ISV;
static void on_is(double v, void *d) { (void)d; char b[16]; snprintf(b, sizeof b, "%g", v); set("is", g_strdup(b)); char t[16]; snprintf(t, sizeof t, "%g%%", v); if (ISV) p_text_set(ISV, t); }

/* the pages: Settings › Display Properties (the screen: its scaling, rotation and modes, the graphics card, the screen saver's start, tablet
   mode, the displays), and since 1.6.4 (docs/plan-1.6.4.md Part 22) Personalize's pages of its look, each built by the same rows' code */
static void begin(void) { if (!KEEP) load(); KEEP = 0; }
static const char *const PSLK[] = { "bg", "lock", "text", "tb", "title", "colors", "night", "ssv" };
static const char *const PSLN[] = { "Background is in Personalize", "The lock and sign-in screen’s look is in Personalize", "Text and icons are in Personalize", "Taskbar is in Personalize",
	"Title bars are in Personalize", "Colours and theme are in Personalize", "Night light is in Personalize", "The screen saver’s look is in Personalize" };
void page_disp(void)
{
	begin(); p_h3("Display Properties");
	sec_screen(); comp_row(); sec_graphics(); sec_gpudrv(); sec_saver(); sec_tablet(); sec_displays();
	p_pslinks(PSLK, PSLN, (int)G_N_ELEMENTS(PSLK));
	p_footer(dirty, act);
}
void page_ps_bg(void)
{
	begin(); if (TH) g_ptr_array_unref(TH); TH = g_ptr_array_new(); int light = light_now();
	p_h3("Background");
	th_new("", "None", light); for (int o = 1; o <= (int)G_N_ELEMENTS(DYNS); o++) for (guint i = 0; i < G_N_ELEMENTS(DYNS); i++) if (DYNS[i].live == o) th_new(DYNS[i].k, DYNS[i].n, light);
	for (guint i = 0; i < G_N_ELEMENTS(DYNS); i++) if (!DYNS[i].live) th_new(DYNS[i].k, DYNS[i].n, light);
	row("Dynamic Backgrounds", grid_lay, GINT_TO_POINTER(0), 10);
	row("Static Backgrounds", grid_lay, GINT_TO_POINTER(1), 10);
	{ Cell *c = p_r2("Appearance"); c_add(c, dsel("dm", "dm"), 0, 0, 0); DMI = c_msg_m(c, "Choose a dynamic or static background to use it in light or dark mode.", 3, 6, 0);   /* (.dmi: 12 px; its colour #4b5563 to be matched) */ p_r2_more(c); }
	rows_ext();
	{ Cell *c = p_r2("Background style"); c_add(c, dsel("bs", "bs"), 0, 0, 1); p_r2_more(c); }
	row_pic();
	{ Cell *c = p_r2("Color 1 / Color 2"); c_add(c, colour("b1", 50), 0, 0, 0); c_add(c, colour("b2", 50), 4.1, 0, 0); }
	p_footer(dirty, act);
}
void page_ps_lock(void) { begin(); p_h3("Lock and sign-in screen"); rows_lock(); }   /* (for everyone on the computer, kept at once: lock58.js) */
void page_ps_text(void)
{
	begin(); p_h3("Text and icons");
	{ Cell *c = p_r2("Font"); c_add(c, dsel("ff", "ff"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Font size"); c_add(c, dsel("fs", "fs"), 0, 0, 1); p_r2_more(c); }
	{ Cell *c = p_r2("Window text color"); c_add(c, colour("tx", 52), 0, 0, 0); p_r2_more(c); }
	{ Cell *c = p_r2("Icon text color"); c_add(c, colour("ic", 52), 0, 0, 0); p_r2_more(c); }
	{ Cell *c = p_r2("Icon size"); GtkWidget *r = s_range(100, 200, 5, gn("is"), on_is, NULL); gtk_widget_set_size_request(r, (int)lround(129 * s_z()), (int)lround(16 * s_z())); c_add(c, r, 2, 2, 0); p_label_named("is", r);
		char t[16]; snprintf(t, sizeof t, "%g%%", gn("is")); ISV = c_text(c, t, 400); c_gap(ISV, 2 + wordw("a a") - wordw("aa")); c_dy(ISV, 6); }
	sec_icons();
	p_footer(dirty, act);
}
void page_ps_tb(void) { begin(); p_h3("Taskbar"); sec_taskbar(); p_footer(dirty, act); }
void page_ps_title(void) { begin(); p_h3("Title bars"); sec_titlebars(); p_footer(dirty, act); }
void page_ps_colors(void) { begin(); p_h3("Colours and theme"); sec_colours(); p_footer(dirty, act); }
void page_ps_night(void) { begin(); p_h3("Night light"); sec_night(); p_footer(dirty, act); }
void page_ps_ssv(void) { begin(); p_h3("Screen saver"); sec_ssv(); }   /* (for everyone on the computer, kept at once: saver31.js) */
