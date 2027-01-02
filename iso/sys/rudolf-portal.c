/* rudolf-portal: the desktop portal of Rudolf OS, on the desktop user's session bus.
 *
 * Linux apps (Flatpak, sandboxed or not) ask "the desktop" for a few things over D-Bus. This service
 * answers as org.freedesktop.portal.Desktop with Rudolf's own dialogs:
 *   FileChooser   OpenFile, SaveFile, SaveFiles  -> the Rudolf file dialog
 *   OpenURI       OpenURI, OpenFile, OpenDirectory -> Oracle / the browser window / Files
 *   Notification  AddNotification, RemoveNotification -> Rudolf notifications
 *   Settings      ReadAll, Read, ReadOne         -> colour scheme
 *   ProxyResolver Lookup                         -> the proxy set in Rudolf OS, or none (1.2.8)
 *   NetworkMonitor GetStatus, GetAvailable, ...   -> online (1.2.8)
 *   Secret        RetrieveSecret                 -> the app's own secret, for libsecret in a Flatpak sandbox (1.6.0)
 *   Inhibit       Inhibit                        -> the app keeps the screen on or the computer awake (1.6.0)
 * and as org.freedesktop.ScreenSaver and org.freedesktop.PowerManagement.Inhibit (Inhibit, UnInhibit), which apps
 * outside a sandbox ask (Chromium and Electron apps, SDL games, Steam, video players), 1.6.0.
 * and as org.gnome.keyring.SystemPrompter (gcr's prompter, 1.6.0): gnome-keyring-daemon's questions (a new keyring's
 * password, unlocking one) drawn by the desktop, the password handed back through gcr's secret exchange,
 * and as org.freedesktop.Notifications for apps that notify directly (libnotify),
 * and as com.feralinteractive.GameMode and the portal's GameMode for games (1.6.1: the processor's preference raised),
 * and it hears the apps' com.canonical.Unity.LauncherEntry progress for their taskbar buttons (1.6.2, plan-1.6.2 Part 25b).
 * Questions go to the desktop through rudolfd: a JSON file per request in /run/rudolf/portal/req,
 * the answer comes back in /run/rudolf/portal/resp. Files are handed over by path; a Flatpak app whose closed
 * space does not show that path gets the file through its own folder (1.6.5, hand_over below).
 * 1.6.0 (docs/plan-1.6.0.md Part 14): also, run by rudolfd as the signed-in account's user for Settings › Privacy ›
 * Saved passwords for apps:  rudolf-portal --keyring-list  (JSON: what the account's keyring and its Flatpak apps'
 * secrets hold, names only, never a secret) and  rudolf-portal --keyring-forget ID  (one of them removed).
 * Blitzen's developer tokens (1.6.0, Part 19):  --keyring-store KEY LABEL (stdin), --keyring-lookup KEY, --keyring-clear KEY; the sealed
 * sign-ins to Google, Microsoft and Dropbox the same way (1.6.5 Part 14), and all of them: --keyring-all oauth.
 * Oracle's own password manager (1.6.3, plan-1.6.3 Part 7):  --webpw list|get|set|del (the site, the user and the password on stdin).
 * 1.6.1 (plan-1.6.1 Part 26):  --keyring-fingerprints  (stdin: "B1 B2", two random bases from rudolfd) prints, for each
 * secret of the unlocked keyring and of the Flatpak apps' secrets, its length and two keyed fingerprints ("LEN H1 H2"),
 * never the secret: rudolfd's guards then hide that value wherever Blitzen would show or send it.
 * Copyright (C) 2026 the Rudolf OS authors. SPDX-License-Identifier: GPL-2.0-or-later */
#include <gio/gio.h>
#include <gio/gunixfdlist.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <sys/random.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/inotify.h>
#include <dirent.h>
#include <time.h>
#include <glib-unix.h>
#include <math.h>
#include <openssl/bn.h>
#include <openssl/evp.h>
#include <openssl/kdf.h>
#include <openssl/rand.h>
#include <openssl/crypto.h>
#include "rudolf-secrets.h"   /* 1.6.1 (plan-1.6.1 Part 26): the fingerprints of --keyring-fingerprints */

#define DIR_ "/run/rudolf/portal"
static GDBusConnection *BUS;
static guint SEQ;

typedef struct { char *id, *sender, *path; guint reg, watch; int dialog, save, handed; } pending;
static GList *PENDING;

static void jstr(GString *s, const char *v)
{
	g_string_append_c(s, '"');
	for (const unsigned char *p = (const unsigned char *)(v ? v : ""); *p; p++) {
		if (*p == '"' || *p == '\\') { g_string_append_c(s, '\\'); g_string_append_c(s, *p); }
		else if (*p < 0x20) g_string_append_printf(s, "\\u%04x", *p);
		else g_string_append_c(s, *p);
	}
	g_string_append_c(s, '"');
}
/* (1.6.4) the process behind a D-Bus caller. A Debian program, with an account signed in, comes through rudolf-debian's go-between
   ("debian-bus": libdbus inside Debian signs in as 1000, which the account's bus refuses; the go-between gives the account's
   number), so the bus names the go-between's process: the program's own is in rudolf-debian's note for that connection
   (/run/rudolf/debian/bus/UNIQUE-NAME), taken only when the go-between is the account's own and the program is too, in another
   process namespace (Debian's). 0: not known. */
#define DEBIAN_BUS_MAP "/run/rudolf/debian/bus"
/* a process's real user and how many process namespaces deep it is (its NSpid line: /proc/PID/status, readable where
   /proc/PID/ns is not, for a process in another user namespace) */
static int proc_ids(guint32 pid, guint32 *uid, int *depth)
{
	char p[64], *t = NULL; snprintf(p, sizeof p, "/proc/%u/status", pid); if (!g_file_get_contents(p, &t, NULL, NULL)) return -1;
	const char *u = strstr(t, "\nUid:"), *n = strstr(t, "\nNSpid:"); int d = 0;
	if (n) { const char *e = strchr(n + 1, '\n'); for (const char *c = n + 7; *c && (!e || c < e); ) { while (*c == ' ' || *c == '\t') c++; if (!*c || (e && c >= e)) break; d++; while (*c && *c != ' ' && *c != '\t' && *c != '\n') c++; } }
	int ok = u != NULL; if (ok) *uid = (guint32)strtoul(u + 5, NULL, 10); *depth = d; g_free(t); return ok ? 0 : -1;
}
static guint32 sender_pid(const char *sender)
{
	GVariant *r = g_dbus_connection_call_sync(BUS, "org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "GetConnectionUnixProcessID",
		g_variant_new("(s)", sender), G_VARIANT_TYPE("(u)"), 0, 2000, NULL, NULL);
	if (!r) return 0;
	guint32 pid; g_variant_get(r, "(u)", &pid); g_variant_unref(r);
	char p[300], b[64] = ""; snprintf(p, sizeof p, "/proc/%u/comm", pid); int f = open(p, O_RDONLY | O_CLOEXEC);
	if (f >= 0) { ssize_t n = read(f, b, sizeof b - 1); if (n > 0) b[n] = 0; close(f); }
	guint32 gu = 0, qu = 0; int gd = 0, qd = 0, md = 0;
	if (strcmp(b, "debian-bus\n") || proc_ids(pid, &gu, &gd) || gu != getuid()) return pid;
	for (const char *c = sender; *c; c++) if (!(*c == ':' || *c == '.' || (*c >= '0' && *c <= '9'))) return pid;
	snprintf(p, sizeof p, DEBIAN_BUS_MAP "/%s", sender); char *t = NULL;
	if (!g_file_get_contents(p, &t, NULL, NULL)) return pid;
	guint32 q = (guint32)strtoul(t, NULL, 10); g_free(t);
	/* (the program: the account's own, and deeper in process namespaces than this portal: Debian's) */
	if (q <= 1 || proc_ids(q, &qu, &qd) || qu != getuid() || proc_ids((guint32)getpid(), &qu, &md) || qd <= md) return pid;
	return q;
}
/* the app behind a D-Bus caller: the Flatpak app ID from its sandbox's /.flatpak-info */
static char *caller_app(const char *sender)
{
	guint32 pid = sender_pid(sender); if (!pid) return g_strdup("");
	char path[64], *text = NULL; snprintf(path, sizeof path, "/proc/%u/root/.flatpak-info", pid);
	char *app = NULL;
	if (g_file_get_contents(path, &text, NULL, NULL)) {
		GKeyFile *k = g_key_file_new(); if (g_key_file_load_from_data(k, text, -1, 0, NULL)) app = g_key_file_get_string(k, "Application", "name", NULL); g_key_file_free(k); g_free(text);
	}
	return app ? app : g_strdup("");
}
/* 1.6.0: the question for the desktop, readable by its owner only (rudolfd reads it as root): since 1.5.9 an account's
   programs have their own portal as the account's Linux user, which writes into the same folder (made writable for them,
   sticky and not listable: rudolfd-users.inc, the session). Before, that portal could not write there and every request
   of an account's programs was lost without a word (xdg-open's links, Flatpak apps' file dialogs); now a request that
   cannot be left is said, in the log and to the caller. */
static int write_request(const char *id, GString *json)
{
	char tmp[256], f[256]; snprintf(f, sizeof f, DIR_ "/req/%s.json", id); snprintf(tmp, sizeof tmp, "%s.tmp", f);
	GError *e = NULL;
	if (g_file_set_contents_full(tmp, json->str, (gssize)json->len, G_FILE_SET_CONTENTS_CONSISTENT, 0600, &e) && !rename(tmp, f)) return 0;
	g_printerr("rudolf-portal: the desktop could not be asked (%s: %s)\n", f, e ? e->message : g_strerror(errno)); g_clear_error(&e); unlink(tmp);
	return -1;
}
static const char *opt_s(GVariant *o, const char *k) { const char *v = NULL; if (o) g_variant_lookup(o, k, "&s", &v); return v; }
static int opt_b(GVariant *o, const char *k) { gboolean v = FALSE; if (o) g_variant_lookup(o, k, "b", &v); return v; }
static char *opt_ay(GVariant *o, const char *k) { GVariant *v = o ? g_variant_lookup_value(o, k, G_VARIANT_TYPE_BYTESTRING) : NULL; char *s = v ? g_strdup(g_variant_get_bytestring(v)) : NULL; if (v) g_variant_unref(v); return s; }

/* ---------------- Request objects: the app waits for their Response signal */
/* 1.6.0 (the owner's Vivobook, Sober force-quit while it waited): a file dialog whose app is gone (it left the bus: ended,
   force-quit, crashed) or that the app closed (Request.Close) is withdrawn: its file goes from the desktop's list, so no
   dialog is shown for an app that is not there any more, and an open one closes (the page sees its request gone). (Not
   a link or a file to open: xdg-open and other short-lived callers leave at once and their link still opens) */
static void req_free(pending *q)
{
	char f[256]; snprintf(f, sizeof f, DIR_ "/req/%s.json", q->id); unlink(f); snprintf(f, sizeof f, DIR_ "/resp/%s.json", q->id); unlink(f);
	if (q->watch) g_bus_unwatch_name(q->watch);
	if (q->reg) g_dbus_connection_unregister_object(BUS, q->reg);
	PENDING = g_list_remove(PENDING, q); g_free(q->id); g_free(q->sender); g_free(q->path); g_free(q);
}
static gboolean req_gone_idle(gpointer u) { pending *q = u; if (g_list_find(PENDING, q)) req_free(q); return G_SOURCE_REMOVE; }
static void req_vanished(GDBusConnection *c, const char *name, gpointer u)
{
	(void)c; pending *q = u; if (!g_list_find(PENDING, q)) return;
	fprintf(stderr, "rudolf-portal: %s left before its question %s was answered: withdrawn\n", name, q->id);
	g_idle_add(req_gone_idle, q);   /* (not from inside the watcher's own callback) */
}
static void req_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)iface; (void)p; (void)u;
	/* Close: the app no longer wants its answer (it closed its own dialog's parent, or it is quitting): withdrawn */
	if (!strcmp(method, "Close")) for (GList *l = PENDING; l; l = l->next) { pending *q = l->data;
		if (q->dialog && !strcmp(q->path, path) && !g_strcmp0(q->sender, sender)) { fprintf(stderr, "rudolf-portal: question %s closed by its app: withdrawn\n", q->id); g_idle_add(req_gone_idle, q); break; } }
	g_dbus_method_invocation_return_value(inv, NULL);
}
static const GDBusInterfaceVTable REQ_VT = {req_method, NULL, NULL, {0}};
static GDBusNodeInfo *REQ_INFO;
static char *request_path(const char *sender, GVariant *opts)
{
	char *s = g_strdup(sender + 1); for (char *c = s; *c; c++) if (*c == '.') *c = '_';
	const char *tok = opt_s(opts, "handle_token"); char gen[32]; if (!tok) { snprintf(gen, sizeof gen, "rudolf%u", ++SEQ); tok = gen; }
	char *p = g_strdup_printf("/org/freedesktop/portal/desktop/request/%s/%s", s, tok); g_free(s); return p;
}
/* starts a request: registers the Request object, writes the question for the desktop */
/* 1.6.1: the Lite desktop itself (rudolf-webkit) asking for a file dialog: it would be drawn in the desktop's own page,
   which GTK holds while its dialog is open, so nothing could answer it and the computer seemed frozen (the Vivobook,
   2026-11-17: only the power button got out). rudolf-webkit no longer asks (its pages' downloads and file pickers are
   the desktop's own); should anything in it still ask, the answer is "cancelled" at once */
/* 1.6.0 (the owner's Vivobook, 2026-11-18, Standard: saving a Gmail attachment from Oracle froze the desktop; Task Manager came
   up behind the dialog and nothing answered; "This is a serious issue and can't ship in 1.6's finished build") the same with
   Standard's desktop browser: Oracle's real tabs are its tabs, so a Save dialog it asks for was drawn in the desktop's own page
   while Chromium held that window for its dialog. Its own: 2 the Standard desktop's Chromium (the browser started with
   --rudolf-kiosk, and its processes), 1 the Lite desktop (rudolf-webkit), 0 another program. (RUDOLF_PORTAL_DESKTOP_EXE:
   the tests' stand-in counts as the desktop's browser) */
static int from_own_desktop(const char *sender)
{
	guint32 pid = sender_pid(sender); if (!pid) return 0;
	char path[64], exe[256]; snprintf(path, sizeof path, "/proc/%u/exe", pid);
	ssize_t n = readlink(path, exe, sizeof exe - 1); if (n <= 0) return 0; exe[n] = 0;
	if (!strcmp(exe, "/usr/bin/rudolf-webkit")) return 1;
	const char *te = getenv("RUDOLF_PORTAL_DESKTOP_EXE"); if (te && *te && !strcmp(exe, te)) return 2;
	if (strcmp(exe, "/opt/chromium/chrome")) return 0;
	/* (the browser process, or one of its own: their command lines carry the desktop's flag or its profile) */
	snprintf(path, sizeof path, "/proc/%u/cmdline", pid); char *cl = NULL; gsize ln = 0; int own = 0;
	if (g_file_get_contents(path, &cl, &ln, NULL)) { for (gsize i = 0; i + 1 < ln; i++) if (!cl[i]) cl[i] = ' ';
		own = strstr(cl, "--rudolf-kiosk") || strstr(cl, "/.rudolf-browser"); g_free(cl); }
	return own ? 2 : 0;
}
/* the Standard desktop's browser saving (an attachment, a download it asked where to put): to Downloads, at once, under the
   name it suggested (another if that is taken), and the desktop told where it went; nothing drawn that would freeze it */
typedef struct { pending *q; char *uri; } saved;
static gboolean saved_now(gpointer d)
{
	saved *sv = d; GVariantBuilder res; g_variant_builder_init(&res, G_VARIANT_TYPE("a{sv}")); const char *uris[] = { sv->uri, NULL };
	g_variant_builder_add(&res, "{sv}", "uris", g_variant_new_strv(uris, -1));
	if (g_list_find(PENDING, sv->q)) { g_dbus_connection_emit_signal(BUS, sv->q->sender, sv->q->path, "org.freedesktop.portal.Request", "Response", g_variant_new("(ua{sv})", 0, &res), NULL); req_free(sv->q); }
	else g_variant_builder_clear(&res);
	g_free(sv->uri); g_free(sv); return G_SOURCE_REMOVE;
}
static void save_to_downloads(GDBusMethodInvocation *inv, const char *sender, GVariant *opts)
{
	const char *nm = opt_s(opts, "current_name"); char base[200]; snprintf(base, sizeof base, "%s", nm && *nm && !strchr(nm, '/') && strcmp(nm, ".") && strcmp(nm, "..") ? nm : "download");
	char *dir = g_build_filename(g_get_home_dir(), "Downloads", NULL), *f = g_build_filename(dir, base, NULL); g_mkdir_with_parents(dir, 0755);
	const char *dot = strrchr(base, '.'); int stem = dot && dot != base ? (int)(dot - base) : (int)strlen(base);
	for (int i = 2; g_file_test(f, G_FILE_TEST_EXISTS) && i < 1000; i++) { g_free(f); char b2[240]; snprintf(b2, sizeof b2, "%.*s (%d)%s", stem, base, i, base + stem); f = g_build_filename(dir, b2, NULL); }
	char *uri = g_filename_to_uri(f, NULL, NULL);
	pending *q = g_new0(pending, 1);
	q->id = g_strdup_printf("%ld-%u", (long)getpid(), ++SEQ); q->sender = g_strdup(sender); q->path = request_path(sender, opts);
	q->reg = g_dbus_connection_register_object(BUS, q->path, REQ_INFO->interfaces[0], &REQ_VT, NULL, NULL, NULL);
	PENDING = g_list_append(PENDING, q);
	g_dbus_method_invocation_return_value(inv, g_variant_new("(o)", q->path));
	saved *sv = g_new0(saved, 1); sv->q = q; sv->uri = g_strdup(uri); g_timeout_add(100, saved_now, sv);   /* (as cancel_request: after the reply) */
	fprintf(stderr, "rudolf-portal: a Save asked by the Standard desktop's browser: to %s (no dialog: it would freeze the desktop)\n", f);
	GString *j = g_string_new("{\"app\":\"\",\"kind\":\"notify\",\"title\":\"Saved to Downloads\",\"body\":"); char *bn = g_path_get_basename(f); jstr(j, bn); g_free(bn); g_string_append(j, "}");
	char rid[48]; snprintf(rid, sizeof rid, "n%ld-%u", (long)getpid(), ++SEQ); write_request(rid, j); g_string_free(j, TRUE);
	g_free(uri); g_free(f); g_free(dir);
}
static gboolean cancel_now(gpointer d)
{
	pending *q = d; GVariantBuilder res; g_variant_builder_init(&res, G_VARIANT_TYPE("a{sv}"));
	g_dbus_connection_emit_signal(BUS, q->sender, q->path, "org.freedesktop.portal.Request", "Response", g_variant_new("(ua{sv})", 1, &res), NULL);
	req_free(q); return G_SOURCE_REMOVE;
}
static void cancel_request(GDBusMethodInvocation *inv, const char *sender, GVariant *opts)
{
	pending *q = g_new0(pending, 1);
	q->id = g_strdup_printf("%ld-%u", (long)getpid(), ++SEQ); q->sender = g_strdup(sender); q->path = request_path(sender, opts);
	q->reg = g_dbus_connection_register_object(BUS, q->path, REQ_INFO->interfaces[0], &REQ_VT, NULL, NULL, NULL);
	PENDING = g_list_append(PENDING, q);
	g_dbus_method_invocation_return_value(inv, g_variant_new("(o)", q->path));
	g_timeout_add(100, cancel_now, q);
}
static void ask_desktop(GDBusMethodInvocation *inv, const char *sender, GVariant *opts, GString *json, int dialog)
{
	pending *q = g_new0(pending, 1);
	q->id = g_strdup_printf("%ld-%u", (long)getpid(), ++SEQ); q->sender = g_strdup(sender); q->path = request_path(sender, opts);
	if (write_request(q->id, json)) {
		g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.Failed", "the desktop could not be asked (no account signed in, or its folder for questions is not there)");
		g_free(q->id); g_free(q->sender); g_free(q->path); g_free(q); return;
	}
	q->reg = g_dbus_connection_register_object(BUS, q->path, REQ_INFO->interfaces[0], &REQ_VT, NULL, NULL, NULL);
	PENDING = g_list_append(PENDING, q);
	q->dialog = dialog != 0; q->save = dialog == 2; if (dialog) q->watch = g_bus_watch_name_on_connection(BUS, sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, req_vanished, q, NULL);
	g_dbus_method_invocation_return_value(inv, g_variant_new("(o)", q->path));
}
/* reads {"response":N,"uris":["…",…]} written by the desktop (through rudolfd) */
static void parse_answer(const char *t, guint32 *code, GPtrArray *uris)
{
	const char *r = strstr(t, "\"response\""); *code = 2;
	if (r && (r = strchr(r, ':'))) *code = (guint32)strtoul(r + 1, NULL, 10);
	const char *a = strstr(t, "\"uris\""); if (!a || !(a = strchr(a, '['))) return;
	for (const char *p = a + 1; *p && *p != ']';) {
		if (*p != '"') { p++; continue; }
		GString *v = g_string_new(NULL); p++;
		while (*p && *p != '"') {
			if (*p == '\\' && p[1]) { p++; if (*p == 'u') { unsigned c = (unsigned)strtoul((char[]){p[1], p[2], p[3], p[4], 0}, NULL, 16); g_string_append_unichar(v, c); p += 4; } else g_string_append_c(v, *p == 'n' ? '\n' : *p); }
			else g_string_append_c(v, *p);
			p++;
		}
		if (*p) p++;
		g_ptr_array_add(uris, g_string_free(v, FALSE));
	}
}
/* ---------------- 1.6.5 (the owner's Asus, 2027-01-01 23:23 CT: a photo chosen in Discord: "file cannot be empty"): a Flatpak app's
   closed space holds its own folder and what its permissions name, so the path of a chosen file is often nothing there, and an account's
   /home/rudolf/... never is (the app's home is the account's own). Elsewhere Flatpak's document portal lends the one file; here the
   portal does, when the app answering cannot see the file itself:
     - the account's own path when the app sees that (HOME/Pictures/x for /home/rudolf/Pictures/x): nothing is copied
     - else a copy in the app's own folder (HOME/.var/app/APP/cache/rudolf-files/RANDOM/NAME), which every Flatpak app sees
     - a file to save: a place there, and what the app writes is brought to where the person chose, each time it is written
     - an opened file the app writes (an editor's Save): brought back too, never over an original that changed meanwhile (then beside it)
   The app gets that one file, nothing beside it. Its folder is the app's to change, so nothing there is followed through a link.
   The copies go a minute after the app leaves the bus; older ones than a day when another is made, or when the portal starts. */
#define HAND_DIR "rudolf-files"
typedef struct { char *app, *sender, *dir, *name, *target; int dfd, ino; guint src, watch, end; int save, busy, again, gone; struct timespec cm, om; off_t csz; } hand;
static GList *HANDS;
static int same_file(const char *a, const char *b) { struct stat x, y; return !stat(a, &x) && !stat(b, &y) && x.st_dev == y.st_dev && x.st_ino == y.st_ino; }
static int ts_eq(struct timespec a, struct timespec b) { return a.tv_sec == b.tv_sec && a.tv_nsec == b.tv_nsec; }
/* the Flatpak app of a caller and a process inside its space (the caller itself is Flatpak's go-between for the bus, whose own space is
   another: Flatpak's note of the instance names the app's); NULL: not a Flatpak app */
static char *hand_app(const char *sender, guint32 *in)
{
	guint32 pid = sender_pid(sender); *in = 0; if (!pid) return NULL;
	char p[200], *t = NULL, *app = NULL, *id = NULL; snprintf(p, sizeof p, "/proc/%u/root/.flatpak-info", pid);
	if (!g_file_get_contents(p, &t, NULL, NULL)) return NULL;
	GKeyFile *k = g_key_file_new();
	if (g_key_file_load_from_data(k, t, -1, 0, NULL)) { app = g_key_file_get_string(k, "Application", "name", NULL); id = g_key_file_get_string(k, "Instance", "instance-id", NULL); }
	g_key_file_free(k); g_free(t);
	if (app && (!*app || *app == '.' || strlen(app) > 200 || strspn(app, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-") != strlen(app))) { g_free(app); app = NULL; }
	if (app && id && *id && strspn(id, "0123456789") == strlen(id)) {
		char *f = g_build_filename(g_get_user_runtime_dir(), ".flatpak", id, "bwrapinfo.json", NULL); t = NULL;
		if (g_file_get_contents(f, &t, NULL, NULL)) { const char *c = strstr(t, "\"child-pid\""); if (c && (c = strchr(c, ':'))) *in = (guint32)strtoul(c + 1, NULL, 10); g_free(t); }
		g_free(f);
	}
	g_free(id); return app;
}
/* does the app see this very file (or folder) at this path? (w: and may it write there?) */
static int hand_seen(guint32 in, const char *path, int w)
{
	if (!in) return 0;
	char *r = g_strdup_printf("/proc/%u/root%s", in, path); int ok = same_file(path, r); struct statvfs v;
	if (ok && w && (statvfs(r, &v) || (v.f_flag & ST_RDONLY))) ok = 0;
	g_free(r); return ok;
}
/* (a folder inside the app's own: made if missing, never through a link) */
static int hand_cd(int at, const char *n, int make)
{
	if (make && mkdirat(at, n, 0700) && errno != EEXIST) { close(at); return -1; }
	int d = openat(at, n, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(at); return d;
}
static int hand_base(const char *app, int make)
{
	int d = open(g_get_home_dir(), O_RDONLY | O_DIRECTORY | O_CLOEXEC); const char *s[] = { ".var", "app", app, "cache", HAND_DIR };
	for (int i = 0; i < 5 && d >= 0; i++) d = hand_cd(d, s[i], make);
	return d;
}
/* one copy's folder emptied and removed (its files; the app's own folders in it, if it made any, stay with it) */
static void hand_rm(int base, const char *n)
{
	int d = openat(base, n, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) return;
	DIR *D = fdopendir(d); if (!D) { close(d); return; }
	struct dirent *e; while ((e = readdir(D))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) unlinkat(d, e->d_name, 0);
	closedir(D); unlinkat(base, n, AT_REMOVEDIR);
}
static void hand_sweep(const char *app)
{
	int b = hand_base(app, 0); if (b < 0) return;
	DIR *D = fdopendir(dup(b)); struct dirent *e; time_t now = time(NULL);
	while (D && (e = readdir(D))) { struct stat st; if (*e->d_name == '.' || fstatat(b, e->d_name, &st, AT_SYMLINK_NOFOLLOW) || !S_ISDIR(st.st_mode) || now - st.st_mtime < 86400) continue;
		int live = 0; for (GList *l = HANDS; l; l = l->next) if (!strcmp(((hand *)l->data)->dir, e->d_name)) live = 1;
		if (!live) hand_rm(b, e->d_name); }
	if (D) closedir(D);
	close(b);
}
static void hand_start(void)
{
	char *p = g_build_filename(g_get_home_dir(), ".var", "app", NULL); GDir *d = g_dir_open(p, 0, NULL); const char *n;
	while (d && (n = g_dir_read_name(d))) if (*n != '.') hand_sweep(n);
	if (d) g_dir_close(d);
	g_free(p);
}
static int copy_fd(int from, int to)
{
	static const size_t B = 1 << 20; char *b = g_malloc(B); ssize_t n; int ok = 1;
	while (ok && (n = read(from, b, B)) != 0) { if (n < 0) { if (errno == EINTR) continue; ok = 0; break; }
		for (ssize_t o = 0; o < n; ) { ssize_t w = write(to, b + o, (size_t)(n - o)); if (w < 0) { if (errno == EINTR) continue; ok = 0; break; } o += w; } }
	g_free(b); return ok ? 0 : -1;
}
static void hand_tell(const char *title, const char *body)
{
	GString *j = g_string_new("{\"app\":\"\",\"kind\":\"notify\",\"title\":"); jstr(j, title); g_string_append(j, ",\"body\":"); jstr(j, body); g_string_append(j, "}");
	char rid[48]; snprintf(rid, sizeof rid, "n%ld-%u", (long)getpid(), ++SEQ); write_request(rid, j); g_string_free(j, TRUE);
}
static void hand_free(hand *h)
{
	if (h->src) g_source_remove(h->src);
	if (h->end) g_source_remove(h->end);
	if (h->watch) g_bus_unwatch_name(h->watch);
	if (h->ino >= 0) close(h->ino);
	if (h->dfd >= 0) close(h->dfd);
	int b = hand_base(h->app, 0); if (b >= 0) { hand_rm(b, h->dir); close(b); }
	HANDS = g_list_remove(HANDS, h); g_free(h->app); g_free(h->sender); g_free(h->dir); g_free(h->name); g_free(h->target); g_free(h);
}
static gboolean hand_end(gpointer u) { hand *h = u; if (h->busy) return G_SOURCE_CONTINUE; h->end = 0; hand_free(h); return G_SOURCE_REMOVE; }
static void hand_vanished(GDBusConnection *c, const char *n, gpointer u)
{
	(void)c; (void)n; hand *h = u; const char *s = getenv("RUDOLF_PORTAL_HAND_KEEP"); if (!h->end) h->end = g_timeout_add_seconds(s && *s ? (guint)atoi(s) : 60, hand_end, h);
}
/* what the app wrote, brought to where the person chose: whole under a name of its own first, then in the place at once */
static void hand_back_run(GTask *t, gpointer s, gpointer d, GCancellable *c)
{
	(void)s; (void)c; hand *h = d; struct stat st, os; int rc = 0;
	int f = openat(h->dfd, h->name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
	if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode) || (st.st_size == h->csz && ts_eq(st.st_mtim, h->cm))) { if (f >= 0) close(f); g_task_return_int(t, 0); return; }
	char *dir = g_path_get_dirname(h->target), *bn = g_path_get_basename(h->target), *to = g_strdup(h->target);
	if (!h->save && (stat(h->target, &os) || !ts_eq(os.st_mtim, h->om))) {   /* the original changed or went meanwhile: beside it */
		const char *dot = strrchr(bn, '.'); int stem = dot && dot != bn ? (int)(dot - bn) : (int)strlen(bn);
		for (int i = 2; i < 1000 && g_file_test(to, G_FILE_TEST_EXISTS); i++) { g_free(to); to = g_strdup_printf("%s/%.*s (%d)%s", dir, stem, bn, i, bn + stem); }
	}
	char *tmp = g_strdup_printf("%s/.rudolf-%08x.part", dir, g_random_int());
	mode_t m = !stat(to, &os) ? os.st_mode & 0777 : 0644;
	int o = open(tmp, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (o < 0 || copy_fd(f, o) || fchmod(o, m) || fsync(o) || close(o) || rename(tmp, to)) { rc = errno ? errno : EIO; unlink(tmp); }
	else { if (strcmp(to, h->target)) { g_free(h->target); h->target = to; to = NULL; } h->csz = st.st_size; h->cm = st.st_mtim; if (!stat(h->target, &os)) h->om = os.st_mtim; rc = -1; }
	close(f); g_free(tmp); g_free(to); g_free(dir); g_free(bn); g_task_return_int(t, rc);
}
static void hand_back(hand *h);
static void hand_back_done(GObject *o, GAsyncResult *r, gpointer u)
{
	(void)o; hand *h = u; int rc = (int)g_task_propagate_int(G_TASK(r), NULL); h->busy = 0;
	if (rc > 0) { fprintf(stderr, "rudolf-portal: what %s saved could not be brought to its place: %s\n", h->app, g_strerror(rc)); char *bn = g_path_get_basename(h->target), *b = g_strdup_printf("%s: %s", bn, g_strerror(rc)); hand_tell("A file could not be saved", b); g_free(b); g_free(bn); }
	else if (rc < 0) fprintf(stderr, "rudolf-portal: what %s saved was brought to its place\n", h->app);
	if (h->again) { h->again = 0; hand_back(h); }
}
static void hand_back(hand *h)
{
	if (h->busy) { h->again = 1; return; }
	h->busy = 1; GTask *t = g_task_new(NULL, NULL, hand_back_done, h); g_task_set_task_data(t, h, NULL); g_task_run_in_thread(t, hand_back_run); g_object_unref(t);
}
static gboolean hand_event(gint fd, GIOCondition c, gpointer u)
{
	(void)c; hand *h = u; char b[4096] __attribute__((aligned(__alignof__(struct inotify_event)))); ssize_t n; int hit = 0;
	while ((n = read(fd, b, sizeof b)) > 0) for (char *p = b; p < b + n; ) { struct inotify_event *e = (struct inotify_event *)p; if (e->len && !strcmp(e->name, h->name)) hit = 1; p += sizeof *e + e->len; }
	if (hit) hand_back(h);
	return G_SOURCE_CONTINUE;
}
/* an answer on its way to a Flatpak app: each file made one it can use (in a thread: a large one takes its time), then the answer */
typedef struct { char *id, *sender, *app; guint32 in, code; int save, fail; GPtrArray *uris; GList *made; } handing;
static char *hand_one(handing *g, const char *uri)
{
	char *path = g_filename_from_uri(uri, NULL, NULL); if (!path) return g_strdup(uri);
	const char *home = g_get_home_dir(); char *mine = NULL, *out = NULL;
	if (g_str_has_prefix(path, "/home/rudolf/") && strcmp(home, "/home/rudolf")) mine = g_build_filename(home, path + 13, NULL);
	char *pd = g_path_get_dirname(path), *md = mine ? g_path_get_dirname(mine) : NULL; struct stat st;
	if (g->save) { if (mine && same_file(pd, md) && hand_seen(g->in, md, 1)) out = g_filename_to_uri(mine, NULL, NULL); else if (hand_seen(g->in, pd, 1)) out = g_strdup(uri); }
	else { if (mine && same_file(path, mine) && hand_seen(g->in, mine, 0)) out = g_filename_to_uri(mine, NULL, NULL); else if (hand_seen(g->in, path, 0)) out = g_strdup(uri); }
	int have = !stat(path, &st);
	if (!out && !g->save && (!have || !S_ISREG(st.st_mode))) out = g_strdup(uri);   /* (a folder, or nothing there: as it was) */
	if (!out) {
		hand *h = g_new0(hand, 1); h->dfd = h->ino = -1; h->app = g_strdup(g->app); h->sender = g_strdup(g->sender); h->save = g->save; h->target = g_strdup(path); h->name = g_path_get_basename(path);
		h->dir = g_strdup_printf("%08x%08x", g_random_int(), g_random_int()); h->csz = -1;
		int b = hand_base(g->app, 1), ok = b >= 0 && !mkdirat(b, h->dir, 0700); if (ok) h->dfd = openat(b, h->dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		if (b >= 0) close(b);
		ok = h->dfd >= 0;
		if (ok && !g->save) {
			struct statvfs v; int f = open(path, O_RDONLY | O_NONBLOCK | O_CLOEXEC), o = -1;
			ok = f >= 0 && !fstatvfs(h->dfd, &v) && (unsigned long long)v.f_bavail * v.f_frsize > (unsigned long long)st.st_size + (64ull << 20);
			if (f >= 0 && !ok) errno = ENOSPC;
			if (ok) { o = openat(h->dfd, h->name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); ok = o >= 0 && !copy_fd(f, o); }
			if (ok) { struct timespec ts[2] = { st.st_atim, st.st_mtim }; futimens(o, ts); struct stat c; ok = !fstat(o, &c); h->csz = c.st_size; h->cm = c.st_mtim; h->om = st.st_mtim; }
			if (o >= 0) close(o);
			if (f >= 0) close(f);
		}
		if (ok) {
			char *np = g_build_filename(home, ".var", "app", g->app, "cache", HAND_DIR, h->dir, h->name, NULL); out = g_filename_to_uri(np, NULL, NULL); g_free(np);
			char l[40]; snprintf(l, sizeof l, "/proc/self/fd/%d", h->dfd); h->ino = inotify_init1(IN_NONBLOCK | IN_CLOEXEC);
			if (h->ino >= 0 && inotify_add_watch(h->ino, l, IN_CLOSE_WRITE | IN_MOVED_TO) < 0) { close(h->ino); h->ino = -1; }
		} else { fprintf(stderr, "rudolf-portal: a file could not be handed to %s: %s\n", g->app, g_strerror(errno)); g->fail = errno ? errno : EIO; }
		g->made = g_list_append(g->made, h);
	}
	g_free(pd); g_free(md); g_free(mine); g_free(path); return out;
}
static void hand_run(GTask *t, gpointer s, gpointer d, GCancellable *c)
{
	(void)s; (void)c; handing *g = d; GPtrArray *n = g_ptr_array_new_with_free_func(g_free);
	for (guint i = 0; i < g->uris->len && !g->fail; i++) { char *u = hand_one(g, g->uris->pdata[i]); if (u) g_ptr_array_add(n, u); }
	g_ptr_array_free(g->uris, TRUE); g->uris = n; g_task_return_boolean(t, TRUE);
}
static void answer_app(pending *q, guint32 code, GPtrArray *uris)
{
	GVariantBuilder res; g_variant_builder_init(&res, G_VARIANT_TYPE("a{sv}"));
	/* (1.6.3 Part 22, item 4: a file dialog's answer always has its "uris", none when cancelled: GTK 3's portal dialog reads
	   them unchecked and crashed on Cancel, measured with debportal163_t.sh, GTK 3.24) */
	if (uris->len || q->dialog) { g_ptr_array_add(uris, NULL); g_variant_builder_add(&res, "{sv}", "uris", g_variant_new_strv((const char *const *)uris->pdata, -1)); }
	g_dbus_connection_emit_signal(BUS, q->sender, q->path, "org.freedesktop.portal.Request", "Response", g_variant_new("(ua{sv})", code, &res), NULL);
	req_free(q);
}
static void hand_done(GObject *o, GAsyncResult *r, gpointer u)
{
	(void)o; (void)r; handing *g = u; pending *q = NULL;
	for (GList *l = PENDING; l; l = l->next) if (!strcmp(((pending *)l->data)->id, g->id)) q = l->data;
	for (GList *l = g->made; l; l = l->next) { hand *h = l->data; HANDS = g_list_append(HANDS, h);
		if (!q || g->fail) { hand_free(h); continue; }
		if (h->ino >= 0) h->src = g_unix_fd_add(h->ino, G_IO_IN, hand_event, h);
		h->watch = g_bus_watch_name_on_connection(BUS, h->sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, hand_vanished, h, NULL); }
	if (g->made && q && !g->fail) fprintf(stderr, "rudolf-portal: %u file(s) handed to %s through its own folder (%s)\n", g_list_length(g->made), g->app, g->save ? "to save" : "opened");
	if (q && g->fail) { hand_tell("That file could not be handed over", g_strerror(g->fail)); g_ptr_array_set_size(g->uris, 0); g->code = 2; }
	if (q) answer_app(q, g->code, g->uris);
	hand_sweep(g->app);
	g_ptr_array_free(g->uris, TRUE); g_list_free(g->made); g_free(g->id); g_free(g->sender); g_free(g->app); g_free(g);
}
/* 1: the answer waits for its files (hand_done sends it) */
static int hand_over(pending *q, guint32 code, GPtrArray *uris)
{
	if (code || !uris->len || !q->dialog) return 0;
	guint32 in; char *app = hand_app(q->sender, &in); if (!app) return 0;
	handing *g = g_new0(handing, 1); g->id = g_strdup(q->id); g->sender = g_strdup(q->sender); g->app = app; g->in = in; g->code = code; g->save = q->save; g->uris = uris; q->handed = 1;
	GTask *t = g_task_new(NULL, NULL, hand_done, g); g_task_set_task_data(t, g, NULL); g_task_run_in_thread(t, hand_run); g_object_unref(t); return 1;
}
static void kp_check(void);
static gboolean check_answers(gpointer u)
{
	(void)u;
	kp_check();
	for (GList *l = PENDING; l;) {
		pending *q = l->data; GList *next = l->next;
		char f[256], *text = NULL; snprintf(f, sizeof f, DIR_ "/resp/%s.json", q->id);
		if (!q->handed && g_file_get_contents(f, &text, NULL, NULL)) {
			unlink(f);
			guint32 code; GPtrArray *uris = g_ptr_array_new_with_free_func(g_free); parse_answer(text, &code, uris); g_free(text);
			if (!hand_over(q, code, uris)) { answer_app(q, code, uris); g_ptr_array_free(uris, TRUE); }
		}
		l = next;
	}
	return TRUE;
}

/* ---------------- 1.6.0 (docs/plan-1.6.0.md Part 11): apps keeping the screen on (idle) or the computer awake (sleep).
   Each held request is a file in /run/rudolf/inhibit (1733: anyone may add, only the owner removes, only root lists),
   named UID-PID-COOKIE and holding its flags (4 sleep, 8 idle), the app and its reason; rudolfd and rudolf-display
   read them (a file whose portal is gone, or not its owner's, is not counted). Released when the app asks, or when it
   leaves the bus; a portal that starts again clears its own old ones. */
#define INH_SLEEP 4
#define INH_IDLE 8
typedef struct { guint32 cookie, flags; char *sender, *path; guint reg, watch; } inhibitor;
static GList *INH; static guint32 INH_SEQ;
static const char *inh_dir(void) { const char *d = getenv("RUDOLF_INHIBIT_DIR"); return d && *d ? d : "/run/rudolf/inhibit"; }
static void inh_file(guint32 cookie, char *f, size_t n) { snprintf(f, n, "%s/%u-%ld-%u", inh_dir(), (unsigned)getuid(), (long)getpid(), cookie); }
static void inh_clean(const char *s, GString *o) { for (const unsigned char *p = (const unsigned char *)(s ? s : ""); *p && o->len < 200; p++) g_string_append_c(o, *p < 32 ? ' ' : *p); }
static void inh_drop(inhibitor *h)
{
	char f[300]; inh_file(h->cookie, f, sizeof f); unlink(f);
	if (h->reg) g_dbus_connection_unregister_object(BUS, h->reg);
	if (h->watch) g_bus_unwatch_name(h->watch);
	INH = g_list_remove(INH, h); g_free(h->sender); g_free(h->path); g_free(h);
}
static void inh_vanished(GDBusConnection *c, const char *name, gpointer u)
{
	(void)c; (void)u;
	for (GList *l = INH; l;) { GList *n = l->next; inhibitor *h = l->data; if (!strcmp(h->sender, name)) inh_drop(h); l = n; }
}
static guint32 inh_add(const char *sender, const char *app, const char *reason, guint32 flags, const char *path)
{
	inhibitor *h = g_new0(inhibitor, 1); h->cookie = ++INH_SEQ; h->flags = flags; h->sender = g_strdup(sender); h->path = g_strdup(path);
	h->watch = g_bus_watch_name_on_connection(BUS, sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, inh_vanished, NULL, NULL);
	INH = g_list_append(INH, h);
	char f[300], t[310]; inh_file(h->cookie, f, sizeof f); snprintf(t, sizeof t, "%s.t", f);
	GString *b = g_string_new(NULL); g_string_append_printf(b, "flags=%u\napp=", flags); inh_clean(app, b); g_string_append(b, "\nreason="); inh_clean(reason, b); g_string_append_c(b, '\n');
	if (g_file_set_contents(t, b->str, b->len, NULL)) { chmod(t, 0644); rename(t, f); }
	g_string_free(b, TRUE); return h->cookie;
}
static int inh_remove(const char *sender, guint32 cookie)
{
	for (GList *l = INH; l; l = l->next) { inhibitor *h = l->data; if (h->cookie == cookie && !strcmp(h->sender, sender)) { inh_drop(h); return 1; } }
	return 0;
}
/* the portal's Inhibit: a Request object the app closes to end it */
static void inh_req_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)iface; (void)method; (void)p; (void)u;
	for (GList *l = INH; l; l = l->next) { inhibitor *h = l->data; if (h->path && !strcmp(h->path, path) && !strcmp(h->sender, sender)) { g_dbus_method_invocation_return_value(inv, NULL); inh_drop(h); return; } }
	g_dbus_method_invocation_return_value(inv, NULL);
}
static const GDBusInterfaceVTable INH_REQ_VT = {inh_req_method, NULL, NULL, {0}};
static void portal_inhibit(GDBusMethodInvocation *inv, const char *sender, const char *app, GVariant *p)
{
	const char *win; guint32 fl; GVariant *o; g_variant_get(p, "(&su@a{sv})", &win, &fl, &o); (void)win;
	guint32 want = fl & (INH_SLEEP | INH_IDLE);
	char *path = request_path(sender, o); const char *reason = opt_s(o, "reason");
	guint32 ck = inh_add(sender, *app ? app : "a Linux app", reason, want, path);
	for (GList *l = INH; l; l = l->next) { inhibitor *h = l->data; if (h->cookie == ck) h->reg = g_dbus_connection_register_object(BUS, path, REQ_INFO->interfaces[0], &INH_REQ_VT, NULL, NULL, NULL); }
	g_dbus_method_invocation_return_value(inv, g_variant_new("(o)", path)); g_free(path); g_variant_unref(o);
}
/* org.freedesktop.ScreenSaver (the screen stays on, so no saver, lock or sleep) and org.freedesktop.PowerManagement.Inhibit
   (the computer stays awake) */
static void ss_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)path; (void)u;
	int pm = !strcmp(iface, "org.freedesktop.PowerManagement.Inhibit");
	if (!strcmp(method, "Inhibit")) { const char *app, *reason; g_variant_get(p, "(&s&s)", &app, &reason);
		char *fp = caller_app(sender); guint32 ck = inh_add(sender, *fp ? fp : app, reason, pm ? INH_SLEEP : INH_IDLE, NULL); g_free(fp);
		g_dbus_method_invocation_return_value(inv, g_variant_new("(u)", ck)); }
	else if (!strcmp(method, "UnInhibit")) { guint32 ck; g_variant_get(p, "(u)", &ck); inh_remove(sender, ck); g_dbus_method_invocation_return_value(inv, NULL); }
	else if (!strcmp(method, "HasInhibit")) { int any = 0; for (GList *l = INH; l; l = l->next) if (((inhibitor *)l->data)->flags & INH_SLEEP) any = 1; g_dbus_method_invocation_return_value(inv, g_variant_new("(b)", any)); }
	else if (!strcmp(method, "GetActive")) g_dbus_method_invocation_return_value(inv, g_variant_new("(b)", FALSE));
	else if (!strcmp(method, "GetActiveTime") || !strcmp(method, "GetSessionIdleTime")) g_dbus_method_invocation_return_value(inv, g_variant_new("(u)", 0));
	else g_dbus_method_invocation_return_value(inv, NULL);   /* SimulateUserActivity, SetActive: nothing (the desktop decides) */
}
static const GDBusInterfaceVTable SS_VT = {ss_method, NULL, NULL, {0}};
static const char SS_XML[] = "<node><interface name='org.freedesktop.ScreenSaver'>"
	"<method name='Inhibit'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='u' direction='out'/></method>"
	"<method name='UnInhibit'><arg type='u' direction='in'/></method>"
	"<method name='GetActive'><arg type='b' direction='out'/></method>"
	"<method name='GetActiveTime'><arg type='u' direction='out'/></method>"
	"<method name='GetSessionIdleTime'><arg type='u' direction='out'/></method>"
	"<method name='SimulateUserActivity'/>"
	"<method name='SetActive'><arg type='b' direction='in'/><arg type='b' direction='out'/></method>"
	"</interface><interface name='org.freedesktop.PowerManagement.Inhibit'>"
	"<method name='Inhibit'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='u' direction='out'/></method>"
	"<method name='UnInhibit'><arg type='u' direction='in'/></method>"
	"<method name='HasInhibit'><arg type='b' direction='out'/></method>"
	"</interface></node>";
static void inh_start(void)
{
	/* (this user's files left by an earlier portal: their apps are gone with it) */
	GDir *d = g_dir_open(inh_dir(), 0, NULL); const char *nm; char pre[32]; snprintf(pre, sizeof pre, "%u-", (unsigned)getuid());
	while (d && (nm = g_dir_read_name(d))) if (g_str_has_prefix(nm, pre)) { char *f = g_build_filename(inh_dir(), nm, NULL); unlink(f); g_free(f); }
	if (d) g_dir_close(d);
	GDBusNodeInfo *si = g_dbus_node_info_new_for_xml(SS_XML, NULL);
	g_dbus_connection_register_object(BUS, "/org/freedesktop/ScreenSaver", si->interfaces[0], &SS_VT, NULL, NULL, NULL);
	g_dbus_connection_register_object(BUS, "/ScreenSaver", si->interfaces[0], &SS_VT, NULL, NULL, NULL);
	g_dbus_connection_register_object(BUS, "/org/freedesktop/PowerManagement/Inhibit", si->interfaces[1], &SS_VT, NULL, NULL, NULL);
	g_dbus_connection_register_object(BUS, "/org/freedesktop/PowerManagement", si->interfaces[1], &SS_VT, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "org.freedesktop.ScreenSaver", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "org.freedesktop.PowerManagement", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
}

/* ---------------- 1.6.1 (docs/plan-1.6.1.md Part 19): GameMode's D-Bus API, the part games use. A game (libgamemode,
   gamemoderun, Steam's launch option, Lutris) asks com.feralinteractive.GameMode (/com/feralinteractive/GameMode:
   RegisterGame, UnregisterGame, QueryStatus and their ByPID forms, the ClientCount property), or from a Flatpak sandbox the
   portal's org.freedesktop.portal.GameMode (the same, with pids in the sandbox or as pidfds). Each registered game is a file
   in /run/rudolf/game-req (1733, as inhibit's: UID-PORTALPID-GAMEPID); /usr/lib/rudolf/gamemode (root) counts it while that
   game runs and is this user's, and raises the processor's energy preference while any is counted. That is all a request
   can do: no other process's priority, no governor of its own, no GPU clocks, no scripts (Feral's gamemoded runs the
   game's custom scripts and renices; none of that here). A game of another user, a pid that does not run, more than 16
   games, or a game already registered are refused (-1, as gamemoded answers). Released when the game asks, when it ends
   (gamemode sees that), or when its caller leaves the bus. */
#define GM_MAX 16
typedef struct { long pid; char *sender; guint watch; } gmreg;
static GList *GMR;
static const char *gm_dir(void) { const char *d = getenv("RUDOLF_GAMEREQ_DIR"); return d && *d ? d : "/run/rudolf/game-req"; }
static void gm_file(long pid, char *f, size_t n) { snprintf(f, n, "%s/%u-%ld-%ld", gm_dir(), (unsigned)getuid(), (long)getpid(), pid); }
static long gm_sender_pid(const char *sender)
{
	return sender_pid(sender);
}
/* a running process of this user (not a zombie) */
static int gm_mine(long pid)
{
	if (pid <= 1) return 0;
	char f[64]; snprintf(f, sizeof f, "/proc/%ld/status", pid); char *t = NULL; if (!g_file_get_contents(f, &t, NULL, NULL)) return 0;
	const char *u = strstr(t, "\nUid:"), *s = strstr(t, "\nState:"); int ok = u && (unsigned)strtoul(u + 5, NULL, 10) == (unsigned)getuid() && !(s && strchr(s + 7, 'Z') && strchr(s + 7, 'Z') < strchr(s + 7, '\n'));
	g_free(t); return ok;
}
/* a pid as the caller sees it (inside a Flatpak sandbox's own pid namespace) made the system's: only the caller's own */
static long gm_outer(const char *sender, long pid)
{
	long sp = gm_sender_pid(sender); if (!sp) return 0;
	char f[64]; snprintf(f, sizeof f, "/proc/%ld/status", sp); char *t = NULL; long out = pid;
	if (g_file_get_contents(f, &t, NULL, NULL)) { const char *n = strstr(t, "\nNSpid:"); if (n) { long a[8]; int k = 0; char *e; const char *p = n + 7;
		while (k < 8) { long v = strtol(p, &e, 10); if (e == p) break; a[k++] = v; p = e; }
		if (k > 1) out = pid == a[k - 1] ? a[0] : 0; } g_free(t); }
	return out;
}
static gmreg *gm_find(long pid) { for (GList *l = GMR; l; l = l->next) if (((gmreg *)l->data)->pid == pid) return l->data; return NULL; }
static void gm_drop(gmreg *g) { char f[300]; gm_file(g->pid, f, sizeof f); unlink(f); if (g->watch) g_bus_unwatch_name(g->watch); GMR = g_list_remove(GMR, g); g_free(g->sender); g_free(g); }
static void gm_vanished(GDBusConnection *c, const char *name, gpointer u)
{
	(void)c; (void)u; for (GList *l = GMR; l;) { GList *n = l->next; gmreg *g = l->data; if (!strcmp(g->sender, name)) gm_drop(g); l = n; }
}
static int gm_register(const char *sender, long pid)
{
	if (!gm_mine(pid) || gm_find(pid) || g_list_length(GMR) >= GM_MAX) return -1;
	gmreg *g = g_new0(gmreg, 1); g->pid = pid; g->sender = g_strdup(sender);
	g->watch = g_bus_watch_name_on_connection(BUS, sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, gm_vanished, NULL, NULL); GMR = g_list_append(GMR, g);
	char f[300], t[310]; gm_file(pid, f, sizeof f); snprintf(t, sizeof t, "%s.t", f);
	if (g_file_set_contents(t, "gamemode\n", -1, NULL)) { chmod(t, 0644); rename(t, f); }
	return 0;
}
static int gm_unregister(long pid) { gmreg *g = gm_find(pid); if (!g) return -1; gm_drop(g); return 0; }
static int gm_query(long pid) { for (GList *l = GMR; l;) { GList *n = l->next; gmreg *g = l->data; if (!gm_mine(g->pid)) gm_drop(g); l = n; }
	return gm_find(pid) ? 2 : GMR ? 1 : 0; }
/* a pidfd's process (the portal's PIDFd forms): its "Pid:" line */
static long gm_pidfd(GDBusMethodInvocation *inv, gint32 idx)
{
	GUnixFDList *fl = g_dbus_message_get_unix_fd_list(g_dbus_method_invocation_get_message(inv)); if (!fl) return 0;
	int fd = g_unix_fd_list_get(fl, idx, NULL); if (fd < 0) return 0;
	char f[64], *t = NULL; long p = 0; snprintf(f, sizeof f, "/proc/self/fdinfo/%d", fd);
	if (g_file_get_contents(f, &t, NULL, NULL)) { const char *x = strstr(t, "Pid:"); if (x) p = strtol(x + 4, NULL, 10); g_free(t); }
	close(fd); return p > 0 ? p : 0;
}
/* one method of either interface: games use RegisterGame, UnregisterGame and QueryStatus (the ByPID forms: a launcher for
   its game); the portal's pids are the caller's sandbox's */
static void gm_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)path; (void)u; int portal = !strcmp(iface, "org.freedesktop.portal.GameMode"); long pid = 0; gint32 a = 0, b = 0;
	if (g_str_has_suffix(method, "PIDFd")) { g_variant_get(p, "(hh)", &a, &b); pid = gm_pidfd(inv, a); }
	else if (g_str_has_suffix(method, "ByPID") || g_str_has_suffix(method, "ByPid")) { g_variant_get(p, "(ii)", &a, &b); pid = portal ? gm_outer(sender, a) : a; }
	else { g_variant_get(p, "(i)", &a); pid = portal ? gm_outer(sender, a) : a; }
	int r = -1;
	if (g_str_has_prefix(method, "RegisterGame")) r = gm_register(sender, pid);
	else if (g_str_has_prefix(method, "UnregisterGame")) r = gm_unregister(pid);
	else if (g_str_has_prefix(method, "QueryStatus")) r = pid > 0 ? gm_query(pid) : -1;
	else { g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.UnknownMethod", "not in Rudolf OS's game mode"); return; }
	g_dbus_method_invocation_return_value(inv, g_variant_new("(i)", r));
}
static GVariant *gm_prop(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *prop, GError **e, gpointer u)
{
	(void)c; (void)sender; (void)path; (void)iface; (void)e; (void)u; gm_query(0);
	if (!strcmp(prop, "ClientCount")) return g_variant_new_int32((gint32)g_list_length(GMR));
	if (!strcmp(prop, "active")) return g_variant_new_boolean(GMR != NULL);
	if (!strcmp(prop, "version")) return g_variant_new_uint32(4);
	return NULL;
}
static const GDBusInterfaceVTable GM_VT = {gm_method, gm_prop, NULL, {0}};
#define GM_M(n, in) "<method name='" n "'>" in "<arg type='i' direction='out'/></method>"
#define GM_I "<arg type='i' direction='in'/>"
#define GM_H "<arg type='h' direction='in'/>"
static const char GM_XML[] = "<node><interface name='com.feralinteractive.GameMode'>"
	GM_M("RegisterGame", GM_I) GM_M("UnregisterGame", GM_I) GM_M("QueryStatus", GM_I)
	GM_M("RegisterGameByPID", GM_I GM_I) GM_M("UnregisterGameByPID", GM_I GM_I) GM_M("QueryStatusByPID", GM_I GM_I)
	"<property name='ClientCount' type='i' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.GameMode'>"
	GM_M("QueryStatus", GM_I) GM_M("RegisterGame", GM_I) GM_M("UnregisterGame", GM_I)
	GM_M("QueryStatusByPid", GM_I GM_I) GM_M("RegisterGameByPid", GM_I GM_I) GM_M("UnregisterGameByPid", GM_I GM_I)
	GM_M("QueryStatusByPIDFd", GM_H GM_H) GM_M("RegisterGameByPIDFd", GM_H GM_H) GM_M("UnregisterGameByPIDFd", GM_H GM_H)
	"<property name='active' type='b' access='read'/><property name='version' type='u' access='read'/></interface></node>";
static void gm_start(void)
{
	/* (this user's files left by an earlier portal: gone with it) */
	GDir *d = g_dir_open(gm_dir(), 0, NULL); const char *nm; char pre[32]; snprintf(pre, sizeof pre, "%u-", (unsigned)getuid());
	while (d && (nm = g_dir_read_name(d))) if (g_str_has_prefix(nm, pre)) { char *f = g_build_filename(gm_dir(), nm, NULL); unlink(f); g_free(f); }
	if (d) g_dir_close(d);
	GDBusNodeInfo *gi = g_dbus_node_info_new_for_xml(GM_XML, NULL);
	if (!gi) return;
	g_dbus_connection_register_object(BUS, "/com/feralinteractive/GameMode", gi->interfaces[0], &GM_VT, NULL, NULL, NULL);
	g_dbus_connection_register_object(BUS, "/org/freedesktop/portal/desktop", gi->interfaces[1], &GM_VT, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "com.feralinteractive.GameMode", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
}

/* ---------------- 1.6.2 (docs/plan-1.6.2.md Part 25b): Linux apps' progress on their taskbar buttons. Apps say their
   downloads' progress with the Unity LauncherEntry signal (com.canonical.Unity.LauncherEntry.Update: "application://ID.desktop"
   and properties, of which "progress" (a double, 0 to 1) and "progress-visible" (a boolean) are used; Unity's meaning: each
   signal changes only the properties it holds). This portal is the account's own (its user's, on its user's own session bus),
   so it hears only that account's programs; it leaves the desktop one note per app that is showing progress, beside its
   questions (DIR_/req, sticky: its own file, 0600): "lp-UID-PORTALPID-N.prog" holding "ID<tab>PERCENT", gone when the app
   hides its progress or leaves the bus. rudolfd (rudolfd-lxprog.inc) passes on only the ID and the number, from a note of
   the signed-in account's own live portal. Refused here: a caller that is not this user's; a Flatpak app that may not talk
   to com.canonical.Unity (its own permissions in /.flatpak-info: talk or own, or the whole session bus) or that names
   another app's desktop file (a Flatpak app's own begin with its ID); anything malformed (a wrong signature, a link that is
   not application://ID.desktop, an ID of other characters than letters, digits and . - _, a progress that is not a finite
   number). Only a percentage: an app has no "busy" (the creeping fill is for Rudolf's own work with no percentage). */
#define LP_MAX 32
#define LP_PER_APP 4
typedef struct { char *sender, *id; int vis, val, shown; char file[300]; } lpent;
typedef struct { char *app; int ok, n; guint watch; } lpcaller;   /* (ok: 1 allowed, 0 refused; app: its Flatpak ID or "") */
static GList *LP; static GHashTable *LP_CALLERS; static unsigned LP_SEQ;
static const char *lp_dir(void) { const char *d = getenv("RUDOLF_PROGRESS_DIR"); return d && *d ? d : DIR_ "/req"; }
static int lp_id_ok(const char *s)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > 120 || s[0] == '.' || s[0] == '-' || strstr(s, "..")) return 0;
	for (const char *c = s; *c; c++) if (!g_ascii_isalnum(*c) && *c != '.' && *c != '-' && *c != '_') return 0;
	return 1;
}
/* "application://ID.desktop" -> ID (NULL when it is not that) */
static char *lp_uri_id(const char *u)
{
	const char *pre = "application://", *suf = ".desktop"; size_t lp = strlen(pre), ls = strlen(suf), n = u ? strlen(u) : 0;
	if (n <= lp + ls || strncmp(u, pre, lp) || strcmp(u + n - ls, suf)) return NULL;
	char *id = g_strndup(u + lp, n - lp - ls); if (lp_id_ok(id)) return id; g_free(id); return NULL;
}
static void lp_write(lpent *p)
{
	int want = p->vis && p->val >= 0 ? p->val : -1;
	if (want == p->shown) return;
	if (want < 0) { if (p->file[0]) unlink(p->file); p->file[0] = 0; p->shown = -1; return; }
	if (!p->file[0]) snprintf(p->file, sizeof p->file, "%s/lp-%u-%ld-%u.prog", lp_dir(), (unsigned)getuid(), (long)getpid(), ++LP_SEQ);
	char tmp[320], t[160]; snprintf(tmp, sizeof tmp, "%s.tmp", p->file); int n = snprintf(t, sizeof t, "%s\t%d\n", p->id, want);
	GError *e = NULL;
	if (g_file_set_contents_full(tmp, t, n, G_FILE_SET_CONTENTS_CONSISTENT, 0600, &e) && !rename(tmp, p->file)) { p->shown = want; return; }
	g_printerr("rudolf-portal: an app's progress could not be left for the desktop (%s)\n", e ? e->message : g_strerror(errno)); g_clear_error(&e); unlink(tmp);
}
static void lp_drop(lpent *p) { if (p->file[0]) unlink(p->file); LP = g_list_remove(LP, p); g_free(p->sender); g_free(p->id); g_free(p); }
static void lp_vanished(GDBusConnection *c, const char *name, gpointer u)
{
	(void)c; (void)u;
	for (GList *l = LP; l;) { GList *n = l->next; lpent *p = l->data; if (!g_strcmp0(p->sender, name)) lp_drop(p); l = n; }
	g_hash_table_remove(LP_CALLERS, name);
}
static void lp_caller_free(gpointer d) { lpcaller *k = d; if (k->watch) g_bus_unwatch_name(k->watch); g_free(k->app); g_free(k); }
/* may this Flatpak app (its sandbox's /.flatpak-info) talk to com.canonical.Unity? */
static int lp_flatpak_may(GKeyFile *k)
{
	char **socks = g_key_file_get_string_list(k, "Context", "sockets", NULL, NULL); int whole = 0;
	for (char **s = socks; s && *s; s++) if (!strcmp(*s, "session-bus")) whole = 1;
	g_strfreev(socks); if (whole) return 1;
	char *v = g_key_file_get_string(k, "Session Bus Policy", "com.canonical.Unity", NULL);
	int ok = v && (!strcmp(v, "talk") || !strcmp(v, "own")); g_free(v); return ok;
}
/* who the caller is, once per caller (a bus name is never used again): this user's process, and a Flatpak app's own ID */
static lpcaller *lp_caller(const char *sender)
{
	lpcaller *k = g_hash_table_lookup(LP_CALLERS, sender); if (k) return k;
	k = g_new0(lpcaller, 1); k->app = g_strdup(""); g_hash_table_insert(LP_CALLERS, g_strdup(sender), k);
	k->watch = g_bus_watch_name_on_connection(BUS, sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, lp_vanished, NULL, NULL);
	GVariant *r = g_dbus_connection_call_sync(BUS, "org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "GetConnectionUnixUser",
		g_variant_new("(s)", sender), G_VARIANT_TYPE("(u)"), 0, 2000, NULL, NULL);
	guint32 uid = (guint32)-1; if (r) { g_variant_get(r, "(u)", &uid); g_variant_unref(r); }
	guint32 pid = sender_pid(sender);
	if (uid != getuid() || pid <= 1) { fprintf(stderr, "rudolf-portal: progress from %s ignored (not this account's program)\n", sender); return k; }
	char path[64]; snprintf(path, sizeof path, "/proc/%u/root", pid);
	int dfd = open(path, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
	if (dfd < 0) { fprintf(stderr, "rudolf-portal: progress from %s ignored (its program cannot be seen)\n", sender); return k; }
	int fd = openat(dfd, ".flatpak-info", O_RDONLY | O_CLOEXEC | O_NOFOLLOW); int er = errno; close(dfd);
	if (fd < 0 && er == ENOENT) { k->ok = 1; return k; }   /* (not in a sandbox of Flatpak's: the account's own program) */
	char buf[16384]; ssize_t n = fd >= 0 ? read(fd, buf, sizeof buf - 1) : -1; if (fd >= 0) close(fd);
	if (n <= 0) { fprintf(stderr, "rudolf-portal: progress from %s ignored (its sandbox could not be read)\n", sender); return k; }
	buf[n] = 0; GKeyFile *kf = g_key_file_new(); char *app = NULL;
	if (g_key_file_load_from_data(kf, buf, n, 0, NULL)) app = g_key_file_get_string(kf, "Application", "name", NULL);
	if (app && lp_id_ok(app) && lp_flatpak_may(kf)) { g_free(k->app); k->app = app; app = NULL; k->ok = 1; }
	else fprintf(stderr, "rudolf-portal: progress from %s ignored (%s may not talk to com.canonical.Unity)\n", sender, app ? app : "a Flatpak app");
	g_free(app); g_key_file_free(kf); return k;
}
static void lp_signal(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *sig, GVariant *p, gpointer u)
{
	(void)c; (void)path; (void)iface; (void)sig; (void)u;
	if (!sender || !g_variant_is_of_type(p, G_VARIANT_TYPE("(sa{sv})"))) return;
	const char *uri; GVariant *props; g_variant_get(p, "(&s@a{sv})", &uri, &props);
	char *id = lp_uri_id(uri); int has_v = 0, has_p = 0, vis = 0, bad = 0; double pr = 0;
	GVariantIter it; const char *key; GVariant *v; g_variant_iter_init(&it, props);
	while (g_variant_iter_next(&it, "{&sv}", &key, &v)) {
		if (!strcmp(key, "progress")) { if (g_variant_is_of_type(v, G_VARIANT_TYPE_DOUBLE) && isfinite(g_variant_get_double(v))) { pr = g_variant_get_double(v); has_p = 1; } else bad = 1; }
		else if (!strcmp(key, "progress-visible")) { if (g_variant_is_of_type(v, G_VARIANT_TYPE_BOOLEAN)) { vis = g_variant_get_boolean(v); has_v = 1; } else bad = 1; }
		g_variant_unref(v);
	}
	g_variant_unref(props);
	if (!id || bad || (!has_p && !has_v)) { g_free(id); return; }
	lpcaller *k = lp_caller(sender);
	if (!k->ok || (k->app[0] && strcmp(id, k->app) && !(g_str_has_prefix(id, k->app) && id[strlen(k->app)] == '.'))) {
		if (k->ok) fprintf(stderr, "rudolf-portal: progress for %s from %s ignored (another app's)\n", id, k->app);
		g_free(id); return; }
	lpent *e = NULL; int mine = 0;
	for (GList *l = LP; l; l = l->next) { lpent *q = l->data; if (!strcmp(q->sender, sender)) { mine++; if (!strcmp(q->id, id)) e = q; } }
	if (!e) { if (mine >= LP_PER_APP || g_list_length(LP) >= LP_MAX) { g_free(id); return; }
		e = g_new0(lpent, 1); e->sender = g_strdup(sender); e->id = id; id = NULL; e->val = -1; e->shown = -1; LP = g_list_append(LP, e); }
	g_free(id);
	if (has_p) e->val = (int)((pr < 0 ? 0 : pr > 1 ? 1 : pr) * 100 + 0.5);   /* (no libm: the release links none) */
	if (has_v) e->vis = vis;
	lp_write(e);
	if (!e->vis) lp_drop(e);
}
static void lp_start(void)
{
	/* (an earlier portal's notes: rudolfd removes them, as their portal is not running; this one cannot list the folder) */
	LP_CALLERS = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, lp_caller_free);
	g_dbus_connection_signal_subscribe(BUS, NULL, "com.canonical.Unity.LauncherEntry", "Update", NULL, NULL, G_DBUS_SIGNAL_FLAGS_NONE, lp_signal, NULL, NULL);
}

/* ---------------- 1.6.0: the Secret portal. libsecret inside a Flatpak sandbox keeps the app's secrets in a file of its
   own (~/.var/app/ID/data/keyrings), encrypted with a secret the portal gives it; that secret is the app's own, made
   once, in the account's folder (encrypted with the account's key, its user's only, 0700/0600), as gnome-keyring's own
   portal keeps it in the keyring. Only for a sandboxed app (its Flatpak ID): other programs use the Secret Service. */
static int app_id_ok(const char *a)
{
	size_t n = a ? strlen(a) : 0; if (!n || n > 255 || a[0] == '.' || strstr(a, "..")) return 0;
	for (const char *c = a; *c; c++) if (!g_ascii_isalnum(*c) && *c != '.' && *c != '_' && *c != '-') return 0;
	return 1;
}
static char *secrets_dir(void)
{
	const char *h = g_get_home_dir(); if (!h || !*h || !strcmp(h, "/")) return NULL;
	return g_build_filename(h, ".local", "share", "rudolf", "app-secrets", NULL);
}
/* the app's secret (64 bytes), made the first time; NULL if it cannot be kept */
static GBytes *app_secret(const char *app)
{
	char *d = secrets_dir(); if (!d) return NULL;
	if (g_mkdir_with_parents(d, 0700) || chmod(d, 0700)) { g_free(d); return NULL; }
	char *f = g_build_filename(d, app, NULL); g_free(d);
	gchar *b = NULL; gsize n = 0;
	if (g_file_get_contents(f, &b, &n, NULL) && n == 64) { g_free(f); return g_bytes_new_take(b, n); }
	g_free(b);
	guchar k[64]; if (getrandom(k, sizeof k, 0) != (ssize_t)sizeof k) { g_free(f); return NULL; }
	char *t = g_strdup_printf("%s.tmp", f); int fd = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600); int ok = 0;
	if (fd >= 0) { ok = write(fd, k, sizeof k) == (ssize_t)sizeof k; if (close(fd)) ok = 0; if (ok) ok = !rename(t, f); if (!ok) unlink(t); }
	g_free(t); g_free(f);
	GBytes *r = ok ? g_bytes_new(k, sizeof k) : NULL; explicit_bzero(k, sizeof k); return r;
}
typedef struct { char *sender, *path; guint reg; } secret_req;
static gboolean secret_respond(gpointer u)
{
	secret_req *q = u; GVariantBuilder res; g_variant_builder_init(&res, G_VARIANT_TYPE("a{sv}"));
	g_dbus_connection_emit_signal(BUS, q->sender, q->path, "org.freedesktop.portal.Request", "Response", g_variant_new("(ua{sv})", 0, &res), NULL);
	g_dbus_connection_unregister_object(BUS, q->reg); g_free(q->sender); g_free(q->path); g_free(q); return FALSE;
}
static void retrieve_secret(GDBusMethodInvocation *inv, const char *sender, const char *app, GVariant *p)
{
	gint32 h; GVariant *o; g_variant_get(p, "(h@a{sv})", &h, &o);
	GUnixFDList *fds = g_dbus_message_get_unix_fd_list(g_dbus_method_invocation_get_message(inv));
	int fd = fds ? g_unix_fd_list_get(fds, h, NULL) : -1;
	if (fd < 0) { g_variant_unref(o); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.InvalidArgument", "no file descriptor"); return; }
	if (!app_id_ok(app)) { close(fd); g_variant_unref(o); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.NotAllowed", "only an app in a sandbox (Flatpak) is given a secret; other programs use the Secret Service"); return; }
	GBytes *s = app_secret(app);
	if (!s) { close(fd); g_variant_unref(o); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.Failed", "the app's secret could not be kept (no account signed in?)"); return; }
	gsize n; const guchar *k = g_bytes_get_data(s, &n); size_t w = 0;
	while (w < n) { ssize_t x = write(fd, k + w, n - w); if (x < 0 && errno == EINTR) continue; if (x <= 0) break; w += (size_t)x; }
	close(fd); g_bytes_unref(s);
	if (w != n) { g_variant_unref(o); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.Failed", "the secret could not be written"); return; }
	secret_req *q = g_new0(secret_req, 1); q->sender = g_strdup(sender); q->path = request_path(sender, o); g_variant_unref(o);
	q->reg = g_dbus_connection_register_object(BUS, q->path, REQ_INFO->interfaces[0], &REQ_VT, NULL, NULL, NULL);
	g_dbus_method_invocation_return_value(inv, g_variant_new("(o)", q->path));
	g_idle_add(secret_respond, q);
}

/* ---------------- the portal interfaces */
static void portal_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)path; (void)u;
	char *app = caller_app(sender);
	GString *j = g_string_new("{\"app\":"); jstr(j, app);
	if (!strcmp(iface, "org.freedesktop.portal.FileChooser")) {
		const char *parent, *title; GVariant *o; g_variant_get(p, "(&s&s@a{sv})", &parent, &title, &o);
		int own = from_own_desktop(sender);
		if (own == 2 && !strcmp(method, "SaveFile")) { save_to_downloads(inv, sender, o); g_variant_unref(o); g_string_free(j, TRUE); g_free(app); return; }
		if (own) { fprintf(stderr, "rudolf-portal: a file dialog asked by the desktop itself (%s): cancelled (it would freeze it)\n", own == 1 ? "Lite" : "Standard's browser"); cancel_request(inv, sender, o); g_variant_unref(o); g_string_free(j, TRUE); g_free(app); return; }
		g_string_append(j, ",\"kind\":"); jstr(j, !strcmp(method, "OpenFile") ? "open" : "save");
		g_string_append(j, ",\"title\":"); jstr(j, title);
		g_string_append_printf(j, ",\"multiple\":%s,\"directory\":%s", opt_b(o, "multiple") ? "true" : "false", opt_b(o, "directory") ? "true" : "false");
		g_string_append(j, ",\"name\":"); jstr(j, opt_s(o, "current_name"));
		char *folder = opt_ay(o, "current_folder"); g_string_append(j, ",\"folder\":"); jstr(j, folder); g_free(folder);
		char *file = opt_ay(o, "current_file"); g_string_append(j, ",\"file\":"); jstr(j, file); g_free(file);
		g_string_append(j, ",\"accept\":"); jstr(j, opt_s(o, "accept_label"));
		/* file type filters: [(name, [(kind, pattern)])] -> patterns only */
		g_string_append(j, ",\"patterns\":[");
		GVariant *fl = g_variant_lookup_value(o, "filters", G_VARIANT_TYPE("a(sa(us))")); int first = 1;
		if (fl) { GVariantIter it; const char *nm; GVariant *pats; g_variant_iter_init(&it, fl);
			while (g_variant_iter_next(&it, "(&s@a(us))", &nm, &pats)) { GVariantIter i2; guint32 kd; const char *pt; g_variant_iter_init(&i2, pats);
				while (g_variant_iter_next(&i2, "(u&s)", &kd, &pt)) if (kd == 0) { if (!first) g_string_append_c(j, ','); first = 0; jstr(j, pt); }
				g_variant_unref(pats); }
			g_variant_unref(fl); }
		g_string_append(j, "]}");
		ask_desktop(inv, sender, o, j, strcmp(method, "OpenFile") ? 2 : 1); g_variant_unref(o);
	} else if (!strcmp(iface, "org.freedesktop.portal.OpenURI")) {
		GVariant *o = NULL;
		if (!strcmp(method, "OpenURI")) {
			const char *parent, *uri; g_variant_get(p, "(&s&s@a{sv})", &parent, &uri, &o);
			g_string_append(j, ",\"kind\":\"url\",\"uri\":"); jstr(j, uri);
		} else {
			/* OpenFile / OpenDirectory hand over an open file: find its path */
			const char *parent; gint32 h; g_variant_get(p, "(&sh@a{sv})", &parent, &h, &o);
			GUnixFDList *fds = g_dbus_message_get_unix_fd_list(g_dbus_method_invocation_get_message(inv)); char *pth = NULL;
			int fd = fds ? g_unix_fd_list_get(fds, h, NULL) : -1;
			if (fd >= 0) { char l[64]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd); pth = g_file_read_link(l, NULL); close(fd); }
			g_string_append(j, ",\"kind\":"); jstr(j, !strcmp(method, "OpenDirectory") ? "folder" : "openfile"); g_string_append(j, ",\"path\":"); jstr(j, pth); g_free(pth);
		}
		g_string_append(j, "}"); ask_desktop(inv, sender, o, j, 0); if (o) g_variant_unref(o);
	} else if (!strcmp(iface, "org.freedesktop.portal.Notification")) {
		if (!strcmp(method, "AddNotification")) {
			const char *id; GVariant *n; g_variant_get(p, "(&s@a{sv})", &id, &n);
			g_string_append(j, ",\"kind\":\"notify\",\"title\":"); jstr(j, opt_s(n, "title")); g_string_append(j, ",\"body\":"); jstr(j, opt_s(n, "body"));
			/* 1.6.3 (plan Part 14, item 2): an urgent one (a call coming in, an alarm ringing) is shown at once in game mode */
			const char *pri = opt_s(n, "priority"), *cat = opt_s(n, "category");
			if ((pri && !strcmp(pri, "urgent")) || (cat && (!strcmp(cat, "call.incoming") || !strcmp(cat, "alarm.ringing")))) g_string_append(j, ",\"urgent\":true");
			g_string_append(j, "}");
			char rid[48]; snprintf(rid, sizeof rid, "n%ld-%u", (long)getpid(), ++SEQ); write_request(rid, j); g_variant_unref(n);
		}
		g_dbus_method_invocation_return_value(inv, NULL);
	} else if (!strcmp(iface, "org.freedesktop.portal.Settings")) {
		/* colour scheme: 0 no preference, 1 dark, 2 light (the desktop writes /run/rudolf/portal/scheme) */
		char *t = NULL; guint32 scheme = 0; if (g_file_get_contents(DIR_ "/scheme", &t, NULL, NULL)) { scheme = (guint32)atoi(t); g_free(t); }
		GVariant *val = g_variant_new_uint32(scheme);
		if (!strcmp(method, "ReadAll")) {
			GVariantBuilder all, ns; g_variant_builder_init(&all, G_VARIANT_TYPE("a{sa{sv}}")); g_variant_builder_init(&ns, G_VARIANT_TYPE("a{sv}"));
			g_variant_builder_add(&ns, "{sv}", "color-scheme", val); g_variant_builder_add(&all, "{s@a{sv}}", "org.freedesktop.appearance", g_variant_builder_end(&ns));
			g_dbus_method_invocation_return_value(inv, g_variant_new("(@a{sa{sv}})", g_variant_builder_end(&all)));
		} else {
			const char *nsp, *key; g_variant_get(p, "(&s&s)", &nsp, &key);
			if (strcmp(nsp, "org.freedesktop.appearance") || strcmp(key, "color-scheme")) { g_variant_unref(g_variant_ref_sink(val)); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.NotFound", "Requested setting not found"); }
			else if (!strcmp(method, "ReadOne")) g_dbus_method_invocation_return_value(inv, g_variant_new("(v)", val));
			else g_dbus_method_invocation_return_value(inv, g_variant_new("(v)", g_variant_new_variant(val)));
		}
	} else if (!strcmp(iface, "org.freedesktop.portal.ProxyResolver")) {
		/* 1.2.8: GLib inside a Flatpak sandbox asks the portal for the proxy of every address (GProxyResolverPortal);
		   without this interface each request fails ("No such interface ...ProxyResolver"), so Sober's sign-in page
		   (WebKitGTK) stayed blank and signing in to Roblox failed. The answer: Rudolf OS's proxy (Settings > Network,
		   /run/rudolf/proxy, as Chromium's --proxy-server takes it), or a direct connection. */
		char *t = NULL; const char *px = "direct://"; char buf[512];
		if (g_file_get_contents("/run/rudolf/proxy", &t, NULL, NULL)) { g_strstrip(t);
			if (*t) { if (strstr(t, "://")) snprintf(buf, sizeof buf, "%s", t); else snprintf(buf, sizeof buf, "http://%s", t); px = buf; } }
		const char *list[] = {px, NULL};
		g_dbus_method_invocation_return_value(inv, g_variant_new("(^as)", list)); g_free(t);
	} else if (!strcmp(iface, "org.freedesktop.portal.Inhibit")) {
		if (!strcmp(method, "Inhibit")) portal_inhibit(inv, sender, app, p);
		else g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.portal.Error.NotAllowed", "session state monitoring is not offered");
	} else if (!strcmp(iface, "org.freedesktop.portal.Secret")) {
		retrieve_secret(inv, sender, app, p);
	} else if (!strcmp(iface, "org.freedesktop.portal.NetworkMonitor")) {
		/* 1.2.8: online, not metered, full connectivity (GNetworkMonitorPortal); Rudolf OS shows the real state itself */
		if (!strcmp(method, "GetAvailable") || !strcmp(method, "CanReach")) g_dbus_method_invocation_return_value(inv, g_variant_new("(b)", TRUE));
		else if (!strcmp(method, "GetMetered")) g_dbus_method_invocation_return_value(inv, g_variant_new("(b)", FALSE));
		else if (!strcmp(method, "GetConnectivity")) g_dbus_method_invocation_return_value(inv, g_variant_new("(u)", 4));
		else { GVariantBuilder b; g_variant_builder_init(&b, G_VARIANT_TYPE("a{sv}"));
			g_variant_builder_add(&b, "{sv}", "available", g_variant_new_boolean(TRUE)); g_variant_builder_add(&b, "{sv}", "metered", g_variant_new_boolean(FALSE));
			g_variant_builder_add(&b, "{sv}", "connectivity", g_variant_new_uint32(4));
			g_dbus_method_invocation_return_value(inv, g_variant_new("(@a{sv})", g_variant_builder_end(&b))); }
	} else g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.UnknownMethod", "not supported");
	g_string_free(j, TRUE); g_free(app);
}
static GVariant *portal_prop(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *prop, GError **e, gpointer u)
{
	(void)c; (void)path; (void)e; (void)u;
	/* (1.6.3, docs/plan-1.6.3.md Part 22, item 4) FileChooser's version: 4 (OpenFile's "directory", which portal_method reads)
	   for Linux apps. Chromium and every Electron app (the Claude app, VS Code) ask the portal for their file dialogs only when it
	   says 4 or more, measured with Electron 33.2.1 (with 3 they showed GTK's own dialog on Debian's folders: the owner's
	   2026-12-03 photo); the desktop's own browser and Lite are told 3 as before, so nothing of theirs changes */
	if (!strcmp(prop, "version") && !strcmp(iface, "org.freedesktop.portal.FileChooser")) return g_variant_new_uint32(from_own_desktop(sender) ? 3 : 4);
	if (!strcmp(prop, "version")) return g_variant_new_uint32(!strcmp(iface, "org.freedesktop.portal.OpenURI") ? 4 : !strcmp(iface, "org.freedesktop.portal.FileChooser") ? 3 : !strcmp(iface, "org.freedesktop.portal.Settings") ? 2 : !strcmp(iface, "org.freedesktop.portal.NetworkMonitor") ? 3 : 1);
	if (!strcmp(prop, "SupportedOptions")) return g_variant_new("a{sv}", NULL);
	return NULL;
}
static const GDBusInterfaceVTable PORTAL_VT = {portal_method, portal_prop, NULL, {0}};

/* ---------------- org.freedesktop.Notifications (apps that notify without the portal) */
static void notif_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)path; (void)iface; (void)u;
	if (!strcmp(method, "Notify")) {
		const char *appn, *icon, *sum, *body; guint32 rep; GVariant *acts, *hints; gint32 tmo;
		g_variant_get(p, "(&su&s&s&s@as@a{sv}i)", &appn, &rep, &icon, &sum, &body, &acts, &hints, &tmo);
		GString *j = g_string_new("{\"app\":"); char *app = caller_app(sender); jstr(j, *app ? app : appn); g_free(app);
		g_string_append(j, ",\"kind\":\"notify\",\"title\":"); jstr(j, sum); g_string_append(j, ",\"body\":"); jstr(j, body);
		/* 1.6.3 (plan Part 14, item 2): critical (urgency 2), or a call coming in: shown at once in game mode */
		guchar urg = 1; const char *cat = NULL;
		if (hints) { g_variant_lookup(hints, "urgency", "y", &urg); g_variant_lookup(hints, "category", "&s", &cat); }
		if (urg >= 2 || (cat && (!strncmp(cat, "call.incoming", 13) || !strncmp(cat, "alarm", 5)))) g_string_append(j, ",\"urgent\":true");
		g_string_append(j, "}");
		char rid[48]; guint32 nid = ++SEQ; snprintf(rid, sizeof rid, "n%ld-%u", (long)getpid(), nid); write_request(rid, j); g_string_free(j, TRUE);
		g_variant_unref(acts); g_variant_unref(hints);
		g_dbus_method_invocation_return_value(inv, g_variant_new("(u)", rep ? rep : nid));
	} else if (!strcmp(method, "GetCapabilities")) { const char *caps[] = {"body", NULL}; g_dbus_method_invocation_return_value(inv, g_variant_new("(^as)", caps)); }
	else if (!strcmp(method, "GetServerInformation")) g_dbus_method_invocation_return_value(inv, g_variant_new("(ssss)", "Rudolf OS", "Rudolf OS", "1.1", "1.2"));
	else g_dbus_method_invocation_return_value(inv, NULL);   /* CloseNotification */
}
static const GDBusInterfaceVTable NOTIF_VT = {notif_method, NULL, NULL, {0}};

static const char XML[] =
	"<node>"
	"<interface name='org.freedesktop.portal.FileChooser'>"
	"<method name='OpenFile'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='SaveFile'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='SaveFiles'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.OpenURI'>"
	"<method name='OpenURI'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='OpenFile'><arg type='s' direction='in'/><arg type='h' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='OpenDirectory'><arg type='s' direction='in'/><arg type='h' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.Notification'>"
	"<method name='AddNotification'><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/></method>"
	"<method name='RemoveNotification'><arg type='s' direction='in'/></method>"
	"<property name='version' type='u' access='read'/><property name='SupportedOptions' type='a{sv}' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.Settings'>"
	"<method name='ReadAll'><arg type='as' direction='in'/><arg type='a{sa{sv}}' direction='out'/></method>"
	"<method name='Read'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='v' direction='out'/></method>"
	"<method name='ReadOne'><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='v' direction='out'/></method>"
	"<signal name='SettingChanged'><arg type='s'/><arg type='s'/><arg type='v'/></signal>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.ProxyResolver'>"
	"<method name='Lookup'><arg type='s' direction='in'/><arg type='as' direction='out'/></method>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.NetworkMonitor'>"
	"<method name='GetAvailable'><arg type='b' direction='out'/></method>"
	"<method name='GetMetered'><arg type='b' direction='out'/></method>"
	"<method name='GetConnectivity'><arg type='u' direction='out'/></method>"
	"<method name='GetStatus'><arg type='a{sv}' direction='out'/></method>"
	"<method name='CanReach'><arg type='s' direction='in'/><arg type='u' direction='in'/><arg type='b' direction='out'/></method>"
	"<signal name='changed'/>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.Inhibit'>"
	"<method name='Inhibit'><arg type='s' direction='in'/><arg type='u' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='CreateMonitor'><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<method name='QueryEndResponse'><arg type='o' direction='in'/></method>"
	"<property name='version' type='u' access='read'/></interface>"
	"<interface name='org.freedesktop.portal.Secret'>"
	"<method name='RetrieveSecret'><arg type='h' direction='in'/><arg type='a{sv}' direction='in'/><arg type='o' direction='out'/></method>"
	"<property name='version' type='u' access='read'/></interface>"
	"</node>";
static const char REQ_XML[] = "<node><interface name='org.freedesktop.portal.Request'><method name='Close'/>"
	"<signal name='Response'><arg type='u'/><arg type='a{sv}'/></signal></interface></node>";
static const char NOTIF_XML[] = "<node><interface name='org.freedesktop.Notifications'>"
	"<method name='Notify'><arg type='s' direction='in'/><arg type='u' direction='in'/><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='s' direction='in'/><arg type='as' direction='in'/><arg type='a{sv}' direction='in'/><arg type='i' direction='in'/><arg type='u' direction='out'/></method>"
	"<method name='CloseNotification'><arg type='u' direction='in'/></method>"
	"<method name='GetCapabilities'><arg type='as' direction='out'/></method>"
	"<method name='GetServerInformation'><arg type='s' direction='out'/><arg type='s' direction='out'/><arg type='s' direction='out'/><arg type='s' direction='out'/></method>"
	"</interface></node>";

/* ---------------- 1.6.0: Settings › Privacy › Saved passwords for apps (as the account's user, from rudolfd) */
#define SS "org.freedesktop.secrets"
static GVariant *ss_prop(GDBusConnection *b, const char *path, const char *iface, const char *prop)
{
	GVariant *r = g_dbus_connection_call_sync(b, SS, path, "org.freedesktop.DBus.Properties", "Get", g_variant_new("(ss)", iface, prop),
		G_VARIANT_TYPE("(v)"), G_DBUS_CALL_FLAGS_NO_AUTO_START, 5000, NULL, NULL);
	if (!r) return NULL;
	GVariant *v; g_variant_get(r, "(v)", &v); g_variant_unref(r); return v;
}
static int keyring_list(void)
{
	GDBusConnection *b = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL);
	GString *j = g_string_new("{\"ok\":true,\"keyring\":"); int n = 0;
	GVariant *cols = b ? ss_prop(b, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "Collections") : NULL;
	g_string_append(j, cols ? "true" : "false"); g_string_append(j, ",\"items\":[");
	if (cols) { GVariantIter ci; const char *cp; g_variant_iter_init(&ci, cols);
		while (g_variant_iter_next(&ci, "&o", &cp)) {
			GVariant *its = ss_prop(b, cp, "org.freedesktop.Secret.Collection", "Items"); if (!its) continue;
			GVariant *cl = ss_prop(b, cp, "org.freedesktop.Secret.Collection", "Label");
			GVariantIter ii; const char *ip; g_variant_iter_init(&ii, its);
			while (g_variant_iter_next(&ii, "&o", &ip) && n < 500) {
				GVariant *lb = ss_prop(b, ip, "org.freedesktop.Secret.Item", "Label"), *at = ss_prop(b, ip, "org.freedesktop.Secret.Item", "Attributes");
				const char *app = NULL, *schema = NULL; if (at) { g_variant_lookup(at, "application", "&s", &app); if (!app) g_variant_lookup(at, "app_id", "&s", &app); g_variant_lookup(at, "xdg:schema", "&s", &schema); }
				if (n++) g_string_append_c(j, ',');
				g_string_append(j, "{\"id\":"); jstr(j, ip); g_string_append(j, ",\"label\":"); jstr(j, lb ? g_variant_get_string(lb, NULL) : "");
				g_string_append(j, ",\"app\":"); jstr(j, app); g_string_append(j, ",\"schema\":"); jstr(j, schema);
				g_string_append(j, ",\"keyring\":"); jstr(j, cl ? g_variant_get_string(cl, NULL) : ""); g_string_append(j, ",\"kind\":\"item\"}");
				if (lb) g_variant_unref(lb);
				if (at) g_variant_unref(at);
			}
			g_variant_unref(its); if (cl) g_variant_unref(cl);
		}
		g_variant_unref(cols); }
	/* the Flatpak apps' own secrets (the Secret portal) */
	char *d = secrets_dir(); GDir *dir = d ? g_dir_open(d, 0, NULL) : NULL; const char *nm;
	while (dir && (nm = g_dir_read_name(dir)) && n < 600) { if (!app_id_ok(nm) || g_str_has_suffix(nm, ".tmp")) continue;
		if (n++) g_string_append_c(j, ',');
		g_string_append(j, "{\"id\":"); char *id = g_strdup_printf("app:%s", nm); jstr(j, id); g_free(id);
		g_string_append(j, ",\"label\":"); jstr(j, nm); g_string_append(j, ",\"app\":"); jstr(j, nm); g_string_append(j, ",\"kind\":\"flatpak\"}"); }
	if (dir) g_dir_close(dir); g_free(d);
	g_string_append(j, "]}\n"); fputs(j->str, stdout); g_string_free(j, TRUE); return 0;
}
static int keyring_forget(const char *id)
{
	if (!id) return 2;
	if (!strncmp(id, "app:", 4)) {
		if (!app_id_ok(id + 4)) { fprintf(stderr, "not an app\n"); return 2; }
		char *d = secrets_dir(); if (!d) return 1; char *f = g_build_filename(d, id + 4, NULL); g_free(d);
		int r = unlink(f); g_free(f); if (r && errno != ENOENT) { perror("unlink"); return 1; } puts("{\"ok\":true}"); return 0;
	}
	/* an item of the account's keyring: /org/freedesktop/secrets/collection/NAME/ITEM */
	const char *pre = "/org/freedesktop/secrets/collection/";
	if (strncmp(id, pre, strlen(pre)) || !g_variant_is_object_path(id) || strstr(id, "/../")) { fprintf(stderr, "not an item\n"); return 2; }
	const char *rest = id + strlen(pre), *sl = strchr(rest, '/'); if (!sl || !sl[1] || strchr(sl + 1, '/')) { fprintf(stderr, "not an item\n"); return 2; }
	GDBusConnection *b = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL); if (!b) return 1;
	GError *e = NULL; GVariant *r = g_dbus_connection_call_sync(b, SS, id, "org.freedesktop.Secret.Item", "Delete", NULL, G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NO_AUTO_START, 5000, NULL, &e);
	if (!r) { fprintf(stderr, "%s\n", e ? e->message : "failed"); return 1; }
	const char *pr; g_variant_get(r, "(&o)", &pr); int needs = strcmp(pr, "/"); g_variant_unref(r);
	if (needs) { fprintf(stderr, "the keyring asks for a prompt to remove it\n"); return 1; }
	puts("{\"ok\":true}"); return 0;
}

/* ---------------- 1.6.1 (docs/plan-1.6.1.md Part 26): the keyring's secrets as fingerprints, for Blitzen's guards */
static void fp_print(const char *v, size_t n)
{
	SD_K.n = 0; sd_known_add(v, n);   /* (the value and its form without spacing: sd_known_add's two) */
	for (size_t i = 0; i < SD_K.n; i++) printf("%zu %llx %llx\n", SD_K.f[i].len, (unsigned long long)SD_K.f[i].h1, (unsigned long long)SD_K.f[i].h2);
	SD_K.n = 0;
}
static const char *blz_session(GDBusConnection *b, char *out, size_t n);
static int keyring_fingerprints(void)
{
	char in[100]; unsigned long long b1 = 0, b2 = 0; if (!fgets(in, sizeof in, stdin) || sscanf(in, "%llx %llx", &b1, &b2) != 2 || !b1 || !b2) { fprintf(stderr, "B1 B2 on standard input\n"); return 2; }
	sd_known_init(b1, b2); SD_K.b1 = b1; SD_K.b2 = b2;   /* (rudolfd's own bases, as they are) */
	GDBusConnection *b = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL); int n = 0;
	GVariant *cols = b ? ss_prop(b, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "Collections") : NULL; char ses[300];
	if (cols && blz_session(b, ses, sizeof ses)) { GVariantIter ci; const char *cp; g_variant_iter_init(&ci, cols);
		while (g_variant_iter_next(&ci, "&o", &cp)) {
			GVariant *lk = ss_prop(b, cp, "org.freedesktop.Secret.Collection", "Locked"); int locked = lk && g_variant_get_boolean(lk); if (lk) g_variant_unref(lk);
			if (locked) continue;   /* (a locked keyring is never opened for this: no prompt is asked) */
			GVariant *its = ss_prop(b, cp, "org.freedesktop.Secret.Collection", "Items"); if (!its || !g_variant_n_children(its)) { if (its) g_variant_unref(its); continue; }
			GVariant *gs = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "GetSecrets",
				g_variant_new("(@aoo)", its, ses), G_VARIANT_TYPE("(a{o(oayays)})"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, NULL);
			if (!gs) continue;
			GVariant *m; g_variant_get(gs, "(@a{o(oayays)})", &m); GVariantIter it; const char *ip; GVariant *sec; g_variant_iter_init(&it, m);
			while (g_variant_iter_next(&it, "{&o@(oayays)}", &ip, &sec) && n < 2000) {
				GVariant *val = g_variant_get_child_value(sec, 2); gsize vl; const char *d = g_variant_get_fixed_array(val, &vl, 1);
				if (d && vl >= 8 && vl <= 512) { fp_print(d, vl); n++; }
				g_variant_unref(val); g_variant_unref(sec); }
			g_variant_unref(m); g_variant_unref(gs);
		} }
	if (cols) g_variant_unref(cols);
	/* the Flatpak apps' secrets (the Secret portal's files, the account's own): those that are text */
	char *dd = secrets_dir(); GDir *dir = dd ? g_dir_open(dd, 0, NULL) : NULL; const char *nm;
	while (dir && (nm = g_dir_read_name(dir)) && n < 2600) { if (!app_id_ok(nm) || g_str_has_suffix(nm, ".tmp")) continue;
		char *f = g_build_filename(dd, nm, NULL); gchar *c = NULL; gsize cl = 0;
		if (g_file_get_contents(f, &c, &cl, NULL) && cl >= 8 && cl <= 512 && !memchr(c, 0, cl)) { fp_print(c, cl); n++; }
		if (c) { memset(c, 0, cl); g_free(c); } g_free(f); }
	if (dir) g_dir_close(dir); g_free(dd);
	fflush(stdout); return 0;
}
/* ---------------- 1.6.0 (docs/plan-1.6.0.md Part 19 item 4): Blitzen's developer tokens in the account's keyring.
   rudolf-portal --keyring-store KEY LABEL   (the secret on standard input, one line)   keeps it, replacing one there
   rudolf-portal --keyring-lookup KEY        prints it (exit 1: none)
   rudolf-portal --keyring-clear KEY         removes it
   KEY: github or devlink. Attributes application=rudolf-blitzen, key=KEY (Settings › Privacy › Saved passwords for apps
   lists them as Blitzen's). The Secret Service's plain session: the secret goes over the account's own session bus only. */
/* 1.6.2 (docs/plan-1.6.2.md Part 35): and a network share's password, KEY share-ID (ID: rudolfd's 16 hex digits for the server,
   share, name and version), application=rudolf-shares, only when the person asked for it to be kept */
static int share_key_ok(const char *k) { if (!k || strncmp(k, "share-", 6) || strlen(k) != 22) return 0; for (const char *c = k + 6; *c; c++) if (!((*c >= '0' && *c <= '9') || (*c >= 'a' && *c <= 'f'))) return 0; return 1; }
/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): and a cloud's sign-in, KEY cloud-ID (rudolfd's 16 hex digits for the account, the kind, the
   address and the name), application=rudolf-cloud: a WebDAV password, or the app password Nextcloud gave */
static int cloud_key_ok(const char *k) { if (!k || strncmp(k, "cloud-", 6) || strlen(k) != 22) return 0; for (const char *c = k + 6; *c; c++) if (!((*c >= '0' && *c <= '9') || (*c >= 'a' && *c <= 'f'))) return 0; return 1; }
/* 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): and a sign-in to Google, Microsoft or Dropbox, KEY oauth-ID, application=rudolf-oauth: what the
   accounts helper keeps is sealed with a key of root's, so it is of no use to who reads it here. rudolf-portal --keyring-all oauth prints
   each of them, a line each; oauth-own-SERVICE: the ID a person registered with that service themselves ("Use my own ID"), sealed too */
static int oauth_key_ok(const char *k) { if (k && (!strcmp(k, "oauth-own-google") || !strcmp(k, "oauth-own-microsoft") || !strcmp(k, "oauth-own-dropbox"))) return 1;
	if (!k || strncmp(k, "oauth-", 6) || strlen(k) != 22) return 0; for (const char *c = k + 6; *c; c++) if (!((*c >= '0' && *c <= '9') || (*c >= 'a' && *c <= 'f'))) return 0; return 1; }
/* 1.6.5 (docs/plan-1.6.5.md Part 12): and one of Dasher's mail accounts, KEY mail-ID, application=rudolf-mail, sealed the same way; --keyring-all mail: each */
static int mail_key_ok(const char *k) { return k && !strncmp(k, "mail-", 5) && strlen(k) == 21 && strspn(k + 5, "0123456789abcdef") == 16; }
static int all_key_ok(const char *k) { return k && (!strcmp(k, "oauth") || !strcmp(k, "mail")); }
static int blz_key_ok(const char *k) { return k && (mail_key_ok(k) || !strcmp(k, "github") || !strcmp(k, "devlink") || share_key_ok(k) || cloud_key_ok(k) || oauth_key_ok(k)); }
static GVariant *blz_attrs(const char *k)
{
	GVariantBuilder a; g_variant_builder_init(&a, G_VARIANT_TYPE("a{ss}"));
	g_variant_builder_add(&a, "{ss}", "application", share_key_ok(k) ? "rudolf-shares" : cloud_key_ok(k) ? "rudolf-cloud" : !strncmp(k, "oauth", 5) ? "rudolf-oauth" : !strncmp(k, "mail", 4) ? "rudolf-mail" : "rudolf-blitzen"); if (!all_key_ok(k)) g_variant_builder_add(&a, "{ss}", "key", k); return g_variant_builder_end(&a);
}
static const char *blz_session(GDBusConnection *b, char *out, size_t n)
{
	GVariant *r = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "OpenSession",
		g_variant_new("(sv)", "plain", g_variant_new_string("")), G_VARIANT_TYPE("(vo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, NULL);
	if (!r) return NULL;
	GVariant *v; const char *o; g_variant_get(r, "(v&o)", &v, &o); snprintf(out, n, "%s", o); g_variant_unref(v); g_variant_unref(r); return out;
}
/* 1.6.2 (Part 35, found in QEMU): the account's login keyring may be locked though it has no password of its own (a
   plain keyring: gnome-keyring unlocks it without asking anyone); unlocked here when that needs no prompt. 1: unlocked */
static int blz_unlock(GDBusConnection *b, GVariant *paths)
{
	GVariant *r = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "Unlock",
		g_variant_new("(@ao)", paths), G_VARIANT_TYPE("(aoo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, NULL);
	if (!r) return 0;
	GVariant *un; const char *pr; g_variant_get(r, "(@ao&o)", &un, &pr);
	int ok = !strcmp(pr, "/") && g_variant_n_children(un) > 0; g_variant_unref(un); g_variant_unref(r); return ok;
}
static int keyring_blz(const char *op, const char *k, const char *label)
{
	int all = !strcmp(op, "all");
	if (all ? !all_key_ok(k) : !blz_key_ok(k)) { fprintf(stderr, "KEY: github, devlink, share-ID, cloud-ID, oauth-ID or mail-ID (all: oauth, mail)\n"); return 2; }
	GDBusConnection *b = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL); if (!b) { fprintf(stderr, "no session bus\n"); return 1; }
	GError *e = NULL;
	/* what is there now */
	GVariant *sr = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "SearchItems",
		g_variant_new("(@a{ss})", blz_attrs(k)), G_VARIANT_TYPE("(aoao)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	if (!sr) { fprintf(stderr, "the keyring: %s\n", e ? e->message : "no answer"); return 1; }
	GVariant *un, *lk; g_variant_get(sr, "(@ao@ao)", &un, &lk); g_variant_unref(sr);
	int rc = 1;
	if (!strcmp(op, "lookup") || all) {
		char ses[300]; gsize nu = g_variant_n_children(un);
		if (!nu && g_variant_n_children(lk) && blz_unlock(b, lk)) { g_variant_unref(un); un = g_variant_ref(lk); nu = g_variant_n_children(un); }
		if (all && !nu && !g_variant_n_children(lk)) { rc = 0; goto out; }   /* (none kept: nothing to print) */
		if (!nu) { fprintf(stderr, g_variant_n_children(lk) ? "the keyring is locked\n" : "none kept\n"); goto out; }
		if (!blz_session(b, ses, sizeof ses)) { fprintf(stderr, "no session with the keyring\n"); goto out; }
		GVariant *gs = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "GetSecrets",
			g_variant_new("(@aoo)", un, ses), G_VARIANT_TYPE("(a{o(oayays)})"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e); un = NULL;
		if (!gs) { fprintf(stderr, "%s\n", e ? e->message : "no secret"); goto out; }
		GVariant *m; g_variant_get(gs, "(@a{o(oayays)})", &m); GVariantIter it; const char *ip; GVariant *sec;
		g_variant_iter_init(&it, m);
		while (g_variant_iter_next(&it, "{&o@(oayays)}", &ip, &sec)) {
			GVariant *val = g_variant_get_child_value(sec, 2); gsize n; const char *d = g_variant_get_fixed_array(val, &n, 1);
			fwrite(d, 1, n, stdout); fputc('\n', stdout); rc = 0; g_variant_unref(val); g_variant_unref(sec); if (!all) break; }
		g_variant_unref(m); g_variant_unref(gs); goto out;
	}
	if (!strcmp(op, "clear")) {
		GVariantIter it; const char *ip; rc = 0; g_variant_iter_init(&it, un);
		while (g_variant_iter_next(&it, "&o", &ip)) { GVariant *r = g_dbus_connection_call_sync(b, SS, ip, "org.freedesktop.Secret.Item", "Delete", NULL, G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, NULL); if (r) g_variant_unref(r); else rc = 1; }
		if (!rc) puts("{\"ok\":true}");
		goto out;
	}
	/* store: the default keyring (the login keyring, unlocked at sign-in) */
	static char line[16386]; int lng = oauth_key_ok(k) || mail_key_ok(k); size_t lim = lng ? sizeof line : 4096;   /* (a sealed sign-in is long; one longer than there is room for is refused, never cut) */
	if (!fgets(line, (int)lim, stdin)) { fprintf(stderr, "give the secret on standard input\n"); rc = 2; goto out; }
	if (lng && !strchr(line, '\n')) { explicit_bzero(line, sizeof line); fprintf(stderr, "too long to keep\n"); rc = 2; goto out; }
	line[strcspn(line, "\r\n")] = 0; if (!*line) { fprintf(stderr, "an empty secret\n"); rc = 2; goto out; }
	char ses[300]; if (!blz_session(b, ses, sizeof ses)) { fprintf(stderr, "no session with the keyring\n"); goto out; }
	GVariant *al = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "ReadAlias", g_variant_new("(s)", "default"), G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	if (!al) { fprintf(stderr, "%s\n", e ? e->message : "no default keyring"); goto out; }
	const char *col; g_variant_get(al, "(&o)", &col); if (!strcmp(col, "/")) { fprintf(stderr, "no default keyring\n"); g_variant_unref(al); goto out; }
	GVariantBuilder pr; g_variant_builder_init(&pr, G_VARIANT_TYPE("a{sv}"));
	g_variant_builder_add(&pr, "{sv}", "org.freedesktop.Secret.Item.Label", g_variant_new_string(label && *label ? label : share_key_ok(k) ? "Network share" : cloud_key_ok(k) ? "Cloud" : oauth_key_ok(k) ? "Sign-in" : mail_key_ok(k) ? "Mail account" : "Blitzen"));
	g_variant_builder_add(&pr, "{sv}", "org.freedesktop.Secret.Item.Attributes", blz_attrs(k));
	GVariant *secret = g_variant_new("(o@ay@ays)", ses, g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, "", 0, 1),
		g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, line, strlen(line), 1), "text/plain");
	g_variant_ref_sink(secret); GVariant *props = g_variant_ref_sink(g_variant_builder_end(&pr));
	GVariant *cr = g_dbus_connection_call_sync(b, SS, col, "org.freedesktop.Secret.Collection", "CreateItem", g_variant_new("(@a{sv}@(oayays)b)", props, secret, TRUE),
		G_VARIANT_TYPE("(oo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	/* (a locked default keyring that unlocks without a prompt: unlocked, then asked once more) */
	if (!cr && e && strstr(e->message, "IsLocked")) {
		const char *one[] = { col }; g_clear_error(&e);
		if (blz_unlock(b, g_variant_new_objv(one, 1)))
			cr = g_dbus_connection_call_sync(b, SS, col, "org.freedesktop.Secret.Collection", "CreateItem", g_variant_new("(@a{sv}@(oayays)b)", props, secret, TRUE),
				G_VARIANT_TYPE("(oo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
		else e = g_error_new_literal(G_IO_ERROR, G_IO_ERROR_FAILED, "the keyring is locked (it asks for its password to be unlocked)");
	}
	g_variant_unref(props); g_variant_unref(secret);
	explicit_bzero(line, sizeof line); g_variant_unref(al);
	if (!cr) { fprintf(stderr, "%s\n", e ? e->message : "not kept"); goto out; }
	const char *it2, *prm; g_variant_get(cr, "(&o&o)", &it2, &prm);
	if (strcmp(prm, "/")) fprintf(stderr, "the keyring asks for a prompt to keep it\n"); else { puts("{\"ok\":true}"); rc = 0; }
	g_variant_unref(cr);
out:
	if (un) g_variant_unref(un);
	g_variant_unref(lk); if (e) g_error_free(e); return rc;
}
/* ---------------- 1.6.3 (docs/plan-1.6.3.md Part 7, step 1): Oracle's own password manager, its passwords in the account's keyring.
   rudolf-portal --webpw list   {"ok":true,"items":[{"origin","user","when"}]}: names only, never a password
   rudolf-portal --webpw get    standard input "ORIGIN\nUSER\n": the password (exit 1: none kept)
   rudolf-portal --webpw set    standard input "ORIGIN\nUSER\nPASSWORD\n": kept, replacing the one for ORIGIN and USER
   rudolf-portal --webpw del    standard input "ORIGIN\nUSER\n": removed
   Attributes application=rudolf-oracle, origin=ORIGIN (https://HOST[:PORT], exactly: a site's own origin, never a parent domain),
   user=USER; label "Oracle: HOST (USER)". The default (login) keyring, unlocked by the account's sign-in and locked with it.
   Everything arrives on standard input, so nothing of it is in a command line (any user can read those); the Secret Service's
   plain session, the account's own session bus only (as --keyring-store). */
static int webpw_origin_ok(const char *o)
{
	if (!o || strncmp(o, "https://", 8)) return 0;
	const char *h = o + 8; size_t n = strlen(h); if (!n || n > 260) return 0;
	const char *c = strchr(h, ':'); size_t hl = c ? (size_t)(c - h) : n; if (!hl || hl > 253 || h[0] == '.' || h[0] == '-') return 0;
	for (size_t i = 0; i < hl; i++) if (!((h[i] >= 'a' && h[i] <= 'z') || (h[i] >= '0' && h[i] <= '9') || h[i] == '.' || h[i] == '-')) return 0;
	if (c) { size_t pl = strlen(c + 1); if (!pl || pl > 5 || strspn(c + 1, "0123456789") != pl || atoi(c + 1) < 1 || atoi(c + 1) > 65535) return 0; }
	return 1;
}
static int webpw_user_ok(const char *u) { size_t n = u ? strlen(u) : 0; if (n > 200) return 0; for (const unsigned char *c = (const unsigned char *)u; c && *c; c++) if (*c < 0x20 || *c == 0x7f) return 0; return u != NULL; }
static GVariant *webpw_attrs(const char *origin, const char *user)
{
	GVariantBuilder a; g_variant_builder_init(&a, G_VARIANT_TYPE("a{ss}"));
	g_variant_builder_add(&a, "{ss}", "application", "rudolf-oracle");
	if (origin) g_variant_builder_add(&a, "{ss}", "origin", origin);
	if (user) g_variant_builder_add(&a, "{ss}", "user", user);
	return g_variant_builder_end(&a);
}
/* the items for ATTRS, unlocked (a keyring locked though it needs no password of its own is unlocked: blz_unlock); NULL: none */
static GVariant *webpw_find(GDBusConnection *b, GVariant *attrs, int *locked)
{
	GError *e = NULL; *locked = 0;
	GVariant *sr = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "SearchItems",
		g_variant_new("(@a{ss})", attrs), G_VARIANT_TYPE("(aoao)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	if (!sr) { if (e) g_error_free(e); return NULL; }
	GVariant *un, *lk; g_variant_get(sr, "(@ao@ao)", &un, &lk); g_variant_unref(sr);
	if (g_variant_n_children(lk)) { if (blz_unlock(b, lk)) { GVariantBuilder m; g_variant_builder_init(&m, G_VARIANT_TYPE("ao")); GVariantIter i; const char *p;
			g_variant_iter_init(&i, un); while (g_variant_iter_next(&i, "&o", &p)) g_variant_builder_add(&m, "o", p);
			g_variant_iter_init(&i, lk); while (g_variant_iter_next(&i, "&o", &p)) g_variant_builder_add(&m, "o", p);
			g_variant_unref(un); un = g_variant_ref_sink(g_variant_builder_end(&m)); }
		else *locked = 1; }
	g_variant_unref(lk); return un;
}
/* a line of standard input (at most N-1 bytes), its end of line taken off; 0: none */
static int webpw_line(char *out, size_t n) { if (!fgets(out, n, stdin)) return 0; out[strcspn(out, "\r\n")] = 0; return 1; }
static int keyring_webpw(const char *op)
{
	GDBusConnection *b = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, NULL); if (!b) { fprintf(stderr, "no session bus\n"); return 1; }
	int locked = 0, rc = 1;
	if (!strcmp(op, "list")) {
		GVariant *its = webpw_find(b, webpw_attrs(NULL, NULL), &locked);
		GString *j = g_string_new("{\"ok\":true,\"locked\":"); g_string_append(j, locked ? "true" : "false"); g_string_append(j, ",\"items\":[");
		int n = 0; GVariantIter i; const char *ip;
		if (its) { g_variant_iter_init(&i, its);
			while (g_variant_iter_next(&i, "&o", &ip) && n < 2000) {
				GVariant *at = ss_prop(b, ip, "org.freedesktop.Secret.Item", "Attributes"), *cr = ss_prop(b, ip, "org.freedesktop.Secret.Item", "Created");
				const char *o = NULL, *u = NULL; if (at) { g_variant_lookup(at, "origin", "&s", &o); g_variant_lookup(at, "user", "&s", &u); }
				if (o && u && webpw_origin_ok(o) && webpw_user_ok(u)) {
					g_string_append(j, n++ ? ",{\"origin\":" : "{\"origin\":"); jstr(j, o); g_string_append(j, ",\"user\":"); jstr(j, u);
					g_string_append_printf(j, ",\"when\":%llu}", cr ? (unsigned long long)g_variant_get_uint64(cr) : 0ULL); }
				if (at) { g_variant_unref(at); } if (cr) { g_variant_unref(cr); }
			}
			g_variant_unref(its); }
		g_string_append(j, "]}"); puts(j->str); g_string_free(j, TRUE); return 0;
	}
	char origin[300], user[220], pw[1100];
	if (!webpw_line(origin, sizeof origin) || !webpw_line(user, sizeof user) || !webpw_origin_ok(origin) || !webpw_user_ok(user)) { fprintf(stderr, "give the site's origin (https://HOST[:PORT]) and the user name on standard input\n"); return 2; }
	if (!strcmp(op, "get") || !strcmp(op, "del")) {
		GVariant *its = webpw_find(b, webpw_attrs(origin, user), &locked);
		if (!its || !g_variant_n_children(its)) { fprintf(stderr, locked ? "the keyring is locked\n" : "none kept\n"); if (its) g_variant_unref(its); return 1; }
		if (!strcmp(op, "del")) {
			GVariantIter i; const char *ip; rc = 0; g_variant_iter_init(&i, its);
			while (g_variant_iter_next(&i, "&o", &ip)) { GVariant *r = g_dbus_connection_call_sync(b, SS, ip, "org.freedesktop.Secret.Item", "Delete", NULL, G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, NULL); if (r) g_variant_unref(r); else rc = 1; }
			g_variant_unref(its); if (!rc) puts("{\"ok\":true}"); return rc;
		}
		char ses[300]; GError *e = NULL; if (!blz_session(b, ses, sizeof ses)) { g_variant_unref(its); fprintf(stderr, "no session with the keyring\n"); return 1; }
		GVariant *gs = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "GetSecrets",
			g_variant_new("(@aoo)", its, ses), G_VARIANT_TYPE("(a{o(oayays)})"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
		if (!gs) { fprintf(stderr, "%s\n", e ? e->message : "no secret"); if (e) g_error_free(e); return 1; }
		GVariant *m; g_variant_get(gs, "(@a{o(oayays)})", &m); GVariantIter it; const char *ip; GVariant *sec; g_variant_iter_init(&it, m);
		if (g_variant_iter_next(&it, "{&o@(oayays)}", &ip, &sec)) {
			GVariant *val = g_variant_get_child_value(sec, 2); gsize n; const char *d = g_variant_get_fixed_array(val, &n, 1);
			fwrite(d, 1, n, stdout); fputc('\n', stdout); rc = 0; g_variant_unref(val); g_variant_unref(sec); }
		g_variant_unref(m); g_variant_unref(gs); return rc;
	}
	if (strcmp(op, "set")) { fprintf(stderr, "list, get, set or del\n"); return 2; }
	if (!webpw_line(pw, sizeof pw) || !*pw || strlen(pw) > 1000) { explicit_bzero(pw, sizeof pw); fprintf(stderr, "give the password on standard input (1 to 1000 bytes)\n"); return 2; }
	char ses[300]; GError *e = NULL; if (!blz_session(b, ses, sizeof ses)) { explicit_bzero(pw, sizeof pw); fprintf(stderr, "no session with the keyring\n"); return 1; }
	GVariant *al = g_dbus_connection_call_sync(b, SS, "/org/freedesktop/secrets", "org.freedesktop.Secret.Service", "ReadAlias", g_variant_new("(s)", "default"), G_VARIANT_TYPE("(o)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	const char *col = NULL; if (al) g_variant_get(al, "(&o)", &col);
	if (!al || !strcmp(col, "/")) { explicit_bzero(pw, sizeof pw); fprintf(stderr, "no default keyring\n"); if (al) g_variant_unref(al); if (e) g_error_free(e); return 1; }
	char label[600]; snprintf(label, sizeof label, "Oracle: %s (%s)", origin + 8, *user ? user : "no user name");
	GVariantBuilder pr; g_variant_builder_init(&pr, G_VARIANT_TYPE("a{sv}"));
	g_variant_builder_add(&pr, "{sv}", "org.freedesktop.Secret.Item.Label", g_variant_new_string(label));
	g_variant_builder_add(&pr, "{sv}", "org.freedesktop.Secret.Item.Attributes", webpw_attrs(origin, user));
	GVariant *secret = g_variant_ref_sink(g_variant_new("(o@ay@ays)", ses, g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, "", 0, 1),
		g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, pw, strlen(pw), 1), "text/plain"));
	explicit_bzero(pw, sizeof pw);
	GVariant *props = g_variant_ref_sink(g_variant_builder_end(&pr));
	GVariant *cr = g_dbus_connection_call_sync(b, SS, col, "org.freedesktop.Secret.Collection", "CreateItem", g_variant_new("(@a{sv}@(oayays)b)", props, secret, TRUE),
		G_VARIANT_TYPE("(oo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
	if (!cr && e && strstr(e->message, "IsLocked")) {   /* (as --keyring-store: a locked keyring that unlocks without a prompt) */
		const char *one[] = { col }; g_clear_error(&e);
		if (blz_unlock(b, g_variant_new_objv(one, 1)))
			cr = g_dbus_connection_call_sync(b, SS, col, "org.freedesktop.Secret.Collection", "CreateItem", g_variant_new("(@a{sv}@(oayays)b)", props, secret, TRUE),
				G_VARIANT_TYPE("(oo)"), G_DBUS_CALL_FLAGS_NONE, 10000, NULL, &e);
		else e = g_error_new_literal(G_IO_ERROR, G_IO_ERROR_FAILED, "the keyring is locked");
	}
	g_variant_unref(props); g_variant_unref(secret); g_variant_unref(al);
	if (!cr) { fprintf(stderr, "%s\n", e ? e->message : "not kept"); if (e) g_error_free(e); return 1; }
	const char *it2, *prm; g_variant_get(cr, "(&o&o)", &it2, &prm);
	if (strcmp(prm, "/")) fprintf(stderr, "the keyring asks for a prompt to keep it\n"); else { puts("{\"ok\":true}"); rc = 0; }
	g_variant_unref(cr); return rc;
}
/* ---------------- 1.6.0 (docs/plan-1.6.0.md Part 14, third step): the keyring's prompts. gnome-keyring-daemon asks
   gcr's prompter (org.gnome.keyring.SystemPrompter on the session bus) when an app creates a keyring or needs one
   unlocked; Rudolf OS has no gcr-prompter (a GNOME window), so this portal answers in its place, with gcr's protocol
   (org.gnome.keyring.internal.Prompter, the daemon's org.gnome.keyring.internal.Prompter.Callback) and its secret
   exchange, and the desktop draws the question (a request file, as the file dialogs; the answer through rudolfd). */

/* gcr's secret exchange "sx-aes-1" (gcr-secret-exchange.c): Diffie-Hellman in IKE's 1536-bit group (RFC 3526, base 2),
   the shared value (unsigned, big-endian, kept at the prime's 192 bytes, leading zero bytes and all, as gnome-keyring-daemon keeps it) through HKDF-SHA256 (no salt: 32 zero bytes; no info) to a
   16-byte key, the secret in AES-128-CBC with PKCS#7 padding and a random 16-byte IV; each side's message a key file
   "[sx-aes-1]" with public= (and secret=, iv=) in base64. */
#define SX_P "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7EDEE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF0598DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB9ED529077096966D670C354E4ABC9804F1746C08CA237327FFFFFFFFFFFFFFFF"
#define SX_G "sx-aes-1"
typedef struct { BIGNUM *priv; unsigned char pub[192]; int npub, generated, derived; unsigned char key[16]; } sx;
static BIGNUM *sx_prime(void) { static BIGNUM *p; if (!p) BN_hex2bn(&p, SX_P); return p; }
static void sx_clear(sx *x) { BN_clear_free(x->priv); x->priv = NULL; x->npub = x->generated = x->derived = 0; OPENSSL_cleanse(x->key, sizeof x->key); }
static int sx_generate(sx *x)
{
	BIGNUM *p = sx_prime(), *g = BN_new(), *pub = BN_new(); BN_CTX *c = BN_CTX_new(); int ok = 0;
	BN_clear_free(x->priv); x->priv = BN_secure_new(); x->derived = 0;
	if (!p || !g || !pub || !c || !x->priv || !BN_set_word(g, 2)) goto out;
	/* as egg_dh_gen_pair: a random number of the prime's bits, not zero, below 2^(bits-1) */
	do { if (!BN_priv_rand(x->priv, 1536, BN_RAND_TOP_ANY, BN_RAND_BOTTOM_ANY)) goto out; BN_clear_bit(x->priv, 1535); } while (BN_is_zero(x->priv));
	BN_set_flags(x->priv, BN_FLG_CONSTTIME);
	if (!BN_mod_exp(pub, g, x->priv, p, c)) goto out;
	x->npub = BN_bn2bin(pub, x->pub); x->generated = ok = x->npub > 0;
out:	BN_free(g); BN_free(pub); BN_CTX_free(c); return ok;
}
static int sx_derive(sx *x, const unsigned char *peer, size_t n)
{
	BIGNUM *p = sx_prime(), *q = BN_bin2bn(peer, (int)n, NULL), *k = BN_secure_new(), *lim = BN_dup(p); BN_CTX *c = BN_CTX_new(); int ok = 0;
	unsigned char ikm[192], zero[32] = {0}; int ni = 0; size_t kl = sizeof x->key; EVP_PKEY_CTX *h = NULL;
	if (!q || !k || !lim || !c || !x->priv || !BN_sub_word(lim, 1)) goto out;
	if (BN_cmp(q, BN_value_one()) <= 0 || BN_cmp(q, lim) >= 0) goto out;          /* 1 < peer < p-1 */
	if (!BN_mod_exp(k, q, x->priv, p, c) || (ni = BN_bn2binpad(k, ikm, (BN_num_bits(p) + 7) / 8)) <= 0) goto out;
	h = EVP_PKEY_CTX_new_id(EVP_PKEY_HKDF, NULL);
	ok = h && EVP_PKEY_derive_init(h) > 0 && EVP_PKEY_CTX_set_hkdf_md(h, EVP_sha256()) > 0 && EVP_PKEY_CTX_set1_hkdf_salt(h, zero, sizeof zero) > 0 &&
		EVP_PKEY_CTX_set1_hkdf_key(h, ikm, ni) > 0 && EVP_PKEY_derive(h, x->key, &kl) > 0 && kl == sizeof x->key;
	x->derived = ok;
out:	OPENSSL_cleanse(ikm, sizeof ikm); EVP_PKEY_CTX_free(h); BN_free(q); BN_clear_free(k); BN_free(lim); BN_CTX_free(c); return ok;
}
static char *sx_out(GKeyFile *k) { char *r = g_key_file_to_data(k, NULL, NULL); g_strchug(r); g_key_file_free(k); return r; }
static void sx_set64(GKeyFile *k, const char *f, const unsigned char *d, size_t n) { char *b = g_base64_encode(d, n); g_key_file_set_value(k, SX_G, f, b); g_free(b); }
static unsigned char *sx_get64(GKeyFile *k, const char *f, gsize *n) { char *v = g_key_file_get_value(k, SX_G, f, NULL); unsigned char *r = v ? g_base64_decode(v, n) : NULL; g_free(v); return r; }
/* gcr_secret_exchange_begin: a new key pair, our public key */
static char *sx_begin(sx *x)
{
	sx_clear(x); if (!sx_generate(x)) return NULL;
	GKeyFile *k = g_key_file_new(); sx_set64(k, "public", x->pub, x->npub); return sx_out(k);
}
/* gcr_secret_exchange_receive: the other side's public key (the transport key derived once), and its secret if it sent one
   (*secret, NUL-terminated, to be wiped by the caller) */
static int sx_receive(sx *x, const char *text, char **secret, gsize *ns)
{
	if (secret) *secret = NULL;
	GKeyFile *k = g_key_file_new(); int ok = 0; unsigned char *peer = NULL, *iv = NULL, *ct = NULL; gsize np = 0, niv = 0, nct = 0;
	if (!text || !g_key_file_load_from_data(k, text, strlen(text), G_KEY_FILE_NONE, NULL)) goto out;
	if (!x->generated && !sx_generate(x)) goto out;
	if (!x->derived) { if (!(peer = sx_get64(k, "public", &np)) || !np || np > 192 || !sx_derive(x, peer, np)) goto out; }
	ok = 1;
	if (g_key_file_has_key(k, SX_G, "secret", NULL)) {
		ok = 0; iv = sx_get64(k, "iv", &niv); ct = sx_get64(k, "secret", &nct);
		if (!iv || niv != 16 || !ct || !nct || nct % 16) goto out;
		EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); char *pl = g_malloc0(nct + 16); int a = 0, b = 0;
		if (c && EVP_DecryptInit_ex(c, EVP_aes_128_cbc(), NULL, x->key, iv) > 0 && EVP_DecryptUpdate(c, (unsigned char *)pl, &a, ct, (int)nct) > 0 && EVP_DecryptFinal_ex(c, (unsigned char *)pl + a, &b) > 0) {
			pl[a + b] = 0; if (secret) { *secret = pl; pl = NULL; } if (ns) *ns = (gsize)(a + b); ok = 1;
		}
		if (pl) { OPENSSL_cleanse(pl, nct + 16); g_free(pl); }
		EVP_CIPHER_CTX_free(c);
	}
out:	g_free(peer); g_free(iv); if (ct) { OPENSSL_cleanse(ct, nct); g_free(ct); } g_key_file_free(k); return ok;
}
/* gcr_secret_exchange_send: our public key, and the secret encrypted (none: only the key, as for a confirmation) */
static char *sx_send(sx *x, const char *secret, size_t n)
{
	if (!x->derived) return NULL;
	GKeyFile *k = g_key_file_new(); sx_set64(k, "public", x->pub, x->npub);
	if (secret) {
		unsigned char iv[16], *ct = g_malloc(n + 16); int a = 0, b = 0, ok = 0; EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
		if (c && RAND_bytes(iv, sizeof iv) == 1 && EVP_EncryptInit_ex(c, EVP_aes_128_cbc(), NULL, x->key, iv) > 0 &&
		    EVP_EncryptUpdate(c, ct, &a, (const unsigned char *)secret, (int)n) > 0 && EVP_EncryptFinal_ex(c, ct + a, &b) > 0) ok = 1;
		EVP_CIPHER_CTX_free(c);
		if (ok) { sx_set64(k, "secret", ct, (size_t)(a + b)); sx_set64(k, "iv", iv, sizeof iv); }
		g_free(ct); if (!ok) { g_key_file_free(k); return NULL; }
	}
	return sx_out(k);
}

/* who asked: an app calling a Secret Service prompt's Prompt() (libsecret does, after CreateCollection or Unlock), seen
   by a second connection that only watches (the bus's monitoring, the same user's own bus); the daemon's
   BeginPrompting follows it. The app's Flatpak ID, else its program's name. */
static char *LAST_APP, *LAST_PROC; static gint64 LAST_T;
static void app_of_pid(guint32 pid, char **app, char **proc)
{
	char path[64], *text = NULL; *app = NULL; *proc = NULL;
	snprintf(path, sizeof path, "/proc/%u/root/.flatpak-info", pid);
	if (g_file_get_contents(path, &text, NULL, NULL)) { GKeyFile *k = g_key_file_new(); if (g_key_file_load_from_data(k, text, -1, 0, NULL)) *app = g_key_file_get_string(k, "Application", "name", NULL); g_key_file_free(k); g_free(text); }
	snprintf(path, sizeof path, "/proc/%u/comm", pid);
	if (g_file_get_contents(path, &text, NULL, NULL)) { g_strstrip(text); *proc = text; }
}
static gboolean mon_seen(gpointer u)
{
	char *sender = u;
	guint32 pid = sender_pid(sender);
	if (pid) { g_free(LAST_APP); g_free(LAST_PROC); app_of_pid(pid, &LAST_APP, &LAST_PROC); LAST_T = g_get_monotonic_time(); }
	g_free(sender); return FALSE;
}
static GDBusMessage *mon_filter(GDBusConnection *c, GDBusMessage *m, gboolean incoming, gpointer u)
{
	(void)c; (void)u;
	if (!incoming || g_dbus_message_get_message_type(m) != G_DBUS_MESSAGE_TYPE_METHOD_CALL) return m;
	if (!g_strcmp0(g_dbus_message_get_interface(m), "org.freedesktop.Secret.Prompt") && !g_strcmp0(g_dbus_message_get_member(m), "Prompt") && g_dbus_message_get_sender(m))
		g_idle_add(mon_seen, g_strdup(g_dbus_message_get_sender(m)));
	g_object_unref(m); return NULL;   /* (a monitor never answers what it sees) */
}
static void mon_start(void)
{
	char *a = g_dbus_address_get_for_bus_sync(G_BUS_TYPE_SESSION, NULL, NULL); if (!a) return;
	GDBusConnection *m = g_dbus_connection_new_for_address_sync(a, G_DBUS_CONNECTION_FLAGS_AUTHENTICATION_CLIENT | G_DBUS_CONNECTION_FLAGS_MESSAGE_BUS_CONNECTION, NULL, NULL, NULL); g_free(a);
	if (!m) return;
	g_dbus_connection_add_filter(m, mon_filter, NULL, NULL);
	const char *rules[] = {"type='method_call',interface='org.freedesktop.Secret.Prompt',member='Prompt'", NULL};
	GError *e = NULL; GVariant *r = g_dbus_connection_call_sync(m, "org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus.Monitoring", "BecomeMonitor",
		g_variant_new("(^asu)", rules, 0), NULL, 0, 3000, NULL, &e);
	if (r) g_variant_unref(r); else { fprintf(stderr, "rudolf-portal: the keyring's prompts will not name the app (%s)\n", e ? e->message : "?"); g_clear_error(&e); g_object_unref(m); }
}

/* the prompter: one prompt shown at a time (as gcr-prompter), the others wait their turn */
#define KP_IFACE "org.gnome.keyring.internal.Prompter"
#define KP_CB "org.gnome.keyring.internal.Prompter.Callback"
typedef struct { char *name, *path, *rid, *app, *proc, *type; guint watch; int refs, dead, ready, received; GVariantDict *props; sx x; } kprompt;
static GList *KP_ALL, *KP_WAIT; static kprompt *KP_ACTIVE;
static void kp_unref(kprompt *k)
{
	if (--k->refs) return;
	g_free(k->name); g_free(k->path); g_free(k->rid); g_free(k->app); g_free(k->proc); g_free(k->type);
	if (k->props) g_variant_dict_unref(k->props);
	sx_clear(&k->x); g_free(k);
}
static kprompt *kp_find(const char *name, const char *path)
{
	for (GList *l = KP_ALL; l; l = l->next) { kprompt *k = l->data; if (!strcmp(k->name, name) && !strcmp(k->path, path)) return k; }
	return NULL;
}
static void kp_next(void);
static int kp_b(kprompt *k, const char *key);
static void kp_unask(kprompt *k)
{
	if (!k->rid) return;
	char f[256]; snprintf(f, sizeof f, DIR_ "/req/%s.json", k->rid); unlink(f); snprintf(f, sizeof f, DIR_ "/resp/%s.json", k->rid); unlink(f);
	g_free(k->rid); k->rid = NULL;
}
static void kp_stop(kprompt *k, int done)
{
	if (k->dead) return;
	k->dead = 1; KP_ALL = g_list_remove(KP_ALL, k); KP_WAIT = g_list_remove(KP_WAIT, k); if (KP_ACTIVE == k) KP_ACTIVE = NULL;
	kp_unask(k);   /* (the desktop closes the question when its request is gone) */
	if (k->watch) g_bus_unwatch_name(k->watch);
	if (done) g_dbus_connection_call(BUS, k->name, k->path, KP_CB, "PromptDone", g_variant_new("()"), G_VARIANT_TYPE("()"), G_DBUS_CALL_FLAGS_NO_AUTO_START, -1, NULL, NULL, NULL);
	kp_unref(k);
}
static void kp_ready_done(GObject *s, GAsyncResult *res, gpointer u)
{
	kprompt *k = u; GError *e = NULL; GVariant *r = g_dbus_connection_call_finish(G_DBUS_CONNECTION(s), res, &e);
	if (r) g_variant_unref(r);
	if (!k->dead) { k->ready = 1; if (e) { fprintf(stderr, "rudolf-portal: the keyring's prompt: %s\n", e->message); kp_stop(k, 0); kp_next(); } }
	g_clear_error(&e); kp_unref(k);
}
/* PromptReady(reply, properties, exchange): "" when first ready, then "yes" or "no" with the password (sent encrypted) */
static void kp_send_ready(kprompt *k, const char *reply, const char *secret)
{
	char *sent = k->received ? sx_send(&k->x, secret, secret ? strlen(secret) : 0) : sx_begin(&k->x);
	if (!sent) { fprintf(stderr, "rudolf-portal: the keyring's prompt: the secret exchange failed\n"); kp_stop(k, 1); kp_next(); return; }
	/* (the properties sent back each as a variant in the variant, as gcr's prompter sends them: its callback unwraps them) */
	GVariantBuilder b; g_variant_builder_init(&b, G_VARIANT_TYPE("a{sv}"));
	const char *cl = NULL; gboolean ch = FALSE;
	if (k->props && g_variant_dict_lookup(k->props, "choice-label", "&s", &cl) && cl && *cl && g_variant_dict_lookup(k->props, "choice-chosen", "b", &ch))
		g_variant_builder_add(&b, "{sv}", "choice-chosen", g_variant_new_variant(g_variant_new_boolean(ch)));
	/* (a new password's strength, as gcr's dialog sets it: the daemon asks "Store passwords unencrypted?" only at 0, empty) */
	if (secret && kp_b(k, "password-new")) g_variant_builder_add(&b, "{sv}", "password-strength", g_variant_new_variant(g_variant_new_int32(*secret ? 1 : 0)));
	k->ready = 0; k->refs++;
	g_dbus_connection_call(BUS, k->name, k->path, KP_CB, "PromptReady", g_variant_new("(sa{sv}s)", reply, &b, sent), G_VARIANT_TYPE("()"),
		G_DBUS_CALL_FLAGS_NO_AUTO_START, -1, NULL, kp_ready_done, k);
	g_free(sent);
}
static void kp_next(void)
{
	if (KP_ACTIVE || !KP_WAIT) return;
	KP_ACTIVE = KP_WAIT->data; KP_WAIT = g_list_delete_link(KP_WAIT, KP_WAIT);
	kp_send_ready(KP_ACTIVE, "", NULL);
}
static void kp_vanished(GDBusConnection *c, const char *name, gpointer u)
{
	(void)c; (void)u;
	for (GList *l = KP_ALL; l;) { kprompt *k = l->data; l = l->next; if (!strcmp(k->name, name)) kp_stop(k, 0); }
	kp_next();
}
static const char *kp_s(kprompt *k, const char *key) { const char *v = NULL; if (k->props) g_variant_dict_lookup(k->props, key, "&s", &v); return v ? v : ""; }
static int kp_b(kprompt *k, const char *key) { gboolean v = FALSE; if (k->props) g_variant_dict_lookup(k->props, key, "b", &v); return v; }
/* the question for the desktop: what the daemon says (title, message, description, a warning such as a wrong password),
   whether a new password is chosen (asked twice), the choice (unlock it whenever I sign in), and who asked */
static void kp_ask(kprompt *k)
{
	g_free(k->rid); k->rid = g_strdup_printf("k%ld-%u", (long)getpid(), ++SEQ);
	GString *j = g_string_new("{\"app\":"); jstr(j, k->app); g_string_append(j, ",\"proc\":"); jstr(j, k->proc);
	g_string_append(j, ",\"kind\":\"keyring\",\"type\":"); jstr(j, k->type);
	const char *f[][2] = {{"title", "title"}, {"message", "message"}, {"description", "description"}, {"warning", "warning"}, {"choice-label", "choice"}, {"continue-label", "cont"}, {"cancel-label", "cancel"}};
	for (size_t i = 0; i < G_N_ELEMENTS(f); i++) { g_string_append_printf(j, ",\"%s\":", f[i][1]); jstr(j, kp_s(k, f[i][0])); }
	g_string_append_printf(j, ",\"newpass\":%s,\"chosen\":%s}", kp_b(k, "password-new") ? "true" : "false", kp_b(k, "choice-chosen") ? "true" : "false");
	write_request(k->rid, j); g_string_free(j, TRUE);
}
/* a JSON string field of the desktop's answer ({"response":0,"password":"…","chosen":true}), \u escapes with surrogate pairs */
static char *json_field(const char *t, const char *key)
{
	char pat[40]; snprintf(pat, sizeof pat, "\"%s\"", key); const char *p = strstr(t, pat); if (!p) return NULL;
	p += strlen(pat); while (*p == ' ' || *p == ':') p++; if (*p != '"') return NULL;
	GString *v = g_string_new(NULL); p++;
	while (*p && *p != '"') {
		if (*p == '\\' && p[1]) { p++;
			if (*p == 'u' && g_ascii_isxdigit(p[1]) && g_ascii_isxdigit(p[2]) && g_ascii_isxdigit(p[3]) && g_ascii_isxdigit(p[4])) {
				unsigned c = (unsigned)strtoul((char[]){p[1], p[2], p[3], p[4], 0}, NULL, 16); p += 4;
				if (c >= 0xD800 && c < 0xDC00 && p[1] == '\\' && p[2] == 'u') { unsigned d = (unsigned)strtoul((char[]){p[3], p[4], p[5], p[6], 0}, NULL, 16); if (d >= 0xDC00 && d < 0xE000) { c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00); p += 6; } }
				g_string_append_unichar(v, c);
			} else g_string_append_c(v, *p == 'n' ? '\n' : *p == 't' ? '\t' : *p);
		} else g_string_append_c(v, *p);
		p++;
	}
	char *r = g_strndup(v->str, v->len); OPENSSL_cleanse(v->str, v->allocated_len); g_string_free(v, TRUE); return r;
}
/* the desktop answered (rudolfd writes it, 0600, as the prompt's user): yes with the password, or no */
static void kp_check(void)
{
	kprompt *k = KP_ACTIVE; if (!k || !k->rid || k->ready) return;
	char f[256], *t = NULL; gsize n = 0; snprintf(f, sizeof f, DIR_ "/resp/%s.json", k->rid);
	if (!g_file_get_contents(f, &t, &n, NULL)) return;
	unlink(f); g_free(k->rid); k->rid = NULL;
	guint32 code = 2; const char *r = strstr(t, "\"response\""); if (r && (r = strchr(r, ':'))) code = (guint32)strtoul(r + 1, NULL, 10);
	int yes = code == 0, pw = !strcmp(k->type, "password");
	char *secret = yes && pw ? json_field(t, "password") : NULL; if (yes && pw && !secret) secret = g_strdup("");
	const char *ch = strstr(t, "\"chosen\""); if (ch && (ch = strchr(ch, ':'))) { while (*++ch == ' ') {} g_variant_dict_insert(k->props, "choice-chosen", "b", !strncmp(ch, "true", 4)); }
	OPENSSL_cleanse(t, n); g_free(t);
	kp_send_ready(k, yes ? "yes" : "no", secret);
	if (secret) { OPENSSL_cleanse(secret, strlen(secret)); g_free(secret); }
}
static void kp_method(GDBusConnection *c, const char *sender, const char *path, const char *iface, const char *method, GVariant *p, GDBusMethodInvocation *inv, gpointer u)
{
	(void)c; (void)path; (void)iface; (void)u;
	if (!strcmp(method, "BeginPrompting")) {
		const char *cp; g_variant_get(p, "(&o)", &cp);
		if (kp_find(sender, cp)) { g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.Failed", "Already begun prompting for this prompt callback"); return; }
		kprompt *k = g_new0(kprompt, 1); k->refs = 1; k->name = g_strdup(sender); k->path = g_strdup(cp); k->props = g_variant_dict_new(NULL);
		k->watch = g_bus_watch_name_on_connection(BUS, sender, G_BUS_NAME_WATCHER_FLAGS_NONE, NULL, kp_vanished, NULL, NULL);
		KP_ALL = g_list_append(KP_ALL, k); KP_WAIT = g_list_append(KP_WAIT, k);
		g_dbus_method_invocation_return_value(inv, g_variant_new("()"));
		kp_next();
	} else if (!strcmp(method, "PerformPrompt")) {
		const char *cp, *type, *ex; GVariantIter *it; g_variant_get(p, "(&o&sa{sv}&s)", &cp, &type, &it, &ex);
		kprompt *k = kp_find(sender, cp); const char *err = !k || k != KP_ACTIVE ? "Not begun prompting for this prompt callback" : !k->ready ? "Already performing a prompt for this prompt callback" : NULL;
		if (err) { g_variant_iter_free(it); g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.Failed", err); return; }
		const char *key; GVariant *v; while (g_variant_iter_loop(it, "{&sv}", &key, &v)) g_variant_dict_insert_value(k->props, key, v);
		g_variant_iter_free(it);
		if (!sx_receive(&k->x, ex, NULL, NULL)) { g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.InvalidArgs", "Invalid secret exchange received"); return; }
		k->received = 1;
		if (strcmp(type, "password") && strcmp(type, "confirm")) { g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.InvalidArgs", "Invalid type argument"); return; }
		g_free(k->type); k->type = g_strdup(type);
		if (!k->app && !k->proc && LAST_T && g_get_monotonic_time() - LAST_T < 30 * G_USEC_PER_SEC) { k->app = g_strdup(LAST_APP); k->proc = g_strdup(LAST_PROC); }
		k->ready = 0; kp_ask(k);
		g_dbus_method_invocation_return_value(inv, g_variant_new("()"));
	} else if (!strcmp(method, "StopPrompting")) {
		const char *cp; g_variant_get(p, "(&o)", &cp);
		kprompt *k = kp_find(sender, cp); if (k) kp_stop(k, 1);
		g_dbus_method_invocation_return_value(inv, g_variant_new("()"));
		kp_next();
	} else g_dbus_method_invocation_return_dbus_error(inv, "org.freedesktop.DBus.Error.UnknownMethod", "not supported");
}
static const GDBusInterfaceVTable KP_VT = {kp_method, NULL, NULL, {0}};
static const char KP_XML[] = "<node><interface name='" KP_IFACE "'>"
	"<method name='BeginPrompting'><arg type='o' direction='in'/></method>"
	"<method name='PerformPrompt'><arg type='o' direction='in'/><arg type='s' direction='in'/><arg type='a{sv}' direction='in'/><arg type='s' direction='in'/></method>"
	"<method name='StopPrompting'><arg type='o' direction='in'/></method>"
	"</interface></node>";
/* (a check of the secret exchange for the tests, against another implementation: our key, the peer's message received
   (its secret printed in base64), a secret sent; lines with '|' for the key files' line ends) */
static int sx_test(void)
{
	sx x = {0}; char line[8192], *s = sx_begin(&x); if (!s) return 1;
	for (char *c = s; *c; c++) if (*c == '\n') *c = '|';
	printf("%s\n", s); fflush(stdout); g_free(s);
	while (fgets(line, sizeof line, stdin)) {
		g_strchomp(line); char *sp = strchr(line, ' '); if (sp) *sp++ = 0; else sp = line + strlen(line);
		for (char *c = sp; *c; c++) if (*c == '|') *c = '\n';
		if (!strcmp(line, "recv")) { char *sec = NULL; gsize n = 0; if (!sx_receive(&x, sp, &sec, &n)) puts("invalid"); else if (!sec) puts("nosecret"); else { char *b = g_base64_encode((guchar *)sec, n); printf("secret %s\n", b); g_free(b); g_free(sec); } }
		else if (!strcmp(line, "send")) { gsize n = 0; guchar *d = g_base64_decode(sp, &n); char *z = g_strndup((char *)d, n); char *o = sx_send(&x, *sp == '-' ? NULL : z, n); g_free(d); g_free(z);
			if (!o) puts("invalid"); else { for (char *c = o; *c; c++) if (*c == '\n') *c = '|'; printf("%s\n", o); g_free(o); } }
		fflush(stdout);
	}
	sx_clear(&x); return 0;
}

int main(int argc, char **argv)
{
	if (argc > 1 && !strcmp(argv[1], "--keyring-list")) return keyring_list();
	if (argc > 1 && !strcmp(argv[1], "--keyring-fingerprints")) return keyring_fingerprints();   /* 1.6.1 (plan Part 26) */
	if (argc > 2 && !strcmp(argv[1], "--keyring-forget")) return keyring_forget(argv[2]);
	if (argc > 2 && !strcmp(argv[1], "--keyring-lookup")) return keyring_blz("lookup", argv[2], NULL);
	if (argc > 2 && !strcmp(argv[1], "--keyring-all")) return keyring_blz("all", argv[2], NULL);   /* 1.6.5 (plan Part 14, item 1b) */
	if (argc > 2 && !strcmp(argv[1], "--keyring-clear")) return keyring_blz("clear", argv[2], NULL);
	if (argc > 3 && !strcmp(argv[1], "--keyring-store")) return keyring_blz("store", argv[2], argv[3]);
	if (argc > 2 && !strcmp(argv[1], "--webpw")) return keyring_webpw(argv[2]);   /* 1.6.3 (plan-1.6.3 Part 7): Oracle's passwords */
	if (argc > 1 && !strcmp(argv[1], "--sx-test")) return sx_test();
	GError *e = NULL;
	g_mkdir_with_parents(DIR_ "/req", 0755); g_mkdir_with_parents(DIR_ "/resp", 0755);
	BUS = g_bus_get_sync(G_BUS_TYPE_SESSION, NULL, &e);
	if (!BUS) { fprintf(stderr, "rudolf-portal: no session bus: %s\n", e->message); return 1; }
	GDBusNodeInfo *info = g_dbus_node_info_new_for_xml(XML, &e); REQ_INFO = g_dbus_node_info_new_for_xml(REQ_XML, NULL);
	GDBusNodeInfo *ninfo = g_dbus_node_info_new_for_xml(NOTIF_XML, NULL);
	if (!info) { fprintf(stderr, "rudolf-portal: %s\n", e->message); return 1; }
	for (int i = 0; info->interfaces[i]; i++) g_dbus_connection_register_object(BUS, "/org/freedesktop/portal/desktop", info->interfaces[i], &PORTAL_VT, NULL, NULL, NULL);
	g_dbus_connection_register_object(BUS, "/org/freedesktop/Notifications", ninfo->interfaces[0], &NOTIF_VT, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "org.freedesktop.portal.Desktop", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "org.freedesktop.Notifications", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
	/* 1.6.0: the keyring's prompter, in gcr-prompter's place */
	GDBusNodeInfo *kinfo = g_dbus_node_info_new_for_xml(KP_XML, NULL);
	g_dbus_connection_register_object(BUS, "/org/gnome/keyring/Prompter", kinfo->interfaces[0], &KP_VT, NULL, NULL, NULL);
	g_bus_own_name_on_connection(BUS, "org.gnome.keyring.SystemPrompter", G_BUS_NAME_OWNER_FLAGS_REPLACE, NULL, NULL, NULL, NULL);
	mon_start();
	inh_start();
	gm_start();   /* 1.6.1 (plan-1.6.1 Part 19): GameMode */
	lp_start();   /* 1.6.2 (plan-1.6.2 Part 25b): apps' progress for their taskbar buttons */
	hand_start();
	g_timeout_add(200, check_answers, NULL);
	fprintf(stderr, "rudolf-portal: ready\n");
	g_main_loop_run(g_main_loop_new(NULL, FALSE));
	return 0;
}
