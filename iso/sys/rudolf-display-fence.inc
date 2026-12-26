/* (included by rudolf-display.c, not built on its own: hence .inc) ------------ the fence
 * 1.6.5 (docs/plan-1.6.5.md Part 8, item 2). rudolf-display is the user rdisplay (rudolf-display-user.inc): a mistake in how it reads an
 * app's window is no longer a way to root, but it still gave whoever used it what any user has: programs started, the network, every
 * file open to all. The fence takes that away: once the display is open and before any app's window is looked at, the process puts
 * itself behind two of the kernel's own walls, for good:
 *   - files (Landlock): FENCE_FILES below and nothing else. Its own folder is the only place where it makes or changes a file, and there
 *     only plain files: no link, pipe, socket or folder for somebody else to trip over. No program may be run, from anywhere.
 *     No signal to a process outside, no TCP.
 *   - system calls (seccomp): FENCE_CALLS below and nothing else, so no program, process or socket is made, and nobody else's memory is
 *     looked at. Memory is never made executable (code brought in cannot run), and a device is only asked what it is (EVIOCG...):
 *     it cannot take the keyboard for itself or change what a key means. A refused call fails (EPERM) and is in the kernel's log,
 *     from where rudolfd puts it in the health log (confine_tick).
 * What was open before stays open and needs no rule: the X server's connection, the framebuffer and the software display's picture, the
 * log, the socket to rudolfd. A device plugged in later is opened through the same folders, so the fence never refuses one.
 *
 * The lists are from traced runs of everything it does (wm165_t.py's phases on each engine; dispuser165_t.sh), and that test takes each
 * out in turn. The switch is rudolfd's own: rudolf.confine=off or log at the start-up, or the word in /persist/etc/rudolf-confine
 * (both root's; "log": nothing is refused, the calls it would refuse are logged). Without a word it is on.
 * If the kernel cannot do one of the two, the other is still put up, rudolf-display goes on as rdisplay, and the session says it in the
 * health log: never a reason to run as root, and never one to leave a computer without its keyboard. */
#include "rudolf-confine.h"
#ifndef FENCE_SWITCH
#define FENCE_SWITCH "/persist/etc/rudolf-confine"
#endif

static const struct cf_rule FENCE_FILES[] = {
	{ "/dev/input", CF_R | CF_FS_IOCTL_DEV },              /* keyboards, mice, touchscreens, also one that comes later */
	{ DISP_DIR, CF_R | CF_FS_WRITE_FILE | CF_FS_TRUNCATE | CF_FS_MAKE_REG | CF_FS_REMOVE_FILE },   /* its own files, each written anew and renamed */
	{ DISP_RUN, CF_FS_READ_FILE },                         /* what root tells it: wm-ask, wmcmd, strut, pointer, power-now, screen-actual (each replaced whole: so the folder) */
	{ DISP_RUN "/inhibit", CF_R },                         /* the apps that hold the screen on, */
	{ "/proc", CF_FS_READ_FILE },                          /* and whether each still runs (/proc/PID/comm) */
	{ "/sys/class", CF_R | CF_FS_WRITE_FILE },             /* the backlights and the chargers: links, */
	{ "/sys/devices", CF_R | CF_FS_WRITE_FILE },           /* into here. Written: a backlight's bl_power, the one file there its user may write */
	{ "/etc", CF_FS_READ_FILE },                           /* rudolf-monitors (replaced whole too) */
};

#ifndef FENCE_WITHOUT
#define FENCE_WITHOUT -1   /* (dispuser165_t.sh takes each out in turn: a rule's number, or 100 and a call's) */
#endif
static const int FENCE_CALLS[] = {
	/* 1. what a day's work asks (dispuser165_t.sh does it, traced; by the name this machine has where there are two), first what every turn does */
#ifdef SYS_poll
	SYS_poll,
#else
	SYS_ppoll,
#endif
	SYS_recvmsg, SYS_read, SYS_writev, SYS_write, SYS_openat, SYS_close, SYS_newfstatat, SYS_ioctl /* (which: fence_words) */, SYS_fstat, SYS_fcntl, SYS_getdents64,
	SYS_sendto,   /* (what it asks of rudolfd, over the socket made before) */
#ifdef SYS_access
	SYS_access, SYS_readlink, SYS_rename,
#else
	SYS_faccessat, SYS_readlinkat, SYS_renameat,
#endif
	SYS_geteuid, SYS_rt_sigreturn, SYS_exit_group,
#define FENCE_SEEN 19   /* (of 1: for the test) */
	/* 2. now and then: an answer of the X server read another way (libxcb), memory for more windows or a big picture (never executable: fence_words), a note of its own taken back */
	SYS_recvfrom, SYS_brk, SYS_mmap, SYS_munmap, SYS_unlinkat,
#ifdef SYS_unlink
	SYS_unlink,
#endif
	/* 3. not seen, and needed in a case the runs did not have: the clock where the kernel cannot give the time without a call (some
	   computers' own clocks), a wait gone on with after sleep, the C library's locks, its end by abort */
	SYS_clock_gettime, SYS_gettimeofday, SYS_restart_syscall, SYS_clock_nanosleep, SYS_mremap, SYS_mprotect, SYS_madvise, SYS_futex, SYS_getrandom, SYS_lseek, SYS_rt_sigaction, SYS_rt_sigprocmask, SYS_getpid, SYS_gettid,
	SYS_tgkill /* (itself only, by the first wall) */, SYS_exit,
#ifdef SYS_time
	SYS_time,
#endif
	/* 4. the same as in 1 by the C library's other names, so that a newer one does not end the display */
	SYS_ppoll, SYS_faccessat, SYS_readlinkat, SYS_renameat,
#ifdef SYS_renameat2
	SYS_renameat2,
#endif
#ifdef SYS_faccessat2
	SYS_faccessat2,
#endif
#ifdef SYS_statx
	SYS_statx,
#endif
};

/* what an allowed call may be asked for: a filter of its own in front of the list's (the kernel asks both, the stricter answer wins) */
static int fence_words(int mode)
{
	const uint32_t NO = mode == CF_ON ? (SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA)) : SECCOMP_RET_LOG;
#define FD_NR offsetof(struct seccomp_data, nr)
#define FD_ARG(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (the low half: both machines are little-endian, and these are 32 bits wide) */
	struct sock_filter p[] = {
		BPF_STMT(BPF_LD | BPF_W | BPF_ABS, FD_NR),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_ioctl, 4, 0),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_mmap, 1, 0),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, SYS_mprotect, 0, 7),
		BPF_STMT(BPF_LD | BPF_W | BPF_ABS, FD_ARG(2)),                       /* memory: executable? */
		BPF_JUMP(BPF_JMP | BPF_JSET | BPF_K, PROT_EXEC, 4, 5),
		BPF_STMT(BPF_LD | BPF_W | BPF_ABS, FD_ARG(1)),                       /* a device: EVIOCG... (read, type 'E'), or the framebuffer off and on */
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, FBIOBLANK, 3, 0),
		BPF_STMT(BPF_ALU | BPF_AND | BPF_K, 0xC000FF00u),
		BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, 0x80004500u, 1, 0),
		BPF_STMT(BPF_RET | BPF_K, NO),
		BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW),
	};
#undef FD_NR
#undef FD_ARG
	struct sock_fprog fp = { sizeof p / sizeof *p, p };
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp) ? -1 : 0;
}

static int fence_mode = CF_OFF, fence_files;   /* (read as root, before it is a user's: become_user) */
static int ask_send(int k);
static void fence_up(void)
{
	if (geteuid() == 0) return;   /* (as root, in the tests and the session's way out: as before 1.6.5) */
	int calls = 0; char s[64]; ask_send(0);
	if (fence_mode == CF_ON) {
		enum { N = sizeof FENCE_FILES / sizeof *FENCE_FILES }; struct cf_rule r[N]; int n = 0;
		for (int i = 0; i < N; i++) if (i != FENCE_WITHOUT) r[n++] = FENCE_FILES[i];
		int rc = cf_landlock(r, n, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
		if (rc) fprintf(stderr, "rudolf-display: no fence around its files: %s\n", rc > 0 ? "this kernel has no Landlock" : strerror(errno));
		fence_files = !rc;
	}
	if (fence_mode != CF_OFF) {
		enum { N = sizeof FENCE_CALLS / sizeof *FENCE_CALLS }; int c[N], n = 0;
		for (int i = 0; i < N; i++) if (i + 100 != FENCE_WITHOUT) c[n++] = FENCE_CALLS[i];
		if (fence_words(fence_mode) || cf_seccomp(c, n, NULL, 0, 1, fence_mode)) fprintf(stderr, "rudolf-display: no fence around its system calls: %s\n", strerror(errno));
		else calls = 1;
	}
	/* (one word a wall, for the session: "files calls" is the whole fence) */
	snprintf(s, sizeof s, "%s\n", fence_mode == CF_OFF ? "off" : fence_mode == CF_LOG ? "log" : fence_files && calls ? "files calls" : fence_files ? "files" : calls ? "calls" : "none");
	dput("fence", s, strlen(s)); fprintf(stderr, "rudolf-display: the fence: %s", s);
}
