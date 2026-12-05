/* 1.6.3: rudolfd's portal/poll, compiled from rudolfd.c (main renamed): its answer and what it left, for portalold163_t.sh */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(void)
{
	struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "POST");
	char tf[] = "/tmp/portalold-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); api_portal(&r, "poll");
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t n = read(r.fd, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; char *bd = strstr(b, "\r\n\r\n");
	printf("%s\n", bd ? bd + 4 : b); return 0;
}
