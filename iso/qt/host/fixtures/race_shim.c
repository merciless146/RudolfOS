/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 7; xlost165_t.sh): another program takes a name between rudolfd's look and its rename. Preloaded: the first
   lstat of RACE_AT finds nothing, as it is, and the file is there right after it. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
int lstat(const char *p, struct stat *st)
{
	static int (*real)(const char *, struct stat *); static int done;
	if (!real) real = (int (*)(const char *, struct stat *))dlsym(RTLD_NEXT, "lstat");
	int r = real(p, st); const char *at = getenv("RACE_AT");
	if (r && at && !done && !strcmp(p, at)) { int e = errno, f = open(at, O_WRONLY | O_CREAT | O_EXCL, 0644); if (f >= 0) { if (write(f, "another program's", 17)) {} close(f); done = 1; } errno = e; }
	return r;
}
