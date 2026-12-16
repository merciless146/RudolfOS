/* (included by rudolfd.c after rudolfd-csp.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 1,
 * item 5): an administrator approves ONE place the page's HTML check (Trusted Types) refused.
 *
 * Why. Since item 3 a plain string handed to an HTML sink is refused on the desktop page, on every engine: the place throws and
 * draws nothing. htmlsinks.py finds such a place before a release; one it cannot see (el[name]=..., a library's) would leave
 * something missing in a window until the next release. The owner (2026-12-07): "B: approve one place": never a switch for the
 * whole page, and never a question at the moment of the refusal, since a script that got in could provoke one hoping for a yes.
 *
 * A place is a line of the page's own code and a column in it, as the engine reports it (RUN/tt-reports.log, tt_report): never
 * something a report says about itself. rudolfd reads the line from its OWN files (the page it serves, its a/ and lib/ scripts)
 * and names the place by the SHA-256 of that line with the line before and after it, and the column: "HASH-COLUMN". So
 *   - what is shown in Settings is the code itself, not a report's words, and never what was written (a document's text);
 *   - a report made up by a script in the page can name only a line that is really there, and the administrator sees that line;
 *   - an approval follows the code, not a line number: in a later release the same lines are found where they moved to, and once
 *     they were converted (or changed at all) there is nothing to find: the approval is dropped at that release's first start
 *     (tta_start), and until then no page gets it.
 * Not approvable, only listed: a place that is not in the page's own files (a frame's own page), one whose line does not write HTML
 * at all (a report that does not match the code: a module the native apps' page runs as text is reported under the page's name), a
 * script's text or address (only HTML sinks: the page's "default" policy makes no script and no address).
 *
 *   GET  tt/places            {"ok":true,"refused":[{"id","file","line","col","sink","code","at","can","why"}],"more":N,
 *                              "approved":[{"id","file","line","sink","code","who","when"}],"max":N}: since the computer started;
 *                              each place once (a report in an app's window and one in the desktop's page are the same code)
 *   POST tt/approve?id=ID     an administrator's, checked here for this very request (rudolfd-fresh.inc: FR_ALWAYS, so also while
 *                              "Ask again before system changes" is off). Only an ID refused since the computer started
 *   POST tt/remove?id=ID      needs nothing (it only makes the page stricter)
 *
 * The list: PERSIST/etc/rudolf/tt-approved, root's (0600), one place a line; at most TTA_MAX. The page cannot add to it: it has only
 * the requests above, and what it keeps itself is never read. How it reaches the page (serve_index): with no approval nothing
 * changes at all, and the policy names no "default", so no script can make one. With one, rudolfd adds to the page it serves the
 * places as data (<script type="application/json" id="rudolfd-tt">, read and taken out by tt64.js before any other code can) and
 * the one word "default" to both copies of the policy (the header and the page's own meta); tt64.js makes that policy, which lets
 * a plain string in only when the call came from one of the places, at the sink it was refused at. Each page load reads the list
 * again. Host test: iso/qt/host/ttplace164_t.sh; the page: iso/qt/shell2/ttplace164_t.js, iso/qt/webkit/ttplace164_ci.py. */
#ifndef TTA_FILE
#define TTA_FILE PERSIST "/etc/rudolf/tt-approved"
#endif
#define TTA_MAX 16
#define TTA_LIST 100   /* (refused places listed) */
typedef struct { char hash[65], sink[48], file[120], who[100], code[420], at[32], why[160]; long col, line, when; size_t len; int can; } ttplace;

/* ---- a place in a file ---- */
/* line LN (from 1) of T: where it starts and ends (the newline left out); 0 when there is none */
static int ttp_line(const char *t, size_t n, long ln, const char **b, const char **e)
{
	const char *p = t, *z = t + n; if (ln < 1) return 0;
	for (long i = 1; i < ln; i++) { p = memchr(p, '\n', z - p); if (!p) return 0; p++; }
	if (p >= z && ln > 1) return 0;
	const char *q = memchr(p, '\n', z - p); *b = p; *e = q ? q : z; return 1;
}
/* SHA-256 (hex) of the line B..E with the one before it and the one after it */
static void ttp_hash(const char *t, size_t n, const char *b, const char *e, char *hx)
{
	const char *b0 = b; if (b0 > t) { b0--; while (b0 > t && b0[-1] != '\n') b0--; }
	const char *z = t + n, *e1 = e; if (e1 < z) { e1++; while (e1 < z && *e1 != '\n') e1++; }
	dsha256 s; uint8_t d[32]; dsha256_init(&s); dsha256_add(&s, b0, e1 - b0); dsha256_end(&s, d); fresh_hex(d, 32, hx);
}
/* the byte a column (from 1, in UTF-16 units, as the engines count) of the line B..E is at; NULL past its end */
static const char *ttp_col(const char *b, const char *e, long col)
{
	long u = 1; const char *p = b;
	while (p < e && u < col) { unsigned char c = *p++; u += c >= 0xf0 ? 2 : 1; while (p < e && ((unsigned char)*p & 0xc0) == 0x80) p++; }
	return u == col && col >= 1 ? p : NULL;
}
/* the code around the place, on one line, with "…" where it was cut; and whether it writes HTML there at all (see the top) */
static int ttp_code(const char *b, const char *e, const char *at, char *out, size_t on)
{
	const char *l = at - b > 110 ? at - 110 : b, *r = e - at > 170 ? at + 170 : e;
	while (l < at && ((unsigned char)*l & 0xc0) == 0x80) l++;
	while (r > at && r < e && ((unsigned char)*r & 0xc0) == 0x80) r--;
	while (l < at && (*l == ' ' || *l == '\t')) l++;
	size_t o = 0; if (l > b && l[-1] != ' ' && l[-1] != '\t') { memcpy(out, "…", 3); o = 3; }
	for (const char *p = l; p < r && o + 8 < on; p++) { char c = (unsigned char)*p < 0x20 || *p == 0x7f ? ' ' : *p; if (c != ' ' || (o && out[o - 1] != ' ')) out[o++] = c; }   /* (spaces together are one, as the page shows them) */
	while (o && out[o - 1] == ' ') o--;
	if (r < e) { memcpy(out + o, "…", 3); o += 3; }
	out[o] = 0;
	static const char *const W[] = { "innerHTML", "outerHTML", "insertAdjacentHTML", "srcdoc", "parseFromString", "createContextualFragment", "insertHTML",
		"execCommand", "document.write", ".write(", ".writeln(", "HTMLUnsafe", "setAttribute", "Object.assign", "Reflect.", "]=", "] =", "](", NULL };   /* (the last three: a name worked out, el[k]=h, el[k](h)) */
	for (int i = 0; W[i]; i++) if (memmem(l, r - l, W[i], strlen(W[i]))) return 1;
	return 0;
}
/* the one line of T with this hash (LEN: its length, so only lines as long are hashed): its number, 0 when there is none or more than one */
static long ttp_find(const char *t, size_t n, const char *hash, size_t len)
{
	long ln = 0, hit = 0; const char *p = t, *z = t + n;
	while (p < z) {
		const char *q = memchr(p, '\n', z - p), *e = q ? q : z; ln++;
		if ((size_t)(e - p) == len) { char hx[65]; ttp_hash(t, n, p, e, hx); if (!strcmp(hx, hash)) { if (hit) return 0; hit = ln; } }
		if (!q) break;
		p = q + 1;
	}
	return hit;
}
/* ---- the page's own files, by the name a report has: "-" the desktop's page, HEX16.html the apps' page (a/), else a script of a/ or
   lib/. url: how the page sees it ("-" for the page itself). ---- */
static char *ttp_file(const char *root, const char *name, size_t *n, char *url, size_t un)
{
	char p[700]; *n = 0;
	if (!strcmp(name, "-")) { snprintf(url, un, "-"); snprintf(p, sizeof p, "%s/index.html", root); return slurp(p, n); }
	size_t l = strlen(name); if (l < 4 || l > 80 || name[0] == '.') return NULL;
	for (const char *c = name; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("._-", *c)) return NULL;
	int html = l == 21 && !strcmp(name + 16, ".html") && strspn(name, "0123456789abcdef") == 16;
	if (!html && strcmp(name + l - 3, ".js") && strcmp(name + l - 4, ".mjs")) return NULL;
	const char *const R[] = { root, WWW }, *const D[] = { "a", "lib" };
	for (int d = 0; d < (html ? 1 : 2); d++) for (int i = 0; i < 2; i++) {
		snprintf(p, sizeof p, "%s/%s/%s", R[i], D[d], name); char *t = slurp(p, n);
		if (t) { if (html) snprintf(url, un, "-"); else snprintf(url, un, "/%s/%s", D[d], name); return t; }
	}
	return NULL;
}
/* what is at FILE:LINE:COL, filled into P (hash, len, code, can, why) */
static void ttp_fill(ttplace *p, const char *t, size_t n)
{
	const char *b, *e, *at; p->can = 0; p->hash[0] = p->code[0] = 0;
	if (!t) { snprintf(p->why, sizeof p->why, "It is not in the desktop's own page (a frame of its own, or code that is not Rudolf OS's)."); return; }
	if (!ttp_line(t, n, p->line, &b, &e) || !(at = ttp_col(b, e, p->col))) { snprintf(p->why, sizeof p->why, "The place reported is not in the page."); return; }
	ttp_hash(t, n, b, e, p->hash); p->len = e - b;
	int w = ttp_code(b, e, at, p->code, sizeof p->code);
	static const char *const S[] = { "Element innerHTML", "Element outerHTML", "Element insertAdjacentHTML", "ShadowRoot innerHTML", "HTMLIFrameElement srcdoc",
		"DOMParser parseFromString", "Range createContextualFragment", "Document write", "Document writeln", "Document execCommand", "Element setHTMLUnsafe",
		"ShadowRoot setHTMLUnsafe", "Document parseHTMLUnsafe", "-", NULL };   /* ("-": WebKit does not say which) */
	int s = 0; for (int i = 0; S[i]; i++) if (!strcmp(S[i], p->sink)) s = 1;
	if (!s) snprintf(p->why, sizeof p->why, "It would run a script, not show HTML: never approved.");
	else if (!w) snprintf(p->why, sizeof p->why, "The line there does not write HTML: the report does not match the page's code.");
	else if (ttp_find(t, n, p->hash, p->len) != p->line) snprintf(p->why, sizeof p->why, "The same lines are in the page more than once: it cannot be told apart.");
	else { p->can = 1; p->why[0] = 0; }
}
/* ---- the approvals ---- */
static void ttp_id(const ttplace *p, char *id, size_t n) { snprintf(id, n, "%s-%ld", p->hash, p->col); }
static int ttp_same(const ttplace *a, const ttplace *b) { return a->hash[0] && !strcmp(a->hash, b->hash) && a->col == b->col; }
/* HASH COL LEN WHEN WHO SINK FILE LINE CODE, tabs between */
static int tta_load(ttplace *A)
{
	char *t = slurp(TTA_FILE, NULL); int n = 0; if (!t) return 0;
	for (char *p = t; *p && n < TTA_MAX; ) {
		char *e = strchr(p, '\n'); if (e) *e = 0;
		char *f[9]; int k = 0; for (char *q = p; k < 9; ) { f[k++] = q; if (k == 9) break; q = strchr(q, '\t'); if (!q) break; *q++ = 0; }
		ttplace *a = &A[n]; memset(a, 0, sizeof *a);
		if (k == 9 && strlen(f[0]) == 64 && strspn(f[0], "0123456789abcdef") == 64 && atol(f[1]) > 0 && atol(f[7]) > 0) {
			snprintf(a->hash, sizeof a->hash, "%s", f[0]); a->col = atol(f[1]); a->len = strtoul(f[2], NULL, 10); a->when = atol(f[3]);
			snprintf(a->who, sizeof a->who, "%s", f[4]); snprintf(a->sink, sizeof a->sink, "%s", f[5]); snprintf(a->file, sizeof a->file, "%s", f[6]);
			a->line = atol(f[7]); snprintf(a->code, sizeof a->code, "%s", f[8]); n++;
		}
		if (!e) break;
		p = e + 1;
	}
	free(t); return n;
}
static int tta_save(const ttplace *A, int n)
{
	if (!n) return unlink(TTA_FILE) && errno != ENOENT ? -1 : 0;
	mkdir(PERSIST "/etc", 0755); mkdir(PERSIST "/etc/rudolf", 0755);
	str s = {0}; for (int i = 0; i < n; i++) sadd(&s, "%s\t%ld\t%zu\t%ld\t%s\t%s\t%s\t%ld\t%s\n", A[i].hash, A[i].col, A[i].len, A[i].when, A[i].who, A[i].sink, A[i].file, A[i].line, A[i].code);
	int f = open(TTA_FILE ".new", O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0600), ok = f >= 0 && write(f, s.b, s.n) == (ssize_t)s.n && !fsync(f);
	if (f >= 0) close(f);
	free(s.b);
	if (!ok || rename(TTA_FILE ".new", TTA_FILE)) { unlink(TTA_FILE ".new"); return -1; }
	return 0;
}
static int tta_lock(void) { int f = open(RUN "/tt-approved.lock", O_RDWR | O_CREAT | O_CLOEXEC, 0600); if (f >= 0) flock(f, LOCK_EX); return f; }
/* for the page HTML, as serve_index read it: the approved places as tt64.js takes them, [["-",LINE,COL,SINK],...]; NULL: none. Looked
   up in this very page each time, so a place that is not in it as it was approved is never given. */
static char *tta_page(const char *root, const char *html, size_t n)
{
	static ttplace A[TTA_MAX]; int na = tta_load(A), k = 0; if (!na) return NULL;
	str s = {0}; sadd(&s, "[");
	for (int i = 0; i < na; i++) {
		size_t l = strlen(A[i].file); char url[140] = "-"; long ln = 0;
		if (!strcmp(A[i].file, "-") || (l > 5 && !strcmp(A[i].file + l - 5, ".html"))) ln = ttp_find(html, n, A[i].hash, A[i].len);
		else { size_t fn; char *t = ttp_file(root, A[i].file, &fn, url, sizeof url); if (t) ln = ttp_find(t, fn, A[i].hash, A[i].len); free(t); }
		if (!ln) continue;
		sadd(&s, "%s[", k++ ? "," : ""); sjson(&s, url); sadd(&s, ",%ld,%ld,", ln, A[i].col); sjson(&s, A[i].sink); sadd(&s, "]");
	}
	sadd(&s, "]"); if (!k || strchr(s.b, '<')) { free(s.b); return NULL; }
	return s.b;
}
/* at rudolfd's start: each approval found again in this release's files (its place may have moved), or dropped: the release converted
   that place (or changed its lines), so the approval has nothing left to let in */
static void tta_start(void)
{
	static ttplace A[TTA_MAX]; if (access(TTA_FILE, F_OK)) return;
	char root[256]; www_root(root, sizeof root); int lk = tta_lock(), n = tta_load(A), k = 0, ch = 0;
	size_t hn; char url[140], *html = ttp_file(root, "-", &hn, url, sizeof url);
	if (recovery || !html) { free(html); if (lk >= 0) close(lk); return; }   /* (Recovery Mode's page is another release's: nothing dropped for it) */
	for (int i = 0; i < n; i++) {
		long ln = 0; char fl[120] = "";
		if ((ln = ttp_find(html, hn, A[i].hash, A[i].len))) snprintf(fl, sizeof fl, "-");
		const char *const D[] = { "a", "lib" };   /* (a/ has the apps' page too) */
		for (int d = 0; d < 2 && !ln; d++) {
			char dp[300]; snprintf(dp, sizeof dp, "%s/%s", root, D[d]); DIR *dd = opendir(dp); struct dirent *e;
			if (!dd) { snprintf(dp, sizeof dp, WWW "/%s", D[d]); dd = opendir(dp); }
			while (dd && !ln && (e = readdir(dd))) { size_t tn; char *t = strlen(e->d_name) < sizeof fl ? ttp_file(root, e->d_name, &tn, url, sizeof url) : NULL;
				if (t && (ln = ttp_find(t, tn, A[i].hash, A[i].len))) snprintf(fl, sizeof fl, "%s", e->d_name);
				free(t); }
			if (dd) closedir(dd);
		}
		if (!ln) { ch = 1; health_add("security", "the page's HTML check: the place %.80s approved is not in this release any more (converted, or changed): its approval was dropped: %.200s", A[i].who, A[i].code); continue; }
		if (strcmp(fl, A[i].file) || ln != A[i].line) { ch = 1; snprintf(A[i].file, sizeof A[i].file, "%s", fl); A[i].line = ln; }
		if (k != i) A[k] = A[i];
		k++;
	}
	if (ch) tta_save(A, k);
	free(html); if (lk >= 0) close(lk);
}
/* ---- the refused places ---- */
/* since the computer started, each place once, the approved ones (A) left out; more: those past N */
static int ttp_refused(ttplace *P, int max, const ttplace *A, int na, int *more)
{
	char root[256]; www_root(root, sizeof root); char *t = slurp(TT_LOG, NULL); int n = 0; *more = 0; if (!t) return 0;
	/* (a desktop page put in from a file while the computer runs: the reports from before it are of other lines) */
	char old[32] = ""; { char ip[300]; struct stat st; struct tm tm; snprintf(ip, sizeof ip, "%s/index.html", root);
		if (strcmp(root, WWW) && !stat(ip, &st) && gmtime_r(&st.st_mtime, &tm)) strftime(old, sizeof old, "%Y-%m-%dT%H:%M:%SZ", &tm); }
	struct { char name[120], *t; size_t n; } F[8]; int nf = 0; memset(F, 0, sizeof F);
	for (char *p = t; *p; ) {
		char *e = strchr(p, '\n'); if (e) *e = 0;
		char *f[4]; int k = 0; for (char *q = p; k < 4; ) { f[k++] = q; if (k == 4) break; q = strchr(q, '\t'); if (!q) break; *q++ = 0; }
		char *next = e ? e + 1 : p + strlen(p); if (!e) next = (char *)""; p = next;
		if (k < 4 || strcmp(f[1], "require-trusted-types-for") || strcmp(f[0], old) < 0) continue;
		char *c2 = strrchr(f[2], ':'); if (!c2) continue;
		*c2++ = 0; char *c1 = strrchr(f[2], ':'); if (!c1) continue;
		*c1++ = 0;
		if (n >= max) { ++*more; continue; }
		ttplace *x = &P[n]; memset(x, 0, sizeof *x); snprintf(x->file, sizeof x->file, "%s", f[2]); x->line = atol(c1); x->col = atol(c2);
		snprintf(x->sink, sizeof x->sink, "%s", f[3]); snprintf(x->at, sizeof x->at, "%s", f[0]);
		int j = 0; while (j < nf && strcmp(F[j].name, x->file)) j++;
		if (j == nf) { char url[140]; if (nf == 8) { free(F[7].t); j = 7; } else nf++;   /* (the files read are kept: the page is several MB) */
			snprintf(F[j].name, sizeof F[j].name, "%s", x->file); F[j].t = ttp_file(root, x->file, &F[j].n, url, sizeof url); }
		ttp_fill(x, F[j].t, F[j].n);
		int dup = 0; for (int i = 0; i < n && !dup; i++) dup = ttp_same(&P[i], x);
		for (int i = 0; i < na && !dup; i++) dup = ttp_same(&A[i], x);
		if (!dup) n++;
	}
	for (int j = 0; j < nf; j++) free(F[j].t);
	free(t); return n;
}
static void ttp_json(str *s, const ttplace *p)
{
	char id[100] = ""; if (p->hash[0]) ttp_id(p, id, sizeof id);
	sadd(s, "{\"id\":"); sjson(s, id); sadd(s, ",\"file\":"); sjson(s, p->file); sadd(s, ",\"line\":%ld,\"col\":%ld,\"sink\":", p->line, p->col); sjson(s, p->sink);
	sadd(s, ",\"code\":"); sjson(s, p->code);
}
static void api_tt(struct req *r, const char *w, int post)
{
	static ttplace A[TTA_MAX + 1], P[TTA_LIST]; int more = 0;
	if (!strcmp(w, "places") && !post) {
		int na = tta_load(A), n = ttp_refused(P, TTA_LIST, A, na, &more); str s = {0}; sadd(&s, "{\"ok\":true,\"refused\":[");
		for (int i = 0; i < n; i++) { if (i) sadd(&s, ","); ttp_json(&s, &P[i]); sadd(&s, ",\"at\":"); sjson(&s, P[i].at); sadd(&s, ",\"can\":%s,\"why\":", P[i].can ? "true" : "false"); sjson(&s, P[i].why); sadd(&s, "}"); }
		sadd(&s, "],\"more\":%d,\"approved\":[", more);
		for (int i = 0; i < na; i++) { if (i) sadd(&s, ","); ttp_json(&s, &A[i]); sadd(&s, ",\"who\":"); sjson(&s, A[i].who); sadd(&s, ",\"when\":%ld}", A[i].when); }
		sadd(&s, "],\"max\":%d}", TTA_MAX); reply_json(r->fd, &s); return;
	}
	if (strcmp(w, "approve") && strcmp(w, "remove")) { reply_err(r->fd, 404, "unknown API"); return; }
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	const char *id = qparam(r->query, "id"); char my[100];
	if (!id || strlen(id) < 66 || strlen(id) > 80 || strspn(id, "0123456789abcdef-") != strlen(id)) { reply_err(r->fd, 400, "id: a place of tt/places"); return; }
	int lk = tta_lock(), na = tta_load(A);
	if (w[0] == 'r') {
		int i = 0; for (; i < na; i++) { ttp_id(&A[i], my, sizeof my); if (!strcmp(my, id)) break; }
		if (i == na) reply_err(r->fd, 404, "that place is not approved");
		else {
			ttplace g = A[i]; memmove(&A[i], &A[i + 1], (na - i - 1) * sizeof *A);
			if (tta_save(A, na - 1)) reply_err(r->fd, 500, "it could not be saved");
			else { health_add("security", "the page's HTML check: the approval of one place was removed: %.200s", g.code); reply_ok(r->fd, "removed"); }
		}
		if (lk >= 0) close(lk);
		return;
	}
	/* (an administrator's permission for this request: fresh_gate let it through, whatever the switch says) */
	int n = ttp_refused(P, TTA_LIST, A, na, &more), i = 0;
	for (; i < n; i++) { if (!P[i].hash[0]) continue; ttp_id(&P[i], my, sizeof my); if (!strcmp(my, id)) break; }
	if (!fresh_who[0]) reply_err(r->fd, 403, "an administrator must allow this first");
	else if (i == n) reply_err(r->fd, 404, "that place was not refused since the computer started (or is approved already)");
	else if (!P[i].can) reply_err(r->fd, 409, P[i].why);
	else if (na >= TTA_MAX) reply_err(r->fd, 409, "Too many places are approved already: remove one first.");
	else {
		A[na] = P[i]; A[na].when = (long)time(NULL); snprintf(A[na].who, sizeof A[na].who, "%.99s", fresh_who);
		for (char *c = A[na].who; *c; c++) if ((unsigned char)*c < 0x20) *c = '_';   /* (one line, tabs between) */
		if (tta_save(A, na + 1)) reply_err(r->fd, 500, "it could not be saved");
		else { health_add("security", "the page's HTML check: %.80s approved ONE refused place (%s, %s line %ld), to be converted in the next release: %.200s", A[na].who, P[i].sink, P[i].file, P[i].line, P[i].code);
			reply_ok(r->fd, "approved"); }
	}
	if (lk >= 0) close(lk);
}
