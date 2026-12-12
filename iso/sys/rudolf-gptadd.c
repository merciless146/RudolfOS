/* rudolf-gptadd: add partitions to a GPT drive's free space, changing nothing else -- Rudolf OS 1.6.3 (docs/plan-1.6.3.md
 * Part 12, item 3, the writing step; the owner's option B, 2026-11-29: a start-up partition of Rudolf OS's own and
 * RUDOLFDATA, both in the free area, so that no byte of another system's partitions or start-up files is written).
 * GPL-2.0-or-later.
 *
 *   rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --add FIRST:LAST:KIND:NAME [--add ...] [--dry-run]
 *   rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --grow N:LAST --guid GUID [--dry-run]     (1.6.4)
 *   rudolf-gptadd DISK --tell N                                                                (1.6.4)
 *   rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --shrink N:LAST --guid GUID --keep FSLAST [--dry-run]   (1.6.4)
 *
 * HDR_CRC:ENTRIES_CRC is the table as the plan read it (rudolf-gpt list's "table" line): if the drive's table is not that
 * table now, byte for byte as far as its checksums tell, nothing is written. KIND is esp (an EFI system partition) or linux
 * (a Linux file system: RUDOLFMEDIA, RUDOLFDATA), the only two kinds Rudolf OS adds; NAME is printable ASCII, at most 36
 * characters. One to three partitions (1.6.3, 2026-12-01: RUDOLFBOOT, RUDOLFMEDIA and RUDOLFDATA). Each must lie whole inside the usable area, start and end on whole MiB, and overlap no partition and no other
 * one added. Each goes into the lowest empty entry.
 *
 * The table is believed only as rudolf-gpt believes it (both headers and both copies of the entries checked and agreeing,
 * the backup at the drive's last sector, no partition outside the usable area or over another). What changes, and nothing
 * else: the new entries (type, a new unique GUID, first and last sector, name), the entries' CRC32 in both headers, and the
 * two headers' own CRC32. The protective MBR, every other entry, every other byte of the headers and every sector outside
 * the two tables are not written. The backup copy is written first and flushed, then the primary; then both are read back
 * and checked whole, and every byte compared with what was meant. A block device is opened O_EXCL, so a drive whose
 * partitions are mounted is refused by the kernel itself. The kernel is not told of the new partitions here (the caller
 * runs partx -a for exactly them).
 *
 * 1.6.3 (2026-12-01): --remove N (up to three) takes out one of Rudolf OS's own entries: only an entry named RUDOLFBOOT,
 * RUDOLFMEDIA or RUDOLFDATA, of the kinds Rudolf OS adds (an EFI system partition or a Linux file system); any other entry is
 * refused, so no other system's partition can ever be taken out this way. Its sectors are not touched (the space becomes free).
 * Install beside uses it to take its partitions out again when it cannot finish, and Remove Rudolf OS from this drive.
 * 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): --grow N:LAST --guid GUID moves the end of RUDOLFDATA, and nothing else, to LAST:
 * only an entry named RUDOLFDATA of the Linux kind, whose unique GUID is GUID (the one recorded when it was installed, so that
 * another drive's RUDOLFDATA is never the one grown), only later (never smaller: shrinking is done offline, from Recovery),
 * only into free space directly after it (no partition between), ending on a whole MiB inside the usable area. Its start is
 * never moved. It is used alone (no --add or --remove with it), and a block device is opened without O_EXCL then, because
 * RUDOLFDATA is mounted while Rudolf OS runs: only the two tables' sectors are written, as for --add; the caller then tells the
 * kernel the partition's new size (--tell) and grows the file system. Prints: grown N OLD_LAST NEW_LAST.
 * 1.6.4 (the install-beside QEMU check, beside63_q.py, 2026-12-02): --tell N tells the running kernel the size partition N
 * has in the table (BLKPG_RESIZE_PARTITION, while it is mounted), for RUDOLFDATA only, and writes nothing. grow.sh used
 * partx -u for it, which Rudolf OS's base layer does not have: every online grow stopped after its table (exit 8), and the
 * file system was never grown. Prints: told N FIRST LAST.
 * 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): --shrink N:LAST --guid GUID --keep FSLAST moves the end of RUDOLFDATA, and
 * nothing else, back to LAST: the same entry as --grow (named RUDOLFDATA, the Linux kind, its unique GUID the one recorded at
 * install), only earlier (never larger), ending on a whole MiB, and never before FSLAST, the last sector its file system (and,
 * encrypted, the volume's header in front of it) still uses after it was made smaller: the caller (shrink.sh, from Recovery
 * mode's start-up, with the file system unmounted) shrinks the file system first and says where it ends, so the table never
 * cuts into it. Its start is never moved; the space after LAST becomes free. Used alone, opened without O_EXCL (an encrypted
 * RUDOLFDATA's mapping still holds the partition then; nothing has it mounted). Prints: shrunk N OLD_LAST NEW_LAST.
 * Prints, for each partition added: added N FIRST LAST KIND PARTGUID   (or with --dry-run: would-add ..., nothing written);
 * for each taken out: removed N NAME.
 * Exit: 0 done; 2 usage; 3 the table cannot be trusted or is not the one expected; 4 a partition that cannot go there;
 * 5 writing failed (said what was and was not written).
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <stdint.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <sys/stat.h>
#include <sys/ioctl.h>
#include <sys/random.h>
#include <linux/fs.h>
#include <linux/blkpg.h>

static uint32_t crc_tab[256];
static void crc_init(void) { for (uint32_t i = 0; i < 256; i++) { uint32_t c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1; crc_tab[i] = c; } }
static uint32_t crc32(const unsigned char *p, size_t n) { uint32_t c = 0xFFFFFFFFu; while (n--) c = crc_tab[(c ^ *p++) & 255] ^ (c >> 8); return c ^ 0xFFFFFFFFu; }
static uint32_t le16(const unsigned char *p) { return p[0] | p[1] << 8; }
static uint32_t le32(const unsigned char *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint64_t le64(const unsigned char *p) { return le32(p) | (uint64_t)le32(p + 4) << 32; }
static void put32(unsigned char *p, uint32_t v) { for (int i = 0; i < 4; i++) p[i] = v >> (8 * i); }
static void put64(unsigned char *p, uint64_t v) { for (int i = 0; i < 8; i++) p[i] = v >> (8 * i); }

static int fd = -1; static uint32_t ss = 512; static uint64_t nsec;
static int rd(uint64_t off, void *b, size_t n) { return pread(fd, b, n, (off_t)off) == (ssize_t)n ? 0 : -1; }
static int wr(uint64_t off, const void *b, size_t n) { return pwrite(fd, b, n, (off_t)off) == (ssize_t)n ? 0 : -1; }
static int no(int rc, const char *why) { printf("refused %s\nNothing was written.\n", why); return rc; }

/* the GUIDs, in the on-disk (mixed-endian) layout */
static const unsigned char T_ESP[16] = { 0x28, 0x73, 0x2A, 0xC1, 0x1F, 0xF8, 0xD2, 0x11, 0xBA, 0x4B, 0x00, 0xA0, 0xC9, 0x3E, 0xC9, 0x3B };
static const unsigned char T_LINUX[16] = { 0xAF, 0x3D, 0xC6, 0x0F, 0x83, 0x84, 0x72, 0x47, 0x8E, 0x79, 0x3D, 0x69, 0xD8, 0x47, 0x7D, 0xE4 };

struct tab { unsigned char h[4096], b[4096]; unsigned char *e, *e2; uint64_t pe, pe2, alt, fu, lu; uint32_t np, es, pc; size_t tn; };

static int header(uint64_t lba, unsigned char *h)
{
	if (lba >= nsec || rd(lba * ss, h, ss) || memcmp(h, "EFI PART", 8)) return -1;
	uint32_t hs = le32(h + 12); if (hs < 92 || hs > ss) return -1;
	unsigned char hb[4096]; memcpy(hb, h, hs); memset(hb + 16, 0, 4);
	return crc32(hb, hs) == le32(h + 16) ? 0 : -1;
}
/* the table, checked whole as rudolf-gpt checks it; NULL and WHY when it cannot be trusted */
static const char *load(struct tab *t)
{
	unsigned char mbr[512];
	if (nsec < 64 || rd(0, mbr, 512)) return "the drive is too small or cannot be read";
	if (mbr[510] != 0x55 || mbr[511] != 0xAA) return "the drive has no protective MBR";
	int pm = 0, other = 0; for (int i = 0; i < 4; i++) { unsigned k = mbr[446 + 16 * i + 4]; if (k == 0xEE) pm = 1; else if (k) other = 1; }
	if (!pm || other) return "the drive's MBR is not a GPT's protective one alone (an MBR or a hybrid MBR)";
	if (header(1, t->h)) return "the primary GPT header is missing or damaged";
	t->alt = le64(t->h + 32); t->fu = le64(t->h + 40); t->lu = le64(t->h + 48); t->pe = le64(t->h + 72);
	t->np = le32(t->h + 80); t->es = le32(t->h + 84); t->pc = le32(t->h + 88);
	if (le64(t->h + 24) != 1 || t->es < 128 || t->es > 1024 || t->es % 8 || !t->np || t->np > 1024 || t->fu > t->lu || t->pe < 2) return "the GPT header's numbers are not possible";
	t->tn = (size_t)t->np * t->es; uint64_t tsec = (t->tn + ss - 1) / ss;
	if (t->pe + tsec > t->fu) return "the partition entries lie inside the drive's usable space";
	if (t->alt != nsec - 1) return "the backup GPT is not at the drive's end";
	if (!(t->e = calloc(1, tsec * ss)) || !(t->e2 = calloc(1, tsec * ss)) || rd(t->pe * ss, t->e, t->tn)) return "the partition entries cannot be read";
	if (crc32(t->e, t->tn) != t->pc) return "the partition entries' checksum does not match";
	if (header(t->alt, t->b)) return "the backup GPT header is missing or damaged";
	t->pe2 = le64(t->b + 72);
	if (le64(t->b + 24) != t->alt || le64(t->b + 32) != 1 || le64(t->b + 40) != t->fu || le64(t->b + 48) != t->lu || memcmp(t->b + 56, t->h + 56, 16) ||
	    le32(t->b + 80) != t->np || le32(t->b + 84) != t->es || le32(t->b + 88) != t->pc) return "the backup GPT does not match the primary one";
	if (t->pe2 <= t->lu || t->pe2 + tsec > t->alt) return "the backup partition entries lie inside the drive's usable space";
	if (rd(t->pe2 * ss, t->e2, t->tn) || memcmp(t->e, t->e2, t->tn)) return "the backup partition entries differ from the primary ones";
	static const unsigned char z[16];
	for (uint32_t i = 0; i < t->np; i++) {
		const unsigned char *e = t->e + (size_t)i * t->es; if (!memcmp(e, z, 16)) continue;
		uint64_t a = le64(e + 32), b = le64(e + 40);
		if (a < t->fu || b > t->lu || a > b) return "a partition lies outside the drive's usable space";
		for (uint32_t j = 0; j < i; j++) { const unsigned char *f = t->e + (size_t)j * t->es; if (!memcmp(f, z, 16)) continue;
			if (a <= le64(f + 40) && le64(f + 32) <= b) return "two partitions overlap"; }
	}
	return NULL;
}
static void hdr_seal(unsigned char *h) { uint32_t hs = le32(h + 12); put32(h + 16, 0); put32(h + 16, crc32(h, hs)); }

struct add { uint64_t a, b; const unsigned char *type; const char *kind; char name[37]; uint32_t slot; unsigned char guid[16]; };

int main(int argc, char **argv)
{
	const char *dev = NULL, *expect = NULL, *gguid = NULL; struct add ad[3]; int na = 0, dry = 0; unsigned rmv[3]; int nr = 0;
	unsigned gn = 0; uint64_t glast = 0;   /* (--grow; --shrink: the same entry, gsh set) */
	int gsh = 0; uint64_t keep = 0; int haskeep = 0;   /* (--shrink, --keep) */
	unsigned tn = 0;   /* (--tell) */
	for (int i = 1; i < argc; i++) {
		if (!strcmp(argv[i], "--expect") && i + 1 < argc) expect = argv[++i];
		else if (!strcmp(argv[i], "--dry-run")) dry = 1;
		else if (!strcmp(argv[i], "--add") && i + 1 < argc) {
			if (na == 3) return no(2, "at most three partitions are added");
			struct add *x = &ad[na++]; char k[16], n[64]; unsigned long long a, b; int used = 0;
			if (sscanf(argv[++i], "%llu:%llu:%15[a-z]:%n", &a, &b, k, &used) != 3 || !used) return no(2, "--add FIRST:LAST:KIND:NAME");
			snprintf(n, sizeof n, "%s", argv[i] + used); x->a = a; x->b = b;
			if (!strcmp(k, "esp")) { x->type = T_ESP; x->kind = "esp"; } else if (!strcmp(k, "linux")) { x->type = T_LINUX; x->kind = "linux"; }
			else return no(2, "a partition's kind is esp or linux");
			size_t l = strlen(n); if (!l || l > 36) return no(2, "a partition's name is 1 to 36 characters");
			for (size_t c = 0; c < l; c++) if (n[c] < 32 || n[c] > 126) return no(2, "a partition's name is printable ASCII");
			memcpy(x->name, n, l + 1);
		} else if (!strcmp(argv[i], "--remove") && i + 1 < argc) {
			if (nr == 3) return no(2, "at most three partitions are taken out");
			char *e2; unsigned long v = strtoul(argv[++i], &e2, 10); if (*e2 || !v || v > 128) return no(2, "--remove N: a partition's number");
			rmv[nr++] = (unsigned)v;
		} else if (!strcmp(argv[i], "--grow") && i + 1 < argc) {
			unsigned long long l; int used = 0; if (gn || sscanf(argv[++i], "%u:%llu%n", &gn, &l, &used) != 2 || argv[i][used] || !gn || gn > 128) return no(2, "--grow N:LAST, once");
			glast = l;
		} else if (!strcmp(argv[i], "--shrink") && i + 1 < argc) {
			unsigned long long l; int used = 0; if (gn || sscanf(argv[++i], "%u:%llu%n", &gn, &l, &used) != 2 || argv[i][used] || !gn || gn > 128) return no(2, "--shrink N:LAST, once");
			glast = l; gsh = 1;
		} else if (!strcmp(argv[i], "--keep") && i + 1 < argc) {
			char *e2; unsigned long long v = strtoull(argv[++i], &e2, 10); if (haskeep || *e2 || !argv[i][0]) return no(2, "--keep FSLAST, once"); keep = v; haskeep = 1;
		} else if (!strcmp(argv[i], "--guid") && i + 1 < argc) gguid = argv[++i];
		else if (!strcmp(argv[i], "--tell") && i + 1 < argc) { char *e2; unsigned long v = strtoul(argv[++i], &e2, 10); if (tn || *e2 || !v || v > 128) return no(2, "--tell N, once"); tn = (unsigned)v; }
		else if (!dev && argv[i][0] != '-') dev = argv[i];
		else return no(2, "usage: rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --add FIRST:LAST:KIND:NAME [--add ...] | --grow N:LAST --guid GUID [--dry-run]");
	}
	unsigned eh = 0, ee = 0;
	if (tn && (na || nr || gn || gguid || expect || dry)) return no(2, "--tell N, alone");
	if (gn && (na || nr || !gguid || strlen(gguid) != 36)) return no(2, gsh ? "--shrink N:LAST --guid GUID --keep FSLAST, alone (no --add or --remove with it)" : "--grow N:LAST --guid GUID, alone (no --add or --remove with it)");
	if (!gn && gguid) return no(2, "--guid goes with --grow or --shrink");
	if (gsh != haskeep) return no(2, "--keep FSLAST goes with --shrink, and --shrink needs it");
	if (!dev || (!tn && ((!na && !nr && !gn) || !expect)) || (!tn && sscanf(expect, "%8x:%8x", &eh, &ee) != 2)) return no(2, "usage: rudolf-gptadd DISK --expect HDR_CRC:ENTRIES_CRC --add FIRST:LAST:KIND:NAME [--add ...] [--dry-run]");

	struct stat st; if (stat(dev, &st)) { printf("refused %s: %s\nNothing was written.\n", dev, strerror(errno)); return 2; }
	if (!S_ISBLK(st.st_mode) && !S_ISREG(st.st_mode)) return no(2, "not a drive or a drive's image");
	if (tn && !S_ISBLK(st.st_mode)) return no(2, "--tell is for a drive: a drive's image has no partitions in the kernel");
	if (tn) dry = 1;   /* (--tell writes nothing: the drive opened read-only) */
	fd = open(dev, (dry ? O_RDONLY : O_RDWR) | O_CLOEXEC | (S_ISBLK(st.st_mode) && !dry && !gn ? O_EXCL : 0));   /* (--grow: RUDOLFDATA is mounted; --shrink: its mapping holds it) */
	if (fd < 0) { printf("refused %s: %s%s\nNothing was written.\n", dev, strerror(errno), errno == EBUSY ? " (a partition on it is in use)" : ""); return 3; }
	uint64_t bytes = 0;
	if (S_ISBLK(st.st_mode)) { int s = 0; if (!ioctl(fd, BLKSSZGET, &s) && s >= 512 && s <= 4096) ss = (uint32_t)s; if (ioctl(fd, BLKGETSIZE64, &bytes)) bytes = 0; }
	else bytes = (uint64_t)st.st_size;
	nsec = bytes / ss; crc_init();

	struct tab t = {0}; const char *why = load(&t); char w[200];
	if (why) { snprintf(w, sizeof w, "the drive's partition table cannot be trusted: %s", why); return no(3, w); }
	if (tn) {   /* the kernel told the size RUDOLFDATA has in the (checked) table; nothing written */
		if (tn > t.np) return no(4, "there is no such partition entry");
		const unsigned char *e = t.e + (size_t)(tn - 1) * t.es; char nm[40] = ""; size_t k = 0;
		for (size_t c = 0; c + 1 < 72 && k + 1 < sizeof nm; c += 2) { if (!e[56 + c] && !e[57 + c]) break; nm[k++] = e[57 + c] ? '?' : (char)e[56 + c]; } nm[k] = 0;
		if (memcmp(e, T_LINUX, 16) || strcmp(nm, "RUDOLFDATA")) { snprintf(w, sizeof w, "partition %u is not RUDOLFDATA (a Linux file system named RUDOLFDATA)", tn); return no(4, w); }
		uint64_t a = le64(e + 32), b = le64(e + 40);
		struct blkpg_partition bp; memset(&bp, 0, sizeof bp); bp.start = (long long)(a * ss); bp.length = (long long)((b - a + 1) * ss); bp.pno = (int)tn;
		struct blkpg_ioctl_arg ba; memset(&ba, 0, sizeof ba); ba.op = BLKPG_RESIZE_PARTITION; ba.datalen = sizeof bp; ba.data = &bp;
		if (ioctl(fd, BLKPG, &ba)) { snprintf(w, sizeof w, "the kernel was not told partition %u's size: %s", tn, strerror(errno)); return no(5, w); }
		printf("told %u %llu %llu\n", tn, (unsigned long long)a, (unsigned long long)b); close(fd); return 0;
	}
	if (le32(t.h + 16) != eh || t.pc != ee) { snprintf(w, sizeof w, "the partition table is not the one the plan read (it was %08x:%08x, it is %08x:%08x now): read the drive again", eh, ee, le32(t.h + 16), t.pc); return no(3, w); }

	/* the entries to take out: Rudolf OS's own, by name and kind, nothing else */
	for (int i = 0; i < nr; i++) {
		if (rmv[i] > t.np) return no(4, "there is no such partition entry");
		const unsigned char *e = t.e + (size_t)(rmv[i] - 1) * t.es; char nm[40] = ""; size_t k = 0;
		for (size_t c = 0; c + 1 < 72 && k + 1 < sizeof nm; c += 2) { if (!e[56 + c] && !e[57 + c]) break; nm[k++] = e[57 + c] ? '?' : (char)e[56 + c]; } nm[k] = 0;
		if ((memcmp(e, T_ESP, 16) && memcmp(e, T_LINUX, 16)) || (strcmp(nm, "RUDOLFBOOT") && strcmp(nm, "RUDOLFMEDIA") && strcmp(nm, "RUDOLFDATA"))) {
			snprintf(w, sizeof w, "partition %u is not one of Rudolf OS's own (RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA): it is never taken out", rmv[i]); return no(4, w); }
		for (int j = 0; j < i; j++) if (rmv[j] == rmv[i]) return no(2, "a partition named twice");
	}
	/* --grow: RUDOLFDATA, by its name, kind and GUID; later, only into the free space right after it */
	uint64_t gold = 0; uint64_t al0 = 1048576 / ss;
	if (gn) {
		if (gn > t.np) return no(4, "there is no such partition entry");
		const unsigned char *e = t.e + (size_t)(gn - 1) * t.es; char nm[40] = "", g[40]; size_t k = 0;
		for (size_t c = 0; c + 1 < 72 && k + 1 < sizeof nm; c += 2) { if (!e[56 + c] && !e[57 + c]) break; nm[k++] = e[57 + c] ? '?' : (char)e[56 + c]; } nm[k] = 0;
		if (memcmp(e, T_LINUX, 16) || strcmp(nm, "RUDOLFDATA")) { snprintf(w, sizeof w, "partition %u is not RUDOLFDATA (a Linux file system named RUDOLFDATA): only it is ever %s", gn, gsh ? "made smaller" : "grown"); return no(4, w); }
		snprintf(g, sizeof g, "%08X-%04X-%04X-%02X%02X-%02X%02X%02X%02X%02X%02X", le32(e + 16), le16(e + 20), le16(e + 22), e[24], e[25], e[26], e[27], e[28], e[29], e[30], e[31]);
		if (strcasecmp(g, gguid)) { snprintf(w, sizeof w, "partition %u is a RUDOLFDATA, but not the one recorded when Rudolf OS was installed (%s, not %.36s)", gn, g, gguid); return no(4, w); }
		gold = le64(e + 40);
		if (gsh) {   /* (--shrink: earlier, on a whole MiB, never before the file system's last sector, never its start) */
			uint64_t ga = le64(e + 32);
			if (glast >= gold) return no(4, "a partition is only made smaller here, never larger (that is --grow)");
			if ((glast + 1) % al0) return no(4, "the new end is not on a whole MiB");
			if (glast < ga || keep < ga) return no(4, "the new end lies before the partition's start");
			if (keep > gold) return no(4, "the file system's last sector (--keep) lies outside the partition");
			if (glast < keep) { snprintf(w, sizeof w, "the new end (%llu) would cut into the file system, which ends at %llu", (unsigned long long)glast, (unsigned long long)keep); return no(4, w); }
			printf("%s %u %llu %llu\n", dry ? "would-shrink" : "planned-shrink", gn, (unsigned long long)gold, (unsigned long long)glast);
			goto planned;
		}
		if (glast <= gold) return no(4, "a partition is only grown here, never made smaller (that is done from Recovery)");
		if ((glast + 1) % al0) return no(4, "the new end is not on a whole MiB");
		if (glast > t.lu) { snprintf(w, sizeof w, "the new end (%llu) lies outside the drive's usable space (to %llu)", (unsigned long long)glast, (unsigned long long)t.lu); return no(4, w); }
		static const unsigned char z0[16];
		for (uint32_t j = 0; j < t.np; j++) { const unsigned char *f = t.e + (size_t)j * t.es; if (j == gn - 1 || !memcmp(f, z0, 16)) continue;
			if (gold + 1 <= le64(f + 40) && le64(f + 32) <= glast) { snprintf(w, sizeof w, "the space it would grow into is not free: partition %u lies there", j + 1); return no(4, w); } }
		printf("%s %u %llu %llu\n", dry ? "would-grow" : "planned-grow", gn, (unsigned long long)gold, (unsigned long long)glast);
	}
	planned:;
	/* where each goes: whole MiB, inside the usable area, over nothing, into the lowest empty entries */
	uint64_t al = 1048576 / ss; static const unsigned char z[16]; uint32_t next = 0;
	for (int i = 0; i < na; i++) {
		struct add *x = &ad[i];
		if (x->a > x->b || x->a % al || (x->b + 1) % al) { snprintf(w, sizeof w, "partition %d (%llu-%llu) does not start and end on whole MiB", i + 1, (unsigned long long)x->a, (unsigned long long)x->b); return no(4, w); }
		if (x->a < t.fu || x->b > t.lu) { snprintf(w, sizeof w, "partition %d (%llu-%llu) lies outside the drive's usable space (%llu-%llu)", i + 1, (unsigned long long)x->a, (unsigned long long)x->b, (unsigned long long)t.fu, (unsigned long long)t.lu); return no(4, w); }
		for (uint32_t j = 0; j < t.np; j++) { const unsigned char *e = t.e + (size_t)j * t.es; if (!memcmp(e, z, 16)) continue;
			if (x->a <= le64(e + 40) && le64(e + 32) <= x->b) { snprintf(w, sizeof w, "partition %d (%llu-%llu) lies over partition %u", i + 1, (unsigned long long)x->a, (unsigned long long)x->b, j + 1); return no(4, w); } }
		for (int k = 0; k < i; k++) if (x->a <= ad[k].b && ad[k].a <= x->b) return no(4, "the partitions to add lie over each other");
		while (next < t.np && memcmp(t.e + (size_t)next * t.es, z, 16)) next++;
		if (next >= t.np) return no(4, "the partition table has no empty entry left");
		x->slot = next++;
		if (getrandom(x->guid, 16, 0) != 16) return no(5, "no random numbers for the new partition's GUID");
		x->guid[7] = (x->guid[7] & 0x0F) | 0x40; x->guid[8] = (x->guid[8] & 0x3F) | 0x80;   /* a version 4 GUID, in GPT's byte order */
	}
	for (int i = 0; i < na; i++) {
		struct add *x = &ad[i]; char g[40];
		snprintf(g, sizeof g, "%08X-%04X-%04X-%02X%02X-%02X%02X%02X%02X%02X%02X", le32(x->guid), le16(x->guid + 4), le16(x->guid + 6), x->guid[8], x->guid[9], x->guid[10], x->guid[11], x->guid[12], x->guid[13], x->guid[14], x->guid[15]);
		printf("%s %u %llu %llu %s %s\n", dry ? "would-add" : "planned", x->slot + 1, (unsigned long long)x->a, (unsigned long long)x->b, x->kind, g);
	}
	for (int i = 0; i < nr; i++) printf("%s %u\n", dry ? "would-remove" : "planned-remove", rmv[i]);
	if (dry) { puts("Nothing was written (--dry-run)."); return 0; }

	/* the new entries, both headers' entries CRC, both headers sealed; nothing else */
	size_t tsec = (t.tn + ss - 1) / ss; unsigned char *ne = malloc(tsec * ss); if (!ne) return no(5, "out of memory");
	memcpy(ne, t.e, tsec * ss);   /* (past tn: the sector's tail, read back as it was) */
	if (rd(t.pe * ss, ne, tsec * ss)) return no(5, "the partition entries' sectors cannot be read whole");
	char rname[3][40];
	for (int i = 0; i < nr; i++) { unsigned char *e = ne + (size_t)(rmv[i] - 1) * t.es; size_t k = 0;
		for (size_t c = 0; c + 1 < 72 && k + 1 < 40; c += 2) { if (!e[56 + c]) break; rname[i][k++] = (char)e[56 + c]; } rname[i][k] = 0; memset(e, 0, t.es); }
	if (gn) put64(ne + (size_t)(gn - 1) * t.es + 40, glast);   /* (the end alone: its start, type, GUID, name and attributes as they were) */
	for (int i = 0; i < na; i++) {
		unsigned char *e = ne + (size_t)ad[i].slot * t.es; memset(e, 0, t.es);
		memcpy(e, ad[i].type, 16); memcpy(e + 16, ad[i].guid, 16); put64(e + 32, ad[i].a); put64(e + 40, ad[i].b);
		for (size_t c = 0; ad[i].name[c]; c++) { e[56 + 2 * c] = (unsigned char)ad[i].name[c]; e[57 + 2 * c] = 0; }
	}
	uint32_t npc = crc32(ne, t.tn);
	unsigned char nh[4096], nb[4096]; memcpy(nh, t.h, ss); memcpy(nb, t.b, ss); put32(nh + 88, npc); put32(nb + 88, npc); hdr_seal(nh); hdr_seal(nb);
	unsigned char *ne2 = malloc(tsec * ss); if (!ne2 || rd(t.pe2 * ss, ne2, tsec * ss)) return no(5, "the backup entries' sectors cannot be read whole");
	memcpy(ne2, ne, t.tn);
	/* the backup first, flushed, then the primary: a stop between them leaves a primary that still checks */
	if (wr(t.pe2 * ss, ne2, tsec * ss) || wr(t.alt * ss, nb, ss) || fsync(fd)) { printf("failed writing the backup table: %s. The primary table was not written; the other system's own tools can repair the backup from it.\n", strerror(errno)); return 5; }
	if (wr(t.pe * ss, ne, tsec * ss) || wr(1ull * ss, nh, ss) || fsync(fd)) { printf("failed writing the primary table: %s. The backup table holds the new partitions; repair the primary from it (gdisk) before using the drive.\n", strerror(errno)); return 5; }
	if (S_ISBLK(st.st_mode)) ioctl(fd, BLKFLSBUF, 0);
	/* read back: the table checks whole, it is exactly what was meant, and its checksums are the new ones */
	struct tab u = {0}; why = load(&u);
	if (why || memcmp(u.e, ne, t.tn) || memcmp(u.h, nh, ss) || memcmp(u.b, nb, ss)) { printf("failed: the table read back is not what was written (%s). Do not use the drive until it is checked (gdisk's verify).\n", why ? why : "a byte differs"); return 5; }
	for (int i = 0; i < na; i++) {
		char g[40]; struct add *x = &ad[i];
		snprintf(g, sizeof g, "%08X-%04X-%04X-%02X%02X-%02X%02X%02X%02X%02X%02X", le32(x->guid), le16(x->guid + 4), le16(x->guid + 6), x->guid[8], x->guid[9], x->guid[10], x->guid[11], x->guid[12], x->guid[13], x->guid[14], x->guid[15]);
		printf("added %u %llu %llu %s %s\n", x->slot + 1, (unsigned long long)x->a, (unsigned long long)x->b, x->kind, g);
	}
	for (int i = 0; i < nr; i++) printf("removed %u %s\n", rmv[i], rname[i]);
	if (gn) printf("%s %u %llu %llu\n", gsh ? "shrunk" : "grown", gn, (unsigned long long)gold, (unsigned long long)glast);
	printf("table %08x %08x\n", le32(nh + 16), npc);
	close(fd); return 0;
}
