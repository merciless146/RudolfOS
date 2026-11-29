/* 1.6.3 (docs/plan-1.6.3.md Part 5, proof 2): rudolfd's mount of an account's encrypted Oracle folder over its websites' folder in
   the desktop's browser (rudolfd-webmount.inc), compiled from rudolfd.c itself (main renamed). The first argument is the folder for
   accounts (home_root: its sibling "oracle" is the Oracle folders'); each further argument is one step, its answer printed a line:
     UNLOCK ACCT KEYFILE    the sign-in: home_unlock with the session (the key: 128 hex digits in KEYFILE)
     LOCK ACCT              the sign-out: home_lock
     OWS ACCT on|off        the setting (owenc_set)
     GET|POST oracle/inpage?acct=ACCT   the request, as rudolfd answers it
   WEBPROF: the browser's profile; WEBUID: its user. Run as root inside a private mount namespace (RUN on a tmpfs of its own). */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void req(const char *m, const char *spec)
{
	struct req r; memset(&r, 0, sizeof r); char sp[2048]; snprintf(sp, sizeof sp, "%s", spec);
	snprintf(r.method, sizeof r.method, "%s", m);
	char *q = strchr(sp, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp);
	char tf[] = "/tmp/webmount-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(r.path, "oracle/inpage")) api_owm(&r, !strcmp(m, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[8192]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); b[n > 0 ? n : 0] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%s %.*s|%s\n", m, e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
}
int main(int argc, char **argv)
{
	snprintf(home_root, sizeof home_root, "%s", argv[1]); home_nobind = 1; home_uid = 1000;
	if (getenv("WEBPROF")) snprintf(owm_prof, sizeof owm_prof, "%s", getenv("WEBPROF"));
	if (getenv("WEBUID")) owm_uid_v = atoi(getenv("WEBUID"));
	for (int i = 2; i < argc; i++) {
		char a[2048]; snprintf(a, sizeof a, "%s", argv[i]); char *w[3] = {0}; int k = 0;
		for (char *t = strtok(a, " "); t && k < 3; t = strtok(NULL, " ")) w[k++] = t;
		if (!w[0]) continue;
		if (!strcmp(w[0], "UNLOCK") && w[2]) {
			char *h = slurp(w[2], NULL); unsigned char key[64]; int bad = !h || strlen(h) < 128;
			for (int j = 0; j < 64 && !bad; j++) { int x = hexval(h[2 * j]), y = hexval(h[2 * j + 1]); if (x < 0 || y < 0) bad = 1; else key[j] = (unsigned char)(x << 4 | y); }
			free(h); if (bad) { printf("UNLOCK bad key\n"); continue; }
			char err[200] = ""; int made = 0, st = home_unlock(w[1], key, 1, err, sizeof err, &made); explicit_bzero(key, sizeof key);
			printf("UNLOCK %d %s\n", st, st ? err : made ? "made" : "unlocked"); continue;
		}
		if (!strcmp(w[0], "LOCK") && w[1]) { int busy = 0, st = home_lock(w[1], &busy); printf("LOCK %d%s\n", st, busy ? " busy" : ""); continue; }
		if (!strcmp(w[0], "OWS") && w[2]) { printf("OWS %d\n", owenc_set(w[1], !strcmp(w[2], "on"))); continue; }
		if ((!strcmp(w[0], "GET") || !strcmp(w[0], "POST")) && w[1]) { req(w[0], w[1]); continue; }
		printf("? %s\n", argv[i]);
	}
	return 0;
}
