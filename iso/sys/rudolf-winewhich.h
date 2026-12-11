/*
 * rudolf-winewhich.h - which Wine is in use in Rudolf OS's Debian, and Rudolf OS's fixes in it (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 9, item 5). Header only (static functions), included by rudolf-debian.c, whose  status  prints
 * these lines for Settings › Apps › Linux and Install Wine (rudolfd's debian/status passes every line on as JSON):
 *   winever=VERSION   the Wine installed in Debian (libwine, or else wine64, or else wine: dpkg's own record)
 *   winefrom=rudolf   it is Rudolf OS's own build (a "+rudolf" version: the Library's rudolf-wine), or  debian
 *   rwine=NAME        the installed Library package of Debian packages that holds Wine (rpk's kind "debs": rudolf-wine)
 *   rwver=VERSION     its version (the Wine version it gives Debian)
 *   rwfixes=A<TAB>B   its fixes' lines, as its source/series lists them (the build's iso/wine/patches/series)
 * Debian's record is read as Rudolf OS's root, but with every link kept inside Debian's root (openat2's RESOLVE_IN_ROOT):
 * Debian's root could have put a link anywhere in its own files. The package's lines come from its signed image as rpk
 * mounted it (/pkg/NAME: a debs package holds plain files only, and a disabled or revoked one is not mounted), never from
 * Debian. Nothing here writes anything.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_WINEWHICH_H
#define RUDOLF_WINEWHICH_H
#include <ctype.h>
#include <dirent.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>
#include <linux/openat2.h>
#ifndef SYS_openat2
#define SYS_openat2 437
#endif
#define WW_FN static __attribute__((unused))

/* a version as dpkg writes one (nothing a line of the status could misread) */
WW_FN int ww_version_ok(const char *v)
{
	size_t l = strlen(v); if (!l || l > 100 || !isalnum((unsigned char)v[0])) return 0;
	for (size_t i = 0; i < l; i++) if (!isalnum((unsigned char)v[i]) && !strchr(".+~:-", v[i])) return 0;
	return 1;
}
/* REL in Debian's root (ROOT), its links resolved inside it; a regular file only (a FIFO does not block: O_NONBLOCK) */
WW_FN FILE *ww_open_in(const char *root, const char *rel)
{
	int rfd = open(root, O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (rfd < 0) return NULL;
	struct open_how h; memset(&h, 0, sizeof h);
	h.flags = O_RDONLY | O_CLOEXEC | O_NONBLOCK | O_NOCTTY; h.resolve = RESOLVE_IN_ROOT | RESOLVE_NO_MAGICLINKS;
	int fd = (int)syscall(SYS_openat2, rfd, rel, &h, sizeof h); close(rfd);
	if (fd < 0) return NULL;
	struct stat s; if (fstat(fd, &s) || !S_ISREG(s.st_mode)) { close(fd); return NULL; }
	FILE *f = fdopen(fd, "r"); if (!f) close(fd); return f;
}
/* a field's value, or "" when it does not fit (a cut one is never taken for another) */
WW_FN void ww_field(char *to, size_t n, const char *v) { size_t l = strlen(v); if (l >= n) *to = 0; else memcpy(to, v, l + 1); }
/* the installed Wine's version from dpkg's status (ROOT/var/lib/dpkg/status): libwine's (win32u and the other DLLs, where
   Rudolf OS's fixes are), else wine64's, else wine's; "" when none is installed */
WW_FN void ww_wine_version(const char *root, char *v, size_t n)
{
	static const char *const P[] = {"libwine", "wine64", "wine", NULL};
	*v = 0; FILE *f = ww_open_in(root, "var/lib/dpkg/status"); if (!f) return;
	char l[1024], pk[64] = "", ver[128] = ""; int inst = 0, best = 3, whole = 1;
	for (;;) {
		char *g = fgets(l, sizeof l, f);
		int end = !g || (whole && l[0] == '\n');
		if (end) {
			if (inst && *ver) for (int i = 0; i < best; i++) if (!strcmp(pk, P[i])) { best = i; snprintf(v, n, "%s", ver); break; }
			pk[0] = ver[0] = 0; inst = 0;
			if (!g) break;
			continue;
		}
		size_t k = strlen(l); int was = whole; whole = k && l[k - 1] == '\n';
		if (!was) continue;   /* (the rest of a line longer than the buffer: a description's) */
		l[strcspn(l, "\n")] = 0;
		if (!strncmp(l, "Package: ", 9)) ww_field(pk, sizeof pk, l + 9);
		else if (!strncmp(l, "Status: ", 8)) { size_t s = strlen(l); inst = s > 13 && !strcmp(l + s - 13, " ok installed"); }
		else if (!strncmp(l, "Version: ", 9)) ww_field(ver, sizeof ver, l + 9);
	}
	fclose(f);
	if (!ww_version_ok(v)) *v = 0;
}
/* a file of a mounted package image, never through a link */
WW_FN FILE *ww_open_pkg(const char *mnt, const char *name, const char *file)
{
	char p[512]; if (snprintf(p, sizeof p, "%s/%s/%s", mnt, name, file) >= (int)sizeof p) return NULL;
	int fd = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK); if (fd < 0) return NULL;
	struct stat s; if (fstat(fd, &s) || !S_ISREG(s.st_mode) || s.st_size > 65536) { close(fd); return NULL; }
	FILE *f = fdopen(fd, "r"); if (!f) close(fd); return f;
}
/* a line shown as it is, with anything that is not printable text made a space */
WW_FN void ww_clean(char *s)
{
	for (unsigned char *c = (unsigned char *)s; *c; c++) if (*c < 0x20 || *c == 0x7f) *c = ' ';
	size_t l = strlen(s); while (l && s[l - 1] == ' ') s[--l] = 0;
}
/* the installed debs package (mounted under MNT) that holds Wine: its name, version and fixes' lines (tab between them);
   0 when there is none */
WW_FN int ww_rudolf_pkg(const char *mnt, char *name, size_t nn, char *ver, size_t nv, char *fixes, size_t nf)
{
	*name = *ver = *fixes = 0;
	DIR *d = opendir(mnt); if (!d) return 0;
	struct dirent *e; int found = 0;
	while (!found && (e = readdir(d))) {
		const char *nm = e->d_name; size_t l = strlen(nm);
		if (!l || l > 40 || !islower((unsigned char)nm[0])) continue;
		int ok = 1; for (size_t i = 0; i < l; i++) if (!islower((unsigned char)nm[i]) && !isdigit((unsigned char)nm[i]) && nm[i] != '-' && nm[i] != '_') ok = 0;
		if (!ok) continue;
		FILE *f = ww_open_pkg(mnt, nm, "PKGINFO"); if (!f) continue;
		char l2[1024], kind[32] = "", v[128] = "", debs[600] = "";
		while (fgets(l2, sizeof l2, f)) {
			l2[strcspn(l2, "\n")] = 0; char *eq = strstr(l2, " = "); if (!eq) continue; *eq = 0; const char *val = eq + 3;
			if (!strcmp(l2, "kind")) snprintf(kind, sizeof kind, "%s", val);
			else if (!strcmp(l2, "version")) snprintf(v, sizeof v, "%s", val);
			else if (!strcmp(l2, "debs")) snprintf(debs, sizeof debs, " %s ", val);
		}
		fclose(f);
		if (strcmp(kind, "debs") || !ww_version_ok(v) || !(strstr(debs, " libwine ") || strstr(debs, " wine64 ") || strstr(debs, " wine "))) continue;
		snprintf(name, nn, "%s", nm); snprintf(ver, nv, "%s", v); found = 1;
		FILE *s = ww_open_pkg(mnt, nm, "source/series"); if (!s) continue;
		size_t at = 0; int count = 0;
		while (fgets(l2, sizeof l2, s) && count < 30) {
			if (l2[0] == '#') continue;
			l2[strcspn(l2, "\n")] = 0; char *tab = strchr(l2, '\t'); if (!tab) continue;
			char *t = tab + 1; while (*t == ' ' || *t == '\t') t++;
			if (strlen(t) > 300) t[300] = 0;
			ww_clean(t); if (!*t) continue;
			size_t tl = strlen(t); if (at + tl + 2 > nf) break;
			if (at) fixes[at++] = '\t';
			memcpy(fixes + at, t, tl); at += tl; fixes[at] = 0; count++;
		}
		fclose(s);
	}
	closedir(d);
	return found;
}
/* the status lines above, on F */
WW_FN void ww_status(FILE *f, const char *root, const char *mnt)
{
	char v[128] = ""; if (root) ww_wine_version(root, v, sizeof v);   /* (NULL: Debian is not set up) */
	if (*v) fprintf(f, "winever=%s\nwinefrom=%s\n", v, strstr(v, "+rudolf") ? "rudolf" : "debian");
	char nm[48], rv[128], fx[4096];
	if (ww_rudolf_pkg(mnt, nm, sizeof nm, rv, sizeof rv, fx, sizeof fx)) { fprintf(f, "rwine=%s\nrwver=%s\n", nm, rv); if (*fx) fprintf(f, "rwfixes=%s\n", fx); }
}
#endif
