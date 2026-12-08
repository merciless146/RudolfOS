/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): the drives helper's disc-open, asked as rudolfd asks it, without rudolfd: the
   helper run with its standard output one end of a socket pair (or, with "pipe", a pipe: refused), the descriptor it hands
   back taken and said what it is, then the disc's table of contents read through it (rudolf-disc.h, as rudolfd's discs/toc).
   Used on the host (discopen164_t.sh: a stand-in tree) and in QEMU (discs164_q.py: the real drive, the real helper).
     discopen HELPER DEV [pipe]
   prints "status N" (the helper's), then "handed blk MAJ:MIN" or "handed reg BYTES <first 8 bytes>" or "handed none",
   then "toc FIRST LAST LEADOUT" and "track N audio|data START FRAMES" lines, or "toc-why WHY" */
#define _GNU_SOURCE
#include "../../../sys/rudolf-root.h"
#include "../../../sys/rudolf-disc.h"
#include <poll.h>
#include <sys/wait.h>
#include <sys/sysmacros.h>
int main(int argc, char **argv)
{
	if (argc < 3) { fprintf(stderr, "usage: discopen HELPER DEV [pipe]\n"); return 2; }
	int pipe_out = argc > 3 && !strcmp(argv[3], "pipe"), sp[2];
	if (pipe_out ? pipe(sp) : socketpair(AF_UNIX, SOCK_SEQPACKET, 0, sp)) return 3;
	pid_t p = fork();
	if (p == 0) { dup2(sp[1], 1); close(sp[0]); close(sp[1]); char *av[] = { "drives", "disc-open", argv[2], NULL }; execv(argv[1], av); _exit(127); }
	close(sp[1]); int st = 0; waitpid(p, &st, 0);
	printf("status %d\n", WIFEXITED(st) ? WEXITSTATUS(st) : 128 + WTERMSIG(st));
	int fd = -1, nf = 0; char m[4];
	if (!pipe_out) { struct pollfd pf = { sp[0], POLLIN, 0 }; if (poll(&pf, 1, 2000) == 1 && rr_recv(sp[0], m, sizeof m, &fd, &nf, 1) == 1 && m[0] == 'D' && nf == 1) {} else fd = -1; }
	close(sp[0]);
	if (fd < 0) { printf("handed none\n"); return 0; }
	struct stat s; fstat(fd, &s);
	int fl = fcntl(fd, F_GETFL);
	if (S_ISBLK(s.st_mode)) printf("handed blk %u:%u %s\n", major(s.st_rdev), minor(s.st_rdev), (fl & O_ACCMODE) == O_RDONLY ? "read-only" : "writable");
	else { char b[9] = ""; ssize_t k = pread(fd, b, 8, 0); b[k > 0 ? k : 0] = 0; printf("handed reg %lld %s %s\n", (long long)s.st_size, b, (fl & O_ACCMODE) == O_RDONLY ? "read-only" : "writable"); }
	struct disc_toc t;
	if (disc_toc(fd, &t)) printf("toc-why %s\n", t.why);
	else { printf("toc %d %d %ld\n", t.first, t.last, t.leadout); for (int i = 0; i < t.count; i++) printf("track %d %s %ld %ld\n", t.t[i].n, t.t[i].audio ? "audio" : "data", t.t[i].start, t.t[i].frames); }
	close(fd); return 0;
}
