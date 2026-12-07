/* (included by rudolfd.c after rudolfd-fprint.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 8,
 * item 2): a new file key for the signed-in account.
 *
 * Why. The account's file key (FK: 32 random bytes, acct50.js) is what its files' encryption comes from: the home folder's key is
 * HKDF-SHA-512(FK, "rudolf-os home folder", the account's id) (home56.js hdKeyHex), and that one fscrypt key opens the home folder
 * (PERSIST/accounts/ID), its Oracle folder (PERSIST/oracle/ID: rudolfd-home.inc oweb_open) and its fingerprints (PERSIST/fprint/ID:
 * rudolf-fprint.c). A new password only seals the same FK again (acRekey), so a copy of the disk still opens with an FK that was
 * once read (the development link's res/000700.json, 2026-12-03). This makes a new one. What the FK seals, listed from the code:
 * docs/plan-1.6.4.md Part 8, item 1.
 *
 *   GET  home/rekey?acct=ID          {"state":"none"|"new"|"committed","bytes","free","need","pb"?}: whether a change is waiting, and
 *                                    the space it needs (the three folders' blocks, and what is free beside them). The signed-in
 *                                    account's own, or anyone at the sign-in screen (nobody signed in: the page asks it before the
 *                                    folder is opened, and "pb" is then the new key's password box, already in the account's record)
 *   POST home/rekey?acct=ID          body {"n","p","k"?}: the account's own name and password (and, when it has security keys that
 *                                    are required, "k": true to wait 30 s for a touch; 401 {"need":"key"} until then). Checked as
 *                                    the sign-in checks them (dfido_pw: wrong ones counted). Answers {"fk": the new key (hex),
 *                                    "pb": the new key sealed with the password's key, {iv, ct} as acEnc makes them, or null when
 *                                    the account keeps no password copy (keys required), "bytes", "free"}
 *   POST home/rekey/commit?acct=ID   the page has kept "pb" as the account's "fk" (rudolfd sees it in the storage copy, LSFILE)
 *                                    and taken its administrators' copies away: from now on the new key is the account's. The
 *                                    security keys' record gets the new key's box ("fk", sealed with the same keys' secret)
 *   POST home/rekey/cancel?acct=ID   before commit only: the change is dropped
 * Only the signed-in account, for itself (dlz_sess): never Guest, never an administrator for another account (the files of an
 * account that is not signed in are not open, and its own password is not the administrator's to give), never an account whose
 * files are not on the disk yet (a.disk).
 *
 * What it does, and when (docs/plan-1.6.4.md Part 8, item 2, steps a to e):
 *   a. here, at POST home/rekey: a new random FK (32 bytes, getrandom). The old one is opened here from the account's own copies
 *      with the password (its "fk" box, or the security keys' record and a touch when keys are required), never taken from the
 *      page, and checked to be the one the home folder's policy names (the drives helper's home-usage: the folder's key
 *      identifier). Free space is checked first: as much as the three folders hold, and 64 MB more. Then the journal (below).
 *   b, e. at the account's next sign-in (home_unlock with its session, before anything of the account runs: no program of the
 *      account, no Linux user's session, no Oracle window has a file open), never while it is signed in: for each of the three
 *      folders, a new one beside it (.rk-ID) with the new key's policy, the files copied in as root with their owners, modes,
 *      times, extended attributes, symbolic and hard links (sparse files kept sparse; device files and sockets left out and
 *      said), then the two swapped in one step (renameat2 RENAME_EXCHANGE), the old one deleted, and once all three are done the
 *      old key taken out of the kernel.
 *   c, d. the page's records and copies: the page seals the new FK for the administrators (acWrapAll, ECDH: the page's code) and
 *      takes the old copies away, and keeps "pb" as the password's copy; the security keys' copy is sealed here (above). The
 *      page's records sealed with the FK itself (the "home:" record of C:'s files, kept 7 days after a move to the disk) are
 *      sealed again by the page (desktop/rekey64.js).
 * The journal: PERSIST/etc/rekey/ID (rudolfd's, 0600; its folder 0700): {"v":1,"state","old","new","ko","pb","fw","t"}: the old
 * and new keys' identifiers (not secret: the kernel shows them), "ko" the old fscrypt key sealed with a key made from the new
 * one (so whoever brings the new key can open the old folder to copy it, and nobody else: the old key is the leaked one, the new
 * one is never written down unsealed, and nothing here opens with the old key), "pb" (the password's box, as the account's
 * record has it) and "fw" (the security keys' box) of the new FK. No value in it opens anything without the password, a key or
 * the new FK.
 * A stop (power cut, a crash) at any point leaves one of these, and the next sign-in settles it, never mixing the two keys:
 *   - before commit (state "new"): the old key arrives (the page never kept the new box): the change is dropped, the .rk-
 *     folders deleted, and the account opens as before. Promoted to "committed" when the storage copy's "fk" is "pb" already,
 *     or the keys' record's is "fw" (the page or commit got that far: rk_promote);
 *   - committed, the new key arrives: the move is done (or finished: a folder whose policy is the new key's already is not
 *     copied again; a half-made .rk- folder is made again), then the journal removed. If it cannot be done now (too little
 *     space after all, an error), the account opens its old folder with the old key ("ko") for this session, and it is tried
 *     again at the next sign-in: nothing is lost either way;
 *   - committed, the old key arrives (a record put back from before): 409 with "pb", and the page keeps it and signs in again.
 * System health records each step, with no value in it ("account"). */
#define REKEY_DIR_DEF PERSIST "/etc/rekey"
static char rk_dir[256] = REKEY_DIR_DEF;
#define RK_SPARE (64LL << 20)
typedef struct { int committed; uint8_t oldid[16], newid[16]; uint8_t ko[12 + 64 + 16]; int kol; char pb[512]; uint8_t fw[12 + 64 + 16]; int fwl; long long t; } rkj;
/* the fscrypt v2 key identifier the kernel gives a 64-byte key (fs/crypto/keyring.c): HKDF-SHA-512 with no salt, info "fscrypt\0"
   and the context byte HKDF_CONTEXT_KEY_IDENTIFIER (1); the first 16 bytes */
static void rk_keyid(const uint8_t key[64], uint8_t id[16])
{
	uint8_t prk[64], t[64]; static const uint8_t info[10] = { 'f', 's', 'c', 'r', 'y', 'p', 't', 0, 1, 1 };
	dhmac512((const uint8_t *)"", 0, key, 64, prk); dhmac512(prk, 64, info, sizeof info, t); memcpy(id, t, 16);
	explicit_bzero(prk, sizeof prk); explicit_bzero(t, sizeof t);
}
/* the account's fscrypt key from its file key (home56.js hdKeyHex; rudolfd-desktop.inc's native sign-in) */
static void rk_homekey(const uint8_t *fk, int fl, const char *acct, uint8_t key[64]) { dhkdf512(fk, (size_t)fl, "rudolf-os home folder", acct, key); }
/* the key that seals "ko" in the journal: made from the NEW fscrypt key */
static void rk_kek(const uint8_t key[64], const char *acct, uint8_t k[32]) { dhkdf256(key, 64, "rudolf-os new file key v1", acct, k); }
static void rk_path(const char *acct, char *p, size_t n) { snprintf(p, n, "%s/%s", rk_dir, acct); }
static int rk_hexid(const char *h, uint8_t id[16])
{
	if (!h || strlen(h) != 32) return -1;
	for (int i = 0; i < 16; i++) { int a = hexval(h[2 * i]), b = hexval(h[2 * i + 1]); if (a < 0 || b < 0) return -1; id[i] = (uint8_t)(a << 4 | b); }
	return 0;
}
/* 1: the journal of ACCT read; 0: none; -1: there but not readable */
static int rk_read(const char *acct, rkj *J)
{
	memset(J, 0, sizeof *J); if (!home_acct_ok(acct)) return 0;
	char p[400]; rk_path(acct, p, sizeof p); char *t = slurp(p, NULL); if (!t) return 0;
	char *st = dj_str(dj_get(t, "state")), *o = dj_str(dj_get(t, "old")), *nw = dj_str(dj_get(t, "new")), *ko = dj_str(dj_get(t, "ko")), *fw = dj_str(dj_get(t, "fw"));
	const char *pb = dj_get(t, "pb");
	int bad = !st || (strcmp(st, "new") && strcmp(st, "committed")) || rk_hexid(o, J->oldid) || rk_hexid(nw, J->newid) || !ko;
	if (!bad) { J->committed = !strcmp(st, "committed"); J->kol = db64d(ko, J->ko, sizeof J->ko); if (J->kol != 12 + 64 + 16) bad = 1; }
	if (!bad && fw && *fw) { J->fwl = db64d(fw, J->fw, sizeof J->fw); if (J->fwl < 28) bad = 1; }
	if (!bad && pb && *dj_ws(pb) == '{') {
		char *iv = dj_str(dj_get(pb, "iv")), *ct = dj_str(dj_get(pb, "ct"));
		if (!iv || !ct || strlen(iv) + strlen(ct) > 300) bad = 1; else snprintf(J->pb, sizeof J->pb, "{\"iv\":\"%.60s\",\"ct\":\"%.400s\"}", iv, ct);
		free(iv); free(ct);
	}
	J->t = (long long)dj_num(dj_get(t, "t"), 0);
	free(st); free(o); free(nw); free(ko); free(fw); explicit_bzero(t, strlen(t)); free(t);
	if (bad) { health_add("account", "the journal of a new file key for the account %.80s is not readable: it was left as it is", acct); memset(J, 0, sizeof *J); return -1; }
	return 1;
}
static int rk_write(const char *acct, const rkj *J)
{
	if (mkdir(rk_dir, 0700) && errno != EEXIST) return -1; chmod(rk_dir, 0700);
	char p[400], tp[420], h1[33], h2[33]; rk_path(acct, p, sizeof p); snprintf(tp, sizeof tp, "%s.%ld.tmp", p, (long)getpid());
	dhex(J->oldid, 16, h1); dhex(J->newid, 16, h2);
	str o = {0}; sadd(&o, "{\"v\":1,\"state\":\"%s\",\"old\":\"%s\",\"new\":\"%s\",\"ko\":\"", J->committed ? "committed" : "new", h1, h2); b64(&o, J->ko, (size_t)J->kol);
	sadd(&o, "\",\"pb\":%s,\"fw\":\"", J->pb[0] ? J->pb : "null"); if (J->fwl > 0) b64(&o, J->fw, (size_t)J->fwl); sadd(&o, "\",\"t\":%lld}\n", J->t);
	int f = open(tp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600), ok = f >= 0 && write(f, o.b, o.n) == (ssize_t)o.n && !fsync(f);
	if (f >= 0) close(f); explicit_bzero(o.b, o.n); free(o.b);
	if (!ok || rename(tp, p)) { unlink(tp); return -1; }
	{ int d = open(rk_dir, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (d >= 0) { fsync(d); close(d); } }
	return 0;
}
static void rk_drop(const char *acct) { char p[400]; rk_path(acct, p, sizeof p); unlink(p); int d = open(rk_dir, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (d >= 0) { fsync(d); close(d); } }

/* ------------------------------------------------------------------ the three folders under the account's key */
static void fpr_root(char *o, size_t n) { snprintf(o, n, "%s", home_root); char *sl = strrchr(o, '/'); if (sl && sl != o) snprintf(sl + 1, n - (size_t)(sl + 1 - o), "fprint"); else snprintf(o, n, PERSIST "/fprint"); }
static void rk_root(int i, char *o, size_t n) { if (i == 0) snprintf(o, n, "%s", home_root); else if (i == 1) oweb_root(o, n); else fpr_root(o, n); }
static const char *const RK_WHAT[] = { "files", "websites", "fingerprints" };
static long long rk_blocks_at(int dfd, int depth)
{
	long long s = 0; int c2 = dup(dfd); DIR *d = c2 < 0 ? NULL : fdopendir(c2); struct dirent *de; if (d) rewinddir(d);   /* (a dup shares the offset: from the start) */
	if (!d) { if (c2 >= 0) close(c2); return 0; }
	while ((de = readdir(d))) {
		if (!strcmp(de->d_name, ".") || !strcmp(de->d_name, "..")) continue;
		struct stat st; if (fstatat(dfd, de->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue;
		s += (long long)st.st_blocks * 512;
		if (S_ISDIR(st.st_mode) && depth < 256) { int c = openat(dfd, de->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c >= 0) { s += rk_blocks_at(c, depth + 1); close(c); } }
	}
	closedir(d); return s;
}
/* (as root: drives-home's "usage", or rudolfd itself where it does the folders' work) the three folders' blocks, and the home
   folder's key identifier: 0, or -1 (no folder, or not encrypted) */
static int rk_usage_local(const char *acct, long long *bytes, uint8_t id[16])
{
	*bytes = 0; if (!home_acct_ok(acct)) return -1;
	int d = home_root_fd(acct); if (d < 0) return -1;
	int p = home_policy_id(d, id); close(d); if (p != 1) return -1;
	for (int i = 0; i < 3; i++) {
		char r[300]; rk_root(i, r, sizeof r); int rfd = open(r, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) continue;
		int a = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(rfd); if (a < 0) continue;
		*bytes += rk_blocks_at(a, 0) + 4096; close(a);
	}
	return 0;
}
static int rk_usage(const char *acct, long long *bytes, uint8_t id[16])
{
	if (!root_home_fwd()) return rk_usage_local(acct, bytes, id);
	const char *av[] = { "drives", "home-usage", acct, NULL }; char o[200];
	int st = root_home_ask(av, NULL, 0, o, sizeof o); char hx[40] = "";
	if (st || sscanf(o, "%lld %39s", bytes, hx) != 2 || rk_hexid(hx, id)) return -1;
	return 0;
}
static long long rk_free(void) { struct statvfs v; return statvfs(home_root, &v) ? -1 : (long long)v.f_bavail * (long long)v.f_frsize; }

/* the copy, as root: every entry of S into D (D made empty, with the new key's policy), never following a link; by descriptor all
   the way. Hard links: the second name of a file already copied is linked to its copy (HL: what was copied, by device and inode). */
typedef struct { dev_t dev; ino_t ino; char rel[600]; } rkhl;
typedef struct { int root; rkhl *hl; int nhl, cap; int skipped; char err[200]; } rkcp;
static void rk_xattrs(int sf, int df)
{
	char names[8192]; ssize_t n = flistxattr(sf, names, sizeof names); if (n <= 0) return;
	for (char *k = names; k < names + n; k += strlen(k) + 1) {
		if (strncmp(k, "user.", 5) && strncmp(k, "trusted.", 8) && strncmp(k, "security.", 9)) continue;   /* (not the encryption's own) */
		char v[65536]; ssize_t vl = fgetxattr(sf, k, v, sizeof v); if (vl >= 0) fsetxattr(df, k, v, (size_t)vl, 0);
	}
}
static int rk_copy_data(int sf, int df, off_t size)
{
	static char buf[1 << 20]; off_t pos = 0;
	while (pos < size) {
		off_t ds = lseek(sf, pos, SEEK_DATA); if (ds < 0) { if (errno == ENXIO) break; ds = pos; }
		off_t he = lseek(sf, ds, SEEK_HOLE); if (he < 0) he = size;
		if (lseek(sf, ds, SEEK_SET) < 0 || lseek(df, ds, SEEK_SET) < 0) return -1;
		for (off_t at = ds; at < he; ) {
			size_t want = (size_t)(he - at < (off_t)sizeof buf ? he - at : (off_t)sizeof buf);
			ssize_t r = read(sf, buf, want); if (r < 0) { if (errno == EINTR) continue; return -1; } if (!r) break;
			for (ssize_t w = 0; w < r; ) { ssize_t k = write(df, buf + w, (size_t)(r - w)); if (k < 0) { if (errno == EINTR) continue; return -1; } w += k; }
			at += r;
		}
		pos = he;
	}
	return ftruncate(df, size);
}
static int rk_copy_dir(rkcp *C, int sd, int dd, const char *rel, int depth)
{
	if (depth > 256) { snprintf(C->err, sizeof C->err, "folders nested too deep"); return -1; }
	int c2 = dup(sd); DIR *d = c2 < 0 ? NULL : fdopendir(c2); struct dirent *de; int rc = 0; if (d) rewinddir(d);   /* (from the start: the descriptor was read before) */
	if (!d) { if (c2 >= 0) close(c2); snprintf(C->err, sizeof C->err, "a folder could not be read (%s)", strerror(errno)); return -1; }
	while (!rc && (de = readdir(d))) {
		const char *nm = de->d_name; if (!strcmp(nm, ".") || !strcmp(nm, "..")) continue;
		char r2[600]; snprintf(r2, sizeof r2, "%s%s%s", rel, *rel ? "/" : "", nm);
		struct stat st; if (fstatat(sd, nm, &st, AT_SYMLINK_NOFOLLOW)) { snprintf(C->err, sizeof C->err, "an item could not be read (%s)", strerror(errno)); rc = -1; break; }
		struct timespec ts[2] = { st.st_atim, st.st_mtim };
		if (S_ISDIR(st.st_mode)) {
			if (mkdirat(dd, nm, 0700)) { snprintf(C->err, sizeof C->err, "a folder could not be made (%s)", strerror(errno)); rc = -1; break; }
			int s2 = openat(sd, nm, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC), d2 = openat(dd, nm, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
			if (s2 < 0 || d2 < 0) { if (s2 >= 0) close(s2); if (d2 >= 0) close(d2); snprintf(C->err, sizeof C->err, "a folder could not be opened (%s)", strerror(errno)); rc = -1; break; }
			rc = rk_copy_dir(C, s2, d2, r2, depth + 1);
			if (!rc) { rk_xattrs(s2, d2); if (fchown(d2, st.st_uid, st.st_gid) || fchmod(d2, st.st_mode & 07777) || futimens(d2, ts)) { snprintf(C->err, sizeof C->err, "a folder's owner, mode or times could not be kept (%s)", strerror(errno)); rc = -1; } }
			close(s2); close(d2);
		} else if (S_ISREG(st.st_mode)) {
			int linked = 0;
			if (st.st_nlink > 1) for (int i = 0; i < C->nhl; i++) if (C->hl[i].dev == st.st_dev && C->hl[i].ino == st.st_ino) {
				if (linkat(C->root, C->hl[i].rel, dd, nm, 0)) { snprintf(C->err, sizeof C->err, "a hard link could not be made (%s)", strerror(errno)); rc = -1; }
				linked = 1; break; }
			if (linked) continue;
			int sf = openat(sd, nm, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NOCTTY | O_NONBLOCK);
			int df = sf < 0 ? -1 : openat(dd, nm, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
			struct stat s2; if (sf >= 0 && (fstat(sf, &s2) || s2.st_ino != st.st_ino || !S_ISREG(s2.st_mode))) { close(sf); sf = -1; errno = ESTALE; }
			if (sf < 0 || df < 0 || rk_copy_data(sf, df, st.st_size)) { snprintf(C->err, sizeof C->err, "a file could not be copied (%s)", strerror(errno)); rc = -1; }
			if (!rc) { rk_xattrs(sf, df); if (fchown(df, st.st_uid, st.st_gid) || fchmod(df, st.st_mode & 07777) || futimens(df, ts)) { snprintf(C->err, sizeof C->err, "a file's owner, mode or times could not be kept (%s)", strerror(errno)); rc = -1; } }
			if (sf >= 0) close(sf); if (df >= 0) close(df);
			if (!rc && st.st_nlink > 1) {
				if (C->nhl == C->cap) { int nc = C->cap ? C->cap * 2 : 64; rkhl *nh = realloc(C->hl, (size_t)nc * sizeof *nh); if (!nh) { rc = -1; break; } C->hl = nh; C->cap = nc; }
				rkhl *h = &C->hl[C->nhl++]; h->dev = st.st_dev; h->ino = st.st_ino; snprintf(h->rel, sizeof h->rel, "%s", r2);
			}
		} else if (S_ISLNK(st.st_mode)) {
			char t[PATH_MAX]; ssize_t n = readlinkat(sd, nm, t, sizeof t - 1);
			if (n < 0 || (t[n] = 0, symlinkat(t, dd, nm))) { snprintf(C->err, sizeof C->err, "a link could not be copied (%s)", strerror(errno)); rc = -1; break; }
			if (fchownat(dd, nm, st.st_uid, st.st_gid, AT_SYMLINK_NOFOLLOW) || utimensat(dd, nm, ts, AT_SYMLINK_NOFOLLOW)) { snprintf(C->err, sizeof C->err, "a link's owner or times could not be kept (%s)", strerror(errno)); rc = -1; }
		} else if (S_ISFIFO(st.st_mode)) {
			if (mkfifoat(dd, nm, 0600) || fchownat(dd, nm, st.st_uid, st.st_gid, AT_SYMLINK_NOFOLLOW) || fchmodat(dd, nm, st.st_mode & 07777, 0) || utimensat(dd, nm, ts, AT_SYMLINK_NOFOLLOW)) { snprintf(C->err, sizeof C->err, "a named pipe could not be copied (%s)", strerror(errno)); rc = -1; }
		} else C->skipped++;   /* (device files and sockets: nothing to keep; a program makes its socket again) */
	}
	closedir(d); return rc;
}
static int rk_set_policy(int d, const uint8_t id[16])
{
	struct fscrypt_policy_v2 p; memset(&p, 0, sizeof p);
	p.version = FSCRYPT_POLICY_V2; p.contents_encryption_mode = FSCRYPT_MODE_AES_256_XTS; p.filenames_encryption_mode = FSCRYPT_MODE_AES_256_CTS; p.flags = FSCRYPT_POLICY_FLAGS_PAD_32;
	memcpy(p.master_key_identifier, id, 16); return ioctl(d, FS_IOC_SET_ENCRYPTION_POLICY, &p);
}
static int rk_add_key(const uint8_t key[64], uint8_t id[16])
{
	int rfd = open(home_root, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (rfd < 0) return -1;
	struct fscrypt_add_key_arg *a = calloc(1, sizeof *a + 64); if (!a) { close(rfd); return -1; }
	a->key_spec.type = FSCRYPT_KEY_SPEC_TYPE_IDENTIFIER; a->raw_size = 64; memcpy(a->raw, key, 64);
	int rc = ioctl(rfd, FS_IOC_ADD_ENCRYPTION_KEY, a); if (!rc && id) memcpy(id, a->key_spec.u.identifier, 16);
	explicit_bzero(a, sizeof *a + 64); free(a); close(rfd); return rc;
}
/* (tests only) a stop at a chosen step: RUDOLFD_REKEY_STOP=copied|swapped:N|removed makes the process end there, as a power cut would */
static void rk_stop_at(const char *what)
{
#ifdef RUDOLFD_REKEY_TEST
	const char *s = getenv("RUDOLFD_REKEY_STOP"); if (s && !strcmp(s, what)) { sync(); _exit(99); }
#else
	(void)what;
#endif
}
/* one folder of the three moved under the new key: 0 (done, or nothing to move), -1 (err) */
static int rk_move_one(int i, const char *acct, const uint8_t oldid[16], const uint8_t newid[16], int *skipped, char *err, size_t en)
{
	char r[300], tmp[100]; rk_root(i, r, sizeof r); snprintf(tmp, sizeof tmp, ".rk-%s", acct);
	int rfd = open(r, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) return 0;   /* (no such folder: nothing of it) */
	int s = openat(rfd, acct, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (s < 0) { home_rm_at(rfd, tmp); close(rfd); return 0; }
	uint8_t have[16]; int p = home_policy_id(s, have);
	if (p == 1 && !memcmp(have, newid, 16)) { close(s); home_rm_at(rfd, tmp); close(rfd); return 0; }   /* (swapped before a stop: what is left is the old one) */
	if (p != 1 || memcmp(have, oldid, 16)) { close(s); close(rfd); snprintf(err, en, "the account's %s are under neither key", RK_WHAT[i]); return -1; }
	struct stat st; fstat(s, &st);
	long long need = rk_blocks_at(s, 0) + RK_SPARE; struct statvfs v;
	if (!fstatvfs(rfd, &v) && (long long)v.f_bavail * (long long)v.f_frsize < need) { close(s); close(rfd); snprintf(err, en, "there is not enough free space to move the account's %s", RK_WHAT[i]); return -1; }
	if (home_rm_at(rfd, tmp)) { close(s); close(rfd); snprintf(err, en, "a half-made copy could not be removed"); return -1; }
	if (mkdirat(rfd, tmp, 0700)) { close(s); close(rfd); snprintf(err, en, "the new folder could not be made (%s)", strerror(errno)); return -1; }
	int d = openat(rfd, tmp, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d < 0 || rk_set_policy(d, newid)) { if (d >= 0) close(d); close(s); home_rm_at(rfd, tmp); close(rfd); snprintf(err, en, "the new folder could not be encrypted (%s)", strerror(errno)); return -1; }
	rkcp C; memset(&C, 0, sizeof C); C.root = d;
	int rc = rk_copy_dir(&C, s, d, "", 0); free(C.hl); *skipped += C.skipped;
	if (!rc) { struct timespec ts[2] = { st.st_atim, st.st_mtim }; rk_xattrs(s, d); if (fchown(d, st.st_uid, st.st_gid) || fchmod(d, st.st_mode & 07777) || futimens(d, ts)) { rc = -1; snprintf(C.err, sizeof C.err, "the folder's owner or mode could not be kept"); } }
	if (!rc && syncfs(d)) { rc = -1; snprintf(C.err, sizeof C.err, "the copy could not be written to the disk (%s)", strerror(errno)); }
	close(s); close(d);
	if (rc) { home_rm_at(rfd, tmp); close(rfd); snprintf(err, en, "the account's %s could not be copied: %s", RK_WHAT[i], C.err); return -1; }
	{ char w[40]; snprintf(w, sizeof w, "copied:%d", i); rk_stop_at(w); }
	if (renameat2(rfd, acct, rfd, tmp, RENAME_EXCHANGE)) { home_rm_at(rfd, tmp); close(rfd); snprintf(err, en, "the new folder could not take the old one's place (%s)", strerror(errno)); return -1; }
	fsync(rfd);
	{ char w[40]; snprintf(w, sizeof w, "swapped:%d", i); rk_stop_at(w); }
	if (home_rm_at(rfd, tmp)) health_add("account", "the old %s folder of the account %.80s could not all be deleted: it is tried again", RK_WHAT[i], acct);
	fsync(rfd); close(rfd); return 0;
}
/* every half-made .rk- folder of ACCT deleted (a change dropped) */
static void rk_clean(const char *acct)
{
	char tmp[100]; snprintf(tmp, sizeof tmp, ".rk-%s", acct);
	for (int i = 0; i < 3; i++) {
		char r[300]; rk_root(i, r, sizeof r); int rfd = open(r, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (rfd < 0) continue;
		int d = openat(rfd, tmp, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		if (d >= 0) { uint8_t have[16]; int p = home_policy_id(d, have); close(d); (void)p; home_rm_at(rfd, tmp); }
		close(rfd);
	}
}
/* (home_unlock, where the folders' work is done: drives-home, or rudolfd as root) the key KEY (identifier ID) was added for ACCT.
   Returns 0 to go on: *use is the identifier to open the folder with (the new one; or the old one when the move could not be done
   now, its key added from "ko"); otherwise an HTTP status (err). */
static int rk_unlock(const char *acct, const unsigned char *key, const uint8_t id[16], int session, uint8_t use[16], char *err, size_t en)
{
	memcpy(use, id, 16);
	rkj J; int jr = rk_read(acct, &J); if (jr != 1) return 0;
	if (!memcmp(id, J.oldid, 16)) {
		if (!J.committed) {
			rk_clean(acct); rk_drop(acct);
			health_add("account", "a new file key for the account %.80s was not finished before the change was kept: it was dropped, and the account opens as before", acct);
			return 0;
		}
		snprintf(err, en, "this account's file key was replaced: sign in again"); return 409;
	}
	if (memcmp(id, J.newid, 16)) return 0;   /* (neither: the usual answer, a key that does not open the folder) */
	/* the new key: the old one from "ko" */
	uint8_t kk[32], old[64], oid[16]; int n = 0; rk_kek(key, acct, kk);
	int bad = dfido_open_box(kk, J.ko, J.kol, old, 64, &n) || n != 64; explicit_bzero(kk, sizeof kk);
	if (!bad) { rk_keyid(old, oid); bad = memcmp(oid, J.oldid, 16) != 0; }
	if (bad) { explicit_bzero(old, sizeof old); health_add("account", "the journal of a new file key for the account %.80s did not open with its new key: nothing was moved", acct); snprintf(err, en, "the account's folders could not be moved under the new key"); return 500; }
	int ar = rk_add_key(old, NULL); explicit_bzero(old, sizeof old);
	if (ar) { snprintf(err, en, "the old key could not be added (%s)", strerror(errno)); return 500; }
	int rc = 0, skipped = 0; char why[300] = "";
	if (session) {
		if (!J.committed) { J.committed = 1; rk_write(acct, &J); }   /* (the new key is here: the page kept it) */
		health_add("account", "the account %.80s's files, websites and fingerprints are being moved under its new file key", acct);
		for (int i = 0; i < 3 && !rc; i++) rc = rk_move_one(i, acct, J.oldid, J.newid, &skipped, why, sizeof why);
	} else rc = 1;   /* (not the account's own sign-in: an administrator's look, opened with the old key; moved at its own sign-in) */
	if (!rc) {
		rk_stop_at("moved");
		int busy = 0; home_key_remove(J.oldid, &busy);
		rk_drop(acct);
		health_add("account", "the account %.80s's files are under its new file key now%s; the old key was taken out and its folders deleted", acct, skipped ? " (device files and sockets were not copied)" : "");
		return 0;
	}
	if (rc < 0) health_add("account", "the account %.80s's files could not be moved under its new file key now (%s): it opens with the old one and is tried again at its next sign-in", acct, why);
	home_key_remove(J.newid, NULL);
	memcpy(use, J.oldid, 16); return 0;
}

/* ------------------------------------------------------------------ rudolfd's side: the requests, and the promotion */
static int rk_lsync_fk_is(const char *acct, const char *pb)
{
	if (!pb || !*pb) return 0;
	dls l; if (!dls_open(&l)) return 0;
	char *list = dls_accounts(&l); int same = 0;
	for (int i = 0; list && i < 400; i++) { const char *a = dj_at(list, i); if (!a) break; char id[80]; dacct_id(a, id, sizeof id); if (strcmp(id, acct)) continue;
		const char *b = dj_get(a, "fk"); if (b && *dj_ws(b) == '{') { char *iv = dj_str(dj_get(b, "iv")), *ct = dj_str(dj_get(b, "ct"));
			char want[512]; if (iv && ct && strlen(iv) <= 60 && strlen(ct) <= 400) { snprintf(want, sizeof want, "{\"iv\":\"%s\",\"ct\":\"%s\"}", iv, ct); same = !strcmp(want, pb); } free(iv); free(ct); }
		break; }
	free(list); dls_close(&l); return same;
}
static int rk_fido_fk_is(const char *acct, const uint8_t *fw, int fwl)
{
	if (fwl <= 0) return 0; dfrec R; if (dfido_read(acct, &R) || !R.n) return 0;
	int same = R.fkl == fwl && !memcmp(R.fk, fw, (size_t)fwl); explicit_bzero(&R, sizeof R); return same;
}
/* (rudolfd's own process, before the folders' work: home_unlock) a change whose new box the account's record or the keys' record
   holds already is the account's: committed */
static void rk_promote(const char *acct)
{
	rkj J; if (rk_read(acct, &J) != 1 || J.committed) return;
	if (rk_lsync_fk_is(acct, J.pb) || rk_fido_fk_is(acct, J.fw, J.fwl)) { J.committed = 1; if (!rk_write(acct, &J)) health_add("account", "a new file key for the account %.80s is kept (its record already had it)", acct); }
	explicit_bzero(&J, sizeof J);
}
/* (rudolfd-desktop.inc, Native's sign-in) the account's own "fk" box opened with the password's key gave FK; when a change is kept
   and the record still had the old box (put back from before), the new one: from "pb" */
static void rk_native_fk(const char *acct, const uint8_t pk[32], uint8_t *fk, int *fl)
{
	rkj J; if (rk_read(acct, &J) != 1 || !J.committed || !J.pb[0]) return;
	char *iv = dj_str(dj_get(J.pb, "iv")), *ct = dj_str(dj_get(J.pb, "ct")); uint8_t ivb[16], ctb[128], nf[64];
	int il = iv ? db64d(iv, ivb, sizeof ivb) : -1, cl = ct ? db64d(ct, ctb, sizeof ctb) : -1; free(iv); free(ct);
	if (il == 12 && cl == 32 + 16 && !daes_gcm_open(pk, ivb, ctb, (size_t)cl, nf)) { memcpy(fk, nf, 32); *fl = 32; }
	explicit_bzero(nf, sizeof nf); explicit_bzero(&J, sizeof J);
}
static void rk_reply_state(struct req *r, const char *acct, int with_pb)
{
	rkj J; int jr = rk_read(acct, &J); long long b = 0; uint8_t id[16]; int u = rk_usage(acct, &b, id); long long fr = rk_free();
	str s = {0}; sadd(&s, "{\"ok\":true,\"state\":\"%s\"", jr == 1 ? (J.committed ? "committed" : "new") : jr < 0 ? "damaged" : "none");
	if (!u) sadd(&s, ",\"bytes\":%lld,\"need\":%lld", b, b + RK_SPARE); if (fr >= 0) sadd(&s, ",\"free\":%lld", fr);
	if (jr == 1 && with_pb && J.pb[0]) sadd(&s, ",\"pb\":%s", J.pb);
	sadd(&s, "}"); explicit_bzero(&J, sizeof J); reply_json(r->fd, &s);
}
static void rk_err(struct req *r, int code, const char *need, const char *why)
{
	str e = {0}; sadd(&e, "{\"ok\":false,"); if (need) sadd(&e, "\"need\":\"%s\",", need); sadd(&e, "\"error\":"); sjson(&e, why); sadd(&e, "}");
	reply(r->fd, code, "application/json", e.b, e.n, NULL); free(e.b);
}
static void rk_api(struct req *r, const char *acct, const char *sub, int post)
{
	char s[80]; dlz_sess(s, sizeof s);
	if (!post && !*sub) {
		if (*s && strcmp(s, acct)) { rk_err(r, 403, NULL, "another account's folder"); return; }
		rk_reply_state(r, acct, !*s || !strcmp(s, acct)); return;
	}
	if (!post) { rk_err(r, 405, NULL, "use POST"); return; }
	if (!*s || strcmp(s, acct)) { rk_err(r, 403, NULL, !strcmp(s, "guest") ? "Guest has no file key." : "Only the account that is signed in can make a new file key, for itself."); return; }
	rkj J; int jr = rk_read(acct, &J);
	if (!strcmp(sub, "/cancel")) {
		if (jr == 1 && J.committed) { rk_err(r, 409, NULL, "The new file key is kept already: sign out and in again to finish moving your files under it."); return; }
		if (jr == 1) { rk_clean(acct); rk_drop(acct); health_add("account", "a new file key for the account %.80s was cancelled before it was kept", acct); }
		reply_ok(r->fd, "cancelled"); return;
	}
	if (!strcmp(sub, "/commit")) {
		if (jr != 1) { rk_err(r, 409, NULL, "No new file key is being made."); return; }
		if (!J.committed) {
			if (J.pb[0] && !rk_lsync_fk_is(acct, J.pb)) { rk_err(r, 409, NULL, "Your account's record does not have the new key's copy yet: try again in a moment."); return; }
			if (J.fwl > 0) {
				dfrec R; if (dfido_read(acct, &R) || !R.n) { rk_err(r, 409, NULL, "The security keys' record is not readable."); return; }
				memcpy(R.fk, J.fw, (size_t)J.fwl); R.fkl = J.fwl; int w = dfido_write(acct, &R); explicit_bzero(&R, sizeof R);
				if (w) { rk_err(r, 500, NULL, "The security keys' record could not be kept."); return; }
			}
			J.committed = 1;
			if (rk_write(acct, &J)) { rk_err(r, 500, NULL, "The change could not be kept."); return; }
			health_add("account", "the account %.80s has a new file key; its files move under it at its next sign-in", acct);
		}
		explicit_bzero(&J, sizeof J); reply_ok(r->fd, "kept"); return;
	}
	if (*sub) { rk_err(r, 404, NULL, "no such request"); return; }
	/* ---- a: the new file key */
	if (jr == 1 && J.committed) { rk_err(r, 409, NULL, "A new file key is kept already: sign out and in again to finish moving your files under it."); return; }
	if (jr < 0) { rk_err(r, 409, NULL, "The journal of an earlier new file key is damaged: see System health."); return; }
	char *n = dbody_field(r, "n"), *pw = dbody_field(r, "p"), why[300] = "", id[80] = ""; const char *kq = r->body && r->blen ? dj_get(r->body, "k") : NULL;
	int want_k = kq && dj_truthy(kq);
	dls l; char *list = NULL; const char *a = NULL; uint8_t pk[32], ofk[64], nfk[32], ok64[64], nk64[64], pws[32], ksec[32]; int ofl = 0, n2 = 0, have_ks = 0, code = 0;
	memset(pws, 0, sizeof pws); memset(ksec, 0, sizeof ksec);
#define RK_DONE(c, nd) do { code = (c); if (code) rk_err(r, code, nd, why); goto rk_out; } while (0)
	if (!dls_open(&l)) { free(n); dfree_secret(pw); rk_err(r, 409, NULL, "No accounts are set up."); return; }
	{ int st = dfido_pw(&l, &list, n, pw, &a, id, pk, why, sizeof why); if (st) RK_DONE(st, NULL); }
	if (strcmp(id, acct)) { snprintf(why, sizeof why, "Only the account that is signed in can make a new file key, for itself."); RK_DONE(403, NULL); }
	if (!dj_truthy(dj_get(a, "disk"))) { snprintf(why, sizeof why, "Your files are not on the disk yet (they move there at a sign-in): sign out and in again first."); RK_DONE(409, NULL); }
	{
		dfrec R; if (dfido_read(acct, &R)) { snprintf(why, sizeof why, "The security keys' record is not readable: see System health."); RK_DONE(409, NULL); }
		int has_box = !dfido_page_box(a, "fk", pk, ofk, 64, &ofl);
		if (R.n) {
			if (R.req || !has_box) {   /* (keys required: the old key from the keys' copy, with a touch) */
				if (!want_k) { explicit_bzero(&R, sizeof R); snprintf(why, sizeof why, "Touch one of your security keys."); RK_DONE(401, "key"); }
				char path[256] = ""; int kr = dfido_ksec(&R, acct, 30, ksec, path, why, sizeof why); if (kr) { explicit_bzero(&R, sizeof R); RK_DONE(kr, NULL); }
				uint8_t pv[512]; int pvl = 0;
				if (dfido_page_box(a, "fks", pk, pws, 32, &n2) || n2 != 32 || dfido_files(&R, pws, ksec, acct, ofk, &ofl, pv, &pvl)) { explicit_bzero(pv, sizeof pv); explicit_bzero(&R, sizeof R); snprintf(why, sizeof why, "Your files' key did not open with your password and this key."); RK_DONE(409, NULL); }
				explicit_bzero(pv, sizeof pv);
			} else {   /* (not required: the keys' secret from the password's copy, "kp") */
				if (R.kpl <= 0 || dfido_open_box(pk, R.kp, R.kpl, ksec, 32, &n2) || n2 != 32 || dfido_page_box(a, "fks", pk, pws, 32, &n2) || n2 != 32) { explicit_bzero(&R, sizeof R); snprintf(why, sizeof why, "Your security keys' copy did not open with your password: sign out and in again first."); RK_DONE(409, NULL); }
			}
			have_ks = 1;
		} else if (!has_box) { explicit_bzero(&R, sizeof R); snprintf(why, sizeof why, "Your account's key did not open with your password."); RK_DONE(409, NULL); }
		explicit_bzero(&R, sizeof R);
	}
	if (ofl != 32) { snprintf(why, sizeof why, "Your account's key is not one this can replace."); RK_DONE(409, NULL); }
	/* the old key must be the one the folder's policy names */
	J = (rkj){0}; rk_homekey(ofk, 32, acct, ok64); rk_keyid(ok64, J.oldid);
	{
		long long b = 0; uint8_t fid[16]; if (rk_usage(acct, &b, fid)) { snprintf(why, sizeof why, "Your folder could not be measured."); RK_DONE(500, NULL); }
		if (memcmp(fid, J.oldid, 16)) { health_add("account", "the account %.80s's file key does not name its folder's key: no new key was made", acct); snprintf(why, sizeof why, "Your account's key does not open your folder: nothing was changed."); RK_DONE(409, NULL); }
		long long fr = rk_free(), need = b + RK_SPARE;
		if (fr >= 0 && fr < need) { snprintf(why, sizeof why, "There is not enough free space: a new file key needs %lld MB free (as much as your files take), and %lld MB is.", (need + (1 << 20) - 1) >> 20, fr >> 20); RK_DONE(507, NULL); }
	}
	/* a: the new key; the journal */
	drandom(nfk, 32); rk_homekey(nfk, 32, acct, nk64); rk_keyid(nk64, J.newid);
	{ uint8_t kk[32]; rk_kek(nk64, acct, kk); J.kol = dfido_seal_box(kk, ok64, 64, J.ko); explicit_bzero(kk, sizeof kk); }
	{ const char *b = dj_get(a, "fk"); if (b && *dj_ws(b) == '{') { str pb = {0}; dfido_page_seal(&pb, pk, nfk, 32); snprintf(J.pb, sizeof J.pb, "%.*s", (int)pb.n, pb.b); explicit_bzero(pb.b, pb.n); free(pb.b); } }
	if (have_ks) { uint8_t wk[32]; dfido_wkey(pws, ksec, acct, wk); J.fwl = dfido_seal_box(wk, nfk, 32, J.fw); explicit_bzero(wk, sizeof wk); }
	J.t = (long long)time(NULL);
	if (jr == 1) rk_clean(acct);   /* (an earlier one never kept: replaced) */
	if (rk_write(acct, &J)) { snprintf(why, sizeof why, "The change could not be written down: nothing was changed."); RK_DONE(500, NULL); }
	health_add("account", "a new file key is being made for the account %.80s (its files move under it at its next sign-in)", acct);
	{
		long long b = 0; uint8_t fid[16]; rk_usage(acct, &b, fid); char hx[65]; dhex(nfk, 32, hx);
		str o = {0}; sadd(&o, "{\"ok\":true,\"fk\":\"%s\",\"pb\":%s,\"bytes\":%lld,\"free\":%lld}", hx, J.pb[0] ? J.pb : "null", b, rk_free());
		explicit_bzero(hx, sizeof hx); reply(r->fd, 200, "application/json", o.b, o.n, NULL); explicit_bzero(o.b, o.n); free(o.b);
	}
rk_out:
#undef RK_DONE
	explicit_bzero(pk, sizeof pk); explicit_bzero(ofk, sizeof ofk); explicit_bzero(nfk, sizeof nfk); explicit_bzero(ok64, sizeof ok64); explicit_bzero(nk64, sizeof nk64);
	explicit_bzero(pws, sizeof pws); explicit_bzero(ksec, sizeof ksec); explicit_bzero(&J, sizeof J);
	free(n); dfree_secret(pw); free(list); dls_close(&l);
}
/* home/unlock refused with the old key after the change was kept: the new key's password box, which the page keeps as its "fk" */
static void rk_reply_replaced(struct req *r, const char *acct, const char *err)
{
	rkj J; int jr = rk_read(acct, &J);
	str e = {0}; sadd(&e, "{\"ok\":false,\"rekeyed\":true,\"error\":"); sjson(&e, err); if (jr == 1 && J.pb[0]) sadd(&e, ",\"pb\":%s", J.pb); sadd(&e, "}");
	explicit_bzero(&J, sizeof J); reply(r->fd, 409, "application/json", e.b, e.n, NULL); free(e.b);
}
