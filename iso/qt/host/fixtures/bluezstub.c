/* iso/qt/host/debsysbus165_t.sh's stand-in for bluetoothd: org.bluez on the bus DBUS_SYSTEM_BUS_ADDRESS names (the test's own). It answers
 * GetManagedObjects with the GVariant text in FILE (read each time), says PropertiesChanged on USR1, and writes every call it is sent to LOG,
 * so the test sees what reached it.   bluezstub FILE LOG      gcc bluezstub.c $(pkg-config --cflags --libs gio-2.0)   GPL-2.0-or-later */
#include <gio/gio.h>
#include <glib-unix.h>
#include <stdio.h>
#include <string.h>
static const char *F, *L; static GDBusConnection *B;
static GDBusMessage *seen(GDBusConnection *c, GDBusMessage *m, gboolean in, gpointer u)
{
	(void)u; if (!in || g_dbus_message_get_message_type(m) != G_DBUS_MESSAGE_TYPE_METHOD_CALL) return m;
	FILE *l = fopen(L, "a"); fprintf(l, "%s.%s %s\n", g_dbus_message_get_interface(m), g_dbus_message_get_member(m), g_dbus_message_get_path(m)); fclose(l);
	GDBusMessage *r; char *t = NULL; GVariant *v = NULL;
	if (!strcmp(g_dbus_message_get_member(m), "GetManagedObjects") && g_file_get_contents(F, &t, NULL, NULL) && (v = g_variant_parse(G_VARIANT_TYPE("a{oa{sa{sv}}}"), t, NULL, NULL, NULL))) { r = g_dbus_message_new_method_reply(m); g_dbus_message_set_body(r, g_variant_new_tuple(&v, 1)); }
	else r = g_dbus_message_new_method_error_literal(m, "org.bluez.Error.Failed", "the stand-in was asked to do something");
	g_dbus_connection_send_message(c, r, G_DBUS_SEND_MESSAGE_FLAGS_NONE, NULL, NULL); g_free(t); g_object_unref(r); g_object_unref(m); return NULL;
}
static gboolean changed(gpointer u) { (void)u; g_dbus_connection_emit_signal(B, NULL, "/org/bluez/hci0", "org.freedesktop.DBus.Properties", "PropertiesChanged", g_variant_new("(s@a{sv}@as)", "org.bluez.Adapter1", g_variant_new_array(G_VARIANT_TYPE("{sv}"), NULL, 0), g_variant_new_array(G_VARIANT_TYPE("s"), NULL, 0)), NULL); return TRUE; }
static void got(GDBusConnection *c, const char *n, gpointer u) { (void)c; (void)n; (void)u; puts("ready"); fflush(stdout); }
static void lost(GDBusConnection *c, const char *n, gpointer u) { (void)c; (void)n; (void)u; puts("lost"); fflush(stdout); }
int main(int argc, char **argv)
{
	if (argc != 3) return 2;
	F = argv[1]; L = argv[2]; if (!(B = g_bus_get_sync(G_BUS_TYPE_SYSTEM, NULL, NULL))) return 1;
	g_dbus_connection_add_filter(B, seen, NULL, NULL); g_bus_own_name_on_connection(B, "org.bluez", 0, got, lost, NULL, NULL); g_unix_signal_add(10, changed, NULL);
	g_main_loop_run(g_main_loop_new(NULL, FALSE)); return 0;
}
