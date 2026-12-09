/* 1.6.4 (docs/plan-1.6.4.md Part 13, item 3): rudolfd's firmware-update guard (rudolfd-fwguard.inc), compiled from rudolfd.c
   itself (main renamed) with its EFI variables, RUN, PERSIST and the Secure Boot certificate given at the build
   (-DEFIV= -DEFIDIR= -DRUN= -DPERSIST= -DSBCERT=). The firmware entry is a stand-in (bootentry60_t.sh tests the real one):
   FWG_ENTRY="CHECK,FIX" its answers to mode 2 and mode 0, each call written to DIR/entry.log.
   fwguardapi DIR STEP...: STEP "start" (fwg_start, as a start does), or "GET what?query" / "POST what?query[@BODYFILE]"
   (what under fw/guard, "" for fw/guard itself); prints "STATUS|BODY" for a request. DIR holds dmi/, esrt/, espcheck (the
   command run), and gets seen, update.json, cache.json, body, persistent. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static char D[200];
static int stand_entry(int mode, str *rep)
{
	const char *e = getenv("FWG_ENTRY"); int ck = e ? atoi(e) : 0, fx = e && strchr(e, ',') ? atoi(strchr(e, ',') + 1) : 0;
	char p[300]; snprintf(p, sizeof p, "%s/entry.log", D); FILE *f = fopen(p, "a"); if (f) { fprintf(f, "%d\n", mode); fclose(f); }
	if (rep) sadd(rep, mode == 2 ? "There is no \"Rudolf OS\" entry: it would be made.\n" : fx ? "Boot0005 could not be written: the firmware did not keep it. Nothing else was changed.\n" : "Boot0005 \"Rudolf OS\" written and read back.\n");
	return mode == 2 ? ck : fx;
}
static void one(const char *spec)
{
	if (!strcmp(spec, "start")) { fwg_start(); printf("started|\n"); fflush(stdout); return; }
	struct req r; memset(&r, 0, sizeof r); const char *sp = strchr(spec, ' '); if (!sp) return;
	snprintf(r.method, sizeof r.method, "%.*s", (int)(sp - spec), spec);
	char w[1000]; snprintf(w, sizeof w, "%s", sp + 1); char *at = strchr(w, '@'), *body = NULL; size_t bl = 0;
	if (at) { *at = 0; body = slurp(at + 1, &bl); }
	char *q = strchr(w, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", w); r.body = body; r.blen = bl;
	char tf[] = "/tmp/fwguardapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	api_fwguard(&r, r.path, !strcmp(r.method, "POST"));
	lseek(r.fd, 0, SEEK_SET); static char b[1 << 20]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); free(body);
	if (n <= 0) { printf("none|\n"); return; } b[n] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); fflush(stdout);
}
int main(int argc, char **argv)
{
	if (argc < 2) return 2;
	snprintf(D, sizeof D, "%s", argv[1]); mkdir(RUN, 0755);
	snprintf(fwg_dmi, sizeof fwg_dmi, "%s/dmi", D); snprintf(fwg_esrt, sizeof fwg_esrt, "%s/esrt", D);
	snprintf(fwg_seen, sizeof fwg_seen, "%s/seen", D); snprintf(fwg_upd, sizeof fwg_upd, "%s/update.json", D);
	snprintf(fwg_cache, sizeof fwg_cache, "%s/cache.json", D); snprintf(fwg_body, sizeof fwg_body, "%s/body", D);
	snprintf(fwg_esp, sizeof fwg_esp, "%s/espcheck", D); snprintf(fwg_persist, sizeof fwg_persist, "%s/persistent", D);
	fwg_entry = stand_entry;
	for (int i = 2; i < argc; i++) one(argv[i]);
	return 0;
}
