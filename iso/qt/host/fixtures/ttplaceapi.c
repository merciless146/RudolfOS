/* 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): rudolfd's approved places, compiled from rudolfd.c itself (main renamed), as freshapi.c.
   The build gives the folders: -DWWW, -DPERSIST, -DRUN (strings). The peer check is answered "the desktop" here (its own tests:
   peer159), everything else is rudolfd's: the token, the page with its policy, csp/report, the administrator's permission.
   ttplaceapi start                    : what rudolfd does with the list at its start (tta_start)
   ttplaceapi serve PORT LSFILE        : rudolfd's own handle() for each connection, on 127.0.0.1:PORT, the token 32 times "a"; with
                                         tta_start first, as at a start. LSFILE: the accounts (fixtures/deskls.js) */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	signal(SIGPIPE, SIG_IGN); signal(SIGCHLD, SIG_IGN);
	if (argc == 2 && !strcmp(argv[1], "start")) { tta_start(); return 0; }
	if (argc < 4 || strcmp(argv[1], "serve")) return 2;
	snprintf(desk_ls, sizeof desk_ls, "%s", argv[3]); memset(token, 'a', 32); token[32] = 0; peer_cached = 1; live = 0;
	if (getenv("TTP_CONFINE")) cf_mode = CF_ON;   /* (each request in rudolfd's own confinement, as a computer with it on) */
	tta_start();
	int s = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0), one = 1; setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
	struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(atoi(argv[2])), .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
	if (bind(s, (struct sockaddr *)&a, sizeof a) || listen(s, 64)) { perror("bind"); return 1; }
	printf("ready\n"); fflush(stdout);
	for (;;) { int c = accept4(s, NULL, NULL, SOCK_CLOEXEC); if (c < 0) continue; pid_t p = fork(); if (!p) { signal(SIGCHLD, SIG_DFL); close(s); handle(c); shutdown(c, SHUT_WR); close(c); _exit(0); } close(c); }
}
