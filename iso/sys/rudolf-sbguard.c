/* rudolf-sbguard - would a Secure Boot revocation stop Rudolf OS from starting? (Rudolf OS 1.6.4, docs/plan-1.6.4.md
 * Part 13, item 3: firmware updates kept from breaking Recovery). GPL-2.0-or-later.
 *
 *   rudolf-sbguard check [--dbx FILE]... [--sbat FILE]... NAME=EFI...
 *       Each EFI program (shim, MokManager, the boot menu, the kernel bundle, recovery.efi) checked against revocation
 *       lists, as the firmware and shim check them at a start:
 *         --dbx FILE   a forbidden-signature list: the firmware's dbx (or shim's MokListX) as efivarfs gives it (four
 *                      bytes of attributes first), a bare list of EFI_SIGNATURE_LISTs, or an update as it is sent to the
 *                      firmware (an authenticated variable: EFI_VARIABLE_AUTHENTICATION_2, then the lists): uefi.org's and
 *                      Microsoft's DBXUpdate.bin, a .efiauth2. Revoked: a program whose Authenticode SHA-256 is listed
 *                      (EFI_CERT_SHA256); whose signature carries a listed certificate, or one a listed certificate issued
 *                      (EFI_CERT_X509: shim's Microsoft certificates, Rudolf OS's own); or whose signature carries a
 *                      certificate whose to-be-signed part's SHA-256 is listed (EFI_CERT_X509_SHA256).
 *         --sbat FILE  an SBAT revocation level: shim's SbatLevel variable (SbatLevelRT, four bytes of attributes first),
 *                      or its text ("sbat,1,2026102600" then "COMPONENT,GENERATION" lines; shim's SbatLevel_Variable.txt
 *                      holds several, the newest last: the newest is taken). Revoked: a program whose .sbat section names
 *                      a listed component with a lower generation (shim's own rule).
 *       Answers JSON: {"ok":true,"safe":BOOL,"lists":{...},"files":[{"name","sha256","signed","digest","sbat":[...],
 *       "revoked":BOOL,"why":[...]}]}. Exit 0 when nothing is revoked, 1 when something is, 2 when a list or a program
 *       cannot be read (never "safe": a list that cannot be read is not known to spare anything).
 *   rudolf-sbguard hash EFI        the program's Authenticode SHA-256 (what a dbx lists), hex
 *
 * "digest" is "ok" when the SHA-256 computed here is the one the program's own signature names (the signer's digest of
 * the same Authenticode hash: a check of this program's hashing against sbsign's or Microsoft's), "other" when it is
 * not (a program changed after it was signed), "none" when it is unsigned or signed with another digest. A program that is
 * not there is {"name","missing":true} and changes nothing of the answer.
 * Reads files only: it changes nothing, and needs no privilege; run as root, it reads what it was given and then becomes
 * nobody before it parses any of it. Tests: iso/qt/host/fwguard164_t.sh. */
#define _GNU_SOURCE
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <grp.h>
#include <unistd.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <openssl/evp.h>
#include <openssl/pkcs7.h>
#include <openssl/x509.h>
#include <openssl/x509v3.h>

#define MAXFILE (64u << 20)
#define MAXLIST (8u << 20)

static unsigned char *slurp(const char *p, size_t *n, size_t max)
{
	FILE *f = fopen(p, "rb"); if (!f) return NULL;
	struct stat st; if (fstat(fileno(f), &st) || !S_ISREG(st.st_mode) || (size_t)st.st_size > max) { fclose(f); errno = EFBIG; return NULL; }
	unsigned char *b = malloc((size_t)st.st_size + 1); if (!b) { fclose(f); return NULL; }
	size_t k = fread(b, 1, (size_t)st.st_size, f); fclose(f);
	if (k != (size_t)st.st_size) { free(b); errno = EIO; return NULL; }
	b[k] = 0; *n = k; return b;
}
static uint16_t le16(const unsigned char *p) { return (uint16_t)(p[0] | p[1] << 8); }
static uint32_t le32(const unsigned char *p) { return (uint32_t)p[0] | (uint32_t)p[1] << 8 | (uint32_t)p[2] << 16 | (uint32_t)p[3] << 24; }
static void hex(const unsigned char *d, size_t n, char *o) { for (size_t i = 0; i < n; i++) sprintf(o + 2 * i, "%02x", d[i]); o[2 * n] = 0; }
static void jstr(const char *s)
{
	putchar('"');
	for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
		if (*p == '"' || *p == '\\') printf("\\%c", *p); else if (*p < 0x20) printf("\\u%04x", *p); else putchar(*p);
	}
	putchar('"');
}

/* ------------------------------------------------------------- the revocation lists */
/* the GUIDs as they are stored (the first three fields little-endian) */
static const unsigned char G_SHA256[16] = {0x26,0x16,0xc4,0xc1,0x4c,0x50,0x92,0x40,0xac,0xa9,0x41,0xf9,0x36,0x93,0x43,0x28};
static const unsigned char G_X509[16] = {0xa1,0x59,0xc0,0xa5,0xe4,0x94,0xa7,0x4a,0x87,0xb5,0xab,0x15,0x5c,0x2b,0xf0,0x72};
static const unsigned char G_X509_SHA256[16] = {0x92,0xa4,0xd2,0x3b,0xc0,0x96,0x79,0x40,0xb4,0x20,0xfc,0xf9,0x8e,0xf1,0x03,0xed};
static const unsigned char G_PKCS7[16] = {0x9d,0xd2,0xaf,0x4a,0xdf,0x68,0xee,0x49,0x8a,0xa9,0x34,0x7d,0x37,0x56,0x65,0xa7};   /* EFI_CERT_TYPE_PKCS7_GUID */

struct hashent { unsigned char h[32]; };
struct certent { X509 *x; unsigned char *der; int len; };
static struct hashent *H; static size_t nH, aH;     /* EFI_CERT_SHA256: programs' hashes */
static struct hashent *T; static size_t nT, aT;     /* EFI_CERT_X509_SHA256: certificates' to-be-signed parts' hashes */
static struct certent *C; static size_t nC, aC;     /* EFI_CERT_X509 */
static size_t nOther;

static int esl_valid(const unsigned char *d, size_t n)
{
	size_t o = 0;
	while (o < n) {
		if (n - o < 28) return 0;
		uint32_t ls = le32(d + o + 16), hs = le32(d + o + 20), ss = le32(d + o + 24);
		if (ls < 28 || ls > n - o || hs > ls - 28 || ss < 16 || (ls - 28 - hs) % ss) return 0;
		o += ls;
	}
	return 1;
}
static void esl_take(const unsigned char *d, size_t n)
{
	for (size_t o = 0; o < n; ) {
		const unsigned char *g = d + o; uint32_t ls = le32(d + o + 16), hs = le32(d + o + 20), ss = le32(d + o + 24);
		for (size_t e = o + 28 + hs; e + ss <= o + ls; e += ss) {
			const unsigned char *v = d + e + 16; size_t vl = ss - 16;
			if (!memcmp(g, G_SHA256, 16) && vl == 32) {
				if (nH == aH) H = realloc(H, (aH = aH ? 2 * aH : 256) * sizeof *H);
				memcpy(H[nH++].h, v, 32);
			} else if (!memcmp(g, G_X509_SHA256, 16) && vl >= 32) {
				if (nT == aT) T = realloc(T, (aT = aT ? 2 * aT : 16) * sizeof *T);
				memcpy(T[nT++].h, v, 32);
			} else if (!memcmp(g, G_X509, 16)) {
				const unsigned char *q = v; X509 *x = d2i_X509(NULL, &q, (long)vl);
				if (!x) { nOther++; continue; }
				if (nC == aC) C = realloc(C, (aC = aC ? 2 * aC : 16) * sizeof *C);
				C[nC].x = x; C[nC].der = malloc(vl); memcpy(C[nC].der, v, vl); C[nC].len = (int)vl; nC++;
			} else nOther++;
		}
		o += ls;
	}
}
/* a list in any of the three forms: returns 0, or -1 when it is none of them */
static int take_list(const unsigned char *d, size_t n, const char **form)
{
	if (esl_valid(d, n)) { *form = "list"; esl_take(d, n); return 0; }
	if (n >= 4 && esl_valid(d + 4, n - 4)) { *form = "variable"; esl_take(d + 4, n - 4); return 0; }
	/* EFI_VARIABLE_AUTHENTICATION_2: EFI_TIME (16 bytes), then WIN_CERTIFICATE_UEFI_GUID: dwLength, wRevision 0x0200,
	   wCertificateType 0x0EF1 (WIN_CERT_TYPE_EFI_GUID), CertType (EFI_CERT_TYPE_PKCS7_GUID), the signature; dwLength
	   counts the whole WIN_CERTIFICATE. The lists follow. */
	for (size_t at = 0; at <= 4 && n >= at + 16 + 24; at += 4) {
		const unsigned char *w = d + at + 16; uint32_t wl = le32(w);
		if (le16(w + 4) != 0x0200 || le16(w + 6) != 0x0ef1 || memcmp(w + 8, G_PKCS7, 16) || wl < 24 || wl > n - at - 16) continue;
		size_t s = at + 16 + wl;
		if (esl_valid(d + s, n - s)) { *form = "update"; esl_take(d + s, n - s); return 0; }
	}
	return -1;
}

/* SBAT: the newest level's components */
struct sbat { char name[64]; unsigned long gen; };
static struct sbat L[128]; static size_t nL; static char Ldate[64];
static int sbat_line(const char *s, size_t len, struct sbat *o, char *third, size_t tl)
{
	char b[256]; if (!len || len >= sizeof b) return 0;
	memcpy(b, s, len); b[len] = 0; while (len && (b[len - 1] == '\r' || b[len - 1] == ' ')) b[--len] = 0;
	char *c = strchr(b, ','); if (!c || c == b || (size_t)(c - b) >= sizeof o->name) return 0;
	*c = 0; for (char *p = b; *p; p++) if (!(*p >= 'a' && *p <= 'z') && !(*p >= 'A' && *p <= 'Z') && !(*p >= '0' && *p <= '9') && !strchr("._-", *p)) return 0;
	char *e; errno = 0; unsigned long g = strtoul(c + 1, &e, 10); if (e == c + 1 || errno) return 0;
	if (*e && *e != ',') return 0;
	snprintf(o->name, sizeof o->name, "%.63s", b); o->gen = g;
	if (third) { third[0] = 0; if (*e == ',') { char *f = e + 1; size_t k = strcspn(f, ","); snprintf(third, tl, "%.*s", (int)k, f); } }
	return 1;
}
static int take_sbat(const unsigned char *d, size_t n)
{
	size_t st = 0;
	if (n >= 4 && (d[0] < 0x20 || d[1] < 0x20 || d[2] < 0x20 || d[3] < 0x20) && d[0] != '\n') st = 4;   /* (efivarfs' attributes) */
	struct sbat cur[128]; size_t nc = 0; char date[64] = ""; int blocks = 0;
	for (size_t i = st; i < n; ) {
		size_t j = i; while (j < n && d[j] != '\n' && d[j]) j++;
		struct sbat s; char third[64];
		if (sbat_line((const char *)d + i, j - i, &s, third, sizeof third)) {
			if (!strcmp(s.name, "sbat")) { blocks++; nc = 0; snprintf(date, sizeof date, "%s", third); }
			if (nc < 128) cur[nc++] = s;
		}
		if (j < n && !d[j]) break;
		i = j + 1;
	}
	if (!blocks) return -1;
	memcpy(L, cur, nc * sizeof *cur); nL = nc; snprintf(Ldate, sizeof Ldate, "%s", date); return 0;
}

/* ------------------------------------------------------------- a PE program */
struct pe {
	const unsigned char *d; size_t n;
	unsigned char hash[32]; int hashed;
	const unsigned char *sig; size_t sigl;       /* the certificate table */
	const unsigned char *sbat; size_t sbatl;
	const char *bad;
};
static int sec_cmp(const void *a, const void *b) { uint32_t x = le32((const unsigned char *)a + 20), y = le32((const unsigned char *)b + 20); return x < y ? -1 : x > y; }
static void pe_read(struct pe *p)
{
	const unsigned char *d = p->d; size_t n = p->n;
	if (n < 0x40 || d[0] != 'M' || d[1] != 'Z') { p->bad = "not an EFI program (no MZ header)"; return; }
	uint32_t pe = le32(d + 0x3c);
	if (pe > n - 24 || memcmp(d + pe, "PE\0\0", 4)) { p->bad = "not an EFI program (no PE header)"; return; }
	uint16_t nsec = le16(d + pe + 6), osz = le16(d + pe + 20); size_t opt = pe + 24;
	if (opt + osz > n || osz < 2) { p->bad = "a cut-short PE header"; return; }
	uint16_t magic = le16(d + opt); size_t ddir;
	if (magic == 0x20b) ddir = opt + 112; else if (magic == 0x10b) ddir = opt + 96; else { p->bad = "an unknown PE optional header"; return; }
	size_t cks = opt + 64, secdir = ddir + 4 * 8;
	if (secdir + 8 > opt + osz) { p->bad = "no certificate table entry in the PE header"; return; }
	uint32_t hdrs = le32(d + opt + 60);
	uint32_t coff = le32(d + secdir), csz = le32(d + secdir + 4);
	if (csz && (coff > n || csz > n - coff)) { p->bad = "the certificate table is outside the file"; return; }
	size_t st = opt + osz;
	if (st + (size_t)nsec * 40 > n || hdrs > n || hdrs < st + (size_t)nsec * 40) { p->bad = "the section table is outside the headers"; return; }
	/* the Authenticode hash (PE/COFF's own: the headers without the checksum and the certificate table's entry, then each
	   section's raw data in the order of their place in the file, then what follows but the certificate table) */
	EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_DigestInit_ex(c, EVP_sha256(), NULL);
	EVP_DigestUpdate(c, d, cks); EVP_DigestUpdate(c, d + cks + 4, secdir - (cks + 4));
	EVP_DigestUpdate(c, d + secdir + 8, hdrs - (secdir + 8));
	size_t sum = hdrs;
	unsigned char *sec = malloc((size_t)nsec * 40 + 1); memcpy(sec, d + st, (size_t)nsec * 40);
	qsort(sec, nsec, 40, sec_cmp);
	for (unsigned i = 0; i < nsec; i++) {
		const unsigned char *s = sec + i * 40; uint32_t raw = le32(s + 16), ptr = le32(s + 20);
		if (!raw) continue;
		if (ptr > n || raw > n - ptr) { p->bad = "a section is outside the file"; break; }
		EVP_DigestUpdate(c, d + ptr, raw); sum += raw;
	}
	if (!p->bad && n > sum + csz) {
		size_t extra = n - csz - sum;
		/* (the certificate table is the file's end, as signing tools put it; anything after the sections and before it is hashed) */
		if (sum + extra <= n) EVP_DigestUpdate(c, d + sum, extra);
	}
	unsigned ml = 0; EVP_DigestFinal_ex(c, p->hash, &ml); EVP_MD_CTX_free(c); p->hashed = !p->bad && ml == 32;
	/* the .sbat section */
	for (unsigned i = 0; i < nsec && !p->bad; i++) {
		const unsigned char *s = d + st + i * 40; if (strncmp((const char *)s, ".sbat", 8)) continue;
		uint32_t vs = le32(s + 8), raw = le32(s + 16), ptr = le32(s + 20); size_t l = vs && vs < raw ? vs : raw;
		if (ptr <= n && l <= n - ptr) { p->sbat = d + ptr; p->sbatl = l; }
	}
	free(sec);
	if (csz) { p->sig = d + coff; p->sigl = csz; }
}
/* each PKCS#7 signature in the certificate table: its certificates, and the digest its SpcIndirectDataContent names */
static PKCS7 *sig_next(const struct pe *p, size_t *at)
{
	while (*at + 8 <= p->sigl) {
		const unsigned char *w = p->sig + *at; uint32_t l = le32(w); uint16_t rev = le16(w + 4), typ = le16(w + 6);
		if (l < 8 || l > p->sigl - *at) { *at = p->sigl; return NULL; }
		*at += (l + 7) & ~7u;
		if (rev != 0x0200 || typ != 0x0002) continue;
		const unsigned char *q = w + 8; PKCS7 *s = d2i_PKCS7(NULL, &q, l - 8);
		if (s && PKCS7_type_is_signed(s)) return s;
		PKCS7_free(s);
	}
	return NULL;
}
static int sig_digest(PKCS7 *s, unsigned char out[32])
{
	PKCS7 *ct = s->d.sign->contents; if (!ct || !ct->d.other || ct->d.other->type != V_ASN1_SEQUENCE) return 0;
	const ASN1_STRING *v = ct->d.other->value.sequence; const unsigned char *b = ASN1_STRING_get0_data(v); int n = ASN1_STRING_length(v);
	/* SpcIndirectDataContent ::= SEQUENCE { data SpcAttributeTypeAndOptionalValue, messageDigest DigestInfo }: the digest
	   is the content's last OCTET STRING, 32 bytes for SHA-256 */
	for (int i = n - 34; i >= 0; i--) if (b[i] == 0x04 && b[i + 1] == 0x20 && i + 34 == n) { memcpy(out, b + i + 2, 32); return 1; }
	return 0;
}

/* ------------------------------------------------------------- the check */
struct why { char t[300]; };
static int check_one(const char *name, unsigned char *d, size_t n, int err, int first)
{
	struct pe p; memset(&p, 0, sizeof p); errno = err;
	printf("%s{\"name\":", first ? "" : ","); jstr(name);
	/* (a program that is not there is said, and is no reason to refuse: nothing of it can be revoked; espcheck status says
	   what is missing from the start-up files) */
	if (!d && errno == ENOENT) { printf(",\"missing\":true,\"revoked\":false}"); return 0; }
	if (!d) { printf(",\"error\":"); jstr(strerror(errno)); printf(",\"revoked\":false}"); return 2; }
	p.d = d; p.n = n; pe_read(&p);
	if (p.bad) { printf(",\"error\":"); jstr(p.bad); printf(",\"revoked\":false}"); free(d); return 2; }
	char hx[65]; hex(p.hash, 32, hx); printf(",\"sha256\":\"%s\"", hx);
	struct why W[64]; int nw = 0;
	for (size_t i = 0; i < nH && nw < 64; i++) if (!memcmp(H[i].h, p.hash, 32)) { snprintf(W[nw++].t, sizeof W->t, "its hash (%s) is in the forbidden list", hx); break; }
	int signed_ = 0; const char *dg = "none";
	size_t at = 0; PKCS7 *s;
	while ((s = sig_next(&p, &at))) {
		signed_ = 1; unsigned char sd[32];
		if (sig_digest(s, sd)) dg = !memcmp(sd, p.hash, 32) ? "ok" : "other";
		STACK_OF(X509) *cs = s->d.sign->cert;
		for (int k = 0; cs && k < sk_X509_num(cs); k++) {
			X509 *x = sk_X509_value(cs, k); char sub[200] = "";
			X509_NAME_get_text_by_NID(X509_get_subject_name(x), NID_commonName, sub, sizeof sub);
			unsigned char *der = NULL; int dl = i2d_X509(x, &der);
			for (size_t j = 0; j < nC && nw < 64; j++) {
				if (dl > 0 && dl == C[j].len && !memcmp(der, C[j].der, dl)) snprintf(W[nw++].t, sizeof W->t, "its signature's certificate \"%s\" is in the forbidden list", sub);
				else if (X509_check_issued(C[j].x, x) == X509_V_OK) {
					char is[200] = ""; X509_NAME_get_text_by_NID(X509_get_subject_name(C[j].x), NID_commonName, is, sizeof is);
					snprintf(W[nw++].t, sizeof W->t, "the certificate \"%s\" that issued its signature's \"%s\" is in the forbidden list", is, sub);
				}
			}
			OPENSSL_free(der);
			if (nT) {
				unsigned char *tbs = NULL; int tl = i2d_re_X509_tbs(x, &tbs); unsigned char th[32]; unsigned ml = 0;
				if (tl > 0 && EVP_Digest(tbs, (size_t)tl, th, &ml, EVP_sha256(), NULL))
					for (size_t j = 0; j < nT && nw < 64; j++) if (!memcmp(T[j].h, th, 32)) snprintf(W[nw++].t, sizeof W->t, "its signature's certificate \"%s\" is in the forbidden list (by its hash)", sub);
				OPENSSL_free(tbs);
			}
		}
		PKCS7_free(s);
	}
	printf(",\"signed\":%s,\"digest\":\"%s\",\"sbat\":[", signed_ ? "true" : "false", dg);
	int fs = 1;
	for (size_t i = 0; p.sbat && i < p.sbatl; ) {
		size_t j = i; while (j < p.sbatl && p.sbat[j] != '\n' && p.sbat[j]) j++;
		struct sbat e;
		if (sbat_line((const char *)p.sbat + i, j - i, &e, NULL, 0)) {
			printf("%s\"%s,%lu\"", fs ? "" : ",", e.name, e.gen); fs = 0;
			for (size_t k = 0; k < nL && nw < 64; k++)
				if (!strcmp(L[k].name, e.name) && e.gen < L[k].gen) snprintf(W[nw++].t, sizeof W->t, "SBAT: its %s is generation %lu, and the level revokes below %lu", e.name, e.gen, L[k].gen);
		}
		if (j < p.sbatl && !p.sbat[j]) break;
		i = j + 1;
	}
	printf("],\"revoked\":%s,\"why\":[", nw ? "true" : "false");
	for (int i = 0; i < nw; i++) { if (i) putchar(','); jstr(W[i].t); }
	printf("]}");
	free(d); return nw ? 1 : 0;
}
static int usage(void) { fprintf(stderr, "usage: rudolf-sbguard check [--dbx FILE]... [--sbat FILE]... NAME=EFI...\n       rudolf-sbguard hash EFI\n"); return 2; }
/* Everything is read first, as the caller (root, for the drive's EFI system partition) could; then, run as root, this
   program becomes nobody (no groups, no capability, no_new_privs) before it parses a byte: a list given by a request is
   read by nothing that could change the computer. */
static void drop(void)
{
	if (geteuid() != 0) return;
	if (setgroups(0, NULL) || setgid(65534) || setuid(65534) || !setuid(0)) { fprintf(stderr, "rudolf-sbguard: cannot become nobody\n"); exit(2); }
	prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
}
struct in { unsigned char *d; size_t n; int err; };
int main(int argc, char **argv)
{
	if (argc == 3 && !strcmp(argv[1], "hash")) {
		size_t n; unsigned char *d = slurp(argv[2], &n, MAXFILE); if (!d) { perror(argv[2]); return 2; }
		drop();
		struct pe p; memset(&p, 0, sizeof p); p.d = d; p.n = n; pe_read(&p);
		if (p.bad) { fprintf(stderr, "%s: %s\n", argv[2], p.bad); return 2; }
		char hx[65]; hex(p.hash, 32, hx); puts(hx); free(d); return 0;
	}
	if (argc < 3 || strcmp(argv[1], "check")) return usage();
	int i = 2;
	struct { const char *kind, *path, *form; struct in in; } lists[32]; int nl = 0;
	for (; i + 1 < argc && (!strcmp(argv[i], "--dbx") || !strcmp(argv[i], "--sbat")); i += 2) {
		if (nl == 32) return usage();
		lists[nl].kind = argv[i] + 2; lists[nl].path = argv[i + 1]; lists[nl].form = NULL;
		lists[nl].in.d = slurp(argv[i + 1], &lists[nl].in.n, MAXLIST); lists[nl].in.err = errno; nl++;
	}
	if (i >= argc || argc - i > 32) return usage();
	struct in files[32];
	for (int k = i; k < argc; k++) { char *eq = strchr(argv[k], '='); const char *pth = eq ? eq + 1 : argv[k]; files[k - i].d = slurp(pth, &files[k - i].n, MAXFILE); files[k - i].err = errno; }
	drop();
	for (int k = 0; k < nl; k++) {
		unsigned char *d = lists[k].in.d; size_t n = lists[k].in.n; const char *form = NULL;
		int bad = !d ? -2 : !strcmp(lists[k].kind, "dbx") ? take_list(d, n, &form) : (form = "level", take_sbat(d, n));
		if (bad) {
			printf("{\"ok\":false,\"safe\":false,\"why\":");
			char m[600]; snprintf(m, sizeof m, "%s: %s", lists[k].path, bad == -2 ? strerror(lists[k].in.err) : !strcmp(lists[k].kind, "dbx") ? "not a forbidden-signature list (dbx), as a variable, a list or an update" : "not an SBAT level");
			jstr(m); printf("}\n"); return 2;
		}
		lists[k].form = form; free(d);
	}
	printf("{\"ok\":true,\"lists\":{\"dbx\":{\"hashes\":%zu,\"certificates\":%zu,\"certificate_hashes\":%zu,\"other\":%zu},\"sbat\":", nH, nC, nT, nOther);
	if (nL) { printf("{\"date\":"); jstr(Ldate); printf(",\"components\":["); for (size_t k = 0; k < nL; k++) printf("%s\"%s,%lu\"", k ? "," : "", L[k].name, L[k].gen); printf("]}"); } else printf("null");
	printf(",\"read\":["); for (int k = 0; k < nl; k++) { printf("%s{\"kind\":\"%s\",\"form\":\"%s\",\"path\":", k ? "," : "", lists[k].kind, lists[k].form); jstr(lists[k].path); printf("}"); }
	printf("]},\"files\":[");
	int worst = 0;
	for (int k = i; k < argc; k++) {
		char *eq = strchr(argv[k], '='); char nm[64];
		if (!eq || eq == argv[k] || eq - argv[k] >= (long)sizeof nm) snprintf(nm, sizeof nm, "%.63s", argv[k]);
		else snprintf(nm, sizeof nm, "%.*s", (int)(eq - argv[k]), argv[k]);
		int r = check_one(nm, files[k - i].d, files[k - i].n, files[k - i].err, k == i);
		if (r == 1 && worst == 0) worst = 1;
		if (r == 2) worst = 2;
	}
	printf("],\"safe\":%s}\n", worst ? "false" : "true");
	return worst;
}
