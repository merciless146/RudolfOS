/* 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): what rudolf-oauth reads of the network's, fuzzed: a browser's request and what is made of it, a
   query, a service's JSON, its tokens, an id_token, the permissions. The first byte says which. With libFuzzer, or (-DRF_DRIVER) by its own
   mutations from the seeds below:  oauth_fuzz SECONDS [SEED]     oauthfuzz165_t.sh runs it with ASan and UBSan. */
#define OAUTH_FUZZ
#define main oauth_main
#include "../../../sys/rudolf-oauth.c"
#undef main
#include <assert.h>
static void setup(void)
{
	static int once; if (once) return; once = 1;
	S = &SVC[0]; strcpy(CLIENT, "client-id.example"); strcpy(BEGIN, "00112233445566778899aabbccddeeff");
	memset(STATE, 'a', 64); memset(CK, 'b', 64); memset(GIVEN[0], 'e', 64); memcpy(GIVEN[1], CK, 65); given = 2; memset(NONCE, 'c', 64); memset(VERIFIER, 'd', 64);
}
static int one(const uint8_t *d, size_t n)
{
	setup(); if (n < 2) return 0;
	int k = d[0] % 6; S = &SVC[d[0] / 6 % 3]; MAIL = d[0] & 128 && S->mail; d++; n--;
	char *b = malloc(n + 1); memcpy(b, d, n); b[n] = 0;   /* (exactly as long as it is: a step past the end is seen) */
	if (k == 0) {
		static breq q; static char code[MAXCODE + 2]; if (n <= MAXREQ && breq_read(b, n, &q) == 1) for (int i = 0; i < 2; i++) { int mine; bound = i; int v = judge(&q, &mine, code, sizeof code);
			if (v == GO) assert(mine >= 0 && (!i || mine == 1)); if (v == CODE) assert(i && q.get && q.host == 1 && !q.origin && q.nav && printable(code, MAXCODE) && strstr(q.cookie, COOKIE)); else assert(!*code || v == WRONG || v == NO || v == SERR); }
	} else if (k == 1) { char o[64]; int r = q_get(b, "state", o, sizeof o); assert(r >= -1 && strlen(o) < sizeof o); }
	else if (k == 2) { if (js_ok(b)) { char o[100]; js_get(b, "a", 0, o, sizeof o); assert(strlen(o) < sizeof o); js_get(b, "a", 1, o, 12); refusal(400, b); } }
	else if (k == 3) { static char r[MAXTOK + 1]; if (js_ok(b)) if (!tokens(b, r, sizeof r)) assert(printable(ACCESS, MAXTOK) && LIFE >= 1 && LIFE <= 86400 && (!*r || printable(r, MAXTOK))); }
	else if (k == 4) { if (n < MAXANSWER) {   /* (a payload, made an id_token here so the mutations reach its insides; or the text as it is) */
		char *t = malloc(n * 2 + 20); size_t o = 0; if (d[0] == '{') { memcpy(t, "e30.", 4); o = 4; for (size_t i = 0; i < n; i += 3) { uint32_t v = (uint32_t)d[i] << 16 | (i + 1 < n ? (uint32_t)d[i + 1] << 8 : 0) | (i + 2 < n ? d[i + 2] : 0); for (int j = 0; j < 4 && (size_t)j <= n - i; j++) t[o++] = B64U[v >> (18 - 6 * j) & 63]; } strcpy(t + o, ".c2ln"); } else memcpy(t, b, n + 1);
		if (!id_read(t, 1000000000)) assert(printable(SUB, 255) && name_fine(NAME_, 254)); free(t); } }
	else { char *m = memchr(b, '|', n); if (m) { *m = 0; scopes_ok(b, m + 1); name_fine(m + 1, 250); same(b, m + 1); ck_has(b, m + 1); } }
	free(b); return 0;
}
int LLVMFuzzerTestOneInput(const uint8_t *d, size_t n) { return one(d, n); }
static const char *const SEED[] = {
	"\0GET /signin/google?code=4%2Fabc&state=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&iss=https%3A%2F%2Faccounts.google.com HTTP/1.1\r\nHost: 127.0.0.1:905\r\nCookie: a=b; rudolf_signin=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\r\nSec-Fetch-Mode: navigate\r\n\r\n",
	"\6GET /signin/microsoft?error=access_denied&state=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa HTTP/1.1\r\nHost: localhost:905\r\nCookie: rudolf_signin=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\r\n\r\n",
	"\0GET /begin/00112233445566778899aabbccddeeff HTTP/1.1\r\nHost: 127.0.0.1:905\r\nOrigin: null\r\n\r\n",
	"\0GET /begin/00112233445566778899aabbccddeeff/go HTTP/1.1\r\nHost: 127.0.0.1:905\r\nCookie: rudolf_signin=eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee\r\n\r\n", "\1code=a%20b&st%61te=x+y&state=z&=&&state",
	"\2{\"a\":\"\\u00e9\\ud83d\\ude00\\n\",\"b\":[1,2,{\"a\":3}],\"error\":\"invalid_grant\",\"c\":-1.5e3,\"d\":null}", "\2{\"a\":123,\"a\":4}", "\2{\"a\":[[[[[[[[[[[[[[[[[[[[1]]]]]]]]]]]]]]]]]]]]}",
	"\3{\"access_token\":\"ya29.abc\",\"token_type\":\"Bearer\",\"expires_in\":3599,\"refresh_token\":\"1//abc\",\"scope\":\"openid\"}", "\3{\"access_token\":\"x\",\"token_type\":\"bearer\",\"expires_in\":\"99999999999\"}",
	"\4{\"iss\":\"https://accounts.google.com\",\"aud\":\"client-id.example\",\"exp\":1000003600,\"nonce\":\"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc\",\"sub\":\"123\",\"email\":\"ann@example.org\"}",
	"\12{\"iss\":\"https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0\",\"tid\":\"9188040d-6c67-4c5b-b112-36a304b66dad\",\"aud\":\"client-id.example\",\"exp\":1000003600,\"nonce\":\"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc\",\"sub\":\"1\",\"preferred_username\":\"\xc3\xa9@example.org\"}",
	"\4eyJhIjoxfQ.eyJhIjoxfQ.c2ln", "\5Files.ReadWrite SMTP.Send|https://graph.microsoft.com/files.readwrite SMTP.Send", "\5rudolf_signin=abc; rudolf_signin=\xf0\x9f\x98\x80|abc", NULL };
#ifdef RF_DRIVER
int main(int c, char **v)
{
	long secs = c > 1 ? atol(v[1]) : 20, n = 0, whole = 0; srand(c > 2 ? (unsigned)atoi(v[2]) : 1); time_t end = time(NULL) + secs; int ns = 0; while (SEED[ns]) ns++;
	static const char *const W[] = { "\r\n", "\r\n\r\n", "%00", "%", "&state=", "\\u0000", "\\ud800", "\"", "{", "}", "[", ",", "\xff", ":", "Host: ", "=", ";", "|", ".", "\\", "999999999999999999999" };
	for (int i = 0; i < ns; i++) one((const uint8_t *)SEED[i], 1 + strlen(SEED[i] + 1));   /* (the seeds as they are: some must be taken whole) */
	{ static breq q; static char code[MAXCODE + 2]; int mine; setup(); S = &SVC[0]; bound = 1; whole = breq_read(SEED[0] + 1, strlen(SEED[0] + 1), &q) == 1 && judge(&q, &mine, code, sizeof code) == CODE && !strcmp(code, "4/abc"); if (!whole) { puts("the good request is not taken"); return 1; } }
	static uint8_t b[20000];
	while ((n & 1023) || time(NULL) < end) {
		const char *s = SEED[rand() % ns]; size_t l = 1 + strlen(s + 1); memcpy(b, s, l);
		for (int m = 1 + rand() % 6; m--; ) switch (rand() % 6) {
			case 0: b[(size_t)rand() % l] = (uint8_t)rand(); break;
			case 1: b[(size_t)rand() % l] ^= (uint8_t)(1 << rand() % 8); break;
			case 2: { size_t a = (size_t)rand() % l, k = (size_t)rand() % (l - a) + 1; if (l - k > 2) { memmove(b + a, b + a + k, l - a - k); l -= k; } break; }
			case 3: { size_t a = (size_t)rand() % l, k = (size_t)rand() % (l - a) + 1; if (l + k < sizeof b) { memmove(b + a + k, b + a, l - a); l += k; } break; }
			case 4: { const char *w = W[(size_t)rand() % (sizeof W / sizeof *W)]; size_t k = strlen(w), a = 1 + (size_t)rand() % l; if (a > l) a = l; if (l + k < sizeof b) { memmove(b + a + k, b + a, l - a); memcpy(b + a, w, k); l += k; } break; }
			default: { const char *o = SEED[rand() % ns]; size_t ol = 1 + strlen(o + 1), a = (size_t)rand() % ol, k = ol - a; if (l + k < sizeof b) { memcpy(b + l, o + a, k); l += k; } } }
		one(b, l); n++;
	}
	printf("Done %ld runs\n", n); return 0;
}
#endif
