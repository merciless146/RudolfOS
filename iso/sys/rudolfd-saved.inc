/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 20, item 7; the owner,
 * 2026-12-02: saved web pages' scripts "Run them, sandboxed"): a web page saved to C: opens in Oracle in a frame of its own, from an
 * address of its own that serves only that page's folder.
 * The page and the files beside it are the desktop's (C: is the page's storage, and the files kept on the disk are read through
 * their own links), so the desktop hands them here, and rudolfd serves them back:
 *   POST oracle/saved/new                    a new page's folder: {"ok":true,"id":ID,"url":"/sp/ID/"} (ID: 32 hex digits from
 *                                            /dev/urandom, unguessable; at most SP_KEEP folders, the oldest removed first)
 *   POST oracle/saved/put?id=ID&path=REL     one file (the body), REL its place in the page's folder (lower case, as C: ignores
 *                                            case; letters, digits and . _ - ~ + , ( ) @ ! $ & ' = and space, at most SP_DEPTH folders
 *                                            deep, no name starting with "." and never ".."); refused past SP_FILES files or SP_BYTES
 *   POST oracle/saved/drop?id=ID             the folder removed (the tab closed or another page opened in it)
 * GET /sp/ID/REL (no token: a frame cannot send one; from the desktop only, the peer check, as the page itself): the file, with
 *   Content-Security-Policy: sandbox allow-scripts (no allow-same-origin: an origin of its own, so no desktop storage, no cookies, no
 *   token, no access to the page that shows it), and a policy that lets it load only its own folder (this address, its path: never
 *   rudolfd's API, the desktop's page or another saved page) and the internet over https: and wss: (never http:, so never
 *   127.0.0.1's other services); scripts inline and eval, as a web page's. Served only to the account that opened it (HOME_SESSION
 *   when it was made; nobody signed in is "-"). Never through a link: every folder and the file opened with O_NOFOLLOW, one name at a
 *   time, under the page's own folder; rudolfd made every one of them itself, as regular files and folders. */
#define SP_DIR RUN "/sp"
#define SP_KEEP 4
#define SP_FILES 400
#define SP_BYTES (24ll << 20)
#define SP_DEPTH 6
#ifndef SP_ORIGINS
#define SP_ORIGINS "http://127.0.0.1:8080", "http://localhost:8080"   /* (the desktop's address: rudolfd's port; a test may give another) */
#endif
static int sp_id_ok(const char *id) { return id && strlen(id) == 32 && strspn(id, "0123456789abcdef") == 32; }
static void sp_acct(char *a, size_t n)
{
	char *cur = slurp(HOME_SESSION, NULL); if (cur) trim(cur);
	snprintf(a, n, "%s", cur && home_acct_ok(cur) ? cur : "-"); free(cur);
}
/* REL made lower case and checked; 0 when refused */
static int sp_rel(const char *in, char *out, size_t on)
{
	size_t l = in ? strlen(in) : 0; if (!l || l >= on || l > 240 || strstr(in, "..")) return 0;
	int depth = 0; const char *seg = in;
	for (size_t i = 0; i <= l; i++) {
		char c = in[i];
		if (c == '/' || !c) { if (i == (size_t)(seg - in) || *seg == '.' || *seg == ' ' || ++depth > SP_DEPTH + 1) return 0; seg = in + i + 1; if (c) out[i] = '/'; continue; }
		c = (char)tolower((unsigned char)c);
		if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || strchr("._-~+,()@!$&'= ", c))) return 0;
		out[i] = c;
	}
	out[l] = 0; return 1;
}
/* the page's folder (its fd, O_PATH-free: read and written below it), and whose it is */
static int sp_folder(const char *id, char *acct, size_t an)
{
	if (!sp_id_ok(id)) return -1;
	int top = open(SP_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (top < 0) return -1;
	int d = openat(top, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(top); if (d < 0) return -1;
	if (acct) { acct[0] = 0; int f = openat(d, ".acct", O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f >= 0) { ssize_t k = read(f, acct, an - 1); acct[k > 0 ? k : 0] = 0; close(f); trim(acct); } }
	return d;
}
/* the folder holding REL's last name (made when MAKE), and that name; -1 when it is not there or not a plain folder */
static int sp_parent(int d, const char *rel, int make, char *last, size_t ln)
{
	char b[256]; snprintf(b, sizeof b, "%s", rel); int cur = dup(d); char *p = b, *sl;
	while (cur >= 0 && (sl = strchr(p, '/'))) {
		*sl = 0; if (make) mkdirat(cur, p, 0700);
		int nx = openat(cur, p, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(cur); cur = nx; p = sl + 1;
	}
	snprintf(last, ln, "%s", p); return cur;
}
static long long sp_used(int d, int *files)
{
	int f = openat(d, ".used", O_RDONLY | O_NOFOLLOW | O_CLOEXEC); char b[64] = ""; long long u = 0; int n = 0;
	if (f >= 0) { ssize_t k = read(f, b, sizeof b - 1); b[k > 0 ? k : 0] = 0; close(f); sscanf(b, "%lld %d", &u, &n); }
	if (files) *files = n;
	return u;
}
/* at most SP_KEEP folders: the oldest go */
static void sp_trim(void)
{
	for (int round = 0; round < 64; round++) {
		DIR *dd = opendir(SP_DIR); if (!dd) return; struct dirent *e; int n = 0; char old[40] = ""; time_t ot = 0;
		while ((e = readdir(dd))) { if (!sp_id_ok(e->d_name)) continue; struct stat st; if (fstatat(dirfd(dd), e->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue; n++;
			if (!*old || st.st_mtime < ot) { snprintf(old, sizeof old, "%s", e->d_name); ot = st.st_mtime; } }
		if (n < SP_KEEP || !*old) { closedir(dd); return; }
		dl_rmtree_at(dirfd(dd), old, 0); closedir(dd);
	}
}
static void api_saved(struct req *r, const char *what, int post)
{
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	char acct[80], who[80]; sp_acct(acct, sizeof acct);
	if (!strcmp(what, "new")) {
		mkdir(RUN, 0755); mkdir(SP_DIR, 0700); sp_trim();
		unsigned char rb[16]; char id[33]; int rf = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
		if (rf < 0 || read(rf, rb, 16) != 16) { if (rf >= 0) close(rf); reply_err(r->fd, 500, "no randomness"); return; }
		close(rf); for (int i = 0; i < 16; i++) sprintf(id + i * 2, "%02x", rb[i]);
		int top = open(SP_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (top < 0 || mkdirat(top, id, 0700)) { if (top >= 0) close(top); reply_err(r->fd, 500, "the page's folder could not be made"); return; }
		int d = openat(top, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(top);
		int f = d >= 0 ? openat(d, ".acct", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600) : -1;
		if (f >= 0) { if (write(f, acct, strlen(acct)) < 0) {} close(f); } if (d >= 0) close(d);
		str s = {0}; sadd(&s, "{\"ok\":true,\"id\":\"%s\",\"url\":\"/sp/%s/\"}", id, id); reply_json(r->fd, &s); return;
	}
	const char *id = qparam(r->query, "id"); int d = sp_folder(id, who, sizeof who);
	if (d < 0) { reply_err(r->fd, 404, "no such page"); return; }
	if (strcmp(who, acct)) { close(d); reply_err(r->fd, 403, "another account's page"); return; }
	if (!strcmp(what, "drop")) { close(d); int top = open(SP_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (top >= 0) { dl_rmtree_at(top, id, 0); close(top); } reply_ok(r->fd, "dropped"); return; }
	if (strcmp(what, "put")) { close(d); reply_err(r->fd, 404, "unknown request"); return; }
	char rel[256], last[256]; if (!sp_rel(qparam(r->query, "path"), rel, sizeof rel)) { close(d); reply_err(r->fd, 400, "path: a name in the page's folder"); return; }
	int nf = 0; long long used = sp_used(d, &nf);
	if (nf >= SP_FILES || used + (long long)r->blen > SP_BYTES) { close(d); reply_err(r->fd, 413, "the page's folder is full"); return; }
	int pd = sp_parent(d, rel, 1, last, sizeof last);
	int f = pd >= 0 ? openat(pd, last, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600) : -1; if (pd >= 0) close(pd);
	if (f < 0) { close(d); reply_err(r->fd, errno == EEXIST ? 409 : 400, errno == EEXIST ? "already there" : "the file could not be made"); return; }
	size_t w = 0; while (w < r->blen) { ssize_t k = write(f, r->body + w, r->blen - w); if (k <= 0) break; w += (size_t)k; } close(f);
	int uf = openat(d, ".used", O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (uf >= 0) { char b[64]; int l = snprintf(b, sizeof b, "%lld %d\n", used + (long long)w, nf + 1); if (write(uf, b, l) < 0) {} close(uf); }
	close(d);
	if (w != r->blen) { reply_err(r->fd, 500, "the file could not be written"); return; }
	reply_ok(r->fd, "kept");
}
static void serve_fd_x(struct req *r, int f, const char *path, int dl, const char *force);
/* GET /sp/ID/REL */
static void sp_serve(struct req *r)
{
	char id[40], rel[256], raw[2048], acct[80], who[80], last[256]; const char *p = r->path + 4, *sl = strchr(p, '/');
	if (!sl || sl - p != 32) { reply_err(r->fd, 404, "not found"); return; }
	snprintf(id, sizeof id, "%.32s", p); snprintf(raw, sizeof raw, "%s", sl + 1); urldecode(raw);
	if (!sp_rel(raw, rel, sizeof rel)) { reply_err(r->fd, 404, "not found"); return; }
	int d = sp_folder(id, who, sizeof who); sp_acct(acct, sizeof acct);
	if (d < 0 || strcmp(who, acct)) { if (d >= 0) close(d); reply_err(r->fd, 404, "not found"); return; }
	int pd = sp_parent(d, rel, 0, last, sizeof last); close(d);
	int f = pd >= 0 ? openat(pd, last, O_RDONLY | O_NOFOLLOW | O_CLOEXEC) : -1; if (pd >= 0) close(pd);
	static const char *const O[] = { SP_ORIGINS }; char own[600] = ""; size_t ol = 0;
	for (size_t i = 0; i < sizeof O / sizeof *O; i++) ol += snprintf(own + ol, sizeof own - ol, "%s%s/sp/%s/", i ? " " : "", O[i], id);
	char hd[2048]; snprintf(hd, sizeof hd, "Access-Control-Allow-Origin: *\r\nContent-Security-Policy: sandbox allow-scripts; default-src %s https: data: blob: 'unsafe-inline' 'unsafe-eval'; "
		"connect-src %s https: wss:; object-src 'none'; base-uri %s https:; form-action 'none'\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n", own, own, own);
	serve_fd_x(r, f, last, 0, hd);
}
