/* rudolf-duel: the LAN game relay for two-player games from the Rudolf OS Library (Ember Reach's duels), docs/plan-1.6.2.md
 * Part 30, and (1.6.2, the Library's protocol 2) its co-op wings of up to four. A browser page cannot take connections, so while a player hosts, this computer runs a small WebSocket relay
 * on the local network and announces it there by multicast DNS; the other player's Rudolf OS finds it and the two
 * games meet through it. The protocol is the Library's duel relay's (rudolfos-library docs/duel-protocol.md,
 * tools/duel-relay/protocol.mjs), with one room, as `relay.mjs --lan CODE` has it:
 *   a game's first message is {t:"hello",proto:1,game,ver,want:"host"|"join"|"quick",code}; hosting, the relay answers
 *   {t:"room",code}; paired, both get {t:"paired",role}, and every message beginning {"t":"g" goes to the other as it
 *   is; one leaving, the other gets {t:"left"}. Refusals: {t:"error",why,text} (bad, version (with the room's ver),
 *   room, full, busy, limit, time), then the connection is closed.
 *   Protocol 2 (co-op): the host says size (2-4); each guest who joins gets {t:"paired",role:"guest",id,size} (id 1-3,
 *   the lowest free seat) and the host {t:"joined",id}. The host's {"t":"g" messages go to every guest, or to one when
 *   they begin {"t":"g","to":N,; a guest's go to the host only, as {"t":"g","f":N, and the rest. A guest leaving: the
 *   host gets {t:"left",id} and the room stays open; the host leaving ends it for all. No quick match.
 *   Protocol 3 (1.6.4; Flashpoint's rooms, the Library's docs/plan-flashpoint-stage-d.md Part D5): as protocol 2, with a
 *   size of 2-16 (ids 1-15) and a kind of battle (mode). The host says {t:"open",on} (open to quick match or not) and
 *   {t:"side",id,side} (whose side a guest is on, "A" or "B": a message beginning {"t":"g","to":"A", goes to that side only) and
 *   {t:"kick",id} (a player removed, whose address cannot join this room again; kept in memory while the room lasts).
 *   The orbit (1.6.5; the same plan's Part D8): a second layer of up to eight Rifthelm pilots over a room of protocol 3, on seats
 *   16 to 23, who join with "layer":"orbit" while the host says {t:"air",on:true}. One of them, the lead (the longest there, or
 *   whom the host names with {t:"lead",id}), runs the orbit: see fly, tell_lead and route. {t:"room"} says "orbit":1 to a host.
 *
 *   rudolf-duel serve --port P --code CODE --v VERSION --game GAME --name NAME --addr A.B.C.D [--wait S]
 *       the relay for one game (its game kit id, "ember-reach") and version, with its room code (rudolfd chooses it):
 *       announced as NAME._emberduel._tcp.local (TXT game=, ver=, code=). Its work is done, and it stops, when the
 *       room closes (the hosting game leaves, or either player once paired), when no game hosts within --wait seconds
 *       (60), or when nobody joins in 10 minutes; and on SIGTERM (rudolfd's duel/stop).
 *   rudolf-duel find [--game GAME] [--ms 2500]
 *       the games hosted on the network: {"ok":true,"games":[{"name","url","code","ver","game"}]}
 *
 * Started by rudolfd (rudolfd-duel.inc) as the signed-in account's own Linux user, never root (it refuses to run as root),
 * with no new privileges. It takes connections only from loopback and private addresses (the local network); the
 * firewall's duel chain lets in its port from private addresses only, never on a cellular interface, while it runs.
 * Typed chat (1.6.5; the Library's Part D11), for games whose hello says "chat":1: see chat_msg. No line is kept or logged.
 * Voice (1.6.5; the same Part), for games whose hello says "voice":1: see voice_msg. No sound is kept, looked into or logged.
 * Limits (protocol.mjs's): 8 KB a message, 90 a second (180 at once), a line of chat a second (200 characters), 20 pieces of speech a second (480 bytes), 10 s to say hello, 60 s silent once paired;
 * 28 connections here (a full room and its orbit, and some to turn away). Text that is not UTF-8 is refused (a browser would drop the other's connection over it).
 * Addresses are never passed on.
 * mDNS: port 5353 shared (SO_REUSEADDR: Find printers may ask at the same time), joined on each interface that is up
 * (not loopback, point-to-point or cellular: /run/rudolf/firewall-cellular, RD_CELLULAR for tests); questions answered
 * by multicast (or to the asker when it asked from another port); the name read with every pointer and length checked
 * (fuzzed by qt/host/duel162_t.sh).
 *
 * Copyright (C) 2026 the Rudolf OS authors. SPDX-License-Identifier: GPL-2.0-or-later */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>

/* the Library relay's limits (tools/duel-relay/protocol.mjs): 8 KB a message, 90 a second with a burst of 180, 10 s to
   say hello, 10 minutes waiting for the second player, 60 s of silence once paired; at most 28 connections here (a
   room of sixteen and its orbit of eight, and room to turn away the next cleanly) */
#define MAXMSG 8192
#define MAXC 28
#define NG 15   /* guests in a room, at most (protocol 3; 1 has one, 2 up to three) */
#define NA 8    /* pilots in the orbit over a room of protocol 3, at most: seats 16 to 23, after the sixteen of the ground */
#define NS (NG + NA)   /* every seat but the host's: seat N is ROOM.g[N - 1], the ground's first */
#define ALONE 7200.0   /* (protocol 3) a host may play on with no guest, beside bots */
#define RATE 90.0
#define BURST 180.0
#define HELLO 10.0
#define WAITING 600.0
#define QUIET 60.0
/* typed chat (protocol.mjs's CHAT): characters a line, lines a second, and at once after a pause */
#define LINECH 200
#define LINERATE 1.0
#define LINEBURST 3.0
/* voice (protocol.mjs's VOICE): characters of base64 a piece (480 bytes: 60 ms of Opus is about 180), pieces a second (they are 17)
   and at once (after a hiccup in the line), speakers at once in a channel, seconds without a piece until a speaker's place is
   free; and bytes waiting to be sent above which a player is sent no speech (relay.mjs's LATE: it would come too late) */
#define PIECECH 640
#define PIECERATE 20.0
#define PIECEBURST 40.0
#define TALKERS 4
#define HOLD 0.6
#define LATE 32768
#define SVC "_emberduel._tcp.local"
static const char ALPHA[] = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }

/* ---------------------------------------------------------------- SHA-1 and base64 (the WebSocket handshake) */
typedef struct { uint32_t h[5]; uint64_t n; unsigned char b[64]; size_t k; } sha1;
#define ROL(x, c) (((x) << (c)) | ((x) >> (32 - (c))))
static void sha1_block(sha1 *s, const unsigned char *p)
{
	uint32_t w[80], a = s->h[0], b = s->h[1], c = s->h[2], d = s->h[3], e = s->h[4];
	for (int i = 0; i < 16; i++) w[i] = (uint32_t)p[4 * i] << 24 | (uint32_t)p[4 * i + 1] << 16 | (uint32_t)p[4 * i + 2] << 8 | p[4 * i + 3];
	for (int i = 16; i < 80; i++) w[i] = ROL(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
	for (int i = 0; i < 80; i++) {
		uint32_t f, k;
		if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; } else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
		else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; } else { f = b ^ c ^ d; k = 0xCA62C1D6; }
		uint32_t t = ROL(a, 5) + f + e + k + w[i]; e = d; d = c; c = ROL(b, 30); b = a; a = t;
	}
	s->h[0] += a; s->h[1] += b; s->h[2] += c; s->h[3] += d; s->h[4] += e;
}
static void sha1_add(sha1 *s, const void *v, size_t n) { const unsigned char *p = v; s->n += n; while (n--) { s->b[s->k++] = *p++; if (s->k == 64) { sha1_block(s, s->b); s->k = 0; } } }
static void sha1_of(const void *v, size_t n, unsigned char out[20])
{
	sha1 s = {{0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0}, 0, {0}, 0}; uint64_t bits = (uint64_t)n * 8;
	sha1_add(&s, v, n); unsigned char one = 0x80, z = 0; sha1_add(&s, &one, 1); while (s.k != 56) sha1_add(&s, &z, 1);
	unsigned char L[8]; for (int i = 0; i < 8; i++) L[i] = bits >> (56 - 8 * i); sha1_add(&s, L, 8);
	for (int i = 0; i < 5; i++) { out[4 * i] = s.h[i] >> 24; out[4 * i + 1] = s.h[i] >> 16; out[4 * i + 2] = s.h[i] >> 8; out[4 * i + 3] = s.h[i]; }
}
static void b64(const unsigned char *in, size_t n, char *out)
{
	static const char T[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; size_t o = 0;
	for (size_t i = 0; i < n; i += 3) {
		uint32_t v = in[i] << 16 | (i + 1 < n ? in[i + 1] << 8 : 0) | (i + 2 < n ? in[i + 2] : 0);
		out[o++] = T[v >> 18 & 63]; out[o++] = T[v >> 12 & 63]; out[o++] = i + 1 < n ? T[v >> 6 & 63] : '='; out[o++] = i + 2 < n ? T[v & 63] : '=';
	}
	out[o] = 0;
}

/* ---------------------------------------------------------------- the few JSON fields the relay reads */
/* a top-level field of a JSON object: 's' a string (unescaped into out, \u escapes as '?'), 'n' a number (as text), 'b' true or
   false, '?' there, but none of these (null, a list, an object), 0 none or not an object. Nested values are skipped, strings with their escapes */
static int jget(const char *s, size_t n, const char *key, char *out, size_t on)
{
	size_t i = 0; int depth = 0, want = 0; out[0] = 0;
	while (i < n && isspace((unsigned char)s[i])) i++;
	if (i >= n || s[i] != '{') return 0;
	int expect_key = 0;
	for (; i < n; i++) {
		char c = s[i];
		if (c == '"') {
			size_t o = 0; char tmp[256]; int tl = 0; ++i;
			for (; i < n && s[i] != '"'; i++) {
				char ch = s[i];
				if (ch == '\\') { if (++i >= n) return 0; ch = s[i]; if (ch == 'u') { if (i + 4 >= n) return 0; i += 4; ch = '?'; } else if (ch == 'n') ch = '\n'; else if (ch == 't') ch = '\t'; else if (ch == 'r') ch = '\r'; else if (ch == 'b' || ch == 'f') ch = ' '; }
				if (tl < (int)sizeof tmp - 1) tmp[tl++] = ch;
				if (want && o < on - 1) out[o++] = ch;
			}
			if (i >= n) return 0;
			tmp[tl] = 0;
			if (want) { out[o] = 0; return 's'; }
			if (depth == 1 && expect_key) {
				size_t j = i + 1; while (j < n && isspace((unsigned char)s[j])) j++;
				if (j < n && s[j] == ':') { expect_key = 0; if (!strcmp(tmp, key)) { want = 1; i = j; while (i + 1 < n && isspace((unsigned char)s[i + 1])) i++;
					if (i + 1 < n && s[i + 1] != '"') { size_t a = i + 1, b = a; while (b < n && (isdigit((unsigned char)s[b]) || strchr("+-.eE", s[b]))) b++;
						if (b == a) { size_t l = n - a >= 4 && !memcmp(s + a, "true", 4) ? 4 : n - a >= 5 && !memcmp(s + a, "false", 5) ? 5 : 0; if (!l) return s[a] == '{' || s[a] == '[' || (n - a >= 4 && !memcmp(s + a, "null", 4)) ? '?' : 0; snprintf(out, on, "%.*s", (int)l, s + a); return 'b'; }
						snprintf(out, on, "%.*s", (int)(b - a), s + a); return 'n'; } } }
			}
			continue;
		}
		if (c == '{' || c == '[') { depth++; if (depth == 1) expect_key = 1; }
		else if (c == '}' || c == ']') { if (--depth < 0) return 0; }
		else if (c == ',' && depth == 1) expect_key = 1;
	}
	return 0;
}
/* the text is UTF-8 (well formed: no overlong forms, no surrogates, nothing past U+10FFFF) */
static int utf8_ok(const unsigned char *s, size_t n)
{
	for (size_t i = 0; i < n;) {
		unsigned c = s[i], cp; int k;
		if (c < 0x80) { i++; continue; }
		if (c >= 0xC2 && c <= 0xDF) { k = 1; cp = c & 0x1F; } else if (c >= 0xE0 && c <= 0xEF) { k = 2; cp = c & 0x0F; } else if (c >= 0xF0 && c <= 0xF4) { k = 3; cp = c & 0x07; } else return 0;
		if (i + (size_t)k >= n) return 0;
		for (int j = 1; j <= k; j++) { if ((s[i + j] & 0xC0) != 0x80) return 0; cp = cp << 6 | (s[i + j] & 0x3F); }
		if ((k == 2 && cp < 0x800) || (k == 3 && (cp < 0x10000 || cp > 0x10FFFF)) || (cp >= 0xD800 && cp <= 0xDFFF)) return 0;
		i += k + 1;
	}
	return 1;
}

/* a top-level string of a JSON object, whole, as UTF-8: a line of chat. Its escapes are read (half a surrogate pair is U+FFFD),
   control characters and line ends become spaces, spaces at its ends go: protocol.mjs's chatText. *cps: its characters. out must
   hold n + 1 bytes (no escape grows: \\uXXXX is six bytes, three at most here). Its length, or -1: no such string, or not one */
static int hex4(const char *s) { int v = 0; for (int i = 0; i < 4; i++) { int c = (unsigned char)s[i]; if (!isxdigit(c)) return -1; v = v << 4 | (isdigit(c) ? c - '0' : tolower(c) - 'a' + 10); } return v; }
static int jtext(const char *s, size_t n, const char *key, char *out, int *cps)
{
	size_t i = 0, kl = strlen(key), o = 0; int depth = 0, expect_key = 0; *cps = 0; out[0] = 0;
	while (i < n && isspace((unsigned char)s[i])) i++;
	if (i >= n || s[i] != '{') return -1;
	for (;; i++) {
		if (i >= n) return -1;
		char c = s[i];
		if (c == '{' || c == '[') { depth++; if (depth == 1) expect_key = 1; }
		else if (c == '}' || c == ']') { if (--depth <= 0) return -1; }
		else if (c == ',' && depth == 1) expect_key = 1;
		if (c != '"') continue;
		size_t a = ++i; while (i < n && s[i] != '"') i += s[i] == '\\' ? 2 : 1;
		if (i >= n) return -1;
		if (depth != 1 || !expect_key) continue;
		size_t j = i + 1; while (j < n && isspace((unsigned char)s[j])) j++;
		if (j >= n || s[j] != ':') return -1;
		expect_key = 0; i = j; if (j - a < kl + 1 || memcmp(s + a, key, kl) || s[a + kl] != '"') continue;
		for (i = j + 1; i < n && isspace((unsigned char)s[i]); i++) {}
		if (i >= n || s[i] != '"') return -1;
		break;
	}
	int lead = 1, count = 0; size_t end = 0; int endc = 0;
	for (i++; ; ) {
		if (i >= n) return -1;
		unsigned char c = s[i]; unsigned cp;
		if (c == '"') break;
		if (c < 0x20) return -1;   /* (JSON has none unescaped) */
		if (c == '\\') {
			if (i + 1 >= n) return -1;
			char e = s[i + 1]; i += 2;
			if (e == '"' || e == '\\' || e == '/') cp = (unsigned char)e; else if (e == 'n' || e == 't' || e == 'r' || e == 'b' || e == 'f') cp = ' ';
			else if (e == 'u') {
				int v = i + 4 <= n ? hex4(s + i) : -1; if (v < 0) return -1;
				i += 4; cp = v;
				if (v >= 0xD800 && v < 0xE000) { int w = v < 0xDC00 && i + 6 <= n && s[i] == '\\' && s[i + 1] == 'u' ? hex4(s + i + 2) : -1;
					if (w >= 0xDC00 && w < 0xE000) { cp = 0x10000 + ((v - 0xD800) << 10) + (w - 0xDC00); i += 6; } else cp = 0xFFFD; }
			} else return -1;
		} else if (c < 0x80) { cp = c; i++; }
		else { int k = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : 1; if (i + k >= n) return -1; cp = c & (0x3F >> k); for (int j = 1; j <= k; j++) cp = cp << 6 | (s[i + j] & 0x3F); i += k + 1; }   /* (the whole text was checked: utf8_ok) */
		if (cp < 0x20 || (cp >= 0x7F && cp < 0xA0) || cp == 0x2028 || cp == 0x2029) cp = ' ';
		if (cp == ' ' && lead) continue;
		lead = 0; count++;
		if (cp < 0x80) out[o++] = cp; else if (cp < 0x800) { out[o++] = 0xC0 | cp >> 6; out[o++] = 0x80 | (cp & 63); }
		else if (cp < 0x10000) { out[o++] = 0xE0 | cp >> 12; out[o++] = 0x80 | (cp >> 6 & 63); out[o++] = 0x80 | (cp & 63); }
		else { out[o++] = 0xF0 | cp >> 18; out[o++] = 0x80 | (cp >> 12 & 63); out[o++] = 0x80 | (cp >> 6 & 63); out[o++] = 0x80 | (cp & 63); }
		if (cp != ' ') { end = o; endc = count; }
	}
	out[end] = 0; *cps = endc; return (int)end;
}

/* ---------------------------------------------------------------- addresses */
static int private4(uint32_t a)   /* host order */
{
	return (a >> 24) == 127 || (a >> 24) == 10 || (a >> 20) == (172 << 4 | 1) || (a >> 16) == (192 << 8 | 168) || (a >> 16) == (169 << 8 | 254);
}
static int is_cellular(const char *ifn)
{
	const char *p = getenv("RD_CELLULAR"); FILE *f = fopen(p ? p : "/run/rudolf/firewall-cellular", "r"); char l[64]; int r = 0;
	if (!f) return 0;
	while (!r && fgets(l, sizeof l, f)) { l[strcspn(l, "\r\n")] = 0; if (!strcmp(l, ifn)) r = 1; }
	fclose(f); return r;
}

/* ---------------------------------------------------------------- multicast DNS */
typedef struct { unsigned char *b; size_t n, cap; } buf;
static void put(buf *x, const void *v, size_t n) { if (x->n + n > x->cap) { x->cap = (x->n + n) * 2 + 64; x->b = realloc(x->b, x->cap); if (!x->b) exit(1); } memcpy(x->b + x->n, v, n); x->n += n; }
static void put8(buf *x, int v) { unsigned char c = v; put(x, &c, 1); }
static void put16(buf *x, int v) { put8(x, v >> 8); put8(x, v); }
static void put32(buf *x, uint32_t v) { put16(x, v >> 16); put16(x, v & 0xFFFF); }
/* a name: the instance's first label may hold anything but is given whole (first), the rest split at dots */
static void pname(buf *x, const char *first, const char *rest)
{
	if (first) { size_t l = strlen(first); if (l > 63) l = 63; put8(x, l); put(x, first, l); }
	for (const char *p = rest; *p;) { const char *d = strchr(p, '.'); size_t l = d ? (size_t)(d - p) : strlen(p); put8(x, l); put(x, p, l); p += l; if (*p == '.') p++; }
	put8(x, 0);
}
/* a name read from a message: labels joined by dots (a dot inside a label kept as \x1f), every pointer and length
   checked, at most 20 jumps; -1 when it runs past the end or loops */
static int rdname(const unsigned char *m, size_t n, size_t *i, char *out, size_t on)
{
	size_t o = 0, at = *i; int jumped = 0, hops = 0; out[0] = 0;
	for (;;) {
		if (at >= n) return -1;
		int l = m[at];
		if (l == 0) { at++; break; }
		if ((l & 0xC0) == 0xC0) { if (at + 1 >= n || ++hops > 20) return -1; size_t to = (size_t)(l & 0x3F) << 8 | m[at + 1]; if (!jumped) *i = at + 2; jumped = 1; at = to; continue; }
		if (l & 0xC0) return -1;
		at++; if (at + l > n) return -1;
		if (o && o < on - 1) out[o++] = '.';
		for (int k = 0; k < l && o < on - 1; k++) out[o++] = m[at + k] == '.' ? '\x1f' : m[at + k];
		out[o] = 0; at += l;
	}
	if (!jumped) *i = at;
	return 0;
}
/* the service this relay announces */
static struct { char name[64], code[8], v[24], game[48], host[64], inst[160]; struct in_addr addr; int port; } ME;
static int MIF[16], NMIF;
static int mif_has(int ix) { for (int i = 0; i < NMIF; i++) if (MIF[i] == ix) return 1; return 0; }
static void mdns_join(int fd, int drop)
{
	struct ifaddrs *ifs = NULL;
	if (drop) { for (int i = 0; i < NMIF; i++) { struct ip_mreqn mr = {0}; inet_pton(AF_INET, "224.0.0.251", &mr.imr_multiaddr); mr.imr_ifindex = MIF[i]; setsockopt(fd, IPPROTO_IP, IP_DROP_MEMBERSHIP, &mr, sizeof mr); } NMIF = 0; return; }
	if (getifaddrs(&ifs)) return;
	for (struct ifaddrs *a = ifs; a; a = a->ifa_next) {
		if (!a->ifa_addr || a->ifa_addr->sa_family != AF_INET) continue;
		unsigned fl = a->ifa_flags; if (!(fl & IFF_UP) || !(fl & IFF_MULTICAST) || (fl & (IFF_LOOPBACK | IFF_POINTOPOINT))) continue;
		int ix = if_nametoindex(a->ifa_name); if (!ix || mif_has(ix) || NMIF >= 16 || is_cellular(a->ifa_name)) continue;
		struct ip_mreqn mr = {0}; inet_pton(AF_INET, "224.0.0.251", &mr.imr_multiaddr); mr.imr_ifindex = ix;
		if (!setsockopt(fd, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mr, sizeof mr)) MIF[NMIF++] = ix;
	}
	freeifaddrs(ifs);
}
static int mdns_socket(void)
{
	int fd = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0); if (fd < 0) return -1;
	int one = 1, zero = 0; setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
	setsockopt(fd, IPPROTO_IP, IP_MULTICAST_ALL, &zero, sizeof zero); setsockopt(fd, IPPROTO_IP, IP_PKTINFO, &one, sizeof one);
	unsigned char lp = 0, ttl = 255; setsockopt(fd, IPPROTO_IP, IP_MULTICAST_LOOP, &lp, 1); setsockopt(fd, IPPROTO_IP, IP_MULTICAST_TTL, &ttl, 1);
	struct sockaddr_in me = {0}; me.sin_family = AF_INET; me.sin_port = htons(5353); me.sin_addr.s_addr = htonl(INADDR_ANY);
	if (bind(fd, (struct sockaddr *)&me, sizeof me)) { close(fd); return -1; }
	mdns_join(fd, 0);
	return fd;
}
/* the answer: PTR (the service to this instance), SRV (its port and host), TXT (game, version, code), A (the address);
   ttl 0 says goodbye. id and the question for a one-shot asker (another port than 5353) */
static void mdns_answer(buf *x, int ttl, int id, const unsigned char *q, size_t ql)
{
	put16(x, id); put16(x, 0x8400); put16(x, q ? 1 : 0); put16(x, 4); put16(x, 0); put16(x, 0);
	if (q) put(x, q, ql);
	pname(x, NULL, SVC); put16(x, 12); put16(x, 1); put32(x, ttl);
	buf d = {0}; pname(&d, ME.name, SVC); put16(x, d.n); put(x, d.b, d.n); free(d.b);
	pname(x, ME.name, SVC); put16(x, 33); put16(x, 0x8001); put32(x, ttl);
	d = (buf){0}; put16(&d, 0); put16(&d, 0); put16(&d, ME.port); pname(&d, NULL, ME.host); put16(x, d.n); put(x, d.b, d.n); free(d.b);
	pname(x, ME.name, SVC); put16(x, 16); put16(x, 0x8001); put32(x, ttl);
	d = (buf){0}; char kv[96];
	snprintf(kv, sizeof kv, "game=%s", ME.game); put8(&d, strlen(kv)); put(&d, kv, strlen(kv));
	snprintf(kv, sizeof kv, "ver=%s", ME.v); put8(&d, strlen(kv)); put(&d, kv, strlen(kv));
	snprintf(kv, sizeof kv, "code=%s", ME.code); put8(&d, strlen(kv)); put(&d, kv, strlen(kv));
	put16(x, d.n); put(x, d.b, d.n); free(d.b);
	pname(x, NULL, ME.host); put16(x, 1); put16(x, 0x8001); put32(x, ttl); put16(x, 4); put(x, &ME.addr, 4);
}
static void mdns_send_all(int fd, int ttl)
{
	buf x = {0}; mdns_answer(&x, ttl, 0, NULL, 0);
	struct sockaddr_in to = {0}; to.sin_family = AF_INET; to.sin_port = htons(5353); inet_pton(AF_INET, "224.0.0.251", &to.sin_addr);
	for (int i = 0; i < NMIF; i++) { struct ip_mreqn mr = {0}; mr.imr_ifindex = MIF[i]; setsockopt(fd, IPPROTO_IP, IP_MULTICAST_IF, &mr, sizeof mr); if (sendto(fd, x.b, x.n, 0, (struct sockaddr *)&to, sizeof to) < 0) {} }
	free(x.b);
}
/* a question for this service, this instance or its host: answered */
static int mdns_wants(const unsigned char *m, size_t n, size_t *qend)
{
	if (n < 12 || (m[2] & 0x80)) return 0;   /* (questions only) */
	int qd = m[4] << 8 | m[5], hit = 0; size_t i = 12; char nm[300];
	if (qd > 16) return 0;
	for (int k = 0; k < qd; k++) {
		if (rdname(m, n, &i, nm, sizeof nm) || i + 4 > n) return 0;
		int ty = m[i] << 8 | m[i + 1]; i += 4;
		if (!strcasecmp(nm, SVC) && (ty == 12 || ty == 255)) hit = 1;
		else if (!strcasecmp(nm, ME.inst) && (ty == 33 || ty == 16 || ty == 255)) hit = 1;
		else if (!strcasecmp(nm, ME.host) && (ty == 1 || ty == 255)) hit = 1;
	}
	*qend = i;
	return hit;
}
static void mdns_reply(int fd)
{
	for (int k = 0; k < 16; k++) {
		unsigned char m[9000]; struct sockaddr_in from = {0}; char cb[256];
		struct iovec io = {m, sizeof m}; struct msghdr mh = {&from, sizeof from, &io, 1, cb, sizeof cb, 0};
		ssize_t n = recvmsg(fd, &mh, 0); if (n < 0) return;
		int ix = 0; for (struct cmsghdr *c = CMSG_FIRSTHDR(&mh); c; c = CMSG_NXTHDR(&mh, c)) if (c->cmsg_level == IPPROTO_IP && c->cmsg_type == IP_PKTINFO) ix = ((struct in_pktinfo *)CMSG_DATA(c))->ipi_ifindex;
		if (!mif_has(ix) || !private4(ntohl(from.sin_addr.s_addr))) continue;
		size_t qe = 0; if (!mdns_wants(m, n, &qe)) continue;
		if (ntohs(from.sin_port) != 5353) {   /* a one-shot asker: answered to it, with its question (RFC 6762 6.7) */
			buf x = {0}; mdns_answer(&x, 10, m[0] << 8 | m[1], m + 12, qe - 12);
			if (sendto(fd, x.b, x.n, 0, (struct sockaddr *)&from, sizeof from) < 0) {} free(x.b);
		} else { struct ip_mreqn mr = {0}; mr.imr_ifindex = ix; setsockopt(fd, IPPROTO_IP, IP_MULTICAST_IF, &mr, sizeof mr);
			buf x = {0}; mdns_answer(&x, 120, 0, NULL, 0); struct sockaddr_in to = {0}; to.sin_family = AF_INET; to.sin_port = htons(5353); inet_pton(AF_INET, "224.0.0.251", &to.sin_addr);
			if (sendto(fd, x.b, x.n, 0, (struct sockaddr *)&to, sizeof to) < 0) {} free(x.b); }
	}
}

/* ---------------------------------------------------------------- finding games (rudolf-duel find) */
typedef struct { char inst[300], host[300], v[24], code[8], game[48]; int port, srv, txt, seen; } found_t;
static found_t FOUND[32]; static int NF;
typedef struct { char name[300]; char ip[20]; } arec_t; static arec_t AR[32]; static int NAR;
static found_t *found_get(const char *inst)
{
	for (int i = 0; i < NF; i++) if (!strcasecmp(FOUND[i].inst, inst)) return &FOUND[i];
	if (NF >= 32) return NULL;
	found_t *f = &FOUND[NF++]; memset(f, 0, sizeof *f); snprintf(f->inst, sizeof f->inst, "%s", inst); return f;
}
static int endswith_svc(const char *nm) { size_t a = strlen(nm), b = strlen("." SVC); return a > b && !strcasecmp(nm + a - b, "." SVC); }
static int word_ok(const char *s, size_t max, const char *more) { size_t n = strlen(s); if (!n || n > max) return 0; for (; *s; s++) if (!isalnum((unsigned char)*s) && !strchr(more, *s)) return 0; return 1; }
static int code_ok(const char *c) { if (strlen(c) != 6) return 0; for (; *c; c++) if (!strchr(ALPHA, *c)) return 0; return 1; }
/* a response: its records read (PTR, SRV, TXT and A of this service only), bounded */
void duel_parse(const unsigned char *m, size_t n)
{
	if (n < 12 || !(m[2] & 0x80)) return;
	int qd = m[4] << 8 | m[5], rr = (m[6] << 8 | m[7]) + (m[8] << 8 | m[9]) + (m[10] << 8 | m[11]); size_t i = 12; char nm[300], t[300];
	if (qd > 16 || rr > 64) return;
	for (int k = 0; k < qd; k++) { if (rdname(m, n, &i, nm, sizeof nm) || i + 4 > n) return; i += 4; }
	for (int k = 0; k < rr; k++) {
		if (rdname(m, n, &i, nm, sizeof nm) || i + 10 > n) return;
		int type = m[i] << 8 | m[i + 1]; size_t len = (size_t)m[i + 8] << 8 | m[i + 9]; i += 10; if (i + len > n) return; size_t d = i;
		if (type == 12 && !strcasecmp(nm, SVC)) { size_t j = d; if (!rdname(m, n, &j, t, sizeof t) && endswith_svc(t)) { found_t *f = found_get(t); if (f) f->seen = 1; } }
		else if (type == 33 && len > 6 && endswith_svc(nm)) { found_t *f = found_get(nm); size_t j = d + 6; if (f && !rdname(m, n, &j, t, sizeof t)) { f->port = m[d + 4] << 8 | m[d + 5]; snprintf(f->host, sizeof f->host, "%s", t); f->srv = 1; } }
		else if (type == 16 && endswith_svc(nm)) {
			found_t *f = found_get(nm); if (f) { f->txt = 1; size_t j = d;
				while (j < d + len) { int l = m[j++]; if (j + l > d + len) break; char kv[300]; snprintf(kv, sizeof kv, "%.*s", l, (const char *)m + j); j += l;
					char *eq = strchr(kv, '='); if (!eq) continue; *eq++ = 0;
					if (!strcasecmp(kv, "ver")) snprintf(f->v, sizeof f->v, "%s", eq); else if (!strcasecmp(kv, "code")) snprintf(f->code, sizeof f->code, "%s", eq); else if (!strcasecmp(kv, "game")) snprintf(f->game, sizeof f->game, "%s", eq); } }
		}
		else if (type == 1 && len == 4 && NAR < 32) { snprintf(AR[NAR].name, sizeof AR[NAR].name, "%s", nm); inet_ntop(AF_INET, m + d, AR[NAR].ip, sizeof AR[NAR].ip); NAR++; }
		i += len;
	}
}
static void jstr(const char *s) { putchar('"'); for (; *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') printf("\\%c", c); else if (c < 0x20) printf("\\u%04x", c); else putchar(c); } putchar('"'); }
#ifndef RD_NO_MAIN
static int cmd_find(const char *game, int ms)
{
	int fd = mdns_socket(); if (fd < 0) { printf("{\"ok\":false,\"error\":\"This computer can't look on the network (multicast DNS).\"}\n"); return 1; }
	struct sockaddr_in to = {0}; to.sin_family = AF_INET; to.sin_port = htons(5353); inet_pton(AF_INET, "224.0.0.251", &to.sin_addr);
	buf q = {0}; put16(&q, 0); put16(&q, 0); put16(&q, 1); put16(&q, 0); put16(&q, 0); put16(&q, 0); pname(&q, NULL, SVC); put16(&q, 12); put16(&q, 1);
	double t0 = now(), next = t0;
	while (now() - t0 < ms / 1000.0) {
		if (now() >= next) { for (int i = 0; i < NMIF; i++) { struct ip_mreqn mr = {0}; mr.imr_ifindex = MIF[i]; setsockopt(fd, IPPROTO_IP, IP_MULTICAST_IF, &mr, sizeof mr); if (sendto(fd, q.b, q.n, 0, (struct sockaddr *)&to, sizeof to) < 0) {} } next += 0.9; }
		struct pollfd p = {fd, POLLIN, 0}; int left = (int)((next - now()) * 1000); if (left < 10) left = 10; if (poll(&p, 1, left) <= 0) continue;
		for (int k = 0; k < 32; k++) {
			unsigned char m[9000]; struct sockaddr_in from = {0}; char cb[256];
			struct iovec io = {m, sizeof m}; struct msghdr mh = {&from, sizeof from, &io, 1, cb, sizeof cb, 0};
			ssize_t n = recvmsg(fd, &mh, 0); if (n < 0) break;
			int ix = 0; for (struct cmsghdr *c = CMSG_FIRSTHDR(&mh); c; c = CMSG_NXTHDR(&mh, c)) if (c->cmsg_level == IPPROTO_IP && c->cmsg_type == IP_PKTINFO) ix = ((struct in_pktinfo *)CMSG_DATA(c))->ipi_ifindex;
			if (ntohs(from.sin_port) != 5353 || !mif_has(ix) || !private4(ntohl(from.sin_addr.s_addr))) continue;
			duel_parse(m, n);
		}
	}
	free(q.b); mdns_join(fd, 1); close(fd);
	printf("{\"ok\":true,\"games\":["); int first = 1;
	for (int i = 0; i < NF; i++) {
		found_t *f = &FOUND[i]; if (!f->srv || !f->txt || !f->port || !code_ok(f->code) || !word_ok(f->v, 20, ".+-") || (game && *game && strcmp(f->game, game))) continue;
		const char *ip = NULL; for (int j = 0; j < NAR; j++) if (!strcasecmp(AR[j].name, f->host)) ip = AR[j].ip;
		struct in_addr ia; if (!ip || inet_pton(AF_INET, ip, &ia) != 1 || !private4(ntohl(ia.s_addr))) continue;
		char name[80]; size_t L = strlen(f->inst) - strlen("." SVC); snprintf(name, sizeof name, "%.*s", (int)(L < 60 ? L : 60), f->inst);
		for (char *c = name; *c; c++) if (*c == '\x1f') *c = '.'; else if ((unsigned char)*c < 0x20) *c = ' ';
		char url[64]; snprintf(url, sizeof url, "ws://%s:%d/", ip, f->port);
		printf("%s{\"name\":", first ? "" : ","); first = 0; jstr(name); printf(",\"url\":"); jstr(url); printf(",\"code\":"); jstr(f->code); printf(",\"ver\":"); jstr(f->v); printf(",\"game\":"); jstr(f->game); printf("}");
	}
	printf("]}\n");
	return 0;
}
#endif

/* ---------------------------------------------------------------- the relay (protocol.mjs's Lobby, one room) */
typedef struct cl {
	int fd, ws, gone, said, id; char side; uint32_t ip; double tokens, filled, at, heard;
	long nth;   /* a pilot: the first to come to the orbit is 1, the next 2 */
	int chat, may; double lines, wrote; char place[25];   /* chat: the game asked for it; may (a guest): 0 not let in yet, 1 hears, 2 writes too */
	int voice, hearing; double pieces, spoke, piece, told[8]; char talks[28];   /* voice: asked for; hearing: turned on; talks: the channel spoken in now (piece: when last), or "" */
	unsigned char in[MAXMSG + 4096 + 16]; size_t inl;
	unsigned char *frag; size_t fragl;
	unsigned char *out; size_t outl;
} cl;
static cl *C[MAXC];
/* the one room: its host, its guests (protocol 1: one, g[0]; 2: up to three, 3: up to fifteen, by seat, then the orbit's pilots, whether
   any are let in (airs), whose game runs the orbit (lead) and how many have come to it), whether it is a quick-match
   room, its protocol and size, its version, when it was made and when it was last left empty */
static struct { int on, quick, proto, size, open, nbar, airs; long came; cl *host, *lead, *g[NS]; char ver[24], mode[16]; double made, emptied; uint32_t bar[64]; } ROOM;
static int count(int a, int b) { int n = 0; for (int i = a; i < b; i++) if (ROOM.g[i]) n++; return n; }
static int guests(void) { return count(0, NG); }      /* (the ground's) */
static int peopled(void) { return count(0, NS) > 0; }   /* anybody but the host, below or above */
static int is_up(cl *c) { return ROOM.proto == 3 && c->id > NG; }   /* (a guest) a pilot of the orbit */
static int is_guest(cl *c) { for (int i = 0; i < NS; i++) if (c && ROOM.g[i] == c) return 1; return 0; }
static volatile sig_atomic_t STOP;
static void on_term(int s) { (void)s; STOP = 1; }
static void cl_write(cl *c, const void *v, size_t n)
{
	if (c->gone) return;
	if (!c->outl) { ssize_t w = send(c->fd, v, n, MSG_NOSIGNAL); if (w == (ssize_t)n) return; if (w < 0) { if (errno != EAGAIN && errno != EWOULDBLOCK) { c->gone = 1; return; } w = 0; } v = (const char *)v + w; n -= w; }
	if (c->outl + n > 256 * 1024) { c->gone = 1; return; }
	c->out = realloc(c->out, c->outl + n); if (!c->out) { c->gone = 1; return; } memcpy(c->out + c->outl, v, n); c->outl += n;
}
static void ws_frame(cl *c, int op, const void *d, size_t n)
{
	unsigned char h[4]; size_t hl;
	if (n < 126) { h[0] = 0x80 | op; h[1] = n; hl = 2; } else { h[0] = 0x80 | op; h[1] = 126; h[2] = n >> 8; h[3] = n; hl = 4; }
	cl_write(c, h, hl); cl_write(c, d, n);
}
static void ws_text(cl *c, const char *t) { ws_frame(c, 1, t, strlen(t)); }
static void ws_close(cl *c, int code) { unsigned char b[2] = {code >> 8, code & 255}; if (c->ws) ws_frame(c, 8, b, 2); c->gone = 1; }
/* who runs the orbit, and who is in it, the longest there first: said to all of it and to the room's host whenever either changes */
static void tell_lead(void)
{
	char m[96]; int h = ROOM.lead ? snprintf(m, sizeof m, "{\"t\":\"lead\",\"id\":%d,\"ids\":[", ROOM.lead->id) : snprintf(m, sizeof m, "{\"t\":\"lead\",\"id\":null,\"ids\":["); long last = 0;
	for (int k = 0; k < NA; k++) {
		cl *n = NULL; for (int i = NG; i < NS; i++) if (ROOM.g[i] && ROOM.g[i]->nth > last && (!n || ROOM.g[i]->nth < n->nth)) n = ROOM.g[i];
		if (!n) break;
		last = n->nth; h += snprintf(m + h, sizeof m - (size_t)h, "%s%d", k ? "," : "", n->id);
	}
	snprintf(m + h, sizeof m - (size_t)h, "]}");
	if (ROOM.host && !ROOM.host->gone) ws_text(ROOM.host, m);
	for (int i = NG; i < NS; i++) if (ROOM.g[i] && !ROOM.g[i]->gone) ws_text(ROOM.g[i], m);
}
/* a player gone: the room goes with it, and the others are told and let go (the relay's work is then done); in a wing
   (protocols 2 and 3), a guest gone frees their seat, the host told which, and the room stays open */
static void leave(cl *c)
{
	if (!ROOM.on || (c != ROOM.host && !is_guest(c))) return;
	if (ROOM.proto >= 2 && c != ROOM.host) {
		ROOM.g[c->id - 1] = NULL; if (!peopled()) ROOM.emptied = now();
		if (ROOM.host && !ROOM.host->gone) { char m[40]; snprintf(m, sizeof m, "{\"t\":\"left\",\"id\":%d}", c->id); ws_text(ROOM.host, m); }
		if (is_up(c)) {   /* (the orbit goes on under the longest there of those left) */
			if (ROOM.lead == c) { ROOM.lead = NULL; for (int i = NG; i < NS; i++) if (ROOM.g[i] && !ROOM.g[i]->gone && (!ROOM.lead || ROOM.g[i]->nth < ROOM.lead->nth)) ROOM.lead = ROOM.g[i]; }
			tell_lead();
		}
		return;
	}
	cl *os[NS + 1] = {0}; int k = 0;
	if (c == ROOM.host) for (int i = 0; i < NS; i++) os[k++] = ROOM.g[i]; else os[k++] = ROOM.host;
	ROOM.on = 0; ROOM.host = ROOM.lead = NULL; for (int i = 0; i < NS; i++) ROOM.g[i] = NULL;
	for (int i = 0; i < k; i++) if (os[i] && !os[i]->gone) { ws_text(os[i], "{\"t\":\"left\"}"); ws_close(os[i], 1000); }
	STOP = 2;
}
static const struct { const char *why, *text; } TEXT[] = {
	{"bad", "That is not a duel the relay knows."}, {"version", "The other player runs another version of the game."}, {"room", "There is no duel with that code."},
	{"full", "That game is full."}, {"air", "That battle takes no pilots now."}, {"busy", "The relay is busy."}, {"limit", "Too much, too fast."}, {"time", "Nothing heard in time."}, {"removed", "The host removed you from this room."}};
static void drop(cl *c, const char *why, const char *ver)
{
	if (c->gone) return;
	const char *t = ""; for (size_t i = 0; i < sizeof TEXT / sizeof TEXT[0]; i++) if (!strcmp(TEXT[i].why, why)) t = TEXT[i].text;
	char m[300]; if (ver) snprintf(m, sizeof m, "{\"t\":\"error\",\"why\":\"%s\",\"text\":\"%s\",\"ver\":\"%s\"}", why, t, ver); else snprintf(m, sizeof m, "{\"t\":\"error\",\"why\":\"%s\",\"text\":\"%s\"}", why, t);
	if (c->ws) ws_text(c, m);
	ws_close(c, !strcmp(why, "limit") ? 1008 : 1000);
	leave(c);
}
/* (said only to a game that asked for chat or voice: what others are told is as it was) */
#define CHATS(c) ((c)->chat ? (c)->voice ? ",\"chat\":1,\"voice\":1" : ",\"chat\":1" : (c)->voice ? ",\"voice\":1" : "")
static void host_room(cl *c, const char *ver, int quick, int proto, int size, const char *mode)
{
	if (ROOM.on) { drop(c, "busy", NULL); return; }
	ROOM.on = 1; ROOM.quick = quick; ROOM.proto = proto; ROOM.size = size; ROOM.open = quick; ROOM.nbar = 0; snprintf(ROOM.mode, sizeof ROOM.mode, "%s", mode); ROOM.host = c; ROOM.lead = NULL; ROOM.airs = 0; ROOM.came = 0; for (int i = 0; i < NS; i++) ROOM.g[i] = NULL; ROOM.made = now(); ROOM.emptied = 0; snprintf(ROOM.ver, sizeof ROOM.ver, "%s", ver);
	if (proto == 3) { char m[112]; snprintf(m, sizeof m, "{\"t\":\"room\",\"code\":\"%s\",\"open\":%s,\"size\":%d,\"orbit\":1%s}", ME.code, quick ? "true" : "false", size, CHATS(c)); ws_text(c, m); }
	else if (quick) { char m[64]; snprintf(m, sizeof m, "{\"t\":\"wait\"%s}", CHATS(c)); ws_text(c, m); }
	else { char m[64]; snprintf(m, sizeof m, "{\"t\":\"room\",\"code\":\"%s\"%s}", ME.code, CHATS(c)); ws_text(c, m); }
}
static void pair(cl *c)
{
	if (ROOM.proto == 1) { ROOM.g[0] = c; c->id = 1; char p[64];
		snprintf(p, sizeof p, "{\"t\":\"paired\",\"role\":\"host\"%s}", CHATS(ROOM.host)); ws_text(ROOM.host, p); snprintf(p, sizeof p, "{\"t\":\"paired\",\"role\":\"guest\"%s}", CHATS(c)); ws_text(c, p); return; }
	int id = 1; while (id <= NG && ROOM.g[id - 1]) id++;   /* (the lowest free seat) */
	if (id > NG || id >= ROOM.size) { drop(c, "full", NULL); return; }
	ROOM.g[id - 1] = c; c->id = id;
	char m[160]; if (ROOM.proto == 3) snprintf(m, sizeof m, "{\"t\":\"paired\",\"role\":\"guest\",\"id\":%d,\"size\":%d,\"code\":\"%s\",\"mode\":\"%s\"%s}", id, ROOM.size, ME.code, ROOM.mode, CHATS(c));
	else snprintf(m, sizeof m, "{\"t\":\"paired\",\"role\":\"guest\",\"id\":%d,\"size\":%d%s}", id, ROOM.size, CHATS(c));
	ws_text(c, m);
	snprintf(m, sizeof m, "{\"t\":\"joined\",\"id\":%d}", id); ws_text(ROOM.host, m);
}
/* (protocol 3) a pilot into the orbit over the battle: the lowest free seat from 16 (there is one: relay_msg looked). They hear and
   write nothing until the host's word (may), as any guest */
static void fly(cl *c)
{
	int i = NG; while (i < NS && ROOM.g[i]) i++;
	if (i >= NS) { drop(c, "full", NULL); return; }
	ROOM.g[i] = c; c->id = i + 1; c->nth = ++ROOM.came; if (!ROOM.lead) ROOM.lead = c;
	char m[192]; snprintf(m, sizeof m, "{\"t\":\"paired\",\"role\":\"guest\",\"layer\":\"orbit\",\"id\":%d,\"size\":%d,\"code\":\"%s\",\"mode\":\"%s\"%s}", c->id, NA, ME.code, ROOM.mode, CHATS(c)); ws_text(c, m);
	snprintf(m, sizeof m, "{\"t\":\"joined\",\"id\":%d,\"layer\":\"orbit\"}", c->id); ws_text(ROOM.host, m);
	tell_lead();
}
/* the seat a message names at its beginning ({"t":"g","to":N, with N from 1 to hi, written plainly), or 0 */
static int names(const char *t, size_t n, int hi)
{
	if (n < 17 || memcmp(t, "{\"t\":\"g\",\"to\":", 14) || t[14] < '1' || t[14] > '9') return 0;
	int v = t[14] - '0', k = 15; if (t[k] >= '0' && t[k] <= '9') v = v * 10 + t[k++] - '0';
	return t[k] == ',' && v <= hi ? v : 0;
}
/* a game's message once paired: protocol 1, to the other as it is; 2, the host's to every guest (or the one its
   "to" names), a guest's to the host with "f" (its seat) added, it and "t" first and last (1.6.4) */
static void route(cl *c, const char *t, size_t n)
{
	if (ROOM.proto == 1) { cl *o = c == ROOM.host ? ROOM.g[0] : ROOM.host; if (o && !o->gone) ws_frame(o, 1, t, n); return; }
	if (c != ROOM.host) {
		/* The seat is written first, where the game looks for it, and last: the guest's own text lies between, and of
		   two keys of one name the last is the one read. Written only first, a guest that sent an "f" of its own was
		   heard as another seat of the wing. The kind ("t":"g") is written last too: a guest's own "t":"left","id":1 told the
		   host that another pilot had gone, as if the relay had said so. A text that does not end as an object does is not passed on. */
		if (n < 9 || t[n - 1] != '}') return;
		static char b[MAXMSG + 48]; int h = snprintf(b, sizeof b, "{\"t\":\"g\",\"f\":%d", c->id);
		memcpy(b + h, t + 8, n - 9); h += (int)(n - 9);
		h += snprintf(b + h, sizeof b - (size_t)h, ",\"t\":\"g\",\"f\":%d}", c->id);
		if (!is_up(c) || (n >= 16 && !memcmp(t, "{\"t\":\"g\",\"to\":0,", 16))) { if (ROOM.host && !ROOM.host->gone) ws_frame(ROOM.host, 1, b, (size_t)h); return; }
		/* (the orbit) a pilot's to the lead; the lead's to every other pilot, or to the one it names: never to the ground */
		if (c != ROOM.lead) { if (ROOM.lead && !ROOM.lead->gone) ws_frame(ROOM.lead, 1, b, (size_t)h); return; }
		int one = names(t, n, NS); if (one <= NG && n >= 14 && !memcmp(t, "{\"t\":\"g\",\"to\":", 14)) return;
		for (int i = NG; i < NS; i++) { cl *o = ROOM.g[i]; if (o && o != c && !o->gone && (!one || one == i + 1)) ws_frame(o, 1, b, (size_t)h); }
		return;
	}
	/* (protocol 3) to one side only: what the other may not know is never sent to it, nor to that side's pilots; "O": the whole
	   orbit. What is neither: nobody's */
	if (ROOM.proto == 3 && n >= 15 && !memcmp(t, "{\"t\":\"g\",\"to\":\"", 15)) {
		int up = n > 18 && t[15] == 'O';
		if (n > 18 && (t[15] == 'A' || t[15] == 'B' || up) && t[16] == '"' && t[17] == ',') for (int i = up ? NG : 0; i < (up ? NS : NG); i++) if (ROOM.g[i] && !ROOM.g[i]->gone && (up || ROOM.g[i]->side == t[15])) ws_frame(ROOM.g[i], 1, t, n);
		return;
	}
	int to = names(t, n, ROOM.proto == 3 ? NS : 3);   /* (a pilot too, by seat; with no seat named, the ground's guests) */
	for (int i = 0; i < (to ? NS : NG); i++) if (ROOM.g[i] && !ROOM.g[i]->gone && (!to || to == i + 1)) ws_frame(ROOM.g[i], 1, t, n);
}
static int barred(cl *c) { for (int i = 0; i < ROOM.nbar; i++) if (ROOM.bar[i] == c->ip) return 1; return 0; }
/* (protocol 3) a whole number from lo to hi, written plainly, or -1 */
static int whole(const char *s, int lo, int hi) { size_t l = strlen(s); if (!l || l > 2 || s[0] == '0' || strspn(s, "0123456789") != l) return -1; int v = atoi(s); return v >= lo && v <= hi ? v : -1; }
static int mode_ok(const char *s) { size_t l = strlen(s); return l >= 2 && l <= 12 && strspn(s, "abcdefghijklmnopqrstuvwxyz") == l; }
/* (protocol 3) the host's word to the relay: open or closed to quick match, and to pilots (whoever is up there stays); which pilot
   runs the orbit; whose side a player is on; a player removed, and their address kept out
   while this room lasts (the 64 last: a local network has no more to give) */
static void rule(const char *ty, const char *t, size_t n)
{
	char v[16];
	if (!strcmp(ty, "open")) { ROOM.open = jget(t, n, "on", v, sizeof v) == 'b' && !strcmp(v, "true"); return; }
	if (!strcmp(ty, "air")) { ROOM.airs = jget(t, n, "on", v, sizeof v) == 'b' && !strcmp(v, "true"); return; }
	int idt = jget(t, n, "id", v, sizeof v), id = idt == 'n' ? whole(v, 1, NS) : -1; cl *g = id > 0 ? ROOM.g[id - 1] : NULL;
	if (idt == 'n' && !strcmp(v, "0") && !strcmp(ty, "side")) g = ROOM.host;   /* (its own side: for chat) */
	if (!g || g->gone) return;
	if (!strcmp(ty, "lead")) { if (id > NG && g != ROOM.lead) { ROOM.lead = g; tell_lead(); } return; }
	if (!strcmp(ty, "side")) { g->side = jget(t, n, "side", v, sizeof v) == 's' && (!strcmp(v, "A") || !strcmp(v, "B")) ? v[0] : 0; return; }
	if (!barred(g)) { if (ROOM.nbar == 64) memmove(ROOM.bar, ROOM.bar + 1, 63 * sizeof ROOM.bar[0]), ROOM.nbar--; ROOM.bar[ROOM.nbar++] = g->ip; }
	drop(g, "removed", NULL);
}
/* whether o, of the room (seat i, -1 the host), is one of those c reaches on a channel ('r' the room, 't' the team), typed or spoken */
static int hears(cl *c, int ch, cl *o, int i)
{
	if (!o || o->gone || (i >= 0 && ROOM.proto != 1 && !o->may)) return 0;
	return ch == 't' ? ROOM.proto != 3 || o->side == c->side : ROOM.proto != 2 || !strcmp(o->place, c->place);
}
/* typed chat (the Library's docs/duel-protocol.md): {"t":"chat","ch":"room"|"team","s":TEXT} is written anew, with the writer's
   seat, and goes to those of the channel who may hear it: the room (in a wing, those at the same place), the wing, or the
   writer's side as the host told it. {"t":"at","at":PLACE} says where a wing's pilot is; {"t":"talk","id":N,"may":"all"|"hear"|"none"}
   is the host's word on a guest, who neither hears nor writes before it. A line not passed on is answered {"t":"chat","no":WHY}. No
   line is kept or logged */
static void chat_msg(cl *c, const char *ty, const char *t, size_t n)
{
	static char s[MAXMSG + 1], b[2 * MAXMSG + 80]; char v[32]; int host = c == ROOM.host, cps, l;
	if (!strcmp(ty, "at")) {
		size_t k = jget(t, n, "at", v, sizeof v) == 's' ? strlen(v) : 0; if (k > 24 || strspn(v, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz._:-") != k) k = 0;
		memcpy(c->place, v, k); c->place[k] = 0; return;
	}
	if (!strcmp(ty, "talk")) {
		if (!host || ROOM.proto == 1) { drop(c, "bad", NULL); return; }
		int id = jget(t, n, "id", v, sizeof v) == 'n' ? whole(v, 1, NS) : -1; cl *g = id > 0 ? ROOM.g[id - 1] : NULL; if (!g) return;
		g->may = jget(t, n, "may", v, sizeof v) != 's' ? 0 : !strcmp(v, "all") ? 2 : !strcmp(v, "hear") ? 1 : 0; return;
	}
	if ((l = jtext(t, n, "s", s, &cps)) < 0) { drop(c, "bad", NULL); return; }
	if (!l) return;
	int may = host || ROOM.proto == 1 ? 2 : c->may, ch = jget(t, n, "ch", v, sizeof v) != 's' ? 0 : !strcmp(v, "room") ? 'r' : !strcmp(v, "team") && ROOM.proto != 1 ? 't' : 0;
	double tn = now(); const char *no = !ch ? "channel" : may == 1 ? "silenced" : !may ? "wait" : cps > LINECH ? "long" : ch == 't' && ROOM.proto == 3 && !c->side ? "side" : NULL;
	if (!no) { c->lines += (tn - c->wrote) * LINERATE; if (c->lines > LINEBURST) c->lines = LINEBURST; c->wrote = tn; if (c->lines < 1) no = "fast"; else c->lines--; }
	if (no) { snprintf(v, sizeof v, "{\"t\":\"chat\",\"no\":\"%s\"}", no); ws_text(c, v); return; }
	size_t h = (size_t)snprintf(b, sizeof b, "{\"t\":\"chat\",\"f\":%d,\"ch\":\"%s\",\"s\":\"", host ? 0 : c->id, ch == 't' ? "team" : "room");
	for (int i = 0; i < l; i++) { if (s[i] == '"' || s[i] == '\\') b[h++] = '\\'; b[h++] = s[i]; }
	b[h++] = '"'; b[h++] = '}';
	for (int i = -1; i < NS; i++) {
		cl *o = i < 0 ? ROOM.host : ROOM.g[i];
		if (hears(c, ch, o, i) && o->chat) ws_frame(o, 1, b, h);
	}
}
/* voice (the same document): {"t":"v","on":true|false} turns a player's voice on or off (off at first: sent no sound, and none passed
   on from them). {"t":"v","ch":"room"|"team","n":N,"a":BASE64,"e":1} is a piece of speech, written anew with the speaker's seat for
   those who would get their line of that channel and have voice on, never the speaker. Of the sound only its size and its letters
   are looked at; it is passed on and forgotten. Four speak at once in a channel (each side's, each system's counted apart). A piece
   not passed on is answered {"t":"v","no":WHY}, once a second at most for each reason. over: more pieces than the limit */
static void voice_no(cl *c, int why)
{
	static const char *const W[8] = {"long", "channel", "off", "silenced", "wait", "side", "fast", "busy"};
	double t = now(); char m[40]; if (c->told[why] > 0 && t - c->told[why] < 1) return;
	c->told[why] = t; snprintf(m, sizeof m, "{\"t\":\"v\",\"no\":\"%s\"}", W[why]); ws_text(c, m);
}
static void voice_msg(cl *c, const char *t, size_t n, int over)
{
	char a[PIECECH + 16], v[32], key[28], b[PIECECH + 128]; int host = c == ROOM.host, may = host || ROOM.proto == 1 ? 2 : c->may; double tn = now();
	if (jget(t, n, "on", v, sizeof v) == 'b') { c->hearing = !strcmp(v, "true"); if (!c->hearing) c->talks[0] = 0; return; }
	size_t nl = jget(t, n, "n", v, sizeof v) == 'n' ? strlen(v) : 0; long num = nl && nl <= 10 && strspn(v, "0123456789") == nl && (nl == 1 || v[0] != '0') ? atol(v) : -1;
	if (num < 0 || num > 1000000000 || jget(t, n, "a", a, sizeof a) != 's') { drop(c, "bad", NULL); return; }
	size_t l = strlen(a), k = strspn(a, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
	if (l > PIECECH) { voice_no(c, 0); return; }   /* (jget keeps no more than a holds: longer than that is still longer than this) */
	int end = jget(t, n, "e", v, sizeof v) == 'n' && !strcmp(v, "1");
	if (l % 4 || l - k > 2 || strspn(a + k, "=") != l - k || (!l && !end)) { drop(c, "bad", NULL); return; }
	int ch = jget(t, n, "ch", v, sizeof v) != 's' ? 0 : !strcmp(v, "room") ? 'r' : !strcmp(v, "team") && ROOM.proto != 1 ? 't' : 0;
	int no = !ch ? 1 : !c->hearing ? 2 : may == 1 ? 3 : !may ? 4 : ch == 't' && ROOM.proto == 3 && !c->side ? 5 : over ? 6 : -1;
	if (no >= 0) { voice_no(c, no); return; }
	/* a place among the speakers of that channel (that side's, that system's), kept while the pieces come */
	if (ch == 't') snprintf(key, sizeof key, "t%c", ROOM.proto == 3 ? c->side : '-'); else snprintf(key, sizeof key, "r%s", ROOM.proto == 2 ? c->place : "");
	if (strcmp(c->talks, key)) c->talks[0] = 0;
	int at = 0;
	for (int i = -1; i < NS; i++) {
		cl *o = i < 0 ? ROOM.host : ROOM.g[i]; if (!o || o == c || o->gone || strcmp(o->talks, key)) continue;
		if (tn - o->piece > HOLD) o->talks[0] = 0; else at++;
	}
	if (!c->talks[0] && at >= TALKERS) { voice_no(c, 7); return; }
	snprintf(c->talks, sizeof c->talks, "%s", key); c->piece = tn;
	int h = snprintf(b, sizeof b, "{\"t\":\"v\",\"f\":%d,\"ch\":\"%s\",\"n\":%ld,\"a\":\"%s\"%s}", host ? 0 : c->id, ch == 't' ? "team" : "room", num, a, end ? ",\"e\":1" : "");
	for (int i = -1; i < NS; i++) { cl *o = i < 0 ? ROOM.host : ROOM.g[i]; if (o != c && hears(c, ch, o, i) && o->voice && o->hearing && o->outl <= LATE) ws_frame(o, 1, b, (size_t)h); }
	if (end) c->talks[0] = 0;
}
static void relay_msg(cl *c, const char *t, size_t n)
{
	if (c->gone) return;
	double tn = now(); c->tokens += (tn - c->filled) * RATE; if (c->tokens > BURST) c->tokens = BURST; c->filled = tn;
	/* (speech within its own limit costs the game nothing; more than that counts as any other message, and is not passed on) */
	int here = ROOM.on && (c == ROOM.host || is_guest(c)), v = here && c->voice && n >= 8 && !memcmp(t, "{\"t\":\"v\"", 8), over = 0;
	if (v) { c->pieces += (tn - c->spoke) * PIECERATE; if (c->pieces > PIECEBURST) c->pieces = PIECEBURST; c->spoke = tn; over = c->pieces < 1; if (!over) c->pieces--; }
	if ((!v || over) && --c->tokens < 0) { drop(c, "limit", NULL); return; }
	c->heard = tn;
	/* after pairing: the game's messages pass on (route) */
	if (here && peopled() && n >= 8 && !memcmp(t, "{\"t\":\"g\"", 8)) { route(c, t, n); return; }
	char ty[24], ver[40], code[24], proto[16], game[48], want[16], size[8], mode[24] = "";
	if (jget(t, n, "t", ty, sizeof ty) != 's') { drop(c, "bad", NULL); return; }
	if (!strcmp(ty, "g")) return;   /* (not paired yet: nobody to pass it to) */
	if (ROOM.on && ROOM.proto == 3 && c == ROOM.host && (!strcmp(ty, "open") || !strcmp(ty, "kick") || !strcmp(ty, "side") || !strcmp(ty, "air") || !strcmp(ty, "lead"))) { rule(ty, t, n); return; }
	if (v) { voice_msg(c, t, n, over); return; }
	if (here && ((c->chat && !strcmp(ty, "chat")) || ((c->chat || c->voice) && (!strcmp(ty, "at") || !strcmp(ty, "talk"))))) { chat_msg(c, ty, t, n); return; }
	if (strcmp(ty, "hello") || c->said) { drop(c, "bad", NULL); return; }
	c->said = 1;
	if (jget(t, n, "proto", proto, sizeof proto) != 'n' || (strcmp(proto, "1") && strcmp(proto, "2") && strcmp(proto, "3")) || jget(t, n, "game", game, sizeof game) != 's' || strcmp(game, ME.game)
		|| jget(t, n, "ver", ver, sizeof ver) != 's' || !word_ok(ver, 20, ".+-") || jget(t, n, "want", want, sizeof want) != 's') { drop(c, "bad", NULL); return; }
	int pr = proto[0] - '0', sz = 2; c->chat = jget(t, n, "chat", size, sizeof size) == 'n' && !strcmp(size, "1"); c->lines = LINEBURST; c->wrote = tn;
	c->voice = jget(t, n, "voice", size, sizeof size) == 'n' && !strcmp(size, "1"); c->pieces = PIECEBURST; c->spoke = tn;
	if (pr == 2 && !strcmp(want, "quick")) { drop(c, "bad", NULL); return; }   /* (quick match is for duels) */
	if (pr == 2 && !strcmp(want, "host")) { if (jget(t, n, "size", size, sizeof size) != 'n' || strlen(size) != 1 || size[0] < '2' || size[0] > '4') { drop(c, "bad", NULL); return; } sz = size[0] - '0'; }
	if (pr == 3 && strcmp(want, "join") && (jget(t, n, "size", size, sizeof size) != 'n' || (sz = whole(size, 2, NG + 1)) < 0 || jget(t, n, "mode", mode, sizeof mode) != 's' || !mode_ok(mode))) { drop(c, "bad", NULL); return; }
	/* (a pilot: an orbit is only ever joined, in protocol 3) */
	int lay = jget(t, n, "layer", size, sizeof size), up = lay == 's' && !strcmp(size, "orbit"); if (lay && !(up && pr == 3 && !strcmp(want, "join"))) { drop(c, "bad", NULL); return; }
	if (!strcmp(want, "host")) {
		/* (this computer's service was started for one version: the room is that version's) */
		if (strcmp(ver, ME.v)) { drop(c, "version", ME.v); return; }
		host_room(c, ver, 0, pr, sz, mode);
	} else if (!strcmp(want, "join")) {
		if (jget(t, n, "code", code, sizeof code) != 's' || !code_ok(code) || strcmp(code, ME.code) || !ROOM.on || (ROOM.quick && ROOM.proto != 3) || !ROOM.host || ROOM.host->gone || ROOM.proto != pr) { drop(c, "room", NULL); return; }
		if (barred(c)) { drop(c, "removed", NULL); return; }
		if (up && !ROOM.airs) { drop(c, "air", NULL); return; }
		if (up ? count(NG, NS) >= NA : guests() >= ROOM.size - 1) { drop(c, "full", NULL); return; }
		if (strcmp(ROOM.ver, ver)) { char rv[24]; snprintf(rv, sizeof rv, "%s", ROOM.ver); drop(c, "version", rv); return; }
		if (up) fly(c); else pair(c);
	} else if (pr == 3 && !strcmp(want, "quick")) {
		/* (one room here: joined when it is open, of this kind and version, with a place; else the first to ask makes it) */
		if (strcmp(ver, ME.v)) { drop(c, "version", ME.v); return; }
		if (ROOM.on && ROOM.proto == 3 && ROOM.open && ROOM.host && !ROOM.host->gone && !strcmp(ROOM.mode, mode) && guests() < ROOM.size - 1 && !barred(c)) pair(c);
		else host_room(c, ver, 1, 3, sz, mode);
	} else if (!strcmp(want, "quick")) {
		if (ROOM.on && ROOM.proto == 1 && ROOM.quick && !guests() && ROOM.host && !ROOM.host->gone && !strcmp(ROOM.ver, ver)) pair(c);
		else host_room(c, ver, 1, 1, 2, "");
	} else drop(c, "bad", NULL);
}
/* the WebSocket handshake: GET / or /duel, Upgrade: websocket, version 13, a key */
static int hdr(const char *h, const char *name, char *out, size_t on)
{
	size_t nl = strlen(name);
	for (const char *p = h; (p = strchr(p, '\n')); ) { p++; if (!strncasecmp(p, name, nl) && p[nl] == ':') { p += nl + 1; while (*p == ' ' || *p == '\t') p++; size_t l = strcspn(p, "\r\n"); if (l >= on) return 0; memcpy(out, p, l); out[l] = 0; return 1; } }
	return 0;
}
static void handshake(cl *c)
{
	char *e = memmem(c->in, c->inl, "\r\n\r\n", 4);   /* (the address's query, the hello's routing for other relays, is not needed here) */
	if (!e) { if (c->inl >= 4096) c->gone = 1; return; }
	size_t hl = (unsigned char *)e - c->in + 4; char h[4200]; memcpy(h, c->in, hl); h[hl] = 0;
	char up[64], key[64], ver[8];
	int path = !strncmp(h, "GET / ", 6) || !strncmp(h, "GET /duel ", 10) || !strncmp(h, "GET /?", 6) || !strncmp(h, "GET /duel?", 10);
	if (!path || !hdr(h, "Upgrade", up, sizeof up) || strcasecmp(up, "websocket") || !hdr(h, "Sec-WebSocket-Key", key, sizeof key) || strlen(key) > 40 || !hdr(h, "Sec-WebSocket-Version", ver, sizeof ver) || strcmp(ver, "13")) {
		const char *r = "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"; cl_write(c, r, strlen(r)); c->gone = 1; return;
	}
	char acc[128]; snprintf(acc, sizeof acc, "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", key); unsigned char sh[20]; sha1_of(acc, strlen(acc), sh); char b[40]; b64(sh, 20, b);
	char r[300]; snprintf(r, sizeof r, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", b);
	cl_write(c, r, strlen(r)); c->ws = 1;
	memmove(c->in, c->in + hl, c->inl - hl); c->inl -= hl;
}
/* frames: masked (from a browser), text, continuation, ping, pong, close; anything else closes */
static void frames(cl *c)
{
	while (!c->gone && c->inl >= 2) {
		unsigned char *b = c->in; int fin = b[0] & 0x80, op = b[0] & 15, masked = b[1] & 0x80; size_t n = b[1] & 127, o = 2;
		if (b[0] & 0x70 || !masked) { c->gone = 1; return; }
		if (n == 126) { if (c->inl < 4) return; n = (size_t)b[2] << 8 | b[3]; o = 4; } else if (n == 127) { drop(c, "limit", NULL); return; }
		if (n > MAXMSG) { drop(c, "limit", NULL); return; }
		if (c->inl < o + 4 + n) return;
		unsigned char *mk = b + o, *d = b + o + 4; for (size_t i = 0; i < n; i++) d[i] ^= mk[i & 3];
		if (op == 8) { ws_close(c, 1000); leave(c); return; }
		else if (op == 9) { if (n <= 125) ws_frame(c, 10, d, n); }
		else if (op == 10) {}
		else if (op == 1 || op == 0) {
			if (op == 1 && c->fragl) { c->gone = 1; return; }
			if (op == 0 && !c->frag) { c->gone = 1; return; }
			if (c->fragl + n > MAXMSG) { drop(c, "limit", NULL); return; }
			c->frag = realloc(c->frag, c->fragl + n + 1); if (!c->frag) { c->gone = 1; return; } memcpy(c->frag + c->fragl, d, n); c->fragl += n;
			/* (a text message must be UTF-8: a browser would drop the other's connection over one that is not) */
			if (fin) { c->frag[c->fragl] = 0; size_t L = c->fragl; char *t = (char *)c->frag; c->frag = NULL; c->fragl = 0; if (utf8_ok((unsigned char *)t, L)) relay_msg(c, t, L); else drop(c, "bad", NULL); free(t); }
		} else { c->gone = 1; return; }
		size_t used = o + 4 + n; memmove(c->in, c->in + used, c->inl - used); c->inl -= used;
	}
}
static void cl_drop(int i)
{
	cl *c = C[i]; C[i] = NULL;
	leave(c);
	if (c->outl) { if (send(c->fd, c->out, c->outl, MSG_NOSIGNAL | MSG_DONTWAIT) < 0) {} }
	close(c->fd); free(c->out); free(c->frag); free(c);
}
#ifndef RD_NO_MAIN
static int cmd_serve(int port, int wait)
{
	if (geteuid() == 0 && !getenv("RD_TEST_ROOT")) { fprintf(stderr, "rudolf-duel: never as root (rudolfd starts it as the account's own user)\n"); return 2; }
	prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
	signal(SIGPIPE, SIG_IGN); signal(SIGTERM, on_term); signal(SIGINT, on_term); signal(SIGHUP, on_term);
	int ls = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0), one = 1; if (ls < 0) return 1;
	setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
	struct sockaddr_in a = {0}; a.sin_family = AF_INET; a.sin_port = htons(port); a.sin_addr.s_addr = htonl(INADDR_ANY);
	if (bind(ls, (struct sockaddr *)&a, sizeof a) || listen(ls, MAXC)) { fprintf(stderr, "rudolf-duel: port %d: %s\n", port, strerror(errno)); return 1; }
	int md = mdns_socket();
	if (md < 0) fprintf(stderr, "rudolf-duel: multicast DNS not available: the game can still be joined by its address\n");
	else mdns_send_all(md, 120);
	printf("{\"ok\":true,\"port\":%d}\n", port); fflush(stdout);
	double start = now(), ann = start + 1, sweep = start + 1; int anns = 1, ever = 0;
	while (!STOP) {
		struct pollfd p[MAXC + 2]; int k = 0, ix[MAXC + 2];
		p[k].fd = ls; p[k].events = POLLIN; ix[k++] = -1;
		if (md >= 0) { p[k].fd = md; p[k].events = POLLIN; ix[k++] = -2; }
		for (int i = 0; i < MAXC; i++) if (C[i]) { p[k].fd = C[i]->fd; p[k].events = POLLIN | (C[i]->outl ? POLLOUT : 0); ix[k++] = i; }
		int r = poll(p, k, 500); if (r < 0 && errno != EINTR) break;
		for (int j = 0; j < k && r > 0; j++) {
			if (!p[j].revents) continue;
			if (ix[j] == -1) {
				for (;;) {
					struct sockaddr_in from; socklen_t fl = sizeof from; int fd = accept4(ls, (struct sockaddr *)&from, &fl, SOCK_CLOEXEC | SOCK_NONBLOCK); if (fd < 0) break;
					int slot = -1; for (int i = 0; i < MAXC; i++) if (!C[i]) { slot = i; break; }
					/* the local network only: loopback and private addresses (the firewall's rule says the same) */
					if (slot < 0 || !private4(ntohl(from.sin_addr.s_addr))) { close(fd); continue; }
					setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
					cl *c = calloc(1, sizeof *c); if (!c) { close(fd); continue; } c->fd = fd; c->ip = from.sin_addr.s_addr; c->tokens = BURST; c->at = c->heard = c->filled = now(); C[slot] = c; ever = 1;
				}
			} else if (ix[j] == -2) mdns_reply(md);
			else {
				cl *c = C[ix[j]]; if (!c) continue;
				if (p[j].revents & POLLOUT && c->outl) { ssize_t w = send(c->fd, c->out, c->outl, MSG_NOSIGNAL); if (w > 0) { memmove(c->out, c->out + w, c->outl - w); c->outl -= w; } else if (w < 0 && errno != EAGAIN) c->gone = 1; }
				if (p[j].revents & (POLLIN | POLLHUP | POLLERR)) {
					ssize_t n = recv(c->fd, c->in + c->inl, sizeof c->in - c->inl, 0);
					if (n <= 0) { if (n == 0 || (errno != EAGAIN && errno != EINTR)) c->gone = 1; }
					else { c->inl += n; if (!c->ws) handshake(c); if (c->ws) frames(c); if (c->inl >= sizeof c->in) c->gone = 1; }
				}
			}
		}
		double t = now();
		/* those who never said hello, a room waiting too long, players gone quiet (protocol.mjs's sweep) */
		for (int i = 0; i < MAXC; i++) if (C[i] && !C[i]->gone) {
			cl *c = C[i];
			if (!c->said && t - c->at > HELLO) drop(c, "time", NULL);
			else if (ROOM.on && c == ROOM.host && !peopled() && t - (ROOM.emptied > 0 ? ROOM.emptied : ROOM.made) > (ROOM.proto == 3 ? ALONE : WAITING)) drop(c, "time", NULL);
			else if (ROOM.on && (peopled() || ROOM.proto == 3) && (c == ROOM.host || is_guest(c)) && t - c->heard > QUIET) drop(c, "time", NULL);
		}
		for (int i = 0; i < MAXC; i++) if (C[i] && C[i]->gone) cl_drop(i);
		if (md >= 0 && anns < 3 && t >= ann) { mdns_send_all(md, 120); anns++; ann = t + 2; }
		if (t >= sweep) { sweep = t + 1;
			if (!ROOM.on && t - start > wait) STOP = 3;   /* (nobody hosted) */
			(void)ever; }
	}
	for (int i = 0; i < MAXC; i++) if (C[i]) { if (!C[i]->gone && C[i]->ws) { ws_text(C[i], "{\"t\":\"left\"}"); ws_close(C[i], 1000); } cl_drop(i); }
	if (md >= 0) { mdns_send_all(md, 0); mdns_join(md, 1); close(md); }   /* (goodbye: the announcement withdrawn) */
	close(ls);
	return 0;
}
int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "usage: rudolf-duel serve --port P --code CODE --v VERSION --game GAME --name NAME --addr A.B.C.D [--wait S] | find [--game PKG] [--ms MS]\n"); return 2; }
	const char *code = "", *v = "", *game = "", *name = "", *addr = ""; int port = 0, wait = 60, ms = 2500;
	for (int i = 2; i + 1 < argc; i += 2) {
		if (!strcmp(argv[i], "--port")) port = atoi(argv[i + 1]); else if (!strcmp(argv[i], "--code")) code = argv[i + 1]; else if (!strcmp(argv[i], "--v")) v = argv[i + 1];
		else if (!strcmp(argv[i], "--game")) game = argv[i + 1]; else if (!strcmp(argv[i], "--name")) name = argv[i + 1]; else if (!strcmp(argv[i], "--addr")) addr = argv[i + 1];
		else if (!strcmp(argv[i], "--wait")) wait = atoi(argv[i + 1]); else if (!strcmp(argv[i], "--ms")) ms = atoi(argv[i + 1]);
		else { fprintf(stderr, "rudolf-duel: unknown %s\n", argv[i]); return 2; }
	}
	if (!strcmp(argv[1], "find")) { if (*game && !word_ok(game, 40, "-")) return 2; return cmd_find(game, ms < 300 ? 300 : ms > 8000 ? 8000 : ms); }
	if (strcmp(argv[1], "serve")) { fprintf(stderr, "rudolf-duel: serve or find\n"); return 2; }
	if (port < 1024 || port > 65535 || !code_ok(code) || !word_ok(v, 20, ".+-") || !word_ok(game, 40, "-") || inet_pton(AF_INET, addr, &ME.addr) != 1 || !private4(ntohl(ME.addr.s_addr)) || wait < 1 || wait > 3600) { fprintf(stderr, "rudolf-duel: bad arguments\n"); return 2; }
	snprintf(ME.name, sizeof ME.name, "%s", *name ? name : "Rudolf OS"); for (char *c = ME.name; *c; c++) if (!isalnum((unsigned char)*c) && !strchr(" -_", *c)) *c = '-';
	snprintf(ME.code, sizeof ME.code, "%s", code); snprintf(ME.v, sizeof ME.v, "%s", v); snprintf(ME.game, sizeof ME.game, "%s", game); ME.port = port;
	snprintf(ME.host, sizeof ME.host, "rudolf-duel-%s.local", code); for (char *c = ME.host; *c; c++) *c = tolower((unsigned char)*c);
	snprintf(ME.inst, sizeof ME.inst, "%s." SVC, ME.name);
	return cmd_serve(port, wait);
}
#endif
