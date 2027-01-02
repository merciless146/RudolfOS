/*
 * rudolf-display - shows the Rudolf OS X screen on the Linux framebuffer and
 * feeds keyboard, mouse, touchpad and touchscreen input into it.
 *
 * Xvfb renders the desktop into a memory-mapped XWD file (-fbdir). This
 * program copies changed bands of that image to /dev/fb0 about 60 times a
 * second, draws the current X cursor (via XFixes) on top, and turns evdev
 * events from /dev/input/event* into XTest events. It needs no GPU driver:
 * the firmware framebuffer (VESA/GOP via simpledrm) is enough.
 *
 *   rudolf-display --size          print "WIDTH HEIGHT" of /dev/fb0
 *   rudolf-display XWD-FILE        run (DISPLAY must point at the Xvfb)
 *   rudolf-display --input         run with a real X server (Xorg on the graphics card): only
 *                                  feed input and manage windows; Xorg draws screen and cursor
 *   rudolf-display --xsize         print "WIDTH HEIGHT" of the X screen
 *   rudolf-display --shot          write the X screen to stdout as a PPM image
 *   rudolf-display --modes         JSON: the screen modes and refresh rates of the monitor (Xorg)
 *   rudolf-display --clip-get      print the text on the clipboard (CLIPBOARD, shared by Chromium and Linux apps)
 *   rudolf-display --xcookie FILE  (1.5.9, plan 15.3) write a new X authorization file (a random MIT-MAGIC-COOKIE-1,
 *                                  root's only) for the X server's -auth: without it, X lets every program in
 *   rudolf-display --xallow USER... | --xdeny USER...   give the display to these local users or take it away
 *                                  (X's server-interpreted "localuser" access, checked by the socket's peer)
 *   rudolf-display --arrange | --monitors | --monitors-plan   (1.6.1 Part 1) several monitors, side by side: see "several monitors"
 *   rudolf-display --user XWD-FILE | --user --input    (1.6.5 Part 8) the same two, as the user rdisplay: see "not as root"
 *   rudolf-display --read NAME     (1.6.5) print one of its own files (/run/rudolf/display/NAME) for root's scripts, read with care
 *   rudolf-display --devices | --console text   (1.6.5, root) the input devices given to rdisplay again | the text console back
 *   rudolf-display --cards open|closed|free   (1.6.5, root) who may open the graphics cards' own nodes: rudolf-display-user.inc
 *   rudolf-display --xuser Xorg|Xvfb ARGS | --xback [all] | --xlog [say]   (1.6.5, root) the X server as the user rxorg; what it was
 *                                  given taken back; its log brought to where everybody reads it: rudolf-display-xuser.inc
 *   rudolf-display --mode WxH|auto HZ   set the monitor's mode of that size with the nearest refresh rate (Xorg);
 *                                  exit status 3 when the monitor has no mode of that size (the session then
 *                                  uses the software display, which scales)
 *
 * The software display scales too: when Xvfb was started at another size than the framebuffer (Settings >
 * Display > Resolution), the picture is scaled smoothly and keeps its shape (black bars fill the rest).
 * RUDOLF_FPS (30 or 60) sets how often the screen is updated.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <strings.h>
#include <ctype.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <poll.h>
#include <dirent.h>
#include <signal.h>
#include <time.h>
#include <stdarg.h>
#include <math.h>
#include <sys/mman.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <dlfcn.h>
#include <linux/fb.h>
#include <linux/input.h>
#include <linux/kd.h>
#include <X11/Xlib.h>
#include <X11/Xutil.h>
#include <X11/Xatom.h>
#include <X11/keysym.h>
#include <pwd.h>
#include <grp.h>
#include <ftw.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <sys/sysmacros.h>
#include <linux/capability.h>
#include "rrcompat.h"
#include "rudolf-dispfile.h"

/* XTest / XFixes prototypes (headers are not needed at run time) */
extern int XTestFakeKeyEvent(Display *, unsigned int, Bool, unsigned long);
extern int XTestFakeButtonEvent(Display *, unsigned int, Bool, unsigned long);
extern int XTestFakeMotionEvent(Display *, int, int, int, unsigned long);
extern int XTestFakeRelativeMotionEvent(Display *, int, int, unsigned long);
typedef struct {
	short x, y;
	unsigned short width, height;
	unsigned short xhot, yhot;
	unsigned long cursor_serial;
	unsigned long *pixels;
	Atom atom;
	const char *name;
} XFixesCursorImage;
extern XFixesCursorImage *XFixesGetCursorImage(Display *);
extern void XFixesSelectCursorInput(Display *, Window, unsigned long);
extern Bool XFixesQueryExtension(Display *, int *, int *);

static int fbfd = -1, fbw, fbh, fbbpp, fbstride, fbswap;
static uint8_t *fbmem;
static size_t fblen;
static const uint8_t *xpix;          /* Xvfb pixels */
static int xw, xh, xstride, xbpp;
static int MAINW, MAINH;   /* (1.6.1 Part 1: the main monitor's size, the apps' windows' screen; 0: the whole X screen) */
static uint8_t *shadow;              /* what the X image looked like, 32 bpp */
static Display *dpy;
static volatile int quit;
static int meta_down;
static void fit_windows(void);
static void wm_set(int game);
static void wm_cycle(void);
static void xf_mode_place(const char *mode);   /* (1.6.2 Part 29) */
static void xf_strut(const char *sb);

/* cursor */
static uint32_t *cimg; static int cw, ch, chx, chy;
static int curx = -1, cury = -1, drawn_x, drawn_y, drawn_w, drawn_h, cursor_drawn;
static double accel = 1.0, speed = 1.0;

/* scaling (software display): the X picture is shown in the rectangle sx0,sy0 sdw x sdh of the framebuffer,
   keeping its shape; the rest stays black. outb holds the scaled picture (framebuffer-sized). */
static int scaled, sx0, sy0, sdw, sdh;
static int *col_x, *row_y; static uint16_t *col_f, *row_f;
static uint32_t *outb; static uint8_t *srow_dirty;
/* where the X screen is on the physical panel, for touchscreens: the panel is pw x ph and shows the X screen
   in mx0,my0 mw x mh (the software display's scaling; Xorg shows it on the whole panel) */
static int pw, ph, mx0, my0, mw, mh;
static int frame_ms = 16;

static uint32_t be32(const uint8_t *p) { return (uint32_t)p[0] << 24 | p[1] << 16 | p[2] << 8 | p[3]; }

static void fb_open(void)
{
	struct fb_var_screeninfo v;
	struct fb_fix_screeninfo f;
	fbfd = open("/dev/fb0", O_RDWR);
	if (fbfd < 0) { perror("rudolf-display: /dev/fb0"); exit(2); }
	if (ioctl(fbfd, FBIOGET_VSCREENINFO, &v) || ioctl(fbfd, FBIOGET_FSCREENINFO, &f)) { perror("fb ioctl"); exit(2); }
	fbw = v.xres; fbh = v.yres; fbbpp = v.bits_per_pixel; fbstride = f.line_length;
	fbswap = fbbpp >= 24 && v.red.offset == 0;
	fblen = f.smem_len;
}

/* 1.6.0: the X screen's colour ramps (XRandR's gamma: the native desktop's Night light and High contrast, rudolf-native sets them
   for the whole screen as Xorg applies them on the graphics card): the software display applies them as it copies the picture */
static int gamma_on; static uint8_t glut[3][256];
/* write one pixel (0x00RRGGBB) to a framebuffer row pointer */
static inline void put_px(uint8_t *row, int x, uint32_t c)
{
	if (gamma_on) c = (uint32_t)glut[0][c >> 16 & 255] << 16 | (uint32_t)glut[1][c >> 8 & 255] << 8 | glut[2][c & 255];
	if (fbswap) c = (c & 0xFF00) | (c >> 16 & 0xFF) | (c & 0xFF) << 16;
	switch (fbbpp) {
	case 32: ((uint32_t *)row)[x] = c; break;
	case 24: row[x * 3] = c; row[x * 3 + 1] = c >> 8; row[x * 3 + 2] = c >> 16; break;
	case 16: ((uint16_t *)row)[x] = ((c >> 8) & 0xF800) | ((c >> 5) & 0x07E0) | ((c >> 3) & 0x1F); break;
	}
}

static void fb_row(int y, int x0, int x1, const uint32_t *src)
{
	if (y < 0 || y >= fbh) return;
	if (x1 > fbw) x1 = fbw;
	uint8_t *row = fbmem + (size_t)y * fbstride;
	if (fbbpp == 32 && !fbswap && !gamma_on) { memcpy(row + x0 * 4, src + x0, (x1 - x0) * 4); return; }
	for (int x = x0; x < x1; x++) put_px(row, x, src[x]);
}

/* what is on the screen without the cursor, in framebuffer coordinates */
static inline int bg_w(void) { return scaled ? fbw : xw < fbw ? xw : fbw; }
static inline int bg_h(void) { return scaled ? fbh : xh < fbh ? xh : fbh; }
static inline const uint32_t *bg_row(int y) { return scaled ? outb + (size_t)y * fbw : (const uint32_t *)(shadow + (size_t)y * xw * 4); }

static void restore_cursor_area(void)
{
	if (!cursor_drawn) return;
	int W = bg_w(), H = bg_h();
	for (int y = drawn_y; y < drawn_y + drawn_h; y++) {
		if (y < 0 || y >= H) continue;
		int x0 = drawn_x < 0 ? 0 : drawn_x, x1 = drawn_x + drawn_w > W ? W : drawn_x + drawn_w;
		if (x0 < x1) fb_row(y, x0, x1, bg_row(y));
	}
	cursor_drawn = 0;
}

static void draw_cursor(void)
{
	if (!cimg || curx < 0) return;
	/* the pointer's place on the framebuffer; the cursor image itself is not scaled, so it stays sharp */
	int px = scaled ? sx0 + (int)((long)curx * sdw / xw) : curx, py = scaled ? sy0 + (int)((long)cury * sdh / xh) : cury;
	int ox = px - chx, oy = py - chy, W = bg_w(), H = bg_h();
	for (int j = 0; j < ch; j++) {
		int y = oy + j;
		if (y < 0 || y >= H) continue;
		const uint32_t *srow = bg_row(y);
		uint8_t *frow = fbmem + (size_t)y * fbstride;
		for (int i = 0; i < cw; i++) {
			int x = ox + i;
			if (x < 0 || x >= W) continue;
			uint32_t p = cimg[j * cw + i], a = p >> 24;
			if (!a) continue;
			uint32_t b = srow[x];
			/* XFixes pixels are premultiplied ARGB */
			uint32_t r = ((p >> 16) & 255) + (((b >> 16) & 255) * (255 - a)) / 255;
			uint32_t g = ((p >> 8) & 255) + (((b >> 8) & 255) * (255 - a)) / 255;
			uint32_t bl = (p & 255) + ((b & 255) * (255 - a)) / 255;
			put_px(frow, x, (r > 255 ? 255 : r) << 16 | (g > 255 ? 255 : g) << 8 | (bl > 255 ? 255 : bl));
		}
	}
	drawn_x = ox; drawn_y = oy; drawn_w = cw; drawn_h = ch; cursor_drawn = 1;
}

static void fetch_cursor(void)
{
	XFixesCursorImage *ci = XFixesGetCursorImage(dpy);
	if (!ci) return;
	free(cimg);
	cw = ci->width; ch = ci->height; chx = ci->xhot; chy = ci->yhot;
	cimg = malloc(sizeof(uint32_t) * (cw * ch ? cw * ch : 1));
	for (int i = 0; i < cw * ch; i++) cimg[i] = (uint32_t)ci->pixels[i];
	XFree(ci);
}

/* the scaling tables: for each framebuffer column and row inside the picture, the X pixel to its left/above and
   the weight (0..256) of the next one */
static void scale_axis(int n, int src, int *pos, uint16_t *w)
{
	for (int i = 0; i < n; i++) {
		double f = (i + 0.5) * src / n - 0.5; if (f < 0) f = 0;
		int p = (int)f; if (p > src - 2) { p = src - 2; f = src - 1; }
		pos[i] = p; w[i] = (uint16_t)((f - p) * 256 + 0.5);
	}
}
static void scale_setup(void)
{
	scaled = (xw != fbw || xh != fbh) && xw >= 2 && xh >= 2;
	pw = xw; ph = xh; mx0 = my0 = 0; mw = xw; mh = xh;
	if (!scaled) return;
	if ((long)fbw * xh <= (long)fbh * xw) { sdw = fbw; sdh = (int)((long)fbw * xh / xw); } else { sdh = fbh; sdw = (int)((long)fbh * xw / xh); }
	sx0 = (fbw - sdw) / 2; sy0 = (fbh - sdh) / 2;
	pw = fbw; ph = fbh; mx0 = sx0; my0 = sy0; mw = sdw; mh = sdh;
	col_x = malloc(sizeof(int) * sdw); col_f = malloc(2 * sdw); row_y = malloc(sizeof(int) * sdh); row_f = malloc(2 * sdh);
	scale_axis(sdw, xw, col_x, col_f); scale_axis(sdh, xh, row_y, row_f);
	outb = calloc((size_t)fbw * fbh, 4); srow_dirty = calloc(xh, 1);
	for (int y = 0; y < fbh; y++) fb_row(y, 0, fbw, outb + (size_t)y * fbw);   /* black bars */
	fprintf(stderr, "rudolf-display: %dx%d shown at %dx%d+%d+%d on the %dx%d screen\n", xw, xh, sdw, sdh, sx0, sy0, fbw, fbh);
}
/* blend two pixels: w = 0 (all a) .. 256 (all b) */
static inline uint32_t mix(uint32_t a, uint32_t b, uint32_t w)
{
	uint32_t rb = ((a & 0xFF00FF) * (256 - w) + (b & 0xFF00FF) * w) >> 8 & 0xFF00FF;
	uint32_t g = ((a & 0x00FF00) * (256 - w) + (b & 0x00FF00) * w) >> 8 & 0x00FF00;
	return rb | g;
}
/* one framebuffer row of the scaled picture (bilinear) */
static void scale_row(int j)
{
	int y0 = row_y[j]; uint32_t wy = row_f[j];
	const uint32_t *a = (const uint32_t *)(shadow + (size_t)y0 * xw * 4), *b = (const uint32_t *)(shadow + (size_t)(y0 + 1) * xw * 4);
	uint32_t *o = outb + (size_t)(sy0 + j) * fbw + sx0;
	for (int i = 0; i < sdw; i++) {
		int x = col_x[i]; uint32_t wx = col_f[i];
		o[i] = mix(mix(a[x], a[x + 1], wx), mix(b[x], b[x + 1], wx), wy);
	}
}
static int sync_scaled(void)
{
	int changed = 0, band = 8;
	memset(srow_dirty, 0, xh);
	for (int y0 = 0; y0 < xh; y0 += band) {
		int y1 = y0 + band > xh ? xh : y0 + band, dirty = 0;
		for (int y = y0; y < y1 && !dirty; y++) if (memcmp(xpix + (size_t)y * xstride, shadow + (size_t)y * xw * 4, (size_t)xw * 4)) dirty = 1;
		if (!dirty) continue;
		changed = 1;
		for (int y = y0; y < y1; y++) { memcpy(shadow + (size_t)y * xw * 4, xpix + (size_t)y * xstride, (size_t)xw * 4); srow_dirty[y] = 1; }
	}
	if (!changed) return 0;
	int hit_cursor = 0;
	for (int j = 0; j < sdh; j++) {
		int y = row_y[j];
		if (!srow_dirty[y] && !srow_dirty[y + 1]) continue;
		scale_row(j);
		int fy = sy0 + j;
		fb_row(fy, sx0, sx0 + sdw, outb + (size_t)fy * fbw);
		if (cursor_drawn && fy >= drawn_y && fy < drawn_y + drawn_h) hit_cursor = 1;
	}
	if (hit_cursor) { cursor_drawn = 0; draw_cursor(); }
	return 1;
}

/* copy changed 8-line bands from the X image to the framebuffer */
/* (once a second: the first screen's ramps; a change draws the whole picture again) */
static void gamma_poll(void)
{
	int ev, er; if (!XRRQueryExtension(dpy, &ev, &er)) return;
	XRRScreenResources *r = XRRGetScreenResourcesCurrent(dpy, DefaultRootWindow(dpy)); if (!r) return;
	XRRCrtcGamma *g = r->ncrtc > 0 ? XRRGetCrtcGamma(dpy, r->crtcs[0]) : NULL; XRRFreeScreenResources(r);
	if (!g) return;
	/* 1.6.5: Xvfb never fills its ramps in: until somebody sets them (rudolf-native does as it starts, Chromium and Lite never) they are what was in its
	   memory, mostly zeros, and the whole screen was drawn black. Only ramps a screen can have count: each rising, to some light; else plain */
	int set = g->size >= 2;
	for (int c = 0; c < 3 && set; c++) { unsigned short *ramp = c == 0 ? g->red : c == 1 ? g->green : g->blue;
		if (ramp[g->size - 1] < 0x1000) set = 0;
		for (int i = 1; i < g->size && set; i++) if (ramp[i] < ramp[i - 1]) set = 0; }
	uint8_t nl[3][256]; int ident = 1;
	if (set) for (int c = 0; c < 3; c++) { unsigned short *ramp = c == 0 ? g->red : c == 1 ? g->green : g->blue;
		for (int i = 0; i < 256; i++) { int j = i * (g->size - 1) / 255; nl[c][i] = (uint8_t)(ramp[j] >> 8); if (abs(nl[c][i] - i) > 1) ident = 0; } }
	int sz = g->size; XRRFreeGamma(g);
	if (sz < 2) return;
	if (ident == !gamma_on && (ident || !memcmp(nl, glut, sizeof nl))) return;
	memcpy(glut, nl, sizeof nl); gamma_on = !ident;
	if (shadow) memset(shadow, 0xFF, (size_t)xw * xh * 4);   /* (every row again) */
}
static int sync_screen(void)
{
	if (scaled) return sync_scaled();
	int changed = 0, band = 8;
	int hh = xh < fbh ? xh : fbh, ww = xw < fbw ? xw : fbw;
	for (int y0 = 0; y0 < hh; y0 += band) {
		int y1 = y0 + band > hh ? hh : y0 + band, dirty = 0;
		for (int y = y0; y < y1 && !dirty; y++) {
			const uint8_t *s = xpix + (size_t)y * xstride;
			if (memcmp(s, shadow + (size_t)y * xw * 4, (size_t)xw * 4)) dirty = 1;
		}
		if (!dirty) continue;
		changed = 1;
		for (int y = y0; y < y1; y++) {
			memcpy(shadow + (size_t)y * xw * 4, xpix + (size_t)y * xstride, (size_t)xw * 4);
			fb_row(y, 0, ww, (uint32_t *)(shadow + (size_t)y * xw * 4));
		}
		if (cursor_drawn && drawn_y < y1 && drawn_y + drawn_h > y0) cursor_drawn = 0, draw_cursor();
	}
	return changed;
}

/* ------------------------------------------------------------ input */
/* Every keyboard, mouse, touchpad and touchscreen in /dev/input is read here and passed to X through XTest.
 * Touchpads (laptops): the finger moves the pointer (relative, with sub-pixel precision), a tap clicks (one
 * finger: left, two: right, three: middle), two fingers scroll both ways, a click on a clickpad is a right
 * click with two fingers down or in the pad's bottom-right corner, and taps and motion are ignored for a moment
 * after typing (palm rest). Settings come from /run/rudolf/pointer (written by rudolfd from Settings):
 *   speed accel tap natural typing      e.g. "1.000 1.000 1 0 1"
 * Game controllers are left to games. The devices found are listed in /run/rudolf/display/inputs for Settings. */
#define MAXDEV 32
struct dev {
	int fd; char path[64]; char name[96];
	int virt;   /* (1.6.5: made up by a program, not a device: only its media and hotkeys are taken, below) */
	int touchpad, touchscreen, buttonpad, kind, lid;   /* kind: 1 keyboard 2 mouse 3 touchpad 4 touchscreen 5 other 6 lid switch 7 controller (watched) */
	int absx_min, absx_max, absy_min, absy_max;
	int ax, ay, lastx, lasty, have_last, touching, fingers, maxf;
	long long touch_t; int moved, travel, clicked, pressed_btn;
	int scroll_x, scroll_y;
} devs[MAXDEV];
static int ndev;
static int tap_enabled = 1, natural_scroll = 0, typing_guard = 1;
static long long last_key_ms = -100000;
static double rem_x, rem_y;   /* fractions of a pixel not yet moved */

static long long now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
#define TESTBIT(b, a) ((a[(b) / 8] >> ((b) % 8)) & 1)

/* 1.6.5 (docs/plan-1.6.5.md Part 8): what this program writes, all in its own folder (rudolf-dispfile.h), each file whole at once */
static int dput(const char *name, const char *b, size_t n)
{
	char p[128], t[128]; snprintf(p, sizeof p, "%s/%s", DISP_DIR, name); snprintf(t, sizeof t, "%s/.%s.new", DISP_DIR, name);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) return -1;
	int ok = write(f, b, n) == (ssize_t)n; close(f);
	if (ok && !rename(t, p)) return 0;
	unlink(t); return -1;
}
#include "rudolf-display-fence.inc"
#include "rudolf-display-user.inc"
#include "rudolf-display-xuser.inc"

static void write_inputs(void)
{
	static const char *const K[] = {"", "keyboard", "mouse", "touchpad", "touchscreen", "other", "lid", "controller"};
	char b[MAXDEV * 128]; size_t o = 0;
	for (int i = 0; i < ndev; i++) if ((devs[i].kind >= 1 && devs[i].kind <= 4) || devs[i].kind == 7) o += snprintf(b + o, sizeof b - o, "%s|%s\n", K[devs[i].kind], devs[i].name);
	dput("inputs", b, o);
}

/* what an input device is, from what it can report */
static int classify(struct dev *v, const uint8_t *evb, const uint8_t *keyb, const uint8_t *relb, const uint8_t *absb, const uint8_t *prop)
{
	if (TESTBIT(EV_SW, evb) && v->lid) return 6;   /* 1.4.4: the lid switch */
	/* controllers: games read them; 1.5.1: watched only, so playing with one (a cloud game, a Linux game) counts as
	   input and the screen neither locks nor sleeps mid-game; nothing is passed on from them */
	if (TESTBIT(EV_KEY, evb) && (TESTBIT(BTN_GAMEPAD, keyb) || TESTBIT(BTN_JOYSTICK, keyb) || TESTBIT(BTN_TRIGGER_HAPPY1, keyb))) return 7;
	if (TESTBIT(EV_ABS, evb) && TESTBIT(ABS_X, absb) && TESTBIT(ABS_Y, absb)) {
		int finger = TESTBIT(EV_KEY, evb) && TESTBIT(BTN_TOOL_FINGER, keyb);
		int touch = TESTBIT(EV_KEY, evb) && (TESTBIT(BTN_TOUCH, keyb) || TESTBIT(BTN_LEFT, keyb) || TESTBIT(BTN_STYLUS, keyb));
		if (finger && !TESTBIT(INPUT_PROP_DIRECT, prop)) { v->touchpad = 1; v->buttonpad = TESTBIT(INPUT_PROP_BUTTONPAD, prop); return 3; }
		if (touch) { v->touchscreen = 1; return 4; }   /* touchscreens, pens, and absolute pointers such as QEMU's tablet */
		return 0;
	}
	if (TESTBIT(EV_REL, evb) && TESTBIT(REL_X, relb)) return 2;
	if (TESTBIT(EV_KEY, evb) && TESTBIT(KEY_A, keyb) && TESTBIT(KEY_Z, keyb)) return 1;
	if (TESTBIT(EV_KEY, evb)) return 5;   /* power button, media keys... */
	return 0;
}

/* 1.6.5: a device a program made up through /dev/uinput (Steam Input's controllers need it, so the signed-in account may open it) is not
   somebody at the keyboard: it is not let type, point, press the power button, shut the lid or use Ctrl+Alt+Del. Its keys below are still
   taken: a Bluetooth headset's buttons come this way (BlueZ's AVRCP), and some laptops' own hotkey drivers look the same from here
   (they name no parent device: HP's, for one). A controller made up so counts as input, as any controller does. A real keyboard,
   Bluetooth LE ones too (/dev/uhid, root's), is somewhere else in /sys. Not known: taken as real, so nobody is left without a keyboard */
static int made_up(const char *event)
{
	char p[96], t[600]; snprintf(p, sizeof p, "/sys/class/input/%s", event);
	ssize_t n = readlink(p, t, sizeof t - 1); if (n <= 0) return 0;
	t[n] = 0; return strstr(t, "/devices/virtual/input/") != NULL;
}
static int hotkey_only(int c)
{
	static const unsigned char K[] = { KEY_MUTE, KEY_VOLUMEDOWN, KEY_VOLUMEUP, KEY_CALC, KEY_PROG1, KEY_PROG2, KEY_WWW, KEY_COFFEE, KEY_MAIL, KEY_BOOKMARKS,
		KEY_COMPUTER, KEY_EJECTCD, KEY_EJECTCLOSECD, KEY_NEXTSONG, KEY_PLAYPAUSE, KEY_PREVIOUSSONG, KEY_STOPCD, KEY_RECORD, KEY_REWIND, KEY_CONFIG, KEY_HOMEPAGE,
		KEY_PLAYCD, KEY_PAUSECD, KEY_PROG3, KEY_PROG4, KEY_PLAY, KEY_FASTFORWARD, KEY_CAMERA, KEY_SEARCH, KEY_BRIGHTNESSDOWN, KEY_BRIGHTNESSUP,
		KEY_MEDIA, KEY_SWITCHVIDEOMODE, KEY_KBDILLUMTOGGLE, KEY_KBDILLUMDOWN, KEY_KBDILLUMUP, KEY_BATTERY, KEY_BLUETOOTH, KEY_WLAN, KEY_WWAN, KEY_RFKILL, KEY_MICMUTE };
	for (size_t i = 0; i < sizeof K; i++) if (K[i] == c) return 1;
	return 0;
}

static void scan_devices(void)
{
	DIR *d = opendir("/dev/input");
	struct dirent *e;
	int added = 0, no = 0; char nos[200] = "";
	if (!d) {
		/* (the folder was removed and made again, as the kernel does when the last device goes: the fence knows only the old one. The session starts it anew) */
		if (fence_files && errno == EACCES) { fprintf(stderr, "rudolf-display: /dev/input is another folder now: started again for it\n"); exit(4); }
		devices_seen(0, ""); return;
	}
	while ((e = readdir(d))) {
		if (strncmp(e->d_name, "event", 5)) continue;
		char p[64]; snprintf(p, sizeof p, "/dev/input/%s", e->d_name);
		int known = 0;
		for (int i = 0; i < ndev; i++) if (!strcmp(devs[i].path, p)) known = 1;
		if (known || ndev >= MAXDEV) continue;
		int fd = open(p, O_RDONLY | O_NONBLOCK | O_CLOEXEC);
		if (fd < 0) { if (errno == EACCES || errno == EPERM) { size_t l = strlen(nos); no++; snprintf(nos + l, sizeof nos - l, "%.20s\n", e->d_name); } continue; }
		uint8_t evb[EV_MAX / 8 + 1] = {0}, keyb[KEY_MAX / 8 + 1] = {0}, relb[REL_MAX / 8 + 1] = {0}, absb[ABS_MAX / 8 + 1] = {0}, prop[INPUT_PROP_MAX / 8 + 1] = {0};
		ioctl(fd, EVIOCGBIT(0, sizeof evb), evb);
		ioctl(fd, EVIOCGBIT(EV_KEY, sizeof keyb), keyb);
		ioctl(fd, EVIOCGBIT(EV_REL, sizeof relb), relb);
		ioctl(fd, EVIOCGBIT(EV_ABS, sizeof absb), absb);
		ioctl(fd, EVIOCGPROP(sizeof prop), prop);
		struct dev nd; memset(&nd, 0, sizeof nd); nd.virt = made_up(e->d_name);
		if (nd.virt && ndev >= MAXDEV / 2) { close(fd); continue; }   /* (made-up ones never take the places of real ones) */
		{ uint8_t swb[SW_MAX / 8 + 1] = {0}; ioctl(fd, EVIOCGBIT(EV_SW, sizeof swb), swb); nd.lid = !nd.virt && TESTBIT(EV_SW, evb) && TESTBIT(SW_LID, swb);
		  if (nd.lid) { dput("lid-switch", "", 0); } }
		nd.kind = classify(&nd, evb, keyb, relb, absb, prop);
		if (nd.virt && nd.kind && nd.kind != 7) { nd.kind = 5; nd.touchpad = nd.touchscreen = nd.buttonpad = 0; }   /* (its hotkeys only: handle_event) */
		if (!nd.kind) { close(fd); continue; }
		nd.fd = fd; strcpy(nd.path, p);
		ioctl(fd, EVIOCGNAME(sizeof nd.name - 1), nd.name);
		for (char *c = nd.name; *c; c++) if (*c == '|' || *c == '\n') *c = ' ';
		if (nd.touchpad || nd.touchscreen) {
			struct input_absinfo ax, ay;
			ioctl(fd, EVIOCGABS(ABS_X), &ax); ioctl(fd, EVIOCGABS(ABS_Y), &ay);
			nd.absx_min = ax.minimum; nd.absx_max = ax.maximum; nd.absy_min = ay.minimum; nd.absy_max = ay.maximum;
		}
		devs[ndev++] = nd; added = 1;
	}
	closedir(d);
	if (added) write_inputs();
	devices_seen(no, nos);
}

static void click_focus(void);
/* 1.5.2: a press on the window in front gives it the keyboard back (after a click on the taskbar took it) */
static void btn(int b, int down) { XTestFakeButtonEvent(dpy, b, down, CurrentTime); if (down && b <= 3) click_focus(); }
static void click(int b) { btn(b, 1); btn(b, 0); }

static void rel_move(double dx, double dy)
{
	double f = speed;
	double m = dx * dx + dy * dy;
	if (accel > 1.0 && m > 16) f *= accel;
	rem_x += dx * f; rem_y += dy * f;
	int ix = (int)rem_x, iy = (int)rem_y;   /* whole pixels now, the rest later: slow finger movement still moves */
	rem_x -= ix; rem_y -= iy;
	if (ix || iy) XTestFakeRelativeMotionEvent(dpy, ix, iy, CurrentTime);
}

static int typing_now(void) { return typing_guard && now_ms() - last_key_ms < 300; }

static void touchpad_key(struct dev *v, int c, int down)
{
	if (c == BTN_TOOL_FINGER || c == BTN_TOOL_DOUBLETAP || c == BTN_TOOL_TRIPLETAP || c == BTN_TOOL_QUADTAP) {
		int n = c == BTN_TOOL_FINGER ? 1 : c == BTN_TOOL_DOUBLETAP ? 2 : c == BTN_TOOL_TRIPLETAP ? 3 : 4;
		if (down) v->fingers = n; else if (v->fingers == n) v->fingers = n > 1 ? n - 1 : 0;
		if (v->fingers > v->maxf && v->touching) v->maxf = v->fingers;
		v->have_last = 0;   /* the reported position jumps when a finger is added or lifted */
		return;
	}
	if (c == BTN_TOUCH) {
		if (down) { v->touching = 1; v->touch_t = now_ms(); v->moved = 0; v->travel = 0; v->clicked = 0; v->have_last = 0; v->maxf = v->fingers > 0 ? v->fingers : 1; }
		else {
			v->touching = 0;
			if (tap_enabled && !v->moved && !v->clicked && now_ms() - v->touch_t < 220 && !typing_now())
				click(v->maxf >= 3 ? 2 : v->maxf == 2 ? 3 : 1);
			v->scroll_x = v->scroll_y = 0;
		}
		return;
	}
	if (c == BTN_LEFT || c == BTN_RIGHT || c == BTN_MIDDLE) {
		if (down) {
			int b = c == BTN_RIGHT ? 3 : c == BTN_MIDDLE ? 2 : 1;
			if (b == 1) {
				int rx = v->absx_max - v->absx_min, ry = v->absy_max - v->absy_min;
				int corner = v->buttonpad && rx > 0 && ry > 0 && v->ax > v->absx_min + rx * 3 / 5 && v->ay > v->absy_min + ry * 4 / 5;
				if (v->fingers >= 2 || corner) b = 3;
			}
			v->pressed_btn = b; v->clicked = 1; btn(b, 1);
		} else if (v->pressed_btn) { btn(v->pressed_btn, 0); v->pressed_btn = 0; }
	}
}

static void touchpad_frame(struct dev *v)
{
	if (!v->touching) return;
	if (v->have_last) {
		int dx = v->ax - v->lastx, dy = v->ay - v->lasty;
		int rx = v->absx_max - v->absx_min; if (rx <= 0) rx = 1000;
		v->travel += abs(dx) + abs(dy);
		if (v->travel > rx / 60 + 2) v->moved = 1;   /* a tap may wobble a little; more than that is a movement */
		if (!typing_now()) {
			if (v->fingers >= 2) {
				int step = rx / 25 + 1, dir = natural_scroll ? -1 : 1;
				v->scroll_y += dy * dir; v->scroll_x += dx * dir;
				while (v->scroll_y > step) { click(5); v->scroll_y -= step; }
				while (v->scroll_y < -step) { click(4); v->scroll_y += step; }
				while (v->scroll_x > step) { click(7); v->scroll_x -= step; }
				while (v->scroll_x < -step) { click(6); v->scroll_x += step; }
			} else if (!v->pressed_btn || v->fingers == 1) {
				double k = 1.4 * xw / rx;   /* a full pad width is about 1.4 screen widths */
				rel_move(dx * k, dy * k);
			}
		}
	}
	v->lastx = v->ax; v->lasty = v->ay; v->have_last = 1;
}

/* Chromium keeps some shortcuts for itself and acts on them before the page sees them: Ctrl+W and Ctrl+F4 close
   the desktop's window (the desktop starts again, open windows are lost), Ctrl+Q quits Chromium, Ctrl+T and Ctrl+N
   open browser windows over the desktop. While the desktop's Chromium window (class RudolfDesktop) has the
   keyboard, those keys arrive as F20 (W, F4), F21 (T), F22 (N) and F23 (Q), still with Ctrl held (and Alt+F4 as Alt+F20); the desktop and
   Oracle's real tabs read Ctrl+F20 as Ctrl+W and so on (shell26.js: DESK_SUB). Linux apps and the browser window
   for sign-in sites get the keys unchanged. (1.6.0: Oracle's Tor windows, class RudolfTor, as the desktop.) */
static int mod_ctrl, mod_alt, shift_down;
static unsigned char key_sub[256];
static int desk_focused(void)
{
	static long long at; static int was;
	long long t = now_ms();
	if (t - at < 250) return was;
	at = t; was = 0;
	Window w = None, r, p, *ch; int rv; unsigned n;
	XGetInputFocus(dpy, &w, &rv);
	for (int i = 0; i < 12 && w != None && w != PointerRoot; i++) {
		XClassHint h = {0};
		if (XGetClassHint(dpy, w, &h)) {
			/* the session starts it with --class=RudolfDesktop; 1.6.0 (plan Part 15): and Oracle's Tor windows on Standard
			   (--class=RudolfTor, the desktop page in one-app mode, which reads the keys as the desktop does): Ctrl+W
			   closed the whole Tor window instead of its tab, Ctrl+T and Ctrl+N opened Chromium's own windows */
			was = h.res_class && (!strcmp(h.res_class, "RudolfDesktop") || !strcmp(h.res_class, "RudolfTor"));
			if (h.res_name) XFree(h.res_name);
			if (h.res_class) XFree(h.res_class);
			return was;
		}
		if (!XQueryTree(dpy, w, &r, &p, &ch, &n)) break;
		if (ch) XFree(ch);
		if (p == r) break;
		w = p;
	}
	return was;
}
static int desk_key(int c, int down)
{
	if (c == KEY_LEFTCTRL || c == KEY_RIGHTCTRL) mod_ctrl = down ? mod_ctrl | (c == KEY_LEFTCTRL ? 1 : 2) : mod_ctrl & ~(c == KEY_LEFTCTRL ? 1 : 2);
	if (c == KEY_LEFTALT || c == KEY_RIGHTALT) mod_alt = down ? mod_alt | (c == KEY_LEFTALT ? 1 : 2) : mod_alt & ~(c == KEY_LEFTALT ? 1 : 2);
	if (c >= 256) return c;
	if (!down) { int s = key_sub[c]; key_sub[c] = 0; return s ? s : c; }
	int s = 0;
	if (mod_ctrl && !mod_alt) switch (c) {
	case KEY_W: case KEY_F4: s = KEY_F20; break;
	case KEY_T: s = KEY_F21; break;
	case KEY_N: s = KEY_F22; break;
	case KEY_Q: s = KEY_F23; break;
	}
	/* 1.5.6: Alt+F4 too (Chromium closed the desktop's window on it: the Vivobook went back to the sign-in screen with
	   a game open). It arrives as Alt+F20, which the desktop reads as Alt+F4: close the window in front */
	if (mod_alt && !mod_ctrl && c == KEY_F4) s = KEY_F20;
	if (s && desk_focused()) { key_sub[c] = s; return s; }
	return c;
}

/* 1.4.4: the volume and brightness keys run /usr/lib/rudolf/hotkey (the sound server's volume, the backlight, an
   indicator in the desktop) instead of going to the X server: the same whether the desktop, a game or a Linux app is
   in front, and nothing acts on them twice. 1.6.5: rudolfd runs it, asked for by its number (rudolf-display-user.inc: ask) */
static int hotkey_key(int c, int value)
{
	static long long last;
	int k;
	switch (c) {
	case KEY_MUTE: k = DK_MUTE; break;
	case KEY_VOLUMEDOWN: k = DK_VOLDOWN; break;
	case KEY_VOLUMEUP: k = DK_VOLUP; break;
	case KEY_MICMUTE: k = DK_MIC; break;
	case KEY_BRIGHTNESSDOWN: k = DK_BRDOWN; break;
	case KEY_BRIGHTNESSUP: k = DK_BRUP; break;
	default: return 0;
	}
	/* a press runs it; held down, the keyboard's repeats do too, at most every 120 ms (not mute: it would flicker) */
	long long t = now_ms();
	if (value == 1 || (value == 2 && k != DK_MUTE && k != DK_MIC && t - last >= 120)) { last = t; ask(k); }
	return 1;
}
/* 1.4.4: when the last input came (any key, movement or touch, from any device, also in games), for rudolfd's idle
   time (the screen saver must not start during a game the desktop page cannot see being played): written at most
   once a second, as CLOCK_MONOTONIC milliseconds */
/* 1.4.4 (System Settings › Power and battery): the screen turns off after the minutes /usr/lib/rudolf/power wrote to
   /run/rudolf/power-now for the power source in use, and on with any input: the backlight off (laptops), DPMS off on
   Xorg (libXext, if there), the framebuffer blanked on the software display */
static long long last_in_ms;
static int blanked, input_only_g;
static void backlights(const char *v) { DIR *d = opendir("/sys/class/backlight"); struct dirent *e; if (!d) return;
	while ((e = readdir(d))) { if (e->d_name[0] == '.') continue; char p[300]; snprintf(p, sizeof p, "/sys/class/backlight/%s/bl_power", e->d_name); int f = open(p, O_WRONLY); if (f >= 0) { if (write(f, v, strlen(v)) < 0) {} close(f); } }
	closedir(d); }
static void dpms(int off)
{
	static void *h; static int (*force)(Display *, unsigned short); static int (*enable)(Display *); static int tried;
	if (!tried) { tried = 1; h = dlopen("libXext.so.6", RTLD_NOW); if (h) { force = (int (*)(Display *, unsigned short))dlsym(h, "DPMSForceLevel"); enable = (int (*)(Display *))dlsym(h, "DPMSEnable"); } }
	if (!force || !dpy) return;
	if (enable) enable(dpy);
	force(dpy, off ? 3 : 0); XFlush(dpy);   /* DPMSModeOff : DPMSModeOn */
}
/* 1.6.0 (plan Part 11): an app holds the screen on (rudolf-portal's files in /run/rudolf/inhibit with the idle flag,
   its owner's, its portal running), as rudolfd's inhibit_scan reads them */
static int idle_held(void)
{
	DIR *d = opendir("/run/rudolf/inhibit"); struct dirent *e; int n = 0;
	while (d && (e = readdir(d))) {
		unsigned uid, ck; long pid; char x; if (sscanf(e->d_name, "%u-%ld-%u%c", &uid, &pid, &ck, &x) != 3 || pid <= 1) continue;
		char f[400], pp[64], comm[32] = "", l[300]; struct stat st; snprintf(f, sizeof f, "/run/rudolf/inhibit/%s", e->d_name);
		if (lstat(f, &st) || !S_ISREG(st.st_mode) || st.st_uid != uid) continue;
		snprintf(pp, sizeof pp, "/proc/%ld/comm", pid); FILE *c = fopen(pp, "r"); if (c) { if (!fgets(comm, sizeof comm, c)) comm[0] = 0; fclose(c); }
		if (strncmp(comm, "rudolf-portal", 13) || stat(pp, &st) || st.st_uid != uid) continue;
		/* (1.6.5: its owner could put a pipe there after the look above, and this would have waited for it with every key) */
		int gf = open(f, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); if (gf < 0) continue;
		if (fstat(gf, &st) || !S_ISREG(st.st_mode)) { close(gf); continue; }
		FILE *g = fdopen(gf, "r"); if (!g) { close(gf); continue; }
		while (fgets(l, sizeof l, g)) if (!strncmp(l, "flags=", 6) && (strtoul(l + 6, NULL, 10) & 8)) n++;
		fclose(g);
	}
	if (d) closedir(d);
	return n;
}
static void screen_blank(int off)
{
	if (off == blanked) return;
	blanked = off;
	backlights(off ? "4" : "0");
	if (input_only_g) dpms(off); else if (fbfd >= 0) ioctl(fbfd, FBIOBLANK, off ? FB_BLANK_POWERDOWN : FB_BLANK_UNBLANK);
	dput("screen-off", off ? "1\n" : "0\n", 2);
}
static int power_now_int(const char *key)
{
	FILE *f = fopen("/run/rudolf/power-now", "r"); char l[80]; int v = -1; size_t n = strlen(key);
	if (!f) return -1;
	while (fgets(l, sizeof l, f)) if (!strncmp(l, key, n) && l[n] == '=') v = atoi(l + n + 1);
	fclose(f); return v;
}
static int power_now_is(const char *key, const char *val)
{
	FILE *f = fopen("/run/rudolf/power-now", "r"); char l[80], want[80]; int r = 0;
	if (!f) return 0;
	snprintf(want, sizeof want, "%s=%s\n", key, val);
	while (fgets(l, sizeof l, f)) if (!strcmp(l, want)) r = 1;
	fclose(f); return r;
}
/* the charger: plugged in or not (any Mains or USB supply online); -1 without one */
static int ac_online(void)
{
	DIR *d = opendir("/sys/class/power_supply"); struct dirent *e; int r = -1;
	if (!d) return -1;
	while ((e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		char p[300], t[32] = ""; snprintf(p, sizeof p, "/sys/class/power_supply/%s/type", e->d_name);
		FILE *f = fopen(p, "r"); if (!f) continue; if (!fgets(t, sizeof t, f)) t[0] = 0; fclose(f);
		if (strncmp(t, "Mains", 5) && strncmp(t, "USB", 3)) continue;
		snprintf(p, sizeof p, "/sys/class/power_supply/%s/online", e->d_name);
		f = fopen(p, "r"); if (!f) continue; int o = 0; if (fscanf(f, "%d", &o) != 1) o = 0; fclose(f);
		if (r < 0) r = 0; if (o) r = 1;
	}
	closedir(d); return r;
}
static void power_tick(long long t)
{
	static long long last_ac, last_apply; static int ac = -2;
	if (t - last_ac >= 2000) {
		last_ac = t; int a = ac_online();
		if (ac != -2 && a != ac) { ask(DK_POWER); last_apply = t; }
		ac = a;
	}
	/* on battery, once a minute: battery saver goes on by itself at its level */
	if (ac == 0 && t - last_apply >= 60000) { last_apply = t; ask(DK_POWER); }
	static long long last_read; static int mins = -1, held;
	if (t - last_read >= 1000) { last_read = t; mins = power_now_int("screen"); held = idle_held(); }
	/* (1.6.0, plan Part 11: not while an app asks to keep the screen on: a video, a game, a call) */
	if (!blanked && !held && mins > 0 && last_in_ms && t - last_in_ms >= mins * 60000LL) screen_blank(1);
}
static void mark_input(void)
{
	static long long wrote;
	long long t = now_ms();
	last_in_ms = t;
	if (blanked) screen_blank(0);
	if (t - wrote < 1000) return;
	wrote = t;
	char b[32]; dput("input-ms", b, snprintf(b, sizeof b, "%lld\n", t));
}

static void handle_event(struct dev *v, struct input_event *e)
{
	if (v->virt && v->kind != 7 && (e->type != EV_KEY || !hotkey_only(e->code))) return;   /* (1.6.5: made_up) */
	if (e->type == EV_SW && e->code == SW_LID) {   /* 1.4.4: /usr/lib/rudolf/power acts on it (sleep), or the screen goes off here */
		ask(e->value ? DK_LIDSHUT : DK_LIDOPEN);
		if (e->value && power_now_is("lid", "screen")) screen_blank(1);
		if (!e->value) mark_input();
		return;
	}
	if (v->kind == 7) { if ((e->type == EV_KEY && e->value == 1) || e->type == EV_ABS) mark_input(); return; }   /* (a controller: only counted) */
	if (e->type == EV_KEY || e->type == EV_REL || e->type == EV_ABS) mark_input();
	if (e->type == EV_KEY) {
		int c = e->code, down = e->value != 0;
		if (hotkey_key(c, e->value)) return;
		if (e->value == 2) return; /* autorepeat: X repeats by itself */
		if (v->touchpad) { touchpad_key(v, c, down); return; }
		if (c == KEY_LEFTMETA || c == KEY_RIGHTMETA) meta_down = down;
		if (c == KEY_ESC && meta_down) {
			if (down) { wm_set(0); fit_windows(); }
			return; /* not passed on, so the game does not also see Esc */
		}
		if (c == KEY_TAB && meta_down) {
			if (down) { wm_cycle(); fit_windows(); }
			return;
		}
		/* 1.5.7: Ctrl+Alt+Del and Ctrl+Shift+Esc open Task Manager, also with an app or a game in front: the desktop
		   comes forward, its processes get the processor and the disk first (desktop-priority on, until Task Manager
		   closes), and "taskmgr" goes to the desktop through rudolfd's events (it opens Task Manager above every
		   window). The key itself (Delete, Esc) is not passed on. */
		if (c == KEY_LEFTSHIFT || c == KEY_RIGHTSHIFT) shift_down = down;
		if ((c == KEY_DELETE && mod_ctrl && mod_alt) || (c == KEY_ESC && mod_ctrl && shift_down && !mod_alt)) {
			if (down) { ask(DK_TASKMGR); wm_set(0); fit_windows(); }
			return;
		}
		/* 1.5.8: Ctrl+Alt+Backspace: the safe desktop now, when the desktop shows nothing or keeps restarting: the
		   standard engine and no shell (desktop-safe), and the desktop started again. Read here, before X, so it works
		   whatever the desktop is doing; held for a second (it acts when Backspace is let go), so a slip of the fingers does not restart the desktop. */
		if (c == KEY_BACKSPACE && mod_ctrl && mod_alt) {
			static long long held = 0;
			if (down) held = now_ms();
			else { if (held && now_ms() - held >= 1000) ask(DK_SAFE); held = 0; }
			return;
		}
		if (c == KEY_POWER && down) { ask(DK_BUTTON); return; }   /* 1.4.4: Power and battery's choice (ask, sleep, shut down), through /usr/lib/rudolf/power */
		if (v->touchscreen) {
			if (c == BTN_TOUCH) { btn(1, down); return; }
			if (c == BTN_TOOL_FINGER || c == BTN_TOOL_DOUBLETAP || c == BTN_TOOL_TRIPLETAP || c == BTN_TOOL_PEN || c == BTN_TOOL_RUBBER) return;
		}
		switch (c) {
		case BTN_LEFT: btn(1, down); return;
		case BTN_RIGHT: btn(3, down); return;
		case BTN_MIDDLE: btn(2, down); return;
		case BTN_SIDE: case BTN_BACK: btn(8, down); return;
		case BTN_EXTRA: case BTN_FORWARD: btn(9, down); return;
		}
		if (c < 256) {
			if (down && v->kind == 1 && c != KEY_LEFTCTRL && c != KEY_RIGHTCTRL && c != KEY_LEFTSHIFT && c != KEY_RIGHTSHIFT && c != KEY_LEFTALT && c != KEY_RIGHTALT && c != KEY_LEFTMETA && c != KEY_RIGHTMETA)
				last_key_ms = now_ms();
			XTestFakeKeyEvent(dpy, desk_key(c, down) + 8, down, CurrentTime);
		}
	} else if (e->type == EV_REL) {
		if (e->code == REL_X) rel_move(e->value, 0);
		else if (e->code == REL_Y) rel_move(0, e->value);
		else if (e->code == REL_WHEEL) { for (int i = 0; i < abs(e->value); i++) click(e->value > 0 ? 4 : 5); }
		else if (e->code == REL_HWHEEL) { for (int i = 0; i < abs(e->value); i++) click(e->value > 0 ? 7 : 6); }
	} else if (e->type == EV_ABS) {
		if (e->code == ABS_X) v->ax = e->value;
		else if (e->code == ABS_Y) v->ay = e->value;
	} else if (e->type == EV_SYN && e->code == SYN_REPORT) {
		if (v->touchscreen) {
			int rx = v->absx_max - v->absx_min, ry = v->absy_max - v->absy_min;
			if (rx > 0 && ry > 0) {
				/* the touch's place on the panel, then on the X screen (the panel may show it scaled, with bars) */
				/* (1.6.1 Part 1: with several monitors, the built-in touchscreen is the main monitor's) */
				int tw = MAINW > 0 && MAINW <= xw ? MAINW : xw, th = MAINH > 0 && MAINH <= xh ? MAINH : xh;
				long px = (long)(v->ax - v->absx_min) * (pw > 0 ? pw : tw) / rx, py = (long)(v->ay - v->absy_min) * (ph > 0 ? ph : th) / ry;
				long X = mw > 0 ? (px - mx0) * xw / mw : px, Y = mh > 0 ? (py - my0) * xh / mh : py;
				if (X < 0) X = 0; if (X >= xw) X = xw - 1; if (Y < 0) Y = 0; if (Y >= xh) Y = xh - 1;
				XTestFakeMotionEvent(dpy, -1, (int)X, (int)Y, CurrentTime);
			}
		} else if (v->touchpad) touchpad_frame(v);
		XFlush(dpy);
	}
}

/* Xorg shows the X screen on the whole panel; the software display may scale it (scale_setup) */
static void read_map(void) { if (!scaled) { pw = xw; ph = xh; mx0 = my0 = 0; mw = xw; mh = xh; } }

static void read_settings(void)
{
	read_map();
	FILE *f = fopen("/run/rudolf/pointer", "r");
	if (!f) return;
	double s = 1, a = 1; int tap = 1, nat = 0, typ = 1;
	int n = fscanf(f, "%lf %lf %d %d %d", &s, &a, &tap, &nat, &typ);
	if (n >= 2 && s > 0.1 && s < 10) { speed = s; accel = a; }
	if (n >= 5) { tap_enabled = tap != 0; natural_scroll = nat != 0; typing_guard = typ != 0; }
	fclose(f);
}

static void on_sig(int s) { (void)s; quit = 1; }

/* There is no separate window manager; this program acts as a minimal one.
 *  - Chromium with --class=RudolfDesktop is the Rudolf OS desktop, kept exactly full-screen.
 *  - Every other top-level window is an app window: Linux apps (Flatpak), the browser window for
 *    sign-in sites (--class=RudolfWeb) and games such as Sober. One of them, or the desktop, is shown.
 *    Apps and the browser window leave the desktop's taskbar visible (/run/rudolf/strut); games cover
 *    the whole screen. Dialogs (WM_TRANSIENT_FOR) are centred above their window.
 *  - 1.6.5: this program's own files are in /run/rudolf/display (rudolf-dispfile.h), which only it writes: "wm" below is what is
 *    shown now, there; what the desktop asks to be shown, in the same words, is root's /run/rudolf/wm-ask (rudolfd's wm_put), taken
 *    over here and marked in "wm-seen". wmcmd, strut, pointer and power-now are root's, in /run/rudolf, and only read.
 *  - /run/rudolf/wm says what to show: "desktop", "win <hex window id>", or the older "game" / "web"
 *    (the topmost game or browser window). rudolfd writes it when the desktop asks; a new app window
 *    is shown by itself; Super+Esc goes to the desktop and Super+Tab steps through the windows; (1.5.7) Ctrl+Alt+Del
 *    and Ctrl+Shift+Esc go to the desktop and open Task Manager, with the desktop's processes put first.
 *  - /run/rudolf/windows lists the app windows (id, browser?, class, instance, full screen? (1) and its own bar? (2), title) for the taskbar;
 *    /run/rudolf/wmcmd "close <hex>" asks a window to close (WM_DELETE_WINDOW, as a close button does); "kill <hex>"
 *    (1.5.6) ends the program behind it.
 *  - 1.5.2: what window managers do for Windows games (Wine) and others: a window shown gets WM_TAKE_FOCUS as well as
 *    the keyboard (Wine counts a window as active only then: before, a Windows game got the arrow keys but not the
 *    letters it reads through DirectInput); _NET_WM_STATE requests (full screen and the rest) are carried out, and
 *    a full-screen window covers the whole screen, taskbar too, as games do; mapped windows get WM_STATE.
 * Pop-ups and menus (override-redirect) are left alone.
 * 1.5.9: none of this while /run/rudolf/wm-native exists (the native desktop engine is the window manager). */
static int wm_strut_top, wm_strut_bottom;
static disp_key wm_k = {-2, 0}, ask_k = {-1, 0}, cmd_k = {-1, 0}, strut_k = {-1, 0};
#define WM_ASK DISP_RUN "/wm-ask"
#define WM_CMD DISP_RUN "/wmcmd"
#define WM_STRUT DISP_RUN "/strut"
static char wm_mode[48] = "desktop";

static int class_has(Window w, const char *a, const char *b)
{
	XClassHint ch = {0};
	int r = 0;
	if (XGetClassHint(dpy, w, &ch)) {
		r = (ch.res_class && (strcasestr(ch.res_class, a) || (b && strcasestr(ch.res_class, b)))) || (ch.res_name && (strcasestr(ch.res_name, a) || (b && strcasestr(ch.res_name, b))));
		if (ch.res_name) XFree(ch.res_name);
		if (ch.res_class) XFree(ch.res_class);
	}
	return r;
}
static int is_web(Window w) { return class_has(w, "rudolfweb", NULL); }
static Atom A_PROTO, A_TAKE, A_NSTATE, A_FULL, A_WMSTATE;
static void wm_atoms(void)
{
	if (A_PROTO) return;
	A_PROTO = XInternAtom(dpy, "WM_PROTOCOLS", False); A_TAKE = XInternAtom(dpy, "WM_TAKE_FOCUS", False);
	A_NSTATE = XInternAtom(dpy, "_NET_WM_STATE", False); A_FULL = XInternAtom(dpy, "_NET_WM_STATE_FULLSCREEN", False);
	A_WMSTATE = XInternAtom(dpy, "WM_STATE", False);
}
/* the window's _NET_WM_STATE atoms (at most 32) */
static int net_state(Window w, Atom *out)
{
	Atom type; int fmt; unsigned long cnt = 0, after; unsigned char *d = NULL; int n = 0;
	wm_atoms();
	if (XGetWindowProperty(dpy, w, A_NSTATE, 0, 32, False, XA_ATOM, &type, &fmt, &cnt, &after, &d) == Success && d && type == XA_ATOM && fmt == 32)
		for (unsigned long i = 0; i < cnt && n < 32; i++) out[n++] = ((Atom *)d)[i];
	if (d) XFree(d);
	return n;
}
static int is_fullscreen(Window w) { Atom a[32]; int n = net_state(w, a); for (int i = 0; i < n; i++) if (a[i] == A_FULL) return 1; return 0; }
static int is_game(Window w) { return class_has(w, "sober", "roblox") || is_fullscreen(w); }
/* no frame asked for (_MOTIF_WM_HINTS with decorations 0): Wine's borderless windows, most games' */
static int borderless(Window w)
{
	Atom m = XInternAtom(dpy, "_MOTIF_WM_HINTS", False), type; int fmt; unsigned long cnt = 0, after; unsigned char *d = NULL; int r = 0;
	if (XGetWindowProperty(dpy, w, m, 0, 5, False, AnyPropertyType, &type, &fmt, &cnt, &after, &d) == Success && d && fmt == 32 && cnt >= 3)
		r = (((long *)d)[0] & 2) && ((long *)d)[2] == 0;   /* MWM_HINTS_DECORATIONS set, no decorations */
	if (d) XFree(d);
	return r;
}
/* a _NET_WM_STATE request (a client message to the root window): 0 remove, 1 add, 2 toggle */
static void net_state_request(Window w, long action, Atom p1, Atom p2)
{
	Atom a[34]; int n = net_state(w, a);
	Atom want[2] = {p1, p2};
	for (int k = 0; k < 2; k++) {
		if (!want[k]) continue;
		int at = -1; for (int i = 0; i < n; i++) if (a[i] == want[k]) at = i;
		int add = action == 1 || (action == 2 && at < 0);
		if (add && at < 0 && n < 32) a[n++] = want[k];
		if (!add && at >= 0) a[at] = a[--n];
	}
	XChangeProperty(dpy, w, A_NSTATE, XA_ATOM, 32, PropModeReplace, (unsigned char *)a, n);
}
static int has_protocol(Window w, Atom p)
{
	Atom *list = NULL; int n = 0, r = 0;
	if (XGetWMProtocols(dpy, w, &list, &n)) { for (int i = 0; i < n; i++) if (list[i] == p) r = 1; XFree(list); }
	return r;
}
/* a server timestamp (WM_TAKE_FOCUS should carry a real one): a zero-length change to a window of our own */
static Time server_time(void)
{
	static Window tw;
	if (!tw) { tw = XCreateSimpleWindow(dpy, DefaultRootWindow(dpy), -10, -10, 1, 1, 0, 0, 0); XSelectInput(dpy, tw, PropertyChangeMask); }
	XChangeProperty(dpy, tw, XA_WM_NAME, XA_STRING, 8, PropModeAppend, (unsigned char *)"", 0);
	XEvent e; XWindowEvent(dpy, tw, PropertyChangeMask, &e);
	return e.xproperty.time;
}
/* the keyboard to a window, as a window manager gives it (ICCCM 4.1.7): XSetInputFocus unless it says it takes no
   input, and WM_TAKE_FOCUS when it asks for it */
static void give_focus(Window w)
{
	wm_atoms();
	Time t = server_time();
	XWMHints *h = XGetWMHints(dpy, w); int input = !h || !(h->flags & InputHint) || h->input; if (h) XFree(h);
	if (input) XSetInputFocus(dpy, w, RevertToPointerRoot, t);
	if (has_protocol(w, A_TAKE)) {
		XEvent e = {0}; e.xclient.type = ClientMessage; e.xclient.window = w; e.xclient.message_type = A_PROTO; e.xclient.format = 32;
		e.xclient.data.l[0] = A_TAKE; e.xclient.data.l[1] = t; XSendEvent(dpy, w, False, NoEventMask, &e);
	}
}
/* ICCCM: a window manager puts WM_STATE (NormalState) on the windows it shows */
static void set_wm_state(Window w)
{
	Atom type; int fmt; unsigned long cnt = 0, after; unsigned char *d = NULL;
	wm_atoms();
	if (XGetWindowProperty(dpy, w, A_WMSTATE, 0, 2, False, A_WMSTATE, &type, &fmt, &cnt, &after, &d) == Success && d && cnt) { XFree(d); return; }
	if (d) XFree(d);
	long v[2] = {NormalState, None}; XChangeProperty(dpy, w, A_WMSTATE, A_WMSTATE, 32, PropModeReplace, (unsigned char *)v, 2);
}

/* (which of the desktop's asks is done: rudolfd's wm_now takes the ask itself for what is shown until then) */
static void wm_seen(void) { char b[64]; dput("wm-seen", b, snprintf(b, sizeof b, "%lld.%llu\n", ask_k.t, ask_k.i)); }
static void wm_state(const char *mode)
{
	char b[64]; snprintf(wm_mode, sizeof wm_mode, "%s", mode);
	if (!dput("wm", b, snprintf(b, sizeof b, "%s\n", wm_mode))) wm_k = disp_keyof(DISP_DIR "/wm");
}
static void wm_write(const char *mode)
{
	char m[48]; snprintf(m, sizeof m, "%s", mode); wm_state(m);
	/* (an ask not read yet is older than this: the last one to say it decides, as when both wrote one file) */
	disp_key k = disp_keyof(WM_ASK); if (!disp_same(k, ask_k)) { ask_k = k; wm_seen(); }
}
static void wm_set(int game) { if (!game) wm_write("desktop"); }
static char wm_last_class[128];
/* 1.5.7: the shown window's class is kept at once, so a window that an app replaces right after it appeared (Chromium's
   browser window, as it starts in Lite: on the Vivobook its window went and the desktop came back over YouTube) is
   followed to the app's next window instead of falling back to the desktop */
static void wm_show(Window w)
{
	char b[40]; snprintf(b, sizeof b, "win %lx", (unsigned long)w); wm_write(b);
	XClassHint ch = {0}; if (XGetClassHint(dpy, w, &ch)) { if (ch.res_class) snprintf(wm_last_class, sizeof wm_last_class, "%s", ch.res_class); if (ch.res_name) XFree(ch.res_name); if (ch.res_class) XFree(ch.res_class); }
}
/* true when what is to be shown, a command or the taskbar's strip changed since we last looked (checked often, so switching is quick) */
static int wm_changed(void) { return !disp_same(disp_keyof(WM_ASK), ask_k) || !disp_same(disp_keyof(DISP_DIR "/wm"), wm_k) || !disp_same(disp_keyof(WM_CMD), cmd_k) || !disp_same(disp_keyof(WM_STRUT), strut_k); }
/* started again: what was shown, unless the desktop has asked for something since; an old command is not done again */
static void wm_begin(void)
{
	cmd_k = disp_keyof(WM_CMD);
	char *s = disp_slurp("wm-seen"), b[64]; disp_key k = disp_keyof(WM_ASK); snprintf(b, sizeof b, "%lld.%llu\n", k.t, k.i);
	if (s && !strcmp(s, b)) ask_k = k;
	free(s);
}
static int wm_text(int f, char *b, size_t n) { ssize_t k = f < 0 ? -1 : read(f, b, n - 1); if (f >= 0) close(f); b[k > 0 ? k : 0] = 0; b[strcspn(b, "\n")] = 0; return k > 0; }
static void wm_read(void)
{
	disp_key w = disp_keyof(DISP_DIR "/wm"), a = disp_keyof(WM_ASK), st = disp_keyof(WM_STRUT); char b[48];
	int nw = !disp_same(w, wm_k), na = !disp_same(a, ask_k);
	if (!nw && !na && disp_same(st, strut_k)) return;
	wm_k = w; ask_k = a; strut_k = st;
	if (na) {
		if (wm_text(open(WM_ASK, O_RDONLY | O_CLOEXEC), b, sizeof b)) { wm_state(b); xf_mode_place(wm_mode); }
		wm_seen();
	} else if (nw && wm_text(disp_open("wm", NULL), b, sizeof b)) { snprintf(wm_mode, sizeof wm_mode, "%s", b); xf_mode_place(wm_mode); }   /* (written by hand, as the tests do) */
	int f;
	/* the desktop's taskbar stays visible below (or above) app windows: "bottom 48" or "top 48" */
	char sb[64] = {0}; f = open(WM_STRUT, O_RDONLY | O_CLOEXEC); wm_strut_top = wm_strut_bottom = 0;
	if (f >= 0) { if (read(f, sb, sizeof sb - 1) > 0) { int v = atoi(sb + (sb[0] == 't' ? 4 : 7)); if (v < 0 || v > 200) v = 0; if (sb[0] == 't') wm_strut_top = v; else if (sb[0] == 'b') wm_strut_bottom = v; } close(f); }
	xf_strut(sb);   /* (1.6.2 Part 29: the strip for the page's title bar) */
}

static void close_window(Window w)
{
	Atom proto = XInternAtom(dpy, "WM_PROTOCOLS", False), del = XInternAtom(dpy, "WM_DELETE_WINDOW", False), *list = NULL;
	int n = 0, polite = 0;
	if (XGetWMProtocols(dpy, w, &list, &n)) { for (int i = 0; i < n; i++) if (list[i] == del) polite = 1; XFree(list); }
	if (polite) {
		XEvent e = {0}; e.xclient.type = ClientMessage; e.xclient.window = w; e.xclient.message_type = proto; e.xclient.format = 32;
		e.xclient.data.l[0] = del; e.xclient.data.l[1] = CurrentTime; XSendEvent(dpy, w, False, NoEventMask, &e);
	} else XKillClient(dpy, w);
}
static void wm_commands(void)
{
	disp_key m = disp_keyof(WM_CMD);
	if (disp_same(m, cmd_k)) return;
	cmd_k = m;
	char b[64] = {0}; int f = open(WM_CMD, O_RDONLY | O_CLOEXEC); if (f < 0) return;
	if (read(f, b, sizeof b - 1) > 0 && !strncmp(b, "close ", 6)) { unsigned long x = strtoul(b + 6, NULL, 16); if (x) close_window((Window)x); }
	/* 1.5.6: "kill <hex>" ends the program behind a window (XKillClient: its connection is cut, and Wine and most X
	   programs then exit), for the installation wizard's "Stop the installer" when asking politely did not do it */
	else if (!strncmp(b, "kill ", 5)) { unsigned long x = strtoul(b + 5, NULL, 16); if (x) XKillClient(dpy, (Window)x); }
	close(f); if (geteuid() == 0 && !unlink(WM_CMD)) cmd_k = disp_keyof(WM_CMD);   /* (as root only: else it stays, done) */
}

static void window_title(Window w, char *out, size_t n)
{
	Atom net = XInternAtom(dpy, "_NET_WM_NAME", False), utf8 = XInternAtom(dpy, "UTF8_STRING", False), type; int fmt; unsigned long cnt, after; unsigned char *d = NULL;
	out[0] = 0;
	if (XGetWindowProperty(dpy, w, net, 0, 256, False, utf8, &type, &fmt, &cnt, &after, &d) == Success && d && cnt) snprintf(out, n, "%s", (char *)d);
	if (d) XFree(d);
	if (!out[0]) { char *nm = NULL; if (XFetchName(dpy, w, &nm) && nm) { snprintf(out, n, "%s", nm); XFree(nm); } }
	for (char *c = out; *c; c++) if (*c == '\t' || *c == '\n') *c = ' ';
}

/* (1.6.5: an app chooses these too: a tab or a line's end in one would be another window's line in the list) */
static void one_field(char *s) { for (; s && *s; s++) if ((unsigned char)*s < 32) *s = ' '; }
#define MAXWIN 64
/* 1.5.6: dialogs (WM_TRANSIENT_FOR) whose owner is on the screen, and that owner's top-level window, bottom to top */
static Window dlgs[MAXWIN], dlg_of[MAXWIN]; static int ndlg;
/* the top-level window a dialog belongs to, when it is viewable and not the root (a dialog's owner can be a window
   inside an app, or another dialog), else 0 */
static Window dlg_owner(Window t)
{
	Window root = DefaultRootWindow(dpy);
	for (int i = 0; i < 16 && t && t != root; i++) {
		Window r, p, *k = NULL; unsigned n;
		if (!XQueryTree(dpy, t, &r, &p, &k, &n)) return 0;
		if (k) XFree(k);
		if (p != r) { t = p; continue; }            /* a window inside one: go up to its top-level window */
		XWindowAttributes wa; Window tr;
		if (!XGetWindowAttributes(dpy, t, &wa) || wa.map_state != IsViewable) return 0;
		if (XGetTransientForHint(dpy, t, &tr) && tr && tr != t) { Window o = dlg_owner(tr); return o ? o : t; }
		return t;
	}
	return 0;
}
static Window known[MAXWIN]; static int nknown;
/* 1.6.2 (docs/plan-1.6.2.md Part 25b): the apps' windows' own progress, the XApp hint _NET_WM_XAPP_PROGRESS (a CARDINAL 0-100 on the
   app's window: Firefox's downloads say it so on X11, since Firefox 61), for their taskbar buttons: /run/rudolf/winprog lists
   "ID<tab>PERCENT" for each app window that has one above 0 (0, or none: no progress; _NET_WM_XAPP_PROGRESS_PULSE, progress with
   no percentage, is not used: the creeping fill is for Rudolf's own work), rewritten when it changes. rudolfd's portal/progress
   passes it on (rudolfd-lxprog.inc); rudolf-native reads the same hint itself (lxp_tick). */
static void xapp_progress_write(const Window *apps, int napps)
{
	static Atom A_XPROG; static char last[4096] = "-"; char buf[4096]; size_t o = 0;
	if (!A_XPROG) A_XPROG = XInternAtom(dpy, "_NET_WM_XAPP_PROGRESS", False);
	for (int k = 0; k < napps && o < sizeof buf - 40; k++) {
		Atom type; int fmt; unsigned long n = 0, after; unsigned char *d = NULL; unsigned long v = 0;
		if (XGetWindowProperty(dpy, apps[k], A_XPROG, 0, 1, False, XA_CARDINAL, &type, &fmt, &n, &after, &d) == Success && d) { if (n == 1 && fmt == 32) v = *(unsigned long *)d; XFree(d); }
		if (v > 0 && v <= 100) o += snprintf(buf + o, sizeof buf - o, "%lx\t%lu\n", (unsigned long)apps[k], v);
	}
	buf[o] = 0; if (!strcmp(buf, last)) return;
	memcpy(last, buf, o + 1);
	dput("winprog", buf, o);
}
static Window cur_list[MAXWIN]; static int ncur;   /* app windows, bottom to top */

/* 1.5.9 (plan Part 12): the native desktop engine (rudolf-native) is the window manager while the session keeps
   /run/rudolf/wm-native: then this program only feeds input and shows the screen */
static int wm_native(void) { return !access("/run/rudolf/wm-native", F_OK); }

/* ------------------------------------------------------------ 1.6.2 (docs/plan-1.6.2.md Part 29): Rudolf's title bar on
 * Standard's windows from outside the page. The desktop page (the full-screen window behind) draws Rudolf's title bar and
 * the window's edges for each app window in its own pixels (desktop/xframe62.js), where the window is to be:
 *   /run/rudolf/wm "win HEX X Y W H"   the window shown, its own area at X,Y, W x H (the X screen's pixels: the inside of
 *                   the page's frame for it). "win HEX" alone: the place last given for that window; a window never placed
 *                   is fitted as before, below a strip for the bar (/run/rudolf/strut's "bar N": the page's title-bar
 *                   height, 0 when the page frames nothing) and above the taskbar.
 *   _NET_SUPPORTING_WM_CHECK names this window manager (as rudolf-native does), so Chromium leaves its own frame off and
 *                   uses Rudolf's (1.6.1 Part 15's finding).
 * Full-screen windows and games keep the whole screen as before; a dialog is centred above its placed window. Nothing new
 * is read from the page beyond the place (rudolfd's apps/show, as the taskbar's buttons already ask). */
#define XF_MAX 64
static struct { Window w; int x, y, wd, ht, max; } xf_pl[XF_MAX];
static int xf_n, xf_bar;
static long long xf_recent;   /* when the shown window was last placed: /run/rudolf/wm read more often for a moment (a drag) */
static int xf_place(Window w, int *x, int *y, int *wd, int *ht)
{
	for (int i = 0; i < xf_n; i++) if (xf_pl[i].w == w) { *x = xf_pl[i].x; *y = xf_pl[i].y; *wd = xf_pl[i].wd; *ht = xf_pl[i].ht; return 1; }
	return 0;
}
static int xa_place_held(Window w, int x, int y, int wd, int ht);   /* (1.6.2 Part 29: the app's own drag) */
static void xa_atoms(void); static Atom A_MR, A_MAXV, A_MAXH, A_HID, A_CHG;
static void xa_max_mark(Window w, int on);
/* the place in "win HEX X Y W H" (and " max": the page's frame maximized), kept for the window (inside the X screen, at least
   40 px of it on the screen) */
static void xf_mode_place(const char *mode)
{
	unsigned long id; int x, y, wd, ht, n = 0, max = 0;
	if (sscanf(mode, "win %lx %d %d %d %d%n", &id, &x, &y, &wd, &ht, &n) != 5 || !id || !n) return;
	const char *rest = mode + n; if (!strncmp(rest, " max", 4)) { max = 1; rest += 4; }
	if (rest[strspn(rest, " \n")]) return;
	int W = DisplayWidth(dpy, DefaultScreen(dpy)), H = DisplayHeight(dpy, DefaultScreen(dpy));
	wd = wd < 40 ? 40 : wd > W ? W : wd;
	ht = ht < 40 ? 40 : ht > H ? H : ht;
	x = x > W - 40 ? W - 40 : x < 40 - wd ? 40 - wd : x;
	y = y > H - 40 ? H - 40 : y < 0 ? 0 : y;
	int i = 0; while (i < xf_n && xf_pl[i].w != (Window)id) i++;
	if (i == xf_n) { if (xf_n == XF_MAX) { memmove(xf_pl, xf_pl + 1, sizeof xf_pl[0] * (XF_MAX - 1)); i = --xf_n; } xf_n++; xf_pl[i].max = -1; }
	if (xf_pl[i].max != max) { xf_pl[i].max = max; xa_max_mark((Window)id, max); }
	xf_recent = now_ms();
	if (xa_place_held((Window)id, x, y, wd, ht)) { xf_pl[i].w = (Window)id; return; }   /* (the app's own drag: its place is rudolf-display's until the page has it) */
	xf_pl[i].w = (Window)id; xf_pl[i].x = x; xf_pl[i].y = y; xf_pl[i].wd = wd; xf_pl[i].ht = ht;
}
/* the windows gone are forgotten (apps: the app windows now on the screen) */
static void xf_forget(const Window *apps, int napps)
{
	int k = 0;
	for (int i = 0; i < xf_n; i++) { int on = 0; for (int j = 0; j < napps; j++) if (apps[j] == xf_pl[i].w) on = 1; if (on) xf_pl[k++] = xf_pl[i]; }
	xf_n = k;
}
/* the strip for the page's title bar: "bar N" in /run/rudolf/strut */
static int xf_frame;   /* (Part 29's left part: the frame's top edge above the app's window, "frame N" before "bar": the page's title bar and its edge) */
static void xf_strut(const char *sb) { const char *b = strstr(sb, " bar "), *f = strstr(sb, " frame "); int v = b ? atoi(b + 5) : 0, fv = f ? atoi(f + 7) : 0; xf_bar = v < 0 || v > 120 ? 0 : v; xf_frame = fv < 0 || fv > 160 ? 0 : fv; }
/* where an app window (not a game, not full screen) goes: its place, or fitted below the strip and above the taskbar */
static void xf_target(Window w, int ax, int ay, int sw, int sh, int *x, int *y, int *wd, int *ht)
{
	if (xf_place(w, x, y, wd, ht)) return;
	*x = ax; *y = ay + wm_strut_top + xf_bar; *wd = sw; *ht = sh - wm_strut_top - wm_strut_bottom - xf_bar;
	if (*ht < 40) { *y = ay + wm_strut_top; *ht = sh - wm_strut_top - wm_strut_bottom; }
}
/* 1.6.4 (docs/plan-1.6.4.md Part 21, item 7; task FC-O, 2026-12-24: one set of window buttons): Oracle's own
   windows here (the encrypted Oracle, class RudolfOracle, and Tor windows, RudolfTor: rudolfd's orawin and torwin). Chromium draws
   its own window buttons over the top right of an unframed window, in a band of 28 px the shell leaves above its page
   (iso/shell/shell.css: html.oa), and 4 px of its own edge around a window that is not maximized. rudolf-native cuts both away
   (oracle_client); here nothing did, so the band and a second set of buttons showed under Rudolf's title bar. The window is placed
   so that its page fills the frame's inside, and the band and edges are taken off with X's SHAPE, which takes their clicks too
   (Rudolf's title bar is behind the band). A website's full screen has neither band nor buttons: the whole window, as before. */
static int xf_oracle(Window w) { return class_has(w, "rudolforacle", "rudolftor"); }
typedef int (*ShRects)(Display *, Window, int, int, int, XRectangle *, int, int, int);
typedef Status (*ShExtents)(Display *, Window, Bool *, int *, int *, unsigned *, unsigned *, Bool *, int *, int *, unsigned *, unsigned *);
typedef void (*ShMask)(Display *, Window, int, int, int, Pixmap, int);
static ShRects sh_rects; static ShExtents sh_ext; static ShMask sh_mask;
static int sh_ready(void)
{
	static int tried; if (!tried) { tried = 1; void *h = dlopen("libXext.so.6", RTLD_NOW | RTLD_LOCAL);   /* (loaded already: libXtst needs it) */
		if (h) { sh_rects = (ShRects)dlsym(h, "XShapeCombineRectangles"); sh_ext = (ShExtents)dlsym(h, "XShapeQueryExtents"); sh_mask = (ShMask)dlsym(h, "XShapeCombineMask"); } }
	return sh_rects && sh_ext && sh_mask;
}
/* what is cut from Oracle's window: above, and each other side; 0 when nothing is */
static int xf_cut(Window w, int *top, int *edge)
{
	*top = *edge = 0; if (!xf_oracle(w) || !sh_ready()) return 0;
	Atom a[32]; int n = net_state(w, a), mx = 0; xa_atoms(); for (int i = 0; i < n; i++) if (a[i] == A_MAXV || a[i] == A_MAXH) mx = 1;
	*edge = mx ? 0 : 4; *top = 28 + *edge; return 1;
}
/* the cut kept on the window (wd x ht: the window's size): Chromium sets the shape of its windows itself when their size changes */
static void xf_shape(Window w, int top, int edge, int wd, int ht)
{
	if (!sh_ready()) return;
	Bool bs = 0, cs = 0; int bx = 0, by = 0, cx, cy; unsigned bw = 0, bh = 0, cw, ch;
	if (!sh_ext(dpy, w, &bs, &bx, &by, &bw, &bh, &cs, &cx, &cy, &cw, &ch)) return;
	if (!top) { if (bs) sh_mask(dpy, w, 0 /* ShapeBounding */, 0, 0, None, 0 /* ShapeSet */); return; }
	XRectangle r = {edge, top, (unsigned short)(wd - 2 * edge), (unsigned short)(ht - top - edge)};
	if (!bs || bx != r.x || by != r.y || bw != r.width || bh != r.height) sh_rects(dpy, w, 0, 0, 0, &r, 1, 0, 0);
}
/* a window manager is here (EWMH's _NET_SUPPORTING_WM_CHECK, its name rudolf-display) and what it does: written again
   whenever the root window's mark is not ours (rudolf-native's, left when the native desktop ended) */
static void xf_announce(void)
{
	static Window chk; static Atom check, sup, name, utf8;
	Window root = DefaultRootWindow(dpy);
	if (!chk) {
		check = XInternAtom(dpy, "_NET_SUPPORTING_WM_CHECK", False); sup = XInternAtom(dpy, "_NET_SUPPORTED", False);
		name = XInternAtom(dpy, "_NET_WM_NAME", False); utf8 = XInternAtom(dpy, "UTF8_STRING", False);
		chk = XCreateSimpleWindow(dpy, root, -10, -10, 1, 1, 0, 0, 0);
		XChangeProperty(dpy, chk, check, XA_WINDOW, 32, PropModeReplace, (unsigned char *)&chk, 1);
		XChangeProperty(dpy, chk, name, utf8, 8, PropModeReplace, (unsigned char *)"rudolf-display", 14);
	}
	Atom type; int fmt; unsigned long cnt = 0, after; unsigned char *d = NULL; Window cur = 0;
	if (XGetWindowProperty(dpy, root, check, 0, 1, False, XA_WINDOW, &type, &fmt, &cnt, &after, &d) == Success && d && cnt == 1) cur = *(Window *)d;
	if (d) XFree(d);
	if (cur == chk) return;
	wm_atoms(); xa_atoms();   /* (and what an app's own bar and buttons ask: GTK moves a window by itself when _NET_WM_MOVERESIZE is not here) */
	Atom s[] = {A_NSTATE, A_FULL, check, name, A_MR, A_MAXV, A_MAXH, A_HID};
	XChangeProperty(dpy, root, sup, XA_ATOM, 32, PropModeReplace, (unsigned char *)s, sizeof s / sizeof s[0]);
	XChangeProperty(dpy, root, check, XA_WINDOW, 32, PropModeReplace, (unsigned char *)&chk, 1);
}
/* how often /run/rudolf/wm is looked at: every 15 ms for a second and a half after a place came (the page's frame being
   dragged or sized), else every 100 ms as before */
static int xf_wm_due(long long t, long long last) { return t - last > (t - xf_recent < 1500 ? 15 : 100); }
/* a dialog's place: centred above its owner when the page placed the owner (else on the screen, as before) */
static int xf_dialog_centre(Window owner, int dw, int dh, int *x, int *y)
{
	int ox, oy, ow, oh;
	if (!owner || !xf_place(owner, &ox, &oy, &ow, &oh)) return 0;
	*x = ox + (ow - dw) / 2; *y = oy + (oh - dh) / 2; if (*y < 0) *y = 0; if (*x < 0) *x = 0;
	return 1;
}
/* ------------------------------------------------------------ 1.6.2 (docs/plan-1.6.2.md Part 29, its left part): an app's
 * own buttons and title bar on Chromium, as Native's window manager does them (rudolf-native's csd_moveresize and csd_message,
 * 1.6.1 Part 15). The page's frame (desktop/xframe62.js) is the window here, so:
 *   _NET_WM_MOVERESIZE (a drag of the app's own bar or edges, the keyboard's Move and Size): done here as rudolf-native's
 *       drag_motion does it, which is the page's own drag and addResize (shell25.js): the pointer's way; at least 200 x 120 with
 *       the frame; the frame's top not above the desktop's; the arrows 10 px a step, Enter, Space or a click ends, Escape puts it
 *       back. The app's window is moved at once and the page told its place (the ask "at"), so the frame follows; while it is
 *       dragged, and until the page has that place (2.5 s at most), the page's older places for it are not used.
 *   _NET_WM_STATE maximized (its maximize button, a double-click on its bar): the page asked to maximize, restore or toggle the
 *       frame ("max"), as Rudolf's □ does; the window's _NET_WM_STATE says maximized when the page says its frame is (apps/show's
 *       place with " max"), so the app shows its restore button.
 *   _NET_WM_STATE_HIDDEN added, WM_CHANGE_STATE iconic (its minimize button): the page asked to minimize the frame ("min"), as _.
 * The asks: /run/rudolf/wmask, the last 16 lines, "N at HEX X Y W H END", "N max HEX 0|1|2", "N min HEX" (N increasing; X Y W H
 * the app's window, the frame's inside); rudolfd's apps/windows passes them on, checked, as "asks". Only for a window the page
 * frames (it gave a place), not full screen, not a game; a maximized frame is not moved by the app's bar, as Rudolf's own bar
 * does not move it. Snapping: neither engine has any (1.6.1 Part 15). */
#define XA_N 16
static char xa_lines[XA_N][112]; static int xa_count, xa_open; static long long xa_seq;
static struct { Window w; int edge, px, py, x, y, wd, ht, kbd, kx, ky; } XA;
static Window xa_hold; static int xa_hx, xa_hy, xa_hw, xa_hh; static long long xa_hold_until;
static void xa_atoms(void)
{
	if (A_MR) return;
	A_MR = XInternAtom(dpy, "_NET_WM_MOVERESIZE", False); A_MAXV = XInternAtom(dpy, "_NET_WM_STATE_MAXIMIZED_VERT", False);
	A_MAXH = XInternAtom(dpy, "_NET_WM_STATE_MAXIMIZED_HORZ", False); A_HID = XInternAtom(dpy, "_NET_WM_STATE_HIDDEN", False);
	A_CHG = XInternAtom(dpy, "WM_CHANGE_STATE", False);
}
/* one ask for the page (again: in place of this drag's last "at", while the drag goes on) */
static void xa_ask(int again, const char *fmt, ...)
{
	char b[80]; va_list ap; va_start(ap, fmt); vsnprintf(b, sizeof b, fmt, ap); va_end(ap);
	if (!xa_seq) xa_seq = (long long)time(NULL) * 1000;   /* (above any number the page saw from before a restart) */
	if (!(again && xa_open && xa_count)) { if (xa_count == XA_N) { memmove(xa_lines, xa_lines + 1, sizeof xa_lines[0] * (XA_N - 1)); xa_count--; } xa_count++; }
	snprintf(xa_lines[xa_count - 1], sizeof xa_lines[0], "%lld %s\n", ++xa_seq, b);
	char all[sizeof xa_lines]; size_t o = 0;
	for (int i = 0; i < xa_count; i++) { size_t l = strlen(xa_lines[i]); memcpy(all + o, xa_lines[i], l); o += l; }
	dput("wmask", all, o);
}
/* a window the page frames: its place and whether its frame is maximized */
static int xa_framed(Window w, int *x, int *y, int *wd, int *ht, int *max)
{
	for (int i = 0; i < xf_n; i++) if (xf_pl[i].w == w) { *x = xf_pl[i].x; *y = xf_pl[i].y; *wd = xf_pl[i].wd; *ht = xf_pl[i].ht; *max = xf_pl[i].max > 0; return 1; }
	return 0;
}
static void xa_set(Window w, int x, int y, int wd, int ht) { for (int i = 0; i < xf_n; i++) if (xf_pl[i].w == w) { xf_pl[i].x = x; xf_pl[i].y = y; xf_pl[i].wd = wd; xf_pl[i].ht = ht; } }
/* (xf_mode_place) the page's place for w is not used now: w is being dragged, or the page has not had its new place yet */
static int xa_place_held(Window w, int x, int y, int wd, int ht)
{
	if (XA.w == w) return 1;
	if (xa_hold != w) return 0;
	if (now_ms() > xa_hold_until || (abs(x - xa_hx) <= 2 && abs(y - xa_hy) <= 2 && abs(wd - xa_hw) <= 2 && abs(ht - xa_hh) <= 2)) { xa_hold = 0; return 0; }
	return 1;
}
/* the window's _NET_WM_STATE: maximized as its frame is */
static void xa_max_mark(Window w, int on)
{
	xa_atoms(); Atom a[32]; int n = net_state(w, a), has = 0;
	for (int i = 0; i < n; i++) if (a[i] == A_MAXV || a[i] == A_MAXH) has = 1;
	if (on != has) net_state_request(w, on, A_MAXV, A_MAXH);
}
/* the frame's top edge above the app's window: the page's title bar and its edges (web/strut's "frame N"; Native's _NET_FRAME_EXTENTS 1 1 35 1) */
static int xa_top(void) { return xf_frame > 0 ? xf_frame : xf_bar > 0 ? xf_bar + 1 : 35; }
static int xa_shown(Window w) { return !strncmp(wm_mode, "win ", 4) && (Window)strtoul(wm_mode + 4, NULL, 16) == w; }
static void xa_begin(Window w, int edge, int rx, int ry, int kbd)
{
	int x, y, wd, ht, mx; if (!xa_framed(w, &x, &y, &wd, &ht, &mx)) return;
	Window root = DefaultRootWindow(dpy);
	if (XGrabPointer(dpy, root, False, ButtonReleaseMask | PointerMotionMask | (kbd ? ButtonPressMask : 0), GrabModeAsync, GrabModeAsync, None, None, CurrentTime) != GrabSuccess) return;
	if (kbd && XGrabKeyboard(dpy, root, False, GrabModeAsync, GrabModeAsync, CurrentTime) != GrabSuccess) { XUngrabPointer(dpy, CurrentTime); return; }
	XA.w = w; XA.edge = edge; XA.px = XA.kx = rx; XA.py = XA.ky = ry; XA.x = x; XA.y = y; XA.wd = wd; XA.ht = ht; XA.kbd = kbd; xa_open = 0;
}
/* the pointer at rx, ry: the window's new place (rudolf-native's drag_motion, on the frame's inside: 1 px edges, the bar above) */
static void xa_motion(int rx, int ry)
{
	if (!XA.w) return;
	int dx = rx - XA.px, dy = ry - XA.py, T = xa_top(), dtop = wm_strut_top, x = XA.x, y = XA.y, w = XA.wd, h = XA.ht;
	int ow = XA.wd + 2, oh = XA.ht + T + 1, tbh = T - 1, fy = XA.y - T;
	if (!XA.edge) { x = XA.x + dx; y = XA.y + dy; if (y - T < dtop) y = dtop + T; }
	else {
		if (XA.edge & 1) { int nw = ow - dx < 200 ? 200 : ow - dx; w = nw; x = XA.x + (ow - nw); }
		if (XA.edge & 2) w = ow + dx < 200 ? 200 : ow + dx;
		if (XA.edge & 4) { int nh = oh - dy < 120 ? 120 : oh - dy, nt = fy + (oh - nh) < dtop ? dtop : fy + (oh - nh); h = oh + fy - nt - tbh; y = nt + T; }
		if (XA.edge & 8) h = (oh + dy < 120 ? 120 : oh + dy) - tbh;
	}
	w = w < 40 ? 40 : w; h = h < 40 ? 40 : h;
	xa_set(XA.w, x, y, w, h); XMoveResizeWindow(dpy, XA.w, x, y, w, h);
	xa_ask(1, "at %lx %d %d %d %d 0", (unsigned long)XA.w, x, y, w, h); xa_open = 1;
}
static void xa_end(Time t, int cancel)
{
	Window w = XA.w; if (!w) return;
	XUngrabPointer(dpy, t); if (XA.kbd) XUngrabKeyboard(dpy, t);
	if (cancel) { xa_set(w, XA.x, XA.y, XA.wd, XA.ht); XMoveResizeWindow(dpy, w, XA.x, XA.y, XA.wd, XA.ht); }
	int x, y, wd, ht, mx; XA.w = 0;
	if (!xa_framed(w, &x, &y, &wd, &ht, &mx)) return;
	xa_ask(1, "at %lx %d %d %d %d 1", (unsigned long)w, x, y, wd, ht); xa_open = 0;
	xa_hold = w; xa_hx = x; xa_hy = y; xa_hw = wd; xa_hh = ht; xa_hold_until = now_ms() + 2500;
	XFlush(dpy);
}
/* the pointer's and keyboard's events while a drag goes on (the grab's) */
static void xa_event(XEvent *e)
{
	if (!XA.w) return;
	if (e->type == MotionNotify) { XEvent n; while (XCheckTypedEvent(dpy, MotionNotify, &n)) *e = n; if (!XA.kbd) xa_motion(e->xmotion.x_root, e->xmotion.y_root); }
	else if (e->type == ButtonRelease && !XA.kbd) xa_end(e->xbutton.time, 0);
	else if (e->type == ButtonPress && XA.kbd) xa_end(e->xbutton.time, 0);
	else if (e->type == KeyPress && XA.kbd) {
		KeySym k = XLookupKeysym(&e->xkey, 0);
		if (k == XK_Return || k == XK_KP_Enter || k == XK_space) { xa_end(e->xkey.time, 0); return; }
		if (k == XK_Escape) { xa_end(e->xkey.time, 1); return; }
		if (k == XK_Left || k == XK_KP_Left) XA.kx -= 10; else if (k == XK_Right || k == XK_KP_Right) XA.kx += 10;
		else if (k == XK_Up || k == XK_KP_Up) XA.ky -= 10; else if (k == XK_Down || k == XK_KP_Down) XA.ky += 10; else return;
		XWarpPointer(dpy, None, DefaultRootWindow(dpy), 0, 0, 0, 0, XA.kx, XA.ky); xa_motion(XA.kx, XA.ky);
	}
}
/* (fit_windows) the dragged window went away */
static void xa_gone(const Window *apps, int napps) { if (!XA.w) return; for (int k = 0; k < napps; k++) if (apps[k] == XA.w) return; XUngrabPointer(dpy, CurrentTime); if (XA.kbd) XUngrabKeyboard(dpy, CurrentTime); XA.w = 0; }
/* _NET_WM_MOVERESIZE: x_root, y_root, direction (0 top-left .. 7 left clockwise, 8 move, 9 size and 10 move with the keyboard,
   11 cancel), as rudolf-native's csd_moveresize */
static void xa_moveresize(XClientMessageEvent *m)
{
	Window w = m->window; long dir = m->data.l[2]; int x, y, wd, ht, mx;
	if (dir == 11) { if (XA.w == w) xa_end(CurrentTime, 0); return; }
	if (XA.w || dir < 0 || dir > 10 || !xa_framed(w, &x, &y, &wd, &ht, &mx) || mx || !xa_shown(w) || is_game(w)) return;
	static const int ED[9] = {5, 4, 6, 2, 10, 8, 9, 1, 0};   /* (edges: 1 left, 2 right, 4 top, 8 bottom; 0 move) */
	if (dir >= 9) {
		int rx = dir == 10 ? x + wd / 2 : x + wd, ry = dir == 10 ? y - xa_top() / 2 : y + ht;   /* (the bar's middle; the frame's bottom-right corner) */
		XWarpPointer(dpy, None, DefaultRootWindow(dpy), 0, 0, 0, 0, rx, ry); xa_begin(w, dir == 10 ? 0 : 10, rx, ry, 1); return; }
	Window r, ch; int rx, ry, wx, wy; unsigned mask = 0;
	XQueryPointer(dpy, DefaultRootWindow(dpy), &r, &ch, &rx, &ry, &wx, &wy, &mask);
	if (!(mask & (Button1Mask | Button2Mask | Button3Mask))) return;   /* (the button let go before the request came: nothing to drag) */
	xa_begin(w, ED[dir], (int)m->data.l[0], (int)m->data.l[1], 0);
}
/* the app's requests (a client message to the root window): 1 when it was one of these and nothing else is to be done with it */
static int xa_message(XClientMessageEvent *m)
{
	if (wm_native()) return 0;   /* (Native: rudolf-native's own) */
	xa_atoms(); wm_atoms(); int x, y, wd, ht, mx;
	if (m->message_type == A_MR) { xa_moveresize(m); return 1; }
	if (!xa_framed(m->window, &x, &y, &wd, &ht, &mx) || is_game(m->window)) return 0;   /* (not framed by the page: as before) */
	if (m->message_type == A_CHG) { if (m->data.l[0] == IconicState) xa_ask(0, "min %lx", (unsigned long)m->window); return 1; }
	if (m->message_type != A_NSTATE) return 0;
	Atom p1 = (Atom)m->data.l[1], p2 = (Atom)m->data.l[2]; long act = m->data.l[0];
	int maxq = p1 == A_MAXV || p1 == A_MAXH || p2 == A_MAXV || p2 == A_MAXH, hid = (p1 == A_HID || p2 == A_HID) && act == 1;
	if (!maxq && !hid) return 0;
	if (maxq && act >= 0 && act <= 2) xa_ask(0, "max %lx %ld", (unsigned long)m->window, act);
	if (hid) xa_ask(0, "min %lx", (unsigned long)m->window);
	/* (another state in the same request, full screen: as before) */
	Atom o1 = p1 == A_MAXV || p1 == A_MAXH || p1 == A_HID ? 0 : p1, o2 = p2 == A_MAXV || p2 == A_MAXH || p2 == A_HID ? 0 : p2;
	if (o1 || o2) net_state_request(m->window, act, o1, o2);
	return 1;
}
static void fit_windows(void)
{
	if (wm_native()) return;
	xf_announce();   /* (1.6.2 Part 29) */
	Window root = DefaultRootWindow(dpy), r, p, *kids = NULL, desktop = 0, chromium = 0, tr;
	unsigned n = 0;
	int sw = DisplayWidth(dpy, DefaultScreen(dpy)), sh = DisplayHeight(dpy, DefaultScreen(dpy)), ax = 0, ay = 0, dsw = sw, dsh = sh;
	/* 1.6.1 Part 1: the desktop's window covers every monitor; the apps' windows and games the main one (at 0,0) */
	if (MAINW > 0 && MAINH > 0 && MAINW <= sw && MAINH <= sh) { sw = MAINW; sh = MAINH; }
	wm_read(); wm_commands(); wm_atoms();
	if (!XQueryTree(dpy, root, &r, &p, &kids, &n)) return;
	Window apps[MAXWIN]; int napps = 0, fresh = -1;
	ndlg = 0;
	/* the desktop first: the RudolfDesktop window, or (older sessions) the first Chromium */
	Window own_desktop = None;
	for (unsigned i = 0; i < n; i++) {
		XWindowAttributes wa;
		if (!XGetWindowAttributes(dpy, kids[i], &wa) || wa.override_redirect || wa.map_state != IsViewable) continue;
		if (class_has(kids[i], "rudolfdesktop", NULL)) { desktop = own_desktop = kids[i]; break; }
		if (!chromium && !is_web(kids[i]) && class_has(kids[i], "chrom", NULL)) chromium = kids[i];
	}
	if (!desktop) desktop = chromium;
	/* 1.6.3 (Part 2): the desktop's window is back: the session's note that it had gone is cleared. 1.6.4 (the owner's ThinkPad,
	   2026-12-14): only by the desktop's own window (RudolfDesktop), never by another Chromium window taken for it above: when the
	   shell failed, a plain white Chromium window cleared the note at once, and the session waited its full 90 s on a white screen */
	static int gone_noted;
	if (own_desktop && gone_noted) { unlink(DISP_DIR "/desktop-window-gone"); gone_noted = 0; }
	/* XQueryTree lists children bottom to top */
	for (unsigned i = 0; i < n; i++) {
		XWindowAttributes wa;
		if (!XGetWindowAttributes(dpy, kids[i], &wa) || wa.override_redirect || wa.map_state != IsViewable) continue;
		if (kids[i] == desktop) {
			if (wa.x != ax || wa.y != ay || wa.width != dsw || wa.height != dsh) XMoveResizeWindow(dpy, kids[i], ax, ay, dsw, dsh);
			continue;
		}
		if (XGetTransientForHint(dpy, kids[i], &tr) && tr) {
			/* dialog: centre it (1.6.2 Part 29: above its owner when the page placed the owner) */
			Window o = dlg_owner(tr);
			int x = ax + (sw - wa.width) / 2, y = ay + (sh - wa.height) / 2, placed = xf_dialog_centre(o, wa.width, wa.height, &x, &y);
			if ((placed || (wa.width < sw && wa.height < sh)) && (abs(wa.x - x) > 1 || abs(wa.y - y) > 1)) XMoveWindow(dpy, kids[i], placed || x >= ax ? x : ax, placed || y >= ay ? y : ay);
			/* 1.5.6: and it goes with its owner (raised above it below). A dialog whose owner is not on the screen (a
			   hidden window, or the root) is shown as a window of its own: Inno Setup's wizard (Starport's installer in
			   Wine) belongs to a hidden window, and stayed behind the desktop where nobody could answer it */
			if (o && ndlg < MAXWIN) { dlgs[ndlg] = kids[i]; dlg_of[ndlg++] = o; continue; }
			if (napps >= MAXWIN) continue;
			apps[napps++] = kids[i]; set_wm_state(kids[i]);
			{ int seen = 0; for (int k = 0; k < nknown; k++) if (known[k] == kids[i]) seen = 1; if (!seen) fresh = napps - 1; }
			continue;
		}
		if (napps >= MAXWIN) continue;
		apps[napps++] = kids[i];
		set_wm_state(kids[i]);
		int seen = 0; for (int k = 0; k < nknown; k++) if (known[k] == kids[i]) seen = 1;
		if (!seen) fresh = napps - 1;
		/* 1.5.2: a borderless window that makes itself the size of the screen is a full-screen game (Starport GE in
		   Wine, "full screen" in many Windows games, which never send _NET_WM_STATE): marked full screen, and left at
		   that size; when it makes itself smaller again (windowed), the mark goes */
		/* (1.6.2 Part 29: where it goes: its place given by the page, or fitted below the title bar's strip) */
		int fx, fy, fw, fh; xf_target(kids[i], ax, ay, sw, sh, &fx, &fy, &fw, &fh);
		/* (1.6.4: Oracle's own window, its band and edges cut away; never taken for a game by its size: only its own full screen is) */
		int ct, ce, ora = xf_cut(kids[i], &ct, &ce); if (ora) { fx -= ce; fy -= ct; fw += 2 * ce; fh += ct + ce; }
		int screen_sized = wa.x == ax && wa.y == ay && wa.width == sw && wa.height == sh;
		if (ora) {}
		else if (screen_sized && (fh != sh || fw != sw) && !is_fullscreen(kids[i]) && borderless(kids[i])) net_state_request(kids[i], 1, A_FULL, 0);
		else if (!screen_sized && is_fullscreen(kids[i]) && borderless(kids[i]) && !class_has(kids[i], "sober", "roblox") && !(wa.x == fx && wa.y == fy && wa.width == fw && wa.height == fh))
			net_state_request(kids[i], 0, A_FULL, 0);
		if (is_game(kids[i])) { if (wa.x != ax || wa.y != ay || wa.width != sw || wa.height != sh) XMoveResizeWindow(dpy, kids[i], ax, ay, sw, sh); if (ora) xf_shape(kids[i], 0, 0, 0, 0); }
		else if (wa.x != fx || wa.y != fy || wa.width != fw || wa.height != fh) XMoveResizeWindow(dpy, kids[i], fx, fy, fw, fh);
		if (ora && !is_game(kids[i])) xf_shape(kids[i], ct, ce, fw, fh);
	}
	memcpy(known, apps, napps * sizeof(Window)); nknown = napps;
	xf_forget(apps, napps);   /* (1.6.2 Part 29) */
	xa_gone(apps, napps);
	memcpy(cur_list, apps, napps * sizeof(Window)); ncur = napps;
	/* what to show */
	Window want = 0;
	if (fresh >= 0) { want = apps[fresh]; wm_show(want); }   /* a new app window appeared: show it */
	else if (!strncmp(wm_mode, "win ", 4)) {
		Window w = (Window)strtoul(wm_mode + 4, NULL, 16);
		for (int k = 0; k < napps; k++) if (apps[k] == w) want = w;
		if (!want) {
			/* the shown window went away: another window of the same app, else the desktop */
			for (int k = napps; k-- > 0;) { XClassHint ch = {0}; if (XGetClassHint(dpy, apps[k], &ch)) { if (ch.res_class && wm_last_class[0] && !strcmp(ch.res_class, wm_last_class)) want = apps[k]; if (ch.res_name) XFree(ch.res_name); if (ch.res_class) XFree(ch.res_class); } if (want) break; }
			if (want) wm_show(want); else {
				/* 1.6.3 (Part 2): the desktop's own window went away (the shell's, on Chromium mode): noted for the session,
				   which falls back to the desktop page at once instead of waiting 90 s for a heartbeat that cannot come */
				if (wm_last_class[0] && !strcasecmp(wm_last_class, "RudolfDesktop")) { dput("desktop-window-gone", "", 0); gone_noted = 1; }
				fprintf(stderr, "display: the shown window (%s) went away - back to the desktop\n", wm_last_class[0] ? wm_last_class : "?"); wm_write("desktop"); }
		} else { XClassHint ch = {0}; if (XGetClassHint(dpy, want, &ch)) { if (ch.res_class) snprintf(wm_last_class, sizeof wm_last_class, "%s", ch.res_class); if (ch.res_name) XFree(ch.res_name); if (ch.res_class) XFree(ch.res_class); } }
	} else if (!strcmp(wm_mode, "game") || !strcmp(wm_mode, "web")) {
		int webm = !strcmp(wm_mode, "web");
		for (int k = napps; k-- > 0;) if (is_web(apps[k]) == webm) { want = apps[k]; break; }
	}
	if (!want) want = desktop;
	/* the list for the taskbar, rewritten when it changes */
	{
		static char last[8192]; char buf[8192]; size_t o = 0;
		for (int k = 0; k < napps && o < sizeof buf - 600; k++) {
			XClassHint ch = {0}; char t[256]; window_title(apps[k], t, sizeof t);
			XGetClassHint(dpy, apps[k], &ch); one_field(ch.res_class); one_field(ch.res_name);
			/* 1.5.4: and whether it is full screen (a game: the desktop holds notifications meanwhile); 1.6.4 (docs/plan-1.6.4.md Part 10):
			   2 added when it draws a bar of its own (no decorations asked: borderless), for the ⋮ on Rudolf's title bar */
			o += snprintf(buf + o, sizeof buf - o, "%lx\t%d\t%s\t%s\t%d\t%s\n", (unsigned long)apps[k], is_web(apps[k]), ch.res_class ? ch.res_class : "", ch.res_name ? ch.res_name : "", is_fullscreen(apps[k]) | (borderless(apps[k]) ? 2 : 0), t);
			if (ch.res_name) XFree(ch.res_name); if (ch.res_class) XFree(ch.res_class);
		}
		buf[o] = 0;
		if (strcmp(buf, last)) {
			memcpy(last, buf, o + 1);
			dput("windows", buf, o);
		}
	}
	xapp_progress_write(apps, napps);   /* (1.6.2 Part 25b: their own progress, for their taskbar buttons) */
	Window top = 0;
	for (unsigned i = n; i-- > 0;) {                  /* topmost viewable normal window */
		XWindowAttributes wa;
		if (XGetWindowAttributes(dpy, kids[i], &wa) && !wa.override_redirect && wa.map_state == IsViewable) { top = kids[i]; break; }
	}
	static Window last_want;
	if (want) {
		/* 1.5.6: the shown window's dialogs stay above it, the newest on top, and the newest has the keyboard (before,
		   only a dialog already on top kept its place: one under its owner, or under the desktop, stayed hidden) */
		Window mine[MAXWIN]; int nm = 0;
		for (int k = 0; k < ndlg; k++) if (dlg_of[k] == want) mine[nm++] = dlgs[k];
		Window should = nm ? mine[nm - 1] : want;
		if (top != should) {
			XRaiseWindow(dpy, want);
			for (int k = 0; k < nm; k++) XRaiseWindow(dpy, mine[k]);
		}
		if (want != last_want || top != should) { if (want == desktop) XSetInputFocus(dpy, want, RevertToPointerRoot, CurrentTime); else give_focus(should); }
	}
	last_want = want;
	if (kids) XFree(kids);
	XFlush(dpy);
}
/* true when w is a or a window inside it */
static int inside(Window w, Window a)
{
	for (int i = 0; i < 64 && w && w != PointerRoot; i++) {
		if (w == a) return 1;
		Window r, p, *k = NULL; unsigned n;
		if (!XQueryTree(dpy, w, &r, &p, &k, &n)) return 0;
		if (k) XFree(k);
		if (p == r) return 0;
		w = p;
	}
	return 0;
}
static void click_focus(void)
{
	if (wm_native()) return;
	if (strncmp(wm_mode, "win ", 4)) return;
	Window shown = (Window)strtoul(wm_mode + 4, NULL, 16), r, c, f; int rx, ry, wx, wy, rv; unsigned m;
	if (!XQueryPointer(dpy, DefaultRootWindow(dpy), &r, &c, &rx, &ry, &wx, &wy, &m) || c != shown) return;
	XGetInputFocus(dpy, &f, &rv);
	if (!inside(f, shown)) give_focus(shown);
}
/* Super+Tab: the desktop, then each app window in turn */
static void wm_cycle(void)
{
	fit_windows();
	if (!ncur) { wm_write("desktop"); return; }
	if (strncmp(wm_mode, "win ", 4)) { wm_show(cur_list[ncur - 1]); return; }
	Window w = (Window)strtoul(wm_mode + 4, NULL, 16); int at = -1;
	for (int k = 0; k < ncur; k++) if (cur_list[k] == w) at = k;
	if (at <= 0) wm_write("desktop"); else wm_show(cur_list[at - 1]);
}

/* windows come and go between our calls (BadWindow and the like): never fatal */
static int x_errors_seen;
static int x_error(Display *d, XErrorEvent *e) { (void)d; (void)e; x_errors_seen++; return 0; }
static Display *open_display(void)
{
	Display *d = NULL;
	for (int i = 0; i < 100 && !(d = XOpenDisplay(NULL)); i++) usleep(100000);
	if (d) XSetErrorHandler(x_error);
	if (!d) fprintf(stderr, "rudolf-display: cannot open X display\n");
	return d;
}

/* PPM of the root window (used by rudolfd's screenshot when Xorg draws the screen) */
static int shot(void)
{
	if (!(dpy = open_display())) return 2;
	int w = DisplayWidth(dpy, DefaultScreen(dpy)), h = DisplayHeight(dpy, DefaultScreen(dpy));
	XImage *im = XGetImage(dpy, DefaultRootWindow(dpy), 0, 0, w, h, AllPlanes, ZPixmap);
	if (!im) return 2;
	printf("P6\n%d %d\n255\n", w, h);
	uint8_t *row = malloc((size_t)w * 3);
	for (int y = 0; y < h; y++) {
		for (int x = 0; x < w; x++) {
			unsigned long c = XGetPixel(im, x, y);
			row[x * 3] = c >> 16; row[x * 3 + 1] = c >> 8; row[x * 3 + 2] = c;
		}
		fwrite(row, 3, w, stdout);
	}
	return 0;
}

/* ------------------------------------------------------------ screen modes (Xorg, RandR) */
static double mode_hz(const XRRModeInfo *m)
{
	double v = m->vTotal;
	if (m->modeFlags & RR_DoubleScan) v *= 2;
	if (m->modeFlags & RR_Interlace) v /= 2;
	return m->hTotal && v > 0 ? (double)m->dotClock / (m->hTotal * v) : 0;
}
static const XRRModeInfo *mode_info(XRRScreenResources *r, RRMode id) { for (int i = 0; i < r->nmode; i++) if (r->modes[i].id == id) return &r->modes[i]; return NULL; }
/* the monitor: the first connected output (one that is lit, if any) */
static XRROutputInfo *rr_output(XRRScreenResources *r, RROutput *out)
{
	XRROutputInfo *best = NULL;
	for (int i = 0; i < r->noutput; i++) {
		XRROutputInfo *o = XRRGetOutputInfo(dpy, r, r->outputs[i]);
		if (!o) continue;
		if (o->connection == RR_Connected && o->nmode > 0 && (!best || (o->crtc && !best->crtc))) { if (best) XRRFreeOutputInfo(best); best = o; *out = r->outputs[i]; }
		else XRRFreeOutputInfo(o);
	}
	return best;
}
/* the monitor's own (preferred) mode */
static const XRRModeInfo *rr_native(XRRScreenResources *r, XRROutputInfo *o)
{
	const XRRModeInfo *n = NULL;
	if (o->npreferred > 0) n = mode_info(r, o->modes[0]);
	for (int i = 0; !n && i < o->nmode; i++) { const XRRModeInfo *m = mode_info(r, o->modes[i]); if (m && (!n || (long)m->width * m->height > (long)n->width * n->height)) n = m; }
	return n;
}
static int rr_open(XRRScreenResources **r, XRROutputInfo **o, RROutput *out)
{
	int ev, er;
	if (!(dpy = open_display())) return 2;
	if (!XRRQueryExtension(dpy, &ev, &er)) { fprintf(stderr, "rudolf-display: no RandR\n"); return 2; }
	/* the server accepts transforms (scaling) only from clients that said they speak RandR 1.3 or later */
	int ma = 1, mi = 5; XRRQueryVersion(dpy, &ma, &mi);
	if (ma < 1 || (ma == 1 && mi < 3)) fprintf(stderr, "rudolf-display: RandR %d.%d cannot scale\n", ma, mi);
	*r = XRRGetScreenResourcesCurrent(dpy, DefaultRootWindow(dpy));
	if (!*r || !(*o = rr_output(*r, out))) { fprintf(stderr, "rudolf-display: no monitor found\n"); return 2; }
	return 0;
}
/* --modes: {"output":..,"native":"WxH","current":{"w":..,"h":..,"hz":..},"modes":[{"w":..,"h":..,"hz":[..]},..]} */
static int list_modes(void)
{
	XRRScreenResources *r; XRROutputInfo *o; RROutput out;
	if (rr_open(&r, &o, &out)) return 2;
	const XRRModeInfo *n = rr_native(r, o), *cur = NULL;
	if (o->crtc) { XRRCrtcInfo *c = XRRGetCrtcInfo(dpy, r, o->crtc); if (c) { cur = mode_info(r, c->mode); XRRFreeCrtcInfo(c); } }
	printf("{\"ok\":true,\"output\":\"%.40s\",\"native\":\"%ux%u\"", o->name, n ? n->width : 0, n ? n->height : 0);
	if (cur) printf(",\"current\":{\"w\":%u,\"h\":%u,\"hz\":%.2f}", cur->width, cur->height, mode_hz(cur));
	printf(",\"modes\":[");
	int first = 1;
	for (int i = 0; i < o->nmode; i++) {
		const XRRModeInfo *m = mode_info(r, o->modes[i]); if (!m) continue;
		int dup = 0; for (int k = 0; k < i; k++) { const XRRModeInfo *p = mode_info(r, o->modes[k]); if (p && p->width == m->width && p->height == m->height) dup = 1; }
		if (dup) continue;
		printf("%s{\"w\":%u,\"h\":%u,\"hz\":[", first ? "" : ",", m->width, m->height); first = 0;
		int f2 = 1;
		for (int k = i; k < o->nmode; k++) { const XRRModeInfo *p = mode_info(r, o->modes[k]); if (p && p->width == m->width && p->height == m->height) { printf("%s%.2f", f2 ? "" : ",", mode_hz(p)); f2 = 0; } }
		printf("]}");
	}
	printf("]}\n");
	return 0;
}
static int mode_errors;
static int mode_error(Display *d, XErrorEvent *e)
{
	char t[120]; XGetErrorText(d, e->error_code, t, sizeof t);
	fprintf(stderr, "rudolf-display: --mode: X error %s (request %d.%d)\n", t, e->request_code, e->minor_code); mode_errors++; return 0;
}
static void write_file(const char *path, const char *text) { FILE *f = fopen(path, "w"); if (f) { fputs(text, f); fclose(f); } }
/* --mode WxH|auto HZ: the monitor's mode of that size with the nearest refresh rate. Writes
   /run/rudolf/screen-actual. A size the monitor does not have is not scaled here (Xorg's scaling is not
   dependable on every graphics card): exit status 3, and the session uses the software display instead. */
static int set_mode(const char *res, double hz)
{
	XRRScreenResources *r; XRROutputInfo *o; RROutput out;
	if (rr_open(&r, &o, &out)) return 2;
	const XRRModeInfo *n = rr_native(r, o), *pick = NULL;
	if (!n) return 2;
	unsigned W = 0, H = 0;
	if (!res || sscanf(res, "%ux%u", &W, &H) != 2 || W < 320 || H < 200 || W > 8192 || H > 8192) { W = n->width; H = n->height; }
	if (hz < 10 || hz > 500) hz = 60;
	for (int i = 0; i < o->nmode; i++) {
		const XRRModeInfo *m = mode_info(r, o->modes[i]);
		if (m && m->width == W && m->height == H && !(m->modeFlags & RR_Interlace) && (!pick || fabs(mode_hz(m) - hz) < fabs(mode_hz(pick) - hz))) pick = m;
	}
	if (!pick) { fprintf(stderr, "rudolf-display: the monitor has no %ux%u mode\n", W, H); return 3; }
	RRCrtc crtc = o->crtc ? o->crtc : o->ncrtc ? o->crtcs[0] : 0;
	if (!crtc) { fprintf(stderr, "rudolf-display: the monitor has no display controller\n"); return 2; }
	XSetErrorHandler(mode_error);
	XGrabServer(dpy);
	XRRSetCrtcConfig(dpy, r, crtc, CurrentTime, 0, 0, None, RR_Rotate_0, NULL, 0);
	unsigned long mmw = o->mm_width ? o->mm_width : W * 254 / 960, mmh = o->mm_height ? o->mm_height : H * 254 / 960;
	XRRSetScreenSize(dpy, DefaultRootWindow(dpy), W, H, (int)mmw, (int)mmh);
	Status st = XRRSetCrtcConfig(dpy, r, crtc, CurrentTime, 0, 0, pick->id, RR_Rotate_0, &out, 1);
	XSetWindowBackground(dpy, DefaultRootWindow(dpy), BlackPixel(dpy, DefaultScreen(dpy)));
	XClearWindow(dpy, DefaultRootWindow(dpy));
	XUngrabServer(dpy); XSync(dpy, False);
	char b[160];
	snprintf(b, sizeof b, "%u %u %.2f native %ux%u\n", W, H, mode_hz(pick), pick->width, pick->height); write_file("/run/rudolf/screen-actual", b);
	printf("%s", b);
	return st == 0 && !mode_errors ? 0 : 1;
}

/* ------------------------------------------------------------ 1.6.1 Part 1: several monitors (RandR)
 * Up to three monitors, side by side from the left, top-aligned: the main one (the taskbar's tray, the desktop's icons, the start
 * menu) at 0,0, the others to its right in the order chosen in Settings › Display › Displays; each shows one of the three
 * workspaces. The arrangement is kept per set of monitors in /etc/rudolf-monitors (made by screenctl arrange), a line each:
 *   KEY <tab> NAME=WS,NAME=WS[,NAME=WS]        KEY: the monitors' names, sorted, joined by '+'; the list from the left, the first the main
 * Without a line for the set: the built-in panel (eDP, LVDS, DSI) first, then the others in the graphics card's order, showing 1, 2, 3.
 *   rudolf-display --arrange        (Xorg) light every connected monitor (up to three) side by side as above; write the list
 *   rudolf-display --monitors       the monitors as the X server has them (RandR 1.5's monitors: also those made by xrandr
 *                                   --setmonitor, as the tests do), JSON: {"key":..,"monitors":[{"name","x","y","w","h","ws","main"},..]}
 *   rudolf-display --monitors-plan  (the tests) "NAME W H" lines on stdin, the conf's file as RUDOLF_MON_CONF: the plan, JSON
 * --input (Xorg) does --arrange again when a monitor is plugged in or out, or the arrangement changes, and keeps
 * /run/rudolf/monitors (that JSON, which screenctl status passes to the desktop) current; the software display has one monitor.
 * Linux apps' windows and games (this window manager's) go on the main monitor. */
#define MONMAX 3
typedef struct { char name[40]; int w, h, x, y, ws, main; RROutput out; RRMode mode; } MonOut;
static const char *mon_conf(void) { const char *e = getenv("RUDOLF_MON_CONF"); return e && *e ? e : "/etc/rudolf-monitors"; }
static const char *mon_run(void) { const char *e = getenv("RUDOLF_MON_RUN"); return e && *e ? e : NULL; }   /* (the tests: another place) */
static int mon_name_ok(const char *s) { if (!*s || strlen(s) >= 40) return 0; for (; *s; s++) if (!isalnum((unsigned char)*s) && !strchr("-_.:", *s)) return 0; return 1; }
static int mon_internal(const char *n) { return !strncasecmp(n, "eDP", 3) || !strncasecmp(n, "LVDS", 4) || !strncasecmp(n, "DSI", 3); }
static int mon_cmp(const void *a, const void *b) { return strcmp(((const MonOut *)a)->name, ((const MonOut *)b)->name); }
/* the set's key: the names, sorted, joined by '+' */
static void mon_key(const MonOut *m, int n, char *key, size_t ks)
{
	MonOut s[MONMAX]; memcpy(s, m, n * sizeof *m); qsort(s, n, sizeof *s, mon_cmp);
	key[0] = 0; for (int i = 0; i < n; i++) { size_t l = strlen(key); snprintf(key + l, ks - l, "%s%s", i ? "+" : "", s[i].name); }
}
/* the saved arrangement for the key (the line's second field), or "" */
static void mon_spec(const char *key, char *spec, size_t ss)
{
	spec[0] = 0; FILE *f = fopen(mon_conf(), "r"); if (!f) return;
	char line[512]; size_t kl = strlen(key);
	while (fgets(line, sizeof line, f)) if (!strncmp(line, key, kl) && line[kl] == '\t') { snprintf(spec, ss, "%s", line + kl + 1); spec[strcspn(spec, "\r\n")] = 0; }
	fclose(f);
}
/* order the monitors and give each its workspace: the saved arrangement when it names every one of them, each a different workspace */
static void mon_plan(MonOut *m, int n)
{
	char key[200], spec[300]; mon_key(m, n, key, sizeof key); mon_spec(key, spec, sizeof spec);
	MonOut o[MONMAX]; int k = 0, used = 0, ok = spec[0] != 0;
	for (char *p = spec, *e; ok && *p && k < n; p = *e ? e + 1 : e) {
		e = p + strcspn(p, ","); char it[64]; snprintf(it, sizeof it, "%.*s", (int)(e - p), p);
		char *eq = strchr(it, '='); int ws = eq ? atoi(eq + 1) : 0; if (eq) *eq = 0;
		int at = -1; for (int i = 0; i < n; i++) if (!strcmp(m[i].name, it)) at = i;
		if (at < 0 || ws < 1 || ws > MONMAX || (used & (1 << ws))) { ok = 0; break; }
		for (int j = 0; j < k; j++) if (!strcmp(o[j].name, it)) ok = 0;
		used |= 1 << ws; o[k] = m[at]; o[k++].ws = ws;
	}
	if (!ok || k != n) {
		k = 0; for (int i = 0; i < n; i++) if (mon_internal(m[i].name)) o[k++] = m[i];
		for (int i = 0; i < n; i++) if (!mon_internal(m[i].name)) o[k++] = m[i];
		for (int i = 0; i < n; i++) o[i].ws = i + 1;
	}
	int x = 0; for (int i = 0; i < n; i++) { o[i].x = x; o[i].y = 0; o[i].main = !i; x += o[i].w; }
	memcpy(m, o, n * sizeof *m);
}
static void mon_json(const MonOut *m, int n, char *b, size_t bs)
{
	char key[200]; mon_key(m, n, key, sizeof key); size_t l = snprintf(b, bs, "{\"key\":\"%s\",\"monitors\":[", key);
	for (int i = 0; i < n && l < bs; i++) l += snprintf(b + l, bs - l, "%s{\"name\":\"%s\",\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"ws\":%d,\"main\":%s}", i ? "," : "", m[i].name, m[i].x, m[i].y, m[i].w, m[i].h, m[i].ws, m[i].main ? "true" : "false");
	if (l < bs) snprintf(b + l, bs - l, "]}\n");
}
/* --monitors-plan (the tests): "NAME W H" lines on stdin */
static int mon_plan_cmd(void)
{
	MonOut m[MONMAX]; int n = 0; char line[128];
	while (n < MONMAX && fgets(line, sizeof line, stdin)) { memset(&m[n], 0, sizeof m[n]); if (sscanf(line, "%39s %d %d", m[n].name, &m[n].w, &m[n].h) == 3 && mon_name_ok(m[n].name)) n++; }
	if (!n) return 1; mon_plan(m, n); char b[2048]; mon_json(m, n, b, sizeof b); fputs(b, stdout); return 0;
}
/* the monitors the X server has now (RandR 1.5), from the left; their workspaces as planned (the saved arrangement, by name) */
typedef struct { Atom name; Bool primary, automatic; int noutput, x, y, width, height, mwidth, mheight; RROutput *outputs; } MonInfo15;
static int mon_now(MonOut *m)
{
	MonInfo15 *(*getmon)(Display *, Window, Bool, int *) = (MonInfo15 *(*)(Display *, Window, Bool, int *))dlsym(RTLD_DEFAULT, "XRRGetMonitors");
	void (*freemon)(MonInfo15 *) = (void (*)(MonInfo15 *))dlsym(RTLD_DEFAULT, "XRRFreeMonitors");
	int n = 0, k = 0; MonInfo15 *mi = getmon ? getmon(dpy, DefaultRootWindow(dpy), True, &n) : NULL;
	for (int i = 0; mi && i < n && k < MONMAX; i++) {
		if (mi[i].width <= 0 || mi[i].height <= 0) continue;
		memset(&m[k], 0, sizeof m[k]); char *an = XGetAtomName(dpy, mi[i].name); snprintf(m[k].name, sizeof m[k].name, "%s", an && mon_name_ok(an) ? an : "monitor");
		if (an) XFree(an); m[k].x = mi[i].x; m[k].y = mi[i].y; m[k].w = mi[i].width; m[k].h = mi[i].height; k++;
	}
	if (mi && freemon) freemon(mi);
	if (!k) { memset(&m[0], 0, sizeof m[0]); snprintf(m[0].name, sizeof m[0].name, "screen"); m[0].w = DisplayWidth(dpy, DefaultScreen(dpy)); m[0].h = DisplayHeight(dpy, DefaultScreen(dpy)); k = 1; }
	/* from the left (then the top); workspaces and the main one from the plan, matched by name */
	for (int i = 1; i < k; i++) for (int j = i; j > 0 && (m[j].x < m[j - 1].x || (m[j].x == m[j - 1].x && m[j].y < m[j - 1].y)); j--) { MonOut t = m[j]; m[j] = m[j - 1]; m[j - 1] = t; }
	MonOut p[MONMAX]; memcpy(p, m, k * sizeof *m); mon_plan(p, k);
	for (int i = 0; i < k; i++) { m[i].ws = i + 1; m[i].main = 0; for (int j = 0; j < k; j++) if (!strcmp(p[j].name, m[i].name)) { m[i].ws = p[j].ws; m[i].main = p[j].main; } }
	{ int any = 0; for (int i = 0; i < k; i++) any |= m[i].main; if (!any) m[0].main = 1; }
	return k;
}
/* /run/rudolf/display/monitors, when it changed (readable by the desktop user: rudolf-native reads it) */
static void mon_write(void)
{
	MonOut m[MONMAX]; int n = mon_now(m); char b[2048]; mon_json(m, n, b, sizeof b);
	MAINW = MAINH = 0; for (int i = 0; i < n; i++) if (m[i].main && n > 1) { MAINW = m[i].w; MAINH = m[i].h; }
	static char last[2048]; if (!strcmp(b, last)) return; snprintf(last, sizeof last, "%s", b);
	if (!mon_run()) { if (dput("monitors", b, strlen(b))) return; }
	else { char t[300]; snprintf(t, sizeof t, "%s.t", mon_run()); FILE *f = fopen(t, "w"); if (!f) return;
		fputs(b, f); fclose(f); chmod(t, 0644); rename(t, mon_run()); }
	fprintf(stderr, "rudolf-display: monitors %s", b);
}
static int mon_main_mode(RRMode *pick, XRRScreenResources *r, XRROutputInfo *o)
{
	/* the main monitor keeps the size Settings › Display › Resolution chose (/run/rudolf/screen-actual, set by --mode) */
	unsigned W = 0, H = 0; FILE *f = fopen("/run/rudolf/screen-actual", "r"); if (f) { if (fscanf(f, "%u %u", &W, &H) != 2) W = H = 0; fclose(f); }
	if (o->crtc) { XRRCrtcInfo *c = XRRGetCrtcInfo(dpy, r, o->crtc); if (c) { const XRRModeInfo *mi = mode_info(r, c->mode); if (mi && mi->width == W && mi->height == H) { *pick = c->mode; XRRFreeCrtcInfo(c); return 1; } XRRFreeCrtcInfo(c); } }
	return 0;
}
/* --arrange (Xorg): every connected monitor lit, side by side; 0: done or nothing to change */
static int mon_arrange(void)
{
	Window root = DefaultRootWindow(dpy); XRRScreenResources *r = XRRGetScreenResources(dpy, root); if (!r) return 2;
	MonOut m[MONMAX]; int n = 0, noff = 0;   /* (noff: outputs lit that will not be: not connected, or beyond three) */
	for (int i = 0; i < r->noutput; i++) {
		XRROutputInfo *o = XRRGetOutputInfo(dpy, r, r->outputs[i]); if (!o) continue;
		const XRRModeInfo *nm = o->connection == RR_Connected && o->nmode > 0 ? rr_native(r, o) : NULL;
		if (nm && n < MONMAX && mon_name_ok(o->name)) { memset(&m[n], 0, sizeof m[n]); snprintf(m[n].name, sizeof m[n].name, "%s", o->name); m[n].out = r->outputs[i]; m[n].mode = nm->id; m[n].w = nm->width; m[n].h = nm->height; n++; }
		else if (o->crtc) noff++;
		XRRFreeOutputInfo(o);
	}
	if (!n) { XRRFreeScreenResources(r); return 0; }
	mon_plan(m, n);
	{ XRROutputInfo *o = XRRGetOutputInfo(dpy, r, m[0].out); RRMode pm; if (o && mon_main_mode(&pm, r, o)) { const XRRModeInfo *mi = mode_info(r, pm); if (mi) { m[0].mode = pm; m[0].w = mi->width; m[0].h = mi->height; } } if (o) XRRFreeOutputInfo(o); }
	int x = 0, W = 0, H = 0; for (int i = 0; i < n; i++) { m[i].x = x; x += m[i].w; W = x; if (m[i].h > H) H = m[i].h; }
	int minw, minh, maxw = 0, maxh = 0; XRRGetScreenSizeRange(dpy, root, &minw, &minh, &maxw, &maxh);
	while (n > 1 && maxw > 0 && W > maxw) { n--; W = m[n - 1].x + m[n - 1].w; H = 0; for (int i = 0; i < n; i++) if (m[i].h > H) H = m[i].h; }
	/* nothing to do: each where it should be, nothing else lit, the screen that size */
	RRCrtc crtc[MONMAX] = {0}; int same = W == DisplayWidth(dpy, DefaultScreen(dpy)) && H == DisplayHeight(dpy, DefaultScreen(dpy)) && !noff;
	for (int i = 0; i < n; i++) {
		XRROutputInfo *o = XRRGetOutputInfo(dpy, r, m[i].out); if (!o) continue;
		if (o->crtc) { XRRCrtcInfo *c = XRRGetCrtcInfo(dpy, r, o->crtc); int taken = 0; for (int j = 0; j < i; j++) if (crtc[j] == o->crtc) taken = 1;
			if (!taken) crtc[i] = o->crtc; if (!c || c->x != m[i].x || c->y != 0 || c->mode != m[i].mode || c->noutput != 1 || c->rotation != RR_Rotate_0) same = 0; if (c) XRRFreeCrtcInfo(c); } else same = 0;
		XRRFreeOutputInfo(o);
	}
	if (same) { XRRFreeScreenResources(r); return 0; }
	XSetErrorHandler(mode_error); mode_errors = 0; XGrabServer(dpy);
	/* every controller off first (a clone of the first monitor, as Xorg starts, or one beyond the new size), then the screen's size, then each on */
	for (int i = 0; i < r->ncrtc; i++) { XRRCrtcInfo *c = XRRGetCrtcInfo(dpy, r, r->crtcs[i]); if (c && c->mode) XRRSetCrtcConfig(dpy, r, r->crtcs[i], CurrentTime, 0, 0, None, RR_Rotate_0, NULL, 0); if (c) XRRFreeCrtcInfo(c); }
	XRRSetScreenSize(dpy, root, W, H, W * 254 / 960, H * 254 / 960);
	for (int i = 0; i < n; i++) {
		XRROutputInfo *o = XRRGetOutputInfo(dpy, r, m[i].out); if (!o) continue;
		RRCrtc c = crtc[i]; for (int k = 0; !c && k < o->ncrtc; k++) { int t = 0; for (int j = 0; j < n; j++) if (j != i && crtc[j] == o->crtcs[k]) t = 1; if (!t) c = o->crtcs[k]; }
		crtc[i] = c; if (c) XRRSetCrtcConfig(dpy, r, c, CurrentTime, m[i].x, 0, m[i].mode, RR_Rotate_0, &m[i].out, 1);
		else fprintf(stderr, "rudolf-display: no display controller left for %s\n", m[i].name);
		XRRFreeOutputInfo(o);
	}
	XSetWindowBackground(dpy, root, BlackPixel(dpy, DefaultScreen(dpy))); XClearWindow(dpy, root);
	XUngrabServer(dpy); XSync(dpy, False); XSetErrorHandler(x_error);
	fprintf(stderr, "rudolf-display: %d monitor(s) arranged, %dx%d%s\n", n, W, H, mode_errors ? " (with errors)" : "");
	XRRFreeScreenResources(r); return mode_errors ? 1 : 0;
}
/* (--input) a monitor plugged in or out, or the arrangement saved anew: arranged again (Xorg only), the list written */
static int mon_rrev = -1, mon_gpu; static long long mon_due, mon_conf_mt;
static void mon_watch(int gpu)
{
	int er; mon_gpu = gpu; if (!XRRQueryExtension(dpy, &mon_rrev, &er)) { mon_rrev = -1; return; }
	void (*sel)(Display *, Window, int) = (void (*)(Display *, Window, int))dlsym(RTLD_DEFAULT, "XRRSelectInput");
	if (sel) sel(dpy, DefaultRootWindow(dpy), 1 /* RRScreenChangeNotifyMask */ | 4 /* RROutputChangeNotifyMask */);
	if (gpu) mon_arrange(); mon_write();
}
static void mon_event(XEvent *e, long long t)
{
	if (mon_rrev < 0 || (e->type != mon_rrev && e->type != mon_rrev + 1)) return;
	void (*upd)(XEvent *) = (void (*)(XEvent *))dlsym(RTLD_DEFAULT, "XRRUpdateConfiguration"); if (upd) upd(e);
	if (!mon_due) mon_due = t + 700;   /* (several events come together: once, a moment later) */
}
static void mon_tick(long long t)
{
	if (mon_rrev < 0) return;
	struct stat st; long long mt = !stat(mon_conf(), &st) ? (long long)st.st_mtime * 1000 + st.st_mtim.tv_nsec / 1000000 : 0;
	if (mt != mon_conf_mt) { if (mon_conf_mt || mt) mon_due = t; mon_conf_mt = mt; }
	if (!mon_due || t < mon_due) return;
	mon_due = 0; if (mon_gpu) mon_arrange(); mon_write(); xw = DisplayWidth(dpy, DefaultScreen(dpy)); xh = DisplayHeight(dpy, DefaultScreen(dpy)); fit_windows();
}

/* --clip-get: ask the clipboard's owner for its text (UTF8_STRING) and print it */
static int clip_get(void)
{
	if (!(dpy = open_display())) return 2;
	Atom clip = XInternAtom(dpy, "CLIPBOARD", False), utf8 = XInternAtom(dpy, "UTF8_STRING", False), prop = XInternAtom(dpy, "RUDOLF_CLIP", False);
	if (XGetSelectionOwner(dpy, clip) == None) return 0;          /* nothing copied */
	Window w = XCreateSimpleWindow(dpy, DefaultRootWindow(dpy), 0, 0, 1, 1, 0, 0, 0);
	XConvertSelection(dpy, clip, utf8, prop, w, CurrentTime); XFlush(dpy);
	for (int i = 0; i < 200; i++) {                               /* up to 2 seconds */
		while (XPending(dpy)) {
			XEvent e; XNextEvent(dpy, &e);
			if (e.type != SelectionNotify || e.xselection.requestor != w) continue;
			if (e.xselection.property == None) return 0;
			Atom type; int fmt; unsigned long n, left; unsigned char *data = NULL;
			if (XGetWindowProperty(dpy, w, prop, 0, 4 << 20, False, AnyPropertyType, &type, &fmt, &n, &left, &data) == Success && data) {
				fwrite(data, 1, n * (fmt / 8), stdout); XFree(data);
			}
			return 0;
		}
		usleep(10000);
	}
	return 1;
}

/* 1.5.9 (plan 15.3): X authorization. Until 1.5.9 X was started with -ac, so every program on the computer, whoever
   ran it, could see the screen, read the keys and type into the desktop. Now X needs authorization: the session makes
   a cookie only root can read (--xcookie) and gives the display, by user, to root, the desktop's user and the
   signed-in account's own Linux user (--xallow, rudolfd at sign-in); signing out takes it away (--xdeny). */
static int x_cookie(const char *path)
{
	unsigned char k[16]; int r = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
	if (r < 0 || read(r, k, sizeof k) != (ssize_t)sizeof k) { if (r >= 0) close(r); return 1; }
	close(r);
	/* an Xauthority entry: family FamilyWild (any address), no address, no display number (any), the cookie */
	static const char nm[] = "MIT-MAGIC-COOKIE-1"; unsigned char b[64]; size_t o = 0;
	b[o++] = 0xff; b[o++] = 0xff; b[o++] = 0; b[o++] = 0;
	b[o++] = 0; b[o++] = 0;
	b[o++] = 0; b[o++] = sizeof nm - 1; memcpy(b + o, nm, sizeof nm - 1); o += sizeof nm - 1;
	b[o++] = 0; b[o++] = sizeof k; memcpy(b + o, k, sizeof k); o += sizeof k;
	char t[600]; snprintf(t, sizeof t, "%s.tmp", path); unlink(t);
	int f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
	if (f < 0 || write(f, b, o) != (ssize_t)o) { if (f >= 0) close(f); unlink(t); return 1; }
	close(f); if (rename(t, path)) { unlink(t); return 1; }
	return 0;
}
static int x_access(int add, int n, char **users)
{
	if (!(dpy = open_display())) return 2;
	int bad = 0;
	for (int i = 0; i < n; i++) {
		if (!users[i][0] || strlen(users[i]) > 32 || strpbrk(users[i], " :/\n")) { bad = 1; continue; }
		XServerInterpretedAddress si = { (int)strlen("localuser"), (int)strlen(users[i]), "localuser", users[i] };
		XHostAddress h = { FamilyServerInterpreted, (int)sizeof si, (char *)&si };
		if (add) XAddHost(dpy, &h); else XRemoveHost(dpy, &h);
	}
	XSync(dpy, False);
	return bad || x_errors_seen ? 1 : 0;
}

int main(int argc, char **argv)
{
	if (argc > 2 && !strcmp(argv[1], "--xcookie")) return x_cookie(argv[2]);
	if (argc > 2 && (!strcmp(argv[1], "--xallow") || !strcmp(argv[1], "--xdeny"))) return x_access(argv[1][3] == 'a', argc - 2, argv + 2);
	if (argc > 1 && !strcmp(argv[1], "--size")) { fb_open(); printf("%d %d\n", fbw, fbh); return 0; }
	if (argc > 1 && !strcmp(argv[1], "--xsize")) {
		if (!(dpy = open_display())) return 2;
		printf("%d %d\n", DisplayWidth(dpy, DefaultScreen(dpy)), DisplayHeight(dpy, DefaultScreen(dpy))); return 0;
	}
	if (argc > 1 && !strcmp(argv[1], "--shot")) return shot();
	if (argc > 1 && !strcmp(argv[1], "--modes")) return list_modes();
	if (argc > 1 && !strcmp(argv[1], "--clip-get")) return clip_get();
	/* where the pointer is (for tests and support): "x y" */
	if (argc > 1 && !strcmp(argv[1], "--pointer")) {
		if (!(dpy = open_display())) return 2;
		Window r, c; int rx, ry, wx, wy; unsigned m;
		if (!XQueryPointer(dpy, DefaultRootWindow(dpy), &r, &c, &rx, &ry, &wx, &wy, &m)) return 1;
		printf("%d %d\n", rx, ry); return 0;
	}
	if (argc > 2 && !strcmp(argv[1], "--read")) return read_cmd(argv[2]);
	if (argc > 1 && !strcmp(argv[1], "--devices")) return geteuid() ? 2 : (give_devices(), 0);
	if (argc > 2 && !strcmp(argv[1], "--cards")) return cards_cmd(argv[2]);
	if (argc > 2 && !strcmp(argv[1], "--xuser")) return xuser_cmd(argc - 2, argv + 2);
	if (argc > 1 && !strcmp(argv[1], "--xback")) return geteuid() ? 2 : x_back(argc > 2 && !strcmp(argv[2], "all"));
	if (argc > 1 && !strcmp(argv[1], "--xlog")) return xlog_cmd(argc > 2 && !strcmp(argv[2], "say"));
	if (argc > 2 && !strcmp(argv[1], "--console")) { console(!strcmp(argv[2], "text")); return 0; }
	if (argc > 3 && !strcmp(argv[1], "--mode")) return set_mode(argv[2], atof(argv[3]));
	if (argc > 1 && !strcmp(argv[1], "--monitors-plan")) return mon_plan_cmd();
	if (argc > 1 && !strcmp(argv[1], "--monitors")) { if (!(dpy = open_display())) return 2; MonOut m[MONMAX]; int n = mon_now(m); char b[2048]; mon_json(m, n, b, sizeof b); fputs(b, stdout); return 0; }
	if (argc > 1 && !strcmp(argv[1], "--arrange")) { if (!(dpy = open_display())) return 2; int ev, er; if (!XRRQueryExtension(dpy, &ev, &er)) return 2; int rc = mon_arrange(); if (mon_run()) mon_write(); return rc; }   /* (1.6.5: the list is --input's to write, as its own user: root writes nothing in its folder) */
	{ const char *e = getenv("RUDOLF_FPS"); int f = e ? atoi(e) : 0; if (f >= 10 && f <= 240) frame_ms = 1000 / f; }
	/* 1.6.5: the display as its own user, or (tests, and the session's way out) as root */
	if (argc > 2 && !strcmp(argv[1], "--user")) { if (become_user(!strcmp(argv[2], "--input"))) return 3; argv++; argc--; }
	else if (argc > 1 && geteuid() == 0 && (!strcmp(argv[1], "--input") || argv[1][0] == '/')) { folder_make(0, 0, !any_left(DISP_UID, 0)); if (argv[1][0] == '/') console(0); }
	/* (a word it does not know, or one without what goes with it, is never taken for the picture's file: root would take the folder) */
	if (argc < 2 || (strcmp(argv[1], "--input") && argv[1][0] != '/')) { fprintf(stderr, "usage: rudolf-display [--user] XWD-FILE | --input | --size | --xsize | --shot\n"); return 1; }
	int input_only = !strcmp(argv[1], "--input"); input_only_g = input_only;
	int fev = 0, ferr;
	if (input_only) {
		if (!(dpy = open_display())) return 2;
		xw = DisplayWidth(dpy, DefaultScreen(dpy)); xh = DisplayHeight(dpy, DefaultScreen(dpy));
	} else {
		fb_open();
		fbmem = mmap(NULL, fblen, PROT_READ | PROT_WRITE, MAP_SHARED, fbfd, 0);
		if (fbmem == MAP_FAILED) { perror("mmap fb"); return 2; }
		int xf = -1;
		for (int i = 0; i < 200 && xf < 0; i++) { xf = open(argv[1], O_RDONLY); if (xf < 0) usleep(50000); }
		if (xf < 0) { perror(argv[1]); return 2; }
		struct stat st; fstat(xf, &st);
		const uint8_t *xmap = mmap(NULL, st.st_size, PROT_READ, MAP_SHARED, xf, 0);
		if (xmap == MAP_FAILED) { perror("mmap xwd"); return 2; }
		uint32_t hsize = be32(xmap), ncol = be32(xmap + 19 * 4);
		xw = be32(xmap + 16); xh = be32(xmap + 20); xbpp = be32(xmap + 44); xstride = be32(xmap + 48);
		if (xbpp != 32) { fprintf(stderr, "rudolf-display: Xvfb must use depth 24 (32 bpp), got %d\n", xbpp); return 2; }
		xpix = xmap + hsize + ncol * 12;
		shadow = calloc((size_t)xw * xh, 4);
		memset(shadow, 0xFF, (size_t)xw * xh * 4); /* force first full copy */
		scale_setup();
		if (!(dpy = open_display())) return 2;
		if (XFixesQueryExtension(dpy, &fev, &ferr)) XFixesSelectCursorInput(dpy, DefaultRootWindow(dpy), 1);
		fetch_cursor();
		/* (the kernel console kept from drawing over us or eating keys: console(0), before this was a user's; Xorg does it itself) */
	}
	signal(SIGTERM, on_sig); signal(SIGINT, on_sig); signal(SIGHUP, SIG_IGN);
	sh_ready();   /* (libXext, before the fence: no library is opened after it) */
	fence_up();   /* (1.6.5 Part 8, item 2: before the first look at an app's window) */

	long long last_scan = 0, last_set = 0, last_wmchk = 0, last_change = now_ms();
	int win_events = 0;
	XSelectInput(dpy, DefaultRootWindow(dpy), SubstructureNotifyMask);
	wm_begin();
	mon_watch(input_only);   /* (1.6.1 Part 1: the monitors; arranged on Xorg) */
	while (!quit) {
		long long t = now_ms();
		if (t - last_scan > 2000 || (scan_soon && t >= scan_soon)) { scan_devices(); last_scan = t; }
		ask_again(t);
		power_tick(t);
		if (t - last_set > 1000) { read_settings(); fit_windows(); if (!input_only) gamma_poll(); last_set = t; }
		else if (xf_wm_due(t, last_wmchk)) { last_wmchk = t; if (wm_changed()) fit_windows(); }   /* (1.6.2 Part 29: more often during a drag) */
		mon_tick(t);   /* (1.6.1 Part 1) */
		struct pollfd pf[MAXDEV + 1];
		for (int i = 0; i < ndev; i++) pf[i].fd = devs[i].fd, pf[i].events = POLLIN;
		pf[ndev].fd = ConnectionNumber(dpy); pf[ndev].events = POLLIN;
		int idle = t - last_change > 1000;
		poll(pf, ndev + 1, input_only ? (scan_soon ? 100 : 250) : idle ? (frame_ms > 30 ? frame_ms : 30) : frame_ms);
		for (int i = 0; i < ndev; i++) {
			if (!(pf[i].revents & (POLLIN | POLLERR | POLLHUP))) continue;
			struct input_event ev[64];
			ssize_t n = read(devs[i].fd, ev, sizeof ev);
			if (n < 0 && errno != EAGAIN) { close(devs[i].fd); devs[i] = devs[--ndev]; i--; write_inputs(); continue; }
			for (int k = 0; k < n / (ssize_t)sizeof ev[0]; k++) handle_event(&devs[i], &ev[k]);
		}
		while (XPending(dpy)) {
			XEvent xe; XNextEvent(dpy, &xe);
			if (xe.type == MapNotify || xe.type == UnmapNotify || xe.type == DestroyNotify) win_events = 1;
			/* 1.5.2: a window that resizes itself (a game going full screen or back to a window) */
			if (xe.type == ConfigureNotify && xe.xconfigure.window != xe.xconfigure.event && !xe.xconfigure.override_redirect) win_events = 1;
			/* 1.5.2: full screen (and the other states) asked for by a window, as EWMH says */
			if (xe.type == ClientMessage && xe.xclient.format == 32) { wm_atoms(); if (xa_message(&xe.xclient)) win_events = 1; else if (xe.xclient.message_type == A_NSTATE) { net_state_request(xe.xclient.window, xe.xclient.data.l[0], (Atom)xe.xclient.data.l[1], (Atom)xe.xclient.data.l[2]); win_events = 1; } }
			if (XA.w && (xe.type == MotionNotify || xe.type == ButtonPress || xe.type == ButtonRelease || xe.type == KeyPress)) xa_event(&xe);   /* (1.6.2 Part 29: the app's own drag) */
			if (fev && xe.type == fev + 1) { restore_cursor_area(); fetch_cursor(); draw_cursor(); }
			mon_event(&xe, t);
		}
		if (win_events) { win_events = 0; fit_windows(); }
		if (input_only) {
			/* the screen size can change (another monitor, a mode set by Xorg) */
			xw = DisplayWidth(dpy, DefaultScreen(dpy)); xh = DisplayHeight(dpy, DefaultScreen(dpy));
			continue;
		}
		Window r, c; int rx, ry, wx, wy; unsigned m;
		if (XQueryPointer(dpy, DefaultRootWindow(dpy), &r, &c, &rx, &ry, &wx, &wy, &m) && (rx != curx || ry != cury)) {
			restore_cursor_area(); curx = rx; cury = ry; draw_cursor(); last_change = t;
		}
		/* the screen is updated at most frame_ms apart (Settings > Display > Frame rate) */
		static long long last_sync;
		long long t2 = now_ms();
		if (!blanked && t2 - last_sync >= frame_ms - 1) { last_sync = t2; if (sync_screen()) last_change = t; }
	}
	if (!input_only && geteuid() == 0) console(1);
	return 0;
}
