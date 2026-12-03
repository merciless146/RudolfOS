/* 1.6.3 (docs/plan-1.6.3.md Part 23, Starport GE's white window, the owner's photo of 2026-12-03): a 32-bit Windows program, built with
   mingw-w64 and run in Debian's Wine, that draws the three things a game of Starport GE's kind may show after a menu choice,
   so winwhite163_t.sh can photograph which of them comes out a plain white rectangle:
     winwhite.exe web    the game's window (dark blue) with an embedded web page (Internet Explorer's WebBrowser control,
                         through ATL's AtlAxWin as old games and their launchers do) over its top part, the page green;
                         the bottom strip stays the game's own, as in the owner's photo
     winwhite.exe ddraw  the game's window filled red through DirectDraw (a primary surface with a clipper, a colour blit)
     winwhite.exe popup  the game's window and a popup of its own above it that is never painted (no class brush)
   It ends by itself after 25 seconds (a new prefix installs Wine Gecko on the page's first use). Nothing here is from the game; no game files are needed or used.
   Build: i686-w64-mingw32-gcc -O2 -o winwhite.exe winwhite.c -lole32 -lddraw -lgdi32 -luuid -mwindows */
#define COBJMACROS
#include <windows.h>
#include <ddraw.h>
#include <stdio.h>

static const char *mode = "web";
static LPDIRECTDRAW dd; static LPDIRECTDRAWSURFACE prim;

static void ddfill(HWND w)
{
	if (!prim) return;
	RECT r; GetClientRect(w, &r); MapWindowPoints(w, NULL, (POINT *)&r, 2);
	DDBLTFX fx; memset(&fx, 0, sizeof fx); fx.dwSize = sizeof fx; fx.dwFillColor = 0x00C00000;   /* red in X8R8G8B8 */
	HRESULT h = IDirectDrawSurface_Blt(prim, &r, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
	fprintf(stderr, "winwhite: ddraw blt %08lx\n", (unsigned long)h);
}

static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b)
{
	if (m == WM_TIMER) { PostQuitMessage(0); return 0; }
	if (m == WM_PAINT && !strcmp(mode, "ddraw")) { PAINTSTRUCT ps; BeginPaint(w, &ps); EndPaint(w, &ps); ddfill(w); return 0; }
	if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
	return DefWindowProcA(w, m, a, b);
}
/* the popup: never painted, its background never erased */
static LRESULT CALLBACK pproc(HWND w, UINT m, WPARAM a, LPARAM b)
{
	if (m == WM_PAINT) return 0;
	if (m == WM_ERASEBKGND) return 1;
	return DefWindowProcA(w, m, a, b);
}

int WINAPI WinMain(HINSTANCE in, HINSTANCE prev, LPSTR cmd, int show)
{
	(void)prev; (void)show;
	if (cmd && *cmd) mode = cmd;
	OleInitialize(NULL);
	WNDCLASSA c; memset(&c, 0, sizeof c);
	c.lpfnWndProc = proc; c.hInstance = in; c.lpszClassName = "winwhite"; c.hCursor = LoadCursor(NULL, IDC_ARROW);
	c.hbrBackground = CreateSolidBrush(RGB(0, 0, 128));
	RegisterClassA(&c);
	HWND w = CreateWindowExA(0, "winwhite", "winwhite", WS_POPUP | WS_VISIBLE, 0, 0, 800, 600, NULL, NULL, in, NULL);
	if (!strcmp(mode, "web")) {
		/* the page, written next to the program: green all over */
		char dir[MAX_PATH], page[MAX_PATH + 16];
		GetTempPathA(MAX_PATH, dir); snprintf(page, sizeof page, "%swinwhite.html", dir);
		FILE *f = fopen(page, "w");
		if (f) { fputs("<html><body style='margin:0;background:#00c000'><h1>page</h1></body></html>", f); fclose(f); }
		HMODULE atl = LoadLibraryA("atl.dll");
		BOOL (WINAPI *init)(void) = atl ? (BOOL (WINAPI *)(void))GetProcAddress(atl, "AtlAxWinInit") : NULL;
		fprintf(stderr, "winwhite: atl %p init %d\n", (void *)atl, init ? init() : -1);
		HWND x = CreateWindowExA(0, "AtlAxWin", page, WS_CHILD | WS_VISIBLE, 0, 0, 800, 500, w, NULL, in, NULL);
		fprintf(stderr, "winwhite: browser window %p for %s\n", (void *)x, page);
	} else if (!strcmp(mode, "ddraw")) {
		HRESULT h = DirectDrawCreate(NULL, &dd, NULL);
		fprintf(stderr, "winwhite: DirectDrawCreate %08lx\n", (unsigned long)h);
		if (SUCCEEDED(h) && SUCCEEDED(IDirectDraw_SetCooperativeLevel(dd, w, DDSCL_NORMAL))) {
			DDSURFACEDESC sd; memset(&sd, 0, sizeof sd); sd.dwSize = sizeof sd; sd.dwFlags = DDSD_CAPS; sd.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
			h = IDirectDraw_CreateSurface(dd, &sd, &prim, NULL);
			fprintf(stderr, "winwhite: primary %08lx\n", (unsigned long)h);
			LPDIRECTDRAWCLIPPER cl;
			if (prim && SUCCEEDED(IDirectDraw_CreateClipper(dd, 0, &cl, NULL))) { IDirectDrawClipper_SetHWnd(cl, 0, w); IDirectDrawSurface_SetClipper(prim, cl); }
		}
	} else if (!strcmp(mode, "popup")) {
		WNDCLASSA p = c; p.lpfnWndProc = pproc; p.lpszClassName = "winwhitepop"; p.hbrBackground = NULL;
		RegisterClassA(&p);
		HWND q = CreateWindowExA(0, "winwhitepop", "popup", WS_POPUP | WS_VISIBLE, 0, 0, 800, 500, w, NULL, in, NULL);
		fprintf(stderr, "winwhite: popup %p\n", (void *)q);
	}
	UpdateWindow(w);
	SetTimer(w, 1, 25000, NULL);
	MSG m;
	while (GetMessageA(&m, NULL, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageA(&m); }
	OleUninitialize();
	return 0;
}
