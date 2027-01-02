/* rudolf-svcunit.h (1.6.5, docs/plan-1.6.5.md Part 10, item 1): systemd's unit files, read for rudolf-svc.c: the file's keys and
 * drop-ins, command lines, the %-words, times and calendar times, and what of a unit Debian inside Rudolf OS cannot give (su_refuse).
 * Nothing here starts, writes or asks for anything: text in, tables out. Every length is bounded, and what is not understood is refused
 * or named, never guessed. Tried with broken and hostile files under AddressSanitizer and UBSan: iso/qt/host/debsvcunit165_t.sh.
 * Copyright (C) 2026 the Rudolf OS authors. SPDX-License-Identifier: GPL-2.0-or-later */
#ifndef RUDOLF_SVCUNIT_H
#define RUDOLF_SVCUNIT_H
#include <ctype.h>
#include <errno.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#define SU_NAME 200              /* a unit's name, with its kind */
#define SU_MAXFILE (256 * 1024)  /* one unit file */
#define SU_MAXKV 2000            /* the lines of a unit and its drop-ins */
#define SU_MAXARG 256            /* the words of one command */
#define SU_INF LLONG_MAX         /* "infinity" */

typedef struct { char *sec, *key, *val; } su_kv;
typedef struct { char name[SU_NAME + 1], path[1100]; int found, masked; su_kv *kv; int n; char bad[300]; } su_unit;

static void su_free(su_unit *u) { for (int i = 0; i < u->n; i++) { free(u->kv[i].sec); free(u->kv[i].key); free(u->kv[i].val); } free(u->kv); u->kv = NULL; u->n = 0; }
static char *su_dupn(const char *s, size_t n) { char *r = malloc(n + 1); if (!r) abort(); memcpy(r, s, n); r[n] = 0; return r; }
static const char *su_kind(const char *name) { const char *d = strrchr(name, '.'); return d ? d + 1 : ""; }
/* a name as systemd allows it (letters, digits and :-_.\@), with a kind this program knows; never a path */
static int su_name_ok(const char *n)
{
	static const char *const K[] = {"service", "timer", "target", "socket", "path", "mount", "automount", "slice", "scope", "device", "swap", NULL};
	size_t l = strlen(n); if (!l || l > SU_NAME || n[0] == '.' || n[0] == '-') return 0;
	for (const char *c = n; *c; c++) if (!isalnum((unsigned char)*c) && !strchr(":-_.\\@", *c)) return 0;
	const char *d = strrchr(n, '.'); if (!d || d == n) return 0;
	for (int i = 0; K[i]; i++) if (!strcmp(d + 1, K[i])) return 1;
	return 0;
}
/* "foo@bar.service": its template's name; 0 when it is no instance */
static int su_template(const char *n, char *o, size_t on)
{
	const char *a = strchr(n, '@'), *d = strrchr(n, '.'); if (!a || !d || d <= a + 1) return 0;
	snprintf(o, on, "%.*s@%s", (int)(a - n), n, d); return 1;
}
static int su_is_template(const char *n) { const char *a = strchr(n, '@'); return a && a[1] == '.' && a + 1 == strrchr(n, '.'); }

/* the keys of one file (b: n bytes) put after those the unit has: 0, or -1 with why in u->bad */
static int su_parse(su_unit *u, const char *b, size_t n, const char *from)
{
	if (n > SU_MAXFILE) { snprintf(u->bad, sizeof u->bad, "%.200s is too large for a unit file", from); return -1; }
	if (memchr(b, 0, n)) { snprintf(u->bad, sizeof u->bad, "%.200s is not a text file", from); return -1; }
	char sec[64] = ""; size_t i = 0; char *line = malloc(n + 1); if (!line) abort();
	while (i < n) {
		size_t l = 0; int more = 0;
		do {   /* (one line, with those a backslash at its end joins to it; comments between them are passed over) */
			size_t e = i; while (e < n && b[e] != '\n') e++;
			size_t s = i, t = e; i = e < n ? e + 1 : n;
			size_t w = s; while (w < t && (b[w] == ' ' || b[w] == '\t')) w++;
			if (more && w < t && (b[w] == '#' || b[w] == ';')) continue;
			while (t > s && (b[t - 1] == '\r' || b[t - 1] == ' ' || b[t - 1] == '\t')) t--;
			more = t > s && b[t - 1] == '\\' && i < n;
			if (more) t--;
			memcpy(line + l, b + s, t - s); l += t - s; if (more) line[l++] = ' ';
		} while (more && i < n);
		char *p = line, *q = line + l; while (p < q && isspace((unsigned char)*p)) p++; while (q > p && isspace((unsigned char)q[-1])) q--;
		if (p == q || *p == '#' || *p == ';') continue;
		if (*p == '[') { if (q[-1] == ']' && q - p > 2 && (size_t)(q - p) - 2 < sizeof sec) { memcpy(sec, p + 1, q - p - 2); sec[q - p - 2] = 0; } else sec[0] = 0; continue; }
		char *eq = memchr(p, '=', q - p); if (!eq || eq == p || !*sec) continue;   /* (systemd passes over such a line with a warning) */
		char *ke = eq; while (ke > p && isspace((unsigned char)ke[-1])) ke--;
		char *v = eq + 1; while (v < q && isspace((unsigned char)*v)) v++;
		if (u->n >= SU_MAXKV) { snprintf(u->bad, sizeof u->bad, "%.200s has too many lines", from); free(line); return -1; }
		if (!(u->n % 32)) { su_kv *k = realloc(u->kv, (u->n + 32) * sizeof *k); if (!k) abort(); u->kv = k; }
		u->kv[u->n++] = (su_kv){su_dupn(sec, strlen(sec)), su_dupn(p, ke - p), su_dupn(v, q - v)};
	}
	free(line); return 0;
}
/* the last value (NULL: not there; "": taken back) */
static const char *su_get(const su_unit *u, const char *sec, const char *key)
{
	for (int i = u->n - 1; i >= 0; i--) if (!strcmp(u->kv[i].key, key) && !strcmp(u->kv[i].sec, sec)) return u->kv[i].val;
	return NULL;
}
static const char *su_val(const su_unit *u, const char *sec, const char *key, const char *def) { const char *v = su_get(u, sec, key); return v && *v ? v : def; }
/* every value of a key that is a list; an empty one takes back those before it */
static int su_list(const su_unit *u, const char *sec, const char *key, const char **o, int max)
{
	int n = 0;
	for (int i = 0; i < u->n; i++) if (!strcmp(u->kv[i].key, key) && !strcmp(u->kv[i].sec, sec)) { if (!*u->kv[i].val) n = 0; else if (n < max) o[n++] = u->kv[i].val; }
	return n;
}
static int su_true(const char *v) { return v && (!strcasecmp(v, "yes") || !strcasecmp(v, "true") || !strcasecmp(v, "on") || !strcmp(v, "1") || !strcasecmp(v, "y") || !strcasecmp(v, "t")); }
static int su_bool(const su_unit *u, const char *sec, const char *key, int def) { const char *v = su_get(u, sec, key); return v && *v ? su_true(v) : def; }

/* ------------------------------------------------------------------ words
   The next word of *s, quotes and backslashes as systemd has them. 1: a word (the caller's to free), 0: no more, -1: broken. *bare: the
   word was written without quotes or backslashes (a bare ; parts two commands) */
static int su_word(const char **s, char **o, int *bare)
{
	const char *p = *s; while (isspace((unsigned char)*p)) p++;
	*o = NULL; if (bare) *bare = 1;
	if (!*p) { *s = p; return 0; }
	char *b = malloc(strlen(p) + 1), q = 0; size_t n = 0; if (!b) abort();
	for (; *p; p++) {
		if (!q && isspace((unsigned char)*p)) break;
		if (q && *p == q) { q = 0; continue; }
		if (!q && (*p == '"' || *p == '\'')) { q = *p; if (bare) *bare = 0; continue; }
		if (*p == '\\') {
			if (bare) *bare = 0;
			char c = *++p; if (!c) { free(b); return -1; }
			static const char E[] = "abfnrtvs\\\"';", V[] = "\a\b\f\n\r\t\v \\\"';"; const char *e = strchr(E, c);
			if (e) { b[n++] = V[e - E]; continue; }
			if (c == 'x' && isxdigit((unsigned char)p[1]) && isxdigit((unsigned char)p[2])) { char h[3] = {p[1], p[2], 0}; int v = (int)strtol(h, NULL, 16); if (!v) { free(b); return -1; } b[n++] = (char)v; p += 2; continue; }
			if (c >= '0' && c <= '7' && p[1] >= '0' && p[1] <= '7' && p[2] >= '0' && p[2] <= '7') { int v = (c - '0') * 64 + (p[1] - '0') * 8 + p[2] - '0'; if (!v || v > 255) { free(b); return -1; } b[n++] = (char)v; p += 2; continue; }
			b[n++] = '\\'; b[n++] = c; continue;   /* (systemd keeps one it does not know, such as the \d of a pattern) */
		}
		b[n++] = *p;
	}
	if (q) { free(b); return -1; }
	b[n] = 0; *o = b; *s = p; return 1;
}
typedef struct { char *v[SU_MAXARG + 1]; int n; } su_words;
static void su_words_free(su_words *w) { for (int i = 0; i < w->n; i++) free(w->v[i]); w->n = 0; w->v[0] = NULL; }
static int su_words_add(su_words *w, char *s) { if (w->n >= SU_MAXARG) { free(s); return -1; } w->v[w->n++] = s; w->v[w->n] = NULL; return 0; }
/* the words of a list such as Requires= or Environment= */
static int su_split(const char *s, su_words *w)
{
	w->n = 0; w->v[0] = NULL; char *o; int r;
	while ((r = su_word(&s, &o, NULL)) > 0) if (su_words_add(w, o)) r = -1;
	if (r < 0) { su_words_free(w); return -1; }
	return w->n;
}

/* ------------------------------------------------------------------ %-words */
typedef struct { const char *name, *home, *user, *uid, *gid, *rt, *state, *cache, *logs, *conf, *host; } su_spec;
static void su_part(const char *name, int which, char *o, size_t n)   /* 'p' what is before @, 'i' what is after it, 'N' without its kind */
{
	const char *a = strchr(name, '@'), *d = strrchr(name, '.'); if (!d) d = name + strlen(name); if (a && a > d) a = NULL;
	if (which == 'N') snprintf(o, n, "%.*s", (int)(d - name), name);
	else if (which == 'p') snprintf(o, n, "%.*s", (int)((a ? a : d) - name), name);
	else snprintf(o, n, "%.*s", a ? (int)(d - a - 1) : 0, a ? a + 1 : "");
}
static void su_unescape(const char *s, char *o, size_t n)   /* systemd-escape --unescape */
{
	size_t k = 0;
	for (; *s && k + 1 < n; s++) {
		if (*s == '-') o[k++] = '/';
		else if (s[0] == '\\' && s[1] == 'x' && isxdigit((unsigned char)s[2]) && isxdigit((unsigned char)s[3])) { char h[3] = {s[2], s[3], 0}; int v = (int)strtol(h, NULL, 16); if (v) o[k++] = (char)v; s += 3; }
		else o[k++] = *s;
	}
	o[k] = 0;
}
/* %n and the others put in: a new string, or NULL with the letter that is not known in *bad */
static char *su_expand(const char *s, const su_spec *x, char *bad)
{
	size_t cap = strlen(s) + 256, n = 0; char *o = malloc(cap); if (!o) abort();
	for (; *s; s++) {
		char t[SU_NAME + 64] = "", e[SU_NAME + 64]; const char *v = t;
		if (*s != '%') { t[0] = *s; t[1] = 0; }
		else switch (*++s) {
			case '%': v = "%"; break; case 'n': v = x->name; break;
			case 'N': case 'p': case 'i': su_part(x->name, *s, t, sizeof t); break;
			case 'P': case 'I': su_part(x->name, *s == 'P' ? 'p' : 'i', e, sizeof e); su_unescape(e, t, sizeof t); break;
			case 'j': case 'J': { su_part(x->name, 'p', e, sizeof e); char *m = strrchr(e, '-'); snprintf(t, sizeof t, "%s", m ? m + 1 : e); break; }
			case 'h': v = x->home; break; case 'u': v = x->user; break; case 'U': v = x->uid; break; case 'G': v = x->gid; break; case 'g': v = x->user; break;
			case 't': v = x->rt; break; case 'S': v = x->state; break; case 'C': v = x->cache; break; case 'L': v = x->logs; break; case 'E': v = x->conf; break;
			case 'H': case 'l': case 'q': v = x->host; break; case 'T': v = "/tmp"; break; case 'V': v = "/var/tmp"; break; case 's': v = "/bin/bash"; break;
			default: if (bad) *bad = *s ? *s : '%'; free(o); return NULL;
		}
		size_t l = strlen(v); while (n + l + 1 > cap) { cap *= 2; if (cap > 4 * SU_MAXFILE) { if (bad) *bad = 0; free(o); return NULL; } char *r = realloc(o, cap); if (!r) abort(); o = r; }
		memcpy(o + n, v, l); n += l;
	}
	o[n] = 0; return o;
}

/* ------------------------------------------------------------------ commands
   One command of ExecStart= and its like. ign: "-", its failure does not count; full: "+" or "!", as Debian's root whatever User= says;
   lit: ":", $ stays as it is; arg0: "@", the word after the program is its own name for itself */
typedef struct { su_words w; int ign, full, lit, arg0; } su_cmd;
/* the next command of a line: 1, 0 none left, -1 broken */
static int su_cmd_next(const char **s, su_cmd *c)
{
	memset(c, 0, sizeof *c); char *o; int r, bare, first = 1;
	while ((r = su_word(s, &o, &bare)) > 0) {
		if (bare && !strcmp(o, ";")) { free(o); if (first) continue; return 1; }
		if (first) {
			char *p = o; for (;; p++) { if (*p == '-') c->ign = 1; else if (*p == '@') c->arg0 = 1; else if (*p == ':') c->lit = 1; else if (*p == '+' || *p == '!') c->full = 1; else break; }
			memmove(o, p, strlen(p) + 1); first = 0; if (!*o) { free(o); return -1; }
		}
		if (su_words_add(&c->w, o)) { su_words_free(&c->w); return -1; }
	}
	if (r < 0) { su_words_free(&c->w); return -1; }
	return !first;
}
static const char *su_env(char *const *env, const char *k, size_t l)
{
	const char *v = NULL; for (int i = 0; env && env[i]; i++) if (!strncmp(env[i], k, l) && env[i][l] == '=') v = env[i] + l + 1;
	return v;
}
/* $NAME (a word of its own: as many words as it holds), ${NAME} anywhere in a word, $$: a $ */
static int su_vars(su_words *w, char *const *env)
{
	su_words r; r.n = 0; r.v[0] = NULL;
	for (int i = 0; i < w->n; i++) {
		const char *s = w->v[i];
		if (s[0] == '$' && s[1] && s[1] != '{' && s[1] != '$') {
			const char *v = su_env(env, s + 1, strlen(s + 1));
			while (v) { while (isspace((unsigned char)*v)) v++; size_t l = 0; while (v[l] && !isspace((unsigned char)v[l])) l++; if (!l) break; if (su_words_add(&r, su_dupn(v, l))) goto bad; v += l; }
			continue;
		}
		size_t cap = strlen(s) + 64, n = 0; char *o = malloc(cap); if (!o) abort();
		while (*s) {
			const char *v = s; size_t l = 1, skip = 1, e;
			if (s[0] == '$' && s[1] == '$') skip = 2;
			else if (s[0] == '$' && s[1] == '{' && (e = strcspn(s + 2, "}"), s[2 + e] == '}')) { v = su_env(env, s + 2, e); l = v ? strlen(v) : 0; skip = e + 3; }
			if (n + l + 1 > cap) { cap = (n + l + 1) * 2; if (cap > 4 * SU_MAXFILE) { free(o); goto bad; } char *q = realloc(o, cap); if (!q) abort(); o = q; }
			if (l) memcpy(o + n, v, l); n += l; s += skip;
		}
		o[n] = 0; if (su_words_add(&r, o)) goto bad;
	}
	su_words_free(w); *w = r; return 0;
bad: su_words_free(&r); return -1;
}

/* ------------------------------------------------------------------ times: "5min 20s", "90" (seconds), "infinity": microseconds, -1 broken */
static long long su_time(const char *s)
{
	static const struct { const char *n; long long us; } U[] = { {"usec", 1}, {"us", 1}, {"msec", 1000}, {"ms", 1000}, {"seconds", 1000000}, {"second", 1000000}, {"sec", 1000000}, {"s", 1000000},
		{"minutes", 60000000LL}, {"minute", 60000000LL}, {"min", 60000000LL}, {"m", 60000000LL}, {"hours", 3600000000LL}, {"hour", 3600000000LL}, {"hr", 3600000000LL}, {"h", 3600000000LL},
		{"days", 86400000000LL}, {"day", 86400000000LL}, {"d", 86400000000LL}, {"weeks", 604800000000LL}, {"week", 604800000000LL}, {"w", 604800000000LL},
		{"months", 2629800000000LL}, {"month", 2629800000000LL}, {"M", 2629800000000LL}, {"years", 31557600000000LL}, {"year", 31557600000000LL}, {"y", 31557600000000LL}, {NULL, 0} };
	while (isspace((unsigned char)*s)) s++;
	if (!strcmp(s, "infinity")) return SU_INF;
	double t = 0; int any = 0;
	while (*s) {
		double v = 0, f = 0.1; int d = 0;
		for (; isdigit((unsigned char)*s); s++, d++) { v = v * 10 + (*s - '0'); if (v > 1e15) return -1; }
		if (*s == '.') for (s++; isdigit((unsigned char)*s); s++, d++) { v += f * (*s - '0'); f /= 10; }
		if (!d) return -1;
		while (isspace((unsigned char)*s)) s++;
		size_t l = 0; while (isalpha((unsigned char)s[l])) l++;
		long long us = l ? 0 : 1000000; for (int i = 0; l && U[i].n; i++) if (strlen(U[i].n) == l && !strncmp(U[i].n, s, l)) us = U[i].us;
		if (!us) return -1;
		t += v * (double)us; if (t > 9e17) return -1;
		s += l; any = 1; while (isspace((unsigned char)*s)) s++;
	}
	return any ? (long long)(t + 0.5) : -1;
}

/* ------------------------------------------------------------------ calendar times (OnCalendar=) */
typedef struct { uint64_t sec, min; uint32_t hour, mday; uint16_t mon; uint8_t wday; struct { int lo, hi, step; } yr[8]; int nyr, utc; } su_cal;
static int su_num(const char **s, int *v) { if (!isdigit((unsigned char)**s)) return -1; long n = 0; while (isdigit((unsigned char)**s)) { n = n * 10 + (**s - '0'); if (n > 99999) return -1; (*s)++; } *v = (int)n; return 0; }
/* one field: a list of *, N, N..M, each with /STEP; its bits (from lo to hi), or the years */
static int su_field(const char *s, int lo, int hi, uint64_t *bits, su_cal *yr)
{
	*bits = 0; if (!*s) return -1;
	for (;;) {
		int a = lo, b = hi, st = 1, star = 0;
		if (*s == '*') { s++; star = 1; } else { if (su_num(&s, &a)) return -1; b = a; if (yr && a < 100) { a += 2000; b = a; } }
		if (!star && s[0] == '.' && s[1] == '.') { s += 2; if (su_num(&s, &b)) return -1; }
		if (*s == '/') { s++; if (su_num(&s, &st) || st < 1) return -1; if (b == a) b = hi; }
		if (a < lo || b > hi || a > b) return -1;
		if (yr) { if (yr->nyr >= 8) return -1; yr->yr[yr->nyr].lo = a; yr->yr[yr->nyr].hi = b; yr->yr[yr->nyr++].step = st; }
		else for (int i = a; i <= b; i += st) *bits |= 1ULL << i;
		if (*s == ',') { s++; continue; }
		return *s ? -1 : 0;
	}
}
static int su_wday(const char *s, size_t l)
{
	static const char *const D[] = {"sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"};
	for (int i = 0; i < 7; i++) if ((l == 3 || l == strlen(D[i])) && !strncasecmp(s, D[i], l)) return i;
	return -1;
}
static int su_cal_parse(const char *in, su_cal *c)
{
	static const struct { const char *n, *v; } S[] = { {"minutely", "*-*-* *:*:00"}, {"hourly", "*-*-* *:00:00"}, {"daily", "*-*-* 00:00:00"}, {"midnight", "*-*-* 00:00:00"}, {"weekly", "Mon *-*-* 00:00:00"},
		{"monthly", "*-*-01 00:00:00"}, {"yearly", "*-01-01 00:00:00"}, {"annually", "*-01-01 00:00:00"}, {"quarterly", "*-01,04,07,10-01 00:00:00"}, {"semiannually", "*-01,07-01 00:00:00"}, {NULL, NULL} };
	memset(c, 0, sizeof *c);
	char t[200]; if (strlen(in) >= sizeof t) return -1; snprintf(t, sizeof t, "%s", in);
	char *tok[6], *sv; int n = 0; for (char *p = strtok_r(t, " \t", &sv); p; p = strtok_r(NULL, " \t", &sv)) { if (n >= 6) return -1; tok[n++] = p; }
	if (n > 1 && !strcmp(tok[n - 1], "UTC")) { c->utc = 1; n--; }
	if (n == 1) for (int i = 0; S[i].n; i++) if (!strcasecmp(tok[0], S[i].n)) { int u = c->utc; if (su_cal_parse(S[i].v, c)) return -1; c->utc = u; return 0; }
	if (!n) return -1;
	int i = 0; uint64_t b; const char *date = NULL, *tm = NULL; c->wday = 127;
	if (isalpha((unsigned char)tok[i][0])) {
		c->wday = 0;
		for (char *p = tok[i]; *p;) {
			size_t l = strcspn(p, ",.-"); int a = su_wday(p, l), z = a; if (a < 0) return -1; p += l;
			if (p[0] == '.' && p[1] == '.') p += 2; else if (*p == '-') p++; else goto one;
			l = strcspn(p, ","); if ((z = su_wday(p, l)) < 0 || (z ? z : 7) < (a ? a : 7)) return -1; p += l;   /* (a week begins on Monday: systemd knows no Fri..Mon either) */
one:			for (int d = a;; d = (d + 1) % 7) { c->wday |= (uint8_t)(1u << d); if (d == z) break; }
			if (*p == ',') { p++; if (!*p) return -1; } else if (*p) return -1;
		}
		i++;
	}
	if (i < n && strchr(tok[i], '-')) date = tok[i++];
	if (i < n && strchr(tok[i], ':')) tm = tok[i++];
	if (i < n) return -1;
	char d[200]; snprintf(d, sizeof d, "%s", date ? date : "*-*-*"); char *f[3], *q = d; int nf = 0;
	for (;;) { if (nf >= 3) return -1; f[nf++] = q; q = strchr(q, '-'); if (!q) break; *q++ = 0; }
	if (nf < 2) return -1;
	if (nf == 3) { if (su_field(f[0], 1970, 2199, &b, c)) return -1; } else { c->yr[0].lo = 1970; c->yr[0].hi = 2199; c->yr[0].step = 1; c->nyr = 1; }
	if (su_field(f[nf - 2], 1, 12, &b, NULL)) return -1; c->mon = (uint16_t)b;
	if (su_field(f[nf - 1], 1, 31, &b, NULL)) return -1; c->mday = (uint32_t)b;
	snprintf(d, sizeof d, "%s", tm ? tm : "00:00:00"); q = d; nf = 0;
	for (;;) { if (nf >= 3) return -1; f[nf++] = q; q = strchr(q, ':'); if (!q) break; *q++ = 0; }
	if (nf < 2) return -1;
	if (su_field(f[0], 0, 23, &b, NULL)) return -1; c->hour = (uint32_t)b;
	if (su_field(f[1], 0, 59, &b, NULL)) return -1; c->min = b;
	if (su_field(nf == 3 ? f[2] : "00", 0, 59, &b, NULL)) return -1; c->sec = b;
	return 0;
}
/* the first such time after t; 0: there is none (30 years are looked at) */
static time_t su_cal_next(const su_cal *c, time_t t)
{
	struct tm n; if (!(c->utc ? gmtime_r(&t, &n) : localtime_r(&t, &n))) return 0;
	for (int d = 0; d < 366 * 30; d++) {
		struct tm x = {.tm_year = n.tm_year, .tm_mon = n.tm_mon, .tm_mday = n.tm_mday + d, .tm_hour = 12, .tm_isdst = -1};
		if ((c->utc ? timegm(&x) : mktime(&x)) == (time_t)-1) return 0;
		int y = 0; for (int i = 0; i < c->nyr; i++) if (x.tm_year + 1900 >= c->yr[i].lo && x.tm_year + 1900 <= c->yr[i].hi && !((x.tm_year + 1900 - c->yr[i].lo) % c->yr[i].step)) y = 1;
		if (!y || !(c->mon >> (x.tm_mon + 1) & 1) || !(c->mday >> x.tm_mday & 1) || !(c->wday >> x.tm_wday & 1)) continue;
		for (int h = d ? 0 : n.tm_hour; h < 24; h++) if (c->hour >> h & 1)
			for (int m = d || h > n.tm_hour ? 0 : n.tm_min; m < 60; m++) if (c->min >> m & 1)
				for (int s = 0; s < 60; s++) if (c->sec >> s & 1) {
					struct tm z = {.tm_year = x.tm_year, .tm_mon = x.tm_mon, .tm_mday = x.tm_mday, .tm_hour = h, .tm_min = m, .tm_sec = s, .tm_isdst = -1};
					time_t r = c->utc ? timegm(&z) : mktime(&z); if (r != (time_t)-1 && r > t) return r;
				}
	}
	return 0;
}

/* ------------------------------------------------------------------ what Debian inside Rudolf OS cannot give
   A capability that counts only outside Debian: over the network's setup, the clock, the kernel. set 1: a unit that only keeps one of them
   (CapabilityBoundingSet=) is refused too, since it has no other use for it */
static int su_hostcap(const char *c, int keep)
{
	static const struct { const char *n; int keep; } H[] = { {"CAP_NET_ADMIN", 1}, {"CAP_NET_RAW", 1}, {"CAP_SYS_MODULE", 1}, {"CAP_SYS_RAWIO", 1}, {"CAP_SYS_BOOT", 1}, {"CAP_SYS_TIME", 1},
		{"CAP_NET_BIND_SERVICE", 0}, {"CAP_NET_BROADCAST", 0}, {"CAP_SYS_TTY_CONFIG", 0}, {"CAP_MKNOD", 0}, {"CAP_AUDIT_CONTROL", 0}, {"CAP_AUDIT_READ", 0}, {"CAP_SYSLOG", 0}, {"CAP_WAKE_ALARM", 0},
		{"CAP_BLOCK_SUSPEND", 0}, {"CAP_MAC_ADMIN", 0}, {"CAP_MAC_OVERRIDE", 0}, {"CAP_BPF", 0}, {"CAP_PERFMON", 0}, {"CAP_SYS_RESOURCE", 0}, {"CAP_SYS_NICE", 0}, {"CAP_IPC_LOCK", 0}, {NULL, 0} };
	for (int i = 0; H[i].n; i++) if (!strcasecmp(H[i].n, c)) return !keep || H[i].keep;
	return 0;
}
/* a unit that asks for more than Debian has, or for a part of systemd that is not here: 1, with one plain line in why. dev(path): is
   that device in Debian's /dev */
static int su_refuse(const su_unit *u, int user, int (*dev)(const char *), char *why, size_t wn)
{
	const char *v[64], *t; int n; su_words w;
#define NO(...) do { snprintf(why, wn, __VA_ARGS__); return 1; } while (0)
	if (strcmp(su_kind(u->name), "service")) return 0;
	t = su_val(u, "Service", "Type", "simple");
	if (!strcmp(t, "dbus")) NO("it waits for a name on the %s, which services cannot use here (Type=dbus)", user ? "session's D-Bus" : "system's D-Bus");
	if (strcmp(t, "simple") && strcmp(t, "exec") && strcmp(t, "forking") && strcmp(t, "oneshot") && strcmp(t, "notify") && strcmp(t, "notify-reload") && strcmp(t, "idle")) NO("its kind is not known here (Type=%.40s)", t);
	for (int k = 0; k < 2; k++) {
		const char *key = k ? "CapabilityBoundingSet" : "AmbientCapabilities"; n = su_list(u, "Service", key, v, 64);
		for (int i = 0; i < n; i++) { if (v[i][0] == '~' || su_split(v[i], &w) < 0) continue;
			for (int j = 0; j < w.n; j++) if (su_hostcap(w.v[j], k)) { snprintf(why, wn, "it asks for a right over the whole computer that Debian does not have (%s=%.40s)", key, w.v[j]); su_words_free(&w); return 1; }
			su_words_free(&w); }
	}
	n = su_list(u, "Service", "DeviceAllow", v, 64);
	for (int i = 0; i < n; i++) { if (su_split(v[i], &w) < 1) continue; char d[120]; snprintf(d, sizeof d, "%.100s", w.v[0]); su_words_free(&w);
		if (!strcmp(d, "char-pts") || (d[0] == '/' && dev && dev(d))) continue;
		NO("it asks for a device that Debian does not have (DeviceAllow=%.100s)", d); }
	static const struct { const char *k, *why; } R[] = { {"RootDirectory", "it runs in a root folder of its own"}, {"RootImage", "it runs from a disk image"}, {"NetworkNamespacePath", "it uses a network of its own"},
		{"PAMName", "it opens a sign-in session"}, {"TTYPath", "it needs a console"}, {"Sockets", "it is started by a socket unit, which Rudolf OS does not have"}, {NULL, NULL} };
	for (int i = 0; R[i].k; i++) if ((t = su_get(u, "Service", R[i].k)) && *t) NO("%s (%s=)", R[i].why, R[i].k);
	if (su_bool(u, "Service", "DynamicUser", 0)) NO("it asks for a user made for the moment (DynamicUser=)");
	if (user && (t = su_get(u, "Service", "User")) && *t) NO("a service of your own runs as you, never as another user (User=)");
	if (!strncmp(su_val(u, "Service", "StandardInput", ""), "tty", 3) || !strcmp(su_val(u, "Service", "StandardInput", ""), "socket")) NO("it needs a console or a socket unit (StandardInput=)");
	n = su_list(u, "Service", "ExecStart", v, 64);
	if (!n && !(su_bool(u, "Service", "RemainAfterExit", 0) || su_get(u, "Service", "ExecStop") || su_get(u, "Service", "SuccessAction"))) NO("it has nothing to start (ExecStart=)");
	if (n > 1 && strcmp(su_val(u, "Service", "Type", "simple"), "oneshot")) NO("it has more than one ExecStart=, which only Type=oneshot may have");
	for (int i = 0; i < n; i++) { const char *p = v[i] + strspn(v[i], "-@:+!"); if (!strncmp(p, "/usr/lib/systemd/", 17) || !strncmp(p, "/lib/systemd/", 13)) NO("it is a part of systemd itself, which Rudolf OS's own system takes the place of"); }
	n = su_list(u, "Unit", "Requires", v, 64); int m = su_list(u, "Unit", "BindsTo", v + n, 64 - n);
	for (int i = 0; i < n + m; i++) { if (su_split(v[i], &w) < 0) continue;
		for (int j = 0; j < w.n; j++) { const char *k = su_kind(w.v[j]); if (!strcmp(k, "socket") || !strcmp(k, "mount") || !strcmp(k, "automount") || !strcmp(k, "path") || !strcmp(k, "device") || !strcmp(k, "swap")) {
			snprintf(why, wn, "it needs %.100s, a kind of unit that Rudolf OS does not have", w.v[j]); su_words_free(&w); return 1; } }
		su_words_free(&w); }
#undef NO
	return 0;
}
/* the keys of [Service] that are read but not done here, for the service's log: one line, "" when there is none */
static void su_undone(const su_unit *u, int user, char *o, size_t on)
{
	static const char *const DONE[] = {"Type", "ExecStart", "ExecStartPre", "ExecStartPost", "ExecCondition", "ExecReload", "ExecStop", "ExecStopPost", "Restart", "RestartSec", "TimeoutStartSec", "TimeoutStopSec", "TimeoutSec",
		"RemainAfterExit", "PIDFile", "GuessMainPID", "SuccessExitStatus", "RestartPreventExitStatus", "RestartForceExitStatus", "User", "Group", "SupplementaryGroups", "UMask", "WorkingDirectory", "Environment", "EnvironmentFile",
		"PassEnvironment", "UnsetEnvironment", "StandardOutput", "StandardError", "StandardInput", "SyslogIdentifier", "KillMode", "KillSignal", "SendSIGKILL", "Nice", "LimitNOFILE", "LimitNPROC", "LimitCORE", "NotifyAccess",
		"AmbientCapabilities", "CapabilityBoundingSet", "NoNewPrivileges", "DeviceAllow", "RuntimeDirectory", "RuntimeDirectoryMode", "RuntimeDirectoryPreserve", "StateDirectory", "StateDirectoryMode", "CacheDirectory", "CacheDirectoryMode",
		"LogsDirectory", "LogsDirectoryMode", "ConfigurationDirectory", "ConfigurationDirectoryMode", "BusName", "StartLimitInterval", "StartLimitIntervalSec", "StartLimitBurst", "PermissionsStartOnly", "OOMScoreAdjust", NULL};
	static const char *const ROOT[] = {"PrivateTmp", "ProtectSystem", "ProtectHome", "ReadWritePaths", "ReadOnlyPaths", "InaccessiblePaths", "ReadWriteDirectories", "ReadOnlyDirectories", "InaccessibleDirectories", "PrivateNetwork", NULL};
	size_t k = 0; o[0] = 0;
	for (int i = 0; i < u->n; i++) {
		const char *key = u->kv[i].key; int ok = strcmp(u->kv[i].sec, "Service") || !strncmp(key, "X-", 2) || !*u->kv[i].val;
		for (int j = 0; !ok && DONE[j]; j++) ok = !strcmp(key, DONE[j]);
		for (int j = 0; !ok && !user && ROOT[j]; j++) ok = !strcmp(key, ROOT[j]);
		for (int j = 0; !ok && j < i; j++) ok = !strcmp(key, u->kv[j].key) && !strcmp(u->kv[j].sec, "Service") && *u->kv[j].val;
		if (ok) continue;
		int w = snprintf(o + k, on - k, "%s%.60s", k ? ", " : "", key); if (w < 0 || (size_t)w >= on - k) break; k += (size_t)w;
	}
}
#endif
