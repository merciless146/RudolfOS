/* (included by taskmgr.c before draw_system, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): the services
 * inside Debian in the System tab, as the page's desktop/debsvc165.js, whose words these are (mktaskmgr.py). rudolfd is asked in a thread of its
 * own: a Debian that answers slowly, or a service that takes its time to stop, never holds the window. Names and descriptions are their
 * packages' words: drawn as text. */
#define DSV(w) (w)   /* (a word of DSV_ROWS: mktaskmgr.py looks that each is there) */
static GtkWidget *DSVB; static RuiTable *DSVT; static RuiJ *DSVJ; static guint DSVG; static int DSVN;   /* its place, its table, the last answer, which drawing it is for, how often looked at again */
typedef struct { guint g; RuiJ *j; char *path, *nm; int code; char err[300]; } DsvJob;
static void dsv_ask(int again);
static char *dsv_say(const char *en, const char *s) { char **v = g_strsplit(rui_tr(en), "{S}", 2), *r = g_strconcat(v[0], v[1] ? s : "", v[1] ? v[1] : "", NULL); g_strfreev(v); return r; }
static char *dsv_name(RuiJ *s) { const char *u = js(s, "unit"); return g_str_has_suffix(u, ".service") ? g_strndup(u, strlen(u) - 8) : g_strdup(u); }
static const char *dsv_state(RuiJ *s, int *on, int *busy)   /* (dsvState) */
{
	const char *a = js(s, "active"), *b = js(s, "sub"); *on = *busy = 0;
	if (!strcmp(a, "failed")) return DSV("Failed");
	if (!strcmp(a, "activating")) { *on = *busy = 1; return DSV("Starting"); }
	if (!strcmp(a, "deactivating")) { *busy = 1; return DSV("Stopping"); }
	if (strcmp(a, "active") && strcmp(a, "reloading")) return DSV("Not running");
	*on = 1; return !strcmp(b, "waiting") ? DSV("Waiting for its time") : !strcmp(b, "exited") || !strcmp(b, "elapsed") ? DSV("Finished") : DSV("Running");
}
static void dsv_post(DsvJob *j)
{
	RuiJ *r = NULL; char *t = NULL; j->code = rui_http("POST", j->path, NULL, 0, &t, NULL); r = t ? rui_jparse(t) : NULL; g_free(t);
	snprintf(j->err, sizeof j->err, "%s", js(r, j->code == 200 ? "message" : "error")); if (j->code != 200 && !*j->err) snprintf(j->err, sizeof j->err, j->code ? "rudolfd answered %d" : "rudolfd did not answer", j->code); rui_jfree(r);
}
static gboolean dsv_done(gpointer d)
{
	DsvJob *j = d; act_note("%s %d", j->path + 5, j->code);
	if (j->code != 200) { char *m = dsv_say(DSV("That did not work: {S}"), j->err); rui_notify(j->nm, m, 1); g_free(m); } else if (!strcmp(j->err, "busy")) rui_notify(j->nm, rui_tr(DSV("It is still stopping: a service may take its time.")), 0);
	g_free(j->path); g_free(j->nm); g_free(j); dsv_ask(0); return G_SOURCE_REMOVE;
}
static gpointer dsv_post_run(gpointer d) { dsv_post(d); g_idle_add(dsv_done, d); return NULL; }
static void dsv_allowed(int ok, void *d)
{
	DsvJob *j = d; if (ok == 1) { if (DSVB) gtk_widget_set_sensitive(DSVB, FALSE); g_thread_unref(g_thread_new("service", dsv_post_run, j)); return; }
	act_note("%s refused (administrator)", j->path + 5); g_free(j->path); g_free(j->nm); g_free(j); state_soon();
}
static void dsv_btn(long id, int which, void *d)
{
	(void)d; RuiJ *s = rui_jat(rui_jprop(DSVJ, "services"), (int)id); if (!s) return; int on, busy; dsv_state(s, &on, &busy);
	int own = rui_jbool(s, "own"), k = which & 15, stop = on && !k; DsvJob *j = g_new0(DsvJob, 1); char *u = g_uri_escape_string(js(s, "unit"), NULL, FALSE);
	j->path = g_strconcat(own ? "/api/debian/service-own" : "/api/debian/service", stop ? "?do=stop&unit=" : "?do=restart&unit=", u, NULL); j->nm = dsv_name(s); g_free(u);
	if (own) { dsv_allowed(1, j); return; }
	char *r = dsv_say(stop ? DSV("Stop “{S}” in Debian?") : on ? DSV("Restart “{S}” in Debian?") : DSV("Start “{S}” in Debian?"), j->nm); act_note("ask %s", r); rui_elevate_for(W, r, "debian/service", dsv_allowed, j); g_free(r); state_soon();
}
static gboolean dsv_later(gpointer g) { if (DSVB && GPOINTER_TO_UINT(g) == DSVG) dsv_ask(DSVN + 1); return G_SOURCE_REMOVE; }
static gboolean dsv_got(gpointer d)
{
	DsvJob *q = d; if (q->g != DSVG || !DSVB) { rui_jfree(q->j); g_free(q); return G_SOURCE_REMOVE; }
	rui_jfree(DSVJ); DSVJ = q->j; g_free(q); clear(DSVB); DSVT = NULL; gtk_widget_set_sensitive(DSVB, TRUE); RuiJ *l = rui_jprop(DSVJ, "services"); int n = rui_jlen(l), inc = rui_jbool(DSVJ, "incomplete"), wait = 0;
	if (n || inc) {
		GtkWidget *box = BOX; BOX = DSVB; h4(DSV("Services in Debian")); RuiTable *t = rui_table_new(4); rui_table_nohead(t, 1); rui_table_wrap(t, 1); for (int c = 0; c < 4; c++) rui_table_col(t, c, "", RUI_LEFT, 0);
		for (int i = 0; i < n; i++) {
			RuiJ *s = rui_jat(l, i); int on, busy; const char *w = dsv_state(s, &on, &busy), *ds = js(s, "desc"); wait |= busy; char *nm = dsv_name(s); if (!strcmp(ds, js(s, "unit"))) ds = "";
			char *de = rui_jbool(s, "own") ? g_strconcat(ds, *ds ? " · " : "", rui_tr(DSV("yours")), NULL) : g_strdup(ds), *st = rui_jbool(s, "enabled") ? g_strconcat(rui_tr(w), " · ", rui_tr(DSV("starts with Debian")), NULL) : g_strdup(rui_tr(w));
			const char *c[4] = { nm, de, st, "" }; int r = rui_table_add(t, c, i); rui_table_cell_bold(t, r, 0); rui_table_cell_style(t, r, 1, 1, 0);
			char *b = on ? g_strdup_printf("%s\n%s", rui_tr(DSV("Stop")), rui_tr(DSV("Restart"))) : busy ? NULL : g_strdup(rui_tr(DSV("Start"))); if (b) rui_table_set_button(t, r, 3, b, dsv_btn, NULL);
			g_free(b); g_free(nm); g_free(de); g_free(st);
		}
		rui_table_done(t); if (n) { add(rui_table_widget(t)); named("debsvc", rui_table_widget(t)); DSVT = t; }
		if (inc) add(rui_msg(DSV("Debian did not name all of its services.")));
		BOX = box; gtk_widget_show_all(DSVB);
	}
	if (wait && DSVN < 60) g_timeout_add(2000, dsv_later, GUINT_TO_POINTER(DSVG));
	state_soon(); return G_SOURCE_REMOVE;
}
static gpointer dsv_run(gpointer d) { DsvJob *j = d; j->j = rui_get("/api/debian/services"); g_idle_add(dsv_got, j); return NULL; }
static void dsv_ask(int again) { if (!DSVB) return; DSVN = again; DsvJob *j = g_new0(DsvJob, 1); j->g = ++DSVG; g_thread_unref(g_thread_new("services", dsv_run, j)); }
static void dsv_box(void) { DSVB = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0); add(DSVB); dsv_ask(0); }
static void dsv_gone(void) { DSVB = NULL; DSVT = NULL; DSVG++; }
/* for the tests: each service as it is shown, and where its buttons are */
static void dsv_state_lines(GString *s)
{
	if (!DSVB || !DSVT) return; int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); RuiJ *l = rui_jprop(DSVJ, "services");
	for (int i = 0; i < rui_jlen(l); i++) { int on, b; g_string_append_printf(s, "debsvc %d %s %s\n", i, js(rui_jat(l, i), "unit"), dsv_state(rui_jat(l, i), &on, &b));
		for (int k = 0; k < 2; k++) { GdkRectangle r; if (rui_table_button_rect(DSVT, i, 3, k, &r)) g_string_append_printf(s, "rect debsvc%d-%d %d %d %d %d\n", i, k, ox + r.x, oy + r.y, r.width, r.height); } }
}
