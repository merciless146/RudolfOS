/*
 * rudolf-cursor: the session's cursor theme (1.6.4, docs/plan-1.6.4.md Part 24, item 4). Run as the signed-in account's
 * own Linux user (rudolfd's au_session_start, and again whenever a cursor setting or the accent changes): it draws the
 * shapes in desktop/base_v24.html's CURS (through iso/sys/cursor24.h, made by iso/systools/mkcursor.py) with cairo, at
 * every cursor size, into the account's own ~/.local/share/icons/rudolf-cursor/ as Xcursor files, and makes it the
 * session's theme (Xcursor.theme / Xcursor.size in X's resources, GTK's gtk-cursor-theme-name / -size in the account's
 * settings.ini). Never a file from elsewhere: no download, no other theme's folder, nothing outside the account's home
 * and the X resources.
 *
 *   rudolf-cursor write --style classic|slim|rounded|outline --wait hourglass|ring|dots|prog
 *                       --col black|white|yellow|tip [--tip red|theme] [--mode normal|negative|comp]
 *                       [--accent #rrggbb] [--size 24|32|48|64|96|system] [--home DIR] [--out DIR] [--no-x]
 *                       (--out DIR draws the same theme again into DIR: rudolfd's copy for the desktop, made from these
 *                        settings alone, so root never reads a file of the account's home)
 *   rudolf-cursor tip --tip red|theme --mode normal|negative|comp --accent #rrggbb     (the point's colour)
 *   rudolf-cursor names                                                               (the theme's cursors, a line each)
 *
 * "System default" (no colour, the classic pointer, the hourglass, the system's size) is today's behaviour: the theme is
 * removed and the resources name the image's own (Adwaita), so nothing changes from before this part. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <cairo.h>
#include <dirent.h>
#include <fcntl.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <unistd.h>

#include "cursor24.h"

#define THEME "rudolf-cursor"
#define FALLBACK "Adwaita"
static const int SIZES[] = { 24, 32, 48, 64, 96 };
#define NSIZES (int)(sizeof SIZES / sizeof SIZES[0])
#define FPS 15

/* one cursor of the theme: its shapes (the arrow family takes the chosen pointer style; wait and progress the chosen
   loading cursor), and the names Xcursor is asked for it by (Chromium's, GTK's, X's and Wine's) */
typedef struct { const char *shape; const char *names[14]; int loading; } CurDef;
static const CurDef CURDEFS[] = {
	{ "ARROW", { "left_ptr", "default", "arrow", "top_left_arrow", "dnd-move", 0 }, 0 },
	{ "HAND", { "hand2", "hand1", "pointer", "pointing_hand", "openhand", 0 }, 0 },
	{ "TEXT", { "xterm", "text", "vertical_text", "ibeam", 0 }, 0 },
	{ "MOVE", { "fleur", "move", "all-scroll", "size_all", 0 }, 0 },
	{ "EW", { "sb_h_double_arrow", "ew-resize", "e-resize", "w-resize", "size_hor", "h_double_arrow", "col-resize", "left_side", "right_side", 0 }, 0 },
	{ "NS", { "sb_v_double_arrow", "ns-resize", "n-resize", "s-resize", "size_ver", "v_double_arrow", "row-resize", "top_side", "bottom_side", 0 }, 0 },
	{ "NWSE", { "size_fdiag", "nwse-resize", "nw-resize", "se-resize", "top_left_corner", "bottom_right_corner", 0 }, 0 },
	{ "NESW", { "size_bdiag", "nesw-resize", "ne-resize", "sw-resize", "top_right_corner", "bottom_left_corner", 0 }, 0 },
	{ "CROSS", { "crosshair", "cross", "cell", "tcross", 0 }, 0 },
	{ "NO", { "not-allowed", "no-drop", "forbidden", "crossed_circle", "03b6e0fcb3499374a867c041f52298f0", 0 }, 0 },
	{ "GRAB", { "grab", "grabbing", "closedhand", "hand", 0 }, 0 },
	{ "WAIT", { "wait", "watch", "progress", "left_ptr_watch", "half-busy", 0 }, 1 },
	{ 0, { 0 }, 0 }
};
static const char *STYLES[] = { "classic", "slim", "rounded", "outline" };
static const char *WAITS[] = { "hourglass", "ring", "dots", "prog" };

static int die(const char *m, const char *arg)
{
	fprintf(stderr, "rudolf-cursor: %s%s%s\n", m, arg ? ": " : "", arg ? arg : "");
	return 2;
}

static int one_of(const char *v, const char *const *list, int n, const char *what)
{
	for (int i = 0; i < n; i++) if (!strcmp(v, list[i])) return i;
	die(what, v); exit(2);
}

/* the shape a pointer name is: the chosen pointer style's arrow, or the family's own shape */
static int shape_for(const CurDef *d, const char *style, const char *wait)
{
	const char *k = d->shape;
	if (!strcmp(k, "ARROW")) k = !strcmp(style, "slim") ? "slim" : !strcmp(style, "rounded") ? "rounded" : !strcmp(style, "outline") ? "outline" : "arrow";
	else if (d->loading) k = !strcmp(wait, "hourglass") ? "wait" : wait;
	return cur_shape_index(k) >= 0 ? cur_shape_index(k) : CURSH_ARROW;
}

static int mkdir_p(const char *p)
{
	char b[4096]; snprintf(b, sizeof b, "%s", p);
	for (char *s = b + 1; *s; s++) if (*s == '/') { *s = 0; if (mkdir(b, 0755) && errno != EEXIST) return -1; *s = '/'; }
	return mkdir(b, 0755) && errno != EEXIST ? -1 : 0;
}

static void put32(unsigned char *p, unsigned v) { p[0] = v & 255; p[1] = v >> 8 & 255; p[2] = v >> 16 & 255; p[3] = v >> 24 & 255; }

/* one Xcursor file: every size's frames in it (Xcursor picks the nearest by the size it is asked for), each image with
   its own size, hotspot and delay, as libXcursor reads them (Xcursor(3)) */
static int write_xcursor(const char *path, cairo_surface_t **frs, const int *px, const int *hx, const int *hy, int nfr)
{
	size_t total = 16 + 12 * (size_t)nfr, at = 16 + 12 * (size_t)nfr;
	for (int i = 0; i < nfr; i++) total += 36 + (size_t)px[i] * px[i] * 4;
	unsigned char *b = malloc(total); if (!b) return -1;
	memcpy(b, "Xcur", 4); put32(b + 4, 16); put32(b + 8, 0x10000); put32(b + 12, nfr);
	for (int i = 0; i < nfr; i++) {
		put32(b + 16 + i * 12, 0xfffd0002); put32(b + 20 + i * 12, px[i]); put32(b + 24 + i * 12, at);   /* (the TOC entry's type is the image's: 0xfffd0002, as Xcursor's own files have it) */
		unsigned char *c = b + at;
		put32(c, 36); put32(c + 4, 0xfffd0002); put32(c + 8, px[i]); put32(c + 12, 1);
		put32(c + 16, px[i]); put32(c + 20, px[i]); put32(c + 24, hx[i]); put32(c + 28, hy[i]);
		put32(c + 32, 1000 / FPS);
		cairo_surface_flush(frs[i]);
		memcpy(c + 36, cairo_image_surface_get_data(frs[i]), (size_t)px[i] * px[i] * 4);
		at += 36 + (size_t)px[i] * px[i] * 4;
	}
	int f = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	int ok = f >= 0 && write(f, b, total) == (ssize_t)total;
	if (f >= 0) close(f);
	free(b);
	return ok ? 0 : -1;
}

static cairo_surface_t *draw_frame(int sh, int fr, const double fill[3], const double line[3], const double tip[3], int px)
{
	const CurShape *s = &CURSHAPES[sh];
	cairo_surface_t *sf = cairo_image_surface_create(CAIRO_FORMAT_ARGB32, px, px);
	cairo_t *cr = cairo_create(sf);
	cairo_scale(cr, px / 24.0, px / 24.0);
	cur_draw_frame(cr, s, fr, fill, line, tip);
	cairo_destroy(cr);
	return sf;
}

static int write_cursor(const char *dir, const CurDef *d, const char *style, const char *wait, const double fill[3], const double line[3], const double *tip)
{
	int sh = shape_for(d, style, wait);
	const CurShape *s = &CURSHAPES[sh];
	int nfr = s->frames > 16 ? 16 : s->frames;
	cairo_surface_t *fr[NSIZES * 16]; int px[NSIZES * 16], hx[NSIZES * 16], hy[NSIZES * 16], n = 0;
	for (int z = 0; z < NSIZES; z++) for (int i = 0; i < nfr; i++) {
		if (n >= NSIZES * 16) break;
		px[n] = SIZES[z]; hx[n] = (int)(s->hx * SIZES[z] / 24.0 + .5); hy[n] = (int)(s->hy * SIZES[z] / 24.0 + .5);
		fr[n] = draw_frame(sh, i, fill, line, tip, SIZES[z]); n++;
	}
	char p[8300]; snprintf(p, sizeof p, "%s/%s", dir, d->names[0]);
	int r = write_xcursor(p, fr, px, hx, hy, n);
	for (int i = 0; i < n; i++) cairo_surface_destroy(fr[i]);
	if (r) return -1;
	/* (the other names Xcursor may be asked by: the same file) */
	for (int m = 1; d->names[m]; m++) {
		char q[8300]; snprintf(q, sizeof q, "%s/%s", dir, d->names[m]);
		unlink(q); if (symlink(d->names[0], q)) return -1;
	}
	return 0;
}

/* the account's GTK settings: gtk-cursor-theme-name and -size beside what is already there */
static void gtk_ini(const char *home, const char *name, int px)
{
	char d[4096], p[4200], b[9000]; snprintf(d, sizeof d, "%s/.config/gtk-3.0", home); mkdir_p(d);
	snprintf(p, sizeof p, "%s/settings.ini", d);
	FILE *f = fopen(p, "r"); size_t n = f ? fread(b, 1, sizeof b - 1, f) : 0; if (f) fclose(f); b[n] = 0;
	FILE *o = fopen(p, "w"); if (!o) return;
	int set = 0;
	const char *q = b;
	while (*q) {
		const char *e = strchr(q, '\n'); size_t l = e ? (size_t)(e - q) : strlen(q);
		if (!strncmp(q, "gtk-cursor-theme-name", 21)) { fprintf(o, "gtk-cursor-theme-name=%s\n", name); set |= 1; }
		else if (!strncmp(q, "gtk-cursor-theme-size", 21)) { fprintf(o, "gtk-cursor-theme-size=%d\n", px); set |= 2; }
		else if (!strncmp(q, "[Settings]", 10)) {
			fwrite(q, 1, l, o); fputc('\n', o);
			if (!(set & 1)) fprintf(o, "gtk-cursor-theme-name=%s\n", name);
			if (!(set & 2)) fprintf(o, "gtk-cursor-theme-size=%d\n", px);
			set |= 3;
		}
		else fwrite(q, 1, l, o), fputc('\n', o);
		if (!e) break;
		q = e + 1;
	}
	if (!(set & 3)) { fprintf(o, "[Settings]\ngtk-cursor-theme-name=%s\ngtk-cursor-theme-size=%d\n", name, px); }
	fclose(o);
}

/* X's resources: every program started after this on the display reads them (Xcursor's theme and size) */
static void xresources(const char *name, int px)
{
	char c[512];
	if (px > 0) snprintf(c, sizeof c, "printf 'Xcursor.theme: %s\\nXcursor.size: %d\\n' | xrdb -merge >/dev/null 2>&1", name, px);
	else snprintf(c, sizeof c, "printf 'Xcursor.theme: %s\\n' | xrdb -merge >/dev/null 2>&1", name);
	if (system(c)) {}   /* (without X, as a test or a first start: nothing to merge into) */
}

static int rm_rf(const char *p)
{
	char c[4200]; snprintf(c, sizeof c, "rm -rf '%s'", p);
	return system(c);
}

int main(int argc, char **argv)
{
	const char *style = "classic", *wait = "hourglass", *col = "black", *ctip = "red", *ctipm = "normal", *accent = "#2563eb";
	int size = 0; const char *home = getenv("HOME"), *out = NULL; int nox = 0;
	if (argc < 2) return die("usage: rudolf-cursor write|tip|names ...", 0);
	const char *cmd = argv[1];
	for (int i = 2; i < argc; i++) {
		const char *a = argv[i];
		if (!strcmp(a, "--no-x")) { nox = 1; continue; }
		if (i + 1 >= argc) return die("a value is missing after", a);
		if (!strcmp(a, "--style")) style = argv[++i];
		else if (!strcmp(a, "--wait")) wait = argv[++i];
		else if (!strcmp(a, "--col")) col = argv[++i];
		else if (!strcmp(a, "--tip")) ctip = argv[++i];
		else if (!strcmp(a, "--mode")) ctipm = argv[++i];
		else if (!strcmp(a, "--accent")) accent = argv[++i];
		else if (!strcmp(a, "--size")) { const char *v = argv[++i]; size = !strcmp(v, "system") ? 0 : atoi(v); if (size && size != 24 && size != 32 && size != 48 && size != 64 && size != 96) return die("size", v); }
		else if (!strcmp(a, "--home")) home = argv[++i];
		else if (!strcmp(a, "--out")) out = argv[++i];
		else return die("unknown option", a);
	}
	char tiphex[8] = "#ff2020", bodyhex[8] = "#111", linehex[8] = "#fff";
	cur_tip_colour(ctip, ctipm, accent, tiphex);
	if (!strcmp(cmd, "tip")) { printf("%s\n", tiphex); return 0; }
	if (!strcmp(cmd, "names")) { for (int d = 0; CURDEFS[d].shape; d++) for (int n = 0; CURDEFS[d].names[n]; n++) printf("%s\n", CURDEFS[d].names[n]); return 0; }
	if (strcmp(cmd, "write")) return die("usage: rudolf-cursor write|tip|names ...", 0);
	one_of(style, STYLES, 4, "style"); one_of(wait, WAITS, 4, "loading cursor");
	for (int i = 0; i < (int)(sizeof CURCOL24 / sizeof CURCOL24[0]); i++) if (!strcmp(CURCOL24[i][0], col)) { snprintf(bodyhex, sizeof bodyhex, "%s", CURCOL24[i][1]); snprintf(linehex, sizeof linehex, "%s", CURCOL24[i][2]); }
	double fill[3], line[3], tipc[3], *tipp = NULL;
	cur_rgb(bodyhex, fill); cur_rgb(linehex, line); cur_rgb(tiphex, tipc);
	if (!strcmp(col, "tip")) tipp = tipc;
	if (!out && (!home || !*home)) return die("no home folder", 0);
	char dir[4096] = "", cur[8300], idx[8300];
	if (home && *home) snprintf(dir, sizeof dir, "%s/.local/share/icons/%s", home, THEME);
	int custom = strcmp(col, "black") || strcmp(style, "classic") || strcmp(wait, "hourglass");
	if (!custom) {
		/* ("System default": today's behaviour, so the theme goes and the resources name the image's own) */
		if (dir[0]) { rm_rf(dir); if (!nox) xresources(FALLBACK, 0); gtk_ini(home, FALLBACK, 24); }
		return 0;
	}
	/* (the theme: in the account's home, and with --out drawn a second time into that folder, from these settings only. The
	   folder may be one root made empty and gave the account's own user, for the desktop's copy: the home's files, and what
	   they link to, are never read by root) */
	const char *dst[2] = { dir, out };
	for (int k = 0; k < 2; k++) {
		if (!dst[k] || !*dst[k]) continue;
		snprintf(cur, sizeof cur, "%s/cursors", dst[k]);
		if (mkdir_p(cur)) return die("cannot make", cur);
		snprintf(idx, sizeof idx, "%s/index.theme", dst[k]);
		FILE *f = fopen(idx, "w"); if (f) { fprintf(f, "[Icon Theme]\nName=Rudolf Cursor\nComment=Rudolf OS's cursors, drawn from the desktop's own shapes\nInherits=%s\n", FALLBACK); fclose(f); }
		for (int d = 0; CURDEFS[d].shape; d++) if (write_cursor(cur, &CURDEFS[d], style, wait, fill, line, tipp)) return die("cannot write the theme in", cur);
	}
	if (dir[0]) {
		if (!nox) xresources(THEME, size);
		gtk_ini(home, THEME, size > 0 ? size : 24);
	}
	printf("%s %s %s %s%s%s%s\n", THEME, style, wait, col, tipp ? " tip " : "", tipp ? tiphex : "", size > 0 ? "" : " (system size)");
	return 0;
}
