/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): one fs/... request answered by rudolfd's own code, compiled from rudolfd.c itself (main renamed),
   for a page: fsreal METHOD WHAT?QUERY < body > the answer as it goes over the socket. For xswap165_t.sh (XSAME_REAL in xsame_rd.py), inside
   its private mount namespace; FSU_ROOT and FSU_MAP as in fsuserapi.c */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	const char *v; if (argc < 3 || strncmp(argv[2], "fs/", 3)) return 2;
	if ((v = getenv("FSU_ROOT"))) snprintf(home_root, sizeof home_root, "%s", v);
	if ((v = getenv("FSU_MAP"))) { snprintf(au_map, sizeof au_map, "%s", v); au_on = 1; }
	home_nobind = 1;
	struct req r; memset(&r, 0, sizeof r); snprintf(r.method, sizeof r.method, "%s", argv[1]);
	char w[8000]; snprintf(w, sizeof w, "%s", argv[2] + 3); char *q = strchr(w, '?'); if (q) { *q++ = 0; snprintf(r.query, sizeof r.query, "%s", q); }
	if ((v = getenv("FSREAL_RANGE"))) snprintf(r.range, sizeof r.range, "%s", v);   /* (1.6.5 Part 18, item 8: fs/read from where a pause stopped) */
	size_t cap = 64u << 20, n = 0; ssize_t k; r.body = malloc(cap + 1); while (n < cap && (k = read(0, r.body + n, cap - n)) > 0) n += (size_t)k; r.blen = n;
	/* (into a file first, as the answer may be sent by a child that has another user) */
	FILE *f = tmpfile(); if (!f) return 3; r.fd = dup(fileno(f)); api_fs(&r, w);
	int o = fileno(f); lseek(o, 0, SEEK_SET); static char b[1 << 16]; while ((k = read(o, b, sizeof b)) > 0) if (write(1, b, (size_t)k) != k) return 4;
	return 0;
}
