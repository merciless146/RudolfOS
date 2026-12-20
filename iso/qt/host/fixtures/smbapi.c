/* 1.6.4 (docs/plan-1.6.4.md Part 23, step 2): rudolfd's share/... requests with an account signed in, compiled from rudolfd.c itself
   (main renamed), with RD_ROOT_DIR (stand-in root helpers "smb" and "network" that write down what they are given) at build time
   (smbapi164_t.sh).
     smbapi ROOT LSFILE "METHOD what?query[ <body-file][ !GRANT]"...   each request's status line and body, one per line
   what: share/... through api() itself (the fresh gate included); "LOCK" and "UNLOCK" run what desktop/lock and desktop/unlock
   run for sharing; "TICK" the 10-second check of the network; "SIGNOUT UID" what a sign-out runs. Env: FSU_MAP the accounts' users, SMB_ROUTE a stand-in /proc/net/route,
   SMB_STOPON the setting's file, SMB_ARP a stand-in /proc/net/arp,
   SMB_PROF the networks' marks. Run as root in a private mount namespace. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	if (!strcmp(spec, "LOCK")) { smb_lock(); puts("LOCK"); return; }
	if (!strcmp(spec, "UNLOCK")) { smb_unlock(); puts("UNLOCK"); return; }
	if (!strcmp(spec, "TICK")) { smb_tick(); puts("TICK"); return; }
	if (!strncmp(spec, "SIGNOUT ", 8)) { smb_stop_uid((unsigned)atoi(spec + 8)); puts("SIGNOUT"); return; }
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *g = strstr(sp, " !"); if (g) { *g = 0; snprintf(r.fresh, sizeof r.fresh, "%s", g + 2); }
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "/api/%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/smbapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	api(&r);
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
	if ((v = getenv("SMB_ROUTE"))) snprintf(smb_route, sizeof smb_route, "%s", v);
	if ((v = getenv("SMB_STOPON"))) snprintf(smb_stopon_file, sizeof smb_stopon_file, "%s", v);
	if ((v = getenv("SMB_ARP"))) snprintf(smb_arp, sizeof smb_arp, "%s", v);
	if ((v = getenv("SMB_PROF"))) snprintf(smb_prof_file, sizeof smb_prof_file, "%s", v);
	if ((v = getenv("SMB_HOSTF"))) snprintf(smb_host_file, sizeof smb_host_file, "%s", v);
	if ((v = getenv("SMB_MID"))) snprintf(smb_mid_file, sizeof smb_mid_file, "%s", v);
	live = access(RUN "/persistent", F_OK) != 0;
	home_nobind = 1; home_uid = 1000;
	for (int i = 3; i < argc; i++) { one(argv[i]); fflush(stdout); }
	return 0;
}
