/*
 * rudolf-settings: Devices (devices26.js devPanel, with tb54.js's Thunderbolt and USB4, usbprint60.js's printers, printq61.js's print
 * queue and scan62.js's scanners). 1.6.3, docs/plan-1.6.3.md Part 3 (PR 7). As the page: rudolfd's devices, devices/unsupported, tb,
 * print/usb and print/jobs drawn as the page's tables (.dvt: CSS's automatic table layout, 1px cells, the icon, the name in bold and
 * what it is under it, the buttons at the right); Open (the drive in File Explorer, as devOpenDrive), ⏏ Eject (eject?dev=), Settings
 * (Mouse and touchpad), Thunderbolt's Allow and Forget (tb/allow, tb/forget, the administrator's prompt), a document's Cancel
 * (print/cancel), System extensions…, 📠 Open Scan, Refresh. DEV_ICON, DEV_BUS and PQ_STATE read from the page at build time.
 * GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "settings.h"
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-const-variable"
#pragma GCC diagnostic ignored "-Wunused-variable"
#include "settings-gen.h"
#pragma GCC diagnostic pop

static char *fmt_b(double b)
{
	if (b < 0) return g_strdup(""); if (b < 1024) return g_strdup_printf("%.0f B", b); if (b < 1048576) return g_strdup_printf("%.1f KB", b / 1024);
	if (b < 1073741824) return g_strdup_printf("%.2f MB", b / 1048576); return g_strdup_printf("%.1f GB", b / 1073741824);
}
static const char *dev_icon(const char *k, const char *dflt) { for (guint i = 0; i < G_N_ELEMENTS(DEVICON); i++) if (!strcmp(DEVICON[i][0], k)) return DEVICON[i][1]; return dflt; }
static int post(const char *path, char *msg, size_t n) { char *out = NULL; int c = rui_http("POST", path, NULL, 0, &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; if (msg) snprintf(msg, n, "%s", set_jstr(j, c == 200 ? "message" : "error", c ? "" : "rudolfd did not answer")); set_note("POST %s %d", path, c); rui_jfree(j); g_free(out); return c; }

/* ================================================================== a .dvt table */
typedef struct { char *icon, *name, *small, *warn; int warn_all, plain; GtkWidget *b[2]; int nb; } DRow;
typedef struct { GtkWidget *a; GPtrArray *rows; int fixed; double cw[3], rh; } DTab;   /* (rh: a row's height, 32 unless set: AutoPlay's rows are a select's height, 27, as the page's)*/
static void drow_free(gpointer p) { DRow *r = p; g_free(r->icon); g_free(r->name); g_free(r->small); g_free(r->warn); g_free(r); }
static double tw(const char *t, double px, int wt) { double w = 0; s_lines(t ? t : "", px, wt, 0, &w); return w; }
static double sp_w(void) { double sp, a1; s_lines("a a", 13, 400, 0, &sp); s_lines("aa", 13, 400, 0, &a1); return sp - a1; }
static void dtab_cols(DTab *t, double W)
{
	/* (the icon's column its own width (28px when the page says so); the extra room shared by the others as their widest contents) */
	double m0 = t->fixed ? 30 : 0, m1 = 2, m2 = 2;
	for (guint i = 0; i < t->rows->len; i++) { DRow *r = g_ptr_array_index(t->rows, i); if (!t->fixed) m0 = MAX(m0, tw(r->icon, 13, 400) + 2);
		char *s = g_strdup_printf("%s%s", r->small, r->warn ? r->warn : ""); m1 = MAX(m1, MAX(tw(r->name, 13, 700), tw(s, 10.8333, 400)) + 2); g_free(s);
		double bw = 0; for (int k = 0; k < r->nb; k++) bw += (k ? sp_w() : 0) + p_nat_w(r->b[k]); m2 = MAX(m2, bw + 2); }
	double ex = W - m0 - m1 - m2; t->cw[0] = m0; t->cw[1] = m1 + (ex > 0 ? ex * m1 / (m1 + m2) : 0); t->cw[2] = m2 + (ex > 0 ? ex * m2 / (m1 + m2) : 0);
}
static double dtab_lay(void *d, double x, double y, double w)
{
	DTab *t = d; dtab_cols(t, w); double RH = t->rh > 0 ? t->rh : 32, h = t->rows->len * RH;
	for (guint i = 0; i < t->rows->len; i++) { DRow *r = g_ptr_array_index(t->rows, i); double bx = x + w - 1;
		for (int k = r->nb; k-- > 0;) { double bw = p_nat_w(r->b[k]); bx -= bw; p_place(r->b[k], bx, y + i * RH + (RH - p_nat_h(r->b[k])) / 2, 0, 0); bx -= sp_w(); } }
	p_place(t->a, x, y, w, MAX(1, h)); return h;
}
static gboolean dtab_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	DTab *t = d; double z = s_z(), W = gtk_widget_get_allocated_width(w) / z; dtab_cols(t, W);
	double RH = t->rh > 0 ? t->rh : 32;
	for (guint i = 0; i < t->rows->len; i++) { DRow *r = g_ptr_array_index(t->rows, i); double y = i * RH;
		s_col(cr, "fg", 1); s_text(cr, r->icon, 1, y + (RH - 15) / 2, 13, 400, 0, 15);
		double x1 = t->cw[0] + 1; if (r->plain) { s_text(cr, r->name, x1, y + (RH - 15) / 2, 13, 400, 0, 15); continue; } s_text(cr, r->name, x1, y + 1, 13, 700, 0, 15);
		double sy = y + 1 + 15 + (15 - s_lh(10.8333, 400)) / 2 + .5;
		if (r->warn_all) cairo_set_source_rgb(cr, 0xb4 / 255.0, 0x53 / 255.0, 0x09 / 255.0); else s_col(cr, "fg", 1);
		s_text(cr, r->small, x1, sy, 10.8333, 400, 0, s_lh(10.8333, 400));
		if (r->warn) { cairo_set_source_rgb(cr, 0xb4 / 255.0, 0x53 / 255.0, 0x09 / 255.0); s_text(cr, r->warn, x1 + tw(r->small, 10.8333, 400), sy, 10.8333, 400, 0, s_lh(10.8333, 400)); } }
	return TRUE;
}
static DTab *dtab(int fixed)
{
	DTab *t = g_new0(DTab, 1); t->fixed = fixed; t->rows = g_ptr_array_new_with_free_func(drow_free); t->a = gtk_drawing_area_new(); g_object_set_data_full(G_OBJECT(t->a), "dtab", t, NULL);
	g_signal_connect(t->a, "draw", G_CALLBACK(dtab_draw), t); p_put(t->a); return t;
}
static DRow *drow(DTab *t, const char *icon, const char *name, const char *small) { DRow *r = g_new0(DRow, 1); r->icon = g_strdup(icon); r->name = g_strdup(name); r->small = g_strdup(small); g_ptr_array_add(t->rows, r); return r; }
static GtkWidget *dbtn(DRow *r, const char *l, GCallback cb, const char *data, const char *name)
{
	GtkWidget *b = rui_button(l, 0); g_object_set_data_full(G_OBJECT(b), "d", g_strdup(data ? data : ""), g_free); g_signal_connect(b, "clicked", cb, g_object_get_data(G_OBJECT(b), "d")); p_put(b); if (name) p_label_named(name, b); r->b[r->nb++] = b; return b;
}
static void dtab_done(DTab *t) { p_custom(dtab_lay, t, 0, 0); }
/* (<h4 style='margin:12px 0 4px'>: 13px bold, not .sh4's capitals) */
static double h4_lay(void *d, double x, double y, double w) { p_place(d, x, y, w, 15); return 15; }
static gboolean h4_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; const char *t = g_object_get_data(G_OBJECT(w), "t"); s_col(cr, "fg", 1); s_text(cr, t, 0, 0, 13, 700, 0, 15); return TRUE; }
static void h4(const char *t) { GtkWidget *a = gtk_drawing_area_new(); g_object_set_data_full(G_OBJECT(a), "t", g_strdup(rui_tr(t)), g_free); g_signal_connect(a, "draw", G_CALLBACK(h4_draw), NULL); p_put(a); p_custom(h4_lay, a, 12, 4); p_custom_find(rui_tr(t), 1); }

/* ================================================================== AutoPlay (1.6.4 Part 18, item 3; discau164.js discAutoSec): what
   happens when a disc goes in, per kind of disc: Ask me (the default), the fitting app, or Do nothing; kept with the account in
   its settings' "autoplay" (only the kinds not left on Ask me), as the page's discAutoSet keeps them */
static const char *const DAK[6][3] = { { "dvd-video", "A DVD-Video disc", "💿" }, { "audio", "An audio CD", "🎵" }, { "pictures", "A disc of pictures", "🖼️" },
	{ "music", "A disc of music", "🎵" }, { "videos", "A disc of videos", "🎬" }, { "data", "A data disc", "💾" } };
static const char *dak_word(const char *k) { return !strcmp(k, "dvd-video") ? "DVD-Video" : !strcmp(k, "audio") ? "audio CD" : !strcmp(k, "data") ? "data disc" : k; }
static void dak_on(const char *v, void *d)
{
	const char *kind = d; RuiJ *st = set_stored(), *ap = rui_jprop(st, "autoplay"); GString *j = g_string_new("{"); int n = 0;
	for (int i = 0; i < 6; i++) { const char *k = DAK[i][0], *cur = !strcmp(k, kind) ? v : set_jstr(ap, k, "ask");
		if (!cur || !*cur || !strcmp(cur, "ask")) continue; char *e = set_jesc(cur); g_string_append_printf(j, "%s\"%s\":\"%s\"", n++ ? "," : "", k, e); g_free(e); }
	g_string_append_c(j, '}'); rui_jfree(st);
	const char *K[1] = { "autoplay" }, *V[1] = { j->str }; set_store(K, V, 1); set_note("autoplay %s %s", kind, v); g_string_free(j, TRUE);
	set_notify("AutoPlay", !strcmp(v, "ask") ? "A disc of this kind is offered a choice each time." : !strcmp(v, "nothing") ? "Nothing is offered when this kind of disc goes in." : "The app opens by itself when this kind of disc goes in.", 0);
}
static double dak_zero(void *d, double x, double y, double w) { (void)d; (void)x; (void)y; (void)w; return 0; }
static void autoplay_section(void)
{
	h4("AutoPlay"); p_msg_m("What happens when a disc goes in. “Ask me” shows a prompt each time, with an “Always do this” box; the choice is kept with this account.", 0, 0, 4);
	RuiJ *st = set_stored(), *ap = rui_jprop(st, "autoplay"); DTab *t = dtab(1); t->rh = 27;
	for (int i = 0; i < 6; i++) { const char *k = DAK[i][0]; DRow *r = drow(t, DAK[i][2], DAK[i][1], ""); r->plain = 1;
		const char *v[4], *l[4]; char *open; int n = 0; v[n] = "ask"; l[n++] = "Ask me";
		if (!strcmp(k, "dvd-video")) { v[n] = "play"; l[n++] = "Play the DVD"; } else if (!strcmp(k, "audio")) { v[n] = "play"; l[n++] = "Play the CD"; }
		open = !strcmp(k, "data") ? g_strdup("Open the disc in File Explorer") : g_strdup_printf("Open the %s in File Explorer", dak_word(k)); v[n] = "open"; l[n++] = open;
		v[n] = "nothing"; l[n++] = "Do nothing";
		GtkWidget *s = s_select(v, l, n, set_jstr(ap, k, "ask"), dak_on, (void *)k); s_select_width(s, 0); g_free(open); p_put(s);
		char nm[24]; snprintf(nm, sizeof nm, "dak-%s", k); p_label_named(nm, s); r->b[r->nb++] = s; }
	dtab_done(t); rui_jfree(st);
	for (int i = 0; i < 6; i++) { p_custom(dak_zero, NULL, 0, 0); p_custom_find(DAK[i][1], 0); }   /* (each row found by Search in Settings, under AutoPlay, as the page's) */
}

/* ================================================================== the actions */
static void redraw(void) { set_show_keep("devs"); }
static RuiJ *DEV;
static void on_open(GtkButton *b, gpointer d)
{
	(void)b; RuiJ *dr = rui_jprop(DEV, "drives"); for (int i = 0; i < rui_jlen(dr); i++) { RuiJ *v = rui_jat(dr, i); if (strcmp(set_jstr(v, "dev", ""), d)) continue;
		char a[64]; snprintf(a, sizeof a, "open explorer-drive %s", (char *)d); rui_shell(SW, a); set_note("%s", a); }
}
static gboolean later(gpointer d) { (void)d; redraw(); return G_SOURCE_REMOVE; }
static void on_eject(GtkButton *b, gpointer d) { gtk_widget_set_sensitive(GTK_WIDGET(b), FALSE); char p[64], m[300]; snprintf(p, sizeof p, "/api/eject?dev=%s", (char *)d); if (post(p, m, sizeof m) == 200) g_timeout_add(800, later, NULL); else { gtk_widget_set_sensitive(GTK_WIDGET(b), TRUE); set_notify("Eject", m, 1); } }
static void on_mouse(GtkButton *b, gpointer d) { (void)b; (void)d; rui_shell(SW, "open personalize ptr"); set_note("open personalize ptr"); }   /* (1.6.4 Part 22: the mouse and the touchpad are Personalize's, as devices26.js's) */
static void on_ext(GtkButton *b, gpointer d) { (void)b; (void)d; set_show("upd"); }
static void on_scan(GtkButton *b, gpointer d) { (void)b; (void)d; rui_shell(SW, "open scan"); set_note("open scan"); }
static void on_refresh(GtkButton *b, gpointer d) { (void)b; (void)d; redraw(); }
static void on_cancel(GtkButton *b, gpointer d)
{
	gtk_widget_set_sensitive(GTK_WIDGET(b), FALSE); char *e = g_uri_escape_string(d, NULL, FALSE), *p = g_strdup_printf("/api/print/cancel?id=%s", e), m[300];
	if (post(p, m, sizeof m) != 200) set_notify("Print queue", m, 0); g_free(e); g_free(p); redraw();
}
/* (Thunderbolt: Allow, the administrator's; Forget) */
static void tb_allow_go(int ok, void *d) { if (ok) { char *e = g_uri_escape_string(d, NULL, FALSE), *p = g_strdup_printf("/api/tb/allow?id=%s", e), m[300]; if (post(p, m, sizeof m) != 200) set_notify("Thunderbolt", m, 1); g_free(e); g_free(p); } g_free(d); redraw(); }
static void on_tballow(GtkButton *b, gpointer d) { const char *nm = g_object_get_data(G_OBJECT(b), "nm"); char *w = g_strdup_printf("Allow the Thunderbolt device %s", nm ? nm : ""); rui_elevate(SW, w, tb_allow_go, g_strdup(d)); g_free(w); set_note("ask tb allow"); }
static void on_tbforget(GtkButton *b, gpointer d) { (void)b; char *e = g_uri_escape_string(d, NULL, FALSE), *p = g_strdup_printf("/api/tb/forget?uid=%s", e), m[300]; if (post(p, m, sizeof m) != 200) set_notify("Thunderbolt", m, 1); g_free(e); g_free(p); redraw(); }

/* ================================================================== the page */
static char *usb_speed(double m) { return !m ? g_strdup("") : m < 12 ? g_strdup("USB 1.0, 1.5 Mbit/s") : m < 480 ? g_strdup("USB 1.1, 12 Mbit/s") : m < 5000 ? g_strdup("USB 2.0, 480 Mbit/s") : g_strdup_printf("USB 3, %g Gbit/s", m / 1000); }
static char *usb_port(double m) { return !m ? g_strdup("") : m >= 5000 ? g_strdup_printf("in a USB 3 port (%g Gbit/s)", m / 1000) : g_strdup("in a USB 2.0 port"); }
static char *disk_of(const char *d)
{
	/* (devDisk: mmcblk0p1 → mmcblk0, nvme0n1p2 → nvme0n1, sdb1 → sdb) */
	GRegex *a = g_regex_new("^(mmcblk\\d+|nvme\\d+n\\d+)", 0, 0, NULL), *b = g_regex_new("^(sd[a-z]+)", 0, 0, NULL); GMatchInfo *mi = NULL; char *r = NULL;
	if (g_regex_match(a, d, 0, &mi) || (g_match_info_free(mi), mi = NULL, g_regex_match(b, d, 0, &mi))) r = g_match_info_fetch(mi, 1); g_match_info_free(mi); g_regex_unref(a); g_regex_unref(b); return r ? r : g_strdup(d);
}
static char *when(double t)
{
	/* (pqWhen: the page's toLocaleTimeString, hour and minute, as en-US writes them) */
	if (!t) return g_strdup(""); GDateTime *g = g_date_time_new_from_unix_local((gint64)t); int h = g_date_time_get_hour(g), mi = g_date_time_get_minute(g); g_date_time_unref(g);
	return g_strdup_printf("%d:%02d %s", h % 12 ? h % 12 : 12, mi, h < 12 ? "AM" : "PM");
}
static void none_msg(void) { p_msg("None", 0); }
/* (a button alone, mt px under the block before it) */
static double btn1_lay(void *d, double x, double y, double w) { (void)w; p_place(d, x, y, 0, 0); return p_nat_h(d); }
/* (the print queue's rows for the tests' state file, RUDOLF_SET_STATE: the native page draws them into its table, so they have no widgets
   for p_label_named; one line per row, in the words the page's tr has. Nothing is written unless the state file is asked for.) */
static GString *PQROWS;
void devs_state(GString *s) { if (PQROWS && PQROWS->len) g_string_append(s, PQROWS->str); }

/* ================================================================== Start-up and Recovery (1.6.4 Part 13, item 3; fwguard164.js):
   the firmware's own lists against the drive's start-up files now (GET fw/guard: Secure Boot, Rudolf OS's key, Recovery, the
   files, and what the first start after a firmware update found), "cannot tell" never shown as safe, and "Check an update
   file…" (POST fw/guard/check?kind=dbx|sbat, chosen by the file: .sbat or .txt is shim's SBAT level, anything else a dbx
   list), which shows rudolfd's why: allowed, or refused and why */
static RuiJ *FWG; static char *FWSAY;
static char *fw_why(RuiJ *f)
{
	RuiJ *w = rui_jprop(f, "why"); GString *s = g_string_new(NULL);
	if (rui_jtype(w) == 4) { for (int i = 0; i < rui_jlen(w); i++) { const char *x = rui_jsval(rui_jat(w, i)); if (x) g_string_append_printf(s, "%s%s", s->len ? "; " : "", x); } }
	else { const char *x = rui_jstr(f, "why"); if (x) g_string_append(s, x); }
	return g_string_free(s, FALSE);
}
static void fw_check(const char *fn)
{
	char *buf = NULL; gsize len = 0;
	if (!g_file_get_contents(fn, &buf, &len, NULL)) { set_notify("Check an update file", "This file could not be read.", 1); return; }
	const char *e = strrchr(fn, '.'); int sbat = e && (!g_ascii_strcasecmp(e, ".sbat") || !g_ascii_strcasecmp(e, ".txt"));
	char path[200]; snprintf(path, sizeof path, "/api/fw/guard/check?kind=%s", sbat ? "sbat" : "dbx");
	char *out = NULL; int c = rui_http("POST", path, buf, len, &out, NULL); g_free(buf);
	set_note("POST /api/fw/guard/check %s %d", sbat ? "sbat" : "dbx", c);
	RuiJ *j = out ? rui_jparse(out) : NULL; const char *why = j ? rui_jstr(j, "why") : NULL; int ok = j ? rui_jbool(j, "allowed") : 0;
	g_free(FWSAY); FWSAY = g_strdup_printf("%s: %s", ok ? "Allowed" : "Refused", why && *why ? why : j && rui_jstr(j, "error") ? rui_jstr(j, "error") : c == 200 ? "" : c ? "the file could not be checked" : "rudolfd did not answer");   /* (as the page: rudolfd's own error) */
	set_note("fwguard check kind=%s allowed=%d", sbat ? "sbat" : "dbx", ok);
	rui_jfree(j); g_free(out); g_idle_add(later, NULL);
}
static void fw_pick(GtkButton *b, gpointer d)
{
	(void)b; (void)d;
	GtkFileChooserNative *ch = gtk_file_chooser_native_new(rui_tr("Check an update file…"), GTK_WINDOW(SW->win), GTK_FILE_CHOOSER_ACTION_OPEN, rui_tr("Open"), rui_tr("Cancel"));
	GtkFileFilter *ff = gtk_file_filter_new(); gtk_file_filter_add_pattern(ff, "*.bin"); gtk_file_filter_add_pattern(ff, "*.efiauth"); gtk_file_filter_add_pattern(ff, "*.efiauth2");
	gtk_file_filter_add_pattern(ff, "*.dbx"); gtk_file_filter_add_pattern(ff, "*.sbat"); gtk_file_filter_add_pattern(ff, "*.txt"); gtk_file_filter_set_name(ff, rui_tr("An update file")); gtk_file_chooser_add_filter(GTK_FILE_CHOOSER(ch), ff);
	const char *tp = getenv("RUDOLF_SET_PICK");   /* (the tests: the file the chooser would give) */
	char *fn = tp && *tp ? g_strdup(tp) : NULL;
	if (!fn && gtk_native_dialog_run(GTK_NATIVE_DIALOG(ch)) == GTK_RESPONSE_ACCEPT) fn = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(ch));
	g_object_unref(ch); if (!fn) return; fw_check(fn); g_free(fn);
}
static void fw_section(void)
{
	rui_jfree(FWG); FWG = rui_get("/api/fw/guard");
	h4("Start-up and Recovery");
	if (!FWG) { p_msg("The start-up check could not be read.", 0); return; }
	const char *sb = set_jstr(FWG, "secureboot", "unknown"), *rv = set_jstr(FWG, "recovery", "unknown");
	RuiJ *mok = rui_jprop(FWG, "mok"), *gd = rui_jprop(FWG, "guard"); DTab *t = dtab(0); GString *nt = g_string_new(NULL);
	if (!rui_jbool(FWG, "uefi")) { drow(t, "🖥️", "UEFI firmware", "this computer started without it");
		g_string_append(nt, "This computer did not start with UEFI firmware, so it has no Secure Boot and no revocation lists to read.\n"); }
	else {
		DRow *r = drow(t, "🔒", "Secure Boot", !strcmp(sb, "on") ? "on" : !strcmp(sb, "off") ? "off — turn it on in the firmware’s setup" : !strcmp(sb, "setup") ? "in Setup Mode (no platform key) — the firmware’s setup turns it on again" : "cannot tell");
		r->warn_all = strcmp(sb, "on") != 0;
		int mt = rui_jtype(mok), en = mt == 1 ? rui_jbool(FWG, "mok") : 0;
		r = drow(t, "🔑", "Rudolf OS’s key", en ? "enrolled (shim’s list)" : mt == 1 ? "not enrolled" : "cannot tell"); r->warn_all = !en;
		if (mt != 1) g_string_append(nt, "Rudolf OS’s key: cannot tell whether it is enrolled.\n");
		else if (!en) g_string_append(nt, "Rudolf OS’s key is not enrolled: Settings › Security › Prepare Secure Boot, then MokManager at the next start.\n");
		r = drow(t, "♻️", "Recovery", !strcmp(rv, "official") ? "the official one" : !strcmp(rv, "other") || !strcmp(rv, "missing") ? "not the official one" : "cannot tell");
		r->warn_all = strcmp(rv, "official") != 0;
		if (strcmp(rv, "official") != 0) g_string_append(nt, !strcmp(rv, "other") || !strcmp(rv, "missing")
			? "Recovery on this drive is not the official one: Settings › Update and recovery › Put back the official start-up files.\n"
			: "Recovery: cannot tell whether it is the official one.\n");
		/* the drive's start-up files against the firmware's lists now; a revoked one and why, or that it cannot be told (never
		   "safe": a list that could not be read is not known to spare anything) */
		RuiJ *fl = rui_jprop(gd, "files"); int nrev = 0;
		for (int i = 0; i < rui_jlen(fl); i++) { RuiJ *f = rui_jat(fl, i); if (!rui_jbool(f, "revoked")) continue; char *w = fw_why(f);
			g_string_append_printf(nt, "%s is revoked at the next start%s%s\n", set_jstr(f, "name", "A start-up file"), *w ? ": " : ".", w);
			set_note("fwguard revoked %s %s", set_jstr(f, "name", ""), w); g_free(w); nrev++; }
		if (rui_jtype(gd) != 5) { r = drow(t, "🧾", "Start-up files", "cannot tell"); r->warn_all = 1; set_note("fwguard files=cannot tell");
			g_string_append(nt, "The start-up files could not be checked: the check did not answer.\n"); }
		else if (nrev) { char *c = nrev == 1 ? g_strdup("revoked") : g_strdup_printf("%d revoked", nrev); r = drow(t, "🧾", "Start-up files", c); g_free(c); r->warn_all = 1; set_note("fwguard files=revoked"); }
		else if (!rui_jbool(gd, "ok") || !rui_jbool(gd, "safe")) { r = drow(t, "🧾", "Start-up files", "cannot tell"); r->warn_all = 1; set_note("fwguard files=cannot tell");
			g_string_append(nt, "The start-up files cannot be told apart from a revoked one: a list could not be read.\n"); }
		else { drow(t, "🧾", "Start-up files", "not revoked by the lists now"); set_note("fwguard files=not revoked"); }
	}
	dtab_done(t);
	set_note("fwguard sb=%s mok=%s recovery=%s update=%d", sb, rui_jtype(mok) == 1 ? (rui_jbool(FWG, "mok") ? "enrolled" : "gone") : "unknown", rv, rui_jtype(rui_jprop(FWG, "update")) == 5);
	p_msg_m("The start-up files are shim, MokManager, the boot menu, rudolf.efi and recovery.efi. A revocation that lists one of them is applied by the firmware at the next start, so it is found here first.", 0, 0, 4);
	if (nt->len) { char **L = g_strsplit(nt->str, "\n", -1); for (int i = 0; L[i]; i++) if (*L[i]) p_msg_m(L[i], 0, 0, 4); g_strfreev(L); }
	g_string_free(nt, TRUE);
	RuiJ *u = rui_jprop(FWG, "update");
	if (rui_jtype(u) == 5) { char *f = g_markup_escape_text(set_jstr(u, "from", "unknown"), -1), *o = g_markup_escape_text(set_jstr(u, "to", "unknown"), -1);   /* (the firmware's own words: escaped, as the page's devEsc) */
		char *d = g_strdup_printf("\x03<b>After the firmware update:</b> %s → %s", f, o); g_free(f); g_free(o); p_msg_m(d, 0, 6, 2); g_free(d);
		RuiJ *ls = rui_jprop(u, "lines"); for (int i = 0; i < rui_jlen(ls); i++) { const char *x = rui_jsval(rui_jat(ls, i)); if (!x) continue; char *l = g_strdup_printf("• %s", x); p_msg_m(l, 0, 0, 2); g_free(l); } }
	GtkWidget *b = rui_button("Check an update file…", 0); g_signal_connect(b, "clicked", G_CALLBACK(fw_pick), NULL); p_put(b); p_label_named("fwgc", b); p_custom(btn1_lay, b, 4, 0);
	p_msg_m(FWSAY ? FWSAY : "", 0, 0, 13);
}
void page_devs(void)
{
	rui_jfree(DEV); DEV = rui_get("/api/devices"); char nm[24];
	p_h3("Devices");
	p_msg_m("What is plugged into this computer. USB drives and SD cards open in File Explorer by themselves; use ⏏ Eject before unplugging one.", 0, 10, 13);
	if (!DEV) p_msg_m("could not list the devices", 0, 0, 0);
	else {
		RuiJ *dr = rui_jprop(DEV, "drives"), *us = rui_jprop(DEV, "usb"), *in = rui_jprop(DEV, "inputs");
		h4("Drives and SD cards");
		if (!rui_jlen(dr)) none_msg(); else { DTab *t = dtab(1);
			for (int i = 0; i < rui_jlen(dr); i++) { RuiJ *v = rui_jat(dr, i); const char *dev = set_jstr(v, "dev", ""), *lb = set_jstr(v, "label", ""), *mo = set_jstr(v, "model", ""); char *mt = g_strstrip(g_strdup(mo));
				const char *name = *lb ? lb : *mt ? mt : g_str_has_prefix(dev, "mmcblk") ? "SD card" : "USB drive"; char *sz = fmt_b(rui_jnum(v, "bytes", 0));
				char *sm = g_strdup_printf("%s · %s%s%s%s", sz, set_jstr(v, "fs", ""), rui_jbool(v, "readonly") ? " · read only" : "", *mo ? " · " : "", mo);
				DRow *r = drow(t, g_str_has_prefix(dev, "mmcblk") ? "💾" : "🔌", name, sm); snprintf(nm, sizeof nm, "dvopen%d", i); dbtn(r, "Open", G_CALLBACK(on_open), dev, nm);
				char *dk = disk_of(dev); snprintf(nm, sizeof nm, "dveject%d", i); dbtn(r, "⏏ Eject", G_CALLBACK(on_eject), dk, nm); g_free(dk); g_free(sz); g_free(sm); g_free(mt); }
			dtab_done(t); }
		h4("USB devices");
		{ DTab *t = dtab(0); int n = 0;
			for (int i = 0; i < rui_jlen(us); i++) { RuiJ *v = rui_jat(us, i); const char *k = set_jstr(v, "kind", ""); if (!strcmp(k, "USB drive") && rui_jlen(dr)) continue;
				char *sp = usb_speed(rui_jnum(v, "speed", 0)), *po = usb_port(rui_jnum(v, "port", 0)); GString *s = g_string_new(NULL); g_string_printf(s, "%s · %s", k, set_jstr(v, "id", ""));
				if (*sp) g_string_append_printf(s, " · %s%s%s", sp, *po ? ", " : "", po); DRow *r = drow(t, dev_icon(k, "🔌"), set_jstr(v, "name", ""), s->str);
				if (!rui_jnum(v, "driver", 0)) r->warn = g_strdup(" · no driver in Rudolf OS"); g_string_free(s, TRUE); g_free(sp); g_free(po); n++; }
			if (!n) { none_msg(); gtk_widget_destroy(t->a); } else dtab_done(t); }
		{ RuiJ *tb = rui_get("/api/tb"); if (tb && rui_jbool(tb, "present")) { h4("Thunderbolt and USB4");
				p_msg_m(rui_jbool(tb, "dma") ? "This computer protects its memory from devices on the cable (DMA protection), so devices are allowed by themselves." : "This computer does not report DMA protection, so each new device is allowed once by an administrator.", 0, 0, 4);
				RuiJ *ds = rui_jprop(tb, "devices"), *kp = rui_jprop(tb, "kept"); DTab *t = dtab(1);
				for (int i = 0; i < rui_jlen(ds); i++) { RuiJ *v = rui_jat(ds, i); int ap = rui_jbool(v, "approved"), ke = rui_jbool(v, "kept"); char *s = g_strdup_printf("%s%s", ap ? "Connected" : "Waiting to be allowed", ke ? " · allowed by itself when plugged in" : "");
					DRow *r = drow(t, "⚡", set_jstr(v, "name", ""), s); if (!ap) { GtkWidget *b = dbtn(r, "Allow", G_CALLBACK(on_tballow), set_jstr(v, "id", ""), NULL); g_object_set_data_full(G_OBJECT(b), "nm", g_strdup(set_jstr(v, "name", "")), g_free); }
					if (ke) dbtn(r, "Forget", G_CALLBACK(on_tbforget), set_jstr(v, "uid", ""), NULL); g_free(s); }
				for (int i = 0; i < rui_jlen(kp); i++) { RuiJ *k = rui_jat(kp, i); int on = 0; for (int j = 0; j < rui_jlen(ds); j++) on |= !strcmp(set_jstr(rui_jat(ds, j), "uid", ""), set_jstr(k, "uid", ""));
					if (on) continue; DRow *r = drow(t, "⚡", set_jstr(k, "name", ""), "Not plugged in · allowed by itself when plugged in"); dbtn(r, "Forget", G_CALLBACK(on_tbforget), set_jstr(k, "uid", ""), NULL); }
				if (!t->rows->len) { p_msg("None plugged in.", 0); gtk_widget_destroy(t->a); } else dtab_done(t); }
			rui_jfree(tb); }
		h4("Keyboards, mice and touchpads");
		if (!rui_jlen(in)) none_msg(); else { DTab *t = dtab(0);
			for (int i = 0; i < rui_jlen(in); i++) { RuiJ *v = rui_jat(in, i); const char *k = set_jstr(v, "kind", "");
				const char *ic = !strcmp(k, "keyboard") ? "⌨️" : !strcmp(k, "mouse") ? "🖱️" : !strcmp(k, "touchpad") ? "👆" : !strcmp(k, "touchscreen") ? "📱" : !strcmp(k, "controller") ? "🎮" : "🖱️";
				DRow *r = drow(t, ic, set_jstr(v, "name", ""), k); if (!strcmp(k, "touchpad") || !strcmp(k, "mouse")) { snprintf(nm, sizeof nm, "dvmouse%d", i); dbtn(r, "Settings", G_CALLBACK(on_mouse), NULL, nm); } }
			dtab_done(t); }
		autoplay_section();   /* (1.6.4 Part 18, item 3: after the keyboards, before "Not supported yet", as the page) */
		{ RuiJ *un = rui_get("/api/devices/unsupported"), *ud = rui_jprop(un, "devices");
			if (un) { h4("Not supported yet"); p_msg_m("Parts of this computer that Rudolf OS has no driver for yet. Report a problem (Settings › Security) includes this list, so it can be added.", 0, 0, 4);
				if (!rui_jlen(ud)) p_msg("Every device in this computer has a driver.", 0);
				else { DTab *t = dtab(1); for (int i = 0; i < rui_jlen(ud); i++) { RuiJ *v = rui_jat(ud, i); const char *b = set_jstr(v, "bus", ""), *bn = b;
						for (guint k = 0; k < G_N_ELEMENTS(DEVBUS); k++) if (!strcmp(DEVBUS[k][0], b)) bn = DEVBUS[k][1];
						char *s = g_strdup_printf("%s · %s %s", set_jstr(v, "kind", ""), bn, set_jstr(v, "id", "")); DRow *r = drow(t, dev_icon(set_jstr(v, "kind", ""), "🧩"), set_jstr(v, "name", ""), s); r->warn = g_strdup(" · no driver yet"); g_free(s); }
					dtab_done(t); } }
			rui_jfree(un); }
		/* (1.6.4 Part 13, item 3: Start-up and Recovery) */
		fw_section();
	}
	/* (usbprint60.js: the printers plugged in by USB) */
	{ RuiJ *L = rui_get("/api/print/usb"); if (L) { RuiJ *ps = rui_jprop(L, "printers"); h4("Printers plugged in by USB");
			if (!rui_jlen(ps)) p_msg("No USB printer is plugged in. Network printers are found by the print dialog.", 0);
			else { DTab *t = dtab(1); for (int i = 0; i < rui_jlen(ps); i++) { RuiJ *p = rui_jat(ps, i); const char *u = set_jstr(p, "usb", ""); int rdy = rui_jbool(p, "ready"), need = 0; const char *line;
					if (!strcmp(u, "ipp")) { line = rdy ? "IPP over USB · ready to print" : "IPP over USB · needs the USB printers extension to print"; need = !rdy; }
					else if (!strcmp(u, "pdf")) line = "Reads PDF · ready to print";
					else if (!strcmp(u, "postscript")) { line = rdy ? "Reads PostScript · ready to print" : "Reads PostScript · needs the USB printers extension to print"; need = !rdy; }
					else line = "Needs a driver Rudolf OS does not have (PCL or a maker's own language): it cannot print yet";
					const char *n = set_jstr(p, "name", ""), *mo = set_jstr(p, "model", ""); char *s = g_strdup_printf("%s%s%s", line, *mo && strcmp(mo, n) ? " · " : "", *mo && strcmp(mo, n) ? mo : "");
					DRow *r = drow(t, "🖨️", *n ? n : "USB printer", s); r->warn_all = !strcmp(u, "driver"); if (need) dbtn(r, "System extensions…", G_CALLBACK(on_ext), NULL, "upx"); g_free(s); }
				dtab_done(t); } }
		rui_jfree(L); }
	/* (printq61.js: the print queue) */
	if (!PQROWS) PQROWS = g_string_new(NULL); g_string_truncate(PQROWS, 0);   /* (the state file's rows: this draw's, never an older one's) */
	{ char *out = NULL; int c = rui_http("POST", "/api/print/jobs", NULL, 0, &out, NULL); RuiJ *L = c == 200 && out ? rui_jparse(out) : NULL; g_free(out);
		if (L) { h4("Print queue"); RuiJ *js = rui_jprop(L, "jobs"), *q = rui_jprop(L, "queue"); int off = q && rui_jtype(q) == 1 && !rui_jval(q);
			g_string_append_printf(PQROWS, "pq %s %d\n", off ? "off" : "on", rui_jlen(js));
			if (off || !rui_jlen(js)) p_msg(off ? "The print queue is not running on this computer: documents go straight to the printer." : "Nothing is printing. Documents printed from this desktop and from Linux apps are listed here for an hour.", 0);
			else { DTab *t = dtab(1); for (int i = 0; i < rui_jlen(js); i++) { RuiJ *j = rui_jat(js, i); const char *st = set_jstr(j, "state", ""), *ic = "🖨️", *sw = st;
					for (guint k = 0; k < G_N_ELEMENTS(PQSTATE); k++) if (!strcmp(PQSTATE[k][0], st)) { ic = PQSTATE[k][1]; sw = PQSTATE[k][2]; }
					const char *n = set_jstr(j, "name", ""); char *w = when(rui_jnum(j, "done", 0) ? rui_jnum(j, "done", 0) : rui_jnum(j, "made", 0));
					GString *s = g_string_new(*set_jstr(j, "printer", "") ? set_jstr(j, "printer", "") : "Printer"); g_string_append_printf(s, " · %s", sw);
					if (!strcmp(st, "failed") && *set_jstr(j, "message", "")) g_string_append_printf(s, ": %s", set_jstr(j, "message", "")); if (*w) g_string_append_printf(s, " · %s", w);
					const char *rn = rui_jbool(j, "mine") ? (*n ? n : "Document") : (*n ? n : "Another account's document");
					DRow *r = drow(t, ic, rn, s->str); r->warn_all = !strcmp(st, "failed");
					g_string_append_printf(PQROWS, "pqrow %s · %s\n", rn, s->str);   /* (the row's words, as the page's tr has them) */
					if (rui_jbool(j, "cancel")) { snprintf(nm, sizeof nm, "pqx%d", i); dbtn(r, "Cancel", G_CALLBACK(on_cancel), set_jstr(j, "id", ""), nm); } g_string_free(s, TRUE); g_free(w); }
				dtab_done(t); } }
		rui_jfree(L); }
	/* (scan62.js) */
	h4("Scanners");
	p_msg("Scanners and printer-scanners on the network (eSCL, also called AirScan, and WSD) and on USB work without a driver.", 0);
	{ GtkWidget *b = rui_button("📠 Open Scan", 0); g_signal_connect(b, "clicked", G_CALLBACK(on_scan), NULL); p_put(b); p_label_named("dvscan", b); p_custom(btn1_lay, b, 4, 0); }
	{ GtkWidget *b = rui_button("Refresh", 0); g_signal_connect(b, "clicked", G_CALLBACK(on_refresh), NULL); p_put(b); p_label_named("dvr", b); p_custom(btn1_lay, b, 13, 13); }
}
