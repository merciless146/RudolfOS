/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 2): a screen with a refresh of its own, for the tests of the native desktop's compositor, on a computer without a graphics card. Xvfb and Xorg's
 * dummy driver have none: their X server makes one up (Present's "fake" clock, native-comp.inc's nc_clock). This is Xorg's dummy driver with one more thing: it tells Present when the
 * screen is refreshed, as a graphics card's driver does (modesetting): the time of the last refresh and its number, and a word at the one asked for. For the tests alone, never in a release.
 *   gcc -O2 -fPIC -shared $(pkg-config --cflags xorg-server) -o MODULES/drivers/dummy_drv.so vbldrv.c      and in xorg.conf: Section "Files"  ModulePath "MODULES,/usr/lib/xorg/modules"
 *   VBL_SAY=FILE    while it holds "off" the monitor counts as gone (Present makes a clock up, one tick a second); "dead": no refresh is ever told
 *   VBL_HZ=59.94    how often    VBL_LOG=FILE  how many refreshes were asked for, and how many of those the X server got to more than 2 ms late     GPL-2.0-or-later. */
#include <xorg-server.h>
#include <xf86.h>
#include <xf86Module.h>
#include <xf86Priv.h>
#include <randrstr.h>
#include <present.h>
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/timerfd.h>
#include <time.h>
#include <unistd.h>

#define REAL "/usr/lib/xorg/modules/drivers/dummy_drv.so"
static double HZ_ = 59.94; static int TFD = -1; static unsigned ASKED, LATE;
static struct { uint64_t id, msc; } Q[64]; static int NQ;
static uint64_t now_us(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (uint64_t)t.tv_sec * 1000000 + (uint64_t)t.tv_nsec / 1000; }
static uint64_t at(uint64_t msc) { return (uint64_t)((double)msc * 1e6 / HZ_); }
static uint64_t last(void) { uint64_t n = now_us(), m = (uint64_t)((double)n * HZ_ / 1e6); while (at(m) > n) m--; while (at(m + 1) <= n) m++; return m; }
static void arm(void)
{
	uint64_t m = 0; for (int i = 0; i < NQ; i++) if (!m || Q[i].msc < m) m = Q[i].msc; if (!m) return;
	uint64_t u = at(m); struct itimerspec t = { {0, 0}, { (time_t)(u / 1000000), (long)(u % 1000000) * 1000 } }; timerfd_settime(TFD, TFD_TIMER_ABSTIME, &t, NULL);
}
static void fired(int fd, int ready, void *d)
{
	(void)ready; (void)d; uint64_t v; if (read(fd, &v, sizeof v) < 0) return; uint64_t m = last(); if (now_us() - at(m) > 2000) LATE++;
	for (int i = 0; i < NQ;) if (Q[i].msc <= m) { uint64_t id = Q[i].id; Q[i] = Q[--NQ]; present_event_notify(id, at(m), m); i = 0; } else i++;
	arm(); const char *f = getenv("VBL_LOG"); FILE *o = f && ASKED % 20 == 0 ? fopen(f, "w") : NULL; if (o) { fprintf(o, "asked %u late %u\n", ASKED, LATE); fclose(o); }
}
static char say(void) { const char *f = getenv("VBL_SAY"); FILE *i = f ? fopen(f, "r") : NULL; int c = i ? fgetc(i) : 0; if (i) fclose(i); return (char)(c == EOF ? 0 : c); }
static RRCrtcPtr crtc_of(WindowPtr w) { return say() == 'o' ? NULL : RRFirstEnabledCrtc(w->drawable.pScreen); }
static int get_um(RRCrtcPtr c, uint64_t *ust, uint64_t *msc) { (void)c; *msc = last(); *ust = at(*msc); return Success; }
static int queue(RRCrtcPtr c, uint64_t id, uint64_t msc) { (void)c; if (NQ == 64) return BadAlloc;
	ASKED++; if (say() == 'd') return Success;
	Q[NQ].id = id; Q[NQ++].msc = msc; arm(); return Success; }
static void drop(RRCrtcPtr c, uint64_t id, uint64_t msc) { (void)c; (void)msc; for (int i = 0; i < NQ; i++) if (Q[i].id == id) { Q[i] = Q[--NQ]; break; } }
static void flush(WindowPtr w) { (void)w; }
static present_screen_info_rec INFO = { .version = PRESENT_SCREEN_INFO_VERSION, .get_crtc = crtc_of, .get_ust_msc = get_um, .queue_vblank = queue, .abort_vblank = drop, .flush = flush };

static xf86ScreenInitProc *INIT0; static Bool (*PROBE0)(DriverPtr, int);
static Bool init(ScreenPtr s, int argc, char **argv)
{
	if (!INIT0(s, argc, argv)) return FALSE;
	const char *h = getenv("VBL_HZ"); if (h && atof(h) > 1) HZ_ = atof(h);
	TFD = timerfd_create(CLOCK_MONOTONIC, TFD_CLOEXEC | TFD_NONBLOCK); SetNotifyFd(TFD, fired, X_NOTIFY_READ, NULL); return present_screen_init(s, &INFO);
}
static Bool probe(DriverPtr d, int flags)
{
	Bool r = PROBE0(d, flags); for (int i = 0; i < xf86NumScreens; i++) if (xf86Screens[i]->ScreenInit != init) { INIT0 = xf86Screens[i]->ScreenInit; xf86Screens[i]->ScreenInit = init; } return r;
}
static void *setup(void *module, void *opts, int *maj, int *min)
{
	void *h = dlopen(REAL, RTLD_NOW | RTLD_LOCAL); XF86ModuleData *m = h ? dlsym(h, "dummyModuleData") : NULL; if (!m) { if (maj) *maj = LDR_NOENT; return NULL; }
	int n = xf86NumDrivers; void *r = m->setup(module, opts, maj, min); if (r && xf86NumDrivers > n) { DriverPtr d = xf86DriverList[xf86NumDrivers - 1]; PROBE0 = d->Probe; d->Probe = probe; } return r;
}
static XF86ModuleVersionInfo VERS = { "dummy", MODULEVENDORSTRING, MODINFOSTRING1, MODINFOSTRING2, XORG_VERSION_CURRENT, 0, 4, 0, ABI_CLASS_VIDEODRV, ABI_VIDEODRV_VERSION, MOD_CLASS_VIDEODRV, {0, 0, 0, 0} };
_X_EXPORT XF86ModuleData dummyModuleData = { &VERS, setup, NULL };
