/* 1.6.4 (docs/plan-1.6.4.md Part 8, item 2): a new file key (rudolfd-rekey.inc), compiled from rudolfd.c itself (main renamed), with
   the security keys' test I/O (RUDOLFD_FIDO_TEST: libfido2 talks to vfido.py's software keys on RUDOLFD_FIDO_SOCKS) and the test-only
   stops (RUDOLFD_REKEY_TEST: RUDOLFD_REKEY_STOP=STEP ends the process at that step, as a power cut would).
   rekeyapi ROOT LSFILE FIDODIR REKEYDIR "METHOD what?query[ <body-file]"...: each request's status line and body, one per line.
   Also: "KEYID HEX128" (rudolfd's own key identifier for a 64-byte key), "POLICY ROOT/NAME" (the kernel's: the folder's policy),
   "STATUS HEX32" (whether the kernel has that key: 1/0), "ADDKEY HEX128" (added as it is: the kernel's identifier),
   "RMKEY HEX32", "FPMK ACCT" (the account's fingerprints' folder, as rudolf-fprint.c makes it: root's, 0700, under the home
   folder's key, with one print in it). Run as root in a private mount namespace. */
#define RUDOLFD_FIDO_TEST 1
#define RUDOLFD_REKEY_TEST 1
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static int hexb(const char *h, uint8_t *o, int n) { if ((int)strlen(h) != 2 * n) return -1; for (int i = 0; i < n; i++) { int a = hexval(h[2 * i]), b = hexval(h[2 * i + 1]); if (a < 0 || b < 0) return -1; o[i] = (uint8_t)(a << 4 | b); } return 0; }
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	const char *arg = sp2 + 1;
	if (!strcmp(sp, "KEYID")) { uint8_t k[64], id[16]; char hx[33]; if (hexb(arg, k, 64)) { printf("KEYID bad\n"); return; } rk_keyid(k, id); dhex(id, 16, hx); printf("%s\n", hx); return; }
	if (!strcmp(sp, "POLICY")) { int d = open(arg, O_RDONLY | O_DIRECTORY | O_NOFOLLOW); uint8_t id[16]; char hx[33] = "none"; if (d >= 0 && home_policy_id(d, id) == 1) dhex(id, 16, hx); if (d >= 0) close(d); printf("%s\n", hx); return; }
	if (!strcmp(sp, "STATUS")) { uint8_t id[16]; if (hexb(arg, id, 16)) { printf("bad\n"); return; } printf("%d\n", home_key_present(id)); return; }
	if (!strcmp(sp, "ADDKEY")) { uint8_t k[64], id[16]; char hx[33] = "failed"; if (!hexb(arg, k, 64) && !rk_add_key(k, id)) dhex(id, 16, hx); printf("%s\n", hx); return; }
	if (!strcmp(sp, "RMKEY")) { uint8_t id[16]; if (hexb(arg, id, 16)) { printf("bad\n"); return; } printf("%d\n", home_key_remove(id, NULL)); return; }
	if (!strcmp(sp, "FPMK")) {
		int h = home_root_fd(arg); uint8_t id[16]; if (h < 0 || home_policy_id(h, id) != 1) { printf("FPMK no folder\n"); if (h >= 0) close(h); return; } close(h);
		char fr[300]; fpr_root(fr, sizeof fr); mkdir(fr, 0700); int rf = open(fr, O_RDONLY | O_DIRECTORY);
		if (mkdirat(rf, arg, 0700) && errno != EEXIST) { printf("FPMK mkdir %s\n", strerror(errno)); close(rf); return; }
		int d = openat(rf, arg, O_RDONLY | O_DIRECTORY); int pr = rk_set_policy(d, id);
		int f = openat(d, "right-index", O_WRONLY | O_CREAT | O_TRUNC, 0600); int w = f >= 0 && write(f, "FP3-print-of-the-right-index", 28) == 28; if (f >= 0) close(f);
		close(d); close(rf); printf("FPMK %s\n", pr || !w ? "failed" : "ok"); return;
	}
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/rekeyapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	int post = !strcmp(r.method, "POST");
	dl_store_state();
	if (!strncmp(r.path, "keys", 4)) api_keys(&r, r.path + 4, post);
	else if (!strncmp(r.path, "desktop/", 8)) { if (!api_desktop(&r, r.path + 8, post)) reply_err(r.fd, 404, "not a desktop request"); }
	else if (!strcmp(r.path, "home")) api_home(&r, "", post); else api_home(&r, r.path + 5, post);
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	free(all); free(r.body);
}
int main(int argc, char **argv)
{
	if (argc < 5) return 2;
	snprintf(home_root, sizeof home_root, "%s", argv[1]); snprintf(desk_ls, sizeof desk_ls, "%s", argv[2]);
	snprintf(fido_dir, sizeof fido_dir, "%s", argv[3]); snprintf(rk_dir, sizeof rk_dir, "%s", argv[4]);
	home_nobind = 1; home_uid = 1000; desk_uid = getuid();
	{ const char *dr = getenv("DESK_RUN"); if (dr) snprintf(desk_run, sizeof desk_run, "%s", dr); }
	for (int i = 5; i < argc; i++) one(argv[i]);
	return 0;
}
