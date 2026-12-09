/* cageprobe.exe (1.6.4 Part 9, item 6; winecage164_wine_t.sh): a Windows program that tries to open what it is given, through Wine's
   own file calls (CreateFileA, FindFirstFileA: Wine's server opens the files), and says what it got, one line each:
   "r:PATH" read a file, "w:PATH" write (make) a file, "d:PATH" list a folder (PATH\*). "yes OP PATH" or "no OP PATH". */
#include <windows.h>
#include <stdio.h>
int main(int argc, char **argv)
{
	for (int i = 1; i < argc; i++) {
		const char *a = argv[i], *p = a + 2; int ok = 0;
		if (a[0] == 'r') { HANDLE h = CreateFileA(p, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
			if (h != INVALID_HANDLE_VALUE) { char b[16]; DWORD n = 0; ok = ReadFile(h, b, sizeof b, &n, NULL) && n > 0; CloseHandle(h); } }
		else if (a[0] == 'w') { HANDLE h = CreateFileA(p, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
			if (h != INVALID_HANDLE_VALUE) { DWORD n = 0; ok = WriteFile(h, "x\n", 2, &n, NULL) && n == 2; CloseHandle(h); } }
		else if (a[0] == 'd') { char q[600]; WIN32_FIND_DATAA f; snprintf(q, sizeof q, "%s\\*", p);
			HANDLE h = FindFirstFileA(q, &f); if (h != INVALID_HANDLE_VALUE) { ok = 1; FindClose(h); } }
		printf("%s %c %s\n", ok ? "yes" : "no", a[0], p);
	}
	fflush(stdout);
	return 0;
}
