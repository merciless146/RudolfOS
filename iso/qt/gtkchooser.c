/* 1.6.3 (docs/plan-1.6.3.md Part 22, item 4): a GTK app's file dialog, as GTK 3 and GTK 4 apps make it (GtkFileChooserNative),
   for iso/qt/host/debportal163_t.sh: "gtkchooser open|save" prints "RESULT <path>" or "RESULT none". Built against GTK 3, or
   GTK 4 with -DGTK4. GPL-2.0-or-later. */
#include <gtk/gtk.h>
#include <stdio.h>
#include <string.h>
static int save;
static void report(GtkFileChooser *fc, int ok)
{
	if (!ok) { printf("RESULT none\n"); fflush(stdout); return; }
	GFile *f = gtk_file_chooser_get_file(fc); char *p = f ? g_file_get_path(f) : NULL;
	printf("RESULT %s\n", p ? p : "none"); fflush(stdout); g_free(p); if (f) g_object_unref(f);
}
#ifdef GTK4
static GMainLoop *loop;
static void on_response(GtkNativeDialog *d, int r, gpointer u) { (void)u; report(GTK_FILE_CHOOSER(d), r == GTK_RESPONSE_ACCEPT); g_main_loop_quit(loop); }
int main(int argc, char **argv)
{
	save = argc > 1 && !strcmp(argv[1], "save"); gtk_init(); loop = g_main_loop_new(NULL, FALSE);
	GtkFileChooserNative *n = gtk_file_chooser_native_new(save ? "Save" : "Open", NULL, save ? GTK_FILE_CHOOSER_ACTION_SAVE : GTK_FILE_CHOOSER_ACTION_OPEN, NULL, NULL);
	if (save) gtk_file_chooser_set_current_name(GTK_FILE_CHOOSER(n), "picture.png");
	g_signal_connect(n, "response", G_CALLBACK(on_response), NULL); gtk_native_dialog_show(GTK_NATIVE_DIALOG(n));
	g_main_loop_run(loop); return 0;
}
#else
int main(int argc, char **argv)
{
	save = argc > 1 && !strcmp(argv[1], "save"); gtk_init(&argc, &argv);
	GtkFileChooserNative *n = gtk_file_chooser_native_new(save ? "Save" : "Open", NULL, save ? GTK_FILE_CHOOSER_ACTION_SAVE : GTK_FILE_CHOOSER_ACTION_OPEN, NULL, NULL);
	if (save) gtk_file_chooser_set_current_name(GTK_FILE_CHOOSER(n), "picture.png");
	report(GTK_FILE_CHOOSER(n), gtk_native_dialog_run(GTK_NATIVE_DIALOG(n)) == GTK_RESPONSE_ACCEPT); return 0;
}
#endif
