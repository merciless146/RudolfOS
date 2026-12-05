/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.3 (docs/plan-1.6.3.md Part 32, gap 4): device
 * firmware, seen and not touched.
 *
 *   GET fw/list[?fresh=1]   {"ok":true,"tool":true|false,"devices":[{"name","vendor","version","updatable":true|false,
 *                           "update":{"version","vendor","notes"}}],"why":"...","at":UNIX-TIME}
 *                           ("update" only where fwupd knows of a newer release; "notes": the release's own first lines,
 *                           as plain text). 405 for anything but GET; 503 when the helper is not on this computer.
 *
 * Read-only, all the way down: the fwupd root helper (rudolf-fwupd.c) runs fwupdtool with two fixed verbs, get-devices
 * and get-updates, confined (no capability, Landlock with the confinement switch on, no network); there is no request
 * here, and no word of one passed on, that installs, updates or writes firmware. The page says what updating needs
 * (the vendor's tool, on another computer); the flashing itself is not this part.
 * Off unless asked: fwupdtool runs only when this is asked (Settings' page opened, the system report made), never at
 * idle or at start-up; its answer is kept 10 minutes (fw_cache, root's, in RUN), and one run at a time (fw_lock): a
 * second request waits for the first and takes its answer. ?fresh=1 asks again, still one at a time. */
static char fw_cache[256] = RUN "/fw-list.json", fw_lockp[256] = RUN "/fw-list.lock";   /* (host tests change them) */
#define FW_KEEP 600
#define FW_DEVMAX 64
static int fw_have(void) { char p[PATH_MAX]; snprintf(p, sizeof p, "%s/fwupd", RD_ROOT_DIR); return !access(p, F_OK); }
/* a text of fwupd's as plain text: markup (a release's notes are <p>/<li>) taken out, spaces folded, at most MAX bytes (a
   whole character) */
static char *fw_text(const char *v, size_t max)
{
	if (!v) return NULL;
	str s = {0}; sadd(&s, "%s", ""); int tag = 0, sp = 0;
	for (const unsigned char *p = (const unsigned char *)v; *p && s.n < max; p++) {
		if (*p == '<') { tag = 1; continue; }
		if (tag) { if (*p == '>') { tag = 0; sp = 1; } continue; }
		if (*p < 0x20 || *p == ' ') { sp = 1; continue; }
		if (sp && s.n) sadd(&s, " ");
		sp = 0; sadd(&s, "%c", *p);
	}
	if (s.n >= max) { size_t n = s.n; while (n && (s.b[n - 1] & 0xc0) == 0x80) n--; if (n && (unsigned char)s.b[n - 1] >= 0xc0) n--; s.b[n] = 0; s.n = n; sadd(&s, "…"); }
	return s.b;
}
static char *fw_field(const char *o, const char *k, size_t max) { char *v = dj_str(dj_get(o, k)); char *t = fw_text(v, max); free(v); return t; }
static int fw_flag(const char *dev, const char *flag)
{
	const char *a = dj_get(dev, "Flags");
	for (int i = 0; a && i < 64; i++) { const char *e = dj_at(a, i); if (!e) break; char *v = dj_str(e); int hit = v && !strcmp(v, flag); free(v); if (hit) return 1; }
	return 0;
}
/* the helper's answer, made into the page's: only the fields listed above, each a plain text of bounded length */
static char *fw_reduce(const char *h)
{
	str o = {0}; const char *dv = h ? dj_get(h, "devices") : NULL, *up = h ? dj_get(h, "updates") : NULL;
	const char *D = dv ? dj_get(dv, "Devices") : NULL, *U = up ? dj_get(up, "Devices") : NULL;
	char *why = h ? dj_str(dj_get(h, "why")) : NULL;
	sadd(&o, "{\"ok\":true,\"tool\":%s,\"devices\":[", h && dj_true(dj_get(h, "tool")) ? "true" : "false");
	int n = 0;
	for (int i = 0; D && i < 256 && n < FW_DEVMAX; i++) {
		const char *d = dj_at(D, i); if (!d) break;
		char *name = fw_field(d, "Name", 120); if (!name || !*name) { free(name); continue; }
		char *vendor = fw_field(d, "Vendor", 120), *ver = fw_field(d, "Version", 60), *id = dj_str(dj_get(d, "DeviceId"));
		sadd(&o, "%s{\"name\":", n++ ? "," : ""); sjson(&o, name); sadd(&o, ",\"vendor\":"); sjson(&o, vendor ? vendor : "");
		sadd(&o, ",\"version\":"); sjson(&o, ver ? ver : ""); sadd(&o, ",\"updatable\":%s", fw_flag(d, "updatable") ? "true" : "false");
		/* a newer release, where fwupd knows of one (the same device in get-updates, its first release) */
		for (int k = 0; id && *id && U && k < 256; k++) {
			const char *u = dj_at(U, k); if (!u) break;
			char *uid = dj_str(dj_get(u, "DeviceId")); int same = uid && !strcmp(uid, id); free(uid); if (!same) continue;
			const char *rel = dj_at(dj_get(u, "Releases"), 0); if (!rel) break;
			char *rv = fw_field(rel, "Version", 60), *rven = fw_field(rel, "Vendor", 120), *sum = fw_field(rel, "Summary", 200), *desc = fw_field(rel, "Description", 400);
			if (rv && *rv) {
				str nt = {0}; sadd(&nt, "%s%s%s", sum ? sum : "", sum && *sum && desc && *desc ? " — " : "", desc ? desc : "");
				sadd(&o, ",\"update\":{\"version\":"); sjson(&o, rv); sadd(&o, ",\"vendor\":"); sjson(&o, rven && *rven ? rven : vendor ? vendor : "");
				sadd(&o, ",\"notes\":"); sjson(&o, nt.b ? nt.b : ""); sadd(&o, "}"); free(nt.b);
			}
			free(rv); free(rven); free(sum); free(desc); break;
		}
		sadd(&o, "}"); free(name); free(vendor); free(ver); free(id);
	}
	sadd(&o, "],\"why\":"); sjson(&o, !h ? "the firmware list could not be read" : why ? why : ""); sadd(&o, ",\"at\":%lld}", (long long)time(NULL));
	free(why); return o.b;
}
static char *fw_cached(time_t newer_than)
{
	struct stat st; if (stat(fw_cache, &st) || time(NULL) - st.st_mtime > FW_KEEP || st.st_mtime < newer_than) return NULL;
	return slurp(fw_cache, NULL);
}
static void api_fw(struct req *r, const char *what, int post)
{
	if (strcmp(what, "list")) { reply_err(r->fd, 404, "fw/list"); return; }
	if (post) { reply_err(r->fd, 405, "GET (the firmware list is read-only)"); return; }
	if (!fw_have()) { reply_err(r->fd, 503, "the firmware list's helper is not on this computer"); return; }
	char *fresh = qparam(r->query, "fresh"); int again = fresh && *fresh == '1';
	char *c = again ? NULL : fw_cached(0);
	if (c) { str o = {c, strlen(c), strlen(c) + 1}; reply_json(r->fd, &o); return; }
	/* one run at a time: a request that had to wait for another's run (up to 4 minutes) takes its answer, fresh or not */
	int lf = open(fw_lockp, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600);
	if (lf < 0) { reply_err(r->fd, 500, "the firmware list's lock"); return; }
	int got = !flock(lf, LOCK_EX | LOCK_NB), waited = !got;
	for (int i = 0; i < 960 && !got; i++) { usleep(250000); got = !flock(lf, LOCK_EX | LOCK_NB); }
	if (!got) { close(lf); reply_err(r->fd, 409, "the firmware list is being read: try again in a moment"); return; }
	c = !again || waited ? fw_cached(0) : NULL;
	if (!c) {
		const char *argv[] = { "fwupd", "list", NULL };
		char *h = root_out(argv, 0);
		const char *hs = h ? dj_ws(h) : NULL;
		c = fw_reduce(hs && *hs == '{' && dj_end(hs, 0) ? hs : NULL); free(h);
		char tp[300]; snprintf(tp, sizeof tp, "%s.tmp", fw_cache);
		int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
		if (f >= 0) { int okw = write(f, c, strlen(c)) == (ssize_t)strlen(c); close(f); if (!okw || rename(tp, fw_cache)) unlink(tp); }
	}
	flock(lf, LOCK_UN); close(lf);
	str o = {c, strlen(c), strlen(c) + 1}; reply_json(r->fd, &o);
}
