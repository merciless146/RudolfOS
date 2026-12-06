/* 1.6.4 (docs/plan-1.6.4.md Part 24): a cursor of the account's theme asked for by the theme's NAME, as GTK and the programs
   the desktop starts ask for one -- XcursorLibraryLoadImages(name, XCURSOR_THEME, XCURSOR_SIZE), the theme itself found through
   XCURSOR_PATH -- written as "W H XHOT YHOT" and then its pixels, little-endian, the form xfixcur.c writes the display's in
   (gcc xcurname.c -lXcursor). No display is needed, so the host suite uses it too. */
#include <X11/Xcursor/Xcursor.h>
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv)
{
	if (argc < 3) { fprintf(stderr, "xcurname: NAME OUTFILE\n"); return 2; }
	const char *theme = getenv("XCURSOR_THEME");
	int size = getenv("XCURSOR_SIZE") ? atoi(getenv("XCURSOR_SIZE")) : 0;
	XcursorImages *im = XcursorLibraryLoadImages(argv[1], theme, size);
	if (!im || im->nimage < 1) { fprintf(stderr, "xcurname: no %s in \"%s\"\n", argv[1], theme ? theme : ""); return 1; }
	XcursorImage *i = im->images[0];
	for (int k = 0; k < im->nimage; k++) if (im->images[k]->size == size) { i = im->images[k]; break; }
	FILE *f = fopen(argv[2], "wb");
	if (!f) { fprintf(stderr, "xcurname: %s: cannot write\n", argv[2]); XcursorImagesDestroy(im); return 2; }
	fprintf(f, "%d %d %d %d\n", (int)i->width, (int)i->height, (int)i->xhot, (int)i->yhot);
	for (unsigned k = 0; k < i->width * i->height; k++) fwrite(&i->pixels[k], 4, 1, f);
	fclose(f);
	XcursorImagesDestroy(im);
	return 0;
}
