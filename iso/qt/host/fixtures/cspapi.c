/* 1.6.3 (plan-1.6.3 Part 20, item 3a): rudolfd's csp/report, compiled from rudolfd.c itself (main renamed), as sysextapi.c.
   cspapi post BODY-FILE   : csp_report() with that body, its reply's status line
   cspapi get              : GET csp/report (the counts), its reply's body */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	if (argc < 2) return 2;
	struct req r; memset(&r, 0, sizeof r); char tf[] = "/tmp/cspapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(argv[1], "post") && argc > 2) { strcpy(r.method, "POST"); size_t n = 0; r.body = slurp(argv[2], &n); r.blen = n; csp_report(&r); }
	else { strcpy(r.method, "GET"); api_csp_counts(&r); }
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t k = read(r.fd, b, sizeof b - 1); if (k < 0) k = 0; b[k] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n"); printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
	return 0;
}
