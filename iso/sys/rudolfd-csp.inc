/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): the reports
 * of the desktop page's strict Content-Security-Policy (sent as Content-Security-Policy-Report-Only first, CSP_STRICT).
 *   POST /api/csp/report   the browser's own report (report-uri's {"csp-report":{…}}, or report-to's array of
 *                          {"type":"csp-violation","body":{…}}): taken without the token, which a browser's report cannot
 *                          carry, but only from the desktop (the peer check, in the request loop). Counted and logged, never
 *                          echoed: only the directive, the address's origin (never its path), the file's name, its line
 *                          and column, and up to 40 characters of the sample, each cut to printable ASCII, one line each in
 *                          RUN/csp-reports.log (up to 64 KB). At most 60 a minute and 2000 a start: the rest only counted.
 *   GET  /api/csp/report   (with the token) the counts: {"ok":true,"count":N,"dropped":N} -- numbers only, so nothing
 *                          from a report can ever reach the page's HTML. */
#define CSP_LOG RUN "/csp-reports.log"
#define CSP_CNT RUN "/csp-reports.count"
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
static void csp_report(struct req *r)
{
	static const char *const KD[] = {"effective-directive", "effectiveDirective", "violated-directive", NULL};
	static const char *const KB[] = {"blocked-uri", "blockedURL", NULL}, *const KF[] = {"source-file", "sourceFile", NULL};
	static const char *const KL[] = {"line-number", "lineNumber", NULL}, *const KC[] = {"column-number", "columnNumber", NULL};
	static const char *const KS[] = {"script-sample", "sample", NULL};
	const char *b = r->body ? r->body : "", *end = b + r->blen;
	/* each report in the body (report-to sends several): from one directive's key to the next */
	const char *at[11]; int na = 0;
	for (const char *p = b; p < end && na < 10; ) { const char *q = NULL;
		for (int k = 0; KD[k]; k++) { char pat[48]; snprintf(pat, sizeof pat, "\"%s\"", KD[k]); const char *x = memmem(p, end - p, pat, strlen(pat)); if (x && (!q || x < q)) q = x; }
		if (!q) break;
		at[na++] = q; p = q + 10; }
	for (int i = 0; i < na; i++) {
		const char *s0 = i ? at[i - 1] + 10 : b, *e0 = i + 1 < na ? at[i + 1] : end;
		if (!csp_count(NULL, NULL)) continue;
		char dir[64], blk[300], fil[300], ln[16], col[16], smp[48];
		csp_field(s0, e0, KD, dir, sizeof dir); csp_field(s0, e0, KB, blk, sizeof blk); csp_field(s0, e0, KF, fil, sizeof fil);
		csp_field(s0, e0, KL, ln, sizeof ln); csp_field(s0, e0, KC, col, sizeof col); csp_field(s0, e0, KS, smp, sizeof smp);
		/* (an address's origin only: a picture's or a page's path can say more about the person than the report needs) */
		char *sl = strstr(blk, "://"); if (sl) { char *e = strchr(sl + 3, '/'); if (e) *e = 0; }
		const char *fb = strrchr(fil, '/'); fb = fb ? fb + 1 : fil; char fq[120]; snprintf(fq, sizeof fq, "%s", fb); char *qq = strchr(fq, '?'); if (qq) *qq = 0;
		smp[40] = 0;
		struct stat st; if (!stat(CSP_LOG, &st) && st.st_size > 65536) continue;
		int f = open(CSP_LOG, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600); if (f < 0) continue;
		char line[700]; time_t t = time(NULL); struct tm tm; gmtime_r(&t, &tm); char ts[32]; strftime(ts, sizeof ts, "%Y-%m-%dT%H:%M:%SZ", &tm);
		int l = snprintf(line, sizeof line, "%s\t%s\t%s\t%s:%s:%s\t%s\n", ts, dir[0] ? dir : "?", blk[0] ? blk : "-", fq[0] ? fq : "-", ln[0] ? ln : "0", col[0] ? col : "0", smp);
		if (l > 0 && write(f, line, (size_t)l < sizeof line ? (size_t)l : sizeof line - 1) < 0) {}
		close(f);
	}
	if (!na) csp_count(NULL, NULL);   /* (a report that names no directive: counted, nothing logged) */
	reply_ok(r->fd, "ok");
}
static void api_csp_counts(struct req *r)
{
	char b[128] = ""; char *c = slurp(CSP_CNT, NULL); if (c) { snprintf(b, sizeof b, "%s", c); free(c); }
	long long m = 0, inm = 0, t = 0, d = 0; sscanf(b, "%lld %lld %lld %lld", &m, &inm, &t, &d);
	str s = {0}; sadd(&s, "{\"ok\":true,\"count\":%lld,\"dropped\":%lld}", t, d); reply_json(r->fd, &s);
}
