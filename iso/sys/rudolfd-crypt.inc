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
 * The modes that write a volume (crypt-make, crypt-resize, crypt-passphrase, crypt-test-recovery: below, 1.6.4 Part 5, item 4,
 * step 2), each for RUDOLFDATA alone, matched by the GPT partition GUID recorded at install. (Part numbers here before the
 * 1.6.4 plan's renumbering of 2026-12-07: Part 9 is now Part 5, Part 8 is now Part 4.)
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
		char want2[48]; snprintf(want2, sizeof want2, "rdnew-%s", p);   /* (1.6.4 Part 4: the installer's new RUDOLFDATA) */
		if ((!strcmp(nm, want) || !strcmp(nm, want2)) && r < 1) r = 1; else r = 2; }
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
/* all of BUF written to descriptor FD, then FD closed */
static void cr_feed(int fd, const char *buf, size_t n)
{
	size_t o = 0; ssize_t w; while (buf && o < n && ((w = write(fd, buf + o, n - o)) > 0 || (w < 0 && errno == EINTR))) if (w > 0) o += (size_t)w;
	close(fd);
}
/* cryptsetup with ARGV (argv[0] its path), the key (if any) on its standard input through a pipe, and a second key (if any:
   the new one, for luksAddKey and luksChangeKey) through a second pipe on its descriptor 3, named in ARGV as /proc/self/fd/3 (there is always a /proc; a /dev/fd is not in every start-up); its
   first words of error into ERR. Its environment: PATH, DM_DISABLE_UDEV and LC_ALL only. Returns its exit status, or 127. */
static int cr_run2(char *const argv[], const char *key, size_t kl, const char *key2, size_t k2l, char *err, size_t en)
{
	int kp[2], ep[2], np[2] = { -1, -1 }; if (pipe2(kp, O_CLOEXEC) || pipe2(ep, O_CLOEXEC) || (key2 && pipe2(np, O_CLOEXEC))) return 127;
	pid_t pid = fork(); if (pid < 0) { close(kp[0]); close(kp[1]); close(ep[0]); close(ep[1]); if (key2) { close(np[0]); close(np[1]); } return 127; }
	if (!pid) {
		int nul = open("/dev/null", O_WRONLY | O_CLOEXEC);
		/* (the second key's pipe moved above 3 first, so that the moves below never land on one another) */
		int n2 = key2 ? fcntl(np[0], F_DUPFD_CLOEXEC, 10) : -1;
		if (dup2(kp[0], 0) < 0 || dup2(nul, 1) < 0 || dup2(ep[1], 2) < 0 || (key2 && (n2 < 0 || dup2(n2, 3) < 0))) _exit(127);
		char *env[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "DM_DISABLE_UDEV=1", "LC_ALL=C", NULL };
		execve(argv[0], argv, env); _exit(127);
	}
	close(kp[0]); close(ep[1]); if (key2) close(np[0]); signal(SIGPIPE, SIG_IGN);
	if (key2) cr_feed(np[1], key2, k2l);   /* (a few bytes each: both fit in a pipe before cryptsetup reads either) */
	cr_feed(kp[1], key, key ? kl : 0);
	size_t n = 0; ssize_t r; char sink[256];
	while ((r = read(ep[0], n < en - 1 ? err + n : sink, n < en - 1 ? en - 1 - n : sizeof sink)) > 0 || (r < 0 && errno == EINTR)) if (r > 0 && n < en - 1) n += (size_t)r;
	close(ep[0]); if (en) err[n < en ? n : en - 1] = 0;
	for (char *c = err; *c; c++) if (*c == '\n' || (unsigned char)*c < 32) *c = ' ';
	int st; while (waitpid(pid, &st, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(st) ? WEXITSTATUS(st) : 127;
}
static int cr_run(char *const argv[], const char *key, size_t kl, char *err, size_t en) { return cr_run2(argv, key, kl, NULL, 0, err, en); }
/* the answer of these modes: one line on the answer's descriptor, and the status as Bring your files' unlock gave it */
static int cr_say(int code, const char *fmt, ...)
{
	char l[400]; va_list ap; va_start(ap, fmt); vsnprintf(l, sizeof l, fmt, ap); va_end(ap);
	size_t n = strlen(l); if (write(res_fd, l, n) < 0 || write(res_fd, "\n", 1) < 0) {}
	return code;
}
/* a LUKS2 volume's label is LABEL (the binary header's, at 24) */
static int cr_luks_label_is(const char *dev, const char *label)
{
	unsigned char h[256]; int f = open(dev, O_RDONLY | O_CLOEXEC); if (f < 0) return 0;
	ssize_t n = pread(f, h, sizeof h, 0); close(f); if (n < (ssize_t)sizeof h || memcmp(h, "LUKS\xba\xbe", 6) || h[7] != 2) return 0;
	char l[49]; memcpy(l, h + 24, 48); l[48] = 0; return !strcmp(l, label);
}
/* a LUKS2 volume's UUID (the binary header's, at 168), or -1 */
static int cr_luks_uuid(const char *dev, char *out, size_t on)
{
	unsigned char h[256]; int f = open(dev, O_RDONLY | O_CLOEXEC); if (f < 0) return -1;
	ssize_t n = pread(f, h, sizeof h, 0); close(f); if (n < (ssize_t)sizeof h || memcmp(h, "LUKS\xba\xbe", 6) || h[7] != 2) return -1;
	char u[41]; memcpy(u, h + 168, 40); u[40] = 0; if (strlen(u) != 36 || on < 37) return -1;
	for (int i = 0; i < 36; i++) { char c = u[i]; if (i == 8 || i == 13 || i == 18 || i == 23) { if (c != '-') return -1; } else if (!isxdigit((unsigned char)c)) return -1; }
	snprintf(out, on, "%s", u); return 0;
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
	/* (1.6.4 Part 4: an encrypted RUDOLFDATA on an MBR drive, Install here's, has no partition name: known by its LUKS2 label) */
	if (!code && !strcmp(kind, "luks") && cr_luks_label_is(dev, "RUDOLFDATA")) code = cr_say(2, "%s is Rudolf OS's own partition: it is not opened here.", p);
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
	/* (1.6.4 Part 4: or the installer's new RUDOLFDATA, rdnew-PART, crypt-open-new's) */
	if (access(mp, F_OK)) { snprintf(map, sizeof map, "rdnew-%s", p); snprintf(mp, sizeof mp, "%s/mapper/%s", cr_dev, map); }
	if (access(mp, F_OK)) return cr_say(0, "not open");
	if (!cr_bin[0]) return cr_say(5, "cryptsetup is missing");
	char *c[] = { cr_bin, "close", map, NULL }; int r = cr_run(c, NULL, 0, err, sizeof err);
	return r ? cr_say(5, "%s could not be closed: %.200s", map, err) : cr_say(0, "closed");
}

/* ---- 1.6.4 (docs/plan-1.6.4.md Part 5, item 4, step 2): the modes that write a volume, for RUDOLFDATA alone ----------------
 *
 *   drives-home crypt-make PART         (the installer, Part 4) RUDOLFDATA made a LUKS2 volume: the passphrase on standard
 *                                       input; a recovery key made here (48 digits, 8 groups of 6) in a second keyslot; each
 *                                       tried once. Answers "recovery KEY" (shown once by the installer, kept nowhere here),
 *                                       then "made". PART must be the partition named RUDOLFDATA whose GPT unique GUID is the
 *                                       one the installer recorded for it (cr_rec_inst), not mounted and not held.
 *   drives-home crypt-resize            the running system's encrypted RUDOLFDATA (the volume /persist is on) made as large as
 *                                       its partition, after the table was grown (Part 5, item 1): the passphrase or the
 *                                       recovery key on standard input (the volume key stays in the kernel's keyring, which
 *                                       cryptsetup's resize cannot read back); checked by the mapping's size afterwards
 *   drives-home crypt-passphrase        its passphrase changed: on standard input the current passphrase or the recovery key,
 *                                       a newline, the new passphrase. The recovery key's keyslot is kept as it is.
 *   drives-home crypt-test-recovery     the recovery key on standard input tried against its own keyslot only (nothing changed)
 *   (1.6.4 Part 4: crypt-make, crypt-open-new and crypt-test-recovery PART for Install here's MBR drive too: cr_is_mbrdata)
 *   drives-home crypt-recovery-show     (Part 4, step 2) the recovery key install.sh just made, from cr_rec_key (memory, root's):
 *                                       "recovery KEY"; removed by a crypt-test-recovery PART that it passes
 *
 * Rudolf OS's partition is found by what it is, never by a name or a number from the caller alone: the partition the kernel
 * has must be the GPT entry named RUDOLFDATA (the drive's own table read here, its two checksums checked, the entry's first
 * sector and length the kernel's), whose unique GUID is the one recorded at install (/persist/etc/rudolfdata.guid while
 * Rudolf OS runs; the installer's own record for crypt-make). For the three modes of the running system no partition is
 * named at all: it is the one under the mapping /persist is mounted from, and that mapping must be a LUKS2 one.
 * Keyslot 0 is the passphrase's, keyslot 1 the recovery key's; nothing here ever removes keyslot 1.
 * Answers and statuses as crypt-open's: 0 done, 2 refused (nothing started), 3 the key does not open it, 5 it could not be
 * done here (cryptsetup's words), 6 Rudolf OS's partition is not encrypted.
 */
static char cr_rec_own[PATH_MAX] = "/persist/etc/rudolfdata.guid", cr_rec_inst[PATH_MAX] = "/run/rudolf/install/rudolfdata.guid";
static char cr_persist[PATH_MAX] = "/persist", cr_persist_mm[32] = "";
static char cr_rec_key[PATH_MAX] = "/run/rudolf/install/recovery-key";   /* (1.6.4 Part 4: install.sh's, for its last page) */
static void cr_rec_forget(void)
{
	int f = open(cr_rec_key, O_WRONLY | O_NOFOLLOW | O_CLOEXEC); if (f >= 0) { char z[128] = {0}; if (write(f, z, sizeof z) < 0) {} fsync(f); close(f); }
	unlink(cr_rec_key);
}
static int cr_fastkdf;   /* (host tests only: PBKDF2 at 1000 rounds, so that a test does not take a minute per key) */
static void cr_init_w(void)
{
	cr_init();
#ifdef RR_TEST
	snprintf(cr_rec_own, sizeof cr_rec_own, "%s", rr_env("RR_TEST_REC_OWN", cr_rec_own)); snprintf(cr_rec_inst, sizeof cr_rec_inst, "%s", rr_env("RR_TEST_REC_INST", cr_rec_inst));
	snprintf(cr_rec_key, sizeof cr_rec_key, "%s", rr_env("RR_TEST_REC_KEY", cr_rec_key));
	snprintf(cr_persist_mm, sizeof cr_persist_mm, "%s", rr_env("RR_TEST_PERSIST_MM", "")); cr_fastkdf = !strcmp(rr_env("RR_TEST_FASTKDF", "0"), "1");
#endif
}
static int cr_readfile(const char *path, char *out, size_t on)
{
	FILE *f = fopen(path, "re"); if (!f) { out[0] = 0; return -1; }
	if (!fgets(out, (int)on, f)) out[0] = 0; fclose(f); out[strcspn(out, "\n")] = 0; return out[0] ? 0 : -1;
}
static int cr_guid_ok(const char *g)
{
	if (strlen(g) != 36) return 0;
	for (int i = 0; i < 36; i++) { char c = g[i]; if (i == 8 || i == 13 || i == 18 || i == 23) { if (c != '-') return 0; } else if (!isxdigit((unsigned char)c)) return 0; }
	return 1;
}
static unsigned long long cr_le(const unsigned char *b, int n) { unsigned long long v = 0; for (int i = n - 1; i >= 0; i--) v = v << 8 | b[i]; return v; }
/* 0: partition P (as the kernel has it) is the GPT entry named RUDOLFDATA whose unique GUID is GUID; else WHY says what it is not */
static int cr_is_gptdata(const char *p, const char *guid, char *why, size_t wn)
{
	char sp[PATH_MAX], real[PATH_MAX], v[64], disk[64];
	snprintf(sp, sizeof sp, "%s/class/block/%s", cr_sys, p);
	if (!realpath(sp, real)) { snprintf(why, wn, "No such partition: %s", p); return -1; }
	char f[PATH_MAX + 16]; snprintf(f, sizeof f, "%s/partition", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s is not a partition.", p); return -1; }
	unsigned long n = strtoul(v, NULL, 10);
	snprintf(f, sizeof f, "%s/start", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s's place on its drive is not known.", p); return -1; }
	unsigned long long kstart = strtoull(v, NULL, 10);
	snprintf(f, sizeof f, "%s/size", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s's size is not known.", p); return -1; }
	unsigned long long ksize = strtoull(v, NULL, 10);
	char *sl = strrchr(real, '/'); if (!sl) return -1; *sl = 0; sl = strrchr(real, '/');
	snprintf(disk, sizeof disk, "%s", sl ? sl + 1 : ""); if (!cr_name_ok(disk)) { snprintf(why, wn, "%s's drive was not found.", p); return -1; }
	unsigned ss = 512; snprintf(f, sizeof f, "%s/class/block/%s/queue/logical_block_size", cr_sys, disk);
	if (!cr_readfile(f, v, sizeof v)) { ss = (unsigned)strtoul(v, NULL, 10); if (ss != 512 && ss != 4096) ss = 512; }
	char dd[PATH_MAX]; snprintf(dd, sizeof dd, "%s/%s", cr_dev, disk);
	int fd = open(dd, O_RDONLY | O_CLOEXEC); if (fd < 0) { snprintf(why, wn, "%s's drive cannot be read.", p); return -1; }
	unsigned char h[4096]; int r = -1; unsigned char *ents = NULL;
	if (pread(fd, h, ss, ss) != (ssize_t)ss || memcmp(h, "EFI PART", 8)) { snprintf(why, wn, "%s is not on a GPT drive.", p); goto out; }
	unsigned hs = (unsigned)cr_le(h + 12, 4); uint32_t hcrc = (uint32_t)cr_le(h + 16, 4);
	if (hs < 92 || hs > ss) { snprintf(why, wn, "%s's drive has a table that is not whole.", p); goto out; }
	memset(h + 16, 0, 4); if ((uint32_t)crc32(0, h, hs) != hcrc) { snprintf(why, wn, "%s's drive's partition table does not check (its header).", p); goto out; }
	unsigned long long elba = cr_le(h + 72, 8); unsigned ne = (unsigned)cr_le(h + 80, 4), es = (unsigned)cr_le(h + 84, 4); uint32_t ecrc = (uint32_t)cr_le(h + 88, 4);
	if (es < 128 || es > 1024 || (es & 7) || !ne || ne > 1024 || n < 1 || n > ne) { snprintf(why, wn, "%s is not an entry of its drive's table.", p); goto out; }
	size_t eb = (size_t)ne * es; ents = malloc(eb); if (!ents) goto out;
	if (pread(fd, ents, eb, (off_t)(elba * ss)) != (ssize_t)eb || (uint32_t)crc32(0, ents, (uInt)eb) != ecrc) { snprintf(why, wn, "%s's drive's partition table does not check (its entries).", p); goto out; }
	const unsigned char *e = ents + (size_t)(n - 1) * es;
	char name[40] = ""; for (int i = 0; i < 36; i++) { unsigned c = (unsigned)cr_le(e + 56 + 2 * i, 2); if (!c) break; name[i] = c < 128 ? (char)c : '?'; name[i + 1] = 0; }
	char g[40]; snprintf(g, sizeof g, "%08llX-%04llX-%04llX-%02X%02X-%02X%02X%02X%02X%02X%02X", cr_le(e + 16, 4), cr_le(e + 20, 2), cr_le(e + 22, 2), e[24], e[25], e[26], e[27], e[28], e[29], e[30], e[31]);
	unsigned long long a = cr_le(e + 32, 8), b = cr_le(e + 40, 8), sec = ss / 512;
	if (strcmp(name, "RUDOLFDATA")) snprintf(why, wn, "%s is not Rudolf OS's partition (RUDOLFDATA).", p);
	else if (!guid || strcasecmp(g, guid)) snprintf(why, wn, "%s is a RUDOLFDATA, but not the one recorded when Rudolf OS was installed.", p);
	else if (a * sec != kstart || (b - a + 1) * sec != ksize) snprintf(why, wn, "%s as the kernel has it is not its table's entry (the table changed and the kernel was not told).", p);
	else r = 0;
out:
	free(ents); close(fd); return r;
}
/* 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 to 3): Install here lays its drive out with an MBR (the disc image's own table,
 * which the firmware, the boot files' replacement and the start-up all read), whose partitions have no name and no GUID. An
 * encrypted Install here is known by records of its own, as strict as the GPT's:
 *   the installer's (cr_rec_inst)  "mbr:N:START:SIZE": the partition the installer just wrote, entry N of the drive's MBR,
 *                                  of type 0x83, START and SIZE (512-byte sectors) as the table and the kernel both have them;
 *   the running system's           "luks:UUID": the same kind of entry, the kernel's partition exactly the entry, and on it a
 *   (cr_rec_own, on RUDOLFDATA)    LUKS2 volume labelled RUDOLFDATA whose UUID is the one made at install (the disk signature
 *                                  is not used: Replace the boot files gives the drive a new one).
 * A GUID record is the GPT's, as before (install beside another system). */
static int cr_is_mbrdata(const char *p, const char *rec, char *why, size_t wn)
{
	char sp[PATH_MAX], real[PATH_MAX], v[64], disk[64], f[PATH_MAX + 16];
	unsigned long rn = 0; unsigned long long rs = 0, rz = 0; char ru[64] = "";
	if (!strncmp(rec, "mbr:", 4)) { char tail; if (sscanf(rec + 4, "%lu:%llu:%llu%c", &rn, &rs, &rz, &tail) != 3 || rn < 1 || rn > 4 || !rz) { snprintf(why, wn, "The installer's record of its partition is not readable."); return -1; } }
	else if (!strncmp(rec, "luks:", 5) && cr_guid_ok(rec + 5)) snprintf(ru, sizeof ru, "%s", rec + 5);
	else { snprintf(why, wn, "The record of Rudolf OS's partition is not readable."); return -1; }
	snprintf(sp, sizeof sp, "%s/class/block/%s", cr_sys, p);
	if (!realpath(sp, real)) { snprintf(why, wn, "No such partition: %s", p); return -1; }
	snprintf(f, sizeof f, "%s/partition", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s is not a partition.", p); return -1; }
	unsigned long n = strtoul(v, NULL, 10);
	snprintf(f, sizeof f, "%s/start", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s's place on its drive is not known.", p); return -1; }
	unsigned long long kstart = strtoull(v, NULL, 10);
	snprintf(f, sizeof f, "%s/size", real); if (cr_readfile(f, v, sizeof v)) { snprintf(why, wn, "%s's size is not known.", p); return -1; }
	unsigned long long ksize = strtoull(v, NULL, 10);
	char *sl = strrchr(real, '/'); if (!sl) return -1; *sl = 0; sl = strrchr(real, '/');
	snprintf(disk, sizeof disk, "%s", sl ? sl + 1 : ""); if (!cr_name_ok(disk)) { snprintf(why, wn, "%s's drive was not found.", p); return -1; }
	unsigned ss = 512; snprintf(f, sizeof f, "%s/class/block/%s/queue/logical_block_size", cr_sys, disk);
	if (!cr_readfile(f, v, sizeof v)) { ss = (unsigned)strtoul(v, NULL, 10); if (ss != 512 && ss != 4096) ss = 512; }
	char dd[PATH_MAX]; snprintf(dd, sizeof dd, "%s/%s", cr_dev, disk);
	int fd = open(dd, O_RDONLY | O_CLOEXEC); if (fd < 0) { snprintf(why, wn, "%s's drive cannot be read.", p); return -1; }
	unsigned char m[512]; ssize_t got = pread(fd, m, sizeof m, 0); close(fd);
	if (got != (ssize_t)sizeof m || m[510] != 0x55 || m[511] != 0xaa) { snprintf(why, wn, "%s's drive has no partition table Rudolf OS made.", p); return -1; }
	if (n < 1 || n > 4) { snprintf(why, wn, "%s is not one of its drive's four partitions.", p); return -1; }
	for (int i = 0; i < 4; i++) if (m[446 + 16 * i + 4] == 0xee) { snprintf(why, wn, "%s is on a GPT drive: its record is not Install here's.", p); return -1; }
	const unsigned char *e = m + 446 + 16 * (n - 1); unsigned long long a = cr_le(e + 8, 4), b = cr_le(e + 12, 4), sec = ss / 512;
	if (e[4] != 0x83) { snprintf(why, wn, "%s is not Rudolf OS's partition (RUDOLFDATA).", p); return -1; }
	if (a * sec != kstart || b * sec != ksize) { snprintf(why, wn, "%s as the kernel has it is not its table's entry (the table changed and the kernel was not told).", p); return -1; }
	if (rn && (n != rn || a * sec != rs || b * sec != rz)) { snprintf(why, wn, "%s is not the partition the installer just made.", p); return -1; }
	if (ru[0]) {
		char pd[PATH_MAX], u[64]; snprintf(pd, sizeof pd, "%s/%s", cr_dev, p);
		if (!cr_luks_label_is(pd, "RUDOLFDATA") || cr_luks_uuid(pd, u, sizeof u)) { snprintf(why, wn, "%s is not Rudolf OS's encrypted partition.", p); return -1; }
		if (strcasecmp(u, ru)) { snprintf(why, wn, "%s is a RUDOLFDATA, but not the one made when Rudolf OS was installed.", p); return -1; }
	}
	return 0;
}
static int cr_is_rudolfdata(const char *p, const char *rec, char *why, size_t wn)
{
	if (rec && (!strncmp(rec, "mbr:", 4) || !strncmp(rec, "luks:", 5))) return cr_is_mbrdata(p, rec, why, wn);
	return cr_is_gptdata(p, rec, why, wn);
}
/* the record's form: a GPT unique GUID, Install here's "mbr:..." (the installer's) or "luks:UUID" (the running system's) */
static int cr_rec_ok(const char *g) { return cr_guid_ok(g) || !strncmp(g, "mbr:", 4) || (!strncmp(g, "luks:", 5) && cr_guid_ok(g + 5)); }
/* the running system's encrypted RUDOLFDATA: the mapping /persist is mounted from (a LUKS2 one), its one partition below it,
   checked as RUDOLFDATA by the recorded GUID. 0, or a status and its words already said. */
static int cr_own(char *part, size_t pn, char *map, size_t mn, char *dmn, size_t dn)
{
	char mm[32] = "", l[1024], f[PATH_MAX], real[PATH_MAX], v[160], why[200];
	if (cr_persist_mm[0]) snprintf(mm, sizeof mm, "%s", cr_persist_mm);
	else { FILE *m = fopen("/proc/self/mountinfo", "re");
		while (m && !mm[0] && fgets(l, sizeof l, m)) { char *fs[6] = { 0 }; char *s = l; for (int i = 0; i < 6 && s; i++) { fs[i] = s; s = strchr(s, ' '); if (s) *s++ = 0; }
			if (fs[4] && !strcmp(fs[4], cr_persist) && fs[2]) snprintf(mm, sizeof mm, "%s", fs[2]); }
		if (m) fclose(m); }
	if (!mm[0]) return cr_say(2, "The drive that keeps Rudolf OS's files was not found.");
	snprintf(f, sizeof f, "%s/dev/block/%s", cr_sys, mm);
	if (!realpath(f, real)) return cr_say(2, "The drive that keeps Rudolf OS's files was not found.");
	const char *b = strrchr(real, '/'); b = b ? b + 1 : real; snprintf(dmn, dn, "%s", b);
	snprintf(f, sizeof f, "%s/dm/uuid", real); if (cr_readfile(f, v, sizeof v)) return cr_say(6, "Rudolf OS's partition is not encrypted.");
	if (strncmp(v, "CRYPT-LUKS2-", 12)) return cr_say(6, "Rudolf OS's partition is not encrypted with LUKS2.");
	snprintf(f, sizeof f, "%s/dm/name", real); if (cr_readfile(f, v, sizeof v) || !v[0] || strlen(v) >= mn || strchr(v, '/') || v[0] == '.') return cr_say(2, "The encrypted volume's name was not found.");
	snprintf(map, mn, "%s", v);
	snprintf(f, sizeof f, "%s/slaves", real); DIR *d = opendir(f); int k = 0; struct dirent *e; part[0] = 0;
	while (d && (e = readdir(d))) { if (e->d_name[0] == '.') continue; k++; snprintf(part, pn, "%s", e->d_name); }
	if (d) closedir(d);
	if (k != 1 || !cr_name_ok(part)) return cr_say(2, "The encrypted volume is not on one partition.");
	char g[64]; if (cr_readfile(cr_rec_own, g, sizeof g) || !cr_rec_ok(g)) return cr_say(2, "Rudolf OS's partition was installed before its identity was recorded: it is not changed here.");
	if (cr_is_rudolfdata(part, g, why, sizeof why)) return cr_say(2, "%s", why);
	return 0;
}
/* two lines from standard input (each at most 1024 bytes, CR dropped); standard input is /dev/null after. 0, or -1. */
static int cr_read_two(char *a, char *b, size_t n)
{
	char buf[2100]; size_t got = 0; ssize_t r;
	while (got < sizeof buf - 1 && ((r = read(0, buf + got, sizeof buf - 1 - got)) > 0 || (r < 0 && errno == EINTR))) if (r > 0) got += (size_t)r;
	{ int nul = open("/dev/null", O_RDONLY | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); close(nul); } }
	buf[got] = 0; a[0] = b[0] = 0; int bad = got >= sizeof buf - 1;
	char *nl = strchr(buf, '\n'); if (!nl) bad = 1;
	if (!bad) { *nl = 0; char *s = nl + 1; char *nl2 = strchr(s, '\n'); if (nl2) { *nl2 = 0; if (nl2[1]) bad = 1; }
		if (strlen(buf) >= n || strlen(s) >= n) bad = 1; else { snprintf(a, n, "%s", buf); snprintf(b, n, "%s", s); } }
	explicit_bzero(buf, sizeof buf);
	for (char *k = a; k; k = k == a ? b : NULL) { size_t w = 0; for (size_t i = 0; k[i]; i++) if (k[i] != '\r') k[w++] = k[i]; k[w] = 0; }
	return bad ? -1 : 0;
}
/* the slot's test: 0 the key opens keyslot SLOT (or any, -1); 3 it does not; 5 cryptsetup could not tell */
static int cr_try(const char *dev, int slot, const char *k, char *err, size_t en)
{
	char s[8]; snprintf(s, sizeof s, "%d", slot);
	char *t[] = { cr_bin, "open", "--type", "luks2", "--test-passphrase", "--key-file=-", slot >= 0 ? "--key-slot" : (char *)dev, slot >= 0 ? s : NULL, slot >= 0 ? (char *)dev : NULL, NULL };
	int r = cr_run(t, k, strlen(k), err, en);
	return !r ? 0 : (r == 1 || r == 2) ? 3 : 5;
}
/* the keyslot is in use: 1, 0 not, -1 cryptsetup could not tell */
static int cr_slot_used(const char *dev, int slot)
{
	char s[8]; snprintf(s, sizeof s, "%d", slot);
	/* the LUKS2 header's JSON area, read here: "keyslots":{"0":{...},"1":{...}} */
	int fd = open(dev, O_RDONLY | O_CLOEXEC); if (fd < 0) return -1;
	unsigned char hd[512]; if (pread(fd, hd, sizeof hd, 0) != (ssize_t)sizeof hd || memcmp(hd, "LUKS\xba\xbe", 6) || hd[7] != 2) { close(fd); return -1; }
	unsigned long long hsz = 0; for (int i = 8; i < 16; i++) hsz = hsz << 8 | hd[i];
	if (hsz < 16384 || hsz > 4194304) { close(fd); return -1; }
	size_t jn = (size_t)hsz - 4096; char *j = malloc(jn + 1); if (!j) { close(fd); return -1; }
	ssize_t got = pread(fd, j, jn, 4096); close(fd); if (got != (ssize_t)jn) { free(j); return -1; } j[jn] = 0;
	char *ks = strstr(j, "\"keyslots\":{"); int used = -1;
	if (ks) { char want[16]; snprintf(want, sizeof want, "\"%s\":{", s); ks += 12; int depth = 1; used = 0;
		for (char *c = ks; *c && depth > 0; c++) {
			if (depth == 1 && !strncmp(c, want, strlen(want))) used = 1;
			if (*c == '{') depth++; else if (*c == '}') depth--; else if (*c == '"') { c++; while (*c && *c != '"') c++; if (!*c) break; } } }
	free(j); return used;
}
/* the LUKS2 data segment's offset, in bytes, from the header's JSON area; 0 when it is not found */
static unsigned long long cr_data_offset(const char *dev)
{
	int fd = open(dev, O_RDONLY | O_CLOEXEC); if (fd < 0) return 0;
	char j[16384]; ssize_t got = pread(fd, j, sizeof j - 1, 4096); close(fd); if (got <= 0) return 0; j[got] = 0;
	char *s = strstr(j, "\"segments\":{"); if (!s) return 0; s = strstr(s, "\"offset\":\""); if (!s) return 0;
	return strtoull(s + 10, NULL, 10);
}
static const char *cr_kdf(int i)   /* (the key derivation's arguments: cryptsetup's own choice, Argon2id; the host tests' quick one) */
{
	static const char *fast[] = { "--pbkdf", "pbkdf2", "--pbkdf-force-iterations", "1000" };
	return cr_fastkdf && i < 4 ? fast[i] : NULL;
}
#define CR_KDF (char *)cr_kdf(0), (char *)cr_kdf(1), (char *)cr_kdf(2), (char *)cr_kdf(3)
/* (an argv with the KDF's four places in it, packed: the places left NULL (cryptsetup's own defaults) taken out) */
#define CR_PACK(v) cr_pack(v, (int)(sizeof v / sizeof *v) - 1)
static void cr_pack(char **v, int n) { int w = 0; for (int i = 0; i < n; i++) if (v[i]) v[w++] = v[i]; v[w] = NULL; }
static int crypt_make(const char *p)
{
	char dev[PATH_MAX], pn[256], k[1025], err[240] = "", why[200] = "", g[64];
	size_t kl = cr_read_key(k, sizeof k);
	int code = 0;
	if (!cr_name_ok(p)) code = cr_say(2, "No such partition: %s", p);
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, p);
	if (!code && (cr_readfile(cr_rec_inst, g, sizeof g) || !(cr_guid_ok(g) || !strncmp(g, "mbr:", 4)))) code = cr_say(2, "The installer did not record which partition it made: nothing is encrypted.");
	/* (a GPT entry has its name; Install here's MBR entry has none, and is known by the installer's "mbr:" record alone) */
	if (!code && cr_guid_ok(g)) { cr_uevent(p, "PARTNAME", pn, sizeof pn); if (strcmp(pn, "RUDOLFDATA")) code = cr_say(2, "%s is not Rudolf OS's partition (RUDOLFDATA): only it is encrypted here.", p); }
	if (!code && cr_is_rudolfdata(p, g, why, sizeof why)) code = cr_say(2, "%s", why);
	if (!code && (cr_mounted(p) || cr_held(p))) code = cr_say(2, "%s is in use: it is not encrypted here.", p);
	if (!code && kl < 8) code = cr_say(2, "The passphrase is too short: at least 8 characters.");
	if (!code && !cr_bin[0]) code = cr_say(5, "Rudolf OS's partition could not be encrypted here: cryptsetup is missing");
	if (code) { explicit_bzero(k, sizeof k); return code; }
	/* the recovery key: 48 random digits, as 8 groups of 6 (the prompt takes them with or without the dashes) */
	char rk[64]; size_t rn = 0; unsigned char rb[64];
	while (rn < 48) { if (getrandom(rb, sizeof rb, 0) != (ssize_t)sizeof rb) { explicit_bzero(k, sizeof k); return cr_say(5, "no random numbers for the recovery key"); }
		for (size_t i = 0; i < sizeof rb && rn < 48; i++) if (rb[i] < 250) { rk[rn++] = (char)('0' + rb[i] % 10); } }
	explicit_bzero(rb, sizeof rb); rk[48] = 0; cr_recovery_form(rk, sizeof rk);
	char *fm[] = { cr_bin, "luksFormat", "-q", "--type", "luks2", "--label", "RUDOLFDATA", "--key-slot", "0", "--key-file=-", CR_KDF, dev, NULL }; CR_PACK(fm);
	int r = cr_run(fm, k, kl, err, sizeof err);
	if (r) { explicit_bzero(k, sizeof k); explicit_bzero(rk, sizeof rk); return cr_say(5, "Rudolf OS's partition could not be encrypted: %.200s", err); }
	char *ad[] = { cr_bin, "luksAddKey", "-q", "--key-slot", "1", "--key-file=-", CR_KDF, dev, "/proc/self/fd/3", NULL }; CR_PACK(ad);
	r = cr_run2(ad, k, kl, rk, strlen(rk), err, sizeof err);
	int t0 = r ? 5 : cr_try(dev, 0, k, err, sizeof err), t1 = r ? 5 : cr_try(dev, 1, rk, err, sizeof err);
	explicit_bzero(k, sizeof k);
	if (r || t0 || t1) { explicit_bzero(rk, sizeof rk); return cr_say(5, "Rudolf OS's partition was encrypted, but its %s did not open it: it must be made again. %.160s", t0 ? "passphrase" : "recovery key", err); }
	cr_say(0, "recovery %s", rk); explicit_bzero(rk, sizeof rk);
	/* (1.6.4 Part 4: the volume's UUID, which the installer records on it as "luks:UUID" for the running system) */
	char u[64]; if (!cr_luks_uuid(dev, u, sizeof u)) cr_say(0, "uuid %s", u);
	return cr_say(0, "made");
}
/* 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 and 3): the installer's two steps after crypt-make, on the partition its record
 * names (cr_rec_inst, as crypt-make checks it) and nothing else:
 *   drives-home crypt-open-new PART           the new RUDOLFDATA opened read-write as /dev/mapper/rdnew-PART, the passphrase (or
 *                                             the recovery key) on standard input, for its file system to be made and filled;
 *                                             closed with crypt-close PART
 *   drives-home crypt-test-recovery PART      the recovery key, as the person typed it on the installer's last page, tried
 *                                             against its own keyslot (keyslot 1) only. */
static int cr_new(const char *p, char *dev, size_t dn)
{
	char g[64], why[200];
	if (!cr_name_ok(p)) return cr_say(2, "No such partition: %s", p);
	snprintf(dev, dn, "%s/%s", cr_dev, p);
	if (cr_readfile(cr_rec_inst, g, sizeof g) || !(cr_guid_ok(g) || !strncmp(g, "mbr:", 4))) return cr_say(2, "The installer did not record which partition it made.");
	if (cr_is_rudolfdata(p, g, why, sizeof why)) return cr_say(2, "%s", why);
	if (!cr_luks_label_is(dev, "RUDOLFDATA")) return cr_say(2, "%s is not Rudolf OS's encrypted partition.", p);
	if (!cr_bin[0]) return cr_say(5, "cryptsetup is missing");
	return 0;
}
static int crypt_open_new(const char *p)
{
	char dev[PATH_MAX], k[1025], err[240] = "", map[48], mp[PATH_MAX];
	size_t kl = cr_read_key(k, sizeof k);
	int code = cr_new(p, dev, sizeof dev);
	snprintf(map, sizeof map, "rdnew-%s", p); snprintf(mp, sizeof mp, "%s/mapper/%s", cr_dev, map);
	if (!code && cr_mounted(p)) code = cr_say(2, "%s is in use.", p);
	int held = code ? 0 : cr_held(p);
	if (!code && held == 2) code = cr_say(2, "%s is in use.", p);
	if (!code && (held == 1 || !access(mp, F_OK))) code = cr_say(0, "already open") + 100;
	if (!code && !kl) code = cr_say(2, "No key.");
	if (code) { explicit_bzero(k, sizeof k); return code == 100 ? 0 : code; }
	if (cr_try(dev, -1, k, err, sizeof err)) { cr_recovery_form(k, sizeof k); kl = strlen(k); }
	char *o[] = { cr_bin, "open", "--type", "luks2", "--key-file=-", dev, map, NULL }, *t[] = { cr_bin, "open", "--type", "luks2", "--test-passphrase", "--key-file=-", dev, NULL };
	int r = cr_run(cr_checkonly ? t : o, k, kl, err, sizeof err); explicit_bzero(k, sizeof k);
	if (r == 1 || r == 2) return cr_say(3, "That key does not open it.");
	if (r) return cr_say(5, "The new partition could not be opened: %.200s", err);
	return cr_say(0, "opened %s", map);
}
static int crypt_test_recovery_new(const char *p)
{
	char dev[PATH_MAX], k[1025], err[240] = "";
	size_t kl = cr_read_key(k, sizeof k);
	int code = cr_new(p, dev, sizeof dev);
	if (!code && !kl) code = cr_say(2, "No key.");
	if (code) { explicit_bzero(k, sizeof k); return code; }
	cr_recovery_form(k, sizeof k);
	int t = cr_try(dev, 1, k, err, sizeof err); explicit_bzero(k, sizeof k);
	if (t == 3) return cr_say(3, "That is not the recovery key just made: check it against what was written down.");
	if (t) return cr_say(5, "The recovery key could not be tried here: %.200s", err);
	cr_rec_forget();   /* (proved: the copy the installer's last page showed is no longer needed) */
	return cr_say(0, "The recovery key opens the new partition.");
}
/* 1.6.4 (Part 4, step 2): drives-home crypt-recovery-show: the recovery key the install just made (install.sh keeps it only in
   cr_rec_key, memory, root's, 0600), for the installer's last page. It stays there until the page has had it typed back
   (crypt-test-recovery PART, which removes it) or the computer restarts (/run is memory); it is never written anywhere else. */
static int crypt_recovery_show(void)
{
	char k[128];
	struct stat st; int own = !lstat(cr_rec_key, &st) && S_ISREG(st.st_mode) && !(st.st_mode & 077);
#ifndef RR_TEST
	own = own && st.st_uid == 0;   /* (root's only, outside the host tests) */
#endif
	if (!own) return cr_say(2, "No recovery key is waiting to be shown (it was checked already, or the computer restarted).");
	if (cr_readfile(cr_rec_key, k, sizeof k)) return cr_say(2, "No recovery key is waiting to be shown (it was checked already, or the computer restarted).");
	size_t L = strlen(k), i; int ok = L == 55;
	for (i = 0; ok && i < L; i++) ok = (i % 7 == 6) ? k[i] == '-' : (k[i] >= '0' && k[i] <= '9');
	if (!ok) { explicit_bzero(k, sizeof k); return cr_say(5, "The recovery key kept for this page is not one."); }
	cr_say(0, "recovery %s", k); explicit_bzero(k, sizeof k);
	return 0;
}
static int crypt_resize(void)
{
	char part[64], map[128], dmn[64], k[1025], err[240] = "", dev[PATH_MAX], f[PATH_MAX], v[64];
	size_t kl = cr_read_key(k, sizeof k);
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn);
	if (!code && !kl) code = cr_say(2, "The passphrase or the recovery key is needed to make the encrypted partition larger.");
	if (!code && !cr_bin[0]) code = cr_say(5, "cryptsetup is missing");
	if (code) { explicit_bzero(k, sizeof k); return code; }
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	if (cr_try(dev, -1, k, err, sizeof err)) { cr_recovery_form(k, sizeof k); kl = strlen(k); }   /* (a recovery key typed without its dashes) */
	char *rz[] = { cr_bin, "resize", "--key-file=-", map, NULL };
	int r = cr_run(rz, k, kl, err, sizeof err); explicit_bzero(k, sizeof k);
	if (r == 1 || r == 2) return cr_say(3, "That key does not open it.");
	if (r) return cr_say(5, "The encrypted volume could not be made larger: %.200s", err);
	/* checked: the mapping now covers the whole partition but the header */
	snprintf(f, sizeof f, "%s/class/block/%s/size", cr_sys, part); unsigned long long ps = cr_readfile(f, v, sizeof v) ? 0 : strtoull(v, NULL, 10);
	snprintf(f, sizeof f, "%s/class/block/%s/size", cr_sys, dmn); unsigned long long ms = cr_readfile(f, v, sizeof v) ? 0 : strtoull(v, NULL, 10);
	unsigned long long off = cr_data_offset(dev);
	if (!ps || !off || ms * 512 + off != ps * 512) return cr_say(5, "The encrypted volume did not take the partition's new size (%llu of %llu sectors).", ms, ps);
	return cr_say(0, "resized %llu", ms);
}
static int crypt_passphrase(void)
{
	char part[64], map[128], dmn[64], old[1025], nw[1025], err[240] = "", dev[PATH_MAX];
	int bad = cr_read_two(old, nw, sizeof old);
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn);
	if (!code && (bad || !old[0])) code = cr_say(2, "The current passphrase (or the recovery key) and the new one, one to a line.");
	if (!code && strlen(nw) < 8) code = cr_say(2, "The new passphrase is too short: at least 8 characters.");
	if (!code && !cr_bin[0]) code = cr_say(5, "cryptsetup is missing");
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	if (!code && cr_slot_used(dev, 1) != 1) code = cr_say(5, "The encrypted partition has no recovery key: its passphrase is not changed here.");
	if (code) { explicit_bzero(old, sizeof old); explicit_bzero(nw, sizeof nw); return code; }
	int r, which = cr_try(dev, 0, old, err, sizeof err) == 0 ? 0 : -1;
	if (which < 0) { char rk[1025]; snprintf(rk, sizeof rk, "%s", old); cr_recovery_form(rk, sizeof rk);
		if (!cr_try(dev, 1, rk, err, sizeof err)) { which = 1; snprintf(old, sizeof old, "%s", rk); } explicit_bzero(rk, sizeof rk); }
	if (which < 0) { explicit_bzero(old, sizeof old); explicit_bzero(nw, sizeof nw); return cr_say(3, "That key does not open it."); }
	if (which == 0) {
		/* the passphrase: changed in its own keyslot (cryptsetup writes the new one before the old is removed) */
		char *ch[] = { cr_bin, "luksChangeKey", "-q", "--key-slot", "0", "--key-file=-", CR_KDF, dev, "/proc/self/fd/3", NULL }; CR_PACK(ch);
		r = cr_run2(ch, old, strlen(old), nw, strlen(nw), err, sizeof err);
	} else {
		/* the recovery key (the passphrase forgotten): keyslot 0 emptied, then the new passphrase put there; the recovery key
		   opens the volume throughout, so a stop between the two leaves a computer that still starts */
		r = 0;
		if (cr_slot_used(dev, 0) == 1) { char *kk[] = { cr_bin, "luksKillSlot", "-q", "--key-file=-", dev, "0", NULL }; r = cr_run(kk, old, strlen(old), err, sizeof err); }
		if (!r) { char *ad[] = { cr_bin, "luksAddKey", "-q", "--key-slot", "0", "--key-file=-", CR_KDF, dev, "/proc/self/fd/3", NULL }; CR_PACK(ad);
			r = cr_run2(ad, old, strlen(old), nw, strlen(nw), err, sizeof err); }
	}
	int t = r ? 5 : cr_try(dev, 0, nw, err, sizeof err);
	explicit_bzero(old, sizeof old); explicit_bzero(nw, sizeof nw);
	if (r || t) return cr_say(5, "The passphrase could not be changed: %.200s", err);
	if (cr_slot_used(dev, 1) != 1) return cr_say(5, "The passphrase was changed, but the recovery key's keyslot is not there.");
	return cr_say(0, "changed");
}
static int crypt_test_recovery(void)
{
	char part[64], map[128], dmn[64], k[1025], err[240] = "", dev[PATH_MAX];
	size_t kl = cr_read_key(k, sizeof k);
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn);
	if (!code && !kl) code = cr_say(2, "No key.");
	if (!code && !cr_bin[0]) code = cr_say(5, "cryptsetup is missing");
	if (code) { explicit_bzero(k, sizeof k); return code; }
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	cr_recovery_form(k, sizeof k);
	int t = cr_try(dev, 1, k, err, sizeof err); explicit_bzero(k, sizeof k);
	if (t == 3) return cr_say(3, "That is not this computer's recovery key.");
	if (t) return cr_say(5, "The recovery key could not be tried here: %.200s", err);
	return cr_say(0, "The recovery key opens Rudolf OS's partition.");
}

/* ---- 1.6.4 (docs/plan-1.6.4.md Part 4, item 5): the TPM with a PIN ----------------------------------------------------------
 *   drives-home crypt-tpm-pin      the current passphrase or the recovery key, a newline, the PIN (6 to 12 digits), on standard
 *                                  input: the running system's RUDOLFDATA given a third key, a secret the TPM keeps sealed to PCR 7
 *                                  (Secure Boot as it is now) and the PIN (rudolf-unlock's tpm-seal, built as disktpm): keyslot 2
 *                                  and the header's token "rudolf-tpm2" (id 2), replacing any before; then the PIN tried once
 *                                  (test-pin) to prove it opens it, or both taken out again. Refused when Secure Boot is off (PCR
 *                                  7 would then hold nothing worth sealing to), there is no TPM 2.0, or (1.6.5) it holds no SHA-256
 *                                  measurement of Secure Boot; what was set before stays as it was.
 *   drives-home crypt-tpm-off      the current passphrase or the recovery key on standard input: keyslot 2 and the token removed
 *                                  (the passphrase and the recovery key, keyslots 0 and 1, never touched)
 *   drives-home crypt-tpm-status   one line of JSON: {"chip","pin","state":"none|ok|unbound|changed|locked|nochip","left"} (Settings' row;
 *                                  "changed": PCR 7 moved since, the start-up asks for the passphrase and the page offers to set the
 *                                  PIN again; "unbound", 1.6.5: the PIN opens it, but the TPM holds no measurement of Secure Boot)
 * Statuses as the other modes: 0 done, 2 refused, 3 the key does not open it, 5 not done, 6 not encrypted. */
static char cr_tpmbin[PATH_MAX] = "/usr/lib/rudolf/root/disktpm";
#define CR_SB_VAR "/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c"
static void cr_init_tpm(void)
{
	cr_init_w();
#ifdef RR_TEST
	snprintf(cr_tpmbin, sizeof cr_tpmbin, "%s", rr_env("RR_TEST_DISKTPM", cr_tpmbin));
#endif
}
/* disktpm (rudolf-unlock) with ARGV, IN on its standard input, its standard output into OUT (at most ON-1 bytes) and its first
   words of error into ERR. Its environment: PATH only (the host tests' TPM address as well). Its exit status, or 127. */
static int cr_run_out(char *const argv[], const char *in, size_t inl, char *out, size_t on, char *err, size_t en)
{
	int ip[2], op[2], ep[2]; if (pipe2(ip, O_CLOEXEC) || pipe2(op, O_CLOEXEC) || pipe2(ep, O_CLOEXEC)) return 127;
	pid_t pid = fork(); if (pid < 0) return 127;
	if (!pid) {
		if (dup2(ip[0], 0) < 0 || dup2(op[1], 1) < 0 || dup2(ep[1], 2) < 0) _exit(127);
		char tcp[96] = ""; char *env[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "LC_ALL=C", NULL, NULL };
#ifdef RR_TEST
		snprintf(tcp, sizeof tcp, "RUDOLF_TPM_TCP=%s", rr_env("RUDOLF_TPM_TCP", "")); env[2] = tcp;
#endif
		(void)tcp; execve(argv[0], argv, env); _exit(127);
	}
	close(ip[0]); close(op[1]); close(ep[1]); signal(SIGPIPE, SIG_IGN);
	cr_feed(ip[1], in, in ? inl : 0);
	size_t n = 0, m = 0; ssize_t r; char sink[256]; struct pollfd pf[2] = { { op[0], POLLIN, 0 }, { ep[0], POLLIN, 0 } }; int open_ = 2;
	while (open_) {
		if (poll(pf, 2, -1) < 0) { if (errno == EINTR) continue; break; }
		for (int i = 0; i < 2; i++) if (pf[i].fd >= 0 && pf[i].revents) {
			char *dst = i ? (m < en - 1 ? err + m : sink) : (n < on - 1 ? out + n : sink); size_t room = i ? (m < en - 1 ? en - 1 - m : sizeof sink) : (n < on - 1 ? on - 1 - n : sizeof sink);
			r = read(pf[i].fd, dst, room);
			if (r > 0) { if (i && m < en - 1) m += (size_t)r; else if (!i && n < on - 1) n += (size_t)r; }
			else if (r == 0 || errno != EINTR) { close(pf[i].fd); pf[i].fd = -1; open_--; }
		}
	}
	out[n] = 0; if (en) err[m < en ? m : en - 1] = 0;
	for (char *c = err; *c; c++) if (*c == '\n' || (unsigned char)*c < 32) *c = ' ';
	int st; while (waitpid(pid, &st, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(st) ? WEXITSTATUS(st) : 127;
}
static int cr_pin_ok(const char *p) { size_t n = strlen(p); return n >= 6 && n <= 12 && strspn(p, "0123456789") == n; }
/* the current key: which keyslot it opens (0 the passphrase, 1 the recovery key, written as it was; 2 the TPM's own), else 3 */
static int cr_which(const char *dev, char *k, size_t kn, char *err, size_t en)
{
	if (!cr_try(dev, -1, k, err, en)) return 0;
	char rk[1025]; snprintf(rk, sizeof rk, "%s", k); cr_recovery_form(rk, sizeof rk);
	int ok = strcmp(rk, k) && !cr_try(dev, 1, rk, err, en); if (ok) snprintf(k, kn, "%s", rk); explicit_bzero(rk, sizeof rk);
	return ok ? 0 : 3;
}
/* keyslot 2 and token 2 taken out (KEY opens another keyslot: cryptsetup asks for one); 0, or cryptsetup's status */
static int cr_tpm_remove(const char *dev, const char *key, char *err, size_t en)
{
	int r = 0;
	if (cr_slot_used(dev, 2) == 1) { char *kk[] = { cr_bin, "luksKillSlot", "-q", "--key-file=-", (char *)dev, "2", NULL }; r = cr_run(kk, key, strlen(key), err, en); }
	char *tr_[] = { cr_bin, "token", "remove", "--token-id", "2", (char *)dev, NULL }; char e2[120];
	int t = cr_run(tr_, NULL, 0, e2, sizeof e2); (void)t;   /* (no token there: nothing to do) */
	return r;
}
static int crypt_tpm_pin(void)
{
	char part[64], map[128], dmn[64], k[1025], pin[1025], err[240] = "", dev[PATH_MAX], out[8192], sb[8] = "", f[PATH_MAX];
	int bad = cr_read_two(k, pin, sizeof k);
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn);
	if (!code && (bad || !k[0])) code = cr_say(2, "The current passphrase (or the recovery key) and the PIN, one to a line.");
	if (!code && !cr_pin_ok(pin)) code = cr_say(2, "A PIN is 6 to 12 digits.");
	if (!code && !cr_bin[0]) code = cr_say(5, "cryptsetup is missing");
	snprintf(f, sizeof f, "%s" CR_SB_VAR, cr_sys);
	if (!code) { int s = open(f, O_RDONLY | O_CLOEXEC); ssize_t n = s >= 0 ? read(s, sb, sizeof sb) : -1; if (s >= 0) close(s);
		if (n != 5 || sb[4] != 1) code = cr_say(2, "Secure Boot is off: the TPM's PIN is sealed to Secure Boot's measurements (PCR 7), which mean nothing without it. Turn Secure Boot on first."); }
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	if (code) { explicit_bzero(k, sizeof k); explicit_bzero(pin, sizeof pin); return code; }
	if (cr_which(dev, k, sizeof k, err, sizeof err)) { explicit_bzero(k, sizeof k); explicit_bzero(pin, sizeof pin); return cr_say(3, "That key does not open it."); }
	/* the TPM's secret and its token */
	char *sv[] = { cr_tpmbin, "tpm-seal", dev, NULL }; char in[64]; snprintf(in, sizeof in, "%s\n", pin);
	int r = cr_run_out(sv, in, strlen(in), out, sizeof out, err, sizeof err); explicit_bzero(in, sizeof in);
	char *sec = !strncmp(out, "secret ", 7) ? out + 7 : NULL, *nl = sec ? strchr(sec, '\n') : NULL, *tok = nl && !strncmp(nl + 1, "token {", 7) ? nl + 7 : NULL;
	if (nl) *nl = 0; if (tok && strchr(tok, '\n')) *strchr(tok, '\n') = 0;
	if (r || !sec || strlen(sec) != 64 || !tok) {
		explicit_bzero(out, sizeof out); explicit_bzero(k, sizeof k); explicit_bzero(pin, sizeof pin);
		const char *e = strstr(err, "rudolf-unlock: ") ? strstr(err, "rudolf-unlock: ") + 15 : err;
		if (r == 9) return cr_say(2, "%.200s", e);
		return cr_say(r == 7 ? 2 : 5, r == 7 ? "This computer has no TPM 2.0 that answers, so a PIN cannot be set." : "The TPM could not keep the key: %.200s", e);
	}
	/* keyslot 2 and the token: the old ones first (the passphrase and the recovery key open it throughout) */
	r = cr_tpm_remove(dev, k, err, sizeof err);
	if (!r) { char *ad[] = { cr_bin, "luksAddKey", "-q", "--key-slot", "2", "--pbkdf", "pbkdf2", "--pbkdf-force-iterations", "1000", "--key-file=-", dev, "/proc/self/fd/3", NULL };
		r = cr_run2(ad, k, strlen(k), sec, 64, err, sizeof err); }
	explicit_bzero(sec, 64);
	if (!r) { char *im[] = { cr_bin, "token", "import", "--token-id", "2", "--json-file", "-", dev, NULL }; r = cr_run(im, tok, strlen(tok), err, sizeof err); }
	explicit_bzero(out, sizeof out);
	/* proved: the PIN opens keyslot 2 through the TPM */
	int t = 5; char e2[200] = ""; if (!r) { char *tv[] = { cr_tpmbin, "test-pin", dev, NULL }; char o2[64]; snprintf(in, sizeof in, "%s\n", pin);
		t = cr_run_out(tv, in, strlen(in), o2, sizeof o2, e2, sizeof e2); explicit_bzero(in, sizeof in); if (t == 0 && strncmp(o2, "slot 2", 6)) t = 5; }
	explicit_bzero(pin, sizeof pin);
	if (r || t) { char e3[240]; cr_tpm_remove(dev, k, e3, sizeof e3); explicit_bzero(k, sizeof k);
		if (r) return cr_say(5, "The PIN could not be set: %.200s", err);
		return cr_say(5, "The PIN was set but did not open it, so it was taken out again (%d: %.150s).", t, e2); }
	if (cr_slot_used(dev, 0) != 1 || cr_slot_used(dev, 1) != 1) { explicit_bzero(k, sizeof k); return cr_say(5, "The PIN was set, but the passphrase's or the recovery key's keyslot is not there."); }
	explicit_bzero(k, sizeof k);
	return cr_say(0, "set");
}
static int crypt_tpm_off(void)
{
	char part[64], map[128], dmn[64], k[1025], err[240] = "", dev[PATH_MAX];
	size_t kl = cr_read_key(k, sizeof k);
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn);
	if (!code && !kl) code = cr_say(2, "The passphrase or the recovery key is needed to stop using the PIN.");
	if (!code && !cr_bin[0]) code = cr_say(5, "cryptsetup is missing");
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	if (code) { explicit_bzero(k, sizeof k); return code; }
	/* (the TPM's own keyslot does not count here: the passphrase or the recovery key) */
	int w = cr_try(dev, 0, k, err, sizeof err) ? 3 : 0;
	if (w) { char rk[1025]; snprintf(rk, sizeof rk, "%s", k); cr_recovery_form(rk, sizeof rk); if (!cr_try(dev, 1, rk, err, sizeof err)) { w = 0; snprintf(k, sizeof k, "%s", rk); } explicit_bzero(rk, sizeof rk); }
	if (w) { explicit_bzero(k, sizeof k); return cr_say(3, "That key does not open it."); }
	int r = cr_tpm_remove(dev, k, err, sizeof err); explicit_bzero(k, sizeof k);
	if (r || cr_slot_used(dev, 2) != 0) return cr_say(5, "The PIN could not be taken out: %.200s", err);
	return cr_say(0, "off");
}
static int crypt_tpm_status(void)
{
	char part[64], map[128], dmn[64], err[240] = "", dev[PATH_MAX], out[200];
	int nul = open("/dev/null", O_RDONLY | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); close(nul); }
	int code = cr_own(part, sizeof part, map, sizeof map, dmn, sizeof dmn); if (code) return code;
	snprintf(dev, sizeof dev, "%s/%s", cr_dev, part);
	char *sv[] = { cr_tpmbin, "tpm-status", dev, NULL };
	int r = cr_run_out(sv, NULL, 0, out, sizeof out, err, sizeof err); out[strcspn(out, "\n")] = 0;
	if (r || out[0] != '{' || strspn(out, "{}\":,-abcdefghijklmnopqrstuvwxyz0123456789") != strlen(out)) return cr_say(5, "The TPM's state could not be read: %.200s", err);
	return cr_say(0, "%s", out);
}
