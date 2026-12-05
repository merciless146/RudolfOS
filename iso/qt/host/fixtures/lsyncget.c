/* 1.6.3: rudolfd's api() itself (compiled from rudolfd.c, main renamed) asked GET lsync?QUERY (and POST lsync with BODY) as the native
   desktop's programs ask it, for lsyncget163_t.sh: the answer's status line and body */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int c, char **v)
{
	struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "%s", v[1]); snprintf(r.path, sizeof r.path, "/api/lsync"); snprintf(r.query, sizeof r.query, "%s", c > 2 ? v[2] : "");
	if (c > 3) { r.body = v[3]; r.blen = strlen(v[3]); }
	char tf[] = "/tmp/lsg-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); api(&r);
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t n = read(r.fd, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); return 0;
}
