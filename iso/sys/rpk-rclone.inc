/* rpk-rclone.inc - rpk's kind "rclone" (Rudolf OS 1.6.5, docs/plan-1.6.5.md Part 14, item 3): the Library's rudolf-rclone, the program
 * File Explorer's Google Drive, OneDrive and Dropbox go through. Part of rpk.c. GPL-2.0-or-later.
 *
 * The image holds PKGINFO, rclone (the program of rclone's own release, unchanged) and, optionally, licenses/ and source/ (plain files).
 * PKGINFO's  rclone = X.Y.Z  (the release),  rclone_sha256 = HEX  (the program's),  rclone_zip_sha256 = HEX  (the archive's it was
 * taken from, as rclone publishes and signs it: for whoever wants to compare) and  arch = MACHINE . The program must be one for this
 * processor and need no other file to start (rclone's own release does not): item 4's confinement counts on that.
 *   - Only that name, only the system's or the Library's own key: never an outside developer's certificate, nor the disc's unsigned list.
 *   - Installed and removed only with --rclone (an administrator's word, once rudolfd has checked the password): it is for every account.
 *     Once installed it gets its updates as any package does.
 *   - Never mounted at /pkg, never started by rpk. The program is copied to rclone_dir() (rudolf-rclone.h), its SHA-256 taken again from
 *     what was written, and put in place whole. That comes first: if it fails (a full disk), nothing at all is changed.
 *   - A revocation takes the program away at the next refresh, where another kind is only unmounted.
 *   -  rpk rclone-check  says "ok X.Y.Z" or why not; a damaged or missing one is got again by the next install or update. */
#include <sys/syscall.h>
#include <elf.h>
#ifndef RENAME_EXCHANGE
#define RENAME_EXCHANGE (1 << 1)
#endif

static const char *rclone_at(void) { return getenv("RPK_RCLONE_DIR") ? getenv("RPK_RCLONE_DIR") : rclone_dir(); }   /* (RPK_RCLONE_DIR: the tests) */
static int is_hex64(const char *h) { return strlen(h) == 64 && strspn(h, "0123456789abcdef") == 64; }

/* a program for this processor that starts by itself (no loader, no libraries); NULL: it is */
static const char *rclone_elf(const char *path, const char *mach)
{
	const char *bad = "its rclone is not a program for this computer's processor";
	int want = !strcmp(mach, "x86_64") ? EM_X86_64 : !strcmp(mach, "aarch64") ? EM_AARCH64 : -1;
	int f = open(path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return "its files cannot be read";
	Elf64_Ehdr h;
	if (pread(f, &h, sizeof h, 0) == sizeof h && !memcmp(h.e_ident, ELFMAG, SELFMAG) && h.e_ident[EI_CLASS] == ELFCLASS64 && h.e_ident[EI_DATA] == ELFDATA2LSB
		&& (h.e_type == ET_EXEC || h.e_type == ET_DYN) && h.e_machine == want && h.e_phentsize == sizeof(Elf64_Phdr) && h.e_phnum > 0 && h.e_phnum < 64 && h.e_phoff < (Elf64_Off)RCLONE_MAX) {
		bad = NULL;
		for (int i = 0; i < h.e_phnum && !bad; i++) { Elf64_Phdr p;
			if (pread(f, &p, sizeof p, (off_t)(h.e_phoff + (Elf64_Off)i * sizeof p)) != sizeof p) bad = "its rclone is damaged";
			else if (p.p_type == PT_INTERP) bad = "its rclone needs other files of the system to start"; }
	}
	close(f); return bad;
}
/* what the package says and holds. NULL: it may */
static const char *rclone_fits(info_t *in, const char *top, int cls)
{
	if (cls != 1 && cls != 2) return cls == 3 ? "a package from an outside developer cannot hold rclone" : "rclone's package must be signed by Rudolf OS or its Library";
	if (strcmp(iget(in, "name"), RCLONE_PKG)) return "only the Library's " RCLONE_PKG " may be rclone";
	if (!dc_version_ok(iget(in, "rclone"))) return "its rclone version (rclone = X.Y.Z) is not one";
	if (!is_hex64(iget(in, "rclone_sha256")) || !is_hex64(iget(in, "rclone_zip_sha256"))) return "its SHA-256 lines (rclone_sha256, rclone_zip_sha256) are not both there";
	struct utsname u; if (uname(&u) || strcmp(iget(in, "arch"), u.machine)) return "it is not for this computer's processor (arch = ...)";
	DIR *d = opendir(top); if (!d) return "its files cannot be read";
	struct dirent *e; const char *bad = NULL; int have = 0; char f[700]; struct stat st;
	while (!bad && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		snprintf(f, sizeof f, "%s/%s", top, e->d_name); if (lstat(f, &st)) { bad = "its files cannot be read"; break; }
		if (!strcmp(e->d_name, "PKGINFO") && S_ISREG(st.st_mode)) continue;
		if (!strcmp(e->d_name, RCLONE_BIN) && S_ISREG(st.st_mode)) { if (st.st_size > RCLONE_MAX) bad = "its rclone is too big"; have = 1; continue; }
		if ((!strcmp(e->d_name, "licenses") || !strcmp(e->d_name, "source")) && S_ISDIR(st.st_mode)) {
			DIR *s = opendir(f); struct dirent *g; if (!s) { bad = "its files cannot be read"; break; }
			while (!bad && (g = readdir(s))) { if (!strcmp(g->d_name, ".") || !strcmp(g->d_name, "..")) continue;
				char h[1000]; snprintf(h, sizeof h, "%s/%s", f, g->d_name); if (lstat(h, &st) || !S_ISREG(st.st_mode)) bad = "its licenses/ or source/ holds something other than plain files"; }
			closedir(s); continue;
		}
		bad = "rclone's package holds only PKGINFO, rclone, licenses/ and source/";
	}
	closedir(d);
	if (!bad && !have) bad = "it holds no rclone";
	if (!bad) { snprintf(f, sizeof f, "%s/" RCLONE_BIN, top); bad = rclone_elf(f, u.machine); }
	return bad;
}
/* takes away the folder P (rclone's, or a half-made .new): only the names that belong there; 0 when it is gone */
static int rclone_rm(const char *p)
{
	const char *n[] = {RCLONE_BIN, RCLONE_SUM, RCLONE_VER};
	int d = open(p, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d < 0) return errno == ENOENT ? 0 : -1;
	for (int i = 0; i < 3; i++) unlinkat(d, n[i], 0);
	close(d); return rmdir(p);
}
static void rclone_new(char p[400]) { snprintf(p, 400, "%s.new", rclone_at()); }
static int rclone_drop(void) { char n[400]; rclone_new(n); rclone_rm(n); return rclone_rm(rclone_at()); }
static int rclone_line(int dfd, const char *name, const char *text)
{
	if (write_into(dfd, name, text) || fchmodat(dfd, name, 0444, 0)) return -1;
	int f = openat(dfd, name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return -1;
	int r = fsync(f); close(f); return r;
}
/* the program of the mounted image TOP copied into DIR.new, and looked at again there. NULL, or why not (then nothing is left) */
static const char *rclone_stage(info_t *in, const char *top)
{
	char n[400], f[700], v[500]; rclone_new(n); snprintf(f, sizeof f, "%s/" RCLONE_BIN, top);
	const char *bad = NULL, *full = "rclone could not be put on this computer (is the disk full?)";
	{ char up[400]; snprintf(up, sizeof up, "%s", rclone_at()); char *s = strrchr(up, '/'); if (s && s != up) { *s = 0; mkdirs(up); } }
	if (rclone_rm(n) || mkdir(n, 0700)) return full;
	int d = open(n, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) { rmdir(n); return full; }
	snprintf(v, sizeof v, "%s %s", iget(in, "rclone"), iget(in, "version"));
	int b = -1;
	if (copy_into(d, f, RCLONE_BIN) || (b = openat(d, RCLONE_BIN, O_RDONLY | O_NOFOLLOW | O_CLOEXEC)) < 0 || fchown(b, 0, RCLONE_UID) || fchmod(b, 0550) || fsync(b)
		|| rclone_line(d, RCLONE_SUM, iget(in, "rclone_sha256")) || rclone_line(d, RCLONE_VER, v) || fchown(d, 0, RCLONE_UID) || fchmod(d, 0750) || fsync(d)) bad = full;
	if (b >= 0) close(b);
	close(d);
	if (!bad) { int c = rclone_open(n, &bad, NULL); if (c >= 0) { close(c); bad = NULL; } }   /* (what the package names, against what is on the disk now) */
	if (bad) rclone_rm(n);
	return bad;
}
/* DIR.new in place of DIR, in one step; the old one then goes. 0, or -1 with nothing changed */
static int rclone_commit(void)
{
	char n[400]; rclone_new(n); const char *d = rclone_at();
	if (syscall(SYS_renameat2, AT_FDCWD, n, AT_FDCWD, d, RENAME_EXCHANGE) && (errno != ENOENT || rename(n, d))) { rclone_rm(n); return -1; }
	{ char up[400]; snprintf(up, sizeof up, "%s", d); char *s = strrchr(up, '/'); if (s && s != up) { *s = 0; int u = open(up, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (u >= 0) { fsync(u); close(u); } } }
	rclone_rm(n); return 0;
}
/* why the installed rclone cannot be used (NULL: it can): a revocation, its package's signature again, the program itself */
static const char *rclone_state(void)
{
	static char why[300]; info_t in; const char *w = NULL; char p[400], hex[65];
	if (installed_info(RCLONE_PKG, &in) || strcmp(iget(&in, "kind"), "rclone")) return "rclone is not installed";
	snprintf(p, sizeof p, "%s/db/%s.disabled", ROOT, RCLONE_PKG);
	if (!access(p, F_OK) || revoked("pkg", RCLONE_PKG, iget(&in, "version"))) return "the Rudolf OS Library revoked this rclone";
	snprintf(p, sizeof p, "%s/store/%s.rpk", ROOT, RCLONE_PKG); VCLASS = 0;
	if (verify_rpk(p, &w) < 0) { snprintf(why, sizeof why, "its package is no longer the signed one (%s)", w); return why; }
	if (VCLASS != 1 && VCLASS != 2) return "its package is not signed by Rudolf OS or its Library";
	int f = rclone_open(rclone_at(), &w, hex); if (f < 0) return w; close(f);
	return strcmp(hex, iget(&in, "rclone_sha256")) ? "rclone is not the one the installed package holds" : NULL;
}
/* installed, not revoked, but damaged or gone: the same version is got again (an install, or the next update) */
static int rclone_mend(const char *name, info_t *in)
{
	char p[400]; snprintf(p, sizeof p, "%s/db/%s.disabled", ROOT, name);
	return !strcmp(iget(in, "kind"), "rclone") && access(p, F_OK) && !revoked("pkg", name, iget(in, "version")) && rclone_state();
}
