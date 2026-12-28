/* (included by rudolfd.c, after rudolfd-cloud.inc, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, "The
 * shared sign-in: the design"): one sign-in to Google, Microsoft and Dropbox, for the cloud drives (Part 14) and Dasher (Part 12)
 *
 *   GET  oauth                          {"ok":true,"who":"account"|"guest"|"nobody","services":[{"id":"google"|"microsoft"|"dropbox","mail":BOOL,"ready":BOOL,"own":ID|""|null}],
 *                                       (own: the person's own ID with it, "" when there is one that does not open here)
 *                                       "signins":[{"id","service","use":"files"|"mail","name","own":BOOL,"state":"ok"|"again"|"unreadable"}]}
 *                                       and "offer":[USE...], as below
 *   GET  oauth?offer=1                  {"ok":true,"offer":["files"|"mail"...]}: what something in this Rudolf OS uses a sign-in for (OAUTH_OFFER). Empty: nobody
 *                                       is offered one (Settings shows no "Connected services"), and none can be begun (409 unused)
 *   POST oauth/start?service=S&use=U[&lang=L]  {"ok":true,"open":ADDRESS,"wait":W}: the page opens ADDRESS in Oracle, where the person signs in
 *                                       (L: the desktop's language, for the few pages rudolf-oauth shows there itself)
 *   GET  oauth/wait?wait=W              {"ok":true,"service","use","state":"waiting"|"ask"|"kept"|"cancelled"|"failed"; "ask": "name"; "failed": "why"}
 *   POST oauth/keep?wait=W              "ask" answered yes: kept in the account's keyring      POST oauth/cancel?wait=W   no: given back, forgotten
 *   POST oauth/remove?id=ID             given back to the service and forgotten: {"ok":true,"back":"given"|"other"|"noaddress"|"unreached"}
 *   POST oauth/own?service=S            "Use my own ID": the ID and its secret in the body, a line each (never in the address), kept in the account's
 *                                       keyring; an empty body: forgotten. {"ok":true,"own":BOOL,"used":N} (N: sign-ins made with another own ID, which go on)
 *   events                              oauth {"a":"ask"|"kept"|"cancelled"|"failed"|"again"|"removed"|"own"}
 * Errors: {"ok":false,"error":TEXT,"why":WHY}.
 *
 * Nothing secret is here but an own ID's secret on its way in (handed on through a pipe and wiped): no token, no code, nothing a service sent but the name of the person's account, checked twice on
 * its way (rudolf-oauth, the keeper). All of it is the keeper's (rudolfd-oauth-keep.inc, the accounts helper through rudolf-rootd), and no
 * request asks for a token: there is none to answer with one. An account's alone: Guest and nobody 403. W belongs to the session that began it. */
/* What a sign-in may be begun for: "", "files", "mail" or "files mail". Empty until something uses one, so that no person connects an account to
 * nothing: Part 14's Google Drive, OneDrive and Dropbox add "files" here (item 6), Dasher "mail" (Part 12, item 2). The one switch: the page, the
 * native Settings and the keeper all go by it */
#ifndef OAUTH_OFFER   /* (the host tests build with their own) */
#define OAUTH_OFFER ""
#endif
static int oauth_offers(const char *use)
{
	const char *l = rr_env("RR_TEST_OAUTH_OFFER", OAUTH_OFFER), *p = strstr(l, use); size_t n = strlen(use);
	return p && n && (p == l || p[-1] == ' ') && (!p[n] || p[n] == ' ');
}
static void oauth_offer_json(str *s) { int f = oauth_offers("files"), m = oauth_offers("mail"); sadd(s, "\"offer\":[%s%s%s]", f ? "\"files\"" : "", f && m ? "," : "", m ? "\"mail\"" : ""); }
static const char *const OAUTH_LANG[] = { "en", "es", "pt", "fr", "de", "ru", "zh", "ja", "ko", NULL };   /* (rudolf-oauth.c's pages, in this order) */
static int oauth_lang_ok(const char *l) { for (int i = 0; OAUTH_LANG[i]; i++) if (!strcmp(l, OAUTH_LANG[i])) return 1; return 0; }
static void oauth_err(struct req *r, const char *why)
{
	static const struct { const char *w; int c; const char *t; } E[] = {
		{ "nobody", 403, "Sign in to an account of this computer first." }, { "noid", 409, "Rudolf OS is not registered with this service yet." }, { "unused", 409, "Nothing in this version of Rudolf OS uses this sign-in yet." },
		{ "busy", 409, "Another sign-in is waiting for its answer: finish or cancel it first." }, { "port", 409, "Another program holds the port the sign-in's answer comes to (905)." },
		{ "full", 409, "This account has as many sign-ins as it may: disconnect one first." }, { "notyet", 409, "The service has not answered yet." },
		{ "expired", 410, "This sign-in is over: start it again." }, { "notfound", 404, "This account has no such sign-in." }, { "locked", 423, "The screen is locked." },
		{ "ownlost", 409, "Your own ID with this service was kept on another computer and cannot be opened here: type it again, or forget it." }, { "badid", 400, "That is not an ID of this service." },
		{ "badsecret", 400, "The client secret that belongs to this ID is missing, or is not one." }, { "nosecret", 400, "This service wants no secret from an app on a computer: leave it out." },
		{ "keyring", 500, "The sign-in could not be kept in this account's keyring." }, { NULL, 0, NULL } };
	int c = 500; const char *t = "The sign-in could not be done."; char w[24]; size_t n = strspn(why, "abcdefghijklmnopqrstuvwxyz"); snprintf(w, sizeof w, "%.*s", n && n < sizeof w ? (int)n : 6, n && n < sizeof w ? why : "failed");
	for (int i = 0; E[i].w; i++) if (!strcmp(E[i].w, w)) { c = E[i].c; t = E[i].t; }
	str s = {0}; sadd(&s, "{\"ok\":false,\"error\":"); sjson(&s, t); sadd(&s, ",\"why\":\"%s\"}", w); reply(r->fd, c, "application/json", s.b, s.n, NULL); free(s.b);
}
static void oauth_helper(struct req *r, const char *const av[], const char *in, size_t n)
{
	static char o[65536]; int st = root_home_ask(av, in, n, o, sizeof o);
	if (st || (*o != '{' && *o != '!')) { oauth_err(r, "failed"); return; }
	if (*o == '!') { oauth_err(r, o + 1); return; }
	str s = {0}; sadd(&s, "%s", o); reply_json(r->fd, &s);
}
/* (the native desktop's lock; the page's own covers its questions) */
static int oauth_locked(void) { char lp[300]; dpath(lp, sizeof lp, "native-locked"); return !access(lp, F_OK); }
static void api_oauth(struct req *r, const char *what, int post)
{
	char acct[80], mark[100]; int kind; unsigned uid = cloud_who(acct, sizeof acct, &kind); phone_sess(mark, sizeof mark);
	int look = !*what || !strcmp(what, "wait");
	if (!look && strcmp(what, "start") && strcmp(what, "keep") && strcmp(what, "cancel") && strcmp(what, "remove") && strcmp(what, "own")) { reply_err(r->fd, 404, "unknown sign-in request"); return; }
	if (post == look) { reply_err(r->fd, 405, look ? "use GET" : "use POST"); return; }
	if (!*what && qparam(r->query, "offer")) { str s = {0}; sadd(&s, "{\"ok\":true,"); oauth_offer_json(&s); sadd(&s, "}"); reply_json(r->fd, &s); return; }   /* (nobody's secret, and no keyring asked) */
	if (!*what && kind != 1) { str s = {0}; sadd(&s, "{\"ok\":true,\"who\":\"%s\",\"services\":[],\"signins\":[],", kind == 2 ? "guest" : "nobody"); oauth_offer_json(&s); sadd(&s, "}"); reply_json(r->fd, &s); return; }
	if (kind != 1 || !uid) { oauth_err(r, "nobody"); return; }
	if (!*what) { const char *av[] = { "accounts", "oauth-list", NULL }; oauth_helper(r, av, NULL, 0); return; }
	if (!strcmp(what, "start")) {
		const char *q = qparam(r->query, "service"); char sv[12], us[8], ln[4]; snprintf(sv, sizeof sv, "%s", q ? q : ""); q = qparam(r->query, "use"); snprintf(us, sizeof us, "%s", q ? q : "");
		q = qparam(r->query, "lang"); snprintf(ln, sizeof ln, "%s", q ? q : "en"); if (!oauth_lang_ok(ln)) snprintf(ln, sizeof ln, "en");
		if ((strcmp(sv, "google") && strcmp(sv, "microsoft") && strcmp(sv, "dropbox")) || (strcmp(us, "files") && (strcmp(us, "mail") || !strcmp(sv, "dropbox")))) { reply_err(r->fd, 400, "service=google|microsoft|dropbox&use=files|mail (Dropbox: files)"); return; }
		const char *av[] = { "accounts", "oauth-open", sv, us, ln, NULL }; oauth_helper(r, av, NULL, 0); return;
	}
	if (!strcmp(what, "remove")) {
		const char *q = qparam(r->query, "id"); char id[20]; snprintf(id, sizeof id, "%s", q ? q : ""); if (strlen(id) != 16 || strspn(id, "0123456789abcdef") != 16) { reply_err(r->fd, 400, "id: which sign-in?"); return; }
		const char *av[] = { "accounts", "oauth-remove", id, NULL }; oauth_helper(r, av, NULL, 0); return;
	}
	if (!strcmp(what, "own")) {
		const char *q = qparam(r->query, "service"); char sv[12]; snprintf(sv, sizeof sv, "%s", q ? q : ""); if (strcmp(sv, "google") && strcmp(sv, "microsoft") && strcmp(sv, "dropbox")) { reply_err(r->fd, 400, "service=google|microsoft|dropbox"); return; }
		if (oauth_locked()) { oauth_err(r, "locked"); return; }
		const char *av[] = { "accounts", "oauth-own", sv, NULL }; if (r->blen > 600) oauth_err(r, "badid"); else oauth_helper(r, av, r->body, r->blen);
		if (r->body) explicit_bzero(r->body, r->blen);
		return;
	}
	const char *q = qparam(r->query, "wait"); char w[40]; snprintf(w, sizeof w, "%s", q ? q : ""); if (strlen(w) != 32 || strspn(w, "0123456789abcdef") != 32) { reply_err(r->fd, 400, "wait: which sign-in?"); return; }
	char *t = slurp(RUN "/oauth/now", NULL), *tw = t ? dj_str(dj_get(t, "wait")) : NULL, *ts = t ? dj_str(dj_get(t, "sess")) : NULL; unsigned char d = 1;
	if (tw && strlen(tw) == 32) { d = 0; for (int i = 0; i < 32; i++) d |= (unsigned char)(tw[i] ^ w[i]); }
	int mine = !d && ts && !strcmp(ts, mark); free(tw); free(ts);
	if (d) { free(t); oauth_err(r, "expired"); return; }
	if (!mine) { free(t); reply_err(r->fd, 403, "another sign-in's number"); return; }
	if (look) {
		char *state = dj_str(dj_get(t, "state")), *why = dj_str(dj_get(t, "why")), *name = dj_str(dj_get(t, "name")), *sv = dj_str(dj_get(t, "service")), *us = dj_str(dj_get(t, "use")); free(t);
		/* (a sign-in whose keeper is gone waits for nothing any more: its lock is free) */
		if (state && (!strcmp(state, "waiting") || !strcmp(state, "ask"))) { int f = open(RUN "/oauth/.live", O_RDWR | O_CLOEXEC | O_NOFOLLOW); if (f < 0 || !flock(f, LOCK_EX | LOCK_NB)) { free(state); free(why); state = strdup("failed"); why = strdup("stopped"); } if (f >= 0) close(f); }
		str s = {0}; sadd(&s, "{\"ok\":true,\"service\":"); sjson(&s, sv ? sv : ""); sadd(&s, ",\"use\":"); sjson(&s, us ? us : ""); sadd(&s, ",\"state\":"); sjson(&s, state ? state : "failed");
		if (state && !strcmp(state, "ask") && name) { sadd(&s, ",\"name\":"); sjson(&s, name); }
		if (state && !strcmp(state, "failed")) { sadd(&s, ",\"why\":"); sjson(&s, why ? why : "stopped"); }
		sadd(&s, "}"); free(state); free(why); free(name); free(sv); free(us); reply_json(r->fd, &s); return;
	}
	free(t);
	if (!strcmp(what, "keep") && oauth_locked()) { oauth_err(r, "locked"); return; }
	const char *av[] = { "accounts", "oauth-say", what, w, NULL }; oauth_helper(r, av, NULL, 0);
}
