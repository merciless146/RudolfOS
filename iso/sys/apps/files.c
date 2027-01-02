/*
 * rudolf-files - File Explorer as a native program (1.6.4, docs/plan-1.6.4.md, track A2 item 17 and its "Track NF"; designed in
 * docs/plan-1.6.3.md Part 27). C and GTK 3 with librudolf-ui, as rudolf-settings and rudolf-taskmgr. Step 1: the window and the folders.
 * NOT OPENED BY ANYTHING YET: the native desktop opens the page's File Explorer until the whole of Track NF's checklist passes.
 *
 *   rudolf-files [C:\PATH]          (RUI_BASE: rudolfd's address, the tests'; RUDOLF_FILES_STATE: where the tests read what it shows)
 *
 *   - what it draws is the page's File Explorer (desktop/files25.js), part by part: its names, orders, pictures and styles come from the
 *     page at build time (mkfiles.py: files-gen.h). Chromium mode's page is the baseline; a difference is mended here. What is not
 *     native yet is drawn as the page draws a button that cannot be pressed, or opens the page's File Explorer at that place;
 *   - every folder comes from rudolfd, by requests the page makes too, on a list of its own (rudolfd-winapi.h's WINAPI_FILES): home/list for
 *     one folder of the account's (read when it is opened, on a thread: its own names and dates, nothing below them), home/stat for a favourite or
 *     a recent file, disks, fs/list for the hidden files of one folder and fs/places once, lsync for the account's orders, favourites, recent files, folded sections and the icons' size. It
 *     opens no file and no folder by itself, so the session, the lock, the per-account users and the confinement hold for it as for the page;
 *   - a file is opened by the desktop's page, in the app the page picks (openPath): this program only names it to the native shell, on the
 *     socket the shell gave it when it started it (rudolf-ui.c rui_shell_hand; rudolf-native.c's fx_*), which no other program has;
 *   - the Desktop folder lists the desktop's app shortcuts above its files, as the page's does: the shell, which has the desktop, sends them
 *     on that socket (its fx_desk), and does what is chosen of them;
 *   - the names of files are untrusted: they are parsed by a reader that takes nothing but JSON (below), made valid UTF-8 for the screen
 *     only, drawn as one line of plain text (never as markup), and escaped byte by byte into a request; a name that holds a "/" or is "."
 *     or ".." is not taken at all;
 *   - (1.6.5 Part 18) as in the page: no C: drive where the home has taken it up (OLDC), the disk's own dates, the sidebar's sections that fold and
 *     the folders under its places, the toolbar on one line, the address as buttons and typed (files_addr.c), the icons' size; hidden files where they are, a hidden folder and what a link leads to as places on the disk (files_disk.c); the list in groups
 *     (files_group.c), its columns sized by their edges, and the whole keyboard. Not yet: docs/plan-1.6.5.md Part 16, item 3;
 *   - (1.6.5 Part 16, item 3) the search: this folder's names, or Everywhere: this folder and what is in it, the rest of the home, the hidden files while they are shown, and
 *     the drives that are open, by name. A folder is listed as one that is opened is (home/list), the others are looked through by rudolfd (fs/search);
 *   - (1.6.5 Part 16, item 3) tabs, and Split: two folders beside each other. A pane's state is one struct (Pane); what was asked for a pane comes into that one, or is let go when it is closed;
 *   - (1.6.5 Part 16, item 3) what changes a file, in the account's own home only: a new folder, a new file, a name typed in its row, Undo of a name; and the menu of what is chosen. Each is one
 *     request to rudolfd on a thread (home/mkdir, home/write with base=new, home/rename without replace), which writes over nothing: a name that is taken is never used;
 *   - only the rows in view are drawn, and an order is worked out once, when the folder or the order changes (track A2's items 7 and 8).
 * GPL-2.0-or-later.
 */
#include <ctype.h>
#include <malloc.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <hb.h>
#include "rudolf-ui.h"
#include "files.h"
#include "files-gen.h"
#define LK (&LOOK[RUI.dark ? 1 : 0])

/* ------------------------------------------------------------------ the places: the page's paths (C:\USERS\ANN\DOCUMENTS\Letters), as parts */
static RuiWin *W; static GtkWidget *DA;
static char ACCT[80], ME[128], UNAME[180];   /* (UNAME: the page's uname(): the account's name as a folder of C:\USERS) */
static Path *path_new(void) { return g_ptr_array_new_with_free_func(g_free); }
static Path *path_dup(Path *p) { Path *o = path_new(); for (guint i = 0; i < p->len; i++) g_ptr_array_add(o, g_strdup(g_ptr_array_index(p, i))); return o; }
#define PN(p, i) ((char *)g_ptr_array_index(p, i))
static Path *path_of(const char *s)   /* (as the page writes one: parts joined by \) */
{
	Path *o = path_new(); char **v = g_strsplit(s, "\\", -1);
	for (int i = 0; v[i]; i++) if (*v[i] && strcmp(v[i], ".") && strcmp(v[i], "..") && !strchr(v[i], '/')) g_ptr_array_add(o, g_strdup(v[i]));
	g_strfreev(v); if (!o->len || g_ascii_strcasecmp(PN(o, 0), "C:")) { g_ptr_array_set_size(o, 0); g_ptr_array_add(o, g_strdup("C:")); } *PN(o, 0) = 'C'; return o;
}
static char *path_join(Path *p, const char *sep) { GString *s = g_string_new(NULL); for (guint i = 0; i < p->len; i++) { if (i) g_string_append(s, sep); g_string_append(s, PN(p, i)); } return g_string_free(s, FALSE); }
static int path_eq(Path *a, Path *b) { if (a->len != b->len) return 0; for (guint i = 0; i < a->len; i++) if (strcmp(PN(a, i), PN(b, i))) return 0; return 1; }
#define RECENT "Recent files"   /* (the place Recent, the page's own word for it in the address: never a path's first part, which is always C:) */
static Path *path_recent(void) { Path *o = path_new(); g_ptr_array_add(o, g_strdup(RECENT)); return o; }
static int is_recent(Path *p) { return p->len == 1 && !strcmp(PN(p, 0), RECENT); }
static int apart(Path *p) { return is_recent(p) || is_disk(p); }   /* (no folder of the home: it has no order, no groups and no view of its own) */
/* 1.6.5 (Part 18, item 0): an account whose C:\ has been taken up into its home has no drive any more: C:\X is X in the home, C:\ and C:\USERS the
   home itself (core25.js pCanon), and a path is shown as Home/Documents/X (pShow). OLDC: its C:\ is a folder of its own still (Drive C, with something in it) */
static int OLDC;
static Path *path_home(const char *sub) { Path *o = path_new(); g_ptr_array_add(o, g_strdup("C:")); g_ptr_array_add(o, g_strdup("USERS")); g_ptr_array_add(o, g_strdup(UNAME)); if (sub) g_ptr_array_add(o, g_strdup(sub)); return o; }
static int in_home(Path *p) { return p->len >= 3 && !strcmp(PN(p, 0), "C:") && !strcmp(PN(p, 1), "USERS") && !strcmp(PN(p, 2), UNAME); }
static int is_home(Path *p) { return p->len == 3 && in_home(p); }
static Path *path_canon(Path *p)   /* (the same path as it is kept here; the caller's still) */
{
	if (OLDC || is_recent(p) || strcmp(PN(p, 0), "C:") || (p->len > 2 && !strcmp(PN(p, 1), "USERS"))) return p;
	Path *h = path_home(NULL); if (p->len > 1 && strcmp(PN(p, 1), "USERS")) for (guint i = 1; i < p->len; i++) g_ptr_array_add(h, g_strdup(PN(p, i)));
	g_ptr_array_set_size(p, 0); for (guint i = 0; i < h->len; i++) g_ptr_array_add(p, g_strdup(PN(h, i))); g_ptr_array_unref(h); return p;
}
/* the page's name of a folder at the home's top and the disk's (home56.js HD_TOP) */
static const char *top_disk(const char *n) { for (guint i = 0; i < G_N_ELEMENTS(TOPS); i++) if (!strcmp(TOPS[i].k, n)) return TOPS[i].t; return n; }
/* what a path is called, and how it is written (pName, pShowD) */
static const char *p_name(Path *p) { const char *l = PN(p, p->len - 1); return is_recent(p) ? "Recent" : OLDC ? l : is_home(p) ? "Home" : in_home(p) && p->len == 4 ? top_disk(l) : l; }
static char *p_show(Path *p)
{
	/* (hid165.js where: the folder of the home it is in, then its name; what a link leads to by where it is on the disk) */
	if (is_disk(p)) { if (!is_hidp(p)) return disk_at(p); Path *f = disk_from(p); char *a = p_show(f), *t = disk_at(p), *b = g_strconcat(a, strchr(a, '\\') ? "\\" : "/", disk_base(PN(p, 2)), t + strlen(PN(p, 2)), NULL); g_free(a); g_free(t); g_ptr_array_unref(f); return b; }
	if (OLDC || is_recent(p)) { char *a = path_join(p, "\\"), *b = g_strconcat(a, p->len == 1 && !is_recent(p) ? "\\" : "", NULL); g_free(a); return b; }
	GString *s = g_string_new(in_home(p) ? "Home" : "Users"); for (guint i = in_home(p) ? 3 : 2; i < p->len; i++) { g_string_append_c(s, '/'); g_string_append(s, i == 3 && in_home(p) ? top_disk(PN(p, i)) : PN(p, i)); } return g_string_free(s, FALSE);
}
static const char *top_page(const char *n) { for (guint i = 0; i < G_N_ELEMENTS(TOPS); i++) if (!strcmp(TOPS[i].t, n)) return TOPS[i].k; return n; }
/* where a path is in the account's folder on the disk ("Documents/Letters"; "" the folder itself), NULL when it is not in it: C:\ is the
   home's own "Drive C" (1.6.4 Part 20, item 1), C:\USERS holds the account alone, another account's folder is never this one's */
enum { P_HOME, P_C, P_USERS, P_NONE };
static char *path_rel(Path *p, int *kind)
{
	guint from = 1; if (strcmp(PN(p, 0), "C:")) { *kind = P_NONE; return NULL; } GString *s = g_string_new(NULL); *kind = P_C;
	if (p->len >= 2 && !strcmp(PN(p, 1), "USERS")) {
		if (p->len == 2) { *kind = P_USERS; return g_string_free(s, FALSE); }
		if (strcmp(PN(p, 2), UNAME)) { *kind = P_NONE; g_string_free(s, TRUE); return NULL; }
		*kind = P_HOME; from = 3;
	} else g_string_append(s, CFOLD);
	for (guint i = from; i < p->len; i++) { if (s->len) g_string_append_c(s, '/'); g_string_append(s, *kind == P_HOME && i == 3 ? top_disk(PN(p, i)) : PN(p, i)); }
	return g_string_free(s, FALSE);
}
/* (a name for the screen: valid UTF-8, no control character, its runs of spaces one, as the page's HTML shows them; the name itself is kept
   as it came) */
static char *shown(const char *n)
{
	char *v = g_utf8_make_valid(n, -1), *o = v; for (char *p = v; *p; p++) { char c = (guchar)*p < 32 || *p == 127 ? ' ' : *p; if (c == ' ' && o > v && o[-1] == ' ') continue; *o++ = c; } *o = 0; return v;
}

/* ------------------------------------------------------------------ what rudolfd lists of the account's own folders (files_disk.c reads it): cb for each item, in
   order; 1 when all of it was read. MORE: 0, or, of a folder rudolfd could not list whole, how many items it has (1 when it does not say) */
typedef void (*ItemFn)(const char *p, int d, double s, double m, void *x);
typedef struct { ItemFn cb; void *x; } ItemTo;
static void item_to(const LItem *i, void *x) { ItemTo *t = x; t->cb(i->n, i->d, i->s, i->m, t->x); }
static int items_read(const char *t, size_t n, int *more, ItemFn cb, void *x) { LLast l; ItemTo to = { cb, x }; int ok = list_json(t, n, item_to, &to, &l); *more = l.total > 1 && l.total < 2e9 ? (int)l.total : l.more; return ok; }

/* ------------------------------------------------------------------ a folder: its entries, read on a thread */
typedef struct { Path *path; GPtrArray *e, *v; GStringChunk *str; char *err; int more, gone; guint id; char *herr; double free, total; } Folder;   /* herr: why its hidden files could not be listed; free, total: the room on a disk's place, as its listing says it; e: all of its entries, in their order; v: those listed: the same ones, or, in groups, what is not folded away (arrange) */
static void ent_free(gpointer p) { Ent *e = p; if (e->v != e->n) g_free(e->v); g_free(e->n); g_free(e->low); g_free(e->sub); g_free(e->to); g_free(e->in); if (e->at) g_ptr_array_unref(e->at); g_free(e); }
static void folder_free(Folder *f) { if (!f) return; if (f->path) g_ptr_array_unref(f->path); g_ptr_array_unref(f->v); g_ptr_array_unref(f->e); g_string_chunk_free(f->str); g_free(f->err); g_free(f->herr); g_free(f); }
static char *ext_of(const char *n) { const char *d = strrchr(n, '.'); return d && d[1] ? g_utf8_strup(d + 1, -1) : g_strdup(""); }   /* (the page's ext()) */
/* the page's fType and fIcon. A file that opens read-only is "on the disk": a large one (home56.js hdLarge: past 1.5 MB, in Games past 64 KB);
   every other is drawn by its name and type (mtime165.js fRefSmall) */
static void ent_kind(Folder *f, Ent *e, const char *rel)
{
	if (e->d) { e->type = "Folder"; e->icon = "📁"; return; }
	e->disk = e->s > 1.5 * 1048576 || (e->s > 65536 && g_str_has_prefix(rel, "Games/"));
	char *x = ext_of(e->v); const char *t = NULL, *ic = NULL;
	for (guint i = 0; *x && i < G_N_ELEMENTS(KINDS); i++) if (!strcmp(KINDS[i].e, x)) { t = KINDS[i].type; ic = KINDS[i].icon; }
	char *ty = t ? g_strdup(t) : *x ? g_strdup_printf("%s file", x) : g_strdup("File"), *all = e->disk ? g_strdup_printf("%s · on the disk", ty) : g_strdup(ty);
	e->type = g_string_chunk_insert_const(f->str, all); e->icon = e->disk ? "💽" : ic ? ic : "📃"; g_free(x); g_free(ty); g_free(all);
}
/* (what the page does not list: a name that starts with a dot, and "__proto__", a name its own lists cannot hold: home56.js hdHid) */
static int hid(const char *n) { return *n == '.' || !strcmp(n, "__proto__"); }
/* (a hidden name anywhere in a path of the home: no home/... request is ever made for one, whatever a favourite, a recent file or the start says; as one that is not there) */
static int rel_hid(const char *r) { return *r == '.' || strstr(r, "/.") != NULL; }
typedef struct { Folder *f; const char *rel; size_t rl; GHashTable *by; int top, dots, mark; } Take;   /* dots: ask for the names that start with a dot too, to find Drive C's own mark */
static Ent *ent_add(Take *k, const char *n, int d, double s, double m)
{
	if (g_hash_table_lookup(k->by, n)) return g_hash_table_lookup(k->by, n);
	/* (one of the home's own folders: its name here is the page's, DOCUMENTS; it is shown by the disk's, Documents, unless there is a drive C: still) */
	Ent *e = g_new0(Ent, 1); const char *key = k->top ? top_page(n) : n; e->n = g_strdup(key); char *v = shown(OLDC ? key : n); if (strcmp(v, key)) e->v = v; else { g_free(v); e->v = e->n; }
	g_hash_table_insert(k->by, g_strdup(n), e);
	e->d = d; e->s = s; e->m = m; e->kids = -1; char *r = g_strdup_printf("%s%s%s", k->rel, k->rl ? "/" : "", n); ent_kind(k->f, e, r); g_free(r); g_ptr_array_add(k->f->e, e); return e;
}
/* (an answer's name is its path from the account's folder: only what is in REL itself, whatever else is told) */
static const char *own_name(const char *p, const char *rel, size_t rl) { if (rl) { if (strncmp(p, rel, rl) || p[rl] != '/') return NULL; p += rl + 1; } return *p && !strchr(p, '/') && strcmp(p, "..") && strcmp(p, ".") ? p : NULL; }
/* (a folder of the home named DOCUMENTS on the disk: that is Documents' name in a path here, so it would open Documents. Not listed; the page has one row for the two) */
static int alias(int top, const char *n) { return top && top_disk(n) != n; }
static void take_item(const char *p, int d, double s, double m, void *x)
{
	Take *k = x; const char *n = own_name(p, k->rel, k->rl); if (!n) return; if (!strcmp(n, CFOLD_MARK)) k->mark = 1; if (!hid(n) && !alias(k->top, n)) ent_add(k, n, d, s, m);
}
static char *err_of(int code, const char *t)
{
	RuiJ *j = t ? rui_jparse(t) : NULL; const char *e = rui_jstr(j, "error"); char *r = e ? g_strdup(e) : g_strdup(code ? "Rudolf OS's system service gave no reason" : "Rudolf OS's system service did not answer"); rui_jfree(j); return r;
}
/* one folder of the account's, its own names only (home/list, which a very large home does not slow: a project folder of 238,334 files is one
   name in it): cb for each; 1 read, else the answer's code in *CODE and its text in *T (the caller's) */
static int list_read(const char *rel, int dots, ItemFn cb, void *x, int *more, int *code, char **txt)
{
	if (rel_hid(rel)) { *code = 404; *txt = NULL; return 0; } char *q = g_uri_escape_string(rel, NULL, FALSE), *u = g_strdup_printf("/api/home/list?acct=%s%s%s%s", ACCT, dots ? "" : "&nodot=1", *rel ? "&path=" : "", q); g_free(q);
	char *t = NULL; size_t n = 0; *code = rui_http("GET", u, NULL, 0, &t, &n); g_free(u); *txt = NULL;
	if (*code == 200 && t && items_read(t, n, more, cb, x)) { g_free(t); return 1; }
	*txt = t; return 0;
}
static int folder_take(Take *k)
{
	int more = 0, c; char *t; if (list_read(k->rel, k->dots, take_item, k, &more, &c, &t)) { k->f->more = more; return 1; }
	if (c == 404) k->f->gone = 1;
	g_hash_table_remove_all(k->by); g_ptr_array_set_size(k->f->e, 0);   /* (part of an answer is never shown as the folder) */
	k->f->err = c == 200 ? g_strdup("its answer could not be read") : err_of(c, t); g_free(t); return 0;
}
/* a folder shown in part, in the page's words (home56.js hdPartSaid): how many of how many */
static char *thou(int n) { char b[16]; int l = snprintf(b, sizeof b, "%d", n); GString *g = g_string_new(NULL); for (int i = 0; i < l; i++) { if (i && !((l - i) % 3)) g_string_append_c(g, ','); g_string_append_c(g, b[i]); } return g_string_free(g, FALSE); }
/* (a number as the account's language writes one: the page's toLocaleString(S.lang)) */
static char *thou_in(int n)
{
	const char *s = !strcmp(RUI.lang, "fr") ? "\342\200\257" : !strcmp(RUI.lang, "ru") ? "\302\240" : !strcmp(RUI.lang, "de") || !strcmp(RUI.lang, "pt") || !strcmp(RUI.lang, "es") ? "." : ","; if (n < 10000 && !strcmp(RUI.lang, "es")) return g_strdup_printf("%d", n);   /* (Spanish: four figures are written together) */
	char *t = thou(n), **v = g_strsplit(t, ",", -1), *r = g_strjoinv(s, v); g_strfreev(v); g_free(t); return r;
}
/* (...and said with one: {n}) */
static char *words_n(const char *en, int n) { char b[16]; snprintf(b, sizeof b, "%d", n); return words(en, "n", b, NULL); }
static char *part_said(int n, int all)
{
	char *a = thou(n), *b = thou(all), *r = all > n ? g_strdup_printf("This folder is too large to be shown whole: %s of its %s items are listed. The others are on the disk, unchanged.", a, b)
		: g_strdup_printf("This folder is too large to be shown whole: only %s of its items are listed. The others are on the disk, unchanged.", a);
	g_free(a); g_free(b); return r;
}
/* how many a folder holds, as the page counts them ("12 item(s)"): its own names once more; one that cannot be read holds nothing the page knows of */
typedef struct { const char *rel; size_t rl; int n; } Count;
static void count_item(const char *p, int d, double s, double m, void *x) { (void)d; (void)s; (void)m; Count *c = x; const char *n = own_name(p, c->rel, c->rl); if (n && !hid(n)) c->n++; }
/* (track A2 item 7(a): the page reads a folder outside the desktop's own only when it is opened (home56.js), so it does not know how much
   is in one it shows in a list: it says nothing there (-2), and neither does this) */
static int first_i(const char *rel) { size_t n = strcspn(rel, "/"); for (int i = 0; FIRSTS[i]; i++) if (strlen(FIRSTS[i]) == n && !strncmp(rel, FIRSTS[i], n)) return i + 1; return 0; }
static int lazy_rel(const char *rel) { return *rel && *rel != '/' && !first_i(rel); }
static int kids_of(const char *rel) { if (lazy_rel(rel)) return -2; Count c = { rel, strlen(rel), 0 }; int more, code; char *t; int ok = list_read(rel, 0, count_item, &c, &more, &code, &t); g_free(t); return ok ? c.n : 0; }
static char *ent_rel(Folder *f, Ent *e) { Path *p = path_dup(f->path); g_ptr_array_add(p, g_strdup(e->n)); int k; char *r = path_rel(p, &k); g_ptr_array_unref(p); return r; }
static RuiJ *ls_get(const char *k);
/* Recent (core25.js recentList: bd95recent, the newest first, those that are still there), each asked for by itself */
static void recent_read(Folder *f)
{
	Take k = { f, "", 0, g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL), 0, 0, 0 }; RuiJ *o = ls_get("bd95recent"), *l = rui_jprop(o, "x");
	for (int i = 0; i < rui_jlen(l) && i < 60; i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t || strncmp(t, "C:\\", 3)) continue;
		Path *p = path_canon(path_of(t)); char *key = path_join(p, "/"); int kind; char *rel = p->len > 1 ? path_rel(p, &kind) : NULL; if (!rel || !*rel || rel_hid(rel) || g_hash_table_contains(k.by, key)) { g_ptr_array_unref(p); g_free(key); g_free(rel); continue; }
		char *q = g_uri_escape_string(rel, NULL, FALSE), *u = g_strdup_printf("/api/home/stat?acct=%s&path=%s", ACCT, q), *a = NULL; g_free(q); size_t n = 0; int c = rui_http("GET", u, NULL, 0, &a, &n); g_free(u);
		if (c == 200 && a) { RuiJ *j = rui_jparse(a), *it = rui_jprop(j, "item"); if (it) { Ent *e = g_new0(Ent, 1); const char *nm = PN(p, p->len - 1); e->n = path_join(p, "\\"); e->v = shown(!OLDC && in_home(p) && p->len == 4 ? top_disk(nm) : nm); e->d = rui_jnum(it, "d", 0) != 0; e->s = rui_jnum(it, "s", 0); e->m = rui_jnum(it, "m", 0);
			Path *up = path_dup(p); g_ptr_array_set_size(up, up->len - 1); char *w = p_show(up); e->sub = shown(w); g_free(w); g_ptr_array_unref(up); e->at = path_dup(p); ent_kind(f, e, rel); e->kids = e->d ? kids_of(rel) : 0; g_ptr_array_add(f->e, e); g_hash_table_insert(k.by, g_strdup(key), e); } rui_jfree(j); }
		else if (c != 404 && !f->err) f->err = err_of(c, a);   /* (locked, or no answer: said, never taken for "none") */
		g_free(a); g_ptr_array_unref(p); g_free(key); g_free(rel); }
	rui_jfree(o); g_hash_table_unref(k.by);
}
/* ---- the hidden files (1.6.5 Part 18, item 1; desktop/hid165.js): shown where they are in the account's own home while HIDDEN is set (bd95xhid; Ctrl+H).
   - they are asked for by themselves, the one folder that is shown (fs/list?all=1), once it is on the screen: a listing that failed leaves the folder as it is
     without them, and says so. Nothing else has them, and never a home/... request names one;
   - rudolfd says what stays locked ("bad":"secret"): it is listed with 🔒 and nothing here opens it. A link says where it leads ("to"): opened, that place is shown
     as itself;
   - a hidden folder is a place on the disk here (files_disk.c), asked for with fs/list too. To look at: what changes one comes with step 2 */
static int HIDDEN, GUEST; static char *PL_HOME, *PL_DISK, *PL_BOOT;   /* (PL_: where rudolfd has the home, the disk and the start-up files, fs/places: set once, before the first hidden file is listed) */
static char *home_disk(const char *rel) { return g_strconcat(HD_ROOT, ACCT, *rel ? "/" : "", rel, NULL); }
static const char *const HID_WHY[] = { NULL, HID_SECRET, "A link to another place: it is not opened or copied.", "It cannot be read." }, *const DISK_WHY[] = { NULL, HID_SECRET, HID_WINLINK, HID_UNREAD };
static int bad_of(const char *b) { return !b ? BAD_NO : !strcmp(b, "secret") ? BAD_SECRET : !strcmp(b, "link") ? BAD_LINK : BAD_READ; }
static Ent *disk_ent(Folder *f, const LItem *i)
{
	Ent *e = g_new0(Ent, 1); e->n = g_strdup(i->n); char *v = shown(i->n); if (strcmp(v, i->n)) e->v = v; else { g_free(v); e->v = e->n; } e->d = i->d; ent_kind(f, e, ""); e->s = i->s; e->m = i->m; e->kids = -2; e->bad = bad_of(i->bad); if (i->to && !e->bad) e->to = g_strdup(i->to); return e;
}
static int plain_name(const char *n) { return *n && !strchr(n, '/') && strcmp(n, ".") && strcmp(n, ".."); }
/* one folder on the disk listed: 1, or why not in *ERR. What is hidden in it is asked for in the account's own home and, for an administrator, on the disk
   itself (winec165.js disk165Q); rudolfd decides what is named */
static int disk_list(const char *at, ListFn cb, void *x, LLast *last, char **err)
{
	char *own = home_disk(""), *q = g_uri_escape_string(at, NULL, FALSE); const int all = disk_in(at, own) || disk_in(at, PL_DISK) || disk_in(at, PL_BOOT); char *u = g_strdup_printf("/api/fs/list?path=%s%s", q, all ? "&all=1" : ""), *t = NULL; size_t n = 0; g_free(own); g_free(q); *err = NULL;
	const int c = rui_http("GET", u, NULL, 0, &t, &n), ok = c == 200 && t && list_json(t, n, cb, x, last); g_free(u); if (!ok) *err = c == 200 ? g_strdup("its answer could not be read") : err_of(c, t); g_free(t); return ok;
}
static void disk_take(const LItem *i, void *x)
{
	static const char *const MARK[] = { NULL, " 🔒", " — a link (not followed)", " — can’t be read here (online-only OneDrive file, or damaged)" }; Folder *f = x; if (!plain_name(i->n)) return; Ent *e = disk_ent(f, i); e->mark = MARK[e->bad]; e->low = name_key(e->v); g_ptr_array_add(f->e, e);
}
static int disk_cmp(const void *a, const void *b) { const Ent *x = *(Ent *const *)a, *y = *(Ent *const *)b; return x->d != y->d ? y->d - x->d : strcmp(x->low, y->low); }
static void disk_read(Folder *f)
{
	char *at = disk_at(f->path), *err; LLast l; if (disk_list(at, disk_take, f, &l, &err)) { if (l.total > 0 && l.free >= 0 && l.free <= l.total) { f->free = l.free; f->total = l.total; } if (f->e->len) qsort(f->e->pdata, f->e->len, sizeof(gpointer), disk_cmp); }
	else { g_ptr_array_set_size(f->e, 0); f->err = err; } g_free(at); malloc_trim(0);
}
static Folder *folder_read(Path *p)   /* (on a thread: nothing of GTK's here) */
{
	Folder *f = g_new0(Folder, 1); f->path = path_dup(p); f->e = g_ptr_array_new_with_free_func(ent_free); f->v = g_ptr_array_ref(f->e); f->str = g_string_chunk_new(1024);
	if (is_recent(p)) { recent_read(f); return f; } if (is_disk(p)) { disk_read(f); return f; }
	int kind; char *rel = path_rel(p, &kind); if (!rel) { f->err = g_strdup("it belongs to another account"); return f; }
	Take k = { f, rel, strlen(rel), g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL), kind == P_HOME && !*rel, kind == P_C && p->len == 1, 0 };
	if (kind == P_USERS) { if (folder_take(&k)) { int n = f->e->len; g_hash_table_remove_all(k.by); g_ptr_array_set_size(f->e, 0); ent_add(&k, UNAME, 1, 0, 0)->kids = n; } }
	else if (folder_take(&k)) { if (k.dots && !k.mark) f->gone = 1; if (kind == P_C && p->len == 1) ent_add(&k, "USERS", 1, 0, 0)->kids = 1;   /* (C:\USERS is in an account's C:\ though its Drive C has no such folder: cfold64.js) */
		/* (how much is in its folders: as many as 30 ms allow come with it, so an ordinary folder is drawn once; the rest once they are in view: kids_want) */
		gint64 t0 = g_get_monotonic_time(); for (guint i = 0; i < f->e->len && g_get_monotonic_time() - t0 < 30000; i++) { Ent *e = g_ptr_array_index(f->e, i); if (e->d && e->kids < 0) { char *r = ent_rel(f, e); e->kids = r ? kids_of(r) : 0; g_free(r); } } }
	g_hash_table_unref(k.by); g_free(rel); malloc_trim(0); return f;   /* (a large answer's memory given back at once) */
}

/* ------------------------------------------------------------------ the desktop's app shortcuts (My Computer, Notepad...), which the page's File
   Explorer lists first in the account's Desktop folder (files25.js deskLinks): not files, so never counted, sorted or chosen with them; opened
   as on the desktop, and in their menu taken off it or pinned. The native shell sends them (shell_line) */
typedef struct { Ent e; char *cell, *k; int rm; GdkPixbuf *pix; cairo_surface_t *im; int px; } Lnk;   /* e: what the views draw (its name, "Shortcut", its emoji); cell: its name on the desktop, k: the app the taskbar knows (NULL: none); rm: it can be taken off; im: its picture at PX px */
static GPtrArray *LNK;
static void lnk_free(gpointer p) { Lnk *l = p; if (l->e.v != l->e.n) g_free(l->e.v); g_free(l->e.n); g_free((char *)l->e.icon); g_free(l->cell); g_free(l->k); if (l->pix) g_object_unref(l->pix); if (l->im) cairo_surface_destroy(l->im); g_free(l); }
#define LN(i) ((Lnk *)g_ptr_array_index(LV, i))   /* (LV: those listed) */

/* ------------------------------------------------------------------ a pane: where it is, what is chosen, its order, what is searched for in it, where it is scrolled to. A tab has one, or two
   beside each other (Split), and the window has tabs (files25.js's tabs, mkPane). PP is the pane that is worked on: the one the keyboard and the pointer act on, except while
   another is drawn, or what was asked for it on a thread comes in (ON_PANE). Each name below is that pane's. Main thread only: a thread is given what it needs, and the number (ID)
   of the pane it works for, which may be closed when it is done */
typedef struct {
	guint ID;
	Path *WANT;                          /* the folder asked for last: where it is, for the tab and the address, until its first one is there (F) */
	Folder *F;                           /* the folder shown */
	GPtrArray *BACK, *FWD;               /* of Path * */
	GHashTable *SEL; int SELN; guint SELV;   /* the names chosen, each with its number (SELN: the next), so that the last one chosen is known; SELV: which choice it is: another whenever it is made anew, the same while names are only added to it or taken from it */
	/* (xkeys165.js) where a range begins (ANCHOR; XKA: when a key set it); the row the keys are at (CUR), and the choice there was when they went there without
	   choosing it (CURF) and whether that is shown by a frame (CURV); none: 0 */
	char *ANCHOR, *XKA, *CUR; guint CURF, CURV;
	int GBY; GHashTable *GSHUT; GPtrArray *GL, *GSHUTL;   /* by what the folder is in groups, the ids of its folded ones (GSHUTL: in the order they were folded, as they are kept), its groups (Grp; NULL: none) */
	char *GFOC; int THI;                 /* which of the groups' headings, and of the columns', the keyboard is at (FOC) */
	double SX, WIDE, SY;                 /* the details' scroll sideways, and how wide they are; the scroll down, in pixels */
	int SK, SD, XVIEW;                   /* the order (SORTS' place), its direction, the view (VIEWS' place) that was chosen */
	int SEE;                             /* the chosen one is brought into view once it is drawn */
	int REC, DIRTY;                      /* (how the folder asked for last is kept among Back's steps; what is in the folder changed while it was being read: read again after it) */
	guint QGEN;                          /* (the newest quiet reading of it) */
	guint GEN; int BUSY;                 /* the folder being read (its number), and whether it is slow enough to say so */
	int COLS_OK;                         /* (the columns as wide as what is in them: worked out again when 0) */
	char *SQ, *SA; int DEEP, FTY, FWH; GPtrArray *FOUND, *FLT, *LV;   /* what is searched for (below). SQ: what is in the box, SA: what the list goes by (it follows the box a moment later); DEEP, FTY, FWH: Everywhere and its two lists of
	                                        filters, which stay from folder to folder, as in the page. What Everywhere found, not its own; what of the folder fits what was typed; the shortcuts that do */
	int LS, LF;                          /* the shortcut chosen (by itself, beside the files chosen, as in the page), and whether the keys are on it */
	/* what Everywhere is looking for, or found: ST: 1 looking, 2 stopped, 3 done (0: nothing asked); KEY: what of, so that the same thing asked again keeps what is there; LIM: as many are
	   shown (NEXT: the next time), MORE: there are more; PART: a folder that could not be read, or not whole; HPART: hidden ones, the same; DRIVES: those only the first levels of which were looked through; B: the
	   pieces it came in, which own the entries of FOUND. FGEN: which search it is; FSTOP: set to end its thread */
	struct { int st, lim, next, more, part, hpart; char *key; GString *drives; GPtrArray *b; } FD; guint FGEN; gint *FSTOP;
	int KEEPQ, KEEPSAY; char *HSEL;      /* (KEEPQ, a job's keepq: what is searched for stays: Back, Forward and Refresh; any other folder that is opened ends it; what was said stays over the next folder; a name to choose once the hidden files are listed) */
	Path *UNDER;                         /* (the folder Recent, or a place on the disk, was opened from: Up goes back to it, as the page, and a new tab opens it) */
	guint HGEN; int HWAIT, KBUSY;        /* (the hidden files asked for, not there yet; how much is in its folders asked for) */
	GArray *RX;   /* how much taller than a plain row those before each are together: see rx() */
	double COLW[4], HEADH, ROWH, LROWH, LTOP, GHH, ALLH,   /* (LROWH: a shortcut's row; LTOP: all of theirs, above the files'; GHH: a group's heading) */ PX, PY, PW, PH, GW, TOPH, LWT, LWG;   /* (LWT, LWG: how wide the table, or the icons, were when they were measured) */
	int GCOLS; GArray *GY, *GLN;         /* (the icon view: where each of its lines begins, as far as they are measured; the lines: GLine) */
	guint MORE;                          /* (the rows out of view measured while there is nothing else to do; the bar then drawn again) */
} Pane;
static Pane *PP;
static double left_of(const Pane *p) { return p->PX; }   /* (another pane's, without making it the one that is worked on) */
#define WANT (PP->WANT)
#define F (PP->F)
#define BACK (PP->BACK)
#define FWD (PP->FWD)
#define SEL (PP->SEL)
#define SELN (PP->SELN)
#define SELV (PP->SELV)
#define ANCHOR (PP->ANCHOR)
#define XKA (PP->XKA)
#define CUR (PP->CUR)
#define CURF (PP->CURF)
#define CURV (PP->CURV)
#define GBY (PP->GBY)
#define GSHUT (PP->GSHUT)
#define GL (PP->GL)
#define GSHUTL (PP->GSHUTL)
#define GFOC (PP->GFOC)
#define THI (PP->THI)
#define SX (PP->SX)
#define WIDE (PP->WIDE)
#define SY (PP->SY)
#define SK (PP->SK)
#define SD (PP->SD)
#define XVIEW (PP->XVIEW)
#define SEE (PP->SEE)
#define GEN (PP->GEN)
#define BUSY (PP->BUSY)
#define COLS_OK (PP->COLS_OK)
#define SQ (PP->SQ)
#define SA (PP->SA)
#define DEEP (PP->DEEP)
#define FTY (PP->FTY)
#define FWH (PP->FWH)
#define FOUND (PP->FOUND)
#define FLT (PP->FLT)
#define LV (PP->LV)
#define LS (PP->LS)
#define LF (PP->LF)
#define FD (PP->FD)
#define FGEN (PP->FGEN)
#define FSTOP (PP->FSTOP)
#define KEEPQ (PP->KEEPQ)
#define KEEPSAY (PP->KEEPSAY)
#define HSEL (PP->HSEL)
#define UNDER (PP->UNDER)
#define HGEN (PP->HGEN)
#define HWAIT (PP->HWAIT)
#define KBUSY (PP->KBUSY)
#define COLW (PP->COLW)
#define HEADH (PP->HEADH)
#define ROWH (PP->ROWH)
#define RX (PP->RX)
#define LROWH (PP->LROWH)
#define LTOP (PP->LTOP)
#define GHH (PP->GHH)
#define ALLH (PP->ALLH)
#define PX (PP->PX)
#define PY (PP->PY)
#define PW (PP->PW)
#define PH (PP->PH)
#define GW (PP->GW)
#define TOPH (PP->TOPH)
#define LWT (PP->LWT)
#define LWG (PP->LWG)
#define GCOLS (PP->GCOLS)
#define GY (PP->GY)
#define GLN (PP->GLN)
#define MORE (PP->MORE)
#define RN ((int)F->v->len)
#define RE(i) ((Ent *)g_ptr_array_index(F->v, i))
#define VIEW (F && is_disk(F->path) ? 0 : XVIEW)   /* (a place on the disk is a table always, as the page's) */
typedef struct { Pane *p[2]; int n, act; } Tab;   /* n: its panes, act: the one that is used */
static GPtrArray *TABS, *PANES; static int TI, NEWVIEW;   /* the tabs; every pane of theirs; the tab shown; the view a new one begins with: the last that was chosen (S.xview) */
#define TB ((Tab *)g_ptr_array_index(TABS, TI))
static Pane *act_pane(void) { return TB->p[TB->act]; }
static int is_act(void) { return PP == act_pane(); }
/* (what is done for every pane, or for those that are seen; no return in it) */
#define EACH_PANE(...) do { Pane *me_ = PP; for (guint q_ = 0; q_ < PANES->len; q_++) { PP = g_ptr_array_index(PANES, q_); __VA_ARGS__; } PP = me_; } while (0)
#define SEEN_PANES(...) do { Pane *me_ = PP; for (int q_ = 0; q_ < TB->n; q_++) { PP = TB->p[q_]; __VA_ARGS__; } PP = me_; } while (0)
static Pane *pane_by(guint id) { for (guint i = 0; i < PANES->len; i++) if (((Pane *)g_ptr_array_index(PANES, i))->ID == id) return g_ptr_array_index(PANES, i); return NULL; }
/* (an answer to what was asked for a pane: taken in as that pane's, whichever is used now; one for a pane that is closed is let go. D begins with that pane's number) */
#define ON_PANE(FN, DROP) static gboolean FN(gpointer d) { Pane *me = PP, *p = pane_by(*(guint *)d); if (!p) { DROP(d); return G_SOURCE_REMOVE; } PP = p; FN##_in(d); PP = me; return G_SOURCE_REMOVE; }
static Path *here(void) { return F ? F->path : WANT; }
enum { FO_LIST, FO_SIDE, FO_HEAD, FO_TH }; static int FOC; static char *SFK;   /* where the keyboard is: the list, the places at the left (SFK: which), the groups' headings (GFOC: which), the columns' (THI) */
static int XC[4]; static int XCON;      /* (xlist165.js) the columns' widths once one was sized (bd95xcol; the page's pixels, 0: that one was not), and whether one was */
static int FFIRST = 1;                  /* folders first */
static double SSY;                      /* the sidebar's scroll */
static char *SAY; static int SAYBAD; static gint64 SAYT;   /* what the status line says besides the count */
static guint GENS;                      /* (every folder asked for, in any pane, has a number of its own) */
static int SIDED;   /* (the tests': the sidebar's places have been read) */
static GPtrArray *DISKS; static GString *NOTES; static gint64 T_GO; static double T_SHOWN, T_DRAW;   /* (the tests': when a folder was asked for, how long until its rows were drawn, how long the last drawing took) */
typedef struct { char *dev, *label, *model; int removable, mount, inside; } Drive;
static void drive_free(gpointer p) { Drive *d = p; g_free(d->dev); g_free(d->label); g_free(d->model); g_free(d); }
typedef struct { Path *p; int ok, dir; } Fav; static GPtrArray *FAVS;
static void fav_free(gpointer p) { Fav *f = p; g_ptr_array_unref(f->p); g_free(f); }
/* a name being typed in its row (files25.js startRename): the text box over the list, whose row it is (the pane, the folder, the name as it is now), the text it began with, where it is drawn */
static GtkWidget *NM; static int NM_ON, NM_SEEN; static guint NM_P; static Path *NM_DIR; static char *NM_N, *NM_WAS; static GdkRectangle NM_R;
static int naming(const Ent *e) { return NM_ON && NM_P == PP->ID && !strcmp(NM_N, e->n); }
static gint64 MK_T; static guint MK_P; static GString *PRE; static int PRE_IN;   /* (what was asked to be made, when and in which pane, until its name can be typed; what was typed meanwhile, and whether Enter was) */
static int NAME_IT;   /* (the folder asked for next: the name that is chosen in it is typed then: what was just made) */
static void name_start(int i); static void name_end(int keep); static void made_said(Path *dir, const char *n);
static void redraw(void); static void state_soon(void); static void view_reset(void); static void go(Path *p, int rec); static void page_at(Path *p);
static int finding(void) { return SA && *SA && F && !apart(F->path); }   /* (nothing is looked for in Recent or in a place on the disk, as in the page) */
static int deep(void) { return DEEP && finding(); }
static int listed(void) { return deep() ? (int)FOUND->len : finding() && FLT ? (int)FLT->len : F ? (int)F->e->len : 0; }   /* (how many the list has, those in folded groups too) */
static int gby(void) { return deep() ? 0 : GBY; }
static int nlnk(void)   /* (how many are listed here: those that fit in the account's Desktop folder, none anywhere else) */
{
	if (!F || !LV->len || F->path->len != 4 || deep()) return 0; Path *d = path_home("DESKTOP"); int on = path_eq(d, F->path); g_ptr_array_unref(d); return on ? (int)LV->len : 0;
}
static int sel_has(const char *n) { return g_hash_table_contains(SEL, n); }
static void sel_add(const char *n) { if (!sel_has(n)) g_hash_table_insert(SEL, g_strdup(n), GINT_TO_POINTER(++SELN)); }
static GtkWidget *SR; static int SR_ON; static GdkRectangle SR_R;   /* (the search's text box, while the keyboard is in it) */
static GtkWidget *AD; static int AD_ON; static GdkRectangle AD_R; static void ad_follow(void); static gboolean ad_place(gpointer d);   /* (the address's text box, whether it is open, where it is: below) */
static void sel_new(void) { g_hash_table_remove_all(SEL); SELV++; }
static const char *sel_last(void) { GHashTableIter it; gpointer k, v, n = NULL; int most = 0; g_hash_table_iter_init(&it, SEL); while (g_hash_table_iter_next(&it, &k, &v)) if (GPOINTER_TO_INT(v) > most) { most = GPOINTER_TO_INT(v); n = k; } return n; }
static void set_s(char **p, const char *v) { char *w = g_strdup(v); g_free(*p); *p = w; }
static void lnk_clear(void) { LS = -1; LF = 0; }   /* (the page draws its rows again: none of them is chosen any more) */
static void note(const char *fmt, ...) { if (!getenv("RUDOLF_FILES_STATE")) return; if (!NOTES) NOTES = g_string_new(NULL); va_list a; va_start(a, fmt); char *b = g_strdup_vprintf(fmt, a); va_end(a); g_string_append_printf(NOTES, "act %s\n", b); g_free(b); if (NOTES->len > 20000) g_string_erase(NOTES, 0, NOTES->len - 15000); redraw(); }
static void say(int bad, const char *fmt, ...) { va_list a; va_start(a, fmt); g_free(SAY); SAY = g_strdup_vprintf(fmt, a); va_end(a); SAYBAD = bad; SAYT = g_get_monotonic_time(); redraw(); }

/* ---- the order: the page's names() (files25.js): folders first, then the key, then the name; writing compared as JavaScript compares
   it (by UTF-16 units, in small letters) */
static int uni(gunichar c) { return c > 0xffff ? 0xd800 + ((c - 0x10000) >> 10) : (int)c; }
static int ucmp(const char *a, const char *b)
{
	for (;;) { gunichar x = *a ? g_utf8_get_char(a) : 0, y = *b ? g_utf8_get_char(b) : 0; if (x != y) { int p = uni(x), q = uni(y); return p != q ? (p < q ? -1 : 1) : x < y ? -1 : 1; } if (!x) return 0; a = g_utf8_next_char(a); b = g_utf8_next_char(b); }
}
static int ent_cmp(const void *pa, const void *pb)
{
	const Ent *a = *(Ent *const *)pa, *b = *(Ent *const *)pb; if (FFIRST && a->d != b->d) return a->d ? -1 : 1; int c = 0;
	if (SK == 0) c = ucmp(a->low, b->low); else if (SK == 2) c = a->type == b->type ? 0 : ucmp(a->type, b->type);
	else { double x = SK == 1 ? a->m : a->d ? -1 : a->s, y = SK == 1 ? b->m : b->d ? -1 : b->s; c = x < y ? -1 : x > y; }
	return c ? c * SD : ucmp(a->v, b->v);
}
static void order(void) { if (!F || apart(F->path)) return;   /* (Recent is newest first, whatever the order) */ for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); if (!e->low) e->low = g_utf8_strdown(e->v, -1); } if (F->e->len) qsort(F->e->pdata, F->e->len, sizeof(gpointer), ent_cmp); }

/* ---- the page's storage (lsync): the order of each folder (bd95xsort:ID), the account's own (bd95xsortdef:ID), folders first */
static RuiJ *ls_read(const char *k, int *got)   /* (GOT: rudolfd answered; else what is kept is not known, and nothing may be written over it. A key that begins with = is the computer's, not the account's) */
{ char *kk = *k == '=' ? g_strdup(k + 1) : g_strdup_printf("%s:%s", k, ACCT), *e = g_uri_escape_string(kk, NULL, TRUE), *u = g_strdup_printf("/api/lsync?key=%s", e); g_free(kk); g_free(e); RuiJ *r = rui_get(u); g_free(u); *got = r != NULL;
	const char *v = rui_jstr(r, "v"); char *w = v ? g_strdup_printf("{\"x\":%s}", v) : NULL; RuiJ *o = w ? rui_jparse(w) : NULL; g_free(w); rui_jfree(r); return o; }
static RuiJ *ls_get(const char *k) { int got; return ls_read(k, &got); }
static void jesc(GString *b, const char *s) { g_string_append_c(b, '"'); for (; *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') g_string_append_printf(b, "\\%c", c); else if (c < 32) g_string_append_printf(b, "\\u%04x", c); else g_string_append_c(b, c); } g_string_append_c(b, '"'); }
static int sort_i(const char *k) { for (guint i = 0; k && i < G_N_ELEMENTS(SORTS); i++) if (!strcmp(SORTS[i].k, k)) return i; return -1; }
static int sort_of(RuiJ *r) { int i = sort_i(rui_jsval(rui_jat(r, 0))); if (i < 0) return 0; SK = i; SD = rui_jval(rui_jat(r, 1)) < 0 ? -1 : 1; return 1; }
static int is_downloads(Path *p) { Path *d = path_home("DOWNLOADS"); int y = path_eq(d, p); g_ptr_array_unref(d); return y; }
static void sort_sync(void)   /* (xsortGet) */
{
	if (apart(F->path)) return;
	char *k = path_join(F->path, "\\"); RuiJ *m = ls_get("bd95xsort"), *d = NULL, *ff = ls_get("bd95xfold"); RuiJ *fv = rui_jprop(ff, "x"); FFIRST = !(rui_jtype(fv) == 1 && !rui_jval(fv)); rui_jfree(ff);
	if (!sort_of(rui_jprop(rui_jprop(m, "x"), k))) { if (is_downloads(F->path)) { SK = 1; SD = -1; } else { d = ls_get("bd95xsortdef"); if (!sort_of(rui_jprop(d, "x"))) { SK = 0; SD = 1; } } }
	rui_jfree(m); rui_jfree(d); g_free(k);
}
static int ls_put(const char *k, const char *json)   /* (one of the account's records of the page's storage written, as rudolfd's copy of it takes a part; NULL: taken away) */
{
	GString *b = g_string_new("{\"part\":1,\"set\":{"); char *key = g_strdup_printf("%s:%s", k, ACCT); if (json) { jesc(b, key); g_string_append_c(b, ':'); jesc(b, json); g_string_append(b, "}}"); } else { g_string_append(b, "},\"del\":["); jesc(b, key); g_string_append(b, "]}"); } int c = rui_post("/api/lsync", b->str, NULL, 0); g_free(key); g_string_free(b, TRUE); return c;
}
static void sort_keep(void)   /* (xsortSet: the whole record written again with this folder's order, as the page does) */
{
	if (apart(F->path)) return;
	int got; char *k = path_join(F->path, "\\"); RuiJ *m = ls_read("bd95xsort", &got), *o = rui_jprop(m, "x"); if (!got) { note("sort not kept"); g_free(k); return; } GString *v = g_string_new("{");
	for (int i = 0; i < rui_jlen(o); i++) { const char *n = rui_jkey(o, i); RuiJ *r = n ? rui_jprop(o, n) : NULL; const char *s = rui_jsval(rui_jat(r, 0)); if (!s || !strcmp(n, k)) continue; if (v->len > 1) g_string_append_c(v, ','); jesc(v, n); g_string_append(v, ":["); jesc(v, s); g_string_append_printf(v, ",%d]", rui_jval(rui_jat(r, 1)) < 0 ? -1 : 1); }
	if (v->len > 1) g_string_append_c(v, ','); jesc(v, k); g_string_append_printf(v, ":[\"%s\",%d]}", SORTS[SK].k, SD);
	int c = ls_put("bd95xsort", v->str); note("sort %s %d kept %d", SORTS[SK].k, SD, c);
	g_free(k); g_string_free(v, TRUE); rui_jfree(m);
}
static void sel_clear(void) { sel_new(); g_clear_pointer(&ANCHOR, g_free); g_clear_pointer(&XKA, g_free); g_clear_pointer(&CUR, g_free); CURF = CURV = 0; }
/* ---- the groups (xgroup165.js): what is kept for each folder (bd95xgrp: path -> [by what, the folded ones]); one that has nothing kept is as the account's
   own order says ("Use this order for all folders"), Downloads in none */
static void jput(GString *b, RuiJ *v)   /* (a value written as it was: what is kept of the other folders goes back unchanged) */
{
	int t = rui_jtype(v); if (t == 5) { g_string_append_c(b, '{'); int n = 0; for (int i = 0; i < rui_jlen(v); i++) { const char *k = rui_jkey(v, i); if (!k) continue; if (n++) g_string_append_c(b, ','); jesc(b, k); g_string_append_c(b, ':'); jput(b, rui_jprop(v, k)); } g_string_append_c(b, '}'); }
	else if (t == 4) { g_string_append_c(b, '['); for (int i = 0; i < rui_jlen(v); i++) { if (i) g_string_append_c(b, ','); jput(b, rui_jat(v, i)); } g_string_append_c(b, ']'); }
	else if (t == 3) jesc(b, rui_jsval(v)); else if (t == 2) { char w[40]; g_string_append(b, g_ascii_dtostr(w, sizeof w, rui_jval(v))); } else g_string_append(b, t == 1 ? rui_jval(v) ? "true" : "false" : "null");
}
static void shut_clear(void) { g_hash_table_remove_all(GSHUT); g_ptr_array_set_size(GSHUTL, 0); }
static void shut_set(const char *id, int on)
{
	for (guint i = 0; i < GSHUTL->len; i++) if (!strcmp(g_ptr_array_index(GSHUTL, i), id)) { g_ptr_array_remove_index(GSHUTL, i); break; }
	if (on) { g_hash_table_add(GSHUT, g_strdup(id)); g_ptr_array_add(GSHUTL, g_strdup(id)); } else g_hash_table_remove(GSHUT, id);
}
static void grp_sync(void)
{
	GBY = 0; shut_clear(); g_clear_pointer(&GFOC, g_free); if (apart(F->path)) return; char *k = path_join(F->path, "\\"); RuiJ *m = ls_get("bd95xgrp"), *r = rui_jprop(rui_jprop(m, "x"), k), *f = rui_jat(r, 1);
	if (rui_jtype(r) == 4) { GBY = gr_of(rui_jsval(rui_jat(r, 0))); for (int i = 0; i < rui_jlen(f) && i < 200; i++) { const char *id = rui_jsval(rui_jat(f, i)); if (id) shut_set(id, 1); } }
	else if (!is_downloads(F->path)) { RuiJ *d = ls_get("bd95xsortdef"); GBY = gr_of(rui_jsval(rui_jat(rui_jprop(d, "x"), 2))); rui_jfree(d); }
	rui_jfree(m); g_free(k);
}
static void grp_keep(void)
{
	if (apart(F->path)) return; int got; char *k = path_join(F->path, "\\"); RuiJ *m = ls_read("bd95xgrp", &got), *o = rui_jprop(m, "x"); if (!got) { note("groups not kept"); g_free(k); return; } GString *v = g_string_new("{");
	for (int i = 0; rui_jtype(o) == 5 && i < rui_jlen(o); i++) { const char *n = rui_jkey(o, i); if (!n || !strcmp(n, k)) continue; if (v->len > 1) g_string_append_c(v, ','); jesc(v, n); g_string_append_c(v, ':'); jput(v, rui_jprop(o, n)); }
	if (v->len > 1) g_string_append_c(v, ','); jesc(v, k); g_string_append(v, ":["); jesc(v, gr_key(GBY)); if (GSHUTL->len) { const guint from = GSHUTL->len > (guint)XG_FOLDS[0] ? GSHUTL->len - (guint)XG_FOLDS[0] : 0; g_string_append(v, ",["); for (guint i = from; i < GSHUTL->len; i++) { if (i > from) g_string_append_c(v, ','); jesc(v, g_ptr_array_index(GSHUTL, i)); } g_string_append_c(v, ']'); } g_string_append(v, "]}");
	int c = ls_put("bd95xgrp", v->str); note("groups %s kept %d", gr_key(GBY), c); g_string_free(v, TRUE); rui_jfree(m); g_free(k);
}
/* what is listed, from the folder's entries in their order: all of them, or in their groups */
static void sel_only(GHashTable *in) { GHashTableIter it; gpointer k; g_hash_table_iter_init(&it, SEL); while (g_hash_table_iter_next(&it, &k, NULL)) if (!g_hash_table_contains(in, k)) g_hash_table_iter_remove(&it); }   /* (nothing is chosen that is not listed: what comes to change files never takes what is not seen) */
static void lnk_fit(void)   /* (the shortcuts that fit what was typed) */
{
	g_ptr_array_set_size(LV, 0); char *low = finding() ? find_low(SA) : NULL; for (guint i = 0; i < LNK->len; i++) { Lnk *l = g_ptr_array_index(LNK, i); if (!low || find_name(l->e.v, low)) g_ptr_array_add(LV, l); } g_free(low);
}
static void arrange(void)
{
	if (!F) return; if (RX) g_array_set_size(RX, 0); g_ptr_array_unref(F->v); if (GL) g_ptr_array_unref(GL); GL = NULL; if (FLT) g_ptr_array_unref(FLT); FLT = NULL; lnk_fit(); GPtrArray *e = F->e;
	if (deep()) { F->v = g_ptr_array_ref(FOUND); return; }
	if (finding()) { char *low = find_low(SA); e = FLT = g_ptr_array_new(); GHashTable *in = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < F->e->len; i++) { Ent *x = g_ptr_array_index(F->e, i); if (find_name(x->n, low)) { g_ptr_array_add(e, x); g_hash_table_add(in, x->n); } }
		sel_only(in); g_hash_table_unref(in); g_free(low); }
	if (!GBY || apart(F->path)) { F->v = g_ptr_array_ref(e); return; }
	int opened = 0; F->v = gr_make(e, GBY, SK, SD, FFIRST, GSHUT, SEL, time(NULL), &GL, &opened); if (opened) { for (guint i = GSHUTL->len; i-- > 0; ) if (!g_hash_table_contains(GSHUT, g_ptr_array_index(GSHUTL, i))) g_ptr_array_remove_index(GSHUTL, i); grp_keep(); }
}
static int grp_i(const char *id) { for (guint i = 0; GL && id && i < GL->len; i++) if (!strcmp(((Grp *)g_ptr_array_index(GL, i))->id, id)) return i; return -1; }
static void sort_to(int k, int d) { if (!F) return; SK = k; SD = d; lnk_clear(); order(); arrange(); view_reset(); sort_keep(); redraw(); }   /* (this pane's: another one at the same folder keeps its own order and groups until it opens a folder, as in the page) */

static void found_free(gpointer p) { folder_free(p); }

/* ---- going somewhere: the folder read on a thread, shown when it comes (the one before it stays until then) */
typedef struct { guint pn, gen, q, selv; Path *p; int late, rec; Folder *f; char *sel; int quiet, keepq, name; } Job;   /* name: what is chosen was just made, and its name is typed now; selv: what was chosen when it was asked for (chosen anew since, in the same folder: it stays so); q: which quiet reading of its pane it is (an older one never comes over a newer one), late: it waited, so what it read may be old; quiet: the folder shown read again because the window is used: nothing is said or drawn when it is as it was; sel: a name to choose once it is there (Open file location) */
static void find_clear(void); static int find_sync(void);
static void hid_want(void); static int folder_same(Folder *a, Folder *b); 
static guint FID;
static GHashTable *HASD; static void side_make(void); static void row_see(int i); static int ent_i(const char *n); static void sel_one(int i); static int key_at(void);
static char *left_from(Path *was, Path *now)   /* (the folder in NOW that leads to WAS; NULL when WAS is not under it) */
{
	if (!was || is_recent(now) || was->len <= now->len) return NULL; for (guint i = 0; i < now->len; i++) if (strcmp(PN(was, i), PN(now, i))) return NULL; return g_strdup(PN(was, now->len));
}
static gboolean job_slow(gpointer g) { EACH_PANE(if (GPOINTER_TO_UINT(g) == GEN && BUSY == 1 && !(F && WANT && path_eq(WANT, F->path))) {   /* (the folder shown read again: what is listed stays, and can be used, until it comes) */ BUSY = 2; redraw(); }); return G_SOURCE_REMOVE; }
static void hid_move(Folder *from, Folder *to)   /* (the hidden files of one listing of a folder put into the next; a name that came with it stays the one) */
{
	GHashTable *h = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < to->e->len; i++) g_hash_table_add(h, ((Ent *)g_ptr_array_index(to->e, i))->n);
	for (guint i = 0; i < from->e->len; i++) { Ent *e = g_ptr_array_index(from->e, i); if (!e->hid || g_hash_table_contains(h, e->n)) continue; Ent *c = g_new(Ent, 1); *c = *e; c->n = g_strdup(e->n); c->v = e->v == e->n ? c->n : g_strdup(e->v); c->low = c->sub = NULL; c->at = NULL; c->to = g_strdup(e->to); c->s = 0; ent_kind(to, c, ""); c->s = e->s; g_ptr_array_add(to->e, c); g_hash_table_add(h, c->n); }
	g_hash_table_unref(h);
}
/* (hid165.js put) what the folder's rows would move for is not drawn within a double click: its second press would be on another file */
static gint64 DOWN; static int pressing(void) { return NM_ON || (DOWN && g_get_monotonic_time() - DOWN < 450000); }   /* (nor under a name that is being typed) */
static void title_set(void) { Path *p = here(); if (!p || !is_act()) return; char *t = p_show(p), *s = shown(t), *ti = g_strdup_printf("File Explorer - %s", s);   /* (English in every language, as the page's) */ gtk_window_set_title(GTK_WINDOW(W->win), ti); g_free(t); g_free(s); g_free(ti); }
static void job_drop(gpointer d) { Job *j = d; folder_free(j->f); g_ptr_array_unref(j->p); g_free(j->sel); g_free(j); }
static void job_drop_path(Job *j) { g_ptr_array_unref(j->p); g_free(j->sel); g_free(j); }   /* (its folder is the pane's now, or was let go) */
static gboolean job_done(gpointer d); static void go_quiet(void);
static void job_done_in(gpointer d)
{
	Job *j = d; if (j->quiet && j->gen == GEN && j->q == PP->QGEN && pressing()) { j->late = 1; g_timeout_add(450, job_done, j); return; } if (j->gen != GEN || (j->quiet && j->q != PP->QGEN)) { job_drop(j); return; } if (j->late) { job_drop(j); go_quiet(); return; }   /* (read again: what it read was before what was done meanwhile) */
	Folder *f = j->f; int same = F && path_eq(F->path, j->p); if (j->quiet && (BUSY || !same || f->err || folder_same(F, f))) { job_drop(j); return; }
	BUSY = 0; if (NM_ON && NM_P == PP->ID) { if (same && !j->quiet) { KEEPSAY = PP->DIRTY = 0; job_drop(j); go_quiet(); redraw(); return; } name_end(0); }   /* (the folder shown, asked for before a name was begun in it: it waits, as a quiet reading does, and what is typed stays) */
	const int meant = !same || !j->sel || j->selv == SELV;
	/* (an account whose C:\ is not in its home: before its move, 1.6.4 Part 20, item 1, or when its files are not on the disk at all. C:\
	   is then the desktop page's own storage, which nothing but the page can read: its File Explorer opens there) */
	if (f->gone && j->p->len == 1) { say(0, "%s", rui_tr("This account's C: is kept by the desktop page: its File Explorer is opened.")); page_at(j->p); folder_free(f); }
	else if (f->gone && is_home(j->p)) { say(0, "%s", rui_tr("This account's files are kept by the desktop page: its File Explorer is opened.")); page_at(j->p); folder_free(f); }   /* (in the browser's storage: the page alone can read them) */
	else if (f->gone && !f->e->len) { say(1, "%s", rui_tr("That folder does not exist.")); folder_free(f); }
	else if (f->err && !f->e->len && !is_disk(j->p)) { if (is_recent(j->p)) say(1, "%s: %s.", rui_tr("Recent"), f->err); else { char *n = shown(p_name(j->p)); say(1, "%s: %s.", n, f->err); g_free(n); } folder_free(f); }
	else {
		if (j->rec == 1 && F && !same) { g_ptr_array_add(BACK, path_dup(F->path)); if (!apart(j->p)) g_ptr_array_set_size(FWD, 0); }
		char *up = !same && F ? left_from(is_recent(F->path) ? UNDER : F->path, j->p) : NULL;   /* (gone up a folder, or several: the keys are at the one that was left) */
		if (!same) { sel_clear(); SY = SX = 0; CUR = up; } if (!j->quiet && !KEEPSAY && is_act()) g_clear_pointer(&SAY, g_free); KEEPSAY = 0; lnk_clear(); g_clear_pointer(&HSEL, g_free);
		/* (the hidden ones known are kept until they are listed again) */
		if (same && HIDDEN && !is_disk(F->path)) { hid_move(F, f); f->herr = F->herr; F->herr = NULL; }
		folder_free(F); F = f; F->id = ++FID; if (!apart(F->path)) { if (UNDER) g_ptr_array_unref(UNDER); UNDER = path_dup(F->path); } if (!same) { sort_sync(); grp_sync(); } order(); if (!j->quiet && !j->keepq && !apart(j->p)) find_clear(); find_sync();
		if (g_hash_table_size(SEL) && !deep()) { GHashTable *s = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); gpointer v = g_hash_table_lookup(SEL, e->n); if (v) g_hash_table_insert(s, g_strdup(e->n), v); } g_hash_table_unref(SEL); SEL = s; }   /* (what was chosen and is still there) */
		if (j->sel && meant && !deep()) for (guint i = 0; i < F->e->len; i++) if (!strcmp(((Ent *)g_ptr_array_index(F->e, i))->n, j->sel)) { sel_new(); sel_add(j->sel); break; }   /* (before the groups are made: one it is in is opened) */
		arrange(); view_reset(); if (CUR && !j->sel && !same && ent_i(CUR) > 0) SEE = 1;
		title_set();
		if (!apart(F->path)) { int d = HIDDEN ? 2 : 1; for (guint i = 0; i < F->e->len && d == 1; i++) if (((Ent *)g_ptr_array_index(F->e, i))->d) d = 2; char *w = path_join(F->path, "\\"); if (GPOINTER_TO_INT(g_hash_table_lookup(HASD, w)) != d) { g_hash_table_insert(HASD, w, GINT_TO_POINTER(d)); side_make(); } else g_free(w); }   /* (read now, so known: its ▸ in the sidebar) */
		if (j->sel && !meant) { if (j->name) made_said(F->path, j->sel); } else if (j->sel) { int i = ent_i(j->sel); if (i >= 0) { char *kept = g_steal_pointer(&SAY); sel_one(i); SAY = kept; SEE = 1; if (j->name && is_act()) name_start(i); else if (j->name) made_said(F->path, j->sel); } else { if (HIDDEN) HSEL = g_strdup(j->sel); if (j->name) made_said(F->path, j->sel); } } if (f->err && is_recent(F->path)) say(1, "%s: %s.", rui_tr("Recent"), f->err); hid_want(); if (is_act()) ad_follow(); }   /* (some of Recent only: why) */
	if (!F && PANES->len > 1 && !is_home(j->p)) { Path *h = path_home(NULL); KEEPSAY = 1; go(h, 0); g_ptr_array_unref(h); }   /* (a new tab or a new half whose folder is not there after all: the home, and why) */
	job_drop_path(j); if (PP->DIRTY && F && !BUSY) { PP->DIRTY = 0; go_quiet(); } redraw();
}
ON_PANE(job_done, job_drop)
static gpointer job_run(gpointer d) { Job *j = d; j->f = folder_read(j->p); g_idle_add(job_done, j); return NULL; }
static guint CM_GEN;   /* (a › list asked for before is not opened over another folder) */
static void go_sel(Path *p, int rec, const char *sel) { CM_GEN++; Job *j = g_new0(Job, 1); j->pn = PP->ID; j->sel = g_strdup(sel); j->gen = GEN = ++GENS; j->p = path_canon(path_dup(p)); if (WANT) g_ptr_array_unref(WANT); WANT = path_dup(j->p); j->rec = PP->REC = rec; j->selv = SELV; PP->DIRTY = 0; j->keepq = KEEPQ; j->name = NAME_IT; KEEPQ = NAME_IT = 0; BUSY = 1; T_GO = g_get_monotonic_time(); g_timeout_add(400, job_slow, GUINT_TO_POINTER(GEN)); g_thread_unref(g_thread_new("folder", job_run, j)); }
static void go(Path *p, int rec) { go_sel(p, rec, NULL); }
static void go_quiet(void) { if (!F) return; Job *j = g_new0(Job, 1); j->pn = PP->ID; j->quiet = 1; j->q = PP->QGEN = ++GENS; j->gen = GEN; j->p = path_dup(F->path); g_thread_unref(g_thread_new("used", job_run, j)); }
/* (a folder newly opened that is not there yet is a step too: Back from it is the folder still shown, and there is nothing forward of it) */
static void step(GPtrArray *from, GPtrArray *to) { if (F && BUSY && PP->REC == 1 && WANT && !path_eq(WANT, F->path)) { if (from == FWD) return; g_ptr_array_add(BACK, path_dup(F->path)); g_ptr_array_set_size(FWD, 0); } if (!from->len || !F) return; Path *p = g_ptr_array_steal_index(from, from->len - 1); g_ptr_array_add(to, path_dup(BUSY && WANT ? WANT : F->path)); KEEPQ = 1; go(p, 0); g_ptr_array_unref(p); }
static void go_up(void)
{
	/* (in a place on the disk Up goes no higher than its top, and is no step of Back's; from a hidden folder's it goes to the folder of the home it is in, with it chosen: hid165.js up) */
	if (F && is_disk(F->path)) { Path *p = path_dup(F->path); if (p->len > 4) { g_ptr_array_set_size(p, p->len - 1); go(p, 0); } else if (is_hidp(p)) { Path *h = disk_from(p); go_sel(h, 1, disk_base(PN(p, 2))); g_ptr_array_unref(h); } g_ptr_array_unref(p); return; }
	if (F && is_recent(F->path)) { if (UNDER) { Path *p = path_dup(UNDER); go(p, 1); g_ptr_array_unref(p); } return; } if (!F || F->path->len < 2 || (!OLDC && F->path->len <= 3)) return; Path *p = path_dup(F->path);   /* (never above the home: pUp) */ g_ptr_array_set_size(p, p->len - 1); go(p, 1); g_ptr_array_unref(p); }
/* ---- what is asked of the native shell, one line on the socket it gave this program (rudolf-native.c fx_line checks each again):
     openfile C:\PATH     that file opened by the page as a double click there opens it (openPath: its default app, a Linux app, or why not)
     page C:\PATH         the page's File Explorer at that folder, for what is not native yet
     drive DEV            the same at a drive
   A name the page's paths cannot hold (a \ in it, a control character, bytes that are no writing) is not sent: the page could not find it */
static int ask(const char *line) { note("%s", line); return rui_shell_hand(line, NULL, NULL); }
static char *path_line(Path *p)
{
	for (guint i = 0; i < p->len; i++) { const char *x = PN(p, i); if (!*x || !g_utf8_validate(x, -1, NULL) || !strcmp(x, ".") || !strcmp(x, "..")) return NULL; for (; *x; x++) if ((guchar)*x < 32 || *x == 127 || *x == '\\' || *x == '/') return NULL; }
	char *s = path_join(p, "\\"); if (p->len == 1) { char *t = g_strconcat(s, "\\", NULL); g_free(s); s = t; } if (strlen(s) > 4000) { g_free(s); return NULL; } return s;
}
static void ask_failed(void) { say(1, "%s", rui_tr("The desktop could not be asked to open it.")); }
static void page_at(Path *p)
{
	Path *q = is_disk(p) ? disk_from(p) : path_dup(p); char *s = NULL; while (!(s = path_line(q)) && q->len > 1) g_ptr_array_set_size(q, q->len - 1);   /* (or the nearest folder above it that can be named) */
	char *l = g_strdup_printf("page %s", s ? s : "C:\\"); if (!ask(l)) ask_failed(); g_free(l); g_free(s); g_ptr_array_unref(q);
}
static void open_file(Path *p)
{
	char *s = path_line(p); if (!s) { say(1, "%s", rui_tr("This file\342\200\231s name cannot be opened from here: rename it first.")); return; }
	char *l = g_strdup_printf("openfile %s", s); if (!ask(l)) ask_failed(); g_free(l); g_free(s);
}
static void hid_open(Ent *e); static void find_open(Ent *e);
static void open_ent(Ent *e)
{
	if (e->far) { find_open(e); return; } if (e->bad) { say(1, "%s", rui_tr((e->hid ? HID_WHY : DISK_WHY)[e->bad])); return; } if (e->hid || is_disk(F->path)) { hid_open(e); return; }
	Path *p = path_dup(e->at ? e->at : F->path); if (!e->at) g_ptr_array_add(p, g_strdup(e->n)); if (e->d) go(p, 1); else open_file(p); g_ptr_array_unref(p);
}

/* ---- the hidden files of the folder shown (hid165.js need, mix, row, follow, toggle) */
static int hid_can(void) { return !GUEST; }   /* (Guest's files are not on the disk to be listed; an account whose files are kept by the page opens the page's File Explorer) */
typedef struct { guint pn, gen; char *at; Folder *f; char *err, *pl[3]; } HJob;
static void hjob_free(gpointer d) { HJob *j = d; g_free(j->at); folder_free(j->f); g_free(j->err); for (int i = 0; i < 3; i++) g_free(j->pl[i]); g_free(j); }
static Folder *folder_none(void) { Folder *f = g_new0(Folder, 1); f->e = g_ptr_array_new_with_free_func(ent_free); f->v = g_ptr_array_ref(f->e); f->str = g_string_chunk_new(256); return f; }
static void hid_take(const LItem *i, void *x)   /* (what the home's own listing leaves out: a name with a dot, a link of any name, what is neither a file nor a folder) */
{
	if (!plain_name(i->n) || !(*i->n == '.' || i->bad || i->to)) return; Folder *f = x; Ent *e = disk_ent(f, i); e->hid = 1; e->mark = e->bad == BAD_SECRET ? " 🔒" : e->bad ? " ⛔" : e->to ? " 🔗" : NULL; g_ptr_array_add(f->e, e);
}
static int hid_in(Folder *f) { int n = 0; for (guint i = 0; i < f->e->len; i++) n += ((Ent *)g_ptr_array_index(f->e, i))->hid; return n; }
static void hid_set(Folder *h, const char *err)   /* (the folder shown with the hidden files of H, or none, among its own, in its order) */
{
	/* (one the home lists already has no second row; its own folders are named otherwise here than on the disk: DOCUMENTS) */
	const int top = is_home(F->path); GPtrArray *e = g_ptr_array_new_with_free_func(ent_free); GHashTable *by = g_hash_table_new(g_str_hash, g_str_equal);
	g_ptr_array_set_free_func(F->e, NULL); for (guint i = 0; i < F->e->len; i++) { Ent *x = g_ptr_array_index(F->e, i); if (x->hid) ent_free(x); else { g_ptr_array_add(e, x); g_hash_table_add(by, x->n); } }
	if (FLT) g_ptr_array_unref(FLT); FLT = NULL; g_ptr_array_unref(F->v); g_ptr_array_unref(F->e); F->e = e; F->v = g_ptr_array_ref(e); if (h) { hid_move(h, F); for (guint i = e->len; i-- > 0; ) { Ent *x = g_ptr_array_index(e, i); if (!x->hid) break; if (top && !x->to && x->bad != BAD_LINK && g_hash_table_contains(by, top_page(x->n))) g_ptr_array_remove_index(e, i); } }
	g_hash_table_unref(by); g_free(F->herr); F->herr = g_strdup(err);
	GHashTable *in = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < e->len; i++) g_hash_table_add(in, ((Ent *)g_ptr_array_index(e, i))->n); if (!deep()) sel_only(in); g_hash_table_unref(in);   /* (nothing is chosen that is not listed) */
	order(); arrange(); view_reset(); redraw();
}
static int hid_same(Folder *a, Folder *b)   /* (the hidden files of A are those of B: nothing to draw anew) */
{
	int n = 0; GHashTable *h = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < b->e->len; i++) { Ent *e = g_ptr_array_index(b->e, i); if (e->hid) g_hash_table_insert(h, e->n, e); }
	int same = 1; for (guint i = 0; same && i < a->e->len; i++) { Ent *e = g_ptr_array_index(a->e, i), *o = e->hid ? g_hash_table_lookup(h, e->n) : NULL; if (!e->hid) continue; n++; same = o && o->d == e->d && o->s == e->s && o->m == e->m && o->bad == e->bad && !g_strcmp0(o->to, e->to); }
	same = same && n == (int)g_hash_table_size(h); g_hash_table_unref(h); return same;
}
static int folder_same(Folder *a, Folder *b)   /* (a folder read again: B has what A has. In any order; the hidden ones of a folder of the home are asked for by themselves) */
{
	if (a->err || a->more != b->more || (is_disk(a->path) && (a->free != b->free || a->total != b->total))) return 0; GHashTable *h = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < b->e->len; i++) { Ent *e = g_ptr_array_index(b->e, i); g_hash_table_insert(h, e->n, e); }
	int same = 1; guint n = 0; for (guint i = 0; same && i < a->e->len; i++) { Ent *x = g_ptr_array_index(a->e, i), *y = g_hash_table_lookup(h, x->n); if (x->hid) continue; n++; same = y && x->d == y->d && x->s == y->s && x->m == y->m && x->bad == y->bad && !g_strcmp0(x->to, y->to) && (x->kids < 0 || y->kids < 0 || x->kids == y->kids); }
	same = same && n == b->e->len; g_hash_table_unref(h); return same;
}
static void hid_sel(void) { if (!HSEL) return; int i = g_hash_table_size(SEL) ? -1 : ent_i(HSEL); if (i >= 0) { sel_one(i); SEE = 1; } g_clear_pointer(&HSEL, g_free); }
static gboolean hid_done(gpointer d);
static void hid_done_in(gpointer d)
{
	HJob *j = d; if (j->gen == HGEN && pressing()) { g_timeout_add(450, hid_done, j); return; } if (!PL_HOME && j->pl[0]) { PL_BOOT = g_steal_pointer(&j->pl[2]); PL_DISK = g_steal_pointer(&j->pl[1]); PL_HOME = g_steal_pointer(&j->pl[0]); }
	if (j->gen == HGEN) { HWAIT = 0; if (F && HIDDEN) { if (j->err || F->herr || !hid_same(j->f, F)) { note("hidden %s", j->err ? "failed" : "listed"); hid_set(j->err ? NULL : j->f, j->err); } hid_sel(); redraw(); } } hjob_free(j);
}
ON_PANE(hid_done, hjob_free)
static gpointer hid_run(gpointer d)
{
	HJob *j = d; if (!PL_HOME) { static const char *const K[3] = { "home", "disk", "boot" }; RuiJ *o = rui_get("/api/fs/places"), *l = rui_jprop(o, "places"); for (int i = 0; i < rui_jlen(l); i++) { RuiJ *x = rui_jat(l, i); const char *k = rui_jstr(x, "kind"), *p = rui_jstr(x, "path"); for (int q = 0; q < 3; q++) if (k && p && *p == '/' && !strcmp(k, K[q]) && !j->pl[q]) j->pl[q] = g_strdup(p); } rui_jfree(o); }
	LLast l; if (!disk_list(j->at, hid_take, j->f, &l, &j->err)) g_ptr_array_set_size(j->f->e, 0); g_idle_add(hid_done, j); return NULL;
}
static void hid_want(void)
{
	HGEN++; HWAIT = 0; if (!HIDDEN || !F || apart(F->path)) return; int k; char *r = path_rel(F->path, &k); if (!r || k == P_USERS) { g_free(r); return; }
	HJob *j = g_new0(HJob, 1); j->pn = PP->ID; j->gen = HGEN; j->at = home_disk(r); j->f = folder_none(); g_free(r); HWAIT = 1; g_thread_unref(g_thread_new("hidden", hid_run, j));
}
static void side_read(void); static void nodes_again(void);
static void hid_pane(int on)   /* (one pane's part of it. From inside a hidden folder: back to the home's folder it is in) */
{
	if (!F) return; if (!on && is_hidp(F->path)) { Path *h = disk_from(F->path); go(h, 1); g_ptr_array_unref(h); KEEPSAY = 1; } else if (!on && !apart(F->path)) { HGEN++; HWAIT = 0; g_clear_pointer(&HSEL, g_free); hid_set(NULL, NULL); }
}
static void hid_turn(int on, int keep)   /* (Ctrl+H and its rows in the menus; KEEP: kept for the account) */
{
	if (!hid_can() || !F || on == HIDDEN) return; HIDDEN = on; if (keep) { int c = ls_put("bd95xhid", on ? "true" : "false"); note("hidden files %s kept %d", on ? "shown" : "not shown", c); }
	EACH_PANE(hid_pane(on)); if (on) SEEN_PANES(hid_want());   /* (a tab that is not seen asks for them when it is) */
	if (keep) say(0, "%s", rui_tr(on ? "Hidden files are shown. Ctrl+H hides them again." : "Hidden files are not shown.")); side_read(); nodes_again(); SEEN_PANES(if (find_sync()) { arrange(); view_reset(); SY = 0; }); redraw();
}
/* the window used again: what an app did to its hidden files meanwhile, which nothing tells of, and whether they are shown (another window may have said
   so); at most every 5 s */
static gint64 USED;
static void used(void)
{
	if (g_get_monotonic_time() - USED < 5 * G_USEC_PER_SEC || !F || BUSY) return; USED = g_get_monotonic_time(); RuiJ *o = ls_get("bd95xhid"); const int on = rui_jbool(o, "x") && hid_can(), known = o != NULL; rui_jfree(o);
	if (known && on != HIDDEN) hid_turn(on, 0); else SEEN_PANES(if (F && HIDDEN && is_hidp(F->path)) go_quiet(); else hid_want());
}
/* a file kept where the page's paths do not reach: the page opens a copy of it from Downloads. Making that copy comes with step 2, so the page's File Explorer
   is opened at the folder */
static void hid_file(void) { page_at(F->path); say(0, "%s", rui_tr("Open it in the File Explorer window that opens now: a copy of it is put into Downloads.")); }
static Path *home_path(char **v, int n)   /* (the first N names of V, from the top of the home on the disk, as a path here) */
{
	if (OLDC && n && !strcmp(v[0], CFOLD)) { Path *c = path_of("C:"); for (int i = 1; i < n; i++) g_ptr_array_add(c, g_strdup(v[i])); return c; }
	Path *p = path_home(NULL); for (int i = 0; i < n; i++) g_ptr_array_add(p, g_strdup(i ? v[i] : top_page(v[i]))); return p;
}
static void hid_open(Ent *e)
{
	if (!e->to) { if (!e->d) { hid_file(); return; } Path *p; if (is_disk(F->path)) { p = path_dup(F->path); g_ptr_array_add(p, g_strdup(e->n)); go(p, 0); } else { int k; char *r = path_rel(F->path, &k), *a = r ? home_disk(r) : NULL, *at = g_strconcat(a ? a : "", "/", e->n, NULL); p = disk_new(1, F->path, at, e->n); g_free(at); g_free(a); g_free(r); if (r) go(p, 1); } g_ptr_array_unref(p); return; }
	/* (a link: the place it leads to, as itself. The home may be named by its other path there) */
	char *own = home_disk(""), *to = PL_HOME && disk_in(e->to, PL_HOME) ? g_strconcat(own, e->to + strlen(PL_HOME), NULL) : g_strdup(e->to); Path *p = NULL;
	/* (into a folder DOCUMENTS of the home, beside Documents: no path here is that one's (alias), so it is a place on the disk; never Documents) */
	const char *r = disk_in(to, own) ? to + strlen(own) : NULL; while (r && *r == '/') r++; if (r) { char *t = g_strndup(r, strcspn(r, "/")); if (alias(1, t)) r = NULL; g_free(t); }
	if (r) { char **v = g_strsplit(r, "/", -1); int n = *r ? (int)g_strv_length(v) : 0, h = 0; while (h < n && *v[h] != '.') h++;
		if (h == n) { p = home_path(v, n); if (e->d) go(p, 1); else open_file(p); } else if (!e->d) hid_file();
		else { Path *from = home_path(v, h); GString *top = g_string_new(own); for (int i = 0; i <= h; i++) g_string_append_printf(top, "/%s", v[i]); p = disk_new(1, from, top->str, n == h + 1 ? v[h] : v[n - 1]); for (int i = h + 1; i < n; i++) g_ptr_array_add(p, g_strdup(v[i])); g_string_free(top, TRUE); g_ptr_array_unref(from); go(p, 1); }
		g_strfreev(v); }
	else if (!e->d) hid_file(); else { Path *from = is_disk(F->path) ? disk_from(F->path) : path_dup(F->path); p = disk_new(0, from, to, e->n); g_ptr_array_unref(from); go(p, 1); }
	if (p) g_ptr_array_unref(p); g_free(to); g_free(own);
}
static char *hid_leads(Ent *e)   /* ("Leads to Home/Documents/Letters") */
{
	char *own = home_disk(""), *to = PL_HOME && disk_in(e->to, PL_HOME) ? g_strconcat(own, e->to + strlen(PL_HOME), NULL) : g_strdup(e->to), *w = disk_in(to, own) ? g_strconcat("Home", to + strlen(own), NULL) : g_strdup(to), *a = shown(w), *r = words("Leads to {p}", "p", a, NULL); g_free(a); g_free(w); g_free(to); g_free(own); return r;
}

/* ---- what the native shell sends by itself: "desk {...}", the desktop's shortcuts, at the start and whenever they change (rudolf-native.c
   fx_desk), and whether the screen has high contrast's contrast already */
static void view_reset(void);
static void shell_line(const char *l)
{
	if (strncmp(l, "desk ", 5)) return; RuiJ *o = rui_jparse(l + 5), *a = rui_jprop(o, "icons"), *pics = rui_jprop(o, "pics"); if (!o) return; note("desk %d", rui_jlen(a));
	rui_colour_vision(W, rui_jnum(o, "gamma", 0) != 0); if (rui_jtype(a) != 4) { rui_jfree(o); return; }   /* (the desktop's icons are not there yet: those known are kept) */
	EACH_PANE(g_ptr_array_set_size(LV, 0); lnk_clear()); g_ptr_array_set_size(LNK, 0);
	for (int i = 0; i < rui_jlen(a) && i < 200; i++) { RuiJ *x = rui_jat(a, i); const char *c = rui_jstr(x, "c"), *n = rui_jstr(x, "n"), *ic = rui_jstr(x, "e"), *k = rui_jstr(x, "k"), *p = rui_jstr(x, "p"); if (!c || !n || !*n) continue;
		Lnk *q = g_new0(Lnk, 1); q->e.n = g_strdup(n); q->e.v = shown(n); q->e.type = "Shortcut"; q->e.icon = g_strdup(ic && *ic ? ic : "🔗"); q->cell = g_strdup(c); q->k = g_strdup(k); q->rm = rui_jnum(x, "rm", 0) != 0;
		const char *b = p ? rui_jstr(pics, p) : NULL; if (b) { gsize sz = 0; guchar *d = g_base64_decode(b, &sz); GdkPixbufLoader *ld = gdk_pixbuf_loader_new_with_type("png", NULL);   /* (PNG and nothing else) */
			if (ld) { int ok = gdk_pixbuf_loader_write(ld, d, sz, NULL); ok = gdk_pixbuf_loader_close(ld, NULL) && ok; GdkPixbuf *px = ok ? gdk_pixbuf_loader_get_pixbuf(ld) : NULL; if (px) q->pix = g_object_ref(px); g_object_unref(ld); } g_free(d); }
		g_ptr_array_add(LNK, q); }
	rui_jfree(o); EACH_PANE(lnk_fit(); view_reset()); redraw();
}
static void lnk_ask(const char *what, Lnk *l) { char *s = g_strdup_printf("desk%s %s", what, l->cell); if (!ask(s)) ask_failed(); g_free(s); }
static int lnk_single(void) { RuiJ *o = ls_get("bd95set"); int y = rui_jbool(rui_jprop(o, "x"), "msingle"); rui_jfree(o); return y; }   /* (Mouse › Open files and folders with a single click: in File Explorer the page has it for these alone) */

/* ---- how much is in the folders in view, asked for on a thread as they are drawn (a folder's own answer does not say it) */
typedef struct { guint pn, id; GPtrArray *n, *rel; GArray *c; } Kids;
static void view_reset(void);
static void kids_free(gpointer d) { Kids *k = d; g_ptr_array_unref(k->n); g_ptr_array_unref(k->rel); g_array_unref(k->c); g_free(k); }
static void kids_done_in(gpointer d)
{
	Kids *k = d; KBUSY = 0; if (F && F->id == k->id) { GHashTable *h = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < k->c->len; i++) g_hash_table_insert(h, g_ptr_array_index(k->n, i), GINT_TO_POINTER(1 + g_array_index(k->c, int, i)));
		for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); int v = e->d && e->kids < 0 ? GPOINTER_TO_INT(g_hash_table_lookup(h, e->n)) : 0; if (v) e->kids = v - 1; } g_hash_table_unref(h); COLS_OK = 0; }
	redraw();   /* (another folder came meanwhile: its own are asked for as it is drawn) */
	kids_free(k);
}
ON_PANE(kids_done, kids_free)
static gpointer kids_run(gpointer d) { Kids *k = d; for (guint i = 0; i < k->rel->len; i++) { int n = kids_of(g_ptr_array_index(k->rel, i)); g_array_append_val(k->c, n); } g_idle_add(kids_done, k); return NULL; }
static void kids_want(int from, int to)   /* (the rows FROM to TO first, then the others of the first 500: their words are as wide as the page's column) */
{
	if (KBUSY || BUSY || !F) return; Kids *k = NULL; int n = RN;
	for (int pass = 0; pass < 2; pass++) for (int i = pass ? 0 : from; i < (pass ? MIN(n, 500) : to); i++) { Ent *e = RE(i); if (!e->d) { if (pass && FFIRST && !GL) break; continue; } if (e->kids != -1 || (k && k->n->len >= 64)) continue; if (pass && i >= from && i < to) continue;
		char *r = ent_rel(F, e); if (!r) { e->kids = 0; continue; }
		if (!k) { k = g_new0(Kids, 1); k->pn = PP->ID; k->id = F->id; k->n = g_ptr_array_new_with_free_func(g_free); k->rel = g_ptr_array_new_with_free_func(g_free); k->c = g_array_new(FALSE, FALSE, sizeof(int)); }
		g_ptr_array_add(k->n, g_strdup(e->n)); g_ptr_array_add(k->rel, r); }
	if (k) { KBUSY = 1; g_thread_unref(g_thread_new("kids", kids_run, k)); }
}

/* ------------------------------------------------------------------ writing, in pixels of the screen (the page's CSS px times its scaling) */
static double Z(double v) { return v * RUI.z; }
static double B(void) { return fmax(1, floor(RUI.z)); }   /* (a 1 px border, as Chromium draws it at a scaling) */
static PangoContext *PC; static GHashTable *FM, *CW;
static PangoContext *pctx(void)
{
	if (!PC) { PC = pango_font_map_create_context(pango_cairo_font_map_get_default()); pango_context_set_base_dir(PC, PANGO_DIRECTION_LTR); }
	static cairo_font_options_t *was; const cairo_font_options_t *so = gdk_screen_get_font_options(gdk_screen_get_default());
	if (so && !(was && cairo_font_options_equal(so, was))) { if (was) cairo_font_options_destroy(was); was = cairo_font_options_copy(so); pango_cairo_context_set_font_options(PC, so); pango_context_set_round_glyph_positions(PC, FALSE); }   /* (only when they change: set again, every font is looked for again) */
	if (pango_context_get_language(PC) != rui_language()) pango_context_set_language(PC, rui_language());   /* (which font a Chinese character is taken from: the page's <html lang>) */
	return PC;
}
/* a line's layout, and its box as Chromium has it: of every font its writing uses the largest ascent and descent, each rounded */
typedef struct { PangoLayout *l; double w, a, d; } Line;
static void font_ad(PangoFont *f, double *a, double *d)
{
	if (!FM) FM = g_hash_table_new_full(NULL, NULL, g_object_unref, g_free); int *v = g_hash_table_lookup(FM, f);
	if (!v) { hb_font_extents_t e = { 0 }; hb_font_get_h_extents(pango_font_get_hb_font(f), &e); double k = PANGO_SCALE; int gap = lround(e.line_gap / k);
		/* (as Chromium: the ascent, the descent and the line gap each rounded, the gap shared above and below: a line with a sign of another
		   font in it, the page's "⧉ Copy", is a pixel taller for that font's gap) */
		v = g_new(int, 2); v[0] = lround(e.ascender / k) + gap / 2; v[1] = lround(-e.descender / k) + gap - gap / 2; g_hash_table_insert(FM, g_object_ref(f), v); }
	*a = v[0]; *d = v[1];
}
static PangoLayout *layout(const char *t, double px, int wt, int italic)
{
	PangoLayout *l = pango_layout_new(pctx()); PangoFontDescription *f = pango_font_description_from_string(RUI.family); pango_font_description_set_absolute_size(f, Z(px) * PANGO_SCALE); pango_font_description_set_weight(f, wt);
	if (italic) pango_font_description_set_style(f, PANGO_STYLE_ITALIC); pango_layout_set_font_description(l, f); pango_font_description_free(f); pango_layout_set_single_paragraph_mode(l, TRUE); pango_layout_set_auto_dir(l, FALSE); pango_layout_set_text(l, t, -1); return l;   /* (left to right whatever a name begins with, as the page: an Arabic or Hebrew one keeps its picture before it and its ending after it) */
}
static void line_ad(PangoLayoutLine *n, double *a, double *d) { for (GSList *r = n->runs; r; r = r->next) { double x, y; font_ad(((PangoGlyphItem *)r->data)->item->analysis.font, &x, &y); *a = fmax(*a, x); *d = fmax(*d, y); } }
static void base_ad(double px, int wt, double *a, double *d) { PangoLayout *l = layout("x", px, wt, 0); *a = *d = 0; line_ad(pango_layout_get_line_readonly(l, 0), a, d); g_object_unref(l); }
static double lh(double px, int wt) { double a, d; base_ad(px, wt, &a, &d); return a + d; }
static Line line_ls(const char *t, double px, int wt, double ls)
{
	Line n = { layout(t, px, wt, 0), 0, 0, 0 }; if (ls > 0) { PangoAttrList *al = pango_attr_list_new(); pango_attr_list_insert(al, pango_attr_letter_spacing_new(lround(Z(ls * px) * PANGO_SCALE))); pango_layout_set_attributes(n.l, al); pango_attr_list_unref(al); }
	int w, h; pango_layout_get_size(n.l, &w, &h); n.w = w / (double)PANGO_SCALE; base_ad(px, wt, &n.a, &n.d); line_ad(pango_layout_get_line_readonly(n.l, 0), &n.a, &n.d); return n;
}
static Line line(const char *t, double px, int wt) { return line_ls(t, px, wt, 0); }
/* (how tall a line with T in it is: one in Chinese, Japanese or Korean is taller than the font's own, and the page's row with it) */
static double line_box(const char *t, double px, int wt) { Line n = line(t, px, wt); g_object_unref(n.l); return n.a + n.d; }
/* (a line whose box is as tall as the font's own whatever is in it: one with a line-height of its own) */
static void plain_box(Line *n, double px, int wt) { n->a = n->d = 0; base_ad(px, wt, &n->a, &n->d); }
static double tw(const char *t, double px, int wt) { Line n = line(t, px, wt); g_object_unref(n.l); return n.w; }
/* drawn in a box X wide W with its top at Y, cut with … when it is longer; al: 0 left, 1 right, 2 middle */
static void put(cairo_t *cr, Line *n, double x, double y, double w, int al)
{
	if (w > 0 && n->w > w + .01) { pango_layout_set_ellipsize(n->l, PANGO_ELLIPSIZE_END); pango_layout_set_width(n->l, floor(w * PANGO_SCALE)); }
	else if (w > 0 && al) x += (w - n->w) / (al == 1 ? 1 : 2);
	cairo_move_to(cr, x, round(y + n->a)); pango_cairo_show_layout_line(cr, pango_layout_get_line_readonly(n->l, 0)); g_object_unref(n->l);
}
static void text(cairo_t *cr, const char *t, double x, double y, double px, int wt, double w, int al) { Line n = line(t, px, wt); put(cr, &n, x, y, w, al); }
/* (a fast width of a name, by its characters: to find the widest of a folder's names without laying each out) */
static double fastw(const char *t, double px)
{
	if (!CW) CW = g_hash_table_new(NULL, NULL); double w = 0;
	for (const char *p = t; *p; p = g_utf8_next_char(p)) { gunichar c = g_utf8_get_char(p); gpointer k = GUINT_TO_POINTER(c << 6 | ((guint)px & 63)), v = g_hash_table_lookup(CW, k);
		if (!v) { char b[8] = ""; b[g_unichar_to_utf8(c, b)] = 0; v = GINT_TO_POINTER(1 + (int)lround(tw(b, px, 400) * 64)); g_hash_table_insert(CW, k, v); } w += (GPOINTER_TO_INT(v) - 1) / 64.0; }
	return w;
}
static void setc(cairo_t *cr, FC c, double a) { if (c.a < 0) rui_color(cr, "ac", (c.a < -1.0001 ? -c.a - 1 : 1) * a); else cairo_set_source_rgba(cr, c.r, c.g, c.b, c.a * a); }
static void box(cairo_t *cr, double x, double y, double w, double h) { double x0 = round(x), y0 = round(y); cairo_rectangle(cr, x0, y0, round(x + w) - x0, round(y + h) - y0); cairo_fill(cr); }
static void rr(cairo_t *cr, double x, double y, double w, double h, double r) { r = fmin(r, fmin(w, h) / 2); cairo_new_sub_path(cr); cairo_arc(cr, x + w - r, y + r, r, -M_PI / 2, 0); cairo_arc(cr, x + w - r, y + h - r, r, 0, M_PI / 2); cairo_arc(cr, x + r, y + h - r, r, M_PI / 2, M_PI); cairo_arc(cr, x + r, y + r, r, M_PI, 1.5 * M_PI); cairo_close_path(cr); }
static void framed(cairo_t *cr, double x, double y, double w, double h, double r, FC bg, FC bd, double a)
{
	double x0 = round(x), y0 = round(y), x1 = round(x + w), y1 = round(y + h), b = B(); setc(cr, bg, a); rr(cr, x0, y0, x1 - x0, y1 - y0, r); cairo_fill(cr);
	setc(cr, bd, a); cairo_set_line_width(cr, b); rr(cr, x0 + b / 2, y0 + b / 2, x1 - x0 - b, y1 - y0 - b, r - b / 2); cairo_stroke(cr);
}

/* ------------------------------------------------------------------ the window drawn: where each thing is (device px) is kept for the pointer */
enum { H_NAV, H_CMD, H_SORT, H_VIEW, H_SIDE, H_TH, H_ROW, H_TABX, H_PANE, H_SBAR, H_SSBAR, H_LNK, H_SEC, H_TW, H_MORE, H_CRUMB, H_CHEV, H_DOTS, H_SIZE, H_COLH, H_GRP, H_HBAR, H_UP, H_COPY, H_ADDR, H_FIND, H_FINDX, H_DEEP, H_FTY, H_FWH, H_SRCH, H_TAB, H_TABN, H_TABBAR };
typedef struct { int k, i; double x, y, w, h; int off, p; } Hit;   /* p: which of the tab's panes it is in (-1: none) */
static GArray *HITS; static int HK = -1, HI = -1, HP = -1, HITP = -1;   /* (what the pointer is over, and in which pane; the pane that is drawn) */
static void hit(int k, int i, double x, double y, double w, double h, int off) { Hit a = { k, i, x, y, w, h, off, HITP }; g_array_append_val(HITS, a); }
static Hit *hit_at(double x, double y) { for (int i = (int)HITS->len - 1; i >= 0; i--) { Hit *h = &g_array_index(HITS, Hit, i); if (x >= h->x && x < h->x + h->w && y >= h->y && y < h->y + h->h) return h; } return NULL; }
/* flex-wrap: rows of items with a gap; an item's x and y come out, a grown one's w */
typedef struct { double w, h, x, y; int grow; } Flex;
static double flex(Flex *f, int n, double x, double y, double w, double gap)
{
	int i = 0; while (i < n) { int j = i, gr = 0; double s = 0, h = 0; while (j < n && (j == i || s + gap + f[j].w <= w + .01)) { s += (j > i ? gap : 0) + f[j].w; gr += f[j].grow; h = fmax(h, f[j].h); j++; }
		double cx = x; for (int k = i; k < j; k++) { if (f[k].grow && gr && w > s) f[k].w += (w - s) / gr; f[k].x = cx; f[k].y = y + (h - f[k].h) / 2; cx += f[k].w + gap; }
		y += h; i = j; if (i < n) y += gap; }
	return y;
}
static char *tr_btn(const char *t)   /* (the page translates a button's words; its picture stays) */
{
	const char *a = rui_tr(t); if (a != t && strcmp(a, t)) return g_strdup(a); const char *sp = strchr(t, ' ');
	if (sp && (guchar)*t >= 0x80) return g_strdup_printf("%.*s%s", (int)(sp + 1 - t), t, rui_tr(sp + 1)); return g_strdup(t);
}
/* (what is faded is drawn whole, then laid down at that share, as CSS's opacity: a picture's own colours do not take a pen's) */
static void faded(cairo_t *cr, double a) { cairo_pop_group_to_source(cr); cairo_paint_with_alpha(cr, a); }
static void button(cairo_t *cr, Flex *f, const char *t, int hot, double a) { cairo_push_group(cr); Line n = line(t, RUI.fs, 400); framed(cr, f->x, f->y, f->w, f->h, Z(N.btn_r[0]), hot ? LK->btn_hov : LK->btn_bg, LK->btn_bd, 1); rui_color(cr, "fg", 1); put(cr, &n, f->x + B() + Z(N.btn_pad[3]), round(f->y) + B() + Z(N.btn_pad[0]), 0, 0); faded(cr, a); }
static double btn_h(const char *t) { Line n = line(t, RUI.fs, 400); double h = 2 * B() + Z(N.btn_pad[0] + N.btn_pad[2]) + n.a + n.d; g_object_unref(n.l); return h; }
static double btn_w(const char *t) { return 2 * B() + Z(N.btn_pad[1] + N.btn_pad[3]) + tw(t, RUI.fs, 400); }
#define FFS (40.0 / 3)   /* (a field's and a list's own size: Chromium's 13.333 px, the page setting only its family) */
#define SEL_DIS .7   /* (a list that cannot be opened: the browser's own fading) */
static void list_box(cairo_t *cr, Flex *f, const char *t, double a)
{
	framed(cr, f->x, f->y, f->w, f->h, Z(N.btn_r[0]), LK->sel_bg, LK->sel_bd, a); setc(cr, LK->sel_fg, a);
	double cx = round(f->x + f->w) - Z(9.5), cy = round(f->y) + f->h / 2; cairo_set_line_width(cr, Z(1.6)); cairo_move_to(cr, cx - Z(4), cy - Z(2)); cairo_line_to(cr, cx, cy + Z(2)); cairo_line_to(cr, cx + Z(4), cy - Z(2)); cairo_stroke(cr);
	Line n = line(t, FFS, 400); const double over = n.a + n.d - lh(FFS, 400); put(cr, &n, f->x + B() + Z(N.sel_pad[3]), f->y + B() + Z(N.sel_pad[0]) + B() - over / 2, f->w - Z(21 + N.sel_pad[3]), 0);   /* (a taller line stays in its middle) */
}
static double list_w(const FKey *k, int n, const char *pre) { double w = 0; for (int i = 0; i < n; i++) { char *t = g_strconcat(pre, rui_tr(k[i].t), NULL); w = fmax(w, tw(t, FFS, 400)); g_free(t); } return 2 * B() + Z(N.sel_pad[1] + N.sel_pad[3]) + ceil(w) + Z(20); }   /* (Chromium: its longest choice, and 20 px for the arrow) */
/* the "Sort by" list: once its words are translated Chromium measures its lower half too, the groups, each 16 px further in */
static double sort_w(void)
{
	double w = list_w(SORTS, 4, "⇅ "); if (!strcmp(RUI.lang, "en")) return w;
	for (int i = 0; i < GR_ALL; i++) { const FKey k = { "", gr_label(i) }; w = fmax(w, list_w(&k, 1, i == gby() ? "✓ " : "\342\200\203 ") + Z(16)); } return w;
}
/* a scroll bar as Chromium draws one (librudolf-ui's sb_draw): the track, two arrows, a grey rounded thumb */
#define SBW 15.0   /* (screen pixels, whatever the display scaling: the page's zoom does not reach the browser's own scroll bars) */
static double thumb(double H, double view, double all, double at, double *len) { double tl = H - 2 * SBW; *len = fmax(25, tl * view / all); return SBW + (all > view ? (tl - *len) * at / (all - view) : 0); }
static void sbar(cairo_t *cr, double x, double y, double H, double view, double all, double at)
{
	cairo_save(cr); cairo_translate(cr, round(x), round(y)); double h = round(y + H) - round(y), len, t = thumb(h, view, all, at, &len);
	cairo_set_source_rgb(cr, 252 / 255.0, 252 / 255.0, 252 / 255.0); cairo_rectangle(cr, 0, 0, 15, h); cairo_fill(cr); cairo_set_source_rgb(cr, 139 / 255.0, 139 / 255.0, 139 / 255.0);
	cairo_move_to(cr, 7.5, 6); cairo_line_to(cr, 12, 11); cairo_line_to(cr, 3, 11); cairo_close_path(cr); cairo_fill(cr); cairo_move_to(cr, 3, h - 12); cairo_line_to(cr, 12, h - 12); cairo_line_to(cr, 7.5, h - 7); cairo_close_path(cr); cairo_fill(cr);
	rr(cr, 3, t + 4, 9, len - 8, 4.5); cairo_fill(cr); cairo_restore(cr);
}

static void hbar(cairo_t *cr, double x, double y, double w, double view, double all, double at)   /* (the same, lying down) */
{
	cairo_save(cr); cairo_matrix_t m = { 0, 1, 1, 0, round(x), round(y) }; cairo_transform(cr, &m); sbar(cr, 0, 0, round(x + w) - round(x), view, all, at); cairo_restore(cr);
}
/* (a ring as the page's :focus-visible draws one inside a control: 2 px of the accent, or C) */
static void ring(cairo_t *cr, double x, double y, double w, double h, double r, const char *c) { double b = floor(2 * RUI.z), x0 = round(x) + b / 2, y0 = round(y) + b / 2; rui_color(cr, c, 1); cairo_set_line_width(cr, b); rr(cr, x0, y0, round(x + w) - round(x) - b, round(y + h) - round(y) - b, r); cairo_stroke(cr); }

/* (and outside of a text box; R: how round the box is. Chromium's outline keeps a square box's square) */
static void ring_out(cairo_t *cr, double x, double y, double w, double h, double r)
{
	const double o = floor(FOCUS[1] * RUI.z), l = floor((RUI.hc ? FOCUS_HC[0] : FOCUS[0]) * RUI.z), x0 = round(x) - o - l / 2, y0 = round(y) - o - l / 2; if (RUI.hc) cairo_set_source_rgb(cr, 1, 1, 0); else rui_color(cr, "ac", 1); cairo_set_line_width(cr, l); if (r > 0) rr(cr, x0, y0, round(x + w) + o + l / 2 - x0, round(y + h) + o + l / 2 - y0, r + o + l / 2); else cairo_rectangle(cr, x0, y0, round(x + w) + o + l / 2 - x0, round(y + h) + o + l / 2 - y0); cairo_stroke(cr);
}
static double ih0(void) { return lh(FFS, 400); }
static const double XSX[] = { 15, 11.5, 3.1, 2.6 };   /* (the search box's ×: its room, how far its middle is from the box's right, its arm, how thick) */

/* ---- the sidebar: the page's sections, in its order; what it opens. (1.6.5 Part 18, item 2, xside165.js) A section folds by its heading (the account's
   bd95xside: the folded ones), and ▸ beside a folder opens its folders under it, read when it is opened; a folder known to have none has no ▸ */
enum { S_SEC, S_GO, S_DRIVE, S_OFF, S_FILE, S_GONE, S_NOTE, S_MORE };   /* S_FILE: a favourite file; S_GONE: a favourite that is not there any more; S_NOTE: a small line; S_MORE: what is past the 200 listed */
typedef struct { int k; const char *icon; char *t; Path *p; int off, eject, fav; const char *arg, *sec; int deep, tw; char *nk; double lh; } SItem;   /* lh: how tall its writing is (0: not known yet); tw: its ▸: 0 none, 1 closed, 2 open; nk: its name among NODES */
typedef struct { char *n; Path *p; int dirs; } Kid;                              /* a folder under another; dirs: it has folders of its own, or it is not known */
typedef struct { Path *p; GPtrArray *l; int open, busy; guint gen; } Node;       /* one that was opened; l: its Kids (NULL: not read yet) */
static GHashTable *SHUT, *NODES;   /* (and HASD) */ /* the folded sections; by nk; a place's path: 1 no folder in it, 2 some, 3 it is not there */
static void kid_free(gpointer p) { Kid *k = p; g_free(k->n); g_ptr_array_unref(k->p); g_free(k); }
static void node_free(gpointer p) { Node *n = p; g_ptr_array_unref(n->p); if (n->l) g_ptr_array_unref(n->l); g_free(n); }
static GPtrArray *SI; static void si_free(gpointer p) { SItem *s = p; g_free(s->t); g_free(s->nk); if (s->p) g_ptr_array_unref(s->p); g_free(s); }
static const char *SEC;
static SItem *si(int k, const char *icon, char *t, Path *p) { SItem *s = g_new0(SItem, 1); s->k = k; s->icon = icon; s->t = t; s->p = p; s->sec = SEC; g_ptr_array_add(SI, s); return s; }
static void sec(const char *t) { SEC = t; si(S_SEC, "", g_utf8_strup(rui_tr(t), -1), NULL)->tw = g_hash_table_contains(SHUT, t) ? 1 : 2; }
static void kids_add(SItem *s)
{
	Node *n = g_hash_table_lookup(NODES, s->nk); if (!s->tw || !n || !n->open) return; s->tw = 2; if (!n->l) { if (n->busy == 2) si(S_NOTE, "", g_strdup(rui_tr("Reading…")), NULL)->deep = s->deep + 1; return; }
	for (guint i = 0; i < n->l->len && i < (guint)XS_MAX[0]; i++) { Kid *k = g_ptr_array_index(n->l, i); SItem *c = si(S_GO, "📁", g_strdup(k->n), path_dup(k->p)); c->deep = s->deep + 1; c->nk = g_strconcat(s->nk, "/", PN(k->p, k->p->len - 1), NULL);   /* (its own name: two may be shown alike) */ char *w = path_join(k->p, "\\"); int d = GPOINTER_TO_INT(g_hash_table_lookup(HASD, w)); g_free(w); c->tw = d ? d == 2 : k->dirs; kids_add(c); }
	if (n->l->len > XS_MAX[0]) { char *a = thou_in((int)(n->l->len - XS_MAX[0])); si(S_MORE, "", words("{n} more…", "n", a, NULL), path_dup(s->p))->deep = s->deep + 1; g_free(a); }
}
/* a place that is a folder: with its ▸ and what is open under it. NULL: it is not there, so it has no row */
static SItem *place_add(const char *icon, char *t, Path *p, int must)
{
	char *w = path_join(p, "\\"); int d = GPOINTER_TO_INT(g_hash_table_lookup(HASD, w)); if (d == 3 && !must) { g_free(w); g_free(t); g_ptr_array_unref(p); return NULL; }
	SItem *s = si(S_GO, icon, t, p); s->tw = d == 2; s->nk = g_strconcat(SEC, "|", w, NULL); g_free(w); kids_add(s); return s;
}
static void side_make(void)
{
	g_ptr_array_set_size(SI, 0); g_array_set_size(HITS, 0); sec("Home"); place_add("🏠", shown(ME), path_home(NULL), 1);
	for (guint i = 0; i < G_N_ELEMENTS(HOMES); i++) place_add(HOMES[i].icon, g_strdup(rui_tr(HOMES[i].name)), path_home(HOMES[i].k), 0);
	si(S_GO, "🕘", g_strdup(rui_tr("Recent")), path_recent());
	sec("Favourites"); if (!FAVS->len) si(S_NOTE, "", g_strdup(rui_tr("Drag a folder here")), NULL);
	for (guint i = 0; i < FAVS->len; i++) { Fav *f = g_ptr_array_index(FAVS, i); char *n = shown(p_name(f->p)); const char *ic = "⭐"; if (f->ok && f->dir) { SItem *a = place_add(ic, n, path_dup(f->p), 1); a->fav = 1; continue; }
		if (f->ok) { Folder tmp = { .str = g_string_chunk_new(64) }; Ent e = { .v = n }; ent_kind(&tmp, &e, ""); ic = e.icon; g_string_chunk_free(tmp.str); }
		si(f->ok ? S_FILE : S_GONE, ic, n, path_dup(f->p))->fav = 1; }
	sec("This computer"); if (OLDC) si(S_GO, "💽", g_strdup(rui_tr("Rudolf OS (C:)")), path_of("C:")); place_add("📦", g_strdup(rui_tr("Programs")), path_canon(path_of("C:\\PROGRAMS")), 1);
	for (int in = 1; in >= 0; in--) { if (!in) { si(S_OFF, "🗑️", g_strdup(rui_tr("Trash")), NULL); sec("Drives"); }
		for (guint i = 0; i < DISKS->len; i++) { Drive *d = g_ptr_array_index(DISKS, i); if (d->inside == in) { SItem *s = si(S_DRIVE, d->removable ? "🔌" : "💽", g_strdup(d->label), NULL); s->arg = d->dev; s->eject = d->removable && d->mount; } }
		if (!in) si(S_OFF, "🎮", g_strdup(rui_tr("Games (Emu library)")), NULL); }
	sec("Network"); si(S_OFF, "🌐", g_strdup(rui_tr("Network")), NULL);
	for (guint i = 0; i < SI->len; ) { SItem *s = g_ptr_array_index(SI, i); if (s->k != S_SEC && g_hash_table_contains(SHUT, s->sec)) g_ptr_array_remove_index(SI, i); else i++; }
}
/* what is under a folder, read on a thread: its folders by name, and whether each has some of its own (as many as 120 ms allow; not known: its ▸ is there) */
typedef struct { const char *rel; size_t rl; Path *at; int top; GPtrArray *l; int n; } Dirs;
static void dirs_item(const char *p, int d, double s, double m, void *x)
{
	(void)s; (void)m; Dirs *k = x; const char *n = own_name(p, k->rel, k->rl); if (!d || !n || hid(n) || alias(k->top, n)) return; k->n++; if (!k->l) return;
	const char *key = k->top ? top_page(n) : n; Kid *c = g_new0(Kid, 1); c->n = shown(OLDC ? key : n); c->p = path_dup(k->at); g_ptr_array_add(c->p, g_strdup(key)); c->dirs = 1; g_ptr_array_add(k->l, c);
}
static int has_dirs(Path *p)   /* (HASD's words. One the page reads only when it is opened, and the home itself: some, without asking) */
{
	if (is_disk(p)) return 2; int kind; char *r = path_rel(p, &kind); if (!r) return 3; if (!*r || lazy_rel(r)) { g_free(r); return 2; }
	Dirs k = { r, strlen(r), p, 0, NULL, 0 }; int more, code; char *t; int ok = list_read(r, 0, dirs_item, &k, &more, &code, &t); g_free(t); g_free(r); return ok ? k.n || HIDDEN ? 2 : 1 : code == 404 ? 3 : 1;
}
static int kid_cmp(gconstpointer a, gconstpointer b) { const Kid *x = *(Kid *const *)a, *y = *(Kid *const *)b; char *p = g_utf8_strdown(x->n, -1), *q = g_utf8_strdown(y->n, -1); int c = ucmp(p, q); g_free(p); g_free(q); return c ? c : ucmp(x->n, y->n); }
static void dirs_disk(const LItem *i, void *x)   /* (in a place on the disk, or, K->top: the hidden ones of a folder of the home) */
{
	Dirs *k = x; if (!i->d || i->bad || !plain_name(i->n) || (k->top && *i->n != '.')) return; Kid *c = g_new0(Kid, 1); c->n = shown(i->n); c->dirs = 1;
	if (k->top) { char *at = g_strconcat(k->rel, "/", i->n, NULL); c->p = disk_new(1, k->at, at, i->n); g_free(at); } else { c->p = path_dup(k->at); g_ptr_array_add(c->p, g_strdup(i->n)); } g_ptr_array_add(k->l, c);
}
static GPtrArray *dirs_read(Path *p, char **err)
{
	if (is_disk(p)) { char *at = disk_at(p); LLast la; Dirs k = { at, 0, p, 0, g_ptr_array_new_with_free_func(kid_free), 0 }; if (!disk_list(at, dirs_disk, &k, &la, err)) { g_ptr_array_unref(k.l); k.l = NULL; } else g_ptr_array_sort(k.l, kid_cmp); g_free(at); return k.l; }
	int kind, more, code; char *t = NULL, *r = path_rel(p, &kind); *err = NULL; if (!r) { *err = g_strdup(""); return NULL; } GPtrArray *l = g_ptr_array_new_with_free_func(kid_free); Dirs k = { r, strlen(r), p, kind == P_HOME && !*r, l, 0 };
	if (!list_read(r, 0, dirs_item, &k, &more, &code, &t)) { *err = err_of(code, t); g_ptr_array_unref(l); l = NULL; } else { if (HIDDEN && kind != P_USERS) { char *at = home_disk(r), *no; LLast la; Dirs h = { at, 0, p, 1, l, 0 }; if (!disk_list(at, dirs_disk, &h, &la, &no)) g_free(no); g_free(at); } g_ptr_array_sort(l, kid_cmp); }
	g_free(t); g_free(r); return l;
}
typedef struct { char *nk; guint gen; Path *p; GPtrArray *l; char *err; } NJob; static guint NGEN;
static gboolean node_done(gpointer d)
{
	NJob *j = d; Node *n = g_hash_table_lookup(NODES, j->nk);
	if (n && n->gen == j->gen && n->open) { char *nm = shown(p_name(j->p)); n->busy = 0;
		if (!j->l) { if (!n->l) { n->open = 0; char *w = words("“{a}” could not be read.", "a", nm, NULL); say(1, "%s%s%s", w, *j->err ? " " : "", j->err); g_free(w); } }
		else if (!j->l->len) { if (!n->l) { char *w = words("There are no folders in “{a}”.", "a", nm, NULL); say(0, "%s", w); g_free(w); } n->open = 0; if (n->l) { g_ptr_array_unref(n->l); n->l = NULL; } g_hash_table_insert(HASD, path_join(j->p, "\\"), GINT_TO_POINTER(1)); }
		else { if (n->l) g_ptr_array_unref(n->l); n->l = j->l; j->l = NULL; }
		g_free(nm); side_make(); redraw(); }
	if (j->l) g_ptr_array_unref(j->l); g_free(j->err); g_free(j->nk); g_ptr_array_unref(j->p); g_free(j); return G_SOURCE_REMOVE;
}
static gpointer node_run(gpointer d)
{
	NJob *j = d; j->l = dirs_read(j->p, &j->err); gint64 t0 = g_get_monotonic_time();
	for (guint i = 0; j->l && i < j->l->len && i < (guint)XS_MAX[0] && g_get_monotonic_time() - t0 < 120000; i++) { Kid *k = g_ptr_array_index(j->l, i); k->dirs = has_dirs(k->p) == 2; }
	g_idle_add(node_done, j); return NULL;
}
static gboolean node_slow(gpointer g) { GHashTableIter it; gpointer v; g_hash_table_iter_init(&it, NODES); while (g_hash_table_iter_next(&it, NULL, &v)) { Node *n = v; if (n->gen == GPOINTER_TO_UINT(g) && n->busy == 1) { n->busy = 2; side_make(); redraw(); } } return G_SOURCE_REMOVE; }
static void node_read(const char *nk, Node *n) { NJob *j = g_new0(NJob, 1); j->nk = g_strdup(nk); j->p = path_dup(n->p); n->gen = j->gen = ++NGEN; n->busy = 1; g_timeout_add(300, node_slow, GUINT_TO_POINTER(n->gen)); g_thread_unref(g_thread_new("under", node_run, j)); }
static void node_turn(SItem *s)   /* (its ▸ pressed) */
{
	Node *n = g_hash_table_lookup(NODES, s->nk); if (n && n->open) n->open = 0; else { if (!n) { n = g_new0(Node, 1); n->p = path_dup(s->p); g_hash_table_insert(NODES, g_strdup(s->nk), n); } n->open = 1; node_read(s->nk, n); }
	side_make(); redraw();
}
static void nodes_again(void) { GHashTableIter it; gpointer k, v; g_hash_table_iter_init(&it, NODES); while (g_hash_table_iter_next(&it, &k, &v)) if (((Node *)v)->open) node_read(k, v); }   /* (F5) */
static guint SIDEG, TURNS;   /* (the newest reading of the sidebar; how often a section was folded or opened) */
static void sec_turn(const char *t)   /* (a heading pressed: folded, or not any more; kept where the page keeps it) */
{
	TURNS++; if (!g_hash_table_remove(SHUT, t)) g_hash_table_add(SHUT, g_strdup(t)); int got; RuiJ *o = ls_read("bd95xside", &got), *l = rui_jprop(o, "x"); if (!got) { side_make(); redraw(); return; }
	GHashTable *all = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); for (int i = 0; i < rui_jlen(l); i++) { const char *x = rui_jsval(rui_jat(l, i)); if (x && strcmp(x, t)) g_hash_table_add(all, g_strdup(x)); } rui_jfree(o); if (g_hash_table_contains(SHUT, t)) g_hash_table_add(all, g_strdup(t)); g_hash_table_unref(SHUT); SHUT = all;
	GString *v = g_string_new("["); GHashTableIter it; gpointer k; g_hash_table_iter_init(&it, SHUT); while (g_hash_table_iter_next(&it, &k, NULL)) { if (v->len > 1) g_string_append_c(v, ','); jesc(v, k); } g_string_append_c(v, ']');
	int c = ls_put("bd95xside", v->str); note("section %s %s kept %d", t, g_hash_table_contains(SHUT, t) ? "folded" : "open", c); g_string_free(v, TRUE); side_make(); redraw();
}
static double si_h(SItem *s) { if (!s->lh) s->lh = line_box(s->t, s->k == S_SEC ? N.sh_fs[0] : s->k == S_NOTE ? XS_N[4] : N.si_fs[0], 400); return s->lh + (s->k == S_SEC ? Z(XS_SH[1] + XS_SH[3] + XS_SH[5]) : s->k == S_NOTE ? Z(XS_N[1] + XS_N[3]) : Z(N.si_pad[0] + N.si_pad[2])); }
static double side_h(void) { double h = Z(N.side_pad[0] + N.side_pad[2]); for (guint i = 0; i < SI->len; i++) h += si_h(g_ptr_array_index(SI, i)); return h; }
/* the ▸ (a corner of two lines, turned: the page's ::before), its middle at X Y */
static void tw_draw(cairo_t *cr, double x, double y, int open, double size)
{
	double w = size / 2, b = fmax(1, floor(XS_TW[1] * RUI.z)) / RUI.z; cairo_save(cr);   /* (a border is whole pixels of the screen, rounded down, as Chromium's) */ cairo_translate(cr, x, y); cairo_scale(cr, RUI.z, RUI.z); if (open) { cairo_translate(cr, 0, -1); cairo_rotate(cr, M_PI / 4); } else { cairo_translate(cr, -1, 0); cairo_rotate(cr, -M_PI / 4); }
	cairo_rectangle(cr, w - b, -w, b, 2 * w); cairo_rectangle(cr, -w, w - b, 2 * w - b, b); cairo_fill(cr); cairo_restore(cr);
}
static char *si_key(const SItem *s)   /* (which row it is, whatever is above it: what the keyboard is at is known by it) */
{
	if (s->k == S_SEC) return g_strconcat("#", s->sec, NULL); if (s->nk) return g_strdup(s->nk); char *w = s->p ? path_join(s->p, "\\") : g_strdup(s->t), *k = g_strdup_printf("%s|%d|%s", s->sec, s->k, w); g_free(w); return k;
}
static int si_at(void) { for (guint i = 0; SFK && i < SI->len; i++) { SItem *s = g_ptr_array_index(SI, i); if (s->k == S_NOTE) continue; char *k = si_key(s); int y = !strcmp(k, SFK); g_free(k); if (y) return i; } return -1; }
static double SIDE_H, SIDE_V, SIDE_Y;   /* (all of it, what is seen, its top) */
static void side_draw(cairo_t *cr, double x, double y, double H)
{
	double w = Z(N.side_w[0]), b = B(); SIDE_H = side_h(); SIDE_V = H; SIDE_Y = y; int bar = SIDE_H > H + .5; SSY = fmax(0, fmin(SSY, SIDE_H - H)); double iw = w - (bar ? SBW : 0);
	setc(cr, LK->side_bg, 1); box(cr, x, y, w, H); setc(cr, LK->side_bd, 1); cairo_rectangle(cr, round(x + w + b) - b, round(y), b, round(y + H) - round(y)); cairo_fill(cr);
	cairo_save(cr); cairo_rectangle(cr, x, y, w, H); cairo_clip(cr); double cy = y - round(SSY) + Z(N.side_pad[0]), th = lh(N.si_fs[0], 400); const int foc = FOC == FO_SIDE ? si_at() : -1;
	for (guint i = 0; i < SI->len; i++) { SItem *s = g_ptr_array_index(SI, i);
		if (s->k == S_SEC) { double hx = x + Z(XS_SH[2]), hy = cy + Z(XS_SH[1]), hw = iw - 2 * Z(XS_SH[2]), hh = si_h(s) - Z(XS_SH[1]); cy += Z(XS_SH[1]) + hh; if (hy + hh <= y || hy >= y + H) continue;
			if (HK == H_SEC && HI == (int)i) { cairo_set_source_rgba(cr, 0, 0, 0, 13 / 255.0); rr(cr, round(hx), round(hy), round(hx + hw) - round(hx), round(hy + hh) - round(hy), Z(N.si_r[0])); cairo_fill(cr); }
			setc(cr, LK->sh_fg, 1); tw_draw(cr, hx + Z(XS_SH[6] + XS_TW[0] / 2), hy + hh / 2, s->tw == 2, XS_TW[0]); Line n = line_ls(s->t, N.sh_fs[0], 400, N.sh_ls[0]); double at = Z(XS_SH[6] + XS_TW[0] + XS_SH[0]); setc(cr, LK->sh_fg, 1); put(cr, &n, hx + at, hy + Z(XS_SH[3]), hw - at - Z(XS_SH[4]), 0); if (foc == (int)i) ring(cr, hx, hy, hw, hh, Z(N.si_r[0]) - B(), "ac");
			double top = fmax(hy, y); hit(H_SEC, i, hx, top, hw, fmin(hy + hh, y + H) - top, 0); continue; }
		const double xd = s->deep ? Z(fmin(XS_PAD[0], s->deep) * XS_PAD[1]) : 0, sp = Z(XS_SP[0]);
		if (s->k == S_NOTE) { double h = si_h(s); if (cy + h > y && cy < y + H) { setc(cr, LK->sh_fg, 1); text(cr, s->t, x + Z(XS_N[0]) + xd + sp, cy + Z(XS_N[1]), XS_N[4], 400, iw - Z(2 * XS_N[0] + XS_N[2]) - xd - sp, 0); } cy += h; continue; }
		double ih = si_h(s), ix = x + Z(N.si_m[3]), ww = iw - Z(N.si_m[1] + N.si_m[3]);
		if (cy + ih > y && cy < y + H) { int on = s->k == S_GO && F && path_eq(s->p, F->path), hot = (HK == H_SIDE || HK == H_TW) && HI == (int)i && s->k != S_OFF; double a = s->k == S_OFF || s->k == S_GONE ? .5 : 1;
			if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, a); double y0 = round(cy); rr(cr, round(ix), y0, round(ix + ww) - round(ix), round(cy + ih) - y0, Z(N.si_r[0])); cairo_fill(cr); }
			Line ic = line(s->icon, N.si_fs[0], 400), n = line(s->t, N.si_fs[0], 400); double tx = ix + xd + sp, av = ww - Z(N.si_pad[1] + N.si_gap[0]) - xd - sp - (s->eject ? Z(24) : 0), iwd = Z(N.si_i[0]); if (s->k == S_MORE) { iwd = -Z(N.si_gap[0]); av += Z(N.si_gap[0]); } else if (iwd + n.w > av) iwd = fmax(ic.w, iwd * av / (iwd + n.w));
			if (a < 1) cairo_push_group(cr); rui_color(cr, on ? "acfg" : "fg", 1); if (s->k == S_MORE) g_object_unref(ic.l); else put(cr, &ic, tx, cy + (ih - th) / 2, iwd, ic.w <= iwd ? 2 : 0); rui_color(cr, on ? "acfg" : "fg", 1); put(cr, &n, tx + iwd + Z(N.si_gap[0]), cy + Z(N.si_pad[0]), av - iwd, 0); if (a < 1) faded(cr, a); if (foc == (int)i) ring(cr, ix, cy, ww, ih, Z(N.si_r[0]) - B(), on ? "acfg" : "ac");
			double top = fmax(cy, y); hit(H_SIDE, i, ix, top, ww, fmin(cy + ih, y + H) - top, s->k == S_OFF);
			if (s->tw) { rui_color(cr, on ? "acfg" : "fg", HK == H_TW && HI == (int)i ? 1 : XS_TWO[0]); tw_draw(cr, ix + xd + sp / 2, cy + ih / 2, s->tw == 2, XS_TW[0]); hit(H_TW, i, ix + xd, top, sp, fmin(cy + ih, y + H) - top, 0); } }
		cy += ih; }
	cairo_restore(cr); if (bar) { sbar(cr, x + iw, y, H, H, SIDE_H, SSY); hit(H_SSBAR, 0, x + iw, y, SBW, H, 0); }
}

/* ---- the folder's rows: the details' table (its columns as wide as Chromium lays them out) and the icons' grid */
static int DRAG, DC_I;   /* (what is held: 1 the folder's scroll bar, 2 the sidebar's, 3 the icons' size, 4 a column's edge (DC_I), 5 the scroll bar below) */
static int ICO = 100;   /* (1.6.5 Part 18, item 6 b, xsize165.js: the icons' size, percent, the account's bd95xico) */
static double g_col(void) { return ICO == 100 ? N.g_min[0] : fmax(80, 62 + .3 * ICO); }
static double g_wid(void) { return ICO == 100 ? N.gi_w[0] : round(fmax(80, 62 + .3 * ICO)) - 8; }
static double g_pic(void) { return ICO == 100 ? N.gb_fs[0] : round(.3 * ICO); }
typedef struct { int i, n, g; } GLine;   /* a row of icons: its first and how many (the shortcuts, then the files); or the heading of group g (-1: none) */
/* (what the pointer could press is forgotten until it is drawn again, so a press between a folder's coming and its drawing never lands on
   what has moved, or on a row that is no longer there) */
static void view_reset(void) { COLS_OK = 0; if (RX) g_array_set_size(RX, 0); if (GY) g_array_set_size(GY, 0); if (GLN) g_array_set_size(GLN, 0); if (HITS) g_array_set_size(HITS, 0); }
static char *fmt_b(double b) { if (b < 0) return g_strdup(""); if (b < 1024) return g_strdup_printf("%.0f B", b); if (b < 1048576) return g_strdup_printf("%.1f KB", b / 1024); return b < 1073741824 ? g_strdup_printf("%.2f MB", b / 1048576) : g_strdup_printf("%.1f GB", b / 1073741824); }
static char *cell(Ent *e, int c)
{
	if (c == 0) return g_strdup_printf("%s %s%s", e->icon, e->v, e->mark ? e->mark : ""); if (e->bad && c != 2) return g_strdup(""); if (c == 2) return g_strdup(e->type); if (c == 3) return e->d ? e->kids < 0 ? g_strdup("") : g_strdup_printf("%d item(s)", e->kids) : fmt_b(e->s);
	if (e->m <= 0) return g_strdup(""); time_t t = (time_t)floor(e->m / 1000); struct tm tm; if (!localtime_r(&t, &tm)) return g_strdup(""); return g_strdup_printf("%d/%d/%d", tm.tm_mon + 1, tm.tm_mday, tm.tm_year + 1900);   /* (toLocaleDateString, the desktop's English) */
}
/* a name in Recent: with its folder after it in small, faint writing (the page's <small>: CSS's "smaller", 60 %) */
static Line name_line(Ent *e)
{
	char *t = cell(e, 0); if (!e->sub) { Line n = line(t, N.tb_fs[0], 400); g_free(t); return n; }
	guint from = strlen(t); char *all = g_strdup_printf("%s %s", t, e->sub); g_free(t); Line n = line(all, N.tb_fs[0], 400); g_free(all);
	PangoAttrList *al = pango_attr_list_new(); PangoAttribute *sz = pango_attr_size_new_absolute(Z(N.tb_fs[0] / 1.2) * PANGO_SCALE), *op = pango_attr_foreground_alpha_new(lround(.6 * 65535)); sz->start_index = op->start_index = from; pango_attr_list_insert(al, sz); pango_attr_list_insert(al, op); pango_layout_set_attributes(n.l, al); pango_attr_list_unref(al);
	int w, h; pango_layout_get_size(n.l, &w, &h); n.w = w / (double)PANGO_SCALE; return n;
}
/* a shortcut's picture PX px square (an account with Emoji for its icons has none: its emoji is written), kept at that size */
static void lnk_pic(cairo_t *cr, Lnk *l, double x, double y, double size)
{
	int px = MAX(1, (int)lround(size)); if (!l->im || l->px != px) { if (l->im) cairo_surface_destroy(l->im); l->im = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, px, px); l->px = px; cairo_t *c = cairo_create(l->im); double w = gdk_pixbuf_get_width(l->pix), h = gdk_pixbuf_get_height(l->pix), k = px / fmax(w, h);
		cairo_translate(c, (px - w * k) / 2, (px - h * k) / 2); cairo_scale(c, k, k); gdk_cairo_set_source_pixbuf(c, l->pix, 0, 0); cairo_pattern_set_filter(cairo_get_source(c), CAIRO_FILTER_GOOD); cairo_paint(c); cairo_destroy(c); }
	cairo_set_source_surface(cr, l->im, round(x), round(y)); cairo_paint(cr);
}
static double xheight(double px) { static double was, h; if (was != Z(px)) { was = Z(px); PangoLayout *l = layout("x", px, 400, 0); PangoRectangle ink; pango_layout_get_extents(l, &ink, NULL); h = ink.height / (double)PANGO_SCALE; g_object_unref(l); } return h; }
/* a shortcut's line in the details: its picture's box, 18 px with its middle half an x above the line's foot (vertical-align: middle), and its name in
   italics after a space. a, d: how far the line reaches above and below that foot */
static void lnk_ad(double *a, double *d, double *top) { base_ad(N.tb_fs[0], 400, a, d); *top = xheight(N.tb_fs[0]) / 2 + Z(N.lb_w[0]) / 2; *a = fmax(*a, *top); *d = fmax(*d, Z(N.lb_w[0]) - *top); }
static Line lnk_name(Lnk *l) { char *t = g_strconcat(" ", l->e.v, NULL); Line n = { layout(t, N.tb_fs[0], 400, 1), 0, 0, 0 }; g_free(t); int w, h; pango_layout_get_size(n.l, &w, &h); n.w = w / (double)PANGO_SCALE; base_ad(N.tb_fs[0], 400, &n.a, &n.d); return n; }
static int no_col(int c) { return c == 2 && F && is_disk(F->path); }   /* (a place on the disk: Name, Modified and Size) */
static char *head(int c) { static const char *const T[4] = { "Name", "Modified", "Type", "Size" }; return g_strdup_printf("%s%s", T[c], SK == c && !(F && is_disk(F->path)) ? SD > 0 ? " ▴" : " ▾" : ""); }
/* ---- a name typed in its row: a text box as the page's (its width is the cell's less 8 px; how wide it asks the column to be is the browser's own rule for a box of 20 letters: 19 average ones and
   the widest there can be), drawn here, with the window's own box (NM) over it */
static double nm_h(void) { return 2 * B() + Z(N.in_pad[0] + N.in_pad[2]) + lh(FFS, 400); }
static int be16(hb_face_t *f, hb_tag_t t, guint at, int *v) { hb_blob_t *b = hb_face_reference_table(f, t); guint n; const guint8 *d = (const guint8 *)hb_blob_get_data(b, &n); const int y = d && n >= at + 2; if (y) *v = (gint16)(d[at] << 8 | d[at + 1]); hb_blob_destroy(b); return y; }
static double nm_wide(void)
{
	Line l = line("x", FFS, 400); GSList *r = pango_layout_get_line_readonly(l.l, 0)->runs; double w = 20 * l.w; if (r) { hb_face_t *f = hb_font_get_face(pango_font_get_hb_font(((PangoGlyphItem *)r->data)->item->analysis.font)); int a = 0, x0 = 0, x1 = 0; const double k = Z(FFS) / hb_face_get_upem(f); if (be16(f, HB_TAG('O', 'S', '/', '2'), 2, &a) && be16(f, HB_TAG('h', 'e', 'a', 'd'), 36, &x0) && be16(f, HB_TAG('h', 'e', 'a', 'd'), 40, &x1)) w = 19 * round(a * k) + round((x1 - x0) * k); }
	g_object_unref(l.l); return w + 2 * B() + Z(N.in_pad[1] + N.in_pad[3]);
}
static gboolean ad_place(gpointer d);
static void nm_draw(cairo_t *cr, double x, double y, double w, double top, double foot)   /* (one that is not seen whole is not over the list either: a window of its own is cut by nothing) */
{
	const double h = nm_h(), b = B(); framed(cr, x, y, w, h, Z(N.btn_r[0]), LK->sel_bg, LK->sel_bd, 1); ring_out(cr, x, y, w, h, Z(N.btn_r[0])); if (round(y) < floor(top) || round(y + h) > ceil(foot)) return;
	const GdkRectangle q = { (int)round(x + b + Z(N.in_pad[3])), (int)round(y), (int)MAX(1, round(w - 2 * b - Z(N.in_pad[1] + N.in_pad[3]))), (int)(round(y + h) - round(y)) }; NM_SEEN = 1; if (memcmp(&q, &NM_R, sizeof q)) { NM_R = q; g_idle_add(ad_place, NULL); }
}
static void cols(double w)
{
	double m[4], sum = 0, pad = Z(N.td_pad[1] + N.td_pad[3]); if (XCON) { WIDE = 0; for (int c = 0; c < 4; c++) WIDE += COLW[c] = no_col(c) ? 0 : Z(XC[c] ? XC[c] : XLC_DEF[c]); COLS_OK = 1; return; }
	for (int c = 0; c < 4; c++) { if (no_col(c)) { m[c] = 0; continue; } char *h = head(c); m[c] = tw(h, N.tb_fs[0], (int)N.th_w[0]); g_free(h);
		double best[4] = { 0 }; Ent *who[4] = { NULL }; const char *seen = NULL;   /* (the few that may be the widest laid out; the rest only counted) */
		if (c == 0 && NM_ON && NM_P == PP->ID) m[c] = fmax(m[c], nm_wide());
		for (int i = 0; i < RN; i++) { Ent *e = RE(i); if (c == 0 && naming(e)) continue; if (c == 2) { if (e->type == seen) continue; seen = e->type; } char *t = c == 2 || c == 0 ? NULL : cell(e, c); double x = fastw(t ? t : c == 2 ? e->type : e->v, N.tb_fs[0]) + (c == 0 && e->sub ? fastw(e->sub, N.tb_fs[0] / 1.2) : 0) + (c == 0 && e->mark ? fastw(e->mark, N.tb_fs[0]) : 0); g_free(t);
			int k = 3; if (x <= best[3]) continue; while (k > 0 && x > best[k - 1]) { best[k] = best[k - 1]; who[k] = who[k - 1]; k--; } best[k] = x; who[k] = e; }
		for (int k = 0; k < 4; k++) if (who[k]) { double x; if (c == 0) { Line n = name_line(who[k]); x = n.w; g_object_unref(n.l); } else { char *t = cell(who[k], c); x = tw(t, N.tb_fs[0], 400); g_free(t); } m[c] = fmax(m[c], fmin(x, Z(N.td_max[0]))); }
		if (c == 0) for (int i = 0; i < nlnk(); i++) { Line n = lnk_name(LN(i)); m[c] = fmax(m[c], fmin(Z(N.lb_w[0]) + n.w, Z(N.td_max[0]))); g_object_unref(n.l); } else if (c == 2 && nlnk()) m[c] = fmax(m[c], tw("Shortcut", N.tb_fs[0], 400));
		m[c] += pad; sum += m[c]; }
	double x = 0; for (int c = 0; c < 4; c++) { COLW[c] = w > sum ? m[c] * w / sum : m[c]; x += COLW[c]; }
	WIDE = x; COLS_OK = 1;
}
/* a group's heading (xgroup165.js): its corner, its name, how many are in it, a line to the end; X Y W its whole row */
static void grp_draw(cairo_t *cr, double x, double y, double w, int i, double top, double foot)
{
	Grp *g = g_ptr_array_index(GL, i); double cx = x + Z(XG_H[2]), my = y + Z(XG_H[1] + XG_H[6] / 2), end = x + w - Z(XG_H[2]); if (y + GHH <= top || y >= foot) return;
	rui_color(cr, "fg", 1); tw_draw(cr, cx + Z(XG_TW[2] + XG_TW[0] / 2), my, !g->shut, XG_TW[0]); cx += Z(XG_TW[2] + XG_TW[0] + XG_TW[1] + XG_H[0]);
	char *v = shown(g->name), *c = thou(g->n); Line n = line(v, XG_H[4], (int)XG_H[5]), k = line(c, XG_H[4], 400); g_free(v); g_free(c); plain_box(&n, XG_H[4], (int)XG_H[5]); double kw = k.w, room = fmax(0, end - cx - kw - Z(2 * XG_H[0] + XG_LN[0])), nw = fmin(n.w, room);
	rui_color(cr, "fg", 1); put(cr, &n, cx, my - (n.a + n.d) / 2, nw, 0); cx += nw + Z(XG_H[0]); rui_color(cr, "fg", XG_C[0]); put(cr, &k, cx, my - (k.a + k.d) / 2, 0, 0); cx += kw + Z(XG_H[0] + XG_LN[0]);
	if (end > cx) { double b = B(); setc(cr, LK->stat_bd, 1); cairo_rectangle(cr, round(cx), round(my - b / 2), round(end) - round(cx), b); cairo_fill(cr); }
	if (FOC == FO_HEAD && is_act() && GFOC && !strcmp(GFOC, g->id)) ring(cr, x, y, w, GHH, Z(4) - B(), "ac"); double t = fmax(y, top); hit(H_GRP, i, x, t, w, fmin(y + GHH, foot) - t, 0);
}
/* the row the keys are at, when it is not the one chosen: a dotted frame (.xcur) */
static double fade_of(const Ent *e, int on) { return e->hid || e->far == FAR_HID ? XH_DIM[on ? 1 : 0] : e->bad ? .6 : 1; }   /* (a hidden one is dimmed; in a place on the disk, what cannot be opened) */
static int framed_at(const Ent *e) { return FOC == FO_LIST && is_act() && CURV && CURV == SELV && CUR && !strcmp(CUR, e->n); }
static void frame(cairo_t *cr, double x, double y, double w, double h)
{
	double b = floor(XCUR[0] * RUI.z), x0 = round(x), y0 = round(y), x1 = round(x + w), y1 = round(y + h); cairo_save(cr); cairo_set_line_cap(cr, CAIRO_LINE_CAP_BUTT); cairo_set_line_width(cr, b); cairo_set_dash(cr, (double[]){ b, b }, 2, 0); rui_color(cr, "fg", 1);
	cairo_move_to(cr, x0, y0 + b / 2); cairo_line_to(cr, x1, y0 + b / 2); cairo_move_to(cr, x0, y1 - b / 2); cairo_line_to(cr, x1, y1 - b / 2); cairo_move_to(cr, x0 + b / 2, y0); cairo_line_to(cr, x0 + b / 2, y1); cairo_move_to(cr, x1 - b / 2, y0); cairo_line_to(cr, x1 - b / 2, y1); cairo_stroke(cr); cairo_restore(cr);
}
/* ---- above the list, scrolled with it: a place on the disk's buttons (files25.js drawRemote: those that are there where it can only be looked at) and what a hidden
   folder is; that the hidden files could not be listed, or that a folder is too large to be shown whole (.xpart). Drawn at X Y, W wide, when CR; how tall it is */
static double said_draw(cairo_t *cr, const char *t, double x, double y, double w)
{
	PangoLayout *l = layout(t, XP_PART[2], 400, 0); pango_layout_set_width(l, floor((w - 2 * Z(XP_PART[1])) * PANGO_SCALE)); pango_layout_set_wrap(l, PANGO_WRAP_WORD_CHAR); PangoAttrList *al = pango_attr_list_new(); pango_attr_list_insert(al, pango_attr_insert_hyphens_new(FALSE)); pango_layout_set_attributes(l, al); pango_attr_list_unref(al);
	double h = Z(XP_PART[0]); const int n = pango_layout_get_line_count(l); for (int i = 0; i < n; i++) { PangoLayoutLine *q = pango_layout_get_line_readonly(l, i); double a, d; base_ad(XP_PART[2], 400, &a, &d); line_ad(q, &a, &d); if (cr) { rui_color(cr, "fg", 1); cairo_move_to(cr, x + Z(XP_PART[1]), round(y + h + a)); pango_cairo_show_layout_line(cr, q); } h += a + d; }
	h += Z(XP_PART[0]); if (cr) { cairo_set_source_rgba(cr, 0, 0, 0, 1 / 15.0); box(cr, x, y + h, w, B()); } g_object_unref(l); return h + B();
}
/* what a search found so far, and its button (.xsrch): the words wrap beside it */
static char *found_said(void); static const char *found_btn(void);
static double found_draw(cairo_t *cr, double x, double y, double w)
{
	char *t = found_said(); const char *bt = found_btn(); const double px = XSR[3], pad = Z(XSR[1]); double bw = 0, bh = 0; if (bt) { Line n = line(bt, px, 400); bw = 2 * B() + Z(N.btn_pad[1] + N.btn_pad[3]) + n.w; bh = 2 * B() + Z(N.btn_pad[0] + N.btn_pad[2]) + n.a + n.d; g_object_unref(n.l); }
	const double tw0 = fmax(1, w - 2 * Z(XSR[2]) - (bt ? bw + Z(XSR[0]) : 0)); PangoLayout *l = layout(t, px, 400, 0); pango_layout_set_width(l, floor(tw0 * PANGO_SCALE)); pango_layout_set_wrap(l, PANGO_WRAP_WORD_CHAR);
	const int n = pango_layout_get_line_count(l); double th = 0; for (int k = cr ? 0 : 1; k < 2; k++) { double at = y + pad + (fmax(th, bh) - th) / 2, h = 0; for (int i = 0; i < n; i++) { PangoLayoutLine *q = pango_layout_get_line_readonly(l, i); double a, d; base_ad(px, 400, &a, &d); line_ad(q, &a, &d); if (cr && k) { rui_color(cr, "fg", 1); cairo_move_to(cr, x + Z(XSR[2]), round(at + h + a)); pango_cairo_show_layout_line(cr, q); } h += a + d; } th = h; }   /* (measured, then written) */
	const double h = 2 * pad + fmax(th, bh); if (cr) { cairo_set_source_rgba(cr, 0, 0, 0, 1 / 15.0); box(cr, x, y + h, w, B());
		if (bt) { const double bx = x + w - Z(XSR[2]) - bw, by = y + pad + (fmax(th, bh) - bh) / 2, top = fmax(by, PY), foot = fmin(by + bh, PY + PH); framed(cr, bx, by, bw, bh, Z(N.btn_r[0]), HK == H_SRCH ? LK->btn_hov : LK->btn_bg, LK->btn_bd, 1); rui_color(cr, "fg", 1); text(cr, bt, bx + B() + Z(N.btn_pad[3]), round(by) + B() + Z(N.btn_pad[0]), px, 400, 0, 0); if (foot > top) hit(H_SRCH, 0, bx, top, bw, foot - top, 0); } }
	g_object_unref(l); g_free(t); return h + B();
}
static double top_draw(cairo_t *cr, double x, double y, double w)
{
	double h = 0; if (!F) return 0;
	if (is_disk(F->path)) { if (F->err) return 0; Flex f[G_N_ELEMENTS(RB)] = { { 0 } }; const int nb = is_typed(F->path) && g_str_has_prefix(PN(F->path, 2), "/media/") ? (int)G_N_ELEMENTS(RB) : 2;   /* (a drive's folder, typed, can be written in) */ for (int i = 0; i < nb; i++) { f[i].w = btn_w(RB[i]); f[i].h = btn_h(RB[i]); } h = flex(f, nb, x + Z(N.rb_pad[3]), y + Z(N.rb_pad[0]), w - Z(N.rb_pad[1] + N.rb_pad[3]), Z(N.rb_gap[0])) - y + Z(N.rb_pad[2]);
		if (cr) { setc(cr, LK->side_bd, 1); box(cr, x, y + h, w, B()); for (int i = 0; i < nb; i++) { const int k = i ? H_COPY : H_UP; button(cr, &f[i], RB[i], !i && HK == k, i ? XB_OFF[0] : 1); double t = fmax(f[i].y, PY), z = fmin(f[i].y + f[i].h, PY + PH); if (z > t) hit(k, i, f[i].x, t, f[i].w, z - t, i); } }   /* (Copy selected into Rudolf OS comes with step 2, the others with step 3) */
		h += B(); if (is_hidp(F->path)) h += said_draw(cr, rui_tr(HID_BAR), x, y + h, w); return h; }
	if (F->more && !is_recent(F->path) && !deep()) { char *a = part_said(F->e->len - hid_in(F), F->more), *t = g_strconcat("⚠️ ", a, NULL); h += said_draw(cr, t, x, y, w); g_free(a); g_free(t); }
	if (F->herr) { char *e = shown(F->herr), *v = words("The hidden files of this folder could not be listed: {w}", "w", e, NULL), *t = g_strconcat("⚠️ ", v, NULL); h += said_draw(cr, t, x, y + h, w); g_free(t); g_free(e); g_free(v); }
	if (deep()) h += found_draw(cr, x, y + h, w);
	return h;
}
/* where the I-th row is below the shortcuts: the headings before it are GHH each */
static int grp_of(int i) { int g = 0; while (GL && g + 1 < (int)GL->len && ((Grp *)g_ptr_array_index(GL, g + 1))->s <= i) g++; return g; }
/* (is there a letter in it that the window's own font has not, as a rule: from U+0580 on, and the small pictures. Its line is measured then) */
static int far_font(const char *t) { for (; *t; t++) if ((guchar)*t >= 0xd6) return 1; return 0; }
/* a row with Chinese, Japanese or Korean in its name is taller, as in the page: how much all those before the I-th are, together (past XV_MIN rows the page has one height for all, and so they have here) */
static double rx(int i)
{
	if (RN > XV_MIN[0]) return 0; if (!RX) RX = g_array_new(FALSE, FALSE, sizeof(double));
	if ((int)RX->len != RN + 1) { g_array_set_size(RX, 0); double t = 0; const double own = lh(N.tb_fs[0], 400); g_array_append_val(RX, t); for (int k = 0; k < RN; k++) { const Ent *e = RE(k); if (naming(e)) t += fmax(0, nm_h() - own); else if (far_font(e->v) || (e->sub && far_font(e->sub))) { Line n = name_line(RE(k)), m = line(e->icon, N.tb_fs[0], 400); t += fmax(0, n.a + n.d - fmax(own, m.a + m.d)); g_object_unref(n.l); g_object_unref(m.l); } g_array_append_val(RX, t); } }
	return g_array_index(RX, double, CLAMP(i, 0, RN));
}
static double row_h(int i) { return ROWH + rx(i + 1) - rx(i); }
static double row_y(int i) { return i * ROWH + rx(i) + (GL ? (grp_of(i) + 1) * GHH : 0); }
static void rows_draw(cairo_t *cr, double x, double w, double see, double oy, int from, int to, double top, double foot)   /* (the rows FROM to TO, the first of them at OY; those between TOP and FOOT) */
{
	int a = from, z = to; const double r0 = rx(from); if (rx(RN) > 0) { while (a < to && oy + (a + 1 - from) * ROWH + rx(a + 1) - r0 <= top) a++; z = a; while (z < to && oy + (z - from) * ROWH + rx(z) - r0 < foot) z++; } else { a += MAX(0, (int)floor((top - oy) / ROWH)); z = MIN(to, from + (int)ceil((foot - oy) / ROWH)); } if (a < z) kids_want(a, z);
	for (int i = a; i < z; i++) { Ent *e = RE(i); double ry = oy + (i - from) * ROWH + rx(i) - r0, rh = row_h(i), cx = x; int on = sel_has(e->n), hot = !on && HK == H_ROW && HI == i; const double fade = fade_of(e, on); if (fade < 1) { if (on && e->hid) { rui_color(cr, "ac", 1); box(cr, x, ry, WIDE, rh); } cairo_push_group(cr); }   /* (a chosen one's writing is dimmed, its ground is not) */
		if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); box(cr, x, ry, WIDE, rh); }
		for (int c = 0; c < 4; c++) { if (no_col(c)) continue; rui_color(cr, on ? "acfg" : "fg", 1); double tx = cx + Z(N.td_pad[3]), ty = ry + Z(N.td_pad[0]) + (rh - ROWH) / 2, w1 = COLW[c] - Z(N.td_pad[1] + N.td_pad[3]); if (c == 0 && naming(e)) nm_draw(cr, tx, ry + (rh - nm_h()) / 2, w1 - Z(8), top, foot); else if (c == 0) { Line n = name_line(e); put(cr, &n, tx, ry + (rh - n.a - n.d) / 2, w1, 0); } else { char *t = cell(e, c); text(cr, t, tx, ty, N.tb_fs[0], 400, w1, c == 3 ? 1 : 0); g_free(t); } cx += COLW[c]; }
		if (fade < 1) faded(cr, fade); if (framed_at(e)) frame(cr, x, ry, WIDE, rh);
		double t = fmax(ry, top); hit(H_ROW, i, w, t, see, fmin(ry + rh, foot) - t, 0); }
}
static void table_draw(cairo_t *cr, double x, double y, double w, double H)
{
	double th = lh(N.tb_fs[0], 400), hh = lh(N.tb_fs[0], (int)N.th_w[0]), b = B(); HEADH = Z(N.th_pad[0] + N.th_pad[2]) + hh + b; ROWH = Z(N.td_pad[0] + N.td_pad[2]) + th; GHH = Z(XG_H[1] + XG_H[6] + XG_H[3]); double la, ld, lt; lnk_ad(&la, &ld, &lt); LROWH = Z(N.td_pad[0] + N.td_pad[2]) + la + ld; const int nl = nlnk(); LTOP = nl * LROWH; const double list = HEADH + LTOP + ROWH * RN + rx(RN) + (GL ? GL->len * GHH : 0);
	/* (a bar takes room, and may so make the other one needed) */
	const double full = w, H0 = H; TOPH = top_draw(NULL, x, y, w); ALLH = TOPH + list; int bar = ALLH > H + .5, low = 0; for (int k = 0; k < 2; k++) { w = full - (bar ? SBW : 0); if (!COLS_OK || LWT != w) { cols(w); LWT = w; } TOPH = top_draw(NULL, x, y, w); ALLH = TOPH + list; low = WIDE > w + .5; H = H0 - (low ? SBW : 0); if (bar || ALLH <= H + .5) break; bar = 1; }
	PH = H; PW = w; SY = fmax(0, fmin(SY, ALLH - H)); SX = low ? fmax(0, fmin(SX, WIDE - w)) : 0; const double px0 = x, y0 = y, hy = y + fmax(0, TOPH - round(SY)), top = hy + HEADH, foot = y + H, see = fmin(w, WIDE - round(SX)); x -= round(SX); double oy = y + TOPH + HEADH - round(SY) + LTOP;   /* (hy: the headings go up with the list as far as the top, and stay there) */
	cairo_save(cr); cairo_rectangle(cr, round(px0), y, w, H); cairo_clip(cr); if (TOPH > 0) top_draw(cr, px0 - round(SX), y - round(SY), w); y = hy;
	for (int i = 0; i < nl; i++) { Lnk *l = LN(i); double ry = oy - LTOP + i * LROWH, cx = x; if (ry + LROWH < top || ry > foot) continue; int on = LS == i, hot = !on && HK == H_LNK && HI == i; const char *fg = on ? "acfg" : "fg";
		if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); box(cr, x, ry, WIDE, LROWH); }
		double at = ry + Z(N.td_pad[0]) + la, px = cx + Z(N.td_pad[3]), bw = Z(N.lb_w[0]); Line n = lnk_name(l); rui_color(cr, fg, 1); if (l->pix) lnk_pic(cr, l, px, at - lt, bw); else { Line e = line(l->e.icon, N.tb_fs[0], 700); PangoFontDescription *f = pango_font_description_copy(pango_layout_get_font_description(e.l)); pango_font_description_set_style(f, PANGO_STYLE_ITALIC); pango_layout_set_font_description(e.l, f); pango_font_description_free(f); put(cr, &e, px, at - e.a, 0, 0); }
		rui_color(cr, fg, 1); put(cr, &n, px + bw, at - n.a, fmax(1, COLW[0] - Z(N.td_pad[1] + N.td_pad[3]) - bw), 0); cx += COLW[0] + COLW[1]; text(cr, l->e.type, cx + Z(N.td_pad[3]), ry + (LROWH - th) / 2, N.tb_fs[0], 400, COLW[2] - Z(N.td_pad[1] + N.td_pad[3]), 0);
		double t = fmax(ry, top); hit(H_LNK, i, px0, t, see, fmin(ry + LROWH, foot) - t, 0); }
	if (!GL) rows_draw(cr, x, px0, see, oy, 0, RN, top, foot);
	else for (guint g = 0; g < GL->len; g++) { Grp *q = g_ptr_array_index(GL, g); double gy = oy + g * GHH + q->s * ROWH + rx(q->s), gh = GHH + (q->shut ? 0 : q->n * ROWH + rx(q->s + q->n) - rx(q->s)); if (gy >= foot) break; if (gy + gh <= top) continue; grp_draw(cr, x, gy, WIDE, g, top, foot); if (!q->shut) rows_draw(cr, x, px0, see, gy + GHH, q->s, q->s + q->n, top, foot); }
	setc(cr, LK->th_bg, 1); box(cr, x, y, WIDE, HEADH - b); setc(cr, LK->th_bd, 1); box(cr, x, y + HEADH - b, WIDE, b); double cx = x;
	for (int c = 0; c < 4; c++) { if (no_col(c)) continue; char *t = head(c); rui_color(cr, "fg", 1); text(cr, t, cx + Z(N.th_pad[3]), y + Z(N.th_pad[0]), N.tb_fs[0], (int)N.th_w[0], COLW[c] - Z(N.th_pad[1] + N.th_pad[3]), c == 3 ? 1 : 0); g_free(t);
		if (FOC == FO_TH && is_act() && THI == c) ring(cr, cx, y, COLW[c], HEADH - b, 0, "ac");
		double l = fmax(cx, px0), e = fmin(cx + COLW[c], px0 + w), hl = fmax(cx + COLW[c] - Z(XLC_H[0]), px0); if (e > l) hit(H_TH, c, l, y, e - l, HEADH, is_disk(F->path)); if (e > hl) hit(H_COLH, c, hl, y, e - hl, HEADH, 0);
		if ((HK == H_COLH && HI == c && !DRAG) || (DRAG == 4 && DC_I == c && is_act())) { double t2 = floor(2 * RUI.z), x1 = round(cx + COLW[c]); rui_color(cr, "ac", 1); cairo_rectangle(cr, x1 - t2, round(y), t2, round(y + HEADH - b) - round(y)); cairo_fill(cr); }
		cx += COLW[c]; }
	y = y0; cairo_restore(cr); if (bar) { sbar(cr, px0 + w, y, H, H, ALLH, SY); hit(H_SBAR, 0, px0 + w, y, SBW, H, 0); } if (low) { hbar(cr, px0, y + H, w, w, WIDE, SX); hit(H_HBAR, 0, px0, y + H, w, SBW, 0); }
	if (bar && low) { cairo_set_source_rgb(cr, 252 / 255.0, 252 / 255.0, 252 / 255.0); cairo_rectangle(cr, round(px0 + w), round(y + H), SBW, SBW); cairo_fill(cr); }
}
static PangoLayout *icon_name(Ent *e) { char *t = g_strconcat(e->v, e->mark, NULL); PangoLayout *l = layout(t, N.gi_fs[0], 400, 0); g_free(t); pango_layout_set_width(l, floor(Z(g_wid()) * PANGO_SCALE)); pango_layout_set_wrap(l, PANGO_WRAP_WORD_CHAR); pango_layout_set_alignment(l, PANGO_ALIGN_CENTER);
	PangoAttrList *al = pango_attr_list_new(); pango_attr_list_insert(al, pango_attr_insert_hyphens_new(FALSE)); pango_layout_set_attributes(l, al); pango_attr_list_unref(al); return l; }   /* (a name cut where it must be takes no hyphen that is not in it) */
static double icon_h(Ent *e, double nl)   /* (how tall its name is, NL a plain line; one in Chinese, Japanese or Korean is taller) */
{
	const int far = far_font(e->v); if (!far && !e->mark && fastw(e->v, N.gi_fs[0]) < Z(g_wid()) - 2) return nl;
	PangoLayout *l = icon_name(e); const int n = pango_layout_get_line_count(l); double h = n * nl; if (far) { h = 0; for (int i = 0; i < n; i++) { double a, d; base_ad(N.gi_fs[0], 400, &a, &d); line_ad(pango_layout_get_line_readonly(l, i), &a, &d); h += a + d; } } g_object_unref(l); return h;
}
/* (the shortcuts first, then the files: the icon view's I-th; its picture's line: a shortcut's picture is 1.25 of the writing's size, a quarter of it below the line) */
static Ent *grid_at(int i, Lnk **l) { int nl = nlnk(); *l = i < nl ? LN(i) : NULL; return *l ? &(*l)->e : RE(i - nl); }
/* the lines of the icon view at GCOLS a row: the shortcuts, and the files after them; or each group's heading and then its files */
static void lines_make(void)
{
	g_array_set_size(GLN, 0); const int nl = nlnk(), all = nl + RN; int i = 0;
	#define RUN(TO) { const int to = (TO); for (; i < to; i += GCOLS) { GLine l = { i, MIN(GCOLS, to - i), -1 }; g_array_append_val(GLN, l); } i = to; }
	if (!GL) { RUN(all) return; } RUN(nl)
	for (guint g = 0; g < GL->len; g++) { Grp *q = g_ptr_array_index(GL, g); GLine h = { i, 0, g }; g_array_append_val(GLN, h); if (!q->shut) RUN(i + q->n) }
	#undef RUN
}
static int line_of(int i)   /* (the line the I-th is in) */
{
	int a = 0, b = (int)GLN->len - 1; while (a < b) { int m = (a + b + 1) / 2; if (g_array_index(GLN, GLine, m).i <= i) a = m; else b = m - 1; } return a;
}
static double grid_bh(const Lnk *l) { if (!l || !l->pix) return lh(g_pic(), 400); double a, d; base_ad(g_pic(), 400, &a, &d); return fmax(a, Z(g_pic()) * (N.ico[0] - N.ico[1])) + fmax(d, Z(g_pic()) * N.ico[1]); }
/* (the rows of icons measured as they are needed: down to WANT px, and 4 ms' worth more; the rest taken as tall as the ones before) */
static int grid_measure(double want)
{
	if (!GLN->len) lines_make(); int rows = GLN->len, heads = GL ? (int)GL->len : 0, did = 0; double nl = lh(N.gi_fs[0], 400), bh = lh(g_pic(), 400), pad = Z(N.gi_pad[0] + N.gi_pad[2]), gap = Z(N.g_gap[0]); gint64 t0 = g_get_monotonic_time(); GHH = Z(XG_H[1] + XG_H[6] + XG_H[3]);
	if (!GY->len) { double z = Z(N.g_pad[0]); g_array_append_val(GY, z); }
	while ((int)GY->len <= rows) { int r = GY->len - 1; double y = g_array_index(GY, double, r); if (y > want && g_get_monotonic_time() - t0 > 4000) break; GLine *l = &g_array_index(GLN, GLine, r); double most = 0; if (l->g >= 0) y += GHH + gap; else { for (int i = l->i; i < l->i + l->n; i++) { Lnk *k; Ent *e = grid_at(i, &k); most = fmax(most, !k && naming(e) ? nm_h() : grid_bh(k) + icon_h(e, nl)); } y += pad + most + gap; } g_array_append_val(GY, y); }
	int done = GY->len - 1; double end = g_array_index(GY, double, done); if (GL && done < rows) for (int i = 0; i < done; i++) did += g_array_index(GLN, GLine, i).g >= 0;
	const int ic = done - did, left = rows - done - (heads - did); ALLH = end + (done < rows ? left * (ic ? (end - Z(N.g_pad[0]) - did * (GHH + gap)) / ic : pad + bh + nl + gap) + (heads - did) * (GHH + gap) : 0) - gap + Z(N.g_pad[2]) + TOPH; return done >= rows;
}
static gboolean grid_more(gpointer d) { Pane *me = PP, *p = pane_by(GPOINTER_TO_UINT(d)); if (!p) return G_SOURCE_REMOVE; PP = p; const int on = F && VIEW && GCOLS && (RN || GL || nlnk()) && !grid_measure(-1); if (!on) { MORE = 0; redraw(); } PP = me; return on ? G_SOURCE_CONTINUE : G_SOURCE_REMOVE; }
static void grid_draw(cairo_t *cr, double x, double y, double w, double H)
{
	double full = w; int all = 0; const int cnt = RN + nlnk();
	/* (without a bar when all of it fits; a folder whose rows cannot, each at its shortest, is not measured twice, once for each width) */
	double least = Z(N.gi_pad[0] + N.gi_pad[2] + N.g_gap[0]) + lh(g_pic(), 400) + lh(N.gi_fs[0], 400); int most = MAX(1, (int)floor((full + Z(N.g_gap[0])) / Z(g_col() + N.g_gap[0])));
	TOPH = top_draw(NULL, x, y, full); for (int bar = ceil((double)cnt / most) * least + (GL ? GL->len * Z(XG_H[1] + XG_H[6] + XG_H[3] + N.g_gap[0]) : 0) + TOPH > H; bar < 2; bar++) { w = full - (bar ? SBW : 0); TOPH = top_draw(NULL, x, y, w); int n = MAX(1, (int)floor((w - Z(N.g_pad[1] + N.g_pad[3]) + Z(N.g_gap[0]) + .01) / Z(g_col() + N.g_gap[0]))); GW = (w - Z(N.g_pad[1] + N.g_pad[3]) - (n - 1) * Z(N.g_gap[0])) / n; if (n != GCOLS || LWG != w) { GCOLS = n; g_array_set_size(GY, 0); g_array_set_size(GLN, 0); LWG = w; } all = grid_measure(SY + H); if (!bar && ALLH <= H + .5) break; }
	SY = fmax(0, fmin(SY, ALLH - H)); if (TOPH > 0) top_draw(cr, x, y - round(SY), w); double nl = lh(N.gi_fs[0], 400), bh = lh(g_pic(), 400), iw = Z(g_wid() + N.gi_pad[1] + N.gi_pad[3]);
	for (guint r = 0; r + 1 < GY->len; r++) { double ry = y + TOPH + g_array_index(GY, double, r) - round(SY), rh = g_array_index(GY, double, r + 1) - g_array_index(GY, double, r) - Z(N.g_gap[0]); if (ry + rh < y) continue; if (ry > y + H) break;
		const GLine gl = g_array_index(GLN, GLine, r); if (gl.g >= 0) { grp_draw(cr, x + Z(N.g_pad[3]), ry, w - Z(N.g_pad[1] + N.g_pad[3]), gl.g, y, y + H); continue; }
		for (int c = 0; c < gl.n; c++) { int i = gl.i + c; Lnk *ln; Ent *e = grid_at(i, &ln); const int hk = ln ? H_LNK : H_ROW; if (!ln) i -= cnt - RN; double ix = x + Z(N.g_pad[3]) + c * (GW + Z(N.g_gap[0])); int on = ln ? LS == i : sel_has(e->n), hot = !on && HK == hk && HI == i; const double fade = ln ? 1 : fade_of(e, on); if (fade < 1) cairo_push_group(cr);
			if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); double x0 = round(ix), y0 = round(ry); rr(cr, x0, y0, round(ix + iw) - x0, round(ry + rh) - y0, Z(N.gi_r[0])); cairo_fill(cr); }
			double tx = ix + Z(N.gi_pad[3]), ty = ry + Z(N.gi_pad[0]); rui_color(cr, on ? "acfg" : "fg", 1);
			if (!ln && naming(e)) { nm_draw(cr, tx + Z(4), ty, Z(g_wid() - 8), y, y + H); double top = fmax(ry, y); hit(hk, i, ix, top, iw, fmin(ry + rh, y + H) - top, 0); continue; }
			if (ln && ln->pix) { double a, d, sz = Z(g_pic()) * N.ico[0]; base_ad(g_pic(), 400, &a, &d); lnk_pic(cr, ln, tx + (Z(g_wid()) - sz) / 2, ty + fmax(a, Z(g_pic()) * (N.ico[0] - N.ico[1])) - Z(g_pic()) * (N.ico[0] - N.ico[1]), sz); rui_color(cr, on ? "acfg" : "fg", 1); } else text(cr, e->icon, tx, ty, g_pic(), 400, Z(g_wid()), 2);
			ty += ln ? grid_bh(ln) : bh; double foot = ty; PangoLayout *l = icon_name(e); double a, d; base_ad(N.gi_fs[0], 400, &a, &d); double ly = ty;
			PangoLayoutIter *it = pango_layout_get_iter(l); do { PangoRectangle lg; pango_layout_iter_get_line_extents(it, NULL, &lg); double la = a, ld = nl - a; if (far_font(e->v)) { ld = d; line_ad(pango_layout_iter_get_line_readonly(it), &la, &ld); } cairo_move_to(cr, tx + lg.x / (double)PANGO_SCALE, round(ly + la)); ly += la + ld; pango_cairo_show_layout_line(cr, pango_layout_iter_get_line_readonly(it)); } while (pango_layout_iter_next_line(it)); pango_layout_iter_free(it); g_object_unref(l);
			if (ln) { Line ar = line("↗", N.la_fs[0], 400); double b = B(), w1 = 2 * b + Z(N.la_pad[1] + N.la_pad[3]) + ar.w, h1 = 2 * b + Z(N.la_fs[0]), ax = tx - Z(N.la_at[0]), ay = foot + Z(N.la_at[1]) - h1; double o = (Z(N.la_fs[0]) - ar.a - ar.d) / 2;   /* (its arrow, over the name; its line as tall as its writing: line-height 1) */
				framed(cr, ax, ay, w1, h1, Z(N.la_r[0]), LK->la_bg, LK->la_bd, 1); setc(cr, LK->la_fg, 1); put(cr, &ar, ax + b + Z(N.la_pad[3]), ay + b + o, 0, 0); }
			if (!ln && framed_at(e)) frame(cr, ix, ry, iw, rh); if (fade < 1) faded(cr, fade); double top = fmax(ry, y); hit(hk, i, ix, top, iw, fmin(ry + rh, y + H) - top, 0); } }
	if (ALLH > H + .5) { sbar(cr, x + w, y, H, H, ALLH, SY); hit(H_SBAR, 0, x + w, y, SBW, H, 0); }
	if (!all && !MORE) MORE = g_idle_add_full(G_PRIORITY_LOW, grid_more, GUINT_TO_POINTER(PP->ID), NULL);
}
/* (what the page's list itself says is in English in every language: its pane is not translated, so that no file's name is) */
static const char *empty_said(void) { return listed() || nlnk() || (F->more && !deep()) ? NULL : SA && *SA && !is_disk(F->path) ? "No matches." : is_recent(F->path) ? "Files you open show up here." : "This folder is empty."; }
static void pane_draw(cairo_t *cr, double x, double y, double w, double H)
{
	PX = x; PY = y; PW = w; PH = H; hit(H_PANE, 0, x, y, w, H, 0); cairo_save(cr); cairo_rectangle(cr, round(x), y, w, H); cairo_clip(cr); const char *msg = NULL;
	if (F && BUSY != 2 && is_disk(F->path) && F->err) { char *e = shown(F->err), *t = g_strconcat("Could not read the drive: ", e, NULL); ALLH = TOPH = SY = 0; setc(cr, LK->empty_fg, 1); text(cr, t, x + Z(N.empty_pad[3]), y + Z(N.empty_pad[0]), RUI.fs, 400, w - Z(N.empty_pad[1] + N.empty_pad[3]), 2); g_free(t); g_free(e); }
	else if (BUSY == 2 || !F) msg = BUSY == 2 ? "Loading…" : "";
	else { if (VIEW == 0) table_draw(cr, x, y, w, H); else if (RN || GL || nlnk()) grid_draw(cr, x, y, w, H); else TOPH = top_draw(cr, x, y, w); msg = empty_said(); }
	if (msg && *msg) { setc(cr, LK->empty_fg, 1); text(cr, msg, x + Z(N.empty_pad[3]), y + (F && BUSY != 2 ? TOPH + (VIEW == 0 ? HEADH : 0) - round(SY) : 0) + Z(N.empty_pad[0]), RUI.fs, 400, w - Z(N.empty_pad[1] + N.empty_pad[3]), 2); }
	cairo_restore(cr);
}

/* ---- all of it: the tab, the address row, the commands, the sidebar and the folder, the status line */
/* ---- the address as buttons (1.6.5 Part 18, item 5 a, xpath165.js): each folder on the way, a › after it that lists the folders in it, "…" for the
   first ones where there is no room. The text box in their place (Ctrl+L): "the address typed", below */
static GPtrArray *WAY; static int WCUT;   /* the places on the way (Path *); how many of the first are behind the "…" */
static const char *crumb_name(int i) { return WAY && i >= 0 && i < (int)WAY->len ? is_typed(g_ptr_array_index(WAY, i)) && ((Path *)g_ptr_array_index(WAY, i))->len == 4 ? PN((Path *)g_ptr_array_index(WAY, i), 2) : p_name(g_ptr_array_index(WAY, i)) : ""; }   /* (one whose address was typed begins with all of that) */
static void way_make(void)
{
	g_ptr_array_set_size(WAY, 0); Path *at = here(); if (!at) return; if (is_recent(at)) { g_ptr_array_add(WAY, path_dup(at)); return; }
	Path *h = is_hidp(at) ? disk_from(at) : is_disk(at) ? NULL : at; for (guint n = OLDC ? 1 : 3; h && n <= h->len; n++) { Path *p = path_dup(h); g_ptr_array_set_size(p, n); g_ptr_array_add(WAY, p); } if (h == at) return;
	for (guint n = 4; n <= at->len; n++) { Path *p = path_dup(at); g_ptr_array_set_size(p, n); if (h) { g_free(PN(p, 3)); g_ptr_array_index(p, 3) = g_strdup(disk_base(PN(p, 2))); } g_ptr_array_add(WAY, p); } if (h) g_ptr_array_unref(h);   /* (the folders of the home above a hidden one are the home's own) */
}
static void crumbs_draw(cairo_t *cr, double x, double y, double w, double h)
{
	way_make(); const int n = WAY->len; if (!n) return; double fs = XC_BOX[3], in = Z(XC_BOX[0]), pb = Z(XC_B[0]), room = w - 2 * in - Z(XC_BOX[1] + XC_BOX[2]), nw[64], tot[64], aw; int last = MIN(n, 64) - 1, from = n - 1 - last, dirs = 0;
	for (guint i = 0; F && i < F->e->len && !dirs; i++) dirs = ((Ent *)g_ptr_array_index(F->e, i))->d; if (HIDDEN || is_disk(here())) dirs = 1; if (is_recent(here())) dirs = 0;
	{ Line a = line("›", fs, 400); aw = fmax(Z(XC_A[1]), a.w + 2 * Z(XC_A[0])); g_object_unref(a.l); }
	for (int i = 0; i <= last; i++) { char *t = shown(crumb_name(from + i)); nw[i] = tw(t, fs, i == last ? (int)XC_B[2] : 400) + 2 * pb; if (i < last) nw[i] = fmin(nw[i], Z(XC_B[1])); tot[i] = nw[i] + (i < last || dirs ? aw : 0); g_free(t); }
	double dw; { Line a = line("…", fs, 400); dw = fmax(Z(XC_A[1]), a.w + 2 * Z(XC_A[0])); g_object_unref(a.l); }
	int k = last; double t = tot[last]; while (k > 0 && t + tot[k - 1] + (k > 1 ? dw : 0) <= room) t += tot[--k]; WCUT = from + k;
	double cx = x + in + Z(XC_BOX[2]), top = y + in, bh = h - 2 * in, l = lh(fs, 400), ty = top + (bh - l) / 2, end = x + w - in - Z(XC_BOX[1]);
	#define ON(K, I) if (HK == K && HI == (I)) { cairo_set_source_rgba(cr, 0, 0, 0, 0); rui_color(cr, "fg", .14); rr(cr, round(cx), round(top), round(cx + bw) - round(cx), round(top + bh) - round(top), Z(4)); cairo_fill(cr); }
	if (WCUT) { double bw = dw; ON(H_DOTS, 0) rui_color(cr, "fg", XC_A[2]); text(cr, "…", cx, ty, fs, 400, bw, 2); hit(H_DOTS, 0, cx, top, bw, bh, 0); cx += bw; }
	for (int i = k; i <= last; i++) { char *q = shown(crumb_name(from + i)); double bw = nw[i], tail = tot[i] - nw[i]; if (i == last) bw = fmax(0, fmin(bw, end - cx - tail)); ON(H_CRUMB, from + i) rui_color(cr, "fg", 1); text(cr, q, cx + pb, ty - (line_box(q, fs, i == last ? (int)XC_B[2] : 400) - l) / 2, fs, i == last ? (int)XC_B[2] : 400, fmax(1, bw - 2 * pb), 0); g_free(q); hit(H_CRUMB, from + i, cx, top, bw, bh, 0); cx += bw;
		if (tail > 0) { bw = aw; ON(H_CHEV, from + i) rui_color(cr, "fg", XC_A[2]); text(cr, "›", cx, ty, fs, 400, bw, 2); hit(H_CHEV, from + i, cx, top, bw, bh, 0); cx += bw; } }
	#undef ON
}
/* ---- the toolbar (1.6.5 Part 18, item 3, xbar165.js): one line, whatever the width: the words go first, a group at a time, then the last buttons into the
   ⋯ menu. Upload and Download are "Copy in from…" and "Copy out to…" there, as on every installed Rudolf OS */
enum { B_SPAN = -1, B_SORT = -2, B_VIEW = -3, B_MORE = -4 };   /* (else CMDS' place) */
typedef struct { int id, stow, now; char *icon, *word; double full, bare, h, x, w; } Btn;
static const char *STOWED;   /* (the names of those in the ⋯ menu, each with a space before and after it) */
static int in_words(const char *l, const char *k) { char b[32]; snprintf(b, sizeof b, " %s ", k); return l && strstr(l, b) != NULL; }
static const char *btn_k(int id) { return id == B_SORT ? "so" : id == B_VIEW ? "vw" : id >= 0 ? !strcmp(CMDS[id].k, "sod") ? "so" : CMDS[id].k : ""; }
static double css(double w) { return round(w / RUI.z) + .5; }   /* (offsetWidth, and the half the page adds) */
static int bar_make(Btn *b, double wide)
{
	int n = 0; double sh = 2 * B() + Z(N.sel_pad[0] + N.sel_pad[2]) + lh(FFS, 400) + 2 * B(), gap = N.bar_gap[0], room = wide / RUI.z - N.bar_pad[1] - N.bar_pad[3];
	for (int i = 0; i < (int)G_N_ELEMENTS(CMDS); i++) { const char *k = CMDS[i].k; if (!strcmp(k, "ul") || !strcmp(k, "dn")) continue; const int dir = !strcmp(k, "sod");
		if (dir) { b[n++] = (Btn){ .id = B_SPAN }; double w = sort_w(); b[n++] = (Btn){ .id = B_SORT, .full = w, .bare = w, .h = sh }; }
		Btn *q = &b[n++]; *q = (Btn){ .id = i }; char *t = dir ? g_strdup(SD > 0 ? "↑" : "↓") : tr_btn(CMDS[i].t), *sp = dir ? NULL : strchr(t, ' ');
		if (!sp) { q->icon = t; q->full = q->bare = btn_w(t); } else { q->icon = g_strndup(t, sp - t); q->word = g_strdup(sp + 1); g_free(t); double iw = tw(q->icon, RUI.fs, 400); q->full = 2 * B() + Z(N.btn_pad[1] + N.btn_pad[3]) + iw + Z(XB_GAP[0] * RUI.fs) + tw(q->word, RUI.fs, 400); q->bare = fmax(Z(XB_NOW[2]), 2 * B() + Z(XB_NOW[0] + XB_NOW[1]) + iw); }
		q->h = btn_h(q->icon); if (dir) { double w = list_w(VIEWS, 3, ""); b[n++] = (Btn){ .id = B_VIEW, .full = w, .bare = w, .h = sh }; } }
	double mw = btn_w("⋯"); b[n++] = (Btn){ .id = B_MORE, .icon = g_strdup("⋯"), .full = mw, .bare = mw, .h = btn_h("⋯") };
	for (int step = 0; ; step++) { double t = 0; int c = 0; for (int i = 0; i < n; i++) if (!b[i].stow) { if (b[i].id != B_SPAN) t += css(b[i].now ? b[i].bare : b[i].full); c++; } if (t + gap * (c - 1) <= room) break;
		int g = 0; while (BWORDS[g]) g++; if (step < g) { for (int i = 0; i < n; i++) if (b[i].word && in_words(BWORDS[step], btn_k(b[i].id))) b[i].now = 1; continue; }
		const char *k = BSTOW[step - g]; if (!k) break; for (int i = 0; i < n; i++) if (b[i].id != B_SPAN && b[i].id != B_MORE && !strcmp(btn_k(b[i].id), k)) b[i].stow = 1; }
	for (int i = 0; i < n; i++) if (b[i].word && !b[i].now) { Line p = line(b[i].icon, RUI.fs, 400), q = line(b[i].word, RUI.fs, 400); b[i].h = 2 * B() + Z(N.btn_pad[0] + N.btn_pad[2]) + fmax(p.a, q.a) + fmax(p.d, q.d); g_object_unref(p.l); g_object_unref(q.l); }   /* (its word may be taller than its picture) */
	double all = 0; int c = 0; for (int i = 0; i < n; i++) if (!b[i].stow) { b[i].w = b[i].id == B_SPAN ? 0 : b[i].now ? b[i].bare : b[i].full; all += b[i].w; c++; }
	double x = Z(N.bar_pad[3]), rest = fmax(0, wide - Z(N.bar_pad[1] + N.bar_pad[3]) - all - Z(gap) * (c - 1)); for (int i = 0; i < n; i++) if (!b[i].stow) { if (b[i].id == B_SPAN) b[i].w = rest; b[i].x = x; x += b[i].w + Z(gap); }
	return n;
}
static void btn_draw(cairo_t *cr, const Btn *q, double y, int hot, double a)
{
	cairo_push_group(cr); framed(cr, q->x, y, q->w, q->h, Z(N.btn_r[0]), hot ? LK->btn_hov : LK->btn_bg, LK->btn_bd, 1); Line ic = line(q->icon, RUI.fs, 400); double iw = ic.w, cw = iw, ty = round(y) + B() + Z(N.btn_pad[0]); const int word = q->word && !q->now; Line wd = { 0 };
	if (word) { wd = line(q->word, RUI.fs, 400); cw += Z(XB_GAP[0] * RUI.fs) + wd.w; } double x = q->x + (q->w - cw) / 2, a0 = word ? fmax(ic.a, wd.a) : ic.a; rui_color(cr, "fg", 1); put(cr, &ic, x, ty + a0 - ic.a, 0, 0); if (word) put(cr, &wd, x + iw + Z(XB_GAP[0] * RUI.fs), ty + a0 - wd.a, 0, 0); faded(cr, a);
}
/* what can be changed here now: in a folder of the account's own home that is shown (not while another one is on its way), nothing of Recent's and nothing by its place on the disk yet */
static int can_make(void) { return F && in_home(F->path) && !GUEST && (!BUSY || (BUSY == 1 && WANT && path_eq(WANT, F->path))); }
static int can_name(void)   /* (one file or folder chosen, in the list of its own folder; a hidden one's name comes with the question that goes with it) */
{
	if (!can_make() || deep() || g_hash_table_size(SEL) != 1) return 0; const int i = ent_i(sel_last()); return i >= 0 && !RE(i)->hid && !RE(i)->bad && !RE(i)->far;
}
typedef struct { int make; Path *dir; char *was, *now; } Done; static GPtrArray *UNDO;   /* what was done in this window, the last one last: a name (WAS, NOW), or something MADE in DIR (NOW) */
static int can_undo(void) { return UNDO->len && !((Done *)g_ptr_array_index(UNDO, UNDO->len - 1))->make; }   /* (what was made goes to the Trash by Undo: that comes with the Trash) */
static int cmd_off(const char *k) { return !strcmp(k, "nf") || !strcmp(k, "nt") ? !can_make() : !strcmp(k, "rn") ? !can_name() : !strcmp(k, "un") ? !can_undo() : strcmp(k, "sod") && strcmp(k, "spl"); }   /* (what is not native yet cannot be pressed) */
/* the icons' size: the browser's own slider (its track, its round handle: colours sampled from Chromium's), over the status line's right end */
static int ico_i(void) { for (guint i = 0; i < G_N_ELEMENTS(XZ); i++) if (ICO == XZ[i]) return i; return 2; }
static void size_draw(cairo_t *cr, double x, double y)
{
	cairo_save(cr); cairo_translate(cr, round(x), round(y)); cairo_scale(cr, RUI.z, RUI.z); double w = XZ_AT[2], m = XZ_AT[3] / 2, at = 8 + (w - 16) * ico_i() / (G_N_ELEMENTS(XZ) - 1.0);
	rr(cr, 1, m - 4, w - 2, 8, 4); cairo_set_source_rgb(cr, 239 / 255.0, 239 / 255.0, 239 / 255.0); cairo_fill(cr); rr(cr, 1.5, m - 3.5, w - 3, 7, 3.5); cairo_set_source_rgb(cr, 178 / 255.0, 178 / 255.0, 178 / 255.0); cairo_set_line_width(cr, 1); cairo_stroke(cr);
	cairo_save(cr); cairo_rectangle(cr, 0, m - 5, at, 10); cairo_clip(cr); rr(cr, 1, m - 4, w - 2, 8, 4); rui_color(cr, "ac", 1); cairo_fill(cr); rr(cr, 1.5, m - 3.5, w - 3, 7, 3.5); cairo_set_source_rgba(cr, 118 / 255.0, 118 / 255.0, 118 / 255.0, .5); cairo_stroke(cr); cairo_restore(cr);
	cairo_arc(cr, at, m, 8, 0, 2 * M_PI); rui_color(cr, "ac", 1); cairo_fill(cr); cairo_restore(cr); hit(H_SIZE, 0, x, y - Z(2), Z(w), Z(XZ_AT[3] + 4), 0);
}
/* the free space of the disk the account's folders are on (xlist165.js xlHome; the owner allowed dl/space on 2026-12-30): asked on a thread, only as the
   line is drawn, at most every 20 s; what is known is shown meanwhile, and figures that cannot be true are left out */
typedef struct { double f, t; } Space; static Space SPC; static gint64 SPC_AT; static int SPC_Q;
static gboolean space_done(gpointer d) { Space *s = d; SPC_Q = 0; SPC_AT = g_get_monotonic_time(); if (s->f != SPC.f || s->t != SPC.t) { SPC = *s; redraw(); } g_free(s); return G_SOURCE_REMOVE; }
static gpointer space_run(gpointer d)
{
	(void)d; Space *s = g_new0(Space, 1); RuiJ *o = rui_get("/api/dl/space"); double t = rui_jnum(o, "total", 0), f = rui_jnum(o, "free", -1); rui_jfree(o); if (t > 0 && f >= 0 && f <= t) { s->f = f; s->t = t; } g_idle_add(space_done, s); return NULL;
}
static char *space_said(void)
{
	if (!SPC_Q && (!SPC_AT || g_get_monotonic_time() - SPC_AT >= 20 * G_USEC_PER_SEC)) { SPC_Q = 1; g_thread_unref(g_thread_new("space", space_run, NULL)); }
	if (SPC.t <= 0) return g_strdup(""); char *a = fmt_b(SPC.f), *b = fmt_b(SPC.t), *w = words("{f} free of {t}", "ft", a, b, NULL), *r = g_strconcat(" · ", w, NULL); g_free(w); g_free(a); g_free(b); return r;
}
/* ---- the tabs (files25.js draw, styles25.css .xtabs): each as wide as its name, 180 px at most, one line of them; more than fit scroll sideways, with the browser's own bar below them */
static double TX, TXW, TXV;   /* (how far they are scrolled, how wide all of them are, how much is seen) */
static char *tab_name(const Tab *t) { Pane *me = PP; PP = t->p[t->act]; Path *p = here(); char *n = shown(!p ? "Home" : is_recent(p) ? rui_tr("Recent") : is_disk(p) ? PN(p, 3) : !OLDC && in_home(p) && (is_home(p) || (p->len == 4 && top_disk(PN(p, 3)) != PN(p, 3))) ? rui_tr(p_name(p)) : p_name(p)); PP = me; return n; }   /* (the home and its own folders by their names in the account's language, as in the page; a name someone gave is never translated) */
static double tabs_draw(cairo_t *cr, double Wd)
{
	const double b = B(), fs = N.tab_fs[0], ty = Z(N.tabs_pad[0]), gap = Z(N.tabs_gap[0]), r = Z(N.tab_r[0]); const int n = (int)TABS->len; double tl = lh(fs, (int)N.tab_w[0]), *w = g_new(double, n), all = Z(N.tabs_pad[3]); Line *l = g_new(Line, n);
	for (int i = 0; i < n; i++) { char *t = tab_name(g_ptr_array_index(TABS, i)); const int wt = i == TI ? (int)N.tab_w[0] : 400; l[i] = line(t, fs, wt); tl = fmax(tl, l[i].a + l[i].d); g_free(t); w[i] = 2 * b + Z(N.tab_pad[1] + N.tab_pad[3]) + fmin(l[i].w + Z(N.tab_gap[0]) + Z(N.tabx_pad[1] + N.tabx_pad[3]) + tw("✕", N.tabx_fs[0], wt), Z(N.tab_max[0]) - 2 * b - Z(N.tab_pad[1] + N.tab_pad[3])); all += w[i] + gap; }
	const double h = b + Z(N.tab_pad[0] + N.tab_pad[2]) + tl, foot = ty + h; Line p = line("+", N.tabn_fs[0], 400); const double pw = p.w + Z(N.tabn_pad[1] + N.tabn_pad[3]), pl = p.a + p.d; TXV = Wd; TXW = all + pw + Z(N.tabs_pad[1]); const int bar = TXW > Wd + .5; TX = bar ? fmax(0, fmin(TX, TXW - Wd)) : 0;
	setc(cr, LK->tabs_bg, 1); box(cr, 0, 0, Wd, foot + (bar ? SBW : 0)); double x = Z(N.tabs_pad[3]) - round(TX); cairo_save(cr); cairo_rectangle(cr, 0, 0, Wd, round(foot)); cairo_clip(cr);
	for (int i = 0; i < n; i++) { const int on = i == TI; const double x0 = round(x), x1 = round(x + w[i]), y1 = round(foot); if (x1 > 0 && x0 < Wd) { Line c = line("✕", N.tabx_fs[0], on ? (int)N.tab_w[0] : 400); const double bw = Z(N.tabx_pad[1] + N.tabx_pad[3]) + c.w, in = w[i] - 2 * b - Z(N.tab_pad[1] + N.tab_pad[3]);
			cairo_save(cr); cairo_rectangle(cr, x0, ty, x1 - x0, y1 - ty); cairo_clip(cr); setc(cr, on ? LK->tab_bg : LK->tabs_bg, 1); rr(cr, x0, ty, x1 - x0, h + r * 2, r); cairo_fill(cr); setc(cr, LK->tab_bd, 1); cairo_set_line_width(cr, b); rr(cr, x0 + b / 2, ty + b / 2, x1 - x0 - b, h + r * 2, r - b / 2); cairo_stroke(cr); cairo_restore(cr);
			const double ix = x + b + Z(N.tab_pad[3]), nw = in - Z(N.tab_gap[0]) - bw, mid = ty + b + Z(N.tab_pad[0]) + tl / 2, bx = ix + nw + Z(N.tab_gap[0]), ch = c.a + c.d; rui_color(cr, "fg", 1); put(cr, &l[i], ix, ty + b + Z(N.tab_pad[0]), nw, 0); put(cr, &c, bx + Z(N.tabx_pad[3]), mid - ch / 2, 0, 0); hit(H_TAB, i, x0, ty, x1 - x0, y1 - ty, 0); hit(H_TABX, i, bx, mid - ch / 2, bw, ch, 0); }
		else g_object_unref(l[i].l); x += w[i] + gap; }
	rui_color(cr, "fg", 1); put(cr, &p, x + Z(N.tabn_pad[3]), foot - pl, 0, 0); hit(H_TABN, 0, x, foot - pl, pw, pl, 0); cairo_restore(cr); if (bar) { hbar(cr, 0, foot, Wd, Wd, TXW, TX); hit(H_TABBAR, 0, 0, foot, Wd, SBW, 0); } g_free(w); g_free(l); return foot + (bar ? SBW : 0);
}
/* ---- the tab's panes: one, or two beside each other (.xpanes.split): each half with a border of 2 px, the accent's round the one that is used, and a line between them */
static void panes_draw(cairo_t *cr, double x, double y, double w, double H)
{
	Tab *t = TB; Pane *me = PP; const int hk = HK; const double b = B(), b2 = floor(2 * RUI.z); NM_SEEN = 0;
	for (int i = 0; i < t->n; i++) { PP = t->p[i]; HITP = i; HK = HP < 0 || HP == i ? hk : -1; if (t->n == 1) pane_draw(cr, x, y, w, H);
		else { const double x0 = round(x + i * w / 2), x1 = round(x + (i + 1) * w / 2), y0 = round(y), y1 = round(y + H), l = i ? b : b2; if (i == t->act) { rui_color(cr, "ac", 1); cairo_rectangle(cr, x0, y0, x1 - x0, b2); cairo_rectangle(cr, x0, y1 - b2, x1 - x0, b2); cairo_rectangle(cr, x1 - b2, y0, b2, y1 - y0); if (!i) cairo_rectangle(cr, x0, y0, b2, y1 - y0); cairo_fill(cr); }
			if (i) { setc(cr, LK->side_bd, 1); cairo_rectangle(cr, x0, y0, b, y1 - y0); cairo_fill(cr); } pane_draw(cr, x0 + l, y0 + b2, x1 - x0 - l - b2, y1 - y0 - 2 * b2); }
		if (SEE && F && !BUSY) { SEE = 0; const int q = key_at(); if (q >= 0) { const double was = SY; row_see(q); if (SY != was) redraw(); } } }
	PP = me; HITP = -1; HK = hk; if (NM_ON && !NM_SEEN && NM_R.x != -9999) { NM_R.x = -9999; g_idle_add(ad_place, NULL); }
}
/* the status line: what was said, or how many there are, how many are chosen and the free space */
static char *stat_said(void)
{
	char *s = NULL; if (SAY) s = g_strdup(SAY); else if (F) { GString *g = g_string_new(NULL); const int all = listed(); char *c, n1[16], n2[16]; snprintf(n1, sizeof n1, "%d", all); snprintf(n2, sizeof n2, "%d", F->more); c = F->more > all && !deep() ? words("{n} of {m} items", "nm", n1, n2, NULL) : words(all == 1 ? "1 item" : "{n} items", "n", n1, NULL); g_string_assign(g, c); g_free(c); if (is_disk(F->path)) { char *w = shown(PN(F->path, 3)); g_string_append_printf(g, " — %s", w); g_free(w); } if (g_hash_table_size(SEL)) { c = words_n("{n} selected", g_hash_table_size(SEL)); g_string_append_printf(g, " · %s", c); g_free(c); } if (is_disk(F->path)) { if (F->total > 0 && F->free > 0) { char *a = fmt_b(F->free), *b2 = fmt_b(F->total); c = words("{f} free of {t}", "ft", a, b2, NULL); g_string_append_printf(g, " · %s", c); g_free(c); g_free(a); g_free(b2); } } else if (!is_recent(F->path) && !deep()) { char *w = space_said(); g_string_append(g, w); g_free(w); } s = g_string_free(g, FALSE); }
	if (F && F->err && is_disk(F->path) && !SAY) g_clear_pointer(&s, g_free); return s;
}
static guint STATE_ID; static int UNDRAWN, STATE_LATE;   /* (asked to be drawn and not yet: what could be pressed is not known until then, so the state waits for it, 3 s at most) */
static gboolean draw(GtkWidget *wd, cairo_t *cr, gpointer u)
{
	(void)u; gint64 t0 = g_get_monotonic_time(); double Wd = gtk_widget_get_allocated_width(wd), Hd = gtk_widget_get_allocated_height(wd), b = B(), y = 0; g_array_set_size(HITS, 0); static double z; static char fam[96], lng[8]; if (z != RUI.z || strcmp(fam, RUI.family) || strcmp(lng, RUI.lang)) { z = RUI.z; snprintf(fam, sizeof fam, "%s", RUI.family); snprintf(lng, sizeof lng, "%s", RUI.lang); EACH_PANE(view_reset()); if (CW) g_hash_table_remove_all(CW); if (FM) g_hash_table_remove_all(FM); }
	y = tabs_draw(cr, Wd);
	/* Back, Forward, Up, the address, the search field, Everywhere */
	{ Flex f[8] = { 0 }; const int nf = DEEP ? 8 : 6; const double lsh = 2 * B() + Z(N.sel_pad[0] + N.sel_pad[2]) + ih0() + 2 * B(); double ih = lh(FFS, 400), lt = 1.35 * Z(RUI.fs), ck = Z(4 + N.in_minw[0] + 3); for (int i = 0; i < 3; i++) { f[i].w = btn_w(NAVB[i].t); f[i].h = btn_h(NAVB[i].t); }
	  f[3] = (Flex){ .w = Z(200), .h = 2 * b + Z(N.btn_pad[0] + N.btn_pad[2]) + ih, .grow = 1 }; f[4] = (Flex){ .w = Z(160), .h = 2 * floor(2 * RUI.z) + Z(2) + ih }; double lw = tw(rui_tr(DEEP_T), RUI.fs, 400); f[5] = (Flex){ .w = ck + Z(4) + lw, .h = Z(19) };
	  if (DEEP) { f[6] = (Flex){ .w = list_w(FTYPES, G_N_ELEMENTS(FTYPES), ""), .h = lsh }; f[7] = (Flex){ .w = list_w(FWHEN, G_N_ELEMENTS(FWHEN), ""), .h = lsh }; }
	  double end = flex(f, nf, Z(N.bar_pad[3]), y + Z(N.bar_pad[0]), Wd - Z(N.bar_pad[1] + N.bar_pad[3]), Z(N.bar_gap[0])) + Z(N.bar_pad[2]); setc(cr, LK->bar_bg, 1); box(cr, 0, y, Wd, end - y); setc(cr, LK->bar_bd, 1); box(cr, 0, end, Wd, b);
	  const int off[3] = { !BACK->len, !FWD->len, !F || (is_disk(F->path) ? F->path->len == 4 && !is_hidp(F->path) : F->path->len < (OLDC ? 2 : 4) && !is_recent(F->path)) }; for (int i = 0; i < 3; i++) { button(cr, &f[i], NAVB[i].t, HK == H_NAV && HI == i, 1); hit(H_NAV, i, f[i].x, f[i].y, f[i].w, f[i].h, off[i]); }   /* (the page draws all three alike, whether there is anywhere to go or not) */
	  framed(cr, f[3].x, f[3].y, f[3].w, f[3].h, Z(N.btn_r[0]), LK->sel_bg, LK->sel_bd, 1); 
		  { const GdkRectangle q = { (int)round(f[3].x + b + Z(N.in_pad[3])), (int)round(f[3].y), (int)round(f[3].w - 2 * b - Z(N.in_pad[1] + N.in_pad[3])), (int)(round(f[3].y + f[3].h) - round(f[3].y)) }; if (memcmp(&q, &AD_R, sizeof q)) { AD_R = q; if (AD_ON) g_idle_add(ad_place, NULL); } hit(H_ADDR, 0, f[3].x, f[3].y, f[3].w, f[3].h, 0); }
		  if (!AD_ON) crumbs_draw(cr, f[3].x, f[3].y, f[3].w, f[3].h); else ring_out(cr, f[3].x, f[3].y, f[3].w, f[3].h, Z(N.btn_r[0]));
	  /* (the search field: the browser's own box, 2 px inset; its colours sampled from Chromium's) */
	  { double x0 = round(f[4].x), y0 = round(f[4].y), w = round(f[4].x + f[4].w) - x0, h = round(f[4].y + f[4].h) - y0, bb = floor(2 * RUI.z); setc(cr, LK->sel_bg, 1); cairo_rectangle(cr, x0, y0, w, h); cairo_fill(cr);
	    if (RUI.dark) { cairo_set_source_rgb(cr, 0, 0, 0); cairo_rectangle(cr, x0, y0, w, bb); cairo_rectangle(cr, x0, y0, bb, h); cairo_fill(cr); cairo_set_source_rgb(cr, 101 / 255.0, 129 / 255.0, 169 / 255.0); cairo_rectangle(cr, x0 + bb, y0 + h - bb, w - bb, bb); cairo_rectangle(cr, x0 + w - bb, y0 + bb, bb, h - bb); cairo_fill(cr); }
	    else { cairo_set_source_rgb(cr, 118 / 255.0, 118 / 255.0, 118 / 255.0); cairo_set_line_width(cr, 1); cairo_rectangle(cr, x0 + .5, y0 + .5, w - 1, h - 1); cairo_stroke(cr); }
	    const int has = SQ && *SQ; const double tx = x0 + bb + Z(2), xw = Z(XSX[0]), tr = x0 + w - bb - Z(2) - (has ? xw : 0); const GdkRectangle q = { (int)round(tx), (int)y0, (int)MAX(1, round(tr - tx)), (int)h }; if (memcmp(&q, &SR_R, sizeof q)) { SR_R = q; if (SR_ON) g_idle_add(ad_place, NULL); } hit(H_FIND, 0, f[4].x, f[4].y, f[4].w, f[4].h, 0);
	    if (!SR_ON) { cairo_save(cr); cairo_rectangle(cr, tx, y0, tr - tx, h); cairo_clip(cr); if (has) setc(cr, LK->sel_fg, 1); else cairo_set_source_rgb(cr, 117 / 255.0, 117 / 255.0, 117 / 255.0); text(cr, has ? SQ : rui_tr(FIND_PH), tx, y0 + bb + Z(1), FFS, 400, 0, 0); cairo_restore(cr); } else ring_out(cr, x0, y0, w, h, 0);
	    /* (the × that empties it: the browser's own, there while the keyboard or the pointer is in the box; its shape and colours sampled from Chromium's) */
	    if (has && (SR_ON || HK == H_FIND || HK == H_FINDX)) { const double mx = x0 + w - Z(XSX[1]), my = y0 + h / 2, e = Z(XSX[2]); cairo_pattern_t *g = cairo_pattern_create_linear(0, my - e, 0, my + e); cairo_pattern_add_color_stop_rgb(g, 0, 64 / 255.0, 117 / 255.0, 188 / 255.0); cairo_pattern_add_color_stop_rgb(g, 1, 38 / 255.0, 69 / 255.0, 118 / 255.0); cairo_save(cr); cairo_set_source(cr, g); cairo_set_line_width(cr, Z(XSX[3])); cairo_set_line_cap(cr, CAIRO_LINE_CAP_BUTT); cairo_move_to(cr, mx - e, my - e); cairo_line_to(cr, mx + e, my + e); cairo_move_to(cr, mx + e, my - e); cairo_line_to(cr, mx - e, my + e); cairo_stroke(cr); cairo_restore(cr); cairo_pattern_destroy(g); hit(H_FINDX, 0, x0 + w - bb - xw, y0, xw, h, 0); } }
	  { double cx = f[5].x + Z(4) + (Z(N.in_minw[0]) - Z(13)) / 2, cy = f[5].y + Z(3); cairo_save(cr); cairo_translate(cr, round(cx), round(cy)); cairo_scale(cr, RUI.z, RUI.z); if (DEEP) { cairo_set_source_rgb(cr, 0, 117 / 255.0, 1); rr(cr, 0, 0, 13, 13, 2); cairo_fill(cr); cairo_set_source_rgb(cr, 1, 1, 1); cairo_set_line_width(cr, 1.8); cairo_set_line_cap(cr, CAIRO_LINE_CAP_SQUARE); cairo_set_line_join(cr, CAIRO_LINE_JOIN_MITER); cairo_move_to(cr, 3.2, 6.8); cairo_line_to(cr, 5.4, 9.2); cairo_line_to(cr, 9.9, 3.9); cairo_stroke(cr); }   /* (Chromium's own, as rudolf-ui.c draws one) */
	    else { cairo_set_source_rgb(cr, 1, 1, 1); rr(cr, .5, .5, 12, 12, 2); cairo_fill_preserve(cr); cairo_set_source_rgb(cr, .463, .463, .463); cairo_set_line_width(cr, 1); cairo_stroke(cr); } cairo_restore(cr); hit(H_DEEP, 0, f[5].x, f[5].y, f[5].w, f[5].h, 0);
	    if (DEEP) { list_box(cr, &f[6], rui_tr(FTYPES[FTY].t), 1); hit(H_FTY, 0, f[6].x, f[6].y, f[6].w, f[6].h, 0); list_box(cr, &f[7], rui_tr(FWHEN[FWH].t), 1); hit(H_FWH, 0, f[7].x, f[7].y, f[7].w, f[7].h, 0); }
	    double al = lh(RUI.fs, 400); rui_color(cr, "fg", 1); text(cr, rui_tr(DEEP_T), f[5].x + ck + Z(4), f[5].y + (Z(19) - lt) / 2 + (lt - al) / 2, RUI.fs, 400, 0, 0); }
	  y = end + b; }
	const int rc = F && apart(F->path);   /* (Recent, and a place on the disk, has no order of its own to change: the page's list and arrow cannot be pressed there) */
	/* the commands */
	{ Btn q[G_N_ELEMENTS(CMDS) + 4]; const int n = bar_make(q, Wd); static GString *st; if (!st) st = g_string_new(NULL); g_string_assign(st, " "); double most = 0; for (int i = 0; i < n; i++) if (q[i].stow) g_string_append_printf(st, "%s ", btn_k(q[i].id)); else most = fmax(most, q[i].h); STOWED = st->str;
	  double y0 = y + Z(N.bar_pad[0]), end = y0 + most + Z(N.bar_pad[2]); setc(cr, LK->bar_bg, 1); box(cr, 0, y, Wd, end - y); setc(cr, LK->bar_bd, 1); box(cr, 0, end, Wd, b);
	  for (int i = 0; i < n; i++) { Btn *k = &q[i]; double by = y0 + (most - k->h) / 2; if (!k->stow && k->id != B_SPAN) {
		if (k->id == B_SORT || k->id == B_VIEW) { const int so = k->id == B_SORT; Flex f = { .w = k->w, .h = k->h, .x = k->x, .y = by }; char *t = so ? g_strconcat("⇅ ", rui_tr(SORTS[SK].t), NULL) : g_strdup(rui_tr(VIEWS[XVIEW].t)); list_box(cr, &f, t, so && rc ? SEL_DIS : 1); g_free(t); hit(so ? H_SORT : H_VIEW, 0, k->x, by, k->w, k->h, so && rc); }
		else if (k->id == B_MORE) { btn_draw(cr, k, by, HK == H_MORE, 1); hit(H_MORE, 0, k->x, by, k->w, k->h, 0); }
		else { const int dir = !strcmp(CMDS[k->id].k, "sod"), o = cmd_off(CMDS[k->id].k) || (dir && rc); btn_draw(cr, k, by, !o && HK == H_CMD && HI == k->id, !o ? 1 : dir ? N.btn_dis[0] : XB_OFF[0]); hit(H_CMD, k->id, k->x, by, k->w, k->h, o); } }
		g_free(k->icon); g_free(k->word); }
	  y = end + b; }
	/* the sidebar, the folder, the status line */
	char *said = stat_said(); double sth = b + Z(N.stat_pad[0] + N.stat_pad[2]) + (said ? line_box(said, N.stat_fs[0], 400) : lh(N.stat_fs[0], 400)), mh = Hd - Z(N.stat_mb[0]) - sth - y, sx = Z(N.side_w[0]) + b;
	side_draw(cr, 0, y, mh); panes_draw(cr, sx, y, Wd - sx, mh); y += mh; setc(cr, LK->stat_bg, 1); box(cr, 0, y, Wd, sth); setc(cr, LK->stat_bd, 1); box(cr, 0, y, Wd, b);
	if (SAY && SAYBAD) cairo_set_source_rgb(cr, 0xb9 / 255.0, 0x1c / 255.0, 0x1c / 255.0); else if (RUI.dark) setc(cr, LK->sh_fg, 1); else rui_color(cr, "fg", 1); if (said) text(cr, said, Z(N.stat_pad[3]), y + b + Z(N.stat_pad[0]), N.stat_fs[0], 400, Wd - Z((VIEW ? XZ_STAT[0] : N.stat_pad[1]) + N.stat_pad[3]), 0); g_free(said);
	if (VIEW && F) size_draw(cr, Wd - Z(XZ_AT[0] + XZ_AT[2]), y + Z(XZ_AT[1]));
	T_DRAW = (g_get_monotonic_time() - t0) / 1000.0; if (T_GO && !BUSY) { T_SHOWN = (g_get_monotonic_time() - T_GO) / 1000.0; T_GO = 0; }
	UNDRAWN = 0; { static double w, h; if (w != Wd || h != Hd) { w = Wd; h = Hd; state_soon(); } }   /* (another size of the window: drawn without anyone asking) */
	return TRUE;
}

/* ------------------------------------------------------------------ the tests' state */
static char *tip_of(const Hit *h); static int changing(void);
static gboolean state_go(gpointer d)
{
	(void)d; if (UNDRAWN && STATE_LATE++ < 25) return G_SOURCE_CONTINUE; STATE_LATE = 0; STATE_ID = 0; const char *f = getenv("RUDOLF_FILES_STATE"); if (!f || !gtk_widget_get_window(W->win)) return G_SOURCE_REMOVE;
	GString *s = g_string_new(NULL); int ox, oy; gdk_window_get_origin(gtk_widget_get_window(DA), &ox, &oy); char *p = F ? is_disk(F->path) ? disk_at(F->path) : path_join(F->path, "\\") : g_strdup(""); GtkAllocation al; gtk_widget_get_allocation(DA, &al); ox += gtk_widget_get_has_window(DA) ? 0 : al.x; oy += gtk_widget_get_has_window(DA) ? 0 : al.y;
	g_string_append_printf(s, "path %s\nbusy %d\ncount %d\nmore %d\nsort %s %d\nview %s\nsel %d\nscroll %.0f %.0f\nsx %.0f\nhist %d %d\nsay %s\nrect body %d %d %d %d\n", p, BUSY, F ? listed() : -1, F ? F->more : 0, SORTS[SK].k, SD, VIEWS[XVIEW].k, g_hash_table_size(SEL), SY, SSY, SX, BACK->len, FWD->len, SAY ? SAY : "", ox, oy, al.width, al.height); g_free(p);
	g_string_append_printf(s, "tabs %u %d %.0f\nsplit %d %d\n", TABS->len, TI, TX, TB->n, TB->act); for (guint i = 0; i < TABS->len; i++) { char *t = tab_name(g_ptr_array_index(TABS, i)); g_string_append_printf(s, "tab %s%s\n", (int)i == TI ? "* " : "", t); g_free(t); }
	{ int q = 0; SEEN_PANES(char *w = here() ? p_show(here()) : g_strdup(""); g_string_append_printf(s, "pane %d %d %d %.0f %s %d %d %s\n", q++, F ? listed() : -1, g_hash_table_size(SEL), SY, VIEWS[XVIEW].k, BACK->len, FWD->len, w); g_free(w)); }
	{ char *t = stat_said(); g_string_append_printf(s, "stat %s\nempty %s\n", t ? t : "", F && BUSY != 2 && empty_said() ? empty_said() : ""); g_free(t); }
	{ char *t = g_strdup(gtk_window_get_title(GTK_WINDOW(W->win))); g_string_append_printf(s, "title %s\nms %.0f %.1f\n", t, T_SHOWN, T_DRAW); g_free(t); }
	if (F && F->more) { char *w = part_said(F->e->len, F->more); g_string_append_printf(s, "part %s\n", w); g_free(w); }
	g_string_append_printf(s, "at %s\nsided %d\nico %d\nstowed%s\nspace %.0f %.0f\n", F ? (p = p_show(F->path)) : (p = g_strdup("")), SIDED, ICO, STOWED ? STOWED : "", SPC.f, SPC.t); g_free(p);
	g_string_append_printf(s, "hidden %d %d %d %s\ntop %.2f\n", HIDDEN, HWAIT, F ? hid_in(F) : 0, F && F->herr ? F->herr : "", TOPH);
	{ int a = 0, z = 0; if (AD_ON) gtk_editable_get_selection_bounds(GTK_EDITABLE(AD), &a, &z); g_string_append_printf(s, "addr %d %d %d %s\n", AD_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) == AD ? 2 : AD_ON, a, z, AD_ON ? gtk_entry_get_text(GTK_ENTRY(AD)) : ""); }
	{ int a = 0, z = 0; const int on = SR_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) == SR; if (SR_ON) gtk_editable_get_selection_bounds(GTK_EDITABLE(SR), &a, &z); char *w = found_said(); const char *bt = found_btn(); g_string_append_printf(s, "find %d %d %d %d %d %d %s\nfound %d %d %s|%s\n", on, DEEP, FTY, FWH, a, z, SQ ? SQ : "", deep(), FD.st, w, bt ? bt : ""); g_free(w); }
	{ int a = 0, z = 0; if (NM_ON) gtk_editable_get_selection_bounds(GTK_EDITABLE(NM), &a, &z); g_string_append_printf(s, "name %d %d %d %d %d %d %s\nundo %u %d\nchanging %d\n", NM_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) == NM ? 2 : NM_ON, a, z, NM_R.x, NM_R.y, NM_R.width, NM_ON ? gtk_entry_get_text(GTK_ENTRY(NM)) : "", UNDO->len, can_undo(), changing()); }
	g_string_append_printf(s, "cols %.2f %.2f %.2f %.2f\n", COLW[0], COLW[1], COLW[2], COLW[3]);
	static const char *const K[] = { "nav", "cmd", "sort", "view", "side", "th", "row", "tabx", "pane", "bar", "sidebar", "link", "sec", "tw", "more", "crumb", "chev", "dots", "size", "colh", "grp", "hbar", "up", "copy", "addr", "find", "findx", "deep", "ftype", "fwhen", "srch", "tab", "tabnew", "tabbar" };
	for (guint i = 0; i < HITS->len; i++) { Hit *h = &g_array_index(HITS, Hit, i); Pane *me = PP; if (h->p >= 0) PP = TB->p[h->p]; char *n = h->k == H_TAB ? tab_name(g_ptr_array_index(TABS, h->i)) : h->k == H_ROW && F && h->i < RN ? shown(RE(h->i)->v) : h->k == H_LNK && h->i < (int)LV->len ? g_strdup(LN(h->i)->e.v) : h->k == H_SIDE || h->k == H_SEC || h->k == H_TW ? g_strdup(((SItem *)g_ptr_array_index(SI, h->i))->t) : h->k == H_CMD ? g_strdup(CMDS[h->i].k) : h->k == H_NAV ? g_strdup(NAVB[h->i].k) : h->k == H_GRP && GL && h->i < (int)GL->len ? g_strdup(((Grp *)g_ptr_array_index(GL, h->i))->name) : h->k == H_CRUMB || h->k == H_CHEV ? shown(crumb_name(h->i)) : g_strdup("");
		const char *o = PP == me ? "" : "other-"; PP = me;
		g_string_append_printf(s, "hit %s%s %d %.0f %.0f %.0f %.0f %d %s\n", o, K[h->k], h->i, ox + h->x, oy + h->y, h->w, h->h, h->off, n); g_free(n); }
	for (int i = 0; i < nlnk(); i++) g_string_append_printf(s, "lnk %s%s|%s|%d\n", LS == i ? "* " : "", LN(i)->e.v, LN(i)->e.icon, LN(i)->pix != NULL);
	{ int i = F ? key_at() : -1; char *n = i >= 0 ? shown(RE(i)->v) : g_strdup(""); const int fr = i >= 0 && CURV && CURV == SELV && !strcmp(CUR, RE(i)->n), si = si_at(); g_string_append_printf(s, "keys %s %d %s\nplace %s\nheading %s\n", FOC == FO_LIST ? "list" : FOC == FO_SIDE ? "side" : FOC == FO_TH ? "th" : "head", fr, n, si >= 0 ? ((SItem *)g_ptr_array_index(SI, si))->t : "", FOC == FO_HEAD && GFOC ? GFOC : ""); g_free(n); }
	g_string_append_printf(s, "groups %s\n", gr_key(GBY)); for (guint i = 0; GL && i < GL->len; i++) { Grp *g = g_ptr_array_index(GL, i); g_string_append_printf(s, "group %s|%s|%d|%d\n", g->id, g->name, g->n, g->shut); }
	if (F) for (int i = 0; i < RN && i < 60; i++) { Ent *e = RE(i); g_string_append_printf(s, "ent %s", sel_has(e->n) ? "* " : ""); for (int c = 0; c < 4; c++) { char *t = cell(e, c); g_string_append_printf(s, "%s%s", c ? "|" : "", t); g_free(t); } g_string_append_c(s, '\n'); }
	if (deep()) for (int i = 0; i < RN && i < 60; i++) g_string_append_printf(s, "sub %s\n", RE(i)->sub);
	GtkWidget *m = rui_menu_window(); if (m && gtk_widget_get_mapped(m)) { int x, y; gdk_window_get_origin(gtk_widget_get_window(m), &x, &y); g_string_append_printf(s, "menu %d %d %d %d\n", x, y, gtk_widget_get_allocated_width(m), gtk_widget_get_allocated_height(m)); const char *mt; int mn; const RuiMenuItem *mi = rui_menu_rows(&mn, &mt); if (mt) g_string_append_printf(s, "menutitle %s\n", mt); for (int i = 0; i < mn; i++) if (!mi[i].sep) g_string_append_printf(s, "menurow %d %s\n", !mi[i].off, mi[i].label); }
	for (guint i = 0; i < HITS->len; i++) { const Hit *h = &g_array_index(HITS, Hit, i); if (h->k == H_ROW) { Pane *me = PP; if (h->p >= 0) PP = TB->p[h->p]; const int dull = !F || h->i >= RN || (!RE(h->i)->bad && !RE(h->i)->to); PP = me; if (dull) continue; } char *t = tip_of(h); if (t) g_string_append_printf(s, "tip %s %d %s\n", K[h->k], h->i, t); g_free(t); }   /* (what each thing says under the pointer) */
	if (NOTES) g_string_append(s, NOTES->str); char *t = g_strdup_printf("%s.t", f); g_file_set_contents(t, s->str, s->len, NULL); rename(t, f); g_free(t); g_string_free(s, TRUE); return G_SOURCE_REMOVE;
}
static void state_soon(void) { if (getenv("RUDOLF_FILES_STATE") && !STATE_ID) STATE_ID = g_timeout_add(120, state_go, NULL); }
static void redraw(void) { UNDRAWN = 1; if (DA) gtk_widget_queue_draw(DA); state_soon(); }

/* ------------------------------------------------------------------ the pointer and the keys */
static void y_see(double a, double h, double v) { if (a < SY || h > v) SY = a; else if (a + h > SY + v) SY = a + h - v; }   /* (scrollIntoView, nearest; V: how much of the list is seen) */
static double line_y(int r, double *h)   /* (where the icon view's line R begins, how tall it is: measured as far as it) */
{
	while ((int)GY->len <= r + 1) { guint n = GY->len; grid_measure(n ? g_array_index(GY, double, n - 1) + 1 : 1); if (GY->len == n) return -1; } double a = g_array_index(GY, double, r); *h = g_array_index(GY, double, r + 1) - a - Z(N.g_gap[0]); return a;
}
static void row_see(int i)
{
	if (!i && !nlnk()) { SY = 0; return; }   /* (a group's heading above the first is seen too) */
	if (VIEW == 0) y_see(TOPH + LTOP + row_y(i), row_h(i), PH - HEADH); else if (GCOLS) { double h, a = (grid_measure(0), line_y(line_of(i + nlnk()), &h)); if (a >= 0) y_see(TOPH + a, h, PH); }
}
static int ent_i(const char *n) { for (int i = 0; n && i < RN; i++) if (!strcmp(RE(i)->n, n)) return i; return -1; }
static void keys_to(int i, int how) { set_s(&CUR, RE(i)->n); CURF = CURV = how ? SELV : 0; }   /* (how: they went there without choosing it) */
static void sel_one(int i) { sel_new(); sel_add(RE(i)->n); set_s(&ANCHOR, RE(i)->n); keys_to(i, 0); g_clear_pointer(&SAY, g_free); }
/* ---- (xkeys165.js) where the keys are: the row they were last at, while it is chosen, or nothing is, or they were moved without choosing; else the last one chosen */
static int key_at(void) { if (CUR && ((CURF && CURF == SELV) || !g_hash_table_size(SEL) || sel_has(CUR))) { int i = ent_i(CUR); if (i >= 0) return i; } return g_hash_table_size(SEL) ? ent_i(sel_last()) : -1; }
static GString *TYPED; static gint64 TYPEDT;   /* (the letters typed within a second of each other) */
enum { K_ONE, K_TO, K_ADD, K_SEE };   /* the row is chosen alone; the range from the anchor; that range too; none of it, only gone to */
static int key_can(int i) { return !RE(i)->bad || !is_disk(F->path); }   /* (in a place on the disk the keys pass over what cannot be opened, as in the page) */
static void key_put(int i, int how)
{
	int from = key_at(); LF = 0; if (how == K_TO || how == K_ADD) { int x = g_hash_table_size(SEL) && ANCHOR && (sel_has(ANCHOR) || (XKA && !strcmp(XKA, ANCHOR) && from >= 0 && CUR && !strcmp(RE(from)->n, CUR))) ? ent_i(ANCHOR) : -1; if (x < 0) x = from < 0 ? i : from;
		set_s(&ANCHOR, RE(x)->n); set_s(&XKA, ANCHOR); if (how == K_TO) sel_new(); for (int k = MIN(x, i); k <= MAX(x, i); k++) if (key_can(k)) sel_add(RE(k)->n); if (how == K_ADD) SELV++; }
	else if (how == K_ONE) { sel_new(); sel_add(RE(i)->n); set_s(&ANCHOR, RE(i)->n); }
	keys_to(i, how == K_SEE); if (how != K_SEE) g_clear_pointer(&SAY, g_free); row_see(i);
}
/* the arrows: from row I, D lines on (the icon views' lines are GCOLS wide). In groups the column is kept where a line has one, and a group's last line is
   stopped at before the next group (xgroup165.js step). FAR: as far as it goes, for a page of them */
static int key_step(int i, int d, int far)
{
	const int c = VIEW ? MAX(1, GCOLS) : 1, o = VIEW ? nlnk() : 0, n = RN; if (i < 0) return 0;
	if (c > 1 && GL) { GPtrArray *L = g_ptr_array_new(); for (guint k = 0; k < GL->len; k++) { Grp *q = g_ptr_array_index(GL, k); if (!q->shut) g_ptr_array_add(L, q); } int g = 0, m = L->len;
		#define G(x) ((Grp *)g_ptr_array_index(L, x))
		while (g < m && i >= G(g)->s + G(g)->n) g++; if (g < m) { const int col = (i - G(g)->s) % c; for (int k = ABS(d); k; k--) { const int p = i - G(g)->s, e = G(g)->n - 1, row = p / c;
			if (d > 0) { if (row < e / c) i = G(g)->s + MIN(e, (row + 1) * c + col); else if (g + 1 < m) { g++; i = G(g)->s + MIN(col, G(g)->n - 1); } else { if (far) i = n - 1; break; } }
			else if (row) i = G(g)->s + (row - 1) * c + col; else if (g) { g--; const int l = G(g)->n - 1; i = G(g)->s + MIN(l, l / c * c + col); } else { if (far) i = 0; break; } } }
		#undef G
		g_ptr_array_unref(L); return i; }
	const int t = i + o + d * c; if (t < o) return far ? 0 : i; if (t < o + n) return t - o; return far || (i + o) / c < (n - 1 + o) / c ? n - 1 : i;
}
/* (the same in a place on the disk: D rows on of those the keys stop at. None: -1) */
static int key_walk(int i, int d) { const int s = d < 0 ? -1 : 1; int at = i >= 0 && i < RN && key_can(i) ? i : -1; for (int k = i + s, left = ABS(d); left && k >= 0 && k < RN; k += s) if (key_can(k)) { at = k; left--; } return at; }
static int key_page(void)
{
	double h = RN ? row_h(0) + (GL || nlnk() ? 0 : B() / 2) : ROWH, v = PH - HEADH;   /* (the page's first row, under the headings' line, is half of that line taller) */ if (VIEW) { v = PH; grid_measure(0); h = 0; if (RN) line_y(line_of(nlnk()), &h); h = fmax(1, h + Z(N.g_gap[0])); }   /* (the first file's line, as the page measures one) */ return MAX(1, (int)floor(v / h) - 1);
}
/* a name as it is compared with what is typed: whole first (Й is not И), then without its accents (e finds É) */
static char *key_low(const char *s, int bare)
{
	char *n = g_utf8_normalize(s, -1, bare ? G_NORMALIZE_NFKD : G_NORMALIZE_NFC); if (!n) return g_strdup(""); if (bare) { GString *g = g_string_new(NULL); for (const char *p = n; *p; p = g_utf8_next_char(p)) if (!g_unichar_ismark(g_utf8_get_char(p))) g_string_append_unichar(g, g_utf8_get_char(p)); g_free(n); n = g_string_free(g, FALSE); } char *l = g_utf8_strdown(n, -1); g_free(n); return l;
}
static int typing(void) { return TYPED && TYPED->len && g_get_monotonic_time() - TYPEDT <= (gint64)XK[0] * 1000; }
static void key_type(gunichar ch)
{
	if (!TYPED) TYPED = g_string_new(NULL); if (!typing()) g_string_truncate(TYPED, 0); TYPEDT = g_get_monotonic_time(); g_string_append_unichar(TYPED, ch); const int n = RN; if (!n) return;
	/* (one letter, or it again: the next name after this one; more of them: this one too, if it still fits) */
	char *l = key_low(TYPED->str, 0); int same = 1; for (const char *p = l; *p; p = g_utf8_next_char(p)) same &= g_utf8_get_char(p) == g_utf8_get_char(l); g_free(l);
	char one[8] = ""; one[g_unichar_to_utf8(ch, one)] = 0; const int ka = key_at(), at = ka >= 0 && key_can(ka) ? ka : -1, from = MAX(at, same ? -1 : 0); int hit = -1;
	for (int bare = 0; bare < 2 && hit < 0; bare++) { char *w = key_low(same ? one : TYPED->str, bare); for (int j = same; *w && j <= n; j++) { const int x = (from + j) % n; if (!key_can(x)) continue; char *v = key_low(RE(x)->v, bare); const int y = g_str_has_prefix(v, w); g_free(v); if (y) { hit = x; break; } } g_free(w); }
	if (hit >= 0) key_put(hit, K_ONE);
}
static void type_end(void) { if (TYPED) g_string_truncate(TYPED, 0); }
static void sel_click(int i, guint st)
{
	Ent *e = RE(i); int a = ent_i(ANCHOR), ctrl = (st & GDK_CONTROL_MASK) && !(st & GDK_SHIFT_MASK); type_end(); if (ctrl) set_s(&XKA, e->n);
	if ((st & GDK_SHIFT_MASK) && a >= 0) { sel_new(); for (int k = MIN(a, i); k <= MAX(a, i); k++) sel_add(RE(k)->n); keys_to(i, 0); }
	else if (st & GDK_CONTROL_MASK) { if (!g_hash_table_remove(SEL, e->n)) sel_add(e->n); set_s(&ANCHOR, e->n); keys_to(i, 1); CURV = 0; }
	else sel_one(i);
	g_clear_pointer(&SAY, g_free);
}
/* ---- the keyboard in the places at the left (xside165.js, xkeys165.js): the headings and the places are one tree */
static int side_ok(int i) { return i >= 0 && i < (int)SI->len && ((SItem *)g_ptr_array_index(SI, i))->k != S_NOTE; }
static void side_at(int i) { if (!side_ok(i)) return; g_free(SFK); SFK = si_key(g_ptr_array_index(SI, i)); double y = Z(N.side_pad[0]), h; for (int k = 0; k < i; k++) y += si_h(g_ptr_array_index(SI, k)); h = si_h(g_ptr_array_index(SI, i)); if (y < SSY) SSY = y; else if (y + h > SSY + SIDE_V) SSY = y + h - SIDE_V; }
static void side_in(void)   /* (F6: the place shown, else where it was, else the first place) */
{
	int to = -1; for (int i = 0; i < (int)SI->len && to < 0; i++) { SItem *s = g_ptr_array_index(SI, i); if (s->k == S_GO && F && path_eq(s->p, F->path)) to = i; } if (to < 0) to = si_at(); for (int i = 0; i < (int)SI->len && to < 0; i++) if (side_ok(i) && ((SItem *)g_ptr_array_index(SI, i))->k != S_SEC) to = i; if (to < 0) to = 0; FOC = FO_SIDE; side_at(to);
}
static int side_level(int i) { SItem *s = g_ptr_array_index(SI, i); return s->k == S_SEC ? 1 : 2 + s->deep; }
static void side_act(int i);
static int side_key(guint k)
{
	int i = si_at(), n = SI->len; if (i < 0) { side_in(); i = si_at(); if (i < 0) return 0; } SItem *s = g_ptr_array_index(SI, i); int to = -1; const int sec = s->k == S_SEC;
	if (k == GDK_KEY_Down) { for (to = i + 1; to < n && !side_ok(to); to++) ; if (to >= n) to = i; } else if (k == GDK_KEY_Up) { for (to = i - 1; to >= 0 && !side_ok(to); to--) ; if (to < 0) to = i; } else if (k == GDK_KEY_Home) to = 0; else if (k == GDK_KEY_End) { for (to = n - 1; to > 0 && !side_ok(to); to--) ; }
	else if (k == GDK_KEY_Right) { if (s->tw == 1) { if (sec) sec_turn(s->sec); else node_turn(s); } else if (s->tw == 2 && i + 1 < n && side_ok(i + 1) && side_level(i + 1) > side_level(i)) to = i + 1; }
	else if (k == GDK_KEY_Left) { if (s->tw == 2) { if (sec) sec_turn(s->sec); else node_turn(s); } else if (!sec) for (int q = i - 1; q >= 0; q--) if (side_ok(q) && side_level(q) < side_level(i)) { to = q; break; } }
	else if (sec && (k == GDK_KEY_Return || k == GDK_KEY_space)) sec_turn(s->sec); else if (k == GDK_KEY_Return) { if (s->k != S_OFF) { FOC = FO_LIST; side_act(i); } } else return 0;
	if (to >= 0) side_at(to); return 1;
}
/* ---- the groups folded and unfolded, and the keyboard among their headings */
static void head_see(int i)
{
	double a, h = GHH; if (VIEW == 0) a = TOPH + LTOP + i * GHH + ((Grp *)g_ptr_array_index(GL, i))->s * ROWH + rx(((Grp *)g_ptr_array_index(GL, i))->s); else { int r = -1; grid_measure(0); for (guint k = 0; k < GLN->len; k++) if (g_array_index(GLN, GLine, k).g == i) r = k; a = r < 0 ? -1 : line_y(r, &h); if (a < 0) return; a += TOPH; } y_see(a, h, VIEW ? PH : PH - HEADH);
}
static void head_to(int i) { if (!GL || i < 0 || i >= (int)GL->len) return; set_s(&GFOC, ((Grp *)g_ptr_array_index(GL, i))->id); FOC = FO_HEAD; head_see(i); }
static void grp_fold(int only, int shut, int key)   /* (ONLY: that one, or all: -1. KEY: by the keyboard, which stays at the heading; else the list has it) */
{
	if (!GL) return; const double was = SY; for (guint i = 0; i < GL->len; i++) { Grp *g = g_ptr_array_index(GL, i); if ((only >= 0 && (int)i != only) || g->shut == !!shut) continue; if (shut) for (int k = 0; k < g->n; k++) g_hash_table_remove(SEL, RE(g->s + k)->n);   /* (what is folded away is not chosen: Delete never takes what is not seen) */ shut_set(g->id, shut); }
	char *id = only >= 0 ? g_strdup(((Grp *)g_ptr_array_index(GL, only))->id) : NULL; grp_keep(); arrange(); view_reset(); SY = was; if (id) set_s(&GFOC, id); FOC = key && id ? FO_HEAD : FO_LIST; g_free(id); redraw();
}
static void grp_by(int by) { if (!F || apart(F->path) || deep() || by == GBY) return; GBY = by; shut_clear(); g_clear_pointer(&GFOC, g_free); FOC = FO_LIST; grp_keep(); arrange(); view_reset(); SY = 0; lnk_clear(); redraw(); }
static int head_key(guint k)
{
	int i = grp_i(GFOC), n = GL ? (int)GL->len : 0; if (i < 0) { FOC = FO_LIST; return 0; } Grp *g = g_ptr_array_index(GL, i);
	if (k == GDK_KEY_Down) head_to(MIN(n - 1, i + 1)); else if (k == GDK_KEY_Up) head_to(MAX(0, i - 1)); else if (k == GDK_KEY_Home) head_to(0); else if (k == GDK_KEY_End) head_to(n - 1);
	else if (k == GDK_KEY_Return || k == GDK_KEY_space) grp_fold(i, !g->shut, 1); else if (k == GDK_KEY_Left) { if (!g->shut) grp_fold(i, 1, 1); } else if (k == GDK_KEY_Right) { if (g->shut) grp_fold(i, 0, 1); } else if (k == GDK_KEY_Escape) FOC = FO_LIST; else return 0;
	return 1;
}
/* ---- the columns (xlist165.js): kept for the account (bd95xcol), for every folder */
static const char *const XCK[4] = { "name", "date", "type", "size" };
static void col_read(void) { RuiJ *o = ls_get("bd95xcol"), *x = rui_jprop(o, "x"); XCON = 0; for (int c = 0; c < 4; c++) { double v = rui_jtype(x) == 5 ? rui_jnum(x, XCK[c], 0) : 0; XC[c] = v >= XLC[0] && v <= XLC[1] ? (int)lround(v) : 0; XCON |= XC[c] > 0; } rui_jfree(o); }
static void col_keep(void)
{
	GString *g = g_string_new("{"); for (int c = 0; c < 4; c++) if (XC[c]) g_string_append_printf(g, "%s\"%s\":%d", g->len > 1 ? "," : "", XCK[c], XC[c]); g_string_append_c(g, '}'); int c = ls_put("bd95xcol", XCON ? g->str : NULL); note("columns %s kept %d", XCON ? g->str : "standard", c); g_string_free(g, TRUE);
}
static void col_now(int *w) { for (int c = 0; c < 4; c++) w[c] = no_col(c) ? XC[c] : XCON && XC[c] ? XC[c] : MAX((int)XLC[0], (int)lround(COLW[c] / RUI.z)); }   /* (the widths as they are drawn, taken when the first one is sized) */
static void col_set(const int *w) { for (int c = 0; c < 4; c++) XC[c] = w[c]; XCON = 1; EACH_PANE(COLS_OK = 0); redraw(); }
static int DC_W[4], DC_MOVED; static double DC_X;
static void col_drag(double x) { double d = (x - DC_X) / RUI.z; if (!DC_MOVED && fabs(d) < 3) return; DC_MOVED = 1; int w[4]; memcpy(w, DC_W, sizeof w); w[DC_I] = (int)lround(fmin(XLC[1], fmax(XLC[0], DC_W[DC_I] + d))); col_set(w); }
/* (a double click: as wide as the longest of all its rows and its heading. The page's never makes one narrower that is wider than that, as it measures the
   edge itself with the heading: HANDOFF, 2026-12-30) */
static void col_fit(int c)
{
	int w[4]; col_now(w); char *t = head(c); double m = tw(t, N.tb_fs[0], (int)N.th_w[0]) + Z(14), pad = Z(N.td_pad[1] + N.td_pad[3] + 2), best = 0; g_free(t);
	for (int i = 0; i < RN; i++) { Ent *e = RE(i); char *q = c ? cell(e, c) : NULL; double f = fastw(q ? q : e->v, N.tb_fs[0]) + (!c && e->sub ? fastw(e->sub, N.tb_fs[0] / 1.2) : 0) + (!c && e->mark ? fastw(e->mark, N.tb_fs[0]) : 0); if (f > best * .97) { double x; if (c) x = tw(q, N.tb_fs[0], 400); else { Line n = name_line(e); x = n.w; g_object_unref(n.l); } best = fmax(best, f); m = fmax(m, x + pad); } g_free(q); }
	if (!c) for (int i = 0; i < nlnk(); i++) { Line n = lnk_name(LN(i)); m = fmax(m, Z(N.lb_w[0]) + n.w + pad); g_object_unref(n.l); } else if (c == 2 && nlnk()) m = fmax(m, tw("Shortcut", N.tb_fs[0], 400) + pad);
	w[c] = (int)fmin(XLC[1], fmax(XLC[0], ceil(m / RUI.z))); col_set(w); col_keep();
}
static Path *MN_AT; static guint MN_P;   /* (the folder and the pane a menu was opened for: what is chosen in it is done there or not at all, never to a folder that came meanwhile) */
static void menu_for(void) { if (MN_AT) g_ptr_array_unref(MN_AT); MN_AT = F ? path_dup(F->path) : NULL; MN_P = PP->ID; }
static int menu_ok(void) { return F && MN_AT && MN_P == PP->ID && path_eq(MN_AT, F->path); }
static void sort_pick(int i, void *d) { (void)d; if (!menu_ok()) return; if (i >= 0 && i < 4) sort_to(i, i == 1 || i == 3 ? -1 : 1); else if (i >= 6) grp_by(i - 6); }
static void view_to(int v) { XVIEW = NEWVIEW = v; SY = 0; lnk_clear(); view_reset(); redraw(); }
static void view_pick(int i, void *d) { (void)d; if (!menu_ok()) return; if (i >= 0 && i < 2) view_to(i); }
static void list_open(Hit *h, const FKey *k, int n, const char *pre, int cur, int noff, void (*cb)(int, void *))
{
	menu_for(); RuiMenuItem m[16] = { 0 }; char *t[8]; g_assert(n <= 8); for (int i = 0; i < n; i++) { t[i] = g_strconcat(pre, rui_tr(k[i].t), NULL); m[i].label = t[i]; m[i].icon = i == cur ? "✓" : ""; m[i].off = i == noff; }
	const int own = n; if (k == SORTS) { m[n++].sep = 1; m[n].label = "Group by"; m[n++].off = 1; for (int i = 0; i < GR_ALL; i++) { m[n].label = gr_label(i); m[n++].icon = i == gby() ? "✓" : ""; } }   /* (the page's list has its groups in its lower half) */
	int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); rui_menu(DA, ox + h->x, oy + h->y + h->h, NULL, m, n, cb, NULL); for (int i = 0; i < own; i++) g_free(t[i]); redraw();
}
/* a favourite's menu (files25.js drawSide): Open, Open file location, Remove from favourites */
static GPtrArray *FM_DO; static Path *FM_P; static int FM_DIR;
static void side_read(void);
static void fav_remove(Path *p)   /* (favToggle: the account's list read again, and written without it; the others stay as they are) */
{
	char *k = path_join(p, "\\"); RuiJ *o = ls_get("bd95fav"), *l = rui_jprop(o, "x"); GString *v = g_string_new("["); int had = 0;
	for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; { Path *q = path_canon(path_of(t)); char *w = path_join(q, "\\"); int same = !strcmp(w, k); g_free(w); g_ptr_array_unref(q); if (same) { had = 1; continue; } } if (v->len > 1) g_string_append_c(v, ','); jesc(v, t); }
	g_string_append_c(v, ']'); rui_jfree(o); if (had) { int c = ls_put("bd95fav", v->str); note("favourite removed, kept %d", c); if (c != 200) say(1, "%s", rui_tr("The favourites could not be saved.")); } g_free(k); g_string_free(v, TRUE); side_read();
}
static void fav_pick(int i, void *d)
{
	(void)d; if (i < 0 || !FM_DO || i >= (int)FM_DO->len) return; const char *w = g_ptr_array_index(FM_DO, i); Path *p = path_dup(FM_P);
	if (*w == 'o') { if (FM_DIR) go(p, 1); else open_file(p); } else if (*w == 'l') { char *n = g_strdup(PN(p, p->len - 1)); g_ptr_array_set_size(p, p->len - 1); go_sel(p, 1, n); g_free(n); } else fav_remove(p);
	g_ptr_array_unref(p);
}
static void fav_menu(SItem *s, double x, double y)
{
	RuiMenuItem m[3] = { 0 }; int n = 0; if (!FM_DO) FM_DO = g_ptr_array_new(); g_ptr_array_set_size(FM_DO, 0); if (FM_P) g_ptr_array_unref(FM_P); FM_P = path_dup(s->p); FM_DIR = s->k == S_GO;
	if (s->k != S_GONE) { m[n].label = rui_tr("Open"); m[n++].icon = "↗"; g_ptr_array_add(FM_DO, "o"); }
	if (s->k == S_FILE) { m[n].label = rui_tr("Open file location"); m[n++].icon = "📂"; g_ptr_array_add(FM_DO, "l"); }
	m[n].label = rui_tr("Remove from favourites"); m[n++].icon = "☆"; g_ptr_array_add(FM_DO, "r"); rui_menu(DA, x, y, s->t, m, n, fav_pick, NULL); redraw();
}
/* the menu of a place, or of a folder under one (xside165.js): Open, Open in new tab, a favourite or not any more, Properties. Of one in a hidden folder Open alone; Recent has none */
static void tab_new(Path *at); static Path *PM_P; static int PM_FAV;   /* (what its row said: the favourites may be read again while it is open) */
static void fav_add(Path *p)   /* (favToggle: put at the end of the account's list, which is read again first) */
{
	int got, had = 0; char *k = path_join(p, "\\"); RuiJ *o = ls_read("bd95fav", &got), *l = rui_jprop(o, "x"); GString *v = g_string_new("["); for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; had |= !strcmp(t, k); if (v->len > 1) g_string_append_c(v, ','); jesc(v, t); }
	rui_jfree(o); if (got && !had) { if (v->len > 1) g_string_append_c(v, ','); jesc(v, k); g_string_append_c(v, ']'); got = ls_put("bd95fav", v->str) == 200; note("favourite added, kept %d", got); } if (!got) say(1, "%s", rui_tr("The favourites could not be saved.")); g_free(k); g_string_free(v, TRUE); side_read();
}
static int is_fav(Path *p) { for (guint i = 0; i < FAVS->len; i++) if (path_eq(((Fav *)g_ptr_array_index(FAVS, i))->p, p)) return 1; return 0; }
static void place_pick(int i, void *d) { (void)d; if (!PM_P) return; Path *p = path_dup(PM_P); if (i == 0) go(p, 1); else if (i == 1) tab_new(p); else if (i == 3) { if (PM_FAV) fav_remove(p); else fav_add(p); } g_ptr_array_unref(p); }
static void place_menu(SItem *s, double x, double y)
{
	if (s->k != S_GO || !s->nk) return; if (PM_P) g_ptr_array_unref(PM_P); PM_P = path_dup(s->p); char *ln = path_line(PM_P); const int fav = PM_FAV = is_fav(PM_P), named = ln != NULL; g_free(ln); RuiMenuItem m[5] = { { .label = rui_tr("Open"), .icon = "📂" }, { .label = rui_tr("Open in new tab") }, { .sep = 1 }, { .label = rui_tr(fav ? "Remove from favourites" : "Add to favourites"), .icon = "⭐", .off = PM_P->len < 2 || !named }, { .label = rui_tr("Properties"), .off = 1 } };
	rui_menu(DA, x, y, s->t, m, is_disk(PM_P) ? 1 : 5, place_pick, NULL); redraw();
}
/* a shortcut's menu (files25.js lnkWire): Open, Remove from desktop, Pin to taskbar or Unpin from taskbar */
static char *LM_CELL; static const char *LM_DO[3];
static void lnk_pick(int i, void *d) { (void)d; if (i < 0 || i > 2 || !LM_DO[i]) return; for (guint k = 0; k < LNK->len; k++) { Lnk *l = g_ptr_array_index(LNK, k); if (!strcmp(l->cell, LM_CELL)) { lnk_ask(LM_DO[i], l); return; } } }
static void lnk_menu(Lnk *l, double x, double y)
{
	RuiMenuItem m[3] = { 0 }; int n = 0; memset(LM_DO, 0, sizeof LM_DO); g_free(LM_CELL); LM_CELL = g_strdup(l->cell); m[n].label = "Open"; m[n].icon = "↗"; LM_DO[n++] = "open";
	if (l->rm) { m[n].label = "Remove from desktop"; m[n].icon = "➖"; LM_DO[n++] = "remove"; }
	if (l->k) { RuiJ *s = rui_get("/api/desktop/settings"), *p = rui_jprop(s, "pins"); int on = 0; for (int i = 0; i < rui_jlen(p); i++) { const char *k = rui_jsval(rui_jat(p, i)); on |= k && !strcmp(k, l->k); } rui_jfree(s); m[n].label = on ? "Unpin from taskbar" : "Pin to taskbar"; m[n].icon = ""; LM_DO[n++] = on ? "pin0" : "pin1"; }
	rui_menu(DA, x, y, l->e.v, m, n, lnk_pick, NULL); redraw();
}
/* the folders in one on the way (a › pressed), or the ones behind the "…": a menu of them, the one on the way ticked. A menu holds CM_MAX of them; the rest are one press further, in the folder */
#define CM_MAX 22
static GPtrArray *CM_P; static double CM_X, CM_Y;
static void crumb_pick(int i, void *d) { (void)d; if (CM_P && i >= 0 && i < (int)CM_P->len) { Path *p = path_dup(g_ptr_array_index(CM_P, i)); go(p, 1); g_ptr_array_unref(p); } }
static void crumb_menu(GPtrArray *l, const char *on, Path *more, const char *icon)   /* (l: of Kid) */
{
	RuiMenuItem m[CM_MAX + 1]; memset(m, 0, sizeof m); char *t = NULL; int n = 0; if (CM_P) g_ptr_array_unref(CM_P); CM_P = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref);
	for (guint i = 0; i < l->len && n < CM_MAX; i++) { Kid *k = g_ptr_array_index(l, i); m[n].label = k->n; m[n].raw = 1; m[n++].icon = on && !strcmp(PN(k->p, k->p->len - 1), on) ? "✓" : icon; g_ptr_array_add(CM_P, path_dup(k->p)); }
	if (l->len > CM_MAX) { t = words_n("{n} more…", l->len - CM_MAX); m[n].raw = 1; m[n++].label = t; g_ptr_array_add(CM_P, path_dup(more)); }
	int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); rui_menu(DA, ox + CM_X, oy + CM_Y, NULL, m, n, crumb_pick, NULL); g_free(t); redraw();
}
typedef struct { Path *p; char *on, *err; GPtrArray *l; guint gen; } CJob;
static gboolean crumb_done(gpointer d)
{
	CJob *j = d; if (j->gen == CM_GEN) { char *nm = shown(p_name(j->p)); if (!j->l) { char *w = words("“{a}” could not be read.", "a", nm, NULL); say(1, "%s%s%s", w, *j->err ? " " : "", j->err); g_free(w); } else if (!j->l->len) { char *w = words("There are no folders in “{a}”.", "a", nm, NULL); say(0, "%s", w); g_free(w); } else crumb_menu(j->l, j->on, j->p, "📁"); g_free(nm); }
	if (j->l) g_ptr_array_unref(j->l); g_ptr_array_unref(j->p); g_free(j->on); g_free(j->err); g_free(j); return G_SOURCE_REMOVE;
}
static gpointer crumb_run(gpointer d) { CJob *j = d; j->l = dirs_read(j->p, &j->err); g_idle_add(crumb_done, j); return NULL; }
static void crumb_list(Hit *h)
{
	CM_X = h->x; CM_Y = h->y + h->h; if (h->i >= (int)WAY->len) return;
	if (h->k == H_DOTS) { GPtrArray *l = g_ptr_array_new_with_free_func(kid_free); for (int i = WCUT - 1; i >= 0; i--) { Kid *k = g_new0(Kid, 1); k->p = path_dup(g_ptr_array_index(WAY, i)); k->n = shown(p_name(k->p)); g_ptr_array_add(l, k); } if (l->len) crumb_menu(l, NULL, ((Kid *)g_ptr_array_index(l, l->len - 1))->p, "📁"); g_ptr_array_unref(l); return; }
	CJob *j = g_new0(CJob, 1); j->gen = ++CM_GEN; j->p = path_dup(g_ptr_array_index(WAY, h->i)); if (h->i + 1 < (int)WAY->len) { Path *q = g_ptr_array_index(WAY, h->i + 1); j->on = g_strdup(PN(q, q->len - 1)); } g_thread_unref(g_thread_new("way", crumb_run, j));
}
/* the groups' own menu, from a heading, the menu of an empty place and the ⋯ menu */
static int GM_X, GM_Y;
static void grp_pick(int i, void *d) { (void)d; if (!menu_ok()) return; if (i >= 0 && i < GR_ALL) grp_by(i); else if (i > GR_ALL) grp_fold(-1, i == GR_ALL + 1, 0); }
static void grp_menu(int x, int y)
{
	menu_for(); RuiMenuItem m[8] = { 0 }; int n = 0, open = 0, shut = 0; for (guint i = 0; GL && i < GL->len; i++) { if (((Grp *)g_ptr_array_index(GL, i))->shut) shut = 1; else open = 1; } for (int i = 0; i < GR_ALL; i++) { m[n].label = gr_label(i); m[n++].icon = i == gby() ? "✓" : ""; }
	m[n++].sep = 1; m[n].label = "Fold all groups"; m[n++].off = !open; m[n].label = "Unfold all groups"; m[n++].off = !shut; rui_menu(DA, x, y, rui_tr("Group by"), m, n, grp_pick, NULL); rui_menu_first(); redraw();
}
static gboolean grp_menu_soon(gpointer d) { (void)d; grp_menu(GM_X, GM_Y); return G_SOURCE_REMOVE; }   /* (the menu it was chosen in is closed first) */
static char *grp_said(void) { if (!gby()) return g_strdup(rui_tr("Group by…")); return words("Group by: {a}…", "a", rui_tr(gr_label(gby())), NULL); }
/* the menu of a hidden file that stays locked: why, and nothing to choose (hid165.js row) */
static void why_menu(Ent *e, int x, int y) { RuiMenuItem m = { .label = HID_WHY[e->bad], .icon = "🔒", .off = 1 }; rui_menu(DA, x, y, e->v, &m, 1, NULL, NULL); redraw(); }
/* the menu of an empty place (files25.js ctx): the page's rows in the page's order; what is not native yet is greyed (Track NF's steps 2 and 3) */
enum { EM_NO, EM_LIST, EM_ICONS, EM_COLS, EM_GROUP, EM_DIR, EM_FIRST, EM_ALL, EM_AGAIN, EM_HID, EM_NEWD, EM_NEWF, EM_UNDO, EM_SORT }; static int EM_DO[48];
static void again(void); static void make_new(int dir); static void undo(void); static void rename_it(void);
static void empty_pick(int i, void *d)
{
	(void)d; if (i < 0 || i >= (int)G_N_ELEMENTS(EM_DO) || !menu_ok()) return; const int k = EM_DO[i];
	if (k == EM_LIST || k == EM_ICONS) view_to(k == EM_ICONS); else if (k == EM_COLS) { memset(XC, 0, sizeof XC); XCON = 0; EACH_PANE(COLS_OK = 0; SX = 0); col_keep(); redraw(); } else if (k == EM_GROUP) g_idle_add(grp_menu_soon, NULL); else if (k == EM_DIR) sort_to(SK, -SD);
	else if (k == EM_FIRST) { FFIRST = !FFIRST; int c = ls_put("bd95xfold", FFIRST ? "true" : "false"); note("folders first %d kept %d", FFIRST, c); EACH_PANE(if (F) { order(); arrange(); view_reset(); }); redraw(); }
	else if (k == EM_ALL) { char *v = g_strdup_printf("[\"%s\",%d,\"%s\"]", SORTS[SK].k, SD, gr_key(gby())); int c = ls_put("bd95xsortdef", v); note("order for all %s kept %d", v, c); g_free(v); if (c == 200) say(0, "%s", rui_tr("Folders you have not sorted yourself use this order now (Downloads still opens newest first unless you sort it).")); }
	else if (k == EM_NEWD || k == EM_NEWF) make_new(k == EM_NEWD); else if (k == EM_UNDO) undo(); else if (k == EM_HID) hid_turn(!HIDDEN, 1); else if (k == EM_AGAIN) again(); else if (k >= EM_SORT) { const int q = k - EM_SORT; sort_to(q, q == SK ? SD : q == 1 || q == 3 ? -1 : 1); }
}
static void empty_menu(int x, int y)
{
	menu_for(); RuiMenuItem m[48]; memset(m, 0, sizeof m); memset(EM_DO, 0, sizeof EM_DO); int n = 0; const int rc = is_recent(F->path); char *by[4], *g = grp_said(), *w = p_show(F->path), *t = shown(w); g_free(w); GM_X = x; GM_Y = y;
	#define ROW(L, I, K, OFF, DO) do { m[n].label = L; m[n].icon = I; m[n].key = K; m[n].off = OFF; EM_DO[n++] = DO; } while (0)
	#define SEP do { m[n++].sep = 1; } while (0)
	/* (a place on the disk: files25.js rCtx) */
	if (is_disk(F->path)) { char *l = shown(PN(F->path, 3)); ROW("Paste", NULL, "Ctrl+V", 1, 0); ROW("New folder", NULL, NULL, 1, 0); ROW("Open in Terminal", "⬛", NULL, 1, 0); SEP; ROW("Refresh", NULL, "F5", 0, EM_AGAIN); if (XCON) ROW("Standard column widths", "↔", NULL, 0, EM_COLS); ROW("Properties", NULL, NULL, 1, 0); rui_menu(DA, x, y, l, m, n, empty_pick, NULL); g_free(l); g_free(g); g_free(t); redraw(); return; }
	ROW("New folder", NULL, NULL, !can_make(), EM_NEWD); ROW("New file", NULL, NULL, !can_make(), EM_NEWF); ROW("New…", "➕", NULL, 1, 0); if (!rc) ROW("Open in Terminal", "⬛", NULL, 1, 0); SEP; ROW("Paste", NULL, "Ctrl+V", 1, 0); ROW("Copy in from…", "📥", NULL, 1, 0); ROW("Import a folder…", "📂", NULL, 1, 0); ROW("Add a cloud…", "☁️", NULL, 1, 0); { Path *k = path_home("DESKTOP"); if (path_eq(k, F->path)) ROW("Desktop icons…", "🖥️", NULL, 1, 0); g_ptr_array_unref(k); } ROW("Undo", NULL, "Ctrl+Z", !can_undo(), EM_UNDO); SEP;
	ROW("View as details", VIEW ? NULL : "✓", NULL, 0, EM_LIST); ROW("View as icons", VIEW ? "✓" : NULL, NULL, 0, EM_ICONS); ROW("View as thumbnails", NULL, NULL, 1, 0); if (!VIEW && XCON) ROW("Standard column widths", "↔", NULL, 0, EM_COLS); if (hid_can()) ROW("Show hidden files", HIDDEN ? "✓" : NULL, "Ctrl+H", 0, EM_HID); SEP;
	for (int i = 0; i < 4; i++) { char *l = g_ascii_strdown(SORTS[i].t, -1); by[i] = g_strconcat("Sort by ", l, NULL); g_free(l); ROW(by[i], i == SK ? "✓" : NULL, NULL, rc, EM_SORT + i); } ROW(g, "🗂️", NULL, rc || deep(), EM_GROUP); ROW(SD > 0 ? "Descending order" : "Ascending order", NULL, NULL, rc, EM_DIR);
	ROW("Folders first", FFIRST ? "✓" : NULL, NULL, 0, EM_FIRST); ROW("Use this order for all folders", NULL, NULL, rc, EM_ALL); SEP; ROW("Refresh", NULL, "F5", 0, EM_AGAIN); ROW("Find duplicates…", "🧬", NULL, 1, 0); ROW("Folder properties", NULL, NULL, 1, 0);
	#undef ROW
	#undef SEP
	rui_menu(DA, x, y, t, m, n, empty_pick, NULL); for (int i = 0; i < 4; i++) g_free(by[i]); g_free(g); g_free(t); redraw();
}
/* the ⋯ menu: what has no room, then what is only there. What is not native yet is there as in the page, greyed */
static int MM_DO[48]; static void split_turn(void); enum { MM_SORT = 100, MM_VIEW = 200, MM_DIR = 300, MM_GROUP, MM_HID, MM_SPLIT, MM_CMD = 400 }; static void cmd_do(const char *k);
static void more_pick(int i, void *d) { (void)d; if (i < 0 || i >= (int)G_N_ELEMENTS(MM_DO) ) return; int k = MM_DO[i]; if (k == MM_HID) hid_turn(!HIDDEN, 1); else if (k == MM_SPLIT) split_turn(); else if (!menu_ok()) return; else if (k >= MM_CMD) cmd_do(CMDS[k - MM_CMD].k); else if (k == MM_GROUP) g_idle_add(grp_menu_soon, NULL); else if (k == MM_DIR) sort_to(SK, -SD); else if (k >= MM_VIEW) view_pick(k - MM_VIEW, NULL); else if (k >= MM_SORT) sort_to(k - MM_SORT, k - MM_SORT == 1 || k - MM_SORT == 3 ? -1 : 1); }
static void more_menu(Hit *h)
{
	menu_for(); RuiMenuItem m[48]; memset(m, 0, sizeof m); char *own[48]; int n = 0, no = 0, rc = F && apart(F->path); memset(MM_DO, 0, sizeof MM_DO);
	static const char *const G[] = { "nf nt", "cu cp ps rn dl", "un zp xscan", NULL }; 
	for (int g = 0; G[g]; g++) { char **v = g_strsplit(G[g], " ", -1); int had = n; for (int i = 0; v[i]; i++) for (guint c = 0; c < G_N_ELEMENTS(CMDS); c++) if (!strcmp(CMDS[c].k, v[i]) && in_words(STOWED, v[i])) { char *t = tr_btn(CMDS[c].t), *sp = strchr(t, ' '); if (sp) *sp = 0; own[no++] = t; m[n].icon = t; m[n].label = sp ? sp + 1 : t; for (guint q = 0; q < G_N_ELEMENTS(BKEYS); q++) if (!strcmp(BKEYS[q].k, v[i])) m[n].key = BKEYS[q].t; if (!(m[n].off = cmd_off(v[i]))) MM_DO[n] = MM_CMD + (int)c; n++; } if (n > had) m[n++].sep = 1; g_strfreev(v); }
	m[n].icon = "📥"; m[n].label = "Copy in from…"; m[n++].off = 1; m[n].icon = "📂"; m[n].label = "Import a folder…"; m[n++].off = 1; m[n].icon = "📤"; m[n].label = "Copy out to…"; m[n++].off = 1; m[n].icon = "☁️"; m[n].label = "Add a cloud…"; m[n++].off = 1; m[n++].sep = 1;
	if (in_words(STOWED, "vw")) { static const char *const V[] = { "Details", "Icons", "Thumbnails" }; for (int i = 0; i < 3; i++) { m[n].label = V[i]; m[n].icon = i == XVIEW ? "✓" : ""; m[n].off = i == 2; MM_DO[n++] = MM_VIEW + i; } m[n++].sep = 1; }
	if (in_words(STOWED, "so")) { for (int i = 0; i < 4; i++) { own[no] = words("Sort by: {a}", "a", rui_tr(SORTS[i].t), NULL); m[n].label = own[no++]; m[n].icon = i == SK ? "✓" : ""; m[n].off = rc; MM_DO[n++] = MM_SORT + i; } m[n].label = "Descending order"; m[n].icon = SD < 0 ? "✓" : ""; m[n].off = rc; MM_DO[n++] = MM_DIR; own[no] = grp_said(); m[n].label = own[no++]; m[n].icon = "🗂️"; m[n].off = rc || deep(); MM_DO[n++] = MM_GROUP; m[n++].sep = 1; }
	if (in_words(STOWED, "pv")) { m[n].label = "Preview"; m[n].key = "Alt+P"; m[n++].off = 1; } if (in_words(STOWED, "spl")) { m[n].label = "Split"; m[n].key = "F3"; m[n].icon = TB->n > 1 ? "✓" : ""; MM_DO[n++] = MM_SPLIT; }
	if (hid_can()) { m[n].label = "Show hidden files"; m[n].icon = HIDDEN ? "✓" : ""; m[n].key = "Ctrl+H"; MM_DO[n++] = MM_HID; }
	int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); GM_X = ox + h->x; GM_Y = oy + h->y + h->h + Z(2); rui_menu(DA, ox + h->x, oy + h->y + h->h + Z(2), NULL, m, n, more_pick, NULL); for (int i = 0; i < no; i++) g_free(own[i]); redraw();
}
/* ---- the address typed (Part 18, item 5 a; files25.js's box, xpath165.js, hid165.js addr): Ctrl+L, Alt+D, F4 or a press on the empty rest of the address: a
   text box in the buttons' place, the whole address chosen in it. Escape, or a press elsewhere: the buttons again. Enter: what was typed is taken apart
   (files_addr.c), each of its names looked for in its folder, whatever its case, on a thread; then that folder is opened and the list has the keyboard.
   - a folder that is not there: said, and the box stays, with the address there is; one that takes longer to find than a moment is looked for with the box closed;
   - nothing of it is opened by this program: every folder on the way is asked of rudolfd as one that is pressed (home/list, or fs/list for a place on the disk),
     which decides what this account may see, whatever was typed;
   - a share (\\server\share) and another account's folder are still the page's: its File Explorer is opened, and that is said */
static char *AD_AT; static guint AD_GEN, AD_N;   /* (the address as it is; the newest one looked for; which opening of the box it is) */
static gboolean ad_place(gpointer d) { (void)d; if (AD_ON) gtk_widget_queue_resize(AD); if (SR_ON) gtk_widget_queue_resize(SR); if (NM_ON) gtk_widget_queue_resize(NM); return G_SOURCE_REMOVE; }
static gboolean ad_where(GtkOverlay *o, GtkWidget *w, GdkRectangle *r, gpointer d) { (void)o; (void)d; if (w != AD && w != SR && w != NM) return FALSE; *r = w == AD ? AD_R : w == SR ? SR_R : NM_R; r->width = MAX(1, r->width); r->height = MAX(1, r->height); return TRUE; }
static char *ad_text(void) { char *t = p_show(here()), *v = g_utf8_make_valid(t, -1), *o = v; for (char *p = v; *p; p++) if (*p != '\n' && *p != '\r') *o++ = *p; *o = 0; g_free(t); return v; }
static void ad_put(void) { g_free(AD_AT); AD_AT = ad_text(); gtk_entry_set_text(GTK_ENTRY(AD), AD_AT); gtk_editable_set_position(GTK_EDITABLE(AD), -1); }
static void ad_follow(void) { if (!AD_ON) return; char *t = ad_text(); if (strcmp(t, AD_AT)) ad_put(); g_free(t); }   /* (another folder meanwhile; the same one drawn again takes nothing away that is being typed) */
static void ad_style(void)   /* (the address's box, the search's and a name's: their writing alone, over what the window draws) */
{
	static GtkCssProvider *P; if (!P) { P = gtk_css_provider_new(); gtk_style_context_add_provider(gtk_widget_get_style_context(AD), GTK_STYLE_PROVIDER(P), GTK_STYLE_PROVIDER_PRIORITY_USER + 10); gtk_style_context_add_provider(gtk_widget_get_style_context(SR), GTK_STYLE_PROVIDER(P), GTK_STYLE_PROVIDER_PRIORITY_USER + 10); gtk_style_context_add_provider(gtk_widget_get_style_context(NM), GTK_STYLE_PROVIDER(P), GTK_STYLE_PROVIDER_PRIORITY_USER + 10); }
	const FC c = LK->sel_fg; char *t = g_strdup_printf("entry { font-size: %.3fpx; min-height: 0; padding: 0; border: 0; margin: 0; background: none; box-shadow: none; outline: 0 none transparent; color: rgb(%.0f,%.0f,%.0f); caret-color: rgb(%.0f,%.0f,%.0f); } selection { background: %s; color: #fff; }", Z(FFS), c.r * 255, c.g * 255, c.b * 255, c.r * 255, c.g * 255, c.b * 255, RUI.dark ? "#0237a4" : "#3367d1");   /* (what is chosen: the browser's own colours, sampled from Chromium's) */
	gtk_css_provider_load_from_data(P, t, -1, NULL); g_free(t);
}
static void ad_edit(void)
{
	if (!F) return; if (!AD_ON) { AD_ON = 1; AD_N++; ad_put(); ad_style(); gtk_widget_show(AD); gtk_widget_queue_resize(AD); } gtk_widget_grab_focus(AD); gtk_editable_select_region(GTK_EDITABLE(AD), 0, -1); redraw();
}
static void ad_close(void) { if (!AD_ON) return; AD_ON = 0; if (gtk_window_get_focus(GTK_WINDOW(W->win)) == AD) gtk_widget_grab_focus(DA); gtk_widget_hide(AD); redraw(); }
/* (the keyboard gone to something else in this window; one that is only left for another window, or for its own menu, stays) */
static gboolean ad_left(gpointer d) { (void)d; if (AD_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) != AD) ad_close(); return G_SOURCE_REMOVE; }
static gboolean ad_out(GtkWidget *w, GdkEventFocus *e, gpointer d) { (void)w; (void)e; (void)d; g_idle_add(ad_left, NULL); return FALSE; }
/* a name typed looked for in the folder AT: 1, and which it is (*NAME) and whether it is a folder; 0: it is not there, or (*ERR) that folder could not be read */
typedef struct { const char *rel; size_t rl; int top; const char *typed; char *up, *n; int fit, d; } Find;
static void find_item(const char *p, int d, double s, double m, void *x)
{
	(void)s; (void)m; Find *f = x; const char *n = own_name(p, f->rel, f->rl); if (!n || hid(n) || alias(f->top, n)) return; const char *key = f->top ? top_page(n) : n; const int fit = addr_fit(key, f->typed, f->up); if (fit > f->fit) { f->fit = fit; f->d = d; g_free(f->n); f->n = g_strdup(key); }
}
static int find_in(Path *at, const char *typed, char **name, int *dir, char **err)
{
	int kind, more, code; char *r = path_rel(at, &kind), *t = NULL; *name = NULL; *dir = 1; if (!r) return 0; Find f = { r, strlen(r), kind == P_HOME && !*r, typed, g_utf8_strup(typed, -1), NULL, 0, 0 };
	if (kind == P_USERS) { if (!strcmp(f.up, UNAME)) f.n = g_strdup(UNAME), f.d = 1; } else if (kind == P_C && at->len == 1 && !strcmp(f.up, "USERS")) f.n = g_strdup("USERS"), f.d = 1;
	else if (!list_read(r, 0, find_item, &f, &more, &code, &t)) { g_clear_pointer(&f.n, g_free); if (code != 404) *err = code == 200 ? g_strdup("its answer could not be read") : err_of(code, t); }
	g_free(t); g_free(f.up); g_free(r); *name = f.n; *dir = f.d; return f.n != NULL;
}
enum { AR_OK, AR_NONE, AR_PAGE, AR_NET };
typedef struct { guint pn, gen, go, n; char *raw, *t, *err, *why; Path *base, *p; int hidden, how, hid; } AJob;   /* (hid: a hidden folder is in it) */
static int ad_walk(AJob *j, Path *a)   /* (A, as it was typed, as the folder it is: j->p) */
{
	char *u = a->len > 1 ? g_utf8_strup(PN(a, 1), -1) : g_strdup(""), *who = a->len > 2 ? g_utf8_strup(PN(a, 2), -1) : NULL; const int users = !strcmp(u, "USERS"), other = users && (who ? strcmp(who, UNAME) != 0 : !OLDC); g_free(u); g_free(who); if (other) { j->p = path_dup(a); return AR_PAGE; }
	Path *o = OLDC ? path_of("C:") : path_home(NULL); for (guint i = OLDC ? 1 : 3; i < a->len; i++) { char *n = NULL; int d = 0; const int y = find_in(o, PN(a, i), &n, &d, &j->err) && d; if (y) { g_ptr_array_add(o, n); continue; } g_free(n);
		/* (a path kept from 1.6.4, through the home's Drive C, which is gone: what it held is one level up) */
		if (!j->err && !OLDC && i == 3 && a->len > 4) { char *c = g_utf8_strup(PN(a, 3), -1); const int old = !strcmp(c, "DRIVE C"); g_free(c); if (old) continue; }
		if (j->err) j->why = shown(p_name(o)); g_ptr_array_unref(o); return AR_NONE; }
	j->p = o; return AR_OK;
}
static void find_none(const LItem *i, void *x) { (void)i; (void)x; }
static int ad_find(AJob *j)
{
	int homed = 0, usered = 0; if (!OLDC) { static const char *const W2[] = { "home", "users" }; for (int i = 0; i < 2; i++) { const size_t n = strlen(W2[i]); if (g_ascii_strncasecmp(j->t, W2[i], n) || (j->t[n] && !strchr("/\\", j->t[n]))) continue; Path *h = path_home(NULL); char *nm, *e = NULL; int d; *(i ? &usered : &homed) = find_in(h, W2[i], &nm, &d, &e); g_free(nm); g_free(e); g_ptr_array_unref(h); } }
	Addr a; int how = AR_NONE; const int k = addr_read(j->t, UNAME, OLDC, j->hidden, homed, usered, &a); if (k == AD_NET) how = AR_NET; else if (k == AD_PATH) how = ad_walk(j, a.p);
	else if (k == AD_DISK) { const char *b = disk_base(a.disk); j->p = disk_new(2, j->base, a.disk, *b ? b : "/"); how = AR_OK; }
	else { j->hid = 1; if (a.p) how = ad_walk(j, a.p); else { j->p = path_dup(j->base); how = AR_OK; } int kind = P_NONE; char *r = how == AR_OK ? path_rel(j->p, &kind) : NULL; if (how == AR_PAGE || kind == P_USERS) how = AR_NONE;
		if (how == AR_OK) { char *d = r ? home_disk(r) : NULL, *top = g_strconcat(d ? d : "", "/", g_ptr_array_index(a.hid, 0), NULL), *e = NULL; Path *p = disk_new(1, j->p, top, g_ptr_array_index(a.hid, 0)); for (guint i = 1; i < a.hid->len; i++) g_ptr_array_add(p, g_strdup(g_ptr_array_index(a.hid, i))); char *full = disk_at(p); LLast l; how = r && disk_list(full, find_none, NULL, &l, &e) ? AR_OK : AR_NONE;
			if (how != AR_OK && e && strstr(e, "not a place")) j->err = g_strdup(HID_SECRET); g_ptr_array_unref(j->p); j->p = p; g_free(e); g_free(full); g_free(top); g_free(d); }
		g_free(r); }
	addr_free(&a); return how;
}
static void ajob_free(gpointer d) { AJob *j = d; g_free(j->raw); g_free(j->t); g_free(j->err); g_free(j->why); g_ptr_array_unref(j->base); if (j->p) g_ptr_array_unref(j->p); g_free(j); }
static guint AD_PN; static int AD_WAIT;   /* (one is being looked for) */
static void ad_done_in(gpointer d)
{
	AJob *j = d; if (j->gen != AD_GEN) { ajob_free(j); return; } AD_WAIT = 0; if (j->go != GEN || !F || NM_ON) { ajob_free(j); return; }   /* (somewhere else was gone to meanwhile, or a name is being typed, or it was let go) */
	const int mine = AD_ON && is_act() && AD_N == j->n && !strcmp(gtk_entry_get_text(GTK_ENTRY(AD)), j->raw);
	if (j->how == AR_NONE) { if (j->why) say(1, "%s: %s.", j->why, j->err); else say(1, "%s", rui_tr(j->err ? j->err : "That folder does not exist.")); if (mine && !j->hid) ad_put(); else if (mine) { FOC = FO_LIST; ad_close(); } }   /* (one with a hidden folder in it is looked for with the box closed, in the page) */
	else { if (mine) { FOC = FO_LIST; ad_close(); }
		if (j->how == AR_NET) { Path *h = path_home(NULL); page_at(h); g_ptr_array_unref(h); say(0, "%s", rui_tr("Type it in the File Explorer window that opens now: shares are opened there.")); }
		else if (j->how == AR_PAGE) { page_at(j->p); say(0, "%s", rui_tr("Other accounts\342\200\231 folders are opened in the File Explorer window that opens now.")); }
		else { if (path_eq(j->p, F->path)) sel_clear(); go(j->p, 1); } }
	ajob_free(j); redraw();
}
ON_PANE(ad_done, ajob_free)
static gpointer ad_run(gpointer d) { AJob *j = d; j->how = ad_find(j); g_idle_add(ad_done, j); return NULL; }
static gboolean ad_slow(gpointer g) { if (GPOINTER_TO_UINT(g) == AD_GEN && AD_WAIT && AD_PN == PP->ID) { say(0, "%s", rui_tr("Reading…")); if (AD_ON && AD_WAIT == (int)AD_N) { FOC = FO_LIST; ad_close(); } } return G_SOURCE_REMOVE; }
static void ad_enter(void)
{
	if (!F) { FOC = FO_LIST; ad_close(); return; } const char *raw = gtk_entry_get_text(GTK_ENTRY(AD)); if (!strcmp(raw, AD_AT)) { FOC = FO_LIST; ad_close(); sel_clear(); go(F->path, 0); return; }   /* (as it was: the folder shown, read again, whatever is in its name) */
	AJob *j = g_new0(AJob, 1); j->pn = PP->ID; j->gen = ++AD_GEN; j->go = GEN; j->n = AD_N; j->raw = g_strdup(raw); j->t = addr_clean(raw); j->base = apart(F->path) ? UNDER ? path_dup(UNDER) : path_home(NULL) : path_dup(F->path); j->hidden = HIDDEN; AD_PN = PP->ID; AD_WAIT = (int)AD_N;
	g_timeout_add(400, ad_slow, GUINT_TO_POINTER(j->gen)); g_thread_unref(g_thread_new("address", ad_run, j));
}
static gboolean key(GtkWidget *w, GdkEventKey *e, gpointer d); static guint key_plain(guint k); static int pre_key(guint k, guint st);
static int tab_asked(guint k, guint st)   /* (Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+Tab, F3: they work in the address's box and the search's too) */
{
	const int c = st & GDK_CONTROL_MASK, sh = st & GDK_SHIFT_MASK, alt = st & GDK_MOD1_MASK; return (c && !alt && k == GDK_KEY_Tab) || (c && !alt && !sh && (k == GDK_KEY_t || k == GDK_KEY_T || k == GDK_KEY_w || k == GDK_KEY_W)) || (k == GDK_KEY_F3 && !c && !alt && !sh);
}
static int ad_asked(guint k, guint st) { const int c = st & GDK_CONTROL_MASK, sh = st & GDK_SHIFT_MASK, alt = st & GDK_MOD1_MASK; return (c && !alt && !sh && (k == GDK_KEY_l || k == GDK_KEY_L)) || (alt && !c && (k == GDK_KEY_d || k == GDK_KEY_D)) || (k == GDK_KEY_F4 && !c && !alt && !sh); }
static gboolean ad_key(GtkWidget *w, GdkEventKey *e, gpointer d)   /* (what is not the box's own: the window's keys, which work in it as in the page's) */
{
	(void)d; const guint k = key_plain(e->keyval); const int c = e->state & GDK_CONTROL_MASK, sh = e->state & GDK_SHIFT_MASK, alt = e->state & GDK_MOD1_MASK, again = ad_asked(k, e->state), tabs = tab_asked(k, e->state), out = k == GDK_KEY_Escape || (k == GDK_KEY_Tab && !tabs) || (k == GDK_KEY_F6 && !sh && !c && !alt), in = k == GDK_KEY_Return || k == GDK_KEY_ISO_Enter;
	const int win = (alt && !c && (k == GDK_KEY_Left || k == GDK_KEY_Right || k == GDK_KEY_Up)) || (c && !alt && !sh && (k == GDK_KEY_h || k == GDK_KEY_H || k == GDK_KEY_f || k == GDK_KEY_F)) || tabs; if (!again && !out && !in && !win) return FALSE;
	if (gtk_entry_im_context_filter_keypress(GTK_ENTRY(w), e)) return TRUE;   /* (a word being written with an input method takes Enter and Escape first) */
	if (again) ad_edit(); else if (in) ad_enter(); else if (win) return key(DA, e, NULL); else if (!(k == GDK_KEY_Tab && (c || alt))) { AD_GEN++; AD_WAIT = 0; FOC = FO_LIST; ad_close(); }
	return TRUE;
}
static gboolean ad_edit_soon(gpointer d) { (void)d; ad_edit(); return G_SOURCE_REMOVE; }
static void ad_pick(int i, void *d)
{
	(void)d; if (i == 1) g_idle_add(ad_edit_soon, NULL); if (i || !F) return; char *t = ad_text(); GtkClipboard *c = gtk_clipboard_get(GDK_SELECTION_CLIPBOARD); gtk_clipboard_set_text(c, t, -1); gtk_clipboard_store(c); g_free(t); say(0, "%s", rui_tr("The address was copied."));
}
static void ad_menu(int x, int y) { RuiMenuItem m[2] = { { .label = "Copy the address", .icon = "📋" }, { .label = "Edit the address", .icon = "✏", .key = "Ctrl+L" } }; rui_menu(DA, x, y, NULL, m, 2, ad_pick, NULL); redraw(); }
/* ---- the search (files25.js deepSearch, xSearchRun; hid165.js search). Its box is the window's own, drawn; while the keyboard is in it a text box lies over it. Without Everywhere: the
   names in this folder that have what is typed in them, in the folder's order and groups. With it: this folder and what is in it, then the rest of the home, each folder listed by itself
   (home/list, 12 levels) and nothing of it kept; then what is hidden, while hidden files are shown, and the drives that are open, by rudolfd's own search (fs/search). On a thread; what is
   found comes as it is found, 1,000 at first, and "Stop" ends it. By name: what is inside files is not looked at yet, as this program may not read one (docs/plan-1.6.5.md Part 16, item 3).
   Phones, shares and clouds come with their places. */
typedef struct { guint pn, gen; gint *stop; char *q, *low; int type, hidden, lim, n, more, part, hpart; double since; Path *base; Folder *f; GString *drives; gint64 sent; } SJob;   /* f: found and not handed over yet */
typedef struct { guint pn, gen; Folder *f; int more, part, hpart, done; char *drives; } SGot;   /* (stop: the search's own, and the pane's while it is its search: FSTOP) */
static void find_stop(void) { FGEN++; if (FSTOP) { g_atomic_int_set(FSTOP, 1); g_atomic_rc_box_release(FSTOP); FSTOP = NULL; } }   /* (its thread ends at the next name; what it still sends is not taken) */
static void find_drop(void)   /* (what was found is let go: the list is put together again after it) */
{
	find_stop(); if (F && F->v == FOUND) { g_ptr_array_unref(F->v); F->v = g_ptr_array_ref(F->e); } g_ptr_array_unref(FOUND); FOUND = g_ptr_array_new(); g_ptr_array_set_size(FD.b, 0); g_clear_pointer(&FD.key, g_free); g_string_truncate(FD.drives, 0); FD.st = FD.more = FD.part = FD.hpart = 0;
}
static int sj_live(SJob *j) { return !g_atomic_int_get(j->stop); }
static void sgot_free(gpointer d) { SGot *g = d; folder_free(g->f); g_free(g->drives); g_free(g); }
static void sj_got_in(gpointer d)
{
	SGot *g = d; if (g->gen == FGEN) { for (guint i = 0; i < g->f->e->len; i++) g_ptr_array_add(FOUND, g_ptr_array_index(g->f->e, i)); g_ptr_array_add(FD.b, g_steal_pointer(&g->f)); FD.more = g->more; FD.part = g->part; FD.hpart = g->hpart; g_string_assign(FD.drives, g->drives); if (g->done) FD.st = 3;
		COLS_OK = 0; if (GY) g_array_set_size(GY, 0); if (GLN) g_array_set_size(GLN, 0); redraw(); }
	sgot_free(g);
}
ON_PANE(sj_got, sgot_free)
static void sj_send(SJob *j, int done)
{
	SGot *g = g_new0(SGot, 1); g->pn = j->pn; g->gen = j->gen; g->f = j->f; g->more = j->more; g->part = j->part; g->hpart = j->hpart; g->done = done; g->drives = g_strdup(j->drives->str); j->f = folder_none(); j->sent = g_get_monotonic_time(); g_idle_add(sj_got, g);
}
static int sj_tick(SJob *j) { if (!sj_live(j)) return 0; if (j->f->e->len && g_get_monotonic_time() - j->sent > 300000) sj_send(j, 0); return 1; }
static int sj_room(SJob *j) { if (j->n < j->lim) return 1; j->more = 1; return 0; }
typedef struct { const char *rel; size_t rl; int top; GPtrArray *l; } SDir;
static void sd_item(const char *p, int d, double s, double m, void *x)
{
	SDir *k = x; const char *n = own_name(p, k->rel, k->rl); if (!n || hid(n) || alias(k->top, n)) return; FItem *f = g_new0(FItem, 1); f->n = g_strdup(n); f->d = d; f->s = s; f->m = m; f->own = k->top ? first_i(n) : 0; g_ptr_array_add(k->l, f);
}
static GPtrArray *sd_read(SJob *j, const char *rel)
{
	SDir k = { rel, strlen(rel), !*rel, g_ptr_array_new_with_free_func(fitem_free) }; int more = 0, c; char *t; if (!list_read(rel, 0, sd_item, &k, &more, &c, &t)) { g_free(t); g_ptr_array_unref(k.l); j->part = 1; return NULL; } if (more) j->part = 1;
	find_order(k.l, !*rel ? 2 : !lazy_rel(rel)); return k.l;
}
/* what is in a folder of the home (L: its items; P, REL: where it is), and in those in it. SKIP: a folder that was gone through already. 0: enough, or let go */
static int sj_walk(SJob *j, Path *p, const char *rel, GPtrArray *l, const char *skip, int deep)
{
	int go = 1; for (guint i = 0; go && i < l->len; i++) { FItem *f = g_ptr_array_index(l, i); if (!sj_tick(j)) return 0; const int fits = find_name(f->n, j->low) && find_pass(j->type, j->since, f->n, f->d, f->m); if (!fits && (!f->d || deep >= 12)) continue;
		char *r = *rel ? g_strconcat(rel, "/", f->n, NULL) : g_strdup(f->n); GPtrArray *in = f->d && deep < 12 ? sd_read(j, r) : NULL; Path *q = path_dup(p); g_ptr_array_add(q, g_strdup(*rel ? f->n : top_page(f->n)));
		if (fits && !sj_room(j)) go = 0;
		else if (fits) { Ent *e = g_new0(Ent, 1); e->n = path_join(q, "/"); e->v = shown(OLDC && !*rel ? PN(q, q->len - 1) : f->n); e->d = f->d; e->s = f->s; e->m = f->m; e->kids = f->d && in ? (int)in->len : -2; e->at = path_dup(q); char *w = p_show(p); e->sub = shown(w); g_free(w); ent_kind(j->f, e, r); g_ptr_array_add(j->f->e, e); j->n++; }
		if (go && in && !(skip && !strcmp(skip, r))) go = sj_walk(j, q, r, in, skip, deep + 1);
		if (in) g_ptr_array_unref(in); g_ptr_array_unref(q); g_free(r); }
	return go;
}
/* what rudolfd's own search says: DIR is where it looked, on the disk */
typedef struct { SJob *j; const char *dir, *dev, *label; int go; GHashTable *seen; } SFar;
static Ent *far_ent(SJob *j, const LItem *i, const char *name, const char *key, char *sub) { Ent *e = g_new0(Ent, 1); e->n = g_strdup(key); e->v = shown(name); e->d = i->d; ent_kind(j->f, e, ""); e->s = i->s; e->m = i->m; e->kids = -2; e->sub = shown(sub); g_free(sub); g_ptr_array_add(j->f->e, e); j->n++; return e; }
static int far_names(const char *p, char ***v)   /* (a path below DIR as its names; one that is no such path: 0) */
{
	*v = g_strsplit(p, "/", -1); const int n = (int)g_strv_length(*v); for (int i = 0; i < n; i++) if (!plain_name((*v)[i])) { g_strfreev(*v); return 0; } return n;
}
static void far_hidden(const LItem *i, void *x)
{
	SFar *s = x; SJob *j = s->j; char *own = home_disk(""), *full = g_strconcat(s->dir, "/", i->n, NULL), **v; const char *rel = disk_in(full, own) ? full + strlen(own) : ""; while (*rel == '/') rel++; const int n = s->go && *rel ? far_names(rel, &v) : 0; g_free(own); if (!n) { g_free(full); return; }
	int h = 0; while (h < n && *v[h] != '.') h++; const char *name = v[n - 1];
	if (h < n && find_pass(j->type, j->since, name, i->d, i->m) && g_hash_table_add(s->seen, g_strdup(full))) { if (!sj_room(j)) s->go = 0; else { Path *from = home_path(v, h); char *w = p_show(from), *key = g_strconcat("\1hid/", rel, NULL); GString *sub = g_string_new(w); g_string_append_c(sub, '/'); for (int k = h; k < n - 1; k++) g_string_append_printf(sub, "%s/", v[k]);
			Ent *e = far_ent(j, i, name, key, g_string_free(sub, FALSE)); e->far = FAR_HID; g_free(w); g_free(key);
			if (h && alias(1, v[0])) { const int to = i->d ? n : n - 1; Path *hm = path_home(NULL); char *top = home_disk(v[0]); e->at = disk_new(0, hm, top, v[0]); for (int k = 1; k < to; k++) g_ptr_array_add(e->at, g_strdup(v[k])); if (!i->d) e->in = g_strdup(name); g_free(top); g_ptr_array_unref(hm); }
			else if (!i->d && h == n - 1) { e->at = path_dup(from); e->in = g_strdup(name); }
			else { const int to = i->d ? n : n - 1; char *up = g_strndup(full, strlen(full)); for (int k = n; k > h + 1; k--) *strrchr(up, '/') = 0; e->at = disk_new(1, from, up, v[to - 1]); for (int k = h + 1; k < to; k++) g_ptr_array_add(e->at, g_strdup(v[k])); g_free(up); }
			g_ptr_array_unref(from); } }
	g_strfreev(v); g_free(full);
}
static void far_drive(const LItem *i, void *x)
{
	SFar *s = x; SJob *j = s->j; char **v; const int n = s->go ? far_names(i->n, &v) : 0; if (!n) return; const char *name = v[n - 1];
	if (find_pass(j->type, j->since, name, i->d, i->m)) { if (!sj_room(j)) s->go = 0; else { char *key = g_strconcat("\1", s->dev, "/", i->n, NULL); GString *sub = g_string_new(s->label); g_string_append(sub, " › "); for (int k = 0; k < n - 1; k++) g_string_append_printf(sub, "%s%s", k ? "\\" : "", v[k]); if (n == 1) g_string_append(sub, "(top)");
			Ent *e = far_ent(j, i, name, key, g_string_free(sub, FALSE)); e->far = FAR_DRV; e->in = g_strdup(s->dev); g_free(key); } }
	g_strfreev(v);
}
static int far_ask(SFar *s, int all, ListFn cb, int *cut)   /* (0: it could not be asked, or answered what cannot be read) */
{
	char *p = g_uri_escape_string(s->dir, NULL, FALSE), *q = g_uri_escape_string(s->j->q, NULL, FALSE), *u = g_strdup_printf("/api/fs/search?path=%s&q=%s%s", p, q, all ? "&all=1" : ""), *t = NULL; size_t n = 0; g_free(p); g_free(q); LLast l = { 0 }; if (s->j->f->e->len) sj_send(s->j, 0);   /* (it may take its time: what there is is shown meanwhile) */
	const int ok = rui_http("GET", u, NULL, 0, &t, &n) == 200 && t && list_json(t, n, cb, s, &l); g_free(u); g_free(t); *cut = l.more; return ok;
}
static int sj_hidden(SJob *j, const char *base)
{
	SFar s = { .j = j, .go = 1, .seen = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL) }; for (int i = *base ? 0 : 1; i < 2 && s.go && sj_tick(j); i++) { char *d = home_disk(i ? "" : base); int cut = 0; s.dir = d; if (!far_ask(&s, 1, far_hidden, &cut) || cut) j->hpart = 1; g_free(d); } g_hash_table_unref(s.seen); return s.go;
}
static void sj_drives(SJob *j)   /* (the page's: every drive that is open; of a disk Rudolf OS is on, only what it opens) */
{
	RuiJ *o = rui_get("/api/disks"), *l = rui_jprop(o, "disks"); int go = 1; for (int i = 0; go && i < rui_jlen(l); i++) { RuiJ *k = rui_jat(l, i), *pl = rui_jprop(k, "partitions"); const char *kn = rui_jstr(k, "name"); const int sys = rui_jbool(k, "system"); int own = sys || (kn && g_str_has_prefix(kn, "dm-")), os = 0;
		for (int q = 0; q < rui_jlen(pl); q++) { RuiJ *p = rui_jat(pl, q); const char *m = rui_jstr(p, "mount"), *fs = rui_jstr(p, "fs"), *lb = rui_jstr(p, "label"); own |= m && *m && !g_str_has_prefix(m, "/media/"); os |= (lb && !strcmp(lb, "RUDOLFDATA")) || (fs && !strcmp(fs, "iso9660")); } if (own ? !sys : os) continue;
		for (int q = 0; go && q < rui_jlen(pl); q++) { RuiJ *p = rui_jat(pl, q); const char *m = rui_jstr(p, "mount"), *fs = rui_jstr(p, "fs"), *lb = rui_jstr(p, "label"), *nm = rui_jstr(p, "name"); if (!m || !*m || !nm || !*nm || (fs && !strcmp(fs, "swap")) || (sys && (!rui_jbool(p, "opens") || !fs || !*fs))) continue; if (!sj_tick(j)) { go = 0; break; }
			char *lab = shown(lb && *lb ? lb : nm); SFar s = { .j = j, .dir = m, .dev = nm, .label = lab, .go = 1 }; int cut = 0; if (far_ask(&s, 0, far_drive, &cut) && cut) g_string_append_printf(j->drives, "%s%s", j->drives->len ? ", " : "", lab); go = s.go; g_free(lab); } }
	rui_jfree(o);
}
static gpointer sj_run(gpointer d)
{
	SJob *j = d; int kind, go = 1; char *base = path_rel(j->base, &kind); j->sent = g_get_monotonic_time(); if (kind == P_USERS) { g_free(base); base = NULL; }   /* (C:\USERS has the account's folder alone: the home, below) */
	if (base) { GPtrArray *l = sd_read(j, base); if (l) { go = sj_walk(j, j->base, base, l, NULL, 0); g_ptr_array_unref(l); } }
	/* (then the rest of the home; where the search began was gone through) */
	if (go && !(base && !*base) && sj_live(j)) { Path *h = path_home(NULL); GPtrArray *l = sd_read(j, ""); if (l) { go = sj_walk(j, h, "", l, base, 2); g_ptr_array_unref(l); } g_ptr_array_unref(h); }
	if (go && j->hidden && sj_live(j)) go = sj_hidden(j, base ? base : ""); if (go && sj_live(j)) sj_drives(j);
	if (sj_live(j)) sj_send(j, 1); folder_free(j->f); g_free(base); g_ptr_array_unref(j->base); g_string_free(j->drives, TRUE); g_free(j->q); g_free(j->low); g_atomic_rc_box_release(j->stop); g_free(j); malloc_trim(0); return NULL;
}
/* what is looked for made what the list goes by: the same thing as before keeps what was found; another begins anew */
static int find_sync(void)   /* (1: the list is to be put together again) */
{
	if (!deep()) { if (!FD.key) return 0; find_drop(); if (g_hash_table_size(SEL)) sel_clear(); return 1; } char *w = path_join(F->path, "\\"), *k = g_strdup_printf("%s\1%d\1%d\1%s\1%d", SA, FTY, FWH, w, HIDDEN); g_free(w); if (FD.key && !strcmp(FD.key, k)) { g_free(k); return 0; }
	const int lim = FD.next ? FD.next : (int)XSR_N[0]; find_drop(); FD.key = k; FD.lim = lim; FD.next = 0; FD.st = 1; if (g_hash_table_size(SEL)) sel_clear();
	FSTOP = g_atomic_rc_box_new0(gint); SJob *j = g_new0(SJob, 1); j->pn = PP->ID; j->stop = g_atomic_rc_box_acquire(FSTOP); j->gen = FGEN; j->q = g_strdup(SA); j->low = find_low(SA); j->type = FTY; j->since = find_since(FWH, time(NULL)); j->hidden = HIDDEN; j->lim = lim; j->base = path_dup(F->path); j->f = folder_none(); j->drives = g_string_new(NULL); g_thread_unref(g_thread_new("search", sj_run, j)); return 1;
}
static void find_draw(void) { g_clear_pointer(&SAY, g_free); find_sync(); arrange(); view_reset(); lnk_clear(); SY = 0; redraw(); }
static guint SR_T; static void find_now(void) { if (SR_T) g_source_remove(SR_T); SR_T = 0; set_s(&SA, SQ ? SQ : ""); find_draw(); }
static gboolean find_soon(gpointer d) { (void)d; SR_T = 0; find_now(); return G_SOURCE_REMOVE; }
static void find_clear(void)   /* (another folder: the box is empty again; Everywhere and its lists stay) */
{
	if (is_act()) { if (SR_T) g_source_remove(SR_T); SR_T = 0; } set_s(&SQ, ""); set_s(&SA, ""); if (is_act() && SR_ON && *gtk_entry_get_text(GTK_ENTRY(SR))) gtk_entry_set_text(GTK_ENTRY(SR), "");
}
static char *found_said(void)
{
	if (!deep()) return g_strdup(""); GString *g = g_string_new(NULL); const int n = FOUND->len; if (FD.st == 1) g_string_printf(g, "Searching… %d found", n); else if (FD.st == 2) g_string_printf(g, "Stopped: %d found", n); else { if (n) g_string_printf(g, "%d found", n); else g_string_assign(g, "Nothing found"); }
	if (FD.st != 3) return g_string_free(g, FALSE); if (FD.more) { char *t = thou(FD.lim); g_string_append_printf(g, " (the first %s)", t); g_free(t); } if (FD.drives->len) g_string_append_printf(g, " · on %s only the first 2,000 files and 3 folder levels were looked at", FD.drives->str);
	if (FD.part) g_string_append(g, " · some folders are too large, or could not be read, to be searched whole"); if (FD.hpart) g_string_append_printf(g, " · %s", rui_tr("not all hidden files were looked at")); return g_string_free(g, FALSE);
}
static const char *found_btn(void) { return !deep() ? NULL : FD.st == 1 ? "Stop" : FD.st == 2 ? "Search again" : FD.more ? "Show more" : NULL; }
static void found_press(void)
{
	if (FD.st == 1) { find_stop(); FD.st = 2; malloc_trim(0); redraw(); return; } const int lim = FD.st == 3 && FD.more ? FD.lim + 1000 : FD.lim; find_drop(); FD.next = lim; find_draw();
}
static void fty_pick(int i, void *d) { (void)d; if (i >= 0 && i < (int)G_N_ELEMENTS(FTYPES)) { FTY = i; find_now(); } }
static void fwh_pick(int i, void *d) { (void)d; if (i >= 0 && i < (int)G_N_ELEMENTS(FWHEN)) { FWH = i; find_now(); } }
/* one of them that is no file of the home's own paths opened: a hidden one's folder, as it is opened from the list; one on a drive: that drive, in the page's File Explorer (as a press on it at the left) */
static void find_open(Ent *e)
{
	if (e->far == FAR_HID) { if (e->in) go_sel(e->at, 1, e->in); else go(e->at, 1); return; }
	char *a = g_strdup_printf("drive %s", e->in); if (!ask(a)) ask_failed(); else { char *n = shown(e->v), *f = shown(e->sub); say(0, "“%s” is in %s: the drive opens in a File Explorer window now.", n, f); g_free(n); g_free(f); } g_free(a);
}
static char *FAR_N; static void far_pick(int i, void *d) { (void)d; const int k = i == 0 ? ent_i(FAR_N) : -1; if (k >= 0 && RE(k)->far) find_open(RE(k)); }
static void far_menu(Ent *e, int x, int y) { set_s(&FAR_N, e->n); RuiMenuItem m = { .label = e->far == FAR_HID ? e->d ? "Open" : "Open its folder" : e->d ? "Open" : "Open its folder on the drive", .icon = "📂" }; rui_menu(DA, x, y, e->v, &m, 1, far_pick, NULL); redraw(); }
/* ---- the tabs and Split (files25.js newTab, closeTab, toggleSplit; xkeys165.js's keys). A pane made for a folder that is shown already begins with what is listed there, so it is
   there at once; each pane goes on by itself: where it is, Back, what is chosen, the view, the search, how far it is scrolled */
static Pane *pane_new(void)
{
	static guint ids; Pane *me = PP, *p = g_new0(Pane, 1); PP = p; p->ID = ++ids; SD = 1; LS = -1; SELV = 1; XVIEW = NEWVIEW; SEL = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); BACK = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); FWD = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); GSHUT = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); GSHUTL = g_ptr_array_new_with_free_func(g_free);
	LV = g_ptr_array_new(); FOUND = g_ptr_array_new(); FD.b = g_ptr_array_new_with_free_func(found_free); FD.drives = g_string_new(NULL); GY = g_array_new(FALSE, FALSE, sizeof(double)); GLN = g_array_new(FALSE, FALSE, sizeof(GLine)); g_ptr_array_add(PANES, p); PP = me; return p;
}
static void pane_free(Pane *p)   /* (what is still asked for it finds no pane of its number) */
{
	Pane *me = PP; PP = p; find_stop(); if (MORE) g_source_remove(MORE); folder_free(F); g_ptr_array_unref(BACK); g_ptr_array_unref(FWD); g_hash_table_unref(SEL); g_hash_table_unref(GSHUT); g_ptr_array_unref(GSHUTL); g_ptr_array_unref(LV); g_ptr_array_unref(FOUND); if (FLT) g_ptr_array_unref(FLT); if (GL) g_ptr_array_unref(GL);
	g_ptr_array_unref(FD.b); g_string_free(FD.drives, TRUE); g_free(FD.key); g_array_unref(GY); g_array_unref(GLN); if (RX) g_array_unref(RX); g_free(ANCHOR); g_free(XKA); g_free(CUR); g_free(GFOC); g_free(SQ); g_free(SA); g_free(HSEL); if (WANT) g_ptr_array_unref(WANT); if (UNDER) g_ptr_array_unref(UNDER); g_ptr_array_remove(PANES, p); g_free(p); PP = me;
}
static Folder *folder_copy(Folder *f)
{
	Folder *o = g_new0(Folder, 1); o->path = path_dup(f->path); o->e = g_ptr_array_new_full(f->e->len, ent_free); o->v = g_ptr_array_ref(o->e); o->str = g_string_chunk_new(1024); o->more = f->more; o->herr = g_strdup(f->herr); o->free = f->free; o->total = f->total; o->id = ++FID;
	for (guint i = 0; i < f->e->len; i++) { const Ent *e = g_ptr_array_index(f->e, i); Ent *c = g_new(Ent, 1); *c = *e; c->n = g_strdup(e->n); c->v = e->v == e->n ? c->n : g_strdup(e->v); c->low = g_strdup(e->low); c->sub = g_strdup(e->sub); c->to = g_strdup(e->to); c->in = g_strdup(e->in); c->at = e->at ? path_dup(e->at) : NULL; c->type = g_string_chunk_insert_const(o->str, e->type); g_ptr_array_add(o->e, c); } return o;
}
static guint SR_T; static void find_now(void);
static void act_leave(void) { if (SR_T) find_now(); DRAG = 0; }   /* (what was typed in the search is that pane's) */
static void act_set(int tab)   /* (another pane is the one that is used. TAB: another tab, so what is seen is read again, quietly) */
{
	PP = act_pane(); g_clear_pointer(&SAY, g_free); CM_GEN++; type_end(); HK = HI = HP = -1; view_reset(); title_set(); if (AD_ON && here()) ad_follow(); if (SR_ON) { gtk_entry_set_text(GTK_ENTRY(SR), SQ ? SQ : ""); gtk_editable_set_position(GTK_EDITABLE(SR), -1); }
	if (tab) FOC = FO_LIST; SEEN_PANES(lnk_clear(); if (tab) { go_quiet(); if (HIDDEN) hid_want(); if (find_sync()) { arrange(); view_reset(); SY = 0; } }); redraw();
}
static Path *base_of(void) { Path *p = here(); return p && !apart(p) ? path_dup(p) : UNDER ? path_dup(UNDER) : path_home(NULL); }   /* (where a new tab or half begins: of Recent, or a place on the disk, the folder before it) */
static void pane_begin(Pane *p, Pane *from, Path *at)   /* (P, a new pane, at the folder AT. FROM: the one it was opened beside) */
{
	Pane *me = PP; PP = from; Folder *was = BUSY ? NULL : F; const int hw = HWAIT; PP = p; WANT = path_canon(path_dup(at)); if (was && path_eq(was->path, WANT) && !apart(WANT)) { F = folder_copy(was); UNDER = path_dup(WANT); sort_sync(); grp_sync(); order(); arrange(); view_reset(); if (hw) hid_want(); } else { KEEPSAY = 1; go(WANT, 0); } PP = me;
}
static void tab_new(Path *at)   /* (NULL: at the folder shown) */
{
	act_leave(); Path *p = at ? path_dup(at) : base_of(); Tab *t = g_new0(Tab, 1); t->p[0] = pane_new(); t->n = 1; pane_begin(t->p[0], PP, p); g_ptr_array_unref(p); g_ptr_array_add(TABS, t); TI = TABS->len - 1; act_set(0); FOC = FO_LIST; note("tab new");
}
static void tab_to(int i) { if (i < 0 || i >= (int)TABS->len) return; act_leave(); const int same = i == TI; TI = i; act_set(!same); FOC = FO_LIST; }
static void tab_close(int i)   /* (the last one's close is the window's) */
{
	if (TABS->len == 1) { gtk_main_quit(); return; } if (i < 0 || i >= (int)TABS->len) return; act_leave(); Tab *t = g_ptr_array_index(TABS, i), *was = TB; g_ptr_array_remove_index(TABS, i); TI = MIN(TI, (int)TABS->len - 1); PP = act_pane(); for (int k = 0; k < t->n; k++) pane_free(t->p[k]); act_set(TB != was); g_free(t); FOC = FO_LIST; malloc_trim(0);
}
static void split_turn(void)   /* (F3: a second pane beside it, at the same folder, which is used then; again: the first alone) */
{
	act_leave(); Tab *t = TB; if (t->n > 1) { Pane *p = t->p[1]; t->n = 1; t->act = 0; PP = t->p[0]; pane_free(p); malloc_trim(0); } else { Path *p = base_of(); t->p[1] = pane_new(); pane_begin(t->p[1], PP, p); g_ptr_array_unref(p); t->n = 2; t->act = 1; } act_set(0); if (FOC != FO_SIDE) FOC = FO_LIST; note("split %d", t->n);
}
static void pane_use(int i) { if (i < 0 || i >= TB->n || i == TB->act) return; act_leave(); TB->act = i; act_set(0); FOC = FO_LIST; }
/* ---- its box: Ctrl+F (what is in it chosen) or a press. Escape empties it, as the browser's own does; the arrows and Enter are the box's. Tab and F6: the list */
static void sr_edit(int all)
{
	if (!F) return; FOC = FO_LIST; if (!SR_ON) { SR_ON = 1; ad_style(); gtk_entry_set_text(GTK_ENTRY(SR), SQ ? SQ : ""); gtk_widget_show(SR); gtk_widget_queue_resize(SR); } gtk_widget_grab_focus(SR); gtk_editable_select_region(GTK_EDITABLE(SR), all ? 0 : -1, -1); redraw();
}
static void sr_at(double x)   /* (the letter the press was at) */
{
	const char *t = gtk_entry_get_text(GTK_ENTRY(SR)); PangoLayout *l = layout(t, FFS, 400, 0); int i = 0, tail = 0; pango_layout_xy_to_index(l, (int)(x * PANGO_SCALE), 0, &i, &tail); g_object_unref(l); gtk_editable_set_position(GTK_EDITABLE(SR), (int)g_utf8_pointer_to_offset(t, t + i) + tail);
}
static void sr_close(void) { if (!SR_ON) return; SR_ON = 0; if (gtk_window_get_focus(GTK_WINDOW(W->win)) == SR) gtk_widget_grab_focus(DA); gtk_widget_hide(SR); redraw(); }
static gboolean sr_left(gpointer d) { (void)d; if (SR_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) != SR) sr_close(); return G_SOURCE_REMOVE; }
static gboolean sr_out(GtkWidget *w, GdkEventFocus *e, gpointer d) { (void)w; (void)e; (void)d; g_idle_add(sr_left, NULL); return FALSE; }
static void sr_typed(GtkEditable *w, gpointer d)   /* (kept at once; the list follows 200 ms after the last letter) */
{
	(void)w; (void)d; const char *t = gtk_entry_get_text(GTK_ENTRY(SR)); if (!strcmp(t, SQ ? SQ : "")) return; set_s(&SQ, t); if (SR_T) g_source_remove(SR_T); SR_T = g_timeout_add(200, find_soon, NULL); redraw();
}
static gboolean sr_key(GtkWidget *w, GdkEventKey *e, gpointer d)
{
	(void)d; const guint k = key_plain(e->keyval); const int c = e->state & GDK_CONTROL_MASK, sh = e->state & GDK_SHIFT_MASK, alt = e->state & GDK_MOD1_MASK, all = c && !alt && !sh && (k == GDK_KEY_f || k == GDK_KEY_F), esc = k == GDK_KEY_Escape, tabs = tab_asked(k, e->state), out = (k == GDK_KEY_Tab && !tabs) || (k == GDK_KEY_F6 && !sh && !c && !alt), in = k == GDK_KEY_Return || k == GDK_KEY_ISO_Enter;
	const int win = ad_asked(k, e->state) || (alt && !c && (k == GDK_KEY_Left || k == GDK_KEY_Right || k == GDK_KEY_Up)) || (c && !alt && !sh && (k == GDK_KEY_h || k == GDK_KEY_H)) || tabs; if (!all && !esc && !out && !in && !win) return FALSE;
	if (gtk_entry_im_context_filter_keypress(GTK_ENTRY(w), e)) return TRUE;
	if (all) sr_edit(1); else if (esc) gtk_entry_set_text(GTK_ENTRY(w), ""); else if (in) ; else if (win) return key(DA, e, NULL); else if (!(k == GDK_KEY_Tab && (c || alt))) { FOC = FO_LIST; sr_close(); }
	return TRUE;
}
/* another size of the icons: what was at the top stays there; kept where the page keeps it */
static void ico_to(int i)
{
	i = MAX(0, MIN((int)G_N_ELEMENTS(XZ) - 1, i)); if (!F || !VIEW || ICO == (int)XZ[i]) return; int first = 0; if (GCOLS && GY->len > 1 && SY > 0) { guint q = 0; while (q + 2 < GY->len && g_array_index(GY, double, q + 1) <= SY - TOPH) q++; first = q < GLN->len && SY > TOPH ? g_array_index(GLN, GLine, q).i : 0; }
	ICO = XZ[i]; GCOLS = 0; g_array_set_size(GY, 0); g_array_set_size(GLN, 0); const double w = PW - SBW; GCOLS = MAX(1, (int)floor((w - Z(N.g_pad[1] + N.g_pad[3]) + Z(N.g_gap[0]) + .01) / Z(g_col() + N.g_gap[0]))); lines_make(); int n = first ? line_of(first) : 0; if (first) { while ((int)GY->len <= n) { guint had = GY->len; grid_measure(had ? g_array_index(GY, double, had - 1) + 1 : 1); if (GY->len == had) break; } SY = n < (int)GY->len ? TOPH + g_array_index(GY, double, n) : 0; } else SY = 0;
	{ Pane *used = PP; EACH_PANE(if (PP != used) { GCOLS = 0; g_array_set_size(GY, 0); g_array_set_size(GLN, 0); }); }
	char v[8]; snprintf(v, sizeof v, "%d", ICO); int c = ls_put("bd95xico", v); note("icons %d kept %d", ICO, c); redraw();
}
static void ico_at(double x, const Hit *h) { ico_to((int)lround((x - h->x - Z(8)) / (h->w - Z(16)) * (G_N_ELEMENTS(XZ) - 1))); }
/* ------------------------------------------------------------------ what changes a file (files25.js create, made, startRename, doUndo). In the account's own home only. Each is done on a thread, by one
   request that writes over nothing, and one at a time; the folder is then read again, and what is listed is what is there. Nothing is changed by half: rudolfd makes a folder, puts an empty file
   in place or gives another name in one step, so a full disk, an answer that never comes or this window closed leaves the old one or the new one.
   - a new folder or file: "New folder", "New file.txt", or the next name that is free (home/mkdir says when one was there, home/write is asked for a new one only: base=new); its name is then typed;
   - a name typed: the page's rules in the page's order (it is there still; what a name may be; not taken; what type a file may have by the security settings), then home/rename, never with replace.
     The page writes a small file anew under its new name and puts the old one away: here the file itself has another name, and keeps its date;
   - the favourites that are it, or in it, go with it, as in the page; so do the tabs that are in it, and Back and Forward (in the page such a tab is at the folder above);
   - Undo: a name as it was. What was made would go to the Trash: until the Trash is here Undo says so and does nothing, and does not go past it to what was done before */
enum { CH_DIR, CH_FILE, CH_NAME, CH_BACK };
typedef struct { guint pn; int op, ok, gone, d, hid, favs; Path *dir; char *from, *to, *key; const char *word; char *err; } Change;   /* from: its name; to: the one typed, or the first tried; key: the one it has now, as a path here has it; word, err: why not; favs: the favourites could not be kept */
static Change *CHG; static GQueue NEXT = G_QUEUE_INIT;   /* (what is being done; what waits for it) */
static gint AT_IT;   /* (a thread is at it) */
static int changing(void) { return CHG != NULL; }
static void change_wait(void) { for (int i = 0; i < 150 && g_atomic_int_get(&AT_IT); i++) g_usleep(20000); }   /* (the window is closed: what is being done is done with what goes with it, 3 s at most) */
static void change_free(Change *c) { g_ptr_array_unref(c->dir); g_free(c->from); g_free(c->to); g_free(c->key); g_free(c->err); g_free(c); }
static void done_free(gpointer p) { Done *u = p; g_ptr_array_unref(u->dir); g_free(u->was); g_free(u->now); g_free(u); }
static char *rel_in(Path *dir, const char *n) { Path *p = path_dup(dir); g_ptr_array_add(p, g_strdup(n)); int k; char *r = path_rel(p, &k); g_ptr_array_unref(p); return r; }
static int home_there(const char *rel, int *d, char **err)   /* (1: it is there, and whether it is a folder; 0: it is not; -1: that could not be asked) */
{
	char *q = g_uri_escape_string(rel, NULL, FALSE), *u = g_strdup_printf("/api/home/stat?acct=%s&path=%s", ACCT, q), *t = NULL; g_free(q); size_t n = 0; const int c = rui_http("GET", u, NULL, 0, &t, &n); g_free(u); int y = c == 404 ? 0 : -1;
	if (c == 200 && t) { RuiJ *j = rui_jparse(t), *it = rui_jprop(j, "item"); if (it) { y = 1; *d = rui_jnum(it, "d", 0) != 0; } rui_jfree(j); } if (y < 0 && !*err) *err = c == 200 ? g_strdup("its answer could not be read") : err_of(c, t); g_free(t); return y;
}
static int home_do(char *u, char **msg, char **err)   /* (U, which is freed, asked: the answer's code; what it said) */
{
	char *t = NULL; size_t n = 0; const int c = rui_http("POST", u, NULL, 0, &t, &n); g_free(u); RuiJ *j = t ? rui_jparse(t) : NULL; const char *m = rui_jstr(j, "message"); *msg = g_strdup(m ? m : ""); rui_jfree(j); g_free(*err); *err = c == 200 ? NULL : err_of(c, t); g_free(t); return c;
}
static int favs_moved(Path *from, Path *to)   /* (favMoved: itself, and what is in it) */
{
	int got, ch = 0; RuiJ *o = ls_read("bd95fav", &got), *l = rui_jprop(o, "x"); char *a = path_join(from, "\\"), *b = path_join(to, "\\"); const size_t n = strlen(a); GString *v = g_string_new("["); GHashTable *had = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL);
	for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; Path *p = path_canon(path_of(t)); char *w = path_join(p, "\\"), *x = !strncmp(w, a, n) && (!w[n] || w[n] == '\\') ? g_strconcat(b, w + n, NULL) : NULL; ch |= x != NULL; if (!x) x = g_strdup(t); g_free(w); g_ptr_array_unref(p); if (g_hash_table_contains(had, x)) { g_free(x); continue; } if (v->len > 1) g_string_append_c(v, ','); jesc(v, x); g_hash_table_add(had, x); }
	g_string_append_c(v, ']'); const int bad = !got || (ch && ls_put("bd95fav", v->str) != 200); g_string_free(v, TRUE); g_hash_table_unref(had); g_free(a); g_free(b); rui_jfree(o); return !bad;
}
static void change_make(Change *c)
{
	for (int k = 0; k < 1000; k++) { char *n = name_next(c->to, k), *r = rel_in(c->dir, n), *q = g_uri_escape_string(r, NULL, FALSE), *msg; g_free(r);
		const int a = home_do(c->op == CH_DIR ? g_strdup_printf("/api/home/mkdir?acct=%s&path=%s", ACCT, q) : g_strdup_printf("/api/home/write?acct=%s&path=%s&base=new", ACCT, q), &msg, &c->err), had = c->op == CH_DIR ? a == 200 && strcmp(msg, "made") : a == 409; g_free(q); g_free(msg);
		if (had) { g_clear_pointer(&c->err, g_free); g_free(n); continue; } if (a == 200) { c->ok = 1; c->key = n; } else g_free(n); return; }
	c->word = "An item with that name already exists.";
}
static void change_name(Change *c)
{
	char *r = rel_in(c->dir, c->from), *t = NULL; const int dot = rel_hid(r); int y = dot ? 1 : home_there(r, &c->d, &c->err), d2; if (y < 0) goto out; if (!y) { c->gone = 1; c->word = "It is not there any more."; goto out; }
	if (c->op == CH_NAME && !name_ok(c->to)) { c->word = "Names cannot be empty or contain \\ / : * ? \" < > |"; goto out; }
	t = rel_in(c->dir, c->to); c->hid = rel_hid(t); if (!strcmp(r, t)) { c->ok = 1; goto named; }
	if (!c->hid && (y = home_there(t, &d2, &c->err))) { if (y > 0) c->word = "An item with that name already exists."; goto out; }
	if (c->op == CH_NAME && !c->d) { int got, g2; RuiJ *s = ls_read("=bd95sec", &got), *m = ls_read("=bd95mm", &g2), *pl = rui_jprop(rui_jprop(m, "x"), "plug"), *gb = rui_jprop(pl, "gb"), *rf = rui_jprop(pl, "ruffle");   /* (the settings as they are now: another window may have changed them) */
		char *w = got && g2 ? name_gate(c->to, rui_jbool(rui_jprop(rui_jprop(s, "x"), "pol"), "unk"), rui_jbool(gb, "inst") && rui_jbool(gb, "en"), rui_jbool(rf, "inst") && rui_jbool(rf, "en")) : g_strdup("The security settings could not be read."); rui_jfree(s); rui_jfree(m); if (w) { c->err = w; goto out; } }
	{ char *a = g_uri_escape_string(r, NULL, FALSE), *b = g_uri_escape_string(t, NULL, FALSE), *msg; const int h = home_do(g_strdup_printf("/api/home/rename?acct=%s&from=%s&to=%s", ACCT, a, b), &msg, &c->err); g_free(a); g_free(b); g_free(msg); c->ok = h == 200; if (h == 409) c->word = "An item with that name already exists.";
		if (h == 404 && dot) { c->gone = 1; c->word = "It is not there any more."; }
		if (!h && !dot && !c->hid) { char *e = NULL; if (!home_there(r, &d2, &e) && home_there(t, &d2, &e) == 1) c->ok = 1; g_free(e); } }   /* (no answer came: whether it was done is looked at, not guessed) */
named:
	/* (one of the home's own folders is known by the page's name for it here: Documents is DOCUMENTS) */
	if (c->ok) { const char *at = strrchr(t, '/'); c->key = g_strdup(at ? at + 1 : top_page(t)); if (strcmp(c->key, c->from)) { Path *a = path_dup(c->dir), *b = path_dup(c->dir); g_ptr_array_add(a, g_strdup(c->from)); g_ptr_array_add(b, g_strdup(c->key)); c->favs = !favs_moved(a, b); g_ptr_array_unref(a); g_ptr_array_unref(b); } }
out:
	g_free(r); g_free(t);
}
static gboolean change_done(gpointer d);
static gpointer change_run(gpointer d)
{
	Change *c = d; int k, is; char *r = path_rel(c->dir, &k); if (!r || k == P_USERS || rel_hid(r)) c->err = g_strdup("it belongs to another account");
	else if (*r && !home_there(r, &is, &c->err)) { c->gone = 1; c->word = "That folder is not there any more."; }   /* (never made again by what is made in it) */
	else if (!c->err) { if (c->op == CH_DIR || c->op == CH_FILE) change_make(c); else change_name(c); } g_free(r); g_atomic_int_set(&AT_IT, 0); g_idle_add(change_done, c); return NULL;
}
static void change_go(Change *c) { CHG = c; g_atomic_int_set(&AT_IT, 1); g_thread_unref(g_thread_new("change", change_run, c)); state_soon(); }
static int path_moved(Path *p, Path *dir, const char *from, const char *to)   /* (P is that folder, or in it: it has the new name) */
{
	if (!p || p->len <= dir->len || strcmp(PN(p, dir->len), from)) return 0; for (guint i = 0; i < dir->len; i++) if (strcmp(PN(p, i), PN(dir, i))) return 0; g_free(PN(p, dir->len)); g_ptr_array_index(p, dir->len) = g_strdup(to); return 1;
}
static void paths_moved(Path *dir, const char *from, const char *to)
{
	#define ALL(L) for (guint i_ = 0; i_ < (L)->len; i_++) path_moved(g_ptr_array_index(L, i_), dir, from, to)
	EACH_PANE(const int late = path_moved(WANT, dir, from, to) && BUSY; if (F) path_moved(F->path, dir, from, to); path_moved(UNDER, dir, from, to); ALL(BACK); ALL(FWD); if (late) { Path *w = path_dup(WANT); go(w, PP->REC); g_ptr_array_unref(w); });   /* (one that is on its way is asked for by its new name) */
	if (NM_ON) path_moved(NM_DIR, dir, from, to); for (GList *l = NEXT.head; l; l = l->next) { Change *q = l->data; if (q->from && !strcmp(q->from, from) && path_eq(q->dir, dir)) set_s(&q->from, to); }
	 for (guint i = 0; i < UNDO->len; i++) path_moved(((Done *)g_ptr_array_index(UNDO, i))->dir, dir, from, to); for (GList *l = NEXT.head; l; l = l->next) path_moved(((Change *)l->data)->dir, dir, from, to);
	#undef ALL
	title_set(); if (AD_ON) ad_follow();
}
static void made_said(Path *dir, const char *n) { MK_T = 0; char *a = shown(n), *b = p_show(dir), *v = shown(b), *w = words("“{a}” was made in {b}.", "ab", a, v, NULL); say(0, "%s", w); g_free(w); g_free(v); g_free(b); g_free(a); }   /* (it is where its row is not seen: the person is in another folder by now, or what is searched for leaves it out) */
static gboolean change_done(gpointer d)
{
	Change *c = d; CHG = NULL; const int made = c->op == CH_DIR || c->op == CH_FILE; Pane *me = PP, *p = pane_by(c->pn); const int named = c->ok && !made && strcmp(c->key, c->from); note("change %d ok %d", c->op, c->ok);
	if (c->ok) {
		if (named) { paths_moved(c->dir, c->from, c->key); for (guint i = 0; i < UNDO->len; i++) { Done *u = g_ptr_array_index(UNDO, i); if (u->make && !strcmp(u->now, c->from) && path_eq(u->dir, c->dir)) set_s(&u->now, c->key); } }
		if (c->op == CH_BACK) { if (UNDO->len) g_ptr_array_set_size(UNDO, UNDO->len - 1); } else if (made || named) { Done *u = g_new0(Done, 1); u->make = made; u->dir = path_dup(c->dir); u->was = g_strdup(c->from); u->now = g_strdup(c->key); g_ptr_array_add(UNDO, u); if (UNDO->len > 200) g_ptr_array_remove_index(UNDO, 0); } }
	else if (c->op == CH_BACK && c->gone && UNDO->len) g_ptr_array_set_size(UNDO, UNDO->len - 1);   /* (there is nothing any more that could have its name back) */
	/* (the pane it was done in: what was made, or has another name, is chosen, if nothing else was meanwhile) */
	int shown_ = 0; if (p) { PP = p; if (F && path_eq(F->path, c->dir) && !BUSY && !NM_ON) { const int mine = made || (g_hash_table_size(SEL) == 1 && c->from && sel_has(c->from)); KEEPSAY = 1; if (c->ok && mine) { KEEPQ = 1; NAME_IT = made && is_act(); go_sel(F->path, 0, c->key); shown_ = NAME_IT || is_act(); NAME_IT = 0; } else { KEEPSAY = 0; go_quiet(); } } else if (F && path_eq(F->path, c->dir)) { if (BUSY) PP->DIRTY = 1; else go_quiet(); } PP = me; }   /* (what could not be done too: what is listed may be old) */
	SEEN_PANES(if (PP != p && F && path_eq(F->path, c->dir)) go_quiet()); if (named || made) { nodes_again(); side_read(); }
	if (!c->ok) { if (c->word) say(1, "%s", rui_tr(c->word)); else { char *e = shown(c->err ? c->err : ""); if (c->op == CH_NAME && g_str_has_suffix(e, ".")) say(1, "%s", rui_tr(e)); else { char *n = shown(c->op == CH_BACK ? c->from : c->op == CH_NAME ? c->from : c->to); say(1, "%s: %s.", n, e); g_free(n); } g_free(e); } }
	else if (made && !shown_) made_said(c->dir, c->key); else if (c->op == CH_BACK) say(0, "%s", rui_tr("Undone.")); else if (c->hid) { char *n = shown(c->key); say(0, "“%s” is a hidden %s now: Ctrl+H shows it.", n, c->d ? "folder" : "file"); g_free(n); }
	if (c->favs) say(1, "%s", rui_tr("The favourites could not be saved.")); if (!c->ok && made) MK_T = 0; change_free(c); if (!g_queue_is_empty(&NEXT)) change_go(g_queue_pop_head(&NEXT)); redraw(); return G_SOURCE_REMOVE;
}
/* (the keys between "New folder" and its text box belong to the name, as in the page, where it is there at once: kept, and put into it; 3 s at most) */
static int making(void) { return MK_T && MK_P == PP->ID && (CHG || BUSY) && g_get_monotonic_time() - MK_T < 3 * G_USEC_PER_SEC; }
static int pre_key(guint k, guint st)
{
	if (!making() || (st & (GDK_CONTROL_MASK | GDK_MOD1_MASK))) return 0; const gunichar ch = gdk_keyval_to_unicode(k); if (k == GDK_KEY_Return || k == GDK_KEY_Tab || k == GDK_KEY_Escape) PRE_IN = k == GDK_KEY_Escape ? 2 : 1; else if (PRE_IN) ; else if (k == GDK_KEY_BackSpace) { if (PRE->len) g_string_truncate(PRE, g_utf8_prev_char(PRE->str + PRE->len) - PRE->str); } else if (ch >= 32 && ch != 127) g_string_append_unichar(PRE, ch); return 1;
}
static void make_new(int dir)   /* (New folder, New file. Asked for while something else is being done: after it) */
{
	if (!can_make() || NEXT.length > 7) return; if (NM_ON) name_end(1); if (!PRE) PRE = g_string_new(NULL); if (!making()) { g_string_truncate(PRE, 0); PRE_IN = 0; } MK_T = g_get_monotonic_time(); MK_P = PP->ID; Change *c = g_new0(Change, 1); c->pn = PP->ID; c->op = dir ? CH_DIR : CH_FILE; c->dir = path_dup(F->path); c->to = g_strdup(dir ? "New folder" : "New file.txt"); if (CHG) g_queue_push_tail(&NEXT, c); else change_go(c);
}
static int wait_said(void) { if (!CHG) return 0; say(1, "One moment: what was asked before this is not done yet."); return 1; }
static void undo(void)
{
	if (wait_said()) return; if (!UNDO->len) { say(1, "%s", rui_tr("Nothing to undo.")); return; } const Done *u = g_ptr_array_index(UNDO, UNDO->len - 1);
	if (u->make) { char *n = shown(u->now); say(0, "“%s” stays where it was made: Undo would put it in the Trash, which this window cannot do yet.", n); g_free(n); return; }
	Change *c = g_new0(Change, 1); c->pn = PP->ID; c->op = CH_BACK; c->dir = path_dup(u->dir); c->from = g_strdup(u->now); c->to = g_strdup(u->was); change_go(c);
}
/* ---- a name typed in its row: F2, its rows in the menus, and what was just made. Enter, Tab, or a press anywhere else keeps it; Escape does not. Every other key is the box's own, as in the page */
static void name_start(int i)
{
	if (i < 0 || i >= RN || !F) return; Ent *e = RE(i); if (NM_ON) name_end(0); if (NM_DIR) g_ptr_array_unref(NM_DIR); NM_DIR = path_dup(F->path); set_s(&NM_N, e->n); NM_P = PP->ID;
	char *v = g_utf8_make_valid(e->v == e->n || strcmp(top_disk(e->n), e->v) ? e->n : e->v, -1), *o = v; for (char *q = v; *q; q++) if (*q != '\n' && *q != '\r') *o++ = *q; *o = 0; g_free(NM_WAS); NM_WAS = v;   /* (the whole name, its spaces too; one of the home's own folders by the name it is shown by) */
	row_see(i); NM_ON = 1; NM_R = (GdkRectangle){ -9999, 0, 1, 1 }; gtk_entry_set_text(GTK_ENTRY(NM), v); ad_style(); gtk_widget_show(NM); gtk_widget_queue_resize(NM); gtk_widget_grab_focus(NM); const char *dot = strrchr(v, '.'); gtk_editable_select_region(GTK_EDITABLE(NM), 0, dot && dot > v ? (int)g_utf8_pointer_to_offset(v, dot) : -1); FOC = FO_LIST; view_reset(); redraw();
	if (MK_T && MK_P == PP->ID) { MK_T = 0; if (PRE->len) { gtk_entry_set_text(GTK_ENTRY(NM), PRE->str); gtk_editable_set_position(GTK_EDITABLE(NM), -1); } if (PRE_IN) name_end(PRE_IN == 1); }
}
static void name_end(int keep)
{
	if (!NM_ON) return; NM_ON = 0; char *raw = g_strdup(gtk_entry_get_text(GTK_ENTRY(NM))), *t = addr_clean(raw), *to = name_safe(t); const int same = !strcmp(raw, NM_WAS) || !strcmp(to, NM_N); g_free(raw); g_free(t); if (gtk_window_get_focus(GTK_WINDOW(W->win)) == NM) gtk_widget_grab_focus(DA); gtk_widget_hide(NM); EACH_PANE(view_reset());
	if (keep && !same) { Change *c = g_new0(Change, 1); c->pn = NM_P; c->op = CH_NAME; c->dir = path_dup(NM_DIR); c->from = g_strdup(NM_N); c->to = to; to = NULL; if (CHG) g_queue_push_tail(&NEXT, c); else change_go(c); } g_free(to); redraw();
}
static gboolean nm_left(gpointer d) { (void)d; if (NM_ON && gtk_window_get_focus(GTK_WINDOW(W->win)) != NM) name_end(1); return G_SOURCE_REMOVE; }
static gboolean nm_out(GtkWidget *w, GdkEventFocus *e, gpointer d) { (void)w; (void)e; (void)d; g_idle_add(nm_left, NULL); return FALSE; }
static gboolean nm_key(GtkWidget *w, GdkEventKey *e, gpointer d)
{
	(void)d; const guint k = key_plain(e->keyval); const int in = k == GDK_KEY_Return || k == GDK_KEY_ISO_Enter, out = k == GDK_KEY_Escape, tab = k == GDK_KEY_Tab; if (!in && !out && !tab) return FALSE; if (gtk_entry_im_context_filter_keypress(GTK_ENTRY(w), e)) return TRUE; if (!tab || !(e->state & (GDK_CONTROL_MASK | GDK_MOD1_MASK))) name_end(!out); return TRUE;
}
static void rename_it(void)
{
	if (!g_hash_table_size(SEL)) { say(1, "%s", rui_tr("Select something to rename.")); return; } if (can_name()) { if (!wait_said()) name_start(ent_i(sel_last())); return; }
	if (g_hash_table_size(SEL) > 1) say(1, "Several names at once cannot be changed in this window yet: choose one."); else if (BUSY != 2) say(1, "This one cannot be given another name here yet.");   /* (hidden; found by a search, or in Recent; in a place on the disk) */
}
static void cmd_do(const char *k) { if (cmd_off(k)) return; if (!strcmp(k, "nf") || !strcmp(k, "nt")) make_new(k[1] == 'f'); else if (!strcmp(k, "rn")) rename_it(); else if (!strcmp(k, "un")) undo(); else if (!strcmp(k, "spl")) split_turn(); else sort_to(SK, -SD); }
/* ---- the menu of what is chosen (files25.js ctx and rCtx, hid165.js ctx), its rows in the page's order; what is not native yet is greyed. What it was opened for is known by its name: a choice does nothing
   when the folder, or what is chosen in it, is another by then */
enum { RM_NO, RM_OPEN, RM_TAB, RM_NAME, RM_FAV, RM_UNFAV }; static int RM_DO[40]; static char *RM_N; static guint RM_V;
static Path *ent_path(const Ent *e) { Path *p = path_dup(e->at ? e->at : F->path); if (!e->at) g_ptr_array_add(p, g_strdup(e->n)); return p; }
static void ent_pick(int i, void *d)
{
	(void)d; if (i < 0 || i >= (int)G_N_ELEMENTS(RM_DO) || !menu_ok() || RM_V != SELV || !RM_N) return; const int k = ent_i(RM_N); if (k < 0 || !sel_has(RM_N) || g_hash_table_size(SEL) != 1) return; Ent *e = RE(k);
	if (RM_DO[i] == RM_OPEN) open_ent(e); else if (RM_DO[i] == RM_NAME) rename_it(); else if (RM_DO[i] >= RM_TAB) { Path *p = ent_path(e); if (RM_DO[i] == RM_TAB) tab_new(p); else if (RM_DO[i] == RM_UNFAV) fav_remove(p); else fav_add(p); g_ptr_array_unref(p); }
}
static void ent_menu(int x, int y)
{
	menu_for(); RuiMenuItem m[40]; memset(m, 0, sizeof m); memset(RM_DO, 0, sizeof RM_DO); int n = 0, hids = 0, files = 0; const int all = g_hash_table_size(SEL), disk = is_disk(F->path), hidp = is_hidp(F->path); Ent *one = NULL; for (int i = 0; i < RN; i++) { Ent *e = RE(i); if (!sel_has(e->n)) continue; one = e; hids += e->hid; files += !e->d; }
	if (!one) return; if (all != 1) one = NULL; g_clear_pointer(&RM_N, g_free); if (one) RM_N = g_strdup(one->n); RM_V = SELV; char *many = one ? NULL : g_strdup_printf("%d items", all), *rn = one ? NULL : g_strdup_printf("Rename %d items…", all);
	#define ROW(L, I, K, OFF, DO) do { m[n].label = L; m[n].icon = I; m[n].key = K; m[n].off = OFF; RM_DO[n++] = DO; } while (0)
	#define SEP do { m[n++].sep = 1; } while (0)
	ROW("Open", "↗", "Enter", !one, RM_OPEN);
	if (hids || hidp) { if (one && one->d && !one->to && !one->bad) ROW("Open in Terminal", "⬛", NULL, 1, 0); SEP; ROW("Cut", NULL, "Ctrl+X", 1, 0); ROW("Copy", NULL, "Ctrl+C", 1, 0); SEP; ROW("Rename", NULL, "F2", 1, 0); ROW("Move to Trash", NULL, "Del", 1, 0); }
	else if (disk) { const int w = is_typed(F->path) && g_str_has_prefix(PN(F->path, 2), "/media/"); SEP; ROW("Cut", NULL, "Ctrl+X", 1, 0); ROW("Copy", NULL, "Ctrl+C", 1, 0); ROW("Paste", NULL, "Ctrl+V", 1, 0); SEP; ROW("Delete", NULL, "Del", 1, 0); SEP; ROW("Copy into Rudolf OS", "⬇", NULL, 1, 0); if (w) ROW("Copy to another drive…", "📋", NULL, 1, 0); ROW("Send to Bluetooth device…", "🔵", NULL, 1, 0); }
	else { Path *p = one ? ent_path(one) : NULL, *dk = path_home("DESKTOP"); char *ln = p ? path_line(p) : NULL; const int fav = p && is_fav(p); ROW("Open with…", NULL, NULL, 1, 0); ROW("Open in new tab", NULL, NULL, !(one && one->d), RM_TAB); if (one && one->d) ROW("Open in Terminal", "⬛", NULL, 1, 0); ROW("Edit in Notepad", NULL, NULL, 1, 0); SEP;
		ROW("Cut", NULL, "Ctrl+X", 1, 0); ROW("Copy", NULL, "Ctrl+C", 1, 0); ROW("Paste", NULL, "Ctrl+V", 1, 0); SEP; ROW(one ? "Rename" : rn, NULL, "F2", !can_name(), RM_NAME); ROW("Move to Trash", NULL, "Del", 1, 0); SEP; ROW("Compress to ZIP", NULL, NULL, 1, 0); ROW("Extract here", NULL, NULL, 1, 0); ROW("Copy out to…", "📤", NULL, 1, 0);
		ROW(files ? "Send a copy to…" : "Send a copy to… (files only, not folders)", "📤", NULL, 1, 0); ROW("Send to Bluetooth device…", "🔵", NULL, 1, 0); if (!is_recent(F->path) && !path_eq(F->path, dk)) ROW("Copy to desktop", "🖥️", NULL, 1, 0); ROW(fav ? "Remove from favourites" : "Add to favourites", "⭐", NULL, !ln, fav ? RM_UNFAV : RM_FAV); g_free(ln); if (p) g_ptr_array_unref(p); g_ptr_array_unref(dk); }
	SEP; ROW("Properties", NULL, "Alt+Enter", 1, 0);
	#undef ROW
	#undef SEP
	rui_menu(DA, x, y, one ? one->v : many, m, n, ent_pick, NULL); g_free(many); g_free(rn); redraw();
}
static void key_menu(void)   /* (the menu key, Shift+F10: at the first row that is chosen, 24 px in and 16 down, or its middle when it is smaller) */
{
	int i = 0; while (i < RN && !sel_has(RE(i)->n)) i++; if (i >= RN) return; Ent *e = RE(i); int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); double x = PX, y, w = PW, h; if (VIEW) grid_measure(0); row_see(i);
	if (!VIEW) { h = row_h(i); y = PY + TOPH + HEADH + LTOP + row_y(i) - round(SY); } else { const int q = i + nlnk(), r = line_of(q); double a = line_y(r, &h); if (a < 0) return; w = Z(g_wid() + N.gi_pad[1] + N.gi_pad[3]); x = PX + Z(N.g_pad[3]) + (q - g_array_index(GLN, GLine, r).i) * (GW + Z(N.g_gap[0])); y = PY + TOPH + a - round(SY); }
	x += ox + fmin(Z(24), w / 2); y += oy + fmin(Z(16), h / 2); if (e->hid && e->bad) why_menu(e, x, y); else if (e->far) far_menu(e, x, y); else ent_menu(x, y); rui_menu_first();
}
static Hit SIZE_H;
static double DRAG_Y, DRAG_V;
static void side_act(int i)   /* (a place pressed, or Enter on it) */
{
	SItem *s = g_ptr_array_index(SI, i); if (s->k == S_GO || s->k == S_MORE) { Path *p = path_dup(s->p); go(p, 1); g_ptr_array_unref(p); }
	else if (s->k == S_DRIVE) { char *a = g_strdup_printf("drive %s", s->arg); if (!ask(a)) ask_failed(); g_free(a); } else if (s->k == S_FILE) open_file(s->p);
	else if (s->k == S_GONE) say(1, "“%s” is not there any more: it was deleted or moved outside File Explorer.", s->t);
}
static void act(Hit *h, GdkEventButton *e)
{
	if (h->off) return;
	switch (h->k) {
	case H_NAV: if (h->i == 0) step(BACK, FWD); else if (h->i == 1) step(FWD, BACK); else go_up(); break;
	case H_CMD: cmd_do(CMDS[h->i].k); break;
	case H_SORT: list_open(h, SORTS, 4, "⇅ ", SK, -1, sort_pick); break;
	case H_VIEW: list_open(h, VIEWS, 3, "", XVIEW, 2, view_pick); break;
	case H_TAB: tab_to(h->i); break;
	case H_TABX: tab_close(h->i); break;
	case H_TABN: tab_new(NULL); break;
	case H_SEC: sec_turn(((SItem *)g_ptr_array_index(SI, h->i))->sec); break;
	case H_TW: node_turn(g_ptr_array_index(SI, h->i)); break;
	case H_MORE: more_menu(h); break;
	case H_CHEV: case H_DOTS: crumb_list(h); break;
	case H_UP: go_up(); break;
	case H_ADDR: ad_edit(); break;
	case H_FIND: sr_edit(0); sr_at(e->x - SR_R.x); break;
	case H_FINDX: sr_edit(0); gtk_entry_set_text(GTK_ENTRY(SR), ""); break;
	case H_DEEP: DEEP = !DEEP; find_now(); break;
	case H_FTY: list_open(h, FTYPES, G_N_ELEMENTS(FTYPES), "", FTY, -1, fty_pick); break;
	case H_FWH: list_open(h, FWHEN, G_N_ELEMENTS(FWHEN), "", FWH, -1, fwh_pick); break;
	case H_SRCH: found_press(); break;
	case H_CRUMB: if (h->i < (int)WAY->len) { Path *p = path_dup(g_ptr_array_index(WAY, h->i)); if (!F || !path_eq(p, F->path)) go(p, 1); g_ptr_array_unref(p); } break;
	case H_SIZE: SIZE_H = *h; DRAG = 3; ico_at(e->x, h); break;
	case H_TH: sort_to(h->i, SK == h->i ? -SD : h->i == 1 || h->i == 3 ? -1 : 1); break;
	case H_COLH: if (e->type == GDK_BUTTON_PRESS) { DRAG = 4; DC_I = h->i; DC_X = e->x; DC_MOVED = 0; col_now(DC_W); } break;
	case H_GRP: grp_fold(h->i, !((Grp *)g_ptr_array_index(GL, h->i))->shut, 0); break;
	case H_SIDE: side_act(h->i); break;
	case H_LNK: LS = h->i; LF = 1; if (lnk_single()) lnk_ask("open", LN(h->i)); break;
	case H_ROW: LF = 0; sel_click(h->i, e->state); break;
	case H_PANE: LF = 0; sel_new(); g_clear_pointer(&SAY, g_free); break;
	case H_HBAR: { double x = e->x - h->x, len, t = thumb(PW, PW, WIDE, SX, &len); if (x < SBW) SX -= Z(40); else if (x > PW - SBW) SX += Z(40); else if (x < t) SX -= PW * .875; else if (x > t + len) SX += PW * .875; else { DRAG = 5; DRAG_Y = e->x; DRAG_V = SX; } break; }
	case H_TABBAR: { double x = e->x - h->x, len, t = thumb(TXV, TXV, TXW, TX, &len); if (x < SBW) TX -= Z(40); else if (x > TXV - SBW) TX += Z(40); else if (x < t) TX -= TXV * .875; else if (x > t + len) TX += TXV * .875; else { DRAG = 6; DRAG_Y = e->x; DRAG_V = TX; } break; }
	case H_SBAR: case H_SSBAR: { int side = h->k == H_SSBAR; double *v = side ? &SSY : &SY, H = side ? SIDE_V : PH, all = side ? SIDE_H : ALLH, y = e->y - h->y, len, t = thumb(H, H, all, *v, &len);
		if (y < SBW) *v -= Z(40); else if (y > H - SBW) *v += Z(40); else if (y < t) *v -= H * .875; else if (y > t + len) *v += H * .875; else { DRAG = side ? 2 : 1; DRAG_Y = e->y; DRAG_V = *v; } break; }
	}
}
static gboolean press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)d; if (e->type == GDK_BUTTON_PRESS) DOWN = g_get_monotonic_time(); gtk_widget_grab_focus(w); used(); Hit *q = hit_at(e->x, e->y); if (!q) return TRUE; Hit h = *q; if (NM_ON) name_end(1);   /* (a copy: a redraw makes the list again. A name that is typed is kept by a press elsewhere, which then does what it does) */
	/* (the other half of a split window: a press there makes it the one that is used and does no more, as in the page, but for its scroll bars and a menu) */
	static int first;   /* (1: the last press was such a one, 2: the one after it, which no double click is made of) */
	if (h.p >= 0 && h.p != TB->act) { pane_use(h.p); const int bar = h.k == H_SBAR || h.k == H_HBAR; first = e->button == 1 && !bar; if (first) return TRUE; }
	else if (e->type == GDK_BUTTON_PRESS) first = first == 1 ? 2 : 0; else if (e->type == GDK_2BUTTON_PRESS && first == 2) { first = 0; return TRUE; }
	if (e->button == 2) { if (e->type == GDK_BUTTON_PRESS && (h.k == H_TAB || h.k == H_TABX)) tab_close(h.i); return TRUE; }
	if (e->button == 8 && e->type == GDK_BUTTON_PRESS) step(BACK, FWD); else if (e->button == 9 && e->type == GDK_BUTTON_PRESS) step(FWD, BACK);
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_SIDE) { SItem *s = g_ptr_array_index(SI, h.i); if (s->fav) fav_menu(s, e->x_root, e->y_root); else place_menu(s, e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && F && (h.k == H_ADDR || h.k == H_CRUMB || h.k == H_CHEV || h.k == H_DOTS)) { ad_menu(e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_GRP) { grp_menu(e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && F && BUSY != 2 && (h.k == H_PANE || h.k == H_TH || h.k == H_COLH)) { FOC = FO_LIST; sel_new(); empty_menu(e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_ROW && RE(h.i)->hid && RE(h.i)->bad) { why_menu(RE(h.i), e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_ROW && RE(h.i)->far) { sel_one(h.i); FOC = FO_LIST; far_menu(RE(h.i), e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_ROW && F && BUSY != 2) { if (!sel_has(RE(h.i)->n)) sel_one(h.i); FOC = FO_LIST; LF = 0; ent_menu(e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_LNK) { lnk_menu(LN(h.i), e->x_root, e->y_root); return TRUE; }
	if (e->button != 1) return TRUE; if (h.k != H_SBAR && h.k != H_SSBAR && h.k != H_HBAR) FOC = FO_LIST;   /* (the list has the keyboard after any press) */
	if (e->type == GDK_2BUTTON_PRESS) { if (h.k == H_ROW && !(e->state & (GDK_CONTROL_MASK | GDK_SHIFT_MASK))) open_ent(RE(h.i)); else if (h.k == H_COLH) { DRAG = 0; col_fit(h.i); } else if (h.k == H_LNK && !lnk_single()) lnk_ask("open", LN(h.i)); }
	else if (e->type == GDK_BUTTON_PRESS) act(&h, e);
	redraw(); return TRUE;
}
static gboolean release(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)w; (void)d; if (DRAG == 4) { col_drag(e->x); if (DC_MOVED) col_keep(); redraw(); } DRAG = 0; return TRUE; }
static gboolean motion(GtkWidget *w, GdkEventMotion *e, gpointer d)
{
	(void)d; if (DRAG == 3) { ico_at(e->x, &SIZE_H); return TRUE; } if (DRAG == 4) { col_drag(e->x); return TRUE; } if (DRAG == 5) { double len, tl = PW - 2 * SBW; thumb(PW, PW, WIDE, 0, &len); if (tl > len) SX = fmax(0, fmin(WIDE - PW, DRAG_V + (e->x - DRAG_Y) * (WIDE - PW) / (tl - len))); redraw(); return TRUE; } if (DRAG == 6) { double len, tl = TXV - 2 * SBW; thumb(TXV, TXV, TXW, 0, &len); if (tl > len) TX = DRAG_V + (e->x - DRAG_Y) * (TXW - TXV) / (tl - len); redraw(); return TRUE; } if (DRAG) { int side = DRAG == 2; double H = side ? SIDE_V : PH, all = side ? SIDE_H : ALLH, len, tl = H - 2 * SBW; thumb(H, H, all, 0, &len); if (tl > len) *(side ? &SSY : &SY) = fmax(0, fmin(all - H, DRAG_V + (e->y - DRAG_Y) * (all - H) / (tl - len))); redraw(); return TRUE; }
	Hit *h = hit_at(e->x, e->y); int k = h ? h->k : -1, i = h ? h->i : -1, hp = h ? h->p : -1; if (k != HK || i != HI || hp != HP) { if ((k == H_COLH) != (HK == H_COLH) || (k == H_ADDR || k == H_FIND) != (HK == H_ADDR || HK == H_FIND)) { GdkCursor *q = k == H_COLH || k == H_ADDR || k == H_FIND ? gdk_cursor_new_from_name(gtk_widget_get_display(w), k == H_COLH ? "col-resize" : "text") : NULL; gdk_window_set_cursor(gtk_widget_get_window(w), q); if (q) g_object_unref(q); } HK = k; HI = i; HP = hp; redraw(); } return TRUE;
}
static gboolean leave(GtkWidget *w, GdkEventCrossing *e, gpointer d) { (void)w; (void)e; (void)d; HK = HI = HP = -1; redraw(); return FALSE; }
static gboolean wheel(GtkWidget *w, GdkEventScroll *e, gpointer d)
{
	(void)w; (void)d; double dy = 0; if (e->direction == GDK_SCROLL_UP) dy = -1; else if (e->direction == GDK_SCROLL_DOWN) dy = 1; else if (e->direction == GDK_SCROLL_SMOOTH) dy = e->delta_y;
	if (VIEW && (e->state & GDK_CONTROL_MASK) && e->x >= left_of(TB->p[0])) { static double acc; if (acc * dy < 0) acc = 0; acc += dy; if (fabs(acc) >= 1) { ico_to(ico_i() + (acc < 0 ? 1 : -1)); acc = 0; } return TRUE; }   /* (Ctrl and the wheel: the icons' size) */
	double dx = e->direction == GDK_SCROLL_LEFT ? -1 : e->direction == GDK_SCROLL_RIGHT ? 1 : e->direction == GDK_SCROLL_SMOOTH ? e->delta_x : 0; if ((e->state & GDK_SHIFT_MASK) && !dx) { dx = dy; dy = 0; }   /* (sideways, or with Shift) */
	const Hit *at = hit_at(e->x, e->y); if (at && at->k >= H_TAB) { TX += dx * Z(100); redraw(); return TRUE; }   /* (the tabs: as the page's, sideways alone) */
	Pane *me = PP; int side = 1; for (int i = 0; i < TB->n; i++) if (e->x >= left_of(TB->p[i])) { PP = TB->p[i]; side = 0; }   /* (the half the pointer is over, whichever is used) */
	if (!side && dx && !VIEW) SX = fmax(0, fmin(fmax(0, WIDE - PW), SX + dx * Z(100)));
	double *v = side ? &SSY : &SY, all = side ? SIDE_H - SIDE_V : ALLH - PH; *v = fmax(0, fmin(fmax(0, all), *v + dy * Z(100))); PP = me; redraw(); return TRUE;   /* (a notch: 100 px, as WebKit and Chromium scroll) */
}
static void again(void) { Pane *used = PP; if (!F) return; SEEN_PANES(if (PP == used) { KEEPQ = 1; go(F->path, 0); } else go_quiet()); nodes_again(); side_read(); }   /* (F5, Refresh) */
static guint key_plain(guint k)   /* (the number pad's own, as the others) */
{
	static const guint P[][2] = { { GDK_KEY_KP_Up, GDK_KEY_Up }, { GDK_KEY_KP_Down, GDK_KEY_Down }, { GDK_KEY_KP_Left, GDK_KEY_Left }, { GDK_KEY_KP_Right, GDK_KEY_Right }, { GDK_KEY_KP_Home, GDK_KEY_Home }, { GDK_KEY_KP_End, GDK_KEY_End }, { GDK_KEY_KP_Page_Up, GDK_KEY_Page_Up }, { GDK_KEY_KP_Page_Down, GDK_KEY_Page_Down }, { GDK_KEY_KP_Enter, GDK_KEY_Return }, { GDK_KEY_KP_Space, GDK_KEY_space }, { GDK_KEY_ISO_Left_Tab, GDK_KEY_Tab } };
	for (guint i = 0; i < G_N_ELEMENTS(P); i++) if (P[i][0] == k) return P[i][1]; return k;
}
/* the keys of the list (xkeys165.js keys). 1: taken */
static int list_key(guint k, GdkEventKey *e)
{
	const int c = e->state & GDK_CONTROL_MASK, sh = e->state & GDK_SHIFT_MASK, alt = e->state & GDK_MOD1_MASK, n = RN; const gunichar ch = gdk_keyval_to_unicode(k); const int letter = ch >= 32 && ch != 127 && !alt && (!c || (e->state & GDK_MOD5_MASK)); if (alt) return 0;
	if (k == GDK_KEY_Escape) { if (!g_hash_table_size(SEL) || c || sh) return 0; sel_new(); return 1; }
	if (k == GDK_KEY_space && !(typing() && !c && !sh)) { int i = MAX(0, key_at()); if (n && !key_can(i)) i = key_walk(-1, 1); if (i < 0 || i >= n) return 1; LF = 0; if (sh) { key_put(i, c ? K_ADD : K_TO); return 1; } const char *x = RE(i)->n; if (c && sel_has(x)) g_hash_table_remove(SEL, x); else sel_add(x); SELV++; set_s(&ANCHOR, x); set_s(&XKA, x); keys_to(i, 1); g_clear_pointer(&SAY, g_free); row_see(i); return 1; }
	const int side = k == GDK_KEY_Left || k == GDK_KEY_Right; int to = -1; const int i = key_at();
	if (side && !VIEW) { if (WIDE > PW + .5 && !c && !sh) { SX = fmax(0, fmin(WIDE - PW, SX + (k == GDK_KEY_Left ? -1 : 1) * Z(40))); return 1; } return 0; }   /* (a list wider than its pane scrolls) */
	if (k == GDK_KEY_Home) to = 0; else if (k == GDK_KEY_End) to = n - 1; else if (k == GDK_KEY_Up || k == GDK_KEY_Down) to = key_step(i, k == GDK_KEY_Up ? -1 : 1, 0); else if (k == GDK_KEY_Page_Up || k == GDK_KEY_Page_Down) to = key_step(i, k == GDK_KEY_Page_Up ? -key_page() : key_page(), 1); else if (side) to = i < 0 ? 0 : MIN(n - 1, MAX(0, i + (k == GDK_KEY_Left ? -1 : 1)));
	else { if (letter) { key_type(ch); return 1; } return 0; }
	if (n && is_disk(F->path)) { const int up = k == GDK_KEY_Up || k == GDK_KEY_Page_Up; to = k == GDK_KEY_End ? key_walk(n, -1) : i < 0 || !key_can(i) || k == GDK_KEY_Home ? key_walk(-1, 1) : key_walk(i, (up ? -1 : 1) * (k == GDK_KEY_Page_Up || k == GDK_KEY_Page_Down ? key_page() : 1)); if (to < 0) return 1; }
	type_end(); if (n) key_put(to, sh ? c ? K_ADD : K_TO : c ? K_SEE : K_ONE); return 1;
}
static gboolean key(GtkWidget *w, GdkEventKey *e, gpointer d)
{
	(void)w; (void)d; const guint k = key_plain(e->keyval); int c = e->state & GDK_CONTROL_MASK, sh = e->state & GDK_SHIFT_MASK, alt = e->state & GDK_MOD1_MASK; if (rui_menu_window()) return FALSE; if (pre_key(k, e->state)) return TRUE;
	/* ---- the whole window's (xkeys165.js win) */
	if (tab_asked(k, e->state)) { if (k == GDK_KEY_Tab) { const int n = TABS->len; tab_to((TI + (sh ? n - 1 : 1)) % n); } else if (k == GDK_KEY_F3) split_turn(); else if (k == GDK_KEY_t || k == GDK_KEY_T) tab_new(NULL); else tab_close(TI); redraw(); return TRUE; }
	if (alt && !c && k == GDK_KEY_Left) step(BACK, FWD); else if (alt && !c && k == GDK_KEY_Right) step(FWD, BACK); else if (alt && !c && k == GDK_KEY_Up) go_up();
	else if (!F) return FALSE;
	else if (ad_asked(k, e->state)) ad_edit();
	else if (c && !alt && !sh && (k == GDK_KEY_f || k == GDK_KEY_F)) sr_edit(1);
	else if (k == GDK_KEY_F6 && !c && !alt && !sh) { if (FOC == FO_SIDE) FOC = FO_LIST; else side_in(); }   /* (Shift+F6 goes on to the desktop and the taskbar: the shell's) */
	else if (k == GDK_KEY_Tab && !c && !alt) {   /* (the places, the list, its columns' headings, its groups' headings, and round again) */
		/* (each half's list and headings are stops: the keyboard come to one makes that half the one that is used) */
		int st[16][3], n = 0, at = 0; st[n][0] = -1; st[n++][1] = FO_SIDE; for (int i = 0; i < TB->n; i++) { PP = TB->p[i]; st[n][0] = i; st[n++][1] = FO_LIST; if (F && !VIEW && !is_disk(F->path)) for (int q = 0; q < 4; q++) { st[n][0] = i; st[n][2] = q; st[n++][1] = FO_TH; } if (GL) { st[n][0] = i; st[n++][1] = FO_HEAD; } } PP = act_pane();
		for (int i = 0; i < n; i++) if (st[i][1] == FOC && (FOC == FO_SIDE || (st[i][0] == TB->act && (FOC != FO_TH || st[i][2] == THI)))) at = i; const int *to = st[(at + (sh ? n - 1 : 1)) % n]; if (to[0] >= 0) pane_use(to[0]); if (to[1] == FO_SIDE) side_in(); else if (to[1] == FO_LIST) FOC = FO_LIST; else if (to[1] == FO_TH) { FOC = FO_TH; THI = to[2]; } else head_to(MAX(0, grp_i(GFOC))); }
	else if (FOC == FO_SIDE && !c && !alt && !sh && side_key(k)) ; else if (FOC == FO_HEAD && !c && !alt && !sh && head_key(k)) ;
	else if (FOC == FO_TH && !c && !alt && !sh && (k == GDK_KEY_Return || k == GDK_KEY_space)) { FOC = FO_LIST; if (!apart(F->path)) sort_to(THI, SK == THI ? -SD : THI == 1 || THI == 3 ? -1 : 1); }
	else if (FOC == FO_TH && k == GDK_KEY_Escape) FOC = FO_LIST;
	else if (k == GDK_KEY_F5) again();
	else if (c && !alt && sh && (k == GDK_KEY_n || k == GDK_KEY_N)) make_new(1);
	else if (c && !alt && !sh && (k == GDK_KEY_h || k == GDK_KEY_H)) hid_turn(!HIDDEN, 1);
	else if (VIEW && c && !alt && (k == GDK_KEY_plus || k == GDK_KEY_equal || k == GDK_KEY_KP_Add)) ico_to(ico_i() + 1);
	else if (VIEW && c && !alt && (k == GDK_KEY_minus || k == GDK_KEY_underscore || k == GDK_KEY_KP_Subtract)) ico_to(ico_i() - 1);
	else if (VIEW && c && !alt && (k == GDK_KEY_0 || k == GDK_KEY_KP_0)) ico_to(2);
	else if (FOC != FO_LIST || BUSY == 2) return FALSE;
	/* ---- the list's */
	else if (LF && LS >= 0 && LS < nlnk() && k == GDK_KEY_Return) lnk_ask("open", LN(LS));   /* (the keys are on a shortcut until another place is pressed) */
	else if (list_key(k, e)) ;
	else if (k == GDK_KEY_F2 && !c && !alt) rename_it(); else if (c && !alt && (k == GDK_KEY_z || k == GDK_KEY_Z)) undo();
	else if (k == GDK_KEY_BackSpace) go_up();
	else if ((k == GDK_KEY_Menu && !c && !alt) || (k == GDK_KEY_F10 && sh)) { if (g_hash_table_size(SEL)) { key_menu(); return TRUE; } int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); empty_menu(ox + PX + Z(20), oy + PY + (VIEW ? 0 : HEADH) + Z(20)); }
	else if (c && !alt && (k == GDK_KEY_a || k == GDK_KEY_A)) { sel_new(); for (int i = 0; i < RN; i++) if (key_can(i)) sel_add(RE(i)->n); g_clear_pointer(&SAY, g_free); }   /* (the arrows go on from where they were) */
	else if (k == GDK_KEY_Return && !alt) { if (g_hash_table_size(SEL) == 1) { int i = ent_i(sel_last()); if (i >= 0 && key_can(i)) open_ent(RE(i)); } }
	else return FALSE;
	redraw(); return TRUE;
}

/* ------------------------------------------------------------------ the sidebar's drives and favourites, asked for on a thread */
typedef struct { GPtrArray *disks, *favs; GHashTable *shut, *hasd; guint gen, turns; } Side;
static gboolean side_done(gpointer d)
{
	Side *s = d; if (s->gen != SIDEG) { g_ptr_array_unref(s->disks); g_ptr_array_unref(s->favs); g_hash_table_unref(s->shut); g_hash_table_unref(s->hasd); g_free(s); return G_SOURCE_REMOVE; }   /* (asked for again since) */
	if (s->turns != TURNS) { GHashTable *t = s->shut; s->shut = SHUT; SHUT = t; }   /* (a section was turned meanwhile: as it is here) */
	g_ptr_array_unref(DISKS); g_ptr_array_unref(FAVS); g_hash_table_unref(SHUT); g_hash_table_unref(HASD); DISKS = s->disks; FAVS = s->favs; SHUT = s->shut; HASD = s->hasd; SIDED = 1; g_free(s); side_make(); redraw(); return G_SOURCE_REMOVE;
}
static int fav_cmp(gconstpointer a, gconstpointer b) { return (*(Fav *const *)b)->dir - (*(Fav *const *)a)->dir; }
static int skip_fs(const char *f) { for (const char *const *k = (const char *const[]){ "swap", "iso9660", "crypto_LUKS", "LVM2_member", "linux_raid_member", NULL }; *k; k++) if (!strcmp(*k, f)) return 1; return 0; }
static GHashTable *shut_read(void) { GHashTable *h = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); RuiJ *o = ls_get("bd95xside"), *l = rui_jprop(o, "x"); for (int i = 0; i < rui_jlen(l) && i < 40; i++) { const char *t = rui_jsval(rui_jat(l, i)); if (t) g_hash_table_add(h, g_strdup(t)); } rui_jfree(o); return h; }
static gpointer side_run(gpointer u)
{
	Side *s = u; s->disks = g_ptr_array_new_with_free_func(drive_free); s->favs = g_ptr_array_new_with_free_func(fav_free);
	RuiJ *o = ls_get("bd95fav"), *l = rui_jprop(o, "x");
	/* (whether each is there, and a folder or a file: each asked for by itself, home/stat) */
	for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; Fav *f = g_new0(Fav, 1); f->p = path_canon(path_of(t)); g_ptr_array_add(s->favs, f); int k; char *r = path_rel(f->p, &k);
		if (k == P_USERS || (r && !*r) || (k == P_C && f->p->len == 1)) f->ok = f->dir = 1;
		else if (r && !rel_hid(r)) { char *q = g_uri_escape_string(r, NULL, FALSE), *u = g_strdup_printf("/api/home/stat?acct=%s&path=%s", ACCT, q); g_free(q); RuiJ *j = rui_get(u), *it = rui_jprop(j, "item"); g_free(u); if (it) { f->ok = 1; f->dir = rui_jnum(it, "d", 0) != 0; } rui_jfree(j); }
		g_free(r); }
	rui_jfree(o);
	g_ptr_array_sort(s->favs, fav_cmp);
	/* the folded sections, and which places have folders in them (their ▸): the home itself always, one the page has not read as if it had */
	s->shut = shut_read();
	s->hasd = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); GPtrArray *at = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); g_ptr_array_add(at, path_home(NULL)); for (guint i = 0; i < G_N_ELEMENTS(HOMES); i++) g_ptr_array_add(at, path_home(HOMES[i].k)); g_ptr_array_add(at, path_canon(path_of("C:\\PROGRAMS")));
	for (guint i = 0; i < s->favs->len; i++) { Fav *f = g_ptr_array_index(s->favs, i); if (f->ok && f->dir) g_ptr_array_add(at, path_dup(f->p)); }
	for (guint i = 0; i < at->len; i++) { char *w = path_join(g_ptr_array_index(at, i), "\\"); if (g_hash_table_contains(s->hasd, w)) g_free(w); else g_hash_table_insert(s->hasd, w, GINT_TO_POINTER(has_dirs(g_ptr_array_index(at, i)))); } g_ptr_array_unref(at);
	/* the drives, by the page's rule (files25.js drawSide, drvmount64.js drvParts) */
	RuiJ *dj = rui_get("/api/disks"), *dl = rui_jprop(dj, "disks");
	for (int i = 0; i < rui_jlen(dl); i++) { RuiJ *k = rui_jat(dl, i), *pl = rui_jprop(k, "partitions"); int sys = rui_jbool(k, "system"), own = 0; const char *kn = rui_jstr(k, "name"); for (int q = 0; q < rui_jlen(pl); q++) { const char *m = rui_jstr(rui_jat(pl, q), "mount"); if (m && *m && strncmp(m, "/media/", 7)) own = 1; }
		if (!sys && (own || (kn && !strncmp(kn, "dm-", 3)))) continue;
		for (int q = 0; q < rui_jlen(pl); q++) { RuiJ *p = rui_jat(pl, q); const char *fs = rui_jstr(p, "fs"), *lb = rui_jstr(p, "label"), *nm = rui_jstr(p, "name"); if (!nm || !fs || !*fs || (sys && !rui_jbool(p, "opens")) || skip_fs(fs) || (lb && (!strcmp(lb, "RUDOLF EFI") || !strncmp(lb, "RUDOLF_BOOT", 11)))) continue;
			Drive *d = g_new0(Drive, 1); d->dev = g_strdup(nm); const char *m = rui_jstr(p, "mount"); d->mount = m && *m; d->removable = rui_jbool(k, "removable"); d->inside = rui_jbool(p, "internal") && !d->removable; char *sz = fmt_b(rui_jnum(p, "bytes", 0)), *v = shown(lb && !strcmp(lb, "RUDOLFDATA") ? "Rudolf OS data (another Rudolf OS, read-only)" : lb && *lb ? lb : nm); d->label = g_strdup_printf("%s (%s)", v, sz); g_free(sz); g_free(v); g_ptr_array_add(s->disks, d); } }
	rui_jfree(dj); g_idle_add(side_done, s); return NULL;
}
static void side_read(void) { Side *s = g_new0(Side, 1); s->gen = ++SIDEG; s->turns = TURNS; g_thread_unref(g_thread_new("side", side_run, s)); }
/* is there a C:\ of its own still? Drive C, with the mark cfold64.js puts in it, and something in it besides: taken up into the home (cfUp) it is gone, or holds hidden files alone */
typedef struct { int mark, n; } OldC;
static void oldc_item(const char *p, int d, double s, double m, void *x) { (void)d; (void)s; (void)m; OldC *o = x; const char *n = own_name(p, CFOLD, strlen(CFOLD)); if (!n) return; if (!strcmp(n, CFOLD_MARK)) o->mark = 1; else if (!hid(n)) o->n++; }
static int oldc_is(void) { OldC o = { 0, 0 }; int more, code; char *t; int ok = list_read(CFOLD, 1, oldc_item, &o, &more, &code, &t); g_free(t); return ok && o.mark && o.n; }
/* (a button without its word says it under the pointer) */
static const char *tip_w(const char *k) { for (guint i = 0; i < G_N_ELEMENTS(TIPS); i++) if (!strcmp(TIPS[i].k, k)) return rui_tr(TIPS[i].t); return NULL; }
static char *tip_of(const Hit *h)
{
	char *s = NULL; Pane *me = PP; if (h && h->p >= 0 && h->p < TB->n) PP = TB->p[h->p]; if (h && h->k == H_TABN) s = g_strdup(rui_tr(TAB_TIP)); else if (h && h->k == H_ROW && F && h->i < RN && RE(h->i)->bad) s = g_strdup(RE(h->i)->hid ? rui_tr(HID_WHY[RE(h->i)->bad]) : DISK_WHY[RE(h->i)->bad]); else if (h && h->k == H_ROW && F && h->i < RN && RE(h->i)->to && RE(h->i)->hid) s = hid_leads(RE(h->i)); else if (h && h->k == H_DEEP) s = g_strconcat(DEEP_TIP, OLDC ? "the rest of C:" : "the rest of your home", ", and plugged-in drives (by name, not inside files yet)", NULL); else if (h && h->k == H_FTY) s = g_strdup(rui_tr("Type")); else if (h && h->k == H_FWH) s = g_strdup(rui_tr("Modified")); else if (h && h->k == H_ADDR) s = g_strdup(rui_tr(AD_TIP)); else if (h && h->k == H_CRUMB) s = shown(crumb_name(h->i)); else if (h && h->k == H_DOTS) s = g_strdup(rui_tr(AD_WAY)); else if (h && h->k == H_CHEV) { char *n = shown(crumb_name(h->i)); s = words("Folders in “{a}”", "a", n, NULL); g_free(n); } else if (h && h->k == H_MORE) s = g_strdup(rui_tr("More commands")); else if (h && h->k == H_SIZE) s = g_strdup(tip_w("size")); else if (h && h->k == H_COLH) s = g_strdup(tip_w("colh")); else if (h && h->k == H_NAV) s = g_strdup(tip_w(NAVB[h->i].k)); else if (h && h->k == H_SORT) s = g_strdup(tip_w("so")); else if (h && h->k == H_SIDE && ((SItem *)g_ptr_array_index(SI, h->i))->k == S_MORE) { char *n = g_strdup(""); for (int i = h->i - 1; i >= 0 && !*n; i--) { const SItem *u = g_ptr_array_index(SI, i); if (u->deep < ((SItem *)g_ptr_array_index(SI, h->i))->deep) { g_free(n); n = g_strdup(u->t); } } s = words(MORE_TIP, "a", n, NULL); g_free(n); }
	else if (h && h->k == H_CMD && !strcmp(CMDS[h->i].k, "sod")) s = g_strdup(tip_w(SD > 0 ? "sod1" : "sod0")); else if (h && h->k == H_CMD && tip_w(CMDS[h->i].k)) s = g_strdup(tip_w(CMDS[h->i].k)); else if (h && h->k == H_CMD) { char *b = tr_btn(CMDS[h->i].t), *sp = strchr(b, ' '); const char *key = NULL; for (guint q = 0; q < G_N_ELEMENTS(BKEYS); q++) if (!strcmp(BKEYS[q].k, CMDS[h->i].k)) key = BKEYS[q].t; s = key ? g_strdup_printf("%s (%s)", sp ? sp + 1 : b, key) : g_strdup(sp ? sp + 1 : b); g_free(b); }
	PP = me; return s;
}
static gboolean tip(GtkWidget *w, gint x, gint y, gboolean kb, GtkTooltip *t, gpointer d)
{
	(void)w; (void)kb; (void)d; const Hit *h = hit_at(x, y); char *s = tip_of(h); if (!s) return FALSE; GdkRectangle r = { (int)h->x, (int)h->y, (int)h->w, (int)h->h }; gtk_tooltip_set_text(t, s); gtk_tooltip_set_tip_area(t, &r); g_free(s); return TRUE;
}
static gboolean focus_in(GtkWidget *w, GdkEventFocus *e, gpointer d) { (void)w; (void)e; (void)d; used(); return FALSE; }
static void restyle(void *d) { (void)d; if (AD_ON || SR_ON || NM_ON) ad_style(); EACH_PANE(view_reset()); side_make(); redraw(); }

int main(int argc, char **argv)
{
	/* (one heap for the window and its threads, and a large answer always memory of its own, so the 25 MB a very large home is told in go
	   back when they are read: kept, they doubled what the window holds) */
	mallopt(M_ARENA_MAX, 1); mallopt(M_MMAP_THRESHOLD, 256 * 1024);
	const char *start = argc > 1 && argv[1][0] != '-' ? argv[1] : NULL; char *at = start ? g_strdup(start) : NULL;
	rui_tr_more(FILES_TR, G_N_ELEMENTS(FILES_TR)); if (!rui_init(&argc, &argv, "files")) return 1;
	/* (the account: its id from the settings' answer, its name from the accounts' list, which holds no key; desktop/session is not asked, whose
	   answer has them) */
	{ RuiJ *s = rui_get("/api/desktop/settings"); const char *a = rui_jstr(s, "acct"); snprintf(ACCT, sizeof ACCT, "%s", a ? a : ""); GUEST = !strcmp(ACCT, "guest"); rui_jfree(s); RuiJ *l = rui_get("/api/desktop/accounts"), *v = rui_jprop(l, "accounts");
	  for (int i = 0; i < rui_jlen(v); i++) { RuiJ *x = rui_jat(v, i); const char *id = rui_jstr(x, "id"), *n = rui_jstr(x, "n"); if (id && n && !strcmp(id, ACCT)) snprintf(ME, sizeof ME, "%s", n); } rui_jfree(l);
	  if (!ACCT[0] || strspn(ACCT, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-") != strlen(ACCT)) { g_printerr("rudolf-files: nobody is signed in\n"); return 1; }
	  char *u = g_utf8_strup(ME, -1); GString *g = g_string_new(NULL); int n = 0; for (char *p = u; *p && n < 40; p = g_utf8_next_char(p), n++) { gunichar c = g_utf8_get_char(p); g_string_append_unichar(g, c < 128 && strchr("\\/:*?\"<>|", (int)c) ? '_' : c); } snprintf(UNAME, sizeof UNAME, "%s", g->str); g_free(u); g_string_free(g, TRUE); }
	HITS = g_array_new(FALSE, FALSE, sizeof(Hit)); TABS = g_ptr_array_new(); PANES = g_ptr_array_new(); { Tab *t = g_new0(Tab, 1); PP = t->p[0] = pane_new(); t->n = 1; g_ptr_array_add(TABS, t); } col_read();
	UNDO = g_ptr_array_new_with_free_func(done_free); SHUT = shut_read(); HASD = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); NODES = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, node_free); WAY = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); OLDC = oldc_is(); { RuiJ *o = ls_get("bd95xhid"); HIDDEN = rui_jbool(o, "x") && hid_can(); rui_jfree(o); } USED = g_get_monotonic_time();
	{ RuiJ *o = ls_get("bd95xico"); int v = (int)rui_jnum(o, "x", 100); for (guint i = 0; i < G_N_ELEMENTS(XZ); i++) if (v == (int)XZ[i]) ICO = v; rui_jfree(o); }
	SI = g_ptr_array_new_with_free_func(si_free); DISKS = g_ptr_array_new_with_free_func(drive_free); FAVS = g_ptr_array_new_with_free_func(fav_free); LNK = g_ptr_array_new_with_free_func(lnk_free); side_make();
	{ RuiJ *o = ls_get("bd95set"), *s = rui_jprop(o, "x"); const char *v = rui_jstr(s, "xview"); XVIEW = NEWVIEW = v && (!strcmp(v, "icons") || !strcmp(v, "thumbs")) ? 1 : 0; rui_jfree(o); }   /* (S.xview; thumbnails are icons here until step 2) */
	/* the page's window: 900 x 560 with its title bar (34 px): its body 900 x 526 */
	W = rui_window("files", "File Explorer", 900, 526); DA = gtk_drawing_area_new(); gtk_widget_set_can_focus(DA, TRUE); gtk_widget_set_size_request(DA, lround(Z(420)), lround(Z(260)));
	gtk_widget_add_events(DA, GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK | GDK_POINTER_MOTION_MASK | GDK_LEAVE_NOTIFY_MASK | GDK_SCROLL_MASK | GDK_SMOOTH_SCROLL_MASK | GDK_KEY_PRESS_MASK);
	g_signal_connect(DA, "draw", G_CALLBACK(draw), NULL); g_signal_connect(DA, "button-press-event", G_CALLBACK(press), NULL); g_signal_connect(DA, "button-release-event", G_CALLBACK(release), NULL); g_signal_connect(DA, "motion-notify-event", G_CALLBACK(motion), NULL);
	g_signal_connect(DA, "leave-notify-event", G_CALLBACK(leave), NULL); g_signal_connect(DA, "scroll-event", G_CALLBACK(wheel), NULL); g_signal_connect(DA, "key-press-event", G_CALLBACK(key), NULL); g_signal_connect(DA, "focus-in-event", G_CALLBACK(focus_in), NULL); gtk_widget_set_has_tooltip(DA, TRUE); g_signal_connect(DA, "query-tooltip", G_CALLBACK(tip), NULL);
	{ GtkWidget *ov = gtk_overlay_new(); gtk_container_add(GTK_CONTAINER(ov), DA); AD = rui_entry(NULL); SR = rui_entry(NULL); NM = rui_entry(NULL); for (int i = 0; i < 3; i++) { GtkWidget *q = i == 2 ? NM : i ? SR : AD; gtk_entry_set_has_frame(GTK_ENTRY(q), FALSE); gtk_overlay_add_overlay(GTK_OVERLAY(ov), q); gtk_widget_set_no_show_all(q, TRUE); } gtk_entry_set_max_length(GTK_ENTRY(SR), 1000); g_signal_connect(ov, "get-child-position", G_CALLBACK(ad_where), NULL);
	  g_signal_connect(SR, "key-press-event", G_CALLBACK(sr_key), NULL); g_signal_connect(SR, "focus-out-event", G_CALLBACK(sr_out), NULL); g_signal_connect(SR, "notify::cursor-position", G_CALLBACK(state_soon), NULL); g_signal_connect(SR, "changed", G_CALLBACK(sr_typed), NULL);
	  g_signal_connect(NM, "key-press-event", G_CALLBACK(nm_key), NULL); g_signal_connect(NM, "focus-out-event", G_CALLBACK(nm_out), NULL); g_signal_connect(NM, "notify::cursor-position", G_CALLBACK(state_soon), NULL); g_signal_connect(NM, "changed", G_CALLBACK(state_soon), NULL);
	  g_signal_connect(AD, "key-press-event", G_CALLBACK(ad_key), NULL); g_signal_connect(AD, "focus-out-event", G_CALLBACK(ad_out), NULL); g_signal_connect(AD, "notify::cursor-position", G_CALLBACK(state_soon), NULL); g_signal_connect(AD, "changed", G_CALLBACK(state_soon), NULL); gtk_box_pack_start(GTK_BOX(W->body), ov, TRUE, TRUE, 0); } g_signal_connect(W->win, "destroy", G_CALLBACK(gtk_main_quit), NULL); rui_on_settings(restyle, NULL); gtk_widget_show_all(W->win); gtk_widget_grab_focus(DA);
	rui_colour_vision(W, 0); rui_shell_lines(shell_line);
	Path *p = at ? path_of(at) : path_home(NULL); go(p, 0); g_ptr_array_unref(p); g_free(at); side_read(); gtk_main(); change_wait(); return 0;
}
