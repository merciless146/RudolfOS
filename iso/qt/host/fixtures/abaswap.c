/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): for fshid165_t.sh, loaded before libc (LD_PRELOAD). A program of the account's that changes a name
 * between rudolfd's check and its use, at the very moment wanted: the thing at ABA_NAME (looked at with fstatat) and ABA_OTHER beside it change
 * places. ABA_WHEN=early: right after ABA_NAME was first looked at, and back once the folder there has been looked through (closedir); late: once
 * it has been looked through. ABA_FILL=1 (with late): once it was moved, a new folder has its name, so it cannot be moved back. gcc -shared -fPIC -o aba.so abaswap.c */
#define _GNU_SOURCE
#include <dirent.h>
#include <dlfcn.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
static int state, at = -1;
static void swap(void) { if (renameat2(at, getenv("ABA_NAME"), at, getenv("ABA_OTHER"), RENAME_EXCHANGE)) perror("abaswap"); }
static int early(void) { const char *w = getenv("ABA_WHEN"); return w && !strcmp(w, "early"); }
int fstatat(int d, const char *n, struct stat *st, int fl)
{
	static int (*real)(int, const char *, struct stat *, int); if (!real) real = dlsym(RTLD_NEXT, "fstatat");
	int r = real(d, n, st, fl); const char *w = getenv("ABA_NAME");
	if (!state && !r && w && !strcmp(n, w)) { state = 1; at = fcntl(d, F_DUPFD_CLOEXEC, 100); if (early()) swap(); }
	else if (state == 2 && getenv("ABA_FILL") && w && !strcmp(n, w)) { state = 3; if (mkdirat(at, n, 0755)) perror("abaswap"); }
	return r;
}
int closedir(DIR *x)
{
	static int (*real)(DIR *); if (!real) real = dlsym(RTLD_NEXT, "closedir");
	int r = real(x); if (state == 1) { state = 2; swap(); } return r;
}
