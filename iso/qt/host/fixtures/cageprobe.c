/* cageprobe.exe (1.6.4 Part 9, item 6; winecage164_wine_t.sh): a Windows program that tries to open what it is given, through Wine's
   own file calls (CreateFileA, FindFirstFileA: Wine's server opens the files), and says what it got, one line each:
   "r:PATH" read a file, "w:PATH" write (make) a file, "d:PATH" list a folder (PATH\*). "yes OP PATH" or "no OP PATH".
   1.6.5 (docs/plan-1.6.5.md Part 29, item 6): "s:NAME" makes a shortcut NAME.lnk on the Desktop as a setup does (the shell's own
   IShellLink, saved in the Desktop folder the shell names), and "no s NAME 0x80070005" says what was refused. */
#define COBJMACROS
#include <windows.h>
#include <initguid.h>
#include <shlobj.h>
#include <stdio.h>
static HRESULT shortcut(const char *name)
{
	WCHAR dir[MAX_PATH], to[MAX_PATH + 80]; IShellLinkW *l = NULL; IPersistFile *f = NULL;
	HRESULT h = CoInitialize(NULL);
	if (SUCCEEDED(h)) h = SHGetFolderPathW(NULL, CSIDL_DESKTOPDIRECTORY, NULL, 0, dir);
	if (SUCCEEDED(h)) h = CoCreateInstance(&CLSID_ShellLink, NULL, CLSCTX_INPROC_SERVER, &IID_IShellLinkW, (void **)&l);
	if (SUCCEEDED(h)) h = IShellLinkW_SetPath(l, L"C:\\windows\\notepad.exe");
	if (SUCCEEDED(h)) h = IShellLinkW_QueryInterface(l, &IID_IPersistFile, (void **)&f);
	if (SUCCEEDED(h)) { wsprintfW(to, L"%s\\%S.lnk", dir, name); h = IPersistFile_Save(f, to, TRUE); }
	if (f) IPersistFile_Release(f);
	if (l) IShellLinkW_Release(l);
	return h;
}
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
		else if (a[0] == 's') { HRESULT r = shortcut(p); if (FAILED(r)) { printf("no s %s 0x%08lx\n", p, (unsigned long)r); continue; } ok = 1; }
		printf("%s %c %s\n", ok ? "yes" : "no", a[0], p);
	}
	fflush(stdout);
	return 0;
}
