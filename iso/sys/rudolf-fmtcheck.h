/*
 * rudolf-fmtcheck.h - 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick): which drives may be formatted, and the name
 * a file system may be given. The same code in rudolfd (rudolfd-format.inc: drives/format, drives/format-info) and in the
 * drives helper (rudolf-drives.c: format, format-info), so the rule cannot drift between the two that check it.
 *
 * A drive may be formatted only when it is a whole disk that is removable (a USB drive, an SD or other memory card: the
 * kernel's removable flag, or a device under a USB or SD bus, as devplug's own test) and none of these:
 *   - the drive Rudolf OS runs from (/etc/rudolf/media's disk);
 *   - the drive holding this computer's RUDOLFDATA (/etc/rudolf/persist's disk: its files, its systems, the official
 *     recovery system);
 *   - a drive with a partition in use by the system: mounted anywhere but under /media (where devplug mounts sticks, and
 *     which the helper unmounts first) or Settings' own read-only look at a stick (RUN/stkinfo-DISK), used as swap, or
 *     held by another device (an opened encrypted partition, a RAID or LVM member: its holders);
 *   - (the drives helper only, which can read the drive: rudolf-drives.c fmt_esp) the EFI system partition this computer
 *     started from (the firmware's BootCurrent entry).
 * Every path is the caller's (struct fmt_where), so the host tests can give a stand-in /sys, /etc/rudolf and mounts.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_FMTCHECK_H
#define RUDOLF_FMTCHECK_H
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <dirent.h>
#include <unistd.h>
#include <limits.h>
#include <sys/stat.h>

struct fmt_where { const char *sys, *etc, *mounts, *swaps, *run; };

/* the first line of a file, without its newline ("" when it cannot be read) */
static __attribute__((unused)) void fmt_line(const char *p, char *o, size_t n)
{
	o[0] = 0; FILE *f = fopen(p, "r"); if (!f) return;
	if (!fgets(o, (int)n, f)) o[0] = 0;
	fclose(f); o[strcspn(o, "\r\n")] = 0;
}
/* the disk a partition's kernel name is on ("/dev/" in front taken off): sdb3 -> sdb, nvme0n1p2 -> nvme0n1, mmcblk0p1 ->
   mmcblk0, loop3p1 -> loop3; a disk's own name is returned as it is (as devplug's disk_of) */
static __attribute__((unused)) void fmt_disk_of(const char *dev, char *o, size_t n)
{
	if (!strncmp(dev, "/dev/", 5)) dev += 5;
	snprintf(o, n, "%s", dev);
	size_t L = strlen(o);
	if (!strncmp(o, "nvme", 4) || !strncmp(o, "mmcblk", 6) || !strncmp(o, "loop", 4) || !strncmp(o, "nbd", 3)) {
		char *p = strrchr(o, 'p');
		if (p && p > o && isdigit((unsigned char)p[-1]) && p[1] && strspn(p + 1, "0123456789") == strlen(p + 1)) *p = 0;
		return;
	}
	while (L && isdigit((unsigned char)o[L - 1])) o[--L] = 0;
}
/* is DEV (a kernel name or /dev/NAME) DISK itself or one of its partitions */
static __attribute__((unused)) int fmt_on_disk(const char *dev, const char *disk)
{
	if (!strncmp(dev, "/dev/", 5)) dev += 5;
	char d[64]; fmt_disk_of(dev, d, sizeof d);
	return !strcmp(d, disk);
}
/* removable: the kernel's flag, or a device under a USB bus, or an SD card's (not a laptop's own eMMC: devplug's removable) */
static __attribute__((unused)) int fmt_removable(const struct fmt_where *w, const char *disk)
{
	char p[PATH_MAX], v[64], rp[PATH_MAX];
	snprintf(p, sizeof p, "%s/block/%s/removable", w->sys, disk); fmt_line(p, v, sizeof v);
	if (!strcmp(v, "1")) return 1;
	snprintf(p, sizeof p, "%s/block/%s/device", w->sys, disk);
	if (realpath(p, rp)) {
		if (strstr(rp, "/usb")) return 1;
		if (strstr(rp, "/mmc")) { snprintf(p, sizeof p, "%s/block/%s/device/type", w->sys, disk); fmt_line(p, v, sizeof v); if (!strcmp(v, "SD")) return 1; }
	}
	return 0;
}
/* a mount point in /proc/mounts' spelling ("\040" for a space) that is devplug's (/media/NAME) or Settings' look at a stick */
static __attribute__((unused)) int fmt_mount_ours(const struct fmt_where *w, const char *mp, const char *disk)
{
	if (!strncmp(mp, "/media/", 7) && mp[7] && !strchr(mp + 7, '/')) return 1;
	char si[PATH_MAX]; int k = snprintf(si, sizeof si, "%s/stkinfo-%s/", w->run, disk);
	return k > 0 && !strncmp(mp, si, (size_t)k);
}
/* 0: DISK may be formatted; else 1 and why (a sentence for the page, which says it as it is) */
static __attribute__((unused)) int fmt_refused(const struct fmt_where *w, const char *disk, char *why, size_t wn)
{
	char p[PATH_MAX], v[PATH_MAX], d[64];
	struct stat st; snprintf(p, sizeof p, "%s/block/%s", w->sys, disk);
	if (lstat(p, &st)) { snprintf(why, wn, "%s is not a drive (a partition, or one that is not plugged in)", disk); return 1; }
	snprintf(p, sizeof p, "%s/media", w->etc); fmt_line(p, v, sizeof v);
	if (*v) { fmt_disk_of(v, d, sizeof d); if (!strcmp(d, disk)) { snprintf(why, wn, "%s is the drive Rudolf OS is running from", disk); return 1; } }
	snprintf(p, sizeof p, "%s/persist", w->etc); fmt_line(p, v, sizeof v);
	if (*v) { fmt_disk_of(v, d, sizeof d); if (!strcmp(d, disk)) { snprintf(why, wn, "%s holds this computer's RUDOLFDATA (its files, its systems and Recovery)", disk); return 1; } }
	/* (1.6.4 Part 4: an encrypted RUDOLFDATA's own partition; /etc/rudolf/persist is then its mapping) */
	snprintf(p, sizeof p, "%s/persist-raw", w->etc); fmt_line(p, v, sizeof v);
	if (*v) { fmt_disk_of(v, d, sizeof d); if (!strcmp(d, disk)) { snprintf(why, wn, "%s holds this computer's RUDOLFDATA (its files, its systems and Recovery)", disk); return 1; } }
	if (!fmt_removable(w, disk)) { snprintf(why, wn, "%s is an internal drive: only USB drives and memory cards can be formatted here", disk); return 1; }
	FILE *f = fopen(w->mounts, "r"); char l[1024];
	while (f && fgets(l, sizeof l, f)) {
		char dv[512], mp[512]; if (sscanf(l, "%511s %511s", dv, mp) != 2 || strncmp(dv, "/dev/", 5)) continue;
		if (fmt_on_disk(dv, disk) && !fmt_mount_ours(w, mp, disk)) { fclose(f); snprintf(why, wn, "%s is in use by the system (%.60s is mounted at %.120s)", disk, dv + 5, mp); return 1; }
	}
	if (f) fclose(f);
	f = fopen(w->swaps, "r");
	while (f && fgets(l, sizeof l, f)) { char dv[512]; if (sscanf(l, "%511s", dv) == 1 && !strncmp(dv, "/dev/", 5) && fmt_on_disk(dv, disk)) { fclose(f); snprintf(why, wn, "%s is in use by the system (swap)", disk); return 1; } }
	if (f) fclose(f);
	/* holders: the disk's own, then each partition's (SYS/block/DISK/PART/holders) */
	snprintf(p, sizeof p, "%s/block/%s", w->sys, disk);
	DIR *dd = opendir(p); struct dirent *de; int held = 0;
	while (dd && !held && (de = readdir(dd))) {
		if (strcmp(de->d_name, "holders") && strncmp(de->d_name, disk, strlen(disk))) continue;
		char h[PATH_MAX + 300]; if (!strcmp(de->d_name, "holders")) snprintf(h, sizeof h, "%s/holders", p); else snprintf(h, sizeof h, "%s/%s/holders", p, de->d_name);
		DIR *hd = opendir(h); struct dirent *he; while (hd && (he = readdir(hd))) if (he->d_name[0] != '.') held = 1;
		if (hd) closedir(hd);
	}
	if (dd) closedir(dd);
	if (held) { snprintf(why, wn, "%s is in use by the system (opened as an encrypted or combined drive)", disk); return 1; }
	return 0;
}
/* the file systems Format makes */
static __attribute__((unused)) int fmt_fs_ok(const char *fs)
{
	return fs && (!strcmp(fs, "fat32") || !strcmp(fs, "exfat") || !strcmp(fs, "ntfs") || !strcmp(fs, "ext4"));
}
static __attribute__((unused)) size_t fmt_label_max(const char *fs) { return !strcmp(fs, "ntfs") ? 32 : !strcmp(fs, "ext4") ? 16 : 11; }
/* the name: 1 to the most the file system allows (FAT32 and exFAT 11, ext4 16, NTFS 32), letters, digits, spaces and
   - _ ! # $ % & ' ( ) @ ^ { } ~ (and . for NTFS and ext4), no space at either end, not starting with -; FAT32's in capitals,
   as Windows writes it. 1 with the name in out; 0 with why. ASCII only for now (the page says so). */
static __attribute__((unused)) int fmt_label(const char *fs, const char *in, char *out, size_t on, char *why, size_t wn)
{
	if (!fmt_fs_ok(fs)) { snprintf(why, wn, "the kind is fat32, exfat, ntfs or ext4"); return 0; }
	size_t n = in ? strlen(in) : 0, max = fmt_label_max(fs);
	if (!n) { snprintf(why, wn, "the name is empty"); return 0; }
	if (n > max || n >= on) { snprintf(why, wn, "the name is longer than %zu characters, the most %s allows", max, !strcmp(fs, "fat32") ? "FAT32" : !strcmp(fs, "exfat") ? "exFAT" : !strcmp(fs, "ntfs") ? "NTFS" : "ext4"); return 0; }
	if (in[0] == ' ' || in[n - 1] == ' ') { snprintf(why, wn, "the name begins or ends with a space"); return 0; }
	if (in[0] == '-') { snprintf(why, wn, "the name begins with -"); return 0; }
	int dot = !strcmp(fs, "ntfs") || !strcmp(fs, "ext4");
	for (size_t i = 0; i < n; i++) {
		unsigned char c = (unsigned char)in[i];
		if (!((c < 128 && isalnum(c)) || c == ' ' || strchr("-_!#$%&'()@^{}~", c) || (dot && c == '.')) || !c) {
			if (c >= 128) snprintf(why, wn, "the name has a letter outside A to Z (for now only A-Z, 0-9 and a few signs)");
			else snprintf(why, wn, "the name has a character %s does not allow: %c", !strcmp(fs, "fat32") ? "FAT32" : !strcmp(fs, "exfat") ? "exFAT" : !strcmp(fs, "ntfs") ? "NTFS" : "ext4", isprint(c) ? c : '?');
			return 0;
		}
		out[i] = !strcmp(fs, "fat32") ? (char)toupper(c) : (char)c;
	}
	out[n] = 0; return 1;
}
#endif
