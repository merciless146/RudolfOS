/* rudolf-files, a part of files.c (1.6.5, docs/plan-1.6.5.md Part 16, item 3): the names of what is made or renamed, by the page's rules (base_v24.html's uniq, validName and
 * typeGate, core25.js's caseSafe). Nothing of GTK's, nothing asked and nothing kept here, so all of it may be called on a thread. What is typed is a person's, or was pasted: untrusted.
 * GPL-2.0-or-later. */
#include <string.h>
#include "files.h"
#define FILES_NAMES
#include "files-gen.h"
static char *ends_in(const char *n) { const char *d = strrchr(n, '.'); return d && d[1] ? g_utf8_strup(d + 1, -1) : NULL; }   /* (the page's ext()) */
static int in_list(const char *l, const char *e) { char *w = g_strdup_printf(" %s ", e); const int y = !strchr(e, ' ') && strstr(l, w) != NULL; g_free(w); return y; }
/* (uniq: BASE, then "BASE - Copy.txt", "BASE - Copy 2.txt"...: the K-th of them) */
char *name_next(const char *base, int k)
{
	if (!k) return g_strdup(base); const char *dot = strrchr(base, '.'); if (!dot) dot = base + strlen(base); int low = 0; for (const char *c = base; *c; c++) low |= g_ascii_islower(*c);
	char n[16] = ""; if (k > 1) g_snprintf(n, sizeof n, " %d", k); return g_strdup_printf("%.*s%s%s%s", (int)(dot - base), base, low ? " - Copy" : " - COPY", n, dot);
}
/* (validName. Its 60 are JavaScript's: a letter past U+FFFF is two) */
int name_ok(const char *n)
{
	if (!*n || !g_utf8_validate(n, -1, NULL) || !strcmp(n, ".") || !strcmp(n, "..")) return 0; int u = 0; for (const char *p = n; *p; p = g_utf8_next_char(p)) { if ((guchar)*p < 32 || *p == 127 || strchr("\\/:*?\"<>|", *p)) return 0; u += g_utf8_get_char(p) > 0xffff ? 2 : 1; } return u <= NAME_MOST;
}
/* (caseSafe: the one name every folder of the page's would share) */
char *name_safe(const char *n) { return g_strdup(strcmp(n, "__proto__") ? n : "__PROTO__"); }
/* typeGate: why a file may not be called N, NULL when it may. UNK: unknown types are let through (the security settings); GB, FLASH: that plug-in is on, so its types are known */
char *name_gate(const char *n, int unk, int gb, int flash)
{
	char *e = ends_in(n), *w = NULL; if (e && in_list(RISK, e)) w = g_strdup_printf("Files of type .%s can run programs on the computer and are not allowed.", e);
	else if (!unk && !(e && (in_list(RECOG, e) || (gb && in_list(RECOG_GB, e)) || (flash && in_list(RECOG_FLASH, e))))) w = e ? g_strdup_printf("Rudolf OS does not recognize .%s files, so they are blocked. An administrator can change this in Security Settings.", e) : g_strdup("Rudolf OS does not recognize this kind of files, so they are blocked. An administrator can change this in Security Settings.");
	g_free(e); return w;
}
