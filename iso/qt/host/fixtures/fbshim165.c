/* (softpic165_t.sh) /dev/fb0 as a plain file, $FBFILE, of $FBW x $FBH at 32 bits, for rudolf-display on a machine without a screen. LD_PRELOAD. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <linux/fb.h>
#include <stdarg.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
static int fb = -1;
int open(const char *p, int fl, ...)
{
	int (*real)(const char *, int, ...) = (int (*)(const char *, int, ...))dlsym(RTLD_NEXT, "open"); va_list a; va_start(a, fl); int m = va_arg(a, int); va_end(a);
	if (!strcmp(p, "/dev/fb0")) return fb = real(getenv("FBFILE"), O_RDWR);
	return real(p, fl, m);
}
int open64(const char *p, int fl, ...) __attribute__((alias("open")));
int ioctl(int fd, unsigned long q, ...)
{
	int (*real)(int, unsigned long, ...) = (int (*)(int, unsigned long, ...))dlsym(RTLD_NEXT, "ioctl"); va_list a; va_start(a, q); void *x = va_arg(a, void *); va_end(a);
	int w = atoi(getenv("FBW")), h = atoi(getenv("FBH"));
	if (fd == fb && q == FBIOGET_VSCREENINFO) { struct fb_var_screeninfo *v = x; memset(v, 0, sizeof *v); v->xres = w; v->yres = h; v->bits_per_pixel = 32; v->red.offset = 16; return 0; }
	if (fd == fb && q == FBIOGET_FSCREENINFO) { struct fb_fix_screeninfo *f = x; memset(f, 0, sizeof *f); f->line_length = w * 4; f->smem_len = w * 4 * h; return 0; }
	return real(fd, q, x);
}
