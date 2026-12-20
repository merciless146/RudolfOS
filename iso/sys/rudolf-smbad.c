/* rudolf-smbad: how other computers find this one while it shares folders (1.6.4 Part 23, item 5: "Being found: mDNS/DNS-SD
 * (_smb._tcp) and WS-Discovery, only while sharing").
 *
 *   rudolf-smbad IFACE HOST
 *
 * Started by the smb root helper (rudolf-smb.c) beside smbd, already as the share user (rudolf-smb, no capabilities, no new
 * privileges), and ended by it with SIGTERM when sharing stops: it then says goodbye (mDNS records with TTL 0, WS-Discovery's
 * Bye) and exits. It answers only what arrives on IFACE (the network sharing was allowed on) from private or link-local
 * addresses (the firewall's smb chain lets nothing else in), IPv4 only.
 *
 *   multicast DNS (RFC 6762, 6763), UDP 5353: HOST.local (A), _smb._tcp.local (PTR to "HOST._smb._tcp.local", SRV to
 *     HOST.local:445, an empty TXT) and _services._dns-sd._udp.local; HOST probed for first (three probes, 250 ms apart: a
 *     name another computer answers for becomes HOST-2, ... HOST-9, then not announced at all), announced twice, answered by
 *     multicast (no record more than once a second) or, to a querier not on port 5353, by unicast (RFC 6762 6.7).
 *   WS-Discovery (as Windows' Network finds computers), UDP 3702: Hello at the start, Bye at the end, ProbeMatches to a Probe
 *     for a device or a computer, ResolveMatches to a Resolve for this endpoint; and TCP 5357, the endpoint's metadata (a
 *     WS-Transfer Get: the computer's name, "HOST/Workgroup:WORKGROUP").
 *
 * Everything that arrives is untrusted: DNS names are read with bounds and a limit on compression pointers; the SOAP messages
 * are not parsed as XML, only searched for an Action, a MessageID and (for Resolve) an Address, each kept only when it is
 * short and of plain characters, and never copied into a reply otherwise; HTTP requests are 16 KB at most, four at a time,
 * five seconds each. Once its sockets are bound it confines itself: Landlock with no file access at all and no TCP bind or
 * connect, and a system-call filter (rudolf-confine.h; in Settings' confinement mode, "log" unless it is on).
 *
 * Test overrides (host tests only): RUDOLF_SMBAD_HTTP (the metadata port, for one test run beside another).
 */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/prctl.h>
#include <sys/random.h>
#include <sys/socket.h>
#include <sys/syscall.h>
#include <time.h>
#include <unistd.h>
#include "rudolf-confine.h"
#ifndef RUDOLFD_CONFINE
#define RUDOLFD_CONFINE "log"   /* (1.6.4 Part 11, item 2: rudolfd's default, rudolfd-confine.inc) */
#endif

#define MDNS_PORT 5353
#define WSD_PORT 3702
#define HTTP_MAX 4
#define HTTP_BUF 16384

static char ifname[IF_NAMESIZE], host0[64], host[72], uuid[40];
static unsigned ifindex, http_port = 5357;
static struct in_addr me;
static int m4 = -1, w4 = -1, h4 = -1, named = 1;   /* (named: 0 once every HOST-N was taken: no mDNS answers) */
static volatile sig_atomic_t quit;
static unsigned long long inst_id; static unsigned msg_no;

static long long now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
static void on_term(int s) { (void)s; quit = 1; }

/* a private or link-local IPv4 address (the only senders answered) */
static int private4(struct in_addr a)
{
	uint32_t x = ntohl(a.s_addr);
	return (x >> 24) == 10 || (x >> 20) == 0xAC1 || (x >> 16) == 0xC0A8 || (x >> 16) == 0xA9FE || (x >> 24) == 127;
}
/* IFACE's IPv4 address, now (it may change while sharing: asked again before each announcement and answer batch) */
static int my_addr(void)
{
	struct ifreq q; memset(&q, 0, sizeof q); snprintf(q.ifr_name, sizeof q.ifr_name, "%s", ifname); q.ifr_addr.sa_family = AF_INET;
	if (ioctl(m4 >= 0 ? m4 : w4, SIOCGIFADDR, &q) < 0) return -1;
	me = ((struct sockaddr_in *)&q.ifr_addr)->sin_addr; return 0;
}
/* the endpoint's uuid: the same for this host name every time (Windows remembers a computer by it) */
static void make_uuid(void)
{
	uint64_t a = 1469598103934665603ULL, b = 1099511628211ULL ^ 0x5275646f6c66ULL;
	for (const char *p = host0; *p; p++) { a = (a ^ (unsigned char)*p) * 1099511628211ULL; b = (b ^ (unsigned char)*p) * 0x100000001b3ULL + 7; }
	a ^= 0x52554446534d4241ULL;   /* ("RUDFSMBA") */
	snprintf(uuid, sizeof uuid, "%08x-%04x-5%03x-%04x-%012llx", (unsigned)(a >> 32), (unsigned)(a >> 16) & 0xffff, (unsigned)a & 0xfff,
		(unsigned)((b >> 48) & 0x3fff) | 0x8000, (unsigned long long)(b & 0xffffffffffffULL));
}

/* ======================= multicast DNS ======================= */
enum { R_A, R_PTR, R_SVC, R_SRV, R_TXT, R_N };
static long long last_mc[R_N];

/* a name from a packet (compression followed, at most 16 pointers, each label 63 bytes, the whole 255), lower case, labels
   joined by '.'; a label with a '.' or a control byte in it makes the name unreadable. The offset past the name in *next. */
static int dns_name(const unsigned char *p, size_t n, size_t off, char *out, size_t cap, size_t *next)
{
	size_t o = 0, at = off; int jumps = 0, jumped = 0; out[0] = 0;
	for (;;) {
		if (at >= n) return -1;
		unsigned L = p[at];
		if ((L & 0xC0) == 0xC0) {
			if (at + 1 >= n || ++jumps > 16) return -1;
			size_t to = ((L & 0x3F) << 8) | p[at + 1];
			if (!jumped) { *next = at + 2; jumped = 1; }
			if (to >= at) return -1;   /* (pointers only go backwards: no loop) */
			at = to; continue;
		}
		if (L & 0xC0) return -1;
		if (!L) { if (!jumped) *next = at + 1; break; }
		if (at + 1 + L > n || o + L + 2 > cap || o + L + 1 > 255) return -1;
		if (o) out[o++] = '.';
		for (unsigned i = 0; i < L; i++) { unsigned char c = p[at + 1 + i]; if (c == '.' || c < 0x20 || c == 0x7f) return -1; out[o++] = (c >= 'A' && c <= 'Z') ? (char)(c + 32) : (char)c; }
		out[o] = 0; at += 1 + L;
	}
	return 0;
}
static void lower(char *d, const char *s, size_t cap) { size_t i = 0; for (; s[i] && i + 1 < cap; i++) d[i] = (s[i] >= 'A' && s[i] <= 'Z') ? s[i] + 32 : s[i]; d[i] = 0; }

struct pk { unsigned char b[1500]; size_t n; int bad; };
static void put8(struct pk *k, unsigned v) { if (k->n + 1 > sizeof k->b) { k->bad = 1; return; } k->b[k->n++] = (unsigned char)v; }
static void put16(struct pk *k, unsigned v) { put8(k, v >> 8); put8(k, v & 255); }
static void put32(struct pk *k, uint32_t v) { put16(k, v >> 16); put16(k, v & 0xffff); }
/* a name written out label by label (no compression): "a.b.c" (only names this program makes: no '.' inside a label) */
static void putname(struct pk *k, const char *dotted)
{
	const char *s = dotted;
	while (*s) { const char *e = strchr(s, '.'); size_t L = e ? (size_t)(e - s) : strlen(s); if (!L || L > 63) { k->bad = 1; return; }
		put8(k, (unsigned)L); for (size_t i = 0; i < L; i++) put8(k, (unsigned char)s[i]); s += L; if (*s == '.') s++; }
	put8(k, 0);
}
/* record R with TTL (cache-flush on the unique ones: A, SRV, TXT) */
static void putrec(struct pk *k, int r, uint32_t ttl, int flush)
{
	char hn[96], in[128]; snprintf(hn, sizeof hn, "%s.local", host); snprintf(in, sizeof in, "%s._smb._tcp.local", host);
	unsigned cf = flush ? 0x8001 : 1;
	switch (r) {
	case R_A: putname(k, hn); put16(k, 1); put16(k, cf); put32(k, ttl); put16(k, 4); put32(k, ntohl(me.s_addr)); break;
	case R_PTR: { putname(k, "_smb._tcp.local"); put16(k, 12); put16(k, 1); put32(k, ttl); size_t at = k->n; put16(k, 0); putname(k, in);
		size_t L = k->n - at - 2; if (!k->bad) { k->b[at] = (unsigned char)(L >> 8); k->b[at + 1] = (unsigned char)L; } break; }
	case R_SVC: { putname(k, "_services._dns-sd._udp.local"); put16(k, 12); put16(k, 1); put32(k, ttl); size_t at = k->n; put16(k, 0); putname(k, "_smb._tcp.local");
		size_t L = k->n - at - 2; if (!k->bad) { k->b[at] = (unsigned char)(L >> 8); k->b[at + 1] = (unsigned char)L; } break; }
	case R_SRV: { putname(k, in); put16(k, 33); put16(k, cf); put32(k, ttl); size_t at = k->n; put16(k, 0); put16(k, 0); put16(k, 0); put16(k, 445); putname(k, hn);
		size_t L = k->n - at - 2; if (!k->bad) { k->b[at] = (unsigned char)(L >> 8); k->b[at + 1] = (unsigned char)L; } break; }
	case R_TXT: putname(k, in); put16(k, 16); put16(k, cf); put32(k, ttl); put16(k, 1); put8(k, 0); break;
	}
}
static const uint32_t TTL[R_N] = { 120, 4500, 4500, 120, 4500 };
static int mc_send(struct pk *k)
{
	if (k->bad) return -1;
	struct sockaddr_in to = { .sin_family = AF_INET, .sin_port = htons(MDNS_PORT) }; inet_pton(AF_INET, "224.0.0.251", &to.sin_addr);
	return sendto(m4, k->b, k->n, 0, (struct sockaddr *)&to, sizeof to) < 0 ? -1 : 0;
}
/* every record, as an announcement (ttl 0: a goodbye) */
static void mdns_all(int goodbye)
{
	if (!named || my_addr()) return;
	struct pk k = {0}; put16(&k, 0); put16(&k, 0x8400); put16(&k, 0); put16(&k, R_N); put16(&k, 0); put16(&k, 0);
	for (int r = 0; r < R_N; r++) putrec(&k, r, goodbye ? 0 : TTL[r], r == R_A || r == R_SRV || r == R_TXT);
	mc_send(&k);
	if (!goodbye) { long long t = now_ms(); for (int r = 0; r < R_N; r++) last_mc[r] = t; }
}
/* a probe: questions for HOST.local and the instance (QU), our own A and SRV as what we would claim */
static void mdns_probe(void)
{
	if (my_addr()) return;
	char hn[96], in[128]; snprintf(hn, sizeof hn, "%s.local", host); snprintf(in, sizeof in, "%s._smb._tcp.local", host);
	struct pk k = {0}; put16(&k, 0); put16(&k, 0); put16(&k, 2); put16(&k, 0); put16(&k, 2); put16(&k, 0);
	putname(&k, hn); put16(&k, 255); put16(&k, 0x8001); putname(&k, in); put16(&k, 255); put16(&k, 0x8001);
	putrec(&k, R_A, 120, 0); putrec(&k, R_SRV, 120, 0);
	mc_send(&k);
}
static int pstate = -1, pcount;   /* (pstate: 0 probing, pcount probes sent; 1 named and answering; -1 no multicast DNS) */
static int conflict;

/* one packet on 5353 */
static void mdns_in(const unsigned char *p, size_t n, struct sockaddr_in *from)
{
	if (n < 12) return;
	unsigned id = (p[0] << 8) | p[1], fl = (p[2] << 8) | p[3], qd = (p[4] << 8) | p[5], an = (p[6] << 8) | p[7];
	char hn[96], in[128], nm[260]; snprintf(hn, sizeof hn, "%s.local", host); lower(hn, hn, sizeof hn); snprintf(in, sizeof in, "%s._smb._tcp.local", host); lower(in, in, sizeof in);
	size_t at = 12;
	if (fl & 0x8000) {   /* a response: while probing, another computer answering for our names is a conflict */
		if (pstate != 0) return;
		for (unsigned i = 0; i < qd && i < 32; i++) { size_t nx; if (dns_name(p, n, at, nm, sizeof nm, &nx) || nx + 4 > n) return; at = nx + 4; }
		for (unsigned i = 0; i < an && i < 64; i++) {
			size_t nx; if (dns_name(p, n, at, nm, sizeof nm, &nx) || nx + 10 > n) return;
			unsigned rl = (p[nx + 8] << 8) | p[nx + 9]; if (nx + 10 + rl > n) return;
			if (!strcmp(nm, hn) || !strcmp(nm, in)) conflict = 1;
			at = nx + 10 + rl;
		}
		return;
	}
	if ((fl & 0x7800) || !qd || qd > 32 || !named || pstate != 1) return;
	int want[R_N] = {0}, any = 0; size_t qend = 12;
	for (unsigned i = 0; i < qd; i++) {
		size_t nx; if (dns_name(p, n, at, nm, sizeof nm, &nx) || nx + 4 > n) return;
		unsigned ty = (p[nx] << 8) | p[nx + 1];
		at = qend = nx + 4;
		if (!strcmp(nm, hn) && (ty == 1 || ty == 255)) want[R_A] = any = 1;
		else if (!strcmp(nm, "_smb._tcp.local") && (ty == 12 || ty == 255)) want[R_PTR] = any = 1;
		else if (!strcmp(nm, "_services._dns-sd._udp.local") && (ty == 12 || ty == 255)) want[R_SVC] = any = 1;
		else if (!strcmp(nm, in)) { if (ty == 33 || ty == 255) want[R_SRV] = any = 1; if (ty == 16 || ty == 255) want[R_TXT] = any = 1; }
	}
	if (!any || my_addr()) return;
	int legacy = ntohs(from->sin_port) != MDNS_PORT;   /* (RFC 6762 6.7: a one-shot querier gets a unicast reply with its id and questions) */
	long long t = now_ms(); int an2 = 0, ar = 0, extra[R_N] = {0};
	for (int r = 0; r < R_N; r++) if (want[r] && !legacy && t - last_mc[r] < 1000) want[r] = 0;   /* (at most once a second each, by multicast) */
	for (int r = 0; r < R_N; r++) an2 += want[r];
	if (!an2) return;
	if (want[R_PTR]) { extra[R_SRV] = !want[R_SRV]; extra[R_TXT] = !want[R_TXT]; extra[R_A] = !want[R_A]; }
	if (want[R_SRV] && !want[R_A]) extra[R_A] = 1;
	for (int r = 0; r < R_N; r++) ar += extra[r];
	struct pk k = {0}; put16(&k, legacy ? id : 0); put16(&k, 0x8400); put16(&k, legacy ? qd : 0); put16(&k, an2); put16(&k, 0); put16(&k, ar);
	if (legacy) { if (qend - 12 > sizeof k.b - k.n) return; memcpy(k.b + k.n, p + 12, qend - 12); k.n += qend - 12; }   /* (the questions as they came: their pointers stay right) */
	for (int r = 0; r < R_N; r++) if (want[r]) { putrec(&k, r, legacy ? 10 : TTL[r], !legacy && (r == R_A || r == R_SRV || r == R_TXT)); if (!legacy) last_mc[r] = t; }
	for (int r = 0; r < R_N; r++) if (extra[r]) putrec(&k, r, legacy ? 10 : TTL[r], !legacy && (r == R_A || r == R_SRV || r == R_TXT));
	if (k.bad) return;
	if (legacy) sendto(m4, k.b, k.n, 0, (struct sockaddr *)from, sizeof *from); else mc_send(&k);
}

/* ======================= WS-Discovery ======================= */
#define NS "xmlns:soap=\"http://www.w3.org/2003/05/soap-envelope\" xmlns:wsa=\"http://schemas.xmlsoap.org/ws/2004/08/addressing\" " \
	"xmlns:wsd=\"http://schemas.xmlsoap.org/ws/2005/04/discovery\" xmlns:wsdp=\"http://schemas.xmlsoap.org/ws/2006/02/devprof\" " \
	"xmlns:pub=\"http://schemas.microsoft.com/windows/pub/2005/07\""
#define WSD_ACT "http://schemas.xmlsoap.org/ws/2005/04/discovery/"
static char seq_id[64];

/* an element's text: <NAME> or <prefix:NAME ...>, up to the next '<', trimmed; kept only when it is 1 to 120 characters
   of [A-Za-z0-9:/._-] (an address, a uuid, an action): else "" */
static void tag_text(const char *b, const char *name, char *out, size_t cap)
{
	out[0] = 0; size_t L = strlen(name);
	for (const char *p = b; (p = strstr(p, name)); p += L) {
		if (p == b) continue;
		const char *q = p - 1;
		if (*q == ':') { while (q > b && (q[-1] == '_' || q[-1] == '-' || (q[-1] >= 'a' && q[-1] <= 'z') || (q[-1] >= 'A' && q[-1] <= 'Z') || (q[-1] >= '0' && q[-1] <= '9'))) q--; q--; }
		if (q < b || *q != '<') continue;
		char c = p[L]; if (c != '>' && c != ' ' && c != '\t' && c != '\r' && c != '\n' && c != '/') continue;
		const char *gt = strchr(p, '>'); if (!gt || gt[-1] == '/') return;
		const char *s = gt + 1; while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
		const char *e = strchr(s, '<'); if (!e) return;
		while (e > s && (e[-1] == ' ' || e[-1] == '\t' || e[-1] == '\r' || e[-1] == '\n')) e--;
		size_t n = (size_t)(e - s); if (!n || n > 120 || n + 1 > cap) return;
		for (size_t i = 0; i < n; i++) { char x = s[i]; if (!((x >= 'a' && x <= 'z') || (x >= 'A' && x <= 'Z') || (x >= '0' && x <= '9') || x == ':' || x == '/' || x == '.' || x == '_' || x == '-')) return; }
		memcpy(out, s, n); out[n] = 0; return;
	}
}
static void new_msgid(char *o, size_t n)
{
	unsigned char r[16]; if (getrandom(r, sizeof r, 0) != (ssize_t)sizeof r) { long long t = now_ms(); for (int i = 0; i < 16; i++) r[i] = (unsigned char)(t >> (i % 8 * 8)) ^ (unsigned char)(i * 37 + msg_no); }
	r[6] = (r[6] & 0x0f) | 0x40; r[8] = (r[8] & 0x3f) | 0x80;
	snprintf(o, n, "urn:uuid:%02x%02x%02x%02x-%02x%02x-%02x%02x-%02x%02x-%02x%02x%02x%02x%02x%02x", r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15]);
}
static int wsd_msg(char *o, size_t cap, const char *action, const char *to, const char *relates, const char *body)
{
	char id[60]; new_msgid(id, sizeof id); msg_no++;
	char rel[200] = ""; if (relates && *relates) snprintf(rel, sizeof rel, "<wsa:RelatesTo>%s</wsa:RelatesTo>", relates);
	int n = snprintf(o, cap, "<?xml version=\"1.0\" encoding=\"utf-8\"?><soap:Envelope " NS "><soap:Header><wsa:To>%s</wsa:To><wsa:Action>" WSD_ACT "%s</wsa:Action>"
		"<wsa:MessageID>%s</wsa:MessageID>%s<wsd:AppSequence InstanceId=\"%llu\" SequenceId=\"urn:uuid:%s\" MessageNumber=\"%u\"/></soap:Header><soap:Body>%s</soap:Body></soap:Envelope>",
		to, action, id, rel, inst_id, seq_id, msg_no, body);
	return n > 0 && (size_t)n < cap ? n : -1;
}
static void wsd_send(const char *m, int n, const struct sockaddr_in *to)
{
	struct sockaddr_in g = { .sin_family = AF_INET, .sin_port = htons(WSD_PORT) }; inet_pton(AF_INET, "239.255.255.250", &g.sin_addr);
	if (n > 0) sendto(w4, m, (size_t)n, 0, (const struct sockaddr *)(to ? to : &g), sizeof g);
}
static void endpoint(char *o, size_t cap, const char *what)
{
	char ip[INET_ADDRSTRLEN]; inet_ntop(AF_INET, &me, ip, sizeof ip);
	snprintf(o, cap, "<wsd:%s><wsa:EndpointReference><wsa:Address>urn:uuid:%s</wsa:Address></wsa:EndpointReference><wsd:Types>wsdp:Device pub:Computer</wsd:Types>"
		"<wsd:XAddrs>http://%s:%u/%s</wsd:XAddrs><wsd:MetadataVersion>1</wsd:MetadataVersion></wsd:%s>", what, uuid, ip, http_port, uuid, what);
}
static void wsd_hello(int bye)
{
	if (my_addr()) return;
	char b[1200], m[4096];
	if (bye) snprintf(b, sizeof b, "<wsd:Bye><wsa:EndpointReference><wsa:Address>urn:uuid:%s</wsa:Address></wsa:EndpointReference></wsd:Bye>", uuid);
	else endpoint(b, sizeof b, "Hello");
	wsd_send(m, wsd_msg(m, sizeof m, bye ? "Bye" : "Hello", "urn:schemas-xmlsoap-org:ws:2005:04:discovery", NULL, b), NULL);
}
static void wsd_in(char *p, size_t n, struct sockaddr_in *from)
{
	p[n] = 0;
	char act[128], id[128]; tag_text(p, "Action", act, sizeof act); tag_text(p, "MessageID", id, sizeof id);
	if (!act[0] || !id[0] || my_addr()) return;
	char b[1400], m[4096], inner[1300];
	if (!strcmp(act, WSD_ACT "Probe")) {
		/* (Types: none, or ones naming a device or a computer) */
		const char *ty = strstr(p, "Types>");
		if (ty) { const char *e = strstr(ty + 6, "</"); size_t L = e ? (size_t)(e - ty - 6) : 0; char t[200]; if (L >= sizeof t) L = sizeof t - 1; memcpy(t, ty + 6, L); t[L] = 0;
			if (L && !strstr(t, "Device") && !strstr(t, "Computer")) return; }
		endpoint(inner, sizeof inner, "ProbeMatch"); snprintf(b, sizeof b, "<wsd:ProbeMatches>%s</wsd:ProbeMatches>", inner);
		wsd_send(m, wsd_msg(m, sizeof m, "ProbeMatches", "http://schemas.xmlsoap.org/ws/2004/08/addressing/role/anonymous", id, b), from);
	} else if (!strcmp(act, WSD_ACT "Resolve")) {
		char addr[128], want[60]; tag_text(p, "Address", addr, sizeof addr); snprintf(want, sizeof want, "urn:uuid:%s", uuid);
		if (strcasecmp(addr, want)) return;
		endpoint(inner, sizeof inner, "ResolveMatch"); snprintf(b, sizeof b, "<wsd:ResolveMatches>%s</wsd:ResolveMatches>", inner);
		wsd_send(m, wsd_msg(m, sizeof m, "ResolveMatches", "http://schemas.xmlsoap.org/ws/2004/08/addressing/role/anonymous", id, b), from);
	}
}

/* ======================= the metadata (HTTP, TCP 5357) ======================= */
struct hc { int fd; size_t n; long long t0; char b[HTTP_BUF + 1]; };
static struct hc hcs[HTTP_MAX];
static void hc_close(struct hc *c) { if (c->fd >= 0) close(c->fd); c->fd = -1; c->n = 0; }
static void hc_reply(struct hc *c, int code, const char *body)
{
	char h[300]; size_t bl = body ? strlen(body) : 0;
	int hn = snprintf(h, sizeof h, "HTTP/1.1 %d %s\r\nContent-Type: application/soap+xml\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n", code, code == 200 ? "OK" : "Bad Request", bl);
	if (hn > 0) send(c->fd, h, (size_t)hn, MSG_NOSIGNAL | MSG_DONTWAIT);
	if (bl) send(c->fd, body, bl, MSG_NOSIGNAL | MSG_DONTWAIT);
	hc_close(c);
}
static void hc_request(struct hc *c)
{
	char *hdr_end = strstr(c->b, "\r\n\r\n"); if (!hdr_end) return;
	size_t hl = (size_t)(hdr_end - c->b) + 4;
	char want[80]; snprintf(want, sizeof want, "POST /%s HTTP/1.", uuid);
	if (strncmp(c->b, want, strlen(want))) { hc_reply(c, 400, NULL); return; }
	long cl = -1;
	for (char *l = strstr(c->b, "\r\n"); l && l < hdr_end; l = strstr(l + 2, "\r\n"))
		if (!strncasecmp(l + 2, "Content-Length:", 15)) { char *e; long v = strtol(l + 17, &e, 10); if (e == l + 17 || v < 0 || v > HTTP_BUF) { hc_reply(c, 400, NULL); return; } cl = v; }
	if (cl < 0 || hl + (size_t)cl > HTTP_BUF) { hc_reply(c, 400, NULL); return; }
	if (c->n < hl + (size_t)cl) return;   /* (the body still coming) */
	c->b[hl + cl] = 0;
	char act[128], id[128]; tag_text(c->b + hl, "Action", act, sizeof act); tag_text(c->b + hl, "MessageID", id, sizeof id);
	if (strcmp(act, "http://schemas.xmlsoap.org/ws/2004/09/transfer/Get") || !id[0] || my_addr()) { hc_reply(c, 400, NULL); return; }
	char body[3000], m[4400], mid[60]; new_msgid(mid, sizeof mid);
	int bn = snprintf(body, sizeof body,
		"<wsx:Metadata xmlns:wsx=\"http://schemas.xmlsoap.org/ws/2004/09/mex\">"
		"<wsx:MetadataSection Dialect=\"http://schemas.xmlsoap.org/ws/2006/02/devprof/ThisDevice\"><wsdp:ThisDevice><wsdp:FriendlyName>%s</wsdp:FriendlyName>"
		"<wsdp:FirmwareVersion>1.0</wsdp:FirmwareVersion><wsdp:SerialNumber>1</wsdp:SerialNumber></wsdp:ThisDevice></wsx:MetadataSection>"
		"<wsx:MetadataSection Dialect=\"http://schemas.xmlsoap.org/ws/2006/02/devprof/ThisModel\"><wsdp:ThisModel><wsdp:Manufacturer>Rudolf OS</wsdp:Manufacturer>"
		"<wsdp:ModelName>Rudolf OS</wsdp:ModelName></wsdp:ThisModel></wsx:MetadataSection>"
		"<wsx:MetadataSection Dialect=\"http://schemas.xmlsoap.org/ws/2006/02/devprof/Relationship\"><wsdp:Relationship Type=\"http://schemas.xmlsoap.org/ws/2006/02/devprof/host\">"
		"<wsdp:Host><wsa:EndpointReference><wsa:Address>urn:uuid:%s</wsa:Address></wsa:EndpointReference><wsdp:Types>pub:Computer</wsdp:Types>"
		"<wsdp:ServiceId>urn:uuid:%s</wsdp:ServiceId><pub:Computer>%s/Workgroup:WORKGROUP</pub:Computer></wsdp:Host></wsdp:Relationship></wsx:MetadataSection></wsx:Metadata>",
		host, uuid, uuid, host);
	if (bn <= 0 || (size_t)bn >= sizeof body) { hc_reply(c, 400, NULL); return; }
	int n = snprintf(m, sizeof m, "<?xml version=\"1.0\" encoding=\"utf-8\"?><soap:Envelope " NS "><soap:Header><wsa:To>http://schemas.xmlsoap.org/ws/2004/08/addressing/role/anonymous</wsa:To>"
		"<wsa:Action>http://schemas.xmlsoap.org/ws/2004/09/transfer/GetResponse</wsa:Action><wsa:MessageID>%s</wsa:MessageID><wsa:RelatesTo>%s</wsa:RelatesTo></soap:Header><soap:Body>%s</soap:Body></soap:Envelope>",
		mid, id, body);
	if (n <= 0 || (size_t)n >= sizeof m) { hc_reply(c, 400, NULL); return; }
	hc_reply(c, 200, m);
}

/* ======================= sockets and confinement ======================= */
static int udp_group(unsigned port, const char *group)
{
	int fd = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0); if (fd < 0) return -1;
	int one = 1, ttl = port == MDNS_PORT ? 255 : 1, loop = 1;
	setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);   /* (rudolf-print, -scan, -shares and -duel ask from these ports too) */
	setsockopt(fd, IPPROTO_IP, IP_PKTINFO, &one, sizeof one);
	struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(port), .sin_addr.s_addr = htonl(INADDR_ANY) };
	if (bind(fd, (struct sockaddr *)&a, sizeof a) < 0) { close(fd); return -1; }
	struct ip_mreqn mr = { .imr_ifindex = (int)ifindex }; inet_pton(AF_INET, group, &mr.imr_multiaddr);
	if (setsockopt(fd, IPPROTO_IP, IP_ADD_MEMBERSHIP, &mr, sizeof mr) < 0) { close(fd); return -1; }
	setsockopt(fd, IPPROTO_IP, IP_MULTICAST_IF, &mr, sizeof mr);
	setsockopt(fd, IPPROTO_IP, IP_MULTICAST_TTL, &ttl, sizeof ttl);
	setsockopt(fd, IPPROTO_IP, IP_MULTICAST_LOOP, &loop, sizeof loop);
	return fd;
}
/* a datagram, with the interface it came in on: only IFACE's, from a private address, kept */
static ssize_t udp_in(int fd, void *b, size_t cap, struct sockaddr_in *from)
{
	char cb[128]; struct iovec v = { b, cap }; struct msghdr mh = { .msg_name = from, .msg_namelen = sizeof *from, .msg_iov = &v, .msg_iovlen = 1, .msg_control = cb, .msg_controllen = sizeof cb };
	ssize_t n = recvmsg(fd, &mh, MSG_DONTWAIT); if (n <= 0) return -1;
	unsigned ix = 0;
	for (struct cmsghdr *c = CMSG_FIRSTHDR(&mh); c; c = CMSG_NXTHDR(&mh, c)) if (c->cmsg_level == IPPROTO_IP && c->cmsg_type == IP_PKTINFO) ix = (unsigned)((struct in_pktinfo *)CMSG_DATA(c))->ipi_ifindex;
	if (ix != ifindex || !private4(from->sin_addr) || (mh.msg_flags & MSG_TRUNC)) return -1;
	return n;
}
static void confine_self(void)
{
	prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
	cf_caps(0);
	/* no file at all, no TCP bind or connect (every socket is bound already) */
	if (cf_landlock(NULL, 0, "", CF_SCOPE_SIGNAL, 1, NULL) < 0) { fprintf(stderr, "rudolf-smbad: Landlock: %s\n", strerror(errno)); _exit(126); }
	static const int ok[] = { SYS_read, SYS_write, SYS_close, SYS_poll, SYS_ppoll, SYS_recvmsg, SYS_recvfrom, SYS_sendto, SYS_sendmsg, SYS_accept4,
		SYS_ioctl, SYS_getrandom, SYS_clock_gettime, SYS_gettimeofday, SYS_rt_sigreturn, SYS_rt_sigprocmask, SYS_exit, SYS_exit_group,
		SYS_brk, SYS_mmap, SYS_munmap, SYS_mremap, SYS_madvise, SYS_fcntl, SYS_restart_syscall, SYS_futex, SYS_newfstatat, SYS_fstat, SYS_lseek, SYS_getpid, SYS_getsockname };
	int m = cf_mode_read(RUDOLFD_CONFINE, "/persist/etc/rudolf-confine");
	const char *t = getenv("RUDOLF_SMBAD_CONFINE"); if (t && *t) m = cf_mode_parse(t);
	if (m != CF_OFF) cf_seccomp(ok, (int)(sizeof ok / sizeof *ok), NULL, 0, 1, m);
}

int main(int argc, char **argv)
{
	if (argc != 3) { fprintf(stderr, "usage: rudolf-smbad IFACE HOST\n"); return 2; }
	if (strlen(argv[1]) >= sizeof ifname || !(ifindex = if_nametoindex(argv[1]))) { fprintf(stderr, "rudolf-smbad: no such network\n"); return 2; }
	snprintf(ifname, sizeof ifname, "%s", argv[1]);
	size_t hl = strlen(argv[2]);
	if (!hl || hl > 15 || strspn(argv[2], "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-") != hl || argv[2][0] == '-' || argv[2][hl - 1] == '-') { fprintf(stderr, "rudolf-smbad: not a computer name\n"); return 2; }
	snprintf(host0, sizeof host0, "%s", argv[2]); snprintf(host, sizeof host, "%s", host0);
	const char *hp = getenv("RUDOLF_SMBAD_HTTP"); if (hp && atoi(hp) > 1024 && atoi(hp) < 65536) http_port = (unsigned)atoi(hp);
	make_uuid();
	{ char s[60]; new_msgid(s, sizeof s); snprintf(seq_id, sizeof seq_id, "%s", s + 9); }
	inst_id = (unsigned long long)time(NULL);
	signal(SIGPIPE, SIG_IGN);
	struct sigaction sa = { .sa_handler = on_term }; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL);
	for (int i = 0; i < HTTP_MAX; i++) hcs[i].fd = -1;
	m4 = udp_group(MDNS_PORT, "224.0.0.251"); w4 = udp_group(WSD_PORT, "239.255.255.250");
	h4 = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
	if (h4 >= 0) {
		int one = 1; setsockopt(h4, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
		if (setsockopt(h4, SOL_SOCKET, SO_BINDTOIFINDEX, &ifindex, sizeof ifindex) < 0)   /* (no privilege needed on Linux 5.7 and later; else the checks at accept hold) */
			fprintf(stderr, "rudolf-smbad: the metadata socket could not be bound to %s (%s): the address checks hold\n", ifname, strerror(errno));
		struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons((uint16_t)http_port), .sin_addr.s_addr = htonl(INADDR_ANY) };
		if (bind(h4, (struct sockaddr *)&a, sizeof a) < 0 || listen(h4, 8) < 0) { close(h4); h4 = -1; }
	}
	if (m4 < 0 && w4 < 0) { fprintf(stderr, "rudolf-smbad: neither 5353 nor 3702 could be listened on: %s\n", strerror(errno)); return 1; }
	confine_self();

	long long next_probe = now_ms() + 50, ann2 = 0, hello2 = 0; int suffix = 1;
	pstate = m4 >= 0 ? 0 : -1; pcount = 0;
	if (w4 >= 0) { wsd_hello(0); hello2 = now_ms() + 1000; }
	while (!quit) {
		long long t = now_ms();
		/* probing: three probes 250 ms apart, then (no conflict) two announcements a second apart */
		if (pstate == 0 && next_probe && t >= next_probe) {
			if (conflict) {
				conflict = 0; pcount = 0;
				if (++suffix > 9) { named = 0; pstate = -1; next_probe = 0; fprintf(stderr, "rudolf-smbad: every name from %s-2 to %s-9 is taken on this network: not announced\n", host0, host0); }
				else { snprintf(host, sizeof host, "%s-%d", host0, suffix); next_probe = t + 250; }
			} else if (pcount < 3) { mdns_probe(); pcount++; next_probe = t + 250; }
			else { pstate = 1; next_probe = 0; mdns_all(0); ann2 = t + 1000; }
		}
		if (ann2 && t >= ann2) { mdns_all(0); ann2 = 0; }
		if (hello2 && t >= hello2) { wsd_hello(0); hello2 = 0; }
		struct pollfd pf[3 + HTTP_MAX]; int np = 0, im = -1, iw = -1, ih = -1;
		if (m4 >= 0) { im = np; pf[np++] = (struct pollfd){ m4, POLLIN, 0 }; }
		if (w4 >= 0) { iw = np; pf[np++] = (struct pollfd){ w4, POLLIN, 0 }; }
		if (h4 >= 0) { ih = np; pf[np++] = (struct pollfd){ h4, POLLIN, 0 }; }
		int base = np; for (int i = 0; i < HTTP_MAX; i++) if (hcs[i].fd >= 0) pf[np++] = (struct pollfd){ hcs[i].fd, POLLIN, 0 };
		int r = poll(pf, (nfds_t)np, 100);
		if (r < 0) { if (errno == EINTR) continue; break; }
		unsigned char b[9001]; struct sockaddr_in from;
		if (im >= 0 && (pf[im].revents & POLLIN)) for (int k = 0; k < 16; k++) { ssize_t n = udp_in(m4, b, 9000, &from); if (n < 0) break; mdns_in(b, (size_t)n, &from); }
		if (iw >= 0 && (pf[iw].revents & POLLIN)) for (int k = 0; k < 16; k++) { ssize_t n = udp_in(w4, b, 9000, &from); if (n < 0) break; wsd_in((char *)b, (size_t)n, &from); }
		if (ih >= 0 && (pf[ih].revents & POLLIN)) for (;;) {
			struct sockaddr_in a; socklen_t al = sizeof a; int c = accept4(h4, (struct sockaddr *)&a, &al, SOCK_CLOEXEC | SOCK_NONBLOCK); if (c < 0) break;
			int slot = -1; for (int i = 0; i < HTTP_MAX; i++) if (hcs[i].fd < 0) { slot = i; break; }
			/* (a private sender, to this network's own address: with the socket bound to the interface and the firewall's smb chain,
			   a connection from another network never gets here; this is the third check) */
			struct sockaddr_in l; socklen_t ll = sizeof l; int mine = !getsockname(c, (struct sockaddr *)&l, &ll) && !my_addr() && l.sin_addr.s_addr == me.s_addr;
			if (slot < 0 || !private4(a.sin_addr) || !mine) { close(c); continue; }
			hcs[slot].fd = c; hcs[slot].n = 0; hcs[slot].t0 = now_ms();
		}
		for (int j = base; j < np; j++) {
			struct hc *c = NULL; for (int i = 0; i < HTTP_MAX; i++) if (hcs[i].fd == pf[j].fd) c = &hcs[i];
			if (!c || !(pf[j].revents & (POLLIN | POLLHUP | POLLERR))) continue;
			ssize_t g = read(c->fd, c->b + c->n, HTTP_BUF - c->n);
			if (g <= 0) { hc_close(c); continue; }
			c->n += (size_t)g; c->b[c->n] = 0;
			if (memchr(c->b, 0, c->n)) { hc_close(c); continue; }   /* (a NUL in a request: not ours) */
			hc_request(c);
			if (c->fd >= 0 && c->n >= HTTP_BUF) hc_reply(c, 400, NULL);
		}
		t = now_ms(); for (int i = 0; i < HTTP_MAX; i++) if (hcs[i].fd >= 0 && t - hcs[i].t0 > 5000) hc_close(&hcs[i]);
	}
	/* sharing stopped: goodbye */
	if (pstate == 1 && named) mdns_all(1);
	if (w4 >= 0) wsd_hello(1);
	return 0;
}
