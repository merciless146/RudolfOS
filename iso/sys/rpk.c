/* rpk - the Rudolf OS package manager. GPL-2.0-or-later.
 *
 * A package is a read-only squashfs image followed by a signature trailer:
 *     [squashfs][64-byte Ed25519 signature][8 bytes "RPKSIG01"]
 * The signature covers the text "rpk1 " + the SHA-256 (hex) of the squashfs part. Installed packages are
 * mounted read-only at /pkg/<name>, so installing never changes the system image and removing one deletes
 * a single file. Each image holds a PKGINFO file (key = value lines) and, by kind:
 *     cli     bin/<command>, lib/ (its own libraries)        rpk run <name> <command> [args]
 *     app     a desktop program started full screen          rpk run <name>
 *     webapp  www/ served by rudolfd at /pkg/<name>/         opened in a desktop window
 *     addon   files the desktop uses (for example a copy of Ruffle)
 * 1.6.5 (docs/plan-1.6.5.md Part 20): a package may bring add-ons along. Its PKGINFO's  with = NAME...  (at most four) names
 * add-ons installed with it, and each of those says  for = NAME...  (the packages it belongs to) in its own signed PKGINFO.
 * Both must be the Library's own (signed by a Library key, not an outside developer's certificate), and what is brought is
 * of kind addon only: files, never a program. It is fetched and checked as any package is. A companion that cannot be had
 * does not stop the package (it is tried again at the next update); one the person removed is not brought again until they
 * install it themselves; and it goes when the last package it is for is removed. The list's 12th field carries  with ,
 * so the App Store can say what comes along before anything is downloaded. Rifthelm's world maps are the first.
 * Repositories hold index.txt (tab-separated, one package per line) and index.sig (Ed25519 over index.txt).
 * Trusted public keys: /etc/rudolf/rpk-keys and <root>/keys (base64, one per line), and (1.5.2) the Rudolf OS
 * Library's keys in /etc/rudolf/library-keys. A package signed only by a Library key may hold files for the desktop
 * (kind addon or webapp), never programs or (1.6.3 Part 19) kernel modules, and may not replace a package signed by a
 * system key. The Library also hosts the system extensions' files (1.6.3 Part 19, item 4): hosting only, for they are
 * signed by the release key and listed in a list the release key signs; a list there signed by the Library key offers no
 * extension, and an extension it signs is refused. rudolf-update
 * never reads library-keys, so a Library key cannot sign a system update.
 * 1.5.9 (docs/plan-1.5.9.md 8.2): a package from an outside developer carries its developer's certificate:
 *     [squashfs][certificate text][64-byte certificate signature][4-byte length, little-endian][b"RPKCERT1"]
 *     [64-byte package signature][b"RPKSIG02"]
 * The certificate ("rpk-cert 1", name, github, key, prefix, expires) is signed by a Library key; the package by the
 * developer's key in it. Such a package is treated as the Library's (files for the desktop only), its name must
 * start with the certificate's prefix, and the certificate must not have expired. Revocation: the signed package
 * list's "R" lines (R key KEY, R pkg NAME VERSION|*): refused to install, and an installed one is disabled at the
 * next refresh (unmounted, with the reason in status).
 * Sources: the disc's own repository (/live/media/rudolf/pkg), the system's sources (/etc/rudolf/rpk-sources: the
 * Library) and lines in <root>/sources.
 * <root> is /persist/pkg on an installed system and /run/rudolf/pkg on a live one (lost at shutdown).
 * 1.6.0 (docs/plan-1.6.0.md Part 13): kind  sysext  is a signed system extension: files for the system (usr/, lib/firmware,
 * lib/modules/KVER/extra, at most one start script usr/lib/rudolf/ext.d/NAME.start) that /usr/lib/rudolf/sysext lays over
 * the unchanged base at the next start, read-only. Only a key in /etc/rudolf/rpk-keys itself (the release key) may sign
 * one: never a Library or developer key, nor a key added with "rpk key add". PKGINFO's  base = ABI  must be this base's
 * (/usr/share/rudolf/base-abi) and  kernel = KVER , when given, the running kernel's. An extension is never mounted at
 * /pkg/<name> and is not shown with the apps (status leaves it out: sysext-status lists them for Settings).
 *     rpk sysext-check NAME    the installed extension's signature (system key), base, kernel, revocation: "ok" or why
 *     rpk sysext-status        JSON: installed and available extensions, and what the last start did with them
 *     rpk sysext-offer NAME    (1.6.3 Part 19) JSON: one extension's offer for this base and kernel, from the kept lists
 * 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): kind  debs  is Debian packages for Rudolf OS's Debian (rudolf-debian), never for
 * Rudolf OS itself: the Library's rudolf-wine (Debian's Wine rebuilt with Rudolf OS's game fixes). Its image holds PKGINFO,
 * debs/ (the .deb files, nothing else) and, optionally, source/ (plain files: the source it was built from); PKGINFO's
 *  debian = 13  (the Debian it was built for),  debs = NAME...  (the Debian packages it holds, and the only ones it may
 * stand in for) and, optionally,  main = NAME[:ARCH]...  (installed when it is first given to a Debian without them). A
 * Library key may sign one (the owner's decision of 2026-12-05: Rudolf OS's own Wine in the Library); an outside developer's
 * certificate never. Nothing in it runs on Rudolf OS: it is mounted like any package and handed over only by
 *     rpk debs-list             the installed ones that may be handed over: "NAME VERSION" lines
 *     rpk debs-export NAME DIR  checks the stored file's signature again (a system or Library key), its kind, what it holds,
 *                               a revocation; then copies its .deb files, and .debs, .main and .version, into the empty DIR
 * which rudolf-debian runs (rudolf-debian debs): Debian's apt gets them as a local source pinned above Debian's own. After a
 * debs package is installed, updated or removed, rpk runs  rudolf-debian debs  (RPK_DEBIAN: a test's stand-in).
 * 1.6.4 (docs/plan-1.6.4.md Part 18, item 6): kind  dvdcss  is the Library's "DVD playback (libdvdcss)", rudolf-dvdcss (that name
 * only): TinyCC's bundle and what libdvdcss's build needs, never libdvdcss itself or any CSS code. Its image holds PKGINFO,
 * config.h (libdvdcss's, in place of its configure script), tcc/ (the bundle: folders and plain files only, tcc/tcc the
 * compiler) and, optionally, source/ (plain files: TinyCC's source); PKGINFO's  dvdcss = X.Y.Z  (the libdvdcss version to
 * fetch),  dvdcss_sha256 = HEX  (the SHA-256 VideoLAN publishes for it), optionally  dvdcss_archive = tar.bz2|tar.xz  and
 *  dvdcss_sources = libdvdcss.c css.c ...  (the release's src/ files TinyCC builds; 1.4.3's five when absent),  glibc = 2.N  (the glibc the bundle's headers are
 * from) and  arch = MACHINE . A Library key may sign it (the owner's decision, plan Part 18); an outside developer's certificate
 * never. It adds code that runs for every account, so it is installed only by an administrator ( rpk install --dvdcss , which
 * rudolfd gives after checking an administrator's password); once installed it gets its updates as any package does. It is
 * never mounted at /pkg (no account sees TinyCC); only
 *     rpk dvdcss-export NAME DIR  checks the stored file's signature again (a system or Library key), its kind, what it holds,
 *                                 a revocation; then copies config.h and tcc/ into the empty root's folder DIR, with .dvdcss,
 *                                 .sha256, .glibc and .version (its PKGINFO's)
 * which rudolf-dvdcss build runs; after the package is installed or updated rpk runs  rudolf-dvdcss build , after it is removed
 *  rudolf-dvdcss remove  (RPK_DVDCSS: a test's stand-in).
 * 1.6.5 (docs/plan-1.6.5.md Part 14, item 3): kind  rclone  is the Library's rudolf-rclone (that name only), the program File
 * Explorer's Google Drive, OneDrive and Dropbox go through. An administrator installs and removes it (--rclone); it is checked, put
 * where only root can write and no account can run it, and never mounted:  rpk-rclone.inc ,  rudolf-rclone.h ,  rpk rclone-check . */
#define _GNU_SOURCE
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#include <sys/utsname.h>
#include <openssl/evp.h>
#include "rudolf-dvdcss.h"
#include "rudolf-rclone.h"
/* (1.6.0) names are checked to 40 characters and paths fit their buffers: GCC's guesses about longer ones are noise */
#pragma GCC diagnostic ignored "-Wformat-truncation"

#define MAGIC "RPKSIG01"
#define TRAILER 72
#define DISC_REPO "/live/media/rudolf/pkg"
#define SYS_KEYS "/etc/rudolf/rpk-keys"
#define LIB_KEYS "/etc/rudolf/library-keys"
#define SYS_SOURCES "/etc/rudolf/rpk-sources"
#define MAXP 512

static char ROOT[256], MNT[256];


typedef struct { char *name, *version, *kind, *file, *sha, *title, *summary, *icon, *license, *replaces, *with; long long size; int src; } pkg_t;   /* (1.6.2) replaces: the old names of a renamed package, from the list's 11th field (lists before 1.6.2 have none) */
typedef struct { char loc[512], type[8]; long long serial; int ok, count, lib; char err[160]; } src_t;
static pkg_t AV[MAXP]; static int NAV;
static src_t SRC[16]; static int NSRC;
static unsigned char KEYS[16][32]; static int NKEYS, KLIB[16], KSYS[16];   /* KSYS: (1.6.0) the key is in /etc/rudolf/rpk-keys itself */
static int VSYSFILE;
static char VKEY[48];   /* (1.6.4 Part 2) the key (base64) whose signature verify() last accepted, for the security log and Settings */
static int RCOK;   /* (1.6.5 Part 14, item 3) "--rclone" given (as --dvdcss, below), or an update of the one installed */
static int DCOK;   /* (1.6.4 Part 18, item 6) "--dvdcss" given (rudolfd, after an administrator's password), or an update of the one installed */
static int SXOK;   /* (1.6.0) "--system" given (rudolfd, after an administrator's password): a system extension may be installed or removed */   /* (1.6.0) a key from /etc/rudolf/rpk-keys itself made the last signature verify() accepted */
/* 1.5.9: the revocations the signed package lists carry, and the certificate verify_rpk last accepted */
typedef struct { char what[4]; char a[64]; char b[64]; } rev_t;
static rev_t REV[256]; static int NREV;
static struct { char name[64], github[64], key[48], prefix[48], expires[16]; } CERT;

static void die(const char *f, ...) { va_list a; va_start(a, f); fputs("rpk: ", stderr); vfprintf(stderr, f, a); fputc('\n', stderr); va_end(a); exit(1); }
static int SAYERR;   /* (1.6.4 Part 2) rpk sysext-look: its answer is the JSON on stdout, so what install_file says goes to stderr */
static void say(const char *f, ...) { va_list a; va_start(a, f); FILE *o = SAYERR ? stderr : stdout; vfprintf(o, f, a); fputc('\n', o); fflush(o); va_end(a); }
/* 1.5.4: a health-log line (Settings > Security > Health log) for each Library install, update, removal and refusal:
   rudolfd --health library MESSAGE; RPK_HEALTH replaces the program (tests), "" turns it off */
static int spawn(char *const argv[], int quiet);
static const char *HKIND = "library";
static void lib_health(const char *f, ...)
{
	const char *prog = getenv("RPK_HEALTH") ? getenv("RPK_HEALTH") : "/usr/bin/rudolfd";
	if (!*prog || access(prog, X_OK)) return;
	char m[300]; va_list a; va_start(a, f); vsnprintf(m, sizeof m, f, a); va_end(a);
	char *argv[] = {(char *)prog, "--health", (char *)HKIND, m, NULL}; spawn(argv, 1);
}
/* (1.6.0) a health-log line about a system extension (kind "extension") */
#define sx_health(...) do { HKIND = "extension"; lib_health(__VA_ARGS__); HKIND = "library"; } while (0)
static int valid_name(const char *n)
{
	if (!n || !*n || strlen(n) > 40 || !(islower((unsigned char)*n) || isdigit((unsigned char)*n))) return 0;
	for (const char *p = n; *p; p++) if (!(islower((unsigned char)*p) || isdigit((unsigned char)*p) || *p == '-' || *p == '_')) return 0;
	return 1;
}
static char *slurp(const char *path, size_t *len)
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return NULL;
	struct stat st; if (fstat(f, &st) || st.st_size > 64 << 20) { close(f); return NULL; }
	/* files in /proc report size 0, so read until the end */
	size_t cap = st.st_size ? st.st_size + 1 : 65536, n = 0; char *b = malloc(cap); ssize_t r;
	while ((r = read(f, b + n, cap - n - 1)) > 0) { n += r; if (n + 1 >= cap) { if (cap > (64u << 20)) break; cap *= 2; b = realloc(b, cap); } }
	close(f); b[n] = 0; if (len) *len = n; return b;
}
static void jstr(const char *s)
{
	putchar('"');
	for (; s && *s; s++) {
		unsigned char c = *s;
		if (c == '"' || c == '\\') printf("\\%c", c); else if (c == '\n') fputs("\\n", stdout); else if (c == '\t') fputs("\\t", stdout);
		else if (c < 0x20) printf("\\u%04x", c); else putchar(c);
	}
	putchar('"');
}
/* run a program without a shell; returns its exit status */
static int spawn(char *const argv[], int quiet)
{
	pid_t p = fork(); if (p < 0) return -1;
	if (!p) { if (quiet) { int n = open("/dev/null", O_WRONLY); dup2(n, 1); dup2(n, 2); } execvp(argv[0], argv); _exit(127); }
	int st; while (waitpid(p, &st, 0) < 0 && errno == EINTR); return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
}
static void mkdirs(const char *d) { char t[512]; snprintf(t, sizeof t, "%s", d); for (char *p = t + 1; *p; p++) if (*p == '/') { *p = 0; mkdir(t, 0755); *p = '/'; } mkdir(t, 0755); }

/* ---------------- crypto */
static int sha256_file(const char *path, long long limit, char hex[65])
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return -1;
	EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_DigestInit_ex(c, EVP_sha256(), NULL);
	unsigned char buf[65536]; long long done = 0; ssize_t n;
	while ((limit < 0 || done < limit) && (n = read(f, buf, limit < 0 || limit - done > (long long)sizeof buf ? (long long)sizeof buf : limit - done)) > 0) { EVP_DigestUpdate(c, buf, n); done += n; }
	close(f);
	unsigned char md[32]; unsigned int ml; EVP_DigestFinal_ex(c, md, &ml); EVP_MD_CTX_free(c);
	if (limit >= 0 && done != limit) return -1;
	for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", md[i]);
	return 0;
}
static void load_keys_from(const char *path, int lib, int sysfile)
{
	char *t = slurp(path, NULL); if (!t) return;
	for (char *l = strtok(t, "\n"); l && NKEYS < 16; l = strtok(NULL, "\n")) {
		while (isspace((unsigned char)*l)) l++;
		if (!*l || *l == '#') continue;
		char *e = l; while (*e && !isspace((unsigned char)*e)) e++; *e = 0;
		unsigned char raw[64]; int n = EVP_DecodeBlock(raw, (unsigned char *)l, strlen(l));
		if (strlen(l) == 44 && n >= 32) { KLIB[NKEYS] = lib; KSYS[NKEYS] = sysfile; memcpy(KEYS[NKEYS++], raw, 32); }
	}
	free(t);
}
static void load_keys(void)
{
	char p[300]; NKEYS = 0;
	load_keys_from(getenv("RPK_KEYS") ? getenv("RPK_KEYS") : SYS_KEYS, 0, 1);
	load_keys_from(getenv("RPK_LIBRARY_KEYS") ? getenv("RPK_LIBRARY_KEYS") : LIB_KEYS, 1, 0);
	snprintf(p, sizeof p, "%s/keys", ROOT); load_keys_from(p, 0, 0);
}
/* 0: no trusted key signed it; 1: a system key did; 2: only a Library key did */
static int verify(const unsigned char *msg, size_t len, const unsigned char *sig)
{
	int lib = 0, sys = 0, ki = -1; VSYSFILE = 0; VKEY[0] = 0;
	for (int i = 0; i < NKEYS; i++) {
		EVP_PKEY *k = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, KEYS[i], 32); if (!k) continue;
		EVP_MD_CTX *c = EVP_MD_CTX_new(); int ok = EVP_DigestVerifyInit(c, NULL, NULL, NULL, k) == 1 && EVP_DigestVerify(c, sig, 64, msg, len) == 1;
		EVP_MD_CTX_free(c); EVP_PKEY_free(k);
		if (ok && KSYS[i]) { VSYSFILE = 1; EVP_EncodeBlock((unsigned char *)VKEY, KEYS[i], 32); return 1; }
		if (ok && !KLIB[i]) { if (!sys) ki = i; sys = 1; }
		else if (ok) { if (!sys && !lib) ki = i; lib = 1; }
	}
	if (ki >= 0) EVP_EncodeBlock((unsigned char *)VKEY, KEYS[ki], 32);
	return sys ? 1 : lib ? 2 : 0;
}
static int VCLASS;   /* what verify_rpk found: 1 a system key, 2 only a Library key, 3 a developer's certificate */
static int key_b64(const char *b, unsigned char out[32]) { unsigned char raw[64]; return strlen(b) == 44 && EVP_DecodeBlock(raw, (const unsigned char *)b, 44) >= 32 ? (memcpy(out, raw, 32), 0) : -1; }
static int verify_with(const unsigned char k32[32], const unsigned char *msg, size_t len, const unsigned char *sig)
{
	EVP_PKEY *k = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, k32, 32); if (!k) return 0;
	EVP_MD_CTX *c = EVP_MD_CTX_new(); int ok = EVP_DigestVerifyInit(c, NULL, NULL, NULL, k) == 1 && EVP_DigestVerify(c, sig, 64, msg, len) == 1;
	EVP_MD_CTX_free(c); EVP_PKEY_free(k); return ok;
}
static int revoked(const char *what, const char *a, const char *b)
{
	for (int i = 0; i < NREV; i++) if (!strcmp(REV[i].what, what) && !strcmp(REV[i].a, a) && (!b || !strcmp(REV[i].b, "*") || !strcmp(REV[i].b, b))) return 1;
	return 0;
}
static void today(char *d) { time_t now = time(NULL); strftime(d, 16, "%Y-%m-%d", gmtime(&now)); }
/* a developer's certificate (text + signature): signed by a trusted key; fills CERT. 0 or a reason */
static const char *check_cert(const char *t, size_t n, const unsigned char *sig)
{
	if (!verify((const unsigned char *)t, n, sig)) return "its developer certificate is not signed by the Rudolf OS Library";
	if (strncmp(t, "rpk-cert 1\n", 11)) return "its developer certificate is not one";
	memset(&CERT, 0, sizeof CERT); char *c = strndup(t, n);
	for (char *l = strtok(c, "\n"); l; l = strtok(NULL, "\n")) {
		char *v = strchr(l, ' '); if (!v) continue; *v++ = 0;
		if (!strcmp(l, "name")) snprintf(CERT.name, sizeof CERT.name, "%s", v); else if (!strcmp(l, "github")) snprintf(CERT.github, sizeof CERT.github, "%s", v);
		else if (!strcmp(l, "key")) snprintf(CERT.key, sizeof CERT.key, "%s", v); else if (!strcmp(l, "prefix")) snprintf(CERT.prefix, sizeof CERT.prefix, "%s", v);
		else if (!strcmp(l, "expires")) snprintf(CERT.expires, sizeof CERT.expires, "%s", v);
	}
	free(c);
	char d[16]; today(d);
	if (!*CERT.key || !*CERT.prefix || strlen(CERT.prefix) < 3 || !*CERT.expires) return "its developer certificate is incomplete";
	if (strcmp(CERT.expires, d) < 0) return "its developer certificate has expired";
	if (revoked("key", CERT.key, NULL)) return "its developer's key was revoked by the Rudolf OS Library";
	return NULL;
}
/* checks the trailer; returns the squashfs length, or -1 with a reason */
static long long verify_rpk(const char *path, const char **why)
{
	struct stat st; if (stat(path, &st) || st.st_size < 4096 + TRAILER) { *why = "not a package file"; return -1; }
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) { *why = "cannot read it"; return -1; }
	unsigned char t[TRAILER]; int ok = pread(f, t, TRAILER, st.st_size - TRAILER) == TRAILER;
	if (!ok || (memcmp(t + 64, MAGIC, 8) && memcmp(t + 64, "RPKSIG02", 8))) { close(f); *why = "not a signed Rudolf package"; return -1; }
	long long body = st.st_size - TRAILER;
	int dev = !memcmp(t + 64, "RPKSIG02", 8); unsigned char ck[32];
	if (dev) {
		unsigned char h[12]; if (body < 12 || pread(f, h, 12, body - 12) != 12 || memcmp(h + 4, "RPKCERT1", 8)) { close(f); *why = "its developer certificate is missing"; return -1; }
		long long cl = h[0] | h[1] << 8 | h[2] << 16 | (long long)h[3] << 24;
		if (cl < 20 || cl > 4000 || body < 12 + 64 + cl + 4096) { close(f); *why = "its developer certificate is damaged"; return -1; }
		char *ct = malloc(cl + 1); unsigned char cs[64];
		ok = pread(f, ct, cl, body - 12 - 64 - cl) == cl && pread(f, cs, 64, body - 12 - 64) == 64; ct[ok ? cl : 0] = 0;
		const char *w = ok ? check_cert(ct, cl, cs) : "its developer certificate cannot be read"; free(ct);
		if (w) { close(f); *why = w; return -1; }
		if (key_b64(CERT.key, ck)) { close(f); *why = "its developer certificate is damaged"; return -1; }
		body -= 12 + 64 + cl;
	}
	close(f);
	char hex[65], msg[80];
	if (sha256_file(path, body, hex)) { *why = "cannot read it"; return -1; }
	snprintf(msg, sizeof msg, "rpk1 %s", hex);
	if (dev) { if (!verify_with(ck, (unsigned char *)msg, strlen(msg), t)) { *why = "the signature is not from the developer its certificate names"; return -1; } VCLASS = 3; return body; }
	if (!(VCLASS = verify((unsigned char *)msg, strlen(msg), t))) { *why = "the signature is not from a trusted key"; return -1; }
	return body;
}

/* ---------------- package info (PKGINFO: key = value) */
typedef struct { char k[24][24]; char v[24][400]; int n; } info_t;
static int read_info(const char *path, info_t *in)
{
	in->n = 0; char *t = slurp(path, NULL); if (!t) return -1;
	for (char *l = strtok(t, "\n"); l && in->n < 24; l = strtok(NULL, "\n")) {
		char *eq = strchr(l, '='); if (!eq || *l == '#') continue;
		char *k = l, *v = eq + 1; *eq = 0;
		while (*k && isspace((unsigned char)*k)) k++; for (char *e = eq - 1; e >= k && isspace((unsigned char)*e); e--) *e = 0;
		while (*v && isspace((unsigned char)*v)) v++; for (char *e = v + strlen(v) - 1; e >= v && isspace((unsigned char)*e); e--) *e = 0;
		snprintf(in->k[in->n], 24, "%s", k); snprintf(in->v[in->n], 400, "%s", v); in->n++;
	}
	free(t); return 0;
}
static const char *iget(info_t *in, const char *k) { for (int i = 0; i < in->n; i++) if (!strcmp(in->k[i], k)) return in->v[i]; return ""; }

/* ---------------- sources and indexes */
static void kernel_rel(char out[80]);
static void add_src(const char *loc)
{
	if (NSRC >= 16) return;
	src_t *s = &SRC[NSRC++]; memset(s, 0, sizeof *s); snprintf(s->loc, sizeof s->loc, "%s", loc);
	snprintf(s->type, sizeof s->type, "%s", !strncmp(loc, "http://", 7) || !strncmp(loc, "https://", 8) ? "web" : "folder");
}
static void load_sources(void)
{
	NSRC = 0; const char *d = getenv("RPK_DISC") ? getenv("RPK_DISC") : DISC_REPO;
	struct stat st; if (!stat(d, &st) && S_ISDIR(st.st_mode)) { add_src(d); strcpy(SRC[0].type, "disc"); }
	char p[300]; snprintf(p, sizeof p, "%s/sources", ROOT);
	/* (1.6.0) and the system extensions' list for this base (written into the base by ci_release.sh) */
	const char *files[3] = { getenv("RPK_SOURCES") ? getenv("RPK_SOURCES") : SYS_SOURCES, p, getenv("RPK_SYSEXT_SOURCE") ? getenv("RPK_SYSEXT_SOURCE") : "/usr/share/rudolf/sysext-source" };
	for (int f = 0; f < 3; f++) {
		char *t = slurp(files[f], NULL); if (!t) continue;
		for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
			if (*l != '/' && strncmp(l, "http", 4)) continue;
			/* (1.6.3 Part 19) the extensions' list for this base and kernel: "%k" in sysext-source is the kernel
			   (RPK_KERNEL, else the running one): an extension with kernel modules is published for each release's
			   kernel (ext-ABI16-KVER), so rudolf-update finds the new slot's builds with RPK_KERNEL set to its kernel */
			char ex[300]; const char *k = f == 2 ? strstr(l, "%k") : NULL;
			if (k) { char kr[80]; kernel_rel(kr); if (!*kr || kr[0] == '.' || strspn(kr, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.+_-") != strlen(kr)) continue;
				snprintf(ex, sizeof ex, "%.*s%s%s", (int)(k - l), l, kr, k + 2); l = ex; }
			int dup = 0; for (int i = 0; i < NSRC; i++) if (!strcmp(SRC[i].loc, l)) dup = 1;
			if (!dup) add_src(l);
		}
		free(t);
	}
}
static int fetch(src_t *s, const char *file, const char *dest)
{
	char from[800]; snprintf(from, sizeof from, "%s/%s", s->loc, file);
	unlink(dest);
	if (!strcmp(s->type, "web")) { char *a[] = {"wget", "-q", "-T", "30", "-O", (char *)dest, from, NULL}; return spawn(a, 1) || access(dest, R_OK) ? -1 : 0; }
	char *a[] = {"cp", from, (char *)dest, NULL}; return spawn(a, 1);
}
static char *field(char **p) { char *s = *p; if (!s) return ""; char *t = strchr(s, '\t'); if (t) { *t = 0; *p = t + 1; } else *p = NULL; return s; }
/* parses a verified index into AV; returns the package count or -1 */
static int parse_index(char *t, int src, long long *serial, char *expires)
{
	int n = 0; *serial = 0; expires[0] = 0;
	if (strncmp(t, "rpk-index 1\n", 12)) return -1;
	for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
		if (!strncmp(l, "serial ", 7)) *serial = atoll(l + 7);
		else if (!strncmp(l, "expires ", 8)) snprintf(expires, 16, "%s", l + 8);
		else if (!strncmp(l, "R\t", 2) && NREV < 256) {   /* (1.5.9) a revocation */
			char *p = l + 2; rev_t *r = &REV[NREV]; snprintf(r->what, sizeof r->what, "%s", field(&p)); snprintf(r->a, sizeof r->a, "%s", field(&p)); snprintf(r->b, sizeof r->b, "%s", field(&p));
			if ((!strcmp(r->what, "key") || !strcmp(r->what, "pkg")) && *r->a) NREV++;
		}
		else if (!strncmp(l, "P\t", 2) && NAV < MAXP) {
			char *p = l + 2; pkg_t *k = &AV[NAV];
			k->name = strdup(field(&p)); k->version = strdup(field(&p)); k->kind = strdup(field(&p)); k->size = atoll(field(&p));
			k->sha = strdup(field(&p)); k->file = strdup(field(&p)); k->title = strdup(field(&p)); k->summary = strdup(field(&p));
			k->icon = strdup(field(&p)); k->license = strdup(field(&p)); k->replaces = strdup(field(&p)); k->with = strdup(field(&p)); k->src = src;   /* (1.6.5 Part 20) with: the 12th field */
			if (valid_name(k->name) && strlen(k->sha) == 64 && !strchr(k->file, '/') && k->file[0] != '.') { NAV++; n++; }
		}
	}
	return n;
}
static int load_index(int i, const char *idx, const char *sig, int check_expiry)
{
	src_t *s = &SRC[i]; size_t il, sl; char *t = slurp(idx, &il), *g = slurp(sig, &sl);
	/* the disc's own read-only repository is trusted like the system on the same disc: its list is not
	   signature-checked, but every package from it must still match the SHA-256 in that list */
	int disc = !strcmp(s->type, "disc");
	if (!t || (!g && !disc)) { snprintf(s->err, sizeof s->err, "no package list yet (run rpk refresh)"); free(t); free(g); return -1; }
	int v = disc ? 1 : sl == 64 ? verify((unsigned char *)t, il, (unsigned char *)g) : 0;
	if (!v) { snprintf(s->err, sizeof s->err, "the package list is not signed by a trusted key"); free(t); free(g); return -1; }
	s->lib = v == 2;
	char exp[16]; int n = parse_index(t, i, &s->serial, exp);
	free(g);
	if (n < 0) { snprintf(s->err, sizeof s->err, "the package list is damaged"); return -1; }
	if (check_expiry && exp[0]) { char today[16]; time_t now = time(NULL); strftime(today, sizeof today, "%Y-%m-%d", gmtime(&now)); if (strcmp(exp, today) < 0) { snprintf(s->err, sizeof s->err, "the package list expired on %s", exp); NAV -= n; return -1; } }
	s->ok = 1; s->count = n; return n;
}
static void idx_paths(int i, char *idx, char *sig, size_t n)
{
	/* cache file named after the source, so reordering sources keeps each one's cache */
	unsigned long h = 5381; for (const char *p = SRC[i].loc; *p; p++) h = h * 33 + (unsigned char)*p;
	snprintf(idx, n, "%s/index/%lx.txt", ROOT, h); snprintf(sig, n, "%s/index/%lx.sig", ROOT, h);
}
static void load_available(void)
{
	NAV = 0; NREV = 0; char idx[400], sig[400];
	for (int i = 0; i < NSRC; i++) {
		if (!strcmp(SRC[i].type, "web")) { idx_paths(i, idx, sig, sizeof idx); load_index(i, idx, sig, 1); }
		else { snprintf(idx, sizeof idx, "%s/index.txt", SRC[i].loc); snprintf(sig, sizeof sig, "%s/index.sig", SRC[i].loc); load_index(i, idx, sig, 0); }
	}
}
static pkg_t *best(const char *name)
{
	pkg_t *b = NULL;
	for (int i = 0; i < NAV; i++) if (!strcmp(AV[i].name, name) && (!b || strverscmp(AV[i].version, b->version) > 0)) b = &AV[i];
	return b;
}
/* (1.6.2) a renamed package (Ember Reach became Rifthelm, rudolf-emberreach rudolf-rifthelm, 2026-12-05): the Library
   lists the new name with the old one in its "replaces" field (and the package's own PKGINFO says the same). NAME is
   in a list of names separated by commas or spaces */
static int lists_name(const char *list, const char *name)
{
	size_t n = strlen(name);
	for (const char *s = list; s && *s; ) { while (*s == ',' || *s == ' ') s++; const char *e = s; while (*e && *e != ',' && *e != ' ') e++; if ((size_t)(e - s) == n && n && !strncmp(s, name, n)) return 1; s = e; }
	return 0;
}
/* the Library's newest package that replaces OLD: only a Library source's, only an app's files (never a system
   package or an outside developer's: those are never renamed this way), never OLD itself */
static pkg_t *replacement(const char *old)
{
	pkg_t *r = NULL;
	for (int i = 0; i < NAV; i++) { pkg_t *k = &AV[i];
		if (!SRC[k->src].lib || (strcmp(k->kind, "webapp") && strcmp(k->kind, "addon")) || !strcmp(k->name, old) || !lists_name(k->replaces, old) || best(k->name) != k) continue;
		if (!r || strverscmp(k->version, r->version) > 0) r = k; }
	return r;
}
static int list_installed(char names[][48], int max);
static void umount_pkg(const char *name);
static int installed_info(const char *name, info_t *in);
static int rclone_drop(void);   /* (1.6.5 Part 14: rpk-rclone.inc) */
/* 1.5.9: installed packages the Library revoked (the package, or its developer's key) are disabled: unmounted, kept
   with the reason (status shows it; removing them is the person's choice) */
static void revoke_installed(void)
{
	NAV = 0; NREV = 0; load_available();
	char n[MAXP][48]; int k = list_installed(n, MAXP);
	for (int i = 0; i < k; i++) {
		info_t in; if (installed_info(n[i], &in)) continue;
		const char *why = revoked("pkg", n[i], iget(&in, "version")) ? "the Rudolf OS Library revoked this package"
			: !strcmp(iget(&in, "signed"), "developer") && revoked("key", iget(&in, "certkey"), NULL) ? "the Rudolf OS Library revoked its developer's key" : NULL;
		char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, n[i]);
		if (!why) continue;
		if (!strcmp(iget(&in, "kind"), "rclone") && rclone_drop()) say("  its program could not be taken away");   /* (1.6.5 Part 14: it is not in the mount; tried at each refresh until it is gone) */
		if (!access(dis, F_OK)) continue;
		umount_pkg(n[i]); FILE *o = fopen(dis, "w"); if (o) { fprintf(o, "%s\n", why); fclose(o); }
		say("Disabled %s: %s", n[i], why); lib_health("disabled %s %s: %s", n[i], iget(&in, "version"), why);
	}
}
static void refresh(void)
{
	char idx[400], sig[400], ti[420], ts[420];
	for (int i = 0; i < NSRC; i++) {
		if (strcmp(SRC[i].type, "web")) { say("%s: %s", SRC[i].type, SRC[i].loc); continue; }
		say("Checking %s", SRC[i].loc);
		idx_paths(i, idx, sig, sizeof idx); snprintf(ti, sizeof ti, "%s.new", idx); snprintf(ts, sizeof ts, "%s.new", sig);
		if (fetch(&SRC[i], "index.txt", ti) || fetch(&SRC[i], "index.sig", ts)) { say("  could not download the package list"); continue; }
		/* load the old serial, then check the new list before replacing it */
		long long old = 0; int save = NAV;
		if (load_index(i, idx, sig, 0) >= 0) old = SRC[i].serial;
		NAV = save; SRC[i].ok = 0;
		if (load_index(i, ti, ts, 1) < 0) { say("  refused: %s", SRC[i].err); unlink(ti); unlink(ts); NAV = save; continue; }
		NAV = save;
		if (SRC[i].serial < old) { say("  refused: this list is older than the one already here"); unlink(ti); unlink(ts); continue; }
		rename(ti, idx); rename(ts, sig); say("  %d packages", SRC[i].count);
	}
	revoke_installed();
}

/* ---------------- installed packages */
static int is_mounted(const char *dir)
{
	char *m = slurp("/proc/self/mounts", NULL); if (!m) return 0;
	char pat[300]; snprintf(pat, sizeof pat, " %s ", dir); int r = strstr(m, pat) != NULL; free(m); return r;
}
static int installed_info(const char *name, info_t *in);
static int mount_pkg(const char *name)
{
	{ info_t in; if (!installed_info(name, &in) && !strcmp(iget(&in, "kind"), "sysext")) return 0; }   /* (1.6.0: laid over the system at start, not here) */
	{ info_t in; if (!installed_info(name, &in) && !strcmp(iget(&in, "kind"), "dvdcss")) return 0; }   /* (1.6.4 Part 18, item 6: never where an account sees TinyCC) */
	{ info_t in; if (!installed_info(name, &in) && !strcmp(iget(&in, "kind"), "rclone")) return 0; }   /* (1.6.5 Part 14: never where an account can run it) */
	char file[400], dir[300]; snprintf(file, sizeof file, "%s/store/%s.rpk", ROOT, name); snprintf(dir, sizeof dir, "%s/%s", MNT, name);
	if (is_mounted(dir)) return 0;
	{ char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, name); if (!access(dis, F_OK)) return 0; }   /* (1.5.9: revoked) */
	mkdirs(dir);
	char *a[] = {"mount", "-t", "squashfs", "-o", "loop,ro", file, dir, NULL}; return spawn(a, 1);
}
static void umount_pkg(const char *name)
{
	char dir[300]; snprintf(dir, sizeof dir, "%s/%s", MNT, name);
	if (is_mounted(dir)) { char *a[] = {"umount", "-d", dir, NULL}; if (spawn(a, 1)) { char *b[] = {"umount", "-l", dir, NULL}; spawn(b, 1); } }
	rmdir(dir);
}
static int installed_info(const char *name, info_t *in) { char p[400]; snprintf(p, sizeof p, "%s/db/%s.info", ROOT, name); return read_info(p, in); }
static int list_installed(char names[][48], int max)
{
	char d[300]; snprintf(d, sizeof d, "%s/db", ROOT); DIR *dd = opendir(d); int n = 0; if (!dd) return 0;
	struct dirent *e;
	while ((e = readdir(dd)) && n < max) { size_t l = strlen(e->d_name); if (l > 5 && !strcmp(e->d_name + l - 5, ".info") && l - 5 < 48) { memcpy(names[n], e->d_name, l - 5); names[n][l - 5] = 0; if (valid_name(names[n])) n++; } }
	closedir(dd);
	for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) if (strcmp(names[i], names[j]) > 0) { char t[48]; memcpy(t, names[i], 48); memcpy(names[i], names[j], 48); memcpy(names[j], t, 48); }
	return n;
}
/* ---------------- (1.6.0, plan Part 13) system extensions */
#include <sys/utsname.h>
#define BASE_ABI "/usr/share/rudolf/base-abi"
/* this base's ABI (a hash of its libraries, written by ci_release.sh), or "" */
static void base_abi(char out[80])
{
	out[0] = 0; char *t = slurp(getenv("RPK_BASE_ABI") ? getenv("RPK_BASE_ABI") : BASE_ABI, NULL); if (!t) return;
	size_t n = strcspn(t, " \t\r\n"); if (n < 80) { memcpy(out, t, n); out[n] = 0; } free(t);
}
static void kernel_rel(char out[80])
{
	if (getenv("RPK_KERNEL")) { snprintf(out, 80, "%s", getenv("RPK_KERNEL")); return; }
	struct utsname u; if (uname(&u)) out[0] = 0; else snprintf(out, 80, "%s", u.release);
}
/* why an extension's PKGINFO does not fit this system (NULL: it fits) */
static const char *sysext_fits(info_t *in)
{
	static char why[200]; char abi[80], kr[80]; base_abi(abi); kernel_rel(kr);
	const char *b = iget(in, "base"), *k = iget(in, "kernel");
	if (!*abi) return "this Rudolf OS has no base ABI (/usr/share/rudolf/base-abi): it takes no system extensions";
	if (!*b) return "it does not say which Rudolf OS base it was built for";
	if (strcmp(b, abi)) { snprintf(why, sizeof why, "it was built for another Rudolf OS base (%.16s, this one is %.16s)", b, abi); return why; }
	if (*k && strcmp(k, kr)) { snprintf(why, sizeof why, "it was built for Linux %.40s, this computer runs %.40s", k, kr); return why; }
	return NULL;
}
/* what an extension may hold: PKGINFO, licenses/, and under usr/, lib/firmware/ and lib/modules/KVER/extra/ only (KVER
   its kernel line); at most one start script, usr/lib/rudolf/ext.d/NAME.start; no device files. NULL: it may */
static const char *sysext_walk(const char *top, const char *rel, const char *name, const char *kver, int *starts)
{
	char d[1200]; snprintf(d, sizeof d, "%s%s%s", top, *rel ? "/" : "", rel);
	DIR *dd = opendir(d); if (!dd) return "its files cannot be read";
	struct dirent *e; const char *bad = NULL;
	while (!bad && (e = readdir(dd))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char r[1200]; snprintf(r, sizeof r, "%s%s%s", rel, *rel ? "/" : "", e->d_name);
		char f[1300]; snprintf(f, sizeof f, "%s/%s", top, r); struct stat st; if (lstat(f, &st)) { bad = "its files cannot be read"; break; }
		int dir = S_ISDIR(st.st_mode);
		if (!*rel) { if (!strcmp(r, "PKGINFO") && S_ISREG(st.st_mode)) continue; if (dir && (!strcmp(r, "licenses") || !strcmp(r, "usr") || !strcmp(r, "lib"))) { if (strcmp(r, "licenses")) bad = sysext_walk(top, r, name, kver, starts); continue; }
			bad = "it holds files outside usr/, lib/firmware and lib/modules"; break; }
		if (!strcmp(rel, "lib")) { if (dir && (!strcmp(e->d_name, "firmware") || !strcmp(e->d_name, "modules"))) { bad = sysext_walk(top, r, name, kver, starts); continue; } bad = "it holds files in lib/ other than firmware and modules"; break; }
		if (!strcmp(rel, "lib/modules")) { if (dir && *kver && !strcmp(e->d_name, kver)) { bad = sysext_walk(top, r, name, kver, starts); continue; } bad = "its kernel modules are not for the kernel its PKGINFO names"; break; }
		if (!strncmp(rel, "lib/modules/", 12) && !strchr(rel + 12, '/')) { if (dir && !strcmp(e->d_name, "extra")) { bad = sysext_walk(top, r, name, kver, starts); continue; } bad = "its kernel modules must be in lib/modules/KVER/extra"; break; }
		if (!S_ISREG(st.st_mode) && !dir && !S_ISLNK(st.st_mode)) { bad = "it holds a device, pipe or socket"; break; }
		if (!strcmp(rel, "usr/lib/rudolf/ext.d")) { char want[100]; snprintf(want, sizeof want, "%s.start", name);
			if (strcmp(e->d_name, want) || !S_ISREG(st.st_mode)) { bad = "its only start script may be usr/lib/rudolf/ext.d/NAME.start"; break; } (*starts)++; continue; }
		if (dir) bad = sysext_walk(top, r, name, kver, starts);
	}
	closedir(dd); return bad;
}
/* (1.6.3 Part 19, item 4) a kernel module anywhere in a package's files (a .ko, compressed or not): a Library package may
   never hold one, so that the Library hosting the system extensions' files gives its key no way to the kernel */
static int has_kmod(const char *dir, int depth)
{
	if (depth > 24) return 1;
	DIR *dd = opendir(dir); if (!dd) return 0; struct dirent *e; int found = 0;
	while (!found && (e = readdir(dd))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char f[1300]; snprintf(f, sizeof f, "%s/%s", dir, e->d_name); struct stat st; if (lstat(f, &st)) continue;
		if (S_ISDIR(st.st_mode)) { found = has_kmod(f, depth + 1); continue; }
		const char *k = strstr(e->d_name, ".ko"); if (k && (!k[3] || !strcmp(k + 3, ".xz") || !strcmp(k + 3, ".zst") || !strcmp(k + 3, ".gz"))) found = 1;
	}
	closedir(dd); return found;
}
/* (1.6.4 Part 2, item 2) what an extension holds, for Settings, rpk ext add and the security log, and whether it would
   replace a file of Rudolf OS's own: an extension adds, it never replaces. /usr/lib/rudolf/sysext leaves such an extension
   out at every start; since 1.6.4 it is refused before it is installed, from a file or from the extensions' list (sx_clash:
   a file another extension in use has is refused too; its own update is not a clash). RPK_SYSROOT (the system's root, "/" by default) and RPK_SYSEXT_RUN (/run/rudolf/ext) are for the tests. */
typedef struct { char *list; size_t ll, lc; int files, mods, start, more; char clash[240]; const char *name, *kver; } sxscan_t;
static void sx_add(sxscan_t *S, const char *rel)
{
	S->files++; if (S->files > 400) { S->more++; return; }
	size_t n = strlen(rel) + 2; if (S->ll + n + 1 > S->lc) { S->lc = (S->lc + n) * 2 + 4096; S->list = realloc(S->list, S->lc); }
	S->list[S->ll++] = '/'; memcpy(S->list + S->ll, rel, n - 2); S->ll += n - 2; S->list[S->ll++] = '\n'; S->list[S->ll] = 0;
}
static int sx_exists(const char *p) { struct stat st; return !lstat(p, &st); }
/* a file the system has now (RPK_SYSROOT/REL, the base with the extensions in use over it) is the base's unless an extension in
   use brings it (/run/rudolf/ext/NAME/REL, each one's image): the base's, or another extension's, is a clash; one the
   extension itself brings is its own (an update while it is in use) */
static void sx_clash(sxscan_t *S, const char *rel)
{
	if (S->clash[0]) return;
	const char *sr = getenv("RPK_SYSROOT") ? getenv("RPK_SYSROOT") : "/", *ru = getenv("RPK_SYSEXT_RUN") ? getenv("RPK_SYSEXT_RUN") : "/run/rudolf/ext";
	char b[1400]; snprintf(b, sizeof b, "%s%s%s", sr, sr[strlen(sr) - 1] == '/' ? "" : "/", rel);
	if (!sx_exists(b)) return;
	char other[48] = ""; int own = 0;
	DIR *d = opendir(ru); struct dirent *e;
	while (d && (e = readdir(d))) { if (e->d_name[0] == '.' || !valid_name(e->d_name)) continue;
		char o[1400]; snprintf(o, sizeof o, "%s/%s/%s", ru, e->d_name, rel); if (!sx_exists(o)) continue;
		if (!strcmp(e->d_name, S->name)) own = 1; else if (!other[0]) snprintf(other, sizeof other, "%s", e->d_name); }
	if (d) closedir(d);
	if (other[0]) snprintf(S->clash, sizeof S->clash, "the system extension %.40s already has /%.160s", other, rel);
	else if (!own) snprintf(S->clash, sizeof S->clash, "it would replace /%.180s, which Rudolf OS itself has", rel);
}
static void sx_scan(const char *top, const char *rel, sxscan_t *S, int check, int depth)
{
	if (depth > 32) return;
	char d[1200]; snprintf(d, sizeof d, "%s%s%s", top, *rel ? "/" : "", rel);
	DIR *dd = opendir(d); if (!dd) return; struct dirent *e;
	char *names[4096]; int n = 0;
	while ((e = readdir(dd)) && n < 4096) { if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) names[n++] = strdup(e->d_name); }
	closedir(dd);
	for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) if (strcmp(names[i], names[j]) > 0) { char *t = names[i]; names[i] = names[j]; names[j] = t; }
	for (int i = 0; i < n; i++) {
		char r[1200]; snprintf(r, sizeof r, "%s%s%s", rel, *rel ? "/" : "", names[i]); free(names[i]);
		if (!*rel && strcmp(r, "usr") && strcmp(r, "lib")) continue;   /* (PKGINFO, licenses/: the package's own) */
		char f[1300]; snprintf(f, sizeof f, "%s/%s", top, r); struct stat st; if (lstat(f, &st)) continue;
		if (S_ISDIR(st.st_mode)) { sx_scan(top, r, S, check, depth + 1); continue; }
		sx_add(S, r);
		const char *k = strstr(r, ".ko"); if (k && (!k[3] || !strcmp(k + 3, ".xz") || !strcmp(k + 3, ".zst") || !strcmp(k + 3, ".gz"))) S->mods++;
		if (!strncmp(r, "usr/lib/rudolf/ext.d/", 21)) S->start = 1;
		if (check) sx_clash(S, r);
	}
}
/* ---------------- (1.6.4 Part 9, item 4) Debian packages for Rudolf OS's Debian (kind debs) */
#define DEBS_MAX 48
/* a Debian package name (Debian Policy 5.6.1: lower case, digits, + - . ; two characters or more), at most 60 here */
static int deb_name_ok(const char *n, size_t l)
{
	if (l < 2 || l > 60 || !(islower((unsigned char)*n) || isdigit((unsigned char)*n))) return 0;
	for (size_t i = 0; i < l; i++) if (!islower((unsigned char)n[i]) && !isdigit((unsigned char)n[i]) && !strchr("+-.", n[i])) return 0;
	return 1;
}
/* is the word W (length l) in the space-separated list? */
static int in_words(const char *list, const char *w, size_t l)
{
	for (const char *p = list; *p; ) { while (*p == ' ') p++; const char *e = p; while (*e && *e != ' ') e++;
		if ((size_t)(e - p) == l && !strncmp(p, w, l)) return 1; p = e; }
	return 0;
}
/* a file name rpk copies out of debs/ (and rudolf-debian's script checks again): FILE.deb of [A-Za-z0-9._+~-] */
static int deb_file_ok(const char *n)
{
	size_t l = strlen(n); if (l < 5 || l > 200 || strcmp(n + l - 4, ".deb") || *n == '.') return 0;
	for (const char *p = n; *p; p++) if (!isalnum((unsigned char)*p) && !strchr("._+~-", *p)) return 0;
	return 1;
}
/* what a debs package may hold, and what its PKGINFO must say. NULL: it may */
static const char *debs_fits(info_t *in, const char *top, int cls)
{
	if (cls == 3) return "a package from an outside developer cannot hold Debian packages";
	if (strcmp(iget(in, "debian"), "13")) return "it does not say it was built for Debian 13 (debian = 13)";
	const char *l = iget(in, "debs"); int n = 0;
	for (const char *p = l; *p; ) { while (*p == ' ') p++; if (!*p) break; const char *e = p; while (*e && *e != ' ') e++;
		if (!deb_name_ok(p, e - p)) return "its list of Debian packages (debs = ...) has a name Debian would not take"; n++; p = e; }
	if (!n || n > DEBS_MAX) return "its list of Debian packages (debs = ...) is empty or too long";
	for (const char *p = iget(in, "main"); *p; ) { while (*p == ' ') p++; if (!*p) break; const char *e = p; while (*e && *e != ' ') e++;
		const char *c = memchr(p, ':', e - p); size_t nl = c ? (size_t)(c - p) : (size_t)(e - p);
		if (!in_words(l, p, nl) || (c && (e - c - 1 != 4 || strncmp(c + 1, "i386", 4)) && (e - c - 1 != 5 || strncmp(c + 1, "amd64", 5))))
			return "what it installs first (main = ...) must be packages it holds (with :i386 or :amd64 at most)";
		p = e; }
	/* PKGINFO, debs/ with .deb files only (one at least), source/ with plain files only: nothing else, no links, no folders deeper */
	DIR *d = opendir(top); if (!d) return "its files cannot be read";
	struct dirent *e; const char *bad = NULL; int debs = 0;
	while (!bad && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char f[700]; snprintf(f, sizeof f, "%s/%s", top, e->d_name); struct stat st; if (lstat(f, &st)) { bad = "its files cannot be read"; break; }
		if (!strcmp(e->d_name, "PKGINFO") && S_ISREG(st.st_mode)) continue;
		int isd = !strcmp(e->d_name, "debs"), iss = !strcmp(e->d_name, "source");
		if ((!isd && !iss) || !S_ISDIR(st.st_mode)) { bad = "a package of Debian packages holds only PKGINFO, debs/ and source/"; break; }
		DIR *s = opendir(f); struct dirent *g; if (!s) { bad = "its files cannot be read"; break; }
		while (!bad && (g = readdir(s))) {
			if (!strcmp(g->d_name, ".") || !strcmp(g->d_name, "..")) continue;
			char h[1000]; snprintf(h, sizeof h, "%s/%s", f, g->d_name); struct stat gs;
			if (lstat(h, &gs) || !S_ISREG(gs.st_mode)) bad = isd ? "its debs/ holds something other than .deb files" : "its source/ holds something other than plain files";
			else if (isd && !deb_file_ok(g->d_name)) bad = "its debs/ holds something other than .deb files";
			else if (isd) debs++;
		}
		closedir(s);
	}
	closedir(d);
	if (!bad && !debs) bad = "it holds no Debian packages";
	return bad;
}
/* the stand-in for rudolf-debian a test gives (RPK_DEBIAN), or the real one; "" turns it off */
static void debs_hand(void)
{
	const char *prog = getenv("RPK_DEBIAN") ? getenv("RPK_DEBIAN") : "/usr/bin/rudolf-debian";
	if (!*prog || access(prog, X_OK)) { say("  (this Rudolf OS has no Debian to give it to)"); return; }
	char *argv[] = {(char *)prog, "debs", NULL};
	if (spawn(argv, 0)) say("  Debian did not take all of it now: it is given again at Debian's next update, or when Wine is installed");
}
/* rpk debs-list / debs-export (see the top). 0, or 1 with the reason said */
static int debs_ok_installed(const char *name, info_t *in)
{
	char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, name);
	return !installed_info(name, in) && !strcmp(iget(in, "kind"), "debs") && (!strcmp(iget(in, "signed"), "library") || !strcmp(iget(in, "signed"), "system"))
		&& access(dis, F_OK) && !revoked("pkg", name, iget(in, "version"));
}
static int debs_list(void)
{
	char n[MAXP][48]; int k = list_installed(n, MAXP);
	for (int i = 0; i < k; i++) { info_t in; if (debs_ok_installed(n[i], &in)) say("%s %s", n[i], iget(&in, "version")); }
	return 0;
}
static int copy_into(int dfd, const char *from, const char *name)
{
	int s = open(from, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (s < 0) return -1;
	int o = openat(dfd, name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (o < 0) { close(s); return -1; }
	char b[65536]; ssize_t r; int bad = 0;
	while ((r = read(s, b, sizeof b)) > 0) if (write(o, b, r) != r) { bad = 1; break; }
	if (r < 0) bad = 1;
	close(s); if (fchmod(o, 0644)) bad = 1; if (close(o)) bad = 1; return bad ? -1 : 0;
}
static int write_into(int dfd, const char *name, const char *text)
{
	int o = openat(dfd, name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (o < 0) return -1;
	size_t l = strlen(text); int bad = write(o, text, l) != (ssize_t)l || write(o, "\n", 1) != 1; if (close(o)) bad = 1; return bad ? -1 : 0;
}
static int debs_export(const char *name, const char *dir)
{
	info_t in; if (!debs_ok_installed(name, &in)) { say("refused: %s is not an installed package of Debian packages that may be handed over", name); return 1; }
	struct stat ds; if (*dir != '/' || lstat(dir, &ds) || !S_ISDIR(ds.st_mode) || ds.st_uid != 0) { say("refused: %s is not a folder of root's", dir); return 1; }
	int dfd = open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (dfd < 0) { say("refused: %s cannot be opened", dir); return 1; }
	{ DIR *d = fdopendir(dup(dfd)); struct dirent *e; int any = 0; while (d && (e = readdir(d))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) any = 1; if (d) closedir(d);
	  if (any) { close(dfd); say("refused: %s is not empty", dir); return 1; } }
	/* the stored file's signature again, as at its install */
	char file[400]; snprintf(file, sizeof file, "%s/store/%s.rpk", ROOT, name); const char *why = NULL;
	if (verify_rpk(file, &why) < 0) { close(dfd); say("refused: %s", why); return 1; }
	if (VCLASS != 1 && VCLASS != 2) { close(dfd); say("refused: only a package signed by Rudolf OS or its Library is handed to Debian"); return 1; }
	int cls = VCLASS;
	char tmpd[300]; snprintf(tmpd, sizeof tmpd, "%s/tmp/debs-%s", ROOT, name); mkdirs(tmpd);
	char *a[] = {"mount", "-t", "squashfs", "-o", "loop,ro,nodev,nosuid,noexec", file, tmpd, NULL};
	if (spawn(a, 1)) { close(dfd); say("refused: the package image cannot be opened"); return 1; }
	info_t pi; char ip[400]; snprintf(ip, sizeof ip, "%s/PKGINFO", tmpd);
	const char *bad = read_info(ip, &pi) || strcmp(iget(&pi, "name"), name) || strcmp(iget(&pi, "kind"), "debs") || strcmp(iget(&pi, "version"), iget(&in, "version"))
		? "its package information is not the one installed" : debs_fits(&pi, tmpd, cls);
	int n = 0;
	if (!bad) {
		char dd[400]; snprintf(dd, sizeof dd, "%s/debs", tmpd); DIR *d = opendir(dd); struct dirent *e;
		while (!bad && d && (e = readdir(d))) {
			if (!deb_file_ok(e->d_name)) continue;
			char f[700]; snprintf(f, sizeof f, "%s/%s", dd, e->d_name);
			if (copy_into(dfd, f, e->d_name)) bad = "it could not be copied (is the disk full?)"; else n++;
		}
		if (d) closedir(d); else bad = "its files cannot be read";
	}
	if (!bad && (write_into(dfd, ".debs", iget(&pi, "debs")) || write_into(dfd, ".main", iget(&pi, "main")) || write_into(dfd, ".version", iget(&pi, "version"))))
		bad = "it could not be copied (is the disk full?)";
	{ char *u[] = {"umount", "-d", tmpd, NULL}; spawn(u, 1); rmdir(tmpd); }
	close(dfd);
	if (bad) { say("refused: %s", bad); return 1; }
	say("exported %s %s: %d Debian packages", name, iget(&in, "version"), n); return 0;
}
/* ---------------- (1.6.4 Part 18, item 6) "DVD playback (libdvdcss)" (kind dvdcss) */
static int dc_version_ok(const char *v)   /* X.Y.Z, each one to three digits */
{
	int parts = 0; const char *p = v;
	for (;;) { size_t d = strspn(p, "0123456789"); if (d < 1 || d > 3) return 0; parts++; p += d; if (!*p) break; if (*p != '.') return 0; p++; }
	return parts == 3;
}
/* (libdvdcss 1.6.0) PKGINFO's optional  dvdcss_sources : the release's src/ files TinyCC builds, space-separated: 1 to 16 names
   "x.c" or "dir/x.c" (lower-case letters, digits, '_' and '-'), libdvdcss.c and css.c among them; "" is 1.4.3's five. 0 if fine */
static int dc_sources_bad(const char *s)
{
	if (!*s) return 0;
	if (strlen(s) > 600) return 1;
	int n = 0, lib = 0, css = 0; const char *p = s;
	while (*p) {
		while (*p == ' ') p++;
		if (!*p) break;
		size_t l = strcspn(p, " "); char w[100]; if (l >= sizeof w) return 1; memcpy(w, p, l); w[l] = 0; p += l;
		if (++n > 16 || l < 3 || strcmp(w + l - 2, ".c")) return 1;
		int slash = 0; for (size_t i = 0; i < l - 2; i++) { char c = w[i];
			if (c == '/') { if (slash++ || i == 0 || w[i + 1] == '.' || w[i + 1] == '/') return 1; }
			else if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-')) return 1; }
		if (w[0] == '-' || w[l - 3] == '/') return 1;
		if (!strcmp(w, "libdvdcss.c")) lib = 1;
		if (!strcmp(w, "css.c")) css = 1;
	}
	return !(n && lib && css);
}
/* the bundle: folders and plain files only (no links, devices or set-ID bits), at most 8 deep, 3000 files, 64 MB */
static const char *dc_walk(const char *dir, int depth, int *files, long long *bytes)
{
	if (depth > 8) return "its tcc/ is too deep";
	DIR *d = opendir(dir); if (!d) return "its files cannot be read";
	struct dirent *e; const char *bad = NULL;
	while (!bad && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char f[1200]; snprintf(f, sizeof f, "%s/%s", dir, e->d_name); struct stat st;
		if (strlen(e->d_name) > 100 || lstat(f, &st)) { bad = "its files cannot be read"; break; }
		if (st.st_mode & (S_ISUID | S_ISGID)) bad = "its tcc/ has a set-ID file";
		else if (S_ISDIR(st.st_mode)) bad = dc_walk(f, depth + 1, files, bytes);
		else if (!S_ISREG(st.st_mode)) bad = "its tcc/ holds something other than folders and plain files";
		else if (++*files > 3000 || (*bytes += st.st_size) > (64LL << 20)) bad = "its tcc/ is too big";
	}
	closedir(d); return bad;
}
static const char *dvdcss_fits(info_t *in, const char *top, int cls)
{
	if (cls == 3) return "a package from an outside developer cannot hold DVD playback's compiler";
	if (strcmp(iget(in, "name"), DVDCSS_PKG)) return "only the Library's " DVDCSS_PKG " may be DVD playback (libdvdcss)";
	if (!dc_version_ok(iget(in, "dvdcss"))) return "its libdvdcss version (dvdcss = X.Y.Z) is not one";
	const char *h = iget(in, "dvdcss_sha256"); if (strlen(h) != 64 || strspn(h, "0123456789abcdef") != 64) return "its pinned SHA-256 (dvdcss_sha256 = ...) is not one";
	{ const char *a = iget(in, "dvdcss_archive"); if (*a && strcmp(a, "tar.bz2") && strcmp(a, "tar.xz")) return "its libdvdcss archive (dvdcss_archive = tar.bz2 or tar.xz) is not one"; }
	if (dc_sources_bad(iget(in, "dvdcss_sources"))) return "its libdvdcss source list (dvdcss_sources = libdvdcss.c css.c ...) is not one";
	const char *g = iget(in, "glibc"); if (strncmp(g, "2.", 2) || strlen(g) < 3 || strlen(g) > 5 || strspn(g + 2, "0123456789") != strlen(g + 2)) return "it does not say which glibc its headers are from (glibc = 2.N)";
	struct utsname u; if (uname(&u) || strcmp(iget(in, "arch"), u.machine)) return "it is not for this computer's processor (arch = ...)";
	DIR *d = opendir(top); if (!d) return "its files cannot be read";
	struct dirent *e; const char *bad = NULL; int cfg = 0, tcc = 0;
	while (!bad && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char f[700]; snprintf(f, sizeof f, "%s/%s", top, e->d_name); struct stat st; if (lstat(f, &st)) { bad = "its files cannot be read"; break; }
		if (!strcmp(e->d_name, "PKGINFO") && S_ISREG(st.st_mode)) continue;
		if (!strcmp(e->d_name, "config.h") && S_ISREG(st.st_mode) && st.st_size <= 16384) { cfg = 1; continue; }
		if (!strcmp(e->d_name, "tcc") && S_ISDIR(st.st_mode)) { int n = 0; long long b = 0; bad = dc_walk(f, 0, &n, &b); tcc = 1; continue; }
		if (!strcmp(e->d_name, "source") && S_ISDIR(st.st_mode)) {
			DIR *s = opendir(f); struct dirent *g2; if (!s) { bad = "its files cannot be read"; break; }
			while (!bad && (g2 = readdir(s))) { if (!strcmp(g2->d_name, ".") || !strcmp(g2->d_name, "..")) continue;
				char h2[1000]; snprintf(h2, sizeof h2, "%s/%s", f, g2->d_name); struct stat gs; if (lstat(h2, &gs) || !S_ISREG(gs.st_mode)) bad = "its source/ holds something other than plain files"; }
			closedir(s); continue;
		}
		bad = "DVD playback's package holds only PKGINFO, config.h, tcc/ and source/";
	}
	closedir(d);
	if (!bad && (!cfg || !tcc)) bad = "it has no config.h or no tcc/";
	if (!bad) { char t[700]; struct stat st; snprintf(t, sizeof t, "%s/tcc/tcc", top); if (lstat(t, &st) || !S_ISREG(st.st_mode)) bad = "its tcc/ has no compiler (tcc/tcc)"; }
	return bad;
}
/* rudolf-dvdcss build | remove: the stand-in a test gives (RPK_DVDCSS), or the real one; "" turns it off */
static int dvdcss_hand(const char *what)
{
	const char *prog = getenv("RPK_DVDCSS") ? getenv("RPK_DVDCSS") : "/usr/lib/rudolf/rudolf-dvdcss";
	if (!*prog) return 0;
	if (access(prog, X_OK)) { say("  (this Rudolf OS cannot build DVD playback: no rudolf-dvdcss)"); return -1; }
	char *argv[] = {(char *)prog, (char *)what, NULL};
	return spawn(argv, 0) ? -1 : 0;
}
/* copies the tree FROM into the folder fd DFD: folders 0755, files 0644 (0755 if executable), never a link */
static int dc_copy(const char *from, int dfd)
{
	DIR *d = opendir(from); if (!d) return -1;
	struct dirent *e; int bad = 0;
	while (!bad && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		char f[1200]; snprintf(f, sizeof f, "%s/%s", from, e->d_name); struct stat st; if (lstat(f, &st)) { bad = 1; break; }
		if (S_ISDIR(st.st_mode)) {
			if (mkdirat(dfd, e->d_name, 0755)) { bad = 1; break; }
			int c = openat(dfd, e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c < 0) { bad = 1; break; }
			bad = dc_copy(f, c) != 0; close(c);
		} else if (S_ISREG(st.st_mode)) {
			if (copy_into(dfd, f, e->d_name) || fchmodat(dfd, e->d_name, (st.st_mode & 0111) ? 0755 : 0644, 0)) bad = 1;
		} else bad = 1;
	}
	closedir(d); return bad ? -1 : 0;
}
static int dvdcss_export(const char *name, const char *dir)
{
	info_t in; char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, name);
	if (installed_info(name, &in) || strcmp(iget(&in, "kind"), "dvdcss") || (strcmp(iget(&in, "signed"), "library") && strcmp(iget(&in, "signed"), "system"))
		|| !access(dis, F_OK) || revoked("pkg", name, iget(&in, "version"))) { say("refused: %s is not an installed DVD playback package that may be used", name); return 1; }
	struct stat ds; if (*dir != '/' || lstat(dir, &ds) || !S_ISDIR(ds.st_mode) || ds.st_uid != 0) { say("refused: %s is not a folder of root's", dir); return 1; }
	int dfd = open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (dfd < 0) { say("refused: %s cannot be opened", dir); return 1; }
	{ DIR *d = fdopendir(dup(dfd)); struct dirent *e; int any = 0; while (d && (e = readdir(d))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) any = 1; if (d) closedir(d);
	  if (any) { close(dfd); say("refused: %s is not empty", dir); return 1; } }
	char file[400]; snprintf(file, sizeof file, "%s/store/%s.rpk", ROOT, name); const char *why = NULL;
	if (verify_rpk(file, &why) < 0) { close(dfd); say("refused: %s", why); return 1; }
	if (VCLASS != 1 && VCLASS != 2) { close(dfd); say("refused: only a package signed by Rudolf OS or its Library builds DVD playback"); return 1; }
	int cls = VCLASS;
	char tmpd[300]; snprintf(tmpd, sizeof tmpd, "%s/tmp/dvdcss-%s", ROOT, name); mkdirs(tmpd);
	char *a[] = {"mount", "-t", "squashfs", "-o", "loop,ro,nodev,nosuid,noexec", file, tmpd, NULL};
	if (spawn(a, 1)) { close(dfd); say("refused: the package image cannot be opened"); return 1; }
	info_t pi; char ip[400]; snprintf(ip, sizeof ip, "%s/PKGINFO", tmpd);
	const char *bad = read_info(ip, &pi) || strcmp(iget(&pi, "name"), name) || strcmp(iget(&pi, "kind"), "dvdcss") || strcmp(iget(&pi, "version"), iget(&in, "version"))
		? "its package information is not the one installed" : dvdcss_fits(&pi, tmpd, cls);
	if (!bad) {
		char f[400]; snprintf(f, sizeof f, "%s/config.h", tmpd);
		if (copy_into(dfd, f, "config.h") || mkdirat(dfd, "tcc", 0755)) bad = "it could not be copied (is the disk full?)";
		else { int t = openat(dfd, "tcc", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); snprintf(f, sizeof f, "%s/tcc", tmpd);
			if (t < 0 || dc_copy(f, t)) bad = "it could not be copied (is the disk full?)"; if (t >= 0) close(t); }
	}
	if (!bad && (write_into(dfd, ".dvdcss", iget(&pi, "dvdcss")) || write_into(dfd, ".sha256", iget(&pi, "dvdcss_sha256")) || write_into(dfd, ".glibc", iget(&pi, "glibc"))
		|| write_into(dfd, ".archive", iget(&pi, "dvdcss_archive")) || write_into(dfd, ".sources", iget(&pi, "dvdcss_sources"))
		|| write_into(dfd, ".version", iget(&pi, "version")))) bad = "it could not be copied (is the disk full?)";
	{ char *u[] = {"umount", "-d", tmpd, NULL}; spawn(u, 1); rmdir(tmpd); }
	close(dfd);
	if (bad) { say("refused: %s", bad); return 1; }
	say("exported %s %s: libdvdcss %s, TinyCC's bundle", name, iget(&pi, "version"), iget(&pi, "dvdcss")); return 0;
}
#include "rpk-rclone.inc"   /* (1.6.5 Part 14, item 3) kind rclone */
/* verifies a downloaded or local package file and installs it in place of any older copy */
static int MISMATCH;   /* (1.6.0) the last install_file was refused because the download did not match the list */
/* (1.6.3 Part 19, item 2) rpk sysext-stage: every check of an install, then the file kept in this folder (the new slot's
   ext/, for rudolf-update) instead of being installed */
static const char *STAGE;
static char STAGE_WHY[240];
/* (1.6.4 Part 2) an extension from a file: LOOK checks it as an install would and prints what it holds (JSON), writing
   nothing; FROMFILE says so in the security log; WANT_SX refuses any other kind (rpk ext add, rudolfd's sysext/file) */
static int LOOK, FROMFILE, WANT_SX;
static void look_json(info_t *in, sxscan_t *S, const char *sha, long long size);
static int install_file(const char *path, const char *want_name, const char *want_sha, int from_disc)
{
	const char *why = NULL; VCLASS = 0; MISMATCH = 0; STAGE_WHY[0] = 0;
	if (want_sha) { char hex[65]; if (sha256_file(path, -1, hex) || strcmp(hex, want_sha)) { MISMATCH = 1;
		if (FROMFILE) snprintf(STAGE_WHY, sizeof STAGE_WHY, "the file changed after it was checked"); say("  refused: %s", FROMFILE ? STAGE_WHY : "the download does not match the package list"); return -1; } }
	if (from_disc && want_sha) { if (verify_rpk(path, &why) < 0 && strcmp(why, "the signature is not from a trusted key")) { say("  refused: %s", why); return -1; } }
	else if (verify_rpk(path, &why) < 0) { say("  refused: %s", why); snprintf(STAGE_WHY, sizeof STAGE_WHY, "%s", why);
		if (FROMFILE || LOOK) sx_health("refused a system extension from a file before anything was written: %s", why); return -1; }
	int cls = VCLASS;   /* 0 only for an unsigned package from the disc's own list, which the system trusts */
	char tmpd[300]; snprintf(tmpd, sizeof tmpd, "%s/tmp/%s", ROOT, LOOK ? "look-file" : "look"); mkdirs(tmpd);
	char *a[] = {"mount", "-t", "squashfs", "-o", "loop,ro,nodev,nosuid,noexec", (char *)path, tmpd, NULL};   /* (1.6.5: it is only looked at here) */
	if (spawn(a, 1)) { say("  refused: the package image cannot be opened"); return -1; }
	info_t in; char ip[400]; snprintf(ip, sizeof ip, "%s/PKGINFO", tmpd);
	int bad = read_info(ip, &in) || !valid_name(iget(&in, "name")) || !*iget(&in, "version") || (want_name && strcmp(iget(&in, "name"), want_name));
	const char *kd = iget(&in, "kind"); if (strcmp(kd, "cli") && strcmp(kd, "app") && strcmp(kd, "webapp") && strcmp(kd, "addon") && strcmp(kd, "sysext") && strcmp(kd, "debs") && strcmp(kd, "dvdcss") && strcmp(kd, "rclone")) bad = 1;
	int sx = !strcmp(kd, "sysext"), db = !strcmp(kd, "debs"), dc = !strcmp(kd, "dvdcss"), rc = !strcmp(kd, "rclone");
	if (*iget(&in, "signed")) bad = 1;   /* rpk writes that line itself */
	char name[48]; snprintf(name, sizeof name, "%s", iget(&in, "name"));
	char dbf[400], dbt[420]; snprintf(dbf, sizeof dbf, "%s/db/%s.info", ROOT, name); snprintf(dbt, sizeof dbt, "%s.new", dbf);
	/* a package only a Library key signed: files for the desktop, never programs, and never in place of a package a
	   system key signed (so a stolen Library key could not change what the system's own packages do) */
	int lib = cls == 2 || cls == 3;
	const char *refuse = NULL;
	if (!bad && revoked("pkg", iget(&in, "name"), iget(&in, "version"))) refuse = "this package was revoked by the Rudolf OS Library";
	/* (1.5.9) an outside developer's package: only names under the prefix its certificate gives */
	if (!bad && !refuse && cls == 3 && strncmp(iget(&in, "name"), CERT.prefix, strlen(CERT.prefix))) refuse = "its name is not one its developer certificate allows";
	if (!bad && lib && !sx && !db && !dc && !rc && strcmp(kd, "addon") && strcmp(kd, "webapp")) refuse = "a Rudolf OS Library package can only hold files for the desktop";
	/* (1.6.4 Part 18, item 6) DVD playback: what it holds; an administrator's (or an update of the one installed) */
	if (!bad && !refuse && dc) refuse = dvdcss_fits(&in, tmpd, cls);
	if (!bad && !refuse && dc && !DCOK && !LOOK) refuse = "DVD playback (libdvdcss) adds code every account's DVDs run through: an administrator installs it (rpk install --dvdcss)";
	/* (1.6.5 Part 14, item 3) rclone: the same, and nothing else may have its name */
	if (!bad && !refuse && rc) refuse = rclone_fits(&in, tmpd, cls);
	if (!bad && !refuse && rc && !RCOK && !LOOK) refuse = "rclone is for every account of this computer: an administrator installs it (rpk install --rclone)";
	if (!bad && !refuse && !rc && !strcmp(name, RCLONE_PKG)) refuse = "only rclone itself may have that name";
	/* (1.6.4 Part 9, item 4) Debian packages, for Rudolf OS's Debian only: PKGINFO's lists, and nothing but debs/ and source/ */
	if (!bad && !refuse && db) refuse = debs_fits(&in, tmpd, cls);
	if (!bad && !refuse && lib && !sx && has_kmod(tmpd, 0)) refuse = "a Rudolf OS Library package can never hold kernel modules";
	/* (1.6.0) a system extension: signed by the release key (a key in /etc/rudolf/rpk-keys itself, never one added with
	   "rpk key add"), for this base and kernel, holding only what an extension may; nor may it replace an app's package */
	if (!bad && !refuse && sx) {
		int starts = 0;
		if (!SXOK) refuse = "a system extension is installed by an administrator, in Settings › Update and recovery › System extensions (rpk install --system)";
		else if (cls != 1 || !VSYSFILE) refuse = "a system extension must be signed by Rudolf OS's release key";
		else if ((refuse = sysext_fits(&in))) {}
		else if ((refuse = sysext_walk(tmpd, "", iget(&in, "name"), iget(&in, "kernel"), &starts))) {}
		else if (starts > 1) refuse = "it has more than one start script";
	}
	/* (1.6.4 Part 2) what it holds, and (but for a build staged for the next release's base, checked again at its first start)
	   no file Rudolf OS or another extension in use has */
	sxscan_t S; memset(&S, 0, sizeof S); S.name = name;
	if (!bad && !refuse && WANT_SX && !sx) refuse = "it is not a system extension (an app's package is installed from the App Store)";
	if (!bad && !refuse && sx) { sx_scan(tmpd, "", &S, !STAGE, 0); if (S.clash[0]) refuse = S.clash; }
	if (LOOK) {
		{ char *u[] = {"umount", "-d", tmpd, NULL}; spawn(u, 1); rmdir(tmpd); }
		if (bad || refuse) { snprintf(STAGE_WHY, sizeof STAGE_WHY, "%s", refuse ? refuse : "its package information is missing or invalid");
			say("  refused: %s", STAGE_WHY); if (sx || WANT_SX) sx_health("refused the system extension %s %s from a file, before anything was written: %s", name, iget(&in, "version"), STAGE_WHY); free(S.list); return -1; }
		char hex[65] = ""; struct stat fs; sha256_file(path, -1, hex); stat(path, &fs);
		look_json(&in, &S, hex, (long long)fs.st_size); free(S.list); return 0;
	}
	if (!bad && !refuse) { info_t cur; if (!installed_info(name, &cur) && (!strcmp(iget(&cur, "kind"), "sysext")) != sx) refuse = sx ? "an app's package of that name is installed" : "a system extension of that name is installed"; }
	/* (1.5.9: an outside developer's package replaces only its own developer's, never the Library's or the system's) */
	if (!bad && lib && !refuse) { info_t cur; if (!installed_info(name, &cur)) {
		if (cls == 3) { if (strcmp(iget(&cur, "signed"), "developer") || strcmp(iget(&cur, "certkey"), CERT.key)) refuse = "it would replace a package from someone else"; }
		else if (strcmp(iget(&cur, "signed"), "library")) refuse = "it would replace a package that came with Rudolf OS"; } }
	if (STAGE && !bad && !refuse) {
		char sv[48]; snprintf(sv, sizeof sv, "%s", iget(&in, "version"));
		{ char *u[] = {"umount", "-d", tmpd, NULL}; spawn(u, 1); }
		char d[400], dn[420]; snprintf(d, sizeof d, "%s/%s.rpk", STAGE, name); snprintf(dn, sizeof dn, "%s.new", d);
		char *c[] = {"cp", (char *)path, dn, NULL}; if (spawn(c, 1) || rename(dn, d)) { unlink(dn); snprintf(STAGE_WHY, sizeof STAGE_WHY, "it could not be kept (is the disk full?)"); say("  could not keep %s in %s", name, STAGE); return -1; }
		say("staged %s %s", name, sv); free(S.list); return 0;
	}
	if (!bad && !refuse && rc) refuse = rclone_stage(&in, tmpd);   /* (beside the one in use; put in its place below, once the package is kept) */
	if (bad || refuse) snprintf(STAGE_WHY, sizeof STAGE_WHY, "%s", refuse ? refuse : "its package information is missing or invalid");
	if (!bad && !refuse) { char cmd[900]; snprintf(cmd, sizeof cmd, "%s/db", ROOT); mkdirs(cmd); char *c[] = {"cp", ip, dbt, NULL}; bad = spawn(c, 1) != 0;
		if (!bad) { FILE *o = fopen(dbt, "a"); if (o) { fprintf(o, "\nsigned = %s\n", cls == 3 ? "developer" : lib ? "library" : "system");
			if (cls == 3) fprintf(o, "certkey = %s\ndeveloper = %s\ngithub = %s\n", CERT.key, CERT.name, CERT.github); fclose(o); } else bad = 1; } }
	{ char *u[] = {"umount", "-d", tmpd, NULL}; spawn(u, 1); }
	if (refuse) { unlink(dbt); free(S.list); say("  refused: %s", refuse); if (sx) sx_health("refused the system extension %s %s: %s", name, iget(&in, "version"), refuse); else if (lib) lib_health("refused %s %s, signed by the Rudolf OS Library: %s", name, iget(&in, "version"), refuse); return -1; }
	if (bad && rc) { char rn[400]; rclone_new(rn); rclone_rm(rn); }
	if (bad) { unlink(dbt); free(S.list); say("  refused: the package information is missing or invalid"); return -1; }
	char store[400], st2[420]; snprintf(store, sizeof store, "%s/store", ROOT); mkdirs(store);
	snprintf(store, sizeof store, "%s/store/%s.rpk", ROOT, name); snprintf(st2, sizeof st2, "%s.new", store);
	char *c[] = {"cp", (char *)path, st2, NULL}; if (spawn(c, 1)) { unlink(dbt); if (rc) { unlink(st2); char rn[400]; rclone_new(rn); rclone_rm(rn); } free(S.list); say("  could not store the package (is the disk full?)"); return -1; }
	if (rc && rclone_commit()) { unlink(dbt); unlink(st2); free(S.list); say("  rclone could not be put in its place: nothing was changed"); return -1; }
	char was[64] = ""; { info_t cur; if (!installed_info(name, &cur)) snprintf(was, sizeof was, "%s", iget(&cur, "version")); }
	umount_pkg(name);
	rename(st2, store); rename(dbt, dbf);
	if (sx) {   /* (1.6.0) laid over the system at the next start, by /usr/lib/rudolf/sysext; tried once (see there) */
		char p[400]; snprintf(p, sizeof p, "%s/db/%s.disabled", ROOT, name); unlink(p); snprintf(p, sizeof p, "%s/sysext/off/%s", ROOT, name); unlink(p);
		say("Installed the system extension %s %s: it is in use after the next restart", name, iget(&in, "version"));
		/* (1.6.4 Part 2, item 2) the security log: the key that signed it and the files it adds (all of them in sysext/files/NAME) */
		char fl[400], fln[420]; snprintf(fl, sizeof fl, "%s/sysext/files", ROOT); mkdirs(fl); snprintf(fl, sizeof fl, "%s/sysext/files/%s", ROOT, name); snprintf(fln, sizeof fln, "%s.new", fl);
		FILE *o = fopen(fln, "w"); if (o) { if (S.list) fputs(S.list, o); if (S.more) fprintf(o, "(and %d more)\n", S.more); if (fclose(o) || rename(fln, fl)) unlink(fln); }
		char what[200]; snprintf(what, sizeof what, "signed by the release key %.12s..., %d files%s%s, listed in %s", VKEY, S.files, S.mods ? ", kernel modules" : "", S.start ? ", a start script" : "", fl);
		if (*was) sx_health("updated the system extension %s from %s to %s%s (in use after a restart; %s)", name, was, iget(&in, "version"), FROMFILE ? " from a file" : "", what);
		else sx_health("installed the system extension %s %s%s (in use after a restart; %s)", name, iget(&in, "version"), FROMFILE ? " from a file" : "", what);
		free(S.list); return 0;
	}
	free(S.list);
	if (mount_pkg(name)) { say("  installed %s %s, but it could not be mounted", name, iget(&in, "version")); return -1; }
	{ char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, name); unlink(dis); }   /* (a newer version that is not revoked) */
	say("Installed %s %s", name, iget(&in, "version"));
	if (dc && dvdcss_hand("build")) say("  DVD playback could not be built now: it is tried again at the package's next update, or when it is installed again");
	if (db) debs_hand();   /* (1.6.4 Part 9, item 4) given to Debian's apt, if Debian is set up */
	if (lib) { if (*was) lib_health("updated %s from %s to %s, signed by the Rudolf OS Library", name, was, iget(&in, "version"));
		else lib_health("installed %s %s, signed by the Rudolf OS Library", name, iget(&in, "version")); }
	return 0;
}
/* (1.6.4 Part 2, item 1) rpk sysext-look's answer: what Settings shows before Install (and rpk ext add before its question) */
static void lock(void);
static void look_json(info_t *in, sxscan_t *S, const char *sha, long long size)
{
	printf("{\"ok\":true"); const char *k[] = {"name", "version", "title", "summary", "license", "kernel", "base"};
	for (int i = 0; i < 7; i++) { printf(",\"%s\":", k[i]); jstr(iget(in, k[i])); }
	printf(",\"size\":%lld,\"sha256\":\"%s\",\"key\":", size, sha); jstr(VKEY);
	printf(",\"releaseKey\":%s,\"files\":%d,\"modules\":%d,\"start\":%s,\"more\":%d,\"list\":[", VSYSFILE ? "true" : "false", S->files, S->mods, S->start ? "true" : "false", S->more);
	int first = 1; for (char *l = S->list, *e; l && *l; l = e + 1) { e = strchr(l, '\n'); if (!e) break; *e = 0; if (!first) putchar(','); jstr(l); first = 0; *e = '\n'; }
	info_t cur; printf("],\"installed\":"); if (!installed_info(iget(in, "name"), &cur) && !strcmp(iget(&cur, "kind"), "sysext")) jstr(iget(&cur, "version")); else printf("null");
	printf("}\n"); fflush(stdout);
}
/* (1.6.4 Part 2, item 1) rpk ext add [--yes] [--sha HEX] FILE: an administrator (root) installs a system extension from a
   file: it is checked first as Settings checks it (the release key only, this base and kernel, what it may hold, nothing of
   Rudolf OS's replaced), what it holds is shown, and the question is asked on the terminal (--yes: a script's answer;
   no terminal and no --yes: nothing is installed). --sha: only that very file (rudolfd: the one Settings showed). */
static int ext_add(int argc, char **argv)
{
	int yes = 0; const char *sha = NULL, *file = NULL;
	for (int i = 3; i < argc; i++) { if (!strcmp(argv[i], "--yes") || !strcmp(argv[i], "-y")) yes = 1; else if (!strcmp(argv[i], "--sha") && i + 1 < argc) sha = argv[++i]; else if (!file) file = argv[i]; else file = NULL, i = argc; }
	if (!file) die("usage: rpk ext add [--yes] FILE");
	if (sha && (strlen(sha) != 64 || strspn(sha, "0123456789abcdef") != 64)) die("--sha is 64 hexadecimal characters");
	if (geteuid() && !getenv("RPK_ROOT")) die("a system extension is added by an administrator: run rpk ext add as root, or use Settings › Update and recovery › System extensions › Install from a file…");
	lock(); load_available();
	/* the look: every check of the install, nothing written; its JSON read back here */
	FILE *tf = tmpfile(); if (!tf) die("cannot check the file");
	fflush(stdout); int keep = dup(1); dup2(fileno(tf), 1);
	LOOK = 1; SAYERR = 1; WANT_SX = 1; SXOK = 1; FROMFILE = 1;
	int r = install_file(file, NULL, sha, 0); fflush(stdout); dup2(keep, 1); close(keep); LOOK = 0; SAYERR = 0;
	static char js[262144]; rewind(tf); size_t n = fread(js, 1, sizeof js - 1, tf); fclose(tf); js[n] = 0;
	if (r) { say("Refused: %s", STAGE_WHY[0] ? STAGE_WHY : "it is not a system extension Rudolf OS can use"); say("Nothing was installed."); return 1; }
	char got[65] = ""; { char *p = strstr(js, "\"sha256\":\""); if (p) snprintf(got, sizeof got, "%.64s", p + 10); }
	char t[400], v[80], fl[16], md[16];
	#define JF(key, out) do { char *p_ = strstr(js, "\"" key "\":\""); out[0] = 0; if (p_) { p_ += strlen(key) + 4; size_t l_ = strcspn(p_, "\""); snprintf(out, sizeof out, "%.*s", (int)l_, p_); } } while (0)
	JF("title", t); JF("version", v);
	{ char *p = strstr(js, "\"files\":"); snprintf(fl, sizeof fl, "%d", p ? atoi(p + 8) : 0); p = strstr(js, "\"modules\":"); snprintf(md, sizeof md, "%d", p ? atoi(p + 10) : 0); }
	say("%s %s", t, v); say("  signed by Rudolf OS's release key (%.44s)", VKEY); say("  %s files laid over the read-only system at the next start%s%s", fl, atoi(md) ? ", kernel modules among them" : "", strstr(js, "\"start\":true") ? ", and a start script that runs as root" : "");
	{ char *p = strstr(js, "\"installed\":\""); if (p) { char iv[64]; snprintf(iv, sizeof iv, "%.*s", (int)strcspn(p + 13, "\""), p + 13); say("  (version %s is installed now: this one takes its place)", iv); } }
	say("An extension runs inside Rudolf OS's own read-only base, with the system's rights. Only one signed by this project's key is accepted.");
	if (!yes) {
		if (!isatty(0)) { say("Not installed: no one was asked. Add --yes to install it from a script."); return 1; }
		printf("Install it? It is in use after the next restart. [y/N] "); fflush(stdout); char a[16] = ""; if (!fgets(a, sizeof a, stdin) || (a[0] != 'y' && a[0] != 'Y')) { say("Not installed."); return 1; }
	}
	#undef JF
	SXOK = 1; WANT_SX = 1; FROMFILE = 1;
	return install_file(file, NULL, sha ? sha : got, 0) ? 1 : 0;   /* (the very file that was checked: a changed one is refused) */
}
static int remove_pkg(const char *name);
static int install_name(const char *name);
/* (1.6.2) OLD (installed, from the Library) is now R: R is installed (a Library key signed it, and its own PKGINFO
   says it replaces OLD), then OLD removed. The saves stay (the desktop keeps them, by package: it moves them to R's
   the first time R loads, desktop/pkgren62.js) */
static int rename_to(const char *old, pkg_t *r)
{
	say("%s is now %s: getting it in its place", old, r->name);
	info_t t; int had = !installed_info(r->name, &t);
	if (install_name(r->name)) { say("  %s is kept until %s can be installed", old, r->name); return -1; }
	/* the new package itself must be the Library's (an outside developer's package listed by the Library is not) and
	   say so in its own signed PKGINFO; if not, it goes again (unless it was there before) and OLD stays */
	info_t n; if (installed_info(r->name, &n) || strcmp(iget(&n, "signed"), "library") || !lists_name(iget(&n, "replaces"), old)) {
		say("  %s is not the Library's own package replacing %s: %s is kept", r->name, old, old); if (!had) remove_pkg(r->name); return -1; }
	info_t o; char ov[64] = ""; if (!installed_info(old, &o)) snprintf(ov, sizeof ov, "%s", iget(&o, "version"));
	if (remove_pkg(old)) return -1;
	lib_health("renamed %s %s to %s %s, signed by the Rudolf OS Library", old, ov, r->name, iget(&n, "version"));
	return 0;
}
/* (1.6.5 Part 20) the add-ons a package brings along ( with = ), and what an add-on belongs to ( for = ). */
static int WITHIN;   /* a companion is being installed: its own  with  is not followed */
static void declined_path(const char *name, char *p, size_t n) { snprintf(p, n, "%s/db/%s.declined", ROOT, name); }
static int ours(info_t *in) { return !strcmp(iget(in, "signed"), "library"); }   /* the Library's own: not a developer's, not the system's */
/* is W wanted by an installed package other than NOT (its  with  names W, and it is the Library's own)? */
static int wanted_by_other(const char *w, const char *not)
{
	char n[MAXP][48]; int k = list_installed(n, MAXP);
	for (int i = 0; i < k; i++) { info_t in; if ((not && !strcmp(n[i], not)) || !strcmp(n[i], w) || installed_info(n[i], &in)) continue; if (ours(&in) && lists_name(iget(&in, "with"), w)) return 1; }
	return 0;
}
/* NAME is installed: get the add-ons it names that are not here. Never fails NAME. Returns how many it got. */
static int bring_along(const char *name)
{
	info_t m; if (WITHIN || installed_info(name, &m) || !ours(&m) || !*iget(&m, "with")) return 0;
	char list[400], *sv = NULL; snprintf(list, sizeof list, "%s", iget(&m, "with")); int got = 0, seen = 0;   /* (strtok_r: reading a PKGINFO uses strtok) */
	for (char *w = strtok_r(list, " ,", &sv); w && seen < 4; w = strtok_r(NULL, " ,", &sv)) {
		seen++; if (!valid_name(w) || !strcmp(w, name)) continue;
		info_t c; if (!installed_info(w, &c)) continue;                                   /* here already (its updates are its own) */
		char dp[400]; declined_path(w, dp, sizeof dp); if (!access(dp, F_OK)) continue;   /* the person took it away */
		pkg_t *k = best(w);
		if (!k) continue;   /* not listed now (no connection, or not published yet): tried again at the next update */
		if (strcmp(k->kind, "addon") || !SRC[k->src].lib) { say("  %s names %s to come with it, which the Rudolf OS Library does not offer as an add-on: left out", name, w); continue; }
		say("%s brings %s along", name, *k->title ? k->title : w);
		WITHIN = 1; int r = install_name(w); WITHIN = 0;
		if (r) { say("  %s could not be had now: %s works without it, and it is tried again at the next update", w, name); continue; }
		/* what arrived must itself be the Library's own add-on and say it is for this package; if not, it goes again */
		if (installed_info(w, &c) || !ours(&c) || strcmp(iget(&c, "kind"), "addon") || !lists_name(iget(&c, "for"), name)) {
			say("  %s is not the Library's own add-on for %s: taken away again", w, name); remove_pkg(w); continue; }
		got++;
	}
	return got;
}
static int install_name(const char *name)
{
	pkg_t *k = best(name), *rp = replacement(name);
	if (!k && !rp) { static int again; if (!again) { again = 1; refresh(); load_available(); k = best(name); rp = replacement(name); } }   /* a new source (the Library) not fetched yet */
	/* (1.6.2) a renamed package: installed from the Library, it is replaced by its new name; not installed, and no
	   longer listed under its old name, its new name is installed */
	if (rp) { info_t oi;
		if (!installed_info(name, &oi)) { if (!strcmp(iget(&oi, "signed"), "library")) return rename_to(name, rp) ? -1 : 0; }
		else if (!k) { say("%s is now called %s", name, rp->name); return install_name(rp->name); } }
	if (!k) { say("No package called \"%s\". Try: rpk search", name); return -1; }
	info_t cur; if (!installed_info(name, &cur) && strverscmp(iget(&cur, "version"), k->version) >= 0 && !(!strcmp(iget(&cur, "version"), k->version) && rclone_mend(name, &cur))) { say("%s %s is already installed", name, iget(&cur, "version")); bring_along(name); return 0; }
	say("Getting %s %s (%lld KB) from %s", name, k->version, (k->size + 1023) / 1024, SRC[k->src].loc);
	char dl[400]; snprintf(dl, sizeof dl, "%s/tmp", ROOT); mkdirs(dl); snprintf(dl, sizeof dl, "%s/tmp/%s.download", ROOT, name);
	int net = strcmp(SRC[k->src].type, "disc");
	int r = fetch(&SRC[k->src], k->file, dl) ? (say("  download failed"), -2) : install_file(dl, name, k->sha, !net); unlink(dl);
	/* 1.6.0: the package list kept on this computer was older than the package: the Library publishes a new version
	   under the same file name (Ember Reach 0.4.0 on 2026-11-15, minutes after it was published, while the App Store
	   had the list with 0.3.11), so the download did not match the list, or was gone. The list is fetched again
	   (checked with its key as always) and the package got once more. */
	static int retried;
	if (r && net && (MISMATCH || r == -2) && !retried) {
		retried = 1; say("  the package list on this computer is older than the Library's: checking the list again");
		refresh(); load_available(); r = install_name(name); retried = 0; return r;
	}
	if (!r) bring_along(name);   /* (1.6.5 Part 20) */
	return r ? -1 : 0;
}
static int remove_pkg(const char *name)
{
	info_t in; if (installed_info(name, &in)) { say("%s is not installed", name); return -1; }
	if (!strcmp(iget(&in, "kind"), "sysext") && !SXOK) { say("%s is a system extension: an administrator removes it in Settings › Update and recovery (rpk remove --system)", name); return -1; }
	if (!strcmp(iget(&in, "kind"), "rclone")) {   /* (1.6.5 Part 14, item 3) every account's clouds need it; the program goes first */
		if (!RCOK) { say("%s is for every account of this computer: an administrator removes it (rpk remove --rclone)", name); return -1; }
		if (rclone_drop()) { say("%s could not be removed: its program could not be taken away", name); return -1; } }
	umount_pkg(name);
	char p[400]; snprintf(p, sizeof p, "%s/store/%s.rpk", ROOT, name); unlink(p); snprintf(p, sizeof p, "%s/db/%s.info", ROOT, name); unlink(p);
	snprintf(p, sizeof p, "%s/db/%s.disabled", ROOT, name); unlink(p);
	if (!strcmp(iget(&in, "kind"), "sysext")) {   /* (1.6.0) nothing of it is left once the computer restarts */
		snprintf(p, sizeof p, "%s/sysext/off/%s", ROOT, name); unlink(p); snprintf(p, sizeof p, "%s/sysext/files/%s", ROOT, name); unlink(p);
		say("Removed the system extension %s: its files are gone after the next restart", name);
		sx_health("removed the system extension %s %s (gone after a restart)", name, iget(&in, "version")); return 0;
	}
	say("Removed %s", name);
	{ char dp[400]; declined_path(name, dp, sizeof dp); unlink(dp); }
	if (!strcmp(iget(&in, "signed"), "library")) lib_health("removed %s %s, from the Rudolf OS Library", name, iget(&in, "version"));
	/* (1.6.5 Part 20) what it brought along goes with it, unless another installed package wants it too */
	if (ours(&in) && *iget(&in, "with")) { char list[400]; snprintf(list, sizeof list, "%s", iget(&in, "with")); char *sv = NULL; int seen = 0;
		for (char *w = strtok_r(list, " ,", &sv); w && seen < 4; w = strtok_r(NULL, " ,", &sv)) { seen++; info_t c;
			if (!valid_name(w) || !strcmp(w, name) || installed_info(w, &c) || !ours(&c) || strcmp(iget(&c, "kind"), "addon") || !lists_name(iget(&c, "for"), name) || wanted_by_other(w, name)) continue;
			say("  %s came with it:", w); remove_pkg(w); } }
	if (!strcmp(iget(&in, "kind"), "debs")) debs_hand();   /* (1.6.4 Part 9, item 4) Debian gets its own packages back */
	if (!strcmp(iget(&in, "kind"), "dvdcss")) dvdcss_hand("remove");   /* (1.6.4 Part 18, item 6) the built library goes with it */
	return 0;
}

/* ---------------- run */
static int run_pkg(const char *name, const char *cmd, char **args, int nargs)
{
	info_t in; if (installed_info(name, &in)) die("%s is not installed", name);
	char dir[300]; snprintf(dir, sizeof dir, "%s/%s", MNT, name);
	if (!is_mounted(dir) && mount_pkg(name)) die("%s could not be mounted", name);
	const char *kind = iget(&in, "kind"); char prog[600];
	if (!strcmp(kind, "cli")) {
		const char *cmds = iget(&in, "commands"); char one[64] = "";
		if (!cmd) { if (!*cmds || strchr(cmds, ' ')) die("say which command: %s", *cmds ? cmds : "(none)"); snprintf(one, sizeof one, "%s", cmds); cmd = one; }
		/* only the commands the package lists, so a name cannot reach outside bin/ */
		int ok = 0; char list[400]; snprintf(list, sizeof list, "%s", cmds);
		for (char *t = strtok(list, " "); t; t = strtok(NULL, " ")) if (!strcmp(t, cmd)) ok = 1;
		/* a package with one command: "rpk run jq -c ." means the command jq with those arguments */
		if (!ok && *cmds && !strchr(cmds, ' ')) { args--; nargs++; args[0] = (char *)cmd; snprintf(one, sizeof one, "%s", cmds); cmd = one; ok = 1; }
		if (!ok) die("%s has no command \"%s\" (it has: %s)", name, cmd, cmds);
		snprintf(prog, sizeof prog, "%s/bin/%s", dir, cmd);
	} else if (!strcmp(kind, "app")) {
		const char *e = iget(&in, "exec"); if (!*e || strstr(e, "..") || *e == '/') die("%s has no program to start", name);
		snprintf(prog, sizeof prog, "%s/%s", dir, e);
	} else if (!strcmp(kind, "debs")) die("%s holds Debian packages, which Rudolf OS's Debian uses (nothing in it runs here)", name);
	else if (!strcmp(kind, "dvdcss")) die("%s is what DVD playback is built with: nothing in it is run from here", name);
	else if (!strcmp(kind, "rclone")) die("%s is what File Explorer's clouds go through: it is not started from here", name);
	else die("%s is a %s package: open it from the desktop", name, kind);
	char lib[700], path[900]; const char *ol = getenv("LD_LIBRARY_PATH"), *op = getenv("PATH");
	snprintf(lib, sizeof lib, "%s/lib%s%s", dir, ol && *ol ? ":" : "", ol ? ol : ""); setenv("LD_LIBRARY_PATH", lib, 1);
	snprintf(path, sizeof path, "%s/bin:%s", dir, op ? op : "/usr/bin:/bin"); setenv("PATH", path, 1);
	setenv("RPK_PKG", dir, 1);
	/* ENV in the package: KEY=VALUE lines, $PKG = where it is mounted */
	char envp[400]; snprintf(envp, sizeof envp, "%s/ENV", dir); char *t = slurp(envp, NULL);
	if (t) { for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) { char *eq = strchr(l, '='); if (!eq || *l == '#') continue; *eq = 0; char v[700] = ""; const char *s = eq + 1; size_t o = 0;
			while (*s && o < sizeof v - 1) { if (!strncmp(s, "$PKG", 4)) { o += snprintf(v + o, sizeof v - o, "%s", dir); s += 4; } else v[o++] = *s++; } v[o < sizeof v ? o : sizeof v - 1] = 0;
			if (!strncmp(l, "LD_", 3) || !strcmp(l, "PATH")) continue; setenv(l, v, 1); } free(t); }
	char **argv = calloc(nargs + 2, sizeof *argv); argv[0] = prog; for (int i = 0; i < nargs; i++) argv[i + 1] = args[i];
	execv(prog, argv); die("cannot start %s: %s", prog, strerror(errno)); return 1;
}

/* ---------------- status (JSON for the desktop) */
static void print_status(void)
{
	char names[MAXP][48]; int ni = list_installed(names, MAXP);
	printf("{\"ok\":true,\"persistent\":%s,\"root\":", strcmp(ROOT, "/run/rudolf/pkg") ? "true" : "false"); jstr(ROOT);
	printf(",\"keys\":%d,\"sources\":[", NKEYS);
	/* (1.6.0; checked: when a web source's list was last downloaded, from its cached file's time; 0 if never: the App Store
	   says how old the Library's list is, beside its Refresh button) */
	for (int i = 0; i < NSRC; i++) { long long ck = 0; if (!strcmp(SRC[i].type, "web")) { char ci[400], cs[400]; struct stat cst; idx_paths(i, ci, cs, sizeof ci); if (!stat(ci, &cst)) ck = (long long)cst.st_mtime; }
		printf("%s{\"loc\":", i ? "," : ""); jstr(SRC[i].loc); printf(",\"type\":"); jstr(SRC[i].type); printf(",\"ok\":%s,\"library\":%s,\"count\":%d,\"serial\":%lld,\"checked\":%lld,\"error\":", SRC[i].ok ? "true" : "false", SRC[i].lib ? "true" : "false", SRC[i].count, SRC[i].serial, ck); jstr(SRC[i].ok ? "" : SRC[i].err); putchar('}'); }
	printf("],\"installed\":[");
	int fi = 1;
	for (int i = 0; i < ni; i++) {
		info_t in; if (installed_info(names[i], &in)) continue;
		if (!strcmp(iget(&in, "kind"), "sysext")) continue;   /* (1.6.0: system extensions are not apps: sysext-status) */
		char dir[300]; snprintf(dir, sizeof dir, "%s/%s", MNT, names[i]); pkg_t *b = best(names[i]);
		printf("%s{", fi ? "" : ","); fi = 0;
		for (int j = 0; j < in.n; j++) { jstr(in.k[j]); putchar(':'); jstr(in.v[j]); putchar(','); }
		{ char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, names[i]); char *w = slurp(dis, NULL); if (w) { char *nl = strchr(w, '\n'); if (nl) *nl = 0; printf("\"disabled\":"); jstr(w); putchar(','); free(w); } }
		printf("\"mounted\":%s,\"update\":", is_mounted(dir) ? "true" : "false");
		pkg_t *rp = !strcmp(iget(&in, "signed"), "library") ? replacement(names[i]) : NULL;   /* (1.6.2) renamed: its update is its new name */
		if (rp) { jstr(rp->version); printf(",\"renamed\":"); jstr(rp->name); printf(",\"renamedTitle\":"); jstr(rp->title); }
		else if (b && strverscmp(b->version, iget(&in, "version")) > 0) jstr(b->version); else printf("null");
		putchar('}');
	}
	printf("],\"available\":[");
	int first = 1;
	for (int i = 0; i < NAV; i++) {
		if (best(AV[i].name) != &AV[i] || !strcmp(AV[i].kind, "sysext")) continue;
		pkg_t *k = &AV[i]; info_t in; int inst = !installed_info(k->name, &in);
		printf("%s{\"name\":", first ? "" : ","); first = 0; jstr(k->name); printf(",\"version\":"); jstr(k->version); printf(",\"kind\":"); jstr(k->kind);
		printf(",\"size\":%lld,\"title\":", k->size); jstr(k->title); printf(",\"summary\":"); jstr(k->summary); printf(",\"icon\":"); jstr(k->icon);
		printf(",\"license\":"); jstr(k->license); if (*k->replaces) { printf(",\"replaces\":"); jstr(k->replaces); } if (*k->with) { printf(",\"with\":"); jstr(k->with); } printf(",\"source\":"); jstr(SRC[k->src].loc); printf(",\"library\":%s,\"installed\":", SRC[k->src].lib ? "true" : "false"); if (inst) jstr(iget(&in, "version")); else printf("null");
		putchar('}');
	}
	printf("]}\n");
}

/* (1.6.0) why an installed extension cannot be used now (NULL: it can): its file's signature again (a system key), the
   base and kernel it was built for, a revocation */
static const char *sysext_check(const char *name)
{
	static char why[240]; info_t in;
	if (installed_info(name, &in) || strcmp(iget(&in, "kind"), "sysext")) return "it is not an installed system extension";
	char dis[400]; snprintf(dis, sizeof dis, "%s/db/%s.disabled", ROOT, name); char *w = slurp(dis, NULL);
	if (w) { w[strcspn(w, "\n")] = 0; snprintf(why, sizeof why, "%s", w); free(w); return why; }
	char f[400]; snprintf(f, sizeof f, "%s/store/%s.rpk", ROOT, name); const char *v = NULL; VCLASS = 0;
	if (verify_rpk(f, &v) < 0) { snprintf(why, sizeof why, "its file is no longer the signed one (%s)", v); return why; }
	if (VCLASS != 1 || !VSYSFILE) return "it is not signed by Rudolf OS's release key";
	return sysext_fits(&in);
}
static void sysext_status(void)
{
	char names[MAXP][48]; int ni = list_installed(names, MAXP); char abi[80], kr[80]; base_abi(abi); kernel_rel(kr);
	char sp[400]; snprintf(sp, sizeof sp, "%s", getenv("RPK_SYSEXT_STATE") ? getenv("RPK_SYSEXT_STATE") : "/run/rudolf/ext/state"); char *st = slurp(sp, NULL);
	printf("{\"ok\":true,\"persistent\":%s,\"base\":", strcmp(ROOT, "/run/rudolf/pkg") ? "true" : "false"); jstr(abi); printf(",\"kernel\":"); jstr(kr);
	{ char so[400]; snprintf(so, sizeof so, "%s/sysext/skip-once", ROOT); printf(",\"skipOnce\":%s", access(so, F_OK) ? "false" : "true"); }
	/* what the start did ("start" line: with extensions, or why none) */
	printf(",\"started\":"); { char *m = NULL; if (st) for (char *l = st; l && *l; ) { char *e = strchr(l, '\n'); if (!strncmp(l, "start\t", 6)) { m = strndup(l + 6, e ? (size_t)(e - l - 6) : strlen(l + 6)); break; } l = e ? e + 1 : NULL; }
		jstr(m ? m : "not yet"); free(m); }
	printf(",\"installed\":["); int first = 1;
	for (int i = 0; i < ni; i++) {
		info_t in; if (installed_info(names[i], &in) || strcmp(iget(&in, "kind"), "sysext")) continue;
		printf("%s{\"name\":", first ? "" : ","); first = 0; jstr(names[i]);
		const char *K[] = {"version", "title", "summary", "license", "base", "kernel", NULL};
		for (int k = 0; K[k]; k++) { printf(",\"%s\":", K[k]); jstr(iget(&in, K[k])); }
		char f[400]; struct stat fs; snprintf(f, sizeof f, "%s/store/%s.rpk", ROOT, names[i]); printf(",\"size\":%lld", stat(f, &fs) ? 0LL : (long long)fs.st_size);
		/* this start (lines NAME VERSION STATE WHY): in use or left out; "next" when installed (or updated) since */
		char state[24] = "next", why[300] = "";
		if (st) { char pat[64]; snprintf(pat, sizeof pat, "%s\t", names[i]);
			for (char *l = st; l && *l; ) { char *e = strchr(l, '\n'); size_t n = e ? (size_t)(e - l) : strlen(l);
				if (!strncmp(l, pat, strlen(pat))) { char ln[600]; snprintf(ln, sizeof ln, "%.*s", (int)(n < 599 ? n : 599), l); char *p = ln + strlen(pat), *t2 = strchr(p, '\t'); if (t2) *t2++ = 0; char *t3 = t2 ? strchr(t2, '\t') : NULL; if (t3) *t3++ = 0;
					if (!strcmp(p, iget(&in, "version"))) { snprintf(state, sizeof state, "%s", t2 ? t2 : ""); snprintf(why, sizeof why, "%s", t3 ? t3 : ""); } }
				l = e ? e + 1 : NULL; } }
		char off[400]; snprintf(off, sizeof off, "%s/sysext/off/%s", ROOT, names[i]); char *o = slurp(off, NULL);
		const char *now = sysext_check(names[i]);
		printf(",\"state\":"); jstr(state); printf(",\"why\":"); jstr(why);
		if (o) { o[strcspn(o, "\n")] = 0; printf(",\"off\":"); jstr(o); free(o); }
		if (now) { printf(",\"problem\":"); jstr(now); }
		printf("}");
	}
	printf("],\"available\":["); first = 1;
	for (int i = 0; i < NAV; i++) {
		pkg_t *k = &AV[i]; if (strcmp(k->kind, "sysext") || best(k->name) != k || SRC[k->src].lib) continue;
		info_t in; int inst = !installed_info(k->name, &in);
		printf("%s{\"name\":", first ? "" : ","); first = 0; jstr(k->name); printf(",\"version\":"); jstr(k->version);
		printf(",\"size\":%lld,\"title\":", k->size); jstr(k->title); printf(",\"summary\":"); jstr(k->summary); printf(",\"license\":"); jstr(k->license);
		printf(",\"installed\":"); if (inst) jstr(iget(&in, "version")); else printf("null"); printf("}");
	}
	printf("]}\n"); free(st);
}
/* (1.6.3 Part 19, item 3) Settings › Display › Drivers: one extension's offer, from the lists kept on this computer (no
   download): whether a build for this base and kernel is listed, its version, download size, licence, and what is installed */
static void sysext_offer(const char *name)
{
	int listed = 0; for (int i = 0; i < NSRC; i++) if (SRC[i].ok && !SRC[i].lib) listed = 1;
	pkg_t *k = NULL; for (int i = 0; i < NAV; i++) { pkg_t *a = &AV[i]; if (strcmp(a->name, name) || strcmp(a->kind, "sysext") || SRC[a->src].lib) continue; if (!k || strverscmp(a->version, k->version) > 0) k = a; }
	char kr[80]; kernel_rel(kr); info_t in; int inst = !installed_info(name, &in) && !strcmp(iget(&in, "kind"), "sysext");
	printf("{\"ok\":true,\"name\":"); jstr(name); printf(",\"kernel\":"); jstr(kr); printf(",\"listed\":%s,\"available\":%s", listed ? "true" : "false", k ? "true" : "false");
	if (k) { printf(",\"version\":"); jstr(k->version); printf(",\"size\":%lld,\"title\":", k->size); jstr(k->title); printf(",\"license\":"); jstr(k->license); }
	printf(",\"installed\":"); if (inst) jstr(iget(&in, "version")); else printf("null");
	if (inst) { char f[400]; struct stat fs; snprintf(f, sizeof f, "%s/store/%s.rpk", ROOT, name); printf(",\"installedSize\":%lld", stat(f, &fs) ? 0LL : (long long)fs.st_size);
		const char *w = sysext_check(name); printf(",\"fits\":%s", w ? "false" : "true"); }
	printf("}\n");
}
static void lock(void)
{
	char p[300]; snprintf(p, sizeof p, "%s/.lock", ROOT); int f = open(p, O_CREAT | O_RDWR | O_CLOEXEC, 0600);
	if (f < 0 || flock(f, LOCK_EX | LOCK_NB)) die("another rpk is already running");
}
static void usage(void)
{
	puts("rpk - the Rudolf OS package manager\n"
	     "  rpk search [WORD]        packages you can install\n"
	     "  rpk list                 installed packages\n"
	     "  rpk info NAME            details of a package\n"
	     "  rpk install NAME...      install (or update) packages\n"
	     "  rpk install-file FILE    install a signed .rpk file\n"
	     "  rpk remove NAME...       remove packages\n"
	     "  rpk update               get the newest version of everything installed\n"
	     "  rpk refresh              download the package lists again\n"
	     "  rpk run NAME [COMMAND] [ARGS]  start a program from a package\n"
	     "  rpk source list|add|remove [ADDRESS]   where packages come from\n"
	     "  rpk key add BASE64       trust another signing key (administrators)\n"
	     "  rpk sysext-status        system extensions (JSON); rpk sysext-check NAME: can it be used?\n"
	     "  rpk ext add [--yes] FILE add a system extension from a file (root; signed by the release key)\n"
	     "  rpk debs-list | debs-export NAME DIR   packages of Debian packages, for rudolf-debian");
}

int main(int argc, char **argv)
{
	const char *r = getenv("RPK_ROOT");
	snprintf(ROOT, sizeof ROOT, "%s", r ? r : !access("/run/rudolf/persistent", F_OK) ? "/persist/pkg" : "/run/rudolf/pkg");
	snprintf(MNT, sizeof MNT, "%s", getenv("RPK_MNT") ? getenv("RPK_MNT") : "/pkg");
	if (argc < 2 || !strcmp(argv[1], "help") || !strcmp(argv[1], "--help")) { usage(); return argc < 2; }
	const char *c = argv[1];
	/* (1.6.0) --system after the command: system extensions too (rudolfd gives it once an administrator's password is checked) */
	if (argc > 2 && !strcmp(argv[2], "--system")) { SXOK = 1; for (int i = 2; i < argc - 1; i++) argv[i] = argv[i + 1]; argc--; argv[argc] = NULL; }
	/* (1.6.4 Part 18, item 6) --dvdcss after the command: DVD playback too (rudolfd gives it once an administrator's password is checked) */
	if (argc > 2 && !strcmp(argv[2], "--dvdcss")) { DCOK = 1; for (int i = 2; i < argc - 1; i++) argv[i] = argv[i + 1]; argc--; argv[argc] = NULL; }
	/* (1.6.5 Part 14, item 3) --rclone after the command: the same for rclone */
	if (argc > 2 && !strcmp(argv[2], "--rclone")) { RCOK = 1; for (int i = 2; i < argc - 1; i++) argv[i] = argv[i + 1]; argc--; argv[argc] = NULL; }
	if (!strcmp(c, "run")) { if (argc < 3) die("usage: rpk run NAME [COMMAND] [ARGS]"); if (!valid_name(argv[2])) die("bad package name"); return run_pkg(argv[2], argc > 3 ? argv[3] : NULL, argv + 4, argc > 4 ? argc - 4 : 0); }
	mkdirs(ROOT); mkdirs(MNT);
	{ char p[300]; snprintf(p, sizeof p, "%s/index", ROOT); mkdirs(p); }
	load_keys(); load_sources();
	if (!strcmp(c, "status")) { load_available(); print_status(); return 0; }
	if (!strcmp(c, "sysext-status")) { load_available(); sysext_status(); return 0; }
	if (!strcmp(c, "sysext-offer")) { if (argc < 3 || !valid_name(argv[2])) die("usage: rpk sysext-offer NAME"); load_available(); sysext_offer(argv[2]); return 0; }
	if (!strcmp(c, "sysext-check")) { if (argc < 3 || !valid_name(argv[2])) die("usage: rpk sysext-check NAME"); load_available(); const char *w = sysext_check(argv[2]); say("%s", w ? w : "ok"); return w ? 1 : 0; }
	if (!strcmp(c, "mount-all")) { char n[MAXP][48]; int k = list_installed(n, MAXP), bad = 0; for (int i = 0; i < k; i++) if (mount_pkg(n[i])) { fprintf(stderr, "rpk: %s could not be mounted\n", n[i]); bad++; } return bad != 0; }
	if (!strcmp(c, "list")) {
		char n[MAXP][48]; int k = list_installed(n, MAXP); if (!k) say("No packages installed. See: rpk search");
		for (int i = 0; i < k; i++) { info_t in; if (!installed_info(n[i], &in)) say("%-16s %-14s %-7s %s", n[i], iget(&in, "version"), iget(&in, "kind"), iget(&in, "title")); }
		return 0;
	}
	if (!strcmp(c, "search")) {
		load_available(); const char *w = argc > 2 ? argv[2] : ""; int shown = 0;
		for (int i = 0; i < NAV; i++) {
			pkg_t *k = &AV[i]; if (best(k->name) != k) continue;
			if (*w && !strcasestr(k->name, w) && !strcasestr(k->title, w) && !strcasestr(k->summary, w)) continue;
			info_t in; int inst = !installed_info(k->name, &in);
			say("%-16s %-14s %-7s %s%s", k->name, k->version, k->kind, k->summary, inst ? "  [installed]" : ""); shown++;
		}
		if (!shown) { int any = 0; for (int i = 0; i < NSRC; i++) if (SRC[i].ok) any = 1; say(any ? "Nothing matches." : "No package lists. Add a source (rpk source add ADDRESS), then: rpk refresh"); }
		return 0;
	}
	if (!strcmp(c, "info")) {
		if (argc < 3 || !valid_name(argv[2])) die("usage: rpk info NAME");
		load_available(); info_t in; pkg_t *k = best(argv[2]);
		if (!installed_info(argv[2], &in)) { for (int i = 0; i < in.n; i++) say("%-10s %s", in.k[i], in.v[i]); if (k && strverscmp(k->version, iget(&in, "version")) > 0) say("%-10s %s", "update", k->version); }
		else if (k) say("name       %s\nversion    %s\nkind       %s\ntitle      %s\nsummary    %s\nlicense    %s\nsize       %lld KB\nsource     %s\n(not installed)", k->name, k->version, k->kind, k->title, k->summary, k->license, (k->size + 1023) / 1024, SRC[k->src].loc);
		else die("no package called \"%s\"", argv[2]);
		return 0;
	}
	if (!strcmp(c, "source")) {
		char p[300]; snprintf(p, sizeof p, "%s/sources", ROOT);
		if (argc < 3 || !strcmp(argv[2], "list")) { for (int i = 0; i < NSRC; i++) say("%-6s %s", SRC[i].type, SRC[i].loc); if (!NSRC) say("No sources."); return 0; }
		if (argc < 4) die("usage: rpk source add|remove ADDRESS");
		const char *a = argv[3]; size_t l = strlen(a);
		if (l > 400 || (strncmp(a, "https://", 8) && strncmp(a, "http://", 7) && *a != '/')) die("an address starts with https://, http:// or /");
		for (const char *q = a; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) die("that address has characters rpk does not accept");
		char clean[420]; snprintf(clean, sizeof clean, "%s", a); while (strlen(clean) > 1 && clean[strlen(clean) - 1] == '/') clean[strlen(clean) - 1] = 0;
		lock();
		char *t = slurp(p, NULL);
		FILE *o = fopen(p, "w"); if (!o) die("cannot save the sources");
		int had = 0;
		if (t) for (char *ln = strtok(t, "\n"); ln; ln = strtok(NULL, "\n")) { if (!strcmp(ln, clean)) { had = 1; if (!strcmp(argv[2], "remove")) continue; } fprintf(o, "%s\n", ln); }
		if (!strcmp(argv[2], "add") && !had) fprintf(o, "%s\n", clean);
		fclose(o); free(t);
		say(!strcmp(argv[2], "add") ? (had ? "Already a source: %s" : "Added %s. Next: rpk refresh") : (had ? "Removed %s" : "Not a source: %s"), clean);
		return 0;
	}
	if (!strcmp(c, "key")) {
		if (argc < 4 || strcmp(argv[2], "add")) die("usage: rpk key add BASE64");
		unsigned char raw[64]; if (strlen(argv[3]) != 44 || EVP_DecodeBlock(raw, (unsigned char *)argv[3], 44) < 32) die("a key is 44 characters of base64 (32 bytes)");
		lock(); char p[300]; snprintf(p, sizeof p, "%s/keys", ROOT); FILE *o = fopen(p, "a"); if (!o) die("cannot save the key"); fprintf(o, "%s\n", argv[3]); fclose(o);
		say("Trusted key added."); return 0;
	}
	if (!strcmp(c, "refresh")) { lock(); refresh(); return 0; }
	/* (1.6.4 Part 9, item 4) for rudolf-debian, while rpk install may hold the lock: no lock here (it only reads, and copies) */
	if (!strcmp(c, "debs-list")) { load_available(); return debs_list(); }
	if (!strcmp(c, "dvdcss-export")) { if (argc < 4 || !valid_name(argv[2])) die("usage: rpk dvdcss-export NAME DIR"); load_available(); return dvdcss_export(argv[2], argv[3]); }
	if (!strcmp(c, "rclone-check")) { load_available(); const char *w = rclone_state(); info_t in; if (w) { say("%s", w); return 1; } installed_info(RCLONE_PKG, &in); say("ok %s", iget(&in, "rclone")); return 0; }   /* (1.6.5 Part 14) */
	if (!strcmp(c, "debs-export")) { if (argc < 4 || !valid_name(argv[2])) die("usage: rpk debs-export NAME DIR"); load_available(); return debs_export(argv[2], argv[3]); }
	/* (1.6.4 Part 2) sysext-look FILE: the checks of an install (and what it holds), as JSON, nothing written; ext add */
	if (!strcmp(c, "sysext-look")) {
		if (argc < 3) die("usage: rpk sysext-look FILE"); load_available();
		LOOK = 1; SAYERR = 1; WANT_SX = 1; SXOK = 1; FROMFILE = 1;
		if (install_file(argv[2], NULL, NULL, 0)) { printf("{\"ok\":false,\"why\":"); jstr(STAGE_WHY[0] ? STAGE_WHY : "it could not be checked"); printf("}\n"); return 1; }
		return 0;
	}
	if (!strcmp(c, "ext")) { if (argc < 4 || strcmp(argv[2], "add")) die("usage: rpk ext add [--yes] FILE"); return ext_add(argc, argv); }
	if (!strcmp(c, "install-file")) {
		if (argc < 3) die("usage: rpk install-file FILE"); lock();
		say("Checking %s", argv[2]); load_available(); return install_file(argv[2], NULL, NULL, 0) ? 1 : 0;   /* (1.5.9: with the revocations) */
	}
	/* (1.6.3 Part 19, item 2) sysext-stage DIR NAME...: rudolf-update, before it switches to a new release, gets that
	   release's builds of the installed extensions (RPK_KERNEL, RPK_BASE_ABI and RPK_SYSEXT_SOURCE the new slot's), each
	   checked as an install checks it (the signed list's SHA-256, the release key, the base, the kernel, what it may
	   hold, a revocation) and kept in DIR; installed from there at the first start of that slot (sysext assemble).
	   One line each: "staged NAME VERSION", or "missing NAME: why"; exit 1 when one is missing. */
	if (!strcmp(c, "sysext-stage")) {
		if (argc < 4 || !SXOK) die("usage: rpk sysext-stage --system DIR NAME...");
		const char *dir = argv[2]; struct stat ds; if (*dir != '/' || stat(dir, &ds) || !S_ISDIR(ds.st_mode)) die("sysext-stage: %s is not a folder", dir);
		lock(); refresh(); load_available(); STAGE = dir; int bad = 0;
		for (int i = 3; i < argc; i++) {
			const char *n = argv[i]; if (!valid_name(n)) { say("missing %s: not a package name", n); bad++; continue; }
			pkg_t *k = best(n); STAGE_WHY[0] = 0; char kr[80]; kernel_rel(kr);
			if (!k || strcmp(k->kind, "sysext") || SRC[k->src].lib) { say("missing %s: no build for Linux %s on this base is published yet", n, kr); bad++; continue; }
			char dl[400]; snprintf(dl, sizeof dl, "%s/tmp", ROOT); mkdirs(dl); snprintf(dl, sizeof dl, "%s/tmp/%s.stage", ROOT, n);
			int r = fetch(&SRC[k->src], k->file, dl) ? (snprintf(STAGE_WHY, sizeof STAGE_WHY, "it could not be downloaded"), -1) : install_file(dl, n, k->sha, 0);
			unlink(dl);
			if (r) { say("missing %s: %s", n, *STAGE_WHY ? STAGE_WHY : MISMATCH ? "the download does not match the signed list" : "it was refused"); bad++; }
		}
		return bad != 0;
	}
	if (!strcmp(c, "install") || !strcmp(c, "remove")) {
		if (argc < 3) die("usage: rpk %s NAME...", c); lock();
		int inst = !strcmp(c, "install"), bad = 0;
		if (inst) { int have = 0; load_available(); for (int i = 0; i < NSRC; i++) if (SRC[i].ok) have = 1; if (!have) { refresh(); load_available(); } }
		for (int i = 2; i < argc; i++) { if (!valid_name(argv[i])) { say("Bad package name: %s", argv[i]); bad++; continue; }
			/* (1.6.5 Part 20) an add-on taken away by hand while a package that brings it is installed is not brought again;
			   installing it by hand ends that */
			char dp[400]; declined_path(argv[i], dp, sizeof dp);
			if (inst) unlink(dp);
			else { info_t c; int mark = !installed_info(argv[i], &c) && !strcmp(iget(&c, "kind"), "addon") && wanted_by_other(argv[i], NULL);
				if (remove_pkg(argv[i])) { bad++; continue; }
				if (mark) { FILE *o = fopen(dp, "w"); if (o) fclose(o); }
				continue; }
			if (install_name(argv[i])) bad++; }
		return bad != 0;
	}
	if (!strcmp(c, "update")) {
		lock(); refresh(); load_available();
		char n[MAXP][48]; int k = list_installed(n, MAXP), done = 0, bad = 0;
		for (int i = 0; i < k; i++) { info_t in; pkg_t *b = best(n[i]);
			{ pkg_t *rp = replacement(n[i]); if (rp && !installed_info(n[i], &in) && !strcmp(iget(&in, "signed"), "library")) { done++; if (rename_to(n[i], rp)) bad++; continue; } }   /* (1.6.2: renamed) */
			if (installed_info(n[i], &in) || !b || (strverscmp(b->version, iget(&in, "version")) <= 0 && !(!strcmp(b->version, iget(&in, "version")) && rclone_mend(n[i], &in)))) continue; done++;   /* (1.6.5 Part 14: a damaged rclone is got again) */
			SXOK = !strcmp(iget(&in, "kind"), "sysext");   /* (1.6.0: an extension an administrator installed gets its updates as the apps do) */
			DCOK = !strcmp(iget(&in, "kind"), "dvdcss");   /* (1.6.4 Part 18, item 6: so does DVD playback) */
			RCOK = !strcmp(iget(&in, "kind"), "rclone");   /* (1.6.5 Part 14, item 3: and rclone) */
			if (install_name(n[i])) bad++; SXOK = 0; DCOK = 0; RCOK = 0; }
		/* (1.6.5 Part 20) a package that names add-ons since its last update, or whose add-on could not be had then */
		for (int i = 0; i < k; i++) done += bring_along(n[i]);
		say(done ? "Updated %d package(s)." : "Everything is up to date.", done - bad);
		return bad != 0;
	}
	usage(); return 1;
}
