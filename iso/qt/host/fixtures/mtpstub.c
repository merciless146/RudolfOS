/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): a stand-in for libmtp.so.9, for phone164_t.sh: a "phone" whose storages are the folders
   of $PHONEFS_STUB/s, with the same calls rudolf-phonefs makes (the real libmtp against a real MTP device: phone164_q.py, QEMU's usb-mtp).
   Files in $PHONEFS_STUB change how it behaves:
     allow      there: "Allow access" was answered on the phone; not there: no storages
     nopart     reading in pieces refused; norename: renaming refused; nomove: moving refused
     nosend     every file sent is refused; halfsend: cut off after 64 KB (the cable pulled out)
     evil       every storage's top also lists names a hostile device would give, and a file that sends more than it said
     noopen     the device does not answer; slow: a whole file takes 3 s to send; die: the program is ended in the next list
   and log has a line for each change asked of it. GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <libmtp.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
static char *P[100000]; static int n = 1; static int errs; static LIBMTP_mtpdevice_t D; static LIBMTP_error_t E;
static const char *top(void) { const char *t = getenv("PHONEFS_STUB"); return t ? t : "/nowhere"; }
static int flag(const char *f) { char p[PATH_MAX]; snprintf(p, sizeof p, "%s/%s", top(), f); return !access(p, F_OK); }
static void lg(const char *a, const char *b) { char p[PATH_MAX], l[2 * PATH_MAX]; snprintf(p, sizeof p, "%s/log", top()); int f = open(p, O_WRONLY | O_CREAT | O_APPEND, 0644); int k = snprintf(l, sizeof l, "%s %s\n", a, b); if (f >= 0) { if (write(f, l, (size_t)k) < 0) {} close(f); } }
static uint32_t idof(const char *path) { for (int i = 1; i < n; i++) if (P[i] && !strcmp(P[i], path)) return (uint32_t)i; P[n] = strdup(path); return (uint32_t)n++; }
static char ST[8][300]; static int ns;
static const char *storage(uint32_t s) { return s >= 0x10001 && s < 0x10001u + (unsigned)ns ? ST[s - 0x10001] : NULL; }
static const char *pathof(uint32_t id, uint32_t s) { if (id == 0xffffffffu || !id) return storage(s); return id < (uint32_t)n ? P[id] : NULL; }
void LIBMTP_Init(void) {}
int LIBMTP_Get_Supported_Devices_List(LIBMTP_device_entry_t **const e, int *const k) { *e = NULL; *k = 0; return 0; }
LIBMTP_mtpdevice_t *LIBMTP_Open_Raw_Device_Uncached(LIBMTP_raw_device_t *r) { (void)r; if (flag("noopen")) return NULL; lg("open", ""); return &D; }
void LIBMTP_Release_Device(LIBMTP_mtpdevice_t *d) { (void)d; lg("release", ""); }
void LIBMTP_Clear_Errorstack(LIBMTP_mtpdevice_t *d) { (void)d; errs = 0; }
LIBMTP_error_t *LIBMTP_Get_Errorstack(LIBMTP_mtpdevice_t *d) { (void)d; return errs ? &E : NULL; }
int LIBMTP_Get_Storage(LIBMTP_mtpdevice_t *d, int const s)
{
	(void)s; static LIBMTP_devicestorage_t v[8]; d->storage = NULL; if (!flag("allow")) return -1;
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/s", top()); struct dirent **l; int k = scandir(p, &l, NULL, alphasort); ns = 0;
	for (int i = 0; i < k; i++) { if (l[i]->d_name[0] != '.' && ns < 8) { snprintf(ST[ns], sizeof ST[ns], "%s/%s", p, l[i]->d_name); memset(&v[ns], 0, sizeof v[ns]); v[ns].id = 0x10001u + (unsigned)ns;
		v[ns].AccessCapability = flag("readonly") ? 1 : 0; v[ns].MaxCapacity = 64ull << 30; v[ns].FreeSpaceInBytes = flag("full") ? 1000 : 32ull << 30; v[ns].StorageDescription = strdup(l[i]->d_name); if (ns) v[ns - 1].next = &v[ns]; ns++; } free(l[i]); }
	if (k >= 0) free(l);
	if (ns) d->storage = v;
	return ns ? 0 : -1;
}
static LIBMTP_file_t *mk(const char *name, uint32_t id, int dir, uint64_t size, time_t t, LIBMTP_file_t *next) { LIBMTP_file_t *f = calloc(1, sizeof *f); f->filename = strdup(name); f->item_id = id; f->filetype = dir ? LIBMTP_FILETYPE_FOLDER : LIBMTP_FILETYPE_UNKNOWN; f->filesize = size; f->modificationdate = t; f->next = next; return f; }
LIBMTP_file_t *LIBMTP_Get_Files_And_Folders(LIBMTP_mtpdevice_t *d, uint32_t const s, uint32_t const parent)
{
	(void)d; const char *p = pathof(parent, s); if (flag("die")) _exit(9);
	if (!p) { errs = 1; return NULL; }
	LIBMTP_file_t *r = NULL; DIR *h = opendir(p); struct dirent *e; if (!h) { errs = 1; return NULL; }
	while ((e = readdir(h))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; char q[PATH_MAX]; struct stat st; snprintf(q, sizeof q, "%s/%s", p, e->d_name); if (lstat(q, &st)) continue; r = mk(e->d_name, idof(q), S_ISDIR(st.st_mode), (uint64_t)st.st_size, st.st_mtime, r); }
	closedir(h);
	if (parent == 0xffffffffu && flag("evil")) {
		static const char *const V[] = { "../../../etc/cron.d/x", "..", ".", "", "a/b", "tab\tname\n", "bad\xff\xfeutf", "twice.txt", "twice.txt", "twice.txt", NULL };
		for (int i = 0; V[i]; i++) r = mk(V[i], idof(V[i]) + 0, 0, 5, 0, r);
		char big[2000]; memset(big, 'n', sizeof big - 1); big[sizeof big - 1] = 0; r = mk(big, idof(big), 0, 5, 0, r); r = mk("more than said.bin", idof("/more"), 0, 1000, 0, r);
	}
	return r;
}
void LIBMTP_destroy_file_t(LIBMTP_file_t *f) { free(f->filename); free(f); }
LIBMTP_file_t *LIBMTP_Get_Filemetadata(LIBMTP_mtpdevice_t *d, uint32_t const id) { (void)d; struct stat st; if (id >= (uint32_t)n || !P[id] || lstat(P[id], &st)) { errs = 1; return NULL; } return mk(strrchr(P[id], '/') + 1, id, S_ISDIR(st.st_mode), (uint64_t)st.st_size, st.st_mtime, NULL); }
LIBMTP_file_t *LIBMTP_new_file_t(void) { return calloc(1, sizeof(LIBMTP_file_t)); }
int LIBMTP_Check_Capability(LIBMTP_mtpdevice_t *d, LIBMTP_devicecap_t c) { (void)d; return c == LIBMTP_DEVICECAP_GetPartialObject ? !flag("nopart") : c == LIBMTP_DEVICECAP_MoveObject ? !flag("nomove") : 0; }
int LIBMTP_GetPartialObject(LIBMTP_mtpdevice_t *d, uint32_t const id, uint64_t off, uint32_t max, unsigned char **data, unsigned int *size)
{
	(void)d; int f = open(id < (uint32_t)n && P[id] ? P[id] : "", O_RDONLY); if (f < 0) { errs = 1; return -1; }
	*data = malloc(max + 1); ssize_t k = pread(f, *data, max > 300000 ? max - 1 : max, (off_t)off); close(f); *size = k > 0 ? (unsigned)k : 0; return k < 0 ? -1 : 0;   /* (one byte short now and then, as some phones) */
}
int LIBMTP_Get_File_To_Handler(LIBMTP_mtpdevice_t *d, uint32_t const id, MTPDataPutFunc put, void *priv, LIBMTP_progressfunc_t const cb, void const *const data)
{
	(void)d; static unsigned char b[65536]; uint32_t k; uint64_t t = 0; const char *p = id < (uint32_t)n ? P[id] : NULL;
	if (p && !strcmp(p, "/more")) { for (int i = 0; i < 4096; i++) if (put(NULL, priv, sizeof b, b, &k)) { lg("cut", "more than said"); errs = 1; return -1; } return 0; }
	int f = open(p ? p : "", O_RDONLY); ssize_t r; if (f < 0) { errs = 1; return -1; } lg("whole", p);
	while ((r = read(f, b, sizeof b)) > 0) { if (put(NULL, priv, (uint32_t)r, b, &k) || cb(t += (uint64_t)r, 0, data)) { close(f); errs = 1; return -1; } }
	close(f); return 0;
}
int LIBMTP_Send_File_From_Handler(LIBMTP_mtpdevice_t *d, MTPDataGetFunc get, void *priv, LIBMTP_file_t *const f, LIBMTP_progressfunc_t const cb, void const *const data)
{
	(void)d; const char *p = pathof(f->parent_id, f->storage_id); char q[PATH_MAX]; static unsigned char b[65536]; uint32_t k; uint64_t t = 0; struct stat st;
	if (!p || flag("nosend")) { errs = 1; return -1; }
	snprintf(q, sizeof q, "%s/%s", p, f->filename); if (!lstat(q, &st)) { lg("exists", q); errs = 1; return -1; }   /* (as Android: never two of a name) */
	int o = open(q, O_WRONLY | O_CREAT | O_EXCL, 0644); if (o < 0) { errs = 1; return -1; } f->item_id = idof(q); lg("send", q);
	if (flag("slow")) for (int i = 0; i < 30; i++) { usleep(100000); if (cb(0, 0, data)) { lg("cancelled", q); close(o); errs = 1; return -1; } }
	while (t < f->filesize) { if (get(NULL, priv, sizeof b, b, &k) || !k || write(o, b, k) != (ssize_t)k) break; t += k; if (cb(t, f->filesize, data) || (t >= 65536 && flag("halfsend"))) break; }
	close(o); if (t < f->filesize) { errs = 1; return -1; } return 0;
}
uint32_t LIBMTP_Create_Folder(LIBMTP_mtpdevice_t *d, char *name, uint32_t parent, uint32_t s) { (void)d; const char *p = pathof(parent, s); char q[PATH_MAX]; if (!p) return 0; snprintf(q, sizeof q, "%s/%s", p, name); if (mkdir(q, 0755)) return 0; lg("mkdir", q); return idof(q); }
static int rmtree(const char *p) { struct stat st; if (lstat(p, &st)) return -1; if (!S_ISDIR(st.st_mode)) return unlink(p); DIR *h = opendir(p); struct dirent *e; while (h && (e = readdir(h))) { char q[PATH_MAX]; if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; snprintf(q, sizeof q, "%s/%s", p, e->d_name); rmtree(q); } if (h) closedir(h); return rmdir(p); }
int LIBMTP_Delete_Object(LIBMTP_mtpdevice_t *d, uint32_t id) { (void)d; if (id >= (uint32_t)n || !P[id]) return -1; lg("delete", P[id]); int r = rmtree(P[id]); if (!r) { free(P[id]); P[id] = NULL; } return r; }   /* (a folder with all in it, as MTP has it) */
static int mv(uint32_t id, const char *q) { struct stat st; size_t l = strlen(P[id]); char o[PATH_MAX]; snprintf(o, sizeof o, "%s", P[id]); if (!lstat(q, &st) || rename(o, q)) return -1; lg("rename", q);
	for (int i = 1; i < n; i++) if (P[i] && !strncmp(P[i], o, l) && (P[i][l] == '/' || !P[i][l])) { char x[2 * PATH_MAX]; snprintf(x, sizeof x, "%s%s", q, P[i] + l); free(P[i]); P[i] = strdup(x); } return 0; }
int LIBMTP_Set_Object_Filename(LIBMTP_mtpdevice_t *d, uint32_t id, char *name) { (void)d; char q[PATH_MAX]; if (id >= (uint32_t)n || !P[id] || flag("norename")) { errs = 1; return -1; } snprintf(q, sizeof q, "%s", P[id]); snprintf(strrchr(q, '/') + 1, 300, "%s", name); return mv(id, q); }
int LIBMTP_Move_Object(LIBMTP_mtpdevice_t *d, uint32_t id, uint32_t s, uint32_t parent) { (void)d; const char *p = pathof(parent, s); char q[PATH_MAX]; if (!p || id >= (uint32_t)n || !P[id]) return -1; snprintf(q, sizeof q, "%s/%s", p, strrchr(P[id], '/') + 1); return mv(id, q); }
