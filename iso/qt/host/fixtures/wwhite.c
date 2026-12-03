/* 1.6.3 (docs/plan-1.6.3.md Part 44; the owner, 2026-12-03: some of Starport GE's screens show a plain white rectangle
   over the game, with the game's bottom bar and its EXIT button still drawn below it). A stand-in for a Windows game,
   built with mingw-w64 as a 32-bit program and run in Debian's Wine on Xvfb by winegecko163_t.sh:
     wwhite browser FILE   a borderless 640x480 window at 0,0 (as a game's) with its bottom bar drawn by the game (GDI, green,
                           y 400-480) and above it an embedded web browser (ATL's AtlAxWin: Internet Explorer's WebBrowser
                           control, MSHTML) showing FILE, a page whose background is red
     wwhite ddraw          the same window, its top part filled blue through DirectDraw (a primary surface with a clipper,
                           as a windowed DirectDraw game draws), the bottom bar again by GDI
   It stays 90 s (the first use of Wine Gecko installs it into the prefix) and ends. The test reads the screen's pixels: red where the page is drawn, white where it is not. */
#define COBJMACROS
#include <windows.h>
#include <ddraw.h>
#include <stdio.h>
#include <string.h>

static int mode_dd;
static LPDIRECTDRAW dd; static LPDIRECTDRAWSURFACE prim;

static void dd_fill(HWND w) {
	if (!prim) return;
	RECT r; GetClientRect(w, &r); r.bottom = 400; MapWindowPoints(w, NULL, (POINT *)&r, 2);
	DDBLTFX fx; memset(&fx, 0, sizeof fx); fx.dwSize = sizeof fx;
	DDSURFACEDESC sd; memset(&sd, 0, sizeof sd); sd.dwSize = sizeof sd; IDirectDrawSurface_GetSurfaceDesc(prim, &sd);
	fx.dwFillColor = sd.ddpfPixelFormat.dwBBitMask;   /* blue in the screen's own format */
	HRESULT h = IDirectDrawSurface_Blt(prim, &r, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
	if (h) printf("wwhite: Blt 0x%08lx\n", (unsigned long)h);
}

static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b) {
	if (m == WM_PAINT) {
		PAINTSTRUCT ps; HDC dc = BeginPaint(w, &ps);
		RECT bar = {0, 400, 640, 480}; HBRUSH g = CreateSolidBrush(RGB(0, 160, 0)); FillRect(dc, &bar, g); DeleteObject(g);
		SetBkMode(dc, TRANSPARENT); SetTextColor(dc, RGB(255, 255, 255)); TextOutA(dc, 560, 440, "EXIT", 4);
		EndPaint(w, &ps);
		if (mode_dd) dd_fill(w);
		return 0;
	}
	if (m == WM_TIMER) { PostQuitMessage(0); return 0; }
	if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
	return DefWindowProcA(w, m, a, b);
}

int main(int argc, char **argv) {
	if (argc < 2) { fprintf(stderr, "usage: wwhite browser FILE | ddraw\n"); return 2; }
	mode_dd = !strcmp(argv[1], "ddraw");
	WNDCLASSA c; memset(&c, 0, sizeof c); c.lpfnWndProc = proc; c.hInstance = GetModuleHandleA(NULL);
	c.hCursor = LoadCursor(NULL, IDC_ARROW); c.hbrBackground = GetStockObject(BLACK_BRUSH); c.lpszClassName = "wwhite";
	RegisterClassA(&c);
	HWND w = CreateWindowExA(0, "wwhite", "Starport stand-in", WS_POPUP | WS_VISIBLE | WS_CLIPCHILDREN, 0, 0, 640, 480, NULL, NULL, c.hInstance, NULL);
	if (!w) { printf("wwhite: no window\n"); return 1; }
	if (mode_dd) {
		HRESULT h = DirectDrawCreate(NULL, &dd, NULL);
		if (!h) h = IDirectDraw_SetCooperativeLevel(dd, w, DDSCL_NORMAL);
		DDSURFACEDESC sd; memset(&sd, 0, sizeof sd); sd.dwSize = sizeof sd; sd.dwFlags = DDSD_CAPS; sd.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
		if (!h) h = IDirectDraw_CreateSurface(dd, &sd, &prim, NULL);
		LPDIRECTDRAWCLIPPER cl = NULL;
		if (!h) h = IDirectDraw_CreateClipper(dd, 0, &cl, NULL);
		if (!h) h = IDirectDrawClipper_SetHWnd(cl, 0, w);
		if (!h) h = IDirectDrawSurface_SetClipper(prim, cl);
		printf("wwhite: DirectDraw %s (0x%08lx)\n", h ? "failed" : "ready", (unsigned long)h);
	} else {
		if (argc < 3) { fprintf(stderr, "usage: wwhite browser FILE\n"); return 2; }
		CoInitialize(NULL);
		HMODULE atl = LoadLibraryA("atl.dll");
		BOOL (WINAPI *init)(void) = atl ? (void *)GetProcAddress(atl, "AtlAxWinInit") : NULL;
		if (!init || !init()) { printf("wwhite: no AtlAxWin\n"); return 1; }
		char url[MAX_PATH + 16]; snprintf(url, sizeof url, "file:///%s", argv[2]);
		for (char *p = url; *p; p++) if (*p == '\\') *p = '/';
		HWND b = CreateWindowExA(0, "AtlAxWin", url, WS_CHILD | WS_VISIBLE, 0, 0, 640, 400, w, NULL, c.hInstance, NULL);
		printf("wwhite: browser control %s for %s\n", b ? "made" : "NOT made", url);
	}
	fflush(stdout);
	UpdateWindow(w);
	SetTimer(w, 1, 90000, NULL);
	MSG msg; while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
	return 0;
}
