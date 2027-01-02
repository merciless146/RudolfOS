/* junkmem.c: patch 0003's test: fresh picture memory holds junk, as a graphics card's does (Linux gives programs zeroes, so nothing would show). GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <string.h>
#include <sys/shm.h>
void *shmat(int id, const void *a, int f)
{
	static void *(*real)(int, const void *, int); if (!real) real = (void *(*)(int, const void *, int))dlsym(RTLD_NEXT, "shmat");
	void *p = real(id, a, f); struct shmid_ds d;
	if (p != (void *)-1 && !(f & SHM_RDONLY) && !shmctl(id, IPC_STAT, &d) && d.shm_nattch <= 1) memset(p, 0xb4, d.shm_segsz);
	return p;
}
/* (the software Vulkan driver's memory is a memfd, mapped whole) */
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#include <stdio.h>
void *mmap(void *a, size_t n, int pr, int fl, int fd, off_t o)
{
	static void *(*real)(void *, size_t, int, int, int, off_t); if (!real) real = (void *(*)(void *, size_t, int, int, int, off_t))dlsym(RTLD_NEXT, "mmap");
	void *p = real(a, n, pr, fl, fd, o); char l[64], t[128]; ssize_t k;
	if (p == MAP_FAILED || fd < 0 || n < 65536 || !(pr & PROT_WRITE) || !(fl & MAP_SHARED)) return p;
	snprintf(l, sizeof l, "/proc/self/fd/%d", fd); k = readlink(l, t, sizeof t - 1); if (k < 0) return p; t[k] = 0;
	if (!strncmp(t, "/memfd:", 7)) memset(p, 0xb4, n);
	return p;
}
void *mmap64(void *a, size_t n, int pr, int fl, int fd, off_t o) { return mmap(a, n, pr, fl, fd, o); }
