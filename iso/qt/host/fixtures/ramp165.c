/* (softpic165_t.sh) the first screen's colour ramps: ramp165 show | zeros | noise | plain | night (as rudolf-native's Night light) | contrast */
#include <X11/Xlib.h>
#include <X11/extensions/Xrandr.h>
#include <stdio.h>
#include <string.h>
int main(int c, char **v)
{
	Display *d = XOpenDisplay(0); const char *m = c > 1 ? v[1] : "show"; if (!d) return 2;
	XRRScreenResources *r = XRRGetScreenResourcesCurrent(d, DefaultRootWindow(d)); XRRCrtcGamma *g = XRRGetCrtcGamma(d, r->crtcs[0]); unsigned n = 12345;
	if (strcmp(m, "show")) {
		for (int i = 0; i < g->size; i++) { unsigned short *q[3] = { &g->red[i], &g->green[i], &g->blue[i] }; static const double k[3] = { 1, .81, .56 };
			for (int j = 0; j < 3; j++) { double x = i / (g->size - 1.); if (*m == 'c') { x = (x - .5) * 1.35 + .5; x = x < 0 ? 0 : x > 1 ? 1 : x; }
				if (!strcmp(m, "night")) x *= k[j]; n = n * 1103515245 + 12345; *q[j] = *m == 'z' ? 0 : !strcmp(m, "noise") ? n >> 16 : (unsigned short)(x * 65535); } }
		XRRSetCrtcGamma(d, r->crtcs[0], g); XSync(d, 0);
	}
	printf("%d %d %d\n", g->red[g->size - 1], g->green[g->size - 1], g->blue[g->size - 1]); return 0;
}
