/*
 * fcrgba.h - the text's smoothing as the system's fontconfig asks for it (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 27).
 * Chromium reads fontconfig for each font: subpixel (coloured) smoothing where it says rgb, bgr, vrgb or vbgr, grey where it
 * says none. WebKitGTK 2.52 does not read fontconfig's rgba: it smooths text by GTK's gtk-xft-rgba alone (the UI process hands
 * GtkSettings' xft options to its web processes), grey when that is "none". rudolf-native.c and rudolf-webkit.c used to set
 * "none" always; they set what fontconfig answers instead, so Native's and Lite's text is smoothed as Chromium's on the same
 * system. Rudolf OS's own fontconfig (12-unhinted-grayscale.conf) says none: grey there, as before.
 * fontconfig is already loaded by GTK (Pango, cairo); its calls are looked up with dlsym, so no build line changes.
 * Copyright (C) 2026 Rudolf OS contributors.  GPL-2.0-or-later.
 */
#ifndef RUDOLF_FCRGBA_H
#define RUDOLF_FCRGBA_H
#include <dlfcn.h>
#include <string.h>

/* fontconfig's answer for the desktop's sans-serif text, after its "pattern" and "font" rules (FcFontMatch, as Chromium's
   query): "rgb", "bgr", "vrgb", "vbgr" or "none" (unknown, none, or fontconfig not found: "none", grey as before) */
static const char *fc_rgba(void)
{
	static const char *R[] = { "none", "rgb", "bgr", "vrgb", "vbgr", "none" };
	void *h = dlopen("libfontconfig.so.1", RTLD_LAZY); if (!h) return "none";
	void *(*mk)(void) = (void *(*)(void))dlsym(h, "FcPatternCreate");
	int (*adds)(void *, const char *, const unsigned char *) = (int (*)(void *, const char *, const unsigned char *))dlsym(h, "FcPatternAddString");
	int (*sub)(void *, void *, int) = (int (*)(void *, void *, int))dlsym(h, "FcConfigSubstitute");
	void (*dsub)(void *) = (void (*)(void *))dlsym(h, "FcDefaultSubstitute");
	void *(*match)(void *, void *, int *) = (void *(*)(void *, void *, int *))dlsym(h, "FcFontMatch");
	int (*geti)(const void *, const char *, int, int *) = (int (*)(const void *, const char *, int, int *))dlsym(h, "FcPatternGetInteger");
	void (*fr)(void *) = (void (*)(void *))dlsym(h, "FcPatternDestroy");
	const char *r = "none";
	if (mk && adds && sub && dsub && match && geti && fr) {
		void *p = mk(); int res = 0, v = 0;
		if (p) {
			adds(p, "family", (const unsigned char *)"sans-serif");
			sub(NULL, p, 0 /* FcMatchPattern */); dsub(p);
			void *f = match(NULL, p, &res);
			if (f) { if (geti(f, "rgba", 0, &v) == 0 /* FcResultMatch */ && v >= 0 && v <= 5) r = R[v]; fr(f); }
			fr(p);
		}
	}
	dlclose(h); return r;
}
#endif
