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
 *   the apps' folders         as 1.5.6 (Flathub's apps, Debian's programs): read only
 *   Wine's own C: drive       the account's ~/.wine/drive_c: read and write (1.6.5; read only until then), but for its windows
 *                             folder, which is Wine's own: read only. Its first folders are places: never deleted or moved
 *   the rest of the disk      with all=1 (1.6.5, the owner: "The file explorer needs to show everything that's on the disk. The
 *                             portions hidden on purpose for security are not included in that"), read only: the hidden files of
 *                             the account's own home, and for an administrator all of PERSIST and the start-up files (/live/media).
 *                             Read as the account's own user, never as root; the places below stay never shown, and are listed by
 *                             name alone, as "secret", so that nobody wonders what takes the space. fs/search with all=1 looks
 *                             in the account's own home alone, and names neither what is secret nor what is in it
 *   the home's hidden files   with hid=1 (1.6.5 Part 18, item 1), for the account itself alone: renamed, moved, put in the Trash and
 *                             taken out of it (fs/move, fs/trash, fs/trash-list, fs/trash-restore), nothing else. What is secret,
 *                             any folder that holds it or may come to, and any that holds a place stay where they are (fsu_hid_*)
 *   another account's folder  PERSIST/accounts/ID: an administrator only, after the administrator prompt (home/admit's
 *                             one-time answer, turned by POST fs/open into a permission for the one window that asked:
 *                             grant=, until fs/release?grant=, the session's end or 8 hours), read only, done as that
 *                             account's user, and never while its encrypted folder is locked; Guest and a standard account never
 *
 * Never, whoever asks, by any path, link or "..": rudolfd's token and state (RUN, /run), PERSIST/etc's and PERSIST/var's
 * records, the keyring and keys (a home's hidden files: .local/share/keyrings, .gnupg, .ssh, .rudolf..., and every hidden
 * file below a place, but for all=1 above), /etc's secrets (shadow, gshadow, sudoers, the SSH host keys, ssl/private, Wi-Fi's), the X cookie
 * (RUN/xauth), /proc, /sys and /dev. A path is checked as written (no "..", no "." or "//", nothing hidden), then as it really
 * is (realpath, as the account's user: every link and ".." resolved; a file about to be made, by its folder), and a file or
 * folder opened is checked once more by what the kernel says it is (/proc/self/fd), so a link swapped in between reaches
 * nothing more. Each place never shown is also known by its device and inode (stat'ed as root, before the change of user), and
 * what a request opens or changes is walked up, folder by folder ("..", as the kernel has it) to /: so the same place mounted a
 * second time elsewhere -- RUDOLFDATA or rudolfd's run folder bound under /media -- reaches nothing more (1.6.4 Part 20, item 2's
 * follow-up, from #1298). Lists, trees and searches leave the never-shown places out, and a link that leads to one is listed as a link.
 * Nobody signed in, or Guest: the desktop's user (rudolf, 1000), with the shared folders, drives and the system's folders.
 * The shared folders that stay the desktop user's (Emu's Games, Downloads without the store's bind) are its group's
 * (rudolf, which every account's user is in) with the set-group bit, so each account may save there as before. */
#define FSU_MAXG 32
#define FSU_MAXP 32   /* (the paths one request names: fs/watch, a folder each) */
#define FSU_MAXR 64
typedef struct { char p[420]; int lvl, home, below; } fsu_root_t;
static struct {
	uid_t uid; gid_t gid; gid_t g[FSU_MAXG]; int ng;
	int kind;                    /* 0 nobody signed in, 1 an account, 2 Guest */
	char acct[80], other[80];    /* the account signed in; the account whose folder is read (an administrator's) */
	fsu_root_t r[FSU_MAXR]; int nr;
} fsu;
static int fsu_disk;   /* (1.6.5: all=1 asked by an administrator: the rest of the disk too; fsu_all: rudolfd.c) */
static int fsu_hid;    /* (1.6.5 Part 18, item 1: hid=1, the account's own hidden files changed: fsu_setup says for which requests) */
static char fsu_debian[256] = PERSIST "/debian", fsu_shared_top[256] = "/home/rudolf";

static int fsu_under(const char *p, const char *r) { size_t l = strlen(r); return l && !strncmp(p, r, l) && (!p[l] || p[l] == '/'); }
static void fsu_add(const char *p, int lvl, int home, int below)
{
	if (fsu.nr >= FSU_MAXR || !p || !*p || strlen(p) >= sizeof fsu.r[0].p) return;
	fsu_root_t *x = &fsu.r[fsu.nr++]; snprintf(x->p, sizeof x->p, "%s", p);
	size_t l = strlen(x->p); while (l > 1 && x->p[l - 1] == '/') x->p[--l] = 0;
	x->lvl = lvl; x->home = home; x->below = below;
}

/* a phone's or camera's folder (item 6: rudolf-phonefs's): /media/phone-NAME, as it really is (a drive's folder there is named in
   small letters and digits alone: devplug), and a FUSE file system */
#include <sys/statfs.h>
static __attribute__((unused)) int fsu_phone_fs(const struct statfs *fs, const char *real) { return ((unsigned long)fs->f_type & 0xffffffffUL) == 0x65735546UL && !strncmp(real, "/media/phone-", 13); }
static __attribute__((unused)) int fsu_phone_fd(const struct statfs *fs, int fd)
{
	char l[40], t[PATH_MAX]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd); ssize_t n = readlink(l, t, sizeof t - 1); if (n <= 0) return 0;
	t[n] = 0; return fsu_phone_fs(fs, t);
}
/* a cloud's folder (item 8: rudolf-davfs's): /media/cloud-NAME, the same way */
static __attribute__((unused)) int fsu_cloud_fs(const struct statfs *fs, const char *real) { return ((unsigned long)fs->f_type & 0xffffffffUL) == 0x65735546UL && !strncmp(real, "/media/cloud-", 13); }
static __attribute__((unused)) int fsu_cloud_fd(const struct statfs *fs, int fd)
{
	char l[40], t[PATH_MAX]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd); ssize_t n = readlink(l, t, sizeof t - 1); if (n <= 0) return 0;
	t[n] = 0; return fsu_cloud_fs(fs, t);
}
/* ---- the places never shown */
static const char *const FSU_DENY[] = { RUN, "/run", "/proc", "/sys", "/dev", PERSIST "/etc", PERSIST "/var", PERSIST "/oracle", NULL };
/* (inside /etc, the system's and Debian's) */
static const char *const FSU_ETC_DENY[] = { "shadow", "shadow-", "gshadow", "gshadow-", "sudoers", "sudoers.d", "ssl/private",
	"wpa_supplicant", "iwd", "NetworkManager/system-connections", "ssh/ssh_host_*", "rudolf-confine", NULL };
/* (inside every home: also covered by "nothing hidden", kept by name so a change there cannot open them) */
static const char *const FSU_HOME_DENY[] = { ".local/share/keyrings", ".gnupg", ".ssh", ".pki", ".password-store", ".Xauthority",
	".ICEauthority", ".rudolf", ".rudolf-ls.json", ".Trash",
	/* (1.6.5: programs' own passwords and keys, now that hidden folders can be shown) */
	".git-credentials", ".netrc", ".aws", ".kube", ".docker", ".claude/.credentials.json", ".claude.json", ".claude.json.backup", ".config/gh", ".config/rudolf-devlink", ".local/share/kwalletd", NULL };
/* a hidden file or folder that stays a secret with all=1: REL is below a place. Rudolf OS's own (.rudolf..., the downloads' .incoming,
   .quarantine and .accounts, a transfer's piece), wherever it is, and a program's passwords by their usual names */
static int fsu_secret_name(const char *rel)
{
	static const char *const N[] = { ".incoming", ".quarantine", ".accounts", ".git-credentials", ".netrc", ".credentials.json", ".ssh", ".gnupg", ".password-store", NULL };
	for (const char *c = rel; *c;) {
		size_t l = strcspn(c, "/"); if (l >= 7 && !strncmp(c, ".rudolf", 7)) return 1;
		for (int i = 0; N[i]; i++) if (strlen(N[i]) == l && !strncmp(c, N[i], l)) return 1;
		c += l; while (*c == '/') c++; }
	return 0;
}
static int fsu_rel_in(const char *rel, const char *const *L)
{
	for (int i = 0; L[i]; i++) {
		size_t l = strlen(L[i]);
		if (L[i][l - 1] == '*') { if (!strncmp(rel, L[i], l - 1)) return 1; }
		else if (fsu_under(rel, L[i])) return 1;
	}
	return 0;
}
/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 1 h): the same list for the older requests of the account's folder (home/..., rudolfd-home.inc),
   which name everything from that folder: REL is one of its secrets, or below one. Not the desktop's own, which it keeps through those
   very requests: .rudolf and .Trash (in them only the secret names count, wherever they are), a large file's piece while it is written
   (".NAME.rudolf-part": NAME may begin with "rudolf"), and the mark of C:'s move into the home. Compared as written: home_rel_ok lets no
   ".", ".." or "//" through, and home_parent walks these very names and follows no link */
#define FSU_TRASH ".local/share/Trash"
static int fsu_home_locked(const char *rel)
{
	if (!strcmp(rel, ".cfold/.rudolf-cfold") || !strcmp(rel, "Drive C/.rudolf-cfold")) return 0;
	if (fsu_under(rel, ".rudolf") || fsu_under(rel, ".Trash")) { rel += strcspn(rel, "/"); if (*rel) rel++; }
	else if (fsu_rel_in(rel, FSU_HOME_DENY) || fsu_under(rel, FSU_TRASH)) return 1;
	const char *b = strrchr(rel, '/'); b = b ? b + 1 : rel; size_t n = strlen(b), k = strlen(".rudolf-part");
	if (*b == '.' && n > k + 1 && !strcmp(b + n - k, ".rudolf-part")) {
		char d[4100]; snprintf(d, sizeof d, "%.*s", (int)(b - rel), rel); return fsu_secret_name(d); }
	return fsu_secret_name(rel);
}
/* REL is a folder a secret is in, or may come to be in (.config, .local): moved, copied, replaced or deleted it would take the secret
   along, to a name nobody knows, or away. The desktop's own folders likewise, as a whole */
static int fsu_home_above(const char *rel)
{
	if (!*rel) return 0;   /* (the folder itself: each request says so in its own words) */
	for (int i = 0; FSU_HOME_DENY[i]; i++) if (fsu_under(FSU_HOME_DENY[i], rel)) return 1;
	return fsu_under(FSU_TRASH, rel) || !strcmp(rel, REC_DIR);
}
/* (1.6.4 Part 20, "Dual boot and other drives": an internal partition opened for another account or another sign-in, by
   rudolfd's devplug mount-internal: /media/NAME, never reached; fsu_media_deny, below, fills it as root before each request) */
#define FSU_MAXM 16
static char fsu_mdeny[FSU_MAXM][300]; static int fsu_nmd;
static int fsu_denied(const char *p)
{
	if (!p || *p != '/') return 1;
	for (int i = 0; i < fsu_nmd; i++) if (fsu_under(p, fsu_mdeny[i])) return 1;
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

/* ---- the same places by device and inode (stat'ed as root before the child becomes the user): a second mount of one of them
   is the same object, whatever path it has. fsu_S: the places a walk up stops at (an open share's own folder, under rudolfd's
   run folder; an account's folder, under the accounts' store), fsu_slash: / */
typedef struct { dev_t d; ino_t i; } fsu_di_t;
#define FSU_MAXD 256
static fsu_di_t fsu_D[FSU_MAXD], fsu_S[FSU_MAXR], fsu_slash; static int fsu_nD, fsu_nS, fsu_have_slash;
static void fsu_di_add(fsu_di_t *set, int *n, int max, const char *p)
{
	struct stat st; if (*n < max && p && *p && !stat(p, &st)) { set[*n].d = st.st_dev; set[*n].i = st.st_ino; (*n)++; }
}
static int fsu_di_in(const fsu_di_t *set, int n, const struct stat *st)
{
	for (int i = 0; i < n; i++) if (set[i].d == st->st_dev && set[i].i == st->st_ino) return 1;
	return 0;
}
static int fsu_never(const struct stat *st) { return st && fsu_di_in(fsu_D, fsu_nD, st); }
static void fsu_home_deny_add(const char *home)
{
	char e[700]; for (int j = 0; FSU_HOME_DENY[j]; j++) { snprintf(e, sizeof e, "%s/%s", home, FSU_HOME_DENY[j]); fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, e); }
}
static void fsu_di_setup(void)
{
	fsu_nD = fsu_nS = 0; fsu_have_slash = 0;
	for (int i = 0; FSU_DENY[i]; i++) fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, FSU_DENY[i]);
	fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, home_root);   /* (the accounts' store itself: an account's folder is reached as a place, below) */
	char e[700];
	for (int i = 0; FSU_ETC_DENY[i]; i++) { if (strchr(FSU_ETC_DENY[i], '*')) continue;
		snprintf(e, sizeof e, "/etc/%s", FSU_ETC_DENY[i]); fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, e);
		snprintf(e, sizeof e, "%s/etc/%s", fsu_debian, FSU_ETC_DENY[i]); fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, e); }
	snprintf(e, sizeof e, "%s/root", fsu_debian); fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, e);
	fsu_home_deny_add(fsu_shared_top);
	for (int i = 0; i < fsu_nmd; i++) fsu_di_add(fsu_D, &fsu_nD, FSU_MAXD, fsu_mdeny[i]);   /* (another sign-in's internal drive, wherever it is mounted) */
	for (int i = 0; i < fsu.nr; i++) {
		if (fsu.r[i].home) { fsu_home_deny_add(fsu.r[i].p); fsu_di_add(fsu_S, &fsu_nS, FSU_MAXR, fsu.r[i].p); }
		else if (fsu_under(fsu.r[i].p, SHARES_DIR)) fsu_di_add(fsu_S, &fsu_nS, FSU_MAXR, fsu.r[i].p);
	}
	struct stat st; if (!stat("/", &st)) { fsu_slash.d = st.st_dev; fsu_slash.i = st.st_ino; fsu_have_slash = 1; }
}
/* a folder (any descriptor of it), and every folder above it as the kernel has it, up to / or a place a walk stops at: none of
   the places never shown. A folder above that cannot be opened, or a top that is not /, is refused. */
static int fsu_dir_safe(int dfd)
{
	int cur = fcntl(dfd, F_DUPFD_CLOEXEC, 3); if (cur < 0) return 0;
	for (int k = 0; k < 256; k++) {
		struct stat st; if (fstat(cur, &st) || !S_ISDIR(st.st_mode)) break;
		if (fsu_never(&st)) break;
		if (fsu_di_in(fsu_S, fsu_nS, &st) || (fsu_have_slash && st.st_dev == fsu_slash.d && st.st_ino == fsu_slash.i)) { close(cur); return 1; }
		int up = openat(cur, "..", O_PATH | O_DIRECTORY | O_CLOEXEC); if (up < 0) break;   /* (O_PATH: a folder above may be search-only, 0711) */
		struct stat u; if (fstat(up, &u) || (u.st_dev == st.st_dev && u.st_ino == st.st_ino)) { close(up); break; }
		close(cur); cur = up;
	}
	close(cur); return 0;
}
static int fsu_here_safe(const char *p)
{
	int d = open(p, O_PATH | O_DIRECTORY | O_CLOEXEC); if (d < 0) return 0;
	int ok = fsu_dir_safe(d); close(d); return ok;
}
static int fsu_parent_safe(const char *p)
{
	char d[PATH_MAX]; if (!p || strlen(p) >= sizeof d) return 0;
	snprintf(d, sizeof d, "%s", p); size_t n = strlen(d); while (n > 1 && d[n - 1] == '/') d[--n] = 0;
	char *sl = strrchr(d, '/'); if (!sl) return 0; if (sl == d) sl[1] = 0; else *sl = 0;
	return fsu_here_safe(d);
}

/* ---- another account's folder, for one window (1.6.4 Part 20, item 2's follow-up, from #1298): POST fs/open?acct=ID&t=ANSWER
   turns home/admit's one-time answer (the administrator prompt, its password checked there) into a permission of its own for
   the window that asked, sent by it as grant= and ended by fs/release?grant= when it closes; it ends anyway with the session (a
   sign-out, a lock, another sign-in) and after 8 hours. A second window asks again. RUN/fs-grant/GRANT: "ID\nSESSION\nUNTIL\n". */
#define FSU_GRANT RUN "/fs-grant"
#define FSU_GRANT_SECS (8 * 3600)
#define FSU_GRANT_MAX 32
static int fsu_hex32(const char *s)
{
	if (!s || strlen(s) != 32) return 0;
	for (int i = 0; i < 32; i++) if (!((s[i] >= '0' && s[i] <= '9') || (s[i] >= 'a' && s[i] <= 'f'))) return 0;
	return 1;
}
/* GRANT's account, if it is a live permission of this session (else ""); an ended or old one deleted */
static int fsu_grant_read(const char *g, char *acct, size_t an)
{
	acct[0] = 0; if (!fsu_hex32(g)) return 0;
	char m[200]; int have = home_sess_mark(m, sizeof m);
	char p[200]; snprintf(p, sizeof p, FSU_GRANT "/%s", g);
	char *c = slurp(p, NULL); if (!c) return 0;
	char *l2 = strchr(c, '\n'), *l3 = l2 ? strchr(l2 + 1, '\n') : NULL; long long until = 0;
	if (l2 && l3) { *l2 = 0; *l3 = 0; until = atoll(l3 + 1); }
	int ok = l2 && l3 && have && !strcmp(l2 + 1, m) && until > (long long)time(NULL) && home_acct_ok(c);
	if (ok) snprintf(acct, an, "%s", c); else unlink(p);
	free(c); return ok;
}
static int fsu_grant_ok(const char *g, const char *acct) { char a[80]; return fsu_grant_read(g, a, sizeof a) && !strcmp(a, acct); }
/* how many live permissions this session has (others' and old ones deleted on the way); ACCT's among them when asked */
static int fsu_grant_count(const char *acct, int *has)
{
	DIR *d = opendir(FSU_GRANT); struct dirent *e; int n = 0; if (has) *has = 0;
	while (d && (e = readdir(d))) { if (!fsu_hex32(e->d_name)) continue; char a[80];
		if (fsu_grant_read(e->d_name, a, sizeof a)) { n++; if (has && acct && !strcmp(a, acct)) *has = 1; } }
	if (d) closedir(d);
	return n;
}
static int fsu_unlocked(const char *acct);
static void fsu_open(struct req *r)
{
	if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return; }
	const char *a = qparam(r->query, "acct"), *t = qparam(r->query, "t"); char s[80]; dlz_sess(s, sizeof s);
	if (!*s) { reply_err(r->fd, 409, "nobody is signed in"); return; }
	if (!strcmp(s, "guest")) { reply_err(r->fd, 403, "Guest cannot open another account's folder"); return; }
	if (!a || !home_acct_ok(a)) { reply_err(r->fd, 400, "acct: an account's id"); return; }
	if (!strcmp(a, s)) { reply_err(r->fd, 400, "that is your own folder"); return; }
	/* (the answer used up first, whatever follows: home/admit's, only to the administrator signed in, 60 s, once) */
	if (!t || !home_ticket_use(a, t, 0)) { reply_err(r->fd, 403, "only an administrator can open another account's folder, after the administrator prompt"); return; }
	int rt = home_root_fd(a); if (rt < 0) { reply_err(r->fd, 404, "no folder for that account"); return; } close(rt);
	if (!fsu_unlocked(a)) { reply_err(r->fd, 423, "that account's folder is locked: its files stay encrypted until it signs in"); return; }
	char m[200]; if (!home_sess_mark(m, sizeof m)) { reply_err(r->fd, 403, "nobody is signed in"); return; }
	mkdir(FSU_GRANT, 0700); if (chmod(FSU_GRANT, 0700)) {}
	if (fsu_grant_count(NULL, NULL) >= FSU_GRANT_MAX) { reply_err(r->fd, 429, "too many folders are open: close some windows first"); return; }
	unsigned char b[16]; char hx[33], p[200], l[400];
	if (getrandom(b, sizeof b, 0) != (ssize_t)sizeof b) { reply_err(r->fd, 500, "no permission could be made"); return; }
	for (int i = 0; i < 16; i++) sprintf(hx + 2 * i, "%02x", b[i]);
	explicit_bzero(b, sizeof b);
	snprintf(p, sizeof p, FSU_GRANT "/%s", hx); snprintf(l, sizeof l, "%s\n%s\n%lld\n", a, m, (long long)time(NULL) + FSU_GRANT_SECS);
	int fd = open(p, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (fd < 0 || write(fd, l, strlen(l)) != (ssize_t)strlen(l)) { if (fd >= 0) { close(fd); unlink(p); } reply_err(r->fd, 500, "no permission could be made"); return; }
	close(fd);
	health_add("security", "File Explorer: the folder of the account %.80s opened for one window, read only", a);
	str o = {0}; sadd(&o, "{\"ok\":true,\"grant\":\"%s\",\"path\":", hx); explicit_bzero(hx, sizeof hx);
	char d[400]; snprintf(d, sizeof d, "%s/%s", home_root, a); sjson(&o, d); sadd(&o, "}"); reply_json(r->fd, &o);
}

/* ---- the home's own Trash, seen as a folder: never by a path, for what a Linux app deleted there from a secret place has lost the name
   it was known by, and its records say where a thing may be put back to. The Trash's own requests open it, and check each item
   (FSU_TRASH: above) */
/* ---- what a path may be: FSU_NO, FSU_RO or FSU_RW (as written or as it really is: the same rules) */
static int fsu_level(const char *p)
{
	if (!p || *p != '/' || fsu_denied(p)) return FSU_NO;
	int best = -1; size_t bl = 0;
	for (int i = 0; i < fsu.nr; i++) { size_t l = strlen(fsu.r[i].p); if (fsu_under(p, fsu.r[i].p) && l >= bl) { best = i; bl = l; } }
	if (best < 0) return FSU_NO;
	const fsu_root_t *x = &fsu.r[best];
	if (strstr(p + bl, "/.")) {   /* (nothing hidden below a place; with all=1 the home's own and the disk's, to read) */
		if (fsu_secret_name(p + bl) || (x->home && fsu_under(p + bl + 1, FSU_TRASH))) return FSU_NO;
		if (fsu_hid && x->home && x->lvl == FSU_RW) return FSU_RW;   /* (1.6.5 Part 18, item 1: the account's own, renamed, moved or trashed: fsu_hid_why too) */
		if (!fsu_all || !(x->home || (fsu_disk && (fsu_under(p, PERSIST) || fsu_under(p, "/live/media"))))) return FSU_NO;
		if (fsu_under(p, PERSIST "/home")) return FSU_NO;   /* (the desktop's own store there: the accounts' record, the browser's data) */
		return FSU_RO; }
	if (x->below == 1 && !p[bl]) return FSU_RO;       /* (/media itself: the drives are listed, nothing made there) */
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
	if (fsu_level(t) < want) return 0;
	/* (and by device and inode: it and every folder above it, as the kernel has them) */
	struct stat st; if (fstat(fd, &st) || fsu_never(&st)) return 0;
	if (S_ISDIR(st.st_mode)) return fsu_dir_safe(fd);
	char *sl = strrchr(t, '/'); if (!sl || !sl[1]) return 0;
	char base[NAME_MAX + 1]; snprintf(base, sizeof base, "%s", sl + 1); if (sl == t) sl[1] = 0; else *sl = 0;
	int dfd = open(t, O_PATH | O_DIRECTORY | O_CLOEXEC); if (dfd < 0) return 0;
	struct stat x; int same = !fstatat(dfd, base, &x, AT_SYMLINK_NOFOLLOW) && x.st_dev == st.st_dev && x.st_ino == st.st_ino;
	int ok = same && fsu_dir_safe(dfd); close(dfd); return ok;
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
/* ---- 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): the account's own hidden files renamed, moved, put in the Trash and taken out of
   it, asked for with hid=1. fsu_level gives the home's hidden names FSU_RW then, but for the secret ones; what follows says which
   of them stay where they are all the same. Most of what is secret is known by where it is in the home (FSU_HOME_DENY), so a
   folder above it, moved, would take it to a name nobody knows: such a folder is never moved, whether the secret is there yet or not
   (an app may make it at any moment), and nothing is given such a folder's name. */
/* C (a path as it really is) below the signed-in account's home, or NULL */
static const char *fsu_home_rel(const char *c)
{
	for (int i = 0; i < fsu.nr; i++) if (fsu.r[i].home && fsu.r[i].lvl == FSU_RW && fsu_under(c, fsu.r[i].p)) { const char *e = c + strlen(fsu.r[i].p); return *e ? e + 1 : e; }
	return NULL;
}
static int fsu_hid_is(const char *c) { const char *l = fsu_home_rel(c); return l && (*l == '.' || strstr(l, "/.")); }
/* why C itself may not be moved, trashed or made, or NULL */
static const char *fsu_hid_why(const char *c)
{
	const char *l = fsu_home_rel(c); if (!l || !*l) return "not a place this account can reach";
	for (int i = 0; FSU_HOME_DENY[i]; i++) if (fsu_under(FSU_HOME_DENY[i], l)) return "programs keep passwords and keys in that folder, so it stays where it is";
	if (fsu_under(FSU_TRASH, l)) return "the Trash is in that folder, so it stays where it is";
	if (fsu_under(l, REC_DIR)) return "Rudolf OS keeps recovered files there, so it stays where it is";
	for (int i = 0; i < fsu.nr; i++) if (fsu_under(fsu.r[i].p, c)) return "Wine\xE2\x80\x99s C: drive is in that folder, so it stays where it is";
	return NULL;
}
/* NAME in the folder PD, and all that is in it: nothing secret there, by name or by inode (0). 1 something is, 2 a part of it cannot be
   looked at (so it is not known), 3 too much to look through. Never through a link, never onto another file system */
#define FSU_HID_MAX 3000000L
/* (WANT: what the caller found under that name and will move. Another thing there now: 4. Without it, a name changed and changed back in time
   would have one folder looked through and another one moved) */
static int fsu_hid_scan(int pd, const char *name, long *left, int depth, const struct stat *want)
{
	struct stat st; if (fsu_secret_name(name)) return 1;
	if (fstatat(pd, name, &st, AT_SYMLINK_NOFOLLOW)) return errno == ENOENT ? 0 : 2;
	if (want && (st.st_dev != want->st_dev || st.st_ino != want->st_ino)) return 4;
	if (fsu_never(&st)) return 1;
	if (!S_ISDIR(st.st_mode)) return 0;
	if (depth > 200) return 3;
	int d = openat(pd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); DIR *x = d < 0 ? NULL : fdopendir(d); struct stat in;
	if (!x) { if (d >= 0) close(d); return 2; }
	int rc = fstat(d, &in) || in.st_dev != st.st_dev ? 2 : in.st_ino != st.st_ino ? 4 : fsu_never(&in) ? 1 : 0; struct dirent *e;
	while (!rc && (errno = 0, e = readdir(x))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		if (--*left < 0) { rc = 3; break; }
		int look = e->d_type == DT_DIR || e->d_type == DT_UNKNOWN || fsu_secret_name(e->d_name);
		for (int i = 0; !look && i < fsu_nD; i++) look = fsu_D[i].i == e->d_ino;   /* (a file's inode is in the list: no need to stat each) */
		if (!look) continue;
		if (e->d_type == DT_DIR && !fstatat(d, e->d_name, &in, AT_SYMLINK_NOFOLLOW) && in.st_dev != st.st_dev) { rc = 2; break; }
		rc = fsu_hid_scan(d, e->d_name, left, depth + 1, NULL);
	}
	if (!rc && errno) rc = 2;
	closedir(x); return rc;
}
/* why NAME in PD may not be taken elsewhere for what is in it, or NULL */
static const char *fsu_hid_in(int pd, const char *name, const struct stat *want)
{
	long left = FSU_HID_MAX; int k = fsu_hid_scan(pd, name, &left, 0, want);
	return !k ? NULL : k == 1 ? "passwords or keys are in that folder, so it stays where it is" : k == 2 ? "a part of that folder cannot be looked at, so it stays where it is"
		: k == 4 ? "it changed while it was being looked at: try again" : "that folder holds too much to look through, so it stays where it is";
}
/* the folder C (as it really is), opened and still that one; -1 when it is not, or is no place to change */
static int fsu_hid_dir(const char *c)
{
	char l[64], t[PATH_MAX]; int d = open(c, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) return -1;
	snprintf(l, sizeof l, "/proc/self/fd/%d", d); ssize_t n = readlink(l, t, sizeof t - 1);
	if (n > 0) { t[n] = 0; if (!strcmp(t, c) && fsu_fd_ok(d, FSU_RW)) return d; }
	close(d); return -1;
}
static int fsut_split(const char *p, char *c, size_t cn, char *name, size_t nn);   /* (rudolfd-trash.inc) */
/* fs/move with hid=1, after fs_do's own checks: 1 when it was answered here, 0 when neither end is hidden (then as any other move) */
static int fsu_hid_move(struct req *r, const char *fa, const char *ta)
{
	static const char NO[] = "not a place this account can reach";
	char c[2][PATH_MAX], f[2][PATH_MAX + NAME_MAX + 4], n[2][NAME_MAX + 2]; const char *a[2] = { fa, ta }, *why = NULL; int d[2] = { -1, -1 };
	for (int i = 0; i < 2; i++) { if (!fsut_split(a[i], c[i], sizeof c[i], n[i], sizeof n[i])) { reply_err(r->fd, 403, NO); return 1; } snprintf(f[i], sizeof f[i], "%s/%s", c[i], n[i]); }
	if (!fsu_hid_is(f[0]) && !fsu_hid_is(f[1])) return 0;
	for (int i = 0; i < 2 && !why; i++) if (fsu_hid_is(f[i])) why = fsu_hid_why(f[i]);
	if (why) { reply_err(r->fd, 403, why); return 1; }
	/* (from here on by the two folders as they were opened: a name or a link changed meanwhile leads nowhere else) */
	struct stat st, s2; d[0] = fsu_hid_dir(c[0]); d[1] = fsu_hid_dir(c[1]);
	if (d[0] < 0 || d[1] < 0) reply_err(r->fd, 403, NO);
	else if (fstatat(d[0], n[0], &st, AT_SYMLINK_NOFOLLOW) || S_ISLNK(st.st_mode)) reply_err(r->fd, 404, "not found");
	else if ((why = fsu_hid_in(d[0], n[0], &st))) reply_err(r->fd, 403, why);
	else if (dl_renameat(d[0], n[0], d[1], n[1])) { int e = errno;
		if (e == EEXIST) reply_err(r->fd, 409, "something with that name is already there");
		else reply_err(r->fd, e == EXDEV ? 409 : e == EACCES || e == EPERM ? 403 : e == EINVAL ? 400 : 500, e == EXDEV ? "another drive: copy it, then delete it" : e == EINVAL ? "a folder cannot go inside itself" : strerror(e)); }
	/* (another thing put under that name since it was looked through: back with it) */
	else if (fstatat(d[1], n[1], &s2, AT_SYMLINK_NOFOLLOW) || s2.st_dev != st.st_dev || s2.st_ino != st.st_ino) { dl_renameat(d[1], n[1], d[0], n[0]); reply_err(r->fd, 409, "it changed while it was being moved: try again"); }
	else reply_ok(r->fd, "moved");
	for (int i = 0; i < 2; i++) if (d[i] >= 0) close(d[i]);
	return 1;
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
/* ---- 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"): an internal partition (Windows' on a dual-boot computer,
   another disk inside the computer) opens only after the administrator prompt, as udisks has it on other desktops (Windows' user
   folders, other people's too, are on it); USB drives, SD cards, discs and network shares stay open to every account. It is
   mounted for the account signed in (FAT, exFAT and NTFS with its own user and group, umask 0077: devplug mount-internal), for
   that sign-in only: a sign-out or another sign-in unmounts it (devplug owner, at each), and until then File Explorer's requests
   of any other account or sign-in never reach it (fsu_media_deny). The other drives with no Linux owners of their own are
   mounted again for whoever signs in (devplug owner). The live system, started from a stick with nothing saved, opens internal
   partitions as before. */
#ifndef FSU_SYS
#define FSU_SYS "/sys"
#endif
#ifndef FSU_MEDIA
#define FSU_MEDIA "/media"
#endif
static char fsu_sys[256] = FSU_SYS;
/* 1: DEV is a partition (or a whole disk) inside the computer: not a USB drive, not an SD card, not a disc; as devplug's removable() */
static int fsu_drive_internal(const char *dev)
{
	if (live || !dev || !safe_word(dev, 32) || !strncmp(dev, "sr", 2)) return 0;
	char p[600], l[PATH_MAX], disk[64]; snprintf(p, sizeof p, "%s/class/block/%s", fsu_sys, dev);
	ssize_t n = readlink(p, l, sizeof l - 1); if (n <= 0) return 0; l[n] = 0;
	snprintf(disk, sizeof disk, "%s", dev);
	snprintf(p, sizeof p, "%s/class/block/%s/partition", fsu_sys, dev);
	if (!access(p, F_OK)) { char *e = strrchr(l, '/'); if (e) { *e = 0; char *b = strrchr(l, '/'); if (b && safe_word(b + 1, 32)) snprintf(disk, sizeof disk, "%s", b + 1); } }
	snprintf(p, sizeof p, "%s/block/%s/removable", fsu_sys, disk); char *c = slurp(p, NULL); int rm = c && c[0] == '1'; free(c);
	if (rm) return 0;
	char rp[PATH_MAX]; snprintf(p, sizeof p, "%s/block/%s/device", fsu_sys, disk);
	if (realpath(p, rp)) {
		if (strstr(rp, "/usb")) return 0;
		if (strstr(rp, "/mmc")) { snprintf(p, sizeof p, "%s/block/%s/device/type", fsu_sys, disk); c = slurp(p, NULL); int sd = c && !strncmp(c, "SD", 2); free(c); if (sd) return 0; }
	}
	return 1;
}
/* which sign-in it is, as devplug's session_mark has it (the session file's inode and time in seconds) */
static int fsu_drive_mark(char *o, size_t n)
{
	o[0] = 0; struct stat st; if (stat(HOME_SESSION, &st) || !st.st_size) return 0;
	snprintf(o, n, "%llu.%lld", (unsigned long long)st.st_ino, (long long)st.st_mtim.tv_sec); return 1;
}
/* RUN/drives/DEV (devplug's record of a drive it mounted), or NULL */
static char *fsu_drive_rec(const char *dev)
{
	if (!safe_word(dev, 32)) return NULL;
	char p[200]; snprintf(p, sizeof p, RUN "/drives/%s", dev); return slurp(p, NULL);
}
/* an internal drive's record: opened for this sign-in, as the user fsu acts as */
static int fsu_drive_mine(const char *rec)
{
	char m[200]; if (!rec || fsu.kind != 1 || *fsu.other || !fsu_drive_mark(m, sizeof m)) return 0;
	const char *o = dj_get(rec, "owner"); char *ss = dj_str(dj_get(rec, "sess"));
	int ok = o && (uid_t)atol(dj_ws(o)) == fsu.uid && ss && !strcmp(ss, m); free(ss); return ok;
}
static void fsu_media_deny(void)
{
	fsu_nmd = 0; DIR *d = opendir(RUN "/drives"); struct dirent *e;
	while (d && (e = readdir(d))) {
		if (!safe_word(e->d_name, 32)) continue;
		char *c = fsu_drive_rec(e->d_name); const char *in = c ? dj_get(c, "internal") : NULL;
		if (in && !strncmp(dj_ws(in), "true", 4) && !fsu_drive_mine(c) && fsu_nmd < FSU_MAXM) snprintf(fsu_mdeny[fsu_nmd++], sizeof fsu_mdeny[0], "%s/%s", FSU_MEDIA, e->d_name);
		free(c);
	}
	if (d) closedir(d);
}
/* 1.6.4 (docs/plan-1.6.4.md Part 20, "Windows on Rudolf OS's own disk"; track DO): Rudolf OS's own disk, and the partitions of it
   devplug would open (Windows' beside it, after the administrator prompt), as the drives helper's own-parts says them: asked once
   for each GET disks and each internal mount. What it says opens nothing (devplug mount-internal checks again); it lets GET disks
   say "system" and "opens", and a mount of the rest of that disk be refused before an administrator is asked */
#define FSU_OWNMAX 64
static char fsu_own_disk[8][33], fsu_own_part[FSU_OWNMAX][33]; static int fsu_own_nd, fsu_own_np;
static void fsu_own_load(void)
{
	fsu_own_nd = fsu_own_np = 0;
	if (live || root_home_here) return;
	const char *av[] = { "drives", "own-parts", NULL };
	char *o = root_out(av, 0), *save = NULL;
	for (char *l = strtok_r(o, "\n", &save); l; l = strtok_r(NULL, "\n", &save)) {
		if (!strncmp(l, "disk ", 5) && safe_word(l + 5, 32) && fsu_own_nd < 8) snprintf(fsu_own_disk[fsu_own_nd++], 33, "%s", l + 5);
		else if (!strncmp(l, "part ", 5) && safe_word(l + 5, 32) && fsu_own_np < FSU_OWNMAX) snprintf(fsu_own_part[fsu_own_np++], 33, "%s", l + 5);
	}
	free(o);
}
static int fsu_own_is_disk(const char *d) { for (int i = 0; i < fsu_own_nd; i++) if (!strcmp(fsu_own_disk[i], d)) return 1; return 0; }
static int fsu_own_opens(const char *p) { for (int i = 0; i < fsu_own_np; i++) if (!strcmp(fsu_own_part[i], p)) return 1; return 0; }
/* the disk a partition is on, from the stand-in or real /sys (its class/block link's folder above it), or "" */
static void fsu_disk_of(const char *dev, char *disk, size_t dn)
{
	disk[0] = 0; if (!safe_word(dev, 32)) return;
	char p[600], l[PATH_MAX]; snprintf(p, sizeof p, "%s/class/block/%s", fsu_sys, dev);
	ssize_t n = readlink(p, l, sizeof l - 1); if (n <= 0) return; l[n] = 0;
	snprintf(p, sizeof p, "%s/class/block/%s/partition", fsu_sys, dev);
	if (access(p, F_OK)) { snprintf(disk, dn, "%s", dev); return; }
	char *e = strrchr(l, '/'); if (!e) return; *e = 0; char *b = strrchr(l, '/'); if (b && safe_word(b + 1, 32)) snprintf(disk, dn, "%s", b + 1);
}
/* POST mount?dev=DEV for an internal partition, body {"n":ADMINISTRATOR,"p":PASSWORD} (or "fp:" and a finger's answer): the
   administrator prompt, checked here (desk_admin_check: its lockout and log); an account signed in, never Guest or nobody; said
   in the security log. Without the answer: 403 {"ok":false,"error",...,"prompt":"admin","internal":true}, so the page asks */
static void fsu_mount_internal(struct req *r, const char *dev)
{
	if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return; }
	char s[80]; dlz_sess(s, sizeof s);
	/* (track DO: on Rudolf OS's own disk only what devplug would open, Windows' beside it; the rest refused with devplug's words,
	    before an administrator is asked for nothing) */
	{ char dk[40]; fsu_disk_of(dev, dk, sizeof dk); fsu_own_load(); if (*dk && fsu_own_is_disk(dk) && !fsu_own_opens(dev)) { reply_err(r->fd, 403, "this is Rudolf OS's own disk"); return; } }
	if (!*s || !strcmp(s, "guest") || !home_acct_ok(s)) { reply_err(r->fd, 403, !*s ? "an internal drive opens once an account is signed in, after the administrator prompt" : "Guest cannot open a drive inside this computer"); return; }
	char *an = NULL, *ap = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	int adm = an && ap && *an && *ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
	dfree_secret(ap);
	if (adm) {
		free(an); str o = {0}; sadd(&o, "{\"ok\":false,\"error\":");
		sjson(&o, adm > 0 && *why ? why : "a drive inside this computer (Windows', or another disk) opens after the administrator prompt");
		sadd(&o, ",\"prompt\":\"admin\",\"internal\":true}"); reply(r->fd, adm == 429 ? 429 : 403, "application/json", o.b, o.n, NULL); free(o.b); return;
	}
	char who[64]; size_t i = 0; for (; an[i] && i < sizeof who - 1; i++) who[i] = (unsigned char)an[i] >= ' ' && an[i] != 0x7f ? an[i] : '_'; who[i] = 0; free(an);
	/* (1.6.5 Part 9, item 10: ro=1, opened to copy from it only) */
	const char *roq = qparam(r->query, "ro"); const char *av[] = { "drives", "mount-internal", dev, roq && !strcmp(roq, "1") ? "ro" : NULL, NULL };
	int st = root_run(av);
	if (st) { reply_err(r->fd, st == 2 ? 403 : 500, st == 2 ? "this drive may not be opened here" : "could not mount this partition (open for someone else, or not readable)"); return; }
	health_add("security", "the drive %s inside this computer was opened for the account %.80s, with the administrator %s's permission", dev, s, who);
	reply_ok(r->fd, "mounted");
}
/* GET disks: each partition's "internal" (it asks for the administrator), and from devplug's record "readonly", "why" (Windows
   did not shut down fully) and "mine" (an internal one opened for this sign-in) */
static void fsu_disk_part_json(str *s, const char *dev)
{
	sadd(s, ",\"internal\":%s", fsu_drive_internal(dev) ? "true" : "false");
	if (fsu_own_opens(dev)) sadd(s, ",\"opens\":true");   /* (track DO: Windows' on Rudolf OS's own disk; fsu_own_load first) */
	char *c = fsu_drive_rec(dev); if (!c) return;
	const char *ro = dj_get(c, "readonly"); char *w = dj_str(dj_get(c, "why"));
	sadd(s, ",\"readonly\":%s", ro && !strncmp(dj_ws(ro), "true", 4) ? "true" : "false");
	if (w && *w) { sadd(s, ",\"why\":"); sjson(s, w); }
	const char *in = dj_get(c, "internal");
	if (in && !strncmp(dj_ws(in), "true", 4)) {
		memset(&fsu, 0, sizeof fsu); char sn[80]; dlz_sess(sn, sizeof sn);
		if (*sn && strcmp(sn, "guest") && home_acct_ok(sn)) { fsu.kind = 1; unsigned au = au_uid(sn); fsu.uid = au ? au : (uid_t)1000; }
		sadd(s, ",\"mine\":%s", fsu_drive_mine(c) ? "true" : "false");
	}
	free(w); free(c);
}
/* a sign-in, a sign-out, Guest's start, rudolfd's start: the drives mounted again for whoever is signed in now */
static void fsu_drive_owner_sync(void)
{
	if (root_home_here) return;
	const char *av[] = { "drives", "drive-owner", NULL }; root_run(av);
}

static char *fsw_path[]; static int fsw_n;   /* (item 4: the folders fs/watch names, rudolfd-fswatch.inc) */
/* everything about the request's doer and places; 0, or the status to answer with (why: what to say) */
/* ID is an administrator's, by the accounts' record */
static int fsu_id_admin(const char *id)
{
	dls l; if (!dls_open(&l)) return 0; char *list = dls_accounts(&l); int ok = 0;
	for (int i = 0; list && !ok; i++) { const char *a = dj_at(list, i); if (!a) break; char x[80]; dacct_id(a, x, sizeof x); if (strcmp(x, id)) continue;
		char *role = dj_str(dj_get(a, "r")); ok = role && !strcmp(role, "admin"); free(role); }
	free(list); dls_close(&l); return ok;
}
static int fsu_setup(struct req *r, const char *op, char *why, size_t wn)
{
	memset(&fsu, 0, sizeof fsu); fsu_all = fsu_disk = fsu_hid = 0;
	char s[80]; dlz_sess(s, sizeof s);
	fsu.kind = !*s ? 0 : !strcmp(s, "guest") ? 2 : home_acct_ok(s) ? 1 : 0;
	if (fsu.kind == 1) snprintf(fsu.acct, sizeof fsu.acct, "%s", s);
	unsigned au = fsu.kind == 1 ? au_uid(fsu.acct) : 0;
	char nm[32] = "";
	if (au) { au_name(au, nm, sizeof nm); fsu.uid = au; fsu.gid = au; fsu_groups(nm, au); }
	else fsu_desktop_user();   /* (nobody, Guest, or accounts without users of their own: the desktop's user) */
	fsu_media_deny();   /* (1.6.4 Part 20: the internal drives opened for another sign-in) */
	/* the paths the request names */
	const char *ps[FSU_MAXP] = { NULL }; int np = 0;
	if (!strcmp(op, "copy") || !strcmp(op, "move")) { ps[np++] = qparam(r->query, "from"); ps[np++] = qparam(r->query, "to"); }
	else if (!strcmp(op, "watch")) { while (np < fsw_n && np < FSU_MAXP) { ps[np] = fsw_path[np]; np++; } }   /* (its folders are the body's) */
	else ps[np++] = qparam(r->query, "path");
	int ro = !strcmp(op, "list") || !strcmp(op, "read") || !strcmp(op, "search") || !strcmp(op, "hash") || !strcmp(op, "tree") || !strcmp(op, "trash-list") || !strcmp(op, "watch") || !strcmp(op, "perm");
	/* another account's folder: an administrator's, read only, as that account's user */
	char oth[80] = "";
	for (int i = 0; i < np; i++) { char o[80]; fsu_other_of(ps[i], o, sizeof o); if (*o) { if (*oth && strcmp(oth, o)) { snprintf(why, wn, "one account's folder at a time"); return 403; } snprintf(oth, sizeof oth, "%s", o); } }
	if (*oth) {
		if (fsu.kind != 1) { snprintf(why, wn, "%s", fsu.kind == 2 ? "Guest cannot open another account's folder" : "nobody is signed in"); return 403; }
		if (!home_acct_ok(oth)) { snprintf(why, wn, "no such account"); return 404; }
		if (!ro) { snprintf(why, wn, "another account's folder is read only"); return 403; }
		const char *g = qparam(r->query, "grant");
		if (!g || !fsu_grant_ok(g, oth)) { snprintf(why, wn, "only an administrator can open another account's folder, after the administrator prompt"); return 403; }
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
		char t[220]; int rl = snprintf(t, sizeof t, SHARES_DIR "/%u/", (unsigned)fsu.uid); if (rl > 0 && (size_t)rl + 16 < sizeof t) { snprintf(t, sizeof t, "%.*s", rl + 16, ps[i]); int had = 0; for (int j = 0; j < fsu.nr; j++) had |= !strcmp(fsu.r[j].p, t); if (!had) fsu_add(t, FSU_RW, 0, 0); }
	}
	/* the system's folders and Debian's, the apps' folders: read only */
	static const char *const SY[] = { "/usr", "/etc", "/opt", NULL };
	for (int i = 0; SY[i]; i++) { char d[300]; fsu_add(SY[i], FSU_RO, 0, 0); snprintf(d, sizeof d, "%s%s", fsu_debian, SY[i]); fsu_add(d, FSU_RO, 0, 0); }
	for (int i = 0; APP_VIEW_ROOTS[i]; i++) fsu_add(APP_VIEW_ROOTS[i], FSU_RO, 0, 0);
	/* Wine's C: (1.6.5, the owner: "Wine's C: drive needs to be visible"): a place each, so none of these is itself deleted or moved */
	if (fsu.kind == 1 && *nm) { static const char *const W[] = { "", "/users", "/users/rudolf", "/Program Files", "/Program Files (x86)", "/ProgramData" };
		char h[2][300], d[400]; snprintf(h[0], sizeof h[0], "%s/%s", au_homes, nm); snprintf(h[1], sizeof h[1], "%s/%s", home_root, fsu.acct);   /* (the home's two names: the Trash goes by the second) */
		for (int k = 0; k < 2; k++) {
			for (size_t i = 0; i < sizeof W / sizeof *W; i++) { snprintf(d, sizeof d, "%s/.wine/drive_c%s", h[k], W[i]); fsu_add(d, FSU_RW, 0, 0); }
			snprintf(d, sizeof d, "%s/.wine/drive_c/windows", h[k]); fsu_add(d, FSU_RO, 0, 0); } }
	/* (1.6.5) all=1: what is hidden too, to look at and copy from */
	{ const char *al = qparam(r->query, "all"); if (fsu.kind == 1 && al && !strcmp(al, "1") && (!strcmp(op, "list") || !strcmp(op, "read") || !strcmp(op, "tree") || !strcmp(op, "hash") || !strcmp(op, "copy"))) {
		fsu_all = 1; if (fsu_id_admin(fsu.acct)) { fsu_disk = 1; fsu_add(PERSIST, FSU_RO, 0, 2); fsu_add("/live/media", FSU_RO, 0, 2); } }
	/* (1.6.5 Part 18, item 1 e) fs/search: the account's own home alone, an administrator's too: never the rest of the disk */
	  if (fsu.kind == 1 && al && !strcmp(al, "1") && !strcmp(op, "search")) fsu_all = 1; }
	/* (1.6.5 Part 18, item 1) hid=1: the account's own hidden files changed, by these requests alone (never with all=1, never another account's: above) */
	{ const char *h = qparam(r->query, "hid"); fsu_hid = fsu.kind == 1 && h && !strcmp(h, "1") && (!strcmp(op, "move") || !strcmp(op, "trash") || !strcmp(op, "trash-list") || !strcmp(op, "trash-restore")); }
	if (!ro) fsu_share_group();
	return 0;
}
/* in the child: become the account's user, for good */
static int fsu_become(void)
{
	if (!fsu.uid || !fsu.gid) return -1;   /* (never root) */
	ld_privfds_close();   /* (1.6.4 Part 11, item 5: nothing of rudolf-launchd's or rudolf-rootd's in the account's child) */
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
	char why[200]; struct req q = *r; snprintf(q.query, sizeof q.query, "all=1"); fsu_setup(&q, "list", why, sizeof why);
	str s = {0}; char nm[32] = ""; if (fsu.kind == 1 && fsu.uid != (uid_t)home_uid) au_name(fsu.uid, nm, sizeof nm);
	sadd(&s, "{\"ok\":true,\"who\":\"%s\",\"user\":\"%s\",\"uid\":%u,\"places\":[", fsu.kind == 1 ? "account" : fsu.kind == 2 ? "guest" : "nobody", *nm ? nm : "rudolf", (unsigned)fsu.uid);
	int k = 0;
	for (int i = 0; i < fsu.nr; i++) {
		const fsu_root_t *x = &fsu.r[i]; struct stat st; const char *w = strstr(x->p, "/.wine/drive_c"); int mine = w && fsu.kind == 1 && *nm && fsu_under(x->p, au_homes) && !fsu_under(x->p, fsu_shared_top);
		if ((mine && w[14]) || (w && !mine && fsu_under(x->p, home_root)) || stat(x->p, &st) || !S_ISDIR(st.st_mode)) continue;   /* (of Wine's C: the drive alone) */
		const char *kind = x->home ? "home" : mine ? "wine" : x->below == 2 ? (!strcmp(x->p, PERSIST) ? "disk" : "boot") : !strcmp(x->p, "/media") ? "drives" : fsu_under(x->p, fsu_shared_top) ? "shared" : !strncmp(x->p, fsu_debian, strlen(fsu_debian)) ? "debian"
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
			int op = 0; fsu_grant_count(e->d_name, &op);
			sadd(&s, ",\"unlocked\":%s,\"open\":%s}", fsu_unlocked(e->d_name) ? "true" : "false", op ? "true" : "false"); }
		if (d) closedir(d);
	}
	sadd(&s, "]}"); reply_json(r->fd, &s);
}

/* fs/...: the request done by a child that is the account's user (fs_do, rudolfd.c); fs/places, POST fs/open?acct=ID&t=ANSWER
   (another account's folder for one window) and POST fs/release?grant=GRANT (that window closed: its permission ended) answered here */
static void fsut_list(struct req *r);
static void fsut_restore(struct req *r);
static void fsut_empty(struct req *r);
static const char *fsw_parse(struct req *r);   /* (item 4: rudolfd-fswatch.inc) */
static void fsw_watch(struct req *r);
static void fsp_req(struct req *r, int set);   /* (item 3: rudolfd-fsperm.inc) */
static void api_fs(struct req *r, const char *op)
{
	if (!strcmp(op, "places")) { fsu_places(r); return; }
	if (!strcmp(op, "open")) { fsu_open(r); return; }
	if (!strcmp(op, "release")) {
		if (strcmp(r->method, "POST")) { reply_err(r->fd, 405, "use POST"); return; }
		const char *g = qparam(r->query, "grant");
		if (!fsu_hex32(g)) { reply_err(r->fd, 400, "grant: a window's permission"); return; }
		char p[200]; snprintf(p, sizeof p, FSU_GRANT "/%s", g); unlink(p); reply_ok(r->fd, "closed"); return;
	}
	int watch = !strcmp(op, "watch");
	if (watch) { const char *w = strcmp(r->method, "POST") ? "use POST" : fsw_parse(r); if (w) { reply_err(r->fd, strcmp(r->method, "POST") ? 405 : 400, w); return; } }
	int perm = !strcmp(op, "perm"), set = perm && !strcmp(r->method, "POST");
	char why[200] = ""; int st = fsu_setup(r, set ? "perm=" : op, why, sizeof why);   /* (item 3: changed, so never another account's folder) */
	if (st) { reply_err(r->fd, st, why); return; }
	fsu_di_setup();   /* (as root, before the child: the places never shown by device and inode) */
	if (watch) { fsw_watch(r); return; }   /* (item 4: stays open, so this process itself becomes the user: one a stream, not two) */
	if (perm) { fsp_req(r, set); return; }   /* (item 3: as the user too; what needs an administrator handed back, one open file) */
	pid_t c = fork();
	if (c < 0) { reply_err(r->fd, 500, "could not start"); return; }
	if (!c) {
		if (fsu_become()) { reply_err(r->fd, 500, "could not act as the account's own user"); _exit(0); }
		/* (item 5: the Trash of the home and of each drive, rudolfd-trash.inc; fs/trash itself with the paths, in fs_do) */
		if (!strcmp(op, "trash-list")) fsut_list(r);
		else if (!strcmp(op, "trash-restore")) fsut_restore(r);
		else if (!strcmp(op, "trash-empty")) fsut_empty(r);
		else fs_do(r, op);
		_exit(0);
	}
	int ws; while (waitpid(c, &ws, 0) < 0 && errno == EINTR) {}
}
