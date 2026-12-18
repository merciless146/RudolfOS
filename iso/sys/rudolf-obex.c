/*
 * rudolf-obex - files by Bluetooth: what stands between obexd (BlueZ's OBEX program) and the drives helper (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 20, item 7): /usr/lib/rudolf/rudolf-obex, started only by the drives helper (rudolf-drives-obex.inc), never by hand.
 *
 *   rudolf-obex recv     obexd answers nearby devices that push a file (Object Push); each one is asked about, through the keeper
 *   rudolf-obex send MAC obexd sends the keeper's files to one device, in one connection
 *   rudolf-obex confine-test       what it and obexd are refused, tried (the host test)
 *
 * The keeper (root, the drives helper) has already put this process in a file system of its own (/usr read only, /in or /out: the
 * staging folder, /tmp, the system bus's socket for recv, nothing else: no home, no /proc, no /persist, no other socket), in process
 * and IPC namespaces of its own, as the user "obex" (956), with no capabilities and no_new_privs. Descriptor 4 is a socket to the keeper.
 *
 * obexd talks to its user over a D-Bus session bus. Here that bus is this program itself: a socket in /tmp that only obexd knows, with
 * the few calls of a bus that obexd makes (Hello, RequestName, AddMatch, GetNameOwner) answered here. So no dbus-daemon more, and no
 * account's program can reach obexd, send a file with it or say yes in the account's place: the account's own session bus never has it.
 * When it sends, obexd is given this bus as the system bus too, so it has no way to BlueZ, offers no service and answers nobody.
 *
 * obexd takes a push when its agent answers with an error other than "Rejected", or does not answer for a minute: so every question is
 * answered from here, no later than 55 s, and a No is always that one error.
 *
 * Both are confined before a byte comes from a device: Landlock (obexd: reads /usr, writes the staging folder, starts nothing but itself;
 * this program: no file at all), no TCP, no signal or abstract socket to anything outside, and a list of system calls (obexd: sockets of
 * Bluetooth and of the two buses alone, no new process).
 *
 * The keeper's socket (SOCK_SEQPACKET, a line a message): from here  R ready  |  A MAC SIZE NAME a file is offered (SIZE -1: not said)  |
 * P BYTES on its way  |  C it is whole  |  E WHY it failed  |  X WHY nothing more can be done (and the end); to here  Y PATH take it, there  |
 * N no  |  K stop it  |  F PATH send this one. Fields are separated by tabs.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <poll.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <linux/netlink.h>
#include <dbus/dbus.h>
#include "rudolf-confine.h"
#define CTL 4
#define OBEXD "/usr/libexec/bluetooth/obexd"
#define SVC "org.bluez.obex"
#define ASKMAX 55              /* (obexd's own minute: after it, it takes the file) */
#ifndef AF_BLUETOOTH
#define AF_BLUETOOTH 31
#endif

static void out(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void out(const char *fmt, ...)
{
	char b[1400]; va_list a; va_start(a, fmt); int n = vsnprintf(b, sizeof b, fmt, a); va_end(a);
	if (n < 0) return;
	if ((size_t)n >= sizeof b) n = sizeof b - 1;
	if (send(CTL, b, (size_t)n, MSG_NOSIGNAL) < 0 && errno == EPIPE) _exit(0);   /* (no keeper: nothing to do) */
}
static void die(const char *why) { out("X\t%s", why); _exit(1); }

/* ---------------------------------------------------------------- the confinement */
#ifndef __NR_rseq
#define __NR_rseq 334
#endif
#define COMMON \
	__NR_read, __NR_write, __NR_readv, __NR_writev, __NR_close, __NR_fstat, __NR_newfstatat, __NR_statx, __NR_lseek, __NR_fcntl, \
	__NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_set_robust_list, __NR_rseq, __NR_exit, __NR_exit_group, __NR_restart_syscall, \
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_rt_sigaction, __NR_sigaltstack, __NR_clock_gettime, __NR_clock_nanosleep, __NR_nanosleep, __NR_gettimeofday, \
	__NR_getrandom, __NR_gettid, __NR_getpid, __NR_getppid, __NR_getuid, __NR_geteuid, __NR_getgid, __NR_getegid, __NR_getresuid, __NR_getresgid, __NR_getgroups, \
	__NR_ppoll, __NR_sendto, __NR_sendmsg, __NR_recvmsg, __NR_recvfrom, __NR_getsockopt, __NR_setsockopt, __NR_getsockname, __NR_getpeername, __NR_shutdown, \
	__NR_mmap, __NR_mprotect, __NR_uname, __NR_sysinfo, __NR_sched_getaffinity, __NR_prctl, __NR_openat
static const int CALLS_OWN[] = { COMMON, __NR_accept4, __NR_wait4, __NR_unlinkat,
#ifdef __NR_poll
	__NR_poll, __NR_accept, __NR_unlink, __NR_time,
#endif
};
static const int CALLS_OBEXD[] = { COMMON, __NR_connect, __NR_bind, __NR_execve, __NR_prlimit64, __NR_set_tid_address, __NR_pread64, __NR_eventfd2, __NR_signalfd4,
	__NR_faccessat, __NR_faccessat2, __NR_readlinkat, __NR_getdents64, __NR_mkdirat, __NR_unlinkat, __NR_statfs, __NR_fstatfs, __NR_fsync, __NR_fdatasync, __NR_ftruncate,
	__NR_getcwd, __NR_dup, __NR_dup3, __NR_pipe2, __NR_ioctl, __NR_umask, __NR_sched_yield, __NR_clock_getres, __NR_pselect6,   /* (BlueZ's service-record search waits with it) */
#ifdef __NR_open   /* (x86-64's older names for the same) */
	__NR_open, __NR_stat, __NR_lstat, __NR_access, __NR_readlink, __NR_poll, __NR_dup2, __NR_pipe, __NR_unlink, __NR_mkdir, __NR_time, __NR_arch_prctl, __NR_eventfd, __NR_signalfd, __NR_select,
#endif
};
#define SC_NR offsetof(struct seccomp_data, nr)
#define SC_ARG(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (little-endian: the low 32 bits) */
/* the calls listed; a socket only of the families asked for; a signal only to itself (and CHILD: this program's obexd); clone never */
static int sc_install(const int *ok, size_t n, int bt, pid_t child)
{
	struct sock_filter p[260]; int k = 0; const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(op, v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | (op) | BPF_K, v, t, f))
#define RET(v) ST(BPF_RET | BPF_K, v)
#define LD(o) ST(BPF_LD | BPF_W | BPF_ABS, o)
	LD(offsetof(struct seccomp_data, arch)); JMP(BPF_JEQ, CF_ARCH, 1, 0); RET(SECCOMP_RET_KILL_PROCESS);
	LD(SC_NR);
#ifdef __x86_64__
	JMP(BPF_JGE, CF_X32_BIT, 0, 1); RET(NO);
#endif
	for (size_t i = 0; i < n; i++) { JMP(BPF_JEQ, (uint32_t)ok[i], 0, 1); RET(SECCOMP_RET_ALLOW); }
	JMP(BPF_JEQ, __NR_socket, 0, 5); LD(SC_ARG(0)); JMP(BPF_JEQ, bt ? AF_UNIX : 0xffff, 1, 0); JMP(BPF_JEQ, bt ? AF_BLUETOOTH : 0xffff, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	JMP(BPF_JEQ, __NR_tgkill, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, (uint32_t)getpid(), 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	if (child > 0) { JMP(BPF_JEQ, __NR_kill, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, (uint32_t)child, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO); }
	RET(NO);
#undef ST
#undef JMP
#undef RET
#undef LD
	struct sock_fprog fp = { (unsigned short)k, p };
	if (!syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp)) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) ? -1 : 0;
}
static const char *obexd_path = OBEXD, *preload;
/* obexd's: what it and the libraries need, read; itself and the loader started; the staging folder */
static int confine_obexd(int recv)
{
	struct cf_rule R[16] = { { "/usr", CF_R }, { "/lib", CF_R }, { "/lib64", CF_R }, { "/etc", CF_R }, { "/dev/null", CF_FS_READ_FILE | CF_FS_WRITE_FILE },
		{ obexd_path, CF_FS_READ_FILE | CF_FS_EXECUTE }, { "/lib64/ld-linux-x86-64.so.2", CF_FS_READ_FILE | CF_FS_EXECUTE }, { "/lib/ld-linux-aarch64.so.1", CF_FS_READ_FILE | CF_FS_EXECUTE } };
	int n = 8;
	if (recv) R[n++] = (struct cf_rule){ "/in", CF_FS_READ_FILE | CF_FS_WRITE_FILE | CF_FS_TRUNCATE | CF_FS_MAKE_REG | CF_FS_REMOVE_FILE };
	else R[n++] = (struct cf_rule){ "/out", CF_FS_READ_FILE };
#ifdef OBEX_TEST   /* (the host test's stand-ins are in a folder of its own) */
	if (getenv("OBEX_TEST_DIR")) R[n++] = (struct cf_rule){ getenv("OBEX_TEST_DIR"), CF_R };
#endif
	if (cf_landlock(R, n, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL)) return -1;   /* (1, no Landlock: refused too: Rudolf's kernels have it) */
	return sc_install(CALLS_OBEXD, sizeof CALLS_OBEXD / sizeof *CALLS_OBEXD, 1, 0);
}
static int confine_own(pid_t child)
{
	struct cf_rule none = { "/", 0 };
	if (cf_landlock(&none, 0, "", CF_SCOPE_ABSTRACT, 1, NULL)) return -1;
	return sc_install(CALLS_OWN, sizeof CALLS_OWN / sizeof *CALLS_OWN, 0, child);
}
static int confine_test(void)
{
#define TRY(what, expr) do { errno = 0; long v_ = (long)(expr); printf("%s: %s\n", what, v_ < 0 ? strerror(errno) : "ALLOWED"); } while (0)
	for (int own = 0; own < 2; own++) {
		fflush(stdout); pid_t c = fork();
		if (!c) {
			printf("%s: uid %u gid %u groups %d\n", own ? "rudolf-obex" : "obexd", getuid(), getgid(), getgroups(0, NULL));
			TRY("home", open("/home", O_RDONLY)); TRY("persist", open("/persist", O_RDONLY)); TRY("proc", open("/proc/1/environ", O_RDONLY)); TRY("run/rudolf", open("/run/rudolf", O_RDONLY));
			if (own ? confine_own(0) : confine_obexd(1)) { printf("not confined: ALLOWED\n"); _exit(1); }
			TRY("a file in /tmp", open("/tmp/x", O_RDWR | O_CREAT, 0600)); TRY("a file in /usr", open("/usr/x", O_RDWR | O_CREAT, 0600)); TRY("a folder in /in", syscall(__NR_mkdirat, AT_FDCWD, "/in/d", 0700));
			TRY("a link in /in", syscall(__NR_symlinkat, "/etc", AT_FDCWD, "/in/l")); TRY("a hard link in /in", syscall(__NR_linkat, AT_FDCWD, "/in/a", AT_FDCWD, "/in/b", 0)); TRY("a mode changed", syscall(__NR_fchmodat, AT_FDCWD, "/in", 0777));
			TRY("internet socket", socket(AF_INET, SOCK_STREAM, 0)); TRY("netlink socket", socket(AF_NETLINK, SOCK_RAW, 0)); TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("a program", execve("/usr/bin/true", (char *[]){ "true", NULL }, NULL));
			TRY("signal", kill(1, 0)); TRY("ptrace", syscall(SYS_ptrace, 0, 0, 0, 0)); TRY("mount", syscall(SYS_mount, "a", "/tmp", "tmpfs", 0, NULL)); TRY("a namespace", syscall(SYS_unshare, 0x10000000));
			TRY("keys", syscall(SYS_keyctl, 0, 0)); TRY("shared memory", syscall(SYS_shmget, 0, 4096, 01600));
			if (own) { TRY("bluetooth socket", socket(AF_BLUETOOTH, SOCK_STREAM, 3)); TRY("unix socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("read /etc/passwd", open("/etc/passwd", O_RDONLY)); }
			fflush(stdout); _exit(0);
		}
		waitpid(c, NULL, 0);
	}
	return 0;
}

/* ---------------------------------------------------------------- the bus obexd is given */
#define MAXC 4
static DBusConnection *cx[MAXC], *obex;   /* (obex: the connection that has org.bluez.obex) */
static DBusWatch *sw; static pid_t child; static int recving; static const char *mac;
static dbus_bool_t w_add(DBusWatch *w, void *d) { (void)d; sw = w; return TRUE; }
static void w_del(DBusWatch *w, void *d) { (void)d; if (sw == w) sw = NULL; }
static void w_tog(DBusWatch *w, void *d) { (void)w; (void)d; }
static time_t now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec; }

static struct { DBusMessage *ask; DBusConnection *c; char path[200], sess[200]; char name[700]; long long size; int told, live; time_t t; long long sent; unsigned n; } cur;
static char ses[200];      /* (send: the connection to the device) */

static void answer(DBusMessage *m, DBusConnection *c, int type, ...)
{
	DBusMessage *r = dbus_message_new_method_return(m); va_list a; if (!r) return;
	va_start(a, type); if (type != DBUS_TYPE_INVALID) dbus_message_append_args_valist(r, type, a); va_end(a);
	dbus_message_set_sender(r, "org.freedesktop.DBus"); dbus_connection_send(c, r, NULL); dbus_message_unref(r);
}
static void refuse(DBusMessage *m, DBusConnection *c, const char *name, const char *text)
{
	DBusMessage *r = dbus_message_new_error(m, name, text); if (!r) return;
	dbus_message_set_sender(r, ":1.0"); dbus_connection_send(c, r, NULL); dbus_message_unref(r);
}
static void call(DBusMessage *m, DBusPendingCallNotifyFunction f, unsigned n)
{
	DBusPendingCall *p = NULL; dbus_message_set_sender(m, ":1.0");
	if (obex && dbus_connection_send_with_reply(obex, m, &p, DBUS_TIMEOUT_INFINITE) && p) { dbus_pending_call_set_notify(p, f, (void *)(uintptr_t)n, NULL); dbus_pending_call_unref(p); }
	dbus_message_unref(m);
}
static DBusMessage *msg(const char *path, const char *iface, const char *what) { DBusMessage *m = dbus_message_new_method_call(SVC, path, iface, what); if (!m) die("out of memory"); return m; }
static void props(const char *path, const char *iface, DBusPendingCallNotifyFunction f, unsigned n)
{
	DBusMessage *m = msg(path, "org.freedesktop.DBus.Properties", "GetAll"); dbus_message_append_args(m, DBUS_TYPE_STRING, &iface, DBUS_TYPE_INVALID); call(m, f, n);
}
/* one value of an a{sv}: text (its control characters made spaces: a line has tabs of its own) or a number */
static int dict(DBusMessageIter *a, const char *key, char *s, size_t sn, long long *v)
{
	DBusMessageIter d; if (dbus_message_iter_get_arg_type(a) != DBUS_TYPE_ARRAY) return 0;
	for (dbus_message_iter_recurse(a, &d); dbus_message_iter_get_arg_type(&d) == DBUS_TYPE_DICT_ENTRY; dbus_message_iter_next(&d)) {
		DBusMessageIter e, x; const char *k; dbus_message_iter_recurse(&d, &e); if (dbus_message_iter_get_arg_type(&e) != DBUS_TYPE_STRING) continue;
		dbus_message_iter_get_basic(&e, &k); if (strcmp(k, key)) continue;
		dbus_message_iter_next(&e); if (dbus_message_iter_get_arg_type(&e) != DBUS_TYPE_VARIANT) return 0;
		dbus_message_iter_recurse(&e, &x); int t = dbus_message_iter_get_arg_type(&x);
		if (s && (t == DBUS_TYPE_STRING || t == DBUS_TYPE_OBJECT_PATH)) { const char *c; dbus_message_iter_get_basic(&x, &c); snprintf(s, sn, "%s", c); for (char *q = s; *q; q++) if ((unsigned char)*q < 32 || *q == 127) *q = ' '; return 1; }
		if (v && t == DBUS_TYPE_UINT64) { dbus_uint64_t u; dbus_message_iter_get_basic(&x, &u); *v = u > (1ULL << 62) ? (1LL << 62) : (long long)u; return 1; }
		return 0;
	}
	return 0;
}
static void done(void) { if (cur.ask) dbus_message_unref(cur.ask); unsigned n = cur.n; memset(&cur, 0, sizeof cur); cur.n = n + 1; }
static void say_no(void) { if (cur.ask) { refuse(cur.ask, cur.c, SVC ".Error.Rejected", "no"); done(); } }

/* ---- a file offered (recv): its name and size, then who offers it, then the keeper asked */
static void got_session(DBusPendingCall *p, void *d)
{
	DBusMessage *r = dbus_pending_call_steal_reply(p); DBusMessageIter i; char m[40] = "";
	if ((unsigned)(uintptr_t)d == cur.n && cur.ask) {
		if (r && dbus_message_get_type(r) != DBUS_MESSAGE_TYPE_ERROR && dbus_message_iter_init(r, &i)) dict(&i, "Destination", m, sizeof m, NULL);
		if (strlen(m) != 17) say_no(); else { cur.told = 1; out("A\t%s\t%lld\t%s", m, cur.size, cur.name); }
	}
	if (r) dbus_message_unref(r);
}
static void got_transfer(DBusPendingCall *p, void *d)
{
	DBusMessage *r = dbus_pending_call_steal_reply(p); DBusMessageIter i;
	if ((unsigned)(uintptr_t)d == cur.n && cur.ask) {
		cur.size = -1; int ok = r && dbus_message_get_type(r) != DBUS_MESSAGE_TYPE_ERROR && dbus_message_iter_init(r, &i) && dict(&i, "Session", cur.sess, sizeof cur.sess, NULL);
		if (!ok) say_no(); else { dict(&i, "Name", cur.name, sizeof cur.name, NULL); dict(&i, "Size", NULL, 0, &cur.size); props(cur.sess, SVC ".Session1", got_session, cur.n); }
	}
	if (r) dbus_message_unref(r);
}
/* ---- sending: the connection, then each file */
static void got_sent(DBusPendingCall *p, void *d)
{
	DBusMessage *r = dbus_pending_call_steal_reply(p); DBusMessageIter i; const char *o;
	if ((unsigned)(uintptr_t)d == cur.n) {
		if (r && dbus_message_get_type(r) != DBUS_MESSAGE_TYPE_ERROR && dbus_message_iter_init(r, &i) && dbus_message_iter_get_arg_type(&i) == DBUS_TYPE_OBJECT_PATH) {
			dbus_message_iter_get_basic(&i, &o); snprintf(cur.path, sizeof cur.path, "%s", o); cur.live = 1;
		} else { out("E\tthe file could not be sent"); done(); }
	}
	if (r) dbus_message_unref(r);
}
static void got_connected(DBusPendingCall *p, void *d)
{
	(void)d; DBusMessage *r = dbus_pending_call_steal_reply(p); const char *o; DBusMessageIter i;
	if (r && dbus_message_get_type(r) != DBUS_MESSAGE_TYPE_ERROR && dbus_message_iter_init(r, &i) && dbus_message_iter_get_arg_type(&i) == DBUS_TYPE_OBJECT_PATH) {
		dbus_message_iter_get_basic(&i, &o); snprintf(ses, sizeof ses, "%s", o); out("R");
	} else {
		const char *t = ""; if (r && dbus_message_iter_init(r, &i) && dbus_message_iter_get_arg_type(&i) == DBUS_TYPE_STRING) dbus_message_iter_get_basic(&i, &t);
		die(strstr(t, "service record") ? "it does not take files by Bluetooth now" : "it could not be reached: turn its Bluetooth on and bring it nearer");
	}
	if (r) dbus_message_unref(r);
}
static void got_agent(DBusPendingCall *p, void *d)
{
	(void)d; DBusMessage *r = dbus_pending_call_steal_reply(p);
	if (!r || dbus_message_get_type(r) == DBUS_MESSAGE_TYPE_ERROR) die("obexd did not take its agent");
	dbus_message_unref(r); out("R");
}
/* obexd is there (it has its name): asked to ask here, or to connect */
static void begin(void)
{
	if (recving) { DBusMessage *m = msg("/org/bluez/obex", SVC ".AgentManager1", "RegisterAgent"); const char *o = "/agent"; dbus_message_append_args(m, DBUS_TYPE_OBJECT_PATH, &o, DBUS_TYPE_INVALID); call(m, got_agent, 0); return; }
	DBusMessage *m = msg("/org/bluez/obex", SVC ".Client1", "CreateSession"); DBusMessageIter i, a, e, v; const char *k = "Target", *t = "opp";
	dbus_message_iter_init_append(m, &i); dbus_message_iter_append_basic(&i, DBUS_TYPE_STRING, &mac);
	dbus_message_iter_open_container(&i, DBUS_TYPE_ARRAY, "{sv}", &a); dbus_message_iter_open_container(&a, DBUS_TYPE_DICT_ENTRY, NULL, &e);
	dbus_message_iter_append_basic(&e, DBUS_TYPE_STRING, &k); dbus_message_iter_open_container(&e, DBUS_TYPE_VARIANT, "s", &v); dbus_message_iter_append_basic(&v, DBUS_TYPE_STRING, &t);
	dbus_message_iter_close_container(&e, &v); dbus_message_iter_close_container(&a, &e); dbus_message_iter_close_container(&i, &a); call(m, got_connected, 0);
}
static void ended(int ok, const char *why) { if (!cur.live) return; if (ok) out("C"); else out("E\t%s", why); done(); }

static DBusHandlerResult on_msg(DBusConnection *c, DBusMessage *m, void *d)
{
	(void)d; const char *i = dbus_message_get_interface(m), *w = dbus_message_get_member(m), *p = dbus_message_get_path(m); int t = dbus_message_get_type(m);
	i = i ? i : ""; w = w ? w : ""; p = p ? p : "";
	if (t == DBUS_MESSAGE_TYPE_METHOD_CALL && !strcmp(i, "org.freedesktop.DBus")) {
		const char *s = ""; dbus_uint32_t one = 1; dbus_message_get_args(m, NULL, DBUS_TYPE_STRING, &s, DBUS_TYPE_INVALID);
		if (!strcmp(w, "Hello")) { int k = 0; while (k < MAXC && cx[k] != c) k++; char u[16]; snprintf(u, sizeof u, ":1.%d", k + 1); const char *up = u; answer(m, c, DBUS_TYPE_STRING, &up, DBUS_TYPE_INVALID); }
		else if (!strcmp(w, "RequestName")) { answer(m, c, DBUS_TYPE_UINT32, &one, DBUS_TYPE_INVALID); if (!strcmp(s, SVC) && !obex) { obex = c; begin(); } }
		else if (!strcmp(w, "ReleaseName")) answer(m, c, DBUS_TYPE_UINT32, &one, DBUS_TYPE_INVALID);
		else if (!strcmp(w, "AddMatch") || !strcmp(w, "RemoveMatch")) answer(m, c, DBUS_TYPE_INVALID);
		else if (!strcmp(w, "GetNameOwner") && !strcmp(s, ":1.0")) answer(m, c, DBUS_TYPE_STRING, &s, DBUS_TYPE_INVALID);
		else if (!strcmp(w, "NameHasOwner")) { dbus_bool_t y = !strcmp(s, ":1.0"); answer(m, c, DBUS_TYPE_BOOLEAN, &y, DBUS_TYPE_INVALID); }
		else refuse(m, c, "org.freedesktop.DBus.Error.NameHasNoOwner", "nobody");   /* (org.bluez, when sending: not here) */
		return DBUS_HANDLER_RESULT_HANDLED;
	}
	if (t == DBUS_MESSAGE_TYPE_METHOD_CALL && !strcmp(i, SVC ".Agent1")) {
		const char *o = NULL;
		if (!strcmp(w, "AuthorizePush") && recving && !cur.ask && !cur.live && c == obex && dbus_message_get_args(m, NULL, DBUS_TYPE_OBJECT_PATH, &o, DBUS_TYPE_INVALID) && strlen(o) < sizeof cur.path) {
			cur.ask = dbus_message_ref(m); cur.c = c; cur.t = now(); snprintf(cur.path, sizeof cur.path, "%s", o); props(o, SVC ".Transfer1", got_transfer, cur.n);
		} else if (!strcmp(w, "Cancel")) { if (cur.ask) { int told = cur.told; say_no(); if (told) out("E\tit was taken back"); } answer(m, c, DBUS_TYPE_INVALID); }
		else refuse(m, c, SVC ".Error.Rejected", "no");
		return DBUS_HANDLER_RESULT_HANDLED;
	}
	if (t == DBUS_MESSAGE_TYPE_SIGNAL && cur.live && c == obex && !strcmp(p, cur.path) && !strcmp(w, "PropertiesChanged")) {
		DBusMessageIter a; char s[40] = ""; long long n = -1; if (!dbus_message_iter_init(m, &a) || !dbus_message_iter_next(&a)) return DBUS_HANDLER_RESULT_HANDLED;
		if (dict(&a, "Transferred", NULL, 0, &n) && n != cur.sent) { cur.sent = n; out("P\t%lld", n); }
		if (dict(&a, "Status", s, sizeof s, NULL)) { if (!strcmp(s, "complete")) ended(1, NULL); else if (!strcmp(s, "error")) ended(0, recving ? "it was cut off" : cur.sent > 0 ? "it was cut off" : "the device did not take it"); }
		return DBUS_HANDLER_RESULT_HANDLED;
	}
	if (t == DBUS_MESSAGE_TYPE_SIGNAL && cur.live && c == obex && !strcmp(w, "InterfacesRemoved")) {   /* (the connection ended) */
		DBusMessageIter a; const char *o = ""; if (dbus_message_iter_init(m, &a) && dbus_message_iter_get_arg_type(&a) == DBUS_TYPE_OBJECT_PATH) dbus_message_iter_get_basic(&a, &o);
		if (!strcmp(o, cur.path)) ended(0, "it was cut off");
		return DBUS_HANDLER_RESULT_HANDLED;
	}
	if (t == DBUS_MESSAGE_TYPE_METHOD_CALL) { refuse(m, c, DBUS_ERROR_UNKNOWN_METHOD, "not here"); return DBUS_HANDLER_RESULT_HANDLED; }
	return DBUS_HANDLER_RESULT_NOT_YET_HANDLED;
}
static void on_conn(DBusServer *s, DBusConnection *c, void *d)
{
	(void)s; (void)d; int k = 0; while (k < MAXC && cx[k]) k++;
	if (k == MAXC) return;   /* (not kept: closed) */
	dbus_connection_ref(c); cx[k] = c; dbus_connection_set_exit_on_disconnect(c, FALSE); dbus_connection_set_max_message_size(c, 1 << 20); dbus_connection_add_filter(c, on_msg, NULL, NULL);
}

/* ---- what the keeper says */
static void order(char *b)
{
	char *a = strchr(b, '\t'); if (a) *a++ = 0; else a = "";
	if (*b == 'Y' && cur.ask) { DBusMessage *q = cur.ask; DBusConnection *c = cur.c; const char *s = a; cur.ask = NULL; cur.live = 1; DBusMessage *r = dbus_message_new_method_return(q);
		if (!r || !dbus_message_append_args(r, DBUS_TYPE_STRING, &s, DBUS_TYPE_INVALID)) die("out of memory");
		dbus_message_set_sender(r, ":1.0"); dbus_connection_send(c, r, NULL); dbus_message_unref(r); dbus_message_unref(q); }
	else if (*b == 'N') say_no();
	else if (*b == 'K') { if (cur.ask) say_no(); else if (cur.live) { DBusMessage *m = msg(cur.path, SVC ".Transfer1", "Cancel"); dbus_message_set_no_reply(m, TRUE); dbus_message_set_sender(m, ":1.0"); dbus_connection_send(obex, m, NULL); dbus_message_unref(m); } }
	else if (*b == 'F' && *ses && !cur.live) { DBusMessage *m = msg(ses, SVC ".ObjectPush1", "SendFile"); const char *s = a; dbus_message_append_args(m, DBUS_TYPE_STRING, &s, DBUS_TYPE_INVALID); call(m, got_sent, cur.n); }
}

static volatile sig_atomic_t quit;
static void on_term(int s) { (void)s; quit = 1; }
int main(int argc, char **argv)
{
#ifdef OBEX_TEST
	if (getenv("OBEX_TEST_OBEXD")) obexd_path = getenv("OBEX_TEST_OBEXD");
	preload = getenv("OBEX_TEST_PRELOAD");
#endif
	if (argc == 2 && !strcmp(argv[1], "confine-test")) return confine_test();
	recving = argc == 2 && !strcmp(argv[1], "recv");
	if (!recving && (argc != 3 || strcmp(argv[1], "send") || strlen(argv[2]) != 17)) { fprintf(stderr, "usage: rudolf-obex recv | send MAC (started by the drives helper)\n"); return 2; }
	mac = recving ? NULL : argv[2];
	if (!getuid() || !geteuid()) { fprintf(stderr, "refusing to talk to Bluetooth devices as root (the drives helper starts it as obex)\n"); return 1; }
	struct rlimit z = { 0, 0 }, mem = { 512ULL << 20, 512ULL << 20 }, files = { 64, 64 }; setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0); if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("could not confine itself");
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = on_term; sigaction(SIGTERM, &sa, NULL); signal(SIGPIPE, SIG_IGN);
	DBusError e; dbus_error_init(&e); DBusServer *s = dbus_server_listen("unix:path=/tmp/bus", &e); if (!s) die("no bus of its own");
	dbus_server_set_watch_functions(s, w_add, w_del, w_tog, NULL, NULL); dbus_server_set_new_connection_function(s, on_conn, NULL, NULL);
	child = fork(); if (child < 0) die("obexd could not be started");
	if (!child) {
		signal(SIGTERM, SIG_DFL);   /* (its input and output are nowhere already: the helper's) */
		for (int f = 3; f < 64; f++) close(f);
		char *av[] = { "obexd", "-n", "-p", "bluetooth,filesystem,opp", "-r", recving ? "/in" : "/out", NULL, NULL };
#ifdef OBEX_TEST
		if (getenv("OBEX_TEST_DEBUG")) av[6] = "-d";
#endif
		char *ev[] = { "HOME=/tmp", "XDG_CACHE_HOME=/tmp", "DBUS_SESSION_BUS_ADDRESS=unix:path=/tmp/bus", recving ? "DBUS_SYSTEM_BUS_ADDRESS=unix:path=/run/dbus/system_bus_socket" : "DBUS_SYSTEM_BUS_ADDRESS=unix:path=/tmp/bus", NULL, NULL };
		char pl[500]; if (preload) { snprintf(pl, sizeof pl, "LD_PRELOAD=%s", preload); ev[4] = pl; }
		if (confine_obexd(recving)) { fprintf(stderr, "obexd could not be confined: %s\n", strerror(errno)); _exit(126); }
		execve(obexd_path, av, ev); fprintf(stderr, "obexd: %s\n", strerror(errno)); _exit(127);
	}
	if (confine_own(child)) { kill(child, SIGKILL); die("could not confine itself"); }
	time_t t0 = now(); int ready = 0;
	while (!quit) {
		struct pollfd pf[2 + MAXC] = { { CTL, POLLIN, 0 }, { sw ? dbus_watch_get_unix_fd(sw) : -1, POLLIN, 0 } };
		int authing = 0;   /* (a connection still signing in has no message queued, yet has its answers to write) */
		for (int k = 0; k < MAXC; k++) { int f = -1; if (cx[k] && !dbus_connection_get_unix_fd(cx[k], &f)) f = -1; int a = cx[k] && !dbus_connection_get_is_authenticated(cx[k]); authing |= a;
			pf[2 + k] = (struct pollfd){ f, (short)(POLLIN | (cx[k] && (a || dbus_connection_has_messages_to_send(cx[k])) ? POLLOUT : 0)), 0 }; }
		poll(pf, 2 + MAXC, authing ? 50 : cur.ask || !ready ? 1000 : 30000);
		int ws; if (waitpid(child, &ws, WNOHANG) == child) die(recving ? "obexd ended" : "the program that sends ended");
		if (pf[0].revents) { char b[1400]; ssize_t n = recv(CTL, b, sizeof b - 1, MSG_DONTWAIT); if (n == 0 || (n < 0 && errno != EAGAIN && errno != EINTR)) break; if (n > 0) { b[n] = 0; order(b); } }
		if (pf[1].revents && sw) dbus_watch_handle(sw, DBUS_WATCH_READABLE);
		for (int k = 0; k < MAXC; k++) if (cx[k]) {
			dbus_connection_read_write(cx[k], 0); while (dbus_connection_dispatch(cx[k]) == DBUS_DISPATCH_DATA_REMAINS) {}
			if (!dbus_connection_get_is_connected(cx[k])) { if (cx[k] == obex) die("obexd ended"); dbus_connection_unref(cx[k]); cx[k] = NULL; }
		}
		ready = obex != NULL; if (!ready && now() - t0 > 20) die("obexd did not start");
		if (cur.ask && now() - cur.t > ASKMAX) { int told = cur.told; say_no(); if (told) out("E\tnobody answered"); }
	}
	kill(child, SIGTERM); for (int i = 0; i < 30; i++) { int ws; if (waitpid(child, &ws, WNOHANG)) break; struct timespec w = { 0, 50000000 }; nanosleep(&w, NULL); }
	kill(child, SIGKILL); return 0;
}
