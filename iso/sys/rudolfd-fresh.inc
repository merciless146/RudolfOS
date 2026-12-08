/* (included by rudolfd.c after rudolfd-rekey.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 12):
 * a fresh confirmation for the requests that reach the system.
 *
 * Why. Code running in the desktop page holds rudolfd's token (the benchmark's F-2), so a script that got into the page could make
 * any request the page makes. Trusted Types (Part 1) keeps scripts out; this limits what one could do if it got in: the requests
 * below are answered only when an administrator answered the prompt for that request within the last 2 minutes, which rudolfd
 * checks itself, whatever the token says. The owner (2026-12-06): "For item 2, A and B should suffice. B should include an
 * enable/disable option that can be toggled in the security settings."
 *
 * What counts as the confirmation, for a request on the list (FRESH_LIST) sent with any method but GET (every one of them acts only
 * on POST; their GETs are reads):
 *   - a grant: the header "X-Rudolf-Fresh: GRANT", where GRANT is a one-time answer rudolfd gave within the last 2 minutes for that
 *     request's name, after an administrator's name and password (or finger) were checked here: POST fresh/grant?for=NAME (the
 *     page: core25.js elevate(reason, {fresh: NAME})) or POST desktop/admin with "for": NAME (the native apps' prompt,
 *     rui_elevate_for). It is taken (the file renamed away) before it is looked at, so it answers one request only, and a grant
 *     for another request, or an expired one, is used up and refused;
 *   - or, for the requests that already carry an administrator's name and password in their body (Get beta versions, the update
 *     address, the development link, a package key, Developer mode, Roll back to stable, the start-up checks, installing beside
 *     another system, growing Rudolf OS's partition, an administrator removing another account's keys), those, checked here as the
 *     request's own code checks them (desk_admin_check: they are the administrator answering the prompt for this request, now);
 *   - or, for the requests an account makes for itself with its own password in the body (its security keys, a new file key:
 *     FR_OWN), that password, which the request's own code checks before it does anything (dfido_pw). (Whether these should need an
 *     administrator too, for a standard account's own keys, is the owner's decision: docs/plan-1.6.4.md Part 12.)
 * Without one: 403 {"ok":false,"error":...,"fresh":NAME,"why":WHAT}, nothing done, so the page asks the administrator and sends it
 * again (core25.js rd), and the native apps say why.
 *
 *   GET  fresh/switch                {"on":true|false}: Settings › Security › Ask again before system changes (the row: Freebuff's)
 *   POST fresh/switch?on=1           on again: needs nothing
 *   POST fresh/switch?on=0           off: on the list itself, so it needs the administrator's prompt (a script cannot turn it off
 *                                    quietly). Off, the requests behave as in 1.6.3 (many ask for an administrator's password still)
 *   POST fresh/grant?for=NAME        body {"n","p"}: an administrator's name and password (or "fp:" and a finger's one-time answer);
 *                                    {"grant","for","ttl"}; 400 when NAME is not on the list; 403/429 as desk_admin_check answers
 *
 * The switch is one word in PERSIST/etc/rudolf-fresh ("off"; missing or anything else: on), root's, so Recovery Mode or root can
 * set it too (the QEMU checks that drive these requests without a prompt do). Grants are files in RUN/fresh (0700), named by the
 * SHA-256 of the grant (the grant itself is never written down), holding the request's name, the time it ends (CLOCK_BOOTTIME, so
 * setting the clock changes nothing) and the administrator's name; at most FRESH_MAX at once.
 * Not on the list, and why: Format a USB stick (the owner, 2026-12-02: "a regular Rudolf user may format a USB stick. Admin access
 * is not required for that"); confinement's own setting (no request changes it: the file /persist/etc/rudolf-confine, root's);
 * the accounts' record (make, remove, a password or an administrator changed: the page's storage copy, lsync) is the next step of
 * this part. Host test: iso/qt/host/fresh164_t.sh. */
#ifndef FRESH_FILE
#define FRESH_FILE PERSIST "/etc/rudolf-fresh"
#endif
#ifndef FRESH_DIR
#define FRESH_DIR RUN "/fresh"
#endif
#ifndef FRESH_TTL
#define FRESH_TTL 120   /* seconds: "within the last 2 minutes" */
#endif
#define FRESH_MAX 16
enum { FR_ADMIN = 1, FR_OWN = 2 };
/* when the request counts (as its own code decides what it does with the same query): always; only with on starting with 1 (what
   turns it on: sys/beta, devlink/allow and devlink/change read "on" so); only without on=0 exactly (sys/developer: anything else is
   "on"); only without on starting with 1 (this part's own switch: anything else is "off") */
enum { FQ_ALL, FQ_ON1, FQ_NOT_ON0, FQ_NOT_ON1 };
typedef struct fresh_ent { const char *name; int when, who; const char *what; } fresh_ent;
static const fresh_ent FRESH_LIST[] = {
	/* disks and installing */
	{ "install", FQ_ALL, FR_ADMIN, "Install Rudolf OS on a drive, or replace its boot files" },
	{ "install/beside", FQ_ALL, FR_ADMIN, "Install Rudolf OS beside another system" },
	{ "install/beside-remove", FQ_ALL, FR_ADMIN, "Remove Rudolf OS from beside another system" },
	{ "install/grow", FQ_ALL, FR_ADMIN, "Make Rudolf OS's partition larger" },
	{ "mkstick", FQ_ALL, FR_ADMIN, "Make a Rudolf OS USB stick (everything on it is erased)" },
	{ "keepfiles", FQ_ALL, FR_ADMIN, "Keep files on this drive (a new partition)" },
	{ "bootfiles", FQ_ALL, FR_ADMIN, "Replace this drive's boot files at the next start" },
	{ "factory-reset", FQ_ALL, FR_ADMIN, "Erase all saved data on this computer (factory reset)" },
	/* keys */
	{ "desktop/keys/add", FQ_ALL, FR_OWN, "Add a security key" },
	{ "desktop/keys/remove", FQ_ALL, FR_OWN, "Remove a security key" },
	{ "desktop/keys/require", FQ_ALL, FR_OWN, "Require a security key, or stop requiring one" },
	{ "desktop/keys/reset", FQ_ALL, FR_ADMIN, "Remove another account's security keys" },
	{ "home/rekey", FQ_ALL, FR_OWN, "Make a new file key" },
	{ "secureboot/prepare", FQ_ALL, FR_ADMIN, "Prepare Secure Boot (enroll the Rudolf OS key at the next start)" },
	{ "secureboot/cancel", FQ_ALL, FR_ADMIN, "Cancel the Secure Boot request" },
	{ "pkg/key", FQ_ALL, FR_ADMIN, "Trust a package signing key" },
	{ "sys/developer", FQ_NOT_ON0, FR_ADMIN, "Turn on Developer mode" },
	/* the development link */
	{ "devlink/on", FQ_ALL, FR_ADMIN, "Switch the development link on" },
	{ "devlink/allow", FQ_ON1, FR_ADMIN, "Allow the development link on this computer" },
	{ "devlink/change", FQ_ON1, FR_ADMIN, "Allow the development link to change this computer" },
	/* Recovery and updates */
	{ "sys/beta", FQ_ON1, FR_ADMIN, "Get beta versions of Rudolf OS" },
	{ "sys/set", FQ_ALL, FR_ADMIN, "Change how Rudolf OS gets updates" },
	{ "sys/rollback", FQ_ALL, FR_ADMIN, "Go back to the previous version of Rudolf OS" },
	{ "sys/tostable", FQ_ALL, FR_ADMIN, "Roll back to the last stable version of Rudolf OS" },
	{ "sys/return", FQ_ALL, FR_ADMIN, "Return to official Rudolf OS" },
	{ "sys/startup-check", FQ_ALL, FR_ADMIN, "Check this drive's start-up" },
	{ "sys/startup-files", FQ_ALL, FR_ADMIN, "Put back the official start-up files on this drive" },
	{ "bootmenu/set", FQ_ALL, FR_ADMIN, "Change the boot menu" },
	{ "update", FQ_ALL, FR_ADMIN, "Install a Rudolf OS desktop page from a file" },
	{ "rollback", FQ_ALL, FR_ADMIN, "Roll back Rudolf OS's desktop page to the previous version" },
	/* this part's own switch */
	{ "fresh/switch", FQ_NOT_ON1, FR_ADMIN, "Stop asking again before system changes" },
	{ NULL, 0, 0, NULL }
};
static char fresh_who[128];   /* (the administrator who allowed the request being answered, for its line in the health log) */

static int fresh_on(void)
{
	char *v = slurp(FRESH_FILE, NULL); int on = 1;
	if (v) { trim(v); if (!strcmp(v, "off")) on = 0; free(v); }
	return on;
}
static const fresh_ent *fresh_find(const char *name)
{
	for (int i = 0; name && FRESH_LIST[i].name; i++) if (!strcmp(FRESH_LIST[i].name, name)) return &FRESH_LIST[i];
	return NULL;
}
/* the entry this request is, or NULL (p: the path after /api/) */
static const fresh_ent *fresh_entry(struct req *r, const char *p)
{
	if (!strcmp(r->method, "GET")) return NULL;
	const fresh_ent *e = fresh_find(p); if (!e) return NULL;
	const char *on = qparam(r->query, "on");
	if (e->when == FQ_ON1 && !(on && *on == '1')) return NULL;
	if (e->when == FQ_NOT_ON0 && on && !strcmp(on, "0")) return NULL;
	if (e->when == FQ_NOT_ON1 && on && *on == '1') return NULL;
	return e;
}
static long fresh_now(void) { struct timespec t; clock_gettime(CLOCK_BOOTTIME, &t); return (long)t.tv_sec; }
static void fresh_hex(const uint8_t *b, size_t n, char *o) { for (size_t i = 0; i < n; i++) sprintf(o + 2 * i, "%02x", b[i]); o[2 * n] = 0; }
/* the file a grant is kept in: FRESH_DIR/sha256(grant) */
static int fresh_path(const char *grant, char *p, size_t pn)
{
	if (!grant || strlen(grant) != 64 || strspn(grant, "0123456789abcdef") != 64) return -1;
	dsha256 s; uint8_t h[32]; char hx[65]; dsha256_init(&s); dsha256_add(&s, grant, 64); dsha256_end(&s, h); fresh_hex(h, 32, hx);
	snprintf(p, pn, FRESH_DIR "/%s", hx); return 0;
}
/* the grants that ended are deleted; how many are left */
static int fresh_prune(void)
{
	DIR *d = opendir(FRESH_DIR); if (!d) return 0;
	struct dirent *e; int n = 0; long now = fresh_now();
	while ((e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		char p[300]; snprintf(p, sizeof p, FRESH_DIR "/%s", e->d_name);
		char *v = slurp(p, NULL); long until = 0; char nm[100] = "";
		if (v && sscanf(v, "%99s %ld", nm, &until) == 2 && until > now && strlen(e->d_name) == 64) n++; else unlink(p);
		free(v);
	}
	closedir(d); return n;
}
/* a new grant for NAME (on the list), allowed by WHO: 0 and the grant in g (65 bytes), else -1 */
static int fresh_issue(const char *name, const char *who, char *g)
{
	if (!fresh_find(name)) return -1;
	mkdir(FRESH_DIR, 0700); chmod(FRESH_DIR, 0700);
	if (fresh_prune() >= FRESH_MAX) return -1;
	uint8_t b[32]; if (getrandom(b, sizeof b, 0) != (ssize_t)sizeof b) return -1;
	fresh_hex(b, 32, g); explicit_bzero(b, sizeof b);
	char p[300]; if (fresh_path(g, p, sizeof p)) return -1;
	char w[100]; size_t i = 0; for (; who && who[i] && i < sizeof w - 1; i++) w[i] = (unsigned char)who[i] > ' ' ? who[i] : '_'; w[i] = 0;
	char line[300]; int n = snprintf(line, sizeof line, "%s %ld %s\n", name, fresh_now() + FRESH_TTL, i ? w : "?");
	int f = open(p, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600);
	if (f < 0 || write(f, line, n) != n) { if (f >= 0) { close(f); unlink(p); } explicit_bzero(g, 65); return -1; }
	close(f); return 0;
}
/* the grant this request carries, taken (whatever it was for): 0 when it was given for NAME and has not ended; 1 ended; 2 given
   for another request; -1 none, or not one of rudolfd's */
static int fresh_take(const char *grant, const char *name)
{
	char p[300], t[340]; if (fresh_path(grant, p, sizeof p)) return -1;
	snprintf(t, sizeof t, "%s.taken.%d", p, (int)getpid());
	if (rename(p, t)) return -1;   /* (only one request can take it: the second finds no file) */
	char *v = slurp(t, NULL); unlink(t);
	char nm[100] = "", who[100] = ""; long until = 0; int rc = -1;
	if (v && sscanf(v, "%99s %ld %99s", nm, &until, who) >= 2) {
		rc = strcmp(nm, name) ? 2 : until <= fresh_now() ? 1 : 0;
		if (!rc) snprintf(fresh_who, sizeof fresh_who, "%s", who);
	}
	free(v); return rc;
}
static void fresh_refuse(struct req *r, const fresh_ent *e, const char *m)
{
	str s = {0}; sadd(&s, "{\"ok\":false,\"error\":"); sjson(&s, m); sadd(&s, ",\"fresh\":"); sjson(&s, e->name);
	sadd(&s, ",\"why\":"); sjson(&s, e->what); sadd(&s, "}");
	reply(r->fd, 403, "application/json", s.b, s.n, NULL); free(s.b);
}
/* 1: answer it; 0: refused (answered here). Called by api() for every request before anything else is done for it. */
static int fresh_gate(struct req *r, const char *p)
{
	const fresh_ent *e = fresh_entry(r, p); if (!e || !fresh_on()) return 1;
	if (r->fresh[0]) {
		int t = fresh_take(r->fresh, e->name); if (!t) return 1;
		health_add("security", "%s was refused: the administrator's permission it carried %s", e->what,
			t == 1 ? "had ended (it lasts 2 minutes)" : t == 2 ? "was given for another request" : "is not one rudolfd gave (or was used already)");
		fresh_refuse(r, e, t == 1 ? "The administrator's permission ended (it lasts 2 minutes): allow it again." : "An administrator must allow this first.");
		return 0;
	}
	/* the name and password the request carries itself (see above): checked as its own code checks them */
	char *n = NULL, *pw = NULL;
	if (r->body && r->blen && r->body[0] == '{') { n = dbody_field(r, "n"); pw = dbody_field(r, "p"); }
	if (n && pw && *n && *pw) {
		if (e->who == FR_OWN) { snprintf(fresh_who, sizeof fresh_who, "%.100s", n); free(n); dfree_secret(pw); return 1; }   /* (its own code checks it: dfido_pw) */
		char why[200] = ""; int adm = desk_admin_check(n, pw, why, sizeof why); dfree_secret(pw);
		if (!adm) { snprintf(fresh_who, sizeof fresh_who, "%.100s", n); free(n); return 1; }
		free(n); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return 0;
	}
	free(n); dfree_secret(pw);
	fresh_refuse(r, e, "An administrator must allow this first (Settings › Security › Ask again before system changes).");
	return 0;
}
/* desktop/admin's "for" (the native apps' prompt, rudolfd-desktop.inc) and fresh/grant: the grant's answer */
static void fresh_reply_grant(struct req *r, const char *name, const char *who)
{
	char g[65]; if (fresh_issue(name, who, g)) { reply_err(r->fd, 500, "the permission could not be kept"); return; }
	const fresh_ent *e = fresh_find(name);
	health_add("security", "%s: allowed by %.80s (asked again before a system change)", e ? e->what : name, who);
	str s = {0}; sadd(&s, "{\"ok\":true,\"message\":\"allowed\",\"grant\":\"%s\",\"for\":", g); sjson(&s, name); sadd(&s, ",\"ttl\":%d}", FRESH_TTL);
	explicit_bzero(g, sizeof g); reply_json(r->fd, &s);
}
static void api_fresh(struct req *r, const char *w, int post)
{
	if (!strcmp(w, "switch")) {
		if (!post) { str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s}", fresh_on() ? "true" : "false"); reply_json(r->fd, &s); return; }
		const char *on = qparam(r->query, "on");
		if (on && *on == '1') {
			unlink(FRESH_FILE);
			if (fresh_on()) { health_add("security", "Ask again before system changes was turned on"); reply_ok(r->fd, "on"); }
			else reply_err(r->fd, 500, "it could not be saved");
			return;
		}
		/* (off: fresh_gate let it through, with an administrator's permission for it) */
		mkdir(PERSIST "/etc", 0755);
		if (write_str(FRESH_FILE, "off\n") || fresh_on()) { reply_err(r->fd, 500, "it could not be saved"); return; }
		chmod(FRESH_FILE, 0644);
		health_add("security", "Ask again before system changes was turned off by %.80s", fresh_who[0] ? fresh_who : "?");
		reply_ok(r->fd, "off"); return;
	}
	if (!strcmp(w, "grant")) {
		if (!post) { reply_err(r->fd, 405, "POST"); return; }
		const char *f = qparam(r->query, "for");
		if (!fresh_find(f)) { reply_err(r->fd, 400, "for: a request that asks again before system changes"); return; }
		char *n = dbody_field(r, "n"), *pw = dbody_field(r, "p"), why[200] = "";
		int adm = n && pw ? desk_admin_check(n, pw, why, sizeof why) : 403; dfree_secret(pw);
		if (adm) { free(n); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		fresh_reply_grant(r, f, n); free(n); return;
	}
	reply_err(r->fd, 404, "unknown API");
}
