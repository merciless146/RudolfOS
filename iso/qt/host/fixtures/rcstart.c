/* rclone165_t.sh's stand-in for what will start rclone (Part 14, item 4): root opens it with rclone_open (rudolf-rclone.h), becomes
 * rclone's own user and starts the very descriptor that was checked.   rcstart DIR [between-command]   GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <grp.h>
#include <stdlib.h>
#include "../../../sys/rudolf-rclone.h"
int main(int argc, char **argv)
{
	const char *why = ""; char hex[65]; if (argc < 2) return 9;
	int f = rclone_open(argv[1], &why, hex);
	if (f < 0) { printf("refused: %s\n", why); return 3; }
	if (argc > 2 && system(argv[2])) return 8;
	if (setgroups(0, NULL) || setgid(RCLONE_UID) || setuid(RCLONE_UID)) return 7;
	char *a[] = {(char *)"rclone", (char *)"version", NULL}, *e[] = {NULL}; fflush(stdout); fexecve(f, a, e); perror("fexecve"); return 6;
}
