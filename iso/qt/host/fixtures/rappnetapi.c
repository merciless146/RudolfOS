/* 1.6.3 (plan-1.6.3 Part 20, item 6): rudolfd's rapp/net and the .RAPP frame's policy, compiled from rudolfd.c itself (main renamed),
   as cspapi.c. PERSIST comes from the build (-DPERSIST=...), the signed-in account from RUN/home-session (the test writes it).
   rappnetapi get                  : GET rapp/net
   rappnetapi post WHAT [QUERY]    : POST rapp/net/WHAT?QUERY
   rappnetapi frame FILE [QUERY]   : /lib/rapp-frame.html served from FILE with that query (the whole reply, headers and body)
   Each prints the reply: the status line, "|", the body (frame: the reply as sent). */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	if (argc < 2) return 2;
	struct req r; memset(&r, 0, sizeof r); char tf[] = "/tmp/rappnetapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(argv[1], "get")) { strcpy(r.method, "GET"); api_rappnet(&r, "", 0); }
	else if (!strcmp(argv[1], "post") && argc > 2) { strcpy(r.method, "POST"); if (argc > 3) snprintf(r.query, sizeof r.query, "%s", argv[3]); api_rappnet(&r, argv[2], 1); }
	else if (!strcmp(argv[1], "getwhat") && argc > 2) { strcpy(r.method, "GET"); api_rappnet(&r, argv[2], 0); }
	else if (!strcmp(argv[1], "frame") && argc > 2) { strcpy(r.method, "GET"); strcpy(r.path, "/lib/rapp-frame.html"); if (argc > 3) snprintf(r.query, sizeof r.query, "%s", argv[3]);
		serve_fd_as(&r, open(argv[2], O_RDONLY | O_CLOEXEC), "/x/lib/rapp-frame.html", 0);
		lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t k = read(r.fd, b, sizeof b); if (k > 0) fwrite(b, 1, k, stdout); return 0; }
	else return 2;
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t k = read(r.fd, b, sizeof b - 1); if (k < 0) k = 0; b[k] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n"); printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
	return 0;
}
