/* (included by rudolfd.c, after rudolfd-desktop.inc: dsha256) ---------- 1.6.3 (docs/plan-1.6.3.md Part 5, proof 2): an account's
 * websites in its own encrypted folder while Oracle's tabs are the page's own.
 * Oracle's tabs on the Chromium desktop are Controlled Frames of the shell, each account in its own partition of the shell's one
 * profile (iso/shell/shell.js partName: "persist:web-a" + the account's id). Proof 1 (iso/qt/native/oraencpart63_t.js) found that
 * every website of an account -- cookies, localStorage, IndexedDB, service workers, cache -- lives in ONE folder of that profile,
 *   <the profile>/Default/Storage/ext/<the shell's storage key>/<sha256 of the partition's name without "persist:", 6 bytes, hex>
 * and nothing of it in the profile's shared files. So with "Keep my websites encrypted with my account" on, the account's
 * encrypted Oracle folder (/persist/oracle/ID/inpage: the home folder's key, locked at sign-out) is mounted over exactly that
 * folder before the shell's first tab of the account opens, and taken away at sign-out:
 *   GET  oracle/inpage?acct=ID   {"ok","mounted","sealed","why"}: whether this account's websites are in its encrypted folder now
 *   POST oracle/inpage?acct=ID   the mount (drives web-mount ACCT through the drives helper): 200, or 409 with why not
 * Only for the account signed in now (its own sign-in's session, not merely a name of the right shape: acct_mine, and stricter --
 * nobody signed in is refused here), never Guest, only with the setting on and the folder open. The other account's folder is
 * never mounted: the mount is the session's account's, and a mount of another account still there is taken away first.
 *
 * How it is made safe. Everything under the profile belongs to the desktop's user (the browser), so every folder on the way is
 * opened by descriptor, one name at a time, with no link followed and no other mount crossed (openat2: RESOLVE_BENEATH,
 * RESOLVE_NO_SYMLINKS, RESOLVE_NO_XDEV), each checked to be a folder of the desktop's user; the mount is made onto that descriptor
 * (open_tree and move_mount), so nothing can be swapped in between the check and the mount, and nothing outside the profile can
 * ever be mounted over. Where in the profile it lands cannot matter for whose data is readable: the browser already reads the
 * signed-in account's folder (it is its user's), and no other account's is ever mounted. The shell's storage key (a base64 hash
 * whose "/" characters make folders of their own) is the one 45-character "i..." path under Storage/ext with a "def" folder:
 * exactly one, or nothing is mounted. The mount has no programs, device files or set-user-ID (nosuid, nodev, noexec).
 *
 * Chromium keeps a partition's files open once it has opened them, for as long as it runs (measured: 17 files still open a
 * minute after the last frame of the partition was gone -- Cookies, Local Storage, Session Storage, the caches). So:
 *   - at the mount, a partition whose clear folder Chromium already holds (a POSIX lock on any of its files: SQLite's and
 *     LevelDB's) is refused -- its websites would be split between the two places -- and Oracle opens in its own window instead;
 *   - at sign-out (home_lock, before the key is taken out) an empty read-only "seal" is put BENEATH the mount and the mount is
 *     then taken away (MOVE_MOUNT_BENEATH), so there is no moment in which a file Chromium makes there by name lands in the clear
 *     profile; with any of the account's files still held, the desktop's browser is started again (it lets go of them all, the
 *     key is then wiped: rudolfd-home.inc's second removal), and System health says so. The seal stays until the account's next
 *     sign-in: the mount replaces it the same way (beneath, then the seal taken away), or, with the setting off by then, it is
 *     taken away so the partition is the clear profile's again.
 * State (root's, readable: no secret in it): RUN/webmount/ID (the mount's id, the folder's device and inode) and RUN/webmount/
 * ID.seal; a restart forgets them with the mounts. */
#ifndef OPEN_TREE_CLONE
#define OPEN_TREE_CLONE 1
#endif
#ifndef OPEN_TREE_CLOEXEC
#define OPEN_TREE_CLOEXEC O_CLOEXEC
#endif
#ifndef MOVE_MOUNT_F_EMPTY_PATH
#define MOVE_MOUNT_F_EMPTY_PATH 0x00000004
#endif
#ifndef MOVE_MOUNT_T_EMPTY_PATH
#define MOVE_MOUNT_T_EMPTY_PATH 0x00000040
#endif
#ifndef MOVE_MOUNT_BENEATH
#define MOVE_MOUNT_BENEATH 0x00000200
#endif
#ifndef MOUNT_ATTR_RDONLY
#define MOUNT_ATTR_RDONLY 0x00000001
#define MOUNT_ATTR_NOSUID 0x00000002
#define MOUNT_ATTR_NODEV 0x00000004
#define MOUNT_ATTR_NOEXEC 0x00000008
#endif
#ifndef SYS_open_tree
#define SYS_open_tree 428
#endif
#ifndef SYS_move_mount
#define SYS_move_mount 429
#endif
#ifndef SYS_mount_setattr
#define SYS_mount_setattr 442
#endif
#ifndef STATX_MNT_ID
#define STATX_MNT_ID 0x00001000U
#endif
#ifndef STATX_ATTR_MOUNT_ROOT
#define STATX_ATTR_MOUNT_ROOT 0x00002000
#endif
struct owm_mattr { uint64_t attr_set, attr_clr, propagation, userns_fd; };
#define OWM_DIR RUN "/webmount"
static char owm_prof[300] = "/home/rudolf/.rudolf-browser", owm_dir[300] = OWM_DIR, owm_sealsrc[300] = RUN "/webseal";
static int owm_uid_v = -1;   /* (tests: the desktop's user) */
static int owm_uid(void) { return owm_uid_v >= 0 ? owm_uid_v : oweb_uid(); }

/* the folder's name of ACCT's partition: sha256 of "web-a" + the id's letters and digits (at most 32: tabs26.js rtPart, then
   shell.js partName's "web-" and its 40), its first 6 bytes in upper-case hex */
static void owm_bucket(const char *acct, char out[13])
{
	char n[48] = "web-a"; size_t k = 5;
	for (const char *c = acct; *c && k < 5 + 32; c++) if (isalnum((unsigned char)*c)) n[k++] = *c;
	dsha256 s; uint8_t h[32]; dsha256_init(&s); dsha256_add(&s, n, k); dsha256_end(&s, h);
	for (int i = 0; i < 6; i++) sprintf(out + 2 * i, "%02X", h[i]);
	out[12] = 0;
}
static int owm_openat2(int dfd, const char *p, int flags, unsigned long long res)
{
	struct open_how h; memset(&h, 0, sizeof h); h.flags = (unsigned long long)(flags | O_CLOEXEC); h.resolve = res;
	return (int)syscall(SYS_openat2, dfd, p, &h, sizeof h);
}
/* a folder NAME in DFD: no link, (xdev 0) no other mount, the desktop user's; mk: made (0700, that user's) when missing */
static int owm_at(int dfd, const char *name, int mk, int xdev)
{
	unsigned long long res = RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS | (xdev ? 0 : RESOLVE_NO_XDEV);
	if (!name || !*name || strchr(name, '/') || !strcmp(name, ".") || !strcmp(name, "..")) { errno = EPERM; return -1; }
	int f = owm_openat2(dfd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, res);
	if (f < 0 && errno == ENOENT && mk) {
		if (!mkdirat(dfd, name, 0700) || errno == EEXIST) {
			f = owm_openat2(dfd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, res);
			struct stat s0; if (f >= 0 && !fstat(f, &s0) && s0.st_uid == 0 && fchown(f, owm_uid(), owm_uid())) { close(f); f = -1; }
		}
	}
	if (f < 0) return -1;
	struct stat st; if (fstat(f, &st) || !S_ISDIR(st.st_mode) || (int)st.st_uid != owm_uid()) { close(f); errno = EPERM; return -1; }
	return f;
}
/* which mount FD is in, and whether it is that mount's root */
static int owm_mnt(int fd, uint64_t *id, int *root)
{
	struct statx sx; memset(&sx, 0, sizeof sx);
	if (syscall(SYS_statx, fd, "", AT_EMPTY_PATH, STATX_MNT_ID, &sx) || !(sx.stx_mask & STATX_MNT_ID)) return -1;
	*id = sx.stx_mnt_id; *root = (sx.stx_attributes_mask & STATX_ATTR_MOUNT_ROOT) && (sx.stx_attributes & STATX_ATTR_MOUNT_ROOT);
	return 0;
}
/* the shell's storage key under Storage/ext (EXT): the one 45-character "i...=" path, its "/" making folders, with a "def" folder */
static int owm_key_walk(int dfd, char *rel, size_t rl, char *found, int *nf, int *budget)
{
	int d2 = dup(dfd); if (d2 < 0) return -1;
	DIR *d = fdopendir(d2); if (!d) { close(d2); return -1; }
	struct dirent *e;
	while ((e = readdir(d)) && *nf < 2 && --*budget > 0) {
		const char *n = e->d_name; size_t L = strlen(n);
		if (!strcmp(n, ".") || !strcmp(n, "..") || !L || rl + (rl ? 1 : 0) + L > 45 || strspn(n, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+=") != L) continue;
		char c[64]; snprintf(c, sizeof c, "%.*s%s%s", (int)rl, rel, rl ? "/" : "", n); size_t cl = strlen(c);
		if (cl > 1 && c[0] != 'i') continue;
		int f = owm_at(dfd, n, 0, 0); if (f < 0) continue;
		if (cl == 45) { struct stat st; if (c[44] == '=' && !fstatat(f, "def", &st, AT_SYMLINK_NOFOLLOW) && S_ISDIR(st.st_mode)) { if (!*nf) snprintf(found, 64, "%s", c); ++*nf; } }
		else if (cl < 45) owm_key_walk(f, c, cl, found, nf, budget);
		close(f);
	}
	closedir(d); return 0;
}
/* 1: some file under DFD is locked (POSIX or open file description locks: SQLite's and LevelDB's), i.e. Chromium has it open */
static int owm_locked(int dfd, int depth, int *budget)
{
	int d2 = dup(dfd); if (d2 < 0) return 0;
	DIR *d = fdopendir(d2); if (!d) { close(d2); return 0; }
	struct dirent *e; int hit = 0;
	while (!hit && (e = readdir(d)) && --*budget > 0) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		struct stat st; if (fstatat(dfd, e->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue;
		if (S_ISDIR(st.st_mode)) { if (depth < 8) { int f = openat(dfd, e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (f >= 0) { hit = owm_locked(f, depth + 1, budget); close(f); } } continue; }
		if (!S_ISREG(st.st_mode)) continue;
		int f = openat(dfd, e->d_name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_NOCTTY | O_CLOEXEC); if (f < 0) continue;
		struct flock fl; memset(&fl, 0, sizeof fl); fl.l_type = F_WRLCK; fl.l_whence = SEEK_SET;
		if (!fstat(f, &st) && S_ISREG(st.st_mode) && !fcntl(f, F_GETLK, &fl) && fl.l_type != F_UNLCK) hit = 1;
		close(f);
	}
	closedir(d); return hit;
}
/* the shell's storage folder in the desktop's browser's profile, opened by descriptor one name at a time: -1 with why */
static int owm_target_parent(char *why, size_t wn)
{
	int u = owm_uid(), p = owm_openat2(AT_FDCWD, owm_prof, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS);
	struct stat st; if (p >= 0 && (fstat(p, &st) || (int)st.st_uid != u)) { close(p); p = -1; }
	if (p < 0) { snprintf(why, wn, "the desktop's browser has no profile (%s)", strerror(errno)); return -1; }
	static const char *const STEPS[] = { "Default", "Storage", "ext", NULL };
	for (int i = 0; STEPS[i]; i++) { int n = owm_at(p, STEPS[i], 0, 0); close(p); if (n < 0) { snprintf(why, wn, "the shell has made no storage of its own in the desktop's browser yet"); return -1; } p = n; }
	char key[64] = ""; int nk = 0, budget = 4000; owm_key_walk(p, "", 0, key, &nk, &budget);
	if (nk != 1) { close(p); snprintf(why, wn, nk ? "the desktop's browser has more than one shell's storage" : "the shell has made no storage of its own in the desktop's browser yet"); return -1; }
	for (char *s = key, *e; s && *s; s = e ? e + 1 : NULL) { e = strchr(s, '/'); if (e) *e = 0; int n = owm_at(p, s, 0, 0); close(p); if (e) *e = '/'; if (n < 0) { snprintf(why, wn, "the shell's storage could not be opened"); return -1; } p = n; }
	return p;
}
/* the folder to mount over, ACCT's partition's, in it (mk: made when missing): -1 with why */
static int owm_target(const char *acct, char *why, size_t wn, int mk)
{
	int p = owm_target_parent(why, wn); if (p < 0) return -1;
	char b[13]; owm_bucket(acct, b);
	/* (the folder itself may be a mount's root -- the account's own folder, or the seal, root's -- which the caller checks
	   against what it mounted; a plain folder must be the desktop user's) */
	int t = owm_openat2(p, b, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_BENEATH | RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS);
	if (t < 0 && errno == ENOENT && mk) t = owm_at(p, b, 1, 1);   /* (made the desktop user's, 0700) */
	int er = errno; close(p);
	if (t < 0) { snprintf(why, wn, "the account's websites' folder could not be opened (%s)", strerror(er)); return -1; }
	uint64_t id; int root; struct stat st2;
	if (owm_mnt(t, &id, &root) || (!root && (fstat(t, &st2) || (int)st2.st_uid != owm_uid()))) { close(t); snprintf(why, wn, "the account's websites' folder is not the browser's own"); return -1; }
	return t;
}
/* a small file written as root where the desktop's user might have put a link: never followed, a plain file only */
static int owm_put(const char *path, const char *v)
{
	int f = open(path, O_WRONLY | O_CREAT | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC, 0644); struct stat st;
	if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode) || ftruncate(f, 0)) { if (f >= 0) close(f); return -1; }
	int ok = write(f, v, strlen(v)) == (ssize_t)strlen(v); close(f); return ok ? 0 : -1;
}
static int owm_mkdir_state(void) { mkdir(owm_dir, 0755); struct stat st; return !lstat(owm_dir, &st) && S_ISDIR(st.st_mode) && st.st_uid == geteuid() ? 0 : -1; }
static int owm_state_path(char *o, size_t n, const char *acct, const char *ext) { return (size_t)snprintf(o, n, "%s/%s%s", owm_dir, acct, ext) < n && home_acct_ok(acct); }
/* the state kept: mount id, device and inode of its folder */
static int owm_state_read(const char *acct, const char *ext, uint64_t *mnt, uint64_t *dev, uint64_t *ino)
{
	char p[400]; if (!owm_state_path(p, sizeof p, acct, ext)) return -1;
	char *s = slurp(p, NULL); unsigned long long a = 0, b = 0, c = 0; int ok = s && sscanf(s, "%llu %llu %llu", &a, &b, &c) == 3; free(s);
	if (!ok) return -1; *mnt = a; *dev = b; *ino = c; return 0;
}
static int owm_state_write(const char *acct, const char *ext, int fd)
{
	uint64_t id; int root; struct stat st; char p[400], t[420], v[100];
	if (owm_mkdir_state() || !owm_state_path(p, sizeof p, acct, ext) || owm_mnt(fd, &id, &root) || !root || fstat(fd, &st)) return -1;
	snprintf(v, sizeof v, "%llu %llu %llu\n", (unsigned long long)id, (unsigned long long)st.st_dev, (unsigned long long)st.st_ino);
	snprintf(t, sizeof t, "%s.t", p); int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644);
	int ok = f >= 0 && write(f, v, strlen(v)) == (ssize_t)strlen(v); if (f >= 0) close(f);
	if (!ok || rename(t, p)) { unlink(t); return -1; } return 0;
}
static void owm_state_rm(const char *acct, const char *ext) { char p[400]; if (owm_state_path(p, sizeof p, acct, ext)) unlink(p); }
/* the root of mount MNT, found in this process's mount table and opened again by descriptor, checked to be that mount's root
   (and, with DEV and INO, that folder): -1 when it is not there any more */
static int owm_find(uint64_t mnt, uint64_t dev, uint64_t ino)
{
	FILE *f = fopen("/proc/self/mountinfo", "re"); if (!f) return -1;
	char *l = NULL; size_t ln = 0; int fd = -1;
	while (fd < 0 && getline(&l, &ln, f) > 0) {
		unsigned long long id; char mp[4096]; if (sscanf(l, "%llu %*u %*s %*s %4095s", &id, mp) != 2 || id != mnt) continue;
		char dp[4096]; size_t k = 0;   /* (the mount table's octal escapes: \040 a space, \011, \012, \134) */
		for (const char *c = mp; *c && k < sizeof dp - 1; c++) { if (c[0] == '\\' && c[1] >= '0' && c[1] <= '3' && c[2] >= '0' && c[2] <= '7' && c[3] >= '0' && c[3] <= '7') { dp[k++] = (char)((c[1] - '0') * 64 + (c[2] - '0') * 8 + (c[3] - '0')); c += 3; } else dp[k++] = *c; }
		dp[k] = 0;
		int t = owm_openat2(AT_FDCWD, dp, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS);
		uint64_t got; int root; struct stat st;
		if (t >= 0 && !owm_mnt(t, &got, &root) && got == mnt && root && !fstat(t, &st) && (!dev || ((uint64_t)st.st_dev == dev && (uint64_t)st.st_ino == ino))) fd = t;
		else if (t >= 0) close(t);
	}
	free(l); fclose(f); return fd;
}
/* 1: mount MNT is still in this process's mount table; its mount point in mp */
static int owm_listed(uint64_t mnt, char *mp, size_t mn)
{
	FILE *f = fopen("/proc/self/mountinfo", "re"); if (!f) return 0;
	char *l = NULL; size_t ln = 0; int yes = 0;
	while (!yes && getline(&l, &ln, f) > 0) { unsigned long long id; char m[4096]; if (sscanf(l, "%llu %*u %*s %*s %4095s", &id, m) == 2 && id == mnt) { yes = 1;
		size_t k = 0; for (const char *c = m; *c && k < mn - 1; c++) { if (c[0] == '\\' && c[1] >= '0' && c[1] <= '3' && c[2] >= '0' && c[2] <= '7' && c[3] >= '0' && c[3] <= '7') { mp[k++] = (char)((c[1] - '0') * 64 + (c[2] - '0') * 8 + (c[3] - '0')); c += 3; } else mp[k++] = *c; }
		mp[k] = 0; } }
	free(l); fclose(f); return yes;
}
/* the mount whose root FD is, taken away (lazily: what is still open stays open, nothing new reaches it by name) */
static int owm_detach(int fd) { char p[64]; snprintf(p, sizeof p, "/proc/self/fd/%d", fd); return umount2(p, MNT_DETACH); }
/* a copy of folder SRC (by descriptor), its mount's options set, ready to be put somewhere: -1 with errno */
static int owm_tree(int src, uint64_t attrs)
{
	int t = (int)syscall(SYS_open_tree, src, "", OPEN_TREE_CLONE | OPEN_TREE_CLOEXEC | AT_EMPTY_PATH); if (t < 0) return -1;
	struct owm_mattr a; memset(&a, 0, sizeof a); a.attr_set = attrs;
	if (syscall(SYS_mount_setattr, t, "", AT_EMPTY_PATH, &a, sizeof a)) { int e = errno; close(t); errno = e; return -1; }
	return t;
}
/* the seal: an empty folder of root's, read-only */
static int owm_seal_tree(void)
{
	mkdir(owm_sealsrc, 0555); int s = open(owm_sealsrc, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat st;
	if (s < 0 || fstat(s, &st) || st.st_uid != 0 || (st.st_mode & 0222)) { if (s >= 0) close(s); errno = EPERM; return -1; }
	{ DIR *d = fdopendir(dup(s)); struct dirent *e; int empty = 1; while (d && (e = readdir(d))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) empty = 0; if (d) closedir(d); if (!empty) { close(s); errno = ENOTEMPTY; return -1; } }
	int t = owm_tree(s, MOUNT_ATTR_RDONLY | MOUNT_ATTR_NOSUID | MOUNT_ATTR_NODEV | MOUNT_ATTR_NOEXEC); int e = errno; close(s); errno = e; return t;
}

/* sign-out: ACCT's mount taken away (sealed first); *held: Chromium still had some of its files open */
static int owm_umount(const char *acct, int *held)
{
	uint64_t mnt, dev, ino; if (held) *held = 0;
	if (!home_acct_ok(acct) || owm_state_read(acct, "", &mnt, &dev, &ino)) return 0;
	int fd = owm_find(mnt, dev, ino);
	if (fd < 0) {
		char mp[4096];
		if (!owm_listed(mnt, mp, sizeof mp)) { owm_state_rm(acct, ""); return 0; }   /* (not there any more) */
		/* (still mounted, but its place cannot be opened again by descriptor -- a link put on the way since: taken away by its
		   path as the kernel gives it now, never following a link at its end, and checked to be gone) */
		if (umount2(mp, MNT_DETACH | UMOUNT_NOFOLLOW) || owm_listed(mnt, mp, sizeof mp)) { health_add("security", "the websites of %.80s could not be taken out of the desktop's browser at sign-out (their folder was moved behind a link)", acct); return -1; }
		owm_state_rm(acct, ""); if (held) *held = 1; return 0;   /* (unsealed: the browser is started again all the same) */
	}
	int budget = 20000, h = owm_locked(fd, 0, &budget); if (held) *held = h;
	/* the seal under it, then it taken away: from that moment a name made there is refused, never written to the clear profile */
	int s = owm_seal_tree(), sealed = s >= 0 && !syscall(SYS_move_mount, s, "", fd, "", MOVE_MOUNT_F_EMPTY_PATH | MOVE_MOUNT_T_EMPTY_PATH | MOVE_MOUNT_BENEATH);
	int bad = owm_detach(fd); close(fd);
	if (bad) { if (s >= 0) close(s); health_add("security", "the websites of %.80s could not be taken out of the desktop's browser at sign-out (%s)", acct, strerror(errno)); return -1; }
	if (!sealed) {   /* (a kernel without MOVE_MOUNT_BENEATH: the seal put on the folder now uncovered, at once) */
		if (s >= 0) close(s);
		char why[200]; int t = owm_target(acct, why, sizeof why, 0); s = owm_seal_tree();
		sealed = t >= 0 && s >= 0 && !syscall(SYS_move_mount, s, "", t, "", MOVE_MOUNT_F_EMPTY_PATH | MOVE_MOUNT_T_EMPTY_PATH);
		if (t >= 0) close(t);
	}
	if (s >= 0) close(s);
	owm_state_rm(acct, "");
	if (sealed) { char why[200]; int t = owm_target(acct, why, sizeof why, 0); if (t >= 0) { owm_state_write(acct, ".seal", t); close(t); } }
	else health_add("security", "the websites' folder of %.80s in the desktop's browser could not be sealed at sign-out", acct);
	return 0;
}
/* the seal taken away (the account signs in with the setting off: its partition is the clear profile's again) */
static int owm_unseal(const char *acct)
{
	uint64_t mnt, dev, ino; if (!home_acct_ok(acct) || owm_state_read(acct, ".seal", &mnt, &dev, &ino)) return 0;
	int fd = owm_find(mnt, dev, ino); if (fd < 0) { owm_state_rm(acct, ".seal"); return 0; }
	int bad = owm_detach(fd); close(fd); if (!bad) owm_state_rm(acct, ".seal"); return bad ? -1 : 0;
}
/* the account signed in now (RUN/home-session's), with ACCT's spelling checked against it; 0 when ACCT is not it */
static int owm_session(const char *acct, char *id, size_t n)
{
	char *c = slurp(HOME_SESSION, NULL); if (!c) return 0; trim(c);
	int ok = home_acct_ok(c) && strcmp(c, "guest") && strcmp(c, "shared") && *acct && strlen(acct) == strlen(c) && !strcasecmp(acct, c);
	if (ok) snprintf(id, n, "%s", c); free(c); return ok;
}
/* the mount: 0, or an HTTP status with why */
static int owm_mount(const char *acct, char *why, size_t wn)
{
	char id[80]; why[0] = 0;
	if (!home_acct_ok(acct) || !strcmp(acct, "guest") || !strcmp(acct, "shared")) { snprintf(why, wn, "bad account"); return 400; }
	if (!owm_session(acct, id, sizeof id)) { snprintf(why, wn, "only the account signed in now"); return 403; }
	if (owenc_get(id) != 1) { snprintf(why, wn, "this account does not keep its websites encrypted"); return 409; }
	char wp[400]; if (!oweb_ready(id, wp, sizeof wp)) { snprintf(why, wn, "this account's encrypted folder is not open"); return 409; }
	/* the source: ID's Oracle folder's "inpage", under the home folder's own key */
	unsigned char hid[FSCRYPT_KEY_IDENTIFIER_SIZE], wid[FSCRYPT_KEY_IDENTIFIER_SIZE], sid[FSCRYPT_KEY_IDENTIFIER_SIZE];
	int hd = home_root_fd(id), hp = hd >= 0 ? home_policy_id(hd, hid) : -1; if (hd >= 0) close(hd);
	char root[300]; oweb_root(root, sizeof root);
	int rfd = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC), wfd = rfd >= 0 ? openat(rfd, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC) : -1;
	if (rfd >= 0) close(rfd);
	int src = wfd >= 0 && hp == 1 && home_policy_id(wfd, wid) == 1 && !memcmp(hid, wid, sizeof hid) ? owm_at(wfd, "inpage", 1, 0) : -1;
	if (wfd >= 0) close(wfd);
	if (src < 0 || home_policy_id(src, sid) != 1 || memcmp(sid, hid, sizeof hid)) { if (src >= 0) close(src); snprintf(why, wn, "this account's encrypted folder for its websites could not be opened"); return 409; }
	/* another account's mount still there (its sign-out did not take it): taken away first */
	{ DIR *d = opendir(owm_dir); struct dirent *e; char other[80][80]; int no = 0;
	  while (d && (e = readdir(d)) && no < 80) { size_t L = strlen(e->d_name); if (L && !strchr(e->d_name, '.') && strcmp(e->d_name, id) && home_acct_ok(e->d_name)) snprintf(other[no++], 80, "%s", e->d_name); }
	  if (d) closedir(d);
	  for (int i = 0; i < no; i++) { int h = 0; if (owm_umount(other[i], &h)) { close(src); snprintf(why, wn, "another account's websites are still in the desktop's browser"); return 409; } } }
	if (owm_mkdir_state()) { close(src); snprintf(why, wn, "rudolfd's record of the mounts could not be kept"); return 500; }
	char w2[200]; int t = owm_target(id, w2, sizeof w2, 1);
	if (t < 0) { close(src); snprintf(why, wn, "%s", w2); return 409; }
	uint64_t mnt, m0, d0, i0; int isroot;
	if (owm_mnt(t, &mnt, &isroot)) { close(t); close(src); snprintf(why, wn, "this kernel cannot say where its folders are mounted"); return 409; }
	int beneath = 0;
	if (isroot) {
		struct stat a, b;
		if (!owm_state_read(id, "", &m0, &d0, &i0) && m0 == mnt && !fstat(t, &a) && !fstat(src, &b) && a.st_dev == b.st_dev && a.st_ino == b.st_ino) { close(t); close(src); return 0; }   /* (already) */
		if (owm_state_read(id, ".seal", &m0, &d0, &i0) || m0 != mnt) { close(t); close(src); snprintf(why, wn, "something else is mounted over this account's websites' folder"); return 409; }
		beneath = 1;   /* (its seal from the last sign-out: the mount goes beneath it, then the seal is taken away) */
	} else {
		int budget = 20000;
		if (owm_locked(t, 0, &budget)) { close(t); close(src); snprintf(why, wn, "the desktop's browser already has this account's websites open from before (the setting was off earlier in this start); Oracle opens in a window of its own until the browser starts again"); return 409; }
	}
	int tree = owm_tree(src, MOUNT_ATTR_NOSUID | MOUNT_ATTR_NODEV | MOUNT_ATTR_NOEXEC); int er = errno;
	int ok = tree >= 0 && !syscall(SYS_move_mount, tree, "", t, "", MOVE_MOUNT_F_EMPTY_PATH | MOVE_MOUNT_T_EMPTY_PATH | (beneath ? MOVE_MOUNT_BENEATH : 0));
	if (tree >= 0) { er = errno; close(tree); }
	if (!ok && beneath) {   /* (no MOVE_MOUNT_BENEATH: the seal taken away, then mounted on the folder uncovered, at once) */
		if (!owm_detach(t)) { owm_state_rm(id, ".seal"); close(t); t = owm_target(id, w2, sizeof w2, 0);
			int b2 = 0, budget = 20000; if (t >= 0 && !owm_mnt(t, &mnt, &b2) && !b2 && !owm_locked(t, 0, &budget)) { tree = owm_tree(src, MOUNT_ATTR_NOSUID | MOUNT_ATTR_NODEV | MOUNT_ATTR_NOEXEC);
				ok = tree >= 0 && !syscall(SYS_move_mount, tree, "", t, "", MOVE_MOUNT_F_EMPTY_PATH | MOVE_MOUNT_T_EMPTY_PATH); er = errno; if (tree >= 0) close(tree); } }
		beneath = 0;
	}
	if (t >= 0) close(t);
	if (!ok) { close(src); snprintf(why, wn, "the account's websites' folder could not be mounted (%s)", strerror(er)); return 500; }
	if (beneath) {   /* the seal over it, from the last sign-out: taken away now */
		uint64_t sm, sd, si; int sf = !owm_state_read(id, ".seal", &sm, &sd, &si) ? owm_find(sm, sd, si) : -1;
		if (sf >= 0) { if (!owm_detach(sf)) owm_state_rm(id, ".seal"); close(sf); }
	}
	/* the mount, found again from the profile: its root must be the account's folder itself */
	t = owm_target(id, w2, sizeof w2, 0); struct stat a, b; uint64_t top; int r2 = 0;
	ok = t >= 0 && !owm_mnt(t, &top, &r2) && r2 && !fstat(t, &a) && !fstat(src, &b) && a.st_dev == b.st_dev && a.st_ino == b.st_ino;
	if (ok && owm_state_write(id, "", t)) { ok = 0; owm_detach(t); }   /* (never a mount left that the sign-out would not find) */
	if (t >= 0) close(t); close(src);
	if (!ok) { snprintf(why, wn, "the mount could not be checked"); return 500; }
	return 0;
}
/* the mount, and why not kept for System health and the page (RUN/webmount/ID.why) */
static int owm_mount_rec(const char *acct, char *why, size_t wn)
{
	int st = owm_mount(acct, why, wn); char id[80], p[400];
	if (owm_session(acct, id, sizeof id) && !owm_mkdir_state() && owm_state_path(p, sizeof p, id, ".why")) { if (st) owm_put(p, why); else unlink(p); }
	return st;
}
/* sign-out with some of the account's files still open in the desktop's browser: it is started again, which lets go of them all
   (the key is then wiped: home_lock's second removal); only the Chromium desktop has these tabs */
static char owm_switch[300] = RUN "/shell-switch", owm_engine[300] = RUN "/desktop-engine";
static void owm_restart(const char *acct)
{
	char *e = slurp(owm_engine, NULL); int chromium = e && !strncmp(e, "chromium", 8); free(e);
	if (!chromium) return;
	if (owm_put(owm_switch, "1\n")) { health_add("security", "%.80s signed out while the desktop's browser still had some of its websites' files open, and the browser could not be told to start again", acct); return; }
	health_add("browser", "%.80s signed out while the desktop's browser still had some of its websites' files open, so the browser was started again to let go of them", acct);
}
/* GET and POST oracle/inpage?acct=ID */
static void api_owm(struct req *r, int post)
{
	const char *a = qparam(r->query, "acct"); char acct[80]; snprintf(acct, sizeof acct, "%s", a ? a : "");
	if (!home_acct_ok(acct) || !strcmp(acct, "guest") || !strcmp(acct, "shared")) { reply_err(r->fd, 400, "acct?"); return; }
	char id[80]; if (!owm_session(acct, id, sizeof id) || !acct_mine(acct)) { reply_err(r->fd, 403, "only the account signed in now"); return; }
	if (!post) {
		uint64_t m, d, i; int mounted = !owm_state_read(id, "", &m, &d, &i), sealed = !owm_state_read(id, ".seal", &m, &d, &i);
		char wp[300]; snprintf(wp, sizeof wp, "%s/%s.why", owm_dir, id); char *w = slurp(wp, NULL); if (w) trim(w);
		str o = {0}; sadd(&o, "{\"ok\":true,\"mounted\":%s,\"sealed\":%s,\"why\":", mounted ? "true" : "false", sealed ? "true" : "false"); sjson(&o, w && !mounted ? w : ""); sadd(&o, "}");
		free(w); reply_json(r->fd, &o); return;
	}
	char why[300] = ""; int st;
	if (root_have("drives-home")) {
		const char *av[] = { "drives", "web-mount", id, NULL }; char o[300];
		int s = root_home_ask(av, NULL, 0, o, sizeof o);
		st = s ? root_home_http(s) : 0; snprintf(why, sizeof why, "%s", s ? (*o && s >= 100 && s <= 252 ? o : "the drives helper did not run") : "");
	} else st = owm_mount_rec(id, why, sizeof why);
	if (st) { health_add("browser", "Oracle's tabs of %.80s stay in a window of their own: %s", id, why); reply_err(r->fd, st, why); return; }
	reply_ok(r->fd, "mounted");
}
