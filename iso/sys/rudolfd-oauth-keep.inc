/* (included by rudolf-accounts.c, after rudolfd.c; not part of rudolfd: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, "The
 * shared sign-in: the design"): the keeper of the sign-ins to Google, Microsoft and Dropbox. Root's; rudolfd asks it (rudolfd-oauth.inc)
 * and never sees a token, a client's secret or a service's answer.
 *
 *   accounts oauth-list                 the account's sign-ins and which services have an ID: {"ok":true,"services":[...],"signins":[...]}
 *   accounts oauth-open SERVICE USE [LANG]  a sign-in begun: {"ok":true,"open":ADDRESS,"wait":W}; only for a USE something here has (oauth_offers)
 *   accounts oauth-say keep|cancel W    the person's answer to the sign-in under way, which its keeper carries out
 *   accounts oauth-remove ID            given back to the service, then forgotten: {"ok":true,"back":"given"|"other"|"noaddress"|"unreached"}
 *   accounts oauth-own SERVICE          "Use my own ID": the ID (and secret) a person registered with SERVICE themselves, a line each on standard
 *                                       input, kept for this account; nothing there: forgotten. {"ok":true,"own":BOOL,"used":N}, N: how many
 *                                       sign-ins kept here were made with an ID of the person's that is not the one kept now (they go on working)
 *   accounts oauth-give ID USE          an access token for a program, over descriptor 3 (below); never for rudolfd
 * or "!WHY". Whose sign-in it is, is found here (who is signed in now), never taken from rudolfd.
 *
 * oauth-open opens the listener (127.0.0.1:905: root's alone, being below 1024), starts rudolf-oauth as oauth (961) with it, and stays as
 * the sign-in's keeper: it writes RUN/oauth/now (root's 0600, no secret in it) for rudolfd, takes the person's answer on RUN/oauth/say
 * (root's 0700 folder), and ends with the sign-in: kept, said no to, 10 minutes, or the account signed out. One at a time (RUN/oauth/.live, locked).
 *
 * What is kept: one entry of the account's keyring for each sign-in (rudolf-portal as its user, key oauth-ID), sealed: AES-256-GCM with a
 * key made from /persist/etc/rudolf/oauth.key (root's 0600, made once; a live start: RUN), the account and ID. A program of the account may
 * read the keyring, and gets nothing it can use; moved to another account or another ID the entry does not open.
 *
 * An own ID is an entry beside them (oauth-own-SERVICE), sealed the same way: its secret is not to be read there, and no program of the
 * account can put an ID of its choice in its place. It comes before Rudolf OS's own; one that does not open here (another computer's) is
 * said, never passed over: no sign-in is begun with another ID than the person thinks.
 *
 * oauth-give: what root starts for a program that needs a token (Part 14's rclone, Part 12's rudolf-mail) runs it with descriptor 3 one end
 * of a socket pair and gives the program the other. rudolf-rootd closes everything above 2, so no request of rudolfd's can have one. The
 * program says "T" (a token) or "N" (the service refused the last one: a newer), and hears "A" SECONDS \n TOKEN or "E" WHY. USE has to be the
 * sign-in's own. It ends with the program, or with the account's session. The renewal token never leaves this program and rudolf-oauth. */
#include <sys/un.h>
#include <sys/resource.h>
#define OA_DIR RUN "/oauth"
#define OA_PORT 905
#define OA_LIMIT 600           /* seconds a sign-in may take */
#define OA_MAX 32
#define OA_TOK 8193
#define OA_UID 961             /* (oauth: etc/passwd, iso/systools/addoauth.sh) */
#define OA_BIN rr_env("RR_TEST_OAUTH", "/usr/lib/rudolf/rudolf-oauth")
#define OA_CLIENTS rr_env("RR_TEST_OAUTH_CLIENTS", "/usr/share/rudolf/oauth-clients")
#define OA_KEY "/persist/etc/rudolf/oauth.key"
typedef struct { char id[17], service[12], use[8], client[220], secret[220], sub[260], name[260], refresh[OA_TOK]; int own, again; } oa_t;
static const char *const OA_SVC[] = { "google", "microsoft", "dropbox", NULL };
static int oa_fd3;   /* (descriptor 3 was given at the start: looked at before anything is opened) */

static void oa_out(const char *s) { if (write(res_fd, s, strlen(s)) < 0 || write(res_fd, "\n", 1) < 0) {} }
static int oa_no(const char *why) { char b[40]; snprintf(b, sizeof b, "!%s", why); oa_out(b); return 0; }
static int oa_svc_ok(const char *s) { for (int i = 0; s && OA_SVC[i]; i++) if (!strcmp(s, OA_SVC[i])) return 1; return 0; }
static int oa_use_ok(const char *svc, const char *u) { return u && (!strcmp(u, "files") || (!strcmp(u, "mail") && strcmp(svc, "dropbox"))); }
static int oa_id_ok(const char *s) { return s && strlen(s) == 16 && strspn(s, "0123456789abcdef") == 16; }
static int oa_w_ok(const char *s) { return s && strlen(s) == 32 && strspn(s, "0123456789abcdef") == 32; }
static int oa_same(const char *a, const char *b, size_t n) { unsigned char d = 0; for (size_t i = 0; i < n; i++) d |= (unsigned char)(a[i] ^ b[i]); return !d; }
static int oa_print(const char *s, size_t max) { size_t n = strlen(s); if (!n || n > max) return 0; for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c <= 0x20 || *c >= 0x7f) return 0; return 1; }
static void oa_wipe(oa_t *o) { explicit_bzero(o, sizeof *o); }
static void oa_event(const char *a) { char l[60]; int k = snprintf(l, sizeof l, "oauth {\"a\":\"%s\"}\n", a), f = open(RUN "/events", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, l, (size_t)k) < 0) {} close(f); } }
static int oa_dir(void) { struct stat st; mkdir(OA_DIR, 0700); return lstat(OA_DIR, &st) || !S_ISDIR(st.st_mode) || st.st_uid || (st.st_mode & 077) ? -1 : 0; }

/* the account signed in now, with a Linux user and a session of its own (so a keyring): its id, and this session's mark. 0: none */
static int oa_who(char *acct, size_t an, char *mark, size_t mn)
{
	int kind; char au[32], ae[160]; if (!cloud_who(acct, an, &kind) || kind != 1 || !phone_sess(mark, mn)) return 0;
	au_app_user(au, sizeof au, ae, sizeof ae); return strcmp(au, "rudolf") != 0;
}
static int oa_still(const char *mark) { char m[100]; return phone_sess(m, sizeof m) && !strcmp(m, mark); }

/* ---------------------------------------------------------------- the keyring's entries */
/* root's key, made the first time: whole or not at all, by whichever process is first */
static int oa_key(uint8_t k[32])
{
	const char *p = access(RUN "/persistent", F_OK) ? RUN "/oauth.key" : OA_KEY; char t[80]; struct stat st;
	for (int i = 0; i < 2; i++) {
		int f = open(p, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
		if (f >= 0) { int ok = !fstat(f, &st) && S_ISREG(st.st_mode) && !st.st_uid && !(st.st_mode & 077) && st.st_size == 32 && read(f, k, 32) == 32; close(f); return ok ? 0 : -1; }
		if (errno != ENOENT) return -1;
		if (p != (const char *)RUN "/oauth.key") { mkdir("/persist/etc", 0755); mkdir("/persist/etc/rudolf", 0755); }
		snprintf(t, sizeof t, "%s.%d", p, (int)getpid()); if (getrandom(k, 32, 0) != 32) return -1;
		f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); if (f < 0) return -1;
		int ok = write(f, k, 32) == 32 && !fsync(f); close(f); if (ok && link(t, p) && errno != EEXIST) ok = 0;
		unlink(t); explicit_bzero(k, 32); if (!ok) return -1;
	}
	return -1;
}
static int oa_seal_key(const char *acct, const char *id, uint8_t k[32])
{
	uint8_t r[32]; if (oa_key(r)) return -1;
	char info[120]; snprintf(info, sizeof info, "%s\n%s", acct, id); dhkdf256(r, 32, "rudolf-os oauth v1", info, k); explicit_bzero(r, sizeof r); return 0;
}
/* the number of a sign-in: from the account, the service, the use, the app's ID and the service's own number for the person */
static void oa_number(const char *acct, oa_t *o)
{
	const char *p[] = { acct, o->service, o->use, o->client, o->sub }; dsha256 s; uint8_t h[32]; dsha256_init(&s);
	for (int i = 0; i < 5; i++) dsha256_add(&s, p[i], strlen(p[i]) + 1);
	dsha256_end(&s, h); dhex(h, 8, o->id);
}
/* "o1:ID:BASE64(iv, sealed text, tag)"; NULL: it could not be sealed */
static char *oa_seal(const char *acct, const oa_t *o)
{
	uint8_t k[32], iv[12]; if (oa_seal_key(acct, o->id, k) || getrandom(iv, sizeof iv, 0) != (ssize_t)sizeof iv) return NULL;
	char *t = malloc(sizeof *o + 100); uint8_t *c = malloc(sizeof *o + 200); str s = {0}; if (!t || !c) { free(t); free(c); return NULL; }
	int n = snprintf(t, sizeof *o + 100, "%s\n%s\n%s\n%s\n%s\n%s\n%d\n%d\n%s", o->service, o->use, o->client, o->secret, o->sub, o->name, o->own, o->again, o->refresh);
	memcpy(c, iv, 12); daes_gcm_seal(k, iv, (uint8_t *)t, (size_t)n, c + 12); sadd(&s, "o1:%s:", o->id); b64(&s, c, 12 + (size_t)n + 16);
	explicit_bzero(t, (size_t)n); explicit_bzero(k, sizeof k); free(t); free(c); return s.b;
}
/* a line of the keyring's opened: 1; 0: it does not open here (its number is in o->id when it has one) */
static int oa_open_line(const char *acct, const char *l, oa_t *o)
{
	oa_wipe(o); size_t L = strlen(l); if (L < 24 || L > 16000 || strncmp(l, "o1:", 3) || l[19] != ':') return 0;
	memcpy(o->id, l + 3, 16); if (!oa_id_ok(o->id)) { o->id[0] = 0; return 0; }
	uint8_t *c = malloc(L), k[32]; char *t = malloc(L); int ok = 0, n = c && t ? db64d(l + 20, c, L) : -1;
	if (n > 28 && !oa_seal_key(acct, o->id, k) && !daes_gcm_open(k, c, c + 12, (size_t)n - 12, (uint8_t *)t)) {
		t[n - 28] = 0; char *f[9], *x = t; int i = 0; for (; i < 9; i++) { f[i] = x; if (i < 8 && !(x = strchr(x, '\n'))) break; if (i < 8) *x++ = 0; }
		if (i == 9 && strlen(t) + 1 <= (size_t)n && oa_svc_ok(f[0]) && oa_use_ok(f[0], f[1]) && strlen(f[2]) < sizeof o->client && strlen(f[3]) < sizeof o->secret && strlen(f[4]) < sizeof o->sub && strlen(f[5]) < sizeof o->name && strlen(f[8]) < sizeof o->refresh) {
			char was[17]; memcpy(was, o->id, 17);
			strcpy(o->service, f[0]); strcpy(o->use, f[1]); strcpy(o->client, f[2]); strcpy(o->secret, f[3]); strcpy(o->sub, f[4]); strcpy(o->name, f[5]); o->own = *f[6] == '1'; o->again = *f[7] == '1'; strcpy(o->refresh, f[8]);
			oa_number(acct, o); ok = !strcmp(was, o->id); if (!ok) { oa_wipe(o); memcpy(o->id, was, 17); }
		}
	}
	explicit_bzero(k, sizeof k); if (t) explicit_bzero(t, L); free(t); free(c); return ok;
}
/* rudolf-portal as the account's user, in its session: OP (--keyring-store, -lookup, -clear, -all) on KEY; what it said (NULL: it failed) */
static char *oa_portal(const char *op, const char *key, const char *in, const char *label)
{
	char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae); if (!strcmp(au, "rudolf")) return NULL;
	char cmd[300]; snprintf(cmd, sizeof cmd, "set -a; . \"$0\"; set +a; exec " AU_PORTAL " %s %s \"$1\"", op, key);   /* (op: one of ours; key: oauth, or oauth- and hexadecimal digits) */
	const char *a[] = { "/bin/su", "-s", "/bin/sh", au, "-c", cmd, ae, label ? label : "", NULL }; int st;
	str s = {0}; if (in) sadd(&s, "%s\n", in);
	char *o = dev_run(a, s.b, s.n, 20, 0, &st, NULL, 0); free(s.b); if (st && o) { free(o); o = NULL; }
	return o;
}
static int oa_store(const char *acct, const oa_t *o)
{
	char *l = oa_seal(acct, o), key[24], label[80]; if (!l) return -1;
	snprintf(key, sizeof key, "oauth-%s", o->id); snprintf(label, sizeof label, "Sign-in to %s (%s)", !strcmp(o->service, "google") ? "Google" : !strcmp(o->service, "microsoft") ? "Microsoft" : "Dropbox", o->use);   /* (no name in it: the label is on a command line) */
	char *r = oa_portal("--keyring-store", key, l, label); free(l); int ok = r != NULL; free(r); return ok ? 0 : -1;
}
static int oa_load(const char *acct, const char *id, oa_t *o)
{
	char key[24]; snprintf(key, sizeof key, "oauth-%s", id); char *l = oa_portal("--keyring-lookup", key, NULL, NULL); if (!l) return -1;
	trim(l); int ok = oa_open_line(acct, l, o) && !strcmp(o->id, id); free(l); return ok ? 1 : 0;
}
/* each of the account's entries: f(o, whether it opens, d) */
static int oa_each(const char *acct, void (*f)(const oa_t *, int, void *), void *d)
{
	char *t = oa_portal("--keyring-all", "oauth", NULL, NULL); if (!t) return -1;
	static oa_t o; int n = 0; char seen[OA_MAX][17];
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l && n < OA_MAX; l = strtok_r(NULL, "\n", &sv)) {
		int ok = oa_open_line(acct, l, &o), dup = 0; if (!*o.id) continue;
		for (int i = 0; i < n; i++) if (!strcmp(seen[i], o.id)) dup = 1;
		if (dup) continue;
		memcpy(seen[n++], o.id, 17); f(&o, ok, d); }
	oa_wipe(&o); free(t); return n;
}

/* ---------------------------------------------------------------- the IDs: the person's own, else Rudolf OS's */
/* Rudolf OS's: "SERVICE ID [SECRET]" a line, # a comment; empty until the owner registers (the release's build writes it: systools/oauthids.py) */
static int oa_ours(const char *svc, char *id, size_t in, char *sec, size_t sn)
{
	char *t = slurp(OA_CLIENTS, NULL); int ok = 0; id[0] = sec[0] = 0; if (!t) return 0;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l && !ok; l = strtok_r(NULL, "\n", &sv)) {
		char a[20], b[220], c[220] = ""; if (*l == '#' || sscanf(l, "%19s %219s %219s", a, b, c) < 2 || strcmp(a, svc)) continue;
		if (strlen(b) < 8 || strspn(b, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-") != strlen(b) || (*c && !oa_print(c, 200))) continue;
		snprintf(id, in, "%s", b); snprintf(sec, sn, "%s", c); ok = 1; }
	explicit_bzero(t, strlen(t)); free(t); return ok;
}
/* what a service's ID looks like, and whether it has a secret to go with it: NULL, or what is wrong. (A secret typed where the ID belongs, a
   project's name, an address: found here, not at a sign-in that fails.) Google's form makes a secret for a desktop app and its token address wants
   it; Microsoft's and Dropbox's is never sent, so it is never taken */
static const char *oa_shape(const char *svc, const char *id, const char *sec)
{
	size_t n = strlen(id), k = sizeof ".apps.googleusercontent.com" - 1; int ok;
	if (!strcmp(svc, "google")) ok = n > k + 6 && n <= 200 && !strcmp(id + n - k, ".apps.googleusercontent.com") && strspn(id, "abcdefghijklmnopqrstuvwxyz0123456789-") == n - k;
	else if (!strcmp(svc, "microsoft")) { ok = n == 36; for (size_t i = 0; ok && i < n; i++) ok = i == 8 || i == 13 || i == 18 || i == 23 ? id[i] == '-' : id[i] && strchr("0123456789abcdefABCDEF", id[i]) != NULL; }
	else ok = n >= 8 && n <= 40 && strspn(id, "abcdefghijklmnopqrstuvwxyz0123456789") == n;
	if (!ok) return "badid";
	if (strcmp(svc, "google")) return *sec ? "nosecret" : NULL;
	return oa_print(sec, 200) && strlen(sec) >= 8 ? NULL : "badsecret";
}
/* the person's: has: 0 none, 1 there, -1 there but it does not open here */
typedef struct { int has; char id[220], secret[220]; } oa_own_t;
static void oa_own_wipe(oa_own_t w[3]) { explicit_bzero(w, 3 * sizeof *w); }
static int oa_svc_at(const char *svc) { for (int i = 0; OA_SVC[i]; i++) if (!strcmp(svc, OA_SVC[i])) return i; return -1; }
/* "w1:SERVICE:BASE64(iv, sealed "ID\nSECRET", tag)", the key made for the account and "own-SERVICE" */
static char *oa_own_seal(const char *acct, const char *svc, const char *id, const char *sec)
{
	uint8_t k[32], iv[12], c[500]; char t[460], w[20]; snprintf(w, sizeof w, "own-%s", svc); if (oa_seal_key(acct, w, k) || getrandom(iv, sizeof iv, 0) != (ssize_t)sizeof iv) return NULL;
	int n = snprintf(t, sizeof t, "%s\n%s", id, sec); str s = {0}; memcpy(c, iv, 12); daes_gcm_seal(k, iv, (uint8_t *)t, (size_t)n, c + 12); sadd(&s, "w1:%s:", svc); b64(&s, c, 12 + (size_t)n + 16);
	explicit_bzero(t, sizeof t); explicit_bzero(k, sizeof k); return s.b;
}
static void oa_own_line(const char *acct, const char *l, oa_own_t w[3])
{
	char sv[12]; const char *e = !strncmp(l, "w1:", 3) ? strchr(l + 3, ':') : NULL; if (!e || e - l - 3 >= (long)sizeof sv || strlen(l) > 800) return;
	snprintf(sv, sizeof sv, "%.*s", (int)(e - l - 3), l + 3); int at = oa_svc_at(sv); if (at < 0 || w[at].has == 1) return;
	uint8_t c[620], k[32]; char t[620], nm[20]; int n = db64d(e + 1, c, sizeof c); w[at].has = -1; snprintf(nm, sizeof nm, "own-%s", sv);
	if (n > 28 && !oa_seal_key(acct, nm, k) && !daes_gcm_open(k, c, c + 12, (size_t)n - 12, (uint8_t *)t)) {
		t[n - 28] = 0; char *s = strchr(t, '\n'); if (s) *s++ = 0;
		if (s && !oa_shape(sv, t, s)) { snprintf(w[at].id, sizeof w[at].id, "%s", t); snprintf(w[at].secret, sizeof w[at].secret, "%s", s); w[at].has = 1; } }
	explicit_bzero(t, sizeof t); explicit_bzero(k, sizeof k);
}
/* the account's own IDs, all three; -1: its keyring did not answer (then no ID is taken for the right one) */
static int oa_owns(const char *acct, oa_own_t w[3])
{
	memset(w, 0, 3 * sizeof *w); char *t = oa_portal("--keyring-all", "oauth", NULL, NULL); if (!t) return -1;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) oa_own_line(acct, l, w);
	free(t); return 0;
}
/* the ID a sign-in to SVC begins with: NULL, or why there is none. *own: it is the person's */
static const char *oa_client(const char *acct, const char *svc, char *id, size_t in, char *sec, size_t sn, int *own)
{
	static oa_own_t w[3]; int at = oa_svc_at(svc); id[0] = sec[0] = 0; *own = 0; if (at < 0 || oa_owns(acct, w)) return "keyring";
	int has = w[at].has; if (has == 1) { snprintf(id, in, "%s", w[at].id); snprintf(sec, sn, "%s", w[at].secret); *own = 1; }
	oa_own_wipe(w); return has == 1 ? NULL : has ? "ownlost" : oa_ours(svc, id, in, sec, sn) ? NULL : "noid";
}
/* a kept sign-in's secret as it is now: one made anew at Google (the person's typed again, or Rudolf OS's in a newer release) goes on with the
   sign-ins there are. The same ID only */
static void oa_secret_now(const char *acct, oa_t *o)
{
	static oa_own_t w[3]; char id[220], sec[220]; if (strcmp(o->service, "google")) return;
	if (o->own) { if (!oa_owns(acct, w) && w[0].has == 1 && !strcmp(w[0].id, o->client)) snprintf(o->secret, sizeof o->secret, "%s", w[0].secret); oa_own_wipe(w); }
	else { if (oa_ours("google", id, sizeof id, sec, sizeof sec) && !strcmp(id, o->client)) snprintf(o->secret, sizeof o->secret, "%s", sec); explicit_bzero(sec, sizeof sec); }
}

/* ---------------------------------------------------------------- rudolf-oauth */
/* BIN (its name NAME) started for MODE as UID alone, with nothing of this program's but descriptor 3, the listener (or none), and 4, the way to talk to it
   (*sk: this end); LOG: its errors, for the host tests. Its process, -1: not started. (rudolf-mail is started by it too: rudolfd-mail-keep.inc) */
static pid_t oa_start(const char *bin, const char *name, const char *mode, uid_t uid, int lfd, const char *log, int *sk)
{
	int sv[2]; if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv)) return -1;
	pid_t p = fork(); if (p < 0) { close(sv[0]); close(sv[1]); return -1; }
	if (!p) {
		int nul = open("/dev/null", O_RDWR); if (nul < 0) _exit(1);
		int a = fcntl(sv[1], F_DUPFD, 20), b = lfd >= 0 ? fcntl(lfd, F_DUPFD, 20) : -1; if (a < 0 || (lfd >= 0 && b < 0)) _exit(1);
		for (int i = 0; i < 3; i++) if (dup2(nul, i) < 0) _exit(1);
		if (b >= 0) { if (dup2(b, 3) != 3) _exit(1); } else close(3);
		if (dup2(a, 4) != 4) _exit(1);
		for (int f = 5; f < 1024; f++) close(f);
#ifdef RR_TEST
		if (*log) { int lg = open(log, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644); if (lg >= 0) { dup2(lg, 2); close(lg); } }
#else
		(void)log;
#endif
		if (setgroups(0, NULL) || setresgid(uid, uid, uid) || setresuid(uid, uid, uid) || getuid() != uid || !setuid(0) || !seteuid(0)) _exit(1);
		if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || chdir("/")) _exit(1);
		for (int s = 1; s < 32; s++) if (s != SIGKILL && s != SIGSTOP) signal(s, SIG_DFL);
		char *av[] = { (char *)name, (char *)mode, NULL }, *ev[] = { NULL }; execve(bin, av, ev); _exit(127);
	}
	close(sv[1]); *sk = sv[0]; return p;
}
/* rudolf-oauth started for MODE and told what it is for */
static pid_t oa_run(const char *mode, int lfd, const char *svc, const char *use, const char *client, const char *secret, const char *x, const char *lang, int *sk)
{
	char bin[300]; snprintf(bin, sizeof bin, "%s", OA_BIN); pid_t p = oa_start(bin, "rudolf-oauth", mode, OA_UID, lfd, rr_env("RR_TEST_OAUTH_LOG", ""), sk); if (p < 0) return -1;
	static char m[OA_TOK + 600]; int n = snprintf(m, sizeof m, "C%s\n%s\n%s\n%s\n%s\n%s", svc, use, client, secret, x, lang);
	int bad = n >= (int)sizeof m || rr_send(*sk, m, (size_t)n, NULL, 0); explicit_bzero(m, sizeof m);
	if (bad) { close(*sk); kill(p, SIGKILL); while (waitpid(p, NULL, 0) < 0 && errno == EINTR) {} return -1; }
	return p;
}
/* its next message within ms: the length, 0: it is gone, -1: nothing yet, or not a message of the kind there is */
static ssize_t oa_hear(int sk, char *b, size_t n, int ms)
{
	struct pollfd p = { sk, POLLIN, 0 }; int k = poll(&p, 1, ms); if (k <= 0) return -1;
	int fd, nf; ssize_t r = rr_recv(sk, b, n - 1, &fd, &nf, 0); if (r <= 0) return r < 0 && errno == EINTR ? -1 : 0;
	b[r] = 0; return memchr(b, 0, (size_t)r) ? 0 : r;
}
/* ended: at once when it ends by itself, else after secs */
static void oa_end(pid_t p, int sk, int secs)
{
	if (sk >= 0) shutdown(sk, SHUT_WR);
	for (int i = 0; i < secs * 20; i++) { pid_t w = waitpid(p, NULL, WNOHANG); if (w == p || (w < 0 && errno == ECHILD)) { if (sk >= 0) close(sk); return; } usleep(50000); }
	kill(p, SIGKILL); while (waitpid(p, NULL, 0) < 0 && errno == EINTR) {} if (sk >= 0) close(sk);
}
/* its word for why ("E" WHY): letters only, else "proto" */
static void oa_why(const char *b, char w[24]) { size_t n = strlen(b); if (n < 3 || n > 20 || strspn(b + 1, "abcdefghijklmnopqrstuvwxyz") != n - 1) snprintf(w, 24, "proto"); else snprintf(w, 24, "%s", b + 1); }

/* a sign-in of the same person with the same ID is kept here (Google ends them all when one is given back: then it is only forgotten) */
typedef struct { const char *service, *client, *sub, *not; int hit; } oa_find;
static void oa_find_f(const oa_t *o, int ok, void *d) { oa_find *q = d; if (ok && !strcmp(o->service, q->service) && !strcmp(o->client, q->client) && (!q->sub || !strcmp(o->sub, q->sub)) && (!q->not || strcmp(o->id, q->not))) q->hit = 1; }
static int oa_other(const char *acct, const char *svc, const char *client, const char *sub, const char *not)
{
	if (strcmp(svc, "google")) return 0;
	oa_find q = { svc, client, sub, not, 0 }; return oa_each(acct, oa_find_f, &q) < 0 ? 1 : q.hit;   /* (not known: taken as there) */
}

/* ---------------------------------------------------------------- a sign-in and its keeper */
typedef struct { char w[33], mark[100], acct[80], service[12], use[8], client[220], secret[220], state[12], why[24], name[260], sub[260]; int own; } oa_now;
static void oa_write_now(const oa_now *s, int tell)
{
	str j = {0}; sadd(&j, "{\"wait\":\"%s\",\"sess\":\"%s\",\"service\":\"%s\",\"use\":\"%s\",\"state\":\"%s\"", s->w, s->mark, s->service, s->use, s->state);
	if (*s->why) sadd(&j, ",\"why\":\"%s\"", s->why);
	if (*s->name) { sadd(&j, ",\"name\":"); sjson(&j, s->name); }
	sadd(&j, "}\n"); int f = open(OA_DIR "/.new", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600);
	if (f >= 0) { int ok = write(f, j.b, j.n) == (ssize_t)j.n; close(f); if (ok) rename(OA_DIR "/.new", OA_DIR "/now"); }
	free(j.b); if (tell) oa_event(s->state);
}
static volatile sig_atomic_t oa_stop;
static void oa_term(int s) { (void)s; oa_stop = 1; }
/* the person said yes: the renewal token taken from rudolf-oauth, sealed and kept. 0, or why not */
static const char *oa_take(oa_now *s, int sk)
{
	static char b[OA_TOK + 8]; static oa_t o; oa_wipe(&o); if (rr_send(sk, "K", 1, NULL, 0)) return "stopped";
	ssize_t n = oa_hear(sk, b, sizeof b, 10000); if (n < 2 || b[0] != 'R' || !oa_print(b + 1, OA_TOK - 1)) { explicit_bzero(b, sizeof b); return "proto"; }
	strcpy(o.service, s->service); strcpy(o.use, s->use); strcpy(o.client, s->client); strcpy(o.secret, s->secret); strcpy(o.sub, s->sub); strcpy(o.name, s->name); o.own = s->own; snprintf(o.refresh, sizeof o.refresh, "%s", b + 1);
	explicit_bzero(b, sizeof b); oa_number(s->acct, &o); int bad = !oa_still(s->mark) || oa_store(s->acct, &o); oa_wipe(&o); return bad ? "keyring" : NULL;
}
static void oa_keeper(oa_now *s, pid_t p, int sk, int say)
{
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = oa_term; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL); signal(SIGHUP, SIG_IGN);
	struct timespec t0, t; clock_gettime(CLOCK_BOOTTIME, &t0); static char b[1200]; int gone = 0, told = 0;
	while (!strcmp(s->state, "waiting") || !strcmp(s->state, "ask")) {
		struct pollfd f[2] = { { gone ? -1 : sk, POLLIN, 0 }, { say, POLLIN, 0 } }; if (poll(f, 2, 1000) < 0 && errno != EINTR) break;
		clock_gettime(CLOCK_BOOTTIME, &t);
		if (oa_stop || !oa_still(s->mark)) { strcpy(s->state, "failed"); strcpy(s->why, "signedout"); break; }
		if (t.tv_sec - t0.tv_sec > OA_LIMIT) { strcpy(s->state, "failed"); strcpy(s->why, "late"); break; }
		if (f[0].revents) {
			ssize_t n = oa_hear(sk, b, sizeof b, 0); if (n < 0) continue;
			char *nl = n > 1 && b[0] == 'N' && !strcmp(s->state, "waiting") ? strchr(b, '\n') : NULL;
			if (nl) *nl++ = 0;
			if (nl && cloud_text_ok(b + 1, 254) && oa_print(nl, 255)) { snprintf(s->name, sizeof s->name, "%.254s", b + 1); snprintf(s->sub, sizeof s->sub, "%.255s", nl); strcpy(s->state, "ask"); oa_write_now(s, 1); continue; }
			strcpy(s->state, "failed"); if (n > 1 && b[0] == 'E') oa_why(b, s->why); else { strcpy(s->why, "stopped"); gone = 1; }
			break;
		}
		if (f[1].revents) {
			int c = accept4(say, NULL, NULL, SOCK_CLOEXEC), fd, nf; if (c < 0) continue;
			struct timeval tv = { 2, 0 }; setsockopt(c, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv); ssize_t n = rr_recv(c, b, 64, &fd, &nf, 0); const char *a = "!expired"; char no[40];
			if (n == 33 && oa_same(b + 1, s->w, 32)) {
				if (b[0] == 'X') { strcpy(s->state, "cancelled"); a = "{\"ok\":true}"; }
				else if (b[0] == 'K' && strcmp(s->state, "ask")) a = "!notyet";
				else if (b[0] == 'K') {
					const char *w = oa_take(s, sk);
					if (w) { strcpy(s->state, "failed"); snprintf(s->why, sizeof s->why, "%s", w); snprintf(no, sizeof no, "!%s", w); a = no; }
					else { strcpy(s->state, "kept"); a = "{\"ok\":true}"; if (rr_send(sk, "D", 1, NULL, 0)) {} }
				}
			}
			{ int over = strcmp(s->state, "ask") && strcmp(s->state, "waiting"); if (over) { oa_write_now(s, 1); told = 1; } } if (rr_send(c, a, strlen(a), NULL, 0)) {} close(c);
		}
	}
	if (!told) oa_write_now(s, 1);
	if (strcmp(s->state, "kept") && !gone) {   /* (given back, unless that would end another sign-in of the same person here) */
		int other = strcmp(s->why, "signedout") ? oa_other(s->acct, s->service, s->client, *s->sub ? s->sub : NULL, NULL) : !strcmp(s->service, "google");
		if (rr_send(sk, other ? "X0" : "X1", 2, NULL, 0)) {}
	}
	rr_health("account", "a sign-in to %s (%s): %s%s%s", s->service, s->use, s->state, *s->why ? ", " : "", s->why);   /* (never whose) */
	oa_end(p, sk, 20);
}
static int oa_begin(const char *svc, const char *use, const char *lang)
{
	static oa_now s; if (!oa_svc_ok(svc) || !oa_use_ok(svc, use) || !oauth_lang_ok(lang)) return refuse("a sign-in to a service that is not one");
	if (!oa_who(s.acct, sizeof s.acct, s.mark, sizeof s.mark)) return oa_no("nobody");
	if (!oauth_offers(use)) return oa_no("unused");
	snprintf(s.service, sizeof s.service, "%s", svc); snprintf(s.use, sizeof s.use, "%s", use); strcpy(s.state, "waiting");
	const char *no = oa_client(s.acct, svc, s.client, sizeof s.client, s.secret, sizeof s.secret, &s.own); if (no) return oa_no(no);
	if (oa_dir()) return oa_no("failed");
	int live = open(OA_DIR "/.live", O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (live < 0) return oa_no("failed");
	for (int i = 0; flock(live, LOCK_EX | LOCK_NB); i++) { if (i > 3) return oa_no("busy"); usleep(50000); }   /* (rudolfd looks at it for a moment: oauth/wait) */
	oa_find none = { "", "", NULL, NULL, 0 }; int have = oa_each(s.acct, oa_find_f, &none); if (have < 0) return oa_no("keyring");
	if (have >= OA_MAX) return oa_no("full");
	/* the listener: SO_REUSEADDR only lets it be opened again within the minute after the last sign-in (nobody but root can have the port) */
	int l = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0), one = 1; struct sockaddr_in a; memset(&a, 0, sizeof a); a.sin_family = AF_INET; a.sin_port = htons(OA_PORT); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
	if (l < 0 || setsockopt(l, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one) || bind(l, (struct sockaddr *)&a, sizeof a) || listen(l, 8)) return oa_no("port");
	struct sockaddr_un u; memset(&u, 0, sizeof u); u.sun_family = AF_UNIX; snprintf(u.sun_path, sizeof u.sun_path, OA_DIR "/say"); unlink(u.sun_path);
	int say = socket(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0); if (say < 0 || bind(say, (struct sockaddr *)&u, sizeof u) || chmod(u.sun_path, 0600) || listen(say, 4)) return oa_no("failed");
	uint8_t r[32]; char n[33]; if (getrandom(r, sizeof r, 0) != (ssize_t)sizeof r) return oa_no("failed");
	dhex(r, 16, n); dhex(r + 16, 16, s.w);
	int rd[2]; if (pipe2(rd, O_CLOEXEC)) return oa_no("failed");
	pid_t k = fork(); if (k < 0) return oa_no("failed");
	if (k) {
		close(rd[1]); char c; ssize_t g; do g = read(rd[0], &c, 1); while (g < 0 && errno == EINTR);
		if (g != 1) return oa_no("failed");
		str o = {0}; sadd(&o, "{\"ok\":true,\"open\":\"http://%s:%d/begin/%s\",\"wait\":\"%s\"}", strcmp(svc, "google") ? "localhost" : "127.0.0.1", OA_PORT, n, s.w); oa_out(o.b); free(o.b); return 0;
	}
	setsid(); prctl(PR_SET_DUMPABLE, 0, 0, 0, 0); int nul = open("/dev/null", O_RDWR | O_CLOEXEC); for (int i = 0; i < 3; i++) dup2(nul, i);
	close(rd[0]); close(res_fd); int sk = -1; pid_t p = oa_run("signin", l, s.service, s.use, s.client, s.secret, n, lang, &sk); close(l); explicit_bzero(n, sizeof n);
	if (p < 0) _exit(1);
	oa_write_now(&s, 0); if (write(rd[1], "k", 1) < 0) {} close(rd[1]);
	oa_keeper(&s, p, sk, say); unlink(u.sun_path); explicit_bzero(&s, sizeof s); _exit(0);
}
static int oa_say(const char *what, const char *w)
{
	if (!oa_w_ok(w) || (strcmp(what, "keep") && strcmp(what, "cancel"))) return refuse("an answer to a sign-in that is not one");
	char acct[80], mark[100], b[200]; if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return oa_no("nobody");
	struct sockaddr_un u; memset(&u, 0, sizeof u); u.sun_family = AF_UNIX; snprintf(u.sun_path, sizeof u.sun_path, OA_DIR "/say");
	int c = socket(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0); if (c < 0 || connect(c, (struct sockaddr *)&u, sizeof u)) return oa_no("expired");
	snprintf(b, sizeof b, "%c%s", *what == 'k' ? 'K' : 'X', w); if (rr_send(c, b, 33, NULL, 0)) return oa_no("expired");
	ssize_t n = oa_hear(c, b, sizeof b, 60000); if (n < 1) return oa_no("stopped");
	oa_out(b); return 0;
}

/* ---------------------------------------------------------------- the list, and one taken away */
static void oa_list_f(const oa_t *o, int ok, void *d)
{
	str *s = d; sadd(s, "%s{\"id\":\"%s\"", s->b[s->n - 1] == '[' ? "" : ",", o->id);
	if (!ok) { sadd(s, ",\"state\":\"unreadable\"}"); return; }   /* (another computer's, or another system's: it can only be taken away) */
	sadd(s, ",\"service\":\"%s\",\"use\":\"%s\",\"name\":", o->service, o->use); sjson(s, o->name); sadd(s, ",\"own\":%s,\"state\":\"%s\"}", o->own ? "true" : "false", o->again ? "again" : "ok");
}
static int oa_list(void)
{
	char acct[80], mark[100]; if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return oa_no("nobody");
	str s = {0}; sadd(&s, "{\"ok\":true,\"who\":\"account\",\"services\":["); char i[220], c[220]; static oa_own_t w[3]; if (oa_owns(acct, w)) { free(s.b); return oa_no("keyring"); }
	for (int k = 0; OA_SVC[k]; k++) {
		int r = oa_ours(OA_SVC[k], i, sizeof i, c, sizeof c); sadd(&s, "%s{\"id\":\"%s\",\"mail\":%s,\"ready\":%s,\"own\":", k ? "," : "", OA_SVC[k], oa_use_ok(OA_SVC[k], "mail") ? "true" : "false", w[k].has == 1 || (!w[k].has && r) ? "true" : "false");
		if (w[k].has == 1) sadd(&s, "\"%s\"}", w[k].id); else sadd(&s, w[k].has ? "\"\"}" : "null}"); }   /* (an ID is no secret, and has only the letters oa_shape lets by) */
	explicit_bzero(c, sizeof c); oa_own_wipe(w); sadd(&s, "],\"signins\":["); if (oa_each(acct, oa_list_f, &s) < 0) { free(s.b); return oa_no("keyring"); }
	sadd(&s, "],"); oauth_offer_json(&s); sadd(&s, "}"); oa_out(s.b); free(s.b); return 0;
}
static int oa_lock(const char *id) { char p[80]; if (oa_dir()) return -1; snprintf(p, sizeof p, OA_DIR "/%s.lock", id); int f = open(p, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (f >= 0 && flock(f, LOCK_EX)) { close(f); f = -1; } return f; }
static int oa_remove(const char *id)
{
	if (!oa_id_ok(id)) return refuse("a sign-in's number that is not one");
	char acct[80], mark[100], key[24]; if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return oa_no("nobody");
	static oa_t o; int lk = oa_lock(id), has = lk < 0 ? -1 : oa_load(acct, id, &o); if (has < 0) return oa_no("notfound");
	if (has) oa_secret_now(acct, &o);
	const char *back = "unreached"; if (!has || o.again || !*o.refresh) back = "given";   /* (nothing left to give back) */
	else if (oa_other(acct, o.service, o.client, o.sub, id)) back = "other";
	else {
		int sk = -1; char b[64]; pid_t p = oa_run("revoke", -1, o.service, o.use, o.client, o.secret, o.refresh, "en", &sk);
		if (p > 0) { ssize_t n = oa_hear(sk, b, sizeof b, 45000); if (n > 0 && b[0] == 'G') back = "given"; else if (n > 0 && !strcmp(b, "Enoaddress")) back = "noaddress"; oa_end(p, sk, 2); } }
	char svc[12]; snprintf(svc, sizeof svc, "%s", *o.service ? o.service : "a service"); oa_wipe(&o);
	snprintf(key, sizeof key, "oauth-%s", id); char *r = oa_portal("--keyring-clear", key, NULL, NULL); if (!r) return oa_no("keyring");
	free(r); rr_health("account", "a sign-in to %s was taken away", svc); oa_event("removed"); char out[60]; snprintf(out, sizeof out, "{\"ok\":true,\"back\":\"%s\"}", back); oa_out(out); return 0;
}

/* "Use my own ID": what is typed comes on standard input, a line each (the ID, the secret), and nowhere else; both empty: forgotten */
typedef struct { const char *service, *client; int n; } oa_used;
static void oa_used_f(const oa_t *o, int ok, void *d) { oa_used *q = d; if (ok && o->own && !strcmp(o->service, q->service) && strcmp(o->client, q->client)) q->n++; }
static char *oa_trim(char *s) { while (*s == ' ' || *s == '\t') s++; size_t n = strlen(s); while (n && strchr(" \t\r", s[n - 1])) s[--n] = 0; return s; }
static int oa_own(const char *svc)
{
	if (!oa_svc_ok(svc)) return refuse("an ID for a service that is not one");
	char acct[80], mark[100], key[24], label[60], b[700]; if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return oa_no("nobody");
	size_t n = 0; ssize_t g; while (n < sizeof b - 1 && ((g = read(0, b + n, sizeof b - 1 - n)) > 0 || (g < 0 && errno == EINTR))) if (g > 0) n += (size_t)g;
	b[n] = 0; if (memchr(b, 0, n) || n == sizeof b - 1) { explicit_bzero(b, sizeof b); return oa_no("badid"); }
	char *nl = strchr(b, '\n'), *e; if (nl) *nl++ = 0; if (nl && (e = strchr(nl, '\n'))) *e = 0;
	char *id = oa_trim(b), *sec = nl ? oa_trim(nl) : b + n; const char *no = *id || *sec ? oa_shape(svc, id, sec) : NULL; if (no) { explicit_bzero(b, sizeof b); return oa_no(no); }
	snprintf(key, sizeof key, "oauth-own-%s", svc); snprintf(label, sizeof label, "Own ID with %s", !strcmp(svc, "google") ? "Google" : !strcmp(svc, "microsoft") ? "Microsoft" : "Dropbox");
	int set = *id != 0; char *l = set ? oa_own_seal(acct, svc, id, sec) : NULL, *r = !set ? oa_portal("--keyring-clear", key, NULL, NULL) : l ? oa_portal("--keyring-store", key, l, label) : NULL; free(l);
	oa_used q = { svc, id, 0 }; int bad = !r || oa_each(acct, oa_used_f, &q) < 0; free(r); explicit_bzero(b, sizeof b); if (bad) return oa_no("keyring");
	rr_health("account", "an ID of the person's own for %s was %s", svc, set ? "kept" : "forgotten"); oa_event("own"); char o[60]; snprintf(o, sizeof o, "{\"ok\":true,\"own\":%s,\"used\":%d}", set ? "true" : "false", q.n); oa_out(o); return 0;
}

/* ---------------------------------------------------------------- a token for a program */
/* a new access token for ID: NULL, or why not. The renewal token the service sent with it is kept before the access token is handed out */
static const char *oa_renew(const char *acct, const char *id, const char *use, char *tok, size_t tn, long *secs)
{
	static oa_t o; static char b[2 * OA_TOK + 40], w[24]; int lk = oa_lock(id); if (lk < 0) return "busy";
	const char *why = NULL; int has = oa_load(acct, id, &o), sk = -1;
	if (has < 0) why = "gone"; else if (!has) why = "unreadable"; else if (strcmp(o.use, use)) why = "use"; else if (o.again || !*o.refresh) why = "again";
	if (!why) oa_secret_now(acct, &o);
	pid_t p = why ? -1 : oa_run("renew", -1, o.service, o.use, o.client, o.secret, o.refresh, "en", &sk); if (!why && p < 0) why = "stopped";
	if (!why) {
		ssize_t n = oa_hear(sk, b, sizeof b, 60000); char *t = n > 2 && b[0] == 'A' ? strchr(b, '\n') : NULL;
		if (t) {
			*t++ = 0; char *nr = strchr(t, '\n'); if (nr) *nr++ = 0;
			*secs = strtol(b + 1, NULL, 10); if (*secs < 1 || *secs > 86400 || !oa_print(t, tn - 1) || (nr && !oa_print(nr, OA_TOK - 1))) why = "proto";
			else { if (nr && strcmp(nr, o.refresh)) { snprintf(o.refresh, sizeof o.refresh, "%s", nr); if (oa_store(acct, &o)) rr_health("account", "a renewed sign-in to %s could not be kept in the keyring: the one before it stays", o.service); } snprintf(tok, tn, "%s", t); }
		} else if (n > 1 && b[0] == 'E') { oa_why(b, w); why = w; } else why = "stopped";
		oa_end(p, sk, 2);
		if (why && !strcmp(why, "again")) { explicit_bzero(o.refresh, sizeof o.refresh); o.again = 1; oa_store(acct, &o); oa_event("again"); rr_health("account", "%s asks for the sign-in again (%s)", o.service, o.use); }
	}
	explicit_bzero(b, sizeof b); oa_wipe(&o); close(lk); return why;
}
static int oa_give(const char *id, const char *use)
{
	int ty = 0; socklen_t tl = sizeof ty; struct sockaddr_storage pa; socklen_t pl = sizeof pa;
	if (!oa_fd3 || getsockopt(3, SOL_SOCKET, SO_TYPE, &ty, &tl) || ty != SOCK_SEQPACKET || getsockname(3, (struct sockaddr *)&pa, &pl) || pa.ss_family != AF_UNIX) return refuse("a token without a program to give it to");
	if (!oa_id_ok(id) || (strcmp(use, "files") && strcmp(use, "mail"))) return refuse("a token for a sign-in that is not one");
	static char acct[80], mark[100], tok[OA_TOK]; if (!oa_who(acct, sizeof acct, mark, sizeof mark)) return refuse("a token with no account signed in");
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0); fcntl(3, F_SETFD, FD_CLOEXEC); struct timespec t; time_t end = 0, got = 0;
	for (;;) {
		struct pollfd f = { 3, POLLIN, 0 }; int k = poll(&f, 1, 1000); if (k < 0 && errno != EINTR) break;
		if (!oa_still(mark)) break;
		if (k <= 0) continue;
		char b[8]; int fd, nf; ssize_t n = rr_recv(3, b, sizeof b, &fd, &nf, 0); if (n <= 0) break;
		static char a[OA_TOK + 40]; const char *why = n != 1 || (b[0] != 'T' && b[0] != 'N') ? "proto" : NULL; clock_gettime(CLOCK_BOOTTIME, &t);
		if (!why && (!*tok || t.tv_sec > end - 300 || (b[0] == 'N' && t.tv_sec > got + 20))) {   /* (5 minutes early; "a newer one" at most every 20 s) */
			long s = 0; why = oa_renew(acct, id, use, tok, sizeof tok, &s); clock_gettime(CLOCK_BOOTTIME, &t); if (!why) { got = t.tv_sec; end = got + s; } else if (t.tv_sec < end && b[0] == 'T' && strcmp(why, "again") && strcmp(why, "gone")) why = NULL; }   /* (the one there is, while it lasts) */
		int an = why ? snprintf(a, sizeof a, "E%s", why) : snprintf(a, sizeof a, "A%ld\n%s", (long)(end - t.tv_sec), tok);
		int bad = rr_send(3, a, (size_t)an, NULL, 0); explicit_bzero(a, sizeof a); if (why) explicit_bzero(tok, sizeof tok); if (bad) break;
	}
	explicit_bzero(tok, sizeof tok); close(3); return 0;
}
static int oa_main(int argc, char **argv)
{
	struct rlimit z = { 0, 0 }; setrlimit(RLIMIT_CORE, &z); const char *op = argv[1] + 6;
	if (!strcmp(op, "list") && argc == 2) return oa_list();
	if (!strcmp(op, "open") && (argc == 4 || argc == 5)) return oa_begin(argv[2], argv[3], argc == 5 ? argv[4] : "en");
	if (!strcmp(op, "say") && argc == 4) return oa_say(argv[2], argv[3]);
	if (!strcmp(op, "remove") && argc == 3) return oa_remove(argv[2]);
	if (!strcmp(op, "own") && argc == 3) return oa_own(argv[2]);
	if (!strcmp(op, "give") && argc == 4) return oa_give(argv[2], argv[3]);
	return refuse("an unknown sign-in action");
}
