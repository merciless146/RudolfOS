/* (included by rudolf-accounts.c, after rudolfd-oauth-keep.inc; not part of rudolfd: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 12, "Dasher: the
 * design", step 2): the keeper of Dasher's mail accounts. Root's; rudolfd asks it (rudolfd-mail.inc) and never sees a password but on its way in.
 *
 *   accounts mail-list                       the account's mail accounts, without their passwords
 *   accounts mail-add                        one, twelve lines on standard input (rudolfd-mail.inc), tried and then kept: {"ok":true,"id":ID}
 *   accounts mail-trust ID imap|smtp CERT    a certificate the person accepted for that server; kept only once the server was reached with it
 *   accounts mail-password ID                a new password on standard input (none: the one kept, once more), tried and then kept
 *   accounts mail-remove ID                  forgotten, its password with it
 *   accounts mail-ask ID                     one request of rudolf-mail's on standard input; its answer. Only those in MB_ASKS: none that sends
 * or "!WHY", or rudolf-mail's own {"ok":false,...}. Whose mail account it is, is found here (who is signed in now), never taken from rudolfd.
 *
 * What is kept: one entry of the account's keyring for each (rudolf-portal as its user, key mail-ID), the servers, the accepted certificates and the
 * password together, sealed as the sign-ins are (rudolfd-oauth-keep.inc). So no program of the account can read the password, or have it sent
 * elsewhere by changing a server or a certificate; moved to another account or another ID the entry does not open.
 *
 * mail-ask starts the mail account's rudolf-mail when none runs, as rmail (963), and leaves a keeper with it: RUN/mail/ID.sock, rudolf-mail's listener
 * in root's 0700 folder, and RUN/mail/ID.live, locked while it lives, with the session it is of. It ends with the account's session, the mail account, or a change
 * to it. A password the server refuses is not tried again, by the next program either, until the person gives one: a row of them locks accounts. */
#define MB_DIR RUN "/mail"
#define MB_UID 963             /* (rmail: etc/passwd, iso/systools/addmail.sh) */
#define MB_BIN rr_env("RR_TEST_MAIL", "/usr/lib/rudolf/rudolf-mail")
#define MB_MAX 16
#define MB_ALL (12u << 20)     /* an answer */
#define MB_WAIT 180            /* seconds for all of one */
static const char *const MB_ASKS[] = { "folders", "list", "search", "flag", "move", "delete", NULL };
typedef struct { char host[254], port[6], tls[9], cert[65]; } mb_srv;
typedef struct { char id[17], addr[255], name[121], user[255], pass[1024]; mb_srv s[2]; int again; } mb_t;   /* s: IMAP, SMTP */
static const char *const MB_SRV[2] = { "imap", "smtp" };

static void mb_out(const char *s, size_t n) { while (n) { ssize_t w = write(res_fd, s, n); if (w < 0 && errno == EINTR) continue; if (w <= 0) return; s += w; n -= (size_t)w; } if (write(res_fd, "\n", 1) < 0) {} }
static void mb_event(const char *id) { char l[60]; int k = snprintf(l, sizeof l, "mail {\"a\":\"state\",\"id\":\"%s\"}\n", id), f = open(RUN "/events", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, l, (size_t)k) < 0) {} close(f); } }
static int mb_dir(void) { struct stat st; mkdir(MB_DIR, 0700); return lstat(MB_DIR, &st) || !S_ISDIR(st.st_mode) || st.st_uid || (st.st_mode & 077) ? -1 : 0; }
static void mb_path(char p[100], const char *id, const char *ext) { snprintf(p, 100, MB_DIR "/%s.%s", id, ext); }
static int mb_lock(const char *id) { char p[100]; if (mb_dir()) return -1; mb_path(p, id, "lock"); int f = open(p, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); while (f >= 0 && flock(f, LOCK_EX)) if (errno != EINTR) { close(f); f = -1; } return f; }

/* ---------------------------------------------------------------- what is kept */
static int mb_addr_ok(const char *a)
{
	if (!mail_text_ok(a, 254)) return 0;
	const char *at = strchr(a, '@'); return at && at != a && at[1] && !strchr(at + 1, '@') && !strpbrk(a, " <>\"\\(),;:[]");
}
static int mb_srv_ok(const mb_srv *s)
{
	size_t n = strlen(s->host); int p = atoi(s->port);
	return n && *s->host != '-' && *s->host != '.' && strspn(s->host, "abcdefghijklmnopqrstuvwxyz0123456789.-:") == n && strspn(s->port, "0123456789") == strlen(s->port) && *s->port != '0' && p > 0 && p < 65536
		&& (!strcmp(s->tls, "tls") || !strcmp(s->tls, "starttls")) && (!*s->cert || mail_hex_ok(s->cert, 64, 64));
}
static int mb_ok(const mb_t *m) { return mb_addr_ok(m->addr) && (!*m->name || mail_text_ok(m->name, 120)) && mail_text_ok(m->user, 254) && mail_text_ok(m->pass, 1023) && mb_srv_ok(&m->s[0]) && mb_srv_ok(&m->s[1]); }
/* its number: from the account, the address, the name it signs in with and its IMAP server. (A new password or certificate keeps it.) */
static void mb_number(const char *acct, mb_t *m)
{
	char a[255]; size_t i = 0; for (; m->addr[i]; i++) a[i] = (char)tolower((unsigned char)m->addr[i]);
	a[i] = 0; const char *p[] = { "mail", acct, a, m->user, m->s[0].host, m->s[0].port }; dsha256 s; uint8_t h[32]; dsha256_init(&s);
	for (int k = 0; k < 6; k++) dsha256_add(&s, p[k], strlen(p[k]) + 1);
	dsha256_end(&s, h); dhex(h, 8, m->id);
}
static int mb_key(const char *acct, const char *id, uint8_t k[32]) { char w[24]; snprintf(w, sizeof w, "mail-%s", id); return oa_seal_key(acct, w, k); }
/* "m1:ID:BASE64(iv, sealed text, tag)"; NULL: it could not be sealed */
static char *mb_seal(const char *acct, const mb_t *m)
{
	uint8_t k[32], c[sizeof *m + 100]; char t[sizeof *m + 50]; if (mb_key(acct, m->id, k) || getrandom(c, 12, 0) != 12) return NULL;
	int n = snprintf(t, sizeof t, "%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%d", m->addr, m->name, m->user, m->pass, m->s[0].host, m->s[0].port, m->s[0].tls, m->s[0].cert, m->s[1].host, m->s[1].port, m->s[1].tls, m->s[1].cert, m->again);
	str s = {0}; daes_gcm_seal(k, c, (uint8_t *)t, (size_t)n, c + 12); sadd(&s, "m1:%s:", m->id); b64(&s, c, 12 + (size_t)n + 16); explicit_bzero(t, sizeof t); explicit_bzero(k, sizeof k); return s.b;
}
/* N lines of T taken apart into the twelve; -1: not that. T is changed */
static int mb_lines(char *t, mb_t *m, char **rest)
{
	struct { char *d; size_t n; } f[12] = { { m->addr, sizeof m->addr }, { m->name, sizeof m->name }, { m->user, sizeof m->user }, { m->pass, sizeof m->pass },
		{ m->s[0].host, sizeof m->s[0].host }, { m->s[0].port, sizeof m->s[0].port }, { m->s[0].tls, sizeof m->s[0].tls }, { m->s[0].cert, sizeof m->s[0].cert },
		{ m->s[1].host, sizeof m->s[1].host }, { m->s[1].port, sizeof m->s[1].port }, { m->s[1].tls, sizeof m->s[1].tls }, { m->s[1].cert, sizeof m->s[1].cert } };
	for (int i = 0; i < 12; i++) { if (!t) return -1; char *e = strchr(t, '\n'); if (e) *e++ = 0; if (strlen(t) >= f[i].n) return -1; strcpy(f[i].d, t); t = e; }
	*rest = t; return 0;
}
/* a line of the keyring's opened: 1; 0: it does not open here (its number is in m->id when it has one) */
static int mb_open_line(const char *acct, const char *l, mb_t *m)
{
	explicit_bzero(m, sizeof *m); size_t L = strlen(l); char id[17] = "", *rest; uint8_t c[6000], k[32]; char t[6000]; int ok = 0;
	if (L < 24 || L > 7900 || strncmp(l, "m1:", 3) || l[19] != ':') return 0;
	memcpy(id, l + 3, 16); if (!mail_id_ok(id)) return 0;
	int n = db64d(l + 20, c, sizeof c);
	if (n > 28 && !mb_key(acct, id, k) && !daes_gcm_open(k, c, c + 12, (size_t)n - 12, (uint8_t *)t)) {
		t[n - 28] = 0; ok = !memchr(t, 0, (size_t)n - 28) && !mb_lines(t, m, &rest) && rest && mb_ok(m);
		if (ok) { m->again = !strcmp(rest, "1"); mb_number(acct, m); ok = !strcmp(m->id, id); } }
	explicit_bzero(t, sizeof t); explicit_bzero(k, sizeof k); if (!ok) { explicit_bzero(m, sizeof *m); memcpy(m->id, id, 17); }
	return ok;
}
static int mb_store(const char *acct, const mb_t *m)
{
	char key[24], *l = mb_seal(acct, m), *r; if (!l) return -1;
	snprintf(key, sizeof key, "mail-%s", m->id); r = oa_portal("--keyring-store", key, l, "Mail account"); free(l); int ok = r != NULL; free(r); return ok ? 0 : -1;   /* (whose is not in the label: it is on a command line) */
}
/* 1, 0: it does not open here, -1: there is none */
static int mb_load(const char *acct, const char *id, mb_t *m)
{
	char key[24]; snprintf(key, sizeof key, "mail-%s", id); char *l = oa_portal("--keyring-lookup", key, NULL, NULL); if (!l) return -1;
	trim(l); int ok = mb_open_line(acct, l, m) && !strcmp(m->id, id); free(l); return ok;
}
static int mb_each(const char *acct, void (*f)(const mb_t *, int, void *), void *d)
{
	char *t = oa_portal("--keyring-all", "mail", NULL, NULL), seen[MB_MAX][17]; static mb_t m; int n = 0; if (!t) return -1;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l && n < MB_MAX; l = strtok_r(NULL, "\n", &sv)) {
		int ok = mb_open_line(acct, l, &m), dup = 0; if (!*m.id) continue;
		for (int i = 0; i < n; i++) if (!strcmp(seen[i], m.id)) dup = 1;
		if (dup) continue;
		memcpy(seen[n++], m.id, 17); f(&m, ok, d); }
	explicit_bzero(&m, sizeof m); free(t); return n;
}

/* ---------------------------------------------------------------- rudolf-mail */
static int mb_listen(const char *p)
{
	struct sockaddr_un u; memset(&u, 0, sizeof u); u.sun_family = AF_UNIX; snprintf(u.sun_path, sizeof u.sun_path, "%s", p); unlink(p);
	int l = socket(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0); if (l < 0 || bind(l, (struct sockaddr *)&u, sizeof u) || chmod(p, 0600) || listen(l, 8)) { if (l >= 0) close(l); return -1; }
	return l;
}
static int mb_connect(const char *p)
{
	struct sockaddr_un u; memset(&u, 0, sizeof u); u.sun_family = AF_UNIX; snprintf(u.sun_path, sizeof u.sun_path, "%s", p);
	int c = socket(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0); if (c >= 0 && connect(c, (struct sockaddr *)&u, sizeof u)) { close(c); c = -1; } return c;
}
/* started for this mail account with the listener, and confined ("R"): its process, -1: not. *sk: the way to it */
static pid_t mb_run(const mb_t *m, int l, int *sk)
{
	char b[6000], r[8], bin[300]; snprintf(bin, sizeof bin, "%s", MB_BIN); pid_t p = oa_start(bin, "rudolf-mail", "run", MB_UID, l, rr_env("RR_TEST_MAIL_LOG", ""), sk); if (p < 0) return -1;
	int n = snprintf(b, sizeof b, "C%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s", m->s[0].host, m->s[0].port, m->s[0].tls, m->s[0].cert, m->s[1].host, m->s[1].port, m->s[1].tls, m->s[1].cert, m->user, m->pass);
	int bad = n >= (int)sizeof b || rr_send(*sk, b, (size_t)n, NULL, 0) || oa_hear(*sk, r, sizeof r, 20000) != 1 || *r != 'R'; explicit_bzero(b, sizeof b);
	if (!bad) return p;
	oa_end(p, *sk, 0); *sk = -1; return -1;
}
/* request Q asked on C (closed here): NULL and rudolf-mail's answer in O, or why there is none. An answer that is not whole, or not what it says, is none */
static const char *mb_talk(int c, const char *q, size_t n, str *o)
{
	static char b[32770]; struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); time_t end = t.tv_sec + MB_WAIT; const char *why = rr_send(c, q, n, NULL, 0) ? "stopped" : NULL; int whole = 0;
	while (!why && !whole) {
		struct pollfd p = { c, POLLIN, 0 }; int k = poll(&p, 1, 1000), fd, nf; clock_gettime(CLOCK_MONOTONIC, &t); if (t.tv_sec > end) { why = "noanswer"; break; }
		if (k <= 0) continue;
		ssize_t g = rr_recv(c, b, sizeof b - 1, &fd, &nf, 0); if (g < 1) { why = "stopped"; break; }
		if (b[0] == 'Z' && g == 1) { whole = 1; break; }
		b[g] = 0; if (b[0] != 'J' || o->n + (size_t)g > MB_ALL) { why = "proto"; break; }
		for (ssize_t i = 1; i < g; i++) if ((unsigned char)b[i] < 0x20 || b[i] == 0x7f) why = "proto";
		if (!why) sadd(o, "%s", b + 1); }
	close(c); if (!why && (!o->b || o->b[o->n - 1] != '}' || (strncmp(o->b, "{\"ok\":true", 10) && strncmp(o->b, "{\"ok\":false,", 12)))) why = "proto";
	return why;
}
static int mb_says(const str *o, const char *w, const char *server) { char a[80]; snprintf(a, sizeof a, "{\"ok\":false,\"why\":\"%s\",\"server\":\"%s\"", w, server); return o->b && !strncmp(o->b, a, strlen(a)); }
/* signed in to both servers once, with a rudolf-mail of its own: NULL and the answer in O, or why there is none */
static const char *mb_try(const mb_t *m, str *o)
{
	char p[100], n[24]; snprintf(n, sizeof n, "try-%d", (int)getpid()); mb_path(p, n, "sock"); int l = mb_dir() ? -1 : mb_listen(p), sk = -1; if (l < 0) return "failed";
	pid_t k = mb_run(m, l, &sk); close(l); int c = k > 0 ? mb_connect(p) : -1; unlink(p);
	const char *why = c < 0 ? "stopped" : mb_talk(c, "check", 5, o); if (k > 0) oa_end(k, sk, 1);
	return why;
}

/* ---------------------------------------------------------------- the one that stays, and its keeper (each with the mail account's lock held) */
/* one runs: its keeper's process, its session's mark in M; 0: none */
static pid_t mb_live(const char *id, char m[100])
{
	char p[100], b[140]; mb_path(p, id, "live"); m[0] = 0; int f = open(p, O_RDWR | O_CLOEXEC | O_NOFOLLOW), k = 0; if (f < 0) return 0;
	if (flock(f, LOCK_EX | LOCK_NB)) { ssize_t n = read(f, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; if (sscanf(b, "%d %99s", &k, m) != 2 || k < 2) k = 0; }
	close(f); return k;
}
static int mb_stop(const char *id)
{
	char m[100]; pid_t k = mb_live(id, m); if (!k) return 0;
	kill(k, SIGTERM); for (int i = 0; i < 120; i++) { if (!mb_live(id, m)) return 0; usleep(50000); } return -1;
}
static void mb_keeper(const mb_t *m, const char *mark, int say)
{
	char ps[100], pl[100], b[140]; int sk = -1, ws = 0; struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = oa_term; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL); signal(SIGHUP, SIG_IGN);
	mb_path(ps, m->id, "sock"); mb_path(pl, m->id, "live"); int l = mb_listen(ps); if (l < 0) return;
	pid_t p = mb_run(m, l, &sk); close(l); if (p < 0) { unlink(ps); return; }
	int f = open(pl, O_RDWR | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600), n = snprintf(b, sizeof b, "%d %s", (int)getpid(), mark);
	if (f < 0 || flock(f, LOCK_EX | LOCK_NB) || write(f, b, (size_t)n) != n || write(say, "k", 1) != 1) { oa_end(p, sk, 0); unlink(ps); return; }
	close(say); int gone = 0;
	while (!oa_stop && oa_still(mark) && !gone) { struct pollfd q = { sk, POLLIN, 0 }; if (poll(&q, 1, 1000) > 0) gone = oa_hear(sk, b, sizeof b, 0) >= 0; }   /* (it has nothing to say after "R": a word is its end) */
	unlink(ps); for (int i = 0; gone == 1 && i < 20; i++) { if (waitpid(p, &ws, WNOHANG) == p) gone = 2; else usleep(50000); }
	if (gone < 2) oa_end(p, sk, gone ? 0 : 2);
	if (gone) rr_health("network", "a mail account's program stopped by itself (%s %d)", WIFSIGNALED(ws) ? "signal" : "status", WIFSIGNALED(ws) ? WTERMSIG(ws) : WEXITSTATUS(ws));
	unlink(pl); close(f);
}
/* one runs for this session, started when there is none: NULL, or why not */
static const char *mb_up(const char *acct, const char *mark, const char *id, int lk)
{
	char m[100]; static mb_t a; if (mb_live(id, m)) { if (!strcmp(m, mark)) return NULL; if (mb_stop(id)) return "failed"; }
	int has = mb_load(acct, id, &a), rd[2]; if (has < 0) return "notfound"; if (!has) return "unreadable"; if (a.again) { explicit_bzero(&a, sizeof a); return "password"; }
	if (pipe2(rd, O_CLOEXEC)) return "failed";
	pid_t k = fork();
	if (!k) {
		setsid(); prctl(PR_SET_DUMPABLE, 0, 0, 0, 0); int nul = open("/dev/null", O_RDWR | O_CLOEXEC); for (int i = 0; i < 3; i++) dup2(nul, i);
		close(rd[0]); close(res_fd); close(lk); if (fcntl(rd[1], F_SETFD, FD_CLOEXEC)) _exit(1);   /* (the lock is its parent's to give back) */
		mb_keeper(&a, mark, rd[1]); explicit_bzero(&a, sizeof a); _exit(0);
	}
	explicit_bzero(&a, sizeof a); close(rd[1]); char c; ssize_t g = -1; if (k > 0) do g = read(rd[0], &c, 1); while (g < 0 && errno == EINTR);
	close(rd[0]); return g == 1 ? NULL : "stopped";
}

/* ---------------------------------------------------------------- the actions */
/* standard input, at most n-1 bytes: its length, -1: too long, or a zero in it */
static int mb_in(char *b, size_t n)
{
	size_t k = 0; ssize_t g; while (k < n && ((g = read(0, b + k, n - k)) > 0 || (g < 0 && errno == EINTR))) if (g > 0) k += (size_t)g;
	if (k == n || memchr(b, 0, k)) { explicit_bzero(b, n); return -1; }
	b[k] = 0; return (int)k;
}
static void mb_list_srv(str *s, const mb_srv *v, const char *w) { sadd(s, ",\"%s\":{\"host\":\"%s\",\"port\":%s,\"tls\":\"%s\",\"cert\":\"%s\"}", w, v->host, v->port, v->tls, v->cert); }   /* (only the letters mb_srv_ok lets by) */
static void mb_list_f(const mb_t *m, int ok, void *d)
{
	str *s = d; sadd(s, "%s{\"id\":\"%s\"", s->b[s->n - 1] == '[' ? "" : ",", m->id); if (!ok) { sadd(s, ",\"state\":\"unreadable\"}"); return; }
	sadd(s, ",\"address\":"); sjson(s, m->addr); sadd(s, ",\"name\":"); sjson(s, m->name); sadd(s, ",\"user\":"); sjson(s, m->user);
	for (int i = 0; i < 2; i++) mb_list_srv(s, &m->s[i], MB_SRV[i]);
	sadd(s, ",\"state\":\"%s\"}", m->again ? "again" : "ok");
}
static int mb_list(const char *acct)
{
	str s = {0}; sadd(&s, "{\"ok\":true,\"who\":\"account\",\"offer\":true,\"accounts\":["); if (mb_each(acct, mb_list_f, &s) < 0) { free(s.b); return oa_no("keyring"); }
	sadd(&s, "]}"); mb_out(s.b, s.n); free(s.b); return 0;
}
typedef struct { const char *id; int n; } mb_cnt;
static void mb_count_f(const mb_t *m, int ok, void *d) { (void)ok; mb_cnt *c = d; if (strcmp(m->id, c->id)) c->n++; }
/* tried, and kept when it works (or when what fails is not what was asked about: part): the answer said */
static int mb_keep(const char *acct, const char *mark, mb_t *m, const char *did, const char *part)
{
	str o = {0}; const char *why = mb_try(m, &o); if (why) { free(o.b); return oa_no(why); }
	int ok = !strncmp(o.b, "{\"ok\":true", 10), keep = ok;
	/* (a certificate accepted for IMAP when SMTP has one to be asked about too: the first is kept, or the two would be asked about for ever. What says so is that
	   rudolf-mail came past this server's certificate: it speaks of the other server, or of the password) */
	if (!ok && part) keep = mb_says(&o, "password", part) || (!strcmp(part, "imap") && (mb_says(&o, "certificate", "smtp") || mb_says(&o, "password", "smtp")));
	if (keep) {
		if (ok) m->again = 0;
		if (!oa_still(mark)) { free(o.b); return oa_no("nobody"); }
		if (mb_stop(m->id) || mb_store(acct, m)) { free(o.b); return oa_no("keyring"); }
		rr_health("account", "a mail account %s", did); mb_event(m->id); }   /* (never whose) */
	if (ok) { char a[60]; snprintf(a, sizeof a, "{\"ok\":true,\"id\":\"%s\"}", m->id); mb_out(a, strlen(a)); } else mb_out(o.b, o.n);
	free(o.b); return 0;
}
static int mb_add(const char *acct, const char *mark)
{
	static mb_t m; char b[4100], *rest; int bad = mb_in(b, sizeof b) < 0 || mb_lines(b, &m, &rest) || (rest && *rest); explicit_bzero(b, sizeof b);
	for (int i = 0; !bad && i < 2; i++) for (char *c = m.s[i].host; *c; c++) *c = (char)tolower((unsigned char)*c);
	if (!bad && !*m.user) snprintf(m.user, sizeof m.user, "%s", m.addr);
	if (bad || !mb_ok(&m)) { explicit_bzero(&m, sizeof m); return oa_no("badadd"); }
	mb_number(acct, &m); mb_cnt c = { m.id, 0 }; int lk = mb_lock(m.id), r; if (lk < 0) r = oa_no("failed"); else if (mb_each(acct, mb_count_f, &c) < 0) r = oa_no("keyring"); else if (c.n >= MB_MAX) r = oa_no("full"); else r = mb_keep(acct, mark, &m, "was added", NULL);
	explicit_bzero(&m, sizeof m); return r;
}
/* mail-trust (SERVER and CERT) and mail-password (neither) */
static int mb_change(const char *acct, const char *mark, const char *id, const char *server, const char *cert)
{
	static mb_t m; char b[1100] = ""; int n = server ? 0 : mb_in(b, sizeof b), lk = mb_lock(id), has = lk < 0 ? -1 : mb_load(acct, id, &m), r;
	if (has < 1) r = oa_no(has ? "notfound" : "unreadable");
	else if (n < 0 || (n && !mail_text_ok(b, 1023))) r = oa_no("badadd");
	else {
		if (n) snprintf(m.pass, sizeof m.pass, "%s", b);
		if (server) snprintf(m.s[!strcmp(server, "smtp")].cert, 65, "%s", cert);
		r = mb_keep(acct, mark, &m, server ? "had a certificate accepted for one of its servers" : "was given its password again", server); }
	explicit_bzero(b, sizeof b); explicit_bzero(&m, sizeof m); return r;
}
static int mb_remove(const char *id)
{
	char key[24], *r; int lk = mb_lock(id); if (lk < 0 || mb_stop(id)) return oa_no("failed");
	snprintf(key, sizeof key, "mail-%s", id); char *h = oa_portal("--keyring-lookup", key, NULL, NULL); if (!h) return oa_no("notfound");
	explicit_bzero(h, strlen(h)); free(h); if (!(r = oa_portal("--keyring-clear", key, NULL, NULL))) return oa_no("keyring");
	free(r); rr_health("account", "a mail account was removed"); mb_event(id); oa_out("{\"ok\":true}"); return 0;
}
static int mb_ask(const char *acct, const char *mark, const char *id)
{
	static char q[32769]; char p[100], m[100]; int n = mb_in(q, sizeof q), i = 0; size_t w = strcspn(q, "\n");
	while (n > 0 && MB_ASKS[i] && (strlen(MB_ASKS[i]) != w || strncmp(q, MB_ASKS[i], w))) i++;
	if (n < 1 || !MB_ASKS[i]) return refuse("a request of a mail account that is not one");
	mb_path(p, id, "sock"); str o = {0}; int c = -1, lk = mb_lock(id); if (lk < 0) return oa_no("failed");
	const char *why = mb_up(acct, mark, id, lk); pid_t k = why ? 0 : mb_live(id, m);
	if (!why && (c = mb_connect(p)) < 0) { why = mb_stop(id) ? "failed" : mb_up(acct, mark, id, lk); k = why ? 0 : mb_live(id, m); if (!why && (c = mb_connect(p)) < 0) why = "stopped"; }   /* (it had just ended by itself) */
	close(lk); if (!why) why = mb_talk(c, q, (size_t)n, &o);
	explicit_bzero(q, sizeof q); if (why) { free(o.b); return oa_no(why); }
	if (mb_says(&o, "password", "imap") && (lk = mb_lock(id)) >= 0) {   /* (unless it was changed meanwhile) */
		static mb_t a; if (mb_live(id, m) == k && mb_load(acct, id, &a) == 1 && !a.again) { mb_stop(id); a.again = 1; mb_store(acct, &a); mb_event(id); rr_health("account", "a mail server asks for the password again"); }
		explicit_bzero(&a, sizeof a); close(lk); }
	mb_out(o.b, o.n); free(o.b); return 0;
}
static int mb_main(int argc, char **argv)
{
	struct rlimit z = { 0, 0 }; setrlimit(RLIMIT_CORE, &z); prctl(PR_SET_DUMPABLE, 0, 0, 0, 0); const char *op = argv[1] + 5; static char acct[80], mark[100];
	int one = argc >= 3; if (one && !mail_id_ok(argv[2])) return refuse("a mail account's number that is not one");
	if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return oa_no("nobody");
	if (!mail_offers()) return oa_no("unused");
	if (!strcmp(op, "list") && argc == 2) return mb_list(acct);
	if (!strcmp(op, "add") && argc == 2) return mb_add(acct, mark);
	if (!strcmp(op, "trust") && argc == 5 && (!strcmp(argv[3], "imap") || !strcmp(argv[3], "smtp")) && mail_hex_ok(argv[4], 64, 64)) return mb_change(acct, mark, argv[2], argv[3], argv[4]);
	if (!strcmp(op, "password") && argc == 3) return mb_change(acct, mark, argv[2], NULL, NULL);
	if (!strcmp(op, "remove") && argc == 3) return mb_remove(argv[2]);
	if (!strcmp(op, "ask") && argc == 3) return mb_ask(acct, mark, argv[2]);
	return refuse("an unknown mail action");
}
