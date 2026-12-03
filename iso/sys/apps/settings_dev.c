/* rudolf-settings: Settings › Developer (1.6.3, docs/plan-1.6.3.md Part 15; the owner, 2026-11-30), as the page's settings25.js
 * developerPanel and dev63.js draw it: your publisher key (settings_usr.c usr_dev_sec, devkey59.js), Developer mode
 * (settings_sec.c sec_devm_sec, devmode59.js), trusted package keys (here: dev63.js's, its "Trust this key…" the page's own
 * dialog, pkg25.js pkgTrustKey, in a page of one action: "storgo pkgkey KEY"), the development link (sec_devl_sec,
 * devlink40.js), the developer tools (settings_apps.c apps_devtools_sec, tools56.js), Blitzen's (apps_blzdev_sec, blzdev60.js),
 * the desktop page (settings_about.c about_dev_sec). Every account sees it; for a standard account every control is shown
 * but not usable (p_all_insensitive), with one line saying so: rudolfd checks the administrator itself where it matters.
 * Also the pointers the old pages show (usr_moved) and Security's one line (dev_line). GPL-2.0-or-later. */
#include "settings.h"
static void ask(const char *a) { rui_shell(SW, a); set_note("%s", a); }
/* a .msg with Settings › Developer as its link: the whole line opens it */
static gboolean go_dev(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)w; (void)e; (void)d; set_note("link dev"); set_show("dev"); return TRUE; }
static GtkWidget *link_msg(const char *pre, double mt)
{
	char *a = g_markup_escape_text(pre, -1), *m = g_strdup_printf("\x03%s <span foreground=\"%s\" underline=\"single\">Settings › Developer</span>.", a, RUI.dark ? "#93c5fd" : "#0000ee");
	GtkWidget *w = p_msg_m(m, 0, mt, 0);   /* (a div.msg: the page's own colour) */ g_free(a); g_free(m);
	gtk_widget_add_events(w, GDK_BUTTON_PRESS_MASK); g_signal_connect(w, "button-press-event", G_CALLBACK(go_dev), NULL); return w;
}
void usr_moved(const char *what) { if (!strcmp(ROLE, "guest")) return; p_label_named("dev63moved", link_msg(what, 10)); }
/* Security: Developer mode's state and this build, and the way here */
void dev_line(void)
{
	p_h4("Developer mode"); RuiJ *s = rui_get("/api/sys/status"); GString *t = g_string_new(NULL);
	if (s && rui_jprop(s, "developer")) g_string_append(t, rui_jbool(s, "developer") ? "Developer mode is ON: updates signed by a developer’s key are installed too." : "Developer mode is off.");
	const char *sg = s ? rui_jstr(s, "signer") : NULL;
	if (sg && !strcmp(sg, "official")) g_string_append(t, " This system: Official Rudolf OS.");
	else if (sg && !strcmp(sg, "custom")) g_string_append_printf(t, " This system: Custom build (signed by key %.8s…).", set_jstr(s, "signerKey", ""));
	g_string_append(t, " Developer mode and the development link are in"); p_label_named("dev63sec", link_msg(t->str, 10)); g_string_free(t, TRUE); rui_jfree(s);
}
/* Trusted package keys */
static GtkWidget *PKE;
static int key_ok(const char *k) { if (strlen(k) != 44 || k[43] != '=') return 0; for (int i = 0; i < 43; i++) if (!g_ascii_isalnum(k[i]) && k[i] != '+' && k[i] != '/') return 0; return 1; }
static void on_pkt(GtkButton *b, gpointer d)
{
	(void)b; (void)d; const char *k = gtk_entry_get_text(GTK_ENTRY(PKE)); char *v = g_strstrip(g_strdup(k));
	if (!key_ok(v)) set_notify("Packages", "A key is 44 characters of base64, ending in =.", 1);
	else { char a[80]; snprintf(a, sizeof a, "storgo pkgkey %s", v); ask(a); }
	g_free(v);
}
static void pk_sec(void)
{
	p_h4("Trusted package keys"); RuiJ *s = rui_get("/api/pkg/status"); char *t;
	if (s && rui_jprop(s, "keys")) { int n = (int)rui_jnum(s, "keys", 0); t = g_strdup_printf("Packages are installed only when a trusted key signs them: %d %s trusted on this computer.", n, n == 1 ? "key is" : "keys are"); }
	else t = g_strdup("This Rudolf OS has no package manager.");
	p_label_named("pk63n", p_msg(t, 0)); g_free(t); rui_jfree(s);
	/* (dev63.js: the input width:100% of its 447 px cell plus its padding and border, 461 px; then a .msg of 13 px; the button straight
	   under it, on a line of its own, no .rmrow) */
	Cell *c = p_r2("Trust another key"); PKE = rui_entry("44 characters of base64"); gtk_widget_set_size_request(PKE, (int)(461 * RUI.z + .5), -1); c_add(c, PKE, 0, 0, 0); p_label_named("pk63k", PKE);
	c_line(c, 0); c_msg(c, "Only add a key from someone you trust: packages it signs can run on this computer.", 0);
	GtkWidget *b = rui_button("Trust this key…", 0); g_signal_connect(b, "clicked", G_CALLBACK(on_pkt), NULL); c_line(c, 0); c_add(c, b, 0, 0, 0); p_label_named("pk63a", b);
}
void page_dev(void)
{
	/* (the page's .sc is a flex column, its sections in DEV63_ORDER: each section's margins its own, never collapsing with the next;
	   Search finds them in the page's DOM order: the desktop page, Developer mode, the link, the tools, Blitzen's, the publisher key,
	   the package keys) */
	int adm = set_admin(); p_h3("Developer");
	if (!adm) { p_flex_break(0); p_label_named("dev63adm", p_msg_m("\x03<b>Only an administrator can change these.</b>", 1, 0, 0)); }
	p_flex_break(0); p_msg_m("What developers use: your publisher key, Developer mode, the keys packages are trusted by, the development link and the developer tools.", 0, 10, 13); p_flex_shrunk();
	if (strcmp(ROLE, "guest")) { p_flex_break(6); usr_dev_sec(); }
	p_flex_break(2); sec_devm_sec(); p_flex_break(7); pk_sec(); p_flex_break(3); sec_devl_sec(); p_flex_break(4); apps_devtools_sec(); p_flex_break(5); apps_blzdev_sec(); p_flex_break(1); about_dev_sec();
	if (!adm) p_all_insensitive();
}
