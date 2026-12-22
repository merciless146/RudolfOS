/* textaa164.c - textaa164_t.sh's WebKitGTK view (1.6.4 Part 27): GTK's xft settings set as rudolf-native.c and rudolf-webkit.c
   set them (fcrgba.h's fc_rgba: the smoothing fontconfig asks for), a line of text on an opaque page ("plain") or in a layer of
   its own that is not opaque ("layer"); the screen's picture (ImageMagick's import: what X shows, as the comparisons take it)
   written as a PNG.   textaa164 plain|layer OUT.png */
#include <gtk/gtk.h>
#include <webkit2/webkit2.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../../sys/fcrgba.h"
static GtkWidget *W; static const char *OUT; static int RC = 1;   /* (OUT: no quote in it; the test's own path) */
static gboolean go(gpointer d)
{
	char c[600]; snprintf(c, sizeof c, "import -window root -crop 420x80+0+0 +repage '%s'", OUT);
	RC = system(c) == 0 ? 0 : 1; gtk_main_quit(); return FALSE;
}
static void ld(WebKitWebView *v, WebKitLoadEvent e, gpointer d) { if (e == WEBKIT_LOAD_FINISHED) g_timeout_add(1500, go, NULL); }
static gboolean late(gpointer d) { fprintf(stderr, "textaa164: no picture\n"); gtk_main_quit(); return FALSE; }
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	OUT = argv[2]; gtk_init(&argc, &argv);
	const char *rgba = fc_rgba(); printf("rgba %s\n", rgba); fflush(stdout);
	g_object_set(gtk_settings_get_default(), "gtk-xft-antialias", 1, "gtk-xft-hinting", 1, "gtk-xft-hintstyle", "hintslight", "gtk-xft-rgba", rgba, NULL);
	GtkWidget *win = gtk_window_new(GTK_WINDOW_TOPLEVEL); gtk_window_set_default_size(GTK_WINDOW(win), 420, 80);
	W = webkit_web_view_new(); gtk_container_add(GTK_CONTAINER(win), W); g_signal_connect(W, "load-changed", G_CALLBACK(ld), NULL);
	const char *st = !strcmp(argv[1], "layer") ? "will-change:transform" : "";
	char h[400]; snprintf(h, sizeof h, "<body style='margin:8px;background:#fff;font:15px sans-serif'><div style='%s'>The quick brown fox jumps over the lazy dog 0123</div></body>", st);
	webkit_web_view_load_html(WEBKIT_WEB_VIEW(W), h, NULL);
	gtk_widget_show_all(win); g_timeout_add(20000, late, NULL); gtk_main(); return RC;
}
