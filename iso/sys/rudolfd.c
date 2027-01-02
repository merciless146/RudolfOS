/*
 * rudolfd - Rudolf OS system service.
 *
 * Serves the Rudolf OS web desktop on http://127.0.0.1:8080/ and gives it a
 * small JSON API for the things a web page cannot do by itself: power off,
 * restart, suspend, battery and brightness, network interfaces and DHCP,
 * disks and USB drives (browse, read, write), screenshots of the real
 * screen, keyboard layout, pointer speed, sound card choice, clock, OS
 * updates with rollback, factory reset and installing to an internal disk.
 *
 * Every /api/ request must carry the X-Rudolf-Token header. The token is
 * random per boot and is only written into the page this server delivers,
 * so other web sites opened inside Rudolf OS cannot drive the API.
 * Since 1.5.9 the page and the API are only for the desktop's own processes
 * (and root): other programs on the computer are refused (rudolfd-peer.inc).
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
/* 1.5.9: Flathub's name for this processor (docs/plan-1.5.9.md Part 3) */
#if defined(__aarch64__)
#define FP_ARCH "aarch64"
#else
#define FP_ARCH "x86_64"
#endif
#define _GNU_SOURCE
#include <sys/mount.h>
#include <sys/file.h>
#include <limits.h>
#include <stdio.h>
#include <stdarg.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>
#include <fcntl.h>
#include <ftw.h>
#include <pwd.h>
#include <errno.h>
#include <poll.h>
#include <dirent.h>
#include <signal.h>
#include <time.h>
#include <ctype.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <sys/syscall.h>
#include <sys/ioctl.h>
#include <sys/vfs.h>
#include <sys/mman.h>
#include <sys/statvfs.h>
#include <sys/xattr.h>
#include <sys/sysinfo.h>
#include <sys/utsname.h>
#include <sys/reboot.h>
#include <sys/time.h>
#include <grp.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <arpa/inet.h>
#include <linux/fb.h>
#include <linux/fs.h>
#include <linux/blkpg.h>
#include <zlib.h>

#ifndef WWW
#define WWW      "/usr/share/rudolf/www"   /* (a test may give another: ttplace164) */
#endif
#ifndef PERSIST
#define PERSIST  "/persist"   /* (the host tests may give another: deskapi59_t.sh) */
#endif
#ifndef RUN
#define RUN      "/run/rudolf"   /* (a browser test may give another: rappnet163_t.js) */
#endif
/* 1.6.3 (docs/plan-1.6.3.md Part 7, step 2): the extensions' update address. Chromium's force-install fetches a manifest and
   then a CRX file from an http address, and sends no token (it cannot), so it cannot use the API's port. This is a second
   listener, loopback only, whose whole vocabulary is the three names below in EXTDIR -- nothing else on the computer is
   reachable through it, it writes nothing, and it never touches /api/. */
#define EXTDIR   "/usr/lib/rudolf/ext"
#define EXTPORT  8731
#define MAXBODY  (512u << 20)

static char token[33];
static char boot_mode[16] = "bios", media_mode[16] = "cd";
static int live = 1, recovery = 0, secureboot = 0;   /* secureboot: the start-up found Secure Boot on (1.2.2) */

/* ------------------------------------------------------------- helpers */

static char *slurp(const char *path, size_t *len)
{
	FILE *f = fopen(path, "rb");
	if (!f) return NULL;
	size_t cap = 4096, n = 0;
	char *b = malloc(cap + 1);
	size_t r;
	while ((r = fread(b + n, 1, cap - n, f)) > 0) { n += r; if (n == cap) { cap *= 2; b = realloc(b, cap + 1); } }
	fclose(f);
	b[n] = 0;
	if (len) *len = n;
	return b;
}
static int boot_secure(void)
{
	static int cached = -2; if (cached != -2) return cached;
	size_t n = 0; char *img = NULL;
	const char *paths[] = {"/live/media/efi/efiboot.img", "/live/media/EFI/EFIBOOT.IMG", NULL};
	for (int i = 0; paths[i] && !img; i++) img = slurp(paths[i], &n);
	if (!img) return cached = -1;
	cached = memmem(img, n, "RUDOLF  CER", 11) && memmem(img, n, "GRUBX64 EFI", 11) ? 1 : 0;
	free(img); return cached;
}

static void trim(char *s) { size_t n = strlen(s); while (n && (s[n - 1] == '\n' || s[n - 1] == ' ' || s[n - 1] == '\r')) s[--n] = 0; }

static long long read_ll(const char *path, long long def)
{
	char *s = slurp(path, NULL);
	if (!s) return def;
	long long v = atoll(s);
	free(s);
	return v;
}

static int write_str(const char *path, const char *s)
{
	int f = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);
	if (f < 0) return -1;
	ssize_t r = write(f, s, strlen(s));
	close(f);
	return r < 0 ? -1 : 0;
}

/* growable string for JSON replies */
typedef struct { char *b; size_t n, cap; } str;
static void sadd(str *s, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void sadd(str *s, const char *fmt, ...)
{
	va_list ap;
	for (;;) {
		if (!s->b) { s->cap = 1024; s->b = malloc(s->cap); s->n = 0; }
		va_start(ap, fmt);
		int r = vsnprintf(s->b + s->n, s->cap - s->n, fmt, ap);
		va_end(ap);
		if ((size_t)r < s->cap - s->n) { s->n += r; return; }
		s->cap = (s->cap + r) * 2;
		s->b = realloc(s->b, s->cap);
	}
}
static void sjson(str *s, const char *v)
{
	sadd(s, "\"");
	for (const unsigned char *p = (const unsigned char *)(v ? v : ""); *p; p++) {
		if (*p == '"' || *p == '\\') sadd(s, "\\%c", *p);
		else if (*p < 0x20) sadd(s, "\\u%04x", *p);
		else sadd(s, "%c", *p);
	}
	sadd(s, "\"");
}

static int run(const char *cmd) { int r = system(cmd); return WIFEXITED(r) ? WEXITSTATUS(r) : -1; }

/* 1.6.0 (plan Part 11): the apps' held requests to keep the screen on (idle) or the computer awake (sleep), from
   rudolf-portal's files in INHIBIT_DIR (UID-PID-COOKIE, its owner's, its portal still running): counts, and the apps'
   names into apps (JSON strings, comma-separated) if given */
#ifndef INHIBIT_DIR
#define INHIBIT_DIR "/run/rudolf/inhibit"
#endif
static void inhibit_scan(int *idle, int *sleep_, str *apps)
{
	*idle = *sleep_ = 0; DIR *d = opendir(INHIBIT_DIR); struct dirent *e; int k = 0;
	while (d && (e = readdir(d))) {
		unsigned uid; long pid; unsigned ck; char x; if (sscanf(e->d_name, "%u-%ld-%u%c", &uid, &pid, &ck, &x) != 3 || pid <= 1) continue;
		char f[400]; snprintf(f, sizeof f, INHIBIT_DIR "/%s", e->d_name); struct stat st;
		if (lstat(f, &st) || !S_ISREG(st.st_mode) || st.st_uid != uid || st.st_size > 1024) continue;
		char pp[64]; snprintf(pp, sizeof pp, "/proc/%ld/comm", pid); FILE *c = fopen(pp, "r"); char comm[32] = ""; if (c) { if (!fgets(comm, sizeof comm, c)) comm[0] = 0; fclose(c); }
		if (strncmp(comm, "rudolf-portal", 13)) { unlink(f); continue; }   /* (its portal is gone: so is its app's request) */
		if (stat(pp, &st) || st.st_uid != uid) continue;
		FILE *g = fopen(f, "r"); if (!g) continue; char l[300], app[220] = ""; unsigned fl = 0;
		while (fgets(l, sizeof l, g)) { l[strcspn(l, "\n")] = 0; if (!strncmp(l, "flags=", 6)) fl = (unsigned)strtoul(l + 6, NULL, 10); else if (!strncmp(l, "app=", 4)) snprintf(app, sizeof app, "%s", l + 4); }
		fclose(g);
		if (fl & 8) (*idle)++;
		if (fl & 4) (*sleep_)++;
		if (apps && (fl & 12) && k < 20) { if (k++) sadd(apps, ","); sjson(apps, *app ? app : "an app"); }
	}
	if (d) closedir(d);
}
static char *run_out(const char *cmd)
{
	FILE *p = popen(cmd, "r");
	if (!p) return strdup("");
	str s = {0};
	char buf[4096];
	size_t r;
	sadd(&s, "%s", "");
	while ((r = fread(buf, 1, sizeof buf - 1, p)) > 0) { buf[r] = 0; sadd(&s, "%s", buf); }
	pclose(p);
	return s.b;
}
#include "origin.h"           /* 1.6.0 (plan Part 19): where this build comes from */
#include "rudolf-pwlen.h"     /* 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): how long a new password is */
#include "rudolf-secrets.h"   /* 1.6.1 (plan-1.6.1 Part 26): the secret detector of Blitzen's guards (rudolfd-guard.inc) */
#include "rudolfd-keys.inc"   /* 1.6.5 (plan Part 8): rudolf-display is not root: its keys, its files, what is shown */
#include "rudolfd-root.inc"   /* 1.6.1 (plan Part 11): what needs root, through the root helpers */
#include "rudolfd-launchd.inc"   /* 1.6.4 (plan Part 11, item 5): the accounts' programs through rudolf-launchd, outside rudolfd's filters */
#include "rudolfd-launchrun.inc"   /* 1.6.4 (plan Part 11, item 5, step 2): rudolfd's command lines as an account through it */
#include "rudolfd-boottime.inc"  /* 1.6.1: the time before the kernel (firmware, boot loader) (plan-1.6.1 Part 12) */
/* 1.6.3 (docs/plan-1.6.3.md Part 20, item 3d): the desktop page's strict policy, ENFORCED (Content-Security-Policy; its reports
   still go to csp/report): scripts only from this address (and blob: workers, and WebAssembly for Luau) and the page's own
   inline scripts listed by hash (csp_hashes, below), never another inline script, an on...= handler or eval; no plug-ins, no
   <base> elsewhere, never framed, forms only here. Pictures and media also from the internet (https: and http:), each for
   a feature of the desktop's own: Oracle's own pages show pictures and play media from the web (Wikipedia's pictures, the
   map's tiles, the search results', Flathub's app icons, a picture, song or film opened by its address, mediaDoc), and a
   document's internet pictures load once the person chose "Show them" (Part 20 item 2: the choice, not the policy, keeps
   them from loading before that; a picture or a film runs no code). Fonts only from here, data: and blob: (no feature
   needs another). desktop/csphash.py reads these two lines for the page's own copy (<meta http-equiv>), so both say the
   same; the page tests enforce the same (iso/qt/csp, CSP_ENFORCE=1) */
#define CSP_SCRIPT "script-src 'self' 'wasm-unsafe-eval' blob:"
#define CSP_REST "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; " \
	"form-action 'self'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data: blob:; worker-src 'self' blob:"
/* 1.6.4 (docs/plan-1.6.4.md Part 1): Trusted Types, the third wall, ENFORCED since item 3 (reported only, in a header of its own,
   while items 1, 2 and 4 converted the page): part of the policy above, in the header and in the page's own copy. A plain string
   at an HTML sink (innerHTML, srcdoc, parseFromString, a script's src, a worker's address...) is refused: the write throws, nothing
   goes in. Only the three policies desktop/tt64.js makes may exist (no 'allow-duplicates', no default policy, but for a page served
   with a place an administrator approved: item 5, rudolfd-ttplace.inc). What is refused is
   still reported to csp/report, where rudolfd-csp.inc keeps each place once (the file, line and column, and the sink's name, never
   what was written: it can be a document's text). Chromium enforces it, and so does WebKitGTK (Lite, Native) from the version that
   has Trusted Types (2.52 does); an older WebKit ignores the two directives. A new place that forgets a policy fails
   iso/systools/htmlsinks.py on every engine. The page tests enforce the same (the page's own copy; iso/qt/csp, CSP_ENFORCE=1) */
#define CSP_TT "require-trusted-types-for 'script'; trusted-types rudolf-doc rudolf-ui rudolf-url"
#define CSP_STRICT CSP_SCRIPT "; " CSP_REST "; " CSP_TT
/* 1.6.3 (Part 20, item 3b): the page's own inline scripts, by hash: build19.py lists them in the page itself
   (<meta name="rudolf-script-hashes" content="'sha256-…' …">, desktop/csphash.py); the page served is read for them, each checked
   to be a sha256 source (base64 between quotes) and the list kept to 8 KB, and they are added to the policy's script-src */
static void csp_hashes(const char *html, size_t n, char *out, size_t on)
{
	out[0] = 0; const char *k = "<meta name=\"rudolf-script-hashes\" content=\"";
	const char *m = memmem(html, n < 65536 ? n : 65536, k, strlen(k)); if (!m) return;
	const char *p = m + strlen(k), *e = memchr(p, '"', html + n - p); if (!e) return;
	size_t o = 0;
	while (p < e) {
		while (p < e && *p == ' ') p++;
		const char *t = p; while (t < e && *t != ' ') t++;
		size_t l = t - p;
		int ok = l > 10 && l < 64 && !strncmp(p, "'sha256-", 8) && p[l - 1] == '\'';
		for (size_t i = 8; ok && i < l - 1; i++) if (!isalnum((unsigned char)p[i]) && p[i] != '+' && p[i] != '/' && p[i] != '=') ok = 0;
		if (ok && o + l + 2 < on) { out[o++] = ' '; memcpy(out + o, p, l); o += l; out[o] = 0; }
		p = t;
	}
}
#ifndef RU_BIN
#define RU_BIN "/usr/bin/rudolf-update"   /* (only looked for here: the updates helper runs it; host tests give another) */
#endif

/* only plain names: letters, digits and - _ . : */
static int safe_word(const char *s, size_t max)
{
	if (!s || !*s || strlen(s) > max) return 0;
	for (; *s; s++) if (!isalnum((unsigned char)*s) && !strchr("-_.:", *s)) return 0;
	return 1;
}
/* 1.6.1 (plan Part 1): the monitors' arrangement, "NAME=WS,NAME=WS[,NAME=WS]" from the left (screenctl arrange checks the rest:
   each workspace once, the monitors plugged in now) */
static int monitors_spec_ok(const char *s)
{
	if (!s || !*s || strlen(s) > 140) return 0;
	for (const char *c = s; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("-_.:=,", *c)) return 0;
	return 1;
}

/* 1.6.0: a link of a Linux app's own scheme (claude://, discord://, steam://...) that Oracle or another app hands to
   it: launched with it as its one argument (never through a shell). Printable ASCII without spaces, a scheme of two or
   more characters, not one of the web's or the browser's own (those stay in Oracle) and not one that runs or reads
   anything (file:, javascript:, data:...) */
static int link_ok(const char *u, size_t n)
{
	if (!u || n < 4 || n > 8000) return 0;
	for (size_t i = 0; i < n; i++) if ((unsigned char)u[i] <= 0x20 || (unsigned char)u[i] >= 0x7f) return 0;
	size_t s = 0; while (s < n && (isalnum((unsigned char)u[s]) || strchr("+-.", u[s]))) s++;
	if (s < 2 || s > 40 || s >= n || u[s] != ':' || !isalpha((unsigned char)u[0])) return 0;
	static const char *const NO[] = {"http", "https", "file", "ftp", "ftps", "sftp", "javascript", "vbscript", "data", "blob", "about", "chrome", "chrome-extension",
		"chrome-untrusted", "isolated-app", "devtools", "view-source", "filesystem", "ws", "wss", "mailto", "tel", "sms", "intent", "ssh", "smb", "nfs", "rudolf", NULL};
	for (int i = 0; NO[i]; i++) if (strlen(NO[i]) == s && !strncasecmp(u, NO[i], s)) return 0;
	return 1;
}

/* paths for the disk browser must stay inside /media */
/* the folders Linux apps share with drive C: (kept in step by the desktop) */
static int shared_path(const char *p)
{
	static const char *const R[] = {"/home/rudolf/Documents", "/home/rudolf/Pictures", "/home/rudolf/Downloads", "/home/rudolf/Games", NULL};
	for (int i = 0; R[i]; i++) { size_t l = strlen(R[i]); if (!strncmp(p, R[i], l) && (!p[l] || p[l] == '/')) return 1; }
	return 0;
}
static int shares_path_ok(const char *p);   /* rudolfd-shares.inc (1.6.2 Part 35): the signed-in account's open network shares */
static int safe_media_path(const char *p)
{
	if (!p || (strncmp(p, "/media/", 7) && !shared_path(p) && !shares_path_ok(p)) || strstr(p, "/../") || strstr(p, "/./") || strlen(p) > 1024) return 0;
	size_t n = strlen(p);
	if (n >= 3 && !strcmp(p + n - 3, "/..")) return 0;
	return 1;
}

/* 1.5.6: an app's own folder, to look at in File Explorer from its Properties (read only: list, read, search): the
   Linux apps from Flathub, Windows programs in Wine, Debian's programs, Rudolf OS's own desktop files. (1.6.4 Part 20:
   rudolfd-fsuser.inc reads them as the account's user, with the account's own Wine prefix, $HOME/.wine/drive_c/) */
static const char *const APP_VIEW_ROOTS[] = {"/var/lib/flatpak/app/", "/home/rudolf/.wine/drive_c/", "/persist/debian/usr/", "/persist/debian/opt/", "/usr/share/rudolf/www/", NULL};
static int au_home_has(const char *p, const char *sub);   /* rudolfd-users.inc (1.5.9, 15.3's second step) */

static void urldecode(char *s)
{
	char *o = s;
	for (; *s; s++) {
		if (*s == '+') *o++ = ' ';
		else if (*s == '%' && isxdigit((unsigned char)s[1]) && isxdigit((unsigned char)s[2])) {
			char h[3] = { s[1], s[2], 0 };
			*o++ = (char)strtol(h, NULL, 16);
			s += 2;
		} else *o++ = *s;
	}
	*o = 0;
}

static char *qparam(const char *query, const char *name)
{
	/* a few buffers in turn, so values asked for one after another stay valid together */
	static char vals[8][2048]; static int vi; char *val = vals[vi++ & 7];
	size_t nl = strlen(name);
	const char *p = query;
	while (p && *p) {
		if (!strncmp(p, name, nl) && p[nl] == '=') {
			const char *e = strchr(p + nl + 1, '&');
			size_t l = e ? (size_t)(e - p - nl - 1) : strlen(p + nl + 1);
			if (l >= sizeof vals[0]) l = sizeof vals[0] - 1;
			memcpy(val, p + nl + 1, l);
			val[l] = 0;
			urldecode(val);
			return val;
		}
		p = strchr(p, '&');
		if (p) p++;
	}
	return NULL;
}

/* ------------------------------------------------------------- HTTP */
struct req {
	int fd;
	char method[8], path[2048], query[2048];
	char tok[64], range[64];
	char fresh[80];   /* (1.6.4 Part 12: X-Rudolf-Fresh, an administrator's one-time permission: rudolfd-fresh.inc) */
	char *body; size_t blen;
};

static void au_app_user(char *user, size_t un, char *env, size_t en);   /* rudolfd-users.inc (1.5.9, plan 15.3) */
static void send_all(int fd, const void *b, size_t n)
{
	const char *p = b;
	while (n) {
		ssize_t w = write(fd, p, n);
		if (w < 0) { if (errno == EINTR) continue; if (errno == EAGAIN) { struct pollfd pf = { fd, POLLOUT, 0 }; poll(&pf, 1, 5000); continue; } return; }
		p += w; n -= w;
	}
}

static void reply(int fd, int code, const char *ctype, const void *body, size_t n, const char *extra)
{
	/* 1.6.3 (docs/plan-1.6.3.md Part 20): the header sized for what it carries. It was a fixed 512 bytes, and the length
	   snprintf would have written (not what it did) was sent: the page's reply, whose extra headers grew past it with its
	   Content-Security-Policy (item 3a, 3b's hashes), went out cut, without its blank line, followed by whatever lay after the
	   buffer on the stack. Now the buffer is as long as the header, and only what was written is sent. */
	const char *msg = code == 200 ? "OK" : code == 206 ? "Partial Content" : code == 400 ? "Bad Request" : code == 403 ? "Forbidden" : code == 404 ? "Not Found" : code == 413 ? "Too Large" : "Error";
	size_t hn = 512 + strlen(ctype ? ctype : "") + (extra ? strlen(extra) : 0); char hs[1024], *h = hn <= sizeof hs ? hs : malloc(hn);
	if (!h) return;
	int l = snprintf(h, hn, "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %zu\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n%s\r\n", code, msg, ctype, n, extra ? extra : "");
	if (l < 0 || (size_t)l >= hn) { if (h != hs) free(h); return; }   /* (never: hn has room for all of it) */
	send_all(fd, h, l);
	if (h != hs) free(h);
	if (n) send_all(fd, body, n);
}
static void reply_json(int fd, str *s) { reply(fd, 200, "application/json", s->b, s->n, NULL); free(s->b); }
static void reply_err(int fd, int code, const char *m)
{
	str s = {0};
	sadd(&s, "{\"ok\":false,\"error\":");
	sjson(&s, m);
	sadd(&s, "}");
	reply(fd, code, "application/json", s.b, s.n, NULL);
	free(s.b);
}
/* 1.6.0 (the owner's Vivobook: the hardware check said "woke" after ten seconds that were never slept): what a sleep really did,
   for the check (GET sleep): the time the computer was asleep (CLOCK_BOOTTIME goes on while it sleeps, CLOCK_MONOTONIC does
   not), the kernel's count of sleeps that worked and failed (/sys/power/suspend_stats), how long the hardware itself was in its
   low-power state where the platform says (last_hw_sleep: AMD's PMC and Intel's), the kind of sleep (mem_sleep: s2idle or deep)
   and the error when the kernel refused. Kept in /run/rudolf/sleep.json; seq is the moment it started (boot time, ms). */
static long long clk_ms(clockid_t c) { struct timespec t; clock_gettime(c, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
static long long sus_stat(const char *k)
{
	char p[96]; snprintf(p, sizeof p, "/sys/power/suspend_stats/%s", k); char *v = slurp(p, NULL); long long n = v ? atoll(v) : -1; free(v); return n;
}
static void mem_sleep_now(char *o, size_t n)
{
	o[0] = 0; char *v = slurp("/sys/power/mem_sleep", NULL); if (!v) return;
	char *a = strchr(v, '['), *b = a ? strchr(a, ']') : NULL; if (a && b) { *b = 0; snprintf(o, n, "%s", a + 1); } else { v[strcspn(v, " \n")] = 0; snprintf(o, n, "%s", v); }
	free(v);
}
static void sleep_now(int asked)
{
	char mode[24]; mem_sleep_now(mode, sizeof mode);
	long long seq = clk_ms(CLOCK_BOOTTIME), d0 = seq - clk_ms(CLOCK_MONOTONIC), ok0 = sus_stat("success"), f0 = sus_stat("fail");
	errno = 0; char et[160] = ""; int w = -2, er = 0;
	if (root_have("power")) { const char *av[] = { "power", "sleep", NULL }; w = root_power(av, et, sizeof et); }   /* (1.6.1 Part 11: rudolfd-rootpower.inc) */
	if (w == -2) { w = write_str("/sys/power/state", "mem"); er = w ? errno : 0; snprintf(et, sizeof et, "%s", er ? strerror(er) : ""); }
	long long d1 = clk_ms(CLOCK_BOOTTIME) - clk_ms(CLOCK_MONOTONIC), ok1 = sus_stat("success"), f1 = sus_stat("fail"), hw = sus_stat("last_hw_sleep");
	str j = {0};
	sadd(&j, "{\"seq\":%lld,\"at\":%lld,\"asked\":%d,\"slept_ms\":%lld,\"ok\":%s,\"error\":", seq, (long long)time(NULL), asked, d1 - d0, w ? "false" : "true");
	sjson(&j, w ? et : ""); (void)er; sadd(&j, ",\"success\":%lld,\"fail\":%lld,\"hw_us\":%lld,\"mode\":", ok0 >= 0 && ok1 >= 0 ? ok1 - ok0 : -1, f0 >= 0 && f1 >= 0 ? f1 - f0 : -1, hw);
	sjson(&j, mode); sadd(&j, "}\n");
	FILE *f = fopen(RUN "/sleep.json.new", "w"); if (f) { fwrite(j.b, 1, j.n, f); fclose(f); rename(RUN "/sleep.json.new", RUN "/sleep.json"); }
	fprintf(stderr, "rudolfd: sleep (%s, %d s asked): %s", mode, asked, j.b); free(j.b);
}
static void api_sleep(struct req *r)
{
	char *v = slurp(RUN "/sleep.json", NULL); str j = {0}; char mode[24]; mem_sleep_now(mode, sizeof mode);
	sadd(&j, "{\"ok\":true,\"last\":%s,\"mode\":", v && *v == '{' ? v : "null"); sjson(&j, mode);
	sadd(&j, ",\"wakealarm\":%s}", access("/sys/class/rtc/rtc0/wakealarm", W_OK) ? "false" : "true"); free(v); reply_json(r->fd, &j);
}
static void reply_ok(int fd, const char *m)
{
	str s = {0};
	sadd(&s, "{\"ok\":true,\"message\":");
	sjson(&s, m ? m : "");
	sadd(&s, "}");
	reply_json(fd, &s);
}

static const char *mime(const char *p)
{
	const char *e = strrchr(p, '.');
	if (!e) return "application/octet-stream";
	e++;
	static const char *m[][2] = { {"html","text/html; charset=utf-8"},{"htm","text/html; charset=utf-8"},{"js","text/javascript"},{"mjs","text/javascript"},{"css","text/css"},{"json","application/json"},{"txt","text/plain; charset=utf-8"},{"png","image/png"},{"jpg","image/jpeg"},{"jpeg","image/jpeg"},{"gif","image/gif"},{"svg","image/svg+xml"},{"webp","image/webp"},{"wasm","application/wasm"},{"pdf","application/pdf"},{"mp3","audio/mpeg"},{"ogg","audio/ogg"},{"wav","audio/wav"},{"mp4","video/mp4"},{"webm","video/webm"},{"mkv","video/x-matroska"},{"mov","video/quicktime"},{"m4v","video/mp4"},{"ogv","video/ogg"},{"m4a","audio/mp4"},{"aac","audio/aac"},{"flac","audio/flac"},{"opus","audio/ogg"},{"bmp","image/bmp"},{"avif","image/avif"},{"woff2","font/woff2"},{"woff","font/woff"},{"ttf","font/ttf"},{"ico","image/x-icon"},{"md","text/markdown; charset=utf-8"},{"swbn","application/webbundle"},{"webmanifest","application/manifest+json"} };
	for (size_t i = 0; i < sizeof m / sizeof m[0]; i++) if (!strcasecmp(e, m[i][0])) return m[i][1];
	return "application/octet-stream";
}

/* the page Rudolf OS boots from: an installed update unless recovering */
static void www_root(char *out, size_t n)
{
	struct stat st;
	/* with Secure Boot on, only the checked system's own page: the data partition is not checked (1.2.2) */
	if (!recovery && !secureboot && !access(PERSIST "/os/current/index.html", R_OK) && !stat(PERSIST "/os/current/index.html", &st) && st.st_size > 100000 && access(PERSIST "/os/disabled", F_OK))
		snprintf(out, n, PERSIST "/os/current");
	else snprintf(out, n, WWW);
}

/* dl = a downloaded file (/dlf/): it is never run as a page of this origin (the desktop's), so pages and scripts
   come as plain text and everything carries a sandbox */
static void serve_fd_as(struct req *r, int f, const char *path, int dl);
static void rapp_frame_serve(struct req *r, int f, const char *path);   /* rudolfd-rappnet.inc (1.6.3, plan-1.6.3 Part 20, item 6) */
static void serve_file_as(struct req *r, const char *path, int dl) { serve_fd_as(r, open(path, O_RDONLY | O_CLOEXEC), path, dl); }
/* 1.5.6: an open file (home/read opens it inside the account's folder; path gives its type) */
/* (1.6.3, Part 20 item 7: FORCE, when given, is the whole of the extra headers: a saved web page's folder, rudolfd-saved.inc) */
static void serve_fd_x(struct req *r, int f, const char *path, int dl, const char *force);
static void serve_fd_as(struct req *r, int f, const char *path, int dl) { serve_fd_x(r, f, path, dl, NULL); }
static void serve_fd_x(struct req *r, int f, const char *path, int dl, const char *force)
{
	struct stat st;
	if (f < 0 || fstat(f, &st) || S_ISDIR(st.st_mode)) { if (f >= 0) close(f); reply_err(r->fd, 404, "not found"); return; }
	off_t start = 0, end = st.st_size - 1;
	int partial = 0;
	if (r->range[0] && !strncmp(r->range, "bytes=", 6)) {
		long long a = -1, b = -1;
		if (sscanf(r->range + 6, "%lld-%lld", &a, &b) >= 1 && a >= 0 && a < st.st_size) {
			start = a; if (b >= a && b < st.st_size) end = b;
			partial = 1;
		}
		/* 1.6.2 (Part 39): a suffix range, the last N bytes (RFC 9110 14.1.2; the antivirus's look at a file's end, bring62.js brScan) */
		else if (r->range[6] == '-' && sscanf(r->range + 7, "%lld", &b) == 1 && b > 0 && st.st_size > 0) { start = b < st.st_size ? st.st_size - b : 0; partial = 1; }
	}
	char h[2048];
	/* shared libraries (Ruffle, PDF.js) are also loaded by Oracle's sandboxed pages, which have no origin */
	const char *cors = dl ? "Content-Security-Policy: sandbox\r\nX-Content-Type-Options: nosniff\r\n" : strstr(path, "/lib/") || !strncmp(path, "/pkg/", 5) ? "Access-Control-Allow-Origin: *\r\n" : "";
	const char *mt = mime(path);
	/* 1.5.9 (plan 8.2): a Library web app's pages always run in a sandbox of their own (no origin: no access to the
	   desktop's storage, its page or rudolfd), also when one is opened some other way than in its window (an address
	   typed in Oracle). Their files the desktop itself reads (Quake's data, Emu's players) are not pages: unchanged. */
	if (!dl && !strncmp(path, "/pkg/", 5) && !strncmp(mt, "text/html", 9))
		cors = "Access-Control-Allow-Origin: *\r\nContent-Security-Policy: sandbox allow-scripts allow-forms allow-modals allow-downloads allow-pointer-lock\r\nX-Content-Type-Options: nosniff\r\n";
	/* 1.6.3 (docs/plan-1.6.3.md Part 20, item 3c): the frames that run code the desktop did not write (Blitzen's sandbox and its
	   pages' preview, a .RAPP app) have their own policy in them and are always opened sandboxed; served with the sandbox too, so they
	   have no origin (no storage, no token, no rudolfd) also when opened some other way */
	size_t pl = strlen(path);
#define PATH_ENDS(x) (pl >= sizeof x - 1 && !strcmp(path + pl - (sizeof x - 1), x))
	if (!dl && (PATH_ENDS("/lib/blzbox-run.html") || PATH_ENDS("/lib/blzbox-page.html")))
		cors = "Access-Control-Allow-Origin: *\r\nContent-Security-Policy: sandbox allow-scripts\r\nX-Content-Type-Options: nosniff\r\n";
	/* (1.6.3, Part 20, item 6: a .RAPP app's frame has the internet only when the signed-in account allowed that app:
	   rudolfd-rappnet.inc serves it with the policy that choice gives) */
	if (!dl && !force && PATH_ENDS("/lib/rapp-frame.html")) { rapp_frame_serve(r, f, path); return; }
#undef PATH_ENDS
	if (force) cors = force;
	/* 1.6.5 (docs/plan-1.6.5.md Part 27): a web app's page starts with /lib/pkgsave.js, which hands a file the app saves to the desktop
	   instead of letting it fall into Downloads. Only the answer is longer: the package on the disk is as it was signed */
	static const char PS[] = "<script src=\"/lib/pkgsave.js\"></script>"; off_t psat = -1;
	if (!dl && !force && !partial && !strncmp(path, "/pkg/", 5) && !strncmp(mt, "text/html", 9)) {
		char hb[4097]; ssize_t hn = pread(f, hb, sizeof hb - 1, 0);
		if (hn > 0) { hb[hn] = 0; const char *hp = strcasestr(hb, "<head>"); if (hp) psat = hp - hb + 6; }
	}
	if (dl && (!strncmp(mt, "text/html", 9) || !strcmp(mt, "text/javascript") || (strstr(mt, "xml") && strcmp(mt, "image/svg+xml")))) mt = "text/plain; charset=utf-8";
	int l = snprintf(h, sizeof h, "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %lld\r\nAccept-Ranges: bytes\r\n%s%s%sCache-Control: no-cache\r\nConnection: close\r\n\r\n",
		partial ? 206 : 200, partial ? "Partial Content" : "OK", mt, (long long)(end - start + 1) + (psat >= 0 ? (long long)sizeof PS - 1 : 0),
		partial ? "Content-Range: bytes " : "", "", cors);
	if (partial) {
		l -= 0;
		l = snprintf(h, sizeof h, "HTTP/1.1 206 Partial Content\r\nContent-Type: %s\r\nContent-Length: %lld\r\nAccept-Ranges: bytes\r\nContent-Range: bytes %lld-%lld/%lld\r\n%sConnection: close\r\n\r\n",
			mt, (long long)(end - start + 1), (long long)start, (long long)end, (long long)st.st_size, cors);
	}
	if (l < 0 || (size_t)l >= sizeof h) { close(f); reply_err(r->fd, 500, "header too long"); return; }   /* (1.6.3: only what was written is sent) */
	send_all(r->fd, h, l);
	if (!strcmp(r->method, "HEAD")) { close(f); return; }
	lseek(f, start, SEEK_SET);
	char buf[65536];
	off_t left = end - start + 1;
	while (left > 0) {
		off_t most = psat > 0 ? psat : (off_t)sizeof buf;   /* (up to the place, the script, the rest) */
		if (most > (off_t)sizeof buf) most = sizeof buf;
		ssize_t n = read(f, buf, left > most ? (size_t)most : (size_t)left);
		if (n <= 0) break;
		send_all(r->fd, buf, n);
		left -= n;
		if (psat > 0 && (psat -= n) == 0) send_all(r->fd, PS, sizeof PS - 1);
	}
	close(f);
}
static void serve_file(struct req *r, const char *path) { serve_file_as(r, path, 0); }

/* Chromium keeps localStorage in memory and writes it to disk late; after a power cut or a
 * hurried shutdown recent settings and accounts could be lost. The desktop therefore also
 * sends a copy to rudolfd (POST /api/lsync), which writes it atomically to LSFILE; the copy
 * is handed back inside the page and restored when it is newer than what Chromium kept. */
#define LSFILE "/home/rudolf/.rudolf-ls.json"
static int lsync_part(const char *body); static void lsync_merge(struct req *r); static void api_lsync_get(struct req *r, const char *key);   /* rudolfd-desktop.inc (1.6.0) */
/* 1.6.0 (the owner's reports 3 and 5): on the native desktop every app window, and Oracle's page in Chromium, is a page of its
   own, and two engines' storage (WebKit's and Chromium's) went to this one copy: each page sent all of its storage, so the last
   one to send put its older settings and notices back (and the next window opened took them). There each page sends only the
   keys it changed (part), rudolfd puts them into the copy, and the copy's number (gen) is rudolfd's, so a page started later
   takes the copy only when another page changed it since. Standard and Lite: one page, all of it, as before.
   __rudolfLsQuiet: a value another page saved, taken into this page's storage without sending it back (oneapp59.js __oaSetIn). */
/* (1.6.3 Part 20, item 3b: the storage copy's code, LSJS, is the page's own now, in its first script (desktop/base_v24.html):
   rudolfd sends no script into the page, only data) */

/* 1.6.1 (docs/plan-1.6.1.md Part 23 B, stage 2): the native desktop's apps' page, asked for by the page itself in an app's window
   (/?oa=ID: a/ID.html, made by build19.py with the page, named by its contents, the release's when the page's folder has none): served
   as the page is, to the desktop only, with the token and the storage; anything else asked for this way is the page */
static char *oa_page(struct req *r, const char *root, size_t *n)
{
	const char *id = qparam(r->query, "oa"); char p[600];
	if (!id || strlen(id) != 16 || strspn(id, "0123456789abcdef") != 16) return NULL;
	snprintf(p, sizeof p, "%s/a/%s.html", root, id); char *h = slurp(p, n);
	if (!h) { snprintf(p, sizeof p, WWW "/a/%s.html", id); h = slurp(p, n); }
	if (h && !strstr(h, "<script>window.__OAPAGE=1;")) { free(h); h = NULL; }
	return h;
}
/* 1.6.1 (docs/plan-1.6.1.md Part 2): the mobile build's flag. The system layer of the mobile build says what it is in
   /etc/rudolf/build-kind ("mobile"; no build writes it yet: 3.0's phone build will); the page's panels (panels61.js)
   and the native shell's (pn_on) are on only there, and the desktop builds stay as they are. */
#ifndef BUILD_KIND
#define BUILD_KIND "/etc/rudolf/build-kind"
#endif
static int mobile_build(void) { char *k = slurp(BUILD_KIND, NULL); int m = k && !strncmp(k, "mobile", 6); free(k); return m; }
static char *tta_page(const char *root, const char *html, size_t n);   /* rudolfd-ttplace.inc (1.6.4 Part 1, item 5) */
static void serve_index(struct req *r, const char *root)
{
	char p[512];
	snprintf(p, sizeof p, "%s/index.html", root);
	size_t n;
	char *html = oa_page(r, root, &n);
	if (!html) html = slurp(p, &n);
	if (!html) { reply_err(r->fd, 404, "Rudolf OS page missing"); return; }
	size_t lsn = 0;
	char *ls = slurp(LSFILE, &lsn);
	if (ls && (lsn < 2 || ls[0] != '{')) { free(ls); ls = NULL; lsn = 0; }
	/* 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): the places an administrator approved, where they are in this page; NULL, nearly always */
	char *tta = tta_page(root, html, n);
	size_t cap = 4096 + lsn * 6 + (tta ? strlen(tta) + 100 : 0);
	char *inj = malloc(cap), *q = inj;
	/* the error reporter sends uncaught page errors to /api/clientlog so they can be read from the console */
	q += snprintf(q, cap, "<script type=\"application/json\" id=\"rudolf-ls\">");
	for (size_t i = 0; ls && i < lsn; i++) {   /* '<' escaped so the data can never end the script element */
		if (ls[i] == '<') { memcpy(q, "\\u003c", 6); q += 6; } else *q++ = ls[i] == '\n' || ls[i] == '\r' ? ' ' : ls[i];   /* (1.6.4: no new line added to the page, so a report's line is the file's) */
	}
	/* 1.5.7: which engine shows the desktop (the session writes it): with WebKit, websites open in Chromium's window */
	char eng[16] = "chromium"; { char *e = slurp(RUN "/desktop-engine", NULL); if (e) { trim(e); if (!strcmp(e, "webkit") || !strcmp(e, "native")) snprintf(eng, sizeof eng, "%s", e); free(e); } }
	/* 1.6.3 (docs/plan-1.6.3.md Part 20, item 3b): the page's values as data, never as a script (the page's policy runs no inline
	   script but its own, listed by hash): the page's first script reads them (window.RUDOLFD), then starts the error reporter
	   and the storage copy. The token is hex, the engine one of three words, boot and media rudolfd's own words: still kept to
	   letters, digits and - here, so the JSON is always well formed */
	char bm[24], mm[24]; snprintf(bm, sizeof bm, "%s", boot_mode); snprintf(mm, sizeof mm, "%s", media_mode);
	for (char *c = bm; *c; c++) if (!isalnum((unsigned char)*c) && *c != '-') *c = '-';
	for (char *c = mm; *c; c++) if (!isalnum((unsigned char)*c) && *c != '-') *c = '-';
	q += sprintf(q, "</script><script type=\"application/json\" id=\"rudolfd-boot\">{\"token\":\"%s\",\"base\":\"\",\"boot\":\"%s\",\"media\":\"%s\",\"live\":%d,\"recovery\":%d,\"engine\":\"%s\"%s}</script>",
		token, bm, mm, live ? 1 : 0, recovery ? 1 : 0, eng, mobile_build() ? ",\"mobile\":1" : "");   /* (mobile: 1.6.1 Part 2, the mobile build's panels) */
	if (tta) q += sprintf(q, "<script type=\"application/json\" id=\"rudolfd-tt\">%s</script>", tta);
	size_t il = q - inj;
	free(ls);
	char *h = strstr(html, "<head>");
	size_t at = h ? (size_t)(h - html) + 6 : 0;
	char *out = malloc(n + il + 16);
	memcpy(out, html, at); memcpy(out + at, inj, il); memcpy(out + at + il, html + at, n - at);
	size_t on = n + il;
	/* (an approved place: the page's own copy of the policy names the "default" policy too, as the header below does; only then) */
	if (tta) { char *m = memmem(out + at + il, n - at < 65536 ? n - at : 65536, CSP_TT "\"", strlen(CSP_TT) + 1);
		if (m) { m += strlen(CSP_TT); memmove(m + 8, m, out + on - m); memcpy(m, " default", 8); on += 8; } }
	/* 1.5.9 (plan 15.2): the page's own policy: no plug-in content (object, embed) and no <base> pointing its links
	   elsewhere. (connect-src is not limited: Oracle's downloads and the apps' imports fetch from any https address,
	   so a list would stop only plain http; the protection is that nothing a file holds runs here: safeHtml and the
	   sandboxed frames.)
	   1.6.2 (docs/plan-1.6.2.md Part 14): and no script from another site: this page holds the token, and the frames it draws itself
	   (srcdoc: Oracle's own pages) have its policy too. Ruffle plays in its own sandboxed frame (www/lib/ruffle-frame.html),
	   and (1.6.3, Part 20, item 3c) Blitzen's sandbox and .RAPP apps in theirs (www/lib/blzbox-run.html, blzbox-page.html, rapp-frame.html).
	   1.6.3 (docs/plan-1.6.3.md Part 20, item 3d): the strict policy (CSP_SCRIPT, the page's own hashes, CSP_REST) enforced, no
	   more unsafe-inline or unsafe-eval (reported first, item 3a; the page made to need neither, items 3b and 3c). What it
	   still stops is reported to csp/report (rudolfd-csp.inc). The page's own copy (base_v24.html's meta, made by csphash.py)
	   says the same, so the page has it on every engine and on the web too.
	   1.6.4 (docs/plan-1.6.4.md Part 1, item 3): and Trusted Types in it (CSP_TT), no longer a report-only header of its own. */
	/* (1.6.4 Part 1, item 5) report-uri alone: with report-to beside it, as until now, Chromium sent no report at all from this page: it
	   leaves report-uri out when there is a report-to, and takes report-to's endpoint (Reporting-Endpoints) from an https page only,
	   which http://127.0.0.1 is not. WebKit reads report-uri. (ttplace164_t.js: a refusal in Chromium reaches rudolfd) */
	{ char hs[8192], hd[9472]; csp_hashes(html, n, hs, sizeof hs);
	  snprintf(hd, sizeof hd, "Content-Security-Policy: " CSP_SCRIPT "%s; " CSP_REST "; " CSP_TT "%s; report-uri /api/csp/report\r\n",   /* (1.6.4 Part 1, item 3: Trusted Types with it) */
		hs, tta ? " default" : "");   /* (item 5: " default" only while a place is approved) */
	  reply(r->fd, 200, "text/html; charset=utf-8", out, on, hd); }
	free(tta); free(out); free(html); free(inj);
}

/* ------------------------------------------------------------- system info */
static void cpu_times(unsigned long long *busy, unsigned long long *total)
{
	FILE *f = fopen("/proc/stat", "r");
	unsigned long long u = 0, ni = 0, s = 0, id = 0, io = 0, irq = 0, sirq = 0, st = 0;
	if (f) { if (fscanf(f, "cpu %llu %llu %llu %llu %llu %llu %llu %llu", &u, &ni, &s, &id, &io, &irq, &sirq, &st) < 4) {} fclose(f); }
	*busy = u + ni + s + irq + sirq + st;
	*total = *busy + id + io;
}

static void battery(str *s)
{
	DIR *d = opendir("/sys/class/power_supply");
	struct dirent *e;
	int first = 1;
	sadd(s, "[");
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		char p[256], t[64] = "";
		snprintf(p, sizeof p, "/sys/class/power_supply/%s/type", e->d_name);
		char *ty = slurp(p, NULL);
		if (!ty) continue;
		trim(ty);
		snprintf(t, sizeof t, "%s", ty);
		free(ty);
		snprintf(p, sizeof p, "/sys/class/power_supply/%s/capacity", e->d_name);
		long long cap = read_ll(p, -1);
		snprintf(p, sizeof p, "/sys/class/power_supply/%s/status", e->d_name);
		char *stt = slurp(p, NULL);
		if (stt) trim(stt);
		snprintf(p, sizeof p, "/sys/class/power_supply/%s/online", e->d_name);
		long long online = read_ll(p, -1);
		sadd(s, "%s{\"name\":", first ? "" : ",");
		sjson(s, e->d_name);
		sadd(s, ",\"type\":");
		sjson(s, t);
		sadd(s, ",\"capacity\":%lld,\"online\":%lld,\"status\":", cap, online);
		sjson(s, stt ? stt : "");
		/* health (1.2.8, Settings > Hardware check): energy in uWh, or charge in uAh on batteries that report charge */
		{ static const char *k[] = {"energy_full", "energy_full_design", "charge_full", "charge_full_design", "cycle_count", "energy_now", "power_now", "voltage_min_design"};
		  for (unsigned i = 0; i < sizeof k / sizeof *k; i++) { snprintf(p, sizeof p, "/sys/class/power_supply/%s/%s", e->d_name, k[i]); long long v = read_ll(p, -1); if (v >= 0) sadd(s, ",\"%s\":%lld", k[i], v); }
		  static const char *t2[] = {"manufacturer", "model_name", "technology", "scope"};
		  for (unsigned i = 0; i < sizeof t2 / sizeof *t2; i++) { snprintf(p, sizeof p, "/sys/class/power_supply/%s/%s", e->d_name, t2[i]); char *v = slurp(p, NULL); if (v) { trim(v); sadd(s, ",\"%s\":", t2[i]); sjson(s, v); free(v); } } }
		sadd(s, "}");
		free(stt);
		first = 0;
	}
	if (d) closedir(d);
	sadd(s, "]");
}

static int backlight_dir(char *out, size_t n)
{
	DIR *d = opendir("/sys/class/backlight");
	struct dirent *e;
	int ok = 0;
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		snprintf(out, n, "/sys/class/backlight/%s", e->d_name);
		ok = 1;
		if (strstr(e->d_name, "intel") || strstr(e->d_name, "amdgpu")) break;
	}
	if (d) closedir(d);
	return ok;
}

static void api_info(struct req *r)
{
	str s = {0};
	struct sysinfo si; sysinfo(&si);
	char *model = run_out("grep -m1 'model name' /proc/cpuinfo | cut -d: -f2-");
	trim(model);
	char *kern = run_out("uname -r"); trim(kern);
	char *prod = slurp("/sys/class/dmi/id/product_name", NULL); if (prod) trim(prod);
	char *vend = slurp("/sys/class/dmi/id/sys_vendor", NULL); if (vend) trim(vend);
	char *ver = slurp("/usr/share/rudolf/VERSION", NULL); if (ver) trim(ver);
	struct statvfs sv;
	long long ptotal = -1, pfree = -1;
	if (!statvfs(PERSIST, &sv) && !live) { ptotal = (long long)sv.f_blocks * sv.f_frsize; pfree = (long long)sv.f_bavail * sv.f_frsize; }
	char bl[256];
	sadd(&s, "{\"ok\":true,\"version\":"); sjson(&s, ver ? ver : "25");
	sadd(&s, ",\"kernel\":"); sjson(&s, kern);
	sadd(&s, ",\"cpu\":"); sjson(&s, *model == ' ' ? model + 1 : model);
	sadd(&s, ",\"threads\":%ld,\"memTotal\":%llu,\"memFree\":%llu,\"uptime\":%ld", sysconf(_SC_NPROCESSORS_ONLN), (unsigned long long)si.totalram * si.mem_unit, (unsigned long long)si.freeram * si.mem_unit, si.uptime);
	sadd(&s, ",\"vendor\":"); sjson(&s, vend ? vend : "");
	sadd(&s, ",\"product\":"); sjson(&s, prod ? prod : "");
	sadd(&s, ",\"boot\":"); sjson(&s, boot_mode);
	sadd(&s, ",\"media\":"); sjson(&s, media_mode);
	/* the device Rudolf OS started from (1.2.5: Make a USB stick leaves its whole drive out of the list) */
	{ char *md = slurp("/etc/rudolf/media", NULL); if (md) { md[strcspn(md, "\n")] = 0; } sadd(&s, ",\"mediaDev\":"); sjson(&s, md ? md : ""); free(md); }
	/* 1.2.7: whether the drive Rudolf OS started from has boot files that start with Secure Boot (a disc from 1.2.2 on:
	   shim, the signed boot menu and EFI/rudolf/rudolf.cer in its EFI image). Updates never replace these, so a
	   computer installed from an older disc and updated still has the old, unsigned ones. 1 yes, 0 no, -1 unknown. */
	sadd(&s, ",\"bootSecure\":%d", boot_secure());
	/* 1.2.8: new boot files staged for the next start (bootfiles.sh), and what the start-up did with the last ones */
	{ char *res = slurp(PERSIST "/os/bootimg/result", NULL); if (res) trim(res);
	  sadd(&s, ",\"bootFiles\":{\"pending\":%s,\"result\":", access(PERSIST "/os/bootimg/pending", F_OK) ? "false" : "true"); sjson(&s, res ? res : ""); sadd(&s, "}"); free(res); }
	sadd(&s, ",\"live\":%s,\"recovery\":%s,\"persistTotal\":%lld,\"persistFree\":%lld,\"backlight\":%s,\"updateInstalled\":%s}", live ? "true" : "false", recovery ? "true" : "false", ptotal, pfree,
		backlight_dir(bl, sizeof bl) ? "true" : "false", access(PERSIST "/os/current/index.html", R_OK) ? "false" : "true");
	free(model); free(kern); free(prod); free(vend); free(ver);
	reply_json(r->fd, &s);
}

static void api_stats(struct req *r)
{
	unsigned long long b, t, pb = 0, pt = 0;
	cpu_times(&b, &t);
	FILE *pf = fopen(RUN "/cpu.prev", "r");
	if (pf) { if (fscanf(pf, "%llu %llu", &pb, &pt) != 2) pb = pt = 0; fclose(pf); }
	double cpu = (t > pt && pt) ? 100.0 * (b - pb) / (t - pt) : 0;
	char cb[64]; snprintf(cb, sizeof cb, "%llu %llu\n", b, t); write_str(RUN "/cpu.prev", cb);
	struct sysinfo si; sysinfo(&si);
	str s = {0};
	sadd(&s, "{\"ok\":true,\"cpu\":%.1f,\"load\":%.2f,\"memTotal\":%llu,\"memFree\":%llu,\"memAvailable\":", cpu, si.loads[0] / 65536.0, (unsigned long long)si.totalram * si.mem_unit, (unsigned long long)si.freeram * si.mem_unit);
	char *ma = run_out("awk '/MemAvailable/{print $2*1024}' /proc/meminfo"); trim(ma);
	sadd(&s, "%s", *ma ? ma : "0");
	free(ma);
	sadd(&s, ",\"battery\":"); battery(&s);
	char bl[256];
	if (backlight_dir(bl, sizeof bl)) {
		char p[300];
		snprintf(p, sizeof p, "%s/brightness", bl); long long cur = read_ll(p, 0);
		snprintf(p, sizeof p, "%s/max_brightness", bl); long long mx = read_ll(p, 1);
		sadd(&s, ",\"brightness\":%lld", mx > 0 ? cur * 100 / mx : -1);
	} else sadd(&s, ",\"brightness\":null");
	char *temp = run_out("cat /sys/class/thermal/thermal_zone*/temp 2>/dev/null | sort -n | tail -1"); trim(temp);
	sadd(&s, ",\"tempC\":%s", *temp ? temp : "null");
	if (*temp) { s.n -= strlen(temp); sadd(&s, "%.1f", atof(temp) / 1000.0); }
	free(temp);
	char *procs = run_out("ps -o pid,rss,comm 2>/dev/null | tail -n +2 | sort -k2 -n -r | head -12");
	sadd(&s, ",\"processes\":"); sjson(&s, procs); free(procs);
	sadd(&s, "}");
	reply_json(r->fd, &s);
}

/* ------------------------------------------------------------- network */
static void api_net(struct req *r)
{
	str s = {0};
	/* 1.4.4: which interface carries the default route, which ones are virtual (no device: tunnels, bridges, VPNs),
	   a wired link's speed, a connected Wi-Fi adapter's network name and signal (the taskbar's network icon) */
	char *defif = run_out("ip route 2>/dev/null | awk '/^default/{for(i=1;i<NF;i++)if($i==\"dev\"){print $(i+1);exit}}'"); trim(defif);
	sadd(&s, "{\"ok\":true,\"interfaces\":[");
	DIR *d = opendir("/sys/class/net");
	struct dirent *e;
	int first = 1;
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.' || !strcmp(e->d_name, "lo")) continue;
		char p[256];
		snprintf(p, sizeof p, "/sys/class/net/%s/operstate", e->d_name);
		char *st = slurp(p, NULL); if (st) trim(st);
		snprintf(p, sizeof p, "/sys/class/net/%s/address", e->d_name);
		char *mac = slurp(p, NULL); if (mac) trim(mac);
		snprintf(p, sizeof p, "/sys/class/net/%s/wireless", e->d_name);
		int wifi = !access(p, F_OK);
		snprintf(p, sizeof p, "/sys/class/net/%s/statistics/rx_bytes", e->d_name);
		long long rx = read_ll(p, 0);
		snprintf(p, sizeof p, "/sys/class/net/%s/statistics/tx_bytes", e->d_name);
		long long tx = read_ll(p, 0);
		char cmd[256];
		snprintf(cmd, sizeof cmd, "ip -4 -o addr show dev %s 2>/dev/null | awk '{print $4}' | head -1", e->d_name);
		char *ip = run_out(cmd); trim(ip);
		sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name);
		sadd(&s, ",\"state\":"); sjson(&s, st ? st : "");
		sadd(&s, ",\"mac\":"); sjson(&s, mac ? mac : "");
		sadd(&s, ",\"ip\":"); sjson(&s, ip);
		sadd(&s, ",\"wireless\":%s,\"rx\":%lld,\"tx\":%lld", wifi ? "true" : "false", rx, tx);
		snprintf(p, sizeof p, "/sys/class/net/%s/device", e->d_name);
		sadd(&s, ",\"virtual\":%s,\"default\":%s", access(p, F_OK) ? "true" : "false", !strcmp(defif, e->d_name) ? "true" : "false");
		/* 1.5.9: a wired link held back because the internet does not answer through it (udhcpc.sh) */
		snprintf(p, sizeof p, RUN "/netheld/%s", e->d_name); if (!access(p, F_OK)) sadd(&s, ",\"held\":true");   /* (1.6.5: a USB adapter that waits for its answer) */
		snprintf(p, sizeof p, RUN "/nointernet/%s", e->d_name);
		if (!access(p, F_OK)) sadd(&s, ",\"internet\":false");
		/* 1.6.0 (plan Parts 3 and 5): a cellular modem's connection (/usr/lib/rudolf/modem): its operator, network type and
		   signal, for the taskbar's network icon on both desktops */
		snprintf(p, sizeof p, RUN "/cellular/%s", e->d_name);
		if (!access(p, F_OK)) { snprintf(p, sizeof p, RUN "/cellinfo/%s", e->d_name); char *ci = slurp(p, NULL); sadd(&s, ",\"cellular\":true");
			if (ci) { trim(ci); char *a = strchr(ci, '|'), *b = a ? strchr(a + 1, '|') : NULL; if (b) { *a = 0; *b = 0; sadd(&s, ",\"carrier\":"); sjson(&s, ci); sadd(&s, ",\"tech\":"); sjson(&s, a + 1);
				int sg = atoi(b + 1); if (sg >= 0 && sg <= 100) sadd(&s, ",\"signal\":%d", sg); } free(ci); } }
		snprintf(p, sizeof p, "/sys/class/net/%s/speed", e->d_name);
		if (!wifi) sadd(&s, ",\"speed\":%lld", st && !strcmp(st, "up") ? read_ll(p, -1) : -1LL);
		if (wifi && st && !strcmp(st, "up") && safe_word(e->d_name, 16)) {
			char *ss = NULL, *rs = NULL;
			if (root_net_link(e->d_name, &ss, &rs)) {   /* (1.6.1 Part 11: rudolfd-rootnet.inc; as before when it did not start) */
			snprintf(cmd, sizeof cmd, "wpa_cli -p /run/rudolf/wpa -i %s status 2>/dev/null | sed -n 's/^ssid=//p' | head -1", e->d_name);
			ss = run_out(cmd); trim(ss);
			snprintf(cmd, sizeof cmd, "wpa_cli -p /run/rudolf/wpa -i %s signal_poll 2>/dev/null | sed -n 's/^RSSI=//p' | head -1", e->d_name);
			rs = run_out(cmd); trim(rs);
			}
			sadd(&s, ",\"ssid\":"); sjson(&s, ss);
			if (*rs && strspn(rs, "-0123456789") == strlen(rs)) sadd(&s, ",\"rssi\":%s", rs);
			free(ss); free(rs);
		}
		sadd(&s, "}");
		free(st); free(mac); free(ip);
		first = 0;
	}
	if (d) closedir(d);
	char *gw = run_out("ip route 2>/dev/null | awk '/default/{print $3; exit}'"); trim(gw);
	char *dns = run_out("awk '/nameserver/{print $2}' /etc/resolv.conf 2>/dev/null | head -2 | tr '\\n' ' '"); trim(dns);
	sadd(&s, "],\"gateway\":"); sjson(&s, gw);
	sadd(&s, ",\"dns\":"); sjson(&s, dns);
	sadd(&s, ",\"wifiTools\":%s", access("/usr/sbin/wpa_supplicant", X_OK) ? "false" : "true");
	/* 1.6.3 (plan-1.6.3 Part 24): whether this network asks you to sign in first (rudolfd-netportal.inc) */
	char *np = slurp(RUN "/netportal.json", NULL); if (np) trim(np);
	sadd(&s, ",\"portal\":%s}", np && *np == '{' && np[strlen(np) - 1] == '}' ? np : "{\"state\":\"none\",\"url\":\"\",\"since\":0,\"network\":\"\",\"why\":\"\"}");
	free(np); free(gw); free(dns); free(defif);
	reply_json(r->fd, &s);
}

/* ------------------------------------------------------------- disks */
/* 1.6.0: Settings' one-time offer of the native desktop (plan Part 12); 1.6.1 turns it on with Native the default */
#ifndef NATIVE_OFFER
#define NATIVE_OFFER 0
#endif
static void fsu_disk_part_json(str *s, const char *dev);   /* (1.6.4 Part 20: rudolfd-fsuser.inc) */
static void fsu_own_load(void); static int fsu_own_is_disk(const char *d);   /* (track DO: rudolfd-fsuser.inc) */
static void api_disks(struct req *r)
{
	/* (1.6.0: not the system's own device-mapper devices either, dm-N: its checked layers and encrypted folder, which the
	   File Explorer listed as drives on the Vivobook, 2026-11-17) */
	char *out = run_out("for d in /sys/block/*; do n=${d##*/}; case $n in loop*|ram*|zram*|dm-*) continue;; esac; "
		"s=$(cat $d/size); rm=$(cat $d/removable); m=$(cat $d/device/model 2>/dev/null | tr -s ' '); "
		/* USB drives and SD cards count as removable (many USB sticks say they are not) */
		"case $(readlink -f $d/device) in */usb*) rm=1;; */mmc*) [ \"$(cat $d/device/type 2>/dev/null)\" = SD ] && rm=1;; esac; "
		"echo \"D|$n|$s|$rm|$m\"; np=1; for p in $d/$n*; do [ -e \"$p/partition\" ] && np=0; done; "
		/* a disk without partitions whose whole disk holds a file system (many USB sticks and SD cards) is listed as its own partition */
		"for p in $d/$n* $d; do if [ \"$p\" = \"$d\" ]; then [ $np = 1 ] && blkid /dev/$n >/dev/null 2>&1 || continue; else [ -e \"$p/partition\" ] || continue; fi; pn=${p##*/}; "
		"ps=$(cat $p/size); mp=$(awk -v d=/dev/$pn '$1==d{print $2; exit}' /proc/mounts); "
		"fs=$(blkid /dev/$pn 2>/dev/null | sed -n 's/.*TYPE=\"\\([^\"]*\\)\".*/\\1/p'); "
		"lb=$(blkid /dev/$pn 2>/dev/null | sed -n 's/.* LABEL=\"\\([^\"]*\\)\".*/\\1/p'); echo \"P|$pn|$ps|$fs|$lb|$mp\"; done; done");
	fsu_own_load();   /* (1.6.4 Part 20, track DO: Rudolf OS's own disk, "system", and what of it opens, "opens") */
	str s = {0};
	sadd(&s, "{\"ok\":true,\"disks\":[");
	int fd = 1, fp = 1;
	char *save, *line = strtok_r(out, "\n", &save);
	while (line) {
		/* split on "|" keeping empty fields (a partition without a label still has its mount point after it) */
		char *f[6] = {0};
		int k = 0;
		char *t = line;
		while (t && k < 6) { f[k++] = t; t = strchr(t, '|'); if (t) *t++ = 0; }
		if (f[0] && !strcmp(f[0], "D") && k >= 4) {
			if (!fd) sadd(&s, "]}");
			sadd(&s, "%s{\"name\":", fd ? "" : ","); sjson(&s, f[1]);
			sadd(&s, ",\"bytes\":%lld,\"removable\":%s,%s\"model\":", atoll(f[2]) * 512, f[3][0] == '1' ? "true" : "false", fsu_own_is_disk(f[1]) ? "\"system\":true," : "");
			sjson(&s, k > 4 ? f[4] : "");
			sadd(&s, ",\"partitions\":[");
			fd = 0; fp = 1;
		} else if (f[0] && !strcmp(f[0], "P") && k >= 3 && !fd) {
			sadd(&s, "%s{\"name\":", fp ? "" : ","); sjson(&s, f[1]);
			sadd(&s, ",\"bytes\":%lld,\"fs\":", atoll(f[2]) * 512); sjson(&s, k > 3 ? f[3] : "");
			sadd(&s, ",\"label\":"); sjson(&s, k > 4 ? f[4] : "");
			sadd(&s, ",\"mount\":"); sjson(&s, k > 5 ? f[5] : "");
			fsu_disk_part_json(&s, f[1]);   /* (1.6.4 Part 20: internal, opened for whom, read only and why) */
			sadd(&s, "}");
			fp = 0;
		}
		line = strtok_r(NULL, "\n", &save);
	}
	if (!fd) sadd(&s, "]}");
	sadd(&s, "]}");
	free(out);
	reply_json(r->fd, &s);
}

static int fsu_drive_internal(const char *dev);              /* (1.6.4 Part 20: rudolfd-fsuser.inc) */
static void fsu_mount_internal(struct req *r, const char *dev);
static void api_mount(struct req *r, int mount)
{
	char *dev = qparam(r->query, "dev");
	if (!safe_word(dev, 32)) { reply_err(r->fd, 400, "bad device"); return; }
	/* 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"): an internal partition (Windows', another internal disk)
	   opens only after the administrator prompt, for the account signed in (rudolfd-fsuser.inc); USB drives, cards and discs as before */
	if (mount && fsu_drive_internal(dev)) { fsu_mount_internal(r, dev); return; }
	/* mounted without device files, set-user-ID or programs run from the drive (devplug: also SD cards, NTFS); 1.6.1:
	   by the drives helper (rudolfd-root.inc), which checks the name again */
	const char *av[] = { "drives", mount ? "mount" : "umount", dev, NULL };
	if (root_run(av)) reply_err(r->fd, 500, mount ? "could not mount this partition" : "could not unmount (files in use?)");
	else reply_ok(r->fd, mount ? "mounted" : "safe to remove");
}

/* 1.6.1 (File Explorer: files dragged between windows and drives): one file copied from one reachable path to another,
   beside it under a temporary name until it is whole (fsynced, then renamed; its time kept), never over something */
static int dl_renameat(int sd, const char *sn, int dd, const char *dn);
static int fs_copy_file(const char *from, const char *to, long long *size, char *err, size_t en)
{
	int in = open(from, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); struct stat st;
	if (in < 0 || fstat(in, &st) || !S_ISREG(st.st_mode)) { if (in >= 0) close(in); snprintf(err, en, "only a file is copied at a time"); return 400; }
	char tmp[1200]; snprintf(tmp, sizeof tmp, "%s.rudolf-tmp", to);
	int out = open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644);
	if (out < 0) { close(in); snprintf(err, en, "cannot write here (read-only drive?)"); return 500; }
	static char buf[1 << 20]; ssize_t n; int e = 0; long long tot = 0;
	while ((n = read(in, buf, sizeof buf)) > 0) { if (write(out, buf, n) != n) { e = errno ? errno : EIO; break; } tot += n; }
	if (n < 0) e = errno;
	if (!e && fsync(out)) e = errno;
	struct timespec ts[2] = { st.st_atim, st.st_mtim }; futimens(out, ts);
	close(in); if (close(out) && !e) e = errno;
	/* (1.6.5 Part 18, item 7: the kernel itself refuses a name that was taken since fs_do looked: RENAME_NOREPLACE; fs/move's the same) */
	if (e || tot != (long long)st.st_size || dl_renameat(AT_FDCWD, tmp, AT_FDCWD, to)) { int re = errno; unlink(tmp);
		if (!e && tot == (long long)st.st_size && re == EEXIST) { snprintf(err, en, "something with that name is already there"); return 409; }
		snprintf(err, en, "%s", e == ENOSPC ? "the drive is full" : e ? strerror(e) : "the copy is not whole"); return e == ENOSPC ? 507 : 500; }
	if (shared_path(to)) { if (chown(to, 1000, 1000)) {} }
	*size = tot; return 0;
}
/* 1.6.3 (the security review): fs_copy_file's copy, by descriptor -- from a file in sd that is no link, to a new name in dd
   (made new, never through a link, and only then given its name, never over a file that is there) */
static int dl_copy_at(int sd, const char *sn, int dd, const char *dn, long long *size, char *err, size_t en)
{
	int in = openat(sd, sn, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); struct stat st;
	if (in < 0 || fstat(in, &st) || !S_ISREG(st.st_mode)) { if (in >= 0) close(in); snprintf(err, en, "only a file is copied at a time"); return 400; }
	char tmp[NAME_MAX + 20]; snprintf(tmp, sizeof tmp, ".%.200s.rudolf-tmp", dn);
	int out = openat(dd, tmp, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
	if (out < 0 && errno == EEXIST) { unlinkat(dd, tmp, 0); out = openat(dd, tmp, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); }
	if (out < 0) { close(in); snprintf(err, en, "cannot write here (read-only drive?)"); return 500; }
	static char buf[1 << 20]; ssize_t n; int e = 0; long long tot = 0;
	while ((n = read(in, buf, sizeof buf)) > 0) { if (write(out, buf, n) != n) { e = errno ? errno : EIO; break; } tot += n; }
	if (n < 0) e = errno;
	if (!e && fsync(out)) e = errno;
	struct timespec ts[2] = { st.st_atim, st.st_mtim }; futimens(out, ts);
	close(in); if (close(out) && !e) e = errno;
	if (e || tot != (long long)st.st_size || dl_renameat(dd, tmp, dd, dn)) { int re = errno; unlinkat(dd, tmp, 0); if (!e && re == EEXIST) { snprintf(err, en, "a file with that name is already there"); return 409; }
		snprintf(err, en, "%s", e == ENOSPC ? "the drive is full" : e ? strerror(e) : "the copy is not whole"); return e == ENOSPC ? 507 : 500; }
	*size = tot; return 0;
}
/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): what fs_do may reach, decided in rudolfd-fsuser.inc. fs_do runs in a child
   that is the signed-in account's Linux user (never root): FSU_RO a place it may read, FSU_RW one it may also change; the
   files' own permissions decide the rest */
enum { FSU_NO = 0, FSU_RO = 1, FSU_RW = 2 };
static int fsu_all; static int fsu_level(const char *p);   /* (1.6.5: all=1, what is hidden listed and read too; what a path may be) */
static int fsu_ok(const char *p, int want);           /* p (lexically and as it really is: links, "..") reachable at WANT */
static int fsu_fd_ok(int fd, int want);               /* what an open descriptor really is, reachable at WANT */
static int fsu_listed(const char *fp);                /* an entry a list, tree or search may name */
static int fsu_hid; static int fsu_hid_move(struct req *r, const char *fa, const char *ta);   /* (1.6.5 Part 18, item 1: hid=1, the account's own hidden files) */
static int fsu_link_out(const char *fp);              /* a link leading off the reachable places: listed as a link only */
static int fsu_is_root(const char *p);                /* a place itself (a drive, the home): never deleted */
static int fsu_never(const struct stat *st);          /* one of the places never shown, by device and inode (a second mount of it too) */
static int fsu_parent_safe(const char *p);            /* the folder p is in, and every folder above it: none of those places */
static int fsu_here_safe(const char *p);              /* the folder p itself, and every folder above it: none of those places */
static void fsu_hash(struct req *r, int f, long long size);
/* 1.6.4 (Part 20, item 5): the Trash of the home and of each drive (rudolfd-trash.inc) */
static void fsut_put(struct req *r, const char *path);
static void fs_do(struct req *r, const char *op)
{
	/* 1.6.1: POST fs/copy?from=A&to=B (a file), POST fs/move?from=A&to=B (a file or folder, renamed: on the same drive only;
	   another drive answers 409 and the desktop copies, checks, then deletes). Never into itself, never over something that
	   is there. (1.6.4 Part 20: copied from any place the account may read, into one it may change; moved within those) */
	if (!strcmp(op, "copy") || !strcmp(op, "move")) {
		char *fa = qparam(r->query, "from"), *ta = qparam(r->query, "to");
		/* (nothing hidden either: Downloads/.accounts, .incoming and .quarantine are rudolfd's own) */
		if (!fa || !ta || (!fsu_all && !fsu_hid && strstr(fa, "/.")) || (!fsu_hid && strstr(ta, "/.")) || strstr(fa, ".rudolf-tmp") || strstr(ta, ".rudolf-tmp")
			|| !fsu_ok(fa, !strcmp(op, "move") ? FSU_RW : FSU_RO) || !fsu_ok(ta, FSU_RW) || !fsu_parent_safe(fa) || !fsu_parent_safe(ta)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
		size_t fl = strlen(fa); if (!strncmp(ta, fa, fl) && (ta[fl] == '/' || !ta[fl])) { reply_err(r->fd, 400, "a folder cannot go inside itself"); return; }
		struct stat st; if (lstat(fa, &st) || S_ISLNK(st.st_mode)) { reply_err(r->fd, 404, "not found"); return; }
		if (fsu_never(&st)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
		if (!lstat(ta, &st)) { reply_err(r->fd, 409, "something with that name is already there"); return; }
		if (!strcmp(op, "move")) {
			if (fsu_is_root(fa)) { reply_err(r->fd, 403, "that place itself cannot be moved"); return; }
			if (fsu_hid && fsu_hid_move(r, fa, ta)) return;
			if (dl_renameat(AT_FDCWD, fa, AT_FDCWD, ta)) { int e = errno; reply_err(r->fd, e == EXDEV || e == EEXIST ? 409 : 500, e == EXDEV ? "another drive: copy it, then delete it" : e == EEXIST ? "something with that name is already there" : strerror(e)); return; }
			reply_ok(r->fd, "moved"); return;
		}
		char err[200]; long long sz = 0; int rc = fs_copy_file(fa, ta, &sz, err, sizeof err);
		if (rc) { reply_err(r->fd, rc, err); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"message\":\"copied\",\"size\":%lld}", sz); reply_json(r->fd, &s); return;
	}
	char *p = qparam(r->query, "path");
	char path[1100];
	int ro = !strcmp(op, "list") || !strcmp(op, "read") || !strcmp(op, "search") || !strcmp(op, "hash") || !strcmp(op, "tree");
	if (!p || !fsu_ok(p, ro ? FSU_RO : FSU_RW)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
	snprintf(path, sizeof path, "%s", p);
	/* (to change something: the folder it is in, and every folder above it, none of the places never shown by device and
	   inode either -- the same place mounted a second time elsewhere, as under /media, reaches nothing more) */
	if (!ro && !fsu_parent_safe(path)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
	if ((!strcmp(op, "tree") || !strcmp(op, "search")) && !fsu_here_safe(path)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
	if (!strcmp(op, "list")) {
		DIR *d = opendir(path);
		if (!d) { reply_err(r->fd, errno == EACCES || errno == EPERM ? 403 : 404, errno == EACCES || errno == EPERM ? "this account may not open that folder" : "no such folder"); return; }
		if (!fsu_fd_ok(dirfd(d), FSU_RO)) { closedir(d); reply_err(r->fd, 403, "not a place this account can reach"); return; }
		str s = {0};
		sadd(&s, "{\"ok\":true,\"items\":[");
		struct dirent *e;
		int first = 1;
		while ((e = readdir(d))) {
			if (e->d_name[0] == '.' && (!fsu_all || !e->d_name[1] || !strcmp(e->d_name, ".."))) continue;   /* hidden: also Downloads/.incoming and .quarantine */
			char fp[2200];
			struct stat st;
			snprintf(fp, sizeof fp, "%s/%s", path, e->d_name);
			/* (1.6.5, all=1: a place never shown is named, and nothing more is said of it) */
			if (fsu_all && (fsu_level(fp) < FSU_RO || (!lstat(fp, &st) && fsu_never(&st)) || (e->d_type == DT_DIR && access(fp, R_OK | X_OK)))) {
				sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name); sadd(&s, ",\"dir\":%s,\"size\":0,\"mtime\":0,\"bad\":\"secret\"}", e->d_type == DT_DIR ? "true" : "false"); first = 0; continue; }
			if (!fsu_listed(fp) || (!lstat(fp, &st) && fsu_never(&st))) continue;   /* (1.6.4 Part 20: the places never shown, whoever asks; by name, and by device and inode) */
			/* (2026-11-19, a grandfather's old HP: his OneDrive folder showed only desktop.ini) what cannot be read is listed
			   too, not left out: a Windows link that leads off the drive ("link"), or an entry the drive's file system cannot
			   open, such as a OneDrive file kept online only ("unreadable") */
			if (fsu_link_out(fp) || stat(fp, &st)) { int ln = !lstat(fp, &st) && S_ISLNK(st.st_mode);
				sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name);
				sadd(&s, ",\"dir\":%s,\"size\":0,\"mtime\":0,\"bad\":\"%s\"}", e->d_type == DT_DIR ? "true" : "false", ln ? "link" : "unreadable"); first = 0; continue; }
			/* (1.6.5 Part 18, item 1 d: with all=1 a link says where it leads, a place this account may read (fsu_link_out), looked at as it really is
			   and not by the name; one that leads to a file never shown says so no more than one that leads out. Neither a file nor a folder: not read) */
			char to[PATH_MAX]; to[0] = 0; struct stat ln;
			if (fsu_all && !lstat(fp, &ln) && S_ISLNK(ln.st_mode) && (!realpath(fp, to) || fsu_level(to) < FSU_RO || fsu_never(&st))) to[0] = '!';
			if (*to == '!' || (fsu_all && !S_ISREG(st.st_mode) && !S_ISDIR(st.st_mode))) {
				sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name);
				sadd(&s, ",\"dir\":false,\"size\":0,\"mtime\":0,\"bad\":\"%s\"}", *to == '!' ? "link" : "unreadable"); first = 0; continue; }
			sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name);
			sadd(&s, ",\"dir\":%s,\"size\":%lld,\"mtime\":%lld", S_ISDIR(st.st_mode) ? "true" : "false", (long long)st.st_size, (long long)st.st_mtime * 1000);
			if (*to) { sadd(&s, ",\"to\":"); sjson(&s, to); }
			sadd(&s, "}");
			first = 0;
		}
		/* (1.6.5, docs/plan-1.6.5.md Part 18, item 4: the room on the disk this folder is on, for File Explorer's status line: of the folder
		   opened and checked above, as df says it; a file system that does not know says nothing) */
		struct statvfs sv; int room = !fstatvfs(dirfd(d), &sv) && sv.f_blocks > 0;
		closedir(d);
		sadd(&s, "]");
		if (room) sadd(&s, ",\"free\":%lld,\"total\":%lld", (long long)sv.f_bavail * (long long)sv.f_frsize, (long long)sv.f_blocks * (long long)sv.f_frsize);
		sadd(&s, "}");
		reply_json(r->fd, &s);
	} else if (!strcmp(op, "read")) {
		/* (1.6.4 Part 20: opened as the account's user, then what was opened checked again, so a link swapped in between
		   reaches nothing more) */
		int f = open(path, O_RDONLY | O_CLOEXEC | O_NONBLOCK | O_NOCTTY);
		if (f < 0) { int e = errno; reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 404, e == EACCES || e == EPERM ? "this account may not read that file" : "not found"); return; }
		if (!fsu_fd_ok(f, FSU_RO)) { close(f); reply_err(r->fd, 403, "not a place this account can reach"); return; }
		int fl = fcntl(f, F_GETFL); if (fl >= 0) fcntl(f, F_SETFL, fl & ~O_NONBLOCK);
		serve_fd_as(r, f, path, 0);
	}
	else if (!strcmp(op, "write")) {
		char tmp[1200];
		snprintf(tmp, sizeof tmp, "%s.rudolf-tmp", path);
		/* 1.6.1: a large file in pieces (File Explorer's transfers): part=OFFSET appends this piece where the last one
		   ended (0 starts again), final=1 with the last piece puts the file in place, as a whole write does */
		const char *pt = qparam(r->query, "part"), *fin = qparam(r->query, "final");
		long long off = pt ? atoll(pt) : 0;
		int f = open(tmp, O_WRONLY | O_CREAT | (pt && off ? O_APPEND : O_TRUNC) | O_NOFOLLOW, 0644);
		if (f < 0) { int e = errno; reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 500, e == EACCES || e == EPERM ? "this account may not write here" : "cannot write here (read-only drive?)"); return; }
		if (pt) { struct stat ts; if (fstat(f, &ts) || ts.st_size != off) { close(f); reply_err(r->fd, 409, "a piece is missing: start again"); return; } }
		ssize_t w = r->blen ? write(f, r->body, r->blen) : 0;
		if (pt && !(fin && !strcmp(fin, "1"))) { int e = errno; close(f);
			if (w != (ssize_t)r->blen) { unlink(tmp); reply_err(r->fd, 500, e == ENOSPC ? "write failed (drive full?)" : "write failed"); return; }
			str s2 = {0}; sadd(&s2, "{\"ok\":true,\"message\":\"piece\",\"size\":%lld}", off + (long long)r->blen); reply_json(r->fd, &s2); return; }
		fsync(f); close(f);
		if (w != (ssize_t)r->blen || rename(tmp, path)) { unlink(tmp); reply_err(r->fd, 500, "write failed (drive full?)"); return; }
		const char *mt = qparam(r->query, "mtime"); if (mt && atoll(mt) > 0) { struct timespec ts[2] = {{atoll(mt) / 1000, (atoll(mt) % 1000) * 1000000}, {atoll(mt) / 1000, (atoll(mt) % 1000) * 1000000}}; utimensat(AT_FDCWD, path, ts, 0); }
		{ struct stat st2; str s2 = {0}; if (!stat(path, &st2)) { sadd(&s2, "{\"ok\":true,\"message\":\"saved\",\"mtime\":%lld,\"size\":%lld}", (long long)st2.st_mtim.tv_sec * 1000 + st2.st_mtim.tv_nsec / 1000000, (long long)st2.st_size); reply_json(r->fd, &s2); } else reply_ok(r->fd, "saved"); }
	} else if (!strcmp(op, "mkdir")) { if (mkdir(path, 0775) && errno != EEXIST) reply_err(r->fd, errno == EACCES || errno == EPERM ? 403 : 500, strerror(errno)); else reply_ok(r->fd, "created"); }
	else if (!strcmp(op, "tree")) {
		/* every file and folder below path (for keeping drive C: in step): relative path, size, mtime in ms. (1.6.5 Part 18, item 7: at most 64
		   folders waited to be looked into, and what was in the others was left out without a word: of a folder with 100 folders in it File
		   Explorer copied 64. As many as there are now; "more": not everything is in the list, which stops at 20,000 entries) */
		str s = {0}; sadd(&s, "{\"ok\":true,\"items\":["); int n = 0, sp = 0, more = 0; size_t base = strlen(path);
		char **stack = malloc(20001 * sizeof *stack); if (!stack || !(stack[sp++] = strdup(path))) { free(stack); free(s.b); reply_err(r->fd, 500, "out of memory"); return; }
		while (sp && n < 20000) {
			char *dir = stack[--sp]; DIR *d = opendir(dir); struct dirent *e;
			while (d && (e = readdir(d))) {
				if ((e->d_name[0] == '.' && (!fsu_all || !e->d_name[1] || !strcmp(e->d_name, ".."))) || strstr(e->d_name, ".rudolf-tmp")) continue;
				char fp[2200]; struct stat st; if (snprintf(fp, sizeof fp, "%s/%s", dir, e->d_name) >= (int)sizeof fp) { more = 1; continue; }
				if (lstat(fp, &st) || S_ISLNK(st.st_mode) || !fsu_listed(fp) || fsu_never(&st) || (fsu_all && fsu_level(fp) < FSU_RO)) continue;
				if (n >= 20000) { more = 1; break; }
				int isd = S_ISDIR(st.st_mode);
				sadd(&s, "%s{\"p\":", n ? "," : ""); sjson(&s, fp + base + 1);
				sadd(&s, ",\"dir\":%s,\"size\":%lld,\"mtime\":%lld}", isd ? "true" : "false", (long long)st.st_size, (long long)st.st_mtim.tv_sec * 1000 + st.st_mtim.tv_nsec / 1000000);
				n++; if (isd) { if (strlen(fp) < 1090 && (stack[sp] = strdup(fp))) sp++; else more = 1; }   /* (n entries at most, so never more than there is room for) */
			}
			if (d) closedir(d);
			free(dir);
		}
		if (sp) more = 1;
		while (sp) free(stack[--sp]);
		free(stack); sadd(&s, "],\"more\":%s}", more ? "true" : "false"); reply_json(r->fd, &s);
	}
	else if (!strcmp(op, "hash")) {
		/* 1.6.1: a file's SHA-256 (File Explorer checks what it moved before deleting the original); nothing hidden */
		if (strstr(path, "/.")) { reply_err(r->fd, 403, "not a hidden file"); return; }
		int f = open(path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK); struct stat st;
		if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode)) { if (f >= 0) close(f); reply_err(r->fd, 404, "not found"); return; }
		if (!fsu_fd_ok(f, FSU_RO)) { close(f); reply_err(r->fd, 403, "not a place this account can reach"); return; }
		/* (1.6.4 Part 20: read here, as the account's user, never by a program started for it) */
		fsu_hash(r, f, (long long)st.st_size); close(f);
	}
	else if (!strcmp(op, "search")) {
		/* 1.5.6: File Explorer's "Everywhere" on a plugged-in drive: names that contain q (any case), at most 3 folder
		   levels below path and 2,000 entries looked at, so a large drive does not stall it. (1.6.4 Part 20: in any place the
		   account may read, its home among them, the places never shown left out)
		   (1.6.5 Part 18, item 1) all=1, File Explorer's while it shows hidden files: what is hidden in the account's own home, and
		   that alone (the page has the rest): a name with a dot, or what is in a folder with one. The secret ones are neither named nor
		   entered. The home's own disk is quick: 5 levels, and 20,000 entries; one that was not looked through whole says so */
		const char *qq = qparam(r->query, "q");
		if (!qq || !*qq || strlen(qq) > 200) { reply_err(r->fd, 400, "what to look for?"); return; }
		char lq[256]; size_t ql = strlen(qq); for (size_t i = 0; i <= ql; i++) lq[i] = tolower((unsigned char)qq[i]);
		static char stack[1024][1100]; static int depth[1024]; int sp = 0, seen = 0, n = 0, cut = 0, full = 0;
		const int MAXE = fsu_all ? 20000 : 2000, MAXD = fsu_all ? 5 : 3, MAXS = fsu_all ? 1024 : 256; int inh = !!strstr(path, "/.");
		snprintf(stack[sp], sizeof stack[0], "%s", path); depth[sp++] = 0;
		str s = {0}; sadd(&s, "{\"ok\":true,\"items\":[");
		size_t base = strlen(path);
		while (sp && !cut) {
			sp--; char dir[1100]; snprintf(dir, sizeof dir, "%s", stack[sp]); int dp = depth[sp];
			DIR *d = opendir(dir); if (!d) continue; struct dirent *e;
			if (fsu_all && !fsu_fd_ok(dirfd(d), FSU_RO)) { closedir(d); continue; }   /* (what was opened, not what its path was) */
			while ((e = readdir(d))) {
				if (e->d_name[0] == '.' && (!fsu_all || !e->d_name[1] || !strcmp(e->d_name, ".."))) continue;
				if (++seen > MAXE) { cut = 1; break; }
				char fp[2200]; struct stat st; snprintf(fp, sizeof fp, "%s/%s", dir, e->d_name);
				if (lstat(fp, &st) || S_ISLNK(st.st_mode) || !fsu_listed(fp) || fsu_never(&st) || (fsu_all && fsu_level(fp) < FSU_RO)) continue;
				if (n >= 1000) { cut = 1; break; }
				int isd = S_ISDIR(st.st_mode); char ln[256]; size_t l = strlen(e->d_name); if (l > 255) l = 255;
				for (size_t i = 0; i < l; i++) ln[i] = tolower((unsigned char)e->d_name[i]); ln[l] = 0;
				if (strstr(ln, lq) && (!fsu_all || inh || strstr(fp + base, "/."))) {
					sadd(&s, "%s{\"p\":", n ? "," : ""); sjson(&s, fp + base + 1);
					sadd(&s, ",\"dir\":%s,\"size\":%lld,\"mtime\":%lld}", isd ? "true" : "false", (long long)st.st_size, (long long)st.st_mtim.tv_sec * 1000 + st.st_mtim.tv_nsec / 1000000); n++;
				}
				if (isd && dp < MAXD && (sp >= MAXS || strlen(fp) >= 1090)) full = 1;
				else if (isd && dp < MAXD) { snprintf(stack[sp], sizeof stack[0], "%s", fp); depth[sp++] = dp + 1; }
			}
			closedir(d);
		}
		sadd(&s, "],\"seen\":%d,\"truncated\":%s}", seen > MAXE ? MAXE : seen, cut || full ? "true" : "false"); reply_json(r->fd, &s);
	}
	else if (!strcmp(op, "trash")) fsut_put(r, path);
	else if (!strcmp(op, "delete")) {
		struct stat st;
		/* (1.6.4 Part 20: a place itself -- a drive, the home, a shared folder -- is never deleted; a link is deleted, never
		   what it leads to) */
		if (fsu_is_root(path)) { reply_err(r->fd, 403, "that place itself cannot be deleted"); return; }
		if (lstat(path, &st)) { reply_err(r->fd, 404, "not found"); return; }
		int rc = S_ISDIR(st.st_mode) ? rmdir(path) : unlink(path);
		if (rc) reply_err(r->fd, errno == EACCES || errno == EPERM ? 403 : 500, strerror(errno)); else reply_ok(r->fd, "deleted");
	} else reply_err(r->fd, 404, "unknown file operation");
}

/* ------------------------------------------------------------- screenshot */
static void put32(uint8_t *p, uint32_t v) { p[0] = v >> 24; p[1] = v >> 16; p[2] = v >> 8; p[3] = v; }
/* RGB rows with a PNG filter byte in front of each. From the X server when Xorg draws the screen
 * (graphics-card display path), otherwise straight from the framebuffer. */
static uint8_t *grab_x(int *pw, int *ph, size_t *pn)
{
	FILE *p = popen("DISPLAY=:0 rudolf-display --shot 2>/dev/null", "r");
	if (!p) return NULL;
	int w = 0, h = 0, mx = 0;
	if (fscanf(p, "P6 %d %d %d", &w, &h, &mx) != 3 || w <= 0 || h <= 0 || w > 16384 || h > 16384) { pclose(p); return NULL; }
	fgetc(p);
	size_t n = (size_t)(w * 3 + 1) * h;
	uint8_t *raw = malloc(n);
	for (int y = 0; y < h; y++) { uint8_t *o = raw + (size_t)y * (w * 3 + 1); *o = 0; if (fread(o + 1, 3, w, p) != (size_t)w) { free(raw); pclose(p); return NULL; } }
	pclose(p);
	*pw = w; *ph = h; *pn = n; return raw;
}
static uint8_t *grab_fb(int *pw, int *ph, size_t *pn, const char **err)
{
	int f = open("/dev/fb0", O_RDONLY);
	struct fb_var_screeninfo v; struct fb_fix_screeninfo fx;
	if (f < 0 || ioctl(f, FBIOGET_VSCREENINFO, &v) || ioctl(f, FBIOGET_FSCREENINFO, &fx) || v.bits_per_pixel != 32) { if (f >= 0) close(f); *err = "no 32-bit framebuffer"; return NULL; }
	size_t len = (size_t)fx.line_length * v.yres;
	uint8_t *fb = mmap(NULL, len, PROT_READ, MAP_SHARED, f, 0);
	if (fb == MAP_FAILED) { close(f); *err = "mmap failed"; return NULL; }
	int w = v.xres, h = v.yres, ro = v.red.offset;
	size_t rawn = (size_t)(w * 3 + 1) * h;
	uint8_t *raw = malloc(rawn);
	for (int y = 0; y < h; y++) {
		uint8_t *o = raw + (size_t)y * (w * 3 + 1);
		uint32_t *s = (uint32_t *)(fb + (size_t)y * fx.line_length);
		*o++ = 0;
		for (int x = 0; x < w; x++) {
			uint32_t c = s[x];
			if (ro == 0) c = (c & 0xFF00) | (c >> 16 & 0xFF) | (c & 0xFF) << 16;
			*o++ = c >> 16; *o++ = c >> 8; *o++ = c;
		}
	}
	munmap(fb, len); close(f);
	*pw = w; *ph = h; *pn = rawn; return raw;
}
static void api_screenshot(struct req *r)
{
	int w = 0, h = 0; size_t rawn = 0; const char *err = "screenshot failed";
	char *mode = slurp(RUN "/display-mode", NULL);
	uint8_t *raw = mode && !strncmp(mode, "gpu", 3) ? grab_x(&w, &h, &rawn) : NULL;
	free(mode);
	if (!raw) raw = grab_fb(&w, &h, &rawn, &err);
	if (!raw) { reply_err(r->fd, 500, err); return; }
	uLongf zn = compressBound(rawn);
	uint8_t *z = malloc(zn);
	compress2(z, &zn, raw, rawn, 6);
	free(raw);
	size_t pn = 8 + 25 + 12 + zn + 12;
	uint8_t *png = malloc(pn), *p = png;
	memcpy(p, "\x89PNG\r\n\x1a\n", 8); p += 8;
	put32(p, 13); memcpy(p + 4, "IHDR", 4); put32(p + 8, w); put32(p + 12, h); p[16] = 8; p[17] = 2; p[18] = 0; p[19] = 0; p[20] = 0;
	put32(p + 21, crc32(0, p + 4, 17)); p += 25;
	put32(p, zn); memcpy(p + 4, "IDAT", 4); memcpy(p + 8, z, zn); put32(p + 8 + zn, crc32(0, p + 4, zn + 4)); p += 12 + zn;
	put32(p, 0); memcpy(p + 4, "IEND", 4); put32(p + 8, crc32(0, p + 4, 4)); p += 12;
	reply(r->fd, 200, "image/png", png, p - png, NULL);
	free(z); free(png);
}

/* ------------------------------------------------------------- background jobs (install, wifi)
 * Connections are served by forked processes, so job state lives in files. */
static int job_running(void) { return !access(RUN "/job.name", F_OK) && access(RUN "/job.status", F_OK); }
/* 1.2.7: sha=<64 hex> (from the image's .sha256, which the page reads) for an image still in parts: passed to
   joinparts.sh through the environment. Anything else is ignored. */
static const char *img_sha_env(struct req *r)
{
	static char env[100]; env[0] = 0; char *h = qparam(r->query, "sha");
	if (h && strlen(h) == 64) { int ok = 1; for (const char *c = h; *c; c++) if (!isxdigit((unsigned char)*c)) ok = 0; if (ok) { snprintf(env, sizeof env, "RUDOLF_IMG_SHA=%s ", h); for (char *c = env; *c; c++) *c = tolower((unsigned char)*c); memcpy(env, "RUDOLF_IMG_SHA", 14); } }
	return env;
}
/* 1.6.1: the same, as the drives helper's argument (--sha=HEX), or NULL */
static const char *img_sha_arg(struct req *r)
{
	static char a[80]; const char *e = img_sha_env(r); if (!*e) return NULL;
	snprintf(a, sizeof a, "--sha=%.64s", e + 15); return a;
}
static void start_job(const char *name, const char *cmd)
{
	unlink(RUN "/job.status"); unlink(RUN "/job.log");
	write_str(RUN "/job.name", name);
	/* 1.3.0: the kernel's last crash line now, so a crash during this job can be told apart from older ones */
	root_kmark();   /* (1.6.1 Part 11: the kernel's messages from the logs helper; rudolfd-rootother.inc) */
	FILE *f = fopen(RUN "/job.sh", "w");
	if (!f) return;
	fprintf(f, "%s > " RUN "/job.log 2>&1\necho $? > " RUN "/job.status\n", cmd);
	fclose(f);
	run("setsid sh " RUN "/job.sh </dev/null >/dev/null 2>&1 &");
}
/* 1.6.4 (Part 11, item 5, step 2): a job that is an account's program (start_job's `su ACCOUNT -c '...'`), through rudolf-launchd,
   outside rudolfd's filters and with no shell: the same files (job.name, job.log, job.status: lxJobWait's status and crashed
   read them as before), written by a child of rudolfd's of its own that waits for the program (the launcher tells it the exit
   status; rudolfd is not the program's parent) and holds only the launcher's descriptor and the log. argv's first is an
   absolute path; extra: NAME=VALUE entries after rudolfd's environment. */
static void start_job_as(const char *name, unsigned uid, const char *const argv[], const char *const extra[])
{
	unlink(RUN "/job.status"); unlink(RUN "/job.log");
	write_str(RUN "/job.name", name);
	root_kmark();
	pid_t w = fork();
	if (w < 0) { write_str(RUN "/job.status", "253\n"); return; }
	if (w) return;   /* (the watcher is not waited for: it is reaped as the request's other children are) */
	setsid(); signal(SIGCHLD, SIG_DFL);
	if (root_fd >= 0) { close(root_fd); root_fd = -1; }
	for (int f = 3; f < 1024; f++) if (f != ld_fd) close(f);
	int lg = open(RUN "/job.log", O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644), in = ld_nul(0), st = RR_NOSTART;
	if (lg >= 0 && in >= 0) {
		ld_env e; ld_env_build(&e, NULL);
		for (int i = 0; extra && extra[i]; i++) ld_env_set(&e, extra[i]);
		ld_proc p; char why[300];
		if (!ld_start(uid, name, argv, (const char *const *)e.v, "/", in, lg, lg, &p, why, sizeof why)) st = ld_reap(&p, -1, 0);
		else dprintf(lg, "It could not be started: %s\n", why);
		ld_env_free(&e);
	}
	char b[16]; snprintf(b, sizeof b, "%d\n", st); write_str(RUN "/job.status", b);
	_exit(0);
}
/* 1.6.3 (Part 7, step 2): the update address's own children. The port has no token, so every local process can send it
   bytes, and the process that reads them must hold nothing: after accept, the child closes every descriptor the daemon has
   but the connection and drops to an unprivileged user (the three files it serves are world-readable), and no more than
   EXT_KIDS_MAX are alive at once, so a local program cannot make the daemon fork without limit. A fault in that reading is
   then a fault of an unprivileged process holding one socket. (Host test: iso/qt/host/crxaddr63_t.sh.) */
#define EXT_KIDS_MAX 8
static pid_t ext_kids[EXT_KIDS_MAX];
static int ext_kids_live(void) { int n = 0; for (int i = 0; i < EXT_KIDS_MAX; i++) if (ext_kids[i] > 0) n++; return n; }
static void ext_kids_add(pid_t p) { for (int i = 0; i < EXT_KIDS_MAX; i++) if (!ext_kids[i]) { ext_kids[i] = p; return; } }
static void ext_kids_gone(pid_t p) { for (int i = 0; i < EXT_KIDS_MAX; i++) if (ext_kids[i] == p) ext_kids[i] = 0; }
static void ext_drop(int keep)
{
	for (int fd = 3; fd < 1024; fd++) if (fd != keep) close(fd);
	struct passwd *nw = getpwnam("nobody");
	uid_t u = nw ? nw->pw_uid : 65534; gid_t g = nw ? nw->pw_gid : 65534;
	ld_privfds_close();   /* (1.6.4 Part 11, item 5: the child cannot ask rudolf-launchd or rudolf-rootd) */
	if (setgroups(0, NULL) || setgid(g) || setuid(u)) _exit(126);   /* cannot drop: serve nothing at all */
}
static void reap(void) { pid_t p; while ((p = waitpid(-1, NULL, WNOHANG)) > 0) ext_kids_gone(p); }
/* 1.4.4: the clock from the internet by itself (BusyBox ntpd, which needs no certificates: a clock that went back to
   2016 breaks every HTTPS connection), then into the hardware clock. Result in RUN/time-sync: "ok EPOCH" or
   "fail EPOCH". */
#define TIME_SYNC_CMD "if ntpd -n -q -p pool.ntp.org >/dev/null 2>&1 || ntpd -n -q -p time.google.com >/dev/null 2>&1; then hwclock -w -u >/dev/null 2>&1; echo \"ok $(date +%s)\" > " RUN "/time-sync; else echo \"fail $(date +%s)\" > " RUN "/time-sync; exit 1; fi"
static int default_route(void)
{
	FILE *f = fopen("/proc/net/route", "r"); char l[256], ifn[32]; unsigned long dst; int r = 0;
	if (!f) return 0;
	while (fgets(l, sizeof l, f)) if (sscanf(l, "%31s %lx", ifn, &dst) == 2 && dst == 0 && strcmp(ifn, "lo")) r = 1;
	fclose(f); return r;
}
static int dadmin_right(struct req *r, char **who, const char *where);   /* (rudolfd-desktop.inc) */
static int boot_windows(void);   /* (1.6.5: Windows on this computer? The hardware clock is then kept as it reads it: rudolf-power.c rtc_put) */
/* at start once the network is up (again every minute until a server answers), when the network comes up again
   (Wi-Fi joined, a cable plugged in), and every 12 hours; in a child, so nothing waits for it */
/* (1.6.1 Part 11) the clock from the internet: by the power helper, or as before */
static int time_sync(void)
{
	const char *av[] = { "power", "clock-sync", boot_windows() ? "windows" : NULL, NULL }; int st = root_have("power") ? root_power(av, NULL, 0) : -2;
	return st == -2 ? run(TIME_SYNC_CMD) : st;
}
static void time_tick(void)
{
	static time_t last_try, last_ok, last_check; static int had_route, ok_since_up;
	time_t t = time(NULL);
	if (t - last_check < 5 && t >= last_check) return;
	last_check = t;
	int r = default_route();
	if (r && !had_route) ok_since_up = 0;   /* the network came up: set the clock again */
	had_route = r;
	if (!r) return;
	char *ts = slurp(RUN "/time-sync", NULL); if (ts) { if (!strncmp(ts, "ok ", 3) && atoll(ts + 3) > last_ok) { last_ok = atoll(ts + 3); ok_since_up = 1; } free(ts); }
	int due = !ok_since_up ? (t - last_try >= 60 || t < last_try) : (t - last_ok >= 12 * 3600);
	if (!due) return;
	last_try = t;
	pid_t p = fork();
	if (p == 0) { setsid(); _exit(time_sync() ? 1 : 0); }
}
/* 1.6.3 (docs/plan-1.6.3.md Part 3): where a crash was, from the kernel's own line ("rudolf-settings[9979]: segfault at 0
 * ip ... in libc.so.6[7f3c1a200000+1a0000]"): the library and the offset inside it, "libc.so.6+7f3c1a200000+1a0000".
 * Only that: never the memory's contents, a program's arguments or a register dump. b: the line after its "[name]:". */
static void crash_where(const char *b, char *o, size_t n)
{
	o[0] = 0;
	const char *in = strstr(b, " in "); if (!in) return;
	in += 4; size_t w = strcspn(in, "[ "); const char *off = in[w] == '[' ? in + w + 1 : NULL;
	snprintf(o, n, "%.*s%s%.*s", (int)w, in, off ? "+" : "", off ? (int)strcspn(off, ",]") : 0, off ? off : "");
}
/* 1.3.0: crashes of Rudolf OS's own programs, from the kernel's log ("rudolf-apps[9979]: segfault at 0 ip ... in
 * libc.so.6[18badd,...]"): program, seconds after start-up, and where (library + offset). after: only lines that come
 * after this one (the last crash line when a job started). Other programs' crashes are not reported. */
static int crash_list(str *s, const char *after, int max)
{
	char *l = root_dmesg(0, KMARK_GREP " | tail -200", "dmesg 2>/dev/null | grep -E ': segfault at |: general protection|traps: ' | tail -200");   /* (1.6.1 Part 11) */
	int n = 0, past = !after || !*after;
	for (char *line = l ? strtok(l, "\n") : NULL; line; line = strtok(NULL, "\n")) {
		if (!past) { if (!strcmp(line, after)) past = 1; continue; }
		double t = 0; char prog[64] = ""; const char *b = strchr(line, ']'); if (line[0] == '[') sscanf(line + 1, "%lf", &t);
		if (!b) continue; b++; while (*b == ' ') b++;
		if (!strncmp(b, "traps: ", 7)) b += 7;
		size_t k = strcspn(b, "["); if (k == 0 || k >= sizeof prog) continue; snprintf(prog, sizeof prog, "%.*s", (int)k, b);
		if (strncmp(prog, "rudolf", 6) && strcmp(prog, "rpk") && strcmp(prog, "cdp-eval")) continue;
		char where[160] = ""; crash_where(b, where, sizeof where);
		const char *kind = strstr(b, "segfault") ? "segmentation fault" : strstr(b, "general protection") ? "general protection fault" : "trap";
		if (n < max) { sadd(s, "%s{\"program\":", n ? "," : ""); sjson(s, prog); sadd(s, ",\"at\":%.0f,\"kind\":", t); sjson(s, kind); sadd(s, ",\"where\":"); sjson(s, where); sadd(s, "}"); }
		n++;
	}
	free(l); return n;
}
static void api_job(struct req *r)
{
	str s = {0};
	char *log = slurp(RUN "/job.log", NULL), *name = slurp(RUN "/job.name", NULL);
	long long st = read_ll(RUN "/job.status", -1);
	sadd(&s, "{\"ok\":true,\"name\":"); sjson(&s, name ? name : "");
	sadd(&s, ",\"running\":%s,\"status\":%lld,\"log\":", job_running() ? "true" : "false", st);
	if (log && strlen(log) > 8000) sjson(&s, log + strlen(log) - 8000); else sjson(&s, log ? log : "");
	/* 1.3.0: a job ended by a signal (shell status 128+n), or a crash of one of Rudolf OS's programs during it: the
	   page says so instead of guessing (the App Store asked "Is this computer connected to the internet?") */
	if (st > 128 || (log && (strstr(log, "Segmentation fault") || strstr(log, "Aborted") || strstr(log, "Illegal instruction")))) {
		char *mk = slurp(RUN "/job.kmark", NULL); if (mk) trim(mk);
		sadd(&s, ",\"crashed\":true,\"crashes\":["); crash_list(&s, mk ? mk : "", 3); sadd(&s, "]"); free(mk);
	}
	sadd(&s, "}");
	free(log); free(name);
	reply_json(r->fd, &s);
}

/* ------------------------------------------------------------- Wi-Fi (wifi.sh drives wpa_supplicant)
 * Names and passwords go to wifi.sh through a root-only file, never through a shell command line. */
static void api_wifi(struct req *r, const char *what)
{
	char *i = qparam(r->query, "if");
	if (i && *i && !safe_word(i, 16)) { reply_err(r->fd, 400, "bad interface"); return; }
	const char *ifn = i && *i ? i : "\"\"";
	char cmd[300];
	/* 1.5.9: the radios of the network in use, and one turned off or on for this computer */
	if (!strcmp(what, "radio")) {
		char *b = qparam(r->query, "bssid"), *on = qparam(r->query, "on");
		int okb = b && strlen(b) == 17; for (int k = 0; okb && k < 17; k++) okb = (k % 3 == 2) ? b[k] == ':' : isxdigit((unsigned char)b[k]);
		if (!okb || !on || (strcmp(on, "on") && strcmp(on, "off"))) { reply_err(r->fd, 400, "bad radio"); return; }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh radio %s %s %s 2>&1", ifn, b, on);
		const char *av[] = { "network", "wifi", "radio", i && *i ? i : "", b, on, NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11: rudolfd-rootnet.inc) */
		if (!o) o = run_out(cmd);
		trim(o);
		if (o && !strncmp(o, "Radio ", 6)) reply_ok(r->fd, o); else reply_err(r->fd, 400, o && *o ? o : "could not change the radio");
		free(o); return;
	}
	/* 1.5.9: this computer's own Wi-Fi radios (its adapter's bands), one turned off or on. An administrator's setting:
	   the desktop asks for an administrator's password first, every time (Settings › Network › Wi-Fi) */
	if (!strcmp(what, "band")) {
		char *b = qparam(r->query, "band"), *on = qparam(r->query, "on");
		if (!b || (strcmp(b, "2.4") && strcmp(b, "5") && strcmp(b, "6")) || !on || (strcmp(on, "on") && strcmp(on, "off"))) { reply_err(r->fd, 400, "bad band"); return; }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh band %s %s %s 2>&1", ifn, b, on);
		const char *av[] = { "network", "wifi", "band", i && *i ? i : "", b, on, NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		trim(o);
		if (o && !strncmp(o, "This computer's ", 16) && strstr(o, " turned ")) reply_ok(r->fd, o); else reply_err(r->fd, 400, o && *o ? o : "could not change the radio");
		free(o); return;
	}
	if (!strcmp(what, "status") || !strcmp(what, "scan") || !strcmp(what, "disconnect") || !strcmp(what, "reconnect") || !strcmp(what, "radios") || !strcmp(what, "bands")) {
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh %s %s 2>&1", what, ifn);
		const char *av[] = { "network", "wifi", what, i && *i ? i : "", NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		str s = {0}; sadd(&s, "{\"ok\":true,\"raw\":"); sjson(&s, o ? o : ""); sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "country")) {
		char *c = qparam(r->query, "cc");
		if (!c || strlen(c) != 2 || !isupper((unsigned char)c[0]) || !isupper((unsigned char)c[1])) { if (!c || strcmp(c, "00")) { reply_err(r->fd, 400, "bad country"); return; } }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh country %s %s 2>&1", ifn, c);
		const char *av[] = { "network", "wifi", "country", i && *i ? i : "", c, NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		trim(o); reply_ok(r->fd, o); free(o); return;
	}
	/* 1.5.3: the Wi-Fi adapter to use from now on (a USB dongle next to the built-in one) */
	if (!strcmp(what, "adapter")) {
		if (!i || !*i) { reply_err(r->fd, 400, "which adapter?"); return; }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh adapter %s 2>&1", i);
		const char *av[] = { "network", "wifi", "adapter", i, NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		trim(o);
		if (o && !strncmp(o, "Using ", 6)) reply_ok(r->fd, o); else reply_err(r->fd, 400, o && *o ? o : "could not change the adapter");
		free(o); return;
	}
	if (!strcmp(what, "connect") || !strcmp(what, "forget")) {
		if (!r->body || !r->blen || r->blen > 600) { reply_err(r->fd, 400, "bad request"); return; }
		const char *f = !strcmp(what, "connect") ? RUN "/wifi.req" : RUN "/wifi-forget.req";
		/* (1.6.1 Part 11: the request on the network helper's standard input, never in a file of rudolfd's) */
		if (root_have("network")) {
			snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh %s %s %s", what, ifn, f);
			const char *av[] = { "network", "wifi", what, i && *i ? i : "", NULL };
			if (!strcmp(what, "connect")) { if (job_running()) { reply_err(r->fd, 409, "busy, try again in a moment"); return; } root_net_job("wifi", av, r->body, r->blen, f, cmd); reply_ok(r->fd, "connecting"); return; }
			int st; char *o = root_net_out(av, r->body, r->blen, 1, &st);
			if (st != -2) { trim(o); reply_ok(r->fd, o); free(o); return; }
			free(o);
		}
		unlink(f);
		int fd = open(f, O_WRONLY | O_CREAT | O_EXCL, 0600);
		if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen) { if (fd >= 0) close(fd); reply_err(r->fd, 500, "could not write the request"); return; }
		close(fd);
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/wifi.sh %s %s %s", what, ifn, f);
		if (!strcmp(what, "connect")) { if (job_running()) { reply_err(r->fd, 409, "busy, try again in a moment"); unlink(f); return; } start_job("wifi", cmd); reply_ok(r->fd, "connecting"); return; }
		strncat(cmd, " 2>&1", sizeof cmd - strlen(cmd) - 1);
		char *o = run_out(cmd); trim(o); reply_ok(r->fd, o); free(o); return;
	}
	reply_err(r->fd, 404, "unknown Wi-Fi action");
}

/* ------------------------------------------------------------- Linux apps from Flathub
 * Any verified Flathub app (or any Flathub app, when an admin allows unverified ones) can be installed
 * system-wide into /var/lib/flatpak on RUDOLFDATA. rudolf-apps reads the catalogue Flatpak downloads and
 * the launchers installed apps export; rudolf-display manages their windows (its list: /run/rudolf/display/windows). */
#ifndef FLATHUB_REPO
#define FLATHUB_REPO "https://dl.flathub.org/repo/flathub.flatpakrepo"
#endif
#define CATALOG "/var/lib/flatpak/rudolf-catalog.json"
#define APPSTREAM_GZ "/var/lib/flatpak/appstream/flathub/" FP_ARCH "/active/appstream.xml.gz"
#define APPSCONF PERSIST "/os/apps.conf"
static int app_id_ok(const char *id)
{
	if (!id || strlen(id) < 3 || strlen(id) > 200 || !strchr(id, '.') || id[0] == '.' || id[0] == '-') return 0;
	for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("._-", *c)) return 0;
	return 1;
}
static int apps_setting(const char *key)
{
	char *t = slurp(APPSCONF, NULL); int v = 0; char k[40]; snprintf(k, sizeof k, "%s=1", key);
	if (t) { v = strstr(t, k) != NULL; free(t); } return v;
}
/* verified on Flathub, according to the catalogue */
static int app_verified(const char *id)
{
	char *c = slurp(CATALOG, NULL); if (!c) return 0;
	char pat[260]; snprintf(pat, sizeof pat, "{\"id\":\"%s\",", id);
	char *a = strstr(c, pat), *e = a ? strchr(a, '}') : NULL; int v = 0;
	if (a && e) { *e = 0; v = strstr(a, "\"verified\":true") != NULL; }
	free(c); return v;
}
static void catalog_fresh(void)
{
	struct stat a, c;
	if (stat(APPSTREAM_GZ, &a)) return;
	if (!stat(CATALOG, &c) && c.st_mtime >= a.st_mtime) return;
	run("/usr/bin/rudolf-apps catalog " CATALOG " >/dev/null 2>&1");
}
/* 1.2.5: a Flatpak download that stops (Wi-Fi drops, the router restarts) is tried again up to three times;
 * Flatpak keeps the objects it already fetched, so each try continues where the last one stopped */
#define FP_INSTALL "n=0; until flatpak install --system -y --noninteractive flathub %s; do n=$((n+1)); [ $n -lt 3 ] || exit 1; " \
	"echo \"The download stopped. Trying again in 10 seconds; what was already downloaded is kept...\"; sleep 10; done; echo Done."
/* (1.6.1 Part 11) as reply_cmd_json, for an output already had (rudolfd-rootdev.inc's root_dev_out); frees it */
static void reply_out_json(struct req *r, char *o, const char *fail)
{
	if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, fail); return; }
	reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o);
}
static void reply_cmd_json(struct req *r, const char *cmd, const char *fail)
{
	char *o = run_out(cmd);
	if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, fail); return; }
	reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o);
}
/* 1.5.6: the Linux apps are in the encrypted folder (Encrypt my data: /persist/flatpak is a link into it) and it is
   not open yet: /var/lib/flatpak is not mounted until sign-in. Their list was then empty, and the desktop, asking at
   start-up, kept that (and saved it): on the Vivobook Discord and Steam were gone from the desktop and the Start menu,
   and their icons were the penguin. Now the list and the icons say "locked", and the desktop asks again later. */
static int apps_locked(void)
{
	struct stat l, a, b;
	if (lstat(PERSIST "/flatpak", &l) || !S_ISLNK(l.st_mode)) return 0;
	if (stat("/var/lib/flatpak", &a) || stat("/var/lib", &b)) return 1;
	return a.st_dev == b.st_dev;   /* not a mount point: the folder is not open */
}
/* 1.6.2 (docs/plan-1.6.2.md Part 29): apps/show?win=HEX&x=&y=&w=&h=: the shown window's place, the inside of Rudolf's frame
   the desktop page draws for it (in the X screen's pixels): "win HEX X Y W H" for rudolf-display. Only numbers, each in
   range; anything else leaves "win HEX" alone (the window's last place, or fitted as before). */
static void apps_show_place(const char *query, unsigned long x, char *b, size_t n)
{
	const char *k[4] = {"x", "y", "w", "h"}; long v[4];
	for (int i = 0; i < 4; i++) {
		const char *q = qparam(query, k[i]); char *e;
		if (!q || !*q || strlen(q) > 6) return;
		v[i] = strtol(q, &e, 10); if (*e || v[i] < (i < 2 ? -16384 : 40) || v[i] > 16384) return;
	}
	const char *mx = qparam(query, "max");   /* (Part 29's left part: the frame maximized, for the app's own maximize button) */
	snprintf(b, n, "win %lx %ld %ld %ld %ld%s\n", x, v[0], v[1], v[2], v[3], mx && !strcmp(mx, "1") ? " max" : "");
}
/* 1.6.2 (docs/plan-1.6.2.md Part 29, its left part): what apps asked with their own bar and buttons on Chromium, from
   rudolf-display's wmask ("N at HEX X Y W H END", "N max HEX 0|1|2", "N min HEX"), each line checked: numbers only,
   in range; anything else is left out */
static void apps_asks(str *s)
{
	char *a = disp_slurp("wmask"); int n = 0; sadd(s, ",\"asks\":[");
	for (char *sv, *l = a ? strtok_r(a, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
		long long q; char k[4]; unsigned long w; int v[5], c = 0, used = 0;
		if (strlen(l) > 100 || strspn(l, "0123456789abcdefmaxtin -") != strlen(l)) continue;
		if (sscanf(l, "%lld %3s %lx%n", &q, k, &w, &used) != 3 || q <= 0 || !w) continue;
		const char *r = l + used;
		if (!strcmp(k, "at")) { if (sscanf(r, " %d %d %d %d %d%n", &v[0], &v[1], &v[2], &v[3], &v[4], &c) != 5 || r[c] || v[2] < 40 || v[3] < 40 || v[2] > 16384 || v[3] > 16384 || v[0] < -16384 || v[0] > 16384 || v[1] < -16384 || v[1] > 16384 || (v[4] != 0 && v[4] != 1)) continue;
			sadd(s, "%s{\"n\":%lld,\"k\":\"at\",\"win\":\"%lx\",\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"end\":%s}", n++ ? "," : "", q, w, v[0], v[1], v[2], v[3], v[4] ? "true" : "false"); }
		else if (!strcmp(k, "max")) { if (sscanf(r, " %d%n", &v[0], &c) != 1 || r[c] || v[0] < 0 || v[0] > 2) continue;
			sadd(s, "%s{\"n\":%lld,\"k\":\"max\",\"win\":\"%lx\",\"act\":%d}", n++ ? "," : "", q, w, v[0]); }
		else if (!strcmp(k, "min")) { if (*r) continue; sadd(s, "%s{\"n\":%lld,\"k\":\"min\",\"win\":\"%lx\"}", n++ ? "," : "", q, w); }
	}
	sadd(s, "]"); free(a);
}

static void api_apps(struct req *r, const char *what)
{
	char cmd[2400];
	int fp = !access("/usr/bin/flatpak", X_OK), persist = !access(RUN "/persistent", F_OK);
	/* 1.5.7 (plan stage 7): the apps that run, also with no window open (Flatpak apps, Windows programs in Wine, Linux
	   programs in Debian), and ending one: rudolf-memguard knows them (--apps, --end ID), as it does when memory runs out */
	if (!strcmp(what, "running") || !strcmp(what, "end")) {
		if (!strcmp(what, "end")) {
			const char *id = qparam(r->query, "id");
			if (strcmp(r->method, "POST")) { reply_err(r->fd, 400, "use POST"); return; }
			if (!id || !*id || strlen(id) > 200) { reply_err(r->fd, 400, "which app?"); return; }
			for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("._:-", *c)) { reply_err(r->fd, 400, "which app?"); return; }
			const char *fq = qparam(r->query, "force");   /* (1.5.7: Force quit) */
			snprintf(cmd, sizeof cmd, "/usr/bin/rudolf-memguard --end '%s'%s 2>/dev/null", id, fq && *fq == '1' ? " --force" : "");
		} else snprintf(cmd, sizeof cmd, "/usr/bin/rudolf-memguard --apps 2>/dev/null");
		char *o = run_out(cmd);
		if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "the list of apps could not be made"); return; }
		if (!strncmp(o, "{\"ok\":false", 11)) { char *e = strstr(o, "\"error\":\""); char m[200] = "that app is not running any more";
			if (e) { e += 9; size_t l = strcspn(e, "\""); if (l < sizeof m) { memcpy(m, e, l); m[l] = 0; } } free(o); reply_err(r->fd, 404, m); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	if (!strcmp(what, "status")) {
		struct statvfs v; long long freeb = statvfs("/var/lib/flatpak", &v) ? 0 : (long long)v.f_bavail * v.f_frsize;
		struct stat st; long long age = stat(APPSTREAM_GZ, &st) ? -1 : (long long)(time(NULL) - st.st_mtime);
		str s = {0}; sadd(&s, "{\"ok\":true,\"flatpak\":%s,\"persistent\":%s,\"free\":%lld,\"catalogAge\":%lld,\"auto\":%s,\"unverified\":%s}",
			fp ? "true" : "false", persist ? "true" : "false", freeb, age, apps_setting("auto") || access(APPSCONF, F_OK) ? "true" : "false", apps_setting("unverified") ? "true" : "false");
		reply_json(r->fd, &s); return;
	}
	if (!fp) { reply_err(r->fd, 404, "this Rudolf OS cannot run Linux apps"); return; }
	if (!strcmp(what, "catalog")) {
		catalog_fresh();
		if (access(CATALOG, R_OK)) { reply_err(r->fd, 404, "the app catalogue has not been downloaded yet"); return; }
		serve_file(r, CATALOG); return;
	}
	if ((!strcmp(what, "installed") || !strcmp(what, "icon") || !strcmp(what, "where")) && apps_locked()) { reply_err(r->fd, 423, "the apps are in the encrypted folder, which opens at sign-in"); return; }
	/* 1.5.6: where an app is kept, how much it takes on the disk (an app's Properties) */
	if (!strcmp(what, "where")) { const char *id = qparam(r->query, "id"); if (!id || !app_id_ok(id)) { reply_err(r->fd, 400, "bad app"); return; }
		char c[400]; snprintf(c, sizeof c, "/usr/lib/rudolf/appwhere flatpak '%s' 2>/dev/null", id); reply_cmd_json(r, c, "could not find the app"); return; }
	if (!strcmp(what, "installed")) { reply_cmd_json(r, "/usr/bin/rudolf-apps installed 2>/dev/null", "could not list the installed apps"); return; }
	if (!strcmp(what, "windows")) {
		char *w = disp_slurp("windows"); str s = {0}; sadd(&s, "{\"ok\":true,\"windows\":["); int n = 0;
		char *m = wm_now(); unsigned long shown = 0; if (m && !strncmp(m, "win ", 4)) shown = strtoul(m + 4, NULL, 16);
		for (char *sv, *l = w ? strtok_r(w, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
			/* 1.5.4: "ID web class instance fullscreen title"; strtok_r skips empty fields, so the line is cut by hand */
			char *f[6] = {0}; int k = 0; for (char *t = l; t && k < 6; k++) { f[k] = t; char *tab = k < 5 ? strchr(t, '\t') : NULL; if (tab) *tab = 0; t = tab ? tab + 1 : NULL; }
			if (k < 5) continue;
			/* (1.6.4 Part 10: the fifth field is 1 full screen, 2 a bar of its own: ownbar, the ⋮ on Rudolf's title bar) */
			int fl = atoi(f[4]) & 3;
			sadd(&s, "%s{\"win\":", n++ ? "," : ""); sjson(&s, f[0]); sadd(&s, ",\"web\":%s,\"shown\":%s,\"fullscreen\":%s,\"ownbar\":%s,\"class\":", !strcmp(f[1], "1") ? "true" : "false", strtoul(f[0], NULL, 16) == shown ? "true" : "false", fl & 1 ? "true" : "false", fl & 2 ? "true" : "false");
			sjson(&s, f[2]); sadd(&s, ",\"instance\":"); sjson(&s, f[3]); sadd(&s, ",\"title\":"); sjson(&s, k > 5 ? f[5] : ""); sadd(&s, "}");
		}
		sadd(&s, "],\"mode\":"); if (m) m[strcspn(m, "\n")] = 0; sjson(&s, m ? m : "desktop"); apps_asks(&s); sadd(&s, "}");
		free(w); free(m); reply_json(r->fd, &s); return;
	}
	/* 1.5.6: and "kill": ends the program behind the window (the installation wizard's "Stop the installer") */
	if (!strcmp(what, "show") || !strcmp(what, "close") || !strcmp(what, "kill")) {
		const char *wq = qparam(r->query, "win"); char *e; unsigned long x = wq ? strtoul(wq, &e, 16) : 0;
		if (!x || *e) { reply_err(r->fd, 400, "bad window"); return; }
		char b[64]; snprintf(b, sizeof b, "%s %lx\n", !strcmp(what, "show") ? "win" : what, x);
		if (!strcmp(what, "show")) apps_show_place(r->query, x, b, sizeof b);   /* (1.6.2 Part 29: and where, Rudolf's frame's inside) */
		wm_file(!strcmp(what, "show") ? RUN "/wm-ask" : RUN "/wmcmd", b); reply_ok(r->fd, "ok"); return;
	}
	if (!strcmp(what, "desktop")) { wm_put("desktop"); reply_ok(r->fd, "ok"); return; }
	if (!strcmp(what, "settings")) {
		if (!persist) { reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
		const char *a = qparam(r->query, "auto"); int au = a ? !strcmp(a, "1") : apps_setting("auto") || access(APPSCONF, F_OK);
		const char *u = qparam(r->query, "unverified"); int un = u ? !strcmp(u, "1") : apps_setting("unverified");
		char b[64]; snprintf(b, sizeof b, "auto=%d\nunverified=%d\n", au, un); write_str(APPSCONF, b); reply_ok(r->fd, "saved"); return;
	}
	const char *idq = qparam(r->query, "id"); char id[220] = ""; if (idq) snprintf(id, sizeof id, "%s", idq);
	if (!strcmp(what, "icon")) {
		/* an installed app's launcher icon, else the catalogue's cached icon */
		const char *ic = qparam(r->query, "icon"); char icon[220]; snprintf(icon, sizeof icon, "%s", ic && app_id_ok(ic) ? ic : id);
		if (!app_id_ok(icon) && !app_id_ok(id)) { reply_err(r->fd, 400, "bad app"); return; }
		static const char *const SZ[] = {"128x128", "256x256", "scalable", "96x96", "64x64", "512x512", "48x48", NULL};
		char f[600];
		for (int i = 0; SZ[i]; i++) for (int k = 0; k < 2; k++) {
			snprintf(f, sizeof f, "/var/lib/flatpak/exports/share/icons/hicolor/%s/apps/%s.%s", SZ[i], icon, k ? "svg" : "png");
			if (!access(f, R_OK)) { serve_file(r, f); return; }
		}
		if (app_id_ok(id)) for (int i = 0; i < 2; i++) {
			snprintf(f, sizeof f, "/var/lib/flatpak/appstream/flathub/" FP_ARCH "/active/icons/%s/%s.png", i ? "64x64" : "128x128", id);
			if (!access(f, R_OK)) { serve_file(r, f); return; }
		}
		reply_err(r->fd, 404, "no icon"); return;
	}
	if (!strcmp(what, "refresh")) {
		if (!persist) { reply_err(r->fd, 409, "Linux apps need Rudolf OS installed (or a RUDOLFDATA partition)"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		start_job("catalog", "sh -c 'set -e; echo \"Adding the Flathub app source...\"; flatpak remotes --system --columns=name | grep -qx flathub || flatpak remote-add --system flathub " FLATHUB_REPO "; "
			"echo \"Downloading the app catalogue...\"; flatpak update --system --appstream flathub; /usr/bin/rudolf-apps catalog " CATALOG "'");
		reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "update")) {
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		/* 1.5.4: and what installed apps need beyond their own download (Steam's 32-bit graphics drivers: appextra) */
		/* 1.6.2 Part 25b: and Rudolf's own override for their progress on their taskbar buttons (appprogress: apps installed before) */
		start_job("apps-update", "sh -c 'flatpak update --system -y --noninteractive && flatpak uninstall --system -y --noninteractive --unused; /usr/lib/rudolf/appprogress --all; /usr/lib/rudolf/appextra --all; echo Done.'");
		reply_ok(r->fd, "started"); return;
	}
	if (!app_id_ok(id)) { reply_err(r->fd, 400, "bad app"); return; }
	if (!strcmp(what, "info")) { snprintf(cmd, sizeof cmd, "/usr/bin/rudolf-apps info %s --remote 2>/dev/null", id); reply_cmd_json(r, cmd, "no details for this app"); return; }
	if (!strcmp(what, "size")) { snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/appsize.sh %s 2>/dev/null", id); reply_cmd_json(r, cmd, "the download size is not known"); return; }
	if (!strcmp(what, "install") || !strcmp(what, "uninstall")) {
		if (!persist) { reply_err(r->fd, 409, "Linux apps need Rudolf OS installed (or a RUDOLFDATA partition)"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		if (!strcmp(what, "install")) {
			if (!app_verified(id) && !apps_setting("unverified") && strcmp(id, "org.vinegarhq.Sober")) { reply_err(r->fd, 403, "this app is not verified on Flathub; an administrator can allow unverified apps in App Store > Installed"); return; }
			snprintf(cmd, sizeof cmd, "sh -c 'set -e; flatpak remotes --system --columns=name | grep -qx flathub || flatpak remote-add --system flathub " FLATHUB_REPO "; "
				"echo \"Downloading %s and anything it needs...\"; " FP_INSTALL "; "
				/* 1.6.2 Part 25b: its progress on its taskbar button (appprogress: talk to com.canonical.Unity, nothing else) */
				"/usr/lib/rudolf/appprogress %s || true; "
				/* 1.5.4: what the app needs beyond its own download (appextra: Steam's 32-bit graphics drivers) */
				"/usr/lib/rudolf/appextra %s || echo \"It is installed, but something it needs did not download: App Store > Installed > Update all tries again.\"'", id, id, id, id);
		} else snprintf(cmd, sizeof cmd, "sh -c 'set -e; flatpak uninstall --system -y --noninteractive %s; flatpak uninstall --system -y --noninteractive --unused; echo Done.'", id);
		start_job(what, cmd); reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "run")) {
		/* started as the desktop user through its launcher (the app's own command and options) */
		const char *dq = qparam(r->query, "desktop"); char desk[220]; snprintf(desk, sizeof desk, "%s", dq && app_id_ok(dq) ? dq : id);
		run("mkdir -p " RUN "/apps; chown rudolf:rudolf " RUN "/apps; chmod 755 " RUN "/apps");
		char argf[300] = "";
		const char *fq = qparam(r->query, "file");
		if (fq && *fq) {
			if (!safe_media_path(fq)) { reply_err(r->fd, 403, "only files in Documents, Pictures, Downloads or on drives can be opened"); return; }
			static unsigned seq; snprintf(argf, sizeof argf, RUN "/apps/arg-%d-%u", (int)getpid(), ++seq);
			write_str(argf, fq); if (chown(argf, 1000, 1000)) {}
		} else if (qparam(r->query, "link")) {
			/* 1.6.0: a link of the app's own scheme (the body), as its argument (a file of one line, as a file's) */
			if (!r->body || !link_ok(r->body, r->blen)) { reply_err(r->fd, 400, "not a link an app can be given"); return; }
			static unsigned lseq; snprintf(argf, sizeof argf, RUN "/apps/arg-%d-l%u", (int)getpid(), ++lseq);
			char *lk = strndup(r->body, r->blen); if (!lk) { reply_err(r->fd, 500, "out of memory"); return; }
			write_str(argf, lk); free(lk); if (chown(argf, 1000, 1000)) {}
		}
		/* 1.5.4: Steam installed before 1.5.4 gets its drive access (appextra --quick: no download) */
		if (!strcmp(id, "com.valvesoftware.Steam")) {
			run("/usr/lib/rudolf/appextra com.valvesoftware.Steam --quick >/dev/null 2>&1");
			/* ...and its 32-bit graphics drivers, downloaded while Steam starts (it updates itself first anyway) */
			if (!job_running() && run("/usr/lib/rudolf/appextra com.valvesoftware.Steam --check") != 0)
				start_job("apps-extra", "/usr/lib/rudolf/appextra com.valvesoftware.Steam");
		}
		/* 1.5.9 (15.3): as the signed-in account's own Linux user, with its session (else the desktop's, as before) */
		{ char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae);
		  if (*argf) { struct passwd *pw = getpwnam(au); if (pw && chown(argf, pw->pw_uid, pw->pw_gid)) {} }
		  /* 1.6.4 (Part 11, item 5, step 2): an account's through rudolf-launchd, outside rudolfd's filters, with no shell (argv
		     and the session's file as the environment); the desktop's own user's (nobody signed in) as before */
		  unsigned lu = ld_acct_uid(au);
		  if (lu) {
			char lg[300]; snprintf(lg, sizeof lg, RUN "/apps/%s.log", id);
			const char *av[] = { "/usr/bin/rudolf-apps", "launch", desk, *argf ? argf : NULL, NULL };
			if (ld_spawn(lu, "app", av, ae, NULL, lg) < 0) { reply_err(r->fd, 500, "the app could not be started"); return; }
			reply_ok(r->fd, "started"); return;
		  }
		  snprintf(cmd, sizeof cmd, "setsid su -s /bin/sh %s -c 'set -a; . %s; set +a; exec /usr/bin/rudolf-apps launch %s %s' </dev/null >>" RUN "/apps/%s.log 2>&1 &",
			au, ae, desk, argf, id); }
		run(cmd); reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "log")) { char f[300]; snprintf(f, sizeof f, RUN "/apps/%s.log", id); char *l = slurp(f, NULL); str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, l ? (strlen(l) > 8000 ? l + strlen(l) - 8000 : l) : ""); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return; }
	reply_err(r->fd, 404, "unknown app action");
}

/* ------------------------------------------------------------- the desktop portal's questions
 * rudolf-portal (running as the desktop user) leaves requests in /run/rudolf/portal/req/<n>.json:
 * file dialogs, links to open, notifications. The desktop collects them here and answers into
 * /run/rudolf/portal/resp/<n>.json. While a dialog is open the desktop is shown; afterwards the
 * window that asked comes back. */
#define PORTALD RUN "/portal"
static void api_lxprog(struct req *r);   /* 1.6.2 (plan-1.6.2 Part 25b): the apps' progress (rudolfd-lxprog.inc) */
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void api_portal(struct req *r, const char *what)
{
	if (!strcmp(what, "progress")) { api_lxprog(r); return; }
	if (!strcmp(what, "poll")) {
		DIR *d = opendir(PORTALD "/req"); str s = {0}; sadd(&s, "{\"ok\":true,\"requests\":["); int n = 0, old = 0; struct dirent *e; time_t now = time(NULL);
		while (d && (e = readdir(d)) && n < 20) {
			size_t l = strlen(e->d_name); if (l < 6 || strcmp(e->d_name + l - 5, ".json")) continue;
			char f[400]; snprintf(f, sizeof f, PORTALD "/req/%s", e->d_name);
			/* 1.6.3 (the owner's ThinkPad, 2026-12-04 19:41 CST: the desktop's hidden page could not start for half an hour, then fifteen
			   of the Linux apps' requests that had waited all that time were handed over at once and opened fifteen Oracle windows): a
			   request nobody took for 5 minutes is answered as cancelled (the app goes on; the person asks again), never shown late */
			struct stat qs; if (!stat(f, &qs) && now - qs.st_mtime > 300 && strncmp(e->d_name, "lxfail-", 7)) {
				char rf[400], rt[420]; snprintf(rf, sizeof rf, PORTALD "/resp/%.*s.json", (int)(l - 5), e->d_name); snprintf(rt, sizeof rt, "%s.tmp", rf);
				int w = open(rt, O_WRONLY | O_CREAT | O_EXCL | O_TRUNC | O_CLOEXEC, 0600); static const char C[] = "{\"response\":1}";
				if (w >= 0) { int ok = write(w, C, sizeof C - 1) == (ssize_t)(sizeof C - 1); if (fchown(w, qs.st_uid, qs.st_gid)) {} close(w); if (ok && !rename(rt, rf)) { unlink(f); old++; } else unlink(rt); }
				continue; }
			char *t = slurp(f, NULL); if (!t || t[0] != '{') { free(t); continue; }
			sadd(&s, "%s{\"id\":", n++ ? "," : ""); char id[64]; snprintf(id, sizeof id, "%.*s", (int)(l - 5), e->d_name); sjson(&s, id); sadd(&s, ",\"req\":%s}", t); free(t);
		}
		if (d) closedir(d);
		if (old) health_add("apps", "%d of the Linux apps' requests (a file to choose, a link to open) waited more than 5 minutes for the desktop: answered as cancelled", old);
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "answer")) {
		const char *iq = qparam(r->query, "id"); char id[64];
		if (!iq || !safe_word(iq, 40)) { reply_err(r->fd, 400, "bad request id"); return; }
		snprintf(id, sizeof id, "%s", iq);
		if (r->blen < 2 || r->blen > 65536 || r->body[0] != '{') { reply_err(r->fd, 400, "bad answer"); return; }
		char f[300], t[320], q[300]; snprintf(f, sizeof f, PORTALD "/resp/%s.json", id); snprintf(t, sizeof t, "%s.tmp", f); snprintf(q, sizeof q, PORTALD "/req/%s.json", id);
		/* (1.6.2 Part 40: a program's message that it did not start, left by rudolf-debian, waits for nobody's answer: only taken away) */
		if (!strncmp(id, "lxfail-", 7)) { unlink(q); reply_ok(r->fd, "ok"); return; }
		/* (1.6.0: the answer may hold a password (the keyring's prompts): only for the user whose portal asked, the owner
		   of its question, 0600) */
		unlink(t); int fd = open(t, O_WRONLY | O_CREAT | O_EXCL | O_TRUNC | O_CLOEXEC, 0600); struct stat st; unsigned ou = 1000, og = 1000; if (!stat(q, &st)) { ou = st.st_uid; og = st.st_gid; }
		if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen) { if (fd >= 0) close(fd); reply_err(r->fd, 500, "could not answer"); return; }
		if (fchown(fd, ou, og)) {} close(fd); rename(t, f); unlink(q);
		/* back to the window that asked */
		const char *back = qparam(r->query, "back");
		if (back && *back) { char *e; unsigned long x = strtoul(back, &e, 16); if (x && !*e) { char b[40]; snprintf(b, sizeof b, "win %lx\n", x); wm_put(b); } }
		reply_ok(r->fd, "ok"); return;
	}
	reply_err(r->fd, 404, "unknown portal action");
}

/* ------------------------------------------------------------- the desktop's databases, mirrored on disk
 * The desktop keeps its files (drive C:), game ROMs and saves in IndexedDB. Rudolf OS 1.2 runs the desktop inside
 * the shell, whose storage is separate from the plain desktop page's, so every write is also sent here and kept
 * as one file per record; a desktop whose copy is older than the mirror (the shell's first start, or the plain
 * page after the shell failed) loads it. Like the localStorage copy (LSFILE), it also survives power cuts.
 *   GET  idbm/meta          {"gen":N,"count":M,"ready":bool}     ready: the plain page has written everything
 *   GET  idbm/list          {"gen":N,"items":["<16 hex>",...]}
 *   GET  idbm/get?f=HEX     one record (JSON written by the desktop: {"db","store","key","v"})
 *   POST idbm/put?f=HEX     store a record (body)             -> {"gen":N}
 *   POST idbm/del?f=HEX     forget a record                   -> {"gen":N}
 *   POST idbm/clear         forget everything (factory reset)  -> {"gen":N}
 *   POST idbm/ready         the full copy is complete: the shell may be used */
#define IDBM "/home/rudolf/.rudolf-idb"
#define SHELL_READY "/home/rudolf/.rudolf-shell-ready"
static int idbm_name(const char *f) { if (!f || strlen(f) != 16) return 0; for (int i = 0; i < 16; i++) if (!isxdigit((unsigned char)f[i]) || isupper((unsigned char)f[i])) return 0; return 1; }
static long idbm_gen(void) { char *g = slurp(IDBM "/gen", NULL); long v = g ? atol(g) : 0; free(g); return v; }
static long idbm_bump(void) { long v = idbm_gen() + 1; char b[32]; snprintf(b, sizeof b, "%ld\n", v); write_str(IDBM "/gen.tmp", b); rename(IDBM "/gen.tmp", IDBM "/gen"); return v; }
static void api_idbm(struct req *r, const char *what, int post)
{
	mkdir(IDBM, 0700);
	const char *f = qparam(r->query, "f");
	char path[256]; str s = {0};
	if (!strcmp(what, "meta") || !strcmp(what, "list")) {
		DIR *d = opendir(IDBM); int n = 0, first = 1;
		sadd(&s, "{\"ok\":true,\"gen\":%ld,\"ready\":%s", idbm_gen(), access(SHELL_READY, F_OK) ? "false" : "true");
		if (!strcmp(what, "list")) sadd(&s, ",\"items\":[");
		struct dirent *e;
		while (d && (e = readdir(d))) {
			size_t l = strlen(e->d_name);
			if (l != 21 || strcmp(e->d_name + 16, ".json")) continue;
			n++;
			if (!strcmp(what, "list")) { sadd(&s, "%s\"%.16s\"", first ? "" : ",", e->d_name); first = 0; }
		}
		if (d) closedir(d);
		if (!strcmp(what, "list")) sadd(&s, "]");
		sadd(&s, ",\"count\":%d}", n); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "get")) {
		if (!idbm_name(f)) { reply_err(r->fd, 400, "bad record"); return; }
		snprintf(path, sizeof path, IDBM "/%s.json", f); size_t n; char *b = slurp(path, &n);
		if (!b) { reply_err(r->fd, 404, "no such record"); return; }
		reply(r->fd, 200, "application/json", b, n, NULL); free(b); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!strcmp(what, "put")) {
		if (!idbm_name(f) || !r->body || r->blen < 2 || r->body[0] != '{') { reply_err(r->fd, 400, "bad record"); return; }
		char tmp[256]; snprintf(tmp, sizeof tmp, IDBM "/.%s.tmp", f); snprintf(path, sizeof path, IDBM "/%s.json", f);
		int fd = open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen || fsync(fd)) { if (fd >= 0) close(fd); unlink(tmp); reply_err(r->fd, 507, "the disk is full"); return; }
		close(fd); rename(tmp, path);
	} else if (!strcmp(what, "del")) {
		if (!idbm_name(f)) { reply_err(r->fd, 400, "bad record"); return; }
		snprintf(path, sizeof path, IDBM "/%s.json", f); unlink(path);
	} else if (!strcmp(what, "clear")) {
		run("find " IDBM " -maxdepth 1 -name '*.json' -delete");
		unlink(SHELL_READY);
	} else if (!strcmp(what, "ready")) {
		write_str(SHELL_READY, "1\n"); reply_ok(r->fd, "ready"); return;
	} else { reply_err(r->fd, 404, "unknown mirror action"); return; }
	sadd(&s, "{\"ok\":true,\"gen\":%ld}", idbm_bump()); reply_json(r->fd, &s);
}

/* ------------------------------------------------------------- the shell (Rudolf OS 1.2)
 *   GET  shell              {"id","installed","ready","active","failed","on"}
 *   POST shell?on=0|1       Settings: use the shell (real browser tabs in Oracle) or not, from the next start
 *   POST shell/switch       start the browser again now (with the shell, when it can be used) */
/* the camera (1.2.8): Settings > Privacy > Camera. Off unloads the webcam driver (uvcvideo) and keeps it from loading
 * again (/usr/lib/rudolf/camera: its file covered, kept on RUDOLFDATA), so nothing on this computer can use the camera,
 * websites and Linux apps included, until it is switched on. GET camera: {on, devices (video devices now), loaded} */
static void api_camera(struct req *r, int post)
{
	if (post) {
		const char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "0") && strcmp(on, "1"))) { reply_err(r->fd, 400, "on=0 or on=1"); return; }
		char cmd[64]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/camera %s 2>&1", strcmp(on, "0") ? "on" : "off");
		FILE *p = popen(cmd, "r"); char out[200] = ""; if (p) { if (!fgets(out, sizeof out, p)) out[0] = 0; int st = pclose(p); trim(out);
			if (WIFEXITED(st) && !WEXITSTATUS(st)) { reply_ok(r->fd, out); return; } }
		reply_err(r->fd, 409, *out ? out : "the camera could not be switched"); return;
	}
	int n = 0; DIR *d = opendir("/sys/class/video4linux"); struct dirent *e;
	while (d && (e = readdir(d))) if (!strncmp(e->d_name, "video", 5)) n++;
	if (d) closedir(d);
	char *m = slurp("/proc/modules", NULL); int loaded = m && (!strncmp(m, "uvcvideo ", 9) || strstr(m, "\nuvcvideo ")); free(m);
	str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"devices\":%d,\"loaded\":%s}", access(RUN "/camera-off", F_OK) ? "true" : "false", n, loaded ? "true" : "false");
	reply_json(r->fd, &s);
}
/* 1.6.4 (the owner's ThinkPad, 2026-12-19, beta r2026121921: "It is stuck in a loop", the sign-in screen and "Real browser
   tabs are ready" over and over). The shell that failed at the morning's start came again unchanged with the next beta, so the
   session kept to the desktop page (its shell_usable: the failure remembered for this bundle, /persist/etc/rudolf-shell.failed,
   with no repair's retry for it), but this said "failed": false (only this start's note, /run/rudolf/shell-failed), so the page
   asked for the shell again, the browser started again without it, and the page asked again. "failed" is now the session's own
   answer: this start's note, or this bundle's failure remembered and no retry earned. (shellloop164_t.sh) */
static int shell_failed_now(void)
{
	if (!access(RUN "/shell-failed", F_OK)) return 1;
	char *sha = slurp(WWW "/iwa/shell.sha", NULL), *f = slurp(PERSIST "/etc/rudolf-shell.failed", NULL),
		*rt = slurp(PERSIST "/etc/rudolf-shell.retry", NULL);
	if (sha) sha[strcspn(sha, "\n")] = 0;
	if (f) f[strcspn(f, "\n")] = 0;
	if (rt) rt[strcspn(rt, "\n")] = 0;
	int failed = sha && *sha && f && !strcmp(f, sha) && !(rt && !strcmp(rt, sha));
	free(sha); free(f); free(rt);
	return failed;
}
/* (the same file the session's shell_retry_mark writes: this bundle's sha, for one more try) */
static void shell_retry_earn(void)
{
	char *sha = slurp(WWW "/iwa/shell.sha", NULL); if (!sha) return;
	sha[strcspn(sha, "\n")] = 0;
	if (*sha) { mkdir(PERSIST "/etc", 0755); FILE *f = fopen(PERSIST "/etc/rudolf-shell.retry.t", "w");
		if (f) { fprintf(f, "%s\n", sha); fclose(f); rename(PERSIST "/etc/rudolf-shell.retry.t", PERSIST "/etc/rudolf-shell.retry"); } }
	free(sha);
}
static void api_shell(struct req *r, const char *what, int post)
{
	char *id = slurp(WWW "/iwa/id", NULL); if (id) id[strcspn(id, "\n")] = 0;
	if (!*what && !post) {
		char cmd[256]; int inst = 0;
		if (id && strlen(id) == 56 && strspn(id, "abcdefghijklmnopqrstuvwxyz234567") == 56) {
			snprintf(cmd, sizeof cmd, "grep -lqs %s /home/rudolf/.rudolf-browser/Default/iwa/*/main.swbn", id); inst = run(cmd) == 0;
		}
		char *url = slurp(RUN "/desktop-url", NULL), *off = slurp("/etc/rudolf-shell", NULL);
		str s = {0}; sadd(&s, "{\"ok\":true,\"id\":"); sjson(&s, id ? id : "");
		sadd(&s, ",\"installed\":%s,\"ready\":%s,\"active\":%s,\"failed\":%s,\"on\":%s}", inst ? "true" : "false",
			access(SHELL_READY, F_OK) ? "false" : "true", url && !strncmp(url, "isolated-app://", 15) ? "true" : "false",
			shell_failed_now() ? "true" : "false", off && !strncmp(off, "off", 3) ? "false" : "true");
		free(url); free(off); free(id); reply_json(r->fd, &s); return;
	}
	free(id);
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!*what) {
		const char *on = qparam(r->query, "on"); if (!on) { reply_err(r->fd, 400, "on?"); return; }
		const char *v = !strcmp(on, "0") ? "off\n" : "on\n";
		const char *av[] = { "screen", "shell", !strcmp(on, "0") ? "off" : "on", NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		if (root_ui_run(av, 0, NULL) == -2) {
		write_str("/etc/rudolf-shell", v);
		if (!live) { mkdir(PERSIST "/etc", 0755); write_str(PERSIST "/etc/rudolf-shell", v); if (!strcmp(on, "1") && shell_failed_now()) shell_retry_earn(); }
		}
		/* 1.6.4 (the owner, 2026-12-19: Oracle stayed without its real tabs on the ThinkPad, the shell remembered as failed with
		   this bundle and every beta since carrying the same one): turning the real tabs on is also the person's way to try a
		   shell that failed before once more, at the desktop's next start (the session's shell_retry_ok; a failure again is
		   remembered again and the desktop page used at once). The root helper does it (rudolf-screen.c, screen shell on);
		   rudolfd itself only where it does the helper's work (shell_retry_earn) */
		if (!strcmp(on, "1")) unlink(RUN "/shell-failed");
		reply_ok(r->fd, "saved"); return;
	}
	if (!strcmp(what, "/switch")) {
		/* 1.5.7: the Lite desktop (WebKit) has no shell: starting it again would only start Lite again */
		char *en = slurp(RUN "/desktop-engine", NULL); int lite = en && !strncmp(en, "webkit", 6); free(en);
		if (lite) { reply_err(r->fd, 409, "the Lite desktop has no shell: Oracle's real tabs come with the Chromium engine"); return; }
		write_str(RUN "/shell-switch", "1\n"); reply_ok(r->fd, "the browser starts again"); return; }
	reply_err(r->fd, 404, "unknown shell action");
}

/* the text on the clipboard (the X CLIPBOARD selection, shared with Linux apps): the desktop inside the shell
   cannot read the clipboard itself */
/* 1.6.1 (plan Part 1): POST screen/arrange?set=NAME=WS,..: Settings › Display › Displays, kept for this set of monitors (screenctl
   arrange: /etc/rudolf-monitors); rudolf-display arranges the monitors anew and rewrites /run/rudolf/monitors */
static void api_monitors_arrange(struct req *r)
{
	char *v = qparam(r->query, "set"), cmd[220];
	if (!monitors_spec_ok(v)) { reply_err(r->fd, 400, "which monitor shows which workspace?"); return; }
	snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/screenctl arrange '%s' 2>/dev/null", v);
	if (run(cmd)) { reply_err(r->fd, 400, "that arrangement is not for the monitors plugged in now"); return; }
	reply_ok(r->fd, "the displays are arranged anew");
}
static void api_clipboard(struct req *r)
{
	char *o = run_out("su -s /bin/sh rudolf -c 'DISPLAY=:0 timeout 3 rudolf-display --clip-get' 2>/dev/null");
	str s = {0}; sadd(&s, "{\"ok\":true,\"text\":"); sjson(&s, o ? o : ""); sadd(&s, "}"); free(o); reply_json(r->fd, &s);
}

/* ------------------------------------------------------------- browser window for sign-in sites
 * Oracle shows websites inside the desktop page. Sites that refuse that (Gmail, Outlook, banks: their
 * sign-in needs first-party cookies) open in a second Chromium as a real browser window, with its own
 * profile in the user's home. rudolf-display shows it above the desktop and leaves the taskbar visible;
 * the taskbar button or Super+Esc returns to the desktop. */
#define WEBPROFILE "/home/rudolf/.config/rudolf-web"
static int web_running(void) { return run("pgrep -f 'chrom[e].*--class=RudolfWeb' >/dev/null 2>&1") == 0; }
static int web_url_ok(const char *u)
{
	if (!u || strlen(u) > 2000 || (strncmp(u, "https://", 8) && strncmp(u, "http://", 7))) return 0;
	for (const unsigned char *c = (const unsigned char *)u; *c; c++) if (*c <= 0x20 || *c >= 0x7f || strchr("'\"\\`$", *c)) return 0;
	return 1;
}
/* 1.5.8 (plan 9.6): FedCM in Chromium ("Sign in with Google" buttons), off unless chosen in Oracle's menu: on the
   Vivobook, Google's sign-in through FedCM stopped on a blank accounts.google.com/gsi/transform window (1.5.7) */
#define BROWSERCONF PERSIST "/etc/rudolf-browser.conf"
static int web_fedcm(void) { char *c = slurp(BROWSERCONF, NULL); int on = c && strstr(c, "fedcm=1"); free(c); return on; }
static void api_web(struct req *r, const char *what)
{
	char cmd[3200];
	if (!strcmp(what, "fedcm")) {
		if (!strcmp(r->method, "POST")) {
			const char *v = qparam(r->query, "on"); if (!v || (strcmp(v, "0") && strcmp(v, "1"))) { reply_err(r->fd, 400, "on=0|1"); return; }
			if (access(RUN "/persistent", F_OK)) { reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
			char t[] = BROWSERCONF ".new"; int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
			if (f < 0 || dprintf(f, "fedcm=%s\n", v) < 0) { if (f >= 0) close(f); reply_err(r->fd, 500, "could not save"); return; }
			fsync(f); close(f); rename(t, BROWSERCONF);
		}
		str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"running\":%s}", web_fedcm() ? "true" : "false", web_running() ? "true" : "false"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "status")) {
		char *m = wm_now(); int run_ = web_running(), shown = run_ && m && !strncmp(m, "web", 3);
		/* rudolf-display shows a new window as "win ID": shown too when that window is the browser window
		   (its windows: "ID<tab>is-web<tab>..." per line) */
		if (run_ && m && !strncmp(m, "win ", 4)) {
			char id[32]; snprintf(id, sizeof id, "%.20s", m + 4); id[strcspn(id, " \n")] = 0;
			char *w = disp_slurp("windows");
			for (char *l = w; l && *l && !shown; ) { char *nl = strchr(l, '\n'); size_t n = strlen(id); if (!strncmp(l, id, n) && l[n] == '\t' && l[n + 1] == '1') shown = 1; l = nl ? nl + 1 : NULL; }
			free(w);
		}
		str s = {0}; sadd(&s, "{\"ok\":true,\"running\":%s,\"shown\":%s}", run_ ? "true" : "false", shown ? "true" : "false");
		free(m); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "open")) {
		const char *u = qparam(r->query, "url"); if (!web_url_ok(u)) { reply_err(r->fd, 400, "that address cannot be opened"); return; }
		char *gl = slurp(RUN "/glflags", NULL), *px = slurp(RUN "/proxy", NULL);
		if (gl) gl[strcspn(gl, "\n'")] = 0; if (px) px[strcspn(px, "\n' ")] = 0;
		/* 1.6.3 (plan Part 11, item 2): the session's hardware video decoding features (RUN/vafeat), letters, digits and
		   commas only: this window has no --enable-features of its own, so they are its one */
		char vaf[400] = ""; { char *v = slurp(RUN "/vafeat", NULL); if (v) { size_t k = strspn(v, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789,");
			if (k && k < 300) { snprintf(vaf, sizeof vaf, " --enable-features=%.*s", (int)k, v); } free(v); } }
		/* starting it again while it runs just opens the address as a new tab in the running window */
		snprintf(cmd, sizeof cmd, "mkdir -p " WEBPROFILE "; chown rudolf:rudolf /home/rudolf/.config " WEBPROFILE " 2>/dev/null; "
			"setsid su -s /bin/sh rudolf -c 'set -a; . " RUN "/session.env; set +a; FONTCONFIG_FILE=/etc/fonts/fonts.conf GOOGLE_API_KEY=no GOOGLE_DEFAULT_CLIENT_ID=no GOOGLE_DEFAULT_CLIENT_SECRET=no; export FONTCONFIG_FILE GOOGLE_API_KEY GOOGLE_DEFAULT_CLIENT_ID GOOGLE_DEFAULT_CLIENT_SECRET; "
			"[ -x /usr/lib/rudolf/spell ] && /usr/lib/rudolf/spell link " WEBPROFILE "; "   /* (1.6.4 Part 21, item 16: the session's QUIET) */
			"exec /opt/chromium/chrome --class=RudolfWeb --user-data-dir=" WEBPROFILE " --no-first-run --no-default-browser-check --gaia-url=https://127.0.0.1:1 "
			"--password-store=basic --disable-session-crashed-bubble --disable-features=Translate,MediaRouter,AutofillServerCommunication,Vulkan%s --disable-vulkan-surface%s "
			/* 1.5.7: FedCm off: "Sign in with Google" (claude.ai and others) went through Chromium's FedCM and stopped on a
			   blank accounts.google.com/gsi/transform window on the Vivobook; without it Google's sign-in uses its usual
			   pop-up window, as in Firefox, where it worked */
			/* Ruffle plays Flash here too; the web frames extension is not loaded, so sites keep their protections.
			   1.6.3 (plan Part 7, step 2): with the machine's extension policy in place (the session marks it in
			   /run/rudolf/extpol) Ruffle comes from Chromium's own policy and every other extension is refused, so this window
			   passes no --load-extension at all: a policy that blocks extensions stops the start of a Chromium given one. */
			"%s %s %s%s \"%s\"' "
			"</dev/null >>" RUN "/web.log 2>&1 &", access(RUN "/extpol", F_OK) ? "" : "--load-extension=" RUN "/ruffle-ext", web_fedcm() ? "" : ",FedCm", vaf, gl ? gl : "", px && *px ? "--proxy-server=" : "", px && *px ? px : "", u);
		free(gl); free(px);
		wm_put("web"); run(cmd);
		reply_ok(r->fd, "opened"); return;
	}
	if (!strcmp(what, "show")) { if (!web_running()) { reply_err(r->fd, 404, "the browser window is closed"); return; } wm_put("web"); reply_ok(r->fd, "ok"); return; }
	if (!strcmp(what, "hide")) { wm_put("desktop"); reply_ok(r->fd, "ok"); return; }
	if (!strcmp(what, "close")) { run("pkill -f 'chrom[e].*--class=RudolfWeb'; for i in 1 2 3 4 5 6 7 8; do pgrep -f 'chrom[e].*--class=RudolfWeb' >/dev/null || break; sleep 1; done; pkill -9 -f 'chrom[e].*--class=RudolfWeb'; pkill -9 -f 'chrom[e].*rudolf-web'"); wm_put("desktop"); reply_ok(r->fd, "closed"); return; }
	if (!strcmp(what, "strut")) {
		const char *sd = qparam(r->query, "side"); char side[8]; snprintf(side, sizeof side, "%s", sd && !strcmp(sd, "top") ? "top" : "bottom");
		const char *sz = qparam(r->query, "size"); int n = sz ? atoi(sz) : 0; if (n < 0 || n > 200) n = 0;
		char b[32]; snprintf(b, sizeof b, "%s %d\n", side, n);
		{ const char *bq = qparam(r->query, "bar"); int bh = bq ? atoi(bq) : 0; if (bh > 0 && bh <= 120) snprintf(b, sizeof b, "%s %d bar %d\n", side, n, bh);   /* (1.6.2 Part 29: the strip for Rudolf's title bar) */
		  /* (and its frame's top edge above the app, Part 29's left part: where an app's own drag stops at the desktop's top) */
		  const char *fq = qparam(r->query, "frame"); int fr = fq ? atoi(fq) : 0; if (bh > 0 && bh <= 120 && fr > 0 && fr <= 160) snprintf(b, sizeof b, "%s %d frame %d bar %d\n", side, n, fr, bh); }
		wm_file(RUN "/strut", b);   /* (the window manager looks at it as often as at what is to be shown) */
		reply_ok(r->fd, "ok"); return;
	}
	reply_err(r->fd, 404, "unknown browser window action");
}

/* ------------------------------------------------------------- 1.5.9 (docs/plan-1.5.9.md 16.2): Oracle's Tor windows on Standard
 * On Standard, Oracle is the desktop page in the desktop's own Chromium; a Tor window is Rudolf's Chromium of its own going
 * through Tor, started here as the desktop's user in the desktop's memory group with what the session wrote in RUN/tor-chrome
 * (the shell's ID, then the program and its arguments, as for Oracle on the native desktop) through rudolf-launch --oracle, a
 * profile of its own in RUN/torwin-profile (memory: made fresh, removed when Chromium goes) with WebRTC only through the proxy
 * (its Controlled Frames read the profile's setting, not the command line's), and each window the shell at
 * #app=browser&tor=1&url=...: Oracle alone, private. rudolf-display shows it as every app window (the taskbar's).
 *   POST torwin/open?url=U&url=U...   a Tor window with these tabs (another window of the running one, or a new Chromium)
 *   POST torwin/back?url=U...          a Tor window's tabs, for a normal Oracle window: the desktop page takes them with
 *   GET  torwin/back                   {open: a Tor window's Chromium runs, urls: [...]} (once)
 *   POST torwin/session                body {"id","n","r","fk"}: the desktop page's account, given before torwin/open, so that
 *                                      the Tor window's page is signed in as the desktop is (Standard has no native session:
 *                                      without this it showed the sign-in screen); {} or no body forgets it
 *   GET  torwin/session                {"id","n","r","fk"} while the Tor window's Chromium runs, else 404. A root-only file
 *                                      in RUN, removed when that Chromium goes (as the native session, desktop/session)
 * TORWIN_USER and TORWIN_LAUNCH change the user and rudolf-launch (the host tests). */
#ifndef TORWIN_USER
#define TORWIN_USER "rudolf"
#endif
#ifndef TORWIN_LAUNCH
#define TORWIN_LAUNCH "/usr/bin/rudolf-launch"
#endif
#define TORWIN_CTL RUN "/torwin.ctl"
#define TORWIN_PROF RUN "/torwin-profile"
#define TORWIN_SESS RUN "/torwin-session"
static int torwin_running(void);
static char *dbody_field(struct req *r, const char *k);   /* rudolfd-desktop.inc */
static void dfree_secret(char *p);
static int torwin_sess_ok(const char *id, const char *n, const char *rl, const char *fk)
{
	if (!id || !*id || strlen(id) > 40 || !n || !*n || strlen(n) > 200 || !rl || !fk) return 0;
	for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c) && *c != '_' && *c != '-') return 0;
	for (const char *c = n; *c; c++) if ((unsigned char)*c < 32) return 0;
	if (!strcmp(rl, "guest")) return !strcmp(id, "guest") && !*fk;
	if (strcmp(rl, "admin") && strcmp(rl, "user")) return 0;
	if (strlen(fk) != 64) return 0;
	for (const char *c = fk; *c; c++) if (!isxdigit((unsigned char)*c)) return 0;
	return 1;
}
static void api_torwin_session(struct req *r, int post)
{
	if (!post) {
		if (!torwin_running()) { reply_err(r->fd, 404, "no Tor window"); return; }
		char *b = slurp(TORWIN_SESS, NULL); if (!b) { reply_err(r->fd, 404, "no session given"); return; }
		char *L[4] = {0}; int k = 0; for (char *p = b, *e; k < 4 && p; p = e ? e + 1 : NULL) { e = strchr(p, '\n'); if (e) *e = 0; L[k++] = p; }
		if (k < 4 || !torwin_sess_ok(L[0], L[1], L[2], L[3])) { explicit_bzero(b, strlen(b)); free(b); reply_err(r->fd, 404, "no session given"); return; }
		str o = {0}; sadd(&o, "{\"ok\":true,\"id\":"); sjson(&o, L[0]); sadd(&o, ",\"n\":"); sjson(&o, L[1]); sadd(&o, ",\"r\":"); sjson(&o, L[2]); sadd(&o, ",\"fk\":"); sjson(&o, L[3]); sadd(&o, "}");
		explicit_bzero(b, strlen(b)); free(b); reply_json(r->fd, &o); return;
	}
	char *id = dbody_field(r, "id"), *n = dbody_field(r, "n"), *rl = dbody_field(r, "r"), *fk = dbody_field(r, "fk");
	if (!id && !n && !rl && !fk) { unlink(TORWIN_SESS); reply_ok(r->fd, "forgotten"); return; }
	if (!fk) fk = strdup("");
	if (!torwin_sess_ok(id, n, rl, fk)) { free(id); free(n); free(rl); dfree_secret(fk); reply_err(r->fd, 400, "an account: id, n, r (and fk, 64 hex digits, unless a guest)"); return; }
	char tp[] = RUN "/torwin-session.XXXXXX"; int f = mkstemp(tp); int ok = 0;
	if (f >= 0) { if (fchmod(f, 0600) == 0) { str w = {0}; sadd(&w, "%s\n%s\n%s\n%s\n", id, n, rl, fk); ok = write(f, w.b, w.n) == (ssize_t)w.n; explicit_bzero(w.b, w.n); free(w.b); }
		if (close(f)) ok = 0;
		if (ok) ok = !rename(tp, TORWIN_SESS);
		if (!ok) unlink(tp); }
	free(id); free(n); free(rl); dfree_secret(fk);
	if (!ok) { reply_err(r->fd, 500, "could not keep it"); return; }
	reply_ok(r->fd, "given");
}
static int torwin_url_ok(const char *u) { return u && strlen(u) < 2000 && (!strncmp(u, "http://", 7) || !strncmp(u, "https://", 8) || !strncmp(u, "about:", 6) || !strncmp(u, "file:///", 8)); }
static int torwin_running(void)
{
	char *s = slurp(RUN "/torwin.pid", NULL); pid_t p = s ? atoi(s) : 0; free(s);
	if (p <= 1 || kill(p, 0)) return 0;
	char f[64]; snprintf(f, sizeof f, "/proc/%d/stat", (int)p); char *k = slurp(f, NULL); int z = k && strstr(k, ") Z "); free(k);
	return !z;
}
/* the query's url=... values (at most 12), each escaped again for the shell's # */
static void torwin_hash(const char *query, const char *base, str *h)
{
	sadd(h, "%s", base); int n = 0; const char *p = query;
	while (p && *p && n < 12) {
		const char *e = strchr(p, '&'); size_t l = e ? (size_t)(e - p) : strlen(p);
		if (l > 4 && !strncmp(p, "url=", 4) && l < 6000) { char v[6000]; memcpy(v, p + 4, l - 4); v[l - 4] = 0; urldecode(v);
			if (torwin_url_ok(v)) { sadd(h, "&url="); for (const unsigned char *c = (const unsigned char *)v; *c; c++) { if (isalnum(*c) || strchr("-._~", *c)) sadd(h, "%c", *c); else sadd(h, "%%%02X", *c); } n++; } }
		p = e ? e + 1 : NULL;
	}
}
static int torwin_start(void)
{
	char *t = slurp(RUN "/tor-chrome", NULL); if (!t) return -1;
	char *L[200]; int n = 0; for (char *l = strtok(t, "\n"); l && n < 199; l = strtok(NULL, "\n")) if (*l) L[n++] = l; L[n] = NULL;
	struct passwd *pw = getpwnam(TORWIN_USER);
	if (n < 2 || strlen(L[0]) != 56 || access(L[1], X_OK) || access(TORWIN_LAUNCH, X_OK) || !pw) { free(t); return -1; }
	unlink(TORWIN_CTL); run("rm -rf " TORWIN_PROF);
	if (mkfifo(TORWIN_CTL, 0600) || chown(TORWIN_CTL, pw->pw_uid, pw->pw_gid) || mkdir(TORWIN_PROF, 0700) || chown(TORWIN_PROF, pw->pw_uid, pw->pw_gid)) { free(t); return -1; }
	mkdir(TORWIN_PROF "/Default", 0700); if (chown(TORWIN_PROF "/Default", pw->pw_uid, pw->pw_gid)) {}
	/* (1.6.0, plan Part 20: a HOME of its own, so Chromium's certificate database there (~/.pki/nssdb) is new and empty:
	   no smart card module, so a website reached through Tor is never offered the card) */
	mkdir(TORWIN_PROF "/home", 0700); if (chown(TORWIN_PROF "/home", pw->pw_uid, pw->pw_gid)) {}
	/* (1.6.2 Part 29: and the system's title bar, Rudolf's, on Standard too: "Use system title bar and borders") */
	write_str(TORWIN_PROF "/Default/Preferences", "{\"browser\":{\"custom_chrome_frame\":false},\"intl\":{\"accept_languages\":\"en-US,en\"},\"webrtc\":{\"ip_handling_policy\":\"disable_non_proxied_udp\",\"multiple_routes_enabled\":false,\"nonproxied_udp_enabled\":false}}\n");
	if (chown(TORWIN_PROF "/Default/Preferences", pw->pw_uid, pw->pw_gid)) {}
	char *env = slurp(RUN "/session.env", NULL);
	pid_t c = fork();
	if (c < 0) { free(t); free(env); return -1; }
	if (c == 0) {   /* (the watcher: waits for Chromium's launcher, then removes the profile) */
		setsid(); int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); } 
		int lg = open(RUN "/torwin.log", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600); if (lg >= 0) { dup2(lg, 2); dup2(lg, 1); }
		pid_t g = fork();
		if (g == 0) {
			FILE *cg = fopen("/sys/fs/cgroup/desktop/cgroup.procs", "w"); if (cg) { fprintf(cg, "%d\n", (int)getpid()); fclose(cg); }   /* (the desktop's memory group: 15.1) */
			ld_privfds_close();   /* (1.6.4 Part 11, item 5: the child cannot ask rudolf-launchd or rudolf-rootd) */
			if (initgroups(pw->pw_name, pw->pw_gid) || setgid(pw->pw_gid) || setuid(pw->pw_uid)) _exit(126);
			clearenv(); setenv("HOME", pw->pw_dir, 1); setenv("USER", pw->pw_name, 1); setenv("PATH", "/usr/bin:/bin", 1); setenv("FONTCONFIG_FILE", "/etc/fonts/fonts.conf", 1);
			setenv("GOOGLE_API_KEY", "no", 1); setenv("GOOGLE_DEFAULT_CLIENT_ID", "no", 1); setenv("GOOGLE_DEFAULT_CLIENT_SECRET", "no", 1);
			for (char *e = env ? strtok(env, " \n") : NULL; e; e = strtok(NULL, " \n")) { char *q = strchr(e, '='); if (q && q > e) { *q = 0; setenv(e, q + 1, 1); } }
			setenv("HOME", TORWIN_PROF "/home", 1);   /* (plan Part 20: no smart card in Tor windows) */
			/* (1.6.4 Part 17, item 4: every Rudolf OS Tor window alike: the time zone UTC and the language en-US, as Tor Browser;
			   its pages' Accept-Language too, en-US, in the profile above) */
			setenv("TZ", "UTC", 1); setenv("LANGUAGE", "en_US", 1);
			if (!access("/usr/lib/rudolf/spell", X_OK)) { if (system("/usr/lib/rudolf/spell link " TORWIN_PROF)) {} }   /* (1.6.4 Part 21, item 16: its spelling dictionaries from this computer, not asked for through Tor) */
			char *a[210]; int k = 0; a[k++] = TORWIN_LAUNCH; a[k++] = "--oracle"; a[k++] = TORWIN_CTL; a[k++] = L[0];
			for (int i = 1; i < n && k < 206; i++) a[k++] = L[i];
			a[k++] = "--user-data-dir=" TORWIN_PROF; a[k] = NULL;
			for (int i = 3; i < 1024; i++) close(i);
			execv(TORWIN_LAUNCH, a); _exit(127);
		}
		if (g > 0) { while (waitpid(g, NULL, 0) < 0 && errno == EINTR) {} }
		run("rm -rf " TORWIN_PROF); unlink(TORWIN_CTL); unlink(RUN "/torwin.pid"); unlink(TORWIN_SESS); _exit(0);
	}
	char b[32]; snprintf(b, sizeof b, "%d\n", (int)c); write_str(RUN "/torwin.pid", b);
	free(t); free(env); return 0;
}
static void api_torwin(struct req *r, const char *what, int post)
{
	if (!strcmp(what, "back")) {
		if (post) {   /* (a Tor window's tabs, one list a line, for the desktop page) */
			str h = {0}; torwin_hash(r->query, "", &h); str j = {0}; sadd(&j, "[");
			int k = 0; for (char *p = h.b ? strstr(h.b, "&url=") : NULL; p; ) { p += 5; char *e = strstr(p, "&url="); char v[6000]; size_t l = e ? (size_t)(e - p) : strlen(p); if (l >= sizeof v) l = sizeof v - 1; memcpy(v, p, l); v[l] = 0; urldecode(v); sadd(&j, k++ ? "," : ""); sjson(&j, v); p = e; }
			sadd(&j, "]\n"); free(h.b);
			if (k) { int f = open(RUN "/torwin.back", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600); if (f >= 0) { if (write(f, j.b, j.n) < 0) {} close(f); } }
			free(j.b); reply_ok(r->fd, "given back"); return;
		}
		char *b = slurp(RUN "/torwin.back", NULL); unlink(RUN "/torwin.back");
		str s = {0}; sadd(&s, "{\"ok\":true,\"open\":%s,\"urls\":", torwin_running() ? "true" : "false");
		/* (the first list waiting; the others stay for the next ask) */
		char *nl = b ? strchr(b, '\n') : NULL; if (b && nl && b[0] == '[') { sadd(&s, "%.*s", (int)(nl - b), b); if (nl[1]) write_str(RUN "/torwin.back", nl + 1); } else sadd(&s, "[]");
		sadd(&s, "}"); free(b); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "session")) { api_torwin_session(r, post); return; }
	if (strcmp(what, "open")) { reply_err(r->fd, 404, "unknown Tor window action"); return; }
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	if (!torwin_running() && torwin_start()) { reply_err(r->fd, 500, "Browse with Tor needs Rudolf's Chromium with its shell, which this computer does not have"); return; }
	str h = {0}; sadd(&h, "open 0 0 0 0 "); torwin_hash(r->query, "app=browser&tor=1", &h); sadd(&h, "\n");
	int ok = 0; for (int i = 0; i < 80 && !ok; i++) { int f = open(TORWIN_CTL, O_WRONLY | O_NONBLOCK | O_CLOEXEC); if (f >= 0) { ok = write(f, h.b, h.n) == (ssize_t)h.n; close(f); } if (!ok) usleep(100000); }
	free(h.b);
	if (!ok) { reply_err(r->fd, 500, "the Tor window's Chromium did not start"); return; }
	reply_ok(r->fd, "opened");
}
/* ------------------------------------------------------------- printing
 * PDF: the page WordPro builds is printed by a headless Chromium (the one on the disc), running as the
 * desktop user. Printers: rudolf-print talks IPP Everywhere / AirPrint to network printers (no CUPS). */
static int print_uri_ok(const char *u)
{
	/* (1.6.0, plan Part 8: usb://lpN, a plain USB printer, and usb://KIND/SYSNAME, one rudolf-print says cannot print) */
	if (!u || strlen(u) > 300 || (strncmp(u, "ipp://", 6) && strncmp(u, "ipps://", 7) && strncmp(u, "usb://", 6))) return 0;
	if (!strncmp(u, "usb://", 6) && (strstr(u, "..") || strchr(u + 6, ':'))) return 0;
	for (; *u; u++) if (!isalnum((unsigned char)*u) && !strchr(":/._-~%[]", *u)) return 0;
	return 1;
}
static int print_tmp(char *d)
{
	strcpy(d, "/tmp/rprint-XXXXXX"); if (!mkdtemp(d)) return -1;
	char cmd[200]; snprintf(cmd, sizeof cmd, "chown rudolf:rudolf %s 2>/dev/null; chmod 700 %s", d, d); run(cmd); return 0;
}
/* 1.6.1 (docs/plan-1.6.1.md Part 9): the print queue (rudolf-printq, /run/cups/cups.sock), which the desktop's jobs go
   through as the Linux apps' do: GET print/jobs (Settings › Devices: every job, another account's without its name),
   POST print/cancel?id=N (only the signed-in account's own), and print/job queued there for the account's own Linux
   user (au_app_user: the signed-in account's, or the desktop's). Without the queue (an older base layer, the host
   tests) print/job sends the job itself as before. */
#ifndef PRINTQ_BIN
#define PRINTQ_BIN "/usr/bin/rudolf-printq"
#endif
#ifndef PRINTQ_SOCK
#define PRINTQ_SOCK "/run/cups/cups.sock"
#endif
static int printq_up(void) { struct stat st; return !access(PRINTQ_BIN, X_OK) && !stat(PRINTQ_SOCK, &st) && S_ISSOCK(st.st_mode); }
static void printq_user(char *u, size_t n) { char env[300]; au_app_user(u, n, env, sizeof env); if (!safe_word(u, 60)) snprintf(u, n, "rudolf"); }
static int api_printq(struct req *r, const char *what)
{
	if (strcmp(what, "jobs") && strcmp(what, "cancel")) return 0;
	if (!printq_up()) { if (!strcmp(what, "jobs")) { static const char J0[] = "{\"ok\":true,\"queue\":false,\"printers\":[],\"jobs\":[]}"; reply(r->fd, 200, "application/json", J0, sizeof J0 - 1, NULL); } else reply_err(r->fd, 404, "the print queue is not running"); return 1; }
	char u[64], cmd[300]; printq_user(u, sizeof u);
	if (!strcmp(what, "cancel")) {
		if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return 1; }
		const char *id = qparam(r->query, "id"); if (!id || !*id || strspn(id, "0123456789") != strlen(id) || strlen(id) > 9) { reply_err(r->fd, 400, "which job"); return 1; }
		snprintf(cmd, sizeof cmd, PRINTQ_BIN " cancel %s --as %s 2>/dev/null", id, u);
	} else snprintf(cmd, sizeof cmd, PRINTQ_BIN " jobs --as %s 2>/dev/null", u);
	char *o = run_out(cmd);
	if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "the print queue did not answer"); return 1; }
	reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return 1;
}
/* a desktop job into the queue (the document already in D/doc, its title in D/title.txt): its answer, or NULL without the queue */
static char *printq_submit(const char *uri, const char *d, const char *fmt, const char *opt, const char *pname)
{
	if (!printq_up()) return NULL;
	char u[64], cmd[1600], nf[64]; printq_user(u, sizeof u); snprintf(nf, sizeof nf, "%s/name.txt", d);
	{ char t[160]; snprintf(t, sizeof t, "%s", pname && *pname ? pname : ""); for (char *c = t; *c; c++) if ((unsigned char)*c < 32) *c = ' '; write_str(nf, t); }
	snprintf(cmd, sizeof cmd, PRINTQ_BIN " submit '%s' %s/doc %s%s title-file=%s/title.txt name-file=%s --as %s 2>/dev/null", uri, d, fmt, opt, d, nf, u);
	return run_out(cmd);
}
static void api_print(struct req *r, const char *what)
{
	if (api_printq(r, what)) return;
	char cmd[2000], d[32], f[96];
	if (!strcmp(what, "pdf")) {
		if (r->blen < 16 || r->blen > (64u << 20)) { reply_err(r->fd, 400, "no document"); return; }
		if (print_tmp(d)) { reply_err(r->fd, 500, "no room for the print job"); return; }
		snprintf(f, sizeof f, "%s/doc.html", d);
		int fd = open(f, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
		if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen) { if (fd >= 0) close(fd); reply_err(r->fd, 500, "could not store the document"); return; }
		close(fd);
		snprintf(cmd, sizeof cmd, "chown rudolf:rudolf %s; su -s /bin/sh rudolf -c 'FONTCONFIG_FILE=/etc/fonts/fonts.conf timeout 120 /opt/chromium/chrome"
			" --headless=new --disable-gpu --no-first-run --no-default-browser-check --gaia-url=https://127.0.0.1:1 --disable-extensions --disable-sync --mute-audio"
			" --no-pdf-header-footer --run-all-compositor-stages-before-draw --virtual-time-budget=4000 --user-data-dir=%s/profile"
			" --print-to-pdf=%s/out.pdf file://%s/doc.html' >%s/log.txt 2>&1", f, d, d, d, d);
		run(cmd);
		size_t n = 0; snprintf(f, sizeof f, "%s/out.pdf", d); char *pdf = slurp(f, &n);
		if (!pdf || n < 64 || memcmp(pdf, "%PDF", 4)) reply_err(r->fd, 500, "the PDF could not be made");
		else reply(r->fd, 200, "application/pdf", pdf, n, NULL);
		free(pdf); snprintf(cmd, sizeof cmd, "rm -rf %s", d); run(cmd); return;
	}
	if (access("/usr/bin/rudolf-print", X_OK)) { reply_err(r->fd, 404, "this Rudolf OS cannot print"); return; }
	if (!strcmp(what, "find")) {
		char *o = run_out("/usr/bin/rudolf-print find 2>/dev/null");
		if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "printer search failed"); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	/* 1.6.0 (plan Part 8): the USB printers alone, for Settings › Devices (rudolf-print usb: /run/rudolf/usb-printers) */
	if (!strcmp(what, "usb")) {
		char *o = run_out("/usr/bin/rudolf-print usb 2>/dev/null");
		if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "the USB printers could not be read"); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	char uri[320]; { const char *u = qparam(r->query, "uri"); if (!print_uri_ok(u)) { reply_err(r->fd, 400, "a printer address looks like ipp://192.168.1.20/ipp/print"); return; } snprintf(uri, sizeof uri, "%s", u); }
	if (!strcmp(what, "info")) {
		snprintf(cmd, sizeof cmd, "/usr/bin/rudolf-print info '%s' 2>/dev/null", uri);
		char *o = run_out(cmd); if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "the printer could not be asked"); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	if (!strcmp(what, "job")) {
		static const char *const FMT[] = {"application/pdf", "image/pwg-raster", "image/urf", NULL};
		char fmt[40] = "", opt[400] = ""; const char *q = qparam(r->query, "format");
		for (int i = 0; FMT[i]; i++) if (q && !strcmp(q, FMT[i])) snprintf(fmt, sizeof fmt, "%s", FMT[i]);
		if (!*fmt) { reply_err(r->fd, 400, "unknown document format"); return; }
		static const char *const K[] = {"copies", "sides", "color", "media", "pages", NULL};
		for (int i = 0; K[i]; i++) { q = qparam(r->query, K[i]); if (q && *q && safe_word(q, 60)) { size_t l = strlen(opt); snprintf(opt + l, sizeof opt - l, " %s=%s", K[i], q); } }
		if (r->blen < 16) { reply_err(r->fd, 400, "no document"); return; }
		if (print_tmp(d)) { reply_err(r->fd, 500, "no room for the print job"); return; }
		snprintf(f, sizeof f, "%s/title.txt", d); q = qparam(r->query, "title");
		{ char t[160]; snprintf(t, sizeof t, "%s", q && *q ? q : "Document"); for (char *c = t; *c; c++) if ((unsigned char)*c < 32) *c = ' '; write_str(f, t); }
		snprintf(f, sizeof f, "%s/doc", d);
		int fd = open(f, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen) { if (fd >= 0) close(fd); reply_err(r->fd, 500, "could not store the print job (is the memory full?)"); return; }
		close(fd);
		char *o = printq_submit(uri, d, fmt, opt, qparam(r->query, "name"));   /* (1.6.1 Part 9: through the queue) */
		if (!o) { snprintf(cmd, sizeof cmd, "/usr/bin/rudolf-print send '%s' %s/doc %s%s title-file=%s/title.txt 2>/dev/null", uri, d, fmt, opt, d); o = run_out(cmd); } snprintf(cmd, sizeof cmd, "rm -rf %s", d); run(cmd);
		if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "sending to the printer failed"); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	reply_err(r->fd, 404, "unknown print action");
}

/* ------------------------------------------------------------- native apps (Flatpak)
 * Only apps on this list can be installed or started through rudolfd. They come from Flathub
 * and are installed system-wide into /var/lib/flatpak (the RUDOLFDATA partition), never shipped
 * on the disc. Sober is a closed-source runtime for Roblox by the Vinegar project. */
/* (1.6.1) Emu's native emulators, from Flathub: Flycast (Dreamcast, GPL-2.0) and Rosalie's Mupen GUI (Nintendo 64,
   GPL-3.0, Mupen64Plus); run with the game's file (native/run?file=), full screen on the graphics card */
static const char *const NATIVE_APPS[] = { "org.vinegarhq.Sober", "org.flycast.Flycast", "com.github.Rosalie241.RMG", NULL };
/* the command line an emulator takes a game with (after "flatpak run"): the library read-only, then the game */
static const char *native_game_args(const char *id)
{
	if (!strcmp(id, "org.flycast.Flycast")) return "--filesystem=/home/rudolf/Games:ro org.flycast.Flycast";
	/* (1.6.2) and it quits when the game ends (F12, its Shutdown): without --quit-after-emulation an empty window stayed */
	if (!strcmp(id, "com.github.Rosalie241.RMG")) return "--filesystem=/home/rudolf/Games:ro com.github.Rosalie241.RMG --fullscreen --nogui --quit-after-emulation";
	return NULL;
}
/* a game for it: a file in Emu's library (/home/rudolf/Games), by a plain path (no shell characters), really there */
static int native_game_ok(const char *f)
{
	if (!f || strncmp(f, "/home/rudolf/Games/", 19) || strstr(f, "/../") || strstr(f, "/./") || strlen(f) > 600) return 0;
	for (const char *c = f; *c; c++) if ((unsigned char)*c < 32 || strchr("\"'$`\\", *c)) return 0;
	char *rp = realpath(f, NULL); int ok = rp && !strncmp(rp, "/home/rudolf/Games/", 19); free(rp);
	struct stat st; return ok && !stat(f, &st) && S_ISREG(st.st_mode);
}
#ifndef FLATHUB_REPO
#define FLATHUB_REPO "https://dl.flathub.org/repo/flathub.flatpakrepo"
#endif
static int native_ok(const char *id)
{
	if (!id) return 0;
	for (int i = 0; NATIVE_APPS[i]; i++) if (!strcmp(id, NATIVE_APPS[i])) return 1;
	return 0;
}
/* The app is started with setsid; that process becomes bubblewrap (the sandbox monitor) and lives
 * until the app exits, so its pid (recorded at start) tells whether the app is running. */
static int native_pid(void)
{
	char *t = slurp(RUN "/native.pid", NULL);
	int pid = t ? atoi(t) : 0; free(t);
	if (pid <= 1 || kill(pid, 0)) return 0;
	char path[64], cl[256] = {0}; snprintf(path, sizeof path, "/proc/%d/cmdline", pid);
	int f = open(path, O_RDONLY); if (f < 0) return 0;
	ssize_t n = read(f, cl, sizeof cl - 1); close(f);
	for (ssize_t i = 0; i < n; i++) if (!cl[i]) cl[i] = ' ';
	return strstr(cl, "bwrap") || strstr(cl, "flatpak") || strstr(cl, "su ") ? pid : 0;
}
static void api_native_status(struct req *r)
{
	char *id = qparam(r->query, "id");
	str s = {0};
	int fp = !access("/usr/bin/flatpak", X_OK), persist = !access(RUN "/persistent", F_OK);
	sadd(&s, "{\"ok\":true,\"flatpak\":%s,\"persistent\":%s,\"gpu\":", fp ? "true" : "false", persist ? "true" : "false");
	char *g = slurp(RUN "/gpu", NULL); if (g) { char *nl = strchr(g, '\n'); if (nl) *nl = 0; } sjson(&s, g ? g : ""); free(g);
	struct statvfs v; long long freeb = statvfs("/var/lib/flatpak", &v) ? 0 : (long long)v.f_bavail * v.f_frsize;
	sadd(&s, ",\"free\":%lld", freeb);
	if (fp && native_ok(id)) {
		char cmd[256]; snprintf(cmd, sizeof cmd, "flatpak info --system %s 2>/dev/null | sed -n 's/^ *Version: //p;s/^ *Installed: //p'", id);
		char *o = run_out(cmd);
		sadd(&s, ",\"installed\":%s,\"info\":", o && *o ? "true" : "false"); sjson(&s, o ? o : ""); free(o);
		sadd(&s, ",\"running\":%s", native_pid() ? "true" : "false");
	}
	sadd(&s, "}");
	reply_json(r->fd, &s);
}
static void api_native(struct req *r, const char *what)
{
	char *id = qparam(r->query, "id");
	if (!native_ok(id)) { reply_err(r->fd, 400, "this app is not available"); return; }
	if (access("/usr/bin/flatpak", X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no Flatpak support"); return; }
	char cmd[2048];
	if (!strcmp(what, "install") || !strcmp(what, "update") || !strcmp(what, "uninstall")) {
		if (access(RUN "/persistent", F_OK)) { reply_err(r->fd, 409, "install Rudolf OS (or add a RUDOLFDATA partition) first: apps need somewhere to be kept"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		if (!strcmp(what, "install"))
			snprintf(cmd, sizeof cmd, "sh -c 'set -e; echo \"Adding the Flathub app source...\"; flatpak remotes --system --columns=name | grep -qx flathub || flatpak remote-add --system flathub " FLATHUB_REPO "; "
				"echo \"Downloading %s and its runtime (this can take a while)...\"; " FP_INSTALL "; /usr/lib/rudolf/appprogress %s || true'", id, id, id);   /* (1.6.2 Part 25b) */
		else if (!strcmp(what, "update"))
			snprintf(cmd, sizeof cmd, "sh -c 'set -e; flatpak update --system -y --noninteractive; echo Done.'");
		else
			snprintf(cmd, sizeof cmd, "sh -c 'set -e; flatpak uninstall --system -y --noninteractive %s; flatpak uninstall --system -y --noninteractive --unused; echo Done.'", id);
		start_job(what, cmd);
		reply_ok(r->fd, "started");
		return;
	}
	if (!strcmp(what, "run")) {
		/* started as the desktop user with the session's display and buses; rudolf-display shows it full screen */
		/* (1.6.1) an emulator with a game from Emu's library: file=PATH */
		char *game = qparam(r->query, "file"); char what2[800]; int game_run = game && *game; const char *ga = NULL;
		if (game_run) {
			ga = native_game_args(id);
			/* (1.6.2) qparam's value is one of its own buffers, never freed: 1.6.1 freed it, and rudolfd ended
			   ("free(): invalid pointer") on every N64 or Dreamcast game started (emunat162_t.py) */
			if (!ga || !native_game_ok(game)) { reply_err(r->fd, 400, "that game cannot be opened (it must be in the game library)"); return; }
			snprintf(what2, sizeof what2, "%s \"%s\"", ga, game);
		} else snprintf(what2, sizeof what2, "%s", id);
		char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae);   /* 1.5.9 (15.3) */
		/* (1.6.2) an emulator is set up first, as the player (emu-native-setup: Rosalie's Mupen GUI's controller); and
		   the sandbox ends with su (--die-with-parent): su puts the app in a session of its own, so native/stop's
		   signals reached su and Flatpak's first bwrap only, and the app itself (bwrap's second process) ran on */
		snprintf(cmd, sizeof cmd, "setsid su -s /bin/sh %s -c 'set -a; . %s; set +a; %s%s%sexec flatpak run --die-with-parent %s' "
			"</dev/null >>" RUN "/native.log 2>&1 & echo $! > " RUN "/native.pid", au, ae, game_run ? "/usr/lib/rudolf/emu-native-setup " : "", game_run ? id : "", game_run ? "; " : "", what2);
		if (native_pid()) { wm_put("game"); reply_ok(r->fd, "already running"); return; }
		{ char chk[160]; snprintf(chk, sizeof chk, "flatpak info --system %s >/dev/null 2>&1", id);
		  if (run(chk)) { reply_err(r->fd, 404, "this app is not installed"); return; } }
		/* 1.6.4 (Part 11, item 5, step 2): an account's through rudolf-launchd, outside rudolfd's filters (Proton's wineserver,
		   an emulator), no shell: the set-up first (waited for, as the shell's `;` did), then Flatpak in a session of its own
		   (the launcher's setsid: its pid is its group's, which native/stop signals), its pid in native.pid as $! was. The
		   desktop's own user (nobody signed in) as before. */
		unsigned lu = ld_acct_uid(au);
		/* 1.6.4 (the owner, 2026-12-23): where this start's lines begin in the log, for Emu to say why a game did not start */
		{ FILE *lf = fopen(RUN "/native.log", "ae"); if (lf) { fprintf(lf, "\n== rudolfd starts %s ==\n", id); fclose(lf); } }
		if (lu) {
			if (game_run) { const char *sv[] = { "/usr/lib/rudolf/emu-native-setup", id, NULL }; ld_run(lu, "emu-setup", sv, ae, RUN "/native.log", 20000, 1); }
			char wb[800]; snprintf(wb, sizeof wb, "%s", game_run ? ga : id);
			const char *av[24]; int n = 0; av[n++] = "/usr/bin/flatpak"; av[n++] = "run"; av[n++] = "--die-with-parent";
			for (char *sp = NULL, *t = strtok_r(wb, " ", &sp); t && n < 21; t = strtok_r(NULL, " ", &sp)) av[n++] = t;   /* (native_game_args' words: no quotes in them) */
			if (game_run) av[n++] = game;   /* (one argument, as "%s" was: native_game_ok lets no quote, $, backquote or backslash in it) */
			av[n] = NULL;
			pid_t pid = ld_spawn(lu, "native", av, ae, NULL, RUN "/native.log");
			if (pid <= 0) { reply_err(r->fd, 500, "the app could not be started"); return; }
			char pb[24]; snprintf(pb, sizeof pb, "%d\n", (int)pid); write_str(RUN "/native.pid", pb);
		} else run(cmd);
		wm_put("game");
		reply_ok(r->fd, "started");
		return;
	}
	if (!strcmp(what, "size")) { snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/appsize.sh %s 2>/dev/null", id); reply_cmd_json(r, cmd, "the download size is not known"); return; }
	if (!strcmp(what, "show")) { wm_put("game"); reply_ok(r->fd, "ok"); return; }
	if (!strcmp(what, "stop")) { int pid = native_pid(); if (pid) { kill(-pid, SIGTERM); kill(pid, SIGTERM); } wm_put("desktop"); reply_ok(r->fd, pid ? "stopped" : "not running"); return; }
	if (!strcmp(what, "log")) { char *l = slurp(RUN "/native.log", NULL); str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, l ? (strlen(l) > 8000 ? l + strlen(l) - 8000 : l) : ""); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return; }
	reply_err(r->fd, 404, "unknown action");
}


/* ------------------------------------------------------------- packages (rpk)
 * rpk does the work (see rpk.c); rudolfd starts it as a job for long tasks, runs programs from
 * packages as the desktop user, and serves web-app packages from /pkg/<name>/www/. */
static int pkg_names_ok(const char *s)
{
	if (!s || !*s || strlen(s) > 400) return 0;
	for (const char *b = s; *s; s++) {
		if (!islower((unsigned char)*s) && !isdigit((unsigned char)*s) && !strchr("-_,", *s)) return 0;
		if ((*s == '-' || *s == '_') && (s == b || s[-1] == ',')) return 0;   /* (1.6.5 Part 14: each name begins with a letter or a digit, as rpk's own rule says) */
	}
	return 1;
}
static void b64(str *s, const unsigned char *d, size_t n)
{
	static const char T[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	char q[5] = {0};
	for (size_t i = 0; i < n; i += 3) {
		unsigned v = d[i] << 16 | (i + 1 < n ? d[i + 1] << 8 : 0) | (i + 2 < n ? d[i + 2] : 0);
		q[0] = T[v >> 18 & 63]; q[1] = T[v >> 12 & 63]; q[2] = i + 1 < n ? T[v >> 6 & 63] : '='; q[3] = i + 2 < n ? T[v & 63] : '=';
		sadd(s, "%s", q);
	}
}
/* ------------------------------------------------------------- Emu's game library (/home/rudolf/Games)
 * games/info: folders made, space used and free; games/import: copy games in (games-import.sh, a job). */
static int gf_mine(char *nm, size_t n);   /* rudolfd-games.inc (1.6.4 Part 20, item 1) */
static void gf_fix_shared(void);
static char *gf_move_state(void);
static void api_games(struct req *r, const char *what)
{
	/* (1.6.4 Part 20, item 1) the signed-in account's own library (~/Games, bound here: rudolfd-games.inc), changed as its user and
	   never as root; or the shared one (Guest, nobody, an account that has not moved yet), the rudolf group's, which every account's
	   user is in. The shared one's owners and modes are set only where they are not right (a file's change time tells the clean-up
	   whether it came after the last account moved) */
	char own[32]; int mine = gf_mine(own, sizeof own);
	if (mine < 0) { reply_err(r->fd, 409, "your Games folder could not be opened as the game library: is something else in your home called Games?"); return; }
	if (!strcmp(what, "info")) {
		static const char DIRS[] = "cd /home/rudolf/Games && mkdir -p GB NES/Saves NES/States SNES/Saves SNES/States DS/Saves DS/States DC N64 MD/Saves MD/States PS1/Saves PS1/States PS1/BIOS";   /* (1.6.1: Dreamcast, N64, Genesis, PlayStation; 1.6.4: NES) */
		char c[400]; if (!mine) { mkdir("/home/rudolf", 0755); mkdir("/home/rudolf/Games", 02775); gf_fix_shared(); }
		else {
			unsigned lu = ld_acct_uid(own);
			if (lu) {   /* (1.6.4 Part 11, item 5, step 2: through rudolf-launchd, no shell: `cd` is its working folder, umask 022 its) */
				static const char *const MK[] = { "/bin/mkdir", "-p", "GB", "NES/Saves", "NES/States", "SNES/Saves", "SNES/States", "DS/Saves", "DS/States", "DC", "N64", "MD/Saves", "MD/States", "PS1/Saves", "PS1/States", "PS1/BIOS", NULL };
				ld_env e; ld_env_build(&e, NULL); int in = ld_nul(0), out = ld_nul(1); ld_proc p; char why[300];
				if (in >= 0 && out >= 0 && !ld_start(lu, "games-dirs", MK, (const char *const *)e.v, "/home/rudolf/Games", in, out, out, &p, why, sizeof why)) ld_reap(&p, 30000, 1);
				ld_env_free(&e); if (in >= 0) close(in); if (out >= 0) close(out);
			} else { snprintf(c, sizeof c, "su -s /bin/sh %s -c 'umask 022; %s'", own, DIRS); run(c); }
		}
		char *u = run_out("du -sk /home/rudolf/Games 2>/dev/null | cut -f1"); trim(u);
		struct statvfs v; long long fr = statvfs("/home/rudolf/Games", &v) ? 0 : (long long)v.f_bavail * v.f_frsize;
		str s = {0}; sadd(&s, "{\"ok\":true,\"used\":%lld,\"free\":%lld,\"persistent\":%s,\"own\":%s", atoll(u) * 1024, fr, access(RUN "/persistent", F_OK) ? "false" : "true", mine ? "true" : "false");
		{ char *mv = mine ? NULL : gf_move_state(); if (mv && *mv == '{') sadd(&s, ",\"move\":%s", mv); free(mv); }   /* (the move into the home under way, or why it failed) */
		sadd(&s, "}"); free(u); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "import")) {
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		if (!r->body || !r->blen || r->blen > 65536) { reply_err(r->fd, 400, "choose some games"); return; }
		/* every line must be a path the file endpoints may read */
		char *b = malloc(r->blen + 1); memcpy(b, r->body, r->blen); b[r->blen] = 0;
		for (char *sv, *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) if (*l && !safe_media_path(l)) { free(b); reply_err(r->fd, 403, "games can be added from USB drives and the shared folders only"); return; }
		free(b);
		unlink(RUN "/games.list");
		int f = open(RUN "/games.list", O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); reply_err(r->fd, 500, "could not write the request"); return; }
		if (mine) {   /* (1.6.4 Part 20: as the account's user, so nothing in its folder leads root anywhere, and a sign-out ends it) */
			struct passwd *pw = getpwnam(own); if (!pw || fchown(f, pw->pw_uid, pw->pw_gid)) { close(f); reply_err(r->fd, 500, "could not write the request"); return; }
			close(f);
			unsigned lu = ld_acct_uid(own);
			if (lu) {   /* (1.6.4 Part 11, item 5, step 2: through rudolf-launchd, no shell) */
				static const char *const AV[] = { "/usr/lib/rudolf/games-import.sh", RUN "/games.list", NULL }, *const EX[] = { "GAMES_TMP=/home/rudolf/Games/.unzip", NULL };
				start_job_as("games-import", lu, AV, EX);
			} else {
				char c[300]; snprintf(c, sizeof c, "su -s /bin/sh %s -c 'umask 022; GAMES_TMP=/home/rudolf/Games/.unzip exec /usr/lib/rudolf/games-import.sh " RUN "/games.list'", own);
				start_job("games-import", c);
			}
		} else { close(f); start_job("games-import", "/usr/lib/rudolf/games-import.sh " RUN "/games.list"); }
		reply_ok(r->fd, "started"); return;
	}
	reply_err(r->fd, 404, "unknown games action");
}
/* ------------------------------------------------------------- Debian 13 (rudolf-debian) and its terminal
 * The terminal is a long-poll: term/read waits up to 20 s for output; term/write sends keys. */
#ifndef DEBIAN_BIN
#define DEBIAN_BIN "/usr/bin/rudolf-debian"   /* (a host test gives a stand-in: debtools163_t.sh) */
#endif
static int term_id_ok(const char *id) { if (!id || !*id || strlen(id) > 32) return 0; for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c)) return 0; return 1; }
static int term_conn(const char *id)
{
	int s = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0); if (s < 0) return -1;
	struct sockaddr_un a = {.sun_family = AF_UNIX}; snprintf(a.sun_path, sizeof a.sun_path, "/run/rudolf/term/%s.sock", id);
	if (connect(s, (struct sockaddr *)&a, sizeof a)) { close(s); return -1; }
	struct timeval tv = {30, 0}; setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
	return s;
}
static size_t read_all(int s, unsigned char **out)
{
	size_t cap = 65536, n = 0; unsigned char *b = malloc(cap); ssize_t r;
	while ((r = read(s, b + n, cap - n)) > 0) { n += r; if (n == cap) { cap *= 2; b = realloc(b, cap); } }
	*out = b; return n;
}
static void spawn_debian(char *const argv[])
{
	pid_t p = fork();
	if (!p) { int n = open("/dev/null", O_RDWR); dup2(n, 0); dup2(n, 1); dup2(n, 2); execv(DEBIAN_BIN, argv); _exit(127); }
	if (p > 0) waitpid(p, NULL, 0);
}
/* 1.6.5: what rudolf-debian says (its errors too), its arguments as they are: no shell */
static char *debian_out(char *const argv[])
{
	str s = {0}; sadd(&s, "%s", ""); int pf[2]; if (pipe2(pf, O_CLOEXEC)) return s.b;
	pid_t p = fork();
	if (!p) { int n = open("/dev/null", O_RDWR); if (n >= 0) dup2(n, 0); dup2(pf[1], 1); dup2(pf[1], 2); execv(DEBIAN_BIN, argv); _exit(127); }
	close(pf[1]); char b[4096]; ssize_t k;
	while (p > 0 && ((k = read(pf[0], b, sizeof b - 1)) > 0 || (k < 0 && errno == EINTR))) if (k > 0) { b[k] = 0; sadd(&s, "%s", b); }
	close(pf[0]); if (p > 0) waitpid(p, NULL, 0);
	return s.b;
}
/* 1.6.3: rudolf-debian's own words when it refuses a launch (Wine's loader started with no file says what to choose),
   for the page to show in place of a program's own error. Its stderr goes to a file of ours -- a pipe would wait for
   whatever else still holds it -- and a status other than 0 means it did not start. Answers 1 when it did not. */
static int spawn_debian_why(char *const argv[], char *why, size_t n)
{
	why[0] = 0;
	char tp[] = RUN "/deblaunch.XXXXXX"; int f = mkstemp(tp);
	if (f < 0) { spawn_debian(argv); return 0; }   /* (nowhere to keep its words: as before) */
	pid_t p = fork();
	if (!p) {
		dup2(f, 2);
		int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); }
		execv(DEBIAN_BIN, argv); _exit(127);
	}
	int st = 1; if (p > 0) waitpid(p, &st, 0); else st = 1;
	close(f);
	int bad = p < 0 || !WIFEXITED(st) || WEXITSTATUS(st);
	if (bad) { int r = open(tp, O_RDONLY | O_CLOEXEC); if (r >= 0) { ssize_t k = read(r, why, n - 1); close(r); why[k > 0 ? k : 0] = 0; } trim(why); }
	unlink(tp);
	return bad ? 1 : 0;
}
/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 9: File Explorer's Open in Terminal): the folder in term/open's body, B, as Debian names it (OUT). Only where
   Debian's user is at home already: the signed-in account's own folder, by either of its names (rudolfd-users.inc); without a Linux user of its own, the
   folders rudolfd binds for Linux apps. 0: not one of those, or not a plain whole path (no "." or "..", no empty name). Whether it is there, and may be
   opened, the kernel says when Debian's user goes there. Any other byte is a name's: nothing here goes through a shell */
static int au_term_dir(const char *in, char *out, size_t n);   /* rudolfd-users.inc */
static int term_folder(const char *b, size_t bn, char *out, size_t n)
{
	char in[PATH_MAX]; if (!bn || bn >= sizeof in || b[0] != '/' || memchr(b, 0, bn)) return 0;
	memcpy(in, b, bn); in[bn] = 0;
	for (const char *s = in; *s; ) { size_t l = strcspn(++s, "/"); if (!l || (l == 1 && s[0] == '.') || (l == 2 && s[0] == '.' && s[1] == '.')) return 0; s += l; }
	return au_term_dir(in, out, n);
}
static void api_term(struct req *r, const char *what)
{
	if (access(DEBIAN_BIN, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no Linux terminal"); return; }
	if (!strcmp(what, "open")) {
		static const char A[] = "abcdefghijklmnopqrstuvwxyz0123456789"; char id[16]; unsigned char rb[12];
		int f = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (f < 0 || read(f, rb, sizeof rb) != sizeof rb) { if (f >= 0) close(f); reply_err(r->fd, 500, "no randomness"); return; } close(f);
		for (int i = 0; i < 12; i++) id[i] = A[rb[i] % 36]; id[12] = 0;
		/* (1.6.5: the folder to start in, the body; one argument of rudolf-debian's, no shell between) */
		char dir[PATH_MAX + 16] = ""; if (r->blen && !term_folder(r->body, r->blen, dir, sizeof dir)) { reply_err(r->fd, 409, "Linux cannot reach this folder"); return; }
		char a0[] = "rudolf-debian", a1[] = "pty", a3[] = "--cwd"; char *argv[] = { a0, a1, id, *dir ? a3 : NULL, dir, NULL };
		char *o = debian_out(argv); trim(o);
		if (strcmp(o, id)) { reply_err(r->fd, 500, *o ? o : "the terminal did not start"); free(o); return; }
		free(o); str s = {0}; sadd(&s, "{\"ok\":true,\"id\":\"%s\"}", id); reply_json(r->fd, &s); return;
	}
	char id[40]; const char *iq = qparam(r->query, "id");
	if (!term_id_ok(iq)) { reply_err(r->fd, 400, "bad terminal"); return; }
	snprintf(id, sizeof id, "%s", iq);
	int s = term_conn(id);
	if (s < 0) { str j = {0}; sadd(&j, "{\"ok\":true,\"gone\":true}"); reply_json(r->fd, &j); return; }
	char line[96];
	if (!strcmp(what, "read")) {
		/* qparam returns one shared buffer: take each value before asking for the next */
		const char *o = qparam(r->query, "off"); long long off = o ? atoll(o) : 0;
		const char *w = qparam(r->query, "wait"); int wt = w ? atoi(w) : 20;
		snprintf(line, sizeof line, "R %lld %d\n", off, wt); send_all(s, line, strlen(line));
		unsigned char *b; size_t n = read_all(s, &b); close(s);
		unsigned char *nl = memchr(b, '\n', n); str j = {0};
		if (!nl) sadd(&j, "{\"ok\":true,\"off\":%lld,\"data\":\"\"}", off);
		else if (b[0] == 'X') sadd(&j, "{\"ok\":true,\"exit\":%d}", atoi((char *)b + 2));
		else { *nl = 0; char *bz = strchr((char *)b, ' ');   /* (1.6.4: "OFFSET BUSY": a command running in the shell, rudolf-debian's t_fg) */
			sadd(&j, "{\"ok\":true,\"off\":%lld,\"busy\":%s,\"data\":\"", atoll((char *)b), bz && bz[1] == '1' ? "true" : "false"); b64(&j, nl + 1, n - (nl + 1 - b)); sadd(&j, "\"}"); }
		free(b); reply_json(r->fd, &j); return;
	}
	if (!strcmp(what, "write")) {
		if (r->blen > 65536) { close(s); reply_err(r->fd, 413, "too much input"); return; }
		snprintf(line, sizeof line, "W %zu\n", r->blen); send_all(s, line, strlen(line)); if (r->blen) send_all(s, r->body, r->blen);
	} else if (!strcmp(what, "resize")) {
		const char *rw = qparam(r->query, "rows"); int rows = rw ? atoi(rw) : 0;
		const char *cl = qparam(r->query, "cols"); int cols = cl ? atoi(cl) : 0;
		snprintf(line, sizeof line, "S %d %d\n", rows, cols); send_all(s, line, strlen(line));
	} else if (!strcmp(what, "close")) send_all(s, "K\n", 2);
	else { close(s); reply_err(r->fd, 404, "unknown terminal action"); return; }
	char ok[8]; if (read(s, ok, sizeof ok) < 0) {} close(s); reply_ok(r->fd, "ok");
}
static int home_linux_path(const char *in, char *out, size_t n);   /* rudolfd-home.inc */
/* 1.5.6: Debian is in the encrypted folder (/persist/debian a link into it) and the folder is not open yet: before
   sign-in it looked not installed, and the desktop dropped its apps (Starport GE's icon on the Vivobook, after #168
   brought back Discord's and Steam's). Until it is open, the status, the apps and their icons say "locked". */
static int debian_locked(void)
{
	struct stat l, t;
	return !lstat(PERSIST "/debian", &l) && S_ISLNK(l.st_mode) && stat(PERSIST "/debian", &t);
}

/* 1.6.5: a program's icon, opened: a picture by its name, a regular file, and in one of the icons' own places as it really is. Icon themes
   are full of links, so they are followed, but the folders are ones a program of the account's (or of Debian's) writes in and rudolfd opens
   as root: where a link ends is asked of the kernel, of the file held open, and only that file is read. In the account's home a link may also
   lead to another picture of its own (icons kept in a folder of the person's), never to what is locked there (fsu_home_locked). */
static int au_home_has(const char *p, const char *sub);   /* rudolfd-users.inc */
static int fsu_home_locked(const char *rel);   /* rudolfd-fsuser.inc */
static int au_home_rel(const char *p, const char **rel);
/* T, a file's real place, is below Debian's /usr: /persist/debian is itself a link when Debian is kept in the encrypted folder (debian_locked),
   so its real place is asked, never /usr's own (Debian's programs could make that a link). All of /usr: a package may keep its icon in
   /usr/lib and link to it from the theme (Mozilla's own Firefox does) */
static int deb_real(const char *t)
{
	char d[PATH_MAX]; if (!realpath(PERSIST "/debian", d)) return 0;
	size_t l = strlen(d); return !strncmp(t, d, l) && !strncmp(t + l, "/usr/", 5);
}
static int deb_icon_open(const char *pth)
{
	if (strncmp(mime(pth), "image/", 6)) return -1;
	int o = open(pth, O_PATH | O_CLOEXEC); if (o < 0) return -1;
	char l[64], t[PATH_MAX]; snprintf(l, sizeof l, "/proc/self/fd/%d", o); ssize_t n = readlink(l, t, sizeof t - 1); struct stat st; const char *rel;
	int ok = n > 0 && !fstat(o, &st) && S_ISREG(st.st_mode);
	if (ok) { t[n] = 0;
		ok = (deb_real(t) && !strncmp(mime(t), "image/", 6)) || !strncmp(t, "/home/rudolf/.local/share/icons/", 32)
			|| (au_home_rel(t, &rel) && !strncmp(mime(t), "image/", 6) && !fsu_home_locked(rel)); }
	int f = ok ? open(l, O_RDONLY | O_NONBLOCK | O_CLOEXEC) : -1; close(o); return f;
}
#include "rudolfd-debsvc.inc"   /* 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): Debian's services in Task Manager */
static void api_debian(struct req *r, const char *what)
{
	if (access(DEBIAN_BIN, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS cannot run Debian"); return; }
	if (!strncmp(what, "service", 7)) { api_debsvc(r, what + 7); return; }
	if ((!strcmp(what, "status") || !strcmp(what, "apps") || !strcmp(what, "icon") || !strcmp(what, "where")) && debian_locked()) { reply_err(r->fd, 423, "Debian is in the encrypted folder, which opens at sign-in"); return; }
	if (!strcmp(what, "status")) {
		const char *sz = qparam(r->query, "size");
		char *o = run_out(sz && !strcmp(sz, "1") ? DEBIAN_BIN " status --size 2>/dev/null" : DEBIAN_BIN " status 2>/dev/null");
		str s = {0}; sadd(&s, "{\"ok\":true");
		for (char *sv, *l = strtok_r(o, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			char *e = strchr(l, '='); if (!e) continue; *e = 0;
			int num = e[1] && strspn(e + 1, "0123456789") == strlen(e + 1);
			sadd(&s, ",\"%s\":", l); if (num) sadd(&s, "%s", e + 1); else sjson(&s, e + 1);
		}
		sadd(&s, ",\"scrcpy\":%s", access("/persist/debian/usr/bin/scrcpy", F_OK) ? "false" : "true");   /* 1.5.8: Phone screen */
		sadd(&s, ",\"job\":"); char *jn = slurp(RUN "/job.name", NULL); if (jn) trim(jn);
		sjson(&s, job_running() && jn ? jn : ""); free(jn); sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
	}
	/* 1.2.7: what Linux apps and the terminal need (rudolf-fscheck), as JSON strings */
	if (!strcmp(what, "check")) {
		char *o = run_out("/usr/bin/rudolf-fscheck 2>&1");
		str s = {0}; sadd(&s, "{\"ok\":true");
		for (char *sv, *l = strtok_r(o, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			char *e = strchr(l, '='); if (!e) continue; *e = 0;
			sadd(&s, ",\"%s\":", l); sjson(&s, e + 1);
		}
		sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "setup") || !strcmp(what, "passwd") || !strcmp(what, "update") || !strcmp(what, "remove") || !strcmp(what, "wine") || !strcmp(what, "scrcpy")) {
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		if (!strcmp(what, "setup") || !strcmp(what, "passwd")) {
			/* (1.6.5: the new password's first line, as rudolf-debian takes it, at least 8 characters: rudolf-pwlen.h) */
			char pl[201] = ""; if (r->body && r->blen <= 200) { memcpy(pl, r->body, r->blen); pl[r->blen] = 0; pl[strcspn(pl, "\n")] = 0; }
			int okl = pw_long(pl); explicit_bzero(pl, sizeof pl);
			if (!okl) { reply_err(r->fd, 400, r->body && r->blen > 200 ? "the password is too long" : PW_MIN_SAY); return; }
			unlink(RUN "/debian.pw");
			int f = open(RUN "/debian.pw", O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
			if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); reply_err(r->fd, 500, "could not write the request"); return; }
			close(f);
			/* 1.6.3 Part 33: the starting tools ticked on the setup page (?tools=ID,ID...): ids of rudolf-debian's one fixed
			   list (debian/tools), one a line in a file of their own; rudolf-debian refuses any that is not on it before setup
			   starts, and gives apt only the list's own package names. Checked here too: short words of [a-z0-9-] only. */
			const char *tl = !strcmp(what, "setup") ? qparam(r->query, "tools") : NULL; int tn = 0;
			if (tl && *tl) {
				char tb[600]; size_t k = 0; int bad = strlen(tl) > 400, wl = 0;
				for (const char *c = tl; !bad && *c; c++) {
					if (*c == ',') { if (!wl) bad = 1; tb[k++] = '\n'; wl = 0; tn++; continue; }
					if (!(islower((unsigned char)*c) || isdigit((unsigned char)*c) || *c == '-') || ++wl > 32) bad = 1; else tb[k++] = *c;
				}
				if (!bad && wl) { tb[k++] = '\n'; tn++; } else if (!wl) bad = 1;
				if (bad || tn > 16) { unlink(RUN "/debian.pw"); reply_err(r->fd, 400, "the starting tools are names from Debian's setup list"); return; }
				unlink(RUN "/debian.tools");
				int tf = open(RUN "/debian.tools", O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
				if (tf < 0 || write(tf, tb, k) != (ssize_t)k) { if (tf >= 0) close(tf); unlink(RUN "/debian.pw"); reply_err(r->fd, 500, "could not write the request"); return; }
				close(tf);
			}
			/* 1.3.0: passwd sets a new Linux password (the same file, the same checks) */
			if (!strcmp(what, "passwd")) start_job("debian-passwd", DEBIAN_BIN " passwd " RUN "/debian.pw");
			else if (tn) start_job("debian-setup", DEBIAN_BIN " setup " RUN "/debian.pw --tools " RUN "/debian.tools");
			else start_job("debian-setup", DEBIAN_BIN " setup " RUN "/debian.pw");
		} else if (!strcmp(what, "update")) start_job("debian-update", DEBIAN_BIN " update");
		else if (!strcmp(what, "wine")) start_job("debian-wine", DEBIAN_BIN " wine");   /* 1.4.9: Settings > Apps > Linux > Install Wine */
		/* 1.5.8 (plan 7.2): Phone screen: scrcpy and adb from Debian (a few MB) */
		else if (!strcmp(what, "scrcpy")) { if (access("/persist/debian/.rudolf-ready", F_OK)) { reply_err(r->fd, 409, "set up Linux (Debian) first"); return; }
			start_job("debian-scrcpy", DEBIAN_BIN " run --root -- sh -c 'apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y scrcpy adb'"); }
		else start_job("debian-remove", DEBIAN_BIN " remove");
		reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "apps")) { reply_cmd_json(r, DEBIAN_BIN " apps 2>/dev/null", "could not list the Debian apps"); return; }
	/* 1.6.3 Part 33: the starting tools Debian's setup can install (rudolf-debian's one fixed list), for the setup page */
	if (!strcmp(what, "tools")) { reply_cmd_json(r, DEBIAN_BIN " tools 2>/dev/null", "could not list the starting tools"); return; }
	if (!strcmp(what, "where")) { const char *id = qparam(r->query, "id"); int ok = id && *id && strlen(id) < 200 && id[0] != '-' && id[0] != '.';
		for (const char *c = id; ok && *c; c++) if (!isalnum((unsigned char)*c) && !strchr("._-+", *c)) ok = 0;
		if (!ok) { reply_err(r->fd, 400, "bad program"); return; }
		char c[400]; snprintf(c, sizeof c, "/usr/lib/rudolf/appwhere debian '%s' 2>/dev/null", id); reply_cmd_json(r, c, "could not find the program"); return; }
	/* 1.5.6: installing a package from a file (the installation wizard): what it is, then installing it as a job.
	   Only a file among the person's own; the name may not hold a quote (it goes into a shell command). (1.6.5: whatever its
	   name ends in, a download's can be cut off: dpkg-deb says what it is, and refuses what is no package) */
	if (!strcmp(what, "debinfo") || !strcmp(what, "deb")) {
		/* 1.5.6: a file in the signed-in account's folder is given by the name Linux sees it under */
		char lp[1000]; const char *f = qparam(r->query, "file"); if (f && home_linux_path(f, lp, sizeof lp)) f = lp;
		size_t l = f ? strlen(f) : 0;
		if (!f || strncmp(f, "/home/rudolf/", 13) || strstr(f, "/../") || strpbrk(f, "'\n\\") || l < 15 || l > 900) { reply_err(r->fd, 400, "Linux cannot reach this file: move it into your Downloads or Documents"); return; }
		char cmd[1100];
		if (!strcmp(what, "debinfo")) {
			snprintf(cmd, sizeof cmd, DEBIAN_BIN " debinfo '%s' 2>&1", f);
			char *o = run_out(cmd); if (!o) { reply_err(r->fd, 500, "could not read the package"); return; }
			str s = {0}; sadd(&s, "{\"ok\":true"); int got = 0;
			for (char *sv, *ln = strtok_r(o, "\n", &sv); ln; ln = strtok_r(NULL, "\n", &sv)) {
				if (*ln == ' ') continue;   /* the description's further lines */
				char *e = strstr(ln, ": "); if (!e || e == ln || e - ln > 30) continue; *e = 0;
				const char *k = !strcmp(ln, "Package") ? "package" : !strcmp(ln, "Version") ? "version" : !strcmp(ln, "Architecture") ? "arch" : !strcmp(ln, "Maintainer") ? "maintainer" : !strcmp(ln, "Installed-Size") ? "size" : !strcmp(ln, "Description") ? "description" : NULL;
				if (!k) continue; sadd(&s, ",\"%s\":", k); sjson(&s, e + 2); got++;
			}
			sadd(&s, "}");
			if (!got) { free(s.b); reply_err(r->fd, 422, "this file is not a Debian package that can be read"); free(o); return; }
			free(o); reply_json(r->fd, &s); return;
		}
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		snprintf(cmd, sizeof cmd, DEBIAN_BIN " deb '%s'", f); start_job("debian-deb", cmd);
		reply_ok(r->fd, "started"); return;
	}
	/* 1.6.5: Uninstall of an app of Debian's, by its launcher's ID: its package and what goes with it (uninfo), then its removal as a job */
	if (!strcmp(what, "uninfo") || !strcmp(what, "undeb")) {
		const char *q = qparam(r->query, "id"); char id[220] = "", cmd[400]; if (q) snprintf(id, sizeof id, "%s", q);
		if (!*id || *id == '-' || *id == '.' || strlen(id) > 200 || strspn(id, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-+") != strlen(id)) { reply_err(r->fd, 400, "bad app"); return; }
		if (!strcmp(what, "uninfo")) {
			snprintf(cmd, sizeof cmd, DEBIAN_BIN " uninfo '%s' 2>&1", id); char *o = run_out(cmd); if (!o) { reply_err(r->fd, 500, "could not look the program up"); return; }
			str s = {0}, al = {0}; char why[300] = "could not look the program up"; int got = 0;
			for (char *sv, *ln = strtok_r(o, "\n", &sv); ln; ln = strtok_r(NULL, "\n", &sv)) {
				if (!strncmp(ln, "package ", 8)) { sadd(&s, "{\"ok\":true,\"package\":"); sjson(&s, ln + 8); got = 1; }
				else if (!strncmp(ln, "also ", 5)) { if (al.n) sadd(&al, ","); sjson(&al, ln + 5); }
				else if (!strncmp(ln, "rudolf-debian: ", 15)) snprintf(why, sizeof why, "%s", ln + 15);
			}
			free(o); if (!got) { free(s.b); free(al.b); reply_err(r->fd, 409, why); return; }
			sadd(&s, ",\"also\":[%s]}", al.b ? al.b : ""); free(al.b); reply_json(r->fd, &s); return;
		}
		const char *aq = qparam(r->query, "also"); int also = aq && *aq && strspn(aq, "0123456789") == strlen(aq) && strlen(aq) < 5 ? atoi(aq) : -1;
		if (also < 0) { reply_err(r->fd, 400, "what goes with it was not said"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		snprintf(cmd, sizeof cmd, DEBIAN_BIN " undeb '%s' %d", id, also); start_job("debian-undeb", cmd);
		reply_ok(r->fd, "started"); return;
	}
	/* 1.5.7: the installation wizard for .AppImage and .bin/.run files: run one (as the user, in Debian), or put it
	   in the Start menu. Only a file of that kind among the person's own (Linux's name for it) */
	if (!strcmp(what, "runfile") || !strcmp(what, "keepfile")) {
		char lp[1000], fc[1100] = ""; const char *f = qparam(r->query, "file"); if (f) snprintf(fc, sizeof fc, "%s", f);
		if (*fc && home_linux_path(fc, lp, sizeof lp)) snprintf(fc, sizeof fc, "%s", lp);
		size_t l = strlen(fc); const char *kq = qparam(r->query, "kind"); char kind[12]; snprintf(kind, sizeof kind, "%s", kq ? kq : "");
		int ai = l > 9 && !strcasecmp(fc + l - 9, ".AppImage"), bin = l > 4 && (!strcasecmp(fc + l - 4, ".bin") || !strcasecmp(fc + l - 4, ".run"));
		if (strcmp(what, "keepfile")) { if (strcmp(kind, ai ? "appimage" : "bin")) { reply_err(r->fd, 400, "bad kind"); return; } }
		if ((!ai && !bin) || strncmp(fc, "/home/rudolf/", 13) || strstr(fc, "/../") || strpbrk(fc, "\n\r")) { reply_err(r->fd, 400, "Linux cannot reach this file: move it into your Downloads or Documents"); return; }
		if (access("/persist/debian/.rudolf-ready", F_OK)) { reply_err(r->fd, 409, "set up Linux (Debian) first: open Terminal and choose Linux"); return; }
		char a0[] = "rudolf-debian", a1[16], a2[1100], a3[160];
		if (!strcmp(what, "runfile")) { snprintf(a1, sizeof a1, "runfile"); snprintf(a2, sizeof a2, "%s", kind); snprintf(a3, sizeof a3, "%s", ""); 
			char fb[1100]; snprintf(fb, sizeof fb, "%s", fc); char *argv[] = {a0, a1, a2, fb, NULL}; spawn_debian(argv); reply_ok(r->fd, "started"); return; }
		const char *nq = qparam(r->query, "name"); snprintf(a3, sizeof a3, "%s", nq && *nq ? nq : "Program");
		snprintf(a1, sizeof a1, "keepfile"); snprintf(a2, sizeof a2, "%s", fc);
		char *argv[] = {a0, a1, a2, a3, NULL};
		pid_t p = fork();
		if (!p) { int n = open("/dev/null", O_RDWR); dup2(n, 0); dup2(n, 1); dup2(n, 2); execv(DEBIAN_BIN, argv); _exit(127); }
		int st = 1; if (p > 0) waitpid(p, &st, 0);
		if (p < 0 || !WIFEXITED(st) || WEXITSTATUS(st)) { reply_err(r->fd, 500, "it could not be put in the Start menu"); return; }
		reply_ok(r->fd, "kept"); return;
	}
	/* 1.6.4 (the owner's ThinkPad, 2026-12-19): whether a launcher's program is there (rudolf-debian check: read from
	   outside, nothing started or written), so the desktop can show a launcher whose program is gone greyed out.
	   The answer is one word: there, missing or unknown. */
	if (!strcmp(what, "check")) {
		const char *q1 = qparam(r->query, "id"); char idb[220] = ""; if (q1) snprintf(idb, sizeof idb, "%s", q1);
		if (!*idb || strlen(idb) > 200 || strspn(idb, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-+") != strlen(idb)) { reply_err(r->fd, 400, "bad app"); return; }
		int pf[2]; if (pipe2(pf, O_CLOEXEC)) { reply_err(r->fd, 500, "could not check"); return; }
		char a0[] = "rudolf-debian", a1[] = "check"; char *argv[] = {a0, a1, idb, NULL};
		pid_t p = fork();
		if (!p) { int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 2); } dup2(pf[1], 1); execv(DEBIAN_BIN, argv); _exit(127); }
		close(pf[1]); char out[32] = ""; size_t got = 0;
		if (p > 0) { ssize_t k; while (got < sizeof out - 1 && (k = read(pf[0], out + got, sizeof out - 1 - got)) > 0) got += (size_t)k; }
		close(pf[0]); out[got] = 0; int st = 1; if (p > 0) waitpid(p, &st, 0);
		char *nl = strchr(out, '\n'); if (nl) *nl = 0;
		if (p < 0 || !WIFEXITED(st) || WEXITSTATUS(st)) { reply_err(r->fd, 404, "no such app"); return; }
		if (strcmp(out, "there") && strcmp(out, "missing") && strcmp(out, "unknown")) snprintf(out, sizeof out, "unknown");
		reply_ok(r->fd, out); return;
	}
	if (!strcmp(what, "launch")) {
		char idc[220] = "", filec[1100] = ""; const char *q1 = qparam(r->query, "id"); if (q1) snprintf(idc, sizeof idc, "%s", q1);
		const char *q2 = qparam(r->query, "file"); if (q2) snprintf(filec, sizeof filec, "%s", q2);
		{ char lp[1000]; if (*filec && home_linux_path(filec, lp, sizeof lp)) snprintf(filec, sizeof filec, "%s", lp); }   /* 1.5.6 */
		const char *id = idc, *file = filec;
		if (!*id || strlen(id) > 200 || strspn(id, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-+") != strlen(id)) { reply_err(r->fd, 400, "bad app"); return; }
		if (file && *file && (strncmp(file, "/home/rudolf/", 13) || strstr(file, "/../"))) { reply_err(r->fd, 400, "bad file"); return; }
		char a0[] = "rudolf-debian", a1[] = "launch"; char idb[220], fb[1100]; snprintf(idb, sizeof idb, "%s", id); snprintf(fb, sizeof fb, "%s", file ? file : "");
		/* 1.6.0: or a link of the app's own scheme (the body): its argument, as a file's would be */
		char *lk = NULL;
		if (!*fb && qparam(r->query, "link")) {
			if (!r->body || !link_ok(r->body, r->blen) || !(lk = strndup(r->body, r->blen))) { reply_err(r->fd, 400, "not a link an app can be given"); return; }
		}
		char *argv[] = {a0, a1, idb, lk ? lk : *fb ? fb : NULL, NULL};
		/* (1.6.3: a refusal of rudolf-debian's own is the page's answer, which shows it) */
		char why[600] = ""; int bad = spawn_debian_why(argv, why, sizeof why);
		free(lk);
		if (bad) { reply_err(r->fd, 409, why[0] ? why : "the app did not start"); return; }
		reply_ok(r->fd, "started"); return;
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): the folders each Windows program may use beside its Wine folder (Settings ›
	   Apps › Linux): the list (rudolf-debian winefolders), and a folder given or taken back, or the walls switched on or off for
	   the account (winefolder). The account's own file, changed by rudolf-debian inside Debian as the account's user; the folder
	   is checked there again, with every link followed (rudolf-winecage.h's wc_pick_ok). A folder of the account's is given as
	   Rudolf OS names it or as Linux does (/home/rudolf/...), a drive's as /media/... */
	if (!strcmp(what, "winefolders")) { reply_cmd_json(r, DEBIAN_BIN " winefolders 2>/dev/null", "could not read the Windows programs' folders"); return; }
	if (!strcmp(what, "winefolder")) {
		char op[8] = "", idc[220] = "", md[4] = "", pc[1100] = ""; const char *q;
		if ((q = qparam(r->query, "do"))) snprintf(op, sizeof op, "%s", q);
		if ((q = qparam(r->query, "id"))) snprintf(idc, sizeof idc, "%s", q);
		if ((q = qparam(r->query, "mode"))) snprintf(md, sizeof md, "%s", q);
		if ((q = qparam(r->query, "path"))) snprintf(pc, sizeof pc, "%s", q);
		int add = !strcmp(op, "add"), rem = !strcmp(op, "remove");
		if (!add && !rem && strcmp(op, "on") && strcmp(op, "off")) { reply_err(r->fd, 400, "bad action"); return; }
		if (add || rem) {
			if (!*idc || strlen(idc) > 200 || strspn(idc, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-+") != strlen(idc)) { reply_err(r->fd, 400, "bad app"); return; }
			if (add && strcmp(md, "r") && strcmp(md, "w")) { reply_err(r->fd, 400, "a folder is given to read (r) or to read and write (w)"); return; }
			/* (Rudolf OS's name for a folder of the account's: Linux's, as the program sees it) */
			char lp[1000], wsl[1104]; snprintf(wsl, sizeof wsl, "%s/", pc);
			if (home_linux_path(wsl, lp, sizeof lp)) { size_t l = strlen(lp); while (l > 1 && lp[l - 1] == '/') lp[--l] = 0; snprintf(pc, sizeof pc, "%s", lp); }
			if ((strncmp(pc, "/home/rudolf/", 13) && strncmp(pc, "/media/", 7) && strncmp(pc, "/mnt/", 5)) || strstr(pc, "/..") || strpbrk(pc, "\n\r\t")) { reply_err(r->fd, 400, "Linux cannot reach this folder: choose one of your folders or a drive"); return; }
		}
		char a0[] = "rudolf-debian", a1[] = "winefolder", a2[8], a3[220], a4[4], a5[1100];
		snprintf(a2, sizeof a2, "%s", op); snprintf(a3, sizeof a3, "%s", idc); snprintf(a4, sizeof a4, "%s", md); snprintf(a5, sizeof a5, "%s", pc);
		char *av_add[] = {a0, a1, a2, a3, a4, a5, NULL}, *av_rem[] = {a0, a1, a2, a3, a5, NULL}, *av_sw[] = {a0, a1, a2, NULL};
		char why[600] = ""; int bad = spawn_debian_why(add ? av_add : rem ? av_rem : av_sw, why, sizeof why);
		if (bad) { reply_err(r->fd, 409, why[0] ? why : "the list could not be changed"); return; }
		reply_ok(r->fd, "saved"); return;
	}
	if (!strcmp(what, "icon")) {
		const char *pth = qparam(r->query, "path");
		/* (1.4.9) also the person's own icons, where Wine puts each installed Windows program's */
		/* (1.5.9, 15.3: the signed-in account's own, as Debian's home is its folder) */
		if (!pth || (strncmp(pth, "/persist/debian/usr/share/", 26) && strncmp(pth, "/home/rudolf/.local/share/icons/", 32) && !au_home_has(pth, "/.local/share/icons/")) || strstr(pth, "..")) { reply_err(r->fd, 400, "bad icon"); return; }
		serve_fd_as(r, deb_icon_open(pth), pth, 0); return;
	}
	if (!strcmp(what, "settings")) {
		const char *u = qparam(r->query, "url");
		if (!u || (*u && strncmp(u, "https://", 8) && strncmp(u, "http://127.0.0.1", 16))) { reply_err(r->fd, 400, "bad address"); return; }
		for (const char *q = u; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) { reply_err(r->fd, 400, "bad address"); return; }
		char b[600]; snprintf(b, sizeof b, "url=%s\n", u);
		if (!*u) unlink(PERSIST "/os/debian.conf"); else if (write_str(PERSIST "/os/debian.conf", b)) { reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
		reply_ok(r->fd, "saved"); return;
	}
	reply_err(r->fd, 404, "unknown Debian action");
}
/* ------------------------------------------------------------- Blitzen (rudolf-ai + llama-server)
 * ai/status, ai/download (job), ai/load, ai/unload, ai/remove, ai/settings?url=; ai/chat: the request body
 * (an OpenAI-style chat request) goes to the engine with its key, and the engine's streamed answer comes back as
 * it is written; ai/run?lang=python|cpp: the body is a program, run in the Debian sandbox with no network and a
 * time limit; ai/install?what=python|cpp: install python3 or g++ into Debian (a job). */
#define AI_BIN "/usr/bin/rudolf-ai"
/* 1.6.1 (plan-1.6.1 Part 26): Blitzen's guards (rudolfd-guard.inc, with rudolf-secrets.h) */
static void api_ai_guard(struct req *r);
static void api_ai_authorize(struct req *r);
static char *guard_chat_in(const char *b, size_t n, int *k, size_t *on);
static void guard_chat_out(int efd, int pfd, int input_kinds);
static char *guard_text(const char *s, size_t n, int *k, size_t *on);
static void guard_note(const char *guard, int k, int refused);
static int guard_action(struct req *r, const char *path, const char *what, const char *payload, size_t n, const char *dest);
static void guard_reply_json(struct req *r, str *s, const char *guard);
static void guard_reply_text(struct req *r, const char *field, const char *t, const char *guard);
static void ai_touch(void) { int f = open(RUN "/ai/last", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600); if (f >= 0) close(f); }
static int ai_connect(void)
{
	int s = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0); if (s < 0) return -1;
	struct sockaddr_in a = {.sin_family = AF_INET, .sin_port = htons(8099), .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
	if (connect(s, (struct sockaddr *)&a, sizeof a)) { close(s); return -1; }
	struct timeval tv = {120, 0}; setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
	return s;
}
static void health_path(char *o, size_t n);
/* 1.5.7 (plan stage 2): what Blitzen may read about this computer, read-only. The last lines of each log, with lines
   that carry a password, token or key left out, and long runs of key-like characters hidden. */
static int facts_secret_line(const char *l)
{
	static const char *const W[] = { "password", "passwd", "passphrase", "psk", "token", "secret", "private", "bearer",
		"authorization", "cookie", "key=", "key:", "-----begin", NULL };
	char low[1024]; size_t i = 0; for (; l[i] && i < sizeof low - 1; i++) low[i] = tolower((unsigned char)l[i]); low[i] = 0;
	for (int k = 0; W[k]; k++) if (strstr(low, W[k])) return 1;
	return 0;
}
static void facts_hide_runs(char *l)
{
	/* 32 or more characters of hex or base64 in a row (a key, a hash, a token) become [hidden] */
	char *o = l, *p = l;
	while (*p) {
		char *q = p; while (*q && (isalnum((unsigned char)*q) || *q == '+' || *q == '=' || *q == '_' || *q == '-')) q++;
		size_t n = q - p; int dig = 0; for (char *c = p; c < q; c++) if (isdigit((unsigned char)*c)) dig = 1;
		if (n >= 32 && dig && !sd_is_public(p, 0, n)) { memcpy(o, "[hidden]", 8); o += 8; p = q; continue; }
		if (n) { memmove(o, p, n); o += n; p = q; continue; }
		*o++ = *p++;
	}
	*o = 0;
}
/* the last n lines of a file (from its last 96 KiB), filtered; NULL when there is no such file */
static char *facts_tail(const char *path, int n)
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return NULL;
	off_t end = lseek(f, 0, SEEK_END), from = end > 98304 ? end - 98304 : 0;
	size_t len = end - from; char *b = malloc(len + 1); if (!b) { close(f); return NULL; }
	ssize_t got = pread(f, b, len, from); close(f); if (got < 0) got = 0; b[got] = 0;
	for (ssize_t i = 0; i < got; i++) if (!b[i]) b[i] = ' ';
	char *start = b + got; int cnt = 0;
	if (start > b && start[-1] == '\n') start--;
	while (start > b) { if (start[-1] == '\n' && ++cnt >= n) break; start--; }
	if (from && start == b) { char *nl = strchr(b, '\n'); start = nl ? nl + 1 : b + got; }   /* no half line at the top */
	str s = {0}; sadd(&s, "%s", "");
	for (char *sv, *l = strtok_r(start, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (strlen(l) > 1000) l[1000] = 0;
		if (facts_secret_line(l)) { sadd(&s, "(a line with a password, token or key was left out)\n"); continue; }
		facts_hide_runs(l); sadd(&s, "%s\n", l);
	}
	free(b);
	/* 1.6.1 (plan Part 26): and the detector's rules, with this computer's own secrets by their value */
	{ int k = 0; size_t on; char *x = guard_text(s.b, s.n, &k, &on); guard_note("the logs Blitzen reads", k, 0); explicit_bzero(s.b, s.n); free(s.b); return x; }
}
static void facts_add(str *s, const char *key, const char *path, int n)
{
	char *t = facts_tail(path, n); sadd(s, ",\"%s\":", key);
	if (t) sjson(s, t); else sadd(s, "null");
	free(t);
}
static void api_ai_facts(struct req *r)
{
	char hp[200]; health_path(hp, sizeof hp);
	str s = {0}; char *v = slurp("/usr/share/rudolf/VERSION", NULL); if (v) trim(v);
	sadd(&s, "{\"ok\":true,\"version\":"); sjson(&s, v ? v : ""); free(v);
	{ double up = 0; FILE *f = fopen("/proc/uptime", "r"); if (f) { if (fscanf(f, "%lf", &up) != 1) up = 0; fclose(f); } sadd(&s, ",\"uptime\":%.0f", up); }
	facts_add(&s, "health", hp, 100);
	facts_add(&s, "rudolfd", RUN "/rudolfd.log", 120);
	facts_add(&s, "rudolfdBefore", PERSIST "/var/log/rudolfd.log.1", 40);
	facts_add(&s, "session", RUN "/session.log", 60);
	/* 1.5.8: the start before this one (its desktop may never have come up) and what the start-up decided */
	facts_add(&s, "sessionBefore", PERSIST "/var/log/starts/1/session.log", 40);
	facts_add(&s, "liteBefore", PERSIST "/var/log/starts/1/webkit-desktop.log", 20);
	facts_add(&s, "liteVideo", RUN "/webkit-video.log", 80);   /* (Settings › System health › Log video problems; Lite and Native) */
	/* 1.6.0: the native desktop's own messages (rudolf-native, and Oracle's Chromium there), this start's and the one before */
	facts_add(&s, "native", RUN "/native-desktop.log", 80);
	facts_add(&s, "nativeBefore", PERSIST "/var/log/starts/1/native-desktop.log", 40);
	facts_add(&s, "bootDecisions", PERSIST "/var/log/boot-decisions.log", 30);
	facts_add(&s, "page", RUN "/page.log", 60);
	facts_add(&s, "pageBefore", PERSIST "/var/log/starts/1/page.log", 30);   /* 1.6.0 (plan Part 15): kept across a restart */
	facts_add(&s, "shutdown", PERSIST "/var/log/shutdown.log", 20);
	{ char *jn = slurp(RUN "/job.name", NULL); if (jn) trim(jn); sadd(&s, ",\"jobName\":"); sjson(&s, jn ? jn : ""); free(jn); }
	facts_add(&s, "job", RUN "/job.log", 60);
	/* 1.5.9: the Wi-Fi, for "Why does the Wi-Fi drop?": its own log, the kernel's Wi-Fi messages, the radios */
	facts_add(&s, "wifi", RUN "/wifi.log", 40);
	{ char *k = root_dmesg(0, "grep -E 'wlan[0-9]+:|rtw88|rtw89|iwlwifi|mt79|ath1[01]k|cfg80211' | grep -v -E 'Loading compiled-in|regulatory' | tail -40", "dmesg 2>/dev/null | grep -E 'wlan[0-9]+:|rtw88|rtw89|iwlwifi|mt79|ath1[01]k|cfg80211' | grep -v -E 'Loading compiled-in|regulatory' | tail -40");   /* (1.6.1 Part 11) */
	  sadd(&s, ",\"wifiKernel\":"); sjson(&s, k ? k : ""); free(k); }
	{ char *w = root_net_wifinow(); if (!w) w = run_out("/usr/lib/rudolf/wifi.sh radios \"\" 2>/dev/null; /usr/lib/rudolf/wifi.sh status \"\" 2>/dev/null | grep -E '^(adapter|wlan|wpa_state|ssid|bssid|freq|RSSI|LINKSPEED|country)='");
	  sadd(&s, ",\"wifiNow\":"); sjson(&s, w ? w : ""); free(w); }
	sadd(&s, "}"); reply_json(r->fd, &s);
}

static void api_ai_know(struct req *r, const char *what);   /* rudolfd-know.inc (1.6.0, plan Part 18) */
static void api_ai_dev(struct req *r, const char *what);    /* rudolfd-dev.inc (1.6.0, plan Part 19) */
static void api_ai(struct req *r, const char *what)
{
	if (!strcmp(what, "facts")) { api_ai_facts(r); return; }   /* 1.5.7: also without Blitzen installed */
	if (!strcmp(what, "guard")) { api_ai_guard(r); return; }   /* 1.6.1 (plan Part 26): the secret detector, for the page */
	if (!strcmp(what, "authorize")) { api_ai_authorize(r); return; }   /* 1.6.1 (plan Part 26): an action the person allowed */
	if (!strncmp(what, "know/", 5)) { api_ai_know(r, what + 5); return; }
	if (!strncmp(what, "dev/", 4)) { api_ai_dev(r, what + 4); return; }   /* 1.6.0: Blitzen as a developer's agent (rudolfd-dev.inc) */   /* 1.6.0: what Blitzen looks up (its pieces need no model) */
	if (access(AI_BIN, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no Blitzen"); return; }
	if (!strcmp(what, "status")) {
		char *o = run_out(AI_BIN " status 2>/dev/null");
		str s = {0}; sadd(&s, "{\"ok\":true");
		for (char *sv, *l = strtok_r(o, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			char *e = strchr(l, '='); if (!e) continue; *e = 0;
			int num = e[1] && strspn(e + 1, "0123456789") == strlen(e + 1);
			sadd(&s, ",\"%s\":", l); if (num) sadd(&s, "%s", e + 1); else sjson(&s, e + 1);
		}
		sadd(&s, ",\"debian\":%s,\"python\":%s,\"cpp\":%s", access("/persist/debian/.rudolf-ready", F_OK) ? "false" : "true",
		     access("/persist/debian/usr/bin/python3", F_OK) ? "false" : "true", access("/persist/debian/usr/bin/g++", F_OK) ? "false" : "true");
		sadd(&s, ",\"job\":"); char *jn = slurp(RUN "/job.name", NULL); if (jn) trim(jn);
		sjson(&s, job_running() && jn ? jn : ""); free(jn); sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "download") || !strcmp(what, "install")) {
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		if (!strcmp(what, "download")) { start_job("blitzen-download", AI_BIN " download"); reply_ok(r->fd, "started"); return; }
		const char *w = qparam(r->query, "what");
		if (access("/persist/debian/.rudolf-ready", F_OK)) { reply_err(r->fd, 409, "set up Linux (Debian) first: open Terminal and choose Linux"); return; }
		if (w && !strcmp(w, "python")) start_job("blitzen-python", "/usr/bin/rudolf-debian run --root -- sh -c 'apt-get update && apt-get install -y python3'");
		else if (w && !strcmp(w, "cpp")) start_job("blitzen-cpp", "/usr/bin/rudolf-debian run --root -- sh -c 'apt-get update && apt-get install -y g++'");
		else { reply_err(r->fd, 400, "install what?"); return; }
		reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "load") || !strcmp(what, "unload") || !strcmp(what, "remove")) {
		char cmd[100]; snprintf(cmd, sizeof cmd, AI_BIN " %s 2>&1", what);
		char *o = run_out(cmd); trim(o);
		if (!strcmp(o, "ready") || !strcmp(o, "stopped") || !strcmp(o, "removed")) reply_ok(r->fd, o);
		else { char *m = strstr(o, "rudolf-ai: "); reply_err(r->fd, 409, m ? m + 11 : (*o ? o : "Blitzen did not start")); }
		free(o); return;
	}
	if (!strcmp(what, "settings")) {
		const char *u = qparam(r->query, "url");
		if (!u || (*u && strncmp(u, "https://", 8) && strncmp(u, "http://127.0.0.1", 16))) { reply_err(r->fd, 400, "bad address"); return; }
		for (const char *q = u; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) { reply_err(r->fd, 400, "bad address"); return; }
		char *old = slurp(PERSIST "/os/blitzen.conf", NULL); str c = {0};
		if (old) for (char *sv, *l = strtok_r(old, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) if (strncmp(l, "url=", 4)) sadd(&c, "%s\n", l);
		if (*u) sadd(&c, "url=%s\n", u);
		free(old);
		if (write_str(PERSIST "/os/blitzen.conf", c.b ? c.b : "")) { free(c.b); reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
		free(c.b); reply_ok(r->fd, "saved"); return;
	}
	if (!strcmp(what, "chat")) {
		if (!r->body || !r->blen || r->blen > 262144) { reply_err(r->fd, 400, "nothing to ask"); return; }
		char *o = run_out(AI_BIN " load 2>&1"); trim(o);
		if (strcmp(o, "ready")) { char *m = strstr(o, "rudolf-ai: "); reply_err(r->fd, 409, m ? m + 11 : (*o ? o : "Blitzen did not start")); free(o); return; }
		free(o);
		char *key = slurp(RUN "/ai/key", NULL); if (key) trim(key);
		int s = key ? ai_connect() : -1;
		if (s < 0) { free(key); reply_err(r->fd, 502, "Blitzen is not answering"); return; }
		ai_touch();
		/* 1.6.1 (plan Part 26): what Blitzen is given, redacted first (what was typed or pasted, files, logs, pages) */
		int ink = 0; size_t inl; char *in = guard_chat_in(r->body, r->blen, &ink, &inl);
		if (!in) { close(s); memset(key, 0, strlen(key)); free(key); reply_err(r->fd, 400, "the request is not JSON"); return; }
		guard_note("what was given to Blitzen", ink, 0);
		char h[400]; snprintf(h, sizeof h, "POST /v1/chat/completions HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer %s\r\nContent-Type: application/json\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n", key, inl);
		memset(key, 0, strlen(key)); free(key);
		send_all(s, h, strlen(h)); send_all(s, in, inl); explicit_bzero(in, inl); free(in);
		/* the engine's answer goes to the page as it streams, redacted on the way (a short window held back), with the
		 * whole answer redacted once more as its last event; the page's connection ends with it */
		guard_chat_out(s, r->fd, ink);
		close(s); ai_touch(); return;
	}
	if (!strcmp(what, "run")) {
		const char *lq = qparam(r->query, "lang"); char lang[16]; snprintf(lang, sizeof lang, "%s", lq ? lq : "");
		int py = !strcmp(lang, "python"), cpp = !strcmp(lang, "cpp");
		if (!py && !cpp) { reply_err(r->fd, 400, "Blitzen runs Python and C++ here (BlockLua and JavaScript run in the page)"); return; }
		if (!r->body || r->blen > 200000) { reply_err(r->fd, 400, "no program"); return; }
		if (guard_action(r, "ai/run", "a program Blitzen runs", r->body, r->blen, "a program run on this computer")) return;   /* 1.6.1 (plan Part 26) */
		if (access("/persist/debian/.rudolf-ready", F_OK)) { str j = {0}; sadd(&j, "{\"ok\":false,\"missing\":\"debian\",\"error\":\"Running %s needs Linux (Debian): open Terminal and choose Linux to set it up\"}", py ? "Python" : "C++"); reply_json(r->fd, &j); return; }
		if (access(py ? "/persist/debian/usr/bin/python3" : "/persist/debian/usr/bin/g++", F_OK)) { str j = {0}; sadd(&j, "{\"ok\":false,\"missing\":\"%s\",\"error\":\"%s is not installed in Debian yet\"}", lang, py ? "Python" : "The C++ compiler (g++)"); reply_json(r->fd, &j); return; }
		/* a fresh folder in the home folder (shared with Debian), owned by the user */
		unsigned char rb[8]; char id[20]; int rf = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (rf < 0 || read(rf, rb, 8) != 8) { if (rf >= 0) close(rf); reply_err(r->fd, 500, "no randomness"); return; } close(rf);
		for (int i = 0; i < 8; i++) sprintf(id + 2 * i, "%02x", rb[i]);
		char dir[200], file[260]; mkdir("/home/rudolf/.cache", 0755); if (chown("/home/rudolf/.cache", 1000, 1000)) {}
		mkdir("/home/rudolf/.cache/blitzen", 0755); if (chown("/home/rudolf/.cache/blitzen", 1000, 1000)) {}
		snprintf(dir, sizeof dir, "/home/rudolf/.cache/blitzen/%s", id);
		if (mkdir(dir, 0755) || chown(dir, 1000, 1000)) { reply_err(r->fd, 500, "could not make a folder to run in"); return; }
		snprintf(file, sizeof file, "%s/%s", dir, py ? "main.py" : "main.cpp");
		int f = open(file, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0644);
		if (f < 0 || (r->blen && write(f, r->body, r->blen) != (ssize_t)r->blen)) { if (f >= 0) close(f); reply_err(r->fd, 500, "could not write the program"); return; }
		close(f); if (chown(file, 1000, 1000)) {}
		char cmd[1400];
		/* the exit status comes back through a file: BusyBox sh has no PIPESTATUS */
		char st[260]; snprintf(st, sizeof st, "%s/.status", dir);
		/* (1.6.1 Part 26: --only: it sees its own folder and nothing else of the person's, and no network) */
		if (py) snprintf(cmd, sizeof cmd, "(/usr/bin/rudolf-debian run --nonet --only %s --cwd %s -- timeout -k 2 10 python3 -I main.py </dev/null 2>&1; echo $? > %s) | head -c 65536", dir, dir, st);
		else snprintf(cmd, sizeof cmd, "(/usr/bin/rudolf-debian run --nonet --only %s --cwd %s -- sh -c 'timeout -k 2 30 g++ -std=c++17 -O1 -Wall -o prog main.cpp && timeout -k 2 10 ./prog' </dev/null 2>&1; echo $? > %s) | head -c 65536", dir, dir, st);
		char *out = run_out(cmd); long long code = read_ll(st, -1);
		{ int k = 0; size_t on; char *x = guard_text(out ? out : "", out ? strlen(out) : 0, &k, &on); guard_note("what a program Blitzen ran printed", k, 0); free(out); out = x; }
		str j = {0}; sadd(&j, "{\"ok\":true,\"code\":%lld,\"timeout\":%s,\"out\":", code, code == 124 || code == 137 ? "true" : "false"); sjson(&j, out ? out : ""); sadd(&j, "}");
		free(out); char rm[260]; snprintf(rm, sizeof rm, "rm -rf %s", dir); run(rm);
		reply_json(r->fd, &j); return;
	}
	reply_err(r->fd, 404, "unknown Blitzen action");
}
/* runs "rpk run NAME ARGS..." as the desktop user with the request body as its input (1.5.9, 15.3: as the signed-in
   account's own Linux user while there is one) */
#ifndef RPK_BIN
#define RPK_BIN "/usr/bin/rpk"   /* (pkg/exec, pkg/run, pkg/key and pkg/source; the host tests qt/host/admincheck163_t.sh and launchd164_t.sh give a stand-in) */
#endif
static void api_pkg_exec(struct req *r)
{
	char nm[48], args[2048];
	char *q = qparam(r->query, "name"); if (!q || !pkg_names_ok(q) || strchr(q, ',') || strlen(q) > 40) { reply_err(r->fd, 400, "bad package name"); return; }
	snprintf(nm, sizeof nm, "%s", q);
	q = qparam(r->query, "args"); snprintf(args, sizeof args, "%s", q ? q : "");
	char *argv[66]; int n = 0; argv[n++] = RPK_BIN; argv[n++] = "run"; argv[n++] = nm;
	if (*args) for (char *t = args, *e; t && n < 64; t = e) { e = strchr(t, '\x1f'); if (e) *e++ = 0; argv[n++] = t; }
	argv[n] = NULL;
	char au[32], ae[160], ah[300] = "/home/rudolf"; au_app_user(au, sizeof au, ae, sizeof ae);
	struct passwd *apw = strcmp(au, "rudolf") ? getpwnam(au) : NULL; uid_t xu = apw ? apw->pw_uid : 1000; gid_t xg = apw ? apw->pw_gid : 1000;
	if (apw) snprintf(ah, sizeof ah, "%s", apw->pw_dir); else snprintf(au, sizeof au, "rudolf");
	int in[2], out[2], er[2];
	if (pipe2(in, O_CLOEXEC) || pipe2(out, O_CLOEXEC) || pipe2(er, O_CLOEXEC)) { reply_err(r->fd, 500, "cannot start"); return; }
	signal(SIGCHLD, SIG_DFL);
	/* 1.6.4 (Part 11, item 5, step 2): an account's through rudolf-launchd, outside rudolfd's filters: the same environment (the
	   launcher sets HOME, USER and LOGNAME from the account), its home as its folder (else /tmp), its exit status from the
	   launcher (rudolfd is not its parent) and its end by its pidfd and its group's; the desktop's own user's as before */
	unsigned lu = apw ? ld_acct_uid(au) : 0; ld_proc lp; ld_proc_clear(&lp);
	pid_t pid;
	if (lu) {
		static const char *const EV[] = { "LANG=C.UTF-8", "PATH=/usr/bin:/bin", NULL };
		struct stat hs; const char *cwd = !stat(ah, &hs) && S_ISDIR(hs.st_mode) ? ah : "/tmp"; char why[300];
		if (ld_start(lu, "rpk-exec", (const char *const *)argv, EV, cwd, in[0], out[1], er[1], &lp, why, sizeof why)) {
			close(in[0]); close(in[1]); close(out[0]); close(out[1]); close(er[0]); close(er[1]);
			reply_err(r->fd, 500, "cannot start"); return; }
		pid = lp.pid;
	} else pid = fork();
	if (pid < 0) { reply_err(r->fd, 500, "cannot start"); return; }
	if (!pid) {
		setsid(); dup2(in[0], 0); dup2(out[1], 1); dup2(er[1], 2);
		for (int fd = 3; fd < 256; fd++) close(fd);
		ld_privfds_close();   /* (1.6.4 Part 11, item 5: the child cannot ask rudolf-launchd or rudolf-rootd) */
		if (setgroups(0, NULL) || setgid(xg) || setuid(xu)) _exit(126);
		if (chdir(ah)) { if (chdir("/tmp")) {} }
		clearenv(); setenv("HOME", ah, 1); setenv("USER", au, 1); setenv("LANG", "C.UTF-8", 1); setenv("PATH", "/usr/bin:/bin", 1);
		execv(argv[0], argv); _exit(127);
	}
	close(in[0]); close(out[1]); close(er[1]);
	fcntl(in[1], F_SETFL, O_NONBLOCK); fcntl(out[0], F_SETFL, O_NONBLOCK); fcntl(er[0], F_SETFL, O_NONBLOCK);
	size_t sent = 0, on = 0, en = 0, ocap = 1 << 16, ecap = 1 << 14; unsigned char *ob = malloc(ocap), *eb = malloc(ecap);
	int fin = r->blen ? in[1] : (close(in[1]), -1), fo = out[0], fe = er[0], killed = 0;
	time_t until = time(NULL) + 30;
	while (fo >= 0 || fe >= 0) {
		struct pollfd pf[3]; int k = 0;
		if (fin >= 0) { pf[k].fd = fin; pf[k].events = POLLOUT; k++; }
		if (fo >= 0) { pf[k].fd = fo; pf[k].events = POLLIN; k++; }
		if (fe >= 0) { pf[k].fd = fe; pf[k].events = POLLIN; k++; }
		if (time(NULL) > until) { if (lu) ld_kill_group(&lp, SIGKILL); else kill(-pid, SIGKILL); killed = 1; break; }
		if (poll(pf, k, 1000) < 0 && errno != EINTR) break;
		for (int i = 0; i < k; i++) {
			if (!pf[i].revents) continue;
			if (pf[i].fd == fin) { ssize_t w = write(fin, r->body + sent, r->blen - sent); if (w > 0) sent += w; if (w < 0 && errno != EAGAIN) sent = r->blen; if (sent >= r->blen) { close(fin); fin = -1; } }
			else if (pf[i].fd == fo) {
				if (on + 65536 > ocap && ocap < (8u << 20)) { ocap *= 2; ob = realloc(ob, ocap); }
				ssize_t g = on + 65536 <= ocap ? read(fo, ob + on, 65536) : -2;
				if (g > 0) on += g; else if (g == -2) { if (lu) ld_kill_group(&lp, SIGKILL); else kill(-pid, SIGKILL); killed = 2; close(fo); fo = -1; } else if (g == 0 || errno != EAGAIN) { close(fo); fo = -1; }
			} else {
				char tmp[4096]; ssize_t g = read(fe, tmp, sizeof tmp);
				if (g > 0) { size_t c = en + g < ecap - 1 ? (size_t)g : ecap - 1 - en; memcpy(eb + en, tmp, c); en += c; } else if (g == 0 || errno != EAGAIN) { close(fe); fe = -1; }
			}
		}
	}
	if (fin >= 0) close(fin); if (fo >= 0) close(fo); if (fe >= 0) close(fe);
	int st = 0, code;
	if (lu) { int x = ld_wait(&lp, killed ? 5000 : -1); ld_done(&lp); code = killed || x < 0 || x == RR_NOSTART ? -1 : x; }   /* (as the shell gives it: 128+N for signal N) */
	else { waitpid(pid, &st, 0); code = WIFEXITED(st) ? WEXITSTATUS(st) : -1; }
	str s = {0}; eb[en] = 0;
	sadd(&s, "{\"ok\":true,\"code\":%d,\"stopped\":", code);
	sjson(&s, killed == 1 ? "it ran for more than 30 seconds" : killed == 2 ? "its output passed 8 MB" : "");
	sadd(&s, ",\"err\":"); sjson(&s, (char *)eb); sadd(&s, ",\"out64\":\""); b64(&s, ob, on); sadd(&s, "\"}");
	free(ob); free(eb);
	reply_json(r->fd, &s);
}
static int desk_admin_check(const char *n, const char *pw, char *why, size_t wn);   /* rudolfd-desktop.inc */
static char *dbody_field(struct req *r, const char *k);
static void dfree_secret(char *p);
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void api_pkg(struct req *r, const char *what)
{
	if (access(RPK_BIN, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no package manager"); return; }
	char cmd[1200], *q;
	if (!strcmp(what, "exec")) { api_pkg_exec(r); return; }
	if (!strcmp(what, "run")) {
		q = qparam(r->query, "name"); if (!q || !pkg_names_ok(q) || strchr(q, ',')) { reply_err(r->fd, 400, "bad package name"); return; }
		if (native_pid()) { wm_put("game"); reply_err(r->fd, 409, "another full-screen app is running"); return; }
		{ char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae);   /* 1.5.9 (15.3): as the account's own user */
		  /* 1.6.4 (Part 11, item 5, step 2): an account's through rudolf-launchd, outside rudolfd's filters, no shell; its pid in
		     native.pid as $! was (the launcher's setsid: its group's, which native/stop signals); the desktop's own user as before */
		  unsigned lu = ld_acct_uid(au);
		  if (lu) {
			const char *av[] = { RPK_BIN, "run", q, NULL };
			pid_t pid = ld_spawn(lu, "rpk-run", av, ae, NULL, RUN "/native.log");
			if (pid <= 0) { reply_err(r->fd, 500, "the program could not be started"); return; }
			char pb[24]; snprintf(pb, sizeof pb, "%d\n", (int)pid); write_str(RUN "/native.pid", pb);
			wm_put("game"); reply_ok(r->fd, "started"); return;
		  }
		  snprintf(cmd, sizeof cmd, "setsid su -s /bin/sh %s -c 'set -a; . %s; set +a; exec /usr/bin/rpk run %s' "
			"</dev/null >>" RUN "/native.log 2>&1 & echo $! > " RUN "/native.pid", au, ae, q); }
		run(cmd); wm_put("game"); reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "source") || !strcmp(what, "key")) {
		const char *op = qparam(r->query, "op"); char o[16]; snprintf(o, sizeof o, "%s", op ? op : "");
		q = qparam(r->query, "v");
		if (!q || !*q || strlen(q) > 400) { reply_err(r->fd, 400, "missing address"); return; }
		for (const char *c = q; *c; c++) if (!isalnum((unsigned char)*c) && !strchr(!strcmp(what, "key") ? "+/=" : "/:._-~%+", *c)) { reply_err(r->fd, 400, "that has characters rpk does not accept"); return; }
		if (!strcmp(what, "source") && strcmp(o, "add") && strcmp(o, "remove")) { reply_err(r->fd, 400, "op is add or remove"); return; }
		/* 1.6.3 (docs/plan-1.6.3.md Part 15, item 7): trusting a signing key (packages it signs can run here) needs an
		   administrator's name and password, checked here, not only by the desktop's prompt */
		if (!strcmp(what, "key")) {
			if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return; }
			char *an = NULL, *ap = NULL, why[200] = "";
			if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
			int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
			dfree_secret(ap);
			if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
			health_add("security", "a package signing key was trusted by %.80s (%.12s...)", an, q); free(an);
		}
		snprintf(cmd, sizeof cmd, RPK_BIN " %s %s '%s' 2>&1", what, !strcmp(what, "key") ? "add" : o, q);
		char *out = run_out(cmd); reply_ok(r->fd, out); free(out); return;
	}
	if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
	if (!strcmp(what, "refresh") || !strcmp(what, "update")) { start_job("packages", !strcmp(what, "refresh") ? "/usr/bin/rpk refresh" : "/usr/bin/rpk update"); reply_ok(r->fd, "started"); return; }
	if (!strcmp(what, "install") || !strcmp(what, "remove")) {
		q = qparam(r->query, "name"); if (!q || !pkg_names_ok(q)) { reply_err(r->fd, 400, "bad package name"); return; }
		char names[420]; snprintf(names, sizeof names, "%s", q); for (char *c = names; *c; c++) if (*c == ',') *c = ' ';
		snprintf(cmd, sizeof cmd, "/usr/bin/rpk %s %s", what, names); start_job("packages", cmd); reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "installfile")) {
		if (r->blen < 4096) { reply_err(r->fd, 400, "that is not a package file"); return; }
		const char *dir = access(RUN "/persistent", F_OK) ? RUN "/pkg/tmp" : PERSIST "/pkg/tmp";
		snprintf(cmd, sizeof cmd, "mkdir -p %s", dir); run(cmd);
		char path[300]; snprintf(path, sizeof path, "%s/upload.rpk", dir);
		int f = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); reply_err(r->fd, 500, "could not save the file (is the disk full?)"); return; }
		close(f);
		snprintf(cmd, sizeof cmd, "/usr/bin/rpk install-file %s; s=$?; rm -f %s; exit $s", path, path); start_job("packages", cmd); reply_ok(r->fd, "started"); return;
	}
	reply_err(r->fd, 404, "unknown package action");
}

/* ------------------------------------------------------------- system extensions (1.6.0, docs/plan-1.6.0.md Part 13)
 * Settings › Update and recovery › System extensions: what is installed and what this start did with it (rpk
 * sysext-status), and, only for an administrator whose password rudolfd checks itself (the body {"n":ADMIN,"p":PASSWORD}):
 * install one from the extensions' list, remove one, try a left-out one again, start once without any. The files take
 * effect at the next start (/usr/lib/rudolf/sysext).
 * 1.6.4 (docs/plan-1.6.4.md Part 2): an extension from a file (Install from a file…), in two requests, so that what is
 * installed is the very file the administrator was shown:
 *   POST sysext/file/look       the file itself as the body: kept in PERSIST/pkg/tmp/sysext-file.rpk (root's, 0600; one at a
 *                               time, the next replaces it) and checked by rpk sysext-look as an install checks it (the release
 *                               key only, this base and kernel, what it may hold, nothing of Rudolf OS's replaced), nothing
 *                               installed: rpk's JSON (name, version, files, kernel modules, start script, key, sha256), or
 *                               422 with why, the file deleted. No password: it changes nothing.
 *   POST sysext/file/install?id=SHA256   body {"n","p"}: an administrator (and on Part 12's list: the fresh confirmation is
 *                               this password, now); the kept file, only if it is still that SHA-256, installed as a job by
 *                               rpk ext add --yes --sha (every check again; the security log gets the key and its files)
 *   POST sysext/file/forget     the kept file deleted (Cancel) */
#ifndef SX_RPK
#define SX_RPK "/usr/bin/rpk"
#endif
#ifndef SX_SH
#define SX_SH "/usr/lib/rudolf/sysext"
#endif
static int desk_admin_check(const char *n, const char *pw, char *why, size_t wn);   /* rudolfd-desktop.inc */
static void api_orawin(struct req *r, const char *what, int post);   /* rudolfd-desktop.inc (1.6.0 Part 22) */
static void dfree_secret(char *p);
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
#define SX_FILE PERSIST "/pkg/tmp/sysext-file.rpk"
#define SX_FILE_INST PERSIST "/pkg/tmp/sysext-file-installing.rpk"
static void sysext_file(struct req *r, const char *what)
{
	if (access(RUN "/persistent", F_OK)) { reply_err(r->fd, 409, "system extensions need Rudolf OS installed (or a RUDOLFDATA partition): they are kept there"); return; }
	if (!strcmp(what, "forget")) { unlink(SX_FILE); reply_ok(r->fd, "forgotten"); return; }
	if (!strcmp(what, "look")) {
		if (!r->body || r->blen < 4096) { reply_err(r->fd, 400, "that is not a system extension's file"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
		mkdir(PERSIST "/pkg", 0755); mkdir(PERSIST "/pkg/tmp", 0755); unlink(SX_FILE);
		int f = open(SX_FILE, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); unlink(SX_FILE); reply_err(r->fd, 500, "could not keep the file (is the disk full?)"); return; }
		close(f);
		char *o = run_out(SX_RPK " sysext-look " SX_FILE " 2>/dev/null");
		if (o && !strncmp(o, "{\"ok\":true", 10)) { reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
		unlink(SX_FILE);
		char why[300] = "it could not be checked"; char *w = o ? strstr(o, "\"why\":\"") : NULL;
		if (w) { w += 7; size_t l = 0; while (w[l] && w[l] != '"' && l < sizeof why - 1) { if (w[l] == '\\' && w[l + 1]) l++; l++; } snprintf(why, sizeof why, "Refused: %.*s", (int)l, w); }
		free(o); reply_err(r->fd, 422, why); return;
	}
	if (strcmp(what, "install")) { reply_err(r->fd, 404, "unknown extension action"); return; }
	const char *id = qparam(r->query, "id");
	if (!id || strlen(id) != 64 || strspn(id, "0123456789abcdef") != 64) { reply_err(r->fd, 400, "which file? (id: the SHA-256 its look gave)"); return; }
	char *an = NULL, *ap = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
	dfree_secret(ap);
	if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	if (job_running()) { free(an); reply_err(r->fd, 409, "another task is still running"); return; }
	/* taken out of look's way first (a new look cannot change it now), then rpk installs it only if it is still that file */
	if (rename(SX_FILE, SX_FILE_INST)) { free(an); reply_err(r->fd, 409, "no file was checked: choose it again"); return; }
	char idc[65]; snprintf(idc, sizeof idc, "%s", id);
	health_add("extension", "installation of a system extension from a file (SHA-256 %.16s...) asked by %.60s", idc, an); free(an);
	char cmd[400]; snprintf(cmd, sizeof cmd, SX_RPK " ext add --yes --sha %s " SX_FILE_INST "; s=$?; rm -f " SX_FILE_INST "; exit $s", idc);
	start_job("extensions", cmd); reply_ok(r->fd, "started");
}
static void api_sysext(struct req *r, const char *what, int post)
{
	if (access(SX_RPK, X_OK) || access(SX_SH, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no system extensions"); return; }
	if (!strcmp(what, "status")) { char *o = run_out(SX_RPK " sysext-status 2>/dev/null"); if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "rpk failed"); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	if (!strncmp(what, "file/", 5)) { sysext_file(r, what + 5); return; }
	if (strcmp(what, "install") && strcmp(what, "remove") && strcmp(what, "retry") && strcmp(what, "skip-once")) { reply_err(r->fd, 404, "unknown extension action"); return; }
	char *q = qparam(r->query, "name"); char name[48] = "";
	if (strcmp(what, "skip-once")) { if (!q || !*q || strlen(q) > 40 || strspn(q, "abcdefghijklmnopqrstuvwxyz0123456789-_") != strlen(q)) { reply_err(r->fd, 400, "bad extension name"); return; } snprintf(name, sizeof name, "%s", q); }
	char *an = NULL, *ap = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
	dfree_secret(ap);
	if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	char cmd[300];
	if (!strcmp(what, "install") || !strcmp(what, "remove")) {
		if (access(RUN "/persistent", F_OK)) { free(an); reply_err(r->fd, 409, "system extensions need Rudolf OS installed (or a RUDOLFDATA partition): they are kept there"); return; }
		if (job_running()) { free(an); reply_err(r->fd, 409, "another task is still running"); return; }
		health_add("extension", "%s of the system extension %s asked by %.60s", !strcmp(what, "install") ? "installation" : "removal", name, an);
		snprintf(cmd, sizeof cmd, SX_RPK " %s --system %s", what, name); start_job("extensions", cmd); free(an); reply_ok(r->fd, "started"); return;
	}
	if (!strcmp(what, "retry")) snprintf(cmd, sizeof cmd, SX_SH " retry %s 2>&1", name); else snprintf(cmd, sizeof cmd, SX_SH " skip-once 2>&1");
	health_add("extension", "%s asked by %.60s", !strcmp(what, "retry") ? "trying the system extension again" : "the next start without system extensions", an);
	free(an); char *o = run_out(cmd); reply_ok(r->fd, o ? o : ""); free(o);
}

/* ------------------------------------------------------------- Task Manager (1.2) */
/* the kernel, the hardware and the services, for Task Manager's System and Hardware tabs and system reports.
   Lists that are many lines (drivers, kernel messages, devices) are plain text, one item a line. Nothing that
   identifies the person or their network (no addresses, network names or serial numbers). */
static long long meminfo_kb(const char *key)
{
	FILE *f = fopen("/proc/meminfo", "r"); char line[256]; long long v = -1; size_t n = strlen(key);
	while (f && fgets(line, sizeof line, f)) if (!strncmp(line, key, n) && line[n] == ':') { v = atoll(line + n + 1) * 1024; break; }
	if (f) fclose(f);
	return v;
}
static void jtext(str *s, const char *key, char *v) { sadd(s, ",\"%s\":", key); if (v) trim(v); sjson(s, v ? v : ""); free(v); }
static int running(const char *pat) { char c[256]; snprintf(c, sizeof c, "pgrep -f '%s' >/dev/null 2>&1", pat); return !run(c); }
static void api_system(struct req *r)
{
	str s = {0};
	struct utsname u; uname(&u);
	struct sysinfo si; sysinfo(&si);
	sadd(&s, "{\"ok\":true,\"time\":%lld,\"kernel\":{\"release\":", (long long)time(NULL)); sjson(&s, u.release);
	sadd(&s, ",\"version\":"); sjson(&s, u.version);
	sadd(&s, ",\"machine\":"); sjson(&s, u.machine);
	sadd(&s, ",\"uptime\":%ld,\"load\":[%.2f,%.2f,%.2f],\"procs\":%d", si.uptime, si.loads[0] / 65536.0, si.loads[1] / 65536.0, si.loads[2] / 65536.0, si.procs);
	jtext(&s, "cmdline", (access("/etc/rudolf/cmdline", F_OK) ? slurp("/proc/cmdline", NULL) : slurp("/etc/rudolf/cmdline", NULL)));
	sadd(&s, ",\"boot\":"); sjson(&s, boot_mode); sadd(&s, ",\"media\":"); sjson(&s, media_mode);
	sadd(&s, ",\"live\":%s,\"recovery\":%s", live ? "true" : "false", recovery ? "true" : "false");
	jtext(&s, "modules", run_out("awk '{print $1}' /proc/modules 2>/dev/null | sort"));
	/* the kernel's own warnings and errors (levels 0-4), newest last */
	jtext(&s, "messages", root_dmesg(1, "grep '^<[0-4]>' | sed 's/^<[0-9]>//' | tail -60", "dmesg -r 2>/dev/null | grep '^<[0-4]>' | sed 's/^<[0-9]>//' | tail -60"));   /* (1.6.1 Part 11) */
	sadd(&s, "},\"memory\":{\"total\":%lld,\"available\":%lld,\"cached\":%lld,\"buffers\":%lld,\"swapTotal\":%lld,\"swapFree\":%lld",
		meminfo_kb("MemTotal"), meminfo_kb("MemAvailable"), meminfo_kb("Cached"), meminfo_kb("Buffers"), meminfo_kb("SwapTotal"), meminfo_kb("SwapFree"));
	/* compressed swap in memory (zram): what was stored, what it takes */
	{ unsigned long long o = 0, c = 0, m = 0; FILE *f = fopen("/sys/block/zram0/mm_stat", "r"); if (f) { if (fscanf(f, "%llu %llu %llu", &o, &c, &m) != 3) o = c = m = 0; fclose(f); }
	  sadd(&s, ",\"zramStored\":%llu,\"zramUsed\":%llu}", o, m); }
	sadd(&s, ",\"cpu\":{\"model\":");
	{ char *m = run_out("grep -m1 'model name' /proc/cpuinfo | cut -d: -f2- | sed 's/^ *//'"); trim(m); sjson(&s, m); free(m); }
	{ char *f = run_out("awk -F: '/cpu MHz/{s+=$2;n++}END{if(n)printf \"%.0f\",s/n}' /proc/cpuinfo"); trim(f); sadd(&s, ",\"threads\":%ld,\"mhz\":%s", sysconf(_SC_NPROCESSORS_ONLN), *f ? f : "null"); free(f); }
	{ char *t = run_out("cat /sys/class/thermal/thermal_zone*/temp 2>/dev/null | sort -n | tail -1"); trim(t); if (*t) sadd(&s, ",\"tempC\":%.1f}", atof(t) / 1000.0); else sadd(&s, ",\"tempC\":null}"); free(t); }
	sadd(&s, ",\"battery\":"); battery(&s);
	jtext(&s, "machine", run_out("echo \"$(cat /sys/class/dmi/id/sys_vendor 2>/dev/null) $(cat /sys/class/dmi/id/product_name 2>/dev/null)\""));
	jtext(&s, "firmware", run_out("cat /sys/class/dmi/id/bios_vendor /sys/class/dmi/id/bios_version 2>/dev/null | tr '\\n' ' '"));
	/* graphics: card, PCI vendor:device, driver; then how the screen is driven (graphics card or software display) */
	jtext(&s, "gpu", run_out("for d in /sys/class/drm/card[0-9]; do [ -e $d/device/vendor ] || continue; dr=$(readlink $d/device/driver 2>/dev/null); echo \"${d##*/} $(cat $d/device/vendor):$(cat $d/device/device) ${dr##*/}\"; done"));
	/* what draws (1.2.4): the renderer glamor uses on the graphics card, and NVIDIA's GSP firmware (nouveau) */
	jtext(&s, "renderer", run_out("sed -n 's/.*glamor X acceleration enabled on \\(.*\\)$/\\1/p' " RUN "/Xorg.log 2>/dev/null | head -1"));
	{ char *mods = slurp("/proc/modules", NULL); int nv = mods && (!strncmp(mods, "nouveau ", 8) || strstr(mods, "\nnouveau ")); free(mods);   /* (1.6.1 Part 11) */
	  jtext(&s, "gsp", nv ? root_dmesg(0, "grep -i 'nouveau' | grep -iE 'gsp|firmware' | sed 's/^\\[[^]]*\\] *//' | tail -2", "grep -q '^nouveau ' /proc/modules && { dmesg 2>/dev/null | grep -i 'nouveau' | grep -iE 'gsp|firmware' | sed 's/^\\[[^]]*\\] *//' | tail -2; } || true") : strdup("")); }
	jtext(&s, "display", run_out("echo \"$(cat " RUN "/display-mode 2>/dev/null) | $(cat " RUN "/screen-actual 2>/dev/null) | $(cat " RUN "/display-reason 2>/dev/null)\""));
	jtext(&s, "audio", slurp("/proc/asound/cards", NULL));
	jtext(&s, "audio_pcm", slurp("/proc/asound/pcm", NULL));
	/* 1.5.4: Thunderbolt and USB4: the protection and the devices, approved or not */
	{ const char *av[] = { "devices", "tb", "json", NULL };   /* (1.6.1 Part 11: as before, nothing without the bus) */
	  jtext(&s, "thunderbolt", access("/sys/bus/thunderbolt", F_OK) ? strdup("") : root_dev_out(av, 0, "[ -d /sys/bus/thunderbolt ] && /usr/lib/rudolf/thunderbolt json 2>/dev/null || true")); }
	/* 1.5.3: devices with no driver ("bus|id|kind|name" a line), so a report says what this computer is missing */
	jtext(&s, "unsupported", run_out("/usr/lib/rudolf/devplug unsupported 2>/dev/null"));
	jtext(&s, "input", run_out("sed -n 's/^N: Name=\"\\(.*\\)\"$/\\1/p' /proc/bus/input/devices 2>/dev/null"));
	/* network adapters: name, state, speed (Mb/s), bytes received, bytes sent, kind, driver (1.2.4) */
	/* 1.4.4: network hardware only: virtual interfaces (no device: tunnels such as sit0, bridges, VPNs) are left out */
	jtext(&s, "net", run_out("for d in /sys/class/net/*; do n=${d##*/}; [ $n = lo ] && continue; [ -e $d/device ] || continue; dr=$(readlink $d/device/driver 2>/dev/null); echo \"$n $(cat $d/operstate 2>/dev/null) $(cat $d/speed 2>/dev/null || echo -) $(cat $d/statistics/rx_bytes) $(cat $d/statistics/tx_bytes) $([ -d $d/wireless ] && echo wifi || echo wired) ${dr##*/}\"; done"));
	/* storage: device, size, used, where (bytes) */
	jtext(&s, "storage", run_out("df -kP 2>/dev/null | awk 'NR>1 && $1 ~ /^\\/dev\\//{print $1, $2*1024, $3*1024, $6}'"));
	{
		char *url = slurp(RUN "/desktop-url", NULL);
		int shell = url && strstr(url, "isolated-app://") != NULL; free(url);
		sadd(&s, ",\"services\":{\"rudolfd\":true,\"display\":%s,\"sound\":%s,\"wifi\":%s,\"shell\":%s,\"shellFailed\":%s,\"webWindow\":%s,\"linuxApps\":%s,\"x\":%s}",
			running("[r]udolf-display") ? "true" : "false", running("[p]ulseaudio") ? "true" : "false", running("[w]pa_supplicant") ? "true" : "false",
			shell && running("[r]udolf-launch") ? "true" : "false", shell_failed_now() ? "true" : "false",
			running("[c]lass=RudolfWeb") ? "true" : "false", running("[r]udolf-debian") ? "true" : "false", running("X[v]fb|X[o]rg") ? "true" : "false");
	}
	jtext(&s, "session", run_out("{ tail -25 " RUN "/session.log; rudolf-display --read log | tail -10; } 2>/dev/null"));   /* (1.6.5: and rudolf-display's own) */
	/* 1.6.4 (docs/plan-1.6.4.md Part 19, item 3): what the sound's start and its checks did (usr/lib/rudolf/sound's sound.log) */
	jtext(&s, "sound", run_out("tail -20 " RUN "/sound.log 2>/dev/null"));
	sadd(&s, "}");
	reply_json(r->fd, &s);
}

/* every process: pid, parent, owner, name, state, memory (RSS), CPU share since the last look, what it is (tag),
   whether it may be ended (protected), and its command line (shortened). Tags: kernel, desktop (the desktop's
   Chromium and rudolf-launch), web (Chromium pages: the desktop and Oracle's tabs), gpu, network, audio, chromium
   (Chromium's other helpers), webwindow (the browser window for sign-in sites), app (the person's programs), system. */
#define MAXP 4096
struct pinfo { int pid, ppid, uid; char name[32], state; long long rss; unsigned long long ticks; char cmd[400]; const char *tag; int prot; };
static int read_proc(int pid, struct pinfo *p)
{
	char path[64], buf[1024];
	snprintf(path, sizeof path, "/proc/%d/stat", pid);
	int f = open(path, O_RDONLY); if (f < 0) return 0;
	ssize_t n = read(f, buf, sizeof buf - 1); close(f); if (n <= 0) return 0; buf[n] = 0;
	char *a = strchr(buf, '('), *b = strrchr(buf, ')'); if (!a || !b) return 0;
	memset(p, 0, sizeof *p); p->pid = pid;
	size_t nl = b - a - 1; if (nl >= sizeof p->name) nl = sizeof p->name - 1; memcpy(p->name, a + 1, nl);
	unsigned long long ut = 0, st = 0; int ppid = 0; char state = '?';
	if (sscanf(b + 2, "%c %d %*d %*d %*d %*d %*u %*u %*u %*u %*u %llu %llu", &state, &ppid, &ut, &st) < 4) return 0;
	p->state = state; p->ppid = ppid; p->ticks = ut + st;
	snprintf(path, sizeof path, "/proc/%d/statm", pid);
	FILE *m = fopen(path, "r"); long long sz = 0, res = 0; if (m) { if (fscanf(m, "%lld %lld", &sz, &res) != 2) res = 0; fclose(m); }
	p->rss = res * sysconf(_SC_PAGESIZE);
	snprintf(path, sizeof path, "/proc/%d/status", pid);
	FILE *u = fopen(path, "r"); p->uid = -1; if (u) { char l[256]; while (fgets(l, sizeof l, u)) if (!strncmp(l, "Uid:", 4)) { p->uid = atoi(l + 4); break; } fclose(u); }
	snprintf(path, sizeof path, "/proc/%d/cmdline", pid);
	f = open(path, O_RDONLY);
	if (f >= 0) { n = read(f, p->cmd, sizeof p->cmd - 1); close(f); if (n > 0) { for (ssize_t i = 0; i < n; i++) if (!p->cmd[i]) p->cmd[i] = ' '; p->cmd[n] = 0; trim(p->cmd); } }
	return 1;
}
static int nprocs(struct pinfo *ps)
{
	DIR *d = opendir("/proc"); struct dirent *e; int n = 0;
	while (d && (e = readdir(d)) && n < MAXP) { int pid = atoi(e->d_name); if (pid > 0 && read_proc(pid, &ps[n])) n++; }
	if (d) closedir(d);
	return n;
}
static struct pinfo *pfind(struct pinfo *ps, int n, int pid) { for (int i = 0; i < n; i++) if (ps[i].pid == pid) return &ps[i]; return NULL; }
static void tag_procs(struct pinfo *ps, int n)
{
	int me = getppid();   /* rudolfd (each request is a child of it) */
	for (int i = 0; i < n; i++) {
		struct pinfo *p = &ps[i]; const char *c = p->cmd;
		int chrome = strstr(c, "/chrome") != NULL || !strcmp(p->name, "chrome");
		if (!*c || p->pid == 2 || p->ppid == 2) { p->tag = "kernel"; p->prot = 1; continue; }
		if (p->pid == 1 || p->pid == me || p->pid == getpid() || !strcmp(p->name, "rudolfd") || !strcmp(p->name, "rudolf-display") || !strcmp(p->name, "Xorg") || !strcmp(p->name, "Xvfb") || strstr(c, "/usr/lib/rudolf/session")) { p->tag = "system"; p->prot = 1; continue; }
		if (!strcmp(p->name, "rudolf-launch")) { p->tag = "desktop"; p->prot = 1; continue; }
		if (chrome && strstr(c, "--class=RudolfWeb")) { p->tag = "webwindow"; continue; }
		if (chrome && strstr(c, "--rudolf-kiosk") && !strstr(c, "--type=")) { p->tag = "desktop"; p->prot = 1; continue; }
		if (chrome) {
			if (strstr(c, "--type=renderer")) p->tag = strstr(c, "--extension-process") ? "chromium" : "web";
			else if (strstr(c, "--type=gpu-process")) p->tag = "gpu";
			else if (strstr(c, "NetworkService")) p->tag = "network";
			else if (strstr(c, "AudioService")) p->tag = "audio";
			else p->tag = "chromium";
			continue;
		}
		p->tag = p->uid == 1000 ? "app" : "system";
	}
	/* Chromium's helpers belong to the browser window for sign-in sites when that is their ancestor */
	for (int i = 0; i < n; i++) {
		struct pinfo *p = &ps[i];
		if (strcmp(p->tag, "web") && strcmp(p->tag, "gpu") && strcmp(p->tag, "network") && strcmp(p->tag, "audio") && strcmp(p->tag, "chromium")) continue;
		struct pinfo *q = p;
		for (int k = 0; k < 8 && q; k++) { q = pfind(ps, n, q->ppid); if (q && q->tag && !strcmp(q->tag, "webwindow") ) { p->tag = "webwindow"; break; } }
	}
}
/* (1.6.3, docs/plan-1.6.3.md Part 4) each Oracle tab's process, for its tooltip, from Oracle's own Chromium (Native, the encrypted
   setting, Tor windows): each of its rudolf-launch writes /run/user/1000/rudolf-tabmem-oPID.json ({time, ftime, frames, mem}), passed on
   as "oframes": [...] while that rudolf-launch runs. (The desktop's Chromium's are in "pages".) */
/* one JSON object and nothing after it: brackets balanced outside strings, none closed below its first level before the end */
static int procs_one_object(const char *b)
{
	int depth = 0, instr = 0; const char *p = b;
	for (; *p; p++) {
		if (instr) { if (*p == '\\' && p[1]) p++; else if (*p == '"') instr = 0; continue; }
		if (*p == '"') instr = 1; else if (*p == '{' || *p == '[') depth++;
		else if (*p == '}' || *p == ']') { if (--depth < 0) return 0; if (!depth) return p[1] == 0; }
		else if ((unsigned char)*p < 0x20 && *p != ' ' && *p != '\n') return 0;
	}
	return 0;
}
static void procs_oracle_frames(str *s)
{
	DIR *d = opendir("/run/user/1000"); if (!d) return;
	struct dirent *e; int n = 0;
	sadd(s, ",\"oframes\":[");
	while ((e = readdir(d)) && n < 8) {
		int pid = 0; char tail[8] = "";
		if (sscanf(e->d_name, "rudolf-tabmem-o%d.%7s", &pid, tail) != 2 || pid <= 1 || strcmp(tail, "json")) continue;
		{ char cp[64]; snprintf(cp, sizeof cp, "/proc/%d/comm", pid); char *c = slurp(cp, NULL); int live = c && !strncmp(c, "rudolf-launch", 13); free(c);
		  if (!live) continue; }   /* (its rudolf-launch has gone: no signal is sent, the request stays narrow) */
		char path[300]; snprintf(path, sizeof path, "/run/user/1000/%.200s", e->d_name);
		char *b = slurp(path, NULL); if (b && b[0] == '{' && strlen(b) < (1 << 20)) { trim(b); if (procs_one_object(b)) { sadd(s, "%s%s", n ? "," : "", b); n++; } }
		free(b);
	}
	closedir(d); sadd(s, "]");
}
static void api_processes(struct req *r)
{
	struct pinfo *ps = calloc(MAXP, sizeof *ps); if (!ps) { reply_err(r->fd, 500, "out of memory"); return; }
	int n = nprocs(ps); tag_procs(ps, n);
	unsigned long long busy, total; cpu_times(&busy, &total);
	/* the CPU share since the previous look (kept in a file: each request runs in its own process) */
	unsigned long long ptotal = 0; char *prev = slurp(RUN "/procs.prev", NULL);
	if (prev) ptotal = strtoull(prev, NULL, 10);
	str nx = {0}; sadd(&nx, "%llu\n", total);
	str s = {0}; sadd(&s, "{\"ok\":true,\"threads\":%ld,\"items\":[", sysconf(_SC_NPROCESSORS_ONLN));
	for (int i = 0; i < n; i++) {
		struct pinfo *p = &ps[i];
		double cpu = -1;
		if (prev && total > ptotal) {
			char key[32]; snprintf(key, sizeof key, "\n%d ", p->pid);
			char *at = strstr(prev, key);
			if (at) { unsigned long long t0 = strtoull(at + strlen(key), NULL, 10); if (p->ticks >= t0) cpu = 100.0 * (p->ticks - t0) / (total - ptotal); }
		}
		sadd(&nx, "%d %llu\n", p->pid, p->ticks);
		const char *user = p->uid == 0 ? "root" : p->uid == 1000 ? "rudolf" : "";
		sadd(&s, "%s{\"pid\":%d,\"ppid\":%d,\"user\":", i ? "," : "", p->pid, p->ppid);
		if (*user) sjson(&s, user); else sadd(&s, "\"%d\"", p->uid);
		sadd(&s, ",\"name\":"); sjson(&s, p->name);
		sadd(&s, ",\"state\":\"%c\",\"rss\":%lld,\"cpu\":", p->state, p->rss);
		if (cpu >= 0) sadd(&s, "%.1f", cpu); else sadd(&s, "null");
		sadd(&s, ",\"tag\":\"%s\",\"prot\":%s,\"cmd\":", p->tag, p->prot ? "true" : "false");
		/* Chromium's command lines are long and the same: its kind is enough */
		char cmd[200]; const char *t = strstr(p->cmd, "--type=");
		if (strstr(p->cmd, "/chrome")) { snprintf(cmd, sizeof cmd, "chrome %.*s", t ? (int)strcspn(t, " ") : 0, t ? t : ""); }
		else snprintf(cmd, sizeof cmd, "%s", p->cmd);
		sjson(&s, cmd); sadd(&s, "}");
	}
	sadd(&s, "]");
	/* the memory of each page (the desktop and Oracle's tabs), measured by rudolf-launch while Task Manager looks */
	write_str("/run/user/1000/rudolf-tabmem.want", "1");
	char *pg = slurp("/run/user/1000/rudolf-tabmem.json", NULL);
	if (pg && pg[0] == '{') { trim(pg); sadd(&s, ",\"pages\":%s", pg); }
	free(pg);
	procs_oracle_frames(&s);   /* (1.6.3: Oracle's own Chromium's tabs, each tab's process) */
	sadd(&s, "}");
	write_str(RUN "/procs.prev", nx.b ? nx.b : ""); free(nx.b); free(prev); free(ps);
	reply_json(r->fd, &s);
}
/* 1.4.7: memory. What the start-up set up (compressed swap in memory, /run/rudolf/memory), whether memory is critical
   now, and the pages the memory guard (rudolf-memguard) ended: [{time, pid, rss}], the last 20. Oracle asks when one
   of its tabs stops, to say why. */
/* 1.5.6: what fills the disk (Settings › Storage and backup). /usr/lib/rudolf/storage-measure counts it into
   RUN/storage.json (a large Steam library takes a while); "measure" starts it unless it is running, and GET storage
   gives the last result, and whether a count is running. */
static int storage_running(void)
{
	char *p = slurp(RUN "/storage.pid", NULL); int pid = p ? atoi(p) : 0; free(p);
	return pid > 1 && !kill(pid, 0);
}
static void api_storage(struct req *r, int measure)
{
	if (measure && !storage_running())
		run("sh -c 'echo $$ > " RUN "/storage.pid; exec /usr/lib/rudolf/storage-measure " RUN "/storage.json' >/dev/null 2>&1 </dev/null &");
	if (measure) { int i; for (i = 0; i < 20 && !storage_running(); i++) usleep(50000); }
	char *j = slurp(RUN "/storage.json", NULL);
	str s = {0}; sadd(&s, "{\"ok\":true,\"measuring\":%s,\"result\":%s}", storage_running() ? "true" : "false", j && *j == '{' ? j : "null");
	free(j); reply_json(r->fd, &s);
}
/* 1.5.7 (plan stage 7): Settings › System health › Memory. GET: the choices (zram auto|small|off, applied at the next
   start-up by /usr/lib/rudolf/memory; closeApps: the memory guard may quit apps with no window open) and the memory
   now (in use, the compressed swap's size, what it holds and what that takes). POST zram=…&closeApps=0|1 keeps them in
   /persist/etc/rudolf-memory (an installed Rudolf OS only). */
#define MEMCONF PERSIST "/etc/rudolf-memory"
static void api_memory_settings(struct req *r, int post)
{
	char z[8] = "auto"; int ca = 1, vl = 0;
	char *c = slurp(MEMCONF, NULL);
	if (c) { for (char *sv, *l = strtok_r(c, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strcmp(l, "zram=auto") || !strcmp(l, "zram=small") || !strcmp(l, "zram=off")) snprintf(z, sizeof z, "%s", l + 5);
		else if (!strcmp(l, "close_apps=0")) ca = 0; else if (!strcmp(l, "close_apps=1")) ca = 1;
		else if (!strcmp(l, "video_log=1")) vl = 1; } free(c); }
	if (post) {
		if (access(RUN "/persistent", F_OK)) { reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
		const char *zq = qparam(r->query, "zram");
		if (zq && *zq) { if (strcmp(zq, "auto") && strcmp(zq, "small") && strcmp(zq, "off")) { reply_err(r->fd, 400, "zram is auto, small or off"); return; } snprintf(z, sizeof z, "%s", zq); }
		const char *cq = qparam(r->query, "closeApps");
		if (cq && *cq) { if (strcmp(cq, "0") && strcmp(cq, "1")) { reply_err(r->fd, 400, "closeApps is 0 or 1"); return; } ca = cq[0] == '1'; }
		const char *vq = qparam(r->query, "videoLog");   /* 1.5.8: the Lite desktop logs GStreamer's warnings (session); 1.6.0: Native too */
		if (vq && *vq) { if (strcmp(vq, "0") && strcmp(vq, "1")) { reply_err(r->fd, 400, "videoLog is 0 or 1"); return; } vl = vq[0] == '1'; }
		mkdir(PERSIST "/etc", 0755);
		char b[96]; snprintf(b, sizeof b, "zram=%s\nclose_apps=%d\nvideo_log=%d\n", z, ca, vl); write_str(MEMCONF ".tmp", b);
		if (rename(MEMCONF ".tmp", MEMCONF)) { reply_err(r->fd, 500, "could not save"); return; }
	}
	str s = {0}; sadd(&s, "{\"ok\":true,\"zram\":\"%s\",\"closeApps\":%s,\"videoLog\":%s,\"persistent\":%s", z, ca ? "true" : "false", vl ? "true" : "false", access(RUN "/persistent", F_OK) ? "false" : "true");
	sadd(&s, ",\"total\":%lld,\"available\":%lld,\"swapTotal\":%lld,\"swapFree\":%lld", meminfo_kb("MemTotal"), meminfo_kb("MemAvailable"), meminfo_kb("SwapTotal"), meminfo_kb("SwapFree"));   /* (1.5.8: meminfo_kb gives bytes already; they were 1024 times too big) */
	{ unsigned long long ds = 0, o = 0, cm = 0, m = 0; FILE *f = fopen("/sys/block/zram0/disksize", "r"); if (f) { if (fscanf(f, "%llu", &ds) != 1) ds = 0; fclose(f); }
	  f = fopen("/sys/block/zram0/mm_stat", "r"); if (f) { if (fscanf(f, "%llu %llu %llu", &o, &cm, &m) != 3) o = cm = m = 0; fclose(f); }
	  char *on = slurp("/proc/swaps", NULL); int active = on && strstr(on, "/dev/zram0") != NULL; free(on);
	  sadd(&s, ",\"compressed\":{\"size\":%llu,\"stored\":%llu,\"used\":%llu,\"on\":%s}", ds, o, m, active ? "true" : "false"); }
	char *m = slurp(RUN "/memory", NULL); if (m) trim(m); sadd(&s, ",\"setup\":"); sjson(&s, m ? m : ""); free(m);
	sadd(&s, "}"); reply_json(r->fd, &s);
}
/* 1.5.9: where the memory goes, for Task Manager (docs/plan-memdebug.md). Every figure is one the kernel gives with
   Secure Boot and lockdown on; together they come to the memory in use (all of it minus what is free). What none of
   them shows (the graphics driver's page pool, network buffers, what the kernel took while starting) is "other". */
static void api_memory_breakdown(struct req *r)
{
	long long total = meminfo_kb("MemTotal"), freeb = meminfo_kb("MemFree"), avail = meminfo_kb("MemAvailable");
	long long anon = meminfo_kb("AnonPages"), cache = meminfo_kb("Cached") + meminfo_kb("Buffers"), shm = meminfo_kb("Shmem");
	long long kern = meminfo_kb("Slab") + meminfo_kb("KernelStack") + meminfo_kb("PageTables") + meminfo_kb("VmallocUsed") + meminfo_kb("Percpu");
	long long sec = meminfo_kb("SecPageTables"); if (sec > 0) kern += sec;
	long long gtt = 0, zram = 0, hmb = 0; char p[128];
	for (int i = 0; i < 4; i++) { snprintf(p, sizeof p, "/sys/class/drm/card%d/device/mem_info_gtt_used", i); char *g = slurp(p, NULL); if (g) { gtt += atoll(g); free(g); } }
	char *z = slurp("/sys/block/zram0/mm_stat", NULL); if (z) { long long o, c, u; if (sscanf(z, "%lld %lld %lld", &o, &c, &u) == 3) zram = u; free(z); }
	char *h = slurp(RUN "/hmb-mib", NULL); if (h) { hmb = atoll(h) << 20; free(h); }
	long long used = total - freeb, other = used - anon - cache - kern - gtt - zram - hmb; if (other < 0) other = 0;
	str s = {0};
	sadd(&s, "{\"ok\":true,\"total\":%lld,\"free\":%lld,\"available\":%lld,\"programs\":%lld,\"cache\":%lld,\"shared\":%lld,\"kernel\":%lld,\"graphics\":%lld,\"compressed\":%lld,\"ssd\":%lld,\"other\":%lld}",
	     total, freeb, avail, anon, cache, shm, kern, gtt, zram, hmb, other);
	reply_json(r->fd, &s);
}
/* 1.5.9: clear the file cache (Task Manager's "Clear cache"; game mode at its start). Linux gives the cache back by
   itself, but more slowly than a game can ask for memory (FNF on the Vivobook, 2026-11-12): dropping it first leaves
   free memory ready. Only clean cached files are dropped (drop_caches 1): nothing is lost, files are read again
   when used. Once every 10 s at most. Answers how much became free. */
static void api_memory_dropcache(struct req *r)
{
	static time_t last; time_t now = time(NULL);
	if (now - last < 10) { reply_err(r->fd, 429, "the cache was cleared a moment ago"); return; }
	last = now;
	long long before = meminfo_kb("MemFree"), cache0 = meminfo_kb("Cached");
	sync();
	const char *av[] = { "power", "dropcache", NULL }; int pst = root_have("power") ? root_power(av, NULL, 0) : -2, ok = !pst;   /* (1.6.1 Part 11) */
	if (pst == -2) { int f = open("/proc/sys/vm/drop_caches", O_WRONLY | O_CLOEXEC); ok = f >= 0 && write(f, "1", 1) == 1; if (f >= 0) close(f); }
	if (!ok) { reply_err(r->fd, 500, "the cache could not be cleared"); return; }
	long long after = meminfo_kb("MemFree"), cache1 = meminfo_kb("Cached");
	str s = {0}; sadd(&s, "{\"ok\":true,\"freed\":%lld,\"cacheBefore\":%lld,\"cacheAfter\":%lld}", after > before ? after - before : 0, cache0, cache1);
	reply_json(r->fd, &s);
}
static void api_memory(struct req *r)
{
	str s = {0}; sadd(&s, "{\"ok\":true,\"now\":%lld,\"setup\":", (long long)time(NULL));
	char *m = slurp(RUN "/memory", NULL); if (m) trim(m); sjson(&s, m ? m : ""); free(m);
	struct stat st; int crit = !stat(RUN "/memguard.critical", &st) && time(NULL) - st.st_mtime < 15;
	sadd(&s, ",\"critical\":%s,\"available\":%lld,\"total\":%lld,\"events\":[", crit ? "true" : "false", meminfo_kb("MemAvailable"), meminfo_kb("MemTotal"));
	char *e = slurp(RUN "/memguard.events", NULL); int n = 0;
	if (e) {
		int lines = 0; for (char *c = e; *c; c++) if (*c == '\n') lines++;
		char *save = NULL; int i = 0;
		for (char *l = strtok_r(e, "\n", &save); l; l = strtok_r(NULL, "\n", &save), i++) {
			long long t, rss; int pid; char app[64] = ""; if (i < lines - 20 || sscanf(l, "%lld %d %lld %63[^\n]", &t, &pid, &rss, app) < 3) continue;
			sadd(&s, "%s{\"time\":%lld,\"pid\":%d,\"rss\":%lld,\"app\":", n++ ? "," : "", t, pid, rss); sjson(&s, app); sadd(&s, "}");
		}
		free(e);
	}
	sadd(&s, "]}");
	reply_json(r->fd, &s);
}
/* 1.4.7: which page process is the desktop's own, for the memory guard. Chromium does not say which renderer process
   holds which page (Controlled Frames have no getProcessId), and its renderers' command lines are the same. So the
   desktop page says it itself: step=start (the CPU time of every web page process), then it keeps its processor busy
   for about half a second, then step=end: the page process that used most of that time is the desktop's (it must have
   used over half of it, and twice as much as any other). Its pid goes to /run/rudolf/desktop-renderer, which
   rudolf-memguard never ends. Done each time the desktop page loads. */
static void api_memory_iam(struct req *r)
{
	char *st = qparam(r->query, "step");
	struct pinfo *ps = calloc(MAXP, sizeof *ps); if (!ps || !st) { free(ps); reply_err(r->fd, 400, "step=start or step=end"); return; }
	int n = nprocs(ps); tag_procs(ps, n);
	struct timespec now; clock_gettime(CLOCK_MONOTONIC, &now); long long ms = now.tv_sec * 1000LL + now.tv_nsec / 1000000;
	if (!strcmp(st, "start")) {
		str s = {0}; sadd(&s, "%lld\n", ms);
		for (int i = 0; i < n; i++) if (ps[i].tag && !strcmp(ps[i].tag, "web") && strstr(ps[i].cmd, "--type=renderer")) sadd(&s, "%d %llu\n", ps[i].pid, ps[i].ticks);
		write_str(RUN "/iam.start", s.b ? s.b : ""); free(s.b); free(ps); reply_ok(r->fd, "started"); return;
	}
	char *prev = slurp(RUN "/iam.start", NULL); if (!prev) { free(ps); reply_err(r->fd, 409, "step=start first"); return; }
	long long t0 = atoll(prev), el = ms - t0; long hz = sysconf(_SC_CLK_TCK);
	int best = 0; double b1 = 0, b2 = 0;
	for (int i = 0; i < n; i++) {
		if (!ps[i].tag || strcmp(ps[i].tag, "web") || !strstr(ps[i].cmd, "--type=renderer")) continue;
		char key[32]; snprintf(key, sizeof key, "\n%d ", ps[i].pid); char *at = strstr(prev, key); if (!at) continue;
		double used = (double)(ps[i].ticks - strtoull(at + strlen(key), NULL, 10)) * 1000.0 / hz;
		if (used > b1) { b2 = b1; b1 = used; best = ps[i].pid; } else if (used > b2) b2 = used;
	}
	free(prev); free(ps); unlink(RUN "/iam.start");
	str s = {0};
	int found = best && el >= 200 && el < 5000 && b1 >= el * 0.5 && b1 >= 2 * b2;
	if (found) { char b[32]; snprintf(b, sizeof b, "%d\n", best); write_str(RUN "/desktop-renderer", b); }
	sadd(&s, "{\"ok\":%s,\"pid\":%d,\"ms\":%lld,\"used\":%.0f,\"next\":%.0f}", found ? "true" : "false", found ? best : 0, el, b1, b2);
	reply_json(r->fd, &s);
}
/* ending a process (Task Manager). The desktop asks for an administrator's password first; the processes that keep
   Rudolf OS running are refused here whatever the caller says. */
/* 1.5.7: End process tree. The process PID and every process it started, and theirs, breadth first (each after its
   parent) into ORDER (indexes into PS); a process Rudolf OS needs is left out with what runs under it, and counted in
   KEPT. Returns how many. */
static int proc_tree(struct pinfo *ps, int n, int pid, int *order, int *kept)
{
	char *in = calloc(n ? n : 1, 1); int no = 0; *kept = 0; if (!in) return 0;
	for (int i = 0; i < n; i++) if (ps[i].pid == pid) { in[i] = 1; order[no++] = i; break; }
	for (int k = 0; k < no; k++)
		for (int i = 0; i < n; i++) if (!in[i] && ps[i].ppid == ps[order[k]].pid) { in[i] = 1; if (ps[i].prot) { (*kept)++; continue; } order[no++] = i; }
	free(in); return no;
}
/* all stopped first (none starts another or notices the others going), then ended children before their parents */
static int proc_tree_end(struct pinfo *ps, int *order, int no, int force)
{
	for (int k = 0; k < no; k++) kill(ps[order[k]].pid, SIGSTOP);
	int ended = 0;
	for (int k = no; k-- > 0;) { int q = ps[order[k]].pid; if (!kill(q, force ? SIGKILL : SIGTERM)) ended++; kill(q, SIGCONT); }
	return ended;
}
static void api_proc_end(struct req *r)
{
	char *a = qparam(r->query, "pid"); int pid = a ? atoi(a) : 0;
	char *f = qparam(r->query, "force"); int force = f && *f == '1';
	if (pid <= 1) { reply_err(r->fd, 400, "which process?"); return; }
	struct pinfo *ps = calloc(MAXP, sizeof *ps); if (!ps) { reply_err(r->fd, 500, "out of memory"); return; }
	int n = nprocs(ps); tag_procs(ps, n);
	struct pinfo *p = pfind(ps, n, pid);
	if (!p) { free(ps); reply_err(r->fd, 404, "that process has already ended"); return; }
	if (p->prot) { free(ps); reply_err(r->fd, 403, "Rudolf OS needs this process to keep running, so it cannot be ended"); return; }
	char name[32]; snprintf(name, sizeof name, "%s", p->name);
	/* 1.5.7: tree=1, End process tree (as in Windows XP's Task Manager): the process and every process it started, and
	   theirs. All are stopped first (so none starts another or notices the others going), then ended, children before
	   their parents; processes Rudolf OS needs are left running (with whatever runs under them), and counted */
	char *tr = qparam(r->query, "tree");
	if (tr && *tr == '1') {
		int *order = calloc(n, sizeof *order), kept = 0;
		if (!order) { free(ps); reply_err(r->fd, 500, "out of memory"); return; }
		int no = proc_tree(ps, n, pid, order, &kept), ended = -2;
		/* (1.6.1 Part 11: by the procs helper, which checks again what must keep running; rudolfd-rootother.inc) */
		{ int *pl = calloc(no ? no : 1, sizeof *pl), *er = calloc(no ? no : 1, sizeof *er), st = -2;
		  if (pl && er) { for (int k = 0; k < no; k++) pl[k] = ps[order[k]].pid; st = root_procs_end(pl, no, 1, force, er); }
		  if (st != -2) { ended = 0; if (!st) for (int k = 0; k < no; k++) if (!er[k]) ended++; }
		  free(pl); free(er); }
		if (ended == -2) ended = proc_tree_end(ps, order, no, force);
		free(order); free(ps);
		str s = {0}; sadd(&s, "{\"ok\":true,\"message\":"); sjson(&s, name); sadd(&s, ",\"ended\":%d,\"kept\":%d}", ended, kept); reply_json(r->fd, &s); return;
	}
	free(ps);
	{ int er = 0, st = root_procs_end(&pid, 1, 0, force, &er);   /* (1.6.1 Part 11: by the procs helper, as below) */
	  if (st == -1) { reply_err(r->fd, 500, strerror(EPERM)); return; }
	  if (!st && er) { reply_err(r->fd, 500, strerror(er)); return; }
	  if (st == -2 && kill(pid, force ? SIGKILL : SIGTERM)) { reply_err(r->fd, 500, strerror(errno)); return; } }
	str s = {0}; sadd(&s, "{\"ok\":true,\"message\":"); sjson(&s, name); sadd(&s, "}"); reply_json(r->fd, &s);
}
/* restarting a service: sound (PulseAudio), wifi (reconnect), display (rudolf-display; the session starts it again) */
static void api_service(struct req *r)
{
	char *n = qparam(r->query, "name");
	if (!n) { reply_err(r->fd, 400, "which service?"); return; }
	int rc = -1;
	if (!strcmp(n, "sound")) { const char *av[] = { "sound", "restart", NULL }; rc = root_ui_run(av, 0, "/usr/lib/rudolf/sound restart >>" RUN "/sound.log 2>&1"); }   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
	else if (!strcmp(n, "wifi")) { const char *av[] = { "network", "wifi", "reconnect", NULL }; rc = root_have("network") ? root_net(av, 1) : -2;   /* (1.6.1 Part 11) */
		if (rc == -2) rc = run("/usr/lib/rudolf/wifi.sh reconnect >/dev/null 2>&1"); }
	else if (!strcmp(n, "display")) { const char *av[] = { "screen", "restart-display", NULL }; rc = root_ui_run(av, 0, "pkill -x rudolf-display >/dev/null 2>&1; true"); }
	else { reply_err(r->fd, 404, "unknown service"); return; }
	if (rc) reply_err(r->fd, 500, "it did not start again"); else reply_ok(r->fd, n);
}

/* ------------------------------------------------------------- downloads (1.2.1) */
/* Chromium saves every website download in INCOMING (its download folder, set by policy); when one is finished
   the desktop checks it (file type, antivirus, size) and asks here to keep it in Downloads, hold it in QUARANTINE,
   or delete it. Files kept in Downloads are opened through a link (/dlf/<id>) that needs no token, so a video
   or a PDF can be read in pieces by the page. */
/* 1.5.6: DLPUB is the name the desktop and Chromium's old policy use; DLHOME is where the files are. While an
   account is signed in, /home/rudolf/Downloads is that account's own Downloads (a bind, like Documents), so the store
   (.incoming, .quarantine, .accounts and the files Linux apps saved before) is reached through its own bind,
   RUN/dl, made before the account's (dl_store_bind). Without that bind (the host tests) DLHOME stays DLPUB. */
#define DLPUB "/home/rudolf/Downloads"
#define DLSTORE RUN "/dl"
static void dl_home_boot(void);
static char DLHOME[64] = DLPUB, INCOMING[96] = DLPUB "/.incoming", QUARANTINE[96] = DLPUB "/.quarantine", DLACCTS[96] = DLPUB "/.accounts";
static int dl_store_bound = 0;   /* 1: RUN/dl is a bind of the store, so Downloads can be the account's own */
static void dl_store_paths(const char *h)
{
	snprintf(DLHOME, sizeof DLHOME, "%s", h); snprintf(INCOMING, sizeof INCOMING, "%s/.incoming", h);
	snprintf(QUARANTINE, sizeof QUARANTINE, "%s/.quarantine", h); snprintf(DLACCTS, sizeof DLACCTS, "%s/.accounts", h);
}
/* Each request is handled in its own process (fork in main), so what dl_store_bind found does not outlive the request
   that made it: every request reads it again from the mounts (dl_store_state, at the start of handle) */
static int dl_mounted_at(const char *where)
{
	FILE *f = fopen("/proc/self/mountinfo", "r"); if (!f) return 0;
	char line[1024]; int yes = 0;
	while (!yes && fgets(line, sizeof line, f)) {
		char *t = line; for (int i = 0; i < 4 && t; i++) { t = strchr(t, ' '); if (t) t++; }   /* the 5th field: the mount point */
		size_t w = strlen(where); if (t && !strncmp(t, where, w) && t[w] == ' ') yes = 1;
	}
	fclose(f); return yes;
}
static int dl_store_mounted(void) { return dl_mounted_at(DLSTORE); }
static int home_nobind;
static void dl_store_state(void)
{
	if (home_nobind) return;
	if (dl_store_mounted()) { dl_store_bound = 1; dl_store_paths(DLSTORE); }
	else { dl_store_bound = 0; dl_store_paths(DLPUB); }
}
/* ---- 1.6.3 (the security review of 2026-11-29): the downloads folder, reached by descriptor
   Everything in Downloads belongs to the desktop user (uid 1000): Downloads itself, .incoming, .quarantine, .accounts and
   each account's folder in it. rudolfd is root, so a path it builds there and then uses by name gives a program of that
   user's the chance to put a link anywhere on the way -- .accounts/ACCT made a link to /etc, and "delete NAME from that
   account's folder" deleted /etc/NAME; .quarantine made a link, and the chown() that gives the quarantine to the desktop
   user gave it the linked folder instead. So Downloads is opened once (dl_base: the desktop user's own folder, wherever
   the session's link leads), every folder below it with no link anywhere (RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS), every
   file in it with O_NOFOLLOW, and each step after is by descriptor: fstatat, unlinkat, renameat2, fchown. */
#include <linux/openat2.h>
static int dl_openat2(int dfd, const char *p, int flags, unsigned long long res)
{
	struct open_how h; memset(&h, 0, sizeof h); h.flags = (unsigned long long)(flags | O_CLOEXEC); h.resolve = res;
	return (int)syscall(SYS_openat2, dfd, p, &h, sizeof h);
}
/* Downloads itself: the desktop user's folder, or root's only where no link leads to it (the store's own bind) */
static int dl_base(int flags)
{
	int f = open(DLHOME, flags | O_DIRECTORY | O_CLOEXEC); struct stat st;
	if (f < 0) return -1;
	if (fstat(f, &st) || !S_ISDIR(st.st_mode)) { close(f); errno = ENOTDIR; return -1; }
	/* the desktop user's (1000), or -- since 1.5.9's per-account Linux users -- the signed-in account's own user's (acct1001 and on:
	   the owner's laptop, 2026-11-29, where the store is acct1001's and every Downloads request was refused): a person's
	   folder, never the system's. Root's only where no link leads to it, below. */
	if (st.st_uid >= 1000 && st.st_uid < 60000) return f;
	if (st.st_uid == 0) {
		int g = dl_openat2(AT_FDCWD, DLHOME, O_PATH | O_DIRECTORY, RESOLVE_NO_SYMLINKS); struct stat s2;
		int same = g >= 0 && !fstat(g, &s2) && s2.st_dev == st.st_dev && s2.st_ino == st.st_ino; if (g >= 0) close(g);
		if (same) return f;
	}
	close(f); errno = EPERM; return -1;
}
/* a folder that is Downloads or under it (a full path that starts with DLHOME), with no link anywhere below Downloads */
static int dl_open_dir(const char *dir, int flags)
{
	size_t l = strlen(DLHOME);
	if (!strcmp(dir, DLHOME)) return dl_base(flags);
	if (strncmp(dir, DLHOME, l) || dir[l] != '/' || !dir[l + 1]) { errno = EPERM; return -1; }
	int b = dl_base(O_PATH); if (b < 0) return -1;
	int f = dl_openat2(b, dir + l + 1, flags | O_DIRECTORY, RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS); int e = errno;
	close(b); errno = e; return f;
}
/* a file in such a folder, itself no link */
static int dl_open_file(const char *path, int flags)
{
	const char *sl = path ? strrchr(path, '/') : NULL; char d[PATH_MAX];
	if (!sl || !sl[1] || (size_t)(sl - path) >= sizeof d) { errno = EPERM; return -1; }
	memcpy(d, path, sl - path); d[sl - path] = 0;
	int dd = dl_open_dir(d, O_PATH); if (dd < 0) return -1;
	int f = dl_openat2(dd, sl + 1, flags | O_NOFOLLOW, RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS); int e = errno;
	close(dd); errno = e; return f;
}
/* a folder of the desktop user's made in Downloads (and given to the user, and its mode, by descriptor) */
static void dl_mkdir_own(const char *dir, mode_t mode)
{
	const char *sl = strrchr(dir, '/'); char par[PATH_MAX]; if (!sl || !sl[1] || (size_t)(sl - dir) >= sizeof par) return;
	memcpy(par, dir, sl - dir); par[sl - dir] = 0;
	int pd = dl_open_dir(par, O_PATH); if (pd < 0) return;
	mkdirat(pd, sl + 1, mode);
	int f = dl_openat2(pd, sl + 1, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS);
	if (f >= 0) { if (fchown(f, 1000, 1000)) {} if (fchmod(f, mode)) {} close(f); }
	close(pd);
}
/* rename by descriptor, never over a file that is there (RENAME_NOREPLACE; where the drive cannot, a look first) */
static int dl_renameat(int sd, const char *sn, int dd, const char *dn)
{
	if (!renameat2(sd, sn, dd, dn, RENAME_NOREPLACE)) return 0;
	if (errno != EINVAL && errno != ENOSYS) return -1;
	struct stat x; if (!fstatat(dd, dn, &x, AT_SYMLINK_NOFOLLOW)) { errno = EEXIST; return -1; }
	return renameat(sd, sn, dd, dn);
}
/* a folder and everything in it, never through a link (an account's folder of large downloads cleared) */
static void dl_rmtree_at(int pd, const char *name, int depth)
{
	struct stat st; if (depth > 64 || fstatat(pd, name, &st, AT_SYMLINK_NOFOLLOW)) return;
	if (!S_ISDIR(st.st_mode)) { unlinkat(pd, name, 0); return; }
	for (int pass = 0; pass < 4; pass++) {
		int f = openat(pd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return;
		DIR *d = fdopendir(f); if (!d) { close(f); return; }
		struct dirent *e; int any = 0;
		while ((e = readdir(d))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; any = 1; dl_rmtree_at(dirfd(d), e->d_name, depth + 1); }
		closedir(d);
		if (!any) break;
	}
	unlinkat(pd, name, AT_REMOVEDIR);
}
/* the folders the session makes; also when the encrypted folder is unlocked (1.5.1) */
static void dl_store_dirs(void)
{
	struct stat st; if (stat(DLHOME, &st) || !S_ISDIR(st.st_mode)) return;
	dl_mkdir_own(INCOMING, 0755); dl_mkdir_own(QUARANTINE, 0700);   /* (1.6.3 review: never chown() through a link) */
}
/* bind the store at RUN/dl. Only while /home/rudolf/Downloads is not an account's bind (at start, and in home_bind
   after home_unbind), so that the real folder is found: a directory in /home/rudolf, or the link into the encrypted
   folder. If the bind fails, RUN/dl is a link to it and Downloads stays out of the account's binds. */
static int home_bind_lock(void); static void home_bind_unlock(void);
static void dl_store_bind_do(void);
static void dl_store_bind(void)
{
	if (root_home_fwd()) { root_home_store(); return; }   /* (1.6.1 Part 11: rudolfd-roothome.inc) */
	int l = home_bind_lock(); dl_store_bind_do(); if (l > 0) home_bind_unlock();   /* (1.6.4: one at a time with the accounts' binds) */
}
static void dl_store_bind_do(void)
{
	/* Downloads in the encrypted folder while it is locked: its name cannot be found yet. RUN/dl is a link to Downloads
	   meanwhile (Chromium's policy points into it; nothing is downloaded before a sign-in), and the bind is made when
	   the folder is unlocked (vault/unlock calls dl_home_boot) */
	char rp[PATH_MAX];
	if (!realpath(DLPUB, rp)) { struct stat l; if (lstat(DLSTORE, &l)) { if (symlink(DLPUB, DLSTORE)) {} } return; }
	struct stat a, b, rs;
	struct stat ls0; int islink = !lstat(DLSTORE, &ls0) && S_ISLNK(ls0.st_mode);   /* a link is not a bind */
	if (!islink && dl_store_mounted() && !stat(DLSTORE, &a) && !stat(rp, &b) && a.st_dev == b.st_dev && a.st_ino == b.st_ino && !stat(RUN, &rs) && rs.st_dev != a.st_dev) { dl_store_bound = 1; dl_store_paths(DLSTORE); dl_store_dirs(); return; }
	/* 1.6.4 (the owner's Vivobook, 2026-12-21): something bound over Downloads is an account's own Downloads, never the store: bound as
	   the store, the sign-in's tidy took every file there for a copy of itself. A store that is there and another folder stays; else
	   there is none this time, and Downloads stays out of the account's binds */
	if (dl_mounted_at(rp)) {
		if (!islink && dl_store_mounted() && !stat(DLSTORE, &a) && !stat(rp, &b) && !(a.st_dev == b.st_dev && a.st_ino == b.st_ino)) { dl_store_bound = 1; dl_store_paths(DLSTORE); return; }
		fprintf(stderr, "rudolfd: an account's Downloads is still bound: the downloads store is not bound now\n"); dl_store_bound = 0; return; }
	for (int k = 0; k < 64 && !umount2(DLSTORE, MNT_DETACH); k++) {}
	struct stat l; if (!lstat(DLSTORE, &l) && S_ISLNK(l.st_mode)) unlink(DLSTORE);
	mkdir(DLSTORE, 0755);
	/* private: the account's bind onto the same folder (through the link into the encrypted folder) must not show here */
	if (!mount(rp, DLSTORE, NULL, MS_BIND, NULL)) { dl_store_bound = 1; if (mount(NULL, DLSTORE, NULL, MS_PRIVATE, NULL)) {} }
	else { fprintf(stderr, "rudolfd: the downloads store could not be bound (%s); Downloads stays shared\n", strerror(errno)); rmdir(DLSTORE); if (symlink(rp, DLSTORE)) {} dl_store_bound = 0; }
	dl_store_paths(DLSTORE); dl_store_dirs();
}
/* a path the desktop sent (DLPUB/...) to where it is, and back for replies */
static const char *dl_in(const char *p, char *b, size_t n)
{
	if (p && strcmp(DLHOME, DLPUB) && !strncmp(p, DLPUB "/", sizeof DLPUB)) { snprintf(b, n, "%s/%s", DLHOME, p + sizeof DLPUB); return b; }
	return p;
}
static const char *dl_out(const char *p, char *b, size_t n)
{
	size_t l = strlen(DLHOME);
	if (p && strcmp(DLHOME, DLPUB) && !strncmp(p, DLHOME, l) && p[l] == '/') { snprintf(b, n, DLPUB "%s", p + l); return b; }
	return p;
}
static int dl_name_ok(const char *n) { return n && *n && *n != '.' && !strchr(n, '/') && strlen(n) < 240; }
/* 1.5.5: each account's large downloads are in DLHOME/.accounts/<account id>/ (a hidden folder, so Linux apps, which
   share Downloads itself, do not list them); "shared" holds downloads from before 1.5.5 on a computer with several
   accounts. An account id: lower-case letters, digits and "-", as the desktop makes them. */
static int dl_acct_ok(const char *a)
{
	if (!a || !*a || strlen(a) > 64) return 0;
	for (const char *c = a; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= '0' && *c <= '9') || *c == '-')) return 0;
	return 1;
}
static int dl_acct_twins(const char *lower);   /* rudolfd-desktop.inc (1.6.3 Part 25, item 3) */
/* the folder for acct (made, owned by the desktop user), or DLHOME itself without one; 0 when acct is not valid */
static int dl_acct_dir(const char *acct, char *out, size_t n)
{
	if (!acct || !*acct) { snprintf(out, n, "%s", DLHOME); return 1; }
	if (!dl_acct_ok(acct)) return 0;
	/* (1.6.3 Part 25, item 3) the store's folder is the id in lower case (dlAcct): asked of the account list, never trusted to
	   that lower-casing alone, so two accounts whose ids differ only in case never share one folder (an older computer's) */
	if (strcmp(acct, "shared") && strcmp(acct, "guest") && dl_acct_twins(acct) > 1) return 0;
	/* (1.6.1: an account's folder that is a link is never followed, its target never given to the desktop user; 1.6.3:
	   by descriptor, so a link on the way to it is not followed either) */
	dl_mkdir_own(DLACCTS, 0700);
	snprintf(out, n, "%s/%s", DLACCTS, acct); dl_mkdir_own(out, 0700);
	return 1;
}
/* a file in Downloads itself or in one account's folder: DLHOME/NAME or DLACCTS/ACCT/NAME, nothing hidden, no ".." */
static int dl_path_ok(const char *p)
{
	if (!p || strstr(p, "..")) return 0;
	size_t la = strlen(DLACCTS), lh = strlen(DLHOME);
	if (!strncmp(p, DLACCTS, la) && p[la] == '/') {
		const char *a = p + la + 1, *sl = strchr(a, '/'); if (!sl) return 0;
		char acct[80]; size_t l = (size_t)(sl - a); if (!l || l >= sizeof acct) return 0; memcpy(acct, a, l); acct[l] = 0;
		return dl_acct_ok(acct) && dl_name_ok(sl + 1);
	}
	return !strncmp(p, DLHOME, lh) && p[lh] == '/' && dl_name_ok(p + lh + 1);
}
/* a free name in dir: "name", "name (2).ext", ... */
static void dl_unique(const char *dir, const char *name, char *out, size_t n)
{
	snprintf(out, n, "%s/%s", dir, name);
	if (access(out, F_OK)) return;
	const char *dot = strrchr(name, '.'); size_t stem = dot && dot != name ? (size_t)(dot - name) : strlen(name);
	for (int i = 2; i < 10000; i++) { snprintf(out, n, "%s/%.*s (%d)%s", dir, (int)stem, name, i, dot && dot != name ? dot : ""); if (access(out, F_OK)) return; }
}
/* 1.5.7 (plan stage 6): unfinished downloads (.crdownload) that have not grown for a day are left behind by Chromium
   (one from 2026-11-04 was still in .incoming on the Vivobook): deleted when the incoming folder is listed */
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static int dl_old_partials(const char *dir)
{
	int df = dl_open_dir(dir, O_RDONLY); DIR *d = df >= 0 ? fdopendir(df) : NULL; if (!d && df >= 0) close(df);
	struct dirent *e; int n = 0; time_t now = time(NULL);
	while (d && (e = readdir(d))) {
		size_t l = strlen(e->d_name); if (l <= 11 || strcmp(e->d_name + l - 11, ".crdownload")) continue;
		struct stat st;
		if (fstatat(dirfd(d), e->d_name, &st, AT_SYMLINK_NOFOLLOW) || !S_ISREG(st.st_mode) || now - st.st_mtime < 86400) continue;
		if (!unlinkat(dirfd(d), e->d_name, 0)) { n++; health_add("disk", "an unfinished download left for over a day was removed: %.200s (%lld MB)", e->d_name, (long long)(st.st_size >> 20)); }
	}
	if (d) closedir(d);
	return n;
}
#include "rudolfd-dlzip.inc"   /* 1.6.1: ZIP files kept on the disk, listed and extracted */
static void api_dl(struct req *r, const char *what, int post)
{
	/* 1.6.1: a ZIP kept on the disk: what is inside it, Extract here (rudolfd-dlzip.inc) */
	if (!strcmp(what, "zip") || !strcmp(what, "unzip") || !strcmp(what, "unzipped")) { api_dl_zip(r, what, post); return; }
	/* 1.6.3 Part 10, item 1: the antivirus's bytes, its quarantine and a bad file's deletion for a file outside Downloads too
	   (one unpacked beside a ZIP), named by path instead of by name and account */
	if (!strcmp(what, "read") || !strcmp(what, "file")) {
		const char *pp = qparam(r->query, "path");
		if (pp && *pp) { api_dl_path(r, what, post); return; }
	}
	/* 1.5.5: home: the files in Downloads itself, so ones that no C:\DOWNLOADS entry points at (saved by a Linux app,
	   or a download whose entry was lost) can be shown there too */
	if (!strcmp(what, "incoming") || !strcmp(what, "quarantine") || !strcmp(what, "home")) {
		char hd[300]; if (!strcmp(what, "home") && (!dl_acct_dir(qparam(r->query, "acct"), hd, sizeof hd))) { reply_err(r->fd, 400, "which account?"); return; }
		/* (1.6.3 Part 10, item 1: an account's Downloads is nobody else's; rudolfd-dlzip.inc's dlz_acct_mine) */
		if (!strcmp(what, "home") && !dlz_acct_mine(qparam(r->query, "acct"))) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
		const char *dir = !strcmp(what, "incoming") ? INCOMING : !strcmp(what, "home") ? hd : QUARANTINE;
		if (!strcmp(what, "incoming")) dl_old_partials(dir);
		int df = dl_open_dir(dir, O_RDONLY); DIR *d = df >= 0 ? fdopendir(df) : NULL; if (!d && df >= 0) close(df);
		str s = {0}; sadd(&s, "{\"ok\":true,\"items\":["); int first = 1;
		struct dirent *e;
		while (d && (e = readdir(d))) {
			if (e->d_name[0] == '.') continue;
			struct stat st;
			if (fstatat(dirfd(d), e->d_name, &st, AT_SYMLINK_NOFOLLOW) || !S_ISREG(st.st_mode)) continue;
			size_t l = strlen(e->d_name); int part = l > 11 && !strcmp(e->d_name + l - 11, ".crdownload");
			sadd(&s, "%s{\"name\":", first ? "" : ","); sjson(&s, e->d_name);
			sadd(&s, ",\"size\":%lld,\"mtime\":%lld,\"partial\":%s}", (long long)st.st_size, (long long)st.st_mtim.tv_sec * 1000 + st.st_mtim.tv_nsec / 1000000, part ? "true" : "false");
			first = 0;
		}
		if (d) closedir(d);
		/* (1.6.1: "unzip": an extraction is moving files into this account's folder, which the page will refer to itself) */
		sadd(&s, "]%s}", !strcmp(what, "home") && dlzip_pending(qparam(r->query, "acct")) ? ",\"unzip\":true" : ""); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "space")) {
		struct statvfs v; long long fr = -1, tot = -1;
		if (!statvfs("/home/rudolf", &v)) { fr = (long long)v.f_bavail * v.f_frsize; tot = (long long)v.f_blocks * v.f_frsize; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"free\":%lld,\"total\":%lld,\"live\":%s}", fr, tot, live ? "true" : "false"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "link")) {
		/* a link to a file in Downloads that the page can use in <video>, <img> or the PDF viewer */
		char pb[700]; const char *p = dl_in(qparam(r->query, "path"), pb, sizeof pb);
		if (!dl_path_ok(p)) { reply_err(r->fd, 403, "only files in Downloads"); return; }
		/* (1.6.3 review: an account's file is that account's -- Part 10, item 1's rule, which this request had missed) */
		{ size_t la = strlen(DLACCTS); if (!strncmp(p, DLACCTS, la) && p[la] == '/') { char ac[80]; const char *a = p + la + 1, *sl = strchr(a, '/');
			snprintf(ac, sizeof ac, "%.*s", sl ? (int)(sl - a) : 0, a); if (!acct_mine(ac)) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; } } }
		/* (1.6.3 review: never through a link, and never a link: rudolfd serves it as root) */
		struct stat st; int lf0 = dl_open_file(p, O_RDONLY | O_NONBLOCK);
		if (lf0 < 0 || fstat(lf0, &st) || !S_ISREG(st.st_mode)) { if (lf0 >= 0) close(lf0); reply_err(r->fd, 404, "the file is not there any more"); return; }
		close(lf0);
		unsigned char rb[16]; char id[33]; int rf = open("/dev/urandom", O_RDONLY);
		if (rf < 0 || read(rf, rb, 16) != 16) { if (rf >= 0) close(rf); reply_err(r->fd, 500, "no randomness"); return; }
		close(rf); for (int i = 0; i < 16; i++) sprintf(id + i * 2, "%02x", rb[i]);
		mkdir(RUN "/dlf", 0700);
		char lf[128]; snprintf(lf, sizeof lf, RUN "/dlf/%s", id); write_str(lf, p);
		str s = {0}; sadd(&s, "{\"ok\":true,\"url\":\"/dlf/%s\"}", id); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "read")) {
		/* bytes of a downloaded file for the antivirus: from=incoming|quarantine|home, off (negative = from the end), len <= 8 MB */
		char *name = qparam(r->query, "name"), *from = qparam(r->query, "from"), *os = qparam(r->query, "off"), *ls = qparam(r->query, "len");
		if (!dl_name_ok(name)) { reply_err(r->fd, 400, "which file?"); return; }
		char hd[300]; if (!dl_acct_dir(qparam(r->query, "acct"), hd, sizeof hd)) { reply_err(r->fd, 400, "which account?"); return; }
		if (!dlz_acct_mine(qparam(r->query, "acct"))) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
		const char *dir = from && !strcmp(from, "quarantine") ? QUARANTINE : from && !strcmp(from, "home") ? hd : INCOMING;
		char fp[600]; snprintf(fp, sizeof fp, "%s/%s", dir, name);
		int f = dl_open_file(fp, O_RDONLY | O_NONBLOCK); struct stat st;   /* (1.6.3 review: no link on the way, nor the file one) */
		if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode)) { if (f >= 0) close(f); reply_err(r->fd, 404, "the file is not there any more"); return; }
		long long off = os ? atoll(os) : 0, len = ls ? atoll(ls) : 8 << 20;
		if (len < 0 || len > 8 << 20) len = 8 << 20;
		if (off < 0) off = st.st_size + off < 0 ? 0 : st.st_size + off;
		if (off > st.st_size) off = st.st_size;
		if (len > st.st_size - off) len = st.st_size - off;
		char *b = malloc(len + 1); ssize_t got = 0;
		if (b && lseek(f, off, SEEK_SET) == off) while (got < len) { ssize_t k = read(f, b + got, len - got); if (k <= 0) break; got += k; }
		close(f);
		if (!b) { reply_err(r->fd, 500, "no memory"); return; }
		reply(r->fd, 200, "application/octet-stream", b, got, NULL); free(b); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!strcmp(what, "file")) {
		/* to=keep (incoming -> Downloads), quar (incoming -> quarantine), release (quarantine -> Downloads),
		   del (from=incoming|quarantine|home), rename (from=home, as=new name), quar from home; as = another name for keep/release */
		char *name = qparam(r->query, "name"), *to = qparam(r->query, "to"), *from = qparam(r->query, "from"), *as = qparam(r->query, "as");
		if (!dl_name_ok(name) || !to) { reply_err(r->fd, 400, "which file?"); return; }
		/* 1.5.5: acct = the account whose folder is meant (from=home, keep, release); from=root: Downloads itself (a file
		   from before 1.5.5, to=acct moves it into acct's folder) */
		char hd[300]; if (!dl_acct_dir(qparam(r->query, "acct"), hd, sizeof hd)) { reply_err(r->fd, 400, "which account?"); return; }
		if (!dlz_acct_mine(qparam(r->query, "acct"))) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
		int fromhome = from && (!strcmp(from, "home") || !strcmp(from, "root"));
		const char *src_dir = !strcmp(to, "release") || (from && !strcmp(from, "quarantine")) ? QUARANTINE : from && !strcmp(from, "root") ? DLHOME : from && !strcmp(from, "home") ? hd : INCOMING;
		if (fromhome && strcmp(to, "del") && strcmp(to, "rename") && strcmp(to, "quar") && strcmp(to, "acct") && strcmp(to, "copy")) { reply_err(r->fd, 400, "to?"); return; }
		/* 1.6.1 (the Vivobook, 2026-11-20: a 692 MB download copied in Downloads became a 99-byte "- COPY"): to=copy, a file
		   kept on the disk copied as a file of its own, in the same account's folder only (from=home with acct), named as
		   (or after it: "name (2).ext") */
		if (!strcmp(to, "copy") && (!from || strcmp(from, "home") || !strcmp(hd, DLHOME))) { reply_err(r->fd, 400, "only an account's own files are copied"); return; }
		if (!strcmp(to, "acct") && (!from || strcmp(from, "root") || !strcmp(hd, DLHOME))) { reply_err(r->fd, 400, "to which account?"); return; }
		/* (1.6.3 review: by descriptor -- the folder it is in (sd) and the one it goes to (dd), each with no link on the way;
		   the file itself never a link; nothing replaced where it goes) */
		int sd = dl_open_dir(src_dir, O_PATH); struct stat st;
		if (sd < 0 || fstatat(sd, name, &st, AT_SYMLINK_NOFOLLOW) || !S_ISREG(st.st_mode)) { if (sd >= 0) close(sd); reply_err(r->fd, 404, "the file is not there any more"); return; }
		char dst[700] = ""; const char *ddir = NULL;
		if (!strcmp(to, "del")) { int e = unlinkat(sd, name, 0) ? errno : 0; close(sd); if (e) { reply_err(r->fd, 500, strerror(e)); return; } reply_ok(r->fd, "deleted"); return; }
		if (!strcmp(to, "rename")) {
			if (!fromhome || !dl_name_ok(as)) { close(sd); reply_err(r->fd, 400, "which name?"); return; }
			snprintf(dst, sizeof dst, "%s/%s", src_dir, as); ddir = src_dir;
		}
		else if (!strcmp(to, "keep") || !strcmp(to, "release")) { dl_unique(hd, dl_name_ok(as) ? as : name, dst, sizeof dst); ddir = hd; }
		else if (!strcmp(to, "acct")) { dl_unique(hd, name, dst, sizeof dst); ddir = hd; }
		else if (!strcmp(to, "quar")) { dl_mkdir_own(QUARANTINE, 0700); dl_unique(QUARANTINE, name, dst, sizeof dst); ddir = QUARANTINE; }
		else if (!strcmp(to, "copy")) {
			if (as && !dl_name_ok(as)) { close(sd); reply_err(r->fd, 400, "which name?"); return; }
			dl_unique(hd, as ? as : name, dst, sizeof dst);
			int dd = dl_open_dir(hd, O_PATH); const char *db = strrchr(dst, '/') + 1;
			char err[200]; long long sz = 0; int rc = dd < 0 ? 404 : dl_copy_at(sd, name, dd, db, &sz, err, sizeof err);
			if (dd < 0) snprintf(err, sizeof err, "the account's folder is not there");
			close(sd);
			if (rc) { if (dd >= 0) close(dd); reply_err(r->fd, rc, err); return; }
			if (fchownat(dd, db, 1000, 1000, AT_SYMLINK_NOFOLLOW)) {}   /* (a link put where the file went is never followed) */
			close(dd);
			char ob[760]; str s = {0}; sadd(&s, "{\"ok\":true,\"path\":"); sjson(&s, dl_out(dst, ob, sizeof ob)); sadd(&s, ",\"name\":"); sjson(&s, db); sadd(&s, ",\"size\":%lld}", sz);
			reply_json(r->fd, &s); return;
		}
		else { close(sd); reply_err(r->fd, 400, "to?"); return; }
		int dd = dl_open_dir(ddir, O_PATH); const char *db = strrchr(dst, '/') + 1;
		int e = dd < 0 ? ENOENT : dl_renameat(sd, name, dd, db) ? errno : 0; close(sd); if (dd >= 0) close(dd);
		if (e == EEXIST) { reply_err(r->fd, 409, "a file with that name is already there"); return; }
		if (e) { reply_err(r->fd, 500, strerror(e)); return; }
		char ob[760]; str s = {0}; sadd(&s, "{\"ok\":true,\"path\":"); sjson(&s, dl_out(dst, ob, sizeof ob)); sadd(&s, ",\"name\":"); sjson(&s, db); sadd(&s, ",\"size\":%lld}", (long long)st.st_size);
		reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "put")) {
		/* 1.6.3 (docs/plan-1.6.3.md Part 10, item 1, its last step): a ZIP in the account's own files -- in the page, never on the
		   disk -- written into that account's Downloads folder, so Archive Manager lists and extracts it on the disk like any
		   other (20,000 entries, the progress window, Cancel, the antivirus, no size limit) and the page's storage is freed. The
		   one request of rudolfd's that writes bytes the page sends, and it is narrow: POST only; the signed-in account's own
		   folder only (Part 10, item 1's rule); a ZIP only (its name ends .zip, its bytes start as a ZIP's do); a NEW file only,
		   at a free name beside any of the same name (dl_unique), made by descriptor with no link anywhere on the way and never
		   over a file (O_CREAT | O_EXCL | O_NOFOLLOW), the desktop user's; and only when the drive keeps 64 MB free after it. */
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		char *name = qparam(r->query, "name"), *acct = qparam(r->query, "acct");
		if (!acct || !*acct || !strcmp(acct, "shared") || !dl_acct_ok(acct)) { reply_err(r->fd, 400, "which account?"); return; }
		if (!dlz_acct_mine(acct)) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
		size_t nl = name ? strlen(name) : 0;
		/* (1.6.4 Part 29: or a RAR or a 7-Zip archive, by its name and its first bytes the same way; the page never reads those) */
		int kz = nl >= 5 && !strcasecmp(name + nl - 4, ".zip"), kr = nl >= 5 && !strcasecmp(name + nl - 4, ".rar"), k7 = nl >= 4 && !strcasecmp(name + nl - 3, ".7z");
		if (!dl_name_ok(name) || !(kz || kr || k7)) { reply_err(r->fd, 400, "only a .zip, .rar or .7z file"); return; }
		if (kz && (r->blen < 22 || memcmp(r->body, "PK", 2) || !((r->body[2] == 3 && r->body[3] == 4) || (r->body[2] == 5 && r->body[3] == 6)))) { reply_err(r->fd, 422, "this is not a ZIP archive"); return; }
		if (kr && (r->blen < 20 || memcmp(r->body, "Rar!\x1a\x07", 6))) { reply_err(r->fd, 422, "this is not a RAR archive"); return; }
		if (k7 && (r->blen < 32 || memcmp(r->body, "7z\xbc\xaf\x27\x1c", 6))) { reply_err(r->fd, 422, "this is not a 7-Zip archive"); return; }
		char hd[300]; if (!dl_acct_dir(acct, hd, sizeof hd)) { reply_err(r->fd, 400, "which account?"); return; }
		int dd = dl_open_dir(hd, O_PATH); if (dd < 0) { reply_err(r->fd, 500, "the account's Downloads folder cannot be opened"); return; }
		{ int df = dl_open_dir(hd, O_RDONLY); struct statvfs v; int roomy = df >= 0 && !fstatvfs(df, &v) && (unsigned long long)v.f_bavail * v.f_frsize >= (unsigned long long)r->blen + (64ull << 20);
		  if (df >= 0) { close(df); }
		  if (!roomy) { close(dd); reply_err(r->fd, 507, "the drive is too full for it"); return; } }
		char dst[700]; dl_unique(hd, name, dst, sizeof dst); const char *db = strrchr(dst, '/') + 1;
		int f = openat(dd, db, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
		if (f < 0) { int e = errno; close(dd); reply_err(r->fd, e == EEXIST ? 409 : 500, e == EEXIST ? "a file with that name is already there" : strerror(e)); return; }
		size_t got = 0; int e = 0;
		while (got < r->blen) { ssize_t k = write(f, r->body + got, r->blen - got); if (k <= 0) { e = k < 0 ? errno : EIO; break; } got += (size_t)k; }
		if (!e && fsync(f)) e = errno;
		if (fchown(f, 1000, 1000)) {}
		if (close(f) && !e) e = errno;
		if (e) { unlinkat(dd, db, 0); close(dd); reply_err(r->fd, e == ENOSPC ? 507 : 500, e == ENOSPC ? "the drive is full" : strerror(e)); return; }
		close(dd);
		char ob[760]; str s = {0}; sadd(&s, "{\"ok\":true,\"path\":"); sjson(&s, dl_out(dst, ob, sizeof ob)); sadd(&s, ",\"name\":"); sjson(&s, db); sadd(&s, ",\"size\":%lld}", (long long)r->blen);
		reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "clear") && post) {
		/* 1.5.5: an account's folder of large downloads, deleted (the guest's after sign-out; an account that is removed) */
		char *a = qparam(r->query, "acct");
		if (!dl_acct_ok(a) || !strcmp(a, "shared")) { reply_err(r->fd, 400, "which account?"); return; }
		if (!dlz_acct_mine(a)) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
		/* (1.6.3 review: by descriptor, never through a link -- no longer rm -rf of a path a link could lead elsewhere) */
		int ad = dl_open_dir(DLACCTS, O_PATH); if (ad >= 0) { dl_rmtree_at(ad, a, 0); close(ad); }
		reply_ok(r->fd, "cleared"); return;
	}
	reply_err(r->fd, 404, "unknown download action");
}

/* ------------------------------------------------------------- Secure Boot (1.2.2) */
/* The state of Secure Boot, and "Prepare Secure Boot": a request to shim's MokManager to enroll the Rudolf OS
   certificate at the next start (what mokutil --import does, with the simple password hash): MokNew holds the
   certificate as an EFI signature list, MokAuth the SHA-256 of that list followed by the one-time password in
   UCS-2. MokManager asks for the password before it enrolls anything. */
#ifndef EFIV
#define EFIV "/sys/firmware/efi/efivars"
#endif
#ifndef EFIDIR
#define EFIDIR "/sys/firmware/efi"   /* (both a stand-in's in iso/qt/host/fixtures/bootapi.c) */
#endif
#define SHIMG "605dab50-e046-4300-abb6-3dd810dd8b23"
#ifndef SBCERT
#define SBCERT "/usr/share/rudolf/rudolf-sb.crt"   /* (fwguard164_t.sh gives a test certificate) */
#endif
static unsigned char *sb_cert(size_t *n)
{
	char *p = slurp(SBCERT, NULL); if (!p) return NULL;
	char *b = strstr(p, "-----BEGIN CERTIFICATE-----"), *e = b ? strstr(b, "-----END CERTIFICATE-----") : NULL;
	if (!b || !e) { free(p); return NULL; }
	b += 27; *e = 0;
	static const char *T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	unsigned char *o = malloc(strlen(b)); size_t k = 0; unsigned v = 0; int bits = 0;
	for (; *b; b++) { const char *q = strchr(T, *b); if (!q || !*b) continue; v = (v << 6) | (q - T); bits += 6; if (bits >= 8) { bits -= 8; o[k++] = v >> bits; } }
	free(p); *n = k; return o;
}
static unsigned char *efivar(const char *name, size_t *n)
{
	char f[200]; snprintf(f, sizeof f, EFIV "/%s", name); size_t l = 0; char *d = slurp(f, &l);
	if (!d || l < 4) { free(d); return NULL; }
	memmove(d, d + 4, l - 4); *n = l - 4; return (unsigned char *)d;
}
static int sb_enrolled(void)
{
	size_t cn, ln; unsigned char *c = sb_cert(&cn), *l = efivar("MokListRT-" SHIMG, &ln); int r = 0;
	if (c && l && cn > 100) r = memmem(l, ln, c, cn) != NULL;
	free(c); free(l); return r;
}
static void unimmutable(const char *path)
{
	int f = open(path, O_RDONLY); if (f < 0) return;
	int fl = 0; if (!ioctl(f, FS_IOC_GETFLAGS, &fl)) { fl &= ~FS_IMMUTABLE_FL; ioctl(f, FS_IOC_SETFLAGS, &fl); }
	close(f);
}
static int efivar_write(const char *name, const unsigned char *d, size_t n);
/* ------------------------------------------------------------- boot menu (1.2.5)
 * The UEFI boot menu (systemd-boot) keeps its choices in EFI variables, so nothing on the disc or stick changes:
 * LoaderEntryDefault (which entry starts when nobody chooses) and LoaderConfigTimeout (how long the menu waits).
 * systemd-boot lists its entries in LoaderEntries and the one that started in LoaderEntrySelected.
 * Windows usually sits on another drive, where systemd-boot cannot start it from its own menu; the firmware can:
 * "Restart into Windows" sets BootNext to the firmware's Windows Boot Manager entry (Boot####), once. */
#define LOADERG "4a67b082-0a4c-41cf-b6c7-440b29bb8c4f"
#define GLOBALG "8be4df61-93ca-11d2-aa0d-00e098032b8c"
/* UTF-16LE (ASCII only) to a C string; stops at a NUL */
static void u16s(const unsigned char *d, size_t n, char *o, size_t on)
{
	size_t k = 0;
	for (size_t i = 0; i + 1 < n && k + 1 < on; i += 2) { if (!d[i] && !d[i + 1]) break; o[k++] = d[i + 1] ? '?' : d[i]; }
	o[k] = 0;
}
static size_t su16(const char *s, unsigned char *o)
{
	size_t k = 0; for (; *s; s++) { o[k++] = (unsigned char)*s; o[k++] = 0; } o[k++] = 0; o[k++] = 0; return k;
}
/* 1.6.0 (docs/plan-1.6.0.md "Before stable" 15): every change to an EFI variable is written in place (the variable is
   never deleted first: 1.4.1 to 1.6.0 removed it and wrote it again, so a write the firmware refused left no BootOrder,
   or no entry, at all), read back and compared, and said in System health (kind "boot"), so the log says what changed.
   WHAT names the change in plain words; the variable's new value is added to it (a boot entry's title and path, the
   boot order, the entry for the next start, a menu choice). Returns 0 when the firmware holds exactly D. */
static void dp_text(const unsigned char *p, size_t n, char *o, size_t on);
static void efivar_value(const char *name, const unsigned char *d, size_t n, char *o, size_t on)
{
	o[0] = 0;
	if (!strncmp(name, "Boot", 4) && strlen(name) > 9 && name[8] == '-' && n >= 8) {
		char t[100]; u16s(d + 6, n - 6, t, sizeof t); size_t i = 6; while (i + 1 < n && (d[i] || d[i + 1])) i += 2; i += 2;
		uint16_t pl; memcpy(&pl, d + 4, 2); char ps[600] = "";
		if (i <= n) dp_text(d + i, pl <= n - i ? pl : n - i, ps, sizeof ps);
		snprintf(o, on, "\"%s\" %s%s", t, ps, d[0] & 1 ? "" : " (not active)");
	} else if ((!strncmp(name, "BootOrder-", 10) || !strncmp(name, "BootNext-", 9))) {
		size_t k = 0; for (size_t i = 0; i + 1 < n && k + 8 < on; i += 2) k += snprintf(o + k, on - k, "%sBoot%04X", i ? "," : "", d[i] | d[i + 1] << 8);
	} else if (!strncmp(name, "Loader", 6)) u16s(d, n, o, on);
	else snprintf(o, on, "%zu bytes", n);
}
static int efivar_set(const char *name, const unsigned char *d, size_t n, const char *what)
{
	char f[200], val[700]; snprintf(f, sizeof f, EFIV "/%s", name); efivar_value(name, d, n, val, sizeof val);
	int ex = !access(f, F_OK); if (ex) unimmutable(f);
	unsigned char *b = malloc(n + 4); if (!b) return -1;
	uint32_t at = 7; memcpy(b, &at, 4); memcpy(b + 4, d, n);   /* non-volatile, boot and run time */
	int o = open(f, ex ? O_WRONLY | O_CLOEXEC : O_WRONLY | O_CREAT | O_CLOEXEC, 0644);
	struct statfs sf; if (o >= 0 && !fstatfs(o, &sf) && sf.f_type != 0xde5e81e4 && ftruncate(o, 0)) {}   /* (efivarfs replaces the variable; a plain file, as in the host tests, is cut) */
	int ok = o >= 0 && write(o, b, n + 4) == (ssize_t)(n + 4);
	if (o >= 0) close(o);
	free(b);
	size_t l = 0; unsigned char *rb = ok ? efivar(name, &l) : NULL; ok = rb && l == n && !memcmp(rb, d, n); free(rb);
	char nm[40]; snprintf(nm, sizeof nm, "%.*s", (int)strcspn(name, "-"), name);
	if (ok) health_add("boot", "%s: %s = %s", what, nm, val);
	else health_add("boot", "%s: the firmware did not keep %s = %s (it was left as it was)", what, nm, val);
	fprintf(stderr, "rudolfd: %s %s: %s\n", ok ? "set" : "could not set", nm, val);
	return ok ? 0 : -1;
}
static int efivar_del(const char *name, const char *what)
{
	char f[200]; snprintf(f, sizeof f, EFIV "/%s", name); if (access(f, F_OK)) return 0;
	size_t l = 0; unsigned char *d = efivar(name, &l); char val[700] = ""; if (d) efivar_value(name, d, l, val, sizeof val); free(d);
	unimmutable(f); int ok = !unlink(f);
	char nm[40]; snprintf(nm, sizeof nm, "%.*s", (int)strcspn(name, "-"), name);
	health_add("boot", "%s: %s %s%s%s", what, nm, ok ? "removed" : "could not be removed", *val ? ", it was " : "", val);
	fprintf(stderr, "rudolfd: %s %s (%s)\n", ok ? "removed" : "could not remove", nm, val);
	return ok ? 0 : -1;
}
static int efivar_write(const char *name, const unsigned char *d, size_t n)
{
	const char *w = !strncmp(name, "BootNext-", 9) ? "the computer is to start this entry once, at the next start (Restart into another system)"
		: !strncmp(name, "LoaderEntryDefault-", 19) ? "the boot menu's default entry was chosen in Settings"
		: !strncmp(name, "LoaderConfigTimeout-", 20) ? "the boot menu's wait was chosen in Settings"
		: !strncmp(name, "Mok", 3) ? "Prepare Secure Boot: a request to MokManager to enroll the Rudolf OS key at the next start" : "a firmware setting was changed";
	return efivar_set(name, d, n, w);
}
static int boot_entry_ok(const char *e)
{
	if (!e || !*e || strlen(e) > 80) return 0;
	for (const char *c = e; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("-_.", *c)) return 0;
	return 1;
}
/* a firmware boot entry: its title, and whether it starts Windows */
static int boot_option(unsigned n, char *title, size_t tl)
{
	char v[80]; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, n); size_t l = 0; unsigned char *d = efivar(v, &l);
	if (!d || l < 8) { free(d); return -1; }
	u16s(d + 6, l - 6, title, tl);
	char low[600]; size_t k = 0;   /* the device path, as lower-case ASCII, to look for the Windows loader */
	for (size_t i = 6; i + 1 < l && k + 1 < sizeof low; i += 2) if (!d[i + 1] && d[i]) low[k++] = tolower(d[i]);
	low[k] = 0; free(d);
	return strstr(low, "bootmgfw.efi") || strstr(title, "Windows Boot Manager") ? 1 : 0;
}
/* a device path as text, the way the firmware's setup and efibootmgr show it (the nodes Rudolf OS writes or meets) */
static void dp_text(const unsigned char *p, size_t n, char *o, size_t on)
{
	size_t k = 0, i = 0; o[0] = 0;
#define DPT(...) do { if (k < on) k += snprintf(o + k, on - k, __VA_ARGS__); } while (0)
	while (i + 4 <= n) {
		unsigned t = p[i], s = p[i + 1], L = p[i + 2] | p[i + 3] << 8; const unsigned char *q = p + i + 4;
		if (L < 4 || i + L > n) { DPT("%s?", k ? "/" : ""); break; }
		if (t == 0x7f && s == 0xff) break;
		if (k) DPT("/");
		uint32_t a32, b32; uint64_t a64, b64;
		if (t == 2 && s == 1 && L == 12) { memcpy(&a32, q, 4); memcpy(&b32, q + 4, 4);
			if (a32 == 0x0a0341d0) DPT("PciRoot(0x%X)", b32); else if (a32 == 0x0a0841d0) DPT("PcieRoot(0x%X)", b32); else DPT("Acpi(0x%08X,0x%X)", a32, b32); }
		else if (t == 1 && s == 1 && L == 6) DPT("Pci(0x%X,0x%X)", q[1], q[0]);
		else if (t == 3 && s == 0x17 && L == 16) { memcpy(&a32, q, 4); DPT("NVMe(0x%X,%02X-%02X-%02X-%02X-%02X-%02X-%02X-%02X)", a32, q[4], q[5], q[6], q[7], q[8], q[9], q[10], q[11]); }
		else if (t == 3 && s == 0x12 && L == 10) DPT("Sata(0x%X,0x%X,0x%X)", q[0] | q[1] << 8, q[2] | q[3] << 8, q[4] | q[5] << 8);
		else if (t == 3 && s == 5 && L == 6) DPT("USB(0x%X,0x%X)", q[0], q[1]);
		else if (t == 4 && s == 1 && L == 42) { memcpy(&a32, q, 4); memcpy(&a64, q + 4, 8); memcpy(&b64, q + 12, 8);
			if (q[36] == 1) DPT("HD(%u,MBR,0x%02X%02X%02X%02X,0x%llX,0x%llX)", a32, q[23], q[22], q[21], q[20], (unsigned long long)a64, (unsigned long long)b64);
			else DPT("HD(%u,GPT,%02X%02X%02X%02X-...,0x%llX,0x%llX)", a32, q[23], q[22], q[21], q[20], (unsigned long long)a64, (unsigned long long)b64); }
		else if (t == 4 && s == 2 && L == 24) { memcpy(&a32, q, 4); memcpy(&a64, q + 4, 8); memcpy(&b64, q + 12, 8); DPT("CDROM(0x%X,0x%llX,0x%llX)", a32, (unsigned long long)a64, (unsigned long long)b64); }
		else if (t == 4 && s == 4) { char f[260]; u16s(q, L - 4, f, sizeof f); DPT("%s", f); }
		else DPT("Path(%u,%u)", t, s);
		i += L;
	}
#undef DPT
	if (k >= on && on > 4) memcpy(o + on - 4, "...", 4);
}
/* 1.4.1: the installed drive's own firmware boot entry. Firmware does not add one for a drive Rudolf OS is installed
 * on (the ASUS Vivobook Go listed only its old Windows and Ubuntu entries and the USB stick), so at every start on a
 * UEFI computer: when the drive holding RUDOLFDATA has the installed layout (initramfs/init, layout.sh: partition 1
 * empty, 2 the EFI system partition, 3 RUDOLFDATA, a disk signature of its own), a "Rudolf OS" entry naming the
 * drive (disk_devpath; firmware then starts \EFI\BOOT\BOOTX64.EFI, the shim, so it works with Secure Boot too), or for a
 * controller not known there HD(2,MBR,signature,start,size)/\EFI\BOOT\BOOTX64.EFI, is made or corrected, and put first
 * in BootOrder. Other entries named "Rudolf OS ..." (left over, or for the same drive under an older
 * signature) are removed; nothing else is touched. Nothing is written when all is already so. */
/* The drive itself as UEFI names it, the way firmware's own entries for a drive do ("UEFI QEMU NVMe Ctrl ..."):
 * PciRoot(uid)/Pci(dev,fn)/.../NVMe(nsid,EUI-64) or .../Sata(port,0xFFFF,0), with no file. Firmware starts such an
 * entry by looking for \EFI\BOOT\BOOTX64.EFI on the drive, through whichever partitions it found: EDK2's partition
 * driver takes the image's El Torito catalogue before the MBR, so it never makes the HD(2,MBR,...) node a partition
 * path would name (OVMF skipped that entry). RP is the drive's /sys/devices path. Returns the length, 0 if unknown. */
static size_t disk_devpath(const char *rp, const char *dev, unsigned char *o, size_t on)
{
	const char *q = strstr(rp, "/pci"); if (!q || on < 128) return 0;
	unsigned seg = 0, bus = 0; if (sscanf(q, "/pci%x:%x", &seg, &bus) != 2) return 0;
	char f[300], *h; snprintf(f, sizeof f, "/sys/devices/pci%04x:%02x/firmware_node/uid", seg, bus);
	uint32_t uid = (uint32_t)read_ll(f, 0), eisa = 0x0a0341d0;   /* PciRoot(): Acpi(PNP0A03,uid), as EDK2 names it */
	/* firmware that names its PCI root otherwise (PNP0A08) shows it in its own entries: take theirs */
	for (unsigned n = 0; n < 256; n++) {
		char v[80]; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, n); size_t l = 0; unsigned char *d = efivar(v, &l);
		if (!d) continue;
		size_t i = 6; while (i + 1 < l && (d[i] || d[i + 1])) i += 2; i += 2;
		uint32_t e2, u2;
		if (i + 12 <= l && d[i] == 2 && d[i + 1] == 1 && d[i + 2] == 12 && !d[i + 3]) { memcpy(&e2, d + i + 4, 4); memcpy(&u2, d + i + 8, 4); if (u2 == uid && (e2 & 0xffff) == 0x41d0) eisa = e2; }
		free(d);
	}
	size_t k = 0;
	o[k++] = 2; o[k++] = 1; o[k++] = 12; o[k++] = 0; memcpy(o + k, &eisa, 4); memcpy(o + k + 4, &uid, 4); k += 8;
	/* each PCI device on the way: /0000:00:02.2/0000:01:00.0/ */
	const char *s = strchr(q + 1, '/'); unsigned d0, b0, dv, fn; int n;
	while (s && sscanf(s, "/%x:%x:%x.%x%n", &d0, &b0, &dv, &fn, &n) == 4 && s[n] == '/') {
		if (k + 6 > on - 40) return 0;
		o[k++] = 1; o[k++] = 1; o[k++] = 6; o[k++] = 0; o[k++] = (unsigned char)fn; o[k++] = (unsigned char)dv; s += n;
	}
	if (k == 12) return 0;
	const char *nm = dev + 5;
	if (!strncmp(nm, "nvme", 4)) {
		snprintf(f, sizeof f, "/sys/block/%s/nsid", nm); uint32_t ns = (uint32_t)read_ll(f, 0); if (!ns) return 0;
		unsigned char eui[8] = {0}; snprintf(f, sizeof f, "/sys/block/%s/eui", nm);
		if ((h = slurp(f, NULL))) { unsigned b[8]; if (sscanf(h, "%x %x %x %x %x %x %x %x", b, b + 1, b + 2, b + 3, b + 4, b + 5, b + 6, b + 7) == 8) for (int i = 0; i < 8; i++) eui[i] = (unsigned char)b[i]; free(h); }
		/* 1.6.0 ("Before stable" 15): Linux leaves out a drive's EUI-64 when it does not trust its IDs (NVME_QUIRK_BOGUS_NID:
		   some drives, and QEMU's), while the firmware names the drive with the EUI-64 it reports: an entry with none would
		   name no drive. Then the firmware's own entry for the same controller and namespace says it (not one of ours) */
		static const unsigned char z8[8];
		if (!memcmp(eui, z8, 8)) for (unsigned n = 0; n < 256; n++) {
			char v[80], t[100]; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, n); size_t l = 0; unsigned char *d = efivar(v, &l);
			if (!d) continue;
			t[0] = 0; if (l > 6) u16s(d + 6, l - 6, t, sizeof t);
			size_t i = 6; while (i + 1 < l && (d[i] || d[i + 1])) i += 2; i += 2;
			uint32_t ns2;
			if (strncmp(t, "Rudolf OS", 9) && i + k + 16 <= l && !memcmp(d + i, o, k) && d[i + k] == 3 && d[i + k + 1] == 0x17 && d[i + k + 2] == 16 && !d[i + k + 3]) {
				memcpy(&ns2, d + i + k + 4, 4); if (ns2 == ns && memcmp(d + i + k + 8, z8, 8)) { memcpy(eui, d + i + k + 8, 8); free(d); break; } }
			free(d);
		}
		o[k++] = 3; o[k++] = 0x17; o[k++] = 16; o[k++] = 0; memcpy(o + k, &ns, 4); memcpy(o + k + 4, eui, 8); k += 12;
	} else if (strstr(rp, "/ata")) {
		const char *a = strstr(rp, "/ata"); unsigned an; if (sscanf(a, "/ata%u/", &an) != 1) return 0;
		snprintf(f, sizeof f, "/sys/class/ata_port/ata%u/port_no", an); long long pn = read_ll(f, 0); if (pn < 1) return 0;
		uint16_t port = (uint16_t)(pn - 1), pm = 0xffff, lun = 0;
		o[k++] = 3; o[k++] = 0x12; o[k++] = 10; o[k++] = 0; memcpy(o + k, &port, 2); memcpy(o + k + 2, &pm, 2); memcpy(o + k + 4, &lun, 2); k += 6;
	} else return 0;
	o[k++] = 0x7f; o[k++] = 0xff; o[k++] = 4; o[k++] = 0;
	return k;
}
/* 1.6.0 ("Before stable" 15, the owner's Vivobook on 2026-11-16): the drive's start-up image as the firmware names it.
 * The firmware finds the EFI system partition through the image's El Torito catalogue, and an entry made in its setup
 * (or learned from it by 1.4.2, below) names that: NVMe(...)/CDROM(1,0x52EC,0x1E000)/\EFI\BOOT\BOOTX64.EFI, the UEFI
 * entry's place and size in the drive's blocks (EDK2's ElTorito.c, which AMI's firmware follows: the catalogue's LBA
 * and sector count, each times 2048 / the block size). Each release's boot image has its EFI image in another place
 * (1.4.1: CDROM(1,0x52EC,0x1E000); 1.6.0's 2026111620: CDROM(1,0x5AC4,0x36000)), so once new boot files were written
 * over the area (the start-up's staged write, "Get new boot files", the automatic repair of #433) an entry naming the
 * old place named nothing: on the Vivobook every entry for the drive failed and the firmware opened its setup screen.
 * O: the node of the image on DISK now (24 bytes). Returns 0 when there is none (no El Torito UEFI entry, 4K blocks). */
static int cd_node(const char *disk, unsigned char *o)
{
	char f[160]; snprintf(f, sizeof f, "/sys/block/%s/queue/logical_block_size", disk + 5); long long bs = read_ll(f, 512);
	if (bs < 512 || bs > 2048 || 2048 % bs) return 0;
	unsigned m = (unsigned)(2048 / bs); unsigned char bv[2048], c[2048];
	int fd = open(disk, O_RDONLY | O_CLOEXEC); if (fd < 0) return 0;
	int ok = pread(fd, bv, 2048, 17 * 2048) == 2048 && !bv[0] && !memcmp(bv + 1, "CD001", 5) && !memcmp(bv + 7, "EL TORITO", 9);
	uint32_t cl = 0; if (ok) memcpy(&cl, bv + 0x47, 4);
	ok = ok && cl && pread(fd, c, 2048, (off_t)cl * 2048) == 2048 && c[0] == 1 && c[0x1e] == 0x55 && c[0x1f] == 0xaa;
	close(fd); if (!ok) return 0;
	unsigned plat = c[1], be = 1;
	for (unsigned i = 1; i < 64; i++) {
		const unsigned char *e = c + 32 * i;
		if (e[0] == 0x90 || e[0] == 0x91) { plat = e[1]; continue; }   /* (a section header: the platform of the entries after it) */
		uint32_t lba; memcpy(&lba, e + 8, 4); uint16_t cnt = e[6] | e[7] << 8;
		if (e[0] != 0x88 || !lba) continue;
		unsigned me = i == 1 ? 0 : be; be = me + 1;   /* (EDK2 numbers the default entry 0, then 1, 2, ... in order) */
		if (plat != 0xef || (e[1] & 0x0f) != 0 || cnt < 2) continue;
		uint32_t en = me; uint64_t st = (uint64_t)lba * m, sz = (uint64_t)cnt * m;
		o[0] = 4; o[1] = 2; o[2] = 24; o[3] = 0; memcpy(o + 4, &en, 4); memcpy(o + 8, &st, 8); memcpy(o + 16, &sz, 8);
		return 1;
	}
	return 0;
}
/* PATH (LEN bytes, a device path that starts with the drive's own PRE bytes of DP) with the node after the drive put
 * right for the start-up files on the drive now: a CDROM node is the image's El Torito entry (CD, when known), an HD
 * node partition 2 (HD); the rest (the file, the end) as it was. Returns the new length, 0 when PATH is not this drive's. */
static size_t dp_fix(const unsigned char *path, size_t len, const unsigned char *dp, size_t pre, const unsigned char *cd, const unsigned char *hd, unsigned char *o, size_t on)
{
	if (!pre || len < pre + 4 || len > on || memcmp(path, dp, pre)) return 0;
	memcpy(o, path, pre); size_t k = pre, i = pre;
	unsigned t = path[i], s = path[i + 1], L = path[i + 2] | path[i + 3] << 8;
	if (L < 4 || i + L > len) return 0;
	if (t == 4 && s == 2 && L == 24 && cd) memcpy(o + k, cd, 24);
	else if (t == 4 && s == 1 && L == 42 && hd) memcpy(o + k, hd, 42);
	else memcpy(o + k, path + i, L);
	k += L; i += L; memcpy(o + k, path + i, len - i); return k + len - i;
}
/* 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Rudolf OS installed beside another system on a GPT drive keeps its start-up
 * files in a partition of its own, RUDOLFBOOT (an EFI system partition, named so in the table), among the other system's.
 * The drive alone cannot name it (the firmware would take the drive's first EFI system partition, the other system's), so the
 * entry names the partition, HD(N,GPT,<its unique GUID>,start,size)/\EFI\BOOT\BOOTX64.EFI, as any partition's entry is
 * named. PART: RUDOLFDATA's partition; DISK gets its drive. Returns 1 with HD (42 bytes) filled when that drive has one. */
static int part_disk(const char *part, char *disk, size_t dn)
{
	char sp[160], rp[4096]; if (strncmp(part, "/dev/", 5) || strchr(part + 5, '/')) return 0;
	snprintf(sp, sizeof sp, "/sys/class/block/%s/partition", part + 5); if (access(sp, F_OK)) return 0;
	snprintf(sp, sizeof sp, "/sys/class/block/%s", part + 5); if (!realpath(sp, rp)) return 0;
	char *e = strrchr(rp, '/'); if (!e) return 0; *e = 0; e = strrchr(rp, '/'); if (!e || !e[1]) return 0;
	snprintf(disk, dn, "/dev/%s", e + 1); return 1;
}
static int beside_hd(const char *disk, unsigned char *hd)
{
	char f[160]; snprintf(f, sizeof f, "/sys/block/%s/queue/logical_block_size", disk + 5); long long bs = read_ll(f, 512);
	if (bs != 512 && bs != 4096) return 0;
	int fd = open(disk, O_RDONLY | O_CLOEXEC); if (fd < 0) return 0;
	unsigned char h[92], e[1024]; uint64_t el = 0; uint32_t ne = 0, es = 0;
	int ok = pread(fd, h, 92, (off_t)bs) == 92 && !memcmp(h, "EFI PART", 8);
	if (ok) { memcpy(&el, h + 72, 8); memcpy(&ne, h + 80, 4); memcpy(&es, h + 84, 4); ok = el >= 2 && ne && ne <= 1024 && es >= 128 && es <= sizeof e && !(es % 8); }
	static const unsigned char espg[16] = {0x28, 0x73, 0x2a, 0xc1, 0x1f, 0xf8, 0xd2, 0x11, 0xba, 0x4b, 0x00, 0xa0, 0xc9, 0x3e, 0xc9, 0x3b};
	int found = 0;
	for (uint32_t i = 0; ok && i < ne && !found; i++) {
		if (pread(fd, e, es, (off_t)el * bs + (off_t)i * es) != (ssize_t)es) break;
		if (memcmp(e, espg, 16)) continue;
		char nm[40]; u16s(e + 56, 72, nm, sizeof nm); if (strcmp(nm, "RUDOLFBOOT")) continue;
		uint64_t a, b; memcpy(&a, e + 32, 8); memcpy(&b, e + 40, 8); if (b < a || !a) break;
		uint32_t n = i + 1; uint64_t sz = b - a + 1;
		hd[0] = 4; hd[1] = 1; hd[2] = 42; hd[3] = 0; memcpy(hd + 4, &n, 4); memcpy(hd + 8, &a, 8); memcpy(hd + 16, &sz, 8);
		memcpy(hd + 24, e + 16, 16); hd[40] = 2; hd[41] = 2; found = 1;   /* (the GPT's own GUID bytes, format GPT, signature a GUID) */
	}
	close(fd); return found;
}
/* a load option: attributes (active), the path's length, TITLE, the path */
static size_t load_option(const char *title, const unsigned char *p, size_t pl, unsigned char *o, size_t on)
{
	if (pl > 0xffff || 6 + 2 * strlen(title) + 2 + pl > on) return 0;
	uint32_t att = 1; memcpy(o, &att, 4); uint16_t l16 = (uint16_t)pl; memcpy(o + 4, &l16, 2);
	size_t k = 6 + su16(title, o + 6); memcpy(o + k, p, pl); return k + pl;
}
/* a boot entry's path (P, its length), from the option D of L bytes; NULL when it has none */
static const unsigned char *opt_path(const unsigned char *d, size_t l, size_t *pl)
{
	if (l < 8) return NULL; size_t i = 6; while (i + 1 < l && (d[i] || d[i + 1])) i += 2; i += 2;
	uint16_t n; memcpy(&n, d + 4, 2); if (i > l || n > l - i) return NULL; *pl = n; return d + i;
}
/* 1.6.0 ("Before stable" 15): the entry is kept right, and never left worse than it was:
 *  - an entry is checked against the start-up files on the drive now: one that names the drive's image by its place
 *    (CDROM(...) or HD(...)) gets the place it has now (above: once new boot files were written, nothing corrected
 *    the entry before, and a start from a USB stick kept the wrong one, as it named the same drive);
 *  - the entry that started this system (BootCurrent) is proven: it is kept as it is;
 *  - a new or corrected entry is written under a number of its own and read back; only then is it put first, and the
 *    entry it replaces is kept behind it as "Rudolf OS (previous)" until a start through the new one proves it (then
 *    the previous one goes; a start through the previous one instead means the new one does not work: it goes);
 *  - every change is said in System health (efivar_set, efivar_del), and in REP when asked (--boot-entry, Settings).
 * MODE 0 at each start, 1 when asked to put it right (Settings, after new start-up files), 2 to check only.
 * Returns 0 when the entry is right (or was put right), 1 when this is not an installed drive, 2 on a problem. */
/* 1.6.3 (Part 12, item 3): install.sh beside makes the entry for the drive it has just installed, from the USB stick
   (rudolfd --boot-entry beside RUDOLFDATA's partition): this RUDOLFDATA instead of the running system's, and only a drive
   with Rudolf OS beside another system (its own RUDOLFBOOT) */
static const char *be_part;
static int boot_entry_run(int mode, str *rep)
{
#define REP(...) do { if (rep) sadd(rep, __VA_ARGS__); } while (0)
	if (access(EFIV, F_OK)) { REP("This computer started without UEFI (or its firmware's variables cannot be read): there is no firmware entry to check.\n"); return 1; }
	if (!be_part && access(RUN "/persistent", F_OK)) { REP("Rudolf OS is not installed on a drive here (no RUDOLFDATA in use).\n"); return 1; }
	/* (1.6.4 Part 4: an encrypted RUDOLFDATA's own partition, persist-raw, names the drive; /etc/rudolf/persist is its mapping) */
	char *p = be_part ? strdup(be_part) : NULL;
	if (!p) { p = slurp("/etc/rudolf/persist-raw", NULL); if (p) { trim(p); if (strncmp(p, "/dev/", 5)) { free(p); p = NULL; } } }
	if (!p) p = slurp("/etc/rudolf/persist", NULL);
	if (!p) { REP("The drive with your files is not known.\n"); return 1; } trim(p);
	char disk[64] = ""; size_t pl = strlen(p);
	/* (beside another system first: its RUDOLFDATA may have any number, 3 included) */
	int beside = 0; unsigned char bhd[42];
	{ char d2[64]; if (part_disk(p, d2, sizeof d2) && beside_hd(d2, bhd)) { snprintf(disk, sizeof disk, "%s", d2); beside = 1; } }
	if (be_part && !beside) { free(p); REP("%s is not RUDOLFDATA beside another system (no RUDOLFBOOT on its drive).\n", be_part); return 2; }
	if (beside) ;
	else if (!strncmp(p, "/dev/nvme", 9) || !strncmp(p, "/dev/mmcblk", 11)) { if (pl > 2 && !strcmp(p + pl - 2, "p3")) snprintf(disk, sizeof disk, "%.*s", (int)(pl - 2), p); }
	else if (pl > 1 && p[pl - 1] == '3') snprintf(disk, sizeof disk, "%.*s", (int)(pl - 1), p);
	free(p); if (!*disk) { REP("RUDOLFDATA is not partition 3 of a drive, as Install here makes it, nor beside another system with its own RUDOLFBOOT.\n"); return 1; }
	char sp[128], rp[4096]; snprintf(sp, sizeof sp, "/sys/block/%s", disk + 5);
	if (!realpath(sp, rp) || strstr(rp, "/usb") || strstr(rp, "/mmc")) { REP("%s is a USB stick or an SD card: the firmware starts it by itself.\n", disk); return 1; }
	snprintf(sp, sizeof sp, "/sys/block/%s/removable", disk + 5); if (read_ll(sp, 0) == 1) { REP("%s is a removable drive.\n", disk); return 1; }
	unsigned char hd[42] = {4, 1, 42, 0, 2, 0, 0, 0};
	if (beside) { memcpy(hd, bhd, 42); { uint32_t pn; memcpy(&pn, hd + 4, 4); REP("Rudolf OS is beside another system on %s: its start-up files are in partition %u (RUDOLFBOOT).\n", disk, pn); } }
	else {
	unsigned char m[512]; int f = open(disk, O_RDONLY | O_CLOEXEC); if (f < 0) { REP("%s cannot be read.\n", disk); return 2; }
	ssize_t got = pread(f, m, 512, 0); close(f); if (got != 512 || m[510] != 0x55 || m[511] != 0xaa) { REP("%s has no partition table.\n", disk); return 2; }
	static const unsigned char zero[16];
	if (memcmp(m + 446, zero, 16) || m[446 + 16 + 4] != 0xef || m[446 + 32 + 4] != 0x83 || !memcmp(m + 440, zero, 4)) { REP("%s does not have the installed layout (partition 2 the EFI system partition, 3 RUDOLFDATA, a disk signature).\n", disk); return 1; }
	uint32_t st, sz; memcpy(&st, m + 446 + 16 + 8, 4); memcpy(&sz, m + 446 + 16 + 12, 4);
	uint64_t st64 = st, sz64 = sz;
	memcpy(hd + 8, &st64, 8); memcpy(hd + 16, &sz64, 8); memcpy(hd + 24, m + 440, 4); hd[40] = 1; hd[41] = 1;
	}
	unsigned char fp[64]; size_t fl = su16("\\EFI\\BOOT\\BOOTX64.EFI", fp);
	unsigned char cd[24]; int hascd = beside ? 0 : cd_node(disk, cd);
	/* the default path: the drive itself, or for a controller not named in disk_devpath the partition and the file */
	/* (beside another system never the drive alone: the firmware would start the drive's first EFI system partition) */
	unsigned char dp[400]; size_t dl = beside ? 0 : disk_devpath(rp, disk, dp, sizeof dp), whole = dl > 0;
	if (!dl) {
		memcpy(dp, hd, 42); dl = 42;
		dp[dl] = 4; dp[dl + 1] = 4; dp[dl + 2] = (unsigned char)(4 + fl); dp[dl + 3] = 0; memcpy(dp + dl + 4, fp, fl); dl += 4 + fl;
		dp[dl] = 0x7f; dp[dl + 1] = 0xff; dp[dl + 2] = 4; dp[dl + 3] = 0; dl += 4;
	}
	size_t pre = whole ? dl - 4 : 0;
	{ char t[600]; dp_text(dp, dl, t, sizeof t); REP("The drive: %s, %s.\n", disk, t); }
	if (hascd) { char t[100]; dp_text(cd, 24, t, sizeof t); REP("Its start-up files, as the firmware finds them: %s.\n", t); }
	int cur = -1;
	{ size_t l = 0; unsigned char *c = efivar("BootCurrent-" GLOBALG, &l); if (c && l >= 2) cur = c[0] | c[1] << 8; free(c); }
	/* the entries: ours ("Rudolf OS"), the one it replaced ("Rudolf OS (previous)"), other "Rudolf OS ..." ones */
	int mine = -1, prev = -1, rm[32], nrm = 0; unsigned char used[0x10000 / 8] = {0};
	unsigned char *md = NULL, *pd = NULL; size_t ml = 0, pdl = 0;
	DIR *dd = opendir(EFIV); struct dirent *de;
	while (dd && (de = readdir(dd))) {
		unsigned n; char t[100];
		if (strlen(de->d_name) != 9 + 36 || sscanf(de->d_name, "Boot%4X-", &n) != 1 || strcmp(de->d_name + 9, GLOBALG) || !isxdigit((unsigned char)de->d_name[7])) continue;
		used[n / 8] |= 1 << (n % 8);
		size_t l = 0; unsigned char *d = efivar(de->d_name, &l); if (!d) continue;
		t[0] = 0; if (l > 6) u16s(d + 6, l - 6, t, sizeof t);
		if (!strcmp(t, "Rudolf OS") && (mine < 0 || (int)n < mine)) { if (mine >= 0 && nrm < 32) rm[nrm++] = mine; free(md); mine = n; md = d; ml = l; continue; }
		if (!strcmp(t, "Rudolf OS (previous)") && (prev < 0 || (int)n < prev)) { if (prev >= 0 && nrm < 32) rm[nrm++] = prev; free(pd); prev = n; pd = d; pdl = l; continue; }
		if (!strcmp(t, "Rudolf OS") || !strcmp(t, "Rudolf OS (previous)") || !strncmp(t, "Rudolf OS", 9)) { if (nrm < 32) rm[nrm++] = n; }
		free(d);
	}
	if (dd) closedir(dd);
	char v[80], why[300]; int bad = 0, changed = 0;
	/* what this start proves */
	if (cur >= 0 && cur == prev && mine >= 0) {   /* the new entry did not start this system, the previous one did */
		snprintf(v, sizeof v, "Boot%04X-" GLOBALG, mine);
		if (mode != 2) {
			REP("Boot%04X (\"Rudolf OS\") did not start this system, the previous entry did: Boot%04X is taken back.\n", mine, prev);
			size_t l2 = 0; const unsigned char *pp = opt_path(pd, pdl, &l2); unsigned char o2[700]; size_t k2 = pp ? load_option("Rudolf OS", pp, l2, o2, sizeof o2) : 0;
			char w[80]; snprintf(w, sizeof w, "Boot%04X-" GLOBALG, prev);
			if (k2 && !efivar_set(w, o2, k2, "the previous firmware entry for this drive started it, the new one did not: it is the Rudolf OS entry again")) {
				efivar_del(v, "the firmware entry that did not start this system"); if (nrm < 32) rm[nrm++] = mine; free(md); md = NULL; mine = prev; md = pd; pd = NULL; ml = pdl; prev = -1; changed = 1;
				{ size_t l3 = 0; unsigned char *d3 = efivar(w, &l3); if (d3) { free(md); md = d3; ml = l3; } }
			} else bad = 1;
		} else REP("Boot%04X (\"Rudolf OS\") did not start this system; the previous entry Boot%04X did.\n", mine, prev);
	} else if (cur >= 0 && cur == mine && prev >= 0) {
		if (mode != 2) { snprintf(v, sizeof v, "Boot%04X-" GLOBALG, prev); if (!efivar_del(v, "the firmware's new entry for this drive started this system, so the previous one is no longer needed")) { if (nrm < 32) rm[nrm++] = prev; prev = -1; changed = 1; } }
		else REP("Boot%04X started this system; the previous entry Boot%04X is no longer needed.\n", mine, prev);
	}
	/* the path the entry should have */
	unsigned char want[700]; size_t wl = 0; const char *from = "the drive itself";
	size_t mpl = 0; const unsigned char *mp = md ? opt_path(md, ml, &mpl) : NULL;
	if (cur >= 0 && cur == mine && mp) {   /* (proven; after new start-up files (MODE 1) put right for them, if it names their place) */
		wl = mode && whole ? dp_fix(mp, mpl, dp, pre, hascd ? cd : NULL, hd, want, sizeof want) : 0;
		if (!wl) { memcpy(want, mp, mpl); wl = mpl; } from = "the entry that started this system"; }
	if (!wl && cur >= 0 && cur != mine && cur != prev && whole) {
		/* 1.4.2: firmware may not start the drive's path as written. The Vivobook's (AMI) skipped it at every start and
		   changed it, and started the entry made by hand in its setup, which names the drive the same way and goes on
		   to the image's El Torito catalogue (CDROM(...)) and \EFI\BOOT\BOOTX64.EFI. So when this system was started by
		   another entry (BootCurrent) whose path begins with the drive's own, that is the path that works: ours takes it. */
		snprintf(v, sizeof v, "Boot%04X-" GLOBALG, cur); size_t l = 0; unsigned char *d = efivar(v, &l); char t[100] = "";
		if (d && l > 6) u16s(d + 6, l - 6, t, sizeof t);
		size_t cpl = 0; const unsigned char *cp = d ? opt_path(d, l, &cpl) : NULL;
		if (cp && strncmp(t, "Rudolf OS", 9) && cpl > pre && (wl = dp_fix(cp, cpl, dp, pre, hascd ? cd : NULL, hd, want, sizeof want))) from = "the entry that started this system";
		free(d);
	}
	if (!wl && mp && whole) { wl = dp_fix(mp, mpl, dp, pre, hascd ? cd : NULL, hd, want, sizeof want); if (wl) from = "the entry as it was, put right for the start-up files on the drive now"; }
	if (!wl && mp && !whole && (md[0] & 1) && memmem(mp, mpl, hd, 42) && memmem(mp, mpl, fp, fl)) { memcpy(want, mp, mpl); wl = mpl; from = "the entry as it was"; }
	/* 1.6.0 (the owner's Vivobook, 2026-11-17, beta 2026111711): with no entry to learn from (its "Rudolf OS" had become
	   an AMI vendor path, Path(1,4), which names no drive), the drive alone, NVMe(...), was written, and AMI's firmware
	   does not start a drive named that way: it opened its setup screen. The entry its setup makes, which started the
	   next start, names the drive, the start-up files' El Torito entry and the file: that is the default now, when the
	   drive has them (cd_node). A firmware that starts the drive alone (OVMF) still does: its own entry starts the
	   system, and BootCurrent's path is taken above. */
	if (!wl && whole && hascd && pre + 24 + 4 + fl + 4 <= sizeof want) {
		memcpy(want, dp, pre); wl = pre; memcpy(want + wl, cd, 24); wl += 24;
		want[wl] = 4; want[wl + 1] = 4; want[wl + 2] = (unsigned char)(4 + fl); want[wl + 3] = 0; memcpy(want + wl + 4, fp, fl); wl += 4 + fl;
		want[wl] = 0x7f; want[wl + 1] = 0xff; want[wl + 2] = 4; want[wl + 3] = 0; wl += 4; from = "the drive and its start-up files, as the firmware's own setup names them";
	}
	if (!wl) { memcpy(want, dp, dl); wl = dl; }
	{ char t[600]; dp_text(want, wl, t, sizeof t); REP("The entry it needs: \"Rudolf OS\" %s (%s).\n", t, from); }
	int right = md && mp && (md[0] & 1) && mpl == wl && !memcmp(mp, want, wl);
	if (md && !right) { char t[600]; dp_text(mp, mpl, t, sizeof t); REP("Boot%04X \"Rudolf OS\" names %s%s.\n", mine, t, (md[0] & 1) ? "" : " and is not active"); }
	if (right) REP("Boot%04X \"Rudolf OS\" is right.\n", mine);
	else if (mode == 2) { REP(md ? "It would be written again.\n" : "There is no \"Rudolf OS\" entry: it would be made.\n"); bad = 2; }
	else {
		/* a number of its own, read back, before anything else changes */
		int nn = -1; for (unsigned n = 0; n < 0x100; n++) if (!(used[n / 8] & (1 << (n % 8)))) { nn = n; break; }
		unsigned char o[800]; size_t k = load_option("Rudolf OS", want, wl, o, sizeof o);
		if (nn < 0 || !k) { REP("No free number for a firmware entry: nothing was changed.\n"); bad = 2; }
		else {
			snprintf(v, sizeof v, "Boot%04X-" GLOBALG, nn);
			snprintf(why, sizeof why, md ? "the firmware entry for this drive, put right (%s); the one it replaces is kept behind it until a start proves the new one" : "the firmware entry for this drive, made (%s)", from);
			if (efivar_set(v, o, k, why)) { REP("Boot%04X could not be written: the firmware did not keep it. Nothing else was changed.\n", nn); bad = 2; }
			else {
				REP("Boot%04X \"Rudolf OS\" written and read back.\n", nn); used[nn / 8] |= 1 << (nn % 8); changed = 1;
				if (md) {   /* the old one kept behind it, as "Rudolf OS (previous)"; an older previous one goes */
					if (prev >= 0) { char w[80]; snprintf(w, sizeof w, "Boot%04X-" GLOBALG, prev); efivar_del(w, "an older previous firmware entry for this drive"); if (nrm < 32) rm[nrm++] = prev; prev = -1; }
					unsigned char o2[800]; size_t k2 = mp ? load_option("Rudolf OS (previous)", mp, mpl, o2, sizeof o2) : 0; char w[80]; snprintf(w, sizeof w, "Boot%04X-" GLOBALG, mine);
					if (k2) { memcpy(o2, md, 4); if (!efivar_set(w, o2, k2, "the firmware entry for this drive it replaces, kept behind it until a start proves the new one")) prev = mine; }
					if (prev != mine) { efivar_del(w, "the firmware entry for this drive it replaces (it could not be kept as the previous one)"); if (nrm < 32) rm[nrm++] = mine; }
				}
				mine = nn;
			}
		}
	}
	/* BootOrder: ours first, the previous one second, the removed ones out, the rest as they were */
	if (mine >= 0 && !bad) {
		for (int i = 0; i < nrm; i++) { if (rm[i] == mine || rm[i] == prev) continue; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, rm[i]);
			if (mode == 2) REP("Boot%04X is another \"Rudolf OS ...\" entry: it would be removed.\n", rm[i]); else { efivar_del(v, "a left-over firmware entry named \"Rudolf OS ...\""); changed = 1; } }
		size_t ol = 0; unsigned char *ob = efivar("BootOrder-" GLOBALG, &ol);
		uint16_t nw[300]; size_t nn = 0; nw[nn++] = (uint16_t)mine; if (prev >= 0) nw[nn++] = (uint16_t)prev;
		for (size_t i = 0; ob && i + 1 < ol && nn < 300; i += 2) {
			uint16_t e; memcpy(&e, ob + i, 2); int skip = e == mine || e == prev;
			for (int j = 0; j < nrm; j++) if (e == rm[j]) skip = 1;
			if (!skip) nw[nn++] = e;
		}
		if (!ob || ol != nn * 2 || memcmp(ob, nw, ol)) {
			if (mode == 2) { REP("It is not first in the boot order: it would be put first.\n"); bad = 2; }
			else if (efivar_set("BootOrder-" GLOBALG, (unsigned char *)nw, nn * 2, "the firmware entry for this drive put first in the boot order")) { REP("The boot order could not be written.\n"); bad = 2; }
			else { REP("Boot%04X is first in the boot order.\n", mine); changed = 1; }
		} else REP("Boot%04X is first in the boot order.\n", mine);
		free(ob);
	}
	if (mode == 1 && !bad) {   /* (read everything back once more, as a start would find it) */
		snprintf(v, sizeof v, "Boot%04X-" GLOBALG, mine); size_t l = 0; unsigned char *d = efivar(v, &l); size_t ql = 0; const unsigned char *q = d ? opt_path(d, l, &ql) : NULL;
		size_t ol = 0; unsigned char *ob = efivar("BootOrder-" GLOBALG, &ol);
		if (!q || ql != wl || memcmp(q, want, wl) || !(d[0] & 1) || !ob || ol < 2 || (ob[0] | ob[1] << 8) != mine) { REP("Read back, the entry or the boot order is not as written.\n"); bad = 2; }
		free(d); free(ob);
	}
	if (!changed && !bad && mode == 1) REP("Nothing needed changing.\n");
	free(md); free(pd);
	return bad ? 2 : 0;
#undef REP
}
static void boot_entry_ensure(void) { boot_entry_run(0, NULL); }
/* 1.6.3 (Part 12, item 3): Remove Rudolf OS from this drive takes out the firmware's entries for the drive's RUDOLFBOOT, before
   the partition goes: every entry titled "Rudolf OS ..." whose path names that partition's GUID, and those numbers from the
   start-up order. No other entry is touched. Returns 0 (done, or nothing to do), 2 when DISK has no RUDOLFBOOT. */
static int boot_entry_unbeside(const char *disk, str *rep)
{
	unsigned char hd[42]; if (!beside_hd(disk, hd)) { if (rep) sadd(rep, "%s has no RUDOLFBOOT partition.\n", disk); return 2; }
	if (access(EFIV, F_OK)) { if (rep) sadd(rep, "This computer started without UEFI: there are no firmware entries to take out.\n"); return 0; }
	int gone[64], ng = 0; DIR *dd = opendir(EFIV); struct dirent *de;
	while (dd && (de = readdir(dd)) && ng < 64) {
		unsigned n; char t[100] = "";
		if (strlen(de->d_name) != 9 + 36 || sscanf(de->d_name, "Boot%4X-", &n) != 1 || strcmp(de->d_name + 9, GLOBALG) || !isxdigit((unsigned char)de->d_name[7])) continue;
		size_t l = 0; unsigned char *d = efivar(de->d_name, &l); if (!d) continue;
		if (l > 6) u16s(d + 6, l - 6, t, sizeof t);
		size_t pl = 0; const unsigned char *pp = opt_path(d, l, &pl);
		if (!strncmp(t, "Rudolf OS", 9) && pp && memmem(pp, pl, hd + 24, 16)) gone[ng++] = (int)n;
		free(d);
	}
	if (dd) closedir(dd);
	for (int i = 0; i < ng; i++) { char v[80]; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, gone[i]); efivar_del(v, "the firmware entry for Rudolf OS beside another system, whose partitions are removed");
		if (rep) sadd(rep, "Boot%04X taken out.\n", gone[i]); }
	if (ng) {
		size_t ol = 0; unsigned char *ob = efivar("BootOrder-" GLOBALG, &ol); uint16_t nw[300]; size_t nn = 0;
		for (size_t i = 0; ob && i + 1 < ol && nn < 300; i += 2) { uint16_t e; memcpy(&e, ob + i, 2); int skip = 0; for (int j = 0; j < ng; j++) if (e == gone[j]) skip = 1; if (!skip) nw[nn++] = e; }
		if (ob && nn * 2 != ol) efivar_set("BootOrder-" GLOBALG, (unsigned char *)nw, nn * 2, "the start-up order without Rudolf OS's entries for the drive it is removed from");
		free(ob);
	} else if (rep) sadd(rep, "No firmware entry names it.\n");
	return 0;
}
/* 1.6.3 (docs/plan-1.6.3.md Part 12, item 1): every other operating system the firmware can start, not only Windows -- the
   person's choice of system at each start, whatever is on the computer and on whichever drive. An entry of the firmware's
   start-up list (Boot####) counts when it names a start-up file (\EFI\...\*.efi) and is not:
   - this system's own entry (BootCurrent) or one of Rudolf OS's (its title);
   - the generic \EFI\BOOT\BOOTX64.EFI (USB sticks, discs, and Rudolf OS's own installed drive all use it);
   - a USB stick, a disc or the network (no file at all);
   - the firmware's own tools (setup, a shell, diagnostics, firmware updates).
   Its kind: 1 Windows (bootmgfw.efi), 2 Linux (a shim, GRUB, systemd-boot, or a kernel), 3 another system. Secure Boot is
   the firmware's own as always: the firmware checks what it starts, and nothing is enrolled for anyone. */
static int boot_system(unsigned n, char *title, size_t tl)
{
	char v[80]; snprintf(v, sizeof v, "Boot%04X-" GLOBALG, n); size_t l = 0; unsigned char *d = efivar(v, &l);
	if (!d || l < 8) { free(d); return 0; }
	u16s(d + 6, l - 6, title, tl);
	size_t i = 6; while (i + 1 < l && (d[i] || d[i + 1])) i += 2; i += 2;
	uint16_t pl; memcpy(&pl, d + 4, 2);
	if (i > l) { free(d); return 0; }
	if (pl > l - i) pl = (uint16_t)(l - i);
	char f[300] = ""; const unsigned char *p = d + i;
	for (size_t k = 0; k + 4 <= pl;) { unsigned t = p[k], st = p[k + 1], L = p[k + 2] | p[k + 3] << 8; if (L < 4 || k + L > pl || (t == 0x7f && st == 0xff)) break;
		if (t == 4 && st == 4) { u16s(p + k + 4, L - 4, f, sizeof f); } k += L; }
	free(d);
	char lo[300], lt[200]; size_t k;
	for (k = 0; f[k] && k + 1 < sizeof lo; k++) { lo[k] = (char)tolower((unsigned char)(f[k] == '/' ? '\\' : f[k])); }
	lo[k] = 0;
	for (k = 0; title[k] && k + 1 < sizeof lt; k++) { lt[k] = (char)tolower((unsigned char)title[k]); }
	lt[k] = 0;
	size_t fl = strlen(lo);
	if (!fl || fl < 5 || strcmp(lo + fl - 4, ".efi") || !strcmp(lo, "\\efi\\boot\\bootx64.efi") || !strcmp(lo, "\\efi\\boot\\bootaa64.efi")) return 0;
	if (strstr(lt, "rudolf")) return 0;
	{ size_t cl = 0; unsigned char *c = efivar("BootCurrent-" GLOBALG, &cl); int cur = c && cl >= 2 && (unsigned)(c[0] | c[1] << 8) == n; free(c); if (cur) return 0; }
	const char *tool[] = { "setup", "shell", "diag", "firmware", "bios", "update", "memtest", "recovery", "uefi:", NULL };
	for (int t = 0; tool[t]; t++) if (strstr(lt, tool[t]) || strstr(lo, tool[t])) return strstr(lo, "bootmgfw.efi") ? 1 : 0;
	if (strstr(lo, "bootmgfw.efi")) return 1;
	if (strstr(lo, "shim") || strstr(lo, "grub") || strstr(lo, "systemd-boot") || strstr(lo, "vmlinuz") || strstr(lo, "\\linux\\")) return 2;
	return 3;
}
/* (1.6.5) is Windows in the firmware's start-up list? */
static int boot_windows(void)
{
	int y = 0; DIR *d = opendir(EFIV); struct dirent *e; char t[200];
	while (d && !y && (e = readdir(d))) { unsigned n; if (strlen(e->d_name) == 45 && sscanf(e->d_name, "Boot%4X-", &n) == 1 && !strcmp(e->d_name + 9, GLOBALG)) y = boot_system(n, t, sizeof t) == 1; }
	if (d) closedir(d);
	return y;
}
static void api_bootmenu(struct req *r, const char *what, int post)
{
	int efi = !access(EFIDIR, F_OK);
	if (!strcmp(what, "") && !post) {
		str s = {0}; sadd(&s, "{\"ok\":true,\"uefi\":%s", efi ? "true" : "false");
		if (efi) {
			size_t l = 0; unsigned char *d = efivar("LoaderEntries-" LOADERG, &l); char e[100];
			sadd(&s, ",\"loader\":%s,\"entries\":[", d ? "true" : "false");
			for (size_t i = 0, first = 1; d && i + 1 < l;) {
				u16s(d + i, l - i, e, sizeof e); size_t el = strlen(e);
				if (el) { if (!first) sadd(&s, ","); sjson(&s, e); first = 0; }
				i += (el + 1) * 2;
			}
			free(d); sadd(&s, "]");
			const char *one[][2] = { {"selected", "LoaderEntrySelected-" LOADERG}, {"default", "LoaderEntryDefault-" LOADERG}, {"timeout", "LoaderConfigTimeout-" LOADERG} };
			for (int i = 0; i < 3; i++) { d = efivar(one[i][1], &l); e[0] = 0; if (d) u16s(d, l, e, sizeof e); free(d); sadd(&s, ",\"%s\":", one[i][0]); sjson(&s, e); }
			sadd(&s, ",\"windows\":[");
			int first = 1; DIR *dd = opendir(EFIV); struct dirent *de;
			while (dd && (de = readdir(dd))) {
				unsigned n; char t[200];
				if (strlen(de->d_name) != 4 + 4 + 1 + 36 || sscanf(de->d_name, "Boot%4X-", &n) != 1 || strcmp(de->d_name + 9, GLOBALG)) continue;
				if (boot_option(n, t, sizeof t) != 1) continue;
				sadd(&s, "%s{\"n\":\"%04X\",\"title\":", first ? "" : ",", n); sjson(&s, t); sadd(&s, "}"); first = 0;
			}
			if (dd) closedir(dd);
			sadd(&s, "]");
			/* 1.6.3 (Part 12): every other system, Windows among them, in the firmware's start-up order, then the rest */
			sadd(&s, ",\"systems\":["); first = 1;
			{ size_t ol = 0; unsigned char *o = efivar("BootOrder-" GLOBALG, &ol); unsigned list[512]; int nl = 0, no = 0;
			  for (size_t oi = 0; o && oi + 1 < ol && nl < 256; oi += 2) list[nl++] = o[oi] | o[oi + 1] << 8;
			  free(o); no = nl;
			  DIR *d2 = opendir(EFIV); struct dirent *de2;   /* (the entries BootOrder does not name, by number) */
			  while (d2 && (de2 = readdir(d2)) && nl < 512) { unsigned n; if (strlen(de2->d_name) == 45 && sscanf(de2->d_name, "Boot%4X-", &n) == 1 && !strcmp(de2->d_name + 9, GLOBALG)) list[nl++] = n; }
			  if (d2) closedir(d2);
			  for (int a = no; a < nl; a++) for (int b = a + 1; b < nl; b++) if (list[b] < list[a]) { unsigned x = list[a]; list[a] = list[b]; list[b] = x; }
			  for (int a = 0; a < nl; a++) {
				int dup = 0;
				for (int q = 0; q < a; q++) { if (list[q] == list[a]) dup = 1; }
				if (dup) continue;
				char t[200]; int kd = boot_system(list[a], t, sizeof t); if (!kd) continue;
				sadd(&s, "%s{\"n\":\"%04X\",\"kind\":\"%s\",\"title\":", first ? "" : ",", list[a], kd == 1 ? "windows" : kd == 2 ? "linux" : "other"); sjson(&s, t); sadd(&s, "}"); first = 0;
			  } }
			sadd(&s, "]");
		}
		sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!efi) { reply_err(r->fd, 409, "this computer started in BIOS mode"); return; }
	if (!strcmp(what, "set")) {
		/* default=ID (an entry systemd-boot listed) or empty for the disc's own; timeout=0..10 or empty */
		char *def = qparam(r->query, "default"), *to = qparam(r->query, "timeout");
		unsigned char b[200];
		if (def) {
			if (!*def) efivar_del("LoaderEntryDefault-" LOADERG, "the boot menu's default entry set back to the disc's own in Settings");
			else {
				size_t l = 0; unsigned char *d = efivar("LoaderEntries-" LOADERG, &l); int found = 0; char e[100];
				for (size_t i = 0; d && i + 1 < l;) { u16s(d + i, l - i, e, sizeof e); if (!strcmp(e, def)) found = 1; i += (strlen(e) + 1) * 2; if (!*e) break; }
				free(d);
				if (!boot_entry_ok(def) || !found) { reply_err(r->fd, 400, "that is not an entry of the boot menu"); return; }
				if (efivar_write("LoaderEntryDefault-" LOADERG, b, su16(def, b))) { reply_err(r->fd, 500, "the firmware did not store the choice"); return; }
			}
		}
		if (to) {
			if (!*to) efivar_del("LoaderConfigTimeout-" LOADERG, "the boot menu's wait set back to the disc's own in Settings");
			else {
				char *end; long t = strtol(to, &end, 10);
				if (*end || t < 0 || t > 10) { reply_err(r->fd, 400, "the wait is 0 to 10 seconds"); return; }
				char ts[8]; snprintf(ts, sizeof ts, "%ld", t);
				if (efivar_write("LoaderConfigTimeout-" LOADERG, b, su16(ts, b))) { reply_err(r->fd, 500, "the firmware did not store the wait"); return; }
			}
		}
		reply_ok(r->fd, "saved"); return;
	}
	if (!strcmp(what, "windows")) {
		/* the next start only: the firmware starts this Windows Boot Manager entry, then BootNext is gone */
		char *n = qparam(r->query, "n"), t[200]; unsigned v;
		if (!n || strlen(n) != 4 || sscanf(n, "%4X", &v) != 1 || boot_option(v, t, sizeof t) != 1) { reply_err(r->fd, 400, "that is not a Windows entry"); return; }
		unsigned char b[2] = { v & 255, v >> 8 };
		if (efivar_write("BootNext-" GLOBALG, b, 2)) { reply_err(r->fd, 500, "the firmware did not store it"); return; }
		reply_ok(r->fd, "Windows starts at the next restart"); return;
	}
	if (!strcmp(what, "next") || !strcmp(what, "once")) {
		/* 1.6.5 (the owner, 2026-12-31: "Restart into Windows" at the sign-in screen, still for an administrator only) "once": the native
		   sign-in screen's, where nobody is signed in and no page of the desktop's can ask: the administrator and the password in the
		   body, checked here with the entry set in the same request; wrong ones counted with the sign-in's own */
		char *who = NULL; if (what[0] == 'o') { if (!dadmin_right(r, &who, "for a restart into another system")) return; free(who); }
		/* 1.6.3 (Part 12): any other system the list above names, the next start only, as "windows" does for Windows */
		char *n = qparam(r->query, "n"), t[200]; unsigned v;
		if (!n || strlen(n) != 4 || sscanf(n, "%4X", &v) != 1 || !boot_system(v, t, sizeof t)) { reply_err(r->fd, 400, "that is not another system of this computer"); return; }
		unsigned char b[2] = { v & 255, v >> 8 };
		if (efivar_write("BootNext-" GLOBALG, b, 2)) { reply_err(r->fd, 500, "the firmware did not store it"); return; }
		str s2 = {0}; sadd(&s2, "{\"ok\":true,\"message\":"); char m[260]; snprintf(m, sizeof m, "%s starts at the next restart", t); sjson(&s2, m); sadd(&s2, "}"); reply_json(r->fd, &s2); return;
	}
	reply_err(r->fd, 404, "unknown boot menu action");
}
static void api_secureboot(struct req *r, const char *what, int post)
{
	int efi = !access("/sys/firmware/efi", F_OK);
	char f[200]; snprintf(f, sizeof f, EFIV "/MokNew-" SHIMG);
	if (!strcmp(what, "status")) {
		str s = {0}; char *lk = slurp("/sys/kernel/security/lockdown", NULL), *uv = slurp("/etc/rudolf/unverified", NULL), *en = slurp("/etc/rudolf/boot-entry", NULL);
		size_t sl = 0; unsigned char *fw = efi ? efivar("SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c", &sl) : NULL;
		sadd(&s, "{\"ok\":true,\"efi\":%s,\"on\":%s,\"firmware\":%s,\"enrolled\":%s,\"pending\":%s,\"certificate\":%s", efi ? "true" : "false", secureboot ? "true" : "false",
			fw && sl ? (fw[0] ? "true" : "false") : "null", efi && sb_enrolled() ? "true" : "false", efi && !access(f, F_OK) ? "true" : "false", access(SBCERT, R_OK) ? "false" : "true");
		jtext(&s, "lockdown", lk); jtext(&s, "unverified", uv); jtext(&s, "entry", en);
		free(fw); sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!efi) { reply_err(r->fd, 400, "this computer started without UEFI; Secure Boot is a UEFI feature"); return; }
	if (!strcmp(what, "cancel")) {
		efivar_del("MokNew-" SHIMG, "Prepare Secure Boot cancelled"); efivar_del("MokAuth-" SHIMG, "Prepare Secure Boot cancelled");
		reply_ok(r->fd, "cancelled"); return;
	}
	if (!strcmp(what, "prepare")) {
		if (sb_enrolled()) { reply_err(r->fd, 409, "the Rudolf OS key is already enrolled"); return; }
		size_t cn; unsigned char *c = sb_cert(&cn); if (!c || cn < 100) { free(c); reply_err(r->fd, 500, "the Rudolf OS certificate is missing"); return; }
		/* EFI_SIGNATURE_LIST: type X.509, list size, header size 0, signature size; one entry: owner (shim) + DER */
		static const unsigned char X509[16] = {0xa1, 0x59, 0xc0, 0xa5, 0xe4, 0x94, 0xa7, 0x4a, 0x87, 0xb5, 0xab, 0x15, 0x5c, 0x2b, 0xf0, 0x72};
		static const unsigned char OWNER[16] = {0x50, 0xab, 0x5d, 0x60, 0x46, 0xe0, 0x00, 0x43, 0xab, 0xb6, 0x3d, 0xd8, 0x10, 0xdd, 0x8b, 0x23};
		size_t ln = 28 + 16 + cn; unsigned char *l = calloc(1, ln);
		uint32_t ls = ln, hs = 0, ss = 16 + cn;
		memcpy(l, X509, 16); memcpy(l + 16, &ls, 4); memcpy(l + 20, &hs, 4); memcpy(l + 24, &ss, 4); memcpy(l + 28, OWNER, 16); memcpy(l + 44, c, cn); free(c);
		/* a one-time password of 8 digits (MokManager asks for it) */
		unsigned char rb[8]; int rf = open("/dev/urandom", O_RDONLY); if (rf < 0 || read(rf, rb, 8) != 8) { if (rf >= 0) close(rf); free(l); reply_err(r->fd, 500, "no randomness"); return; } close(rf);
		char pw[9]; for (int i = 0; i < 8; i++) pw[i] = '0' + rb[i] % 10; pw[8] = 0;
		/* MokAuth = SHA-256(list || password in UCS-2), with the system's sha256sum */
		char tf[64]; snprintf(tf, sizeof tf, RUN "/mokauth.%d", getpid());
		int t = open(tf, O_WRONLY | O_CREAT | O_TRUNC, 0600); int ok = t >= 0 && write(t, l, ln) == (ssize_t)ln;
		for (int i = 0; ok && i < 8; i++) { unsigned char u[2] = {(unsigned char)pw[i], 0}; ok = write(t, u, 2) == 2; }
		if (t >= 0) close(t);
		char cmd[120]; snprintf(cmd, sizeof cmd, "sha256sum %s", tf); char *h = ok ? run_out(cmd) : NULL; unlink(tf);
		unsigned char auth[32]; for (int i = 0; ok && i < 32; i++) { unsigned v; if (!h || sscanf(h + 2 * i, "%2x", &v) != 1) ok = 0; else auth[i] = v; }
		free(h);
		if (!ok || efivar_write("MokNew-" SHIMG, l, ln) || efivar_write("MokAuth-" SHIMG, auth, 32)) { free(l); reply_err(r->fd, 500, "the request could not be stored in the firmware"); return; }
		free(l);
		str s = {0}; sadd(&s, "{\"ok\":true,\"password\":\"%s\"}", pw); reply_json(r->fd, &s); return;
	}
	reply_err(r->fd, 404, "unknown Secure Boot action");
}

/* ------------------------------------------------------------- dispatcher */
static int restart_browser(void) { const char *av[] = { "screen", "restart-browser", NULL }; return root_ui_run(av, 0, "pkill -f '[-]-rudolf-kiosk' >/dev/null 2>&1"); }   /* (1.5.7: either engine; 1.6.1 Part 11: the screen helper) */

/* ------------------------------------------------------------- the development link (1.4.0)
 * rudolf-devlink runs commands from a private GitHub repository the owner chose (see rudolf-devlink.c and
 * docs/plan-1.4.0.md). Here: switching it on (the desktop asks for an administrator's password first; the token is
 * checked with GitHub, then kept root-only and never sent back), off, forgetting the token, the Allow prompt, the
 * log, and starting it again after a restart when the owner ticked that and its time is not up. */
#ifndef DLBIN
#define DLBIN "/usr/bin/rudolf-devlink"
#endif
#define DLRUN RUN "/devlink"
/* 1.5.9 (plan 15.4): the link is off unless it is being used. Only when allowed on this computer (dl_allowed), only for
   an administrator whose password rudolfd checks itself (from the page's accounts, as the native sign-in does), Ask
   first on again at every start, off at every restart unless "Keep on after restarting" was ticked, and off by
   itself after 4 hours without a command (rudolf-devlink). RUDOLFD_DEVMODE_FILE (tests) stands for the key file. */
#ifndef DL_DEVKEYS
#define DL_DEVKEYS PERSIST "/etc/rudolf/extra-keys"
#endif
static int dl_devmode(void) { const char *e = getenv("RUDOLFD_DEVMODE_FILE"); return !access(e && *e ? e : DL_DEVKEYS, F_OK); }
/* 1.5.9 (15.4, changed 2026-11-14): the link's own switch, "Allow the development link on this computer" (Settings ›
   Security, an administrator's password), in place of Developer mode: Developer mode (8.3) can only be turned on by
   trusting a developer's key, which a computer running the official builds has no reason to do. Untouched, the link
   cannot be switched on; unticking it ends the link. A file kept on RUDOLFDATA (in /run without it), root's only.
   RUDOLFD_DEVLINK_ALLOW_FILE (tests) stands for it. */
#ifndef DL_ALLOWF
#define DL_ALLOWF PERSIST "/etc/rudolf/devlink-allowed"
#endif
static const char *dl_allowf(void) { const char *e = getenv("RUDOLFD_DEVLINK_ALLOW_FILE"); return e && *e ? e : access(RUN "/persistent", F_OK) ? RUN "/devlink-allowed" : DL_ALLOWF; }
static int dl_allowed(void) { return !access(dl_allowf(), F_OK); }
static int desk_admin_check(const char *n, const char *pw, char *why, size_t wn);   /* rudolfd-desktop.inc */
static char *dbody_field(struct req *r, const char *k);
static void dfree_secret(char *p);
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void dl_dir(char *o, size_t n) { snprintf(o, n, "%s", access(RUN "/persistent", F_OK) ? RUN "/devlink-store" : PERSIST "/devlink"); }
static char *dl_cfg(const char *key)
{
	char d[128], p[160]; dl_dir(d, sizeof d); snprintf(p, sizeof p, "%s/config", d);
	char *c = slurp(p, NULL); if (!c) return NULL;
	char k[64]; snprintf(k, sizeof k, "%s=", key); char *v = NULL;
	for (char *l = strtok(c, "\n"); l; l = strtok(NULL, "\n")) if (!strncmp(l, k, strlen(k))) { v = strdup(l + strlen(k)); break; }
	free(c); return v;
}
static int dl_cfg_on(const char *key) { char *v = dl_cfg(key); int r = v && *v == '1'; free(v); return r; }
static void dl_cfg_write(const char *repo, long long until, int restart, int ask, int home, int on)
{
	char d[128], p[160], t[160]; dl_dir(d, sizeof d); mkdir(d, 0700); snprintf(p, sizeof p, "%s/config", d); snprintf(t, sizeof t, "%s/config.new", d);
	char *since = dl_cfg("since"), *by = dl_cfg("by");
	long long sn = on ? (since && atoll(since) > 0 ? atoll(since) : (long long)time(NULL)) : 0;
	/* 1.5.9 (15.7): "Allow changes to this computer" is kept while the link is on, and off whenever it is off */
	int chg = on && dl_cfg_on("change");
	str s = {0}; sadd(&s, "on=%d\nrepo=%s\nuntil=%lld\nrestart=%d\nask=%d\nhome=%d\nsince=%lld\nby=%s\nchange=%d\n", on, repo, until, restart, ask, home, sn, by ? by : "", chg);
	free(since); free(by);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600); if (f >= 0) { if (write(f, s.b, s.n) < 0) {} fsync(f); close(f); rename(t, p); }
	free(s.b);
}
/* one key of the config changed, the others kept */
static void dl_cfg_set(const char *key, const char *val)
{
	char d[128], p[160], t[160]; dl_dir(d, sizeof d); snprintf(p, sizeof p, "%s/config", d); snprintf(t, sizeof t, "%s/config.new", d);
	char *c = slurp(p, NULL); str s = {0}; char k[64]; snprintf(k, sizeof k, "%s=", key);
	for (char *l = c ? strtok(c, "\n") : NULL; l; l = strtok(NULL, "\n")) if (strncmp(l, k, strlen(k))) sadd(&s, "%s\n", l);
	sadd(&s, "%s%s\n", k, val);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600); if (f >= 0) { if (write(f, s.b, s.n) < 0) {} fsync(f); close(f); rename(t, p); }
	free(s.b); free(c);
}
static void dl_set_off(void)
{
	char *repo = dl_cfg("repo"), *u = dl_cfg("until");
	dl_cfg_write(repo ? repo : "", u ? atoll(u) : 0, dl_cfg_on("restart"), dl_cfg_on("ask"), dl_cfg_on("home"), 0);
	free(repo); free(u);
}
static int dl_pid(void) { long long p = read_ll(DLRUN "/pid", 0); return p > 1 && !kill((pid_t)p, 0) ? (int)p : 0; }
static int dl_repo_ok(const char *r)
{
	if (!r || !*r || strlen(r) > 100 || strstr(r, "..")) return 0;
	const char *sl = strchr(r, '/'); if (!sl || sl == r || !sl[1] || strchr(sl + 1, '/')) return 0;
	for (const char *c = r; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("-_./", *c)) return 0;
	return 1;
}
static void dl_start(void)
{
	mkdir(DLRUN, 0755); unlink(DLRUN "/stop"); unlink(DLRUN "/status.json");
	pid_t p = fork();
	if (p == 0) {
		setsid();
		if (fork() == 0) {
			int n = open("/dev/null", O_RDWR), l = open(DLRUN "/daemon.log", O_WRONLY | O_CREAT | O_APPEND, 0600);
			dup2(n, 0); dup2(l >= 0 ? l : n, 1); dup2(l >= 0 ? l : n, 2);
			char te[64]; snprintf(te, sizeof te, "RUDOLF_TOKEN=%s", token);
			char *env[] = { te, "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "HOME=/root", NULL };
			char *argv[] = { DLBIN, "run", NULL };
			execve(DLBIN, argv, env); _exit(127);
		}
		_exit(0);
	}
	if (p > 0) waitpid(p, NULL, 0);
	for (int i = 0; i < 20 && !dl_pid(); i++) usleep(100000);
}
static void dl_stop(void)
{
	mkdir(DLRUN, 0755); write_str(DLRUN "/stop", "1");
	int p = dl_pid(); if (p) { kill(p, SIGTERM); for (int i = 0; i < 50 && !kill(p, 0); i++) usleep(100000); }
	unlink(DLRUN "/pending.json");
}
/* at start-up: on again only when the owner ticked "stay on across a restart" and its time is not up */
static void dl_boot(void)
{
	if (!dl_cfg_on("on")) return;
	char *u = dl_cfg("until"), *repo = dl_cfg("repo"); long long until = u ? atoll(u) : 0; free(u);
	/* 1.5.9 (15.4): Ask first is on again after every start (turning it off lasts until the next one), and the link
	   stays on only when "Keep on after restarting" was ticked, its time is not up and the link is still allowed */
	dl_cfg_write(repo ? repo : "", until, dl_cfg_on("restart"), 1, dl_cfg_on("home"), 1); free(repo);
	dl_cfg_set("change", "0");   /* 1.5.9 (15.7): read-only again after every start */
	if (dl_cfg_on("restart") && !access(RUN "/persistent", F_OK) && until > (long long)time(NULL) && !access(DLBIN, X_OK) && dl_allowed()) {
		fprintf(stderr, "rudolfd: the development link stays on until %lld (Ask first)\n", until);
		health_add("security", "the development link stayed on after the restart (Keep on after restarting), with Ask first on, read-only"); dl_start();
	} else { dl_set_off(); health_add("security", "the development link was switched off by the restart"); }
}
static int id6(const char *s) { if (!s || strlen(s) != 6) return 0; for (int i = 0; i < 6; i++) if (!isdigit((unsigned char)s[i])) return 0; return 1; }
static void api_devlink(struct req *r, const char *what, int post)
{
	char d[128]; dl_dir(d, sizeof d);
	if (!*what && !post) {
		char *repo = dl_cfg("repo"), *u = dl_cfg("until"), *st = slurp(DLRUN "/status.json", NULL), *pend = slurp(DLRUN "/pending.json", NULL);
		char tp[160]; snprintf(tp, sizeof tp, "%s/token", d); int pid = dl_pid(); long long until = u ? atoll(u) : 0;
		str s = {0}; sadd(&s, "{\"ok\":true,\"available\":%s,\"on\":%s,\"repo\":", access(DLBIN, X_OK) ? "false" : "true", pid ? "true" : "false"); sjson(&s, repo ? repo : "");
		sadd(&s, ",\"until\":%lld,\"secondsLeft\":%lld,\"restart\":%s,\"ask\":%s,\"home\":%s,\"hasToken\":%s,\"persistent\":%s", until, pid && until > time(NULL) ? until - (long long)time(NULL) : 0,
		     dl_cfg_on("restart") ? "true" : "false", dl_cfg_on("ask") || !repo ? "true" : "false", dl_cfg_on("home") ? "true" : "false", access(tp, F_OK) ? "false" : "true", access(RUN "/persistent", F_OK) ? "false" : "true");
		/* 1.5.9 (15.4): Developer mode, since when it is on and who switched it on, its last command (the log's last line) */
		char *since = dl_cfg("since"), *by = dl_cfg("by"), lp[160]; snprintf(lp, sizeof lp, "%s/log", d);
		sadd(&s, ",\"allowed\":%s,\"developer\":%s,\"since\":%lld,\"by\":", dl_allowed() ? "true" : "false", dl_devmode() ? "true" : "false", pid && since ? atoll(since) : 0LL); sjson(&s, pid && by ? by : "");
		sadd(&s, ",\"change\":%s", pid && dl_cfg_on("change") ? "true" : "false");   /* 1.5.9 (15.7) */
		free(since); free(by);
		{ char *lg = slurp(lp, NULL); char *ll = NULL;
		  if (lg) { trim(lg); ll = strrchr(lg, '\n'); ll = ll ? ll + 1 : lg; }
		  sadd(&s, ",\"lastCommand\":%s", ll && *ll == '{' && ll[strlen(ll) - 1] == '}' ? ll : "null"); free(lg); }
		if (st) { trim(st); sadd(&s, ",\"status\":%s", st[0] == '{' ? st : "null"); }
		if (pend && pid) { trim(pend); sadd(&s, ",\"pending\":%s", pend[0] == '{' ? pend : "null"); }
		sadd(&s, "}"); free(repo); free(u); free(st); free(pend); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "on") && post) {
		if (access(DLBIN, X_OK)) { reply_err(r->fd, 501, "this Rudolf OS has no development link"); return; }
		/* 1.5.9 (15.4): only when allowed on this computer, only for an administrator, with the administrator's password
		   checked here (the body: {"n":ADMIN,"p":PASSWORD,"token":NEW-TOKEN-OR-EMPTY}) */
		if (!dl_allowed()) { reply_err(r->fd, 403, "the development link is not allowed on this computer (Settings › Security: Allow the development link)"); return; }
		char *an = NULL, *ap = NULL, *atok = NULL, why[200] = "";
		if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); atok = dbody_field(r, "token"); }
		int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
		dfree_secret(ap);
		if (adm) { free(an); dfree_secret(atok); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		char *repo = qparam(r->query, "repo"), *h = qparam(r->query, "hours");
		int hours = h ? atoi(h) : 0;
		if (!dl_repo_ok(repo)) { reply_err(r->fd, 400, "write the repository as owner/name (letters, digits, - _ .)"); return; }
		if (hours != 1 && hours != 2 && hours != 4 && hours != 8) { reply_err(r->fd, 400, "for 1, 2, 4 or 8 hours"); return; }
		char *rs = qparam(r->query, "restart"), *as = qparam(r->query, "ask"), *hs = qparam(r->query, "home"), *cs = qparam(r->query, "change");
		int restart = rs && *rs == '1', askf = !as || *as != '0', home = hs && *hs == '1', chg = cs && *cs == '1';
		if (restart && access(RUN "/persistent", F_OK)) { free(an); dfree_secret(atok); reply_err(r->fd, 400, "keeping it on after restarting needs the files kept on this drive (RUDOLFDATA)"); return; }
		mkdir(d, 0700); chmod(d, 0700);
		char tp[160], tn[170]; snprintf(tp, sizeof tp, "%s/token", d); snprintf(tn, sizeof tn, "%s/token.new", d);
		/* a new token, or the one kept when switching on again */
		size_t bl = atok ? strlen(atok) : 0; const char *bt = atok ? atok : "";
		while (bl && isspace((unsigned char)bt[bl - 1])) bl--;
		while (bl && isspace((unsigned char)*bt)) { bt++; bl--; }
		if (bl) {
			if (bl > 255) { free(an); dfree_secret(atok); reply_err(r->fd, 400, "that is not a GitHub token"); return; }
			int f = open(tn, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600); if (f < 0 || write(f, bt, bl) != (ssize_t)bl) { if (f >= 0) close(f); free(an); dfree_secret(atok); reply_err(r->fd, 500, "the token could not be stored"); return; }
			fsync(f); close(f);
		} else if (access(tp, F_OK)) { free(an); dfree_secret(atok); reply_err(r->fd, 400, "paste the token from GitHub"); return; }
		else { char *o = slurp(tp, NULL); write_str(tn, ""); chmod(tn, 0600); write_str(tn, o ? o : ""); free(o); }
		dfree_secret(atok);
		char cmdl[400]; snprintf(cmdl, sizeof cmdl, DLBIN " check '%s' '%s' 2>&1", repo, tn);
		char *o = run_out(cmdl); if (o) trim(o);
		if (!o || strcmp(o, "ok")) { unlink(tn); free(an); reply_err(r->fd, 400, o && *o ? o : "the token could not be checked"); free(o); return; }
		free(o);
		dl_stop(); rename(tn, tp); chmod(tp, 0600);
		dl_set_off(); dl_cfg_set("by", an);   /* since: now */
		dl_cfg_write(repo, (long long)time(NULL) + hours * 3600LL, restart, askf, home, 1);
		dl_cfg_set("change", chg ? "1" : "0");   /* 1.5.9 (15.7): read-only unless ticked */
		dl_start();
		if (!dl_pid()) { free(an); reply_err(r->fd, 500, "the development link did not start"); return; }
		health_add("security", "the development link was switched on by %.80s for %d h (%.100s; Ask first %s; %s%s)", an, hours, repo, askf ? "on" : "off", chg ? "can change this computer" : "read-only", restart ? ", kept on after restarting" : "");
		free(an); reply_ok(r->fd, "on"); return;
	}
	/* 1.5.9 (15.7): "Allow changes to this computer" while the link is on: ticking it needs the link allowed and an
	   administrator's name and password (the body, as devlink/on); unticking needs nothing */
	if (!strcmp(what, "change") && post) {
		char *ons = qparam(r->query, "on"); int want = ons && *ons == '1';
		if (!dl_pid()) { reply_err(r->fd, 409, "the development link is off"); return; }
		if (!want) { if (dl_cfg_on("change")) { dl_cfg_set("change", "0"); health_add("security", "the development link was made read-only"); } reply_ok(r->fd, "read-only"); return; }
		if (!dl_allowed()) { reply_err(r->fd, 403, "the development link is not allowed on this computer (Settings › Security)"); return; }
		char *an = NULL, *ap = NULL, why[200] = "";
		if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
		int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
		dfree_secret(ap);
		if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		dl_cfg_set("change", "1"); health_add("security", "the development link was allowed to change this computer by %.80s", an); free(an);
		reply_ok(r->fd, "can change this computer"); return;
	}
	/* 15.4 (2026-11-14): Allow the development link on this computer: ticking it needs an administrator's name and
	   password (the body, as devlink/on); unticking needs nothing and ends the link at once */
	if (!strcmp(what, "allow") && post) {
		char *ons = qparam(r->query, "on"); int want = ons && *ons == '1'; const char *af = dl_allowf();
		if (!want) {
			int was = dl_pid(); dl_stop(); dl_set_off();
			if (!access(af, F_OK)) { unlink(af); health_add("security", "the development link was disallowed on this computer%s", was ? " (and switched off)" : ""); }
			reply_ok(r->fd, "not allowed"); return;
		}
		char *an = NULL, *ap = NULL, why[200] = "";
		if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
		int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
		dfree_secret(ap);
		if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		if (!getenv("RUDOLFD_DEVLINK_ALLOW_FILE") && strncmp(af, RUN, strlen(RUN))) { mkdir(PERSIST "/etc", 0755); mkdir(PERSIST "/etc/rudolf", 0755); }
		int w = open(af, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (w < 0) { free(an); reply_err(r->fd, 500, "it could not be saved"); return; }
		close(w); chmod(af, 0600);
		health_add("security", "the development link was allowed on this computer by %.80s", an); free(an);
		reply_ok(r->fd, "allowed"); return;
	}
	if (!strcmp(what, "off") && post) { int was = dl_pid(); dl_stop(); dl_set_off(); if (was) health_add("security", "the development link was switched off"); reply_ok(r->fd, "off"); return; }
	if (!strcmp(what, "forget") && post) { char tp[160]; dl_stop(); dl_set_off(); snprintf(tp, sizeof tp, "%s/token", d); unlink(tp); reply_ok(r->fd, "the token is deleted"); return; }
	if (!strcmp(what, "answer") && post) {
		char *id = qparam(r->query, "id"), *a = qparam(r->query, "a");
		char *pend = slurp(DLRUN "/pending.json", NULL); char want[32]; snprintf(want, sizeof want, "\"id\":\"%s\"", id ? id : "");
		if (!id6(id) || !a || (strcmp(a, "allow") && strcmp(a, "refuse")) || !pend || !strstr(pend, want)) { free(pend); reply_err(r->fd, 409, "that command is no longer waiting"); return; }
		free(pend); char ap[160]; snprintf(ap, sizeof ap, DLRUN "/answer.%s", id); write_str(ap, a); reply_ok(r->fd, a); return;
	}
	if (!strcmp(what, "log") && !post) {
		char lp[160]; snprintf(lp, sizeof lp, "%s/log", d); char *l = slurp(lp, NULL); const char *t = l ? l : "";
		/* the last 200 lines */
		int n = 0; const char *q = t + strlen(t); while (q > t && n <= 200) { q--; if (*q == '\n') n++; } if (n > 200) q++;
		str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, q); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return;
	}
	reply_err(r->fd, 404, "unknown request");
}

/* ------------------------------------------------------------- 1.5.0: the system health log and the firewall
 * The health log is a record of what happened, kept on the computer only (docs/plan-1.5.0.md): one JSON line per
 * event, {"t":TIME,"k":KIND,"m":TEXT}, in /persist/var/log/health.log (in /run/rudolf without RUDOLFDATA), at most
 * 512 KB: the older half is dropped when it is full. Written by rudolfd itself (start-up, slot fallback, memory guard,
 * crashes, disk nearly full, heat, firewall blocks per hour), by the desktop (POST /api/health) and by other programs
 * (rudolfd --health KIND TEXT: the session's watchdog, rudolf-remote). Nothing in it is sent anywhere. */
#define HEALTH_MAX (512 * 1024)
static void health_path(char *o, size_t n) { snprintf(o, n, "%s", access(RUN "/persistent", F_OK) ? RUN "/health.log" : PERSIST "/var/log/health.log"); }
static int health_kind_ok(const char *k)
{
	static const char *K[] = { "start", "ready", "fallback", "memory", "crash", "browser", "signin", "disk", "heat", "firewall", "remote", "vault", "update", "account", "bluetooth", "hardware", "library", "security", "tor", "extension", "modem", "boot", "vpn", "network", NULL };   /* (1.6.4: "network", wifi-event's line for each time the Wi-Fi leaves its network; 1.6.0: "boot", the start-up files and the firmware's entries: espcheck's and bootfiles.sh's reports were refused here, so nothing of theirs ever reached System health) */
	for (int i = 0; K[i]; i++) if (k && !strcmp(k, K[i])) return 1;
	return 0;
}
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static void health_add(const char *kind, const char *fmt, ...)
{
	char m[400]; va_list ap; va_start(ap, fmt); vsnprintf(m, sizeof m, fmt, ap); va_end(ap);
	char p[160]; health_path(p, sizeof p);
	if (strncmp(p, RUN, strlen(RUN))) { mkdir(PERSIST "/var", 0755); mkdir(PERSIST "/var/log", 0755); }
	struct stat st;
	if (!stat(p, &st) && st.st_size > HEALTH_MAX) {
		/* keep the newer half, from a line start */
		size_t n; char *all = slurp(p, &n);
		if (all) { char *h = all + n / 2; char *nl = strchr(h, '\n'); if (nl) h = nl + 1;
			char tp[170]; snprintf(tp, sizeof tp, "%s.tmp", p); int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
			if (f >= 0) { if (write(f, h, all + n - h) < 0) {} close(f); rename(tp, p); } free(all); }
	}
	str s = {0}; sadd(&s, "{\"t\":%lld,\"k\":", (long long)time(NULL)); sjson(&s, kind); sadd(&s, ",\"m\":"); sjson(&s, m); sadd(&s, "}\n");
	int f = open(p, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
	if (f >= 0) { if (write(f, s.b, s.n) < 0) {} close(f); }
	free(s.b);
}
/* GET health?n=200: the newest events, newest first; POST health {"k":KIND,"m":TEXT}: an event from the desktop */
static void api_health(struct req *r, int post)
{
	if (post) {
		char k[24] = "", m[400] = ""; const char *b = r->body ? r->body : "";
		const char *kp = strstr(b, "\"k\":\""), *mp = strstr(b, "\"m\":\"");
		if (kp) sscanf(kp + 5, "%23[a-z]", k);
		if (mp) { mp += 5; size_t i = 0; while (*mp && *mp != '"' && i < sizeof m - 1) { if (*mp == '\\' && mp[1]) mp++; m[i++] = (unsigned char)*mp < 32 ? ' ' : *mp; mp++; } m[i] = 0; }
		if (!health_kind_ok(k)) { reply_err(r->fd, 400, "unknown kind of event"); return; }
		health_add(k, "%s", m); reply_ok(r->fd, "noted"); return;
	}
	char *q = qparam(r->query, "n"); int want = q ? atoi(q) : 200; if (want <= 0 || want > 2000) want = 200;
	char p[160]; health_path(p, sizeof p); size_t n = 0; char *all = slurp(p, &n);
	str s = {0}; sadd(&s, "{\"ok\":true,\"now\":%lld,\"uptime\":%ld,", (long long)time(NULL), ({ struct sysinfo si; sysinfo(&si) ? 0L : si.uptime; }));
	/* 1.6.1 (plan Part 12): readyAt, the uptime of the desktop's first heartbeat this start (the start-up's end), for the health
	   log's "the desktop was ready N s" (the page sends that line a few seconds later) */
	{ char *b = slurp(RUN "/bootok", NULL); double ra = b && strchr(b, '.') ? atof(b) : 0; free(b); if (ra > 0) sadd(&s, "\"readyAt\":%.1f,", ra); }
	if (bt_before_kernel >= 0) sadd(&s, "\"beforeKernel\":%.1f,", bt_before_kernel + ({ char *b = slurp(RUN "/startup-times", NULL); char *t = b ? (!strncmp(b, "t0 ", 3) ? b : strstr(b, "\nt0 ")) : NULL; double v = t ? atof(t + (*t == '\n' ? 4 : 3)) : 0; free(b); v; }));   /* (1.6.1: firmware, boot loader and the handover's first stage: power-on to this kernel's clock) */
	sadd(&s, "\"events\":[");
	int k = 0;
	if (all) {
		/* from the end backwards */
		char *e = all + n;
		while (e > all && k < want) {
			char *l = e - 1; if (*l == '\n') l--; while (l > all && *(l - 1) != '\n') l--;
			size_t ln = (e > all && *(e - 1) == '\n' ? e - 1 : e) - l;
			if (ln > 2 && *l == '{') { sadd(&s, "%s%.*s", k ? "," : "", (int)ln, l); k++; }
			e = l;
		}
		free(all);
	}
	sadd(&s, "]}"); reply_json(r->fd, &s);
}
/* 1.6.3 (docs/plan-1.6.3.md Part 3): the entry kept for one of the kernel's crash lines (what follows its "[name]:"),
   with where it was -- crash_where's library and offset -- as crash_list's entries have it. The kernel's own line is
   rotated out after 4 starts, and nothing else kept where it was (rudolf-settings segfaulted at least 8 times). */
static void crash_entry(const char *b)
{
	size_t k = strcspn(b, "["); if (!k || k > 60) return;
	char where[160] = ""; crash_where(b, where, sizeof where);
	health_add("crash", "%.*s stopped (%s%s%s)", (int)k, b, strstr(b, "segfault") ? "segmentation fault" : strstr(b, "general protection") ? "general protection fault" : "trap", where[0] ? " in " : "", where);
}
/* once a minute: new memory-guard events, crashes in the kernel's log, disk nearly full, heat; once an hour: how many
   incoming connections the firewall blocked */
static void health_tick(void)
{
	static time_t last, last_fw, last_disk, last_heat; static long long mg_off = -1, fw_prev = -1; static char ck[300];
	time_t t = time(NULL);
	if (t - last < 60 && t >= last) return;
	last = t;
	/* the memory guard */
	struct stat st;
	if (!stat(RUN "/memguard.events", &st)) {
		if (mg_off < 0) mg_off = st.st_size;
		else if (st.st_size > mg_off) {
			char *e = slurp(RUN "/memguard.events", NULL);
			if (e && (long long)strlen(e) >= mg_off) for (char *l = strtok(e + mg_off, "\n"); l; l = strtok(NULL, "\n")) {
				long long tt, rss; int pid; char app[64] = "";
				int k = sscanf(l, "%lld %d %lld %63[^\n]", &tt, &pid, &rss, app);
				/* 1.5.6: or an app with no window open (rudolf-memguard: "TIME PID RSS NAME") */
				if (k == 4) health_add("memory", "memory ran out: %s, which had no window open and used %lld MB, was closed", app, rss >> 20);
				else if (k == 3) health_add("memory", "memory ran out: a web page using %lld MB was closed", rss >> 20);
			}
			free(e); mg_off = st.st_size;
		}
	} else if (mg_off < 0) mg_off = 0;
	/* crashes (every program: Rudolf OS's own, Linux and Windows programs), each once */
	char *d = root_dmesg(0, KMARK_GREP " | tail -20", "dmesg 2>/dev/null | grep -E ': segfault at |: general protection|traps: ' | tail -20");   /* (1.6.1 Part 11) */
	if (d) {
		char *lines[20]; int nl = 0; for (char *l = strtok(d, "\n"); l && nl < 20; l = strtok(NULL, "\n")) lines[nl++] = l;
		int from = 0;
		if (ck[0]) { for (int i = nl - 1; i >= 0; i--) if (!strcmp(lines[i], ck)) { from = i + 1; break; } }
		else from = nl;   /* the first look after start-up: those happened before rudolfd, not reported twice */
		for (int i = from; i < nl; i++) {
			const char *b = strchr(lines[i], ']'); if (!b) continue; b++; while (*b == ' ') b++; if (!strncmp(b, "traps: ", 7)) b += 7;
			crash_entry(b);
		}
		if (nl) snprintf(ck, sizeof ck, "%s", lines[nl - 1]); else if (!ck[0]) snprintf(ck, sizeof ck, "-");
		free(d);
	}
	/* disk nearly full (RUDOLFDATA): at most once a day */
	struct statvfs v;
	if (!access(RUN "/persistent", F_OK) && !statvfs(PERSIST, &v) && t - last_disk > 86400) {
		unsigned long long fr = (unsigned long long)v.f_bavail * v.f_frsize, all = (unsigned long long)v.f_blocks * v.f_frsize;
		if (all && (fr < 512ULL << 20 || fr * 100 / all < 5)) { health_add("disk", "storage nearly full: %llu MB free of %llu MB", fr >> 20, all >> 20); last_disk = t; }
	}
	/* heat: 90 °C or more on any sensor, at most once an hour */
	if (t - last_heat > 3600) {
		long mx = 0; char tp[96];
		for (int i = 0; i < 32; i++) { snprintf(tp, sizeof tp, "/sys/class/thermal/thermal_zone%d/temp", i); long long v2 = read_ll(tp, -1); if (v2 < 0) { if (i > 8) break; continue; } if (v2 > mx) mx = v2; }
		if (mx >= 90000) { health_add("heat", "the processor reached %ld °C", mx / 1000); last_heat = t; }
	}
	/* the firewall, once an hour */
	if (t - last_fw >= 3600 || t < last_fw) {
		const char *av[] = { "network", "firewall", "status", NULL }; char *o = root_net_try(av, 0);   /* (1.6.1 Part 11) */
		if (!o) o = run_out("/usr/lib/rudolf/firewall status 2>/dev/null");
		if (o && !strncmp(o, "on ", 3)) { long long c = atoll(o + 3); if (fw_prev >= 0 && c > fw_prev) health_add("firewall", "%lld incoming connection%s blocked in the last hour", c - fw_prev, c - fw_prev == 1 ? "" : "s"); fw_prev = c; }
		free(o); last_fw = t;
	}
}
/* at start-up: which slot started, and a fallback from an update that did not start (initramfs/init: state failed=) */
static void health_boot(void)
{
	char *sl = slurp("/etc/rudolf/slot", NULL), *ver = slurp("/usr/share/rudolf/VERSION", NULL); if (sl) trim(sl); if (ver) trim(ver);
	health_add("start", "Rudolf OS %s started (%s)", ver ? ver : "?", sl && strcmp(sl, "disc") ? sl : "from the disc");
	char *stt = slurp(PERSIST "/os/system/state", NULL);
	if (stt) {
		char *f = strstr(stt, "failed="); char fv[32] = ""; if (f) sscanf(f + 7, "%31[A-Za-z0-9]", fv);
		char *seen = slurp(PERSIST "/var/log/health.fallback", NULL); if (seen) trim(seen);
		if (fv[0] && (!seen || strcmp(seen, fv))) { health_add("fallback", "the update in slot %s did not start, so the computer went back to the previous system", fv); char b[40]; snprintf(b, sizeof b, "%s\n", fv); write_str(PERSIST "/var/log/health.fallback", b); }
		free(seen); free(stt);
	}
	/* 1.6.3 (docs/plan-1.6.3.md Part 13, item 6): this computer's handovers to an installed system never arrived (the
	   start-up counts them, initramfs/init), so it starts without them: said at each start, with what to do */
	char *nh = slurp(PERSIST "/os/system/no-handover", NULL);
	if (nh) { trim(nh); health_add("start", "the last starts' handovers to the installed system never arrived (%.120s), so this computer now starts without them, and an installed update waits until the drive's start-up files are its own: Settings > Update and recovery > Put back the official start-up files, then restart", nh); free(nh); }
	free(sl); free(ver);
}
/* ------------------------------------------------------------- 1.5.9 (docs/plan-1.5.9.md 16.1): Tor, for Oracle's Tor windows
 * Started only while a Tor window is open (the page asks: POST tor/start), as the user "tor", listening on 127.0.0.1:9050 only
 * (SOCKS5, for the Tor window's Chromium), no relay, everything it keeps in RUN/tor (memory: a fresh Tor each time, removed when
 * it stops). Each open Tor window asks again every 20 s (tor/start); with no window asking for 90 s (a window that went
 * without saying so) Tor stops. POST tor/stop: the last Tor window closed, so it stops a minute later unless a window asks again (now=1: at once).
 * GET tor/status: {state: off|starting|on|failed, pct (Tor's bootstrap percentage), line (its log's last line), secs (since it
 * started)}. The health log says when it started, was ready, stopped or failed. TOR_BIN and TOR_USER change the program and
 * the user (the host tests). */
#ifndef TOR_BIN
#define TOR_BIN "/usr/bin/tor"
#endif
#ifndef TOR_USER
#define TOR_USER "tor"
#endif
#define TOR_DIR RUN "/tor"
static int tor_alive(pid_t p)
{
	if (p <= 1 || kill(p, 0)) return 0;
	char f[64], c[32] = ""; snprintf(f, sizeof f, "/proc/%d/stat", (int)p); char *k = slurp(f, NULL);
	/* (its name, and not a zombie) */
	if (k) { char *a = strchr(k, '('), *e = strrchr(k, ')'); if (a && e && e > a && e - a < 30) { snprintf(c, sizeof c, "%.*s", (int)(e - a - 1), a + 1); if (e[1] == ' ' && e[2] == 'Z') c[0] = 0; } free(k); }
	return !strcmp(c, "tor");
}
static pid_t tor_pid(void)
{
	char *s = slurp(RUN "/tor.pid", NULL); pid_t p = s ? (pid_t)atoi(s) : 0; free(s);
	return tor_alive(p) ? p : 0;
}
/* the log's last line, and the last "Bootstrapped N%" (-1: none yet) */
static int tor_log(char *last, size_t n)
{
	size_t len = 0; char *l = slurp(TOR_DIR "/log", &len); int pct = -1; if (last && n) last[0] = 0;
	for (char *p = l; p && *p; ) { char *e = strchr(p, '\n'); if (e) *e = 0;
		char *b = strstr(p, "Bootstrapped "); if (b) pct = atoi(b + 13);
		if (*p && last) { char *m = strstr(p, "] "); snprintf(last, n, "%s", m ? m + 2 : p); }
		p = e ? e + 1 : NULL; }
	if (last) for (char *c = last; *c; c++) if ((unsigned char)*c < 32) *c = ' ';
	free(l); return pct;
}
static void tor_kill(const char *why)
{
	pid_t p = tor_pid(); unlink(RUN "/tor.pid");   /* (first: rudolfd's loop takes a Tor gone with its file there for one that failed) */
	if (p) { kill(p, SIGTERM); for (int i = 0; i < 30 && tor_alive(p); i++) usleep(100000); if (tor_alive(p)) kill(p, SIGKILL); for (int i = 0; i < 10 && tor_alive(p); i++) usleep(100000); }
	unlink(RUN "/tor.stopat"); unlink(RUN "/tor.t0"); unlink(RUN "/tor.ready"); unlink(RUN "/tor.seen");
	run("rm -rf " TOR_DIR);   /* (nothing kept) */
	if (p && why) health_add("tor", "Tor stopped (%s)", why);
}
static int tor_start(void)
{
	char b[32]; snprintf(b, sizeof b, "%lld\n", (long long)time(NULL)); write_str(RUN "/tor.seen", b);   /* (a Tor window is there) */
	if (tor_pid()) { unlink(RUN "/tor.stopat"); return 0; }
	tor_kill(NULL); unlink(RUN "/tor.failed");
	struct passwd *pw = getpwnam(TOR_USER); if (!pw) { write_str(RUN "/tor.failed", "there is no user " TOR_USER " on this system\n"); return -1; }
	if (access(TOR_BIN, X_OK)) { write_str(RUN "/tor.failed", "Tor is not on this system\n"); return -1; }
	if (mkdir(TOR_DIR, 0700) || chown(TOR_DIR, pw->pw_uid, pw->pw_gid)) { write_str(RUN "/tor.failed", "its folder could not be made\n"); return -1; }
	int fd[2]; if (pipe2(fd, O_CLOEXEC)) return -1;
	pid_t c = fork();
	if (c < 0) { close(fd[0]); close(fd[1]); return -1; }
	if (c == 0) {   /* (twice: Tor is nobody's child but init's, and outlives this request) */
		close(fd[0]); setsid(); pid_t g = fork();
		if (g != 0) { if (write(fd[1], &g, sizeof g) < 0) {} _exit(0); }
		int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); }
		for (int i = 3; i < 1024; i++) if (i != fd[1]) close(i);
		execl(TOR_BIN, "tor", "--ignore-missing-torrc", "-f", TOR_DIR "/torrc", "--defaults-torrc", TOR_DIR "/torrc-defaults",
			"--SocksPort", "127.0.0.1:9050", "--DataDirectory", TOR_DIR, "--Log", "notice file " TOR_DIR "/log", "--User", TOR_USER,
			"--ClientOnly", "1", "--AvoidDiskWrites", "1", "--RunAsDaemon", "0", (char *)NULL);
		_exit(127);
	}
	close(fd[1]); pid_t g = 0; ssize_t n = read(fd[0], &g, sizeof g); char x; while (read(fd[0], &x, 1) > 0) {}   /* (until Tor is Tor: the pipe closes as it starts) */
	close(fd[0]); waitpid(c, NULL, 0);
	if (n != sizeof g || g <= 0) return -1;
	snprintf(b, sizeof b, "%d\n", (int)g); write_str(RUN "/tor.pid", b);
	snprintf(b, sizeof b, "%lld\n", (long long)time(NULL)); write_str(RUN "/tor.t0", b);
	health_add("tor", "Tor started (for a Tor window in Oracle)");
	return 0;
}
static void api_tor(struct req *r, const char *what, int post)
{
	if (!strcmp(what, "start") || !strcmp(what, "stop")) {
		if (!post) { reply_err(r->fd, 405, "use POST"); return; }
		if (!strcmp(what, "start")) { if (tor_start()) { char *f = slurp(RUN "/tor.failed", NULL); if (f) trim(f); reply_err(r->fd, 500, f && *f ? f : "Tor did not start"); free(f); return; } }
		else { const char *now = qparam(r->query, "now");
			if (now && !strcmp(now, "1")) tor_kill("asked");
			else if (tor_pid()) { char b[32]; snprintf(b, sizeof b, "%lld\n", (long long)time(NULL) + 60); write_str(RUN "/tor.stopat", b); } }
	} else if (strcmp(what, "status")) { reply_err(r->fd, 404, "unknown Tor action"); return; }
	char line[300]; int pct = tor_log(line, sizeof line); pid_t p = tor_pid();
	char *t0 = slurp(RUN "/tor.t0", NULL); long long secs = t0 ? (long long)time(NULL) - atoll(t0) : 0; free(t0);
	char *fl = p ? NULL : slurp(RUN "/tor.failed", NULL); if (fl) trim(fl);
	str s = {0}; sadd(&s, "{\"ok\":true,\"state\":\"%s\",\"pct\":%d,\"secs\":%lld,\"stopping\":%s,\"line\":", p ? (pct >= 100 ? "on" : "starting") : fl ? "failed" : "off",
		pct < 0 ? 0 : pct, p ? secs : 0, p && !access(RUN "/tor.stopat", F_OK) ? "true" : "false");
	sjson(&s, fl ? fl : line); sadd(&s, ",\"socks\":\"127.0.0.1:9050\"}"); free(fl); reply_json(r->fd, &s);
}
/* (in rudolfd's own loop, each second: the stop a minute after the last window, "ready" once, and a Tor that ended by itself) */
static void tor_tick(void)
{
	if (access(RUN "/tor.pid", F_OK)) return;
	pid_t p = tor_pid();
	if (!p) { char last[300]; tor_log(last, sizeof last); write_str(RUN "/tor.failed", last[0] ? last : "Tor ended");
		health_add("tor", "Tor failed: %s", last[0] ? last : "it ended"); unlink(RUN "/tor.pid"); unlink(RUN "/tor.stopat"); unlink(RUN "/tor.t0"); unlink(RUN "/tor.ready"); run("rm -rf " TOR_DIR); return; }
	char *sa = slurp(RUN "/tor.stopat", NULL); long long at = sa ? atoll(sa) : 0; free(sa);
	if (at && time(NULL) >= at) { tor_kill("a minute after the last Tor window closed"); return; }
	char *se = slurp(RUN "/tor.seen", NULL); long long seen = se ? atoll(se) : 0; free(se);
	if (!at && seen && time(NULL) - seen > 90) { tor_kill("no Tor window asked for it in 90 s"); return; }
	if (access(RUN "/tor.ready", F_OK) && tor_log(NULL, 0) >= 100) { write_str(RUN "/tor.ready", "1\n"); health_add("tor", "Tor is ready (connected to the Tor network)"); }
}
/* GET firewall: {on, blocked}; POST firewall?on=1|0 (the desktop asks for an administrator's password first) */
static void api_firewall(struct req *r, int post)
{
	if (post) {
		char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "1") && strcmp(on, "0"))) { reply_err(r->fd, 400, "on=1 or on=0"); return; }
		int fst = -2;
		if (root_have("network")) {   /* (1.6.1 Part 11: its errors into RUN/firewall.err as before) */
			const char *av[] = { "network", "firewall", *on == '1' ? "on" : "off", NULL }; int ef = open(RUN "/firewall.err", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
			char *o = root_net_out(av, NULL, 0, ef >= 0 ? ef : 0, &fst); free(o); if (ef >= 0) close(ef);
		}
		if (fst == -2) fst = run(*on == '1' ? "/usr/lib/rudolf/firewall on >/dev/null 2>" RUN "/firewall.err" : "/usr/lib/rudolf/firewall off >/dev/null 2>" RUN "/firewall.err");
		if (fst) {
			char *e = slurp(RUN "/firewall.err", NULL); if (e) trim(e); reply_err(r->fd, 500, e && *e ? e : "the firewall could not be changed"); free(e); return; }
		health_add("firewall", "the firewall was turned %s", *on == '1' ? "on" : "off");
	}
	const char *av[] = { "network", "firewall", "status", NULL }; char *o = root_net_try(av, 0);   /* (1.6.1 Part 11) */
	if (!o) o = run_out("/usr/lib/rudolf/firewall status 2>/dev/null");
	str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"blocked\":%lld,\"remote\":%s}", o && !strncmp(o, "on", 2) ? "true" : "false", o && !strncmp(o, "on ", 3) ? atoll(o + 3) : 0LL, access(RUN "/firewall-remote", F_OK) ? "false" : "true");
	free(o); reply_json(r->fd, &s);
}
/* ------------------------------------------------------------- 1.5.0: data encryption (docs/plan-1.5.0.md, part 4)
 * /persist/vault is a folder encrypted by the kernel (fscrypt v2 policy on ext4: AES-256-XTS contents, AES-256-CTS
 * names). Debian, Flatpak apps and Downloads move into it (vault-move). The 64-byte data key never touches the disk:
 * the desktop keeps it wrapped for every account (with a key made from that account's password) and for the
 * recovery key, in /persist/etc/vault.json, which rudolfd stores as it is given. At sign-in the desktop unwraps it and
 * hands it over (POST vault/unlock); rudolfd adds it to the file system (FS_IOC_ADD_ENCRYPTION_KEY), checks that its
 * identifier is the vault's (/persist/etc/vault.id), and the folder opens until the computer is turned off.
 * The first unlock after setup makes the folder and starts the move. A drive formatted before 1.5.0 has no "encrypt"
 * feature: setup adds it (tune2fs -O encrypt, on the mounted drive). */
#include <linux/fscrypt.h>
#define VAULT_DIR PERSIST "/vault"
#define VAULT_J   PERSIST "/etc/vault.json"
#define VAULT_ID  PERSIST "/etc/vault.id"
static int vault_set(void) { return !access(VAULT_J, F_OK); }
static int vault_open(void) { return !access(RUN "/vault-unlocked", F_OK); }
static int vault_locked(void) { return !access(VAULT_ID, F_OK) && !vault_open(); }
static void vault_dev(char *o, size_t n) { char *d = slurp("/etc/rudolf/persist", NULL); if (d) trim(d); snprintf(o, n, "%s", d && !strncmp(d, "/dev/", 5) ? d : ""); free(d); }
static int vault_feature(void)
{
	if (root_home_fwd()) return root_vault_feature();   /* (1.6.1 Part 11: rudolfd-roothome.inc) */
	char dev[64]; vault_dev(dev, sizeof dev); if (!dev[0] || strchr(dev, '\'')) return 0;
	char c[160]; snprintf(c, sizeof c, "tune2fs -l '%s' 2>/dev/null | grep -i '^Filesystem features'", dev);
	char *o = run_out(c); int on = o && strstr(o, " encrypt"); free(o); return on;
}
static int hexval(int c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
static int vault_key_spec_remove(const unsigned char *id)
{
	int fd = open(PERSIST, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (fd < 0) return -1;
	struct fscrypt_remove_key_arg a; memset(&a, 0, sizeof a); a.key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; memcpy(a.key_spec.u.identifier, id, FSCRYPT_KEY_IDENTIFIER_SIZE);
	int r = ioctl(fd, FS_IOC_REMOVE_ENCRYPTION_KEY, &a); close(fd); return r;
}
/* GET vault: the state, and what the desktop stored (the wrapped keys) */
static void api_vault_get(struct req *r)
{
	const char *st = live ? "unavailable" : !vault_set() ? "off" : !access(RUN "/vault-restart", F_OK) ? "restart" : access(VAULT_ID, F_OK) ? "ready" : vault_open() ? (!access(PERSIST "/etc/vault.moving", F_OK) ? "moving" : "on") : "locked";
	str s = {0}; sadd(&s, "{\"ok\":true,\"state\":\"%s\",\"feature\":%s,\"moved\":{", st, live ? "false" : vault_feature() ? "true" : "false");
	const char *M[][2] = { {"debian", PERSIST "/debian"}, {"flatpak", PERSIST "/flatpak"}, {"downloads", PERSIST "/home/rudolf/Downloads"} };
	for (int i = 0; i < 3; i++) { struct stat lst; sadd(&s, "%s\"%s\":%s", i ? "," : "", M[i][0], !lstat(M[i][1], &lst) && S_ISLNK(lst.st_mode) ? "true" : "false"); }
	sadd(&s, "},\"data\":");
	char *j = vault_set() ? slurp(VAULT_J, NULL) : NULL;
	if (j && *j == '{') sadd(&s, "%s", j); else sadd(&s, "null");
	free(j); sadd(&s, "}"); reply_json(r->fd, &s);
}
static int vault_json_ok(const char *b, size_t n) { if (!b || n < 2 || n > 256 * 1024 || b[0] != '{' || b[n - 1] != '}') return 0; for (size_t i = 0; i < n; i++) if ((unsigned char)b[i] < 32 && b[i] != '\n') return 0; return 1; }
/* the data key (64 bytes) added to the kernel: the encrypted folder opened (made at the first unlock); 0, or an HTTP status and
   why in m. (1.6.0: also from the native desktop's sign-in, rudolfd-desktop.inc, which has the password the page's
   vault50.js unwraps it with) */
static int vault_add_key(const unsigned char *key, char *m, size_t mn)
{
	if (root_home_fwd()) return root_vault_unlock(key, m, mn);   /* (1.6.1 Part 11) */
	if (!vault_set()) { snprintf(m, mn, "encryption is not set up"); return 409; }
	if (!access(RUN "/vault-restart", F_OK)) { snprintf(m, mn, "restart the computer first: the drive was prepared for encryption"); return 409; }
	int fd = open(PERSIST, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
	struct fscrypt_add_key_arg *a = calloc(1, sizeof *a + 64);
	if (fd < 0 || !a) { if (fd >= 0) close(fd); free(a); snprintf(m, mn, "the drive could not be opened"); return 500; }
	a->key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; a->raw_size = 64; memcpy(a->raw, key, 64);
	int rc = ioctl(fd, FS_IOC_ADD_ENCRYPTION_KEY, a); int er = errno;
	unsigned char id[FSCRYPT_KEY_IDENTIFIER_SIZE]; memcpy(id, a->key_spec.u.identifier, sizeof id);
	explicit_bzero(a, sizeof *a + 64); free(a); close(fd);
	if (rc) { snprintf(m, mn, "the key could not be added (%s)", er == ENOTTY || er == EOPNOTSUPP ? "this kernel or drive does not support encryption" : strerror(er)); return 500; }
	char hex[2 * sizeof id + 2]; for (size_t i = 0; i < sizeof id; i++) sprintf(hex + 2 * i, "%02x", id[i]); strcat(hex, "\n");
	char *have = slurp(VAULT_ID, NULL);
	if (have) {
		int same = !strncmp(have, hex, 32); free(have);
		if (!same) { vault_key_spec_remove(id); health_add("vault", "unlocking failed: the key did not match"); snprintf(m, mn, "that key does not open the encrypted folder"); return 403; }
	} else {
		/* the first unlock: make the folder with this key's policy */
		if (mkdir(VAULT_DIR, 0755) && errno != EEXIST) { snprintf(m, mn, "the encrypted folder could not be made"); return 500; }
		int vd = open(VAULT_DIR, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
		struct fscrypt_policy_v2 p; memset(&p, 0, sizeof p);
		p.version = FSCRYPT_POLICY_V2; p.contents_encryption_mode = FSCRYPT_MODE_AES_256_XTS; p.filenames_encryption_mode = FSCRYPT_MODE_AES_256_CTS; p.flags = FSCRYPT_POLICY_FLAGS_PAD_32;
		memcpy(p.master_key_identifier, id, sizeof id);
		int pr = vd < 0 ? -1 : ioctl(vd, FS_IOC_SET_ENCRYPTION_POLICY, &p); int pe = errno; if (vd >= 0) close(vd);
		if (pr) { vault_key_spec_remove(id); snprintf(m, mn, "the encrypted folder could not be made (%s)", pe == EOPNOTSUPP ? "the drive is not prepared for encryption: restart and try again" : pe == ENOTEMPTY ? "/persist/vault is not empty" : strerror(pe)); return 500; }
		write_str(VAULT_ID, hex); write_str(PERSIST "/etc/vault.moving", "");
	}
	write_str(RUN "/vault-unlocked", "1\n");
	/* Downloads in the encrypted folder: the folders the session could not make while it was locked (1.5.1) */
	/* 1.5.6: the downloads store's bind, which could not be made while the folder was locked; with an account
	   signed in, its binds again so that Downloads joins them */
	dl_home_boot();
	{ struct stat lst; if (!lstat(PERSIST "/flatpak", &lst) && S_ISLNK(lst.st_mode)) run("mountpoint -q /var/lib/flatpak || mount --bind " VAULT_DIR "/flatpak /var/lib/flatpak"); }
	health_add("vault", "the encrypted folder was unlocked");
	if (!access(PERSIST "/etc/vault.moving", F_OK) && !job_running()) start_job("vault", "/usr/lib/rudolf/vault-move");
	return 0;
}
static void api_vault(struct req *r, const char *what, int post)
{
	if (!post) { api_vault_get(r); return; }
	if (live) { reply_err(r->fd, 409, "encryption needs Rudolf OS installed or a drive that keeps files (RUDOLFDATA)"); return; }
	/* setup: store the wrapped keys; add the ext4 "encrypt" feature when the drive lacks it (a restart is needed then) */
	if (!strcmp(what, "setup")) {
		if (vault_set()) { reply_err(r->fd, 409, "encryption is already set up"); return; }
		if (!vault_json_ok(r->body, r->blen)) { reply_err(r->fd, 400, "bad key data"); return; }
		mkdir(PERSIST "/etc", 0755);
		if (!vault_feature()) {
			char dev[64], c[200]; vault_dev(dev, sizeof dev);
			if (!dev[0] || strchr(dev, '\'')) { reply_err(r->fd, 409, "the drive that keeps your files was not found"); return; }
			snprintf(c, sizeof c, "tune2fs -O encrypt '%s' >" RUN "/vault.err 2>&1", dev);
			if (root_home_fwd() ? root_vault_prepare() : run(c)) { char *e = slurp(RUN "/vault.err", NULL); if (e) trim(e); reply_err(r->fd, 500, e && *e ? e : "the drive could not be prepared for encryption"); free(e); return; }
			/* (tune2fs writes the superblock through the same block cache the kernel uses, so the feature is on at once;
			   if the kernel still refuses the folder, unlock says to restart) */
		}
		char tp[] = PERSIST "/etc/vault.json.tmp"; int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); reply_err(r->fd, 500, "the key data could not be stored"); return; }
		fsync(f); close(f); rename(tp, VAULT_J);
		health_add("vault", "encryption was set up");
		api_vault_get(r); return;
	}
	/* store: the desktop's new wrapped keys (an account added, a password changed) */
	if (!strcmp(what, "store")) {
		if (!vault_set()) { reply_err(r->fd, 409, "encryption is not set up"); return; }
		if (!vault_json_ok(r->body, r->blen)) { reply_err(r->fd, 400, "bad key data"); return; }
		char tp[] = PERSIST "/etc/vault.json.tmp"; int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); reply_err(r->fd, 500, "the key data could not be stored"); return; }
		fsync(f); close(f); rename(tp, VAULT_J); reply_ok(r->fd, "stored"); return;
	}
	/* unlock: the data key, 128 hex digits */
	if (!strcmp(what, "unlock")) {
		unsigned char key[64]; const char *h = r->body ? r->body : "";
		if (r->blen < 128) { reply_err(r->fd, 400, "bad key"); return; }
		for (int i = 0; i < 64; i++) { int a = hexval(h[2 * i]), b = hexval(h[2 * i + 1]); if (a < 0 || b < 0) { explicit_bzero(key, sizeof key); reply_err(r->fd, 400, "bad key"); return; } key[i] = a << 4 | b; }
		explicit_bzero(r->body, r->blen);
		char m[200]; int code = vault_add_key(key, m, sizeof m); explicit_bzero(key, sizeof key);
		if (code) { reply_err(r->fd, code, m); return; }
		api_vault_get(r); return;
	}
	/* move: run the move again (after making room) */
	if (!strcmp(what, "move")) {
		if (!vault_open()) { reply_err(r->fd, 409, "the encrypted folder is locked"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another job is running"); return; }
		write_str(PERSIST "/etc/vault.moving", ""); if (root_home_fwd()) root_vault_move(); else start_job("vault", "/usr/lib/rudolf/vault-move"); reply_ok(r->fd, "moving"); return;
	}
	reply_err(r->fd, 404, "unknown vault request");
}
#include <sys/mount.h>
static int au_session_start(const char *id);   /* rudolfd-users.inc (1.5.9, plan 15.3) */
static void au_session_stop(const char *id);
static unsigned au_uid(const char *id);
static void fp_signed_in(const char *acct);   /* rudolfd-fprint.inc (1.6.3 Part 2) */
static void fp_signed_out(const char *acct);
static void fp_acct_gone(const char *acct);
static int fp_admin_pass(const char *a, const char *pw);   /* (step 3: an administrator's finger) */
static void fp_password_used(const char *acct);
static void fp_native_unlock(struct req *r, const char *lp);
#include "rudolfd-webkey.inc"    /* 1.6.1: the website data's key in the TPM (plan-1.6.1 Part 20) */
#include "rudolfd-home.inc"
#include "rudolfd-desktop.inc"   /* 1.5.9: the native desktop's API (plan Part 12) */
#include "rudolfd-fido.inc"      /* 1.6.1: security keys that unlock the files (plan-1.6.1 Part 18) */
#include "rudolfd-fprint.inc"    /* 1.6.3: fingerprint readers (plan-1.6.3 Part 2) */
#include "rudolfd-rekey.inc"     /* 1.6.4: a new file key for the signed-in account (plan-1.6.4 Part 8, item 2) */
#include "rudolfd-fresh.inc"     /* 1.6.4: a fresh confirmation for the requests that reach the system (plan-1.6.4 Part 12) */
#include "rudolfd-netadapt.inc"   /* 1.6.5: a USB network adapter waits for an answer (plan-1.6.5 Part 22) */
#include "rudolfd-usbhold.inc"   /* 1.6.4: USB devices held while locked, a new keyboard asked about (plan-1.6.4 Part 13) */
#include "rudolfd-pads.inc"      /* 1.6.4: game controllers: the list, their player lights (plan-1.6.4 Part 28, item 1d) */
#include "rudolfd-fw.inc"        /* 1.6.3: device firmware, seen and not touched (plan-1.6.3 Part 32) */
#include "rudolfd-fwguard.inc"   /* 1.6.4: firmware updates kept from breaking Recovery (plan-1.6.4 Part 13, item 3) */
#include "rudolfd-peer.inc"      /* 1.5.9: only the desktop gets the page and the API (plan Part 15.1) */
#include "rudolfd-users.inc"     /* 1.5.9: each account is its own Linux user (plan Part 15.3) */
#include "rudolfd-mobile.inc"    /* 1.6.0: cellular modems (plan Parts 1 to 6) */
#include "rudolfd-smartcard.inc"   /* 1.6.0: smart cards and the DoD Common Access Card (plan Part 20) */
#include "rudolfd-drop.inc"      /* 1.6.1: files dropped from outside onto the native desktop (plan-1.6.1 Part 13) */
#include "rudolfd-know.inc"      /* 1.6.0: Blitzen knows the system (plan Part 18) */
#include "rudolfd-rappnet.inc"   /* 1.6.3: .RAPP apps and the internet, asked once per app (plan-1.6.3 Part 20, item 6) */
#include "rudolfd-saved.inc"     /* 1.6.3: web pages saved to C:, their scripts run sandboxed (plan-1.6.3 Part 20, item 7) */
#include "rudolfd-guard.inc"     /* 1.6.1: Blitzen hardened against giving away secrets (plan-1.6.1 Part 26) */
#include "rudolfd-dev.inc"       /* 1.6.0: Blitzen as a developer's agent (plan Part 19) */
#include "rudolfd-webpw.inc"     /* 1.6.3: Oracle's own password manager, its passwords in the account's keyring (plan-1.6.3 Part 7) */
#include "rudolfd-webmount.inc"  /* 1.6.3: an account's websites in its encrypted folder in the page's own tabs (plan-1.6.3 Part 5) */
#include "rudolfd-extwin.inc"    /* 1.6.3: the Chromium window opened from Oracle, where extensions run (plan-1.6.3 Part 7, step 3) */
#include "rudolfd-game.inc"      /* 1.6.1: game mode (plan-1.6.1 Part 19) */
#include "rudolfd-wshold.inc"    /* 1.6.3: a suspended workspace's programs held (plan-1.6.3 Part 29, item 5) */
#include "rudolfd-lxprog.inc"    /* 1.6.2: Linux apps' progress on their taskbar buttons (plan-1.6.2 Part 25b) */
#include "rudolfd-gpu.inc"       /* 1.6.1: Settings › Display › Graphics driver (plan-1.6.1 Part 19) */
#include "rudolfd-csp.inc"       /* 1.6.3: the desktop page's Content-Security-Policy reports (plan-1.6.3 Part 20) */
#include "rudolfd-ttplace.inc"   /* 1.6.4: one place the page's HTML check refused, approved by an administrator (plan-1.6.4 Part 1, item 5) */
#include "rudolfd-duel.inc"      /* 1.6.2: the LAN game relay for two-player Library games (plan-1.6.2 Part 30) */
#include "rudolfd-vpn.inc"       /* 1.6.2: a VPN for the whole computer (plan-1.6.2 Part 33) */
#include "rudolfd-scan.inc"      /* 1.6.2: scanning, the Scan app's requests (plan-1.6.2 Part 34) */
#include "rudolfd-confine.inc"   /* 1.6.1: rudolfd confined (plan-1.6.1 Part 20) */
#include "rudolfd-bring.inc"     /* 1.6.2: Bring your files, the installer's step (plan-1.6.2 Part 27) */
#include "rudolfd-shares.inc"    /* 1.6.2: network shares in File Explorer (plan-1.6.2 Part 35) */
#include "rudolfd-smb.inc"       /* 1.6.4: sharing a folder with other computers (plan-1.6.4 Part 23) */
#include "rudolfd-fsuser.inc"    /* 1.6.4: File Explorer's requests as the account's own Linux user (plan-1.6.4 Part 20, item 2) */
#include "rudolfd-trash.inc"     /* 1.6.4: a Trash for the home and every drive (plan-1.6.4 Part 20, item 5) */
#include "rudolfd-fswatch.inc"   /* 1.6.4: the folders open in File Explorer watched (plan-1.6.4 Part 20, item 4) */
#include "rudolfd-fsperm.inc"    /* 1.6.4: a file's permissions seen and changed (plan-1.6.4 Part 20, item 3) */
#include "rudolfd-phone.inc"     /* 1.6.4: phones and cameras by USB (plan-1.6.4 Part 20, item 6) */
static int bt_mac_ok(const char *m);   /* (api_bt's, below) */
#include "rudolfd-btfiles.inc"   /* 1.6.4: files by Bluetooth, sent and received (plan-1.6.4 Part 20, item 7) */
#include "rudolfd-cloud.inc"     /* 1.6.4: cloud storage, WebDAV and Nextcloud (plan-1.6.4 Part 20, item 8) */
#include "rudolfd-oauth.inc"     /* 1.6.5: the shared sign-in to Google, Microsoft and Dropbox (plan-1.6.5 Part 14, item 1b) */
#include "rudolfd-mail.inc"      /* 1.6.5: Dasher's mail accounts (plan-1.6.5 Part 12); off: MAIL_OFFER */
#include "rudolfd-games.inc"     /* 1.6.4: Emu's game library in the account's own home (plan-1.6.4 Part 20, item 1) */
#include "rudolfd-wineold.inc"   /* 1.6.2: the Windows programs from before 1.5.9, brought into the account (plan-1.6.2 Part 40) */
#include "rudolfd-format.inc"    /* 1.6.3: Format a USB stick (plan-1.6.3 Part 16) */
#include "rudolfd-netportal.inc"   /* 1.6.3: networks that ask you to sign in first (plan-1.6.3 Part 24) */
#include "rudolfd-discs.inc"     /* 1.6.4: DVD and CD drives and their discs (plan-1.6.4 Part 18, item 1) */
/* 1.5.6: the downloads store at RUN/dl at start, then the account's binds again if rudolfd restarted during a session */
static void dl_home_boot(void)
{
	char *cur = slurp(HOME_SESSION, NULL);
	if (cur) { trim(cur); char err[200]; if (*cur && home_name_ok(cur, strlen(cur))) home_bind(cur, err, sizeof err); else dl_store_bind(); free(cur); }
	else dl_store_bind();
	fsu_drive_owner_sync();   /* (1.6.4 Part 20: the drives mounted for whoever is signed in) */
}
/* ------------------------------------------------------------- 1.5.0: remote access (rudolf-remote, port 8443)
 * On/off (the desktop asks for an administrator's password first; /persist/etc/remote-on keeps it on after a restart),
 * a new pairing code each time it is turned on, the firewall's port only while it is on, the approval prompt and the
 * session marker for the desktop, and the accounts that may sign in (/persist/etc/remote-accounts, written by the
 * desktop: name, PBKDF2 hash, role, unattended). Turned off, every browser that was paired is forgotten. */
#include <ifaddrs.h>
#define RREM RUN "/remote"
static int remote_pid(void) { char *p = slurp(RREM "/pid", NULL); int v = p ? atoi(p) : 0; free(p); return v > 0 && !kill(v, 0) ? v : 0; }
static void remote_start(void)
{
	mkdir(RREM, 0755);
	unsigned char rb[4]; int rf = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (rf < 0 || read(rf, rb, 4) != 4) memset(rb, 7, 4); if (rf >= 0) close(rf);
	char code[16]; /* (1.5.1: unsigned before the remainder; with a signed int, a first byte of 128 or more gave a negative number,
	   printed as 10 digits that no viewer would accept) */
	snprintf(code, sizeof code, "%06u\n", ((unsigned)rb[0] << 24 | (unsigned)rb[1] << 16 | (unsigned)rb[2] << 8 | (unsigned)rb[3]) % 1000000u); write_str(RREM "/code", code);
	write_str(RREM "/on", "1\n");
	{ const char *av[] = { "network", "firewall", "remote", "on", NULL }; if ((root_have("network") ? root_net(av, 1) : -2) == -2) run("/usr/lib/rudolf/firewall remote on >/dev/null 2>&1"); }   /* (1.6.1 Part 11) */
	/* (1.5.1: one loop only. rudolf-remote writes its pid once it listens, which takes a few seconds on a slow
	   computer; the desktop's status checks in the meantime started a second loop, whose rudolf-remote then failed
	   "Address already in use" every 2 s for as long as remote access stayed on) */
	if (!remote_pid() && run("pgrep -f '[w]hile \\[ -e " RREM "/on' >/dev/null 2>&1") != 0)
		run("setsid sh -c 'while [ -e " RREM "/on ]; do rudolf-remote; sleep 2; done' </dev/null >" RUN "/remote.log 2>&1 &");
}
static void remote_stop(void)
{
	unlink(RREM "/on"); int p = remote_pid(); if (p) kill(p, SIGTERM);
	run("pkill -f '[r]udolf-remote' >/dev/null 2>&1; rm -rf " RREM "/sess " RREM "/pending " RREM "/session");
	unlink(RREM "/code"); unlink(PERSIST "/etc/remote-devices");
	{ const char *av[] = { "network", "firewall", "remote", "off", NULL }; if ((root_have("network") ? root_net(av, 1) : -2) == -2) run("/usr/lib/rudolf/firewall remote off >/dev/null 2>&1"); }   /* (1.6.1 Part 11) */
}
static void remote_boot(void) { if (!access(PERSIST "/etc/remote-on", F_OK) && !live) remote_start(); }
static void api_remote(struct req *r, const char *what, int post)
{
	if (post && !strcmp(what, "")) {
		char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "1") && strcmp(on, "0"))) { reply_err(r->fd, 400, "on=1 or on=0"); return; }
		if (*on == '1') { if (live) { reply_err(r->fd, 409, "remote access needs Rudolf OS installed (it keeps its certificate and settings)"); return; } write_str(PERSIST "/etc/remote-on", "1\n"); remote_start(); health_add("remote", "remote access was turned on"); }
		else { unlink(PERSIST "/etc/remote-on"); remote_stop(); health_add("remote", "remote access was turned off"); }
	} else if (post && !strcmp(what, "answer")) {
		char *id = qparam(r->query, "id"), *al = qparam(r->query, "allow");
		if (!id || strlen(id) != 16 || strspn(id, "0123456789abcdef") != 16 || !al) { reply_err(r->fd, 400, "bad answer"); return; }
		char p[160]; snprintf(p, sizeof p, RREM "/answer-%s", id); write_str(p, *al == '1' ? "allow\n" : "deny\n"); reply_ok(r->fd, "answered"); return;
	} else if (post && !strcmp(what, "end")) { write_str(RREM "/end", "1\n"); reply_ok(r->fd, "ending"); return; }
	else if (post && !strcmp(what, "accounts")) {
		/* lines: name TAB hash TAB role TAB unattended(0|1) */
		if (r->blen > 64 * 1024) { reply_err(r->fd, 400, "too large"); return; }
		mkdir(PERSIST "/etc", 0755);
		int f = open(PERSIST "/etc/remote-accounts.tmp", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (f < 0 || (r->blen && write(f, r->body, r->blen) != (ssize_t)r->blen)) { if (f >= 0) close(f); reply_err(r->fd, 500, "not stored"); return; }
		close(f); rename(PERSIST "/etc/remote-accounts.tmp", PERSIST "/etc/remote-accounts"); reply_ok(r->fd, "stored"); return;
	} else if (post) { reply_err(r->fd, 404, "unknown remote request"); return; }
	/* the state */
	int on = !access(RREM "/on", F_OK), pid = remote_pid();
	if (on && !pid && !access(PERSIST "/etc/remote-on", F_OK)) remote_start();
	str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"running\":%s,\"port\":8443,\"live\":%s,\"code\":", on ? "true" : "false", pid ? "true" : "false", live ? "true" : "false");
	char *c = on ? slurp(RREM "/code", NULL) : NULL; if (c) trim(c); sjson(&s, c ? c : ""); free(c);
	char *fp = slurp(PERSIST "/etc/remote/fingerprint", NULL); if (fp) trim(fp); sadd(&s, ",\"fingerprint\":"); sjson(&s, fp ? fp : ""); free(fp);
	sadd(&s, ",\"addresses\":[");
	struct ifaddrs *ia = NULL; int n = 0;
	if (!getifaddrs(&ia)) for (struct ifaddrs *i = ia; i; i = i->ifa_next) {
		if (!i->ifa_addr || i->ifa_addr->sa_family != AF_INET || !strcmp(i->ifa_name, "lo")) continue;
		char b[64]; inet_ntop(AF_INET, &((struct sockaddr_in *)i->ifa_addr)->sin_addr, b, sizeof b); sadd(&s, "%s\"%s\"", n++ ? "," : "", b);
	}
	if (ia) freeifaddrs(ia);
	sadd(&s, "],\"session\":");
	char *ss = slurp(RREM "/session", NULL); int spid = 0; char su[100] = "", sip[64] = ""; long long st = 0; int sua = 0;
	if (ss && sscanf(ss, "%d\t%99[^\t]\t%63[^\t]\t%lld\t%d", &spid, su, sip, &st, &sua) >= 4 && spid > 0 && !kill(spid, 0)) { sadd(&s, "{\"user\":"); sjson(&s, su); sadd(&s, ",\"from\":"); sjson(&s, sip); sadd(&s, ",\"since\":%lld,\"unattended\":%s}", st, sua ? "true" : "false"); }
	else sadd(&s, "null");
	free(ss);
	sadd(&s, ",\"pending\":");
	char *pd = slurp(RREM "/pending", NULL); char pid2[20] = "", pu[100] = "", pip[64] = ""; long long pt = 0;
	if (pd && sscanf(pd, "%19[^\t]\t%99[^\t]\t%63[^\t]\t%lld", pid2, pu, pip, &pt) == 4 && time(NULL) - pt < 65) { sadd(&s, "{\"id\":"); sjson(&s, pid2); sadd(&s, ",\"user\":"); sjson(&s, pu); sadd(&s, ",\"from\":"); sjson(&s, pip); sadd(&s, ",\"time\":%lld}", pt); }
	else sadd(&s, "null");
	free(pd);
	char *dv = slurp(PERSIST "/etc/remote-devices", NULL); int nd = 0; if (dv) for (char *q = dv; *q; q++) if (*q == '\n') nd++; free(dv);
	sadd(&s, ",\"devices\":%d}", nd);
	reply_json(r->fd, &s);
}
/* ------------------------------------------------------------- 1.5.1: Bluetooth (/usr/lib/rudolf/bluetooth: BlueZ)
 * GET bt: the adapter and the devices (paired or found); POST bt/power?on=1|0, bt/scan?s=SECONDS (the answer comes
 * when the search is over), bt/pair|connect|disconnect|remove?mac=AA:BB:..; pairings and their ends go into the
 * health log (the device's name only). */
static int bt_mac_ok(const char *m) { if (!m || strlen(m) != 17) return 0; for (int i = 0; i < 17; i++) { if (i % 3 == 2) { if (m[i] != ':') return 0; } else if (!isxdigit((unsigned char)m[i]) || islower((unsigned char)m[i])) return 0; } return 1; }
/* 1.5.4: Thunderbolt and USB4 devices (/usr/lib/rudolf/thunderbolt). GET tb: the devices and the protection; GET
 * tb/ask: the device waiting for an answer, if any (asked by the desktop every few seconds); POST tb/allow?id=,
 * tb/deny?id= (the desktop asks for an administrator's password first), tb/forget?uid= */
static int tb_arg_ok(const char *a, int uid)
{
	if (!a || !*a || strlen(a) > 64) return 0;
	for (const char *c = a; *c; c++) if (!(isxdigit((unsigned char)*c) || *c == '-')) return 0;
	return uid || strchr(a, '-') != NULL;
}
static void api_tb(struct req *r, const char *what, int post)
{
	if (!post && !*what) { const char *av[] = { "devices", "tb", "json", NULL }; reply_out_json(r, root_dev_out(av, 0, "/usr/lib/rudolf/thunderbolt json 2>/dev/null"), "Thunderbolt devices are not known"); return; }   /* (1.6.1 Part 11) */
	if (!post && !strcmp(what, "ask")) {
		char buf[512] = ""; FILE *f = fopen(RUN "/tb-ask", "r");
		size_t n = f ? fread(buf, 1, sizeof buf - 1, f) : 0; if (f) fclose(f); buf[n] = 0; trim(buf);
		str s = {0}; sadd(&s, "{\"ok\":true,\"ask\":%s}", buf[0] == '{' ? buf : "null");
		reply(r->fd, 200, "application/json", s.b, s.n, NULL); free(s.b); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	int forget = !strcmp(what, "forget");
	if (!forget && strcmp(what, "allow") && strcmp(what, "deny")) { reply_err(r->fd, 404, "unknown Thunderbolt action"); return; }
	const char *a = qparam(r->query, forget ? "uid" : "id");
	if (!tb_arg_ok(a, forget)) { reply_err(r->fd, 400, "bad device"); return; }
	char cmd[200]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/thunderbolt %s %s 2>&1", what, a);
	const char *av[] = { "devices", "tb", what, a, NULL }; char *o = root_dev_out(av, 1, cmd);   /* (1.6.1 Part 11) */
	trim(o);
	if (!o || (strcmp(o, "approved") && strcmp(o, "not approved") && strcmp(o, "forgotten"))) { reply_err(r->fd, 500, o && *o ? o : "that did not work"); free(o); return; }
	health_add("hardware", !strcmp(what, "allow") ? "a Thunderbolt or USB4 device was approved" : !strcmp(what, "deny") ? "a Thunderbolt or USB4 device was not approved" : "a Thunderbolt or USB4 device was forgotten");
	reply_ok(r->fd, o); free(o);
}
static void api_bt(struct req *r, const char *what, int post)
{
	char cmd[200];
	/* 1.5.1: the pairing question (a phone's code to compare, a device asking to pair, a code to type on a keyboard),
	   asked by the desktop every 2 s while Bluetooth is on: only a small file, read here, no script */
	if (!post && !strcmp(what, "ask")) {
		char buf[512] = ""; FILE *f = fopen("/run/rudolf/bt-ask", "r");
		size_t n = f ? fread(buf, 1, sizeof buf - 1, f) : 0; if (f) fclose(f); buf[n] = 0; trim(buf);
		str s = {0}; sadd(&s, "{\"ok\":true,\"ask\":%s}", buf[0] == '{' ? buf : "null");
		reply(r->fd, 200, "application/json", s.b, s.n, NULL); free(s.b); return;
	}
	if (!post) { { const char *sav[] = { "devices", "bt", "status", NULL }; reply_out_json(r, root_dev_out(sav, 0, "/usr/lib/rudolf/bluetooth status 2>/dev/null"), "Bluetooth is not available"); }; return; }
	if (!strcmp(what, "answer")) {
		char *ok = qparam(r->query, "ok"); if (!ok || (strcmp(ok, "1") && strcmp(ok, "0"))) { reply_err(r->fd, 400, "ok=1 or ok=0"); return; }
		const char *av[] = { "devices", "bt", "answer", *ok == '1' ? "yes" : "no", NULL };   /* (1.6.1 Part 11: rudolfd-rootdev.inc) */
		int rc = root_dev_run(av, *ok == '1' ? "/usr/lib/rudolf/bluetooth answer yes >/dev/null 2>&1" : "/usr/lib/rudolf/bluetooth answer no >/dev/null 2>&1");
		if (rc) { reply_err(r->fd, 409, "The question was already answered or has run out of time"); return; }
		reply_ok(r->fd, "answered"); return;
	}
	if (!strcmp(what, "power")) {
		char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "1") && strcmp(on, "0"))) { reply_err(r->fd, 400, "on=1 or on=0"); return; }
		{ const char *av[] = { "devices", "bt", *on == '1' ? "on" : "off", NULL }; root_dev_run(av, *on == '1' ? "/usr/lib/rudolf/bluetooth on >/dev/null 2>&1" : "/usr/lib/rudolf/bluetooth off >/dev/null 2>&1"); }
		btf_sync();   /* (1.6.4 Part 20, item 7: files are received only while it is on) */
		{ const char *sav[] = { "devices", "bt", "status", NULL }; reply_out_json(r, root_dev_out(sav, 0, "/usr/lib/rudolf/bluetooth status 2>/dev/null"), "Bluetooth is not available"); }; return;
	}
	if (!strcmp(what, "visible")) {
		{ const char *av[] = { "devices", "bt", "visible", NULL }; root_dev_run(av, "/usr/lib/rudolf/bluetooth visible >/dev/null 2>&1"); }
		{ const char *sav[] = { "devices", "bt", "status", NULL }; reply_out_json(r, root_dev_out(sav, 0, "/usr/lib/rudolf/bluetooth status 2>/dev/null"), "Bluetooth is not available"); }; return;
	}
	if (!strcmp(what, "scan")) {
		char *sv = qparam(r->query, "s"); int sec = sv ? atoi(sv) : 15; if (sec < 3 || sec > 60) sec = 15;
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/bluetooth scan %d >/dev/null 2>&1", sec);
		{ char sn[8]; snprintf(sn, sizeof sn, "%d", sec); const char *av[] = { "devices", "bt", "scan", sn, NULL }; root_dev_run(av, cmd); }
		{ const char *sav[] = { "devices", "bt", "status", NULL }; reply_out_json(r, root_dev_out(sav, 0, "/usr/lib/rudolf/bluetooth status 2>/dev/null"), "Bluetooth is not available"); }; return;
	}
	if (!strcmp(what, "pair") || !strcmp(what, "connect") || !strcmp(what, "disconnect") || !strcmp(what, "remove")) {
		char *m = qparam(r->query, "mac"); if (!bt_mac_ok(m)) { reply_err(r->fd, 400, "bad device"); return; }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/bluetooth %s %s 2>&1", what, m);
		const char *av[] = { "devices", "bt", what, m, NULL }, *sav[] = { "devices", "bt", "status", NULL };   /* (1.6.1 Part 11) */
		char *o = root_dev_out(av, 1, cmd); if (o) trim(o);
		char *st = root_dev_out(sav, 0, "/usr/lib/rudolf/bluetooth status 2>/dev/null");
		/* did it work: the device's state now */
		char key[40]; snprintf(key, sizeof key, "\"mac\":\"%s\"", m); char *d = st ? strstr(st, key) : NULL; char *de = d ? strchr(d, '}') : NULL;
		int paired = d && de && strstr(d, "\"paired\":true") && strstr(d, "\"paired\":true") < de, conn = d && de && strstr(d, "\"connected\":true") && strstr(d, "\"connected\":true") < de;
		int ok = !strcmp(what, "pair") ? paired : !strcmp(what, "connect") ? conn : !strcmp(what, "disconnect") ? !conn : !d;
		char nm[80] = ""; if (d && de) { char *n = strstr(d, "\"name\":\""); if (n && n < de) { n += 8; size_t k = strcspn(n, "\""); snprintf(nm, sizeof nm, "%.*s", (int)(k < 79 ? k : 79), n); } }
		if (!strcmp(what, "pair") || !strcmp(what, "remove")) btf_sync();   /* (1.6.4 Part 20, item 7) */
		if (!strcmp(what, "pair") && ok) health_add("bluetooth", "a Bluetooth device was paired: %s", nm[0] ? nm : m);
		if (!strcmp(what, "remove")) health_add("bluetooth", "a Bluetooth device was forgotten");
		str s = {0}; sadd(&s, "{\"ok\":%s,\"message\":", ok ? "true" : "false"); sjson(&s, o ? o : ""); sadd(&s, ",\"error\":"); sjson(&s, ok ? "" : (o && *o ? o : "it did not work")); sadd(&s, ",\"status\":%s}", st && *st == '{' ? st : "null");
		free(o); free(st); reply(r->fd, ok ? 200 : 409, "application/json", s.b, s.n, NULL); free(s.b); return;
	}
	reply_err(r->fd, 404, "unknown Bluetooth request");
}
/* 1.5.9 (plan 8.3): POST sys/developer?on=1&key=K&url=U (a body {"n","p"}: an administrator's, checked here since 1.6.3,
   docs/plan-1.6.3.md Part 15 item 7) or ?on=0: Developer mode on (key, address) or off. The desktop asks the administrator's
   password and a typed confirmation first; rudolfd checks the password itself too. (Its own function since 1.6.3, for the
   host test qt/host/admincheck163_t.sh.) */
static void api_sysdev(struct req *r)
{
	const char *on = qparam(r->query, "on"), *k = qparam(r->query, "key"), *u = qparam(r->query, "url");
	const char *av[6] = { "updates", "developer", "off", NULL, NULL, NULL };
	if (on && !strcmp(on, "0")) {}
	else {
		if (!k || strlen(k) != 44 || strspn(k, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=") != 44) { reply_err(r->fd, 400, "the key is 44 characters of base64"); return; }
		if (!u || strlen(u) > 300) { reply_err(r->fd, 400, "an update address is needed"); return; }
		for (const char *c = u; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("/:._-~%+", *c)) { reply_err(r->fd, 400, "bad character in the address"); return; }
		/* 1.6.3 (docs/plan-1.6.3.md Part 15, item 7): on needs an administrator's name and password, checked here
		   (as for beta versions and the development link), not only by the desktop's prompt; off needs nothing */
		if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return; }
		char *an = NULL, *ap = NULL, why[200] = "";
		if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
		int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
		dfree_secret(ap);
		if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		health_add("security", "Developer mode was turned on by %.80s (key %.8s...)", an, k); free(an);
		av[2] = "on"; av[3] = k; av[4] = u;
	}
	char *o = root_out(av, 1); trim(o);
	if (o && !strncmp(o, "Developer mode is ", 18)) reply_ok(r->fd, o); else reply_err(r->fd, 400, o && *o ? o : "could not change Developer mode");
	free(o);
}
/* 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Rudolf OS beside the other systems on a drive. install/beside-plan: the dry run
   (it writes nothing); install/beside: the install, install/beside-remove: Rudolf OS taken out of such a drive, each confirmed by
   the disk's name sent twice and, when there are accounts, by an administrator's name and password checked here (a stick
   without any, before its setup, installs as Install here does). The drives helper runs install.sh beside as root. */
/* (1.6.4: rudolfd-fde.inc's, included below: a key from the body, the body wiped, a job with its standard input filled) */
static char *fde_key(struct req *r, const char *k);
static void fde_wipe_body(struct req *r);
static int root_job_in(const char *name, const char *const argv[], const char *in, size_t inl);
/* 1.6.4 (docs/plan-1.6.4.md Part 5, item 3): install/beside?…&encrypt=1 with the passphrase in the body's "k" (one line, at
   least 8 characters, beside the administrator's "n" and "p"): RUDOLFDATA encrypted (drives beside-install-encrypt,
   install.sh beside --encrypt), the passphrase on the job's standard input, never an argument. The recovery key it makes is
   shown and checked as Install here's: install/recovery-key, then install/recovery-test?disk=D&part=N. */
static void api_beside(struct req *r, const char *p, int post)
{
	int plan = !strcmp(p, "install/beside-plan"), rm = !strcmp(p, "install/beside-remove");
	char *d = qparam(r->query, "disk"), *sz = qparam(r->query, "size"), sb[8] = "";
	if (!safe_word(d, 16)) { reply_err(r->fd, 400, "disk?"); return; }
	if (sz && *sz) { if (rm || strlen(sz) > 5 || strspn(sz, "0123456789") != strlen(sz) || *sz == '0') { reply_err(r->fd, 400, "the size is a whole number of GB"); return; } snprintf(sb, sizeof sb, "%s", sz); }
	if (plan) {
		const char *av[] = { "drives", "beside-plan", d, *sb ? sb : NULL, NULL }; char *o = root_out(av, 1);
		str js = {0}; sadd(&js, "{\"ok\":true,\"can\":%s,\"plan\":", o && strstr(o, "\nThe plan can be done.") ? "true" : "false"); sjson(&js, o ? o : ""); sadd(&js, "}");
		free(o); reply_json(r->fd, &js); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	char *c = qparam(r->query, "confirm"); if (!c || strcmp(c, d)) { fde_wipe_body(r); reply_err(r->fd, 400, "confirm by sending the disk name twice"); return; }
	char *en = qparam(r->query, "encrypt"); int enc = en && !strcmp(en, "1");
	if (en && *en && (rm || !enc)) { fde_wipe_body(r); reply_err(r->fd, 400, "encrypt=1, for an install only"); return; }
	char *an = NULL, *ap = NULL, *k = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	if (enc) k = fde_key(r, "k");
	fde_wipe_body(r);
	if (enc && !k) { free(an); dfree_secret(ap); reply_err(r->fd, 400, "the passphrase, on one line, in the body's \"k\""); return; }
	if (enc && strlen(k) < 8) { free(an); dfree_secret(ap); dfree_secret(k); reply_err(r->fd, 400, "The passphrase is too short: at least 8 characters."); return; }
	int adm = desk_admin_check(an ? an : "", ap ? ap : "", why, sizeof why); dfree_secret(ap);
	if (adm && !(adm == 403 && !strcmp(why, "no accounts are set up"))) { free(an); dfree_secret(k); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	if (job_running()) { free(an); dfree_secret(k); reply_err(r->fd, 409, "another job is running"); return; }
	health_add("disk", "%s on %s asked by %.60s", rm ? "Remove Rudolf OS" : enc ? "Install beside the other systems, RUDOLFDATA encrypted," : "Install beside the other systems", d, an && *an ? an : "(no accounts yet)"); free(an);
	if (enc) {
		const char *av[] = { "drives", "beside-install-encrypt", d, *sb ? sb : NULL, NULL };
		int rc = root_job_in("install", av, k, strlen(k)); dfree_secret(k);
		if (rc) { reply_err(r->fd, 500, "the install could not be started"); return; }
		reply_ok(r->fd, "installing"); return;
	}
	const char *av[] = { "drives", rm ? "beside-remove" : "beside-install", d, *sb ? sb : NULL, NULL };
	root_job("install", av); reply_ok(r->fd, rm ? "removing" : "installing"); return;
}
/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): Make Rudolf OS larger. install/grow-plan: what can be done (grow.sh plan; writes
   nothing); install/grow?size=GB|max: Rudolf OS's own partition grown into the free space right after it, while it runs, an
   administrator's name and password checked here (always: an installed system has accounts). No drive is named: the drives
   helper grows only the RUDOLFDATA Rudolf OS runs from, matched by the GPT partition GUID recorded when it was installed.
   1.6.4 (Part 5, item 1): an encrypted one (/etc/rudolf/persist-raw names its partition) also needs its passphrase or recovery
   key, in the body's "k" beside "n" and "p": handed to grow.sh on the job's standard input (grow.sh has the encryption helper
   prove it before anything is written: a key that does not open it ends the job with status 3, nothing changed). */
static void api_grow(struct req *r, const char *p, int post)
{
	if (!strcmp(p, "install/grow-plan")) {
		const char *av[] = { "drives", "grow-plan", NULL }; char *o = root_out(av, 1);
		str js = {0}; sadd(&js, "{\"ok\":true,\"can\":%s,\"plan\":", o && strstr(o, "\nThe plan can be done.") ? "true" : "false"); sjson(&js, o ? o : ""); sadd(&js, "}");
		free(o); reply_json(r->fd, &js); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	char *sz = qparam(r->query, "size"), sb[8] = "";
	if (!sz || (strcmp(sz, "max") && (!*sz || *sz == '0' || strlen(sz) > 5 || strspn(sz, "0123456789") != strlen(sz)))) { reply_err(r->fd, 400, "the size is a whole number of GB, or max"); return; }
	snprintf(sb, sizeof sb, "%s", sz);
	char *raw = slurp("/etc/rudolf/persist-raw", NULL); if (raw) trim(raw);
	int enc = raw && !strncmp(raw, "/dev/", 5) && safe_word(raw + 5, 32); free(raw);
	char *an = NULL, *ap = NULL, *k = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	if (enc) k = fde_key(r, "k");
	fde_wipe_body(r);
	if (enc && !k) { free(an); dfree_secret(ap); reply_err(r->fd, 400, "Rudolf OS's partition is encrypted: its passphrase or recovery key, on one line, in the body's \"k\""); return; }
	int adm = desk_admin_check(an ? an : "", ap ? ap : "", why, sizeof why); dfree_secret(ap);
	if (adm) { free(an); dfree_secret(k); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	if (job_running()) { free(an); dfree_secret(k); reply_err(r->fd, 409, "another job is running"); return; }
	health_add("disk", "Make Rudolf OS larger (%s GB%s) asked by %.60s", sb, enc ? ", encrypted" : "", an ? an : ""); free(an);
	const char *av[] = { "drives", "grow-apply", sb, NULL };
	if (enc) { int rc = root_job_in("grow", av, k, strlen(k)); dfree_secret(k); if (rc) { reply_err(r->fd, 500, "the grow could not be started"); return; } }
	else root_job("grow", av);
	reply_ok(r->fd, "growing");
}
/* 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Make Rudolf OS smaller, from Recovery mode only. install/shrink-plan: what can be done
   (shrink.sh plan; writes nothing); install/shrink?size=GB: the request, an administrator's name and password checked here (always),
   refused unless this start is Recovery mode (the start-up's options; shrink.sh checks them again): written for the next start in
   Recovery mode, whose start-up makes RUDOLFDATA smaller before anything of the system runs (iso/initramfs/init, shrink_now). Nothing
   is made smaller by this request itself, and no key of an encrypted RUDOLFDATA is asked: the start-up has it open already.
   install/shrink-cancel: the request taken away (an administrator, in any mode). */
static void api_shrink(struct req *r, const char *p, int post)
{
	if (!strcmp(p, "install/shrink-plan")) {
		const char *av[] = { "drives", "shrink-plan", NULL }; char *o = root_out(av, 1);
		str js = {0}; sadd(&js, "{\"ok\":true,\"can\":%s,\"recovery\":%s,\"plan\":", o && strstr(o, "\nThe plan can be done.") ? "true" : "false", recovery ? "true" : "false"); sjson(&js, o ? o : ""); sadd(&js, "}");
		free(o); reply_json(r->fd, &js); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	int ask = !strcmp(p, "install/shrink");
	char *sz = ask ? qparam(r->query, "size") : NULL, sb[8] = "";
	if (ask && (!sz || !*sz || *sz == '0' || strlen(sz) > 5 || strspn(sz, "0123456789") != strlen(sz))) { reply_err(r->fd, 400, "the size is a whole number of GB"); return; }
	if (ask) snprintf(sb, sizeof sb, "%s", sz);
	if (ask && !recovery) { fde_wipe_body(r); reply_err(r->fd, 403, "Rudolf OS's partition is made smaller from Recovery mode only: restart, and choose Recovery mode in the start-up menu"); return; }
	char *an = NULL, *ap = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	fde_wipe_body(r);
	int adm = desk_admin_check(an ? an : "", ap ? ap : "", why, sizeof why); dfree_secret(ap);
	if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	if (ask) health_add("disk", "Make Rudolf OS smaller (to %s GB, at the next start in Recovery mode) asked by %.60s", sb, an ? an : "");
	else health_add("disk", "Make Rudolf OS smaller: the request cancelled by %.60s", an ? an : "");
	free(an);
	const char *av[] = { "drives", ask ? "shrink-ask" : "shrink-cancel", ask ? sb : NULL, NULL }; char *o = root_out(av, 1);
	int done = o && (ask ? !strncmp(o, "asked ", 6) || strstr(o, "\nasked ") : strstr(o, "cancelled") || strstr(o, "No request"));
	/* (refused: shrink.sh's last line as the error the page says, all of its words beside it) */
	char last[400] = ""; if (!done && o) { char *e = o + strlen(o); while (e > o && (e[-1] == '\n' || e[-1] == ' ')) e--; char *b = e; while (b > o && b[-1] != '\n') b--; snprintf(last, sizeof last, "%.*s", (int)(e - b), b); }
	str js = {0}; sadd(&js, "{\"ok\":%s,", done ? "true" : "false"); if (!done) { sadd(&js, "\"error\":"); sjson(&js, last[0] ? last : "Rudolf OS's partition was not asked to be made smaller"); sadd(&js, ","); }
	sadd(&js, "\"words\":"); sjson(&js, o ? o : ""); sadd(&js, "}");
	free(o); reply_json(r->fd, &js);
}
#include "rudolfd-fde.inc"   /* (1.6.4 Part 4, step 2: full-disk encryption's requests) */
/* 1.6.4 (docs/plan-1.6.4.md Part 19, item 6): the sound chip did not answer at this start and no reset reached it (usr/lib/rudolf/sound
   codec-check's marker, holding the start's boot_id): every events answer says so ("sound":"nochip ID"), so a desktop that starts
   later, the native desktop's service page, or an account signing in second still offers "Restart to bring sound back" once per start
   (sndchip164.js). Only hex digits and dashes from the file. */
static void ev_nochip(str *s)
{
	char b[64] = ""; FILE *f = fopen(RUN "/sound-nochip", "r"); if (!f) return;
	if (!fgets(b, sizeof b, f)) b[0] = 0; fclose(f); b[strcspn(b, "\n")] = 0;
	for (const char *c = b; *c; c++) if (!isxdigit((unsigned char)*c) && *c != '-') return;
	if (strlen(b) >= 8 && strlen(b) <= 40) sadd(s, ",\"sound\":\"nochip %s\"", b);
}
static void api(struct req *r)
{
	const char *p = r->path + 5;   /* after /api/ */
	int post = !strcmp(r->method, "POST");
	if (!strcmp(p, "ping")) { reply_ok(r->fd, "rudolfd"); return; }
	/* 1.6.4 (docs/plan-1.6.4.md Part 12): the requests that reach the system, only with an administrator's permission given for
	   that request within the last 2 minutes (rudolfd-fresh.inc), before anything else is done for them */
	if (!fresh_gate(r, p)) return;
	if (!strncmp(p, "fresh/", 6)) { api_fresh(r, p + 6, post); return; }
	if (!strncmp(p, "tt/", 3)) { api_tt(r, p + 3, post); return; }   /* 1.6.4 Part 1, item 5: the places the page's HTML check refused (rudolfd-ttplace.inc) */
	if (!strcmp(p, "csp/report") && !post) { api_csp_counts(r); return; }   /* 1.6.3 Part 20: the counts only (the reports: before the token) */
	if (!strcmp(p, "info")) { api_info(r); return; }
	if (!strcmp(p, "webkey")) { api_webkey(r); return; }   /* (1.6.1 Part 20: rudolfd-webkey.inc) */
	if (!strcmp(p, "sleep")) { api_sleep(r); return; }   /* (1.6.0: what the last sleep did, the hardware check) */
	if (!strcmp(p, "stats")) { api_stats(r); return; }
	if (!strcmp(p, "system")) { api_system(r); return; }
	if (!strcmp(p, "processes")) { api_processes(r); return; }
	if (!strcmp(p, "memory")) { api_memory(r); return; }
	if (!strcmp(p, "memory/breakdown")) { api_memory_breakdown(r); return; }   /* 1.5.9 */
	if (!strcmp(p, "memory/dropcache")) { if (!post) { reply_err(r->fd, 405, "POST"); return; } api_memory_dropcache(r); return; }   /* 1.5.9 */
	if (!strcmp(p, "memory/settings")) { api_memory_settings(r, post); return; }   /* 1.5.7 */
	if (!strcmp(p, "storage") || (!strcmp(p, "storage/measure") && post)) { api_storage(r, !strcmp(p, "storage/measure")); return; }
	if (!strcmp(p, "memory/iam") && post) { api_memory_iam(r); return; }
	if (!strcmp(p, "health")) { api_health(r, post); return; }
	if (!strcmp(p, "firewall")) { api_firewall(r, post); return; }
	if (!strcmp(p, "usb/hold")) { api_usbhold(r, "", post); return; }   /* (1.6.4 Part 13) */
	if (!strncmp(p, "usb/hold/", 9)) { api_usbhold(r, p + 9, post); return; }
	if (!strncmp(p, "pads/", 5)) { api_pads(r, p + 5, post); return; }   /* (1.6.4 Part 28, item 1d) */
	if (!strcmp(p, "tb")) { api_tb(r, "", post); return; }
	if (!strncmp(p, "tb/", 3)) { api_tb(r, p + 3, post); return; }
	if (!strcmp(p, "bt")) { api_bt(r, "", post); return; }
	if (!strcmp(p, "bt/files")) { api_btfiles(r, "", post); return; }   /* (1.6.4 Part 20, item 7: files by Bluetooth) */
	if (!strncmp(p, "bt/files/", 9)) { api_btfiles(r, p + 9, post); return; }
	if (!strncmp(p, "bt/", 3)) { api_bt(r, p + 3, post); return; }
	if (!strcmp(p, "remote")) { api_remote(r, "", post); return; }
	if (!strncmp(p, "remote/", 7)) { api_remote(r, p + 7, post); return; }
	if (!strcmp(p, "home")) { api_home(r, "", post); return; }
	if (!strncmp(p, "home/", 5)) { api_home(r, p + 5, post); return; }
	if (!strcmp(p, "vault")) { api_vault(r, "", 0); return; }
	if (!strncmp(p, "vault/", 6)) { api_vault(r, p + 6, post); return; }
	/* 1.5.0: Linux programs and Flatpak apps live in the encrypted folder: while it is locked they cannot start */
	if (vault_locked() && (!strncmp(p, "term/", 5) || (!strncmp(p, "debian/", 7) && strcmp(p, "debian/status")) || !strcmp(p, "apps/install") || !strcmp(p, "apps/run") || !strcmp(p, "apps/update") || !strcmp(p, "apps/uninstall") || !strcmp(p, "native/run"))) {
		str j = {0}; sadd(&j, "{\"ok\":false,\"locked\":true,\"error\":\"Your Linux programs are in the encrypted folder. Sign in to an account with its password to unlock it.\"}"); reply(r->fd, 423, "application/json", j.b, j.n, NULL); free(j.b); return;
	}
	if (!strcmp(p, "net")) { api_net(r); return; }
	if (!strncmp(p, "net/adapter", 11) && api_netad(r, p, post)) return;   /* 1.6.5 Part 22 */
	if (!strcmp(p, "net/portal")) { api_netportal(r); return; }   /* 1.6.3 Part 24 */
	if (!strcmp(p, "vpn")) { api_vpn(r, "", post); return; }   /* 1.6.2 (plan-1.6.2 Part 33: rudolfd-vpn.inc) */
	if (!strncmp(p, "vpn/", 4)) { api_vpn(r, p + 4, post); return; }
	/* 1.6.2 (plan-1.6.2 Part 40: rudolfd-wineold.inc): what there is and "don't ask again" start nothing (narrow); the copy is a child */
	if (!strcmp(p, "wine/old")) { api_wineold_old(r, post); return; }
	if (!strcmp(p, "wine/decline")) { api_wineold_decline(r, post); return; }
	if (!strcmp(p, "wine/bring")) { api_wineold_bring(r, post); return; }
	/* 1.5.8 (plan 6.3): metered connections (/usr/lib/rudolf/netplug). GET: the connection in use, metered or not and
	   why, this month's data on it. POST if=IF&v=on|off|auto: metered by hand for that network, or automatic again */
	/* 1.5.9 (plan Part 4): Share this connection. GET net/hotspot: the state; POST net/hotspot?on=0: off; POST with a
	   body (name, password, band: one per line) through a root-only file: on. The desktop asks an administrator first */
	if (!strcmp(p, "net/hotspot")) {
		if (!post) { const char *av[] = { "network", "hotspot", "status", NULL }; char *o = root_net_try(av, 0); if (!o) o = run_out("/usr/lib/rudolf/hotspot status 2>/dev/null"); trim(o);   /* (1.6.1 Part 11) */
			if (!o || o[0] != '{') { free(o); reply_err(r->fd, 404, "this Rudolf OS has no hotspot"); return; }
			str js = {0}; sadd(&js, "{\"ok\":true,"); sadd(&js, "%s", o + 1); free(o); reply_json(r->fd, &js); return; }
		char *on = qparam(r->query, "on"); char *o = NULL;
		if (on && !strcmp(on, "0")) { const char *av[] = { "network", "hotspot", "stop", NULL }; o = root_net_try(av, 1); if (!o) o = run_out("/usr/lib/rudolf/hotspot stop 2>&1"); }   /* (1.6.1 Part 11) */
		else {
			if (!r->body || !r->blen || r->blen > 200) { reply_err(r->fd, 400, "bad request"); return; }
			/* (1.6.1 Part 11: the request on the network helper's standard input, never in a file of rudolfd's) */
			if (root_have("network")) { const char *av[] = { "network", "hotspot", "start", NULL }; int st; o = root_net_out(av, r->body, r->blen, 1, &st); if (st == -2) { free(o); o = NULL; } }
		}
		if (!o && !(on && !strcmp(on, "0"))) {
			const char *f = RUN "/hotspot.req"; unlink(f);
			int fd = open(f, O_WRONLY | O_CREAT | O_EXCL, 0600);
			if (fd < 0 || write(fd, r->body, r->blen) != (ssize_t)r->blen) { if (fd >= 0) close(fd); reply_err(r->fd, 500, "could not write the request"); return; }
			close(fd); o = run_out("/usr/lib/rudolf/hotspot start " RUN "/hotspot.req 2>&1");
		}
		trim(o);
		if (o && (!strncmp(o, "Sharing ", 8) || !strncmp(o, "The hotspot is off", 18))) reply_ok(r->fd, o); else reply_err(r->fd, 400, o && *o ? o : "the hotspot did not start");
		free(o); return;
	}
	/* 1.5.9 (plan Part 1): the cellular modems ModemManager sees; 1.6.0 (Parts 1 to 6): rudolfd-mobile.inc */
	if (!strncmp(p, "mobile/", 7) && api_mobile(r, p, post)) return;
	if (!strncmp(p, "sc/", 3) && api_sc(r, p, post)) return;   /* 1.6.0 (plan Part 20) */
	if (!strcmp(p, "net/metered")) {
		if (!post) { const char *av[] = { "network", "metered-state", NULL }; char *o = root_net_try(av, 0); if (!o) o = run_out("/usr/lib/rudolf/netplug state 2>/dev/null"); trim(o); str j = {0}; sadd(&j, "%s", *o == '{' ? o : "{\"ok\":true,\"connected\":false}"); free(o); reply_json(r->fd, &j); return; }
		const char *i = qparam(r->query, "if"), *v = qparam(r->query, "v");
		if (!safe_word(i, 15) || !v || (strcmp(v, "on") && strcmp(v, "off") && strcmp(v, "auto"))) { reply_err(r->fd, 400, "if=ADAPTER&v=on|off|auto"); return; }
		char cmd[128]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/netplug set %s %s 2>&1", i, v);
		const char *av[] = { "network", "metered", i, v, NULL }; char *o = root_net_try(av, 1);   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		trim(o); if (*o) { reply_err(r->fd, 400, o); free(o); return; } free(o);
		reply_ok(r->fd, "ok"); return;
	}
	if (!strcmp(p, "disks")) { api_disks(r); return; }
	if (!strcmp(p, "phones")) { api_phone(r, "", post); return; }   /* (1.6.4 Part 20, item 6: phones and cameras by USB) */
	if (!strcmp(p, "cloud")) { api_cloud(r, "", post); return; }   /* (1.6.4 Part 20, item 8: cloud storage) */
	if (!strncmp(p, "cloud/", 6)) { api_cloud(r, p + 6, post); return; }
	if (!strcmp(p, "oauth")) { api_oauth(r, "", post); return; }   /* (1.6.5 Part 14, item 1b: the shared sign-in) */
	if (!strncmp(p, "oauth/", 6)) { api_oauth(r, p + 6, post); return; }
	if (!strcmp(p, "mail")) { api_mail(r, "", post); return; }   /* (1.6.5 Part 12: Dasher's mail accounts; off: MAIL_OFFER) */
	if (!strncmp(p, "mail/", 5)) { api_mail(r, p + 5, post); return; }
	if (!strncmp(p, "phones/", 7)) { api_phone(r, p + 7, post); return; }
	if (!strcmp(p, "drives/format") || !strcmp(p, "drives/format-info")) { api_format(r, p, post); return; }   /* (1.6.3 Part 16) */
	/* 1.5.8: what a plugged-in Rudolf OS stick holds (mkstick.sh --info): its image, its systems, whether it can start */
	if (!strcmp(p, "stick/info")) {
		char *d = qparam(r->query, "disk");
		if (!safe_word(d, 16) || strstr(d, "..")) { reply_err(r->fd, 400, "disk: a drive name such as sdb"); return; }
		const char *av[] = { "drives", "info", d, NULL };
		char *o = root_out(av, 0); str s2 = {0}; sadd(&s2, "%s", o && *o == '{' ? o : "{\"rudolf\":false}\n"); free(o); reply_json(r->fd, &s2); return;
	}
	/* the hardware check's download test (1.2.5): rudolf-update speedtest prints "bytes N" and "ms N" */
	if (!strcmp(p, "speedtest")) {
		const char *av[] = { "updates", "speedtest", NULL }; char *o = root_out(av, 1); long long by = 0, ms = 0; char *q;
		if (o && (q = strstr(o, "bytes "))) by = atoll(q + 6);
		if (o && (q = strstr(o, "ms "))) ms = atoll(q + 3);
		if (by <= 0) { reply_err(r->fd, 502, o && *o ? strtok(o, "\n") : "the update server could not be reached"); free(o); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"bytes\":%lld,\"ms\":%lld}", by, ms); free(o); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "install/images")) {
		/* disc images downloaded to the Downloads folder, for Install from a newer image (1.2.4); 1.5.5: and in the
		   account's own folder of large downloads (acct=) */
		str s = {0}; sadd(&s, "{\"ok\":true,\"images\":["); int n = 0;
		char ad[300] = ""; const char *aq = qparam(r->query, "acct");
		if (aq && *aq) {
			/* (1.6.3 Part 10, item 1's rule, here too: the account named is the one signed in) */
			if (!dl_acct_ok(aq) || !acct_mine(aq)) { reply_err(r->fd, 403, "another account's Downloads is not yours"); return; }
			snprintf(ad, sizeof ad, "%s/%s", DLACCTS, aq);
		}
		for (int pass = 0; pass < (ad[0] ? 2 : 1); pass++) {
		const char *DLD = pass ? ad : DLPUB;   /* 1.5.6: the account's own Downloads while it is signed in */
		/* (1.6.3 review: the account's folder reached with no link on the way -- rudolfd-dlzip.inc's rule, dl_open_dir -- and
		   an image that is itself a link not listed: install.sh reads what it names as root) */
		int ddf = pass ? dl_open_dir(DLD, O_RDONLY) : open(DLD, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
		DIR *dd = ddf >= 0 ? fdopendir(ddf) : NULL; struct dirent *e; if (!dd && ddf >= 0) close(ddf);
		while (dd && (e = readdir(dd))) {
			size_t l = strlen(e->d_name);
			if (l < 5 || strcasecmp(e->d_name + l - 4, ".iso") || e->d_name[0] == '.') continue;
			char fp[600]; snprintf(fp, sizeof fp, "%s/%s", DLD, e->d_name); struct stat st;
			if (fstatat(dirfd(dd), e->d_name, &st, AT_SYMLINK_NOFOLLOW) || !S_ISREG(st.st_mode)) continue;
			sadd(&s, "%s{\"path\":", n++ ? "," : ""); sjson(&s, fp); sadd(&s, ",\"name\":"); sjson(&s, e->d_name); sadd(&s, ",\"bytes\":%lld,\"boot\":%s}", (long long)st.st_size, l > 9 && !strcasecmp(e->d_name + l - 9, "-boot.iso") ? "true" : "false");
		}
		if (dd) closedir(dd);
		/* 1.2.7: an image downloaded in parts (NAME.iso.part00, part01, ... with no gaps), not joined yet; install.sh
		   joins it (joinparts.sh) when it is chosen. path is the image it becomes. */
		ddf = pass ? dl_open_dir(DLD, O_RDONLY) : open(DLD, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
		dd = ddf >= 0 ? fdopendir(ddf) : NULL; if (!dd && ddf >= 0) close(ddf);
		char seen[64][200]; int ns = 0;
		while (dd && (e = readdir(dd))) {
			size_t l = strlen(e->d_name);
			if (l < 12 || l >= 200 || e->d_name[0] == '.' || strncasecmp(e->d_name + l - 7, ".part", 5) || !isdigit((unsigned char)e->d_name[l - 2]) || !isdigit((unsigned char)e->d_name[l - 1])) continue;
			char base[200]; snprintf(base, sizeof base, "%.*s", (int)(l - 7), e->d_name);
			size_t bl = strlen(base); if (bl < 5 || strcasecmp(base + bl - 4, ".iso")) continue;
			int dup = 0; for (int i = 0; i < ns; i++) if (!strcmp(seen[i], base)) dup = 1;
			if (dup || ns >= 64) continue;
			snprintf(seen[ns++], 200, "%s", base);
			char fp[600]; struct stat st; snprintf(fp, sizeof fp, "%s/%s", DLD, base);
			if (!fstatat(dirfd(dd), base, &st, AT_SYMLINK_NOFOLLOW)) continue;   /* already joined: listed above */
			/* count part00, part01, ... until one is missing (either case for "part") */
			int np = 0; long long tot = 0;
			for (;; np++) {
				char pp[640]; struct stat ps; int found = 0;
				for (int c = 0; c < 2 && !found; c++) { snprintf(pp, sizeof pp, "%s.%s%02d", base, c ? "PART" : "part", np); if (!fstatat(dirfd(dd), pp, &ps, AT_SYMLINK_NOFOLLOW) && S_ISREG(ps.st_mode)) found = 1; }
				if (!found) break;
				tot += ps.st_size;
			}
			if (!np) continue;
			sadd(&s, "%s{\"path\":", n++ ? "," : ""); sjson(&s, fp); sadd(&s, ",\"name\":"); sjson(&s, base);
			sadd(&s, ",\"bytes\":%lld,\"parts\":%d,\"boot\":%s}", tot, np, bl > 9 && !strcasecmp(base + bl - 9, "-boot.iso") ? "true" : "false");
		}
		if (dd) closedir(dd);
		}
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "keepfiles") && !post) {
		/* {"possible":bool,"disk","freeBytes","reason","pending":bool} (keepfiles.sh check) */
		char *o = run_out("/usr/lib/rudolf/keepfiles.sh check 2>/dev/null");
		char *nl = o ? strchr(o, '\n') : NULL; if (nl) *nl = 0;
		str s = {0}; int ok = o && !strncmp(o, "ok ", 3);
		sadd(&s, "{\"ok\":true,\"possible\":%s,\"pending\":%s", ok ? "true" : "false", access(RUN "/keepfiles-pending", F_OK) ? "false" : "true");
		if (ok) { char d[64] = ""; long long mb = 0; sscanf(o + 3, "%63s %lld", d, &mb); sadd(&s, ",\"disk\":"); sjson(&s, d); sadd(&s, ",\"freeBytes\":%lld", mb * 1048576); }
		else { sadd(&s, ",\"reason\":"); sjson(&s, o && !strncmp(o, "no ", 3) ? o + 3 : "unknown"); }
		sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
	}
	/* 1.5.3: every device no driver took (Settings > Devices > Not supported yet) */
	if (!strcmp(p, "devices/unsupported")) { char *o = run_out("/usr/lib/rudolf/devplug unsupported json 2>/dev/null"); if (!o || o[0] != '{') { reply_err(r->fd, 500, "could not list the devices"); free(o); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	/* 1.6.4 (plan-1.6.4 Part 18, item 1): the DVD and CD drives and their discs (rudolfd-discs.inc) */
	if (!strcmp(p, "discs")) { char *o = run_out("/usr/lib/rudolf/devplug discs 2>/dev/null"); if (!o || o[0] != '{') { reply_err(r->fd, 500, "could not list the disc drives"); free(o); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	if (!strcmp(p, "discs/playback")) { disc_playback(r, post); return; }   /* (1.6.4 Part 18, item 6: runs programs, so never narrow; rudolfd-discs.inc) */
	if (!strncmp(p, "discs/", 6)) { api_discs(r, p + 6, post); return; }
	if (!strcmp(p, "devices")) { char *o = run_out("/usr/lib/rudolf/devplug list 2>/dev/null"); if (!o || o[0] != '{') { reply_err(r->fd, 500, "could not list the devices"); free(o); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	if (!strcmp(p, "job")) { api_job(r); return; }
	if (!strncmp(p, "devlink", 7) && (!p[7] || p[7] == '/')) { api_devlink(r, p[7] ? p + 8 : "", post); return; }
	if (!strcmp(p, "crashes")) { str s = {0}; sadd(&s, "{\"ok\":true,\"crashes\":["); crash_list(&s, "", 20); sadd(&s, "]}"); reply_json(r->fd, &s); return; }
	if (!strcmp(p, "screenshot")) { api_screenshot(r); return; }
	if (!strcmp(p, "heartbeat")) {
		write_str(RUN "/heartbeat", "1");
		/* the first heartbeat after a start: the desktop works, so an update being tried is kept */
		/* (1.6.1, plan Part 12: it holds the uptime of that first heartbeat, the start-up's end, which the session keeps with the start's
		   logs and Last starts shows; a "1" there before 1.6.1) */
		if (access(RUN "/bootok", F_OK)) {
			double up = 0; FILE *uf = fopen("/proc/uptime", "r"); if (uf) { if (fscanf(uf, "%lf", &up) != 1) up = 0; fclose(uf); }
			char ub[32]; snprintf(ub, sizeof ub, "%.2f", up); write_str(RUN "/bootok", up > 0 ? ub : "1");
			if (!access(RU_BIN, X_OK)) { const char *av[] = { "updates", "boot-ok", NULL }; int lg = open(RUN "/update.log", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644), nul = root_null(); root_call(av, nul >= 0 ? nul : 0, lg >= 0 ? lg : 2, lg >= 0 ? lg : 2); if (lg >= 0) close(lg); if (nul >= 0) close(nul); }
		}
		reply_ok(r->fd, "ok"); return;
	}
	/* 1.4.4: events/wait waits (up to 25 s) until there are events, so the desktop hears of a key press (the volume
	   and brightness indicator), the charger or Wi-Fi at once instead of at its next check; each connection has its
	   own process, so waiting here holds nothing up */
	/* 1.6.0: on the native desktop the shell (rudolf-native, events?shell=1) is the desktop that hears them, once, and shows the
	   power dialog and the keys' indicator above every window, handing a page the rest; an app's or Oracle's page asking gets none
	   (or it took the power key's event and drew the dialog in its own window minutes later) and is told to stop asking */
	if ((!strcmp(p, "events/wait") || !strcmp(p, "events")) && !access(RUN "/wm-native", F_OK) && !qparam(r->query, "shell")) {
		if (!strcmp(p, "events/wait")) sleep(20);
		str s = {0}; sadd(&s, "{\"ok\":true,\"events\":\"\",\"native\":true"); ev_nochip(&s); sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "events/wait")) {
		struct stat st;
		for (int i = 0; i < 250; i++) { if (!stat(RUN "/events", &st) && st.st_size > 0) break; usleep(100000); }
		p = "events";
	}
	if (!strcmp(p, "events")) {
		char *ev = slurp(RUN "/events", NULL);
		unlink(RUN "/events");
		str s = {0}; sadd(&s, "{\"ok\":true,\"events\":"); sjson(&s, ev ? ev : ""); ev_nochip(&s); sadd(&s, "}");
		free(ev); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "log")) { char *l = root_dmesg(0, "tail -200", "dmesg | tail -200");   /* (1.6.1 Part 11) */ str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, l); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return; }
	if (!strcmp(p, "native/status")) { api_native_status(r); return; }
	/* 1.5.7 (plan stage 5): rudolf-selftest, which only reads; its PASS/FAIL/SKIP lines */
	/* 1.5.7 (plan Part 4): System Settings › Desktop engine. GET: the choice, the engine in use, and whether this Rudolf
	   OS has the Lite engine (rudolf-webkit, in the system layer). POST engine=webkit|chromium keeps the choice
	   (/persist/etc), which rudolf-init takes at the next start-up */
	if (!strcmp(p, "desktop/dropped")) { if (post) reply_err(r->fd, 405, "GET"); else api_desktop_dropped(r); return; }   /* 1.6.1: rudolfd-drop.inc */
	if (!strncmp(p, "desktop/keys", 12) && (!p[12] || p[12] == '/')) { api_keys(r, p + 12, post); return; }   /* 1.6.1: rudolfd-fido.inc */
	if (!strncmp(p, "fp/", 3)) { api_fp(r, p + 3, post); return; }   /* 1.6.3: rudolfd-fprint.inc */
	if (!strcmp(p, "fw/guard")) { api_fwguard(r, "", post); return; }   /* 1.6.4 Part 13, item 3: rudolfd-fwguard.inc */
	if (!strncmp(p, "fw/guard/", 9)) { api_fwguard(r, p + 9, post); return; }
	if (!strncmp(p, "fw/", 3)) { api_fw(r, p + 3, post); return; }   /* 1.6.3 Part 32: rudolfd-fw.inc (the firmware list, read-only) */
	if (!strncmp(p, "desktop/", 8) && api_desktop(r, p + 8, post)) return;   /* 1.5.9: rudolfd-desktop.inc */
	if (!strcmp(p, "desktop/engine")) {
		int have = !access("/usr/bin/rudolf-webkit", X_OK), native = !access("/usr/bin/rudolf-native", X_OK);   /* 1.5.9: Native (test), plan Part 12 */
		if (post) {
			if (access(RUN "/persistent", F_OK)) { reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
			/* 1.6.0 (plan Part 12, "Becoming the default"): Settings' offer of the native desktop, made once (offered=1) */
			if (qparam(r->query, "offered")) { mkdir(PERSIST "/etc", 0755); if (write_str(PERSIST "/etc/rudolf-native-offered", "1\n")) { reply_err(r->fd, 500, "could not save"); return; } reply_ok(r->fd, "saved"); return; }
			const char *e = qparam(r->query, "engine");
			if (!e || (strcmp(e, "webkit") && strcmp(e, "chromium") && strcmp(e, "native"))) { reply_err(r->fd, 400, "engine is webkit, native or chromium"); return; }
			if (!strcmp(e, "webkit") && !have) { reply_err(r->fd, 409, "this Rudolf OS has no Lite engine yet: update it first"); return; }
			if (!strcmp(e, "native") && !native) { reply_err(r->fd, 409, "this Rudolf OS has no Native engine yet: update it first"); return; }
			mkdir(PERSIST "/etc", 0755);
			/* (1.5.7: a new choice starts a new trial: the last failure and trial marks go) */
			unlink(PERSIST "/etc/rudolf-desktop-engine.failed"); unlink(PERSIST "/etc/rudolf-desktop-engine.trying");
			write_str(PERSIST "/etc/rudolf-native-offered", "1\n");   /* (a choice made: the native desktop is not offered again) */
			if (!strcmp(e, "chromium")) unlink(PERSIST "/etc/rudolf-desktop-engine");
			else if (write_str(PERSIST "/etc/rudolf-desktop-engine", !strcmp(e, "native") ? "native\n" : "webkit\n")) { reply_err(r->fd, 500, "could not save"); return; }
			reply_ok(r->fd, "saved"); return;
		}
		char *c = slurp(PERSIST "/etc/rudolf-desktop-engine", NULL), *n = slurp(RUN "/desktop-engine", NULL), *fw = slurp(PERSIST "/etc/rudolf-desktop-engine.failed", NULL);
		if (c) trim(c); if (n) trim(n); if (fw) trim(fw);
		const char *ch = c && !strcmp(c, "webkit") ? "webkit" : c && !strcmp(c, "native") ? "native" : "chromium";
		/* failed: the chosen engine did not start this time (Standard was used) */
		int failed = !strcmp(ch, "native") ? !access(RUN "/native-failed", F_OK) : !access(RUN "/webkit-failed", F_OK);
		str s = {0}; sadd(&s, "{\"ok\":true,\"choice\":\"%s\",\"now\":\"%s\",\"available\":%s,\"nativeAvailable\":%s,\"failed\":%s,\"persistent\":%s,\"gaveUp\":",
			ch, n && !strcmp(n, "webkit") ? "webkit" : n && !strcmp(n, "native") ? "native" : "chromium", have ? "true" : "false", native ? "true" : "false",
			failed ? "true" : "false", access(RUN "/persistent", F_OK) ? "false" : "true");
		/* 1.5.7: Lite given up for good by the session ("<time> <why>"), until it is chosen again */
		sjson(&s, fw ? fw : "");
		/* 1.6.0: offer the native desktop once to a computer updated on Standard (a new installation starts with it: install.sh).
		   NATIVE_OFFER 0 in 1.6.0 (the owner, 2026-11-17: Standard the default in 1.6.0, Native in 1.6.1): never offered */
		sadd(&s, ",\"offer\":%s}", NATIVE_OFFER && native && !strcmp(ch, "chromium") && !fw && !access(RUN "/persistent", F_OK) && access(PERSIST "/etc/rudolf-native-offered", F_OK) ? "true" : "false");
		free(c); free(n); free(fw); reply_json(r->fd, &s); return;
	}
	/* 1.5.7: Task Manager opened by Ctrl+Alt+Del or Ctrl+Shift+Esc puts the desktop's processes first (rudolf-display
	   already did, at the key); POST on=0 when it closes gives them back their usual share. Only the desktop's own
	   processes change, so this is safe to ask without an administrator. */
	if (!strcmp(p, "desktop/priority")) {
		if (!post) { str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s}", access(RUN "/desktop-priority", F_OK) ? "false" : "true"); reply_json(r->fd, &s); return; }
		const char *o = qparam(r->query, "on");
		if (access("/usr/lib/rudolf/desktop-priority", X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no desktop priority"); return; }
		char *t = NULL; if (root_have("power")) { const char *av[] = { "power", "priority", o && !strcmp(o, "1") ? "on" : "off", NULL }; int st; t = root_power_out(av, 1, &st); if (st == -2) { free(t); t = NULL; } }   /* (1.6.1 Part 11) */
		if (!t) t = run_out(o && !strcmp(o, "1") ? "/usr/lib/rudolf/desktop-priority on 2>&1" : "/usr/lib/rudolf/desktop-priority off 2>&1");
		str s = {0}; sadd(&s, "{\"ok\":true,\"text\":"); sjson(&s, t ? t : ""); sadd(&s, "}"); free(t); reply_json(r->fd, &s); return;
	}
	/* 1.5.8: the last starts (/usr/lib/rudolf/starts: from var/log/starts), for System health › Last starts */
	if (!strcmp(p, "system/starts")) { char *o = access("/usr/lib/rudolf/starts", X_OK) ? NULL : run_out("/usr/lib/rudolf/starts 2>/dev/null");
		if (!o || o[0] != '{') { free(o); reply_err(r->fd, 404, "this Rudolf OS keeps no start logs"); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	if (!strcmp(p, "selftest")) { char *o = access("/usr/lib/rudolf/selftest", X_OK) ? NULL : run_out("/usr/lib/rudolf/selftest 2>&1");
		if (!o) { reply_err(r->fd, 404, "this Rudolf OS has no self-test"); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"text\":"); sjson(&s, o); sadd(&s, "}"); free(o); reply_json(r->fd, &s); return; }
	if (!strcmp(p, "sys/status")) { char *o = access(RU_BIN, X_OK) ? NULL : root_out((const char *const[]){ "updates", "status", NULL }, 0); if (!o || o[0] != '{') { reply_err(r->fd, 404, "this Rudolf OS has no system updates"); free(o); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	if (!strcmp(p, "pkg/status")) { if (access("/usr/bin/rpk", X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no package manager"); return; } char *o = run_out("/usr/bin/rpk status 2>/dev/null"); if (!o || o[0] != '{') { reply_err(r->fd, 500, "rpk failed"); free(o); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
	/* 1.5.7: only reading; a POST goes on to the writer below (this caught writes too, so page.log was never written) */
	if (!strcmp(p, "clientlog") && !post) { char *c = slurp(RUN "/page.log", NULL); str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, c ? c : ""); sadd(&s, "}"); free(c); reply_json(r->fd, &s); return; }
	if (!strcmp(p, "check")) { char *c = slurp(RUN "/check.txt", NULL); str s = {0}; sadd(&s, "{\"ok\":true,\"result\":"); sjson(&s, c ? c : ""); sadd(&s, "}"); free(c); reply_json(r->fd, &s); return; }
	if (!strcmp(p, "downloads")) {
		char *l = run_out("ls -l --full-time /home/rudolf/Downloads 2>/dev/null | tail -n +2");
		str s = {0}; sadd(&s, "{\"ok\":true,\"list\":"); sjson(&s, l); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return;
	}
	if (!strncmp(p, "download/", 9)) {
		char *n = r->path + 14;
		urldecode(n);
		if (strchr(n, '/') || n[0] == '.') { reply_err(r->fd, 400, "bad name"); return; }
		char fp[600]; snprintf(fp, sizeof fp, "/home/rudolf/Downloads/%s", n);
		serve_fd_as(r, dl_open_file(fp, O_RDONLY | O_NONBLOCK), fp, 1); return;   /* (1.6.5: never through a link, and never as a page of the desktop's, as dl/link's) */
	}
	/* 1.6.0 (2026-11-19, a grandfather's old HP): Copy to another drive, from File Explorer's drive view: the files and
	   folders chosen on one drive copied into a folder on another, as a job (drivecopy.sh; its log is the progress).
	   The body: "personal=0|1 continue=0|1", the folder to copy into, then the sources, a line each; all under /media,
	   the destination not inside a source. */
	/* 1.6.2 (plan-1.6.2 Part 27): Bring your files (rudolfd-bring.inc) */
	if (!strncmp(p, "bring/", 6)) { api_bring(r, p + 6, post); return; }
	/* 1.6.2 (plan-1.6.2 Part 35): network shares (rudolfd-shares.inc) */
	if (!strncmp(p, "shares/", 7)) { shares_api(r, p + 7, post); return; }
	/* 1.6.4 (plan-1.6.4 Part 23): sharing a folder with other computers (rudolfd-smb.inc) */
	if (!strncmp(p, "share/", 6)) { smb_api(r, p + 6, post); return; }
	if (!strcmp(p, "fs/xcopy")) {
		if (!post || !r->body || r->blen > 65536) { reply_err(r->fd, 400, "use POST, with what to copy"); return; }
		if (job_running()) { reply_err(r->fd, 409, "busy: another job is running, try again when it ends"); return; }
		char *b = strndup(r->body, r->blen), *sv = NULL; int n = 0, bad = 0; char dest[1100] = "", opt[64] = "", *src[200];
		for (char *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			size_t ll = strlen(l); if (ll && l[ll - 1] == '\r') l[--ll] = 0;
			if (!opt[0]) { if (strspn(l, "personalcontiue=01 ") != ll) bad = 1; snprintf(opt, sizeof opt, "%s", ll ? l : "personal=0"); continue; }
			if (!strncmp(l, "/media/", 7) && safe_media_path(l) && !strchr(l, '\t')) { if (!dest[0]) snprintf(dest, sizeof dest, "%s", l); else if (n < 200) src[n++] = l; else bad = 1; } else bad = 1; }
		for (int i = 0; !bad && i < n; i++) { size_t sl = strlen(src[i]); if (!strncmp(dest, src[i], sl) && (dest[sl] == '/' || !dest[sl])) bad = 2; }
		if (bad || !dest[0] || !n) { free(b); reply_err(r->fd, 400, bad == 2 ? "the folder to copy into cannot be inside what is copied" : "only drives' files (/media/...)"); return; }
		FILE *f = fopen(RUN "/drivecopy.list", "w"); if (!f) { free(b); reply_err(r->fd, 500, "could not start"); return; }
		fprintf(f, "%s\n%s\n", opt, dest); for (int i = 0; i < n; i++) fprintf(f, "%s\n", src[i]); fclose(f); free(b);
		health_add("files", "Copy to another drive: %d item(s) into %.200s", n, dest);
		start_job("drive-copy", "/usr/lib/rudolf/drivecopy.sh " RUN "/drivecopy.list"); reply_ok(r->fd, "started"); return;
	}
	if (!strncmp(p, "fs/", 3)) {
		/* (1.6.4 Part 20: fs/places is read with GET too, as its answer always was meant; item 5: fs/trash's GET only looks; item 3: fs/perm's too) */
		if (strcmp(p + 3, "list") && strcmp(p + 3, "read") && strcmp(p + 3, "search") && strcmp(p + 3, "hash") && strcmp(p + 3, "places") && strcmp(p + 3, "trash") && strcmp(p + 3, "trash-list") && strcmp(p + 3, "perm") && !post) { reply_err(r->fd, 400, "use POST"); return; }
		api_fs(r, p + 3); return;
	}
	if (!strcmp(p, "display")) {
		/* graphics path: "soft" (software display), "games" (Xorg on the graphics card; the desktop
		   still renders in software) or "full" (Xorg, and the desktop also uses the graphics card); and since 1.6.3
		   "auto", the default with nothing chosen: "full" on AMD and Intel cards that came up sound, else "games" (the
		   session decides it and writes RUN/display-auto: "full|games WHY"). Takes effect when Rudolf OS restarts. */
		char *m = qparam(r->query, "mode");
		if (m) {
			if (!post) { reply_err(r->fd, 400, "use POST"); return; }
			if (strcmp(m, "auto") && strcmp(m, "soft") && strcmp(m, "games") && strcmp(m, "full")) { reply_err(r->fd, 400, "bad mode"); return; }
			char b[16]; snprintf(b, sizeof b, "%s\n", m);
			const char *av[] = { "screen", "mode", m, NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
			if (root_ui_run(av, 0, NULL) == -2) {
			write_str("/etc/rudolf-display", b);
			if (!live) { mkdir(PERSIST "/etc", 0755); write_str(PERSIST "/etc/rudolf-display", b); }
			unlink(PERSIST "/etc/rudolf-display-auto.trying"); unlink(PERSIST "/etc/rudolf-display-auto.failed");   /* (1.6.3: as rudolf-screen's mode) */
			unlink(PERSIST "/etc/rudolf-chromium-card.trying"); unlink(PERSIST "/etc/rudolf-chromium-card.failed");   /* (Part 13) */
			}
			reply_ok(r->fd, live ? "saved until Rudolf OS restarts (not installed, so it is not kept)" : "saved; restart Rudolf OS to use it"); return;
		}
		str s = {0};
		char *want = slurp("/etc/rudolf-display", NULL), *cur = slurp(RUN "/display-mode", NULL), *why = slurp(RUN "/display-reason", NULL), *gpu = slurp(RUN "/gpu", NULL), *au = slurp(RUN "/display-auto", NULL);
		char *strip[] = { want, cur, gpu, au };
		for (int i = 0; i < 4; i++) if (strip[i]) { char *nl = strchr(strip[i], '\n'); if (nl) *nl = 0; }
		sadd(&s, "{\"ok\":true,\"setting\":"); sjson(&s, want && *want ? want : "auto");
		/* what auto chose at this start, and why (the session's RUN/display-auto); empty when a setting was chosen */
		{ char *sp = au ? strchr(au, ' ') : NULL; if (sp) *sp = 0; sadd(&s, ",\"auto\":"); sjson(&s, au && (!strcmp(au, "full") || !strcmp(au, "games")) ? au : "");
		  sadd(&s, ",\"autoWhy\":"); sjson(&s, sp ? sp + 1 : ""); }
		sadd(&s, ",\"active\":"); sjson(&s, cur ? cur : "soft");
		sadd(&s, ",\"reason\":"); sjson(&s, why ? why : "");
		sadd(&s, ",\"gpu\":"); sjson(&s, gpu ? gpu : "");
		sadd(&s, ",\"xorg\":%s}", access("/usr/bin/Xorg", X_OK) ? "false" : "true");
		free(want); free(cur); free(why); free(gpu); free(au);
		reply_json(r->fd, &s); return;
	}
	if (!strncmp(p, "screen", 6)) {
		/* Settings > Display: resolution and frame rate (/usr/lib/rudolf/screenctl) */
		const char *a = p + 6; char cmd[200];
		if (!*a && !post) { const char *av[] = { "screen", "ctl", "status", NULL }; char *o = root_ui_out(av, 0, "/usr/lib/rudolf/screenctl status 2>/dev/null");   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */ if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, "the screen settings could not be read"); return; } reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return; }
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		if (!*a) {
			const char *res = qparam(r->query, "res"), *fps = qparam(r->query, "fps");
			if (!safe_word(res, 12) || !safe_word(fps, 4)) { reply_err(r->fd, 400, "resolution and frame rate?"); return; }
			snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/screenctl set %s %s", res, fps);
			const char *av[] = { "screen", "ctl", "set", res, fps, NULL };
			if (root_ui_run(av, 1, cmd)) { reply_err(r->fd, 400, "that resolution or frame rate is not offered"); return; }
			reply_ok(r->fd, "the display starts again with the new setting"); return;
		}
		if (!strcmp(a, "/keep")) { const char *av[] = { "screen", "ctl", "keep", NULL }; root_ui_run(av, 1, "/usr/lib/rudolf/screenctl keep"); reply_ok(r->fd, "kept"); return; }
		if (!strcmp(a, "/revert")) { const char *av[] = { "screen", "ctl", "revert", NULL }; root_ui_run(av, 1, "/usr/lib/rudolf/screenctl revert"); reply_ok(r->fd, "the previous setting comes back"); return; }
		if (!strcmp(a, "/arrange")) { api_monitors_arrange(r); return; }   /* (1.6.1 Part 1: Settings › Display › Displays) */
		reply_err(r->fd, 404, "unknown screen action"); return;
	}
	if (!strncmp(p, "idbm/", 5)) { api_idbm(r, p + 5, post); return; }
	if (!strncmp(p, "dl/", 3)) { api_dl(r, p + 3, post); return; }
	if (!strncmp(p, "tor/", 4)) { api_tor(r, p + 4, post); return; }   /* (1.5.9, 16.1: Tor for Oracle's Tor windows) */
	if (!strncmp(p, "secureboot/", 11)) { api_secureboot(r, p + 11, post); return; }
	if (!strcmp(p, "bootmenu")) { api_bootmenu(r, "", post); return; }
	if (!strncmp(p, "bootmenu/", 9)) { api_bootmenu(r, p + 9, post); return; }
	if (!strcmp(p, "shell") || !strncmp(p, "shell/", 6)) { api_shell(r, p + 5, post); return; }
	if (!strcmp(p, "camera")) { api_camera(r, post); return; }
	if (!strcmp(p, "clipboard")) { api_clipboard(r); return; }
	if (!strcmp(p, "web/status")) { api_web(r, "status"); return; }   /* the taskbar asks whether the browser window is open */
	if (!strcmp(p, "wifi/status")) { api_wifi(r, "status"); return; }
	/* 1.4.4: these answer GET too (each POST action checks for POST itself) */
	/* 1.4.4: is sound playing in any app (a video in Oracle's real tabs, a Linux app, a game): the screen saver and
	   sleep wait, as they do for the desktop's own media */
	if (!strcmp(p, "media")) {
		const char *pav[] = { "sound", "playing", NULL }, *uav[] = { "sound", "mic", "users", NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		char *o = root_ui_out(pav, 0, "/usr/lib/rudolf/hotkey playing 2>/dev/null"); trim(o); int n = o ? atoi(o) : 0; free(o);
		/* 1.5.9 (plan 7.2): and the apps recording from a microphone (a call): the screen saver, the lock and sleep
		   wait for those too */
		char *u = root_ui_out(uav, 0, "/usr/lib/rudolf/hotkey mic users 2>/dev/null"); int m = 0; if (u) for (char *c = u; *c; c++) if (*c == '\n') m++;
		/* 1.6.0 (plan Part 11): and what the apps asked to keep on: the screen (idle: no saver, lock or sleep) or the
		   computer (sleep), through the portal, org.freedesktop.ScreenSaver or PowerManagement */
		int hi, hs; str ap = {0}; sadd(&ap, "%s", ""); inhibit_scan(&hi, &hs, &ap);
		str js = {0}; sadd(&js, "{\"ok\":true,\"playing\":%d,\"mic\":%d,\"idleHeld\":%d,\"sleepHeld\":%d,\"heldBy\":[%s]}", n < 0 ? 0 : n, m, hi, hs, ap.b); free(ap.b); reply_json(r->fd, &js); free(u); return;
	}
	/* 1.5.9 (plan 7.2): GET mic: the apps using a microphone and whether it is muted; POST mic?muted=0|1 */
	if (!strcmp(p, "mic")) {
		char *v = qparam(r->query, "muted");
		if (post) { if (!v || (strcmp(v, "0") && strcmp(v, "1"))) { reply_err(r->fd, 400, "muted is 0 or 1"); return; }
			char cmd[100]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey mic muted %s >/dev/null 2>&1", v); const char *av[] = { "sound", "mic", "muted", v, NULL }; root_ui_run(av, 0, cmd); }   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		const char *uav[] = { "sound", "mic", "users", NULL }, *gav[] = { "sound", "mic", "get", NULL };
		char *u = root_ui_out(uav, 0, "/usr/lib/rudolf/hotkey mic users 2>/dev/null"), *g = root_ui_out(gav, 0, "/usr/lib/rudolf/hotkey mic get 2>/dev/null"); trim(g);
		str js = {0}; sadd(&js, "{\"ok\":true,\"muted\":%s,\"users\":[", g && !strcmp(g, "muted") ? "true" : "false");
		int first = 1; if (u) for (char *l = strtok(u, "\n"); l; l = strtok(NULL, "\n")) { if (!*l) continue; if (!first) sadd(&js, ","); first = 0; sjson(&js, l); }
		sadd(&js, "]}"); free(u); free(g); reply_json(r->fd, &js); return;
	}
	/* 1.5.9 (plan 7.2): GET sound/echo: the echo canceller, {on, active}; POST sound/echo?on=0|1 */
	if (!strcmp(p, "sound/echo")) {
		if (post) { char *v = qparam(r->query, "on"); if (!v || (strcmp(v, "0") && strcmp(v, "1"))) { reply_err(r->fd, 400, "on is 0 or 1"); return; }
			char cmd[100]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/sound echo %s >>" RUN "/sound.log 2>&1", *v == '1' ? "on" : "off");
			const char *av[] = { "sound", "echo", *v == '1' ? "on" : "off", NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
			if (root_ui_run(av, 0, cmd)) { reply_err(r->fd, 500, "the echo canceller could not be started"); return; } }
		const char *sav[] = { "sound", "echo", "status", NULL }; char *o = root_ui_out(sav, 0, "/usr/lib/rudolf/sound echo status 2>/dev/null"); if (o) trim(o);
		if (!o || *o != '{') { free(o); reply_err(r->fd, 503, "no sound server"); return; }
		str js = {0}; sadd(&js, "{\"ok\":true,%s", o + 1); free(o); reply_json(r->fd, &js); return;
	}
	if (!strcmp(p, "shutdown/log")) {   /* 1.4.5: the last shutdowns and starts, with each step's time */
		char *l = run_out("tail -n 12 " PERSIST "/var/log/shutdown.log 2>/dev/null"); str s = {0}; sadd(&s, "{\"ok\":true,\"log\":"); sjson(&s, l ? l : ""); sadd(&s, "}"); free(l); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "time/status")) {   /* the last automatic or manual sync */
		char *ts = slurp(RUN "/time-sync", NULL), *fl = slurp(RUN "/clock-floored", NULL); str js = {0};
		long long at = ts ? atoll(ts + (ts[0] == 'o' ? 3 : 5)) : 0;
		sadd(&js, "{\"ok\":true,\"result\":\"%s\",\"at\":%lld,\"floored\":", ts ? (ts[0] == 'o' ? "ok" : "fail") : "none", at);
		if (fl) { trim(fl); sjson(&js, fl); } else sadd(&js, "null");
		sadd(&js, "}"); free(ts); free(fl); reply_json(r->fd, &js); return;
	}
	/* 1.4.4: the system volume (the sound server's default output, through /usr/lib/rudolf/hotkey, as the keys do):
	   GET volume; POST volume?set=N (0-100), ?muted=0|1 or ?step=up|down|mute */
	if (!strcmp(p, "volume")) {
		char cmd[96]; const char *v, *vk = "get", *va = NULL;   /* (vk, va: the same for the sound helper) */
		if (!post) snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey volume get 2>/dev/null");
		else if ((v = qparam(r->query, "set")) && *v && strspn(v, "0123456789") == strlen(v) && strlen(v) <= 3) { snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey volume set %s 2>/dev/null", v); vk = "set"; va = v; }
		else if ((v = qparam(r->query, "muted")) && (!strcmp(v, "0") || !strcmp(v, "1"))) { snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey volume muted %s 2>/dev/null", v); vk = "muted"; va = v; }
		else if ((v = qparam(r->query, "step")) && (!strcmp(v, "up") || !strcmp(v, "down") || !strcmp(v, "mute"))) { snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey volume %s >/dev/null 2>&1; /usr/lib/rudolf/hotkey volume get 2>/dev/null", v); vk = "step"; va = v; }
		else { reply_err(r->fd, 400, "set=0-100, muted=0|1 or step=up|down|mute"); return; }
		/* (1.6.1 Part 11: the same through the sound helper; a step, then get) */
		char *o = NULL;
		if (root_have("sound")) { const char *av[5] = { "sound", "volume", "get", NULL, NULL };
			if (!strcmp(vk, "set") || !strcmp(vk, "muted")) { av[2] = vk; av[3] = va; }
			else if (!strcmp(vk, "step")) { const char *st[] = { "sound", "volume", va, NULL }; if (root_ui_run(st, 0, NULL) == -2) av[0] = NULL; }
			if (av[0]) { int s2; o = root_net_out(av, NULL, 0, 0, &s2); if (s2 == -2) { free(o); o = NULL; } } }
		if (!o) o = run_out(cmd);
		trim(o); int lv = -1; char mu[8] = "";
		if (sscanf(o, "%d %7s", &lv, mu) < 1) { free(o); reply_err(r->fd, 503, "the sound server is not running"); return; }
		str js = {0}; sadd(&js, "{\"ok\":true,\"volume\":%d,\"muted\":%s}", lv, strcmp(mu, "muted") ? "false" : "true");
		free(o); reply_json(r->fd, &js); return;
	}
	/* 1.4.4: System Settings › Power and battery, through /usr/lib/rudolf/power: GET power/status; POST
	   power/set?KEY=VALUE&... (the script checks each key and value against its choices) */
	if (!strcmp(p, "power/status") || !strcmp(p, "power/set")) {
		if (access("/usr/lib/rudolf/power", X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no power settings"); return; }
		char cmd[700] = "/usr/lib/rudolf/power status 2>/dev/null";
		if (!strcmp(p, "power/set")) {
			if (!post) { reply_err(r->fd, 400, "use POST"); return; }
			const char *q = r->query ? r->query : ""; size_t n = strlen(q);
			if (!n || n > 400 || strspn(q, "abcdefghijklmnopqrstuvwxyz0123456789_=&") != n) { reply_err(r->fd, 400, "settings as key=value&..."); return; }
			snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/power set ");
			for (const char *c = q; *c; c++) { size_t l = strlen(cmd); if (l + 2 >= sizeof cmd) break; cmd[l] = *c == '&' ? ' ' : *c; cmd[l + 1] = 0; }
			strncat(cmd, " 2>/dev/null", sizeof cmd - strlen(cmd) - 1);
		}
		char *o = NULL;
		if (root_have("power")) {   /* (1.6.1 Part 11: the same settings as arguments, one each) */
			const char *av[40] = { "power", strcmp(p, "power/set") ? "status" : "set" }; int k = 2; char qq[420];
			if (!strcmp(p, "power/set")) { snprintf(qq, sizeof qq, "%s", r->query ? r->query : ""); char *sv = NULL; for (char *w = strtok_r(qq, "&", &sv); w && k < 39; w = strtok_r(NULL, "&", &sv)) av[k++] = w; }
			av[k] = NULL; int st; o = root_power_out(av, 0, &st); if (st == -2) { free(o); o = NULL; }
		}
		if (!o) o = run_out(cmd);
		trim(o);
		if (!o || o[0] != '{') { reply_err(r->fd, 500, "the power settings could not be read"); free(o); return; }
		if (strstr(o, "\"ok\":false")) { reply(r->fd, 400, "application/json", o, strlen(o), NULL); free(o); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	/* 1.4.4: brightness/step?d=up|down (the mouse wheel over the taskbar's brightness icon), as the keys */
	if (!strcmp(p, "brightness/step")) {
		const char *d = qparam(r->query, "d");
		if (!post || !d || (strcmp(d, "up") && strcmp(d, "down"))) { reply_err(r->fd, 400, "POST with d=up or down"); return; }
		char cmd[96]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/hotkey brightness %s 2>/dev/null", d);
		char *o = NULL; if (root_have("power")) { const char *av[] = { "power", "brightness-step", d, NULL }; int st; o = root_power_out(av, 0, &st); if (st == -2) { free(o); o = NULL; } }   /* (1.6.1 Part 11) */
		if (!o) o = run_out(cmd);
		trim(o); int lv = atoi(o);
		if (!strcmp(o, "none") || !*o) { free(o); reply_err(r->fd, 404, "this screen has no adjustable backlight"); return; }
		str js = {0}; sadd(&js, "{\"ok\":true,\"brightness\":%d}", lv); free(o); reply_json(r->fd, &js); return;
	}
	/* 1.6.0 (plan Part 19): where this build comes from (origin.h), and the Library it uses (rpk-sources' first) */
	if (!strcmp(p, "origin")) {
		str js = {0}; sadd(&js, "{\"ok\":true,\"repo\":"); sjson(&js, origin_get("repo")); sadd(&js, ",\"repo_id\":"); sjson(&js, origin_get("repo_id"));
		sadd(&js, ",\"pages\":"); sjson(&js, origin_get("pages")); sadd(&js, ",\"official\":%s,\"library\":", strcmp(origin_get("repo"), OFFICIAL_REPO) ? "false" : "true");
		char *ls = slurp("/etc/rudolf/rpk-sources", NULL), lib[300] = "";
		for (char *sv = NULL, *l = ls ? strtok_r(ls, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) { while (*l == ' ') l++; if (!strncmp(l, "https://", 8)) { snprintf(lib, sizeof lib, "%s", l); break; } }
		free(ls); { size_t n = strlen(lib); while (n && (lib[n - 1] == '/' || lib[n - 1] == ' ')) lib[--n] = 0; }
		sjson(&js, lib); sadd(&js, "}"); reply_json(r->fd, &js); return;
	}
	/* 1.4.4: idle: milliseconds since the last input of any kind, from any device (rudolf-display), so the screen saver
	   and the screen-off time count input in games and Linux apps too */
	if (!strcmp(p, "idle")) {
		long long last = disp_ll("input-ms", -1); struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t);
		long long now = t.tv_sec * 1000LL + t.tv_nsec / 1000000;
		str js = {0}; if (last < 0) sadd(&js, "{\"ok\":true,\"idle\":null}"); else sadd(&js, "{\"ok\":true,\"idle\":%lld}", now > last ? now - last : 0);
		reply_json(r->fd, &js); return;
	}
	if (!strcmp(p, "brightness")) {
		char bl[256], f[300];
		char *v = qparam(r->query, "value");
		if (!backlight_dir(bl, sizeof bl)) { reply_err(r->fd, 404, "this screen has no adjustable backlight"); return; }
		if (!v) {   /* 1.4.4: GET brightness: the level now, 0-100 (the taskbar's brightness icon) */
			snprintf(f, sizeof f, "%s/max_brightness", bl); long long mx = read_ll(f, 1);
			snprintf(f, sizeof f, "%s/brightness", bl); long long cur = read_ll(f, 0);
			str js = {0}; sadd(&js, "{\"ok\":true,\"brightness\":%lld}", mx > 0 ? (cur * 100 + mx / 2) / mx : 0); reply_json(r->fd, &js); return;
		}
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		snprintf(f, sizeof f, "%s/max_brightness", bl);
		long long mx = read_ll(f, 100), val = atoll(v) * mx / 100;
		if (val < mx / 20) val = mx / 20;
		char b[32]; snprintf(b, sizeof b, "%lld", val);
		snprintf(f, sizeof f, "%s/brightness", bl);
		{ const char *av[] = { "power", "backlight", b, NULL }; int st = root_have("power") ? root_power(av, NULL, 0) : -2;   /* (1.6.1 Part 11) */
		  if (st == -2) st = write_str(f, b);
		  if (st) reply_err(r->fd, 500, "could not set brightness"); else reply_ok(r->fd, "ok"); }
		return;
	}
	if (!strncmp(p, "duel/", 5)) { api_duel(r, p + 5, post); return; }   /* 1.6.2 (plan-1.6.2 Part 30: GET status and find too) */
	if (!strncmp(p, "scan/", 5)) { api_scan(r, p + 5, post); return; }   /* 1.6.2 (plan-1.6.2 Part 34: GET find and caps too) */
	/* (1.6.3, N39) these answer GETs too (keyring/list, oracle/pw/list, sysext/status, gpu/driver and its licence, game/status),
	   each refusing its actions without POST itself: after the line below, every GET of theirs was answered 400 "use POST" */
	if (!strncmp(p, "keyring/", 8)) { api_keyring(r, p + 8, post); return; }   /* 1.6.0 (plan Part 14) */
	if (!strncmp(p, "oracle/saved/", 13)) { api_saved(r, p + 13, post); return; }   /* 1.6.3 (plan-1.6.3 Part 20, item 7) */
	if (!strcmp(p, "rapp/net") || !strncmp(p, "rapp/net/", 9)) { api_rappnet(r, p[8] ? p + 9 : "", post); return; }   /* 1.6.3 (plan-1.6.3 Part 20, item 6) */
	if (!strncmp(p, "oracle/pw/", 10)) { api_webpw(r, p + 10, post); return; }   /* 1.6.3 (plan-1.6.3 Part 7): Oracle's passwords */
	if (!strcmp(p, "oracle/inpage")) { api_owm(r, post); return; }   /* 1.6.3 (plan-1.6.3 Part 5): its websites' mount (GET: its state) */
	if (!strcmp(p, "oracle/ext")) { api_exw_list(r, post); return; }      /* 1.6.3 (plan-1.6.3 Part 7, step 3): the extensions a Chromium window allows */
	if (!strcmp(p, "oracle/extwin")) { api_exw_open(r, post); return; }   /* (and the window itself) */
	if (!strncmp(p, "sysext/", 7)) { api_sysext(r, p + 7, post); return; }   /* 1.6.0 (plan Part 13) */
	if (!strcmp(p, "gpu/driver") || !strncmp(p, "gpu/driver/", 11)) { api_gpudriver(r, p[10] ? p + 11 : "", post); return; }   /* 1.6.1 (plan-1.6.1 Part 19) */
	if (!strncmp(p, "game/", 5)) { api_game(r, p + 5, post); return; }   /* 1.6.1 (plan-1.6.1 Part 19) */
	/* 1.6.3 (the hardware session's follow-up to N39): the reads that live below this line, each one exact, pass it as GETs, so
	   their own code answers them as it always meant to -- the page asks each of them with a GET (sec50.js accounts/users,
	   sysupd25.js sys/stable, usbprint60.js print/usb, oneapp59.js orawin/session and torwin/session, oracle58.js web/fedcm,
	   settings25.js audio, mictest59.js audio/mics, blitzdiag57.js ai/facts), and each was answered 400 "use POST" here. Only
	   these names, and "audio" only without card= (which chooses the sound card): every action stays POST only. */
	if (!post) {
		static const char *const reads[] = { "accounts/users", "sys/stable", "print/usb", "orawin/session", "torwin/session", "web/fedcm", "audio/mics", "ai/facts", "install/beside-plan", "install/grow-plan", "install/shrink-plan", "crypt/status", "debian/services", NULL };   /* (install/beside-plan: 1.6.3 Part 12, a dry run that writes nothing) */
		int rd_ok = 0;
		for (int i = 0; reads[i]; i++) if (!strcmp(p, reads[i])) rd_ok = 1;
		if (!strcmp(p, "audio") && !qparam(r->query, "card")) rd_ok = 1;
		/* 1.6.3 (the owner's ThinkPad, 2026-12-04: the native Settings' "could not be read (HTTP 400)"): lsync's GET (one value of the page's
		   storage copy, 1.6.0 Part 12) has been below this line since it was added, so every read of it on a real computer was answered
		   400 "use POST": the native Settings took the account's settings as none (and saved its one change over all of them), the native
		   shell's quick settings and title-bar colours were never read, Oracle's pages fell back to their own older copy. It passes as a
		   read now; the accounts' own record (bd95user: the password hashes, the sealed file keys) and the password vault are not given
		   by it (api_lsync_get), as desktop/accounts gives no hash */
		if (!strcmp(p, "lsync")) rd_ok = 1;
		if (!rd_ok) { reply_err(r->fd, 400, "use POST"); return; }
	}
	/* ---- actions ---- */
	if (!strcmp(p, "proc/end")) { api_proc_end(r); return; }
	if (!strcmp(p, "service/restart")) { api_service(r); return; }
	if (!strcmp(p, "power")) {
		char *a = qparam(r->query, "action");
		if (!a) { reply_err(r->fd, 400, "action?"); return; }
		/* 1.5.3: not in the middle of a job that leaves a drive or the system half-written when cut off (force=1:
		   anyway). Twice a USB stick was left with an empty system: Restart was pressed while Make a USB stick ran,
		   after it had made the stick's RUDOLFDATA and before it copied the system. */
		char *fo = qparam(r->query, "force");
		if (!(fo && !strcmp(fo, "1")) && job_running()) {
			static const char *risky[][2] = {{"mkstick", "making a Rudolf OS USB stick"}, {"install", "installing Rudolf OS on a drive"},
				{"bootfiles", "writing new boot files"}, {"keepfiles", "setting up a drive to keep your files"},
				{"system-update", "updating the system"}, {"vault", "encrypting or decrypting your files"},
				{"format", "formatting a drive"}};   /* (1.6.3 Part 16) */
			char *jn = slurp(RUN "/job.name", NULL); if (jn) jn[strcspn(jn, "\n")] = 0;
			for (size_t i = 0; jn && i < sizeof risky / sizeof risky[0]; i++) if (!strcmp(jn, risky[i][0])) {
				char m[200]; snprintf(m, sizeof m, "busy: Rudolf OS is still %s. Wait until it says it is finished: stopping it now would leave it half done.", risky[i][1]);
				free(jn); reply_err(r->fd, 409, m); return;
			}
			free(jn);
		}
		if (!strcmp(a, "suspend")) {
			/* wake=N (1-60, 1.2.5's hardware check): the real-time clock wakes the computer after N seconds */
			char *w = qparam(r->query, "wake"); int ws = w ? atoi(w) : 0;
			if (ws > 0 && ws <= 60) { char b[24]; snprintf(b, sizeof b, "%d", ws); const char *av[] = { "power", "wakealarm", b, NULL }; int wr = root_have("power") ? root_power(av, NULL, 0) : -2;   /* (1.6.1 Part 11) */
				if (wr == -2) { write_str("/sys/class/rtc/rtc0/wakealarm", "0"); snprintf(b, sizeof b, "+%d", ws); wr = write_str("/sys/class/rtc/rtc0/wakealarm", b); }
				if (wr) { reply_err(r->fd, 409, "this computer cannot wake itself (no wake alarm)"); return; } }
			reply_ok(r->fd, "suspending"); sync(); sleep_now(ws); return;
		}
		if (strcmp(a, "poweroff") && strcmp(a, "reboot")) { reply_err(r->fd, 400, "unknown action"); return; }
		reply_ok(r->fd, a);
		/* 1.4.5: /usr/lib/rudolf/shutdown closes every app at once (the desktop's Chromium gets up to 5 s, not 25),
		   makes the data partition read-only and logs each step's time (t: the desktop's own steps) */
		char *t = qparam(r->query, "t"), cmd[400];
		/* (1.6.1 Part 11: by the power helper, which does all of what follows; it returns only if it could not start) */
		{ int tok = t && strspn(t, "abcdefghijklmnopqrstuvwxyz0123456789=,") == strlen(t) && strlen(t) <= 200;
		  const char *av[] = { "power", strcmp(a, "reboot") ? "off" : "reboot", tok ? t : NULL, NULL };
		  if (root_have("power") && root_power(av, NULL, 0) != -2) return; }
		snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/shutdown %s '%.200s' >" RUN "/shutdown.out 2>&1", a, t && strspn(t, "abcdefghijklmnopqrstuvwxyz0123456789=,") == strlen(t) ? t : "");
		if (!access("/usr/lib/rudolf/shutdown", X_OK)) run(cmd);
		/* if it could not finish (or is missing): as before 1.4.5 */
		write_str(RUN "/power", a);
		run("pkill -KILL -f '/opt/chromium/chrome' >/dev/null 2>&1");
		sync();
		run("umount -a -r 2>/dev/null");
		reboot(!strcmp(a, "reboot") ? RB_AUTOBOOT : RB_POWER_OFF);
		return;
	}
	if (!strncmp(p, "native/", 7)) { api_native(r, p + 7); return; }
	if (!strncmp(p, "pkg/", 4)) { api_pkg(r, p + 4); return; }
	if (!strncmp(p, "print/", 6)) { api_print(r, p + 6); return; }
	if (!strcmp(p, "apps/hold") || !strcmp(p, "apps/release") || !strcmp(p, "apps/held")) { api_wshold(r, p + 5, post); return; }   /* 1.6.3 Part 29, item 5 */
	if (!strncmp(p, "apps/", 5)) { api_apps(r, p + 5); return; }
	if (!strncmp(p, "debian/", 7)) { api_debian(r, p + 7); return; }
	if (!strncmp(p, "ai/", 3)) { api_ai(r, p + 3); return; }
	if (!strncmp(p, "games/", 6)) { api_games(r, p + 6); return; }
	if (!strncmp(p, "term/", 5)) { api_term(r, p + 5); return; }
	if (!strncmp(p, "portal/", 7)) { api_portal(r, p + 7); return; }
	if (!strncmp(p, "web/", 4)) { api_web(r, p + 4); return; }
	if (!strncmp(p, "torwin/", 7)) { api_torwin(r, p + 7, !strcmp(r->method, "POST")); return; }
	if (!strncmp(p, "orawin/", 7)) { api_orawin(r, p + 7, !strcmp(r->method, "POST")); return; }   /* (1.6.0 Part 22: Standard's Oracle encrypted) */   /* (1.5.9, 16.2: Oracle's Tor windows on Standard) */
	if (!strncmp(p, "sys/", 4)) {
		const char *w = p + 4;
		if (access(RU_BIN, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS has no system updates"); return; }
		if (!strcmp(w, "check") || !strcmp(w, "download")) {
			if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
			const char *av[] = { "updates", w, NULL }; root_job("system-update", av); reply_ok(r->fd, "started"); return;
		}
		/* 1.6.3 (docs/plan-1.6.3.md Part 19, item 2): POST sys/anyway, "Update anyway, using the open driver until it is
		   ready": the update held for want of a system extension's build (sys/status's "held") downloaded without it, as a
		   job like sys/download (which needs no administrator either); nothing from the page but the request */
		if (!strcmp(w, "anyway") && post) {
			if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
			const char *aa[] = { "updates", "anyway", NULL }; char *o = root_out(aa, 1);
			if (!o || strstr(o, "No update is held")) { reply_err(r->fd, 409, "no update is held"); free(o); return; } free(o);
			const char *av[] = { "updates", "download", NULL }; root_job("system-update", av); reply_ok(r->fd, "started"); return;
		}
		if (!strcmp(w, "rollback")) { const char *av[] = { "updates", "rollback", NULL }; char *o = root_out(av, 1); reply_ok(r->fd, o); free(o); return; }
		/* 1.6.0 (the owner, 2026-11-16): Roll back to the last stable version. GET sys/stable: what it would do here (the last
		   stable release from what the last check saw, whether this system is one, and whether that release reads this
		   computer's data); POST sys/tostable: a job, only with an administrator's name and password, checked here (the
		   body: {"n":ADMIN,"p":PASSWORD}), as Get beta versions */
		if (!strcmp(w, "stable") && !post) {
			const char *av[] = { "updates", "stable-info", NULL }; char *o = root_out(av, 0);
			if (!o || o[0] != '{') { reply_err(r->fd, 404, "this Rudolf OS cannot go back to a stable release"); free(o); return; }
			reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
		}
		/* 1.6.0 ("Before stable" 15): Settings › Update and recovery. POST sys/startup-check: the drive's start-up checked (its
		   partition table, its EFI system partition and files, the firmware's entry for it, which is put right: the rescue
		   for a computer whose entry names start-up files no longer there); what was found and changed, as text. POST
		   sys/startup-files: the official start-up files of the running release put back, file by file into the existing
		   EFI system partition (a job: espcheck repair, bootfiles.sh files; only on mains power or above 50 %). Both only
		   with an administrator's name and password (the body: {"n":ADMIN,"p":PASSWORD}). Nothing else writes them. */
		if ((!strcmp(w, "startup-check") || !strcmp(w, "startup-files")) && post) {
			char *an = NULL, *ap = NULL, why[200] = "";
			if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
			int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
			dfree_secret(ap);
			if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
			if (live) { free(an); reply_err(r->fd, 409, "Rudolf OS is not installed on a drive here"); return; }
			if (job_running()) { free(an); reply_err(r->fd, 409, "another task is still running"); return; }
			if (!strcmp(w, "startup-check")) {
				health_add("boot", "the start-up of this drive checked, asked by %.80s", an); free(an);
				char *o = run_out("/usr/lib/rudolf/bootfiles.sh rescue 2>&1; echo \"exit=$?\"");
				str s = {0}; sadd(&s, "{\"ok\":true,\"report\":"); sjson(&s, o ? o : ""); sadd(&s, "}"); free(o); reply_json(r->fd, &s); return;
			}
			char *sl = slurp("/etc/rudolf/slot", NULL); if (sl) trim(sl);
			/* 1.6.3 (docs/plan-1.6.3.md Part 13, item 6; the Dell Latitude 5400): on a computer whose handovers to an installed
			   system never arrive (os/system/no-handover, written by the start-up), the start-up files are made those of the
			   system that is to start: the update waiting, else the installed one, so that it starts with no handover */
			if (!access(PERSIST "/os/system/no-handover", F_OK)) {
				char *stt = slurp(PERSIST "/os/system/state", NULL), nx[8] = "", gd[8] = "", *f;
				if (stt && (f = strstr(stt, "next="))) sscanf(f + 5, "%7[a-z]", nx);
				if (stt && (f = strstr(stt, "good="))) sscanf(f + 5, "%7[a-z]", gd);
				free(stt); const char *w = (!strcmp(nx, "a") || !strcmp(nx, "b")) ? nx : gd;
				if (!strcmp(w, "a") || !strcmp(w, "b")) { free(sl); sl = strdup(w); }
			}
			if (!sl || (strcmp(sl, "a") && strcmp(sl, "b") && strcmp(sl, "r"))) { free(sl); free(an); reply_err(r->fd, 409, "this system is not an installed release (a slot): its start-up files come from its release"); return; }
			health_add("boot", "the official start-up files put back, asked by %.80s", an); free(an);
			char c2[200]; snprintf(c2, sizeof c2, "ESP_TRIES=2 ESP_WAIT=10 /usr/lib/rudolf/espcheck repair %s", sl); free(sl);
			start_job("bootfiles", c2); reply_ok(r->fd, "started"); return;
		}
		if (!strcmp(w, "tostable") && post) {
			char *an = NULL, *ap = NULL, why[200] = "";
			if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
			int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
			dfree_secret(ap);
			if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
			if (job_running()) { free(an); reply_err(r->fd, 409, "another task is still running"); return; }
			health_add("update", "rolling back to the last stable version, asked by %.80s", an); free(an);
			{ const char *av[] = { "updates", "to-stable", NULL }; root_job("system-update", av); } reply_ok(r->fd, "started"); return;
		}
		/* 1.5.9 (plan 8.5): Return to official Rudolf OS (keep or erase); a job (it may download the official release).
		   The desktop asks an administrator's password first */
		if (!strcmp(w, "return")) {
			const char *e = qparam(r->query, "erase");
			if (job_running()) { reply_err(r->fd, 409, "another task is still running"); return; }
			const char *av[] = { "updates", "return-official", e && !strcmp(e, "1") ? "erase" : "keep", NULL };
			root_job("system-update", av); reply_ok(r->fd, "started"); return;
		}
		/* 1.6.0 (plan-1.6.1 Part 16, moved to 1.6.0): Settings' "Check this address": whether it is set up, and whose key */
		if (!strcmp(w, "urlcheck")) {
			const char *v = qparam(r->query, "url"); if (!v || strncmp(v, "https://", 8) || strlen(v) > 500) { reply_err(r->fd, 400, "url=https://…"); return; }
			for (const char *c = v; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("/:._-~%+", *c)) { reply_err(r->fd, 400, "bad character"); return; }
			const char *av[] = { "updates", "check-url", v, NULL }; char *o = root_out(av, 0);
			if (!o || *o != '{') { reply_err(r->fd, 502, o && *o ? o : "the address could not be checked"); free(o); return; }
			str s2 = {0}; sadd(&s2, "%s", o); free(o); reply_json(r->fd, &s2); return;
		}
		if (!strcmp(w, "set")) {
			const char *k = qparam(r->query, "k"); char kk[8]; snprintf(kk, sizeof kk, "%s", k ? k : "");
			const char *v = qparam(r->query, "v"); if (!v) v = "";
			if (strcmp(kk, "url") && strcmp(kk, "auto")) { reply_err(r->fd, 400, "k is url or auto"); return; }
			/* (1.6.0, Part 16, the owner: "whatever the set update address is written as by the computer's admin-level user":
			   the address only with an administrator's name and password, checked here) */
			if (!strcmp(kk, "url")) {
				char *an = NULL, *ap = NULL, why[200] = "";
				if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
				int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1; dfree_secret(ap);
				if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
				health_add("update", "the update address was set to %.300s by %.80s", *v ? v : "(this build's own)", an); free(an);
			}
			for (const char *c = v; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("/:._-~%+", *c)) { reply_err(r->fd, 400, "bad character"); return; }
			/* 1.6.0: the official beta address only through Get beta versions (an administrator's password, below) */
			char ob[260]; snprintf(ob, sizeof ob, "%s/beta", origin_get("pages") + 8);   /* (and a fork's own beta: origin.h) */
			if (!strcmp(kk, "url") && (strstr(v, "merciless146.github.io/RudolfOS/beta") || strstr(v, ob))) { reply_err(r->fd, 403, "turn on Get beta versions instead (it needs an administrator's name and password)"); return; }
			const char *av[] = { "updates", "set", kk, v, NULL };
			char *o = root_out(av, 1); if (o && *o) { reply_err(r->fd, 400, o); free(o); return; } free(o); reply_ok(r->fd, "saved"); return;
		}
		/* 1.6.0 (owner, 2026-11-15): Get beta versions, opt-in. On: an administrator's name and password, checked here
		   (the body: {"n":ADMIN,"p":PASSWORD}). Off: nothing is needed, and the next update brings the latest stable
		   release (rudolf-update set channel stable). */
		if (!strcmp(w, "beta") && !strcmp(r->method, "POST")) {
			const char *on = qparam(r->query, "on"); int want = on && *on == '1';
			if (want) {
				char *an = NULL, *ap = NULL, why[200] = "";
				if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
				int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
				dfree_secret(ap);
				if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
				const char *av[] = { "updates", "set", "channel", "beta", NULL }; char *o = root_out(av, 1);
				health_add("security", "beta versions were turned on by %.80s", an); free(an);
				reply_ok(r->fd, o && *o ? o : "beta versions are on"); free(o); return;
			}
			const char *av[] = { "updates", "set", "channel", "stable", NULL }; char *o = root_out(av, 1);
			health_add("security", "beta versions were turned off: the next update brings the latest stable release");
			reply_ok(r->fd, o && *o ? o : "beta versions are off"); free(o); return;
		}
		if (!strcmp(w, "developer")) { api_sysdev(r); return; }
		reply_err(r->fd, 404, "unknown update action"); return;
	}
	if (!strcmp(p, "accounts/users")) { api_account_users(r); return; }   /* 1.5.9 (15.3) */
	if (!strcmp(p, "accounts/newpw")) { api_newpw(r); return; }   /* 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): a new password measured (rudolfd-fresh.inc) */
	if (!strcmp(p, "lsync")) {
		/* 1.6.0 (the native desktop): one value of the copy (GET lsync?key=K: Oracle's page in Chromium taking a setting the WebKit
		   windows saved), and the keys a page changed put into it (part: rudolfd-desktop.inc dls_merge) */
		if (!strcmp(r->method, "GET")) { char *k = qparam(r->query, "key"); if (!k || !*k || strlen(k) > 200) { reply_err(r->fd, 400, "key"); return; } api_lsync_get(r, k); return; }
		if (r->blen < 2 || r->blen > (16u << 20) || r->body[0] != '{' || r->body[r->blen - 1] != '}') { reply_err(r->fd, 400, "bad data"); return; }
		if (lsync_part(r->body)) { lsync_merge(r); return; }
		/* 1.6.4 (Part 12, step 2: rudolfd-fresh.inc): a change to the accounts' record is kept only with the permission it needs;
		   without it the rest is saved and the record kept as it was, numbered past the page's */
		const char *nd = dj_get(r->body, "data"); if (!nd || *dj_ws(nd) != '{' || !dj_end(nd, 0)) { reply_err(r->fd, 400, "bad data"); return; }
		char lk[300]; snprintf(lk, sizeof lk, "%s.lock", desk_ls); int lf = open(lk, O_RDWR | O_CREAT | O_CLOEXEC, 0600); if (lf >= 0) flock(lf, LOCK_EX);
		char *oldf = slurp(desk_ls, NULL); const char *od = oldf ? dj_get(oldf, "data") : NULL;
		char fname[40] = "", fwhy[240] = ""; int hold = !fresh_acct(r, od, dj_get(nd, "bd95user"), fname, fwhy, sizeof fwhy);
		str hb = {0}; double hg = 0;
		if (hold) {
			double og = oldf ? dj_num(dj_get(oldf, "gen"), 0) : 0, pg = dj_num(dj_get(r->body, "gen"), 0); hg = (og > pg ? og : pg) + 1;
			sadd(&hb, "{\"gen\":%.0f,\"data\":{", hg); dls_mg m = { &hb, 0, "{}", NULL, 1 };
			const char *ov = od ? dj_get(od, "bd95user") : NULL;
			dj_members(nd, dls_put, &m);
			if (ov) { sadd(&hb, "%s\"bd95user\":", m.n++ ? "," : ""); dj_raw(&hb, ov, "\"\""); }
			sadd(&hb, "}}");
		}
		free(oldf);
		const char *wb = hold ? hb.b : r->body; size_t wl = hold ? hb.n : r->blen;
		char tp[300]; snprintf(tp, sizeof tp, "%s.tmp", desk_ls);
		int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0600);
		if (f < 0 || write(f, wb, wl) != (ssize_t)wl || fsync(f)) { if (f >= 0) close(f); unlink(tp); free(hb.b); if (lf >= 0) close(lf); reply_err(r->fd, 500, "could not save"); return; }
		close(f); free(hb.b);
		if (rename(tp, desk_ls)) { if (lf >= 0) close(lf); reply_err(r->fd, 500, "could not save"); return; }
		if (lf >= 0) close(lf);
		au_sync();   /* 1.5.9 (15.3): a Linux user for each account, made and removed with it */
		tz_follow();   /* (1.6.4: the clock's time zone is the system's: rudolfd-desktop.inc) */
		if (hold) { fresh_acct_reply(r, hg, fname, fwhy); return; }
		reply_ok(r->fd, "saved"); return;
	}
	if (!strcmp(p, "clientlog")) {   /* desktop errors, kept for the Event Viewer and diagnostics */
		struct stat st;
		/* (1.6.0, plan Part 15: kept on the disk for each start, rudolf-init's link into var/log/starts/0: past 256 KB the
		   first half goes, through the link, instead of the file being renamed away from it) */
		struct stat ls;
		if (!stat(RUN "/page.log", &st) && st.st_size > 262144) {
			if (!lstat(RUN "/page.log", &ls) && S_ISLNK(ls.st_mode)) { size_t n = 0; char *c = slurp(RUN "/page.log", &n);
				if (c && n > 131072) { int t = open(RUN "/page.log", O_WRONLY | O_TRUNC); if (t >= 0) { if (write(t, c + n - 131072, 131072) < 0) {} close(t); } }
				free(c); }
			else rename(RUN "/page.log", RUN "/page.log.1");
		}
		int f = open(RUN "/page.log", O_WRONLY | O_CREAT | O_APPEND, 0600);
		if (f >= 0) { size_t n = r->blen > 4096 ? 4096 : r->blen; if (n && write(f, r->body, n) < 0) {} if (write(f, "\n", 1) < 0) {} close(f); }
		reply_ok(r->fd, "ok"); return;
	}
	if (!strcmp(p, "net/dhcp")) {
		char *i = qparam(r->query, "if");
		if (!safe_word(i, 16)) { reply_err(r->fd, 400, "bad interface"); return; }
		char cmd[256]; snprintf(cmd, sizeof cmd, "ip link set %s up; udhcpc -i %s -n -q -t 5 -O 43 -s /usr/lib/rudolf/udhcpc.sh >/dev/null 2>&1", i, i);
		const char *av[] = { "network", "dhcp", i, NULL }; int st = root_have("network") ? root_net(av, 1) : -2;   /* (1.6.1 Part 11) */
		if (st == -2) st = run(cmd);
		if (st) reply_err(r->fd, 500, "no DHCP answer on this network"); else reply_ok(r->fd, "connected");
		return;
	}
	if (!strcmp(p, "net/static")) {
		char i[20] = "", a[64] = "", g[64] = "", d[64] = "";
		char *x;
		if ((x = qparam(r->query, "if"))) snprintf(i, sizeof i, "%s", x);
		if ((x = qparam(r->query, "addr"))) snprintf(a, sizeof a, "%s", x);
		if ((x = qparam(r->query, "gw"))) snprintf(g, sizeof g, "%s", x);
		if ((x = qparam(r->query, "dns"))) snprintf(d, sizeof d, "%s", x);
		if (!safe_word(i, 16) || !*a || strspn(a, "0123456789./") != strlen(a) || strspn(g, "0123456789.") != strlen(g) || strspn(d, "0123456789.") != strlen(d)) { reply_err(r->fd, 400, "bad address"); return; }
		char cmd[512];
		snprintf(cmd, sizeof cmd, "ip addr flush dev %s && ip addr add %s dev %s && ip link set %s up%s%s%s", i, a, i, i, *g ? " && ip route replace default via " : "", g, "");
		const char *av[] = { "network", "static", i, a, g, d, NULL }; int rc = root_have("network") ? root_net(av, 0) : -2;   /* (1.6.1 Part 11: the name server too) */
		if (rc != -2) { if (rc) reply_err(r->fd, 500, "could not apply the address"); else reply_ok(r->fd, "applied"); return; }
		rc = run(cmd);
		if (*d) { char rs[96]; snprintf(rs, sizeof rs, "nameserver %s\n", d); write_str("/etc/resolv.conf", rs); }
		if (rc) reply_err(r->fd, 500, "could not apply the address"); else reply_ok(r->fd, "applied");
		return;
	}
	if (!strncmp(p, "wifi/", 5)) { api_wifi(r, p + 5); return; }
	if (!strcmp(p, "keyboard")) {
		char *l = qparam(r->query, "layout"), *v = qparam(r->query, "variant");
		if (!safe_word(l, 16) || (v && *v && !safe_word(v, 24))) { reply_err(r->fd, 400, "bad layout"); return; }
		char cmd[200]; snprintf(cmd, sizeof cmd, "DISPLAY=:0 setxkbmap -layout %s%s%s", l, v && *v ? " -variant " : "", v && *v ? v : "");
		const char *av[] = { "screen", "keyboard", l, v && *v ? v : NULL, NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		if (root_ui_run(av, 1, cmd)) reply_err(r->fd, 500, "unknown layout"); else reply_ok(r->fd, "layout set");
		return;
	}
	if (!strcmp(p, "pointer")) {
		char *sp = qparam(r->query, "speed"); double s = sp ? atof(sp) : 1;
		char *ac = qparam(r->query, "accel"); double a = ac ? atof(ac) : 1;
		/* touchpad: tap to click, natural (reversed) scrolling, ignore the touchpad while typing */
		char *tp = qparam(r->query, "tap"), *na = qparam(r->query, "natural"), *ty = qparam(r->query, "typing");
		int tap = tp ? atoi(tp) != 0 : 1, nat = na ? atoi(na) != 0 : 0, typ = ty ? atoi(ty) != 0 : 1;
		if (s < 0.2) s = 0.2; if (s > 5) s = 5; if (a < 1) a = 1; if (a > 3) a = 3;
		char b[64]; snprintf(b, sizeof b, "%.3f %.3f %d %d %d\n", s, a, tap, nat, typ); write_str(RUN "/pointer", b);
		reply_ok(r->fd, "ok"); return;
	}
	/* 2026-11-14: GET audio/mics: the microphones (Settings' list); POST audio/mic?name=SOURCE: the default one */
	if (!strcmp(p, "audio/mics") && !post) {
		const char *av[] = { "sound", "mics", NULL }; char *o = root_ui_out(av, 0, "/usr/lib/rudolf/sound mics 2>/dev/null"); str js = {0}; sadd(&js, "{\"ok\":true,\"mics\":["); int first = 1;   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		if (o) for (char *l = strtok(o, "\n"); l; l = strtok(NULL, "\n")) { char *t1 = strchr(l, '\t'); if (!t1) continue; *t1++ = 0; char *t2 = strchr(t1, '\t'); if (!t2) continue; *t2++ = 0;
			sadd(&js, "%s{\"name\":", first ? "" : ","); sjson(&js, l); sadd(&js, ",\"desc\":"); sjson(&js, t1); sadd(&js, ",\"default\":%s}", *t2 == '1' ? "true" : "false"); first = 0; }
		sadd(&js, "]}"); free(o); reply_json(r->fd, &js); return;
	}
	if (!strcmp(p, "audio/mic") && post) {
		char *n = qparam(r->query, "name");
		if (!n || !*n || strlen(n) > 200 || strspn(n, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._:-") != strlen(n)) { reply_err(r->fd, 400, "bad microphone"); return; }
		char cmd[300]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/sound mic '%s' >>" RUN "/sound.log 2>&1", n);
		const char *av[] = { "sound", "mic-default", n, NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
		if (root_ui_run(av, 0, cmd)) { reply_err(r->fd, 409, "that microphone could not be chosen"); return; }
		reply_ok(r->fd, "microphone chosen"); return;
	}
	if (!strcmp(p, "audio")) {
		char *c = qparam(r->query, "card");
		if (c) {
			if (strspn(c, "0123456789") != strlen(c) || !*c) { reply_err(r->fd, 400, "bad card"); return; }
			char b[128]; snprintf(b, sizeof b, "defaults.pcm.card %s\ndefaults.ctl.card %s\n", c, c);
			const char *cav[] = { "sound", "card", c, NULL };   /* (1.6.1 Part 11: rudolfd-rootscreen.inc) */
			if (root_ui_run(cav, 0, NULL) == -2) {
			write_str("/etc/asound.conf", b);
			mkdir(PERSIST "/etc", 0755);
			if (!live) write_str(PERSIST "/etc/asound.conf", b);
			}
			/* with the sound server running, switch its default output; otherwise the browser
			   must restart to pick up the new ALSA default */
			char cmd[96]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/sound default %s >/dev/null 2>&1", c);
			const char *dav[] = { "sound", "default", c, NULL };
			if (!access("/run/user/1000/pulse/native", F_OK) && !root_ui_run(dav, 0, cmd)) { reply_ok(r->fd, "sound card selected"); return; }
			restart_browser();
			reply_ok(r->fd, "sound card selected; Rudolf OS restarts its browser"); return;
		}
		char *cards = slurp("/proc/asound/cards", NULL), *pcm = slurp("/proc/asound/pcm", NULL);
		/* 1.5.4: and which devices play and which record ("CC-DD: name : name : playback 1 : capture 1"), so Settings
		   offers only cards that play as outputs, and lists the microphones (an AMD ACP card records only) */
		str s = {0}; sadd(&s, "{\"ok\":true,\"cards\":"); sjson(&s, cards ? cards : ""); sadd(&s, ",\"pcm\":"); sjson(&s, pcm ? pcm : ""); sadd(&s, "}");
		free(cards); free(pcm); reply_json(r->fd, &s); return;
	}
	if (!strcmp(p, "proxy")) {
		char *sv = qparam(r->query, "server");
		if (sv && *sv && (strlen(sv) > 200 || strpbrk(sv, " ;'\"`$\\|&<>"))) { reply_err(r->fd, 400, "bad proxy"); return; }
		write_str(RUN "/proxy", sv ? sv : "");
		if (!live) write_str(PERSIST "/proxy", sv ? sv : "");
		restart_browser(); reply_ok(r->fd, "proxy saved; the browser restarts"); return;
	}
	if (!strcmp(p, "time")) {
		char *e = qparam(r->query, "epoch");
		if (!e) { reply_err(r->fd, 400, "epoch?"); return; }
		struct timeval tv = { atoll(e) / 1000, (atoll(e) % 1000) * 1000 };
		{ const char *av[] = { "power", "clock-set", e, boot_windows() ? "windows" : NULL, NULL }; int st = root_have("power") ? root_power(av, NULL, 0) : -2;   /* (1.6.1 Part 11) */
		  if (st != -2) { if (st) { reply_err(r->fd, 500, "could not set the clock"); return; } reply_ok(r->fd, "clock set"); return; } }
		if (settimeofday(&tv, NULL)) { reply_err(r->fd, 500, "could not set the clock"); return; }
		run("hwclock -w -u >/dev/null 2>&1"); reply_ok(r->fd, "clock set"); return;
	}
	if (!strcmp(p, "update")) {
		if (live) { reply_err(r->fd, 400, "updates need an installed system or a data partition"); return; }
		if (r->blen < 100000 || !memmem(r->body, r->blen > 4096 ? 4096 : r->blen, "<html", 5)) { reply_err(r->fd, 400, "this is not a Rudolf OS page"); return; }
		/* 1.6.1: by the updates helper (rudolfd-root.inc), the page on its standard input (a file in memory) */
		int mf = memfd_create("rudolf-page", MFD_CLOEXEC), nul = root_null();
		int okw = mf >= 0 && write(mf, r->body, r->blen) == (ssize_t)r->blen && lseek(mf, 0, SEEK_SET) == 0;
		const char *av[] = { "updates", "page-install", NULL };
		int rc = okw ? root_call(av, mf, nul >= 0 ? nul : 1, 2) : -1; if (mf >= 0) close(mf); if (nul >= 0) close(nul);
		if (rc) { reply_err(r->fd, 500, "could not save the update"); return; }
		reply_ok(r->fd, "update installed; restart to use it"); return;
	}
	if (!strcmp(p, "rollback")) {
		const char *av[] = { "updates", "page-rollback", NULL }; int rc = root_run(av);
		reply_ok(r->fd, rc ? "rolled back" : "returned to the previous version"); return;
	}
	if (!strcmp(p, "say")) {
		char *t = qparam(r->query, "text"), *l = qparam(r->query, "lang");
		char lang[16] = "en";
		if (l && safe_word(l, 12)) snprintf(lang, sizeof lang, "%s", l);
		if (!t || access("/usr/bin/espeak-ng", X_OK)) { reply_err(r->fd, 404, "no speech engine"); return; }
		write_str(RUN "/say.txt", t);
		char cmd[200]; snprintf(cmd, sizeof cmd, "espeak-ng -v %s -s 170 -f " RUN "/say.txt --stdout 2>/dev/null", lang);
		FILE *pp = popen(cmd, "r");
		if (!pp) { reply_err(r->fd, 500, "speech failed"); return; }
		str w = {0}; char buf[8192]; size_t n;
		while ((n = fread(buf, 1, sizeof buf, pp)) > 0) { if (!w.b) { w.cap = 65536; w.b = malloc(w.cap); w.n = 0; } if (w.n + n > w.cap) { w.cap = (w.n + n) * 2; w.b = realloc(w.b, w.cap); } memcpy(w.b + w.n, buf, n); w.n += n; }
		pclose(pp);
		reply(r->fd, 200, "audio/wav", w.b, w.n, NULL); free(w.b); return;
	}
	if (!strcmp(p, "time/sync")) {
		if (time_sync()) { reply_err(r->fd, 500, "no time server answered (offline?)"); return; }
		reply_ok(r->fd, "clock set from the internet"); return;
	}
	if (!strcmp(p, "restart-browser")) { reply_ok(r->fd, "restarting"); restart_browser(); return; }
	if (!strcmp(p, "factory-reset")) {
		if (live) { reply_err(r->fd, 400, "nothing is saved in live mode"); return; }
		write_str(PERSIST "/.factory-reset", "1"); sync();
		reply_ok(r->fd, "all saved data will be erased at the next start"); return;
	}
	if (!strcmp(p, "install/beside-plan") || !strcmp(p, "install/beside") || !strcmp(p, "install/beside-remove")) { api_beside(r, p, post); return; }   /* (1.6.3 Part 12, item 3) */
	if (!strcmp(p, "install/grow-plan") || !strcmp(p, "install/grow")) { api_grow(r, p, post); return; }   /* (1.6.4 Part 9, item 1) */
	if (!strcmp(p, "install/shrink-plan") || !strcmp(p, "install/shrink") || !strcmp(p, "install/shrink-cancel")) { api_shrink(r, p, post); return; }   /* (1.6.4 Part 5, item 2) */
	if (!strcmp(p, "install/recovery-key") || !strcmp(p, "install/recovery-test") || !strncmp(p, "crypt/", 6)) { api_fde(r, p, post); return; }   /* (1.6.4 Part 4, step 2) */
	if (!strcmp(p, "install")) {
		char *d = qparam(r->query, "disk"), *c = qparam(r->query, "confirm");
		if (!safe_word(d, 16) || !c || strcmp(c, d)) { reply_err(r->fd, 400, "confirm by sending the disk name twice"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another job is running"); return; }
		/* image (1.2.4): a downloaded disc image in the home folder to install instead of the running drive's */
		char *img = qparam(r->query, "image");
		if (img && *img) {
			int okp = !strncmp(img, "/home/rudolf/", 13) && !strstr(img, "..") && strlen(img) < 200;
			for (const char *q = img; okp && *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/._-", *q)) okp = 0;
			if (!okp) { reply_err(r->fd, 400, "the image must be a file in the home folder (letters, digits, . _ - only)"); return; }
		}
		/* 1.2.8: bootonly=1 replaces only the boot files in front of the disk's RUDOLFDATA, keeping it (bootfiles.sh) */
		char *bo = qparam(r->query, "bootonly");
		if (bo && !strcmp(bo, "1")) {
			const char *av[] = { "drives", "bootfiles-write", d, img && *img ? img : "", img_sha_arg(r), NULL };
			root_job("bootfiles", av); reply_ok(r->fd, "writing the boot files"); return;
		}
		/* 1.6.4 (Part 4, step 2): encrypt=1, RUDOLFDATA encrypted, the passphrase in the body (rudolfd-fde.inc) */
		char *en = qparam(r->query, "encrypt");
		if (en && !strcmp(en, "1")) { fde_install(r, d, img, img_sha_arg(r)); return; }
		if (r->body && r->blen) explicit_bzero(r->body, r->blen);
		const char *av[] = { "drives", "install", d, img && *img ? img : "", img_sha_arg(r), NULL };
		root_job("install", av); reply_ok(r->fd, "installing"); return;
	}
	/* new boot files for the drive Rudolf OS runs from (1.2.8): checked and kept on RUDOLFDATA, written by the start-up
	   at the next start (bootfiles.sh stage); image: a downloaded disc image or boot image in the home folder */
	if (!strcmp(p, "bootfiles")) {
		if (live) { reply_err(r->fd, 400, "Rudolf OS is not keeping files on this drive"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another job is running"); return; }
		char *img = qparam(r->query, "image");
		int okp = img && !strncmp(img, "/home/rudolf/", 13) && !strstr(img, "..") && strlen(img) < 200;
		for (const char *q = img; okp && *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/._-", *q)) okp = 0;
		if (!okp) { reply_err(r->fd, 400, "the image must be a file in the home folder (letters, digits, . _ - only)"); return; }
		const char *av[] = { "drives", "bootfiles-stage", img, img_sha_arg(r), NULL };
		root_job("bootfiles", av); reply_ok(r->fd, "checking the image"); return;
	}
	/* make a Rudolf OS USB stick (1.2.5, mkstick.sh): disk and confirm (the same name twice), image (empty for this
	   Rudolf OS, or a downloaded image in the home folder), files=1 to copy this session's files and settings too */
	if (!strcmp(p, "mkstick")) {
		char *d = qparam(r->query, "disk"), *c = qparam(r->query, "confirm"), *img = qparam(r->query, "image"), *fl = qparam(r->query, "files");
		if (!safe_word(d, 16) || !c || strcmp(c, d)) { reply_err(r->fd, 400, "confirm by sending the drive name twice"); return; }
		if (job_running()) { reply_err(r->fd, 409, "another job is running"); return; }
		if (img && *img && strcmp(img, "@address")) {   /* (1.6.0, Part 16: "@address", the update address's latest release) */
			int okp = !strncmp(img, "/home/rudolf/", 13) && !strstr(img, "..") && strlen(img) < 200;
			for (const char *q = img; okp && *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/._-", *q)) okp = 0;
			if (!okp) { reply_err(r->fd, 400, "the image must be a file in the home folder (letters, digits, . _ - only)"); return; }
		}
		const char *av[] = { "drives", "mkstick", d, img ? img : "", fl && !strcmp(fl, "1") ? "1" : "0", img_sha_arg(r), NULL };
		root_job("mkstick", av); reply_ok(r->fd, "making the stick"); return;
	}
	/* keep files on the drive Rudolf OS runs from (1.2.4): add RUDOLFDATA after the image (keepfiles.sh) */
	if (!strcmp(p, "keepfiles")) {
		if (job_running()) { reply_err(r->fd, 409, "another job is running"); return; }
		{ const char *av[] = { "drives", "keepfiles", NULL }; root_job("keepfiles", av); } reply_ok(r->fd, "adding the RUDOLFDATA partition"); return;
	}
	if (!strcmp(p, "mount")) { api_mount(r, 1); return; }
	if (!strcmp(p, "umount")) { api_mount(r, 0); return; }
	/* plugged-in devices (Settings > Devices) and "Eject" for a USB drive or SD card */
	if (!strcmp(p, "eject")) {
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		char *dev = qparam(r->query, "dev");
		if (!safe_word(dev, 32) || strchr(dev, '.') || strchr(dev, ':')) { reply_err(r->fd, 400, "bad device"); return; }
		const char *av[] = { "drives", "eject", dev, NULL }; int ef = open(RUN "/eject.err", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
		int nul = root_null(), er = root_call(av, nul >= 0 ? nul : 0, 1, ef >= 0 ? ef : 2); if (ef >= 0) close(ef); if (nul >= 0) close(nul);
		if (er) { char *e = slurp(RUN "/eject.err", NULL); if (e) trim(e); reply_err(r->fd, 409, e && *e ? e : "could not eject it"); free(e); }
		else reply_ok(r->fd, "safe to remove");
		return;
	}
	reply_err(r->fd, 404, "unknown API");
}

/* the request's head (the text before the blank line, NUL-terminated): method, path, query, token, range and the body's
   length. 0, or -1 when it is not a request. (1.5.9, plan 15.5: on its own, so the host's fuzz test drives it) */
static int req_head(char *hdr, struct req *r, size_t *clen)
{
	char url[4096] = "";
	*clen = 0;
	if (sscanf(hdr, "%7s %4095s", r->method, url) != 2) return -1;
	char *q = strchr(url, '?');
	if (q) { *q = 0; snprintf(r->query, sizeof r->query, "%s", q + 1); }
	snprintf(r->path, sizeof r->path, "%s", url);
	for (char *l = strstr(hdr, "\r\n"); l; l = strstr(l + 2, "\r\n")) {
		char *h = l + 2;
		if (!strncasecmp(h, "Content-Length:", 15)) {
			/* (15.5: a negative, unreadable or second length is not a length) */
			const char *v = h + 15; while (*v == ' ' || *v == '\t') v++;
			char *e; errno = 0; unsigned long long c = isdigit((unsigned char)*v) ? strtoull(v, &e, 10) : 0;
			if (!isdigit((unsigned char)*v) || errno || (*e && *e != '\r' && *e != ' ' && *e != '\t') || (*clen && *clen != c)) return -1;
			*clen = c > (unsigned long long)SIZE_MAX / 2 ? SIZE_MAX / 2 : (size_t)c;
		}
		else if (!strncasecmp(h, "X-Rudolf-Token:", 15)) { char *v = h + 15; while (*v == ' ') v++; snprintf(r->tok, sizeof r->tok, "%.*s", (int)strcspn(v, "\r"), v); }
		else if (!strncasecmp(h, "Range:", 6)) { char *v = h + 6; while (*v == ' ') v++; snprintf(r->range, sizeof r->range, "%.*s", (int)strcspn(v, "\r"), v); }
		else if (!strncasecmp(h, "X-Rudolf-Fresh:", 15)) { char *v = h + 15; while (*v == ' ') v++; snprintf(r->fresh, sizeof r->fresh, "%.*s", (int)strcspn(v, "\r"), v); }   /* (1.6.4 Part 12) */
	}
	return 0;
}

/* 1.6.3 (Part 7, step 2): which file a request to the update address asks for, or NULL. Exact names only: no "..", no
   slashes inside, no listing, no query, no other method, and nothing of the API. (Host test: iso/qt/host/crxaddr63_t.sh,
   which compiles this on its own and asks it everything a request must not be able to reach.) */
static const char *ext_file_for(const char *method, const char *path)
{
	if (strcmp(method, "GET")) return NULL;
	if (!strcmp(path, "/ext/update.xml")) return "update.xml";
	if (!strcmp(path, "/ext/ruffle.crx")) return "ruffle.crx";
	if (!strcmp(path, "/ext/frames.crx")) return "frames.crx";
	return NULL;
}

/* One request to the update address, in this connection's own process (main() forks it): the head is read, the name
   decided, and the file sent whole -- a few kilobytes each, and read without following a link. Everything else is the
   same "not here". */
#ifndef EXT_HEAD_MS
#define EXT_HEAD_MS 5000   /* the whole request's head, from the connection (1.6.3 review) */
#endif
#define EXT_SEND_S 5
static void serve_ext(int fd)
{
	/* The port's whole vocabulary: a file, or this one sentence -- a malformed request, a method it does not answer, a
	   body, a name that is not one of the three, a file that is not there: all of them the same "not here", so a prober
	   learns nothing from the difference. (req_head() has already cut any "?x=..." off the path, which is also what lets
	   Chromium's own "?x=<id>%3D<version>%26uc" reach the same file rather than a different one.) */
	static const char no[] = "not here\n";
	struct req r; memset(&r, 0, sizeof r);
	char hdr[4096]; size_t n = 0; char *end = NULL;
	struct pollfd pf = { fd, POLLIN, 0 };
	/* 1.6.3 (the security review): one deadline for the whole request, not 10 s for each read -- a byte every 9 s used to hold
	   one of the port's 8 children for hours, and 8 such connections held the port, so the extensions' updates stopped. And
	   the answer is sent within its own 5 s (a peer that never reads it no longer holds the child either). */
	struct timespec t0; clock_gettime(CLOCK_MONOTONIC, &t0);
	struct timeval sto = {EXT_SEND_S, 0}; setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &sto, sizeof sto);
	while (n < sizeof hdr - 1) {
		struct timespec t1; clock_gettime(CLOCK_MONOTONIC, &t1);
		long left = EXT_HEAD_MS - ((t1.tv_sec - t0.tv_sec) * 1000 + (t1.tv_nsec - t0.tv_nsec) / 1000000);
		if (left <= 0 || poll(&pf, 1, (int)left) <= 0) return;   /* nothing arrived in time: there is no request to answer */
		ssize_t k = read(fd, hdr + n, sizeof hdr - 1 - n);
		if (k <= 0) return;
		n += k; hdr[n] = 0;
		if ((end = strstr(hdr, "\r\n\r\n"))) break;
	}
	if (!end) { reply(fd, 404, "text/plain", no, sizeof no - 1, NULL); return; }   /* a head too long to be one */
	*end = 0;
	size_t clen = 0;
	if (req_head(hdr, &r, &clen) || clen) { reply(fd, 404, "text/plain", no, sizeof no - 1, NULL); return; }
	const char *name = ext_file_for(r.method, r.path);
	if (!name) { reply(fd, 404, "text/plain", no, sizeof no - 1, NULL); return; }
	char pth[256]; snprintf(pth, sizeof pth, EXTDIR "/%s", name);
	int f = open(pth, O_RDONLY | O_CLOEXEC | O_NOFOLLOW);
	struct stat st;
	if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode) || st.st_size <= 0 || st.st_size > (8 << 20)) {
		if (f >= 0) close(f);
		reply(fd, 404, "text/plain", no, sizeof no - 1, NULL); return;
	}
	size_t len = (size_t)st.st_size, got = 0; char *b = malloc(len);
	while (b && got < len) { ssize_t k = read(f, b + got, len - got); if (k <= 0) break; got += (size_t)k; }   /* a signal can cut one read short */
	close(f);
	if (!b || got != len) { free(b); reply(fd, 404, "text/plain", no, sizeof no - 1, NULL); return; }
	reply(fd, 200, strcmp(name, "update.xml") ? "application/x-chrome-extension" : "text/xml", b, len, NULL);
	free(b);
}

static void handle(int fd)
{
	dl_store_state();   /* 1.5.6: this process's view of the downloads store */
	struct req r;
	memset(&r, 0, sizeof r);
	r.fd = fd;
	char hdr[16384];
	size_t n = 0;
	char *end = NULL;
	struct pollfd pf = { fd, POLLIN, 0 };
	while (n < sizeof hdr - 1) {
		if (poll(&pf, 1, 10000) <= 0) return;
		ssize_t k = read(fd, hdr + n, sizeof hdr - 1 - n);
		if (k <= 0) return;
		n += k; hdr[n] = 0;
		if ((end = strstr(hdr, "\r\n\r\n"))) break;
	}
	if (!end) return;
	*end = 0;
	char *body0 = end + 4;
	size_t have = n - (body0 - hdr);
	size_t clen = 0;
	if (req_head(hdr, &r, &clen)) { reply_err(fd, 400, "bad request"); return; }
	if (confine_request(fd, r.path)) { reply_err(fd, 503, "rudolfd could not confine this request"); return; }   /* (1.6.1 Part 20) */
	if (clen > MAXBODY) { reply_err(fd, 413, "too large"); return; }
	if (clen) {
		r.body = malloc(clen + 1);
		memcpy(r.body, body0, have > clen ? clen : have);
		r.blen = have > clen ? clen : have;
		while (r.blen < clen) {
			if (poll(&pf, 1, 30000) <= 0) break;
			ssize_t k = read(fd, r.body + r.blen, clen - r.blen);
			if (k <= 0) break;
			r.blen += k;
		}
		r.body[r.blen] = 0;
	}
	if (strstr(r.path, "..")) { reply_err(fd, 400, "bad path"); goto out; }
	/* 1.6.3 (Part 20, item 3a): the browser sends a policy's reports itself, without the token: that one request is taken
	   without it, from the desktop only (the peer check), and only counted and logged (csp_report) */
	if (!strcmp(r.path, "/api/csp/report") && !strcmp(r.method, "POST")) {
		int pd = peer_desktop(fd); if (!pd) { peer_refused(fd, r.path); goto out; }
		csp_report(&r); goto out;
	}
	if (!strncmp(r.path, "/api/", 5)) {
		if (strcmp(r.tok, token)) { reply_err(fd, 403, "missing token"); goto out; }
		{ int pd = peer_desktop(fd); if (!pd) { peer_refused(fd, r.path); goto out; } if (pd < 0) peer_unchecked_note(); }   /* (plan 15.1) */
		if (!confine_window(&r)) goto out;   /* (1.6.1 Part 20) */
		api(&r);
		goto out;
	}
	if (!strncmp(r.path, "/dlf/", 5)) {
		const char *id = r.path + 5; char lf[128];
		if (strlen(id) != 32 || strspn(id, "0123456789abcdef") != 32) { reply_err(fd, 404, "not found"); goto out; }
		snprintf(lf, sizeof lf, RUN "/dlf/%s", id);
		char *p = slurp(lf, NULL); if (!p) { reply_err(fd, 404, "not found"); goto out; }
		trim(p);
		if (!strncmp(p, "home:", 5)) home_serve_link(&r, p + 5); else serve_fd_as(&r, dl_open_file(p, O_RDONLY), p, 1);   /* (1.6.3 review: dl/link's, opened again as it was checked) */
		free(p); goto out;
	}
	/* 1.6.3 (Part 20, item 7): a web page saved to C:, from its own folder (rudolfd-saved.inc); to the desktop only, as the page */
	if (!strncmp(r.path, "/sp/", 4)) { int pd = peer_desktop(fd); if (!pd) { peer_refused(fd, r.path); goto out; } sp_serve(&r); goto out; }
	/* 1.6.4 (Part 18, item 4): a disc's title or track, as the confined reader makes it (rudolfd-discs.inc); the desktop's only */
	if (!strncmp(r.path, "/dsc/", 5)) { int pd = peer_desktop(fd); if (!pd) { peer_refused(fd, r.path); goto out; } disc_stream(&r, r.path + 5); goto out; }
	char root[256];
	www_root(root, sizeof root);
	if (!strcmp(r.path, "/") || !strcmp(r.path, "/index.html")) {
		/* the page carries the token and the page's storage: only for the desktop (plan 15.1) */
		int pd = peer_desktop(fd); if (!pd) { peer_refused(fd, r.path); goto out; } if (pd < 0) peer_unchecked_note();
		serve_index(&r, root); goto out; }
	char fp[2400];
	if (!strncmp(r.path, "/pkg/", 5)) {
		/* web-app packages: only files under www/ (or web/ for add-ons) of a mounted package */
		snprintf(fp, sizeof fp, "%s", r.path); urldecode(fp);
		const char *sl = strchr(fp + 5, '/');
		if (strstr(fp, "..") || !sl || (strncmp(sl, "/www/", 5) && strncmp(sl, "/web/", 5))) { reply_err(fd, 404, "not found"); goto out; }
		serve_file(&r, fp); goto out;
	}
	snprintf(fp, sizeof fp, "%s%s", root, r.path);
	urldecode(fp);
	if (access(fp, R_OK)) snprintf(fp, sizeof fp, WWW "%s", r.path), urldecode(fp);
	if (strstr(fp, "..")) { reply_err(fd, 400, "bad path"); goto out; }
	serve_file(&r, fp);
out:
	free(r.body);
}

/* rudolfd --addpart DISK N START SECTORS (1.2.4, keepfiles.sh): tell the kernel about one new partition of a disk
   whose other partitions are in use (the running system), which re-reading the whole table cannot do */
static int addpart(int argc, char **argv)
{
	if (argc != 6) { fprintf(stderr, "usage: rudolfd --addpart DISK N START SECTORS\n"); return 2; }
	int fd = open(argv[2], O_RDONLY | O_CLOEXEC);
	if (fd < 0) { perror(argv[2]); return 1; }
	struct blkpg_partition bp = {0};
	bp.pno = atoi(argv[3]); bp.start = atoll(argv[4]) * 512; bp.length = atoll(argv[5]) * 512;
	struct blkpg_ioctl_arg a = {.op = BLKPG_ADD_PARTITION, .datalen = sizeof bp, .data = &bp};
	int rc = ioctl(fd, BLKPG, &a);
	if (rc) perror("BLKPG_ADD_PARTITION");
	close(fd);
	return rc ? 1 : 0;
}

int main(int argc, char **argv)
{
	if (argc > 1 && !strcmp(argv[1], "--addpart")) return addpart(argc, argv);
	/* 1.5.0: rudolfd --health KIND TEXT: an event for the health log from another program */
	/* 1.6.0 ("Before stable" 15): the firmware's entry for this drive checked (check) or put right (fix), what was found and
	   done on standard output; exit 0 right, 1 not an installed drive here, 2 a problem (bootfiles.sh, Settings' check) */
	if (argc == 3 && !strcmp(argv[1], "--boot-entry") && (!strcmp(argv[2], "check") || !strcmp(argv[2], "fix") || !strcmp(argv[2], "start"))) {   /* (start: as at each start, for tests) */
		str rep = {0}; int rc = boot_entry_run(!strcmp(argv[2], "fix") ? 1 : !strcmp(argv[2], "start") ? 0 : 2, &rep); if (rep.b) fputs(rep.b, stdout); free(rep.b); return rc; }
	if (argc == 4 && !strcmp(argv[1], "--boot-entry") && !strcmp(argv[2], "unbeside") && !strncmp(argv[3], "/dev/", 5) && !strchr(argv[3] + 5, '/')) {
		str rep = {0}; int rc = boot_entry_unbeside(argv[3], &rep); if (rep.b) fputs(rep.b, stdout); free(rep.b); return rc; }
	if (argc == 4 && !strcmp(argv[1], "--boot-entry") && !strcmp(argv[2], "beside") && !strncmp(argv[3], "/dev/", 5) && !strchr(argv[3] + 5, '/')) {
		be_part = argv[3]; str rep = {0}; int rc = boot_entry_run(1, &rep); if (rep.b) fputs(rep.b, stdout); free(rep.b); return rc; }
	if (argc == 4 && !strcmp(argv[1], "--health")) { if (!health_kind_ok(argv[2])) return 2; health_add(argv[2], "%s", argv[3]); return 0; }
	/* 1.6.4 (plan-1.6.4.md Part 24): the signed-in account's cursor theme drawn again, detached from the save that changed it */
	if (argc == 3 && !strcmp(argv[1], "--cursor-theme")) { mkdir(RUN, 0755); au_cursor_theme(argv[2]); return 0; }
	signal(SIGPIPE, SIG_IGN);
	mkdir(RUN, 0755);
	boottime_note();   /* 1.6.1: the firmware's and boot loader's time, read while root (rudolfd-boottime.inc) */
	int rf = open("/dev/urandom", O_RDONLY);
	unsigned char rb[16];
	if (rf < 0 || read(rf, rb, 16) != 16) { for (int i = 0; i < 16; i++) rb[i] = rand(); }
	if (rf >= 0) close(rf);
	for (int i = 0; i < 16; i++) sprintf(token + i * 2, "%02x", rb[i]);
	char *cl = (access("/etc/rudolf/cmdline", F_OK) ? slurp("/proc/cmdline", NULL) : slurp("/etc/rudolf/cmdline", NULL));
	if (cl) {
		if (strstr(cl, "rudolf.recovery=1")) recovery = 1;
		if (strstr(cl, "rudolf.media=disk")) snprintf(media_mode, sizeof media_mode, "disk");
		free(cl);
	}
	/* what the system started from, by the device the initramfs found it on (1.2.3): a disc image written to a
	   USB stick is not a disc; a UEFI start says nothing about it on the start-up options */
	{ char *md = slurp("/etc/rudolf/media", NULL);
	  if (md && !strncmp(md, "/dev/", 5)) {
		char *nl = strchr(md, '\n'); if (nl) *nl = 0;
		char sp[300], rp[4096]; snprintf(sp, sizeof sp, "/sys/class/block/%s", md + 5);
		if (!strncmp(md + 5, "sr", 2)) snprintf(media_mode, sizeof media_mode, "cd");
		else if (realpath(sp, rp)) snprintf(media_mode, sizeof media_mode, "%s", strstr(rp, "/usb") ? "usb" : strstr(rp, "/mmc") ? "sd" : "disk");
	  }
	  free(md); }
	if (!access("/sys/firmware/efi", F_OK)) snprintf(boot_mode, sizeof boot_mode, "uefi");
	{ char *sb = slurp("/etc/rudolf/secureboot", NULL); secureboot = sb && sb[0] == '1'; free(sb); }
	live = access(RUN "/persistent", F_OK) != 0;
	root_init();   /* 1.6.1 (plan Part 11) */
	ld_init();   /* 1.6.4 (plan Part 11, item 5: rudolf-launchd, before rudolfd confines itself) */
	confine_boot();   /* 1.6.1 (plan Part 20): before rudolfd starts anything (rudolfd-confine.inc) */
	keys_start();   /* 1.6.5 (plan Part 8): the keys rudolf-display asks for */
	ld_say(cf_mode != CF_OFF);   /* (1.6.4 Part 11, item 5: no launcher, said when the confinement is on or logs) */
	dl_boot();
	au_on = 1; au_start();   /* 1.5.9 (15.3): each account's Linux user, and the move of existing accounts' folders */
	dl_home_boot();
	health_boot();
	remote_boot();
	/* 1.6.0 ("Before stable" 15): new boot files an older system staged for the start-up are never written: the start-up
	   on the drive (its boot image is as old as the drive's last new boot files, as updates do not change it) would write
	   them over the whole area in front of RUDOLFDATA at the next restart, the way that left the owner's Vivobook with no
	   firmware entry that still named its start-up files. The start-up files are put into the EFI system partition instead,
	   file by file, from Settings (bootfiles.sh) */
	if (!live && !access(PERSIST "/os/bootimg/pending", F_OK)) {
		char *pv = slurp(PERSIST "/os/bootimg/pending", NULL), *vv = pv ? strstr(pv, "version=") : NULL; char ver[64] = "";
		if (vv) sscanf(vv + 8, "%63[^\n]", ver);
		unlink(PERSIST "/os/bootimg/pending"); unlink(PERSIST "/os/bootimg/boot.iso"); free(pv);
		write_str(PERSIST "/os/bootimg/result", "not written: whole-area writes at the start are no longer done (the start-up files are put in from Settings)\n");
		health_add("boot", "new boot files (Rudolf OS %s) left for the start-up to write over the drive's whole start-up area were removed unwritten: Settings › Update and recovery › Put back the official start-up files puts them into its EFI system partition instead", *ver ? ver : "?");
	}
	tta_start();   /* (1.6.4 Part 1, item 5: the approved places found again in this release's page, or dropped) */
	fwg_start();   /* (1.6.4 Part 13, item 3: after a firmware update, the entry, Secure Boot, the key and the lists checked) */
	boot_entry_ensure();
	/* 1.4.4: the power settings (System Settings › Power and battery) hold from the start, signed in or not */
	if (!access("/usr/lib/rudolf/power", X_OK)) {
		if (root_have("power")) { pid_t pp = fork(); if (pp == 0) { const char *av[] = { "power", "apply", NULL }; int nul = root_null(); if (root_call(av, nul, nul, nul) < 0 && system("/usr/lib/rudolf/power apply >/dev/null 2>&1") != 0) {} _exit(0); } }   /* (1.6.1 Part 11) */
		else if (system("/usr/lib/rudolf/power apply >/dev/null 2>&1 &") != 0) {}
	}
	tz_follow();   /* 1.6.4: the clock's time zone, the system's (rudolfd-desktop.inc) */
	vpn_boot();   /* 1.6.2 (plan-1.6.2 Part 33): an "Always on" VPN */
	int s = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0), one = 1;
	setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
	struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(8080), .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
	if (bind(s, (struct sockaddr *)&a, sizeof a) || listen(s, 64)) { perror("rudolfd: bind 127.0.0.1:8080"); return 1; }
	fprintf(stderr, "rudolfd: serving Rudolf OS on http://127.0.0.1:8080/ (%s, %s)\n", live ? "live" : "persistent", boot_mode);
	/* 1.6.3 (Part 7, step 2): and the extensions' update address, on a port of its own, loopback only. It has no token, so
	   it is never the API: serve_ext() knows three names and answers "not here" to all else. When it cannot be bound the
	   desktop still starts; the extensions then simply are not installed. */
	int sx = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
	if (sx < 0) perror("rudolfd: the extensions' update address");
	else {
		setsockopt(sx, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
		struct sockaddr_in ax = { .sin_family = AF_INET, .sin_port = htons(EXTPORT), .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
		if (bind(sx, (struct sockaddr *)&ax, sizeof ax) || listen(sx, 8)) { int e = errno; fprintf(stderr, "rudolfd: the extensions' update address: cannot listen on 127.0.0.1:%d (%s)\n", EXTPORT, strerror(e)); close(sx); sx = -1; }
		else fprintf(stderr, "rudolfd: the extensions' update address on http://127.0.0.1:%d/ext/update.xml\n", EXTPORT);
	}
	for (;;) {
		struct pollfd pf[2] = { { s, POLLIN, 0 }, { sx, POLLIN, 0 } };
		reap();
		time_tick();
		health_tick();
		tor_tick();
		know_tick();
		confine_tick();   /* 1.6.1 (plan Part 20) */
		keys_tick();   /* 1.6.5 (plan Part 8) */
		vpn_tick();   /* 1.6.2 (plan-1.6.2 Part 33) */
		netportal_tick();   /* 1.6.3 (plan-1.6.3 Part 24) */
		smb_tick();   /* 1.6.4 (Part 23: sharing stops when the computer leaves the network it was allowed on) */
		if (poll(pf, sx >= 0 ? 2 : 1, 1000) <= 0) continue;
		if (sx >= 0 && pf[1].revents) {
			int c2 = accept4(sx, NULL, NULL, SOCK_CLOEXEC);
			if (c2 >= 0 && ext_kids_live() >= EXT_KIDS_MAX) close(c2);   /* at the cap: refused, as an address not there would be */
			else if (c2 >= 0) {
				setsockopt(c2, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
				pid_t p2 = fork();
				if (p2 == 0) { ext_drop(c2); serve_ext(c2); shutdown(c2, SHUT_WR); close(c2); _exit(0); }   /* (ext_drop closes s and sx too: one place closes everything but the connection) */
				if (p2 > 0) ext_kids_add(p2);
				close(c2);
			}
			if (!pf[0].revents) continue;
		}
		if (!pf[0].revents) continue;
		int c = accept4(s, NULL, NULL, SOCK_CLOEXEC);
		if (c < 0) continue;
		setsockopt(c, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
		/* each connection in its own process so a slow download never blocks the desktop */
		pid_t p = fork();
		if (p == 0) { close(s); handle(c); shutdown(c, SHUT_WR); close(c); _exit(0); }
		close(c);
		/* state that must survive in the parent */
	}
}
