/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): File
 * Explorer's requests as the signed-in account's own Linux user
 * Until 1.6.4 rudolfd's file requests (fs/...) worked as root, checked only by path: /media, the four shared folders, the open
 * network shares and, read only, the apps' folders. Now each request is done by a child of the request's own process that
 * has become the account's Linux user (acctUID, its own group and its supplementary groups: setgroups, setresgid, setresuid,
 * then a check that it cannot become root again), so the files' own permissions decide what it may read and change, as in
 * any file manager. rudolfd still decides, before and after, which places File Explorer may reach at all:
 *
 *   the account's home        /home/acctUID and its folder PERSIST/accounts/ID: read and write
 *   the shared folders        /home/rudolf/{Documents,Pictures,Downloads,Games}: read and write (as before)
 *   drives and shares         /media/NAME/..., the account's open network shares: read and write (as before)
 *   the system's folders      /usr, /etc, /opt, and Debian's (PERSIST/debian/{usr,etc,opt}): read only
 *   the apps' folders         as 1.5.6 (Flathub's apps, the account's own Wine prefix, Debian's programs): read only
 *   another account's folder  PERSIST/accounts/ID: an administrator only, after the administrator prompt (home/admit; its
 *                             one-time answer sent once as t=), read only, done as that account's user, and never while
 *                             its encrypted folder is locked; Guest and a standard account never
 *
 * Never, whoever asks, by any path, link or "..": rudolfd's token and state (RUN, /run), PERSIST/etc's and PERSIST/var's
 * records, the keyring and keys (a home's hidden files: .local/share/keyrings, .gnupg, .ssh, .rudolf..., and every hidden
 * file below a place), /etc's secrets (shadow, gshadow, sudoers, the SSH host keys, ssl/private, Wi-Fi's), the X cookie
 * (RUN/xauth), /proc, /sys and /dev. A path is checked as written (no "..", no "." or "//", nothing hidden), then as it really
 * is (realpath, as the account's user: every link and ".." resolved; a file about to be made, by its folder), and a file or
 * folder opened is checked once more by what the kernel says it is (/proc/self/fd), so a link swapped in between reaches
 * nothing more. Lists, trees and searches leave the never-shown places out, and a link that leads to one is listed as a link.
 * Nobody signed in, or Guest: the desktop's user (rudolf, 1000), with the shared folders, drives and the system's folders.
 * The shared folders that stay the desktop user's (Emu's Games, Downloads without the store's bind) are its group's
 * (rudolf, which every account's user is in) with the set-group bit, so each account may save there as before. */
#define FSU_MAXG 32
#define FSU_MAXR 32
typedef struct { char p[420]; int lvl, home, below; } fsu_root_t;
static struct {
	uid_t uid; gid_t gid; gid_t g[FSU_MAXG]; int ng;
	int kind;                    /* 0 nobody signed in, 1 an account, 2 Guest */
	char acct[80], other[80];    /* the account signed in; the account whose folder is read (an administrator's) */
	fsu_root_t r[FSU_MAXR]; int nr;
} fsu;
static char fsu_debian[256] = PERSIST "/debian", fsu_shared_top[256] = "/home/rudolf";

static int fsu_under(const char *p, const char *r) { size_t l = strlen(r); return l && !strncmp(p, r, l) && (!p[l] || p[l] == '/'); }
static void fsu_add(const char *p, int lvl, int home, int below)
{
	if (fsu.nr >= FSU_MAXR || !p || !*p || strlen(p) >= sizeof fsu.r[0].p) return;
	fsu_root_t *x = &fsu.r[fsu.nr++]; snprintf(x->p, sizeof x->p, "%s", p);
	size_t l = strlen(x->p); while (l > 1 && x->p[l - 1] == '/') x->p[--l] = 0;
	x->lvl = lvl; x->home = home; x->below = below;
}

/* ---- the places never shown */
static const char *const FSU_DENY[] = { RUN, "/run", "/proc", "/sys", "/dev", PERSIST "/etc", PERSIST "/var", PERSIST "/oracle", NULL };
/* (inside /etc, the system's and Debian's) */
static const char *const FSU_ETC_DENY[] = { "shadow", "shadow-", "gshadow", "gshadow-", "sudoers", "sudoers.d", "ssl/private",
	"wpa_supplicant", "iwd", "NetworkManager/system-connections", "ssh/ssh_host_*", "rudolf-confine", NULL };
/* (inside every home: also covered by "nothing hidden", kept by name so a change there cannot open them) */
static const char *const FSU_HOME_DENY[] = { ".local/share/keyrings", ".gnupg", ".ssh", ".pki", ".password-store", ".Xauthority",
	".ICEauthority", ".rudolf", ".rudolf-ls.json", ".Trash", NULL };
static int fsu_rel_in(const char *rel, const char *const *L)
{
	for (int i = 0; L[i]; i++) {
		size_t l = strlen(L[i]);
		if (L[i][l - 1] == '*') { if (!strncmp(rel, L[i], l - 1)) return 1; }
		else if (fsu_under(rel, L[i])) return 1;
	}
	return 0;
}
static int fsu_denied(const char *p)
{
	if (!p || *p != '/') return 1;
	if (!fsu_under(p, SHARES_DIR)) for (int i = 0; FSU_DENY[i]; i++) if (fsu_under(p, FSU_DENY[i])) return 1;   /* (the shares' own mounts: only the account's, as places) */
	char e[300];
	snprintf(e, sizeof e, "/etc/"); if (!strncmp(p, e, strlen(e)) && fsu_rel_in(p + strlen(e), FSU_ETC_DENY)) return 1;
	snprintf(e, sizeof e, "%s/etc/", fsu_debian); if (!strncmp(p, e, strlen(e)) && fsu_rel_in(p + strlen(e), FSU_ETC_DENY)) return 1;
	/* a home: /home/NAME/..., an account's folder (PERSIST/accounts/ID/...), Debian's /home/NAME; Debian's /root whole */
	char h2[300], h3[300], h4[300];
	snprintf(h2, sizeof h2, "%s/", home_root); snprintf(h3, sizeof h3, "%s/home/", fsu_debian); snprintf(h4, sizeof h4, "%s/root", fsu_debian);
	const char *hs[] = { "/home/", h2, h3, NULL };
	if (fsu_under(p, h4)) return 1;
	for (int i = 0; hs[i]; i++) {
		size_t l = strlen(hs[i]); if (strncmp(p, hs[i], l)) continue;
		const char *rel = strchr(p + l, '/'); if (rel && fsu_rel_in(rel + 1, FSU_HOME_DENY)) return 1;
	}
	return 0;
}

/* ---- what a path may be: FSU_NO, FSU_RO or FSU_RW (as written or as it really is: the same rules) */
static int fsu_level(const char *p)
{
	if (!p || *p != '/' || fsu_denied(p)) return FSU_NO;
	int best = -1; size_t bl = 0;
	for (int i = 0; i < fsu.nr; i++) { size_t l = strlen(fsu.r[i].p); if (fsu_under(p, fsu.r[i].p) && l >= bl) { best = i; bl = l; } }
	if (best < 0) return FSU_NO;
	const fsu_root_t *x = &fsu.r[best];
	if (strstr(p + bl, "/.")) return FSU_NO;   /* (nothing hidden below a place) */
	if (x->below && !p[bl]) return FSU_RO;       /* (/media itself: the drives are listed, nothing made there) */
	return x->lvl;
}
/* written plainly: absolute, no "..", "." or "//", at most 1024 characters, no control characters */
static int fsu_lex(const char *p)
{
	if (!p || *p != '/' || strlen(p) > 1024 || strstr(p, "//") || strstr(p, "/./") || strstr(p, "/../")) return 0;
	size_t n = strlen(p);
	if ((n >= 2 && !strcmp(p + n - 2, "/.")) || (n >= 3 && !strcmp(p + n - 3, "/.."))) return 0;
	for (const char *c = p; *c; c++) if ((unsigned char)*c < 32 || *c == 127) return 0;
	return 1;
}
/* p as it really is (every link and ".." resolved, as the account's user): what exists of it, the rest added by name */
static int fsu_canon(const char *p, char *out, size_t on)
{
	char t[PATH_MAX], rest[PATH_MAX] = "", rp[PATH_MAX];
	if (strlen(p) >= sizeof t) return 0;
	snprintf(t, sizeof t, "%s", p); size_t n = strlen(t); while (n > 1 && t[n - 1] == '/') t[--n] = 0;
	for (;;) {
		if (realpath(t, rp)) { int k = snprintf(out, on, "%s%s", strcmp(rp, "/") || !*rest ? rp : "", rest); return k > 0 && (size_t)k < on; }
		if (errno != ENOENT) return 0;
		char *sl = strrchr(t, '/'); if (!sl || sl == t) return 0;
		char nr[PATH_MAX]; if (snprintf(nr, sizeof nr, "%s%s", sl, rest) >= (int)sizeof nr) return 0;
		snprintf(rest, sizeof rest, "%s", nr); *sl = 0;
	}
}
/* (to read: what p leads to; to change: the folder p is in, as it really is, and p's own name, never followed -- a link is
   deleted, moved or written over, never what it leads to) */
static int fsu_ok(const char *p, int want)
{
	if (!fsu_lex(p) || fsu_level(p) < want) return 0;
	char c[PATH_MAX];
	if (want == FSU_RW) {
		char d[PATH_MAX]; snprintf(d, sizeof d, "%s", p); size_t n = strlen(d); while (n > 1 && d[n - 1] == '/') d[--n] = 0;
		char *sl = strrchr(d, '/'); if (!sl) return 0;
		char name[NAME_MAX + 2]; snprintf(name, sizeof name, "%s", sl + 1); if (sl == d) sl[1] = 0; else *sl = 0;
		if (!*name || !fsu_canon(d, c, sizeof c)) return 0;
		size_t cl = strlen(c); if (cl + strlen(name) + 2 > sizeof c) return 0;
		snprintf(c + cl, sizeof c - cl, "%s%s", strcmp(c, "/") ? "/" : "", name);
	} else if (!fsu_canon(p, c, sizeof c)) return 0;
	return fsu_level(c) >= want;
}
static int fsu_fd_ok(int fd, int want)
{
	char l[64], t[PATH_MAX]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd);
	ssize_t n = readlink(l, t, sizeof t - 1); if (n <= 0) return 0; t[n] = 0;
	return fsu_level(t) >= want;
}
/* an entry a list, a tree or a search may name: not one of the places never shown */
static int fsu_listed(const char *fp) { return !fsu_denied(fp); }
/* a link that leads off the places this account may read (or nowhere): listed as a link, never followed */
static int fsu_link_out(const char *fp)
{
	struct stat st; if (lstat(fp, &st) || !S_ISLNK(st.st_mode)) return 0;
	char c[PATH_MAX]; if (!realpath(fp, c)) return 1;
	return fsu_level(c) < FSU_RO;
}
static int fsu_is_root(const char *p)
{
	char t[1100]; snprintf(t, sizeof t, "%s", p ? p : ""); size_t n = strlen(t); while (n > 1 && t[n - 1] == '/') t[--n] = 0;
	if (!strcmp(t, "/media") || (!strncmp(t, "/media/", 7) && !strchr(t + 7, '/'))) return 1;
	for (int i = 0; i < fsu.nr; i++) if (!strcmp(t, fsu.r[i].p)) return 1;
	return 0;
}
static void fsu_hash(struct req *r, int f, long long size)
{
	static uint8_t b[1 << 16]; dsha256 s; dsha256_init(&s); ssize_t n; long long tot = 0;
	int fl = fcntl(f, F_GETFL); if (fl >= 0) fcntl(f, F_SETFL, fl & ~O_NONBLOCK);
	while ((n = read(f, b, sizeof b)) > 0) { dsha256_add(&s, b, (size_t)n); tot += n; }
	if (n < 0 || tot != size) { reply_err(r->fd, 500, "could not read the file"); return; }
	uint8_t h[32]; dsha256_end(&s, h); char hx[65]; for (int i = 0; i < 32; i++) sprintf(hx + 2 * i, "%02x", h[i]);
	str o = {0}; sadd(&o, "{\"ok\":true,\"sha256\":\"%s\",\"size\":%lld}", hx, size); reply_json(r->fd, &o);
}

/* ---- who the request is done as (in rudolfd's own process, before the child: it reads root's files) */
static void fsu_groups(const char *name, gid_t gid)
{
	int ng = FSU_MAXG; gid_t g[FSU_MAXG];
	fsu.ng = 0;
	if (name && getgrouplist(name, gid, g, &ng) >= 0) for (int i = 0; i < ng && fsu.ng < FSU_MAXG; i++) { if (g[i]) fsu.g[fsu.ng++] = g[i]; }
	if (!fsu.ng) fsu.g[fsu.ng++] = gid;
}
static void fsu_desktop_user(void)
{
	struct passwd *pw = getpwnam("rudolf");
	fsu.uid = pw ? pw->pw_uid : (uid_t)home_uid; fsu.gid = pw ? pw->pw_gid : (gid_t)home_uid;
	fsu_groups(pw ? "rudolf" : NULL, fsu.gid);
}
/* never a locked encrypted folder: not encrypted, or its key in the kernel */
static int fsu_unlocked(const char *acct)
{
	int d = home_root_fd(acct); if (d < 0) return 0;
	struct fscrypt_get_policy_ex_arg a; memset(&a, 0, sizeof a); a.policy_size = sizeof a.policy;
	int rc = ioctl(d, FS_IOC_GET_ENCRYPTION_POLICY_EX, &a), er = errno; close(d);
	if (rc) return er == ENODATA || er == ENOTTY || er == EOPNOTSUPP;   /* (not encrypted, or a file system without encryption) */
	if (a.policy.version != FSCRYPT_POLICY_V2) return 0;
	return home_key_present(a.policy.v2.master_key_identifier);
}
/* the account whose folder (PERSIST/accounts/ID/...) p is in, when it is not the one signed in; else "" */
static void fsu_other_of(const char *p, char *o, size_t on)
{
	o[0] = 0; size_t l = strlen(home_root); if (!p || strncmp(p, home_root, l) || p[l] != '/') return;
	const char *id = p + l + 1; size_t k = strcspn(id, "/"); if (!k || k >= on) return;
	snprintf(o, on, "%.*s", (int)k, id);
	if (fsu.kind == 1 && !strcmp(o, fsu.acct)) o[0] = 0;
}
/* the shared folders that stay the desktop user's (Emu's Games; Downloads without the store's bind): its group's, with the
   set-group bit, so each account's user (in that group) may save there; only a real folder of the desktop user's */
static void fsu_share_group(void)
{
	if (fsu.kind != 1) return;
	static const char *const S[] = { "Documents", "Pictures", "Downloads", "Games", NULL };
	for (int i = 0; S[i]; i++) {
		char d[400]; snprintf(d, sizeof d, "%s/%s", fsu_shared_top, S[i]); struct stat st;
		if (lstat(d, &st) || !S_ISDIR(st.st_mode) || st.st_uid != (uid_t)home_uid || st.st_uid == fsu.uid) continue;
		if (st.st_gid != (gid_t)home_uid) { if (lchown(d, (uid_t)-1, (gid_t)home_uid)) continue; }
		if ((st.st_mode & 07777) != 02775) { if (chmod(d, 02775)) {} }
	}
}
/* everything about the request's doer and places; 0, or the status to answer with (why: what to say) */
static int fsu_setup(struct req *r, const char *op, char *why, size_t wn)
{
	memset(&fsu, 0, sizeof fsu);
	char s[80]; dlz_sess(s, sizeof s);
	fsu.kind = !*s ? 0 : !strcmp(s, "guest") ? 2 : home_acct_ok(s) ? 1 : 0;
	if (fsu.kind == 1) snprintf(fsu.acct, sizeof fsu.acct, "%s", s);
	unsigned au = fsu.kind == 1 ? au_uid(fsu.acct) : 0;
	char nm[32] = "";
	if (au) { au_name(au, nm, sizeof nm); fsu.uid = au; fsu.gid = au; fsu_groups(nm, au); }
	else fsu_desktop_user();   /* (nobody, Guest, or accounts without users of their own: the desktop's user) */
	/* the paths the request names */
	const char *ps[3] = { NULL, NULL, NULL }; int np = 0;
	if (!strcmp(op, "copy") || !strcmp(op, "move")) { ps[np++] = qparam(r->query, "from"); ps[np++] = qparam(r->query, "to"); }
	else ps[np++] = qparam(r->query, "path");
	int ro = !strcmp(op, "list") || !strcmp(op, "read") || !strcmp(op, "search") || !strcmp(op, "hash") || !strcmp(op, "tree");
	/* another account's folder: an administrator's, read only, as that account's user */
	char oth[80] = "";
	for (int i = 0; i < np; i++) { char o[80]; fsu_other_of(ps[i], o, sizeof o); if (*o) { if (*oth && strcmp(oth, o)) { snprintf(why, wn, "one account's folder at a time"); return 403; } snprintf(oth, sizeof oth, "%s", o); } }
	if (*oth) {
		if (fsu.kind != 1) { snprintf(why, wn, "%s", fsu.kind == 2 ? "Guest cannot open another account's folder" : "nobody is signed in"); return 403; }
		if (!home_acct_ok(oth)) { snprintf(why, wn, "no such account"); return 404; }
		if (!ro) { snprintf(why, wn, "another account's folder is read only"); return 403; }
		const char *t = qparam(r->query, "t"); if (t && *t) home_ticket_take(oth, t);
		if (!home_admitted(oth)) { snprintf(why, wn, "only an administrator can open another account's folder, after the administrator prompt"); return 403; }
		int rt = home_root_fd(oth); if (rt < 0) { snprintf(why, wn, "no folder for that account"); return 404; } close(rt);
		if (!fsu_unlocked(oth)) { snprintf(why, wn, "that account's folder is locked: its files stay encrypted until it signs in"); return 423; }
		unsigned ou = au_uid(oth);
		if (au_on && !ou) { snprintf(why, wn, "that account has no user of its own yet"); return 409; }
		snprintf(fsu.other, sizeof fsu.other, "%s", oth);
		if (ou) { fsu.uid = ou; fsu.gid = ou; } fsu.ng = 1; fsu.g[0] = fsu.gid;   /* (its own group only) */
		char d[400]; snprintf(d, sizeof d, "%s/%s", home_root, oth); fsu_add(d, FSU_RO, 1, 0);
		return 0;
	}
	/* the account's own home: read and write */
	if (fsu.kind == 1) {
		char d[400];
		if (*nm) { snprintf(d, sizeof d, "%s/%s", au_homes, nm); fsu_add(d, FSU_RW, 1, 0); }
		snprintf(d, sizeof d, "%s/%s", home_root, fsu.acct); fsu_add(d, FSU_RW, 1, 0);
	}
	/* the shared folders, the drives, the account's open shares: read and write */
	static const char *const S[] = { "Documents", "Pictures", "Downloads", "Games", NULL };
	for (int i = 0; S[i]; i++) { char d[400]; snprintf(d, sizeof d, "%s/%s", fsu_shared_top, S[i]); fsu_add(d, FSU_RW, 0, 0); }
	fsu_add("/media", FSU_RW, 0, 1);
	for (int i = 0; i < np; i++) if (ps[i] && shares_path_ok(ps[i])) {
		char t[220]; int rl = snprintf(t, sizeof t, SHARES_DIR "/%u/", (unsigned)fsu.uid); if (rl > 0 && (size_t)rl + 16 < sizeof t) { snprintf(t, sizeof t, "%.*s", rl + 16, ps[i]); fsu_add(t, FSU_RW, 0, 0); }
	}
	/* the system's folders and Debian's, the apps' folders: read only */
	static const char *const SY[] = { "/usr", "/etc", "/opt", NULL };
	for (int i = 0; SY[i]; i++) { char d[300]; fsu_add(SY[i], FSU_RO, 0, 0); snprintf(d, sizeof d, "%s%s", fsu_debian, SY[i]); fsu_add(d, FSU_RO, 0, 0); }
	for (int i = 0; APP_VIEW_ROOTS[i]; i++) fsu_add(APP_VIEW_ROOTS[i], FSU_RO, 0, 0);
	if (fsu.kind == 1 && *nm) { char d[400]; snprintf(d, sizeof d, "%s/%s/.wine/drive_c", au_homes, nm); fsu_add(d, FSU_RO, 0, 0); }
	if (!ro) fsu_share_group();
	return 0;
}
/* in the child: become the account's user, for good */
static int fsu_become(void)
{
	if (!fsu.uid || !fsu.gid) return -1;   /* (never root) */
	if (geteuid() != 0) return geteuid() == fsu.uid ? (umask(002), 0) : -1;   /* (rudolfd running as that user already) */
	if (setgroups((size_t)fsu.ng, fsu.g) || setresgid(fsu.gid, fsu.gid, fsu.gid) || setresuid(fsu.uid, fsu.uid, fsu.uid)) return -1;
	if (!getuid() || !geteuid() || !getgid() || getuid() != fsu.uid) return -1;
	if (!setresuid(0, 0, 0) || !setuid(0)) return -1;   /* (no way back: a process that could would have kept root) */
	umask(002);
	return 0;
}

/* GET fs/places: where File Explorer's "This computer" may go for the account signed in (for the page's sidebar) */
static void fsu_places(struct req *r)
{
	char why[200]; struct req q = *r; q.query[0] = 0; fsu_setup(&q, "list", why, sizeof why);
	str s = {0}; char nm[32] = ""; if (fsu.kind == 1 && fsu.uid != (uid_t)home_uid) au_name(fsu.uid, nm, sizeof nm);
	sadd(&s, "{\"ok\":true,\"who\":\"%s\",\"user\":\"%s\",\"uid\":%u,\"places\":[", fsu.kind == 1 ? "account" : fsu.kind == 2 ? "guest" : "nobody", *nm ? nm : "rudolf", (unsigned)fsu.uid);
	int k = 0;
	for (int i = 0; i < fsu.nr; i++) {
		const fsu_root_t *x = &fsu.r[i]; struct stat st; if (stat(x->p, &st) || !S_ISDIR(st.st_mode)) continue;
		const char *kind = x->home ? "home" : !strcmp(x->p, "/media") ? "drives" : fsu_under(x->p, fsu_shared_top) ? "shared" : !strncmp(x->p, fsu_debian, strlen(fsu_debian)) ? "debian"
			: (!strcmp(x->p, "/usr") || !strcmp(x->p, "/etc") || !strcmp(x->p, "/opt")) ? "system" : "app";
		sadd(&s, "%s{\"path\":", k++ ? "," : ""); sjson(&s, x->p); sadd(&s, ",\"kind\":\"%s\",\"write\":%s}", kind, x->lvl == FSU_RW ? "true" : "false");
	}
	sadd(&s, "],\"others\":[");
	/* the other accounts' folders, for an account (the administrator prompt opens one; standard accounts are refused there) */
	if (fsu.kind == 1) {
		DIR *d = opendir(home_root); struct dirent *e; int n = 0;
		while (d && (e = readdir(d))) { if (!home_acct_ok(e->d_name) || !strcmp(e->d_name, fsu.acct)) continue;
			char p[400]; snprintf(p, sizeof p, "%s/%s", home_root, e->d_name);
			sadd(&s, "%s{\"id\":\"%s\",\"path\":", n++ ? "," : "", e->d_name); sjson(&s, p);
			sadd(&s, ",\"unlocked\":%s,\"open\":%s}", fsu_unlocked(e->d_name) ? "true" : "false", home_admitted(e->d_name) ? "true" : "false"); }
		if (d) closedir(d);
	}
	sadd(&s, "]}"); reply_json(r->fd, &s);
}

/* fs/...: the request done by a child that is the account's user (fs_do, rudolfd.c); fs/places and POST fs/release?acct=ID
   (another account's folder closed again: the window that opened it is closed) answered here */
static void api_fs(struct req *r, const char *op)
{
	if (!strcmp(op, "places")) { fsu_places(r); return; }
	if (!strcmp(op, "release")) {
		const char *a = qparam(r->query, "acct"); char s[80]; dlz_sess(s, sizeof s);
		if (!a || !home_acct_ok(a)) { reply_err(r->fd, 400, "acct: an account's id"); return; }
		if (!*s || !strcmp(s, "guest") || !strcmp(s, a)) { reply_err(r->fd, 400, "not another account's folder"); return; }
		home_admit_end(a); reply_ok(r->fd, "closed"); return;
	}
	char why[200] = ""; int st = fsu_setup(r, op, why, sizeof why);
	if (st) { reply_err(r->fd, st, why); return; }
	pid_t c = fork();
	if (c < 0) { reply_err(r->fd, 500, "could not start"); return; }
	if (!c) {
		if (fsu_become()) { reply_err(r->fd, 500, "could not act as the account's own user"); _exit(0); }
		fs_do(r, op); _exit(0);
	}
	int ws; while (waitpid(c, &ws, 0) < 0 && errno == EINTR) {}
}
