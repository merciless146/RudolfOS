/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): a Bluetooth socket for a kernel without Bluetooth (btfiles164_t.sh): loaded into obexd
   (LD_PRELOAD), it makes a socket of AF_BLUETOOTH a Unix one, connected to the stand-in device of fixtures/obexpeer.py: L2CAP's to DIR/sdp, RFCOMM's
   to DIR/rfcomm; and the socket that stand-in hands over as BlueZ would is said to come from the device named in DIR/peer.
   DIR is this library's own folder.  gcc -shared -fPIC -o DIR/btsock.so btsock.c -ldl */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
static char dir[200], kind[1024];
static void __attribute__((constructor)) init(void) { Dl_info i; if (dladdr((void *)init, &i)) { snprintf(dir, sizeof dir, "%s", i.dli_fname); char *s = strrchr(dir, '/'); if (s) *s = 0; } }
int socket(int d, int t, int p)
{
	static int (*f)(int, int, int); if (!f) f = dlsym(RTLD_NEXT, "socket");
	if (d != 31) return f(d, t, p);
	int s = f(AF_UNIX, t, 0); if (s >= 0 && s < 1024) kind[s] = p == 0 ? 1 : 2; return s;
}
int bind(int s, const struct sockaddr *a, socklen_t n) { static int (*f)(int, const struct sockaddr *, socklen_t); if (!f) f = dlsym(RTLD_NEXT, "bind"); return a->sa_family == 31 ? 0 : f(s, a, n); }
int connect(int s, const struct sockaddr *a, socklen_t n)
{
	static int (*f)(int, const struct sockaddr *, socklen_t); if (!f) f = dlsym(RTLD_NEXT, "connect");
	if (a->sa_family != 31) return f(s, a, n);
	struct sockaddr_un u = { .sun_family = AF_UNIX }; snprintf(u.sun_path, sizeof u.sun_path, "%.90s/%s", dir, kind[s] == 1 ? "sdp" : "rfcomm");
	int r = f(s, (struct sockaddr *)&u, sizeof u); if (r && (errno == ENOENT || errno == ECONNREFUSED)) errno = EHOSTDOWN; return r;
}
static int isbt(int s) { struct sockaddr_un u; socklen_t n = sizeof u; static int (*f)(int, struct sockaddr *, socklen_t *); if (!f) f = dlsym(RTLD_NEXT, "getpeername"); return s < 1024 && (kind[s] || (!f(s, (struct sockaddr *)&u, &n) && u.sun_family == AF_UNIX && n <= 2)); }
int setsockopt(int s, int l, int o, const void *v, socklen_t n) { static int (*f)(int, int, int, const void *, socklen_t); if (!f) f = dlsym(RTLD_NEXT, "setsockopt"); return l == 274 || l == 6 || l == 18 ? 0 : f(s, l, o, v, n); }
int getsockopt(int s, int l, int o, void *v, socklen_t *n)
{
	static int (*f)(int, int, int, void *, socklen_t *); if (!f) f = dlsym(RTLD_NEXT, "getsockopt");
	if (l == SOL_SOCKET && o == SO_DOMAIN && isbt(s)) { *(int *)v = 31; return 0; }
	if (l == SOL_SOCKET && o == SO_PROTOCOL && isbt(s)) { *(int *)v = kind[s] == 1 ? 0 : 3; return 0; }
	if (l == 274 || l == 6 || l == 18) { memset(v, 0, *n); return 0; }
	return f(s, l, o, v, n);
}
static int addr(struct sockaddr *a, socklen_t *n)
{
	unsigned char m[10] = { 31, 0 }; unsigned b[6] = { 0 }; char p[260]; snprintf(p, sizeof p, "%s/peer", dir); FILE *f = fopen(p, "r");
	if (f) { if (fscanf(f, "%x:%x:%x:%x:%x:%x", &b[5], &b[4], &b[3], &b[2], &b[1], &b[0]) != 6) {} fclose(f); }
	for (int i = 0; i < 6; i++) m[2 + i] = (unsigned char)b[i];
	m[8] = 9; memcpy(a, m, *n < 10 ? *n : 10); return 0;
}
int getpeername(int s, struct sockaddr *a, socklen_t *n) { static int (*f)(int, struct sockaddr *, socklen_t *); if (!f) f = dlsym(RTLD_NEXT, "getpeername"); return *n <= 14 && *n >= 10 && isbt(s) ? addr(a, n) : f(s, a, n); }
int getsockname(int s, struct sockaddr *a, socklen_t *n) { static int (*f)(int, struct sockaddr *, socklen_t *); if (!f) f = dlsym(RTLD_NEXT, "getsockname"); return *n <= 14 && *n >= 10 && isbt(s) ? addr(a, n) : f(s, a, n); }
