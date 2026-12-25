/* For btexit164_t.sh: a Bluetooth management socket where the kernel has none (a test runner): one that takes what is written and never answers. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <sys/socket.h>
#ifndef AF_BLUETOOTH
#define AF_BLUETOOTH 31
#endif
int socket(int d, int t, int p)
{
	static int (*real)(int, int, int); if (!real) real = dlsym(RTLD_NEXT, "socket");
	int s[2]; if (d != AF_BLUETOOTH) return real(d, t, p);
	return socketpair(AF_UNIX, SOCK_DGRAM | (t & (SOCK_CLOEXEC | SOCK_NONBLOCK)), 0, s) ? -1 : s[0];
}
int bind(int f, const struct sockaddr *a, socklen_t l)
{
	static int (*real)(int, const struct sockaddr *, socklen_t); if (!real) real = dlsym(RTLD_NEXT, "bind");
	return a->sa_family == AF_BLUETOOTH ? 0 : real(f, a, l);
}
