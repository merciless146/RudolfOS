/*
 * rudolf-files: a folder's entries in groups, by type, by when each was changed or by size (1.6.5, docs/plan-1.6.5.md Part 18, item 6 a), as the page's
 * desktop/xgroup165.js puts them: which group each is in, the groups' order and names, what is folded away. Only that: drawing them, and the
 * mouse and the keys, are files.c's. The names, the sizes and the dates' words are the page's own (mkfiles.py). GPL-2.0-or-later.
 */
#include <math.h>
#include <string.h>
#include <time.h>
#include "rudolf-ui.h"
#include "files.h"
#define FILES_GROUPS
#include "files-gen.h"
enum { NSZ = G_N_ELEMENTS(GR_SIZES), NDT = G_N_ELEMENTS(GR_DATES), DISKW = sizeof " \302\267 on the disk" - 1 };

const char *gr_key(int by) { return by > 0 && by < GR_ALL ? GR_BY[by].k : ""; }
const char *gr_label(int by) { return GR_BY[by > 0 && by < GR_ALL ? by : 0].t; }
int gr_of(const char *key) { for (int i = 1; key && i < GR_ALL; i++) if (!strcmp(GR_BY[i].k, key)) return i; return GR_NONE; }

/* where each of the dates' groups begins (ms), for a list made at NOW: local midnights, weeks from Sunday (grWhen) */
static void when_from(time_t now, double *from)
{
	struct tm n; if (!localtime_r(&now, &n)) memset(&n, 0, sizeof n); const int d[NDT - 1] = { n.tm_mday + 1, n.tm_mday, n.tm_mday - 1, n.tm_mday - n.tm_wday, 1, 1 };
	for (int i = 0; i < NDT - 1; i++) { struct tm t = { .tm_year = n.tm_year, .tm_mon = i == NDT - 2 ? 0 : n.tm_mon, .tm_mday = d[i], .tm_isdst = -1 }; from[i] = (double)mktime(&t) * 1000; }
}
static int by_size(double s) { if (!(s >= 0)) return -1; if (s < 1) return 0; for (int i = 0; i < NSZ; i++) if (s <= GR_SIZES[i].most) return i + 1; return NSZ + 1; }
char *words(const char *en, const char *k, ...)
{
	const char *v[8] = { NULL }; const size_t n = MIN(strlen(k), G_N_ELEMENTS(v)); va_list a; va_start(a, k); for (size_t i = 0; i < n; i++) if (!(v[i] = va_arg(a, const char *))) break; va_end(a);
	GString *g = g_string_new(NULL); for (const char *p = rui_tr(en); *p; ) { const char *at = *p == '{' && p[1] && p[2] == '}' ? memchr(k, p[1], n) : NULL; if (at && v[at - k]) { g_string_append(g, v[at - k]); p += 3; } else g_string_append_c(g, *p++); } return g_string_free(g, FALSE);
}
/* a group while they are made: its place in the order, and its rows */
typedef struct { Grp *g; int rank, at; char *fold; GPtrArray *r; } Mk;
typedef struct { int up; } How;
static void mk_free(gpointer p) { Mk *k = p; g_free(k->fold); g_ptr_array_unref(k->r); g_free(k); }
static int mk_cmp(gconstpointer pa, gconstpointer pb, gpointer u)
{
	const Mk *a = *(Mk *const *)pa, *b = *(Mk *const *)pb; if (a->rank != b->rank) return a->rank - b->rank; int c = a->fold && b->fold ? strcmp(a->fold, b->fold) : a->at - b->at; if (!c) c = strcmp(a->g->id, b->g->id); return ((How *)u)->up ? c : -c;
}
/* (a type's name as localeCompare has it, near enough: neither capitals nor accents first) */
static char *folded_name(const char *t) { char *d = g_utf8_normalize(t, -1, G_NORMALIZE_ALL); GString *g = g_string_new(NULL); for (const char *p = d ? d : ""; *p; p = g_utf8_next_char(p)) { gunichar c = g_utf8_get_char(p); if (!g_unichar_ismark(c)) g_string_append_unichar(g, g_unichar_tolower(c)); } g_free(d); return g_string_free(g, FALSE); }
static void grp_free(gpointer p) { Grp *g = p; g_free(g->id); g_free(g->name); g_free(g); }

GPtrArray *gr_make(GPtrArray *e, int by, int sk, int sd, int ff, GHashTable *folded, GHashTable *sel, time_t now, GPtrArray **out, int *opened)
{
	GPtrArray *L = g_ptr_array_new_with_free_func(mk_free), *rows = g_ptr_array_sized_new(e->len); double from[NDT]; when_from(now, from); GHashTable *T = g_hash_table_new(g_str_hash, g_str_equal); Mk *known[3 + MAX(NSZ + 2, NDT)] = { NULL };   /* (0: a folder, 1: not known, then the sizes or the dates; T: the types) */
	const int same = sk == (by == GR_TYPE ? 2 : by == GR_DATE ? 1 : 3); How how = { same ? sd > 0 : by == GR_TYPE };
	const char *last = NULL; Mk *lk = NULL;
	for (guint i = 0; i < e->len; i++) { Ent *x = g_ptr_array_index(e, i); Mk *k = NULL; int at = -1; const char *t = NULL;
		if (by == GR_DATE) { if (!(x->m > 0)) at = 1; else { int q = 0; while (q < NDT - 1 && x->m < from[q]) q++; at = 2 + q; } }
		else if (x->d) at = 0; else if (by == GR_SIZE) { int q = by_size(x->s); at = q < 0 ? 1 : 2 + q; } else t = x->type;
		if (at >= 0) k = known[at]; else if (t == last && lk) k = lk; else k = g_hash_table_lookup(T, t);
		if (!k) { k = g_new0(Mk, 1); k->g = g_new0(Grp, 1); k->r = g_ptr_array_new(); g_ptr_array_add(L, k); Grp *g = k->g;
			if (at == 0) { g->id = g_strdup("dir"); g->name = g_strdup(rui_tr("Folders")); if (by == GR_TYPE) k->fold = folded_name("Folder"); k->rank = ff || by == GR_SIZE ? ff ? -1 : 1 : 0; }
			else if (at == 1) { g->id = g_strdup("none"); g->name = g_strdup(rui_tr("Not known")); k->rank = 2; }
			else if (at > 1 && by == GR_DATE) { g->id = g_strdup(GR_DATES[at - 2].k); g->name = g_strdup(rui_tr(GR_DATES[at - 2].t)); k->at = -at; }   /* (the oldest first when it goes up) */
			else if (at > 1) { const int q = at - 2; g->id = g_strdup_printf("s%d", q); k->at = q; g->name = !q ? g_strdup(rui_tr("Empty files")) : q == 1 ? words("Up to {a}", "a", GR_SIZES[0].t, NULL) : q > NSZ ? words("Over {a}", "a", GR_SIZES[NSZ - 1].t, NULL) : words("{a} to {b}", "ab", GR_SIZES[q - 2].t, GR_SIZES[q - 1].t, NULL); }
			else { size_t n = strlen(t); if (n > DISKW && !strcmp(t + n - DISKW, " \302\267 on the disk")) n -= DISKW; char *w = g_strndup(t, n); Mk *had = NULL;   /* (a large picture is a picture) */
				for (guint q = 0; q + 1 < L->len && !had; q++) { Mk *z = g_ptr_array_index(L, q); if (!strncmp(z->g->id, "t:", 2) && !strcmp(z->g->id + 2, w)) had = z; }
				if (had) { g_free(k->g); g_ptr_array_set_size(L, L->len - 1); k = had; g_free(w); } else { g->id = g_strconcat("t:", w, NULL); g->name = w; k->fold = folded_name(w); } }
			if (at >= 0) known[at] = k; else g_hash_table_insert(T, (gpointer)t, k); }
		if (t) { last = t; lk = k; } g_ptr_array_add(k->r, x); }
	g_ptr_array_sort_with_data(L, mk_cmp, &how); *out = g_ptr_array_new_with_free_func(grp_free);
	for (guint i = 0; i < L->len; i++) { Mk *k = g_ptr_array_index(L, i); Grp *g = k->g; g->n = k->r->len; g->shut = g_hash_table_contains(folded, g->id);
		if (g->shut && g_hash_table_size(sel)) for (guint q = 0; q < k->r->len; q++) if (g_hash_table_contains(sel, ((Ent *)g_ptr_array_index(k->r, q))->n)) { g->shut = 0; g_hash_table_remove(folded, g->id); *opened = 1; break; }
		g->s = rows->len; if (!g->shut) for (guint q = 0; q < k->r->len; q++) g_ptr_array_add(rows, g_ptr_array_index(k->r, q)); g_ptr_array_add(*out, g); }
	g_ptr_array_unref(L); g_hash_table_unref(T); return rows;
}
