/* rudolf-files, a part of files.c (1.6.5, docs/plan-1.6.5.md Part 16, item 3): what rudolfd lists, read as it comes, and the places known by where they
 * are on the disk (Part 18, item 1): a hidden folder of the account's home, and what a link leads to outside of it. Nothing of GTK's and nothing kept
 * here, so all of it may be called on a thread. The names are untrusted: see files.c. GPL-2.0-or-later. */
#include <ctype.h>
#include <string.h>
#include "files.h"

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
/* {"items":[{...}...],"more":bool ("truncated", of fs/search),"total":N,"free":N}: cb for each item, in order; 1 when all of it was read. The account's own folders (home/list): "p" its
   path in the home, "d", "s", "m"; a place on the disk (fs/list): "name", "dir", "size", "mtime", "bad" why it is not to be opened, "to" where a link leads.
   LAST: what is said once, after them all */
int list_json(const char *t, size_t n, ListFn cb, void *x, LLast *last)
{
	JR j = { t, t + n, g_string_new(NULL) }; GString *nm = g_string_new(NULL), *bad = g_string_new(NULL), *to = g_string_new(NULL); int ok = 0; memset(last, 0, sizeof *last); last->free = -1;
	if (!jr_ch(&j, '{')) goto out;
	do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out;
		if (!strcmp(j.s->str, "more") || !strcmp(j.s->str, "truncated")) { jr_ws(&j); last->more = j.p < j.e && *j.p == 't'; if (!jr_skip(&j, 0)) goto out; }
		else if (!strcmp(j.s->str, "total")) { if (!jr_num(&j, &last->total)) goto out; }
		else if (!strcmp(j.s->str, "free")) { if (!jr_num(&j, &last->free)) goto out; }
		else if (strcmp(j.s->str, "items")) { if (!jr_skip(&j, 0)) goto out; }
		else { if (!jr_ch(&j, '[')) goto out;
			if (!jr_ch(&j, ']')) { do { LItem it = { 0 }; double d = 0, *v; g_string_truncate(nm, 0); g_string_truncate(bad, 0); g_string_truncate(to, 0); if (!jr_ch(&j, '{')) goto out;
					do { if (!jr_str(&j) || !jr_ch(&j, ':')) goto out; const char *k = j.s->str;
						GString *w = !strcmp(k, "p") || !strcmp(k, "name") ? nm : !strcmp(k, "bad") ? bad : !strcmp(k, "to") ? to : NULL; v = !strcmp(k, "d") ? &d : !strcmp(k, "s") || !strcmp(k, "size") ? &it.s : !strcmp(k, "m") || !strcmp(k, "mtime") ? &it.m : NULL;
						if (w) { if (!jr_str(&j)) goto out; g_string_assign(w, j.s->str); } else if (v) { if (!jr_num(&j, v)) goto out; }
						else if (!strcmp(k, "dir")) { jr_ws(&j); d = j.p < j.e && *j.p == 't'; if (!jr_skip(&j, 0)) goto out; } else if (!jr_skip(&j, 0)) goto out;
					} while (jr_ch(&j, ','));
					if (!jr_ch(&j, '}')) goto out; it.n = nm->str; it.d = d != 0; it.bad = bad->len ? bad->str : NULL; it.to = to->len ? to->str : NULL; if (nm->len) cb(&it, x);
				} while (jr_ch(&j, ',')); if (!jr_ch(&j, ']')) goto out; } }
	} while (jr_ch(&j, ',')); ok = jr_ch(&j, '}');
out:	g_string_free(j.s, TRUE); g_string_free(nm, TRUE); g_string_free(bad, TRUE); g_string_free(to, TRUE); return ok;
}

/* ------------------------------------------------------------------ a place known by where it is on the disk, as a path here: what it is, the folder of the
   home it was opened from, its top on the disk, what it is called, and then the folders below that top. A folder's own path begins with "C:", so none can
   be taken for one of these; the folder it was opened from is written with "/", which no name can hold */
#define PN(p, i) ((char *)g_ptr_array_index(p, i))
#define HIDP "\1hidden"
#define LINKP "\1link"
#define TYPEDP "\1typed"
int is_disk(Path *p) { return p->len >= 4 && *PN(p, 0) == 1; }
int is_hidp(Path *p) { return is_disk(p) && !strcmp(PN(p, 0), HIDP); }
int is_typed(Path *p) { return is_disk(p) && !strcmp(PN(p, 0), TYPEDP); }
Path *disk_new(int hidden, Path *from, const char *root, const char *label)
{
	Path *o = g_ptr_array_new_with_free_func(g_free); GString *s = g_string_new(NULL); for (guint i = 0; i < from->len; i++) { if (i) g_string_append_c(s, '/'); g_string_append(s, PN(from, i)); }
	g_ptr_array_add(o, g_strdup(hidden == 2 ? TYPEDP : hidden ? HIDP : LINKP)); g_ptr_array_add(o, g_string_free(s, FALSE)); g_ptr_array_add(o, g_strdup(root)); g_ptr_array_add(o, g_strdup(label)); return o;
}
Path *disk_from(Path *p) { Path *o = g_ptr_array_new_with_free_func(g_free); char **v = g_strsplit(PN(p, 1), "/", -1); for (int i = 0; v[i]; i++) g_ptr_array_add(o, v[i]); g_free(v); return o; }
char *disk_at(Path *p) { GString *s = g_string_new(PN(p, 2)); for (guint i = 4; i < p->len; i++) { if (!s->len || s->str[s->len - 1] != '/') g_string_append_c(s, '/'); g_string_append(s, PN(p, i)); } return g_string_free(s, FALSE); }
const char *disk_base(const char *at) { const char *b = strrchr(at, '/'); return b ? b + 1 : at; }
int disk_in(const char *at, const char *root) { size_t n = root ? strlen(root) : 0; return n && !strncmp(at, root, n) && (!at[n] || at[n] == '/' || root[n - 1] == '/'); }

/* ------------------------------------------------------------------ the order of names there: the page's localeCompare, which is ICU's root order. Written
   again as far as names of files go: signs before digits before letters, whatever their case; then the accents; then small letters before
   large ones. Letters of other scripts by their number, Korean before Japanese before Chinese */
static int co_prim(gunichar c)   /* (under 2^28) */
{
	static const char SIGNS[] = "_-\342\200\223\342\200\224,;:!\302\241?\302\277.\342\200\246\302\267'\342\200\231\342\200\230\"\342\200\234\342\200\235\302\253\302\273()[]{}\302\247@*/\\&#%`^\302\260\302\251\302\256+\302\261\303\267\303\227<=>|~";
	static const char MONEY[] = "$\302\243\302\245\342\202\254";
	if (g_unichar_isspace(c)) return c == 9 ? 1 : c == 32 || c == 0xa0 ? 8 : 2;
	int k = 10; for (const char *p = SIGNS; *p; p = g_utf8_next_char(p), k++) if (g_utf8_get_char(p) == c) return k;
	k = 0x200000; for (const char *p = MONEY; *p; p = g_utf8_next_char(p), k++) if (g_utf8_get_char(p) == c) return k;
	if (g_unichar_isdigit(c)) return 0x200100 + g_unichar_digit_value(c); if (!g_unichar_isalpha(c)) return 0x1000 + (int)c;
	if (c >= 0xac00 && c < 0xd7b0) return 0x220000 + (int)(c - 0xac00); if (c >= 0x30a1 && c <= 0x30f6) c -= 0x60; return (c >= 0x3000 ? 0x240000 : 0x200200) + (int)c;
}
/* a name as what it is compared by, with strcmp: its letters (four bytes each, no mark, nothing a line cannot hold), then its marks, then its large letters */
static void co_put(GString *p, GString *mark, GString *cap, gunichar c, int large) { const int v = co_prim(c); for (int i = 21; i >= 0; i -= 7) g_string_append_c(p, (char)(0x80 | (v >> i & 0x7f))); g_string_append_c(mark, 2); g_string_append_c(cap, large ? 3 : 2); }
char *name_key(const char *s)
{
	static const struct { gunichar c; const char *t; } TWO[] = { { 0xdf, "ss" }, { 0xe6, "ae" }, { 0x153, "oe" }, { 0xf8, "o" }, { 0x111, "d" }, { 0x142, "l" }, { 0x133, "ij" } };
	GString *p = g_string_new(NULL), *mark = g_string_new(NULL), *cap = g_string_new(NULL); char *v = g_utf8_make_valid(s, -1);
	for (const char *q = v; *q; q = g_utf8_next_char(q)) { const gunichar c = g_utf8_get_char(q); if (g_unichar_iscntrl(c) && !g_unichar_isspace(c)) continue; gunichar d[18]; int m = 1; if (c >= 0xac00 && c < 0xd7b0) d[0] = c; else m = (int)MIN(18, g_unichar_fully_decompose(c, FALSE, d, 18));
		for (int i = 0; i < m; i++) { if (g_unichar_ismark(d[i])) { if (mark->len) mark->str[mark->len - 1] = (char)(3 + (d[i] == 0x300 ? 0x301 : d[i] == 0x301 ? 0x300 : d[i]) % 120); continue; }
			const gunichar l = g_unichar_tolower(d[i]); const char *two = NULL; for (guint x = 0; x < G_N_ELEMENTS(TWO); x++) if (TWO[x].c == l) two = TWO[x].t;
			if (two) { for (; *two; two++) co_put(p, mark, cap, *two, l != d[i]); mark->str[mark->len - 1] = 126; } else co_put(p, mark, cap, l, l != d[i]); } }
	g_free(v); g_string_append_c(p, 1); g_string_append(p, mark->str); g_string_append_c(p, 1); g_string_append(p, cap->str); g_string_free(mark, TRUE); g_string_free(cap, TRUE); return g_string_free(p, FALSE);
}
