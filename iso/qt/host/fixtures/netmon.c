/* iso/qt/host/debsysbus165_t.sh: what GLib tells a program of the network, now and when it changes (GNetworkMonitor asks NetworkManager on the
 * system bus when there is one, the kernel when there is none).   netmon SECONDS   GPL-2.0-or-later */
#include <gio/gio.h>
#include <stdio.h>
#include <stdlib.h>
static void say(GNetworkMonitor *m) { printf("available=%d connectivity=%d metered=%d\n", g_network_monitor_get_network_available(m), g_network_monitor_get_connectivity(m), g_network_monitor_get_network_metered(m)); fflush(stdout); }
static void ch(GObject *m, GParamSpec *p, gpointer u) { (void)p; (void)u; say(G_NETWORK_MONITOR(m)); }
static gboolean end(gpointer l) { g_main_loop_quit(l); return FALSE; }
int main(int argc, char **argv)
{
	GNetworkMonitor *m = g_network_monitor_get_default(); GMainLoop *l = g_main_loop_new(NULL, FALSE); printf("%s\n", G_OBJECT_TYPE_NAME(m)); say(m);
	g_signal_connect(m, "notify::connectivity", G_CALLBACK(ch), NULL); g_timeout_add_seconds(argc > 1 ? atoi(argv[1]) : 1, end, l); g_main_loop_run(l); return 0;
}
