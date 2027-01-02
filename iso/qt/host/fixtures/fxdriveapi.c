/* 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"): rudolfd's mount, fs/... and the disks' partition fields with
   an account signed in, compiled from rudolfd.c itself (main renamed), with RD_ROOT_DIR (the root helpers: the real drives helper,
   built for the test) and FSU_SYS (a stand-in /sys) given at build time (fxdrive164_t.sh).
     fxdriveapi ROOT LSFILE "METHOD what?query[ <body-file]"...   each request's status line and body, one per line
   what: mount, umount, fs/..., phones..., bt/files..., cloud...; "PART DEV" prints fsu_disk_part_json's fields; "SYNC" runs fsu_drive_owner_sync (a sign-in's);
   "OWN" (track DO, owndisk164_t.sh) what GET disks has of Rudolf OS's own disk (fsu_own_load: "disk:NAME", "part:NAME" it would open).
   ROOT is the accounts' folder, LSFILE the page's accounts (fixtures/deskls.js), FSU_MAP the accounts' users. Run as root in a
   private mount namespace. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) { if (!strcmp(sp, "SYNC")) { fsu_drive_owner_sync(); puts("SYNC"); }
		if (!strcmp(sp, "OWN")) { fsu_own_load(); printf("OWN"); for (int i = 0; i < fsu_own_nd; i++) printf(" disk:%s", fsu_own_disk[i]); for (int i = 0; i < fsu_own_np; i++) printf(" part:%s", fsu_own_part[i]); puts(""); }
		return; }
	*sp2 = 0; snprintf(r.method, sizeof r.method, "%s", sp);
	if (!strcmp(r.method, "PART")) { fsu_own_load(); str s = {0}; sadd(&s, "%s", ""); fsu_disk_part_json(&s, sp2 + 1); printf("PART {%s}\n", s.b && s.b[0] == ',' ? s.b + 1 : ""); free(s.b); return; }
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/fxdriveapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(r.path, "mount")) api_mount(&r, 1);
	else if (!strcmp(r.path, "umount")) api_mount(&r, 0);
	else if (!strncmp(r.path, "fs/", 3)) api_fs(&r, r.path + 3);
	else if (!strncmp(r.path, "bring/", 6)) { api_bring(&r, r.path + 6, !strcmp(r.method, "POST")); for (int i = 0; i < 100 && job_running(); i++) usleep(50000); }   /* (1.6.5 Part 9, item 10; its job waited for) */
	else if (!strcmp(r.path, "phones")) api_phone(&r, "", !strcmp(r.method, "POST"));   /* (item 6: phone164_t.sh, with PHONE_USB) */
	else if (!strncmp(r.path, "phones/", 7)) api_phone(&r, r.path + 7, !strcmp(r.method, "POST"));
	else if (!strcmp(r.path, "cloud")) api_cloud(&r, "", !strcmp(r.method, "POST"));   /* (item 8: cloud164_t.sh) */
	else if (!strncmp(r.path, "cloud/", 6)) api_cloud(&r, r.path + 6, !strcmp(r.method, "POST"));
	else if (!strcmp(r.path, "oauth")) api_oauth(&r, "", !strcmp(r.method, "POST"));   /* (1.6.5 Part 14, item 1b: oauth165_t.sh) */
	else if (!strncmp(r.path, "oauth/", 6)) api_oauth(&r, r.path + 6, !strcmp(r.method, "POST"));
	else if (!strcmp(r.path, "mail")) api_mail(&r, "", !strcmp(r.method, "POST"));   /* (1.6.5 Part 12: mailkeep165_t.sh) */
	else if (!strncmp(r.path, "mail/", 5)) api_mail(&r, r.path + 5, !strcmp(r.method, "POST"));
	else if (!strcmp(r.path, "bt/files")) api_btfiles(&r, "", !strcmp(r.method, "POST"));   /* (item 7: btfiles164_t.sh) */
	else if (!strncmp(r.path, "bt/files/", 9)) api_btfiles(&r, r.path + 9, !strcmp(r.method, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	free(all); free(r.body);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	snprintf(home_root, sizeof home_root, "%s", argv[1]); snprintf(desk_ls, sizeof desk_ls, "%s", argv[2]);
	const char *v = getenv("FSU_MAP"); if (v) { snprintf(au_map, sizeof au_map, "%s", v); au_on = 1; }
	live = access(RUN "/persistent", F_OK) != 0;
	home_nobind = 1; home_uid = 1000;
	for (int i = 3; i < argc; i++) one(argv[i]);
	return 0;
}
