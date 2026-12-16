/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): the reports
 * of the desktop page's strict Content-Security-Policy (CSP_STRICT, enforced; what it refuses is reported here).
 *   POST /api/csp/report   the browser's own report (report-uri's {"csp-report":{…}}, or report-to's array of
 *                          {"type":"csp-violation","body":{…}}): taken without the token, which a browser's report cannot
 *                          carry, but only from the desktop (the peer check, in the request loop). Counted and logged, never
 *                          echoed: only the directive, the address's origin (never its path), the file's name, its line
 *                          and column, and up to 40 characters of the sample, each cut to printable ASCII, one line each in
 *                          RUN/csp-reports.log (up to 64 KB). At most 60 a minute and 2000 a start: the rest only counted.
 *   GET  /api/csp/report   (with the token) the counts: {"ok":true,"count":N,"dropped":N,"tt":N,"ttPlaces":N} -- numbers
 *                          only, so nothing from a report can ever reach the page's HTML.
 * 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): Trusted Types (CSP_TT, rudolfd.c; in the enforced policy since item 3: what is
 * reported was refused). Its reports (the directives require-trusted-types-for and trusted-types) are kept apart, so a place that is
 * refused over and over never crowds out a report of the rest of the policy: each PLACE once in RUN/tt-reports.log (the directive, the file's name, line and column, and the
 * sink's name: the sample's part before its "|", e.g. "Element innerHTML"; never the part after it, which is what was
 * written and can be a document's own text; for trusted-types, the policy's name), up to 64 KB; RUN/tt-reports.count says
 * how many reports came and how many places are listed. */
#define CSP_LOG RUN "/csp-reports.log"
#define CSP_CNT RUN "/csp-reports.count"
#define TT_LOG RUN "/tt-reports.log"
#define TT_CNT RUN "/tt-reports.count"
/* one field of a report (the first of KEYS found in B, from its start up to END): a string's or a number's text, made
   printable ASCII (no backslash, no quote, no control character), at most ON-1 bytes */
static void csp_field(const char *b, const char *end, const char *const keys[], char *out, size_t on)
{
	out[0] = 0;
	for (int k = 0; keys[k]; k++) {
		char pat[64]; snprintf(pat, sizeof pat, "\"%s\"", keys[k]);
		const char *p = b; size_t pl = strlen(pat);
		while (p && p < end) { p = memmem(p, end - p, pat, pl); if (!p) break; const char *v = p + pl; while (v < end && (*v == ' ' || *v == ':')) v++;
			size_t o = 0;
			if (v < end && *v == '"') { v++; while (v < end && *v != '"' && o + 1 < on) { if (*v == '\\' && v + 1 < end) v++; unsigned char c = *v++; out[o++] = (c >= 0x20 && c < 0x7f && c != '"' && c != '\\') ? c : '?'; } }
			else while (v < end && (isdigit((unsigned char)*v)) && o + 1 < on) out[o++] = *v++;
			out[o] = 0; if (o) return; p = v; }
	}
}
/* the count file: "MINUTE THIS-MINUTE TOTAL DROPPED", under a lock; whether this report may be logged */
static int csp_count(long long *total, long long *dropped)
{
	int f = open(CSP_CNT, O_RDWR | O_CREAT | O_CLOEXEC, 0600); if (f < 0) return 0;
	flock(f, LOCK_EX); char b[128] = ""; ssize_t n = pread(f, b, sizeof b - 1, 0); if (n > 0) b[n] = 0;
	long long m = 0, inm = 0, t = 0, d = 0; sscanf(b, "%lld %lld %lld %lld", &m, &inm, &t, &d);
	long long now = (long long)time(NULL) / 60; if (now != m) { m = now; inm = 0; }
	int ok = inm < 60 && t < 2000;
	if (ok) { inm++; t++; } else d++;
	int l = snprintf(b, sizeof b, "%lld %lld %lld %lld\n", m, inm, t, d); if (ftruncate(f, 0) == 0 && pwrite(f, b, l, 0) < 0) {}
	flock(f, LOCK_UN); close(f); if (total) *total = t; if (dropped) *dropped = d;
	return ok;
}
/* 1.6.4 (Part 1): one Trusted Types report: its place listed once (see above). DIR, FQ, LN, COL as csp_report cut them; SMP the
   sample (only its part before "|" is kept) */
static void tt_report(const char *dir, const char *fq, const char *ln, const char *col, const char *smp)
{
	char sink[48]; snprintf(sink, sizeof sink, "%s", smp); char *bar = strchr(sink, '|'); if (bar) *bar = 0;
	if (strncmp(dir, "trusted-types", 13) && !bar) sink[0] = 0;   /* (no "|": not the sink's name; nothing of what was written is kept) */
	char key[256]; int kl = snprintf(key, sizeof key, "%s\t%s:%s:%s\t%s\n", dir, fq[0] ? fq : "-", ln[0] ? ln : "0", col[0] ? col : "0", sink[0] ? sink : "-");
	if (kl <= 0 || (size_t)kl >= sizeof key) return;
	int c = open(TT_CNT, O_RDWR | O_CREAT | O_CLOEXEC, 0600); if (c < 0) return;
	flock(c, LOCK_EX); char b[64] = ""; ssize_t n = pread(c, b, sizeof b - 1, 0); if (n > 0) b[n] = 0;
	long long t = 0, pl = 0; sscanf(b, "%lld %lld", &t, &pl); t++;
	size_t ln0 = 0; char *all = slurp(TT_LOG, &ln0);
	int seen = 0; if (all) { for (char *p = all; p && *p; ) { char *e = strchr(p, '\n'); size_t l = e ? (size_t)(e - p + 1) : strlen(p);
		/* (a line is "TIME\tKEY": compare from its first tab) */
		char *tab = memchr(p, '\t', l); if (tab && (size_t)(p + l - tab - 1) == (size_t)kl && !memcmp(tab + 1, key, kl)) { seen = 1; break; }
		p = e ? e + 1 : NULL; } free(all); }
	if (!seen && ln0 + kl + 32 <= 65536) {
		int f = open(TT_LOG, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
		if (f >= 0) { char line[300]; time_t now = time(NULL); struct tm tm; gmtime_r(&now, &tm); char ts[32]; strftime(ts, sizeof ts, "%Y-%m-%dT%H:%M:%SZ", &tm);
			int l = snprintf(line, sizeof line, "%s\t%s", ts, key); if (l > 0 && (size_t)l < sizeof line && write(f, line, l) == l) pl++; close(f); } }
	int l = snprintf(b, sizeof b, "%lld %lld\n", t, pl); if (ftruncate(c, 0) == 0 && pwrite(c, b, l, 0) < 0) {}
	flock(c, LOCK_UN); close(c);
}
static void csp_report(struct req *r)
{
	static const char *const KD[] = {"effective-directive", "effectiveDirective", "violated-directive", NULL};
	static const char *const KB[] = {"blocked-uri", "blockedURL", NULL}, *const KF[] = {"source-file", "sourceFile", NULL}, *const KU[] = {"document-uri", "documentURL", NULL};
	static const char *const KL[] = {"line-number", "lineNumber", NULL}, *const KC[] = {"column-number", "columnNumber", NULL};
	static const char *const KS[] = {"script-sample", "sample", NULL};
	const char *b = r->body ? r->body : "", *end = b + r->blen;
	/* each report in the body. 1.6.4 (Part 1): report-to's array split at each report's "body" key (its fields are in it, in any
	   order: Chromium writes them by name, so some come before the directive), report-uri's one report the whole body. (Before, a
	   report ran from one directive's key to the next: a report-uri report carrying both violated-directive and effective-directive,
	   as Chromium sends it, counted twice, and in report-to's array a report could take the fields of the one before it.) Up to 64
	   in one body: report-to sends Trusted Types' many together. */
	const char *at[65]; int na = 0;
	for (const char *p = b; p < end && na < 64; ) { const char *x = memmem(p, end - p, "\"body\"", 6); if (!x) break;
		if (x == b || x[-1] != '\\') at[na++] = x;   /* (an escaped quote: inside a value, not a key) */
		p = x + 6; }
	if (!na) at[na++] = b;
	for (int i = 0; i < na; i++) {
		const char *s0 = at[i], *e0 = i + 1 < na ? at[i + 1] : end;
		char dir[64], blk[300], fil[300], ln[16], col[16], smp[48];
		csp_field(s0, e0, KD, dir, sizeof dir);
		/* (1.6.4 Part 1: Trusted Types' reports listed by place, apart: tt_report) */
		if (!dir[0]) { csp_count(NULL, NULL); continue; }   /* (a report that names no directive: counted, nothing logged) */
		int tt = !strncmp(dir, "require-trusted-types-for", 25) || !strncmp(dir, "trusted-types", 13);
		if (!tt && !csp_count(NULL, NULL)) continue;
		csp_field(s0, e0, KB, blk, sizeof blk); csp_field(s0, e0, KF, fil, sizeof fil);
		csp_field(s0, e0, KL, ln, sizeof ln); csp_field(s0, e0, KC, col, sizeof col); csp_field(s0, e0, KS, smp, sizeof smp);
		/* (an address's origin only: a picture's or a page's path can say more about the person than the report needs) */
		char *sl = strstr(blk, "://"); if (sl) { char *e = strchr(sl + 3, '/'); if (e) *e = 0; }
		const char *fb = strrchr(fil, '/'); fb = fb ? fb + 1 : fil; char fq[120]; snprintf(fq, sizeof fq, "%s", fb); char *qq = strchr(fq, '?'); if (qq) *qq = 0;
		/* (1.6.4 Part 1, item 5: the native desktop's apps' page, /?oa=ID, is a file of its own, a/ID.html: its lines are not the desktop
		   page's. WebKit says the address whole; Chromium leaves the query out of the file's, so the document's is read) */
		if (tt && !fq[0] && fil[0]) { char du[300]; csp_field(s0, e0, KU, du, sizeof du);
			const char *o = strstr(fil, "?oa="); if (!o) o = strstr(fil, "&oa="); if (!o) o = strstr(du, "?oa="); if (!o) o = strstr(du, "&oa=");
			if (o && strspn(o + 4, "0123456789abcdef") == 16) snprintf(fq, sizeof fq, "%.16s.html", o + 4); }
		smp[40] = 0;
		if (tt) { char d2[64]; snprintf(d2, sizeof d2, "%s", dir); char *sp = strpbrk(d2, " ;"); if (sp) *sp = 0; tt_report(d2, fq, ln, col, smp); continue; }
		struct stat st; if (!stat(CSP_LOG, &st) && st.st_size > 65536) continue;
		int f = open(CSP_LOG, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600); if (f < 0) continue;
		char line[700]; time_t t = time(NULL); struct tm tm; gmtime_r(&t, &tm); char ts[32]; strftime(ts, sizeof ts, "%Y-%m-%dT%H:%M:%SZ", &tm);
		int l = snprintf(line, sizeof line, "%s\t%s\t%s\t%s:%s:%s\t%s\n", ts, dir[0] ? dir : "?", blk[0] ? blk : "-", fq[0] ? fq : "-", ln[0] ? ln : "0", col[0] ? col : "0", smp);
		if (l > 0 && write(f, line, (size_t)l < sizeof line ? (size_t)l : sizeof line - 1) < 0) {}
		close(f);
	}
	reply_ok(r->fd, "ok");
}
static void api_csp_counts(struct req *r)
{
	char b[128] = ""; char *c = slurp(CSP_CNT, NULL); if (c) { snprintf(b, sizeof b, "%s", c); free(c); }
	long long m = 0, inm = 0, t = 0, d = 0; sscanf(b, "%lld %lld %lld %lld", &m, &inm, &t, &d);
	long long tt = 0, tp = 0; c = slurp(TT_CNT, NULL); if (c) { sscanf(c, "%lld %lld", &tt, &tp); free(c); }   /* (1.6.4 Part 1) */
	str s = {0}; sadd(&s, "{\"ok\":true,\"count\":%lld,\"dropped\":%lld,\"tt\":%lld,\"ttPlaces\":%lld}", t, d, tt, tp); reply_json(r->fd, &s);
}
