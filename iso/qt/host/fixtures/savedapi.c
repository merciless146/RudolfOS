/* 1.6.3 (plan-1.6.3 Part 20, item 7): rudolfd's saved web pages (oracle/saved/..., /sp/ID/REL), compiled from rudolfd.c itself (main renamed),
   as cspapi.c. RUN and the desktop's address (SP_ORIGINS) may come from the build; the signed-in account from RUN/home-session.
   savedapi new | put ID REL FILE | drop ID | post WHAT QUERY [FILE]   : the request, its reply's status line, "|", its body
   savedapi serve PATH                                                  : GET PATH (/sp/ID/REL) as handle() routes it, the whole reply */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	if (argc < 2) return 2;
	struct req r; memset(&r, 0, sizeof r); char tf[] = "/tmp/savedapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	strcpy(r.method, "POST"); size_t n = 0;
	if (!strcmp(argv[1], "new")) api_saved(&r, "new", 1);
	else if (!strcmp(argv[1], "put") && argc > 4) { snprintf(r.query, sizeof r.query, "id=%s&path=%s", argv[2], argv[3]); r.body = slurp(argv[4], &n); r.blen = n; if (!r.body) r.body = strdup(""); api_saved(&r, "put", 1); }
	else if (!strcmp(argv[1], "drop") && argc > 2) { snprintf(r.query, sizeof r.query, "id=%s", argv[2]); api_saved(&r, "drop", 1); }
	else if (!strcmp(argv[1], "post") && argc > 3) { snprintf(r.query, sizeof r.query, "%s", argv[3]); if (argc > 4) { r.body = slurp(argv[4], &n); r.blen = n; } api_saved(&r, argv[2], 1); }
	else if (!strcmp(argv[1], "get") && argc > 2) { strcpy(r.method, "GET"); api_saved(&r, argv[2], 0); }
	else if (!strcmp(argv[1], "serve") && argc > 2) { strcpy(r.method, "GET"); snprintf(r.path, sizeof r.path, "%s", argv[2]);
		if (strstr(r.path, "..")) reply_err(r.fd, 400, "bad path"); else sp_serve(&r);   /* (as handle(): ".." refused before any route) */
		lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t k; while ((k = read(r.fd, b, sizeof b)) > 0) fwrite(b, 1, k, stdout); return 0; }
	else return 2;
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t k = read(r.fd, b, sizeof b - 1); if (k < 0) k = 0; b[k] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n"); printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
	return 0;
}
