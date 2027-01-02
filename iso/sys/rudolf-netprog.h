/*
 * rudolf-netprog.h - what a confined program that talks HTTPS to somebody else's server is made of (Rudolf OS 1.6.5, docs/plan-1.6.5.md
 * Part 14, item 1b). Moved out of rudolf-davfs.c as it was (1.6.4 Part 20, item 8), so rudolf-davfs and rudolf-oauth share one copy:
 *   - libcurl, loaded before the confinement: HTTPS only, the certificate checked against the system's authorities, TLS 1.2 or newer, no
 *     redirect followed, no proxy;
 *   - a JSON string's reader (bounded);
 *   - the confinement, for good: Landlock (the name service's files, TCP to one port and DNS's), seccomp (a list of calls), no capabilities.
 * Header only. Before it is included the program has die(), `quitting`, and defines NP_NAME (its name in its errors), NP_AGENT (its name to
 * servers); NP_CALLS (calls it needs besides), NP_TEST_CA (a test build's variable for its own authority) and NP_ROOT_OK (a test build) may be.
 * NP_NO_HTTP: no libcurl and no JSON here, the confinement alone (1.6.5 Part 12: rudolf-mail speaks IMAP and SMTP, to two ports: confine_ports).
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_NETPROG_H
#define RUDOLF_NETPROG_H
#include <ctype.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <netinet/in.h>
#include <linux/netlink.h>
#include <sys/ioctl.h>
#include "rudolf-confine.h"

#ifndef NP_NO_HTTP
/* ---------------------------------------------------------------- HTTP (libcurl, loaded before the confinement) */
typedef void CURL; struct curl_slist;
struct curl_blob { void *data; size_t len; unsigned int flags; };
static struct {
	void *h;
	int (*global_init)(long); CURL *(*init)(void); int (*setopt)(CURL *, int, ...); int (*perform)(CURL *); int (*getinfo)(CURL *, int, ...);
	void (*reset)(CURL *); const char *(*strerror)(int); struct curl_slist *(*sl_append)(struct curl_slist *, const char *); void (*sl_free)(struct curl_slist *);
} C;
/* (curl.h's numbers: the base layer has the library, not its headers) */
enum { O_WRITEDATA = 10001, O_URL = 10002, O_PROXY = 10004, O_RANGE = 10007, O_READDATA = 10009, O_WRITEFUNCTION = 20011, O_READFUNCTION = 20012,
	O_POSTFIELDS = 10015, O_USERAGENT = 10018, O_LOW_SPEED_LIMIT = 19, O_LOW_SPEED_TIME = 20, O_HTTPHEADER = 10023, O_HEADERDATA = 10029, O_SSLVERSION = 32,
	O_CUSTOMREQUEST = 10036, O_NOPROGRESS = 43, O_NOBODY = 44, O_UPLOAD = 46, O_FOLLOWLOCATION = 52, O_XFERINFODATA = 10057, O_CAINFO = 10065, O_CONNECTTIMEOUT = 78,
	O_HEADERFUNCTION = 20079, O_HTTPGET = 80, O_CAPATH = 10097, O_NOSIGNAL = 99, O_HTTPAUTH = 107, O_INFILESIZE_LARGE = 30115, O_POSTFIELDSIZE_LARGE = 30120,
	O_USERNAME = 10173, O_PASSWORD = 10174, O_NOPROXY = 10177, O_TCP_KEEPALIVE = 213, O_XFERINFOFUNCTION = 20219, O_CAINFO_BLOB = 40309, O_PROTOCOLS_STR = 10318,
	O_REDIR_PROTOCOLS_STR = 10319, I_RESPONSE_CODE = 0x200002 };
#define CA_FILE "/etc/ssl/certs/ca-certificates.crt"
static char *CA; static size_t CAN;   /* (the authorities, read before the confinement) */
static CURL *H;
static int curl_up(void)
{
	if (C.h) return 1;
	if (!(C.h = dlopen("libcurl.so.4", RTLD_NOW))) return 0;
	C.global_init = dlsym(C.h, "curl_global_init"); C.init = dlsym(C.h, "curl_easy_init"); C.setopt = dlsym(C.h, "curl_easy_setopt");
	C.perform = dlsym(C.h, "curl_easy_perform"); C.getinfo = dlsym(C.h, "curl_easy_getinfo"); C.reset = dlsym(C.h, "curl_easy_reset");
	C.strerror = dlsym(C.h, "curl_easy_strerror"); C.sl_append = dlsym(C.h, "curl_slist_append"); C.sl_free = dlsym(C.h, "curl_slist_free_all");
	if (!C.global_init || !C.init || !C.setopt || !C.perform || !C.getinfo || !C.reset || !C.sl_append || !C.sl_free || C.global_init(3L /* ALL */)) { C.h = NULL; return 0; }
	const char *ca = CA_FILE;
#ifdef NP_TEST_CA
	if (getenv(NP_TEST_CA)) ca = getenv(NP_TEST_CA);   /* (the host test's own authority) */
#endif
	int f = open(ca, O_RDONLY | O_CLOEXEC); struct stat st;
	if (f >= 0 && !fstat(f, &st) && st.st_size > 0 && st.st_size < (16 << 20) && (CA = malloc((size_t)st.st_size))) { ssize_t r = read(f, CA, (size_t)st.st_size); CAN = r > 0 ? (size_t)r : 0; }
	if (f >= 0) close(f);
	if (!CAN) die("no certificate authorities (%s)", ca);
	if (!(H = C.init())) return 0;
	return 1;
}
/* what a request sends and takes */
typedef struct { char *b; size_t n, c, max; int over; } mem;
typedef struct { int fd; uint64_t n, max; } way;   /* (a file on its way: counted, so a server that sends more than it said fills nothing) */
typedef struct { mem *m; way *w; int stop_at; size_t skip; } sink;
static int mem_add(mem *m, const void *p, size_t n)
{
	if (m->n + n > m->max) { m->over = 1; return -1; }
	if (m->n + n + 1 > m->c) { size_t c = (m->n + n + 1) * 2; if (c > m->max + 1) c = m->max + 1; char *b = realloc(m->b, c); if (!b) return -1; m->b = b; m->c = c; }
	memcpy(m->b + m->n, p, n); m->n += n; m->b[m->n] = 0; return 0;
}
static int way_write(way *w, const void *p, size_t n)
{
	const char *c = p;
	if (w->n + n > w->max) return -1;
	while (n) { ssize_t k = write(w->fd, c, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return -1; c += k; n -= (size_t)k; w->n += (uint64_t)k; }
	return 0;
}
static size_t wcb(char *p, size_t s, size_t n, void *u)
{
	sink *k = u; size_t l = s * n;
	if (k->m) return mem_add(k->m, p, l) ? 0 : l;
	if (k->w) return way_write(k->w, p, l) ? 0 : l;
	return l;
}
typedef struct { int fd; uint64_t off, size; } src;
static size_t rcb(char *p, size_t s, size_t n, void *u)
{
	src *r = u; size_t want = s * n; if (r->off >= r->size) return 0;
	if ((uint64_t)want > r->size - r->off) want = (size_t)(r->size - r->off);
	ssize_t k; do k = pread(r->fd, p, want, (off_t)r->off); while (k < 0 && errno == EINTR);
	if (k <= 0) return 0x10000000;   /* (CURL_READFUNC_ABORT) */
	r->off += (uint64_t)k; return (size_t)k;
}
static int xcb(void *u, long long a, long long b, long long c, long long d) { (void)u; (void)a; (void)b; (void)c; (void)d; return quitting ? 1 : 0; }
static char NETERR[200]; static int NETCODE; static volatile int net_bad;   /* (a request that reached nothing: the watcher asks again at once) */
/* one request to URL (the address whole, already made safe). user/pass: Basic sign-in, NULL for none. Returns the HTTP status, or 0
   when the server was not reached (NETERR, NETCODE: curl's error). The connection is kept for the next */
typedef struct { const char *method, *url, *user, *pass, *range; struct curl_slist *hd; const char *body; size_t blen; src *up; mem *m; way *w; long timeout; } hreq;
static long http(hreq *q)
{
	if (!H) { snprintf(NETERR, sizeof NETERR, "libcurl is missing"); NETCODE = -1; return 0; }
	C.reset(H); NETERR[0] = 0; NETCODE = 0;
	sink k = { q->m, q->w, 0, 0 };
	C.setopt(H, O_URL, q->url); C.setopt(H, O_PROXY, ""); C.setopt(H, O_NOPROXY, "*");
	C.setopt(H, O_PROTOCOLS_STR, "https"); C.setopt(H, O_REDIR_PROTOCOLS_STR, "https"); C.setopt(H, O_FOLLOWLOCATION, 0L);
	C.setopt(H, O_SSLVERSION, 6L /* TLS 1.2 or newer */); C.setopt(H, O_CAPATH, (char *)NULL);
	struct curl_blob ca = { CA, CAN, 0 }; if (C.setopt(H, O_CAINFO_BLOB, &ca)) { snprintf(NETERR, sizeof NETERR, "this libcurl cannot be given its authorities"); NETCODE = -1; return 0; }
	C.setopt(H, O_NOSIGNAL, 1L); C.setopt(H, O_TCP_KEEPALIVE, 1L); C.setopt(H, O_CONNECTTIMEOUT, 20L); C.setopt(H, O_LOW_SPEED_LIMIT, 1L); C.setopt(H, O_LOW_SPEED_TIME, 60L);
	if (q->timeout) C.setopt(H, 13 /* TIMEOUT */, q->timeout);
	C.setopt(H, O_NOPROGRESS, 0L); C.setopt(H, O_XFERINFOFUNCTION, xcb);
	C.setopt(H, O_USERAGENT, NP_AGENT);
	C.setopt(H, O_WRITEFUNCTION, wcb); C.setopt(H, O_WRITEDATA, &k);
	if (q->user) { C.setopt(H, O_HTTPAUTH, 1L /* Basic */); C.setopt(H, O_USERNAME, q->user); C.setopt(H, O_PASSWORD, q->pass ? q->pass : ""); }
	if (q->hd) C.setopt(H, O_HTTPHEADER, q->hd);
	if (q->range) C.setopt(H, O_RANGE, q->range);
	if (q->up) { C.setopt(H, O_UPLOAD, 1L); C.setopt(H, O_READFUNCTION, rcb); C.setopt(H, O_READDATA, q->up); C.setopt(H, O_INFILESIZE_LARGE, (long long)q->up->size); }
	else if (q->body) { C.setopt(H, O_POSTFIELDS, q->body); C.setopt(H, O_POSTFIELDSIZE_LARGE, (long long)q->blen); }
	if (strcmp(q->method, q->up ? "PUT" : q->body && !strcmp(q->method, "POST") ? "POST" : "GET")) C.setopt(H, O_CUSTOMREQUEST, q->method);
	if (!strcmp(q->method, "HEAD")) C.setopt(H, O_NOBODY, 1L);
	int r = C.perform(H); long code = 0; C.getinfo(H, I_RESPONSE_CODE, &code);
	if (q->user) { C.setopt(H, O_PASSWORD, ""); }
	if (r && !(r == 23 && code)) { NETCODE = r; snprintf(NETERR, sizeof NETERR, "%s", C.strerror ? C.strerror(r) : "the network failed"); if (!code && r != 42 /* (aborted: quitting) */) net_bad = 1; return code; }
	return code;
}
/* curl's error as a word the page knows */
static const char *net_why(void)
{
	switch (NETCODE) {
	case 6: return "name";                                 /* (couldn't resolve host) */
	case 7: case 28: case 52: case 55: case 56: return "noanswer";   /* (couldn't connect, timed out, nothing answered, send or receive failed) */
	case 35: case 51: case 53: case 54: case 58: case 59: case 60: case 64: case 66: case 77: case 80: case 82: case 83: case 90: case 91: return "certificate";
	case 1: return "http";                                 /* (unsupported protocol: not https) */
	default: return "proto";
	}
}

/* ---------------------------------------------------------------- JSON */
/* a JSON string at *c (its opening quote) decoded into o (at most on-1 bytes; longer, a zero or a lone surrogate: -1); *c moved past it */
static int jstr_read(const char **c, char *o, size_t on)
{
	const char *x = *c; size_t k = 0; int bad = 0; if (*x != '"') return -1; x++;
	while (*x && *x != '"') {
		unsigned v = (unsigned char)*x++;
		if (v == '\\') {
			char e = *x++; if (!e) return -1;
			if (e == 'u') {
				for (int i = 0; i < 4; i++) if (!isxdigit((unsigned char)x[i])) return -1;
				char h[5] = { x[0], x[1], x[2], x[3], 0 }; v = (unsigned)strtoul(h, NULL, 16); x += 4;
				if (v >= 0xd800 && v < 0xdc00 && x[0] == '\\' && x[1] == 'u' && isxdigit((unsigned char)x[2]) && isxdigit((unsigned char)x[3]) && isxdigit((unsigned char)x[4]) && isxdigit((unsigned char)x[5])) {
					char h2[5] = { x[2], x[3], x[4], x[5], 0 }; unsigned lo = (unsigned)strtoul(h2, NULL, 16);
					if (lo >= 0xdc00 && lo < 0xe000) { v = 0x10000 + ((v - 0xd800) << 10) + (lo - 0xdc00); x += 6; }
				}
				if (!v || (v >= 0xd800 && v < 0xe000)) bad = 1;
				unsigned char u[4]; int ul = v < 0x80 ? (u[0] = (unsigned char)v, 1) : v < 0x800 ? (u[0] = (unsigned char)(0xc0 | v >> 6), u[1] = (unsigned char)(0x80 | (v & 63)), 2)
					: v < 0x10000 ? (u[0] = (unsigned char)(0xe0 | v >> 12), u[1] = (unsigned char)(0x80 | ((v >> 6) & 63)), u[2] = (unsigned char)(0x80 | (v & 63)), 3)
					: (u[0] = (unsigned char)(0xf0 | v >> 18), u[1] = (unsigned char)(0x80 | ((v >> 12) & 63)), u[2] = (unsigned char)(0x80 | ((v >> 6) & 63)), u[3] = (unsigned char)(0x80 | (v & 63)), 4);
				for (int i = 0; i < ul; i++) { if (k + 1 < on) o[k] = (char)u[i]; k++; }
				continue;
			}
			v = e == 'n' ? '\n' : e == 't' ? '\t' : e == 'r' ? '\r' : e == 'b' ? '\b' : e == 'f' ? '\f' : (unsigned char)e;
		}
		if (k + 1 < on) o[k] = (char)v;
		k++;
	}
	if (*x != '"') return -1;
	*c = x + 1; if (on) o[k < on ? k : on - 1] = 0;
	return bad || k >= on ? -1 : 0;
}
#endif   /* (NP_NO_HTTP) */
/* ---------------------------------------------------------------- the confinement */
#ifndef __NR_clone3
#define __NR_clone3 435
#endif
#ifndef __NR_rseq
#define __NR_rseq 334
#endif
#define SC_NR offsetof(struct seccomp_data, nr)
#define SC_ARG(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (little-endian: the low 32 bits) */
static const int CALLS_OK[] = {
	__NR_read, __NR_write, __NR_readv, __NR_writev, __NR_pread64, __NR_pwrite64, __NR_lseek, __NR_close, __NR_fstat, __NR_newfstatat, __NR_statx,
	__NR_openat, __NR_readlinkat, __NR_getdents64, __NR_faccessat, __NR_faccessat2, __NR_statfs, __NR_fstatfs, __NR_ftruncate, __NR_fcntl, __NR_dup, __NR_dup3,
	__NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_set_robust_list, __NR_rseq, __NR_exit, __NR_exit_group, __NR_restart_syscall,
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_rt_sigaction, __NR_sigaltstack, __NR_clock_gettime, __NR_clock_getres, __NR_clock_nanosleep, __NR_nanosleep, __NR_gettimeofday,
	__NR_getrandom, __NR_gettid, __NR_getpid, __NR_getuid, __NR_geteuid, __NR_getgid, __NR_getegid, __NR_sched_yield, __NR_sched_getaffinity, __NR_uname, __NR_sysinfo,
	__NR_ppoll, __NR_pselect6, __NR_epoll_create1, __NR_epoll_ctl, __NR_epoll_pwait, __NR_eventfd2, __NR_timerfd_create, __NR_timerfd_settime, __NR_pipe2,
	/* (the network: which addresses, Landlock; the internet's and the name service's sockets only, below) */
	__NR_sendmsg, __NR_recvmsg, __NR_sendto, __NR_recvfrom, __NR_sendmmsg, __NR_recvmmsg, __NR_connect, __NR_bind, __NR_setsockopt, __NR_getsockopt, __NR_getsockname,
	__NR_getpeername, __NR_shutdown,
#ifdef NP_CALLS
	NP_CALLS   /* (what the one program needs besides) */
#endif
#ifdef __NR_open   /* (x86-64's older names for the same) */
	__NR_open, __NR_stat, __NR_lstat, __NR_access, __NR_readlink, __NR_poll, __NR_select, __NR_epoll_wait, __NR_dup2, __NR_pipe, __NR_time,
#endif
};
static int seccomp_install(void)
{
	struct sock_filter p[300]; int k = 0;
	const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(op, v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | (op) | BPF_K, v, t, f))
#define RET(v) ST(BPF_RET | BPF_K, v)
#define LD(o) ST(BPF_LD | BPF_W | BPF_ABS, o)
	LD(offsetof(struct seccomp_data, arch)); JMP(BPF_JEQ, CF_ARCH, 1, 0); RET(SECCOMP_RET_KILL_PROCESS);
	LD(SC_NR);
#ifdef __x86_64__
	JMP(BPF_JGE, CF_X32_BIT, 0, 1); RET(NO);
#endif
	for (size_t i = 0; i < sizeof CALLS_OK / sizeof *CALLS_OK; i++) { JMP(BPF_JEQ, (uint32_t)CALLS_OK[i], 0, 1); RET(SECCOMP_RET_ALLOW); }
	/* a thread, never a process (clone3: the filter before this one says it is not there) */
	JMP(BPF_JEQ, __NR_clone3, 0, 1); RET(SECCOMP_RET_ALLOW);
	JMP(BPF_JEQ, __NR_clone, 0, 4); LD(SC_ARG(0)); JMP(BPF_JSET, 0x00010000u /* CLONE_THREAD */, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* memory: never executable */
	JMP(BPF_JEQ, __NR_mmap, 1, 0); JMP(BPF_JEQ, __NR_mprotect, 0, 4); LD(SC_ARG(2)); JMP(BPF_JSET, PROT_EXEC, 0, 1); RET(NO); RET(SECCOMP_RET_ALLOW);
	LD(SC_NR);
	/* ioctl: only how much waits to be read, and non-blocking (the name service, the TLS library) */
	JMP(BPF_JEQ, __NR_ioctl, 0, 5); LD(SC_ARG(1)); JMP(BPF_JEQ, FIONREAD, 1, 0); JMP(BPF_JEQ, FIONBIO, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a socket: the internet's (TCP to the cloud, UDP to the name server), and the kernel's routes (the name service asks which
	   addresses this computer has); never a local socket, a raw one or a packet one */
	JMP(BPF_JEQ, __NR_socket, 0, 10); LD(SC_ARG(0)); JMP(BPF_JEQ, AF_INET, 2, 0); JMP(BPF_JEQ, AF_INET6, 1, 0); JMP(BPF_JEQ, AF_NETLINK, 2, 4);
	LD(SC_ARG(1)); ST(BPF_ALU | BPF_AND | BPF_K, 0xff); JMP(BPF_JEQ, SOCK_RAW, 1, 0); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a pair of local sockets (libcurl wakes its resolver's thread with one): nothing can be reached by it */
	JMP(BPF_JEQ, __NR_socketpair, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, AF_UNIX, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* prctl: a thread's name */
	JMP(BPF_JEQ, __NR_prctl, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, PR_SET_NAME, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	LD(SC_NR);
	/* a signal: to itself (a thread cancelled at the end, abort) */
	JMP(BPF_JEQ, __NR_tgkill, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, (uint32_t)getpid(), 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	RET(NO);
#undef ST
#undef JMP
#undef RET
#undef LD
	/* clone3's arguments cannot be read by a filter: it is "not there", and glibc uses clone (in a filter of its own, not logged) */
	struct sock_filter c3[] = { BPF_STMT(BPF_LD | BPF_W | BPF_ABS, SC_NR), BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_clone3, 0, 1), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW) };
	struct sock_fprog f3 = { sizeof c3 / sizeof *c3, c3 }; if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &f3)) return -1;
	struct sock_fprog fp = { (unsigned short)k, p };
	if (!syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp)) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) ? -1 : 0;
}
/* Landlock: the name service's files read, nothing else of the file system; TCP only to the PORTs and DNS's (ABI 4: the kernel's own
   rules for ports; an older kernel: files only, said) */
struct cf_ll_port { uint64_t allowed; uint64_t port; } __attribute__((packed));
static int landlock(const int *port, int np)
{
	int abi = cf_landlock_abi(); if (abi <= 0) return 1;
	uint64_t fs = cf_fs_handled(abi);
	struct cf_ll_ruleset ra = { fs, abi >= 4 ? (CF_NET_BIND | CF_NET_CONNECT) : 0, abi >= 6 ? (CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL) : 0 };
	size_t rsz = abi >= 6 ? sizeof ra : abi >= 4 ? 2 * sizeof(uint64_t) : sizeof(uint64_t);
	int rs = (int)syscall(__NR_landlock_create_ruleset, &ra, rsz, 0); if (rs < 0) return -1;
	static const char *const R[] = { "/etc/hosts", "/etc/resolv.conf", "/etc/nsswitch.conf", "/etc/gai.conf", "/etc/host.conf", NULL };
	for (int i = 0; R[i]; i++) {
		int fd = open(R[i], O_PATH | O_CLOEXEC); if (fd < 0) continue;
		struct stat st; if (fstat(fd, &st) || !S_ISREG(st.st_mode)) { close(fd); continue; }
		struct cf_ll_path pb = { CF_FS_READ_FILE, fd }; int e = (int)syscall(__NR_landlock_add_rule, rs, CF_LL_RULE_PATH, &pb, 0); close(fd);
		if (e) { close(rs); return -1; }
	}
	if (abi >= 4) {
		for (int i = 0; i <= np; i++) { struct cf_ll_port pr = { CF_NET_CONNECT, i < np ? (uint64_t)port[i] : 53 }; if (syscall(__NR_landlock_add_rule, rs, 2 /* LANDLOCK_RULE_NET_PORT */, &pr, 0)) { close(rs); return -1; } }
	}
	int rc = (int)syscall(__NR_landlock_restrict_self, rs, 0); int e = errno; close(rs); errno = e;
	return rc ? -1 : abi >= 4 ? 0 : 2;
}
static void confine_ports(const int *port, int np)
{
	struct rlimit z = { 0, 0 }, mem = { 1536ULL << 20, 1536ULL << 20 }, files = { 256, 256 };
	setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("could not confine itself (no_new_privs: %s)", strerror(errno));
#ifndef NP_ROOT_OK
	if (!geteuid()) die("refusing to talk to the network as root (its starter gives it a user of its own)");
#endif
	cf_caps_bound(0); cf_caps(0);
	int ll = landlock(port, np);
	if (ll < 0) die("could not confine itself (Landlock: %s)", strerror(errno));
	if (ll == 1) fprintf(stderr, NP_NAME ": this kernel has no Landlock: confined by seccomp alone\n");
	if (ll == 2) fprintf(stderr, NP_NAME ": this kernel's Landlock has no network rules: any TCP port may be reached\n");
	if (seccomp_install()) die("could not confine itself (seccomp: %s)", strerror(errno));
}
static __attribute__((unused)) void confine(int port) { confine_ports(&port, 1); }
#endif
