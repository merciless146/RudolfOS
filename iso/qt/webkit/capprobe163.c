/* Rudolf OS 1.6.3.261129 (checklist V1, V2, V3, V5): what the Native desktop's WebKit can capture and record on a given
   system. Loads URL in a WebKitGTK view set up for capture as rudolf-native's are (media stream and WebAudio on, every
   permission allowed, sys/capfix.h's script at document start in every frame) and quits when the page sets its title
   to "DONE ...", printing the title; or after SECONDS, printing "TIMEOUT" and the title so far. Built against
   webkit2gtk-4.1 and run on the image's own layer (a chroot) by iso/qt/webkit/capture163_ci.sh.
   CAPPROBE_NOFIX=1 leaves capfix.h's script out (to show what it is for).
     capprobe163 URL [SECONDS]      GPL-2.0-or-later. */
#include <webkit2/webkit2.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include "../../sys/capfix.h"
static gboolean on_perm(WebKitWebView *v, WebKitPermissionRequest *r, gpointer d) { (void)v; (void)d; webkit_permission_request_allow(r); return TRUE; }
static void on_title(WebKitWebView *v, GParamSpec *p, gpointer d)
{
	(void)p; (void)d; const char *t = webkit_web_view_get_title(v);
	if (t && !strncmp(t, "DONE ", 5)) { printf("%s\n", t); fflush(stdout); exit(0); }
}
static gboolean on_timeout(gpointer d) { const char *t = webkit_web_view_get_title(WEBKIT_WEB_VIEW(d)); printf("TIMEOUT %s\n", t ? t : ""); fflush(stdout); exit(2); }
int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "usage: capprobe163 URL [SECONDS]\n"); return 2; }
	gtk_init(&argc, &argv);
	GtkWidget *w = gtk_window_new(GTK_WINDOW_TOPLEVEL); gtk_window_set_default_size(GTK_WINDOW(w), 640, 480);
	WebKitUserContentManager *ucm = webkit_user_content_manager_new();
	const char *nofix = getenv("CAPPROBE_NOFIX");
	if (!nofix || strcmp(nofix, "1"))
		webkit_user_content_manager_add_script(ucm, webkit_user_script_new(CAPFIX_JS, WEBKIT_USER_CONTENT_INJECT_ALL_FRAMES, WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, NULL, NULL));
	WebKitWebView *v = WEBKIT_WEB_VIEW(webkit_web_view_new_with_user_content_manager(ucm));
	WebKitSettings *st = webkit_web_view_get_settings(v);
	g_object_set(st, "enable-javascript", TRUE, "enable-webaudio", TRUE, "enable-media-stream", TRUE, "enable-mediasource", TRUE, NULL);
	g_signal_connect(v, "permission-request", G_CALLBACK(on_perm), NULL);
	g_signal_connect(v, "notify::title", G_CALLBACK(on_title), NULL);
	gtk_container_add(GTK_CONTAINER(w), GTK_WIDGET(v)); gtk_widget_show_all(w);
	webkit_web_view_load_uri(v, argv[1]);
	g_timeout_add_seconds(argc > 2 ? atoi(argv[2]) : 30, on_timeout, v);
	gtk_main(); return 0;
}
