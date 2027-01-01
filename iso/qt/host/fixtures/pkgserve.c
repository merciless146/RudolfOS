/* 1.6.5 (docs/plan-1.6.5.md Part 27): a package's page as rudolfd answers it, compiled from rudolfd.c itself (main renamed), as rappnetapi.c:
   pkgserve FILE PATH [RANGE]: the whole reply to GET PATH whose file is FILE. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	static struct req r; char tf[] = "/tmp/pkgserve-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); strcpy(r.method, "GET"); snprintf(r.path, sizeof r.path, "%s", argv[2]); if (argc > 3) snprintf(r.range, sizeof r.range, "%s", argv[3]);
	serve_fd_as(&r, open(argv[1], O_RDONLY | O_CLOEXEC), argv[2], 0);
	lseek(r.fd, 0, SEEK_SET); char b[65536]; ssize_t k; while ((k = read(r.fd, b, sizeof b)) > 0) fwrite(b, 1, k, stdout);
	return 0;
}
