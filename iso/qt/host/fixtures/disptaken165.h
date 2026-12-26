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
