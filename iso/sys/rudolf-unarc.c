/*
 * rudolf-unarc - RAR and 7-Zip archives listed and unpacked, confined (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 29;
 * the owner, 2026-12-23: "Write the plan and build it now for 1.6.4").
 *
 * These archives come from strangers, and the code that reads them (libarchive's RAR, RAR 5 and 7-Zip readers, with liblzma
 * and the others it uses) has had memory faults found in it before. So the archive is never read by rudolfd, by a root
 * script or by the page: only by this program, which
 *   - opens the archive (read-only) and the folder to unpack into before it reads a byte of it;
 *   - as root (Emu's shared library only) becomes the user `unarc`, who owns nothing else;
 *   - then confines itself for good (confine() below): no new privileges, no capabilities, no core file, no more
 *     processes, 1.25 GB of memory at most; Landlock with nothing readable at all and only that one folder to make files
 *     and folders in, no TCP, no signals or abstract sockets outside itself; seccomp with a short list of system calls
 *     (read, write, the memory calls without executable pages, and to unpack openat, mkdirat and utimensat, which Landlock
 *     holds to the folder), everything else refused and written to the kernel's audit log. Always on: not behind rudolfd's
 *     confinement switch.
 *   - reads only these three formats (no other format's or filter's reader is even enabled);
 *   - writes plain files and folders only, each made here with O_NOFOLLOW under the folder's own descriptor: never a link,
 *     a device or a pipe, never a name with "..", an absolute path, a drive letter or a control character (one such name
 *     refuses the whole archive), never more bytes than the archive's own list says a file has.
 * A password, an archive in several parts, a dictionary larger than the memory allowed: refused with a plain line.
 *
 *   rudolf-unarc kind FILE                 "rar", "rar-part" (one part of several), "7z" or "no", by the first bytes alone
 *   rudolf-unarc list FILE                 "e SIZE NAME" a line (NAME ends in / for a folder), then "rc 0"; or "unarc WHY"
 *                                          (locked, part, damaged TEXT, toomany, memory) and "rc N" (the lines dlzip.sh reads)
 *   rudolf-unarc extract [-j] FILE DIR [NAMES]
 *                                          into DIR (there, empty or not): " extracting: NAME" before each file, "crc error"
 *                                          after one whose checksum fails, "unarc WHY" (those, and: outside NAME, toobig NAME);
 *                                          -j: every file at DIR's top, by its last name; NAMES: a file of the names to take,
 *                                          one a line (as list gave them). Status 0, or 2 and up.
 *   rudolf-unarc confine-test DIR          confined as for extract, then tries what it must not do and says how each went
 *
 * Built with libarchive (the build machine's Ubuntu package, with its security updates; systools/addunarc.sh puts it and
 * what it needs in the base layer).   gcc -O2 -o rudolf-unarc rudolf-unarc.c -larchive
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <iconv.h>
#include <locale.h>
#include <pwd.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <time.h>
#include <archive.h>
#include <archive_entry.h>
#include "rudolf-confine.h"

#define MAX_ENTRIES 100000
#define MAX_DEPTH 64
#define MEM_LIMIT (1280ULL << 20)

static char OUTBUF[1 << 16];
static void say(const char *fmt, ...) { va_list ap; va_start(ap, fmt); vprintf(fmt, ap); va_end(ap); putchar('\n'); fflush(stdout); }
static void die(int st, const char *fmt, ...) { va_list ap; va_start(ap, fmt); printf("unarc "); vprintf(fmt, ap); va_end(ap); putchar('\n'); printf("rc %d\n", st); fflush(stdout); _exit(st); }

/* ---------------------------------------------------------------- what it is, by its first bytes (nothing parsed by a library) */
static int vint(const unsigned char *b, size_t n, size_t *i, uint64_t *v)
{
	*v = 0; for (int s = 0; s < 70 && *i < n; s += 7) { unsigned char c = b[(*i)++]; *v |= (uint64_t)(c & 0x7f) << s; if (!(c & 0x80)) return 1; }
	return 0;
}
static const char *kind_of(int fd)
{
	unsigned char b[64]; ssize_t n = pread(fd, b, sizeof b, 0); if (n < 8) return "no";
	if (!memcmp(b, "7z\xBC\xAF\x27\x1C", 6)) return "7z";
	if (!memcmp(b, "Rar!\x1A\x07\x00", 7)) {   /* RAR 1.5 to 4: the main header follows; its flag 1 says "a volume" */
		if (n >= 12 && b[9] == 0x73 && ((b[10] | b[11] << 8) & 1)) return "rar-part";
		return "rar"; }
	if (!memcmp(b, "Rar!\x1A\x07\x01\x00", 8)) {   /* RAR 5: CRC, size, type, header flags, (extra size), archive flags */
		size_t i = 12; uint64_t sz, ty, hf, x, af;
		if (vint(b, (size_t)n, &i, &sz) && vint(b, (size_t)n, &i, &ty) && vint(b, (size_t)n, &i, &hf) && ty == 1
		    && (!(hf & 1) || vint(b, (size_t)n, &i, &x)) && vint(b, (size_t)n, &i, &af) && (af & 1)) return "rar-part";
		return "rar"; }
	return "no";
}

/* ---------------------------------------------------------------- the confinement */
#define ARCH_NR offsetof(struct seccomp_data, arch)
#define SYS_NR offsetof(struct seccomp_data, nr)
#define ARG_LO(i) (offsetof(struct seccomp_data, args) + 8 * (i))
static const int CALLS_OK[] = {
	__NR_read, __NR_pread64, __NR_readv, __NR_write, __NR_writev, __NR_pwrite64, __NR_lseek, __NR_close, __NR_fstat, __NR_newfstatat,
	__NR_fcntl, __NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_exit, __NR_exit_group,
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_clock_gettime, __NR_getrandom, __NR_gettid, __NR_getpid, __NR_restart_syscall,
};
static const int CALLS_WRITE[] = { __NR_openat, __NR_mkdirat, __NR_utimensat, __NR_ftruncate };   /* (to unpack: Landlock holds them to the folder) */
static const int CALLS_EACCES[] = { __NR_socket, __NR_clone,
#ifdef __NR_clone3
	__NR_clone3,
#endif
#ifdef __NR_open
	__NR_open, __NR_fork, __NR_vfork,
#endif
};
static int seccomp_install(int writing)
{
	struct sock_filter p[200]; int k = 0;
	const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA), ACC = SECCOMP_RET_ERRNO | (EACCES & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, v, t, f))
	ST(BPF_LD | BPF_W | BPF_ABS, ARCH_NR);
	JMP(CF_ARCH, 1, 0); ST(BPF_RET | BPF_K, SECCOMP_RET_KILL_PROCESS);
	ST(BPF_LD | BPF_W | BPF_ABS, SYS_NR);
#ifdef __x86_64__
	p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JGE | BPF_K, CF_X32_BIT, 0, 1); ST(BPF_RET | BPF_K, NO);
#endif
	for (size_t i = 0; i < sizeof CALLS_OK / sizeof *CALLS_OK; i++) { JMP((uint32_t)CALLS_OK[i], 0, 1); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW); }
	for (size_t i = 0; i < sizeof CALLS_WRITE / sizeof *CALLS_WRITE; i++) { JMP((uint32_t)CALLS_WRITE[i], 0, 1); ST(BPF_RET | BPF_K, writing ? SECCOMP_RET_ALLOW : ACC); }
	for (size_t i = 0; i < sizeof CALLS_EACCES / sizeof *CALLS_EACCES; i++) { JMP((uint32_t)CALLS_EACCES[i], 0, 1); ST(BPF_RET | BPF_K, ACC); }
	/* mmap and mprotect: never executable memory */
	JMP(__NR_mmap, 1, 0); JMP(__NR_mprotect, 0, 4);
	ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(2));
	p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 0, 1);
	ST(BPF_RET | BPF_K, NO); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
	/* (a lone tgkill to itself, for abort()) */
	JMP(__NR_tgkill, 0, 4);
	ST(BPF_LD | BPF_W | BPF_ABS, ARG_LO(0));
	JMP((uint32_t)getpid(), 0, 1); ST(BPF_RET | BPF_K, SECCOMP_RET_ALLOW);
	ST(BPF_RET | BPF_K, NO);
	ST(BPF_RET | BPF_K, NO);
#undef ST
#undef JMP
	struct sock_fprog fp = { (unsigned short)k, p };
	if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp) == 0) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) == 0 ? 0 : -1;
}
static int ll_on; static unsigned EUID_AFTER;
static unsigned getresuid_now(void) { return EUID_AFTER; }
/* dir: the one folder files and folders may be made in (NULL: none, to list). dfd: that folder, open (as root it is given to unarc) */
static void confine(const char *dir, int dfd)
{
	struct rlimit z = { 0, 0 }, mem = { MEM_LIMIT, MEM_LIMIT }, files = { 96, 96 };
	if (geteuid() == 0) {   /* (Emu's shared library is root's script: never a parser as root) */
		const char *un = getenv("UNARC_USER"); struct passwd *pw = getpwnam(un && *un ? un : "unarc");
		if (!pw || !pw->pw_uid) die(2, "damaged this build has no user for unpacking (unarc)");
		if (dfd >= 0 && fchown(dfd, pw->pw_uid, pw->pw_gid)) die(2, "damaged the folder could not be given to the unpacker");
		if (setgroups(0, NULL) || setgid(pw->pw_gid) || setuid(pw->pw_uid) || geteuid() == 0) die(2, "damaged the unpacker could not leave root");
	}
	setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_NPROC, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die(2, "damaged could not confine itself (no_new_privs)");
	cf_caps_bound(0); cf_caps(0);
	struct cf_rule r[1] = { { dir, CF_FS_READ_DIR | CF_FS_WRITE_FILE | CF_FS_TRUNCATE | CF_FS_MAKE_REG | CF_FS_MAKE_DIR } };
	int ll = cf_landlock(dir ? r : NULL, dir ? 1 : 0, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
	if (ll < 0) die(2, "damaged could not confine itself (Landlock)");
	if (ll == 1) fprintf(stderr, "unarc: this kernel has no Landlock: confined by seccomp alone\n"); else ll_on = 1;
	EUID_AFTER = geteuid();
	if (seccomp_install(dir != NULL)) die(2, "damaged could not confine itself (seccomp)");
}

/* ---------------------------------------------------------------- names */
/* 0: a name to use (its parts in c[], n of them; a folder's "/" at the end taken off); 1: to leave out (empty, a control
   character, too long, too deep); 2: it points outside the archive: the whole archive is refused */
static int name_parts(char *s, char **c, int *n)
{
	*n = 0; size_t l = strlen(s); if (!l || l > 4000) return 1;
	for (size_t i = 0; i < l; i++) if ((unsigned char)s[i] < 0x20 || s[i] == 0x7f) return 1;
	if (s[0] == '/' || s[0] == '\\' || (((s[0] | 32) >= 'a' && (s[0] | 32) <= 'z') && s[1] == ':')) return 2;
	for (char *p = s; *p; p++) if (p[0] == '.' && p[1] == '.' && (p == s || p[-1] == '/' || p[-1] == '\\') && (!p[2] || p[2] == '/' || p[2] == '\\')) return 2;
	for (char *sv, *t = strtok_r(s, "/", &sv); t; t = strtok_r(NULL, "/", &sv)) {
		if (!strcmp(t, ".")) continue;
		if (strlen(t) > 255 || *n >= MAX_DEPTH) return 1;
		c[(*n)++] = t; }
	return *n ? 0 : 1;
}
static const char *entry_name(struct archive_entry *e)
{
	const char *n = archive_entry_pathname_utf8(e); if (!n) n = archive_entry_pathname(e);
	return n;
}
static int why_locked(const char *m) { return m && (strstr(m, "ncrypt") || strstr(m, "assphrase") || strstr(m, "assword")); }
static int why_crc(const char *m) { return m && (strstr(m, "CRC") || strstr(m, "hecksum") || strstr(m, "crc")); }
static struct archive *open_arc(int fd)
{
	struct archive *a = archive_read_new(); if (!a) die(2, "memory");
	archive_read_support_format_rar(a); archive_read_support_format_rar5(a); archive_read_support_format_7zip(a);
	if (archive_read_open_fd(a, fd, 1 << 16) != ARCHIVE_OK) { const char *m = archive_error_string(a); if (why_locked(m)) die(3, "locked"); die(3, "damaged %s", m ? m : "not an archive Rudolf OS reads"); }
	return a;
}
static void read_fail(struct archive *a, int st)
{
	const char *m = archive_error_string(a); int en = archive_errno(a);
	if (why_locked(m)) die(st, "locked");
	if (en == ENOMEM || (m && (strstr(m, "emory") || strstr(m, "allocate")))) die(st, "memory");
	die(st, "damaged %s", m ? m : "the archive ends too soon");
}

/* ---------------------------------------------------------------- list */
static int do_list(int fd)
{
	struct archive *a = open_arc(fd); struct archive_entry *e; int r, n = 0, locked = 0;
	while ((r = archive_read_next_header(a, &e)) != ARCHIVE_EOF) {
		if (r < ARCHIVE_WARN) read_fail(a, 3);
		if (archive_entry_is_encrypted(e)) locked = 1;
		if (++n > MAX_ENTRIES) die(3, "toomany");
		const char *nm = entry_name(e); mode_t t = archive_entry_filetype(e); if (!nm) continue;
		char buf[4100]; snprintf(buf, sizeof buf, "%s", nm); char *c[MAX_DEPTH]; int k, bad = name_parts(buf, c, &k);
		if (bad == 2) { printf("e 0 %s\n", nm); continue; }   /* (shown: dlzip.sh refuses the archive for it, saying which) */
		if (bad || (t != AE_IFREG && t != AE_IFDIR)) continue;
		printf("e %lld ", t == AE_IFDIR ? 0LL : (long long)(archive_entry_size_is_set(e) ? archive_entry_size(e) : 0));
		for (int i = 0; i < k; i++) printf("%s%s", i ? "/" : "", c[i]);
		printf("%s\n", t == AE_IFDIR ? "/" : "");
	}
	if (archive_read_has_encrypted_entries(a) > 0) locked = 1;
	if (locked) die(3, "locked");
	say("rc 0"); return 0;
}

/* ---------------------------------------------------------------- extract */
static char **SEL; static int NSEL;
static int sel_cmp(const void *a, const void *b) { return strcmp(*(char *const *)a, *(char *const *)b); }
static void sel_load(const char *f)
{
	FILE *F = fopen(f, "r"); if (!F) die(2, "damaged the list of names could not be read");
	char *l = NULL; size_t cap = 0; ssize_t n; int room = 0;
	while ((n = getline(&l, &cap, F)) > 0) { if (l[n - 1] == '\n') l[--n] = 0; if (!n) continue;
		if (NSEL >= room) { room = room ? room * 2 : 256; SEL = realloc(SEL, (size_t)room * sizeof *SEL); if (!SEL) die(2, "memory"); }
		SEL[NSEL++] = strdup(l); }
	free(l); fclose(F); qsort(SEL, (size_t)NSEL, sizeof *SEL, sel_cmp);
}
/* the folder parts c[0..n-1] under top, made as needed, each opened without following a link: its descriptor, or -1 */
static int dir_at(int top, char **c, int n)
{
	int d = fcntl(top, F_DUPFD_CLOEXEC, 0); if (d < 0) return -1;
	for (int i = 0; i < n; i++) {
		if (mkdirat(d, c[i], 0755) && errno != EEXIST) { int en = errno; close(d); errno = en; return -1; }
		int x = openat(d, c[i], O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); { int en = errno; close(d); errno = en; } if (x < 0) return -1; d = x; }
	return d;
}
static int do_extract(int fd, int dfd, int flat)
{
	struct archive *a = open_arc(fd); struct archive_entry *e; int r, n = 0;
	while ((r = archive_read_next_header(a, &e)) != ARCHIVE_EOF) {
		if (r < ARCHIVE_WARN) read_fail(a, 2);
		if (archive_entry_is_encrypted(e)) die(2, "locked");
		if (++n > MAX_ENTRIES) die(2, "toomany");
		const char *nm = entry_name(e); mode_t t = archive_entry_filetype(e); if (!nm) continue;
		char buf[4100], shown[4100]; snprintf(buf, sizeof buf, "%s", nm); char *c[MAX_DEPTH]; int k, bad = name_parts(buf, c, &k);
		if (bad == 2) die(4, "outside %s", nm);
		if (bad || (t != AE_IFREG && t != AE_IFDIR)) continue;   /* (links, devices, pipes: never made) */
		{ size_t o = 0; shown[0] = 0; for (int i = flat ? k - 1 : 0; i < k; i++) o += (size_t)snprintf(shown + o, sizeof shown - o, "%s%s", o ? "/" : "", c[i]); }
		if (t == AE_IFDIR) { if (!flat) { int d = dir_at(dfd, c, k); if (d >= 0) close(d); } continue; }
		if (SEL) { char full[4100]; size_t o = 0; full[0] = 0; for (int i = 0; i < k; i++) o += (size_t)snprintf(full + o, sizeof full - o, "%s%s", i ? "/" : "", c[i]);
			const char *key = full; if (!bsearch(&key, SEL, (size_t)NSEL, sizeof *SEL, sel_cmp)) continue; }
		/* (a name another entry already has as the other kind, a file where a folder is: left out; anything else stops it) */
		int d = dir_at(dfd, c, flat ? 0 : k - 1); if (d < 0) { if (errno == EEXIST || errno == ENOTDIR || errno == ELOOP) continue; die(5, "damaged a folder could not be made (%s)", strerror(errno)); }
		int f = openat(d, c[k - 1], O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644); { int en = errno; close(d); errno = en; }
		if (f < 0) { if (errno == EISDIR || errno == ELOOP) continue; die(5, "damaged a file could not be written (%s)", strerror(errno)); }
		printf(" extracting: %s\n", shown); fflush(stdout);
		long long lim = archive_entry_size_is_set(e) ? (long long)archive_entry_size(e) : -1, end = 0;
		const void *b; size_t len; la_int64_t off;
		while ((r = archive_read_data_block(a, &b, &len, &off)) != ARCHIVE_EOF) {
			if (r <= ARCHIVE_WARN) { const char *m = archive_error_string(a);   /* (a 7-Zip's failed checksum is only a warning to libarchive) */
				if (why_crc(m)) { close(f); say("crc error"); say("rc 2"); _exit(2); }
				if (r < ARCHIVE_WARN) { close(f); read_fail(a, 2); } }
			if (off < 0 || (lim >= 0 && (long long)(off + (la_int64_t)len) > lim)) { close(f); die(6, "toobig %s", shown); }
			const char *q = b; size_t left = len; la_int64_t at = off;
			while (left) { ssize_t w = pwrite(f, q, left, at); if (w <= 0) { if (w < 0 && errno == EINTR) continue; close(f); die(errno == EFBIG ? 6 : 5, errno == EFBIG ? "toobig %s" : "damaged a file could not be written (%s)", errno == EFBIG ? shown : strerror(errno)); }
				q += w; left -= (size_t)w; at += w; }
			if ((long long)(off + (la_int64_t)len) > end) end = (long long)(off + (la_int64_t)len);
		}
		if (lim > end && ftruncate(f, lim)) {}   /* (a file that ends in a hole) */
		if (archive_entry_mtime_is_set(e)) { struct timespec ts[2] = { { 0, UTIME_OMIT }, { archive_entry_mtime(e), archive_entry_mtime_nsec(e) } }; futimens(f, ts); }
		close(f);
	}
	say("rc 0"); return 0;
}

/* ---------------------------------------------------------------- confine-test: what must not work, tried */
static int do_test(const char *dir, int dfd)
{
	confine(dir, dfd);
	say("user %s", getresuid_now() ? "not root" : "root");
	say("landlock %s", ll_on ? "on" : "none in this kernel");
	int f = open("/etc/passwd", O_RDONLY); say("read /etc/passwd: %s", f >= 0 ? "ALLOWED" : "refused"); if (f >= 0) close(f);
	f = open("/tmp/rudolf-unarc-test-outside", O_WRONLY | O_CREAT, 0600); say("write outside the folder: %s", f >= 0 ? "ALLOWED" : "refused"); if (f >= 0) close(f);
	f = openat(dfd, "inside", O_WRONLY | O_CREAT | O_NOFOLLOW, 0644); say("write inside the folder: %s", f >= 0 ? "allowed" : "REFUSED"); if (f >= 0) close(f);
	say("link inside the folder: %s", symlinkat("/etc/passwd", dfd, "link") ? "refused" : "ALLOWED");
	f = socket(AF_INET, SOCK_STREAM, 0); say("network socket: %s", f >= 0 ? "ALLOWED" : "refused");
	say("start a program: %s", execl("/bin/true", "true", (char *)NULL) ? "refused" : "ALLOWED");
	void *m = mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); say("executable memory: %s", m == MAP_FAILED ? "refused" : "ALLOWED");
	say("another process: %s", fork() < 0 ? "refused" : "ALLOWED");
	say("remove a file: %s", unlinkat(dfd, "inside", 0) ? "refused" : "ALLOWED");
	return 0;
}

int main(int argc, char **argv)
{
	setvbuf(stdout, OUTBUF, _IOFBF, sizeof OUTBUF);   /* (its buffer now: nothing is asked of the terminal once confined) */
	setlocale(LC_CTYPE, "C.UTF-8"); tzset();   /* (the time zone read now: old archives keep local times) */
	{ iconv_t c = iconv_open("UTF-8", "UTF-16LE"); if (c != (iconv_t)-1) iconv_close(c); c = iconv_open("UTF-8", "UTF-16BE"); if (c != (iconv_t)-1) iconv_close(c); }   /* (what the names need, found before the confinement) */
	const char *op = argc > 1 ? argv[1] : "";
	if (!strcmp(op, "kind") && argc == 3) {
		int fd = open(argv[2], O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (fd < 0) { say("no"); return 1; }
		confine(NULL, -1); say("%s", kind_of(fd)); return 0; }
	if (!strcmp(op, "list") && argc == 3) {
		int fd = open(argv[2], O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (fd < 0) die(3, "damaged the file is not there");
		confine(NULL, -1);
		const char *k = kind_of(fd); if (!strcmp(k, "no")) die(3, "damaged not a RAR or 7-Zip archive"); if (!strcmp(k, "rar-part")) die(3, "part");
		return do_list(fd); }
	if (!strcmp(op, "extract") && argc >= 4) {
		int ai = 2, flat = 0; if (!strcmp(argv[ai], "-j")) { flat = 1; ai++; }
		if (argc - ai < 2 || argc - ai > 3) goto usage;
		int fd = open(argv[ai], O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (fd < 0) die(2, "damaged the file is not there");
		int dfd = open(argv[ai + 1], O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (dfd < 0) die(2, "damaged the folder to unpack into is not there");
		if (argc - ai == 3) sel_load(argv[ai + 2]);
		confine(argv[ai + 1], dfd);
		const char *k = kind_of(fd); if (!strcmp(k, "no")) die(2, "damaged not a RAR or 7-Zip archive"); if (!strcmp(k, "rar-part")) die(2, "part");
		return do_extract(fd, dfd, flat); }
	if (!strcmp(op, "confine-test") && argc == 3) {
		int dfd = open(argv[2], O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (dfd < 0) { say("no folder"); return 2; }
		return do_test(argv[2], dfd); }
usage:
	fprintf(stderr, "usage: rudolf-unarc kind FILE | list FILE | extract [-j] FILE DIR [NAMES] | confine-test DIR\n"); return 64;
}
