/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 29, item 5): a suspended
 * workspace's Linux programs held, and let go when it is restored.
 *   POST apps/hold?ws=N      body: the windows, one per line: "I<TAB>ID<TAB>CLASS<TAB>INSTANCE" for each of workspace N's
 *                            windows from outside the page (Linux apps, Wine and Debian programs) and "O<TAB>..." for those of
 *                            every other workspace. rudolf-memguard --hold finds the apps those windows are (as Task Manager's
 *                            apps/running does), holds each one whose windows are all in workspace N (its processes frozen, their
 *                            memory pushed out to the compressed swap) and says which and how much: {"ok","held":[{id, name,
 *                            kind, processes, before}],"kept":[{id, name, why}],"before","after","swap","pagedOut","frozen"}.
 *   POST apps/release?ws=N|all   what apps/hold held for workspace N (all: every workspace) let go: {"ok","processes"}.
 *   GET  apps/held           the workspaces held now: {"ok","held":["ws2",...]} (the desktop, started again, lets them go).
 * The confinement (security-critical: this stops and moves processes as root):
 *   - only the signed-in account's own Linux user (rudolfd-users.inc's au_uid: 1001 and up), read from the session itself
 *     (HOME_SESSION), never from the request; Guest and nobody signed in have none: 403, and nothing is held;
 *   - rudolf-memguard checks every process of an app before it holds any (rudolf-memguard.c, "a suspended workspace's programs
 *     held"): wholly that user's (real, effective, saved and file-system uid), outside the desktop's memory group, not pid 1;
 *     an app with one that is not is left alone; it looks at that user's sandboxes only (/run/user/UID);
 *   - let go: only what memguard held for that user and workspace (its own file, root's, in RUN/hold);
 *   - the request's lines are checked here (a window id of hex digits, a class and instance of printable characters with no tab,
 *     64 lines at most) and handed to memguard in a file of root's (RUN/hold, 0700), never on a command line; the workspace is a
 *     number 1 to 6; only POST changes anything; the peer check and the token are api()'s, as for every request.
 */
#ifndef WSH_MG
#define WSH_MG "/usr/bin/rudolf-memguard"
#endif
#ifndef WSH_DIR
#define WSH_DIR RUN "/hold"
#endif
#ifndef WSH_SESSION
#define WSH_SESSION HOME_SESSION
#endif
/* the signed-in account's own Linux user, 0 when there is none (Guest, nobody signed in, accounts' users off) */
static unsigned wsh_uid(void)
{
	char *cur = slurp(WSH_SESSION, NULL); if (!cur) return 0; trim(cur);
	unsigned u = au_uid(cur); free(cur); return u >= AU_FIRST && u <= AU_LAST ? u : 0;
}
/* a window line of the request, checked: "I|O TAB hex TAB class TAB instance" -> as /run/rudolf/windows has it */
static int wsh_line(const char *l, size_t n, str *o)
{
	if (n < 4 || (l[0] != 'I' && l[0] != 'O') || l[1] != '\t') return 0;
	const char *f[3]; size_t fl[3]; const char *p = l + 2, *e = l + n;
	for (int k = 0; k < 3; k++) { const char *t = k < 2 ? memchr(p, '\t', e - p) : e; if (!t) return 0; f[k] = p; fl[k] = t - p; p = t + 1; }
	if (!fl[0] || fl[0] > 16 || fl[1] > 64 || fl[2] > 64 || (!fl[1] && !fl[2])) return 0;
	for (size_t i = 0; i < fl[0]; i++) if (!isxdigit((unsigned char)f[0][i])) return 0;
	for (int k = 1; k < 3; k++) for (size_t i = 0; i < fl[k]; i++) { unsigned char c = f[k][i]; if (c < 32 || c > 126) return 0; }
	sadd(o, "%c\t%.*s\t0\t%.*s\t%.*s\t0\t\n", l[0], (int)fl[0], f[0], (int)fl[1], f[1], (int)fl[2], f[2]);
	return 1;
}
static void wsh_reply(struct req *r, char *o, const char *fail)
{
	if (!o || o[0] != '{') { free(o); reply_err(r->fd, 500, fail); return; }
	if (!strncmp(o, "{\"ok\":false", 11)) { char *e = strstr(o, "\"error\":\""); char m[200] = "";
		if (e) { e += 9; size_t l = strcspn(e, "\""); if (l < sizeof m) { memcpy(m, e, l); m[l] = 0; } }
		free(o); reply_err(r->fd, 409, m[0] ? m : fail); return; }
	reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o);
}
static void api_wshold(struct req *r, const char *what, int post)
{
	unsigned uid = wsh_uid();
	if (!strcmp(what, "held")) {
		if (!uid) { str s = {0}; sadd(&s, "{\"ok\":true,\"held\":[]}"); reply_json(r->fd, &s); return; }
		char c[200]; snprintf(c, sizeof c, WSH_MG " --held %u 2>/dev/null", uid); wsh_reply(r, run_out(c), "could not say what is held"); return;
	}
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	const char *ws = qparam(r->query, "ws");
	int all = ws && !strcmp(ws, "all") && !strcmp(what, "release");
	if (!all && (!ws || strlen(ws) != 1 || ws[0] < '1' || ws[0] > '6')) { reply_err(r->fd, 400, "ws=1 to 6"); return; }
	if (!uid) { reply_err(r->fd, 403, "this account has no Linux user of its own, so its programs are not held"); return; }
	char c[400];
	if (!strcmp(what, "release")) { snprintf(c, sizeof c, WSH_MG " --release %u %s%s 2>/dev/null", uid, all ? "" : "ws", all ? "all" : ws); wsh_reply(r, run_out(c), "could not let the programs go"); return; }
	/* hold: the request's windows, checked, in a file of root's for memguard */
	str w = {0}; sadd(&w, "%s", ""); int n = 0, in = 0;
	for (const char *l = r->body ? r->body : "", *end = l + (r->body ? r->blen : 0); l < end; ) {
		const char *e = memchr(l, '\n', end - l); size_t L = e ? (size_t)(e - l) : (size_t)(end - l);
		if (L && l[L - 1] == '\r') L--;
		if (L) { if (++n > 64 || !wsh_line(l, L, &w)) { free(w.b); reply_err(r->fd, 400, "a window line is not ID, class and instance"); return; } in += l[0] == 'I'; }
		l = e ? e + 1 : end;
	}
	if (!in) { free(w.b); str s = {0}; sadd(&s, "{\"ok\":true,\"tag\":\"ws%s\",\"held\":[],\"kept\":[],\"before\":0,\"after\":0,\"swap\":0,\"pagedOut\":false,\"frozen\":false}", ws); reply_json(r->fd, &s); return; }
	mkdir(WSH_DIR, 0700); if (chmod(WSH_DIR, 0700)) {}
	char f[300]; snprintf(f, sizeof f, WSH_DIR "/req-%d", (int)getpid()); unlink(f);
	int fd = open(f, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600);
	if (fd < 0 || write(fd, w.b, w.n) != (ssize_t)w.n) { if (fd >= 0) close(fd); unlink(f); free(w.b); reply_err(r->fd, 500, "could not write the request"); return; }
	close(fd); free(w.b);
	snprintf(c, sizeof c, WSH_MG " --hold %u ws%s %s 2>/dev/null", uid, ws, f);
	char *o = run_out(c); unlink(f);
	if (o && !strncmp(o, "{\"ok\":true", 10) && !strstr(o, "\"held\":[]")) health_add("memory", "Workspace %s suspended: its programs held", ws);
	wsh_reply(r, o, "could not hold the programs");
}
