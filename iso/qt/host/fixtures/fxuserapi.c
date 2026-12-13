/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): rudolfd's file requests made as the account's own Linux user, compiled from rudolfd.c
   itself (main renamed), as homesessapi.c is. fxuserapi ETC LSFILE SPEC...: each SPEC is "METHOD fs/OP?QUERY[ <BODYFILE]", answered
   as rudolfd answers it -- in a process of its own (main's fork), so the change of user is the real one -- and printed as
   "STATUS-LINE|BODY", then the process's own state after the request: "#cred uid=U euid=E fsuid=F gid=G caps=CAPEFF dump=D
   token=T rootfd=R" (T: 1 when rudolfd's token is still in the process). "H METHOD home/...?..." runs a home request in the fixture
   itself, as root (to open and lock the accounts' folders as the sign-in does). Run as root in a private mount namespace. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	int home = !strncmp(sp, "H ", 2); char *s0 = home ? sp + 2 : sp;
	char *sp2 = strchr(s0, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", s0);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/fxuserapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	int post = !strcmp(r.method, "POST");
	char cred[400] = "";
	if (home) { dl_store_state(); api_home(&r, r.path + 5, post); }
	else {
		int cp[2]; if (pipe(cp)) return;
		fflush(stdout);
		pid_t p = fork();
		if (p == 0) {
			close(cp[0]);
			fx_api(&r, r.path + 3);
			char st[4096] = "", caps[40] = "?"; int sf = open("/proc/self/status", O_RDONLY); if (sf >= 0) { ssize_t k = read(sf, st, sizeof st - 1); if (k > 0) st[k] = 0; close(sf); }
			char *c = strstr(st, "CapEff:\t"); if (c) sscanf(c + 8, "%39s", caps);
			int tk = 0; for (size_t i = 0; i < sizeof token; i++) if (token[i]) tk = 1;
			char o[400]; int n = snprintf(o, sizeof o, "#cred uid=%u euid=%u fsuid=%d gid=%u caps=%s dump=%d token=%d rootfd=%d", (unsigned)getuid(), (unsigned)geteuid(), setfsuid((uid_t)-1), (unsigned)getgid(), caps, prctl(PR_GET_DUMPABLE, 0, 0, 0, 0), tk, root_fd);
			if (write(cp[1], o, n) < 0) {}
			_exit(0);
		}
		close(cp[1]); ssize_t k = read(cp[0], cred, sizeof cred - 1); if (k > 0) cred[k] = 0; close(cp[0]);
		int ws; waitpid(p, &ws, 0);
	}
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "", cred);
	free(all); free(r.body);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	snprintf(au_etc, sizeof au_etc, "%s", argv[1]); snprintf(desk_ls, sizeof desk_ls, "%s", argv[2]);
	au_on = 1; home_nobind = 1;
	snprintf(token, sizeof token, "0123456789abcdef0123456789abcdef");
	for (int i = 3; i < argc; i++) one(argv[i]);
	return 0;
}
