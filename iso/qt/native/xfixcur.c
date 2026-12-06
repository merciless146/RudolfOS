/* 1.6.4 (docs/plan-1.6.4.md Part 24): the display's cursor image as it is now, for the Native test: XFixesGetCursorImage
   gives what the pointer is drawn with (the root's cursor, or a window's edge's), its size and its hotspot; written as
   "W H XHOT YHOT" and then ARGB rows, little-endian, as Xcursor's images are (gcc xfixcur.c -lXfixes -lX11). */
#include <X11/Xlib.h>
#include <X11/extensions/Xfixes.h>
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "xfixcur: an output file is needed\n"); return 2; }
	Display *d = XOpenDisplay(NULL);
	if (!d) { fprintf(stderr, "xfixcur: no display\n"); return 2; }
	int ev, er; if (!XFixesQueryExtension(d, &ev, &er)) { fprintf(stderr, "xfixcur: no XFixes\n"); return 2; }
	XFixesCursorImage *c = XFixesGetCursorImage(d);
	if (!c) { fprintf(stderr, "xfixcur: no cursor\n"); return 2; }
	FILE *f = fopen(argv[1], "wb");
	if (!f) { fprintf(stderr, "xfixcur: %s: no\n", argv[1]); return 2; }
	fprintf(f, "%d %d %d %d\n", c->width, c->height, c->xhot, c->yhot);
	for (int i = 0; i < c->width * c->height; i++) { unsigned v = (unsigned)c->pixels[i]; fwrite(&v, 4, 1, f); }
	fclose(f);
	/* (the image and the display are the process's for its one read; it exits at once) */
	return 0;
}
