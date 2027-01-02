/* rudolf-sysbuswire.h (1.6.5, docs/plan-1.6.5.md Part 10, item 2; included by rudolf-sysbus.c only): D-Bus's own writing, read and written.
 * What is read is a stranger's: every length is looked at before what it speaks of, and a message that is not whole is no message.
 * SPDX-License-Identifier: GPL-2.0-or-later */
#ifndef RUDOLF_SYSBUSWIRE_H
#define RUDOLF_SYSBUSWIRE_H
static void *xrealloc(void *p, size_t n) { void *q = realloc(p, n ? n : 1); if (!q) _exit(1); return q; }
static long long sb_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }

/* ---- writing (this computer's byte order is the message's: 'l', or 'B') */
typedef struct { unsigned char *b; size_t n, c; } wb;
typedef struct { size_t len, at; } warr;
static void w_raw(wb *w, const void *p, size_t n) { if (w->n + n > w->c) w->b = xrealloc(w->b, w->c = (w->n + n) * 2 + 64); if (n) memcpy(w->b + w->n, p, n); w->n += n; }
static void w_align(wb *w, size_t a) { static const char z[8]; w_raw(w, z, (a - w->n % a) % a); }
static void w_u8(wb *w, unsigned char v) { w_raw(w, &v, 1); }
static void w_u32(wb *w, uint32_t v) { w_align(w, 4); w_raw(w, &v, 4); }
static void w_bytes(wb *w, const char *s, size_t n) { w_u32(w, (uint32_t)n); w_raw(w, s, n); w_u8(w, 0); }
static void w_str(wb *w, const char *s) { w_bytes(w, s, strlen(s)); }
static void w_sig(wb *w, const char *s) { w_u8(w, (unsigned char)strlen(s)); w_raw(w, s, strlen(s) + 1); }
static warr w_arr(wb *w, size_t el) { w_u32(w, 0); warr a = { w->n - 4, 0 }; w_align(w, el); a.at = w->n; return a; }
static void w_end(wb *w, warr a) { uint32_t l = (uint32_t)(w->n - a.at); memcpy(w->b + a.len, &l, 4); }
static void __attribute__((format(printf, 2, 3))) w_txt(wb *w, const char *f, ...)   /* (plain text, ended) */
{
	char t[1200]; va_list a; va_start(a, f); int n = vsnprintf(t, sizeof t, f, a); va_end(a); if (n < 0) return; if ((size_t)n >= sizeof t) n = sizeof t - 1;
	w_raw(w, t, (size_t)n); w_raw(w, "", 1); w->n--;
}
#define VS '\x1f'   /* between the parts of a value that has several */
/* the kinds of value the facts have */
static int val_ok(const char *sig) { static const char *const K[] = { "s", "o", "b", "y", "q", "u", "i", "t", "ay", "as", "ao", "aay", "(so)", "(uo)", "(uu)", "a(so)", NULL }; for (int i = 0; K[i]; i++) if (!strcmp(K[i], sig)) return 1; return 0; }
static void w_var(wb *w, const char *sig, const char *v)
{
	w_sig(w, sig); const char *e;
	if (*sig == 'a' && sig[1] != 'y') {
		warr a = w_arr(w, sig[1] == '(' ? 8 : 4);
		for (; *v; v = *e ? e + 1 : e) { e = strchrnul(v, VS); size_t n = (size_t)(e - v);
			if (sig[1] == 'a') { w_u32(w, (uint32_t)n + 1); w_raw(w, v, n); w_u8(w, 0); }   /* (a path as bytes, its end among them) */
			else if (sig[1] == '(') { w_align(w, 8); w_bytes(w, v, n); v = *e ? e + 1 : e; e = strchrnul(v, VS); w_bytes(w, v, (size_t)(e - v)); }
			else w_bytes(w, v, n); }
		w_end(w, a); return;
	}
	unsigned long long u = strtoull(v, NULL, 10);
	switch (*sig) {
	case 's': case 'o': w_str(w, v); break;
	case 'a': w_u32(w, (uint32_t)strlen(v) + 1); w_raw(w, v, strlen(v) + 1); break;
	case 'y': w_u8(w, (unsigned char)u); break;
	case 'q': { uint16_t x = (uint16_t)u; w_align(w, 2); w_raw(w, &x, 2); break; }
	case 'b': w_u32(w, u ? 1 : 0); break;
	case 'i': w_u32(w, (uint32_t)(int32_t)strtol(v, NULL, 10)); break;
	case 't': { uint64_t x = u; w_align(w, 8); w_raw(w, &x, 8); break; }
	case '(': w_align(w, 8); e = strchrnul(v, VS); if (sig[1] == 'u') w_u32(w, (uint32_t)u); else w_bytes(w, v, (size_t)(e - v)); if (*e) e++; if (sig[2] == 'u') w_u32(w, (uint32_t)strtoul(e, NULL, 10)); else w_str(w, e); break;
	default: w_u32(w, (uint32_t)u); break;
	}
}
static void w_field(wb *m, int code, const char *sig, const char *v) { if (!v) return; w_align(m, 8); w_u8(m, (unsigned char)code); w_sig(m, sig); if (*sig == 'g') w_sig(m, v); else w_str(m, v); }
/* a whole message, its body's bytes BODY (which begin at a multiple of 8, as its own numbers did) */
static void w_msg(wb *m, int type, int flags, uint32_t serial, uint32_t reply, const char *path, const char *iface, const char *member, const char *err, const char *dest, const char *sender, const char *sig, const wb *body)
{
	const uint16_t one = 1; w_u8(m, *(const unsigned char *)&one ? 'l' : 'B'); w_u8(m, (unsigned char)type); w_u8(m, (unsigned char)flags); w_u8(m, 1);
	w_u32(m, sig && *sig && body ? (uint32_t)body->n : 0); w_u32(m, serial); warr a = w_arr(m, 8);
	w_field(m, 1, "o", path); w_field(m, 2, "s", iface); w_field(m, 3, "s", member); w_field(m, 4, "s", err);
	if (reply) { w_align(m, 8); w_u8(m, 5); w_sig(m, "u"); w_u32(m, reply); }
	w_field(m, 6, "s", dest); w_field(m, 7, "s", sender); if (sig && *sig && body) w_field(m, 8, "g", sig);
	w_end(m, a); w_align(m, 8); if (sig && *sig && body) w_raw(m, body->b, body->n);
}

/* ---- reading */
typedef struct { const unsigned char *b; size_t n, p; int le, bad; } rd;
static uint32_t rd32(const unsigned char *h, int le) { return le ? (uint32_t)h[0] | (uint32_t)h[1] << 8 | (uint32_t)h[2] << 16 | (uint32_t)h[3] << 24 : (uint32_t)h[3] | (uint32_t)h[2] << 8 | (uint32_t)h[1] << 16 | (uint32_t)h[0] << 24; }
static const unsigned char *r_take(rd *r, size_t n) { if (r->bad || n > r->n - r->p) { r->bad = 1; return NULL; } const unsigned char *p = r->b + r->p; r->p += n; return p; }
static void r_align(rd *r, size_t a) { r_take(r, (a - r->p % a) % a); }
static uint32_t r_u32(rd *r) { r_align(r, 4); const unsigned char *p = r_take(r, 4); return p ? rd32(p, r->le) : 0; }
static unsigned r_u8(rd *r) { const unsigned char *p = r_take(r, 1); return p ? *p : 0; }
static const char *r_ended(rd *r, size_t n) { const unsigned char *p = n < r->n ? r_take(r, n + 1) : (r->bad = 1, NULL); if (!p || p[n] || memchr(p, 0, n)) { r->bad = 1; return NULL; } return (const char *)p; }
static const char *r_str(rd *r) { uint32_t n = r_u32(r); return r->bad ? NULL : r_ended(r, n); }
static const char *r_sig(rd *r) { unsigned n = r_u8(r); return r->bad ? NULL : r_ended(r, n); }
/* the first whole kind of a signature: its length, 0 when there is none */
static size_t sig_one(const char *s, int deep)
{
	if (!*s || deep > 16) return 0;
	if (strchr("ybnqiuxtdsogvh", *s)) return 1;
	if (*s == 'a') { size_t n = sig_one(s + 1, deep + 1); return n ? n + 1 : 0; }
	char end = *s == '(' ? ')' : *s == '{' ? '}' : 0; if (!end) return 0;
	size_t p = 1; while (s[p] && s[p] != end) { size_t n = sig_one(s + p, deep + 1); if (!n) return 0; p += n; } return s[p] && p > 1 ? p + 1 : 0;
}
static size_t sig_align(char c) { return strchr("ygv", c) ? 1 : strchr("nq", c) ? 2 : strchr("xtd({", c) ? 8 : 4; }
/* one value of the kind S is passed over */
static void r_skip(rd *r, const char *s, int deep)
{
	size_t l = sig_one(s, 0); if (!l || deep > 32) { r->bad = 1; return; }
	r_align(r, sig_align(*s)); if (r->bad) return;
	switch (*s) {
	case 'y': r_take(r, 1); return;
	case 'n': case 'q': r_take(r, 2); return;
	case 'x': case 't': case 'd': r_take(r, 8); return;
	case 's': case 'o': r_str(r); return;
	case 'g': r_sig(r); return;
	case 'v': { const char *g = r_sig(r); if (g && sig_one(g, 0) == strlen(g) && *g) r_skip(r, g, deep + 1); else r->bad = 1; return; }
	case 'a': { uint32_t n = r_u32(r); r_align(r, sig_align(s[1])); r_take(r, n); return; }
	case '(': case '{': for (size_t p = 1; p < l - 1 && !r->bad; p += sig_one(s + p, 0)) r_skip(r, s + p, deep + 1); return;
	default: r_take(r, 4); return;
	}
}
/* a message's whole length from its first bytes: 0 not known yet, -1 no message */
static long m_len(const unsigned char *h, size_t n)
{
	if (n && *h != 'l' && *h != 'B') return -1;
	if (n < 16) return 0;
	uint32_t body = rd32(h + 4, *h == 'l'), f = rd32(h + 12, *h == 'l'); if (body > (1u << 27) || f > (1u << 26) || h[3] != 1) return -1;
	return (long)(((16 + (long)f + 7) & ~7L) + body);
}
typedef struct { int type, flags, le; uint32_t serial, reply; const char *path, *iface, *member, *err, *dest, *sender, *sig; const unsigned char *body; size_t blen; } dmsg;
static int m_read(dmsg *m, const unsigned char *b, size_t n)
{
	memset(m, 0, sizeof *m); m->sig = ""; if (n < 16) return -1;
	m->le = *b == 'l'; m->type = b[1]; m->flags = b[2]; rd r = { b, n, 8, m->le, 0 }; m->serial = r_u32(&r); uint32_t fl = r_u32(&r); size_t end = 16 + (size_t)fl; if (end > n || !m->serial) return -1;
	rd f = { b, end, 16, m->le, 0 };
	while (f.p < end && !f.bad) {
		r_align(&f, 8); unsigned code = r_u8(&f); const char *s = r_sig(&f); if (!s) return -1;
		static const char *const K[] = { NULL, "o", "s", "s", "s", "u", "s", "s", "g" }; if (code >= 1 && code <= 8 && strcmp(K[code], s)) return -1;
		if (code == 5) m->reply = r_u32(&f); else if (code == 8) m->sig = r_sig(&f);
		else if (code >= 1 && code <= 7) { const char *v = r_str(&f); if (code == 1) m->path = v; else if (code == 2) m->iface = v; else if (code == 3) m->member = v; else if (code == 4) m->err = v; else if (code == 6) m->dest = v; else m->sender = v; }
		else if (sig_one(s, 0) == strlen(s) && *s) r_skip(&f, s, 0); else return -1;
	}
	size_t at = (end + 7) & ~(size_t)7; if (f.bad || !m->sig || at > n) return -1;
	m->body = b + at; m->blen = n - at; if (m->blen && !*m->sig) return -1;
	if (m->type == 1 && (!m->path || *m->path != '/' || !m->member || !*m->member)) return -1;
	return m->type < 1 || (m->type == 4 && (!m->path || !m->iface || !m->member)) ? -1 : 0;
}
#endif
