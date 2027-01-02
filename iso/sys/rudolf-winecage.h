/*
 * rudolf-winecage.h - a Windows program kept to its own Wine folder (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 9, item 6;
 * the owner, 2026-12-06). Header only (static functions), used by rudolf-debian when it starts a Windows program, and built
 * alone by its host test (iso/qt/host/winecage164_t.sh).
 *
 * What a Windows program started from the desktop may reach: its Wine folder (the prefix, ~/.wine unless its launcher names
 * another), the folders the account picked for it (Settings › Apps › Linux: a game's install folder, Documents if asked), the
 * folder of a file it was opened with (read only, added to the list where it can be seen and removed), and what Wine itself
 * needs (the system's own folders read only; the display, the sound and the session's bus; /tmp; Wine's own caches and the
 * launchers and icons it makes for installed programs). The rest of the account's files are refused: its Documents, Desktop,
 * Pictures..., ~/.ssh, ~/.gnupg, the keyring, ~/.config (this list among them), other launchers.
 *
 * How: Landlock (rudolf-confine.h's cf_landlock, the kernel feature rudolfd's own confinement uses), applied by rudolf-debian
 * in the program's own process, as the account's own user inside Debian, just before it runs Wine: no new privilege, and it
 * cannot be undone by the program or anything it starts. Nothing is executed from the Wine folder or the picked folders
 * (Wine loads a Windows program's code itself; a Linux program dropped there is not run).
 *
 * Wine's server (wineserver, one per Wine folder) opens files for every program of its folder, so it must be inside the same
 * walls: the walls of a Wine folder are the same for every program in it (the folders picked for any of them), the server is
 * started by the first program and inherits them, and a program is not started beside a server with other walls (one started
 * from the Terminal, or before the list changed): it says so in a line, and the person closes the other program first.
 *
 * Wine's own link to the account's Desktop is made a folder of the Wine folder (wc_desktop, 1.6.5): a setup puts its shortcut there.
 *
 * The list: ~/.config/rudolf/wine-folders, the account's own file (inside Debian, as its user), one folder a line:
 *     MODE <tab> PREFIX <tab> PROGRAM-ID <tab> PATH        MODE r (read) or w (read and write)
 *     off                                                  (the whole confinement switched off for this account)
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_WINECAGE_H
#define RUDOLF_WINECAGE_H
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/types.h>
#include "rudolf-confine.h"

#define WC_CONF_REL ".config/rudolf/wine-folders"
#define WC_MAX 96
#define WC_PATH 512
#define WC_ENV "RUDOLF_WINECAGE"
#define WC_FN static __attribute__((unused))

struct wc_ent { char mode; char prefix[WC_PATH]; char id[224]; char path[WC_PATH]; };

/* ---------- which launches are Windows programs ---------- */
/* the program a command runs, past env's own words and settings ("env WINEPREFIX=... wine ...": wine) */
WC_FN const char *wc_prog(char *const *argv)
{
	if (!argv || !argv[0]) return "";
	const char *b = strrchr(argv[0], '/'); b = b ? b + 1 : argv[0];
	if (strcmp(b, "env")) return b;
	int i = 1;
	for (; argv[i]; i++) {
		if (!strcmp(argv[i], "-u") || !strcmp(argv[i], "--unset")) { if (argv[i + 1]) i++; continue; }
		if (argv[i][0] == '-' || strchr(argv[i], '=')) continue;
		break;
	}
	if (!argv[i]) return "";
	b = strrchr(argv[i], '/'); return b ? b + 1 : argv[i];
}
/* Wine's own programs (Debian's names for them): what runs one is a Windows program */
WC_FN int wc_wine_prog(const char *b)
{
	static const char *const W[] = { "wine", "wine64", "wine32", "wine-stable", "wine-development", "wine64-stable",
		"wineconsole", "winecfg", "winefile", "winemine", "wineboot", "winepath", NULL };
	for (int i = 0; W[i]; i++) if (!strcmp(b, W[i])) return 1;
	return 0;
}
/* a launch is a Windows program's when its launcher is one Wine made (~/.local/share/applications/wine/..., whatever its
   command: Wine writes them, so a program inside the walls could write one) or one Debian's Wine ships
   (/usr/share/wine/applications), or when its command runs Wine (a .exe opened with Wine's loader among them).
   launcher: the .desktop file's path as rudolf-debian read it (the host's or Debian's: only its end is looked at) */
WC_FN int wc_windows(const char *launcher, char *const *argv)
{
	if (launcher && (strstr(launcher, "/.local/share/applications/wine/") || strstr(launcher, "/usr/share/wine/applications/"))) return 1;
	const char *b = wc_prog(argv);
	if (*b && wc_wine_prog(b)) return 1;
	return 0;
}

/* ---------- the Wine folder ---------- */
/* the folder a launch runs in: its command's WINEPREFIX= (Wine's launchers write env WINEPREFIX="..." wine ...), else
   ~/.wine. out: an absolute path with no trailing / */
WC_FN void wc_prefix(char *const *argv, const char *home, char *out, size_t n)
{
	snprintf(out, n, "%s/.wine", home);
	if (!argv || !argv[0]) return;
	const char *b = strrchr(argv[0], '/'); b = b ? b + 1 : argv[0];
	if (strcmp(b, "env")) return;
	for (int i = 1; argv[i]; i++) {
		if (!strncmp(argv[i], "WINEPREFIX=", 11)) { snprintf(out, n, "%s", argv[i] + 11); break; }
		if (argv[i][0] != '-' && !strchr(argv[i], '=')) break;
	}
	size_t l = strlen(out); while (l > 1 && out[l - 1] == '/') out[--l] = 0;
}
/* the account's folders that must never be inside a Wine folder or a picked one, nor be one: hidden ones and the Desktop
   (a launcher written there would run outside the walls) */
static const char *const WC_NEVER[] = { ".config", ".ssh", ".gnupg", ".local/share/keyrings", ".local/share/applications",
	".pki", ".mozilla", ".bashrc", ".profile", NULL };
/* path is dir itself or inside it */
WC_FN int wc_under(const char *path, const char *dir)
{
	size_t l = strlen(dir); while (l > 1 && dir[l - 1] == '/') l--;
	return !strncmp(path, dir, l) && (path[l] == 0 || path[l] == '/');
}
/* a path with no "." or ".." part, no doubled /, absolute */
WC_FN int wc_clean(const char *p)
{
	if (!p || p[0] != '/' || strlen(p) >= WC_PATH) return 0;
	for (const char *s = p; *s; s++) {
		if (*s == '\n' || *s == '\t' || *s == '\r') return 0;
		if (*s == '/' && (s[1] == '/' || (s[1] == '.' && (s[2] == '/' || !s[2] || (s[2] == '.' && (s[3] == '/' || !s[3])))))) return 0;
	}
	return 1;
}
/* NULL when the Wine folder may be used, else why not. It is in the account's folder and not the folder itself, holds
   none of WC_NEVER and is inside none of them; and it is Wine's (system.reg in it), or the default ~/.wine not made yet. */
WC_FN const char *wc_prefix_ok(const char *home, const char *prefix)
{
	char def[WC_PATH]; snprintf(def, sizeof def, "%s/.wine", home);
	if (!wc_clean(prefix) || !wc_under(prefix, home) || !strcmp(prefix, home)) return "its Wine folder is not one of the account's own";
	for (int i = 0; WC_NEVER[i]; i++) {
		char p[WC_PATH]; snprintf(p, sizeof p, "%s/%s", home, WC_NEVER[i]);
		if (wc_under(prefix, p) || wc_under(p, prefix)) return "its Wine folder holds or is inside the account's own settings";
	}
	char p[WC_PATH + 16]; snprintf(p, sizeof p, "%s/system.reg", prefix);
	struct stat st;
	if (!stat(p, &st) && S_ISREG(st.st_mode)) return NULL;
	if (!strcmp(prefix, def) && (stat(prefix, &st) || S_ISDIR(st.st_mode))) return NULL;
	return "its Wine folder is not a Wine folder (no system.reg in it)";
}
/* NULL when path may be picked for a program, else why not. mode 'r' or 'w'. In the account's folder (or a drive under
   /media or /mnt), not the account's folder itself, no hidden part, and for writing not the Desktop. */
WC_FN const char *wc_pick_ok(const char *home, const char *path, int mode)
{
	if (mode != 'r' && mode != 'w') return "a folder is read (r) or read and written (w)";
	if (!wc_clean(path)) return "not a folder's full name";
	int drive = wc_under(path, "/media") || wc_under(path, "/mnt");
	if (!drive && !wc_under(path, home)) return "only the account's own folders and its drives can be given";
	if (!strcmp(path, home) || !strcmp(path, "/media") || !strcmp(path, "/mnt")) return "the whole folder cannot be given: pick a folder in it";
	const char *rest = drive ? path + 1 : path + strlen(home);
	for (const char *s = rest; *s; s++) if (*s == '/' && s[1] == '.') return "a hidden folder cannot be given (settings and keys are kept there)";
	if (!drive) {
		char d[WC_PATH]; snprintf(d, sizeof d, "%s/Desktop", home);
		if (mode == 'w' && wc_under(d, path)) return "the Desktop can be given only to read (a program written there would start outside its walls)";
	}
	return NULL;
}

/* ---------- the list ---------- */
/* entries read (at most max); *off set when the list switches the confinement off. -1 when it cannot be read for a reason
   other than not being there (then nothing may be assumed: the caller refuses) */
WC_FN int wc_conf_read(const char *file, struct wc_ent *e, int max, int *off)
{
	*off = 0;
	FILE *f = fopen(file, "re");
	if (!f) return errno == ENOENT || errno == ENOTDIR ? 0 : -1;
	char l[2048]; int n = 0;
	while (fgets(l, sizeof l, f)) {
		l[strcspn(l, "\r\n")] = 0;
		if (!strcmp(l, "off")) { *off = 1; continue; }
		if (!l[0] || l[0] == '#' || n >= max) continue;
		char *t1 = strchr(l, '\t'); if (!t1) continue; *t1++ = 0;
		char *t2 = strchr(t1, '\t'); if (!t2) continue; *t2++ = 0;
		char *t3 = strchr(t2, '\t'); if (!t3) continue; *t3++ = 0;
		if ((l[0] != 'r' && l[0] != 'w') || l[1] || !wc_clean(t1) || !wc_clean(t3) || strlen(t2) >= sizeof e[n].id || !*t2) continue;
		e[n].mode = l[0];
		snprintf(e[n].prefix, sizeof e[n].prefix, "%s", t1); snprintf(e[n].id, sizeof e[n].id, "%s", t2); snprintf(e[n].path, sizeof e[n].path, "%s", t3);
		n++;
	}
	fclose(f);
	return n;
}
/* the list written whole (a new file renamed over the old; its folder made, the account's only). 0 or -1 */
WC_FN int wc_conf_write(const char *file, const struct wc_ent *e, int n, int off)
{
	char d[WC_PATH + 8]; snprintf(d, sizeof d, "%s", file);
	for (char *s = d + 1; *s; s++) if (*s == '/') { *s = 0; mkdir(d, 0700); *s = '/'; }
	char t[WC_PATH + 16]; snprintf(t, sizeof t, "%s.new", file);
	unlink(t);
	int fd = open(t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); if (fd < 0) return -1;
	FILE *f = fdopen(fd, "w"); if (!f) { close(fd); unlink(t); return -1; }
	fprintf(f, "# Rudolf OS: the folders each Windows program may use beside its Wine folder (Settings > Apps > Linux)\n");
	if (off) fprintf(f, "off\n");
	for (int i = 0; i < n; i++) fprintf(f, "%c\t%s\t%s\t%s\n", e[i].mode, e[i].prefix, e[i].id, e[i].path);
	int bad = ferror(f); if (fclose(f) || bad || rename(t, file)) { unlink(t); return -1; }
	return 0;
}

/* ---------- the walls ---------- */
#define WC_X  (CF_R | CF_FS_EXECUTE)
#define WC_DEV (CF_WF | CF_FS_IOCTL_DEV)
#define WC_TMP (CF_W | CF_FS_MAKE_SOCK | CF_FS_MAKE_FIFO)   /* (where sockets are made: Wine's server binds its own in /tmp/.wine-UID) */
#define WC_RMAX (40 + WC_MAX)
struct wc_walls { struct cf_rule r[WC_RMAX]; char s[WC_RMAX][WC_PATH + 64]; int n, pin; char cage[17]; };   /* (pin: the first rule wc_pin checks) */
static void wc_add(struct wc_walls *w, const char *path, uint64_t a)
{
	if (w->n >= WC_RMAX) return;
	snprintf(w->s[w->n], sizeof w->s[0], "%s", path);
	w->r[w->n].path = w->s[w->n]; w->r[w->n].access = a; w->n++;
}
/* the walls of a Wine folder: the system read only, the session's and Wine's own places, the folder itself, and every
   entry of the list for that folder. uid: the account's user inside Debian (its /run/user folder). cage: a short mark of
   the walls (the same walls, the same mark), given to Wine's server through the environment so a later program can tell
   whether the server running for its folder has its walls. */
WC_FN void wc_walls(struct wc_walls *w, const char *home, const char *prefix, const struct wc_ent *e, int n, unsigned uid)
{
	w->n = 0;
	static const char *const SYS[] = { "/usr", "/bin", "/sbin", "/lib", "/lib32", "/lib64", "/libx32", "/opt", "/etc", NULL };
	for (int i = 0; SYS[i]; i++) wc_add(w, SYS[i], WC_X);
	static const char *const RO[] = { "/var", "/run", "/sys", "/proc", NULL };
	for (int i = 0; RO[i]; i++) wc_add(w, RO[i], CF_R);
	wc_add(w, "/dev", WC_DEV);
	wc_add(w, "/dev/shm", WC_TMP);
	wc_add(w, "/tmp", WC_TMP);
	wc_add(w, "/var/tmp", WC_TMP);
	char p[WC_PATH + 64];
	snprintf(p, sizeof p, "/run/user/%u", uid); wc_add(w, p, WC_TMP);
	/* Wine's own places in the account's folder: what it downloads (Gecko, Mono), the font cache, the launchers and icons it
	   makes for what is installed (only Wine's own folder of launchers: one written beside the account's would start outside) */
	static const char *const HW[] = { ".cache/wine", ".cache/fontconfig", ".local/share/applications/wine", ".local/share/icons",
		".local/share/desktop-directories", NULL };
	for (int i = 0; HW[i]; i++) { snprintf(p, sizeof p, "%s/%s", home, HW[i]); wc_add(w, p, CF_W); }
	static const char *const HR[] = { ".fonts", ".local/share/fonts", ".config/fontconfig", NULL };
	for (int i = 0; HR[i]; i++) { snprintf(p, sizeof p, "%s/%s", home, HR[i]); wc_add(w, p, CF_R); }
	w->pin = w->n;
	wc_add(w, prefix, CF_W);
	for (int i = 0; i < n; i++) if (!strcmp(e[i].prefix, prefix)) wc_add(w, e[i].path, e[i].mode == 'w' ? CF_W : CF_R);
	/* the mark: FNV-1a over every rule (path and what it gives), in order */
	uint64_t h = 1469598103934665603ULL;
	for (int i = 0; i < w->n; i++) {
		char b[WC_PATH + 96]; int k = snprintf(b, sizeof b, "%s=%llx;", w->s[i], (unsigned long long)w->r[i].access);
		for (int j = 0; j < k && j < (int)sizeof b; j++) { h ^= (unsigned char)b[j]; h *= 1099511628211ULL; }
	}
	snprintf(w->cage, sizeof w->cage, "%016llx", (unsigned long long)h);
}
/* every rule from index `from` on (the Wine folder and the list's folders: places a program inside the walls could have
   changed since) pinned: the folder is opened, and taken only if what was opened is the very path named, with no link on the
   way (a folder of the list swapped for a link to ~/.ssh is not followed); the rule then names that open descriptor
   (/proc/self/fd/N), so nothing can change between the check and the walls. A rule that does not hold is dropped, and said
   in `said` (its paths, comma separated). The descriptors are closed at exec (O_CLOEXEC); the walls are up by then. */
WC_FN int wc_pin(struct wc_walls *w, int from, char *said, size_t sn)
{
	int k = from, dropped = 0; if (said && sn) said[0] = 0;
	for (int i = from; i < w->n; i++) {
		int fd = open(w->s[i], O_PATH | O_CLOEXEC);
		char lp[64], real[WC_PATH + 64]; ssize_t r = -1;
		if (fd >= 0) { snprintf(lp, sizeof lp, "/proc/self/fd/%d", fd); r = readlink(lp, real, sizeof real - 1); }
		if (r > 0) real[r] = 0;
		if (fd < 0 || r <= 0 || strcmp(real, w->s[i])) {
			if (fd >= 0) close(fd);
			if (said && sn && fd >= 0) { size_t l = strlen(said); snprintf(said + l, sn - l, "%s%s", l ? ", " : "", w->s[i]); }
			dropped += fd >= 0; continue;
		}
		snprintf(w->s[k], sizeof w->s[0], "%s", lp); w->r[k].path = w->s[k]; w->r[k].access = w->r[i].access; k++;
	}
	w->n = k;
	return dropped;
}
/* the folders Wine needs made before the walls go up (a rule for a missing folder is skipped, and the account's folder
   itself is outside the walls, so nothing could make them afterwards) */
WC_FN void wc_make_dirs(const char *home, const char *prefix)
{
	static const char *const D[] = { ".cache", ".cache/wine", ".cache/fontconfig", ".local", ".local/share", ".local/share/applications",
		".local/share/applications/wine", ".local/share/icons", ".local/share/desktop-directories", NULL };
	char p[WC_PATH + 64];
	for (int i = 0; D[i]; i++) { snprintf(p, sizeof p, "%s/%s", home, D[i]); mkdir(p, 0755); }
	mkdir(prefix, 0755);
}

/* ---------- the Desktop of Windows programs (1.6.5, docs/plan-1.6.5.md Part 29, item 6) ----------
   Wine makes drive_c/users/NAME/Desktop a link to the account's Desktop, which is outside the walls: an installer's shortcut
   there was refused (0x80070005) and its setup showed an error. It is a folder of Wine's own instead, in the Wine folder, so the
   account's Desktop stays closed (a launcher written there would start outside the walls). Run INSIDE the walls, after
   cf_landlock: what a program made of its Wine folder (a link where a folder should be) can lead it nowhere else, and no
   link in it is followed but the C: drive's own.
   Only the link goes: a file saved through it earlier is in the account's Desktop, where it was. A link that leads somewhere
   the walls let programs write (inside the Wine folder, or a folder picked to write) is somebody's choice, and stays.
   Wine makes its link only where there is no Desktop at all (shell32's SHGetFolderPath), so a folder made before Wine first runs
   stays one; should a program delete it and Wine link it again, the next start puts it right.
   Returns how many links became folders (0: nothing to do), or -1 when one could not (the link is put back, errno says why). */
WC_FN int wc_desk_stays(int dir, const char *udir, const char *prefix, const struct wc_ent *e, int n)
{
	char t[WC_PATH], full[PATH_MAX], real[PATH_MAX];
	ssize_t r = readlinkat(dir, "Desktop", t, sizeof t - 1); if (r <= 0) return 0;
	t[r] = 0;
	snprintf(full, sizeof full, "%s/Desktop", udir);
	if (!realpath(full, real)) {   /* (a drive not plugged in: by its name) */
		if (!wc_clean(t)) return 0;
		snprintf(real, sizeof real, "%s", t);
	}
	if (wc_under(real, prefix)) return 1;
	for (int i = 0; i < n; i++) if (e[i].mode == 'w' && !strcmp(e[i].prefix, prefix) && wc_under(real, e[i].path)) return 1;
	return 0;
}
/* one user's Desktop (dir: users/NAME, open; udir: its path). make: made when there is none */
WC_FN int wc_desk_one(int dir, const char *udir, const char *prefix, const struct wc_ent *e, int n, int make)
{
	struct stat st; int was = 0; char t[WC_PATH] = "";
	if (fstatat(dir, "Desktop", &st, AT_SYMLINK_NOFOLLOW)) {
		if (errno != ENOENT || !make) return 0;
	} else if (S_ISLNK(st.st_mode)) {
		if (wc_desk_stays(dir, udir, prefix, e, n)) return 0;
		ssize_t r = readlinkat(dir, "Desktop", t, sizeof t - 1); if (r <= 0 || r >= (ssize_t)sizeof t - 1) return -1;
		t[r] = 0;
		if (unlinkat(dir, "Desktop", 0)) return -1;
		was = 1;
	} else if (!S_ISDIR(st.st_mode)) return 0;
	if ((was || make) && mkdirat(dir, "Desktop", 0755) && errno != EEXIST) {
		int k = errno; if (was && symlinkat(t, dir, "Desktop")) k = errno;
		errno = k; return -1;
	}
	return was;
}
/* user: Wine's name for the account (its Linux name); its Desktop is made in a Wine folder not set up yet too */
WC_FN int wc_desktop(const char *prefix, const char *user, const struct wc_ent *e, int n)
{
	static const char *const UP[] = { "drive_c", "users", NULL };
	char path[PATH_MAX]; int got = 0, bad = 0, k = 0;
	int at = open(prefix, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (at < 0) return -1;
	snprintf(path, sizeof path, "%s", prefix);
	for (int i = 0; UP[i]; i++) {
		if (mkdirat(at, UP[i], 0755) && errno != EEXIST) { k = errno; close(at); errno = k; return -1; }
		/* (a C: drive moved elsewhere by a link of the person's is followed: to a folder the walls give, or refused by them) */
		int nx = openat(at, UP[i], O_RDONLY | O_DIRECTORY | O_CLOEXEC | (i ? O_NOFOLLOW : 0)); k = errno; close(at);
		if (nx < 0) { errno = k; return -1; }
		at = nx; size_t l = strlen(path); snprintf(path + l, sizeof path - l, "/%s", UP[i]);
	}
	if (mkdirat(at, user, 0755) && errno != EEXIST) { bad = 1; k = errno; }
	DIR *d = fdopendir(at); if (!d) { k = errno; close(at); errno = k; return -1; }
	struct dirent *de;
	while ((de = readdir(d))) {
		if (de->d_name[0] == '.' || !strcasecmp(de->d_name, "Public")) continue;   /* (Public's Desktop is Wine's own already) */
		int u = openat(dirfd(d), de->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (u < 0) continue;
		char up[PATH_MAX]; int m = snprintf(up, sizeof up, "%s/%s", path, de->d_name);
		int r = m > 0 && m < (int)sizeof up - 16 ? wc_desk_one(u, up, prefix, e, n, !strcmp(de->d_name, user)) : 0;
		if (r < 0) { bad = 1; k = errno; } else got += r;
		close(u);
	}
	closedir(d);
	if (bad) { errno = k; return -1; }
	return got;
}

/* ---------- a server already running for the folder ---------- */
/* a wineserver of this user (uid as this process sees it) serving prefix: 1 and its mark in cage (empty: none) and pid,
   0 none. proc: "/proc" (a test gives its own). home: for a server whose environment names no WINEPREFIX (~/.wine) */
WC_FN int wc_server(const char *proc, uid_t uid, const char *home, const char *prefix, char *cage, size_t cn, pid_t *pid)
{
	DIR *d = opendir(proc); if (!d) return 0;
	struct dirent *de; int found = 0;
	while (!found && (de = readdir(d))) {
		if (!isdigit((unsigned char)de->d_name[0])) continue;
		char p[600], b[64]; snprintf(p, sizeof p, "%s/%s/comm", proc, de->d_name);
		FILE *f = fopen(p, "re"); if (!f) continue;
		size_t k = fread(b, 1, sizeof b - 1, f); fclose(f); b[k] = 0; b[strcspn(b, "\n")] = 0;
		if (strcmp(b, "wineserver") && strcmp(b, "wineserver64")) continue;
		snprintf(p, sizeof p, "%s/%s", proc, de->d_name);
		struct stat st; if (stat(p, &st) || st.st_uid != uid) continue;
		snprintf(p, sizeof p, "%s/%s/environ", proc, de->d_name);
		int fd = open(p, O_RDONLY | O_CLOEXEC); if (fd < 0) continue;
		static char env[65536]; ssize_t r = read(fd, env, sizeof env - 1); close(fd); if (r < 0) continue; env[r] = 0;
		char pre[WC_PATH]; snprintf(pre, sizeof pre, "%s/.wine", home); const char *mk = "";
		for (char *s = env; s < env + r; s += strlen(s) + 1) {
			if (!strncmp(s, "WINEPREFIX=", 11)) { snprintf(pre, sizeof pre, "%s", s + 11); size_t l = strlen(pre); while (l > 1 && pre[l - 1] == '/') pre[--l] = 0; }
			else if (!strncmp(s, WC_ENV "=", sizeof WC_ENV)) mk = s + sizeof WC_ENV;
		}
		if (strcmp(pre, prefix)) continue;
		snprintf(cage, cn, "%s", mk); if (pid) *pid = (pid_t)atoi(de->d_name); found = 1;
	}
	closedir(d);
	return found;
}
#endif
