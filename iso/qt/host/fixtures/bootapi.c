/* 1.6.3 (docs/plan-1.6.3.md Part 12): rudolfd's bootmenu requests (api_bootmenu), compiled from rudolfd.c itself (main renamed)
   with its EFI variables in a folder of the test's own (EFIV, EFIDIR given at the build: -DEFIV=... -DEFIDIR=...), as
   dlzipapi.c does for Downloads. bootapi REQUEST...: each "GET what?query" or "POST what?query" (what under bootmenu/, or ""
   for bootmenu itself); prints "STATUS|BODY" per request. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r); const char *sp = strchr(spec, ' '); if (!sp) return;
	snprintf(r.method, sizeof r.method, "%.*s", (int)(sp - spec), spec);
	const char *w = sp + 1, *q = strchr(w, '?');
	if (q) { snprintf(r.path, sizeof r.path, "%.*s", (int)(q - w), w); snprintf(r.query, sizeof r.query, "%s", q + 1); } else snprintf(r.path, sizeof r.path, "%s", w);
	char tf[] = "/tmp/bootapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	api_bootmenu(&r, r.path, !strcmp(r.method, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); if (n <= 0) { printf("none|\n"); return; } b[n] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); fflush(stdout);
}
int main(int argc, char **argv) { mkdir(RUN, 0755); for (int i = 1; i < argc; i++) one(argv[i]); return 0; }
