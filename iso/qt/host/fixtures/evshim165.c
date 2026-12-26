/* dispuser165_t.sh: a pipe in /dev/input stands in for an input device where the machine has none: loaded into rudolf-display, this
 * answers the questions EVIOCG... for a pipe, after the kernel was really asked (so that the fence has its say first).
 * A pipe others may read (0644) is a lid's switch, else it is a keyboard. */
#define _GNU_SOURCE
#include <errno.h>
#include <stdarg.h>
#include <string.h>
#include <unistd.h>
#include <linux/input.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <sys/syscall.h>
int ioctl(int fd, unsigned long r, ...)
{
	va_list l; va_start(l, r); unsigned char *b = va_arg(l, void *); va_end(l);
	int rc = (int)syscall(SYS_ioctl, fd, r, b); struct stat st; int e = errno;
	if (rc >= 0 || e == EPERM || _IOC_TYPE(r) != 'E' || fstat(fd, &st) || !S_ISFIFO(st.st_mode)) { errno = e; return rc; }
	unsigned n = _IOC_NR(r), z = _IOC_SIZE(r); int lid = (st.st_mode & 4) != 0; memset(b, 0, z);
	if (n == 6) { strncpy((char *)b, lid ? "Stand-in lid" : "Stand-in keyboard", z - 1); return (int)z; }
	if (n == 0x20) b[0] = lid ? 1 << EV_SW : 1 << EV_KEY;
	else if (n == 0x20 + EV_KEY && !lid) memset(b, 0xff, z < 31 ? z : 31);   /* (keys 0 to 247: no controller, no touch) */
	else if (n == 0x20 + EV_SW && lid) b[0] = 1 << SW_LID;
	return (int)z;
}
