/* 1.6.1: rudolfd's dl/zip, dl/unzip, dl/unzipped and dl/home's "unzip" (rudolfd-dlzip.inc), compiled from rudolfd.c itself (main
   renamed), as dropapi.c. dlzipapi STORE SCRIPT REQUEST...: STORE is the downloads folder (DLHOME, its .accounts inside), SCRIPT
   dlzip.sh; each REQUEST is "GET what?query" or "POST what?query" (what under dl/), or "wait" (until the job has ended, 120 s at
   most); prints "STATUS|BODY" (the body's first 600 bytes, new lines as spaces) per request. Runs where /run/rudolf may be written
   (dlzip161api_t.sh: a mount namespace of its own). */
/* (1.6.3, the security review: DLZIPAPI_SWAP="FOLDER|TARGET" plays the desktop user's program racing rudolfd -- right after rudolfd's
   realpath() has checked a path through FOLDER, FOLDER is swapped for a link to TARGET, once, so the moment between the check and
   the use is hit every time, not by chance) */
#define _GNU_SOURCE
#include <stdlib.h>
static char *dlzapi_realpath(const char *p, char *o);
#define realpath dlzapi_realpath
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
#undef realpath
static char *dlzapi_realpath(const char *p, char *o)
{
	static int done; char *r = realpath(p, o); const char *sw = getenv("DLZIPAPI_SWAP"), *bar = sw ? strchr(sw, '|') : NULL;
	if (r && bar && !done) {
		char d[PATH_MAX], keep[PATH_MAX + 8]; snprintf(d, sizeof d, "%.*s", (int)(bar - sw), sw);
		size_t l = strlen(d);
		if (!strncmp(r, d, l) && r[l] == '/') { done = 1; snprintf(keep, sizeof keep, "%s.real", d); if (!rename(d, keep) && symlink(bar + 1, d)) {} }
	}
	return r;
}
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r); const char *sp = strchr(spec, ' '); if (!sp) return;
	snprintf(r.method, sizeof r.method, "%.*s", (int)(sp - spec), spec);
	const char *w = sp + 1, *q = strchr(w, '?');
	if (q) { snprintf(r.path, sizeof r.path, "%.*s", (int)(q - w), w); snprintf(r.query, sizeof r.query, "%s", q + 1); } else snprintf(r.path, sizeof r.path, "%s", w);
	char tf[] = "/tmp/dlzipapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	/* (1.6.3 Part 10: DLZIPAPI_BODY=FILE is the request's body, for dl/put) */
	static char *bodyb; const char *bf = getenv("DLZIPAPI_BODY");
	if (bf && *bf) { FILE *bfp = fopen(bf, "rb"); if (bfp) { fseek(bfp, 0, SEEK_END); long bl = ftell(bfp); rewind(bfp); free(bodyb); bodyb = malloc(bl + 1);
		if (bodyb && fread(bodyb, 1, bl, bfp) == (size_t)bl) { r.body = bodyb; r.blen = (size_t)bl; } fclose(bfp); } }
	/* (1.6.3 review: "POST home/guest" reaches api_home, the guest's sign-in; DLZIPAPI_INSTALLED=1 is an installed system) */
	if (!strncmp(r.path, "home/", 5)) api_home(&r, r.path + 5, !strcmp(r.method, "POST")); else api_dl(&r, r.path, !strcmp(r.method, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (!all) { printf("none|\n"); return; } all[tot] = 0;
	char *e = strstr(all, "\r\n"), *bd = strstr(all, "\r\n\r\n"); size_t bl = bd ? tot - (bd + 4 - all) : 0;
	const char *raw = getenv("DLZIPAPI_RAW"); if (raw && bd) { FILE *f = fopen(raw, "wb"); if (f) { fwrite(bd + 4, 1, bl, f); fclose(f); } }
	printf("%.*s|", e ? (int)(e - all) : 0, all);
	for (size_t i = 0; bd && i < bl && i < 600; i++) putchar(bd[4 + i] == '\n' ? ' ' : bd[4 + i]);
	putchar('\n'); fflush(stdout); free(all);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	home_nobind = 1; if (getenv("DLZIPAPI_INSTALLED")) live = 0; dl_store_paths(argv[1]); snprintf(DLZIP_SH, sizeof DLZIP_SH, "%s", argv[2]);
	mkdir(RUN, 0755); signal(SIGCHLD, SIG_DFL);
	for (int i = 3; i < argc; i++) {
		if (!strcmp(argv[i], "wait")) { for (int k = 0; k < 1200 && job_running(); k++) usleep(100000); printf("waited|%s\n", job_running() ? "running" : "ended"); fflush(stdout); continue; }
		one(argv[i]);
	}
	return 0;
}
