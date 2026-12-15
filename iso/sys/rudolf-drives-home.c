/*
 * drives-home - the accounts' encrypted folders and sessions, for the drives helper (Rudolf OS 1.6.1,
 * docs/plan-1.6.1.md Part 11, drives part 2): /usr/lib/rudolf/root/drives-home, root's 0700, run only by the drives
 * helper after its own checks (it is not one of rudolf-rootd's helpers: rudolf-rootd refuses its name).
 *
 *   drives-home unlock ACCT 0|1 UID   the key on standard input: 128 hex digits (and a newline at most)
 *   drives-home lock ACCT
 *   drives-home bind ACCT UID         (rudolfd's start, the account signed in: its folders bound again)
 *   drives-home games ACCT            1.6.4 (Part 20, item 1): the signed-in account's game library (its Games folder) bound over
 *                                     /home/rudolf/Games again, once it has moved into its home (gf_again, rudolfd-games.inc)
 *   drives-home store                 (rudolfd's start, nobody signed in: the downloads' store bound)
 *   drives-home usage ACCT            1.6.4 (Part 8, item 2): "BYTES HEX", the blocks of ACCT's three folders under its key and its
 *                                     home folder's key identifier (rk_usage_local, rudolfd-rekey.inc): what a new file key needs
 *   drives-home vault-unlock          1.5.0's encrypted folder opened (vault_add_key): its key on standard input
 *   drives-home vault-feature         1 or 0: the drive that keeps the files has ext4's encrypt feature (vault_feature)
 *   drives-home vault-prepare         the feature added (vault/setup), what tune2fs says in RUN/vault.err as before
 *   drives-home web-mount ACCT        1.6.3 (Part 5): the signed-in account's websites mounted in the desktop's browser
 *                                     (owm_mount, rudolfd-webmount.inc: ACCT must be RUN/home-session's account, its setting on)
 *   drives-home crypt-open PART       1.6.4 (Part 9, item 4): another system's volume (BitLocker, a LUKS volume not Rudolf OS's
 *                                     own) opened read-only as /dev/mapper/rbl-PART, the key on standard input; crypt-close PART
 *                                     removes that mapping (rudolfd-crypt.inc: the one encryption helper; Bring your files' unlock)
 *   drives-home crypt-make PART | crypt-resize | crypt-passphrase | crypt-test-recovery
 *                                     1.6.4 (Part 5, item 4, step 2): RUDOLFDATA's LUKS2 volume, and only it, matched by the GPT
 *                                     partition GUID recorded at install: made (the installer), made as large as its partition,
 *                                     its passphrase changed, its recovery key tried; every key on standard input (rudolfd-crypt.inc)
 *   drives-home crypt-tpm-pin | crypt-tpm-off | crypt-tpm-status
 *                                     1.6.4 (Part 4, item 5): the TPM with a PIN for the running system's RUDOLFDATA (keyslot 2 and
 *                                     its token; rudolf-unlock as disktpm does the TPM's side): set or set again, taken out, its state
 *   drives-home crypt-open-new PART | crypt-test-recovery PART
 *                                     1.6.4 (Part 4): the installer's new RUDOLFDATA (its record: the GPT GUID, or Install here's
 *                                     MBR entry) opened read-write as rdnew-PART to be filled, and its recovery key tried once
 *   drives-home ext-window ACCT 0|1 URL   1.6.3 (Part 7 step 3): the signed-in account's Chromium window, where extensions run
 *                                     (exw_open, rudolfd-extwin.inc: its policy mounted for it alone, Chromium as the desktop's
 *                                     user; ACCT must be RUN/home-session's account, never Guest; 1: incognito)
 *
 * These are rudolfd's own functions (home_unlock, home_lock, home_bind, dl_store_bind and what they call: the
 * fscrypt key and policy, the Oracle folder of 1.6.0 Part 22, the binds, the downloads' store, the account's Linux
 * user's session of 1.5.9 15.3), built from rudolfd.c as the host tests build them (main renamed): what they do is
 * the same, line for line, as when rudolfd did it as root. Nothing here reads a request of the page: only these
 * arguments and the key. The account is checked again by home_unlock (its name, not the guest or the shared folder);
 * its Linux user's uid comes from the account list (au_uid), never from the caller; UID is the owner of what the
 * sign-in makes outside the folder, 1000 (the desktop's user) or the account's own uid only.
 * The answer is one line on standard output (made, unlocked, busy, or the error), its status the HTTP status less 300
 * (0: all is well). What the programs it starts print goes to standard error (rudolfd's log), so that nothing they
 * leave running holds the answer open.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define main rudolfd_main
#include "rudolfd.c"
#undef main

static int res_fd = 1;
static int answer(int http, const char *line)
{
	if (line && *line) { size_t n = strlen(line); if (write(res_fd, line, n) < 0 || write(res_fd, "\n", 1) < 0) {} }
	return http ? (http >= 300 && http <= 552 ? http - 300 : 200) : 0;
}
static int uid_arg(const char *acct, const char *s)
{
	char *e; long u = strtol(s ? s : "", &e, 10); if (!s || !*s || *e) return -1;
	if (u == 1000) return 1000;
	unsigned a = au_uid(acct); return a && u == (long)a ? (int)u : -1;
}
#include "rudolfd-crypt.inc"   /* (1.6.4 Part 9, item 4: the one encryption helper) */
/* 128 hex digits (and a newline at most) from standard input into key; 0 when it was one. Standard input is /dev/null after. */
static int read_key(unsigned char key[64])
{
	char hx[132]; size_t n = 0; ssize_t r;
	while (n < sizeof hx - 1 && ((r = read(0, hx + n, sizeof hx - 1 - n)) > 0 || (r < 0 && errno == EINTR))) if (r > 0) n += (size_t)r;
	{ int nul = open("/dev/null", O_RDONLY | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); close(nul); } }   /* (nothing started inherits the key's pipe) */
	if (n == 129 && hx[128] == '\n') n = 128;
	int bad = n != 128;
	for (int i = 0; i < 64 && !bad; i++) { int a = hexval(hx[2 * i]), b = hexval(hx[2 * i + 1]); if (a < 0 || b < 0) bad = 1; else key[i] = (unsigned char)(a << 4 | b); }
	explicit_bzero(hx, sizeof hx); if (bad) explicit_bzero(key, 64);
	return bad ? -1 : 0;
}
int main(int argc, char **argv)
{
	root_home_here = 1; au_on = 1; signal(SIGPIPE, SIG_IGN);
#ifdef RR_TEST
	/* (host tests: the stand-in places, from the helpers' test configuration) */
	snprintf(home_root, sizeof home_root, "%s", rr_env("RR_TEST_HOMEROOT", HOME_ROOT_DEF)); home_nobind = !strcmp(rr_env("RR_TEST_NOBIND", "0"), "1");
	snprintf(au_map, sizeof au_map, "%s", rr_env("RR_TEST_AUMAP", AU_MAP_DEF)); snprintf(au_homes, sizeof au_homes, "%s", rr_env("RR_TEST_AUHOMES", "/home"));
	snprintf(au_runuser, sizeof au_runuser, "%s", rr_env("RR_TEST_RUNUSER", "/run/user")); snprintf(au_etc, sizeof au_etc, "%s", rr_env("RR_TEST_ETC", "/etc"));
	snprintf(au_display, sizeof au_display, "%s", rr_env("RR_TEST_DISPLAY", "/usr/bin/rudolf-display")); au_on = !strcmp(rr_env("RR_TEST_AUON", "1"), "1");
	snprintf(owm_prof, sizeof owm_prof, "%s", rr_env("RR_TEST_WEBPROF", owm_prof)); owm_uid_v = atoi(rr_env("RR_TEST_WEBUID", "-1"));
	snprintf(rk_dir, sizeof rk_dir, "%s", rr_env("RR_TEST_REKEYDIR", rk_dir));   /* (1.6.4 Part 8) */
#endif
	/* the answer on its own descriptor; standard output for what the programs started print: standard error */
	{ int d = fcntl(1, F_DUPFD_CLOEXEC, 3); if (d < 0 || dup2(2, 1) < 0) return answer(500, "the helper could not start"); res_fd = d; }
	const char *op = argc > 1 ? argv[1] : "";
	if (!strcmp(op, "unlock") && argc == 5) {
		const char *acct = argv[2]; int session = !strcmp(argv[3], "1"), uid = uid_arg(acct, argv[4]);
		if ((!session && strcmp(argv[3], "0")) || uid < 0) return answer(400, "bad account");
		unsigned char key[64]; if (read_key(key)) return answer(400, "bad key");
		home_uid = uid;
		char err[200] = ""; int made = 0, st = home_unlock(acct, key, session, err, sizeof err, &made); explicit_bzero(key, sizeof key);
		return answer(st, st ? err : made ? "made" : "unlocked");
	}
	if (!strcmp(op, "lock") && argc == 3) {
		int busy = 0, st = home_lock(argv[2], &busy);
		return answer(st, st ? "" : busy ? "busy" : "");
	}
	if (!strcmp(op, "bind") && argc == 4) {
		int uid = uid_arg(argv[2], argv[3]); if (uid < 0 || !home_acct_ok(argv[2])) return answer(400, "bad account");
		home_uid = uid; char err[200] = "";
		return home_bind(argv[2], err, sizeof err) ? answer(500, err) : 0;
	}
	if (!strcmp(op, "games") && argc == 3) return gf_again(argv[2]) ? answer(409, "the account's game library could not be opened") : 0;   /* (1.6.4 Part 20) */
	if (!strcmp(op, "store") && argc == 2) { dl_store_bind(); return 0; }
	if (!strcmp(op, "usage") && argc == 3) {   /* (1.6.4 Part 8, item 2) */
		long long b = 0; uint8_t id[16]; char hx[33], o[80];
		if (rk_usage_local(argv[2], &b, id)) return answer(404, "no encrypted folder for that account");
		dhex(id, 16, hx); snprintf(o, sizeof o, "%lld %s", b, hx); return answer(0, o);
	}
	if (!strcmp(op, "vault-unlock") && argc == 2) {
		unsigned char key[64]; if (read_key(key)) return answer(400, "bad key");
		char m[200] = ""; int code = vault_add_key(key, m, sizeof m); explicit_bzero(key, sizeof key);
		return answer(code, code ? m : "");
	}
	if (!strcmp(op, "vault-feature") && argc == 2) { int on = vault_feature(); answer(0, on ? "1" : "0"); return 0; }
	if (!strcmp(op, "vault-prepare") && argc == 2) {
		/* (as api_vault's setup did: the drive /etc/rudolf/persist names, what tune2fs says in RUN/vault.err) */
		char dev[64], c[200]; vault_dev(dev, sizeof dev);
		if (!dev[0] || strchr(dev, '\'')) return answer(409, "the drive that keeps your files was not found");
		health_add("disk", "the drive that keeps the files (%s) is being prepared for encryption (tune2fs -O encrypt)", dev);
		snprintf(c, sizeof c, "tune2fs -O encrypt '%s' >" RUN "/vault.err 2>&1", dev);
		return run(c) ? answer(500, "") : 0;
	}
	if (!strcmp(op, "crypt-open") && argc == 3) { cr_init(); return crypt_open(argv[2]); }   /* (1.6.4 Part 9, item 4) */
	if (!strcmp(op, "crypt-close") && argc == 3) { cr_init(); return crypt_close(argv[2]); }
	/* (1.6.4 Part 5, item 4, step 2: the modes that write a volume, RUDOLFDATA's alone; rudolfd-crypt.inc) */
	if (!strcmp(op, "crypt-make") && argc == 3) { cr_init_w(); return crypt_make(argv[2]); }
	if (!strcmp(op, "crypt-resize") && argc == 2) { cr_init_w(); return crypt_resize(); }
	if (!strcmp(op, "crypt-passphrase") && argc == 2) { cr_init_w(); return crypt_passphrase(); }
	if (!strcmp(op, "crypt-test-recovery") && argc == 2) { cr_init_w(); return crypt_test_recovery(); }
	if (!strcmp(op, "crypt-test-recovery") && argc == 3) { cr_init_w(); return crypt_test_recovery_new(argv[2]); }   /* (1.6.4 Part 4: the installer's) */
	if (!strcmp(op, "crypt-recovery-show") && argc == 2) { cr_init_w(); return crypt_recovery_show(); }   /* (1.6.4 Part 4, step 2) */
	if (!strcmp(op, "crypt-open-new") && argc == 3) { cr_init_w(); return crypt_open_new(argv[2]); }
	/* (1.6.4 Part 4, item 5: the TPM with a PIN) */
	if (!strcmp(op, "crypt-tpm-pin") && argc == 2) { cr_init_tpm(); return crypt_tpm_pin(); }
	if (!strcmp(op, "crypt-tpm-off") && argc == 2) { cr_init_tpm(); return crypt_tpm_off(); }
	if (!strcmp(op, "crypt-tpm-status") && argc == 2) { cr_init_tpm(); return crypt_tpm_status(); }
	if (!strcmp(op, "web-mount") && argc == 3) {   /* (1.6.3 Part 5) */
		char why[300] = ""; int st = owm_mount_rec(argv[2], why, sizeof why);
		return answer(st, st ? why : "");
	}
	if (!strcmp(op, "ext-window") && argc == 5 && (!strcmp(argv[3], "0") || !strcmp(argv[3], "1"))) {   /* (1.6.3 Part 7 step 3) */
		char why[300] = ""; int st = exw_open(argv[2], argv[3][0] == '1', argv[4], why, sizeof why);
		return answer(st, st ? why : "");
	}
	fprintf(stderr, "usage: drives-home unlock ACCT 0|1 UID | lock ACCT | bind ACCT UID | games ACCT | store | usage ACCT | vault-unlock | vault-feature | vault-prepare | web-mount ACCT | ext-window ACCT 0|1 URL | crypt-open PART | crypt-close PART | crypt-make PART | crypt-open-new PART | crypt-resize | crypt-passphrase | crypt-test-recovery [PART] | crypt-tpm-pin | crypt-tpm-off | crypt-tpm-status\n");
	return answer(400, "unknown action");
}
