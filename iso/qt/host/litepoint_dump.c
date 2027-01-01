/* litepoint_dump: the native desktop's transition scenes (iso/sys/litepoint.h), for iso/qt/shell2/litepoint60_t.js to compare
   with the page's (desktop/litepoint60.js). Reads "KIND T FX FY FW FH SX SY SW SH BX BY DIR CORNER" lines; writes one JSON line
   each. The suite is the first argument (1.6.3 Part 34): lp (LitePoint, the default), reveal, fade or zoom (1.6.5: these two with "op", and "zoom" and "at" where they have them);
   the speed the second (1.6.4: fast, the default, normal or slow); a third, "from": BX BY is where the window was opened from too.
   gcc -O2 -o litepoint_dump litepoint_dump.c -lm.  GPL-2.0-or-later. */
#include <stdio.h>
#include <string.h>
#include "../../sys/litepoint.h"
int main(int argc, char **argv)
{
	void (*scene)(int, double, const LPGeo *, LPScene *) = lp_scene;
	if (argc > 1 && !strcmp(argv[1], "reveal")) scene = lp_reveal_scene; else if (argc > 1 && !strcmp(argv[1], "fade")) scene = lp_fade_scene; else if (argc > 1 && !strcmp(argv[1], "zoom")) scene = lp_zoom_scene; else if (argc > 1 && strcmp(argv[1], "lp")) { fprintf(stderr, "litepoint_dump: no suite %s\n", argv[1]); return 2; }
	char k[8]; double t; LPGeo g; memset(&g, 0, sizeof g);
	while (scanf("%7s %lf %lf %lf %lf %lf %lf %lf %lf %lf %lf %lf %d %d", k, &t, &g.f.x, &g.f.y, &g.f.w, &g.f.h, &g.s.x, &g.s.y, &g.s.w, &g.s.h, &g.bx, &g.by, &g.dir, &g.corner) == 14) {
		int kind = -1; for (int i = 0; i < LP_KINDS; i++) if (!strcmp(k, LP_NAME[i])) kind = i; if (kind < 0) return 1;
		g.from = argc > 3; g.ox = g.bx; g.oy = g.by; LPScene o; scene(kind, t, &g, &o);
		printf("{\"ms\":%.17g,\"geo\":\"%s\",\"lit\":%.4f,\"clip\":", lp_ms(kind, argc > 2 ? argv[2] : "fast"), o.geo_to ? "to" : "from", o.lit);
		if (o.clip) printf("{\"x\":%.4f,\"y\":%.4f,\"w\":%.4f,\"h\":%.4f}", o.cr.x, o.cr.y, o.cr.w, o.cr.h); else printf("null");
		printf(",\"L\":["); for (int i = 0; i < o.nl; i++) printf("%s[%.4f,%.4f,%.4f,%.4f,%.4f]", i ? "," : "", o.L[i][0], o.L[i][1], o.L[i][2], o.L[i][3], o.L[i][4]);
		printf("],\"P\":["); for (int i = 0; i < o.np; i++) printf("%s[%.4f,%.4f,%.4f,%.4f]", i ? "," : "", o.P[i][0], o.P[i][1], o.P[i][2], o.P[i][3]);
		printf("]"); if (scene == lp_fade_scene || scene == lp_zoom_scene) { printf(",\"op\":%.6f", o.op); if (o.zoomed) printf(",\"zoom\":%.6f,\"at\":[%.4f,%.4f]", o.zoom, o.ax, o.ay); }
		printf("}\n"); fflush(stdout);
	}
	return 0;
}
