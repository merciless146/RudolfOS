/* (included by rudolfd.c after api_grow, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 4, step 2):
 * full-disk encryption's requests. The keys pass through rudolfd only on their way to the one encryption helper (drives-home,
 * rudolfd-crypt.inc, run by rudolf-rootd through the drives helper), always on a pipe as its standard input: never an argument,
 * the environment, a file or a log line; rudolfd's copy is wiped (dfree_secret, explicit_bzero) as soon as it is written.
 *
 *   POST install?disk=D&confirm=D&encrypt=1   body {"k": the passphrase}: Install here with RUDOLFDATA encrypted (install.sh
 *                                             --encrypt; at least 8 characters, one line). On the fresh-confirmation list as
 *                                             "install" (an administrator's, as every install). The job's log is install.sh's.
 *   POST install/recovery-key                 {"ok":true,"key":"…"}: the recovery key that install just made, for the installer's
 *                                             last page to show (the helper keeps it in memory only, root's, until it has been
 *                                             typed back, or the computer restarts); 404 when none is waiting
 *   POST install/recovery-test?disk=D[&part=N] body {"k": the recovery key as written down}: tried against the new drive's own
 *                                             keyslot (partition 3 of D, or N beside another system; the installer's record
 *                                             checked by the helper); passed, the kept copy is removed. 403 when it is not that key.
 *   (1.6.4 Part 5: install/beside?…&encrypt=1 and install/grow with a key, in rudolfd.c's api_beside and api_grow, use
 *    fde_key, fde_wipe_body and root_job_in from here)
 *   GET  crypt/status                         {"ok":true,"encrypted":true|false,"part":"nvme0n1p3"|""}: whether the RUDOLFDATA
 *                                             Rudolf OS runs from is encrypted (Settings › Security › Encryption: Freebuff's)
 *   POST crypt/test-recovery                  body {"k"}: Check the recovery key (the running system's RUDOLFDATA; nothing changed)
 *   POST crypt/passphrase                     body {"k": the current passphrase or the recovery key, "new": the new passphrase}:
 *                                             Change the passphrase (the recovery key's keyslot kept). On the fresh-confirmation
 *                                             list (an administrator's), and the current key is checked by the helper itself.
 * The helper's statuses: 0 done; 2 refused (400); 3 the key does not open it (403); 5 it could not be done (500); 6 Rudolf OS's
 * partition is not encrypted (409). Host test: iso/qt/host/fdereq164_t.sh. */
#define FDE_KEY_MAX 1024
/* a key from the body's field K: one line, 1 to FDE_KEY_MAX bytes; NULL (and the field wiped) otherwise */
static char *fde_key(struct req *r, const char *k)
{
	char *v = r->body && r->blen && r->body[0] == '{' ? dbody_field(r, k) : NULL;
	if (v && (!*v || strlen(v) > FDE_KEY_MAX || strpbrk(v, "\r\n"))) { dfree_secret(v); v = NULL; }
	return v;
}
static void fde_wipe_body(struct req *r) { if (r->body && r->blen) explicit_bzero(r->body, r->blen); }
/* the helper asked with IN on its standard input; its first line in out; the HTTP status its exit status means */
static int fde_ask(const char *const av[], const char *in, char *out, size_t on)
{
	int st = root_home_ask(av, in ? in : "", in ? strlen(in) : 0, out, on);
	return st == 0 ? 200 : st == 2 ? 400 : st == 3 ? 403 : st == 6 ? 409 : 500;
}
static void fde_reply(struct req *r, int code, const char *out, const char *dflt)
{
	if (code == 200) reply_ok(r->fd, out[0] ? out : dflt); else reply_err(r->fd, code, out[0] ? out : "the encryption helper could not be asked");
}
/* partition N of disk D (Install here's RUDOLFDATA is 3; beside another system, 1.6.4 Part 5 item 3, the number the install gave
   it, 1 to 128): sda -> sda3, nvme0n1 -> nvme0n1p3. The helper checks it against the installer's own record whatever it is. */
static int fde_partn(const char *d, const char *pn, char *o, size_t n)
{
	if (!safe_word(d, 16) || strchr(d, '.')) return -1;
	int k = 3;
	if (pn && *pn) { if (strlen(pn) > 3 || strspn(pn, "0123456789") != strlen(pn) || *pn == '0') return -1; k = atoi(pn); if (k < 1 || k > 128) return -1; }
	size_t L = strlen(d); snprintf(o, n, "%s%s%d", d, L && isdigit((unsigned char)d[L - 1]) ? "p" : "", k); return 0;
}
/* the job behind POST install?…&encrypt=1: install.sh --encrypt with the passphrase on its standard input (a pipe filled and
   closed before the job starts: the job's own process holds its read end, rudolfd keeps no copy) */
static int root_job_in(const char *name, const char *const argv[], const char *in, size_t inl)
{
	int pi[2]; if (pipe2(pi, O_CLOEXEC)) return -1;
	int ok = write(pi[1], in, inl) == (ssize_t)inl && write(pi[1], "\n", 1) == 1; close(pi[1]);
	if (!ok) { close(pi[0]); return -1; }
	unlink(RUN "/job.status"); unlink(RUN "/job.log");
	write_str(RUN "/job.name", name);
	root_kmark();
	pid_t p = fork();
	if (p == 0) {
		setsid();
		if (fork() != 0) _exit(0);
		int lg = open(RUN "/job.log", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
		int r = root_call(argv, pi[0], lg >= 0 ? lg : 2, lg >= 0 ? lg : 2); close(pi[0]);
		char v[16]; snprintf(v, sizeof v, "%d\n", r < 0 ? 127 : r); write_str(RUN "/job.status", v);
		_exit(0);
	}
	close(pi[0]);
	if (p > 0) while (waitpid(p, NULL, 0) < 0 && errno == EINTR) {}
	return p > 0 ? 0 : -1;
}
/* POST install?disk=D&confirm=D&encrypt=1 (api() has checked disk, confirm, the job and the image) */
static void fde_install(struct req *r, const char *d, const char *img, const char *sha)
{
	char *k = fde_key(r, "k"); fde_wipe_body(r);
	if (!k) { reply_err(r->fd, 400, "the passphrase, on one line, in the body's \"k\""); return; }
	if (strlen(k) < 8) { dfree_secret(k); reply_err(r->fd, 400, "The passphrase is too short: at least 8 characters."); return; }
	const char *av[] = { "drives", "install-encrypt", d, img && *img ? img : "", sha, NULL };
	health_add("disk", "Install here, encrypted, on %.16s asked", d);
	int rc = root_job_in("install", av, k, strlen(k)); dfree_secret(k);
	if (rc) { reply_err(r->fd, 500, "the install could not be started"); return; }
	reply_ok(r->fd, "installing");
}
static void api_fde(struct req *r, const char *p, int post)
{
	char out[400] = "";
	if (!strcmp(p, "crypt/status")) {
		char *raw = slurp("/etc/rudolf/persist-raw", NULL); if (raw) trim(raw);
		int enc = raw && !strncmp(raw, "/dev/", 5) && safe_word(raw + 5, 32);
		str js = {0}; sadd(&js, "{\"ok\":true,\"encrypted\":%s,\"part\":", enc ? "true" : "false"); sjson(&js, enc ? raw + 5 : ""); sadd(&js, "}");
		free(raw); reply_json(r->fd, &js); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!strcmp(p, "install/recovery-key")) {
		const char *av[] = { "drives", "crypt-recovery-show", NULL };
		int code = fde_ask(av, NULL, out, sizeof out);
		if (code != 200 || strncmp(out, "recovery ", 9)) { explicit_bzero(out, sizeof out); reply_err(r->fd, code == 200 ? 500 : code == 400 ? 404 : code, code == 400 ? "No recovery key is waiting to be shown." : "the recovery key could not be read"); return; }
		str js = {0}; sadd(&js, "{\"ok\":true,\"key\":"); sjson(&js, out + 9); sadd(&js, "}"); explicit_bzero(out, sizeof out);
		reply_json(r->fd, &js); return;   /* (reply_json frees it; the page shows it once and asks for it back) */
	}
	if (!strcmp(p, "install/recovery-test") || !strcmp(p, "crypt/test-recovery")) {
		int inst = !strcmp(p, "install/recovery-test"); char pt[40] = "";
		if (inst && fde_partn(qparam(r->query, "disk"), qparam(r->query, "part"), pt, sizeof pt)) { fde_wipe_body(r); reply_err(r->fd, 400, "disk? (and part=N, a partition number, beside another system)"); return; }
		char *k = fde_key(r, "k"); fde_wipe_body(r);
		if (!k) { reply_err(r->fd, 400, "the recovery key, on one line, in the body's \"k\""); return; }
		const char *av[] = { "drives", "crypt-test-recovery", inst ? pt : NULL, NULL };
		int code = fde_ask(av, k, out, sizeof out); dfree_secret(k);
		health_add("security", "the recovery key of %s %s", inst ? "the drive just installed" : "Rudolf OS's encrypted partition", code == 200 ? "was checked: it opens it" : "was checked: it did not open it");
		fde_reply(r, code, out, "it opens it"); return;
	}
	if (!strcmp(p, "crypt/passphrase")) {
		char *k = fde_key(r, "k"), *nw = fde_key(r, "new"); fde_wipe_body(r);
		if (!k || !nw) { dfree_secret(k); dfree_secret(nw); reply_err(r->fd, 400, "the current passphrase or the recovery key (\"k\") and the new passphrase (\"new\"), each on one line"); return; }
		if (strlen(nw) < 8) { dfree_secret(k); dfree_secret(nw); reply_err(r->fd, 400, "The new passphrase is too short: at least 8 characters."); return; }
		size_t L = strlen(k) + strlen(nw) + 2; char *in = malloc(L + 1);
		if (!in) { dfree_secret(k); dfree_secret(nw); reply_err(r->fd, 500, "out of memory"); return; }
		snprintf(in, L + 1, "%s\n%s", k, nw); dfree_secret(k); dfree_secret(nw);
		const char *av[] = { "drives", "crypt-passphrase", NULL };
		int code = fde_ask(av, in, out, sizeof out); explicit_bzero(in, L + 1); free(in);
		health_add("security", "the passphrase of Rudolf OS's encrypted partition %s", code == 200 ? "was changed" : "was not changed");
		fde_reply(r, code, out, "changed"); return;
	}
	reply_err(r->fd, 404, "unknown request");
}
