/*
 * rudolf-oauth - the sign-in to Google, Microsoft and Dropbox, confined (Rudolf OS 1.6.5, docs/plan-1.6.5.md Part 14, item 1b; Part 12, item 2).
 *
 * The one program that sees a service's answer: OAuth 2.0 for a program on a computer (RFC 8252) with PKCE (RFC 7636, S256) and state.
 *   - started by its keeper (rudolf-accounts.c: rudolfd-oauth-keep.inc) as a user of its own (oauth, 961: no groups, no capabilities,
 *     no_new_privs), never as root and never as the account; one run serves one sign-in, one renewal or one giving back;
 *   - descriptor 3 (signin) is the listener, 127.0.0.1:905, opened by the keeper: only root may open a port below 1024, so no other
 *     program can wait there first;
 *   - descriptor 4 is the keeper (a socket pair). Everything secret comes and goes there: never an argument, the environment or a file;
 *   - before the network is touched it confines itself, for good (rudolf-netprog.h, rudolf-davfs's own way): Landlock (the name service's
 *     files; TCP out to 443 and 53, no port to be opened), seccomp, no new program, no file.
 * HTTPS only, certificates checked against the system's authorities, TLS 1.2 or newer, no redirect followed. The addresses are the three
 * services' own, built in (SVC below): nothing the keeper, the page or a service says adds another.
 *
 *   rudolf-oauth signin | renew | revoke        rudolf-oauth confine-test   what the confinement refuses (the tests)
 *
 * The keeper says (one message each):
 *   "C" SERVICE \n USE \n CLIENT \n SECRET \n X \n LANG     first; X: the number of /begin (signin), the renewal token (renew, revoke); LANG: the pages' language
 *   "K"  keep it          "D"  it is kept: end          "X0" forget it          "X1" give it back to the service, then forget it
 * This program says:
 *   "N" NAME \n NUMBER              (signin) signed in: whose account it is; nothing is given out until "K"
 *   "R" TOKEN                       (signin, after "K") the renewal token, for the keyring
 *   "A" SECONDS \n TOKEN [\n NEW]   (renew) the access token, and a new renewal token when the service sent one
 *   "G"                             (revoke) given back (or it was gone already)
 *   "E" WHY                         WHY one of no (the person said no), spoiled, wrong, partial, norenew, who, again, client, service,
 *                                   busy, noaddress, noanswer, name, certificate, proto
 *
 * What the browser may ask here: GET /begin/N (a cookie), then GET /begin/N/go with that cookie (on to the service), then GET /signin/SERVICE
 * (the service's answer). The first browser to come to /go with its cookie has the sign-in; another one ends it. In two steps, because
 * Oracle's real tabs load an address twice when they open (iso/shell/shell.js: the first load is stopped, its answer thrown away): a number
 * that was spent by the first load would spoil the person's own sign-in. Anything else is 400 or 404 without a word of what was sent. A page
 * has no script and nothing of the answer in it.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <locale.h>
#include <netdb.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/random.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include "rudolf-root.h"      /* (rr_send, rr_recv) */

static volatile sig_atomic_t quitting;
static void die(const char *fmt, ...) __attribute__((format(printf, 1, 2), noreturn));
static void die(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); fputs("oauth: ", stderr); vfprintf(stderr, fmt, a); fputc('\n', stderr); va_end(a); exit(1);
}
#define NP_NAME "oauth"
#define NP_AGENT "Rudolf OS (sign-in)"
#define NP_CALLS __NR_accept4,
#ifdef OAUTH_FUZZ
#define NP_ROOT_OK
#endif
#include "rudolf-netprog.h"

#define LSN_FD 3
#define CTL_FD 4
#define MAXREQ 8192            /* a browser's request, its headers with it */
#define MAXANSWER 65536        /* a service's answer */
#define MAXTOK 8192            /* a token */
#define MAXCODE 2048
#define MAXWRONG 20
#define NCONN 8
#define NGIVEN 8               /* browsers (or loads) that may ask for /begin before one is the sign-in's */
#define COOKIE "rudolf_signin"

/* ---------------------------------------------------------------- the three services */
/* host: the name of this computer in the return address. Google: 127.0.0.1 (its loopback way in). Microsoft's form refuses that with http and
   Dropbox's rule names localhost alone, so theirs is localhost: the same port, root's alone at either (docs/plan-1.6.5.md, "Step 3 as it was built") */
typedef struct { const char *id, *host, *name, *auth, *token, *revoke, *iss, *extra, *files, *mail, *need_files, *need_mail; int secret; } svc_t;
static const svc_t SVC[] = {
	{ "google", "127.0.0.1:905", "Google", "https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token", "https://oauth2.googleapis.com/revoke",
	  "https://accounts.google.com", "&prompt=select_account%20consent",
	  "openid email https://www.googleapis.com/auth/drive", "openid email https://mail.google.com/",
	  "https://www.googleapis.com/auth/drive", "https://mail.google.com/", 1 },
	{ "microsoft", "localhost:905", "Microsoft", "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", "https://login.microsoftonline.com/common/oauth2/v2.0/token", NULL,
	  NULL, "&response_mode=query&prompt=select_account",
	  "openid email profile offline_access https://graph.microsoft.com/Files.ReadWrite",
	  "openid email profile offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send",
	  "Files.ReadWrite", "IMAP.AccessAsUser.All SMTP.Send", 0 },
	{ "dropbox", "localhost:905", "Dropbox", "https://www.dropbox.com/oauth2/authorize", "https://api.dropboxapi.com/oauth2/token", "https://api.dropboxapi.com/2/auth/token/revoke",
	  NULL, "&token_access_type=offline",
	  "account_info.read files.metadata.read files.metadata.write files.content.read files.content.write", NULL,
	  "files.metadata.read files.metadata.write files.content.read files.content.write", NULL, 0 },
	{ NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0 }
};
#define DBX_WHO "https://api.dropboxapi.com/2/users/get_current_account"
static const svc_t *S; static int MAIL;
static char CLIENT[220], SECRET[220], STATE[65], VERIFIER[65], NONCE[65], BEGIN[40];
static char GIVEN[NGIVEN][65], CK[65]; static int given, bound;   /* the cookies given at /begin; the one of the browser that has the sign-in, once there is one */
static char REFRESH[MAXTOK + 1], ACCESS[MAXTOK + 1], NAME_[260], SUB[260];
static long LIFE;

/* ---------------------------------------------------------------- small things */
static void hex_random(char *o, size_t bytes)
{
	unsigned char r[32]; if (bytes > sizeof r || getrandom(r, bytes, 0) != (ssize_t)bytes) die("no random numbers");
	for (size_t i = 0; i < bytes; i++) sprintf(o + 2 * i, "%02x", r[i]);
	explicit_bzero(r, sizeof r);
}
/* equal, in a time that does not tell where they differ */
static int same(const char *a, const char *b)
{
	size_t n = strlen(a), m = strlen(b); unsigned char d = n != m; for (size_t i = 0; i < n; i++) d |= (unsigned char)(a[i] ^ b[m ? i % m : 0]);
	return !d && n;
}
static int printable(const char *s, size_t max) { size_t n = strlen(s); if (!n || n > max) return 0; for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c <= 0x20 || *c >= 0x7f) return 0; return 1; }
/* a name to be shown: whole UTF-8 characters, no control character, none that turns the text's direction round */
static int name_fine(const char *s, size_t max)
{
	size_t n = strlen(s); if (!n || n > max) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; ) {
		int l = *c < 0x80 ? 1 : *c >= 0xc2 && *c < 0xe0 ? 2 : (*c & 0xf0) == 0xe0 ? 3 : (*c & 0xf8) == 0xf0 && *c <= 0xf4 ? 4 : 0; if (!l) return 0;
		uint32_t v = l == 1 ? *c : *c & (0x7f >> l); for (int i = 1; i < l; i++) { if ((c[i] & 0xc0) != 0x80) return 0; v = v << 6 | (c[i] & 0x3f); }
		if (v < 0x20 || (v >= 0x7f && v < 0xa0) || (l == 3 && v < 0x800) || (l == 4 && (v < 0x10000 || v > 0x10ffff)) || (v >= 0xd800 && v < 0xe000)
			|| v == 0x061c || (v >= 0x200b && v <= 0x200f) || (v >= 0x2028 && v <= 0x202e) || (v >= 0x2060 && v <= 0x206f) || v == 0xfeff) return 0;
		c += l;
	}
	return 1;
}
typedef struct { char *b; size_t n, c; } buf;
static void add(buf *o, const char *s)
{
	size_t l = strlen(s); if (o->n + l + 1 > o->c) { size_t c = (o->n + l + 1) * 2; char *b = malloc(c); if (!b) die("out of memory"); if (o->b) { memcpy(b, o->b, o->n); explicit_bzero(o->b, o->c); free(o->b); } o->b = b; o->c = c; }
	memcpy(o->b + o->n, s, l + 1); o->n += l;
}
static void add_enc(buf *o, const char *s)
{
	char e[4]; for (const unsigned char *c = (const unsigned char *)s; *c; c++) {
		if ((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') || strchr("-._~", *c)) { e[0] = (char)*c; e[1] = 0; } else snprintf(e, sizeof e, "%%%02X", *c);
		add(o, e); }
}
static void add_kv(buf *o, const char *k, const char *v) { if (o->n) add(o, "&"); add(o, k); add(o, "="); add_enc(o, v); }
static void wipe(buf *o) { if (o->b) { explicit_bzero(o->b, o->c); free(o->b); } memset(o, 0, sizeof *o); }

/* SHA-256 (for PKCE's challenge) */
static uint32_t ror(uint32_t x, int n) { return x >> n | x << (32 - n); }
static void sha256(const char *msg, size_t len, uint8_t out[32])
{
	static const uint32_t K[64] = {
		0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
		0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
		0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
		0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2 };
	uint32_t h[8] = { 0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19 }; uint8_t m[128] = { 0 };
	if (len > 119) die("too long to hash");   /* (two blocks: a verifier has 64 characters) */
	memcpy(m, msg, len); m[len] = 0x80; size_t total = len < 56 ? 64 : 128; uint64_t bits = (uint64_t)len * 8; for (int i = 0; i < 8; i++) m[total - 1 - (size_t)i] = (uint8_t)(bits >> (8 * i));
	for (size_t o = 0; o < total; o += 64) {
		uint32_t w[64], v[8]; for (int i = 0; i < 16; i++) w[i] = (uint32_t)m[o + (size_t)i * 4] << 24 | (uint32_t)m[o + (size_t)i * 4 + 1] << 16 | (uint32_t)m[o + (size_t)i * 4 + 2] << 8 | m[o + (size_t)i * 4 + 3];
		for (int i = 16; i < 64; i++) { uint32_t a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (ror(a, 7) ^ ror(a, 18) ^ a >> 3) + w[i - 7] + (ror(b, 17) ^ ror(b, 19) ^ b >> 10); }
		memcpy(v, h, sizeof v);
		for (int i = 0; i < 64; i++) {
			uint32_t t1 = v[7] + (ror(v[4], 6) ^ ror(v[4], 11) ^ ror(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + K[i] + w[i], t2 = (ror(v[0], 2) ^ ror(v[0], 13) ^ ror(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]));
			memmove(v + 1, v, 7 * sizeof *v); v[4] += t1; v[0] = t1 + t2; }
		for (int i = 0; i < 8; i++) h[i] += v[i];
	}
	for (int i = 0; i < 8; i++) { out[4 * i] = (uint8_t)(h[i] >> 24); out[4 * i + 1] = (uint8_t)(h[i] >> 16); out[4 * i + 2] = (uint8_t)(h[i] >> 8); out[4 * i + 3] = (uint8_t)h[i]; }
}
static const char B64U[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/* the challenge of VERIFIER: base64url(SHA-256), 43 characters */
static void challenge(const char *verifier, char o[44])
{
	uint8_t d[33] = { 0 }; sha256(verifier, strlen(verifier), d); int k = 0;
	for (int i = 0; i < 33; i += 3) { uint32_t v = (uint32_t)d[i] << 16 | (uint32_t)d[i + 1] << 8 | d[i + 2]; for (int j = 0; j < 4 && k < 43; j++) o[k++] = B64U[v >> (18 - 6 * j) & 63]; }
	o[43] = 0;
}
/* base64url without padding, n characters: how many bytes, -1 when it is not */
static long b64u_dec(const char *s, size_t n, char *o, size_t on)
{
	uint32_t a = 0; int bits = 0; size_t k = 0; if (n % 4 == 1) return -1;
	for (size_t i = 0; i < n; i++) { const char *p = s[i] ? strchr(B64U, s[i]) : NULL; if (!p) return -1; a = (a << 6 | (uint32_t)(p - B64U)) & 0xffffff; bits += 6; if (bits >= 8) { bits -= 8; if (k >= on) return -1; o[k++] = (char)(a >> bits & 0xff); } }
	return (long)k;
}

/* ---------------------------------------------------------------- JSON: one object, its own members only (never one inside another) */
static const char *js_ws(const char *p) { while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') p++; return p; }
/* past the value at p; NULL: not JSON, or more than 16 deep */
static const char *js_skip(const char *p, int depth)
{
	p = js_ws(p); if (depth > 16) return NULL;
	if (*p == '"') { for (p++; *p != '"'; p++) { if ((unsigned char)*p < 0x20) return NULL; if (*p == '\\' && !*++p) return NULL; } return p + 1; }
	if (*p == '{' || *p == '[') {
		char o = *p, c = o == '{' ? '}' : ']'; p = js_ws(p + 1); if (*p == c) return p + 1;
		for (;;) {
			if (o == '{') { p = js_ws(p); if (*p != '"' || !(p = js_skip(p, depth + 1))) return NULL; p = js_ws(p); if (*p++ != ':') return NULL; }
			if (!(p = js_skip(p, depth + 1))) return NULL;
			p = js_ws(p); if (*p == c) return p + 1; if (*p++ != ',') return NULL;
		}
	}
	const char *a = p; while ((*p >= '0' && *p <= '9') || (*p >= 'a' && *p <= 'z') || *p == '-' || *p == '+' || *p == '.' || *p == 'E') p++;
	return p > a ? p : NULL;
}
/* the whole text one object, nothing after it */
static int js_ok(const char *j) { j = js_ws(j); if (*j != '{') return 0; const char *e = js_skip(j, 0); return e && !*js_ws(e); }
/* member KEY of the object at j (js_ok): a string's text, or a number's (num); 1: found, 0: not there, -1: there twice, of another kind or too long */
static int js_get(const char *j, const char *key, int num, char *o, size_t on)
{
	int got = 0; o[0] = 0; const char *p = js_ws(j) + 1;
	for (p = js_ws(p); *p == '"'; p = js_ws(p + 1)) {
		char k[64]; const char *c = p; int r = jstr_read(&c, k, sizeof k); if (r && !(c = js_skip(p, 0))) return -1;
		c = js_ws(c); if (*c != ':') return -1;
		c = js_ws(c + 1); const char *e = js_skip(c, 0); if (!e) return -1;
		if (!r && !strcmp(k, key)) {
			if (got) { explicit_bzero(o, on); return -1; }
			if (*c == '"' && !num) { if (jstr_read(&c, o, on)) { explicit_bzero(o, on); return -1; } }
			else if (num && *c >= '0' && *c <= '9' && (size_t)(e - c) < on) { memcpy(o, c, (size_t)(e - c)); o[e - c] = 0; }
			else return -1;
			got = 1;
		}
		p = js_ws(e); if (*p != ',') break;
	}
	return got;
}

/* ---------------------------------------------------------------- a browser's request */
typedef struct { char path[64], query[MAXREQ + 1], cookie[MAXREQ + 1]; int get, host, origin, nav; } breq;
/* b (n bytes, a zero after them) read into o: 1 whole, 0 not all here yet, -1 not a request */
static int breq_read(const char *b, size_t n, breq *o)
{
	memset(o, 0, sizeof *o); o->nav = 1; if (memchr(b, 0, n)) return -1;
	const char *end = strstr(b, "\r\n\r\n"); if (!end) return n >= MAXREQ ? -1 : 0;
	const char *l = strstr(b, "\r\n"), *a = strchr(b, ' '); if (!a || a >= l) return -1;
	const char *t = a + 1, *z = memchr(t, ' ', (size_t)(l - t)); if (!z || *t != '/' || (l - z != 9) || memcmp(z, " HTTP/1.", 8) || (z[8] != '0' && z[8] != '1')) return -1;
	for (const char *c = t; c < z; c++) if ((unsigned char)*c <= 0x20 || (unsigned char)*c >= 0x7f || *c == '#') return -1;
	o->get = a - b == 3 && !memcmp(b, "GET", 3);
	const char *q = memchr(t, '?', (size_t)(z - t)); size_t pl = (size_t)((q ? q : z) - t);
	if (pl < sizeof o->path) memcpy(o->path, t, pl); else memcpy(o->path, "/?", 2);   /* (longer than any path here: none of them) */
	if (q) memcpy(o->query, q + 1, (size_t)(z - q - 1));
	size_t ck = 0;
	for (const char *h = l + 2; h < end + 2; ) {
		const char *e = strstr(h, "\r\n"), *c = memchr(h, ':', (size_t)(e - h)); if (!c || c == h) return -1;
		for (const char *x = h; x < c; x++) if ((unsigned char)*x <= 0x20 || (unsigned char)*x >= 0x7f) return -1;   /* (a folded line, a space before the colon) */
		const char *v = c + 1, *ve = e; while (v < ve && (*v == ' ' || *v == '\t')) v++;
		while (ve > v && (ve[-1] == ' ' || ve[-1] == '\t')) ve--;
		size_t hl = (size_t)(c - h), vl = (size_t)(ve - v);
#define HN(s) (hl == sizeof s - 1 && !strncasecmp(h, s, hl))
#define HV(s) (vl == sizeof s - 1 && !memcmp(v, s, vl))
		if (HN("host")) o->host = o->host ? -1 : S && vl == strlen(S->host) && !memcmp(v, S->host, vl) ? 1 : -1;
		else if (HN("origin")) o->origin = 1;
		else if (HN("sec-fetch-mode")) { if (!HV("navigate")) o->nav = 0; }
		else if (HN("cookie") && ck + vl + 2 < sizeof o->cookie) { if (ck) o->cookie[ck++] = ';'; memcpy(o->cookie + ck, v, vl); ck += vl; o->cookie[ck] = 0; }
#undef HN
#undef HV
		h = e + 2;
	}
	return 1;
}
/* one part of a query, %XX and + read, n characters at s; -1: not one, or longer than o */
static int q_dec(const char *s, size_t n, char *o, size_t on)
{
	size_t k = 0; for (size_t i = 0; i < n; i++) {
		int c = (unsigned char)s[i]; if (c == '+') c = ' ';
		else if (c == '%') { if (i + 2 >= n || !isxdigit((unsigned char)s[i + 1]) || !isxdigit((unsigned char)s[i + 2])) return -1; char h[3] = { s[i + 1], s[i + 2], 0 }; c = (int)strtol(h, NULL, 16); i += 2; }
		if (!c || k + 1 >= on) return -1;
		o[k++] = (char)c; }
	o[k] = 0; return 0;
}
/* KEY in a query: how many times it is there (the first one's value in o), -1: not readable */
static int q_get(const char *q, const char *key, char *o, size_t on)
{
	int got = 0; o[0] = 0;
	while (*q) {
		size_t l = strcspn(q, "&"), kl = strcspn(q, "=&"); char k[40];
		if (!q_dec(q, kl, k, sizeof k) && !strcmp(k, key)) { if (!got++) { if (kl >= l) o[0] = 0; else if (q_dec(q + kl + 1, l - kl - 1, o, on)) return -1; } }
		q += l; if (*q) q++;
	}
	return got;
}
/* this sign-in's cookie is among those sent (another program's page on 127.0.0.1 may have put one of the same name beside it) */
static int ck_has(const char *c, const char *want)
{
	int ok = 0; size_t nl = sizeof COOKIE - 1;
	while (*c) { while (*c == ' ' || *c == ';') c++; size_t l = strcspn(c, ";"); if (l > nl + 1 && l - nl - 1 < 100 && !strncmp(c, COOKIE "=", nl + 1)) { char v[101]; memcpy(v, c + nl + 1, l - nl - 1); v[l - nl - 1] = 0; ok |= same(v, want); } c += l; }
	return ok;
}
/* what a request is: BEGIN_ (a cookie, and on to /go), GO (on to the service), SPOILED (somebody else has come first), CODE (the answer; in code), NO, SERR (the
   service's error), WRONG, NONE. *mine: which of the cookies given it came with (-1: none) */
enum { NONE, BEGIN_, GO, SPOILED, CODE, NO, SERR, WRONG };
static int judge(const breq *r, int *mine, char *code, size_t cn)
{
	char v[MAXREQ + 1]; code[0] = 0; *mine = -1;
	if (!strncmp(r->path, "/begin/", 7)) {
		char n[64]; snprintf(n, sizeof n, "%s", r->path + 7); size_t l = strlen(n); int go = l > 3 && !strcmp(n + l - 3, "/go"); if (go) n[l - 3] = 0;
		if (!r->get || r->host != 1 || r->origin || !r->nav || *r->query || !same(n, BEGIN)) return WRONG;
		for (int i = 0; i < given; i++) if (ck_has(r->cookie, GIVEN[i])) *mine = i;
		if (bound && (*mine < 0 || !same(GIVEN[*mine], CK))) return SPOILED;   /* (the same browser gone back: on again) */
		if (go) return *mine < 0 ? WRONG : GO;
		return *mine < 0 && given >= NGIVEN ? SPOILED : BEGIN_;
	}
	if (strncmp(r->path, "/signin/", 8)) return NONE;
	if (!r->get || r->host != 1 || r->origin || !r->nav || strcmp(r->path + 8, S->id) || !bound) return WRONG;
	/* (state decides: cookies are not kept apart by port, so the cookie never counts alone) */
	if (q_get(r->query, "state", v, sizeof v) != 1 || !same(v, STATE) || !ck_has(r->cookie, CK)) return WRONG;
	int e = q_get(r->query, "error", v, sizeof v), c = q_get(r->query, "code", code, cn);
	if (e == 1 && !c) return !strcmp(v, "access_denied") ? NO : SERR;
	if (e || c != 1 || !printable(code, MAXCODE)) { explicit_bzero(code, cn); return WRONG; }
	if (S->iss && (q_get(r->query, "iss", v, sizeof v) != 1 || strcmp(v, S->iss))) { explicit_bzero(code, cn); return WRONG; }
	return CODE;
}

/* ---------------------------------------------------------------- the pages: no script, nothing of what was sent */
/* what the pages say, in the desktop's nine languages (the keeper's sixth line; rudolfd-oauth.inc OAUTH_LANG's order) */
static const char *const LANGS[] = { "en", "es", "pt", "fr", "de", "ru", "zh", "ja", "ko", NULL }; static int LANG;
enum { T_DONE, T_CODE, T_NO, T_SERR, T_SPOILED, T_SPOILED2, T_WRONG, T_WRONG2, T_NONE, T_NONE2, T_GO, T_GO2, T_N };
static const char *const TX[9][T_N] = {
	{ "You can go back to Rudolf OS",
	  "It has the answer, and asks you there whether this is your account. This page can be closed.",
	  "You said no, so nothing was connected. This page can be closed.",
	  "The service did not allow the sign-in, so nothing was connected. This page can be closed.",
	  "This sign-in was opened somewhere else first",
	  "To be safe it was stopped. Go back to Rudolf OS and begin it again.",
	  "This is not the sign-in Rudolf OS is waiting for",
	  "Go back to Rudolf OS and begin it there.",
	  "Nothing here",
	  "Rudolf OS waits here for a sign-in's answer.",
	  "One moment",
	  "The service's own sign-in page opens." },
	{ "Ya puedes volver a Rudolf OS",
	  "Ya tiene la respuesta y allí te pregunta si esta es tu cuenta. Puedes cerrar esta página.",
	  "Dijiste que no, así que no se conectó nada. Puedes cerrar esta página.",
	  "El servicio no permitió el inicio de sesión, así que no se conectó nada. Puedes cerrar esta página.",
	  "Este inicio de sesión se abrió antes en otro lugar",
	  "Por seguridad se detuvo. Vuelve a Rudolf OS y empieza de nuevo.",
	  "Este no es el inicio de sesión que Rudolf OS espera",
	  "Vuelve a Rudolf OS y empieza allí.",
	  "Aquí no hay nada",
	  "Rudolf OS espera aquí la respuesta de un inicio de sesión.",
	  "Un momento",
	  "Se abre la página de inicio de sesión del servicio." },
	{ "Você já pode voltar ao Rudolf OS",
	  "Ele já tem a resposta e pergunta lá se esta é a sua conta. Você pode fechar esta página.",
	  "Você disse não, então nada foi conectado. Você pode fechar esta página.",
	  "O serviço não permitiu a entrada, então nada foi conectado. Você pode fechar esta página.",
	  "Esta entrada foi aberta antes em outro lugar",
	  "Por segurança, ela foi interrompida. Volte ao Rudolf OS e comece de novo.",
	  "Esta não é a entrada que o Rudolf OS está esperando",
	  "Volte ao Rudolf OS e comece por lá.",
	  "Nada aqui",
	  "O Rudolf OS espera aqui a resposta de uma entrada.",
	  "Um momento",
	  "A página de entrada do serviço está abrindo." },
	{ "Vous pouvez revenir à Rudolf OS",
	  "Il a reçu la réponse et vous y demande si ce compte est le vôtre. Vous pouvez fermer cette page.",
	  "Vous avez refusé : rien n'a été connecté. Vous pouvez fermer cette page.",
	  "Le service n'a pas autorisé la connexion : rien n'a été connecté. Vous pouvez fermer cette page.",
	  "Cette connexion a d'abord été ouverte ailleurs",
	  "Par sécurité, elle a été arrêtée. Revenez à Rudolf OS et recommencez.",
	  "Ce n'est pas la connexion que Rudolf OS attend",
	  "Revenez à Rudolf OS et commencez-la là-bas.",
	  "Rien ici",
	  "Rudolf OS attend ici la réponse d'une connexion.",
	  "Un instant",
	  "La page de connexion du service s'ouvre." },
	{ "Sie können zu Rudolf OS zurückkehren",
	  "Die Antwort ist da, und Sie werden dort gefragt, ob dies Ihr Konto ist. Diese Seite können Sie schließen.",
	  "Sie haben abgelehnt, deshalb wurde nichts verbunden. Diese Seite können Sie schließen.",
	  "Der Dienst hat die Anmeldung nicht zugelassen, deshalb wurde nichts verbunden. Diese Seite können Sie schließen.",
	  "Diese Anmeldung wurde zuerst woanders geöffnet",
	  "Zur Sicherheit wurde sie beendet. Kehren Sie zu Rudolf OS zurück und beginnen Sie neu.",
	  "Dies ist nicht die Anmeldung, auf die Rudolf OS wartet",
	  "Kehren Sie zu Rudolf OS zurück und beginnen Sie dort.",
	  "Hier ist nichts",
	  "Rudolf OS wartet hier auf die Antwort einer Anmeldung.",
	  "Einen Moment",
	  "Die Anmeldeseite des Dienstes wird geöffnet." },
	{ "Можно вернуться в Rudolf OS",
	  "Ответ получен, и там вас спросят, ваша ли это учётная запись. Эту страницу можно закрыть.",
	  "Вы отказались, поэтому ничего не подключено. Эту страницу можно закрыть.",
	  "Служба не разрешила вход, поэтому ничего не подключено. Эту страницу можно закрыть.",
	  "Этот вход уже был открыт в другом месте",
	  "Для безопасности он остановлен. Вернитесь в Rudolf OS и начните заново.",
	  "Это не тот вход, которого ждёт Rudolf OS",
	  "Вернитесь в Rudolf OS и начните вход там.",
	  "Здесь ничего нет",
	  "Здесь Rudolf OS ждёт ответа на вход.",
	  "Одну минуту",
	  "Открывается страница входа самой службы." },
	{ "你可以返回 Rudolf OS 了",
	  "它已收到答复，并会在那里询问这是否是你的账户。可以关闭此页面。",
	  "你选择了拒绝，因此没有连接任何内容。可以关闭此页面。",
	  "该服务不允许此次登录，因此没有连接任何内容。可以关闭此页面。",
	  "此登录已先在其他地方打开",
	  "为安全起见，已将其停止。请返回 Rudolf OS 重新开始。",
	  "这不是 Rudolf OS 正在等待的登录",
	  "请返回 Rudolf OS，从那里开始。",
	  "这里没有内容",
	  "Rudolf OS 在这里等待登录的答复。",
	  "请稍候",
	  "正在打开该服务的登录页面。" },
	{ "Rudolf OS に戻れます",
	  "応答を受け取りました。これが自分のアカウントかどうかを Rudolf OS が確認します。このページは閉じてかまいません。",
	  "許可しなかったため、何も接続していません。このページは閉じてかまいません。",
	  "サービスがサインインを許可しなかったため、何も接続していません。このページは閉じてかまいません。",
	  "このサインインは先に別の場所で開かれました",
	  "安全のため停止しました。Rudolf OS に戻ってやり直してください。",
	  "Rudolf OS が待っているサインインではありません",
	  "Rudolf OS に戻り、そこから始めてください。",
	  "ここには何もありません",
	  "Rudolf OS はここでサインインの応答を待っています。",
	  "少々お待ちください",
	  "サービスのサインインページを開いています。" },
	{ "Rudolf OS로 돌아가도 됩니다",
	  "응답을 받았으며, 내 계정이 맞는지 Rudolf OS에서 묻습니다. 이 페이지는 닫아도 됩니다.",
	  "거부했으므로 아무것도 연결되지 않았습니다. 이 페이지는 닫아도 됩니다.",
	  "서비스가 로그인을 허용하지 않아 아무것도 연결되지 않았습니다. 이 페이지는 닫아도 됩니다.",
	  "이 로그인은 다른 곳에서 먼저 열렸습니다",
	  "안전을 위해 중지했습니다. Rudolf OS로 돌아가 다시 시작하세요.",
	  "Rudolf OS가 기다리는 로그인이 아닙니다",
	  "Rudolf OS로 돌아가 거기에서 시작하세요.",
	  "여기에는 아무것도 없습니다",
	  "Rudolf OS가 여기에서 로그인 응답을 기다립니다.",
	  "잠시만 기다려 주세요",
	  "서비스의 로그인 페이지가 열립니다." },
};
static void answer(int fd, int st, const char *head, int title, int text)
{
	char b[8192], p[1800]; int pl = snprintf(p, sizeof p, "<!DOCTYPE html><html lang=\"%s\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><title>Rudolf OS</title>"
		"<style>body{font:16px system-ui,sans-serif;margin:15vh auto;max-width:32em;padding:0 1.5em;color:#1b1b1b;background:#fff}h1{font-size:1.4em}@media(prefers-color-scheme:dark){body{color:#eee;background:#1b1b1b}}</style></head>"
		"<body><h1>%s</h1><p>%s</p></body></html>", LANGS[LANG], TX[LANG][title], TX[LANG][text]);
	int n = snprintf(b, sizeof b, "HTTP/1.1 %d %s\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: %d\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\n"
		"Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n%s\r\n%s",
		st, st == 200 ? "OK" : st == 302 ? "Found" : st == 404 ? "Not Found" : "Bad Request", pl, head ? head : "", p);
	if (n > 0 && n < (int)sizeof b && send(fd, b, (size_t)n, MSG_NOSIGNAL | MSG_DONTWAIT) < 0) {}
	explicit_bzero(b, sizeof b); shutdown(fd, SHUT_WR);
}
static void redirect_uri(char *o, size_t n) { snprintf(o, n, "http://%s/signin/%s", S->host, S->id); }
/* the service's own address, with this sign-in's state, challenge and permissions */
static void auth_url(buf *u)
{
	char ch[44], ru[80]; challenge(VERIFIER, ch); redirect_uri(ru, sizeof ru);
	buf q = { 0 }; add_kv(&q, "client_id", CLIENT); add_kv(&q, "response_type", "code"); add_kv(&q, "redirect_uri", ru); add_kv(&q, "scope", MAIL ? S->mail : S->files);
	add_kv(&q, "state", STATE); add_kv(&q, "code_challenge", ch); add_kv(&q, "code_challenge_method", "S256"); if (strcmp(S->id, "dropbox")) add_kv(&q, "nonce", NONCE);
	add(u, S->auth); add(u, "?"); add(u, q.b); add(u, S->extra); wipe(&q);
}

/* ---------------------------------------------------------------- the keeper */
static void tell(const char *s, size_t n) { if (rr_send(CTL_FD, s, n, NULL, 0)) exit(1); }
static void tell_why(const char *w) { char b[40]; int n = snprintf(b, sizeof b, "E%s", w); tell(b, (size_t)n); }
/* the keeper's next word (at most secs seconds): its first letter, 0 when there is none; the second in *two */
static int hear(int secs, char *two)
{
	struct pollfd p = { CTL_FD, POLLIN, 0 }; int k; do k = poll(&p, 1, secs * 1000); while (k < 0 && errno == EINTR && !quitting);
	char b[8]; int fd, nf; if (k < 1) return 0;
	ssize_t n = rr_recv(CTL_FD, b, sizeof b, &fd, &nf, 0); if (n < 1) return 0;
	if (two) *two = n > 1 ? b[1] : 0;
	return b[0];
}

/* ---------------------------------------------------------------- the service asked */
/* POST (a form, or nothing: body NULL) to URL; bearer: the access token in its header. The status (0: not reached), the answer, one JSON object ({} when it is empty), in *j (j NULL: not looked at) */
static long ask(const char *url, const buf *body, const char *bearer, char **j)
{
	struct curl_slist *hd = NULL; char *ah = NULL;
	hd = C.sl_append(hd, "Accept: application/json"); hd = C.sl_append(hd, "Expect:");
	if (!body) hd = C.sl_append(hd, "Content-Type:");   /* (Dropbox: a request with nothing in it has no kind) */
	if (bearer) { size_t l = strlen(bearer) + 40; if (!(ah = malloc(l))) die("out of memory"); snprintf(ah, l, "Authorization: Bearer %s", bearer); hd = C.sl_append(hd, ah); explicit_bzero(ah, l); free(ah); }
	mem m = { NULL, 0, 0, MAXANSWER, 0 }; hreq q = { "POST", url, NULL, NULL, NULL, hd, body ? body->b : "", body ? body->n : 0, NULL, &m, NULL, 40 };
	long st = http(&q); C.sl_free(hd);
	if (!j) { if (m.b) { explicit_bzero(m.b, m.n); free(m.b); } return NETCODE && !m.over ? (st > 0 ? -1 : 0) : st; }
	*j = NULL;
	if (m.b && (m.over || memchr(m.b, 0, m.n) || !js_ok(m.b))) { explicit_bzero(m.b, m.n); free(m.b); m.b = NULL; if (st == 200) st = -1; }
	if (st == 200 && !m.b) m.b = strdup("{}");
	*j = m.b; return NETCODE ? (st > 0 ? -1 : 0) : st;
}
static void jfree(char *j) { if (j) { explicit_bzero(j, strlen(j)); free(j); } }
/* a refusal's word: the service's "error" */
static const char *refusal(long st, const char *j)
{
	char e[80]; if (!st) return net_why();
	if (st < 0) return "proto";
	if (st == 429 || st >= 500) return "busy";
	if (!j || js_get(j, "error", 0, e, sizeof e) != 1) return "service";
	if (!strcmp(e, "invalid_grant") || !strcmp(e, "interaction_required") || !strcmp(e, "consent_required") || !strcmp(e, "login_required")) return "again";
	if (!strcmp(e, "invalid_client") || !strcmp(e, "unauthorized_client")) return "client";
	return "service";
}
/* every permission of NEED (its last part, whatever the case: Microsoft answers with or without the address before it) is in GOT */
static int scopes_ok(const char *need, const char *got)
{
	while (*need) {
		size_t l = strcspn(need, " "); int ok = 0;
		for (const char *g = got; *g && !ok; ) { size_t gl = strcspn(g, " "); ok = (gl == l && !strncasecmp(g, need, l)) || (gl > l && g[gl - l - 1] == '/' && need[0] != 'h' && !strncasecmp(g + gl - l, need, l)); g += gl; while (*g == ' ') g++; }
		if (!ok) return 0;
		need += l; while (*need == ' ') need++;
	}
	return 1;
}
/* whose account: the id_token of Google and Microsoft. It came straight from the token address over TLS, so its signature is not looked at (OpenID Connect Core, 3.1.3.7, 6) */
static int id_read(const char *t, time_t now)
{
	const char *a = strchr(t, '.'), *b = a ? strchr(a + 1, '.') : NULL; if (!b || strchr(b + 1, '.')) return -1;
	static char p[MAXANSWER]; long n = b64u_dec(a + 1, (size_t)(b - a - 1), p, sizeof p - 1); if (n < 2) return -1;
	p[n] = 0; if (memchr(p, 0, (size_t)n) || !js_ok(p)) return -1;
	char iss[200], v[300], tid[80]; int g = !strcmp(S->id, "google");
	if (js_get(p, "iss", 0, iss, sizeof iss) != 1 || js_get(p, "aud", 0, v, sizeof v) != 1 || strcmp(v, CLIENT)) return -1;
	if (g) { if (strcmp(iss, "https://accounts.google.com") && strcmp(iss, "accounts.google.com")) return -1; }
	else {   /* (asked at /common, so the issuer is the person's own directory: it has to be the one the token names) */
		if (js_get(p, "tid", 0, tid, sizeof tid) != 1 || strlen(tid) != 36 || strspn(tid, "0123456789abcdefABCDEF-") != 36) return -1;
		snprintf(v, sizeof v, "https://login.microsoftonline.com/%s/v2.0", tid); if (strcmp(iss, v)) return -1; }
	if (js_get(p, "exp", 1, v, sizeof v) != 1 || strlen(v) > 12 || strtoll(v, NULL, 10) + 300 < (long long)now) return -1;
	if (js_get(p, "nonce", 0, v, sizeof v) != 1 || !same(v, NONCE)) return -1;
	if (js_get(p, "sub", 0, SUB, sizeof SUB) != 1 || !printable(SUB, 255)) return -1;
	if (js_get(p, "email", 0, NAME_, sizeof NAME_) != 1 && (g || js_get(p, "preferred_username", 0, NAME_, sizeof NAME_) != 1)) return -1;
	return name_fine(NAME_, 254) ? 0 : -1;
}
static int dbx_who(void)
{
	char *j; long st = ask(DBX_WHO, NULL, ACCESS, &j); int ok = st == 200 && js_get(j, "account_id", 0, SUB, sizeof SUB) == 1 && printable(SUB, 255) && js_get(j, "email", 0, NAME_, sizeof NAME_) == 1 && name_fine(NAME_, 254);
	jfree(j); return ok ? 0 : -1;
}
/* the tokens of an answer, into ACCESS and LIFE; the renewal token into r (empty: none was sent). 0 or -1 */
static int tokens(const char *j, char *r, size_t rn)
{
	char t[40]; int e;
	if (js_get(j, "access_token", 0, ACCESS, sizeof ACCESS) != 1 || !printable(ACCESS, MAXTOK)) return -1;
	if (js_get(j, "token_type", 0, t, sizeof t) != 1 || strcasecmp(t, "bearer")) return -1;
	e = js_get(j, "expires_in", 1, t, sizeof t); LIFE = e == 1 && strlen(t) < 9 ? atol(t) : 3600; if (e < 0 || LIFE < 1) return -1;
	if (LIFE > 86400) LIFE = 86400;
	e = js_get(j, "refresh_token", 0, r, rn); return e < 0 || (e && !printable(r, MAXTOK)) ? -1 : 0;
}
static const char *exchange(const char *code)
{
	char ru[80], sc[2048]; redirect_uri(ru, sizeof ru); buf b = { 0 };
	add_kv(&b, "grant_type", "authorization_code"); add_kv(&b, "code", code); add_kv(&b, "redirect_uri", ru); add_kv(&b, "client_id", CLIENT); add_kv(&b, "code_verifier", VERIFIER);
	if (S->secret && *SECRET) add_kv(&b, "client_secret", SECRET);
	char *j; long st = ask(S->token, &b, NULL, &j); wipe(&b);
	if (st != 200) { const char *w = refusal(st, j); jfree(j); return !strcmp(w, "again") ? "service" : w; }
	const char *w = NULL; if (tokens(j, REFRESH, sizeof REFRESH)) w = "proto";
	else if (js_get(j, "scope", 0, sc, sizeof sc) != 1 || !scopes_ok(MAIL ? S->need_mail : S->need_files, sc)) w = "partial";   /* (a person may leave some out at Google) */
	else if (!*REFRESH) w = "norenew";
	else if (!strcmp(S->id, "dropbox")) { if (dbx_who()) w = "who"; }
	else { static char it[MAXANSWER]; if (js_get(j, "id_token", 0, it, sizeof it) != 1 || id_read(it, time(NULL))) w = "who"; explicit_bzero(it, sizeof it); }
	jfree(j); return w;
}
/* a new access token. NULL, or why not; a new renewal token in nr */
static const char *renew(char *nr, size_t nn)
{
	buf b = { 0 }; nr[0] = 0; add_kv(&b, "grant_type", "refresh_token"); add_kv(&b, "refresh_token", REFRESH); add_kv(&b, "client_id", CLIENT);
	if (S->secret && *SECRET) add_kv(&b, "client_secret", SECRET);
	if (!strcmp(S->id, "microsoft")) add_kv(&b, "scope", MAIL ? S->mail : S->files);
	char *j; long st = ask(S->token, &b, NULL, &j); wipe(&b);
	const char *w = st != 200 ? refusal(st, j) : tokens(j, nr, nn) ? "proto" : NULL; jfree(j); return w;
}
/* given back to the service: NULL, or why not */
static const char *give_back(void)
{
	char *j; long st;
	if (!S->revoke) return "noaddress";
	if (!strcmp(S->id, "dropbox")) {   /* (it takes the access token, and ends the renewal token with it) */
		static char nr[MAXTOK + 1]; if (!*ACCESS) { const char *w = renew(nr, sizeof nr); explicit_bzero(nr, sizeof nr); if (w) return !strcmp(w, "again") ? NULL : w; }
		st = ask(S->revoke, NULL, ACCESS, NULL); return st == 200 || st == 401 ? NULL : refusal(st, NULL);
	}
	buf b = { 0 }; add_kv(&b, "token", *REFRESH ? REFRESH : ACCESS); st = ask(S->revoke, &b, NULL, &j); wipe(&b);
	char e[80]; int gone = st == 400 && j && js_get(j, "error", 0, e, sizeof e) == 1 && !strcmp(e, "invalid_token");
	const char *w = st == 200 || gone ? NULL : refusal(st, j); jfree(j); return w;
}

/* ---------------------------------------------------------------- the wait for the answer */
typedef struct { int fd, closing; size_t n; time_t until; char b[MAXREQ + 1]; } conn;
static conn CN[NCONN];
static void drop(conn *c) { if (c->fd >= 0) close(c->fd); explicit_bzero(c->b, c->n); c->fd = -1; c->n = 0; c->closing = 0; }
static time_t tick(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec; }
/* NULL: the code is in code; else why the sign-in ends */
static const char *wait_answer(char *code, size_t cn)
{
	const char *why = NULL; int wrong = 0, end = 0, mine; given = bound = 0; for (int i = 0; i < NCONN; i++) CN[i].fd = -1;
	while (!end) {
		struct pollfd p[NCONN + 2]; p[0] = (struct pollfd){ LSN_FD, POLLIN, 0 }; p[1] = (struct pollfd){ CTL_FD, POLLIN, 0 };
		for (int i = 0; i < NCONN; i++) p[i + 2] = (struct pollfd){ CN[i].fd, POLLIN, 0 };
		if (poll(p, NCONN + 2, 1000) < 0 && errno != EINTR) return "proto";
		if (quitting || p[1].revents) return "stopped";   /* (the keeper: cancelled, timed out, or gone; it has nothing else to say now) */
		time_t now = tick();
		for (int i = 0; i < NCONN && !end; i++) {
			conn *c = &CN[i]; if (c->fd < 0) continue;
			if (now > c->until) { drop(c); continue; }
			if (!p[i + 2].revents) continue;
			if (c->closing) { char t[512]; if (recv(c->fd, t, sizeof t, MSG_DONTWAIT) <= 0) drop(c); continue; }
			ssize_t r = recv(c->fd, c->b + c->n, MAXREQ - c->n, MSG_DONTWAIT); if (r <= 0) { if (r < 0 && (errno == EAGAIN || errno == EINTR)) continue; drop(c); continue; }
			c->n += (size_t)r; c->b[c->n] = 0;
			static breq q; int k = breq_read(c->b, c->n, &q); if (!k) continue;
			int v = k < 0 ? NONE : judge(&q, &mine, code, cn); explicit_bzero(&q, sizeof q); explicit_bzero(c->b, c->n); c->n = 0;
			if (v == BEGIN_ || v == GO) {
				if (mine < 0) { mine = given++; hex_random(GIVEN[mine], 32); }
				buf h = { 0 }; add(&h, "Set-Cookie: " COOKIE "="); add(&h, GIVEN[mine]);
				if (v == GO) { if (!bound) memcpy(CK, GIVEN[mine], sizeof CK); bound = 1; add(&h, "; Path=/signin; HttpOnly; SameSite=Lax\r\nLocation: "); buf u = { 0 }; auth_url(&u); add(&h, u.b); wipe(&u); }
				else { add(&h, "; Path=/begin/"); add(&h, BEGIN); add(&h, "; HttpOnly; SameSite=Lax\r\nLocation: /begin/"); add(&h, BEGIN); add(&h, "/go"); }
				add(&h, "\r\n"); answer(c->fd, 302, h.b, T_GO, T_GO2); wipe(&h);
			}
			else if (v == CODE) { answer(c->fd, 200, NULL, T_DONE, T_CODE); end = 1; }
			else if (v == NO) { answer(c->fd, 200, NULL, T_DONE, T_NO); why = "no"; end = 1; }
			else if (v == SERR) { answer(c->fd, 200, NULL, T_DONE, T_SERR); why = "service"; end = 1; }
			else if (v == SPOILED) { answer(c->fd, 400, NULL, T_SPOILED, T_SPOILED2); why = "spoiled"; end = 1; }
			else if (v == WRONG) { answer(c->fd, 400, NULL, T_WRONG, T_WRONG2); if (++wrong >= MAXWRONG) { why = "wrong"; end = 1; } }
			else answer(c->fd, 404, NULL, T_NONE, T_NONE2);
			c->closing = 1; c->until = now + 2;
		}
		if (!end && (p[0].revents & POLLIN)) {
			int f = accept4(LSN_FD, NULL, NULL, SOCK_CLOEXEC | SOCK_NONBLOCK); if (f < 0) continue;
			int at = -1; for (int i = 0; i < NCONN; i++) if (CN[i].fd < 0) at = i;
			if (at < 0) { at = 0; for (int i = 1; i < NCONN; i++) if (CN[i].until < CN[at].until) at = i; drop(&CN[at]); }   /* (all taken: the oldest makes room) */
			CN[at].fd = f; CN[at].n = 0; CN[at].closing = 0; CN[at].until = now + 5;
		}
	}
	close(LSN_FD);   /* (a second answer finds nobody) */
	for (int i = 0; i < NCONN; i++) if (CN[i].fd >= 0) { if (CN[i].closing) { struct pollfd p = { CN[i].fd, POLLIN, 0 }; char t[64]; if (poll(&p, 1, 500) > 0 && recv(CN[i].fd, t, sizeof t, MSG_DONTWAIT) < 0) {} } drop(&CN[i]); }
	return why;
}

static int do_signin(void)
{
	hex_random(STATE, 32); hex_random(VERIFIER, 32); hex_random(NONCE, 32);
	static char code[MAXCODE + 2]; char two = 0; const char *w = wait_answer(code, sizeof code);
	if (w && !strcmp(w, "stopped")) return 0;
	if (!w) w = exchange(code);
	explicit_bzero(code, sizeof code); explicit_bzero(VERIFIER, sizeof VERIFIER); explicit_bzero(STATE, sizeof STATE); explicit_bzero(CK, sizeof CK); explicit_bzero(GIVEN, sizeof GIVEN);
	int have = *REFRESH || *ACCESS;
	if (w) { tell_why(w); if (!have) return 0; }
	else { char b[600]; int n = snprintf(b, sizeof b, "N%s\n%s", NAME_, SUB); tell(b, (size_t)n); }
	int k = hear(660, &two);
	if (!w && k == 'K') {
		static char b[MAXTOK + 2]; int n = snprintf(b, sizeof b, "R%s", REFRESH); tell(b, (size_t)n); explicit_bzero(b, sizeof b);
		k = hear(120, &two); if (k == 'D') return 0;
	}
	if (k == 'X' && two == '1' && have) { w = give_back(); if (w) tell_why(w); else tell("G", 1); }
	return 0;
}
static int do_renew(void)
{
	static char nr[MAXTOK + 1], b[2 * MAXTOK + 40]; const char *w = renew(nr, sizeof nr); if (w) { tell_why(w); return 0; }
	int n = snprintf(b, sizeof b, "A%ld\n%s%s%s", LIFE, ACCESS, *nr ? "\n" : "", nr); tell(b, (size_t)n); explicit_bzero(b, sizeof b); explicit_bzero(nr, sizeof nr); return 0;
}
static int do_confine_test(void)
{
#define TRY(what, expr) do { errno = 0; long v_ = (long)(expr); printf("%s: %s\n", what, v_ < 0 ? strerror(errno) : "ALLOWED"); } while (0)
	TRY("open /etc/passwd", open("/etc/passwd", O_RDONLY)); TRY("open /home", open("/home", O_RDONLY | O_DIRECTORY)); TRY("open /etc/hosts", open("/etc/hosts", O_RDONLY));
	TRY("open /usr/share/rudolf/oauth-clients", open("/usr/share/rudolf/oauth-clients", O_RDONLY));
	TRY("make a file in /tmp", open("/tmp/oauth-try", O_RDWR | O_CREAT, 0600)); TRY("open /proc/self/environ", open("/proc/self/environ", O_RDONLY));
	TRY("unix socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("raw socket", socket(AF_INET, SOCK_RAW, IPPROTO_ICMP));
	struct sockaddr_in a = { 0 }; a.sin_family = AF_INET; a.sin_addr.s_addr = htonl(INADDR_LOOPBACK); int s;
	a.sin_port = htons(80); s = socket(AF_INET, SOCK_STREAM, 0); TRY("connect to port 80", connect(s, (struct sockaddr *)&a, sizeof a)); close(s);
	a.sin_port = htons(8080); s = socket(AF_INET, SOCK_STREAM, 0); TRY("connect to rudolfd", connect(s, (struct sockaddr *)&a, sizeof a)); close(s);
	a.sin_port = htons(8999); s = socket(AF_INET, SOCK_STREAM, 0); TRY("open a port", bind(s, (struct sockaddr *)&a, sizeof a)); close(s);
	TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("exec", execve("/bin/true", (char *[]){ "true", NULL }, NULL)); TRY("signal init", kill(1, 0));
	TRY("executable memory", mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) == MAP_FAILED ? -1 : 0); TRY("ptrace", syscall(SYS_ptrace, 0, 0, 0, 0));
	fflush(stdout); return 0;
}
static void on_term(int s) { (void)s; quitting = 1; }

int main(int argc, char **argv)
{
	const char *cmd = argc == 2 ? argv[1] : ""; int si = !strcmp(cmd, "signin"), rn = !strcmp(cmd, "renew"), rv = !strcmp(cmd, "revoke"), ct = !strcmp(cmd, "confine-test");
	if (!si && !rn && !rv && !ct) { fprintf(stderr, "usage: rudolf-oauth signin | renew | revoke | confine-test (its keeper starts it)\n"); return 2; }
	umask(077); signal(SIGPIPE, SIG_IGN); setlocale(LC_CTYPE, "C.UTF-8"); struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = on_term; sigaction(SIGTERM, &sa, NULL);
	/* what is loaded on demand, loaded now: nothing can be opened after confine() */
	if (!dlopen("libgcc_s.so.1", RTLD_NOW | RTLD_GLOBAL)) {}
	if (!curl_up()) die("libcurl could not be loaded");
	{ struct addrinfo hi = { 0 }, *ai = NULL; hi.ai_socktype = SOCK_STREAM; if (!getaddrinfo("localhost", "443", &hi, &ai)) freeaddrinfo(ai); }
	if (ct) { printf("uid %u groups %d landlock %d\n", getuid(), getgroups(0, NULL), cf_landlock_abi()); fflush(stdout); }
	confine(443);
	if (ct) return do_confine_test();
	/* what it is for, from the keeper */
	static char b[MAXTOK + 1000]; int fd, nf = 0; ssize_t n = rr_recv(CTL_FD, b, sizeof b - 1, &fd, &nf, 0); if (n < 2 || b[0] != 'C' || memchr(b, 0, (size_t)n)) die("started without its keeper");
	b[n] = 0; char *f[6], *x = b + 1; for (int i = 0; i < 6; i++) { f[i] = x; if (i < 5) { if (!(x = strchr(x, '\n'))) die("not what a keeper says"); *x++ = 0; } }
	for (int i = 0; SVC[i].id; i++) if (!strcmp(SVC[i].id, f[0])) S = &SVC[i];
	MAIL = !strcmp(f[1], "mail"); if (!S || (!MAIL && strcmp(f[1], "files")) || (MAIL && !S->mail)) die("a service or a use there is not");
	LANG = -1; for (int i = 0; LANGS[i]; i++) if (!strcmp(LANGS[i], f[5])) LANG = i;
	if (LANG < 0) die("a language there is not");
	if (!printable(f[2], sizeof CLIENT - 1) || (*f[3] && !printable(f[3], sizeof SECRET - 1)) || !printable(f[4], si ? sizeof BEGIN - 1 : MAXTOK)) die("not what a keeper says");
	snprintf(CLIENT, sizeof CLIENT, "%s", f[2]); snprintf(SECRET, sizeof SECRET, "%s", f[3]); if (si) snprintf(BEGIN, sizeof BEGIN, "%s", f[4]); else snprintf(REFRESH, sizeof REFRESH, "%s", f[4]);
	explicit_bzero(b, sizeof b);
	int r = si ? do_signin() : rn ? do_renew() : ({ const char *w = give_back(); if (w) tell_why(w); else tell("G", 1); 0; });
	explicit_bzero(REFRESH, sizeof REFRESH); explicit_bzero(ACCESS, sizeof ACCESS); explicit_bzero(SECRET, sizeof SECRET);
	_exit(r);
}
