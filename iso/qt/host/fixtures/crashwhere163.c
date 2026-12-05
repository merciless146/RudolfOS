/* 1.6.3 (docs/plan-1.6.3.md Part 3): health.log's crash entry keeps where the program crashed too (the library and the
   offset inside it), the way crash_list's entries do -- the kernel's own line is rotated out after 4 starts, and nothing
   else kept where it was. Compiled from rudolfd.c itself (main renamed), as admincheckapi.c: crash_entry, the entry
   health_tick keeps for each of the kernel's crash lines, is given the fixture lines and health.log is read back. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(void)
{
	/* the owner's ThinkPad, 2026-12-05 01:22:36: rudolf-settings' segfault, exactly as the kernel writes it */
	crash_entry("rudolf-settings[9979]: segfault at 0 ip 00007f3c1a2b3c4d sp 00007ffd12345678 error 4 in libc.so.6[7f3c1a200000+1a0000]");
	/* a crash line with no library named (an empty "in"): the entry stays as it was */
	crash_entry("cmatrix[4242]: segfault at 10 ip 000055d1c0ffee00 sp 00007ffd87654321 error 6");
	return 0;
}
