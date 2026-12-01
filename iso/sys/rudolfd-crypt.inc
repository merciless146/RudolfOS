/*
 * Rudolf OS's one encryption helper for volumes (1.6.4, docs/plan-1.6.4.md Part 9, item 4; the owner, 2026-12-01: "take
 * account of Rudolf's existing disk encryption tools and if it simplifies things to just integrate them as one function
 * without creating any potential security concerns, do so"). Included by drives-home (rudolf-drives-home.c) only, never by
 * rudolfd: every operation on a dm-crypt volume goes through here, as root, after the drives helper's own checks.
 *
 *   drives-home crypt-open PART    another system's volume (BitLocker, or a LUKS volume that is not Rudolf OS's own) opened
 *                                  READ-ONLY as /dev/mapper/rbl-PART, the key on standard input: the key is checked by
 *                                  cryptsetup alone first (--test-passphrase: a wrong password and a wrong recovery key both
 *                                  answer "That key does not open it."), then the mapping is made without waiting for udev
 *                                  (DM_DISABLE_UDEV: the base layer's udev has no device-mapper rules; bring62_q.py B7)
 *   drives-home crypt-close PART   that mapping removed (only rbl-PART, only one this helper made; never another)
 *
 * (Bring your files' "unlock" of 1.6.2 Part 27, moved here from bringfiles.sh with what it does unchanged: the same answers,
 * the same statuses, 0 opened, 2 refused, 3 the key does not open it, 5 it could not be opened here.)
 * The modes that write a volume (crypt-make, crypt-resize, crypt-passphrase, crypt-test-recovery) come with Part 9's growing
 * and Part 8's encryption, each for RUDOLFDATA alone, matched by the GPT partition GUID recorded at install.
 *
 * Its rules, kept here and not in the page:
 *  - a key only on standard input: never in arguments, the environment, a file or a log; it is handed to cryptsetup through a
 *    pipe (--key-file=-), cleared from memory after; nothing started inherits the descriptor it came on;
 *  - only volumes that are not Rudolf OS's own are opened here, and only read-only: a partition named RUDOLFBOOT,
 *    RUDOLFMEDIA or RUDOLFDATA, one that is mounted, or one something already holds, is refused;
 *  - the mapping's name is made here from the checked partition name (rbl-PART), never taken from the caller.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#include <sys/sysmacros.h>

static char cr_dev[64] = "/dev", cr_sys[64] = "/sys", cr_bin[PATH_MAX] = "";
static int cr_checkonly;   /* (host tests only, RR_TEST: the key checked, no mapping made: no device mapper there) */

static void cr_init(void)
{
#ifdef RR_TEST
	snprintf(cr_dev, sizeof cr_dev, "%s", rr_env("RR_TEST_DEV", "/dev")); snprintf(cr_sys, sizeof cr_sys, "%s", rr_env("RR_TEST_SYS", "/sys"));
	snprintf(cr_bin, sizeof cr_bin, "%s", rr_env("RR_TEST_CRYPTSETUP", "")); cr_checkonly = !strcmp(rr_env("RR_TEST_CRYPT_CHECKONLY", "0"), "1");
#endif
	if (!cr_bin[0]) { const char *c[] = { "/usr/sbin/cryptsetup", "/sbin/cryptsetup", "/usr/bin/cryptsetup", NULL };
		for (int i = 0; c[i]; i++) if (!access(c[i], X_OK)) { snprintf(cr_bin, sizeof cr_bin, "%s", c[i]); break; } }
}
/* a partition's name as the kernel gives it: letters and digits, at most 32 (no path, no dot) */
static int cr_name_ok(const char *p)
{
	size_t n = strlen(p); if (!n || n > 32) return 0;
	for (const char *c = p; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= '0' && *c <= '9'))) return 0;
	return 1;
}
/* what the volume is: "bitlk" (BitLocker, BitLocker To Go), "luks", or NULL */
static const char *cr_kind(const char *dev)
{
	unsigned char b[512]; int f = open(dev, O_RDONLY | O_CLOEXEC); if (f < 0) return NULL;
	ssize_t n = pread(f, b, sizeof b, 0); close(f); if (n < (ssize_t)sizeof b) return NULL;
	static const unsigned char togo[16] = { 0x3b, 0xd6, 0x67, 0x49, 0x29, 0x2e, 0xd8, 0x4a, 0x83, 0x99, 0xf6, 0xa3, 0x39, 0xe3, 0xd0, 0x01 };
	if (!memcmp(b + 3, "-FVE-FS-", 8) || !memcmp(b + 160, togo, 16)) return "bitlk";
	if (!memcmp(b, "LUKS\xba\xbe", 6)) return "luks";
	return NULL;
}
/* one line of the partition's uevent ("PARTNAME"), or "" */
static void cr_uevent(const char *p, const char *key, char *out, size_t on)
{
	char path[PATH_MAX], l[256]; size_t kl = strlen(key); out[0] = 0;
	snprintf(path, sizeof path, "%s/class/block/%s/uevent", cr_sys, p); FILE *f = fopen(path, "re"); if (!f) return;
	while (fgets(l, sizeof l, f)) if (!strncmp(l, key, kl) && l[kl] == '=') { l[strcspn(l, "\n")] = 0; snprintf(out, on, "%s", l + kl + 1); break; }
	fclose(f);
}
/* 1: the partition is mounted (its major:minor in this namespace's mount table) */
static int cr_mounted(const char *p)
{
	char path[PATH_MAX], mm[32] = "", l[1024]; snprintf(path, sizeof path, "%s/class/block/%s/dev", cr_sys, p);
	FILE *f = fopen(path, "re"); if (!f) return 0; if (!fgets(mm, sizeof mm, f)) mm[0] = 0; fclose(f); mm[strcspn(mm, "\n")] = 0; if (!mm[0]) return 0;
	f = fopen("/proc/self/mountinfo", "re"); if (!f) return 0; int hit = 0;
	while (!hit && fgets(l, sizeof l, f)) { char *s = l; for (int i = 0; i < 2 && s; i++) { s = strchr(s, ' '); if (s) s++; }
		if (s) { size_t ml = strlen(mm); if (!strncmp(s, mm, ml) && s[ml] == ' ') hit = 1; } }
	fclose(f); return hit;
}
/* what holds the partition: 0 nothing, 1 our own mapping rbl-PART, 2 something else */
static int cr_held(const char *p)
{
	char path[PATH_MAX]; snprintf(path, sizeof path, "%s/class/block/%s/holders", cr_sys, p);
	DIR *d = opendir(path); if (!d) return 0; int r = 0; struct dirent *e;
	while ((e = readdir(d))) { if (e->d_name[0] == '.') continue;
		char np[PATH_MAX], nm[80] = "", want[48]; snprintf(np, sizeof np, "%s/class/block/%s/dm/name", cr_sys, e->d_name); snprintf(want, sizeof want, "rbl-%s", p);
		FILE *f = fopen(np, "re"); if (f) { if (!fgets(nm, sizeof nm, f)) nm[0] = 0; fclose(f); nm[strcspn(nm, "\n")] = 0; }
		if (!strcmp(nm, want) && r < 1) r = 1; else r = 2; }
	closedir(d); return r;
}
/* the key from standard input: its first line, without CR, at most 1024 bytes; standard input is /dev/null after */
static size_t cr_read_key(char *k, size_t kn)
{
	size_t n = 0; ssize_t r;
	while (n < kn - 1 && ((r = read(0, k + n, kn - 1 - n)) > 0 || (r < 0 && errno == EINTR))) if (r > 0) { n += (size_t)r; if (memchr(k, '\n', n)) break; }
	{ int nul = open("/dev/null", O_RDONLY | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); close(nul); } }
	k[n] = 0; k[strcspn(k, "\n")] = 0; n = strlen(k);
	size_t w = 0; for (size_t i = 0; i < n; i++) if (k[i] != '\r') k[w++] = k[i];
	explicit_bzero(k + w, n - w); k[w] = 0; return w;
}
/* BitLocker's recovery key, 48 digits with or without dashes and spaces: written as BitLocker writes it (8 groups of 6) */
static void cr_recovery_form(char *k, size_t kn)
{
	char d[64]; size_t n = 0;
	for (const char *c = k; *c; c++) { if (*c == ' ' || *c == '-') continue; if (*c < '0' || *c > '9' || n >= 48) { explicit_bzero(d, sizeof d); return; } d[n++] = *c; }
	if (n != 48) { explicit_bzero(d, sizeof d); return; }
	size_t w = 0; for (size_t i = 0; i < 48 && w + 2 < kn; i++) { if (i && i % 6 == 0) k[w++] = '-'; k[w++] = d[i]; } k[w] = 0; explicit_bzero(d, sizeof d);
}
/* cryptsetup with ARGV (argv[0] its path), the key (if any) on its standard input through a pipe; its first words of
   error into ERR. Its environment: PATH and DM_DISABLE_UDEV only. Returns its exit status, or 127. */
static int cr_run(char *const argv[], const char *key, size_t kl, char *err, size_t en)
{
	int kp[2], ep[2]; if (pipe2(kp, O_CLOEXEC) || pipe2(ep, O_CLOEXEC)) return 127;
	pid_t pid = fork(); if (pid < 0) { close(kp[0]); close(kp[1]); close(ep[0]); close(ep[1]); return 127; }
	if (!pid) {
		int nul = open("/dev/null", O_WRONLY | O_CLOEXEC);
		if (dup2(kp[0], 0) < 0 || dup2(nul, 1) < 0 || dup2(ep[1], 2) < 0) _exit(127);
		char *env[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "DM_DISABLE_UDEV=1", "LC_ALL=C", NULL };
		execve(argv[0], argv, env); _exit(127);
	}
	close(kp[0]); close(ep[1]); signal(SIGPIPE, SIG_IGN);
	if (key && kl) { size_t o = 0; ssize_t w; while (o < kl && ((w = write(kp[1], key + o, kl - o)) > 0 || (w < 0 && errno == EINTR))) if (w > 0) o += (size_t)w; }
	close(kp[1]);
	size_t n = 0; ssize_t r; char sink[256];
	while ((r = read(ep[0], n < en - 1 ? err + n : sink, n < en - 1 ? en - 1 - n : sizeof sink)) > 0 || (r < 0 && errno == EINTR)) if (r > 0 && n < en - 1) n += (size_t)r;
	close(ep[0]); if (en) err[n < en ? n : en - 1] = 0;
	for (char *c = err; *c; c++) if (*c == '\n' || (unsigned char)*c < 32) *c = ' ';
	int st; while (waitpid(pid, &st, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(st) ? WEXITSTATUS(st) : 127;
}
/* the answer of these modes: one line on the answer's descriptor, and the status as Bring your files' unlock gave it */
static int cr_say(int code, const char *fmt, ...)
{
	char l[400]; va_list ap; va_start(ap, fmt); vsnprintf(l, sizeof l, fmt, ap); va_end(ap);
	size_t n = strlen(l); if (write(res_fd, l, n) < 0 || write(res_fd, "\n", 1) < 0) {}
	return code;
}
static int crypt_open(const char *p)
{
	char dev[PATH_MAX], pn[256], k[1025], err[240] = "", map[48], mp[PATH_MAX];
	if (!cr_name_ok(p)) { int nul = open("/dev/null", O_RDONLY | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); close(nul); } return cr_say(2, "No such partition: %s", p); }
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, p); snprintf(map, sizeof map, "rbl-%s", p); snprintf(mp, sizeof mp, "%s/mapper/%s", cr_dev, map);
	size_t kl = cr_read_key(k, sizeof k);   /* (read first, whatever follows: nothing started inherits it) */
	char sp[PATH_MAX]; snprintf(sp, sizeof sp, "%s/class/block/%s", cr_sys, p);
	int code = 0; struct stat st;
	if (access(sp, F_OK) || stat(dev, &st)) code = cr_say(2, "No such partition: %s", p);
	if (!code) { cr_uevent(p, "PARTNAME", pn, sizeof pn);
		if (!strcmp(pn, "RUDOLFBOOT") || !strcmp(pn, "RUDOLFMEDIA") || !strcmp(pn, "RUDOLFDATA")) code = cr_say(2, "%s is Rudolf OS's own partition: it is not opened here.", p); }
	const char *kind = code ? NULL : cr_kind(dev);
	if (!code && !kind) code = cr_say(2, "%s is not locked with BitLocker.", p);
	if (!code && cr_mounted(p)) code = cr_say(2, "%s is in use: it is not opened here.", p);
	int held = code ? 0 : cr_held(p);
	if (!code && held == 2) code = cr_say(2, "%s is in use: it is not opened here.", p);
	if (!code && !cr_checkonly && (held == 1 || !access(mp, F_OK))) code = cr_say(0, "already open") + 100;   /* (100: done, below) */
	if (!code && !kl) code = cr_say(2, "No key.");
	if (!code && !cr_bin[0]) code = cr_say(5, "BitLocker could not be opened here: cryptsetup is missing");
	if (code) { explicit_bzero(k, sizeof k); return code == 100 ? 0 : code; }
	if (!strcmp(kind, "bitlk")) cr_recovery_form(k, sizeof k);
	kl = strlen(k);
	/* the key checked first, in cryptsetup alone (no device mapper): a wrong password is 2, a wrong recovery key 1 (cryptsetup
	   says nothing then); either is "does not open it", never "could not be opened here" */
	char *t[] = { cr_bin, "open", "--type", (char *)kind, "--readonly", "--test-passphrase", "--key-file=-", dev, NULL };
	int r = cr_run(t, k, kl, err, sizeof err);
	if (!r && !cr_checkonly) { char *o[] = { cr_bin, "open", "--type", (char *)kind, "--readonly", "--key-file=-", dev, map, NULL }; r = cr_run(o, k, kl, err, sizeof err); if (r) r = 5; }
	explicit_bzero(k, sizeof k);
	if (!r) return cr_say(0, "opened (read-only)");
	if (r == 1 || r == 2) return cr_say(3, "That key does not open it.");
	return cr_say(5, "%s could not be opened here: %.200s", !strcmp(kind, "bitlk") ? "BitLocker" : "The encrypted volume", err);
}
static int crypt_close(const char *p)
{
	if (!cr_name_ok(p)) return cr_say(2, "No such partition: %s", p);
	char map[48], mp[PATH_MAX], err[240] = ""; snprintf(map, sizeof map, "rbl-%s", p); snprintf(mp, sizeof mp, "%s/mapper/%s", cr_dev, map);
	if (access(mp, F_OK)) return cr_say(0, "not open");
	if (!cr_bin[0]) return cr_say(5, "cryptsetup is missing");
	char *c[] = { cr_bin, "close", map, NULL }; int r = cr_run(c, NULL, 0, err, sizeof err);
	return r ? cr_say(5, "%s could not be closed: %.200s", map, err) : cr_say(0, "closed");
}
