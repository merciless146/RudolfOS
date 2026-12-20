/* 1.6.4 (docs/plan-1.6.4.md Part 11, item 5): the program launchd164_t.sh has rudolf-launchd start for a test account.
 *   launchkid status        who it is: uid, gid, groups, seccomp, no_new_privs, effective capabilities, USER, HOME,
 *                           LD_PRELOAD, the working folder (one line each, "name=value")
 *   launchkid hold          lets any process of its user read its memory (as Wine's processes let wineserver:
 *                           PR_SET_PTRACER, for Yama's ptrace scope 1), prints the address of a known string, and waits
 *   launchkid read PID ADDR process_vm_readv of PID's string at ADDR: "read ok" (0), or "read refused: ERRNO" (3)
 *   launchkid exit N        exits with N
 *   launchkid env NAME...   each NAME=its value, or NAME=- (step 2: the environment rudolfd's ld_run gives)
 *   launchkid say OUT ERR   OUT on its standard output, ERR on its standard error */
#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <signal.h>
#include <sys/prctl.h>
#include <sys/uio.h>
#ifndef PR_SET_PTRACER
#define PR_SET_PTRACER 0x59616d61
#endif
#ifndef PR_SET_PTRACER_ANY
#define PR_SET_PTRACER_ANY ((unsigned long)-1)
#endif
static char secret[] = "launchd164-secret";
static void field(const char *k)
{
	FILE *f = fopen("/proc/self/status", "r"); char l[600]; size_t L = strlen(k);
	while (f && fgets(l, sizeof l, f)) if (!strncmp(l, k, L) && l[L] == ':') { char *v = l + L + 1; while (*v == ' ' || *v == '\t') v++; v[strcspn(v, "\n")] = 0; printf("%s=%s\n", k, v); }
	if (f) fclose(f);
}
int main(int argc, char **argv)
{
	if (argc >= 2 && !strcmp(argv[1], "status")) {
		char cwd[512] = "?"; if (!getcwd(cwd, sizeof cwd)) {}
		printf("uid=%u,%u gid=%u,%u\n", (unsigned)getuid(), (unsigned)geteuid(), (unsigned)getgid(), (unsigned)getegid());
		field("Groups"); field("Seccomp"); field("NoNewPrivs"); field("CapEff"); field("CapPrm");
		printf("USER=%s\nHOME=%s\nLD_PRELOAD=%s\nPATH=%s\nCWD=%s\nPPID_IS_1=%d\n", getenv("USER") ? getenv("USER") : "-", getenv("HOME") ? getenv("HOME") : "-",
			getenv("LD_PRELOAD") ? getenv("LD_PRELOAD") : "-", getenv("PATH") ? getenv("PATH") : "-", cwd, getppid() == 1);
		printf("SID_IS_ME=%d\n", getsid(0) == getpid());
		return 0;
	}
	if (argc >= 2 && !strcmp(argv[1], "hold")) {
		prctl(PR_SET_PTRACER, PR_SET_PTRACER_ANY, 0, 0, 0);
		printf("%p\n", (void *)secret); fflush(stdout);
		for (;;) pause();
	}
	if (argc >= 4 && !strcmp(argv[1], "read")) {
		char b[sizeof secret] = ""; void *a = (void *)strtoull(argv[3], NULL, 16);
		struct iovec l = { b, sizeof b }, r = { a, sizeof b };
		ssize_t n = process_vm_readv((pid_t)atoi(argv[2]), &l, 1, &r, 1, 0);
		if (n == (ssize_t)sizeof b && !strcmp(b, secret)) { printf("read ok\n"); return 0; }
		printf("read refused: %s\n", n < 0 ? strerror(errno) : "a short read"); return 3;
	}
	if (argc >= 3 && !strcmp(argv[1], "exit")) return atoi(argv[2]);
	if (argc >= 2 && !strcmp(argv[1], "env")) { for (int i = 2; i < argc; i++) printf("%s=%s\n", argv[i], getenv(argv[i]) ? getenv(argv[i]) : "-"); return 0; }
	if (argc >= 4 && !strcmp(argv[1], "say")) { printf("%s\n", argv[2]); fflush(stdout); fprintf(stderr, "%s\n", argv[3]); return 0; }
	fprintf(stderr, "usage: launchkid status|hold|read PID ADDR|exit N|env NAME...|say OUT ERR\n"); return 2;
}
