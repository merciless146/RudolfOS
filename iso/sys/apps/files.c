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
 *     one folder of the account's (read when it is opened, on a thread: its own names, nothing below them), home/stat for a favourite or a
 *     recent file, idbm/get for the dates the page shows (its "meta"), disks, lsync for the account's orders, favourites and recent files. It
 *     opens no file and no folder by itself, so the session, the lock, the per-account users and the confinement hold for it as for the page;
 *   - a file is opened by the desktop's page, in the app the page picks (openPath): this program only names it to the native shell, on the
 *     socket the shell gave it when it started it (rudolf-ui.c rui_shell_hand; rudolf-native.c's fx_*), which no other program has;
 *   - the Desktop folder lists the desktop's app shortcuts above its files, as the page's does: the shell, which has the desktop, sends them
 *     on that socket (its fx_desk), and does what is chosen of them;
 *   - the names of files are untrusted: they are parsed by a reader that takes nothing but JSON (below), made valid UTF-8 for the screen
 *     only, drawn as one line of plain text (never as markup), and escaped byte by byte into a request; a name that holds a "/" or is "."
 *     or ".." is not taken at all;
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
#include "files-gen.h"
#define LK (&LOOK[RUI.dark ? 1 : 0])

/* ------------------------------------------------------------------ the places: the page's paths (C:\USERS\ANN\DOCUMENTS\Letters), as parts */
typedef GPtrArray Path;   /* of char *: "C:", "USERS", "ANN", ... */
static RuiWin *W; static GtkWidget *DA;
static char ACCT[80], ME[128], UNAME[180];   /* (UNAME: the page's uname(): the account's name as a folder of C:\USERS) */
static Path *path_new(void) { return g_ptr_array_new_with_free_func(g_free); }
static Path *path_dup(Path *p) { Path *o = path_new(); for (guint i = 0; i < p->len; i++) g_ptr_array_add(o, g_strdup(g_ptr_array_index(p, i))); return o; }
#define PN(p, i) ((char *)g_ptr_array_index(p, i))
static Path *path_of(const char *s)   /* (as the page writes one: parts joined by \) */
{
	Path *o = path_new(); char **v = g_strsplit(s, "\\", -1);
	for (int i = 0; v[i]; i++) if (*v[i] && strcmp(v[i], ".") && strcmp(v[i], "..") && !strchr(v[i], '/')) g_ptr_array_add(o, g_strdup(v[i]));
	g_strfreev(v); if (!o->len || g_ascii_strcasecmp(PN(o, 0), "C:")) { g_ptr_array_set_size(o, 0); g_ptr_array_add(o, g_strdup("C:")); } return o;
}
static char *path_join(Path *p, const char *sep) { GString *s = g_string_new(NULL); for (guint i = 0; i < p->len; i++) { if (i) g_string_append(s, sep); g_string_append(s, PN(p, i)); } return g_string_free(s, FALSE); }
static int path_eq(Path *a, Path *b) { if (a->len != b->len) return 0; for (guint i = 0; i < a->len; i++) if (strcmp(PN(a, i), PN(b, i))) return 0; return 1; }
#define RECENT "Recent files"   /* (the place Recent, the page's own word for it in the address: never a path's first part, which is always C:) */
static Path *path_recent(void) { Path *o = path_new(); g_ptr_array_add(o, g_strdup(RECENT)); return o; }
static int is_recent(Path *p) { return p->len == 1 && !strcmp(PN(p, 0), RECENT); }
static Path *path_home(const char *sub) { Path *o = path_new(); g_ptr_array_add(o, g_strdup("C:")); g_ptr_array_add(o, g_strdup("USERS")); g_ptr_array_add(o, g_strdup(UNAME)); if (sub) g_ptr_array_add(o, g_strdup(sub)); return o; }
/* the page's name of a folder at the home's top and the disk's (home56.js HD_TOP) */
static const char *top_disk(const char *n) { for (guint i = 0; i < G_N_ELEMENTS(TOPS); i++) if (!strcmp(TOPS[i].k, n)) return TOPS[i].t; return n; }
static const char *top_page(const char *n) { for (guint i = 0; i < G_N_ELEMENTS(TOPS); i++) if (!strcmp(TOPS[i].t, n)) return TOPS[i].k; return n; }
/* where a path is in the account's folder on the disk ("Documents/Letters"; "" the folder itself), NULL when it is not in it: C:\ is the
   home's own "Drive C" (1.6.4 Part 20, item 1), C:\USERS holds the account alone, another account's folder is never this one's */
enum { P_HOME, P_C, P_USERS, P_NONE };
static char *path_rel(Path *p, int *kind)
{
	guint from = 1; GString *s = g_string_new(NULL); *kind = P_C;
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

/* ------------------------------------------------------------------ rudolfd's answers read as they come: a JSON reader that keeps nothing.
   A home of 200,000 entries is some 25 MB of JSON: librudolf-ui's reader would make a tree of all of it, where this takes only the names
   of the folder being opened. Anything that is not JSON ends the reading (0) */
typedef struct { const char *p, *e; GString *s; } JR;
static void jr_ws(JR *j) { while (j->p < j->e && (*j->p == ' ' || *j->p == '\n' || *j->p == '\r' || *j->p == '\t')) j->p++; }
static int jr_ch(JR *j, char c) { jr_ws(j); if (j->p < j->e && *j->p == c) { j->p++; return 1; } return 0; }
static int jr_hex(JR *j, gunichar *u) { if (j->e - j->p < 4) return 0; gunichar v = 0; for (int i = 0; i < 4; i++) { int h = g_ascii_xdigit_value(*j->p++); if (h < 0) return 0; v = v << 4 | h; } *u = v; return 1; }
static int jr_str(JR *j)   /* (into j->s) */
{
	if (!jr_ch(j, '"')) return 0;
	g_string_truncate(j->s, 0);
	while (j->p < j->e) {
		const char *q = j->p; while (q < j->e && *q != '"' && *q != '\\') q++;
		g_string_append_len(j->s, j->p, q - j->p); j->p = q; if (q >= j->e) return 0;
		if (*j->p++ == '"') return 1;
		if (j->p >= j->e) return 0;
		char c = *j->p++; const char *k = strchr("b\bf\fn\nr\rt\t", c);
		if (c == 'u') { gunichar u, v; if (!jr_hex(j, &u)) return 0;
			if (u >= 0xd800 && u < 0xdc00 && j->e - j->p >= 6 && j->p[0] == '\\' && j->p[1] == 'u') { const char *was = j->p; j->p += 2; if (!jr_hex(j, &v)) return 0; if (v >= 0xdc00 && v < 0xe000) u = 0x10000 + ((u - 0xd800) << 10) + (v - 0xdc00); else j->p = was; }
			if (!u || (u >= 0xd800 && u < 0xe000)) u = 0xfffd;
			g_string_append_unichar(j->s, u); }
		else g_string_append_c(j->s, c && k && !((k - "b\bf\fn\nr\rt\t") & 1) ? k[1] : c);
	}
	return 0;
}
static int jr_num(JR *j, double *v)
{
	jr_ws(j); char b[40]; size_t n = 0; while (j->p < j->e && n < sizeof b - 1 && (isdigit((unsigned char)*j->p) || strchr("+-.eE", *j->p))) b[n++] = *j->p++;
	b[n] = 0; char *end; *v = g_ascii_strtod(b, &end); return n && !*end;
}
static int jr_skip(JR *j, int depth)
{
	jr_ws(j); if (j->p >= j->e || depth > 40) return 0;
	char c = *j->p; double v;
	if (c == '"') return jr_str(j);
	if (c == '{' || c == '[') { char end = c == '{' ? '}' : ']'; j->p++; if (jr_ch(j, end)) return 1;
		do { if (c == '{' && (!jr_str(j) || !jr_ch(j, ':'))) return 0; if (!jr_skip(j, depth + 1)) return 0; } while (jr_ch(j, ',')); return jr_ch(j, end); }
	for (const char *const *k = (const char *const[]){ "true", "false", "null", NULL }; *k; k++) { size_t n = strlen(*k); if ((size_t)(j->e - j->p) >= n && !memcmp(j->p, *k, n)) { j->p += n; return 1; } }
	return jr_num(j, &v);
}
/* {"items":[{"p","d","s","m",...}...],"more":bool,"total":N}: cb for each item, in order; 1 when all of it was read. MORE: 0, or, of a folder
   rudolfd could not list whole, how many items it has (1 when it does not say) */
typedef void (*ItemFn)(const char *p, int d, double s, double m, void *x);
static int items_read(const char *t, size_t n, int *more, ItemFn cb, void *x)
{
	JR j = { t, t + n, g_string_new(NULL) }; GString *nm = g_string_new(NULL); int ok = 0; *more = 0;
	if (!jr_ch(&j, '{')) goto out;
	do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out;
		if (!strcmp(j.s->str, "more")) { jr_ws(&j); if (j.p < j.e && *j.p == 't' && !*more) *more = 1; if (!jr_skip(&j, 0)) goto out; }
		else if (!strcmp(j.s->str, "total")) { double v; if (!jr_num(&j, &v)) goto out; if (v > 1 && v < 2e9) *more = (int)v; }
		else if (strcmp(j.s->str, "items")) { if (!jr_skip(&j, 0)) goto out; }
		else { if (!jr_ch(&j, '[')) goto out;
			if (!jr_ch(&j, ']')) { do { double d = 0, s = 0, m = 0, *v; g_string_truncate(nm, 0); if (!jr_ch(&j, '{')) goto out;
					do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out;
						const char *k = j.s->str; v = !strcmp(k, "d") ? &d : !strcmp(k, "s") ? &s : !strcmp(k, "m") ? &m : NULL;
						if (!strcmp(k, "p")) { if (!jr_str(&j)) goto out; g_string_assign(nm, j.s->str); } else if (v) { if (!jr_num(&j, v)) goto out; } else if (!jr_skip(&j, 0)) goto out;
					} while (jr_ch(&j, ','));
					if (!jr_ch(&j, '}')) goto out; if (nm->len) cb(nm->str, d != 0, s, m, x);
				} while (jr_ch(&j, ',')); if (!jr_ch(&j, ']')) goto out; } }
	} while (jr_ch(&j, ',')); ok = jr_ch(&j, '}');
out:	g_string_free(j.s, TRUE); g_string_free(nm, TRUE); return ok;
}

/* ------------------------------------------------------------------ a folder: its entries, read on a thread */
typedef struct { char *n, *v; const char *type, *icon; int d, kids, disk; double s, m; char *low, *sub; Path *at; } Ent;   /* m: the date the page shows (0: none); n: the name as it is (in Recent, the whole path: two may have one name); v: as it is shown (n when the same); kids: how many are in a folder, -1 not asked yet; at, sub: in Recent, where it is, and its folder as it is shown */
typedef struct { Path *path; GPtrArray *e; GStringChunk *str; char *err; int more, gone; guint id; } Folder;
static void ent_free(gpointer p) { Ent *e = p; if (e->v != e->n) g_free(e->v); g_free(e->n); g_free(e->low); g_free(e->sub); if (e->at) g_ptr_array_unref(e->at); g_free(e); }
static void folder_free(Folder *f) { if (!f) return; if (f->path) g_ptr_array_unref(f->path); g_ptr_array_unref(f->e); g_string_chunk_free(f->str); g_free(f->err); g_free(f); }
static char *ext_of(const char *n) { const char *d = strrchr(n, '.'); return d && d[1] ? g_utf8_strup(d + 1, -1) : g_strdup(""); }   /* (the page's ext()) */
/* the page's fType and fIcon. A file the page has not read into itself is "on the disk": a large one (home56.js hdLarge: past 1.5 MB, in
   Games past 64 KB), and every one in a folder of the home that is not the desktop's own (hdLoadRest) */
static void ent_kind(Folder *f, Ent *e, const char *rel)
{
	if (e->d) { e->type = "Folder"; e->icon = "📁"; return; }
	int own = !strchr(rel, '/') || g_str_has_prefix(rel, "Games/"); for (guint i = 0; !own && i < G_N_ELEMENTS(TOPS); i++) { size_t n = strlen(TOPS[i].t); own = !strncmp(rel, TOPS[i].t, n) && rel[n] == '/'; }
	e->disk = !own || e->s > 1.5 * 1048576 || (e->s > 65536 && g_str_has_prefix(rel, "Games/"));
	char *x = ext_of(e->v); const char *t = NULL, *ic = NULL;
	for (guint i = 0; *x && i < G_N_ELEMENTS(KINDS); i++) if (!strcmp(KINDS[i].e, x)) { t = KINDS[i].type; ic = KINDS[i].icon; }
	char *ty = t ? g_strdup(t) : *x ? g_strdup_printf("%s file", x) : g_strdup("File"), *all = e->disk ? g_strdup_printf("%s · on the disk", ty) : g_strdup(ty);
	e->type = g_string_chunk_insert_const(f->str, all); e->icon = e->disk ? "💽" : ic ? ic : "📃"; g_free(x); g_free(ty); g_free(all);
}
/* (what the page does not list: a name that starts with a dot, and "__proto__", a name its own lists cannot hold: home56.js hdHid) */
static int hid(const char *n) { return *n == '.' || !strcmp(n, "__proto__"); }
typedef struct { Folder *f; const char *rel; size_t rl; GHashTable *by; int top, dots, mark; } Take;   /* dots: ask for the names that start with a dot too, to find Drive C's own mark */
static Ent *ent_add(Take *k, const char *n, int d, double s)
{
	if (g_hash_table_lookup(k->by, n)) return g_hash_table_lookup(k->by, n);
	Ent *e = g_new0(Ent, 1); e->n = g_strdup(n); char *v = shown(k->top ? top_page(n) : n); if (strcmp(v, n)) e->v = v; else { g_free(v); e->v = e->n; }
	if (k->top && strcmp(top_page(n), n)) { g_hash_table_insert(k->by, g_strdup(n), e); g_free(e->n); e->n = g_strdup(top_page(n)); }   /* (the page's name of one of the home's own folders is its name here) */
	else g_hash_table_insert(k->by, g_strdup(n), e);
	e->d = d; e->s = s; e->kids = -1; char *r = g_strdup_printf("%s%s%s", k->rel, k->rl ? "/" : "", n); ent_kind(k->f, e, r); g_free(r); g_ptr_array_add(k->f->e, e); return e;
}
/* (an answer's name is its path from the account's folder: only what is in REL itself, whatever else is told) */
static const char *own_name(const char *p, const char *rel, size_t rl) { if (rl) { if (strncmp(p, rel, rl) || p[rl] != '/') return NULL; p += rl + 1; } return *p && !strchr(p, '/') && strcmp(p, "..") && strcmp(p, ".") ? p : NULL; }
static void take_item(const char *p, int d, double s, double m, void *x)
{
	(void)m; Take *k = x; const char *n = own_name(p, k->rel, k->rl); if (!n) return; if (!strcmp(n, CFOLD_MARK)) k->mark = 1; if (!hid(n)) ent_add(k, n, d, s);
}
static char *err_of(int code, const char *t)
{
	RuiJ *j = t ? rui_jparse(t) : NULL; const char *e = rui_jstr(j, "error"); char *r = e ? g_strdup(e) : g_strdup(code ? "Rudolf OS's system service gave no reason" : "Rudolf OS's system service did not answer"); rui_jfree(j); return r;
}
/* one folder of the account's, its own names only (home/list, which a very large home does not slow: a project folder of 238,334 files is one
   name in it): cb for each; 1 read, else the answer's code in *CODE and its text in *T (the caller's) */
static int list_read(const char *rel, int dots, ItemFn cb, void *x, int *more, int *code, char **txt)
{
	char *q = g_uri_escape_string(rel, NULL, FALSE), *u = g_strdup_printf("/api/home/list?acct=%s%s%s%s", ACCT, dots ? "" : "&nodot=1", *rel ? "&path=" : "", q); g_free(q);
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
static int lazy_rel(const char *rel) { static const char *const F1[] = { "Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos", "Games", "Drive C", NULL };
	size_t n = strcspn(rel, "/"); for (int i = 0; F1[i]; i++) if (strlen(F1[i]) == n && !strncmp(rel, F1[i], n)) return 0; return n > 0; }
static int kids_of(const char *rel) { if (lazy_rel(rel)) return -2; Count c = { rel, strlen(rel), 0 }; int more, code; char *t; int ok = list_read(rel, 0, count_item, &c, &more, &code, &t); g_free(t); return ok ? c.n : 0; }
static char *ent_rel(Folder *f, Ent *e) { Path *p = path_dup(f->path); g_ptr_array_add(p, g_strdup(e->n)); int k; char *r = path_rel(p, &k); g_ptr_array_unref(p); return r; }
/* the dates the page shows (core25.js META: when the desktop last saw a file change, kept in its database as "meta"): those of this
   folder's files. A file the page has not met yet has none, there and here */
static char *idbm_name(const char *key) { guint64 h = 0xcbf29ce484222325ULL; char *t = g_strdup_printf("rudolfos%ckv%c\"%s\"", 1, 1, key); size_t n = strlen(t); for (size_t i = 0; i < n; i++) { h ^= t[i] == 1 ? 0 : (guchar)t[i]; h *= 0x100000001b3ULL; } g_free(t); return g_strdup_printf("%016" G_GINT64_MODIFIER "x", h); }
static void meta_take(Folder *f, Take *k)
{
	int files = 0; for (guint i = 0; i < f->e->len; i++) files += !((Ent *)g_ptr_array_index(f->e, i))->d; if (!files) return;
	char *nm = idbm_name("meta"), *u = g_strdup_printf("/api/idbm/get?f=%s", nm); g_free(nm); char *t = NULL; size_t n = 0; int c = rui_http("GET", u, NULL, 0, &t, &n); g_free(u);
	if (c != 200 || !t) { g_free(t); return; }
	JR j = { t, t + n, g_string_new(NULL) }; int rec = is_recent(f->path); char *w = path_join(f->path, "/"), *pre = rec ? g_strdup("/") : g_strdup_printf("/%s/", w);   /* (in Recent the names are whole paths) */ size_t pl = strlen(pre); g_free(w); GString *key = g_string_new(NULL);
	if (jr_ch(&j, '{')) do { if (!jr_str(&j) || !jr_ch(&j, ':')) break; if (strcmp(j.s->str, "v")) { if (!jr_skip(&j, 0)) break; continue; }
		if (jr_ch(&j, '{')) do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out; Ent *e = NULL;
			if (!strncmp(j.s->str, pre, pl) && (rec || !strchr(j.s->str + pl, '/'))) { g_string_assign(key, j.s->str + pl); e = g_hash_table_lookup(k->by, key->str); }
			if (!e || e->d) { if (!jr_skip(&j, 0)) goto out; continue; }
			if (!jr_ch(&j, '{')) goto out; do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out; double v; if (!strcmp(j.s->str, "m")) { if (!jr_num(&j, &v)) goto out; e->m = v; } else if (!jr_skip(&j, 0)) goto out; } while (jr_ch(&j, ',')); if (!jr_ch(&j, '}')) goto out;
		} while (jr_ch(&j, ','));
		break;
	} while (jr_ch(&j, ','));
out:	g_string_free(j.s, TRUE); g_string_free(key, TRUE); g_free(pre); g_free(t);
}
static RuiJ *ls_get(const char *k);
/* Recent (core25.js recentList: bd95recent, the newest first, those that are still there), each asked for by itself */
static void recent_read(Folder *f)
{
	Take k = { f, "", 0, g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL), 0, 0, 0 }; RuiJ *o = ls_get("bd95recent"), *l = rui_jprop(o, "x");
	for (int i = 0; i < rui_jlen(l) && i < 60; i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t || strncmp(t, "C:\\", 3)) continue;
		Path *p = path_of(t); char *key = path_join(p, "/"); int kind; char *rel = p->len > 1 ? path_rel(p, &kind) : NULL; if (!rel || !*rel || g_hash_table_contains(k.by, key)) { g_ptr_array_unref(p); g_free(key); g_free(rel); continue; }
		char *q = g_uri_escape_string(rel, NULL, FALSE), *u = g_strdup_printf("/api/home/stat?acct=%s&path=%s", ACCT, q), *a = NULL; g_free(q); size_t n = 0; int c = rui_http("GET", u, NULL, 0, &a, &n); g_free(u);
		if (c == 200 && a) { RuiJ *j = rui_jparse(a), *it = rui_jprop(j, "item"); if (it) { Ent *e = g_new0(Ent, 1); const char *nm = PN(p, p->len - 1); e->n = path_join(p, "\\"); e->v = shown(nm); e->d = rui_jnum(it, "d", 0) != 0; e->s = rui_jnum(it, "s", 0);
			Path *up = path_dup(p); g_ptr_array_set_size(up, up->len - 1); char *w = path_join(up, "\\"); e->sub = shown(w); g_free(w); g_ptr_array_unref(up); e->at = path_dup(p); ent_kind(f, e, rel); e->kids = e->d ? kids_of(rel) : 0; g_ptr_array_add(f->e, e); g_hash_table_insert(k.by, g_strdup(key), e); } rui_jfree(j); }
		else if (c != 404 && !f->err) f->err = err_of(c, a);   /* (locked, or no answer: said, never taken for "none") */
		g_free(a); g_ptr_array_unref(p); g_free(key); g_free(rel); }
	rui_jfree(o); if (f->e->len) meta_take(f, &k); g_hash_table_unref(k.by);
}
static Folder *folder_read(Path *p)   /* (on a thread: nothing of GTK's here) */
{
	Folder *f = g_new0(Folder, 1); f->path = path_dup(p); f->e = g_ptr_array_new_with_free_func(ent_free); f->str = g_string_chunk_new(1024);
	if (is_recent(p)) { recent_read(f); return f; }
	int kind; char *rel = path_rel(p, &kind); if (!rel) { f->err = g_strdup("it belongs to another account"); return f; }
	Take k = { f, rel, strlen(rel), g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL), kind == P_HOME && !*rel, kind == P_C && p->len == 1, 0 };
	if (kind == P_USERS) { if (folder_take(&k)) { int n = f->e->len; g_hash_table_remove_all(k.by); g_ptr_array_set_size(f->e, 0); ent_add(&k, UNAME, 1, 0)->kids = n; } }
	else if (folder_take(&k)) { if (k.dots && !k.mark) f->gone = 1; if (kind == P_C && p->len == 1) ent_add(&k, "USERS", 1, 0)->kids = 1; meta_take(f, &k);   /* (C:\USERS is in an account's C:\ though its Drive C has no such folder: cfold64.js) */
		/* (how much is in its folders: as many as 30 ms allow come with it, so an ordinary folder is drawn once; the rest once they are in view: kids_want) */
		gint64 t0 = g_get_monotonic_time(); for (guint i = 0; i < f->e->len && g_get_monotonic_time() - t0 < 30000; i++) { Ent *e = g_ptr_array_index(f->e, i); if (e->d && e->kids < 0) { char *r = ent_rel(f, e); e->kids = r ? kids_of(r) : 0; g_free(r); } } }
	g_hash_table_unref(k.by); g_free(rel); malloc_trim(0); return f;   /* (a large answer's memory given back at once) */
}

/* ------------------------------------------------------------------ the desktop's app shortcuts (My Computer, Notepad...), which the page's File
   Explorer lists first in the account's Desktop folder (files25.js deskLinks): not files, so never counted, sorted or chosen with them; opened
   as on the desktop, and in their menu taken off it or pinned. The native shell sends them (shell_line) */
typedef struct { Ent e; char *cell, *k; int rm; GdkPixbuf *pix; cairo_surface_t *im; int px; } Lnk;   /* e: what the views draw (its name, "Shortcut", its emoji); cell: its name on the desktop, k: the app the taskbar knows (NULL: none); rm: it can be taken off; im: its picture at PX px */
static GPtrArray *LNK; static int LS = -1, LF;   /* the one chosen (by itself, beside the files chosen, as in the page), and whether the keys are on it */
static void lnk_free(gpointer p) { Lnk *l = p; if (l->e.v != l->e.n) g_free(l->e.v); g_free(l->e.n); g_free((char *)l->e.icon); g_free(l->cell); g_free(l->k); if (l->pix) g_object_unref(l->pix); if (l->im) cairo_surface_destroy(l->im); g_free(l); }
#define LN(i) ((Lnk *)g_ptr_array_index(LNK, i))

/* ------------------------------------------------------------------ the pane: where it is, what is chosen, its order */
typedef struct { Path *p; } Place;
static Folder *F;                       /* the folder shown */
static GPtrArray *BACK, *FWD;           /* of Path * */
static GHashTable *SEL; static char *ANCHOR, *LAST;   /* the names chosen; the one a Shift+click counts from; the last one chosen */
static int SK, SD = 1, FFIRST = 1, VIEW;   /* the order (SORTS' place), its direction, folders first, the view (VIEWS' place) */
static double SY, SSY;                  /* the pane's and the sidebar's scroll, in pixels */
static char *SAY; static int SAYBAD; static gint64 SAYT;   /* what the status line says besides the count */
static int SEE;                         /* the chosen one is brought into view once it is drawn */
static guint GEN; static int BUSY;      /* the folder being read (its number), and whether it is slow enough to say so */
static int COLS_OK;                     /* (the columns as wide as what is in them: worked out again when 0) */
static GPtrArray *DISKS; static GString *NOTES; static gint64 T_GO; static double T_SHOWN, T_DRAW;   /* (the tests': when a folder was asked for, how long until its rows were drawn, how long the last drawing took) */
typedef struct { char *dev, *label, *model; int removable, mount, inside; } Drive;
static void drive_free(gpointer p) { Drive *d = p; g_free(d->dev); g_free(d->label); g_free(d->model); g_free(d); }
typedef struct { Path *p; int ok, dir; } Fav; static GPtrArray *FAVS;
static void fav_free(gpointer p) { Fav *f = p; g_ptr_array_unref(f->p); g_free(f); }
static void redraw(void); static void go(Path *p, int rec); static void page_at(Path *p);
static int nlnk(void)   /* (how many are listed here: all of them in the account's Desktop folder, none anywhere else) */
{
	if (!F || !LNK->len || F->path->len != 4) return 0; Path *d = path_home("DESKTOP"); int on = path_eq(d, F->path); g_ptr_array_unref(d); return on ? (int)LNK->len : 0;
}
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
	else { double x = SK == 1 ? (a->d ? 0 : a->m) : a->d ? -1 : a->s, y = SK == 1 ? (b->d ? 0 : b->m) : b->d ? -1 : b->s; c = x < y ? -1 : x > y; }
	return c ? c * SD : ucmp(a->v, b->v);
}
static void order(void) { if (!F || is_recent(F->path)) return;   /* (Recent is newest first, whatever the order) */ for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); if (!e->low) e->low = g_utf8_strdown(e->v, -1); } qsort(F->e->pdata, F->e->len, sizeof(gpointer), ent_cmp); }

/* ---- the page's storage (lsync): the order of each folder (bd95xsort:ID), the account's own (bd95xsortdef:ID), folders first */
static RuiJ *ls_get(const char *k) { char *kk = g_strdup_printf("%s:%s", k, ACCT), *e = g_uri_escape_string(kk, NULL, TRUE), *u = g_strdup_printf("/api/lsync?key=%s", e); g_free(kk); g_free(e); RuiJ *r = rui_get(u); g_free(u);
	const char *v = rui_jstr(r, "v"); char *w = v ? g_strdup_printf("{\"x\":%s}", v) : NULL; RuiJ *o = w ? rui_jparse(w) : NULL; g_free(w); rui_jfree(r); return o; }
static void jesc(GString *b, const char *s) { g_string_append_c(b, '"'); for (; *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') g_string_append_printf(b, "\\%c", c); else if (c < 32) g_string_append_printf(b, "\\u%04x", c); else g_string_append_c(b, c); } g_string_append_c(b, '"'); }
static int sort_i(const char *k) { for (guint i = 0; k && i < G_N_ELEMENTS(SORTS); i++) if (!strcmp(SORTS[i].k, k)) return i; return -1; }
static int sort_of(RuiJ *r) { int i = sort_i(rui_jsval(rui_jat(r, 0))); if (i < 0) return 0; SK = i; SD = rui_jval(rui_jat(r, 1)) < 0 ? -1 : 1; return 1; }
static void sort_sync(void)   /* (xsortGet) */
{
	if (is_recent(F->path)) return;
	char *k = path_join(F->path, "\\"); RuiJ *m = ls_get("bd95xsort"), *d = NULL, *ff = ls_get("bd95xfold"); RuiJ *fv = rui_jprop(ff, "x"); FFIRST = !(rui_jtype(fv) == 1 && !rui_jval(fv)); rui_jfree(ff);
	if (!sort_of(rui_jprop(rui_jprop(m, "x"), k))) { Path *dl = path_home("DOWNLOADS"); if (path_eq(dl, F->path)) { SK = 1; SD = -1; } else { d = ls_get("bd95xsortdef"); if (!sort_of(rui_jprop(d, "x"))) { SK = 0; SD = 1; } } g_ptr_array_unref(dl); }
	rui_jfree(m); rui_jfree(d); g_free(k);
}
static int ls_put(const char *k, const char *json)   /* (one of the account's records of the page's storage written, as rudolfd's copy of it takes a part) */
{
	GString *b = g_string_new("{\"part\":1,\"set\":{"); char *key = g_strdup_printf("%s:%s", k, ACCT); jesc(b, key); g_string_append_c(b, ':'); jesc(b, json); g_string_append(b, "}}"); int c = rui_post("/api/lsync", b->str, NULL, 0); g_free(key); g_string_free(b, TRUE); return c;
}
static void sort_keep(void)   /* (xsortSet: the whole record written again with this folder's order, as the page does) */
{
	if (is_recent(F->path)) return;
	char *k = path_join(F->path, "\\"); RuiJ *m = ls_get("bd95xsort"), *o = rui_jprop(m, "x"); GString *v = g_string_new("{");
	for (int i = 0; i < rui_jlen(o); i++) { const char *n = rui_jkey(o, i); RuiJ *r = n ? rui_jprop(o, n) : NULL; const char *s = rui_jsval(rui_jat(r, 0)); if (!s || !strcmp(n, k)) continue; if (v->len > 1) g_string_append_c(v, ','); jesc(v, n); g_string_append(v, ":["); jesc(v, s); g_string_append_printf(v, ",%d]", rui_jval(rui_jat(r, 1)) < 0 ? -1 : 1); }
	if (v->len > 1) g_string_append_c(v, ','); jesc(v, k); g_string_append_printf(v, ":[\"%s\",%d]}", SORTS[SK].k, SD);
	int c = ls_put("bd95xsort", v->str); note("sort %s %d kept %d", SORTS[SK].k, SD, c);
	g_free(k); g_string_free(v, TRUE); rui_jfree(m);
}
static void view_reset(void); static void sel_clear(void) { g_hash_table_remove_all(SEL); g_clear_pointer(&ANCHOR, g_free); g_clear_pointer(&LAST, g_free); }
static void sort_to(int k, int d) { if (!F) return; SK = k; SD = d; lnk_clear(); order(); view_reset(); sort_keep(); redraw(); }

/* ---- going somewhere: the folder read on a thread, shown when it comes (the one before it stays until then) */
typedef struct { guint gen; Path *p; int rec; Folder *f; char *sel; } Job;   /* sel: a name to choose once it is there (Open file location) */
static Path *UNDER; static guint FID;   /* (the folder Recent was opened from: Up goes back to it, as the page) */
static void row_see(int i); static int ent_i(const char *n); static void sel_one(int i);
static gboolean job_slow(gpointer g) { if (GPOINTER_TO_UINT(g) == GEN && BUSY == 1) { BUSY = 2; redraw(); } return G_SOURCE_REMOVE; }
static gboolean job_done(gpointer d)
{
	Job *j = d; if (j->gen != GEN) { folder_free(j->f); g_ptr_array_unref(j->p); g_free(j->sel); g_free(j); return G_SOURCE_REMOVE; }
	BUSY = 0; Folder *f = j->f; int same = F && path_eq(F->path, j->p);
	/* (an account whose C:\ is not in its home: before its move, 1.6.4 Part 20, item 1, or when its files are not on the disk at all. C:\
	   is then the desktop page's own storage, which nothing but the page can read: its File Explorer opens there) */
	if (f->gone && j->p->len == 1) { say(0, "%s", rui_tr("This account's C: is kept by the desktop page: its File Explorer is opened.")); page_at(j->p); folder_free(f); }
	else if (f->gone && !f->e->len) { say(1, "%s", rui_tr("That folder does not exist.")); folder_free(f); }
	else if (f->err && !f->e->len) { if (is_recent(j->p)) say(1, "%s: %s.", rui_tr("Recent"), f->err); else { char *n = shown(PN(j->p, j->p->len - 1)); say(1, "%s: %s.", n, f->err); g_free(n); } folder_free(f); }
	else {
		if (j->rec == 1 && F && !same) { g_ptr_array_add(BACK, path_dup(F->path)); if (!is_recent(j->p)) g_ptr_array_set_size(FWD, 0); }
		if (!same) { sel_clear(); SY = 0; } g_clear_pointer(&SAY, g_free); lnk_clear();
		folder_free(F); F = f; F->id = ++FID; if (!is_recent(F->path)) { if (UNDER) g_ptr_array_unref(UNDER); UNDER = path_dup(F->path); } if (!same) sort_sync(); order(); view_reset();
		if (g_hash_table_size(SEL)) { GHashTable *s = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); if (g_hash_table_contains(SEL, e->n)) g_hash_table_add(s, g_strdup(e->n)); } g_hash_table_unref(SEL); SEL = s; }   /* (what was chosen and is still there) */
		char *t = path_join(F->path, "\\"), *s = shown(t), *ti = g_strdup_printf("%s - %s%s", rui_tr("File Explorer"), s, F->path->len == 1 && !is_recent(F->path) ? "\\" : ""); gtk_window_set_title(GTK_WINDOW(W->win), ti); g_free(t); g_free(s); g_free(ti);
		if (j->sel) { int i = ent_i(j->sel); if (i >= 0) { sel_one(i); SEE = 1; } } if (f->err) say(1, "%s: %s.", rui_tr("Recent"), f->err); }   /* (some of Recent only: why) */
	g_ptr_array_unref(j->p); g_free(j->sel); g_free(j); redraw(); return G_SOURCE_REMOVE;
}
static gpointer job_run(gpointer d) { Job *j = d; j->f = folder_read(j->p); g_idle_add(job_done, j); return NULL; }
static void go_sel(Path *p, int rec, const char *sel) { Job *j = g_new0(Job, 1); j->sel = g_strdup(sel); j->gen = ++GEN; j->p = path_dup(p); j->rec = rec; BUSY = 1; T_GO = g_get_monotonic_time(); g_timeout_add(400, job_slow, GUINT_TO_POINTER(GEN)); g_thread_unref(g_thread_new("folder", job_run, j)); }
static void go(Path *p, int rec) { go_sel(p, rec, NULL); }
static void step(GPtrArray *from, GPtrArray *to) { if (!from->len || !F) return; Path *p = g_ptr_array_steal_index(from, from->len - 1); g_ptr_array_add(to, path_dup(F->path)); go(p, 0); g_ptr_array_unref(p); }
static void go_up(void) { if (F && is_recent(F->path)) { if (UNDER) { Path *p = path_dup(UNDER); go(p, 1); g_ptr_array_unref(p); } return; } if (!F || F->path->len < 2) return; Path *p = path_dup(F->path); g_ptr_array_set_size(p, p->len - 1); go(p, 1); g_ptr_array_unref(p); }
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
	Path *q = path_dup(p); char *s = NULL; while (!(s = path_line(q)) && q->len > 1) g_ptr_array_set_size(q, q->len - 1);   /* (or the nearest folder above it that can be named) */
	char *l = g_strdup_printf("page %s", s ? s : "C:\\"); if (!ask(l)) ask_failed(); g_free(l); g_free(s); g_ptr_array_unref(q);
}
static void open_file(Path *p)
{
	char *s = path_line(p); if (!s) { say(1, "%s", rui_tr("This file\342\200\231s name cannot be opened from here: rename it first.")); return; }
	char *l = g_strdup_printf("openfile %s", s); if (!ask(l)) ask_failed(); g_free(l); g_free(s);
}
static void open_ent(Ent *e)
{
	Path *p = path_dup(e->at ? e->at : F->path); if (!e->at) g_ptr_array_add(p, g_strdup(e->n)); if (e->d) go(p, 1); else open_file(p); g_ptr_array_unref(p);
}

/* ---- what the native shell sends by itself: "desk {...}", the desktop's shortcuts, at the start and whenever they change (rudolf-native.c
   fx_desk), and whether the screen has high contrast's contrast already */
static void view_reset(void);
static void shell_line(const char *l)
{
	if (strncmp(l, "desk ", 5)) return; RuiJ *o = rui_jparse(l + 5), *a = rui_jprop(o, "icons"), *pics = rui_jprop(o, "pics"); if (!o) return; note("desk %d", rui_jlen(a));
	rui_colour_vision(W, rui_jnum(o, "gamma", 0) != 0); if (rui_jtype(a) != 4) { rui_jfree(o); return; }   /* (the desktop's icons are not there yet: those known are kept) */
	g_ptr_array_set_size(LNK, 0); lnk_clear();
	for (int i = 0; i < rui_jlen(a) && i < 200; i++) { RuiJ *x = rui_jat(a, i); const char *c = rui_jstr(x, "c"), *n = rui_jstr(x, "n"), *ic = rui_jstr(x, "e"), *k = rui_jstr(x, "k"), *p = rui_jstr(x, "p"); if (!c || !n || !*n) continue;
		Lnk *q = g_new0(Lnk, 1); q->e.n = g_strdup(n); q->e.v = shown(n); q->e.type = "Shortcut"; q->e.icon = g_strdup(ic && *ic ? ic : "🔗"); q->cell = g_strdup(c); q->k = g_strdup(k); q->rm = rui_jnum(x, "rm", 0) != 0;
		const char *b = p ? rui_jstr(pics, p) : NULL; if (b) { gsize sz = 0; guchar *d = g_base64_decode(b, &sz); GdkPixbufLoader *ld = gdk_pixbuf_loader_new_with_type("png", NULL);   /* (PNG and nothing else) */
			if (ld) { int ok = gdk_pixbuf_loader_write(ld, d, sz, NULL); ok = gdk_pixbuf_loader_close(ld, NULL) && ok; GdkPixbuf *px = ok ? gdk_pixbuf_loader_get_pixbuf(ld) : NULL; if (px) q->pix = g_object_ref(px); g_object_unref(ld); } g_free(d); }
		g_ptr_array_add(LNK, q); }
	rui_jfree(o); view_reset(); redraw();
}
static void lnk_ask(const char *what, Lnk *l) { char *s = g_strdup_printf("desk%s %s", what, l->cell); if (!ask(s)) ask_failed(); g_free(s); }
static int lnk_single(void) { RuiJ *o = ls_get("bd95set"); int y = rui_jbool(rui_jprop(o, "x"), "msingle"); rui_jfree(o); return y; }   /* (Mouse › Open files and folders with a single click: in File Explorer the page has it for these alone) */

/* ---- how much is in the folders in view, asked for on a thread as they are drawn (a folder's own answer does not say it) */
typedef struct { guint id; GPtrArray *n, *rel; GArray *c; } Kids; static int KBUSY;
static void view_reset(void);
static gboolean kids_done(gpointer d)
{
	Kids *k = d; KBUSY = 0; if (F && F->id == k->id) { GHashTable *h = g_hash_table_new(g_str_hash, g_str_equal); for (guint i = 0; i < k->c->len; i++) g_hash_table_insert(h, g_ptr_array_index(k->n, i), GINT_TO_POINTER(1 + g_array_index(k->c, int, i)));
		for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); int v = e->d && e->kids < 0 ? GPOINTER_TO_INT(g_hash_table_lookup(h, e->n)) : 0; if (v) e->kids = v - 1; } g_hash_table_unref(h); COLS_OK = 0; }
	redraw();   /* (another folder came meanwhile: its own are asked for as it is drawn) */
	g_ptr_array_unref(k->n); g_ptr_array_unref(k->rel); g_array_unref(k->c); g_free(k); return G_SOURCE_REMOVE;
}
static gpointer kids_run(gpointer d) { Kids *k = d; for (guint i = 0; i < k->rel->len; i++) { int n = kids_of(g_ptr_array_index(k->rel, i)); g_array_append_val(k->c, n); } g_idle_add(kids_done, k); return NULL; }
static void kids_want(int from, int to)   /* (the rows FROM to TO first, then the others of the first 500: their words are as wide as the page's column) */
{
	if (KBUSY || BUSY || !F) return; Kids *k = NULL; int n = F->e->len;
	for (int pass = 0; pass < 2; pass++) for (int i = pass ? 0 : from; i < (pass ? MIN(n, 500) : to); i++) { Ent *e = g_ptr_array_index(F->e, i); if (!e->d) { if (pass && FFIRST) break; continue; } if (e->kids != -1 || (k && k->n->len >= 64)) continue; if (pass && i >= from && i < to) continue;
		char *r = ent_rel(F, e); if (!r) { e->kids = 0; continue; }
		if (!k) { k = g_new0(Kids, 1); k->id = F->id; k->n = g_ptr_array_new_with_free_func(g_free); k->rel = g_ptr_array_new_with_free_func(g_free); k->c = g_array_new(FALSE, FALSE, sizeof(int)); }
		g_ptr_array_add(k->n, g_strdup(e->n)); g_ptr_array_add(k->rel, r); }
	if (k) { KBUSY = 1; g_thread_unref(g_thread_new("kids", kids_run, k)); }
}

/* ------------------------------------------------------------------ writing, in pixels of the screen (the page's CSS px times its scaling) */
static double Z(double v) { return v * RUI.z; }
static double B(void) { return fmax(1, floor(RUI.z)); }   /* (a 1 px border, as Chromium draws it at a scaling) */
static PangoContext *PC; static GHashTable *FM, *CW;
static PangoContext *pctx(void)
{
	if (!PC) PC = pango_font_map_create_context(pango_cairo_font_map_get_default());
	static cairo_font_options_t *was; const cairo_font_options_t *so = gdk_screen_get_font_options(gdk_screen_get_default());
	if (so && !(was && cairo_font_options_equal(so, was))) { if (was) cairo_font_options_destroy(was); was = cairo_font_options_copy(so); pango_cairo_context_set_font_options(PC, so); pango_context_set_round_glyph_positions(PC, FALSE); }   /* (only when they change: set again, every font is looked for again) */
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
	if (italic) pango_font_description_set_style(f, PANGO_STYLE_ITALIC); pango_layout_set_font_description(l, f); pango_font_description_free(f); pango_layout_set_single_paragraph_mode(l, TRUE); pango_layout_set_text(l, t, -1); return l;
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
enum { H_NAV, H_CMD, H_SORT, H_VIEW, H_SIDE, H_TH, H_ROW, H_TABX, H_PANE, H_SBAR, H_SSBAR, H_LNK };
typedef struct { int k, i; double x, y, w, h; int off; } Hit;
static GArray *HITS; static int HK = -1, HI = -1;   /* (what the pointer is over) */
static void hit(int k, int i, double x, double y, double w, double h, int off) { Hit a = { k, i, x, y, w, h, off }; g_array_append_val(HITS, a); }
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
	text(cr, t, f->x + B() + Z(N.sel_pad[3]), f->y + B() + Z(N.sel_pad[0]) + B(), FFS, 400, f->w - Z(21 + N.sel_pad[3]), 0);
}
static double list_w(const FKey *k, int n, const char *pre) { double w = 0; for (int i = 0; i < n; i++) { char *t = g_strconcat(pre, rui_tr(k[i].t), NULL); w = fmax(w, tw(t, FFS, 400)); g_free(t); } return 2 * B() + Z(N.sel_pad[1] + N.sel_pad[3]) + ceil(w) + Z(20); }   /* (Chromium: its longest choice, and 20 px for the arrow) */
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

/* ---- the sidebar: the page's sections, in its order; what it opens */
enum { S_SEC, S_GO, S_DRIVE, S_OFF, S_FILE, S_GONE };   /* S_FILE: a favourite file; S_GONE: a favourite that is not there any more */
typedef struct { int k; const char *icon; char *t; Path *p; int off, eject, fav; const char *arg; } SItem;
static GPtrArray *SI; static void si_free(gpointer p) { SItem *s = p; g_free(s->t); if (s->p) g_ptr_array_unref(s->p); g_free(s); }
static SItem *si(int k, const char *icon, char *t, Path *p) { SItem *s = g_new0(SItem, 1); s->k = k; s->icon = icon; s->t = t; s->p = p; g_ptr_array_add(SI, s); return s; }
static void sec(const char *t) { char *u = g_utf8_strup(rui_tr(t), -1); si(S_SEC, "", u, NULL); }
static void side_make(void)
{
	g_ptr_array_set_size(SI, 0); g_array_set_size(HITS, 0); sec("Home"); si(S_GO, "🏠", shown(ME), path_home(NULL));
	for (guint i = 0; i < G_N_ELEMENTS(HOMES); i++) si(S_GO, HOMES[i].icon, g_strdup(rui_tr(HOMES[i].name)), path_home(HOMES[i].k));
	si(S_GO, "🕘", g_strdup(rui_tr("Recent")), path_recent());
	if (FAVS->len) { sec("Favourites"); for (guint i = 0; i < FAVS->len; i++) { Fav *f = g_ptr_array_index(FAVS, i); char *n = shown(PN(f->p, f->p->len - 1)); const char *ic = "⭐";
			if (f->ok && !f->dir) { Folder tmp = { .str = g_string_chunk_new(64) }; Ent e = { .v = n }; ent_kind(&tmp, &e, ""); ic = e.icon; g_string_chunk_free(tmp.str); }
			si(!f->ok ? S_GONE : f->dir ? S_GO : S_FILE, ic, n, path_dup(f->p))->fav = 1; } }
	sec("This computer"); si(S_GO, "💽", g_strdup(rui_tr("Rudolf OS (C:)")), path_of("C:")); si(S_GO, "📦", g_strdup(rui_tr("Programs")), path_of("C:\\PROGRAMS"));
	for (int in = 1; in >= 0; in--) { if (!in) { sec("Drives"); }
		for (guint i = 0; i < DISKS->len; i++) { Drive *d = g_ptr_array_index(DISKS, i); if (d->inside == in) { SItem *s = si(S_DRIVE, d->removable ? "🔌" : "💽", g_strdup(d->label), NULL); s->arg = d->dev; s->eject = d->removable && d->mount; } }
		if (!in) si(S_OFF, "🎮", g_strdup(rui_tr("Games (Emu library)")), NULL); }
	sec("Network"); si(S_OFF, "🌐", g_strdup(rui_tr("Network")), NULL); sec("Trash"); si(S_OFF, "🗑️", g_strdup(rui_tr("Trash")), NULL);
	sec("Folders on this device"); si(S_OFF, "📂", g_strdup(rui_tr("Import a folder…")), NULL); si(S_OFF, "💾", g_strdup(rui_tr("Export selection to a folder…")), NULL);
}
static double side_h(void) { double h = Z(N.side_pad[0] + N.side_pad[2]); for (guint i = 0; i < SI->len; i++) h += ((SItem *)g_ptr_array_index(SI, i))->k == S_SEC ? Z(N.sh_m[0] + N.sh_m[2]) + lh(N.sh_fs[0], 400) : Z(N.si_pad[0] + N.si_pad[2]) + lh(N.si_fs[0], 400); return h; }
static double SIDE_H, SIDE_V, SIDE_Y;   /* (all of it, what is seen, its top) */
static void side_draw(cairo_t *cr, double x, double y, double H)
{
	double w = Z(N.side_w[0]), b = B(); SIDE_H = side_h(); SIDE_V = H; SIDE_Y = y; int bar = SIDE_H > H + .5; SSY = fmax(0, fmin(SSY, SIDE_H - H)); double iw = w - (bar ? SBW : 0);
	setc(cr, LK->side_bg, 1); box(cr, x, y, w, H); setc(cr, LK->side_bd, 1); cairo_rectangle(cr, round(x + w + b) - b, round(y), b, round(y + H) - round(y)); cairo_fill(cr);
	cairo_save(cr); cairo_rectangle(cr, x, y, w, H); cairo_clip(cr); double cy = y - round(SSY) + Z(N.side_pad[0]), th = lh(N.si_fs[0], 400), sh = lh(N.sh_fs[0], 400);
	for (guint i = 0; i < SI->len; i++) { SItem *s = g_ptr_array_index(SI, i);
		if (s->k == S_SEC) { cy += Z(N.sh_m[0]); if (cy + sh > y && cy < y + H) { Line n = line_ls(s->t, N.sh_fs[0], 400, N.sh_ls[0]); setc(cr, LK->sh_fg, 1); put(cr, &n, x + Z(N.sh_m[3]), cy, iw - Z(N.sh_m[1] + N.sh_m[3]), 0); } cy += sh + Z(N.sh_m[2]); continue; }
		double ih = Z(N.si_pad[0] + N.si_pad[2]) + th, ix = x + Z(N.si_m[3]), ww = iw - Z(N.si_m[1] + N.si_m[3]);
		if (cy + ih > y && cy < y + H) { int on = s->k == S_GO && F && path_eq(s->p, F->path), hot = HK == H_SIDE && HI == (int)i && s->k != S_OFF; double a = s->k == S_OFF || s->k == S_GONE ? .5 : 1;
			if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, a); double y0 = round(cy); rr(cr, round(ix), y0, round(ix + ww) - round(ix), round(cy + ih) - y0, Z(N.si_r[0])); cairo_fill(cr); }
			Line ic = line(s->icon, N.si_fs[0], 400), n = line(s->t, N.si_fs[0], 400); double tx = ix + Z(N.si_pad[3]), av = ww - Z(N.si_pad[1] + N.si_pad[3] + N.si_gap[0]) - (s->eject ? Z(24) : 0), iwd = Z(N.si_i[0]); if (iwd + n.w > av) iwd = fmax(ic.w, iwd * av / (iwd + n.w));
			if (a < 1) cairo_push_group(cr); rui_color(cr, on ? "acfg" : "fg", 1); put(cr, &ic, tx, cy + Z(N.si_pad[0]), iwd, ic.w <= iwd ? 2 : 0); rui_color(cr, on ? "acfg" : "fg", 1); put(cr, &n, tx + iwd + Z(N.si_gap[0]), cy + Z(N.si_pad[0]), av - iwd, 0); if (a < 1) faded(cr, a);
			double top = fmax(cy, y); hit(H_SIDE, i, ix, top, ww, fmin(cy + ih, y + H) - top, s->k == S_OFF); }
		cy += ih; }
	cairo_restore(cr); if (bar) { sbar(cr, x + iw, y, H, H, SIDE_H, SSY); hit(H_SSBAR, 0, x + iw, y, SBW, H, 0); }
}

/* ---- the folder's rows: the details' table (its columns as wide as Chromium lays them out) and the icons' grid */
static double COLW[4], HEADH, ROWH, LROWH, LTOP, ALLH,   /* (LROWH: a shortcut's row; LTOP: all of theirs, above the files') */ PX, PY, PW, PH; static int GCOLS; static double GW;
static GArray *GY;   /* (the icon view: where each row of icons begins, as far as they are measured) */
/* (what the pointer could press is forgotten until it is drawn again, so a press between a folder's coming and its drawing never lands on
   what has moved, or on a row that is no longer there) */
static void view_reset(void) { COLS_OK = 0; if (GY) g_array_set_size(GY, 0); if (HITS) g_array_set_size(HITS, 0); }
static char *fmt_b(double b) { if (b < 0) return g_strdup(""); if (b < 1024) return g_strdup_printf("%.0f B", b); if (b < 1048576) return g_strdup_printf("%.1f KB", b / 1024); return b < 1073741824 ? g_strdup_printf("%.2f MB", b / 1048576) : g_strdup_printf("%.1f GB", b / 1073741824); }
static char *cell(Ent *e, int c)
{
	if (c == 0) return g_strdup_printf("%s %s", e->icon, e->v); if (c == 2) return g_strdup(e->type); if (c == 3) return e->d ? e->kids < 0 ? g_strdup("") : g_strdup_printf("%d item(s)", e->kids) : fmt_b(e->s);
	if (e->d || e->m <= 0) return g_strdup(""); time_t t = (time_t)floor(e->m / 1000); struct tm tm; if (!localtime_r(&t, &tm)) return g_strdup(""); return g_strdup_printf("%d/%d/%d", tm.tm_mon + 1, tm.tm_mday, tm.tm_year + 1900);   /* (toLocaleDateString, the desktop's English) */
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
static char *head(int c) { static const char *const T[4] = { "Name", "Modified", "Type", "Size" }; return g_strdup_printf("%s%s", T[c], SK == c ? SD > 0 ? " ▴" : " ▾" : ""); }
static void cols(double w)
{
	double m[4], sum = 0, pad = Z(N.td_pad[1] + N.td_pad[3]);
	for (int c = 0; c < 4; c++) { char *h = head(c); m[c] = tw(h, N.tb_fs[0], (int)N.th_w[0]); g_free(h);
		double best[4] = { 0 }; Ent *who[4] = { NULL }; const char *seen = NULL;   /* (the few that may be the widest laid out; the rest only counted) */
		for (guint i = 0; i < F->e->len; i++) { Ent *e = g_ptr_array_index(F->e, i); if (c == 2) { if (e->type == seen) continue; seen = e->type; } char *t = c == 2 || c == 0 ? NULL : cell(e, c); double x = fastw(t ? t : c == 2 ? e->type : e->v, N.tb_fs[0]) + (c == 0 && e->sub ? fastw(e->sub, N.tb_fs[0] / 1.2) : 0); g_free(t);
			int k = 3; if (x <= best[3]) continue; while (k > 0 && x > best[k - 1]) { best[k] = best[k - 1]; who[k] = who[k - 1]; k--; } best[k] = x; who[k] = e; }
		for (int k = 0; k < 4; k++) if (who[k]) { double x; if (c == 0) { Line n = name_line(who[k]); x = n.w; g_object_unref(n.l); } else { char *t = cell(who[k], c); x = tw(t, N.tb_fs[0], 400); g_free(t); } m[c] = fmax(m[c], fmin(x, Z(N.td_max[0]))); }
		if (c == 0) for (int i = 0; i < nlnk(); i++) { Line n = lnk_name(LN(i)); m[c] = fmax(m[c], fmin(Z(N.lb_w[0]) + n.w, Z(N.td_max[0]))); g_object_unref(n.l); } else if (c == 2 && nlnk()) m[c] = fmax(m[c], tw("Shortcut", N.tb_fs[0], 400));
		m[c] += pad; sum += m[c]; }
	double x = 0; for (int c = 0; c < 4; c++) { COLW[c] = w > sum ? m[c] * w / sum : m[c]; x += COLW[c]; }
	(void)x; COLS_OK = 1;
}
static void table_draw(cairo_t *cr, double x, double y, double w, double H)
{
	double th = lh(N.tb_fs[0], 400), hh = lh(N.tb_fs[0], (int)N.th_w[0]), b = B(); HEADH = Z(N.th_pad[0] + N.th_pad[2]) + hh + b; ROWH = Z(N.td_pad[0] + N.td_pad[2]) + th; double la, ld, lt; lnk_ad(&la, &ld, &lt); LROWH = Z(N.td_pad[0] + N.td_pad[2]) + la + ld; const int nl = nlnk(); LTOP = nl * LROWH; ALLH = HEADH + LTOP + ROWH * F->e->len;
	int bar = ALLH > H + .5; if (bar) w -= SBW; static double LW; if (!COLS_OK || LW != w) { cols(w); LW = w; } SY = fmax(0, fmin(SY, ALLH - H)); double oy = y + HEADH - round(SY) + LTOP;
	for (int i = 0; i < nl; i++) { Lnk *l = LN(i); double ry = oy - LTOP + i * LROWH, cx = x; if (ry + LROWH < y + HEADH || ry > y + H) continue; int on = LS == i, hot = !on && HK == H_LNK && HI == i; const char *fg = on ? "acfg" : "fg";
		if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); box(cr, x, ry, w, LROWH); }
		double foot = ry + Z(N.td_pad[0]) + la, px = cx + Z(N.td_pad[3]), bw = Z(N.lb_w[0]); Line n = lnk_name(l); rui_color(cr, fg, 1); if (l->pix) lnk_pic(cr, l, px, foot - lt, bw); else { Line e = line(l->e.icon, N.tb_fs[0], 700); PangoFontDescription *f = pango_font_description_copy(pango_layout_get_font_description(e.l)); pango_font_description_set_style(f, PANGO_STYLE_ITALIC); pango_layout_set_font_description(e.l, f); pango_font_description_free(f); put(cr, &e, px, foot - e.a, 0, 0); }
		rui_color(cr, fg, 1); put(cr, &n, px + bw, foot - n.a, COLW[0] - Z(N.td_pad[1] + N.td_pad[3]) - bw, 0); cx += COLW[0] + COLW[1]; text(cr, l->e.type, cx + Z(N.td_pad[3]), ry + (LROWH - th) / 2, N.tb_fs[0], 400, COLW[2] - Z(N.td_pad[1] + N.td_pad[3]), 0);
		double top = fmax(ry, y + HEADH); hit(H_LNK, i, x, top, w, fmin(ry + LROWH, y + H) - top, 0); }
	int from = MAX(0, (int)floor((y + HEADH - oy) / ROWH)), to = MIN((int)F->e->len, (int)ceil((y + H - oy) / ROWH)); kids_want(from, to);
	for (int i = from; i < to; i++) { Ent *e = g_ptr_array_index(F->e, i); double ry = oy + i * ROWH, cx = x; int on = g_hash_table_contains(SEL, e->n), hot = !on && HK == H_ROW && HI == i;
		if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); box(cr, x, ry, w, ROWH); }
		for (int c = 0; c < 4; c++) { rui_color(cr, on ? "acfg" : "fg", 1); double tx = cx + Z(N.td_pad[3]), ty = ry + Z(N.td_pad[0]), w1 = COLW[c] - Z(N.td_pad[1] + N.td_pad[3]); if (c == 0) { Line n = name_line(e); put(cr, &n, tx, ty, w1, 0); } else { char *t = cell(e, c); text(cr, t, tx, ty, N.tb_fs[0], 400, w1, c == 3 ? 1 : 0); g_free(t); } cx += COLW[c]; }
		double top = fmax(ry, y + HEADH); hit(H_ROW, i, x, top, w, fmin(ry + ROWH, y + H) - top, 0); }
	setc(cr, LK->th_bg, 1); box(cr, x, y, w, HEADH - b); setc(cr, LK->th_bd, 1); box(cr, x, y + HEADH - b, w, b); double cx = x;
	for (int c = 0; c < 4; c++) { char *t = head(c); rui_color(cr, "fg", 1); text(cr, t, cx + Z(N.th_pad[3]), y + Z(N.th_pad[0]), N.tb_fs[0], (int)N.th_w[0], COLW[c] - Z(N.th_pad[1] + N.th_pad[3]), c == 3 ? 1 : 0); g_free(t); hit(H_TH, c, cx, y, COLW[c], HEADH, 0); cx += COLW[c]; }
	if (bar) { sbar(cr, x + w, y, H, H, ALLH, SY); hit(H_SBAR, 0, x + w, y, SBW, H, 0); }
}
static PangoLayout *icon_name(Ent *e) { PangoLayout *l = layout(e->v, N.gi_fs[0], 400, 0); pango_layout_set_width(l, floor(Z(N.gi_w[0]) * PANGO_SCALE)); pango_layout_set_wrap(l, PANGO_WRAP_WORD_CHAR); pango_layout_set_alignment(l, PANGO_ALIGN_CENTER);
	PangoAttrList *al = pango_attr_list_new(); pango_attr_list_insert(al, pango_attr_insert_hyphens_new(FALSE)); pango_layout_set_attributes(l, al); pango_attr_list_unref(al); return l; }   /* (a name cut where it must be takes no hyphen that is not in it) */
static int icon_lines(Ent *e) { if (fastw(e->v, N.gi_fs[0]) < Z(N.gi_w[0]) - 2) return 1; PangoLayout *l = icon_name(e); int n = pango_layout_get_line_count(l); g_object_unref(l); return n; }
/* (the shortcuts first, then the files: the icon view's I-th; its picture's line: a shortcut's picture is 1.25 of the writing's size, a quarter of it below the line) */
static Ent *grid_at(int i, Lnk **l) { int nl = nlnk(); *l = i < nl ? LN(i) : NULL; return *l ? &(*l)->e : g_ptr_array_index(F->e, i - nl); }
static double grid_bh(const Lnk *l) { if (!l || !l->pix) return lh(N.gb_fs[0], 400); double a, d; base_ad(N.gb_fs[0], 400, &a, &d); return fmax(a, Z(N.gb_fs[0]) * (N.ico[0] - N.ico[1])) + fmax(d, Z(N.gb_fs[0]) * N.ico[1]); }
/* (the rows of icons measured as they are needed: down to WANT px, and 4 ms' worth more; the rest taken as tall as the ones before) */
static int grid_measure(double want)
{
	const int all = F->e->len + nlnk(); int rows = (all + GCOLS - 1) / GCOLS; double nl = lh(N.gi_fs[0], 400), bh = lh(N.gb_fs[0], 400), pad = Z(N.gi_pad[0] + N.gi_pad[2]), gap = Z(N.g_gap[0]); gint64 t0 = g_get_monotonic_time();
	if (!GY->len) { double z = Z(N.g_pad[0]); g_array_append_val(GY, z); }
	while ((int)GY->len <= rows) { int r = GY->len - 1; double y = g_array_index(GY, double, r); if (y > want && g_get_monotonic_time() - t0 > 4000) break; double most = 0; for (int i = r * GCOLS; i < MIN((r + 1) * GCOLS, all); i++) { Lnk *l; Ent *e = grid_at(i, &l); most = fmax(most, grid_bh(l) + icon_lines(e) * nl); } y += pad + most + gap; g_array_append_val(GY, y); }
	int done = GY->len - 1; double end = g_array_index(GY, double, done); ALLH = end + (rows - done) * (done ? (end - Z(N.g_pad[0])) / done : pad + bh + nl + gap) - gap + Z(N.g_pad[2]); return done >= rows;
}
static guint MORE;   /* (the rows out of view measured while there is nothing else to do; the bar then drawn again) */
static gboolean grid_more(gpointer d) { (void)d; if (F && VIEW && GCOLS && (F->e->len || nlnk()) && !grid_measure(-1)) return G_SOURCE_CONTINUE; MORE = 0; redraw(); return G_SOURCE_REMOVE; }
static void grid_draw(cairo_t *cr, double x, double y, double w, double H)
{
	static double LW; double full = w; int all = 0; const int cnt = F->e->len + nlnk();
	/* (without a bar when all of it fits; a folder whose rows cannot, each at its shortest, is not measured twice, once for each width) */
	double least = Z(N.gi_pad[0] + N.gi_pad[2] + N.g_gap[0]) + lh(N.gb_fs[0], 400) + lh(N.gi_fs[0], 400); int most = MAX(1, (int)floor((full + Z(N.g_gap[0])) / Z(N.g_min[0] + N.g_gap[0])));
	for (int bar = ceil((double)cnt / most) * least > H; bar < 2; bar++) { w = full - (bar ? SBW : 0); int n = MAX(1, (int)floor((w - Z(N.g_pad[1] + N.g_pad[3]) + Z(N.g_gap[0]) + .01) / Z(N.g_min[0] + N.g_gap[0]))); GW = (w - Z(N.g_pad[1] + N.g_pad[3]) - (n - 1) * Z(N.g_gap[0])) / n; if (n != GCOLS || LW != w) { GCOLS = n; g_array_set_size(GY, 0); LW = w; } all = grid_measure(SY + H); if (!bar && ALLH <= H + .5) break; }
	SY = fmax(0, fmin(SY, ALLH - H)); double nl = lh(N.gi_fs[0], 400), bh = lh(N.gb_fs[0], 400), iw = Z(N.gi_w[0] + N.gi_pad[1] + N.gi_pad[3]);
	for (guint r = 0; r + 1 < GY->len; r++) { double ry = y + g_array_index(GY, double, r) - round(SY), rh = g_array_index(GY, double, r + 1) - g_array_index(GY, double, r) - Z(N.g_gap[0]); if (ry + rh < y) continue; if (ry > y + H) break;
		for (int c = 0; c < GCOLS; c++) { int i = r * GCOLS + c; if (i >= cnt) break; Lnk *ln; Ent *e = grid_at(i, &ln); const int hk = ln ? H_LNK : H_ROW; if (!ln) i -= cnt - F->e->len; double ix = x + Z(N.g_pad[3]) + c * (GW + Z(N.g_gap[0])); int on = ln ? LS == i : g_hash_table_contains(SEL, e->n), hot = !on && HK == hk && HI == i;
			if (on || hot) { if (on) rui_color(cr, "ac", 1); else setc(cr, LK->hov, 1); double x0 = round(ix), y0 = round(ry); rr(cr, x0, y0, round(ix + iw) - x0, round(ry + rh) - y0, Z(N.gi_r[0])); cairo_fill(cr); }
			double tx = ix + Z(N.gi_pad[3]), ty = ry + Z(N.gi_pad[0]); rui_color(cr, on ? "acfg" : "fg", 1);
			if (ln && ln->pix) { double a, d, sz = Z(N.gb_fs[0]) * N.ico[0]; base_ad(N.gb_fs[0], 400, &a, &d); lnk_pic(cr, ln, tx + (Z(N.gi_w[0]) - sz) / 2, ty + fmax(a, Z(N.gb_fs[0]) * (N.ico[0] - N.ico[1])) - Z(N.gb_fs[0]) * (N.ico[0] - N.ico[1]), sz); rui_color(cr, on ? "acfg" : "fg", 1); } else text(cr, e->icon, tx, ty, N.gb_fs[0], 400, Z(N.gi_w[0]), 2);
			ty += ln ? grid_bh(ln) : bh; double foot = ty; PangoLayout *l = icon_name(e); double a, d; base_ad(N.gi_fs[0], 400, &a, &d); int k = 0;
			PangoLayoutIter *it = pango_layout_get_iter(l); do { PangoRectangle lg; pango_layout_iter_get_line_extents(it, NULL, &lg); cairo_move_to(cr, tx + lg.x / (double)PANGO_SCALE, round(ty + k++ * nl + a)); pango_cairo_show_layout_line(cr, pango_layout_iter_get_line_readonly(it)); } while (pango_layout_iter_next_line(it)); pango_layout_iter_free(it); g_object_unref(l);
			if (ln) { Line ar = line("↗", N.la_fs[0], 400); double b = B(), w1 = 2 * b + Z(N.la_pad[1] + N.la_pad[3]) + ar.w, h1 = 2 * b + Z(N.la_fs[0]), ax = tx - Z(N.la_at[0]), ay = foot + Z(N.la_at[1]) - h1; double o = (Z(N.la_fs[0]) - ar.a - ar.d) / 2;   /* (its arrow, over the name; its line as tall as its writing: line-height 1) */
				framed(cr, ax, ay, w1, h1, Z(N.la_r[0]), LK->la_bg, LK->la_bd, 1); setc(cr, LK->la_fg, 1); put(cr, &ar, ax + b + Z(N.la_pad[3]), ay + b + o, 0, 0); }
			double top = fmax(ry, y); hit(hk, i, ix, top, iw, fmin(ry + rh, y + H) - top, 0); } }
	if (ALLH > H + .5) { sbar(cr, x + w, y, H, H, ALLH, SY); hit(H_SBAR, 0, x + w, y, SBW, H, 0); }
	if (!all && !MORE) MORE = g_idle_add_full(G_PRIORITY_LOW, grid_more, NULL, NULL);
}
static void pane_draw(cairo_t *cr, double x, double y, double w, double H)
{
	PX = x; PY = y; PW = w; PH = H; hit(H_PANE, 0, x, y, w, H, 0); cairo_save(cr); cairo_rectangle(cr, round(x), y, w, H); cairo_clip(cr); const char *msg = NULL;
	if (BUSY == 2 || !F) msg = BUSY == 2 ? "Loading…" : "";
	else { if (VIEW == 0) table_draw(cr, x, y, w, H); else if (F->e->len || nlnk()) grid_draw(cr, x, y, w, H); if (!F->e->len && !nlnk()) msg = is_recent(F->path) ? "Files you open show up here." : "This folder is empty."; }
	if (msg && *msg) { setc(cr, LK->empty_fg, 1); text(cr, rui_tr(msg), x + Z(N.empty_pad[3]), y + (F && BUSY != 2 && VIEW == 0 ? HEADH : 0) + Z(N.empty_pad[0]), RUI.fs, 400, w - Z(N.empty_pad[1] + N.empty_pad[3]), 2); }
	cairo_restore(cr);
}

/* ---- all of it: the tab, the address row, the commands, the sidebar and the folder, the status line */
static int cmd_off(const char *k) { return strcmp(k, "sod") != 0; }   /* (only the direction's button is native yet: Track NF's step 2 has the rest) */
static gboolean draw(GtkWidget *wd, cairo_t *cr, gpointer u)
{
	(void)u; gint64 t0 = g_get_monotonic_time(); double Wd = gtk_widget_get_allocated_width(wd), Hd = gtk_widget_get_allocated_height(wd), b = B(), y = 0; g_array_set_size(HITS, 0); static double z; static char fam[96]; if (z != RUI.z || strcmp(fam, RUI.family)) { z = RUI.z; snprintf(fam, sizeof fam, "%s", RUI.family); view_reset(); if (CW) g_hash_table_remove_all(CW); if (FM) g_hash_table_remove_all(FM); }
	/* the tab (one, until step 2's tabs) */
	{ double fs = N.tab_fs[0], tl = lh(fs, (int)N.tab_w[0]), h = b + Z(N.tab_pad[0] + N.tab_pad[2]) + tl; setc(cr, LK->tabs_bg, 1); box(cr, 0, 0, Wd, Z(N.tabs_pad[0]) + h);
	  char *n = shown(F ? is_recent(F->path) ? rui_tr("Recent") : PN(F->path, F->path->len - 1) : "C:"); Line t = line(n, fs, (int)N.tab_w[0]), c = line("✕", N.tabx_fs[0], (int)N.tab_w[0]); g_free(n); double bw = Z(N.tabx_pad[1] + N.tabx_pad[3]) + c.w, in = fmin(t.w + Z(N.tab_gap[0]) + bw, Z(N.tab_max[0])), w = 2 * b + Z(N.tab_pad[1] + N.tab_pad[3]) + in, x = Z(N.tabs_pad[3]), ty = Z(N.tabs_pad[0]), r = Z(N.tab_r[0]), x0 = round(x), x1 = round(x + w), y1 = round(ty + h);
	  cairo_save(cr); cairo_rectangle(cr, x0, ty, x1 - x0, y1 - ty); cairo_clip(cr); setc(cr, LK->tab_bg, 1); rr(cr, x0, ty, x1 - x0, h + r * 2, r); cairo_fill(cr); setc(cr, LK->tab_bd, 1); cairo_set_line_width(cr, b); rr(cr, x0 + b / 2, ty + b / 2, x1 - x0 - b, h + r * 2, r - b / 2); cairo_stroke(cr); cairo_restore(cr);
	  double ix = x + b + Z(N.tab_pad[3]), tw0 = in - Z(N.tab_gap[0]) - bw, mid = ty + b + Z(N.tab_pad[0]) + tl / 2; rui_color(cr, "fg", 1); double bx = ix + tw0 + Z(N.tab_gap[0]); put(cr, &t, ix, ty + b + Z(N.tab_pad[0]), tw0, 0); double ch = c.a + c.d; put(cr, &c, bx + Z(N.tabx_pad[3]), mid - ch / 2, 0, 0); hit(H_TABX, 0, bx, mid - ch / 2, bw, ch, 0);
	  Line p = line("+", N.tabn_fs[0], 400); rui_color(cr, "fg", N.btn_dis[0]); double pl = p.a + p.d; put(cr, &p, x + w + Z(N.tabs_gap[0] + N.tabn_pad[3]), ty + h - pl, 0, 0); y = ty + h; }
	/* Back, Forward, Up, the address, the search field, Everywhere */
	{ Flex f[6] = { 0 }; double ih = lh(FFS, 400), lt = 1.35 * Z(RUI.fs), ck = Z(4 + N.in_minw[0] + 3); for (int i = 0; i < 3; i++) { f[i].w = btn_w(NAVB[i].t); f[i].h = btn_h(NAVB[i].t); }
	  f[3] = (Flex){ .w = Z(200), .h = 2 * b + Z(N.btn_pad[0] + N.btn_pad[2]) + ih, .grow = 1 }; f[4] = (Flex){ .w = Z(160), .h = 2 * floor(2 * RUI.z) + Z(2) + ih }; double lw = tw(rui_tr(DEEP_T), RUI.fs, 400); f[5] = (Flex){ .w = ck + Z(4) + lw, .h = Z(19) };
	  double end = flex(f, 6, Z(N.bar_pad[3]), y + Z(N.bar_pad[0]), Wd - Z(N.bar_pad[1] + N.bar_pad[3]), Z(N.bar_gap[0])) + Z(N.bar_pad[2]); setc(cr, LK->bar_bg, 1); box(cr, 0, y, Wd, end - y); setc(cr, LK->bar_bd, 1); box(cr, 0, end, Wd, b);
	  const int off[3] = { !BACK->len, !FWD->len, !F || (F->path->len < 2 && !is_recent(F->path)) }; for (int i = 0; i < 3; i++) { button(cr, &f[i], NAVB[i].t, HK == H_NAV && HI == i, 1); hit(H_NAV, i, f[i].x, f[i].y, f[i].w, f[i].h, off[i]); }   /* (the page draws all three alike, whether there is anywhere to go or not) */
	  framed(cr, f[3].x, f[3].y, f[3].w, f[3].h, Z(N.btn_r[0]), LK->sel_bg, LK->sel_bd, 1); char *a = F ? path_join(F->path, "\\") : g_strdup(""), *s = shown(a), *ad = g_strconcat(s, F && F->path->len == 1 && !is_recent(F->path) ? "\\" : "", NULL); g_free(a); g_free(s); setc(cr, LK->sel_fg, 1); cairo_save(cr); cairo_rectangle(cr, f[3].x, f[3].y, f[3].w - Z(N.sel_pad[1]), f[3].h); cairo_clip(cr); text(cr, ad, f[3].x + b + Z(N.sel_pad[3]), f[3].y + b + Z(N.sel_pad[0]), FFS, 400, 0, 0); cairo_restore(cr); g_free(ad);
	  /* (the search field: the browser's own box, 2 px inset; its colours sampled from Chromium's) */
	  { double x0 = round(f[4].x), y0 = round(f[4].y), w = round(f[4].x + f[4].w) - x0, h = round(f[4].y + f[4].h) - y0, bb = floor(2 * RUI.z); setc(cr, LK->sel_bg, 1); cairo_rectangle(cr, x0, y0, w, h); cairo_fill(cr);
	    if (RUI.dark) { cairo_set_source_rgb(cr, 0, 0, 0); cairo_rectangle(cr, x0, y0, w, bb); cairo_rectangle(cr, x0, y0, bb, h); cairo_fill(cr); cairo_set_source_rgb(cr, 101 / 255.0, 129 / 255.0, 169 / 255.0); cairo_rectangle(cr, x0 + bb, y0 + h - bb, w - bb, bb); cairo_rectangle(cr, x0 + w - bb, y0 + bb, bb, h - bb); cairo_fill(cr); }
	    else { cairo_set_source_rgb(cr, 118 / 255.0, 118 / 255.0, 118 / 255.0); cairo_set_line_width(cr, 1); cairo_rectangle(cr, x0 + .5, y0 + .5, w - 1, h - 1); cairo_stroke(cr); }
	    cairo_set_source_rgb(cr, 117 / 255.0, 117 / 255.0, 117 / 255.0); text(cr, rui_tr(FIND_PH), x0 + bb + Z(2), y0 + bb + Z(1), FFS, 400, 0, 0); }
	  { double cx = f[5].x + Z(4) + (Z(N.in_minw[0]) - Z(13)) / 2, cy = f[5].y + Z(3); cairo_save(cr); cairo_translate(cr, round(cx), round(cy)); cairo_scale(cr, RUI.z, RUI.z); cairo_set_source_rgb(cr, 1, 1, 1); rr(cr, .5, .5, 12, 12, 2); cairo_fill_preserve(cr); cairo_set_source_rgb(cr, .463, .463, .463); cairo_set_line_width(cr, 1); cairo_stroke(cr); cairo_restore(cr);
	    double al = lh(RUI.fs, 400); rui_color(cr, "fg", 1); text(cr, rui_tr(DEEP_T), f[5].x + ck + Z(4), f[5].y + (Z(19) - lt) / 2 + (lt - al) / 2, RUI.fs, 400, 0, 0); }
	  y = end + b; }
	const int rc = F && is_recent(F->path);   /* (Recent has no order of its own to change: the page's list and arrow cannot be pressed there) */
	/* the commands */
	{ enum { NC = G_N_ELEMENTS(CMDS), NF = NC + 3 }; Flex f[NF]; memset(f, 0, sizeof f); int id[NF], n = 0; char *t[NF]; memset(t, 0, sizeof t); double sh = 2 * b + Z(N.sel_pad[0] + N.sel_pad[2]) + lh(FFS, 400) + 2 * b;
	  for (int i = 0; i < NC; i++) { if (!strcmp(CMDS[i].k, "sod")) { id[n] = -1; f[n++].grow = 1; id[n] = -2; f[n].w = list_w(SORTS, 4, "⇅ "); f[n++].h = sh; }
		t[n] = !strcmp(CMDS[i].k, "sod") ? g_strdup(SD > 0 ? "↑" : "↓") : tr_btn(CMDS[i].t); id[n] = i; f[n].w = btn_w(t[n]); f[n].h = btn_h(t[n]); n++;
		if (!strcmp(CMDS[i].k, "sod")) { id[n] = -3; f[n].w = list_w(VIEWS, 3, ""); f[n++].h = sh; } }
	  double end = flex(f, n, Z(N.bar_pad[3]), y + Z(N.bar_pad[0]), Wd - Z(N.bar_pad[1] + N.bar_pad[3]), Z(N.bar_gap[0])) + Z(N.bar_pad[2]); setc(cr, LK->bar_bg, 1); box(cr, 0, y, Wd, end - y); setc(cr, LK->bar_bd, 1); box(cr, 0, end, Wd, b);
	  for (int i = 0; i < n; i++) { if (id[i] == -2) { char *s = g_strconcat("⇅ ", rui_tr(SORTS[SK].t), NULL); list_box(cr, &f[i], s, rc ? SEL_DIS : 1); g_free(s); hit(H_SORT, 0, f[i].x, f[i].y, f[i].w, f[i].h, rc); } else if (id[i] == -3) { list_box(cr, &f[i], rui_tr(VIEWS[VIEW].t), 1); hit(H_VIEW, 0, f[i].x, f[i].y, f[i].w, f[i].h, 0); }
		else if (id[i] >= 0) { int o = rc || cmd_off(CMDS[id[i]].k); button(cr, &f[i], t[i], !o && HK == H_CMD && HI == id[i], o ? N.btn_dis[0] : 1); hit(H_CMD, id[i], f[i].x, f[i].y, f[i].w, f[i].h, o); } g_free(t[i]); }
	  y = end + b; }
	/* the sidebar, the folder, the status line */
	double sth = b + Z(N.stat_pad[0] + N.stat_pad[2]) + lh(N.stat_fs[0], 400), mh = Hd - Z(N.stat_mb[0]) - sth - y, sx = Z(N.side_w[0]) + b;
	side_draw(cr, 0, y, mh); pane_draw(cr, sx, y, Wd - sx, mh); y += mh; setc(cr, LK->stat_bg, 1); box(cr, 0, y, Wd, sth); setc(cr, LK->stat_bd, 1); box(cr, 0, y, Wd, b);
	{ char *s = NULL; if (SAY) s = g_strdup(SAY); else if (F) { GString *g = g_string_new(NULL); g_string_printf(g, "%d item(s)", F->e->len); if (g_hash_table_size(SEL)) g_string_append_printf(g, " · %d selected", g_hash_table_size(SEL)); if (F->more) { char *w = part_said(F->e->len, F->more); g_string_append_printf(g, " · %s", w); g_free(w); } s = g_string_free(g, FALSE); }
	  if (SAY && SAYBAD) cairo_set_source_rgb(cr, 0xb9 / 255.0, 0x1c / 255.0, 0x1c / 255.0); else if (RUI.dark) setc(cr, LK->sh_fg, 1); else rui_color(cr, "fg", 1); if (s) text(cr, s, Z(N.stat_pad[3]), y + b + Z(N.stat_pad[0]), N.stat_fs[0], 400, Wd - Z(N.stat_pad[1] + N.stat_pad[3]), 0); g_free(s); }
	if (SEE && F && !BUSY) { SEE = 0; int i = ent_i(LAST); if (i >= 0) { double was = SY; row_see(i); if (SY != was) redraw(); } }
	T_DRAW = (g_get_monotonic_time() - t0) / 1000.0; if (T_GO && !BUSY) { T_SHOWN = (g_get_monotonic_time() - T_GO) / 1000.0; T_GO = 0; }
	return TRUE;
}

/* ------------------------------------------------------------------ the tests' state */
static guint STATE_ID;
static gboolean state_go(gpointer d)
{
	(void)d; STATE_ID = 0; const char *f = getenv("RUDOLF_FILES_STATE"); if (!f || !gtk_widget_get_window(W->win)) return G_SOURCE_REMOVE;
	GString *s = g_string_new(NULL); int ox, oy; gdk_window_get_origin(gtk_widget_get_window(DA), &ox, &oy); char *p = F ? path_join(F->path, "\\") : g_strdup(""); GtkAllocation al; gtk_widget_get_allocation(DA, &al); ox += gtk_widget_get_has_window(DA) ? 0 : al.x; oy += gtk_widget_get_has_window(DA) ? 0 : al.y;
	g_string_append_printf(s, "path %s\nbusy %d\ncount %d\nmore %d\nsort %s %d\nview %s\nsel %d\nscroll %.0f %.0f\nhist %d %d\nsay %s\nrect body %d %d %d %d\n", p, BUSY, F ? (int)F->e->len : -1, F ? F->more : 0, SORTS[SK].k, SD, VIEWS[VIEW].k, g_hash_table_size(SEL), SY, SSY, BACK->len, FWD->len, SAY ? SAY : "", ox, oy, al.width, al.height); g_free(p);
	{ char *t = g_strdup(gtk_window_get_title(GTK_WINDOW(W->win))); g_string_append_printf(s, "title %s\nms %.0f %.1f\n", t, T_SHOWN, T_DRAW); g_free(t); }
	if (F && F->more) { char *w = part_said(F->e->len, F->more); g_string_append_printf(s, "part %s\n", w); g_free(w); }
	g_string_append_printf(s, "cols %.2f %.2f %.2f %.2f\n", COLW[0], COLW[1], COLW[2], COLW[3]);
	static const char *const K[] = { "nav", "cmd", "sort", "view", "side", "th", "row", "tabx", "pane", "bar", "sidebar", "link" };
	for (guint i = 0; i < HITS->len; i++) { Hit *h = &g_array_index(HITS, Hit, i); char *n = h->k == H_ROW && F && h->i < (int)F->e->len ? shown(((Ent *)g_ptr_array_index(F->e, h->i))->v) : h->k == H_LNK && h->i < (int)LNK->len ? g_strdup(LN(h->i)->e.v) : h->k == H_SIDE ? g_strdup(((SItem *)g_ptr_array_index(SI, h->i))->t) : h->k == H_CMD ? g_strdup(CMDS[h->i].k) : h->k == H_NAV ? g_strdup(NAVB[h->i].k) : g_strdup("");
		g_string_append_printf(s, "hit %s %d %.0f %.0f %.0f %.0f %d %s\n", K[h->k], h->i, ox + h->x, oy + h->y, h->w, h->h, h->off, n); g_free(n); }
	for (int i = 0; i < nlnk(); i++) g_string_append_printf(s, "lnk %s%s|%s|%d\n", LS == i ? "* " : "", LN(i)->e.v, LN(i)->e.icon, LN(i)->pix != NULL);
	if (F) for (guint i = 0; i < F->e->len && i < 60; i++) { Ent *e = g_ptr_array_index(F->e, i); g_string_append_printf(s, "ent %s", g_hash_table_contains(SEL, e->n) ? "* " : ""); for (int c = 0; c < 4; c++) { char *t = cell(e, c); g_string_append_printf(s, "%s%s", c ? "|" : "", t); g_free(t); } g_string_append_c(s, '\n'); }
	GtkWidget *m = rui_menu_window(); if (m && gtk_widget_get_mapped(m)) { int x, y; gdk_window_get_origin(gtk_widget_get_window(m), &x, &y); g_string_append_printf(s, "menu %d %d %d %d\n", x, y, gtk_widget_get_allocated_width(m), gtk_widget_get_allocated_height(m)); }
	if (NOTES) g_string_append(s, NOTES->str); char *t = g_strdup_printf("%s.t", f); g_file_set_contents(t, s->str, s->len, NULL); rename(t, f); g_free(t); g_string_free(s, TRUE); return G_SOURCE_REMOVE;
}
static void redraw(void) { if (DA) gtk_widget_queue_draw(DA); if (getenv("RUDOLF_FILES_STATE") && !STATE_ID) STATE_ID = g_timeout_add(120, state_go, NULL); }

/* ------------------------------------------------------------------ the pointer and the keys */
static void row_see(int i)   /* (scrollIntoView, nearest) */
{
	double a, h; if (VIEW == 0) { a = LTOP + i * ROWH; h = ROWH; double v = PH - HEADH; if (a < SY) SY = a; else if (a + h > SY + v) SY = a + h - v; }
	else { if (!GCOLS) return; int r = (i + nlnk()) / GCOLS; while ((int)GY->len <= r + 1) { guint n = GY->len; grid_measure(n ? g_array_index(GY, double, n - 1) + 1 : 1); if (GY->len == n) return; } a = g_array_index(GY, double, r); h = g_array_index(GY, double, r + 1) - a; if (a < SY) SY = a; else if (a + h > SY + PH) SY = a + h - PH; }
}
static int ent_i(const char *n) { for (guint i = 0; n && i < F->e->len; i++) if (!strcmp(((Ent *)g_ptr_array_index(F->e, i))->n, n)) return i; return -1; }
static void sel_one(int i) { Ent *e = g_ptr_array_index(F->e, i); g_hash_table_remove_all(SEL); g_hash_table_add(SEL, g_strdup(e->n)); g_free(ANCHOR); ANCHOR = g_strdup(e->n); g_free(LAST); LAST = g_strdup(e->n); g_clear_pointer(&SAY, g_free); }
static void sel_click(int i, guint st)
{
	Ent *e = g_ptr_array_index(F->e, i); int a = ent_i(ANCHOR);
	if ((st & GDK_SHIFT_MASK) && a >= 0) { g_hash_table_remove_all(SEL); for (int k = MIN(a, i); k <= MAX(a, i); k++) g_hash_table_add(SEL, g_strdup(((Ent *)g_ptr_array_index(F->e, k))->n)); g_free(LAST); LAST = g_strdup(((Ent *)g_ptr_array_index(F->e, MAX(a, i)))->n); }
	else if (st & GDK_CONTROL_MASK) { if (!g_hash_table_remove(SEL, e->n)) g_hash_table_add(SEL, g_strdup(e->n)); g_free(ANCHOR); ANCHOR = g_strdup(e->n); g_free(LAST); LAST = g_strdup(e->n); }
	else sel_one(i);
	g_clear_pointer(&SAY, g_free);
}
static void sort_pick(int i, void *d) { (void)d; if (i >= 0 && i < 4) sort_to(i, i == 1 || i == 3 ? -1 : 1); }
static void view_to(int v) { VIEW = v; SY = 0; lnk_clear(); view_reset(); redraw(); }
static void view_pick(int i, void *d) { (void)d; if (i >= 0 && i < 2) view_to(i); }
static void list_open(Hit *h, const FKey *k, int n, const char *pre, int cur, int noff, void (*cb)(int, void *))
{
	RuiMenuItem m[8] = { 0 }; char *t[8]; for (int i = 0; i < n; i++) { t[i] = g_strconcat(pre, rui_tr(k[i].t), NULL); m[i].label = t[i]; m[i].icon = i == cur ? "✓" : ""; m[i].off = i == noff; }
	int ox, oy; gdk_window_get_origin(gtk_widget_get_window(W->win), &ox, &oy); rui_menu(DA, ox + h->x, oy + h->y + h->h, NULL, m, n, cb, NULL); for (int i = 0; i < n; i++) g_free(t[i]); redraw();
}
/* a favourite's menu (files25.js drawSide): Open, Open file location, Remove from favourites */
static GPtrArray *FM_DO; static Path *FM_P; static int FM_DIR;
static gpointer side_run(gpointer u);
static void fav_remove(Path *p)   /* (favToggle: the account's list read again, and written without it; the others stay as they are) */
{
	char *k = path_join(p, "\\"); RuiJ *o = ls_get("bd95fav"), *l = rui_jprop(o, "x"); GString *v = g_string_new("["); int had = 0;
	for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; if (!strcmp(t, k)) { had = 1; continue; } if (v->len > 1) g_string_append_c(v, ','); jesc(v, t); }
	g_string_append_c(v, ']'); rui_jfree(o); if (had) { int c = ls_put("bd95fav", v->str); note("favourite removed, kept %d", c); if (c != 200) say(1, "%s", rui_tr("The favourites could not be saved.")); } g_free(k); g_string_free(v, TRUE); g_thread_unref(g_thread_new("side", side_run, NULL));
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
/* a shortcut's menu (files25.js lnkWire): Open, Remove from desktop, Pin to taskbar or Unpin from taskbar */
static char *LM_CELL; static const char *LM_DO[3];
static void lnk_pick(int i, void *d) { (void)d; if (i < 0 || i > 2 || !LM_DO[i]) return; for (guint k = 0; k < LNK->len; k++) if (!strcmp(LN(k)->cell, LM_CELL)) { lnk_ask(LM_DO[i], LN(k)); return; } }
static void lnk_menu(Lnk *l, double x, double y)
{
	RuiMenuItem m[3] = { 0 }; int n = 0; memset(LM_DO, 0, sizeof LM_DO); g_free(LM_CELL); LM_CELL = g_strdup(l->cell); m[n].label = "Open"; m[n].icon = "↗"; LM_DO[n++] = "open";
	if (l->rm) { m[n].label = "Remove from desktop"; m[n].icon = "➖"; LM_DO[n++] = "remove"; }
	if (l->k) { RuiJ *s = rui_get("/api/desktop/settings"), *p = rui_jprop(s, "pins"); int on = 0; for (int i = 0; i < rui_jlen(p); i++) { const char *k = rui_jsval(rui_jat(p, i)); on |= k && !strcmp(k, l->k); } rui_jfree(s); m[n].label = on ? "Unpin from taskbar" : "Pin to taskbar"; m[n].icon = ""; LM_DO[n++] = on ? "pin0" : "pin1"; }
	rui_menu(DA, x, y, l->e.v, m, n, lnk_pick, NULL); redraw();
}
static int DRAG; static double DRAG_Y, DRAG_V;   /* (a scroll bar held: 1 the folder's, 2 the sidebar's) */
static void act(Hit *h, GdkEventButton *e)
{
	if (h->off) return;
	switch (h->k) {
	case H_NAV: if (h->i == 0) step(BACK, FWD); else if (h->i == 1) step(FWD, BACK); else go_up(); break;
	case H_CMD: sort_to(SK, -SD); break;
	case H_SORT: list_open(h, SORTS, 4, "⇅ ", SK, -1, sort_pick); break;
	case H_VIEW: list_open(h, VIEWS, 3, "", VIEW, 2, view_pick); break;
	case H_TABX: gtk_main_quit(); break;
	case H_TH: sort_to(h->i, SK == h->i ? -SD : h->i == 1 || h->i == 3 ? -1 : 1); break;
	case H_SIDE: { SItem *s = g_ptr_array_index(SI, h->i); if (s->k == S_GO) { Path *p = path_dup(s->p); go(p, 1); g_ptr_array_unref(p); }
		else if (s->k == S_DRIVE) { char *a = g_strdup_printf("drive %s", s->arg); if (!ask(a)) ask_failed(); g_free(a); } else if (s->k == S_FILE) open_file(s->p);
		else if (s->k == S_GONE) say(1, "“%s” is not there any more: it was deleted or moved outside File Explorer.", s->t); break; }
	case H_LNK: LS = h->i; LF = 1; if (lnk_single()) lnk_ask("open", LN(h->i)); break;
	case H_ROW: LF = 0; sel_click(h->i, e->state); break;
	case H_PANE: LF = 0; sel_clear(); break;
	case H_SBAR: case H_SSBAR: { int side = h->k == H_SSBAR; double *v = side ? &SSY : &SY, H = side ? SIDE_V : PH, all = side ? SIDE_H : ALLH, y = e->y - h->y, len, t = thumb(H, H, all, *v, &len);
		if (y < SBW) *v -= Z(40); else if (y > H - SBW) *v += Z(40); else if (y < t) *v -= H * .875; else if (y > t + len) *v += H * .875; else { DRAG = side ? 2 : 1; DRAG_Y = e->y; DRAG_V = *v; } break; }
	}
}
static gboolean press(GtkWidget *w, GdkEventButton *e, gpointer d)
{
	(void)d; gtk_widget_grab_focus(w); Hit *q = hit_at(e->x, e->y); if (!q) return TRUE; Hit h = *q;   /* (a copy: a redraw makes the list again) */
	if (e->button == 8 && e->type == GDK_BUTTON_PRESS) step(BACK, FWD); else if (e->button == 9 && e->type == GDK_BUTTON_PRESS) step(FWD, BACK);
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_SIDE) { SItem *s = g_ptr_array_index(SI, h.i); if (s->fav) fav_menu(s, e->x_root, e->y_root); return TRUE; }
	if (e->button == 3 && e->type == GDK_BUTTON_PRESS && h.k == H_LNK) { lnk_menu(LN(h.i), e->x_root, e->y_root); return TRUE; }
	if (e->button != 1) return TRUE;
	if (e->type == GDK_2BUTTON_PRESS) { if (h.k == H_ROW && !(e->state & (GDK_CONTROL_MASK | GDK_SHIFT_MASK))) open_ent(g_ptr_array_index(F->e, h.i)); else if (h.k == H_LNK && !lnk_single()) lnk_ask("open", LN(h.i)); }
	else if (e->type == GDK_BUTTON_PRESS) act(&h, e);
	redraw(); return TRUE;
}
static gboolean release(GtkWidget *w, GdkEventButton *e, gpointer d) { (void)w; (void)e; (void)d; DRAG = 0; return TRUE; }
static gboolean motion(GtkWidget *w, GdkEventMotion *e, gpointer d)
{
	(void)w; (void)d; if (DRAG) { int side = DRAG == 2; double H = side ? SIDE_V : PH, all = side ? SIDE_H : ALLH, len, tl = H - 2 * SBW; thumb(H, H, all, 0, &len); if (tl > len) *(side ? &SSY : &SY) = fmax(0, fmin(all - H, DRAG_V + (e->y - DRAG_Y) * (all - H) / (tl - len))); redraw(); return TRUE; }
	Hit *h = hit_at(e->x, e->y); int k = h ? h->k : -1, i = h ? h->i : -1; if (k != HK || i != HI) { HK = k; HI = i; redraw(); } return TRUE;
}
static gboolean leave(GtkWidget *w, GdkEventCrossing *e, gpointer d) { (void)w; (void)e; (void)d; HK = HI = -1; redraw(); return FALSE; }
static gboolean wheel(GtkWidget *w, GdkEventScroll *e, gpointer d)
{
	(void)w; (void)d; double dy = 0; if (e->direction == GDK_SCROLL_UP) dy = -1; else if (e->direction == GDK_SCROLL_DOWN) dy = 1; else if (e->direction == GDK_SCROLL_SMOOTH) dy = e->delta_y; double *v = e->x < PX ? &SSY : &SY, all = e->x < PX ? SIDE_H - SIDE_V : ALLH - PH;
	*v = fmax(0, fmin(fmax(0, all), *v + dy * Z(100))); redraw(); return TRUE;   /* (a notch: 100 px, as WebKit and Chromium scroll) */
}
static gboolean key(GtkWidget *w, GdkEventKey *e, gpointer d)
{
	(void)w; (void)d; guint k = e->keyval; int c = e->state & GDK_CONTROL_MASK, alt = e->state & GDK_MOD1_MASK, n = F ? (int)F->e->len : 0; if (rui_menu_window()) return FALSE;
	if (LF && LS >= 0 && LS < nlnk() && (k == GDK_KEY_Return || k == GDK_KEY_KP_Enter)) { lnk_ask("open", LN(LS)); return TRUE; }   /* (the keys are on a shortcut until another place is pressed) */
	if (alt && k == GDK_KEY_Left) step(BACK, FWD); else if (alt && k == GDK_KEY_Right) step(FWD, BACK); else if (k == GDK_KEY_BackSpace || (alt && k == GDK_KEY_Up)) go_up();
	else if (!F) return FALSE;
	else if (c && (k == GDK_KEY_w || k == GDK_KEY_W)) gtk_main_quit();   /* (the last tab's close is the window's) */
	else if (c && (k == GDK_KEY_a || k == GDK_KEY_A)) { for (int i = 0; i < n; i++) g_hash_table_add(SEL, g_strdup(((Ent *)g_ptr_array_index(F->e, i))->n)); if (n) { g_free(LAST); LAST = g_strdup(((Ent *)g_ptr_array_index(F->e, n - 1))->n); } g_clear_pointer(&SAY, g_free); }
	else if (k == GDK_KEY_F5) go(F->path, 0);
	else if ((k == GDK_KEY_Return || k == GDK_KEY_KP_Enter) && !alt) { if (g_hash_table_size(SEL) == 1) { GHashTableIter it; gpointer nm; g_hash_table_iter_init(&it, SEL); g_hash_table_iter_next(&it, &nm, NULL); int i = ent_i(nm); if (i >= 0) open_ent(g_ptr_array_index(F->e, i)); } }
	else if ((k == GDK_KEY_Down || k == GDK_KEY_Up) && !c && !alt) { if (!n) return TRUE; int i = g_hash_table_size(SEL) ? ent_i(LAST) : -1; i = k == GDK_KEY_Down ? MIN(n - 1, i + 1) : MAX(0, i < 0 ? 0 : i - 1); sel_one(i); row_see(i); }   /* (the page's own two arrows; the rest of the keyboard is track A2's item 14) */
	else return FALSE;
	redraw(); return TRUE;
}

/* ------------------------------------------------------------------ the sidebar's drives and favourites, asked for on a thread */
typedef struct { GPtrArray *disks, *favs; } Side;
static gboolean side_done(gpointer d) { Side *s = d; g_ptr_array_unref(DISKS); g_ptr_array_unref(FAVS); DISKS = s->disks; FAVS = s->favs; g_free(s); side_make(); redraw(); return G_SOURCE_REMOVE; }
static int fav_cmp(gconstpointer a, gconstpointer b) { return (*(Fav *const *)b)->dir - (*(Fav *const *)a)->dir; }
static int skip_fs(const char *f) { for (const char *const *k = (const char *const[]){ "swap", "iso9660", "crypto_LUKS", "LVM2_member", "linux_raid_member", NULL }; *k; k++) if (!strcmp(*k, f)) return 1; return 0; }
static gpointer side_run(gpointer u)
{
	(void)u; Side *s = g_new0(Side, 1); s->disks = g_ptr_array_new_with_free_func(drive_free); s->favs = g_ptr_array_new_with_free_func(fav_free);
	RuiJ *o = ls_get("bd95fav"), *l = rui_jprop(o, "x");
	/* (whether each is there, and a folder or a file: each asked for by itself, home/stat) */
	for (int i = 0; i < rui_jlen(l); i++) { const char *t = rui_jsval(rui_jat(l, i)); if (!t) continue; Fav *f = g_new0(Fav, 1); f->p = path_of(t); g_ptr_array_add(s->favs, f); int k; char *r = path_rel(f->p, &k);
		if (k == P_USERS || (r && !*r) || (k == P_C && f->p->len == 1)) f->ok = f->dir = 1;
		else if (r) { char *q = g_uri_escape_string(r, NULL, FALSE), *u = g_strdup_printf("/api/home/stat?acct=%s&path=%s", ACCT, q); g_free(q); RuiJ *j = rui_get(u), *it = rui_jprop(j, "item"); g_free(u); if (it) { f->ok = 1; f->dir = rui_jnum(it, "d", 0) != 0; } rui_jfree(j); }
		g_free(r); }
	rui_jfree(o);
	g_ptr_array_sort(s->favs, fav_cmp);
	/* the drives, by the page's rule (files25.js drawSide, drvmount64.js drvParts) */
	RuiJ *dj = rui_get("/api/disks"), *dl = rui_jprop(dj, "disks");
	for (int i = 0; i < rui_jlen(dl); i++) { RuiJ *k = rui_jat(dl, i), *pl = rui_jprop(k, "partitions"); int sys = rui_jbool(k, "system"), own = 0; const char *kn = rui_jstr(k, "name"); for (int q = 0; q < rui_jlen(pl); q++) { const char *m = rui_jstr(rui_jat(pl, q), "mount"); if (m && *m && strncmp(m, "/media/", 7)) own = 1; }
		if (!sys && (own || (kn && !strncmp(kn, "dm-", 3)))) continue;
		for (int q = 0; q < rui_jlen(pl); q++) { RuiJ *p = rui_jat(pl, q); const char *fs = rui_jstr(p, "fs"), *lb = rui_jstr(p, "label"), *nm = rui_jstr(p, "name"); if (!nm || !fs || !*fs || (sys && !rui_jbool(p, "opens")) || skip_fs(fs) || (lb && (!strcmp(lb, "RUDOLF EFI") || !strncmp(lb, "RUDOLF_BOOT", 11)))) continue;
			Drive *d = g_new0(Drive, 1); d->dev = g_strdup(nm); const char *m = rui_jstr(p, "mount"); d->mount = m && *m; d->removable = rui_jbool(k, "removable"); d->inside = rui_jbool(p, "internal") && !d->removable; char *sz = fmt_b(rui_jnum(p, "bytes", 0)), *v = shown(lb && !strcmp(lb, "RUDOLFDATA") ? "Rudolf OS data (another Rudolf OS, read-only)" : lb && *lb ? lb : nm); d->label = g_strdup_printf("%s (%s)", v, sz); g_free(sz); g_free(v); g_ptr_array_add(s->disks, d); } }
	rui_jfree(dj); g_idle_add(side_done, s); return NULL;
}
static void restyle(void *d) { (void)d; view_reset(); side_make(); redraw(); }

int main(int argc, char **argv)
{
	/* (one heap for the window and its threads, and a large answer always memory of its own, so the 25 MB a very large home is told in go
	   back when they are read: kept, they doubled what the window holds) */
	mallopt(M_ARENA_MAX, 1); mallopt(M_MMAP_THRESHOLD, 256 * 1024);
	const char *start = argc > 1 && argv[1][0] != '-' ? argv[1] : NULL; char *at = start ? g_strdup(start) : NULL;
	if (!rui_init(&argc, &argv, "files")) return 1;
	/* (the account: its id from the settings' answer, its name from the accounts' list, which holds no key; desktop/session is not asked, whose
	   answer has them) */
	{ RuiJ *s = rui_get("/api/desktop/settings"); const char *a = rui_jstr(s, "acct"); snprintf(ACCT, sizeof ACCT, "%s", a ? a : ""); rui_jfree(s); RuiJ *l = rui_get("/api/desktop/accounts"), *v = rui_jprop(l, "accounts");
	  for (int i = 0; i < rui_jlen(v); i++) { RuiJ *x = rui_jat(v, i); const char *id = rui_jstr(x, "id"), *n = rui_jstr(x, "n"); if (id && n && !strcmp(id, ACCT)) snprintf(ME, sizeof ME, "%s", n); } rui_jfree(l);
	  if (!ACCT[0] || strspn(ACCT, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-") != strlen(ACCT)) { g_printerr("rudolf-files: nobody is signed in\n"); return 1; }
	  char *u = g_utf8_strup(ME, -1); GString *g = g_string_new(NULL); int n = 0; for (char *p = u; *p && n < 40; p = g_utf8_next_char(p), n++) { gunichar c = g_utf8_get_char(p); g_string_append_unichar(g, c < 128 && strchr("\\/:*?\"<>|", (int)c) ? '_' : c); } snprintf(UNAME, sizeof UNAME, "%s", g->str); g_free(u); g_string_free(g, TRUE); }
	SEL = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, NULL); BACK = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); FWD = g_ptr_array_new_with_free_func((GDestroyNotify)g_ptr_array_unref); HITS = g_array_new(FALSE, FALSE, sizeof(Hit)); GY = g_array_new(FALSE, FALSE, sizeof(double));
	SI = g_ptr_array_new_with_free_func(si_free); DISKS = g_ptr_array_new_with_free_func(drive_free); FAVS = g_ptr_array_new_with_free_func(fav_free); LNK = g_ptr_array_new_with_free_func(lnk_free); side_make();
	{ RuiJ *o = ls_get("bd95set"), *s = rui_jprop(o, "x"); const char *v = rui_jstr(s, "xview"); VIEW = v && (!strcmp(v, "icons") || !strcmp(v, "thumbs")) ? 1 : 0; rui_jfree(o); }   /* (S.xview; thumbnails are icons here until step 2) */
	/* the page's window: 900 x 560 with its title bar (34 px): its body 900 x 526 */
	W = rui_window("files", "File Explorer", 900, 526); DA = gtk_drawing_area_new(); gtk_widget_set_can_focus(DA, TRUE); gtk_widget_set_size_request(DA, lround(Z(420)), lround(Z(260)));
	gtk_widget_add_events(DA, GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK | GDK_POINTER_MOTION_MASK | GDK_LEAVE_NOTIFY_MASK | GDK_SCROLL_MASK | GDK_SMOOTH_SCROLL_MASK | GDK_KEY_PRESS_MASK);
	g_signal_connect(DA, "draw", G_CALLBACK(draw), NULL); g_signal_connect(DA, "button-press-event", G_CALLBACK(press), NULL); g_signal_connect(DA, "button-release-event", G_CALLBACK(release), NULL); g_signal_connect(DA, "motion-notify-event", G_CALLBACK(motion), NULL);
	g_signal_connect(DA, "leave-notify-event", G_CALLBACK(leave), NULL); g_signal_connect(DA, "scroll-event", G_CALLBACK(wheel), NULL); g_signal_connect(DA, "key-press-event", G_CALLBACK(key), NULL);
	gtk_box_pack_start(GTK_BOX(W->body), DA, TRUE, TRUE, 0); g_signal_connect(W->win, "destroy", G_CALLBACK(gtk_main_quit), NULL); rui_on_settings(restyle, NULL); gtk_widget_show_all(W->win); gtk_widget_grab_focus(DA);
	rui_colour_vision(W, 0); rui_shell_lines(shell_line);
	Path *p = at ? path_of(at) : path_home(NULL); go(p, 0); g_ptr_array_unref(p); g_free(at); g_thread_unref(g_thread_new("side", side_run, NULL)); gtk_main(); return 0;
}
