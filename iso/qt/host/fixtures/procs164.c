/* 1.6.4 (docs/plan-1.6.4.md Part 6, item 3): rudolfd's processes reply (rudolfd.c's api_processes), compiled from rudolfd.c itself
   (main renamed), as torwinapi.c and dropapi.c are. procs164 "METHOD processes?query" ...: each request's status line and body,
   one per line, the body as it is.

   Why the daemon's own code: the native desktop's harness (iso/qt/native/oracle_native_t.sh) gives the page a stand-in for
   rudolfd. For a tab's tooltip that stand-in must answer with what rudolfd answers, "oframes" included, or the test would be
   checking itself. Here it is the real function: it asks rudolf-launch for the measurement (the want file), reads the file each
   of Oracle's own rudolf-launch writes (/run/user/1000/rudolf-tabmem-oPID.json), keeps the ones whose process still runs, and
   passes them on, exactly as the daemon does. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[4096]; snprintf(sp, sizeof sp, "%s", spec);
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	char tf[] = "/tmp/procs164-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (strcmp(r.path, "processes")) reply_err(r.fd, 404, "not the processes request"); else api_processes(&r);
	lseek(r.fd, 0, SEEK_SET);
	char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (!all) { printf("none|0|\\n"); return; } all[tot] = 0;
	char *e = strstr(all, "\r\n"), *bd = strstr(all, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - all) : 0, all, bd ? bd + 4 : "");
	free(all);
}
int main(int argc, char **argv) { for (int i = 1; i < argc; i++) one(argv[i]); return 0; }
