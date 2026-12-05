/* 1.6.3 (docs/plan-1.6.3.md Part 33): Debian's setup's starting tools, from rudolf-debian.c itself (tools_parse, tools_install,
   the one fixed list), its commands run in a chroot of a real Debian 13 instead of rudolf-debian's namespaces (tools_run).
   debtools ROOT IDS-FILE: the ids parsed as setup parses them (anything not on the list: refused, exit 1), then installed;
   what setup says, on standard output; every command run inside Debian, one a line, in ROOT/../ran.log. */
#define main rudolf_debian_main
#include "../../../sys/rudolf-debian.c"
#undef main
static const char *CR;
static int chroot_run(int root, const char *in, char *const argv[])
{
	(void)in;
	char lp[4096]; snprintf(lp, sizeof lp, "%s/../ran.log", CR);
	FILE *l = fopen(lp, "a"); if (l) { for (int i = 0; argv[i]; i++) fprintf(l, "%s%s", i ? " " : "", argv[i]); fputc('\n', l); fclose(l); }
	fflush(stdout);
	pid_t c = fork();
	if (!c) {
		if (chroot(CR) || chdir("/")) _exit(126);
		if (!root && (setgid(1000) || setuid(1000))) _exit(126);
		clearenv(); setenv("PATH", "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin", 1);
		execvp(argv[0], argv); _exit(127);
	}
	int st; waitpid(c, &st, 0); return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
int main(int argc, char **argv)
{
	if (argc != 3) return 2;
	CR = argv[1]; tools_run = chroot_run;
	int sel[NTOOLS], n = tools_parse(argv[2], sel);
	say("chosen %d", n);
	int r = tools_install(sel, n);
	say("result %d", r);
	return 0;
}
