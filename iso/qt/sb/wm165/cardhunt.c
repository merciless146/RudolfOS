/* Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): TESTS ONLY: may a program drive the graphics card's screens (wm165_t.py, RUNS=cards)?
 *   cardhunt try         one look: "CARD cannot be opened: ..", "CARD opened, not driven: ..", or "CARD TAKEN"
 *   cardhunt hunt SEC    opens every card again and again for SEC seconds; the first it may drive it keeps, says "CARD TAKEN" and stays
 *   GPL-2.0-or-later. */
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>
int main(int c, char **v)
{
	int hunt = c > 2 && !strcmp(v[1], "hunt"); time_t end = time(NULL) + (hunt ? atoi(v[2]) : 0); long tries = 0, opened = 0; char why[80] = "";
	setvbuf(stdout, NULL, _IOLBF, 0);
	do for (int i = 0; i < 4; i++) {
		char p[32]; snprintf(p, sizeof p, "/dev/dri/card%d", i); int f = open(p, O_RDWR | O_CLOEXEC); tries++;
		if (f < 0) { if (errno != ENOENT) snprintf(why, sizeof why, "cannot be opened: %s", strerror(errno)); continue; }
		opened++;
		if (!ioctl(f, _IO('d', 0x1e), 0)) { printf("CARD TAKEN %s by uid %d after %ld tries\n", p, (int)getuid(), tries); if (hunt) sleep(600); return 0; }
		snprintf(why, sizeof why, "opened, not driven: %s", strerror(errno)); close(f);
	} while (time(NULL) < end);
	printf("CARD %s (%ld tries, %ld opened)\n", why, tries, opened); return 1;
}
