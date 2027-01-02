/* (included by rudolfd.c, not built on its own: hence .inc) -------------------------------- 1.5.6: your files on the disk (docs/plan-1.5.6.md)
 * Part of rudolfd (included by rudolfd.c). Stage 1: each account's home folder as real files on RUDOLFDATA,
 * /persist/accounts/<account id>/, encrypted by the kernel (fscrypt v2, as the vault of 1.5.0) with that account's own
 * 64-byte file key. The desktop unwraps the key at sign-in and hands it over (POST home/unlock); rudolfd adds it to
 * the file system and, the first time, makes the folder with that key's policy. Signing out takes it out again
 * (home/lock): the names and contents are then unreadable, also to root.
 *
 * Every path is relative to the account's folder and is walked one component at a time with openat(O_NOFOLLOW), so
 * no "..", no link and no mount point leads out of it. A file's version ("v") is its modification time and size;
 * a write with an older base version is refused (409), so the desktop can ask which copy to keep.
 *
 *   GET  home                          {"supported","accounts":[{"id","unlocked"}],"session"}
 *   POST home/unlock?acct=ID[&session=1]   body: the key, 128 hex digits; session=1 also mounts the account's
 *                                          Documents, Pictures, Music and Videos over /home/rudolf/… for Linux apps
 *   POST home/lock?acct=ID
 *   GET  home/tree?acct=ID[&path=P]    every folder and file below P: [{"p","d","s","m","v"}]
 *   GET  home/list?acct=ID[&path=P]    one level; cut short ("more":true, as home/tree): "total":N, how many entries it has
 *   GET  home/stat?acct=ID&path=P
 *   GET  home/read?acct=ID&path=P      the file (Range works, for video, PDFs and reading in pieces)
 *   GET  home/link?acct=ID&path=P      a /dlf/ link to it (stage 2), walked again at every request
 *   POST home/write?acct=ID&path=P[&base=V|new][&mkdirs=1][&part=1|&final=1]   body: the file (or the next piece)
 *   POST home/mkdir?acct=ID&path=P
 *   POST home/rename?acct=ID&from=P&to=Q[&replace=1]
 *   POST home/copy?acct=ID&from=P&to=Q
 *   POST home/delete?acct=ID&path=P[&recover=WHY]   (for good; with recover, kept in .Recovered for 7 days: 1.5.7)
 *   GET  home/recovered?acct=ID        POST home/restore?acct=ID&id=X   POST home/forget?acct=ID&id=X   (1.5.7)
 *   (1.6.4) GET home/tree?...&nodot=1: names that start with a dot left out (the page's own walks); the desktop's folders first
 *   POST home/adopt?acct=ID&from=D&to=P[&keep=1]   a large download (stage 2) moved from Downloads into the folder; keep=1
 *                                      (1.6.4 Part 20, item 1: C:\'s move into the home) copies it and leaves it where it was, since
 *                                      C:\'s shared record may still name it for the accounts that have not moved yet
 *   POST home/admit?acct=ID            (1.6.3 Part 25) body {"n":ADMINISTRATOR,"p":PASSWORD}: {"t":ANSWER}, a one-time answer (60 s)
 *                                      that lets ID's folder through for the signed-in administrator's session, sent once as t=
 *   (1.6.3 Part 25) Every request above but the list, unlock and admit answers only the account signed in (RUN/home-session),
 *   an account an administrator let through (t=, then for the session), or anyone while nobody is signed in: else 403.
 *   (1.6.5 Part 18, item 1 h) What File Explorer's requests keep locked in a home (passwords and keys: FSU_HOME_DENY and fsu_secret_name,
 *   rudolfd-fsuser.inc) is locked here too, 403: neither read, written, linked to, moved, copied nor deleted by name, and no folder
 *   above it moved, copied, replaced or deleted. A tree or a list names it ("lock":1, nothing else about it) and does not go into it,
 *   so a folder with nothing else in it is not taken for an empty one. An ordinary folder that has one inside goes with it, as before:
 *   it is locked by its name wherever it is.
 * Downloads and the Linux apps' Downloads folder stay as in 1.5.5 until stage 4 (Chromium's .incoming lives there). */
#define HOME_ROOT_DEF PERSIST "/accounts"
#define HOME_KEYS RUN "/home-keys"
#define HOME_SESSION RUN "/home-session"
/* 1.5.6: an account's folder name is its id (the desktop's "u" and 8 letters and digits, upper and lower case). The
   downloads' check (dl_acct_ok) takes lower case only (dlAcct() lowers the id), and refused most accounts here: QEMU
   t156 found that an account like uQppGToP7 never moved to the disk ("bad account" at each sign-in) */
static int home_acct_ok(const char *a)
{
	if (!a || !*a || strlen(a) > 64) return 0;
	for (const char *c = a; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') || *c == '-')) return 0;
	return 1;
}
static char home_root[256] = HOME_ROOT_DEF;
static const char *const HOME_SUB[] = { "Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos", ".Trash", ".rudolf", NULL };
/* 1.5.6: Downloads too, when the downloads store has its own bind (dl_store_bind; the last entry, skipped without it) */
/* (1.6.3 Part 22, item 5: Desktop too, so "Desktop" in a Linux app's dialog is the account's; Downloads stays last: home_bind_skip) */
static const char *const HOME_BIND[] = { "Documents", "Pictures", "Music", "Videos", "Desktop", "Downloads", NULL };
static int home_bind_skip(int i) { return !strcmp(HOME_BIND[i], "Downloads") && !dl_store_bound; }
static int home_uid = 1000, home_nobind = 0;   /* (tests change these) */

static int home_name_ok(const char *c, size_t n)
{
	if (!n || n > 255 || (n == 1 && c[0] == '.') || (n == 2 && c[0] == '.' && c[1] == '.')) return 0;
	for (size_t i = 0; i < n; i++) if ((unsigned char)c[i] < 32 || c[i] == '/' || c[i] == 127) return 0;
	return 1;
}
/* a path inside the account's folder: names joined by single slashes; "" is the folder itself */
static int home_rel_ok(const char *p)
{
	if (!p) return 0;
	size_t L = strlen(p); if (L > 4000 || p[0] == '/') return 0;
	if (!L) return 1;
	const char *s = p;
	for (;;) { const char *e = strchr(s, '/'); size_t n = e ? (size_t)(e - s) : strlen(s); if (!home_name_ok(s, n)) return 0; if (!e) return 1; s = e + 1; }
}
static int home_root_fd(const char *acct)
{
	char d[400]; snprintf(d, sizeof d, "%s/%s", home_root, acct);
	return open(d, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
}
/* the folder holding rel's last name (opened, and checked to be a real folder at every step), and that name;
   mk: make missing folders on the way. Returns -1 (errno set) when a step is missing, a link or not a folder. */
static int home_parent(int root, const char *rel, char *last, size_t ln, int mk)
{
	int fd = dup(root); if (fd < 0) return -1;
	const char *s = rel;
	for (;;) {
		const char *e = strchr(s, '/');
		size_t n = e ? (size_t)(e - s) : strlen(s);
		if (!e) { if (n >= ln) { close(fd); errno = ENAMETOOLONG; return -1; } memcpy(last, s, n); last[n] = 0; return fd; }
		char c[256]; memcpy(c, s, n); c[n] = 0;
		int nf = openat(fd, c, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		if (nf < 0 && mk && errno == ENOENT) { if (!mkdirat(fd, c, 0755) || errno == EEXIST) { fchownat(fd, c, home_uid, home_uid, AT_SYMLINK_NOFOLLOW); nf = openat(fd, c, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); } }
		close(fd); if (nf < 0) return -1;
		fd = nf; s = e + 1;
	}
}
static int home_open_dir(int root, const char *rel)
{
	if (!*rel) return dup(root);
	char last[256]; int pf = home_parent(root, rel, last, sizeof last, 0); if (pf < 0) return -1;
	int f = openat(pf, last, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); int e = errno; close(pf); errno = e; return f;
}
static void home_ver(const struct stat *st, char *v, size_t n) { snprintf(v, n, "%lld.%09ld-%lld", (long long)st->st_mtim.tv_sec, st->st_mtim.tv_nsec, (long long)st->st_size); }

/* ---- the key ---- */
static int home_policy_id(int dfd, unsigned char *id)   /* 1: encrypted (id filled), 0: not encrypted, -1: error */
{
	struct fscrypt_get_policy_ex_arg a; memset(&a, 0, sizeof a); a.policy_size = sizeof a.policy;
	if (ioctl(dfd, FS_IOC_GET_ENCRYPTION_POLICY_EX, &a)) return errno == ENODATA ? 0 : -1;
	if (a.policy.version != FSCRYPT_POLICY_V2) return -1;
	memcpy(id, a.policy.v2.master_key_identifier, FSCRYPT_KEY_IDENTIFIER_SIZE); return 1;
}
static int home_key_present(const unsigned char *id)
{
	int fd = open(home_root, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (fd < 0) return 0;
	struct fscrypt_get_key_status_arg a; memset(&a, 0, sizeof a); a.key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; memcpy(a.key_spec.u.identifier, id, FSCRYPT_KEY_IDENTIFIER_SIZE);
	int r = ioctl(fd, FS_IOC_GET_ENCRYPTION_KEY_STATUS, &a); close(fd);
	return !r && a.status == FSCRYPT_KEY_STATUS_PRESENT;
}
static int home_unlocked(const char *acct)
{
	int d = home_root_fd(acct); if (d < 0) return 0;
	unsigned char id[FSCRYPT_KEY_IDENTIFIER_SIZE]; int p = home_policy_id(d, id); close(d);
	return p == 1 && home_key_present(id);
}
static int home_key_remove(const unsigned char *id, int *busy)
{
	int fd = open(home_root, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (fd < 0) return -1;
	struct fscrypt_remove_key_arg a; memset(&a, 0, sizeof a); a.key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; memcpy(a.key_spec.u.identifier, id, FSCRYPT_KEY_IDENTIFIER_SIZE);
	int r = ioctl(fd, FS_IOC_REMOVE_ENCRYPTION_KEY, &a); close(fd);
	if (busy) *busy = !r && (a.removal_status_flags & FSCRYPT_KEY_REMOVAL_STATUS_FLAG_FILES_BUSY);
	return r;
}
/* 1.5.6: Debian (if running) sees the same folders: its mount namespace is its own (rudolf-debian rebind) */
static void home_debian_rebind(void)
{
	if (home_nobind || access("/usr/bin/rudolf-debian", X_OK)) return;
	if (run("/usr/bin/rudolf-debian rebind >/dev/null 2>&1")) fprintf(stderr, "rudolfd: Debian could not be given the account's folders\n");
}
static void home_admit_end(const char *acct);   /* (1.6.3 Part 25, below) */
static void fsu_drive_owner_sync(void);   /* (1.6.4 Part 20: rudolfd-fsuser.inc) */
static void gf_start(const char *acct);   /* (1.6.4 Part 20, item 1: rudolfd-games.inc: the account's game library) */
static void gf_stop(void);
static void gf_unbind(void);
/* 1.6.4 (the owner's Vivobook, 2026-12-21: every file in the account's Downloads deleted at a sign-in): the binds are made and
   undone by one process at a time. Each window of the native desktop signs in, two at the same moment: the second found the
   first's binds, or no session's record, left the account's Downloads bound, and took it for the downloads' store. The lock is
   let go by name (LOCK_UN), so nothing started meanwhile keeps it; 30 s at most (a sign-out goes on without it then). */
static int home_bl_fd = -1, home_bl_n;
static int home_bind_lock(void)
{
	if (home_bl_n) { home_bl_n++; return 1; }
	int fd = open(RUN "/home-bind.lock", O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (fd < 0) return 0;
	for (int i = 0; flock(fd, LOCK_EX | LOCK_NB); i++) { int e = errno; if ((e != EWOULDBLOCK && e != EINTR) || i >= 600) { close(fd); return e == EWOULDBLOCK ? -1 : 0; } usleep(50000); }   /* (-1: still held; 0: no lock to be had: the guards below do without) */
	home_bl_fd = fd; home_bl_n = 1; return 1;
}
static void home_bind_unlock(void) { if (home_bl_n && !--home_bl_n) { flock(home_bl_fd, LOCK_UN); close(home_bl_fd); home_bl_fd = -1; } }
/* every bind of the account's folders over /home/rudolf's taken off, however many lie over one another; how many */
static int home_unbind_all(void)
{
	int n = 0;
	for (int i = 0; HOME_BIND[i]; i++) { char t[200]; snprintf(t, sizeof t, "/home/rudolf/%s", HOME_BIND[i]); for (int k = 0; k < 64 && !umount2(t, MNT_DETACH); k++) n++; }
	return n;
}
static void home_unbind_do(void);
static void home_unbind(void) { int l = home_bind_lock(); home_unbind_do(); if (l > 0) home_bind_unlock(); }
static void home_unbind_do(void)
{
	gf_stop();   /* (1.6.4 Part 20: a game library still moving into the home stops first) */
	home_admit_end(NULL);   /* (1.6.3 Part 25: an administrator's permissions end with the session) */
	char *cur = slurp(HOME_SESSION, NULL);
	if (!cur) { if (!home_nobind && home_unbind_all()) home_debian_rebind(); return; }   /* (1.6.4: no record, but folders still bound: off too) */
	trim(cur); au_session_stop(cur); free(cur);   /* 1.5.9 (15.3): every program of the account's Linux user stops */
	home_unbind_all();
	gf_unbind();   /* (1.6.4 Part 20: the game library) */
	unlink(HOME_SESSION);
	home_debian_rebind();
}
static void dl_store_tidy(const char *acct);
static int au_keep;
static int home_bind_do(const char *acct, char *err, size_t en);
static int home_bind(const char *acct, char *err, size_t en)
{
	if (root_home_fwd()) return home_bind_do(acct, err, en);   /* (the helper takes the lock) */
	int l = home_bind_lock(); if (l < 0) { snprintf(err, en, "another sign-in is still being made"); return -1; }
	int r = home_bind_do(acct, err, en); if (l) home_bind_unlock(); return r;
}
static int home_bind_do(const char *acct, char *err, size_t en)
{
	home_admit_end(NULL);   /* (1.6.3 Part 25: a new sign-in: no administrator's permission is carried into it) */
	if (root_home_fwd()) return root_home_bind(acct, home_uid, err, en);   /* (1.6.1 Part 11) */
	/* 1.5.9 (15.3): the account already signed in (rudolfd started again): its own Linux user's programs go on */
	{ char *was = slurp(HOME_SESSION, NULL); if (was) trim(was); au_keep = was && !strcmp(was, acct); free(was); }
	home_unbind(); unlink(GUEST_SESSION);   /* (1.6.3 review: an account's sign-in ends a guest's session) */
	if (home_nobind) { write_str(HOME_SESSION, acct); return 0; }
	dl_store_bind();   /* before Downloads is covered by the account's */
	for (int i = 0; HOME_BIND[i]; i++) {
		if (home_bind_skip(i)) continue;
		char s[400], t[200]; snprintf(s, sizeof s, "%s/%s/%s", home_root, acct, HOME_BIND[i]); snprintf(t, sizeof t, "/home/rudolf/%s", HOME_BIND[i]);
		mkdir(t, 0755); chown(t, home_uid, home_uid);
		if (mount(s, t, NULL, MS_BIND, NULL)) { snprintf(err, en, "%s could not be shared with Linux apps (%s)", HOME_BIND[i], strerror(errno)); for (int j = 0; j < i; j++) { snprintf(t, sizeof t, "/home/rudolf/%s", HOME_BIND[j]); umount2(t, MNT_DETACH); } return -1; }
	}
	char line[80]; snprintf(line, sizeof line, "%s\n", acct); write_str(HOME_SESSION, line);
	if (dl_store_bound) dl_store_tidy(acct);
	home_debian_rebind();
	au_session_start(acct);   /* 1.5.9 (15.3): the account's own Linux user's session */
	au_keep = 0;
	gf_start(acct);   /* (1.6.4 Part 20, item 1: its game library bound, or moved into its home in the background) */
	return 0;
}
/* 1.6.0 (docs/plan-1.6.0.md Part 22; the owner: "option 1 for native and lite"): Oracle's website data of an account whose
   files are on the disk, in a folder beside its home folder (home_root's sibling "oracle": /persist/oracle/<account id>)
   encrypted under the same key (the same fscrypt v2 policy's key identifier). The home folder belongs to the account's own
   Linux user (1.5.9, 15.3) and Oracle's Chromium is the desktop user's ("rudolf"), so it is a folder of its own, that
   user's, 0700; the key the sign-in adds opens both, and the sign-out's removal locks both. */
static int oweb_uid(void) { struct passwd *pw = getpwnam("rudolf"); return pw ? (int)pw->pw_uid : 1000; }
static void oweb_root(char *o, size_t n) { snprintf(o, n, "%s", home_root); char *sl = strrchr(o, '/'); if (sl && sl != o) snprintf(sl + 1, n - (size_t)(sl + 1 - o), "oracle"); else snprintf(o, n, PERSIST "/oracle"); }
/* 0: ACCT's folder there and open (its path in P), made the first time with key ID's policy */
static int oweb_open(const char *acct, const unsigned char *id, char *p, size_t pn)
{
	char root[300]; oweb_root(root, sizeof root); if (p && pn) p[0] = 0;
	if (!home_acct_ok(acct) || !strcmp(acct, "guest") || !strcmp(acct, "shared")) return -1;
	mkdir(root, 0711); int rfd = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) return -1;
	int d = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d < 0 && errno == ENOENT) {
		int u = oweb_uid();
		if (mkdirat(rfd, acct, 0700)) { close(rfd); return -1; }
		d = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		struct fscrypt_policy_v2 pol; memset(&pol, 0, sizeof pol);
		pol.version = FSCRYPT_POLICY_V2; pol.contents_encryption_mode = FSCRYPT_MODE_AES_256_XTS; pol.filenames_encryption_mode = FSCRYPT_MODE_AES_256_CTS; pol.flags = FSCRYPT_POLICY_FLAGS_PAD_32;
		memcpy(pol.master_key_identifier, id, FSCRYPT_KEY_IDENTIFIER_SIZE);
		if (d < 0 || ioctl(d, FS_IOC_SET_ENCRYPTION_POLICY, &pol) || fchown(d, u, u)) { if (d >= 0) close(d); unlinkat(rfd, acct, AT_REMOVEDIR); close(rfd); return -1; }
	} else if (d < 0) { close(rfd); return -1; }
	else { unsigned char have[FSCRYPT_KEY_IDENTIFIER_SIZE]; if (home_policy_id(d, have) != 1 || memcmp(have, id, sizeof have)) { close(d); close(rfd); return -1; } }
	close(d); close(rfd);
	if (p && pn) snprintf(p, pn, "%s/%s", root, acct);
	return 0;
}
static int home_rm_at(int dfd, const char *name);
/* (1.6.0 Part 22) an account that is gone: its Oracle folder removed with it (its encrypted names can be removed without the key) */
static void oweb_remove(const char *acct)
{
	char root[300]; oweb_root(root, sizeof root); if (!home_acct_ok(acct)) return;
	int rfd = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) return;
	if (!home_rm_at(rfd, acct)) health_add("account", "the websites of the removed account %.80s were deleted", acct);
	close(rfd);
}
/* ACCT's Oracle folder, when it is there and open now (its key added): its path in P */
static int oweb_ready(const char *acct, char *p, size_t pn)
{
	char root[300]; oweb_root(root, sizeof root); if (p && pn) p[0] = 0; if (!home_acct_ok(acct)) return 0;
	int rfd = open(root, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) return 0;
	int d = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(rfd); if (d < 0) return 0;
	unsigned char id[FSCRYPT_KEY_IDENTIFIER_SIZE]; int ok = home_policy_id(d, id) == 1 && home_key_present(id); close(d);
	if (ok && p && pn) snprintf(p, pn, "%s/%s", root, acct);
	return ok;
}

/* 1.6.0 (docs/plan-1.6.0.md Part 22 item 5): "Keep my websites encrypted with my account", each account's own choice, kept
   inside its encrypted home folder (.rudolf/oracle-websites, "on" or "off": with the drive alone it can be neither read nor
   changed), so it cannot be turned off behind the person's back. Unset: each desktop's own default (Standard off, Native and
   Lite on), except that an Oracle folder already holding a profile counts as on (a choice file removed from the drive does
   not turn it off). 1 on, 0 off, -1 unset (or the folder locked). */
static int owenc_get(const char *acct)
{
	int d = home_acct_ok(acct) ? home_root_fd(acct) : -1; if (d < 0) return -1;
	int v = -1, rd2 = openat(d, ".rudolf", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (rd2 >= 0) { int f = openat(rd2, "oracle-websites", O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f >= 0) { char b[8] = ""; ssize_t n = read(f, b, sizeof b - 1); close(f); if (n > 0) v = !strncmp(b, "on", 2) ? 1 : !strncmp(b, "off", 3) ? 0 : -1; } close(rd2); }
	close(d);
	if (v < 0) { char wp[400], pf[460]; struct stat st; if (oweb_ready(acct, wp, sizeof wp)) { snprintf(pf, sizeof pf, "%s/chromium/Default", wp); if (!stat(pf, &st)) v = 1; } }
	return v;
}
static int owenc_set(const char *acct, int on)
{
	int d = home_acct_ok(acct) ? home_root_fd(acct) : -1; if (d < 0) return -1;
	mkdirat(d, ".rudolf", 0755); int rd2 = openat(d, ".rudolf", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(d); if (rd2 < 0) return -1;
	unlinkat(rd2, "oracle-websites.t", 0);
	int f = openat(rd2, "oracle-websites.t", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) { close(rd2); return -1; }
	const char *v = on ? "on\n" : "off\n"; int ok = write(f, v, strlen(v)) == (ssize_t)strlen(v) && !fsync(f); close(f);
	ok = ok && !renameat(rd2, "oracle-websites.t", rd2, "oracle-websites"); close(rd2); return ok ? 0 : -1;
}

/* 1.6.3 (Part 5, proof 2: rudolfd-webmount.inc) the account's websites in the desktop's browser: their seal taken away at a sign-in
   with the setting off, their mount taken away at sign-out */
static int owm_umount(const char *acct, int *held);
static int owm_unseal(const char *acct);
static void owm_restart(const char *acct);
static void exw_close(const char *acct);   /* 1.6.3 (Part 7 step 3, rudolfd-extwin.inc): its Chromium window closed at sign-out */
/* 1.6.4 (Part 8, item 2: rudolfd-rekey.inc) a new file key: the change settled at the account's next sign-in */
static int rk_unlock(const char *acct, const unsigned char *key, const uint8_t id[16], int session, uint8_t use[16], char *err, size_t en);
static void rk_promote(const char *acct);
/* 0 ok; otherwise an HTTP status and err */
static int home_unlock(const char *acct, const unsigned char *key, int session, char *err, size_t en, int *made)
{
	if (!root_home_here && home_acct_ok(acct)) rk_promote(acct);   /* (1.6.4 Part 8: a new file key the account's record has already is kept) */
	if (root_home_fwd()) return root_home_unlock(acct, key, session, home_uid, err, en, made);   /* (1.6.1 Part 11: rudolfd-roothome.inc) */
	if (made) *made = 0;
	if (!home_acct_ok(acct) || !strcmp(acct, "guest") || !strcmp(acct, "shared")) { snprintf(err, en, "bad account"); return 400; }
	mkdir(home_root, 0711);
	int rfd = open(home_root, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
	if (rfd < 0) { snprintf(err, en, "the folder for accounts could not be made"); return 500; }
	struct fscrypt_add_key_arg *a = calloc(1, sizeof *a + 64);
	if (!a) { close(rfd); snprintf(err, en, "out of memory"); return 500; }
	a->key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; a->raw_size = 64; memcpy(a->raw, key, 64);
	int rc = ioctl(rfd, FS_IOC_ADD_ENCRYPTION_KEY, a); int er = errno;
	unsigned char id[FSCRYPT_KEY_IDENTIFIER_SIZE]; memcpy(id, a->key_spec.u.identifier, sizeof id);
	explicit_bzero(a, sizeof *a + 64); free(a);
	if (rc) { close(rfd); snprintf(err, en, "the key could not be added (%s)", er == ENOTTY || er == EOPNOTSUPP ? "the drive is not prepared for encryption" : strerror(er)); return er == ENOTTY || er == EOPNOTSUPP ? 409 : 500; }
	/* (1.6.4 Part 8, item 2) a new file key being made: settled here, before the folder is opened (rudolfd-rekey.inc) */
	{ uint8_t use[16]; int rs = rk_unlock(acct, key, id, session, use, err, en);
	  if (rs) { close(rfd); home_key_remove(id, NULL); return rs; }
	  memcpy(id, use, sizeof id); }
	int d = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d < 0 && errno == ENOENT) {
		/* the first time: the folder, with this key's policy, and the usual folders inside */
		if (mkdirat(rfd, acct, 0700)) { close(rfd); home_key_remove(id, NULL); snprintf(err, en, "the folder could not be made"); return 500; }
		{ unsigned u = au_uid(acct); if (u) home_uid = (int)u; }   /* 1.5.9 (15.3) */
		fchownat(rfd, acct, home_uid, home_uid, 0);
		d = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		struct fscrypt_policy_v2 p; memset(&p, 0, sizeof p);
		p.version = FSCRYPT_POLICY_V2; p.contents_encryption_mode = FSCRYPT_MODE_AES_256_XTS; p.filenames_encryption_mode = FSCRYPT_MODE_AES_256_CTS; p.flags = FSCRYPT_POLICY_FLAGS_PAD_32;
		memcpy(p.master_key_identifier, id, sizeof id);
		if (d < 0 || ioctl(d, FS_IOC_SET_ENCRYPTION_POLICY, &p)) { int pe = errno; if (d >= 0) close(d); unlinkat(rfd, acct, AT_REMOVEDIR); close(rfd); home_key_remove(id, NULL);
			snprintf(err, en, "the encrypted folder could not be made (%s)", pe == EOPNOTSUPP ? "the drive is not prepared for encryption" : strerror(pe)); return pe == EOPNOTSUPP ? 409 : 500; }
		for (int i = 0; HOME_SUB[i]; i++) { mkdirat(d, HOME_SUB[i], 0755); fchownat(d, HOME_SUB[i], home_uid, home_uid, 0); }
		if (made) *made = 1;
	} else if (d < 0) { close(rfd); home_key_remove(id, NULL); snprintf(err, en, "the account's folder could not be opened"); return 500; }
	else {
		unsigned char have[FSCRYPT_KEY_IDENTIFIER_SIZE]; int p = home_policy_id(d, have);
		if (p != 1 || memcmp(have, id, sizeof id)) {
			close(d); close(rfd);
			/* a key of another account is never taken out by mistake: only one that no other open account uses */
			if (!(p == 1 && !memcmp(have, id, sizeof id))) { int other = 0; DIR *dd = opendir(HOME_KEYS); struct dirent *de; char hx[2 * FSCRYPT_KEY_IDENTIFIER_SIZE + 1]; for (size_t i = 0; i < sizeof id; i++) sprintf(hx + 2 * i, "%02x", id[i]);
				while (dd && (de = readdir(dd))) { char f[300]; snprintf(f, sizeof f, HOME_KEYS "/%s", de->d_name); char *c = slurp(f, NULL); if (c && !strncmp(c, hx, 32) && strcmp(de->d_name, acct)) other = 1; free(c); }
				if (dd) closedir(dd);
				if (!other) home_key_remove(id, NULL); }
			snprintf(err, en, p == 1 ? "that key does not open this account's folder" : "this account's folder is not encrypted"); return 403;
		}
	}
	close(d); close(rfd);
	{ char op[400]; if (oweb_open(acct, id, op, sizeof op)) fprintf(stderr, "rudolfd: %s's Oracle folder could not be made: its websites stay where they were\n", acct); }   /* (1.6.0 Part 22) */
	mkdir(HOME_KEYS, 0700);
	char f[300], hx[2 * FSCRYPT_KEY_IDENTIFIER_SIZE + 2]; for (size_t i = 0; i < sizeof id; i++) sprintf(hx + 2 * i, "%02x", id[i]); strcat(hx, "\n");
	snprintf(f, sizeof f, HOME_KEYS "/%s", acct); write_str(f, hx);
	if (session && home_bind(acct, err, en)) return 500;
	if (session && owenc_get(acct) != 1) owm_unseal(acct);   /* (1.6.3 Part 5: the setting off, its partition is the clear profile's again) */
	return 0;
}
static void home_tc_drop(const char *acct);   /* (1.6.4: the kept walk of the folder goes with its lock, below) */
static int home_lock(const char *acct, int *busy)
{
	home_tc_drop(acct);
	fp_signed_out(acct);   /* (1.6.3 Part 2: no finger until the password again) */
	if (root_home_fwd()) return root_home_lock(acct, busy);   /* (1.6.1 Part 11) */
	if (!home_acct_ok(acct)) return 400;
	char *cur = slurp(HOME_SESSION, NULL); if (cur) { trim(cur); if (!strcmp(cur, acct)) home_unbind(); free(cur); }
	int d = home_root_fd(acct); if (d < 0) return 404;
	unsigned char id[FSCRYPT_KEY_IDENTIFIER_SIZE]; int p = home_policy_id(d, id); close(d);
	if (p != 1) return 404;
	/* (1.6.3 Part 5) its websites taken out of the desktop's browser (sealed first) before the key is: with some still open there,
	   the browser is started again, which lets go of them, and the second removal below then wipes the key */
	exw_close(acct);   /* (1.6.3 Part 7 step 3: its Chromium window, whose profile may be in the folder about to be locked) */
	{ int held = 0; owm_umount(acct, &held); if (held) owm_restart(acct); }
	sync();
	int b = 0, r = home_key_remove(id, &b); if (busy) *busy = b;
	/* (1.6.0 Part 22) files still open (Oracle's Chromium closing): they stay readable until closed, and the key is wiped once a
	   second removal finds none open; so it is asked again, every 2 s for a minute, out of the way (holding none of the files it
   was started with open, its output included: CI found it kept its caller's file busy and its reply waiting) */
	if (!r && b) { pid_t c = fork(); if (c == 0) { if (fork() == 0) { setsid(); int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); } for (int i = 3; i < 1024; i++) close(i); for (int i = 0; i < 30; i++) { sleep(2); int b2 = 0; if (home_key_remove(id, &b2) || !b2) break; } _exit(0); } _exit(0); } if (c > 0) waitpid(c, NULL, 0); }
	char f[300]; snprintf(f, sizeof f, HOME_KEYS "/%s", acct); unlink(f);
	return r && errno != ENOKEY ? 500 : 0;
}

/* (1.6.5 Part 18, item 1 h) what stays locked in the account's folder: rudolfd-fsuser.inc, beside the list itself */
static int fsu_home_locked(const char *rel);
static int fsu_home_above(const char *rel);
static int home_refused(struct req *r, const char *rel, int whole)
{
	if (fsu_home_locked(rel)) { reply_err(r->fd, 403, "passwords or keys are kept there: it stays locked"); return 1; }
	if (whole && fsu_home_above(rel)) { reply_err(r->fd, 403, "programs or Rudolf OS keep passwords, keys or settings in that folder, so it stays where it is"); return 1; }
	return 0;
}

/* ---- listing ---- */
static void home_entry_json(str *s, int *n, const char *rel, const struct stat *st)
{
	char v[64]; home_ver(st, v, sizeof v);
	sadd(s, "%s{\"p\":", (*n)++ ? "," : ""); sjson(s, rel);
	sadd(s, ",\"d\":%d,\"s\":%lld,\"m\":%lld,\"v\":\"%s\"}", S_ISDIR(st->st_mode) ? 1 : 0, S_ISDIR(st->st_mode) ? 0LL : (long long)st->st_size,
		(long long)st->st_mtim.tv_sec * 1000 + st->st_mtim.tv_nsec / 1000000, v);
}
/* everything below dfd (rel: its path), depth first; at most lim entries; skips links and special files */
/* 1.6.4 (the owner's ThinkPad, 2026-12-19: downloads "saved to Downloads" never showed in File Explorer or Oracle, nor Documents,
   Games or the Desktop's files): the walk stops at its limit (200,000), and on that computer a project folder of 225,165 files
   came before them in the directory's order (Pictures, .local, Freebuff-local, ... Documents, Games, Desktop, Downloads: 367,504 in
   all), so they were never listed; the page's re-read then dropped each new download from view. Now the desktop's own folders are
   walked first (HOME_FIRST), and with nodot (the page's own walks: it discards every name that starts with a dot) hidden names
   are left out below the folder asked for. The page treats "more" as a listing cut short, never as files deleted (home56.js). */
#ifndef HOME_TREE_LIM
#define HOME_TREE_LIM 200000   /* (a test may give another: homeapi_t.sh) */
#endif
static const char *const HOME_FIRST[] = { "Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos", "Games", "Drive C", "Programs", NULL };   /* (Programs, 1.6.5: where Drive C's PROGRAMS went; Drive C, 1.6.4: C:\ is the account's own folder since Part 20; left for later, or past the limit, the page took it for empty, made its files anew and then found "two versions" of each) */
/* 1.6.4 (the owner's Vivobook, 2026-12-20: every File Explorer window took 6 s to open on the native desktop, where each window is a
   page that reads the account's folder before it shows; that folder held 238,334 files in one project folder). part=first: the
   desktop's own folders (HOME_FIRST), whole, and the files at the top; part=rest: every other folder at the top, whole. The page
   shows after the first and adds the rest when it comes (home56.js hdLoadTree, hdLoadRest). Only at the top (no path). */
static int home_part;   /* (0 all, 1 first, 2 rest: set for one walk by the tree request) */
static int home_walk_one(int dfd, const char *rel, const char *name, str *s, int *n, int lim, int deep, int nodot);
static int home_walk_json2(int dfd, const char *rel, str *s, int *n, int lim, int deep, int nodot)
{
	int over = 0;
	if (!*rel && home_part != 2) for (int i = 0; HOME_FIRST[i] && !over; i++) over = home_walk_one(dfd, rel, HOME_FIRST[i], s, n, lim, deep, nodot);
	if (over) return over;
	int fd2 = dup(dfd); DIR *d = fd2 < 0 ? NULL : fdopendir(fd2); if (!d) { if (fd2 >= 0) close(fd2); return 0; }
	struct dirent *de;
	while ((de = readdir(d))) {
		if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue;
		if (!*rel) { int first = 0; for (int i = 0; HOME_FIRST[i]; i++) if (!strcmp(de->d_name, HOME_FIRST[i])) first = 1; if (first) continue;   /* (walked already) */
			if (home_part) { struct stat ps; if (fstatat(dfd, de->d_name, &ps, AT_SYMLINK_NOFOLLOW)) continue; if (home_part == 1 ? S_ISDIR(ps.st_mode) : !S_ISDIR(ps.st_mode)) continue; } }
		if ((over = home_walk_one(dfd, rel, de->d_name, s, n, lim, deep, nodot))) break;
	}
	closedir(d); return over;
}
static int home_walk_one(int dfd, const char *rel, const char *name, str *s, int *n, int lim, int deep, int nodot)
{
	if (nodot && name[0] == '.') return 0;
	if (*n >= lim) return 1;
	struct stat st; if (fstatat(dfd, name, &st, AT_SYMLINK_NOFOLLOW)) return 0;
	if (!S_ISDIR(st.st_mode) && !S_ISREG(st.st_mode)) return 0;
	size_t L = strlen(rel) + strlen(name) + 2; char *p = malloc(L); if (!p) return 1;
	snprintf(p, L, "%s%s%s", rel, *rel ? "/" : "", name);
	if ((name[0] == '.' || *rel == '.') && fsu_home_locked(p)) {   /* (1.6.5: named, and no more) */
		sadd(s, "%s{\"p\":", (*n)++ ? "," : ""); sjson(s, p); sadd(s, ",\"d\":%d,\"s\":0,\"m\":0,\"v\":\"\",\"lock\":1}", S_ISDIR(st.st_mode) ? 1 : 0); free(p); return 0; }
	home_entry_json(s, n, p, &st); int over = 0;
	if (deep && S_ISDIR(st.st_mode)) { int c = openat(dfd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c >= 0) { over = home_walk_json2(c, p, s, n, lim, deep, nodot); close(c); } }
	free(p); return over;
}
/* (the functions check of 2026-12-24) how many entries a listing of this one folder would have without the limit, for "200,000 of its 263,334
   items are listed": counted only when the listing was cut short, from the folder's names and kinds alone */
static long home_count(int dfd, int nodot)
{
	int fd2 = openat(dfd, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); DIR *d = fd2 < 0 ? NULL : fdopendir(fd2); if (!d) { if (fd2 >= 0) close(fd2); return 0; }
	long n = 0; struct dirent *de;
	while ((de = readdir(d))) {
		if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..") || (nodot && de->d_name[0] == '.')) continue;
		if (de->d_type == DT_UNKNOWN) { struct stat st; if (!fstatat(dfd, de->d_name, &st, AT_SYMLINK_NOFOLLOW) && (S_ISDIR(st.st_mode) || S_ISREG(st.st_mode))) n++; }
		else if (de->d_type == DT_DIR || de->d_type == DT_REG) n++;
	}
	closedir(d); return n;
}
/* ---- removing and copying (inside the account's folder; links are removed, never followed) ---- */
static int home_rm_at(int dfd, const char *name)
{
	struct stat st; if (fstatat(dfd, name, &st, AT_SYMLINK_NOFOLLOW)) return errno == ENOENT ? 0 : -1;
	if (!S_ISDIR(st.st_mode)) return unlinkat(dfd, name, 0);
	int c = openat(dfd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c < 0) return -1;
	int c2 = dup(c); DIR *d = c2 < 0 ? NULL : fdopendir(c2); struct dirent *de; int r = 0;
	while (d && (de = readdir(d))) { if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue; if (home_rm_at(c, de->d_name)) r = -1; }
	if (d) closedir(d); else if (c2 >= 0) close(c2);
	close(c); return r ? r : unlinkat(dfd, name, AT_REMOVEDIR);
}
static int home_cp_at(int sd, const char *sn, int dd, const char *dn)
{
	struct stat st; if (fstatat(sd, sn, &st, AT_SYMLINK_NOFOLLOW)) return -1;
	if (S_ISDIR(st.st_mode)) {
		if (mkdirat(dd, dn, 0755) && errno != EEXIST) return -1;
		fchownat(dd, dn, home_uid, home_uid, AT_SYMLINK_NOFOLLOW);
		int a = openat(sd, sn, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC), b = openat(dd, dn, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		int r = (a < 0 || b < 0) ? -1 : 0; int a2 = a < 0 ? -1 : dup(a); DIR *d = a2 < 0 ? NULL : fdopendir(a2); struct dirent *de;
		while (!r && d && (de = readdir(d))) { if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue; if (home_cp_at(a, de->d_name, b, de->d_name)) r = -1; }
		if (d) closedir(d);
		if (a >= 0) close(a);
		if (b >= 0) close(b);
		return r;
	}
	if (!S_ISREG(st.st_mode)) return 0;
	int in = openat(sd, sn, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (in < 0) return -1;
	int out = openat(dd, dn, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (out < 0) { close(in); return -1; }
	char buf[65536]; ssize_t n; int r = 0;
	while ((n = read(in, buf, sizeof buf)) > 0) if (write(out, buf, n) != n) { r = -1; break; }
	if (n < 0) r = -1;
	fchown(out, home_uid, home_uid); struct timespec ts[2] = { st.st_atim, st.st_mtim }; futimens(out, ts);
	close(in); if (close(out)) r = -1; if (r) unlinkat(dd, dn, 0); return r;
}
/* a new name that nothing has: the kernel itself refuses one that was taken since it was looked for (EEXIST), where the disk can (1.6.5, track NF: between the look and the rename another
   program's new file was written over) */
static int dl_renameat(int sd, const char *sn, int dd, const char *dn);   /* rudolfd.c */
/* ---- writing: a temporary file next to it, then a rename (a power cut leaves the old file or the new one) ---- */
static int home_write_at(int pf, const char *name, const void *buf, size_t n, int part, int fin, const char *base, char *v, size_t vn, char *err, size_t en)
{
	struct stat st; int have = !fstatat(pf, name, &st, AT_SYMLINK_NOFOLLOW);
	if (have && !S_ISREG(st.st_mode)) { snprintf(err, en, "a folder or another kind of item has that name"); return 409; }
	if (base && *base && !part) {
		if (!strcmp(base, "new")) { if (have) { home_ver(&st, v, vn); snprintf(err, en, "a file with that name already exists"); return 409; } }
		else if (have) { char cur[64]; home_ver(&st, cur, sizeof cur); if (strcmp(cur, base)) { snprintf(v, vn, "%s", cur); snprintf(err, en, "the file was changed meanwhile"); return 409; } }
	}
	char tmp[300]; snprintf(tmp, sizeof tmp, ".%.200s.rudolf-part", name);
	if (part) {   /* the next piece of a large file */
		int f = openat(pf, tmp, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) { snprintf(err, en, "%s", strerror(errno)); return 500; }
		fchown(f, home_uid, home_uid);
		if (n && write(f, buf, n) != (ssize_t)n) { int e = errno; close(f); snprintf(err, en, "%s", e == ENOSPC ? "the disk is full" : strerror(e)); return e == ENOSPC ? 507 : 500; }
		close(f); snprintf(v, vn, "part"); return 0;
	}
	if (!fin) {
		int f = openat(pf, tmp, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) { snprintf(err, en, "%s", strerror(errno)); return 500; }
		fchown(f, home_uid, home_uid);
		if (n && write(f, buf, n) != (ssize_t)n) { int e = errno; close(f); unlinkat(pf, tmp, 0); snprintf(err, en, "%s", e == ENOSPC ? "the disk is full" : strerror(e)); return e == ENOSPC ? 507 : 500; }
		fsync(f); close(f);
	} else if (n) {   /* the last piece, given with final=1 */
		int f = openat(pf, tmp, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0 || write(f, buf, n) != (ssize_t)n) { if (f >= 0) close(f); snprintf(err, en, "the last piece could not be written"); return 500; }
		fsync(f); close(f);
	}
	const int fresh = base && !strcmp(base, "new");
	if (fresh ? dl_renameat(pf, tmp, pf, name) : renameat(pf, tmp, pf, name)) {
		const int e = errno; if (fresh) unlinkat(pf, tmp, 0);
		if (fresh && e == EEXIST) { if (!fstatat(pf, name, &st, AT_SYMLINK_NOFOLLOW)) home_ver(&st, v, vn); snprintf(err, en, "a file with that name already exists"); return 409; }
		snprintf(err, en, "%s", strerror(e)); return 500;
	}
	if (fstatat(pf, name, &st, AT_SYMLINK_NOFOLLOW)) { snprintf(err, en, "the file is not there after writing"); return 500; }
	home_ver(&st, v, vn); return 0;
}

/* 1.5.7 (plan stage 4): what a background task deletes (the desktop's sync, the Trash's clean-up) goes to the account's
   .Recovered folder for 7 days instead: .Recovered/<seconds>-<random>/<the item> with .from ("path\nwhy\n"). The Trash
   lists it (home/recovered), gives it back (home/restore) or deletes it at once (home/forget); the health log says
   what went there and why. Older than 7 days, it is deleted (at sign-in and at each new one). */
static int dl_name_taken(int dd, const char *n);
#define REC_DIR ".Recovered"
#define REC_DAYS 7
static int rec_id_ok(const char *id)
{
	if (!id || !*id || strlen(id) > 40) return 0;
	for (const char *c = id; *c; c++) if (!isdigit((unsigned char)*c) && !(*c >= 'a' && *c <= 'f') && *c != '-') return 0;
	return isdigit((unsigned char)id[0]);
}
static void rec_sweep(int root)
{
	int rd = openat(root, REC_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rd < 0) return;
	int d2 = dup(rd); DIR *d = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e; char old[64][48]; int n = 0;
	time_t now = time(NULL);
	while (d && (e = readdir(d)) && n < 64) { if (!rec_id_ok(e->d_name)) continue; long long t = atoll(e->d_name); if (t > 0 && now - t > REC_DAYS * 86400L) snprintf(old[n++], 48, "%s", e->d_name); }
	if (d) closedir(d); else if (d2 >= 0) close(d2);
	for (int i = 0; i < n; i++) home_rm_at(rd, old[i]);
	if (n) fprintf(stderr, "rudolfd: %d recovered item(s) older than %d days deleted\n", n, REC_DAYS);
	close(rd);
}
/* move rel into .Recovered; 0 ok, -1 errno set (ENOENT: it was not there) */
static int rec_put(int root, const char *rel, const char *why)
{
	char last[256]; int pf = home_parent(root, rel, last, sizeof last, 0); if (pf < 0) return -1;
	struct stat st; if (fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW)) { int e = errno; close(pf); errno = e; return -1; }
	if (mkdirat(root, REC_DIR, 0700) && errno != EEXIST) { int e = errno; close(pf); errno = e; return -1; }
	fchownat(root, REC_DIR, home_uid, home_uid, AT_SYMLINK_NOFOLLOW);
	int rd = openat(root, REC_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rd < 0) { int e = errno; close(pf); errno = e; return -1; }
	char id[48]; int mk = -1;
	for (int tries = 0; tries < 8 && mk; tries++) {   /* many in one second (a folder's worth): another random part */
		unsigned char rb[3] = {0, 0, 0}; int u = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (u >= 0) { if (read(u, rb, 3) != 3) {} close(u); }
		snprintf(id, sizeof id, "%lld-%02x%02x%02x", (long long)time(NULL), rb[0], rb[1], rb[2]);
		mk = mkdirat(rd, id, 0700); if (mk && errno != EEXIST) break; }
	if (mk) { int e = errno; close(rd); close(pf); errno = e; return -1; }
	fchownat(rd, id, home_uid, home_uid, AT_SYMLINK_NOFOLLOW);
	int sd = openat(rd, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	int rc = sd < 0 ? -1 : renameat(pf, last, sd, last); int e = errno; close(pf);
	if (rc) { if (sd >= 0) close(sd); unlinkat(rd, id, AT_REMOVEDIR); close(rd); errno = e; return -1; }
	int f = openat(sd, ".from", O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (f >= 0) { char b[4400]; int n = snprintf(b, sizeof b, "%s\n%s\n", rel, why); if (write(f, b, n) < 0) {} fchown(f, home_uid, home_uid); close(f); }
	close(sd); close(rd);
	health_add("recover", "%s%s was deleted by %s and kept in Recovered for %d days (the Trash can give it back)", rel, S_ISDIR(st.st_mode) ? " (a folder)" : "", why, REC_DAYS);
	rec_sweep(root);
	return 0;
}
/* the item in a .Recovered/<id> and where it was: 0 ok */
static int rec_read(int rd, const char *id, char *name, size_t nn, char *from, size_t fn, char *why, size_t wn)
{
	int sd = openat(rd, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (sd < 0) return -1;
	char b[4400] = ""; int f = openat(sd, ".from", O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f >= 0) { ssize_t k = read(f, b, sizeof b - 1); if (k > 0) b[k] = 0; close(f); }
	char *nl = strchr(b, '\n'); if (nl) { *nl = 0; char *w = nl + 1, *n2 = strchr(w, '\n'); if (n2) *n2 = 0; snprintf(why, wn, "%s", w); } else snprintf(why, wn, "%s", "");
	snprintf(from, fn, "%s", b);
	int d2 = dup(sd); DIR *d = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e; *name = 0;
	while (d && (e = readdir(d))) { if (e->d_name[0] == '.' && (!e->d_name[1] || !strcmp(e->d_name, "..") || !strcmp(e->d_name, ".from"))) continue; snprintf(name, nn, "%s", e->d_name); break; }
	if (d) closedir(d); else if (d2 >= 0) close(d2);
	close(sd); return *name && *from && home_rel_ok(from) ? 0 : -1;
}
static long long rec_bytes(int dfd, const char *n)
{
	struct stat st; if (fstatat(dfd, n, &st, AT_SYMLINK_NOFOLLOW)) return 0;
	if (!S_ISDIR(st.st_mode)) return S_ISREG(st.st_mode) ? st.st_size : 0;
	int c = openat(dfd, n, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c < 0) return 0;
	int d2 = dup(c); DIR *d = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e; long long t = 0;
	while (d && (e = readdir(d))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) t += rec_bytes(c, e->d_name);
	if (d) closedir(d); else if (d2 >= 0) close(d2);
	close(c); return t;
}

/* ---- 1.6.3 Part 25: whose folder a request may name
   An account's folder opens with its own key, but once it is open any page of the desktop could name it: the home requests' acct= was a
   name of the right shape, never compared with who is signed in, as the downloads' has been since Part 10 (rudolfd-dlzip.inc). So every
   request that names an account's folder (all but the list, unlock and the guest's marker) is answered only for:
   - nobody signed in: the sign-in screen's moment (it paints and unlocks the account it is signing in before a session exists),
     its housekeeping and the host checks, as the downloads allow it;
   - the account signed in (RUN/home-session), the very same id: ids are mixed case and two that differ in case are two folders;
   - an account an administrator let through on purpose (home/admit below), for this session only.
   Guest is signed in when its marker is there (GUEST_SESSION): it has no folder and is never let into one. */
#include <sys/random.h>
#define HOME_ADMIT RUN "/home-admit"
static const char *dj_get(const char *o, const char *key);   /* rudolfd-desktop.inc */
static char *dj_str(const char *p);
/* the session's own mark: the account, and the session file's inode and time, so an answer given in one session is gone with
   it -- whoever writes the file (rudolfd, or drives-home through the root helper) writes a new one at each sign-in */
static int home_sess_mark(char *o, size_t n)
{
	o[0] = 0; char s[80]; dlz_sess(s, sizeof s); if (!*s || !strcmp(s, "guest")) return 0;
	struct stat st; if (stat(HOME_SESSION, &st)) return 0;
	snprintf(o, n, "%s %llu %lld.%09ld", s, (unsigned long long)st.st_ino, (long long)st.st_mtim.tv_sec, st.st_mtim.tv_nsec); return 1;
}
static int home_admitted(const char *acct)
{
	char m[200], p[400]; if (!home_sess_mark(m, sizeof m) || !home_acct_ok(acct)) return 0;
	snprintf(p, sizeof p, HOME_ADMIT "/%s", acct); char *c = slurp(p, NULL); if (!c) return 0;
	trim(c); int ok = !strcmp(c, m); free(c); return ok;
}
static void home_admit_end(const char *acct)
{
	char p[400];
	if (!acct) {
		DIR *d = opendir(HOME_ADMIT); struct dirent *e;
		while (d && (e = readdir(d))) if (e->d_name[0] != '.') { snprintf(p, sizeof p, HOME_ADMIT "/%s", e->d_name); unlink(p); }
		if (d) closedir(d);
		return;
	}
	if (!home_acct_ok(acct)) return;
	snprintf(p, sizeof p, HOME_ADMIT "/%s", acct); unlink(p); snprintf(p, sizeof p, HOME_ADMIT "/%s.t", acct); unlink(p);
}
/* the request's account is the session's own, or nobody is signed in, or an administrator let it through in this session */
static int home_mine(const char *acct)
{
	char s[80]; dlz_sess(s, sizeof s);
	if (!*s) return 1;
	if (!strcmp(s, "guest")) return 0;
	if (acct && !strcmp(acct, s)) return 1;
	return home_admitted(acct);
}
/* an administrator's one-time answer for ACCT (32 hex digits, 60 s, used once, kept in RUN only): taking it lets ACCT's folder
   through for the rest of this session (until its lock, a sign-out or another sign-in). Taken whether it matches or not. */
static int home_ticket_use(const char *acct, const char *t, int session);
static int home_ticket_take(const char *acct, const char *t) { return home_ticket_use(acct, t, 1); }
/* (1.6.4 Part 20, item 2: SESSION 0 only checks and uses up the answer -- File Explorer's fs/open turns it into one window's
   permission, rudolfd-fsuser.inc -- and lets nothing through for the session) */
static int home_ticket_use(const char *acct, const char *t, int session)
{
	char p[400], m[200]; if (!home_acct_ok(acct)) return 0;
	snprintf(p, sizeof p, HOME_ADMIT "/%s.t", acct); char *c = slurp(p, NULL); unlink(p); if (!c) return 0;
	char hx[40] = "", who[200] = ""; long long until = 0; unsigned long long ino = 0; char tm[40] = "";
	int ok = sscanf(c, "%39s %lld %79s %llu %39s", hx, &until, who, &ino, tm) == 5; explicit_bzero(c, strlen(c)); free(c);
	if (ok) snprintf(who + strlen(who), sizeof who - strlen(who), " %llu %s", ino, tm);
	unsigned d = 1; if (t && strlen(t) == 32 && strlen(hx) == 32) { d = 0; for (int i = 0; i < 32; i++) d |= (unsigned)(hx[i] ^ t[i]); }
	ok = ok && !d && until >= (long long)time(NULL) && home_sess_mark(m, sizeof m) && !strcmp(who, m);
	explicit_bzero(hx, sizeof hx);
	if (!ok) return 0;
	if (!session) return 1;
	snprintf(p, sizeof p, HOME_ADMIT "/%s", acct); return !write_str(p, m) && !chmod(p, 0600);
}
/* the administrator NAME is the account signed in (MARK is home_sess_mark's: its id, then a space): a permission is given to the
   administrator's own session only, never to a standard account's session where an administrator typed a password */
static int dls_admin_id(const char *n, char *id, size_t idn);   /* rudolfd-desktop.inc */
static int home_sess_is_admin(const char *n, const char *mark)
{
	char id[80] = ""; if (!dls_admin_id(n, id, sizeof id) || !*id) return 0;
	size_t l = strlen(id); return !strncmp(mark, id, l) && mark[l] == ' ';
}
/* POST home/admit?acct=ID  body {"n":ADMINISTRATOR,"p":PASSWORD}: an administrator's permission to open another account's folder
   (the administrator's own copy of its key still opens it: this only lets the requests through). {"ok":true,"t":ANSWER}, to be
   sent once as t= with that account's requests. Only while an account is signed in (with nobody nothing is refused anyway), and
   only to the administrator who is signed in; never for Guest, never for the session's own folder; the password checked by rudolfd (desk_admin_check: an administrator, its
   lockout and log), said in the security log. */
static void home_admit(struct req *r, const char *acct)
{
	char m[200]; if (!home_sess_mark(m, sizeof m)) { char s[80]; dlz_sess(s, sizeof s); reply_err(r->fd, *s ? 403 : 409, *s ? "Guest cannot open another account's folder" : "nobody is signed in"); return; }
	if (!strncmp(m, acct, strlen(acct)) && m[strlen(acct)] == ' ') { reply_err(r->fd, 400, "that is your own folder"); return; }
	int rt = home_root_fd(acct); if (rt < 0) { reply_err(r->fd, 404, "no folder for that account"); return; } close(rt);
	char *n = r->body && r->blen ? dj_str(dj_get(r->body, "n")) : NULL, *pw = r->body && r->blen ? dj_str(dj_get(r->body, "p")) : NULL, why[200] = "";
	int adm = n && pw ? desk_admin_check(n, pw, why, sizeof why) : 403;
	if (pw) { explicit_bzero(pw, strlen(pw)); free(pw); }
	if (adm) { free(n); reply_err(r->fd, adm, why[0] ? why : "only an administrator can do this"); return; }
	if (!home_sess_is_admin(n, m)) { free(n); reply_err(r->fd, 403, "only the administrator who is signed in can open another account's folder"); return; }
	unsigned char b[16]; char hx[33], p[400], l[400];
	if (getrandom(b, sizeof b, 0) != (ssize_t)sizeof b) { free(n); reply_err(r->fd, 500, "no answer could be made"); return; }
	for (int i = 0; i < 16; i++) sprintf(hx + 2 * i, "%02x", b[i]);
	explicit_bzero(b, sizeof b);
	mkdir(HOME_ADMIT, 0700); snprintf(p, sizeof p, HOME_ADMIT "/%s.t", acct);
	snprintf(l, sizeof l, "%s %lld %s\n", hx, (long long)time(NULL) + 60, m);
	int bad = write_str(p, l) || chmod(p, 0600); explicit_bzero(l, sizeof l);
	if (bad) { explicit_bzero(hx, sizeof hx); free(n); reply_err(r->fd, 500, "no answer could be made"); return; }
	health_add("security", "the administrator %.100s opened the folder of the account %.80s (signed in: %.*s)", n, acct, (int)strcspn(m, " "), m); free(n);
	str s = {0}; sadd(&s, "{\"ok\":true,\"t\":\"%s\"}", hx); explicit_bzero(hx, sizeof hx); reply_json(r->fd, &s);
}

static void rk_api(struct req *r, const char *acct, const char *sub, int post);   /* (1.6.4 Part 8, item 2: rudolfd-rekey.inc) */
static void rk_reply_replaced(struct req *r, const char *acct, const char *err);
/* 1.6.4 (the same report): the rest of the account's folder (part=rest), kept for 30 s, so the windows opened one after another do
   not each walk a project folder of 200,000 files again. Kept only in RUN (memory), root's alone (0600); never the desktop's own
   folders (always read afresh: Downloads changes under the page); any change rudolfd makes in the folder (home's requests other
   than reading) and the folder's lock throw it away; what another program changed there shows at most 30 s late, as on a page
   opened 30 s before. */
#define HOME_TC RUN "/home-tree"
#ifndef HOME_TC_LIFE
#define HOME_TC_LIFE 30
#endif
static void home_tc_path(const char *acct, const char *k, char *o, size_t n) { snprintf(o, n, HOME_TC "/%s.%s", acct, k); }
static void home_tc_drop(const char *acct) { char f[300]; home_tc_path(acct, "rest", f, sizeof f); unlink(f); home_tc_path(acct, "gen", f, sizeof f); unlink(f); }
static void home_tc_changed(const char *acct)
{
	mkdir(HOME_TC, 0700); char f[300]; home_tc_path(acct, "rest", f, sizeof f); unlink(f);
	home_tc_path(acct, "gen", f, sizeof f); int fd = open(f, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600); if (fd >= 0) close(fd);
}
/* the kept walk, when it is younger than HOME_TC_LIFE and than the last change (its JSON, malloc'd), else NULL */
static char *home_tc_get(const char *acct, size_t *len)
{
	char f[300], g[300]; home_tc_path(acct, "rest", f, sizeof f); home_tc_path(acct, "gen", g, sizeof g);
	struct stat a, b; if (lstat(f, &a) || !S_ISREG(a.st_mode) || a.st_uid != geteuid()) return NULL;
	struct timespec now; clock_gettime(CLOCK_REALTIME, &now);
	if (now.tv_sec - a.st_mtim.tv_sec >= HOME_TC_LIFE || now.tv_sec < a.st_mtim.tv_sec) { unlink(f); return NULL; }
	if (!lstat(g, &b) && (b.st_mtim.tv_sec > a.st_mtim.tv_sec || (b.st_mtim.tv_sec == a.st_mtim.tv_sec && b.st_mtim.tv_nsec >= a.st_mtim.tv_nsec))) return NULL;
	size_t n = 0; char *t = slurp(f, &n); if (t && len) *len = n; return t;
}
static void home_tc_put(const char *acct, const char *json, size_t n)
{
	mkdir(HOME_TC, 0700); char f[300], t[320]; home_tc_path(acct, "rest", f, sizeof f); snprintf(t, sizeof t, "%s.%d", f, (int)getpid());
	int fd = open(t, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600); if (fd < 0) return;
	int ok = write(fd, json, n) == (ssize_t)n; close(fd); if (ok) rename(t, f); else unlink(t);
}
static void api_home(struct req *r, const char *what, int post)
{
	if (!*what && !post) {
		str s = {0}; int sup = vault_feature();
		sadd(&s, "{\"ok\":true,\"supported\":%s,\"accounts\":[", sup ? "true" : "false");
		DIR *d = opendir(home_root); struct dirent *de; int n = 0;
		while (d && (de = readdir(d))) { if (!home_acct_ok(de->d_name)) continue; sadd(&s, "%s{\"id\":\"%s\",\"unlocked\":%s}", n++ ? "," : "", de->d_name, home_unlocked(de->d_name) ? "true" : "false"); }
		if (d) closedir(d);
		char *cur = slurp(HOME_SESSION, NULL); if (cur) trim(cur);
		sadd(&s, "],\"session\":"); sjson(&s, cur && *cur ? cur : "");
		/* 1.5.6: Downloads is among the session's binds (the downloads store has its own, dl_store_bind) */
		sadd(&s, ",\"downloadsBound\":%s}", cur && *cur && dl_store_bound && !home_nobind ? "true" : "false"); free(cur);
		reply_json(r->fd, &s); return;
	}
	/* 1.6.3 (the security review): Guest is signed in -- rudolfd-dlzip.inc's GUEST_SESSION. POST only; refused while an account is
	   signed in. end=1 (the guest's sign-out) takes it back only on the live system, whose accounts are in memory: on an
	   installed one any window could send it, so there only an account's sign-in (home_bind) or a restart ends it. */
	if (!strcmp(what, "guest")) {
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		const char *e = qparam(r->query, "end");
		if (e && !strcmp(e, "1")) { if (live) unlink(GUEST_SESSION); reply_ok(r->fd, live ? "ended" : "kept until an account signs in"); return; }
		if (!access(HOME_SESSION, F_OK)) { reply_err(r->fd, 409, "an account is signed in"); return; }
		if (write_str(GUEST_SESSION, "guest")) { reply_err(r->fd, 500, "the guest's session could not be kept"); return; }
		chmod(GUEST_SESSION, 0600); fsu_drive_owner_sync(); reply_ok(r->fd, "guest"); return;   /* (1.6.4 Part 20) */
	}
	char acct[80]; { const char *a = qparam(r->query, "acct"); snprintf(acct, sizeof acct, "%s", a ? a : ""); }
	if (!home_acct_ok(acct)) { reply_err(r->fd, 400, "bad account"); return; }
	/* 1.6.3 (Part 10, item 1's rule) does not apply to unlock, and must not: this folder has a secret of its own. "unlock" opens it
	   with the account's 256-bit key, which the page has only for the account that is signing in or signed in (the sign-in
	   screen names it before a session exists), and every request after it asks home_unlocked(acct) -- so a folder that was
	   never opened with its own key stays shut whatever a page names, and a second account on the same computer (an
	   administrator's, or another one of the family's) can be opened by whoever holds its key, as it always could. What is read
	   and written once it is open is the signed-in account's own (1.6.3 Part 25: home_mine, below unlock). */
	/* 1.5.9 (15.3): what is made in the account's folder belongs to its own Linux user (each request is a process) */
	{ unsigned u = au_uid(acct); if (u) home_uid = (int)u; }
	if (!strcmp(what, "admit")) { if (!post) reply_err(r->fd, 405, "use POST"); else home_admit(r, acct); return; }   /* (1.6.3 Part 25) */
	if (!strcmp(what, "rekey") || !strncmp(what, "rekey/", 6)) { rk_api(r, acct, what + 5, post); return; }   /* (1.6.4 Part 8, item 2) */
	if (!strcmp(what, "unlock")) {
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		const char *sq = qparam(r->query, "session"); int session = sq && !strcmp(sq, "1");
		unsigned char key[64]; const char *h = r->body ? r->body : "";
		if (r->blen < 128) { reply_err(r->fd, 400, "bad key"); return; }
		for (int i = 0; i < 64; i++) { int a = hexval(h[2 * i]), b = hexval(h[2 * i + 1]); if (a < 0 || b < 0) { explicit_bzero(key, sizeof key); reply_err(r->fd, 400, "bad key"); return; } key[i] = a << 4 | b; }
		explicit_bzero(r->body, r->blen);
		char err[200] = ""; int made = 0, st = home_unlock(acct, key, session, err, sizeof err, &made); explicit_bzero(key, sizeof key);
		if (st) { if (st == 403) health_add("vault", "an account's folder was not opened: the key did not match");
			if (st == 409 && strstr(err, "file key was replaced")) { rk_reply_replaced(r, acct, err); return; }   /* (1.6.4 Part 8: the new key's box, for the page) */
			reply_err(r->fd, st, err); return; }
		if (session) { fp_signed_in(acct); fsu_drive_owner_sync(); }   /* (1.6.3 Part 2: the sign-in, with the password: a finger may unlock from now on; 1.6.4 Part 20: the drives mounted for it) */
		/* stage 4: "made" when the folder is new (the desktop then fills it from a restored backup, if it has one) */
		{ int rt = home_root_fd(acct); if (rt >= 0) { rec_sweep(rt); close(rt); } }   /* 1.5.7: recovered items older than 7 days */
		reply_ok(r->fd, made ? "made" : "unlocked"); return;
	}
	/* (1.6.3 Part 25) everything below names the account's folder: the session's own, nobody signed in, or let through by an
	   administrator's answer (t=, taken once; a used or wrong one is refused even where the session would have been enough) */
	{ const char *t = qparam(r->query, "t");
	  if (t && *t) { if (!home_ticket_take(acct, t)) { health_add("security", "an administrator's answer for the folder of %.80s was not accepted (used, out of date or wrong)", acct); reply_err(r->fd, 403, "the administrator's permission was not accepted: ask for it again"); return; } }
	  else if (!home_mine(acct)) { reply_err(r->fd, 403, "another account's folder"); return; } }
	if (!strcmp(what, "lock")) {
		if (!post) { reply_err(r->fd, 400, "use POST"); return; }
		home_admit_end(acct);   /* (1.6.3 Part 25: an administrator's permission ends with the folder's lock) */
		int busy = 0, st = home_lock(acct, &busy); fsu_drive_owner_sync();   /* (1.6.4 Part 20: its internal drives closed, the others the desktop's again) */
		if (st == 404) { reply_ok(r->fd, "not open"); return; }
		if (st) { reply_err(r->fd, 500, "the folder could not be locked"); return; }
		reply_ok(r->fd, busy ? "locked; some files were still open and stay readable until they are closed" : "locked"); return;
	}
	if (!home_unlocked(acct)) { reply_err(r->fd, 423, "the account's folder is locked"); return; }
	int root = home_root_fd(acct); if (root < 0) { reply_err(r->fd, 404, "no folder for that account"); return; }
	char p1[4096], p2[4096];
	{ const char *a = qparam(r->query, "path"); snprintf(p1, sizeof p1, "%s", a ? a : ""); }
	if (!home_rel_ok(p1)) { close(root); reply_err(r->fd, 400, "bad path"); return; }
	if (home_refused(r, p1, !strcmp(what, "write"))) { close(root); return; }   /* (1.6.5 Part 18, item 1 h: whatever is asked of path=) */
	if (!strcmp(what, "tree") || !strcmp(what, "list")) {
		const char *nd = qparam(r->query, "nodot");   /* (1.6.4: the page's own walks: names that start with a dot left out) */
		const char *pa = qparam(r->query, "part"); int part = !pa ? 0 : !strcmp(pa, "first") ? 1 : !strcmp(pa, "rest") ? 2 : -1;
		if (part < 0 || (part && (*p1 || strcmp(what, "tree")))) { close(root); reply_err(r->fd, 400, "part is first or rest, of the whole folder's tree"); return; }
		int nodot = nd && !strcmp(nd, "1");
		/* (the rest, kept: the page's own walk, nodot) */
		if (part == 2 && nodot) { size_t L = 0; char *t = home_tc_get(acct, &L); if (t) { close(root); str s = { .b = t, .n = L, .cap = L + 1 }; reply_json(r->fd, &s); return; } }
		int d = home_open_dir(root, p1); close(root);
		if (d < 0) { reply_err(r->fd, 404, "no such folder"); return; }
		str s = {0}; int n = 0; sadd(&s, "{\"ok\":true,\"items\":[");
		home_part = part; int over = home_walk_json2(d, p1, &s, &n, HOME_TREE_LIM, !strcmp(what, "tree"), nodot); home_part = 0;
		long all = over && !strcmp(what, "list") ? home_count(d, nodot) : 0; close(d);
		sadd(&s, "],\"more\":%s", over ? "true" : "false"); if (all > 0) sadd(&s, ",\"total\":%ld", all);
		sadd(&s, "}");
		if (part == 2 && nodot && s.b) home_tc_put(acct, s.b, s.n);
		reply_json(r->fd, &s); return;
	}
	/* (anything else asked of the folder may change it: the kept walk goes) */
	if (strcmp(what, "stat") && strcmp(what, "read") && strcmp(what, "link")) home_tc_changed(acct);
	if (!strcmp(what, "stat") || !strcmp(what, "read")) {
		if (!*p1) { close(root); reply_err(r->fd, 400, "no file"); return; }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 0); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "not found"); return; }
		struct stat st; if (fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW) || (!S_ISREG(st.st_mode) && !S_ISDIR(st.st_mode))) { close(pf); reply_err(r->fd, 404, "not found"); return; }
		if (!strcmp(what, "stat")) { str s = {0}; int n = 0; sadd(&s, "{\"ok\":true,\"item\":"); home_entry_json(&s, &n, p1, &st); sadd(&s, "}"); close(pf); reply_json(r->fd, &s); return; }
		if (S_ISDIR(st.st_mode)) { close(pf); reply_err(r->fd, 400, "that is a folder"); return; }
		int f = openat(pf, last, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); close(pf);
		if (f < 0) { reply_err(r->fd, 404, "not found"); return; }
		serve_fd_as(r, f, last, 1); return;
	}
	if (!strcmp(what, "hash")) {
		/* 1.5.6: SHA-256 of a file in the account's folder, for File Explorer's Find duplicates (read in place,
		   through the folder's own descriptor, as read is) */
		if (!*p1) { close(root); reply_err(r->fd, 400, "no file"); return; }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 0); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "not found"); return; }
		int f = openat(pf, last, O_RDONLY | O_NOFOLLOW); close(pf);
		struct stat st; if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode)) { if (f >= 0) close(f); reply_err(r->fd, 404, "not found"); return; }
		char cmd[64]; snprintf(cmd, sizeof cmd, "sha256sum </proc/self/fd/%d 2>/dev/null", f);
		char *h = run_out(cmd); close(f);
		if (!h || strlen(h) < 64) { free(h); reply_err(r->fd, 500, "could not read the file"); return; }
		h[64] = 0; for (int i = 0; i < 64; i++) if (!isxdigit((unsigned char)h[i])) { free(h); reply_err(r->fd, 500, "could not read the file"); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"sha256\":\"%s\",\"size\":%lld}", h, (long long)st.st_size); free(h); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "link")) {
		/* stage 2: a link (/dlf/<id>, as Downloads' files have) for <video>, <img> and the PDF viewer. It holds the
		   account and the path, not a resolved path: each request walks the folder again (home_serve_link), so a link
		   a Linux app puts in place of the file afterwards still leads nowhere */
		if (!*p1) { close(root); reply_err(r->fd, 400, "no file"); return; }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 0); close(root);
		struct stat st; if (pf < 0 || fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW) || !S_ISREG(st.st_mode)) { if (pf >= 0) close(pf); reply_err(r->fd, 404, "not found"); return; }
		close(pf);
		unsigned char rb[16]; char id[33]; int rf = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
		if (rf < 0 || read(rf, rb, 16) != 16) { if (rf >= 0) close(rf); reply_err(r->fd, 500, "no randomness"); return; }
		close(rf); for (int i = 0; i < 16; i++) sprintf(id + i * 2, "%02x", rb[i]);
		mkdir(RUN "/dlf", 0700);
		char lf[128]; snprintf(lf, sizeof lf, RUN "/dlf/%s", id);
		size_t L = strlen(acct) + strlen(p1) + 16; char *c = malloc(L); snprintf(c, L, "home:%s:%s\n", acct, p1); write_str(lf, c); free(c);
		str s = {0}; sadd(&s, "{\"ok\":true,\"url\":\"/dlf/%s\"}", id); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "recovered")) {   /* 1.5.7: [{"id","at","why","from","name","d","s"}], newest first */
		rec_sweep(root);
		int rd = openat(root, REC_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(root);
		str s = {0}; int n = 0; sadd(&s, "{\"ok\":true,\"days\":%d,\"items\":[", REC_DAYS);
		if (rd >= 0) {
			int d2 = dup(rd); DIR *d = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e; char ids[256][48]; int k = 0;
			while (d && (e = readdir(d)) && k < 256) if (rec_id_ok(e->d_name)) snprintf(ids[k++], 48, "%s", e->d_name);
			if (d) closedir(d); else if (d2 >= 0) close(d2);
			for (int i = 0; i < k; i++) for (int j = i + 1; j < k; j++) if (atoll(ids[j]) > atoll(ids[i])) { char t[48]; memcpy(t, ids[i], 48); memcpy(ids[i], ids[j], 48); memcpy(ids[j], t, 48); }
			for (int i = 0; i < k; i++) {
				char nm[256], from[4096], why[200]; if (rec_read(rd, ids[i], nm, sizeof nm, from, sizeof from, why, sizeof why)) continue;
				int sd = openat(rd, ids[i], O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat st; int isd = 0; long long by = 0;
				if (sd >= 0) { if (!fstatat(sd, nm, &st, AT_SYMLINK_NOFOLLOW)) isd = S_ISDIR(st.st_mode); by = rec_bytes(sd, nm); close(sd); }
				sadd(&s, "%s{\"id\":", n++ ? "," : ""); sjson(&s, ids[i]); sadd(&s, ",\"at\":%lld,\"why\":", atoll(ids[i])); sjson(&s, why);
				sadd(&s, ",\"from\":"); sjson(&s, from); sadd(&s, ",\"name\":"); sjson(&s, nm); sadd(&s, ",\"d\":%d,\"s\":%lld}", isd, by);
			}
			close(rd);
		}
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (!post) { close(root); reply_err(r->fd, 400, "use POST"); return; }
	if (!strcmp(what, "restore") || !strcmp(what, "forget")) {   /* 1.5.7: a recovered item back where it was, or deleted now */
		const char *id = qparam(r->query, "id");
		if (!rec_id_ok(id)) { close(root); reply_err(r->fd, 400, "bad id"); return; }
		int rd = openat(root, REC_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		char nm[256], from[4096], why[200];
		if (rd < 0 || rec_read(rd, id, nm, sizeof nm, from, sizeof from, why, sizeof why)) { if (rd >= 0) close(rd); close(root); reply_err(r->fd, 404, "it is no longer there"); return; }
		/* (1.6.5: its record is a file in the account's folder, which a program of the account's may write: never to a locked place, nor a
		   secret's own file out under another name) */
		if (strcmp(what, "forget") && (home_refused(r, from, 1) || home_refused(r, nm, 0))) { close(rd); close(root); return; }
		if (!strcmp(what, "forget")) { int rc = home_rm_at(rd, id); close(rd); close(root); if (rc) { reply_err(r->fd, 500, "it could not all be deleted"); return; } reply_ok(r->fd, "deleted"); return; }
		char last[256]; int pf = home_parent(root, from, last, sizeof last, 1);
		if (pf < 0) { close(rd); close(root); reply_err(r->fd, 409, "the folder it was in cannot be made again"); return; }
		char t[300]; snprintf(t, sizeof t, "%s", last); size_t l = strlen(last);
		for (int k = 2; dl_name_taken(pf, t) && k < 1000; k++) { const char *dot = strrchr(last, '.'); if (!dot || dot == last) dot = last + l; snprintf(t, sizeof t, "%.*s (%d)%s", (int)(dot - last), last, k, dot); }
		int sd = openat(rd, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		int rc = sd < 0 ? -1 : renameat(sd, nm, pf, t); if (sd >= 0) close(sd);
		if (!rc) home_rm_at(rd, id);
		close(pf); close(rd);
		if (rc) { close(root); reply_err(r->fd, 500, "it could not be put back"); return; }
		char where[4400]; size_t pl = strlen(from) - l; snprintf(where, sizeof where, "%.*s%s", (int)pl, from, t);
		close(root); str s = {0}; sadd(&s, "{\"ok\":true,\"path\":"); sjson(&s, where); sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "append")) {
		/* 1.5.7: the desktop's Event Viewer events, kept in the account's folder (.rudolf/events.log); only a .log
		   file directly in .rudolf, a line or a few at a time, kept to 256 KiB and the one before it (.1) */
		size_t pl = strlen(p1);
		if (strncmp(p1, ".rudolf/", 8) || strchr(p1 + 8, '/') || pl < 13 || pl > 60 || strcmp(p1 + pl - 4, ".log") || p1[8] == '.') { close(root); reply_err(r->fd, 400, "only .rudolf/*.log"); return; }
		if (r->blen > 16384) { close(root); reply_err(r->fd, 413, "too long"); return; }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 1); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "the folder is not there"); return; }
		struct stat st;
		if (!fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW)) {
			if (!S_ISREG(st.st_mode)) { close(pf); reply_err(r->fd, 409, "not a file"); return; }
			if (st.st_size > 262144) { char old1[300]; snprintf(old1, sizeof old1, "%s.1", last); renameat(pf, last, pf, old1); }
		}
		int f = openat(pf, last, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0600);
		if (f < 0) { close(pf); reply_err(r->fd, 500, "could not open the log"); return; }
		if (fchown(f, home_uid, home_uid)) {}
		int bad = r->blen && write(f, r->body, r->blen) != (ssize_t)r->blen;
		if (!bad && r->blen && r->body[r->blen - 1] != '\n') bad = write(f, "\n", 1) != 1;
		close(f); close(pf);
		if (bad) { reply_err(r->fd, 507, "could not write"); return; }
		reply_ok(r->fd, "ok"); return;
	}
	if (!strcmp(what, "write")) {
		if (!*p1) { close(root); reply_err(r->fd, 400, "no file"); return; }
		char base[80] = ""; int mk = 0, part = 0, fin = 0;
		{ const char *a = qparam(r->query, "base"); snprintf(base, sizeof base, "%s", a ? a : ""); }
		{ const char *a = qparam(r->query, "mkdirs"); mk = a && !strcmp(a, "1"); }
		{ const char *a = qparam(r->query, "part"); part = a && !strcmp(a, "1"); }
		{ const char *a = qparam(r->query, "final"); fin = a && !strcmp(a, "1"); }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, mk); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "the folder is not there"); return; }
		char v[80] = "", err[200] = ""; int st = home_write_at(pf, last, r->body, r->blen, part, fin, base, v, sizeof v, err, sizeof err); close(pf);
		if (st == 409) { str s = {0}; sadd(&s, "{\"ok\":false,\"conflict\":true,\"error\":"); sjson(&s, err); sadd(&s, ",\"v\":"); sjson(&s, v); sadd(&s, "}"); reply(r->fd, 409, "application/json", s.b, s.n, NULL); free(s.b); return; }
		if (st) { reply_err(r->fd, st, err); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"v\":"); sjson(&s, v); sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "adopt")) {
		/* stage 2: a large download (kept in Downloads, /home/rudolf/Downloads[/.accounts/<this account>]/name) moves
		   into the account's folder; across the vault's encryption a rename is refused (EXDEV), so it is copied */
		char from[1024]; { const char *a = qparam(r->query, "from"); snprintf(from, sizeof from, "%s", a ? a : ""); }
		{ const char *a = qparam(r->query, "to"); snprintf(p2, sizeof p2, "%s", a ? a : ""); }
		{ char fb[1024]; const char *f2 = dl_in(from, fb, sizeof fb); if (f2 != from) snprintf(from, sizeof from, "%s", fb); }
		/* the account's downloads folder is its id in lower case (the desktop's dlAcct()); QEMU t156: uQppGToP7's
		   large download was refused as "bad path", and the whole move with it */
		char lac[80]; size_t li = 0; for (; acct[li] && li < sizeof lac - 1; li++) lac[li] = tolower((unsigned char)acct[li]); lac[li] = 0;
		char mine[200]; snprintf(mine, sizeof mine, "%s/%s/", DLACCTS, lac);
		size_t lh = strlen(DLHOME); int top = !strncmp(from, DLHOME, lh) && from[lh] == '/' && !strchr(from + lh + 1, '/');
		if (!dl_path_ok(from) || !(top || !strncmp(from, mine, strlen(mine))) || !*p2 || !home_rel_ok(p2)) { close(root); reply_err(r->fd, 400, "bad path"); return; }
		if (home_refused(r, p2, 1)) { close(root); return; }
		struct stat fs1; if (lstat(from, &fs1) || !S_ISREG(fs1.st_mode)) { close(root); reply_err(r->fd, 404, "the download is not there"); return; }
		char last[256]; int pf = home_parent(root, p2, last, sizeof last, 1); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "the folder is not there"); return; }
		struct stat st; if (!fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW)) home_rm_at(pf, last);
		const char *kq = qparam(r->query, "keep"); int keep = kq && !strcmp(kq, "1");
		int rc = keep ? -1 : renameat(AT_FDCWD, from, pf, last);
		if (keep) {   /* (1.6.4 Part 20, item 1) copied, the original left in place: the same checks as a move, nothing else reached */
			char dir[1024]; snprintf(dir, sizeof dir, "%s", from); char *sl = strrchr(dir, '/'); *sl = 0;
			int df = open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
			rc = df < 0 ? -1 : home_cp_at(df, sl + 1, pf, last);
			if (df >= 0) close(df);
		} else if (rc && errno == EXDEV) {
			char dir[1024]; snprintf(dir, sizeof dir, "%s", from); char *sl = strrchr(dir, '/'); *sl = 0;
			int df = open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
			rc = df < 0 ? -1 : home_cp_at(df, sl + 1, pf, last);
			if (!rc) unlinkat(df, sl + 1, 0);
			if (df >= 0) close(df);
		} else if (!rc) fchownat(pf, last, home_uid, home_uid, AT_SYMLINK_NOFOLLOW);
		int e = errno; char v[80] = "";
		if (!rc && !fstatat(pf, last, &st, AT_SYMLINK_NOFOLLOW)) home_ver(&st, v, sizeof v);
		close(pf);
		if (rc) { reply_err(r->fd, e == ENOSPC ? 507 : 500, e == ENOSPC ? "the disk is full" : keep ? "the download could not be copied" : "the download could not be moved"); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"v\":"); sjson(&s, v); sadd(&s, "}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "mkdir")) {
		if (!*p1) { close(root); reply_err(r->fd, 400, "no folder"); return; }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 1); close(root);
		if (pf < 0) { reply_err(r->fd, 404, "the folder is not there"); return; }
		int rc = mkdirat(pf, last, 0755); int e = errno; if (!rc) fchownat(pf, last, home_uid, home_uid, AT_SYMLINK_NOFOLLOW); close(pf);
		if (rc && e != EEXIST) { reply_err(r->fd, 500, strerror(e)); return; }
		reply_ok(r->fd, rc ? "already there" : "made"); return;
	}
	if (!strcmp(what, "delete")) {
		if (!*p1) { close(root); reply_err(r->fd, 400, "the account's folder itself cannot be deleted"); return; }
		{ const char *why = qparam(r->query, "recover"); int rec = why && *why && !strncmp(p1, REC_DIR, strlen(REC_DIR)) && (!p1[strlen(REC_DIR)] || p1[strlen(REC_DIR)] == '/');   /* (answered below) */
		  if (!rec && home_refused(r, p1, 1)) { close(root); return; } }
		/* 1.5.7: recover=WHY (a deletion no person asked for): kept in .Recovered for 7 days instead */
		{ const char *why = qparam(r->query, "recover");
		  if (why && *why) { char w[60]; size_t i = 0; for (; why[i] && i < sizeof w - 1; i++) w[i] = isalnum((unsigned char)why[i]) || strchr(" -_.,", why[i]) ? why[i] : ' '; w[i] = 0;
		    if (!strncmp(p1, REC_DIR, strlen(REC_DIR)) && (!p1[strlen(REC_DIR)] || p1[strlen(REC_DIR)] == '/')) { close(root); reply_err(r->fd, 400, "already recovered"); return; }
		    int rc = rec_put(root, p1, w); int e = errno; close(root);
		    if (rc && e == ENOENT) { reply_ok(r->fd, "not there"); return; }
		    if (rc) { reply_err(r->fd, 500, "it could not be kept"); return; }
		    reply_ok(r->fd, "recovered"); return; } }
		char last[256]; int pf = home_parent(root, p1, last, sizeof last, 0); close(root);
		if (pf < 0) { reply_ok(r->fd, "not there"); return; }
		int rc = home_rm_at(pf, last); close(pf);
		if (rc) { reply_err(r->fd, 500, "it could not all be deleted"); return; }
		reply_ok(r->fd, "deleted"); return;
	}
	if (!strcmp(what, "rename") || !strcmp(what, "copy")) {
		{ const char *a = qparam(r->query, "from"); snprintf(p1, sizeof p1, "%s", a ? a : ""); }
		{ const char *a = qparam(r->query, "to"); snprintf(p2, sizeof p2, "%s", a ? a : ""); }
		const char *rq = qparam(r->query, "replace"); int replace = rq && !strcmp(rq, "1");
		if (!*p1 || !*p2 || !home_rel_ok(p1) || !home_rel_ok(p2)) { close(root); reply_err(r->fd, 400, "bad path"); return; }
		if (home_refused(r, p1, 1) || home_refused(r, p2, 1)) { close(root); return; }
		size_t l1 = strlen(p1); if (!strncmp(p2, p1, l1) && (p2[l1] == '/' || !p2[l1])) { close(root); reply_err(r->fd, 400, "a folder cannot go inside itself"); return; }
		char a1[256], a2[256]; int f1 = home_parent(root, p1, a1, sizeof a1, 0), f2 = home_parent(root, p2, a2, sizeof a2, 1); close(root);
		if (f1 < 0 || f2 < 0) { if (f1 >= 0) close(f1); if (f2 >= 0) close(f2); reply_err(r->fd, 404, "not found"); return; }
		struct stat st; if (fstatat(f1, a1, &st, AT_SYMLINK_NOFOLLOW)) { close(f1); close(f2); reply_err(r->fd, 404, "not found"); return; }
		int exists = !fstatat(f2, a2, &st, AT_SYMLINK_NOFOLLOW);
		if (exists && !replace) { close(f1); close(f2); reply_err(r->fd, 409, "something with that name is already there"); return; }
		int rc;
		if (!strcmp(what, "rename")) { if (exists) home_rm_at(f2, a2); rc = replace ? renameat(f1, a1, f2, a2) : dl_renameat(f1, a1, f2, a2); }
		else { if (exists) home_rm_at(f2, a2); rc = home_cp_at(f1, a1, f2, a2); }
		int e = errno; close(f1); close(f2);
		if (rc && e == EEXIST && !replace && !strcmp(what, "rename")) { reply_err(r->fd, 409, "something with that name is already there"); return; }
		if (rc) { reply_err(r->fd, e == ENOSPC ? 507 : 500, e == ENOSPC ? "the disk is full" : strerror(e)); return; }
		reply_ok(r->fd, !strcmp(what, "rename") ? "renamed" : "copied"); return;
	}
	close(root); reply_err(r->fd, 404, "unknown request");
}

/* /dlf/<id> for a file in an account's folder ("home:<acct>:<path>"): the folder walked again, never a link followed */
static void home_serve_link(struct req *r, const char *spec)
{
	char acct[80]; const char *c = strchr(spec, ':');
	if (!c || (size_t)(c - spec) >= sizeof acct) { reply_err(r->fd, 404, "not found"); return; }
	memcpy(acct, spec, c - spec); acct[c - spec] = 0; const char *rel = c + 1;
	if (!home_acct_ok(acct) || !*rel || !home_rel_ok(rel) || !home_unlocked(acct) || !home_mine(acct) || fsu_home_locked(rel)) { reply_err(r->fd, 404, "not found"); return; }   /* (1.6.3 Part 25: home_mine) */
	int root = home_root_fd(acct); if (root < 0) { reply_err(r->fd, 404, "not found"); return; }
	char last[256]; int pf = home_parent(root, rel, last, sizeof last, 0); close(root);
	if (pf < 0) { reply_err(r->fd, 404, "not found"); return; }
	int f = openat(pf, last, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); close(pf);
	serve_fd_as(r, f, last, 1);
}

/* 1.5.6: once Downloads is the account's own for Linux apps, the top of the downloads store (Linux apps' Downloads
   until then) is out of sight. Until 1.5.6 the desktop kept a copy of the Linux owner's Downloads there, outside the
   account's encrypted folder: a copy with the same name and the same bytes as a file in the account's Downloads is
   deleted. Other files (what Linux apps saved there) move into the account's Downloads, under a free name, but only
   when this computer has one account folder: with several, whose they are cannot be known, and they stay. Partial
   downloads and hidden names (.incoming, .quarantine, .accounts) are left alone. Done here rather than in the
   desktop so that it is in rudolfd's log. */
static int dl_same_bytes(int da, const char *na, int db, const char *nb)
{
	int fa = openat(da, na, O_RDONLY | O_NOFOLLOW | O_CLOEXEC), fb = openat(db, nb, O_RDONLY | O_NOFOLLOW | O_CLOEXEC), same = fa >= 0 && fb >= 0;
	static char ba[65536], bb[65536];
	while (same) { ssize_t ka = read(fa, ba, sizeof ba), kb = ka > 0 ? read(fb, bb, (size_t)ka) : read(fb, bb, 1);
		if (ka < 0 || kb < 0 || ka != kb) { same = 0; break; } if (!ka) break; if (memcmp(ba, bb, (size_t)ka)) same = 0; }
	if (fa >= 0) close(fa); if (fb >= 0) close(fb); return same;
}
/* a name in dir, compared as the desktop does (C: ignores case) */
static int dl_name_taken(int dd, const char *n)
{
	int d2 = dup(dd); DIR *d = d2 >= 0 ? fdopendir(d2) : NULL; struct dirent *e; int yes = 0;
	if (!d) { if (d2 >= 0) close(d2); return 1; }
	rewinddir(d);   /* a dup shares the read position with dd: from the start each time */
	while (!yes && (e = readdir(d))) if (!strcasecmp(e->d_name, n)) yes = 1;
	closedir(d); return yes;
}
static void dl_store_tidy(const char *acct)
{
	char ad[600]; snprintf(ad, sizeof ad, "%s/%s/Downloads", home_root, acct);
	int sd = open(DLSTORE, O_RDONLY | O_DIRECTORY | O_CLOEXEC), dd = open(ad, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (sd < 0 || dd < 0) { if (sd >= 0) close(sd); if (dd >= 0) close(dd); return; }
	/* 1.6.4: one folder, not two: every file would be its own "copy". Never (dl_store_bind sees to it; this is the last guard) */
	struct stat sst, dst;
	if (fstat(sd, &sst) || fstat(dd, &dst) || (sst.st_dev == dst.st_dev && sst.st_ino == dst.st_ino)) {
		health_add("disk", "the downloads store was the account's own Downloads: nothing there was touched"); fprintf(stderr, "rudolfd: the downloads store is the account's own Downloads: not tidied\n");
		close(sd); close(dd); return; }
	int accounts = 0; { DIR *h = opendir(home_root); struct dirent *e; while (h && (e = readdir(h))) if (home_acct_ok(e->d_name)) accounts++; if (h) closedir(h); }
	int s2 = dup(sd); DIR *d = s2 >= 0 ? fdopendir(s2) : NULL; struct dirent *e; if (d) rewinddir(d); int same = 0, moved = 0, kept = 0, failed = 0;
	char names[256][256]; int nn = 0;   /* read first: the folder changes while files go */
	while (d && (e = readdir(d)) && nn < 256) { if (e->d_name[0] == '.') continue; snprintf(names[nn++], 256, "%s", e->d_name); }
	if (d) closedir(d); else if (s2 >= 0) close(s2);
	for (int i = 0; i < nn; i++) {
		const char *n = names[i]; size_t l = strlen(n); struct stat ss, ds;
		if (fstatat(sd, n, &ss, AT_SYMLINK_NOFOLLOW) || !S_ISREG(ss.st_mode)) continue;
		if (l > 11 && !strcmp(n + l - 11, ".crdownload")) continue;
		int has = !fstatat(dd, n, &ds, AT_SYMLINK_NOFOLLOW) && S_ISREG(ds.st_mode);
		if (has && ds.st_dev == ss.st_dev && ds.st_ino == ss.st_ino) { kept++; continue; }   /* (1.6.4: the file itself, not a copy) */
		if (has && ds.st_size == ss.st_size && dl_same_bytes(sd, n, dd, n)) {
			if (!unlinkat(sd, n, 0)) same++; else failed++;
			continue;
		}
		if (accounts != 1) { kept++; continue; }
		char t[300]; snprintf(t, sizeof t, "%s", n);
		for (int k = 2; dl_name_taken(dd, t) && k < 1000; k++) {
			const char *dot = strrchr(n, '.'); if (!dot || dot == n) dot = n + l;
			snprintf(t, sizeof t, "%.*s (%d)%s", (int)(dot - n), n, k, dot);
		}
		int rc = renameat(sd, n, dd, t);
		if (rc && errno == EXDEV) { rc = home_cp_at(sd, n, dd, t); if (!rc) unlinkat(sd, n, 0); }
		if (!rc) { fchownat(dd, t, home_uid, home_uid, AT_SYMLINK_NOFOLLOW); moved++; } else failed++;
	}
	/* an empty .accounts left in the account's Downloads by the second 1.5.6 beta (the store taken for the account's
	   folder): removed only while empty */
	{ int ac = openat(dd, ".accounts", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	  if (ac >= 0) { char lac[80]; size_t li = 0; for (; acct[li] && li < sizeof lac - 1; li++) lac[li] = tolower((unsigned char)acct[li]); lac[li] = 0;
	    unlinkat(ac, lac, AT_REMOVEDIR); close(ac); unlinkat(dd, ".accounts", AT_REMOVEDIR); } }
	/* 1.6.4: the store's hidden folders, made in the account's Downloads while it was taken for the store: only while empty */
	unlinkat(dd, ".incoming", AT_REMOVEDIR); unlinkat(dd, ".quarantine", AT_REMOVEDIR);
	close(sd); close(dd);
	if (same || moved || kept || failed)
		fprintf(stderr, "rudolfd: Downloads for Linux apps is %s's own now: %d copies at the top of the store deleted, %d files moved in, %d left (%d account folders), %d failed\n", acct, same, moved, kept, accounts, failed);
}

/* 1.5.6: /persist/accounts/<the signed-in account>/<a folder Linux apps see>/rest -> /home/rudolf/<folder>/rest (the
   binds; Downloads only while the downloads store has its own). 1 when it was rewritten. */
static int home_linux_path(const char *in, char *out, size_t n)
{
	if (!in || strncmp(in, home_root, strlen(home_root)) || in[strlen(home_root)] != '/' || strstr(in, "/../")) return 0;
	char *cur = slurp(HOME_SESSION, NULL); if (!cur) return 0; trim(cur);
	const char *a = in + strlen(home_root) + 1; size_t al = strlen(cur); int ok = 0;
	if (*cur && !strncmp(a, cur, al) && a[al] == '/') {
		const char *rest = a + al + 1;
		for (int i = 0; HOME_BIND[i] && !ok; i++) { size_t bl = strlen(HOME_BIND[i]);
			if (!strncmp(rest, HOME_BIND[i], bl) && rest[bl] == '/' && !home_bind_skip(i)) { snprintf(out, n, "/home/rudolf/%s", rest); ok = 1; } }
	}
	free(cur); return ok;
}
