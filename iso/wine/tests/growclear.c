/* growclear.c: patch 0003's test program (growclear_t.sh). An old game's window, as Starport GE's: DirectDraw, windowed, with a clipper. It draws a fixed
 * picture (green) straight to the screen while its window grows, and says when a picture can be taken ("shot NAME").
 *   growclear.exe           the steps, in this order:
 *     start     400x300: the program has painted its window blue itself, then draws green at 0,0 400x200
 *     grown     the window is 700x500; still only the 400x200 is drawn
 *     patch     ...and one small green piece in the part that was added, at 550,350 100x100, drawn once
 *     small     the window is 300x200
 *     again     and 700x500 again: nothing of before is there
 *     filled    ...and the program fills its window with a colour (violet) itself, once: that stays
 * GPL-2.0-or-later. */
#define INITGUID
#define COBJMACROS
#include <windows.h>
#include <ddraw.h>
#include <stdio.h>
static LRESULT CALLBACK wp(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_ERASEBKGND) return 1; return DefWindowProcA(h, m, w, l); }
static void pump(void) { MSG m; while (PeekMessageA(&m, 0, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageA(&m); } }
static IDirectDrawSurface7 *P, *O; static HWND H; static HRESULT bad;
static void draw(int x, int y, int w, int h)
{
	RECT s = {0, 0, w, h}, t; POINT q = {0, 0}; ClientToScreen(H, &q); SetRect(&t, x, y, x + w, y + h); OffsetRect(&t, q.x, q.y);
	HRESULT r = IDirectDrawSurface7_Blt(P, &t, O, &s, DDBLT_WAIT, 0); if (r) bad = r;
}
static void frames(int n) { while (n-- > 0) { draw(0, 0, 400, 200); pump(); Sleep(20); } }
static void shot(const char *n) { char go[64]; frames(30); printf("shot %s\n", n); fflush(stdout); snprintf(go, sizeof go, "go.%s", n); for (int i = 0; i < 500 && GetFileAttributesA(go) == INVALID_FILE_ATTRIBUTES; i++) frames(1); }
int main(void)
{
	WNDCLASSA wc = {0}; wc.lpfnWndProc = wp; wc.hInstance = GetModuleHandleA(0); wc.lpszClassName = "growclear"; RegisterClassA(&wc);
	H = CreateWindowExA(0, "growclear", "growclear", WS_POPUP | WS_VISIBLE, 50, 50, 400, 300, 0, 0, wc.hInstance, 0); pump();
	HDC d = GetDC(H); RECT r = {0, 0, 400, 300}; HBRUSH b = CreateSolidBrush(RGB(0, 0, 200)); FillRect(d, &r, b); ReleaseDC(H, d); pump(); Sleep(300);
	IDirectDraw7 *dd; if (DirectDrawCreateEx(0, (void **)&dd, &IID_IDirectDraw7, 0)) { printf("no DirectDraw\n"); return 2; }
	IDirectDraw7_SetCooperativeLevel(dd, H, DDSCL_NORMAL);
	DDSURFACEDESC2 sd = {0}; sd.dwSize = sizeof sd; sd.dwFlags = DDSD_CAPS; sd.ddsCaps.dwCaps = DDSCAPS_PRIMARYSURFACE; if (IDirectDraw7_CreateSurface(dd, &sd, &P, 0)) return 3;
	IDirectDrawClipper *cl; IDirectDraw7_CreateClipper(dd, 0, &cl, 0); IDirectDrawClipper_SetHWnd(cl, 0, H); IDirectDrawSurface7_SetClipper(P, cl);
	memset(&sd, 0, sizeof sd); sd.dwSize = sizeof sd; sd.dwFlags = DDSD_CAPS | DDSD_WIDTH | DDSD_HEIGHT; sd.dwWidth = 400; sd.dwHeight = 300; sd.ddsCaps.dwCaps = DDSCAPS_OFFSCREENPLAIN;
	if (IDirectDraw7_CreateSurface(dd, &sd, &O, 0)) return 4;
	DDBLTFX fx = {0}; fx.dwSize = sizeof fx; fx.dwFillColor = 0x00c000; IDirectDrawSurface7_Blt(O, 0, 0, 0, DDBLT_COLORFILL | DDBLT_WAIT, &fx);
	shot("start");
	SetWindowPos(H, 0, 50, 50, 700, 500, SWP_NOZORDER); shot("grown");
	draw(550, 350, 100, 100); shot("patch");
	SetWindowPos(H, 0, 50, 50, 300, 200, SWP_NOZORDER); shot("small");
	SetWindowPos(H, 0, 50, 50, 700, 500, SWP_NOZORDER); shot("again");
	{ RECT t = {50, 50, 750, 550}; fx.dwFillColor = 0x8000ff; HRESULT r = IDirectDrawSurface7_Blt(P, &t, 0, 0, DDBLT_COLORFILL | DDBLT_WAIT, &fx); if (r) bad = r; } shot("filled");
	if (bad) printf("a drawing failed: %lx\n", bad); else printf("done\n");
	return 0;
}
