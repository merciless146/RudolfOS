/* rudolf-update - automatic system updates for Rudolf OS. GPL-2.0-or-later.
 *
 * The system is five files: vmlinuz (kernel with its start-up initramfs) and the layers base.sfs,
 * chromium.sfs, desktop.sfs and modules.sfs. An update is assembled in the spare one of two slots on
 * RUDOLFDATA (/persist/os/system/a and b) while the running system stays untouched; the disc's start-up
 * script then starts it with kexec, and gives up on it after two failed starts (see initramfs/init).
 *
 * A release is a signed manifest (manifest.txt + manifest.sig, Ed25519, the same keys as rpk) listing each
 * file's size and SHA-256. Files are fetched as deltas: every file has a .rzs control file holding a weak
 * rolling checksum and a strong checksum (first 8 bytes of SHA-256) per 4 KB block - the zsync method. The
 * device finds the blocks it already has anywhere in its current files and downloads only the rest with
 * HTTP range requests (libcurl, loaded when needed; BusyBox wget is the fallback for whole files).
 *
 *   rudolf-update status            JSON for the desktop
 *   rudolf-update check             fetch and verify the newest manifest
 *   rudolf-update download          assemble the new release in the spare slot, ready for the next start
 *   rudolf-update boot-ok           the desktop came up: keep the slot that is being tried
 *   rudolf-update rollback          go back to the previous system at the next start
 *   rudolf-update recovery          (1.5.9) refresh the official recovery system (slot r) from the running slot
 *   rudolf-update developer on KEY URL | off    (1.5.9, plan 8.3) Developer mode: one more trusted key (a developer's
 *                                   publisher key) and their update address; off: back to the official ones only
 *   rudolf-update return-official keep|erase    (1.5.9, plan 8.5) back to the official Rudolf OS at the next start
 *   rudolf-update stable-info       (1.6.0) JSON: the last stable release, whether this system is one, and whether
 *                                   going back to it is possible here (the data's layout); from what check saw
 *   rudolf-update to-stable         (1.6.0) Roll back to the last stable version: that release at the next start (from the
 *                                   other slot when it holds it, else downloaded), beta versions off
 *   rudolf-update anyway            (1.6.3 Part 19) an update held because an installed system extension (NVIDIA's driver)
 *                                   has no build for it yet: downloaded anyway, the open driver used until it has one
 *   rudolf-update ext-catchup       (1.6.3 Part 19) the running slot's builds of its installed extensions, when they are
 *                                   not there yet (after "anyway"): kept in the slot, installed at the next start
 *   rudolf-update set url URL | set auto 0|1
 *   rudolf-update rzs-make FILE OUT.rzs     (build side) write a delta control file
 *   rudolf-update fetch URL OUT             (1.5.7, Make a stick) a release's boot image from github.com */
#define _GNU_SOURCE
#include <ctype.h>
#include <dlfcn.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#include <openssl/evp.h>

#define BS 4096
#define NL 5
static const char *LAYERS[NL] = {"vmlinuz", "base", "chromium", "desktop", "modules"};
static char SYSD[256] = "/persist/os/system", MEDIA[256] = "/live/media", CONFP[256] = "/persist/os/update.conf";
static char KEYF[256] = "/etc/rudolf/rpk-keys", SLOTF[256] = "/etc/rudolf/slot";

static void die(const char *f, ...) { va_list a; va_start(a, f); fputs("rudolf-update: ", stderr); vfprintf(stderr, f, a); fputc('\n', stderr); va_end(a); exit(1); }
static int NOSAY;   /* (1.6.0: check-url prints JSON only) */
static void say(const char *f, ...) { if (NOSAY) return; va_list a; va_start(a, f); vprintf(f, a); putchar('\n'); fflush(stdout); va_end(a); }
static char *slurp(const char *path, size_t *len)
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return NULL;
	size_t cap = 65536, n = 0; char *b = malloc(cap); ssize_t r;
	while ((r = read(f, b + n, cap - n - 1)) > 0) { n += r; if (n + 1 >= cap) { cap *= 2; b = realloc(b, cap); } }
	close(f); b[n] = 0; if (len) *len = n; return b;
}
static int write_file(const char *path, const char *text)
{
	char t[600]; snprintf(t, sizeof t, "%s.new", path);
	FILE *o = fopen(t, "w"); if (!o) return -1; fputs(text, o); fflush(o); fsync(fileno(o)); fclose(o);
	return rename(t, path);
}
static void jstr(const char *s) { putchar('"'); for (; s && *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') printf("\\%c", c); else if (c < 0x20) printf("\\u%04x", c); else putchar(c); } putchar('"'); }
static int spawn(char *const argv[]) { pid_t p = fork(); if (!p) { execvp(argv[0], argv); _exit(127); } int st; waitpid(p, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : -1; }
static void mkdirs(const char *d) { char t[512]; snprintf(t, sizeof t, "%s", d); for (char *p = t + 1; *p; p++) if (*p == '/') { *p = 0; mkdir(t, 0755); *p = '/'; } mkdir(t, 0755); }

/* ---------------- key = value files (state, config, RELEASE) */
typedef struct { char k[16][24]; char v[16][300]; int n; } kv_t;
static void kv_read(const char *path, kv_t *m, char sep)
{
	m->n = 0; char *t = slurp(path, NULL); if (!t) return;
	for (char *l = strtok(t, "\n"); l && m->n < 16; l = strtok(NULL, "\n")) {
		char *e = strchr(l, sep); if (!e) continue; *e = 0;
		snprintf(m->k[m->n], 24, "%s", l); snprintf(m->v[m->n], 300, "%s", e + 1); m->n++;
	}
	free(t);
}
static const char *kv(kv_t *m, const char *k) { for (int i = 0; i < m->n; i++) if (!strcmp(m->k[i], k)) return m->v[i]; return ""; }
static void kv_set(kv_t *m, const char *k, const char *v)
{
	for (int i = 0; i < m->n; i++) if (!strcmp(m->k[i], k)) { snprintf(m->v[i], 300, "%s", v); return; }
	if (m->n < 16) { snprintf(m->k[m->n], 24, "%s", k); snprintf(m->v[m->n], 300, "%s", v); m->n++; }
}
static int kv_write(const char *path, kv_t *m, char sep)
{
	char buf[6000]; size_t o = 0; for (int i = 0; i < m->n && o < sizeof buf - 400; i++) o += snprintf(buf + o, sizeof buf - o, "%s%c%s\n", m->k[i], sep, m->v[i]);
	return write_file(path, buf);
}

/* ---------------- crypto */
static unsigned char KEYS[8][32]; static int NKEYS, NOFF;
/* 1.5.9 (plan 8.3): Developer mode's extra key, kept on RUDOLFDATA (never in the system image); the official keys
   (KEYF, the system image's list) come first, and only they count for the recovery system and "Official" */
static char EXTRAF[256] = "/persist/etc/rudolf/extra-keys";
static int key_line(char *l, unsigned char out[32]) { while (isspace((unsigned char)*l)) l++; if (*l == '#') return 0; char *e = l; while (*e && !isspace((unsigned char)*e)) e++; *e = 0; unsigned char raw[64]; if (strlen(l) == 44 && EVP_DecodeBlock(raw, (unsigned char *)l, 44) >= 32) { memcpy(out, raw, 32); return 1; } return 0; }
static void load_file_keys(const char *path) { char *t = slurp(path, NULL); if (!t) return; for (char *l = strtok(t, "\n"); l && NKEYS < 8; l = strtok(NULL, "\n")) if (key_line(l, KEYS[NKEYS])) NKEYS++; free(t); }
static void load_keys(void)
{
	NKEYS = 0; load_file_keys(KEYF); NOFF = NKEYS;
	if (!access(EXTRAF, F_OK)) load_file_keys(EXTRAF);
}
/* which key signed: 1..NKEYS, 0 for none (the official ones are 1..NOFF) */
static int verify(const unsigned char *msg, size_t len, const unsigned char *sig)
{
	for (int i = 0; i < NKEYS; i++) {
		EVP_PKEY *k = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, KEYS[i], 32); if (!k) continue;
		EVP_MD_CTX *c = EVP_MD_CTX_new(); int ok = EVP_DigestVerifyInit(c, NULL, NULL, NULL, k) == 1 && EVP_DigestVerify(c, sig, 64, msg, len) == 1;
		EVP_MD_CTX_free(c); EVP_PKEY_free(k); if (ok) return i + 1;
	}
	return 0;
}
static int official(int v) { return v > 0 && v <= NOFF; }
static int sha256_file(const char *path, char hex[65])
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return -1;
	EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_DigestInit_ex(c, EVP_sha256(), NULL);
	static unsigned char buf[1 << 20]; ssize_t n; while ((n = read(f, buf, sizeof buf)) > 0) EVP_DigestUpdate(c, buf, n);
	close(f); unsigned char md[32]; unsigned ml; EVP_DigestFinal_ex(c, md, &ml); EVP_MD_CTX_free(c);
	for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", md[i]); return 0;
}
static void strong(const unsigned char *p, size_t n, unsigned char out[8])
{
	unsigned char md[32], pad[BS]; unsigned ml;
	if (n < BS) { memcpy(pad, p, n); memset(pad + n, 0, BS - n); p = pad; }
	EVP_Digest(p, BS, md, &ml, EVP_sha256(), NULL); memcpy(out, md, 8);
}
/* rsync's rolling checksum over one block */
static uint32_t weak(const unsigned char *p, size_t n)
{
	uint32_t a = 0, b = 0; for (size_t i = 0; i < BS; i++) { unsigned x = i < n ? p[i] : 0; a += x; b += (BS - i) * x; }
	return (a & 0xffff) | (b & 0xffff) << 16;
}

/* ---------------- delta control files (.rzs): "RZS1", u32 block size, u64 file size, then per block u32 weak + 8 bytes strong */
static int rzs_make(const char *file, const char *out)
{
	int f = open(file, O_RDONLY); if (f < 0) die("cannot read %s", file);
	struct stat st; fstat(f, &st); size_t n = st.st_size, nb = (n + BS - 1) / BS;
	unsigned char *m = n ? mmap(NULL, n, PROT_READ, MAP_PRIVATE, f, 0) : NULL;
	FILE *o = fopen(out, "wb"); if (!o) die("cannot write %s", out);
	uint32_t bs = BS; uint64_t sz = n; fwrite("RZS1", 1, 4, o); fwrite(&bs, 4, 1, o); fwrite(&sz, 8, 1, o);
	for (size_t i = 0; i < nb; i++) { size_t l = n - i * BS < BS ? n - i * BS : BS; uint32_t w = weak(m + i * BS, l); unsigned char s[8]; strong(m + i * BS, l, s); fwrite(&w, 4, 1, o); fwrite(s, 8, 1, o); }
	fclose(o); if (m) munmap(m, n); close(f); return 0;
}

/* ---------------- HTTP (libcurl via dlopen; BusyBox wget for whole files when libcurl is missing) */
typedef void CURL;
static struct { void *h; int (*global_init)(long); CURL *(*init)(void); int (*setopt)(CURL *, int, ...); int (*perform)(CURL *); int (*getinfo)(CURL *, int, ...); void (*cleanup)(CURL *); const char *(*strerror)(int); } C;
static CURL *CH;
static int curl_up(void)
{
	if (CH) return 1;
	if (!(C.h = dlopen("libcurl.so.4", RTLD_NOW))) return 0;
	C.global_init = dlsym(C.h, "curl_global_init"); C.init = dlsym(C.h, "curl_easy_init"); C.setopt = dlsym(C.h, "curl_easy_setopt");
	C.perform = dlsym(C.h, "curl_easy_perform"); C.getinfo = dlsym(C.h, "curl_easy_getinfo"); C.cleanup = dlsym(C.h, "curl_easy_cleanup"); C.strerror = dlsym(C.h, "curl_easy_strerror");
	if (!C.global_init || !C.init || !C.setopt || !C.perform || !C.getinfo) return 0;
	C.global_init(3); CH = C.init(); return CH != NULL;
}
typedef struct { FILE *f; off_t at, limit; long long got; } sink_t;
static size_t wcb(char *p, size_t s, size_t n, void *u) { sink_t *k = u; size_t len = s * n; if (k->limit >= 0 && k->got + (long long)len > k->limit) return 0; if (fwrite(p, 1, len, k->f) != len) return 0; k->got += len; return len; }
/* GET url (or a byte range of it) into f at its current position; returns 0 when complete */
static int http_get(const char *url, FILE *f, long long from, long long to)
{
	if (curl_up()) {
		sink_t k = {f, 0, to >= 0 ? to - from + 1 : -1, 0}; char range[64];
		C.setopt(CH, 10002, url); C.setopt(CH, 20011, wcb); C.setopt(CH, 10001, &k); C.setopt(CH, 52, 1L); C.setopt(CH, 45, 1L);
		C.setopt(CH, 78, 30L); C.setopt(CH, 19, 1L); C.setopt(CH, 20, 60L); C.setopt(CH, 10018, "rudolf-update/1");
		if (!access("/etc/ssl/certs/ca-certificates.crt", R_OK)) C.setopt(CH, 10065, "/etc/ssl/certs/ca-certificates.crt");
		if (to >= 0) { snprintf(range, sizeof range, "%lld-%lld", from, to); C.setopt(CH, 10007, range); } else C.setopt(CH, 10007, (char *)NULL);
		int r = C.perform(CH); long code = 0; C.getinfo(CH, 0x200002, &code);
		if (r) { say("  download error: %s", C.strerror ? C.strerror(r) : "failed"); return -1; }
		if (to >= 0 && code != 206) { say("  the server does not send parts of files (HTTP %ld)", code); return -2; }
		if (to >= 0 && k.got != to - from + 1) return -1;
		return 0;
	}
	if (to >= 0) return -2;
	char tmp[] = "/tmp/rudolf-update-XXXXXX"; int fd = mkstemp(tmp); if (fd < 0) return -1; close(fd);
	char *a[] = {"wget", "-q", "-T", "60", "-O", tmp, (char *)url, NULL}; int r = spawn(a);
	if (!r) { FILE *i = fopen(tmp, "rb"); char b[65536]; size_t n; while (i && (n = fread(b, 1, sizeof b, i)) > 0) fwrite(b, 1, n, f); if (i) fclose(i); }
	unlink(tmp); return r ? -1 : 0;
}
static int http_to_file(const char *url, const char *path)
{
	FILE *f = fopen(path, "wb"); if (!f) return -1; int r = http_get(url, f, 0, -1); if (fclose(f)) r = -1; if (r) unlink(path); return r;
}

/* ---------------- delta download */
typedef struct { uint32_t w; unsigned char s[8]; } blk_t;
static int delta_fetch(const char *url, const char *rzs_url, char seeds[][300], int nseeds, const char *out, long long size, long long *dl)
{
	char cp[400]; snprintf(cp, sizeof cp, "%s.rzs", out);
	if (http_to_file(rzs_url, cp)) return -1;
	size_t cl; unsigned char *c = (unsigned char *)slurp(cp, &cl); unlink(cp);
	if (!c || cl < 16 || memcmp(c, "RZS1", 4) || *(uint32_t *)(c + 4) != BS || (long long)*(uint64_t *)(c + 8) != size) { free(c); return -1; }
	size_t nb = (size + BS - 1) / BS; if (cl != 16 + nb * 12) { free(c); return -1; }
	blk_t *B = malloc(nb * sizeof *B); for (size_t i = 0; i < nb; i++) { memcpy(&B[i].w, c + 16 + i * 12, 4); memcpy(B[i].s, c + 20 + i * 12, 8); }
	free(c);
	/* hash table weak -> first block, chained */
	size_t hs = 1; while (hs < nb * 2) hs <<= 1;
	int64_t *head = malloc(hs * sizeof *head), *nxt = malloc(nb * sizeof *nxt); for (size_t i = 0; i < hs; i++) head[i] = -1;
	for (size_t i = 0; i < nb; i++) { size_t h = (B[i].w * 2654435761u) & (hs - 1); nxt[i] = head[h]; head[h] = i; }
	unsigned char *have = calloc(nb, 1); size_t got = 0;
	int of = open(out, O_RDWR | O_CREAT | O_TRUNC, 0644); if (of < 0 || ftruncate(of, size)) { free(B); return -1; }
	for (int s = 0; s < nseeds && got < nb; s++) {
		int sf = open(seeds[s], O_RDONLY); if (sf < 0) continue;
		struct stat st; fstat(sf, &st); size_t n = st.st_size; if (n < BS) { close(sf); continue; }
		unsigned char *m = mmap(NULL, n, PROT_READ, MAP_PRIVATE, sf, 0); close(sf); if (m == MAP_FAILED) continue;
		madvise(m, n, MADV_SEQUENTIAL);
		uint32_t a = 0, b = 0; for (size_t i = 0; i < BS; i++) { a += m[i]; b += (BS - i) * m[i]; }
		size_t i = 0;
		for (;;) {
			uint32_t w = (a & 0xffff) | (b & 0xffff) << 16; int hit = 0;
			for (int64_t j = head[(w * 2654435761u) & (hs - 1)]; j >= 0; j = nxt[j]) {
				if (B[j].w != w) continue;
				unsigned char sv[8]; strong(m + i, BS, sv);
				if (memcmp(sv, B[j].s, 8)) continue;
				/* every wanted block with this content */
				for (int64_t k = j; k >= 0; k = nxt[k]) if (!have[k] && B[k].w == w && !memcmp(B[k].s, sv, 8)) {
					size_t l = (size_t)size - k * BS < BS ? (size_t)size - k * BS : BS;
					if (pwrite(of, m + i, l, (off_t)k * BS) == (ssize_t)l) { have[k] = 1; got++; }
				}
				hit = 1; break;
			}
			if (hit) { i += BS; if (i + BS > n) break; a = b = 0; for (size_t q = 0; q < BS; q++) { a += m[i + q]; b += (BS - q) * m[i + q]; } continue; }
			if (i + BS >= n) break;
			unsigned xo = m[i], xn = m[i + BS]; a = a - xo + xn; b = b - BS * xo + a; i++;
		}
		munmap(m, n);
	}
	say("  %zu of %zu blocks (%lld%%) already here", got, nb, nb ? (long long)got * 100 / nb : 100);
	/* fetch the rest as ranges, joining near ones */
	FILE *f = fdopen(of, "r+b"); int r = 0; *dl = 0;
	for (size_t i = 0; i < nb && !r;) {
		if (have[i]) { i++; continue; }
		/* one request per run of missing blocks; runs closer than 8 blocks are joined (up to 16 MB a request) */
		size_t j = i, k = i + 1;
		while (k < nb && k - i < 4096) {
			if (!have[k]) { j = k++; continue; }
			size_t g = k; while (g < nb && have[g] && g - k <= 8) g++;
			if (g < nb && !have[g] && g - k <= 8) { j = g; k = g + 1; } else break;
		}
		long long from = (long long)i * BS, to = (long long)(j + 1) * BS - 1; if (to >= size) to = size - 1;
		fseeko(f, from, SEEK_SET);
		r = http_get(url, f, from, to); if (!r) *dl += to - from + 1;
		for (size_t q = i; q <= j; q++) have[q] = 1;
		i = j + 1;
	}
	if (fclose(f)) r = -1;
	free(B); free(head); free(nxt); free(have);
	return r;
}

/* ---------------- 1.6.2 (docs/plan-1.6.2.md Part 31): the system layers' compression
   A layer's compression is in its own squashfs superblock ("hsqs", then the compression's number in the 16 bits at byte
   20: 1 zlib, 2 lzma, 3 lzo, 4 xz, 5 lz4, 6 zstd). What a release's kernel reads is in its signed release list, the line
   "squashfs xz zstd zlib" that make_release.py writes from that kernel's build configuration (CONFIG_SQUASHFS_XZ, ...),
   with a row "C NAME COMPRESSION BLOCKSIZE" per layer; a list without the line is from before 1.6.2, whose kernels read
   xz and zlib only (iso/kconfig.sh). The kernel that reads a slot's layers is that slot's own (the start-up hands over
   to it with kexec before it mounts them), so an update, the recovery system and a stick are each checked against their
   own release's kernel; the running kernel only for what it mounts itself (a stick's base layer, for its keys). */
static const char *SQN[7] = {"?", "zlib", "lzma", "lzo", "xz", "lz4", "zstd"};
#define SQ_OLD (1 << 1 | 1 << 4)
static int sq_mask(const char *s)
{
	int m = 0; char w[16];
	for (int n; sscanf(s, " %15s%n", w, &n) == 1; s += n) for (int i = 1; i < 7; i++) if (!strcmp(w, SQN[i])) m |= 1 << i;
	return m;
}
/* the compression of a squashfs image: its number, 0 when the file is not one (the start-up's own checks refuse that) */
static int sq_comp(const char *path)
{
	unsigned char h[32]; int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return 0;
	ssize_t r = pread(f, h, sizeof h, 0); close(f);
	if (r != (ssize_t)sizeof h || memcmp(h, "hsqs", 4)) return 0;
	int c = h[20] | h[21] << 8; return c > 0 && c < 7 ? c : 7;
}
/* (its block size, the 32 bits at byte 12; 0 when not one) */
static long sq_block(const char *path)
{
	unsigned char h[16]; int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return 0;
	ssize_t r = pread(f, h, sizeof h, 0); close(f);
	return r == (ssize_t)sizeof h && !memcmp(h, "hsqs", 4) ? (long)(h[12] | h[13] << 8 | h[14] << 16 | (unsigned long)h[15] << 24) : 0;
}
static const char *sq_name(int c) { return c > 0 && c < 7 ? SQN[c] : "an unknown compression"; }
static void sq_list(int m, char *o, size_t n) { *o = 0; for (int i = 1; i < 7; i++) if (m & 1 << i) { if (*o) strncat(o, " and ", n - strlen(o) - 1); strncat(o, SQN[i], n - strlen(o) - 1); } }

/* ---------------- manifest */
typedef struct { char name[16], sha[65], file[400]; long long size; } lay_t;
typedef struct { long long serial; char version[64], released[16], expires[16], notes[300], chromium[64], kernel[64]; int urgent; lay_t L[NL]; int nl;
	int datafmt, rmin, rmax;   /* (1.6.0: the data layout the release keeps, and the oldest and newest it reads; 0: no record) */
	int sqr, sqc[NL], sqb[NL]; } man_t;   /* (1.6.2, Part 31: what its kernel reads layers in, and each layer's compression: sq_*) */
/* (1.6.2, Part 31: a row "C NAME COMPRESSION BLOCKSIZE") */
static int sq_layer_n(const char *n) { for (int i = 1; i < NL; i++) if (!strcmp(n, LAYERS[i])) return i; return 0; }
static void sq_row(man_t *m, const char *row)
{
	char n[16], c[16]; long bs = 0; if (sscanf(row, "%15[^\t]\t%15[^\t]\t%ld", n, c, &bs) < 2) return;
	int i = sq_layer_n(n), k = sq_mask(c); if (!i || !k) return;
	for (int b = 1; b < 7; b++) if (k == 1 << b) m->sqc[i] = b;
	if (bs > 0 && bs <= 1048576) m->sqb[i] = (int)bs;
}
static int parse_manifest(char *t, man_t *m)
{
	memset(m, 0, sizeof *m);
	if (strncmp(t, "rudolf-system 1\n", 16)) return -1;
	for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
		if (!strncmp(l, "serial ", 7)) m->serial = atoll(l + 7);
		else if (!strncmp(l, "version ", 8)) snprintf(m->version, sizeof m->version, "%s", l + 8);
		else if (!strncmp(l, "released ", 9)) snprintf(m->released, sizeof m->released, "%s", l + 9);
		else if (!strncmp(l, "expires ", 8)) snprintf(m->expires, sizeof m->expires, "%s", l + 8);
		else if (!strncmp(l, "notes ", 6)) snprintf(m->notes, sizeof m->notes, "%s", l + 6);
		else if (!strncmp(l, "chromium ", 9)) snprintf(m->chromium, sizeof m->chromium, "%s", l + 9);
		else if (!strncmp(l, "kernel ", 7)) snprintf(m->kernel, sizeof m->kernel, "%s", l + 7);
		else if (!strncmp(l, "urgent ", 7)) m->urgent = atoi(l + 7);
		else if (!strncmp(l, "datafmt ", 8)) m->datafmt = atoi(l + 8);
		else if (!strncmp(l, "squashfs ", 9)) m->sqr = sq_mask(l + 9);
		else if (!strncmp(l, "C\t", 2)) sq_row(m, l + 2);
		else if (!strncmp(l, "readsfmt ", 9)) { int a = 0, b = 0; if (sscanf(l + 9, "%d-%d", &a, &b) == 2 && a > 0 && b >= a) { m->rmin = a; m->rmax = b; } }
		else if (!strncmp(l, "L\t", 2) && m->nl < NL) {
			lay_t *y = &m->L[m->nl]; char *p = l + 2, *f[4]; int k = 0;
			for (char *s = strtok_r(p, "\t", &p); s && k < 4; s = strtok_r(NULL, "\t", &p)) f[k++] = s;
			if (k < 4) continue;
			snprintf(y->name, sizeof y->name, "%s", f[0]); y->size = atoll(f[1]); snprintf(y->sha, sizeof y->sha, "%s", f[2]); snprintf(y->file, sizeof y->file, "%s", f[3]);
			int known = 0; for (int i = 0; i < NL; i++) if (!strcmp(y->name, LAYERS[i])) known = 1;
			const char *fp = y->file; while (!strncmp(fp, "../", 3)) fp += 3;
			if (known && strlen(y->sha) == 64 && !strstr(fp, "..")) m->nl++;
		}
	}
	return m->serial > 0 && m->nl == NL ? 0 : -1;
}
static lay_t *mlayer(man_t *m, const char *n) { for (int i = 0; i < m->nl; i++) if (!strcmp(m->L[i].name, n)) return &m->L[i]; return NULL; }
/* (1.6.2, Part 31: the layers' compression against what the release's kernel reads) */
static int sq_reads(const man_t *m) { return m->sqr ? m->sqr : SQ_OLD; }
static void sq_why(const man_t *m, const char *layer, int c, char *why, size_t n)
{
	char r[64]; sq_list(sq_reads(m), r, sizeof r);
	snprintf(why, n, "Refused: Rudolf OS %s's %s layer is packed with %s, which its own kernel (Linux %s) cannot read (it reads %s%s), so it "
		"could not start. Nothing was changed.", m->version, layer, sq_name(c), *m->kernel ? m->kernel : "of that release", r,
		m->sqr ? "" : ", as every kernel before Rudolf OS 1.6.2");
}
/* the signed list: every layer's listed compression one its kernel reads; 1, or 0 with why */
static int sq_list_ok(const man_t *m, char *why, size_t n)
{
	for (int i = 1; i < NL; i++) if (m->sqc[i] && !(sq_reads(m) & 1 << m->sqc[i])) { sq_why(m, LAYERS[i], m->sqc[i], why, n); return 0; }
	return 1;
}
/* a layer's file (its SHA-256 already the list's): its own compression, the list's row and the kernel's; 1, or 0 with why */
static int sq_file_ok(const man_t *m, const char *layer, const char *path, char *why, size_t n)
{
	int c = sq_comp(path), i = sq_layer_n(layer); if (!c || !i) return 1;
	if (m->sqc[i] && m->sqc[i] != c) { snprintf(why, n, "Refused: Rudolf OS %s's %s layer is packed with %s, not with %s as its signed release list says. Nothing was changed.", m->version, layer, sq_name(c), sq_name(m->sqc[i])); return 0; }
	if (!(sq_reads(m) & 1 << c)) { sq_why(m, layer, c, why, n); return 0; }
	return 1;
}

/* ---------------- where things are */
/* 1.5.8: r is a stick's rescue system (Make a stick keeps it; updates never write it, they only ever choose a or b) */
static void booted(char *s) { char *t = slurp(SLOTF, NULL); snprintf(s, 8, "%s", t && (t[0] == 'a' || t[0] == 'b' || t[0] == 'r') ? (t[1] = 0, t) : "disc"); free(t); }
static void cur_release(kv_t *r) { char s[8], p[400]; booted(s); if (strcmp(s, "disc")) snprintf(p, sizeof p, "%s/%s/RELEASE", SYSD, s); else snprintf(p, sizeof p, "%s/rudolf/release", MEDIA); kv_read(p, r, ' '); }
static void layer_path(const char *slot, const char *n, char *out, size_t sz)
{
	/* a slot holds the files that differ from the disc; the rest come from the disc */
	if (strcmp(slot, "disc")) { snprintf(out, sz, "%s/%s/%s%s", SYSD, slot, n, strcmp(n, "vmlinuz") ? ".sfs" : ""); if (!access(out, R_OK)) return; }
	if (!strcmp(n, "vmlinuz")) snprintf(out, sz, "%s/boot/vmlinuz", MEDIA); else snprintf(out, sz, "%s/rudolf/%s.sfs", MEDIA, n);
}
static void url_join(const char *base, const char *file, char *out, size_t n)
{
	if (strstr(file, "://")) { snprintf(out, n, "%s", file); return; }
	/* "../files/<serial>/x": the channel folder's parent holds the files of every release */
	char b[500]; snprintf(b, sizeof b, "%s", base); while (strlen(b) > 1 && b[strlen(b) - 1] == '/') b[strlen(b) - 1] = 0;
	while (!strncmp(file, "../", 3)) { char *sl = strrchr(b, '/'); if (sl && sl > strstr(b, "://") + 2) *sl = 0; file += 3; }
	snprintf(out, n, "%s/%s", b, file);
}

/* 1.5.7: what this start is. A disc layer only counts as part of an update when the disc is on the same drive as
   RUDOLFDATA (an installed computer, or a USB drive with its own RUDOLFDATA): a USB stick or a disc used to start a
   computer goes away. On the Vivobook, 1.5.6 running from a rescue stick put an update in the spare slot that took
   its Chromium layer from the stick, and scheduled it: without the stick that system could not start.
   RU_CMDLINE, RU_MOUNTS and RU_SYSBLOCK move these for the host test. */
static char CMDF[256] = "/etc/rudolf/cmdline", MOUNTSF[256] = "/proc/mounts", SYSBLK[256] = "/sys/block";
static int recovery_start(void)
{
	char *c = slurp(CMDF, NULL); if (!c) c = slurp("/proc/cmdline", NULL);
	int r = c && strstr(c, "rudolf.recovery=1") != NULL; free(c); return r;
}
/* the device mounted on DIR (from /proc/mounts), or "" */
static void mount_dev(const char *dir, char *out, size_t n)
{
	out[0] = 0; char *t = slurp(MOUNTSF, NULL); if (!t) return;
	for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
		char d[300], m[300]; if (sscanf(l, "%299s %299s", d, m) == 2 && !strcmp(m, dir)) { snprintf(out, n, "%s", d); break; }
	}
	free(t);
}
/* the whole disk under a device: /dev/nvme0n1p3 -> nvme0n1, /dev/sda1 -> sda, /dev/loop3 -> its backing disk */
static void disk_of(const char *dev, char *out, size_t n)
{
	const char *b = strrchr(dev, '/'); b = b ? b + 1 : dev; char name[64]; snprintf(name, sizeof name, "%s", b);
	if (!strncmp(name, "loop", 4)) {
		char p[400]; snprintf(p, sizeof p, "%s/%s/loop/backing_file", SYSBLK, name); char *f = slurp(p, NULL);
		if (f) { char *nl = strchr(f, '\n'); if (nl) *nl = 0; if (!strncmp(f, "/dev/", 5)) { disk_of(f, out, n); free(f); return; } free(f); }
		snprintf(out, n, "%s", name); return;
	}
	size_t l = strlen(name);
	if (!strncmp(name, "nvme", 4) || !strncmp(name, "mmcblk", 6)) { char *pp = strrchr(name, 'p'); if (pp && pp > name + 4 && isdigit((unsigned char)pp[1])) *pp = 0; }
	else { while (l && isdigit((unsigned char)name[l - 1])) name[--l] = 0; }
	snprintf(out, n, "%s", name);
}
static int media_permanent(void)
{
	char md[300], pd[300], a[64], b[64]; mount_dev(MEDIA, md, sizeof md); mount_dev("/persist", pd, sizeof pd);
	/* (1.6.4 Part 4: an encrypted RUDOLFDATA is mounted through its mapping: its own partition, persist-raw, names the drive) */
	{ char *rw = slurp(getenv("RU_PERSIST_RAW") ? getenv("RU_PERSIST_RAW") : "/etc/rudolf/persist-raw", NULL);
	  if (rw) { char *nl = strchr(rw, '\n'); if (nl) *nl = 0; if (*pd && !strncmp(rw, "/dev/", 5)) snprintf(pd, sizeof pd, "%s", rw); free(rw); } }
	if (getenv("RU_PERSIST_DEV")) snprintf(pd, sizeof pd, "%s", getenv("RU_PERSIST_DEV"));
	if (!*md || !*pd) return 0;
	disk_of(md, a, sizeof a); disk_of(pd, b, sizeof b); return !strcmp(a, b);
}
/* updates change the installed system: not from a recovery start, and not from a system running off a stick or a
   disc that is not this computer's own drive */
static int may_change_system(int quiet)
{
	char bs[8]; snprintf(bs, sizeof bs, "%s", ""); { char *t = slurp(SLOTF, NULL); snprintf(bs, sizeof bs, "%s", t && (t[0] == 'a' || t[0] == 'b') ? "slot" : "disc"); free(t); }
	if (recovery_start()) { if (!quiet) say("Not in recovery mode: restart normally to update Rudolf OS."); return 0; }
	if (!strcmp(bs, "disc") && !media_permanent()) { if (!quiet) say("Not while Rudolf OS runs from a USB drive or disc: start it from this computer's own drive to update it."); return 0; }
	return 1;
}

/* (1.6.0: taken once per run: Return to official and Roll back to the last stable version download with the lock
   already held, and a second flock on a new descriptor of the same file is refused: "another update is running") */
static int LOCKED_;
static int lockf_(void) { if (LOCKED_) return 0; char p[300]; snprintf(p, sizeof p, "%s/.lock", SYSD); mkdirs(SYSD); int f = open(p, O_CREAT | O_RDWR | O_CLOEXEC, 0600); if (f >= 0 && !flock(f, LOCK_EX | LOCK_NB)) { LOCKED_ = 1; return 0; } return -1; }

/* speedtest (1.2.5, Task Manager's hardware check): how fast the update server answers here. Downloads the newest
   release's kernel (about 10 MB) into nothing; prints bytes and ms */
static int cmd_speedtest(void)
{
	kv_t cf; kv_read(CONFP, &cf, '='); const char *url = kv(&cf, "url");
	char def[300] = ""; if (!*url) { char *d = slurp("/etc/rudolf/update-url", NULL); if (d) { snprintf(def, sizeof def, "%s", d); char *nl = strchr(def, '\n'); if (nl) *nl = 0; free(d); } url = def; }
	if (!*url) { say("No update address is set."); return 2; }
	char mu[400], tmp[] = "/tmp/rudolf-speed-XXXXXX"; int fd = mkstemp(tmp); if (fd < 0) return 1; close(fd);
	snprintf(mu, sizeof mu, "%s/manifest.txt", url);
	if (http_to_file(mu, tmp)) { unlink(tmp); say("Could not reach the update server."); return 3; }
	size_t ml; char *t = slurp(tmp, &ml); unlink(tmp); man_t m;
	if (!t || parse_manifest(t, &m)) { free(t); say("The update server did not send a release list."); return 3; }
	lay_t *y = mlayer(&m, "vmlinuz"); if (!y) { free(t); return 3; }
	char u[600]; url_join(url, y->file, u, sizeof u); free(t);
	FILE *f = fopen("/dev/null", "wb"); if (!f) return 1;
	long long want = y->size;   /* the whole kernel, about 10 MB: any server, with or without libcurl */
	struct timespec a, b; clock_gettime(CLOCK_MONOTONIC, &a);
	int r = http_get(u, f, 0, -1);
	clock_gettime(CLOCK_MONOTONIC, &b); fclose(f);
	if (r) { say("The download from the update server failed."); return 3; }
	printf("bytes %lld\nms %lld\n", want, (long long)((b.tv_sec - a.tv_sec) * 1000 + (b.tv_nsec - a.tv_nsec) / 1000000));
	return 0;
}
/* 1.6.0 (owner, 2026-11-15): beta versions are opt-in. Settings › Update and recovery's "Get beta versions" (an
   administrator's name and password to turn on, checked by rudolfd) sets the official beta address; turned off, it
   sets the official stable address and "tostable": the next update brings the latest stable release even when its
   number is lower than the beta's that runs (the beta's numbers run ahead of stable's). Set by "set channel". */
#ifndef OFFICIAL_URL
#define OFFICIAL_URL "https://merciless146.github.io/RudolfOS/stable"
#endif
#include "origin.h"   /* 1.6.0 (plan Part 19): a fork's build switches between the fork's own channels */
static const char *off_url(int beta)
{
	static char b[2][300], o[300]; snprintf(o, sizeof o, "%s/stable", origin_get("pages"));
	const char *st = getenv("RU_OFFICIAL_URL") ? getenv("RU_OFFICIAL_URL") : o;
	if (!beta) { snprintf(b[0], sizeof b[0], "%s", st); return b[0]; }
	if (getenv("RU_OFFICIAL_BETA")) { snprintf(b[1], sizeof b[1], "%s", getenv("RU_OFFICIAL_BETA")); return b[1]; }
	size_t n = strlen(st); if (n > 7 && !strcmp(st + n - 7, "/stable")) snprintf(b[1], sizeof b[1], "%.*s/beta", (int)(n - 7), st); else snprintf(b[1], sizeof b[1], "%s", st);
	return b[1];
}
static void eff_url(kv_t *cf, char *o, size_t n)
{
	snprintf(o, n, "%s", kv(cf, "url"));
	if (!*o) { char *d = slurp("/etc/rudolf/update-url", NULL); if (d) { snprintf(o, n, "%s", d); char *nl = strchr(o, '\n'); if (nl) *nl = 0; free(d); } }
	size_t l = strlen(o); while (l && o[l - 1] == '/') o[--l] = 0;
}
/* 1.6.0 (plan-1.6.1 Part 16, moved to 1.6.0): the channel is the end of the address that is set, whatever repository:
   …/beta is the betas, …/stable the stable releases; Get beta versions switches between the two of the same repository */
static int ends_with(const char *s, const char *e) { size_t a = strlen(s), b = strlen(e); return a >= b && !strcmp(s + a - b, e); }
static int on_beta(kv_t *cf) { char u[300]; eff_url(cf, u, sizeof u); return ends_with(u, "/beta") || !strcmp(u, off_url(1)); }
/* the set address's other channel into o (1), or the address as it is (0: it ends in neither) */
static int chan_url(const char *u, int beta, char *o, size_t n)
{
	size_t l = strlen(u);
	if (ends_with(u, "/beta")) { snprintf(o, n, "%.*s/%s", (int)(l - 5), u, beta ? "beta" : "stable"); return 1; }
	if (ends_with(u, "/stable")) { snprintf(o, n, "%.*s/%s", (int)(l - 7), u, beta ? "beta" : "stable"); return 1; }
	snprintf(o, n, "%s", u); return 0;
}
/* whether a release (its serial) is the one to install: newer, or (leaving the betas) the stable one, whatever its number */
static int wanted(long long serial, long long cur)
{
	if (serial > cur) return 1;
	kv_t cf; kv_read(CONFP, &cf, '='); return !strcmp(kv(&cf, "tostable"), "1") && serial != cur && !on_beta(&cf);
}
/* 1.6.0 (the owner, 2026-11-16): Roll back to the last stable version, and what a release keeps of the person's data.
   Each release's list says the layout of the data it keeps ("datafmt N") and the layouts it can read ("readsfmt LO-HI");
   this system's own are below. Going back to an older release is refused, with what would break, when it cannot read
   the data on this computer. Releases published without the record are known by their versions (rel_fmt). Layouts:
     1  every account's files belong to the desktop's Linux user (rudolf, uid 1000): Rudolf OS before 1.5.9
     2  each account is its own Linux user (uid 1001 and up), its folder and files moved to it and its alone: 1.5.9
        (docs/plan-1.5.9.md 15.3), and 1.6.0, which only adds beside them (the keyring's files in the account's folder,
        signed system extensions in /persist/pkg, Messages, the month's mobile data): 1.5.9 leaves those alone.
   iso/datafmt (the build's record in each release list) must say the same: qt/host/tostable60_t.sh checks it. */
#define DATAFMT 2
#define READS_MIN 1
#define READS_MAX 2
static int ver_cmp(const char *v, int a, int b, int c) { int x = 0, y = 0, z = 0; sscanf(v ? v : "", "%d.%d.%d", &x, &y, &z); return x != a ? x - a : y != b ? y - b : z - c; }
static void rel_fmt(const man_t *m, int *f, int *lo, int *hi)
{
	if (m->datafmt > 0) { *f = m->datafmt; *lo = m->rmin > 0 ? m->rmin : m->datafmt; *hi = m->rmax > 0 ? m->rmax : m->datafmt; return; }
	/* (no record: 1.5.9 reads both layouts (it moves the first to the second at its first start) and keeps the second,
	   tested on the released 1.5.9 (qt/sb/t160r_t.py); anything older knows only the first) */
	if (ver_cmp(m->version, 1, 5, 9) >= 0) { *f = 2; *lo = 1; *hi = 2; } else { *f = 1; *lo = 1; *hi = 1; }
}
/* the layout of the data on this computer: the newest any release that started here wrote down (boot-ok), and at least
   this system's own (it is running on it now). /persist/os/datafmt, beside the system's slots */
static void dfmt_path(char *o, size_t n) { snprintf(o, n, "%s", SYSD); char *sl = strrchr(o, '/'); if (sl && sl != o) *sl = 0; strncat(o, "/datafmt", n - strlen(o) - 1); }
static int data_fmt(void) { char p[320]; dfmt_path(p, sizeof p); char *t = slurp(p, NULL); int f = t ? atoi(t) : 0; free(t); return f > DATAFMT ? f : DATAFMT; }
static void data_fmt_mark(void) { char p[320], v[16]; dfmt_path(p, sizeof p); int f = data_fmt(); char *t = slurp(p, NULL); int was = t ? atoi(t) : 0; free(t); if (was != f) { snprintf(v, sizeof v, "%d\n", f); write_file(p, v); } }
static const char *fmt_what(int f)
{
	return f == 1 ? "every account's files belong to one Linux user, the desktop's (as before Rudolf OS 1.5.9)"
	     : f == 2 ? "each account is its own Linux user, its folder and files belonging to it alone (since Rudolf OS 1.5.9)"
	     : "the accounts' files are kept in a newer way";
}
/* can release M read this computer's data? 1, or 0 with why (in plain words) */
static int compat(const man_t *m, char *why, size_t n)
{
	int f, lo, hi; rel_fmt(m, &f, &lo, &hi); int d = data_fmt();
	if (d >= lo && d <= hi) return 1;
	if (d > hi) snprintf(why, n, "Rudolf OS %s cannot read the accounts and files on this computer: here %s, and Rudolf OS %s only knows the way where %s. "
		"Going back to it would leave accounts whose folders and files it cannot open, so nothing was changed.", m->version, fmt_what(d), m->version, fmt_what(hi));
	else snprintf(why, n, "Rudolf OS %s no longer reads the accounts and files kept the way this computer keeps them (%s), so nothing was changed.", m->version, fmt_what(d));
	return 0;
}
/* what is new since an older release and not used by it while it runs (kept on the computer for when this one comes back) */
static const struct { int a, b, c; const char *what; } NOTUSED[] = {
	{1, 6, 0, "Linux apps' sign-ins saved in the keyring (new in 1.6.0) are not used: those apps may ask you to sign in again"},
	{1, 6, 0, "system extensions (such as USB printers) are not used"},
	{1, 6, 0, "Messages and the month's mobile data count are kept but not shown"},
};
static void notes_for(const man_t *m, void (*each)(const char *))
{
	for (size_t i = 0; i < sizeof NOTUSED / sizeof *NOTUSED; i++) if (ver_cmp(m->version, NOTUSED[i].a, NOTUSED[i].b, NOTUSED[i].c) < 0) each(NOTUSED[i].what);
}
static int COMPAT_GATE;   /* (to-stable: the release downloaded must read this computer's data) */
static void detach(char *const argv[], const char *log);
static void stable_fetch(void);
static int cmd_check(int quiet)
{
	kv_t cf; kv_read(CONFP, &cf, '='); const char *url = kv(&cf, "url");
	char def[300] = ""; if (!*url) { char *d = slurp("/etc/rudolf/update-url", NULL); if (d) { snprintf(def, sizeof def, "%s", d); char *nl = strchr(def, '\n'); if (nl) *nl = 0; free(d); } url = def; }
	if (!*url) { say("No update address is set (Settings > Update and recovery)."); return 2; }
	char mu[400], su[400], mp[300], sp[300]; snprintf(mu, sizeof mu, "%s/manifest.txt", url); snprintf(su, sizeof su, "%s/manifest.sig", url);
	snprintf(mp, sizeof mp, "%s/available.txt.dl", SYSD); snprintf(sp, sizeof sp, "%s/available.sig.dl", SYSD);
	if (!quiet) say("Checking %s", url);
	stable_fetch();   /* (1.6.0: the last stable release, for Roll back to the last stable version) */
	/* 1.6.0 (Part 16): Recovery mode always the official newest stable: at most once a day, on its own (detached), the
	   official stable address looked at and a newer release downloaded for it; never in recovery mode, never on a disc */
	if (!recovery_start() && !getenv("RU_NOAUTOFETCH") && media_permanent()) {
		char ts[320]; snprintf(ts, sizeof ts, "%s/r.looked", SYSD); char *lt = slurp(ts, NULL); long long last = lt ? atoll(lt) : 0; free(lt); time_t nw = time(NULL);
		if (nw - last > 20 * 3600) { char nb[32]; snprintf(nb, sizeof nb, "%lld\n", (long long)nw); write_file(ts, nb);
			char self[300]; ssize_t n = readlink("/proc/self/exe", self, sizeof self - 1); if (n > 0) { self[n] = 0; char *a2[] = {self, "recovery-fetch", NULL}; detach(a2, "/run/rudolf/recovery-fetch.log"); } } }
	if (http_to_file(mu, mp) || http_to_file(su, sp)) { say("Could not reach the update server."); return 3; }
	size_t ml, sl; char *t = slurp(mp, &ml), *g = slurp(sp, &sl);
	if (!t || !g || sl != 64 || !verify((unsigned char *)t, ml, (unsigned char *)g)) { say("Refused: the release list is not signed by a trusted key."); free(t); free(g); return 4; }
	char *copy = strdup(t); man_t m; int bad = parse_manifest(copy, &m); free(copy);
	if (bad) { say("Refused: the release list is damaged."); return 4; }
	char today[16]; time_t now = time(NULL); strftime(today, sizeof today, "%Y-%m-%d", gmtime(&now));
	if (*m.expires && strcmp(m.expires, today) < 0) { say("Refused: the release list expired on %s, so it may be hiding newer fixes.", m.expires); return 4; }
	kv_t r; cur_release(&r); long long cur = atoll(kv(&r, "serial"));
	/* never accept a list older than one already seen (someone replaying an old release) */
	char ap[300]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); size_t ol; char *old = slurp(ap, &ol); long long seen = 0;
	if (old) { man_t om; char *oc = strdup(old); if (!parse_manifest(oc, &om)) seen = om.serial; free(oc); free(old); }
	if (m.serial < seen) { say("Refused: this release list is older than one already seen."); return 4; }
	/* 1.6.2 (Part 31): a release whose layers its own kernel cannot read is never offered */
	{ char why[600]; if (!sq_list_ok(&m, why, sizeof why)) { say("%s", why); free(t); free(g); return 4; } }
	char sp2[300]; snprintf(sp2, sizeof sp2, "%s/available.sig", SYSD);
	rename(mp, ap); rename(sp, sp2);
	kv_t cf2; kv_read(CONFP, &cf2, '='); char ts[32]; snprintf(ts, sizeof ts, "%ld", (long)now); kv_set(&cf2, "checked", ts); kv_write(CONFP, &cf2, '=');
	if (m.serial > cur) say("Update available: Rudolf OS %s (%s)%s", m.version, m.notes, m.urgent ? " - urgent security fix" : "");
	else if (wanted(m.serial, cur)) say("Update available: Rudolf OS %s, the latest stable release (beta versions were turned off)", m.version);
	else say("Rudolf OS is up to date (%s).", kv(&r, "version")[0] ? kv(&r, "version") : "this release");
	free(t); free(g);
	return 0;
}
/* 1.6.2 (Part 31, item 4): layer I of release M packed another way than the file LOCAL (its compression or its block
   size, from its signed row against the file's superblock): none of its blocks can be found in it, so the delta finds
   nothing and the layer is downloaded whole. 0 when either is not known */
static int sq_repacked(const man_t *m, int i, const char *local)
{
	if (i < 1 || i >= NL || !m->sqc[i]) return 0;
	int c = sq_comp(local); long b = sq_block(local); if (!c) return 0;
	return c != m->sqc[i] || (m->sqb[i] && b && b != m->sqb[i]);
}
static void sq_desc(const man_t *m, int i, char *o, size_t n) { if (m->sqb[i] >= 1048576) snprintf(o, n, "%s, %d MB blocks", sq_name(m->sqc[i]), m->sqb[i] / 1048576); else if (m->sqb[i]) snprintf(o, n, "%s, %d KB blocks", sq_name(m->sqc[i]), m->sqb[i] / 1024); else snprintf(o, n, "%s", sq_name(m->sqc[i])); }
/* 1.6.2 (Part 31): each layer of the system in DIR (or, PERMANENT, the disc's copy it uses) one its own kernel reads;
   0, or 9 with why said */
static int sq_files_ok(const man_t *m, const char *dir, int permanent)
{
	for (int i = 1; i < NL; i++) {
		char f[420], why[600]; struct stat s2; snprintf(f, sizeof f, "%s/%s.sfs", dir, LAYERS[i]);
		if (stat(f, &s2) && permanent) snprintf(f, sizeof f, "%s/rudolf/%s.sfs", MEDIA, LAYERS[i]);
		if (!sq_file_ok(m, LAYERS[i], f, why, sizeof why)) { say("%s", why); return 9; }
	}
	return 0;
}
/* what the running kernel reads: its own release list's line (the running slot's, or the disc's), and whatever its own
   layers are packed with (it is reading them now). Only for what it mounts itself: not a security check (a layer it
   cannot read would not mount); it turns that failure into a clear message */
static int sq_running(void)
{
	char bs[8], p[400]; booted(bs); man_t m; int r = SQ_OLD;
	if (strcmp(bs, "disc")) snprintf(p, sizeof p, "%s/%s/manifest.txt", SYSD, bs); else snprintf(p, sizeof p, "%s/rudolf/manifest.txt", MEDIA);
	char *t = slurp(p, NULL); if (t && !parse_manifest(t, &m)) r = sq_reads(&m); free(t);
	for (int i = 1; i < NL; i++) { layer_path(bs, LAYERS[i], p, sizeof p); int c = sq_comp(p); if (c > 0 && c < 7) r |= 1 << c; }
	return r;
}
static int FORCE_DL;   /* (1.5.9: Return to official: the official release even when the custom build's number is higher) */
/* ---------------- 1.6.3 (docs/plan-1.6.3.md Part 19, item 2): system extensions kept with every update.
   An extension (NVIDIA's driver) is built for one base and kernel: the release workflow builds the new release's own
   (ext-ABI16-KVER). When this computer has extensions installed, download gets the new release's builds of the same
   extensions (rpk sysext-stage: the signed list, the release key, the new base and kernel), keeps them in the new slot's
   ext/ before the slot is made ready, and sysext assemble installs them from there at that slot's first start. One that
   cannot be had holds the update (held.txt: Settings and the desktop's notification show why), never started without the
   driver the person chose, unless the person chose "Update anyway, using the open driver until it is ready" (anyway:
   that serial only; ext-catchup gets the build once it is published). The running slot keeps its own builds in its ext/
   too, so a roll-back to it has the extensions that fit it. RU_RPK and RU_RPK_ROOT: the host test's stand-ins;
   RU_EXT_BASE: a folder standing in for the new base layer, mounted otherwise. */
static char RPKB[256] = "/usr/bin/rpk", RPKR[256] = "/persist/pkg";
static int ext_names(char *out, size_t n)
{
	*out = 0; int k = 0; char d[300]; snprintf(d, sizeof d, "%s/db", RPKR); DIR *dd = opendir(d); if (!dd) return 0; struct dirent *e;
	char nm[64][48]; while ((e = readdir(dd)) && k < 64) { size_t l = strlen(e->d_name); if (l < 6 || l - 5 >= 48 || strcmp(e->d_name + l - 5, ".info")) continue;
		char f[400]; snprintf(f, sizeof f, "%s/%s", d, e->d_name);
		int sx = 0; char *t = slurp(f, NULL); if (t) { for (char *l2 = strtok(t, "\n"); l2; l2 = strtok(NULL, "\n")) { char a[24], b[48]; if (sscanf(l2, " %23[a-z] = %47s", a, b) == 2 && !strcmp(a, "kind") && !strcmp(b, "sysext")) sx = 1; } free(t); }
		if (!sx) continue;
		int ok = 1; for (size_t i = 0; i < l - 5; i++) { char c = e->d_name[i]; if (!islower((unsigned char)c) && !isdigit((unsigned char)c) && c != '-' && c != '_') ok = 0; } if (!ok) continue;
		memcpy(nm[k], e->d_name, l - 5); nm[k][l - 5] = 0; k++; }
	closedir(dd);
	for (int i = 0; i < k; i++) for (int j = i + 1; j < k; j++) if (strcmp(nm[i], nm[j]) > 0) { char t[48]; memcpy(t, nm[i], 48); memcpy(nm[i], nm[j], 48); memcpy(nm[j], t, 48); }
	for (int i = 0; i < k; i++) { strncat(out, i ? " " : "", n - strlen(out) - 1); strncat(out, nm[i], n - strlen(out) - 1); }
	return k;
}
/* runs rpk with the environment given (NAME=VALUE strings), its output into log; its exit status */
static int rpk_run(char *const env[], char *const argv[], const char *log)
{
	pid_t p = fork(); if (p < 0) return -1;
	if (!p) { for (int i = 0; env[i]; i++) putenv(env[i]); if (log) { int f = open(log, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644); if (f >= 0) { dup2(f, 1); dup2(f, 2); } }
		setenv("RPK_ROOT", RPKR, 1); execv(RPKB, argv); _exit(127); }
	int st; waitpid(p, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
}
static void ext_health(const char *w) { char *a[] = {"/usr/bin/rudolfd", "--health", "update", (char *)w, NULL}; if (!getenv("RU_SYSD")) spawn(a); else { char p[400]; snprintf(p, sizeof p, "%s/health.log", SYSD); FILE *o = fopen(p, "a"); if (o) { fprintf(o, "update %s\n", w); fclose(o); } } }
/* the running slot keeps a copy of each installed extension that fits it (for a roll-back to it) */
static void ext_keep_running(const char *bs, const char *names)
{
	if (strcmp(bs, "a") && strcmp(bs, "b")) return;
	char d[400]; snprintf(d, sizeof d, "%s/%s/ext", SYSD, bs); mkdirs(d);
	char nb[1024]; snprintf(nb, sizeof nb, "%s", names);
	for (char *n = strtok(nb, " "); n; n = strtok(NULL, " ")) {
		char f[500], src[400]; snprintf(f, sizeof f, "%s/%s.rpk", d, n); snprintf(src, sizeof src, "%s/store/%s.rpk", RPKR, n);
		char *ck[] = {RPKB, "sysext-check", n, NULL}, *env[] = {NULL};
		if (rpk_run(env, ck, "/dev/null")) continue;   /* (the installed copy does not fit this slot: one already kept stays) */
		unlink(f); if (link(src, f)) { char *a[] = {"cp", src, f, NULL}; spawn(a); }
	}
}
/* the new release's base layer, mounted (or RU_EXT_BASE): its base-abi and sysext-source copied into the slot's ext/ */
static int ext_base_files(const char *tn, const char *base_sfs, char *why, size_t wn)
{
	char d[400], mp[420]; snprintf(d, sizeof d, "%s/ext", tn); mkdirs(d); snprintf(mp, sizeof mp, "%s.base", d);
	const char *src = getenv("RU_EXT_BASE"); int mounted = 0;
	if (!src) { mkdirs(mp); char *a[] = {"mount", "-t", "squashfs", "-o", "loop,ro", (char *)base_sfs, mp, NULL};
		if (spawn(a)) { rmdir(mp); snprintf(why, wn, "the new system's base layer could not be read"); return -1; } src = mp; mounted = 1; }
	int bad = 0; const char *F[] = {"base-abi", "sysext-source"};
	for (int i = 0; i < 2; i++) { char s1[500], s2[500]; snprintf(s1, sizeof s1, "%s/usr/share/rudolf/%s", src, F[i]); snprintf(s2, sizeof s2, "%s/%s", d, F[i]);
		char *t = slurp(s1, NULL); if (!t || write_file(s2, t)) bad = 1; free(t); }
	if (mounted) { char *u[] = {"umount", "-d", mp, NULL}; spawn(u); rmdir(mp); }
	if (bad) { snprintf(why, wn, "the new system takes no system extensions (its base has no base-abi or sysext-source)"); return -1; }
	return 0;
}
/* gets the builds of NAMES for the slot folder SD (its ext/ has base-abi and sysext-source) and kernel KV: 0 when every
   one is kept there, else the missing ones' lines in why */
static int ext_stage_into(const char *sd, const char *kv, const char *names, char *why, size_t wn)
{
	char d[400], e1[300], e2[460], e3[460], lg[460]; snprintf(d, sizeof d, "%s/ext", sd);
	snprintf(e1, sizeof e1, "RPK_KERNEL=%s", kv); snprintf(e2, sizeof e2, "RPK_BASE_ABI=%s/base-abi", d); snprintf(e3, sizeof e3, "RPK_SYSEXT_SOURCE=%s/sysext-source", d);
	snprintf(lg, sizeof lg, "%s/stage.log", d);
	char *env[] = {e1, e2, e3, NULL}; char *argv[70]; int a = 0; argv[a++] = RPKB; argv[a++] = "sysext-stage"; argv[a++] = "--system"; argv[a++] = d;
	char nb[1024]; snprintf(nb, sizeof nb, "%s", names); for (char *n = strtok(nb, " "); n && a < 68; n = strtok(NULL, " ")) argv[a++] = n; argv[a] = NULL;
	int r = rpk_run(env, argv, lg);
	*why = 0; char *t = slurp(lg, NULL);
	if (t) for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
		if (!strncmp(l, "staged ", 7)) say("  system extension %s: its build for the new release is ready", l + 7);
		if (!strncmp(l, "missing ", 8)) { say("  system extension %s", l + 8); if (strlen(why) + strlen(l) + 4 < wn) { if (*why) strcat(why, "; "); strcat(why, l + 8); } }
	}
	free(t);
	if (r && !*why) snprintf(why, wn, "the extensions' lists could not be read (rpk %d)", r);
	return r ? -1 : 0;
}
static int ext_stage(const man_t *m, const char *tn, const char *bs, const char *base_sfs)
{
	char names[1024]; if (!ext_names(names, sizeof names)) return 0;
	char hp[300]; snprintf(hp, sizeof hp, "%s/held.txt", SYSD);
	say("System extensions installed (%s): getting the new release's builds of them ...", names);
	ext_keep_running(bs, names);
	char why[900];
	if (ext_base_files(tn, base_sfs, why, sizeof why) || ext_stage_into(tn, m->kernel, names, why, sizeof why)) {
		kv_t cf; kv_read(CONFP, &cf, '=');
		if (atoll(kv(&cf, "extanyway")) == m->serial) {
			say("Updating anyway, as asked: the open driver is used until the new release's build is published (%s).", why);
			char h[1300]; snprintf(h, sizeof h, "updating to %s without its system extensions, as asked: %s", m->version, why); ext_health(h);
			unlink(hp); return 0; }
		char t[2400]; snprintf(t, sizeof t, "serial %lld\nversion %s\nnames %s\nwhy %s\n", m->serial, m->version, names, why);
		char *old = slurp(hp, NULL); int same = old && !strcmp(old, t); free(old);
		write_file(hp, t);
		if (!same) { char h[1300]; snprintf(h, sizeof h, "the update to %s waits: %s", m->version, why); ext_health(h); }
		say("Held: Rudolf OS %s is not installed yet, so that it does not start without %s: %s. (Update anyway, using the open driver until it is ready: rudolf-update anyway)", m->version, names, why);
		return -1;
	}
	unlink(hp); return 0;
}
static int cmd_anyway(void)
{
	char hp[300]; snprintf(hp, sizeof hp, "%s/held.txt", SYSD); kv_t h; kv_read(hp, &h, ' ');
	if (!*kv(&h, "serial")) { say("No update is held."); return 1; }
	kv_t cf; kv_read(CONFP, &cf, '='); kv_set(&cf, "extanyway", kv(&h, "serial")); if (kv_write(CONFP, &cf, '=')) return 1;
	say("Rudolf OS %s is downloaded without its system extensions' new builds; the open driver is used until they are published.", kv(&h, "version"));
	return 0;
}
/* after "anyway": the running slot's builds, once published, kept in its ext/ and installed at the next start */
static int cmd_ext_catchup(void)
{
	char bs[8]; booted(bs); if (strcmp(bs, "a") && strcmp(bs, "b")) return 0;
	if (recovery_start()) return 0;
	char names[1024], need[1024] = ""; if (!ext_names(names, sizeof names)) return 0;
	char nb[1024]; snprintf(nb, sizeof nb, "%s", names);
	for (char *n = strtok(nb, " "); n; n = strtok(NULL, " ")) { char *ck[] = {RPKB, "sysext-check", n, NULL}, *env[] = {NULL};
		char f[500]; snprintf(f, sizeof f, "%s/%s/ext/%s.rpk", SYSD, bs, n);
		if (rpk_run(env, ck, "/dev/null") && access(f, F_OK)) { strncat(need, *need ? " " : "", sizeof need - strlen(need) - 1); strncat(need, n, sizeof need - strlen(need) - 1); } }
	if (!*need) return 0;
	char sd[300]; snprintf(sd, sizeof sd, "%s/%s", SYSD, bs); kv_t r; cur_release(&r);
	char d[400]; snprintf(d, sizeof d, "%s/ext", sd); mkdirs(d);
	{ const char *F[] = {"base-abi", "sysext-source"}; for (int i = 0; i < 2; i++) { char s1[300], s2[460]; snprintf(s1, sizeof s1, "%s/usr/share/rudolf/%s", getenv("RU_EXT_BASE") ? getenv("RU_EXT_BASE") : "", F[i]); snprintf(s2, sizeof s2, "%s/%s", d, F[i]);
		char *t = slurp(s1, NULL); if (t) write_file(s2, t); free(t); } }
	char why[900]; struct utsname u; char kv0[80]; snprintf(kv0, sizeof kv0, "%s", *kv(&r, "kernel") ? kv(&r, "kernel") : !uname(&u) ? u.release : "");
	if (ext_stage_into(sd, kv0, need, why, sizeof why)) { say("Not published yet: %s", why); return 1; }
	char h[400]; snprintf(h, sizeof h, "the system extensions %s for this release are ready: in use after a restart", need); ext_health(h);
	write_file("/run/rudolf/ext-ready", need);
	say("Ready: %s, in use after the next restart.", need); return 0;
}
static int cmd_download(void)
{
	if (!FORCE_DL && !may_change_system(0)) return 6;
	if (lockf_()) die("another update is running");
	int r = cmd_check(1); if (r) return r;
	char ap[300]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); char *t = slurp(ap, NULL); man_t m; if (!t || parse_manifest(t, &m)) die("no release list");
	char sig[300]; snprintf(sig, sizeof sig, "%s/available.sig", SYSD);
	{ size_t ml, sl; char *mt = slurp(ap, &ml), *sg = slurp(sig, &sl); int ok = mt && sg && sl == 64 && verify((unsigned char *)mt, ml, (unsigned char *)sg); free(mt); free(sg); if (!ok) die("the saved release list is not signed"); }
	kv_t cr; cur_release(&cr);
	if (!FORCE_DL && !wanted(m.serial, atoll(kv(&cr, "serial")))) { say("Already up to date."); return 0; }
	{ char why[900]; if (COMPAT_GATE && !compat(&m, why, sizeof why)) { say("%s", why); return 8; } }
	char bs[8]; booted(bs); kv_t st; char stp[300]; snprintf(stp, sizeof stp, "%s/state", SYSD); kv_read(stp, &st, '=');
	/* the spare slot: never the one running, never the last good one */
	const char *T = strcmp(bs, "a") && strcmp(kv(&st, "good"), "a") ? "a" : strcmp(bs, "b") && strcmp(kv(&st, "good"), "b") ? "b" : NULL;
	if (!T) die("no spare slot");
	char tp[300], tn[310]; snprintf(tp, sizeof tp, "%s/%s", SYSD, T); snprintf(tn, sizeof tn, "%s.new", tp);
	{ char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } mkdirs(tn);
	/* if a waiting update is being replaced, it is no longer waiting */
	if (!strcmp(kv(&st, "next"), T)) { kv_set(&st, "next", ""); kv_set(&st, "tries", "0"); kv_write(stp, &st, '='); }
	long long need = 0; for (int i = 0; i < m.nl; i++) need += m.L[i].size;
	struct statvfs v; if (!statvfs(SYSD, &v) && (long long)v.f_bavail * v.f_frsize < need / 2) die("not enough free space on RUDOLFDATA (about %lld MB needed)", need / 2 / 1048576);
	char base[300]; kv_t cf; kv_read(CONFP, &cf, '='); snprintf(base, sizeof base, "%s", kv(&cf, "url")); if (!*base) { char *d = slurp("/etc/rudolf/update-url", NULL); if (d) { snprintf(base, sizeof base, "%s", d); char *nl = strchr(base, '\n'); if (nl) *nl = 0; free(d); } }
	long long total = 0; int permanent = media_permanent();
	for (int i = 0; i < NL; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); char out[400], hex[65];
		snprintf(out, sizeof out, "%s/%s%s", tn, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		/* the same file already on this computer: reuse it (hard link) or, for an unchanged disc layer, use the disc's */
		char cand[4][300]; int nc = 0;
		layer_path(bs, y->name, cand[nc], 300); nc++;
		layer_path(strcmp(bs, "a") ? "a" : "b", y->name, cand[nc], 300); nc++;
		layer_path("disc", y->name, cand[nc], 300); nc++;
		int done = 0;
		for (int c = 0; c < nc && !done; c++) {
			struct stat s; if (stat(cand[c], &s) || s.st_size != y->size || sha256_file(cand[c], hex) || strcmp(hex, y->sha)) continue;
			/* (1.5.7: only a disc on this computer's own drive; one that goes away is copied into the slot) */
			if (!strncmp(cand[c], MEDIA, strlen(MEDIA)) && strcmp(y->name, "vmlinuz") && permanent) { say("%s: unchanged (the disc's copy is used)", y->name); done = 1; break; }
			if (!link(cand[c], out)) { say("%s: unchanged", y->name); done = 1; break; }
			char *a[] = {"cp", cand[c], out, NULL}; if (!spawn(a)) { say("%s: unchanged (copied)", y->name); done = 1; }
		}
		if (done) continue;
		char fu[500], ru[510]; url_join(base, y->file, fu, sizeof fu); snprintf(ru, sizeof ru, "%s.rzs", fu);
		long long got = 0; int dr;
		/* (1.6.2, Part 31, item 4: a layer packed another way than this computer's has no block in common with it) */
		if (sq_repacked(&m, i, cand[0])) { char d[64]; sq_desc(&m, i, d, sizeof d);
			say("%s: packed in a new way (%s), so it is downloaded whole this once (%lld MB)", y->name, d, (y->size + 1048575) / 1048576); dr = -1; }
		else { say("%s: downloading the changes (%lld MB file)", y->name, (y->size + 1048575) / 1048576); dr = delta_fetch(fu, ru, cand, nc, out, y->size, &got); }
		if (dr || sha256_file(out, hex) || strcmp(hex, y->sha)) {
			if (!sq_repacked(&m, i, cand[0])) say("  the delta did not work out; downloading the whole file");
			if (http_to_file(fu, out) || sha256_file(out, hex) || strcmp(hex, y->sha)) { say("%s: download failed or does not match the release list; try again later.", y->name); return 5; }
			got = y->size;
		}
		say("  downloaded %lld KB", (got + 1023) / 1024); total += got;
	}
	char rel[1200]; int rl = snprintf(rel, sizeof rel, "serial %lld\nversion %s\nreleased %s\nchromium %s\nkernel %s\nnotes %s\n", m.serial, m.version, m.released, m.chromium, m.kernel, m.notes);
	if (m.datafmt > 0 && rl > 0 && rl < (int)sizeof rel - 40) snprintf(rel + rl, sizeof rel - rl, "datafmt %d\nreadsfmt %d-%d\n", m.datafmt, m.rmin > 0 ? m.rmin : m.datafmt, m.rmax > 0 ? m.rmax : m.datafmt);
	char rp[400]; snprintf(rp, sizeof rp, "%s/RELEASE", tn); write_file(rp, rel);
	/* the signed release list goes with the slot: the start-up checks the layers against its hashes (1.2.2) */
	{ char d1[420], d2[420]; snprintf(d1, sizeof d1, "%s/manifest.txt", tn); snprintf(d2, sizeof d2, "%s/manifest.sig", tn);
	  char *a1[] = {"cp", ap, d1, NULL}, *a2[] = {"cp", sig, d2, NULL}; if (spawn(a1) || spawn(a2)) die("could not keep the release list with the slot"); }
	/* 1.5.7: complete before it is scheduled: every file in the slot at its listed size, or (a layer) on a disc that
	   is part of this computer's own drive */
	for (int i = 0; i < NL; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); char f[420]; struct stat s2;
		snprintf(f, sizeof f, "%s/%s%s", tn, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		if (!stat(f, &s2) && s2.st_size == y->size) continue;
		if (strcmp(y->name, "vmlinuz") && permanent) { snprintf(f, sizeof f, "%s/rudolf/%s.sfs", MEDIA, y->name); if (!stat(f, &s2) && s2.st_size == y->size) continue; }
		say("%s: missing from the new system; it is not used.", y->name);
		{ char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } return 7;
	}
	if (sq_files_ok(&m, tn, permanent)) { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); return 9; }
	/* 1.6.3 (Part 19, item 2): the installed system extensions' builds for the new release, in the slot before it is ready */
	{ char bsf[420]; struct stat s3; snprintf(bsf, sizeof bsf, "%s/base.sfs", tn); if (stat(bsf, &s3) && permanent) snprintf(bsf, sizeof bsf, "%s/rudolf/base.sfs", MEDIA);
	  if (ext_stage(&m, tn, bs, bsf)) { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); return 10; } }
	snprintf(rp, sizeof rp, "%s/complete", tn); write_file(rp, "1\n");
	sync();
	{ char *a[] = {"rm", "-rf", tp, NULL}; spawn(a); } if (rename(tn, tp)) die("could not finish the slot");
	{ kv_t c2; kv_read(CONFP, &c2, '='); if (*kv(&c2, "tostable")) { kv_set(&c2, "tostable", ""); kv_write(CONFP, &c2, '='); } }
	kv_read(stp, &st, '='); kv_set(&st, "next", T); kv_set(&st, "tries", "2"); kv_set(&st, "failed", "");
	if (!*kv(&st, "good")) kv_set(&st, "good", strcmp(bs, "disc") ? bs : "disc");
	kv_write(stp, &st, '='); sync();
	/* 1.6.3 (docs/plan-1.6.3.md Part 13, item 8): the update's own start-up file kept beside it (slotefi: its release's boot
	   image, checked), so the start-up starts it through the firmware rather than by a handover; never fatal (without it,
	   the handover, as before). Not for a test address's release or a custom build's (slotefi refuses what it cannot check). */
	if (!access("/usr/lib/rudolf/slotefi", X_OK) && !getenv("RU_NOSLOTEFI")) {
		say("Getting its start-up file, so it starts without a handover ...");
		char *a[] = {"/usr/lib/rudolf/slotefi", (char *)T, NULL};
		if (spawn(a)) say("Its start-up file could not be had: it starts by a handover from the drive's start-up files.");
	}
	say("Ready: Rudolf OS %s starts the next time the computer restarts (%lld KB downloaded).", m.version, (total + 1023) / 1024);
	return 0;
}
/* 1.5.9 (docs/plan-1.5.9.md 8.4): the official recovery system, slot r: the newest official stable release that
   started successfully on this computer. Refreshed from the running slot after it proved itself (boot-ok), only when that
   slot's release list is signed by the official key (KEYF, the system image's own list: never a key added later),
   and only by a newer release. Hard links (no extra room while the slot keeps the same files); a layer the slot
   takes from the disc on this drive is linked or copied from there. Recovery mode starts slot r first (initramfs).
   Updates never write it (they go to a or b).
   1.6.3 (fault N36: a 1.6.3 beta that started became the recovery system, a beta being signed by the official key
   too; AGENTS.md: "Recovery Mode always boots the official build's most recent stable version"): only a slot whose
   release is a published stable one refreshes r. Which releases are stable is said by the official stable channel's
   own signed lists, kept on this computer (stable.txt: the latest stable release, stable-history.txt: the ones before
   it; stable_fetch() and recovery-fetch keep them, from the official stable address, never the update address, checked
   with the official keys only, never an older list than one seen): serial_stable(). So it works offline, and neither
   the update address nor Get beta versions decides it. A slot those lists say is not stable (a beta, a test build) is
   never copied to r. Only while no stable list has been kept yet (a computer that never checked for updates) is a
   slot taken as stable when the computer is not on the beta channel, so a new computer still gets a recovery system;
   recovery-fetch puts the official stable one in its place once the lists say otherwise. And an r that the lists say
   is not stable (one made by an older version from a beta) is replaced by a stable slot even when that slot's release
   is older. r itself is only ever replaced by renaming a complete r.new over it, so a computer is never left without
   one. */
static int official_slot_(const char *s);
static int stable_load(man_t *m);
static char *hist_load(void);
static int hist_has(const char *t, long long serial);
/* 1 release SERIAL is a published stable release (the kept official stable list's, or in its history), 0 it is not,
   -1 not known (no stable list kept yet) */
static int serial_stable(long long serial)
{
	man_t st; int have = !stable_load(&st);
	if (have && st.serial == serial) return 1;
	char *h = hist_load(); int in = h && hist_has(h, serial); free(h);
	return in ? 1 : have ? 0 : -1;
}
static int recovery_refresh(const char *bs)
{
	if (strcmp(bs, "a") && strcmp(bs, "b")) return 0;
	char sp[300], mp[400], gp[400]; snprintf(sp, sizeof sp, "%s/%s", SYSD, bs);
	snprintf(mp, sizeof mp, "%s/manifest.txt", sp); snprintf(gp, sizeof gp, "%s/manifest.sig", sp);
	size_t ml, sl; char *mt = slurp(mp, &ml), *sg = slurp(gp, &sl);
	int off = mt && sg && sl == 64 && official(verify((unsigned char *)mt, ml, (unsigned char *)sg));
	man_t m; char *cp = mt ? strdup(mt) : NULL; if (off && parse_manifest(cp, &m)) off = 0;
	free(sg); if (!off) { free(mt); free(cp); say("Slot %s is not an official release: the recovery system is kept as it is.", bs); return 1; }
	{ int ss = serial_stable(m.serial); kv_t cf; kv_read(CONFP, &cf, '=');
	  if (!ss || (ss < 0 && on_beta(&cf))) { free(mt); free(cp); say("Slot %s holds Rudolf OS %s, not the official stable release: the recovery system is kept as it is.", bs, m.version); return 1; } }
	char rp[300], rr[400]; snprintf(rp, sizeof rp, "%s/r", SYSD); snprintf(rr, sizeof rr, "%s/RELEASE", rp);
	kv_t r0; kv_read(rr, &r0, ' '); char ck[400]; snprintf(ck, sizeof ck, "%s/complete", rp); long long rser = atoll(kv(&r0, "serial"));
	if (!access(ck, F_OK) && rser >= m.serial && serial_stable(rser)) { free(mt); free(cp); return 0; }
	if (!access(ck, F_OK) && rser > m.serial) say("The recovery system holds release %lld, which is not an official stable release: it is replaced by this official stable one.", rser);
	char tn[310]; snprintf(tn, sizeof tn, "%s.new", rp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } mkdirs(tn);
	int bad = 0;
	for (int i = 0; i < NL && !bad; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); if (!y) { bad = 1; break; }
		const char *ext = strcmp(y->name, "vmlinuz") ? ".sfs" : "";
		char from[420], to[420]; struct stat s2; snprintf(to, sizeof to, "%s/%s%s", tn, y->name, ext);
		snprintf(from, sizeof from, "%s/%s%s", sp, y->name, ext);
		if (stat(from, &s2) || s2.st_size != y->size) { snprintf(from, sizeof from, "%s/rudolf/%s%s", MEDIA, y->name, ext); if (stat(from, &s2) || s2.st_size != y->size) { bad = 1; break; } }
		if (link(from, to)) { char *a[] = {"cp", from, to, NULL}; if (spawn(a)) bad = 1; }
	}
	char f1[420], f2[420], f3[420];
	snprintf(f1, sizeof f1, "%s/RELEASE", sp); snprintf(f2, sizeof f2, "%s/RELEASE", tn);
	{ char *a[] = {"cp", f1, f2, NULL}; if (!bad && spawn(a)) bad = 1; }
	snprintf(f2, sizeof f2, "%s/manifest.txt", tn); snprintf(f3, sizeof f3, "%s/manifest.sig", tn);
	{ char *a1[] = {"cp", mp, f2, NULL}, *a2[] = {"cp", gp, f3, NULL}; if (!bad && (spawn(a1) || spawn(a2))) bad = 1; }
	free(mt); free(cp);
	if (bad) { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); say("The recovery system could not be refreshed (a file is missing); the previous one is kept."); return 1; }
	char note[300]; time_t now = time(NULL); char ts[40]; strftime(ts, sizeof ts, "%Y-%m-%d %H:%M", localtime(&now));
	snprintf(note, sizeof note, "official recovery system: release %lld, from slot %s, %s; only official releases update it\n", m.serial, bs, ts);
	snprintf(f2, sizeof f2, "%s/official", tn); write_file(f2, note);
	snprintf(f2, sizeof f2, "%s/complete", tn); write_file(f2, "1\n"); sync();
	{ char *a[] = {"rm", "-rf", rp, NULL}; spawn(a); } if (rename(tn, rp)) { say("could not finish the recovery system"); return 1; }
	sync(); say("Recovery system: Rudolf OS release %lld (official).", m.serial); return 0;
}
/* 1.6.0 (docs/plan-1.6.0.md Part 15; 1.5.9 8.4): the official recovery system checked at each start (boot-ok) and
   repaired. Its release list must be signed by the official key and every file there at its listed size; once a week
   (r/checked), every file's SHA-256 too. Anything wrong: it is made again from this system when this one is an
   official release, or (an official one is not running) left for the next official one, said either way. */
static int recovery_ok(int full)
{
	char rp[300], mp[400], gp[400], ck[400], om[400]; snprintf(rp, sizeof rp, "%s/r", SYSD);
	snprintf(ck, sizeof ck, "%s/complete", rp); snprintf(om, sizeof om, "%s/official", rp);
	if (access(ck, F_OK) || access(om, F_OK)) return 0;
	snprintf(mp, sizeof mp, "%s/manifest.txt", rp); snprintf(gp, sizeof gp, "%s/manifest.sig", rp);
	size_t ml, sl; char *mt = slurp(mp, &ml), *sg = slurp(gp, &sl);
	int ok = mt && sg && sl == 64 && official(verify((unsigned char *)mt, ml, (unsigned char *)sg)); free(sg);
	man_t m; char *cp = mt ? strdup(mt) : NULL; if (ok && parse_manifest(cp, &m)) ok = 0;
	for (int i = 0; ok && i < NL; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); if (!y) { ok = 0; break; }
		char f[420], hex[65]; struct stat s2; snprintf(f, sizeof f, "%s/%s%s", rp, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		if (stat(f, &s2) || s2.st_size != y->size) { say("The official recovery system's %s is missing or changed.", y->name); ok = 0; break; }
		if (full && (sha256_file(f, hex) || strcmp(hex, y->sha))) { say("The official recovery system's %s does not match its signed release list.", y->name); ok = 0; }
	}
	free(mt); free(cp); return ok;
}
static void recovery_check(const char *bs)
{
	char rp[300], ck[400], ts[420]; snprintf(rp, sizeof rp, "%s/r", SYSD); snprintf(ck, sizeof ck, "%s/complete", rp); snprintf(ts, sizeof ts, "%s/checked", rp);
	if (access(rp, F_OK)) return;   /* (none yet: recovery_refresh makes it from the first official system that starts) */
	/* (only one that says it is the official recovery system: a 1.5.8 stick's rescue system has no mark, and is left) */
	{ char om[420]; snprintf(om, sizeof om, "%s/official", rp); if (access(om, F_OK) || access(ck, F_OK)) return; }
	char *t = slurp(ts, NULL); long long last = t ? atoll(t) : 0; free(t); time_t now = time(NULL);
	int full = now - last > 7 * 86400;
	if (recovery_ok(full)) { if (full) { char n[32]; snprintf(n, sizeof n, "%lld\n", (long long)now); write_file(ts, n); } return; }
	char tn[320]; snprintf(tn, sizeof tn, "%s.bad", rp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } rename(rp, tn); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); }
	if (official_slot_(bs)) { say("The official recovery system was not as it should be: it is made again from this official system.");
		if (!recovery_refresh(bs)) { char n[32]; snprintf(n, sizeof n, "%lld\n", (long long)now); write_file(ts, n); } }
	else say("The official recovery system was not as it should be and was removed: the next official release that starts makes it again (or Developer mode downloads it).");
}
/* 1.6.0 (1.5.9 8.4): the official recovery system downloaded, for a computer that never ran an official release (a
   developer's own disc, Developer mode on): the newest release at the official address (OFFICIAL_URL, not the
   developer's), its list checked with the official key only, its files with their SHA-256; files already on this
   computer with the same SHA-256 are linked instead. Nothing is started from it except by Recovery mode. */
#ifndef OFFICIAL_URL
#define OFFICIAL_URL "https://merciless146.github.io/RudolfOS/stable"
#endif
static int cmd_recovery_fetch(void)
{
	if (recovery_start()) { say("Not while in recovery mode."); return 1; }
	/* 1.6.0 (plan-1.6.1 Part 16, moved to 1.6.0, the owner: "Recovery Mode boot is always locked to the official build's
	   most recent stable version"): one already here is replaced when the official stable address has a newer release */
	int have = recovery_ok(0); long long rser = 0;
	if (have) { char rr[400]; snprintf(rr, sizeof rr, "%s/r/RELEASE", SYSD); kv_t r0; kv_read(rr, &r0, ' '); rser = atoll(kv(&r0, "serial")); }
	if (lockf_()) die("another update is running");
	const char *url = getenv("RU_OFFICIAL_URL") ? getenv("RU_OFFICIAL_URL") : OFFICIAL_URL;
	char rp[300], tn[310], mu[400], su[400], mp[420], sp[420]; snprintf(rp, sizeof rp, "%s/r", SYSD); snprintf(tn, sizeof tn, "%s.new", rp);
	{ char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } mkdirs(tn);
	snprintf(mu, sizeof mu, "%s/manifest.txt", url); snprintf(su, sizeof su, "%s/manifest.sig", url);
	snprintf(mp, sizeof mp, "%s/manifest.txt", tn); snprintf(sp, sizeof sp, "%s/manifest.sig", tn);
	say("Downloading the official recovery system from %s", url);
	if (http_to_file(mu, mp) || http_to_file(su, sp)) { { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } say("Could not reach the official update address."); return 3; }
	size_t ml, sl; char *mt = slurp(mp, &ml), *sg = slurp(sp, &sl);
	int ok = mt && sg && sl == 64 && official(verify((unsigned char *)mt, ml, (unsigned char *)sg)); free(sg);
	man_t m; char *cp = mt ? strdup(mt) : NULL; if (ok && parse_manifest(cp, &m)) ok = 0;
	if (!ok) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } say("Refused: the release list there is not signed by the official Rudolf OS key."); return 4; }
	/* 1.6.3 (fault N36): this list kept as the latest stable one (stable.txt) unless it is older than one this computer
	   has seen, so the lists recovery_refresh() goes by know it. An r that is not a stable release by the kept lists (a
	   beta an older version put there) is replaced by the stable one, even though its number is lower; the r there now
	   stays until the new one is complete. */
	{ man_t ks; if (stable_load(&ks) || m.serial >= ks.serial) {
	  char a1[320], a2[320], t1[340], t2[340]; snprintf(a1, sizeof a1, "%s/stable.txt", SYSD); snprintf(a2, sizeof a2, "%s/stable.sig", SYSD);
	  snprintf(t1, sizeof t1, "%s.rf", a1); snprintf(t2, sizeof t2, "%s.rf", a2);
	  { char *c1[] = {"cp", mp, t1, NULL}, *c2[] = {"cp", sp, t2, NULL}; if (!spawn(c1) && !spawn(c2)) { rename(t1, a1); rename(t2, a2); } } unlink(t1); unlink(t2); } }
	int rbeta = have && !serial_stable(rser);
	if (have && m.serial <= rser && !rbeta) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } say("The official recovery system is the newest official stable release (%lld).", rser); return 0; }
	{ char why[600]; if (!sq_list_ok(&m, why, sizeof why)) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } say("%s", why); return 4; } }   /* (1.6.2, Part 31) */
	if (rbeta) say("The recovery system holds release %lld, which is not an official stable release: the official stable release %lld (%s) is downloaded beside it, and replaces it when complete.", rser, m.serial, m.version);
	else if (have) say("A newer official stable release (%lld) than the recovery system's (%lld): it is downloaded beside it, and replaces it when complete.", m.serial, rser);
	long long need = 0; for (int i = 0; i < m.nl; i++) need += m.L[i].size;
	struct statvfs v; if (!statvfs(SYSD, &v) && (long long)v.f_bavail * v.f_frsize < need) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } die("not enough free space on RUDOLFDATA (about %lld MB needed)", need / 1048576); }
	for (int i = 0; i < NL; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); char out[420], hex[65], fu[500], c3[5][300]; int done = 0;
		snprintf(out, sizeof out, "%s/%s%s", tn, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		layer_path("a", y->name, c3[0], 300); layer_path("b", y->name, c3[1], 300); layer_path("disc", y->name, c3[2], 300);
		/* (1.6.0: the recovery system there now, and RU_RECOVERY_SEED's, this computer's, when it is made for a stick) */
		snprintf(c3[3], 300, "%s/r/%s%s", SYSD, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		snprintf(c3[4], 300, "%s/%s%s", getenv("RU_RECOVERY_SEED") ? getenv("RU_RECOVERY_SEED") : "/nonexistent", y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
		for (int c = 0; c < 5 && !done; c++) { struct stat s; if (stat(c3[c], &s) || s.st_size != y->size || sha256_file(c3[c], hex) || strcmp(hex, y->sha)) continue;
			if (!link(c3[c], out)) done = 1; else { char *a[] = {"cp", c3[c], out, NULL}; done = !spawn(a); } }
		if (done) { say("%s: already on this computer", y->name); continue; }
		url_join(url, y->file, fu, sizeof fu); say("%s: downloading (%lld MB)", y->name, (y->size + 1048575) / 1048576);
		if (http_to_file(fu, out) || sha256_file(out, hex) || strcmp(hex, y->sha)) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } say("%s: the download failed or does not match the official release list; try again later.", y->name); return 5; }
	}
	if (sq_files_ok(&m, tn, 0)) { free(mt); free(cp); { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } return 9; }   /* (1.6.2, Part 31) */
	char rel[1200], f[420]; snprintf(rel, sizeof rel, "serial %lld\nversion %s\nreleased %s\nchromium %s\nkernel %s\nnotes %s\n", m.serial, m.version, m.released, m.chromium, m.kernel, m.notes);
	snprintf(f, sizeof f, "%s/RELEASE", tn); write_file(f, rel);
	char note[300], ts[40]; time_t now = time(NULL); strftime(ts, sizeof ts, "%Y-%m-%d %H:%M", localtime(&now));
	snprintf(note, sizeof note, "official recovery system: release %lld, downloaded from the official address, %s; only official releases update it\n", m.serial, ts);
	snprintf(f, sizeof f, "%s/official", tn); write_file(f, note); snprintf(f, sizeof f, "%s/complete", tn); write_file(f, "1\n"); sync();
	{ char *a[] = {"rm", "-rf", rp, NULL}; spawn(a); } if (rename(tn, rp)) die("could not finish the recovery system");
	free(mt); free(cp); sync(); say("Recovery system: Rudolf OS %s (official), downloaded.", m.version); return 0;
}
/* 1.6.0: started on its own (a new session; its output to LOG), so the caller does not wait for it */
static void detach(char *const argv[], const char *log)
{
	pid_t p = fork(); if (p) { if (p > 0) waitpid(p, NULL, 0); return; }
	if (fork()) _exit(0);
	setsid(); int f = open(log, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600), z = open("/dev/null", O_RDONLY);
	if (z >= 0) dup2(z, 0); if (f >= 0) { dup2(f, 1); dup2(f, 2); }
	execv(argv[0], argv); _exit(127);
}
/* 1.5.9 (docs/plan-1.5.9.md 8.5): Return to official Rudolf OS, from Settings or from Recovery mode. Developer mode
   off (the extra key and the developer's address gone); the official recovery system (slot r) put into the spare slot,
   or, without one, the newest official release downloaded there (checked with the official key only); it starts at the
   next restart (ret=1: once it has started, boot-ok clears every slot that is not official). erase: a factory reset at
   that start too (accounts, files and apps; the system slots stay). From a USB stick only when it is this computer's
   own drive. */
static int official_slot(const char *s)
{
	char mp[400], gp[400]; snprintf(mp, sizeof mp, "%s/%s/manifest.txt", SYSD, s); snprintf(gp, sizeof gp, "%s/%s/manifest.sig", SYSD, s);
	size_t ml, sl; char *mt = slurp(mp, &ml), *sg = slurp(gp, &sl); int v = mt && sg && sl == 64 ? verify((unsigned char *)mt, ml, (unsigned char *)sg) : 0;
	free(mt); free(sg); return official(v);
}
static int official_slot_(const char *s) { return official_slot(s); }
static int cmd_return(int erase)
{
	char bs[8]; booted(bs);
	if (!strcmp(bs, "disc") && !media_permanent()) { say("Not while Rudolf OS runs from a USB drive or disc: start this computer's own Rudolf OS (or its Recovery mode)."); return 6; }
	if (lockf_()) die("another update is running");
	unlink(EXTRAF); { kv_t cf; kv_read(CONFP, &cf, '='); kv_set(&cf, "url", ""); kv_set(&cf, "devurl", ""); kv_write(CONFP, &cf, '='); }
	load_keys();   /* the official keys only from here on */
	char stp[300]; snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t st; kv_read(stp, &st, '=');
	char rc[400]; snprintf(rc, sizeof rc, "%s/r/complete", SYSD); char ro[400]; snprintf(ro, sizeof ro, "%s/r/official", SYSD);
	const char *T = NULL;
	if (!access(rc, F_OK) && !access(ro, F_OK) && official_slot("r")) {
		/* the spare slot: not the one running, not the last good one (the custom build) */
		T = strcmp(bs, "a") && strcmp(kv(&st, "good"), "a") ? "a" : strcmp(bs, "b") && strcmp(kv(&st, "good"), "b") ? "b" : NULL;
		if (!T) T = strcmp(kv(&st, "good"), "a") ? "a" : "b";
		char tp[300], tn[310]; snprintf(tp, sizeof tp, "%s/%s", SYSD, T); snprintf(tn, sizeof tn, "%s.new", tp);
		{ char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); } mkdirs(tn);
		char rd_[300]; snprintf(rd_, sizeof rd_, "%s/r", SYSD); DIR *d = opendir(rd_);
		struct dirent *e; int bad = !d;
		while (d && (e = readdir(d))) { if (e->d_name[0] == '.' || !strcmp(e->d_name, "official")) continue;
			char f1[600], f2[600]; snprintf(f1, sizeof f1, "%s/%s", rd_, e->d_name); snprintf(f2, sizeof f2, "%s/%s", tn, e->d_name);
			if (link(f1, f2)) { char *a[] = {"cp", f1, f2, NULL}; if (spawn(a)) bad = 1; } }
		if (d) closedir(d);
		if (bad) { char *a[] = {"rm", "-rf", tn, NULL}; spawn(a); die("could not copy the official recovery system"); }
		sync(); { char *a[] = {"rm", "-rf", tp, NULL}; spawn(a); } if (rename(tn, tp)) die("could not finish the slot");
		kv_read(stp, &st, '='); kv_set(&st, "next", T); kv_set(&st, "tries", "2"); kv_set(&st, "failed", "");
	} else {
		say("No official recovery system on this computer yet: the newest official Rudolf OS is downloaded.");
		FORCE_DL = 1; int r = cmd_download(); FORCE_DL = 0; if (r) return r;
		kv_read(stp, &st, '='); T = kv(&st, "next");
		if (!*T || !official_slot(T)) die("the official release could not be prepared");
	}
	kv_set(&st, "ret", "1"); kv_write(stp, &st, '='); sync();
	if (erase) { char fr[400]; snprintf(fr, sizeof fr, "%s/../../.factory-reset", SYSD); write_file(fr, "1\n"); sync(); }
	char rp[400]; snprintf(rp, sizeof rp, "%s/%s/RELEASE", SYSD, T); kv_t rl; kv_read(rp, &rl, ' ');
	say("Returning to the official Rudolf OS %s: it starts the next time the computer restarts%s.", kv(&rl, "version"), erase ? ", with everything erased (a factory reset)" : ", with your accounts, files and apps");
	/* 1.6.0 (8.5 step 3): the official start-up files (rudolf.efi) put back from that release's boot image: staged now
	   (espcheck downloads and checks it), or at the official system's first start (boot-ok) if that fails */
	if (!getenv("RU_NOESP")) { const char *e = getenv("RU_ESPCHECK") ? getenv("RU_ESPCHECK") : "/usr/lib/rudolf/espcheck";
		if (!access(e, X_OK)) { char *a[] = {(char *)e, "repair", (char *)T, NULL}; detach(a, "/run/rudolf/espcheck.log"); } }
	return 0;
}
/* (after Return to official: the official system started; the custom build's slots are cleared) */
static void return_done(const char *bs, kv_t *st, const char *stp)
{
	if (strcmp(kv(st, "ret"), "1") || !official_slot(bs)) return;
	const char *sl[2] = {"a", "b"};
	for (int i = 0; i < 2; i++) { if (!strcmp(sl[i], bs) || official_slot(sl[i])) continue;
		char p[300]; snprintf(p, sizeof p, "%s/%s", SYSD, sl[i]); { char *a[] = {"rm", "-rf", p, NULL}; spawn(a); }
		if (!strcmp(kv(st, "prev"), sl[i])) kv_set(st, "prev", ""); say("Cleared the custom build in slot %s.", sl[i]); }
	kv_set(st, "ret", ""); kv_write(stp, st, '='); sync(); say("Back to the official Rudolf OS.");
}
/* 1.6.0 (plan Part 15; 1.5.9 8.4, 8.5): the start-up files on the drive (rudolf.efi, recovery.efi) checked by the
   official system at each start, and the official ones put back from its release's boot image when they are not
   (/usr/lib/rudolf/espcheck, in the background: it may download) */
static void esp_check(const char *bs)
{
	if (!official_slot_(bs) || getenv("RU_NOESP")) return;
	const char *e = getenv("RU_ESPCHECK") ? getenv("RU_ESPCHECK") : "/usr/lib/rudolf/espcheck";
	if (access(e, X_OK)) return;
	char *a[] = {(char *)e, "boot", (char *)bs, NULL}; detach(a, getenv("RU_ESPLOG") ? getenv("RU_ESPLOG") : "/run/rudolf/espcheck.log");
}
static int cmd_bootok(void)
{
	char bs[8], stp[300]; booted(bs); snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t st; kv_read(stp, &st, '=');
	data_fmt_mark();   /* (1.6.0: the layout of the data this system keeps, for Roll back to the last stable version) */
	if (!strcmp(bs, "disc")) return 0;
	if (recovery_start()) return 0;   /* 1.5.7: a desktop in recovery mode does not prove the normal start works */
	/* (1.5.9: the last good system, started again: the recovery system is made if it is missing or older) */
	if (strcmp(kv(&st, "next"), bs)) { if (!strcmp(kv(&st, "good"), bs)) { recovery_check(bs); recovery_refresh(bs); esp_check(bs); } return 0; }
	char g[300]; snprintf(g, sizeof g, "%s", kv(&st, "good"));
	kv_set(&st, "prev", g); kv_set(&st, "good", bs); kv_set(&st, "next", ""); kv_set(&st, "tries", "0"); kv_set(&st, "failed", "");
	kv_write(stp, &st, '='); sync();
	/* the new system brings its own desktop: a desktop installed earlier from a file no longer overrides it */
	if (!access("/persist/os/current/index.html", F_OK)) write_file("/persist/os/disabled", "system update\n");
	say("Keeping the updated system (slot %s).", bs);
	return_done(bs, &st, stp);
	recovery_check(bs);
	recovery_refresh(bs);   /* (1.5.9: the official recovery system follows the newest official release that started) */
	esp_check(bs);
	return 0;
}
static int cmd_rollback(void)
{
	char stp[300]; snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t st; kv_read(stp, &st, '=');
	char g[300], p[300]; snprintf(g, sizeof g, "%s", kv(&st, "good")); snprintf(p, sizeof p, "%s", kv(&st, "prev"));
	if (!*g || !strcmp(g, "disc")) { say("Already using the system on the disc."); return 1; }
	if (*p && strcmp(p, "disc")) { char c[700]; snprintf(c, sizeof c, "%s/%s/complete", SYSD, p); if (access(c, F_OK)) snprintf(p, sizeof p, "disc"); }
	kv_set(&st, "good", *p ? p : "disc"); kv_set(&st, "prev", g); kv_set(&st, "next", ""); kv_set(&st, "tries", "0");
	kv_write(stp, &st, '='); sync(); say("The previous system starts the next time the computer restarts."); return 0;
}
/* ---------------- 1.6.0 (the owner, 2026-11-16): Roll back to the last stable version.
   The official stable channel (OFFICIAL_URL, whatever this computer's update address is) says which release is the
   latest stable one: its signed list (manifest.txt), and the stable releases published before it: history.txt, written
   by the release workflow's promotion and signed with the release key ("rudolf-stable-history 1", then one line per
   release: "S SERIAL VERSION RELEASED"). Both are checked with the official keys only (never a developer's) and kept in
   SYSD (stable.txt/.sig, stable-history.txt/.sig) by check. A newer history replaces the kept one only when it still
   names every release the kept one names, so an older list sent again cannot take a release off it. This system is a
   stable release when it is official and its serial is the list's or in the history; Settings shows the button when it
   is not (a beta, a test or a developer's build), or when Get beta versions is on. */
static int file_official(const char *tp, const char *sp, char **text, size_t *len)
{
	size_t ml, sl; char *t = slurp(tp, &ml), *g = slurp(sp, &sl);
	int ok = t && g && sl == 64 && official(verify((unsigned char *)t, ml, (unsigned char *)g)); free(g);
	if (!ok) { free(t); return 0; }
	if (text) *text = t; else free(t);
	if (len) *len = ml;
	return 1;
}
static int stable_load(man_t *m)
{
	char a[320], b[320]; snprintf(a, sizeof a, "%s/stable.txt", SYSD); snprintf(b, sizeof b, "%s/stable.sig", SYSD);
	char *t = NULL; if (!file_official(a, b, &t, NULL)) return -1;
	int r = parse_manifest(t, m); free(t); return r;
}
static int hist_ok(const char *t) { return t && !strncmp(t, "rudolf-stable-history 1\n", 24); }
static int hist_has(const char *t, long long serial)
{
	if (!hist_ok(t)) return 0;
	for (const char *l = t; l && *l; l = strchr(l, '\n') ? strchr(l, '\n') + 1 : NULL) { long long s; if (sscanf(l, "S %lld", &s) == 1 && s == serial) return 1; }
	return 0;
}
static char *hist_load(void)
{
	char a[320], b[320]; snprintf(a, sizeof a, "%s/stable-history.txt", SYSD); snprintf(b, sizeof b, "%s/stable-history.sig", SYSD);
	char *t = NULL; if (!file_official(a, b, &t, NULL) || !hist_ok(t)) { free(t); return NULL; }
	return t;
}
static int STABLE_FETCHED;
static void stable_fetch(void)
{
	if (STABLE_FETCHED++) return;
	const char *u = off_url(0); char mu[400], su[400], mp[320], sp[320];
	snprintf(mu, sizeof mu, "%s/manifest.txt", u); snprintf(su, sizeof su, "%s/manifest.sig", u);
	snprintf(mp, sizeof mp, "%s/stable.txt.dl", SYSD); snprintf(sp, sizeof sp, "%s/stable.sig.dl", SYSD);
	if (!http_to_file(mu, mp) && !http_to_file(su, sp)) {
		char *t = NULL; man_t m, old; int good = file_official(mp, sp, &t, NULL) && !parse_manifest(t, &m); free(t);
		if (good && !stable_load(&old) && m.serial < old.serial) good = 0;   /* (never an older stable list than one seen) */
		if (good) { char a[320], b[320]; snprintf(a, sizeof a, "%s/stable.txt", SYSD); snprintf(b, sizeof b, "%s/stable.sig", SYSD); rename(mp, a); rename(sp, b); }
	}
	unlink(mp); unlink(sp);
	snprintf(mu, sizeof mu, "%s/history.txt", u); snprintf(su, sizeof su, "%s/history.sig", u);
	snprintf(mp, sizeof mp, "%s/stable-history.txt.dl", SYSD); snprintf(sp, sizeof sp, "%s/stable-history.sig.dl", SYSD);
	if (!http_to_file(mu, mp) && !http_to_file(su, sp)) {
		char *t = NULL; int good = file_official(mp, sp, &t, NULL) && hist_ok(t);
		char *old = good ? hist_load() : NULL;
		/* every release the kept list names must still be there */
		for (const char *l = old; good && l && *l; l = strchr(l, '\n') ? strchr(l, '\n') + 1 : NULL) { long long s; if (sscanf(l, "S %lld", &s) == 1 && !hist_has(t, s)) good = 0; }
		if (good) { char a[320], b[320]; snprintf(a, sizeof a, "%s/stable-history.txt", SYSD); snprintf(b, sizeof b, "%s/stable-history.sig", SYSD); rename(mp, a); rename(sp, b); }
		free(t); free(old);
	}
	unlink(mp); unlink(sp);
}
/* the running system's signer (verify(): 0 none, 1..NOFF official, more: a developer's key) */
static int run_signer(void)
{
	char bs[8], mp[400], gp[400]; booted(bs);
	if (strcmp(bs, "disc")) { snprintf(mp, sizeof mp, "%s/%s/manifest.txt", SYSD, bs); snprintf(gp, sizeof gp, "%s/%s/manifest.sig", SYSD, bs); }
	else { snprintf(mp, sizeof mp, "%s/rudolf/manifest.txt", MEDIA); snprintf(gp, sizeof gp, "%s/rudolf/manifest.sig", MEDIA); }
	size_t l1, l2; char *t1 = slurp(mp, &l1), *t2 = slurp(gp, &l2); int v = t1 && t2 && l2 == 64 ? verify((unsigned char *)t1, l1, (unsigned char *)t2) : 0;
	free(t1); free(t2); return v;
}
/* 1 a published stable release, 0 not (a beta, a test or a developer's build), -1 not known (no stable list seen yet) */
static int running_stable(long long cur, const man_t *st, int have)
{
	if (!official(run_signer())) return 0;
	if (have && st->serial == cur) return 1;
	char *h = hist_load(); int in = h && hist_has(h, cur); free(h);
	return in ? 1 : have ? 0 : -1;
}
/* the other system slot, when it holds exactly release SERIAL, complete and signed by the official key (and it is not
   the one the start-up last gave up on) */
static const char *slot_with(long long serial, const char *bs)
{
	static const char *S[2] = {"a", "b"};
	char stp[300]; snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t st; kv_read(stp, &st, '=');
	for (int i = 0; i < 2; i++) {
		if (!strcmp(S[i], bs) || !strcmp(kv(&st, "failed"), S[i])) continue;
		char c[400], mp[400], gp[400]; snprintf(c, sizeof c, "%s/%s/complete", SYSD, S[i]);
		snprintf(mp, sizeof mp, "%s/%s/manifest.txt", SYSD, S[i]); snprintf(gp, sizeof gp, "%s/%s/manifest.sig", SYSD, S[i]);
		char *t = NULL; man_t m; if (access(c, F_OK) || !file_official(mp, gp, &t, NULL)) { free(t); continue; }
		int ok = !parse_manifest(t, &m) && m.serial == serial; free(t);
		/* every file there, at its listed size (the start-up checks their hashes) */
		for (int k = 0; ok && k < NL; k++) { lay_t *y = mlayer(&m, LAYERS[k]); char f[420]; struct stat s2; if (!y) { ok = 0; break; }
			snprintf(f, sizeof f, "%s/%s/%s%s", SYSD, S[i], y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : "");
			if (stat(f, &s2) || s2.st_size != y->size) { snprintf(f, sizeof f, "%s/rudolf/%s.sfs", MEDIA, y->name); if (!strcmp(y->name, "vmlinuz") || !media_permanent() || stat(f, &s2) || s2.st_size != y->size) ok = 0; } }
		if (ok) return S[i];
	}
	return NULL;
}
static void set_stable_channel(void)
{
	kv_t cf; kv_read(CONFP, &cf, '='); kv_set(&cf, "url", off_url(0)); kv_set(&cf, "tostable", ""); kv_write(CONFP, &cf, '=');
	char ap[320]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); unlink(ap); snprintf(ap, sizeof ap, "%s/available.sig", SYSD); unlink(ap);
}
static int NOTE_N;
static void note_json(const char *w) { printf("%s", NOTE_N++ ? "," : ""); jstr(w); }
static void note_say(const char *w) { say("Note: in that release %s.", w); }
static int cmd_stable_info(void)
{
	man_t st; int have = !stable_load(&st); kv_t r; cur_release(&r); long long cur = atoll(kv(&r, "serial"));
	kv_t cf; kv_read(CONFP, &cf, '='); char bs[8]; booted(bs); int v = run_signer(), rs = running_stable(cur, &st, have);
	printf("{\"ok\":true,\"running\":{\"serial\":%lld,\"version\":", cur); jstr(kv(&r, "version")); printf("}");
	printf(",\"signer\":\"%s\",\"developer\":%s,\"beta\":%s,\"canUpdate\":%s", official(v) ? "official" : v ? "custom" : "unknown", access(EXTRAF, F_OK) ? "false" : "true",
	       on_beta(&cf) ? "true" : "false", may_change_system(1) ? "true" : "false");
	printf(",\"runningStable\":%s,\"dataFmt\":%d,\"reads\":[%d,%d]", rs > 0 ? "true" : rs == 0 ? "false" : "null", data_fmt(), READS_MIN, READS_MAX);
	if (!have) { printf(",\"stable\":null,\"how\":\"unknown\"}\n"); return 0; }
	int f, lo, hi; rel_fmt(&st, &f, &lo, &hi); char why[900] = ""; int ok = compat(&st, why, sizeof why);
	printf(",\"stable\":{\"serial\":%lld,\"version\":", st.serial); jstr(st.version); printf(",\"released\":"); jstr(st.released);
	printf(",\"datafmt\":%d,\"reads\":[%d,%d],\"recorded\":%s}", f, lo, hi, st.datafmt > 0 ? "true" : "false");
	const char *sl = slot_with(st.serial, bs);
	const char *how = !official(v) ? "official" : cur == st.serial ? "running" : sl ? "slot" : "download";
	printf(",\"how\":\"%s\",\"slot\":", how); jstr(sl ? sl : ""); printf(",\"compatible\":%s,\"why\":", ok ? "true" : "false"); jstr(why);
	printf(",\"notes\":["); NOTE_N = 0; notes_for(&st, note_json); printf("]}\n");
	return 0;
}
static int cmd_tostable(void)
{
	if (!may_change_system(0)) return 6;
	if (!access(EXTRAF, F_OK) || !official(run_signer())) { say("This computer runs a custom build: use Return to official Rudolf OS (Settings > Security) to go back to the official system."); return 9; }
	if (lockf_()) die("another update is running");
	say("Checking the last stable release at %s", off_url(0));
	stable_fetch();
	man_t st; if (stable_load(&st)) { say("Could not get the list of stable releases: check the connection and try again. Nothing was changed."); return 3; }
	kv_t r; cur_release(&r); long long cur = atoll(kv(&r, "serial")); char bs[8]; booted(bs);
	say("The last stable version: Rudolf OS %s (released %s).", st.version, st.released);
	char why[900]; if (!compat(&st, why, sizeof why)) { say("%s", why); return 8; }
	notes_for(&st, note_say);
	if (cur == st.serial) { set_stable_channel(); say("This computer already runs Rudolf OS %s, the latest stable release. Beta versions are off.", st.version); return 0; }
	const char *sl = slot_with(st.serial, bs);
	if (sl) {
		char stp[300]; snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t s2; kv_read(stp, &s2, '=');
		if (!*kv(&s2, "good")) kv_set(&s2, "good", bs);
		kv_set(&s2, "next", sl); kv_set(&s2, "tries", "2"); kv_set(&s2, "failed", ""); kv_write(stp, &s2, '='); set_stable_channel(); sync();
		say("Rudolf OS %s is still on this computer (system slot %s): nothing to download. Beta versions are off.", st.version, sl);
		say("Ready: Rudolf OS %s starts the next time the computer restarts.", st.version); return 0;
	}
	/* downloaded as an update (only the changes), from the official stable address: beta versions off ("tostable": the
	   stable release even though its number is lower), and the list it downloads checked again for this computer's data */
	{ kv_t cf; kv_read(CONFP, &cf, '='); kv_set(&cf, "url", off_url(0)); kv_set(&cf, "tostable", "1"); kv_write(CONFP, &cf, '=');
	  char ap[320]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); unlink(ap); snprintf(ap, sizeof ap, "%s/available.sig", SYSD); unlink(ap); }
	say("Beta versions are off. Downloading Rudolf OS %s into the spare system slot (only the changes).", st.version);
	COMPAT_GATE = 1; int rc = cmd_download(); COMPAT_GATE = 0;
	if (rc) say("The stable release could not be installed now; the next update brings it (beta versions stay off).");
	return rc;
}
static void slot_json(const char *s)
{
	char p[400]; snprintf(p, sizeof p, "%s/%s/RELEASE", SYSD, s); kv_t r; kv_read(p, &r, ' ');
	snprintf(p, sizeof p, "%s/%s/complete", SYSD, s);
	printf("{\"complete\":%s,\"serial\":%lld,\"version\":", access(p, F_OK) ? "false" : "true", atoll(kv(&r, "serial"))); jstr(kv(&r, "version"));
	printf(",\"released\":"); jstr(kv(&r, "released")); printf("}");
}
static int cmd_status(void)
{
	char bs[8], stp[300]; booted(bs); snprintf(stp, sizeof stp, "%s/state", SYSD); kv_t st; kv_read(stp, &st, '=');
	kv_t r; cur_release(&r); kv_t cf; kv_read(CONFP, &cf, '=');
	char *d = slurp("/etc/rudolf/update-url", NULL); if (d) { char *nl = strchr(d, '\n'); if (nl) *nl = 0; }
	printf("{\"ok\":true,\"persistent\":%s,\"booted\":", access("/run/rudolf/persistent", F_OK) ? "false" : "true"); jstr(bs);
	printf(",\"trying\":%s", strstr((access("/etc/rudolf/cmdline", F_OK) ? slurp("/proc/cmdline", NULL) : slurp("/etc/rudolf/cmdline", NULL)) ?: "", "rudolf.trying=1") ? "true" : "false");
	printf(",\"current\":{\"serial\":%lld,\"version\":", atoll(kv(&r, "serial"))); jstr(kv(&r, "version"));
	printf(",\"chromium\":"); jstr(kv(&r, "chromium")); printf(",\"kernel\":"); jstr(kv(&r, "kernel")); printf(",\"released\":"); jstr(kv(&r, "released")); printf(",\"notes\":"); jstr(kv(&r, "notes")); printf("}");
	printf(",\"state\":{\"good\":"); jstr(kv(&st, "good")); printf(",\"prev\":"); jstr(kv(&st, "prev")); printf(",\"next\":"); jstr(kv(&st, "next"));
	printf(",\"tries\":%d,\"failed\":", atoi(kv(&st, "tries"))); jstr(kv(&st, "failed")); printf("}");
	printf(",\"canUpdate\":%s,\"recovery\":%s", may_change_system(1) ? "true" : "false", recovery_start() ? "true" : "false");
	printf(",\"slots\":{\"a\":"); slot_json("a"); printf(",\"b\":"); slot_json("b"); printf(",\"r\":"); slot_json("r"); printf("}");
	/* 1.5.9 (plan 8.3): who signed the running system (official, or a developer's key in Developer mode), Developer
	   mode itself, and whether the recovery system is the official one */
	{ char mp2[400], gp2[400]; if (strcmp(bs, "disc")) { snprintf(mp2, sizeof mp2, "%s/%s/manifest.txt", SYSD, bs); snprintf(gp2, sizeof gp2, "%s/%s/manifest.sig", SYSD, bs); }
	  else { snprintf(mp2, sizeof mp2, "%s/rudolf/manifest.txt", MEDIA); snprintf(gp2, sizeof gp2, "%s/rudolf/manifest.sig", MEDIA); }
	  size_t l1, l2; char *t1 = slurp(mp2, &l1), *t2 = slurp(gp2, &l2); int v = t1 && t2 && l2 == 64 ? verify((unsigned char *)t1, l1, (unsigned char *)t2) : 0;
	  printf(",\"signer\":\"%s\",\"signerKey\":", official(v) ? "official" : v ? "custom" : "unknown");
	  if (v) { unsigned char b64[64]; EVP_EncodeBlock(b64, KEYS[v - 1], 32); jstr((char *)b64); } else printf("null");
	  free(t1); free(t2);
	  char rk[400]; snprintf(rk, sizeof rk, "%s/r/official", SYSD);
	  printf(",\"developer\":%s,\"recoveryOfficial\":%s", access(EXTRAF, F_OK) ? "false" : "true", access(rk, F_OK) ? "false" : "true");
	  /* (1.6.0, Part 16: which official release Recovery mode starts, and when it was last made) */
	  { char rr[400]; snprintf(rr, sizeof rr, "%s/r/RELEASE", SYSD); kv_t r0; kv_read(rr, &r0, ' '); struct stat rs2;
	    printf(",\"recoveryVersion\":"); jstr(access(rk, F_OK) ? "" : kv(&r0, "version")); printf(",\"recoverySerial\":%lld,\"recoveryAt\":%lld", atoll(kv(&r0, "serial")), !stat(rk, &rs2) ? (long long)rs2.st_mtime : 0LL); } }
	printf(",\"url\":"); jstr(*kv(&cf, "url") ? kv(&cf, "url") : d ? d : ""); printf(",\"auto\":%s", strcmp(kv(&cf, "auto"), "0") ? "true" : "false");
	printf(",\"beta\":%s,\"toStable\":%s", on_beta(&cf) ? "true" : "false", !strcmp(kv(&cf, "tostable"), "1") ? "true" : "false");
	/* 1.6.0: Roll back to the last stable version: whether this system is a published stable release, and which is the last */
	{ man_t sm; int have = !stable_load(&sm), rs = running_stable(atoll(kv(&r, "serial")), &sm, have);
	  printf(",\"runningStable\":%s,\"stableVersion\":", rs > 0 ? "true" : rs == 0 ? "false" : "null"); jstr(have ? sm.version : ""); }
	/* 1.6.3 (Part 19, item 2): an update held for want of a system extension's build, and why */
	{ char hp[300]; snprintf(hp, sizeof hp, "%s/held.txt", SYSD); kv_t h; kv_read(hp, &h, ' ');
	  if (*kv(&h, "serial")) { printf(",\"held\":{\"serial\":%lld,\"version\":", atoll(kv(&h, "serial"))); jstr(kv(&h, "version")); printf(",\"names\":"); jstr(kv(&h, "names")); printf(",\"why\":"); jstr(kv(&h, "why"));
	    printf(",\"anyway\":%s}", atoll(kv(&cf, "extanyway")) == atoll(kv(&h, "serial")) ? "true" : "false"); } else printf(",\"held\":null"); }
	printf(",\"checked\":%lld,\"available\":", atoll(kv(&cf, "checked")));
	char ap[300], sp[300]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); snprintf(sp, sizeof sp, "%s/available.sig", SYSD);
	size_t ml, sl; char *mt = slurp(ap, &ml), *sg = slurp(sp, &sl); man_t m; int okm = 0;
	if (mt && sg && sl == 64 && verify((unsigned char *)mt, ml, (unsigned char *)sg)) { char *c = strdup(mt); okm = !parse_manifest(c, &m); free(c); }
	if (okm && wanted(m.serial, atoll(kv(&r, "serial")))) {
		long long sz = 0; for (int i = 0; i < m.nl; i++) sz += m.L[i].size;
		/* 1.6.2 (Part 31, item 4): what is downloaded whole (layers packed another way than this computer's: no delta) */
		long long whole = 0; char wl[80] = ""; int nw = 0;
		for (int i = 1; i < NL; i++) { lay_t *y = mlayer(&m, LAYERS[i]); char lp[400]; layer_path(bs, LAYERS[i], lp, sizeof lp);
			if (y && sq_repacked(&m, i, lp)) { whole += y->size; snprintf(wl + strlen(wl), sizeof wl - strlen(wl), "%s%s", nw++ ? "," : "", LAYERS[i]); } }
		printf("{\"serial\":%lld,\"version\":", m.serial); jstr(m.version); printf(",\"notes\":"); jstr(m.notes); printf(",\"released\":"); jstr(m.released);
		printf(",\"chromium\":"); jstr(m.chromium); printf(",\"kernel\":"); jstr(m.kernel); printf(",\"urgent\":%s,\"size\":%lld", m.urgent ? "true" : "false", sz);
		printf(",\"whole\":%lld,\"wholeLayers\":", whole); jstr(wl); { char d[64] = ""; for (int i = 1; i < NL && !*d; i++) if (m.sqc[i] && strstr(wl, LAYERS[i])) sq_desc(&m, i, d, sizeof d); printf(",\"packed\":"); jstr(d); } printf("}");
	} else printf("null");
	printf("}\n"); free(mt); free(sg); free(d);
	return 0;
}

/* ---------------- 1.6.0 (plan-1.6.1 Part 16, moved to 1.6.0): each other's builds */
/* a key's fingerprint, as Settings shows it: the first 16 bytes of its SHA-256, in groups of four hex digits */
static void key_fpr(const unsigned char k[32], char *o, size_t n)
{
	unsigned char h[32]; unsigned int hl = 0; EVP_Digest(k, 32, h, &hl, EVP_sha256(), NULL);
	size_t w = 0; for (int i = 0; i < 16 && w + 6 < n; i++) w += snprintf(o + w, n - w, "%s%02x", i && !(i % 2) ? " " : "", h[i]);
}
/* which of KS (n keys) verifies the list: its index, or -1 */
static int verify_with(const unsigned char (*ks)[32], int n, const unsigned char *msg, size_t len, const unsigned char *sig)
{
	for (int i = 0; i < n; i++) {
		EVP_PKEY *k = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, ks[i], 32); if (!k) continue;
		EVP_MD_CTX *c = EVP_MD_CTX_new(); int ok = EVP_DigestVerifyInit(c, NULL, NULL, NULL, k) == 1 && EVP_DigestVerify(c, sig, 64, msg, len) == 1;
		EVP_MD_CTX_free(c); EVP_PKEY_free(k); if (ok) return i;
	}
	return -1;
}
static int url_ok(const char *u) { if (strncmp(u, "https://", 8) && !getenv("RU_OFFICIAL_URL")) return 0; for (const char *q = u; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) return 0; return 1; }
static int CU_N;
static void cu_line(const char *lv, const char *f, ...) { va_list a; va_start(a, f); char b[700]; vsnprintf(b, sizeof b, f, a); va_end(a); printf("%s[\"%s\",", CU_N++ ? "," : "", lv); jstr(b); printf("]"); }
/* does URL answer (the first byte of it) */
static int url_there(const char *u)
{
	if (curl_up()) {   /* (a HEAD request: nothing big downloaded) */
		C.setopt(CH, 10002, u); C.setopt(CH, 44, 1L); C.setopt(CH, 52, 1L); C.setopt(CH, 45, 1L); C.setopt(CH, 78, 30L); C.setopt(CH, 10018, "rudolf-update/1"); C.setopt(CH, 10007, (char *)NULL);
		if (!access("/etc/ssl/certs/ca-certificates.crt", R_OK)) C.setopt(CH, 10065, "/etc/ssl/certs/ca-certificates.crt");
		int r = C.perform(CH); long code = 0; C.getinfo(CH, 0x200002, &code); C.setopt(CH, 44, 0L); C.setopt(CH, 80, 1L);   /* (back to GET: CURLOPT_HTTPGET) */
		return !r && code >= 200 && code < 300;
	}
	char *a[] = {"wget", "-q", "--spider", "-T", "30", (char *)u, NULL}; return !spawn(a);
}
/* check-url URL: whether an update address is set up, and whose key signs it (JSON for Settings) */
static int cmd_check_url(const char *url0)
{
	char url[300]; snprintf(url, sizeof url, "%s", url0); size_t l = strlen(url); while (l && url[l - 1] == '/') url[--l] = 0;
	printf("{\"ok\":true,\"url\":"); jstr(url); printf(",\"lines\":["); CU_N = 0;
	const char *key = "none"; char fpr[64] = "", ver[64] = ""; long long ser = 0; int fail = 0;
	if (!url_ok(url)) { cu_line("fail", "The address must start with https:// and have no unusual characters."); fail = 1; goto out; }
	char T[] = "/tmp/rudolf-cu-XXXXXX"; if (!mkdtemp(T)) { cu_line("fail", "No room to check it."); fail = 1; goto out; }
	char mu[400], su[400], mp[400], sp[400], ku[400], kp[400]; snprintf(mu, sizeof mu, "%s/manifest.txt", url); snprintf(su, sizeof su, "%s/manifest.sig", url); snprintf(ku, sizeof ku, "%s/key.txt", url);
	snprintf(mp, sizeof mp, "%s/m", T); snprintf(sp, sizeof sp, "%s/s", T); snprintf(kp, sizeof kp, "%s/k", T);
	if (http_to_file(mu, mp) || http_to_file(su, sp)) { cu_line("fail", "The address does not answer, or has no release list there (manifest.txt and manifest.sig)."); fail = 1; goto clean; }
	cu_line("ok", "The address answers, with a release list.");
	size_t ml = 0, sl = 0; char *mt = slurp(mp, &ml), *sg = slurp(sp, &sl); man_t m; char *cp = mt ? strdup(mt) : NULL;
	if (!cp || parse_manifest(cp, &m)) { cu_line("fail", "What is there is not a Rudolf OS release list."); fail = 1; free(mt); free(sg); free(cp); goto clean; }
	ser = m.serial; snprintf(ver, sizeof ver, "%s", m.version);
	{ char why[600]; if (!compat(&m, why, sizeof why)) { cu_line("fail", "%s", why); fail = 1; } else cu_line("ok", "Rudolf OS %s (release %lld): it can read this computer's accounts and files.", m.version, m.serial); }
	if (*m.expires) { time_t now = time(NULL); char td[16]; strftime(td, sizeof td, "%Y-%m-%d", gmtime(&now)); if (strcmp(m.expires, td) < 0) { cu_line("fail", "Its release list expired on %s: whoever publishes it must sign it again.", m.expires); fail = 1; } }
	/* whose key */
	int v = sl == 64 ? verify((unsigned char *)mt, ml, (unsigned char *)sg) : 0;
	if (v > 0) { key = official(v) ? "official" : "developer"; key_fpr(KEYS[v - 1], fpr, sizeof fpr);
		cu_line("ok", official(v) ? "Signed with the official Rudolf OS key: updates from this address install on this computer." : "Signed with Developer mode's key: updates from this address install on this computer."); }
	else {
		size_t kl = 0; char *kt = !http_to_file(ku, kp) ? slurp(kp, &kl) : NULL; unsigned char k1[1][32]; int have = 0;
		if (kt) { char *nl = strchr(kt, '\n'); if (nl) *nl = 0; have = key_line(kt, k1[0]); }
		if (have && sl == 64 && verify_with((const unsigned char (*)[32])k1, 1, (unsigned char *)mt, ml, (unsigned char *)sg) == 0) {
			key = "other"; key_fpr(k1[0], fpr, sizeof fpr);
			cu_line("warn", "This is another build of Rudolf OS, signed with key %s: updates from it do not install on this computer. You can make a USB stick from it.", fpr); }
		else { cu_line("fail", "Its release list is not signed by a key this computer knows, and the address does not publish its own key (key.txt) that signs it."); fail = 1; }
		free(kt);
	}
	/* the files */
	{ int miss = 0; char bu[500] = "";
	  for (int i = 0; i < m.nl; i++) { char fu[500]; url_join(url, m.L[i].file, fu, sizeof fu); if (!url_there(fu)) { cu_line("fail", "%s cannot be downloaded (%s).", m.L[i].name, fu); miss++; }
		if (!strcmp(m.L[i].name, "vmlinuz") && ends_with(fu, "/vmlinuz")) snprintf(bu, sizeof bu, "%.*sboot.iso", (int)(strlen(fu) - 7), fu); }
	  if (!miss) cu_line("ok", "All %d of its files can be downloaded.", m.nl); else fail = 1;
	  if (*bu && !url_there(bu)) cu_line("warn", "It has no boot image (boot.iso) beside its kernel: a USB stick cannot be made from it."); else if (*bu) cu_line("ok", "Its boot image is there (for USB sticks)."); }
	/* the other channel */
	{ char ou[300]; int isb = ends_with(url, "/beta");
	  if (chan_url(url, !isb, ou, sizeof ou)) { char om[400]; snprintf(om, sizeof om, "%s/manifest.txt", ou); if (url_there(om)) cu_line("ok", "Its %s channel is there too.", isb ? "stable" : "beta"); else cu_line("warn", "It has no %s channel (%s), so Get beta versions has nowhere to go.", isb ? "stable" : "beta", ou); }
	  else cu_line("warn", "The address ends in neither /stable nor /beta, so Get beta versions cannot switch channels."); }
	free(mt); free(sg); free(cp);
clean: { char *a[] = {"rm", "-rf", T, NULL}; spawn(a); }
out:
	printf("],\"key\":\"%s\",\"fpr\":", key); jstr(fpr); printf(",\"serial\":%lld,\"version\":", ser); jstr(ver); printf(",\"good\":%s}\n", fail ? "false" : "true");
	return fail ? 1 : 0;
}
/* stick-fetch URL DIR: the release at URL, for a USB stick (Make a USB stick › the update address): DIR/boot.iso and
   DIR/os/system/a (its layers, list, RELEASE), checked: each file's SHA-256 against the list; the list's signature
   against the release's own key (the keys in its base layer, /etc/rudolf/rpk-keys), so a list its own system would
   refuse is refused here too. Layers this computer has with the same SHA-256 are linked, not downloaded. Prints JSON:
   {"ok","serial","version","key":"official|developer|other","fpr"}. 4: not signed by its own key; 3: a download failed. */
static int cmd_stick_fetch(const char *url0, const char *dir)
{
	char url[300]; snprintf(url, sizeof url, "%s", url0); size_t ul = strlen(url); while (ul && url[ul - 1] == '/') url[--ul] = 0;
	if (!url_ok(url)) die("the address must start with https://");
	char sd[400], mp[500], sp[500], mu[400], su[400]; snprintf(sd, sizeof sd, "%s/os/system/a", dir); mkdirs(sd);
	snprintf(mu, sizeof mu, "%s/manifest.txt", url); snprintf(su, sizeof su, "%s/manifest.sig", url);
	snprintf(mp, sizeof mp, "%s/manifest.txt", sd); snprintf(sp, sizeof sp, "%s/manifest.sig", sd);
	say("Downloading the release list from %s", url);
	if (http_to_file(mu, mp) || http_to_file(su, sp)) { say("The address does not answer."); return 3; }
	size_t ml, sl; char *mt = slurp(mp, &ml), *sg = slurp(sp, &sl); man_t m; char *cp = mt ? strdup(mt) : NULL;
	if (!cp || sl != 64 || parse_manifest(cp, &m)) { say("That is not a Rudolf OS release list."); return 4; }
	{ char why[600]; if (!sq_list_ok(&m, why, sizeof why)) { say("%s", why); return 4; } }   /* (1.6.2, Part 31) */
	long long need = 0; for (int i = 0; i < m.nl; i++) need += m.L[i].size;
	struct statvfs vf; if (!statvfs(dir, &vf) && (long long)vf.f_bavail * vf.f_frsize < need + 64LL * 1048576) { say("Not enough room on RUDOLFDATA to download it (about %lld MB).", need / 1048576 + 64); return 5; }
	char bu[500] = "";
	for (int i = 0; i < NL; i++) {
		lay_t *y = mlayer(&m, LAYERS[i]); char out[600], hex[65], fu[500], c3[4][300]; int done = 0;
		snprintf(out, sizeof out, "%s/%s%s", sd, y->name, strcmp(y->name, "vmlinuz") ? ".sfs" : ""); url_join(url, y->file, fu, sizeof fu);
		if (!strcmp(y->name, "vmlinuz") && ends_with(fu, "/vmlinuz")) snprintf(bu, sizeof bu, "%.*sboot.iso", (int)(strlen(fu) - 7), fu);
		layer_path("a", y->name, c3[0], 300); layer_path("b", y->name, c3[1], 300); layer_path("disc", y->name, c3[2], 300); snprintf(c3[3], 300, "%s", out);
		for (int c = 0; c < 4 && !done; c++) { struct stat st; if (stat(c3[c], &st) || st.st_size != y->size || sha256_file(c3[c], hex) || strcmp(hex, y->sha)) continue;
			if (c == 3) done = 1; else if (!link(c3[c], out)) done = 1; else { char *a[] = {"cp", c3[c], out, NULL}; done = !spawn(a); } }
		if (done) { say("%s: already here", y->name); continue; }
		say("%s: downloading (%lld MB)", y->name, (y->size + 1048575) / 1048576);
		if (http_to_file(fu, out) || sha256_file(out, hex) || strcmp(hex, y->sha)) { unlink(out); say("%s: the download failed or does not match the release list.", y->name); return 3; }
	}
	if (!*bu) { say("The release list does not say where its boot image is."); return 3; }
	if (sq_files_ok(&m, sd, 0)) return 9;   /* (1.6.2, Part 31: the stick starts the release's own kernel) */
	{ char bp[500]; snprintf(bp, sizeof bp, "%s/boot.iso", dir); struct stat st; if (stat(bp, &st) || st.st_size < 1048576) { say("boot image: downloading"); if (http_to_file(bu, bp)) { say("Its boot image (boot.iso) could not be downloaded."); return 3; } } }
	/* the release's own key: the base layer's list (its checksum is the signed list's, so read only after it matched) */
	unsigned char ks[8][32]; int nk = 0;
	{ char bp[600], mnt[400]; snprintf(bp, sizeof bp, "%s/base.sfs", sd); snprintf(mnt, sizeof mnt, "%s/.base", dir); mkdirs(mnt);
	  char *mo[] = {"mount", "-t", "squashfs", "-o", "ro,loop", bp, mnt, NULL}; char kf[500]; snprintf(kf, sizeof kf, "%s/etc/rudolf/rpk-keys", mnt);
	  const char *tk = getenv("RU_STICK_BASEKEYS");   /* (the host test: a key list in place of mounting the layer) */
	  /* (1.6.2, Part 31: this layer is mounted by the running kernel, which must read its compression) */
	  int c = sq_comp(bp); if (!tk && c && !(sq_running() & 1 << c)) { rmdir(mnt);
		say("This computer's Rudolf OS cannot read that release's base layer (packed with %s, which its kernel does not read): update this computer first, then make the stick.", sq_name(c)); return 9; }
	  if (tk || !spawn(mo)) { char *t = slurp(tk ? tk : kf, NULL); if (t) { char kp2[500]; snprintf(kp2, sizeof kp2, "%s/keys", dir); write_file(kp2, t); }   /* (install.sh checks the boot image with them) */
		for (char *l = t ? strtok(t, "\n") : NULL; l && nk < 8; l = strtok(NULL, "\n")) if (key_line(l, ks[nk])) nk++; free(t);
		if (!tk) { char *um[] = {"umount", mnt, NULL}; spawn(um); } }
	  rmdir(mnt); }
	int own = nk ? verify_with((const unsigned char (*)[32])ks, nk, (unsigned char *)mt, ml, (unsigned char *)sg) : -1;
	if (own < 0) { say("Refused: its release list is not signed by the key its own system trusts."); return 4; }
	int v = verify((unsigned char *)mt, ml, (unsigned char *)sg); char fpr[64]; key_fpr(ks[own], fpr, sizeof fpr);
	char rel[1200], f[600]; snprintf(rel, sizeof rel, "serial %lld\nversion %s\nreleased %s\nchromium %s\nkernel %s\nnotes %s\n", m.serial, m.version, m.released, m.chromium, m.kernel, m.notes);
	snprintf(f, sizeof f, "%s/RELEASE", sd); write_file(f, rel); snprintf(f, sizeof f, "%s/complete", sd); write_file(f, "1\n");
	snprintf(f, sizeof f, "%s/os/system/state", dir); write_file(f, "good=a\n");
	snprintf(f, sizeof f, "%s/os/update.conf", dir); { char uc[400]; snprintf(uc, sizeof uc, "url=%s\n", url); write_file(f, uc); }
	snprintf(f, sizeof f, "%s/source", dir); write_file(f, url);
	sync(); free(mt); free(sg); free(cp);
	printf("{\"ok\":true,\"serial\":%lld,\"version\":", m.serial); jstr(m.version); printf(",\"key\":\"%s\",\"fpr\":", v > 0 ? (official(v) ? "official" : "developer") : "other"); jstr(fpr); printf("}\n");
	return 0;
}

int main(int argc, char **argv)
{
	if (getenv("RU_SYSD")) snprintf(SYSD, sizeof SYSD, "%s", getenv("RU_SYSD"));
	if (getenv("RU_MEDIA")) snprintf(MEDIA, sizeof MEDIA, "%s", getenv("RU_MEDIA"));
	if (getenv("RU_CONF")) snprintf(CONFP, sizeof CONFP, "%s", getenv("RU_CONF"));
	if (getenv("RU_KEYS")) snprintf(KEYF, sizeof KEYF, "%s", getenv("RU_KEYS"));
	if (getenv("RU_SLOT")) snprintf(SLOTF, sizeof SLOTF, "%s", getenv("RU_SLOT"));
	if (getenv("RU_CMDLINE")) snprintf(CMDF, sizeof CMDF, "%s", getenv("RU_CMDLINE"));
	if (getenv("RU_MOUNTS")) snprintf(MOUNTSF, sizeof MOUNTSF, "%s", getenv("RU_MOUNTS"));
	if (getenv("RU_SYSBLOCK")) snprintf(SYSBLK, sizeof SYSBLK, "%s", getenv("RU_SYSBLOCK"));
	if (getenv("RU_EXTRA")) snprintf(EXTRAF, sizeof EXTRAF, "%s", getenv("RU_EXTRA"));
	if (getenv("RU_RPK")) snprintf(RPKB, sizeof RPKB, "%s", getenv("RU_RPK"));
	if (getenv("RU_RPK_ROOT")) snprintf(RPKR, sizeof RPKR, "%s", getenv("RU_RPK_ROOT"));
	if (argc < 2) { fputs("usage: rudolf-update status|check|download|boot-ok|rollback|set url URL|set auto 0|1|set channel beta|stable|rzs-make FILE OUT\n", stderr); return 2; }
	const char *c = argv[1];
	if (!strcmp(c, "rzs-make")) { if (argc < 4) die("usage: rzs-make FILE OUT.rzs"); return rzs_make(argv[2], argv[3]); }
	if (!strcmp(c, "delta") && argc >= 5) {
		/* delta URL OUT SIZE SEED... (testing: fetch one file using URL.rzs and the seed files) */
		char sd[4][300]; int n = 0; for (int i = 5; i < argc && n < 4; i++) snprintf(sd[n++], 300, "%s", argv[i]);
		char ru[600]; snprintf(ru, sizeof ru, "%s.rzs", argv[2]); long long got = 0;
		int r = delta_fetch(argv[2], ru, sd, n, argv[3], atoll(argv[4]), &got); say("result %d, downloaded %lld bytes", r, got); return r != 0;
	}
	if (!strcmp(c, "speedtest")) return cmd_speedtest();
	/* 1.5.7: fetch URL OUT, for Make a stick: a release's boot image (boot.iso), from an https address on github.com
	   (the one beside the kernel in the installed system's signed release list); what is in it is checked after */
	if (!strcmp(c, "fetch") && argc == 4) {
		if (strncmp(argv[2], "https://github.com/", 19) || strstr(argv[2], "..") || strchr(argv[2], '\'') || strlen(argv[2]) > 400) { say("only a Rudolf OS release on github.com"); return 2; }
		char t[600]; snprintf(t, sizeof t, "%s.part", argv[3]);
		if (http_to_file(argv[2], t)) { unlink(t); say("the download did not finish"); return 3; }
		if (rename(t, argv[3])) { unlink(t); return 3; } return 0;
	}
	load_keys();
	if (!strcmp(c, "status")) return cmd_status();
	/* verify-manifest LIST SIG (1.2.4, install.sh): is this a release list signed with a trusted key? */
	if (!strcmp(c, "verify-manifest") && argc == 4) {
		size_t ml, sl; char *mt = slurp(argv[2], &ml), *sg = slurp(argv[3], &sl);
		if (!mt || !sg || sl != 64 || !verify((unsigned char *)mt, ml, (unsigned char *)sg)) { say("not signed by Rudolf OS"); return 1; }
		man_t m; char *cp = strdup(mt); if (parse_manifest(cp, &m)) { say("not a Rudolf OS release list"); return 1; }
		printf("serial %lld\nversion %s\n", m.serial, m.version); return 0;
	}
	if (access("/run/rudolf/persistent", F_OK) && !getenv("RU_SYSD")) { say("Updates need Rudolf OS installed (or a USB drive with a RUDOLFDATA partition)."); return 2; }
	mkdirs(SYSD); { char d[300]; snprintf(d, sizeof d, "%s", CONFP); char *s = strrchr(d, '/'); if (s) { *s = 0; mkdirs(d); } }
	if (!strcmp(c, "check")) { int r = cmd_check(0); cmd_ext_catchup(); return r; }   /* (1.6.3 Part 19: after "anyway") */
	if (!strcmp(c, "download")) return cmd_download();
	if (!strcmp(c, "anyway")) return cmd_anyway();   /* 1.6.3 (Part 19) */
	if (!strcmp(c, "ext-catchup")) return cmd_ext_catchup();
	if (!strcmp(c, "boot-ok")) return cmd_bootok();
	if (!strcmp(c, "rollback")) return cmd_rollback();
	if (!strcmp(c, "stable-info")) return cmd_stable_info();   /* 1.6.0 */
	if (!strcmp(c, "to-stable")) return cmd_tostable();
	if (!strcmp(c, "recovery")) { char bs[8]; booted(bs); if (recovery_start()) { say("Not while in recovery mode."); return 1; } return recovery_refresh(bs); }
	/* 1.5.9 (plan 8.3): Developer mode (the desktop asks an administrator's password and a typed confirmation first) */
	if (!strcmp(c, "developer") && argc >= 3) {
		kv_t cf; kv_read(CONFP, &cf, '=');
		if (!strcmp(argv[2], "off")) {
			unlink(EXTRAF); kv_set(&cf, "url", ""); kv_set(&cf, "devurl", "");
			if (kv_write(CONFP, &cf, '=')) return 1;
			say("Developer mode is off: only releases signed by Rudolf OS are installed, from the official address."); return 0;
		}
		if (strcmp(argv[2], "on") || argc != 5) die("developer on KEY URL | developer off");
		unsigned char k[32]; char kl[100]; snprintf(kl, sizeof kl, "%s", argv[3]);
		if (!key_line(kl, k)) die("the key is a publisher key: 44 characters of base64 (an Ed25519 public key)");
		for (int i = 0; i < NOFF; i++) if (!memcmp(KEYS[i], k, 32)) die("that is the official Rudolf OS key");
		const char *u = argv[4]; if (strncmp(u, "https://", 8)) die("the update address starts with https://");
		for (const char *q = u; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) die("bad character in the address");
		{ char d[300]; snprintf(d, sizeof d, "%s", EXTRAF); char *sl = strrchr(d, '/'); if (sl) { *sl = 0; mkdirs(d); } }
		char line[200]; snprintf(line, sizeof line, "# Developer mode (Settings > Updates): a developer's publisher key\n%s\n", argv[3]);
		if (write_file(EXTRAF, line)) die("could not keep the key");
		kv_set(&cf, "url", u); kv_set(&cf, "devurl", u); if (kv_write(CONFP, &cf, '=')) return 1;
		say("Developer mode is on: releases signed by this key are installed too, from %s. The official recovery system stays official.", u);
		/* 1.6.0 (1.5.9 8.4): a computer that never ran an official release has none: it is downloaded now */
		if (!recovery_ok(0)) { say("There is no official recovery system on this computer yet: it is being downloaded from the official address.");
			if (!getenv("RU_NOAUTOFETCH")) { char self[300]; ssize_t n = readlink("/proc/self/exe", self, sizeof self - 1); if (n > 0) { self[n] = 0; char *a[] = {self, "recovery-fetch", NULL}; detach(a, "/run/rudolf/recovery-fetch.log"); } } }
		return 0;
	}
	if (!strcmp(c, "recovery-fetch")) return cmd_recovery_fetch();   /* 1.6.0 */
	if (!strcmp(c, "check-url") && argc == 3) { load_keys(); NOSAY = 1; return cmd_check_url(argv[2]); }   /* 1.6.0 (Part 16) */
	if (!strcmp(c, "stick-fetch") && argc == 4) { load_keys(); return cmd_stick_fetch(argv[2], argv[3]); }   /* 1.6.0 (Part 16) */
	if (!strcmp(c, "recovery-check")) { char bs[8]; booted(bs); if (recovery_start()) return 1; recovery_check(bs); return recovery_ok(0) ? 0 : 1; }
	if (!strcmp(c, "fetch") && argc == 4) { if (strncmp(argv[2], "https://", 8) && !getenv("RU_OFFICIAL_URL")) die("https only"); return http_to_file(argv[2], argv[3]) ? 3 : 0; }   /* (espcheck's download) */
	if (!strcmp(c, "return-official") && argc == 3 && (!strcmp(argv[2], "keep") || !strcmp(argv[2], "erase"))) return cmd_return(!strcmp(argv[2], "erase"));
	if (!strcmp(c, "set") && argc >= 4) {
		kv_t cf; kv_read(CONFP, &cf, '=');
		if (!strcmp(argv[2], "url")) { const char *u = argv[3]; if (*u && strncmp(u, "https://", 8) && strncmp(u, "http://", 7)) die("the address starts with https://"); for (const char *q = u; *q; q++) if (!isalnum((unsigned char)*q) && !strchr("/:._-~%+", *q)) die("bad character in the address"); kv_set(&cf, "url", u); }
		else if (!strcmp(argv[2], "auto")) kv_set(&cf, "auto", strcmp(argv[3], "0") ? "1" : "0");
		else if (!strcmp(argv[2], "channel") && (!strcmp(argv[3], "beta") || !strcmp(argv[3], "stable"))) {
			if (!access(EXTRAF, F_OK)) die("Developer mode is on: its own address is used (turn Developer mode off first)");
			int beta = !strcmp(argv[3], "beta"), was = on_beta(&cf);
			/* (1.6.0, Part 16: the repository that is set is kept; only its channel changes) */
			char cu[300], nu[300]; eff_url(&cf, cu, sizeof cu); if (!*cu) snprintf(cu, sizeof cu, "%s", off_url(0));
			if (!chan_url(cu, beta, nu, sizeof nu)) { say("The update address (%s) ends in neither /stable nor /beta, so it is used as it is: set an address that ends in /stable or /beta to choose betas.", cu); return 0; }
			kv_set(&cf, "url", nu); kv_set(&cf, "tostable", !beta && was ? "1" : "");
			/* the list already seen is the other channel's: forget it (the next one is checked with the official key as always) */
			if (beta != was) { char ap[300]; snprintf(ap, sizeof ap, "%s/available.txt", SYSD); unlink(ap); snprintf(ap, sizeof ap, "%s/available.sig", SYSD); unlink(ap); }
			if (kv_write(CONFP, &cf, '=')) return 1;
			say(beta ? "Beta versions are on: updates now come from %s." : was ? "Beta versions are off: the next update brings the latest stable release (%s)." : "Updates come from %s.", nu);
			return 0;
		}
		else die("set url|auto|channel");
		return kv_write(CONFP, &cf, '=') ? 1 : 0;
	}
	die("unknown command %s", c); return 2;
}
