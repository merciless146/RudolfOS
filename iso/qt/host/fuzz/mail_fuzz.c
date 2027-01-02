/* 1.6.5 (docs/plan-1.6.5.md Part 12, item 8): what rudolf-mail reads of a mail server's, fuzzed: each request carried out as it is, with a server whose
   words are the fuzzer's. The first byte says which. What it answers must be JSON of whole characters, none that hides. With libFuzzer, or
   (-DMF_DRIVER) by its own mutations from the seeds below:  mail_fuzz SECONDS [SEED]     mailfuzz165_t.sh runs it with ASan and UBSan. */
#define MAIL_FUZZ
#define main mail_main
#include "../../../sys/rudolf-mail.c"
#undef main
#include <assert.h>
static buf OUT; static size_t BODYN;
static void tell(char t, const void *p, size_t n) { if (t == 'J') add_n(&OUT, p, n); else if (t == 'D') BODYN += n; }
/* JSON enough: braces and quotes in pairs, whole UTF-8, nothing that hides */
static void json_ok(const char *s, size_t n)
{
	int d = 0, q = 0; for (size_t i = 0; i < n; ) { uint32_t v; int l = utf8_at((const unsigned char *)s + i, n - i, &v); assert(l && !hides(v));
		if (q) { if (v == '\\') { assert(i + 1 < n && (s[i + 1] == '"' || s[i + 1] == '\\')); i += 2; continue; } if (v == '"') q = 0; }
		else if (v == '"') q = 1; else if (v == '{' || v == '[') d++; else if (v == '}' || v == ']') assert(--d >= 0);
		i += (size_t)l; }
	assert(!d && !q);
}
static char user[] = "ann@example.com", none[] = "", host[] = "localhost";
static void up(int c) { cn_drop(&IC); IC.fd = 1000000; used = tick(); caps = c; have_caps = 1; tagno = 0; WHY = NULL; SAIDN = 0; gone = 0; refused_[0] = refused_[1] = 0; }
static int one(const uint8_t *d, size_t n)
{
	if (n < 2) return 0;
	int k = d[0] % 10, hi = d[0] / 10; d++; n--; char *b = malloc(n + 1); memcpy(b, d, n); b[n] = 0;   /* (exactly as long as it is: a step past the end is seen) */
	USER_ = user; snprintf(PASS, sizeof PASS, "pw"); IMAP = (srv_t){ host, none, 993, 1 }; SMTP = (srv_t){ host, none, 465, !(hi & 1) };
	OUT.n = 0; BODYN = 0; FZ = b; FZN = n; up(hi & 1 ? C_MOVE | C_UIDPLUS : hi & 2 ? C_SPECIAL | C_EXTENDED : 0);
	if (k == 0) rq_folders();
	else if (k == 1) rq_list("494e424f58", "1", hi & 1 ? "3" : "200", hi >> 1 & 1);
	else if (k == 2) { rq_source("494e424f58", "7", "5"); assert(BODYN <= MAXMSG); }
	else if (k == 3) rq_search("494e424f58", "abc");
	else if (k == 4) { if (hi & 4) rq_move("494e424f58", "7", "5,6", "5472617368"); else if (hi & 2) rq_move("494e424f58", "7", "5,6", NULL); else rq_flag("494e424f58", "7", "5", "+seen"); }
	else if (k == 5) { cn_drop(&IC); IMAP.tls = !(hi & 1); if (!im_up()) assert(IC.fd == 1000000); }
	else if (k == 6) {
		char a[] = "bob@example.org", c[] = "eve@example.org", *to[] = { a, c }; buf m = { 0 }; add(&m, "Subject: a\r\n\r\n.b\r\n"); const char *s = sm_send(to, 2, user, &m); wipe(&m);
		assert(!strcmp(s, "sent") || !strcmp(s, "refused") || !strcmp(s, "later") || !strcmp(s, "notsent") || !strcmp(s, "unknown")); if (strcmp(s, "sent")) { no(NULL); assert(WHY); } }
	else if (k == 7) {
		buf o = { 0 }; if (!utf7(b, n, &o)) { uint32_t v; for (size_t i = 0; i < o.n; ) { int l = utf8_at((unsigned char *)o.b + i, o.n - i, &v); assert(l); i += (size_t)l; } }
		int h = 0; if (!wire(b, n, &o, &h)) { assert(o.n >= 2 && o.b[o.n - 1] == '\n'); for (size_t i = 0; i < o.n; i++) { if (o.b[i] == '\n') assert(i && o.b[i - 1] == '\r'); if (o.b[i] == '\r') assert(o.b[i + 1] == '\n'); } assert(!strstr(o.b, "\r\n.\r\n") && strncmp(o.b, ".\r\n", 3)); }
		wipe(&o); add_js(&o, b, n, 200); json_ok(o.b, o.n); wipe(&o); when(b, n); if (!memchr(b, 0, n) && addr_ok(b, &h)) assert(!strpbrk(b, "\r\n <>,")); uids_ok(b); }
	else if (k == 8) { fetch_t m; cur c = { b, b + n }; if (fetch_read(b, n, &m) == 1 && (m.got & G_BODY)) { buf o = { 0 }; tk_text(m.body, &o); assert(o.n <= n); wipe(&o); } int i = 0; for (tok t; (t = tk(&c)).t; i++) assert(t.s >= b && t.s + t.n <= b + n && i < (int)n + 1); }
	else if (n < sizeof CFG) { memcpy(CFG, b, n + 1); if (!memchr(b, 0, n) && !config()) assert(IMAP.port > 0 && SMTP.port < 65536 && host_ok(SMTP.host) && *USER_ && *PASS); }
	if (OUT.n) json_ok(OUT.b, OUT.n);
	cn_drop(&IC); cn_drop(&SC); free(b); return 0;
}
int LLVMFuzzerTestOneInput(const uint8_t *d, size_t n) { return one(d, n); }
#define SEL "* 7 EXISTS\r\n* OK [UIDVALIDITY 7] v\r\n* OK [UIDNEXT 9] n\r\na1 OK [READ-WRITE] in\r\n"
static const char *const SEED[] = {
	"\0* LIST (\\HasNoChildren \\Sent) \"/\" \"Sent\"\r\n* LIST () \"/\" {5}\r\nCaf&A\r\n* LIST () \"/\" \"Caf&AOk- \\\"x\\\\\"\r\n* LIST (\\Noselect) NIL INBOX\r\na1 OK done\r\n",
	"\1" SEL "* 6 FETCH (UID 5 FLAGS (\\Seen $x) INTERNALDATE \" 1-Jan-2027 10:00:00 +0100\" RFC822.SIZE 300 X (\"a\" (b {2}\r\n)( NIL)) BODY[HEADER.FIELDS (DATE FROM)]<0> {13}\r\nSubject: a\r\n\r)\r\n* 5 FETCH (UID 4 FLAGS () RFC822.SIZE 1 BODY[HEADER.FIELDS (DATE)]<0> \"b\")\r\na2 OK\r\n",
	"\2" SEL "* 5 FETCH (UID 5 RFC822.SIZE 10 BODY[]<0> {10}\r\n0123456789)\r\na2 OK\r\n", "\2" SEL "* 1 EXPUNGE\r\n* 5 FETCH (FLAGS (\\Seen) UID 5 BODY[]<0> NIL)\r\na2 OK\r\n",
	"\3" SEL "+ go\r\n* SEARCH 4 9 1 4294967295 (MODSEQ 5)\r\n* SEARCH\r\na2 OK\r\n", "\4" SEL "a2 OK\r\n", "\x18" SEL "a2 OK\r\n", "\x2c" SEL "a2 OK [COPYUID 1 5 6] x\r\na3 OK\r\na4 OK\r\n", "\x2c" SEL "a2 NO [TRYCREATE] \x1b\r\n",
	"\5* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR] hi\r\na1 OK [CAPABILITY IMAP4rev1 MOVE] in\r\n", "\5* OK hi\r\n* CAPABILITY IMAP4rev1\r\na1 OK\r\na2 OK in\r\n* CAPABILITY IDLE\r\na3 OK\r\n", "\5* OK hi\r\n* CAPABILITY AUTH=PLAIN\r\na1 OK\r\n+ \r\na2 NO [AUTHENTICATIONFAILED] \xff\r\n",
	"\6""220-a\r\n220 b\r\n250-x\r\n250-SIZE 100\r\n250 AUTH PLAIN LOGIN\r\n235 in\r\n250 ok\r\n250 ok\r\n251 ok\r\n354 go\r\n250 taken\r\n", "\6""220 b\r\n250-x\r\n250 AUTH LOGIN\r\n334 a\r\n334 b\r\n235 in\r\n250 ok\r\n250 ok\r\n450-a\r\n450 later\r\n",
	"\7&AOk-&2D3eAA-&-x,", "\7.a\r\n.\r\nb\n.\r.\r\n..", "\7\xe2\x80\xae\xc3\xa9\xff\"\\\x07", "\7" "17-Jul-1996 02:44:25 -0700", "\7" "ann.b+c@example.com", "\7" "1,2,4294967295",
	"\10" "5 FETCH (UID 5 BODY[HEADER.FIELDS (A B)]<0> \"a\\\"b\" X ((1) (2)) FLAGS (\\Seen))", "\11" "localhost\n993\ntls\n\nlocalhost\n587\nstarttls\n0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\nann\npw", NULL };
static size_t slen(const char *s) { return 1 + strlen(s + 1); }
#ifdef MF_DRIVER
int main(int c, char **v)
{
	long secs = c > 1 ? atol(v[1]) : 20, n = 0; srand(c > 2 ? (unsigned)atoi(v[2]) : 1); time_t end = time(NULL) + secs; int ns = 0; while (SEED[ns]) ns++;
	static const char *const W[] = { "\r\n", "{", "}", "{4294967295}\r\n", "{2097152}\r\n", "{0}\r\n", "(", ")", "((((((((((((((((((((((((((((((((((((", "\"", "\\", "NIL", " ", "[", "]", "<0>", "&", "&AAA-", "a2 OK\r\n", "+ \r\n", "* BYE\r\n", "* ", "99999999999999999999", "250 ", "\xff", "\xe2\x80\xae" };
	/* (the seeds as they are: most must be taken whole) */
	for (int i = 0; i < ns; i++) { one((const uint8_t *)SEED[i], slen(SEED[i])); if ((i < 3 || (i > 3 && i < 8)) && (!OUT.n || strncmp(OUT.b, "{\"ok\":true", 10))) { printf("seed %d is not taken: %s\n", i, OUT.n ? OUT.b : "-"); return 1; } }
	static uint8_t b[20000];
	while ((n & 255) || time(NULL) < end) {
		const char *s = SEED[rand() % ns]; size_t l = slen(s); memcpy(b, s, l);
		for (int m = 1 + rand() % 5; m--; ) switch (rand() % 6) {
			case 0: b[(size_t)rand() % l] = (uint8_t)rand(); break;
			case 1: b[(size_t)rand() % l] ^= (uint8_t)(1 << rand() % 8); break;
			case 2: { size_t a = (size_t)rand() % l, k = (size_t)rand() % (l - a) + 1; if (l - k > 2) { memmove(b + a, b + a + k, l - a - k); l -= k; } break; }
			case 3: { size_t a = (size_t)rand() % l, k = (size_t)rand() % (l - a) + 1; if (l + k < sizeof b) { memmove(b + a + k, b + a, l - a); l += k; } break; }
			case 4: { const char *w = W[(size_t)rand() % (sizeof W / sizeof *W)]; size_t k = strlen(w), a = 1 + (size_t)rand() % l; if (a > l) a = l; if (l + k < sizeof b) { memmove(b + a + k, b + a, l - a); memcpy(b + a, w, k); l += k; } break; }
			default: { const char *o = SEED[rand() % ns]; size_t ol = slen(o), a = (size_t)rand() % ol, k = ol - a; if (l + k < sizeof b) { memcpy(b + l, o + a, k); l += k; } } }
		one(b, l); n++;
	}
	printf("Done %ld runs\n", n); return 0;
}
#endif
