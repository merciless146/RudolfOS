/* 1.6.5 (docs/plan-1.6.5.md Part 19, item 1; docs/keeps-working.md row 4): a small 32-bit Windows program, built in the
   test's Debian with gcc-mingw-w64-i686 and run in Debian's Wine by iso/qt/sb/t160g_t.py, started by the desktop as the account
   (debian/launch?id=wine: rudolf-debian's wine.desktop, wine start /unix FILE, inside the Wine walls).
   Its window's client area is filled with one colour (255, 0, 254), which the test looks for in a QMP picture of the screen;
   it writes C:\keep32probe.txt, reads it back, and writes what it found in C:\keep32result.txt. It ends when C:\keep32.stop
   appears (or after 60 s). Build: i686-w64-mingw32-gcc -O2 -o keep32.exe keep32.c -lgdi32 -luser32 -mwindows */
#include <windows.h>
#include <stdio.h>
#include <string.h>

#define PROBE "Rudolf OS 32-bit Windows program: written and read back.\n"
#define RESULT "C:\\keep32result.txt"

static HBRUSH fill;
static HWND wnd;
static int painted, probed, ticks;

static void say(const char *s) { fprintf(stderr, "keep32: %s\n", s); fflush(stderr); }

static void putstr(HANDLE h, const char *s)
{
	DWORD n = 0;
	if (s && *s) WriteFile(h, s, (DWORD)strlen(s), &n, NULL);
}

static int probe_files(void)
{
	DWORD w = 0, r = 0;
	char buf[256];
	int match = 0;
	HANDLE h = CreateFileA("C:\\keep32probe.txt", GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
	if (h == INVALID_HANDLE_VALUE) { say("cannot create the probe file"); return 0; }
	if (!WriteFile(h, PROBE, (DWORD)(sizeof PROBE - 1), &w, NULL) || w != sizeof PROBE - 1) {
		CloseHandle(h); say("cannot write the probe file"); return 0;
	}
	CloseHandle(h);
	h = CreateFileA("C:\\keep32probe.txt", GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, NULL);
	if (h == INVALID_HANDLE_VALUE) { say("cannot open the probe file to read"); return 0; }
	if (!ReadFile(h, buf, sizeof buf - 1, &r, NULL)) { CloseHandle(h); say("cannot read the probe file"); return 0; }
	CloseHandle(h);
	buf[r] = 0;
	match = r == sizeof PROBE - 1 && memcmp(buf, PROBE, r) == 0;
	h = CreateFileA(RESULT, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
	if (h == INVALID_HANDLE_VALUE) { say("cannot create the result file"); return 0; }
	putstr(h, painted ? "painted 1\n" : "painted 0\n");
	putstr(h, "write 1\n");
	putstr(h, "read 1\n");
	putstr(h, match ? "match 1\n" : "match 0\n");
	putstr(h, "readback ");
	putstr(h, buf);
	if (!r || buf[r - 1] != '\n') putstr(h, "\n");
	CloseHandle(h);
	say(match ? "the file was written and read back" : "the file did not read back the same");
	return match;
}

static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM a, LPARAM b)
{
	switch (m) {
	case WM_PAINT: {
		PAINTSTRUCT ps;
		HDC dc = BeginPaint(h, &ps);
		RECT r;
		GetClientRect(h, &r);
		FillRect(dc, &r, fill);
		EndPaint(h, &ps);
		painted = 1;
		return 0;
	}
	case WM_ERASEBKGND:
		return 1;
	case WM_TIMER:
		if (!probed && painted) { probed = 1; probe_files(); }
		if (GetFileAttributesA("C:\\keep32.stop") != INVALID_FILE_ATTRIBUTES || ++ticks > 240) DestroyWindow(h);
		return 0;
	case WM_DESTROY:
		PostQuitMessage(0);
		return 0;
	}
	return DefWindowProcA(h, m, a, b);
}

int WINAPI WinMain(HINSTANCE in, HINSTANCE prev, LPSTR cmd, int show)
{
	(void)prev; (void)cmd; (void)show;
	WNDCLASSA c;
	memset(&c, 0, sizeof c);
	c.lpfnWndProc = proc; c.hInstance = in; c.lpszClassName = "RudolfKeep32";
	c.hCursor = LoadCursor(NULL, IDC_ARROW);
	fill = CreateSolidBrush(RGB(255, 0, 254));
	c.hbrBackground = fill;
	if (!RegisterClassA(&c)) { say("RegisterClass failed"); return 1; }
	wnd = CreateWindowExA(0, "RudolfKeep32", "Rudolf 32-bit Wine check", WS_OVERLAPPEDWINDOW | WS_VISIBLE,
			      60, 60, 600, 400, NULL, NULL, in, NULL);
	if (!wnd) { say("CreateWindowEx failed"); return 1; }
	ShowWindow(wnd, SW_SHOW);
	UpdateWindow(wnd);
	SetTimer(wnd, 1, 250, NULL);
	MSG msg;
	while (GetMessageA(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageA(&msg); }
	DeleteObject(fill);
	return 0;
}
