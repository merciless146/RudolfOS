/* 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): the reader of what rudolf-svc says to Task Manager (rudolf-svchook.h's svc_rows and svc_clean), from
   rudolf-debian.c itself. svclist rows <LIST: the JSON of it; svclist fuzz SEED N <LIST: N broken copies read, built with the sanitizers, each
   answer checked: no byte below 32 or 127, whole UTF-8, no more rows than it may show, each name one that is allowed. */
#define main rudolf_debian_main
#include "../../../sys/rudolf-debian.c"
#undef main
static unsigned long long X; static unsigned rnd(unsigned n) { X ^= X << 13; X ^= X >> 7; X ^= X << 17; return (unsigned)(X % n); }
int main(int argc, char **argv)
{
	static char in[SVC_LISTMAX]; size_t n = fread(in, 1, sizeof in - 1, stdin); in[n] = 0;
	if (argc < 2) return 2;
	if (!strcmp(argv[1], "rows")) { printf("["); int k = svc_rows(stdout, in, 0, 0); printf("]\n"); return k < 0; }
	X = strtoull(argv[2], NULL, 10) * 2654435761ULL + 1; long N = atol(argv[3]), rows = 0;
	for (long i = 0; i < N; i++) {
		size_t l = n; char *b = malloc(n + 200); memcpy(b, in, n + 1);   /* (a buffer of its own size: what is read past it is seen) */
		for (int k = 1 + (int)rnd(8); k; k--) { unsigned w = rnd(5); size_t at = l ? rnd((unsigned)l) : 0;
			if (w == 0 && l) b[at] = (char)rnd(256); else if (w == 1) l = at; else if (w == 2 && l) b[at] = "\t\n\"\\\xe2\x80\xff\x00"[rnd(8)];
			else if (w == 3 && l < n + 190) { memmove(b + at + 1, b + at, l - at); b[at] = (char)rnd(256); l++; } else if (l > 4) { size_t to = rnd((unsigned)l - 3); memmove(b + to, b + at, l - at < 3 ? l - at : 3); } }
		char *t = malloc(l + 1); memcpy(t, b, l); t[l] = 0; free(b); char *o = NULL; size_t on = 0; FILE *f = open_memstream(&o, &on); int had = (int)rnd(SVC_ROWS + 1), k = svc_rows(f, t, 0, had); fclose(f); free(t); rows += k;
		if (had + k > SVC_ROWS) { printf("too many rows\n"); return 1; }
		for (size_t z = 0; z < on; z++) if ((unsigned char)o[z] < 32 || o[z] == 127) { printf("a control character: %s\n", o); return 1; }
		for (char *u = o; (u = strstr(u, "{\"unit\":\"")); ) { u += 9; if (!isalnum((unsigned char)*u) && *u != '_') { printf("a name: %s\n", u); return 1; } for (; *u && *u != '"'; u++) if (!isalnum((unsigned char)*u) && !strchr(":-_.\\@", *u)) { printf("a name: %s\n", u); return 1; } }
		free(o);
	}
	printf("%ld read, %ld rows\n", N, rows); return 0;
}
