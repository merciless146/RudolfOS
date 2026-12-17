/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and
 * cameras by USB in File Explorer
 *
 *   GET  phones                   {"ok":true,"locked":BOOL,"phones":[{"dev":"001-005","name":"Google Pixel 8","kind":"phone"|"camera","how":"mtp"|"ptp",
 *                                 "state":"closed"|"opening"|"allow"|"ready"|"failed", and once open "path":"/media/phone-Google-Pixel-8",
 *                                 "write":BOOL,"total":BYTES,"free":BYTES,"storages":["Internal shared storage",...]; "failed": "why"}]}
 *                                 what is plugged in, from the kernel's records: nothing is asked of the phone for this
 *   POST phones/open?dev=001-005   its files opened for the account signed in (or Guest, as a USB stick): the folder "path", at once; what the
 *                                 phone says comes after, in "state" (the event line phone {"a":"state","dev":...} says when): "allow" until
 *                                 the question on the phone's own screen is answered, the folder empty until then
 *   POST phones/close?dev=001-005  closed, so it can be taken out: 409 while a file on it is open
 *   events                        phone {"a":"open"|"state"|"close"|"remove","dev":...}; a phone plugged in or out: the usb events there were
 *
 * Once open it is a folder as a USB stick is: File Explorer's own requests (fs/list, read, write, copy, move, mkdir, delete), Linux apps and
 * Wine use it, as the account's user, whom alone the kernel lets in. The work is the drives helper's (rudolf-drives-phone.inc) and
 * rudolf-phonefs's, which is confined and talks to the phone; rudolfd never does.
 * Not opened: with nobody signed in (403), while the screen is locked (423; a phone plugged in then waits whole: Part 13). Closed with the
 * session: at a sign-out before the account's folder is locked, at any other sign-in.
 * A phone has no Trash (fs/trash: final), no permissions of its own (fs/perm) and tells only this computer's changes (fs/watch: "remote"). */
#include "rudolf-phone.h"
#ifndef PHONE_USB
#define PHONE_USB "/sys/bus/usb/devices"
#endif
static int phone_locked(void) { return !access(RUN "/usbhold/locked", F_OK); }
/* this sign-in, as the drives helper marks it (rudolf-drives-phone.inc phone_mark); 0: nobody */
static int phone_sess(char *o, size_t n)
{
	char s[80]; struct stat st; o[0] = 0; dlz_sess(s, sizeof s); if (!*s) return 0;
	if (stat(!strcmp(s, "guest") && stat(HOME_SESSION, &st) ? GUEST_SESSION : HOME_SESSION, &st)) return 0;
	snprintf(o, n, "%llu.%lld", (unsigned long long)st.st_ino, (long long)st.st_mtim.tv_sec); return 1;
}
static void phone_json(str *s, const struct ph_dev *d, const char *mark)
{
	char p[200]; sadd(s, "{\"dev\":\"%s\",\"name\":", d->dev); sjson(s, d->name);
	sadd(s, ",\"id\":\"%s\",\"kind\":\"%s\",\"how\":\"%s\"", d->id, d->kind == PH_MTP ? "phone" : "camera", d->kind == PH_MTP ? "mtp" : "ptp");
	snprintf(p, sizeof p, RUN "/phones/%s", d->dev); char *rec = slurp(p, NULL); snprintf(p, sizeof p, RUN "/phones/%s.state", d->dev); char *st = slurp(p, NULL);
	char *ss = rec ? dj_str(dj_get(rec, "sess")) : NULL, *path = rec ? dj_str(dj_get(rec, "path")) : NULL, *state = st ? dj_str(dj_get(st, "state")) : NULL;
	int mine = ss && *mark && !strcmp(ss, mark), failed = !rec && state && !strcmp(state, "failed");
	static const char *const K[] = { "opening", "allow", "ready", "failed", NULL }; const char *now = "closed";
	if (mine) { now = "opening"; for (int i = 0; state && K[i]; i++) if (!strcmp(state, K[i])) now = K[i]; } else if (failed) now = "failed";
	sadd(s, ",\"state\":\"%s\"", now);
	if (!strcmp(now, "failed")) { char *w = dj_str(dj_get(st, "why")); sadd(s, ",\"why\":"); sjson(s, w ? w : ""); free(w); }
	if (mine) {
		sadd(s, ",\"path\":"); sjson(s, path ? path : "");
		sadd(s, ",\"write\":%s", st && dj_true(dj_get(st, "write")) ? "true" : "false");
		double t = st ? dj_num(dj_get(st, "total"), 0) : 0, f = st ? dj_num(dj_get(st, "free"), 0) : 0;
		if (t > 0 && t < 1e18 && f >= 0 && f <= t) sadd(s, ",\"total\":%.0f,\"free\":%.0f", t, f);
		const char *a = st ? dj_get(st, "storages") : NULL; sadd(s, ",\"storages\":[");
		for (int i = 0; a && i < 16; i++) { const char *e = dj_at(a, i); if (!e) break; char *v = dj_str(e); sadd(s, "%s", i ? "," : ""); sjson(s, v ? v : ""); free(v); }
		sadd(s, "]");
	}
	sadd(s, "}"); free(rec); free(st); free(ss); free(path); free(state);
}
static void api_phone(struct req *r, const char *what, int post)
{
	char mark[100]; phone_sess(mark, sizeof mark);
	if (!*what) {
		if (post) { reply_err(r->fd, 405, "GET"); return; }
		struct ph_dev v[PH_MAX]; int n = ph_scan(PHONE_USB, PH_IDS, v, PH_MAX);
		str s = {0}; sadd(&s, "{\"ok\":true,\"locked\":%s,\"phones\":[", phone_locked() ? "true" : "false");
		for (int i = 0; i < n; i++) { if (i) sadd(&s, ","); phone_json(&s, &v[i], mark); }
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (strcmp(what, "open") && strcmp(what, "close")) { reply_err(r->fd, 404, "unknown phone request"); return; }
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	const char *dev = qparam(r->query, "dev"); if (!ph_dev_ok(dev)) { reply_err(r->fd, 400, "dev: a phone's number"); return; }
	if (!*mark) { reply_err(r->fd, 403, "sign in to open a phone"); return; }
	int open = !strcmp(what, "open");
	if (open && phone_locked()) { reply_err(r->fd, 423, "the screen is locked"); return; }
	const char *av[] = { "drives", open ? "phone-open" : "phone-close", dev, NULL }; int st = root_run(av);
	if (!open) { if (st) reply_err(r->fd, st == 5 ? 409 : 500, st == 5 ? "a file on it is still open" : "could not be closed"); else reply_ok(r->fd, "safe to remove"); return; }
	if (st) { reply_err(r->fd, st == 3 ? 404 : st == 4 ? 423 : st == 5 ? 409 : st == 2 ? 403 : 500,
		st == 3 ? "it is not plugged in any more" : st == 4 ? "the screen is locked" : st == 5 ? "too many phones are open: close one first" : st == 2 ? "it may not be opened here" : "it could not be opened"); return; }
	struct ph_dev d; if (!ph_find(PHONE_USB, PH_IDS, dev, &d)) { reply_err(r->fd, 404, "it is not plugged in any more"); return; }
	str s = {0}; sadd(&s, "{\"ok\":true,\"phone\":"); phone_json(&s, &d, mark); sadd(&s, "}"); reply_json(r->fd, &s);
}
