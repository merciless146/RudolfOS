/* rudolf-files, a part of files.c (1.6.5, docs/plan-1.6.5.md Part 18, item 5 a): an address as it is typed (Ctrl+L), taken apart by the page's rules:
 * base_v24.html's resolve and resolveHome, files25.js's box, hid165.js's addr, shares62.js's xNetAddr. Nothing is looked for on the disk here and nothing
 * is kept: which folder each name is (whatever its case) is found by files.c, one folder after the other, on a thread. The text is a person's, or was
 * pasted: untrusted. GPL-2.0-or-later. */
#include <string.h>
#include "files.h"
#define PN(p, i) ((char *)g_ptr_array_index(p, i))
static Path *p3(const char *a, const char *b, const char *c) { Path *o = g_ptr_array_new_with_free_func(g_free); if (a) g_ptr_array_add(o, g_strdup(a)); if (b) g_ptr_array_add(o, g_strdup(b)); if (c) g_ptr_array_add(o, g_strdup(c)); return o; }
static int up_is(const char *s, const char *up) { char *u = g_utf8_strup(s, -1); const int y = !strcmp(u, up); g_free(u); return y; }
/* the first name of an address when it is one of the words that stand for a place: its length, else 0 */
static size_t word(const char *s, const char *w) { const size_t n = strlen(w); return !g_ascii_strncasecmp(s, w, n) && (!s[n] || s[n] == '\\') ? n : 0; }
/* resolveHome: "Home/Documents", "~/A", "/A", "C:\USERS\ANN\A", "C:\A" (which is A in the home), or a name in the home; ".." never above it, nor above Users for
   another account's. HOMED, USERED: the home has something of its own called "home" or "users", which is then what is meant */
static Path *homed(const char *t, const char *me, int homed, int usered)
{
	char *s = g_strdup(t), *rest; for (char *c = s; *c; c++) if (*c == '/') *c = '\\'; rest = s; size_t n; Path *a;
	if ((n = word(s, "~")) || (!homed && (n = word(s, "home")))) { a = p3("C:", "USERS", me); rest += n; }
	else if (!usered && (n = word(s, "users"))) { a = p3("C:", "USERS", NULL); rest += n; }
	else if (g_ascii_isalpha(*s) && s[1] == ':' && (!s[2] || s[2] == '\\')) { rest += 2; char *q = rest; while (*q == '\\') q++; if (q > rest && (n = word(q, "users"))) { a = p3("C:", "USERS", NULL); rest = q + n; } else a = p3("C:", "USERS", me); }
	else a = p3("C:", "USERS", me);
	char **v = g_strsplit(rest, "\\", -1); for (int i = 0; v[i]; i++) { const char *x = v[i]; if (!*x || !strcmp(x, ".")) continue; const guint low = a->len > 2 && !strcmp(PN(a, 2), me) ? 3 : 2;
		if (!strcmp(x, "..")) { if (a->len > low) g_ptr_array_set_size(a, a->len - 1); else if (a->len == 2) g_ptr_array_add(a, g_strdup(me)); } else g_ptr_array_add(a, a->len == 2 && up_is(x, me) ? g_strdup(me) : g_strdup(x)); }
	g_strfreev(v); g_free(s); return a;
}
/* resolve, for an account that has a C: still */
static Path *drived(const char *s) { Path *a = p3("C:", NULL, NULL); char **v = g_strsplit(s, "\\", -1); for (int i = 0; v[i]; i++) { if (!strcmp(v[i], "..")) { if (a->len > 1) g_ptr_array_set_size(a, a->len - 1); } else if (*v[i] && strcmp(v[i], ".") && g_ascii_strcasecmp(v[i], "C:")) g_ptr_array_add(a, g_strdup(v[i])); } g_strfreev(v); return a; }
char *addr_clean(const char *t)   /* (as a text box and its trim() leave it: one line, no space at its ends; valid UTF-8) */
{
	char *v = g_utf8_make_valid(t, -1), *o = v; for (char *p = v; *p; p++) if (*p != '\n' && *p != '\r') *o++ = *p; *o = 0;
	#define SP(c) (g_unichar_isspace(c) || (c) == 0xfeff || (c) == 0xb)
	const char *a = v; while (*a && SP(g_utf8_get_char(a))) a = g_utf8_next_char(a); const char *e = a + strlen(a); while (e > a) { const char *q = g_utf8_prev_char(e); if (!SP(g_utf8_get_char(q))) break; e = q; }
	#undef SP
	char *r = g_strndup(a, e - a); g_free(v); return r;
}
void addr_free(Addr *a) { if (a->p) g_ptr_array_unref(a->p); if (a->hid) g_ptr_array_unref(a->hid); g_free(a->disk); memset(a, 0, sizeof *a); }
int addr_read(const char *t, const char *me, int oldc, int hidden, int homed_, int usered, Addr *o)
{
	memset(o, 0, sizeof *o); if (!strncmp(t, "\\\\", 2) || !g_ascii_strncasecmp(t, "smb://", 6)) return o->kind = AD_NET;
	if (*t == '/') { size_t n = strlen(t); while (n > 1 && t[n - 1] == '/') n--; o->disk = g_strndup(t, n); return o->kind = AD_DISK; }
	/* (a name that starts with a dot in it, while the hidden files are shown: what is above it by the rules below, it and what is under it as they are written) */
	if (hidden) { char *s = g_strdup(t); for (char *c = s; *c; c++) if (*c == '\\') *c = '/'; char **v = g_strsplit(s, "/", -1); int at = -1, up = 0, n = 0; for (int i = 0; v[i]; i++) { if (!*v[i]) continue; if (!strcmp(v[i], "..")) up = 1; else if (at < 0 && *v[i] == '.' && v[i][1]) at = i; else if (at < 0) n++; }
		if (at >= 0 && !up) { GString *w = g_string_new(NULL); o->hid = g_ptr_array_new_with_free_func(g_free); for (int i = 0; v[i]; i++) { if (!*v[i]) continue; if (i < at) { if (w->len) g_string_append_c(w, '\\'); g_string_append(w, v[i]); } else if (strcmp(v[i], ".")) g_ptr_array_add(o->hid, g_strdup(v[i])); }
			if (n) o->p = oldc ? drived(w->str) : homed(w->str, me, homed_, usered); g_string_free(w, TRUE); g_strfreev(v); g_free(s); return o->kind = AD_HID; }
		g_strfreev(v); g_free(s); }
	o->p = oldc ? drived(t) : homed(t, me, homed_, usered); return o->kind = AD_PATH;
}
/* how well a folder's name N is the one typed (rsName): 3 as it was typed, 2 in capitals, 1 but for its case; 0: another */
int addr_fit(const char *n, const char *typed, const char *up) { if (!strcmp(n, typed)) return 3; if (!strcmp(n, up)) return 2; char *v = g_utf8_make_valid(n, -1); const int y = up_is(v, up); g_free(v); return y; }
