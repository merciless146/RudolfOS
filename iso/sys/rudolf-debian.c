/* rudolf-debian: Debian 13 beside Rudolf OS, in its own user, mount, process, IPC and host-name namespaces.
 * Run by rudolfd as root. GPL-2.0-or-later.
 *
 *   rudolf-debian status                    installed=, version=, running=, size= (key=value lines)
 *   rudolf-debian setup PASSWORD-FILE [--tools FILE]   download, check, unpack /persist/debian; set the Linux password;
 *                                           (1.6.3 Part 33) then install the starting tools named in FILE (ids of TOOLS, one
 *                                           a line; anything else refused before setup starts)
 *   rudolf-debian tools                     (1.6.3 Part 33) the starting tools setup can install (JSON): the page's list
 *   rudolf-debian start | stop              the namespaces' first process (started by any command on demand)
 *   rudolf-debian run [--root] [--cwd D] [--log FILE] [--bg] [--nonet] [--only D] -- CMD ARGS...   (--nonet: no network;
 *                                           1.6.1 --only D: nothing of the person's but the folder D, for Blitzen's programs)
 *   rudolf-debian pty ID [--root] [--cwd D] terminal server on /run/rudolf/term/ID.sock (see below); its shell starts in the
 *                                           folder D, Debian's name for it (1.6.5)
 *   rudolf-debian apps                      launchers of installed graphical apps (JSON)
 *   rudolf-debian launch APP-ID             start one of them as the user
 *   rudolf-debian update                    apt-get update + upgrade (as Debian's root)
 *   rudolf-debian wine                      install Wine (Windows programs), as Debian's root; 1.6.3: with Wine Gecko
 *   rudolf-debian remove                    stop and delete Debian
 *   rudolf-debian rebind                    (1.5.6) the signed-in account's folders, as Rudolf OS has them now
 *   rudolf-debian debinfo FILE.deb          (1.5.6) the package's name, version... (dpkg-deb -f, as the user)
 *   rudolf-debian deb FILE.deb              (1.5.6) install a package from a file, with what it needs (apt-get)
 *   rudolf-debian runfile appimage|bin FILE (1.5.7) run a Linux program that needs no installing, as the user
 *   rudolf-debian keepfile FILE NAME        (1.5.7) ...and put it in the Start menu (a launcher of the person's)
 *   (1.6.5: packages' services inside Debian, and its systemctl: rudolf-svc.c, given to Debian by rudolf-svchook.h)
 *   (1.6.5: Debian's system D-Bus, to read: rudolf-sysbus.c, a process outside Debian, placed by rudolf-sysbushook.h)
 *   rudolf-debian services                  (1.6.5) those services for Task Manager (JSON); Debian is not started for it
 *   rudolf-debian service stop|restart UNIT [--user]    one of them (--user: the person's own)
 *   rudolf-debian devices                   (1.5.7) cameras and controllers plugged in since Debian started
 *   rudolf-debian winefolders               (1.6.4 Part 9, item 6) the folders each Windows program may use beside its
 *                                           Wine folder (JSON; rudolf-winecage.h has the list's file and the walls)
 *   rudolf-debian winefolder add APP-ID r|w PATH | remove APP-ID PATH | on | off    change that list (as the account)
 *   rudolf-debian debs                      (1.6.4 Part 9, item 4) the Rudolf OS Library's packages of Debian packages
 *                                           installed with rpk (kind debs: rudolf-wine) given to Debian's apt, pinned above
 *                                           Debian's own; removed ones given back (rpk runs this after each change; Install
 *                                           Wine, Debian's update and setup do it too). rudolf-debs.sh says how.
 *
 * Who is who: Debian's root and system users (0-999) are uids 200000-200999 on Rudolf OS, with no rights
 * outside; Debian's "rudolf" (1000) is Rudolf OS's rudolf (1000), so the home folder is theirs on both
 * sides; 1001-65535 are 201001-265535. Debian sees the home folder, the display (/tmp/.X11-unix), the
 * session folder with the sound and D-Bus sockets (/run/user/1000), the GPU (/dev/dri) and the network; since 1.5.7
 * also cameras (/dev/video*, media*, v4l-subdev*) and game controllers (/dev/input, /dev/uinput, hidraw*), which
 * Rudolf OS gives to group 1000 (mdev.conf): Debian's rudolf's own group, so its programs can open them.
 *
 * 1.5.9 (plan 15.3, second step): while an account is signed in with its files on the disk, Debian is that account's:
 * Debian's "rudolf" (1000) is the account's own Linux user (acctUID, rudolfd's /run/rudolf/acct-session.env) instead
 * of the desktop's, and its home folder is the account's folder (so Wine's prefix, ~/.wine, and the launchers Wine
 * makes are the account's too); its runtime folder has the account's session D-Bus and the accounts' sound socket.
 * Debian's own user, password and files stay as they were. The map is made when Debian starts, so Debian is stopped
 * when the account changes (rudolfd's rebind at sign-in and sign-out) and started again for the new one on demand.
 * Nobody signed in (or an account without its own user): the desktop's user, as before.
 *
 * 1.6.4 (the owner's 2026-12-13 photos: the Claude app's upload showed GTK's own dialog): with an account signed in, Debian's
 * programs reach the account's session bus through a go-between of rudolf-debian's own ("debian-bus", bus_*), placed at Debian's
 * /run/user/1000/bus. Inside Debian's user namespace the account's user is 1000, and libdbus (Chromium's, Electron's, Qt's,
 * SDL's, GameMode's) signs in to the bus by that number (AUTH EXTERNAL "1000"), which the bus, seeing the account's own
 * number on the socket, refuses: such a program had no session bus at all (no file dialog of Rudolf's, no notification, no
 * keyring through it), where GIO's programs, which send no number, got through. The go-between runs as the account's user,
 * replaces only that number with the account's, and passes everything else on unchanged, files handed over included; for
 * each connection it notes which Debian program is behind it (RUND/bus/UNIQUE-NAME: its process id), so rudolf-portal still
 * knows the program that asks.
 *
 * Terminal protocol (one request per connection to ID.sock):
 *   "R <offset> [<s>]\n"    -> "<new offset>\n" + output bytes after <offset> (waits up to <s>, default 20 s);
 *                              "X <exit code>\n" once the shell has ended and everything was read
 *   "W <n>\n" + n bytes     -> keyboard input            "S <rows> <cols>\n" -> window size
 *   "K\n"                   -> hang up the shell
 */
#define _GNU_SOURCE
#include <ctype.h>
#include <dirent.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <poll.h>
#include <sched.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mount.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/syscall.h>
#include <sys/types.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>
#include <openssl/evp.h>
#include "origin.h"   /* 1.6.0: where this build comes from (plan Part 19) */
#include "rudolf-pwlen.h"   /* 1.6.5: how long a new password is (plan-1.6.5 Part 9, item 1) */
#include "rudolf-wineaddons.h"   /* 1.6.3 Part 23: Wine Gecko (web pages inside Windows programs) */
#include "rudolf-winecage.h"     /* 1.6.4 Part 9, item 6: a Windows program kept to its own Wine folder (Landlock) */
#include "rudolf-debs.h"         /* 1.6.4 Part 9, item 4: the Library's Debian packages (rudolf-wine), given to Debian's apt */
#include "rudolf-winewhich.h"    /* 1.6.4 Part 9, item 5: which Wine is in use, and Rudolf OS's fixes in it (status) */
#ifndef PKG_MNT
#define PKG_MNT "/pkg"   /* (where rpk mounts the installed packages: its RPK_MNT) */
#endif

#ifndef ROOT   /* (1.6.3: a test may name its own: winwhite163_t.sh) */
#define ROOT "/persist/debian"
#endif
#define DL "/persist/debian.download"
#define RUND "/run/rudolf/debian"
#define INITPID RUND "/init.pid"
#define TERMD "/run/rudolf/term"
#define CONF "/persist/os/debian.conf"
#define KEYF "/etc/rudolf/rpk-keys"
#define DEFAULT_URL "https://github.com/merciless146/RudolfOS/releases/download/debian-13"
#define SHIFT 200000
#ifndef OPEN_BIN
#define OPEN_BIN "/usr/lib/rudolf/rudolf-open"   /* 1.6.0: xdg-open and the browser commands, inside (rudolf-open.c) */
#endif
#define OPEN_SHARE "/run/rudolf-os/share"         /* (inside: its launcher for GIO, first in XDG_DATA_DIRS) */

static void die(const char *f, ...) { va_list a; va_start(a, f); fputs("rudolf-debian: ", stderr); vfprintf(stderr, f, a); fputc('\n', stderr); va_end(a); exit(1); }
static void say(const char *f, ...) { va_list a; va_start(a, f); vprintf(f, a); putchar('\n'); fflush(stdout); va_end(a); }
static char *slurp(const char *p, size_t *len)
{
	FILE *f = fopen(p, "rb"); if (!f) return NULL;
	size_t cap = 4096, n = 0; char *b = malloc(cap + 1); size_t r;
	while ((r = fread(b + n, 1, cap - n, f)) > 0) { n += r; if (n == cap) { cap *= 2; b = realloc(b, cap + 1); } }
	fclose(f); b[n] = 0; if (len) *len = n; return b;
}
static int write_str(const char *p, const char *s) { int f = open(p, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644); if (f < 0) return -1; ssize_t w = write(f, s, strlen(s)); close(f); return w == (ssize_t)strlen(s) ? 0 : -1; }
static void mkdirs(const char *d, mode_t m) { char t[512]; snprintf(t, sizeof t, "%s", d); for (char *p = t + 1; *p; p++) if (*p == '/') { *p = 0; mkdir(t, m); *p = '/'; } mkdir(t, m); }
static int installed(void) { return !access(ROOT "/etc/rudolf-debian", F_OK) && !access(ROOT "/.rudolf-ready", F_OK); }

/* ------------------------------------------------------------------ whose Debian it is (1.5.9, plan 15.3) */
#ifndef ACCT_ENV
#define ACCT_ENV "/run/rudolf/acct-session.env"
#endif
#define INITUID RUND "/init.uid"
static unsigned d_uid = 1000;                 /* who Debian's "rudolf" is on Rudolf OS */
static char d_home[300] = "", d_rt[300] = ""; /* the account's home and runtime folder (account mode only) */
static char d_desk[40] = "Rudolf";            /* the desktop's name for its programs: the account's session's (1.6.0 Part 14) */
static int acct_mode(void) { return d_uid != 1000; }
static void who(void)
{
	d_uid = 1000; d_home[0] = d_rt[0] = 0; snprintf(d_desk, sizeof d_desk, "Rudolf");
	char *t = slurp(ACCT_ENV, NULL); if (!t) return;
	char user[40] = "", home[300] = "", rt[300] = "", desk[40] = "";
	for (char *l = strtok(t, "\n"); l; l = strtok(NULL, "\n")) {
		if (!strncmp(l, "XDG_CURRENT_DESKTOP=", 20)) snprintf(desk, sizeof desk, "%s", l + 20);
		else if (!strncmp(l, "USER=", 5)) snprintf(user, sizeof user, "%s", l + 5);
		else if (!strncmp(l, "HOME=", 5)) snprintf(home, sizeof home, "%s", l + 5);
		else if (!strncmp(l, "XDG_RUNTIME_DIR=", 16)) snprintf(rt, sizeof rt, "%s", l + 16);
	}
	free(t);
	/* rudolfd's account users are acctUID (uid 1001 and up), at HOME .../acctUID */
	char *e = NULL; unsigned long u = strncmp(user, "acct", 4) ? 0 : strtoul(user + 4, &e, 10);
	const char *hb = strrchr(home, '/');
	if (!u || !e || *e || u < 1001 || u > 59999 || home[0] != '/' || strstr(home, "..") || !hb || strcmp(hb + 1, user) || rt[0] != '/' || strstr(rt, "..")) return;
	struct stat st; if (stat(home, &st) || !S_ISDIR(st.st_mode) || st.st_uid != u) return;
	d_uid = (unsigned)u; snprintf(d_home, sizeof d_home, "%s", home); snprintf(d_rt, sizeof d_rt, "%s", rt);
	if (!strcmp(desk, "Rudolf:GNOME")) snprintf(d_desk, sizeof d_desk, "%s", desk);   /* (only the two names rudolfd writes) */
}
/* the person's own folder, as Rudolf OS (outside) sees it */
static const char *out_home(void) { return acct_mode() ? d_home : "/home/rudolf"; }

/* ------------------------------------------------------------------ namespaces */
static void write_maps(pid_t pid)
{
	char p[64], m[128], g[128];
	/* Debian's rudolf (1000) is d_uid (the desktop's user, or the signed-in account's); its group stays 1000, the
	   devices' group (cameras, controllers), which the accounts' users are in too */
	snprintf(m, sizeof m, "0 %d 1000\n1000 %u 1\n1001 %d 64535\n", SHIFT, d_uid, SHIFT + 1001);
	snprintf(g, sizeof g, "0 %d 1000\n1000 1000 1\n1001 %d 64535\n", SHIFT, SHIFT + 1001);
	snprintf(p, sizeof p, "/proc/%d/uid_map", pid); if (write_str(p, m)) die("cannot set the user map (%s)", strerror(errno));
	snprintf(p, sizeof p, "/proc/%d/gid_map", pid); if (write_str(p, g)) die("cannot set the group map (%s)", strerror(errno));
}
/* fork a child in a new user namespace (mapped as above) that is root inside; returns like fork() */
static pid_t fork_userns(void)
{
	int a[2], b[2]; if (pipe(a) || pipe(b)) die("pipe");
	pid_t p = fork(); if (p < 0) die("fork");
	if (!p) {
		close(a[0]); close(b[1]);
		if (unshare(CLONE_NEWUSER)) { fprintf(stderr, "rudolf-debian: user namespaces are not available (%s)\n", strerror(errno)); _exit(1); }
		char c = 1; if (write(a[1], &c, 1) != 1) _exit(1); close(a[1]);
		if (read(b[0], &c, 1) != 1) _exit(1); close(b[0]);
		if (setresgid(0, 0, 0) || setresuid(0, 0, 0)) _exit(1);
		setgroups(0, NULL);
		return 0;
	}
	close(a[1]); close(b[0]); char c;
	if (read(a[0], &c, 1) != 1) { waitpid(p, NULL, 0); die("could not start the sandbox"); }
	write_maps(p); if (write(b[1], &c, 1) != 1) die("pipe"); close(a[0]); close(b[1]);
	return p;
}
static int bindmnt(const char *src, const char *dst, int dir)
{
	struct stat st; if (stat(src, &st)) return -1;
	if (dir) mkdirs(dst, 0755); else if (access(dst, F_OK)) { int f = open(dst, O_WRONLY | O_CREAT, 0644); if (f >= 0) close(f); }
	return mount(src, dst, NULL, MS_BIND | MS_REC, NULL);
}
/* 1.6.3: Debian's sudo stand-in (mkdebian.sh puts Rudolf OS's /usr/lib/rudolf/debian-sudo at /usr/local/bin/sudo until Debian's own
   sudo is installed) kept current in a Debian set up by an older Rudolf OS: the older one gave su a command's own input as the
   password ("echo ... | sudo tee FILE" failed, the password shown as typed). Bound read only over it, as rudolf-fetch is, only
   while that file is still the stand-in (a regular file, not a link, that says so in its first lines): a sudo the person put
   there is left alone, and Debian's own (/usr/bin/sudo, which the stand-in runs first) is never touched. */
#ifndef SUDO_STANDIN
#define SUDO_STANDIN "/usr/lib/rudolf/debian-sudo"
#endif
static void sudo_current(void)
{
	const char *p = ROOT "/usr/local/bin/sudo"; struct stat st; char h[512] = "";
	if (access(SUDO_STANDIN, R_OK) || lstat(p, &st) || !S_ISREG(st.st_mode)) return;
	int f = open(p, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return;
	ssize_t n = read(f, h, sizeof h - 1); close(f); if (n <= 0) return; h[n] = 0;
	if (!strstr(h, "\n# Rudolf OS: runs a command as root inside Debian")) return;
	if (!bindmnt(SUDO_STANDIN, p, 0)) mount(NULL, p, NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL);
}
/* 1.6.3: what the Linux terminal says for a command Debian does not have (Rudolf OS's /usr/lib/rudolf/debian-cnf: the package that
   has it, and how to install it), at /usr/lib/command-not-found, which Debian's /etc/bash.bashrc runs. Written (a copy, not bound:
   Debian's own command-not-found package may replace it) when there is none, and kept current while it is still Rudolf OS's (a
   regular file, not a link, that says so); never written through a link. */
#ifndef CNF_SRC
#define CNF_SRC "/usr/lib/rudolf/debian-cnf"
#endif
static void cnf_current(void)
{
	const char *p = ROOT "/usr/lib/command-not-found"; size_t n = 0; char *w = slurp(CNF_SRC, &n); struct stat st;
	if (!w || !n) { free(w); return; }
	if (!lstat(p, &st)) {
		if (!S_ISREG(st.st_mode)) { free(w); return; }
		int f = open(p, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); char h[600] = ""; ssize_t k = f >= 0 ? read(f, h, sizeof h - 1) : -1; if (f >= 0) close(f);
		if (k <= 0 || (h[k] = 0, !strstr(h, "\n# Rudolf OS: what the Linux terminal says for a command Debian does not have"))) { free(w); return; }
		char *o = slurp(p, NULL); int same = o && strlen(o) == n && !memcmp(o, w, n); free(o); if (same) { free(w); return; }
	}
	char t[300]; snprintf(t, sizeof t, ROOT "/usr/lib/.command-not-found.%d", (int)getpid());
	int f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0755);
	if (f >= 0) { int ok = write(f, w, n) == (ssize_t)n; ok = !fchmod(f, 0755) && ok; close(f); if (!ok || rename(t, p)) unlink(t); }
	free(w);
}
/* 1.6.2 (docs/plan-1.6.2.md Part 34, step 4): Linux apps (Simple Scan) use the network scanners Rudolf OS found: its list
   (/persist/etc/rudolf/scanners.conf, sane-airscan's settings that rudolfd writes after each Find scanners; their own
   discovery off) bound read only over Debian's /etc/sane.d/airscan.conf, when Debian has SANE (its /etc/sane.d). They
   reach the scanners as any program of the account reaches the network; nothing listens, and no USB device is given. */
#ifndef SCAN_SHARE
#define SCAN_SHARE "/persist/etc/rudolf/scanners.conf"
#endif
static void scanners_share(void)
{
	struct stat st; if (lstat(SCAN_SHARE, &st) || !S_ISREG(st.st_mode) || stat(ROOT "/etc/sane.d", &st) || !S_ISDIR(st.st_mode)) return;
	if (!bindmnt(SCAN_SHARE, ROOT "/etc/sane.d/airscan.conf", 0)) mount(NULL, ROOT "/etc/sane.d/airscan.conf", NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL);
}
#include "rudolf-svchook.h"   /* 1.6.5 (plan-1.6.5 Part 10, item 1): services inside Debian, and systemctl (rudolf-svc.c) */
#include "rudolf-sysbushook.h"   /* 1.6.5 (plan-1.6.5 Part 10, item 2): the system D-Bus in Debian, to read (rudolf-sysbus.c) */
static pid_t keeper_pid(void)
{
	char *t = slurp(INITPID, NULL); if (!t) return 0; pid_t p = atoi(t); free(t);
	char x[64], buf[64] = {0}; snprintf(x, sizeof x, "/proc/%d/comm", p);
	int f = open(x, O_RDONLY); if (f < 0) return 0; ssize_t n = read(f, buf, sizeof buf - 1); close(f);
	return n > 0 && !strncmp(buf, "debian-init", 11) ? p : 0;
}
/* 1.2.7: a failing step tells the starter which one and why (errno), through the "ready" pipe: 2, step, errno.
   Before, every failure gave the same "the Debian sandbox did not start". */
static int g_ready = -1;
#define KFAIL(n) do { int e_ = errno; unsigned char b_[3] = {2, (unsigned char)(n), (unsigned char)(e_ > 255 ? 255 : e_)}; if (g_ready >= 0 && write(g_ready, b_, 3)) {} _exit(n); } while (0)
static const char *kstep(int n)
{
	switch (n) {
	case 2: return "new namespaces (unshare)"; case 3: return "fork"; case 4: return "passing the process id";
	case 10: return "making mounts private"; case 11: return "binding the Debian folder"; case 12: return "mounting /proc";
	case 13: return "mounting /dev"; case 14: return "mounting /dev/pts"; case 15: return "entering the Debian folder";
	case 16: return "pivot_root"; case 17: return "entering the new root"; case 18: return "the ready signal";
	default: return "an unknown step";
	}
}
/* 1.5.7: the device nodes Debian's programs get one by one: cameras, Steam Input's uinput, hidraw (controllers) */
static int dev_wanted(const char *n)
{
	static const char *const P[] = {"video", "media", "v4l-subdev", "hidraw", NULL};
	if (!strcmp(n, "uinput")) return 1;
	for (int i = 0; P[i]; i++) { size_t l = strlen(P[i]); if (!strncmp(n, P[i], l) && isdigit((unsigned char)n[l])) { for (const char *c = n + l; *c; c++) if (!isdigit((unsigned char)*c)) return 0; return 1; } }
	return 0;
}
/* 1.6.1 (docs/plan-1.6.1.md Part 9): Rudolf OS's print queue (rudolf-printq), at the place CUPS's clients look for a CUPS
   server: Debian's lp, GTK's and Qt's print dialogs and LibreOffice print through it, each job its sender's (the
   account's own Linux user, as the queue sees it through this user namespace), PDF only */
static void print_bind(void)
{
	if (access("/run/cups/cups.sock", F_OK)) return;
	mkdirs(ROOT "/run/cups", 0755); bindmnt("/run/cups", ROOT "/run/cups", 1);
}
/* pid 1 inside: whatever ends inside is cleared away at once by the kernel (SIGCHLD ignored). 1.6.5 (the owner's ThinkPad, 2026-12-28: 2334 ended
   processes left after a day, of the 32768 numbers there are): it waited for its children in turn and slept once there was none, and since a
   child's end does not wake a pause(), it never cleared one away again. (debreap165_t.sh) */
static void reap_all(void) { signal(SIGCHLD, SIG_IGN); while (wait(NULL) > 0 || errno == EINTR) {} for (;;) pause(); }
static void keeper_main(void)   /* pid 1 inside: set up the file system, then reap */
{
	prctl(PR_SET_NAME, "debian-init");
	if (mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL)) KFAIL(10);
	if (mount(ROOT, ROOT, NULL, MS_BIND | MS_REC, NULL)) KFAIL(11);
	if (mount("proc", ROOT "/proc", "proc", MS_NOSUID | MS_NODEV | MS_NOEXEC, NULL)) KFAIL(12);
	bindmnt("/sys", ROOT "/sys", 1);
	/* /dev: a small one, as in Flatpak's sandbox */
	mkdirs(ROOT "/dev", 0755);
	if (mount("tmpfs", ROOT "/dev", "tmpfs", MS_NOSUID | MS_NOEXEC, "mode=755,size=1m")) KFAIL(13);
	const char *nodes[] = {"null", "zero", "full", "random", "urandom", "tty", NULL};
	char a[256], b[256];
	for (int i = 0; nodes[i]; i++) { snprintf(a, sizeof a, "/dev/%s", nodes[i]); snprintf(b, sizeof b, ROOT "/dev/%s", nodes[i]); bindmnt(a, b, 0); }
	/* 1.5.8 (plan 7.2): USB devices for adb and scrcpy (a phone with USB debugging on, which devplug gives to the
	   desktop user); the folder itself, so devices plugged in later appear in it */
	bindmnt("/dev/bus/usb", ROOT "/dev/bus/usb", 1);
	mkdirs(ROOT "/dev/pts", 0755);
	if (mount("devpts", ROOT "/dev/pts", "devpts", MS_NOSUID | MS_NOEXEC, "newinstance,ptmxmode=0666,mode=620")) KFAIL(14);
	symlink("pts/ptmx", ROOT "/dev/ptmx");
	mkdirs(ROOT "/dev/shm", 01777); mount("tmpfs", ROOT "/dev/shm", "tmpfs", MS_NOSUID | MS_NODEV, "mode=1777");
	symlink("/proc/self/fd", ROOT "/dev/fd"); symlink("/proc/self/fd/0", ROOT "/dev/stdin");
	symlink("/proc/self/fd/1", ROOT "/dev/stdout"); symlink("/proc/self/fd/2", ROOT "/dev/stderr");
	if (!access("/dev/dri", F_OK)) bindmnt("/dev/dri", ROOT "/dev/dri", 1);
	if (!access("/dev/snd", F_OK)) bindmnt("/dev/snd", ROOT "/dev/snd", 1);
	/* 1.5.7: game controllers (the folder, so ones plugged in later are there too) and the single device nodes:
	   cameras, Steam Input's uinput, hidraw (later ones: rudolf-debian devices, from mdev) */
	if (!access("/dev/input", F_OK)) bindmnt("/dev/input", ROOT "/dev/input", 1);
	{ DIR *dd = opendir("/dev"); struct dirent *de; while (dd && (de = readdir(dd))) if (dev_wanted(de->d_name)) {
		snprintf(a, sizeof a, "/dev/%s", de->d_name); snprintf(b, sizeof b, ROOT "/dev/%s", de->d_name); bindmnt(a, b, 0); }
	  if (dd) closedir(dd); }
	/* /tmp and /run of its own, with the display and session sockets placed in them */
	mount("tmpfs", ROOT "/tmp", "tmpfs", MS_NOSUID | MS_NODEV, "mode=1777");
	mount("tmpfs", ROOT "/run", "tmpfs", MS_NOSUID | MS_NODEV, "mode=755");
	mkdirs(ROOT "/run/lock", 01777); chmod(ROOT "/run/lock", 01777);
	if (!access("/tmp/.X11-unix", F_OK)) bindmnt("/tmp/.X11-unix", ROOT "/tmp/.X11-unix", 1);
	/* 1.6.0 (plan Part 20): the smart card service's socket folder (made by the session, so a reader plugged in later is
	   seen too): Debian's own OpenSC, Firefox or a VPN client can use the card */
	if (!access("/run/pcscd", F_OK)) { mkdirs(ROOT "/run/pcscd", 0755); bindmnt("/run/pcscd", ROOT "/run/pcscd", 1); }
	print_bind();   /* 1.6.1 (plan Part 9): the print queue */
	/* 1.6.0 (plan Part 9): udev's device database, read only, for libudev in Debian's programs (Steam and SDL find
	   controllers by it, as on any other Linux; with mdev there is none) */
	if (!access("/run/udev/data", F_OK) && !bindmnt("/run/udev", ROOT "/run/udev", 1))
		mount(NULL, ROOT "/run/udev", NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL);
	if (acct_mode()) {
		/* 1.5.9 (15.3): the account's: a runtime folder of Debian's own, its user's (Debian's 1000), with the mount
		   points for the account's session bus and the sound socket, which acct_binds() places from outside (the
		   keeper itself, Debian's root, may not go into them); the home folder likewise */
		mkdirs(ROOT "/run/user", 0755); mkdir(ROOT "/run/user/1000", 0700); mount("tmpfs", ROOT "/run/user/1000", "tmpfs", MS_NOSUID | MS_NODEV, "mode=700,uid=1000,gid=1000,size=1m");
		mkdirs(ROOT "/run/user/1000/pulse", 0755);
		{ int f = open(ROOT "/run/user/1000/bus", O_WRONLY | O_CREAT | O_CLOEXEC, 0600); if (f >= 0) close(f);
		  f = open(ROOT "/run/user/1000/pulse/native", O_WRONLY | O_CREAT | O_CLOEXEC, 0600); if (f >= 0) close(f); }
		mkdirs(ROOT "/home/rudolf", 0755);
		goto homed;
	}
	if (!access("/run/user/1000", F_OK)) bindmnt("/run/user/1000", ROOT "/run/user/1000", 1);
	/* 1.5.6: /home/rudolf without what is mounted on it. The signed-in account's folders bound there by rudolfd would
	   come in as part of this copy, which in Debian's user namespace locks them in place: rebind could never take
	   them off, so after sign-out the account's folder stayed in use and its folders' names readable (QEMU t156).
	   The folder underneath (rudolf-init binds /persist/home/rudolf there) has nothing mounted on it; rebind puts
	   the account's folders on top. */
	{ struct stat h, p; mkdirs(ROOT "/home/rudolf", 0755);
	  if (stat("/home/rudolf", &h) || stat("/persist/home/rudolf", &p) || h.st_dev != p.st_dev || h.st_ino != p.st_ino ||
	      mount("/persist/home/rudolf", ROOT "/home/rudolf", NULL, MS_BIND, NULL))
		bindmnt("/home/rudolf", ROOT "/home/rudolf", 1); }
	/* 1.5.6: with "Encrypt my data", Downloads is a link into the encrypted folder (/persist/vault/downloads), which is
	   outside Debian: the folder is placed at the same path inside, so the link works there too. The downloads store's
	   own bind (/run/rudolf/dl) is taken when there is one, so that this is the store and not an account's folder
	   bound over it; the account's comes on top (rebind). */
	{ char t[300]; ssize_t n = readlink("/home/rudolf/Downloads", t, sizeof t - 1);
	  if (n > 0) { t[n] = 0; char d[400]; snprintf(d, sizeof d, ROOT "%s", t);
	    if (t[0] == '/' && !strstr(t, "..") && !strncmp(t, "/persist/", 9)) bindmnt(!access("/run/rudolf/dl/.", F_OK) ? "/run/rudolf/dl" : t, d, 1); } }
homed:
	if (access("/etc/resolv.conf", F_OK)) write_str("/etc/resolv.conf", "");
	bindmnt("/etc/resolv.conf", ROOT "/etc/resolv.conf", 0);
	scanners_share();   /* 1.6.2 (Part 34, step 4) */
	/* 1.6.0: rudolf-fetch in the Terminal (Rudolf's logo and this computer's details), read only: Rudolf's own files
	   (the logo, VERSION) in /usr/share/rudolf-os, the command as /usr/local/bin/rudolf-fetch, and the facts Debian
	   cannot see (the desktop engine, the update channel) in /run/rudolf-os/facts. Nothing else in Debian changes. */
	if (!access("/usr/lib/rudolf/rudolf-fetch", X_OK)) {
		mkdirs(ROOT "/usr/share/rudolf-os", 0755);
		if (!bindmnt("/usr/share/rudolf", ROOT "/usr/share/rudolf-os", 1)) mount(NULL, ROOT "/usr/share/rudolf-os", NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL);
		mkdirs(ROOT "/usr/local/bin", 0755);
		if (!bindmnt("/usr/lib/rudolf/rudolf-fetch", ROOT "/usr/local/bin/rudolf-fetch", 0)) mount(NULL, ROOT "/usr/local/bin/rudolf-fetch", NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL);
		char f[400] = "", e[32] = "", u[300] = ""; char *t = slurp("/run/rudolf/engine-choice", NULL);
		if (t) { snprintf(e, sizeof e, "%s", t); e[strcspn(e, "\n")] = 0; free(t); }
		t = slurp("/persist/os/update.conf", NULL);
		if (t) { char *q = strstr(t, "url="); if (q && (q == t || q[-1] == '\n')) { snprintf(u, sizeof u, "%s", q + 4); u[strcspn(u, "\n")] = 0; } free(t); }
		size_t ul = strlen(u); const char *ch = !ul || (ul >= 7 && !strcmp(u + ul - 7, "/stable")) ? "stable" : ul >= 5 && !strcmp(u + ul - 5, "/beta") ? "beta" : "custom";
		snprintf(f, sizeof f, "engine=%s\nchannel=%s\n", e, ch);
		mkdirs(ROOT "/run/rudolf-os", 0755); write_str(ROOT "/run/rudolf-os/facts", f);
	}
	/* 1.6.0: links and files Debian's programs open go to Rudolf OS's desktop (rudolf-open, through the account's session
	   bus to the Rudolf portal, as Flatpak apps' do): Electron's shell.openExternal and Qt run xdg-open (and xdg-email),
	   other programs x-www-browser, sensible-browser or $BROWSER; GIO (GTK's gtk_show_uri, gio open) finds the launcher
	   below as the default for web and mail links (XDG_DATA_DIRS, env_for). Read only, as rudolf-fetch; nothing else in
	   Debian changes, and Debian's own xdg-open is used when the desktop cannot be reached. */
	if (!access(OPEN_BIN, X_OK)) {
		static const char *const NAMES[] = {"xdg-open", "xdg-email", "x-www-browser", "sensible-browser", "www-browser", "gnome-www-browser", NULL};
		mkdirs(ROOT "/usr/local/bin", 0755);
		for (int i = 0; NAMES[i]; i++) { snprintf(b, sizeof b, ROOT "/usr/local/bin/%s", NAMES[i]);
			if (!bindmnt(OPEN_BIN, b, 0)) mount(NULL, b, NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL); }
		mkdirs(ROOT OPEN_SHARE "/applications", 0755);
		write_str(ROOT OPEN_SHARE "/applications/rudolf-open.desktop", "[Desktop Entry]\nType=Application\nName=Rudolf OS\n"
			"Comment=Opens links in Oracle, mail in Mail and files in their app on Rudolf OS's desktop\nExec=/usr/local/bin/xdg-open %u\n"
			"NoDisplay=true\nTerminal=false\nMimeType=x-scheme-handler/http;x-scheme-handler/https;x-scheme-handler/mailto;text/html;application/xhtml+xml;\n");
		write_str(ROOT OPEN_SHARE "/applications/mimeapps.list", "[Default Applications]\nx-scheme-handler/http=rudolf-open.desktop\n"
			"x-scheme-handler/https=rudolf-open.desktop\nx-scheme-handler/mailto=rudolf-open.desktop\ntext/html=rudolf-open.desktop\napplication/xhtml+xml=rudolf-open.desktop\n");
	}
	sudo_current(); cnf_current();   /* 1.6.3 */
	svc_bind();   /* 1.6.5 */
	sethostname("rudolf", 6);
	if (chdir(ROOT)) KFAIL(15);
	mkdir(".oldroot", 0700);
	if (syscall(SYS_pivot_root, ".", ".oldroot")) KFAIL(16);
	if (chdir("/")) KFAIL(17);
	umount2("/.oldroot", MNT_DETACH); rmdir("/.oldroot");
	/* ready: tell the starter, then reap whatever ends inside */
	int fd = 3; char c = 1; if (write(fd, &c, 1) != 1) KFAIL(18); close(fd);
	for (int i = 0; i < 1024; i++) close(i);
	open("/dev/null", O_RDWR); dup2(0, 1); dup2(0, 2);
	signal(SIGTERM, SIG_DFL); signal(SIGINT, SIG_IGN); signal(SIGHUP, SIG_IGN);
	reap_all();
}
static int cmd_rebind(void);
static void stop(void);
static int acct_binds(pid_t k);
static void bus_stop(void);   /* (1.6.4: the account's bus's go-between) */
static unsigned keeper_uid(void) { char *t = slurp(INITUID, NULL); unsigned u = t ? (unsigned)strtoul(t, NULL, 10) : 1000; free(t); return u ? u : 1000; }
static pid_t start(void)
{
	who();
	pid_t k = keeper_pid();
	/* 1.5.9 (15.3): Debian started for another user (an account signed in or out since): stopped, started again */
	if (k && keeper_uid() != d_uid) { stop(); k = 0; }
	if (k) return k;
	if (!installed()) die("Debian is not set up");
	mkdirs(RUND, 0755);
	int r[2], q2[2]; if (pipe(r) || pipe(q2)) die("pipe");
	pid_t p = fork_userns();
	if (!p) {
		/* inside the user namespace: new mount, PID, IPC and host-name namespaces; the next child is PID 1 */
		close(r[0]); close(q2[0]); g_ready = r[1];
		if (unshare(CLONE_NEWNS | CLONE_NEWPID | CLONE_NEWIPC | CLONE_NEWUTS)) KFAIL(2);
		pid_t q = fork(); if (q < 0) KFAIL(3);
		if (!q) { close(q2[1]); dup2(r[1], 3); if (r[1] != 3) close(r[1]); g_ready = 3; setsid(); keeper_main(); }
		/* this process is still in the outer PID namespace, so q is the keeper's PID as Rudolf OS sees it */
		if (write(q2[1], &q, sizeof q) != sizeof q) KFAIL(4);
		_exit(0);
	}
	close(r[1]); close(q2[1]);
	pid_t q = 0; if (read(q2[0], &q, sizeof q) != sizeof q) q = 0; close(q2[0]);
	int st; waitpid(p, &st, 0);
	unsigned char c[3] = {0}; ssize_t n = read(r[0], c, 3); close(r[0]);
	if (n >= 3 && c[0] == 2) die("the Debian sandbox did not start: %s failed (%s)", kstep(c[1]), strerror(c[2]));
	if (n < 1 || c[0] != 1 || q <= 0) die("the Debian sandbox did not start (%s)", q <= 0 ? "no process" : "no ready signal");
	char s[32]; snprintf(s, sizeof s, "%d\n", q); write_str(INITPID, s);
	snprintf(s, sizeof s, "%u\n", d_uid); write_str(INITUID, s);
	k = keeper_pid(); if (!k) die("the Debian sandbox did not start");
	if (acct_mode()) { if (acct_binds(k)) { stop(); die("the account's folder could not be given to Debian"); } }
	else cmd_rebind();   /* 1.5.6: the signed-in account's folders */
	sysbus_start(k);   /* 1.6.5: the system D-Bus, to read */
	svc_boot(k);   /* 1.6.5: the services this account enabled */
	return k;
}
static void stop(void)
{
	pid_t k = keeper_pid(); if (!k) return;
	svc_shutdown(k);   /* 1.6.5: its services end first */
	kill(k, SIGKILL);
	for (int i = 0; i < 50 && keeper_pid(); i++) usleep(100000);
	unlink(INITPID); unlink(INITUID);
	bus_stop();   /* (1.6.4: the account's bus's go-between, with Debian) */
	sysbus_stop();   /* 1.6.5 */
}
/* 1.6.5 (the owner's Asus, GeForce RTX 3080, 2027-01-01: Starport's and Claude's windows were coloured stripes): with the open driver
   (nouveau) on a card of 2018 or later (Turing, PCI number 0x1e00, and on), Rudolf OS's screen is drawn by Mesa's newer driver (NVK, with
   zink over it), and Debian 13's Mesa (25.0) still takes its old OpenGL one, which lays a picture's rows out as the screen does not
   read them. Mesa's own switch gives Debian's programs the newer one too, where Debian has it (amd64's; Wine's 32-bit ones have
   their own beside it). Never with NVIDIA's own driver, an older card or another maker's. */
#ifndef SYS_DRM
#define SYS_DRM "/sys/class/drm"
#endif
#ifndef DEB_LIBS
#define DEB_LIBS "/usr/lib"
#endif
static int nvk_wanted(void)
{
	if (access(DEB_LIBS "/x86_64-linux-gnu/libvulkan_nouveau.so", R_OK)) return 0;
	if (!access(DEB_LIBS "/i386-linux-gnu/dri", F_OK) && access(DEB_LIBS "/i386-linux-gnu/libvulkan_nouveau.so", R_OK)) return 0;   /* (a 32-bit program would be left without one) */
	int yes = 0;
	for (int i = 0; i < 8; i++) {
		char p[200], l[300] = ""; snprintf(p, sizeof p, SYS_DRM "/card%d/device/driver", i);
		ssize_t n = readlink(p, l, sizeof l - 1); if (n <= 0) continue; l[n] = 0;
		const char *b = strrchr(l, '/'); if (strcmp(b ? b + 1 : l, "nouveau")) continue;
		snprintf(p, sizeof p, SYS_DRM "/card%d/device/device", i); char *d = slurp(p, NULL);
		if (!d || strtoul(d, NULL, 16) < 0x1e00) { free(d); return 0; }   /* (an older one beside it: as before) */
		free(d); yes = 1;
	}
	return yes;
}
static void env_for(int root, const char *home)
{
	clearenv();
	setenv("PATH", root ? "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" : "/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games", 1);
	setenv("HOME", home, 1); setenv("USER", root ? "root" : "rudolf", 1); setenv("LOGNAME", root ? "root" : "rudolf", 1);
	setenv("SHELL", "/bin/bash", 1); setenv("LANG", "C.UTF-8", 1); setenv("TERM", "xterm-256color", 1);
	setenv("DISPLAY", ":0", 1); setenv("XDG_RUNTIME_DIR", root ? "/run/user/0" : "/run/user/1000", 1);
	/* (1.6.0 Part 14: the account's keyring on its session bus: named GNOME's too, so Electron apps keep sign-ins in it) */
	setenv("XDG_CURRENT_DESKTOP", !root && acct_mode() ? d_desk : "Rudolf", 1); setenv("XDG_SESSION_TYPE", "x11", 1);
	if (!access("/run/user/1000/pulse/native", F_OK)) setenv("PULSE_SERVER", "unix:/run/user/1000/pulse/native", 1);
	if (!root && !access("/run/user/1000/bus", F_OK)) setenv("DBUS_SESSION_BUS_ADDRESS", "unix:path=/run/user/1000/bus", 1);
	if (root) setenv("DEBIAN_FRONTEND", "noninteractive", 0);
	if (nvk_wanted()) setenv("NOUVEAU_USE_ZINK", "1", 1);
	/* 1.6.3 (docs/plan-1.6.3.md Part 22, item 4; the owner, 2026-12-03: a Linux app's Save showed GTK's dialog on Debian's own
	   folders): the apps' file dialogs ask the desktop through the portal (rudolf-portal's FileChooser), which draws Rudolf OS's
	   own: GTK 3 apps' (GtkFileChooserNative) with GTK_USE_PORTAL, GTK 4 apps' with GDK_DEBUG=portals, Qt apps' with the
	   portal's platform theme (Qt's own plug-in; where it is missing Qt goes on as before). Electron and Chromium-based apps ask
	   it by themselves once the portal says version 4 (rudolf-portal). Not for root's programs (no portal of theirs) */
	if (!root) { setenv("GTK_USE_PORTAL", "1", 1); setenv("GDK_DEBUG", "portals", 1); setenv("QT_QPA_PLATFORMTHEME", "xdgdesktopportal", 1); }
	/* 1.6.0: links to Rudolf OS's desktop (rudolf-open, bound by the keeper): the browser of programs that ask $BROWSER
	   (Python's webbrowser, git, many command-line tools), and GIO's default for web and mail links */
	if (!root && !access("/usr/local/bin/x-www-browser", X_OK) && !access(OPEN_SHARE "/applications/rudolf-open.desktop", R_OK)) {
		setenv("BROWSER", "/usr/local/bin/x-www-browser", 1);
		setenv("XDG_DATA_DIRS", OPEN_SHARE ":/usr/local/share:/usr/share", 1);
	}
}
/* join the running sandbox; returns in a child process that is inside (PID namespace included) */
static int nonet;   /* run: a network namespace of its own (no network) for what runs */
static const char *only_dir;   /* run --only: the one folder of the person's that what runs may see */
static int cage_ns;   /* 1.6.4 Part 9, item 6: a Windows program kept to its Wine folder (cage_bus below, then winecage) */
/* 1.6.4 Part 9, item 6: the session's bus is not a file Landlock can refuse (connecting to a socket is not opening a file), and
   through it a program could ask the keyring for the account's passwords: a Windows program runs in a mount namespace of its
   own (made inside Debian's, as Debian's root) where the bus's socket is covered by an empty file. The sound and the
   display stay. Mounts rudolfd adds to Debian later reach it (a slave of Debian's). */
static int cage_bus(void)
{
	if (unshare(CLONE_NEWNS) || mount(NULL, "/", NULL, MS_REC | MS_SLAVE, NULL)) return -1;
	struct stat st;
	if (!lstat("/run/user/1000/bus", &st) && mount("/dev/null", "/run/user/1000/bus", NULL, MS_BIND, NULL)) return -1;
	return sysbus_cover();   /* 1.6.5: nor Debian's system bus (rudolf-sysbushook.h); a dbus-daemon that Debian's root started stays */
}
/* 1.6.1 (docs/plan-1.6.1.md Part 26): a program Blitzen runs (rudolfd's ai/run) sees nothing of the person's but its own
 * folder: in a mount namespace of its own (made inside Debian's, as Debian's root), the home folders, /root, /tmp (the
 * display's socket), the session's folder (D-Bus, the sound), the smart cards', the printers', USB drives, and the
 * devices that see or hear (input, sound, cameras, USB, hidraw) are covered by empty ones; then its folder alone is put
 * back. The keyring, ~/.ssh, ~/.gnupg, other accounts' folders, the Documents and rudolfd's token are not there (rudolfd's
 * /run/rudolf was never in Debian). With --nonet (always for ai/run) it has no network either.
 * 1.6.5 (docs/plan-1.6.5.md Part 30): nor any other program of the person's (run_alone), nothing of /run (services' sockets), and not
 * /persist, where Debian has the Downloads with "Encrypt my data". */
/* alone: processes, terminals and shared memory of its own, so that a program of the person's that is open (the same user) is no way
 * around the covered folders. Returns in the program's own process; the first process there waits for it and hands its status on, and
 * with that one's end the kernel ends whatever the program left running. */
static int run_alone(void)
{
	if (!access("/dev/pts", F_OK) && mount("devpts", "/dev/pts", "devpts", MS_NOSUID | MS_NOEXEC, "newinstance,ptmxmode=0666,mode=620")) return -1;
	signal(SIGCHLD, SIG_DFL);
	if (unshare(CLONE_NEWPID | CLONE_NEWIPC)) return -1;
	for (int lvl = 0; lvl < 2; lvl++) {   /* 0: the first process of its own list; 1: the program */
		pid_t p = fork(), w; int st = 0; if (p < 0) return -1;
		if (p) { for (int i = 3; i < 1024; i++) close(i);   /* (only waits, as enter() does) */
			while ((w = wait(&st)) != p) if (w < 0 && errno != EINTR) _exit(1);
			_exit(WIFEXITED(st) ? WEXITSTATUS(st) : 128 + WTERMSIG(st)); }
		if (!lvl) { prctl(PR_SET_PDEATHSIG, SIGKILL); if (mount("proc", "/proc", "proc", MS_NOSUID | MS_NODEV | MS_NOEXEC, NULL)) return -1; }
	}
	return 0;
}
static int run_only(const char *dir)
{
	if (!dir || dir[0] != '/' || strstr(dir, "..")) return -1;
	if (unshare(CLONE_NEWNS) || mount(NULL, "/", NULL, MS_REC | MS_SLAVE, NULL)) return -1;
	/* (held open in the new namespace, before what is above it is covered: a bind needs a source of its own namespace) */
	int keep = open(dir, O_PATH | O_DIRECTORY | O_CLOEXEC); if (keep < 0) return -1;
	if (chdir("/")) { close(keep); return -1; }   /* (1.6.5: a folder one is in stays open to it, covered or not) */
	static const char *const hide[] = { "/home", "/root", "/tmp", "/var/tmp", "/run", "/persist", "/media", "/mnt", "/dev/shm", NULL };
	for (int i = 0; hide[i]; i++) { struct stat st; if (lstat(hide[i], &st) || !S_ISDIR(st.st_mode)) continue;
		if (mount("tmpfs", hide[i], "tmpfs", MS_NOSUID | MS_NODEV, !strcmp(hide[i], "/tmp") || !strcmp(hide[i], "/var/tmp") || !strcmp(hide[i], "/dev/shm") ? "size=64m,mode=1777" : "size=1m,mode=755")) { close(keep); return -1; } }
	static const char *const devd[] = { "/dev/input", "/dev/snd", "/dev/bus/usb", "/dev/dri", NULL };
	for (int i = 0; devd[i]; i++) if (!access(devd[i], F_OK) && mount("tmpfs", devd[i], "tmpfs", MS_NOSUID | MS_NOEXEC, "size=16k,mode=755")) { close(keep); return -1; }
	DIR *d = opendir("/dev"); struct dirent *e;
	while (d && (e = readdir(d))) if (!strncmp(e->d_name, "video", 5) || !strncmp(e->d_name, "media", 5) || !strncmp(e->d_name, "hidraw", 6) || !strcmp(e->d_name, "uinput") || !strncmp(e->d_name, "v4l-subdev", 10)) {
		char p[300]; snprintf(p, sizeof p, "/dev/%s", e->d_name); if (mount("/dev/null", p, NULL, MS_BIND, NULL)) { closedir(d); close(keep); return -1; } }
	if (d) closedir(d);
	/* its own folder back, where it was */
	char t[512]; snprintf(t, sizeof t, "%s", dir); for (char *q = t + 1; *q; q++) if (*q == '/') { *q = 0; mkdir(t, 0755); *q = '/'; } mkdir(t, 0755);
	char fp[64]; snprintf(fp, sizeof fp, "/proc/self/fd/%d", keep);
	int r = mount(fp, dir, NULL, MS_BIND, NULL); close(keep); return r ? -1 : run_alone();
}
static pid_t enter(int root, const char *cwd)
{
	pid_t k = enter_k ? enter_k : start();
	const char *ns[] = {"user", "mnt", "uts", "ipc", "pid"};
	int fds[5]; char p[64];
	for (int i = 0; i < 5; i++) { snprintf(p, sizeof p, "/proc/%d/ns/%s", k, ns[i]); if ((fds[i] = open(p, O_RDONLY | O_CLOEXEC)) < 0) die("cannot reach the sandbox"); }
	if (cage_ns) sysbus_mine();
	pid_t c = fork(); if (c < 0) die("fork");
	if (c) { for (int i = 0; i < 5; i++) close(fds[i]); return c; }
	for (int i = 0; i < 5; i++) if (setns(fds[i], 0)) { fprintf(stderr, "rudolf-debian: cannot join the sandbox (%s: %s)\n", ns[i], strerror(errno)); _exit(1); }
	for (int i = 0; i < 5; i++) close(fds[i]);
	pid_t g = fork(); if (g < 0) _exit(1);     /* the PID namespace applies to children */
	if (g) { int st; for (int i = 3; i < 1024; i++) close(i);   /* only waits: keep no pipe ends open */
		while (waitpid(g, &st, 0) < 0 && errno == EINTR) {} _exit(WIFEXITED(st) ? WEXITSTATUS(st) : 128 + WTERMSIG(st)); }
	if (chdir("/")) _exit(1);
	if (setresgid(0, 0, 0) || setresuid(0, 0, 0)) _exit(1);
	if (nonet && unshare(CLONE_NEWNET)) { fprintf(stderr, "rudolf-debian: cannot cut the network (%s)\n", strerror(errno)); _exit(1); }
	if (only_dir && run_only(only_dir)) { fprintf(stderr, "rudolf-debian: cannot keep the program to its folder (%s)\n", strerror(errno)); _exit(1); }
	if (cage_ns && cage_bus()) { fprintf(stderr, "rudolf: refused: the Windows program could not be kept from the session's bus (%s)\n", strerror(errno)); _exit(3); }
	if (!root) {
		gid_t gs[] = {27, 29, 44, 46, 100};
		if (setgroups(5, gs) || setresgid(1000, 1000, 1000) || setresuid(1000, 1000, 1000)) { fprintf(stderr, "rudolf-debian: cannot become the user\n"); _exit(1); }
	} else setgroups(0, NULL);
	env_for(root, root ? "/root" : "/home/rudolf");
	/* 1.6.3 (the owner's ThinkPad, 2026-12-05: Starport GE's own launcher, read there, has
	   Path=/home/rudolf/.wine/dosdevices/c:/users/rudolf/StarportGE -- the account's Wine prefix, which rudolfd binds at
	   /home/rudolf inside Debian and which the host has nowhere: a folder that exists inside Debian and only there). A folder
	   that is not there at all (the prefix of another account, or one deleted) starts the program in the account's home, as a
	   launcher with no Path= does, never in Debian's / (which no program was installed to expect as its own). */
	if (chdir(cwd && *cwd ? cwd : (root ? "/root" : "/home/rudolf"))) if (chdir(root ? "/root" : "/home/rudolf")) {}
	return 0;
}

/* ------------------------------------------------------------------ setup (download, check, unpack) */
typedef void CURL;
static struct { void *h; CURL *(*init)(void); int (*setopt)(CURL *, int, ...); int (*perform)(CURL *); int (*getinfo)(CURL *, int, ...); const char *(*strerror)(int); } C;
static int lastpct = -1;
static int prog(void *u, long long dt, long long dn, long long ut, long long un)
{
	(void)u; (void)ut; (void)un;
	if (dt > 1000000) { int pc = (int)(dn * 100 / dt); if (pc != lastpct && pc % 5 == 0) { lastpct = pc; say("progress %d", pc); } }
	return 0;
}
static size_t wcb(char *p, size_t s, size_t n, void *f) { return fwrite(p, s, n, f); }
static int download(const char *url, const char *path, int showprog)
{
	if (!C.h) {
		if (!(C.h = dlopen("libcurl.so.4", RTLD_NOW))) {   /* BusyBox wget as a fallback */
			char cmd[1200]; snprintf(cmd, sizeof cmd, "wget -q -T 60 -O '%s' '%s'", path, url); return system(cmd) ? -1 : 0;
		}
		int (*gi)(long) = dlsym(C.h, "curl_global_init"); C.init = dlsym(C.h, "curl_easy_init"); C.setopt = dlsym(C.h, "curl_easy_setopt");
		C.perform = dlsym(C.h, "curl_easy_perform"); C.getinfo = dlsym(C.h, "curl_easy_getinfo"); C.strerror = dlsym(C.h, "curl_easy_strerror");
		if (gi) gi(3);
	}
	FILE *f = fopen(path, "wb"); if (!f) return -1;
	CURL *h = C.init();
	C.setopt(h, 10002, url); C.setopt(h, 20011, wcb); C.setopt(h, 10001, f); C.setopt(h, 52, 1L); C.setopt(h, 45, 1L);
	C.setopt(h, 78, 30L); C.setopt(h, 19, 1L); C.setopt(h, 20, 60L); C.setopt(h, 10018, "rudolf-debian/1");
	if (!access("/etc/ssl/certs/ca-certificates.crt", R_OK)) C.setopt(h, 10065, "/etc/ssl/certs/ca-certificates.crt");
	char *px = slurp("/run/rudolf/proxy", NULL); if (px) { for (char *e = px; *e; e++) if (*e == '\n') *e = 0; if (*px) C.setopt(h, 10004, px); }
	if (showprog) { lastpct = -1; C.setopt(h, 43, 0L); C.setopt(h, 20219, prog); }
	int r = C.perform(h); long code = 0; C.getinfo(h, 0x200002, &code);
	if (fclose(f)) r = -1;
	if (r) { say("download error: %s", C.strerror ? C.strerror(r) : "failed"); unlink(path); return -1; }
	if (code >= 400) { say("download error: HTTP %ld", code); unlink(path); return -1; }
	return 0;
}
static int verify_sig(const char *msg, size_t ml, const unsigned char *sig, size_t sl)
{
	if (sl != 64) return 0;
	char *t = slurp(KEYF, NULL); if (!t) return 0; int ok = 0;
	for (char *l = strtok(t, "\n"); l && !ok; l = strtok(NULL, "\n")) {
		while (isspace((unsigned char)*l)) l++; if (*l == '#') continue;
		char *e = l; while (*e && !isspace((unsigned char)*e)) e++; *e = 0;
		unsigned char raw[64]; if (strlen(l) != 44 || EVP_DecodeBlock(raw, (unsigned char *)l, 44) < 32) continue;
		EVP_PKEY *k = EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, NULL, raw, 32); if (!k) continue;
		EVP_MD_CTX *c = EVP_MD_CTX_new();
		ok = EVP_DigestVerifyInit(c, NULL, NULL, NULL, k) == 1 && EVP_DigestVerify(c, sig, 64, (const unsigned char *)msg, ml) == 1;
		EVP_MD_CTX_free(c); EVP_PKEY_free(k);
	}
	free(t); return ok;
}
static int sha256_file(const char *path, char hex[65])
{
	int f = open(path, O_RDONLY | O_CLOEXEC); if (f < 0) return -1;
	EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_DigestInit_ex(c, EVP_sha256(), NULL);
	static unsigned char buf[1 << 20]; ssize_t n; while ((n = read(f, buf, sizeof buf)) > 0) EVP_DigestUpdate(c, buf, n);
	close(f); unsigned char md[32]; unsigned l; EVP_DigestFinal_ex(c, md, &l); EVP_MD_CTX_free(c);
	for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", md[i]); return 0;
}
static const char *field(char *t, const char *k, char *out, size_t n)
{
	size_t kl = strlen(k); out[0] = 0;
	for (char *l = t; l && *l; ) { char *e = strchr(l, '\n'); if (!strncmp(l, k, kl) && l[kl] == ' ') { size_t m = e ? (size_t)(e - l - kl - 1) : strlen(l + kl + 1); if (m >= n) m = n - 1; memcpy(out, l + kl + 1, m); out[m] = 0; break; } l = e ? e + 1 : NULL; }
	return out;
}
static void base_url(char *u, size_t n)
{
	origin_release(u, n, "debian-13");   /* (1.6.0: this build's own releases, origin.h; DEFAULT_URL is the official one) */
	char *t = slurp(CONF, NULL); if (!t) return;
	char *l = strstr(t, "url="); if (l && (l == t || l[-1] == '\n')) { l += 4; char *e = strchr(l, '\n'); if (e) *e = 0; if (!strncmp(l, "http", 4)) snprintf(u, n, "%s", l); }
	free(t);
}
static int run_in(int root, const char *in, char *const argv[]);

/* ------------------------------------------------------------------ 1.6.3 Part 33: the starting tools
   The owner (2026-12-03): Debian's setup offers starting tools to tick. ONE fixed list, here: the page's list is this one
   (rudolf-debian tools, through rudolfd's debian/tools), and setup takes only ids from it (tools_parse), so a page cannot
   have setup install anything else as root: the packages apt is given are this list's, never a word of the request's.
   "def": ticked at first. Sizes (KB) are about what apt downloads and what it takes on the disk, without Debian's
   "Recommends" (setup installs with --no-install-recommends, so the sizes hold). mkdebian.sh puts sudo, curl,
   ca-certificates, nano and less in the image already (1.6.3 Part 21): ticked, they cost nothing; setup installs only what
   Debian does not have yet, and needs no network when that is nothing. */
static const struct tool { const char *id, *pkgs[3], *label, *line; int def, down_kb, disk_kb; } TOOLS[] = {
	{ "sudo", { "sudo" }, "Debian's own sudo", "Remembers your password for 15 minutes", 1, 1900, 6300 },
	{ "curl", { "curl", "ca-certificates" }, "curl and ca-certificates", "Downloads, and HTTPS", 1, 600, 1500 },
	{ "nano", { "nano" }, "nano", "A simple text editor", 1, 700, 2900 },
	{ "less", { "less" }, "less", "Long output a page at a time; man and git use it", 1, 200, 500 },
	{ "git", { "git" }, "git", "Version control", 0, 9500, 46000 },
	{ "wget", { "wget" }, "wget", "Downloads from the command line", 0, 1000, 3900 },
	{ "ssh", { "openssh-client" }, "openssh-client (ssh)", "Connect to other computers", 0, 1100, 5300 },
	{ "python3", { "python3", "python3-pip" }, "python3 and python3-pip", "Python and its package installer", 0, 8800, 37000 },
	{ "build-essential", { "build-essential" }, "build-essential (gcc, make)", "To build programs from their source", 0, 60000, 250000 },
	{ "htop", { "htop" }, "htop", "See what is running", 0, 200, 500 },
	{ "man", { "man-db" }, "man-db (manual pages)", "Manual pages: man ls", 0, 1500, 4000 },
};
#define NTOOLS ((int)(sizeof TOOLS / sizeof *TOOLS))
static int tools_cmd(void)
{
	printf("{\"tools\":[");
	for (int i = 0; i < NTOOLS; i++) {
		printf("%s{\"id\":\"%s\",\"packages\":[", i ? "," : "", TOOLS[i].id);
		for (int k = 0; k < 3 && TOOLS[i].pkgs[k]; k++) printf("%s\"%s\"", k ? "," : "", TOOLS[i].pkgs[k]);
		printf("],\"label\":\"%s\",\"line\":\"%s\",\"default\":%s,\"download\":%d,\"disk\":%d}", TOOLS[i].label, TOOLS[i].line, TOOLS[i].def ? "true" : "false", TOOLS[i].down_kb, TOOLS[i].disk_kb);
	}
	printf("]}\n"); return 0;
}
static int tool_find(const char *id) { for (int i = 0; i < NTOOLS; i++) if (!strcmp(TOOLS[i].id, id)) return i; return -1; }
/* the ids in FILE (one a line, at most one of each): their places in TOOLS in *sel; dies on anything not on the list, before
   anything else of setup is done */
static int tools_parse(const char *file, int sel[])
{
	int n = 0; size_t len = 0; char *t = slurp(file, &len); unlink(file);
	if (!t) die("the starting tools could not be read");
	if (len > 4096 || strlen(t) != len) die("refused: the starting tools are not a list of names");
	for (char *sv, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		size_t k = strlen(l); while (k && (l[k - 1] == '\r' || l[k - 1] == ' ')) l[--k] = 0;
		if (!k) continue;
		int i = tool_find(l);
		if (i < 0) { char safe[40]; size_t j = 0; for (const char *c = l; *c && j < sizeof safe - 1; c++) safe[j++] = isalnum((unsigned char)*c) || *c == '-' ? *c : '?'; safe[j] = 0;
			die("refused: \"%s\" is not one of the starting tools (nothing was installed)", safe); }
		int dup = 0; for (int m = 0; m < n; m++) if (sel[m] == i) dup = 1;
		if (!dup) sel[n++] = i;
	}
	free(t); return n;
}
/* 1.6.3 Part 33: how a command runs inside Debian as its root (the host test runs it in a chroot instead) */
static int (*tools_run)(int root, const char *in, char *const argv[]) = run_in;
static int debs_sync(int with_main);   /* 1.6.4 Part 9, item 4 (below) */
/* is the package installed in Debian already? */
static int pkg_have(const char *pkg)
{
	/* (the name is one of TOOLS's, never the request's) */
	char cmd[300]; snprintf(cmd, sizeof cmd, "[ \"$(dpkg-query -W -f='${db:Status-Status}' '%s' 2>/dev/null)\" = installed ]", pkg);
	char *b[] = { "/bin/sh", "-c", cmd, NULL };
	return tools_run(1, NULL, b) == 0;
}
/* apt-get install -y --no-install-recommends PKGS..., as Debian's root, non-interactive; its own lines go to the log */
static int apt_install(const char *const pk[], int n)
{
	char *a[40]; int k = 0;
	a[k++] = "/usr/bin/env"; a[k++] = "DEBIAN_FRONTEND=noninteractive"; a[k++] = "/usr/bin/apt-get"; a[k++] = "install"; a[k++] = "-y"; a[k++] = "--no-install-recommends";
	for (int i = 0; i < n && k < 38; i++) a[k++] = (char *)pk[i];
	a[k] = NULL; return tools_run(1, NULL, a);
}
/* "Installing your starting tools": what Debian does not have yet of the chosen ones, from the network Debian has. Never a
   half-set-up Debian: Debian is set up and ready before this, and stays so whatever happens here; what could not be
   installed is said, with the one line that adds it later. 0: all there; 1: some missing (said). */
static int tools_install(const int sel[], int n)
{
	const char *want[40]; int nw = 0;
	for (int i = 0; i < n; i++) for (int k = 0; k < 3 && TOOLS[sel[i]].pkgs[k]; k++) if (nw < 40 && !pkg_have(TOOLS[sel[i]].pkgs[k])) want[nw++] = TOOLS[sel[i]].pkgs[k];
	if (!nw) { say("tools all there"); return 0; }
	say("step Installing your starting tools");
	char *up[] = { "/usr/bin/env", "DEBIAN_FRONTEND=noninteractive", "/usr/bin/apt-get", "update", NULL };
	tools_run(1, NULL, up);
	if (apt_install(want, nw)) for (int i = 0; i < nw; i++) { const char *one[] = { want[i] }; apt_install(one, 1); }   /* (one at a time: which ones failed) */
	char miss[600] = "", line[700] = "sudo apt install"; int nm = 0;
	for (int i = 0; i < n; i++) {
		int all = 1; for (int k = 0; k < 3 && TOOLS[sel[i]].pkgs[k]; k++) if (!pkg_have(TOOLS[sel[i]].pkgs[k])) all = 0;
		if (all) continue;
		snprintf(miss + strlen(miss), sizeof miss - strlen(miss), "%s%s", nm++ ? ", " : "", TOOLS[sel[i]].label);
		for (int k = 0; k < 3 && TOOLS[sel[i]].pkgs[k]; k++) snprintf(line + strlen(line), sizeof line - strlen(line), " %s", TOOLS[sel[i]].pkgs[k]);
	}
	if (!nm) { say("tools installed"); return 0; }
	say("tools missing %s", miss); say("tools later %s", line);
	return 1;
}

static int cmd_setup(const char *pwfile, const char *toolsfile)
{
	char *pw = slurp(pwfile, NULL); unlink(pwfile);   /* (taken at once: never left behind, whatever is refused below) */
	int sel[NTOOLS], nsel = toolsfile ? tools_parse(toolsfile, sel) : 0;   /* (1.6.3 Part 33: refused here, before anything) */
	if (getuid()) die("run as root");
	if (access("/persist", W_OK) || system("mountpoint -q /persist")) die("Debian needs an installed Rudolf OS (a data partition); it cannot be kept on a live disc");
	struct statvfs v; if (!statvfs("/persist", &v) && (unsigned long long)v.f_bavail * v.f_frsize < 600ull << 20) die("not enough free space: Debian needs at least 600 MB");
	if (!pw) die("no password given");
	char *nl = strchr(pw, '\n'); if (nl) *nl = 0;
	if (!pw_long(pw) || strchr(pw, ':')) die("the password needs at least 8 characters and no ':'");   /* (1.6.5: rudolf-pwlen.h) */
	char url[400], u2[460], hex[65], want[80], file[120], ver[40], sz[40];
	base_url(url, sizeof url);
	stop();
	mkdirs(DL, 0755);
	say("step Checking the download");
	snprintf(u2, sizeof u2, "%s/debian.txt", url); if (download(u2, DL "/debian.txt", 0)) die("could not download the Debian list from %s", url);
	snprintf(u2, sizeof u2, "%s/debian.txt.sig", url); if (download(u2, DL "/debian.txt.sig", 0)) die("could not download the signature");
	size_t ml, sl; char *m = slurp(DL "/debian.txt", &ml), *s = slurp(DL "/debian.txt.sig", &sl);
	if (!m || !s || !verify_sig(m, ml, (unsigned char *)s, sl)) die("refused: the Debian download is not signed by a trusted key");
	field(m, "file", file, sizeof file); field(m, "sha256", want, sizeof want); field(m, "debian", ver, sizeof ver); field(m, "size", sz, sizeof sz);
	if (!*file || strchr(file, '/') || strlen(want) != 64) die("the Debian list is not valid");
	say("step Downloading Debian %s (%lld MB)", ver, atoll(sz) >> 20);
	snprintf(u2, sizeof u2, "%s/%s", url, file);
	char tar[200]; snprintf(tar, sizeof tar, DL "/%s", file);
	if (download(u2, tar, 1)) die("the download failed; check the internet connection and try again");
	if (sha256_file(tar, hex) || strcmp(hex, want)) { unlink(tar); die("refused: the download is damaged (checksum does not match)"); }
	chmod(tar, 0644);
	say("step Unpacking");
	char cmd[300]; snprintf(cmd, sizeof cmd, "rm -rf " ROOT); if (system(cmd)) {}
	mkdir(ROOT, 0755); if (chown(ROOT, SHIFT, SHIFT)) {}
	pid_t p = fork_userns();
	if (!p) {   /* root inside the namespace, so files get Debian's owners shifted as above */
		if (chdir(ROOT)) _exit(1);
		execl("/bin/busybox", "tar", "--numeric-owner", "-xJf", tar, NULL); _exit(127);
	}
	int st; waitpid(p, &st, 0);
	if (!WIFEXITED(st) || WEXITSTATUS(st)) { if (system(cmd)) {} die("unpacking failed"); }
	unlink(tar);
	write_str(ROOT "/.rudolf-ready", ver);
	say("step Setting up your account");
	/* the Linux password, for root and rudolf; the home folder's shell settings when it has none */
	char in[300]; snprintf(in, sizeof in, "root:%s\nrudolf:%s\n", pw, pw); memset(pw, 0, strlen(pw)); free(pw);
	char *a1[] = {"/usr/sbin/chpasswd", NULL};
	int r = run_in(1, in, a1); memset(in, 0, sizeof in);
	if (r) die("could not set the password");
	char *a2[] = {"/bin/sh", "-c", "for f in .bashrc .profile .bash_logout; do [ -e \"$HOME/$f\" ] || cp /etc/skel/$f \"$HOME/\"; done", NULL};
	run_in(0, NULL, a2);
	write_str(RUND "/apps-changed", "1");
	debs_sync(0);   /* 1.6.4 Part 9, item 4: rudolf-wine installed before Debian was: its pin is in place for Install Wine */
	/* 1.6.3 Part 33: the starting tools, once Debian is ready (it stays ready whatever happens here) */
	if (nsel && tools_install(sel, nsel)) {
		char line[700] = "sudo apt install"; for (int i = 0; i < nsel; i++) for (int k = 0; k < 3 && TOOLS[sel[i]].pkgs[k]; k++) if (!pkg_have(TOOLS[sel[i]].pkgs[k])) snprintf(line + strlen(line), sizeof line - strlen(line), " %s", TOOLS[sel[i]].pkgs[k]);
		say("done Debian %s is ready; some starting tools could not be installed (no network?): add them later with %s", ver, line);
		return 0;
	}
	say("done Debian %s is ready", ver);
	return 0;
}

/* ------------------------------------------------------------------ run */
static int run_in(int root, const char *in, char *const argv[])
{
	int pp[2]; if (in && pipe(pp)) die("pipe");
	pid_t c = enter(root, NULL);
	if (!c) {
		if (in) { dup2(pp[0], 0); close(pp[0]); close(pp[1]); }
		execvp(argv[0], argv); fprintf(stderr, "rudolf-debian: %s: %s\n", argv[0], strerror(errno)); _exit(127);
	}
	if (in) { close(pp[0]); if (write(pp[1], in, strlen(in)) < 0) {} close(pp[1]); }
	int st; waitpid(c, &st, 0);
	return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
/* 1.6.5 (the owner's Asus, 2026-12-31: "cp: cannot stat '/home/rudolf/Downloads/CLAUDE-DESKTOP_AMD64.DEB': Permission denied"): a
   command of Debian's root given one of the person's files on its input. An account's folder is its own user's alone (0700), and
   Debian's root may not look into it where the folder's group is not one of Debian's: the person's user opens the file, inside
   Debian, so nothing is read that the person could not read (a link to another's file is not either). */
static int run_fed(const char *file, char *const argv[])
{
	int pp[2], st, sf; if (pipe(pp)) die("pipe");
	pid_t u = enter(0, NULL);
	if (!u) {
		close(pp[0]); signal(SIGPIPE, SIG_IGN); struct stat s; int f = open(file, O_RDONLY | O_CLOEXEC | O_NONBLOCK);
		if (f < 0 || fstat(f, &s) || !S_ISREG(s.st_mode)) { fprintf(stderr, "rudolf-debian: %s cannot be read (%s)\n", file, f < 0 ? strerror(errno) : "not a file"); _exit(3); }
		static char b[1 << 16]; ssize_t n;
		while ((n = read(f, b, sizeof b)) != 0) { if (n < 0) { if (errno == EINTR) continue; _exit(3); }
			for (ssize_t o = 0; o < n;) { ssize_t w = write(pp[1], b + o, (size_t)(n - o)); if (w < 0) { if (errno == EINTR) continue; _exit(4); } o += w; } }
		_exit(0);
	}
	close(pp[1]); pid_t c = enter(1, NULL);
	if (!c) { dup2(pp[0], 0); close(pp[0]); execvp(argv[0], argv); fprintf(stderr, "rudolf-debian: %s: %s\n", argv[0], strerror(errno)); _exit(127); }
	close(pp[0]); waitpid(c, &st, 0); waitpid(u, &sf, 0); int r = WIFEXITED(st) ? WEXITSTATUS(st) : 1;
	return r ? r : WIFEXITED(sf) ? WEXITSTATUS(sf) : 1;
}
/* 1.6.5: MODE FILE ALSO: the package whose launcher FILE is; "uninfo" says it and what goes with it, "undeb" removes it. Nothing is added to
   what apt takes away by itself (no autoremove), and never one Debian cannot be without */
#define UNDEB "export LC_ALL=C DEBIAN_FRONTEND=noninteractive; p=$(dpkg-query -S \"$2\" 2>/dev/null | sed -n 's/^\\([a-z0-9][a-z0-9+.-]*\\)\\(:[a-z0-9]*\\)\\{0,1\\}: .*/\\1\\2/p' | head -n 1); " \
	"[ -n \"$p\" ] || { echo 'rudolf-debian: it belongs to no package: whoever put it there can remove it' >&2; exit 4; }; " \
	"e=$(dpkg-query -W -f='${Essential} ${Protected}' \"$p\" 2>/dev/null); case $e in *yes*) echo 'rudolf-debian: Debian cannot be without it' >&2; exit 4;; esac; " \
	"o=$(apt-get -s remove \"$p\" 2>&1) || { echo \"$o\" | grep '^E:' | head -n 2 >&2; echo 'rudolf-debian: it cannot be removed now' >&2; exit 4; }; " \
	"l=$(echo \"$o\" | sed -n 's/^Remv \\([^ ]*\\).*/\\1/p' | grep -vxF -e \"${p%%:*}\" -e \"$p\"); n=$(echo \"$l\" | grep -c .); " \
	"if [ \"$1\" = uninfo ]; then echo \"package $p\"; for x in $l; do echo \"also $x\"; done; exit 0; fi; " \
	"[ \"$n\" = \"$3\" ] || { echo 'rudolf-debian: what goes with it has changed: open Uninstall again' >&2; exit 4; }; echo \"step Removing $p\"; apt-get remove -y \"$p\""
/* packages an earlier installation left half done (Wine's on the owner's Asus, 2026-12-31: 584 unpacked and not one set up, so nothing
   else could be installed after it either): set up first, and what they still need fetched. After apt-get update */
#define DEB_MEND "if [ -n \"$(dpkg --audit 2>/dev/null)\" ]; then echo 'step Finishing an installation that was cut off'; dpkg --configure -a; apt-get install -y -f || echo 'note: an earlier installation could not be finished'; fi; "
/* Wine there, and set up: a launcher of it is there as soon as it is unpacked, and it runs only once "wine" is made at its setting up */
static int wine_there(void)
{
	if (access(ROOT "/usr/bin/wine-stable", X_OK)) return 0;
	FILE *f = fopen(ROOT "/var/lib/dpkg/status", "re"); if (!f) return 1; char *l = NULL; size_t n = 0; int mine = 0, half = 0;
	while (getline(&l, &n, f) > 0) {
		if (!strncmp(l, "Package: ", 9)) { l[strcspn(l, "\n")] = 0; mine = !strcmp(l + 9, "wine") || !strcmp(l + 9, "wine64") || !strcmp(l + 9, "wine32") || !strcmp(l + 9, "libwine"); }
		else if (mine && !strncmp(l, "Status: ", 8)) half |= strstr(l, " unpacked") || strstr(l, " half-") || strstr(l, " reinstreq "); }
	free(l); fclose(f); return !half;
}
static int cmd_run(int argc, char **argv)
{
	int root = 0, bg = 0; const char *cwd = NULL, *log = NULL; int i = 0;
	for (; i < argc; i++) {
		if (!strcmp(argv[i], "--root")) root = 1; else if (!strcmp(argv[i], "--bg")) bg = 1; else if (!strcmp(argv[i], "--nonet")) nonet = 1;
		else if (!strcmp(argv[i], "--only") && i + 1 < argc) only_dir = argv[++i];
		else if (!strcmp(argv[i], "--cwd") && i + 1 < argc) cwd = argv[++i]; else if (!strcmp(argv[i], "--log") && i + 1 < argc) log = argv[++i];
		else if (!strcmp(argv[i], "--")) { i++; break; } else break;
	}
	if (i >= argc) die("nothing to run");
	if (bg) { pid_t d = fork(); if (d) return 0; setsid(); }
	int lf = -1; if (log) lf = open(log, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644);
	pid_t c = enter(root, cwd);
	if (!c) {
		if (bg) { int n = open("/dev/null", O_RDWR); dup2(n, 0); if (lf < 0) { dup2(n, 1); dup2(n, 2); } }
		if (lf >= 0) { dup2(lf, 1); dup2(lf, 2); }
		execvp(argv[i], argv + i); fprintf(stderr, "rudolf-debian: %s: %s\n", argv[i], strerror(errno)); _exit(127);
	}
	int st; waitpid(c, &st, 0);
	return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}

/* ------------------------------------------------------------------ terminal server */
#define TBUF (512 * 1024)
static char tb[TBUF]; static long long tstart, tend;   /* absolute offsets of the kept output */
static void tadd(const char *p, ssize_t n)
{
	for (ssize_t i = 0; i < n; i++) tb[(tend + i) % TBUF] = p[i];
	tend += n; if (tend - tstart > TBUF) tstart = tend - TBUF;
}
typedef struct { int fd; long long off; time_t until; } waiter;
/* 1.6.4 (the owner, 2026-12-01, the Dell: "I have npm installing ... with the terminal minimized. The loading visual is not
   showing on the taskbar button for it"): 1 while a command runs in the shell, from the terminal's own foreground process
   group against its session: the shell made the session (setsid), so its own group is the session's while it waits at its
   prompt, and a command's group while one runs (bash's job control). Asked on the master side, the kernel answers for the
   terminal's other end, in this process's own PID namespace (the shell is in the sandbox's). After the offset of each read's
   answer, so the Terminal's minimized taskbar button can show its creeping fill (tbprog61.js) */
static int t_m = -1;
static int t_fg(int done) { if (done || t_m < 0) return 0; pid_t pg = tcgetpgrp(t_m), sid = tcgetsid(t_m); return pg > 0 && sid > 0 && pg != sid; }
static void send_from(int fd, long long off, int done, int code)
{
	if (off < tstart) off = tstart; if (off > tend) off = tend;
	if (done && off >= tend) { dprintf(fd, "X %d\n", code); return; }
	dprintf(fd, "%lld %d\n", tend, t_fg(done));
	for (long long o = off; o < tend; ) {
		long long s = o % TBUF, n = tend - o; if (s + n > TBUF) n = TBUF - s;
		ssize_t w = write(fd, tb + s, n); if (w <= 0) break; o += w;
	}
}
/* 1.6.3 (the owner, 2026-12-03: Debian's `hollywood` run in a Terminal kept going after its window closed, its tmux server, no
   longer drawn anywhere, starting cmatrix after cmatrix, each failing at once, ~20 a minute and dozens left behind): a Terminal
   tab's programs end with the tab. Each tab's shell carries RUDOLF_TERM=ID, which every program started from it inherits, also
   those that leave its session (setsid, nohup, a tmux or screen server, a daemon). When the tab closes (K), when its shell ends,
   or when nothing has asked for the tab for TERM_IDLE seconds (ten minutes) (its window went without saying so), every process of the Debian
   sandbox (its PID namespace, nothing else) carrying this tab's mark is ended: SIGHUP and SIGTERM, then SIGKILL 3 s later for
   what is left. Another tab's programs, and the graphical apps (started without a mark), are never touched. */
static int TERM_IDLE = 600;   /* (ten minutes: an open Terminal asks every 20 s, minimized or not) */
static int env_marked(pid_t pid, const char *var, const char *id, ino_t ns);
static int term_marked(pid_t pid, const char *id, ino_t ns) { return env_marked(pid, "RUDOLF_TERM", id, ns); }
/* a process of the sandbox (the keeper's pid namespace) whose environment holds VAR=ID */
static int env_marked(pid_t pid, const char *var, const char *id, ino_t ns)
{
	char p[64]; struct stat st; snprintf(p, sizeof p, "/proc/%d/ns/pid", (int)pid); if (stat(p, &st) || st.st_ino != ns) return 0;
	snprintf(p, sizeof p, "/proc/%d/environ", (int)pid); int f = open(p, O_RDONLY | O_CLOEXEC); if (f < 0) return 0;
	static char b[65536]; ssize_t n = read(f, b, sizeof b - 1); close(f); if (n <= 0) return 0; b[n] = 0;
	char want[96]; int wl = snprintf(want, sizeof want, "%s=%s", var, id);
	for (ssize_t i = 0; i < n; i += strlen(b + i) + 1) if (!strncmp(b + i, want, wl) && b[i + wl] == 0) return 1;
	return 0;
}
static int term_signal(const char *id, int sig)
{
	pid_t k = keeper_pid(); if (!k) return 0;
	char p[64]; struct stat st; snprintf(p, sizeof p, "/proc/%d/ns/pid", (int)k); if (stat(p, &st)) return 0;
	DIR *d = opendir("/proc"); if (!d) return 0; struct dirent *e; int n = 0;
	while ((e = readdir(d))) { if (!isdigit((unsigned char)e->d_name[0])) continue; pid_t pid = atoi(e->d_name);
		if (pid <= 1 || pid == getpid() || pid == k) continue;
		/* (held by a pidfd before it is looked at, so the signal reaches the process checked, never another given its number since) */
		int pf = (int)syscall(SYS_pidfd_open, pid, 0); if (pf < 0) continue;
		if (term_marked(pid, id, st.st_ino)) { n++; if (sig) { syscall(SYS_pidfd_send_signal, pf, sig, NULL, 0); if (sig == SIGTERM) syscall(SYS_pidfd_send_signal, pf, SIGHUP, NULL, 0); } }
		close(pf); }
	closedir(d); return n;
}
static void term_end_all(const char *id)
{
	if (!term_signal(id, SIGTERM)) return;
	for (int i = 0; i < 30; i++) { struct timespec ts = {0, 100000000}; nanosleep(&ts, NULL); if (!term_signal(id, 0)) return; }
	term_signal(id, SIGKILL);
}
static int cmd_pty(const char *id, int root, const char *cwd)
{
	for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c)) die("bad terminal id");
	if (strlen(id) > 32) die("bad terminal id");
	start();
	mkdirs(TERMD, 0700);
	char sp[160]; snprintf(sp, sizeof sp, TERMD "/%s.sock", id); unlink(sp);
	int ls = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0); struct sockaddr_un sa = {.sun_family = AF_UNIX};
	snprintf(sa.sun_path, sizeof sa.sun_path, "%s", sp);
	if (ls < 0 || bind(ls, (struct sockaddr *)&sa, sizeof sa) || listen(ls, 16)) die("cannot open the terminal socket");
	chmod(sp, 0600);
	/* daemon: detach from rudolfd's request */
	pid_t d = fork(); if (d < 0) die("fork"); if (d) { printf("%s\n", id); return 0; }
	setsid(); int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1); dup2(nul, 2);
	/* the terminal itself is made inside the sandbox, so programs there see their own /dev/pts */
	int sv[2]; if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sv)) _exit(1);
	pid_t sh = enter(root, cwd);
	if (!sh) {
		close(sv[0]);
		int m = posix_openpt(O_RDWR | O_NOCTTY); if (m < 0 || grantpt(m) || unlockpt(m)) _exit(1);
		char *pn = ptsname(m);
		/* hand the master to the server, then become the shell on the other end */
		struct msghdr mh = {0}; char c = 'm'; struct iovec iov = {&c, 1}; char cb[CMSG_SPACE(sizeof(int))] = {0};
		mh.msg_iov = &iov; mh.msg_iovlen = 1; mh.msg_control = cb; mh.msg_controllen = sizeof cb;
		struct cmsghdr *cm = CMSG_FIRSTHDR(&mh); cm->cmsg_level = SOL_SOCKET; cm->cmsg_type = SCM_RIGHTS; cm->cmsg_len = CMSG_LEN(sizeof(int)); memcpy(CMSG_DATA(cm), &m, sizeof(int));
		if (sendmsg(sv[1], &mh, 0) < 0) _exit(1); close(sv[1]);
		setsid();
		int s = open(pn, O_RDWR); if (s < 0) _exit(1);
		ioctl(s, TIOCSCTTY, 0); close(m);
		dup2(s, 0); dup2(s, 1); dup2(s, 2); if (s > 2) close(s);
		struct winsize ws = {30, 100, 0, 0}; ioctl(0, TIOCSWINSZ, &ws);
		setenv("RUDOLF_TERM", id, 1);   /* (1.6.3: this tab's mark, inherited by all it starts: term_end_all) */
		if (!root && !access("/etc/motd", R_OK)) { char *t = slurp("/etc/motd", NULL); if (t) { if (write(1, t, strlen(t)) < 0) {} free(t); } }
		/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 9: File Explorer's Open in Terminal): the folder is only ever given to chdir(), as the user,
		   inside Debian; one that is not there any more, or not to be opened, is said (without its name, which could hold anything), and
		   the shell starts in the home folder, where enter() left it */
		if (cwd && chdir(cwd)) { if (dprintf(1, "The folder could not be opened here (%s), so the terminal starts in your home folder.\n", strerror(errno)) < 0) {} }
		execl("/bin/bash", "-bash", NULL); _exit(127);
	}
	close(sv[1]);
	struct msghdr mh = {0}; char c; struct iovec iov = {&c, 1}; char cb[CMSG_SPACE(sizeof(int))];
	mh.msg_iov = &iov; mh.msg_iovlen = 1; mh.msg_control = cb; mh.msg_controllen = sizeof cb;
	int m = -1;
	if (recvmsg(sv[0], &mh, 0) == 1) { struct cmsghdr *cm = CMSG_FIRSTHDR(&mh); if (cm && cm->cmsg_type == SCM_RIGHTS) memcpy(&m, CMSG_DATA(cm), sizeof(int)); }
	close(sv[0]);
	if (m < 0) { unlink(sp); _exit(1); }
	t_m = m;
	waiter w[32]; int nw = 0, done = 0, code = 0, ended_all = 0; time_t ended = 0, asked = time(NULL);
	{ const char *ti = getenv("RUDOLF_TERM_IDLE"); if (ti && atoi(ti) >= 2) TERM_IDLE = atoi(ti); }   /* (shorter in tests) */
	signal(SIGPIPE, SIG_IGN);
	for (;;) {
		struct pollfd p[34]; int np = 0;
		p[np++] = (struct pollfd){ls, POLLIN, 0};
		if (!done) p[np++] = (struct pollfd){m, POLLIN, 0};
		poll(p, np, 1000);
		time_t now = time(NULL);
		if (!done && (p[1].revents & (POLLIN | POLLHUP | POLLERR))) {
			char b[16384]; ssize_t n = read(m, b, sizeof b);
			if (n > 0) tadd(b, n);
			else { int st; done = 1; ended = now; if (sh > 0 && waitpid(sh, &st, WNOHANG) > 0) { code = WIFEXITED(st) ? WEXITSTATUS(st) : 1; sh = -1; } }
		}
		if (p[0].revents & POLLIN) {
			int cfd = accept4(ls, NULL, NULL, SOCK_CLOEXEC);
			if (cfd >= 0) {
				char line[64]; int ln = 0; char ch;
				struct timeval tv = {5, 0}; setsockopt(cfd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
				while (ln < 63 && read(cfd, &ch, 1) == 1 && ch != '\n') line[ln++] = ch;
				line[ln] = 0;
				if (line[0] == 'R' || line[0] == 'W' || line[0] == 'S') asked = now;
				if (line[0] == 'R') {
					long long off = 0; int wait = 20; sscanf(line + 2, "%lld %d", &off, &wait); if (wait < 0 || wait > 25) wait = 20;
					if (off < tend || done || nw >= 32 || !wait) { send_from(cfd, off, done, code); close(cfd); }
					else w[nw++] = (waiter){cfd, off, now + wait};
				} else if (line[0] == 'W' && !done) {
					long n = atol(line + 2); char b[8192];
					while (n > 0) { ssize_t r = read(cfd, b, n > (long)sizeof b ? (long)sizeof b : n); if (r <= 0) break; if (write(m, b, r) < 0) break; n -= r; }
					if (write(cfd, "ok\n", 3) < 0) {} close(cfd);
				} else if (line[0] == 'S' && !done) {
					int rows = 0, cols = 0; sscanf(line + 2, "%d %d", &rows, &cols);
					if (rows > 0 && cols > 0 && rows < 500 && cols < 1000) { struct winsize ws = {rows, cols, 0, 0}; ioctl(m, TIOCSWINSZ, &ws); }
					if (write(cfd, "ok\n", 3) < 0) {} close(cfd);
				} else if (line[0] == 'K') {
					if (!done) { pid_t pg = tcgetpgrp(m); if (pg > 0) kill(-pg, SIGHUP); if (sh > 0) kill(sh, SIGHUP); }
					if (write(cfd, "ok\n", 3) < 0) {} close(cfd);
					if (!ended_all) { ended_all = 1; term_end_all(id); }
				} else close(cfd);
			}
		}
		for (int i = 0; i < nw; ) {
			if (w[i].off < tend || done || now >= w[i].until) { send_from(w[i].fd, w[i].off, done, code); close(w[i].fd); w[i] = w[--nw]; }
			else i++;
		}
		/* (1.6.3: the shell itself ended, though a program it left still holds the terminal open, so its master never reads an end) */
		if (!done) { int st; if (waitpid(sh, &st, WNOHANG) > 0) { code = WIFEXITED(st) ? WEXITSTATUS(st) : 1; done = 1; ended = now; sh = -1; } }
		/* (the window went without closing its tab: nobody has asked for a while) */
		if (!done && !nw && now - asked > TERM_IDLE) { pid_t pg = tcgetpgrp(m); if (pg > 0) kill(-pg, SIGHUP); if (sh > 0) kill(sh, SIGHUP); if (!ended_all) { ended_all = 1; term_end_all(id); } }
		if (done && !ended_all) { ended_all = 1; term_end_all(id); }
		if (done) { int st; if (sh > 0 && waitpid(sh, &st, WNOHANG) > 0) { code = WIFEXITED(st) ? WEXITSTATUS(st) : 1; sh = -1; } if (now - ended > 30) break; }
	}
	unlink(sp); _exit(0);
}

/* ------------------------------------------------------------------ graphical apps */
static void jstr(FILE *o, const char *s) { fputc('"', o); for (; s && *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') fprintf(o, "\\%c", c); else if (c < 0x20) fprintf(o, "\\u%04x", c); else fputc(c, o); } fputc('"', o); }
static int dkey(const char *line, const char *k, char *out, size_t n)
{
	size_t kl = strlen(k); if (strncmp(line, k, kl) || line[kl] != '=') return 0;
	snprintf(out, n, "%s", line + kl + 1); size_t l = strlen(out); while (l && (out[l - 1] == '\n' || out[l - 1] == '\r')) out[--l] = 0; return 1;
}
typedef struct { char name[160], exec[600], icon[200], cls[120], mime[600], cats[200], path[400]; int hidden, term, nodisp; } desk;
static int read_desk(const char *path, desk *d)
{
	memset(d, 0, sizeof *d); FILE *f = fopen(path, "r"); if (!f) return -1;
	char l[1024]; int in = 0, gotname = 0;
	while (fgets(l, sizeof l, f)) {
		if (l[0] == '[') { in = !strncmp(l, "[Desktop Entry]", 15); continue; } if (!in) continue;
		char v[600];
		if (!gotname && dkey(l, "Name", d->name, sizeof d->name)) gotname = 1;
		else if (dkey(l, "Exec", d->exec, sizeof d->exec)) {} else if (dkey(l, "Icon", d->icon, sizeof d->icon)) {}
		else if (dkey(l, "StartupWMClass", d->cls, sizeof d->cls)) {} else if (dkey(l, "MimeType", d->mime, sizeof d->mime)) {}
		else if (dkey(l, "Categories", d->cats, sizeof d->cats)) {} else if (dkey(l, "Path", d->path, sizeof d->path)) {}
		else if (dkey(l, "NoDisplay", v, sizeof v) && !strcmp(v, "true")) d->nodisp = 1;
		else if (dkey(l, "Hidden", v, sizeof v) && !strcmp(v, "true")) d->hidden = 1;
		else if (dkey(l, "Terminal", v, sizeof v) && !strcmp(v, "true")) d->term = 1;
		else if (dkey(l, "Type", v, sizeof v) && strcmp(v, "Application")) d->hidden = 1;
	}
	fclose(f);
	/* (1.4.9) Exec= is first unescaped as a string value (\\ \s \t \n \r), as the desktop entry rules say; the
	   words are split after that. Wine writes Windows paths as C:\\\\users\\\\..., which must reach it as C:\users\... */
	{ char *r = d->exec, *w = d->exec; while (*r) { if (r[0] == '\\' && r[1]) { char c = r[1]; *w++ = c == 's' ? ' ' : c == 't' ? '\t' : c == 'n' ? '\n' : c == 'r' ? '\r' : c == '\\' ? '\\' : (*w++ = '\\', c); r += 2; } else *w++ = *r++; } *w = 0; }
	return d->name[0] && d->exec[0] ? 0 : -1;
}
/* an icon file inside Debian for an Icon= name (path as seen from Rudolf OS) */
static int find_icon(const char *icon, char *out, size_t n)
{
	if (!icon[0]) return 0;
	if (icon[0] == '/') { snprintf(out, n, ROOT "%s", icon); return !access(out, R_OK) && !strstr(icon, ".."); }
	if (strchr(icon, '/')) return 0;
	const char *sizes[] = {"128x128", "256x256", "96x96", "64x64", "48x48", "scalable", "512x512", "32x32", NULL};
	const char *themes[] = {"hicolor", "Adwaita", "breeze", NULL};
	for (int t = 0; themes[t]; t++) for (int i = 0; sizes[i]; i++) {
		snprintf(out, n, ROOT "/usr/share/icons/%s/%s/apps/%s.png", themes[t], sizes[i], icon); if (!access(out, R_OK)) return 1;
		snprintf(out, n, ROOT "/usr/share/icons/%s/%s/apps/%s.svg", themes[t], sizes[i], icon); if (!access(out, R_OK)) return 1;
	}
	/* 1.4.9: the person's own icons (Wine puts each installed Windows program's icon here) */
	for (int i = 0; sizes[i]; i++) { snprintf(out, n, "%s/.local/share/icons/hicolor/%s/apps/%s.png", out_home(), sizes[i], icon); if (!access(out, R_OK)) return 1; }
	snprintf(out, n, ROOT "/usr/share/pixmaps/%s.png", icon); if (!access(out, R_OK)) return 1;
	snprintf(out, n, ROOT "/usr/share/pixmaps/%s.svg", icon); if (!access(out, R_OK)) return 1;
	snprintf(out, n, ROOT "/usr/share/pixmaps/%s.xpm", icon); return !access(out, R_OK);
}
/* the folders launchers are read from: Debian's menu, and (1.4.8) Wine's own folder, where Debian keeps the "Wine
   Windows Program Loader" (wine.desktop: opens .exe, .msi and .bat files; kept out of menus) */
static const char *const APPDIRS[] = { "/usr/share/applications", "/usr/share/wine/applications", NULL };
/* 1.4.9: launchers in the person's own folder (/home/rudolf/.local/share/applications, any depth): Wine makes one there
   for each Windows program it installs (Starport GE: wine/Programs/StarportGE/Starport GE.desktop). Their IDs are
   "u-" and the launcher's path inside that folder in hex, so any file name works. Only launchers shown in menus are
   listed (Wine's per-file-type ones, wine-extension-*, are not), and none with the name of one of Debian's own. */
#define UAPPS "/home/rudolf/.local/share/applications"   /* (inside Debian) */
/* the same folder as Rudolf OS sees it: the desktop's /home/rudolf, or the signed-in account's home (1.5.9) */
static const char *uapps_out(void) { static char b[400]; snprintf(b, sizeof b, "%s/.local/share/applications", out_home()); return b; }
static void hexid(const char *rel, char *out, size_t n) { size_t o = snprintf(out, n, "u-"); for (const char *c = rel; *c && o + 3 < n; c++) o += snprintf(out + o, n - o, "%02x", (unsigned char)*c); }
static int unhexid(const char *id, char *rel, size_t n)
{
	if (strncmp(id, "u-", 2)) return -1;
	id += 2; size_t l = strlen(id), o = 0; if (l % 2 || l / 2 >= n) return -1;
	for (size_t i = 0; i < l; i += 2) { unsigned v; if (sscanf(id + i, "%2x", &v) != 1 || !v) return -1; rel[o++] = (char)v; }
	rel[o] = 0; return strstr(rel, "..") || rel[0] == '/' ? -1 : 0;
}
/* (sys: a launcher of a package's, which debian/undeb can remove. 1.6.5: "wine": one Wine made for a Windows program, and "wdir", its folder in
   Wine's C:, where its uninstaller is: desktop/uninst165.js) */
static int app_out(const char *id, desk *k, int first, int sys)
{
	char ic[600]; int hi = find_icon(k->icon, ic, sizeof ic);
	printf("%s{\"id\":", first ? "" : ","); jstr(stdout, id);
	printf(",\"name\":"); jstr(stdout, k->name); printf(",\"wmclass\":"); jstr(stdout, k->cls);
	printf(",\"mime\":"); jstr(stdout, k->mime); printf(",\"categories\":"); jstr(stdout, k->cats);
	printf(",\"icon\":"); jstr(stdout, hi ? ic : ""); printf(",\"menu\":%s", k->nodisp ? "false" : "true");
	if (sys) printf(",\"sys\":true");
	if (!sys && strstr(k->exec, "WINEPREFIX=")) { static const char C[] = "/.wine/dosdevices/c:/"; const char *w = strstr(k->path, C); printf(",\"wine\":true,\"wdir\":"); jstr(stdout, w && !strstr(w, "/..") ? w + sizeof C - 1 : ""); }
	printf("}"); return 0;
}
static char sysnames[256][160]; static int nsys;
static void user_apps(const char *dir, const char *rel, int depth, int *first)
{
	DIR *d = depth < 6 ? opendir(dir) : NULL; struct dirent *e;
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		char p[900], r[700]; snprintf(p, sizeof p, "%s/%s", dir, e->d_name); snprintf(r, sizeof r, "%s%s%s", rel, *rel ? "/" : "", e->d_name);
		struct stat st; if (stat(p, &st)) continue;
		if (S_ISDIR(st.st_mode)) { user_apps(p, r, depth + 1, first); continue; }
		size_t l = strlen(r); if (l < 9 || strcmp(r + l - 8, ".desktop") || !strncmp(e->d_name, "wine-extension-", 15)) continue;
		desk k; if (read_desk(p, &k) || k.hidden || k.term || k.nodisp) continue;
		/* (1.6.4, the owner's report of 2026-12-09: six "Rudolf OS" in the Start menu) Rudolf OS's own Chromium (Oracle, the
		   desktop) makes a launcher here for each web app it installs: the desktop's isolated web app once per build's ID, and the
		   sites one installs from Oracle. They are not Linux apps, and open nothing Debian has: never listed */
		if (strstr(k.exec, "/opt/chromium/chrome") && strstr(k.exec, "--app-id=")) continue;
		int dup = 0; for (int i = 0; i < nsys; i++) if (!strcmp(sysnames[i], k.name)) dup = 1; if (dup) continue;
		r[l - 8] = 0; char id[700]; hexid(r, id, sizeof id); if (strlen(id) > 200) continue;
		app_out(id, &k, *first, 0); *first = 0;
	}
	if (d) closedir(d);
}
static int cmd_apps(void)
{
	who(); printf("{\"ok\":true,\"apps\":["); int first = 1;
	for (int di = 0; APPDIRS[di] && installed(); di++) {
	char dp[256]; snprintf(dp, sizeof dp, ROOT "%s", APPDIRS[di]);
	DIR *d = opendir(dp); struct dirent *e;
	while (d && (e = readdir(d))) {
		size_t l = strlen(e->d_name); if (l < 9 || strcmp(e->d_name + l - 8, ".desktop")) continue;
		char p[512]; snprintf(p, sizeof p, "%s/%s", dp, e->d_name);
		if (di) { char q[512]; snprintf(q, sizeof q, ROOT "/usr/share/applications/%s", e->d_name); if (!access(q, F_OK)) continue; }   /* the menu's own wins */
		desk k; if (read_desk(p, &k) || k.hidden || k.term) continue;
		/* 1.4.8: a launcher kept out of menus (NoDisplay) still opens its file types: Wine's "Windows Program
		   Loader" opens .exe and .msi files. It is listed with "menu":false (Open with only, not the Start menu). */
		if (k.nodisp && !k.mime[0]) continue;
		char id[256]; snprintf(id, sizeof id, "%.*s", (int)(l - 8), e->d_name);
		app_out(id, &k, first, 1); first = 0;
		if (!k.nodisp && nsys < 256) snprintf(sysnames[nsys++], sizeof sysnames[0], "%s", k.name);
	}
	if (d) closedir(d);
	}
	if (installed()) user_apps(uapps_out(), "", 0, &first);
	printf("]}\n"); return 0;
}
/* (1.6.1, docs/plan-1.6.1.md Part 15, item 1) a Debian app that can use the system's title bar is asked to once, as Flatpak's are:
   rudolf-apps does it (its list, /usr/share/rudolf/titlebars, deb:LAUNCHER), as the person's own Linux user, in the person's own
   folder as Rudolf OS sees it (Debian's ~/.config is that folder's) */
static void titlebar_ask(const char *id)
{
	char key[200]; snprintf(key, sizeof key, "deb:%s", id);
	if (strlen(id) > 180 || access("/usr/bin/rudolf-apps", X_OK)) return;
	who(); const char *home = out_home(); if (!home || home[0] != '/') return;
	pid_t c = fork(); if (c < 0) return;
	if (!c) {
		if (setgroups(0, NULL) || setgid(1000) || setuid(d_uid) || !getuid()) _exit(1);
		int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); }
		setenv("HOME", home, 1);
		execl("/usr/bin/rudolf-apps", "rudolf-apps", "titlebar", key, home, (char *)NULL); _exit(127);
	}
	int st; waitpid(c, &st, 0);
}
/* 1.6.3 (the owner's Asus desktop, 2026-11-28: Starport: GE and Dead Frontier started through Wine both ended at once,
   exit 3, and nothing said what the container had to run them with): what a Windows program runs with, read when one ends
   at once, kept beside its log (RUND/ID.diag.txt) and said with the box once it is shown: Wine's version, its 64- and 32-bit
   GL and Vulkan packages, the renderer, Vulkan's device, /dev/dri, the room left, and this account's newest logs (never
   another account's). A game that ends at once is nearly always one of these. (LR_DIAG_CMD is a test's.) */
#ifndef LR_DIAG_CMD
#define LR_DIAG_CMD \
	"echo '# Wine'; wine --version 2>&1 | head -1; " \
	"echo '# Wine, GL and Vulkan, 64- and 32-bit'; " \
	"dpkg-query -W -f='${Package} ${Version} ${Architecture}\\n' 'wine*' 'libgl1*' 'libglx*' 'libegl*' 'mesa-vulkan-drivers*' 'libvulkan1*' 2>/dev/null | sort | head -20; " \
	"echo '# not installed cleanly'; dpkg --audit 2>&1 | head -5; " \
	"dpkg-query -W -f='${Package}: ${Status}\\n' 'wine32*' 'wine64*' 'libgl1-mesa-dri:i386' 'libglx-mesa0:i386' 'mesa-vulkan-drivers:i386' 2>/dev/null | grep -v 'install ok installed' | head -5; " \
	"echo '# the renderer'; if command -v glxinfo >/dev/null; then timeout 3 glxinfo -B 2>&1 | grep -Ei 'vendor string|renderer string|OpenGL version|OpenGL core profile version|Device:|Video memory' | head -8; else echo '(glxinfo is not installed: apt install mesa-utils)'; fi; " \
	"echo '# Vulkan'; if command -v vulkaninfo >/dev/null; then timeout 3 vulkaninfo --summary 2>&1 | grep -Ei 'apiVersion|driverName|deviceName|deviceType' | head -8; else echo '(vulkaninfo is not installed: apt install vulkan-tools)'; fi; " \
	"echo '# /dev/dri'; ls -l /dev/dri 2>&1 | head -6; " \
	"echo '# room'; df -h /home /tmp 2>&1 | head -4; " \
	"echo '# the newest logs'; find " RUND " -maxdepth 1 -name '*.log' -uid $(id -u) -printf '%T@ %p\\n' 2>/dev/null | sort -rn | head -3 | cut -d' ' -f2- | while read -r f; do echo \"--- $f\"; tail -12 \"$f\"; done"
#endif
#define LR_DIAG_MAX 100   /* (the box says them all; the file, every line) */
static char lr_diag[LR_DIAG_MAX][300]; static int lr_diag_n;
/* a line of our own among the check's (kept with them) */
static void lr_diag_say(FILE *k, const char *l)
{
	if (k) fprintf(k, "%s\n", l);
	if (lr_diag_n < LR_DIAG_MAX) snprintf(lr_diag[lr_diag_n++], sizeof lr_diag[0], "%s", l);
}
/* what a Windows program runs with: the check's lines, or one of ours saying why there are none -- a check that could not
   start, or one that printed nothing. Never nothing at all: the box is shown before this, and would then be silent about
   what the program runs with (two of six runs in #762's CI wrote no readings request, so their box never got them and
   nothing said so). Answers whether they were kept at keep_at (best effort: a check that cannot be kept is still said). */
static int lr_read_diag(const char *keep_at)
{
	lr_diag_n = 0;
	FILE *k = keep_at && *keep_at ? fopen(keep_at, "w") : NULL;
	FILE *p = popen(LR_DIAG_CMD, "r");
	if (!p) {
		int e = errno; char why[220];
		snprintf(why, sizeof why, "(-- what it runs with could not be read: %s --)", strerror(e));
		lr_diag_say(k, why);
	} else {
		char l[400];
		while (fgets(l, sizeof l, p)) {
			size_t n = strlen(l); while (n && (l[n - 1] == '\n' || l[n - 1] == '\r')) l[--n] = 0;
			if (!*l) continue;
			lr_diag_say(k, l);
		}
		pclose(p);
		if (!lr_diag_n) lr_diag_say(k, "(-- what it runs with came back empty: the check ran and printed nothing --)");
	}
	if (k) { int bad = ferror(k); if (fclose(k) || bad) { unlink(keep_at); return 0; } return 1; }
	return 0;
}
/* 1.6.2 (docs/plan-1.6.2.md Part 40, the owner's Vivobook on 2026-11-23: Starport GE's launcher could not find its folder, which
   was in the Wine prefix from before 1.5.9, and nothing at all was shown): a program that ends within LR_QUICK seconds of starting
   with an error (an exit status other than 0, or a signal) is said, as a request of the desktop portal's that waits for no
   answer ("lxfail-...", kind "lxfail": rudolfd's portal/poll hands it to the page, Chromium's and Lite's desktop page or the
   native desktop's hidden page, which shows the message, linux26.js and wineold62.js): the program's name, how it ended, the
   first real error in its log and the last lines (RUND/ID.log; Wine's "fixme:" lines left out, and its driver-service setup
   -- winebth and wineusb, and the scmdatabase line after them -- which fails on every launch of every Windows program and
   once filled this message alone, hiding the cause above it; a real error is any of Wine's err: lines, its own "wine: ..."
   words of a failure, and Direct3D's, whose renderer is where a game usually gives up -- lr_cause), whether it is a Windows
   program, what it runs with (Wine's version, its 64- and 32-bit GL and Vulkan packages, the renderer, /dev/dri, the room
   left, this account's newest logs; read after the request is written, so the box never waits for them, kept in
   RUND/ID.diag.txt, and sent in a request of its own for the box to fill in), and a folder of the Wine prefix it names (its
   launcher's Path=, or the first /home/rudolf/.wine/... in those lines),
   which rudolfd checks against the prefix from before 1.5.9 (rudolfd-wineold.inc). One that runs longer, or ends with 0, is
   not said. */
#ifndef LR_DIR
#define LR_DIR "/run/rudolf/portal/req"
#endif
#define LR_QUICK 10
/* the request as rudolfd lists it (whole: only *.json): everything the box says, but what it runs with -- written at once,
   so the box is shown without waiting for the readings (glxinfo and vulkaninfo can each take seconds) */
static int lr_send(const char *p, const char *tp, const char *id, const desk *k, int status, double secs, int wine,
	const char *dir, const char *log, int nl, char (*lines)[300])
{
	FILE *f = fopen(tp, "w"); if (!f) return 1;
	fprintf(f, "{\"kind\":\"lxfail\",\"app\":"); jstr(f, id); fprintf(f, ",\"name\":"); jstr(f, k->name);
	fprintf(f, ",\"status\":%d,\"secs\":%.1f,\"wine\":%s,\"dir\":", status, secs, wine ? "true" : "false"); jstr(f, dir);
	fprintf(f, ",\"log\":"); jstr(f, log); fprintf(f, ",\"lines\":[");
	for (int i = 0; i < nl; i++) { jstr(f, lines[i]); if (i + 1 < nl) fputc(',', f); }
	fprintf(f, "]}\n");
	int bad = ferror(f); if (fclose(f) || bad) { unlink(tp); return 1; }
	if (rename(tp, p)) { unlink(tp); return 1; }
	return 0;
}
/* the readings, once they are in, in a request of their own: an id of its own (the page never takes an id twice,
   lxPortalPoll's LX.seen) and the id of the box it fills ("of": wineold62.js fills that box in, never a second), and
   nothing the box has already -- its name, how it ended, its lines, its log */
static int lr_send_diag(const char *p, const char *tp, const char *id, const char *diaglog, const char *of)
{
	FILE *f = fopen(tp, "w"); if (!f) return 1;
	fprintf(f, "{\"kind\":\"lxfail\",\"app\":"); jstr(f, id); fprintf(f, ",\"diag\":[");
	for (int i = 0; i < lr_diag_n; i++) { jstr(f, lr_diag[i]); if (i + 1 < lr_diag_n) fputc(',', f); }
	fprintf(f, "],");
	if (diaglog && *diaglog) { fprintf(f, "\"diaglog\":"); jstr(f, diaglog); fputc(',', f); }   /* (empty: nothing was kept) */
	fprintf(f, "\"fill\":true,\"of\":"); jstr(f, of);
	fprintf(f, "}\n");
	int bad = ferror(f); if (fclose(f) || bad) { unlink(tp); return 1; }
	if (rename(tp, p)) { unlink(tp); return 1; }
	return 0;
}
/* what a line of a Windows program's log says about why it stopped: 3, Wine's own word of a failure ("wine: ...",
   how it says a file is missing or an exception was not handled; not its "created the configuration directory");
   2, one of its errors (err:, with or without its thread id, on any of its channels: winediag, d3d); 1, one of
   Direct3D's other lines ("warn:d3d: ... Failed to create swap chain", where a game's renderer gives up); 0, nothing
   (a fixme: says what Wine has not done, not why this program stopped). The highest wins; a tie, the earliest. */
static int lr_cause(const char *p)
{
	if (!strncmp(p, "rudolf: refused: ", 17)) return 4;   /* (1.6.4 Part 9, item 6: the walls' own word, above everything) */
	if (!strncmp(p, "wine: ", 6)) {
		static const char *const BAD[] = { "cannot", "could not", "failed", "Unhandled", "unimplemented", "Bad ", "error", "not find", "no " };
		for (unsigned q = 0; q < sizeof BAD / sizeof *BAD; q++) if (strstr(p, BAD[q])) return 3;
	}
	if (strstr(p, ":err:") || !strncmp(p, "err:", 4)) return 2;
	if (strstr(p, ":d3d:")) return 1;
	return 0;
}
static void launch_report(const char *id, const desk *k, int status, double secs, const char *log)
{
	if (!status || secs > LR_QUICK) return;
	char *t = slurp(log, NULL); char lines[4][300]; int nl = 0; const char *wdir = NULL; char dir[400] = "";
	if (t) {
		/* the lines that say something: no "fixme:" (Wine's), and nothing of Wine's driver-service setup, which is the
		   same on every launch and says nothing about this program */
		static const char *const NOISE[] = { "winebth", "wineusb", "scmdatabase_autostart_services" };
		char *keep[3]; int nk = 0; char *first_err = NULL; int first_rank = 0; int noise_seen = 0;
		for (char *p = t; *p;) {
			char *fe = strchr(p, '\n'); if (fe) *fe = 0;
			size_t n = strlen(p); while (n && (p[n - 1] == '\r' || p[n - 1] == ' ' || p[n - 1] == '\t')) p[--n] = 0;
			int noise = 0; for (unsigned q = 0; q < sizeof NOISE / sizeof *NOISE; q++) if (strstr(p, NOISE[q])) noise = 1;
			if (noise) noise_seen = 1;
			if (*p && strncmp(p, "fixme:", 6) && !strstr(p, ":fixme:") && !noise) {
				int rank = lr_cause(p);   /* (the cause, ahead of the noise) */
				if (rank > first_rank) { first_err = p; first_rank = rank; }
				keep[nk % 3] = p; nk++;
			}
			if (!fe) break;
			p = fe + 1;
		}
		/* the clearest word of the cause first (lr_cause's rank), then the last lines: three at most */
		int have = nk < 3 ? nk : 3;
		if (first_err) snprintf(lines[nl++], sizeof lines[0], "%s", first_err);
		for (int i = 0; i < have && nl < 3; i++) {
			char *s2 = keep[(nk - have + i) % 3];
			if (first_err && s2 == first_err) continue;
			snprintf(lines[nl++], sizeof lines[0], "%s", s2);
		}
		/* (a log of nothing but that setup: said as much; an empty log stays empty, for the page's own words) */
		if (!nl && noise_seen) snprintf(lines[nl++], sizeof lines[0], "%s",
			"(-- nothing in the log but Wine's driver and Bluetooth setup, which fails on every launch and harms nothing --)");
	}
	int wine = strstr(k->exec, "wine") || strstr(k->exec, ".exe") || strstr(k->path, "/.wine/");
	for (int i = 0; i < nl && !wine; i++) if (strstr(lines[i], "/.wine/") || strstr(lines[i], "wine:")) wine = 1;
	if (!strncmp(k->path, "/home/rudolf/.wine/", 19)) wdir = k->path;
	for (int i = nl - 1; i >= 0 && !wdir; i--) { char *w = strstr(lines[i], "/home/rudolf/.wine/"); if (w) wdir = w; }
	if (wdir) { snprintf(dir, sizeof dir, "%s", wdir); dir[strcspn(dir, "\"':\n")] = 0; size_t l = strlen(dir); while (l && (dir[l - 1] == ' ' || dir[l - 1] == '/')) dir[--l] = 0; if (strstr(dir, "..")) dir[0] = 0; }
	mkdirs("/run/rudolf/portal", 0755); if (!mkdir(LR_DIR, 01733)) chmod(LR_DIR, 01733);   /* (as rudolfd makes it: anyone may add, only the owner changes) */
	char base[80], p[300], tp[320];
	snprintf(base, sizeof base, "lxfail-%ld-%d", (long)time(NULL), (int)getpid());
	snprintf(p, sizeof p, "%s/%s.json", LR_DIR, base); snprintf(tp, sizeof tp, "%s.tmp", p);
	/* the box first: what it ended with and where its log is, said now */
	if (lr_send(p, tp, id, k, status, secs, wine, dir, log, nl, lines)) { free(t); return; }
	/* then what it runs with (a Windows program): read, kept beside the log, and said in a second request of its own,
	   which the page fills into the box it already shows -- always, even when the check said nothing (lr_read_diag says
	   that in words rather than leaving the box without a word about it) */
	if (wine) {
		char diaglog[420] = ""; size_t l = strlen(log);
		if (l > 4 && !strcmp(log + l - 4, ".log")) snprintf(diaglog, sizeof diaglog, "%.*s.diag.txt", (int)(l - 4), log);
		else snprintf(diaglog, sizeof diaglog, "%s.diag.txt", log);
		int kept = lr_read_diag(strstr(diaglog, "..") ? NULL : diaglog);   /* (a path with .. keeps nothing, but is still read) */
		char base2[92], p2[312], tp2[332];
		snprintf(base2, sizeof base2, "%s-diag", base);
		snprintf(p2, sizeof p2, "%s/%s.json", LR_DIR, base2); snprintf(tp2, sizeof tp2, "%s.tmp", p2);
		lr_send_diag(p2, tp2, id, kept ? diaglog : "", base);
	}
	free(t);
}
/* 1.6.3 (the owner's ThinkPad, 2026-12-04 21:11 CST: "Starport GE did not start", exit status 3, and a moment later its window was
   there, minimized, and the game played): a Windows game's launcher may hand the game to Wine and end with a status of its own.
   The programs a launch started carry its mark (RUDOLF_LAUNCH); one still running a few seconds after the launcher ended (Wine's
   server apart, which stays a moment after any program) is the program going on: no "did not start" */
static int launch_alive(const char *mark)
{
	pid_t k = keeper_pid(); if (!k) return 0;
	char p[64]; struct stat st; snprintf(p, sizeof p, "/proc/%d/ns/pid", (int)k); if (stat(p, &st)) return 0;
	DIR *d = opendir("/proc"); if (!d) return 0; struct dirent *e; int n = 0;
	while (!n && (e = readdir(d))) { if (!isdigit((unsigned char)e->d_name[0])) continue; pid_t pid = atoi(e->d_name);
		if (pid <= 1 || pid == getpid() || pid == k || !env_marked(pid, "RUDOLF_LAUNCH", mark, st.st_ino)) continue;
		char c[64] = ""; snprintf(p, sizeof p, "/proc/%d/comm", (int)pid); int f = open(p, O_RDONLY | O_CLOEXEC);
		if (f >= 0) { ssize_t r = read(f, c, sizeof c - 1); close(f); c[r > 0 ? r : 0] = 0; c[strcspn(c, "\n")] = 0; }
		char sp[64], sb[512] = ""; snprintf(sp, sizeof sp, "/proc/%d/stat", (int)pid); f = open(sp, O_RDONLY | O_CLOEXEC);
		if (f >= 0) { ssize_t r = read(f, sb, sizeof sb - 1); close(f); sb[r > 0 ? r : 0] = 0; }
		char *rp = strrchr(sb, ')'); if (rp && (rp[2] == 'Z' || rp[2] == 'X')) continue;   /* (gone, not yet reaped) */
		if (!strcmp(c, "wineserver") || !strcmp(c, "wineserver64")) continue;
		n = 1; }
	closedir(d); return n;
}
/* 1.6.3 (the owner's ThinkPad, 2026-12-05: "Wine Windows Program Loader" started from the Start menu with no file: Wine's
   own "start: /unix option with arg missing argument for L\"/unix\"" (exit 1), and then a blank white window). Wine's
   loader (wine.desktop: Exec=wine start /unix %f, kept out of the menus and listed only for the file types it opens) does
   nothing but hand the file it is given to Wine; given none it starts Wine on nothing. A launcher whose command has a
   file's field code (%f %F %u %U) and runs Wine's loader, started with no file, is refused here, said plainly, and the
   desktop shows that in place of Wine's own error (rudolfd hands its words on). */
#define WINE_NOFILE "Choose a Windows program (.exe, .msi) to open with the Wine Program Loader"
/* the program a launcher's command runs, past env's own words and settings ("env NAME=value wine ...": wine) */
static const char *cmd_prog(char *const *argv)
{
	if (!argv[0]) return NULL;
	const char *b = strrchr(argv[0], '/'); b = b ? b + 1 : argv[0];
	if (strcmp(b, "env")) return b;
	int i = 1;
	for (; argv[i]; i++) {
		if (!strncmp(argv[i], "--", 2)) { if (!strcmp(argv[i], "--unset")) i++; continue; }   /* (its own options; --unset takes a name) */
		if (argv[i][0] == '-' && argv[i][1]) { if (!strcmp(argv[i], "-u")) i++; continue; }
		if (strchr(argv[i], '=')) continue;   /* (NAME=value) */
		break;
	}
	if (!argv[i]) return NULL;
	b = strrchr(argv[i], '/'); return b ? b + 1 : argv[i];
}
/* Wine's own loader (wine.desktop's "wine start /unix %f") */
static int wine_loader(const char *p)
{
	static const char *const W[] = { "wine", "wine64", "wine32", "wine-stable", "wine-development", NULL };
	for (int i = 0; p && W[i]; i++) if (!strcmp(p, W[i])) return 1;
	return 0;
}
/* 1.6.3 Part 23 follow-up (the owner's ThinkPad, 2026-12-05: /usr/share/wine/gecko held only wine-gecko-...-x86.msi, so 64-bit
   Windows programs' web pages stayed blank): Wine Gecko is fetched at Install Wine and at Debian's update; a download that failed
   or an update that interrupted it after the first file is tried again when a Windows program starts, so it mends itself without
   the person choosing Install Wine again. The program is not kept waiting: the fetch runs beside it, as Debian's root, and says
   what it did in /run/rudolf/debian/wine-gecko.log (rudolf-wineaddons.h names the file and the reason). */
static int gecko_there(void);
static int wine_addons(void);
/* a program Wine runs (its launcher names Wine, opens a .exe, or starts in a prefix) whose Gecko is not complete */
static int wine_start_needs_gecko(const char *exec, const char *path)
{
	if (!(strstr(exec, "wine") || strstr(exec, ".exe") || strstr(path, "/.wine/"))) return 0;
	if (!installed() || access(ROOT "/usr/bin/wine-stable", X_OK)) return 0;
	return !gecko_there();
}
static void wine_gecko_retry(void)
{
	pid_t p = fork(); if (p) return;
	setsid(); mkdirs(RUND, 0755);
	int f = open(RUND "/wine-gecko.log", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644);
	int n = open("/dev/null", O_RDWR | O_CLOEXEC);
	if (n >= 0) dup2(n, 0);
	if (f >= 0) { dup2(f, 1); dup2(f, 2); } else if (n >= 0) { dup2(n, 1); dup2(n, 2); }
	dprintf(1, "--- a Windows program started while Wine Gecko was incomplete: fetching what is missing\n");
	wine_addons();
	_exit(0);
}
/* the launcher an app id names (its file in p), or die */
static void find_launcher(const char *id, char *p, size_t pn, desk *kp)
{
	desk k; int found = 0;
	for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("._-+", *c)) die("bad app id");
	if (!strncmp(id, "u-", 2)) { char rel[700]; if (unhexid(id, rel, sizeof rel)) die("bad app id"); who(); snprintf(p, pn, "%s/%s.desktop", uapps_out(), rel); found = !read_desk(p, &k); }
	/* 1.6.3 (the owner's ThinkPad, 2026-12-05): a launcher of the account's own Desktop folder, shown there as its program and
	   opened through here (never by its Exec= line run from the page). Its id is "d-" and the file's name in hex, as the
	   person's own launchers' are "u-": only a .desktop directly in that folder, and one that runs as a program. */
	else if (!strncmp(id, "d-", 2)) { char rel[700], uid[sizeof rel * 2 + 4]; size_t rl;
		/* (1.6.4: unhexid takes "u-" ids only, so every "d-" one was refused as a bad app id and a Desktop launcher never
		   opened: read as the "u-" id of the same hex) */
		snprintf(uid, sizeof uid, "u-%s", id + 2);
		if (unhexid(uid, rel, sizeof rel)) die("bad app id");
		rl = strlen(rel);
		if (strchr(rel, '/') || rl < 10 || strcmp(rel + rl - 8, ".desktop")) die("bad app id");
		who(); snprintf(p, pn, "%s/Desktop/%s", out_home(), rel);
		found = !read_desk(p, &k) && !k.hidden && !k.term;
	}
	for (int di = 0; APPDIRS[di] && !found; di++) { snprintf(p, pn, ROOT "%s/%s.desktop", APPDIRS[di], id); found = !read_desk(p, &k); }
	if (!found) die("no such app");
	*kp = k;
}
/* Exec= split into words (argv, at most 63); %f %F %u %U become the file (if any), other field codes are dropped.
   *field: it had a file's field code. The number of words. */
static int split_exec(const desk *kk, const char *file, char **argv, int *field)
{
	int n = 0; desk k = *kk; char *s = k.exec; *field = 0;
	static char words[64][600];
	while (*s && n < 62) {
		while (*s == ' ') s++; if (!*s) break;
		char *o = words[n]; int q = 0, ol = 0;
		while (*s && (q || *s != ' ') && ol < 598) {
			if (*s == '"') { q = !q; s++; continue; }
			if (*s == '\\' && s[1]) { s++; o[ol++] = *s++; continue; }
			o[ol++] = *s++;
		}
		o[ol] = 0;
		/* (1.6.0: as it is, not copied: a link of the app's own scheme can be longer than a word here) */
		if (o[0] == '%' && o[1] && !o[2]) { if (strchr("fFuU", o[1])) { *field = 1; if (file && *file) argv[n++] = (char *)file; } continue; }
		argv[n++] = o;
	}
	argv[n] = NULL;
	return n;
}
static int winecage(const char *id, char *const *argv, const char *file);
/* 1.6.5: what a program says goes to a file in memory (RUND), with no end to it: one that says a line for every picture it draws (Claude
   on Mesa's newer NVIDIA driver, the owner's Asus: "glXGetSyncValuesOML failed") would fill it, some 30 MB an hour. Past LOG_MAX
   its last LOG_KEEP bytes are kept, as long as the program or what it started runs. The file is open for appending, so the
   program goes on writing at its new end. */
#ifndef LOG_MAX
#define LOG_MAX (4 << 20)
#endif
#ifndef LOG_EVERY
#define LOG_EVERY 10
#endif
#define LOG_KEEP (64 << 10)
static void log_trim(int fd)
{
	struct stat st; if (fstat(fd, &st) || st.st_size <= LOG_MAX) return;
	static char b[LOG_KEEP]; ssize_t n = pread(fd, b, sizeof b, st.st_size - (off_t)sizeof b); if (n <= 0 || ftruncate(fd, 0)) return;
	char *t = memchr(b, '\n', (size_t)n); t = t ? t + 1 : b;
	static const char said[] = "(Rudolf OS: what came before was left out, the log had grown too long)\n";
	if (write(fd, said, sizeof said - 1) < 0 || write(fd, t, (size_t)(b + n - t)) < 0) {}
}
static void log_watch(int fd, pid_t c, const char *mark)
{
	if (fd < 0) return;
	pid_t w = fork(); if (w) return;
	for (;;) { struct timespec z = { LOG_EVERY, 0 }; nanosleep(&z, NULL); log_trim(fd); if (kill(c, 0) && !launch_alive(mark)) _exit(0); }
}
static int cmd_launch(const char *id, const char *file)
{
	char p[900]; desk k; find_launcher(id, p, sizeof p, &k);
	char *argv[64]; int field = 0, n = split_exec(&k, file, argv, &field);
	if (!n) die("the app has no command");
	/* (1.6.3) a launcher that hands its file to Wine's loader, started with none: refused, and said (never started on nothing) */
	if (field && !(file && *file) && wine_loader(cmd_prog(argv))) {
		fprintf(stderr, "%s\n", WINE_NOFILE);
		return 2;
	}
	titlebar_ask(id);
	mkdirs(RUND, 0755);
	char log[300]; snprintf(log, sizeof log, RUND "/%s.log", id);
	int lf = open(log, O_RDWR | O_APPEND | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	pid_t d = fork(); if (d) { printf("started\n"); return 0; }
	setsid();
	/* 1.4.9: in the launcher's own folder (Path=), as Windows programs' launchers and updaters expect */
	struct timespec t0, t1; clock_gettime(CLOCK_MONOTONIC, &t0);
	char mark[48]; snprintf(mark, sizeof mark, "%d-%ld", (int)getpid(), (long)time(NULL));
	cage_ns = wc_windows(p, argv);   /* (1.6.4 Part 9, item 6: a Windows program: its own walls, winecage) */
	pid_t c = enter(0, k.path[0] == '/' && !strstr(k.path, "..") ? k.path : "/home/rudolf");
	if (!c) {
		setenv("RUDOLF_LAUNCH", mark, 1);   /* (1.6.3: this launch's mark, inherited by what it starts: launch_alive) */
		int nul = open("/dev/null", O_RDWR); dup2(nul, 0); if (lf >= 0) { dup2(lf, 1); dup2(lf, 2); }
		if (cage_ns && winecage(id, argv, file)) _exit(3);
		execvp(argv[0], argv); fprintf(stderr, "%s: %s\n", argv[0], strerror(errno)); _exit(127);
	}
	log_watch(lf, c, mark);
	/* 1.6.3 Part 23 follow-up: Debian is up (enter started it), so a Wine Gecko file that is still missing is fetched
	   beside the program, not before it */
	if (wine_start_needs_gecko(k.exec, k.path)) wine_gecko_retry();
	int st; waitpid(c, &st, 0); clock_gettime(CLOCK_MONOTONIC, &t1);
	if (lf >= 0) close(lf);
	/* (ended with an error quickly: what it started still running within 4 s is the program itself, not a failure) */
	if (st && (t1.tv_sec - t0.tv_sec) <= LR_QUICK) for (int i = 0; i < 8; i++) { if (launch_alive(mark)) _exit(0); struct timespec z = { 0, 500000000 }; nanosleep(&z, NULL); }
	launch_report(id, &k, WIFEXITED(st) ? WEXITSTATUS(st) : 128 + WTERMSIG(st), (t1.tv_sec - t0.tv_sec) + (t1.tv_nsec - t0.tv_nsec) / 1e9, log);   /* (1.6.2 Part 40) */
	_exit(0);
}

/* 1.6.4 (the owner's ThinkPad, 2026-12-19): whether a launcher's program is there. Six launchers on the account's Desktop
   started a test copy of Chromium that was long gone; the desktop showed them as working programs. "check ID" says, for the
   launcher ID names (find_launcher's ids: a Desktop file's "d-" one included), whether the program its Exec= line starts is
   in Debian: "there", "missing", or "unknown" (Debian not set up, or a program on a drive, in /tmp or /run, which can
   come and go). Read from outside, never by starting Debian: Debian's /home/rudolf is the account's folder (out_home()), the
   rest is Debian's own tree; a bare name is looked for in Debian's own program folders. A link counts as there (lstat: an
   absolute link inside Debian points into Debian's tree, not this one). Nothing is run and nothing is written. */
static const char *prog_word(char *const *argv)
{
	if (!argv[0]) return NULL;
	const char *b = strrchr(argv[0], '/'); b = b ? b + 1 : argv[0];
	if (strcmp(b, "env")) return argv[0];
	int i = 1;
	for (; argv[i]; i++) {
		if (!strncmp(argv[i], "--", 2)) { if (!strcmp(argv[i], "--unset")) i++; continue; }
		if (argv[i][0] == '-' && argv[i][1]) { if (!strcmp(argv[i], "-u")) i++; continue; }
		if (strchr(argv[i], '=')) continue;
		break;
	}
	return argv[i];
}
static int prog_there(const char *w)
{
	char p[1300]; struct stat st;
	if (!w || !*w || strstr(w, "..")) return -1;
	if (w[0] == '/') {
		static const char *const AWAY[] = { "/media/", "/mnt/", "/run/", "/tmp/", "/proc/", "/dev/", "/sys/", NULL };
		for (int i = 0; AWAY[i]; i++) if (!strncmp(w, AWAY[i], strlen(AWAY[i]))) return -1;
		if (!strncmp(w, "/home/rudolf/", 13)) snprintf(p, sizeof p, "%s/%s", out_home(), w + 13);
		else snprintf(p, sizeof p, ROOT "%s", w);
		return !lstat(p, &st);
	}
	if (strchr(w, '/')) return -1;
	static const char *const D[] = { "/usr/local/bin", "/usr/bin", "/bin", "/usr/local/games", "/usr/games", "/usr/local/sbin", "/usr/sbin", "/sbin", NULL };
	for (int i = 0; D[i]; i++) { snprintf(p, sizeof p, ROOT "%s/%s", D[i], w); if (!lstat(p, &st)) return 1; }
	return 0;
}
static int cmd_check(const char *id)
{
	if (!installed()) { printf("unknown\n"); return 0; }
	char p[900]; desk k; find_launcher(id, p, sizeof p, &k);
	char *argv[64]; int field = 0, n = split_exec(&k, NULL, argv, &field);
	int t = n ? prog_there(prog_word(argv)) : 0;
	printf("%s\n", t < 0 ? "unknown" : t ? "there" : "missing");
	return 0;
}

/* ------------------------------------------------------------------ 1.6.4 Part 9, item 6: Wine kept to its own folder
   A Windows program started from the desktop (wc_windows) reaches its Wine folder, the folders the account picked for it and
   what Wine needs; nothing else of the account's (rudolf-winecage.h says what and why). Run in the program's own process,
   inside Debian, as the account's user, after cage_bus and just before Wine: Landlock needs no privilege, and neither the
   program nor anything it starts can undo it. A refusal is said in its log in one line ("rudolf: refused: ..."), which the
   desktop's box for a program that ended at once shows first (lr_cause). */
#define WC_HOME "/home/rudolf"
static int winecage(const char *id, char *const *argv, const char *file)
{
	char prefix[WC_PATH]; wc_prefix(argv, WC_HOME, prefix, sizeof prefix);
	const char *why = wc_prefix_ok(WC_HOME, prefix);
	if (why) { fprintf(stderr, "rudolf: refused: %s (%s): this Windows program was not started\n", why, prefix); return -1; }
	static struct wc_ent e[WC_MAX]; int off = 0;
	int n = wc_conf_read(WC_HOME "/" WC_CONF_REL, e, WC_MAX, &off);
	if (n < 0) { fprintf(stderr, "rudolf: refused: the list of the folders Windows programs may use (~/" WC_CONF_REL ") could not be read (%s)\n", strerror(errno)); return -1; }
	if (off) { fprintf(stderr, "rudolf: this Windows program is not kept to its Wine folder (switched off in Settings > Apps > Linux)\n"); return 0; }
	/* the file it was opened with: its folder, to read, kept in the list (where it is seen and can be removed); a file whose
	   folder cannot be given (the account's folder itself) alone. Nothing when the walls already hold it. */
	if (file && *file == '/') {
		char dir[WC_PATH]; snprintf(dir, sizeof dir, "%s", file); char *sl = strrchr(dir, '/'); if (sl && sl != dir) *sl = 0;
		const char *pick = !wc_pick_ok(WC_HOME, dir, 'r') ? dir : !wc_pick_ok(WC_HOME, file, 'r') ? file : NULL;
		int held = !pick || wc_under(pick, prefix);
		for (int i = 0; i < n && !held; i++) if (!strcmp(e[i].prefix, prefix) && wc_under(pick, e[i].path)) held = 1;
		if (!held && n < WC_MAX) {
			e[n].mode = 'r'; snprintf(e[n].prefix, sizeof e[n].prefix, "%s", prefix); snprintf(e[n].id, sizeof e[n].id, "%s", id);
			snprintf(e[n].path, sizeof e[n].path, "%s", pick); n++;
			if (wc_conf_write(WC_HOME "/" WC_CONF_REL, e, n, 0)) fprintf(stderr, "rudolf: %s is given to read for now, but could not be kept in the list (%s)\n", pick, strerror(errno));
		}
	}
	wc_make_dirs(WC_HOME, prefix);
	static struct wc_walls w; wc_walls(&w, WC_HOME, prefix, e, n, 1000);
	/* Wine's server opens files for every program of its folder: one already running must have these walls */
	char cage[40] = ""; pid_t sp = 0;
	if (wc_server("/proc", getuid(), WC_HOME, prefix, cage, sizeof cage, &sp) && strcmp(cage, w.cage)) {
		fprintf(stderr, "rudolf: refused: %s (Wine's server, process %d): close it, then start this one again\n",
			*cage ? "another Windows program of this Wine folder is open with other folders (the list changed since it started)"
			: "Wine is already running for this Wine folder outside the walls (started from the Terminal or another Linux app)", (int)sp);
		return -1;
	}
	char said[1024]; wc_pin(&w, w.pin, said, sizeof said);
	if (*said) fprintf(stderr, "rudolf: not given (a link, or moved since it was picked): %s\n", said);
	setenv("WINEPREFIX", prefix, 1); setenv(WC_ENV, w.cage, 1);
	unsetenv("DBUS_SESSION_BUS_ADDRESS");   /* (covered: cage_bus) */
	int ll = cf_landlock(w.r, w.n, "", 0, 0, NULL);
	if (ll == 1) { fprintf(stderr, "rudolf: refused: this kernel has no Landlock, so the Windows program cannot be kept to its Wine folder\n"); return -1; }
	if (ll) { fprintf(stderr, "rudolf: refused: the Windows program could not be kept to its Wine folder (%s)\n", strerror(errno)); return -1; }
	int wd = wc_desktop(prefix, strrchr(WC_HOME, '/') + 1, e, n);   /* (1.6.5: a Desktop of Wine's own, where a setup may put its shortcut) */
	if (wd > 0) fprintf(stderr, "rudolf: the Desktop of Windows programs is a folder of Wine's C: drive now (users/rudolf/Desktop in it); what was saved on yours is still there\n");
	else if (wd < 0) fprintf(stderr, "rudolf: Wine's own Desktop folder could not be made (%s): an installer's shortcut on the desktop may be refused\n", strerror(errno));
	int picked = 0; for (int i = 0; i < n; i++) picked += !strcmp(e[i].prefix, prefix);
	fprintf(stderr, "rudolf: this Windows program may use its Wine folder (%s)%s%d more folder%s; the rest of your files are refused: "
		"Settings > Apps > Linux gives it another\n", prefix, picked ? " and " : " and ", picked, picked == 1 ? "" : "s");
	return 0;
}
/* winefolders: the list (JSON) */
static int cmd_winefolders(void)
{
	pid_t c = enter(0, NULL);
	if (!c) {
		static struct wc_ent e[WC_MAX]; int off = 0, n = wc_conf_read(WC_HOME "/" WC_CONF_REL, e, WC_MAX, &off);
		if (n < 0) { fprintf(stderr, "the list could not be read (%s)\n", strerror(errno)); _exit(1); }
		printf("{\"ok\":true,\"on\":%s,\"landlock\":%d,\"folders\":[", off ? "false" : "true", cf_landlock_abi());
		for (int i = 0; i < n; i++) {
			printf("%s{\"id\":", i ? "," : ""); jstr(stdout, e[i].id); printf(",\"prefix\":"); jstr(stdout, e[i].prefix);
			printf(",\"mode\":\"%c\",\"path\":", e[i].mode); jstr(stdout, e[i].path); printf("}");
		}
		printf("]}\n"); fflush(stdout); _exit(0);
	}
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
/* winefolder add APP-ID r|w PATH, remove APP-ID PATH, on, off: the list changed, as the account (inside Debian, as its user).
   A folder given is checked (wc_pick_ok) as Linux sees it with every link followed, and kept by that name. */
static int cmd_winefolder(int argc, char **argv)
{
	const char *op = argc > 0 ? argv[0] : "";
	char prefix[WC_PATH] = "", lp[900];
	if (!strcmp(op, "add") || !strcmp(op, "remove")) {
		if (argc != (!strcmp(op, "add") ? 4 : 3)) die("winefolder add APP-ID r|w PATH | remove APP-ID PATH");
		desk k; find_launcher(argv[1], lp, sizeof lp, &k);
		char *av[64]; int field = 0; split_exec(&k, NULL, av, &field);
		if (!wc_windows(lp, av)) die("not a Windows program");
		wc_prefix(av, WC_HOME, prefix, sizeof prefix);
	} else if (strcmp(op, "on") && strcmp(op, "off")) die("winefolder add|remove|on|off");
	pid_t c = enter(0, NULL);
	if (!c) {
		static struct wc_ent e[WC_MAX]; int off = 0, n = wc_conf_read(WC_HOME "/" WC_CONF_REL, e, WC_MAX, &off);
		if (n < 0) { fprintf(stderr, "the list could not be read (%s)\n", strerror(errno)); _exit(1); }
		if (!strcmp(op, "on") || !strcmp(op, "off")) off = !strcmp(op, "off");
		else if (!strcmp(op, "add")) {
			int mode = argv[2][0] && !argv[2][1] ? argv[2][0] : 0;
			char real[PATH_MAX]; const char *why = NULL;
			if (!realpath(argv[3], real)) { fprintf(stderr, "%s: %s\n", argv[3], strerror(errno)); _exit(1); }
			if ((why = wc_pick_ok(WC_HOME, real, mode))) { fprintf(stderr, "%s\n", why); _exit(1); }
			if (wc_under(real, prefix)) { fprintf(stderr, "it is inside the program's own Wine folder already\n"); _exit(1); }
			int i = 0; for (; i < n; i++) if (!strcmp(e[i].id, argv[1]) && !strcmp(e[i].path, real)) break;
			if (i == n) { if (n >= WC_MAX) { fprintf(stderr, "the list is full\n"); _exit(1); } n++; }
			e[i].mode = (char)mode; snprintf(e[i].prefix, sizeof e[i].prefix, "%s", prefix); snprintf(e[i].id, sizeof e[i].id, "%s", argv[1]);
			memcpy(e[i].path, real, strlen(real) + 1);   /* (shorter than WC_PATH: wc_pick_ok refuses a longer one) */
		} else {
			int k2 = 0, gone = 0;
			for (int i = 0; i < n; i++) { if (!strcmp(e[i].id, argv[1]) && !strcmp(e[i].path, argv[2])) { gone++; continue; } e[k2++] = e[i]; }
			if (!gone) { fprintf(stderr, "that folder is not in the program's list\n"); _exit(1); }
			n = k2;
		}
		if (wc_conf_write(WC_HOME "/" WC_CONF_REL, e, n, off)) { fprintf(stderr, "the list could not be written (%s)\n", strerror(errno)); _exit(1); }
		printf("ok\n"); _exit(0);
	}
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}

/* ------------------------------------------------------------------ the account's folders (1.5.6) */
/* rudolfd binds the signed-in account's Documents, Pictures, Music, Videos (and Downloads) over /home/rudolf's at
   sign-in. Debian's mount namespace is its own (private, from when it started), so it does not see that: rebind puts
   the same folders there, through the new mount API (a copy of the folder made outside, attached inside), after
   taking off whatever was put there before. Run by rudolfd after its binds change, and when Debian starts. */
#ifndef SYS_open_tree
#define SYS_open_tree 428
#endif
#ifndef SYS_move_mount
#define SYS_move_mount 429
#endif
#define RB_OPEN_TREE_CLONE 1
#define RB_MOVE_MOUNT_F_EMPTY_PATH 0x4
static const char *const RB_NAMES[] = {"Documents", "Pictures", "Music", "Videos", "Desktop", "Downloads", NULL};   /* (Desktop: 1.6.3 Part 22) */
/* mounts stacked at path (as the keeper sees it) */
static int rb_count(const char *mi, const char *path)
{
	int n = 0; size_t pl = strlen(path);
	for (const char *l = mi; l && *l; ) {
		const char *t = l; for (int i = 0; i < 4 && t; i++) { t = strchr(t, ' '); if (t) t++; }
		if (t && !strncmp(t, path, pl) && t[pl] == ' ') n++;
		l = strchr(l, '\n'); if (l) l++;
	}
	return n;
}
/* ------------------------------------------------------------------ 1.6.4: the account's session bus, for Debian's programs
   (see the top: libdbus inside Debian signs in as 1000, the account's bus wants the account's number) */
#define BUS_SOCK RUND "/bus.sock"
#define BUS_PID RUND "/bus.pid"
#define BUS_MAP RUND "/bus"
static int bus_writeall(int fd, const char *b, size_t n) { while (n) { ssize_t w = write(fd, b, n); if (w < 0 && errno == EINTR) continue; if (w <= 0) return -1; b += w; n -= (size_t)w; } return 0; }
/* one direction after the sign-in: bytes and the files handed over with them (SCM_RIGHTS), as they come */
static void bus_pump(int from, int to)
{
	static char b[65536]; char cm[CMSG_SPACE(sizeof(int) * 64)];
	for (;;) {
		struct iovec v = {b, sizeof b}; struct msghdr m = {0}; m.msg_iov = &v; m.msg_iovlen = 1; m.msg_control = cm; m.msg_controllen = sizeof cm;
		ssize_t n = recvmsg(from, &m, MSG_CMSG_CLOEXEC); if (n < 0 && errno == EINTR) continue; if (n <= 0) break;
		int fds[64], nf = 0;
		for (struct cmsghdr *c = CMSG_FIRSTHDR(&m); c; c = CMSG_NXTHDR(&m, c))
			if (c->cmsg_level == SOL_SOCKET && c->cmsg_type == SCM_RIGHTS) { int k = (int)((c->cmsg_len - CMSG_LEN(0)) / sizeof(int)); for (int i = 0; i < k && nf < 64; i++) memcpy(&fds[nf++], CMSG_DATA(c) + i * sizeof(int), sizeof(int)); }
		size_t off = 0;
		if (nf) {   /* (the files go with the first of these bytes, as they came) */
			char oc[CMSG_SPACE(sizeof(int) * 64)]; memset(oc, 0, sizeof oc);
			struct iovec ov = {b, (size_t)n}; struct msghdr o = {0}; o.msg_iov = &ov; o.msg_iovlen = 1; o.msg_control = oc; o.msg_controllen = CMSG_SPACE(sizeof(int) * nf);
			struct cmsghdr *c = CMSG_FIRSTHDR(&o); c->cmsg_level = SOL_SOCKET; c->cmsg_type = SCM_RIGHTS; c->cmsg_len = CMSG_LEN(sizeof(int) * nf); memcpy(CMSG_DATA(c), fds, sizeof(int) * nf);
			ssize_t w; do w = sendmsg(to, &o, MSG_NOSIGNAL); while (w < 0 && errno == EINTR);
			for (int i = 0; i < nf; i++) close(fds[i]);
			if (w <= 0) break; off = (size_t)w;
		}
		if (off < (size_t)n && bus_writeall(to, b + off, (size_t)n - off)) break;
	}
	shutdown(to, SHUT_WR);
}
/* a D-Bus message's length from its first 16 bytes (0: not yet known; -1: not a message) */
static long bus_msglen(const unsigned char *h, size_t n)
{
	if (n < 16) return 0;
	int le = h[0] == 'l'; if (!le && h[0] != 'B') return -1;
	uint32_t body = le ? (uint32_t)h[4] | (uint32_t)h[5] << 8 | (uint32_t)h[6] << 16 | (uint32_t)h[7] << 24 : (uint32_t)h[7] | (uint32_t)h[6] << 8 | (uint32_t)h[5] << 16 | (uint32_t)h[4] << 24;
	uint32_t fl = le ? (uint32_t)h[12] | (uint32_t)h[13] << 8 | (uint32_t)h[14] << 16 | (uint32_t)h[15] << 24 : (uint32_t)h[15] | (uint32_t)h[14] << 8 | (uint32_t)h[13] << 16 | (uint32_t)h[12] << 24;
	if (body > (1u << 27) || fl > (1u << 26)) return -1;
	return (long)(((16 + fl + 7) & ~7u) + body);
}
/* the bus's answer to the program's Hello: the name the bus gave it (":1.42"), else "" */
static void bus_hello_name(const unsigned char *h, long len, char *name, size_t nn)
{
	name[0] = 0; if (len < 24 || h[1] != 2) return;   /* (a method return) */
	int le = h[0] == 'l';
	uint32_t fl = le ? (uint32_t)h[12] | (uint32_t)h[13] << 8 | (uint32_t)h[14] << 16 | (uint32_t)h[15] << 24 : (uint32_t)h[15] | (uint32_t)h[14] << 8 | (uint32_t)h[13] << 16 | (uint32_t)h[12] << 24;
	long b = (long)((16 + fl + 7) & ~7u); if (b + 4 > len) return;
	uint32_t sl = le ? (uint32_t)h[b] | (uint32_t)h[b + 1] << 8 | (uint32_t)h[b + 2] << 16 | (uint32_t)h[b + 3] << 24 : (uint32_t)h[b + 3] | (uint32_t)h[b + 2] << 8 | (uint32_t)h[b + 1] << 16 | (uint32_t)h[b] << 24;
	if (sl < 3 || sl >= nn || b + 4 + (long)sl > len || h[b + 4] != ':') return;
	for (uint32_t i = 0; i < sl; i++) { unsigned char c = h[b + 4 + i]; if (!(c == ':' || c == '.' || (c >= '0' && c <= '9'))) return; }
	memcpy(name, h + b + 4, sl); name[sl] = 0;
}
/* one program's connection: its sign-in, with the account's number in place of Debian's; then both ways as they come */
static void bus_serve(int c, const char *upstream, unsigned uid)
{
	struct ucred cr; socklen_t cl = sizeof cr; pid_t cpid = getsockopt(c, SOL_SOCKET, SO_PEERCRED, &cr, &cl) ? 0 : cr.pid;
	int u = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0); struct sockaddr_un a = {.sun_family = AF_UNIX};
	snprintf(a.sun_path, sizeof a.sun_path, "%s", upstream);
	if (u < 0 || connect(u, (struct sockaddr *)&a, sizeof a)) _exit(1);
	char mine[16], minehex[40]; snprintf(mine, sizeof mine, "%u", uid); minehex[0] = 0;
	for (const char *p = mine; *p; p++) snprintf(minehex + strlen(minehex), sizeof minehex - strlen(minehex), "%02x", (unsigned char)*p);
	/* the sign-in: lines from the program, each looked at; the bus's answers passed back as they are */
	char in[8192]; size_t il = 0; int begun = 0;
	while (!begun) {
		struct pollfd pf[2] = {{c, POLLIN, 0}, {u, POLLIN, 0}};
		if (poll(pf, 2, 30000) <= 0) _exit(0);
		if (pf[1].revents & (POLLIN | POLLHUP)) { char b[4096]; ssize_t n = read(u, b, sizeof b); if (n <= 0 || bus_writeall(c, b, (size_t)n)) _exit(0); }
		if (pf[0].revents & (POLLIN | POLLHUP)) {
			ssize_t n = read(c, in + il, sizeof in - 1 - il); if (n <= 0) _exit(0); il += (size_t)n;
			for (;;) {
				if (il && in[0] == 0) { if (bus_writeall(u, in, 1)) _exit(0); memmove(in, in + 1, --il); continue; }   /* (the first byte: nothing) */
				char *e = memmem(in, il, "\r\n", 2); if (!e) { if (il >= sizeof in - 1) _exit(0); break; }
				size_t ll = (size_t)(e - in) + 2; char line[8200]; memcpy(line, in, ll); line[ll] = 0;
				if (!strncmp(line, "AUTH EXTERNAL ", 14)) {
					/* a number other than the account's (Debian's 1000): the account's in its place; anything else as it is */
					char id[64] = ""; size_t hl = ll - 16; const char *hx = line + 14; int ok = hl > 0 && hl % 2 == 0 && hl / 2 < sizeof id;
					for (size_t i = 0; ok && i < hl / 2; i++) { unsigned x; if (sscanf(hx + 2 * i, "%2x", &x) != 1) ok = 0; else id[i] = (char)x; }
					int digits = ok && *id; for (const char *p = id; digits && *p; p++) if (*p < '0' || *p > '9') digits = 0;
					if (digits && strcmp(id, mine)) snprintf(line, sizeof line, "AUTH EXTERNAL %s\r\n", minehex);
				}
				if (!strcmp(line, "BEGIN\r\n")) begun = 1;
				if (bus_writeall(u, line, strlen(line))) _exit(0);
				memmove(in, in + ll, il - ll); il -= ll;
				if (begun) break;
			}
		}
	}
	if (il && bus_writeall(u, in, il)) _exit(0);   /* (what came after BEGIN: its first message) */
	/* the program's side to the bus in a process of its own; here the bus's side, its first message read for the name */
	pid_t w = fork(); if (w < 0) _exit(1);
	if (!w) { bus_pump(c, u); _exit(0); }
	/* (the note is written before the program has its name: it calls nothing else until then, so whatever it asks, the note
	   is there; the bytes are passed on right after) */
	unsigned char h[4096]; size_t hn = 0; long need = 0; char name[64] = "", mp[300] = "";
	while (hn < sizeof h) {
		ssize_t n = read(u, h + hn, sizeof h - hn); if (n <= 0) break; hn += (size_t)n;
		if (!need) need = bus_msglen(h, hn);
		if (need < 0 || (need > 0 && (size_t)need <= hn) || need > (long)sizeof h) break;
	}
	if (need > 0 && (size_t)need <= hn) bus_hello_name(h, need, name, sizeof name);
	if (*name && cpid > 0) { snprintf(mp, sizeof mp, BUS_MAP "/%s", name); char v[32]; snprintf(v, sizeof v, "%d\n", (int)cpid); write_str(mp, v); }
	if (hn && bus_writeall(c, (char *)h, hn)) { if (*mp) unlink(mp); _exit(0); }
	bus_pump(u, c);
	if (*mp) unlink(mp);
	int st; waitpid(w, &st, 0); _exit(0);
}
/* the go-between (as the account's user, until Debian stops): a socket at BUS_SOCK, given to Debian as /run/user/1000/bus */
static pid_t bus_pid(void)
{
	char *s = slurp(BUS_PID, NULL); pid_t p = s ? (pid_t)atoi(s) : 0; free(s); if (p <= 0) return 0;
	char x[64], b[32] = ""; snprintf(x, sizeof x, "/proc/%d/comm", (int)p); int f = open(x, O_RDONLY | O_CLOEXEC);
	if (f >= 0) { ssize_t n = read(f, b, sizeof b - 1); if (n > 0) b[n] = 0; close(f); }
	return !strncmp(b, "debian-bus", 10) ? p : 0;
}
static void bus_stop(void)
{
	pid_t p = bus_pid(); if (p) kill(p, SIGKILL);
	unlink(BUS_PID); unlink(BUS_SOCK);
	DIR *d = opendir(BUS_MAP); struct dirent *e; char f[400];
	while (d && (e = readdir(d))) if (e->d_name[0] != '.') { snprintf(f, sizeof f, BUS_MAP "/%s", e->d_name); unlink(f); }
	if (d) closedir(d);
}
/* started for the account (0), or not (-1: Debian is given the bus itself, as before) */
static int bus_start(const char *upstream, unsigned uid)
{
	bus_stop(); mkdirs(RUND, 0755);
	struct stat st; if (stat(upstream, &st) || !S_ISSOCK(st.st_mode)) return -1;
	int l = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0); struct sockaddr_un a = {.sun_family = AF_UNIX};
	snprintf(a.sun_path, sizeof a.sun_path, "%s", BUS_SOCK);
	if (l < 0 || bind(l, (struct sockaddr *)&a, sizeof a) || chown(BUS_SOCK, uid, uid) || chmod(BUS_SOCK, 0600) || listen(l, 64)) { if (l >= 0) close(l); unlink(BUS_SOCK); return -1; }
	mkdir(BUS_MAP, 0700); if (chown(BUS_MAP, uid, uid) || chmod(BUS_MAP, 0700)) { close(l); unlink(BUS_SOCK); return -1; }
	pid_t p = fork(); if (p < 0) { close(l); return -1; }
	if (!p) {
		setsid(); prctl(PR_SET_NAME, "debian-bus");
		int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); if (nul > 2) close(nul); }
		for (int i = 3; i < 1024; i++) if (i != l) close(i);
		if (setgroups(0, NULL) || setresgid(uid, uid, uid) || setresuid(uid, uid, uid) || !setresuid(0, 0, 0)) _exit(1);   /* (the account's user, for good) */
		prctl(PR_SET_PDEATHSIG, 0); signal(SIGCHLD, SIG_IGN); signal(SIGPIPE, SIG_IGN);
		for (;;) {
			int c = accept4(l, NULL, NULL, SOCK_CLOEXEC); if (c < 0) { if (errno == EINTR || errno == ECONNABORTED) continue; _exit(1); }
			pid_t s2 = fork(); if (!s2) { close(l); signal(SIGCHLD, SIG_DFL); bus_serve(c, upstream, uid); _exit(0); }
			close(c);
		}
	}
	close(l);
	char s[32]; snprintf(s, sizeof s, "%d\n", (int)p); write_str(BUS_PID, s);
	for (int i = 0; i < 20 && !bus_pid(); i++) usleep(20000);   /* (its name, once it has set it) */
	return 0;
}
/* 1.5.9 (15.3): Debian as the account's user: its folder is Debian's /home/rudolf, its session bus and the accounts'
   sound socket in Debian's /run/user/1000 (clones made here, as Rudolf OS's root, attached inside, as rebind does) */
static int acct_binds(pid_t k)
{
	char bus[340], snd[] = "/run/rudolf/pulse/native"; snprintf(bus, sizeof bus, "%s/bus", d_rt);
	/* (1.6.4) the go-between in the bus's place, so libdbus's programs get through too; without it, the bus itself, as before */
	if (!bus_start(bus, d_uid)) snprintf(bus, sizeof bus, "%s", BUS_SOCK);
	const char *src[3] = {d_home, bus, snd}, *dst[3] = {"/home/rudolf", "/run/user/1000/bus", "/run/user/1000/pulse/native"};
	int fds[3];
	for (int i = 0; i < 3; i++) { struct stat st; fds[i] = lstat(src[i], &st) ? -1 : syscall(SYS_open_tree, AT_FDCWD, src[i], RB_OPEN_TREE_CLONE | O_CLOEXEC); }
	if (fds[0] < 0) { for (int i = 1; i < 3; i++) if (fds[i] >= 0) close(fds[i]); return -1; }
	char p[64]; snprintf(p, sizeof p, "/proc/%d/ns/mnt", k); int ns = open(p, O_RDONLY | O_CLOEXEC);
	if (ns < 0) { for (int i = 0; i < 3; i++) if (fds[i] >= 0) close(fds[i]); return -1; }
	pid_t c = fork(); if (c < 0) die("fork");
	if (!c) {
		if (setns(ns, CLONE_NEWNS)) _exit(1);
		for (int i = 0; i < 3; i++) if (fds[i] >= 0 && syscall(SYS_move_mount, fds[i], "", AT_FDCWD, dst[i], RB_MOVE_MOUNT_F_EMPTY_PATH)) {
			fprintf(stderr, "rudolf-debian: %s: %s\n", dst[i], strerror(errno)); if (!i) _exit(1); }
		_exit(0);
	}
	close(ns); for (int i = 0; i < 3; i++) if (fds[i] >= 0) close(fds[i]);
	int st; waitpid(c, &st, 0);
	if (!WIFEXITED(st) || WEXITSTATUS(st)) return -1;
	/* its shell's settings when it has none (as setup does for the desktop's) */
	char *a2[] = {"/bin/sh", "-c", "for f in .bashrc .profile .bash_logout; do [ -e \"$HOME/$f\" ] || [ ! -e /etc/skel/$f ] || cp /etc/skel/$f \"$HOME/\"; done", NULL};
	run_in(0, NULL, a2);
	return 0;
}
static int cmd_rebind(void)
{
	pid_t k = keeper_pid(); if (!k) return 0;
	/* 1.5.9 (15.3): signed in or out as another user: Debian stops (its next command starts it for the new one) */
	who(); if (keeper_uid() != d_uid) { stop(); return 0; }
	if (acct_mode()) return 0;   /* (the account's whole folder is Debian's home: nothing to place) */
	char *acct = slurp("/run/rudolf/home-session", NULL); if (acct) { char *e = strpbrk(acct, "\r\n"); if (e) *e = 0; }
	for (const char *c = acct; c && *c; c++) if (!isalnum((unsigned char)*c) && *c != '-' && *c != '_') { free(acct); acct = NULL; break; }
	/* Downloads is the account's own only while the downloads store has its bind (rudolfd: dl_store_bound) */
	char *hm = slurp("/proc/self/mountinfo", NULL); int dlb = hm && strstr(hm, " /run/rudolf/dl "); free(hm);
	char p[64]; snprintf(p, sizeof p, "/proc/%d/mountinfo", k); char *mi = slurp(p, NULL); if (!mi) die("cannot read Debian's mounts");
	int fds[8], base[8], cnt[8]; char tgt[8][320];
	for (int i = 0; RB_NAMES[i]; i++) {
		char h[200]; snprintf(h, sizeof h, "/home/rudolf/%s", RB_NAMES[i]);
		char l[300]; ssize_t n = readlink(h, l, sizeof l - 1);
		if (n > 0 && l[0] == '/') { l[n] = 0; snprintf(tgt[i], sizeof tgt[i], "%s", l); base[i] = 1; }   /* the link's folder, placed at start */
		else { snprintf(tgt[i], sizeof tgt[i], "%s", h); base[i] = 0; }
		cnt[i] = rb_count(mi, tgt[i]);
		fds[i] = -1;
		if (acct && *acct && (strcmp(RB_NAMES[i], "Downloads") || dlb)) {
			char src[300]; snprintf(src, sizeof src, "/persist/accounts/%s/%s", acct, RB_NAMES[i]);
			struct stat st; if (!lstat(src, &st) && S_ISDIR(st.st_mode)) fds[i] = syscall(SYS_open_tree, AT_FDCWD, src, RB_OPEN_TREE_CLONE | O_CLOEXEC);
		}
	}
	free(mi); free(acct);
	snprintf(p, sizeof p, "/proc/%d/ns/mnt", k); int ns = open(p, O_RDONLY | O_CLOEXEC); if (ns < 0) die("cannot reach the sandbox");
	pid_t c = fork(); if (c < 0) die("fork");
	if (!c) {
		if (setns(ns, CLONE_NEWNS)) { fprintf(stderr, "rudolf-debian: rebind: cannot join (%s)\n", strerror(errno)); _exit(1); }
		int bad = 0;
		for (int i = 0; RB_NAMES[i]; i++) {
			for (int j = cnt[i]; j > base[i]; j--) if (umount2(tgt[i], MNT_DETACH)) break;
			if (fds[i] >= 0 && syscall(SYS_move_mount, fds[i], "", AT_FDCWD, tgt[i], RB_MOVE_MOUNT_F_EMPTY_PATH)) { fprintf(stderr, "rudolf-debian: rebind %s: %s\n", RB_NAMES[i], strerror(errno)); bad = 1; }
		}
		_exit(bad);
	}
	close(ns); for (int i = 0; RB_NAMES[i]; i++) if (fds[i] >= 0) close(fds[i]);
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}

/* ------------------------------------------------------------------ devices plugged in later (1.5.7) */
/* a camera or controller plugged in after Debian started is bound into its /dev (the same way rebind places the
   account's folders); one that is gone is taken off. Run by mdev for each such device (mdev.conf). */
static int cmd_devices(void)
{
	pid_t k = keeper_pid(); if (!k) return 0;
	char host[64][64], in[64][64]; int nh = 0, ni = 0;
	DIR *d = opendir("/dev"); struct dirent *e;
	while (d && (e = readdir(d)) && nh < 64) { struct stat st; char p[300]; snprintf(p, sizeof p, "/dev/%s", e->d_name);
		if (dev_wanted(e->d_name) && !stat(p, &st) && S_ISCHR(st.st_mode)) snprintf(host[nh++], 64, "%s", e->d_name); }
	if (d) closedir(d);
	char kd[64]; snprintf(kd, sizeof kd, "/proc/%d/root/dev", k);
	d = opendir(kd); while (d && (e = readdir(d)) && ni < 64) if (dev_wanted(e->d_name)) snprintf(in[ni++], 64, "%s", e->d_name);
	if (d) closedir(d);
	int fds[64], add[64], na = 0, del[64], nd = 0;
	for (int i = 0; i < nh; i++) { int have = 0; for (int j = 0; j < ni; j++) if (!strcmp(host[i], in[j])) have = 1;
		if (have) continue; char p[300]; snprintf(p, sizeof p, "/dev/%s", host[i]);
		int fd = syscall(SYS_open_tree, AT_FDCWD, p, RB_OPEN_TREE_CLONE | O_CLOEXEC); if (fd >= 0) { fds[na] = fd; add[na++] = i; } }
	for (int j = 0; j < ni; j++) { int there = 0; for (int i = 0; i < nh; i++) if (!strcmp(host[i], in[j])) there = 1; if (!there) del[nd++] = j; }
	if (!na && !nd) return 0;
	char p[64]; snprintf(p, sizeof p, "/proc/%d/ns/mnt", k); int ns = open(p, O_RDONLY | O_CLOEXEC); if (ns < 0) die("cannot reach the sandbox");
	pid_t c = fork(); if (c < 0) die("fork");
	if (!c) {
		if (setns(ns, CLONE_NEWNS)) _exit(1);
		int bad = 0;
		for (int j = 0; j < nd; j++) { char t[100]; snprintf(t, sizeof t, "/dev/%s", in[del[j]]); umount2(t, MNT_DETACH); unlink(t); }
		for (int a = 0; a < na; a++) { char t[100]; snprintf(t, sizeof t, "/dev/%s", host[add[a]]);
			int f = open(t, O_WRONLY | O_CREAT | O_CLOEXEC, 0600); if (f >= 0) close(f);
			if (syscall(SYS_move_mount, fds[a], "", AT_FDCWD, t, RB_MOVE_MOUNT_F_EMPTY_PATH)) { fprintf(stderr, "rudolf-debian: devices %s: %s\n", t, strerror(errno)); bad = 1; } }
		_exit(bad);
	}
	close(ns); for (int a = 0; a < na; a++) close(fds[a]);
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}

/* ------------------------------------------------------------------ programs that need no installing (1.5.7) */
/* .AppImage (one file with the program and what it needs; run extracted, as Debian has no FUSE) and .bin or .run
   (a program, or a self-extracting installer: a shell script). The file is the person's, in their folders. */
static int file_ok(const char *f)
{
	return f && !strncmp(f, "/home/rudolf/", 13) && !strstr(f, "/../") && !strstr(f, "/./") && strlen(f) < 900 && !strpbrk(f, "\n\r");
}
static int cmd_runfile(const char *kind, const char *file)
{
	int appimage = !strcmp(kind, "appimage"); if (!appimage && strcmp(kind, "bin")) die("runfile appimage|bin FILE");
	if (!file_ok(file)) die("Linux cannot reach this file: move it into your Downloads or Documents");
	char dir[900]; snprintf(dir, sizeof dir, "%s", file); char *sl = strrchr(dir, '/'); if (sl) *sl = 0;
	mkdirs(RUND, 0755);
	int lf = open(RUND "/runfile.log", O_RDWR | O_APPEND | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	pid_t d = fork(); if (d) { printf("started\n"); return 0; }
	setsid();
	char mark[48]; snprintf(mark, sizeof mark, "%d-%ld", (int)getpid(), (long)time(NULL));
	pid_t c = enter(0, dir);
	if (!c) {
		setenv("RUDOLF_LAUNCH", mark, 1);
		int nul = open("/dev/null", O_RDWR); dup2(nul, 0); if (lf >= 0) { dup2(lf, 1); dup2(lf, 2); }
		struct stat st; if (stat(file, &st) || !S_ISREG(st.st_mode)) { fprintf(stderr, "%s: not found\n", file); _exit(127); }
		if (!(st.st_mode & S_IXUSR) && chmod(file, st.st_mode | S_IXUSR)) fprintf(stderr, "%s: could not be made runnable (%s)\n", file, strerror(errno));
		if (appimage) { setenv("APPIMAGE_EXTRACT_AND_RUN", "1", 1); setenv("NO_CLEANUP", "1", 1); }
		/* a .bin that is neither a program (ELF) nor a script (#!) is a shell script without its first line */
		char h[4] = {0}; int f = open(file, O_RDONLY | O_CLOEXEC); if (f >= 0) { if (read(f, h, 4) < 0) h[0] = 0; close(f); }
		if (!appimage && memcmp(h, "\177ELF", 4) && memcmp(h, "#!", 2)) execlp("sh", "sh", file, (char *)NULL);
		else execl(file, file, (char *)NULL);
		fprintf(stderr, "%s: %s\n", file, strerror(errno)); _exit(127);
	}
	log_watch(lf, c, mark);
	int st; waitpid(c, &st, 0); _exit(0);
}
static void exec_quote(const char *file, char *q, size_t n)
{
	size_t o = 0; q[o++] = '"'; for (const char *c = file; *c && o < n - 3; c++) { if (*c == '"' || *c == '\\' || *c == '`' || *c == '$') q[o++] = '\\'; q[o++] = *c; } q[o++] = '"'; q[o] = 0;
}
/* 1.6.3 (the owner's laptop, 2026-11-29: "Freebuff did not start" -- its AppImage had gone from Downloads, and the Start menu's
   launcher named it there): a kept program is the person's own copy, kept with their apps, not a file the Start menu reaches
   in Downloads -- which is cleaned, quarantined, moved into the account's folder and emptied from the Trash. Keeping it puts it
   in ~/.local/share/rudolf-apps/<a number of its path>/ (a hard link when it is on the same drive, so it costs no room; a
   copy otherwise), made runnable, and the launcher names that copy. The file in Downloads may then be removed. */
#define KEPTAPPS "/home/rudolf/.local/share/rudolf-apps"   /* (inside Debian) */
static int keep_copy(const char *from, const char *to)
{
	if (!link(from, to)) return 0;
	if (errno == EEXIST) { if (unlink(to)) return -1; if (!link(from, to)) return 0; }
	if (errno != EXDEV && errno != EPERM && errno != EMLINK) return -1;
	char tmp[1000]; snprintf(tmp, sizeof tmp, "%s.part", to);
	int in = open(from, O_RDONLY | O_CLOEXEC), out = in < 0 ? -1 : open(tmp, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0755);
	if (in < 0 || out < 0) { if (in >= 0) close(in); return -1; }
	static char buf[1 << 20]; ssize_t n; int e = 0;
	while ((n = read(in, buf, sizeof buf)) > 0) if (write(out, buf, n) != n) { e = 1; break; }
	if (n < 0) e = 1;
	if (fsync(out)) e = 1;
	close(in); if (close(out)) e = 1;
	if (e || rename(tmp, to)) { unlink(tmp); return -1; }
	return 0;
}
static int cmd_keepfile(const char *file, const char *name)
{
	if (!file_ok(file)) die("Linux cannot reach this file: move it into your Downloads or Documents");
	char nm[120]; size_t o = 0; for (const char *c = name ? name : ""; *c && o < sizeof nm - 1; c++) if ((unsigned char)*c >= 32 && *c != '\\') nm[o++] = *c; nm[o] = 0;
	if (!*nm) die("no name");
	const char *bn = strrchr(file, '/') + 1; size_t bl = strlen(bn); int appimage = bl > 9 && !strcasecmp(bn + bl - 9, ".AppImage");
	unsigned h = 5381; for (const char *x = file; *x; x++) h = h * 33 + (unsigned char)*x;
	pid_t c = enter(0, "/home/rudolf");
	if (!c) {
		struct stat st; if (stat(file, &st) || !S_ISREG(st.st_mode)) { fprintf(stderr, "rudolf-debian: %s is not there\n", file); _exit(1); }
		char kd[300], kf[1000]; snprintf(kd, sizeof kd, KEPTAPPS "/%08x", h); snprintf(kf, sizeof kf, "%s/%s", kd, bn);
		mkdirs(kd, 0755);
		if (keep_copy(file, kf)) { fprintf(stderr, "rudolf-debian: the program could not be kept with your apps (%s)\n", strerror(errno)); _exit(1); }
		if (chmod(kf, 0755)) {}
		/* Exec: the kept copy's path in double quotes, with " and \\ escaped (the launcher's own rules) */
		char q[2000]; exec_quote(kf, q, sizeof q);
		char body[3000]; snprintf(body, sizeof body, "[Desktop Entry]\nType=Application\nName=%s\nExec=%s%s\nTerminal=false\nCategories=Utility;\nComment=Kept by Rudolf OS from %s\n", nm, appimage ? "env APPIMAGE_EXTRACT_AND_RUN=1 NO_CLEANUP=1 " : "", q, file);
		mkdirs(UAPPS "/rudolf-kept", 0755);
		char lp[400]; snprintf(lp, sizeof lp, UAPPS "/rudolf-kept/%08x.desktop", h);
		if (write_str(lp, body)) { fprintf(stderr, "rudolf-debian: the launcher could not be written\n"); _exit(1); }
		printf("kept %s\n", kf); _exit(0);
	}
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}

/* ------------------------------------------------------------------ status, update, remove */
static long long du(const char *path)
{
	char cmd[300]; snprintf(cmd, sizeof cmd, "du -sk %s 2>/dev/null", path);
	FILE *p = popen(cmd, "r"); long long k = 0; if (p) { if (fscanf(p, "%lld", &k) != 1) k = 0; pclose(p); } return k * 1024;
}
/* 1.6.3 Part 23: Wine Gecko for this Wine is in Debian's /usr/share/wine/gecko: the version rudolf-wineaddons.h fetched for it
   (.rudolf-gecko, written only when both files were there, removed when this Wine wants one it does not know) and both its
   .msi files (the review of #929: any pair of files was taken as there, even an older Gecko after a Wine upgrade) */
static int gecko_there(void)
{
	char v[32] = "", p[160]; FILE *f = fopen(ROOT "/usr/share/wine/gecko/.rudolf-gecko", "r");
	if (!f) return 0;
	if (!fgets(v, sizeof v, f)) v[0] = 0;
	fclose(f); v[strcspn(v, "\n")] = 0;
	if (!v[0] || strspn(v, "0123456789.") != strlen(v)) return 0;
	snprintf(p, sizeof p, ROOT "/usr/share/wine/gecko/wine-gecko-%s-x86.msi", v); if (access(p, F_OK)) return 0;
	snprintf(p, sizeof p, ROOT "/usr/share/wine/gecko/wine-gecko-%s-x86_64.msi", v); return !access(p, F_OK);
}
/* ...fetched and checked as Debian's root (rudolf-wineaddons.h); 0 when both are there */
static int wine_addons(void)
{
	char *a[] = {"/bin/sh", "-c", WINE_ADDONS_SH, NULL};
	return run_in(1, NULL, a);
}
/* ------------------------------------------------------------------ 1.6.4 (docs/plan-1.6.4.md Part 9, item 4)
 * The Rudolf OS Library's packages of Debian packages (rpk's kind "debs": rudolf-wine, Debian's Wine with Rudolf OS's game fixes)
 * given to Debian's apt. rpk lists the installed ones it may hand over (rpk debs-list) and, for each one Debian does not have in
 * that version yet, checks the stored package's signature again and copies its .deb files into a folder of root's here
 * (rpk debs-export); that folder is given to the script inside Debian as an open folder (fd 3), never as a path: nothing here
 * writes into Debian's files as Rudolf OS's root (Debian's root could have put a link anywhere in them). Inside, as Debian's
 * root, the script checks each .deb again and makes it a local package source pinned above Debian's own for those packages
 * only (rudolf-debs.sh). One Debian no longer has an rpk for (removed, or revoked) gets its own packages back.
 * with_main: rpk's own run, after the package was installed from the App Store: the first time, with none of its packages in
 * Debian, its main ones (Wine) are installed. 0 when all is done, 1 when something is still to do (said). */
#ifndef RPK_BIN
#define RPK_BIN "/usr/bin/rpk"
#endif
#ifndef DEBS_OUT
#define DEBS_OUT "/persist/debian.debs"   /* (root's, beside /persist/debian.download; emptied after each handover) */
#endif
static pid_t (*debs_enter)(int root, const char *cwd) = enter;   /* (a host test runs the script in a namespace of its own) */
/* the script, as Debian's root: fd 3 the folder (dfd >= 0), its output kept in *out (when out) or shown */
static int debs_script(int dfd, char **out, const char *cmd, const char *name, const char *extra)
{
	int pp[2] = {-1, -1}; if (out && pipe(pp)) return 1;
	fflush(stdout);
	pid_t c = debs_enter(1, NULL);
	if (c < 0) return 1;
	if (!c) {
		if (dfd >= 0) { if (dfd != 3) { dup2(dfd, 3); close(dfd); } else fcntl(3, F_SETFD, 0); }
		if (out) { dup2(pp[1], 1); close(pp[0]); close(pp[1]); }
		char *a[] = {"/bin/sh", "-c", DEBS_SH, "sh", (char *)cmd, (char *)(name ? name : ""), (char *)(extra ? extra : ""), NULL};
		execv(a[0], a); _exit(127);
	}
	size_t n = 0, cap = 4096; char *b = NULL;
	if (out) { close(pp[1]); b = malloc(cap); ssize_t r; while ((r = read(pp[0], b + n, cap - n - 1)) > 0) { n += r; if (n + 1 >= cap) { cap *= 2; b = realloc(b, cap); } } close(pp[0]); b[n] = 0; *out = b; }
	int st; while (waitpid(c, &st, 0) < 0 && errno == EINTR) {}
	return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
static int debs_word_ok(const char *w, size_t l, const char *more) { if (!l || l > 60) return 0; for (size_t i = 0; i < l; i++) if (!isalnum((unsigned char)w[i]) && !strchr(more, w[i])) return 0; return 1; }
static int debs_sync(int with_main)
{
	if (!installed()) { say("debs Debian is not set up: Rudolf OS's packages for it are given to it when it is"); return 0; }
	/* what rpk has: NAME VERSION lines */
	char want[16][2][64]; int nw = 0;
	FILE *p = popen(RPK_BIN " debs-list 2>/dev/null", "r"); char line[300];
	while (p && fgets(line, sizeof line, p)) {
		char *sp = strchr(line, ' '); line[strcspn(line, "\n")] = 0; if (!sp || nw >= 16) continue; *sp = 0;
		if (!debs_word_ok(line, strlen(line), "-_") || !islower((unsigned char)line[0]) || !debs_word_ok(sp + 1, strlen(sp + 1), ".+~:_-")) continue;
		snprintf(want[nw][0], 64, "%s", line); snprintf(want[nw][1], 64, "%s", sp + 1); nw++;
	}
	if (p) pclose(p);
	/* what Debian has */
	char *st = NULL; if (debs_script(-1, &st, "state", NULL, NULL)) { free(st); say("debs Debian's packages from Rudolf OS could not be read"); return 1; }
	int bad = 0, added = 0;
	for (int i = 0; i < nw; i++) {
		char have[200]; snprintf(have, sizeof have, "have %s %s\n", want[i][0], want[i][1]);
		if (strstr(st, have) && (st == strstr(st, have) || strstr(st, have)[-1] == '\n')) continue;   /* (that version is there) */
		char dir[300]; snprintf(dir, sizeof dir, DEBS_OUT "/%s", want[i][0]);
		mkdir(DEBS_OUT, 0700); chmod(DEBS_OUT, 0700);
		{ char *rm[] = {"rm", "-rf", dir, NULL}   /* (1.6.5: Rudolf OS's own rm, busybox's, has no --one-file-system: it refused, and a copy left from the first time kept every newer one out) */; pid_t k = fork(); if (!k) { execvp(rm[0], rm); _exit(127); } if (k > 0) waitpid(k, NULL, 0); }
		if (mkdir(dir, 0755) || chmod(dir, 0755)) { say("debs %s: no room to hand it over (is the disk full?)", want[i][0]); bad = 1; continue; }
		int r;
		{ char *ex[] = {RPK_BIN, "debs-export", want[i][0], dir, NULL}; fflush(stdout); pid_t k = fork(); if (!k) { execv(ex[0], ex); _exit(127); }
		  int s2 = 1; if (k > 0) waitpid(k, &s2, 0); r = k > 0 && WIFEXITED(s2) && !WEXITSTATUS(s2) ? 0 : 1; }
		int dfd = r ? -1 : open(dir, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);   /* (not O_CLOEXEC: it is the script's fd 3) */
		if (dfd < 0) { say("debs %s was not handed over: rpk refused it", want[i][0]); bad = 1; }
		else { r = debs_script(dfd, NULL, "add", want[i][0], with_main ? "main" : NULL); close(dfd); if (r) bad = 1; added = 1; }
		{ char *rm[] = {"rm", "-rf", dir, NULL}   /* (1.6.5: Rudolf OS's own rm, busybox's, has no --one-file-system: it refused, and a copy left from the first time kept every newer one out) */; pid_t k = fork(); if (!k) { execvp(rm[0], rm); _exit(127); } if (k > 0) waitpid(k, NULL, 0); }
	}
	/* what Debian has that rpk no longer has: given back (and what is still to be given back, tried again) */
	char *sv = NULL;
	for (char *l = strtok_r(st, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		char nm[64] = ""; if (!strncmp(l, "have ", 5)) { char *e = strchr(l + 5, ' '); if (!e) continue; snprintf(nm, sizeof nm, "%.*s", (int)(e - l - 5), l + 5); }
		else if (!strncmp(l, "return ", 7)) snprintf(nm, sizeof nm, "%s", l + 7); else continue;
		if (!debs_word_ok(nm, strlen(nm), "-_")) continue;
		int keep = 0; for (int i = 0; i < nw; i++) if (!strcmp(want[i][0], nm)) keep = 1;
		if (keep) continue;
		if (debs_script(-1, NULL, "return", nm, NULL)) bad = 1; added = 1;
		/* (a name given back is listed once more if it was both "have" and "return": the second finds nothing left to do) */
	}
	free(st);
	if (added) write_str(RUND "/apps-changed", "1");
	return bad;
}
#ifndef RUDOLF_DEBIAN_NO_MAIN   /* (a test builds run_only alone: iso/qt/host/blzrun161_t.sh) */
int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "usage: rudolf-debian status|setup|tools|passwd|start|stop|run|pty|apps|launch|check|update|remove\n"); return 1; }
	const char *c = argv[1];
	if (getuid() != 0) die("run as root");
	umask(022);
	if (!strcmp(c, "status")) {
		char *v = slurp(ROOT "/etc/rudolf-debian", NULL); if (v) { char *e = strchr(v, '\n'); if (e) *e = 0; }
		struct statvfs s; long long fr = statvfs("/persist", &s) ? 0 : (long long)s.f_bavail * s.f_frsize;
		printf("installed=%d\nversion=%s\nrunning=%d\npersist=%d\nfree=%lld\n", installed(), v ? v : "", keeper_pid() > 0, !system("mountpoint -q /persist"), fr);
		if (argc > 2 && !strcmp(argv[2], "--size")) printf("size=%lld\n", installed() ? du(ROOT) : 0);
		char u[400]; base_url(u, sizeof u); printf("url=%s\n", u);
		{ int w = installed() && !access(ROOT "/usr/bin/wine-stable", X_OK), ok = w && wine_there(); printf("wine=%d\nwinehalf=%d\n", ok, w && !ok); }   /* 1.4.9 */
		printf("gecko=%d\n", installed() && gecko_there());   /* 1.6.3 Part 23 */
		ww_status(stdout, installed() ? ROOT : NULL, PKG_MNT);   /* 1.6.4 Part 9, item 5: which Wine, Rudolf OS's fixes */
		return 0;
	}
	if (!strcmp(c, "setup")) { if (argc != 3 && !(argc == 5 && !strcmp(argv[3], "--tools"))) die("setup PASSWORD-FILE [--tools FILE]"); return cmd_setup(argv[2], argc == 5 ? argv[4] : NULL); }
	if (!strcmp(c, "tools")) return tools_cmd();   /* 1.6.3 Part 33 */
	if (!strcmp(c, "start")) { printf("%d\n", start()); return 0; }
	if (!strcmp(c, "rebind")) return cmd_rebind();
	/* 1.5.6: installing a downloaded package (the installation wizard). The file is one of the person's own
	   (/home/rudolf/...), checked by rudolfd too; it is given to Debian's root first (run_fed), so that apt reads a file of its own. */
	if (!strcmp(c, "debinfo") || !strcmp(c, "deb")) {
		if (argc < 3) die("%s FILE.deb", c);
		const char *f = argv[2]; size_t l = strlen(f);
		if (strncmp(f, "/home/rudolf/", 13) || strstr(f, "/../") || l < 15) die("not a file in your folders");   /* (1.6.5: whatever its name ends in: dpkg-deb tells) */
		if (!installed()) die("Debian is not set up");
		if (!strcmp(c, "debinfo")) {
			char *a[] = {"dpkg-deb", "-f", (char *)f, "Package", "Version", "Architecture", "Maintainer", "Installed-Size", "Description", NULL};
			char *ra[] = {"--", a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], NULL};
			return cmd_run(10, ra);
		}
		char *a[] = {"/bin/sh", "-c", "export DEBIAN_FRONTEND=noninteractive; d=$(mktemp -d) && chmod 755 $d || exit 3; f=$d/package.deb; cat > $f && chmod 644 $f || { rm -rf $d; exit 3; }; "
			"p=$(dpkg-deb -f $f Package) || { rm -rf $d; echo 'the package could not be read whole'; exit 3; }; echo 'step Getting the list of packages'; apt-get update; " DEB_MEND "echo 'step Installing'; apt-get install -y $f; r=$?; rm -rf $d; "
			/* 1.5.6: a package whose installation adds its maker's own package source (Steam's adds Valve's) recommends
			   packages from there, which could not be found until now: they are added in a second pass, which may fail
			   without failing the installation */
			"if [ $r = 0 ] && [ -n \"$p\" ]; then echo 'step Adding what it recommends'; apt-get update >/dev/null 2>&1; apt-get install -y --install-recommends \"$p\" || echo 'note: some recommended packages could not be added'; fi; "
			"apt-get clean; exit $r", "sh", NULL};
		debs_sync(0);   /* (1.6.5: a newer rudolf-wine first: what it mends, a half done Wine, would keep this package out) */
		int r = run_fed(f, a); write_str(RUND "/apps-changed", "1");
		if (!r) say("done installed"); return r;
	}
	/* 1.6.5: an app of a Debian package's, by its launcher (never a name of a package from outside): what its removal takes with it, and the removal,
	   which is done only when that is still as many as the person was told (ALSO) */
	if (!strcmp(c, "uninfo") || !strcmp(c, "undeb")) {
		if (argc < (c[3] == 'n' ? 3 : 4)) die("%s APP-ID%s", c, c[3] == 'n' ? "" : " ALSO");
		const char *id = argv[2]; char f[400] = "", h[500]; struct stat st;
		if (!*id || *id == '.' || *id == '-' || strchr(id, '/') || strlen(id) > 200) die("bad app");
		if (!installed()) die("Debian is not set up");
		for (int i = 0; APPDIRS[i] && !*f; i++) { snprintf(h, sizeof h, ROOT "%s/%s.desktop", APPDIRS[i], id); if (!lstat(h, &st)) snprintf(f, sizeof f, "%s/%s.desktop", APPDIRS[i], id); }
		if (!*f) die("no such app");
		const char *also = argc > 3 ? argv[3] : "";
		char *a[] = {"/bin/sh", "-c", UNDEB, "sh", (char *)c, f, (char *)also, NULL};
		if (strcmp(c, "undeb")) { char *ra[] = {"--", a[0], a[1], a[2], a[3], a[4], a[5], a[6], NULL}; return cmd_run(8, ra); }
		int r = run_in(1, NULL, a); write_str(RUND "/apps-changed", "1"); if (!r) say("done uninstalled"); return r;
	}
	if (!strcmp(c, "stop")) { stop(); return 0; }
	if (!strcmp(c, "run")) return cmd_run(argc - 2, argv + 2);
	if (!strcmp(c, "pty")) {
		if (argc < 3) die("pty ID");
		int rt = 0; const char *cwd = NULL;
		for (int i = 3; i < argc; i++) if (!strcmp(argv[i], "--root")) rt = 1; else if (!strcmp(argv[i], "--cwd") && i + 1 < argc) cwd = argv[++i]; else die("pty ID [--root] [--cwd D]");
		if (cwd && *cwd != '/') die("the folder is not a whole path");
		return cmd_pty(argv[2], rt, cwd);
	}
	if (!strcmp(c, "apps")) return cmd_apps();
	if (!strcmp(c, "launch")) { if (argc < 3) die("launch APP-ID [FILE]"); return cmd_launch(argv[2], argc > 3 ? argv[3] : NULL); }
	if (!strcmp(c, "check")) { if (argc < 3) die("check APP-ID"); return cmd_check(argv[2]); }   /* 1.6.4: is its program there */
	if (!strcmp(c, "runfile")) { if (argc < 4) die("runfile appimage|bin FILE"); return cmd_runfile(argv[2], argv[3]); }
	if (!strcmp(c, "keepfile")) { if (argc < 4) die("keepfile FILE NAME"); return cmd_keepfile(argv[2], argv[3]); }
	if (!strcmp(c, "devices")) return cmd_devices();
	if (!strcmp(c, "services")) return cmd_services();   /* 1.6.5: for Task Manager (rudolf-svchook.h) */
	if (!strcmp(c, "service")) return cmd_service(argc - 2, argv + 2);
	if (!strcmp(c, "debs")) {   /* 1.6.4 Part 9, item 4 (rpk runs it) */
		int r = debs_sync(1);
		if (installed() && !access(ROOT "/usr/bin/wine-stable", X_OK) && !gecko_there()) wine_addons();   /* (Wine just installed by it) */
		return r;
	}
	if (!strcmp(c, "winefolders")) { if (!installed()) die("Debian is not set up"); return cmd_winefolders(); }   /* 1.6.4 Part 9, item 6 */
	if (!strcmp(c, "winefolder")) { if (!installed()) die("Debian is not set up"); return cmd_winefolder(argc - 2, argv + 2); }
	/* 1.3.0: a new Linux password (Settings > Apps > Linux > Change the Linux password), for root and rudolf, as at setup */
	if (!strcmp(c, "passwd")) {
		if (argc < 3) die("passwd PASSWORD-FILE");
		if (!installed()) { unlink(argv[2]); die("Debian is not set up"); }
		char *pw = slurp(argv[2], NULL); unlink(argv[2]); if (!pw) die("no password given");
		char *nl = strchr(pw, '\n'); if (nl) *nl = 0;
		if (!pw_long(pw) || strchr(pw, ':')) { memset(pw, 0, strlen(pw)); free(pw); die("the password needs at least 8 characters and no :"); }
		char in[300]; snprintf(in, sizeof in, "root:%s\nrudolf:%s\n", pw, pw); memset(pw, 0, strlen(pw)); free(pw);
		char *a1[] = {"/usr/sbin/chpasswd", NULL};
		int r = run_in(1, in, a1); memset(in, 0, sizeof in);
		if (r) die("could not set the password");
		say("done the Linux password is changed"); return 0;
	}
	if (!strcmp(c, "update")) {
		if (!installed()) die("Debian is not set up");
		debs_sync(0);   /* 1.6.4 Part 9, item 4: Rudolf OS's packages for it first (a newer rudolf-wine; one still to be given back) */
		char *a[] = {"/bin/sh", "-c", "apt-get update && { " DEB_MEND "} && apt-get -y -o Dpkg::Options::=--force-confold upgrade && apt-get clean", NULL};
		int r = run_in(1, NULL, a); write_str(RUND "/apps-changed", "1");
		/* 1.6.3 Part 23: Wine installed before 1.6.3 gets Wine Gecko here too (and a Wine upgraded to a newer Gecko, its own) */
		if (!r && !access(ROOT "/usr/bin/wine-stable", X_OK)) wine_addons();
		return r;
	}
	/* 1.4.9: Wine, to run Windows programs (Settings > Apps > Linux > Install Wine): the 32- and 64-bit parts, as
	   Windows programs need both */
	if (!strcmp(c, "wine")) {
		if (!installed()) die("Debian is not set up");
		debs_sync(0);   /* 1.6.4 Part 9, item 4: with rudolf-wine installed (the App Store), its pin makes this Rudolf OS's Wine */
		char *a[] = {"/bin/sh", "-c", "export DEBIAN_FRONTEND=noninteractive; dpkg --add-architecture i386 && apt-get update && { " DEB_MEND "} && apt-get install -y --install-recommends wine wine32:i386 wine64 curl ca-certificates && apt-get clean", NULL};
		int r = run_in(1, NULL, a); write_str(RUND "/apps-changed", "1");
		/* 1.6.3 Part 23: and Wine Gecko, without which a web page inside a Windows program is a white rectangle. Wine works
		   without it, so its failure does not fail the install: it is said, and Install Wine (or Debian's update) tries again. */
		if (!r) { int g = wine_addons();
			say(!g ? "done Wine is installed" : g == 2 ? "done Wine is installed, but this Wine needs a Wine Gecko (web pages inside Windows "
				"programs) that this Rudolf OS does not know: it comes with an update of Rudolf OS" :
				"done Wine is installed, but Wine Gecko (web pages inside Windows programs) could not be downloaded: it is tried again when a Windows program starts, or choose Install Wine again"); }
		return r;
	}
	if (!strcmp(c, "remove")) {
		stop();
		/* the home folder is Rudolf OS's own and is never inside ROOT on disk (it is mounted over at start) */
		if (system("rm -rf " ROOT " " DL)) die("could not delete everything");
		say("Debian was removed"); return 0;
	}
	die("unknown command %s", c);
}
#endif
