/* Rudolf OS 1.6.4: /usr/lib/rudolf/btctl-keep.so, loaded into bluetoothctl (only there) by /usr/lib/rudolf/bluetooth for its short commands.
 *
 * Ubuntu 24.04's bluetoothctl (BlueZ 5.72) reads memory it has already freed on its way out, in every run that found an adapter: main() ends with
 * bt_shell_run(), which frees the shell's list of inputs (bt_shell_cleanup, src/shared/shell.c) and keeps the pointer; g_dbus_client_unref() after
 * it calls disconnect_handler() -> bt_shell_detach(), which walks that freed list. Where the memory has been used again meanwhile, the program ends
 * with a segmentation fault, and what it had to print, still in its buffer, is lost: Settings then saw Bluetooth off, or a device missing.
 * Measured 2026-12-24 against a stand-in for bluetoothd: 6 runs in 2,460, and 45 in 2,820 while devices came and went; with this, none in 9,720.
 *
 * So a small block freed inside these runs is given back only after 65,536 others were freed: long after the program has ended, for all but a scan,
 * and a scan keeps a few megabytes more; the system takes everything back when the run ends.
 * Not for the pairing agent, the one bluetoothctl that stays. To be taken out once the release is built with a BlueZ that clears the pointer
 * (iso/qt/host/btexit164_t.sh's second check then says so). GPL-2.0-or-later. */
#include <malloc.h>
#include <stddef.h>
extern void __libc_free(void *p);
#define KEEP 65536u
static void *Ring[KEEP]; static unsigned At;
void free(void *p)
{
	if (!p) return;
	if (malloc_usable_size(p) <= 256) p = __atomic_exchange_n(&Ring[__atomic_fetch_add(&At, 1, __ATOMIC_RELAXED) % KEEP], p, __ATOMIC_ACQ_REL);
	__libc_free(p);
}
