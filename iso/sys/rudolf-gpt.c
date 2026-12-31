/* rudolf-gpt: what is on a drive, read only -- Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3: installing beside
 * other systems on the same drive). GPL-2.0-or-later.
 *
 *   rudolf-gpt list DISK [MIN_MIB]      the partition table, and the unallocated areas of MIN_MIB (default 16384) or more
 *   rudolf-gpt esp DISK N               the FAT file system of partition N (an EFI system partition): its room, and the
 *                                       folders in its \EFI\ (each system's own); partition N found through a checked table
 *   rudolf-gpt fat FILE                 a FAT image (Rudolf OS's own start-up files, efi/efiboot.img): its room and every file
 *   rudolf-gpt part DISK N              1.6.4 (docs/plan-1.6.4.md Part 20, "Windows on Rudolf OS's own disk"; devplug's own_part_ok):
 *                                       partition N alone, through the checked table, with what a list leaves out (after
 *                                       the disk line):
 *                                       "part N FIRST LAST KIND NAME TYPE_GUID UNIQUE_GUID ATTRIBUTES" (ATTRIBUTES: the entry's
 *                                       64 attribute bits, 16 hex digits); not a GPT drive, a bad table or no partition N: exit 1
 *
 *   rudolf-gpt dir FOLDER | dirs FOLDER 1.6.5 (the review of Bring your files, bringfiles.sh): can FOLDER (dirs: and each folder
 *                                       below it, links not followed) be read to its end? BusyBox's ls and find take a folder
 *                                       that a failing drive stops giving for one that ends there. "FOLDER (WHY)" a line for each
 *                                       that cannot; exit 0 all whole, 1 something said, 3 it could not be said
 *
 * DISK is a block device or a drive's image. Nothing is ever written: every file is opened O_RDONLY, and this program has no
 * code that writes to one. Nothing is mounted. Each fact is one line:
 *
 *   disk SECTORS SECTOR_SIZE gpt|mbr|none
 *   part N FIRST LAST KIND NAME   KIND: esp msr windows bitlocker winrecovery rudolfdata linux swap fat ntfs data other
 *   free FIRST LAST MIB           each unallocated area of MIN_MIB or more, from its first whole MiB, whole MiB only
 *   table HDR_CRC ENTRIES_CRC     (list) the primary header's CRC32 and the partition entries', in hex: the table as read,
 *                                 which rudolf-gptadd --expect compares before it writes (Part 12 item 3, the writing step)
 *   note hybrid-mbr               the MBR names partitions of its own beside the GPT's (Boot Camp, an old tool's)
 *   fat FAT12|FAT16|FAT32 CLUSTER_BYTES CLUSTERS FREE_CLUSTERS
 *   efi NAME                      a folder in \EFI\ (esp), by its long name
 *   file BYTES PATH               a file (fat), its path from the root, '/' between folders
 *   bad WHY                       the table or file system cannot be trusted (nothing else is printed after it; exit 1)
 *
 * The GPT is believed only when the primary header, its partition entries, the backup header at the drive's last sector and
 * its own copy of the entries all check (each header's CRC32, the entries' CRC32 in both, the two headers agreeing, the
 * usable area clear of both copies). A damaged table is said so and offers no free area, because a free area computed from
 * a wrong table could lie over a partition. A name is one line of plain text: anything but printable ASCII becomes '?',
 * and in a partition's name a space becomes '_'.
 */
#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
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
static uint32_t le16(const unsigned char *p) { return p[0] | p[1] << 8; }
static uint32_t le32(const unsigned char *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }
static uint64_t le64(const unsigned char *p) { return le32(p) | (uint64_t)le32(p + 4) << 32; }

static int fd = -1; static uint32_t ss = 512; static uint64_t nsec;
static int rd(uint64_t off, void *b, size_t n) { return pread(fd, b, n, (off_t)off) == (ssize_t)n ? 0 : -1; }
static int bad(const char *why) { printf("bad %s\n", why); return 1; }

static int open_disk(const char *path)
{
	fd = open(path, O_RDONLY | O_CLOEXEC); if (fd < 0) { perror(path); return -1; }
	struct stat st; if (fstat(fd, &st)) { perror(path); return -1; }
	uint64_t bytes = 0;
	if (S_ISBLK(st.st_mode)) { int s = 0; if (!ioctl(fd, BLKSSZGET, &s) && s >= 512 && s <= 4096) ss = (uint32_t)s; if (ioctl(fd, BLKGETSIZE64, &bytes)) bytes = 0; }
	else if (S_ISREG(st.st_mode)) bytes = (uint64_t)st.st_size;
	else { fprintf(stderr, "%s: not a drive or an image\n", path); return -1; }
	nsec = bytes / ss; crc_init(); return 0;
}

/* a GPT type GUID as text (its mixed-endian layout, as the specification writes it) */
static void guid_txt(const unsigned char *g, char *o)
{
	snprintf(o, 40, "%08X-%04X-%04X-%02X%02X-%02X%02X%02X%02X%02X%02X", le32(g), le16(g + 4), le16(g + 6),
	         g[8], g[9], g[10], g[11], g[12], g[13], g[14], g[15]);
}
static int is(const char *t, const char *g) { return !strcmp(t, g); }
/* what a partition is: its type, and for the types Windows and Linux use for more than one thing, its first bytes */
static const char *kind(const char *t, uint64_t first)
{
	if (is(t, "C12A7328-F81F-11D2-BA4B-00A0C93EC93B")) return "esp";
	if (is(t, "E3C9E316-0B5C-4DB8-817D-F92DF00215AE")) return "msr";
	if (is(t, "DE94BBA4-06D1-4D40-A16A-BFD50179D6AC")) return "winrecovery";
	if (is(t, "0657FD6D-A4AB-43C4-84E5-0933C84B4F4F")) return "swap";
	unsigned char b[2048];
	int ok = first < nsec && !rd(first * ss, b, 512) && !rd(first * ss + 1024, b + 1024, 1024);
	if (is(t, "EBD0A0A2-B9E5-4433-87C0-68B6B72699C7")) {   /* Microsoft basic data: Windows, a data drive, or FAT */
		if (ok && !memcmp(b + 3, "-FVE-FS-", 8)) return "bitlocker";
		if (ok && !memcmp(b + 3, "NTFS    ", 8)) return "windows";
		if (ok && (!memcmp(b + 82, "FAT32   ", 8) || !memcmp(b + 54, "FAT", 3))) return "fat";
		return "data";
	}
	if (is(t, "0FC63DAF-8483-4772-8E79-3D69D8477DE4")) {   /* Linux file system: ext4's label at 0x478, in its superblock */
		if (ok && b[1024 + 56] == 0x53 && b[1024 + 57] == 0xEF && !memcmp(b + 1024 + 120, "RUDOLFDATA", 10) && !b[1024 + 130]) return "rudolfdata";
		return "linux";
	}
	/* Linux's other kinds: root (x86-64, ARM64), /home, /srv, LVM, LUKS, RAID, the extended boot loader partition */
	static const char *lx[] = { "4F68BCE3-E8CD-4DB1-96E7-FBCAF984B709", "B921B045-1DF0-41C3-AF44-4C6F280D3FAE", "933AC7E1-2EB4-4F13-B844-0E14E2AEF915",
	                            "3B8F8425-20E0-4F3B-907F-1A25A76F98E8", "E6D6D379-F507-44C2-A23C-238F2A3DF928", "CA7D7CCB-63ED-4C53-861C-1742536059CC",
	                            "A19D880F-05FC-4D3B-A006-743F0F84911E", "BC13C2FF-59E6-4262-A352-B275FD6F7172" };
	for (size_t i = 0; i < sizeof lx / sizeof lx[0]; i++) if (is(t, lx[i])) return "linux";
	return "other";
}
static void name_txt(const unsigned char *u, int units, char *o, int spaces)   /* UTF-16LE units */
{
	int k = 0;
	for (int i = 0; i < units; i++) { unsigned c = le16(u + 2 * i); if (!c) break; o[k++] = c >= 32 && c < 127 ? (char)c : '?'; }
	o[k] = 0; if (!k) strcpy(o, "-");
	if (spaces) for (int i = 0; i < k; i++) if (o[i] == ' ') o[i] = '_';
}

struct pt { uint64_t a, b, attr; uint32_t n; char kind[16], tg[40], ug[40], name[40]; };
static struct pt parts[1024]; static int nparts; static uint64_t g_fu, g_lu; static uint32_t g_hc, g_pc;
static int cmp(const void *x, const void *y) { const struct pt *p = x, *q = y; return p->a < q->a ? -1 : p->a > q->a; }

/* one GPT header at LBA: read, its CRC checked. 0: good */
static int header(uint64_t lba, unsigned char *h)
{
	if (lba >= nsec || rd(lba * ss, h, ss) || memcmp(h, "EFI PART", 8)) return -1;
	uint32_t hs = le32(h + 12), hc = le32(h + 16);
	if (hs < 92 || hs > ss) return -2;
	unsigned char hb[4096]; memcpy(hb, h, hs); memset(hb + 16, 0, 4);
	return crc32(hb, hs) == hc ? 0 : -3;
}

/* the table, checked whole (both copies). 0: good, and parts[] holds every partition; 1: not a GPT drive (said); -1: bad (said) */
static int gpt_read(int print)
{
	unsigned char mbr[512], h[4096], b[4096];
	if (nsec < 64 || rd(0, mbr, 512)) { printf("disk %llu %u none\n", (unsigned long long)nsec, ss); bad("the drive is too small or cannot be read"); return -1; }
	int sig = mbr[510] == 0x55 && mbr[511] == 0xAA, pmbr = 0, other = 0;
	for (int i = 0; i < 4; i++) { unsigned t = mbr[446 + 16 * i + 4]; if (t == 0xEE) pmbr = 1; else if (t) other = 1; }
	pmbr &= sig; other &= sig;
	int r = header(1, h);
	if (r == -1) {
		printf("disk %llu %u %s\n", (unsigned long long)nsec, ss, other ? "mbr" : "none");
		if (pmbr) { bad("the drive says it has a GPT, but its header is not there"); return -1; }
		return 1;
	}
	printf("disk %llu %u gpt\n", (unsigned long long)nsec, ss);
	if (r == -2) { bad("the GPT header's size is wrong"); return -1; }
	if (r == -3) { bad("the GPT header's checksum does not match"); return -1; }
	uint64_t my = le64(h + 24), alt = le64(h + 32), fu = le64(h + 40), lu = le64(h + 48), pe = le64(h + 72);
	uint32_t np = le32(h + 80), es = le32(h + 84), pc = le32(h + 88);
	if (my != 1 || es < 128 || es > 1024 || es % 8 || np == 0 || np > 1024 || fu > lu || pe < 2) { bad("the GPT header's numbers are not possible"); return -1; }
	size_t tn = (size_t)np * es; uint64_t tsec = (tn + ss - 1) / ss;
	if (pe + tsec > fu) { bad("the partition entries lie inside the drive's usable space"); return -1; }
	if (alt != nsec - 1) { bad("the backup GPT is not at the drive's end (a drive copied onto a larger one?); the other system's own tools can repair it"); return -1; }
	unsigned char *t = malloc(tn), *t2 = malloc(tn);
	if (!t || !t2 || rd(pe * ss, t, tn)) { bad("the partition entries cannot be read"); return -1; }
	if (crc32(t, tn) != pc) { bad("the partition entries' checksum does not match"); return -1; }
	/* the backup: its header at the last sector, pointing back, the same table; its own copy of the entries before it */
	if (header(alt, b)) { bad("the backup GPT header is missing or damaged"); return -1; }
	uint64_t pe2 = le64(b + 72);
	if (le64(b + 24) != alt || le64(b + 32) != 1 || le64(b + 40) != fu || le64(b + 48) != lu || memcmp(b + 56, h + 56, 16) ||
	    le32(b + 80) != np || le32(b + 84) != es || le32(b + 88) != pc) { bad("the backup GPT does not match the primary one"); return -1; }
	if (pe2 <= lu || pe2 + tsec > alt) { bad("the backup partition entries lie inside the drive's usable space"); return -1; }
	if (rd(pe2 * ss, t2, tn) || crc32(t2, tn) != pc) { bad("the backup partition entries' checksum does not match"); return -1; }
	nparts = 0; g_fu = fu; g_lu = lu; g_hc = le32(h + 16); g_pc = pc;
	char lines[1024][128]; int nl = 0;
	for (uint32_t i = 0; i < np; i++) {
		const unsigned char *e = t + (size_t)i * es; static const unsigned char z[16];
		if (!memcmp(e, z, 16)) continue;
		uint64_t a = le64(e + 32), z2 = le64(e + 40);
		if (a < fu || z2 > lu || a > z2) { char w[96]; snprintf(w, sizeof w, "partition %u lies outside the drive's usable space", i + 1); bad(w); return -1; }
		char g[40], n[40]; guid_txt(e, g); name_txt(e + 56, 36, n, 1);
		struct pt *p = &parts[nparts++]; p->a = a; p->b = z2; p->n = i + 1; snprintf(p->kind, sizeof p->kind, "%s", kind(g, a));
		snprintf(p->tg, sizeof p->tg, "%s", g); guid_txt(e + 16, p->ug); p->attr = le64(e + 48); snprintf(p->name, sizeof p->name, "%s", n);
		snprintf(lines[nl++], sizeof lines[0], "part %u %llu %llu %s %s", i + 1, (unsigned long long)a, (unsigned long long)z2, p->kind, n);
	}
	free(t); free(t2);
	struct pt s[1024]; memcpy(s, parts, sizeof(struct pt) * nparts); qsort(s, nparts, sizeof s[0], cmp);
	for (int i = 1; i < nparts; i++) if (s[i].a <= s[i - 1].b) { bad("two partitions overlap"); return -1; }
	if (print) { for (int i = 0; i < nl; i++) puts(lines[i]); if (other) puts("note hybrid-mbr"); }
	return 0;
}

static int cmd_list(uint64_t min_mib)
{
	int r = gpt_read(1); if (r) return r < 0;
	printf("table %08x %08x\n", g_hc, g_pc);   /* the primary header's and the entries' CRC32: what rudolf-gptadd --expect checks */
	struct pt s[1024]; memcpy(s, parts, sizeof(struct pt) * nparts); qsort(s, nparts, sizeof s[0], cmp);
	/* the unallocated areas, each from its first whole MiB to the last whole MiB before the next partition */
	uint64_t al = 1048576 / ss, at = g_fu;
	for (int i = 0; i <= nparts; i++) {
		uint64_t end = i < nparts ? s[i].a - 1 : g_lu;
		uint64_t a = (at + al - 1) / al * al;
		if (end >= a && (end - a + 1) / al >= min_mib && (end - a + 1) / al > 0) {
			uint64_t len = (end - a + 1) / al * al;
			printf("free %llu %llu %llu\n", (unsigned long long)a, (unsigned long long)(a + len - 1), (unsigned long long)(len / al));
		}
		if (i < nparts) at = s[i].b + 1;
	}
	return 0;
}

/* ---------- FAT, read only: the boot sector checked, the free clusters counted, folders walked (cycles and sizes bounded) */
static uint64_t fbase, flen;   /* the file system's first byte and its length */
static uint32_t bps, spc, nclus, ftype, rootclus, rootents; static uint64_t fatoff, rootoff, dataoff;
static unsigned char *fat; static size_t fatbytes;

static int fat_open(void)
{
	unsigned char bs[512];
	if (flen < 512 * 16 || rd(fbase, bs, 512) || bs[510] != 0x55 || bs[511] != 0xAA) return bad("the EFI system partition holds no FAT file system");
	bps = le16(bs + 11); spc = bs[13];
	uint32_t rsvd = le16(bs + 14), nf = bs[16], tot = le16(bs + 19) ? le16(bs + 19) : le32(bs + 32), fsz = le16(bs + 22) ? le16(bs + 22) : le32(bs + 36);
	rootents = le16(bs + 17);
	if ((bps != 512 && bps != 1024 && bps != 2048 && bps != 4096) || !spc || (spc & (spc - 1)) || spc > 128 || !rsvd || !nf || nf > 4 || !fsz || !tot)
		return bad("the FAT file system's numbers are not possible");
	if ((uint64_t)tot * bps > flen) return bad("the FAT file system is larger than its partition");
	uint32_t rds = (rootents * 32 + bps - 1) / bps; uint64_t meta = (uint64_t)rsvd + (uint64_t)nf * fsz + rds;
	if (meta >= tot) return bad("the FAT file system's numbers are not possible");
	nclus = (uint32_t)((tot - meta) / spc);
	ftype = nclus < 4085 ? 12 : nclus < 65525 ? 16 : 32;
	if (ftype == 32 && rootents) return bad("the FAT file system's numbers are not possible");
	fatbytes = (size_t)fsz * bps;
	if ((uint64_t)(nclus + 2) * (ftype == 12 ? 3 : ftype == 16 ? 4 : 8) / 2 > fatbytes || fatbytes > 64u << 20) return bad("the FAT is too small for its clusters, or too large");
	fatoff = fbase + (uint64_t)rsvd * bps; rootoff = fatoff + (uint64_t)nf * fsz * bps; dataoff = rootoff + (uint64_t)rds * bps;
	rootclus = ftype == 32 ? le32(bs + 44) : 0;
	if (ftype == 32 && (rootclus < 2 || rootclus >= nclus + 2)) return bad("the FAT file system's root folder is not possible");
	if (!(fat = malloc(fatbytes)) || rd(fatoff, fat, fatbytes)) return bad("the FAT cannot be read");
	return 0;
}
static uint32_t fat_next(uint32_t c)
{
	if (ftype == 12) { uint32_t v = le16(fat + c + c / 2); return c & 1 ? v >> 4 : v & 0xFFF; }
	if (ftype == 16) return le16(fat + 2 * (size_t)c);
	return le32(fat + 4 * (size_t)c) & 0x0FFFFFFF;
}
static int fat_free(void)
{
	uint32_t f = 0; for (uint32_t c = 2; c < nclus + 2; c++) if (!fat_next(c)) f++;
	printf("fat FAT%u %u %u %u\n", ftype, bps * spc, nclus, f); return 0;
}
/* a folder's entries, read whole into a buffer: the FAT12/16 root (fixed), or a chain of clusters (at most every cluster once) */
static unsigned char *dir_read(uint32_t clus, size_t *len)
{
	size_t cb = (size_t)bps * spc, n = 0; unsigned char *d;
	if (!clus) { n = (size_t)rootents * 32; d = malloc(n ? n : 1); if (!d || (n && rd(rootoff, d, n))) { free(d); return NULL; } *len = n; return d; }
	/* the chain's length first (a loop in it, or a folder over 8 MB, refused), then one buffer for it */
	uint32_t steps = 0, c = clus;
	while (c >= 2 && c < nclus + 2) { if (++steps > nclus || (size_t)steps * cb > (8u << 20)) return NULL; c = fat_next(c); }
	if (!(d = malloc(steps ? (size_t)steps * cb : 1))) return NULL;
	for (c = clus; n < (size_t)steps * cb; c = fat_next(c), n += cb)
		if (rd(dataoff + (uint64_t)(c - 2) * cb, d + n, cb)) { free(d); return NULL; }
	*len = n; return d;
}
struct ent { char name[256]; int dir; uint32_t clus, size; };
/* each entry of a folder, its long name when the long name's checksum matches its short one */
static int dir_each(uint32_t clus, int (*fn)(const struct ent *, void *), void *arg)
{
	size_t n; unsigned char *d = dir_read(clus, &n); if (!d) return bad("a folder of the FAT file system cannot be read");
	unsigned char lfn[20 * 26]; int have = 0; unsigned char lsum = 0;
	for (size_t o = 0; o + 32 <= n; o += 32) {
		unsigned char *e = d + o;
		if (!e[0]) break;
		if (e[0] == 0xE5) { have = 0; continue; }
		if (e[11] == 0x0F) {   /* a piece of a long name: 13 UTF-16 units */
			int ord = e[0] & 0x1F; if (!ord || ord > 20) { have = 0; continue; }
			if (e[0] & 0x40) { memset(lfn, 0, sizeof lfn); have = 1; lsum = e[13]; }
			if (!have || e[13] != lsum) { have = 0; continue; }
			unsigned char *p = lfn + (ord - 1) * 26; memcpy(p, e + 1, 10); memcpy(p + 10, e + 14, 12); memcpy(p + 22, e + 28, 4);
			continue;
		}
		if (e[11] & 0x08) { have = 0; continue; }   /* the volume's label */
		struct ent x; unsigned char sum = 0;
		for (int i = 0; i < 11; i++) sum = (unsigned char)(((sum & 1) << 7) + (sum >> 1) + e[i]);
		if (have && sum == lsum) name_txt(lfn, 255, x.name, 0);   /* (a long name is at most 255 units) */
		else {
			int k = 0;
			for (int i = 0; i < 8 && e[i] != ' '; i++) { int c = i == 0 && e[0] == 0x05 ? 0xE5 : e[i]; x.name[k++] = c >= 32 && c < 127 ? (char)((e[12] & 0x08) && c >= 'A' && c <= 'Z' ? c + 32 : c) : '?'; }
			if (e[8] != ' ') { x.name[k++] = '.'; for (int i = 8; i < 11 && e[i] != ' '; i++) { int c = e[i]; x.name[k++] = c >= 32 && c < 127 ? (char)((e[12] & 0x10) && c >= 'A' && c <= 'Z' ? c + 32 : c) : '?'; } }
			x.name[k] = 0;
		}
		have = 0;
		x.dir = !!(e[11] & 0x10); x.clus = le16(e + 26) | (ftype == 32 ? le16(e + 20) << 16 : 0); x.size = le32(e + 28);
		if (!strcmp(x.name, ".") || !strcmp(x.name, "..")) continue;
		int r = fn(&x, arg); if (r) { free(d); return r; }
	}
	free(d); return 0;
}
static int find_efi(const struct ent *x, void *arg) { if (x->dir && !strcasecmp(x->name, "EFI")) { *(uint32_t *)arg = x->clus ? x->clus : 0xFFFFFFFF; return 2; } return 0; }
static int print_efi(const struct ent *x, void *arg) { (void)arg; if (x->dir) printf("efi %s\n", x->name); return 0; }
struct walk { char path[9 * 257]; int depth; long count; };
static int print_files(const struct ent *x, void *arg)
{
	struct walk *w = arg, sub; if (++w->count > 10000) return bad("the FAT file system has too many files");
	if ((size_t)snprintf(sub.path, sizeof sub.path, "%.*s%s%s", (int)(sizeof sub.path - 258), w->path, *w->path ? "/" : "", x->name) >= sizeof sub.path) return 0;
	if (!x->dir) { printf("file %u %s\n", x->size, sub.path); return 0; }
	if (w->depth >= 8 || !x->clus) return 0;
	sub.depth = w->depth + 1; sub.count = w->count;
	int r = dir_each(x->clus, print_files, &sub); w->count = sub.count; return r;
}

static int cmd_esp(uint32_t n)
{
	int r = gpt_read(0); if (r > 0) return bad("the drive has no GPT"); if (r) return 1;
	struct pt *p = NULL; for (int i = 0; i < nparts; i++) if (parts[i].n == n) p = &parts[i];
	if (!p) return bad("there is no such partition");
	if (strcmp(p->kind, "esp")) return bad("that partition is not an EFI system partition");
	fbase = p->a * ss; flen = (p->b - p->a + 1) * ss;
	if (fat_open() || fat_free()) return 1;
	uint32_t efi = 0; r = dir_each(ftype == 32 ? rootclus : 0, find_efi, &efi); if (r == 1) return 1;
	if (efi && efi != 0xFFFFFFFF) return dir_each(efi, print_efi, NULL) ? 1 : 0;
	return 0;
}
static int cmd_fat(void)
{
	fbase = 0; flen = nsec * ss;
	if (fat_open() || fat_free()) return 1;
	struct walk w = { "", 0, 0 };
	return dir_each(ftype == 32 ? rootclus : 0, print_files, &w) ? 1 : 0;
}

/* (1.6.4 Part 20, track DO) one partition, as devplug decides whether a partition of Rudolf OS's own disk may be opened: its kind
   and name as list says them, its type and unique GUIDs, its attribute bits (bit 0: the platform needs it, as an OEM's recovery) */
static int cmd_part(uint32_t n)
{
	int r = gpt_read(0); if (r > 0) return bad("the drive has no GPT"); if (r) return 1;
	for (int i = 0; i < nparts; i++) if (parts[i].n == n) {
		struct pt *p = &parts[i];
		printf("part %u %llu %llu %s %s %s %s %016llx\n", p->n, (unsigned long long)p->a, (unsigned long long)p->b, p->kind, p->name, p->tg, p->ug, (unsigned long long)p->attr);
		return 0;
	}
	return bad("there is no such partition");
}

/* (1.6.5) a folder read to its end, for its errors alone. What cannot even be opened is said for FOLDER itself; below it find says it */
static int dir_whole(int at, const char *name, const char *path, int below, int depth)
{
	int f = openat(at, name, O_RDONLY | O_DIRECTORY | O_CLOEXEC | (depth ? O_NOFOLLOW : 0)), bad1 = 0; DIR *d = f < 0 ? NULL : fdopendir(f);
	if (!d) { int e = errno; if (f >= 0) close(f); if (depth && f < 0) return 0; printf("%s (%s)\n", path, strerror(e)); return 1; }
	for (;;) {
		errno = 0; struct dirent *e = readdir(d);
		if (!e) { if (errno) { bad1 = 1; for (const char *c = path; *c; c++) putchar(*c == '\n' || *c == '\t' ? '?' : *c); printf(" (%s)\n", strerror(errno)); } break; }
		if (!below || !strcmp(e->d_name, ".") || !strcmp(e->d_name, "..") || (e->d_type != DT_DIR && e->d_type != DT_UNKNOWN)) continue;
		if (depth >= 200) { bad1 = 1; printf("%s (too many folders in each other)\n", path); break; }   /* (each one open keeps a descriptor) */
		char *p; if (asprintf(&p, "%s/%s", path, e->d_name) < 0) { bad1 = 1; break; }
		bad1 |= dir_whole(dirfd(d), e->d_name, p, below, depth + 1); free(p);
	}
	closedir(d); return bad1;
}

int main(int argc, char **argv)
{
	if (argc == 3 && (!strcmp(argv[1], "dir") || !strcmp(argv[1], "dirs"))) { int b = dir_whole(AT_FDCWD, argv[2], argv[2], argv[1][3] == 's', 0); return fflush(stdout) || ferror(stdout) ? 3 : b; }
	if (argc >= 3 && !strcmp(argv[1], "list")) { if (open_disk(argv[2])) return 1; return cmd_list(argc > 3 ? strtoull(argv[3], NULL, 10) : 16384); }
	if (argc == 4 && !strcmp(argv[1], "esp")) { char *e; unsigned long n = strtoul(argv[3], &e, 10); if (*e || !n || n > 1024) return 2; if (open_disk(argv[2])) return 1; return cmd_esp((uint32_t)n); }
	if (argc == 3 && !strcmp(argv[1], "fat")) { if (open_disk(argv[2])) return 1; return cmd_fat(); }
	if (argc == 4 && !strcmp(argv[1], "part")) { char *e; unsigned long n = strtoul(argv[3], &e, 10); if (*e || !n || n > 1024) return 2; if (open_disk(argv[2])) return 1; return cmd_part((uint32_t)n); }
	fprintf(stderr, "usage: rudolf-gpt list DISK [MIN_MIB] | esp DISK N | fat FILE | part DISK N | dir FOLDER | dirs FOLDER\n"); return 2;
}
