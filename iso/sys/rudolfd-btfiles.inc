/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth
 *
 *   GET  bt/files                 {"ok":true,"locked":BOOL,"receive":{"on":BOOL,"why":"..."},"transfers":[{"id":"1a2b3c4d","dir":"in"|"out","mac","device":
 *                                 "Ann's Phone","name":"photo.jpg","size":BYTES (-1: not said),"done":BYTES,"n":1,"of":3,"state":...,"why":"...","path":"...",
 *                                 "t":MILLISECONDS}]}: this sign-in's, the newest first. state: in: asking, active, done (path: where it is), refused, cancelled,
 *                                 failed (why); out: connecting, waiting (for the yes on the device), active, done, cancelled, failed (why)
 *                                 receive.on false, why: "off" (this account turned it off), "bluetooth" (Bluetooth is off, or there is none),
 *                                 "device" (no paired device sends files), "locked" (the screen is), "nobody" (Guest, nobody signed in)
 *   GET  bt/files/devices         {"ok":true,"devices":[{"mac","name","takes":BOOL}]}: the paired devices; takes: files can be sent to it
 *   POST bt/files/send?mac=MAC    the body: the files' paths, one a line (at most 32, no folders): {"ok":true,"id":"..."}; the device asks its own user
 *   POST bt/files/answer?id=ID&ok=1|0   "Accept photo.jpg from Ann's Phone?" answered (45 s, then it is no)
 *   POST bt/files/cancel?id=ID    stopped
 *   POST bt/files/receive?on=1|0  this account takes files by Bluetooth, or not (remembered; on until it is turned off)
 *   events                        btfile {"id","dir","state"}: ask for bt/files again
 *
 * A file to send is opened by a child that has become the account's user (rudolfd-fsuser.inc: the same places as File Explorer, nothing
 * hidden, never the places never shown, and not another account's folder), and only its open descriptor goes on. Everything else is the drives
 * helper's (rudolf-drives-obex.inc), which finds out for itself whose sign-in it is and whether the device is paired; obexd is confined
 * (rudolf-obex.c), and rudolfd never speaks to it. */
#define BTF_DIR RUN "/btfiles"
/* as things are now (Bluetooth turned on or off, a device paired or forgotten) */
static void btf_sync(void) { const char *av[] = { "drives", "bt-files", NULL }; root_run(av); }
static int btf_id_ok(const char *s) { if (!s || strlen(s) != 8) return 0; for (; *s; s++) if (!((*s >= '0' && *s <= '9') || (*s >= 'a' && *s <= 'f'))) return 0; return 1; }
static int btf_locked(void) { return !access(RUN "/usbhold/locked", F_OK); }
struct btf_one { double t; char *rec; };
static int btf_newer(const void *a, const void *b) { double x = ((const struct btf_one *)a)->t, y = ((const struct btf_one *)b)->t; return x < y ? 1 : x > y ? -1 : 0; }
static void btf_list(struct req *r)
{
	char mark[100]; phone_sess(mark, sizeof mark); struct btf_one v[64]; int n = 0;
	DIR *d = opendir(BTF_DIR); struct dirent *e;
	while (d && *mark && n < 64 && (e = readdir(d))) {
		if (strncmp(e->d_name, "t-", 2) || !btf_id_ok(e->d_name + 2)) continue;
		char p[300]; snprintf(p, sizeof p, BTF_DIR "/%s", e->d_name); char *c = slurp(p, NULL); if (!c) continue;
		char *s = dj_str(dj_get(c, "sess")); if (s && !strcmp(s, mark)) { v[n].t = dj_num(dj_get(c, "t"), 0); v[n++].rec = c; } else free(c);
		free(s);
	}
	if (d) closedir(d);
	qsort(v, (size_t)n, sizeof *v, btf_newer);
	char s0[80]; dlz_sess(s0, sizeof s0); char *rs = slurp(BTF_DIR "/recv.state", NULL), *no = slurp(PERSIST "/etc/rudolf/bt-files-off", NULL), *w = rs ? dj_str(dj_get(rs, "why")) : NULL; int on = rs && dj_true(dj_get(rs, "on"));
	const char *why = w ? w : "bluetooth";
	if (!*s0 || !strcmp(s0, "guest")) { on = 0; why = "nobody"; }
	else if (no) { char *q = no; size_t L = strlen(s0); while (q) { if (!strncmp(q, s0, L) && (q[L] == '\n' || !q[L])) { on = 0; why = "off"; } q = strchr(q, '\n'); if (q) q++; } }
	str s = {0}; sadd(&s, "{\"ok\":true,\"locked\":%s,\"receive\":{\"on\":%s,\"why\":", btf_locked() ? "true" : "false", on ? "true" : "false"); sjson(&s, on ? "" : why); sadd(&s, "},\"transfers\":[");
	for (int i = 0; i < n; i++) {
		static const char *const T[] = { "id", "dir", "mac", "device", "name", "state", "why", "path", NULL }, *const N[] = { "size", "done", "n", "of", "t", NULL };
		sadd(&s, "%s{", i ? "," : "");
		for (int k = 0; T[k]; k++) { char *x = dj_str(dj_get(v[i].rec, T[k])); sadd(&s, "%s\"%s\":", k ? "," : "", T[k]); sjson(&s, x ? x : ""); free(x); }
		for (int k = 0; N[k]; k++) sadd(&s, ",\"%s\":%.0f", N[k], dj_num(dj_get(v[i].rec, N[k]), 0));
		sadd(&s, "}"); free(v[i].rec);
	}
	sadd(&s, "]}"); free(rs); free(no); free(w); reply_json(r->fd, &s);
}
/* the child: the account's user, for good. Each path opened and handed on; what went wrong is said into ef (STATUS text) */
static void btf_hand(int sk, int ef)
{
	char m[300]; int n = 0, st = 0; const char *why = "";
	if (fsu_become()) { st = 500; why = "could not act as the account's own user"; }
	for (int i = 0; !st && i < fsw_n; i++) {
		const char *p = fsw_path[i], *b = strrchr(p, '/'); struct stat x;
		if (!fsu_ok(p, FSU_RO)) { st = 403; why = "a file there cannot be sent"; break; }
		int f = open(p, O_RDONLY | O_NONBLOCK | O_NOCTTY | O_CLOEXEC);
		if (f < 0) { st = errno == ENOENT ? 404 : 403; why = errno == ENOENT ? "a file is not there any more" : "a file may not be read"; break; }
		if (fstat(f, &x) || !fsu_fd_ok(f, FSU_RO)) { st = 403; why = "a file there cannot be sent"; break; }
		if (!S_ISREG(x.st_mode)) { st = 400; why = S_ISDIR(x.st_mode) ? "a folder cannot be sent by Bluetooth: make a ZIP file of it first" : "that is not a file"; break; }
		if (rr_send(sk, b && b[1] ? b + 1 : "file", strlen(b && b[1] ? b + 1 : "file"), &f, 1)) { st = 500; why = ""; }
		close(f); n++;
	}
	if (!st) rr_send(sk, "E", 1, NULL, 0);
	if (st) { int k = snprintf(m, sizeof m, "%d %s", st, why); if (write(ef, m, (size_t)k) < 0) {} }
	_exit(0);
}
static void btf_send(struct req *r)
{
	const char *mac = qparam(r->query, "mac"); if (!bt_mac_ok(mac)) { reply_err(r->fd, 400, "mac: a paired device"); return; }
	char s[80]; dlz_sess(s, sizeof s); if (!*s) { reply_err(r->fd, 403, "sign in to send a file"); return; }
	if (btf_locked()) { reply_err(r->fd, 423, "the screen is locked"); return; }
	const char *w = fsw_parse(r); if (w) { reply_err(r->fd, 400, "a file a line, in the body (at most 32)"); return; }
	char why[200] = "", m[300] = ""; int st = fsu_setup(r, "watch", why, sizeof why); if (st) { reply_err(r->fd, st, why); return; }
	if (*fsu.other) { reply_err(r->fd, 403, "another account's files are not sent: copy them to your own folder first"); return; }
	fsu_di_setup(); int sv[2], ef[2], of[2];
	if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv)) { reply_err(r->fd, 500, "could not start"); return; }
	if (pipe2(ef, O_CLOEXEC) || pipe2(of, O_CLOEXEC)) { close(sv[0]); close(sv[1]); reply_err(r->fd, 500, "could not start"); return; }
	pid_t c = fork(); if (!c) { close(sv[0]); btf_hand(sv[1], ef[1]); }
	close(sv[1]); close(ef[1]);
	const char *av[] = { "drives", "bt-send", mac, NULL }; int nul = root_null(); int rc = c < 0 ? -1 : root_call(av, sv[0], of[1], nul >= 0 ? nul : 2); if (nul >= 0) close(nul);
	close(sv[0]); close(of[1]); ssize_t n = read(ef[0], m, sizeof m - 1); m[n > 0 ? n : 0] = 0; close(ef[0]); char id[20] = ""; n = read(of[0], id, sizeof id - 1); id[n > 0 ? n : 0] = 0; trim(id); close(of[0]);
	while (c > 0 && waitpid(c, NULL, 0) < 0 && errno == EINTR) {}
	if (rc == 0 && btf_id_ok(id)) { str o = {0}; sadd(&o, "{\"ok\":true,\"id\":\"%s\"}", id); reply_json(r->fd, &o); return; }
	char *t = strchr(m, ' '); int es = atoi(m);
	if (rc == 2 && t && t[1] && es >= 400) { reply_err(r->fd, es, t + 1); return; }
	reply_err(r->fd, rc == 3 ? 404 : rc == 4 ? 423 : rc == 5 ? 429 : rc == 6 ? 409 : 500, rc == 3 ? "that device is not paired, or takes no files by Bluetooth" : rc == 4 ? "the screen is locked"
		: rc == 5 ? "three transfers are under way: wait for one to end" : rc == 6 ? "Bluetooth is off" : "it could not be sent");
}
static void api_btfiles(struct req *r, const char *what, int post)
{
	if (!*what || !strcmp(what, "devices")) {
		if (post) { reply_err(r->fd, 405, "GET"); return; }
		if (!*what) { btf_list(r); return; }
		const char *av[] = { "drives", "bt-devices", NULL }; char *o = root_out(av, 0); trim(o);
		str s = {0}; sadd(&s, "{\"ok\":true,\"devices\":%s}", o && *o == '[' ? o : "[]"); free(o); reply_json(r->fd, &s); return;
	}
	int send = !strcmp(what, "send"), ans = !strcmp(what, "answer"), can = !strcmp(what, "cancel"), set = !strcmp(what, "receive");
	if (!send && !ans && !can && !set) { reply_err(r->fd, 404, "unknown Bluetooth request"); return; }
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	if (send) { btf_send(r); return; }
	char s[80]; dlz_sess(s, sizeof s); if (!*s) { reply_err(r->fd, 403, "nobody is signed in"); return; }
	if (set) {
		const char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "1") && strcmp(on, "0"))) { reply_err(r->fd, 400, "on=1 or on=0"); return; }
		if (!strcmp(s, "guest")) { reply_err(r->fd, 403, "Guest takes no files by Bluetooth"); return; }
		const char *av[] = { "drives", "bt-files", *on == '1' ? "on" : "off", NULL }; if (root_run(av)) { reply_err(r->fd, 500, "it could not be kept"); return; }
		reply_ok(r->fd, *on == '1' ? "on" : "off"); return;
	}
	const char *id = qparam(r->query, "id"), *ok = ans ? qparam(r->query, "ok") : "1";
	if (!btf_id_ok(id) || !ok || (strcmp(ok, "1") && strcmp(ok, "0"))) { reply_err(r->fd, 400, ans ? "id, and ok=1 or ok=0" : "id: a transfer's"); return; }
	const char *av[] = { "drives", ans ? "bt-answer" : "bt-cancel", id, ans ? *ok == '1' ? "yes" : "no" : NULL, NULL }; int st = root_run(av);
	if (st) { reply_err(r->fd, st == 4 ? 423 : st == 3 ? 409 : 500, st == 4 ? "the screen is locked" : st == 3 ? (ans ? "it was already answered, or has run out of time" : "it has already ended") : "that did not work"); return; }
	reply_ok(r->fd, ans ? "answered" : "stopped");
}
