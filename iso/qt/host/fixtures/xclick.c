/* 1.6.4 (session S4's repair of v160_t.py, item 4: Display Properties' background on the desktop within 300 ms): a click made inside
 * the computer itself, with the computer's own clock printed at it, so a limit is measured from the click and not from the serial
 * console's own delay (which is seconds). The test's other clicks go through QEMU's monitor; this one is timed.
 * Built with the window watcher (fixtures/wincap.c) and put in the guest with the test's fix disk, as wincap is:
 *   gcc -O2 -static -o xclick iso/qt/host/fixtures/xclick.c -lX11 -lXtst
 *   xclick X Y [BUTTON]   -> the pointer moved to X Y (given 150 ms to settle: a hover, a tooltip, as a person's click), then
 *                            "AT <seconds since the computer started>" at the button's press (the clock /proc/uptime shows) and
 *                            "AT2 <seconds>" at its release. Exit 2 when there is no display.
 */
#include <X11/Xlib.h>
#include <X11/extensions/XTest.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
static double up(void)   /* (the tests' watchers read /proc/uptime: the same clock, suspend included) */
{
	struct timespec t; clock_gettime(CLOCK_BOOTTIME, &t); return t.tv_sec + t.tv_nsec / 1e9;
}
int main(int argc, char **argv)
{
	if (argc < 3) { fprintf(stderr, "xclick X Y [BUTTON]\n"); return 2; }
	Display *d = XOpenDisplay(NULL); if (!d) { fprintf(stderr, "xclick: no display\n"); return 2; }
	int x = atoi(argv[1]), y = atoi(argv[2]), b = argc > 3 ? atoi(argv[3]) : 1;
	if (b < 1 || b > 5) b = 1;
	XWarpPointer(d, None, DefaultRootWindow(d), 0, 0, 0, 0, x, y); XFlush(d);
	struct timespec s = { 0, 150000000 }; nanosleep(&s, NULL);
	printf("AT %.3f\n", up()); fflush(stdout);
	XTestFakeButtonEvent(d, (unsigned)b, True, CurrentTime); XFlush(d);
	XTestFakeButtonEvent(d, (unsigned)b, False, CurrentTime); XFlush(d);
	printf("AT2 %.3f\n", up()); fflush(stdout);
	XCloseDisplay(d); return 0;
}
