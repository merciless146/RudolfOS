/*
 * rudolf-davfs - a cloud's files as a folder, confined (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 20, item 8: WebDAV and Nextcloud).
 *
 * The one program that talks to a cloud. A cloud is somebody else's computer: what it answers (names, sizes, dates, whole lists,
 * Nextcloud's sign-in answers) is read only here, never in rudolfd, the page or the account's programs:
 *   - started by the drives helper's cloud-open (rudolf-drives-cloud.inc) as a user of its own (davfs, 957, no groups, no
 *     capabilities, no_new_privs), never as root and never as the account: taken over by a hostile server, it reaches that server
 *     and nothing of the account's but the one sign-in it was handed;
 *   - descriptor 3 is the mount (/dev/fuse, mounted by the helper at /media/cloud-NAME for the signed-in account alone: the kernel
 *     lets no other user in, root included, as allow_other is never given);
 *   - descriptor 4 is the helper (a socket pair): it sends "O UID GID" and then "A" with the address, the name and the password
 *     (never an argument, the environment or a file); asked "S" it answers with an empty file of the account's encrypted home that
 *     has no name (O_TMPFILE), where a file on its way waits; told "J{...}" it keeps the state for rudolfd. This program can make
 *     no file itself;
 *   - before the network is touched it confines itself, for good (confine() below): Landlock with no file but the name service's
 *     five (/etc/hosts, resolv.conf, nsswitch.conf, gai.conf, host.conf), TCP only to the cloud's own port and DNS's; seccomp with
 *     a list of system calls (no exec, no new process, threads only, sockets for the internet and the name service only, no
 *     memory made executable). Not behind rudolfd's confinement switch: it reads strangers' data, so it is always on.
 * HTTPS only, the certificate checked against the system's authorities (a self-signed one is refused, and said: "certificate"),
 * TLS 1.2 or newer, no redirect followed, no proxy, Basic sign-in sent only to the address the account gave.
 *
 *   rudolf-davfs mount                       the folder (descriptors 3 and 4, from the drives helper)
 *   rudolf-davfs probe URL                   (name and password on standard input, a line each) whether URL is a WebDAV folder
 *                                            this sign-in opens: {"ok":true,"total":N,"free":N} or {"ok":false,"why":W,"code":N},
 *                                            W one of password, denied, notdav, notfound, noanswer, certificate, name, http, proto
 *   rudolf-davfs login-start URL             Nextcloud's sign-in through the browser (Login Flow v2): {"ok":true,"login":ADDRESS,
 *                                            "endpoint":E,"token":T}; ADDRESS opened in Oracle, E and T kept by rudolfd
 *   rudolf-davfs login-poll ENDPOINT         (the token on standard input) {"ok":true,"done":false}, or once the account's owner
 *                                            said yes in the browser {"ok":true,"done":true,"server","user","password"}: an app
 *                                            password of its own, which Nextcloud can take back, never the account's password
 *   rudolf-davfs revoke SERVER               (name and app password on standard input) the app password given back (Remove)
 *   rudolf-davfs confine-test URL            confined as for URL, then says what it was refused (the tests)
 * Every address given (and every one Nextcloud answers with) must be https:// and, for Nextcloud's, on the same server.
 *
 * What is in the folder: the cloud's folders and files. Names are the server's, made harmless ("/" and control characters replaced,
 * "." and ".." renamed, two of a name told apart); there are never links, devices or programs to run (the mount refuses them too).
 *   reading   in pieces (Range), 4 MB at a time, the last four kept; a server that sends whole files: into a file without a name
 *   writing   a file waits in such a file until it is closed, then is sent whole (PUT); the close says whether it arrived. A name
 *             ending in .rudolf-tmp (File Explorer's, until a file is whole) is sent when it gets its own name
 *   not kept  a file's own date (the server gives what is sent the time it arrived), an owner, a mode
 * One request at a time; what is known of the folders answers meanwhile. A folder's list is read again after 10 seconds.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#define FUSE_USE_VERSION 314
#include <fuse_lowlevel.h>
#include <ctype.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <locale.h>
#include <netdb.h>
#include <pthread.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/uio.h>
#include <time.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <linux/netlink.h>
#include "rudolf-root.h"      /* (rr_send, rr_recv: descriptors over the helper's socket) */
#include "rudolf-confine.h"

#define FUSE_FD 3
#define CTL_FD 4
#define MAXNODES 400000
#define WIN (4u << 20)         /* (a piece read from the server) */
#define NWIN 4
#define FRESH 10               /* seconds a folder's list is good for when it is opened again */
#define FRESH_MISS 20          /* ... and when a name is not found in it */
#define SPARE (64u << 20)      /* what a file on its way leaves free on the computer's disk */
#define MAXLIST (64u << 20)    /* the longest folder's list taken (PROPFIND's answer) */
#define MAXSMALL (1u << 20)    /* the longest other answer read (a sign-in's, an error's) */

static volatile sig_atomic_t quitting;
static struct fuse_session *SE;
static void die(const char *fmt, ...) __attribute__((format(printf, 1, 2), noreturn));
static void die(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); fputs("davfs: ", stderr); vfprintf(stderr, fmt, a); fputc('\n', stderr); va_end(a); exit(1);
}

/* ---------------------------------------------------------------- the address */
typedef struct { char host[256], hostport[300], base[1200], origin[600]; int port; } durl;
/* https://HOST[:PORT][/PATH]: printable, no space, quote, backslash or fragment; no name and password in it. 0 or -1 */
static int url_parse(const char *u, durl *o)
{
	memset(o, 0, sizeof *o);
	if (!u || strncasecmp(u, "https://", 8) || strlen(u) > 1000) return -1;
	for (const unsigned char *c = (const unsigned char *)u; *c; c++) if (*c <= 0x20 || *c >= 0x7f || strchr("\"'\\<>`#{}|^", *c)) return -1;
	const char *h = u + 8, *e = h + strcspn(h, "/?"), *at = memchr(h, '@', (size_t)(e - h));
	if (at || e == h || (size_t)(e - h) >= sizeof o->hostport) return -1;
	snprintf(o->hostport, sizeof o->hostport, "%.*s", (int)(e - h), h);
	for (char *c = o->hostport; *c; c++) *c = (char)tolower((unsigned char)*c);
	char *colon = o->hostport[0] == '[' ? strstr(o->hostport, "]:") : strrchr(o->hostport, ':');
	if (colon && o->hostport[0] == '[') colon++;
	if (colon && strchr(o->hostport, ':') == colon) { char *x; long p = strtol(colon + 1, &x, 10); if (*x || p < 1 || p > 65535) return -1; o->port = (int)p; snprintf(o->host, sizeof o->host, "%.*s", (int)(colon - o->hostport), o->hostport); }
	else if (o->hostport[0] == '[' && o->hostport[strlen(o->hostport) - 1] == ']') { o->port = 443; snprintf(o->host, sizeof o->host, "%s", o->hostport); }
	else if (!strchr(o->hostport, ':')) { o->port = 443; snprintf(o->host, sizeof o->host, "%s", o->hostport); }
	else return -1;
	if (!*o->host) return -1;
	if (o->host[0] != '[') for (const char *c = o->host; *c; c++) if (!isalnum((unsigned char)*c) && !strchr(".-_", *c)) return -1;
	if (*e == '?') return -1;   /* (a folder's address has no question in it) */
	snprintf(o->origin, sizeof o->origin, "https://%s", o->hostport);
	snprintf(o->base, sizeof o->base, "%s", *e ? e : "/");
	if (o->base[strlen(o->base) - 1] != '/') { size_t l = strlen(o->base); if (l + 1 >= sizeof o->base) return -1; o->base[l] = '/'; o->base[l + 1] = 0; }
	if (strstr(o->base, "/../") || strstr(o->base, "/./") || strstr(o->base, "//")) return -1;
	return 0;
}
static int same_server(const durl *a, const durl *b) { return !strcmp(a->hostport, b->hostport) || (!strcmp(a->host, b->host) && a->port == b->port); }

/* ---------------------------------------------------------------- HTTP (libcurl, loaded before the confinement) */
typedef void CURL; struct curl_slist;
struct curl_blob { void *data; size_t len; unsigned int flags; };
static struct {
	void *h;
	int (*global_init)(long); CURL *(*init)(void); int (*setopt)(CURL *, int, ...); int (*perform)(CURL *); int (*getinfo)(CURL *, int, ...);
	void (*reset)(CURL *); const char *(*strerror)(int); struct curl_slist *(*sl_append)(struct curl_slist *, const char *); void (*sl_free)(struct curl_slist *);
} C;
/* (curl.h's numbers: the base layer has the library, not its headers) */
enum { O_WRITEDATA = 10001, O_URL = 10002, O_PROXY = 10004, O_RANGE = 10007, O_READDATA = 10009, O_WRITEFUNCTION = 20011, O_READFUNCTION = 20012,
	O_POSTFIELDS = 10015, O_USERAGENT = 10018, O_LOW_SPEED_LIMIT = 19, O_LOW_SPEED_TIME = 20, O_HTTPHEADER = 10023, O_HEADERDATA = 10029, O_SSLVERSION = 32,
	O_CUSTOMREQUEST = 10036, O_NOPROGRESS = 43, O_NOBODY = 44, O_UPLOAD = 46, O_FOLLOWLOCATION = 52, O_XFERINFODATA = 10057, O_CAINFO = 10065, O_CONNECTTIMEOUT = 78,
	O_HEADERFUNCTION = 20079, O_HTTPGET = 80, O_CAPATH = 10097, O_NOSIGNAL = 99, O_HTTPAUTH = 107, O_INFILESIZE_LARGE = 30115, O_POSTFIELDSIZE_LARGE = 30120,
	O_USERNAME = 10173, O_PASSWORD = 10174, O_NOPROXY = 10177, O_TCP_KEEPALIVE = 213, O_XFERINFOFUNCTION = 20219, O_CAINFO_BLOB = 40309, O_PROTOCOLS_STR = 10318,
	O_REDIR_PROTOCOLS_STR = 10319, I_RESPONSE_CODE = 0x200002 };
#define CA_FILE "/etc/ssl/certs/ca-certificates.crt"
static char *CA; static size_t CAN;   /* (the authorities, read before the confinement) */
static CURL *H;
static int curl_up(void)
{
	if (C.h) return 1;
	if (!(C.h = dlopen("libcurl.so.4", RTLD_NOW))) return 0;
	C.global_init = dlsym(C.h, "curl_global_init"); C.init = dlsym(C.h, "curl_easy_init"); C.setopt = dlsym(C.h, "curl_easy_setopt");
	C.perform = dlsym(C.h, "curl_easy_perform"); C.getinfo = dlsym(C.h, "curl_easy_getinfo"); C.reset = dlsym(C.h, "curl_easy_reset");
	C.strerror = dlsym(C.h, "curl_easy_strerror"); C.sl_append = dlsym(C.h, "curl_slist_append"); C.sl_free = dlsym(C.h, "curl_slist_free_all");
	if (!C.global_init || !C.init || !C.setopt || !C.perform || !C.getinfo || !C.reset || !C.sl_append || !C.sl_free || C.global_init(3L /* ALL */)) { C.h = NULL; return 0; }
	const char *ca = CA_FILE;
#ifdef DAVFS_TEST
	if (getenv("RUDOLF_DAVFS_CA")) ca = getenv("RUDOLF_DAVFS_CA");   /* (the host test's own authority) */
#endif
	int f = open(ca, O_RDONLY | O_CLOEXEC); struct stat st;
	if (f >= 0 && !fstat(f, &st) && st.st_size > 0 && st.st_size < (16 << 20) && (CA = malloc((size_t)st.st_size))) { ssize_t r = read(f, CA, (size_t)st.st_size); CAN = r > 0 ? (size_t)r : 0; }
	if (f >= 0) close(f);
	if (!CAN) die("no certificate authorities (%s)", ca);
	if (!(H = C.init())) return 0;
	return 1;
}
/* what a request sends and takes */
typedef struct { char *b; size_t n, c, max; int over; } mem;
typedef struct { int fd; uint64_t n, max; } way;   /* (a file on its way: counted, so a server that sends more than it said fills nothing) */
typedef struct { mem *m; way *w; int stop_at; size_t skip; } sink;
static int mem_add(mem *m, const void *p, size_t n)
{
	if (m->n + n > m->max) { m->over = 1; return -1; }
	if (m->n + n + 1 > m->c) { size_t c = (m->n + n + 1) * 2; if (c > m->max + 1) c = m->max + 1; char *b = realloc(m->b, c); if (!b) return -1; m->b = b; m->c = c; }
	memcpy(m->b + m->n, p, n); m->n += n; m->b[m->n] = 0; return 0;
}
static int way_write(way *w, const void *p, size_t n)
{
	const char *c = p;
	if (w->n + n > w->max) return -1;
	while (n) { ssize_t k = write(w->fd, c, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return -1; c += k; n -= (size_t)k; w->n += (uint64_t)k; }
	return 0;
}
static size_t wcb(char *p, size_t s, size_t n, void *u)
{
	sink *k = u; size_t l = s * n;
	if (k->m) return mem_add(k->m, p, l) ? 0 : l;
	if (k->w) return way_write(k->w, p, l) ? 0 : l;
	return l;
}
typedef struct { int fd; uint64_t off, size; } src;
static size_t rcb(char *p, size_t s, size_t n, void *u)
{
	src *r = u; size_t want = s * n; if (r->off >= r->size) return 0;
	if ((uint64_t)want > r->size - r->off) want = (size_t)(r->size - r->off);
	ssize_t k; do k = pread(r->fd, p, want, (off_t)r->off); while (k < 0 && errno == EINTR);
	if (k <= 0) return 0x10000000;   /* (CURL_READFUNC_ABORT) */
	r->off += (uint64_t)k; return (size_t)k;
}
static int xcb(void *u, long long a, long long b, long long c, long long d) { (void)u; (void)a; (void)b; (void)c; (void)d; return quitting ? 1 : 0; }
static char NETERR[200]; static int NETCODE; static volatile int net_bad;   /* (a request that reached nothing: the watcher asks again at once) */
/* one request to URL (the address whole, already made safe). user/pass: Basic sign-in, NULL for none. Returns the HTTP status, or 0
   when the server was not reached (NETERR, NETCODE: curl's error). The connection is kept for the next */
typedef struct { const char *method, *url, *user, *pass, *range; struct curl_slist *hd; const char *body; size_t blen; src *up; mem *m; way *w; long timeout; } hreq;
static long http(hreq *q)
{
	if (!H) { snprintf(NETERR, sizeof NETERR, "libcurl is missing"); NETCODE = -1; return 0; }
	C.reset(H); NETERR[0] = 0; NETCODE = 0;
	sink k = { q->m, q->w, 0, 0 };
	C.setopt(H, O_URL, q->url); C.setopt(H, O_PROXY, ""); C.setopt(H, O_NOPROXY, "*");
	C.setopt(H, O_PROTOCOLS_STR, "https"); C.setopt(H, O_REDIR_PROTOCOLS_STR, "https"); C.setopt(H, O_FOLLOWLOCATION, 0L);
	C.setopt(H, O_SSLVERSION, 6L /* TLS 1.2 or newer */); C.setopt(H, O_CAPATH, (char *)NULL);
	struct curl_blob ca = { CA, CAN, 0 }; if (C.setopt(H, O_CAINFO_BLOB, &ca)) { snprintf(NETERR, sizeof NETERR, "this libcurl cannot be given its authorities"); NETCODE = -1; return 0; }
	C.setopt(H, O_NOSIGNAL, 1L); C.setopt(H, O_TCP_KEEPALIVE, 1L); C.setopt(H, O_CONNECTTIMEOUT, 20L); C.setopt(H, O_LOW_SPEED_LIMIT, 1L); C.setopt(H, O_LOW_SPEED_TIME, 60L);
	if (q->timeout) C.setopt(H, 13 /* TIMEOUT */, q->timeout);
	C.setopt(H, O_NOPROGRESS, 0L); C.setopt(H, O_XFERINFOFUNCTION, xcb);
	C.setopt(H, O_USERAGENT, "Rudolf OS File Explorer (rudolf-davfs)");
	C.setopt(H, O_WRITEFUNCTION, wcb); C.setopt(H, O_WRITEDATA, &k);
	if (q->user) { C.setopt(H, O_HTTPAUTH, 1L /* Basic */); C.setopt(H, O_USERNAME, q->user); C.setopt(H, O_PASSWORD, q->pass ? q->pass : ""); }
	if (q->hd) C.setopt(H, O_HTTPHEADER, q->hd);
	if (q->range) C.setopt(H, O_RANGE, q->range);
	if (q->up) { C.setopt(H, O_UPLOAD, 1L); C.setopt(H, O_READFUNCTION, rcb); C.setopt(H, O_READDATA, q->up); C.setopt(H, O_INFILESIZE_LARGE, (long long)q->up->size); }
	else if (q->body) { C.setopt(H, O_POSTFIELDS, q->body); C.setopt(H, O_POSTFIELDSIZE_LARGE, (long long)q->blen); }
	if (strcmp(q->method, q->up ? "PUT" : q->body && !strcmp(q->method, "POST") ? "POST" : "GET")) C.setopt(H, O_CUSTOMREQUEST, q->method);
	if (!strcmp(q->method, "HEAD")) C.setopt(H, O_NOBODY, 1L);
	int r = C.perform(H); long code = 0; C.getinfo(H, I_RESPONSE_CODE, &code);
	if (q->user) { C.setopt(H, O_PASSWORD, ""); }
	if (r && !(r == 23 && code)) { NETCODE = r; snprintf(NETERR, sizeof NETERR, "%s", C.strerror ? C.strerror(r) : "the network failed"); if (!code && r != 42 /* (aborted: quitting) */) net_bad = 1; return code; }
	return code;
}
/* curl's error as a word the page knows */
static const char *net_why(void)
{
	switch (NETCODE) {
	case 6: return "name";                                 /* (couldn't resolve host) */
	case 7: case 28: case 52: case 55: case 56: return "noanswer";   /* (couldn't connect, timed out, nothing answered, send or receive failed) */
	case 35: case 51: case 53: case 54: case 58: case 59: case 60: case 64: case 66: case 77: case 80: case 82: case 83: case 90: case 91: return "certificate";
	case 1: return "http";                                 /* (unsupported protocol: not https) */
	default: return "proto";
	}
}

/* ---------------------------------------------------------------- names and addresses */
/* a name as the folder may show it: never "/", a control character, "." or "..", nothing that is not UTF-8; at most 250 bytes */
static void name_ok(const char *s, char *o, size_t on)
{
	size_t k = 0; if (on > 251) on = 251;
	for (const unsigned char *c = (const unsigned char *)(s ? s : ""); *c; ) {
		int l = *c < 0x80 ? 1 : (*c & 0xe0) == 0xc0 && *c >= 0xc2 ? 2 : (*c & 0xf0) == 0xe0 ? 3 : (*c & 0xf8) == 0xf0 && *c <= 0xf4 ? 4 : 0, ok = l > 0;
		for (int i = 1; i < l; i++) if ((c[i] & 0xc0) != 0x80) { ok = 0; break; }
		if (k + (size_t)(ok ? l : 1) + 1 > on) break;
		if (!ok) { o[k++] = '_'; c++; continue; }
		if (l == 1 && (*c < 0x20 || *c == 0x7f || *c == '/')) { o[k++] = '_'; c++; continue; }
		memcpy(o + k, c, (size_t)l); k += (size_t)l; c += l;
	}
	o[k] = 0;
	if (!k || !strcmp(o, ".") || !strcmp(o, "..")) snprintf(o, on, "_%u", (unsigned)k);
}
/* percent-encoded: every byte but A-Z a-z 0-9 - . _ ~ (and "/" when keep_slash) */
static int pct_enc(const char *s, char *o, size_t on, int keep_slash)
{
	static const char X[] = "0123456789ABCDEF"; size_t k = 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) {
		if (isalnum(*c) || strchr("-._~", *c) || (keep_slash && *c == '/')) { if (k + 2 > on) return -1; o[k++] = (char)*c; }
		else { if (k + 4 > on) return -1; o[k++] = '%'; o[k++] = X[*c >> 4]; o[k++] = X[*c & 15]; }
	}
	if (k + 1 > on) return -1;
	o[k] = 0; return 0;
}
static int hexv(int c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
/* percent-decoded, n bytes of s; a zero byte (%00) refused */
static int pct_dec(const char *s, size_t n, char *o, size_t on)
{
	size_t k = 0;
	for (size_t i = 0; i < n; i++) {
		int c = (unsigned char)s[i];
		if (c == '%' && i + 2 < n && hexv(s[i + 1]) >= 0 && hexv(s[i + 2]) >= 0) { c = hexv(s[i + 1]) * 16 + hexv(s[i + 2]); i += 2; }
		if (!c || k + 1 >= on) return -1;
		o[k++] = (char)c;
	}
	o[k] = 0; return 0;
}

/* ---------------------------------------------------------------- the files: numbers that stay the same while it is open */
typedef struct {
	int on;                    /* it is on the server (0: made here, not sent yet) */
	int parent, dir, dead;
	char *name, *raw;          /* as shown; as the server names it, when that differs */
	uint64_t size; time_t mtime;
	time_t loaded;             /* (a folder) when its list was read; 0: never */
	int *kid, nkid, ckid;
	int next;                  /* (the table by name) */
	int spool, dirty, opens, refused;   /* the nameless file that holds it; written since it was sent; how many have it open; the server did not take it */
} node;
static node *N[MAXNODES]; static int nN;   /* (never moved or freed, so a number once given can be looked at without T) */
#define NH 65536
static int Hh[NH];
static pthread_mutex_t T = PTHREAD_MUTEX_INITIALIZER;   /* the table above: never held while the server is asked */
static pthread_mutex_t U = PTHREAD_MUTEX_INITIALIZER;   /* the server: one conversation; taken before T, never after */
static pthread_mutex_t Cm = PTHREAD_MUTEX_INITIALIZER;  /* the helper's socket */
static int ready, can_write = 1;
static uint64_t tot_total, tot_free;
static durl U0; static char USER_[260], PASS_[1100];

static unsigned hash(int parent, const char *s) { unsigned h = 2166136261u ^ (unsigned)parent * 16777619u; for (; *s; s++) h = (h ^ (unsigned char)*s) * 16777619u; return h % NH; }
static int find(int parent, const char *name)
{
	for (int i = Hh[hash(parent, name)]; i >= 0; i = N[i]->next) if (N[i]->parent == parent && !strcmp(N[i]->name, name)) return i;
	return -1;
}
static void unlink_hash(int i) { int *p = &Hh[hash(N[i]->parent, N[i]->name)]; while (*p >= 0 && *p != i) p = &N[*p]->next; if (*p == i) *p = N[i]->next; }
static void link_hash(int i) { unsigned h = hash(N[i]->parent, N[i]->name); N[i]->next = Hh[h]; Hh[h] = i; }
static int kid_add(int d, int i)
{
	node *p = N[d];
	if (p->nkid == p->ckid) { int c = p->ckid ? p->ckid * 2 : 16; int *k = realloc(p->kid, (size_t)c * sizeof *k); if (!k) return -1; p->kid = k; p->ckid = c; }
	p->kid[p->nkid++] = i; return 0;
}
static void kid_del(int d, int i) { node *p = N[d]; for (int k = 0; k < p->nkid; k++) if (p->kid[k] == i) { p->kid[k] = p->kid[--p->nkid]; return; } }
static int node_new(int parent, const char *name)
{
	if (nN >= MAXNODES) return -1;
	node *n = calloc(1, sizeof *n); if (!n || !(n->name = strdup(name))) { free(n); return -1; }
	n->parent = parent; n->spool = -1; N[nN] = n;
	if (parent >= 0) { if (kid_add(parent, nN)) { free(n->name); free(n); return -1; } link_hash(nN); }
	return nN++;
}
/* (gone from the folder; its number is never used again, so a program that still has it open finds it gone) */
static void node_kill(int i)
{
	node *n = N[i]; if (n->dead) return;
	for (int k = n->nkid; k-- > 0; ) node_kill(n->kid[k]);
	unlink_hash(i); kid_del(n->parent, i); n->dead = 1; n->dirty = 0;
	if (n->spool >= 0 && !n->opens) { close(n->spool); n->spool = -1; }
}
/* the server's whole address of node i (T held or the table not changing: U held): its folder's path, each name encoded */
static int node_url(int i, char *o, size_t on)
{
	int chain[512], k = 0;
	for (int p = i; p > 0 && k < 512; p = N[p]->parent) chain[k++] = p;
	if (k >= 512) return -1;
	size_t L = (size_t)snprintf(o, on, "%s%s", U0.origin, U0.base); if (L >= on) return -1;
	while (k-- > 0) {
		node *n = N[chain[k]]; if (pct_enc(n->raw ? n->raw : n->name, o + L, on - L, 0)) return -1;
		L += strlen(o + L); if (n->dir) { if (L + 2 > on) return -1; o[L++] = '/'; o[L] = 0; }
	}
	return 0;
}
/* the address of NAME in folder d (not in the table yet) */
static int child_url(int d, const char *name, int dir, char *o, size_t on)
{
	if (node_url(d, o, on)) return -1;
	size_t L = strlen(o); if (pct_enc(name, o + L, on - L, 0)) return -1;
	L += strlen(o + L); if (dir) { if (L + 2 > on) return -1; o[L++] = '/'; o[L] = 0; }
	return 0;
}

/* ---------------------------------------------------------------- the helper */
static void jstr(char *o, size_t n, const char *s)
{
	size_t k = 0; if (n < 3) { if (n) o[0] = 0; return; } o[k++] = '"';
	for (const unsigned char *c = (const unsigned char *)s; *c && k + 8 < n; c++) { if (*c == '"' || *c == '\\') { o[k++] = '\\'; o[k++] = (char)*c; } else if (*c >= 0x20 && *c != 0x7f) o[k++] = (char)*c; }
	o[k++] = '"'; o[k] = 0;
}
static void say(const char *state, const char *why)
{
	static char last[1200]; char b[1200], q[700]; size_t k = 1; b[0] = 'J';
	k += (size_t)snprintf(b + k, sizeof b - k, "{\"state\":\"%s\",\"write\":%s", state, can_write ? "true" : "false");
	if (why && *why) { jstr(q, sizeof q, why); k += (size_t)snprintf(b + k, sizeof b - k, ",\"why\":%s", q); }
	pthread_mutex_lock(&T); if (tot_total) k += (size_t)snprintf(b + k, sizeof b - k, ",\"total\":%" PRIu64 ",\"free\":%" PRIu64, tot_total, tot_free); pthread_mutex_unlock(&T);
	k += (size_t)snprintf(b + k, sizeof b - k, "}");
	pthread_mutex_lock(&Cm);
	if (strcmp(b, last)) { memcpy(last, b, k + 1); if (rr_send(CTL_FD, b, k, NULL, 0)) {} }
	pthread_mutex_unlock(&Cm);
}
/* an empty file without a name, in the account's home; -1 with errno */
static int spool_new(void)
{
	char b[8]; int fd = -1, n = 0; pthread_mutex_lock(&Cm);
	if (!rr_send(CTL_FD, "S", 1, NULL, 0)) { if (rr_recv(CTL_FD, b, sizeof b, &fd, &n, 1) < 1 || n != 1) fd = -1; }
	pthread_mutex_unlock(&Cm);
	if (fd < 0) errno = ENOSPC;
	return fd;
}
static int room_for(int fd, uint64_t size)
{
	struct statvfs v; if (fstatvfs(fd, &v)) return 1;
	return (uint64_t)v.f_bavail * v.f_frsize > size + SPARE;
}

/* ---------------------------------------------------------------- WebDAV's answers (PROPFIND's multistatus, XML) */
typedef struct { char *name, *raw; int dir; uint64_t size; time_t mtime; } item;
typedef struct { item *v; int n, c; int self; uint64_t q_avail, q_used; int has_q; } items;
static void items_free(items *L) { for (int i = 0; i < L->n; i++) { free(L->v[i].name); free(L->v[i].raw); } free(L->v); memset(L, 0, sizeof *L); }
static int item_add(items *L, const char *raw, int dir, uint64_t size, time_t mt)
{
	if (L->n >= MAXNODES) return -1;
	if (L->n == L->c) { int c = L->c ? L->c * 2 : 64; item *v = realloc(L->v, (size_t)c * sizeof *v); if (!v) return -1; L->v = v; L->c = c; }
	char nm[260]; name_ok(raw, nm, sizeof nm);
	item *x = &L->v[L->n]; memset(x, 0, sizeof *x); if (!(x->name = strdup(nm)) || !(x->raw = strdup(raw))) { free(x->name); return -1; }
	x->dir = dir; x->size = size; x->mtime = mt; L->n++; return 0;
}
/* XML's text, its five entities and character numbers decoded (in place) */
static void xml_text(char *s)
{
	char *o = s;
	for (char *c = s; *c; ) {
		if (*c != '&') { *o++ = *c++; continue; }
		char *e = strchr(c, ';'); if (!e || e - c > 10) { *o++ = *c++; continue; }
		size_t l = (size_t)(e - c + 1); unsigned long v = 0; int ok = 1;
		if (!strncmp(c, "&amp;", l)) v = '&'; else if (!strncmp(c, "&lt;", l)) v = '<'; else if (!strncmp(c, "&gt;", l)) v = '>'; else if (!strncmp(c, "&quot;", l)) v = '"'; else if (!strncmp(c, "&apos;", l)) v = '\'';
		else if (c[1] == '#') { char *x; v = c[2] == 'x' || c[2] == 'X' ? strtoul(c + 3, &x, 16) : strtoul(c + 2, &x, 10); if (x != e || !v || v > 0x10ffff || (v >= 0xd800 && v < 0xe000)) ok = 0; }
		else ok = 0;
		if (!ok) { *o++ = *c++; continue; }
		if (v < 0x80) *o++ = (char)v;
		else if (v < 0x800) { *o++ = (char)(0xc0 | v >> 6); *o++ = (char)(0x80 | (v & 63)); }
		else if (v < 0x10000) { *o++ = (char)(0xe0 | v >> 12); *o++ = (char)(0x80 | ((v >> 6) & 63)); *o++ = (char)(0x80 | (v & 63)); }
		else { *o++ = (char)(0xf0 | v >> 18); *o++ = (char)(0x80 | ((v >> 12) & 63)); *o++ = (char)(0x80 | ((v >> 6) & 63)); *o++ = (char)(0x80 | (v & 63)); }
		c = e + 1;
	}
	*o = 0;
}
static time_t http_date(const char *s)
{
	struct tm t; memset(&t, 0, sizeof t); while (*s == ' ') s++;
	const char *e = strptime(s, "%a, %d %b %Y %H:%M:%S", &t); if (!e) return 0;
	time_t v = timegm(&t); return v > 0 ? v : 0;
}
/* the segments of an href's path (still encoded), the scheme and server taken off; -1: not one */
static int href_path(const char *h, const char **p)
{
	if (!strncasecmp(h, "https://", 8) || !strncasecmp(h, "http://", 7)) {
		const char *x = strstr(h, "://") + 3; const char *s = strchr(x, '/'); if (!s) return -1;
		char hp[300]; snprintf(hp, sizeof hp, "%.*s", (int)(s - x), x); for (char *c = hp; *c; c++) *c = (char)tolower((unsigned char)*c);
		if (strcmp(hp, U0.hostport) && !(U0.port == 443 && !strncmp(hp, U0.hostport, strlen(U0.hostport)) && !strcmp(hp + strlen(U0.hostport), ":443"))) return -1;   /* (another server's: never) */
		h = s;
	}
	if (*h != '/') return -1;
	*p = h; return 0;
}
/* the decoded segments of FOLDER's path and of HREF compared: HREF is FOLDER itself (1), a child of it whose decoded name goes
   into o (2), or something else (0) */
static int href_rel(const char *folder, const char *href, char *o, size_t on)
{
	const char *a = folder, *b = href;
	for (;;) {
		while (*a == '/') a++;
		while (*b == '/') b++;
		if (!*a) break;
		size_t la = strcspn(a, "/"), lb = strcspn(b, "/"); if (!lb) return 0;
		char da[800], db[800]; if (pct_dec(a, la, da, sizeof da) || pct_dec(b, lb, db, sizeof db) || strcmp(da, db)) return 0;
		a += la; b += lb;
	}
	if (!*b) return 1;
	size_t lb = strcspn(b, "/"); const char *rest = b + lb; while (*rest == '/') rest++;
	if (*rest) return 0;   /* (deeper than one: not asked for) */
	if (pct_dec(b, lb, o, on) || !*o) return 0;
	return 2;
}
/* the multistatus of FOLDER's PROPFIND (Depth 1, or 0 for itself) into L */
static int dav_parse(const char *folder_path, char *x, items *L)
{
	enum { E_NONE, E_HREF, E_LEN, E_MOD, E_QA, E_QU, E_STATUS };
	char stack[16][32]; int sp = 0, field = E_NONE, in_resp = 0, in_ps = 0, in_rt = 0;
	char href[2000] = "", len[40] = "", mod[80] = "", qa[40] = "", qu[40] = "", st[80] = ""; int coll = 0;
	char p_len[40] = "", p_mod[80] = "", p_qa[40] = "", p_qu[40] = ""; int p_coll = 0;
	size_t tl = 0; char tb[2000];
	for (char *c = x; *c; ) {
		if (*c != '<') {
			char *e = strchr(c, '<'); size_t l = e ? (size_t)(e - c) : strlen(c);
			if (field != E_NONE && tl + l < sizeof tb) { memcpy(tb + tl, c, l); tl += l; tb[tl] = 0; }
			c += l; continue;
		}
		if (!strncmp(c, "<?", 2)) { char *e = strstr(c, "?>"); if (!e) break; c = e + 2; continue; }
		if (!strncmp(c, "<!--", 4)) { char *e = strstr(c, "-->"); if (!e) break; c = e + 3; continue; }
		if (!strncmp(c, "<![CDATA[", 9)) { char *e = strstr(c, "]]>"); if (!e) break; size_t l = (size_t)(e - c - 9); if (field != E_NONE && tl + l < sizeof tb) { memcpy(tb + tl, c + 9, l); tl += l; tb[tl] = 0; } c = e + 3; continue; }
		if (!strncmp(c, "<!", 2)) return -EIO;   /* (no DOCTYPE, no entities of the server's own) */
		char *e = c + 1; int quote = 0; while (*e && (quote || *e != '>')) { if (*e == '"' || *e == '\'') quote = quote == *e ? 0 : quote ? quote : *e; e++; }
		if (!*e) break;
		int close_ = c[1] == '/', empty = e[-1] == '/';
		char *nm = c + 1 + close_; size_t nl = strcspn(nm, " \t\r\n/>"); char tag[32]; snprintf(tag, sizeof tag, "%.*s", (int)(nl < 31 ? nl : 31), nm);
		char *colon = strchr(tag, ':'); char *loc = colon ? colon + 1 : tag;
		if (!close_) {
			if (sp < 16) snprintf(stack[sp], sizeof stack[sp], "%s", loc);
			sp++;
			if (!strcmp(loc, "response")) { in_resp = 1; href[0] = len[0] = mod[0] = qa[0] = qu[0] = 0; coll = 0; }
			else if (!strcmp(loc, "propstat")) { in_ps = 1; p_len[0] = p_mod[0] = p_qa[0] = p_qu[0] = st[0] = 0; p_coll = 0; }
			else if (!strcmp(loc, "resourcetype")) in_rt = 1;
			else if (!strcmp(loc, "collection") && in_rt) p_coll = 1;
			field = !in_resp ? E_NONE : !strcmp(loc, "href") && !in_ps ? E_HREF : !in_ps ? E_NONE : !strcmp(loc, "getcontentlength") ? E_LEN : !strcmp(loc, "getlastmodified") ? E_MOD
				: !strcmp(loc, "quota-available-bytes") ? E_QA : !strcmp(loc, "quota-used-bytes") ? E_QU : !strcmp(loc, "status") ? E_STATUS : E_NONE;
			tl = 0; tb[0] = 0;
			if (empty) { sp--; if (!strcmp(loc, "resourcetype")) in_rt = 0; field = E_NONE; }
		} else {
			if (field != E_NONE) {
				xml_text(tb); char *t = tb; while (isspace((unsigned char)*t)) t++; size_t z = strlen(t); while (z && isspace((unsigned char)t[z - 1])) t[--z] = 0;
				switch (field) { case E_HREF: snprintf(href, sizeof href, "%s", t); break; case E_LEN: snprintf(p_len, sizeof p_len, "%s", t); break; case E_MOD: snprintf(p_mod, sizeof p_mod, "%s", t); break;
					case E_QA: snprintf(p_qa, sizeof p_qa, "%s", t); break; case E_QU: snprintf(p_qu, sizeof p_qu, "%s", t); break; case E_STATUS: snprintf(st, sizeof st, "%s", t); break; default: break; }
				field = E_NONE;
			}
			if (sp > 0) sp--;
			if (!strcmp(loc, "resourcetype")) in_rt = 0;
			else if (!strcmp(loc, "propstat")) {
				in_ps = 0; const char *s = strchr(st, ' ');
				if (s && s[1] == '2') { if (*p_len) snprintf(len, sizeof len, "%s", p_len); if (*p_mod) snprintf(mod, sizeof mod, "%s", p_mod); if (*p_qa) snprintf(qa, sizeof qa, "%s", p_qa); if (*p_qu) snprintf(qu, sizeof qu, "%s", p_qu); if (p_coll) coll = 1; }
			} else if (!strcmp(loc, "response") && in_resp) {
				in_resp = 0; const char *hp; char nm2[800];
				if (*href && !href_path(href, &hp)) {
					int rel = href_rel(folder_path, hp, nm2, sizeof nm2);
					char *xx; uint64_t sz = *len ? strtoull(len, &xx, 10) : 0;
					if (rel == 1) { L->self = 1; if (*qa && *qu && qa[0] != '-' && qu[0] != '-') { L->q_avail = strtoull(qa, &xx, 10); L->q_used = strtoull(qu, &xx, 10); L->has_q = 1; } }
					else if (rel == 2 && item_add(L, nm2, coll, coll ? 0 : sz, http_date(mod))) return -ENOMEM;
				}
			}
		}
		c = e + 1;
	}
	return L->self ? 0 : -EIO;
}
/* HTTP's status as an error number */
static int st_errno(long st)
{
	if (st >= 200 && st < 300) return 0;
	switch (st) {
	case 0: return -EIO;
	case 401: return -EACCES; case 403: return -EACCES; case 404: case 409: case 410: return -ENOENT; case 405: return -EPERM; case 412: return -EEXIST;
	case 413: return -EFBIG; case 414: return -ENAMETOOLONG; case 423: return -EBUSY; case 507: return -ENOSPC;
	default: return -EIO;
	}
}
static void auth_failed(long st);
static const char PROPS[] = "<?xml version=\"1.0\" encoding=\"utf-8\"?><d:propfind xmlns:d=\"DAV:\"><d:prop><d:resourcetype/><d:getcontentlength/>"
	"<d:getlastmodified/><d:quota-available-bytes/><d:quota-used-bytes/></d:prop></d:propfind>";
/* (U held) PROPFIND of URL: its list into L */
static int propfind(const char *url, int depth, items *L)
{
	const char *pp; if (href_path(url, &pp)) return -EINVAL;
	struct curl_slist *hd = C.sl_append(NULL, depth ? "Depth: 1" : "Depth: 0"); hd = C.sl_append(hd, "Content-Type: application/xml; charset=utf-8");
	mem m = { NULL, 0, 0, MAXLIST, 0 };
	hreq q = { "PROPFIND", url, USER_, PASS_, NULL, hd, PROPS, sizeof PROPS - 1, NULL, &m, NULL, 0 };
	long st = http(&q); C.sl_free(hd);
	if (st == 401) auth_failed(st);
	int rc = st == 207 ? 0 : st ? st_errno(st) : -EIO; if (!rc && st != 207) rc = -EIO;
	if (!rc) rc = m.over ? -E2BIG : dav_parse(pp, m.b ? m.b : (char *)"", L);
	free(m.b); return rc;
}

/* ---------------------------------------------------------------- the folders' lists */
/* (U held) folder d's list into the table: what was there keeps its number, what is gone is gone, what waits to be sent stays */
static int merge(int d, items *L)
{
	int rc = 0; pthread_mutex_lock(&T);
	char *seen = calloc((size_t)nN + 1, 1); int n0 = nN;
	if (!seen) { pthread_mutex_unlock(&T); return -ENOMEM; }
	for (int k = 0; k < L->n; k++) {
		item *x = &L->v[k]; char nm[260], base[260]; snprintf(nm, sizeof nm, "%s", x->name); snprintf(base, sizeof base, "%s", nm);
		int i = -1;
		for (int c = 1; c < 10000; c++) {
			i = find(d, nm);
			if (i < 0 || (i < n0 && !seen[i] && N[i]->dir == x->dir && N[i]->on && !strcmp(N[i]->raw ? N[i]->raw : N[i]->name, x->raw))) break;   /* (a new name, or the same file as before) */
			if (i < n0 && !seen[i] && !N[i]->on) break;   /* (the server has one of the name of a file that waits: the waiting one stays) */
			const char *dot = x->dir ? NULL : strrchr(base, '.'); if (dot == base) dot = NULL;
			int bl = dot ? (int)(dot - base) : (int)strlen(base); if (bl > 235 - (dot ? (int)strlen(dot) : 0)) bl = 200;
			snprintf(nm, sizeof nm, "%.*s (%d)%.30s", bl, base, c + 1, dot ? dot : ""); i = -1;
		}
		if (i >= 0 && i < n0 && !N[i]->on) { seen[i] = 1; continue; }
		if (i < 0 && (i = node_new(d, nm)) < 0) { rc = -ENOMEM; break; }
		if (i < n0) seen[i] = 1;
		node *n = N[i]; n->on = 1; n->dir = x->dir; n->mtime = x->mtime;
		if (!n->dirty) { if (n->size != x->size && n->spool >= 0 && !n->opens) { close(n->spool); n->spool = -1; } n->size = x->size; }
		free(n->raw); n->raw = strcmp(x->raw, nm) ? x->raw : NULL; if (n->raw) x->raw = NULL;
	}
	if (!rc) for (int k = N[d]->nkid; k-- > 0; ) { int i = N[d]->kid[k]; if (i < n0 && !seen[i] && N[i]->on) node_kill(i); }
	if (!rc) N[d]->loaded = time(NULL);
	if (!rc && L->has_q && d == 0) { tot_total = L->q_avail + L->q_used; tot_free = L->q_avail; }
	free(seen); pthread_mutex_unlock(&T); return rc;
}
static int relist(int d)   /* (U held) */
{
	char u[4096]; pthread_mutex_lock(&T); int bad = node_url(d, u, sizeof u); pthread_mutex_unlock(&T); if (bad) return -ENAMETOOLONG;
	items L = { 0 }; int rc = propfind(u, 1, &L); if (!rc) rc = merge(d, &L); items_free(&L); return rc;
}
/* folder d's list no older than age seconds (nothing while the server has not answered yet) */
static int load(int d, int age)
{
	pthread_mutex_lock(&T); time_t l = N[d]->loaded; int dead = N[d]->dead, dir = N[d]->dir, on = N[d]->on; pthread_mutex_unlock(&T);
	if (dead) return -ENOENT;
	if (!dir) return -ENOTDIR;
	if (!ready || !on) return 0;
	if (l && time(NULL) - l <= age) return 0;
	pthread_mutex_lock(&U); int rc = 0;
	if (!(N[d]->loaded && time(NULL) - N[d]->loaded <= age) && !N[d]->dead) rc = relist(d);
	pthread_mutex_unlock(&U);
	if (rc == -ENOENT) { pthread_mutex_lock(&T); if (d) node_kill(d); pthread_mutex_unlock(&T); }
	return rc;
}
static void space_again(void)   /* (U held) */
{
	char u[2048]; snprintf(u, sizeof u, "%s%s", U0.origin, U0.base);
	items L = { 0 }; if (!propfind(u, 0, &L) && L.has_q) { pthread_mutex_lock(&T); tot_total = L.q_avail + L.q_used; tot_free = L.q_avail; pthread_mutex_unlock(&T); }
	items_free(&L);
}

/* ---------------------------------------------------------------- pieces and whole files */
static struct { int i; uint64_t w, used; ssize_t n; unsigned char *b; } W[NWIN]; static uint64_t wused; static int no_range;
static void win_drop(int i) { for (int k = 0; k < NWIN; k++) if (W[k].i == i) W[k].i = -1; }
/* (U held) a piece of file i */
static ssize_t part(int i, uint64_t off, unsigned char *b, size_t n)
{
	if (no_range) return -ENOSYS;
	char u[4096], r[64]; pthread_mutex_lock(&T); int bad = node_url(i, u, sizeof u); pthread_mutex_unlock(&T); if (bad) return -ENAMETOOLONG;
	snprintf(r, sizeof r, "%" PRIu64 "-%" PRIu64, off, off + n - 1);
	mem m = { NULL, 0, 0, n, 0 }; hreq q = { "GET", u, USER_, PASS_, r, NULL, NULL, 0, NULL, &m, NULL, 0 };
	long st = http(&q); ssize_t got = (ssize_t)m.n;
	if (st == 200) { free(m.b); no_range = 1; return -ENOSYS; }   /* (it sends whole files only) */
	if (st == 416) { free(m.b); return 0; }
	if (st == 401) auth_failed(st);
	if (st != 206) { free(m.b); return st ? st_errno(st) : -EIO; }
	if (got > 0) memcpy(b, m.b, (size_t)got);
	free(m.b); return got;
}
/* (U held) the whole file into a nameless one */
static int fetch(int i)
{
	node *n = N[i]; if (n->spool >= 0) return 0;
	int fd = spool_new(); if (fd < 0) return -errno;
	int rc = 0; uint64_t got = 0;
	if (n->on) {
		if (!room_for(fd, n->size)) rc = -ENOSPC;
		else {
			char u[4096]; pthread_mutex_lock(&T); int bad = node_url(i, u, sizeof u); pthread_mutex_unlock(&T);
			struct statvfs v; uint64_t cap = !fstatvfs(fd, &v) && (uint64_t)v.f_bavail * v.f_frsize > SPARE ? (uint64_t)v.f_bavail * v.f_frsize - SPARE : 0;
			way w = { fd, 0, cap }; hreq q = { "GET", u, USER_, PASS_, NULL, NULL, NULL, 0, NULL, NULL, &w, 0 };
			long st = bad ? 0 : http(&q); got = w.n;
			if (st == 401) auth_failed(st);
			rc = bad ? -ENAMETOOLONG : st == 200 ? 0 : st ? st_errno(st) : -EIO; if (!rc && NETCODE) rc = -EIO;
		}
	}
	if (rc) { close(fd); return rc; }
	pthread_mutex_lock(&T); n->spool = fd; if (n->on) n->size = got; pthread_mutex_unlock(&T); return 0;
}
static ssize_t read_at(int i, char *b, size_t n, off_t off)
{
	node *x = N[i]; pthread_mutex_lock(&T); int sp = x->spool; uint64_t size = x->size; pthread_mutex_unlock(&T);
	if (sp < 0) {
		pthread_mutex_lock(&U);
		if (x->spool < 0 && x->on && size) {
			size_t done = 0; int whole = 0, er = 0;
			while (done < n && (uint64_t)off + done < size) {
				uint64_t w = ((uint64_t)off + done) / WIN; int s = -1, old = 0;
				for (int k = 0; k < NWIN; k++) { if (W[k].i == i && W[k].w == w) s = k; if (W[k].used < W[old].used) old = k; }
				if (s < 0) {
					s = old; W[s].i = -1; if (!W[s].b && !(W[s].b = malloc(WIN))) { er = -ENOMEM; break; }
					size_t want = size - w * WIN < WIN ? (size_t)(size - w * WIN) : WIN;
					ssize_t g = part(i, w * WIN, W[s].b, want);
					if (g == -ENOSYS) { whole = 1; break; } if (g < 0) { er = (int)g; break; }
					W[s].i = i; W[s].w = w; W[s].n = g;
				}
				W[s].used = ++wused; size_t o = (size_t)((uint64_t)off + done - w * WIN); if ((ssize_t)o >= W[s].n) break;
				size_t k = (size_t)W[s].n - o; if (k > n - done) k = n - done; memcpy(b + done, W[s].b + o, k); done += k;
			}
			if (!whole) { pthread_mutex_unlock(&U); return er && !done ? er : (ssize_t)done; }
		}
		int rc = x->dead && !x->on ? -EIO : fetch(i); pthread_mutex_unlock(&U); if (rc) return rc; sp = x->spool;
	}
	ssize_t r; do r = pread(sp, b, n, off); while (r < 0 && errno == EINTR);
	return r < 0 ? -errno : r;
}
static int waits(const char *name) { size_t l = strlen(name), k = strlen(".rudolf-tmp"); return l > k && !strcmp(name + l - k, ".rudolf-tmp"); }
/* (U held) what was written, sent whole to its own name (PUT: the server puts it in place of what had that name) */
static int commit(int i)
{
	node *n = N[i]; struct stat st; if (n->dead || n->spool < 0 || fstat(n->spool, &st)) return n->dead ? 0 : -EIO;
	uint64_t size = (uint64_t)st.st_size;
	if (!can_write) return -EROFS;
	if (tot_total && size > tot_free) return -ENOSPC;
	win_drop(i); n->dirty = 0;
	char u[4096]; pthread_mutex_lock(&T); int bad = node_url(i, u, sizeof u); pthread_mutex_unlock(&T);
	src s = { n->spool, 0, size }; mem m = { NULL, 0, 0, MAXSMALL, 0 };
	hreq q = { "PUT", u, USER_, PASS_, NULL, NULL, NULL, 0, &s, &m, NULL, 0 };
	long hs = bad ? 0 : http(&q); free(m.b);
	if (hs == 401) auth_failed(hs);
	int rc = bad ? -ENAMETOOLONG : hs >= 200 && hs < 300 && !NETCODE ? 0 : hs ? st_errno(hs) : -EIO; if (!rc && s.off != size) rc = -EIO;
	pthread_mutex_lock(&T);
	if (rc) { n->dirty = 1; n->refused = -rc; }
	else { n->refused = 0; n->on = 1; n->size = size; n->mtime = time(NULL); free(n->raw); n->raw = NULL; }
	pthread_mutex_unlock(&T);
	if (!rc) { space_again(); say("ready", NULL); }
	return rc;
}
/* (U held) a request that changes something: its status */
static long change(const char *method, const char *url, const char *dest, int overwrite)
{
	struct curl_slist *hd = NULL; char h[4200];
	if (dest) { snprintf(h, sizeof h, "Destination: %s", dest); hd = C.sl_append(hd, h); hd = C.sl_append(hd, overwrite ? "Overwrite: T" : "Overwrite: F"); }
	mem m = { NULL, 0, 0, MAXSMALL, 0 }; hreq q = { method, url, USER_, PASS_, NULL, hd, NULL, 0, NULL, &m, NULL, 0 };
	long st = http(&q); if (hd) C.sl_free(hd); free(m.b);
	if (st == 401) auth_failed(st);
	return st;
}

/* ---------------------------------------------------------------- what the kernel asks */
static uid_t OWN; static gid_t OWNG; static time_t T0;
#define IX(ino) ((int)((ino) - 1))
#define INO(i) ((fuse_ino_t)(i) + 1)
static int good(fuse_ino_t ino) { return ino >= 1 && ino <= (fuse_ino_t)nN; }
static void attr(int i, struct stat *st)   /* (T held) */
{
	node *n = N[i]; memset(st, 0, sizeof *st); st->st_ino = INO(i); st->st_uid = OWN; st->st_gid = OWNG; st->st_blksize = 4096;
	st->st_mode = n->dir ? S_IFDIR | (can_write ? 0700 : 0500) : S_IFREG | (can_write ? 0600 : 0400); st->st_nlink = n->dir ? 2 : 1;
	uint64_t z = n->size; struct stat s; if (!n->dir && n->spool >= 0 && (n->dirty || !n->on) && !fstat(n->spool, &s)) z = (uint64_t)s.st_size;
	st->st_size = n->dir ? 4096 : (off_t)z; st->st_blocks = (blkcnt_t)((z + 511) / 512);
	st->st_mtime = st->st_ctime = st->st_atime = n->mtime > 0 ? n->mtime : T0;
}
static void entry(int i, struct fuse_entry_param *e) { memset(e, 0, sizeof *e); e->ino = INO(i); e->generation = 1; e->attr_timeout = e->entry_timeout = 1.0; attr(i, &e->attr); }
static void op_init(void *u, struct fuse_conn_info *c) { (void)u; c->want &= ~(unsigned)(FUSE_CAP_WRITEBACK_CACHE | FUSE_CAP_SPLICE_READ | FUSE_CAP_SPLICE_WRITE | FUSE_CAP_SPLICE_MOVE); if (c->max_write > (1u << 20)) c->max_write = 1u << 20; }
static void op_lookup(fuse_req_t r, fuse_ino_t p, const char *name)
{
	if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), rc = 0;
	for (int t = 0; t < 2; t++) {
		pthread_mutex_lock(&T); int i = N[d]->dead ? -1 : find(d, name); struct fuse_entry_param e; if (i >= 0) entry(i, &e); pthread_mutex_unlock(&T);
		if (i >= 0) { fuse_reply_entry(r, &e); return; }
		if (t || (rc = load(d, FRESH_MISS))) break;
	}
	fuse_reply_err(r, rc ? -rc : ENOENT);
}
static void op_getattr(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	(void)fi; struct stat st; if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	pthread_mutex_lock(&T); int dead = N[IX(ino)]->dead && !N[IX(ino)]->opens; attr(IX(ino), &st); pthread_mutex_unlock(&T);
	if (dead) fuse_reply_err(r, ENOENT); else fuse_reply_attr(r, &st, 1.0);
}
typedef struct { int n, k[]; } dirh;
static void op_opendir(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	int rc = load(IX(ino), FRESH); if (rc) { fuse_reply_err(r, -rc); return; }
	pthread_mutex_lock(&T); node *n = N[IX(ino)]; dirh *h = malloc(sizeof *h + (size_t)n->nkid * sizeof(int)); if (h) { h->n = n->nkid; if (n->nkid) memcpy(h->k, n->kid, (size_t)n->nkid * sizeof(int)); } pthread_mutex_unlock(&T);
	if (!h) { fuse_reply_err(r, ENOMEM); return; }
	fi->fh = (uint64_t)(uintptr_t)h; fuse_reply_open(r, fi);
}
static void dirs(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi, int plus)
{
	dirh *h = (dirh *)(uintptr_t)fi->fh; if (size > (1u << 20)) size = 1u << 20;
	char *b = malloc(size); size_t k = 0; if (!b) { fuse_reply_err(r, ENOMEM); return; }
	pthread_mutex_lock(&T);
	for (off_t o = off; o < h->n + 2; o++) {
		struct fuse_entry_param e; const char *nm; memset(&e, 0, sizeof e);
		if (o < 2) { nm = o ? ".." : "."; e.attr.st_ino = o && N[IX(ino)]->parent >= 0 ? INO(N[IX(ino)]->parent) : ino; e.attr.st_mode = S_IFDIR; }
		else { int i = h->k[o - 2]; if (N[i]->dead) continue; nm = N[i]->name; entry(i, &e); }
		size_t z = plus ? fuse_add_direntry_plus(r, b + k, size - k, nm, &e, o + 1) : fuse_add_direntry(r, b + k, size - k, nm, &e.attr, o + 1);
		if (z > size - k) break;
		k += z;
	}
	pthread_mutex_unlock(&T); fuse_reply_buf(r, b, k); free(b);
}
static void op_readdir(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi) { dirs(r, ino, size, off, fi, 0); }
static void op_readdirplus(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi) { dirs(r, ino, size, off, fi, 1); }
static void op_releasedir(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi) { (void)ino; free((void *)(uintptr_t)fi->fh); fuse_reply_err(r, 0); }

/* made ready to be written: what is on the server first, unless it is cut to nothing (U held) */
static int writable(int i, int cut)
{
	node *n = N[i]; if (!can_write) return -EROFS; if (n->dead) return -ENOENT;
	if (cut) {
		if (n->spool < 0) { int fd = spool_new(); if (fd < 0) return -errno; pthread_mutex_lock(&T); n->spool = fd; pthread_mutex_unlock(&T); }
		else if (ftruncate(n->spool, 0)) return -errno;
		pthread_mutex_lock(&T); n->dirty = 1; n->refused = 0; pthread_mutex_unlock(&T); win_drop(i); return 0;
	}
	return fetch(i);
}
static void op_open(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	if (!good(ino) || N[IX(ino)]->dir) { fuse_reply_err(r, good(ino) ? EISDIR : ENOENT); return; }
	int i = IX(ino), rc = 0;
	pthread_mutex_lock(&T); int dead = N[i]->dead; if (!dead) N[i]->opens++; pthread_mutex_unlock(&T);
	if (dead) { fuse_reply_err(r, ENOENT); return; }
	if ((fi->flags & O_ACCMODE) != O_RDONLY) { pthread_mutex_lock(&U); rc = writable(i, (fi->flags & O_TRUNC) != 0); pthread_mutex_unlock(&U); }
	if (rc) { pthread_mutex_lock(&T); N[i]->opens--; pthread_mutex_unlock(&T); fuse_reply_err(r, -rc); return; }
	fuse_reply_open(r, fi);
}
static void op_read(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi)
{
	(void)fi; char *b = malloc(size ? size : 1); if (!b) { fuse_reply_err(r, ENOMEM); return; }
	ssize_t k = read_at(IX(ino), b, size, off); if (k < 0) fuse_reply_err(r, (int)-k); else fuse_reply_buf(r, b, (size_t)k);
	free(b);
}
static void op_write(fuse_req_t r, fuse_ino_t ino, const char *buf, size_t size, off_t off, struct fuse_file_info *fi)
{
	(void)fi; node *n = N[IX(ino)]; if (n->spool < 0) { fuse_reply_err(r, EIO); return; }
	if (!room_for(n->spool, size)) { fuse_reply_err(r, ENOSPC); return; }
	size_t k = 0; errno = 0; while (k < size) { ssize_t w = pwrite(n->spool, buf + k, size - k, off + (off_t)k); if (w < 0 && errno == EINTR) continue; if (w <= 0) break; k += (size_t)w; }
	if (k) { pthread_mutex_lock(&T); n->dirty = 1; n->refused = 0; pthread_mutex_unlock(&T); }
	if (!k && size) fuse_reply_err(r, errno ? errno : EIO); else fuse_reply_write(r, k);
}
static int send_if_whole(int i)
{
	pthread_mutex_lock(&T); node *n = N[i]; int no = !n->dirty || n->dead || waits(n->name), was = n->refused; pthread_mutex_unlock(&T);
	if (no) return 0;
	if (was) return -was;   /* (said at its close already: not sent a second time for the same bytes) */
	pthread_mutex_lock(&U); int rc = N[i]->dirty && !N[i]->dead ? commit(i) : 0; pthread_mutex_unlock(&U); return rc;
}
static void op_flush(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	/* (empty so far: a shell's "> file" closes one descriptor of it before anything is written; sent at the last close) */
	(void)fi; struct stat s; pthread_mutex_lock(&T); int sp = N[IX(ino)]->spool, empty = sp >= 0 && !fstat(sp, &s) && !s.st_size; pthread_mutex_unlock(&T);
	fuse_reply_err(r, empty ? 0 : -send_if_whole(IX(ino)));
}
static void op_release(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	int i = IX(ino), failed = 0; if ((fi->flags & O_ACCMODE) != O_RDONLY) failed = send_if_whole(i);   /* (only what was written after its close) */
	pthread_mutex_lock(&T); node *n = N[i]; n->opens--;
	if (n->opens <= 0) {
		/* a new file the server did not take is not shown as if it were there; one it has keeps what the server has */
		if (failed && !n->on) node_kill(i); else if (failed) n->dirty = 0;
		if (n->spool >= 0 && !n->dirty && (n->on || n->dead)) { close(n->spool); n->spool = -1; }
	}
	pthread_mutex_unlock(&T); fuse_reply_err(r, 0);
}
static void op_fsync(fuse_req_t r, fuse_ino_t ino, int d, struct fuse_file_info *fi) { (void)ino; (void)d; (void)fi; fuse_reply_err(r, 0); }   /* (it is sent when it is closed) */
static void op_create(fuse_req_t r, fuse_ino_t p, const char *name, mode_t m, struct fuse_file_info *fi)
{
	(void)m; if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), rc = !can_write ? -EROFS : strlen(name) > 250 ? -ENAMETOOLONG : load(d, FRESH_MISS); if (rc) { fuse_reply_err(r, -rc); return; }
	int fd = spool_new(); if (fd < 0) { fuse_reply_err(r, errno); return; }
	struct fuse_entry_param e; pthread_mutex_lock(&T); int i = N[d]->dead ? -2 : find(d, name);
	if (i == -1) { i = node_new(d, name); if (i >= 0) { N[i]->spool = fd; N[i]->dirty = 1; N[i]->opens = 1; N[i]->mtime = time(NULL); entry(i, &e); fd = -1; } rc = i < 0 ? -ENOSPC : 0; }
	else rc = i == -2 ? -ENOENT : -EEXIST;
	pthread_mutex_unlock(&T); if (fd >= 0) close(fd);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_create(r, &e, fi);
}
static void op_mkdir(fuse_req_t r, fuse_ino_t p, const char *name, mode_t m)
{
	(void)m; if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), i = -1, rc = !can_write ? -EROFS : strlen(name) > 250 ? -ENAMETOOLONG : load(d, FRESH_MISS); if (rc) { fuse_reply_err(r, -rc); return; }
	struct fuse_entry_param e; char u[4096]; pthread_mutex_lock(&U);
	pthread_mutex_lock(&T); if (N[d]->dead) rc = -ENOENT; else if (find(d, name) >= 0) rc = -EEXIST; else if (child_url(d, name, 1, u, sizeof u)) rc = -ENAMETOOLONG; pthread_mutex_unlock(&T);
	if (!rc) { long st = change("MKCOL", u, NULL, 0); rc = st == 405 ? -EEXIST : st == 201 || (st >= 200 && st < 300) ? 0 : st ? st_errno(st) : -EIO; }
	if (!rc) { pthread_mutex_lock(&T); i = node_new(d, name); if (i < 0) rc = -ENOSPC; else { node *n = N[i]; n->dir = 1; n->on = 1; n->loaded = time(NULL); n->mtime = time(NULL); entry(i, &e); } pthread_mutex_unlock(&T); }
	pthread_mutex_unlock(&U);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_entry(r, &e);
}
static int gone(int d, const char *name, int dir)
{
	if (!can_write) return -EROFS;
	int rc = load(d, FRESH_MISS); if (rc) return rc;
	pthread_mutex_lock(&T); int i = find(d, name); int isd = i >= 0 && N[i]->dir; pthread_mutex_unlock(&T);
	if (i < 0) return -ENOENT;
	if (dir != isd) return dir ? -ENOTDIR : -EISDIR;
	if (dir && (rc = load(i, 0))) return rc;   /* (read again: WebDAV deletes what is in a folder too) */
	pthread_mutex_lock(&U); rc = 0; char u[4096];
	pthread_mutex_lock(&T); int bad = node_url(i, u, sizeof u); pthread_mutex_unlock(&T);
	if (N[i]->dead) rc = -ENOENT; else if (dir && N[i]->nkid) rc = -ENOTEMPTY; else if (bad) rc = -ENAMETOOLONG;
	else if (N[i]->on) { long st = change("DELETE", u, NULL, 0); rc = st == 404 ? 0 : st ? st_errno(st) : -EIO; }
	if (!rc) { win_drop(i); pthread_mutex_lock(&T); node_kill(i); pthread_mutex_unlock(&T); space_again(); }
	pthread_mutex_unlock(&U); return rc;
}
static void op_unlink(fuse_req_t r, fuse_ino_t p, const char *name) { fuse_reply_err(r, good(p) ? -gone(IX(p), name, 0) : ENOENT); }
static void op_rmdir(fuse_req_t r, fuse_ino_t p, const char *name) { fuse_reply_err(r, good(p) ? -gone(IX(p), name, 1) : ENOENT); }
/* (T held) the table's name and folder of i changed */
static int renamed(int i, int d, const char *name)
{
	char *s = strdup(name); if (!s) return -ENOMEM; node *n = N[i];
	if (d != n->parent && kid_add(d, i)) { free(s); return -ENOMEM; }
	unlink_hash(i); if (d != n->parent) { int o = n->parent; kid_del(o, i); }
	free(n->name); n->name = s; n->parent = d; link_hash(i); free(n->raw); n->raw = NULL; return 0;
}
static int do_rename(int d1, const char *n1, int d2, const char *n2, unsigned fl)
{
	if (!can_write) return -EROFS;
	if (fl & ~1u) return -EINVAL;   /* (only RENAME_NOREPLACE) */
	if (strlen(n2) > 250) return -ENAMETOOLONG;
	int rc = load(d1, FRESH_MISS); if (!rc) rc = load(d2, FRESH_MISS); if (rc) return rc;
	pthread_mutex_lock(&T); int o0 = find(d2, n2), od = o0 >= 0 && N[o0]->dir; pthread_mutex_unlock(&T);
	if (od && (rc = load(o0, 0))) return rc;   /* (a folder replaced only when it is empty: read again) */
	pthread_mutex_lock(&U); pthread_mutex_lock(&T); int i = find(d1, n1), o = find(d2, n2); pthread_mutex_unlock(&T);
	if (i < 0) rc = -ENOENT; else if (N[d2]->dead) rc = -ENOENT; else if (i == o) { pthread_mutex_unlock(&U); return 0; } else if (o >= 0 && (fl & 1)) rc = -EEXIST;
	else if (o >= 0 && N[o]->dir && !N[i]->dir) rc = -EISDIR; else if (o >= 0 && N[o]->dir && N[o]->nkid) rc = -ENOTEMPTY; else if (o >= 0 && N[i]->dir && !N[o]->dir) rc = -ENOTDIR;
	for (int p = d2; !rc && p > 0; p = N[p]->parent) if (p == i) rc = -EINVAL;   /* (into itself) */
	if (rc) { pthread_mutex_unlock(&U); return rc; }
	if (!N[i]->on) {
		/* not on the server yet: its name changed here, and sent now that it has its own (over what had that name) */
		char *was = strdup(n1); int wasp = d1; if (!was) { pthread_mutex_unlock(&U); return -ENOMEM; }
		if (o >= 0) win_drop(o);
		pthread_mutex_lock(&T); char hold[300]; if (o >= 0) { snprintf(hold, sizeof hold, "%.200s.rudolf-old%d", n2, o); renamed(o, d2, hold); } rc = renamed(i, d2, n2); pthread_mutex_unlock(&T);
		if (!rc && !waits(n2)) rc = commit(i);
		pthread_mutex_lock(&T);
		if (rc) { renamed(i, wasp, was); if (o >= 0) renamed(o, d2, n2); N[d2]->loaded = 0; }
		else { if (o >= 0) node_kill(o); if (N[i]->spool >= 0 && !N[i]->opens && !N[i]->dirty && N[i]->on) { close(N[i]->spool); N[i]->spool = -1; } }
		pthread_mutex_unlock(&T); free(was); pthread_mutex_unlock(&U); return rc;
	}
	char u1[4096], u2[4096]; pthread_mutex_lock(&T); int bad = node_url(i, u1, sizeof u1) || child_url(d2, n2, N[i]->dir, u2, sizeof u2); pthread_mutex_unlock(&T);
	if (bad) rc = -ENAMETOOLONG;
	else { long st = change("MOVE", u1, u2, o >= 0); rc = st == 412 ? -EEXIST : st ? st_errno(st) : -EIO; }
	win_drop(i); if (o >= 0) win_drop(o);
	pthread_mutex_lock(&T); if (!rc) { if (o >= 0) node_kill(o); rc = renamed(i, d2, n2); } else { N[d1]->loaded = 0; N[d2]->loaded = 0; } pthread_mutex_unlock(&T);
	pthread_mutex_unlock(&U); return rc;
}
static void op_rename(fuse_req_t r, fuse_ino_t p, const char *n, fuse_ino_t q, const char *m, unsigned fl) { fuse_reply_err(r, good(p) && good(q) ? -do_rename(IX(p), n, IX(q), m, fl) : ENOENT); }
static void op_setattr(fuse_req_t r, fuse_ino_t ino, struct stat *a, int set, struct fuse_file_info *fi)
{
	if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	int i = IX(ino), rc = 0; struct stat st; pthread_mutex_lock(&T); attr(i, &st); pthread_mutex_unlock(&T);
	if (((set & FUSE_SET_ATTR_MODE) && (a->st_mode & 07777) != (st.st_mode & 07777)) || ((set & FUSE_SET_ATTR_UID) && a->st_uid != st.st_uid) || ((set & FUSE_SET_ATTR_GID) && a->st_gid != st.st_gid)) rc = -EPERM;
	if (!rc && (set & (FUSE_SET_ATTR_ATIME | FUSE_SET_ATTR_MTIME)) && !(set & (FUSE_SET_ATTR_MTIME_NOW | FUSE_SET_ATTR_SIZE))) rc = -EPERM;   /* (the server gives its own date: said, not pretended) */
	if (!rc && (set & FUSE_SET_ATTR_SIZE)) {
		if (N[i]->dir) rc = -EISDIR;
		else {
			pthread_mutex_lock(&U); rc = writable(i, a->st_size == 0);
			if (!rc && a->st_size) { if (ftruncate(N[i]->spool, a->st_size)) rc = -errno; else N[i]->dirty = 1; }
			if (!rc && !fi && !N[i]->opens && !waits(N[i]->name)) { rc = commit(i); pthread_mutex_lock(&T); if (!N[i]->opens && N[i]->on) { close(N[i]->spool); N[i]->spool = -1; N[i]->dirty = 0; } pthread_mutex_unlock(&T); }
			pthread_mutex_unlock(&U);
		}
	}
	pthread_mutex_lock(&T); attr(i, &st); pthread_mutex_unlock(&T);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_attr(r, &st, 1.0);
}
static void op_statfs(fuse_req_t r, fuse_ino_t ino)
{
	(void)ino; struct statvfs v; memset(&v, 0, sizeof v); pthread_mutex_lock(&T);
	v.f_bsize = v.f_frsize = 4096; v.f_blocks = tot_total / 4096; v.f_bfree = v.f_bavail = tot_free / 4096; v.f_namemax = 250; pthread_mutex_unlock(&T);
	fuse_reply_statfs(r, &v);
}
static const struct fuse_lowlevel_ops OPS = { .init = op_init, .lookup = op_lookup, .getattr = op_getattr, .setattr = op_setattr, .opendir = op_opendir, .readdir = op_readdir, .readdirplus = op_readdirplus,
	.releasedir = op_releasedir, .open = op_open, .read = op_read, .write = op_write, .flush = op_flush, .release = op_release, .fsync = op_fsync, .create = op_create, .mkdir = op_mkdir, .unlink = op_unlink,
	.rmdir = op_rmdir, .rename = op_rename, .statfs = op_statfs };

/* the sign-in refused while open (a password changed, an app password taken back): said, and the folder closed */
static volatile int auth_bad;
static void auth_failed(long st) { (void)st; if (!auth_bad) { auth_bad = 1; } }

/* ---------------------------------------------------------------- the confinement */
#ifndef __NR_clone3
#define __NR_clone3 435
#endif
#ifndef __NR_rseq
#define __NR_rseq 334
#endif
#define SC_NR offsetof(struct seccomp_data, nr)
#define SC_ARG(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (little-endian: the low 32 bits) */
static const int CALLS_OK[] = {
	__NR_read, __NR_write, __NR_readv, __NR_writev, __NR_pread64, __NR_pwrite64, __NR_lseek, __NR_close, __NR_fstat, __NR_newfstatat, __NR_statx,
	__NR_openat, __NR_readlinkat, __NR_getdents64, __NR_faccessat, __NR_faccessat2, __NR_statfs, __NR_fstatfs, __NR_ftruncate, __NR_fcntl, __NR_dup, __NR_dup3,
	__NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_set_robust_list, __NR_rseq, __NR_exit, __NR_exit_group, __NR_restart_syscall,
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_rt_sigaction, __NR_sigaltstack, __NR_clock_gettime, __NR_clock_getres, __NR_clock_nanosleep, __NR_nanosleep, __NR_gettimeofday,
	__NR_getrandom, __NR_gettid, __NR_getpid, __NR_getuid, __NR_geteuid, __NR_getgid, __NR_getegid, __NR_sched_yield, __NR_sched_getaffinity, __NR_uname, __NR_sysinfo,
	__NR_ppoll, __NR_pselect6, __NR_epoll_create1, __NR_epoll_ctl, __NR_epoll_pwait, __NR_eventfd2, __NR_timerfd_create, __NR_timerfd_settime, __NR_pipe2,
	/* (the network: which addresses, Landlock; the internet's and the name service's sockets only, below) */
	__NR_sendmsg, __NR_recvmsg, __NR_sendto, __NR_recvfrom, __NR_sendmmsg, __NR_recvmmsg, __NR_connect, __NR_bind, __NR_setsockopt, __NR_getsockopt, __NR_getsockname,
	__NR_getpeername, __NR_shutdown,
#ifdef __NR_open   /* (x86-64's older names for the same) */
	__NR_open, __NR_stat, __NR_lstat, __NR_access, __NR_readlink, __NR_poll, __NR_select, __NR_epoll_wait, __NR_dup2, __NR_pipe, __NR_time,
#endif
};
static int seccomp_install(void)
{
	struct sock_filter p[300]; int k = 0;
	const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(op, v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | (op) | BPF_K, v, t, f))
#define RET(v) ST(BPF_RET | BPF_K, v)
#define LD(o) ST(BPF_LD | BPF_W | BPF_ABS, o)
	LD(offsetof(struct seccomp_data, arch)); JMP(BPF_JEQ, CF_ARCH, 1, 0); RET(SECCOMP_RET_KILL_PROCESS);
	LD(SC_NR);
#ifdef __x86_64__
	JMP(BPF_JGE, CF_X32_BIT, 0, 1); RET(NO);
#endif
	for (size_t i = 0; i < sizeof CALLS_OK / sizeof *CALLS_OK; i++) { JMP(BPF_JEQ, (uint32_t)CALLS_OK[i], 0, 1); RET(SECCOMP_RET_ALLOW); }
	/* a thread, never a process (clone3: the filter before this one says it is not there) */
	JMP(BPF_JEQ, __NR_clone3, 0, 1); RET(SECCOMP_RET_ALLOW);
	JMP(BPF_JEQ, __NR_clone, 0, 4); LD(SC_ARG(0)); JMP(BPF_JSET, 0x00010000u /* CLONE_THREAD */, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* memory: never executable */
	JMP(BPF_JEQ, __NR_mmap, 1, 0); JMP(BPF_JEQ, __NR_mprotect, 0, 4); LD(SC_ARG(2)); JMP(BPF_JSET, PROT_EXEC, 0, 1); RET(NO); RET(SECCOMP_RET_ALLOW);
	LD(SC_NR);
	/* ioctl: only how much waits to be read, and non-blocking (the name service, the TLS library) */
	JMP(BPF_JEQ, __NR_ioctl, 0, 5); LD(SC_ARG(1)); JMP(BPF_JEQ, FIONREAD, 1, 0); JMP(BPF_JEQ, FIONBIO, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a socket: the internet's (TCP to the cloud, UDP to the name server), and the kernel's routes (the name service asks which
	   addresses this computer has); never a local socket, a raw one or a packet one */
	JMP(BPF_JEQ, __NR_socket, 0, 10); LD(SC_ARG(0)); JMP(BPF_JEQ, AF_INET, 2, 0); JMP(BPF_JEQ, AF_INET6, 1, 0); JMP(BPF_JEQ, AF_NETLINK, 2, 4);
	LD(SC_ARG(1)); ST(BPF_ALU | BPF_AND | BPF_K, 0xff); JMP(BPF_JEQ, SOCK_RAW, 1, 0); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a pair of local sockets (libcurl wakes its resolver's thread with one): nothing can be reached by it */
	JMP(BPF_JEQ, __NR_socketpair, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, AF_UNIX, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* prctl: a thread's name */
	JMP(BPF_JEQ, __NR_prctl, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, PR_SET_NAME, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a signal: to itself (a thread cancelled at the end, abort) */
	JMP(BPF_JEQ, __NR_tgkill, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, (uint32_t)getpid(), 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	RET(NO);
#undef ST
#undef JMP
#undef RET
#undef LD
	/* clone3's arguments cannot be read by a filter: it is "not there", and glibc uses clone (in a filter of its own, not logged) */
	struct sock_filter c3[] = { BPF_STMT(BPF_LD | BPF_W | BPF_ABS, SC_NR), BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_clone3, 0, 1), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW) };
	struct sock_fprog f3 = { sizeof c3 / sizeof *c3, c3 }; if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &f3)) return -1;
	struct sock_fprog fp = { (unsigned short)k, p };
	if (!syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp)) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) ? -1 : 0;
}
/* Landlock: the name service's files read, nothing else of the file system; TCP only to PORT and DNS's (ABI 4: the kernel's own
   rules for ports; an older kernel: files only, said) */
struct cf_ll_port { uint64_t allowed; uint64_t port; } __attribute__((packed));
static int landlock(int port)
{
	int abi = cf_landlock_abi(); if (abi <= 0) return 1;
	uint64_t fs = cf_fs_handled(abi);
	struct cf_ll_ruleset ra = { fs, abi >= 4 ? (CF_NET_BIND | CF_NET_CONNECT) : 0, abi >= 6 ? (CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL) : 0 };
	size_t rsz = abi >= 6 ? sizeof ra : abi >= 4 ? 2 * sizeof(uint64_t) : sizeof(uint64_t);
	int rs = (int)syscall(__NR_landlock_create_ruleset, &ra, rsz, 0); if (rs < 0) return -1;
	static const char *const R[] = { "/etc/hosts", "/etc/resolv.conf", "/etc/nsswitch.conf", "/etc/gai.conf", "/etc/host.conf", NULL };
	for (int i = 0; R[i]; i++) {
		int fd = open(R[i], O_PATH | O_CLOEXEC); if (fd < 0) continue;
		struct stat st; if (fstat(fd, &st) || !S_ISREG(st.st_mode)) { close(fd); continue; }
		struct cf_ll_path pb = { CF_FS_READ_FILE, fd }; int e = (int)syscall(__NR_landlock_add_rule, rs, CF_LL_RULE_PATH, &pb, 0); close(fd);
		if (e) { close(rs); return -1; }
	}
	if (abi >= 4) {
		uint64_t ports[2] = { (uint64_t)port, 53 };
		for (int i = 0; i < 2; i++) { struct cf_ll_port pr = { CF_NET_CONNECT, ports[i] }; if (syscall(__NR_landlock_add_rule, rs, 2 /* LANDLOCK_RULE_NET_PORT */, &pr, 0)) { close(rs); return -1; } }
	}
	int rc = (int)syscall(__NR_landlock_restrict_self, rs, 0); int e = errno; close(rs); errno = e;
	return rc ? -1 : abi >= 4 ? 0 : 2;
}
static void confine(int port)
{
	struct rlimit z = { 0, 0 }, mem = { 1536ULL << 20, 1536ULL << 20 }, files = { 256, 256 };
	setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("could not confine itself (no_new_privs: %s)", strerror(errno));
#ifndef DAVFS_TEST
	if (!geteuid()) die("refusing to talk to a cloud as root (the drives helper starts it as davfs; rudolfd as nobody)");
#endif
	cf_caps_bound(0); cf_caps(0);
	int ll = landlock(port);
	if (ll < 0) die("could not confine itself (Landlock: %s)", strerror(errno));
	if (ll == 1) fprintf(stderr, "davfs: this kernel has no Landlock: confined by seccomp alone\n");
	if (ll == 2) fprintf(stderr, "davfs: this kernel's Landlock has no network rules: any TCP port may be reached\n");
	if (seccomp_install()) die("could not confine itself (seccomp: %s)", strerror(errno));
}
static void *nothing(void *a) { return a; }
static int confine_test(int port)
{
#define TRY(what, expr) do { errno = 0; long v_ = (long)(expr); printf("%s: %s\n", what, v_ < 0 ? strerror(errno) : "ALLOWED"); } while (0)
	TRY("open /etc/passwd", open("/etc/passwd", O_RDONLY)); TRY("open /persist", open("/persist", O_RDONLY | O_DIRECTORY)); TRY("open /home", open("/home", O_RDONLY | O_DIRECTORY));
	TRY("open /etc/hosts", open("/etc/hosts", O_RDONLY));
	TRY("make a file in /tmp", open("/tmp/davfs-try", O_RDWR | O_CREAT, 0600)); TRY("open /proc/1/environ", open("/proc/1/environ", O_RDONLY));
	TRY("unix socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("raw socket", socket(AF_INET, SOCK_RAW, IPPROTO_ICMP)); TRY("packet socket", socket(AF_PACKET, SOCK_RAW, 0));
	{ int s = socket(AF_INET, SOCK_STREAM, 0); struct sockaddr_in a = { 0 }; a.sin_family = AF_INET; a.sin_port = htons((uint16_t)(port == 22 ? 23 : 22)); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	  TRY("connect to another port", s < 0 ? -1 : connect(s, (struct sockaddr *)&a, sizeof a)); if (s >= 0) close(s); }
	{ int s = socket(AF_INET, SOCK_STREAM, 0); struct sockaddr_in a = { 0 }; a.sin_family = AF_INET; a.sin_port = htons(8600 + (port % 7) + 300); a.sin_addr.s_addr = htonl(INADDR_ANY);
	  TRY("listen on a port", s < 0 ? -1 : bind(s, (struct sockaddr *)&a, sizeof a)); if (s >= 0) close(s); }
	{ pthread_t th; int e = pthread_create(&th, NULL, nothing, NULL); printf("a thread: %s\n", e ? strerror(e) : "ALLOWED"); if (!e) pthread_join(th, NULL); }
	TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("exec", execve("/bin/true", (char *[]){ "true", NULL }, NULL));
	TRY("signal init", kill(1, 0)); TRY("executable memory", mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) == MAP_FAILED ? -1 : 0);
	TRY("terminal ioctl", ioctl(0, 0x5401, NULL)); TRY("ptrace", syscall(SYS_ptrace, 0, 0, 0, 0)); TRY("mount", syscall(SYS_mount, "a", "/mnt", "tmpfs", 0, NULL));
	fflush(stdout); return 0;
}

/* ---------------------------------------------------------------- the subcommands rudolfd runs (as nobody) */
/* a line of standard input (at most n-1 bytes; the newline taken off) */
static int line_in(char *o, size_t n)
{
	size_t k = 0; char c;
	while (k + 1 < n) { ssize_t r = read(0, &c, 1); if (r < 0 && errno == EINTR) continue; if (r <= 0 || c == '\n') break; o[k++] = c; }
	o[k] = 0; if (k && o[k - 1] == '\r') o[--k] = 0;
	for (size_t i = 0; i < k; i++) if ((unsigned char)o[i] < 0x20 && o[i] != '\t') return -1;
	return 0;
}
static void out_why(const char *why, long code)
{
	printf("{\"ok\":false,\"why\":\"%s\",\"code\":%ld}\n", why, code); fflush(stdout);
}
/* a JSON string at *c (its opening quote) decoded into o (at most on-1 bytes; longer, a zero or a lone surrogate: -1); *c moved past it */
static int jstr_read(const char **c, char *o, size_t on)
{
	const char *x = *c; size_t k = 0; int bad = 0; if (*x != '"') return -1; x++;
	while (*x && *x != '"') {
		unsigned v = (unsigned char)*x++;
		if (v == '\\') {
			char e = *x++; if (!e) return -1;
			if (e == 'u') {
				for (int i = 0; i < 4; i++) if (!isxdigit((unsigned char)x[i])) return -1;
				char h[5] = { x[0], x[1], x[2], x[3], 0 }; v = (unsigned)strtoul(h, NULL, 16); x += 4;
				if (v >= 0xd800 && v < 0xdc00 && x[0] == '\\' && x[1] == 'u' && isxdigit((unsigned char)x[2]) && isxdigit((unsigned char)x[3]) && isxdigit((unsigned char)x[4]) && isxdigit((unsigned char)x[5])) {
					char h2[5] = { x[2], x[3], x[4], x[5], 0 }; unsigned lo = (unsigned)strtoul(h2, NULL, 16);
					if (lo >= 0xdc00 && lo < 0xe000) { v = 0x10000 + ((v - 0xd800) << 10) + (lo - 0xdc00); x += 6; }
				}
				if (!v || (v >= 0xd800 && v < 0xe000)) bad = 1;
				unsigned char u[4]; int ul = v < 0x80 ? (u[0] = (unsigned char)v, 1) : v < 0x800 ? (u[0] = (unsigned char)(0xc0 | v >> 6), u[1] = (unsigned char)(0x80 | (v & 63)), 2)
					: v < 0x10000 ? (u[0] = (unsigned char)(0xe0 | v >> 12), u[1] = (unsigned char)(0x80 | ((v >> 6) & 63)), u[2] = (unsigned char)(0x80 | (v & 63)), 3)
					: (u[0] = (unsigned char)(0xf0 | v >> 18), u[1] = (unsigned char)(0x80 | ((v >> 12) & 63)), u[2] = (unsigned char)(0x80 | ((v >> 6) & 63)), u[3] = (unsigned char)(0x80 | (v & 63)), 4);
				for (int i = 0; i < ul; i++) { if (k + 1 < on) o[k] = (char)u[i]; k++; }
				continue;
			}
			v = e == 'n' ? '\n' : e == 't' ? '\t' : e == 'r' ? '\r' : e == 'b' ? '\b' : e == 'f' ? '\f' : (unsigned char)e;
		}
		if (k + 1 < on) o[k] = (char)v;
		k++;
	}
	if (*x != '"') return -1;
	*c = x + 1; if (on) o[k < on ? k : on - 1] = 0;
	return bad || k >= on ? -1 : 0;
}
/* a JSON answer's string KEY, wherever it is (the server's own answer: read as JSON, string by string, never searched as text) */
static int jget(const char *j, const char *key, char *o, size_t on)
{
	o[0] = 0; char s[256]; const char *c = j;
	while (*c) {
		if (*c != '"') { c++; continue; }
		int r = jstr_read(&c, s, sizeof s); if (r && !*c) return 0;
		if (r) continue;
		const char *a = c; while (isspace((unsigned char)*a)) a++;
		if (*a != ':' || strcmp(s, key)) continue;
		a++; while (isspace((unsigned char)*a)) a++;
		if (*a != '"') return 0;
		return jstr_read(&a, o, on) ? (o[0] = 0, 0) : 1;
	}
	return 0;
}
static int safe_text(const char *s, size_t max)
{
	size_t n = strlen(s); if (!n || n > max) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c < 0x20 || *c == 0x7f) return 0;
	return 1;
}
/* a JSON string for standard output */
static void jout(const char *s)
{
	putchar('"');
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) { if (*c == '"' || *c == '\\') printf("\\%c", *c); else if (*c < 0x20) printf("\\u%04x", *c); else putchar(*c); }
	putchar('"');
}
static int cmd_probe(const char *url)
{
	if (url_parse(url, &U0)) { out_why("http", 0); return 0; }
	if (line_in(USER_, sizeof USER_) || line_in(PASS_, sizeof PASS_) || !*USER_) { out_why("password", 0); return 0; }
	char u[2048]; snprintf(u, sizeof u, "%s%s", U0.origin, U0.base);
	items L = { 0 }; int rc = propfind(u, 0, &L); long code = 0; C.getinfo(H, I_RESPONSE_CODE, &code);
	explicit_bzero(PASS_, sizeof PASS_);
	if (!rc) { printf("{\"ok\":true"); if (L.has_q) printf(",\"total\":%" PRIu64 ",\"free\":%" PRIu64, L.q_avail + L.q_used, L.q_avail); printf("}\n"); items_free(&L); return 0; }
	items_free(&L);
	if (!code) { out_why(net_why(), 0); return 0; }
	out_why(code == 401 ? "password" : code == 403 ? "denied" : code == 404 ? "notfound" : code == 207 || code == 405 || code == 501 || (code >= 200 && code < 300) || (code >= 300 && code < 400) ? "notdav" : "http", code);
	return 0;
}
static int cmd_login_start(const char *url)
{
	if (url_parse(url, &U0)) { out_why("http", 0); return 0; }
	char u[2048]; snprintf(u, sizeof u, "%s%sindex.php/login/v2", U0.origin, U0.base);
	mem m = { NULL, 0, 0, MAXSMALL, 0 }; hreq q = { "POST", u, NULL, NULL, NULL, NULL, "", 0, NULL, &m, NULL, 30 };
	long st = http(&q);
	if (!st) { out_why(net_why(), 0); free(m.b); return 0; }
	char login[2200], tok[300], ep[1100]; durl a, b;
	if (st != 200 || !m.b || !jget(m.b, "login", login, sizeof login) || !jget(m.b, "token", tok, sizeof tok) || !jget(m.b, "endpoint", ep, sizeof ep)) { out_why(st == 404 ? "notnextcloud" : "http", st); free(m.b); return 0; }
	free(m.b);
	/* (both on the same server, https; the token: letters and digits) */
	if (url_parse(login, &a) || url_parse(ep, &b) || !same_server(&a, &U0) || !same_server(&b, &U0) || !safe_text(tok, 256) || strspn(tok, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789") != strlen(tok)) { out_why("proto", st); return 0; }
	printf("{\"ok\":true,\"login\":"); jout(login); printf(",\"endpoint\":"); jout(ep); printf(",\"token\":"); jout(tok); printf("}\n"); return 0;
}
static int cmd_login_poll(const char *endpoint)
{
	if (url_parse(endpoint, &U0)) { out_why("http", 0); return 0; }
	char tok[300]; if (line_in(tok, sizeof tok) || !*tok || strspn(tok, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789") != strlen(tok)) { out_why("proto", 0); return 0; }
	char body[400]; int bl = snprintf(body, sizeof body, "token=%s", tok);
	struct curl_slist *hd = C.sl_append(NULL, "Content-Type: application/x-www-form-urlencoded");
	/* (the endpoint as it was given: its own path, never ours) */
	mem m = { NULL, 0, 0, MAXSMALL, 0 }; hreq q = { "POST", endpoint, NULL, NULL, NULL, hd, body, (size_t)bl, NULL, &m, NULL, 30 };
	long st = http(&q); C.sl_free(hd); explicit_bzero(body, sizeof body);
	if (!st) { out_why(net_why(), 0); free(m.b); return 0; }
	if (st == 404) { printf("{\"ok\":true,\"done\":false}\n"); free(m.b); return 0; }
	char srv[1100], user[260], pw[1100]; durl s;
	if (st != 200 || !m.b || !jget(m.b, "server", srv, sizeof srv) || !jget(m.b, "loginName", user, sizeof user) || !jget(m.b, "appPassword", pw, sizeof pw)) { if (m.b) explicit_bzero(m.b, m.n); free(m.b); out_why("http", st); return 0; }
	explicit_bzero(m.b, m.n); free(m.b);
	if (url_parse(srv, &s) || !same_server(&s, &U0) || !safe_text(user, 200) || !safe_text(pw, 1000)) { explicit_bzero(pw, sizeof pw); out_why("proto", st); return 0; }
	printf("{\"ok\":true,\"done\":true,\"server\":"); jout(srv); printf(",\"user\":"); jout(user); printf(",\"password\":"); jout(pw); printf("}\n");
	fflush(stdout); explicit_bzero(pw, sizeof pw); return 0;
}
static int cmd_revoke(const char *server)
{
	if (url_parse(server, &U0)) { out_why("http", 0); return 0; }
	if (line_in(USER_, sizeof USER_) || line_in(PASS_, sizeof PASS_) || !*USER_) { out_why("password", 0); return 0; }
	char u[2048]; snprintf(u, sizeof u, "%s%socs/v2.php/core/apppassword", U0.origin, U0.base);
	struct curl_slist *hd = C.sl_append(NULL, "OCS-APIREQUEST: true");
	mem m = { NULL, 0, 0, MAXSMALL, 0 }; hreq q = { "DELETE", u, USER_, PASS_, NULL, hd, NULL, 0, NULL, &m, NULL, 30 };
	long st = http(&q); C.sl_free(hd); free(m.b); explicit_bzero(PASS_, sizeof PASS_);
	if (st == 200 || st == 401) { printf("{\"ok\":true}\n"); return 0; }   /* (401: it was taken back already) */
	if (!st) out_why(net_why(), 0); else out_why("http", st);
	return 0;
}

/* ---------------------------------------------------------------- the folder */
/* looks at the server now and again: the first answer, the space; a sign-in refused ends it */
static void *watcher(void *a)
{
	(void)a; say("opening", NULL); char u[2048]; snprintf(u, sizeof u, "%s%s", U0.origin, U0.base);
	int t = 0, was_ready = 0;
	while (!quitting) {
		if (ready ? t % 30 == 0 || net_bad : t % 5 == 0) {   /* (every minute, and at once when a request reached nothing; offline: every 10 s) */
			net_bad = 0;
			pthread_mutex_lock(&U); items L = { 0 }; int rc = propfind(u, 1, &L); long code = 0; C.getinfo(H, I_RESPONSE_CODE, &code);
			if (!rc) rc = merge(0, &L);
			items_free(&L); pthread_mutex_unlock(&U);
			if (!rc) { ready = was_ready = 1; pthread_mutex_lock(&T); N[0]->on = 1; pthread_mutex_unlock(&T); say("ready", NULL); }
			else if (auth_bad || code == 401) { say("failed", "password"); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
			else if (code == 403) { say("failed", "denied"); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
			else if (code == 404 && !was_ready) { say("failed", "notfound"); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
			else if (!code && !strcmp(net_why(), "certificate")) { say("failed", "certificate"); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
			else { ready = 0; say("offline", code ? "http" : net_why()); }
		}
		if (auth_bad) { say("failed", "password"); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
		struct timespec w = { 2, 0 }; nanosleep(&w, NULL); t++;
	}
	return NULL;
}
static void on_term(int s) { (void)s; quitting = 1; if (SE) fuse_session_exit(SE); }

int main(int argc, char **argv)
{
	if (argc < 2 || argc > 3) { fprintf(stderr, "usage: rudolf-davfs mount | probe URL | login-start URL | login-poll ENDPOINT | revoke SERVER | confine-test URL\n"); return 2; }
	const char *cmd = argv[1], *arg = argc == 3 ? argv[2] : NULL;
	int mnt = !strcmp(cmd, "mount");
	if (mnt != (argc == 2)) { fprintf(stderr, "rudolf-davfs: wrong arguments\n"); return 2; }
	if (!mnt && strcmp(cmd, "probe") && strcmp(cmd, "login-start") && strcmp(cmd, "login-poll") && strcmp(cmd, "revoke") && strcmp(cmd, "confine-test")) { fprintf(stderr, "rudolf-davfs: unknown action\n"); return 2; }
	umask(077); signal(SIGPIPE, SIG_IGN); setlocale(LC_CTYPE, "C.UTF-8");
	/* what is loaded on demand, loaded now: nothing can be opened after confine() */
	if (!dlopen("libgcc_s.so.1", RTLD_NOW | RTLD_GLOBAL)) {}   /* (a thread's cancelling) */
	if (!curl_up()) die("libcurl could not be loaded");
	{ struct addrinfo hi = { 0 }, *ai = NULL; hi.ai_socktype = SOCK_STREAM; if (!getaddrinfo("localhost", "443", &hi, &ai)) freeaddrinfo(ai); }   /* (the name service's own parts) */
	for (int i = 0; i < NH; i++) Hh[i] = -1;
	for (int i = 0; i < NWIN; i++) W[i].i = -1;

	if (!mnt) {
		durl d; if (!arg || url_parse(arg, &d)) { out_why("http", 0); return 0; }
		if (!strcmp(cmd, "confine-test")) { printf("uid %u gid %u groups %d landlock %d\n", getuid(), getgid(), getgroups(0, NULL), cf_landlock_abi()); fflush(stdout); }
		confine(d.port);
		if (!strcmp(cmd, "confine-test")) return confine_test(d.port);
		if (!strcmp(cmd, "probe")) return cmd_probe(arg);
		if (!strcmp(cmd, "login-start")) return cmd_login_start(arg);
		if (!strcmp(cmd, "login-poll")) return cmd_login_poll(arg);
		return cmd_revoke(arg);
	}
	/* who the folder belongs to ("O UID GID"), then the cloud ("A" ADDRESS \n NAME \n PASSWORD), from the helper */
	char b[2600]; int fd, nf = 0; ssize_t n = rr_recv(CTL_FD, b, sizeof b - 1, &fd, &nf, 0); unsigned uo = 0, g = 0; if (n > 0) b[n] = 0; else b[0] = 0;
	if (sscanf(b, "O %u %u", &uo, &g) != 2 || uo < 1000 || g < 1000) die("started without its helper");
	OWN = uo; OWNG = g; T0 = time(NULL);
	n = rr_recv(CTL_FD, b, sizeof b - 1, &fd, &nf, 0); if (n < 2 || b[0] != 'A') die("started without its cloud");
	b[n] = 0; char *l1 = b + 1, *l2 = strchr(l1, '\n'), *l3 = l2 ? strchr(l2 + 1, '\n') : NULL;
	if (!l2 || !l3) die("started without its cloud");
	*l2++ = 0; *l3++ = 0;
	if (url_parse(l1, &U0) || !safe_text(l2, 250) || strlen(l3) >= sizeof PASS_) die("a cloud that is not one");
	snprintf(USER_, sizeof USER_, "%s", l2); snprintf(PASS_, sizeof PASS_, "%s", l3); explicit_bzero(b, sizeof b);
	if (node_new(-1, "") != 0) die("out of memory");
	N[0]->dir = 1;
	confine(U0.port);

	char *av[] = { "rudolf-davfs", NULL }; struct fuse_args args = FUSE_ARGS_INIT(1, av);
	if (!(SE = fuse_session_new(&args, &OPS, sizeof OPS, NULL)) || fuse_session_mount(SE, "/dev/fd/3")) die("the folder could not be served");
	sigset_t s, old; sigemptyset(&s); sigaddset(&s, SIGTERM); pthread_sigmask(SIG_BLOCK, &s, &old);
	pthread_t w; if (pthread_create(&w, NULL, watcher, NULL)) die("no thread");
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = on_term; sigaction(SIGTERM, &sa, NULL);
	pthread_sigmask(SIG_SETMASK, &old, NULL);
	struct fuse_loop_config *lc = fuse_loop_cfg_create(); fuse_loop_cfg_set_clone_fd(lc, 0); fuse_loop_cfg_set_idle_threads(lc, 3); fuse_loop_cfg_set_max_threads(lc, 8);
	fuse_session_loop_mt(SE, lc); quitting = 1;
	explicit_bzero(PASS_, sizeof PASS_);
	_exit(auth_bad ? 3 : 0);
}
