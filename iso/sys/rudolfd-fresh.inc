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
 *     address, the development link, a package key, DVD playback, Developer mode, Roll back to stable, the start-up checks, installing beside
 *     another system, growing Rudolf OS's partition or making it smaller, an administrator removing another account's keys), those, checked here as the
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
 * One request is asked about whatever the switch says (FR_ALWAYS): tt/approve, which takes a protection away from one place of the page
 * (Part 1, item 5: "the administrator prompt, checked by rudolfd").
 * Not on the list, and why: Format a USB stick (the owner, 2026-12-02: "a regular Rudolf user may format a USB stick. Admin access
 * is not required for that"); confinement's own setting (no request changes it: the file /persist/etc/rudolf-confine, root's).
 *
 * The accounts' record (step 2). It is the page's (localStorage bd95user), and rudolfd keeps a copy (lsync), from which it checks
 * every administrator's name and password (desk_admin_check, desktop/admin, the native sign-in). So a script holding the token could
 * have posted an administrator of its own with a password it knows, and then given itself every permission above. Now each lsync
 * that changes the copy's record is compared with it (fresh_acct): an account made or removed, an account's role changed, or another
 * account's password changed needs the permission "accounts/change" (an administrator's; core25.js asks for it with the password
 * User Settings' Apply already has, acReset and restoring a backup with their prompt); an account's own password changed needs
 * "accounts/own", given with that account's own current password (the owner, 2026-12-08, answering #1141 (d): "Admin not needed")
 * and bound to that account, or "accounts/change". Nothing is asked for the first accounts (no record yet, or the record a new
 * computer starts with: one administrator "admin" whose password is "admin", which desk_admin_check never takes), a name, a picture
 * or any other field, or a sign-in's own updates (keys wrapped again, the last sign-in). Without the permission, everything else the
 * lsync carries is saved and the record is kept as it was ("held": the page asks, once, and sends it again: core25.js
 * __rudolfLsHeld), with the copy's number past the page's, so the page takes the copy's record back at its next start. These two
 * names are never a request's path (FQ_NEVER). Host test: iso/qt/host/fresh164_t.sh (41 and on).
 *
 * How long a new password is (1.6.5, docs/plan-1.6.5.md Part 9, item 1). The record holds a password's hash only, so nobody can tell from
 * it how long the password is. The page therefore shows rudolfd each new password beside its hash first:
 *   POST accounts/newpw {"h","p"}         400 when P has fewer than PW_MIN characters (rudolf-pwlen.h: as a person counts them) or H is not
 *                                         its hash; else H is written down (its SHA-256, RUN/newpw, root's; P nowhere)
 *   POST accounts/newpw {"h","p","own":N} not a new password: the one the account N has already, moved from the page's older hash
 *                                         (core25.js pwCheck). Any length, but P must be N's by the copy, counted as a sign-in is
 * and an lsync that gives an account a hash that is neither written down nor already in the copy is held ("held", "short": the page
 * says why and puts the record back), whatever permission it carries and also while the switch is off. Never held for it:
 *   - every account the copy already has: nobody's present password is measured, at a sign-in, an unlock, a prompt or here;
 *   - the first accounts of a computer (no record yet, or a new computer's own), so a setup can never end with no way in: the setup asks
 *     accounts/newpw itself, before its last step; and a backup restored there has its passwords already;
 *   - a backup restored later, with an administrator's permission for exactly that ("accounts/restore"): its passwords are not new. */
#include "rudolf-pwlen.h"
#ifndef NEWPW_FILE
#define NEWPW_FILE RUN "/newpw"
#endif
#define NEWPW_MAX 64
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
enum { FR_ADMIN = 1, FR_OWN = 2, FR_ALWAYS = 3 };   /* (FR_ALWAYS: an administrator's, also while the switch is off: 1.6.4 Part 1, item 5) */
/* when the request counts (as its own code decides what it does with the same query): always; only with on starting with 1 (what
   turns it on: sys/beta, devlink/allow and devlink/change read "on" so); only without on=0 exactly (sys/developer: anything else is
   "on"); only without on starting with 1 (this part's own switch: anything else is "off") */
enum { FQ_ALL, FQ_ON1, FQ_NOT_ON0, FQ_NOT_ON1, FQ_NEVER, FQ_V_PRIVATE };   /* (FQ_NEVER: a permission for the accounts' record, not a request; FQ_V_PRIVATE: only with v=private exactly, 1.6.4 Part 23) */
typedef struct fresh_ent { const char *name; int when, who; const char *what; } fresh_ent;
static const fresh_ent FRESH_LIST[] = {
	/* disks and installing */
	{ "install", FQ_ALL, FR_ADMIN, "Install Rudolf OS on a drive, or replace its boot files" },
	{ "install/beside", FQ_ALL, FR_ADMIN, "Install Rudolf OS beside another system" },
	{ "install/beside-remove", FQ_ALL, FR_ADMIN, "Remove Rudolf OS from beside another system" },
	{ "install/grow", FQ_ALL, FR_ADMIN, "Make Rudolf OS's partition larger" },
	{ "install/shrink", FQ_ALL, FR_ADMIN, "Make Rudolf OS's partition smaller (from Recovery mode)" },   /* (1.6.4 Part 5, item 2) */
	{ "install/shrink-cancel", FQ_ALL, FR_ADMIN, "Cancel making Rudolf OS's partition smaller" },
	{ "crypt/passphrase", FQ_ALL, FR_ADMIN, "Change the passphrase of Rudolf OS's encrypted drive" },   /* (1.6.4 Part 4, step 2) */
	{ "crypt/tpm-pin", FQ_ALL, FR_ADMIN, "Unlock Rudolf OS's encrypted drive with the TPM and a PIN" },   /* (1.6.4 Part 4, item 5) */
	{ "crypt/tpm-off", FQ_ALL, FR_ADMIN, "Stop unlocking Rudolf OS's encrypted drive with the TPM and a PIN" },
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
	{ "discs/playback", FQ_ALL, FR_ADMIN, "Install or remove DVD playback (libdvdcss)" },   /* (1.6.4 Part 18, item 6) */
	/* sharing a folder (1.6.4 Part 23; the owner, 2026-12-20: "every account, with an administrator's approval each time": asked
	   whatever Settings' switch says) */
	{ "share/serve", FQ_ALL, FR_ALWAYS, "Share folders with other computers on the network" },
	{ "share/password", FQ_ALL, FR_ALWAYS, "Set the password other computers use to open shared folders" },
	{ "share/network", FQ_V_PRIVATE, FR_ALWAYS, "Mark this network as private, so folders can be shared on it" },
	{ "share/allow/add", FQ_ALL, FR_ALWAYS, "Let another computer open this computer's shared folders" },
	{ "share/allow/any", FQ_ALL, FR_ALWAYS, "Let any computer on this network open the shared folders" },
	{ "share/computer", FQ_ALL, FR_ADMIN, "Change this computer's name on the network" },
	/* system extensions (1.6.4 Part 2: they carry the administrator's password, checked here as their own code checks it) */
	{ "sysext/install", FQ_ALL, FR_ADMIN, "Install a system extension" },
	{ "sysext/remove", FQ_ALL, FR_ADMIN, "Remove a system extension" },
	{ "sysext/file/install", FQ_ALL, FR_ADMIN, "Install a system extension from a file" },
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
	/* one place the page's HTML check refused, let in (Part 1, item 5: rudolfd-ttplace.inc) */
	{ "tt/approve", FQ_ALL, FR_ALWAYS, "Approve one place the page's HTML check refused" },
	/* a network adapter plugged in by USB, and one used without internet (1.6.5 Part 22: rudolfd-netadapt.inc) */
	{ "net/adapter/allow", FQ_ALL, FR_ALWAYS, "Let a USB network adapter use the network" },
	{ "net/adapter/local", FQ_ALL, FR_ALWAYS, "Use a wired connection without internet for its own devices" },
	/* a service inside Debian that is Debian's root's (1.6.5 Part 10, item 1: rudolfd-debsvc.inc; the person's own need nobody) */
	{ "debian/service", FQ_ALL, FR_ADMIN, "Stop or restart a service in Debian" },
	/* this part's own switch */
	{ "fresh/switch", FQ_NOT_ON1, FR_ADMIN, "Stop asking again before system changes" },
	/* the accounts' record (lsync: fresh_acct) */
	{ "accounts/change", FQ_NEVER, FR_ADMIN, "Change the accounts (make, remove, an administrator, another account's password)" },
	{ "accounts/own", FQ_NEVER, FR_OWN, "Change your own password" },
	{ "accounts/restore", FQ_NEVER, FR_ADMIN, "Replace the accounts with a backup's" },   /* (1.6.5) */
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
	const fresh_ent *e = fresh_find(p); if (!e || e->when == FQ_NEVER) return NULL;
	const char *on = qparam(r->query, "on");
	if (e->when == FQ_ON1 && !(on && *on == '1')) return NULL;
	if (e->when == FQ_NOT_ON0 && on && !strcmp(on, "0")) return NULL;
	if (e->when == FQ_NOT_ON1 && on && *on == '1') return NULL;
	if (e->when == FQ_V_PRIVATE) { const char *v = qparam(r->query, "v"); if (!v || strcmp(v, "private")) return NULL; }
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
/* (the same, telling what it was for: 0 not ended, 1 ended, -1 none; nm and who, 100 bytes each) */
static int fresh_take_any(const char *grant, char *nm, char *who)
{
	char p[300], t[340]; nm[0] = who[0] = 0; if (fresh_path(grant, p, sizeof p)) return -1;
	snprintf(t, sizeof t, "%s.taken.%d", p, (int)getpid());
	if (rename(p, t)) return -1;   /* (only one request can take it: the second finds no file) */
	char *v = slurp(t, NULL); unlink(t);
	long until = 0; int rc = -1;
	if (v && sscanf(v, "%99s %ld %99s", nm, &until, who) >= 2) rc = until <= fresh_now() ? 1 : 0;
	free(v); return rc;
}
static int fresh_take(const char *grant, const char *name)
{
	char nm[100], who[100]; int t = fresh_take_any(grant, nm, who);
	if (t < 0) return -1;
	int rc = strcmp(nm, name) ? 2 : t;
	if (!rc) snprintf(fresh_who, sizeof fresh_who, "%s", who);
	return rc;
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
	fresh_who[0] = 0;   /* (1.6.4, the review of item 5: never an earlier request's administrator: a request that names one, api_tt, sees only its own) */
	const fresh_ent *e = fresh_entry(r, p); if (!e || (e->who != FR_ALWAYS && !fresh_on())) return 1;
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
/* ---- the accounts' record (see the top) ---- */
static void fa_safe(const char *in, char *out)   /* (as fresh_issue writes "who": 99 bytes, no spaces) */
{
	size_t i = 0; for (; in && in[i] && i < 99; i++) out[i] = (unsigned char)in[i] > ' ' ? in[i] : '_'; out[i] = 0;
}
/* the page's older password (hsh in base_v24.html: SHA-256 of "bd95:" and the password, in hex), as rudolfd can check it */
static int fa_legacy_is(const char *h, const char *pw)
{
	if (!h || !pw || strlen(h) != 64) return 0;
	dsha256 s; uint8_t d[32]; char hx[65]; dsha256_init(&s); dsha256_add(&s, "bd95:", 5); dsha256_add(&s, pw, strlen(pw)); dsha256_end(&s, d);
	fresh_hex(d, 32, hx); explicit_bzero(d, sizeof d);
	uint8_t diff = 0; for (int i = 0; i < 64; i++) diff |= (uint8_t)(tolower((unsigned char)h[i]) ^ hx[i]);
	return !diff;
}
/* POST fresh/grant?for=accounts/own {"n","p"}: an account's own name and current password (any account but a guest's), for its own
   new password; the permission bound to that account (its id) */
static void fresh_grant_own(struct req *r)
{
	int w = dfail_wait(); if (w) { char m[120]; snprintf(m, sizeof m, "Too many failed attempts. Please wait %d seconds and try again.", w); reply_err(r->fd, 429, m); return; }
	char *n = dbody_field(r, "n"), *pw = dbody_field(r, "p"); int ok = 0; char id[100] = "", sid[100] = "";
	dls l; char *list = n && pw && dls_open(&l) ? dls_accounts(&l) : NULL; const char *a = list ? dacct_find(list, n) : NULL;
	if (a) {
		char *role = dj_str(dj_get(a, "r")), *h = dj_str(dj_get(a, "h"));
		if (!role || strcmp(role, "guest")) ok = (h && !strncmp(h, "p2$", 3)) ? dpw_check(h, pw) == 0 : fa_legacy_is(h, pw);
		if (ok) { dacct_id(a, id, sizeof id); fa_safe(id, sid); }
		free(role); dfree_secret(h);
	}
	if (list) { free(list); dls_close(&l); }
	dfree_secret(pw);
	if (!ok || !sid[0]) { dfail_note(0); health_add("signin", "a wrong password for an account's own new password (%.80s)", n ? n : "?"); free(n); reply_err(r->fd, 403, "Wrong password."); return; }
	dfail_note(1); free(n); fresh_reply_grant(r, "accounts/own", sid);
}
/* ---- a new password's length (see the top) ---- */
static void newpw_name(const char *h, char hx[65])
{
	dsha256 s; uint8_t d[32]; dsha256_init(&s); dsha256_add(&s, h, strlen(h)); dsha256_end(&s, d); fresh_hex(d, 32, hx);
}
static int newpw_known(const char *h)
{
	if (!h || !*h) return 0;
	char hx[65]; newpw_name(h, hx); char *v = slurp(NEWPW_FILE, NULL); int ok = v && strstr(v, hx); free(v); return ok;
}
static int newpw_keep(const char *h)
{
	if (newpw_known(h)) return 0;
	char hx[66]; newpw_name(h, hx); hx[64] = '\n'; hx[65] = 0;
	int f = open(NEWPW_FILE, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (f < 0) return -1;
	int rc = -1; char b[65 * NEWPW_MAX];
	if (!flock(f, LOCK_EX)) {
		ssize_t n = pread(f, b, sizeof b, 0); if (n < 0) n = 0; n -= n % 65;
		if (n == (ssize_t)sizeof b) { memmove(b, b + 65, sizeof b - 65); n -= 65; }   /* (the oldest goes) */
		memcpy(b + n, hx, 65); n += 65;
		rc = pwrite(f, b, n, 0) == n ? 0 : -1;
	}
	close(f); return rc;
}
static void api_newpw(struct req *r)
{
	char *h = dbody_field(r, "h"), *pw = dbody_field(r, "p"), *own = dbody_field(r, "own"); int code = 0; char m[160] = "";
	if (!h || !pw || strncmp(h, "p2$", 3) || strlen(h) > 200) { code = 400; snprintf(m, sizeof m, "h: the new password's hash, p: the new password"); }
	else if (own) {
		int w = dfail_wait(), ok = 0; dls l;
		if (w) { code = 429; snprintf(m, sizeof m, "Too many failed attempts. Please wait %d seconds and try again.", w); }
		else {
			char *list = dls_open(&l) ? dls_accounts(&l) : NULL; const char *a = list ? dacct_find(list, own) : NULL;
			if (a) { char *was = dj_str(dj_get(a, "h")); ok = fa_legacy_is(was, pw) || (was && !strncmp(was, "p2$", 3) && dpw_check(was, pw) == 0); dfree_secret(was); }
			if (list) { free(list); dls_close(&l); }
			dfail_note(ok); if (!ok) { code = 403; snprintf(m, sizeof m, "Wrong password."); health_add("signin", "a wrong password for moving an account's older password (%.80s)", own); }
		}
	} else if (!pw_long(pw)) { code = 400; snprintf(m, sizeof m, "%s", PW_MIN_SAY); }
	if (!code && dpw_check(h, pw)) { code = 400; snprintf(m, sizeof m, "that is not this password's hash"); }
	if (!code && newpw_keep(h)) { code = 500; snprintf(m, sizeof m, "The new password could not be checked."); }
	dfree_secret(h); dfree_secret(pw); free(own);
	if (code) reply_err(r->fd, code, m); else reply_ok(r->fd, "measured");
}
typedef struct { char id[100]; int xid, pair; char *n, *r, *h; } fa_acct;
static int fa_same(const char *x, const char *y);
static int fa_admin(const char *r) { return r && !strcmp(r, "admin"); }
#define FA_MAX 64
/* the accounts of a record (its text), as dls_accounts reads them: how many, -1 when there are more than FA_MAX */
static int fa_load(const char *u, fa_acct *A)
{
	if (!u) return 0;
	const char *arr = dj_get(u, "accts"); char *one = NULL;
	if (!arr) { if (!dj_get(u, "n")) return 0; str s = {0}; sadd(&s, "[%s]", u); one = s.b; arr = one; }
	int k = 0;
	for (int i = 0;; i++) {
		const char *a = dj_at(arr, i); if (!a) break;
		if (k == FA_MAX) { k = -1; break; }
		fa_acct *x = &A[k]; memset(x, 0, sizeof *x);
		x->n = dj_str(dj_get(a, "n")); x->r = dj_str(dj_get(a, "r")); x->h = dj_str(dj_get(a, "h"));
		/* (the page drops an entry with no name or no password when it starts (base_v24.html loadUser), and no check here takes one:
		   left out, so that is no change; one marked an administrator is still counted) */
		if ((!x->n || !*x->n || !x->h || !*x->h) && !fa_same(x->r, "admin")) { free(x->n); free(x->r); dfree_secret(x->h); continue; }
		char *eid = dj_str(dj_get(a, "id")); x->xid = eid && *eid; free(eid);
		dacct_id(a, x->id, sizeof x->id); k++;
	}
	free(one); return k;
}
static void fa_free(fa_acct *A, int k) { for (int i = 0; i < k; i++) { free(A[i].n); free(A[i].r); dfree_secret(A[i].h); } }
static int fa_same(const char *x, const char *y) { return !strcmp(x ? x : "", y ? y : ""); }
/* the record a new computer starts with (base_v24.html: one administrator "admin", password "admin", the older hash) */
static int fa_factory(fa_acct *A, int k) { return k == 1 && fa_same(A[0].n, "admin") && fa_same(A[0].r, "admin") && fa_legacy_is(A[0].h, "admin"); }
/* What changing the copy's record from OU to NU (the records' text; NULL: none) needs: 0 nothing, 1 "accounts/change", 2 "accounts/own"
   for the account own (its id, as fa_safe writes it). why: what changes, for the prompt and the health log. unm: the name of an account
   whose password is new and was not measured (1.6.5), else "". */
static int fa_need(const char *ou, const char *nu, char *own, char *why, size_t wn, char *unm, size_t un)
{
	static fa_acct O[FA_MAX], N[FA_MAX];
	int ko = fa_load(ou, O), kn = fa_load(nu, N), need = 0, owns = 0; why[0] = own[0] = unm[0] = 0;
	str w = {0}; sadd(&w, "%s", "");
#define FA_SAY(...) do { if (w.n < 160) { if (w.n) sadd(&w, "; "); sadd(&w, __VA_ARGS__); } } while (0)
	if (ko == 0 || (ko > 0 && fa_factory(O, ko))) goto out;   /* (the first accounts: nothing to protect yet) */
	if (ko < 0 || kn < 0) { need = 1; FA_SAY("more than %d accounts", FA_MAX); goto out; }
	if (!nu) { need = 1; FA_SAY("remove every account"); goto out; }
	for (int j = 0; j < kn && !unm[0]; j++) {
		int was = !N[j].h || !*N[j].h; for (int i = 0; i < ko && !was; i++) was = O[i].h && !strcmp(O[i].h, N[j].h);
		if (!was && !newpw_known(N[j].h)) snprintf(unm, un, "%.40s", N[j].n && *N[j].n ? N[j].n : "?");
	}
	/* the same account before and after: by its id; then, where one has no id of its own (accounts from before ids), by the same
	   password hash, then by the same name */
	for (int i = 0; i < ko; i++) for (int j = 0; j < kn; j++)
		if (!O[i].pair && !N[j].pair && O[i].xid && N[j].xid && !strcmp(O[i].id, N[j].id)) { O[i].pair = j + 1; N[j].pair = i + 1; }
	for (int i = 0; i < ko; i++) for (int j = 0; j < kn; j++)
		if (!O[i].pair && !N[j].pair && (!O[i].xid || !N[j].xid) && O[i].h && *O[i].h && fa_same(O[i].h, N[j].h)) { O[i].pair = j + 1; N[j].pair = i + 1; }
	for (int i = 0; i < ko; i++) for (int j = 0; j < kn; j++)
		if (!O[i].pair && !N[j].pair && !O[i].xid && !N[j].xid && O[i].n && N[j].n && !strcasecmp(O[i].n, N[j].n)) { O[i].pair = j + 1; N[j].pair = i + 1; }
	for (int i = 0; i < ko; i++) {
		if (!O[i].pair) { need = 1; FA_SAY("remove the account %.40s", O[i].n ? O[i].n : "?"); continue; }
		fa_acct *b = &N[O[i].pair - 1];
		/* (roles as the page reads them: an administrator or not, base_v24.html loadUser) */
		if (fa_admin(O[i].r) != fa_admin(b->r)) { need = 1; FA_SAY("make %.40s %s", O[i].n ? O[i].n : "?", fa_admin(b->r) ? "an administrator" : "a standard account"); }
		if (!fa_same(O[i].h, b->h)) { owns++; fa_safe(O[i].id, own); FA_SAY("change the password of %.40s", O[i].n ? O[i].n : "?"); }
	}
	for (int j = 0; j < kn; j++) if (!N[j].pair) { need = 1; FA_SAY("make the account %.40s%s", N[j].n ? N[j].n : "?", fa_same(N[j].r, "admin") ? " (an administrator)" : ""); }
	if (!need && owns > 1) need = 1;
	else if (!need && owns == 1) need = 2;
out:
#undef FA_SAY
	if (need != 2) own[0] = 0;
	if (w.n) { w.b[0] = (char)toupper((unsigned char)w.b[0]); snprintf(why, wn, "%s", w.b); }
	free(w.b); fa_free(O, ko > 0 ? ko : 0); fa_free(N, kn > 0 ? kn : 0); return need;
}
/* An lsync that changes the copy's record: OD the copy's data now (NULL: none), NV the new bd95user's value as sent (NULL: removed).
   1: keep it; 0: hold the record as it was (fname, 40 bytes, the permission it needs; why, what it would have changed; fresh_short: the
   length of a new password is what it was held for, which no permission changes). */
static int fresh_short;
static int fresh_acct(struct req *r, const char *od, const char *nv, char *fname, char *why, size_t wn)
{
	fname[0] = why[0] = 0; fresh_short = 0;
	const char *ov = od ? dj_get(od, "bd95user") : NULL;
	if (ov && nv) { const char *oe = dj_end(ov, 0), *ne = dj_end(nv, 0); if (oe && ne && oe - ov == ne - nv && !memcmp(ov, nv, oe - ov)) return 1; }
	if (!ov && !nv) return 1;
	char *ou = ov ? dj_str(ov) : NULL, *nu = nv ? dj_str(nv) : NULL, own[100], unm[60];
	if (nv && !nu) { free(ou); snprintf(why, wn, "The accounts' record sent is not one"); snprintf(fname, 40, "accounts/change"); health_add("security", "a change to the accounts was not kept: its record was not a record"); return 0; }
	int need = fa_need(ou, nu, own, why, wn, unm, sizeof unm);
	if (ou) explicit_bzero(ou, strlen(ou));
	if (nu) explicit_bzero(nu, strlen(nu));
	free(ou); free(nu);
	if (!need || (!fresh_on() && !unm[0])) return 1;
	snprintf(fname, 40, "%s", need == 1 ? "accounts/change" : "accounts/own");
	const char *wrong = "no permission came with it";
	if (r->fresh[0]) {
		char nm[100], who[100]; int t = fresh_take_any(r->fresh, nm, who);
		if (!t && !strcmp(nm, "accounts/restore")) { health_add("security", "the accounts were replaced with a backup's (%.200s), allowed by %.80s", why, who); return 1; }
		if (!t && !unm[0] && (!strcmp(nm, "accounts/change") || (need == 2 && !strcmp(nm, "accounts/own") && !strcmp(who, own)))) {
			health_add("security", "the accounts were changed (%.200s), allowed by %.80s", why, who); return 1;
		}
		wrong = t == 1 ? "the permission it carried had ended (it lasts 2 minutes)" : t < 0 ? "the permission it carried is not one rudolfd gave (or was used already)" :
			!strcmp(nm, "accounts/own") ? (need == 2 ? "the permission it carried was for another account's own password" : "the permission it carried was for an account's own password, not an administrator's") :
			"the permission it carried was given for another request";
	}
	if (unm[0]) {
		fresh_short = 1; health_add("security", "a change to the accounts was not kept (%.200s): the new password of %.40s was not shown to be at least %d characters long", why, unm, PW_MIN);
		return 0;
	}
	health_add("security", "a change to the accounts was not kept (%.200s): %s", why, wrong);
	return 0;
}
/* the answer to an lsync whose record was held */
static void fresh_acct_reply(struct req *r, double gen, const char *fname, const char *why)
{
	const fresh_ent *e = fresh_find(fname);
	str s = {0}; sadd(&s, "{\"ok\":true,\"message\":\"saved; the change to the accounts was not kept: an administrator must allow it\",\"gen\":%.0f,\"held\":true,%s\"fresh\":", gen, fresh_short ? "\"short\":true," : "");
	sjson(&s, fname); sadd(&s, ",\"why\":"); sjson(&s, why[0] ? why : e ? e->what : fname); sadd(&s, "}"); reply_json(r->fd, &s);
}
static void api_fresh(struct req *r, const char *w, int post)
{
	if (!strcmp(w, "switch")) {
		if (!post) { str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"pwmin\":%d}", fresh_on() ? "true" : "false", PW_MIN); reply_json(r->fd, &s); return; }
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
		if (!strcmp(f, "accounts/own")) { fresh_grant_own(r); return; }
		char *n = dbody_field(r, "n"), *pw = dbody_field(r, "p"), why[200] = "";
		int adm = n && pw ? desk_admin_check(n, pw, why, sizeof why) : 403; dfree_secret(pw);
		if (adm) { free(n); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		fresh_reply_grant(r, f, n); free(n); return;
	}
	reply_err(r->fd, 404, "unknown API");
}
