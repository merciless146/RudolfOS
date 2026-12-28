/* 1.6.5 (iso/qt/host/termat165_t.sh): rudolfd's term/open, compiled from rudolfd.c itself (main renamed).
   termapi FILE: term/open with FILE's bytes as its body (no FILE: none); prints "STATUS BODY". */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	au_on = 1; dl_store_bound = 1; static char in[1 << 17]; struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "POST"); snprintf(r.path, sizeof r.path, "/api/term/open");
	if (argc > 1) { int f = open(argv[1], O_RDONLY); ssize_t n = read(f, in, sizeof in - 1); if (n > 0) { r.body = in; r.blen = (size_t)n; } close(f); }
	char tf[] = "/tmp/termapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); api_term(&r, "open");
	lseek(r.fd, 0, SEEK_SET); static char b[1 << 16]; ssize_t n = read(r.fd, b, sizeof b - 1); if (n < 0) n = 0; b[n] = 0;
	char *bd = strstr(b, "\r\n\r\n"); printf("%.3s %s\n", b + 9, bd ? bd + 4 : ""); return 0;
}
