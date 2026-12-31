/* rudolf-files, a part of files.c (1.6.5, docs/plan-1.6.5.md Part 16, item 3): what a search looks for, by the page's rules (desktop/files25.js names, xFilter
 * and xSearchRun): whether a name fits what was typed, the kinds of files by what their names end in (mkfiles.py reads them from the page), since when "This
 * week" is, and in which order a folder's items are gone through. Nothing is asked for here and nothing kept, so all of it may be called on a thread: the
 * walk itself is files.c's. The names are untrusted. GPL-2.0-or-later. */
#include <stdlib.h>
#include <string.h>
#include "files.h"
#define FILES_FIND
#include "files-gen.h"
char *find_low(const char *s) { char *v = g_utf8_make_valid(s, -1), *l = g_utf8_strdown(v, -1); g_free(v); return l; }
int find_name(const char *name, const char *low) { char *l = find_low(name); const int y = strstr(l, low) != NULL; g_free(l); return y; }
/* the first moment (ms) a file may be changed at to be of today, of this week (today and the six days before), this month (30 days) or this year (365), as the
   list of times has them; 0: whenever */
double find_since(int when, time_t now)
{
	static const int DAYS[] = { 0, 0, 6, 29, 364 }; struct tm t; if (when <= 0 || when >= (int)G_N_ELEMENTS(DAYS) || !localtime_r(&now, &t)) return 0;
	t.tm_hour = t.tm_min = t.tm_sec = 0; t.tm_isdst = -1; return (double)mktime(&t) * 1000 - DAYS[when] * 864e5;
}
/* the two lists of filters: a folder has no kind; a name without a dot is all of it an ending, as in the page */
int find_pass(int type, double since, const char *name, int d, double m)
{
	if (type > 0 && type < (int)G_N_ELEMENTS(FENDS)) { if (d) return 0; const char *e = strrchr(name, '.'); e = e ? e + 1 : name; if (!*e || strchr(e, ' ')) return 0; char *v = g_utf8_make_valid(e, -1), *u = g_utf8_strup(v, -1), *w = g_strdup_printf(" %s ", u); const int y = strstr(FENDS[type], w) != NULL; g_free(v); g_free(u); g_free(w); if (!y) return 0; }
	return !(since > 0 && !(m >= since));
}
/* the page goes through a folder as it keeps it: of the desktop's own folders (HOW: 1) the folders and then the files, the shorter names first (home56.js
   hdLoadTree; of the home's own, two as long are as rudolfd lists them); the home itself (2) begins with those folders, then its files, then every other folder as it was listed; in any other folder (0) the shorter names
   come first, whatever they are (hdLzFill) */
static int u16(const char *s) { int n = 0; char *v = g_utf8_make_valid(s, -1); for (const char *p = v; *p; p = g_utf8_next_char(p)) n += g_utf8_get_char(p) > 0xffff ? 2 : 1; g_free(v); return n; }
static int item_cmp(const void *a, const void *b) { const FItem *x = *(FItem *const *)a, *y = *(FItem *const *)b; return x->k != y->k ? x->k - y->k : x->len != y->len ? x->len - y->len : x->at - y->at; }
void find_order(GPtrArray *l, int how)
{
	if (!l->len) return; for (guint i = 0; i < l->len; i++) { FItem *f = g_ptr_array_index(l, i); f->at = (int)i; f->k = !how ? 0 : !f->d ? 1 : how == 2 && !f->own ? 2 : 0; f->len = f->k == 2 ? 0 : u16(f->n); if (how == 2 && !f->k) f->at = f->own - 1000; } qsort(l->pdata, l->len, sizeof(gpointer), item_cmp);
}
void fitem_free(gpointer p) { FItem *f = p; g_free(f->n); g_free(f); }
