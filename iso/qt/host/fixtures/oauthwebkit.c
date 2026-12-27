/* 1.6.5 (oauth165_t.sh, OA_WEB=1): an address opened in WebKitGTK, Lite's and Native's engine, as a page of its own: prints each address it comes to,
   the title of the last, and ends when that is DONE's (or after SECONDS).   oauthwebkit URL DONE SECONDS   (DISPLAY set; the system's own authorities) */
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
static const char *done; static int rc = 1;
static void loaded(WebKitWebView *v, WebKitLoadEvent e, gpointer d)
{
	(void)d; const char *u = webkit_web_view_get_uri(v); char *h = g_strndup(u ? u : "", strcspn(u ? u : "", "?"));
	if (e == WEBKIT_LOAD_COMMITTED) { g_print("%s\n", h); if (g_str_has_prefix(h, done)) { rc = 0; g_timeout_add(500, (GSourceFunc)gtk_main_quit, NULL); } }
	g_free(h);
}
static gboolean failed(WebKitWebView *v, WebKitLoadEvent e, char *u, GError *x, gpointer d) { (void)v; (void)e; (void)d; g_print("failed: %.60s: %s\n", u, x->message); return FALSE; }
static gboolean late(gpointer d) { (void)d; gtk_main_quit(); return FALSE; }
int main(int c, char **v)
{
	if (c < 4 || !gtk_init_check(&c, &v)) return 2;
	done = v[2]; GtkWidget *w = gtk_window_new(GTK_WINDOW_TOPLEVEL), *b = webkit_web_view_new_with_context(webkit_web_context_new_ephemeral());
	gtk_container_add(GTK_CONTAINER(w), b); gtk_window_set_default_size(GTK_WINDOW(w), 800, 600); g_signal_connect(b, "load-changed", G_CALLBACK(loaded), NULL); g_signal_connect(b, "load-failed", G_CALLBACK(failed), NULL);
	gtk_widget_show_all(w); webkit_web_view_load_uri(WEBKIT_WEB_VIEW(b), v[1]); g_timeout_add_seconds((guint)atoi(v[3]), late, NULL); gtk_main(); return rc;
}
