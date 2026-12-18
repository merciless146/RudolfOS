/* (included by rudolfd.c, after rudolfd-phone.inc and rudolfd-shares.inc, not built on its own: hence .inc) ---------- 1.6.4
 * (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer, WebDAV and Nextcloud (rclone's clouds from the Library come after)
 *
 *   GET  cloud                         {"ok":true,"who":"account"|"guest"|"nobody","clouds":[{"id","kind":"webdav"|"nextcloud","name","server",
 *                                      "user","state":"closed"|"opening"|"ready"|"offline"|"failed", and once open "path":"/media/cloud-NAME",
 *                                      "write","total","free"; "offline" and "failed": "why"}]}: the account's clouds, never a password
 *   POST cloud/add?kind=webdav&url=U[&name=N]   a WebDAV folder (Nextcloud's, ownCloud's, a NAS box's, any server's), the name and the
 *                                      password in the body (a line each): tried first, then kept (the password in the account's keyring)
 *   POST cloud/login?url=SERVER[&name=N]   Nextcloud's sign-in through the browser: {"ok":true,"login":ADDRESS,"poll":P}; the page opens
 *                                      ADDRESS in Oracle, where the account's owner signs in to Nextcloud and says yes
 *   GET  cloud/login?poll=P            {"ok":true,"done":false} until then, then {"ok":true,"done":true,"cloud":{...}}: Nextcloud's app
 *                                      password for this computer (never the account's own password) kept in the keyring; 410 after 20 minutes
 *   POST cloud/open?id=ID              its folder, opened for the account signed in: {"ok":true,"cloud":{... "state":"opening","path"}} at once;
 *                                      what the server says comes after, in "state" (the event line cloud {"a":"state","id"} says when)
 *   POST cloud/close?id=ID             closed (409 while a file in it is open)
 *   POST cloud/remove?id=ID            closed, forgotten, its password taken out of the keyring (a Nextcloud app password given back too)
 *   events                             cloud {"a":"open"|"state"|"close","id":ID}
 * Errors: {"ok":false,"error":TEXT,"why":WHY}, WHY one of password, denied, notfound, notdav, notnextcloud, noanswer, certificate, name,
 * http, proto, keyring, expired.
 *
 * An account's alone: Guest and nobody add and open none (403). Its clouds are a file of its own encrypted folder,
 * .config/rudolf/clouds (an id, the kind, the name, the server, the folder's address and the sign-in's name a line, never a password),
 * read and written by a child that became the account's user; each password only in the account's keyring (rudolf-portal as its user,
 * key cloud-ID: ID from the account, the kind, the address and the name, so a line changed in the file finds no password). Everything
 * the server says is read by rudolf-davfs alone (as nobody here, as its own user for the folder; both confined): rudolfd reads only
 * its short JSON answers. Once open the folder is a drive's: File Explorer's own requests, Linux apps and Wine use it as the account's
 * user, whom alone the kernel lets in. Closed with the session: at a sign-out before the account's folder is locked, at any other sign-in.
 * A cloud has no Trash here (fs/trash: final; a Nextcloud keeps its own), no permissions (fs/perm) and tells only this computer's
 * changes (fs/watch: "remote"). */
#ifndef DAVFS_BIN
#define DAVFS_BIN "/usr/lib/rudolf/rudolf-davfs"
#endif
#define CLOUD_LOGIN RUN "/cloud-login"
#define CLOUD_MAX 32
typedef struct { char id[17], kind[12], name[64], server[1024], url[1100], user[260]; } cloud_t;

/* the account signed in, its Linux user; 0: none (Guest, nobody) */
static unsigned cloud_who(char *acct, size_t an, int *kind)
{
	char s[80]; dlz_sess(s, sizeof s); acct[0] = 0; *kind = !*s ? 0 : !strcmp(s, "guest") ? 2 : home_acct_ok(s) ? 1 : 0;
	if (*kind != 1) return 0;
	snprintf(acct, an, "%s", s); unsigned u = au_uid(acct); return u ? u : (unsigned)home_uid;
}
static int cloud_text_ok(const char *s, size_t max)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > max) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c < 0x20 || *c == 0x7f) return 0;
	return 1;
}
/* an address: https:// and printable, no space, quote, backslash, angle bracket or fragment (rudolf-davfs reads it whole) */
static int cloud_url_ok(const char *u)
{
	if (!u || strncmp(u, "https://", 8) || strlen(u) > 1000 || strlen(u) < 9) return 0;
	for (const unsigned char *c = (const unsigned char *)u; *c; c++) if (*c <= 0x20 || *c >= 0x7f || strchr("\"'\\<>`#{}|^", *c)) return 0;
	return 1;
}
static int cloud_name_ok2(const char *s) { if (!cloud_text_ok(s, 60)) return 0; for (const char *c = s; *c; c++) if (*c == '/' || *c == '\\' || *c == '\t') return 0; return 1; }
/* scheme, server and port of an address, lower case: what two addresses must share */
static void cloud_origin(const char *u, char *o, size_t on)
{
	o[0] = 0; if (!u || strncmp(u, "https://", 8)) return;
	size_t l = 8 + strcspn(u + 8, "/?#"); if (l >= on) return;
	for (size_t i = 0; i < l; i++) o[i] = (char)tolower((unsigned char)u[i]);
	o[l] = 0; if (l > 4 && !strcmp(o + l - 4, ":443")) o[l - 4] = 0;
}
static void cloud_host(const char *u, char *o, size_t on) { char og[300]; cloud_origin(u, og, sizeof og); snprintf(o, on, "%s", *og ? og + 8 : "the server"); }
static void cloud_id(const char *acct, const char *kind, const char *url, const char *user, char out[17])
{
	uint64_t h = 1469598103934665603ULL; const char *parts[4] = { acct, kind, url, user };
	for (int i = 0; i < 4; i++) { for (const char *c = parts[i]; *c; c++) { h ^= (unsigned char)*c; h *= 1099511628211ULL; } h ^= 0xff; h *= 1099511628211ULL; }
	snprintf(out, 17, "%016llx", (unsigned long long)h);
}
/* ---- the account's own file, as its user */
static int cloud_become(unsigned uid)
{
	struct passwd *pw = getpwuid(uid); if (!pw || !uid) return -1;
	fsu.uid = uid; fsu.gid = pw->pw_gid; fsu_groups(pw->pw_name, pw->pw_gid); return fsu_become();
}
/* the file's text (NULL: none or not readable) */
static char *cloud_file_read(const char *acct, unsigned uid)
{
	int pf[2]; if (pipe2(pf, O_CLOEXEC)) return NULL;
	pid_t p = fork(); if (p < 0) { close(pf[0]); close(pf[1]); return NULL; }
	if (!p) {
		close(pf[0]); if (cloud_become(uid)) _exit(1);
		char f[600]; snprintf(f, sizeof f, "%s/%s/.config/rudolf/clouds", home_root, acct);
		int d = open(f, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK); struct stat st;
		if (d < 0 || fstat(d, &st) || !S_ISREG(st.st_mode) || st.st_uid != uid || st.st_size > 65536) _exit(1);
		char b[65536]; ssize_t n = read(d, b, sizeof b); if (n > 0 && write(pf[1], b, (size_t)n) != n) _exit(1);
		_exit(0);
	}
	close(pf[1]); str s = {0}; sadd(&s, "%s", ""); char b[4096]; ssize_t n;
	while ((n = read(pf[0], b, sizeof b - 1)) > 0 || (n < 0 && errno == EINTR)) if (n > 0 && s.n < 70000) { b[n] = 0; sadd(&s, "%s", b); }
	close(pf[0]); int w = 0; while (waitpid(p, &w, 0) < 0 && errno == EINTR) {}
	if (!WIFEXITED(w) || WEXITSTATUS(w)) { free(s.b); return NULL; }
	return s.b;
}
static int cloud_file_write(const char *acct, unsigned uid, const char *text)
{
	pid_t p = fork(); if (p < 0) return -1;
	if (!p) {
		if (cloud_become(uid)) _exit(1);
		char d[600], f[700], t[720]; snprintf(d, sizeof d, "%s/%s/.config", home_root, acct); mkdir(d, 0700);
		snprintf(d, sizeof d, "%s/%s/.config/rudolf", home_root, acct); mkdir(d, 0700);
		struct stat st; if (lstat(d, &st) || !S_ISDIR(st.st_mode) || st.st_uid != uid) _exit(1);
		snprintf(f, sizeof f, "%s/clouds", d); snprintf(t, sizeof t, "%s/.clouds.new", d); unlink(t);
		int o = open(t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); if (o < 0) _exit(1);
		size_t n = strlen(text); if (write(o, text, n) != (ssize_t)n || fsync(o) || close(o) || rename(t, f)) { unlink(t); _exit(1); }
		_exit(0);
	}
	int w = 0; while (waitpid(p, &w, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(w) && !WEXITSTATUS(w) ? 0 : -1;
}
/* the account's clouds (each line checked: one that is not right is left out) */
static int cloud_list(const char *acct, unsigned uid, cloud_t *v, int max)
{
	char *t = cloud_file_read(acct, uid); if (!t) return 0; int n = 0;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l && n < max; l = strtok_r(NULL, "\n", &sv)) {
		char *f[6] = {0}; int k = 0; for (char *x = l; k < 6; ) { f[k++] = x; char *e = strchr(x, '\t'); if (!e) break; *e = 0; x = e + 1; }
		if (k != 6) continue;
		cloud_t *c = &v[n]; char id2[17];
		if (strlen(f[0]) != 16 || (strcmp(f[1], "webdav") && strcmp(f[1], "nextcloud")) || !cloud_name_ok2(f[2]) || !cloud_url_ok(f[3]) || !cloud_url_ok(f[4]) || !cloud_text_ok(f[5], 250)) continue;
		cloud_id(acct, f[1], f[4], f[5], id2); if (strcmp(id2, f[0])) continue;
		snprintf(c->id, sizeof c->id, "%s", f[0]); snprintf(c->kind, sizeof c->kind, "%s", f[1]); snprintf(c->name, sizeof c->name, "%s", f[2]);
		snprintf(c->server, sizeof c->server, "%s", f[3]); snprintf(c->url, sizeof c->url, "%s", f[4]); snprintf(c->user, sizeof c->user, "%s", f[5]); n++;
	}
	free(t); return n;
}
static int cloud_save(const char *acct, unsigned uid, const cloud_t *v, int n)
{
	str s = {0}; sadd(&s, "%s", "");
	for (int i = 0; i < n; i++) sadd(&s, "%s\t%s\t%s\t%s\t%s\t%s\n", v[i].id, v[i].kind, v[i].name, v[i].server, v[i].url, v[i].user);
	int r = cloud_file_write(acct, uid, s.b); free(s.b); return r;
}
/* ---- the keyring (rudolf-portal as the account's user, in its session; rudolfd-shares.inc's way) */
static int cloud_pw(const char *id, char *pw, size_t pn)
{
	char au[32], ae[160]; pw[0] = 0; au_app_user(au, sizeof au, ae, sizeof ae); if (!strcmp(au, "rudolf")) return 0;
	char cmd[300]; snprintf(cmd, sizeof cmd, "set -a; . \"$0\"; set +a; exec " AU_PORTAL " --keyring-lookup cloud-%s", id);
	const char *a[] = { "/bin/su", "-s", "/bin/sh", au, "-c", cmd, ae, NULL }; int st;
	char *o = dev_run(a, NULL, 0, 20, 0, &st, NULL, 0);
	if (!st && o) { o[strcspn(o, "\r\n")] = 0; snprintf(pw, pn, "%s", o); }
	if (o) { explicit_bzero(o, strlen(o)); free(o); }
	return *pw != 0;
}
static int cloud_keep(const char *id, const char *pw, const char *label, int clear)
{
	char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae); if (!strcmp(au, "rudolf")) return -1;
	char cmd[300]; snprintf(cmd, sizeof cmd, "set -a; . \"$0\"; set +a; exec " AU_PORTAL " --keyring-%s cloud-%s \"$1\"", clear ? "clear" : "store", id);
	const char *a[] = { "/bin/su", "-s", "/bin/sh", au, "-c", cmd, ae, label, NULL }; int st;
	str in = {0}; if (!clear) sadd(&in, "%s\n", pw);
	char *o = dev_run(a, in.b, in.n, 20, 0, &st, NULL, 0); if (in.b) { explicit_bzero(in.b, in.n); free(in.b); } free(o);
	return st;
}
/* ---- rudolf-davfs, as nobody: its answer (NULL: it did not run) */
static char *cloud_ask(const char *what, const char *arg, const char *in, size_t inl, int secs)
{
	const char *av[] = { DAVFS_BIN, what, arg, NULL }; int st;
	char *o = dev_run(av, in, inl, secs, 1, &st, NULL, 0); if (o) trim(o);
	if (o && strncmp(o, "{\"ok\":", 6)) { free(o); return NULL; }
	return o;
}
static void cloud_err(struct req *r, const char *why, const char *url, long code)
{
	char m[500], h[300]; cloud_host(url, h, sizeof h); int c = 502;
	if (!strcmp(why, "password")) { c = 401; snprintf(m, sizeof m, "The name or password is not right."); }
	else if (!strcmp(why, "denied")) { c = 403; snprintf(m, sizeof m, "%s does not let this name in.", h); }
	else if (!strcmp(why, "notfound")) { c = 404; snprintf(m, sizeof m, "%s has no folder at that address.", h); }
	else if (!strcmp(why, "notdav")) { c = 422; snprintf(m, sizeof m, "That address on %s is not a WebDAV folder. Nextcloud's and ownCloud's end in /remote.php/dav/files/NAME/; a NAS box's is in its file services settings.", h); }
	else if (!strcmp(why, "notnextcloud")) { c = 404; snprintf(m, sizeof m, "%s is not a Nextcloud server (it has no Nextcloud sign-in).", h); }
	else if (!strcmp(why, "noanswer")) { c = 504; snprintf(m, sizeof m, "%s does not answer. Is the address right, and is this computer on the internet?", h); }
	else if (!strcmp(why, "certificate")) { c = 502; snprintf(m, sizeof m, "%s's certificate is not one this computer trusts (out of date, for another name, or made by the server itself), so nothing was sent to it.", h); }
	else if (!strcmp(why, "name")) { c = 404; snprintf(m, sizeof m, "No server called %s was found.", h); }
	else if (!strcmp(why, "http")) { c = 400; snprintf(m, sizeof m, "Use an address that starts with https://: a password sent over plain http can be read by anyone on the way."); }
	else if (!strcmp(why, "keyring")) { c = 500; snprintf(m, sizeof m, "The sign-in could not be kept in this account's keyring."); }
	else if (!strcmp(why, "expired")) { c = 410; snprintf(m, sizeof m, "The sign-in took too long: start it again."); }
	else { why = "proto"; snprintf(m, sizeof m, "%s answered in a way Rudolf OS does not understand%s.", h, code ? "" : " (or not at all)"); }
	str s = {0}; sadd(&s, "{\"ok\":false,\"error\":"); sjson(&s, m); sadd(&s, ",\"why\":\"%s\"", why); if (code) sadd(&s, ",\"code\":%ld", code); sadd(&s, "}");
	reply(r->fd, c, "application/json", s.b, s.n, NULL); free(s.b);
}
static void cloud_why(struct req *r, const char *o, const char *url)
{
	char why[40] = "proto"; const char *w = o ? strstr(o, "\"why\":\"") : NULL; if (w) snprintf(why, sizeof why, "%.*s", (int)strcspn(w + 7, "\""), w + 7);
	const char *cd = o ? strstr(o, "\"code\":") : NULL; cloud_err(r, why, url, cd ? atol(cd + 7) : 0);
}
static void cloud_json(str *s, const cloud_t *c, const char *mark)
{
	char p[200]; sadd(s, "{\"id\":\"%s\",\"kind\":\"%s\",\"name\":", c->id, c->kind); sjson(s, c->name);
	sadd(s, ",\"server\":"); sjson(s, c->server); sadd(s, ",\"user\":"); sjson(s, c->user);
	snprintf(p, sizeof p, RUN "/clouds/%s", c->id); char *rec = slurp(p, NULL); snprintf(p, sizeof p, RUN "/clouds/%s.state", c->id); char *st = slurp(p, NULL);
	char *ss = rec ? dj_str(dj_get(rec, "sess")) : NULL, *path = rec ? dj_str(dj_get(rec, "path")) : NULL, *state = st ? dj_str(dj_get(st, "state")) : NULL;
	int mine = ss && *mark && !strcmp(ss, mark), failed = !rec && state && !strcmp(state, "failed");
	static const char *const K[] = { "opening", "ready", "offline", "failed", NULL }; const char *now = "closed";
	if (mine) { now = "opening"; for (int i = 0; state && K[i]; i++) if (!strcmp(state, K[i])) now = K[i]; } else if (failed) now = "failed";
	sadd(s, ",\"state\":\"%s\"", now);
	if (!strcmp(now, "failed") || !strcmp(now, "offline")) { char *w = dj_str(dj_get(st, "why")); char why[40]; snprintf(why, sizeof why, "%s", w ? w : ""); free(w);
		for (char *x = why; *x; x++) if (!islower((unsigned char)*x)) { *x = 0; break; }
		sadd(s, ",\"why\":\"%s\"", why); }
	if (mine) {
		sadd(s, ",\"path\":"); sjson(s, path ? path : "");
		sadd(s, ",\"write\":%s", st && dj_true(dj_get(st, "write")) ? "true" : "false");
		double t = st ? dj_num(dj_get(st, "total"), 0) : 0, f = st ? dj_num(dj_get(st, "free"), 0) : 0;
		if (t > 0 && t < 1e18 && f >= 0 && f <= t) sadd(s, ",\"total\":%.0f,\"free\":%.0f", t, f);
	}
	sadd(s, "}"); free(rec); free(st); free(ss); free(path); free(state);
}
static int cloud_find(const char *acct, unsigned uid, const char *id, cloud_t *out, cloud_t *all, int *n)
{
	*n = cloud_list(acct, uid, all, CLOUD_MAX);
	for (int i = 0; i < *n; i++) if (!strcmp(all[i].id, id)) { *out = all[i]; return i; }
	return -1;
}
/* a cloud added for the account: kept in the keyring, then in its file (in that order: a line never names a password not kept) */
static void cloud_added(struct req *r, const char *acct, unsigned uid, cloud_t *c, const char *pw)
{
	static cloud_t all[CLOUD_MAX]; int n = cloud_list(acct, uid, all, CLOUD_MAX), at = -1;
	for (int i = 0; i < n; i++) if (!strcmp(all[i].id, c->id)) at = i;
	if (at < 0 && n >= CLOUD_MAX) { reply_err(r->fd, 409, "this account has as many clouds as it may: remove one first"); return; }
	char label[400], h[300]; cloud_host(c->url, h, sizeof h); snprintf(label, sizeof label, "Cloud %.60s (%.100s at %.200s)", c->name, c->user, h);
	if (cloud_keep(c->id, pw, label, 0)) { cloud_err(r, "keyring", c->url, 0); return; }
	if (at >= 0) all[at] = *c; else all[n++] = *c;
	if (cloud_save(acct, uid, all, n)) { cloud_keep(c->id, "", "", 1); reply_err(r->fd, 500, "the account's list of clouds could not be written"); return; }
	health_add("account", "a cloud was added: %.60s (%.100s, %s)", c->name, h, c->kind);
	char mark[100]; phone_sess(mark, sizeof mark);
	str s = {0}; sadd(&s, "{\"ok\":true,\"done\":true,\"cloud\":"); cloud_json(&s, c, mark); sadd(&s, "}"); reply_json(r->fd, &s);
}
/* the body's lines (at most 3), each into its own buffer; the body wiped */
static int cloud_body(struct req *r, char *a, size_t an, char *b, size_t bn)
{
	a[0] = b[0] = 0; if (!r->body || !r->blen) return 0;
	if (r->blen > 2400 || memchr(r->body, 0, r->blen)) return -1;
	char *t = malloc(r->blen + 1); if (!t) return -1; memcpy(t, r->body, r->blen); t[r->blen] = 0; explicit_bzero(r->body, r->blen);
	char *l2 = strchr(t, '\n'); if (l2) *l2++ = 0;
	t[strcspn(t, "\r")] = 0; if (l2) l2[strcspn(l2, "\r\n")] = 0;
	int bad = strlen(t) >= an || (l2 && strlen(l2) >= bn);
	if (!bad) { snprintf(a, an, "%s", t); if (l2) snprintf(b, bn, "%s", l2); }
	explicit_bzero(t, r->blen + 1); free(t); return bad ? -1 : 0;
}
static void cloud_login_clean(void)
{
	DIR *d = opendir(CLOUD_LOGIN); struct dirent *e; time_t now = time(NULL);
	while (d && (e = readdir(d))) { if (e->d_name[0] == '.') continue; char p[300]; struct stat st; snprintf(p, sizeof p, CLOUD_LOGIN "/%s", e->d_name); if (!lstat(p, &st) && now - st.st_mtime > 1200) unlink(p); }
	if (d) closedir(d);
}
static void api_cloud(struct req *r, const char *what, int post)
{
	char acct[80], mark[100]; int kind; unsigned uid = cloud_who(acct, sizeof acct, &kind); phone_sess(mark, sizeof mark);
	static cloud_t all[CLOUD_MAX]; cloud_t c; memset(&c, 0, sizeof c);
	if (!*what) {
		if (post) { reply_err(r->fd, 405, "use GET"); return; }
		int n = kind == 1 ? cloud_list(acct, uid, all, CLOUD_MAX) : 0;
		str s = {0}; sadd(&s, "{\"ok\":true,\"who\":\"%s\",\"clouds\":[", kind == 1 ? "account" : kind == 2 ? "guest" : "nobody");
		for (int i = 0; i < n; i++) { if (i) sadd(&s, ","); cloud_json(&s, &all[i], mark); }
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	int login = !strcmp(what, "login");
	if (strcmp(what, "add") && !login && strcmp(what, "open") && strcmp(what, "close") && strcmp(what, "remove")) { reply_err(r->fd, 404, "unknown cloud request"); return; }
	if (!post && !login) { reply_err(r->fd, 405, "use POST"); return; }
	if (kind != 1 || !uid) { reply_err(r->fd, 403, kind == 2 ? "Guest keeps no clouds: sign in to an account" : "sign in to an account to use a cloud"); return; }
	if (!strcmp(what, "add")) {
		const char *q = qparam(r->query, "kind"); if (!q || strcmp(q, "webdav")) { reply_err(r->fd, 400, "kind: webdav (Nextcloud: cloud/login)"); return; }
		q = qparam(r->query, "url"); snprintf(c.url, sizeof c.url, "%s", q ? q : "");
		if (!strncmp(c.url, "http://", 7)) { cloud_err(r, "http", c.url, 0); return; }
		if (!cloud_url_ok(c.url)) { reply_err(r->fd, 400, "url: the folder's address, https://..."); return; }
		if (c.url[strlen(c.url) - 1] != '/' && strlen(c.url) < sizeof c.url - 1) strcat(c.url, "/");
		char pw[1100]; if (cloud_body(r, c.user, sizeof c.user, pw, sizeof pw) || !cloud_text_ok(c.user, 250) || !*pw) { explicit_bzero(pw, sizeof pw); reply_err(r->fd, 400, "the name and the password: a line each"); return; }
		q = qparam(r->query, "name"); char h[300]; cloud_host(c.url, h, sizeof h); h[60] = 0; snprintf(c.name, sizeof c.name, "%.63s", q && *q ? q : h);
		if (!cloud_name_ok2(c.name)) { explicit_bzero(pw, sizeof pw); reply_err(r->fd, 400, "name: at most 60 letters, no /"); return; }
		snprintf(c.kind, sizeof c.kind, "webdav"); snprintf(c.server, sizeof c.server, "%s", c.url); cloud_id(acct, c.kind, c.url, c.user, c.id);
		str in = {0}; sadd(&in, "%s\n%s\n", c.user, pw);
		char *o = cloud_ask("probe", c.url, in.b, in.n, 40); explicit_bzero(in.b, in.n); free(in.b);
		if (!o || strncmp(o, "{\"ok\":true", 10)) { explicit_bzero(pw, sizeof pw); cloud_why(r, o, c.url); free(o); return; }
		free(o); cloud_added(r, acct, uid, &c, pw); explicit_bzero(pw, sizeof pw); return;
	}
	if (login && post) {
		const char *q = qparam(r->query, "url"); char srv[1024]; snprintf(srv, sizeof srv, "%s%s", q && strncmp(q, "https://", 8) && strncmp(q, "http://", 7) ? "https://" : "", q ? q : "");
		if (!strncmp(srv, "http://", 7)) { cloud_err(r, "http", srv, 0); return; }
		size_t L = strlen(srv); if (L && srv[L - 1] != '/' && L < sizeof srv - 1) { srv[L++] = '/'; srv[L] = 0; }
		if (!cloud_url_ok(srv) || strchr(srv, '?')) { reply_err(r->fd, 400, "url: the Nextcloud server's address"); return; }
		q = qparam(r->query, "name"); char nm[64] = ""; if (q && *q) { if (!cloud_name_ok2(q)) { reply_err(r->fd, 400, "name: at most 60 letters, no /"); return; } snprintf(nm, sizeof nm, "%s", q); }
		cloud_login_clean();
		char *o = cloud_ask("login-start", srv, NULL, 0, 40);
		if (!o || strncmp(o, "{\"ok\":true", 10)) { cloud_why(r, o, srv); free(o); return; }
		char *login = dj_str(dj_get(o, "login")), *ep = dj_str(dj_get(o, "endpoint")), *tok = dj_str(dj_get(o, "token")); free(o);
		char a[300], b2[300], c2[300]; cloud_origin(srv, a, sizeof a); cloud_origin(login, b2, sizeof b2); cloud_origin(ep, c2, sizeof c2);
		if (!login || !ep || !tok || !cloud_url_ok(login) || !cloud_url_ok(ep) || strcmp(a, b2) || strcmp(a, c2) || !cloud_text_ok(tok, 256)) { free(login); free(ep); if (tok) explicit_bzero(tok, strlen(tok)); free(tok); cloud_err(r, "proto", srv, 200); return; }
		unsigned char rb[16]; char poll[33]; if (getrandom(rb, sizeof rb, 0) != (ssize_t)sizeof rb) { free(login); free(ep); explicit_bzero(tok, strlen(tok)); free(tok); reply_err(r->fd, 500, "no random"); return; }
		for (int i = 0; i < 16; i++) sprintf(poll + 2 * i, "%02x", rb[i]);
		mkdir(CLOUD_LOGIN, 0700); char p[300]; snprintf(p, sizeof p, CLOUD_LOGIN "/%s", poll);
		str t = {0}; sadd(&t, "%s\n%s\n%s\n%s\n%s\n", acct, srv, ep, tok, nm);
		int f = open(p, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); int ok = f >= 0 && write(f, t.b, t.n) == (ssize_t)t.n; if (f >= 0) close(f);
		explicit_bzero(t.b, t.n); free(t.b); explicit_bzero(tok, strlen(tok)); free(tok); free(ep);
		if (!ok) { unlink(p); free(login); reply_err(r->fd, 500, "the sign-in could not be started"); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"login\":"); sjson(&s, login); sadd(&s, ",\"poll\":\"%s\"}", poll); free(login); reply_json(r->fd, &s); return;
	}
	if (login) {
		const char *q = qparam(r->query, "poll"); char poll[40]; snprintf(poll, sizeof poll, "%s", q ? q : "");
		if (strlen(poll) != 32 || strspn(poll, "0123456789abcdef") != 32) { reply_err(r->fd, 400, "poll: the sign-in's number"); return; }
		char p[300]; snprintf(p, sizeof p, CLOUD_LOGIN "/%s", poll); struct stat st;
		if (lstat(p, &st) || !S_ISREG(st.st_mode)) { cloud_err(r, "expired", "", 0); return; }
		if (time(NULL) - st.st_mtime > 1200) { unlink(p); cloud_err(r, "expired", "", 0); return; }
		char *t = slurp(p, NULL); if (!t) { cloud_err(r, "expired", "", 0); return; }
		char *L[5] = {0}; int k = 0; for (char *x = t; k < 5 && x; ) { L[k++] = x; char *e = strchr(x, '\n'); if (!e) break; *e = 0; x = e + 1; }
		if (k < 5 || strcmp(L[0], acct)) { explicit_bzero(t, strlen(t)); free(t); reply_err(r->fd, 403, "another account's sign-in"); return; }
		char srv[1024], ep[1100], nm[64]; snprintf(srv, sizeof srv, "%s", L[1]); snprintf(ep, sizeof ep, "%s", L[2]); snprintf(nm, sizeof nm, "%s", L[4]);
		str in = {0}; sadd(&in, "%s\n", L[3]); explicit_bzero(t, strlen(t)); free(t);
		char *o = cloud_ask("login-poll", ep, in.b, in.n, 40); explicit_bzero(in.b, in.n); free(in.b);
		if (!o || strncmp(o, "{\"ok\":true", 10)) { cloud_why(r, o, srv); free(o); return; }
		if (!strstr(o, "\"done\":true")) { free(o); str s = {0}; sadd(&s, "{\"ok\":true,\"done\":false}"); reply_json(r->fd, &s); return; }
		char *server = dj_str(dj_get(o, "server")), *user = dj_str(dj_get(o, "user")), *pw = dj_str(dj_get(o, "password")); explicit_bzero(o, strlen(o)); free(o);
		unlink(p);
		char a[300], b2[300]; cloud_origin(srv, a, sizeof a); cloud_origin(server ? server : "", b2, sizeof b2);
		int bad = !server || !user || !pw || !cloud_url_ok(server) || strcmp(a, b2) || !cloud_text_ok(user, 200) || !cloud_text_ok(pw, 1000);
		if (!bad) {
			snprintf(c.kind, sizeof c.kind, "nextcloud"); snprintf(c.user, sizeof c.user, "%s", user);
			snprintf(c.server, sizeof c.server, "%s%s", server, server[strlen(server) - 1] == '/' ? "" : "/");
			char eu[800]; size_t e = 0; static const char X[] = "0123456789ABCDEF";
			for (const unsigned char *x = (const unsigned char *)user; *x && e + 4 < sizeof eu; x++) { if (isalnum(*x) || strchr("-._~@", *x)) eu[e++] = (char)*x; else { eu[e++] = '%'; eu[e++] = X[*x >> 4]; eu[e++] = X[*x & 15]; } }
			eu[e] = 0;
			int ul = snprintf(c.url, sizeof c.url, "%sremote.php/dav/files/%s/", c.server, eu);
			char h[300]; cloud_host(c.server, h, sizeof h); snprintf(c.name, sizeof c.name, "%.60s", *nm ? nm : h);
			bad = ul < 0 || ul >= (int)sizeof c.url || strlen(c.server) + 2 >= sizeof c.server || !cloud_url_ok(c.url) || !cloud_url_ok(c.server) || !cloud_name_ok2(c.name);
			cloud_id(acct, c.kind, c.url, c.user, c.id);
		}
		if (bad) { if (pw) explicit_bzero(pw, strlen(pw)); free(pw); free(user); free(server); cloud_err(r, "proto", srv, 200); return; }
		cloud_added(r, acct, uid, &c, pw); explicit_bzero(pw, strlen(pw)); free(pw); free(user); free(server); return;
	}
	/* the rest name one of the account's clouds */
	const char *q = qparam(r->query, "id"); char id[20]; snprintf(id, sizeof id, "%s", q ? q : "");
	if (strlen(id) != 16 || strspn(id, "0123456789abcdef") != 16) { reply_err(r->fd, 400, "id: which cloud?"); return; }
	int n, at = cloud_find(acct, uid, id, &c, all, &n);
	if (at < 0) { reply_err(r->fd, 404, "this account has no such cloud"); return; }
	if (!strcmp(what, "close") || !strcmp(what, "remove")) {
		const char *av[] = { "drives", "cloud-close", id, NULL }; int st = root_run(av);
		if (st == 5) { reply_err(r->fd, 409, "a file in it is still open"); return; }
		if (st) { reply_err(r->fd, 500, "it could not be closed"); return; }
		if (!strcmp(what, "close")) { reply_ok(r->fd, "closed"); return; }
		char pw[1100]; int had = cloud_pw(id, pw, sizeof pw);
		if (had && !strcmp(c.kind, "nextcloud")) {   /* (the app password given back; not reached: it stays in Nextcloud's list of devices, which says so) */
			str in = {0}; sadd(&in, "%s\n%s\n", c.user, pw); char *o = cloud_ask("revoke", c.server, in.b, in.n, 30); explicit_bzero(in.b, in.n); free(in.b); free(o);
		}
		explicit_bzero(pw, sizeof pw); cloud_keep(id, "", "", 1);
		for (int i = at; i + 1 < n; i++) all[i] = all[i + 1];
		if (cloud_save(acct, uid, all, n - 1)) { reply_err(r->fd, 500, "the account's list of clouds could not be written"); return; }
		char p[300]; snprintf(p, sizeof p, RUN "/clouds/%s.state", id); unlink(p);
		health_add("account", "a cloud was removed: %.60s", c.name); reply_ok(r->fd, "removed"); return;
	}
	/* open */
	char pw[1100]; if (!cloud_pw(id, pw, sizeof pw)) { cloud_err(r, "keyring", c.url, 0); return; }
	str in = {0}; sadd(&in, "%s\n%s\n%s\n", c.url, c.user, pw); explicit_bzero(pw, sizeof pw);
	const char *av[] = { "drives", "cloud-open", id, c.name, NULL }; char out[300];
	int st = root_home_ask(av, in.b, in.n, out, sizeof out); explicit_bzero(in.b, in.n); free(in.b);
	if (st) { reply_err(r->fd, st == 5 ? 409 : st == 2 ? 403 : 500, st == 5 ? "too many clouds are open: close one first" : st == 2 ? "it may not be opened here" : "it could not be opened"); return; }
	str s = {0}; sadd(&s, "{\"ok\":true,\"cloud\":"); cloud_json(&s, &c, mark); sadd(&s, "}"); reply_json(r->fd, &s);
}
