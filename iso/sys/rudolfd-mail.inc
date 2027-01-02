/* (included by rudolfd.c, after rudolfd-oauth.inc, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 12, "Dasher: the
 * design", step 2): what Dasher, Rudolf OS's email app, asks rudolfd. Reading and ordering only: nothing here sends (item 6a's outbox comes first).
 *
 *   GET  mail?offer=1                   {"ok":true,"offer":BOOL}: whether this Rudolf OS has Dasher (MAIL_OFFER). Without it all below is 409 unused
 *   GET  mail                           {"ok":true,"who":"account"|"guest"|"nobody","offer":BOOL,"accounts":[{"id","address","name","user","imap":{"host","port",
 *                                       "tls":"tls"|"starttls","cert":HEX|""},"smtp":{the same},"state":"ok"|"again"}]}, or {"id","state":"unreadable"}: one
 *                                       that does not open here; again: the server did not take the password; cert: one the person accepted. No password
 *   POST mail/add                       in the body, a line each: address, name, user, password, then for IMAP and for SMTP host, port, tls|starttls, cert
 *                                       ("" or one the person accepted). Tried first, then kept: {"ok":true,"id":ID}
 *   POST mail/trust?id&server=imap|smtp&cert=HEX   "accept anyway": this certificate for this server, once the server was reached with it
 *   POST mail/password?id               a new password in the body, tried, then kept (empty: the one there is, tried once more)
 *   POST mail/remove?id                 forgotten, its password with it
 *   GET  mail/folders?id      GET mail/list?id&f=F&skip=N&count=N      GET mail/search?id&f=F&q=TEXT
 *   POST mail/flag?id&f&v&flag=seen|flagged|answered&on=1|0      POST mail/move?id&f&v&to=F      POST mail/delete?id&f&v      the UIDs in the body, commas between
 *                                       F, V, the UIDs and the answers: rudolf-mail.c's head. A list has no sender, subject or text yet: a message is
 *                                       looked into by a program of its own (item 4), never here
 *   events                              mail {"a":"state","id":ID}
 * Errors: {"ok":false,"error":TEXT,"why":WHY,...}: this file's and rudolf-mail's (with what the server said, and a refused certificate's own words).
 *
 * All of it is the keeper's (rudolfd-mail-keep.inc, the accounts helper through rudolf-rootd): which account it is, is found there. rudolfd sees a
 * password only on its way in, and nothing of a message. Guest and nobody: 403. No change while the screen is locked (423). */
/* The one switch: 0 until Dasher can read, write and show mail safely (items 1, 3 to 7). Then nothing of it is started or offered. */
#ifndef MAIL_OFFER   /* (the host tests build with their own) */
#define MAIL_OFFER 0
#endif
static int mail_offers(void) { return atoi(rr_env("RR_TEST_MAIL_OFFER", MAIL_OFFER ? "1" : "0")) == 1; }
static void mail_err(struct req *r, const char *why, const char *more)
{
	static const struct { const char *w; int c; const char *t; } E[] = {
		{ "nobody", 403, "Sign in to an account of this computer first." }, { "unused", 409, "This version of Rudolf OS has no email app yet." }, { "locked", 423, "The screen is locked." },
		{ "full", 409, "This account has as many mail accounts as it may: remove one first." }, { "notfound", 404, "This account has no such mail account." }, { "unreadable", 409, "This mail account was kept on another computer and cannot be opened here: remove it and add it again." },
		{ "badadd", 400, "Something is missing, or is not what it should be." }, { "keyring", 500, "The mail account could not be kept in this account's keyring." },
		{ "password", 401, "The server did not take the name or the password." }, { "busy", 503, "The mail server is busy. Try again in a while." }, { "name", 502, "There is no server of that name, or this computer is not on the internet." },
		{ "noanswer", 504, "The mail server does not answer." }, { "certificate", 502, "The server's certificate is not one this computer trusts, so nothing was sent to it." }, { "notls", 502, "The server offers no encryption, so nothing was sent to it." },
		{ "proto", 502, "The mail server answered with something that is not mail." }, { "toobig", 413, "That is too big." }, { "changed", 409, "This folder was made anew on the server: open it again." }, { "gone", 404, "This message is no longer there." },
		{ "nofolder", 404, "The server has no such folder." }, { "refused", 409, "The mail server refused." }, { "request", 400, "That cannot be asked." }, { NULL, 0, NULL } };
	int c = 500; const char *t = "The mail account could not be asked."; const char *w = "failed";
	for (int i = 0; E[i].w; i++) if (!strcmp(E[i].w, why)) { w = E[i].w; c = E[i].c; t = E[i].t; }
	str s = {0}; sadd(&s, "{\"ok\":false,\"error\":"); sjson(&s, t); sadd(&s, ",\"why\":\"%s\"%s", w, more ? more : "}"); reply(r->fd, c, "application/json", s.b, s.n, NULL); free(s.b);
}
/* the keeper asked, IN on its standard input; its answer comes in a file without a name (a folder's list may be longer than a pipe holds) */
static void mail_helper(struct req *r, const char *const av[], const char *in, size_t n)
{
	int pi[2], of = memfd_create("rudolf-mail", MFD_CLOEXEC), st = -1; struct stat fs; char *o = NULL; size_t k = 0;
	if (of >= 0 && !pipe2(pi, O_CLOEXEC)) {
		if (n <= 32768 && (!n || write(pi[1], in, n) == (ssize_t)n)) { close(pi[1]); pi[1] = -1; st = root_call(av, pi[0], of, 2); }
		close(pi[0]); if (pi[1] >= 0) close(pi[1]); }
	if (!st && !fstat(of, &fs) && fs.st_size > 1 && fs.st_size < (16 << 20) && (o = malloc((size_t)fs.st_size + 1)))
		for (ssize_t g; k < (size_t)fs.st_size && ((g = pread(of, o + k, (size_t)fs.st_size - k, (off_t)k)) > 0 || (g < 0 && errno == EINTR)); ) if (g > 0) k += (size_t)g;
	if (of >= 0) close(of);
	while (k && o[k - 1] == '\n') k--;
	if (o) o[k] = 0;
	static const char NO[] = "{\"ok\":false,\"why\":\""; size_t h = sizeof NO - 1;
	if (o && *o == '!') mail_err(r, o + 1, NULL);
	else if (o && !strncmp(o, "{\"ok\":true", 10) && o[k - 1] == '}') reply(r->fd, 200, "application/json", o, k, NULL);
	else if (o && !strncmp(o, NO, h) && o[k - 1] == '}') { char w[24], *e = o + h + strspn(o + h, "abcdefghijklmnopqrstuvwxyz"); snprintf(w, sizeof w, "%.*s", (int)(e - o - (long)h), o + h); if (*e == '"') mail_err(r, w, e + 1); else mail_err(r, "failed", NULL); }
	else mail_err(r, "failed", NULL);
	free(o);
}
static int mail_id_ok(const char *s) { return s && strlen(s) == 16 && strspn(s, "0123456789abcdef") == 16; }
static int mail_hex_ok(const char *s, size_t min, size_t max) { size_t n = s ? strlen(s) : 0; return n >= min && n <= max && !(n & 1) && strspn(s, "0123456789abcdef") == n; }
static int mail_num_ok(const char *s) { size_t n = s ? strlen(s) : 0; return n && n <= 10 && strspn(s, "0123456789") == n; }
/* text that is whole UTF-8, with no control character and none that turns it round or cannot be seen: 1 to max bytes */
static int mail_text_ok(const char *s, size_t max)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > max) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; ) {
		int l = *c < 0x80 ? 1 : *c >= 0xc2 && *c < 0xe0 ? 2 : (*c & 0xf0) == 0xe0 ? 3 : *c >= 0xf0 && *c < 0xf5 ? 4 : 0; if (!l) return 0;
		unsigned v = l == 1 ? *c : *c & (0x7fu >> l); for (int i = 1; i < l; i++) { if ((c[i] & 0xc0) != 0x80) return 0; v = v << 6 | (c[i] & 0x3f); }
		if ((l == 3 && v < 0x800) || (l == 4 && (v < 0x10000 || v > 0x10ffff)) || (v >= 0xd800 && v < 0xe000)) return 0;
		if (v < 0x20 || (v >= 0x7f && v < 0xa0) || v == 0x61c || (v >= 0x200b && v <= 0x200f) || (v >= 0x2028 && v <= 0x202e) || (v >= 0x2060 && v <= 0x206f) || v == 0xfeff) return 0;
		c += l; }
	return 1;
}
static const char *mail_q(struct req *r, const char *k) { const char *v = qparam(r->query, k); return v ? v : ""; }
static void api_mail(struct req *r, const char *what, int post)
{
	static const struct { const char *w; int post; } W[] = { { "", 0 }, { "add", 1 }, { "trust", 1 }, { "password", 1 }, { "remove", 1 }, { "folders", 0 }, { "list", 0 }, { "search", 0 }, { "flag", 1 }, { "move", 1 }, { "delete", 1 }, { NULL, 0 } };
	int i = 0; while (W[i].w && strcmp(W[i].w, what)) i++;
	if (!W[i].w) { reply_err(r->fd, 404, "unknown mail request"); return; }
	if (!post != !W[i].post) { reply_err(r->fd, 405, W[i].post ? "use POST" : "use GET"); return; }
	if (!*what && qparam(r->query, "offer")) { str s = {0}; sadd(&s, "{\"ok\":true,\"offer\":%s}", mail_offers() ? "true" : "false"); reply_json(r->fd, &s); return; }
	char acct[80]; int kind; unsigned uid = cloud_who(acct, sizeof acct, &kind);
	if (!*what && (kind != 1 || !mail_offers())) { str s = {0}; sadd(&s, "{\"ok\":true,\"who\":\"%s\",\"offer\":%s,\"accounts\":[]}", kind == 1 ? "account" : kind == 2 ? "guest" : "nobody", mail_offers() ? "true" : "false"); reply_json(r->fd, &s); return; }
	if (kind != 1 || !uid) { mail_err(r, "nobody", NULL); return; }
	if (!mail_offers()) { mail_err(r, "unused", NULL); return; }
	if (!*what) { const char *av[] = { "accounts", "mail-list", NULL }; mail_helper(r, av, NULL, 0); return; }
	if (post && oauth_locked()) { mail_err(r, "locked", NULL); if (r->body) explicit_bzero(r->body, r->blen); return; }
	if (strlen(r->query) >= sizeof r->query - 1) { mail_err(r, "request", NULL); return; }   /* (one cut short would name another folder) */
	if (!strcmp(what, "add")) { const char *av[] = { "accounts", "mail-add", NULL }; if (r->blen > 4000) mail_err(r, "badadd", NULL); else mail_helper(r, av, r->body, r->blen); if (r->body) explicit_bzero(r->body, r->blen); return; }
	const char *id = mail_q(r, "id"); if (!mail_id_ok(id)) { reply_err(r->fd, 400, "id: which mail account?"); if (r->body) explicit_bzero(r->body, r->blen); return; }
	if (!strcmp(what, "password")) { const char *av[] = { "accounts", "mail-password", id, NULL }; if (r->blen > 1100) mail_err(r, "badadd", NULL); else mail_helper(r, av, r->body, r->blen); if (r->body) explicit_bzero(r->body, r->blen); return; }
	if (!strcmp(what, "remove")) { const char *av[] = { "accounts", "mail-remove", id, NULL }; mail_helper(r, av, NULL, 0); return; }
	if (!strcmp(what, "trust")) {
		const char *sv = mail_q(r, "server"), *ce = mail_q(r, "cert"); if ((strcmp(sv, "imap") && strcmp(sv, "smtp")) || !mail_hex_ok(ce, 64, 64)) { reply_err(r->fd, 400, "server=imap|smtp&cert=SHA256"); return; }
		const char *av[] = { "accounts", "mail-trust", id, sv, ce, NULL }; mail_helper(r, av, NULL, 0); return; }
	/* the rest is for rudolf-mail, which checks each word of it again; here, that nothing in one word can begin another */
	str q = {0}; const char *f = mail_q(r, "f"), *v = mail_q(r, "v"); int ok = 1; sadd(&q, "%s", what);
	if (strcmp(what, "folders")) { ok = mail_hex_ok(f, 2, 2000); sadd(&q, "\n%s", f); }
	if (!strcmp(what, "list")) { const char *s = mail_q(r, "skip"), *c = mail_q(r, "count"); if (!*s) s = "0"; if (!*c) c = "50"; ok &= mail_num_ok(s) && mail_num_ok(c); sadd(&q, "\n%s\n%s\nbare", s, c); }
	else if (!strcmp(what, "search")) { const char *t = mail_q(r, "q"); ok &= mail_text_ok(t, 400); sadd(&q, "\n%s", t); }
	else if (post) {
		ok &= mail_num_ok(v) && r->body && r->blen && r->blen <= 5500 && strspn(r->body, "0123456789,") == r->blen; if (ok) sadd(&q, "\n%s\n%.*s", v, (int)r->blen, r->body);
		if (!strcmp(what, "move")) { const char *t = mail_q(r, "to"); ok &= mail_hex_ok(t, 2, 2000); sadd(&q, "\n%s", t); }
		if (!strcmp(what, "flag")) { const char *g = mail_q(r, "flag"), *on = mail_q(r, "on"); ok &= (!strcmp(g, "seen") || !strcmp(g, "flagged") || !strcmp(g, "answered")) && (!strcmp(on, "0") || !strcmp(on, "1")); sadd(&q, "\n%c%s", *on == '1' ? '+' : '-', g); } }
	const char *av[] = { "accounts", "mail-ask", id, NULL }; if (ok) mail_helper(r, av, q.b, q.n); else mail_err(r, "request", NULL);
	free(q.b);
}
