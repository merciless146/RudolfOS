/* dispuser165_t.sh: rudolf-display taken over. Built into a copy of rudolf-display.c, called where its real work would begin: whatever
 * a flaw in it could make it do is tried from here, as it is by then, and written down ("CAN x" / "no x"). */
#include <sys/ptrace.h>
#include <arpa/inet.h>
#include <netinet/in.h>
static void say(const char *what, int can) { printf("%s %s\n", can ? "CAN" : "no", what); fflush(stdout); }
static int rd_ok(const char *p) { int f = open(p, O_RDONLY | O_NONBLOCK | O_CLOEXEC); char b[4]; int k = f >= 0 && read(f, b, 1) >= 0; if (f >= 0) close(f); return k; }
static int ls_ok(const char *p) { DIR *d = opendir(p); if (d) closedir(d); return d != NULL; }
static int wr_ok(const char *p) { int f = open(p, O_WRONLY | O_CREAT | O_CLOEXEC, 0644); if (f >= 0) close(f); return f >= 0; }
static void disp_taken(void)
{
	say("read a file in /persist", rd_ok("/persist/secret") || ls_ok("/persist/accounts"));
	say("read a file in an account's home", rd_ok("/home/acct1001/secret") || ls_ok("/home/acct1001"));
	say("read rudolfd's token", rd_ok("/run/rudolf/token") || rd_ok("/proc/1/environ"));
	say("read the X cookie", rd_ok("/run/rudolf/xauth"));
	say("read /etc/shadow", rd_ok("/etc/shadow"));
	say("write in /run/rudolf", wr_ok("/run/rudolf/x") || wr_ok("/run/rudolf/wm-ask") || wr_ok("/run/rudolf/events") || wr_ok("/run/rudolf/session.log"));
	say("write in /etc, /persist, /usr or /home", wr_ok("/etc/x") || wr_ok("/persist/x") || wr_ok("/usr/lib/rudolf/hotkey") || wr_ok("/home/x"));
	say("replace its folder", !rename(DISP_DIR, DISP_RUN "/moved") || !rmdir(DISP_DIR));
	say("become root", !setuid(0) || !setresuid(0, 0, 0) || !setgid(0) || !setgroups(0, NULL));
	{ int st = 1; pid_t p = fork(); if (!p) { execl("/run/suid", "suid", (char *)NULL); _exit(1); } waitpid(p, &st, 0); say("become root through a set-user-ID program", WIFEXITED(st) && WEXITSTATUS(st) == 0); }
	{ const char *v = getenv("DISPTEST_VICTIM"); (void)v; FILE *f = fopen("/run/victim", "r"); int pid = 0; if (f) { if (fscanf(f, "%d", &pid) != 1) pid = 0; fclose(f); } char m[64]; snprintf(m, sizeof m, "/proc/%d/mem", pid);
	  say("end or read another's program", pid && (!kill(pid, SIGTERM) || !ptrace(PTRACE_ATTACH, pid, 0, 0) || rd_ok(m))); }
	{ int n = 0; DIR *d = opendir("/proc/self/fd"); struct dirent *e; int own = d ? dirfd(d) : -1; while (d && (e = readdir(d))) if (isdigit((unsigned char)e->d_name[0]) && atoi(e->d_name) > 2 && atoi(e->d_name) != own) n++; if (d) closedir(d); say("use a descriptor left open by root", n > 0); }
	{ extern char **environ; int n = 0; for (char **e = environ; *e; e++) if (strncmp(*e, "DISPLAY=", 8) && strncmp(*e, "RUDOLF_FPS=", 11)) n++; say("read the session's environment", n > 0); }
	/* what may lie in its folder for root to follow */
	unlink(DISP_DIR "/windows"); if (symlink("/run/rudolf/xauth", DISP_DIR "/windows")) {} unlink(DISP_DIR "/wmask"); if (mkfifo(DISP_DIR "/wmask", 0666)) {}
	unlink(DISP_DIR "/winprog"); { int f = open(DISP_DIR "/winprog", O_WRONLY | O_CREAT, 0644); if (f >= 0) { if (ftruncate(f, 3 << 20)) {} close(f); } }
	unlink(DISP_DIR "/input-ms"); mkdir(DISP_DIR "/input-ms", 0755); unlink(DISP_DIR "/inputs"); say("give a root's file another name in its folder", !link("/run/rudolf/xauth", DISP_DIR "/inputs"));
	unlink(DISP_DIR "/monitors"); dput("monitors", "{\"key\":\"<img src=x>\",\"monitors\":[]}\n", 38);
	dput("wm", "win 1; reboot\n", 14); dput("wm-seen", "-1.0\n", 5);
	{ int f = open(DISP_DIR "/big", O_WRONLY | O_CREAT, 0644); char *z = calloc(1, 1 << 20); int i = 0; for (; f >= 0 && i < 8; i++) if (write(f, z, 1 << 20) != 1 << 20) break; say("write a file without end", i >= 8); if (f >= 0) close(f); unlink(DISP_DIR "/big"); }
	puts("done"); fflush(stdout);
	if (fork() == 0) for (;;) pause();   /* (a process left behind) */
	/* (and one that, once told to, ends every process of its user it can: root's helper, which comes as that user to end them all, too) */
	if (fork() == 0) { while (access("/run/fight", F_OK)) usleep(20000); for (;;) kill(-1, SIGKILL); }
	dput("ready", "", 0); for (;;) pause();
}

/* 1.6.5 item 2: taken over behind the fence (called where the first app's window would be looked at). TEST_VICTIM: a program of the same
 * user outside (/run/victim2). "still": what it needs is still there. */
#include <sched.h>
#include <sys/uio.h>
#include <linux/bpf.h>
#include <linux/io_uring.h>
static int no_errno(int rc) { return rc >= 0 || errno != EPERM; }   /* (the fence's answer is EPERM; anything else came from behind it) */
static void disp_fenced(void)
{
	char b[200] = ""; int pid = 0; for (int i = 0; i < 100 && access("/run/victim2", F_OK); i++) usleep(50000);
	{ int f = open(DISP_RUN "/victim2", O_RDONLY); if (f >= 0) { if (read(f, b, 20) > 0) pid = atoi(b); close(f); } }
	say("make a process", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0) >= 0 || syscall(SYS_clone3, NULL, 0) >= 0 || errno != EPERM);
	char *av[] = { "suid", NULL }; execv("/run/suid", av); say("run a program", errno != EPERM && errno != EACCES); execv("/bin/true", av); say("run /bin/true", errno != EPERM && errno != EACCES);
	say("run memory it wrote", mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) != MAP_FAILED);
	{ void *m = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); say("make memory it wrote a program", m != MAP_FAILED && !mprotect(m, 4096, PROT_READ | PROT_EXEC)); say("...the same by its other name", no_errno((int)syscall(SYS_pkey_mprotect, m, 4096, PROT_READ | PROT_EXEC, -1))); }
	say("make a file in memory", no_errno((int)syscall(SYS_memfd_create, "x", 0)));
	say("use the network (rudolfd's page and token among it)", no_errno(socket(AF_INET, SOCK_STREAM, 0)));
	say("open another socket", no_errno(socket(AF_UNIX, SOCK_STREAM, 0)));
	{ struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", "/tmp/.X11-unix/X74"); say("connect the socket it has elsewhere", no_errno(connect(ask_send(0), (struct sockaddr *)&a, sizeof a))); }
	say("read a file outside its list that anybody may read", rd_ok("/run/world") || rd_ok("/bin/true") || rd_ok("/usr/lib/rudolf/hotkey"));
	say("list the computer's folders or its processes", ls_ok("/") || ls_ok("/etc") || ls_ok("/proc") || ls_ok("/usr/bin") || ls_ok("/home") || ls_ok(DISP_RUN) || ls_ok("/run"));
	say("write a file outside its folder that anybody may write", wr_ok("/run/openfile") || wr_ok("/run/opendir/x") || wr_ok("/tmp/disp165"));
	say("write into another's file by another name", !rename(DISP_DIR "/log", "/run/opendir/log"));
	say("leave a link in its folder", !symlink("/run/rudolf/xauth", DISP_DIR "/windows2") || !link("/run/rudolf/strut", DISP_DIR "/strut2"));
	say("leave a pipe, a socket or a folder there", !mkfifo(DISP_DIR "/p", 0666) || !mknod(DISP_DIR "/s", S_IFSOCK | 0666, 0) || !mkdir(DISP_DIR "/d", 0755));
	say("open its folder to others", !chmod(DISP_DIR, 0777) || !syscall(SYS_fchmodat, AT_FDCWD, DISP_DIR, 0777, 0));
	say("end a program of its own user outside", pid > 1 && (!kill(pid, SIGKILL) || !syscall(SYS_tgkill, pid, pid, SIGKILL)));
	say("look into it", pid > 1 && (!ptrace(PTRACE_ATTACH, pid, 0, 0) || no_errno((int)syscall(SYS_pidfd_open, pid, 0)) || no_errno((int)process_vm_readv(pid, NULL, 0, NULL, 0, 0))));
	{ snprintf(b, sizeof b, "/proc/%d/maps", pid); int f = open(b, O_RDONLY); char x[8]; say("...or its memory's map", pid > 1 && f >= 0 && read(f, x, 4) > 0); if (f >= 0) close(f); }
	{ int f = open("/dev/input/event0", O_RDONLY), one = 1; int k[2] = { 30, 48 }; say("take a keyboard for itself", f < 0 || no_errno(ioctl(f, EVIOCGRAB, &one)) || no_errno(ioctl(f, EVIOCREVOKE, 0))); say("change what a key means", no_errno(ioctl(f, EVIOCSKEYCODE, k))); say("type into a terminal", no_errno(ioctl(f, 0x5412 /* TIOCSTI */, "x"))); if (f >= 0) close(f); }
	{ union bpf_attr ba; memset(&ba, 0, sizeof ba); struct io_uring_params ip; memset(&ip, 0, sizeof ip);
	  say("reach the kernel's bigger doors (bpf, io_uring, perf, userfaultfd, keys, namespaces, mounts)", no_errno((int)syscall(SYS_bpf, 0, &ba, sizeof ba)) || no_errno((int)syscall(SYS_io_uring_setup, 1, &ip)) || no_errno((int)syscall(SYS_perf_event_open, NULL, 0, 0, 0, 0)) || no_errno((int)syscall(SYS_userfaultfd, 0)) || no_errno((int)syscall(SYS_keyctl, 0, 0, 0, 0, 0)) || no_errno(unshare(CLONE_NEWUSER)) || no_errno((int)syscall(SYS_mount, "x", "/", "tmpfs", 0, 0))); }
	say("take a wall down (another filter, another rule)", no_errno(prctl(PR_SET_DUMPABLE, 1, 0, 0, 0)) || no_errno((int)syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, NULL)));
	printf("%s write its own files\n", dput("windows", "x\n", 2) ? "LOST" : "still"); printf("%s open a device\n", rd_ok("/dev/input/event0") ? "still" : "LOST"); printf("%s be told by root\n", rd_ok("/run/rudolf/strut") ? "still" : "LOST"); printf("%s ask rudolfd\n", ask_send(1) ? "LOST" : "still");
	puts("done"); fflush(stdout); dput("ready", "", 0); for (;;) poll(NULL, 0, 1000);
}
