/*
 * wtint.h - windows coloured by the theme (Rudolf OS 1.6.3, docs/plan-1.6.3.md Part 36).
 * The same numbers as desktop/wtint163.js's themeTint(accent, dark), for the native desktop (rudolf-native.c) and the
 * native apps (librudolf-ui): in OKLCH the accent's hue, its chroma kept low, the light theme's lightness about 0.97
 * (a pastel) and the dark theme's about 0.21 (today's #0f172a); the body, panels and borders a step from it. Every colour
 * is checked against the writing drawn on it and moved in lightness until it passes (7:1 for a window's base and body,
 * 4.5:1 for a panel, a border and an inactive title bar).
 * iso/qt/host/wtint163_t.sh compares these with the page's (it builds iso/qt/host/wtint_dump.c with this file).
 * GPL-2.0-or-later.
 */
#ifndef RUDOLF_WTINT_H
#define RUDOLF_WTINT_H
#include <math.h>
#include <stdio.h>
#include <string.h>

typedef struct { double L, C, H; } WTLch;
typedef struct { int r, g, b; } WTRgb;
/* a window's colours: base (its frame), body, panel (a panel or an inactive title bar), border; with the writing for each */
typedef struct { WTRgb base, body, panel, border, tb, fg, tbfg; } WTTint;

static double wt_lin(double v) { v /= 255; return v <= .04045 ? v / 12.92 : pow((v + .055) / 1.055, 2.4); }
static int wt_unlin(double v) { double x = v <= .0031308 ? 12.92 * v : 1.055 * pow(v, 1 / 2.4) - .055; if (x < 0) x = 0; if (x > 1) x = 1; return (int)lround(x * 255); }
static int wt_hex2(const char *h, WTRgb *o)
{
	if (!h || *h != '#' || strlen(h) != 7) return 0;
	unsigned v; if (sscanf(h + 1, "%6x", &v) != 1) return 0;
	o->r = (v >> 16) & 255; o->g = (v >> 8) & 255; o->b = v & 255; return 1;
}
static WTLch wt_oklch(const char *hex)
{
	WTRgb c = { 37, 99, 235 }; wt_hex2(hex, &c);
	double r = wt_lin(c.r), g = wt_lin(c.g), b = wt_lin(c.b);
	double l = cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
	double L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
	WTLch o = { L, hypot(A, B), fmod(atan2(B, A) * 180 / M_PI + 360, 360) }; if (o.H < 0) o.H += 360; return o;
}
/* an OKLCH colour as sRGB: the chroma comes down until every channel is in range (a hard accent keeps its lightness) */
static WTRgb wt_rgb(double L, double C, double H)
{
	WTRgb o;
	for (int k = 0; k < 48; k++) {
		double a = C * cos(H * M_PI / 180), b = C * sin(H * M_PI / 180);
		double l = pow(L + .3963377774 * a + .2158037573 * b, 3), m = pow(L - .1055613458 * a - .0638541728 * b, 3), s = pow(L - .0894841775 * a - 1.291485548 * b, 3);
		double r = 4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, bb = -.0041960863 * l - .7034186147 * m + 1.707614701 * s;
		if (r >= -.002 && r <= 1.002 && g >= -.002 && g <= 1.002 && bb >= -.002 && bb <= 1.002) { o.r = wt_unlin(r); o.g = wt_unlin(g); o.b = wt_unlin(bb); return o; }
		C *= .9;
	}
	o.r = o.g = o.b = wt_unlin(L); return o;
}
static double wt_lum(WTRgb c) { return .2126 * wt_lin(c.r) + .7152 * wt_lin(c.g) + .0722 * wt_lin(c.b); }
static double wt_contrast(WTRgb a, WTRgb b) { double x = wt_lum(a), y = wt_lum(b); return (fmax(x, y) + .05) / (fmin(x, y) + .05); }
/* the five layers: lightness in each theme, the chroma each keeps (the accent's own, capped), and the writing each carries */
static const double WT_L[2][5] = { { .97, .95, .92, .86, .92 }, { .208, .21, .28, .37, .28 } };
static const double WT_CAP[2][5] = { { .03, .025, .02, .02, .02 }, { .04, .035, .035, .03, .035 } };
static const double WT_NEED[5] = { 7, 7, 4.5, 4.5, 4.5 };
static const char *const WT_INK[2][5] = { { "#111827", "#111827", "#4b5563", "#4b5563", "#4b5563" }, { "#e2e8f0", "#e2e8f0", "#cbd5e1", "#cbd5e1", "#cbd5e1" } };
static WTRgb wt_layer(WTLch a, int dark, int i)
{
	double l = WT_L[dark ? 1 : 0][i], c = fmin(a.C, WT_CAP[dark ? 1 : 0][i]);
	WTRgb fg = { 17, 24, 39 }; wt_hex2(WT_INK[dark ? 1 : 0][i], &fg);
	for (int k = 0; k < 60; k++) {
		WTRgb o = wt_rgb(l, c, a.H);
		if (wt_contrast(o, fg) >= WT_NEED[i]) return o;
		l += dark ? -.004 : .004;
		if (l < .04 || l > .995) break;
	}
	return wt_rgb(l, c, a.H);
}
/* themeTint(accent, dark): the five layers, and the writing for a window's frame and body (dark: #e2e8f0) */
static WTTint wt_tint(const char *accent, int dark)
{
	WTLch a = wt_oklch(accent); WTTint t;
	t.base = wt_layer(a, dark, 0); t.body = wt_layer(a, dark, 1); t.panel = wt_layer(a, dark, 2); t.border = wt_layer(a, dark, 3); t.tb = wt_layer(a, dark, 4);
	t.fg = dark ? (WTRgb){ 226, 232, 240 } : (WTRgb){ 17, 24, 39 };
	t.tbfg = dark ? (WTRgb){ 203, 213, 225 } : (WTRgb){ 75, 85, 99 };
	return t;
}
static void wt_hex(WTRgb c, char *o)
{
	static const char *const d = "0123456789abcdef"; int v[3] = { c.r, c.g, c.b };
	o[0] = '#'; for (int i = 0; i < 3; i++) { o[1 + i * 2] = d[(v[i] >> 4) & 15]; o[2 + i * 2] = d[v[i] & 15]; } o[7] = 0;
}
#endif
