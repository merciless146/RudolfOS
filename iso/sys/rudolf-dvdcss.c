/*
 * rudolf-dvdcss - "DVD playback (libdvdcss)": libdvdcss built on this computer, Debian's way (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 18, item 6). Root's; rpk runs it after the Library's package rudolf-dvdcss (kind dvdcss) is
 * installed, updated or removed, and rudolfd asks it for the state.
 *
 * Rudolf OS never ships, hosts or signs libdvdcss. The package holds no CSS code: TinyCC's bundle (the compiler, its own
 * headers, the glibc and Linux headers libdvdcss needs, crti.o, crtn.o, libc_nonshared.a), the libdvdcss version to fetch,
 * the SHA-256 VideoLAN publishes for it, and the small config.h that stands in for libdvdcss's configure script.
 *
 *   rudolf-dvdcss build          the package's files exported by rpk (its signature checked again); the pinned version's
 *                                source fetched from VideoLAN's own server (DVDCSS_URL) and refused unless its SHA-256 is the
 *                                pinned one (fetched by the build's user, never root: at most 8 MB, five minutes); VideoLAN's
 *                                .tar.bz2 (to 1.4.x) or .tar.xz (1.6.0 on: the package's dvdcss_archive), its src/ files the
 *                                package's dvdcss_sources (1.4.3's five when it names none: 1.6.0 has more, and meson in place
 *                                of configure, which config.h stands in for all the same); then unpacked and built CONFINED (build_child): a user of its own (dvdcssbuild,
 *                                954, no groups, no capabilities, no_new_privs), a network namespace of its own with no
 *                                interface and Landlock's TCP refusal, Landlock's files: its work folder (read and write), the
 *                                bundle (read; TinyCC executable), tar, and the system's libraries (read), nothing else;
 *                                limits on time, memory, file size and processes. TinyCC is run only so: it is not on anyone's
 *                                PATH, and the package is never mounted where an account can see it (rpk.c). The library it
 *                                makes is checked (a plain file, an ELF shared library for this machine, a sane size), hashed,
 *                                and put in rudolf-dvdcss.h's folder (root:discread, 0440) with its SHA-256 beside it; the
 *                                work folder is emptied by the build's user (never by root, so no link it made is followed)
 *   rudolf-dvdcss remove         the built library, its record and the build's folders removed (protected discs go back to
 *                                Part 18 item 5's message)
 *   rudolf-dvdcss status         JSON: {"ok":true,"installed":bool,"version","package","built","sha256","last"}
 *   rudolf-dvdcss confine-test   the build's confinement shown: a child confined as build_child is tries what it must not do
 *                                (the network, files outside its folder, the built library's folder, another program) and
 *                                says what happened; "confined" or "NOT CONFINED" (the host test and the QEMU check run it)
 *
 * Only rudolf-discread loads the result, after checking it against the recorded hash (rudolf-discread.c, css_load).
 * Built with -DRR_TEST (the host test only) it takes its folders, the download's address, rpk, tar and its users from the
 * environment; the built program reads none of these.
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#pragma GCC diagnostic ignored "-Wformat-truncation"   /* (paths are checked to fit: rudolf-dvdcss.h's folders are short) */
#include <dirent.h>
#include <elf.h>
#include <errno.h>
#include <fcntl.h>
#include <gnu/libc-version.h>
#include <grp.h>
#include <limits.h>
#include <sched.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/file.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <openssl/evp.h>
#include "rudolf-confine.h"
#include "rudolf-dvdcss.h"

#ifdef RR_TEST
static const char *env_or(const char *k, const char *d) { const char *v = getenv(k); return v && *v ? v : d; }
#define CFG(k, d) env_or(k, d)
#else
#define CFG(k, d) (d)
#endif
#define DIR_LIB CFG("RUDOLF_DVDCSS_DIR", dvdcss_dir())
#define DIR_BUILD CFG("RUDOLF_DVDCSS_BUILD", dvdcss_build_dir())
#define URL_BASE CFG("RUDOLF_DVDCSS_URL", DVDCSS_URL)
#define RPK CFG("RUDOLF_DVDCSS_RPK", "/usr/bin/rpk")
#define WGET CFG("RUDOLF_DVDCSS_WGET", "/usr/bin/wget")
#define TAR CFG("RUDOLF_DVDCSS_TAR", "/bin/tar")
static uid_t BUILD_UID = DVDCSS_BUILD_UID;
static gid_t READER_GID = DVDCSS_READER_UID;
#define SRC_MAX (8 << 20)
#define BUILD_SECONDS 600

static void say(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static void say(const char *fmt, ...) { va_list a; va_start(a, fmt); vprintf(fmt, a); va_end(a); putchar('\n'); fflush(stdout); }
static char last_why[300];
static int fail(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
static int fail(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); vsnprintf(last_why, sizeof last_why, fmt, a); va_end(a);
	printf("DVD playback (libdvdcss) was not built: %s\n", last_why); fflush(stdout); return 1;
}

/* ---------------------------------------------------------------- small helpers */
static int sha256_fd(int fd, char hex[65], off_t max)
{
	EVP_MD_CTX *c = EVP_MD_CTX_new(); if (!c || EVP_DigestInit_ex(c, EVP_sha256(), NULL) != 1) { EVP_MD_CTX_free(c); return -1; }
	unsigned char b[65536]; ssize_t r; off_t tot = 0;
	while ((r = read(fd, b, sizeof b)) > 0) { tot += r; if (tot > max) { EVP_MD_CTX_free(c); return -1; } EVP_DigestUpdate(c, b, (size_t)r); }
	unsigned char d[32]; unsigned dl = 0; EVP_DigestFinal_ex(c, d, &dl); EVP_MD_CTX_free(c);
	if (r < 0 || dl != 32) return -1;
	for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", d[i]);
	return 0;
}
static int sha256_buf(const unsigned char *b, size_t n, char hex[65])
{
	unsigned char d[32]; unsigned dl = 0;
	if (EVP_Digest(b, n, d, &dl, EVP_sha256(), NULL) != 1 || dl != 32) return -1;
	for (int i = 0; i < 32; i++) snprintf(hex + 2 * i, 3, "%02x", d[i]);
	return 0;
}
/* a line of a small file (the export's .version and others), trimmed; "" if missing */
static void read_line(const char *dir, const char *name, char *out, size_t n)
{
	out[0] = 0; char p[600]; snprintf(p, sizeof p, "%s/%s", dir, name);
	int fd = open(p, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (fd < 0) return;
	ssize_t r = read(fd, out, n - 1); close(fd); if (r < 0) r = 0; out[r] = 0; out[strcspn(out, "\n")] = 0;
}
static int version_ok(const char *v)   /* X.Y.Z, each 1-3 digits */
{
	int parts = 0; const char *p = v;
	for (;;) { size_t d = strspn(p, "0123456789"); if (d < 1 || d > 3) return 0; parts++; p += d; if (!*p) break; if (*p != '.') return 0; p++; }
	return parts == 3;
}
static int hex64(const char *s) { if (strlen(s) != 64) return 0; for (int i = 0; i < 64; i++) if (!strchr("0123456789abcdef", s[i])) return 0; return 1; }
static void mkdir_mode(const char *p, mode_t m, uid_t u, gid_t g)
{
	char t[600]; snprintf(t, sizeof t, "%s", p);
	for (char *q = t + 1; *q; q++) if (*q == '/') { *q = 0; mkdir(t, 0755); *q = '/'; }
	mkdir(t, m); if (chown(t, u, g)) {} chmod(t, m);
}
/* runs argv (no shell), its output to ours; the exit status, or -1 */
static int run(char *const argv[])
{
	pid_t p = fork(); if (p < 0) return -1;
	if (!p) {
		char *env[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "LANG=C", NULL };
#ifdef RR_TEST
		extern char **environ; execve(argv[0], argv, environ);   /* (the host test's rpk keeps its folders) */
#endif
		execve(argv[0], argv, env); _exit(127);
	}
	int st; while (waitpid(p, &st, 0) < 0) if (errno != EINTR) return -1;
	return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
}
/* everything in the folder fd deleted, never following a link (run as the build's user for its own folder) */
static int empty_at(int dfd)
{
	DIR *d = fdopendir(dfd); if (!d) { close(dfd); return -1; }
	struct dirent *e; int bad = 0;
	while ((e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		struct stat st; if (fstatat(dirfd(d), e->d_name, &st, AT_SYMLINK_NOFOLLOW)) { bad = 1; continue; }
		if (S_ISDIR(st.st_mode)) {
			int c = openat(dirfd(d), e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
			if (c < 0 || empty_at(c)) bad = 1;
			if (unlinkat(dirfd(d), e->d_name, AT_REMOVEDIR)) bad = 1;
		} else if (unlinkat(dirfd(d), e->d_name, 0)) bad = 1;
	}
	closedir(d); return bad ? -1 : 0;
}
/* the folder P emptied and removed: its contents by user U (a child that becomes U), the folder itself by root */
static void remove_as(const char *p, uid_t u)
{
	struct stat st; if (lstat(p, &st) || !S_ISDIR(st.st_mode)) { unlink(p); return; }
	pid_t c = fork();
	if (c == 0) {
		if (u && (setgroups(0, NULL) || setresgid(u, u, u) || setresuid(u, u, u))) _exit(1);
		int fd = open(p, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); _exit(fd < 0 || empty_at(fd) ? 1 : 0);
	}
	if (c > 0) { int s; waitpid(c, &s, 0); }
	rmdir(p);
}

/* ---------------------------------------------------------------- the confinement */
struct box { const char *work, *bundle, *pkg; int xz; const char *sources; };   /* (xz: the release is .tar.xz, libdvdcss 1.6.0 on; sources: the package's list, "" for 1.4.3's) */
/* the child's own confinement, for good. 0, or -1 with errno (the child then ends) */
static int confine_child(const struct box *b)
{
	/* a network of its own with nothing in it (as root, before the user is dropped) */
	if (unshare(CLONE_NEWNET | CLONE_NEWIPC)) return -1;
	struct rlimit cpu = { BUILD_SECONDS, BUILD_SECONDS }, mem = { 1ULL << 30, 1ULL << 30 }, fsz = { 32 << 20, 32 << 20 },
		nproc = { 16, 16 }, nf = { 64, 64 }, z = { 0, 0 };
	setrlimit(RLIMIT_CPU, &cpu); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_FSIZE, &fsz); setrlimit(RLIMIT_NOFILE, &nf); setrlimit(RLIMIT_CORE, &z);
	cf_caps_bound(0);   /* (while still root: only root may drop the bounding set) */
	if (setgroups(0, NULL) || setresgid(BUILD_UID, BUILD_UID, BUILD_UID) || setresuid(BUILD_UID, BUILD_UID, BUILD_UID)) return -1;
	if (getuid() != BUILD_UID || geteuid() != BUILD_UID || setuid(0) == 0) { errno = EPERM; return -1; }
	setrlimit(RLIMIT_NPROC, &nproc);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return -1;
	cf_caps(0);
	/* no sockets of any kind (a pathname socket is not a file to Landlock), no ptrace, no namespaces, no program run from memory
	   (memfd_create, execveat: Landlock's execute right is for files), no kernel interfaces a compiler never needs: TinyCC and
	   tar read and write files, and start each other, nothing more */
	{
		static const int NO[] = { __NR_socket, __NR_socketpair, __NR_ptrace, __NR_process_vm_readv, __NR_process_vm_writev, __NR_keyctl,
			__NR_add_key, __NR_request_key, __NR_bpf, __NR_userfaultfd, __NR_perf_event_open, __NR_io_uring_setup, __NR_mount, __NR_umount2,
			__NR_unshare, __NR_setns, __NR_pivot_root, __NR_chroot, __NR_kexec_load, __NR_init_module, __NR_finit_module, __NR_delete_module,
			__NR_memfd_create, __NR_execveat };
		const uint32_t NS = CLONE_NEWUSER | CLONE_NEWNS | CLONE_NEWNET | CLONE_NEWPID | CLONE_NEWIPC | CLONE_NEWUTS | CLONE_NEWCGROUP;
		struct sock_filter p[16 + 2 * (sizeof NO / sizeof *NO)]; int k = 0;
		p[k++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, arch));
		p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, CF_ARCH, 1, 0);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, nr));
#ifdef __x86_64__
		/* (x32's numbers: never) */
		p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, CF_X32_BIT, 0, 1);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
#endif
		for (size_t i = 0; i < sizeof NO / sizeof *NO; i++) {
			p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, (uint32_t)NO[i], 0, 1);
			p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
		}
		/* clone3's flags are in memory a filter cannot read: ENOSYS, and glibc falls back to clone, whose flags it can */
		p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, 435 /* clone3 */, 0, 1);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (ENOSYS & SECCOMP_RET_DATA));
		p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_clone, 0, 3);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_LD | BPF_W | BPF_ABS, offsetof(struct seccomp_data, args[0]));
		p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, NS, 0, 1);
		p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA));
		p[k++] = (struct sock_filter)BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
		struct sock_fprog fp = { (unsigned short)k, p };
		if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp)) return -1;
	}
	/* Landlock: its folder, the bundle and package files, tar, the system's libraries; nothing else; no TCP */
	char tar[PATH_MAX] = "", bz[PATH_MAX] = "", tcc[PATH_MAX];
	if (!realpath(TAR, tar)) snprintf(tar, sizeof tar, "%s", TAR);
	/* (GNU tar runs bzip2 or xz; busybox's tar unpacks both itself) */
	if (b->xz ? !realpath("/usr/bin/xz", bz) && !realpath("/bin/xz", bz) : !realpath("/bin/bzip2", bz)) bz[0] = 0;
	snprintf(tcc, sizeof tcc, "%s/tcc", b->bundle);
	/* (the kernel opens a program's loader as it opens the program: Landlock asks for the same right on it) */
	char ld[PATH_MAX] = "";
	if (!realpath("/lib64/ld-linux-x86-64.so.2", ld) && !realpath("/lib/ld-linux-aarch64.so.1", ld)) snprintf(ld, sizeof ld, "%s", tar);
	struct cf_rule r[] = {
		{ b->work, CF_W },
		{ b->bundle, CF_R }, { tcc, CF_FS_READ_FILE | CF_FS_EXECUTE },
		{ b->pkg ? b->pkg : b->bundle, CF_R },
		{ tar, CF_FS_READ_FILE | CF_FS_EXECUTE }, { bz[0] ? bz : tar, CF_FS_READ_FILE | CF_FS_EXECUTE }, { ld, CF_FS_READ_FILE | CF_FS_EXECUTE },
		{ "/lib", CF_R }, { "/lib64", CF_R }, { "/usr/lib", CF_R }, { "/usr/lib64", CF_R }, { "/etc/ld.so.cache", CF_FS_READ_FILE },
	};
	int ll = cf_landlock(r, (int)(sizeof r / sizeof *r), "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
	if (ll < 0) return -1;
	if (ll == 1) fprintf(stderr, "rudolf-dvdcss: this kernel has no Landlock: the build is confined by its user and network alone\n");
	if (chdir(b->work)) return -1;
	return 0;
}
/* the compile's own layer, stacked on confine_child's once the source is unpacked: TinyCC (and the loader) the only programs it
   may start. In the release, tar is busybox's, and so is /bin/sh: the unpacking's right to start tar would let the build start
   a shell too (the 12-11 sweep: "start another program: ALLOWED"). Landlock's layers only narrow, so after this one tar is gone */
static int confine_compile(const struct box *b)
{
	char tcc[PATH_MAX], ld[PATH_MAX] = "";
	snprintf(tcc, sizeof tcc, "%s/tcc", b->bundle);
	if (!realpath("/lib64/ld-linux-x86-64.so.2", ld) && !realpath("/lib/ld-linux-aarch64.so.1", ld)) snprintf(ld, sizeof ld, "%s", tcc);
	struct cf_rule r[] = {
		{ b->work, CF_W },
		{ b->bundle, CF_R }, { tcc, CF_FS_READ_FILE | CF_FS_EXECUTE }, { ld, CF_FS_READ_FILE | CF_FS_EXECUTE },
		{ b->pkg ? b->pkg : b->bundle, CF_R },
		{ "/lib", CF_R }, { "/lib64", CF_R }, { "/usr/lib", CF_R }, { "/usr/lib64", CF_R }, { "/etc/ld.so.cache", CF_FS_READ_FILE },
	};
	int ll = cf_landlock(r, (int)(sizeof r / sizeof *r), "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
	return ll < 0 ? -1 : 0;
}
/* a program run inside the confined child: argv[0] a full path; its exit status */
static int child_run(char *const argv[])
{
	pid_t p = fork(); if (p < 0) return -1;
	if (!p) { char *env[] = { "PATH=/usr/bin:/bin", "LANG=C", "HOME=/nonexistent", NULL }; execve(argv[0], argv, env); fprintf(stderr, "%s: %s\n", argv[0], strerror(errno)); _exit(127); }
	int st; while (waitpid(p, &st, 0) < 0) if (errno != EINTR) return -1;
	return WIFEXITED(st) ? WEXITSTATUS(st) : -1;
}
static const char *SOURCES[] = { "libdvdcss.c", "device.c", "css.c", "ioctl.c", "error.c" };   /* (1.4.3's: the package names its own from 1.6.0) */
#define SRC_N 16
/* (libdvdcss 1.6.0) the package's  dvdcss_sources  (rpk.c's dc_sources_bad, checked again here): 1 to 16 names "x.c" or "dir/x.c"
   of lower-case letters, digits, '_' and '-', libdvdcss.c and css.c among them, put in OUT (each < 100 bytes); "" gives 1.4.3's
   five. The number of names, or -1 */
static int sources_list(const char *s, char out[SRC_N][100])
{
	if (!*s) { for (int i = 0; i < 5; i++) snprintf(out[i], 100, "%s", SOURCES[i]); return 5; }
	if (strlen(s) > 600) return -1;
	int n = 0, lib = 0, css = 0; const char *p = s;
	while (*p) {
		while (*p == ' ') p++;
		if (!*p) break;
		size_t l = strcspn(p, " ");
		if (n >= SRC_N || l < 3 || l >= 100) return -1;
		char *w = out[n++]; memcpy(w, p, l); w[l] = 0; p += l;
		if (strcmp(w + l - 2, ".c") || w[0] == '-' || w[l - 3] == '/') return -1;
		int slash = 0;
		for (size_t i = 0; i < l - 2; i++) {
			char c = w[i];
			if (c == '/') { if (slash++ || i == 0 || w[i + 1] == '/') return -1; }
			else if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-')) return -1;
		}
		if (!strcmp(w, "libdvdcss.c")) lib = 1;
		if (!strcmp(w, "css.c")) css = 1;
	}
	return n && lib && css ? n : -1;
}
/* the confined build: unpack, check the layout, write version.h, TinyCC. The child's exit status */
static int build_child(const struct box *b, const char *ver)
{
	if (confine_child(b)) { fprintf(stderr, "rudolf-dvdcss: the build could not be confined (%s)\n", strerror(errno)); return 2; }
	umask(022);
	if (mkdir("src", 0700) || mkdir("gen", 0700) || mkdir("out", 0700)) { perror("rudolf-dvdcss: the work folder"); return 1; }
	char srcl[SRC_N][100]; int ns = sources_list(b->sources ? b->sources : "", srcl);
	if (ns < 0) { fprintf(stderr, "rudolf-dvdcss: the package's source list is not one\n"); return 1; }
	char *tarv[] = { (char *)TAR, b->xz ? "-xJf" : "-xjf", b->xz ? "src.tar.xz" : "src.tar.bz2", "-C", "src", NULL };
	if (child_run(tarv)) { fprintf(stderr, "rudolf-dvdcss: the source could not be unpacked\n"); return 1; }
	if (confine_compile(b)) { fprintf(stderr, "rudolf-dvdcss: the compile could not be confined (%s)\n", strerror(errno)); return 2; }
	char top[80]; snprintf(top, sizeof top, "src/libdvdcss-%s/src", ver);
	char path[200]; struct stat st;
	for (int i = 0; i < ns; i++) {
		snprintf(path, sizeof path, "%s/%s", top, srcl[i]);
		if (lstat(path, &st) || !S_ISREG(st.st_mode)) { fprintf(stderr, "rudolf-dvdcss: the source has no %s\n", path); return 1; }
	}
	snprintf(path, sizeof path, "%s/dvdcss/dvdcss.h", top);
	if (lstat(path, &st) || !S_ISREG(st.st_mode)) { fprintf(stderr, "rudolf-dvdcss: the source has no %s\n", path); return 1; }
	/* version.h, as libdvdcss's configure (meson from 1.6.0) makes it from version.h.in; dvdcss.h includes it as "version.h"
	   to 1.4.x and as "dvdcss/version.h" from 1.6.0, so it is written as both */
	int ma, mi, mc; if (sscanf(ver, "%d.%d.%d", &ma, &mi, &mc) != 3) return 1;
	if (mkdir("gen/dvdcss", 0700)) return 1;
	for (int w = 0; w < 2; w++) {
		FILE *o = fopen(w ? "gen/dvdcss/version.h" : "gen/version.h", "wx"); if (!o) return 1;
		fprintf(o, "#ifndef DVDCSS_VERSION_H_\n#define DVDCSS_VERSION_H_\n#define DVDCSS_VERSION_CODE(major, minor, micro) (((major) * 10000) + ((minor) * 100) + ((micro) * 1))\n"
			"#define DVDCSS_VERSION_MAJOR %d\n#define DVDCSS_VERSION_MINOR %d\n#define DVDCSS_VERSION_MICRO %d\n#define DVDCSS_VERSION_STRING \"%d.%d.%d\"\n"
			"#define DVDCSS_VERSION DVDCSS_VERSION_CODE(DVDCSS_VERSION_MAJOR, DVDCSS_VERSION_MINOR, DVDCSS_VERSION_MICRO)\n#endif\n", ma, mi, mc, ma, mi, mc);
		if (fclose(o)) return 1;
	}
	char tcc[600], bopt[620], inc_pkg[620], inc_src[220], vdef[80], srcs[SRC_N][200];
	snprintf(tcc, sizeof tcc, "%s/tcc", b->bundle); snprintf(bopt, sizeof bopt, "-B%s", b->bundle);
	snprintf(inc_pkg, sizeof inc_pkg, "-I%s", b->pkg); snprintf(inc_src, sizeof inc_src, "-I%s", top);
	snprintf(vdef, sizeof vdef, "-DRUDOLF_DVDCSS_VERSION=\"%s\"", ver);
	char *cc[12 + SRC_N] = { tcc, bopt, "-shared", inc_pkg, "-Igen", inc_src, "-DHAVE_CONFIG_H", vdef, "-Wl,-soname," DVDCSS_LIB, "-o", "out/" DVDCSS_LIB };
	for (int i = 0; i < ns; i++) { snprintf(srcs[i], sizeof srcs[i], "%s/%s", top, srcl[i]); cc[11 + i] = srcs[i]; }
	cc[11 + ns] = NULL;
	if (child_run(cc)) { fprintf(stderr, "rudolf-dvdcss: TinyCC could not build libdvdcss\n"); return 1; }
	return 0;
}
/* every process of the build's user killed (by a child that becomes that user: kill(-1) reaches only its own), so nothing a
   build started (another session, a process left behind) outlives it */
static void kill_build(void)
{
	pid_t c = fork();
	if (c == 0) { if (setgroups(0, NULL) || setresgid(BUILD_UID, BUILD_UID, BUILD_UID) || setresuid(BUILD_UID, BUILD_UID, BUILD_UID)) _exit(1); kill(-1, SIGKILL); _exit(0); }
	if (c > 0) { int st; waitpid(c, &st, 0); }
}
/* a confined child run to its end, killed after BUILD_SECONDS (wall clock); then whatever it left of the build's user's */
static int wait_child_for(pid_t p, int secs);
static int wait_child(pid_t p) { return wait_child_for(p, BUILD_SECONDS); }
static int wait_child_for(pid_t p, int secs)
{
	time_t t0 = time(NULL); int st;
	for (;;) {
		pid_t w = waitpid(p, &st, WNOHANG);
		if (w == p) { kill_build(); return WIFEXITED(st) ? WEXITSTATUS(st) : -1; }
		if (w < 0 && errno != EINTR) { kill_build(); return -1; }
		if (time(NULL) - t0 > secs) { kill(-p, SIGKILL); kill(p, SIGKILL); waitpid(p, &st, 0); kill_build(); return -2; }
		struct timespec ts = { 0, 100 * 1000000L }; nanosleep(&ts, NULL);
	}
}

/* the download, as the build's user (never root): only its download folder's file written, at most SRC_MAX bytes, a few minutes;
   the network is its own (it fetches). Its exit status */
#define FETCH_SECONDS 300
static int fetch_child(const char *url, const char *dest)
{
	struct rlimit fsz = { SRC_MAX, SRC_MAX }, cpu = { 120, 120 }, z = { 0, 0 }, mem = { 512ULL << 20, 512ULL << 20 };
	setrlimit(RLIMIT_FSIZE, &fsz); setrlimit(RLIMIT_CPU, &cpu); setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_AS, &mem);
	cf_caps_bound(0);
	if (setgroups(0, NULL) || setresgid(BUILD_UID, BUILD_UID, BUILD_UID) || setresuid(BUILD_UID, BUILD_UID, BUILD_UID) || setuid(0) == 0) return 1;
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return 1;
	char *wg[] = { (char *)WGET, "-q", "-T", "60", "-O", (char *)dest, (char *)url, NULL };
	char *env[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", "LANG=C", "HOME=/nonexistent", NULL };
#ifdef RR_TEST
	extern char **environ; execve(wg[0], wg, environ);
#endif
	execve(wg[0], wg, env); return 127;
}

/* ---------------------------------------------------------------- the result */
/* the built library checked: a plain file of the build's (not a link), an ELF shared library for this machine, a sane size.
   Its bytes in *out (malloc'd) */
static const char *check_result(int wfd, unsigned char **out, size_t *n)
{
	int od = openat(wfd, "out", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (od < 0) return "the build made nothing";
	int fd = openat(od, DVDCSS_LIB, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); close(od);
	if (fd < 0) return "the build made nothing";
	struct stat st; if (fstat(fd, &st) || !S_ISREG(st.st_mode) || st.st_uid != BUILD_UID) { close(fd); return "the build made something that is not a plain file"; }
	if (st.st_size < 4096 || st.st_size > DVDCSS_MAX) { close(fd); return "what the build made is not a library's size"; }
	unsigned char *b = malloc((size_t)st.st_size); size_t got = 0;
	while (b && got < (size_t)st.st_size) { ssize_t r = read(fd, b + got, (size_t)st.st_size - got); if (r <= 0) break; got += (size_t)r; }
	close(fd);
	if (!b || got != (size_t)st.st_size) { free(b); return "what the build made could not be read"; }
	Elf64_Ehdr *e = (Elf64_Ehdr *)b;
#if defined(__x86_64__)
	const int mach = EM_X86_64;
#elif defined(__aarch64__)
	const int mach = EM_AARCH64;
#else
	const int mach = -1;
#endif
	if (memcmp(e->e_ident, ELFMAG, SELFMAG) || e->e_ident[EI_CLASS] != ELFCLASS64 || e->e_type != ET_DYN || e->e_machine != mach) { free(b); return "what the build made is not a shared library for this computer"; }
	*out = b; *n = got; return NULL;
}
/* written as NAME.new (root:discread, 0440), synced, then renamed over NAME */
static int put(int dfd, const char *name, const void *buf, size_t n, mode_t mode, gid_t g)
{
	char tmp[80]; snprintf(tmp, sizeof tmp, "%s.new", name); unlinkat(dfd, tmp, 0);
	int fd = openat(dfd, tmp, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600); if (fd < 0) return -1;
	const char *p = buf; size_t left = n; int bad = 0;
	while (left) { ssize_t w = write(fd, p, left); if (w <= 0) { bad = 1; break; } p += w; left -= (size_t)w; }
	if (fchown(fd, 0, g) || fchmod(fd, mode) || fsync(fd)) bad = 1;
	if (close(fd)) bad = 1;
	if (bad || renameat(dfd, tmp, dfd, name)) { unlinkat(dfd, tmp, 0); return -1; }
	return 0;
}
static void last_write(const char *what)
{
	char p[600]; snprintf(p, sizeof p, "%s/last", DIR_BUILD);
	FILE *o = fopen(p, "w"); if (o) { fprintf(o, "%ld %s\n", (long)time(NULL), what); fclose(o); }
}

/* ---------------------------------------------------------------- build */
static int build_steps(void)
{
	const char *B = DIR_BUILD, *L = DIR_LIB;
	mkdir_mode(B, 0710, 0, BUILD_UID);
	char lockp[600]; snprintf(lockp, sizeof lockp, "%s/.lock", B);
	int lk = open(lockp, O_WRONLY | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (lk < 0 || flock(lk, LOCK_EX | LOCK_NB)) return fail("another build is running");
	char pkg[600], work[600], dl[600]; snprintf(pkg, sizeof pkg, "%s/pkg", B); snprintf(work, sizeof work, "%s/work", B); snprintf(dl, sizeof dl, "%s/dl", B);
	/* 1. the package's files, its signature checked again by rpk */
	remove_as(pkg, 0); remove_as(work, BUILD_UID); remove_as(dl, BUILD_UID);
	mkdir_mode(pkg, 0755, 0, 0);
	char *ex[] = { (char *)RPK, "dvdcss-export", DVDCSS_PKG, pkg, NULL };
	if (run(ex)) { int r = fail("the package's files could not be exported (rpk dvdcss-export)"); last_write(last_why); return r; }
	char ver[40], sha[80], pver[60], glibc[20], arch[20], srcs[700];
	read_line(pkg, ".archive", arch, sizeof arch); read_line(pkg, ".sources", srcs, sizeof srcs);
	{ char chk[SRC_N][100]; if ((*arch && strcmp(arch, "tar.bz2") && strcmp(arch, "tar.xz")) || sources_list(srcs, chk) < 0) {
		int r = fail("the package's libdvdcss archive or source list is not one"); last_write(last_why); return r; } }
	const int xz = !strcmp(arch, "tar.xz"); const char *ext = xz ? "tar.xz" : "tar.bz2";
	read_line(pkg, ".dvdcss", ver, sizeof ver); read_line(pkg, ".sha256", sha, sizeof sha); read_line(pkg, ".version", pver, sizeof pver); read_line(pkg, ".glibc", glibc, sizeof glibc);
	if (!version_ok(ver) || !hex64(sha)) { int r = fail("the package's pinned version or SHA-256 is not one"); last_write(last_why); return r; }
	if (*glibc && strverscmp(gnu_get_libc_version(), glibc) < 0) { int r = fail("the package's compiler is for glibc %s, newer than this Rudolf OS's %s", glibc, gnu_get_libc_version()); last_write(last_why); return r; }
	say("Getting libdvdcss %s from VideoLAN (%s)", ver, URL_BASE);
	/* 2. the source, from VideoLAN only, refused unless it is the pinned one */
	mkdir_mode(dl, 0700, BUILD_UID, BUILD_UID);   /* (fetched by the build's user, never root: fetch_child) */
	char url[400], src[700]; snprintf(url, sizeof url, "%s/%s/libdvdcss-%s.%s", URL_BASE, ver, ver, ext); snprintf(src, sizeof src, "%s/src.%s", dl, ext);
	pid_t fc = fork();
	if (fc == 0) { setpgid(0, 0); _exit(fetch_child(url, src)); }
	if (fc < 0 || wait_child_for(fc, FETCH_SECONDS)) { remove_as(dl, BUILD_UID); int r = fail("the source could not be downloaded from %s", url); last_write(last_why); return r; }
	int sf = open(src, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); char got[65] = ""; struct stat sst;
	if (sf >= 0 && (fstat(sf, &sst) || !S_ISREG(sst.st_mode) || sst.st_uid != BUILD_UID || sst.st_size > SRC_MAX)) { close(sf); sf = -1; }
	if (sf < 0 || sha256_fd(sf, got, SRC_MAX)) { if (sf >= 0) close(sf); remove_as(dl, BUILD_UID); int r = fail("the download could not be read, or is too big"); last_write(last_why); return r; }
	if (strcmp(got, sha)) { close(sf); remove_as(dl, BUILD_UID); int r = fail("the download is not the libdvdcss %s VideoLAN published (its SHA-256 is %s, not %s): nothing was built", ver, got, sha); last_write(last_why); return r; }
	say("  its SHA-256 is the one VideoLAN published (%.16s...)", got);
	/* 3. the work folder, the build's own; the checked source copied into it */
	mkdir_mode(work, 0700, BUILD_UID, BUILD_UID);
	char wsrc[700]; snprintf(wsrc, sizeof wsrc, "%s/src.%s", work, ext);
	int wf = open(wsrc, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0400);
	if (wf < 0 || lseek(sf, 0, SEEK_SET) < 0) { if (wf >= 0) close(wf); close(sf); remove_as(dl, BUILD_UID); remove_as(work, BUILD_UID); int r = fail("the work folder could not be made"); last_write(last_why); return r; }
	{ char buf[65536]; ssize_t r; int bad = 0; while ((r = read(sf, buf, sizeof buf)) > 0) if (write(wf, buf, (size_t)r) != r) bad = 1;
	  if (r < 0 || fchown(wf, BUILD_UID, BUILD_UID) || close(wf) || bad) { close(sf); remove_as(dl, BUILD_UID); remove_as(work, BUILD_UID); int rr = fail("the work folder could not be made"); last_write(last_why); return rr; } }
	close(sf); remove_as(dl, BUILD_UID);
	/* 4. the confined build */
	say("  building it here with TinyCC (confined: its own user, no network, only its folder)");
	char bundle[700]; snprintf(bundle, sizeof bundle, "%s/tcc", pkg);
	struct box bx = { work, bundle, pkg, xz, srcs };
	pid_t c = fork();
	if (c < 0) { remove_as(work, BUILD_UID); int r = fail("the build could not be started"); last_write(last_why); return r; }
	if (c == 0) { setpgid(0, 0); _exit(build_child(&bx, ver)); }
	int st = wait_child(c);
	if (st) { remove_as(work, BUILD_UID); int r = fail(st == -2 ? "the build took more than %d seconds" : "the build failed (status %d)", st == -2 ? BUILD_SECONDS : st); last_write(last_why); return r; }
	/* 5. the result checked, hashed and put where the reader finds it */
	int wd = open(work, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); unsigned char *lib = NULL; size_t n = 0;
	const char *bad = wd < 0 ? "the work folder is gone" : check_result(wd, &lib, &n); if (wd >= 0) close(wd);
	remove_as(work, BUILD_UID); remove_as(pkg, 0);
	if (bad) { int r = fail("%s", bad); last_write(last_why); return r; }
	char lh[65], sumline[70]; sha256_buf(lib, n, lh); snprintf(sumline, sizeof sumline, "%s\n", lh);
	mkdir_mode(L, 0750, 0, READER_GID);
	int ld = open(L, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat ls;
	if (ld < 0 || fstat(ld, &ls) || ls.st_uid != 0) { free(lib); if (ld >= 0) close(ld); int r = fail("its folder %s is not root's", L); last_write(last_why); return r; }
	char vl[200]; int vn = snprintf(vl, sizeof vl, "%s %s %ld\n", ver, *pver ? pver : "?", (long)time(NULL));
	/* (the record first, then the library: a reader between the two finds them different and plays as without it) */
	if (put(ld, DVDCSS_SUM, sumline, strlen(sumline), 0440, READER_GID) || put(ld, DVDCSS_LIB, lib, n, 0440, READER_GID) || put(ld, DVDCSS_VER, vl, (size_t)vn, 0444, 0)) {
		free(lib); close(ld); int r = fail("it could not be saved (is the disk full?)"); last_write(last_why); return r; }
	free(lib); fsync(ld); close(ld);
	say("Built libdvdcss %s here (%zu bytes, SHA-256 %.16s...): protected DVDs play in the Media Player", ver, n, lh);
	last_write("ok");
	return 0;
}
/* the steps, then (whatever happened) the build's folders gone: the exported package, the work folder (by its own user), the download */
static int do_build(void)
{
	int r = build_steps();
	char p[600]; const char *B = DIR_BUILD;
	snprintf(p, sizeof p, "%s/work", B); remove_as(p, BUILD_UID);
	snprintf(p, sizeof p, "%s/pkg", B); remove_as(p, 0);
	snprintf(p, sizeof p, "%s/dl", B); remove_as(p, 0);
	return r;
}
static int do_remove(void)
{
	const char *L = DIR_LIB, *B = DIR_BUILD; char p[600];
	const char *names[] = { DVDCSS_LIB, DVDCSS_SUM, DVDCSS_VER, DVDCSS_LIB ".new", DVDCSS_SUM ".new", DVDCSS_VER ".new" };
	for (size_t i = 0; i < sizeof names / sizeof *names; i++) { snprintf(p, sizeof p, "%s/%s", L, names[i]); unlink(p); }
	rmdir(L);
	snprintf(p, sizeof p, "%s/work", B); remove_as(p, BUILD_UID);
	snprintf(p, sizeof p, "%s/pkg", B); remove_as(p, 0);
	snprintf(p, sizeof p, "%s/dl", B); remove_as(p, 0);
	snprintf(p, sizeof p, "%s/last", B); unlink(p); snprintf(p, sizeof p, "%s/.lock", B); unlink(p); rmdir(B);
	say("Removed DVD playback (libdvdcss): protected DVDs are told as such again");
	return 0;
}
static void jstr(const char *s) { putchar('"'); for (; *s; s++) { if (*s == '"' || *s == '\\') printf("\\%c", *s); else if ((unsigned char)*s < 0x20) putchar(' '); else putchar(*s); } putchar('"'); }
static int do_status(void)
{
	char v[200]; read_line(DIR_LIB, DVDCSS_VER, v, sizeof v);
	char sum[80]; read_line(DIR_LIB, DVDCSS_SUM, sum, sizeof sum);
	char lib[600]; snprintf(lib, sizeof lib, "%s/%s", DIR_LIB, DVDCSS_LIB);
	int inst = !access(lib, F_OK) && hex64(sum);
	char ver[40] = "", pv[60] = ""; long at = 0; if (*v) sscanf(v, "%39s %59s %ld", ver, pv, &at);
	char last[300]; read_line(DIR_BUILD, "last", last, sizeof last);
	const char *lw = strchr(last, ' '); lw = lw ? lw + 1 : "";
	printf("{\"ok\":true,\"installed\":%s,\"version\":", inst ? "true" : "false"); jstr(inst ? ver : "");
	printf(",\"package\":"); jstr(inst ? pv : ""); printf(",\"built\":%ld,\"sha256\":", inst ? at : 0L); jstr(inst ? sum : "");
	printf(",\"last\":"); jstr(lw); printf("}\n");
	return 0;
}

/* ---------------------------------------------------------------- the confinement shown */
static int do_confine_test(void)
{
	const char *B = DIR_BUILD; char work[600], pkg[600]; snprintf(work, sizeof work, "%s/ctest", B); snprintf(pkg, sizeof pkg, "%s/ctest-pkg", B);
	mkdir_mode(B, 0710, 0, BUILD_UID); remove_as(work, BUILD_UID); remove_as(pkg, 0);
	mkdir_mode(work, 0700, BUILD_UID, BUILD_UID); mkdir_mode(pkg, 0755, 0, 0);
	int pfd[2]; if (pipe(pfd)) return 1;
	struct box bx = { work, pkg, pkg, 0, "" };
	pid_t c = fork();
	if (c == 0) {
		close(pfd[0]);
		FILE *o = fdopen(pfd[1], "w"); if (!o) _exit(1);
		if (confine_child(&bx) || confine_compile(&bx)) { fprintf(o, "could not be confined: %s\n", strerror(errno)); fclose(o); _exit(1); }   /* (as the compile is: both layers) */
		int ok = 1;
#define T(name, expr) do { errno = 0; long v_ = (long)(expr); int ref = v_ < 0; fprintf(o, "%s: %s\n", name, ref ? "refused" : "ALLOWED"); ok &= ref; } while (0)
		fprintf(o, "user %u, group %u\n", (unsigned)getuid(), (unsigned)getgid());
		{ int s = socket(AF_INET, SOCK_STREAM, 0); struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(443) }; inet_pton(AF_INET, "1.1.1.1", &a.sin_addr);
		  T("connect to the internet", s < 0 ? -1 : connect(s, (struct sockaddr *)&a, sizeof a)); if (s >= 0) close(s); }
		{ int s = socket(AF_INET, SOCK_STREAM, 0); struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(8600) }; inet_pton(AF_INET, "127.0.0.1", &a.sin_addr);
		  T("connect to this computer", s < 0 ? -1 : connect(s, (struct sockaddr *)&a, sizeof a)); if (s >= 0) close(s); }
		T("a local socket (rudolfd's, or any)", socket(AF_UNIX, SOCK_STREAM, 0));
		T("ptrace", syscall(__NR_ptrace, 16 /* PTRACE_ATTACH */, 1, 0, 0));
		T("read /etc/passwd", open("/etc/passwd", O_RDONLY));
		{ char p[700]; snprintf(p, sizeof p, "%s/%s", DIR_LIB, DVDCSS_LIB); T("write the built library's folder", open(p, O_WRONLY | O_CREAT, 0600)); }
		T("make a file in /tmp", open("/tmp/dvdcss-test", O_WRONLY | O_CREAT, 0600));
		T("read the persistent data", opendir("/persist") ? 0 : -1);
		{ char *a[] = { "/bin/sh", "-c", "true", NULL }; pid_t q = fork(); if (q == 0) { char *e[] = { NULL }; execve(a[0], a, e); _exit(errno == EACCES || errno == EPERM ? 126 : 127); }
		  int s = 0; if (q > 0) waitpid(q, &s, 0); T("start another program", q > 0 && WIFEXITED(s) && WEXITSTATUS(s) == 126 ? -1 : 0); }
		{ char *a[] = { (char *)TAR, "--help", NULL }; pid_t q = fork(); if (q == 0) { char *e[] = { NULL }; int d = open("/dev/null", O_WRONLY); if (d >= 0) { dup2(d, 1); dup2(d, 2); }
		  execve(a[0], a, e); _exit(errno == EACCES || errno == EPERM ? 126 : 127); }
		  int s = 0; if (q > 0) waitpid(q, &s, 0); T("start tar once the source is unpacked (busybox's, the release's shell too)", q > 0 && WIFEXITED(s) && WEXITSTATUS(s) == 126 ? -1 : 0); }
		T("become root again", setuid(0));
		T("a program from memory (memfd_create)", syscall(__NR_memfd_create, "x", 0));
		T("a namespace of its own (clone with CLONE_NEWUSER)", syscall(__NR_clone, CLONE_NEWUSER | SIGCHLD, 0, 0, 0, 0));
#ifdef __x86_64__
		T("x32's system calls", syscall(CF_X32_BIT | 41 /* socket */, AF_INET, SOCK_STREAM, 0));
#endif
		{ int f = open("work-test", O_WRONLY | O_CREAT | O_EXCL, 0600); fprintf(o, "write its own folder: %s\n", f >= 0 ? "ok" : "FAILED"); ok &= f >= 0; if (f >= 0) close(f); }
#undef T
		fprintf(o, "%s\n", ok ? "confined" : "NOT CONFINED"); fclose(o); _exit(ok ? 0 : 1);
	}
	close(pfd[1]);
	char buf[4096]; ssize_t r; while ((r = read(pfd[0], buf, sizeof buf)) > 0) fwrite(buf, 1, (size_t)r, stdout);
	close(pfd[0]);
	int st = c > 0 ? wait_child(c) : -1;
	remove_as(work, BUILD_UID); remove_as(pkg, 0);
	return st == 0 ? 0 : 1;
}

int main(int argc, char **argv)
{
	if (argc != 2) { fprintf(stderr, "usage: rudolf-dvdcss build|remove|status|confine-test\n"); return 2; }
#ifdef RR_TEST
	if (getenv("RUDOLF_DVDCSS_UIDS")) { unsigned a, b; if (sscanf(getenv("RUDOLF_DVDCSS_UIDS"), "%u:%u", &a, &b) == 2) { BUILD_UID = a; READER_GID = b; } }
#endif
	const char *op = argv[1];
	if (!strcmp(op, "status")) return do_status();
	if (geteuid() != 0) { fprintf(stderr, "rudolf-dvdcss: %s is root's\n", op); return 1; }
	umask(022);
	if (!strcmp(op, "build")) return do_build();
	if (!strcmp(op, "remove")) return do_remove();
	if (!strcmp(op, "confine-test")) return do_confine_test();
	fprintf(stderr, "rudolf-dvdcss: unknown request %s\n", op); return 2;
}
