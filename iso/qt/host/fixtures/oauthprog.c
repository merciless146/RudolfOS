/* 1.6.5 (oauth165_t.sh): a program that is given tokens, as Part 14's rclone and Part 12's mail helper will be: the end of the socket pair the
   accounts helper's oauth-give does not have. Run as root:  oauthprog HELPER ID USE UID WORD...   (WORD: T, N, or a number of seconds to wait)
   HELPER's descriptor 3 is one end; this program becomes UID, asks, and prints what it hears. */
#define _GNU_SOURCE
#include <fcntl.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <unistd.h>
int main(int c, char **v)
{
	int s[2]; if (c < 5 || socketpair(AF_UNIX, SOCK_SEQPACKET, 0, s)) return 2;
	pid_t p = fork();
	if (!p) { int k = fcntl(s[1], F_DUPFD, 10); close(s[0]); close(s[1]); dup2(k, 3); close(k); char *a[] = { v[1], "oauth-give", v[2], v[3], NULL }, *e[] = { "PATH=/usr/sbin:/usr/bin:/sbin:/bin", NULL }; execve(v[1], a, e); _exit(127); }
	close(s[1]); unsigned u = (unsigned)atoi(v[4]); if (setresgid(u, u, u) || setresuid(u, u, u)) return 2;
	for (int i = 5; i < c; i++) {
		if (atoi(v[i])) { struct pollfd f = { s[0], 0, 0 }; if (poll(&f, 1, atoi(v[i]) * 1000) > 0) { puts("ENDED"); break; } continue; }
		static char b[20000]; if (send(s[0], v[i], strlen(v[i]), MSG_NOSIGNAL) < 0) { puts("ENDED"); break; }
		ssize_t n = recv(s[0], b, sizeof b - 1, 0); if (n <= 0) { puts("ENDED"); break; }
		b[n] = 0; for (char *x = b; *x; x++) if (*x == '\n') *x = ' '; puts(b); fflush(stdout);
	}
	close(s[0]); int w = 0; waitpid(p, &w, 0); printf("helper %d\n", WIFEXITED(w) ? WEXITSTATUS(w) : -1); return 0;
}
