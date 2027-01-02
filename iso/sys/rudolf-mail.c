/*
 * rudolf-mail - one mail account's IMAP and SMTP, confined (Rudolf OS 1.6.5, docs/plan-1.6.5.md Part 12, item 1: Dasher's mail helper).
 *
 * The one program that talks to a mail server. What a server answers is a stranger's: its grammar is read only here, never in rudolfd, the
 * page or the account's programs. It does not look into a message: a message's own text is read by another program without network or
 * password (Part 12, item 4; "Dasher: the design").
 *   - started by its keeper (root's) as a user of its own (rmail, 963: no groups, no capabilities, no_new_privs), never as root and never as
 *     the account; one run serves ONE mail account, so a hostile server is never in a program that knows another account's password;
 *   - descriptor 3 is the listener the requests come to (a SOCK_SEQPACKET socket in a folder only root may enter; root alone is answered);
 *   - descriptor 4 is the keeper (a socket pair). The password comes there: never an argument, the environment or a file;
 *   - before the network is touched it confines itself, for good (rudolf-netprog.h): Landlock (the name service's files; TCP out to this
 *     account's two ports and 53, no port to be opened), seccomp, no new program, no file.
 * TLS always (implicit, or STARTTLS before anything else is said), 1.2 or newer, the certificate checked against the system's authorities and the
 * server's name. One that fails is told (its fingerprint and why); it is taken only when the keeper says that very fingerprint was accepted.
 *
 *   rudolf-mail run             rudolf-mail confine-test   what the confinement refuses (the tests)
 *
 * The keeper says, first and once:
 *   "C" IMAPHOST \n PORT \n tls|starttls \n CERT \n SMTPHOST \n PORT \n tls|starttls \n CERT \n USER \n PASSWORD     CERT: "" or an accepted certificate's SHA-256
 * and later "P" PASSWORD (a new one). Its end is this program's. This program says "R" once it is confined and waiting.
 *
 * A request is one connection: one packet, its words a line each; F, TO: a folder's id ("folders" gives it), V: its UIDVALIDITY, U: UIDs, commas between
 *   check                       signs in to both servers
 *   folders                     {"ok":true,"folders":[{"id","name","sep","use":"inbox"|"sent"|"drafts"|"trash"|"junk"|"archive"|"all"|"","open":BOOL}]}
 *   list F SKIP COUNT           the newest but SKIP, at most 200: {"ok":true,"v":V,"exists":N,"messages":[{"u","seen","flagged","answered","draft","at","size","head":BASE64}]}
 *   list F SKIP COUNT bare      the same without "head": nothing a stranger wrote
 *   source F V U                {"ok":true}, then the message as the server has it
 *   flag F V U [+|-]seen|flagged|answered      move F V U TO      delete F V U (for good)      search F TEXT  {"ok":true,"v":V,"u":[UID...]}, newest first
 *   send FROM TO...             the message follows; {"ok":true,"state":"sent"} or "state":"refused"|"later"|"notsent"|"unknown", below
 * Packets, both ways: "J" JSON, "D" a message's bytes, "Z" the end. An answer without "Z" was cut off.
 * {"ok":false,"why":W[,"said":what the server said, made harmless]}, W one of
 *   password, busy, name, noanswer, certificate (with "server", "cert", "reason"), notls, proto, toobig, changed (another V), gone, nofolder, refused,
 *   address, message, request
 *
 * Sent once (Part 12, item 6a): SMTP cannot be asked whether it has had a message already, so "send" says what is known and never guesses:
 *   sent     the server took it                     refused, later   it said no, for good or for now: safe to send again
 *   notsent  cut off before the message's last line: no server takes a message without it, so it is safe to send again
 *   unknown  cut off after that, before the answer: it may have been sent. Never to be sent again by itself
 * The outbox that lives by this is item 6a's; until it is there rudolfd and the keeper (rudolfd-mail-keep.inc) pass no sending on.
 *
 * Copyright (C) 2027 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <limits.h>
#include <netdb.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <openssl/err.h>
#include <openssl/pem.h>
#include <openssl/rand.h>
#include <openssl/ssl.h>
#include <openssl/x509_vfy.h>
#include <openssl/x509v3.h>
#include "rudolf-root.h"      /* (rr_send, rr_recv) */

static volatile sig_atomic_t quitting;
static void die(const char *fmt, ...) __attribute__((format(printf, 1, 2), noreturn));
static void die(const char *fmt, ...) { va_list a; va_start(a, fmt); fputs("mail: ", stderr); vfprintf(stderr, fmt, a); fputc('\n', stderr); va_end(a); exit(1); }
#define NP_NAME "mail"
#define NP_NO_HTTP
#define NP_CALLS __NR_accept4,
#ifdef MAIL_FUZZ
#define NP_ROOT_OK
#endif
#include "rudolf-netprog.h"

#define LSN_FD 3
#define CTL_FD 4
#define CA_FILE "/etc/ssl/certs/ca-certificates.crt"
#define MAXRESP (2u << 20)     /* one answer of a server, its literals with it */
#define MAXTOOK (16u << 20)    /* all the answers to one command */
#define MAXMSG (50u << 20)     /* a message */
#define PIECE (256u << 10)     /* a message is asked for in pieces of this */
#define MAXHEAD 16384          /* what "list" takes of a message's header */
#define MAXLIST 200
#define MAXUIDS 500
#define MAXFOLD 2000
#define MAXRCPT 100
#define MAXNAME 1000           /* a folder's name, as the server has it */
#define PACKET 32768
#define WAIT 60                /* seconds for one answer */
#define ALLWAIT 600            /* ... for all the answers to one command */
#define ENDWAIT 600            /* for the answer to a message's end (RFC 5321, 4.5.3.2.6) */

/* ---------------------------------------------------------------- small things */
typedef struct { char *b; size_t n, c; } buf;
static void add_n(buf *o, const void *s, size_t l)
{
	if (o->n + l + 1 > o->c) { size_t c = (o->n + l + 1) * 2; char *b = malloc(c); if (!b) die("out of memory"); if (o->b) { memcpy(b, o->b, o->n); explicit_bzero(o->b, o->c); free(o->b); } o->b = b; o->c = c; }
	if (l) memcpy(o->b + o->n, s, l);
	o->n += l; o->b[o->n] = 0;
}
static void add(buf *o, const char *s) { add_n(o, s, strlen(s)); }
static void addf(buf *o, const char *f, ...) __attribute__((format(printf, 2, 3)));
static void addf(buf *o, const char *f, ...) { char t[600]; va_list a; va_start(a, f); int n = vsnprintf(t, sizeof t, f, a); va_end(a); if (n < 0 || n >= (int)sizeof t) die("too long a line"); add_n(o, t, (size_t)n); }
static void wipe(buf *o) { if (o->b) { explicit_bzero(o->b, o->c); free(o->b); } memset(o, 0, sizeof *o); }
static const char B64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
static void add_b64(buf *o, const void *d, size_t n)
{
	const unsigned char *p = d; char q[4];
	for (size_t i = 0; i < n; i += 3) {
		uint32_t v = (uint32_t)p[i] << 16 | (i + 1 < n ? (uint32_t)p[i + 1] << 8 : 0) | (i + 2 < n ? p[i + 2] : 0);
		q[0] = B64[v >> 18]; q[1] = B64[v >> 12 & 63]; q[2] = i + 1 < n ? B64[v >> 6 & 63] : '='; q[3] = i + 2 < n ? B64[v & 63] : '='; add_n(o, q, 4); }
}
static time_t tick(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec; }
/* a whole UTF-8 character at s (n bytes there): its length, 0: none; its number in *v */
static int utf8_at(const unsigned char *s, size_t n, uint32_t *v)
{
	int l = *s < 0x80 ? 1 : *s >= 0xc2 && *s < 0xe0 ? 2 : (*s & 0xf0) == 0xe0 ? 3 : *s >= 0xf0 && *s <= 0xf4 ? 4 : 0; if (!l || (size_t)l > n) return 0;
	uint32_t c = l == 1 ? *s : *s & (0x7fu >> l); for (int i = 1; i < l; i++) { if ((s[i] & 0xc0) != 0x80) return 0; c = c << 6 | (s[i] & 0x3f); }
	if ((l == 3 && c < 0x800) || (l == 4 && (c < 0x10000 || c > 0x10ffff)) || (c >= 0xd800 && c < 0xe000)) return 0;
	*v = c; return l;
}
/* a control character, or one that turns the text's direction round or cannot be seen: never shown */
static int hides(uint32_t v) { return v < 0x20 || (v >= 0x7f && v < 0xa0) || v == 0x061c || (v >= 0x200b && v <= 0x200f) || (v >= 0x2028 && v <= 0x202e) || (v >= 0x2060 && v <= 0x206f) || v == 0xfeff; }
/* a server's text as a JSON string, at most max bytes of it: whole characters only, none of the above (each of them, and each byte that is none, U+FFFD) */
static void add_js(buf *o, const char *s, size_t n, size_t max)
{
	add(o, "\"");
	for (size_t i = 0, k = 0; i < n && k < max; ) {
		uint32_t v = 0; int l = utf8_at((const unsigned char *)s + i, n - i, &v);
		if (!l || hides(v)) { add(o, "\xef\xbf\xbd"); i += l ? (size_t)l : 1; k += 3; continue; }
		if (*(s + i) == '"' || *(s + i) == '\\') add(o, "\\");
		add_n(o, s + i, (size_t)l); i += (size_t)l; k += (size_t)l; }
	add(o, "\"");
}
static void add_hex(buf *o, const char *s, size_t n) { for (size_t i = 0; i < n; i++) addf(o, "%02x", (unsigned char)s[i]); }
static int hexv(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1; }
/* a whole number, at most max, at the start of s (n bytes): how many digits, 0: none there */
static size_t num_at(const char *s, size_t n, uint64_t max, uint64_t *v)
{
	uint64_t x = 0; size_t k = 0; while (k < n && s[k] >= '0' && s[k] <= '9') { x = x * 10 + (uint64_t)(s[k] - '0'); if (x > max) return 0; k++; }
	*v = x; return k;
}
static int is_word(const char *s, size_t n, const char *w) { return strlen(w) == n && !strncasecmp(s, w, n); }

/* ---------------------------------------------------------------- what went wrong, in a word the page knows */
static const char *WHY; static char SAID[300]; static size_t SAIDN;
static char CERT_[65], REASON[12]; static const char *SERVER = "imap";
static int fail(const char *w) { WHY = w; return -1; }

/* ---------------------------------------------------------------- the connection */
typedef struct { const char *host, *cert; int port, tls; } srv_t;
typedef struct { int fd; SSL *ssl; char *b; size_t r, n, c, took; time_t until; } conn;   /* b[r..n): read, not looked at yet */
static char CFG[6000]; static srv_t IMAP, SMTP; static char *USER_, PASS[1024]; static int refused_[2];   /* refused_ (IMAP, SMTP): the server said no to PASS: not tried again until there is a new one (a row of wrong passwords locks accounts) */
static SSL_CTX *TLS;
/* what the server said, kept to be shown; not when the password is in it (some say back what they were sent) */
static void said(const char *s, size_t n)
{
	size_t l = strlen(PASS); SAIDN = 0; if (l && n >= l && memmem(s, n, PASS, l)) return;
	if (l && USER_) {   /* (and as it went over the line: PLAIN's and LOGIN's BASE64) */
		buf p = { 0 }, q = { 0 }; int in = 0; add_n(&p, "", 1); add(&p, USER_); add_n(&p, "", 1); size_t k = p.n; add_n(&p, PASS, l);
		add_b64(&q, p.b, p.n); in = memmem(s, n, q.b, q.n) != NULL; q.n = 0; add_b64(&q, p.b + k, l); in |= memmem(s, n, q.b, q.n) != NULL;
		wipe(&p); wipe(&q); if (in) return;
	}
	if (n > sizeof SAID) n = sizeof SAID;
	memcpy(SAID, s, n); SAIDN = n;
}
static void cn_drop(conn *c) { if (c->ssl) { SSL_free(c->ssl); c->ssl = NULL; } if (c->fd >= 0) close(c->fd); c->fd = -1; if (c->b) { explicit_bzero(c->b, c->c); free(c->b); } c->b = NULL; c->r = c->n = c->c = 0; }
/* until fd is ready (what: POLLIN, POLLOUT), or the connection's time is up */
static int cn_wait(conn *c, short what)
{
	for (;;) {
		time_t now = tick(); if (quitting || now >= c->until) return -1;
		struct pollfd p = { c->fd, what, 0 }; int k = poll(&p, 1, c->until - now > 1 ? 1000 : 200);
		if (k > 0) return 0;
		if (k < 0 && errno != EINTR) return -1;
	}
}
#ifdef MAIL_FUZZ
static const char *FZ; static size_t FZN;
static int cn_more(conn *c) { size_t k = FZN > 700 ? 700 : FZN; if (!k) return fail("noanswer"); if (c->n + k > c->c) { c->c = c->n + k; c->b = realloc(c->b, c->c); } memcpy(c->b + c->n, FZ, k); c->n += k; c->took += k; FZ += k; FZN -= k; return 0; }
static int cn_write(conn *c, const void *p, size_t n) { (void)c; (void)p; (void)n; return 0; }
static int cn_open(conn *c, const srv_t *s) { (void)s; memset(c, 0, sizeof *c); c->fd = 1000000; c->until = tick() + WAIT; return 0; }
static int cn_tls(conn *c, const srv_t *s) { (void)s; return c->n > c->r ? fail("proto") : 0; }
#else
/* more of what the server says, behind what is there */
static int cn_more(conn *c)
{
	if (c->r) { memmove(c->b, c->b + c->r, c->n - c->r); c->n -= c->r; c->r = 0; }
	if (c->n + 16384 > c->c) { size_t k = c->c ? c->c * 2 : 32768; char *b = realloc(c->b, k); if (!b) die("out of memory"); c->b = b; c->c = k; }
	for (;;) {
		ssize_t k; short w = POLLIN;
		if (c->ssl) { ERR_clear_error(); k = SSL_read(c->ssl, c->b + c->n, (int)(c->c - c->n)); if (k <= 0) { int e = SSL_get_error(c->ssl, (int)k); if (e != SSL_ERROR_WANT_READ && e != SSL_ERROR_WANT_WRITE) return fail("noanswer"); w = e == SSL_ERROR_WANT_READ ? POLLIN : POLLOUT; k = -1; } }
		else { k = recv(c->fd, c->b + c->n, c->c - c->n, 0); if (!k || (k < 0 && errno != EAGAIN && errno != EINTR)) return fail("noanswer"); }
		if (k > 0) { c->n += (size_t)k; c->took += (size_t)k; return 0; }
		if (cn_wait(c, w)) return fail("noanswer");
	}
}
static int cn_write(conn *c, const void *p, size_t n)
{
	const char *s = p;
	while (n) {
		ssize_t k; short w = POLLOUT; int l = n > 1 << 20 ? 1 << 20 : (int)n;
		if (c->ssl) { ERR_clear_error(); k = SSL_write(c->ssl, s, l); if (k <= 0) { int e = SSL_get_error(c->ssl, (int)k); if (e != SSL_ERROR_WANT_READ && e != SSL_ERROR_WANT_WRITE) return fail("noanswer"); w = e == SSL_ERROR_WANT_READ ? POLLIN : POLLOUT; k = -1; } }
		else { k = send(c->fd, s, (size_t)l, MSG_NOSIGNAL); if (k < 0 && errno != EAGAIN && errno != EINTR) return fail("noanswer"); }
		if (k > 0) { s += k; n -= (size_t)k; c->until = tick() + WAIT; continue; }
		if (cn_wait(c, w)) return fail("noanswer");
	}
	return 0;
}
static int cn_open(conn *c, const srv_t *s)
{
	memset(c, 0, sizeof *c); c->fd = -1; char port[8]; snprintf(port, sizeof port, "%d", s->port);
	struct addrinfo h = { 0 }, *a = NULL; h.ai_socktype = SOCK_STREAM; if (getaddrinfo(s->host, port, &h, &a) || !a) return fail("name");
	int k = 0; for (struct addrinfo *x = a; x && k < 6 && c->fd < 0 && !quitting; x = x->ai_next, k++) {
		c->fd = socket(x->ai_family, x->ai_socktype | SOCK_CLOEXEC | SOCK_NONBLOCK, x->ai_protocol); if (c->fd < 0) continue;
		c->until = tick() + 15; int e = connect(c->fd, x->ai_addr, x->ai_addrlen) ? errno : 0; socklen_t l = sizeof e;
		if (e == EINPROGRESS) { if (cn_wait(c, POLLOUT) || getsockopt(c->fd, SOL_SOCKET, SO_ERROR, &e, &l)) e = ETIMEDOUT; }
		if (e) { close(c->fd); c->fd = -1; } }
	freeaddrinfo(a); if (c->fd < 0) return fail("noanswer");
	int one = 1; setsockopt(c->fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one); setsockopt(c->fd, SOL_SOCKET, SO_KEEPALIVE, &one, sizeof one);
	c->until = tick() + WAIT; return 0;
}
/* TLS over it, and the certificate looked at before one byte of ours is sent */
static int cn_tls(conn *c, const srv_t *s)
{
	if (c->n > c->r) return fail("proto");   /* (words sent ahead of the encryption, by whoever sits on the way, would be read as the server's own) */
	struct in6_addr ip; int isip = inet_pton(AF_INET, s->host, &ip) == 1 || inet_pton(AF_INET6, s->host, &ip) == 1;
	ERR_clear_error(); if (!(c->ssl = SSL_new(TLS)) || SSL_set_fd(c->ssl, c->fd) != 1) return fail("proto");
	X509_VERIFY_PARAM *v = SSL_get0_param(c->ssl); X509_VERIFY_PARAM_set_hostflags(v, X509_CHECK_FLAG_NO_PARTIAL_WILDCARDS);
	if (isip ? X509_VERIFY_PARAM_set1_ip_asc(v, s->host) != 1 : X509_VERIFY_PARAM_set1_host(v, s->host, 0) != 1 || SSL_set_tlsext_host_name(c->ssl, s->host) != 1) return fail("proto");
	for (;;) {
		ERR_clear_error(); int k = SSL_connect(c->ssl); if (k == 1) break;
		int e = SSL_get_error(c->ssl, k); if (e != SSL_ERROR_WANT_READ && e != SSL_ERROR_WANT_WRITE) return fail(e == SSL_ERROR_SYSCALL || e == SSL_ERROR_ZERO_RETURN ? "noanswer" : "notls");
		if (cn_wait(c, e == SSL_ERROR_WANT_READ ? POLLIN : POLLOUT)) return fail("noanswer");
	}
	X509 *x = SSL_get0_peer_certificate(c->ssl); long r = SSL_get_verify_result(c->ssl); unsigned char d[EVP_MAX_MD_SIZE]; unsigned dn = 0;
	if (!x || X509_digest(x, EVP_sha256(), d, &dn) != 1 || dn != 32) return fail("notls");
	if (r == X509_V_OK) return 0;
	for (int i = 0; i < 32; i++) sprintf(CERT_ + 2 * i, "%02x", d[i]);
	if (*s->cert && !strcmp(s->cert, CERT_)) return 0;   /* (this very certificate was accepted for this server) */
	snprintf(REASON, sizeof REASON, "%s", r == X509_V_ERR_DEPTH_ZERO_SELF_SIGNED_CERT || r == X509_V_ERR_SELF_SIGNED_CERT_IN_CHAIN ? "self" : r == X509_V_ERR_CERT_HAS_EXPIRED ? "expired" : r == X509_V_ERR_CERT_NOT_YET_VALID ? "notyet"
		: r == X509_V_ERR_HOSTNAME_MISMATCH || r == X509_V_ERR_IP_ADDRESS_MISMATCH ? "name" : r == X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT || r == X509_V_ERR_UNABLE_TO_GET_ISSUER_CERT_LOCALLY || r == X509_V_ERR_UNABLE_TO_VERIFY_LEAF_SIGNATURE ? "unknown" : "other");
	return fail("certificate");
}
#endif
static void tls_up(void)
{
	OPENSSL_init_ssl(OPENSSL_INIT_NO_LOAD_CONFIG, NULL); if (!(TLS = SSL_CTX_new(TLS_client_method()))) die("no TLS");
	SSL_CTX_set_min_proto_version(TLS, TLS1_2_VERSION); SSL_CTX_set_security_level(TLS, 2); SSL_CTX_set_options(TLS, SSL_OP_NO_COMPRESSION | SSL_OP_NO_RENEGOTIATION | SSL_OP_NO_TICKET);
	SSL_CTX_set_session_cache_mode(TLS, SSL_SESS_CACHE_OFF); SSL_CTX_set_mode(TLS, SSL_MODE_ENABLE_PARTIAL_WRITE | SSL_MODE_ACCEPT_MOVING_WRITE_BUFFER | SSL_MODE_RELEASE_BUFFERS);
	SSL_CTX_set_verify(TLS, SSL_VERIFY_NONE, NULL);   /* (the handshake goes on, so that a certificate that fails can be told; cn_tls looks at the result, always) */
	const char *ca = CA_FILE;
#ifdef MAIL_TEST
	if (getenv("RUDOLF_MAIL_CA")) ca = getenv("RUDOLF_MAIL_CA");   /* (the host test's own authority) */
#endif
	BIO *b = BIO_new_file(ca, "r"); X509 *x; int n = 0; while (b && (x = PEM_read_bio_X509(b, NULL, NULL, NULL))) { if (X509_STORE_add_cert(SSL_CTX_get_cert_store(TLS), x) == 1) n++; X509_free(x); }
	BIO_free(b); ERR_clear_error(); if (!n) die("no certificate authorities (%s)", ca);
	unsigned char r[16]; if (RAND_bytes(r, sizeof r) != 1) die("no random numbers");   /* (and what OpenSSL opens for them, opened now) */
}

/* ---------------------------------------------------------------- IMAP: one whole answer */
/* a line of the server's without its end, into c->b at *at, *n bytes; it stays there until the next one is asked for */
static int cn_line(conn *c, size_t *at, size_t *n, size_t max)
{
	size_t k = c->r;
	for (;;) {
		char *e = c->n > k ? memchr(c->b + k, '\n', c->n - k) : NULL;
		if (e) { size_t l = (size_t)(e - (c->b + c->r)); if (l > max) return fail("proto"); *at = c->r; *n = l && e[-1] == '\r' ? l - 1 : l; c->r += l + 1; return 0; }
		if (c->n - c->r > max || c->took > MAXTOOK) return fail("proto");
		size_t d = c->n - c->r; if (cn_more(c)) return -1;
		k = c->r + d;
	}
}
/* the line ends in {N}: a literal of N bytes comes after it */
static int lit_end(const char *s, size_t n, size_t *v)
{
	if (n < 3 || s[n - 1] != '}') return 0;
	size_t i = n - 1; while (i && s[i - 1] >= '0' && s[i - 1] <= '9') i--;
	uint64_t x; if (!i || s[i - 1] != '{' || num_at(s + i, n - 1 - i, UINT_MAX, &x) != n - 1 - i || i == n - 1) return 0;
	*v = (size_t)x; return 1;
}
/* one answer, its literals in it as they came ("{N}\r\n" and N bytes) */
static int im_read(conn *c, buf *o)
{
	o->n = 0;
	for (;;) {
		size_t at, n, l; if (cn_line(c, &at, &n, 65536)) return -1;
		if (o->n + n + 2 > MAXRESP) return fail("proto");
		size_t from = o->n; add_n(o, c->b + at, n);
		/* (what is only words for a person has no literal, whatever it ends in) */
		if (!from && (o->b[0] != '*' || (n > 4 && (!strncasecmp(o->b, "* OK ", 5) || !strncasecmp(o->b, "* NO ", 5) || !strncasecmp(o->b, "* BAD", 5) || !strncasecmp(o->b, "* BYE", 5))))) return 0;
		if (!lit_end(o->b + from, o->n - from, &l)) return 0;
		if (l > MAXRESP || o->n + l + 2 > MAXRESP) return fail("proto");
		add_n(o, "\r\n", 2);
		while (c->n - c->r < l) { size_t k = c->n - c->r; add_n(o, c->b + c->r, k); l -= k; c->r = c->n; if (c->took > MAXTOOK) return fail("proto"); if (cn_more(c)) return -1; }
		add_n(o, c->b + c->r, l); c->r += l;
	}
}

/* ---------------------------------------------------------------- IMAP: its words */
typedef struct { const char *p, *e; } cur;                                   /* where in an answer, and its end */
typedef struct { char t; const char *s; size_t n; int esc; } tok;            /* t: a word, " a quoted text (esc: with \ in it), { a literal, ( ), 0 the end, ? none of them */
static tok tk(cur *c)
{
	while (c->p < c->e && *c->p == ' ') c->p++;
	tok t = { 0, c->p, 0, 0 }; if (c->p >= c->e) return t;
	char k = *c->p;
	if (k == '(' || k == ')') { t.t = k; t.n = 1; c->p++; return t; }
	if (k == '"') {
		t.s = ++c->p; while (c->p < c->e && *c->p != '"') { if (*c->p == '\\') { t.esc = 1; c->p++; } if (c->p < c->e) c->p++; }
		t.n = (size_t)(c->p - t.s); t.t = c->p < c->e ? '"' : '?'; if (c->p < c->e) c->p++; return t; }
	if (k == '{') {
		uint64_t v; size_t d = num_at(c->p + 1, (size_t)(c->e - c->p) - 1, MAXRESP, &v), h = d + 4; t.t = '?';
		if (!d || (size_t)(c->e - c->p) < h || memcmp(c->p + 1 + d, "}\r\n", 3) || (size_t)(c->e - c->p) - h < v) { c->p = c->e; return t; }
		t.t = '{'; t.s = c->p + h; t.n = (size_t)v; c->p = t.s + v; return t; }
	t.t = 'a'; int in = 0;   /* (BODY[HEADER.FIELDS (FROM)]: a word with brackets goes to the closing one) */
	while (c->p < c->e && (in || (*c->p != ' ' && *c->p != '(' && *c->p != ')' && *c->p != '"')) && *c->p != '\r' && *c->p != '\n') { if (*c->p == '[') in = 1; else if (*c->p == ']') in = 0; c->p++; }
	t.n = (size_t)(c->p - t.s); if (!t.n) { t.t = '?'; c->p++; } return t;
}
/* past the value that begins with t (a list: to its end). -1: it has none, or a list in more than 32 others */
static int tk_skip(cur *c, tok t)
{
	int d = 0; for (;; t = tk(c)) { if (!t.t || t.t == '?') return -1; if (t.t == '(' && ++d > 32) return -1; if (t.t == ')' && --d < 0) return -1; if (!d) return 0; }
}
/* a text's own bytes (a quoted one without its \) */
static void tk_text(tok t, buf *o) { o->n = 0; add_n(o, "", 0); if (!t.esc) { add_n(o, t.s, t.n); return; } for (size_t i = 0; i < t.n; i++) { if (t.s[i] == '\\' && i + 1 < t.n) i++; add_n(o, t.s + i, 1); } }

/* ---------------------------------------------------------------- IMAP: a command and its answers */
typedef struct { buf b; size_t cut[6]; int nc; } cmd;                          /* cut: where a literal begins: the server is asked first */
static void cm_lit(cmd *c, const char *s, size_t n) { if (c->nc >= 6) die("too many literals"); addf(&c->b, "{%zu}\r\n", n); c->cut[c->nc++] = c->b.n; add_n(&c->b, s, n); }
static void cm_str(cmd *c, const char *s, size_t n)
{
	int q = n < 200; for (size_t i = 0; i < n && q; i++) if ((unsigned char)s[i] < 0x20 || (unsigned char)s[i] >= 0x7f || s[i] == '"' || s[i] == '\\') q = 0;
	if (!q) { cm_lit(c, s, n); return; }
	add(&c->b, "\""); add_n(&c->b, s, n); add(&c->b, "\"");
}
enum { C_IDLE = 1, C_MOVE = 2, C_UIDPLUS = 4, C_SPECIAL = 8, C_EXTENDED = 16, C_PLAIN = 32, C_NOLOGIN = 64, C_STARTTLS = 128, C_SASLIR = 256 };
static conn IC = { .fd = -1 }; static int caps, have_caps; static unsigned tagno; static char TAG[12]; static time_t used;
static void im_caps(const char *s, size_t n)
{
	static const struct { const char *w; int f; } W[] = { { "IDLE", C_IDLE }, { "MOVE", C_MOVE }, { "UIDPLUS", C_UIDPLUS }, { "SPECIAL-USE", C_SPECIAL }, { "LIST-EXTENDED", C_EXTENDED }, { "AUTH=PLAIN", C_PLAIN }, { "LOGINDISABLED", C_NOLOGIN }, { "STARTTLS", C_STARTTLS }, { "SASL-IR", C_SASLIR }, { NULL, 0 } };
	caps = 0; have_caps = 1;
	for (size_t i = 0; i < n; ) { size_t k = i; while (k < n && s[k] != ' ' && s[k] != ']') k++; for (int j = 0; W[j].w; j++) if (is_word(s + i, k - i, W[j].w)) caps |= W[j].f; if (k < n && s[k] == ']') break; i = k + 1; }
}
/* "[CAPABILITY ...]" in what a server says with its OK */
static void im_code(const char *s, size_t n) { if (n > 12 && !strncasecmp(s, "[CAPABILITY ", 12)) im_caps(s + 12, n - 12); }
static int im_begin(cmd *c) { memset(c, 0, sizeof *c); snprintf(TAG, sizeof TAG, "a%u", ++tagno); add(&c->b, TAG); add(&c->b, " "); return 0; }
/* the command sent, every answer given to f; then the server's word: 0 OK, 1 NO (SAID: why), -1 the connection is spoiled. q: a command of its own (a password) after "+" */
typedef int (*each)(const char *s, size_t n, void *d);   /* an answer after "* "; -1: it is none there can be */
static int im_run(cmd *c, each f, void *d, const buf *q)
{
	static buf r; size_t from = 0; int i = 0, res = -1, asked = 0; conn *k = &IC; k->took = 0; SAIDN = 0; k->until = tick() + WAIT; time_t end = tick() + ALLWAIT; add(&c->b, "\r\n");
	for (;;) {
		size_t to = i < c->nc ? c->cut[i] : c->b.n;
		if (from < c->b.n) { if (cn_write(k, c->b.b + from, to - from)) break; from = to; i++; }
		int go = 0;
		while (!go) {
			k->until = tick() + WAIT; if (tick() > end) { fail("noanswer"); goto out; }
			if (im_read(k, &r)) goto out;
			if (r.b[0] == '+') { if (from < c->b.n) go = 1; else if (q && !asked) { asked = 1; if (cn_write(k, q->b, q->n)) goto out; } else { fail("proto"); goto out; } continue; }
			if (r.n > 2 && r.b[0] == '*' && r.b[1] == ' ') {
				const char *s = r.b + 2; size_t n = r.n - 2;
				if (n > 11 && !strncasecmp(s, "CAPABILITY ", 11)) im_caps(s + 11, n - 11);
				else if (n >= 3 && !strncasecmp(s, "BYE", 3)) { said(s + (n > 4 ? 4 : 3), n > 4 ? n - 4 : 0); fail("busy"); goto out; }
				else if (f && f(s, n, d)) { if (!WHY) fail("proto"); goto out; }
				continue; }
			size_t t = strlen(TAG); if (r.n < t + 3 || memcmp(r.b, TAG, t) || r.b[t] != ' ') { fail("proto"); goto out; }
			const char *s = r.b + t + 1; size_t n = r.n - t - 1;
			if (!strncasecmp(s, "OK", 2)) { if (from < c->b.n) { fail("proto"); goto out; } if (n > 3) im_code(s + 3, n - 3); res = 0; }
			else if (!strncasecmp(s, "NO", 2) || !strncasecmp(s, "BAD", n < 3 ? n : 3)) { size_t h = (s[0] | 32) == 'n' ? 3 : 4; if (n > h) said(s + h, n - h); res = 1; }
			else fail("proto");
			goto out;
		}
	}
out:
	wipe(&c->b); if (r.b) explicit_bzero(r.b, r.n);
	used = tick(); if (res < 0) cn_drop(k);
	return res;
}
static int im_ask(each f, void *d, const char *words) { cmd c; im_begin(&c); add(&c.b, words); return im_run(&c, f, d, NULL); }
static int said_code(const char *w) { size_t n = strlen(w); return SAIDN > n + 1 && SAID[0] == '[' && !strncasecmp(SAID + 1, w, n) && (SAID[n + 1] == ']' || SAID[n + 1] == ' '); }

/* connected and signed in: 0, or -1 */
static int im_up(void)
{
	conn *c = &IC; SERVER = "imap";
	if (c->fd >= 0 && tick() - used > 20 && im_ask(NULL, NULL, "NOOP")) { cn_drop(c); WHY = NULL; }
	if (c->fd >= 0) return 0;
	if (refused_[0]) return fail("password");
	static buf r; have_caps = caps = 0; if (cn_open(c, &IMAP)) return -1;
	if (IMAP.tls && cn_tls(c, &IMAP)) goto no;
	c->took = 0; if (im_read(c, &r)) goto no;
	if (r.n > 4 && !strncasecmp(r.b, "* BYE", 5)) { said(r.b + 5, r.n - 5); fail("busy"); goto no; }
	if (r.n < 5 || strncasecmp(r.b, "* OK ", 5)) { fail("proto"); goto no; }   /* (PREAUTH too: signed in already, before it was said who or encrypted) */
	im_code(r.b + 5, r.n - 5);
	if (!IMAP.tls) {   /* (nothing of what was said before the encryption is kept) */
		if (im_ask(NULL, NULL, "STARTTLS")) { if (c->fd >= 0) fail("notls"); goto no; }
		if (cn_tls(c, &IMAP)) goto no;
		have_caps = 0;
	}
	if (!have_caps) { int k = im_ask(NULL, NULL, "CAPABILITY"); if (k || !have_caps) { if (k >= 0) fail("proto"); goto no; } }
	cmd m; im_begin(&m); buf q = { 0 }; int k;
	if (caps & C_PLAIN) {
		buf p = { 0 }; add_n(&p, "", 1); add(&p, USER_); add_n(&p, "", 1); add(&p, PASS); add_b64(&q, p.b, p.n); add(&q, "\r\n"); wipe(&p);
		add(&m.b, "AUTHENTICATE PLAIN"); if (caps & C_SASLIR) { add(&m.b, " "); add_n(&m.b, q.b, q.n - 2); wipe(&q); }
	} else if (caps & C_NOLOGIN) { wipe(&m.b); fail("refused"); goto no; }
	else { add(&m.b, "LOGIN "); cm_str(&m, USER_, strlen(USER_)); add(&m.b, " "); cm_str(&m, PASS, strlen(PASS)); }
	have_caps = 0; k = im_run(&m, NULL, NULL, q.b ? &q : NULL); wipe(&q);
	if (k) { if (k > 0) { if (said_code("UNAVAILABLE") || said_code("INUSE") || said_code("LIMIT") || said_code("SERVERBUG")) fail("busy"); else { refused_[0] = 1; fail("password"); } } goto no; }
	if (!have_caps && im_ask(NULL, NULL, "CAPABILITY")) { if (c->fd >= 0) fail("proto"); goto no; }
	return 0;
no:	cn_drop(c); return -1;
}

/* ---------------------------------------------------------------- IMAP: folders */
/* IMAP's own UTF-7 (RFC 3501, 5.1.3) as UTF-8: 0, or -1: it is not that */
static int utf7(const char *s, size_t n, buf *o)
{
	o->n = 0; add_n(o, "", 0);
	for (size_t i = 0; i < n; i++) {
		if ((unsigned char)s[i] >= 0x80) return -1;
		if (s[i] != '&') { add_n(o, s + i, 1); continue; }
		if (++i < n && s[i] == '-') { add(o, "&"); continue; }
		uint32_t a = 0, hi = 0; int bits = 0, any = 0;
		for (; i < n && s[i] != '-'; i++) {
			const char *q = s[i] == ',' ? B64 + 63 : s[i] && s[i] != '/' ? strchr(B64, s[i]) : NULL; if (!q) return -1;
			a = (a << 6 | (uint32_t)(q - B64)) & 0x3fffff; bits += 6; any = 1; if (bits < 16) continue;
			bits -= 16; uint32_t u = a >> bits & 0xffff;
			if (u >= 0xd800 && u < 0xdc00) { if (hi) return -1; hi = u; continue; }
			if (u >= 0xdc00 && u < 0xe000) { if (!hi) return -1; u = 0x10000 + ((hi - 0xd800) << 10) + (u - 0xdc00); hi = 0; } else if (hi) return -1;
			char c[4]; int l = u < 0x80 ? (c[0] = (char)u, 1) : u < 0x800 ? (c[0] = (char)(0xc0 | u >> 6), c[1] = (char)(0x80 | (u & 63)), 2)
				: u < 0x10000 ? (c[0] = (char)(0xe0 | u >> 12), c[1] = (char)(0x80 | (u >> 6 & 63)), c[2] = (char)(0x80 | (u & 63)), 3)
				: (c[0] = (char)(0xf0 | u >> 18), c[1] = (char)(0x80 | (u >> 12 & 63)), c[2] = (char)(0x80 | (u >> 6 & 63)), c[3] = (char)(0x80 | (u & 63)), 4);
			add_n(o, c, (size_t)l); }
		if (i >= n || hi || !any || bits >= 6) return -1;
	}
	return 0;
}
typedef struct { buf o; int n; } fold_t;
static int on_list(const char *s, size_t n, void *d)
{
	fold_t *f = d; cur c = { s, s + n }; tok t = tk(&c); if (!is_word(t.s, t.n, "LIST") || f->n >= MAXFOLD) return 0;
	static const char *const U[][2] = { { "\\Sent", "sent" }, { "\\Drafts", "drafts" }, { "\\Trash", "trash" }, { "\\Junk", "junk" }, { "\\Archive", "archive" }, { "\\All", "all" }, { NULL, NULL } };
	const char *use = ""; int open = 1; static buf nm, sh; if (tk(&c).t != '(') return -1;
	while ((t = tk(&c)).t == 'a') { for (int i = 0; U[i][0]; i++) if (is_word(t.s, t.n, U[i][0])) use = U[i][1]; if (is_word(t.s, t.n, "\\Noselect") || is_word(t.s, t.n, "\\NonExistent")) open = 0; }
	if (t.t != ')') return -1;
	tok sep = tk(&c); t = tk(&c); if ((sep.t != '"' && sep.t != 'a') || (t.t != '"' && t.t != '{' && t.t != 'a')) return -1;
	tk_text(t, &nm); if (!nm.n || nm.n > MAXNAME) return 0;
	for (size_t i = 0; i < nm.n; i++) if ((unsigned char)nm.b[i] < 0x20 || nm.b[i] == 0x7f) return 0;   /* (a name that could not be asked for again safely: left out) */
	if (is_word(nm.b, nm.n, "INBOX")) use = "inbox";
	addf(&f->o, "%s{\"id\":\"", f->n++ ? "," : ""); add_hex(&f->o, nm.b, nm.n); add(&f->o, "\",\"name\":");
	if (utf7(nm.b, nm.n, &sh)) add_js(&f->o, nm.b, nm.n, MAXNAME); else add_js(&f->o, sh.b, sh.n, MAXNAME);
	add(&f->o, ",\"sep\":"); if (sep.t == '"') { buf x = { 0 }; tk_text(sep, &x); add_js(&f->o, x.b, x.n == 1 ? 1 : 0, 1); wipe(&x); } else add(&f->o, "\"\"");
	addf(&f->o, ",\"use\":\"%s\",\"open\":%s}", use, open ? "true" : "false"); return 0;
}

/* ---------------------------------------------------------------- IMAP: one folder */
typedef struct { uint64_t v, exists; int got; } sel_t;
static int on_select(const char *s, size_t n, void *d)
{
	sel_t *x = d; uint64_t v; size_t k = num_at(s, n, UINT_MAX, &v);
	if (k && n - k == 7 && is_word(s + k, 7, " EXISTS")) { x->exists = v; x->got |= 1; }
	else if (n > 16 && !strncasecmp(s, "OK [UIDVALIDITY ", 16)) { if (num_at(s + 16, n - 16, UINT_MAX, &v) && v) { x->v = v; x->got |= 2; } }
	return 0;
}
/* folder F (its id) opened, to be changed or only read; want: the UIDVALIDITY the UIDs are of (0: any) */
static int im_select(const char *f, int change, uint64_t want, sel_t *x)
{
	char nm[MAXNAME + 1]; size_t n = strlen(f); if (!n || n % 2 || n / 2 > MAXNAME) return fail("request");
	for (size_t i = 0; i < n; i += 2) { int a = hexv(f[i]), b = hexv(f[i + 1]), c = a << 4 | b; if (a < 0 || b < 0 || c < 0x20 || c == 0x7f) return fail("request"); nm[i / 2] = (char)c; }
	cmd c; im_begin(&c); add(&c.b, change ? "SELECT " : "EXAMINE "); cm_str(&c, nm, n / 2); memset(x, 0, sizeof *x);
	int k = im_run(&c, on_select, x, NULL); if (k < 0) return -1;
	if (k) return fail("nofolder");
	if (x->got != 3) return fail("proto");
	return want && want != x->v ? fail("changed") : 0;
}
/* "17-Jul-1996 02:44:25 -0700" in seconds since 1970; 0: not a date */
static long long when(const char *s, size_t n)
{
	static const char M[] = "JanFebMarAprMayJunJulAugSepOctNovDec"; char b[28]; if (n != 26) return 0;
	memcpy(b, s, 26); b[26] = 0; if (b[0] == ' ') b[0] = '0';
	static const char F[] = "00-aaa-0000 00:00:00 s0000"; for (int i = 0; i < 26; i++) if (F[i] == '0' ? b[i] < '0' || b[i] > '9' : F[i] == 's' ? b[i] != '+' && b[i] != '-' : F[i] != 'a' && b[i] != F[i]) return 0;
	int m = -1; for (int i = 0; i < 12; i++) if (!strncasecmp(b + 3, M + 3 * i, 3)) m = i;
	struct tm t; memset(&t, 0, sizeof t); t.tm_mday = atoi(b); t.tm_mon = m; t.tm_year = atoi(b + 7) - 1900; t.tm_hour = atoi(b + 12); t.tm_min = atoi(b + 15); t.tm_sec = atoi(b + 18);
	if (m < 0 || t.tm_mday < 1 || t.tm_mday > 31 || t.tm_hour > 23 || t.tm_min > 59 || t.tm_sec > 60 || t.tm_year < 0) return 0;
	int z = atoi(b + 22), o = (z / 100 * 60 + z % 100) * 60; return (long long)timegm(&t) - (b[21] == '-' ? -o : o);
}
/* what one FETCH answer tells of a message */
typedef struct { uint64_t uid, size; int flags, got; long long at; tok body; uint64_t off; } fetch_t;
enum { F_SEEN = 1, F_FLAGGED = 2, F_ANSWERED = 4, F_DRAFT = 8, F_DELETED = 16 }; enum { G_UID = 1, G_SIZE = 2, G_FLAGS = 4, G_BODY = 8 };
/* 1: it is a FETCH answer, in *m; 0: another; -1: broken */
static int fetch_read(const char *s, size_t n, fetch_t *m)
{
	memset(m, 0, sizeof *m); uint64_t v; size_t k = num_at(s, n, UINT_MAX, &v); cur c = { s + k, s + n }; if (!k || n - k < 7 || strncasecmp(s + k, " FETCH ", 7)) return 0;
	tk(&c); if (tk(&c).t != '(') return -1;
	for (;;) {
		tok a = tk(&c); if (a.t == ')') return 1; if (a.t != 'a') return -1;
		tok t = tk(&c);
		if (is_word(a.s, a.n, "UID")) { if (t.t != 'a' || num_at(t.s, t.n, UINT_MAX, &m->uid) != t.n || !m->uid) return -1; m->got |= G_UID; }
		else if (is_word(a.s, a.n, "RFC822.SIZE")) { if (t.t != 'a' || num_at(t.s, t.n, 1ULL << 40, &m->size) != t.n) return -1; m->got |= G_SIZE; }
		else if (is_word(a.s, a.n, "INTERNALDATE")) { if (t.t != '"') return -1; m->at = when(t.s, t.n); }
		else if (is_word(a.s, a.n, "FLAGS")) {
			if (t.t != '(') return -1;
			while ((t = tk(&c)).t == 'a') m->flags |= is_word(t.s, t.n, "\\Seen") ? F_SEEN : is_word(t.s, t.n, "\\Flagged") ? F_FLAGGED : is_word(t.s, t.n, "\\Answered") ? F_ANSWERED : is_word(t.s, t.n, "\\Draft") ? F_DRAFT : is_word(t.s, t.n, "\\Deleted") ? F_DELETED : 0;
			if (t.t != ')') return -1;
			m->got |= G_FLAGS; }
		else if (a.n > 5 && !strncasecmp(a.s, "BODY[", 5)) {
			const char *z = memchr(a.s, ']', a.n); if (!z || (t.t != '"' && t.t != '{' && !(t.t == 'a' && is_word(t.s, t.n, "NIL")))) return -1;
			size_t r = (size_t)(a.s + a.n - z) - 1; if (r) { if (r < 3 || z[1] != '<' || z[r] != '>' || num_at(z + 2, r - 2, UINT_MAX, &m->off) != r - 2) return -1; }
			if (t.t == 'a') t.n = 0;
			m->body = t; m->got |= G_BODY; }
		else if (tk_skip(&c, t)) return -1;
	}
}
typedef struct { buf *row; uint64_t *uid; int n, max, bare; } rows_t;
static int on_rows(const char *s, size_t n, void *d)
{
	rows_t *r = d; fetch_t m; int k = fetch_read(s, n, &m); if (k < 1) return k;
	int need = r->bare ? 15 & ~G_BODY : 15; if ((m.got & need) != need || r->n >= r->max) return 0;   /* (a word about another message, or one not asked for) */
	for (int i = 0; i < r->n; i++) if (r->uid[i] == m.uid) return 0;
	static buf h; tk_text(m.body, &h); buf *o = &r->row[r->n]; r->uid[r->n++] = m.uid;
	addf(o, "{\"u\":%llu,\"seen\":%s,\"flagged\":%s,\"answered\":%s,\"draft\":%s,\"at\":%lld,\"size\":%llu", (unsigned long long)m.uid, m.flags & F_SEEN ? "true" : "false", m.flags & F_FLAGGED ? "true" : "false",
		m.flags & F_ANSWERED ? "true" : "false", m.flags & F_DRAFT ? "true" : "false", m.at, (unsigned long long)m.size);
	if (!r->bare) { add(o, ",\"head\":\""); add_b64(o, h.b, h.n > MAXHEAD ? MAXHEAD : h.n); add(o, "\""); }
	add(o, "}"); return 0;
}
typedef struct { uint64_t uid, size, off; size_t max; buf o; int got; } piece_t;
static int on_piece(const char *s, size_t n, void *d)
{
	piece_t *p = d; fetch_t m; int k = fetch_read(s, n, &m); if (k < 1) return k;
	if (!(m.got & G_UID) || m.uid != p->uid) return 0;
	if (m.got & G_SIZE) { p->size = m.size; p->got |= G_SIZE; }
	if (m.got & G_BODY) { if (m.off != p->off || m.body.n > p->max || (p->got & G_BODY)) return -1; tk_text(m.body, &p->o); p->got |= G_BODY; }
	return 0;
}
typedef struct { uint32_t *u; size_t n, c; } uids_t;
static int on_search(const char *s, size_t n, void *d)
{
	uids_t *u = d; if (n < 6 || strncasecmp(s, "SEARCH", 6) || (n > 6 && s[6] != ' ')) return 0;
	for (size_t i = 6; i < n; ) {
		if (s[i] == ' ') { i++; continue; }
		if (s[i] == '(') return 0;   /* (CONDSTORE's own word at the end) */
		uint64_t v; size_t k = num_at(s + i, n - i, UINT_MAX, &v); if (!k || !v || (i + k < n && s[i + k] != ' ')) return -1;
		if (u->n == u->c) { u->c = u->c ? u->c * 2 : 1024; if (!(u->u = realloc(u->u, u->c * sizeof *u->u))) die("out of memory"); }
		u->u[u->n++] = (uint32_t)v; i += k; }
	return 0;
}
static int newest(const void *a, const void *b) { uint32_t x = *(const uint32_t *)a, y = *(const uint32_t *)b; return x < y ? 1 : x > y ? -1 : 0; }
/* UIDs as they are asked for: numbers with commas between, at most MAXUIDS: how many, 0: not that (never a range or "*": they could mean messages nobody chose) */
static int uids_ok(const char *s)
{
	int n = 0; if (strlen(s) > MAXUIDS * 11) return 0;
	for (;;) { uint64_t v; size_t k = num_at(s, strlen(s), UINT_MAX, &v); if (!k || !v || ++n > MAXUIDS) return 0; s += k; if (!*s) return n; if (*s++ != ',') return 0; }
}

/* ---------------------------------------------------------------- SMTP */
static conn SC = { .fd = -1 }; static buf SAYS;   /* the server's last answer, its lines without their numbers */
/* the server's answer: its number, or -1 */
static int sm_read(conn *c)
{
	int code = 0; SAYS.n = 0; add_n(&SAYS, "", 0); SAIDN = 0;
	for (int i = 0; i < 200; i++) {
		size_t at, n; if (cn_line(c, &at, &n, 4096)) return -1;
		const char *s = c->b + at; uint64_t v; if (n < 3 || num_at(s, 3, 999, &v) != 3 || v < 200 || v > 599 || (n > 3 && s[3] != ' ' && s[3] != '-') || (code && (int)v != code)) return fail("proto");
		code = (int)v; if (n > 4) add_n(&SAYS, s + 4, n - 4);
		add(&SAYS, "\n"); if (n == 3 || s[3] == ' ') { said(SAYS.b, SAYS.n - 1); return code; }
	}
	return fail("proto");
}
static int sm_say(conn *c, const char *s) { c->took = 0; if (cn_write(c, s, strlen(s))) return -1; c->until = tick() + WAIT; return sm_read(c); }
/* KEYWORD among what the server offers; what follows it in o */
static int sm_has(const char *w, char *o, size_t on)
{
	size_t l = strlen(w); if (o) o[0] = 0;
	for (const char *p = SAYS.b; p && *p; ) { const char *e = strchr(p, '\n'); size_t n = e ? (size_t)(e - p) : strlen(p); if (p != SAYS.b && n >= l && !strncasecmp(p, w, l) && (n == l || p[l] == ' ')) { if (o && n > l) snprintf(o, on, "%.*s", (int)(n - l - 1), p + l + 1); return 1; } p = e ? e + 1 : NULL; }
	return 0;
}
typedef struct { uint64_t size; int eight, utf8; } sm_t;
static int sm_up(sm_t *x)
{
	conn *c = &SC; SERVER = "smtp"; memset(x, 0, sizeof *x); if (refused_[1]) return fail("password");
	if (cn_open(c, &SMTP)) return -1;
	static const char EHLO[] = "EHLO [127.0.0.1]\r\n";   /* (not this computer's name: nobody's business) */
	char a[300], m[100]; int k; if (SMTP.tls && cn_tls(c, &SMTP)) goto no;
	c->took = 0; if ((k = sm_read(c)) != 220) { if (k > 0) fail("busy"); goto no; }
	if ((k = sm_say(c, EHLO)) != 250) { if (k > 0) fail("proto"); goto no; }
	if (!SMTP.tls) { if (!sm_has("STARTTLS", NULL, 0)) { fail("notls"); goto no; } if ((k = sm_say(c, "STARTTLS\r\n")) != 220) { if (k > 0) fail("notls"); goto no; } if (cn_tls(c, &SMTP)) goto no; if ((k = sm_say(c, EHLO)) != 250) { if (k > 0) fail("proto"); goto no; } }
	if (sm_has("SIZE", m, sizeof m)) num_at(m, strlen(m), 1ULL << 40, &x->size);
	x->eight = sm_has("8BITMIME", NULL, 0); x->utf8 = sm_has("SMTPUTF8", NULL, 0); if (!sm_has("AUTH", a, sizeof a - 2)) { fail("refused"); goto no; }
	int plain = 0, login = 0; for (char *sv = NULL, *w = strtok_r(a, " ", &sv); w; w = strtok_r(NULL, " ", &sv)) { if (!strcasecmp(w, "PLAIN")) plain = 1; if (!strcasecmp(w, "LOGIN")) login = 1; }
	buf q = { 0 };
	if (plain) { buf p = { 0 }; add_n(&p, "", 1); add(&p, USER_); add_n(&p, "", 1); add(&p, PASS); add(&q, "AUTH PLAIN "); add_b64(&q, p.b, p.n); wipe(&p); add(&q, "\r\n"); k = sm_say(c, q.b); }
	else if (login) { k = sm_say(c, "AUTH LOGIN\r\n"); if (k == 334) { add_b64(&q, USER_, strlen(USER_)); add(&q, "\r\n"); k = sm_say(c, q.b); } if (k == 334) { q.n = 0; add_b64(&q, PASS, strlen(PASS)); add(&q, "\r\n"); k = sm_say(c, q.b); } }
	else { fail("refused"); goto no; }
	wipe(&q); if (k != 235) { if (k >= 500) { refused_[1] = 1; fail("password"); } else if (k > 0) fail("busy"); goto no; }
	return 0;
no:	cn_drop(c); return -1;
}
/* an address that goes between < and >: one @, no space, no control character, none that ends it */
static int addr_ok(const char *s, int *high)
{
	size_t n = strlen(s), i = 0; const char *a = strchr(s, '@'); if (n < 3 || n > 254 || !a || a == s || !a[1] || strchr(a + 1, '@')) return 0;
	while (i < n) { uint32_t v; int l = utf8_at((const unsigned char *)s + i, n - i, &v); if (!l || v <= 0x20 || hides(v) || (v < 0x80 && strchr("<>\"\\(),;:[]", (int)v))) return 0; if (l > 1) *high = 1; i += (size_t)l; }
	return 1;
}
/* the message as it goes over the line: every line ends in CR LF (a lone CR or LF made one: a server that takes a lone one for an end would see a second
   message inside this one), a line that begins with a dot gets another, the end is a line's. -1: no message (a zero in it, a line over 998) */
static int wire(const char *m, size_t n, buf *o, int *high)
{
	size_t l = 0; int start = 1; o->n = 0; add_n(o, "", 0); if (!n) return -1;
	for (size_t i = 0; i < n; i++) {
		char c = m[i]; if (!c) return -1;
		if (c == '\r' || c == '\n') { if (c == '\r' && i + 1 < n && m[i + 1] == '\n') i++; add_n(o, "\r\n", 2); start = 1; l = 0; continue; }
		if (start && c == '.') add_n(o, ".", 1);
		start = 0; if (++l > 998) return -1;
		if ((unsigned char)c >= 0x80) *high = 1;
		add_n(o, &c, 1); }
	if (!start) add_n(o, "\r\n", 2);
	return 0;
}
/* sent: what is known of it ("sent", "refused", "later", "notsent", "unknown"); WHY and SAID with it */
static const char *sm_send(char **to, int nt, const char *from, const buf *msg)
{
	sm_t x; conn *c = &SC; buf w = { 0 }, l = { 0 }; int hi = 0, ahi = 0, k; const char *st = "notsent"; WHY = NULL;
	if (!addr_ok(from, &ahi) || nt < 1 || nt > MAXRCPT) { fail("address"); return "refused"; }
	for (int i = 0; i < nt; i++) if (!addr_ok(to[i], &ahi)) { fail("address"); return "refused"; }
	if (wire(msg->b, msg->n, &w, &hi)) { wipe(&w); fail("message"); return "refused"; }
	if (sm_up(&x)) { wipe(&w); return "notsent"; }
#define NO(why_) do { st = k < 0 ? "notsent" : k >= 500 ? "refused" : "later"; if (k >= 0) fail(why_); goto out; } while (0)
	if (x.size && w.n > x.size) { fail("toobig"); st = "refused"; goto out; }
	if ((hi && !x.eight) || (ahi && !x.utf8)) { fail(ahi ? "address" : "message"); st = "refused"; goto out; }
	add(&l, "MAIL FROM:<"); add(&l, from); add(&l, ">"); if (x.size) addf(&l, " SIZE=%zu", w.n);
	if (hi) add(&l, " BODY=8BITMIME");
	if (ahi) add(&l, " SMTPUTF8");
	add(&l, "\r\n"); if ((k = sm_say(c, l.b)) / 100 != 2) NO(k == 552 ? "toobig" : "refused");
	/* (one address refused: nothing is sent to any of them, and the person is told which) */
	for (int i = 0; i < nt; i++) { l.n = 0; add(&l, "RCPT TO:<"); add(&l, to[i]); add(&l, ">\r\n"); if ((k = sm_say(c, l.b)) / 100 != 2) NO("address"); }
	if ((k = sm_say(c, "DATA\r\n")) != 354) { if (k > 0 && k < 400) k = 500; NO("refused"); }
	if (cn_write(c, w.b, w.n)) goto out;
	/* from here on the server may have all of it: whatever happens before its answer, nobody knows */
	st = "unknown"; if (cn_write(c, ".\r\n", 3)) goto out;
	c->took = 0; c->until = tick() + ENDWAIT; if ((k = sm_read(c)) < 0) goto out;
	if (k / 100 == 2) { st = "sent"; WHY = NULL; if (!cn_write(c, "QUIT\r\n", 6)) {} WHY = NULL; }
	else if (k >= 400) NO(k == 552 ? "toobig" : "refused");
	else fail("proto");
out:
#undef NO
	wipe(&w); wipe(&l); cn_drop(c); return st;
}

/* ---------------------------------------------------------------- the requests */
static int ASK = -1, gone;   /* who asks; gone: it does not listen any more */
#ifdef MAIL_FUZZ
static void tell(char t, const void *p, size_t n);   /* (the fuzzer looks at what is said) */
#else
static void tell(char t, const void *p, size_t n)
{
	static char b[PACKET + 1]; const char *s = p;
	do { size_t k = n > PACKET ? PACKET : n; b[0] = t; memcpy(b + 1, s, k); if (!gone && rr_send(ASK, b, k + 1, NULL, 0)) gone = 1; s += k; n -= k; } while (n && !gone);
}
#endif
static void tell_buf(buf *o) { tell('J', o->b, o->n); wipe(o); }
static void add_why(buf *o)
{
	addf(o, "\"why\":\"%s\"", WHY ? WHY : "proto");
	if (WHY && !strcmp(WHY, "certificate")) addf(o, ",\"server\":\"%s\",\"cert\":\"%s\",\"reason\":\"%s\"", SERVER, CERT_, REASON);
	else if (WHY && !strcmp(WHY, "password")) addf(o, ",\"server\":\"%s\"", SERVER);
	if (SAIDN) { add(o, ",\"said\":"); add_js(o, SAID, SAIDN, 200); }
}
static void no(const char *w) { if (w) WHY = w; buf o = { 0 }; add(&o, "{\"ok\":false,"); add_why(&o); add(&o, "}"); tell_buf(&o); }
static void yes(void) { tell('J', "{\"ok\":true}", 11); }

static void rq_folders(void)
{
	fold_t f = { { 0 }, 0 }; if (im_up()) { no(NULL); return; }
	int k = im_ask(on_list, &f, (caps & C_SPECIAL) && (caps & C_EXTENDED) ? "LIST \"\" \"*\" RETURN (SPECIAL-USE)" : "LIST \"\" \"*\"");
	if (k) { wipe(&f.o); no(k > 0 ? "refused" : NULL); return; }
	buf o = { 0 }; add(&o, "{\"ok\":true,\"folders\":["); if (f.o.b) add_n(&o, f.o.b, f.o.n);
	add(&o, "]}"); wipe(&f.o); tell_buf(&o);
}
static void rq_list(const char *f, const char *sk, const char *ct, int bare)
{
	uint64_t skip, count; if (!*sk || num_at(sk, strlen(sk), UINT_MAX, &skip) != strlen(sk) || !*ct || num_at(ct, strlen(ct), MAXLIST, &count) != strlen(ct) || !count) { no("request"); return; }
	sel_t s; if (im_up() || im_select(f, 0, 0, &s)) { no(NULL); return; }
	static buf row[MAXLIST]; uint64_t uid[MAXLIST]; rows_t r = { row, uid, 0, (int)count, bare };
	if (s.exists > skip) {
		uint64_t hi = s.exists - skip, lo = hi > count ? hi - count + 1 : 1; char q[300];
		if (bare) snprintf(q, sizeof q, "FETCH %llu:%llu (UID FLAGS INTERNALDATE RFC822.SIZE)", (unsigned long long)lo, (unsigned long long)hi);
		else snprintf(q, sizeof q, "FETCH %llu:%llu (UID FLAGS INTERNALDATE RFC822.SIZE BODY.PEEK[HEADER.FIELDS (DATE FROM TO CC SUBJECT MESSAGE-ID CONTENT-TYPE AUTHENTICATION-RESULTS)]<0.%d>)", (unsigned long long)lo, (unsigned long long)hi, MAXHEAD);
		int k = im_ask(on_rows, &r, q); if (k) { for (int i = 0; i < r.n; i++) wipe(&row[i]); no(k > 0 ? "refused" : NULL); return; }
	}
	buf o = { 0 }; addf(&o, "{\"ok\":true,\"v\":%llu,\"exists\":%llu,\"messages\":[", (unsigned long long)s.v, (unsigned long long)s.exists);
	for (int i = r.n - 1, c = 0; i >= 0; i--) { if (c++) add(&o, ","); add_n(&o, row[i].b, row[i].n); wipe(&row[i]); }
	add(&o, "]}"); tell_buf(&o);
}
static int v_ok(const char *s, uint64_t *v) { return *s && num_at(s, strlen(s), UINT_MAX, v) == strlen(s) && *v; }
static void rq_source(const char *f, const char *vs, const char *us)
{
	uint64_t v, u; if (!v_ok(vs, &v) || !v_ok(us, &u)) { no("request"); return; }
	sel_t s; if (im_up() || im_select(f, 0, v, &s)) { no(NULL); return; }
	piece_t p = { .uid = u, .max = PIECE }; uint64_t all = 0;
	for (int first = 1;; first = 0) {
		char q[120]; snprintf(q, sizeof q, "UID FETCH %llu (%sBODY.PEEK[]<%llu.%u>)", (unsigned long long)u, first ? "RFC822.SIZE " : "", (unsigned long long)all, PIECE);
		p.off = all; p.got = 0; p.o.n = 0; int k = im_ask(on_piece, &p, q); if (!k && !(p.got & G_BODY)) { WHY = "gone"; k = 1; } else if (k > 0) WHY = "refused";
		if (!k && first && p.size > MAXMSG) { WHY = "toobig"; k = 1; }
		if (k) { wipe(&p.o); if (first) no(NULL); else gone = 1; return; }   /* (begun already: the missing "Z" says it is not whole) */
		if (first) yes();
		all += p.o.n; if (all > MAXMSG) { gone = 1; break; }   /* (more than it said) */
		if (p.o.n) tell('D', p.o.b, p.o.n);
		if (gone || p.o.n < PIECE) break;
	}
	wipe(&p.o);
}
static void rq_flag(const char *f, const char *vs, const char *us, const char *w)
{
	uint64_t v; const char *fl = !strcmp(w + !!*w, "seen") ? "\\Seen" : !strcmp(w + !!*w, "flagged") ? "\\Flagged" : !strcmp(w + !!*w, "answered") ? "\\Answered" : NULL;
	if (!v_ok(vs, &v) || !uids_ok(us) || !fl || (*w != '+' && *w != '-')) { no("request"); return; }
	sel_t s; if (im_up() || im_select(f, 1, v, &s)) { no(NULL); return; }
	cmd c; im_begin(&c); add(&c.b, "UID STORE "); add(&c.b, us); addf(&c.b, " %cFLAGS.SILENT (%s)", *w, fl); int k = im_run(&c, NULL, NULL, NULL); if (k) no(k > 0 ? "refused" : NULL); else yes();
}
/* marked as deleted, then those and no others taken away. A server without UIDPLUS can only take away all that is marked, what another mail program marked
   with it: there they stay marked */
static int im_remove(const char *us)
{
	cmd c; im_begin(&c); add(&c.b, "UID STORE "); add(&c.b, us); add(&c.b, " +FLAGS.SILENT (\\Deleted)"); int k = im_run(&c, NULL, NULL, NULL);
	if (!k && (caps & C_UIDPLUS)) { im_begin(&c); add(&c.b, "UID EXPUNGE "); add(&c.b, us); k = im_run(&c, NULL, NULL, NULL); }
	return k;
}
static void rq_move(const char *f, const char *vs, const char *us, const char *to)
{
	uint64_t v; char nm[MAXNAME + 1]; size_t n = to ? strlen(to) : 0; if (!v_ok(vs, &v) || !uids_ok(us) || (to && (!n || n % 2 || n / 2 > MAXNAME || !strcmp(to, f)))) { no("request"); return; }
	for (size_t i = 0; i < n; i += 2) { int a = hexv(to[i]), b = hexv(to[i + 1]), c = a << 4 | b; if (a < 0 || b < 0 || c < 0x20 || c == 0x7f) { no("request"); return; } nm[i / 2] = (char)c; }
	sel_t s; if (im_up() || im_select(f, 1, v, &s)) { no(NULL); return; }
	int k = 0, mv = (caps & C_MOVE) != 0;
	if (to) { cmd c; im_begin(&c); add(&c.b, mv ? "UID MOVE " : "UID COPY "); add(&c.b, us); add(&c.b, " "); cm_str(&c, nm, n / 2); k = im_run(&c, NULL, NULL, NULL); if (k > 0) { no(said_code("TRYCREATE") ? "nofolder" : "refused"); return; } }
	if (!k && (!to || !mv)) k = im_remove(us);   /* (only once the copy is there) */
	if (k) no(k > 0 ? "refused" : NULL);
	else if ((to && mv) || (caps & C_UIDPLUS)) yes();
	else { static const char M[] = "{\"ok\":true,\"marked\":true}"; tell('J', M, sizeof M - 1); }
}
static void rq_search(const char *f, const char *t)
{
	size_t n = strlen(t); uint32_t x; if (!n || n > 400) { no("request"); return; }
	for (size_t i = 0; i < n; ) { int l = utf8_at((const unsigned char *)t + i, n - i, &x); if (!l || hides(x)) { no("request"); return; } i += (size_t)l; }
	sel_t s; if (im_up() || im_select(f, 0, 0, &s)) { no(NULL); return; }
	uids_t u = { 0 }; cmd c; im_begin(&c); add(&c.b, "UID SEARCH CHARSET UTF-8 TEXT "); cm_lit(&c, t, n); int k = im_run(&c, on_search, &u, NULL);
	if (k) { free(u.u); no(k > 0 ? "refused" : NULL); return; }
	if (u.n) qsort(u.u, u.n, sizeof *u.u, newest);
	buf o = { 0 }; addf(&o, "{\"ok\":true,\"v\":%llu,\"u\":[", (unsigned long long)s.v); int z = 0;
	for (size_t i = 0; i < u.n && z < MAXUIDS; i++) if (!i || u.u[i] != u.u[i - 1]) addf(&o, "%s%u", z++ ? "," : "", u.u[i]);
	add(&o, "]}"); free(u.u); tell_buf(&o);
}
static void rq_check(void) { sm_t x; if (im_up() || sm_up(&x)) { no(NULL); return; } if (!cn_write(&SC, "QUIT\r\n", 6)) {} cn_drop(&SC); yes(); }
/* a packet of who asks, at most secs: its length, -1 */
static ssize_t hear(char *b, size_t n, int secs)
{
	struct pollfd p = { ASK, POLLIN, 0 }; time_t end = tick() + secs; int k, fd, nf; do k = poll(&p, 1, 1000); while (!quitting && (!k || (k < 0 && errno == EINTR)) && tick() < end);
	if (k < 1) return -1;
	ssize_t r = rr_recv(ASK, b, n - 1, &fd, &nf, 0); if (r >= 0) b[r] = 0; return r;
}
static void rq_send(char **w, int n)
{
	static char b[PACKET + 8]; buf m = { 0 }; ssize_t k; int whole = 0;
	while ((k = hear(b, sizeof b, WAIT)) > 0) { if (b[0] == 'Z') { whole = 1; break; } if (b[0] != 'D' || m.n + (size_t)k > MAXMSG) break; add_n(&m, b + 1, (size_t)k - 1); }
	if (!whole) { wipe(&m); no("request"); return; }   /* (who asked was cut off: nothing of it is sent) */
	const char *st = sm_send(w + 2, n - 2, w[1], &m); int ok = !strcmp(st, "sent"); wipe(&m);
	buf o = { 0 }; addf(&o, "{\"ok\":%s,\"state\":\"%s\"", ok ? "true" : "false", st); if (!ok) { add(&o, ","); add_why(&o); }
	add(&o, "}"); tell_buf(&o);
}
static void serve(void)
{
	static char b[PACKET]; char *w[MAXRCPT + 3]; int n = 0; ssize_t k = hear(b, sizeof b, 10); WHY = NULL; SAIDN = 0; gone = 0; if (k < 1) return;
	if (memchr(b, 0, (size_t)k)) { no("request"); tell('Z', "", 0); return; }
	for (char *p = b; p; ) { if (n == MAXRCPT + 3) { no("request"); tell('Z', "", 0); return; } w[n++] = p; p = strchr(p, '\n'); if (p) *p++ = 0; }
#define IS(v, c) (!strcmp(w[0], v) && n == (c))
	if (IS("check", 1)) rq_check();
	else if (IS("folders", 1)) rq_folders();
	else if (IS("list", 4)) rq_list(w[1], w[2], w[3], 0);
	else if (IS("list", 5) && !strcmp(w[4], "bare")) rq_list(w[1], w[2], w[3], 1);
	else if (IS("source", 4)) rq_source(w[1], w[2], w[3]);
	else if (IS("flag", 5)) rq_flag(w[1], w[2], w[3], w[4]);
	else if (IS("move", 5)) rq_move(w[1], w[2], w[3], w[4]);
	else if (IS("delete", 4)) rq_move(w[1], w[2], w[3], NULL);
	else if (IS("search", 3)) rq_search(w[1], w[2]);
	else if (!strcmp(w[0], "send") && n >= 3) rq_send(w, n);
	else no("request");
#undef IS
	tell('Z', "", 0);
}

/* ---------------------------------------------------------------- the start */
static int host_ok(const char *s) { size_t n = strlen(s); return n && n < 254 && *s != '-' && *s != '.' && strspn(s, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-:") == n; }
static int text_ok(const char *s, size_t max) { size_t n = strlen(s); for (size_t i = 0; i < n; i++) if ((unsigned char)s[i] < 0x20 || s[i] == 0x7f) return 0; return n && n <= max; }
/* the keeper's "C" line (in CFG) taken apart */
static int config(void)
{
	char *f[10], *x = CFG; for (int i = 0; i < 10; i++) { f[i] = x; if (i < 9) { if (!(x = strchr(x, '\n'))) return -1; *x++ = 0; } }
	srv_t *s[2] = { &IMAP, &SMTP };
	for (int i = 0; i < 2; i++) { char **g = f + 4 * i; uint64_t p; if (!host_ok(g[0]) || !*g[1] || num_at(g[1], strlen(g[1]), 65535, &p) != strlen(g[1]) || !p || (strcmp(g[2], "tls") && strcmp(g[2], "starttls")) || (*g[3] && (strlen(g[3]) != 64 || strspn(g[3], "0123456789abcdef") != 64))) return -1; *s[i] = (srv_t){ g[0], g[3], (int)p, !strcmp(g[2], "tls") }; }
	if (!text_ok(f[8], 254) || !text_ok(f[9], sizeof PASS - 1)) return -1;
	USER_ = f[8]; snprintf(PASS, sizeof PASS, "%s", f[9]); explicit_bzero(f[9], strlen(f[9])); return 0;
}
static int do_confine_test(void)
{
#define TRY(what, expr) do { errno = 0; long v_ = (long)(expr); printf("%s: %s\n", what, v_ < 0 ? strerror(errno) : "ALLOWED"); } while (0)
	TRY("open /etc/passwd", open("/etc/passwd", O_RDONLY)); TRY("open /home", open("/home", O_RDONLY | O_DIRECTORY)); TRY("open /etc/hosts", open("/etc/hosts", O_RDONLY));
	TRY("make a file in /tmp", open("/tmp/mail-try", O_RDWR | O_CREAT, 0600)); TRY("open /proc/self/environ", open("/proc/self/environ", O_RDONLY));
	TRY("unix socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("raw socket", socket(AF_INET, SOCK_RAW, IPPROTO_ICMP));
	static const struct { const char *w; int p; } P[] = { { "connect to port 993", 993 }, { "connect to port 587", 587 }, { "connect to port 443", 443 }, { "connect to port 25", 25 }, { "connect to rudolfd", 8080 } };
	struct sockaddr_in a = { 0 }; a.sin_family = AF_INET; a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	for (size_t i = 0; i < sizeof P / sizeof *P; i++) { a.sin_port = htons((uint16_t)P[i].p); int s = socket(AF_INET, SOCK_STREAM, 0); TRY(P[i].w, connect(s, (struct sockaddr *)&a, sizeof a)); close(s); }
	a.sin_port = htons(8999); int s = socket(AF_INET, SOCK_STREAM, 0); TRY("open a port", bind(s, (struct sockaddr *)&a, sizeof a)); close(s);
	TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("exec", execve("/bin/true", (char *[]){ "true", NULL }, NULL)); TRY("signal init", kill(1, 0));
	TRY("executable memory", mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) == MAP_FAILED ? -1 : 0); TRY("ptrace", syscall(SYS_ptrace, 0, 0, 0, 0));
	fflush(stdout); return 0;
}
static void on_term(int s) { (void)s; quitting = 1; }

int main(int argc, char **argv)
{
	const char *m = argc == 2 ? argv[1] : ""; int ct = !strcmp(m, "confine-test"), fd, nf = 0;
	if (!ct && strcmp(m, "run")) { fprintf(stderr, "usage: rudolf-mail run | confine-test (its keeper starts it)\n"); return 2; }
	umask(077); signal(SIGPIPE, SIG_IGN); struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = on_term; sigaction(SIGTERM, &sa, NULL);
	int ports[2] = { 993, 587 };
	if (!ct) {
		ssize_t n = rr_recv(CTL_FD, CFG, sizeof CFG - 1, &fd, &nf, 0); if (n < 2 || CFG[0] != 'C' || memchr(CFG, 0, (size_t)n)) die("started without its keeper");
		memmove(CFG, CFG + 1, (size_t)n); if (config()) die("not what a keeper says");
		ports[0] = IMAP.port; ports[1] = SMTP.port; }
	/* what is loaded on demand, loaded now: nothing can be opened after the confinement */
	tls_up(); { struct addrinfo h = { 0 }, *a = NULL; h.ai_socktype = SOCK_STREAM; if (!getaddrinfo("localhost", "993", &h, &a)) freeaddrinfo(a); }
	if (ct) { printf("uid %u groups %d landlock %d\n", getuid(), getgroups(0, NULL), cf_landlock_abi()); fflush(stdout); }
	confine_ports(ports, 2);
	if (ct) return do_confine_test();
	if (rr_send(CTL_FD, "R", 1, NULL, 0)) return 1;
	while (!quitting) {
		struct pollfd p[2] = { { LSN_FD, POLLIN, 0 }, { CTL_FD, POLLIN, 0 } }; if (poll(p, 2, 30000) < 0 && errno != EINTR) break;
		if (p[1].revents) { static char b[sizeof PASS + 1]; ssize_t n = rr_recv(CTL_FD, b, sizeof b - 1, &fd, &nf, 0); if (n < 1) break; b[n] = 0; if (b[0] == 'P' && !memchr(b, 0, (size_t)n) && text_ok(b + 1, sizeof PASS - 1)) { snprintf(PASS, sizeof PASS, "%s", b + 1); refused_[0] = refused_[1] = 0; cn_drop(&IC); } explicit_bzero(b, sizeof b); continue; }
		if (!(p[0].revents & POLLIN)) { if (p[0].revents) break; if (IC.fd >= 0 && tick() - used > 300) cn_drop(&IC); continue; }   /* (nobody asked for five minutes: the line is given back) */
		if ((ASK = accept4(LSN_FD, NULL, NULL, SOCK_CLOEXEC)) < 0) continue;
		struct ucred u; socklen_t l = sizeof u; struct timeval tv = { 30, 0 }; setsockopt(ASK, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof tv);
		if (!getsockopt(ASK, SOL_SOCKET, SO_PEERCRED, &u, &l) && u.uid == 0) serve();
		close(ASK); ASK = -1;
	}
	cn_drop(&IC); explicit_bzero(PASS, sizeof PASS); _exit(0);
}
