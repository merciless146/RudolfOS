/* rudolf-unlock - the start-up's step that opens an encrypted RUDOLFDATA (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 4, items
 * 2 to 4). GPL-2.0-or-later.
 *
 * Runs in the initramfs, which is part of the signed kernel, before the base layer and anything of the system exist, so it
 * is its own small static program (the plan's Part 5, item 4: it shares the root helper's rules and the prompt's wording,
 * not its code). It reads the LUKS2 header itself, derives the keyslot's key (Argon2id or PBKDF2-SHA256, as cryptsetup
 * wrote it), merges the anti-forensic stripes, checks the volume key against the header's digest, and maps the volume
 * through dm-crypt with the key in the kernel's keyring (as cryptsetup does: root cannot read it back from the table).
 *
 *   rudolf-unlock probe DEV            exit 0 and the LUKS2 UUID: DEV is a LUKS2 volume labelled RUDOLFDATA; 1 it is not
 *   rudolf-unlock open DEV NAME        asks on the console for the passphrase or the recovery key (as often as it takes) and
 *                                      maps DEV as /dev/mapper/NAME, read-write; the volume key is kept for the handover
 *                                      (HANDOVER below)
 *   rudolf-unlock key DEV NAME FILE    the same with the volume key handed over by the kernel before (FILE: in the initramfs
 *                                      only); FILE is overwritten and removed whether or not it opens DEV. 3: it does not
 *   rudolf-unlock test DEV             the key on standard input (one line) tried against DEV's keyslots, nothing mapped: "slot N"
 *   rudolf-unlock forget               the handover's copy of the key overwritten and removed (before the system starts)
 *   rudolf-unlock tpm-seal DEV         (1.6.4 Part 4, item 5; the running system's encryption helper, as disktpm) the PIN on
 *                                      standard input: a new secret sealed in the TPM to PCR 7 and the PIN; "secret HEX" and
 *                                      "token JSON" on standard output, for keyslot 2 and the header's token (the TPM section below)
 *                                      (1.6.5: 9 where the TPM holds no SHA-256 measurement of Secure Boot: nothing to seal to)
 *   rudolf-unlock tpm-status DEV       {"chip","pin","state":"none|ok|unbound|changed|locked|nochip","left"}
 *   rudolf-unlock test-pin DEV         the PIN on standard input tried through the TPM: "slot 2"
 *
 * HANDOVER: /tmp/rudolf-volkey.cpio, a newc archive holding only etc/rudolf-volkey (the volume key, 0400), passed by the start-
 * up as an extra initramfs to the kernel it hands over to (kexec), so an update or the official recovery system starts with
 * the volume already open and no second prompt. The key handed over is checked against the header's digest before use:
 * a forged one opens nothing.
 *
 * Exit codes: 0 opened (or found), 1 usage or not ours, 2 DEV has no LUKS2 header Rudolf OS can read, 3 the key does not open
 * it, 5 it could not be mapped; the TPM's (test-pin, tpm-seal): 3 a wrong PIN, 4 PCR 7 not as sealed, 6 the TPM's lockout, 7 no
 * PIN set or no TPM answering, 8 the TPM would not seal, 9 PCR 7 not measured in SHA-256. Static, no libraries: SHA-256, PBKDF2, Blake2b and Argon2 (RFC 7693, RFC 9106), AES (FIPS 197)
 * and XTS are written out below, checked by iso/qt/host/unlock164_t.sh against volumes cryptsetup made. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/sysmacros.h>
#include <linux/dm-ioctl.h>
#include <linux/fs.h>
#include <linux/keyctl.h>

typedef uint8_t u8; typedef uint32_t u32; typedef uint64_t u64;
#define HANDOVER "/tmp/rudolf-volkey.cpio"

static void wipe(void *p, size_t n) { explicit_bzero(p, n); }
static void die(int code, const char *fmt, ...)
{
	va_list ap; va_start(ap, fmt); fprintf(stderr, "rudolf-unlock: "); vfprintf(stderr, fmt, ap); fprintf(stderr, "\n"); va_end(ap);
	exit(code);
}

/* ---------------------------------------------------------------- SHA-256, HMAC, PBKDF2 */
typedef struct { u32 h[8]; u64 len; u8 buf[64]; size_t n; } sha256;
static const u32 K256[64] = {
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
	0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
	0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
	0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
	0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2 };
static u32 ror32(u32 x, int c) { return (x >> c) | (x << (32 - c)); }
static void sha_block(sha256 *s, const u8 *p)
{
	u32 w[64], a, b, c, d, e, f, g, h;
	for (int i = 0; i < 16; i++) w[i] = (u32)p[4 * i] << 24 | (u32)p[4 * i + 1] << 16 | (u32)p[4 * i + 2] << 8 | p[4 * i + 3];
	for (int i = 16; i < 64; i++) { u32 s0 = ror32(w[i - 15], 7) ^ ror32(w[i - 15], 18) ^ (w[i - 15] >> 3), s1 = ror32(w[i - 2], 17) ^ ror32(w[i - 2], 19) ^ (w[i - 2] >> 10); w[i] = w[i - 16] + s0 + w[i - 7] + s1; }
	a = s->h[0]; b = s->h[1]; c = s->h[2]; d = s->h[3]; e = s->h[4]; f = s->h[5]; g = s->h[6]; h = s->h[7];
	for (int i = 0; i < 64; i++) {
		u32 t1 = h + (ror32(e, 6) ^ ror32(e, 11) ^ ror32(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i];
		u32 t2 = (ror32(a, 2) ^ ror32(a, 13) ^ ror32(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
		h = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
	}
	s->h[0] += a; s->h[1] += b; s->h[2] += c; s->h[3] += d; s->h[4] += e; s->h[5] += f; s->h[6] += g; s->h[7] += h;
	wipe(w, sizeof w);
}
static void sha_init(sha256 *s) { static const u32 iv[8] = { 0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19 }; memcpy(s->h, iv, sizeof iv); s->len = 0; s->n = 0; }
static void sha_add(sha256 *s, const void *d, size_t n)
{
	const u8 *p = d; s->len += n;
	while (n) { size_t k = 64 - s->n; if (k > n) k = n; memcpy(s->buf + s->n, p, k); s->n += k; p += k; n -= k; if (s->n == 64) { sha_block(s, s->buf); s->n = 0; } }
}
static void sha_end(sha256 *s, u8 out[32])
{
	u64 bits = s->len * 8; u8 one = 0x80, z = 0; sha_add(s, &one, 1); while (s->n != 56) sha_add(s, &z, 1);
	u8 l[8]; for (int i = 0; i < 8; i++) l[i] = (u8)(bits >> (56 - 8 * i)); sha_add(s, l, 8);
	for (int i = 0; i < 8; i++) { out[4 * i] = (u8)(s->h[i] >> 24); out[4 * i + 1] = (u8)(s->h[i] >> 16); out[4 * i + 2] = (u8)(s->h[i] >> 8); out[4 * i + 3] = (u8)s->h[i]; }
	wipe(s, sizeof *s);
}
typedef struct { sha256 in, out; } hmac;
static void hmac_init(hmac *m, const u8 *key, size_t kl)
{
	u8 k[64] = { 0 }, pad[64];
	if (kl > 64) { sha256 t; sha_init(&t); sha_add(&t, key, kl); sha_end(&t, k); } else memcpy(k, key, kl);
	for (int i = 0; i < 64; i++) pad[i] = k[i] ^ 0x36; sha_init(&m->in); sha_add(&m->in, pad, 64);
	for (int i = 0; i < 64; i++) pad[i] = k[i] ^ 0x5c; sha_init(&m->out); sha_add(&m->out, pad, 64);
	wipe(k, sizeof k); wipe(pad, sizeof pad);
}
static void hmac_end(hmac *m, u8 out[32]) { u8 t[32]; sha_end(&m->in, t); sha_add(&m->out, t, 32); sha_end(&m->out, out); wipe(t, sizeof t); }
static void pbkdf2_sha256(const u8 *pw, size_t pl, const u8 *salt, size_t sl, u32 iter, u8 *out, size_t ol)
{
	hmac base; hmac_init(&base, pw, pl);
	for (u32 blk = 1; ol; blk++) {
		u8 u[32], t[32], c[4] = { (u8)(blk >> 24), (u8)(blk >> 16), (u8)(blk >> 8), (u8)blk };
		hmac m = base; sha_add(&m.in, salt, sl); sha_add(&m.in, c, 4); hmac_end(&m, u); memcpy(t, u, 32);
		for (u32 i = 1; i < iter; i++) { m = base; sha_add(&m.in, u, 32); hmac_end(&m, u); for (int j = 0; j < 32; j++) t[j] ^= u[j]; }
		size_t k = ol < 32 ? ol : 32; memcpy(out, t, k); out += k; ol -= k; wipe(u, sizeof u); wipe(t, sizeof t);
	}
	wipe(&base, sizeof base);
}

/* ---------------------------------------------------------------- Blake2b (RFC 7693) and Argon2 (RFC 9106, version 0x13) */
typedef struct { u64 h[8], t; u8 b[128]; size_t c, outlen; } b2b;
static const u64 B2IV[8] = { 0x6a09e667f3bcc908ULL, 0xbb67ae8584caa73bULL, 0x3c6ef372fe94f82bULL, 0xa54ff53a5f1d36f1ULL, 0x510e527fade682d1ULL, 0x9b05688c2b3e6c1fULL, 0x1f83d9abfb41bd6bULL, 0x5be0cd19137e2179ULL };
static const u8 SIGMA[12][16] = {
	{ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15 }, { 14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3 }, { 11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4 },
	{ 7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8 }, { 9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13 }, { 2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9 },
	{ 12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11 }, { 13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10 }, { 6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5 },
	{ 10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0 }, { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15 }, { 14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3 } };
static u64 ror64(u64 x, int c) { return (x >> c) | (x << (64 - c)); }
static u64 ld64(const u8 *p) { u64 v = 0; for (int i = 7; i >= 0; i--) v = v << 8 | p[i]; return v; }
static void st64(u8 *p, u64 v) { for (int i = 0; i < 8; i++) { p[i] = (u8)v; v >>= 8; } }
static void st32(u8 *p, u32 v) { for (int i = 0; i < 4; i++) { p[i] = (u8)v; v >>= 8; } }
static void b2_compress(b2b *s, int last)
{
	u64 v[16], m[16];
	for (int i = 0; i < 8; i++) { v[i] = s->h[i]; v[i + 8] = B2IV[i]; }
	v[12] ^= s->t; if (last) v[14] = ~v[14];
	for (int i = 0; i < 16; i++) m[i] = ld64(s->b + 8 * i);
#define B2G(a, b, c, d, x, y) do { v[a] += v[b] + x; v[d] = ror64(v[d] ^ v[a], 32); v[c] += v[d]; v[b] = ror64(v[b] ^ v[c], 24); \
		v[a] += v[b] + y; v[d] = ror64(v[d] ^ v[a], 16); v[c] += v[d]; v[b] = ror64(v[b] ^ v[c], 63); } while (0)
	for (int r = 0; r < 12; r++) {
		const u8 *z = SIGMA[r];
		B2G(0, 4, 8, 12, m[z[0]], m[z[1]]); B2G(1, 5, 9, 13, m[z[2]], m[z[3]]); B2G(2, 6, 10, 14, m[z[4]], m[z[5]]); B2G(3, 7, 11, 15, m[z[6]], m[z[7]]);
		B2G(0, 5, 10, 15, m[z[8]], m[z[9]]); B2G(1, 6, 11, 12, m[z[10]], m[z[11]]); B2G(2, 7, 8, 13, m[z[12]], m[z[13]]); B2G(3, 4, 9, 14, m[z[14]], m[z[15]]);
	}
	for (int i = 0; i < 8; i++) s->h[i] ^= v[i] ^ v[i + 8];
}
static void b2_init(b2b *s, size_t outlen) { memcpy(s->h, B2IV, sizeof B2IV); s->h[0] ^= 0x01010000ULL ^ outlen; s->t = 0; s->c = 0; s->outlen = outlen; }
static void b2_add(b2b *s, const void *d, size_t n)
{
	const u8 *p = d;
	for (size_t i = 0; i < n; i++) { if (s->c == 128) { s->t += 128; b2_compress(s, 0); s->c = 0; } s->b[s->c++] = p[i]; }
}
static void b2_end(b2b *s, u8 *out)
{
	s->t += s->c; while (s->c < 128) s->b[s->c++] = 0; b2_compress(s, 1);
	u8 full[64]; for (int i = 0; i < 8; i++) st64(full + 8 * i, s->h[i]); memcpy(out, full, s->outlen); wipe(full, sizeof full); wipe(s, sizeof *s);
}
/* H' (RFC 9106, 3.3): the variable-length hash */
static void hprime(u8 *out, u32 outlen, const u8 *in, size_t inlen)
{
	u8 l[4]; st32(l, outlen); b2b s;
	if (outlen <= 64) { b2_init(&s, outlen); b2_add(&s, l, 4); b2_add(&s, in, inlen); b2_end(&s, out); return; }
	u8 v[64]; b2_init(&s, 64); b2_add(&s, l, 4); b2_add(&s, in, inlen); b2_end(&s, v);
	memcpy(out, v, 32); out += 32; u32 left = outlen - 32;
	while (left > 64) { b2_init(&s, 64); b2_add(&s, v, 64); b2_end(&s, v); memcpy(out, v, 32); out += 32; left -= 32; }
	b2_init(&s, left); b2_add(&s, v, 64); b2_end(&s, out); wipe(v, sizeof v);
}
typedef struct { u64 v[128]; } blk;
static u64 fBlaMka(u64 x, u64 y) { return x + y + 2 * (u64)(u32)x * (u64)(u32)y; }
#define AG(a, b, c, d) do { a = fBlaMka(a, b); d = ror64(d ^ a, 32); c = fBlaMka(c, d); b = ror64(b ^ c, 24); \
		a = fBlaMka(a, b); d = ror64(d ^ a, 16); c = fBlaMka(c, d); b = ror64(b ^ c, 63); } while (0)
#define AP(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15) do { AG(v0, v4, v8, v12); AG(v1, v5, v9, v13); AG(v2, v6, v10, v14); AG(v3, v7, v11, v15); \
		AG(v0, v5, v10, v15); AG(v1, v6, v11, v12); AG(v2, v7, v8, v13); AG(v3, v4, v9, v14); } while (0)
/* next = G(prev, ref), or next ^= G(prev, ref) (later passes) */
static void fill_block(const blk *prev, const blk *ref, blk *next, int with_xor)
{
	blk r, t; u64 *v = r.v;
	for (int i = 0; i < 128; i++) r.v[i] = prev->v[i] ^ ref->v[i];
	t = r; if (with_xor) for (int i = 0; i < 128; i++) t.v[i] ^= next->v[i];
	for (int i = 0; i < 8; i++)
		AP(v[16 * i], v[16 * i + 1], v[16 * i + 2], v[16 * i + 3], v[16 * i + 4], v[16 * i + 5], v[16 * i + 6], v[16 * i + 7],
		   v[16 * i + 8], v[16 * i + 9], v[16 * i + 10], v[16 * i + 11], v[16 * i + 12], v[16 * i + 13], v[16 * i + 14], v[16 * i + 15]);
	for (int i = 0; i < 8; i++)
		AP(v[2 * i], v[2 * i + 1], v[2 * i + 16], v[2 * i + 17], v[2 * i + 32], v[2 * i + 33], v[2 * i + 48], v[2 * i + 49],
		   v[2 * i + 64], v[2 * i + 65], v[2 * i + 80], v[2 * i + 81], v[2 * i + 96], v[2 * i + 97], v[2 * i + 112], v[2 * i + 113]);
	for (int i = 0; i < 128; i++) next->v[i] = t.v[i] ^ r.v[i];
}
typedef struct { blk *mem; u32 lanes, lane_len, seg_len, passes, mblocks, type; } a2;
typedef struct { a2 *a; u32 pass, lane, slice; } a2pos;
static u32 a2_index(const a2 *a, u32 pass, u32 slice, u32 index, u32 pr, int same)
{
	u32 area;
	if (pass == 0) {
		if (slice == 0) area = index - 1;
		else if (same) area = slice * a->seg_len + index - 1;
		else area = slice * a->seg_len + (index == 0 ? (u32)-1 : 0);
	} else {
		if (same) area = a->lane_len - a->seg_len + index - 1;
		else area = a->lane_len - a->seg_len + (index == 0 ? (u32)-1 : 0);
	}
	u64 rel = pr; rel = rel * rel >> 32; rel = area - 1 - ((u64)area * rel >> 32);
	u32 start = 0; if (pass) start = slice == 3 ? 0 : (slice + 1) * a->seg_len;
	return (u32)((start + rel) % a->lane_len);
}
static void *a2_segment(void *arg)
{
	a2pos *p = arg; a2 *a = p->a; blk zero, input, addr; memset(&zero, 0, sizeof zero);
	int indep = a->type == 1 || (a->type == 2 && p->pass == 0 && p->slice < 2);
	if (indep) { memset(&input, 0, sizeof input); input.v[0] = p->pass; input.v[1] = p->lane; input.v[2] = p->slice; input.v[3] = a->mblocks; input.v[4] = a->passes; input.v[5] = a->type; }
#define NEXT_ADDR() do { input.v[6]++; fill_block(&zero, &input, &addr, 0); fill_block(&zero, &addr, &addr, 0); } while (0)
	u32 start = 0;
	if (p->pass == 0 && p->slice == 0) { start = 2; if (indep) NEXT_ADDR(); }
	u64 cur = (u64)p->lane * a->lane_len + (u64)p->slice * a->seg_len + start;
	u64 prev = cur % a->lane_len == 0 ? cur + a->lane_len - 1 : cur - 1;
	for (u32 i = start; i < a->seg_len; i++, cur++, prev++) {
		if (cur % a->lane_len == 1) prev = cur - 1;
		u64 pr;
		if (indep) { if (i % 128 == 0) NEXT_ADDR(); pr = addr.v[i % 128]; } else pr = a->mem[prev].v[0];
		u32 rl = (u32)((pr >> 32) % a->lanes); if (p->pass == 0 && p->slice == 0) rl = p->lane;
		u32 ri = a2_index(a, p->pass, p->slice, i, (u32)pr, rl == p->lane);
		fill_block(&a->mem[prev], &a->mem[(u64)a->lane_len * rl + ri], &a->mem[cur], p->pass != 0);
	}
	wipe(&input, sizeof input); wipe(&addr, sizeof addr);
	return NULL;
}
/* Argon2 (type 1: Argon2i, 2: Argon2id), no secret and no associated data, as cryptsetup uses it. 0, or -1 (no memory). */
static int argon2(int type, u32 t, u32 m_kib, u32 p, const u8 *pw, size_t pl, const u8 *salt, size_t sl, u8 *out, u32 ol)
{
	if (!p || p > 255 || t < 1 || m_kib < 8 * p) return -1;
	a2 a = { 0 }; a.lanes = p; a.type = (u32)type; a.passes = t;
	a.mblocks = m_kib / (4 * p) * (4 * p); a.lane_len = a.mblocks / p; a.seg_len = a.lane_len / 4;
	size_t bytes = (size_t)a.mblocks * sizeof(blk);
	a.mem = mmap(NULL, bytes, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); if (a.mem == MAP_FAILED) return -1;
	u8 h0[72], l[4]; b2b s; b2_init(&s, 64);
	u32 hp[6] = { p, ol, m_kib, t, 0x13, (u32)type };
	for (int i = 0; i < 6; i++) { st32(l, hp[i]); b2_add(&s, l, 4); }
	st32(l, (u32)pl); b2_add(&s, l, 4); b2_add(&s, pw, pl); st32(l, (u32)sl); b2_add(&s, l, 4); b2_add(&s, salt, sl);
	st32(l, 0); b2_add(&s, l, 4); b2_add(&s, l, 4); b2_end(&s, h0);
	u8 bb[1024];
	for (u32 ln = 0; ln < p; ln++) for (u32 j = 0; j < 2; j++) {
		st32(h0 + 64, j); st32(h0 + 68, ln); hprime(bb, 1024, h0, 72);
		for (int k = 0; k < 128; k++) a.mem[(u64)ln * a.lane_len + j].v[k] = ld64(bb + 8 * k);
	}
	wipe(h0, sizeof h0);
	a2pos pos[255]; pthread_t th[255];
	for (u32 r = 0; r < t; r++) for (u32 sl4 = 0; sl4 < 4; sl4++) {
		for (u32 ln = 0; ln < p; ln++) { pos[ln] = (a2pos){ &a, r, ln, sl4 }; if (p == 1 || pthread_create(&th[ln], NULL, a2_segment, &pos[ln])) { a2_segment(&pos[ln]); th[ln] = 0; } }
		for (u32 ln = 0; ln < p; ln++) if (th[ln]) pthread_join(th[ln], NULL);
	}
	blk c = a.mem[a.lane_len - 1];
	for (u32 ln = 1; ln < p; ln++) for (int k = 0; k < 128; k++) c.v[k] ^= a.mem[(u64)ln * a.lane_len + a.lane_len - 1].v[k];
	for (int k = 0; k < 128; k++) st64(bb + 8 * k, c.v[k]);
	hprime(out, ol, bb, 1024);
	wipe(bb, sizeof bb); wipe(&c, sizeof c); explicit_bzero(a.mem, bytes); munmap(a.mem, bytes);
	return 0;
}

/* ---------------------------------------------------------------- AES (FIPS 197) and XTS (IEEE 1619), for the keyslot area */
static u8 SB[256], ISB[256];
static u8 xt(u8 x) { return (u8)(x << 1) ^ (x & 0x80 ? 0x1b : 0); }
static u8 gmul(u8 a, u8 b) { u8 r = 0; while (b) { if (b & 1) r ^= a; a = xt(a); b >>= 1; } return r; }
static void aes_tables(void)
{
	if (SB[0]) return;
	u8 p = 1, q = 1;
	do { p = p ^ (u8)(p << 1) ^ (p & 0x80 ? 0x1b : 0); q ^= (u8)(q << 1); q ^= (u8)(q << 2); q ^= (u8)(q << 4); if (q & 0x80) q ^= 0x09;
		u8 x = q ^ (u8)((q << 1) | (q >> 7)) ^ (u8)((q << 2) | (q >> 6)) ^ (u8)((q << 3) | (q >> 5)) ^ (u8)((q << 4) | (q >> 4)); SB[p] = x ^ 0x63; } while (p != 1);
	SB[0] = 0x63; for (int i = 0; i < 256; i++) ISB[SB[i]] = (u8)i;
}
typedef struct { u8 rk[15][16]; int nr; } aes;
static int aes_key(aes *a, const u8 *k, size_t kl)
{
	aes_tables(); int nk = (int)kl / 4; if (kl != 16 && kl != 24 && kl != 32) return -1; a->nr = nk + 6;
	u8 w[60][4]; u8 rc = 1;
	for (int i = 0; i < nk; i++) memcpy(w[i], k + 4 * i, 4);
	for (int i = nk; i < 4 * (a->nr + 1); i++) {
		u8 t[4]; memcpy(t, w[i - 1], 4);
		if (i % nk == 0) { u8 x = t[0]; t[0] = SB[t[1]] ^ rc; t[1] = SB[t[2]]; t[2] = SB[t[3]]; t[3] = SB[x]; rc = xt(rc); }
		else if (nk > 6 && i % nk == 4) for (int j = 0; j < 4; j++) t[j] = SB[t[j]];
		for (int j = 0; j < 4; j++) w[i][j] = w[i - nk][j] ^ t[j];
	}
	for (int r = 0; r <= a->nr; r++) for (int c = 0; c < 4; c++) memcpy(a->rk[r] + 4 * c, w[4 * r + c], 4);
	wipe(w, sizeof w); return 0;
}
static void aes_enc(const aes *a, u8 s[16])
{
	for (int i = 0; i < 16; i++) s[i] ^= a->rk[0][i];
	for (int r = 1; r <= a->nr; r++) {
		u8 t[16]; for (int i = 0; i < 16; i++) t[i] = SB[s[(i + 4 * (i % 4)) % 16]];   /* SubBytes and ShiftRows */
		if (r != a->nr) for (int c = 0; c < 4; c++) { u8 *x = t + 4 * c, a0 = x[0], a1 = x[1], a2_ = x[2], a3 = x[3];
			x[0] = xt(a0) ^ xt(a1) ^ a1 ^ a2_ ^ a3; x[1] = a0 ^ xt(a1) ^ xt(a2_) ^ a2_ ^ a3; x[2] = a0 ^ a1 ^ xt(a2_) ^ xt(a3) ^ a3; x[3] = xt(a0) ^ a0 ^ a1 ^ a2_ ^ xt(a3); }
		for (int i = 0; i < 16; i++) s[i] = t[i] ^ a->rk[r][i];
	}
}
static void aes_dec(const aes *a, u8 s[16])
{
	for (int i = 0; i < 16; i++) s[i] ^= a->rk[a->nr][i];
	for (int r = a->nr - 1; r >= 0; r--) {
		u8 t[16]; for (int i = 0; i < 16; i++) t[(i + 4 * (i % 4)) % 16] = ISB[s[i]];   /* InvShiftRows and InvSubBytes */
		for (int i = 0; i < 16; i++) t[i] ^= a->rk[r][i];
		if (r) for (int c = 0; c < 4; c++) { u8 *x = t + 4 * c, a0 = x[0], a1 = x[1], a2_ = x[2], a3 = x[3];
			x[0] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2_, 13) ^ gmul(a3, 9); x[1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2_, 11) ^ gmul(a3, 13);
			x[2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2_, 14) ^ gmul(a3, 11); x[3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2_, 9) ^ gmul(a3, 14); }
		memcpy(s, t, 16);
	}
}
/* aes-xts-plain64, 512-byte sectors numbered from 0 at the area's start (cryptsetup's keyslot area) */
static int xts_decrypt(const u8 *key, size_t kl, u8 *buf, size_t n)
{
	aes k1, k2; if (aes_key(&k1, key, kl / 2) || aes_key(&k2, key + kl / 2, kl / 2)) return -1;
	for (size_t sec = 0; sec * 512 < n; sec++) {
		u8 tw[16] = { 0 }; u64 sn = sec; for (int i = 0; i < 8; i++) { tw[i] = (u8)sn; sn >>= 8; } aes_enc(&k2, tw);
		for (size_t b = 0; b < 512 && sec * 512 + b < n; b += 16) {
			u8 *x = buf + sec * 512 + b;
			for (int i = 0; i < 16; i++) x[i] ^= tw[i]; aes_dec(&k1, x); for (int i = 0; i < 16; i++) x[i] ^= tw[i];
			u8 carry = 0; for (int i = 0; i < 16; i++) { u8 nc = tw[i] >> 7; tw[i] = (u8)(tw[i] << 1) | carry; carry = nc; } if (carry) tw[0] ^= 0x87;
		}
	}
	wipe(&k1, sizeof k1); wipe(&k2, sizeof k2); return 0;
}

/* ---------------------------------------------------------------- a small JSON reader, for the header's JSON area */
typedef struct jn { int t; const char *s; size_t n; struct jn *kid, *next; const char *key; size_t kn; } jn;   /* t: 's' 'n' 'o' 'a' 'b' 'z' */
static jn pool[4096]; static int npool;
static const char *jp;
static void jws(void) { while (*jp == ' ' || *jp == '\n' || *jp == '\t' || *jp == '\r') jp++; }
static jn *jval(int depth);
static jn *jnew(int t) { if (npool >= (int)(sizeof pool / sizeof *pool)) return NULL; jn *n = &pool[npool++]; memset(n, 0, sizeof *n); n->t = t; return n; }
static int jstr(const char **s, size_t *n)
{
	if (*jp != '"') return -1; jp++; *s = jp;
	while (*jp && *jp != '"') { if (*jp == '\\') { if (jp[1] == 'u' || !jp[1]) return -1; jp++; } jp++; }
	if (*jp != '"') return -1; *n = (size_t)(jp - *s); jp++; return 0;
}
static jn *jval(int depth)
{
	if (depth > 16) return NULL; jws(); jn *n;
	if (*jp == '{' || *jp == '[') {
		int obj = *jp == '{'; jp++; n = jnew(obj ? 'o' : 'a'); if (!n) return NULL; jn **tail = &n->kid; jws();
		if (*jp == (obj ? '}' : ']')) { jp++; return n; }
		for (;;) {
			const char *k = NULL; size_t kn = 0; jws();
			if (obj) { if (jstr(&k, &kn)) return NULL; jws(); if (*jp++ != ':') return NULL; }
			jn *c = jval(depth + 1); if (!c) return NULL; c->key = k; c->kn = kn; *tail = c; tail = &c->next; jws();
			if (*jp == ',') { jp++; continue; }
			if (*jp == (obj ? '}' : ']')) { jp++; return n; }
			return NULL;
		}
	}
	if (*jp == '"') { n = jnew('s'); if (!n || jstr(&n->s, &n->n)) return NULL; return n; }
	if ((*jp >= '0' && *jp <= '9') || *jp == '-') { n = jnew('n'); if (!n) return NULL; n->s = jp; while ((*jp >= '0' && *jp <= '9') || *jp == '-' || *jp == '.' || *jp == 'e' || *jp == 'E' || *jp == '+') jp++; n->n = (size_t)(jp - n->s); return n; }
	if (!strncmp(jp, "true", 4) || !strncmp(jp, "false", 5)) { n = jnew('b'); if (!n) return NULL; n->s = jp; n->n = *jp == 't' ? 4 : 5; jp += n->n; return n; }
	if (!strncmp(jp, "null", 4)) { n = jnew('z'); if (!n) return NULL; jp += 4; return n; }
	return NULL;
}
static jn *jget(const jn *o, const char *k) { if (!o || (o->t != 'o')) return NULL; size_t kl = strlen(k); for (jn *c = o->kid; c; c = c->next) if (c->kn == kl && !memcmp(c->key, k, kl)) return c; return NULL; }
static int jis(const jn *n, const char *v) { return n && n->t == 's' && n->n == strlen(v) && !memcmp(n->s, v, n->n); }
static int jnum(const jn *n, u64 *out)   /* a number, or a string of digits (LUKS2 writes the large ones as strings) */
{
	if (!n || (n->t != 'n' && n->t != 's') || !n->n || n->n > 19) return -1; u64 v = 0;
	for (size_t i = 0; i < n->n; i++) { if (n->s[i] < '0' || n->s[i] > '9') return -1; v = v * 10 + (u64)(n->s[i] - '0'); }
	*out = v; return 0;
}
static int jcpy(const jn *n, char *out, size_t on) { if (!n || n->t != 's' || n->n >= on) return -1; memcpy(out, n->s, n->n); out[n->n] = 0; return 0; }
static int b64(const jn *n, u8 *out, size_t on, size_t *got)
{
	if (!n || n->t != 's') return -1; u32 acc = 0; int bits = 0; size_t w = 0;
	for (size_t i = 0; i < n->n; i++) {
		char c = n->s[i]; int v;
		if (c >= 'A' && c <= 'Z') v = c - 'A'; else if (c >= 'a' && c <= 'z') v = c - 'a' + 26; else if (c >= '0' && c <= '9') v = c - '0' + 52;
		else if (c == '+') v = 62; else if (c == '/') v = 63; else if (c == '=') break; else if (c == '\\') continue; else return -1;
		acc = acc << 6 | (u32)v; bits += 6; if (bits >= 8) { bits -= 8; if (w >= on) return -1; out[w++] = (u8)(acc >> bits); }
	}
	*got = w; return 0;
}

/* ---------------------------------------------------------------- the LUKS2 header */
static int fd = -1; static u64 devsize; static char uuid[40], label[49]; static char *json; static jn *root;
static u64 rd_be64(const u8 *p) { u64 v = 0; for (int i = 0; i < 8; i++) v = v << 8 | p[i]; return v; }
/* the binary header at OFF and its JSON area, checked by their SHA-256; its sequence number, or -1 */
static long long hdr_at(u64 off, char **jout, u64 *hsize)
{
	u8 h[4096]; if (pread(fd, h, sizeof h, (off_t)off) != (ssize_t)sizeof h) return -1;
	if (memcmp(h, off ? "SKUL\xba\xbe" : "LUKS\xba\xbe", 6) || h[6] != 0 || h[7] != 2) return -1;
	u64 hs = rd_be64(h + 8); if (hs < 16384 || hs > 4194304 || hs % 4096 || rd_be64(h + 256) != off) return -1;
	if (strncmp((char *)h + 72, "sha256", 32)) return -1;
	u8 *all = malloc(hs + 1); if (!all) return -1;
	if (pread(fd, all, hs, (off_t)off) != (ssize_t)hs) { free(all); return -1; }
	u8 want[32], got[32]; memcpy(want, all + 448, 32); memset(all + 448, 0, 64);
	sha256 s; sha_init(&s); sha_add(&s, all, hs); sha_end(&s, got);
	if (memcmp(want, got, 32)) { free(all); return -1; }
	all[hs] = 0; *jout = (char *)all; *hsize = hs; return (long long)rd_be64(h + 16);
}
static int load_header(const char *dev, int rw)
{
	fd = open(dev, (rw ? O_RDWR : O_RDONLY) | O_CLOEXEC); if (fd < 0) return 2;
	if (ioctl(fd, BLKGETSIZE64, &devsize)) { struct stat st; if (fstat(fd, &st) || !S_ISREG(st.st_mode)) return 2; devsize = (u64)st.st_size; }
	char *j1 = NULL, *j2 = NULL; u64 hs = 0, hs2 = 0; long long q1 = hdr_at(0, &j1, &hs), q2 = -1;
	/* the second copy: right after the first, or (the first unreadable) at one of the places LUKS2 allows */
	if (q1 >= 0) q2 = hdr_at(hs, &j2, &hs2);
	else for (u64 o = 16384; o <= 4194304 && q2 < 0; o *= 2) q2 = hdr_at(o, &j2, &hs2);
	char *j = q1 >= q2 ? j1 : j2; if (q1 < 0 && q2 < 0) return 2;
	if (j == j1) free(j2); else free(j1);
	u8 *b = (u8 *)j; memcpy(label, b + 24, 48); label[48] = 0; memcpy(uuid, b + 168, 39); uuid[39] = 0;
	json = j; jp = json + 4096; npool = 0; root = jval(0); if (!root || root->t != 'o') return 2;
	return 0;
}

/* ---------------------------------------------------------------- the key */
typedef struct { u8 key[128]; size_t kl; int slot; } vkey;
/* VK is the volume key: the header's digest of it, for keyslot SLOT's digest (NULL: any digest of segment 0) */
static int digest_ok(const u8 *vk, size_t kl, const char *slot)
{
	jn *ds = jget(root, "digests"); if (!ds) return 0;
	for (jn *d = ds->kid; d; d = d->next) {
		jn *ks = jget(d, "keyslots"); int hit = !slot; for (jn *k = ks ? ks->kid : NULL; k; k = k->next) if (slot && jis(k, slot)) hit = 1;
		jn *sg = jget(d, "segments"); int s0 = 0; for (jn *k = sg ? sg->kid : NULL; k; k = k->next) if (jis(k, "0")) s0 = 1;
		if (!hit || !s0 || !jis(jget(d, "type"), "pbkdf2") || !jis(jget(d, "hash"), "sha256")) continue;
		u8 salt[128], want[64], got[64]; size_t sl, wl; u64 it;
		if (b64(jget(d, "salt"), salt, sizeof salt, &sl) || b64(jget(d, "digest"), want, sizeof want, &wl) || jnum(jget(d, "iterations"), &it) || !it || it > 100000000 || !wl) continue;
		pbkdf2_sha256(vk, kl, salt, sl, (u32)it, got, wl);
		u8 diff = 0; for (size_t i = 0; i < wl; i++) diff |= (u8)(got[i] ^ want[i]); wipe(got, sizeof got);
		if (!diff) return 1;
	}
	return 0;
}
/* the anti-forensic merge (cryptsetup's af.c, hash sha256) */
static void af_diffuse(u8 *buf, size_t size)
{
	size_t blocks = size / 32, pad = size % 32; u8 d[32];
	for (size_t i = 0; i <= blocks; i++) {
		size_t len = i < blocks ? 32 : pad; if (!len) break;
		u8 iv[4] = { (u8)(i >> 24), (u8)(i >> 16), (u8)(i >> 8), (u8)i };
		sha256 s; sha_init(&s); sha_add(&s, iv, 4); sha_add(&s, buf + 32 * i, len); sha_end(&s, d); memcpy(buf + 32 * i, d, len);
	}
	wipe(d, sizeof d);
}
/* keyslot SLOT (its JSON name) opened with PW: the volume key in V. 0, 3 not this key, 2 a keyslot Rudolf OS cannot read */
static int try_slot(jn *ks, const char *pw, size_t pl, vkey *v)
{
	if (!jis(jget(ks, "type"), "luks2")) return 2;
	jn *ar = jget(ks, "area"), *kd = jget(ks, "kdf"), *af = jget(ks, "af");
	u64 off, asz, aks, ks_size, stripes;
	if (!ar || !kd || !af || !jis(jget(ar, "type"), "raw") || !jis(jget(ar, "encryption"), "aes-xts-plain64") || jnum(jget(ar, "offset"), &off) || jnum(jget(ar, "size"), &asz)
	    || jnum(jget(ar, "key_size"), &aks) || jnum(jget(ks, "key_size"), &ks_size) || !jis(jget(af, "type"), "luks1") || !jis(jget(af, "hash"), "sha256")
	    || jnum(jget(af, "stripes"), &stripes)) return 2;
	if ((aks != 32 && aks != 64) || !ks_size || ks_size > sizeof v->key || stripes < 1 || stripes > 4000) return 2;
	u64 need = (ks_size * stripes + 511) / 512 * 512; if (need > asz || off + need > devsize) return 2;
	u8 salt[128], dk[64]; size_t sl;
	if (b64(jget(kd, "salt"), salt, sizeof salt, &sl)) return 2;
	if (jis(jget(kd, "type"), "argon2id") || jis(jget(kd, "type"), "argon2i")) {
		u64 t, m, c; if (jnum(jget(kd, "time"), &t) || jnum(jget(kd, "memory"), &m) || jnum(jget(kd, "cpus"), &c) || !t || t > 1000 || m > 4194304 || !c || c > 64) return 2;
		if (argon2(jis(jget(kd, "type"), "argon2id") ? 2 : 1, (u32)t, (u32)m, (u32)c, (const u8 *)pw, pl, salt, sl, dk, (u32)aks)) return 2;
	} else if (jis(jget(kd, "type"), "pbkdf2") && jis(jget(kd, "hash"), "sha256")) {
		u64 it; if (jnum(jget(kd, "iterations"), &it) || !it || it > 100000000) return 2;
		pbkdf2_sha256((const u8 *)pw, pl, salt, sl, (u32)it, dk, aks);
	} else return 2;
	u8 *area = malloc(need); if (!area) { wipe(dk, sizeof dk); return 2; }
	if (pread(fd, area, need, (off_t)off) != (ssize_t)need) { free(area); wipe(dk, sizeof dk); return 2; }
	xts_decrypt(dk, aks, area, need); wipe(dk, sizeof dk);
	u8 b[128] = { 0 };
	for (u64 i = 0; i + 1 < stripes; i++) { for (u64 j = 0; j < ks_size; j++) b[j] ^= area[i * ks_size + j]; af_diffuse(b, ks_size); }
	for (u64 j = 0; j < ks_size; j++) b[j] ^= area[(stripes - 1) * ks_size + j];
	explicit_bzero(area, need); free(area);
	char nm[8]; snprintf(nm, sizeof nm, "%.*s", (int)(ks->kn < 7 ? ks->kn : 7), ks->key);
	if (!digest_ok(b, ks_size, nm)) { wipe(b, sizeof b); return 3; }
	memcpy(v->key, b, ks_size); v->kl = ks_size; v->slot = atoi(nm); wipe(b, sizeof b); return 0;
}
/* the key tried against the keyslots: PREFER first (-1 none), then the others. 0 opened, 3 no keyslot takes it, 2 none readable */
static int try_key(const char *pw, size_t pl, int prefer, vkey *v)
{
	jn *kss = jget(root, "keyslots"); if (!kss) return 2; int readable = 0;
	for (int pass = 0; pass < 2; pass++) for (jn *k = kss->kid; k; k = k->next) {
		char nm[8]; snprintf(nm, sizeof nm, "%.*s", (int)(k->kn < 7 ? k->kn : 7), k->key); int is = atoi(nm) == prefer;
		if ((pass == 0) != is) continue;
		int r = try_slot(k, pw, pl, v); if (r == 0) return 0; if (r == 3) readable = 1;
	}
	return readable ? 3 : 2;
}
/* a recovery key typed with or without its dashes and spaces: written as the installer wrote it (8 groups of 6) */
static int recovery_form(char *k, size_t kn)
{
	char d[64]; size_t n = 0;
	for (const char *c = k; *c; c++) { if (*c == ' ' || *c == '-') continue; if (*c < '0' || *c > '9' || n >= 48) { wipe(d, sizeof d); return 0; } d[n++] = *c; }
	if (n != 48) { wipe(d, sizeof d); return 0; }
	size_t w = 0; for (size_t i = 0; i < 48 && w + 2 < kn; i++) { if (i && i % 6 == 0) k[w++] = '-'; k[w++] = d[i]; } k[w] = 0; wipe(d, sizeof d);
	return 1;
}

/* ---------------------------------------------------------------- the mapping */
static int dm_ioctl(int ctl, unsigned long req, struct dm_ioctl *io, const char *name, const char *u, size_t total)
{
	io->version[0] = 4; io->version[1] = 0; io->version[2] = 0; io->data_size = (u32)total; io->data_start = sizeof *io;
	snprintf(io->name, sizeof io->name, "%s", name); if (u) snprintf(io->uuid, sizeof io->uuid, "%s", u);
	return ioctl(ctl, req, io);
}
static long add_key_sys(const char *type, const char *desc, const void *p, size_t n, int ring) { return syscall(SYS_add_key, type, desc, p, n, ring); }
static int map_volume(const char *dev, const char *name, const vkey *v)
{
	(void)dev;   /* (the volume is the one load_header opened: fd) */
	jn *seg = jget(jget(root, "segments"), "0"); u64 off, iv = 0, ss = 512, size;
	char enc[64]; if (!seg || !jis(jget(seg, "type"), "crypt") || jnum(jget(seg, "offset"), &off) || jcpy(jget(seg, "encryption"), enc, sizeof enc)) return 5;
	for (char *c = enc; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= '0' && *c <= '9') || *c == '-' || *c == ':')) return 5;
	if (jget(seg, "iv_tweak") && jnum(jget(seg, "iv_tweak"), &iv)) return 5;
	if (jget(seg, "sector_size") && jnum(jget(seg, "sector_size"), &ss)) return 5;
	if (ss != 512 && ss != 1024 && ss != 2048 && ss != 4096) return 5;
	if (jget(seg, "integrity")) return 5;   /* (an integrity-protected volume is not one Rudolf OS makes) */
	if (jis(jget(seg, "size"), "dynamic")) { if (off >= devsize) return 5; size = (devsize - off) / ss * ss; }
	else if (jnum(jget(seg, "size"), &size) || off + size > devsize) return 5;
	struct stat st; if (fstat(fd, &st)) return 5;
	dev_t bd = S_ISBLK(st.st_mode) ? st.st_rdev : 0; if (!bd) return 5;
	char u[129], nodash[40], desc[96], keyarg[200]; size_t w = 0;
	for (char *c = uuid; *c && w < sizeof nodash - 1; c++) if (*c != '-') nodash[w++] = *c; nodash[w] = 0;
	snprintf(u, sizeof u, "CRYPT-LUKS2-%s-%s", nodash, name);
	snprintf(desc, sizeof desc, "cryptsetup:%s-d0", uuid);
	/* the key in the kernel's keyring (logon: never readable from user space), else (no keyring in this kernel) in the table */
	long serial = add_key_sys("logon", desc, v->key, v->kl, KEY_SPEC_THREAD_KEYRING);
	if (serial > 0) snprintf(keyarg, sizeof keyarg, ":%zu:logon:%s", v->kl, desc);
	else { size_t o = 0; for (size_t i = 0; i < v->kl; i++) o += (size_t)snprintf(keyarg + o, sizeof keyarg - o, "%02x", v->key[i]); }
	int ctl = open("/dev/mapper/control", O_RDWR | O_CLOEXEC); if (ctl < 0) { wipe(keyarg, sizeof keyarg); return 5; }
	union { struct dm_ioctl io; char b[16384]; } m; memset(&m, 0, sizeof m);
	if (dm_ioctl(ctl, DM_DEV_CREATE, &m.io, name, u, sizeof m.io)) { int e = errno; close(ctl); wipe(keyarg, sizeof keyarg); fprintf(stderr, "rudolf-unlock: the mapping %s could not be made (%s)\n", name, strerror(e)); return 5; }
	dev_t md = (dev_t)m.io.dev;
	memset(&m, 0, sizeof m); m.io.target_count = 1;
	struct dm_target_spec *sp = (struct dm_target_spec *)(m.b + sizeof m.io);
	sp->sector_start = 0; sp->length = size / 512; snprintf(sp->target_type, sizeof sp->target_type, "crypt");
	char *params = (char *)(sp + 1);
	int pn = snprintf(params, sizeof m.b - sizeof m.io - sizeof *sp, "%s %s %llu %u:%u %llu%s", enc, keyarg, (unsigned long long)iv, major(bd), minor(bd), (unsigned long long)(off / 512),
		ss != 512 ? (ss == 4096 ? " 1 sector_size:4096" : ss == 2048 ? " 1 sector_size:2048" : " 1 sector_size:1024") : "");
	wipe(keyarg, sizeof keyarg);
	size_t total = sizeof m.io + sizeof *sp + (size_t)pn + 1; total = (total + 7) & ~(size_t)7; sp->next = (u32)(total - sizeof m.io);
	int r = dm_ioctl(ctl, DM_TABLE_LOAD, &m.io, name, NULL, total);
	explicit_bzero(&m, sizeof m);
	if (!r) { memset(&m, 0, sizeof m); r = dm_ioctl(ctl, DM_DEV_SUSPEND, &m.io, name, NULL, sizeof m.io); }
	if (serial > 0) syscall(SYS_keyctl, KEYCTL_UNLINK, serial, KEY_SPEC_THREAD_KEYRING);
	if (r) { int e = errno; memset(&m, 0, sizeof m); dm_ioctl(ctl, DM_DEV_REMOVE, &m.io, name, NULL, sizeof m.io); close(ctl); fprintf(stderr, "rudolf-unlock: the mapping %s could not be loaded (%s)\n", name, strerror(e)); return 5; }
	close(ctl);
	char node[128]; snprintf(node, sizeof node, "/dev/mapper/%s", name); mkdir("/dev/mapper", 0755);
	if (access(node, F_OK)) mknod(node, S_IFBLK | 0600, md);
	return 0;
}

/* ---------------------------------------------------------------- the handover */
static void cpio_hdr(FILE *f, const char *name, u32 mode, u32 size)
{
	fprintf(f, "070701%08X%08X%08X%08X%08X%08X%08X%08X%08X%08X%08X%08X%08X", 0x4252u, mode, 0u, 0u, 1u, 0u, size, 0u, 0u, 0u, 0u, (u32)strlen(name) + 1, 0u);
	fwrite(name, 1, strlen(name) + 1, f); size_t h = 110 + strlen(name) + 1; while (h % 4) { fputc(0, f); h++; }
}
static void keep_for_handover(const vkey *v)
{
	mode_t um = umask(077); unlink(HANDOVER); FILE *f = fopen(HANDOVER, "wxe"); umask(um); if (!f) return;
	cpio_hdr(f, "etc/rudolf-volkey", 0100400, (u32)v->kl); fwrite(v->key, 1, v->kl, f); for (size_t p = v->kl; p % 4; p++) fputc(0, f);
	cpio_hdr(f, "TRAILER!!!", 0, 0); long n = ftell(f); while (n % 512) { fputc(0, f); n++; }
	fclose(f);
}
static void forget_file(const char *path)
{
	int f = open(path, O_WRONLY | O_CLOEXEC | O_NOFOLLOW); if (f >= 0) { struct stat st; if (!fstat(f, &st) && S_ISREG(st.st_mode)) { char z[4096] = { 0 }; for (off_t o = 0; o < st.st_size; o += (off_t)sizeof z) if (pwrite(f, z, sizeof z, o) < 0) break; fsync(f); } close(f); }
	unlink(path);
}

/* ---------------------------------------------------------------- the TPM with a PIN (1.6.4, docs/plan-1.6.4.md Part 4, item 5)
 * A choice made after setup (Settings › Security › Drive encryption, through the one encryption helper, rudolfd-crypt.inc), off
 * by default. A random 32-byte secret is sealed in the TPM (a keyed-hash object under the owner hierarchy's storage key, the
 * TCG's ECC P-256 template, made from the TPM's seed each time: nothing is kept in the TPM) whose policy is PCR 7 as it was
 * when the PIN was set, then the PIN (PolicyPCR, PolicyAuthValue): Secure Boot on, its keys and its revocation list. Rudolf
 * OS's own signed updates change none of these, so they never ask again. The secret, written as 64 hex digits, opens keyslot 2
 * of the volume (PBKDF2 at cryptsetup's least: it is 256 random bits, nothing to stretch); the passphrase (keyslot 0) and the
 * recovery key (keyslot 1) are kept and always accepted. What the TPM gave back (its TPM2B_PRIVATE and TPM2B_PUBLIC: only this
 * TPM can open them) is kept in the volume's own header, a LUKS2 token of type "rudolf-tpm2" that names keyslot 2.
 * The object is not noDA, so every wrong PIN counts toward the TPM's own dictionary-attack lockout; its authValue is
 * SHA-256 of "rudolf-os disk pin", the volume's UUID and the PIN, and is never sent: the Unseal is authorized by an HMAC
 * (an unbound, unsalted policy session). Not done here (1.6.5's, with the signed PCR 11 policy): an encrypted session, which
 * would keep the secret off the wires to a discrete TPM chip (firmware TPMs, AMD's and Intel's, have no such wires).
 * A PIN is 6 to 12 digits. At the prompt, anything else typed is taken as the passphrase or the recovery key; a PIN the TPM
 * refuses that is 8 digits or more is tried as a passphrase too (a passphrase may be all digits). */
#include <poll.h>
#include <sys/random.h>
#ifdef UNLOCK_TEST
#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#endif
#define TPM_DEV "/dev/tpmrm0"
#define TPM_TOKEN "rudolf-tpm2"
#define TPM_SLOT 2
#define PIN_MIN 6
#define PIN_MAX 12
static int tpm_fd = -1;
static int tpm_open(void)
{
	if (tpm_fd >= 0) return 0;
#ifdef UNLOCK_TEST
	/* (host tests only: swtpm's TCP server, or another device; a release is built without these) */
	const char *t = getenv("RUDOLF_TPM_TCP");
	if (t && *t) {
		char h[64]; snprintf(h, sizeof h, "%s", t); char *c = strrchr(h, ':'); if (!c) return -1; *c = 0;
		struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons((uint16_t)atoi(c + 1)) }; inet_pton(AF_INET, h, &a.sin_addr);
		int s = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0); if (s < 0 || connect(s, (struct sockaddr *)&a, sizeof a)) { if (s >= 0) close(s); return -1; }
		tpm_fd = s; return 0;
	}
	const char *d = getenv("RUDOLF_TPM_DEV"); if (d && *d) { tpm_fd = open(d, O_RDWR | O_CLOEXEC); return tpm_fd < 0 ? -1 : 0; }
#endif
	/* (at the start the TPM's driver may still be probing: up to a second for its device) */
	for (int i = 0; i < 20; i++) {
		tpm_fd = open(TPM_DEV, O_RDWR | O_CLOEXEC); if (tpm_fd >= 0) return 0;
		if (errno != ENOENT && errno != ENXIO && errno != ENODEV) return -1;
		if (access("/sys/class/tpm", F_OK) && i > 1) return -1;
		struct timespec ts = { 0, 50000000 }; nanosleep(&ts, NULL);
	}
	return -1;
}
typedef struct { u8 b[4096]; size_t n; int bad; } tb;
static void t8(tb *b, u8 v) { if (b->n + 1 > sizeof b->b) { b->bad = 1; return; } b->b[b->n++] = v; }
static void t16(tb *b, uint16_t v) { t8(b, (u8)(v >> 8)); t8(b, (u8)v); }
static void t32(tb *b, u32 v) { t16(b, (uint16_t)(v >> 16)); t16(b, (uint16_t)v); }
static void tbytes(tb *b, const void *p, size_t n) { if (b->n + n > sizeof b->b) { b->bad = 1; return; } memcpy(b->b + b->n, p, n); b->n += n; }
static void t2b(tb *b, const void *p, size_t n) { t16(b, (uint16_t)n); tbytes(b, p, n); }
typedef struct { const u8 *p; size_t n, i; int bad; } tr;
static u8 g8(tr *r) { if (r->i + 1 > r->n) { r->bad = 1; return 0; } return r->p[r->i++]; }
static uint16_t g16(tr *r) { uint16_t a = g8(r); return (uint16_t)(a << 8 | g8(r)); }
static u32 g32(tr *r) { u32 a = g16(r); return a << 16 | g16(r); }
static const u8 *g2b(tr *r, uint16_t *len) { *len = g16(r); if (r->bad || r->i + *len > r->n) { r->bad = 1; return NULL; } const u8 *q = r->p + r->i; r->i += *len; return q; }
#define ST_NO_SESSIONS 0x8001
#define ST_SESSIONS 0x8002
#define CC_CreatePrimary 0x131
#define CC_Create 0x153
#define CC_Load 0x157
#define CC_Unseal 0x15E
#define CC_FlushContext 0x165
#define CC_StartAuthSession 0x176
#define CC_GetCapability 0x17A
#define CC_PCR_Read 0x17E
#define CC_PolicyPCR 0x17F
#define CC_PolicyAuthValue 0x16B
#define CC_PolicyGetDigest 0x189
#define RH_OWNER 0x40000001u
#define RH_NULL 0x40000007u
#define RS_PW 0x40000009u
#define SE_POLICY 0x01
#define SE_TRIAL 0x03
/* the TPM's answers that matter here (format-one codes carry the session's or handle's number: compared without it) */
#define RC_LOCKOUT 0x921u
static int rc1(u32 rc, u32 num) { return (rc & 0x80) && (rc & 0x3F) == (num & 0x3F); }
#define RC_AUTH_FAIL 0x08E
#define RC_POLICY_FAIL 0x09D
#define RC_BAD_AUTH 0x0A2
static const u8 PCR7SEL[3] = { 0x80, 0x00, 0x00 };   /* PCR 7 alone, as a TPMS_PCR_SELECTION's three bytes */
static long tpm_cmd1(uint16_t tag, u32 cc, const tb *body, int nh, u32 *hout, tr *r, u8 *ans, size_t ansz);
/* one command, asked again while the TPM says it could not start it yet (RETRY, YIELDED, TESTING: a TSS does the same) */
static long tpm_cmd(uint16_t tag, u32 cc, const tb *body, int nh, u32 *hout, tr *r, u8 *ans, size_t ansz)
{
	for (int i = 0;; i++) {
		long rc = tpm_cmd1(tag, cc, body, nh, hout, r, ans, ansz);
		if ((rc != 0x922 && rc != 0x908 && rc != 0x90A) || i >= 50) return rc;
		struct timespec ts = { 0, 20000000 }; nanosleep(&ts, NULL);
	}
}
static long tpm_cmd1(uint16_t tag, u32 cc, const tb *body, int nh, u32 *hout, tr *r, u8 *ans, size_t ansz)
{
	tb c = { .n = 0 }; t16(&c, tag); t32(&c, 0); t32(&c, cc); tbytes(&c, body->b, body->n); if (c.bad || body->bad) return -1;
	u32 L = (u32)c.n; c.b[2] = (u8)(L >> 24); c.b[3] = (u8)(L >> 16); c.b[4] = (u8)(L >> 8); c.b[5] = (u8)L;
	ssize_t w = write(tpm_fd, c.b, c.n); explicit_bzero(&c, sizeof c); if (w != (ssize_t)L) return -1;
	size_t got = 0; ssize_t k;
	while (got < 10 || got < (size_t)((u32)ans[2] << 24 | (u32)ans[3] << 16 | (u32)ans[4] << 8 | ans[5])) {
		struct pollfd pf = { tpm_fd, POLLIN, 0 }; if (poll(&pf, 1, 120000) <= 0) return -1;
		k = read(tpm_fd, ans + got, ansz - got); if (k <= 0) return -1; got += (size_t)k;
		if (got >= ansz) break;
	}
	tr a = { ans, got, 0, 0 }; g16(&a); u32 len = g32(&a), rc = g32(&a);
	if (a.bad || len != got) return -1;
	if (rc) return (long)rc;
	for (int i = 0; i < nh; i++) hout[i] = g32(&a);
	if (tag == ST_SESSIONS) { u32 ps = g32(&a); a.n = a.i + ps; if (a.n > got) return -1; }
	*r = a; return a.bad ? -1 : 0;
}
static void auth_pw(tb *b) { t32(b, 9); t32(b, RS_PW); t16(b, 0); t8(b, 0); t16(b, 0); }
static void tflush(u32 h) { tb b = { .n = 0 }; t32(&b, h); tr r; u8 a[64]; tpm_cmd(ST_NO_SESSIONS, CC_FlushContext, &b, 0, NULL, &r, a, sizeof a); }
/* the storage key: the TCG's ECC P-256 storage template (rudolf-webkey's too), from the owner hierarchy's seed */
static long tpm_primary(u32 *h)
{
	tb b = { .n = 0 }; t32(&b, RH_OWNER); auth_pw(&b);
	t16(&b, 4); t16(&b, 0); t16(&b, 0);
	tb p = { .n = 0 };
	t16(&p, 0x0023); t16(&p, 0x000B);
	t32(&p, (1u << 1) | (1u << 4) | (1u << 5) | (1u << 6) | (1u << 10) | (1u << 16) | (1u << 17));   /* fixedTPM fixedParent sensitiveDataOrigin userWithAuth noDA restricted decrypt */
	t16(&p, 0);
	t16(&p, 0x0006); t16(&p, 128); t16(&p, 0x0043); t16(&p, 0x0010); t16(&p, 0x0003); t16(&p, 0x0010);
	t16(&p, 0); t16(&p, 0);
	t2b(&b, p.b, p.n); t16(&b, 0); t32(&b, 0);
	tr r; u8 a[2048]; return tpm_cmd(ST_SESSIONS, CC_CreatePrimary, &b, 1, h, &r, a, sizeof a);
}
static long tpm_session(u8 type, u32 *h, u8 nonce_tpm[64], uint16_t *ntl)
{
	tb b = { .n = 0 }; t32(&b, RH_NULL); t32(&b, RH_NULL);
	u8 nonce[16]; if (getrandom(nonce, sizeof nonce, 0) != (ssize_t)sizeof nonce) return -1;
	t2b(&b, nonce, sizeof nonce); t16(&b, 0); t8(&b, type); t16(&b, 0x0010); t16(&b, 0x000B);
	tr r; u8 a[256]; long rc = tpm_cmd(ST_NO_SESSIONS, CC_StartAuthSession, &b, 1, h, &r, a, sizeof a); if (rc) return rc;
	uint16_t l; const u8 *n = g2b(&r, &l); if (!n || l > 64) { tflush(*h); return -1; }
	if (nonce_tpm) { memcpy(nonce_tpm, n, l); *ntl = l; }
	return 0;
}
/* 1.6.5 (docs/measured-boot-1.6.5.md, section 2, point 5): does the TPM hold a SHA-256 measurement of Secure Boot? 1 yes; 0 no: its
   SHA-256 registers are off (some firmware keeps SHA-1 only), or the firmware never extended PCR 7 there (still all zeros); -1 not
   known. A seal made without one says nothing about Secure Boot, and PolicyPCR does not refuse it. */
static int tpm_measured(void)
{
	tb b = { .n = 0 }; t32(&b, 1); t16(&b, 0x000B); t8(&b, 3); tbytes(&b, PCR7SEL, 3);
	tr r; u8 a[256]; if (tpm_cmd(ST_NO_SESSIONS, CC_PCR_Read, &b, 0, NULL, &r, a, sizeof a)) return -1;
	g32(&r); u32 ns = g32(&r); if (ns > 16) return -1;   /* the update counter; the registers it read */
	for (u32 i = 0; i < ns && !r.bad; i++) { g16(&r); u8 k = g8(&r); for (u8 j = 0; j < k && !r.bad; j++) g8(&r); }
	u32 nd = g32(&r); if (r.bad) return -1;
	if (!nd) return 0;
	uint16_t l; const u8 *d = g2b(&r, &l); if (!d || nd != 1 || l != 32) return -1;
	for (int i = 0; i < 32; i++) if (d[i]) return 1;
	return 0;
}
/* the policy: PCR 7 as it is now, then the object's authValue (the PIN) */
static long tpm_policy(u32 s)
{
	tb b = { .n = 0 }; t32(&b, s); t16(&b, 0); t32(&b, 1); t16(&b, 0x000B); t8(&b, 3); tbytes(&b, PCR7SEL, 3);
	tr r; u8 a[64]; long rc = tpm_cmd(ST_NO_SESSIONS, CC_PolicyPCR, &b, 0, NULL, &r, a, sizeof a); if (rc) return rc;
	tb c = { .n = 0 }; t32(&c, s); return tpm_cmd(ST_NO_SESSIONS, CC_PolicyAuthValue, &c, 0, NULL, &r, a, sizeof a);
}
static long tpm_policy_now(u8 dig[32])
{
	u32 s; long rc = tpm_session(SE_TRIAL, &s, NULL, NULL); if (rc) return rc;
	if ((rc = tpm_policy(s))) { tflush(s); return rc; }
	tb b = { .n = 0 }; t32(&b, s); tr r; u8 a[128];
	if ((rc = tpm_cmd(ST_NO_SESSIONS, CC_PolicyGetDigest, &b, 0, NULL, &r, a, sizeof a))) { tflush(s); return rc; }
	uint16_t n; const u8 *d = g2b(&r, &n); tflush(s);
	if (!d || n != 32) return -1;
	memcpy(dig, d, 32); return 0;
}
/* the PIN's authValue (a hash, so that its length says nothing; the volume's UUID in it, so that one PIN on two computers is
   two values), with the trailing zero bytes the TPM leaves out of an HMAC's key taken out here too: its length in *n */
static void pin_auth(const char *pin, u8 out[32], size_t *n)
{
	sha256 s; sha_init(&s); sha_add(&s, "rudolf-os disk pin", 19); sha_add(&s, uuid, strlen(uuid) + 1); sha_add(&s, pin, strlen(pin)); sha_end(&s, out);
	*n = 32; while (*n && !out[*n - 1]) (*n)--;
}
static int pin_shaped(const char *p)
{
	size_t n = strlen(p); if (n < PIN_MIN || n > PIN_MAX) return 0;
	for (size_t i = 0; i < n; i++) if (p[i] < '0' || p[i] > '9') return 0;
	return 1;
}
/* the TPM's dictionary-attack state: in lockout now (1), and the tries left before it (-1 unknown) */
static int tpm_lockout(int *left)
{
	*left = -1; tb b = { .n = 0 }; t32(&b, 6); t32(&b, 0x200); t32(&b, 16);   /* TPM_CAP_TPM_PROPERTIES from TPM_PT_PERMANENT */
	tr r; u8 a[512]; if (tpm_cmd(ST_NO_SESSIONS, CC_GetCapability, &b, 0, NULL, &r, a, sizeof a)) return 0;
	g8(&r); g32(&r); u32 n = g32(&r), perm = 0, cnt = 0, max = 0; int haveperm = 0, havec = 0, havem = 0;
	for (u32 i = 0; i < n && !r.bad; i++) { u32 p = g32(&r), v = g32(&r);
		if (p == 0x200) { perm = v; haveperm = 1; } else if (p == 0x20E) { cnt = v; havec = 1; } else if (p == 0x20F) { max = v; havem = 1; } }
	if (havec && havem && max >= cnt) *left = (int)(max - cnt);
	return (haveperm && (perm & (1u << 9))) || *left == 0 ? 1 : 0;   /* (TPMA_PERMANENT's inLockout; or no tries left) */
}

/* the token in the volume's header: keyslot and the sealed object (TPM2B_PRIVATE then TPM2B_PUBLIC, as the TPM gave them) */
typedef struct { int have, slot; u8 blob[2048]; size_t bl; const u8 *priv, *pub; size_t privn, pubn; u8 policy[32]; int haspol; } ttok;
static int tpm_token(ttok *t)
{
	memset(t, 0, sizeof *t); jn *ts = jget(root, "tokens"); if (!ts) return 0;
	for (jn *k = ts->kid; k; k = k->next) {
		if (!jis(jget(k, "type"), TPM_TOKEN)) continue;
		jn *ks = jget(k, "keyslots"); char nm[8];
		if (!ks || ks->t != 'a' || !ks->kid || ks->kid->next || jcpy(ks->kid, nm, sizeof nm)) continue;
		if (b64(jget(k, "rudolf_tpm2_blob"), t->blob, sizeof t->blob, &t->bl)) continue;
		tr r = { t->blob, t->bl, 0, 0 }; uint16_t l1, l2; const u8 *pv = g2b(&r, &l1), *pb = g2b(&r, &l2);
		if (!pv || !pb || r.i != t->bl) continue;
		t->priv = pv - 2; t->privn = (size_t)l1 + 2; t->pub = pb - 2; t->pubn = (size_t)l2 + 2;
		/* its policy, from TPMT_PUBLIC: type, nameAlg, objectAttributes, authPolicy */
		tr q = { pb, l2, 0, 0 }; g16(&q); g16(&q); g32(&q); uint16_t pl; const u8 *pd = g2b(&q, &pl);
		if (pd && pl == 32) { memcpy(t->policy, pd, 32); t->haspol = 1; }
		t->slot = atoi(nm); t->have = 1; return 1;
	}
	return 0;
}
/* the secret unsealed with PIN: 0 and 64 hex digits in HEX; else the TPM's answer (RC_LOCKOUT, an AUTH_FAIL, a POLICY_FAIL), -1 */
static long tpm_unseal_pin(const ttok *t, const char *pin, char hex[65])
{
	u32 prim, obj, s; long rc = tpm_primary(&prim); if (rc) return rc;
	tb b = { .n = 0 }; t32(&b, prim); auth_pw(&b); tbytes(&b, t->priv, t->privn); tbytes(&b, t->pub, t->pubn);
	tr r; u8 a[1024]; rc = tpm_cmd(ST_SESSIONS, CC_Load, &b, 1, &obj, &r, a, sizeof a); tflush(prim); if (rc) return rc;
	uint16_t nl; const u8 *nm = g2b(&r, &nl); u8 name[80]; if (!nm || nl > sizeof name) { tflush(obj); return -1; } memcpy(name, nm, nl);
	u8 nt[64]; uint16_t ntl = 0; if ((rc = tpm_session(SE_POLICY, &s, nt, &ntl))) { tflush(obj); return rc; }
	if ((rc = tpm_policy(s))) { tflush(s); tflush(obj); return rc; }
	/* the command's HMAC: key sessionKey (none) || authValue; cpHash = SHA-256(commandCode || the object's Name) */
	u8 cp[32], nc[16], mac[32], key[32]; size_t kn; sha256 h; u8 ccb[4] = { 0, 0, (u8)(CC_Unseal >> 8), (u8)CC_Unseal };
	sha_init(&h); sha_add(&h, ccb, 4); sha_add(&h, name, nl); sha_end(&h, cp);
	if (getrandom(nc, sizeof nc, 0) != (ssize_t)sizeof nc) { tflush(s); tflush(obj); return -1; }
	pin_auth(pin, key, &kn); u8 attr = 0;
	hmac m; hmac_init(&m, key, kn); sha_add(&m.in, cp, 32); sha_add(&m.in, nc, sizeof nc); sha_add(&m.in, nt, ntl); sha_add(&m.in, &attr, 1); hmac_end(&m, mac);
	wipe(key, sizeof key);
	tb c = { .n = 0 }; t32(&c, obj); t32(&c, 4 + 2 + sizeof nc + 1 + 2 + 32); t32(&c, s); t2b(&c, nc, sizeof nc); t8(&c, attr); t2b(&c, mac, 32);
	rc = tpm_cmd(ST_SESSIONS, CC_Unseal, &c, 0, NULL, &r, a, sizeof a); wipe(mac, sizeof mac);
	if (rc) { tflush(s); tflush(obj); return rc; }
	tflush(obj);
	uint16_t l; const u8 *d = g2b(&r, &l);
	if (!d || l != 32) { wipe(a, sizeof a); return -1; }
	for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", d[i]);
	wipe(a, sizeof a); return 0;
}
/* where the TPM stands for this volume: 'n' no token, 'x' no TPM answering, 'l' in lockout, 'c' PCR 7 not as sealed, 'r' ready */
static int tpm_state(const ttok *t, int *left)
{
	*left = -1; if (!t->have) return 'n';
	if (tpm_open()) return 'x';
	u8 d[32]; long rc = tpm_policy_now(d); if (rc) return 'x';
	int locked = tpm_lockout(left);
	if (t->haspol && memcmp(d, t->policy, 32)) return 'c';
	return locked ? 'l' : 'r';
}
static const char *tpm_why(int st)
{
	return st == 'x' ? "The TPM is not answering, so the PIN cannot be used this time."
	     : st == 'c' ? "Secure Boot's settings or keys have changed since the PIN was set (the TPM's measurement of them, PCR 7, is not what it was), so the TPM keeps the key to itself. Once Rudolf OS is open, Settings > Security > Drive encryption offers to set the PIN again."
	     : st == 'l' ? "The TPM has stopped taking PINs for a while, after too many wrong ones."
	     : "";
}
/* SECRET (32 random bytes) sealed under the PIN and PCR 7 as it is now; the token's JSON in OUT */
static long tpm_seal(const char *pin, const u8 secret[32], char *out, size_t on)
{
	u32 prim; long rc = tpm_primary(&prim); if (rc) return rc;
	u8 pol[32]; if ((rc = tpm_policy_now(pol))) { tflush(prim); return rc; }
	u8 key[32]; size_t kn; pin_auth(pin, key, &kn);
	tb b = { .n = 0 }; t32(&b, prim); auth_pw(&b);
	t16(&b, (uint16_t)(2 + kn + 2 + 32)); t2b(&b, key, kn); t2b(&b, secret, 32);   /* inSensitive: the PIN's authValue; the data */
	wipe(key, sizeof key);
	tb p = { .n = 0 }; t16(&p, 0x0008); t16(&p, 0x000B);
	t32(&p, (1u << 1) | (1u << 4));   /* fixedTPM fixedParent: no userWithAuth (only the policy opens it), and not noDA (wrong PINs count) */
	t2b(&p, pol, 32); t16(&p, 0x0010); t16(&p, 0);
	t2b(&b, p.b, p.n); t16(&b, 0); t32(&b, 0);
	tr r; u8 a[4096]; rc = tpm_cmd(ST_SESSIONS, CC_Create, &b, 0, NULL, &r, a, sizeof a); explicit_bzero(&b, sizeof b); tflush(prim);
	if (rc) return rc;
	uint16_t l1, l2; const u8 *pv = g2b(&r, &l1), *pb = g2b(&r, &l2); if (!pv || !pb) return -1;
	size_t bl = (size_t)l1 + l2 + 4; u8 *blob = malloc(bl); if (!blob) return -1;
	memcpy(blob, pv - 2, l1 + 2u); memcpy(blob + l1 + 2, pb - 2, l2 + 2u);
	static const char B64[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	size_t o = (size_t)snprintf(out, on, "{\"type\":\"" TPM_TOKEN "\",\"keyslots\":[\"%d\"],\"rudolf_tpm2_pcrs\":[7],\"rudolf_tpm2_pin\":true,\"rudolf_tpm2_blob\":\"", TPM_SLOT);
	for (size_t i = 0; i < bl && o + 6 < on; i += 3) {
		u32 v = (u32)blob[i] << 16 | (i + 1 < bl ? (u32)blob[i + 1] << 8 : 0) | (i + 2 < bl ? blob[i + 2] : 0);
		out[o++] = B64[v >> 18 & 63]; out[o++] = B64[v >> 12 & 63]; out[o++] = i + 1 < bl ? B64[v >> 6 & 63] : '='; out[o++] = i + 2 < bl ? B64[v & 63] : '=';
	}
	free(blob); if (o + 3 >= on) return -1;
	out[o++] = '"'; out[o++] = '}'; out[o] = 0; return 0;
}
/* the PIN tried: 0 opened (V), 3 a wrong PIN (the TPM counted it), 4 PCR 7 changed, 6 the TPM in lockout, 7 no token or no
   TPM, 2 the keyslot the token names could not be read */
static int pin_open(const ttok *t, const char *pin, vkey *v)
{
	if (!t->have || tpm_open()) return 7;
	char hex[65]; long rc = tpm_unseal_pin(t, pin, hex);
	if (rc == (long)RC_LOCKOUT) return 6;
	if (rc > 0 && rc1((u32)rc, RC_AUTH_FAIL)) return 3;
	if (rc > 0 && rc1((u32)rc, RC_POLICY_FAIL)) return 4;
	if (rc) { fprintf(stderr, "rudolf-unlock: the TPM did not unseal it (0x%lx)\n", (unsigned long)rc); return 7; }
	int r = try_key(hex, 64, t->slot, v); wipe(hex, sizeof hex);
	return r == 0 ? 0 : 2;
}
static int read_line0(char *pw, size_t pn)
{
	size_t n = 0; ssize_t r;
	while (n < pn - 1 && (r = read(0, pw + n, pn - 1 - n)) > 0) { n += (size_t)r; if (memchr(pw, '\n', n)) break; }
	pw[n] = 0; pw[strcspn(pw, "\r\n")] = 0; return (int)strlen(pw);
}

/* ---------------------------------------------------------------- the prompt */
static size_t ask(FILE *con, int cfd, const char *q, char *out, size_t on)
{
	struct termios t, t0; int tty = !tcgetattr(cfd, &t0);
	if (tty) { t = t0; t.c_lflag &= (tcflag_t)~ECHO; t.c_lflag |= ICANON | ECHONL; tcsetattr(cfd, TCSAFLUSH, &t); }
	fprintf(con, "%s", q); fflush(con);
	size_t n = 0; char c; ssize_t r;
	while ((r = read(cfd, &c, 1)) == 1 || (r < 0 && errno == EINTR)) { if (r != 1) continue; if (c == '\n' || c == '\r') break; if (c == 127 || c == 8) { if (n) n--; continue; } if (n + 1 < on) out[n++] = c; }
	out[n] = 0; if (tty) tcsetattr(cfd, TCSAFLUSH, &t0);
	if (r == 0 && !n) return (size_t)-1;
	return n;
}
static int prompt_open(const char *dev, const char *name)
{
	int cfd = open(getenv("RUDOLF_UNLOCK_CONSOLE") ? getenv("RUDOLF_UNLOCK_CONSOLE") : "/dev/console", O_RDWR | O_CLOEXEC | O_NOCTTY);
	if (cfd < 0) return 5; FILE *con = fdopen(cfd, "w"); if (!con) return 5;
	fprintf(con, "\nRudolf OS: this computer's drive is encrypted.\n");
	/* (1.6.4 Part 4, item 5: the TPM with a PIN, when it was chosen; the passphrase and the recovery key are taken as well) */
	ttok tk; tpm_token(&tk); int left, st = tpm_state(&tk, &left);
	if (st != 'n' && st != 'r') fprintf(con, "%s\n", tpm_why(st));
	for (int tries = 1;; tries++) {
		char pw[1025]; size_t pl = ask(con, cfd, st == 'r' ? "Type the PIN (or the passphrase, or the recovery key) and press Enter: " : "Type its passphrase (or its recovery key) and press Enter: ", pw, sizeof pw);
		if (pl == (size_t)-1) { fprintf(con, "No keyboard input.\n"); return 3; }
		if (!pl) continue;
		fprintf(con, "Checking...\n"); fflush(con);
		vkey v; int prefer = 0, r = 3, bypin = 0; char rk[64];
		if (st == 'r' && pin_shaped(pw)) {
			int p = pin_open(&tk, pw, &v);
			if (!p) { r = 0; bypin = 1; }
			else if (p == 3) { tpm_lockout(&left); }
			else if (p == 6 || p == 4 || p == 7) { st = p == 6 ? 'l' : p == 4 ? 'c' : 'x'; fprintf(con, "%s\n", tpm_why(st)); }
			else if (p == 2) { st = 'x'; fprintf(con, "The TPM gave its key, but it does not open the drive's keyslot for it: use the passphrase or the recovery key.\n"); }
			if (r && pl < 8) {   /* (shorter than any passphrase: only a PIN) */
				wipe(pw, sizeof pw);
				if (p == 3 && left == 0) { st = 'l'; fprintf(con, "That PIN is wrong (try %d). The TPM now stops taking PINs for a while.\n", tries); }
				else if (p == 3) { if (left > 0) fprintf(con, "That PIN is wrong (try %d). The TPM takes %d more wrong one%s before it stops taking PINs for a while.\n", tries, left, left == 1 ? "" : "s");
					else fprintf(con, "That PIN is wrong (try %d).\n", tries); }
				continue;
			}
			if (p == 3 && left == 0) { st = 'l'; fprintf(con, "The TPM now stops taking PINs for a while.\n"); }
		}
		if (r) {
			if (pl < sizeof rk) { memcpy(rk, pw, pl + 1); if (recovery_form(rk, sizeof rk)) prefer = 1; } else rk[0] = 0;
			r = try_key(prefer ? rk : pw, prefer ? strlen(rk) : pl, prefer, &v);
			if (r == 3 && prefer) r = try_key(pw, pl, 0, &v);   /* (48 digits may be a passphrase too) */
		}
		wipe(pw, sizeof pw); wipe(rk, sizeof rk);
		if (r == 2) { fprintf(con, "The drive's encryption header cannot be read by this start-up.\n"); return 2; }
		if (r == 3) { fprintf(con, st == 'r' ? "That PIN or passphrase does not open it (try %d). Check Caps Lock and the keyboard layout, and try again.\n" : "That passphrase does not open it (try %d). Check Caps Lock and the keyboard layout, and try again.\n", tries); continue; }
		r = map_volume(dev, name, &v);
		if (!r) { keep_for_handover(&v); fprintf(con, bypin ? "Opened with the PIN.\n" : "Opened.\n"); }
		else fprintf(con, "The drive's key is right, but the drive could not be opened (see above).\n");
		fflush(con); wipe(&v, sizeof v); return r;
	}
}

int main(int argc, char **argv)
{
	if (argc == 2 && !strcmp(argv[1], "forget")) { forget_file(HANDOVER); return 0; }
	if (argc < 3) { fprintf(stderr, "usage: rudolf-unlock probe DEV | open DEV NAME | key DEV NAME FILE | test DEV | forget | tpm-seal DEV | tpm-status DEV | test-pin DEV\n"); return 1; }
	const char *mode = argv[1], *dev = argv[2];
	if (!strcmp(mode, "key") && argc == 5) {
		/* (the key handed over: read, then its file overwritten and removed before anything else) */
		vkey v = { .slot = -1 }; int kf = open(argv[4], O_RDONLY | O_CLOEXEC | O_NOFOLLOW); ssize_t n = kf >= 0 ? read(kf, v.key, sizeof v.key) : -1; if (kf >= 0) close(kf);
		forget_file(argv[4]);
		if (load_header(dev, 1)) { wipe(&v, sizeof v); die(2, "%s has no LUKS2 header", dev); }
		if (n != 32 && n != 64 && n != 128) { wipe(&v, sizeof v); die(3, "the key handed over is not a key"); }
		v.kl = (size_t)n;
		if (strcmp(label, "RUDOLFDATA")) { wipe(&v, sizeof v); die(1, "%s is not Rudolf OS's partition", dev); }
		if (!digest_ok(v.key, v.kl, NULL)) { wipe(&v, sizeof v); die(3, "the key handed over does not open %s", dev); }
		int r = map_volume(dev, argv[3], &v); if (!r) keep_for_handover(&v); wipe(&v, sizeof v); return r;
	}
	/* 1.6.4 (Part 4, item 5): the TPM with a PIN. Run by the encryption helper (drives-home, as root) on the running system */
	if (argc == 3 && (!strcmp(mode, "tpm-seal") || !strcmp(mode, "tpm-status") || !strcmp(mode, "test-pin"))) {
		if (load_header(dev, 0)) die(2, "%s has no LUKS2 header Rudolf OS can read", dev);
		if (strcmp(label, "RUDOLFDATA")) die(1, "%s is not Rudolf OS's partition (its label is not RUDOLFDATA)", dev);
		ttok tk; tpm_token(&tk);
		if (!strcmp(mode, "tpm-status")) {
			int left, st = tpm_state(&tk, &left), chip = st != 'x' && (st != 'n' || !tpm_open());
			/* (1.6.5: a PIN set by 1.6.4 on a TPM without that measurement still opens the disk, as it did; Settings says what it lacks) */
			if (st == 'r' && !tpm_measured()) st = 'u';
			printf("{\"chip\":%s,\"pin\":%s,\"state\":\"%s\",\"left\":%d}\n", chip ? "true" : "false", tk.have ? "true" : "false",
				st == 'n' ? "none" : st == 'x' ? "nochip" : st == 'c' ? "changed" : st == 'l' ? "locked" : st == 'u' ? "unbound" : "ok", left);
			return 0;
		}
		char pin[64]; read_line0(pin, sizeof pin);
		if (!pin_shaped(pin)) { wipe(pin, sizeof pin); die(1, "a PIN is %d to %d digits", PIN_MIN, PIN_MAX); }
		if (!strcmp(mode, "test-pin")) {
			vkey v; int r = pin_open(&tk, pin, &v); wipe(pin, sizeof pin);
			if (!r) printf("slot %d\n", v.slot); wipe(&v, sizeof v); return r;
		}
		/* tpm-seal: a new secret sealed; "secret HEX" and "token JSON" on standard output, for the helper to put in keyslot 2 and
		   the header (it already checked the passphrase); 7 no TPM 2.0, 8 the TPM would not make or keep it, 9 nothing in
		   it to seal to (why on standard error) */
		if (tpm_open()) { wipe(pin, sizeof pin); die(7, "this computer has no TPM 2.0 that answers"); }
#ifndef UNLOCK_TEST_OLDSEAL   /* (the host test alone: a seal as 1.6.4 made it) */
		int ms = tpm_measured();
		if (ms != 1) { wipe(pin, sizeof pin);
			if (ms < 0) die(8, "the TPM did not say what it has measured of Secure Boot");
			die(9, "This computer's TPM holds no SHA-256 measurement of Secure Boot, so a PIN could not be tied to it. The firmware's settings may have SHA-256 for the TPM."); }
#endif
		u8 sec[32]; char tok[8192], hex[65];
		if (getrandom(sec, sizeof sec, 0) != (ssize_t)sizeof sec) { wipe(pin, sizeof pin); die(8, "no random numbers"); }
		long rc = tpm_seal(pin, sec, tok, sizeof tok); wipe(pin, sizeof pin);
		if (rc) { wipe(sec, sizeof sec);
			if (rc > 0 && (rc1((u32)rc, RC_BAD_AUTH) || rc1((u32)rc, RC_AUTH_FAIL))) die(8, "the TPM's owner has a password (another system set one), so Rudolf OS cannot make its storage key");
			if (rc == (long)RC_LOCKOUT) die(8, "the TPM is in its lockout after too many wrong PINs or passwords: try again later");
			die(8, "the TPM refused (0x%lx)", rc); }
		for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", sec[i]);
		wipe(sec, sizeof sec); printf("secret %s\ntoken %s\n", hex, tok); fflush(stdout); wipe(hex, sizeof hex); return 0;
	}
	if (argc != 3 + (!strcmp(mode, "open"))) { fprintf(stderr, "usage: rudolf-unlock probe DEV | open DEV NAME | key DEV NAME FILE | test DEV | forget | tpm-seal DEV | tpm-status DEV | test-pin DEV\n"); return 1; }
	if (load_header(dev, !strcmp(mode, "open"))) { if (!strcmp(mode, "probe")) return 1; die(2, "%s has no LUKS2 header Rudolf OS can read", dev); }
	if (!strcmp(mode, "probe")) { if (strcmp(label, "RUDOLFDATA")) return 1; printf("%s\n", uuid); return 0; }
	if (strcmp(label, "RUDOLFDATA")) die(1, "%s is not Rudolf OS's partition (its label is not RUDOLFDATA)", dev);
	if (!strcmp(mode, "open")) return prompt_open(dev, argv[3]);
	if (!strcmp(mode, "test")) {
		char pw[1025]; size_t n = 0; ssize_t r;
		while (n < sizeof pw - 1 && (r = read(0, pw + n, sizeof pw - 1 - n)) > 0) { n += (size_t)r; if (memchr(pw, '\n', n)) break; }
		pw[n] = 0; pw[strcspn(pw, "\r\n")] = 0;
		char rk[64] = ""; int prefer = 0; if (strlen(pw) < sizeof rk) { memcpy(rk, pw, strlen(pw) + 1); prefer = recovery_form(rk, sizeof rk); }
		vkey v; int t = try_key(prefer ? rk : pw, strlen(prefer ? rk : pw), prefer, &v);
		if (t == 3 && prefer) t = try_key(pw, strlen(pw), 0, &v);
		wipe(pw, sizeof pw); wipe(rk, sizeof rk);
		if (!t) printf("slot %d\n", v.slot);
		wipe(&v, sizeof v); return t;
	}
	fprintf(stderr, "usage: rudolf-unlock probe DEV | open DEV NAME | key DEV NAME FILE | test DEV | forget | tpm-seal DEV | tpm-status DEV | test-pin DEV\n"); return 1;
}
