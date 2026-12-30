/*
 * drives - the root helper for drives (Rudolf OS 1.6.1, docs/plan-1.6.1.md Part 11): /usr/lib/rudolf/root/drives,
 * run by rudolf-rootd for rudolfd (or by rudolfd itself while it is root and was not started by rudolf-rootd).
 *
 *   drives mount DEV               a USB drive's or SD card's partition under /media/DEV (devplug mount)
 *   drives umount DEV              unmounts /media/DEV, as rudolfd did before ("sync; umount; rmdir; rm -f")
 *   drives eject DEV               every partition of the drive unmounted, the drive let go (devplug eject)
 *   drives mount-internal DEV      1.6.4 (Part 20): an internal partition mounted for the account signed in (its user found here),
 *                                  after rudolfd checked the administrator's answer (devplug mount-internal)
 *   drives own-parts               1.6.4 (Part 20, track DO): Rudolf OS's own disk and the partitions of it mount-internal would
 *                                  open, Windows' beside it (devplug own-parts), for GET disks
 *   drives drive-owner             1.6.4 (Part 20): the drives mounted again for whoever is signed in now (devplug owner)
 *   drives phone-open BBB-DDD | phone-close BBB-DDD | phone-owner   1.6.4 (Part 20, item 6): a phone's or camera's files (MTP, PTP)
 *                                  at /media/phone-NAME for the account signed in, and closed again (rudolf-drives-phone.inc)
 *   drives cloud-open ID NAME | cloud-close ID | cloud-owner   1.6.4 (Part 20, item 8): a cloud (WebDAV, Nextcloud) at /media/cloud-NAME
 *                                  for the account signed in (the address, name and password on standard input), closed again
 *                                  (rudolf-drives-cloud.inc)
 *   drives bt-files [on|off] | bt-devices | bt-send MAC | bt-answer ID yes|no | bt-cancel ID   1.6.4 (Part 20, item 7): files by Bluetooth for
 *                                  the account signed in, taken from a paired device after its yes, or sent to one (rudolf-drives-obex.inc)
 *   drives info DISK               what Rudolf OS a stick has (mkstick.sh --info)
 *   drives install DISK [IMAGE] [--sha=HEX]           install.sh: Rudolf OS onto DISK (erased)
 *   drives install-encrypt DISK [IMAGE] [--sha=HEX]   (1.6.4 Part 4) the same, with RUDOLFDATA encrypted (install.sh --encrypt): the
 *                                     passphrase on standard input, its first line, never an argument; handed on to the script
 *   drives crypt-recovery-show        (1.6.4 Part 4) the new drive's recovery key, which the install just made (memory only), shown
 *   drives crypt-test-recovery [PART] the recovery key on standard input tried: PART, the partition the installer just encrypted
 *                                     (the installer's last page); none, the running system's own RUDOLFDATA (Settings)
 *   drives crypt-passphrase           the running system's RUDOLFDATA's passphrase changed (the current passphrase or the
 *                                     recovery key, a newline, the new one, on standard input)
 *   drives crypt-tpm-pin | crypt-tpm-off | crypt-tpm-status   (1.6.4 Part 4, item 5) the TPM with a PIN for the running
 *                                     system's RUDOLFDATA: set (the current key, a newline, the PIN on standard input), taken out
 *                                     (the current key), its state (JSON)
 *                                     (these: drives-home's own modes, rudolfd-crypt.inc, which checks everything again)
 *   drives bootfiles-write DISK [IMAGE] [--sha=HEX]   bootfiles.sh write: only the boot files in front of RUDOLFDATA
 *   drives bootfiles-stage IMAGE [--sha=HEX]          bootfiles.sh stage: new boot files for this drive, next start
 *   drives mkstick DISK [IMAGE] [0|1] [--sha=HEX]     mkstick.sh: a Rudolf OS USB stick (erased)
 *   drives keepfiles                                  keepfiles.sh make: RUDOLFDATA on the drive Rudolf OS runs from
 *   drives home-unlock ACCT 0|1 UID   an account's encrypted folder opened at sign-in (its key on standard input,
 *                                     never an argument), with 1 its session too: the binds for Linux apps, the
 *                                     downloads' store, the account's Linux user's session (1.6.1 drives part 2)
 *   drives home-lock ACCT             signed out: the session ended, the key taken out (the folder and its Oracle
 *                                     folder unreadable again)
 *   drives home-bind ACCT UID         rudolfd started again while ACCT is signed in: its binds and session again
 *   drives home-usage ACCT            (1.6.4 Part 8, item 2) the space ACCT's three folders take (its files, websites and
 *                                     fingerprints, in bytes of blocks) and its home folder's key identifier: "BYTES HEX"; no
 *                                     name, no contents, no key: what a new file key needs free, and which key it replaces
 *   drives home-games ACCT            1.6.4 (Part 20, item 1): the signed-in account's own game library bound again
 *   drives home-store                 rudolfd's start with nobody signed in: the downloads' store bound
 *   drives ext-window ACCT 0|1 URL    1.6.3 (docs/plan-1.6.3.md Part 7 step 3): the signed-in account's Chromium window, where
 *                                     extensions run, with a policy of its own mounted for it alone (drives-home:
 *                                     rudolfd-extwin.inc, which checks again that ACCT is the account signed in); 1: incognito
 *   drives web-mount ACCT             1.6.3 (docs/plan-1.6.3.md Part 5): the signed-in account's encrypted Oracle folder mounted
 *                                     over its own websites' folder in the desktop's browser (drives-home: rudolfd-webmount.inc,
 *                                     which checks again that ACCT is the account signed in and keeps its websites encrypted);
 *                                     the mount is taken away by home-lock
 *   drives vault-unlock               1.5.0's encrypted folder (/persist/vault) opened: its key on standard input
 *   drives vault-feature              whether the drive that keeps the files has ext4's encrypt feature
 *   drives vault-prepare              that feature added (Settings' encryption set up: tune2fs -O encrypt)
 *   drives vault-move                 vault-move: Debian, Flatpak's apps and Downloads into the encrypted folder
 *   drives bring-scan DISK            1.6.2 (docs/plan-1.6.2.md Part 27, Bring your files; bringfiles.sh): the old system's
 *                                     personal folders on DISK found and sized, its partitions opened read-only
 *   drives bring-unlock PART          a BitLocker partition opened read-only: the key on standard input, never an argument
 *   drives bring-copy                 the chosen folders copied onto a USB drive and checked (RUN/bring-copy.list)
 *   drives bring-cancel | bring-found the copy stopped | the copies on the plugged-in drives
 *   drives bring-decide DISK erase|partial   erase without keeping (or although some files could not be read)
 *   drives bring-close DISK           the old disk's partitions closed again
 *   drives bring-import ACCT DIR PERSON   one person's files from a copy (DIR, on a drive under /media) into the account's
 *                                     folder, run as the account's own Linux user (never root), the account signed in
 *   drives share-mount UID ID IP SERVER SHARE 3|2.1 0|1   1.6.2 (docs/plan-1.6.2.md Part 35): a network share (SMB) opened for
 *                                     the signed-in account's own Linux user UID (1000 with nobody signed in) at
 *                                     /run/rudolf/shares/UID/ID: its files owned by UID, 0600 and 0700, the folder UID's own
 *                                     (0700), without programs, device files or set-user-ID; SMB 3 (encryption asked for,
 *                                     and without it only where the server has none) or 2.1; 1: as a guest. The name,
 *                                     password and domain on standard input (three lines), never an argument; passed to the
 *                                     kernel one option at a time (fsconfig), so nothing in them can be read as an option
 *   drives share-umount UID ID | share-umount-all UID   one share, or every one of UID's, closed
 *   drives grow-plan                  1.6.4 (docs/plan-1.6.4.md Part 9, item 1; grow.sh): Rudolf OS's own partition (RUDOLFDATA,
 *                                     beside another system) and the free space right after it: what can be done
 *   drives format-info DISK           1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick; format.sh --info): what DISK holds
 *                                     (its size, partitions, whether it is a Rudolf OS stick) and whether it may be formatted
 *                                     and why not (rudolf-fmtcheck.h, fmt_esp), one line of JSON
 *   drives bring-look ACCT PART       1.6.5 (docs/plan-1.6.5.md Part 9, item 10): the people and folders on Windows' partition, open
 *   drives bring-take ACCT PART PERSON KEYS   under /media for the account signed in; their folders brought into it. Both as the
 *                                  account's own Linux user, as bring-import
 *   drives disc-open DEV              1.6.4 (docs/plan-1.6.4.md Part 18, item 1): a DVD or CD drive (srN, the kernel's CD/DVD
 *                                     type, its block device) opened read-only, and the descriptor handed back on standard
 *                                     output, which must be a socket (rudolfd's socket pair): the one way an account's request
 *                                     reads a disc, as no account is in the drive's group (rudolfd's discs/toc; the confined
 *                                     reader, Part 18 item 4). Nothing else is opened; the drive is not locked
 *   drives disc-read DEV info|play-dvd T C A [S]|play-cd N|play-menu|confine-test   1.6.4 (Part 18, item 4): the drive opened as by disc-open, and the
 *                                     confined reader (rudolf-discread) started on it as its own user (discread, 953), with
 *                                     the drive its descriptor 3 and this helper's standard output its answer (rudolfd's
 *                                     discs/info and the page's /dsc/ stream); its exit status is the helper's
 *   drives format DISK fat32|exfat|ntfs|ext4 quick|zero LABEL [rescue]   format.sh: DISK erased and made one empty drive
 *                                     (one partition, the file system named LABEL); only a removable drive, never the one
 *                                     Rudolf OS runs from or holding this computer's RUDOLFDATA or the EFI system partition it
 *                                     started from, never in the Guest session; a Rudolf OS stick only with rescue
 *   drives grow-apply GB|max          RUDOLFDATA grown by GB, or into all the free space right after it, while it runs (the
 *                                     table's entry by its recorded GUID, the kernel told, the file system online); 1.6.4 Part 5,
 *                                     item 1: an encrypted one with its passphrase or recovery key on standard input (grow.sh's
 *                                     first read, handed on to the encryption helper's crypt-resize; never an argument)
 *   drives shrink-plan | shrink-ask GB | shrink-cancel   1.6.4 (docs/plan-1.6.4.md Part 5, item 2; shrink.sh): Make Rudolf OS
 *                                     smaller. The plan (what its files use, the smallest and largest size, Recovery mode or
 *                                     not, a request waiting); the request (Recovery mode only: shrink.sh checks the start-up's
 *                                     options itself), carried out at the next start in Recovery mode by the start-up; its cancel
 *   drives beside-install-encrypt DISK [GB]   1.6.4 (Part 5, item 3): Install beside with RUDOLFDATA encrypted (install.sh beside
 *                                     --encrypt), the passphrase on standard input
 * (the home-* actions: ACCT is checked here, then rudolfd's own functions do the work, built as drives-home:
 * rudolf-drives-home.c)
 *
 * Everything is checked again here, whatever rudolfd checked: DEV a block device's kernel name (letters and digits,
 * one that the kernel has: /sys/class/block/DEV), DISK a whole disk (/sys/block/DISK); IMAGE a file in the home folder
 * (/home/rudolf/...), made canonical (a link out of the home folder is refused), a plain file of the desktop's user
 * or of the account signed in (another account's file, a hard link to one, is refused); --sha= 64 hex digits. The
 * scripts are run with their arguments as they are (never a command line for a shell). A refusal, and what erases or
 * rewrites a drive, are said in the health log. ACCT (home-*): an account's id as the desktop makes them (letters,
 * digits and "-", at most 64), not the guest or the shared folder, and not an account the account list
 * (/persist/etc/rudolf/account-users) says was removed; UID 1000 (the desktop's user) or that account's own uid from
 * the list, never another.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include "rudolf-root.h"
#include <ctype.h>
#include <sys/mount.h>
#include <grp.h>
#include <sys/prctl.h>
#include <dirent.h>
#include <arpa/inet.h>
#include <stdint.h>

#define SYSFS  rr_env("RR_TEST_SYS", "/sys")
#define LIB    rr_env("RR_TEST_LIB", "/usr/lib/rudolf")
#define HOME   rr_env("RR_TEST_HOME", "/home/rudolf")
#define MEDIA  rr_env("RR_TEST_MEDIA", "/media")
#define RUNDIR rr_env("RR_TEST_RUN", "/run/rudolf")
#define AUMAP  rr_env("RR_TEST_AUMAP", "/persist/etc/rudolf/account-users")
#define ROOTDIR rr_env("RR_TEST_DIR", RR_DIR)
#define HOMEROOT rr_env("RR_TEST_HOMEROOT", "/persist/accounts")

static int refuse(const char *what, const char *arg)
{
	char a[80]; size_t k = 0; for (const char *c = arg ? arg : ""; *c && k < sizeof a - 1; c++) a[k++] = isprint((unsigned char)*c) ? *c : '?';
	a[k] = 0;
	rr_health("security", "the drives helper refused %s (%s)", what, a);
	fprintf(stderr, "refused: %s\n", what); return 2;
}
/* (a name of the right form that the kernel does not have, or no longer: a drive pulled out a moment ago; not said in
   the health log) */
static int gone(const char *what) { fprintf(stderr, "refused: %s\n", what); return 2; }
static int is_block(const char *dev) { char p[PATH_MAX]; struct stat st; snprintf(p, sizeof p, "%s/class/block/%s", SYSFS, dev); return !lstat(p, &st); }
static int is_disk(const char *dev) { char p[PATH_MAX]; struct stat st; snprintf(p, sizeof p, "%s/block/%s", SYSFS, dev); return !lstat(p, &st); }
/* the uid of the account signed in with its folder on the disk (RUN/home-session's account, its line in the map) */
static unsigned session_uid(void)
{
	char p[PATH_MAX], id[80] = ""; snprintf(p, sizeof p, "%s/home-session", RUNDIR);
	FILE *f = fopen(p, "r"); if (!f) return 0;
	if (!fgets(id, sizeof id, f)) id[0] = 0;
	fclose(f); id[strcspn(id, "\r\n")] = 0;
	if (!*id) return 0;
	f = fopen(AUMAP, "r"); if (!f) return 0;
	char l[200]; unsigned u = 0;
	while (fgets(l, sizeof l, f)) { char a[80]; unsigned v; if (l[0] != '-' && sscanf(l, "%79s %u", a, &v) == 2 && !strcmp(a, id) && v >= 1001 && v <= 59999) u = v; }
	fclose(f); return u;
}
/* the account list's line for ID: its uid (0: none), *retired: it is a removed account's ("-ID UID") */
static unsigned acct_uid(const char *id, int *retired)
{
	FILE *f = fopen(AUMAP, "r"); if (retired) *retired = 0; if (!f) return 0;
	char l[200]; unsigned u = 0;
	while (fgets(l, sizeof l, f)) { char a[80]; unsigned v; int ret = l[0] == '-';
		if (sscanf(l + ret, "%79s %u", a, &v) == 2 && !strcmp(a, id) && v >= 1001 && v <= 59999) { if (ret) { if (retired) *retired = 1; } else u = v; } }
	fclose(f); return u;
}
static int acct_ok(const char *a)
{
	size_t n = a ? strlen(a) : 0; if (!n || n > 64 || !strcmp(a, "guest") || !strcmp(a, "shared")) return 0;
	for (const char *c = a; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') || *c == '-')) return 0;
	return 1;
}
static void phone_close_old(int all);   /* (rudolf-drives-phone.inc) */
static void bt_close_old(int all);      /* (rudolf-drives-obex.inc) */
static void cloud_close_old(int all);   /* (rudolf-drives-cloud.inc) */
/* the home-* actions: checked here, then drives-home (rudolfd's own functions) does them; standard input, output
   and error go on to it (the key, the answer) */
static int home_action(const char *op, char **a, int n)
{
	const char *sub = !strcmp(op, "home-unlock") ? "unlock" : !strcmp(op, "home-lock") ? "lock" : !strcmp(op, "home-bind") ? "bind" : !strcmp(op, "home-usage") ? "usage" : !strcmp(op, "home-games") ? "games" : "store";
	int want = !strcmp(sub, "unlock") ? 3 : !strcmp(sub, "bind") ? 2 : !strcmp(sub, "lock") || !strcmp(sub, "usage") || !strcmp(sub, "games") ? 1 : 0;
	if (n != want) return refuse("the wrong arguments for an account's folder", op);
	if (want) {
		int ret = 0; if (!strcmp(a[0], "guest") || !strcmp(a[0], "shared")) { printf("bad account\n"); return 100; }   /* (as rudolfd answered: 400, not an attack) */
		if (!acct_ok(a[0])) return refuse("an account name that is not one", a[0]);
		unsigned au = acct_uid(a[0], &ret); if (ret && !au) return refuse("a removed account", a[0]);
		if (!strcmp(sub, "unlock") && strcmp(a[1], "0") && strcmp(a[1], "1")) return refuse("a session choice that is not 0 or 1", a[1]);
		const char *us = a[want - 1];
		if (want >= 2) { char *e; long u = strtol(us, &e, 10); if (!*us || *e || (u != 1000 && (!au || u != (long)au))) return refuse("an owner that is neither the desktop's user nor the account's", us); }
	}
	/* (1.6.4 Part 20, item 6: a phone's files on their way are held in the account's folder, whose key goes only once nothing is open) */
	if (!strcmp(sub, "lock")) { phone_close_old(1); bt_close_old(1); cloud_close_old(1); }   /* (item 7: and a file by Bluetooth; item 8: a cloud's) */
	char path[PATH_MAX]; snprintf(path, sizeof path, "%s/drives-home", ROOTDIR);
	char *argv[6] = { "drives-home", (char *)sub, NULL, NULL, NULL, NULL }; for (int i = 0; i < want; i++) argv[2 + i] = a[i];
	char *env[] = { RR_PATH, NULL };
	execve(path, argv, env); fprintf(stderr, "drives-home could not be started: %s\n", strerror(errno));
	printf("the account's folder could not be opened (drives-home did not start)\n"); return 200;   /* (HTTP 500, as drives-home answers) */
}
static int image_ok(const char *img, char *out, size_t on)
{
	unsigned own[3] = { RR_DESK_UID, session_uid(), 0 };
	return rr_home_file_ok(img, HOME, own, out, on);
}
static int run_script(const char *script, char *const args[], const char *sha)
{
	char path[PATH_MAX]; snprintf(path, sizeof path, "%s/%s", LIB, script);
	char e1[100] = "", *env[4] = { RR_PATH, NULL, NULL, NULL }; int k = 1;
	if (sha) { snprintf(e1, sizeof e1, "RUDOLF_IMG_SHA=%s", sha); for (char *c = e1 + 15; *c; c++) *c = (char)tolower((unsigned char)*c); env[k++] = e1; }
#ifdef RR_TEST
	char e2[PATH_MAX]; if (getenv("RR_TEST_LIB")) { snprintf(e2, sizeof e2, "RUDOLF_LIB=%s", LIB); env[k++] = e2; }
#endif
	char *argv[12]; int a = 0; argv[a++] = path; for (int i = 0; args[i] && a < 11; i++) argv[a++] = args[i]; argv[a] = NULL;
	execve(path, argv, env); fprintf(stderr, "%s could not be started: %s\n", script, strerror(errno)); return 127;
}

/* 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick): rudolf-fmtcheck.h's rule, here with this helper's paths, and the EFI
   system partition this computer started from (fmt_esp: rudolfd cannot read a drive, this helper can) */
#include "rudolf-fmtcheck.h"
#define EFIVARS rr_env("RR_TEST_EFIVARS", "/sys/firmware/efi/efivars")
#define EFIGUID "8be4df61-93ca-11d0-aa0d-00e098032b8c"
static struct fmt_where fmt_here(void)
{
	struct fmt_where w = { SYSFS, rr_env("RR_TEST_ETC", "/etc/rudolf"), rr_env("RR_TEST_MOUNTS", "/proc/mounts"), rr_env("RR_TEST_SWAPS", "/proc/swaps"), RUNDIR };
	return w;
}
static uint64_t le64(const unsigned char *b) { uint64_t v = 0; for (int i = 7; i >= 0; i--) v = v << 8 | b[i]; return v; }
static uint32_t le32(const unsigned char *b) { return (uint32_t)b[0] | (uint32_t)b[1] << 8 | (uint32_t)b[2] << 16 | (uint32_t)b[3] << 24; }
static ssize_t read_var(const char *name, unsigned char *b, size_t n)
{
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/%s-" EFIGUID, EFIVARS, name);
	int fd = open(p, O_RDONLY | O_CLOEXEC); if (fd < 0) return -1;
	ssize_t r = read(fd, b, n); close(fd); return r;
}
/* 1 when one of DISK's partitions is the EFI system partition the firmware started this computer from: BootCurrent's Boot####
   entry names a hard drive's partition (its start, size and signature); a partition of DISK with that start and size, whose
   GUID (GPT) or whose disk's signature (MBR) is the entry's, is it. A partition that matches but whose drive cannot be read
   counts as it (refused rather than guessed). No EFI variables (a BIOS start): 0. */
static int fmt_esp(const char *disk)
{
	unsigned char bc[8], bo[4096];
	if (read_var("BootCurrent", bc, sizeof bc) != 6) return 0;
	char nm[16]; snprintf(nm, sizeof nm, "Boot%04X", (unsigned)(bc[4] | bc[5] << 8));
	ssize_t n = read_var(nm, bo, sizeof bo); if (n < 4 + 6 + 2) return 0;
	unsigned char *o = bo + 4; size_t on = (size_t)n - 4;   /* (the variable's own attributes first) */
	size_t fpl = o[4] | o[5] << 8, k = 6;
	while (k + 1 < on && (o[k] || o[k + 1])) k += 2;   /* the description, UTF-16, to its NUL */
	k += 2; if (k + fpl > on) return 0;
	uint64_t hs = 0, hz = 0; unsigned char sig[16]; int st = 0;
	for (size_t q = k; q + 4 <= k + fpl;) {
		unsigned t = o[q], s = o[q + 1], L = o[q + 2] | o[q + 3] << 8; if (L < 4 || q + L > k + fpl) break;
		if (t == 4 && s == 1 && L >= 42) { hs = le64(o + q + 8); hz = le64(o + q + 16); memcpy(sig, o + q + 24, 16); st = o[q + 41]; break; }
		if (t == 0x7f && s == 0xff) break;
		q += L;
	}
	if (!hz) return 0;
	char p[PATH_MAX], v[64]; snprintf(p, sizeof p, "%s/block/%s/queue/logical_block_size", SYSFS, disk); fmt_line(p, v, sizeof v);
	unsigned lbs = (unsigned)atoi(v); if (lbs < 512 || lbs > 65536 || lbs & (lbs - 1)) lbs = 512;
	snprintf(p, sizeof p, "%s/block/%s", SYSFS, disk);
	DIR *d = opendir(p); struct dirent *de; int hit = 0;
	while (d && !hit && (de = readdir(d))) {
		if (strncmp(de->d_name, disk, strlen(disk))) continue;
		char s1[64], s2[64]; snprintf(p, sizeof p, "%s/block/%s/%s/start", SYSFS, disk, de->d_name); fmt_line(p, s1, sizeof s1);
		snprintf(p, sizeof p, "%s/block/%s/%s/size", SYSFS, disk, de->d_name); fmt_line(p, s2, sizeof s2);
		if (!*s1 || !*s2) continue;
		if (strtoull(s1, NULL, 10) * 512 / lbs == hs && strtoull(s2, NULL, 10) * 512 / lbs == hz) hit = 1;
	}
	if (d) closedir(d);
	if (!hit) return 0;
	/* the signature, from the drive itself */
	char dv[64]; snprintf(dv, sizeof dv, "/dev/%s", disk);
	int fd = open(dv, O_RDONLY | O_CLOEXEC); if (fd < 0) return 1;
	unsigned char b[512]; int same = 1;
	if (st == 1) same = pread(fd, b, 512, 0) == 512 && le32(b + 440) == le32(sig);
	else if (st == 2) {
		unsigned char h[512]; same = 0;
		if (pread(fd, h, 512, lbs) == 512 && !memcmp(h, "EFI PART", 8)) {
			uint64_t el = le64(h + 72); uint32_t en = le32(h + 80), es = le32(h + 84);
			for (uint32_t i = 0; i < en && i < 256 && es >= 128 && es <= 512 && !same; i++)
				if (pread(fd, b, 128, (off_t)(el * lbs + (uint64_t)i * es)) == 128 && le64(b + 32) == hs && !memcmp(b + 16, sig, 16)) same = 1;
		} else same = 1;   /* (not readable as GPT: the safe side) */
	}
	close(fd); return same;
}
/* the Guest session (rudolfd's marker, rudolfd-dlzip.inc's GUEST_SESSION, while no account's session is there) */
static int fmt_guest(void)
{
	char p[PATH_MAX], v[80]; snprintf(p, sizeof p, "%s/home-session", RUNDIR); fmt_line(p, v, sizeof v);
	if (*v) return !strcmp(v, "guest");
	snprintf(p, sizeof p, "%s/guest-session", RUNDIR); return !access(p, F_OK);
}
/* 0 with DISK allowed; else 1 and why: the shared rule, the ESP, a write already going on, the Guest session */
static int fmt_why(const char *disk, char *why, size_t wn)
{
	struct fmt_where w = fmt_here();
	if (fmt_guest()) { snprintf(why, wn, "the Guest session cannot format drives: sign in with an account"); return 1; }
	if (fmt_refused(&w, disk, why, wn)) return 1;
	if (fmt_esp(disk)) { snprintf(why, wn, "%s holds the EFI system partition this computer started from", disk); return 1; }
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/busy/%s", RUNDIR, disk);
	if (!access(p, F_OK)) { snprintf(why, wn, "%s is being written already (a stick being made, an install or a format)", disk); return 1; }
	return 0;
}
static int fmt_run(char *const args[])
{
	char path[PATH_MAX]; snprintf(path, sizeof path, "%s/format.sh", LIB);
	char *env[6] = { RR_PATH, NULL, NULL, NULL, NULL, NULL };
#ifdef RR_TEST
	static char e1[PATH_MAX], e2[PATH_MAX], e3[PATH_MAX]; int k = 1;
	if (getenv("RR_TEST_LIB") || *rr_env("RR_TEST_LIB", "")) { snprintf(e1, sizeof e1, "RUDOLF_LIB=%s", LIB); env[k++] = e1; }
	if (*rr_env("RR_TEST_RUN", "")) { snprintf(e2, sizeof e2, "RUDOLF_RUN=%s", RUNDIR); env[k++] = e2; }
	if (*rr_env("RR_TEST_ETC", "")) { snprintf(e3, sizeof e3, "RUDOLF_ETC=%s", rr_env("RR_TEST_ETC", "")); env[k++] = e3; }
#endif
	char *argv[10]; int a = 0; argv[a++] = path; for (int i = 0; args[i] && a < 9; i++) argv[a++] = args[i]; argv[a] = NULL;
	execve(path, argv, env); fprintf(stderr, "format.sh could not be started: %s\n", strerror(errno)); return 127;
}

/* 1.6.2 (docs/plan-1.6.2.md Part 27, Bring your files): bringfiles.sh's actions, the arguments checked here again */
#define BRING_TOP "/Rudolf OS - Bring your files/"
static int bring_person_ok(const char *p)
{
	size_t n = strlen(p); if (!n || n > 120 || !strcmp(p, ".") || !strcmp(p, "..")) return 0;
	for (const char *c = p; *c; c++) if ((unsigned char)*c < 32 || *c == '/' || *c == 127) return 0;
	return 1;
}
static int bring_action(const char *op, char **a, int n)
{
	const char *sub = op + 6;
	if (!strcmp(sub, "scan") || !strcmp(sub, "close") || !strcmp(sub, "decide")) {
		if (n != (!strcmp(sub, "decide") ? 2 : 1) || !rr_dev_ok(a[0], 16)) return refuse("a disk name that is not one", n ? a[0] : "");
		if (!is_disk(a[0])) return gone("a disk the kernel does not have");
		if (n == 2 && strcmp(a[1], "erase") && strcmp(a[1], "partial")) return refuse("a choice that is not erase or partial", a[1]);
		if (!strcmp(sub, "decide")) rr_health("disk", "Bring your files: %s's personal files are to be erased (%s)", a[0], a[1]);
		char *s[] = { (char *)sub, a[0], n == 2 ? a[1] : NULL, NULL }; return run_script("bringfiles.sh", s, NULL);
	}
	if (!strcmp(sub, "unlock")) {
		if (n != 1 || !rr_dev_ok(a[0], 32)) return refuse("a partition name that is not one", n ? a[0] : "");
		if (!is_block(a[0])) return gone("a partition the kernel does not have");
		rr_health("disk", "Bring your files: BitLocker on %s is being opened read-only (the key is not kept)", a[0]);
		char *s[] = { "unlock", a[0], NULL }; return run_script("bringfiles.sh", s, NULL);   /* (the key: standard input, as it came) */
	}
	if (!strcmp(sub, "copy") || !strcmp(sub, "cancel") || !strcmp(sub, "found")) {
		if (n) return refuse("arguments for Bring your files", op);
		char l[PATH_MAX]; snprintf(l, sizeof l, "%s/bring-copy.list", RUNDIR);
		char *s[] = { (char *)sub, !strcmp(sub, "copy") ? l : NULL, NULL }; return run_script("bringfiles.sh", s, NULL);
	}
	int look = !strcmp(sub, "look"), take = !strcmp(sub, "take");
	if (look || take || !strcmp(sub, "import")) {
		if (n != (look ? 2 : take ? 4 : 3) || !acct_ok(a[0])) return refuse("an account name that is not one", n ? a[0] : "");
		int ret = 0; unsigned au = acct_uid(a[0], &ret); if (ret && !au) return refuse("a removed account", a[0]);
		/* the account signed in now (its folder open), and its own Linux user (1000 for an account without one) */
		char p[PATH_MAX], id[80] = ""; snprintf(p, sizeof p, "%s/home-session", RUNDIR);
		FILE *f = fopen(p, "r"); if (f) { if (!fgets(id, sizeof id, f)) id[0] = 0; fclose(f); } id[strcspn(id, "\r\n")] = 0;
		if (strcmp(id, a[0])) return refuse("an account that is not signed in", a[0]);
		unsigned uid = au ? au : RR_DESK_UID;
		char m[PATH_MAX], rp[PATH_MAX]; snprintf(m, sizeof m, "%s/", MEDIA);
		if (look || take) {
			/* (1.6.5) a partition by its name, whose folder under the drives' folder is no link: whether this account may read it is
			   its mount's (devplug mount-internal: this account's user alone), asked of the kernel as that user */
			char mp[PATH_MAX]; if (!rr_dev_ok(a[1], 32)) return refuse("a partition name that is not one", a[1]);
			if (snprintf(mp, sizeof mp, "%s%s", m, a[1]) >= (int)sizeof mp || !realpath(mp, rp) || strcmp(rp, mp)) return refuse("a partition that is not open", a[1]);
			if (take && !bring_person_ok(a[2])) return refuse("a person's name that is not one", a[2]);
			if (take && (!*a[3] || strlen(a[3]) > 80 || strspn(a[3], "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz,") != strlen(a[3]))) return refuse("folders that are not some", a[3]);
			if (take) rr_health("files", "Bring your files: files on %s are being brought into the account %s", a[1], a[0]);
		}
		/* the copy: a folder under the drives' folder, in Bring your files' folder, with no link on the way */
		else if (strlen(a[1]) >= PATH_MAX - 1 || strncmp(a[1], m, strlen(m)) || !strstr(a[1], BRING_TOP) || strchr(a[1], '\n') || !realpath(a[1], rp) || strcmp(rp, a[1]))
			return refuse("a copy that is not one on a drive", a[1]);
		if (!look && !take && !bring_person_ok(a[2])) return refuse("a person's folder that is not one", a[2]);
		/* (a stop from before is not this one's, and only root can take it away: the script, as the account's user, cannot) */
		char st[PATH_MAX]; snprintf(st, sizeof st, "%s/bring/stop", RUNDIR); if (!look) unlink(st);
		char home[PATH_MAX]; snprintf(home, sizeof home, "%s/%s", HOMEROOT, a[0]);
		char path[PATH_MAX]; snprintf(path, sizeof path, "%s/bringfiles.sh", LIB);
		if (setgroups(0, NULL) || setgid(uid) || setuid(uid) || !getuid()) { fprintf(stderr, "could not become the account's user\n"); return 1; }
		char *argv2[] = { path, (char *)sub, a[1], look ? NULL : a[2], take ? a[3] : home, take ? home : NULL, NULL }, *env[] = { RR_PATH, NULL };
		execve(path, argv2, env); fprintf(stderr, "bringfiles.sh could not be started: %s\n", strerror(errno)); return 127;
	}
	return refuse("an unknown action", op);
}

/* ---------------- 1.6.2 (docs/plan-1.6.2.md Part 35): network shares */
#define SHARES rr_env("RR_TEST_SHARES", "/run/rudolf/shares")
#include <sys/syscall.h>
#ifndef FSCONFIG_SET_FLAG
#include <linux/mount.h>
#endif
static int r_fsopen(const char *fs, unsigned fl) { return (int)syscall(SYS_fsopen, fs, fl); }
static int r_fsconfig(int fd, unsigned cmd, const char *k, const void *v, int aux) { return (int)syscall(SYS_fsconfig, fd, cmd, k, v, aux); }
static int r_fsmount(int fd, unsigned fl, unsigned attr) { return (int)syscall(SYS_fsmount, fd, fl, attr); }
static int r_move_mount(int ffd, const char *fp, int tfd, const char *tp, unsigned fl) { return (int)syscall(SYS_move_mount, ffd, fp, tfd, tp, fl); }
/* the uid a share may be opened for: the signed-in account's own (its line in the list), else the desktop's */
static unsigned share_uid(void) { unsigned u = session_uid(); return u ? u : RR_DESK_UID; }
static int share_id_ok(const char *s) { if (!s || strlen(s) != 16) return 0; for (; *s; s++) if (!((*s >= '0' && *s <= '9') || (*s >= 'a' && *s <= 'f'))) return 0; return 1; }
/* a server's name: a host name (letters, digits, "-", "_" and dots) or an address; a share's: what Windows allows in one,
   at most 80, without "/", "\\", the characters Windows refuses, commas, or anything below a space */
static int share_server_ok(const char *s)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > 253 || s[0] == '.' || s[0] == '-') return 0;
	for (; *s; s++) if (!((*s >= 'a' && *s <= 'z') || (*s >= 'A' && *s <= 'Z') || (*s >= '0' && *s <= '9') || strchr(".-_:", *s))) return 0;
	return 1;
}
static int share_name_ok(const char *s)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > 80 || !strcmp(s, ".") || !strcmp(s, "..")) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c < 32 || *c == 127 || strchr("/\\:*?\"<>|,", *c)) return 0;
	return 1;
}
static int share_ip_ok(const char *s)
{
	unsigned char b[16];
	if (inet_pton(AF_INET, s, b) == 1) return b[0] != 0 && b[0] != 127 && b[0] < 224 && !(b[0] == 255);
	if (inet_pton(AF_INET6, s, b) == 1) { static const unsigned char lo[16] = { [15] = 1 }, z[16] = { 0 }; return memcmp(b, lo, 16) && memcmp(b, z, 16) && b[0] != 0xff; }
	return 0;
}
/* the folder of UID's shares, made and checked (root's /run/rudolf/shares 0711; SHARES/UID UID's own, 0700); its fd */
static int share_dir(unsigned uid)
{
	mkdir(SHARES, 0711);
	int r = open(SHARES, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat st;
	if (r < 0 || fstat(r, &st) || st.st_uid != 0) { if (r >= 0) close(r); return -1; }
	if (fchmod(r, 0711)) {}
	char u[16]; snprintf(u, sizeof u, "%u", uid);
	if (mkdirat(r, u, 0700) && errno != EEXIST) { close(r); return -1; }
	int d = openat(r, u, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(r);
	if (d < 0 || fchown(d, uid, uid) || fchmod(d, 0700)) { if (d >= 0) close(d); return -1; }
	return d;
}
static int share_mounted(int dfd, const char *id)
{
	struct stat a, b; if (fstatat(dfd, id, &a, AT_SYMLINK_NOFOLLOW) || fstat(dfd, &b)) return 0;
	return S_ISDIR(a.st_mode) && a.st_dev != b.st_dev;
}
static void share_msgs(int fs)
{
	char m[512]; ssize_t n; while ((n = read(fs, m, sizeof m - 1)) > 0) { m[n] = 0; m[strcspn(m, "\n")] = 0; fprintf(stderr, "share: %s\n", m); }
}
/* one try; the mount's fd, or -errno */
static int share_try(const char *src, const char *ip, const char *ver, const char *user, const char *pass, const char *dom, unsigned uid, int seal)
{
	int fs = r_fsopen("cifs", FSOPEN_CLOEXEC); if (fs < 0) return -errno;
	char u[16]; snprintf(u, sizeof u, "%u", uid);
	struct { const char *k, *v; } o[] = { { "source", src }, { "ip", ip }, { "vers", ver }, { "sec", "ntlmssp" }, { "uid", u }, { "gid", u },
		{ "file_mode", "0600" }, { "dir_mode", "0700" }, { "username", user }, { "password", *pass ? pass : NULL }, { "domain", *dom ? dom : NULL } };
	int e = 0;
	for (size_t i = 0; i < sizeof o / sizeof o[0] && !e; i++) if (o[i].v && r_fsconfig(fs, FSCONFIG_SET_STRING, o[i].k, o[i].v, 0)) e = errno;
	const char *fl[] = { "forceuid", "forcegid", "nosharesock", seal ? "seal" : NULL };
	for (size_t i = 0; i < sizeof fl / sizeof fl[0] && !e; i++) if (fl[i] && r_fsconfig(fs, FSCONFIG_SET_FLAG, fl[i], NULL, 0)) e = errno;
	if (!e && r_fsconfig(fs, FSCONFIG_CMD_CREATE, NULL, NULL, 0)) e = errno;
	share_msgs(fs);
	if (e) { close(fs); return -e; }
	int m = r_fsmount(fs, FSMOUNT_CLOEXEC, MOUNT_ATTR_NOSUID | MOUNT_ATTR_NODEV | MOUNT_ATTR_NOEXEC); e = errno; close(fs);
	return m < 0 ? -e : m;
}
static void chomp_line(char *s) { s[strcspn(s, "\r\n")] = 0; }
static int share_action(const char *op, char **a, int n)
{
	if (n < 1) return refuse("a share without its owner", op);
	char *e; long uid = strtol(a[0], &e, 10);
	if (!*a[0] || *e || uid < 1000 || uid > 59999 || (unsigned)uid != share_uid()) return refuse("a share for another user than the signed-in account's", a[0]);
	if (!strcmp(op, "share-umount-all") || !strcmp(op, "share-umount")) {
		int all = !strcmp(op, "share-umount-all");
		if (n != (all ? 1 : 2) || (!all && !share_id_ok(a[1]))) return refuse("a share that is not one", n > 1 ? a[1] : op);
		int d = share_dir((unsigned)uid); if (d < 0) { printf("the shares' folder could not be opened\n"); return 1; }
		char p[PATH_MAX]; int k = 0;
		DIR *dd = all ? fdopendir(dup(d)) : NULL; struct dirent *de;
		for (;;) {
			const char *id = all ? NULL : a[1];
			if (all) { de = dd ? readdir(dd) : NULL; if (!de) break; if (!share_id_ok(de->d_name)) continue; id = de->d_name; }
			snprintf(p, sizeof p, "%s/%ld/%s", SHARES, uid, id);
			if (share_mounted(d, id)) { if (umount2(p, UMOUNT_NOFOLLOW) && umount2(p, MNT_DETACH | UMOUNT_NOFOLLOW)) fprintf(stderr, "share: %s: %s\n", id, strerror(errno)); else k++; }
			unlinkat(d, id, AT_REMOVEDIR);
			if (!all) break;
		}
		if (dd) closedir(dd);
		close(d); printf("%d closed\n", k); return 0;
	}
	if (n != 7) return refuse("the wrong arguments for a share", op);
	const char *id = a[1], *ip = a[2], *srv = a[3], *sh = a[4], *ver = a[5], *gu = a[6];
	if (!share_id_ok(id)) return refuse("a share's id that is not one", id);
	if (!share_ip_ok(ip)) return refuse("a server's address that is not one", ip);
	if (!share_server_ok(srv)) return refuse("a server's name that is not one", srv);
	if (!share_name_ok(sh)) return refuse("a share's name that is not one", sh);
	if (strcmp(ver, "3") && strcmp(ver, "2.1")) return refuse("an SMB version other than 3 or 2.1 (SMB 1 and 2.0 are never used)", ver);
	if (strcmp(gu, "0") && strcmp(gu, "1")) return refuse("a guest choice that is not 0 or 1", gu);
	char user[260] = "", pass[520] = "", dom[260] = "";
	if (!fgets(user, sizeof user, stdin)) user[0] = 0;
	if (!fgets(pass, sizeof pass, stdin)) pass[0] = 0;
	if (!fgets(dom, sizeof dom, stdin)) dom[0] = 0;
	chomp_line(user); chomp_line(pass); chomp_line(dom);
	int guest = !strcmp(gu, "1"); if (guest) { user[0] = 0; explicit_bzero(pass, sizeof pass); }
	for (const char *c = user; *c; c++) if ((unsigned char)*c < 32 || strchr("/\\[]:;|=,+*?<>\"", *c)) { explicit_bzero(pass, sizeof pass); return refuse("a user name with characters a name cannot have", "(the name)"); }
	for (const char *c = dom; *c; c++) if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') || strchr(".-_", *c))) { explicit_bzero(pass, sizeof pass); return refuse("a domain that is not one", dom); }
	if (!guest && !*user) { explicit_bzero(pass, sizeof pass); return refuse("a share without a name to sign in with (or as a guest)", sh); }
	int d = share_dir((unsigned)uid); if (d < 0) { explicit_bzero(pass, sizeof pass); printf("the shares' folder could not be made\n"); return 1; }
	if (share_mounted(d, id)) { close(d); explicit_bzero(pass, sizeof pass); printf("open already\n"); return 0; }
	if (mkdirat(d, id, 0700) && errno != EEXIST) { close(d); explicit_bzero(pass, sizeof pass); printf("the share's folder could not be made\n"); return 1; }
	int t = openat(d, id, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (t < 0 || fchown(t, (unsigned)uid, (unsigned)uid) || fchmod(t, 0700)) { if (t >= 0) close(t); close(d); explicit_bzero(pass, sizeof pass); printf("the share's folder is not one\n"); return 1; }
	char src[400]; snprintf(src, sizeof src, "//%s/%s", srv, sh);
	/* SMB 3: encryption asked for first; refused by a server without it (EOPNOTSUPP), then without. A guest: anonymous, then
	   the name "guest" without a password (servers that map unknown users to their guest) */
	int seal = !strcmp(ver, "3") && !guest, m = -1, enc = 0;   /* (a guest's session has no key to encrypt with) */
	for (int round = 0; round < 4; round++) {
		const char *us = guest && (round & 2) ? "guest" : user;
		m = share_try(src, ip, ver, us, pass, dom, (unsigned)uid, seal);
		if (m >= 0) { enc = seal; break; }
		if (m == -EOPNOTSUPP && seal) { seal = 0; continue; }
		if (guest && !(round & 2) && (m == -EACCES || m == -EPERM)) { round = 1; continue; }
		break;
	}
	explicit_bzero(pass, sizeof pass);
	if (m < 0) {
		int er = -m; unlinkat(d, id, AT_REMOVEDIR); close(t); close(d);
		fprintf(stderr, "share: %s: %s\n", src, strerror(er));
		if (er == ENODEV) { printf("nomodule\n"); return 7; }
		if (er == EACCES || er == EPERM || er == EKEYREJECTED || er == EKEYEXPIRED) { printf("password\n"); return 3; }
		if (er == ENOENT || er == ENXIO || er == EREMOTE) { printf("noshare\n"); return 4; }
		if (er == EHOSTDOWN || er == EHOSTUNREACH || er == ENETUNREACH || er == ETIMEDOUT || er == ECONNREFUSED || er == ECONNRESET || er == EAGAIN || er == ECONNABORTED) { printf("noanswer\n"); return 5; }
		printf("proto %s\n", strerror(er)); return 6;
	}
	int mv = r_move_mount(m, "", t, "", MOVE_MOUNT_F_EMPTY_PATH | MOVE_MOUNT_T_EMPTY_PATH), er = errno; close(m); close(t);
	if (mv) { unlinkat(d, id, AT_REMOVEDIR); close(d); printf("the share could not be put in its folder (%s)\n", strerror(er)); return 1; }
	close(d);
	printf("mounted%s\n", enc ? " encrypted" : ""); return 0;
}

/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): disc-open DEV. Only srN; only a drive the kernel says is a CD/DVD drive (its
   SCSI type, 5); only that drive's block device (the sr driver's major, 11); only to a socket, never into a file or a pipe
   something else could read on */
#include <sys/sysmacros.h>
#define DEVDIR rr_env("RR_TEST_DEV", "/dev")
static int disc_name_ok(const char *d)
{
	if (!d || strncmp(d, "sr", 2) || !d[2] || strlen(d) > 4) return 0;
	for (const char *c = d + 2; *c; c++) if (*c < '0' || *c > '9') return 0;
	return 1;
}
static int disc_node_ok(const struct stat *st)
{
#ifdef RR_TEST
	if (S_ISREG(st->st_mode) && *rr_env("RR_TEST_DISC_FILE", "")) return 1;   /* (the host test's stand-in drive: a file) */
#endif
	return S_ISBLK(st->st_mode) && major(st->st_rdev) == 11;
}
/* the drive opened read-only after every check above, or -1 (said) */
static int disc_open_checked(const char *dev, int *rc)
{
	char p[PATH_MAX], t[16] = ""; struct stat st;
	if (!disc_name_ok(dev)) { *rc = refuse("a disc drive's name that is not one", dev); return -1; }
	snprintf(p, sizeof p, "%s/block/%s/device/type", SYSFS, dev);
	FILE *f = fopen(p, "r"); if (!f) { *rc = gone("a disc drive the kernel does not have"); return -1; }
	if (!fgets(t, sizeof t, f)) t[0] = 0;
	fclose(f);
	if (atoi(t) != 5 || t[0] != '5') { *rc = refuse("a drive that is not a DVD or CD drive", dev); return -1; }
	snprintf(p, sizeof p, "%s/%s", DEVDIR, dev);
	int fd = open(p, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW | O_NOCTTY);
	if (fd < 0) { fprintf(stderr, "the drive could not be opened: %s\n", strerror(errno)); *rc = 1; return -1; }
	if (fstat(fd, &st) || !disc_node_ok(&st)) { close(fd); *rc = refuse("a device file that is not a disc drive's", dev); return -1; }
	return fd;
}
static int disc_open(const char *dev)
{
	struct stat st; int rc = 0;
	if (fstat(1, &st) || !S_ISSOCK(st.st_mode)) return refuse("a disc handed to something that is not a socket", dev);
	int fd = disc_open_checked(dev, &rc); if (fd < 0) return rc;
	int r = rr_send(1, "D", 1, &fd, 1); close(fd);
	if (r) { fprintf(stderr, "the drive could not be handed over: %s\n", strerror(errno)); return 1; }
	return 0;
}

/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 4): disc-read DEV info | play-dvd T C A [S] | play-cd N | play-menu | confine-test (S, the subtitle track, 0-32: step 3;
   play-menu, step 4: the disc from its start with its menus, the person's keys on standard input, rudolfd's key file). The drive opened as disc-open
   opens it, then this helper becomes the confined reader (rudolf-discread): the drive its descriptor 3, standard output and
   errors kept (rudolfd's: the page's connection, or a pipe), nothing else open, as its own user (discread, 953: no group,
   so not the cdrom group either; no capabilities; no_new_privs), with no environment. The reader confines itself further
   before it reads the disc (rudolf-discread.c). Its exit status is this helper's. */
#define DISCREAD rr_env("RR_TEST_DISCREAD", "/usr/lib/rudolf/rudolf-discread")
static int disc_num(const char *s, int lo, int hi)
{
	if (!s || !*s || strlen(s) > 3 || strspn(s, "0123456789") != strlen(s)) return -1;
	int v = atoi(s); return v < lo || v > hi ? -1 : v;
}
static int disc_read(char **a, int n)
{
	const char *dev = a[0], *op = n > 1 ? a[1] : "";
	int args_ok = !strcmp(op, "info") || !strcmp(op, "confine-test") || !strcmp(op, "play-menu") ? n == 2
		: !strcmp(op, "play-dvd") ? (n == 5 || n == 6) && disc_num(a[2], 1, 99) > 0 && disc_num(a[3], 1, 999) > 0 && disc_num(a[4], 0, 8) >= 0
			&& (n == 5 || disc_num(a[5], 0, 32) >= 0)
		: !strcmp(op, "play-cd") ? n == 3 && disc_num(a[2], 1, 99) > 0 : 0;
	if (!args_ok) return refuse("a disc reader's request that is not one", op);
	int rc = 0, fd = disc_open_checked(dev, &rc); if (fd < 0) return rc;
	if (fd != 3) { if (dup2(fd, 3) != 3) { close(fd); fprintf(stderr, "the drive could not be handed to the reader\n"); return 1; } close(fd); }
	else if (fcntl(3, F_SETFD, 0)) return 1;
	for (int f = 4; f < 1024; f++) close(f);
	uid_t u = (uid_t)atoi(rr_env("RR_TEST_DISCREAD_UID", "953"));   /* (discread: etc/passwd, iso/mkrootfs.sh) */
	if (setgroups(0, NULL) || setresgid(u, u, u) || setresuid(u, u, u) || getuid() != u || geteuid() != u) { fprintf(stderr, "the reader could not be given its own user: %s\n", strerror(errno)); return 1; }
	if (u != 0 && (setuid(0) == 0 || seteuid(0) == 0)) { fprintf(stderr, "root could be taken back: not starting the reader\n"); return 1; }
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return 1;
	char *av[7] = { "rudolf-discread", (char *)op, NULL }; for (int i = 2; i < n && i < 6; i++) av[i] = a[i]; av[n < 6 ? n : 6] = NULL;
	char *env[] = { NULL, NULL };
#ifdef RR_TEST
	if (*rr_env("RR_TEST_DISC_FILE", "")) env[0] = "RUDOLF_DISCREAD_TEST=1";
#endif
	execve(DISCREAD, av, env);
	fprintf(stderr, "the disc reader could not be started: %s\n", strerror(errno));
	return 1;
}

#include "rudolf-drives-phone.inc"   /* (1.6.4 Part 20, item 6) */
#include "rudolf-drives-obex.inc"    /* (1.6.4 Part 20, item 7) */
#include "rudolf-drives-cloud.inc"   /* (1.6.4 Part 20, item 8) */

int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "usage: drives mount|phone-open|phone-close|phone-owner|cloud-open|cloud-close|cloud-owner|bt-files|bt-devices|bt-send|bt-answer|bt-cancel|mount-internal|own-parts|drive-owner|umount|eject|disc-open|disc-read|info|format-info|format|install|bootfiles-write|bootfiles-stage|mkstick|keepfiles|home-unlock|home-lock|home-bind|home-store|home-usage|web-mount|bring-* ...\n"); return 2; }
	const char *op = argv[1];
	/* --sha=HEX, wherever it is; the other arguments in order */
	const char *sha = NULL; char *a[9]; int n = 0;
	for (int i = 2; i < argc; i++) {
		if (!strncmp(argv[i], "--sha=", 6)) { if (sha || !rr_hex_ok(argv[i] + 6, 64)) return refuse("a checksum that is not 64 hex digits", argv[i]); sha = argv[i] + 6; continue; }
		if (n >= 7 && strcmp(op, "share-mount")) return refuse("too many arguments", op);
		if (n >= 8) return refuse("too many arguments", op);
		a[n++] = argv[i];
	}
	a[n] = NULL;
	if (!strcmp(op, "mount") || !strcmp(op, "umount") || !strcmp(op, "eject")) {
		if (n != 1 || !rr_dev_ok(a[0], 32)) return refuse("a device name that is not one", n ? a[0] : "");
		if (!is_block(a[0])) return gone("a device the kernel does not have");
		if (!strcmp(op, "umount")) {
			/* as rudolfd's "sync; umount /media/DEV && rmdir /media/DEV; rm -f /run/rudolf/drives/DEV" (whose status was rm's) */
			char m[PATH_MAX], j[PATH_MAX]; snprintf(m, sizeof m, "%s/%s", MEDIA, a[0]); snprintf(j, sizeof j, "%s/drives/%s", RUNDIR, a[0]);
			sync();
			if (!umount2(m, UMOUNT_NOFOLLOW)) { if (rmdir(m)) {} }
			else fprintf(stderr, "umount: %s: %s\n", m, strerror(errno));
			unlink(j); return 0;
		}
		char *s[] = { (char *)op, a[0], NULL }; return run_script("devplug", s, NULL);
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"): mount-internal DEV, an internal partition (Windows', another
	   internal disk) opened for the account signed in, once rudolfd had the administrator's answer: its Linux user is this
	   helper's own finding (RUN/home-session's account, its line in the account list; the desktop's user, 1000, for an account
	   without one), never an argument; nobody or Guest signed in: refused. drive-owner: the drives mounted again for whoever is
	   signed in now (devplug owner), at each sign-in and sign-out */
	if (!strcmp(op, "mount-internal")) {
		int ro = n == 2 && !strcmp(a[1], "ro");   /* (1.6.5 Part 9, item 10: to copy from only) */
		if (sha || (n != 1 && !ro) || !rr_dev_ok(a[0], 32)) return refuse("a device name that is not one", n ? a[0] : "");
		if (!is_block(a[0])) return gone("a device the kernel does not have");
		char hs[PATH_MAX], id[80] = ""; snprintf(hs, sizeof hs, "%s/home-session", RUNDIR);
		FILE *f = fopen(hs, "r"); if (f) { if (!fgets(id, sizeof id, f)) id[0] = 0; fclose(f); } id[strcspn(id, "\r\n")] = 0;
		if (!acct_ok(id)) return refuse("an internal drive with no account signed in", a[0]);
		int ret = 0; unsigned au = acct_uid(id, &ret); if (ret && !au) return refuse("an internal drive for a removed account", id);
		char us[16]; snprintf(us, sizeof us, "%u", au ? au : 1000u);
		char *s[] = { "mount-internal", a[0], us, ro ? "ro" : NULL, NULL }; return run_script("devplug", s, NULL);
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 20, "Windows on Rudolf OS's own disk"; track DO): own-parts, for rudolfd's GET disks: Rudolf
	   OS's own disk and the partitions of it that mount-internal would open (devplug own-parts: Windows' beside it); it opens
	   nothing, and mount-internal checks again */
	if (!strcmp(op, "own-parts")) {
		if (sha || n) return refuse("arguments for Rudolf OS's own disk", op);
		char *s[] = { "own-parts", NULL }; return run_script("devplug", s, NULL);
	}
	if (!strcmp(op, "drive-owner")) {
		if (sha || n) return refuse("arguments for the drives' owner", op);
		phone_close_old(0);   /* (item 6: a phone opened for another sign-in) */
		cloud_close_old(0);   /* (item 8: and a cloud) */
		bt_sync();   /* (item 7: files by Bluetooth, for this sign-in) */
		char *s[] = { "owner", NULL }; return run_script("devplug", s, NULL);
	}
	if (!strcmp(op, "phone-open") || !strcmp(op, "phone-close")) {   /* (1.6.4 Part 20, item 6) */
		if (sha || n != 1 || !ph_dev_ok(a[0])) return refuse("a phone's number that is not one", n ? a[0] : "");
		return !strcmp(op, "phone-open") ? phone_open(a[0]) : phone_close(a[0], 0);
	}
	if (!strcmp(op, "phone-owner")) { if (sha || n) return refuse("arguments for the phones' owner", op); phone_close_old(0); return 0; }
	if (!strcmp(op, "cloud-open")) { if (sha || n != 2) return refuse("the wrong arguments for a cloud", op); return cloud_open(a[0], a[1]); }   /* (1.6.4 Part 20, item 8) */
	if (!strcmp(op, "cloud-close")) { if (sha || n != 1 || !cloud_id_ok(a[0])) return refuse("a cloud that is not one", n ? a[0] : ""); return cloud_close(a[0], 0); }
	if (!strcmp(op, "cloud-owner")) { if (sha || n) return refuse("arguments for the clouds' owner", op); cloud_close_old(0); return 0; }
	if (!strncmp(op, "bt-", 3)) { if (sha) return refuse("arguments for a file by Bluetooth", op); return bt_action(op, a, n); }   /* (1.6.4 Part 20, item 7) */
	if (!strcmp(op, "disc-open")) { if (sha || n != 1) return refuse("arguments for a disc drive", op); return disc_open(a[0]); }   /* (1.6.4 Part 18) */
	if (!strcmp(op, "disc-read")) { if (sha || n < 2 || n > 6) return refuse("arguments for a disc drive", op); return disc_read(a, n); }   /* (1.6.4 Part 18, item 4) */
	if (!strcmp(op, "ext-window")) {   /* (1.6.3 Part 7 step 3) */
		if (sha) return refuse("a checksum for a Chromium window", op);
		if (n != 3 || (strcmp(a[1], "0") && strcmp(a[1], "1"))) return refuse("the wrong arguments for a Chromium window", op);
		if (!strcmp(a[0], "guest") || !strcmp(a[0], "shared")) { printf("Guest has no Chromium window: extensions are for accounts\n"); return 103; }
		if (!acct_ok(a[0])) return refuse("an account name that is not one", a[0]);
		int ret = 0; unsigned au = acct_uid(a[0], &ret); if (ret && !au) return refuse("a removed account", a[0]);
		/* (the address: printable, no quote, no shell's characters, at most 2000; exw_open checks it again, as rudolfd did) */
		size_t L = strlen(a[2]); if (!L || L > 2000) return refuse("an address that is not one", op);
		for (const unsigned char *c = (const unsigned char *)a[2]; *c; c++) if (*c <= 0x20 || *c >= 0x7f || strchr("'\"\\`$", *c)) return refuse("an address that is not one", op);
		char path[PATH_MAX]; snprintf(path, sizeof path, "%s/drives-home", ROOTDIR);
		char *argv2[] = { "drives-home", "ext-window", a[0], a[1], a[2], NULL }, *env[] = { RR_PATH, NULL };
		execve(path, argv2, env); fprintf(stderr, "drives-home could not be started: %s\n", strerror(errno));
		printf("the Chromium window could not be started (drives-home did not start)\n"); return 200;
	}
	if (!strcmp(op, "web-mount")) {   /* (1.6.3 Part 5) */
		if (sha) return refuse("a checksum for an account's websites", op);
		if (n != 1) return refuse("the wrong arguments for an account's websites", op);
		if (!strcmp(a[0], "guest") || !strcmp(a[0], "shared")) { printf("bad account\n"); return 100; }
		if (!acct_ok(a[0])) return refuse("an account name that is not one", a[0]);
		int ret = 0; unsigned au = acct_uid(a[0], &ret); if (ret && !au) return refuse("a removed account", a[0]);
		char path[PATH_MAX]; snprintf(path, sizeof path, "%s/drives-home", ROOTDIR);
		char *argv[] = { "drives-home", "web-mount", a[0], NULL }, *env[] = { RR_PATH, NULL };
		execve(path, argv, env); fprintf(stderr, "drives-home could not be started: %s\n", strerror(errno));
		printf("the account's websites could not be mounted (drives-home did not start)\n"); return 200;
	}
	if (!strncmp(op, "home-", 5) && (!strcmp(op, "home-unlock") || !strcmp(op, "home-lock") || !strcmp(op, "home-bind") || !strcmp(op, "home-store") || !strcmp(op, "home-usage") || !strcmp(op, "home-games"))) { if (sha) return refuse("a checksum for an account's folder", op); return home_action(op, a, n); }
	if (!strcmp(op, "vault-unlock") || !strcmp(op, "vault-feature") || !strcmp(op, "vault-prepare")) {
		if (n || sha) return refuse("arguments for the encrypted folder", op);
		char path[PATH_MAX]; snprintf(path, sizeof path, "%s/drives-home", ROOTDIR);
		char *argv2[] = { "drives-home", (char *)op, NULL }, *env[] = { RR_PATH, NULL };
		execve(path, argv2, env); fprintf(stderr, "drives-home could not be started: %s\n", strerror(errno));
		printf("the encrypted folder could not be opened (drives-home did not start)\n"); return 200;
	}
	if (!strncmp(op, "bring-", 6)) { if (sha) return refuse("a checksum for Bring your files", op); return bring_action(op, a, n); }
	if (!strncmp(op, "share-", 6)) { if (sha) return refuse("a checksum for a share", op); if (strcmp(op, "share-mount") && strcmp(op, "share-umount") && strcmp(op, "share-umount-all")) return refuse("an unknown action", op); return share_action(op, a, n); }
	if (!strcmp(op, "vault-move")) { if (n || sha) return refuse("arguments for vault-move", op); char *s[] = { NULL }; return run_script("vault-move", s, NULL); }
	/* 1.6.3 (docs/plan-1.6.3.md Part 16): format-info DISK (what it is, and whether it may be formatted: never refused, the
	   answer says why not) and format DISK fat32|exfat|ntfs|ext4 quick|zero LABEL [rescue] (format.sh), every check again */
	if (!strcmp(op, "format-info") || !strcmp(op, "format")) {
		int info = !strcmp(op, "format-info");
		if (sha) return refuse("a checksum for a format", op);
		if (n < 1 || !rr_dev_ok(a[0], 16)) return refuse("a disk name that is not one", n ? a[0] : "");
		if (info ? n != 1 : n < 4 || n > 5) return refuse("arguments for a format", op);
		char why[300] = "", d[64]; snprintf(d, sizeof d, "/dev/%s", a[0]);
		if (info) { if (!is_disk(a[0]) && !is_block(a[0])) return gone("a disk the kernel does not have"); fmt_why(a[0], why, sizeof why); char *s[] = { "--info", d, why, NULL }; return fmt_run(s); }
		if (!fmt_fs_ok(a[1])) return refuse("a kind of file system Format does not make", a[1]);
		if (strcmp(a[2], "quick") && strcmp(a[2], "zero")) return refuse("a way of formatting that is not quick or zero", a[2]);
		if (n == 5 && strcmp(a[4], "rescue")) return refuse("a confirmation that is not rescue", a[4]);
		char lb[40]; if (!fmt_label(a[1], a[3], lb, sizeof lb, why, sizeof why)) return refuse("a name the file system does not allow", a[3]);
		if (!is_disk(a[0])) return is_block(a[0]) ? refuse("a partition (Format takes a whole drive)", a[0]) : gone("a disk the kernel does not have");
		if (fmt_why(a[0], why, sizeof why)) { char m[400]; snprintf(m, sizeof m, "a drive that may not be formatted: %s", why); return refuse(m, a[0]); }
		rr_health("disk", "Format: %s is being erased (%s, %s, named \"%s\")%s", d, a[1], !strcmp(a[2], "zero") ? "every byte" : "quick", lb, n == 5 ? ", a Rudolf OS stick" : "");
		char *s[] = { d, a[1], a[2], lb, n == 5 ? "rescue" : NULL, NULL }; return fmt_run(s);
	}
	if (!strcmp(op, "info")) {
		if (n != 1 || !rr_dev_ok(a[0], 16)) return refuse("a disk name that is not one", n ? a[0] : "");
		if (!is_disk(a[0])) return gone("a disk the kernel does not have");
		char d[64]; snprintf(d, sizeof d, "/dev/%s", a[0]); char *s[] = { "--info", d, NULL }; return run_script("mkstick.sh", s, NULL);
	}
	if (!strcmp(op, "keepfiles")) { if (n) return refuse("arguments for keepfiles", a[0]); rr_health("disk", "RUDOLFDATA is being added to the drive Rudolf OS runs from"); char *s[] = { "make", NULL }; return run_script("keepfiles.sh", s, NULL); }
	if (!strcmp(op, "bootfiles-stage")) {
		char img[PATH_MAX]; if (n != 1 || !image_ok(a[0], img, sizeof img)) return refuse("an image that is not a file in the home folder", n ? a[0] : "");
		rr_health("disk", "new boot files are being checked for the next start (%.200s)", img);
		char *s[] = { "stage", img, NULL }; return run_script("bootfiles.sh", s, sha);
	}
	/* 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Rudolf OS beside the other systems on DISK: the plan (writes nothing), the install
	   (SIZE in whole GB, or the whole free area), the removal of Rudolf OS's own partitions (install.sh beside, beside*.sh) */
	/* (1.6.4 docs/plan-1.6.4.md Part 5, item 3: beside-install-encrypt, the same with RUDOLFDATA encrypted: the passphrase stays
	   on standard input, the script's first read, never an argument or the environment) */
	if (!strcmp(op, "beside-plan") || !strcmp(op, "beside-install") || !strcmp(op, "beside-install-encrypt") || !strcmp(op, "beside-remove")) {
		int rm = !strcmp(op, "beside-remove"), enc = !strcmp(op, "beside-install-encrypt");
		if (n < 1 || n > (rm ? 1 : 2) || !rr_dev_ok(a[0], 16)) return refuse("a disk name that is not one", n ? a[0] : "");
		if (!is_disk(a[0])) return gone("a disk the kernel does not have");
		if (n == 2 && (!*a[1] || *a[1] == '0' || strlen(a[1]) > 5 || strspn(a[1], "0123456789") != strlen(a[1]))) return refuse("a size that is not a whole number of GB", a[1]);
		char d[64]; snprintf(d, sizeof d, "/dev/%s", a[0]);
		if (!strcmp(op, "beside-plan")) { char *s[] = { "beside", "--dry-run", d, n == 2 ? "--size" : NULL, n == 2 ? a[1] : NULL, NULL }; return run_script("install.sh", s, NULL); }
		rr_health("disk", rm ? "Remove Rudolf OS: its partitions on %s are being taken out" : enc ? "Install beside (RUDOLFDATA encrypted): %s is being written beside its other systems" : "Install beside: %s is being written beside its other systems", d);
		if (rm) { char *s[] = { "beside", "--remove", d, "--yes", NULL }; return run_script("install.sh", s, NULL); }
		if (enc) { char *s[] = { "beside", "--encrypt", d, n == 2 ? "--size" : NULL, n == 2 ? a[1] : NULL, NULL }; return run_script("install.sh", s, NULL); }
		char *s[] = { "beside", d, n == 2 ? "--size" : NULL, n == 2 ? a[1] : NULL, NULL }; return run_script("install.sh", s, NULL);
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): Make Rudolf OS larger (grow.sh). No drive is named: it is the one Rudolf OS
	   runs from (/etc/rudolf/persist), its RUDOLFDATA found by the GPT partition GUID recorded at install */
	if (!strcmp(op, "grow-plan")) { if (n) return refuse("arguments for the plan", a[0]); char *s[] = { "plan", NULL }; return run_script("grow.sh", s, NULL); }
	if (!strcmp(op, "grow-apply")) {
		if (n != 1 || (strcmp(a[0], "max") && (!*a[0] || *a[0] == '0' || strlen(a[0]) > 5 || strspn(a[0], "0123456789") != strlen(a[0])))) return refuse("a size that is not a whole number of GB or max", n ? a[0] : "");
		rr_health("disk", "Make Rudolf OS larger: its partition is being grown (%s)", !strcmp(a[0], "max") ? "into all the free space after it" : a[0]);
		char *s[] = { "apply", a[0], NULL }; return run_script("grow.sh", s, NULL);
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Make Rudolf OS smaller (shrink.sh). Nothing is made smaller here: the request is
	   written for the next start in Recovery mode, whose start-up does it with RUDOLFDATA unmounted */
	if (!strcmp(op, "shrink-plan") || !strcmp(op, "shrink-cancel")) { if (n) return refuse("arguments for the plan or the cancel", a[0]); char *s[] = { !strcmp(op, "shrink-plan") ? "plan" : "cancel", NULL }; return run_script("shrink.sh", s, NULL); }
	if (!strcmp(op, "shrink-ask")) {
		if (n != 1 || !*a[0] || *a[0] == '0' || strlen(a[0]) > 5 || strspn(a[0], "0123456789") != strlen(a[0])) return refuse("a size that is not a whole number of GB", n ? a[0] : "");
		rr_health("disk", "Make Rudolf OS smaller: asked, to %s GB, at the next start in Recovery mode", a[0]);
		char *s[] = { "ask", a[0], NULL }; return run_script("shrink.sh", s, NULL);
	}
	/* 1.6.4 (docs/plan-1.6.4.md Part 4, step 2): the encryption helper's modes rudolfd asks for; drives-home (rudolfd-crypt.inc)
	   checks the partition again (the installer's record, or the one under /persist's mapping) and reads the key itself */
	if (!strcmp(op, "crypt-recovery-show") || !strcmp(op, "crypt-test-recovery") || !strcmp(op, "crypt-passphrase")
	    || !strcmp(op, "crypt-tpm-pin") || !strcmp(op, "crypt-tpm-off") || !strcmp(op, "crypt-tpm-status")) {   /* (the last three: 1.6.4 Part 4, item 5) */
		if (sha) return refuse("a checksum for the encryption", op);
		int one = !strcmp(op, "crypt-test-recovery");
		if (n > one) return refuse("arguments for the encryption", a[0]);
		if (n == 1 && !rr_dev_ok(a[0], 32)) return refuse("a partition name that is not one", a[0]);
		char path[PATH_MAX]; snprintf(path, sizeof path, "%s/drives-home", ROOTDIR);
		char *argv2[] = { "drives-home", (char *)op, n == 1 ? a[0] : NULL, NULL }, *env[] = { RR_PATH, NULL };
		execve(path, argv2, env); fprintf(stderr, "drives-home could not be started: %s\n", strerror(errno));
		printf("the encryption helper could not be started (drives-home did not start)\n"); return 5;
	}
	if (!strcmp(op, "install") || !strcmp(op, "install-encrypt") || !strcmp(op, "bootfiles-write") || !strcmp(op, "mkstick")) {
		int stick = !strcmp(op, "mkstick");
		if (n < 1 || n > (stick ? 3 : 2) || !rr_dev_ok(a[0], 16)) return refuse("a disk name that is not one", n ? a[0] : "");
		if (!is_disk(a[0])) return gone("a disk the kernel does not have");
		char img[PATH_MAX] = ""; if (stick && n > 1 && !strcmp(a[1], "@address")) snprintf(img, sizeof img, "@address");   /* (1.6.0, Part 16: mkstick.sh downloads and checks it) */
		else if (n > 1 && *a[1] && !image_ok(a[1], img, sizeof img)) return refuse("an image that is not a file in the home folder", a[1]);
		const char *files = n > 2 ? a[2] : "0"; if (strcmp(files, "0") && strcmp(files, "1")) return refuse("a files choice that is not 0 or 1", files);
		char d[64]; snprintf(d, sizeof d, "/dev/%s", a[0]);
		rr_health("disk", "%s: %s is being written%s%.200s", stick ? "Make a stick" : !strcmp(op, "install") ? "Install" : !strcmp(op, "install-encrypt") ? "Install (encrypted)" : "Replace the boot files", d, *img ? " from " : "", img);
		if (stick) { char *s[] = { d, img, (char *)files, NULL }; return run_script("mkstick.sh", s, sha); }
		if (!strcmp(op, "install")) { char *s[] = { d, *img ? img : NULL, NULL }; return run_script("install.sh", s, sha); }
		/* (1.6.4 Part 4: the passphrase stays on standard input, the script's first read; never an argument or the environment) */
		if (!strcmp(op, "install-encrypt")) { char *s[] = { "--encrypt", d, *img ? img : NULL, NULL }; return run_script("install.sh", s, sha); }
		char *s[] = { "write", d, img, NULL }; return run_script("bootfiles.sh", s, sha);
	}
	return refuse("an unknown action", op);
}
