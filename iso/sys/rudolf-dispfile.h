/* Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, item 1): between rudolf-display, which runs as the user rdisplay, and the programs that
 * trust what it says less than they trust themselves.
 *
 * 1. Its files. Everything it writes is in DISP_DIR, a folder of its own that root makes anew each time it starts it. Whoever took
 *    rudolf-display over could put anything there: a link to a file only root may read, a pipe nobody ever writes to, a file without
 *    end. So nobody opens a file there by its path: disp_slurp reads a plain file of the folder's own owner, with one name, of at
 *    most DISP_MAX bytes, never through a link and never waiting. What it says is still its word only: each reader checks it.
 *    Scripts read through "rudolf-display --read NAME", which is this. Nobody but rudolf-display writes there.
 * 2. Its requests. DISP_KEYS is all it can have root do: twelve commands, each a script and its arguments written here, asked for
 *    by their number in one byte. rudolfd answers them (rudolfd-keys.inc), and only from this user.
 * GPL-2.0-or-later. */
#ifndef RUDOLF_DISPFILE_H
#define RUDOLF_DISPFILE_H
#include <fcntl.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/stat.h>

#define DISP_USER "rdisplay"   /* (iso/systools/adddisplay.sh; 960, as the device rules have it) */
#define DISP_UID 960
#ifndef DISP_RUN
#define DISP_RUN "/run/rudolf"
#endif
#define DISP_DIR DISP_RUN "/display"
#define DISP_ASK DISP_RUN "/display-ask"   /* (the socket of 2) */
#define DISP_MAX 65536

/* a file of rudolf-display's, open for reading, or -1; *size its size now */
__attribute__((unused)) static int disp_open(const char *name, size_t *size)
{
	if (!*name || strchr(name, '/') || name[0] == '.') return -1;
	int d = open(DISP_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) return -1;
	struct stat ds, st; int f = fstat(d, &ds) ? -1 : openat(d, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_NOCTTY | O_CLOEXEC); close(d);
	if (f < 0) return -1;
	if (fstat(f, &st) || !S_ISREG(st.st_mode) || st.st_uid != ds.st_uid || st.st_nlink != 1 || st.st_size > DISP_MAX) { close(f); return -1; }
	if (size) *size = (size_t)st.st_size;
	return f;
}
/* its text (free it), or NULL */
__attribute__((unused)) static char *disp_slurp(const char *name)
{
	int f = disp_open(name, NULL); if (f < 0) return NULL;
	char *b = malloc(DISP_MAX + 1); size_t n = 0; ssize_t r;
	while (b && n < DISP_MAX && (r = read(f, b + n, DISP_MAX - n)) > 0) n += (size_t)r;
	close(f); if (!b) return NULL;
	b[n] = 0; char *s = realloc(b, n + 1); return s ? s : b;
}

/* a file's place in time: another write is another number (its time and its inode: written anew by a rename) */
typedef struct { long long t; unsigned long long i; } disp_key;
__attribute__((unused)) static disp_key disp_keyof(const char *path) { struct stat st; disp_key k = {-1, 0}; if (!lstat(path, &st)) { k.t = (long long)st.st_mtim.tv_sec * 1000000000LL + st.st_mtim.tv_nsec; k.i = st.st_ino; } return k; }
__attribute__((unused)) static int disp_same(disp_key a, disp_key b) { return a.t == b.t && a.i == b.i; }

/* what it may ask for: the keys, the charger, the lid and the power button, and the two emergency keys */
static const struct { const char *script, *a, *b; } DISP_KEYS[] __attribute__((unused)) = {
	{ 0, 0, 0 },   /* (0: nothing) */
	{ "hotkey", "volume", "up" }, { "hotkey", "volume", "down" }, { "hotkey", "volume", "mute" }, { "hotkey", "mic", "mute" },
	{ "hotkey", "brightness", "up" }, { "hotkey", "brightness", "down" },
	{ "power", "apply", 0 }, { "power", "lid", "closed" }, { "power", "lid", "open" }, { "power", "button", 0 },
	{ "desktop-priority", "on", 0 },   /* (Ctrl+Alt+Del: and "taskmgr" to the desktop) */
	{ "desktop-safe", "keys", 0 },     /* (Ctrl+Alt+Backspace held) */
};
enum { DK_VOLUP = 1, DK_VOLDOWN, DK_MUTE, DK_MIC, DK_BRUP, DK_BRDOWN, DK_POWER, DK_LIDSHUT, DK_LIDOPEN, DK_BUTTON, DK_TASKMGR, DK_SAFE, DK_N };
#endif
