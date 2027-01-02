/*
 * rudolf-settings: Oracle (signin26.js signinPanel, as settings31.js puts it with Oracle's Web search and Downloads; oraenc60.js's
 * Website data; orasleep63.js's Memory). 1.6.3, docs/plan-1.6.3.md Part 3 (PR 6). As the page: Real browser tabs (rudolfd's shell,
 * shell?on=, shell/switch), When a page asks for a password (siAsk), Your sign-in sites (webSites, siAdd and siRemove), the built-in
 * sites (web25.js's WEB_SITES, SI_BANKS), the Web search and Downloads rows and their footer (settings_net.c's, one working copy with
 * Network Settings), Keep my websites encrypted with my account (desktop/owenc, its password asked to turn it off), and Free tabs you
 * have not looked at for (oraFree), Fingerprinting (1.6.4: orafpui64.js, S.ofp), Video formats (1.6.4 Part 21, item 12: oravideo164.js, S.oav1), and Extensions (extwin63.js: the Chromium window opened from Oracle, rudolfd oracle/ext and
 * oracle/extwin). All of them kept as the page keeps them (persistS, bd95net, rudolfd). GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "settings.h"
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wunused-const-variable"
#pragma GCC diagnostic ignored "-Wunused-variable"
#include "settings-gen.h"
#pragma GCC diagnostic pop

static RuiJ *SH;           /* rudolfd's shell */
static GtkWidget *SHMW, *SIM, *SIN;
static int SAVED_SHELL;
static gboolean sim_draw(GtkWidget *w, cairo_t *cr, gpointer d);
static int open_list;      /* the built-in list's <details> open */

/* ---- the account's settings (SC): webSites, siAsk, oraFree, kept as persistS keeps them */
static RuiJ *sites(RuiJ *st) { RuiJ *a = rui_jprop(st, "webSites"); return rui_jtype(a) == 4 ? a : NULL; }
static void keep(const char *k, const char *json) { const char *K[1] = { k }, *V[1] = { json }; set_store(K, V, 1); set_note("keep %s %s", k, json); }
static void sites_save(GPtrArray *l)
{
	GString *b = g_string_new("["); for (guint i = 0; i < l->len; i++) { char *e = set_jesc(g_ptr_array_index(l, i)); g_string_append_printf(b, "%s\"%s\"", i ? "," : "", e); g_free(e); } g_string_append_c(b, ']');
	keep("webSites", b->str); g_string_free(b, TRUE);
}
static GPtrArray *sites_list(void)
{
	GPtrArray *l = g_ptr_array_new_with_free_func(g_free); RuiJ *st = set_stored(), *a = sites(st);
	for (int i = 0; i < rui_jlen(a); i++) if (rui_jtype(rui_jat(a, i)) == 3) g_ptr_array_add(l, g_strdup(rui_jsval(rui_jat(a, i)))); rui_jfree(st); return l;
}
/* (siDomain: the site a host name belongs to, mail.example.co.uk → example.co.uk) */
static char *si_domain(const char *h)
{
	char *l = g_ascii_strdown(h ? h : "", -1), *s = l; if (g_str_has_prefix(s, "www.")) s += 4; char **p = g_strsplit(s, ".", -1); GPtrArray *a = g_ptr_array_new();
	for (int i = 0; p[i]; i++) if (*p[i]) g_ptr_array_add(a, p[i]); int n = a->len; char *r;
	if (n < 3) { GString *g = g_string_new(NULL); for (int i = 0; i < n; i++) g_string_append_printf(g, "%s%s", i ? "." : "", (char *)a->pdata[i]); r = g_string_free(g, FALSE); }
	else { const char *sld = a->pdata[n - 2]; static const char *SLD[] = { "co", "com", "net", "org", "gov", "ac", "edu", "ne", "or", "go" }; int is = 0; for (guint k = 0; k < G_N_ELEMENTS(SLD); k++) is |= !strcmp(sld, SLD[k]);
		int take = is && strlen(a->pdata[n - 1]) == 2 ? 3 : 2; GString *g = g_string_new(NULL); for (int i = n - take; i < n; i++) g_string_append_printf(g, "%s%s", i > n - take ? "." : "", (char *)a->pdata[i]); r = g_string_free(g, FALSE); }
	g_ptr_array_unref(a); g_strfreev(p); g_free(l); return r;
}
static int dom_ok(const char *d)
{
	/* (/^[a-z0-9.-]+\.[a-z0-9-]+$/) */
	const char *dot = strrchr(d, '.'); if (!dot || dot == d || !dot[1]) return 0;
	for (const char *p = d; p < dot; p++) if (!(g_ascii_islower(*p) || g_ascii_isdigit(*p) || *p == '.' || *p == '-')) return 0;
	for (const char *p = dot + 1; *p; p++) if (!(g_ascii_islower(*p) || g_ascii_isdigit(*p) || *p == '-')) return 0; return 1;
}
static void on_add(GtkWidget *w, gpointer d)
{
	(void)w; (void)d; char *v = g_strstrip(g_strdup(gtk_entry_get_text(GTK_ENTRY(SIN))));
	if (!g_ascii_strncasecmp(v, "http://", 7) || !g_ascii_strncasecmp(v, "https://", 8)) { const char *s = strstr(v, "://") + 3; size_t n = strcspn(s, "/?#:"); char *x = g_strndup(s, n); g_free(v); v = x; }
	char *low = g_ascii_strdown(v, -1), *dm = si_domain(low); g_free(v); g_free(low);
	if (!*dm || !dom_ok(dm)) { g_object_set_data_full(G_OBJECT(SIM), "t", g_strdup(rui_tr("That is not a web address such as example.com.")), g_free); gtk_widget_queue_draw(SIM); set_note("sim bad"); set_state_soon(); g_free(dm); return; }
	GPtrArray *l = sites_list(); int has = 0; for (guint i = 0; i < l->len; i++) has |= !strcmp(g_ptr_array_index(l, i), dm);
	for (guint i = 0; i < G_N_ELEMENTS(WEBSITES); i++) { size_t a = strlen(dm), b = strlen(WEBSITES[i]); has |= !strcmp(dm, WEBSITES[i]) || (a > b && dm[a - b - 1] == '.' && !strcmp(dm + a - b, WEBSITES[i])); }
	if (!has) { g_ptr_array_add(l, g_strdup(dm)); sites_save(l); }
	g_ptr_array_unref(l); g_free(dm); set_show_keep("web");
}
static void on_rm(GtkButton *b, gpointer d)
{
	(void)b; GPtrArray *l = sites_list(), *o = g_ptr_array_new_with_free_func(g_free); for (guint i = 0; i < l->len; i++) if (strcmp(g_ptr_array_index(l, i), d)) g_ptr_array_add(o, g_strdup(g_ptr_array_index(l, i)));
	sites_save(o); g_ptr_array_unref(l); g_ptr_array_unref(o); set_show_keep("web");
}
static void on_ask(int on, void *d) { (void)d; keep("siAsk", on ? "true" : "false"); }

/* ---- Real browser tabs (rudolfd's shell) */
static const char *shell_text(void)
{
	if (SAVED_SHELL) return "Saved: this takes effect when the desktop starts again.";
	RuiJ *s = SH; if (!s) return "Checking…"; if (!*set_jstr(s, "id", "")) return "Checking…";
	RuiJ *on = rui_jprop(s, "on"); if (on && rui_jtype(on) == 1 && !rui_jval(on)) return "Off: websites in Oracle are shown the 1.1 way, and sites that need a sign-in open in the browser window.";
	if (rui_jbool(s, "active")) return "On: Oracle opens websites as real tabs."; if (rui_jbool(s, "failed")) return "The real tabs did not start, so the desktop runs without them. Try them again below (if they fail again, the desktop starts without them at once).";
	if (!rui_jbool(s, "installed")) return "Being installed in the background…"; if (!rui_jbool(s, "ready")) return "Getting your files ready for the move…"; return "Ready: starts with the desktop next time.";
}
static void on_shell(int on, void *d)
{
	(void)d; char m[300]; char *out = NULL; int c = rui_http("POST", on ? "/api/shell?on=1" : "/api/shell?on=0", NULL, 0, &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; set_note("POST /api/shell?on=%d %d", on, c);
	snprintf(m, sizeof m, "%s", set_jstr(j, "error", "rudolfd did not answer")); rui_jfree(j); g_free(out);
	if (c == 200) { SAVED_SHELL = 1; p_text_set(SHMW, rui_tr(shell_text())); } else p_text_set(SHMW, m); set_state_soon();
}
static gboolean switch_now(gpointer d) { (void)d; char *out = NULL; rui_http("POST", "/api/shell/switch", NULL, 0, &out, NULL); g_free(out); set_note("POST /api/shell/switch"); return G_SOURCE_REMOVE; }
static void on_restart(GtkButton *b, gpointer d) { (void)b; (void)d; g_timeout_add(500, switch_now, NULL); }
/* 1.6.4 (signin26.js's "Try real tabs again"): turning the real tabs on gives a shell that failed before one more try
   (rudolf-screen.c shell_retry); then "Restart the desktop now" */
static void on_try(GtkButton *bt, gpointer d)
{
	(void)d; char *out = NULL; int c = rui_http("POST", "/api/shell?on=1", NULL, 0, &out, NULL); set_note("POST /api/shell?on=1 %d", c); g_free(out);
	if (c == 200) { gtk_widget_set_visible(GTK_WIDGET(bt), FALSE); p_text_set(SHMW, rui_tr("Saved: the real tabs are tried once more when the desktop starts again.")); SAVED_SHELL = 1; }
	else p_text_set(SHMW, rui_tr("rudolfd did not answer")); set_state_soon();
}

/* ---- the built-in list (<details>, not a .sp25 one: no border; its summary 400; the list a .msg of line-height 1.6) */
static char *builtin_text(void)
{
	GString *g = g_string_new(NULL); for (guint i = 0; i < G_N_ELEMENTS(WEBSITES); i++) g_string_append_printf(g, "%s%s", g->len ? " · " : "", WEBSITES[i]);
	for (guint i = 0; i < G_N_ELEMENTS(SIBANKS); i++) g_string_append_printf(g, " · %s", SIBANKS[i]); g_string_append_printf(g, "\n%s", rui_tr("Also any site whose name ends in “bank” or is a credit union.")); return g_string_free(g, FALSE);
}
static double bl_lh(void) { return 20.8; }
static double bl_h(double w) { if (!open_list) return 15; char *t = builtin_text(); int n = s_lines(t, 13, 400, w, NULL); g_free(t); return 15 + 6 + n * bl_lh(); }
static double bl_lay(void *d, double x, double y, double w) { double h = bl_h(w); p_place(d, x, y, w, h); return h; }
static gboolean bl_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)d; double z = s_z(), Wd = gtk_widget_get_allocated_width(w) / z; char *s = g_strdup_printf(rui_tr("Built-in sign-in sites, banks and payment sites (%u)"), (unsigned)(G_N_ELEMENTS(WEBSITES) + G_N_ELEMENTS(SIBANKS)));
	s_col(cr, "fg", 1); double ty = s_lh(13, 400) / 2; cairo_save(cr); cairo_scale(cr, z, z); cairo_new_path(cr);
	if (open_list) { cairo_move_to(cr, 0, ty - 2.5); cairo_line_to(cr, 8, ty - 2.5); cairo_line_to(cr, 4, ty + 4); } else { cairo_move_to(cr, .5, ty - 4); cairo_line_to(cr, 7, ty); cairo_line_to(cr, .5, ty + 4); }
	cairo_close_path(cr); cairo_fill(cr); cairo_restore(cr); s_text(cr, s, 14, 0, 13, 400, 0, s_lh(13, 400)); g_free(s);
	if (open_list) { char *t = builtin_text(); s_col(cr, "msg", 1); s_text(cr, t, 0, 15 + 6, 13, 400, Wd, bl_lh()); g_free(t); }
	return TRUE;
}
static gboolean bl_press(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS || e->y / s_z() > 15) return FALSE; open_list = !open_list; set_note("details builtin %d", open_list); p_relayout(); gtk_widget_queue_draw(w); set_state_soon(); return TRUE; }

/* ---- "Without real tabs" (<details>'s summary: the marker, then its words at 13px 400) */
static int RT_OPEN;
static double rt_lay(void *d, double x, double y, double w) { p_place(d, x, y, w, 15); return 15; }
static gboolean rt_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	(void)w; (void)d; double z = s_z(), ty = s_lh(13, 400) / 2; s_col(cr, "fg", 1); cairo_save(cr); cairo_scale(cr, z, z); cairo_new_path(cr);
	if (RT_OPEN) { cairo_move_to(cr, 0, ty - 2.5); cairo_line_to(cr, 8, ty - 2.5); cairo_line_to(cr, 4, ty + 4); } else { cairo_move_to(cr, .5, ty - 4); cairo_line_to(cr, 7, ty); cairo_line_to(cr, .5, ty + 4); }
	cairo_close_path(cr); cairo_fill(cr); cairo_restore(cr); s_text(cr, rui_tr("Without real tabs"), 14, 0, 13, 400, 0, s_lh(13, 400)); return TRUE;
}
static gboolean rt_press(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)w; (void)d; if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; RT_OPEN = !RT_OPEN; set_show_keep("web"); return TRUE; }
/* ---- a site of yours (a flex row: its name, Remove; 3px above and below) */
static double row_lay(void *d, double x, double y, double w) { GtkWidget *b = g_object_get_data(G_OBJECT(d), "b"); double bh = p_nat_h(b), bw = p_nat_w(b); p_place(d, x, y, w - bw - 8, bh + 6); p_place(b, x + w - bw, y + 3, 0, 0); return bh + 6; }
static gboolean row_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; const char *t = g_object_get_data(G_OBJECT(w), "t"); double H = gtk_widget_get_allocated_height(w) / s_z(); s_col(cr, "fg", 1); s_text(cr, t, 0, (H - 15) / 2, 13, 400, 0, 15); return TRUE; }
/* ---- the add row (.rmrow: the field 240px + its padding, Add, the message 10px down) */
static double add_lay(void *d, double x, double y, double w) { (void)w; GtkWidget *b = g_object_get_data(G_OBJECT(d), "b"); double h = 28; p_place(d, x, y, 254, h); p_place(b, x + 254 + 8, y, 0, h); p_place(SIM, x + 254 + 8 + p_nat_w(b) + 8, y + 10, MAX(1, w - 254 - 16 - p_nat_w(b)), 18); return h; }

static gboolean sim_draw(GtkWidget *w, cairo_t *cr, gpointer d) { (void)d; const char *t = g_object_get_data(G_OBJECT(w), "t"); if (!t) return TRUE; s_col(cr, "msg", 1); s_text(cr, t, 0, 0, 13, 400, 0, s_lh(13, 400)); return TRUE; }
/* ---- Website data (oraenc60.js: desktop/owenc) */
static GtkWidget *OWEC;
static char *owe_eng(void) { const char *e = set_engine_now(); return g_strdup(!strcmp(e, "native") ? "native" : !strcmp(e, "webkit") ? "lite" : "std"); }
typedef struct { int want; } Owe;
static void owe_post(int want, const char *pw)
{
	char *a = set_jesc(ACCT), *p = pw ? set_jesc(pw) : NULL, *b = p ? g_strdup_printf("{\"acct\":\"%s\",\"on\":%s,\"p\":\"%s\"}", a, want ? "true" : "false", p) : g_strdup_printf("{\"acct\":\"%s\",\"on\":%s}", a, want ? "true" : "false");
	char *out = NULL; int c = rui_http("POST", "/api/desktop/owenc", b, strlen(b), &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; set_note("POST /api/desktop/owenc %d", c);
	if (c == 200) { char *l = g_strdup_printf("%s %s keeping websites encrypted", ME, want ? "turned on" : "turned off"); set_log_evt("sys", l); g_free(l);
		set_notify("Oracle", want ? "Your websites will be kept encrypted with your account from the next time Oracle opens." : "Your websites will be kept the shared way from the next time Oracle opens.", 0); }
	else set_notify("Oracle", set_jstr(j, "error", "That did not work."), 1);
	explicit_bzero(b, strlen(b)); if (p) { explicit_bzero(p, strlen(p)); g_free(p); } g_free(a); g_free(b); rui_jfree(j); g_free(out); set_show_keep("web");
}
static void on_owe(int on, void *d)
{
	(void)d; if (on) { owe_post(1, NULL); return; }
	/* (askText: the account's own password, rudolfd checks it) */
	GtkWidget *dl = gtk_dialog_new_with_buttons(rui_tr("Turn off encrypted websites: your password"), GTK_WINDOW(SW->win), GTK_DIALOG_MODAL | GTK_DIALOG_DESTROY_WITH_PARENT, rui_tr("Cancel"), GTK_RESPONSE_CANCEL, rui_tr("OK"), GTK_RESPONSE_OK, NULL);
	GtkWidget *e = rui_entry(NULL); gtk_entry_set_visibility(GTK_ENTRY(e), FALSE); gtk_entry_set_activates_default(GTK_ENTRY(e), TRUE); gtk_dialog_set_default_response(GTK_DIALOG(dl), GTK_RESPONSE_OK);
	GtkWidget *ca = gtk_dialog_get_content_area(GTK_DIALOG(dl)); gtk_container_set_border_width(GTK_CONTAINER(ca), 12); gtk_box_pack_start(GTK_BOX(ca), e, FALSE, FALSE, 0); gtk_widget_set_size_request(e, (int)lround(320 * s_z()), -1);
	gtk_widget_show_all(dl); p_label_named("asktext", e); set_note("ask text owenc"); set_state_soon();
	if (gtk_dialog_run(GTK_DIALOG(dl)) == GTK_RESPONSE_OK) { char *p = g_strdup(gtk_entry_get_text(GTK_ENTRY(e))); gtk_widget_destroy(dl); owe_post(0, p); explicit_bzero(p, strlen(p)); g_free(p); }
	else { gtk_widget_destroy(dl); set_show_keep("web"); }
}
static char *owe_off_text(const char *eng, RuiJ *wk)
{
	const char *where = !strcmp(eng, "std") ? "profile" : "data"; const char *st = set_jstr(wk, "state", ""), *why = set_jstr(wk, "why", "");
	char *w = g_strdup_printf("Off: Oracle's websites are kept in this computer's shared browser %s", where), *r;
	if (!strcmp(eng, "lite") || !*st || !strcmp(st, "off")) r = g_strdup_printf("%s, and they are not encrypted: someone with this computer's drive could read them.", w);
	else if (!strcmp(st, "tpm")) { char *why2 = g_strdup(why); char *p = strstr(why2, " ("); if (p) *p = 0;
		r = g_strdup_printf("%s, encrypted with a key kept in this computer's security chip (TPM) and tied to its Secure Boot: this computer's drive alone cannot read them, nor can another system started on it. Anyone who can sign in on this computer can still use them.%s%s%s", w,
			*why && !g_str_has_prefix(why, "the first time") ? " A new key was made at this start (" : "", *why && !g_str_has_prefix(why, "the first time") ? why2 : "", *why && !g_str_has_prefix(why, "the first time") ? "): what was kept under the previous one could not be read, so websites asked you to sign in again." : ""); g_free(why2); }
	else if (!strcmp(st, "none")) r = g_strdup_printf("%s, with the browser's built-in key only: this computer has no TPM security chip (or it is turned off in its firmware's settings), so someone with this computer's drive could read them.", w);
	else r = g_strdup_printf("%s, with the browser's built-in key at this start: the TPM security chip did not give its key%s%s%s, so someone with this computer's drive could read what is kept now.", w, *why ? " (" : "", why, *why ? ")" : "");
	g_free(w); return r;
}
static int acct_disk(void)
{
	RuiJ *u = set_ls_get("bd95user"), *a = rui_jprop(rui_jprop(u, "x"), "accts"); int r = 0; for (int i = 0; i < rui_jlen(a); i++) if (!strcmp(set_jstr(rui_jat(a, i), "id", ""), ACCT)) r = rui_jbool(rui_jat(a, i), "disk"); rui_jfree(u); return r;
}
static void owe_part(void)
{
	if (!*ACCT || !strcmp(ROLE, "guest")) return; char *eng = owe_eng(), p[160]; char *ea = g_uri_escape_string(ACCT, NULL, FALSE); snprintf(p, sizeof p, "/api/desktop/owenc?acct=%s", ea); g_free(ea);
	RuiJ *st = rui_get(p), *wk = rui_get("/api/webkey"); int ok = st && rui_jbool(st, "ok") && rui_jbool(st, "open"); RuiJ *o = rui_jprop(st, "on");
	int on = o && rui_jtype(o) == 1 ? (int)rui_jval(o) : strcmp(eng, "std") != 0;
	p_h4("Website data");
	Cell *c = p_r2("Encryption"); OWEC = c_check(c, "Keep my websites encrypted with my account", ok && on, on_owe, NULL); p_label_named("owec", OWEC); if (!ok) gtk_widget_set_sensitive(OWEC, FALSE);
	char *m = !ok ? g_strdup(acct_disk() ? "Your files are not open on this computer's disk right now, so this cannot be changed." : "Only for accounts whose files are kept on this computer's disk.")
		: on ? g_strdup_printf("On: Oracle's websites (your sign-ins, site data, cache and saved site passwords) are encrypted with your account's key and locked when you sign out.%s", !strcmp(eng, "std") ? " On this desktop Oracle then opens in a window of its own, over the desktop, and uses a little more memory while it is open." : "") : owe_off_text(eng, wk);
	c_msg(c, m, 0); c_msg(c, ok ? "A change applies the next time Oracle opens, and websites ask you to sign in again. It protects your websites while you are signed out; anyone using your account while it is signed in can still use them." : "", 0);
	g_free(m); g_free(eng); rui_jfree(st); rui_jfree(wk);
}
/* ---- Fingerprinting (1.6.4 Part 17, item 6; orafpui64.js oraFpPanel: S.ofp {m: std|strict|off, off: [sites]}, kept at once as
   orafp64.js's oraFpSave keeps it; the native shell then tells Oracle's pages (settings_changed), which send it to their tabs) */
static const char *const FPM[3][3] = {
	{ "std", "Standard (the default)", "Changes what a site reads (drawing, sound, hardware, screen and fonts) a little, differently for each site and each session, so a site cannot recognise you across sites." },
	{ "strict", "Strict", "Also blanks drawing and sound readback and hides fonts beyond Rudolf OS's own. This can break drawing apps and some pages: set those sites to Off from the menu beside the address." },
	{ "off", "Off", "Sites get the real values." } };
/* (orafp64.js's oraFpSiteOf for a name kept: its registrable domain, as fp.js names a site; NULL: not a site's name) */
static char *fp_site_of(const char *s)
{
	static const char *SLD2[] = { "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "ne.jp", "or.jp", "co.kr", "com.br", "com.mx",
		"com.ar", "com.cn", "com.tw", "com.tr", "co.in", "co.za", "com.sg", "com.hk", "co.il" };
	if (!s) return NULL; char *h = g_ascii_strdown(s, -1); g_strstrip(h); size_t n = strlen(h); if (n && h[n - 1] == '.') h[--n] = 0;
	/* (ORA_FP_DOM: labels of letters, digits and hyphens, neither starting nor ending with a hyphen, joined by single dots) */
	int ok = n > 0 && n <= 253; for (size_t i = 0; ok && i < n; i++) { char c = h[i]; if (c == '.') ok = i > 0 && i + 1 < n && h[i - 1] != '.' && h[i - 1] != '-' && h[i + 1] != '-';
		else ok = g_ascii_islower(c) || g_ascii_isdigit(c) || (c == '-' && i > 0 && i + 1 < n); }
	if (ok && (h[0] == '-' || h[n - 1] == '-')) ok = 0;
	if (!ok) { g_free(h); return NULL; }
	char **p = g_strsplit(h, ".", -1); int k = g_strv_length(p); const char *last = p[k - 1]; int num = *last && strspn(last, "0123456789") == strlen(last); char *r;
	if (k <= 2 || num) r = g_strdup(h);
	else { char *l2 = g_strdup_printf("%s.%s", p[k - 2], p[k - 1]); int two = 0; for (guint i = 0; i < G_N_ELEMENTS(SLD2); i++) two |= !strcmp(l2, SLD2[i]);
		r = two ? g_strdup_printf("%s.%s", p[k - 3], l2) : g_strdup(l2); g_free(l2); }
	g_strfreev(p); g_free(h); return r;
}
/* (oraFpSet: the mode, checked, and the sites) */
static const char *fp_mode(RuiJ *st) { const char *m = set_jstr(rui_jprop(st, "ofp"), "m", "std"); return !strcmp(m, "strict") ? "strict" : !strcmp(m, "off") ? "off" : "std"; }
static GPtrArray *fp_sites(RuiJ *st)
{
	GPtrArray *l = g_ptr_array_new_with_free_func(g_free); RuiJ *a = rui_jprop(rui_jprop(st, "ofp"), "off");
	for (int i = 0; i < rui_jlen(a) && l->len < 2000; i++) { RuiJ *x = rui_jat(a, i); char *st = rui_jtype(x) == 3 ? fp_site_of(rui_jsval(x)) : NULL; if (!st) continue; int has = 0;
		for (guint j = 0; j < l->len; j++) has |= !strcmp(g_ptr_array_index(l, j), st); if (!has) g_ptr_array_add(l, st); else g_free(st); }
	return l;
}
static void fp_keep(const char *m, GPtrArray *l)
{
	GString *b = g_string_new(NULL); g_string_append_printf(b, "{\"m\":\"%s\",\"off\":[", m);
	for (guint i = 0; i < l->len; i++) { char *e = set_jesc(g_ptr_array_index(l, i)); g_string_append_printf(b, "%s\"%s\"", i ? "," : "", e); g_free(e); }
	g_string_append(b, "]}"); keep("ofp", b->str); g_string_free(b, TRUE);
	rui_shell(SW, "setsaved"); set_note("ask setsaved");   /* (rudolf-native: Oracle's pages take the account's settings again now, and send them to their tabs) */
}
static void on_fpm(int on, void *d)
{
	if (!on) return; const char *m = FPM[GPOINTER_TO_INT(d)][0]; RuiJ *st = set_stored(); GPtrArray *l = fp_sites(st); rui_jfree(st); fp_keep(m, l); g_ptr_array_unref(l);
	char *t = g_strdup(FPM[GPOINTER_TO_INT(d)][1]), *p = strstr(t, " ("); if (p) *p = 0;
	char *ln = g_strdup_printf("%s set Oracle's fingerprinting protection to %s", *ME ? ME : "Someone", t); set_log_evt("sys", ln); g_free(ln); g_free(t); set_show_keep("web");
}
static void on_fprm(GtkButton *b, gpointer d)
{
	(void)b; RuiJ *st = set_stored(); GPtrArray *l = fp_sites(st), *o = g_ptr_array_new_with_free_func(g_free); const char *m = fp_mode(st);
	for (guint i = 0; i < l->len; i++) if (strcmp(g_ptr_array_index(l, i), d)) g_ptr_array_add(o, g_strdup(g_ptr_array_index(l, i)));
	fp_keep(m, o); g_ptr_array_unref(l); g_ptr_array_unref(o); rui_jfree(st); set_show_keep("web");
}
/* (a radio button inline in its own line, the page's <div><label><input type=radio> words</label></div>: as settings_mob.c draws it) */
typedef struct { GtkWidget *a; char *t; int on; void (*cb)(int on, void *d); void *d; } Rad;
/* (the label's words wrap at the interface font's size, as settings_mob.c's inline radio buttons) */
static double rad_left(void) { double sp, a1; s_lines("a a", RUI.fs, 400, 0, &sp); s_lines("aa", RUI.fs, 400, 0, &a1); return 5 + 13 + 3 + (sp - a1); }
static double rad_h(const Rad *k, double w) { double left = rad_left(), lh = s_lh(RUI.fs, 400); int n = MAX(1, s_lines(k->t, RUI.fs, 400, w - left, NULL)); return 19 + (n - 1) * lh; }
static double rad_lay(void *d, double x, double y, double w) { Rad *k = d; double h = rad_h(k, w); p_place(k->a, x, y, w, h); return h; }
static gboolean rad_draw(GtkWidget *w, cairo_t *cr, gpointer d)
{
	Rad *k = d; double W = gtk_widget_get_allocated_width(w) / s_z(), left = rad_left();
	s_radio(cr, 5, 3, k->on, 1); s_col(cr, "fg", 1); s_text(cr, k->t, left, 4, RUI.fs, 400, W - left, s_lh(RUI.fs, 400));
	if (gtk_widget_has_focus(w)) { cairo_save(cr); cairo_scale(cr, s_z(), s_z()); s_col(cr, "fg", .6); cairo_set_line_width(cr, 1); cairo_rectangle(cr, 5 - 1.5, 1.5, 16, 16); cairo_stroke(cr); cairo_restore(cr); }
	return TRUE;
}
static void rad_hit(Rad *k) { if (k->on) return; k->on = 1; gtk_widget_queue_draw(k->a); set_state_soon(); if (k->cb) k->cb(1, k->d); }
static gboolean rad_press(GtkWidget *w, GdkEventButton *e, gpointer d) { if (e->button != 1 || e->type != GDK_BUTTON_PRESS) return FALSE; gtk_widget_grab_focus(w); rad_hit(d); return TRUE; }
static gboolean rad_key(GtkWidget *w, GdkEventKey *e, gpointer d) { (void)w; if (e->keyval == GDK_KEY_space) { rad_hit(d); return TRUE; } return FALSE; }
static void rad_free(gpointer p) { Rad *k = p; g_free(k->t); g_free(k); }
static void rad(const char *t, int on, void (*cb)(int, void *), void *d, const char *name)
{
	Rad *k = g_new0(Rad, 1); k->t = g_strdup(rui_tr(t)); k->on = on; k->cb = cb; k->d = d; k->a = gtk_drawing_area_new();
	gtk_widget_set_can_focus(k->a, TRUE); gtk_widget_add_events(k->a, GDK_BUTTON_PRESS_MASK | GDK_KEY_PRESS_MASK);
	g_object_set_data_full(G_OBJECT(k->a), "rad", k, rad_free); g_signal_connect(k->a, "draw", G_CALLBACK(rad_draw), k); g_signal_connect(k->a, "button-press-event", G_CALLBACK(rad_press), k); g_signal_connect(k->a, "key-press-event", G_CALLBACK(rad_key), k);
	g_signal_connect(k->a, "focus-in-event", G_CALLBACK(gtk_widget_queue_draw), NULL); g_signal_connect(k->a, "focus-out-event", G_CALLBACK(gtk_widget_queue_draw), NULL);
	p_put(k->a); p_label_named(name, k->a); p_custom(rad_lay, k, 0, 0); p_custom_find(k->t, 0);
}
static void fp_part(RuiJ *st)
{
	p_h4("Fingerprinting");
	p_msg("A website can recognise this computer by how it draws and what it measures (its fingerprint), even without cookies. Pages loaded again use the change; Tor windows always look the same.", 0);
	const char *m = fp_mode(st);
	for (int i = 0; i < 3; i++) { char nm[16]; snprintf(nm, sizeof nm, "ofpm-%s", FPM[i][0]); rad(FPM[i][1], !strcmp(m, FPM[i][0]), on_fpm, GINT_TO_POINTER(i), nm); p_msg(FPM[i][2], 0); }
	p_msg("Sites where it is off (from the menu beside the address):", 0);
	GPtrArray *l = fp_sites(st);
	for (guint i = 0; i < l->len; i++) { const char *d = g_ptr_array_index(l, i); GtkWidget *t = gtk_drawing_area_new(), *b = rui_button("Remove", 0);
		g_object_set_data_full(G_OBJECT(t), "t", g_strdup(d), g_free); g_object_set_data(G_OBJECT(t), "b", b); g_signal_connect(t, "draw", G_CALLBACK(row_draw), NULL); g_object_set_data_full(G_OBJECT(b), "d", g_strdup(d), g_free);
		g_signal_connect(b, "clicked", G_CALLBACK(on_fprm), g_object_get_data(G_OBJECT(b), "d")); p_put(t); p_put(b); char nm[16]; snprintf(nm, sizeof nm, "ofprm%u", i); p_label_named(nm, b); p_custom(row_lay, t, 0, 0); }
	if (!l->len) p_msg("None", 0);
	g_ptr_array_unref(l);
}

/* ---- Video (oravideo164.js: oav1, kept at once) */
static void av1_keep(int on)
{
	keep("oav1", on ? "true" : "false");
	rui_shell(SW, "setsaved"); set_note("ask setsaved");
}
static void on_av1(int on, void *d)
{
	(void)d; av1_keep(on);
	char *ln = g_strdup_printf("%s %s preferring video formats the graphics card can play", *ME ? ME : "Someone", on ? "turned on" : "turned off");
	set_log_evt("sys", ln); g_free(ln); set_show_keep("web");
}
static void av1_part(RuiJ *st)
{
	p_h4("Video");
	RuiJ *on = rui_jprop(st, "oav1"); int v = on && rui_jtype(on) == 1 && rui_jval(on);
	p_label_named("oav1", p_check("Prefer video formats the graphics card can play", v, on_av1, NULL));
	p_msg("Off: nothing changes. On: if the graphics card cannot decode AV1, Oracle's pages say AV1 cannot be played, so sites send VP9 or H.264. With fingerprinting protection on, Oracle says the same on every computer, whatever the card, so a site learns only that this setting is on. Pages loaded again use the change.", 0);
}

/* ---- Memory (orasleep63.js: oraFree, kept at once) */
static void on_free(const char *v, void *d)
{
	(void)d; int n = atoi(v); keep("oraFree", v); static const char *L[][2] = { { "15", "15 minutes" }, { "30", "30 minutes" }, { "60", "1 hour" }, { "120", "2 hours" }, { "0", "never" } };
	const char *t = v; for (guint i = 0; i < G_N_ELEMENTS(L); i++) if (!strcmp(L[i][0], v)) t = L[i][1]; char *l = g_strdup_printf("%s set Oracle to free tabs not looked at for %s", *ME ? ME : "Someone", t); set_log_evt("sys", l); g_free(l); (void)n;
}

/* ---- Extensions (extwin63.js exwSection; docs/plan-1.6.3.md Part 7, steps 3 and 5): rudolfd oracle/ext and oracle/extwin */
#define EXW_STORE "https://chromewebstore.google.com/category/extensions"
#define EXW_WORDS "Extensions only run in a Chromium window opened from Oracle (☰ › Open in a Chromium window), never in Oracle's tabs or the desktop's own Chromium."
static RuiJ *EXW;
static void exw_open(const char *url)
{
	char *a = g_uri_escape_string(ACCT, NULL, FALSE), *u = g_uri_escape_string(url, NULL, FALSE), *p = g_strdup_printf("/api/oracle/extwin?acct=%s&url=%s", a, u), *out = NULL;
	int c = rui_http("POST", p, NULL, 0, &out, NULL); RuiJ *j = out ? rui_jparse(out) : NULL; set_note("POST /api/oracle/extwin %d", c);
	if (c != 200) set_notify("The Chromium window could not open", set_jstr(j, "error", "rudolfd did not answer"), 1);
	rui_jfree(j); g_free(out); g_free(p); g_free(u); g_free(a);
}
static void on_exw_get(GtkButton *b, gpointer d)
{
	(void)b; RuiJ *v = rui_jat(rui_jprop(EXW, "vetted"), GPOINTER_TO_INT(d)); if (!v) return; const char *id = set_jstr(v, "id", "");
	char *u = rui_jbool(v, "installed") ? g_strdup_printf("chrome://extensions/?id=%s", id) : g_strdup_printf("https://chromewebstore.google.com/detail/%s", id); exw_open(u); g_free(u);
}
static void on_exw_open(GtkButton *b, gpointer d) { (void)b; (void)d; exw_open(EXW_STORE); }
static void exw_any_cred(const char *n, const char *p, void *d)
{
	int on = GPOINTER_TO_INT(d); if (!n) { set_show_keep("web"); return; }
	char *jn = set_jesc(n), *jp = set_jesc(p), *b = g_strdup_printf("{\"n\":\"%s\",\"p\":\"%s\"}", jn, jp), *a = g_uri_escape_string(ACCT, NULL, FALSE), *path = g_strdup_printf("/api/oracle/ext?acct=%s&any=%d", a, on), *out = NULL;
	explicit_bzero(jp, strlen(jp)); int c = rui_http("POST", path, b, strlen(b), &out, NULL); explicit_bzero(b, strlen(b)); RuiJ *j = out ? rui_jparse(out) : NULL; set_note("POST /api/oracle/ext any=%d %d", on, c);
	if (c != 200) set_notify("Extensions", set_jstr(j, "error", "rudolfd did not answer"), 1);
	else { char *l = g_strdup_printf("%s %s any extension from the Chrome Web Store in Chromium windows", n, on ? "allowed" : "stopped allowing"); set_log_evt("sys", l); g_free(l); }
	rui_jfree(j); g_free(out); g_free(path); g_free(a); g_free(b); g_free(jn); g_free(jp); set_show_keep("web");
}
static void on_exw_any(int on, void *d)
{
	(void)d; rui_elevate_cred(SW, on ? "Allow any extension from the Chrome Web Store in Chromium windows opened from Oracle" : "Allow only the listed extensions in Chromium windows opened from Oracle", exw_any_cred, GINT_TO_POINTER(on));
	set_note("ask exw any %d", on);
}
static void exw_part(void)
{
	if (!*ACCT) return;
	p_h4("Extensions");
	p_msg_m(EXW_WORDS " There they never reach this computer's own services or the desktop's pages, never run in Tor windows, and run in incognito windows only if you allow them there (about:safety says why).", 0, 0, 13);
	if (!strcmp(ROLE, "guest")) { p_msg_m("Guest has no Chromium window: extensions are for accounts.", 0, 0, 13); return; }
	rui_jfree(EXW); char *ea = g_uri_escape_string(ACCT, NULL, FALSE), *pa = g_strdup_printf("/api/oracle/ext?acct=%s", ea); EXW = rui_get(pa); g_free(ea); g_free(pa);
	if (!EXW || !rui_jbool(EXW, "ok")) { char *m = g_strdup_printf("The extensions could not be read: %s", set_jstr(EXW, "error", "rudolfd did not answer")); p_msg_m(m, 0, 0, 13); g_free(m); return; }
	RuiJ *vs = rui_jprop(EXW, "vetted"); int kpx = rui_jbool(EXW, "keepassxc");
	for (int i = 0; i < rui_jlen(vs); i++) {
		RuiJ *v = rui_jat(vs, i); int inst = rui_jbool(v, "installed"); Cell *c = p_r2(set_jstr(v, "name", ""));
		const char *L[1] = { inst ? "Manage" : "Get" }; GCallback C[1] = { G_CALLBACK(on_exw_get) }; GtkWidget *row = c_buttons(c, L, 1, C, GINT_TO_POINTER(i));
		char nm[16]; snprintf(nm, sizeof nm, "exwg%d", i); p_label_named(nm, row);
		const char *k = !strcmp(set_jstr(v, "id", ""), "oboonakemofpalcgghocfoadofidjkkk") ? (kpx ? " KeePassXC is installed: they talk directly." : " It needs the KeePassXC app (Apps › Flathub).") : "";
		char *m = g_strdup_printf("%s%s. %s About %s MB of memory while it runs.%s", set_jstr(v, "kind", ""), inst ? ", in your Chromium window" : "", set_jstr(v, "what", ""), set_jstr(v, "mb", "?"), k);
		c_msg(c, m, 0); g_free(m);
	}
	{ int any = rui_jbool(EXW, "any"), adm = set_admin(); Cell *c = p_r2("Any extension"); GtkWidget *ck = c_check(c, "Allow any extension from the Chrome Web Store", any, on_exw_any, NULL); p_label_named("exwany", ck); if (!adm) gtk_widget_set_sensitive(ck, FALSE);
		char *m = g_strdup_printf("%s%s", any ? "On: any extension can be added in a Chromium window opened from Oracle, on every account of this computer; each still never reaches this computer's own services." : "Off: only the extensions above can be added.", adm ? "" : " Only an administrator can change this.");
		c_msg(c, m, 0); g_free(m); }
	{ const char *L[1] = { "Open a Chromium window" }; GCallback C[1] = { G_CALLBACK(on_exw_open) }; GtkWidget *r = p_buttons(L, 1, C, NULL); p_label_named("exwo", r); }
}

void page_web(void)
{
	rui_jfree(SH); SH = rui_get("/api/shell"); RuiJ *st = set_stored();
	p_h3("Oracle");
	p_h4("Real browser tabs");
	{ Cell *c = p_r2("Oracle's tabs"); RuiJ *on = rui_jprop(SH, "on"); GtkWidget *ck = c_check(c, "Open websites as real browser tabs (signing in works inside Oracle)", SH ? (on && rui_jtype(on) == 1 && rui_jval(on)) : 1, on_shell, NULL); p_label_named("sishell", ck);
		SHMW = c_msg(c, shell_text(), 0); p_label_named("sishm", SHMW);
		const char *L[1] = { "Restart the desktop now" }; GCallback C[1] = { G_CALLBACK(on_restart) }; c_buttons(c, L, 1, C, NULL);
		if (SH && rui_jbool(SH, "failed") && !rui_jbool(SH, "active") && !(on && rui_jtype(on) == 1 && !rui_jval(on))) {
			const char *L2[1] = { "Try real tabs again" }; GCallback C2[1] = { G_CALLBACK(on_try) }; c_buttons(c, L2, 1, C2, NULL); } }
	/* (signin26.js: on a desktop whose page has real tabs (rtOn(): the desktop in rudolfd's shell, which says so as "active"), the page's
	   note and the settings for when they are off under <details> "Without real tabs", closed until opened) */
	int rt = rui_jbool(SH, "active");
	if (rt) { p_msg_m("Oracle's tabs are real browser tabs now: signing in works inside Oracle, for every site. The settings below are used only when real tabs are off or cannot start.", 0, 10, 13);
		GtkWidget *d = gtk_drawing_area_new(); gtk_widget_add_events(d, GDK_BUTTON_PRESS_MASK); g_signal_connect(d, "draw", G_CALLBACK(rt_draw), NULL); g_signal_connect(d, "button-press-event", G_CALLBACK(rt_press), NULL);
		p_put(d); p_label_named("sirt", d); p_custom(rt_lay, d, 0, 0); set_note("details realtabs %d", RT_OPEN); }
	if (!rt || RT_OPEN) {
	p_msg_m("Websites in Oracle are shown inside the desktop, where they cannot keep you signed in. Sites that need a sign-in open in a real browser window instead (🌐 in the taskbar switches between it and the desktop).", 0, 10, 13);
	{ Cell *c = p_r2("When a page asks for a password"); RuiJ *a = rui_jprop(st, "siAsk"); GtkWidget *ck = c_check(c, "Ask first (otherwise the site moves to the browser window by itself)", !(a && rui_jtype(a) == 1 && !rui_jval(a)), on_ask, NULL); p_label_named("siask", ck);
		c_msg(c, "Sending a sign-in, or a “Sign in with Google / Microsoft / Apple…” button, always moves the site.", 0); }
	p_h4("Your sign-in sites");
	{ RuiJ *a = sites(st); int n = 0;
		for (int i = 0; i < rui_jlen(a); i++) { if (rui_jtype(rui_jat(a, i)) != 3) continue; const char *d = rui_jsval(rui_jat(a, i)); GtkWidget *t = gtk_drawing_area_new(), *b = rui_button("Remove", 0);
			g_object_set_data_full(G_OBJECT(t), "t", g_strdup(d), g_free); g_object_set_data(G_OBJECT(t), "b", b); g_signal_connect(t, "draw", G_CALLBACK(row_draw), NULL); g_object_set_data_full(G_OBJECT(b), "d", g_strdup(d), g_free);
			g_signal_connect(b, "clicked", G_CALLBACK(on_rm), g_object_get_data(G_OBJECT(b), "d")); p_put(t); p_put(b); char nm[16]; snprintf(nm, sizeof nm, "sirm%d", n++); p_label_named(nm, b); p_custom(row_lay, t, 0, 0); }
		if (!n) p_msg("None yet. Choose “Always for this site” when Oracle asks, or add one here.", 0); }
	{ SIN = rui_entry("example.com"); GtkWidget *b = rui_button("Add", 0); SIM = gtk_drawing_area_new(); g_object_set_data(G_OBJECT(SIN), "b", b); g_signal_connect(b, "clicked", G_CALLBACK(on_add), NULL); g_signal_connect(SIN, "activate", G_CALLBACK(on_add), NULL);
		g_signal_connect(SIM, "draw", G_CALLBACK(sim_draw), NULL); p_put(SIN); p_put(b); p_put(SIM); p_label_named("sin", SIN); p_label_named("sia", b); p_custom(add_lay, SIN, 14, 0); }
	{ GtkWidget *d = gtk_drawing_area_new(); gtk_widget_add_events(d, GDK_BUTTON_PRESS_MASK); g_signal_connect(d, "draw", G_CALLBACK(bl_draw), NULL); g_signal_connect(d, "button-press-event", G_CALLBACK(bl_press), NULL); p_put(d); p_label_named("sibuilt", d); p_custom(bl_lay, d, 10, 0); }
	}
	/* (settings31.js: Network Settings' Web search and Downloads, with their headings and words, #nsm and the footer) */
	p_footer_box();
	p_h4("Web search (Oracle)");
	net_search_rows("o", 1);
	p_msg_m("Oracle asks the search service directly over HTTPS. Many services do not allow browser requests; the relay forwards the request through another server as a workaround, so that server's owner can see what you search for. It is off unless you choose it. Requests obey the firewall.", 1, 0, 0);
	p_h4("Downloads");
	net_search_rows("o", 2);
	net_search_msg();
	if (set_admin()) { p_footer(net_dirty, net_foot); p_footer_here(); }
	owe_part();
	fp_part(st);   /* (1.6.4 Part 17, item 6: orafpui64.js's section, after Website data and before Memory, as the page adds them) */
	av1_part(st);   /* (1.6.4 Part 21, item 12: oravideo164.js's section, after Fingerprinting and before Memory, as the page adds them) */
	p_h4("Memory");
	{ RuiJ *f = rui_jprop(st, "oraFree"); int v = f && rui_jtype(f) == 2 ? (int)rui_jval(f) : 30; if (v != 15 && v != 30 && v != 60 && v != 120 && v != 0) v = 30; char cur[8]; snprintf(cur, sizeof cur, "%d", v);
		const char *vv[5] = { "15", "30", "60", "120", "0" }, *ll[5] = { "15 minutes", "30 minutes", "1 hour", "2 hours", "Never" };
		Cell *c = p_r2("Free tabs you have not looked at for"); GtkWidget *s = s_select(vv, ll, 5, cur, on_free, NULL); c_add(c, s, 0, 0, 0); p_label_named("ofreesel", s);
		c_msg(c, "A tab that is not the one shown in its window closes its page after that time and keeps its address (💤 on the tab); choosing it loads it again where it was. Tabs playing sound or video, or holding text you have typed and not sent, are never freed. When memory runs low, the tabs you are not looking at are freed at once (unless this is Never).", 0); }
	exw_part();   /* (1.6.3 Part 7: Extensions, the page's last section, as extwin63.js adds it after Memory) */
	rui_jfree(st); set_note("web %s", SH ? set_jstr(SH, "id", "") : "none");
}
