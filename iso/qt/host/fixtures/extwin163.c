/* 1.6.3 (docs/plan-1.6.3.md Part 7, step 3): rudolfd's Chromium window opened from Oracle (rudolfd-extwin.inc), compiled from
   rudolfd.c itself (main renamed). Each argument is one step, its answer printed:
     VET                 the vetted list read (its count, then each id)
     POL                 the window's policy, as text
     POLDIR              the window's policy folder made (0, or why)
     URL ADDRESS         1 when the window may open ADDRESS
     GET|POST SPEC       a request (oracle/ext?..., oracle/extwin?...), as rudolfd answers it
   EXW_VET, EXW_RUF, EXW_CONF, EXW_KPX, EXW_POL, EXW_MAD: the places, for the test. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void req(const char *m, const char *spec)
{
	struct req r; memset(&r, 0, sizeof r); char sp[2048]; snprintf(sp, sizeof sp, "%s", spec);
	snprintf(r.method, sizeof r.method, "%s", m);
	char *q = strchr(sp, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp);
	char tf[] = "/tmp/extwin-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(r.path, "oracle/ext")) api_exw_list(&r, !strcmp(m, "POST"));
	else if (!strcmp(r.path, "oracle/extwin")) api_exw_open(&r, !strcmp(m, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[16384]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); b[n > 0 ? n : 0] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%s %.*s|%s\n", m, e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
}
int main(int argc, char **argv)
{
	const char *E[][2] = { { "EXW_VET", exw_vet }, { "EXW_RUF", exw_ruf }, { "EXW_CONF", exw_conf }, { "EXW_KPX", exw_kpx }, { "EXW_POL", exw_pol }, { "EXW_MAD", exw_mad } };
	for (size_t i = 0; i < sizeof E / sizeof E[0]; i++) if (getenv(E[i][0])) snprintf((char *)E[i][1], 300, "%s", getenv(E[i][0]));
	for (int i = 1; i < argc; i++) {
		if (!strcmp(argv[i], "VET")) { struct exw_ext v[40]; int n = exw_vetted(v, 40); printf("VET %d", n); for (int k = 0; k < n; k++) printf(" %s", v[k].id); printf("\n"); continue; }
		if (!strcmp(argv[i], "POL")) { str s = {0}; exw_policy_text(&s); printf("%s", s.b); free(s.b); continue; }
		if (!strcmp(argv[i], "POLDIR")) { char why[200] = ""; int r = exw_policy(why, sizeof why); printf("POLDIR %d %s\n", r, why); continue; }
		if (!strcmp(argv[i], "URL") && i + 1 < argc) { printf("URL %d %s\n", exw_url_ok(argv[i + 1]), argv[i + 1]); i++; continue; }
		if ((!strcmp(argv[i], "GET") || !strcmp(argv[i], "POST")) && i + 1 < argc) { req(argv[i], argv[i + 1]); i++; continue; }
	}
	return 0;
}
