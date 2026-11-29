/* rudolf-gpt: what is on a drive, read only -- Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 6, installing beside Windows, step 1).
 *
 *   rudolf-gpt list DISK [MIN_MIB]
 *
 * DISK is a block device or a drive's image. Nothing is ever written: the drive is opened O_RDONLY, and this program has no
 * code that writes to it. It prints one line per fact, for the installer (install.sh beside) and Settings to show and choose:
 *
 *   disk SECTORS SECTOR_SIZE gpt|mbr|none
 *   part N FIRST LAST KIND NAME        KIND: esp msr windows bitlocker winrecovery rudolfdata linux fat ntfs data other
 *   free FIRST LAST MIB                each unallocated area of MIN_MIB (default 16384) or more, aligned to 1 MiB
 *   bad WHY                            the table cannot be trusted (and nothing else is printed after it)
 *
 * The primary GPT header and its partition entries are only believed when both their CRC32s match; a damaged table is said
 * so and offers no free area, because a free area computed from a wrong table could lie over a partition. NAME is the
 * partition's own name, UTF-16 turned into UTF-8, with anything but printable ASCII and spaces as '?', so a line is always
 * one line. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/ioctl.h>
#include <linux/fs.h>

static uint32_t crc_tab[256];
static void crc_init(void)
{
	for (uint32_t i = 0; i < 256; i++) { uint32_t c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1; crc_tab[i] = c; }
}
static uint32_t crc32(const unsigned char *p, size_t n)
{
	uint32_t c = 0xFFFFFFFFu; while (n--) c = crc_tab[(c ^ *p++) & 255] ^ (c >> 8); return c ^ 0xFFFFFFFFu;
}
static uint32_t le32(const unsigned char *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint64_t le64(const unsigned char *p) { return le32(p) | (uint64_t)le32(p + 4) << 32; }

static int fd = -1; static uint32_t ss = 512; static uint64_t nsec;
static int rd(uint64_t off, void *b, size_t n) { return pread(fd, b, n, (off_t)off) == (ssize_t)n ? 0 : -1; }

/* a GPT type GUID as text (its mixed-endian layout, as the specification writes it) */
static void guid_txt(const unsigned char *g, char *o)
{
	sprintf(o, "%08X-%04X-%04X-%02X%02X-%02X%02X%02X%02X%02X%02X", le32(g), g[4] | g[5] << 8, g[6] | g[7] << 8,
	        g[8], g[9], g[10], g[11], g[12], g[13], g[14], g[15]);
}
/* what a partition is: its type, and for the ones Windows and Linux share, its first bytes */
static const char *kind(const char *t, uint64_t first)
{
	if (!strcmp(t, "C12A7328-F81F-11D2-BA4B-00A0C93EC93B")) return "esp";
	if (!strcmp(t, "E3C9E316-0B5C-4DB8-817D-F92DF00215AE")) return "msr";
	if (!strcmp(t, "DE94BBA4-06D1-4D40-A16A-BFD50179D6AC")) return "winrecovery";
	unsigned char b[2048];
	int ok = !rd(first * ss, b, 512) && !rd(first * ss + 1024, b + 1024, 1024);
	if (!strcmp(t, "EBD0A0A2-B9E5-4433-87C0-68B6B72699C7")) {   /* Microsoft basic data: Windows, a data drive, or FAT */
		if (ok && !memcmp(b + 3, "-FVE-FS-", 8)) return "bitlocker";
		if (ok && !memcmp(b + 3, "NTFS    ", 8)) return "windows";
		if (ok && (!memcmp(b + 82, "FAT32   ", 8) || !memcmp(b + 54, "FAT", 3))) return "fat";
		return "data";
	}
	if (!strcmp(t, "0FC63DAF-8483-4772-8E79-3D69D8477DE4")) {   /* Linux file system: ext4's label at 0x478 of its superblock */
		if (ok && b[1024 + 56] == 0x53 && b[1024 + 57] == 0xEF && !memcmp(b + 1024 + 120, "RUDOLFDATA", 10) && !b[1024 + 130]) return "rudolfdata";
		return "linux";
	}
	return "other";
}
static void name_txt(const unsigned char *u, char *o)   /* 36 UTF-16LE units */
{
	size_t k = 0;
	for (int i = 0; i < 36; i++) { unsigned c = u[2 * i] | u[2 * i + 1] << 8; if (!c) break; o[k++] = c >= 32 && c < 127 ? (char)c : '?'; }
	o[k] = 0; if (!k) strcpy(o, "-");
	for (size_t i = 0; i < k; i++) if (o[i] == ' ') o[i] = '_';
}
struct pt { uint64_t a, b; };
static int cmp(const void *x, const void *y) { const struct pt *p = x, *q = y; return p->a < q->a ? -1 : p->a > q->a; }

int main(int argc, char **argv)
{
	if (argc < 3 || strcmp(argv[1], "list")) { fprintf(stderr, "usage: rudolf-gpt list DISK [MIN_MIB]\n"); return 2; }
	uint64_t min_mib = argc > 3 ? strtoull(argv[3], NULL, 10) : 16384;
	fd = open(argv[2], O_RDONLY | O_CLOEXEC); if (fd < 0) { perror(argv[2]); return 1; }
	struct stat st; if (fstat(fd, &st)) { perror(argv[2]); return 1; }
	uint64_t bytes = 0;
	if (S_ISBLK(st.st_mode)) { int s = 0; if (!ioctl(fd, BLKSSZGET, &s) && s >= 512 && s <= 4096) ss = (uint32_t)s; if (ioctl(fd, BLKGETSIZE64, &bytes)) bytes = 0; }
	else bytes = (uint64_t)st.st_size;
	nsec = bytes / ss; crc_init();
	unsigned char mbr[512], h[4096];
	if (nsec < 64 || rd(0, mbr, 512)) { printf("disk %llu %u none\nbad the drive is too small or cannot be read\n", (unsigned long long)nsec, ss); return 1; }
	int pmbr = mbr[510] == 0x55 && mbr[511] == 0xAA && mbr[450] == 0xEE;
	if (rd(ss, h, ss) || memcmp(h, "EFI PART", 8)) {
		int any = mbr[510] == 0x55 && mbr[511] == 0xAA && (mbr[450] || mbr[466] || mbr[482] || mbr[498]);
		printf("disk %llu %u %s\n", (unsigned long long)nsec, ss, any ? "mbr" : "none");
		if (pmbr) { printf("bad the drive says it has a GPT, but its header is not there\n"); return 1; }
		return 0;
	}
	printf("disk %llu %u gpt\n", (unsigned long long)nsec, ss);
	uint32_t hs = le32(h + 12), hc = le32(h + 16);
	if (hs < 92 || hs > ss) { printf("bad the GPT header's size is wrong\n"); return 1; }
	unsigned char hb[4096]; memcpy(hb, h, hs); memset(hb + 16, 0, 4);
	if (crc32(hb, hs) != hc) { printf("bad the GPT header's checksum does not match\n"); return 1; }
	uint64_t fu = le64(h + 40), lu = le64(h + 48), pe = le64(h + 72);
	uint32_t np = le32(h + 80), es = le32(h + 84), pc = le32(h + 88);
	if (es < 128 || es > 1024 || np == 0 || np > 1024 || fu > lu || lu >= nsec || pe < 2) { printf("bad the GPT header's numbers are not possible\n"); return 1; }
	size_t tn = (size_t)np * es; unsigned char *t = malloc(tn);
	if (!t || rd(pe * ss, t, tn)) { printf("bad the partition entries cannot be read\n"); return 1; }
	if (crc32(t, tn) != pc) { printf("bad the partition entries' checksum does not match\n"); return 1; }
	struct pt used[1024]; int nu = 0;
	for (uint32_t i = 0; i < np; i++) {
		const unsigned char *e = t + (size_t)i * es; static const unsigned char z[16];
		if (!memcmp(e, z, 16)) continue;
		uint64_t a = le64(e + 32), b = le64(e + 40);
		if (a < fu || b > lu || a > b) { printf("bad partition %u lies outside the drive's usable space\n", i + 1); return 1; }
		char g[40], n[40]; guid_txt(e, g); name_txt(e + 56, n);
		printf("part %u %llu %llu %s %s\n", i + 1, (unsigned long long)a, (unsigned long long)b, kind(g, a), n);
		used[nu].a = a; used[nu].b = b; nu++;
	}
	qsort(used, nu, sizeof used[0], cmp);
	for (int i = 1; i < nu; i++) if (used[i].a <= used[i - 1].b) { printf("bad two partitions overlap\n"); return 1; }
	/* the unallocated areas, each from its first whole MiB to the last sector before the next partition */
	uint64_t al = 1048576 / ss, at = fu;
	for (int i = 0; i <= nu; i++) {
		uint64_t end = i < nu ? used[i].a - 1 : lu;
		uint64_t a = (at + al - 1) / al * al;
		if (end >= a && (end - a + 1) / al >= min_mib) {
			uint64_t len = (end - a + 1) / al * al;   /* whole MiB only */
			printf("free %llu %llu %llu\n", (unsigned long long)a, (unsigned long long)(a + len - 1), (unsigned long long)(len / al));
		}
		if (i < nu) at = used[i].b + 1;
	}
	free(t); return 0;
}
