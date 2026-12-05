/* 1.6.3 (the owner's photo, 2026-12-05 13:18 UTC): Starport GE, full screen, showed Wine's message box ("bitmap load fail") whose
   title bar was drawn but whose inside stayed white on Native -- no text, no OK -- while Chromium mode drew the same kind of box
   ("Missing file ...") with its text and OK. Notepad draws fully on Native, so it is about a box owned by a full-screen window (the
   game uses DirectDraw in exclusive full-screen mode).
   This fixture makes that shape with nothing of the game: a window full screen through DirectDraw (exclusive, the display mode
   changed, the primary surface filled), then MessageBoxA on it. Built with mingw-w64 and run in Debian's Wine (winbox163_t.sh).
   Build: i686-w64-mingw32-gcc -O2 -o winbox163.exe winbox163.c -lddraw -lgdi32 -luser32 -mwindows
   ARG: the milliseconds before the box (1500 by default). It ends by itself when the box is answered (its OK pressed). */
#define COBJMACROS
#include <windows.h>
#include <ddraw.h>
#include <stdio.h>

static LPDIRECTDRAW dd; static LPDIRECTDRAWSURFACE prim;

/* the whole screen the game's own colour: the box must be seen over it, not over a white page's window */
static void fill(HWND w)
{
	if (!prim) return;
	DDBLTFX fx; memset(&fx, 0, sizeof fx); fx.dwSize = sizeof fx; fx.dwFillColor = 0x00204080;   /* dark blue in X8R8G8B8 */
	RECT r; GetClientRect(w, &r); MapWindowPoints(w, NULL, (POINT *)&r, 2);
	HRESULT h = IDirectDrawSurface_Blt(prim, &r, NULL, NULL, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
	fprintf(stderr, "winbox163: blt %08lx\n", (unsigned long)h);
}

static LRESULT CALLBACK proc(HWND w, UINT m, WPARAM a, LPARAM b)
{
	if (m == WM_PAINT) { PAINTSTRUCT ps; BeginPaint(w, &ps); EndPaint(w, &ps); fill(w); return 0; }
	if (m == WM_TIMER) {
		static int n;
		if (!n++) {
			fprintf(stderr, "winbox163: box\n"); fflush(stderr);
			int r = MessageBoxA(w, "test text", "box", MB_OK);
			fprintf(stderr, "winbox163: box %d\n", r); fflush(stderr);
			PostQuitMessage(0);
		}
		return 0;
	}
	if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
	return DefWindowProcA(w, m, a, b);
}

int WINAPI WinMain(HINSTANCE in, HINSTANCE prev, LPSTR cmd, int show)
{
	(void)prev; (void)show;
	/* ARG 1: the milliseconds before the box; ARG 2: "ddraw" (the game's shape, the default), "plain" (a full-screen window
	   without DirectDraw) or "small" (a 400x300 window): the three side by side say which of them the box is lost over */
	int wait = 1500; char mode[16] = "ddraw";
	if (cmd && *cmd) sscanf(cmd, "%d %15s", &wait, mode);
	int small = !strcmp(mode, "small"), ddraw = !strcmp(mode, "ddraw");
	WNDCLASSA c; memset(&c, 0, sizeof c);
	c.lpfnWndProc = proc; c.hInstance = in; c.lpszClassName = "winbox163";
	c.hCursor = LoadCursor(NULL, IDC_ARROW); c.hbrBackground = CreateSolidBrush(RGB(32, 64, 128));
	RegisterClassA(&c);
	int sw = GetSystemMetrics(SM_CXSCREEN), sh = GetSystemMetrics(SM_CYSCREEN);
	HWND w = small ? CreateWindowExA(0, "winbox163", "winbox163", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 300, 200, 400, 300, NULL, NULL, in, NULL)
		: CreateWindowExA(0, "winbox163", "winbox163", WS_POPUP | WS_VISIBLE, 0, 0, sw, sh, NULL, NULL, in, NULL);
	fprintf(stderr, "winbox163: window %p %dx%d mode %s\n", (void *)w, sw, sh, mode);
	HRESULT h = ddraw ? DirectDrawCreate(NULL, &dd, NULL) : E_FAIL;
	fprintf(stderr, "winbox163: DirectDrawCreate %08lx\n", (unsigned long)h);
	if (SUCCEEDED(h)) {
		h = IDirectDraw_SetCooperativeLevel(dd, w, DDSCL_EXCLUSIVE | DDSCL_FULLSCREEN);
		fprintf(stderr, "winbox163: SetCooperativeLevel exclusive %08lx\n", (unsigned long)h);
		HRESULT m = IDirectDraw_SetDisplayMode(dd, 800, 600, 32);
		fprintf(stderr, "winbox163: SetDisplayMode %08lx\n", (unsigned long)m);
		DDSURFACEDESC sd; memset(&sd, 0, sizeof sd); sd.dwSize = sizeof sd; sd.dwFlags = DDSD_CAPS; sd.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE;
		h = IDirectDraw_CreateSurface(dd, &sd, &prim, NULL);
		fprintf(stderr, "winbox163: primary %08lx\n", (unsigned long)h);
		fill(w);
	}
	UpdateWindow(w);
	SetTimer(w, 1, wait > 0 ? wait : 1500, NULL);
	MSG msg;
	while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
	if (dd) IDirectDraw_Release(dd);
	return 0;
}
