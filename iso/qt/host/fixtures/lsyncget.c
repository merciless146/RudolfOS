/* 1.6.3: rudolfd's api() itself (compiled from rudolfd.c, main renamed) asked GET lsync?QUERY (and POST lsync with BODY) as the native
   desktop's programs ask it, for lsyncget163_t.sh: the answer's status line and body */
/* 1.6.5 (lsyncget163_t.sh case 7): with LSG_SLOW set, every rename waits 80 ms first, so requests sent together overlap between reading
   the copy and writing it, as on a busy computer (a loss there shows only when the lock does not hold) */
/* 1.6.5 (case 8): LSG_PATH another request than lsync */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
static int lsg_rename(const char *a, const char *b) { if (getenv("LSG_SLOW")) { struct timespec t = {0, 80000000}; nanosleep(&t, NULL); } return (rename)(a, b); }
#define rename(a, b) lsg_rename(a, b)
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int c, char **v)
{
	struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "%s", v[1]); snprintf(r.path, sizeof r.path, "%s", getenv("LSG_PATH") ? getenv("LSG_PATH") : "/api/lsync"); snprintf(r.query, sizeof r.query, "%s", c > 2 ? v[2] : "");
	if (c > 3) { r.body = v[3]; r.blen = strlen(v[3]); }
	char tf[] = "/tmp/lsg-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); api(&r);
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t n = read(r.fd, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); return 0;
}
