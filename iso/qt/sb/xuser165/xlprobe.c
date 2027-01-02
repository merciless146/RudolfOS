/* Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, item 3): TESTS ONLY: what a program of the desktop sees of the X server.
 *   xlprobe shm           a picture of 1024 x 768 shown 60 times, through shared memory (0600, as GTK, Qt and Chromium make it)
 *                         and through the socket; says whether the shared one was allowed, and the time of each
 *   xlprobe shmfd         the same shared memory handed over as a file (MIT-SHM 1.2)
 *   xlprobe vt N          to the text console N, 2 s, and back to 1 (as sleep does)      (root)
 *   xlprobe master        would the kernel let this program take the graphics card over (DRM master)?
 *   GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/Xlib-xcb.h>
#include <X11/extensions/XShm.h>
#include <xcb/shm.h>
#include <errno.h>
#include <fcntl.h>
#include <linux/vt.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/ipc.h>
#include <sys/mman.h>
#include <sys/shm.h>
#include <time.h>
#include <unistd.h>
#define W 1024
#define H 768
static int bad; static int onerr(Display *d, XErrorEvent *e) { (void)d; bad = e->error_code; return 0; }
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
int main(int c, char **v) {
	const char *m = c > 1 ? v[1] : "shm";
	if (!strcmp(m, "vt")) {
		int n = c > 2 ? atoi(v[2]) : 2, f = open("/dev/tty0", O_RDWR | O_NOCTTY), a, b;
		a = ioctl(f, VT_ACTIVATE, n); a |= ioctl(f, VT_WAITACTIVE, n); sleep(2); b = ioctl(f, VT_ACTIVATE, 1); b |= ioctl(f, VT_WAITACTIVE, 1); sleep(1);
		struct vt_stat s; ioctl(f, VT_GETSTATE, &s); printf("VT there %d back %d now %d\n", a, b, s.v_active); return 0;
	}
	if (!strcmp(m, "master")) {
		int f = open("/dev/dri/card0", O_RDWR), r; if (f < 0) { printf("MASTER the card cannot be opened: %s\n", strerror(errno)); return 0; }
		r = ioctl(f, _IO('d', 0x1e), 0); printf("MASTER %s\n", r ? strerror(errno) : "TAKEN"); return 0;
	}
	Display *d = XOpenDisplay(":0"); if (!d) { printf("NODISPLAY\n"); return 1; }
	XSetErrorHandler(onerr); int s = DefaultScreen(d), i; double t;
	Window w = XCreateSimpleWindow(d, DefaultRootWindow(d), 0, 0, W, H, 0, 0, 0); XSetWindowAttributes o; o.override_redirect = 1; XChangeWindowAttributes(d, w, CWOverrideRedirect, &o);
	XMapRaised(d, w); XSync(d, 0); GC g = XCreateGC(d, w, 0, 0);
	XShmSegmentInfo si; memset(&si, 0, sizeof si); XImage *im = XShmCreateImage(d, DefaultVisual(d, s), DefaultDepth(d, s), ZPixmap, 0, &si, W, H); size_t z = (size_t)im->bytes_per_line * H; int ok = 1;
	if (!strcmp(m, "shmfd")) {
		int f = memfd_create("xl", MFD_CLOEXEC); if (ftruncate(f, z)) return 1; im->data = si.shmaddr = mmap(0, z, PROT_READ | PROT_WRITE, MAP_SHARED, f, 0);
		xcb_connection_t *x = XGetXCBConnection(d); si.shmseg = xcb_generate_id(x); xcb_generic_error_t *e = xcb_request_check(x, xcb_shm_attach_fd_checked(x, si.shmseg, f, 0)); ok = !e;
	} else {
		si.shmid = shmget(IPC_PRIVATE, z, IPC_CREAT | 0600); si.shmaddr = im->data = shmat(si.shmid, 0, 0); si.readOnly = 0;
		bad = 0; XShmAttach(d, &si); XSync(d, 0); ok = !bad; shmctl(si.shmid, IPC_RMID, 0);
	}
	memset(im->data, 0x55, z); double a = -1, b;
	if (ok) { t = now(); for (i = 0; i < 60; i++) { im->data[i] = i; XShmPutImage(d, w, g, im, 0, 0, 0, 0, W, H, 0); XSync(d, 0); } a = (now() - t) / 60; }
	t = now(); for (i = 0; i < 60; i++) { XPutImage(d, w, g, im, 0, 0, 0, 0, W, H); XSync(d, 0); } b = (now() - t) / 60;
	printf("%s %s uid %d: shared %.3f ms, through the socket %.3f ms a picture\n", !strcmp(m, "shmfd") ? "SHMFD" : "SHM", ok ? "allowed" : "REFUSED", (int)getuid(), a, b); return 0;
}
