/* 1.6.2 (docs/plan-1.6.2.md Part 30): a fuzz test of the LAN game relay's parsing (rudolf-duel.c, compiled from it with
 * RD_NO_MAIN): what any computer on the local network can send it. Multicast DNS: its own announcement read back by
 * find's parser (duel_parse) as a round trip, the hand-made packets that break DNS parsers (compression loops, pointers
 * past the end, labels past the end, counts far beyond the records, a TXT string past its record), then mutations for a
 * bounded time, both through duel_parse (find) and mdns_wants (the relay answering questions). The games' messages: the
 * JSON fields the relay reads (jget), a line of chat's
 * text (jtext) and what is made of it (chat_msg), a piece of speech (voice_msg), and its UTF-8 check, on hand-made and mutated text. Under AddressSanitizer and
 * UBSan; each input within 50 ms (alarm: a loop).
 *   duel_fuzz SECONDS [SEED]   prints "found Test PC" for the round trip, and "ok N" (inputs read) */
#define RD_NO_MAIN
#include "../../../sys/rudolf-duel.c"
#include <signal.h>
#include <sys/time.h>

static void slow(int sig) { (void)sig; static const char m[] = "FAIL: an input took too long (a loop)\n"; if (write(2, m, sizeof m - 1)) {} _exit(3); }
static long N;
static void arm(void) { struct itimerval it = {{0, 0}, {0, 50000}}; setitimer(ITIMER_REAL, &it, NULL); }
static void disarm(void) { struct itimerval z = {{0, 0}, {0, 0}}; setitimer(ITIMER_REAL, &z, NULL); }
static void reset(void) { NF = 0; NAR = 0; memset(FOUND, 0, sizeof FOUND); memset(AR, 0, sizeof AR); }
static void dns_one(const unsigned char *p, size_t n)
{
	unsigned char *c = malloc(n ? n : 1); memcpy(c, p, n);   /* (its own allocation: ASan sees a read past the end) */
	arm(); reset(); duel_parse(c, n);
	unsigned char *q = malloc(n ? n : 1); memcpy(q, p, n); if (n > 2) q[2] &= 0x7f;   /* (the same as a question) */
	size_t qe = 0; mdns_wants(q, n, &qe); disarm(); N++;
	free(c); free(q);
}
static void text_one(const unsigned char *p, size_t n)
{
	char *c = malloc(n ? n : 1); memcpy(c, p, n); char out[64];
	arm(); jget(c, n, "t", out, sizeof out); jget(c, n, "ver", out, sizeof out); jget(c, n, "want", out, sizeof out); jget(c, n, "game", out, sizeof out); jget(c, n, "proto", out, sizeof out); jget(c, n, "layer", out, 8); jget(c, n, "code", out, 8); if (jget(c, n, "size", out, 8)) whole(out, 2, 16); if (jget(c, n, "mode", out, 24)) mode_ok(out); jget(c, n, "on", out, 16); jget(c, n, "side", out, 16); jget(c, n, "id", out, 16); utf8_ok((unsigned char *)c, n); disarm(); N++;
	free(c);
}
/* typed chat and voice: a line's text read into a buffer of just its size (what comes out is UTF-8, no longer than what came in, one line),
   and the whole message as the host and as a guest of each protocol, and (3) as a pilot of the orbit, the lead or another: what goes out is UTF-8 and begins as the relay's own */
static cl *mk(void) { cl *c = calloc(1, sizeof *c); c->fd = -1; c->ws = c->said = c->chat = c->voice = c->hearing = 1; c->pieces = PIECEBURST; c->spoke = now(); c->tokens = BURST; c->lines = LINEBURST; c->may = 2; c->filled = c->wrote = now(); c->out = malloc(1); c->outl = 1; return c; }   /* (something waiting already: nothing is sent, all is kept to look at) */
static int talk_one(const unsigned char *p, size_t n)
{
	if (!utf8_ok(p, n)) return 0;   /* (refused before it is read: frames()) */
	char *c = malloc(n ? n : 1), *o = malloc(n + 1); memcpy(c, p, n); int cps = 0, bad = 0;
	arm(); int l = jtext(c, n, "s", o, &cps); disarm(); N++;
	if (l > (int)n || (l > 0 && (!utf8_ok((unsigned char *)o, l) || (int)strlen(o) != l || cps > l || cps < 1 || o[0] == ' ' || o[l - 1] == ' '))) bad = 1;
	for (int i = 0; i < l && !bad; i++) if ((unsigned char)o[i] < 0x20 || o[i] == 0x7f) bad = 1;
	for (int pr = 1; pr <= 3 && !bad; pr++) for (int who = 0; who < (pr == 3 ? 4 : 2); who++) {
		cl *h = mk(), *g = mk(), *a = mk(), *b2 = mk(), *all[4] = {h, g, a, b2}, *f = all[who]; memset(&ROOM, 0, sizeof ROOM); ROOM.on = 1; ROOM.proto = pr; ROOM.size = pr == 1 ? 2 : 4; ROOM.host = h; ROOM.g[0] = g; g->id = 1; h->side = g->side = 'A';
		if (pr == 3) { ROOM.g[NG] = a; a->id = NG + 1; ROOM.g[NS - 1] = b2; b2->id = NS; ROOM.lead = a; a->nth = 1; b2->nth = ROOM.came = 2; b2->side = 'B'; }
		arm(); relay_msg(f, c, n); disarm();
		for (int k = 0; k < 4; k++) { cl *x = all[k]; size_t at = 1;
			while (at < x->outl) { unsigned char *b = x->out + at; size_t m = b[1], hl = 2; if (m == 126) { m = (size_t)b[2] << 8 | b[3]; hl = 4; }
				if (at + hl + m > x->outl || ((b[0] & 15) == 1 && (!utf8_ok(b + hl, m) || memcmp(b + hl, "{\"t\":", 5)))) { bad = 1; break; } at += hl + m; } }
		for (int k = 0; k < 4; k++) { free(all[k]->out); free(all[k]); }
	}
	memset(&ROOM, 0, sizeof ROOM); STOP = 0; free(c); free(o);
	return bad;
}
/* what waits to be sent to a player, after its first byte, as text: the frames' own bytes are left in, the texts looked for in it */
static int waits(cl *c, const char *s) { return memmem(c->out, c->outl, s, strlen(s)) != NULL; }
/* speech by hand: a piece as it is written anew, nothing to the speaker; a player whose line is behind is sent none of it, but
   the game's own messages still; a speaker who has gone, or fallen silent, holds no place */
static int speech_check(void)
{
	cl *h = mk(), *g[6]; memset(&ROOM, 0, sizeof ROOM); ROOM.on = 1; ROOM.proto = 3; ROOM.size = 7; ROOM.host = h; h->side = 'A';
	for (int i = 0; i < 6; i++) { g[i] = ROOM.g[i] = mk(); g[i]->id = i + 1; g[i]->side = 'A'; }
#define SAY(c, t) relay_msg(c, t, strlen(t))
	free(g[1]->out); g[1]->out = calloc(1, g[1]->outl = LATE + 1);
	SAY(g[0], "{\"t\":\"v\",\"ch\":\"team\",\"n\":7,\"a\":\"AQID\",\"f\":4,\"x\":\"y\"}");
	const char *want = "{\"t\":\"v\",\"f\":1,\"ch\":\"team\",\"n\":7,\"a\":\"AQID\"}";
	if (!waits(h, want) || !waits(g[2], want) || waits(g[0], "AQID")) return 1;
	if (g[1]->outl != LATE + 1) return 2;
	SAY(h, "{\"t\":\"g\",\"k\":\"st\"}"); if (!waits(g[1], "\"k\":\"st\"")) return 3;
	for (int i = 1; i < 4; i++) SAY(g[i], "{\"t\":\"v\",\"ch\":\"team\",\"n\":1,\"a\":\"AAAA\"}");
	SAY(g[4], "{\"t\":\"v\",\"ch\":\"team\",\"n\":1,\"a\":\"BUSY\"}"); if (!waits(g[4], "\"no\":\"busy\"") || waits(h, "BUSY")) return 4;
	g[0]->piece -= HOLD + 0.1; SAY(g[4], "{\"t\":\"v\",\"ch\":\"team\",\"n\":2,\"a\":\"FREE\"}"); if (!waits(h, "FREE") || g[0]->talks[0]) return 5;
	SAY(g[5], "{\"t\":\"v\",\"ch\":\"team\",\"n\":1,\"a\":\"BUSY\"}"); leave(g[3]); SAY(g[5], "{\"t\":\"v\",\"ch\":\"team\",\"n\":2,\"a\":\"LEFT\"}"); if (waits(h, "BUSY") || !waits(h, "LEFT")) return 6;
	free(h->out); free(h); for (int i = 0; i < 6; i++) { free(g[i]->out); free(g[i]); }
	memset(&ROOM, 0, sizeof ROOM); STOP = 0; return 0;
}
int main(int argc, char **argv)
{
	int secs = argc > 1 ? atoi(argv[1]) : 10; unsigned seed = argc > 2 ? (unsigned)atoi(argv[2]) : (unsigned)time(NULL);
	signal(SIGALRM, slow); srand(seed);
	/* the relay's own announcement, read back */
	snprintf(ME.name, sizeof ME.name, "Test PC"); snprintf(ME.code, sizeof ME.code, "ABC234"); snprintf(ME.v, sizeof ME.v, "0.5.2"); snprintf(ME.game, sizeof ME.game, "ember-reach");
	snprintf(ME.host, sizeof ME.host, "rudolf-duel-abc234.local"); snprintf(ME.inst, sizeof ME.inst, "Test PC." SVC); ME.port = 47731; inet_pton(AF_INET, "192.168.1.20", &ME.addr);
	buf a = {0}; mdns_answer(&a, 120, 0, NULL, 0);
	reset(); duel_parse(a.b, a.n);
	int found = 0; for (int i = 0; i < NF; i++) if (FOUND[i].srv && FOUND[i].txt && !strcmp(FOUND[i].inst, "Test PC." SVC) && FOUND[i].port == 47731 && !strcmp(FOUND[i].code, "ABC234") && !strcmp(FOUND[i].v, "0.5.2") && !strcmp(FOUND[i].game, "ember-reach") && NAR == 1 && !strcmp(AR[0].ip, "192.168.1.20") && !strcasecmp(AR[0].name, FOUND[i].host)) found = 1;
	if (!found) { fprintf(stderr, "FAIL: the announcement was not read back (%d services, %d addresses)\n", NF, NAR); return 1; }
	printf("found Test PC\n");
	/* a question for the service is one the relay answers; one for another isn't */
	{ buf q = {0}; put16(&q, 0); put16(&q, 0); put16(&q, 1); put16(&q, 0); put16(&q, 0); put16(&q, 0); pname(&q, NULL, SVC); put16(&q, 12); put16(&q, 1); size_t e = 0; int w1 = mdns_wants(q.b, q.n, &e);
	  buf q2 = {0}; put16(&q2, 0); put16(&q2, 0); put16(&q2, 1); put16(&q2, 0); put16(&q2, 0); put16(&q2, 0); pname(&q2, NULL, "_ipp._tcp.local"); put16(&q2, 12); put16(&q2, 1); int w2 = mdns_wants(q2.b, q2.n, &e);
	  if (!w1 || w2) { fprintf(stderr, "FAIL: questions: ours %d, another's %d\n", w1, w2); return 1; } free(q.b); free(q2.b); }
	/* the JSON fields and the UTF-8 check, by hand */
	{ char o[64];
	  struct { const char *s, *k, *want; int ty; } J[] = {
		{"{\"t\":\"host\",\"v\":\"0.5.2\",\"proto\":1}", "t", "host", 's'}, {"{\"t\":\"host\",\"v\":\"0.5.2\",\"proto\":1}", "proto", "1", 'n'},
		{" { \"x\" : {\"t\":\"no\"} , \"t\" : \"join\" }", "t", "join", 's'}, {"{\"s\":\"\\\"t\\\":\\\"x\\\"\",\"t\":\"st\"}", "t", "st", 's'},
		{"{\"a\":[\"t\",{\"t\":1}],\"t\":\"ok\"}", "t", "ok", 's'}, {"[\"t\",\"host\"]", "t", "", 0}, {"{\"t\":\"open\",\"on\":true}", "on", "true", 'b'}, {"{\"on\":false,\"t\":1}", "on", "false", 'b'}, {"{\"on\":tru", "on", "", 0}, {"{\"on\":null}", "on", "", '?'}, {"{\"on\":[1]}", "on", "", '?'},
		{"{\"t\":", "t", "", 0}, {"{\"t\":\"unterminated", "t", "", 0}, {"", "t", "", 0}};
	  for (size_t i = 0; i < sizeof J / sizeof J[0]; i++) { int ty = jget(J[i].s, strlen(J[i].s), J[i].k, o, sizeof o); if (ty != J[i].ty || (ty && strcmp(o, J[i].want))) { fprintf(stderr, "FAIL: jget %zu: %s -> %d '%s'\n", i, J[i].s, ty, o); return 1; } }
	  /* a line of chat: escapes, half a pair, control characters, ends; what is not a string is refused */
	  struct { const char *s, *want; int cps; } L[] = {
		{"{\"t\":\"chat\",\"s\":\" a\\nb \\t\"}", "a b", 3}, {"{\"s\":\"\\ud83d\\ude00\\ud83d\\u00e9\\\"\\\\\\/\"}", "\xf0\x9f\x98\x80\xef\xbf\xbd\xc3\xa9\"\\/", 6}, {"{\"x\":{\"s\":\"no\"},\"y\":[\"s\",\"q\"],\"s\" : \"yes\"}", "yes", 3},
		{"{\"s\":\"\\u2028\\u0085\\u0000\"}", "", 0}, {"{\"v\":\"s\",\"s\":\"k\"}", "k", 1}, {"{\"s\":5}", NULL, 0}, {"{\"s\":\"a\\x\"}", NULL, 0}, {"{\"s\":\"a\\u12", NULL, 0}, {"{\"s\":\"a", NULL, 0}, {"{\"t\":\"s\"}", NULL, 0}, {"{\"s\"", NULL, 0}, {"[\"s\"]", NULL, 0}, {"{\"s\":\"a\nb\"}", NULL, 0}, {"", NULL, 0}};
	  for (size_t i = 0; i < sizeof L / sizeof L[0]; i++) { size_t n = strlen(L[i].s); char *b = malloc(n + 1); int c, l = jtext(L[i].s, n, "s", b, &c); if (L[i].want ? l != (int)strlen(L[i].want) || strcmp(b, L[i].want) || c != L[i].cps : l != -1) { fprintf(stderr, "FAIL: jtext %zu: %s -> %d '%s' %d\n", i, L[i].s, l, b, c); return 1; } free(b); }
	  const char *good[] = {"plain", "\xc3\xa9", "\xe2\x9c\x93", "\xf0\x9f\x9a\x80"}, *bad[] = {"\xc0\xaf", "\xe0\x80\xaf", "\xed\xa0\x80", "\xf4\x90\x80\x80", "\xc3", "\x80", "\xff"};
	  for (size_t i = 0; i < 4; i++) if (!utf8_ok((const unsigned char *)good[i], strlen(good[i]))) { fprintf(stderr, "FAIL: utf8 good %zu\n", i); return 1; }
	  for (size_t i = 0; i < 7; i++) if (utf8_ok((const unsigned char *)bad[i], strlen(bad[i]))) { fprintf(stderr, "FAIL: utf8 bad %zu\n", i); return 1; } }
	{ int e = speech_check(); if (e) { fprintf(stderr, "FAIL: speech by hand, %d\n", e); return 1; } }
	/* the hand-made packets */
	unsigned char h[80]; unsigned char hd[12] = {0, 0, 0x84, 0, 0, 1, 0, 0x30, 0, 0, 0, 0};
	memcpy(h, hd, 12); h[12] = 0xC0; h[13] = 12; dns_one(h, 24);                          /* a pointer to itself */
	memcpy(h, hd, 12); h[12] = 0xC0; h[13] = 14; h[14] = 0xC0; h[15] = 12; dns_one(h, 26);  /* two pointing at each other */
	memcpy(h, hd, 12); h[12] = 0xC0; h[13] = 0xff; dns_one(h, 14);                        /* past the end */
	memcpy(h, hd, 12); h[12] = 0xC0; dns_one(h, 13);                                      /* a pointer cut in half */
	memcpy(h, hd, 12); h[12] = 63; memset(h + 13, 'a', 10); dns_one(h, 23);               /* a label past the end */
	memcpy(h, hd, 12); h[12] = 0x7f; dns_one(h, 13); memcpy(h, hd, 12); h[12] = 0xbf; dns_one(h, 13);   /* reserved label kinds */
	memcpy(h, hd, 12); h[5] = 0xff; h[12] = 0; dns_one(h, 13);                            /* far more questions than there are */
	{ unsigned char q[12 + 2 * 30]; memcpy(q, hd, 12); for (int i = 0; i < 30; i++) { q[12 + 2 * i] = 0xC0; q[13 + 2 * i] = 12 + 2 * (i + 1); } q[70] = 0xC0; q[71] = 12; dns_one(q, sizeof q); }
	/* a TXT string longer than its record, an SRV too short, an A of the wrong length: in the real answer */
	for (size_t k = 12; k < a.n; k++) { unsigned char *c = malloc(a.n); memcpy(c, a.b, a.n); c[k] = 0xff; dns_one(c, a.n); c[k] = 0; dns_one(c, a.n); c[k] = 0xc0; dns_one(c, a.n); free(c); }
	for (size_t cut = 0; cut < a.n; cut++) dns_one(a.b, cut);
	/* mutations, for the time given */
	const char *seeds[] = {"{\"t\":\"hello\",\"proto\":1,\"game\":\"ember-reach\",\"ver\":\"0.5.2\",\"want\":\"join\",\"code\":\"ABC234\"}", "{\"t\":\"st\",\"r\":1,\"s\":{\"p\":[1,2,3],\"q\":[1,0,0,0]},\"c\":{\"th\":0.5}}", "{\"t\":\"shot\",\"s\":{\"k\":\"pulse\",\"id\":\"g1\",\"d\":6,\"p\":[0,0,0],\"v\":[1,2,3]}}",
		"{\"t\":\"hello\",\"proto\":3,\"game\":\"flashpoint\",\"ver\":\"0.36.0\",\"want\":\"host\",\"size\":16,\"mode\":\"koth\"}", "{\"t\":\"open\",\"on\":true,\"id\":12}",
		"{\"t\":\"hello\",\"proto\":3,\"game\":\"flashpoint\",\"ver\":\"0.36.0\",\"want\":\"join\",\"code\":\"ABC234\",\"layer\":\"orbit\"}"},
		*lines[] = {"{\"t\":\"chat\",\"ch\":\"room\",\"s\":\"on my way \\ud83d\\ude00 \\\"now\\\" \xc3\xa9\xe2\x9c\x93\"}", "{\"t\":\"chat\",\"ch\":\"team\",\"s\":\"a\\\\b\\n\\u0000c\",\"f\":3}", "{\"t\":\"talk\",\"id\":1,\"may\":\"hear\"}", "{\"t\":\"at\",\"at\":\"1234.5\"}",
			"{\"t\":\"v\",\"ch\":\"room\",\"n\":12,\"a\":\"AQIDBAUG/+8=\",\"e\":1}", "{\"t\":\"v\",\"ch\":\"team\",\"n\":1000000000,\"a\":\"\",\"e\":1}", "{\"t\":\"v\",\"on\":false}", NULL,
			"{\"t\":\"g\",\"to\":23,\"k\":\"st\",\"n\":1}", "{\"t\":\"g\",\"to\":0,\"k\":\"ob\"}", "{\"t\":\"g\",\"to\":\"O\",\"k\":\"gr\"}", "{\"t\":\"lead\",\"id\":23}", "{\"t\":\"air\",\"on\":true}", "{\"t\":\"kick\",\"id\":16}"};
	/* (and a piece as long as one may be) */
	char longest[800]; { int o = sprintf(longest, "{\"t\":\"v\",\"ch\":\"room\",\"n\":3,\"a\":\""); memset(longest + o, 'Q', PIECECH); sprintf(longest + o + PIECECH, "\"}"); lines[7] = longest; }
	time_t end = time(NULL) + secs;
	while (time(NULL) < end) {
		unsigned char m[2048]; size_t n = a.n; memcpy(m, a.b, n);
		int k = 1 + rand() % 8; for (int i = 0; i < k; i++) { size_t at = rand() % n; switch (rand() % 4) { case 0: m[at] = rand(); break; case 1: m[at] ^= 1 << (rand() % 8); break; case 2: m[at] = 0xC0 | (rand() & 1); break; default: n = 12 + rand() % (n - 11); } }
		dns_one(m, n);
		const char *s = seeds[rand() % 6]; size_t tl = strlen(s); unsigned char t[1024]; memcpy(t, s, tl);
		k = 1 + rand() % 6; for (int i = 0; i < k; i++) { size_t at = rand() % tl; switch (rand() % 4) { case 0: t[at] = rand(); break; case 1: t[at] = "{}[]\",:\\"[rand() % 8]; break; case 2: t[at] = 0x80 | rand(); break; default: tl = rand() % tl + 1; } }
		text_one(t, tl);
		s = lines[rand() % 14]; tl = strlen(s); memcpy(t, s, tl);
		k = rand() % 5; for (int i = 0; i < k; i++) { size_t at = rand() % tl; switch (rand() % 4) { case 0: t[at] = rand() & 0x7f; break; case 1: t[at] = "{}[]\",:\\u"[rand() % 9]; break; case 2: t[at] = "0dD8c\\fF"[rand() % 8]; break; default: if (!(rand() % 3)) tl = rand() % tl + 1; } }
		if (talk_one(t, tl)) { fprintf(stderr, "FAIL: a line of chat or speech: %.*s\n", (int)tl, (char *)t); return 1; }
	}
	printf("ok %ld\n", N);
	free(a.b);
	return 0;
}
