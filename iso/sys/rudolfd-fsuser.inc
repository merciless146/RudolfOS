/* (included by rudolfd.c, after rudolfd-shares.inc: not built on its own, hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20,
 * item 2): "This computer", read as the account's own user.
 * rudolfd's file requests (fs/...: File Explorer, Emu's library, the transfers, the Linux apps' folders, the network shares) were
 * done as root and checked only by path. Now each one is done AS A LINUX USER, never as root, so the files' own permissions decide:
 *   - the signed-in account's user (acctUID, rudolfd-users.inc) for its home (/home/acctUID, its encrypted folder), the drives,
 *     its network shares and the system's folders; the desktop's user (rudolf, 1000) with nobody signed in or Guest, and for the
 *     desktop's own shared folders (/home/rudolf/Documents, Pictures, Downloads, Games) when they are not the account's (an
 *     account's own folder bound there is reached as the account, through its home);
 *   - another account's folder only for an administrator, after the administrator prompt (fs/admit, its password checked here),
 *     READ ONLY, as THAT account's user, for the window that asked (its permission, a one-time-made answer the window keeps and
 *     sends as grant=, ends with fs/admit-end, the session, or 8 hours), and never while its encrypted folder is locked; a standard
 *     account and Guest never.
 * Each request is a process of its own (main's fork), so the change of user is for good: setgroups, setresgid, setresuid, with the
 * account's own groups read from /etc here (no NSS), after rudolfd's token is wiped and rudolf-rootd's descriptor closed in it, and
 * with the process kept undumpable (no program of that user can attach to it). A copy between two users' folders opens its source as
 * the source's user first (setfsuid/setfsgid, while still able to), then becomes the destination's user for good.
 *
 * Where (a "zone": lexical, from the path asked; then checked again on what was really opened):
 *   the home (rw) · the shared folders (rw) · /media (rw) · the account's open shares (rw) · /usr, /etc, /opt and Debian's
 *   /persist/debian/{usr,opt,etc} (read only) · the apps' folders (Flathub's, the desktop's Wine: read only; Debian's programs and Rudolf OS's own files are in /usr and Debian's) · another account's folder (read
 *   only, with grant=) · "/" (listed: the zones' top folders).
 * Never, whoever asks, by any path, link, ".." or second mount: rudolfd's run folder (its state, the X cookie, the keys of the
 * homes), /persist/etc's records, the accounts' store (/persist/accounts, but for the home and a granted folder), Oracle's encrypted
 * folders, /root, /etc's shadow, gshadow, sudoers and SSH host keys (also Debian's), the desktop user's X cookie, page storage
 * and browser profile, and in every home the keyring (.local/share/keyrings), .rudolf, .ssh, .gnupg, .pki and the X cookies;
 * rudolfd's own names (.rudolf*, *.rudolf-tmp; Downloads' .incoming, .quarantine, .accounts). Checked three ways: the path
 * asked; the path really opened (read back from the descriptor, after every link); and the object and every folder above it by
 * device and inode against the same places stat'ed before the change of user (so the same place mounted again elsewhere, as a
 * drive under /media, is still refused). A refusal of a secret place is written in confine.log (Part 11).
 *
 *   GET  fs/places                           where this account may go: {"who","home","shared","system","debian","drives",
 *                                            "shares","others":[{"id","path","locked"}] (an administrator's only)}
 *   POST fs/admit?acct=ID   body {"n","p"}   an administrator's permission to read ID's folder: {"ok","t":GRANT,"path"}
 *   POST fs/admit-end?grant=GRANT            the window closed: the permission ended
 *   fs/list (hidden=1: dot names too), read, hash, tree, search (drives only, as before), write, mkdir, delete, copy, move: as
 *   before, plus grant=. */
#ifndef FX_DESKTOP_UID
#define FX_DESKTOP_UID 1000
#endif
#define FX_ADMIT RUN "/fs-admit"
#define FX_GRANT_SECS (8 * 3600)
#define FX_MAXGR 32
enum { FZ_NONE, FZ_ROOT, FZ_HOME, FZ_SHARED, FZ_SYS, FZ_MEDIA, FZ_SHARE, FZ_APP, FZ_OTHER };
static const char *const FX_LEGACY[] = { "Documents", "Pictures", "Downloads", "Games", "Desktop", "Music", "Videos", NULL };   /* (/home/rudolf/X) */
static const char *const FX_SYSDIRS[] = { "/usr", "/etc", "/opt", PERSIST "/debian/usr", PERSIST "/debian/opt", PERSIST "/debian/etc", NULL };
static const char *const FX_ETC_DENY[] = { "shadow", "shadow-", "gshadow", "gshadow-", "sudoers", "sudoers.d", "ssh/ssh_host_", NULL };   /* (a name ending in _ is a prefix) */
static const char *const FX_HOME_DENY[] = { ".local/share/keyrings", ".rudolf", ".ssh", ".gnupg", ".pki", ".Xauthority", ".ICEauthority", ".rudolf-ls.json", ".rudolf-browser", NULL };
typedef struct { char acct[80]; int guest, admin; uid_t uid; char home[300], mark[200]; } fx_sess;
typedef struct { int zone, rw; uid_t uid; char root[1100], rel[1100], other[80]; } fx_loc;
typedef struct { uid_t uid; gid_t gid; int ng; gid_t gr[FX_MAXGR]; } fx_id;
typedef struct { dev_t d; ino_t i; } fx_di;
static fx_di fx_D[96], fx_E[24], fx_slash; static int fx_nD, fx_nE;
static char fx_share_roots[16][200]; static int fx_nshare;
static int fx_dropped;   /* (this connection's process is no longer root) */

/* ---- who is signed in */
static int fx_au_moved(const char *id)
{
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX); const au_ent *x = au_find(e, n, id); return x && x->moved;
}
static int fx_is_admin(const char *id)
{
	dls l; if (!id || !*id || !dls_open(&l)) return 0;
	char *list = dls_accounts(&l); int ok = 0;
	for (int i = 0; list && !ok; i++) { const char *a = dj_at(list, i); if (!a) break; char aid[80] = ""; dacct_id(a, aid, sizeof aid);
		if (!strcmp(aid, id)) { char *role = dj_str(dj_get(a, "r")); ok = role && !strcmp(role, "admin"); free(role); break; } }
	free(list); dls_close(&l); return ok;
}
static void fx_session(fx_sess *s)
{
	memset(s, 0, sizeof *s); char id[80]; dlz_sess(id, sizeof id);
	if (!strcmp(id, "guest")) s->guest = 1;
	else if (*id && home_acct_ok(id)) {
		snprintf(s->acct, sizeof s->acct, "%s", id);
		unsigned u = au_uid(id);
		if (u && fx_au_moved(id)) {
			s->uid = u;
			char *ev = slurp(AU_ENV, NULL), want[340], nm[32]; au_name(u, nm, sizeof nm);
			snprintf(want, sizeof want, "\nHOME=%s/%s\n", au_homes, nm);
			struct stat st; char h[300]; snprintf(h, sizeof h, "%s/%s", au_homes, nm);
			if (ev && (strstr(ev, want) || !strncmp(ev, want + 1, strlen(want) - 1)) && !lstat(h, &st) && S_ISDIR(st.st_mode)) snprintf(s->home, sizeof s->home, "%s", h);
			free(ev);
		}
		s->admin = fx_is_admin(id);
		home_sess_mark(s->mark, sizeof s->mark);
	}
	if (!s->uid) s->uid = FX_DESKTOP_UID;
}
/* an account's encrypted folder is open (its key in the kernel), or it is not encrypted at all */
static int fx_unlocked(const char *id)
{
	int d = home_root_fd(id); if (d < 0) return 0;
	unsigned char kid[FSCRYPT_KEY_IDENTIFIER_SIZE]; int p = home_policy_id(d, kid); close(d);
	return p == 0 || (p == 1 && home_key_present(kid));
}

/* ---- the users: /etc's passwd and group read here (no NSS in a confined request) */
static int fx_passwd(uid_t uid, char *name, size_t nn, gid_t *gid)
{
	char p[300]; snprintf(p, sizeof p, "%s/passwd", au_etc); char *c = slurp(p, NULL); int ok = 0; if (!c) return 0;
	char *sv = NULL;
	for (char *l = strtok_r(c, "\n", &sv); l && !ok; l = strtok_r(NULL, "\n", &sv)) {
		char *f[4]; int k = 0; char *q = l; f[k++] = q;
		while (k < 4 && (q = strchr(q, ':'))) { *q++ = 0; f[k++] = q; }
		if (k < 4) continue;
		char *e4 = strchr(f[3], ':'); if (e4) *e4 = 0;
		if ((uid_t)strtoul(f[2], NULL, 10) == uid && *f[0]) { snprintf(name, nn, "%s", f[0]); *gid = (gid_t)strtoul(f[3], NULL, 10); ok = 1; }
	}
	free(c); return ok;
}
static int fx_groups(const char *name, gid_t gid, gid_t *gr, int max)
{
	int n = 0; gr[n++] = gid;
	char p[300]; snprintf(p, sizeof p, "%s/group", au_etc); char *c = slurp(p, NULL); if (!c) return n;
	char *sv = NULL; size_t nl = strlen(name);
	for (char *l = strtok_r(c, "\n", &sv); l && n < max; l = strtok_r(NULL, "\n", &sv)) {
		char *f[4]; int k = 0; char *q = l; f[k++] = q;
		while (k < 4 && (q = strchr(q, ':'))) { *q++ = 0; f[k++] = q; }
		if (k < 4) continue;
		gid_t g = (gid_t)strtoul(f[2], NULL, 10); if (g == 0) continue;   /* (never root's group, whatever /etc says) */
		for (char *m = f[3]; m && *m; ) { char *e = strchr(m, ','); size_t L = e ? (size_t)(e - m) : strlen(m);
			if (L == nl && !strncmp(m, name, nl)) { int dup = 0; for (int i = 0; i < n; i++) if (gr[i] == g) dup = 1; if (!dup) gr[n++] = g; break; }
			m = e ? e + 1 : NULL; }
	}
	free(c); return n;
}
static int fx_ident(uid_t uid, fx_id *o)
{
	memset(o, 0, sizeof *o); if (uid == 0) return -1;
	char nm[64]; gid_t g = 0;
	if (!fx_passwd(uid, nm, sizeof nm, &g)) { o->uid = uid; o->gid = uid; o->ng = 1; o->gr[0] = uid; return 0; }   /* (its own group: as au_install makes it) */
	if (g == 0) return -1;
	o->uid = uid; o->gid = g; o->ng = fx_groups(nm, g, o->gr, FX_MAXGR); return 0;
}
/* for good: this process is that user from now on (and holds nothing of rudolfd's that user could use) */
static int fx_become(const fx_id *x)
{
	explicit_bzero(token, sizeof token);
	if (root_fd >= 0) { close(root_fd); root_fd = -1; }
	if (geteuid() != 0) { fx_dropped = 1; return getuid() == x->uid && geteuid() == x->uid ? 0 : -1; }   /* (rudolfd not root: only as itself) */
	if (setgroups(x->ng, x->gr) || setresgid(x->gid, x->gid, x->gid) || setresuid(x->uid, x->uid, x->uid)) return -1;
	if (getuid() != x->uid || geteuid() != x->uid || getgid() != x->gid || getegid() != x->gid) return -1;
	if (prctl(PR_SET_DUMPABLE, 0, 0, 0, 0)) {}
	fx_dropped = 1; return 0;
}
/* for now (a copy's source): the file system's checks as that user, the process still able to change */
static int fx_setfs(const fx_id *x)
{
	if (geteuid() != 0) return getuid() == x->uid ? 0 : -1;
	if (setgroups(x->ng, x->gr)) return -1;
	setfsgid(x->gid); setfsuid(x->uid);
	return (uid_t)setfsuid((uid_t)-1) == x->uid && (gid_t)setfsgid((gid_t)-1) == x->gid ? 0 : -1;
}

/* ---- paths */
static int fx_path_ok(const char *p)
{
	if (!p || p[0] != '/' || strlen(p) > 1023) return 0;
	for (const unsigned char *c = (const unsigned char *)p; *c; c++) if (*c < 0x20 || *c == 0x7f) return 0;
	if (strstr(p, "//") || strstr(p, "/./") || strstr(p, "/../")) return 0;
	size_t n = strlen(p); if ((n >= 2 && !strcmp(p + n - 2, "/.")) || (n >= 3 && !strcmp(p + n - 3, "/.."))) return 0;
	return 1;
}
/* p is root or below it: the rest after "root/" ("" for root itself), else NULL */
static const char *fx_under(const char *p, const char *root)
{
	size_t l = strlen(root); if (!l || strncmp(p, root, l)) return NULL;
	if (!p[l]) return p + l;
	if (p[l] == '/') return p + l + 1;
	return root[l - 1] == '/' ? p + l : NULL;
}
static int fx_name_ok(const char *n)
{
	size_t L = n ? strlen(n) : 0; if (!L || L > 200 || !strcmp(n, ".") || !strcmp(n, "..") || strchr(n, '/')) return 0;
	for (const unsigned char *c = (const unsigned char *)n; *c; c++) if (*c < 0x20 || *c == 0x7f) return 0;
	return strncmp(n, ".rudolf", 7) && !strstr(n, ".rudolf-tmp");
}
static int fx_same(const char *a, const char *b)
{
	struct stat x, y; return !stat(a, &x) && !stat(b, &y) && x.st_dev == y.st_dev && x.st_ino == y.st_ino;
}
/* an administrator's permission (grant=) for another account's folder: in this session, not ended, and its folder open */
static int fx_hex32(const char *g) { if (!g || strlen(g) != 32) return 0; for (int i = 0; i < 32; i++) if (!isxdigit((unsigned char)g[i]) || isupper((unsigned char)g[i])) return 0; return 1; }
static int fx_grant_ok(const fx_sess *s, const char *g, const char *acct)
{
	if (!s->admin || !*s->mark || !fx_hex32(g) || !home_acct_ok(acct)) return 0;
	char p[200]; snprintf(p, sizeof p, FX_ADMIT "/%s", g); char *c = slurp(p, NULL); if (!c) return 0;
	char id[80] = "", m[200] = ""; long long until = 0; char *l2 = strchr(c, '\n'), *l3 = l2 ? strchr(l2 + 1, '\n') : NULL;
	if (l2 && l3) { *l2 = 0; *l3 = 0; snprintf(id, sizeof id, "%s", c); snprintf(m, sizeof m, "%s", l2 + 1); until = atoll(l3 + 1); }
	free(c);
	return *id && !strcmp(id, acct) && !strcmp(m, s->mark) && until >= (long long)time(NULL);
}
/* which zone a path is in, who acts there and whether it may be changed; why: "admin" when another account's folder needs the prompt */
static int fx_locate(const fx_sess *s, const char *p, const char *grant, fx_loc *L, const char **why)
{
	memset(L, 0, sizeof *L); if (why) *why = NULL;
	const char *r;
	if (!strcmp(p, "/")) { L->zone = FZ_ROOT; L->uid = s->uid; snprintf(L->root, sizeof L->root, "/"); return 0; }
	if ((r = fx_under(p, home_root)) && *r) {
		char id[80]; size_t k = strcspn(r, "/"); if (k >= sizeof id) return -1; memcpy(id, r, k); id[k] = 0;
		if (!home_acct_ok(id) || !strcmp(id, s->acct)) return -1;   /* (the account's own: through its home) */
		unsigned u = au_uid(id);
		if (!u || !s->admin || !grant || !fx_grant_ok(s, grant, id)) { if (why) *why = s->admin && u ? "admin" : NULL; return -1; }
		if (!fx_unlocked(id)) { if (why) *why = "locked"; return -1; }
		L->zone = FZ_OTHER; L->rw = 0; L->uid = u; snprintf(L->other, sizeof L->other, "%s", id);
		snprintf(L->root, sizeof L->root, "%s/%s", home_root, id); snprintf(L->rel, sizeof L->rel, "%s", r[k] ? r + k + 1 : ""); return 0;
	}
	if (*s->home && (r = fx_under(p, s->home))) { L->zone = FZ_HOME; L->rw = 1; L->uid = s->uid; snprintf(L->root, sizeof L->root, "%s", s->home); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
	if ((r = fx_under(p, "/home/rudolf/.wine/drive_c"))) { L->zone = FZ_APP; L->uid = FX_DESKTOP_UID; snprintf(L->root, sizeof L->root, "/home/rudolf/.wine/drive_c"); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
	for (int i = 0; FX_LEGACY[i]; i++) {
		char lr[200]; snprintf(lr, sizeof lr, "/home/rudolf/%s", FX_LEGACY[i]);
		if (!(r = fx_under(p, lr))) continue;
		char hr[400]; snprintf(hr, sizeof hr, "%s/%s", s->home, FX_LEGACY[i]);
		if (*s->home && fx_same(lr, hr)) { L->zone = FZ_HOME; L->rw = 1; L->uid = s->uid; snprintf(L->root, sizeof L->root, "%s", hr); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
		if (i >= 4) return -1;   /* (Desktop, Music and Videos there are only ever the account's own) */
		L->zone = FZ_SHARED; L->rw = 1; L->uid = FX_DESKTOP_UID; snprintf(L->root, sizeof L->root, "%s", lr); snprintf(L->rel, sizeof L->rel, "%s", r); return 0;
	}
	if ((r = fx_under(p, "/media"))) { L->zone = FZ_MEDIA; L->rw = 1; L->uid = s->uid; snprintf(L->root, sizeof L->root, "/media"); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
	if (fx_under(p, SHARES_DIR) && shares_path_ok(p)) {
		char acct[80]; unsigned su = shares_cur(acct, sizeof acct); int rl = snprintf(L->root, sizeof L->root, SHARES_DIR "/%u/", su);
		snprintf(L->root + rl, sizeof L->root - rl, "%.16s", p + rl); L->zone = FZ_SHARE; L->rw = 1; L->uid = su;
		r = fx_under(p, L->root); snprintf(L->rel, sizeof L->rel, "%s", r ? r : ""); return r ? 0 : -1;
	}
	for (int i = 0; FX_SYSDIRS[i]; i++) if ((r = fx_under(p, FX_SYSDIRS[i]))) { L->zone = FZ_SYS; L->uid = s->uid; snprintf(L->root, sizeof L->root, "%s", FX_SYSDIRS[i]); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
	if ((r = fx_under(p, "/var/lib/flatpak/app"))) { L->zone = FZ_APP; L->uid = s->uid; snprintf(L->root, sizeof L->root, "/var/lib/flatpak/app"); snprintf(L->rel, sizeof L->rel, "%s", r); return 0; }
	return -1;
}
/* never, whoever asks (the path given, and the path really opened) */
static int fx_home_denied(const char *rel)
{
	for (int i = 0; FX_HOME_DENY[i]; i++) { const char *x = fx_under(rel, FX_HOME_DENY[i]); if (x) return 1; }
	return 0;
}
static int fx_denied(const fx_sess *s, const char *p, const char *other)
{
	const char *r;
	/* rudolfd's own names, anywhere */
	for (const char *c = p; c; c = strchr(c + 1, '/')) {
		const char *n = c + 1; size_t L = strcspn(n, "/");
		if (L >= 7 && !strncmp(n, ".rudolf", 7)) return 1;
		if (L >= 11 && memmem(n, L, ".rudolf-tmp", 11)) return 1;
		if (c >= p + 10 && !strncmp(c - 10, "/Downloads", 10) && ((L == 9 && !strncmp(n, ".incoming", 9)) || (L == 11 && !strncmp(n, ".quarantine", 11)) || (L == 9 && !strncmp(n, ".accounts", 9)))) return 1;
	}
	int share = 0; for (int i = 0; i < fx_nshare; i++) if (fx_under(p, fx_share_roots[i])) share = 1;
	if (!share && fx_under(p, RUN)) return 1;
	char ow[300]; oweb_root(ow, sizeof ow);
	if (fx_under(p, "/run/user") || fx_under(p, "/root") || fx_under(p, PERSIST "/etc") || fx_under(p, PERSIST "/oracle") || fx_under(p, ow)) return 1;
	if (fx_under(p, home_root) && !(other && *other && (r = fx_under(p, home_root)) && fx_under(r, other))) return 1;
	static const char *const ROOTS[] = { "/etc", PERSIST "/debian/etc", NULL };
	for (int i = 0; ROOTS[i]; i++) if ((r = fx_under(p, ROOTS[i])) && *r)
		for (int k = 0; FX_ETC_DENY[k]; k++) { size_t l = strlen(FX_ETC_DENY[k]);
			if (FX_ETC_DENY[k][l - 1] == '_' ? !strncmp(r, FX_ETC_DENY[k], l) : fx_under(r, FX_ETC_DENY[k]) != NULL) return 1; }
	if ((r = fx_under(p, "/home/rudolf")) && fx_home_denied(r)) return 1;
	if (*s->home && (r = fx_under(p, s->home)) && fx_home_denied(r)) return 1;
	if (other && *other) { char o[400]; snprintf(o, sizeof o, "%s/%s", home_root, other); if ((r = fx_under(p, o)) && fx_home_denied(r)) return 1; }
	return 0;
}
/* the same places by device and inode, stat'ed while still root (rudolfd's run folder is also where the shares are: those, and a
   granted folder inside the accounts' store, stop the climb first) */
static void fx_d_add(fx_di *set, int *n, int max, const char *p)
{
	struct stat st; if (*n < max && !stat(p, &st)) { set[*n].d = st.st_dev; set[*n].i = st.st_ino; (*n)++; }
}
static void fx_d_home(const char *h)
{
	for (int i = 0; FX_HOME_DENY[i]; i++) { char p[600]; snprintf(p, sizeof p, "%s/%s", h, FX_HOME_DENY[i]); fx_d_add(fx_D, &fx_nD, 96, p); }
}
static void fx_prepare(const fx_sess *s, const char *other)
{
	fx_nD = fx_nE = 0;
	const char *A[] = { RUN, "/run/user", PERSIST "/etc", PERSIST "/oracle", home_root, "/root", NULL };
	for (int i = 0; A[i]; i++) fx_d_add(fx_D, &fx_nD, 96, A[i]);
	{ char ow[300]; oweb_root(ow, sizeof ow); fx_d_add(fx_D, &fx_nD, 96, ow); }   /* (Oracle's encrypted folders, beside the homes) */
	static const char *const ROOTS[] = { "/etc", PERSIST "/debian/etc", NULL };
	for (int i = 0; ROOTS[i]; i++) for (int k = 0; FX_ETC_DENY[k]; k++) {
		size_t l = strlen(FX_ETC_DENY[k]); char p[400];
		if (FX_ETC_DENY[k][l - 1] != '_') { snprintf(p, sizeof p, "%s/%s", ROOTS[i], FX_ETC_DENY[k]); fx_d_add(fx_D, &fx_nD, 96, p); continue; }
		const char *sl = strrchr(FX_ETC_DENY[k], '/'); char dir[300]; snprintf(dir, sizeof dir, "%s/%.*s", ROOTS[i], (int)(sl - FX_ETC_DENY[k]), FX_ETC_DENY[k]);
		DIR *d = opendir(dir); struct dirent *e;
		while (d && (e = readdir(d))) if (!strncmp(e->d_name, sl + 1, l - (sl + 1 - FX_ETC_DENY[k]))) { snprintf(p, sizeof p, "%s/%s", dir, e->d_name); fx_d_add(fx_D, &fx_nD, 96, p); }
		if (d) closedir(d);
	}
	fx_d_home("/home/rudolf");
	if (*s->home) fx_d_home(s->home);
	char o[400] = ""; if (other && *other) { snprintf(o, sizeof o, "%s/%s", home_root, other); fx_d_home(o); fx_d_add(fx_E, &fx_nE, 24, o); }
	/* the account's open shares (each a mount of its own under RUN/shares/UID) */
	fx_nshare = 0; { char acct[80]; unsigned su = shares_cur(acct, sizeof acct); char d[200]; snprintf(d, sizeof d, SHARES_DIR "/%u", su);
		DIR *dd = opendir(d); struct dirent *e;
		while (dd && (e = readdir(dd)) && fx_nshare < 16) { if (strlen(e->d_name) != 16) continue; char p[300]; snprintf(p, sizeof p, "%s/%s", d, e->d_name);
			if (!shares_path_ok(p)) continue;
			snprintf(fx_share_roots[fx_nshare++], sizeof fx_share_roots[0], "%s", p); fx_d_add(fx_E, &fx_nE, 24, p); }
		if (dd) closedir(dd); }
	struct stat st; if (!stat("/", &st)) { fx_slash.d = st.st_dev; fx_slash.i = st.st_ino; }
}
static int fx_in(const fx_di *set, int n, const struct stat *st) { for (int i = 0; i < n; i++) if (set[i].d == st->st_dev && set[i].i == st->st_ino) return 1; return 0; }
/* a folder (any descriptor of it): it and every folder above it, up to / or a share or granted folder, none of the never-places */
static int fx_climb_ok(int dfd)
{
	int cur = openat(dfd, ".", O_PATH | O_DIRECTORY | O_CLOEXEC); if (cur < 0) return 0;
	for (int k = 0; k < 512; k++) {
		struct stat st; if (fstat(cur, &st)) break;
		if (fx_in(fx_E, fx_nE, &st)) { close(cur); return 1; }
		if (fx_in(fx_D, fx_nD, &st)) break;
		if (st.st_dev == fx_slash.d && st.st_ino == fx_slash.i) { close(cur); return 1; }
		int up = openat(cur, "..", O_PATH | O_DIRECTORY | O_CLOEXEC); close(cur); if (up < 0) return 0;
		struct stat u2; if (fstat(up, &u2) || (u2.st_dev == st.st_dev && u2.st_ino == st.st_ino)) { close(up); return 0; }   /* (a root that is not /: another root, refused) */
		cur = up;
	}
	close(cur); return 0;
}
/* the path a descriptor really is (every link followed), from /proc/self/fd (allowed to the process itself, undumpable or not) */
static int fx_fdpath(int fd, char *o, size_t n)
{
	char l[64]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd);
	ssize_t k = readlink(l, o, n - 1); if (k <= 0 || (size_t)k >= n - 1) return -1;
	o[k] = 0; if (o[0] != '/' || strstr(o, " (deleted)")) return -1;
	return 0;
}
/* what was opened (a folder, or a file with the folder holding it) is where it should be: in a zone that allows the request, no
   never-place by its path or by device and inode, and the same object as checked. real: its path, for the answer's checks */
static int fx_obj_ok(const fx_sess *s, const fx_loc *L, int fd, int write, char *real, size_t rn)
{
	struct stat st; if (fstat(fd, &st) || fx_in(fx_D, fx_nD, &st)) return 0;
	if (fx_fdpath(fd, real, rn)) return 0;
	fx_loc R; const char *why; if (fx_locate(s, real, L->zone == FZ_OTHER ? "-" : NULL, &R, &why)) {
		/* (another account's folder: its permission was checked for the path asked; what was opened must be inside the same one) */
		const char *r = L->zone == FZ_OTHER ? fx_under(real, home_root) : NULL;
		if (!r || strncmp(r, L->other, strlen(L->other)) || (r[strlen(L->other)] && r[strlen(L->other)] != '/')) return 0;
		R.zone = FZ_OTHER; R.rw = 0;
	}
	if (R.zone == FZ_ROOT || (write && !R.rw) || (R.zone == FZ_OTHER) != (L->zone == FZ_OTHER)) return 0;
	if (fx_denied(s, real, L->zone == FZ_OTHER ? L->other : NULL)) return 0;
	if (S_ISDIR(st.st_mode)) return fx_climb_ok(fd);
	char par[1100]; snprintf(par, sizeof par, "%s", real); char *sl = strrchr(par, '/'); if (!sl) return 0;
	const char *base = sl + 1; char b2[256]; snprintf(b2, sizeof b2, "%s", base); if (sl == par) sl[1] = 0; else *sl = 0;
	int pd = open(par, O_PATH | O_DIRECTORY | O_CLOEXEC); if (pd < 0) return 0;
	struct stat x; int same = !fstatat(pd, b2, &x, AT_SYMLINK_NOFOLLOW) && x.st_dev == st.st_dev && x.st_ino == st.st_ino;
	int ok = same && fx_climb_ok(pd); close(pd); return ok;
}

/* ---- answers */
static void fx_err(struct req *r, int code, const char *m, const char *why)
{
	str s = {0}; sadd(&s, "{\"ok\":false,\"error\":"); sjson(&s, m); if (why) { sadd(&s, ",\"why\":"); sjson(&s, why); } sadd(&s, "}");
	reply(r->fd, code, "application/json", s.b, s.n, NULL); free(s.b);
}
static void fx_refused_note(const char *op, const char *what)
{
	confine_note("fs/%s: %s refused (never reachable)", op, what);
}
static const char *fx_zone_name(int z)
{
	switch (z) { case FZ_HOME: return "home"; case FZ_SHARED: return "shared"; case FZ_SYS: return "system"; case FZ_MEDIA: return "drive";
		case FZ_SHARE: return "share"; case FZ_APP: return "app"; case FZ_OTHER: return "other"; case FZ_ROOT: return "computer"; }
	return "none";
}

/* GET fs/places */
static void fx_places(struct req *r)
{
	fx_sess s; fx_session(&s); str j = {0}; char nm[32]; au_name(s.uid, nm, sizeof nm);
	sadd(&j, "{\"ok\":true,\"who\":{\"account\":"); sjson(&j, s.acct); sadd(&j, ",\"guest\":%s,\"admin\":%s,\"uid\":%u,\"user\":", s.guest ? "true" : "false", s.admin ? "true" : "false", (unsigned)s.uid);
	sjson(&j, s.uid == FX_DESKTOP_UID ? "rudolf" : nm); sadd(&j, "},\"home\":"); sjson(&j, s.home);
	sadd(&j, ",\"shared\":["); int k = 0;
	for (int i = 0; FX_LEGACY[i] && i < 4; i++) { char p[200]; snprintf(p, sizeof p, "/home/rudolf/%s", FX_LEGACY[i]); struct stat st; if (stat(p, &st)) continue; sadd(&j, "%s", k++ ? "," : ""); sjson(&j, p); }
	sadd(&j, "],\"system\":["); k = 0;
	for (int i = 0; i < 3; i++) { struct stat st; if (stat(FX_SYSDIRS[i], &st)) continue; sadd(&j, "%s", k++ ? "," : ""); sjson(&j, FX_SYSDIRS[i]); }
	sadd(&j, "],\"debian\":["); k = 0;
	for (int i = 3; FX_SYSDIRS[i]; i++) { struct stat st; if (stat(FX_SYSDIRS[i], &st)) continue; sadd(&j, "%s", k++ ? "," : ""); sjson(&j, FX_SYSDIRS[i]); }
	sadd(&j, "],\"drives\":\"/media\",\"shares\":["); k = 0;
	{ char acct[80]; unsigned su = shares_cur(acct, sizeof acct); char d[200]; snprintf(d, sizeof d, SHARES_DIR "/%u", su); DIR *dd = opendir(d); struct dirent *e;
	  while (dd && (e = readdir(dd))) { if (strlen(e->d_name) != 16) continue; char p[300]; snprintf(p, sizeof p, "%s/%s", d, e->d_name); if (!shares_path_ok(p)) continue; sadd(&j, "%s", k++ ? "," : ""); sjson(&j, p); }
	  if (dd) closedir(dd); }
	sadd(&j, "],\"others\":["); k = 0;
	if (s.admin) {
		DIR *d = opendir(home_root); struct dirent *e;
		while (d && (e = readdir(d))) {
			if (!home_acct_ok(e->d_name) || !strcmp(e->d_name, s.acct) || !au_uid(e->d_name)) continue;
			char p[400]; snprintf(p, sizeof p, "%s/%s", home_root, e->d_name);
			sadd(&j, "%s{\"id\":", k++ ? "," : ""); sjson(&j, e->d_name); sadd(&j, ",\"path\":"); sjson(&j, p); sadd(&j, ",\"locked\":%s}", fx_unlocked(e->d_name) ? "false" : "true");
		}
		if (d) closedir(d);
	}
	sadd(&j, "]}"); reply_json(r->fd, &j);
}
/* POST fs/admit?acct=ID  body {"n","p"}: the administrator signed in, its password checked here; ID's folder, read only, for the
   window that asked (the answer is its own), until fs/admit-end, the session's end, or 8 hours. Never a locked folder. */
static void fx_admit(struct req *r)
{
	fx_sess s; fx_session(&s); const char *acct = qparam(r->query, "acct");
	if (s.guest) { fx_err(r, 403, "Guest cannot open another account's folder", NULL); return; }
	if (!*s.acct || !*s.mark) { fx_err(r, 409, "nobody is signed in", NULL); return; }
	if (!acct || !home_acct_ok(acct)) { fx_err(r, 400, "which account?", NULL); return; }
	if (!strcmp(acct, s.acct)) { fx_err(r, 400, "that is your own folder", NULL); return; }
	int rt = home_root_fd(acct); if (rt < 0 || !au_uid(acct)) { if (rt >= 0) close(rt); fx_err(r, 404, "no folder for that account", NULL); return; } close(rt);
	char *n = r->body && r->blen ? dj_str(dj_get(r->body, "n")) : NULL, *pw = r->body && r->blen ? dj_str(dj_get(r->body, "p")) : NULL, why[200] = "";
	int adm = n && pw ? desk_admin_check(n, pw, why, sizeof why) : 403;
	if (pw) { explicit_bzero(pw, strlen(pw)); free(pw); }
	if (adm) { free(n); fx_err(r, adm, why[0] ? why : "only an administrator can do this", "admin"); return; }
	if (!home_sess_is_admin(n, s.mark)) { free(n); fx_err(r, 403, "only the administrator who is signed in can open another account's folder", "admin"); return; }
	if (!fx_unlocked(acct)) { free(n); fx_err(r, 423, "that account's folder is locked: it opens when its owner signs in", "locked"); return; }
	/* (the ended and the old ones cleared first; at most 32 kept) */
	mkdir(FX_ADMIT, 0700); if (chmod(FX_ADMIT, 0700)) {}
	{ DIR *d = opendir(FX_ADMIT); struct dirent *e; int kept = 0;
	  while (d && (e = readdir(d))) { if (!fx_hex32(e->d_name)) continue; char p[200]; snprintf(p, sizeof p, FX_ADMIT "/%s", e->d_name); char *c = slurp(p, NULL); char *l2 = c ? strchr(c, '\n') : NULL, *l3 = l2 ? strchr(l2 + 1, '\n') : NULL;
		int live_ = l3 && atoll(l3 + 1) >= (long long)time(NULL) && !strncmp(l2 + 1, s.mark, strlen(s.mark)) && l3 - l2 - 1 == (long)strlen(s.mark);
		free(c); if (!live_) unlink(p); else kept++; }
	  if (d) closedir(d);
	  if (kept >= 32) { free(n); fx_err(r, 429, "too many folders are open: close some windows first", NULL); return; } }
	unsigned char b[16]; char hx[33], p[200], l[400];
	if (getrandom(b, sizeof b, 0) != (ssize_t)sizeof b) { free(n); fx_err(r, 500, "no answer could be made", NULL); return; }
	for (int i = 0; i < 16; i++) sprintf(hx + 2 * i, "%02x", b[i]);
	explicit_bzero(b, sizeof b);
	snprintf(p, sizeof p, FX_ADMIT "/%s", hx); snprintf(l, sizeof l, "%s\n%s\n%lld\n", acct, s.mark, (long long)time(NULL) + FX_GRANT_SECS);
	int f = open(p, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600), bad = f < 0 || write(f, l, strlen(l)) != (ssize_t)strlen(l);
	if (f >= 0) close(f);
	if (bad) { unlink(p); explicit_bzero(hx, sizeof hx); free(n); fx_err(r, 500, "no answer could be made", NULL); return; }
	health_add("security", "the administrator %.100s opened the account %.80s's folder in File Explorer, read only (signed in: %.80s)", n, acct, s.acct); free(n);
	str j = {0}; sadd(&j, "{\"ok\":true,\"t\":\"%s\",\"path\":", hx); explicit_bzero(hx, sizeof hx);
	char rp[400]; snprintf(rp, sizeof rp, "%s/%s", home_root, acct); sjson(&j, rp); sadd(&j, "}"); reply_json(r->fd, &j);
}
static void fx_admit_end(struct req *r)
{
	const char *g = qparam(r->query, "grant");
	if (!fx_hex32(g)) { fx_err(r, 400, "which permission?", NULL); return; }
	char p[200]; snprintf(p, sizeof p, FX_ADMIT "/%s", g); unlink(p); reply_ok(r->fd, "ended");
}

/* ---- the requests, as the user */
static void fx_split(const char *rel, char *par, size_t pn, char *base, size_t bn)
{
	const char *sl = strrchr(rel, '/');
	const char *b = sl ? sl + 1 : rel;
	if (sl) snprintf(par, pn, "%.*s", (int)(sl - rel), rel); else snprintf(par, pn, ".");
	if (strlen(b) >= bn) base[0] = 0; else snprintf(base, bn, "%s", b);   /* (too long: no name, refused, never cut) */
}
/* the zone's top folder, opened while still root (no link at its last name: a top folder made a link by its owner is refused) */
static int fx_root_open(const fx_loc *L) { return open(L->root, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); }
/* a folder holding the request's last name, checked; base: the name. -1 with *code set */
static int fx_parent(const fx_sess *s, const fx_loc *L, int rootfd, int write, char *base, size_t bn, int *code)
{
	char par[1100]; fx_split(L->rel, par, sizeof par, base, bn);
	if (!*L->rel || !fx_name_ok(base)) { *code = 400; return -1; }
	int pd = openat(rootfd, par, O_PATH | O_DIRECTORY | O_CLOEXEC); if (pd < 0) { *code = errno == EACCES ? 403 : 404; return -1; }
	char real[1100]; if (!fx_obj_ok(s, L, pd, write, real, sizeof real)) { close(pd); *code = 403; return -1; }
	char full[1400]; snprintf(full, sizeof full, "%s/%s", strcmp(real, "/") ? real : "", base);
	if (fx_denied(s, full, L->zone == FZ_OTHER ? L->other : NULL)) { close(pd); *code = 403; return -1; }
	return pd;
}
static int fx_entry_hidden(const char *n) { return !strncmp(n, ".rudolf", 7) || strstr(n, ".rudolf-tmp") != NULL; }
static void fx_list(struct req *r, const fx_sess *s, const fx_loc *L, int rootfd)
{
	const char *hd = qparam(r->query, "hidden"); int hidden = hd && !strcmp(hd, "1");
	int d = openat(rootfd, *L->rel ? L->rel : ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); char real[1100];
	if (d < 0) { reply_err(r->fd, errno == EACCES ? 403 : 404, errno == EACCES ? "you may not open this folder" : "no such folder"); return; }
	if (!fx_obj_ok(s, L, d, 0, real, sizeof real)) { close(d); fx_refused_note("list", fx_zone_name(L->zone)); reply_err(r->fd, 403, "not reachable"); return; }
	int d2 = dup(d); DIR *dd = d2 >= 0 ? fdopendir(d2) : NULL; if (!dd) { if (d2 >= 0) close(d2); close(d); reply_err(r->fd, 500, "could not read the folder"); return; }
	str j = {0}; sadd(&j, "{\"ok\":true,\"items\":["); int first = 1; struct dirent *e;
	while ((e = readdir(dd))) {
		const char *nm = e->d_name;
		if (!strcmp(nm, ".") || !strcmp(nm, "..") || fx_entry_hidden(nm) || (nm[0] == '.' && !hidden)) continue;
		char full[1400]; snprintf(full, sizeof full, "%s/%s", strcmp(real, "/") ? real : "", nm);
		struct stat ls, st; if (fstatat(d, nm, &ls, AT_SYMLINK_NOFOLLOW)) continue;
		if (fx_in(fx_D, fx_nD, &ls) || fx_denied(s, full, L->zone == FZ_OTHER ? L->other : NULL)) continue;   /* (never listed) */
		int bad = fstatat(d, nm, &st, 0) != 0 || fx_in(fx_D, fx_nD, &st);
		if (!bad && S_ISLNK(ls.st_mode)) {   /* (a link: where it leads checked as a request for it would be; a never-place: shown as a link, nothing of it) */
			int lf = openat(d, nm, O_PATH | O_CLOEXEC); char lr[1100];
			bad = lf < 0 || !fx_obj_ok(s, L, lf, 0, lr, sizeof lr); if (lf >= 0) close(lf);
		}
		sadd(&j, "%s{\"name\":", first ? "" : ","); sjson(&j, nm); first = 0;
		if (bad) { sadd(&j, ",\"dir\":%s,\"size\":0,\"mtime\":0,\"bad\":\"%s\"}", e->d_type == DT_DIR ? "true" : "false", S_ISLNK(ls.st_mode) ? "link" : "unreadable"); continue; }
		sadd(&j, ",\"dir\":%s,\"size\":%lld,\"mtime\":%lld", S_ISDIR(st.st_mode) ? "true" : "false", (long long)st.st_size, (long long)st.st_mtime * 1000);
		if (hidden && nm[0] == '.') sadd(&j, ",\"hidden\":true");
		sadd(&j, "}");
	}
	closedir(dd); close(d);
	sadd(&j, "],\"zone\":\"%s\",\"readonly\":%s}", fx_zone_name(L->zone), L->rw ? "false" : "true"); reply_json(r->fd, &j);
}
/* "/": the zones' top folders */
static void fx_list_root(struct req *r, const fx_sess *s)
{
	str j = {0}; sadd(&j, "{\"ok\":true,\"items\":["); int k = 0;
	static const char *const T[] = { "etc", "media", "opt", "usr", NULL };
	for (int i = 0; T[i]; i++) { char p[40]; snprintf(p, sizeof p, "/%s", T[i]); struct stat st; if (stat(p, &st) || !S_ISDIR(st.st_mode)) continue;
		sadd(&j, "%s{\"name\":\"%s\",\"dir\":true,\"size\":0,\"mtime\":%lld}", k++ ? "," : "", T[i], (long long)st.st_mtime * 1000); }
	sadd(&j, "],\"zone\":\"computer\",\"readonly\":true,\"home\":"); sjson(&j, s->home); sadd(&j, "}"); reply_json(r->fd, &j);
}
static int fx_open_file(const fx_sess *s, const fx_loc *L, int rootfd, struct stat *st, int nofollow, int *code)
{
	if (!*L->rel) { *code = 400; return -1; }
	int f = openat(rootfd, L->rel, O_RDONLY | O_NONBLOCK | O_NOCTTY | O_CLOEXEC | (nofollow ? O_NOFOLLOW : 0)); char real[1100];
	if (f < 0) { *code = errno == EACCES ? 403 : 404; return -1; }
	if (fstat(f, st) || !S_ISREG(st->st_mode)) { close(f); *code = 404; return -1; }
	if (!fx_obj_ok(s, L, f, 0, real, sizeof real)) { close(f); *code = 403; return -1; }
	int fl = fcntl(f, F_GETFL); if (fl >= 0) fcntl(f, F_SETFL, fl & ~O_NONBLOCK);
	return f;
}
/* every file and folder below (tree: all, for keeping C: in step; search: names with q, 3 levels, 2,000 looked at): by
   descriptor, no link followed, no dot name, no never-place */
static void fx_walk(struct req *r, const fx_sess *s, const fx_loc *L, int rootfd, int search)
{
	const char *qq = search ? qparam(r->query, "q") : NULL; char lq[256] = "";
	if (search) { if (!qq || !*qq || strlen(qq) > 200) { reply_err(r->fd, 400, "what to look for?"); return; } size_t ql = strlen(qq); for (size_t i = 0; i <= ql; i++) lq[i] = tolower((unsigned char)qq[i]); }
	int top = openat(rootfd, *L->rel ? L->rel : ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); char real[1100];
	if (top < 0) { if (search) reply_err(r->fd, 404, "no such folder"); else { str j = {0}; sadd(&j, "{\"ok\":true,\"items\":[]}"); reply_json(r->fd, &j); } return; }
	if (!fx_obj_ok(s, L, top, 0, real, sizeof real)) { close(top); fx_refused_note(search ? "search" : "tree", fx_zone_name(L->zone)); reply_err(r->fd, 403, "not reachable"); return; }
	struct { int fd; char rel[1100]; int depth; } *stk = calloc(64, sizeof *stk); int sp = 0, n = 0, seen = 0, cut = 0;
	str j = {0}; sadd(&j, "{\"ok\":true,\"items\":[");
	stk[sp].fd = top; stk[sp].rel[0] = 0; stk[sp++].depth = 0;
	int maxn = search ? 1000 : 20000;
	while (sp && !cut) {
		sp--; int fd = stk[sp].fd, dp = stk[sp].depth; char rel[1100]; snprintf(rel, sizeof rel, "%s", stk[sp].rel);
		int d2 = dup(fd); DIR *dd = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e;
		while (dd && (e = readdir(dd))) {
			if (e->d_name[0] == '.' || strstr(e->d_name, ".rudolf-tmp")) continue;
			if (search && ++seen > 2000) { cut = 1; break; }
			if (!search && n >= maxn) break;
			struct stat st; if (fstatat(fd, e->d_name, &st, AT_SYMLINK_NOFOLLOW) || S_ISLNK(st.st_mode) || fx_in(fx_D, fx_nD, &st)) continue;
			char p[1400]; snprintf(p, sizeof p, "%s%s%s", rel, *rel ? "/" : "", e->d_name);
			char full[2600]; snprintf(full, sizeof full, "%s/%s", strcmp(real, "/") ? real : "", p);
			if (fx_denied(s, full, L->zone == FZ_OTHER ? L->other : NULL)) continue;
			int isd = S_ISDIR(st.st_mode), match = 1;
			if (search) { char ln[256]; size_t l = strlen(e->d_name); if (l > 255) l = 255; for (size_t i = 0; i < l; i++) ln[i] = tolower((unsigned char)e->d_name[i]); ln[l] = 0; match = strstr(ln, lq) != NULL; }
			if (match && n < maxn) { sadd(&j, "%s{\"p\":", n ? "," : ""); sjson(&j, p);
				sadd(&j, ",\"dir\":%s,\"size\":%lld,\"mtime\":%lld}", isd ? "true" : "false", (long long)st.st_size, (long long)st.st_mtim.tv_sec * 1000 + st.st_mtim.tv_nsec / 1000000); n++; }
			if (isd && sp < 64 && (!search || dp < 3) && strlen(p) < 1090) {
				int c = openat(fd, e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
				if (c >= 0) { stk[sp].fd = c; snprintf(stk[sp].rel, sizeof stk[sp].rel, "%s", p); stk[sp++].depth = dp + 1; }
			}
		}
		if (dd) closedir(dd); else if (d2 >= 0) close(d2);
		close(fd);
	}
	while (sp) close(stk[--sp].fd);
	free(stk);
	if (search) sadd(&j, "],\"seen\":%d,\"truncated\":%s}", seen > 2000 ? 2000 : seen, cut ? "true" : "false"); else sadd(&j, "]}");
	reply_json(r->fd, &j);
}
static void fx_write(struct req *r, const fx_sess *s, const fx_loc *L, int rootfd)
{
	char base[256]; int code = 0; int pd = fx_parent(s, L, rootfd, 1, base, sizeof base, &code);
	if (pd < 0) { reply_err(r->fd, code, code == 403 ? "you may not write here" : code == 400 ? "a file's name, please" : "no such folder"); return; }
	char tmp[300]; snprintf(tmp, sizeof tmp, "%s.rudolf-tmp", base);
	const char *pt = qparam(r->query, "part"), *fin = qparam(r->query, "final");
	long long off = pt ? atoll(pt) : 0;
	int f = openat(pd, tmp, O_WRONLY | O_CREAT | (pt && off ? O_APPEND : O_TRUNC) | O_NOFOLLOW | O_CLOEXEC, 0644);
	if (f < 0) { int e = errno; close(pd); reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 500, e == EACCES || e == EPERM ? "you may not write here" : "cannot write here (read-only drive?)"); return; }
	struct stat ts; if (fstat(f, &ts) || !S_ISREG(ts.st_mode)) { close(f); close(pd); reply_err(r->fd, 409, "something else has that name"); return; }
	if (pt && ts.st_size != off) { close(f); close(pd); reply_err(r->fd, 409, "a piece is missing: start again"); return; }
	ssize_t w = r->blen ? write(f, r->body, r->blen) : 0;
	if (pt && !(fin && !strcmp(fin, "1"))) { int e = errno; close(f);
		if (w != (ssize_t)r->blen) { unlinkat(pd, tmp, 0); close(pd); reply_err(r->fd, 500, e == ENOSPC ? "write failed (drive full?)" : "write failed"); return; }
		close(pd); str s2 = {0}; sadd(&s2, "{\"ok\":true,\"message\":\"piece\",\"size\":%lld}", off + (long long)r->blen); reply_json(r->fd, &s2); return; }
	const char *mt = qparam(r->query, "mtime");
	int bad = w != (ssize_t)r->blen || fsync(f);
	if (!bad && mt && atoll(mt) > 0) { struct timespec t2[2] = {{atoll(mt) / 1000, (atoll(mt) % 1000) * 1000000}, {atoll(mt) / 1000, (atoll(mt) % 1000) * 1000000}}; futimens(f, t2); }
	close(f);
	if (bad || renameat(pd, tmp, pd, base)) { unlinkat(pd, tmp, 0); close(pd); reply_err(r->fd, 500, "write failed (drive full?)"); return; }
	struct stat st2; str s2 = {0};
	if (!fstatat(pd, base, &st2, AT_SYMLINK_NOFOLLOW)) { sadd(&s2, "{\"ok\":true,\"message\":\"saved\",\"mtime\":%lld,\"size\":%lld}", (long long)st2.st_mtim.tv_sec * 1000 + st2.st_mtim.tv_nsec / 1000000, (long long)st2.st_size); close(pd); reply_json(r->fd, &s2); }
	else { close(pd); reply_ok(r->fd, "saved"); }
}
static void fx_hash(struct req *r, const fx_sess *s, const fx_loc *L, int rootfd)
{
	struct stat st; int code = 0, f = fx_open_file(s, L, rootfd, &st, 1, &code);   /* (as before: a link's own name is not a file to check) */
	if (f < 0) { reply_err(r->fd, code == 403 ? 403 : 404, code == 403 ? "not reachable" : "not found"); return; }
	dsha256 h; dsha256_init(&h); static uint8_t buf[1 << 16]; ssize_t k; long long tot = 0;
	while ((k = read(f, buf, sizeof buf)) > 0) { dsha256_add(&h, buf, k); tot += k; }
	close(f);
	if (k < 0 || tot != (long long)st.st_size) { reply_err(r->fd, 500, "could not read the file"); return; }
	uint8_t o[32]; dsha256_end(&h, o); char hx[65]; for (int i = 0; i < 32; i++) sprintf(hx + 2 * i, "%02x", o[i]);
	str j = {0}; sadd(&j, "{\"ok\":true,\"sha256\":\"%s\",\"size\":%lld}", hx, (long long)st.st_size); reply_json(r->fd, &j);
}
/* a file copied by descriptor into a new name in dd (beside it until whole, then given its name, never over something there) */
static int fx_copy_fd(int in, const struct stat *st, int dd, const char *dn, long long *size, char *err, size_t en)
{
	char tmp[NAME_MAX + 20]; snprintf(tmp, sizeof tmp, "%.200s.rudolf-tmp", dn);
	int out = openat(dd, tmp, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644);
	if (out < 0) { int e = errno; snprintf(err, en, "%s", e == EACCES || e == EPERM ? "you may not write here" : "cannot write here (read-only drive?)"); return e == EACCES || e == EPERM ? 403 : 500; }
	static char buf[1 << 20]; ssize_t n; int e = 0; long long tot = 0;
	while ((n = read(in, buf, sizeof buf)) > 0) { if (write(out, buf, n) != n) { e = errno ? errno : EIO; break; } tot += n; }
	if (n < 0) e = errno;
	if (!e && fsync(out)) e = errno;
	struct timespec ts[2] = { st->st_atim, st->st_mtim }; futimens(out, ts);
	if (close(out) && !e) e = errno;
	if (e || tot != (long long)st->st_size || dl_renameat(dd, tmp, dd, dn)) { int re = errno; unlinkat(dd, tmp, 0); if (!e && re == EEXIST) { snprintf(err, en, "something with that name is already there"); return 409; }
		snprintf(err, en, "%s", e == ENOSPC ? "the drive is full" : e ? strerror(e) : "the copy is not whole"); return e == ENOSPC ? 507 : 500; }
	*size = tot; return 0;
}
/* POST fs/copy?from=A&to=B (a file), POST fs/move?from=A&to=B (renamed, one drive and one user only: else 409 and the desktop
   copies, checks, then deletes). Never into itself, never over something there, never a link as the source. */
static void fx_copymove(struct req *r, const char *op)
{
	fx_sess s; fx_session(&s);
	char *fa = qparam(r->query, "from"), *ta = qparam(r->query, "to"); const char *g = qparam(r->query, "grant");
	fx_loc F, T; const char *why = NULL;
	if (!fx_path_ok(fa) || !fx_path_ok(ta) || fx_locate(&s, fa, g, &F, &why) || fx_locate(&s, ta, NULL, &T, NULL) || F.zone == FZ_ROOT || T.zone == FZ_ROOT) {
		fx_err(r, why && !strcmp(why, "locked") ? 423 : 403, why && !strcmp(why, "locked") ? "that account's folder is locked" : "not reachable from here", why); return; }
	if (!T.rw || (!strcmp(op, "move") && !F.rw)) { fx_err(r, 403, "read only here", "readonly"); return; }
	if (fx_denied(&s, fa, F.zone == FZ_OTHER ? F.other : NULL) || fx_denied(&s, ta, NULL)) { fx_refused_note(op, "a never-place"); reply_err(r->fd, 403, "not reachable from here"); return; }
	size_t fl = strlen(fa); if (!strncmp(ta, fa, fl) && (ta[fl] == '/' || !ta[fl])) { reply_err(r->fd, 400, "a folder cannot go inside itself"); return; }
	if (!strcmp(op, "move") && F.uid != T.uid) { reply_err(r->fd, 409, "another drive: copy it, then delete it"); return; }
	fx_prepare(&s, F.zone == FZ_OTHER ? F.other : NULL);
	fx_id fi, ti; if (fx_ident(F.uid, &fi) || fx_ident(T.uid, &ti)) { reply_err(r->fd, 500, "no such user"); return; }
	int fr = fx_root_open(&F), tr = fx_root_open(&T);
	if (fr < 0 || tr < 0) { if (fr >= 0) close(fr); if (tr >= 0) close(tr); reply_err(r->fd, 404, "not found"); return; }
	/* the source, as its own user */
	if (F.uid != T.uid && fx_setfs(&fi)) { close(fr); close(tr); reply_err(r->fd, 500, "could not act as the account's user"); return; }
	if (F.uid == T.uid && fx_become(&ti)) { close(fr); close(tr); reply_err(r->fd, 500, "could not act as the account's user"); return; }
	char fb[256]; int code = 0, fpd = fx_parent(&s, &F, fr, !strcmp(op, "move"), fb, sizeof fb, &code); close(fr);
	if (fpd < 0) { close(tr); reply_err(r->fd, code == 403 ? 403 : 404, code == 403 ? "not reachable from here" : "not found"); return; }
	struct stat st; if (fstatat(fpd, fb, &st, AT_SYMLINK_NOFOLLOW) || S_ISLNK(st.st_mode) || fx_in(fx_D, fx_nD, &st)) { close(fpd); close(tr); reply_err(r->fd, 404, "not found"); return; }
	int in = -1;
	if (!strcmp(op, "copy")) {
		in = openat(fpd, fb, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
		if (in < 0 || fstat(in, &st) || !S_ISREG(st.st_mode)) { if (in >= 0) close(in); close(fpd); close(tr); reply_err(r->fd, in < 0 && errno == EACCES ? 403 : 400, "only a file is copied at a time"); return; }
		int fl2 = fcntl(in, F_GETFL); if (fl2 >= 0) fcntl(in, F_SETFL, fl2 & ~O_NONBLOCK);
	}
	/* then, for good, the destination's user */
	if (F.uid != T.uid && fx_become(&ti)) { if (in >= 0) close(in); close(fpd); close(tr); reply_err(r->fd, 500, "could not act as the account's user"); return; }
	char tb[256]; int tpd = fx_parent(&s, &T, tr, 1, tb, sizeof tb, &code); close(tr);
	if (tpd < 0) { if (in >= 0) close(in); close(fpd); reply_err(r->fd, code, code == 403 ? "you may not write here" : code == 400 ? "a name, please" : "no such folder"); return; }
	struct stat x; if (!fstatat(tpd, tb, &x, AT_SYMLINK_NOFOLLOW)) { if (in >= 0) close(in); close(fpd); close(tpd); reply_err(r->fd, 409, "something with that name is already there"); return; }
	if (!strcmp(op, "move")) {
		int rc = dl_renameat(fpd, fb, tpd, tb), e = errno; close(fpd); close(tpd);
		if (rc) { reply_err(r->fd, e == EXDEV ? 409 : e == EACCES || e == EPERM ? 403 : e == EEXIST ? 409 : 500, e == EXDEV ? "another drive: copy it, then delete it" : e == EACCES || e == EPERM ? "you may not move this" : strerror(e)); return; }
		reply_ok(r->fd, "moved"); return;
	}
	char err[200]; long long sz = 0; int rc = fx_copy_fd(in, &st, tpd, tb, &sz, err, sizeof err); close(in); close(fpd); close(tpd);
	if (rc) { reply_err(r->fd, rc, err); return; }
	str j = {0}; sadd(&j, "{\"ok\":true,\"message\":\"copied\",\"size\":%lld}", sz); reply_json(r->fd, &j);
}
static void fx_api(struct req *r, const char *op)
{
	if (!strcmp(op, "places")) { fx_places(r); return; }
	if (!strcmp(op, "admit")) { if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "POST"); return; } fx_admit(r); return; }
	if (!strcmp(op, "admit-end")) { fx_admit_end(r); return; }
	if (!strcmp(op, "copy") || !strcmp(op, "move")) { fx_copymove(r, op); return; }
	static const char *const OPS[] = { "list", "read", "hash", "tree", "search", "write", "mkdir", "delete", NULL };
	int known = 0; for (int i = 0; OPS[i]; i++) if (!strcmp(op, OPS[i])) known = 1;
	if (!known) { reply_err(r->fd, 404, "unknown file operation"); return; }
	int ro = !strcmp(op, "list") || !strcmp(op, "read") || !strcmp(op, "search") || !strcmp(op, "hash") || !strcmp(op, "tree");
	char *p = qparam(r->query, "path"); const char *g = qparam(r->query, "grant");
	if (!fx_path_ok(p)) { reply_err(r->fd, 403, "not reachable from here"); return; }
	fx_sess s; fx_session(&s); fx_loc L; const char *why = NULL;
	if (fx_locate(&s, p, g, &L, &why)) {
		if (why && !strcmp(why, "admin")) { fx_err(r, 403, "another account's folder: an administrator's permission first", "admin"); return; }
		if (why && !strcmp(why, "locked")) { fx_err(r, 423, "that account's folder is locked: it opens when its owner signs in", "locked"); return; }
		reply_err(r->fd, 403, "not reachable from here"); return;
	}
	if (!strcmp(op, "search") && L.zone != FZ_MEDIA) { reply_err(r->fd, 403, "search is for drives (/media)"); return; }   /* (as before: Everywhere on a drive) */
	if (L.zone == FZ_ROOT) { if (!strcmp(op, "list")) fx_list_root(r, &s); else reply_err(r->fd, 403, "not reachable from here"); return; }
	if (!ro && !L.rw) { fx_err(r, 403, L.zone == FZ_OTHER ? "another account's folder is read only" : "read only here", "readonly"); return; }
	if (fx_denied(&s, p, L.zone == FZ_OTHER ? L.other : NULL)) { fx_refused_note(op, "a never-place"); reply_err(r->fd, 403, "not reachable from here"); return; }
	fx_prepare(&s, L.zone == FZ_OTHER ? L.other : NULL);
	fx_id id; if (fx_ident(L.uid, &id)) { reply_err(r->fd, 500, "no such user"); return; }
	int rootfd = fx_root_open(&L); if (rootfd < 0) { reply_err(r->fd, 404, "not found"); return; }
	if (fx_become(&id)) { close(rootfd); reply_err(r->fd, 500, "could not act as the account's user"); return; }
	if (!strcmp(op, "list")) fx_list(r, &s, &L, rootfd);
	else if (!strcmp(op, "read")) { struct stat st; int code = 0, f = fx_open_file(&s, &L, rootfd, &st, 0, &code);
		if (f < 0) reply_err(r->fd, code, code == 403 ? "not reachable" : "not found"); else serve_fd_as(r, f, p, 0); }
	else if (!strcmp(op, "hash")) fx_hash(r, &s, &L, rootfd);
	else if (!strcmp(op, "tree")) fx_walk(r, &s, &L, rootfd, 0);
	else if (!strcmp(op, "search")) fx_walk(r, &s, &L, rootfd, 1);
	else if (!strcmp(op, "write")) fx_write(r, &s, &L, rootfd);
	else if (!strcmp(op, "mkdir")) { char base[256]; int code = 0, pd = fx_parent(&s, &L, rootfd, 1, base, sizeof base, &code);
		if (pd < 0) reply_err(r->fd, code, code == 403 ? "you may not make a folder here" : "no such folder");
		else { int rc = mkdirat(pd, base, 0755), e = errno; close(pd); if (rc && e != EEXIST) reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 500, e == EACCES || e == EPERM ? "you may not make a folder here" : strerror(e)); else reply_ok(r->fd, "created"); } }
	else if (!strcmp(op, "delete")) { char base[256]; int code = 0, pd = fx_parent(&s, &L, rootfd, 1, base, sizeof base, &code);
		if (pd < 0) reply_err(r->fd, code, code == 403 ? "you may not delete this" : "not found");
		else { struct stat st; if (fstatat(pd, base, &st, AT_SYMLINK_NOFOLLOW) || fx_in(fx_D, fx_nD, &st)) { close(pd); reply_err(r->fd, 404, "not found"); }
			else { int rc = unlinkat(pd, base, S_ISDIR(st.st_mode) ? AT_REMOVEDIR : 0), e = errno; close(pd);
				if (rc) reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 500, e == EACCES || e == EPERM ? "you may not delete this" : strerror(e)); else reply_ok(r->fd, "deleted"); } } }
	close(rootfd);
}
