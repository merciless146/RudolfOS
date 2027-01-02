/* 1.6.5: patch 0002's test program (iso/wine/patches/0002-ws2_32-keep-a-finished-threads-hostent.patch). What Starport GE does: a name looked up
   with gethostbyname() in a thread of its own, which keeps the pointer it was given and ends; the answer read afterwards by another
   thread. In between, memory of every size is taken and filled with FF00FFFF's bytes, a picture's transparent colour, as the game's were.
     hostthread.exe         "kept" (exit 0): the answer is as the thread got it, also after 60 more such threads; "lost" (exit 1)
     hostthread.exe many    3000 such threads: how much more memory the program then has (exit 0: less than 4 MB)
   GPL-2.0-or-later. */
#include <winsock2.h>
#include <windows.h>
#include <psapi.h>
#include <stdio.h>
#include <string.h>

static struct hostent *HE; static unsigned char ADDR[4]; static char NAME[256];
static DWORD WINAPI look(void *first)
{
	struct hostent *h = gethostbyname("localhost");
	if (!h) return 1;
	if (first) { HE = h; memcpy(ADDR, h->h_addr_list[0], 4); lstrcpynA(NAME, h->h_name, sizeof NAME); }
	return 0;
}
static int one(void *first)
{
	DWORD rc = 1; HANDLE t = CreateThread(NULL, 0, look, first, 0, NULL); if (!t) return 1;
	WaitForSingleObject(t, INFINITE); GetExitCodeThread(t, &rc); CloseHandle(t); return rc;
}
static void fill(void)
{
	static const size_t S[] = { 16, 24, 32, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024, 2048 };
	for (int r = 0; r < 64; r++) for (size_t i = 0; i < sizeof S / sizeof *S; i++) { unsigned *p = HeapAlloc(GetProcessHeap(), 0, S[i]); for (size_t k = 0; p && k < S[i] / 4; k++) p[k] = 0xffff00ffu; }   /* (kept: as a picture is) */
}
static int whole(void)
{
	if (IsBadReadPtr(HE, sizeof *HE) || IsBadReadPtr(HE->h_addr_list, sizeof(char *)) || IsBadReadPtr(HE->h_addr_list[0], 4) || IsBadReadPtr(HE->h_name, 1)) return 0;
	return !memcmp(HE->h_addr_list[0], ADDR, 4) && !strcmp(HE->h_name, NAME);
}
static SIZE_T mine(void) { PROCESS_MEMORY_COUNTERS c; c.cb = sizeof c; return GetProcessMemoryInfo(GetCurrentProcess(), &c, sizeof c) ? c.PagefileUsage : 0; }
int main(int argc, char **argv)
{
	WSADATA w; if (WSAStartup(0x0101, &w)) { puts("no sockets"); return 2; }
	if (argc > 1 && !strcmp(argv[1], "many")) {
		for (int i = 0; i < 200; i++) if (one(NULL)) { puts("no answer for localhost"); return 2; }
		SIZE_T a = mine(); for (int i = 0; i < 3000; i++) one(NULL);
		SIZE_T b = mine(); long k = b > a ? (long)((b - a) >> 10) : 0; printf("grown %ld KB\n", k); return k < 4096 ? 0 : 1;
	}
	if (one(&HE)) { puts("no answer for localhost"); return 2; }
	printf("localhost is %u.%u.%u.%u (%s)\n", ADDR[0], ADDR[1], ADDR[2], ADDR[3], NAME);
	fill(); if (!whole()) { puts("lost: the answer was written over once its thread had ended"); return 1; }
	for (int i = 0; i < 60; i++) one(NULL);
	fill(); if (!whole()) { puts("lost: after 60 more threads"); return 1; }
	puts("kept"); return 0;
}
