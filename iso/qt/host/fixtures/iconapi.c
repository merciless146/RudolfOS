/* 1.6.5 (iso/qt/host/iconlink165_t.sh): rudolfd's debian/icon and download/NAME, compiled from rudolfd.c itself (main renamed).
   iconapi REQUEST...: "icon PATH" or "download NAME"; prints "STATUS|TYPE|BODY" (the body's first 200 bytes), a line each. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	au_on = 1;
	for (int i = 1; i < argc; i++) {
		char *a = strchr(argv[i], ' '); if (!a) continue; *a++ = 0;
		struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "GET"); char tf[] = "/tmp/iconapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
		char e[4096], *q = e; for (char *s = a; *s && q < e + 4000; s++) if (isalnum((unsigned char)*s) || strchr("/._-", *s)) *q++ = *s; else q += sprintf(q, "%%%02X", (unsigned char)*s); *q = 0;
		if (!strcmp(argv[i], "icon")) { snprintf(r.path, sizeof r.path, "/api/debian/icon"); snprintf(r.query, sizeof r.query, "path=%s", e); api_debian(&r, "icon"); }
		else { snprintf(r.path, sizeof r.path, "/api/download/%s", e); api(&r); }
		lseek(r.fd, 0, SEEK_SET); static char b[1 << 16]; ssize_t n = read(r.fd, b, sizeof b - 1); if (n < 0) n = 0; b[n] = 0;
		char *l = strstr(b, "\r\n"), *t = strcasestr(b, "Content-Type: "), *bd = strstr(b, "\r\n\r\n"); size_t tl = t ? strcspn(t + 14, "\r") : 0;
		printf("%.*s|%.*s|%.200s\n", l ? (int)(l - b) : 0, b, (int)tl, t ? t + 14 : "", bd ? bd + 4 : ""); close(r.fd);
	}
	return 0;
}
