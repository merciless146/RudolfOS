/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 20, item 6; the owner,
 * 2026-12-02: "Ask once per app"): .RAPP apps and the internet.
 * A .RAPP app runs in www/lib/rapp-frame.html, which has no way out (no connect-src, pictures, media and fonts only from data: and
 * blob:, no frames, no forms) until the person allows that app. The choice is kept here, per account and per app, and read when
 * the frame is served: its policy carries the internet only for an allowed app, never because of anything the app says.
 *   GET  rapp/net                          the signed-in account's choices: {"ok":true,"signedIn":B,"items":[{"key":K,"name":N,
 *                                          "allow":B,"at":SECONDS}]} (nobody signed in, or the guest: signedIn false, no items)
 *   POST rapp/net/allow?key=K&name=N       that app may use the internet (K: the app's SHA-256, 64 hex digits, made by the
 *                                          desktop from the app's id and its page, so a changed app asks again; N: its name,
 *                                          for Settings only, cut to printable text)
 *   POST rapp/net/revoke?key=K[&name=N]    it may not ("Not now" in the question, or taken back in Settings): kept, so the
 *                                          question is asked once per app
 * The account is the one signed in (HOME_SESSION, as know.inc reads it), never one the request names, so an account's choices
 * are never another's. Kept in RAPPNET_DIR/<account> (root's, 0600): one line per app, "KEY<tab>A|N<tab>SECONDS<tab>NAME",
 * at most RAPPNET_MAX; written whole to a new file and renamed, under a lock.
 * The frame: rapp_frame_serve() (serve_fd_as hands it /lib/rapp-frame.html) reads ?k=KEY; for an allowed app of the signed-in
 * account it serves the file with RAPP_CSP_NET and without the file's own copy of the closed policy (its <meta>), else as it
 * is, with RAPP_CSP_OFF too. The app runs in a frame inside that one (srcdoc, sandboxed: its own origin, the frame's policy),
 * so the frame's frame-src 'none' also stops the app navigating itself anywhere (a way out a policy of its own cannot close)
 * and opening another copy of the frame with an allowed app's key. Even allowed, only https: and wss: are open: rudolfd
 * (http://127.0.0.1:8080), its other port and the desktop's page are plain http, so they stay out of reach. */
#ifndef RAPPNET_DIR
#define RAPPNET_DIR PERSIST "/etc/appnet"
#endif
#define RAPPNET_MAX 400
/* the frame's policy: closed (www/lib/rapp-frame.html's <meta> says the same), and once the account allowed the app.
   (Scripts inline and eval: an app is its own HTML; the desktop page's policy, rudolfd.c's CSP_STRICT, has neither) */
#define RAPP_CSP_COMMON "worker-src blob:; frame-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'; manifest-src 'none'"
#define RAPP_CSP_OFF "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline' blob:; " \
	"img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src 'none'; " RAPP_CSP_COMMON
#define RAPP_CSP_NET "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https:; style-src 'unsafe-inline' blob: https:; " \
	"img-src data: blob: https:; media-src data: blob: https:; font-src data: blob: https:; connect-src https: wss:; " RAPP_CSP_COMMON
/* the file's own copy of the closed policy (www/lib/rapp-frame.html), left out for an allowed app */
#define RAPP_META "<meta http-equiv=\"Content-Security-Policy\" content=\"" RAPP_CSP_OFF "\">"

struct rappnet_ent { char key[65], name[64]; int allow; long long at; };
static int rappnet_acct(char *a, size_t n)
{
	*a = 0; char *cur = slurp(HOME_SESSION, NULL); if (!cur) return 0; trim(cur);
	int ok = home_acct_ok(cur) && strcmp(cur, "guest") && strcmp(cur, "shared"); if (ok) snprintf(a, n, "%s", cur);
	free(cur); return ok;
}
static int rappnet_key_ok(const char *k) { return k && strlen(k) == 64 && strspn(k, "0123456789abcdef") == 64; }
/* a name for Settings: printable (UTF-8 kept whole), no tab or line, at most 60 bytes */
static void rappnet_name(const char *in, char *out, size_t on)
{
	size_t o = 0; for (const unsigned char *c = (const unsigned char *)(in ? in : ""); *c && o + 1 < on && o < 60; c++) {
		if (*c >= 0x80) { size_t l = *c >= 0xf0 ? 4 : *c >= 0xe0 ? 3 : *c >= 0xc0 ? 2 : 1; if (l == 1 || o + l >= on || o + l > 60) break;
			size_t k = 1; while (k < l && (c[k] & 0xc0) == 0x80) k++; if (k < l) break; memcpy(out + o, c, l); o += l; c += l - 1; continue; }
		out[o++] = *c < 0x20 || *c == 0x7f ? ' ' : *c; }
	out[o] = 0; if (!o) snprintf(out, on, "An app");
}
static int rappnet_read(const char *acct, struct rappnet_ent *e, int max)
{
	char p[300]; snprintf(p, sizeof p, RAPPNET_DIR "/%s", acct); FILE *f = fopen(p, "re"); if (!f) return 0;
	char line[400]; int n = 0;
	while (n < max && fgets(line, sizeof line, f)) {
		char *t1 = strchr(line, '\t'); if (!t1) continue; *t1++ = 0; char *t2 = strchr(t1, '\t'); if (!t2) continue; *t2++ = 0;
		char *t3 = strchr(t2, '\t'); if (!t3) continue; *t3++ = 0; t3[strcspn(t3, "\n")] = 0;
		if (!rappnet_key_ok(line) || (strcmp(t1, "A") && strcmp(t1, "N"))) continue;
		snprintf(e[n].key, sizeof e[n].key, "%s", line); e[n].allow = !strcmp(t1, "A"); e[n].at = atoll(t2); rappnet_name(t3, e[n].name, sizeof e[n].name); n++;
	}
	fclose(f); return n;
}
/* whether this account allowed the app KEY */
static int rappnet_allowed(const char *acct, const char *key)
{
	if (!rappnet_key_ok(key)) return 0;
	static struct rappnet_ent e[RAPPNET_MAX]; int n = rappnet_read(acct, e, RAPPNET_MAX);
	for (int i = 0; i < n; i++) if (!strcmp(e[i].key, key)) return e[i].allow;
	return 0;
}
static int rappnet_set(const char *acct, const char *key, const char *name, int allow)
{
	mkdir(PERSIST "/etc", 0755); mkdir(RAPPNET_DIR, 0700);
	char lp[300], p[300], np[320]; snprintf(lp, sizeof lp, RAPPNET_DIR "/.lock"); snprintf(p, sizeof p, RAPPNET_DIR "/%s", acct); snprintf(np, sizeof np, "%s.new", p);
	int lk = open(lp, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (lk < 0) return -1; flock(lk, LOCK_EX);
	static struct rappnet_ent e[RAPPNET_MAX]; int n = rappnet_read(acct, e, RAPPNET_MAX), at = -1;
	for (int i = 0; i < n; i++) if (!strcmp(e[i].key, key)) at = i;
	char nm[64]; rappnet_name(name && *name ? name : at >= 0 ? e[at].name : "", nm, sizeof nm);
	if (at < 0) { if (n == RAPPNET_MAX) { memmove(e, e + 1, sizeof *e * (RAPPNET_MAX - 1)); n--; } at = n++; }   /* (full: the oldest goes) */
	snprintf(e[at].key, sizeof e[at].key, "%s", key); snprintf(e[at].name, sizeof e[at].name, "%s", nm); e[at].allow = allow; e[at].at = (long long)time(NULL);
	unlink(np); int fd = open(np, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600); FILE *f = fd >= 0 ? fdopen(fd, "w") : NULL; int rc = -1;
	if (f) { for (int i = 0; i < n; i++) fprintf(f, "%s\t%s\t%lld\t%s\n", e[i].key, e[i].allow ? "A" : "N", e[i].at, e[i].name);
		rc = fflush(f) || fsync(fileno(f)) ? -1 : 0; fclose(f); if (!rc) rc = rename(np, p); if (rc) unlink(np); }
	else if (fd >= 0) close(fd);
	flock(lk, LOCK_UN); close(lk); return rc;
}
static void api_rappnet(struct req *r, const char *what, int post)
{
	char acct[80]; int in = rappnet_acct(acct, sizeof acct);
	if (!*what && !post) {
		str s = {0}; sadd(&s, "{\"ok\":true,\"signedIn\":%s,\"items\":[", in ? "true" : "false");
		static struct rappnet_ent e[RAPPNET_MAX]; int n = in ? rappnet_read(acct, e, RAPPNET_MAX) : 0;
		for (int i = 0; i < n; i++) { sadd(&s, "%s{\"key\":\"%s\",\"name\":", i ? "," : "", e[i].key); sjson(&s, e[i].name); sadd(&s, ",\"allow\":%s,\"at\":%lld}", e[i].allow ? "true" : "false", e[i].at); }
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (strcmp(what, "allow") && strcmp(what, "revoke")) { reply_err(r->fd, 404, "unknown request"); return; }
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	if (!in) { reply_err(r->fd, 409, "no account is signed in"); return; }
	const char *key = qparam(r->query, "key"), *name = qparam(r->query, "name");
	if (!rappnet_key_ok(key)) { reply_err(r->fd, 400, "key: the app's SHA-256, 64 hex digits"); return; }
	if (rappnet_set(acct, key, name, !strcmp(what, "allow"))) { reply_err(r->fd, 500, "the choice could not be kept"); return; }
	reply_ok(r->fd, !strcmp(what, "allow") ? "allowed" : "not allowed");
}
/* serve_fd_as's /lib/rapp-frame.html (every time, whole: no range): its policy by the choice of the account signed in now */
static void rapp_frame_serve(struct req *r, int f, const char *path)
{
	char acct[80]; const char *key = qparam(r->query, "k");
	int net = rappnet_key_ok(key) && rappnet_acct(acct, sizeof acct) && rappnet_allowed(acct, key);
	struct stat st; char *b = NULL; size_t n = 0;
	if (f >= 0 && !fstat(f, &st) && S_ISREG(st.st_mode) && st.st_size < (1 << 20)) {
		b = malloc((size_t)st.st_size + 1); while (b && n < (size_t)st.st_size) { ssize_t k = read(f, b + n, (size_t)st.st_size - n); if (k <= 0) break; n += (size_t)k; }
	}
	if (f >= 0) close(f);
	if (!b || !n) { free(b); reply_err(r->fd, 404, "not found"); return; }
	(void)path;
	if (net) { b[n] = 0; char *m = strstr(b, RAPP_META); if (m) { size_t ml = sizeof RAPP_META - 1; memmove(m, m + ml, n - (size_t)(m - b) - ml); n -= ml; } }
	const char *hd = net ? "Access-Control-Allow-Origin: *\r\nContent-Security-Policy: sandbox allow-scripts allow-forms allow-modals; " RAPP_CSP_NET "\r\n"
		: "Access-Control-Allow-Origin: *\r\nContent-Security-Policy: sandbox allow-scripts allow-forms allow-modals; " RAPP_CSP_OFF "\r\n";
	reply(r->fd, 200, "text/html; charset=utf-8", b, n, hd); free(b);
}
