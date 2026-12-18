/* (included by rudolf-drives.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by
 * Bluetooth, sent to a paired device and taken from one for the account signed in (obexd, through rudolf-obex.c)
 *
 *   drives bt-files               as things are now: what belongs to another sign-in ended; the receiving started, if it may be
 *   drives bt-files on|off        the account signed in takes files by Bluetooth or not (remembered: PERSIST/etc/rudolf/bt-files-off)
 *   drives bt-devices             JSON: the paired devices, and whether each takes files
 *   drives bt-send MAC            the files on standard input (a socket: a name and one descriptor a message, "E" the last) sent to a
 *                                 paired device; prints the transfer's number
 *   drives bt-answer ID yes|no    the answer to "Accept a file from Phone?"
 *   drives bt-cancel ID           a transfer stopped
 *
 * Nothing rudolfd says is taken for granted: whose sign-in it is, whether the screen is locked, whether the device is paired (its key kept by
 * BlueZ, BTSTORE) and takes files are found here again.
 *
 * Receiving runs only while all of this holds: an account is signed in (never Guest, nor nobody), it has not turned it off, Bluetooth is on, a
 * device is paired that can send files, and the screen is not locked. A device that is not paired is refused without a question. Each file is
 * asked about (45 s, then no), and nothing of it is kept without a yes.
 *
 * Who does what: a keeper for the receiving and one for each sending (this program, staying as root, reading nothing a device sent but a name,
 * a size and how much has come) starts rudolf-obex in a file system of its own (usr read only, the staging folder, the system bus's socket when it
 * receives) and in process and IPC namespaces of its own, as the user obex (956) without capabilities. The staging folder is in the account's own
 * home (.rudolf-bt: encrypted as the home is), root's, with one folder in it that obex may write. A file that has come whole is given to the account
 * and linked into its Downloads by a child that has become the account's user, under a free name; nothing is ever written over.
 *
 * RUN/btfiles/ (root's, the desktop's group may read): recv, out-ID: the keepers' records, locked (flock) while they live; recv.state: why nothing is
 * received; t-ID: a transfer, JSON, kept until the sign-in ends; t-ID.say: an answer on its way to the keeper. */
#include <sched.h>
#include <sys/resource.h>
#ifndef SYS_open_tree
#define SYS_open_tree 428
#define SYS_move_mount 429
#endif
#define BT_UID ((uid_t)atoi(rr_env("RR_TEST_OBEX_UID", "956")))   /* (obex: etc/passwd, iso/systools/addobex.sh) */
#define BT_STORE rr_env("RR_TEST_BTSTORE", "/persist/bluetooth")
#define BT_OFF rr_env("RR_TEST_BTOFF", "/persist/etc/bluetooth-off")          /* (Bluetooth turned off: /usr/lib/rudolf/bluetooth off) */
#define BT_NO rr_env("RR_TEST_BTNO", "/persist/etc/rudolf/bt-files-off")      /* (the accounts that take no files, an id a line) */
#define BT_BUS rr_env("RR_TEST_BUS", "/run/dbus/system_bus_socket")
#define BT_SENDS 3             /* sendings at a time */
#define BT_FILES 32            /* files a sending */
#define BT_ASK 45              /* seconds a question waits */
#define BT_KEPT 20             /* transfers remembered for a sign-in */
#define BT_ROOM (256LL << 20)  /* what a received file leaves free */
#define BT_STAGE ".rudolf-bt"

struct bt_dev { char mac[18], name[200]; int takes; };
struct bt_x { char id[9], mac[18], dev[200], name[256], state[16], why[160], path[PATH_MAX]; int in, n, of; long long size, sent, t; };
static char bt_mark[100], bt_acct[80]; static uid_t bt_user;

static void bt_path(char *o, size_t n, const char *f, const char *ext) { snprintf(o, n, "%s/btfiles/%s%s", RUNDIR, f, ext); }
static int bt_mac_ok(const char *m)
{
	if (!m || strlen(m) != 17) return 0;
	for (int i = 0; i < 17; i++) { if (i % 3 == 2) { if (m[i] != ':') return 0; } else if (!isxdigit((unsigned char)m[i]) || islower((unsigned char)m[i])) return 0; }
	return 1;
}
static int bt_id_ok(const char *s) { if (!s || strlen(s) != 8) return 0; for (; *s; s++) if (!((*s >= '0' && *s <= '9') || (*s >= 'a' && *s <= 'f'))) return 0; return 1; }
static int bt_locked(void) { char p[PATH_MAX]; snprintf(p, sizeof p, "%s/usbhold/locked", RUNDIR); return !access(p, F_OK); }
static int bt_dir(void)
{
	char p[PATH_MAX]; struct stat st; snprintf(p, sizeof p, "%s/btfiles", RUNDIR); mkdir(p, 0750);
	if (lstat(p, &st) || !S_ISDIR(st.st_mode) || st.st_uid) return -1;
	return lchown(p, 0, RR_DESK_UID) || chmod(p, 0750) ? -1 : 0;
}

/* a name from a device or a file, made plain: its last part, valid UTF-8, no control characters, none that turn the text around (a name
   that reads "photo.jpg" and is not), no dot in front, at most 200 bytes with its ending kept */
static void bt_name(const char *in, char *o, size_t on)
{
	const char *b = in; for (const char *c = in; *c; c++) if (*c == '/' || *c == '\\') b = c + 1;
	while (*b == '.' || *b == ' ') b++;
	char t[1200]; size_t k = 0;
	for (const unsigned char *c = (const unsigned char *)b; *c && k < sizeof t - 5;) {
		int n = *c < 0x80 ? 1 : *c >= 0xc2 && *c < 0xe0 ? 2 : *c >= 0xe0 && *c < 0xf0 ? 3 : *c >= 0xf0 && *c < 0xf5 ? 4 : 0; unsigned u = n == 1 ? *c : n ? *c & (0xff >> (n + 1)) : 0;
		for (int i = 1; i < n; i++) { if ((c[i] & 0xc0) != 0x80) { n = 0; break; } u = u << 6 | (c[i] & 0x3f); }
		if (!n || (n == 3 && (u < 0x800 || (u >= 0xd800 && u < 0xe000))) || (n == 4 && (u < 0x10000 || u > 0x10ffff))) { t[k++] = '_'; c++; continue; }
		if (u < 0x20 || (u >= 0x7f && u < 0xa0) || u == 0x61c || u == 0x200e || u == 0x200f || (u >= 0x2028 && u <= 0x202e) || (u >= 0x2066 && u <= 0x2069) || u == 0xfeff || (n == 1 && strchr("\"*:<>?|", (int)u))) t[k++] = '_';
		else { memcpy(t + k, c, (size_t)n); k += (size_t)n; }
		c += n;
	}
	t[k] = 0; while (k && (t[k - 1] == ' ' || t[k - 1] == '.')) t[--k] = 0;
	if (!k) snprintf(t, sizeof t, "Bluetooth file");
	size_t max = on - 1 < 200 ? on - 1 : 200; k = strlen(t);
	if (k > max) { char *e = strrchr(t, '.'); size_t el = e ? strlen(e) : 0; if (el > 20) el = 0;
		size_t cut = max - el; while (cut && ((unsigned char)t[cut] & 0xc0) == 0x80) cut--;
		if (el) memmove(t + cut, t + k - el, el);
		t[cut + el] = 0; }
	snprintf(o, on, "%s", t);
}
static size_t bt_js(char *o, size_t n, const char *s)
{
	size_t k = 0; if (n > 1) o[k++] = '"';
	for (const unsigned char *c = (const unsigned char *)s; *c && k + 8 < n; c++) {
		if (*c == '"' || *c == '\\') { o[k++] = '\\'; o[k++] = (char)*c; } else if (*c < 0x20) k += (size_t)snprintf(o + k, n - k, "\\u%04x", *c); else o[k++] = (char)*c;
	}
	if (k + 1 < n) o[k++] = '"';
	o[k] = 0; return k;
}
static int bt_write(const char *path, const char *b)
{
	char t[PATH_MAX]; if (snprintf(t, sizeof t, "%s.new", path) >= (int)sizeof t) return -1;
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0640); if (f < 0) return -1;
	int ok = write(f, b, strlen(b)) == (ssize_t)strlen(b) && !fchown(f, 0, RR_DESK_UID); close(f);
	if (!ok || rename(t, path)) { unlink(t); return -1; }
	return 0;
}
/* a transfer told: its record, and (when its state changed: ev) the desktop's event line */
static void bt_say(struct bt_x *x, const char *state, const char *why)
{
	int ev = state && strcmp(state, x->state); if (state) snprintf(x->state, sizeof x->state, "%s", state); if (why) snprintf(x->why, sizeof x->why, "%s", why);
	static char b[12000]; char nm[1600], dv[1300], pa[4200], wy[500]; bt_js(nm, sizeof nm, x->name); bt_js(dv, sizeof dv, x->dev); bt_js(pa, sizeof pa, x->path); bt_js(wy, sizeof wy, x->why);
	snprintf(b, sizeof b, "{\"id\":\"%s\",\"dir\":\"%s\",\"mac\":\"%s\",\"device\":%s,\"name\":%s,\"size\":%lld,\"done\":%lld,\"n\":%d,\"of\":%d,\"state\":\"%s\",\"why\":%s,\"path\":%s,\"t\":%lld,\"sess\":\"%s\"}\n",
		x->id, x->in ? "in" : "out", x->mac, dv, nm, x->size, x->sent, x->n, x->of, x->state, wy, pa, x->t, bt_mark);
	char f[16], p[PATH_MAX]; snprintf(f, sizeof f, "t-%s", x->id); bt_path(p, sizeof p, f, ""); bt_write(p, b);
	if (ev) {
		char l[120]; int k = snprintf(l, sizeof l, "btfile {\"id\":\"%s\",\"dir\":\"%s\",\"state\":\"%s\"}\n", x->id, x->in ? "in" : "out", x->state); snprintf(p, sizeof p, "%s/events", RUNDIR);
		int e = open(p, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC | O_NOFOLLOW, 0644); if (e >= 0) { if (write(e, l, (size_t)k) < 0) {} close(e); }
	}
}
/* a new transfer's number; the oldest ended ones beyond BT_KEPT forgotten */
static void bt_new(struct bt_x *x)
{
	unsigned v = 0; if (syscall(SYS_getrandom, &v, sizeof v, 0) != (long)sizeof v) v = (unsigned)time(NULL) ^ (unsigned)getpid() << 16;
	struct timespec ts; clock_gettime(CLOCK_REALTIME, &ts); snprintf(x->id, sizeof x->id, "%08x", v);
	x->t = (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;   /* (milliseconds: two in one second stay in order) */
	x->state[0] = x->why[0] = x->path[0] = 0; x->sent = 0;
	char d[PATH_MAX], old[16] = ""; snprintf(d, sizeof d, "%s/btfiles", RUNDIR); DIR *h = opendir(d); struct dirent *e; int n = 0; time_t ot = 0;
	while (h && (e = readdir(h))) { struct stat st; if (strncmp(e->d_name, "t-", 2) || strlen(e->d_name) != 10 || fstatat(dirfd(h), e->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue;
		n++; if (!*old || st.st_mtime < ot) { snprintf(old, sizeof old, "%s", e->d_name); ot = st.st_mtime; } }
	if (n >= BT_KEPT && time(NULL) - ot > 120) unlinkat(dirfd(h), old, 0);
	if (h) closedir(h);
}

/* ---- the paired devices (BlueZ's own records: BTSTORE/ADAPTER/DEVICE/info) */
static void bt_unesc(char *s) { char *o = s; for (; *s; s++) { if (*s == '\\' && s[1]) { s++; *o++ = *s == 's' ? ' ' : strchr("ntr", *s) ? ' ' : *s; } else *o++ = *s; } *o = 0; }
static int bt_info(const char *ad, const char *mac, struct bt_dev *d)
{
	char p[PATH_MAX], l[2000], nm[700] = "", al[700] = ""; snprintf(p, sizeof p, "%s/%s/%s/info", BT_STORE, ad, mac);
	FILE *f = fopen(p, "re"); if (!f) return 0;
	int key = 0, push = 0, listed = 0; unsigned long cls = 0;
	while (fgets(l, sizeof l, f)) { l[strcspn(l, "\r\n")] = 0;
		if (!strcmp(l, "[LinkKey]")) key = 1;
		else if (!strncmp(l, "Name=", 5)) snprintf(nm, sizeof nm, "%.600s", l + 5); else if (!strncmp(l, "Alias=", 6)) snprintf(al, sizeof al, "%.600s", l + 6);
		else if (!strncmp(l, "Class=", 6)) cls = strtoul(l + 6, NULL, 16); else if (!strncmp(l, "Services=", 9)) { listed = l[9] != 0; push = strstr(l, "00001105-0000-1000-8000-00805f9b34fb") != NULL; } }
	fclose(f); if (!key) return 0;   /* (seen once, or paired only for Bluetooth LE: no files) */
	bt_unesc(nm); bt_unesc(al); snprintf(d->mac, sizeof d->mac, "%s", mac); bt_name(*al ? al : *nm ? nm : mac, d->name, sizeof d->name);
	/* (a computer or a phone whose services BlueZ has not written down yet is tried; one that lists them without Object Push, as an
	   iPhone, takes no files) */
	unsigned maj = (cls >> 8) & 0x1f; d->takes = push || (!listed && (maj == 1 || maj == 2));
	return 1;
}
static int bt_devices(struct bt_dev *v, int max, const char *only)
{
	int n = 0; DIR *a = opendir(BT_STORE); struct dirent *e, *f;
	while (a && (e = readdir(a))) { if (!bt_mac_ok(e->d_name)) continue;
		char p[PATH_MAX]; snprintf(p, sizeof p, "%s/%s", BT_STORE, e->d_name); DIR *b = opendir(p);
		while (b && n < max && (f = readdir(b))) { if (!bt_mac_ok(f->d_name) || (only && strcmp(only, f->d_name))) continue;
			int had = 0; for (int i = 0; i < n; i++) had |= !strcmp(v[i].mac, f->d_name);
			if (!had && bt_info(e->d_name, f->d_name, &v[n])) n++; }
		if (b) closedir(b); }
	if (a) closedir(a);
	return n;
}
static int bt_print_devices(void)
{
	struct bt_dev v[64]; int n = bt_devices(v, 64, NULL); char j[1300]; printf("[");
	for (int i = 0; i < n; i++) { bt_js(j, sizeof j, v[i].name); printf("%s{\"mac\":\"%s\",\"name\":%s,\"takes\":%s}", i ? "," : "", v[i].mac, j, v[i].takes ? "true" : "false"); }
	printf("]\n"); return 0;
}
static int bt_adapter(void)
{
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/class/bluetooth", SYSFS); DIR *d = opendir(p); struct dirent *e; int n = 0;
	while (d && (e = readdir(d))) n += !strncmp(e->d_name, "hci", 3) && !strchr(e->d_name, ':');
	if (d) closedir(d);
	return n;
}
/* the accounts that take no files */
static int bt_refuses(const char *acct)
{
	FILE *f = fopen(BT_NO, "re"); char l[100]; int y = 0; while (f && fgets(l, sizeof l, f)) { l[strcspn(l, "\r\n")] = 0; y |= !strcmp(l, acct); }
	if (f) fclose(f);
	return y;
}
static int bt_set(const char *acct, int on)
{
	char b[8192] = "", l[100]; size_t k = 0; FILE *f = fopen(BT_NO, "re");
	while (f && fgets(l, sizeof l, f)) { l[strcspn(l, "\r\n")] = 0; if (acct_ok(l) && strcmp(l, acct) && k + 100 < sizeof b) k += (size_t)snprintf(b + k, sizeof b - k, "%s\n", l); }
	if (f) fclose(f);
	if (!on) snprintf(b + k, sizeof b - k, "%s\n", acct);
	char t[PATH_MAX]; snprintf(t, sizeof t, "%s.new", BT_NO); int d = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644); if (d < 0) return 1;
	int ok = write(d, b, strlen(b)) == (ssize_t)strlen(b) && !fsync(d); close(d); if (!ok || rename(t, BT_NO)) { unlink(t); return 1; }
	return 0;
}
/* why nothing is received now; NULL: it may be */
static const char *bt_why(void)
{
	struct bt_dev v[64]; int n, y = 0; struct stat st;
	if (!*bt_acct || !strcmp(bt_acct, "guest")) return "nobody";
	if (bt_refuses(bt_acct)) return "off";
	if (!access(BT_OFF, F_OK) || !bt_adapter()) return "bluetooth";
	if (stat(BT_BUS, &st) || !S_ISSOCK(st.st_mode)) return "bluetooth";
	n = bt_devices(v, 64, NULL); for (int i = 0; i < n; i++) y |= v[i].takes;
	if (!y) return "device";
	return bt_locked() ? "locked" : NULL;
}

/* ---- whose sign-in it is, its user and its home's folder (a descriptor), as phone_open finds them */
static int bt_home(void)
{
	phone_mark(bt_mark, sizeof bt_mark, bt_acct, sizeof bt_acct); if (!*bt_mark || (strcmp(bt_acct, "guest") && !acct_ok(bt_acct))) { *bt_mark = *bt_acct = 0; return -1; }
	char home[PATH_MAX]; snprintf(home, sizeof home, "%s", HOME); bt_user = RR_DESK_UID;
	if (strcmp(bt_acct, "guest")) { int ret = 0; unsigned au = acct_uid(bt_acct, &ret); if (ret && !au) return -1;
		if (au) bt_user = au;
		snprintf(home, sizeof home, "%s/%s", HOMEROOT, bt_acct); }
	return open(home, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
}
/* a folder of the staging folder emptied and deleted (two folders deep, as rudolf-obex and this file make them; links never followed) */
static void bt_rm(int at, const char *name, int deep)
{
	int d = openat(at, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) { unlinkat(at, name, 0); return; }
	DIR *h = fdopendir(d); struct dirent *e; if (!h) { close(d); return; }
	while ((e = readdir(h))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; if (unlinkat(dirfd(h), e->d_name, 0) && deep > 0) bt_rm(dirfd(h), e->d_name, deep - 1); }
	closedir(h); unlinkat(at, name, AT_REMOVEDIR);
}
/* HOME/.rudolf-bt (root's, closed to all others) and a new folder SUB in it, obex's; a descriptor of SUB, *top of the staging folder */
static int bt_stage(int hd, const char *sub, int *top)
{
	struct stat st; *top = -1;
	if (mkdirat(hd, BT_STAGE, 0700) && errno != EEXIST) return -1;
	int t = openat(hd, BT_STAGE, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (t < 0 || fstat(t, &st) || st.st_uid || (st.st_mode & 077)) { if (t >= 0) close(t); return -1; }   /* (the account's own, put there before: not used) */
	bt_rm(t, sub, 2); if (mkdirat(t, sub, 0700)) { close(t); return -1; }
	int s = openat(t, sub, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (s < 0 || fchown(s, BT_UID, BT_UID)) { if (s >= 0) close(s); close(t); return -1; }
	*top = t; return s;
}

/* ---- rudolf-obex in a file system of its own */
static int bt_bind(const char *from, const char *to, int dir, unsigned long fl)
{
	char t[PATH_MAX]; snprintf(t, sizeof t, ".%s", to); struct stat st;
	if (dir) { if (mkdir(t, 0755) && errno != EEXIST) return -1; } else { int f = open(t, O_WRONLY | O_CREAT | O_CLOEXEC, 0644); if (f < 0) return -1; close(f); }
	if (stat(from, &st)) return -1;
	return mount(from, t, NULL, MS_BIND, NULL) || mount(NULL, t, NULL, MS_REMOUNT | MS_BIND | MS_NOSUID | fl, NULL) ? -1 : 0;
}
static int bt_jail(int stage, int recv)
{
	char root[PATH_MAX]; bt_path(root, sizeof root, ".jail", "");
	if (mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL)) return 1;
	mkdir(root, 0700); if (mount("rudolf-obex", root, "tmpfs", MS_NOSUID | MS_NODEV, "mode=0755,size=1m") || chdir(root)) return 2;
	static const char *const D[] = { "usr", "etc", "dev", "run", "run/dbus", "tmp", "in", "out", NULL }; for (int i = 0; D[i]; i++) if (mkdir(D[i], 0755)) return 3;
	{ char o[80]; snprintf(o, sizeof o, "mode=0700,uid=%u,gid=%u,size=256k", (unsigned)BT_UID, (unsigned)BT_UID);   /* (its bus's socket; / is read only) */
	  if (mount("rudolf-obex", "tmp", "tmpfs", MS_NOSUID | MS_NODEV | MS_NOEXEC, o)) return 3; }
	if (bt_bind("/usr", "/usr", 1, MS_RDONLY | MS_NODEV)) return 4;
	static const char *const L[] = { "/lib", "/lib64", NULL };   /* (links into /usr, or folders of their own) */
	for (int i = 0; L[i]; i++) { struct stat st; char l[PATH_MAX]; if (lstat(L[i], &st)) continue;
		if (S_ISLNK(st.st_mode)) { ssize_t n = readlink(L[i], l, sizeof l - 1); if (n <= 0) return 4; l[n] = 0; if (symlink(l, L[i] + 1)) return 4; } else if (bt_bind(L[i], L[i], 1, MS_RDONLY | MS_NODEV)) return 4; }
	if (!access("/etc/ld.so.cache", F_OK) && bt_bind("/etc/ld.so.cache", "/etc/ld.so.cache", 0, MS_RDONLY | MS_NODEV)) return 5;
	{ char l[200]; int f = open("etc/passwd", O_WRONLY | O_CREAT | O_CLOEXEC, 0644), n = snprintf(l, sizeof l, "obex:x:%u:%u:Files by Bluetooth:/tmp:/bin/false\n", (unsigned)BT_UID, (unsigned)BT_UID); if (f < 0 || write(f, l, (size_t)n) != n) return 5; close(f); }
	if (bt_bind("/dev/null", "/dev/null", 0, 0) || bt_bind("/dev/urandom", "/dev/urandom", 0, MS_RDONLY)) return 6;
	if (recv && bt_bind(BT_BUS, "/run/dbus/system_bus_socket", 0, MS_NODEV | MS_RDONLY)) return 7;
	/* (the staging folder: a copy of its mount made before the namespace, as one of the old namespace cannot be bound here, and put in place) */
	{ const char *to = recv ? "in" : "out"; if (syscall(SYS_move_mount, stage, "", AT_FDCWD, to, 4 /* MOVE_MOUNT_F_EMPTY_PATH */)
		|| mount(NULL, to, NULL, MS_REMOUNT | MS_BIND | MS_NOSUID | MS_NODEV | MS_NOEXEC | (recv ? 0 : MS_RDONLY), NULL)) return 8; }
#ifdef RR_TEST
	if (*rr_env("RR_TEST_BIND", "")) { char t[PATH_MAX]; snprintf(t, sizeof t, ".%s", rr_env("RR_TEST_BIND", "")); for (char *c = t + 2; *c; c++) if (*c == '/') { *c = 0; mkdir(t, 0755); *c = '/'; } if (bt_bind(rr_env("RR_TEST_BIND", ""), rr_env("RR_TEST_BIND", ""), 1, MS_NODEV)) return 9; }
#endif
	if (mount(NULL, ".", NULL, MS_REMOUNT | MS_BIND | MS_RDONLY | MS_NOSUID | MS_NODEV, NULL)) return 11;
	if (!syscall(SYS_pivot_root, ".", ".")) return umount2(".", MNT_DETACH) || chdir("/") ? 10 : 0;
	/* (/ is an initramfs, where pivot_root is refused: the new root moved over it, as switch_root does. What it covers is out of reach of
	   a program that cannot chroot again: no capabilities, no_new_privs) */
	if (errno != EINVAL || mount(".", "/", NULL, MS_MOVE, NULL) || chroot(".") || chdir("/")) return 12;
	return 0;
}
/* started, and *ctl this end of its socket; max: the largest file it may write */
static pid_t bt_spawn(int stage, const char *mac, long long max, int *ctl)
{
	int sv[2], tr = (int)syscall(SYS_open_tree, stage, "", AT_EMPTY_PATH | 1 /* OPEN_TREE_CLONE */ | O_CLOEXEC); if (tr < 0) return -1;
	if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv)) { close(tr); return -1; }
	pid_t c = (pid_t)syscall(SYS_clone, SIGCHLD | CLONE_NEWNS | CLONE_NEWPID | CLONE_NEWIPC | CLONE_NEWUTS, 0, 0, 0, 0);
	if (c) { close(sv[1]); close(tr); if (c < 0) close(sv[0]); else *ctl = sv[0]; return c; }
	int lg = -1;
#ifdef RR_TEST
	if (*rr_env("RR_TEST_OBEXLOG", "")) lg = open(rr_env("RR_TEST_OBEXLOG", ""), O_WRONLY | O_CREAT | O_APPEND, 0666);
#endif
	int rc = bt_jail(tr, !mac); if (rc) { char m[80]; int n = snprintf(m, sizeof m, "X\tno place of its own (%d: %s)", rc, strerror(errno)); if (send(sv[1], m, (size_t)n, MSG_NOSIGNAL) < 0) {} _exit(1); }
	if (dup2(sv[1], 14) != 14 || dup2(14, 4) != 4) _exit(1);
	{ int n = open("/dev/null", O_RDWR); if (n < 0 || n == 4) _exit(1); for (int i = 0; i < 3; i++) dup2(n, i);
	  if (lg >= 0) dup2(lg, 2);   /* (the host test's log) */
	}
	for (int f = 3; f < 1024; f++) if (f != 4) close(f);
	fcntl(4, F_SETFD, 0); struct rlimit fs = { (rlim_t)max, (rlim_t)max }; setrlimit(RLIMIT_FSIZE, &fs);
	uid_t u = BT_UID; static const int S[] = { SIGTERM, SIGINT, SIGUSR1, SIGHUP, SIGPIPE, SIGCHLD }; for (size_t i = 0; i < sizeof S / sizeof *S; i++) signal(S[i], SIG_DFL);
	if (setgroups(0, NULL) || setresgid(u, u, u) || setresuid(u, u, u) || getuid() != u || !u || !setuid(0) || !seteuid(0)) _exit(1);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) _exit(1);
	char *av[] = { "rudolf-obex", mac ? "send" : "recv", (char *)mac, NULL }, *env[5] = { NULL };
#ifdef RR_TEST
	static const char *const E[] = { "OBEX_TEST_OBEXD", "OBEX_TEST_PRELOAD", "OBEX_TEST_DIR", "OBEX_TEST_DEBUG", NULL }; static char ev[4][600]; int en = 0;
	for (int i = 0; E[i]; i++) if (*rr_env(E[i], "")) { snprintf(ev[en], sizeof ev[en], "%s=%s", E[i], rr_env(E[i], "")); env[en] = ev[en]; en++; }
#endif
	execve(rr_env("RR_TEST_OBEX", "/usr/lib/rudolf/rudolf-obex"), av, env); _exit(127);
}
static long long bt_free(int fd) { struct statvfs v; return fstatvfs(fd, &v) ? 0 : (long long)v.f_bavail * (long long)v.f_frsize; }

/* ---- the keepers' own: signals, answers, the end */
static volatile sig_atomic_t bt_stop, bt_poke;
static void bt_sig(int s) { if (s == SIGUSR1) bt_poke = 1; else bt_stop = 1; }
static void bt_signals(void)
{
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = bt_sig; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL); sigaction(SIGUSR1, &sa, NULL);
	sa.sa_handler = SIG_IGN; sigaction(SIGHUP, &sa, NULL); sigaction(SIGPIPE, &sa, NULL);
}
/* what was said about transfer ID: 'y', 'n', 'c' (cancel) or 0; taken away */
static int bt_said(const char *id)
{
	char f[16], p[PATH_MAX], b[2] = ""; snprintf(f, sizeof f, "t-%s", id); bt_path(p, sizeof p, f, ".say");
	int d = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (d < 0) return 0;
	if (read(d, b, 1) != 1) b[0] = 0;
	close(d); unlink(p); return b[0];
}
static void bt_end(pid_t c, int *ctl)
{
	if (*ctl >= 0) { close(*ctl); *ctl = -1; } if (c <= 0) return;
	kill(c, SIGTERM); for (int i = 0; i < 40; i++) { if (waitpid(c, NULL, WNOHANG)) return; usleep(50000); }
	kill(c, SIGKILL); waitpid(c, NULL, 0);
}
/* this process becomes a keeper: nothing of the caller's kept, its record written and locked. Its lock's descriptor */
static int bt_keeper(const char *rec)
{
	setsid(); int nul = open("/dev/null", O_RDWR | O_CLOEXEC); for (int i = 0; i < 3; i++) dup2(nul, i); close(nul); bt_signals(); if (chdir("/")) {}
	char p[PATH_MAX], b[300]; bt_path(p, sizeof p, rec, ""); snprintf(b, sizeof b, "{\"sess\":\"%s\",\"pid\":%d}\n", bt_mark, (int)getpid());
	int f = bt_write(p, b) ? -1 : open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f >= 0 && flock(f, LOCK_EX | LOCK_NB)) { close(f); f = -1; }
	return f;
}

/* ---- a file that has come: the account's, in its Downloads. Its name there into o; 0 or -1 (why) */
static int bt_deliver(int hd, int in, const char *tmp, long long size, const char *name, char *o, size_t on, const char **why)
{
	struct stat st; int f = openat(in, tmp, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); *why = "it could not be saved in Downloads";
	if (f < 0 || fstat(f, &st) || !S_ISREG(st.st_mode) || st.st_nlink != 1 || st.st_uid != BT_UID) { if (f >= 0) close(f); return -1; }
	if (size >= 0 && st.st_size != size) { close(f); *why = "it was cut off"; return -1; }
	if (fchmod(f, 0644) || fchown(f, bt_user, bt_user)) { close(f); return -1; }
	int pf[2]; if (pipe2(pf, O_CLOEXEC)) { close(f); return -1; }
	pid_t c = fork();
	if (!c) {   /* (the account's user: its own folder, its own permissions) */
		uid_t u = bt_user; close(pf[0]); if (!u || setgroups(0, NULL) || setresgid(u, u, u) || setresuid(u, u, u) || getuid() != u || !setuid(0)) _exit(1);
		prctl(PR_SET_DUMPABLE, 1, 0, 0, 0); umask(022);   /* (/proc/self/fd is its own again: linkat needs it) */
		int d = openat(hd, "Downloads", O_RDONLY | O_DIRECTORY | O_CLOEXEC); if (d < 0 && errno == ENOENT && !mkdirat(hd, "Downloads", 0755)) d = openat(hd, "Downloads", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
		if (d < 0) _exit(1);
		const char *e = strrchr(name, '.'); if (!e || e == name || strlen(e) > 20) e = name + strlen(name); char t[300], fd[40]; snprintf(fd, sizeof fd, "/proc/self/fd/%d", f);
		for (int i = 1; i < 1000; i++) {
			if (i == 1) snprintf(t, sizeof t, "%s", name); else snprintf(t, sizeof t, "%.*s (%d)%s", (int)(e - name), name, i, e);
			if (!linkat(AT_FDCWD, fd, d, t, AT_SYMLINK_FOLLOW)) { if (write(pf[1], t, strlen(t)) < 0) _exit(1); _exit(0); }
			if (errno == EEXIST) continue;
			if (errno != EXDEV && errno != EPERM && errno != EOPNOTSUPP) _exit(1);
			/* (Downloads on another file system: copied) */
			int w = openat(d, t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (w < 0) { if (errno == EEXIST) continue; _exit(1); }
			static char b[1 << 16]; ssize_t n; lseek(f, 0, SEEK_SET); while ((n = read(f, b, sizeof b)) > 0) if (write(w, b, (size_t)n) != n) { n = -1; break; }
			if (n || fsync(w) || close(w)) { unlinkat(d, t, 0); _exit(1); }
			if (write(pf[1], t, strlen(t)) < 0) _exit(1);
			_exit(0);
		}
		_exit(1);
	}
	close(pf[1]); close(f); int ws = 1; ssize_t n = c < 0 ? -1 : read(pf[0], o, on - 1); o[n > 0 ? n : 0] = 0; close(pf[0]);
	while (c > 0 && waitpid(c, &ws, 0) < 0 && errno == EINTR) {}
	return c > 0 && WIFEXITED(ws) && !WEXITSTATUS(ws) && n > 0 ? 0 : -1;
}

/* ---- the receiving: kept while the sign-in lasts; rudolf-obex runs only while bt_why() is NULL */
static void bt_watch(int in)
{
	char p[PATH_MAX]; const uint32_t M = IN_CREATE | IN_DELETE | IN_MOVED_TO | IN_ONLYDIR; inotify_add_watch(in, RUNDIR, M);   /* (bt-up: Bluetooth has started) */
	snprintf(p, sizeof p, "%s/usbhold", RUNDIR); mkdir(p, 0755); inotify_add_watch(in, p, M); snprintf(p, sizeof p, "%s/btfiles", RUNDIR); inotify_add_watch(in, p, IN_MOVED_TO | IN_ONLYDIR);
	if (inotify_add_watch(in, BT_STORE, M) < 0) return;
	DIR *a = opendir(BT_STORE); struct dirent *e, *f;
	while (a && (e = readdir(a))) { if (!bt_mac_ok(e->d_name)) continue;
		snprintf(p, sizeof p, "%s/%s", BT_STORE, e->d_name); inotify_add_watch(in, p, M); DIR *b = opendir(p); int n = 0;
		while (b && n < 64 && (f = readdir(b))) if (bt_mac_ok(f->d_name)) { snprintf(p, sizeof p, "%s/%s/%s", BT_STORE, e->d_name, f->d_name); inotify_add_watch(in, p, M | IN_CLOSE_WRITE); n++; }
		if (b) closedir(b); }
	if (a) closedir(a);
}
/* a sending's staging folder whose keeper is gone (stopped by force: a sign-out that could not wait) */
static int bt_live(const char *rec, char *sess, size_t n, pid_t *pid);
static void bt_sweep(int top)
{
	int d = fcntl(top, F_DUPFD_CLOEXEC, 3); DIR *h = d < 0 ? NULL : fdopendir(d); struct dirent *e; char v[16][24], s[100]; int n = 0; pid_t k;
	while (h && n < 16 && (e = readdir(h))) if (!strncmp(e->d_name, "out-", 4) && bt_id_ok(e->d_name + 4)) snprintf(v[n++], sizeof v[0], "%s", e->d_name);
	if (h) closedir(h); else if (d >= 0) close(d);
	for (int i = 0; i < n; i++) if (bt_live(v[i], s, sizeof s, &k) != 1) bt_rm(top, v[i], 2);
}
static void bt_recv_keep(int hd, int lk)
{
	int lf = bt_keeper("recv"); if (lf < 0) _exit(1);
	close(lk);
	int in = inotify_init1(IN_CLOEXEC | IN_NONBLOCK); bt_watch(in); char sp[PATH_MAX], was[200] = "-", tmp[16] = ""; bt_path(sp, sizeof sp, "recv", ".state");
	int top = -1, sd = -1, ctl = -1, look = 1, up = 0, fails = 0, nr = 0; pid_t c = 0; time_t again = 0, asked = 0, last = 0, told = 0; struct bt_x x; memset(&x, 0, sizeof x); int busy = 0;   /* busy: 1 asking, 2 coming */
	while (!bt_stop) {
		if (look || bt_poke) {
			look = bt_poke = 0; const char *w = bt_why(); bt_watch(in);
			if (w && c && (busy != 2 || strcmp(w, "locked"))) {   /* (one that is coming when the screen locks is let finish) */
				if (busy) bt_say(&x, "failed", busy == 1 ? "it was not answered" : "Bluetooth was turned off");
				busy = 0; bt_end(c, &ctl); c = 0; up = 0;
			}
			if (!w && !c && time(NULL) >= again) {
				if (sd >= 0) { close(sd); close(top); }
				sd = bt_stage(hd, "in", &top); long long room = sd < 0 ? 0 : bt_free(sd) - BT_ROOM;
				if (top >= 0) bt_sweep(top);
				if (sd < 0) w = "folder"; else { c = bt_spawn(sd, NULL, room > 0 ? room : 0, &ctl); if (c < 0) { c = 0; w = "start"; } }
			}
			char b[200]; snprintf(b, sizeof b, "{\"on\":%s,\"why\":\"%s\"}\n", c ? "true" : "false", w ? w : c ? "" : "start"); if (strcmp(b, was)) { snprintf(was, sizeof was, "%s", b); bt_write(sp, b); }
		}
		struct pollfd pf[2] = { { in, POLLIN, 0 }, { ctl, POLLIN, 0 } };
		poll(pf, 2, busy ? 1000 : !c && again > time(NULL) ? (int)(again - time(NULL)) * 1000 : -1);
		if (!c && again && time(NULL) >= again) look = 1;
		if (pf[0].revents) { char b[4096] __attribute__((aligned(8))); ssize_t n; usleep(busy ? 0 : 200000); while ((n = read(in, b, sizeof b)) > 0) for (char *q = b; q < b + n; q += sizeof(struct inotify_event) + ((struct inotify_event *)q)->len) { struct inotify_event *e = (struct inotify_event *)q;
			/* (an answer is looked at below; of RUN only Bluetooth's start and stop) */
			if (!e->len || !strncmp(e->name, "t-", 2) || !strncmp(e->name, "recv", 4) || !strncmp(e->name, "out-", 4)) continue;
			if (!strncmp(e->name, "bt-", 3) && strcmp(e->name, "bt-up")) continue;
			look = 1; } }
		if (busy) {
			int a = bt_said(x.id);
			if (busy == 1 && bt_locked()) a = 'n';
			if (busy == 1 && a == 'y') { snprintf(tmp, sizeof tmp, "f%d", ++nr); char m[40]; int n = snprintf(m, sizeof m, "Y\t/in/%s", tmp); busy = 2; last = time(NULL); bt_say(&x, "active", NULL); if (send(ctl, m, (size_t)n, MSG_NOSIGNAL) < 0) {} }
			else if (busy == 1 && (a || time(NULL) - asked > BT_ASK)) { if (send(ctl, "N", 1, MSG_NOSIGNAL) < 0) {} busy = 0; bt_say(&x, a == 'n' ? "refused" : a ? "cancelled" : "failed", a ? "" : "it was not answered"); }
			else if (busy == 2 && (a == 'c' || bt_free(sd) < BT_ROOM / 2 || time(NULL) - last > 90)) { const char *w = a == 'c' ? "" : time(NULL) - last > 90 ? "the device stopped sending" : "the drive is full"; busy = 0; bt_say(&x, a == 'c' ? "cancelled" : "failed", w); bt_end(c, &ctl); c = 0; up = 0; look = 1; }
		}
		while (c && ctl >= 0) {
			char b[1500]; ssize_t n = recv(ctl, b, sizeof b - 1, MSG_DONTWAIT); if (n < 0) break;
			if (!n) { if (busy) bt_say(&x, "failed", "it was cut off"); busy = 0; bt_end(c, &ctl); c = 0; int wt = up ? 5 : 30; if (++fails > 5) wt = 600; if (up) fails = fails > 5 ? fails : 1; up = 0; again = time(NULL) + wt; look = 1; break; }
			b[n] = 0; char *f[4] = { b, "", "", "" }; for (int i = 1; i < 4; i++) { char *t = strchr(f[i - 1], '\t'); if (!t) break; *t = 0; f[i] = t + 1; }
			if (*b == 'R') { up = 1; fails = 0; }
			else if (*b == 'X') rr_health("bluetooth", "receiving files by Bluetooth stopped: %.120s", f[1]);
			else if (*b == 'A' && !busy) {
				struct bt_dev d; memset(&x, 0, sizeof x); x.in = x.n = x.of = 1; x.size = atoll(f[2]); bt_name(f[3], x.name, sizeof x.name);
				/* (a device that is not paired is never asked about; nor is anything while the screen is locked) */
				if (!bt_mac_ok(f[1]) || bt_devices(&d, 1, f[1]) != 1 || bt_locked()) { if (send(ctl, "N", 1, MSG_NOSIGNAL) < 0) {} continue; }
				memcpy(x.mac, d.mac, sizeof x.mac); memcpy(x.dev, d.name, sizeof x.dev); bt_new(&x);
				if (x.size > bt_free(sd) - BT_ROOM) { if (send(ctl, "N", 1, MSG_NOSIGNAL) < 0) {} bt_say(&x, "failed", "there is no room for it"); continue; }
				busy = 1; asked = time(NULL); told = 0; bt_say(&x, "asking", NULL);
			} else if (*b == 'P' && busy == 2) { long long v = atoll(f[1]); if (v != x.sent) { time_t t = time(NULL); x.sent = v; if (t != told) bt_say(&x, NULL, NULL); told = last = t; } }
			else if (*b == 'E' && busy) { busy = 0; bt_say(&x, "failed", *f[1] ? f[1] : "it was cut off"); unlinkat(sd, tmp, 0); }
			else if (*b == 'C' && busy == 2) {
				char o[300]; const char *why; busy = 0; int rc = bt_deliver(hd, sd, tmp, x.size, x.name, o, sizeof o, &why); unlinkat(sd, tmp, 0);
				if (rc) bt_say(&x, "failed", why);
				else { struct stat st; snprintf(x.path, sizeof x.path, "%s/%s/Downloads/%s", HOMEROOT, bt_acct, o); if (!stat(x.path, &st)) x.sent = x.size = st.st_size; bt_say(&x, "done", NULL); rr_health("bluetooth", "a file from %.80s was saved in Downloads", x.dev); }
				look = 1;
			}
		}
	}
	if (busy) bt_say(&x, "failed", "the sign-in ended");
	bt_end(c, &ctl); if (top >= 0) { bt_rm(top, "in", 2); unlinkat(hd, BT_STAGE, AT_REMOVEDIR); }
	unlink(sp); bt_path(sp, sizeof sp, "recv", ""); unlink(sp); close(lf); _exit(0);
}

/* ---- a sending */
static int bt_copy(int from, int out, const char *name, long long size)
{
	static char b[1 << 17]; int d = -1, w = -1, ok = 0; long long k = 0; ssize_t n;
	if (!mkdirat(out, "f", 0755)) d = openat(out, "f", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (d >= 0) w = openat(d, name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (w >= 0) { lseek(from, 0, SEEK_SET); ok = 1; while (ok && !bt_stop && (n = read(from, b, sizeof b)) != 0) { if (n < 0 || write(w, b, (size_t)n) != n || (k += n) > size) ok = 0; } if (k != size || bt_stop || fchown(w, BT_UID, BT_UID) || fchmod(w, 0400)) ok = 0; }
	if (w >= 0) close(w);
	if (d >= 0) close(d);
	return ok ? 0 : -1;
}
static void bt_send_keep(int hd, struct bt_x *x, int *fd, char (*nm)[256], int n, const char *rec)
{
	int lf = bt_keeper(rec), top = -1, sd = lf < 0 ? -1 : bt_stage(hd, rec, &top), ctl = -1, i = 0, up = 0, going = 0; const char *why = NULL; pid_t c = 0; time_t last = time(NULL), told = 0;
	int in = inotify_init1(IN_CLOEXEC | IN_NONBLOCK); char p[PATH_MAX]; snprintf(p, sizeof p, "%s/btfiles", RUNDIR); inotify_add_watch(in, p, IN_MOVED_TO | IN_ONLYDIR);
	if (sd < 0) why = "no folder to send it from"; else if ((c = bt_spawn(sd, x->mac, 1 << 20, &ctl)) <= 0) { c = 0; why = "it could not be started"; }
	while (!why && !bt_stop && i < n) {
		struct stat st;
		if (up && !going) {
			if (fstat(fd[i], &st)) { why = "a file could not be read"; break; }
			memcpy(x->name, nm[i], sizeof x->name); x->n = i + 1; x->size = st.st_size; x->sent = 0; told = 0;
			if (st.st_size > bt_free(sd) - BT_ROOM) { why = "there is no room to get it ready"; break; }
			if (bt_copy(fd[i], sd, nm[i], st.st_size)) { why = bt_stop ? NULL : "a file could not be read"; break; }
			char m[400]; int k = snprintf(m, sizeof m, "F\t/out/f/%s", nm[i]); if (send(ctl, m, (size_t)k, MSG_NOSIGNAL) < 0) {} going = 1; last = time(NULL); bt_say(x, "waiting", NULL);
		}
		struct pollfd pf[2] = { { in, POLLIN, 0 }, { ctl, POLLIN, 0 } }; poll(pf, 2, 1000);
		if (pf[0].revents) { char b[4096]; while (read(in, b, sizeof b) > 0) {} }
		if (bt_said(x->id) == 'c') { why = ""; break; }
		if (time(NULL) - last > (up ? 120 : 90)) { why = up ? (x->sent > 0 ? "the device stopped taking it" : "it was not accepted on the device") : "it could not be reached: turn its Bluetooth on and bring it nearer"; break; }
		char b[1500]; ssize_t k;
		while (!why && (k = recv(ctl, b, sizeof b - 1, MSG_DONTWAIT)) >= 0) {
			static char w[160]; if (!k) { why = "the program that sends it stopped"; break; }
			b[k] = 0; char *a = strchr(b, '\t'); a = a ? a + 1 : "";
			if (*b == 'R') { up = 1; last = time(NULL); }
			else if (*b == 'P' && going) { long long v = atoll(a); if (v != x->sent) { time_t t = time(NULL); x->sent = v; if (t != told || strcmp(x->state, "active")) bt_say(x, "active", NULL); told = last = t; } }
			else if (*b == 'E' || *b == 'X') { snprintf(w, sizeof w, "%.150s", a); why = w; }
			else if (*b == 'C' && going) { going = 0; close(fd[i]); bt_rm(sd, "f", 0); x->sent = x->size; last = time(NULL); i++; bt_say(x, "active", NULL); break; }
		}
	}
	bt_end(c, &ctl); if (top >= 0) { bt_rm(top, rec, 2); unlinkat(hd, BT_STAGE, AT_REMOVEDIR); }   /* (first: what is told after is all over) */
	if (bt_stop) bt_say(x, "failed", "the sign-in ended"); else if (why) bt_say(x, *why ? "failed" : "cancelled", why);
	else { bt_say(x, "done", NULL); rr_health("bluetooth", n == 1 ? "a file was sent to %.80s" : "%2$d files were sent to %1$.80s", x->dev, n); }
	bt_path(p, sizeof p, rec, ""); unlink(p); _exit(0);
}

/* ---- the keepers, seen from outside */
static int bt_live(const char *rec, char *sess, size_t n, pid_t *pid)
{
	char p[PATH_MAX], b[400], v[20]; bt_path(p, sizeof p, rec, ""); *sess = 0; *pid = 0;
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f < 0) return -1;
	ssize_t k = read(f, b, sizeof b - 1); b[k > 0 ? k : 0] = 0; int live = flock(f, LOCK_EX | LOCK_NB) && errno == EWOULDBLOCK; close(f);
	phone_field(b, "sess", sess, n); if (phone_field(b, "pid", v, sizeof v)) *pid = atoi(v);
	return live;
}
static void bt_close(const char *rec)
{
	char s[100], p[PATH_MAX]; pid_t k; int live = bt_live(rec, s, sizeof s, &k);
	if (live == 1 && k > 1) { kill(k, SIGTERM); for (int i = 0; i < 80 && (live = bt_live(rec, s, sizeof s, &k)) == 1; i++) usleep(50000); if (live == 1) { kill(k, SIGKILL); usleep(100000); } }
	bt_path(p, sizeof p, rec, ""); unlink(p); if (!strcmp(rec, "recv")) { bt_path(p, sizeof p, rec, ".state"); unlink(p); }
}
/* every keeper and record that is not this sign-in's ended (all: every one) */
static void bt_close_old(int all)
{
	char d[PATH_MAX], m[100], id[80], v[64][24], s[100]; int n = 0; phone_mark(m, sizeof m, id, sizeof id); snprintf(d, sizeof d, "%s/btfiles", RUNDIR); DIR *h = opendir(d); struct dirent *e;
	while (h && n < 64 && (e = readdir(h))) if (*e->d_name != '.' && strlen(e->d_name) < sizeof v[0]) snprintf(v[n++], sizeof v[0], "%s", e->d_name);
	if (h) closedir(h);
	for (int i = 0; i < n; i++) { pid_t k; if (!strcmp(v[i], "recv") || (!strncmp(v[i], "out-", 4) && !strstr(v[i], ".new"))) { int live = bt_live(v[i], s, sizeof s, &k); if (all || live != 1 || !*m || strcmp(s, m)) bt_close(v[i]); } }
	for (int i = 0; i < n; i++) if (!strncmp(v[i], "t-", 2)) { char p[PATH_MAX], b[12000]; bt_path(p, sizeof p, v[i], ""); int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); ssize_t k = f < 0 ? 0 : read(f, b, sizeof b - 1); if (f >= 0) close(f);
		b[k > 0 ? k : 0] = 0; char *q = NULL; for (char *z = b; (z = strstr(z, "\"sess\":\"")); z++) q = z;
		if (all || !*m || !q || strncmp(q + 8, m, strlen(m)) || q[8 + strlen(m)] != '"') unlink(p); }
}
static int bt_lock(void) { char p[PATH_MAX]; bt_path(p, sizeof p, ".lock", ""); int f = open(p, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (f >= 0 && flock(f, LOCK_EX)) { close(f); f = -1; } return f; }
/* as things are now */
static int bt_sync(void)
{
	if (bt_dir()) return 1;
	int lk = bt_lock(); if (lk < 0) return 1;
	bt_close_old(0); int hd = bt_home(); if (hd < 0 || !strcmp(bt_acct, "guest")) return 0;
	char s[100]; pid_t k; struct bt_dev v[64]; int live = bt_live("recv", s, sizeof s, &k);
	if (bt_refuses(bt_acct)) { if (live >= 0) bt_close("recv"); return 0; }
	if (live == 1) { if (k > 1) kill(k, SIGUSR1); return 0; }
	if (!bt_adapter() && !bt_devices(v, 64, NULL)) return 0;   /* (a computer without Bluetooth: nothing runs) */
	pid_t c = fork(); if (c < 0) return 1;
	if (!c) bt_recv_keep(hd, lk);
	for (int i = 0; i < 40 && bt_live("recv", s, sizeof s, &k) != 1; i++) usleep(25000);
	return 0;
}
static int bt_send(const char *mac)
{
	if (!bt_mac_ok(mac)) return refuse("a Bluetooth device that is not one", mac);
	if (bt_dir()) return 1;
	if (bt_locked()) { fprintf(stderr, "the screen is locked\n"); return 4; }
	int lk = bt_lock(); if (lk < 0) return 1;
	bt_close_old(0); int hd = bt_home(); if (hd < 0) return refuse("a file to send with nobody signed in", mac);
	struct bt_dev d; if (bt_devices(&d, 1, mac) != 1 || !d.takes) { gone("a device that is not paired, or takes no files"); return 3; }
	if (!access(BT_OFF, F_OK) || !bt_adapter()) { fprintf(stderr, "Bluetooth is off\n"); return 6; }
	{ int n = 0; char q[PATH_MAX]; snprintf(q, sizeof q, "%s/btfiles", RUNDIR); DIR *h = opendir(q); struct dirent *e; while (h && (e = readdir(h))) n += !strncmp(e->d_name, "out-", 4) && strlen(e->d_name) == 12; if (h) closedir(h);
	  if (n >= BT_SENDS) { fprintf(stderr, "too many are being sent\n"); return 5; } }
	/* the files: each a name and one open file, which rudolfd's child opened as the account's own user */
	static int fd[BT_FILES]; static char nm[BT_FILES][256]; int n = 0; struct timeval tv = { 20, 0 }; setsockopt(0, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
	for (;;) { char b[1100]; int f = -1, nf = 0; ssize_t k = rr_recv(0, b, sizeof b - 1, &f, &nf, 1); if (k <= 0) return refuse("files that did not come whole", mac);
		b[k] = 0; if (!nf) { if (!strcmp(b, "E")) break; return refuse("a file that is not one", mac); }
		struct stat st; int fl = fcntl(f, F_GETFL); if (n >= BT_FILES || fstat(f, &st) || !S_ISREG(st.st_mode) || fl < 0 || (fl & O_ACCMODE) == O_WRONLY || (fl & O_PATH)) return refuse("a file that is not one", mac);
		bt_name(b, nm[n], sizeof nm[n]); fd[n++] = f; }
	if (!n) return refuse("no file to send", mac);
	struct bt_x x; memset(&x, 0, sizeof x); memcpy(x.mac, d.mac, sizeof x.mac); memcpy(x.dev, d.name, sizeof x.dev); memcpy(x.name, nm[0], sizeof x.name); x.n = 1; x.of = n; { struct stat st; x.size = fstat(fd[0], &st) ? 0 : st.st_size; }
	bt_new(&x); bt_say(&x, "connecting", NULL); char rec[16]; snprintf(rec, sizeof rec, "out-%s", x.id);
	pid_t c = fork(); if (c < 0) return 1;
	if (!c) { close(lk); bt_send_keep(hd, &x, fd, nm, n, rec); }
	char s[100]; pid_t k; for (int i = 0; i < 40 && bt_live(rec, s, sizeof s, &k) != 1; i++) usleep(25000);   /* (counted, and ended at a sign-out, from now on) */
	printf("%s\n", x.id); return 0;
}
/* an answer, or a stop, for the keeper that has the transfer */
static int bt_tell(const char *id, char what)
{
	char m[100], a[80], f[16], p[PATH_MAX], t[PATH_MAX + 8], b[12000]; phone_mark(m, sizeof m, a, sizeof a); if (!*m) return refuse("an answer with nobody signed in", id);
	if (what == 'y' && bt_locked()) { fprintf(stderr, "the screen is locked\n"); return 4; }
	snprintf(f, sizeof f, "t-%s", id); bt_path(p, sizeof p, f, ""); int d = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); ssize_t n = d < 0 ? -1 : read(d, b, sizeof b - 1); if (d >= 0) close(d);
	if (n <= 0) return 3;
	b[n] = 0; char *q = NULL; for (char *z = b; (z = strstr(z, "\"sess\":\"")); z++) q = z;
	if (!q || strncmp(q + 8, m, strlen(m)) || q[8 + strlen(m)] != '"') return 3;
	char *s = NULL; for (char *z = b; (z = strstr(z, "\"state\":\"")); z++) s = z;   /* (the last: a name cannot hold one, its quotes are escaped) */
	if (!s) return 3;
	s += 9; int asking = !strncmp(s, "asking\"", 7), going = asking || !strncmp(s, "active\"", 7) || !strncmp(s, "waiting\"", 8) || !strncmp(s, "connecting\"", 11); if (what == 'c' ? !going : !asking) return 3;
	bt_path(p, sizeof p, f, ".say"); snprintf(t, sizeof t, "%s/btfiles/.say-%s", RUNDIR, id);
	d = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0600); if (d < 0) return 1;
	n = write(d, &what, 1); close(d); if (n != 1 || rename(t, p)) { unlink(t); return 1; }
	return 0;
}
static int bt_action(const char *op, char **a, int n)
{
	if (!strcmp(op, "bt-files")) {
		if (!n) return bt_sync();
		if (n != 1 || (strcmp(a[0], "on") && strcmp(a[0], "off"))) return refuse("a setting that is not on or off", a[0]);
		int hd = bt_home(); if (hd < 0 || !strcmp(bt_acct, "guest")) return refuse("a setting with no account signed in", op);
		close(hd); return bt_set(bt_acct, !strcmp(a[0], "on")) ? 1 : bt_sync();
	}
	if (!strcmp(op, "bt-devices")) return n ? refuse("arguments for the Bluetooth devices", a[0]) : bt_print_devices();
	if (!strcmp(op, "bt-send")) return n != 1 ? refuse("arguments for a file to send", op) : bt_send(a[0]);
	if (!strcmp(op, "bt-answer")) return n != 2 || !bt_id_ok(a[0]) || (strcmp(a[1], "yes") && strcmp(a[1], "no")) ? refuse("an answer that is not yes or no", n ? a[0] : "") : bt_tell(a[0], *a[1]);
	if (!strcmp(op, "bt-cancel")) return n != 1 || !bt_id_ok(a[0]) ? refuse("a transfer that is not one", n ? a[0] : "") : bt_tell(a[0], 'c');
	return refuse("an unknown Bluetooth action", op);
}
