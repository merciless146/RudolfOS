/* rudolf-rclone.h - where rclone, the program that speaks with Google Drive, OneDrive and Dropbox, is kept on this computer, and
 * the one way to open it (Rudolf OS 1.6.5, docs/plan-1.6.5.md Part 14, item 3). Shared by rpk (kind rclone, which puts it there) and
 * what starts it (item 4).
 *
 *   DIR/rclone          the program, root:959 0550: rclone's own user may run it, no account may read or run it
 *   DIR/rclone.sha256   its SHA-256, 64 lower-case hex digits and a newline, root's, 0444: the one the signed package names
 *   DIR/version         "RCLONE_VERSION PACKAGE_VERSION", root's, 0444
 *   DIR                 root:959 0750
 * DIR is /persist/var/lib/rudolf/rclone on a computer with a data partition, and /run/rudolf/rclone on a live start without one
 * (in memory and gone at shutdown, as the package itself is). It is only ever replaced whole: a new one is made as DIR.new and the
 * two change places in one step, so a power cut leaves the old one or the new one, never a half.
 *
 * rclone_open(DIR, WHY) opens the program after looking again at who owns what, who may change it, and its SHA-256 (0.05 to 0.3 s),
 * and gives the descriptor that was read. Start THAT (fexecve), never the path: then what was checked is what runs.
 * Needs libcrypto. GPL-2.0-or-later. */
#ifndef RUDOLF_RCLONE_H
#define RUDOLF_RCLONE_H
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include <openssl/evp.h>

#define RCLONE_PKG "rudolf-rclone"      /* the one package of kind rclone rpk takes */
#define RCLONE_BIN "rclone"
#define RCLONE_SUM "rclone.sha256"
#define RCLONE_VER "version"
#define RCLONE_UID 959                  /* its own user and group (item 4 adds the name) */
#define RCLONE_MAX (256LL << 20)        /* (1.76.1 is 81 MB) */

static inline const char *rclone_dir(void)
{
	return access("/run/rudolf/persistent", F_OK) ? "/run/rudolf/rclone" : "/persist/var/lib/rudolf/rclone";
}
/* the SHA-256 of an open file from its start; what was read is counted in *GOT */
static inline int rclone_sum(int f, char hex[65], long long *got)
{
	static unsigned char b[1 << 16]; unsigned char md[32]; unsigned int ml; ssize_t n; *got = 0;
	EVP_MD_CTX *c = EVP_MD_CTX_new(); int ok = c && EVP_DigestInit_ex(c, EVP_sha256(), NULL) == 1;
	while (ok && (n = pread(f, b, sizeof b, *got)) != 0) { if (n < 0 || *got > RCLONE_MAX || EVP_DigestUpdate(c, b, n) != 1) ok = 0; else *got += n; }
	if (ok && EVP_DigestFinal_ex(c, md, &ml) != 1) ok = 0;
	EVP_MD_CTX_free(c); if (!ok) return -1;
	for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", md[i]);
	return 0;
}
/* the program, open for reading and for fexecve (close-on-exec), or -1 and why in *WHY. HEX (may be NULL) gets its SHA-256 */
static inline int rclone_open(const char *dir, const char **why, char *hex)
{
	struct stat st; char rec[67] = "", now[65]; long long got;
	int d = open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d < 0) { *why = "rclone is not on this computer"; return -1; }
	if (fstat(d, &st) || st.st_uid != 0 || (st.st_mode & 022)) { close(d); *why = "someone other than root could change rclone's folder"; return -1; }
	int s = openat(d, RCLONE_SUM, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
	int good = s >= 0 && !fstat(s, &st) && S_ISREG(st.st_mode) && st.st_uid == 0 && !(st.st_mode & 022)
		&& read(s, rec, 66) == 65 && rec[64] == '\n' && strspn(rec, "0123456789abcdef") == 64;
	if (s >= 0) close(s);
	if (!good) { close(d); *why = "the record of rclone's SHA-256 is missing or damaged"; return -1; }
	rec[64] = 0;
	int f = openat(d, RCLONE_BIN, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); close(d);
	if (f < 0) { *why = "rclone itself is missing"; return -1; }
	if (fstat(f, &st) || !S_ISREG(st.st_mode) || st.st_uid != 0 || st.st_gid != RCLONE_UID || st.st_nlink != 1 || (st.st_mode & 07777) != 0550)
		{ close(f); *why = "rclone is not the file that was put there (its owner or its permissions changed)"; return -1; }
	if (rclone_sum(f, now, &got) || got != st.st_size || strcmp(now, rec)) { close(f); *why = "rclone is not the one its signed package holds (its SHA-256 differs)"; return -1; }
	if (hex) memcpy(hex, now, 65);
	return f;
}
#endif
