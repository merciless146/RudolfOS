/*
 * rudolf-phonefs - a phone's or camera's files as a folder, confined (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 20, item 6).
 *
 * The one program that talks MTP or PTP. A phone is somebody else's computer: what it answers (names, sizes, dates, whole
 * object lists) is parsed only here, by libmtp and libgphoto2, never in rudolfd, the page or the account's programs:
 *   - it is started by the drives helper's phone-open (rudolf-drives-phone.inc) as a user of its own (phonefs, 955, no
 *     groups, no capabilities, no_new_privs), never as root and never as an account: taken over by a hostile device, it
 *     reaches that device and nothing of the account's;
 *   - descriptor 3 is the mount (/dev/fuse, mounted by the helper at /media/phone-NAME for the signed-in account alone: the
 *     kernel lets no other user in, root included, as allow_other is never given);
 *   - descriptor 4 is the helper, which stays (a socket pair): asked "S" it answers with an empty file of the account's
 *     encrypted home that has no name (O_TMPFILE), where a file on its way to or from the phone waits; told "J{...}" it
 *     keeps the state for rudolfd. This program can make no file itself;
 *   - before the device is touched it confines itself, for good (confine() below): Landlock with /sys read only, the list of
 *     USB devices, and this one device's node; no TCP; seccomp with a list of system calls (no exec, no new process, threads
 *     only, no socket but the kernel's device messages, ioctl only a USB device's, no memory made executable). Not behind
 *     rudolfd's confinement switch, as the disc reader is not: it reads strangers' data, so it is always on.
 *
 *   rudolf-phonefs mtp|ptp BUS DEV
 *   rudolf-phonefs confine-test BUS DEV    confined as above, then says who it runs as and what it was refused (the tests)
 *
 * What is in the folder: the phone's storages ("Internal shared storage", "SD card"), its folders and files in them. Names are
 * the device's, made harmless ("/" and control characters replaced, "." and ".." renamed, two of a name told apart); there are
 * never links, devices or programs to run (the mount refuses them too). Until the phone's owner answers "Allow access to phone
 * data?" on the phone the folder is empty, and the state is "allow".
 *   reading   in pieces where the device can (GetPartialObject), else the whole file first, into a file without a name
 *   writing   MTP takes a file whole, its size first: it waits in such a file until it is closed, then is sent; the close says
 *             whether it arrived. A name ending in .rudolf-tmp (File Explorer's, until a file is whole) is sent when it gets its
 *             own name. A file written over: the new one sent beside it, then the old one deleted, then renamed, so a cable
 *             pulled out in the middle never leaves neither
 *   not kept  a file's own date (MTP gives what is sent the time it was sent), an owner, a mode
 * One transfer at a time (a PTP session is one conversation); what is known of the folders answers meanwhile.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#define FUSE_USE_VERSION 314
#include <fuse_lowlevel.h>
#include <libmtp.h>
#include <gphoto2/gphoto2.h>
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <glob.h>
#include <iconv.h>
#include <inttypes.h>
#include <locale.h>
#include <pthread.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/resource.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/uio.h>
#include <time.h>
#include <unistd.h>
#include <linux/netlink.h>
#include "rudolf-root.h"      /* (rr_send, rr_recv: descriptors over the helper's socket) */
#include "rudolf-confine.h"

#define FUSE_FD 3
#define CTL_FD 4
#define MAXNODES 400000
#define WIN (2u << 20)         /* (a piece read from the device) */
#define NWIN 4
#define FRESH 5                /* seconds a folder's list is good for when it is opened again */
#define FRESH_MISS 20          /* ... and when a name is not found in it */
#define SPARE (64u << 20)      /* what a file on its way leaves free on the computer's disk */

static volatile sig_atomic_t quitting;
static struct fuse_session *SE;
static char usb_node[40];

static void die(const char *fmt, ...) __attribute__((format(printf, 1, 2), noreturn));
static void die(const char *fmt, ...)
{
	va_list a; va_start(a, fmt); fputs("phonefs: ", stderr); vfprintf(stderr, fmt, a); fputc('\n', stderr); va_end(a); exit(1);
}

/* ---------------------------------------------------------------- the files: numbers that stay the same while it is open */
typedef struct {
	uint32_t id, storage;      /* the device's number for it (0: not sent yet), its storage */
	int parent, dir, dead;
	char *name, *raw;          /* as shown; as the camera names it, when that differs (PTP goes by names) */
	uint64_t size; time_t mtime;
	time_t loaded;             /* (a folder) when its list was read; 0: never */
	int *kid, nkid, ckid;
	int next;                  /* (the table by name) */
	int spool, dirty, opens, refused;   /* the nameless file that holds it; written since it was sent; how many have it open; the device did not take it */
} node;
static node *N[MAXNODES]; static int nN;   /* (never moved or freed, so a number once given can be looked at without T) */
#define NH 65536
static int H[NH];
static pthread_mutex_t T = PTHREAD_MUTEX_INITIALIZER;   /* the table above: never held while the device is asked */
static pthread_mutex_t U = PTHREAD_MUTEX_INITIALIZER;   /* the device: one conversation; taken before T, never after */
static pthread_mutex_t C = PTHREAD_MUTEX_INITIALIZER;   /* the helper's socket */
static int ready, can_write;
static uint64_t tot_total, tot_free;

static unsigned hash(int parent, const char *s) { unsigned h = 2166136261u ^ (unsigned)parent * 16777619u; for (; *s; s++) h = (h ^ (unsigned char)*s) * 16777619u; return h % NH; }
static int find(int parent, const char *name)
{
	for (int i = H[hash(parent, name)]; i >= 0; i = N[i]->next) if (N[i]->parent == parent && !strcmp(N[i]->name, name)) return i;
	return -1;
}
static void unlink_hash(int i) { int *p = &H[hash(N[i]->parent, N[i]->name)]; while (*p >= 0 && *p != i) p = &N[*p]->next; if (*p == i) *p = N[i]->next; }
static void link_hash(int i) { unsigned h = hash(N[i]->parent, N[i]->name); N[i]->next = H[h]; H[h] = i; }
static int kid_add(int d, int i)
{
	node *p = N[d];
	if (p->nkid == p->ckid) { int c = p->ckid ? p->ckid * 2 : 16; int *k = realloc(p->kid, (size_t)c * sizeof *k); if (!k) return -1; p->kid = k; p->ckid = c; }
	p->kid[p->nkid++] = i; return 0;
}
static void kid_del(int d, int i) { node *p = N[d]; for (int k = 0; k < p->nkid; k++) if (p->kid[k] == i) { p->kid[k] = p->kid[--p->nkid]; return; } }
static int node_new(int parent, const char *name)
{
	if (nN >= MAXNODES) return -1;
	node *n = calloc(1, sizeof *n); if (!n || !(n->name = strdup(name))) { free(n); return -1; }
	n->parent = parent; n->spool = -1; N[nN] = n;
	if (parent >= 0) { if (kid_add(parent, nN)) { free(n->name); free(n); return -1; } link_hash(nN); }
	return nN++;
}
/* (gone from the folder; its number is never used again, so a program that still has it open finds it gone) */
static void node_kill(int i)
{
	node *n = N[i]; if (n->dead) return;
	for (int k = n->nkid; k-- > 0; ) node_kill(n->kid[k]);
	unlink_hash(i); kid_del(n->parent, i); n->dead = 1; n->dirty = 0;
	if (n->spool >= 0 && !n->opens) { close(n->spool); n->spool = -1; }
}
/* a name as the folder may show it: never "/", a control character, "." or "..", nothing that is not UTF-8; at most 250 bytes */
static void name_ok(const char *s, char *o, size_t on)
{
	size_t k = 0; if (on > 251) on = 251;
	for (const unsigned char *c = (const unsigned char *)(s ? s : ""); *c; ) {
		int l = *c < 0x80 ? 1 : (*c & 0xe0) == 0xc0 && *c >= 0xc2 ? 2 : (*c & 0xf0) == 0xe0 ? 3 : (*c & 0xf8) == 0xf0 && *c <= 0xf4 ? 4 : 0, ok = l > 0;
		for (int i = 1; i < l; i++) if ((c[i] & 0xc0) != 0x80) { ok = 0; break; }
		if (k + (size_t)(ok ? l : 1) + 1 > on) break;
		if (!ok) { o[k++] = '_'; c++; continue; }
		if (l == 1 && (*c < 0x20 || *c == 0x7f || *c == '/')) { o[k++] = '_'; c++; continue; }
		memcpy(o + k, c, (size_t)l); k += (size_t)l; c += l;
	}
	o[k] = 0;
	if (!k || !strcmp(o, ".") || !strcmp(o, "..")) snprintf(o, on, "_%u", (unsigned)k);
}

/* ---------------------------------------------------------------- the helper */
static void jstr(char *o, size_t n, const char *s)
{
	size_t k = 0; if (n < 3) { if (n) o[0] = 0; return; } o[k++] = '"';
	for (const unsigned char *c = (const unsigned char *)s; *c && k + 8 < n; c++) { if (*c == '"' || *c == '\\') { o[k++] = '\\'; o[k++] = (char)*c; } else if (*c >= 0x20 && *c != 0x7f) o[k++] = (char)*c; }
	o[k++] = '"'; o[k] = 0;
}
static void say(const char *state, const char *why)
{
	static char last[3600]; char b[3600], q[700]; size_t k = 1; b[0] = 'J';
	k += (size_t)snprintf(b + k, sizeof b - k, "{\"state\":\"%s\",\"write\":%s", state, can_write ? "true" : "false");
	if (why && *why) { jstr(q, sizeof q, why); k += (size_t)snprintf(b + k, sizeof b - k, ",\"why\":%s", q); }
	if (nN) {
		pthread_mutex_lock(&T); k += (size_t)snprintf(b + k, sizeof b - k, ",\"total\":%" PRIu64 ",\"free\":%" PRIu64 ",\"storages\":[", tot_total, tot_free);
		for (int i = 0, f = 1; i < N[0]->nkid && k + 800 < sizeof b; i++) { jstr(q, sizeof q, N[N[0]->kid[i]]->name); k += (size_t)snprintf(b + k, sizeof b - k, "%s%s", f ? "" : ",", q); f = 0; }
		pthread_mutex_unlock(&T); k += (size_t)snprintf(b + k, sizeof b - k, "]");
	}
	k += (size_t)snprintf(b + k, sizeof b - k, "}");
	pthread_mutex_lock(&C);
	if (strcmp(b, last)) { memcpy(last, b, k + 1); if (rr_send(CTL_FD, b, k, NULL, 0)) {} }
	pthread_mutex_unlock(&C);
}
/* an empty file without a name, in the account's home; -1 with errno */
static int spool_new(void)
{
	char b[8]; int fd = -1, n = 0; pthread_mutex_lock(&C);
	if (!rr_send(CTL_FD, "S", 1, NULL, 0)) { if (rr_recv(CTL_FD, b, sizeof b, &fd, &n, 1) < 1 || n != 1) fd = -1; }
	pthread_mutex_unlock(&C);
	if (fd < 0) errno = ENOSPC;
	return fd;
}
static int room_for(int fd, uint64_t size)
{
	struct statvfs v; if (fstatvfs(fd, &v)) return 1;
	return (uint64_t)v.f_bavail * v.f_frsize > size + SPARE;
}

/* ---------------------------------------------------------------- the two kinds of device */
typedef struct { char *name, *raw; uint32_t id, storage; int dir; uint64_t size; time_t mtime; } item;
typedef struct { item *v; int n, c; } items;
static int item_add(items *L, const char *name, const char *raw, uint32_t id, uint32_t st, int dir, uint64_t size, time_t mt)
{
	if (L->n >= MAXNODES) return -1;
	if (L->n == L->c) { int c = L->c ? L->c * 2 : 64; item *v = realloc(L->v, (size_t)c * sizeof *v); if (!v) return -1; L->v = v; L->c = c; }
	item *x = &L->v[L->n]; memset(x, 0, sizeof *x); if (!(x->name = strdup(name)) || (raw && !(x->raw = strdup(raw)))) { free(x->name); return -1; }
	x->id = id; x->storage = st; x->dir = dir; x->size = size; x->mtime = mt; L->n++; return 0;
}
static void items_free(items *L) { for (int i = 0; i < L->n; i++) { free(L->v[i].name); free(L->v[i].raw); } free(L->v); memset(L, 0, sizeof *L); }
/* (each with U held; 0 or -errno; a node's fields read by them change only with U held too) */
struct backend {
	int (*open)(int bus, int dev, char *why, size_t wn);
	int (*storages)(items *L);                          /* how many; their space into tot_*; 0: not allowed yet */
	int (*list)(int dir, items *L);
	ssize_t (*part)(int i, uint64_t off, unsigned char *b, size_t n);   /* -ENOSYS: only whole files */
	int (*get)(int i, int fd, uint64_t *got);
	int (*put)(int dir, const char *name, int fd, uint64_t size, uint32_t *id);
	int (*mkdir)(int dir, const char *name, uint32_t *id);
	int (*del)(int i);
	int (*rename)(int i, const char *name);
	int (*move)(int i, int dir);
	void (*close)(void);
};
static const struct backend *B;

/* a file on its way: counted, so a device that sends more than it said fills nothing */
typedef struct { int fd; uint64_t n, max; } way;
static int way_write(way *w, const void *p, size_t n)
{
	const char *c = p;
	if (w->n + n > w->max) return -1;
	while (n) { ssize_t k = write(w->fd, c, n); if (k < 0 && errno == EINTR) continue; if (k <= 0) return -1; c += k; n -= (size_t)k; w->n += (uint64_t)k; }
	return 0;
}

/* ---- MTP (libmtp) */
static LIBMTP_mtpdevice_t *MD;
static int m_prog(uint64_t const s, uint64_t const t, void const *const d) { (void)s; (void)t; (void)d; return quitting ? 1 : 0; }
static uint16_t m_put(void *p, void *priv, uint32_t n, unsigned char *d, uint32_t *done)
{
	(void)p; if (quitting) return LIBMTP_HANDLER_RETURN_CANCEL;
	if (way_write(priv, d, n)) return LIBMTP_HANDLER_RETURN_ERROR;
	*done = n; return LIBMTP_HANDLER_RETURN_OK;
}
static uint16_t m_get(void *p, void *priv, uint32_t want, unsigned char *d, uint32_t *got)
{
	(void)p; way *w = priv; uint32_t k = 0; if (quitting) return LIBMTP_HANDLER_RETURN_CANCEL;
	while (k < want) { ssize_t r = pread(w->fd, d + k, want - k, (off_t)w->n); if (r < 0 && errno == EINTR) continue; if (r < 0) return LIBMTP_HANDLER_RETURN_ERROR; if (!r) break; k += (uint32_t)r; w->n += (uint64_t)r; }
	*got = k; return LIBMTP_HANDLER_RETURN_OK;
}
static int m_err(void) { int e = LIBMTP_Get_Errorstack(MD) != NULL; LIBMTP_Clear_Errorstack(MD); return e; }
static int mtp_open(int bus, int dev, char *why, size_t wn)
{
	LIBMTP_raw_device_t r; memset(&r, 0, sizeof r); r.bus_location = (uint32_t)bus; r.devnum = (uint8_t)dev;
	/* (what libmtp knows of this model's faults, by its numbers: read from the kernel's record, never by asking every device) */
	char p[80]; snprintf(p, sizeof p, "/dev/bus/usb/%03d/%03d", bus, dev);
	unsigned vid = 0, pid = 0; { int f = open(p, O_RDONLY | O_CLOEXEC); unsigned char d[18]; if (f >= 0) { if (read(f, d, 18) == 18) { vid = d[8] | (unsigned)d[9] << 8; pid = d[10] | (unsigned)d[11] << 8; } close(f); } }
	LIBMTP_device_entry_t *e = NULL; int n = 0;
	if (!LIBMTP_Get_Supported_Devices_List(&e, &n)) for (int i = 0; i < n; i++) if (e[i].vendor_id == vid && e[i].product_id == pid) { r.device_entry = e[i]; break; }
	r.device_entry.vendor_id = (uint16_t)vid; r.device_entry.product_id = (uint16_t)pid;
	for (int t = 0; t < 4 && !quitting; t++) {
		if ((MD = LIBMTP_Open_Raw_Device_Uncached(&r))) { LIBMTP_Clear_Errorstack(MD); return 0; }
		sleep(1);
	}
	snprintf(why, wn, "the phone did not answer: unlock it, choose File transfer, and plug it in again"); return -EIO;
}
static int mtp_storages(items *L)
{
	if (LIBMTP_Get_Storage(MD, LIBMTP_STORAGE_SORTBY_NOTSORTED) < 0) { LIBMTP_Clear_Errorstack(MD); return 0; }
	uint64_t t = 0, f = 0; int w = 0;
	for (LIBMTP_devicestorage_t *s = MD->storage; s; s = s->next) {
		const char *nm = s->StorageDescription && *s->StorageDescription ? s->StorageDescription : s->VolumeIdentifier && *s->VolumeIdentifier ? s->VolumeIdentifier : "Storage";
		if (item_add(L, nm, NULL, 0xffffffffu, s->id, 1, 0, 0)) break;
		if (s->MaxCapacity != (uint64_t)-1) { t += s->MaxCapacity; f += s->FreeSpaceInBytes <= s->MaxCapacity ? s->FreeSpaceInBytes : s->MaxCapacity; }   /* (more free than there is: not known, so nothing is refused for it) */
		if (s->AccessCapability == 0) w = 1;
	}
	pthread_mutex_lock(&T); tot_total = t; tot_free = f; can_write = w; pthread_mutex_unlock(&T);
	return L->n;
}
static int mtp_list(int d, items *L)
{
	LIBMTP_Clear_Errorstack(MD); LIBMTP_file_t *f = LIBMTP_Get_Files_And_Folders(MD, N[d]->storage, N[d]->id);
	int rc = !f && m_err() ? -EIO : 0;
	while (f) { LIBMTP_file_t *x = f->next;
		if (!rc && item_add(L, f->filename ? f->filename : "", f->filename, f->item_id, N[d]->storage, f->filetype == LIBMTP_FILETYPE_FOLDER, f->filesize, f->modificationdate)) rc = -ENOMEM;
		LIBMTP_destroy_file_t(f); f = x; }
	LIBMTP_Clear_Errorstack(MD); return rc;
}
static int m_no_part;
static ssize_t mtp_part(int i, uint64_t off, unsigned char *b, size_t n)
{
	if (m_no_part || !LIBMTP_Check_Capability(MD, LIBMTP_DEVICECAP_GetPartialObject)) return -ENOSYS;
	size_t k = 0;
	while (k < n) {
		unsigned char *d = NULL; unsigned got = 0;
		if (LIBMTP_GetPartialObject(MD, N[i]->id, off + k, (uint32_t)(n - k), &d, &got)) { LIBMTP_Clear_Errorstack(MD); free(d); if (!k) { m_no_part++; return -ENOSYS; } return -EIO; }
		if (got > n - k) got = (unsigned)(n - k);   /* (more than was asked for: never past the piece) */
		if (got && d) memcpy(b + k, d, got);
		free(d); if (!got) break; k += got;
	}
	return (ssize_t)k;
}
static int mtp_get(int i, int fd, uint64_t *got)
{
	way w = { fd, 0, N[i]->size + (1u << 20) }; int rc = LIBMTP_Get_File_To_Handler(MD, N[i]->id, m_put, &w, m_prog, NULL);
	LIBMTP_Clear_Errorstack(MD); *got = w.n; return rc ? -EIO : 0;
}
/* what kind of file it is, by its name: some players show only what is given its kind */
static LIBMTP_filetype_t m_type(const char *name)
{
	static const struct { const char *e; LIBMTP_filetype_t t; } K[] = { { "mp3", LIBMTP_FILETYPE_MP3 }, { "wav", LIBMTP_FILETYPE_WAV }, { "ogg", LIBMTP_FILETYPE_OGG }, { "oga", LIBMTP_FILETYPE_OGG },
		{ "flac", LIBMTP_FILETYPE_FLAC }, { "wma", LIBMTP_FILETYPE_WMA }, { "m4a", LIBMTP_FILETYPE_M4A }, { "aac", LIBMTP_FILETYPE_AAC }, { "mp4", LIBMTP_FILETYPE_MP4 }, { "wmv", LIBMTP_FILETYPE_WMV },
		{ "avi", LIBMTP_FILETYPE_AVI }, { "mpg", LIBMTP_FILETYPE_MPEG }, { "mpeg", LIBMTP_FILETYPE_MPEG }, { "mov", LIBMTP_FILETYPE_QT }, { "jpg", LIBMTP_FILETYPE_JPEG }, { "jpeg", LIBMTP_FILETYPE_JPEG },
		{ "png", LIBMTP_FILETYPE_PNG }, { "gif", LIBMTP_FILETYPE_GIF }, { "bmp", LIBMTP_FILETYPE_BMP }, { "tif", LIBMTP_FILETYPE_TIFF }, { "tiff", LIBMTP_FILETYPE_TIFF }, { "txt", LIBMTP_FILETYPE_TEXT }, { NULL, LIBMTP_FILETYPE_UNKNOWN } };
	const char *d = strrchr(name, '.'); for (int i = 0; d && K[i].e; i++) if (!strcasecmp(d + 1, K[i].e)) return K[i].t;
	return LIBMTP_FILETYPE_UNKNOWN;
}
static int m_unsure;
static int mtp_put(int dir, const char *name, int fd, uint64_t size, uint32_t *id)
{
	/* (its parent 0xffffffff at a storage's top, never 0: libmtp would then choose a folder of its own for pictures and music) */
	LIBMTP_file_t *f = LIBMTP_new_file_t(); if (!f) return -ENOMEM;
	f->filename = strdup(name); f->filesize = size; f->parent_id = N[dir]->id; f->storage_id = N[dir]->storage; f->filetype = m_type(name); f->modificationdate = time(NULL);
	way w = { fd, 0, size }; LIBMTP_Clear_Errorstack(MD);
	int rc = LIBMTP_Send_File_From_Handler(MD, m_get, &w, f, m_prog, NULL); uint32_t nid = f->item_id;
	LIBMTP_destroy_file_t(f);
	if (rc && nid && w.n < size) LIBMTP_Delete_Object(MD, nid);   /* (the half that arrived) */
	else if (rc && nid && w.n == size) { rc = 0; m_unsure = 1; }        /* (sent whole, but its number is not known to the device yet: commit reads the folder again) */
	LIBMTP_Clear_Errorstack(MD); *id = nid; return rc || !nid ? -EIO : 0;
}
static int mtp_mkdir(int dir, const char *name, uint32_t *id)
{
	char b[256]; snprintf(b, sizeof b, "%s", name); *id = LIBMTP_Create_Folder(MD, b, N[dir]->id, N[dir]->storage);
	LIBMTP_Clear_Errorstack(MD); return *id ? 0 : -EIO;
}
/* 1 when the device's file ID is called NAME: asked before anything is deleted by its number, so a device whose numbers moved on
   (found with QEMU's) never loses another file than the one meant */
static int m_named(uint32_t id, const char *name)
{
	LIBMTP_file_t *f = LIBMTP_Get_Filemetadata(MD, id); int same = f && f->filename && !strcmp(f->filename, name);
	if (f) LIBMTP_destroy_file_t(f);
	LIBMTP_Clear_Errorstack(MD); return same;
}
static int mtp_del(int i)
{
	if (!m_named(N[i]->id, N[i]->raw ? N[i]->raw : N[i]->name)) return -ESTALE;
	int rc = LIBMTP_Delete_Object(MD, N[i]->id); LIBMTP_Clear_Errorstack(MD); return rc ? -EPERM : 0;
}
static int m_rename_id(uint32_t id, const char *name)
{
	char b[256]; snprintf(b, sizeof b, "%s", name); int rc = LIBMTP_Set_Object_Filename(MD, id, b); LIBMTP_Clear_Errorstack(MD); return rc ? -EXDEV : 0;
}
static int mtp_rename(int i, const char *name) { return m_rename_id(N[i]->id, name); }
static int mtp_move(int i, int dir)
{
	if (N[i]->storage != N[dir]->storage || !LIBMTP_Check_Capability(MD, LIBMTP_DEVICECAP_MoveObject)) return -EXDEV;
	int rc = LIBMTP_Move_Object(MD, N[i]->id, N[dir]->storage, N[dir]->id == 0xffffffffu ? 0 : N[dir]->id); LIBMTP_Clear_Errorstack(MD); return rc ? -EXDEV : 0;
}
static void mtp_close(void) { if (MD) LIBMTP_Release_Device(MD); MD = NULL; }
static const struct backend BMTP = { mtp_open, mtp_storages, mtp_list, mtp_part, mtp_get, mtp_put, mtp_mkdir, mtp_del, mtp_rename, mtp_move, mtp_close };

/* ---- PTP (libgphoto2's ptp2 driver: cameras, iPhones) */
static GPContext *GC; static Camera *CAM; static CameraAbilitiesList *GAL; static GPPortInfoList *GPL; static uint32_t pid_next = 1;
static char drv[1024], iod[1100];   /* (where libgphoto2's drivers are: read only under the confinement) */
static GPContextFeedback g_cancel(GPContext *c, void *d) { (void)c; (void)d; return quitting ? GP_CONTEXT_FEEDBACK_CANCEL : GP_CONTEXT_FEEDBACK_OK; }
static int g_errno(int rc) { return rc >= 0 ? 0 : rc == GP_ERROR_NOT_SUPPORTED ? -EPERM : rc == GP_ERROR_NO_SPACE ? -ENOSPC : rc == GP_ERROR_FILE_EXISTS ? -EEXIST : rc == GP_ERROR_FILE_NOT_FOUND || rc == GP_ERROR_DIRECTORY_NOT_FOUND ? -ENOENT : rc == GP_ERROR_NO_MEMORY ? -ENOMEM : -EIO; }
/* (the drivers, loaded before confine(): they are programs' code; the device is asked nothing yet) */
static void ptp_load(void)
{
	GC = gp_context_new(); gp_context_set_cancel_func(GC, g_cancel, NULL);
	if (gp_abilities_list_new(&GAL) < 0 || gp_abilities_list_load(GAL, GC) < 0 || gp_abilities_list_count(GAL) < 1) die("the camera drivers could not be loaded");
	if (gp_port_info_list_new(&GPL) < 0 || gp_port_info_list_load(GPL) < 0 || gp_port_info_list_count(GPL) < 1) die("the camera's USB driver could not be loaded");
	/* (kept loaded, by the same paths: libgphoto2 opens each again when it is used, and then nothing new is mapped) */
	CameraAbilities a; if (gp_abilities_list_get_abilities(GAL, 0, &a) < 0) die("no camera driver");
	snprintf(drv, sizeof drv, "%s", a.library); char *e = strrchr(drv, '/'); if (e) *e = 0;
	snprintf(iod, sizeof iod, "%s", drv); e = strstr(iod, "/libgphoto2/"); if (e) memcpy(e, "/libgphoto2_port", sizeof "/libgphoto2_port");
	char g[2][1200]; snprintf(g[0], sizeof g[0], "%s/*.so", drv); snprintf(g[1], sizeof g[1], "%s/*/*.so", iod);
	for (int k = 0; k < 2; k++) { glob_t G; if (!glob(g[k], 0, NULL, &G)) { for (size_t i = 0; i < G.gl_pathc; i++) if (!dlopen(G.gl_pathv[i], RTLD_NOW | RTLD_LOCAL)) die("a camera driver could not be loaded (%s)", dlerror()); globfree(&G); } }
}
static int ptp_open(int bus, int dev, char *why, size_t wn)
{
	char port[300]; snprintf(port, sizeof port, "usb:%03d,%03d", bus, dev); const char *want = NULL;
#ifdef PHONEFS_TEST
	if (getenv("RUDOLF_PHONEFS_PORT")) { snprintf(port, sizeof port, "%s", getenv("RUDOLF_PHONEFS_PORT")); want = "Directory Browse"; }
#endif
	int rc = GP_ERROR, m = -1;
	for (int t = 0; t < 4 && !quitting; t++) {
		if (t) sleep(1);
		CameraAbilities a; GPPortInfo pi; CameraList *cl = NULL; m = -1;
		if (want) m = gp_abilities_list_lookup_model(GAL, want);
		else if (gp_list_new(&cl) >= 0) {
			GPPortInfoList *one = NULL; int pn = gp_port_info_list_lookup_path(GPL, port);
			if (pn >= 0 && gp_port_info_list_get_info(GPL, pn, &pi) >= 0 && gp_port_info_list_new(&one) >= 0 && gp_port_info_list_append(one, pi) >= 0 && gp_abilities_list_detect(GAL, one, cl, GC) >= 0)
				for (int i = 0; i < gp_list_count(cl) && m < 0; i++) { const char *nm = NULL; gp_list_get_name(cl, i, &nm); if (nm) m = gp_abilities_list_lookup_model(GAL, nm); }
			/* (one: never freed: it shares the port's record with GPL, for the one or two tries there are) */
			gp_list_free(cl);
		}
		if (m < 0) m = gp_abilities_list_lookup_model(GAL, "USB PTP Class Camera");
		int p = gp_port_info_list_lookup_path(GPL, port);
		if (m < 0 || p < 0 || gp_abilities_list_get_abilities(GAL, m, &a) < 0 || gp_port_info_list_get_info(GPL, p, &pi) < 0) { rc = GP_ERROR_MODEL_NOT_FOUND; continue; }
		if (gp_camera_new(&CAM) < 0) return -ENOMEM;
		gp_camera_set_abilities(CAM, a); gp_camera_set_port_info(CAM, pi);
		if ((rc = gp_camera_init(CAM, GC)) >= 0) { can_write = (a.folder_operations & GP_FOLDER_OPERATION_PUT_FILE) != 0; return 0; }
		gp_camera_unref(CAM); CAM = NULL;
	}
	snprintf(why, wn, "the camera did not answer (%s): turn it on, unlock it, and plug it in again", gp_result_as_string(rc)); return -EIO;
}
static int ptp_storages(items *L)
{
	CameraStorageInformation *si = NULL; int n = 0, w = 0; uint64_t t = 0, f = 0;
	int rc = gp_camera_get_storageinfo(CAM, &si, &n, GC);
	for (int i = 0; rc >= 0 && i < n; i++) {
		CameraStorageInformation *s = &si[i]; if (!(s->fields & GP_STORAGEINFO_BASE)) continue;
		const char *nm = (s->fields & GP_STORAGEINFO_DESCRIPTION) && *s->description ? s->description : (s->fields & GP_STORAGEINFO_LABEL) && *s->label ? s->label : "Camera storage";
		if (item_add(L, nm, s->basedir, pid_next++, (uint32_t)i + 1, 1, 0, 0)) break;
		if (s->fields & GP_STORAGEINFO_MAXCAPACITY) t += (uint64_t)s->capacitykbytes * 1024;
		if (s->fields & GP_STORAGEINFO_FREESPACEKBYTES) f += (uint64_t)s->freekbytes * 1024;
		if (!(s->fields & GP_STORAGEINFO_ACCESS) || s->access == GP_STORAGEINFO_AC_READWRITE) w = 1;
	}
	free(si);
	if (rc == GP_ERROR_NOT_SUPPORTED) { item_add(L, "Camera storage", "/", pid_next++, 1, 1, 0, 0); w = 1; }
	pthread_mutex_lock(&T); tot_total = t; tot_free = f < t ? f : t; if (L->n && !w) can_write = 0; pthread_mutex_unlock(&T);
	return L->n;
}
/* the camera's own path of a folder; 0 when it is too long */
static int g_path(int i, char *o, size_t n)
{
	if (N[i]->parent == 0) return snprintf(o, n, "%s", N[i]->raw && *N[i]->raw ? N[i]->raw : "/") < (int)n;
	if (N[i]->parent < 0 || !g_path(N[i]->parent, o, n)) return 0;
	size_t k = strlen(o); return snprintf(o + k, n - k, "%s%s", k && o[k - 1] == '/' ? "" : "/", N[i]->raw ? N[i]->raw : N[i]->name) < (int)(n - k);
}
#define G_RAW(i) (N[i]->raw ? N[i]->raw : N[i]->name)
static int ptp_list(int d, items *L)
{
	char p[2000]; if (!g_path(d, p, sizeof p)) return -ENAMETOOLONG;
	CameraList *cl = NULL; if (gp_list_new(&cl) < 0) return -ENOMEM;
	int rc = gp_camera_folder_list_folders(CAM, p, cl, GC);
	for (int i = 0; rc >= 0 && i < gp_list_count(cl); i++) { const char *nm = NULL; gp_list_get_name(cl, i, &nm); if (nm && item_add(L, nm, nm, pid_next++, N[d]->storage, 1, 0, 0)) rc = GP_ERROR_NO_MEMORY; }
	gp_list_reset(cl); if (rc >= 0) rc = gp_camera_folder_list_files(CAM, p, cl, GC);
	for (int i = 0; rc >= 0 && i < gp_list_count(cl) && !quitting; i++) {
		const char *nm = NULL; gp_list_get_name(cl, i, &nm); if (!nm) continue;
		CameraFileInfo fi; memset(&fi, 0, sizeof fi); int k = gp_camera_file_get_info(CAM, p, nm, &fi, GC);
		if (item_add(L, nm, nm, pid_next++, N[d]->storage, 0, k >= 0 && (fi.file.fields & GP_FILE_INFO_SIZE) ? fi.file.size : 0, k >= 0 && (fi.file.fields & GP_FILE_INFO_MTIME) ? fi.file.mtime : 0)) rc = GP_ERROR_NO_MEMORY;
	}
	gp_list_free(cl); return g_errno(rc);
}
static ssize_t ptp_part(int i, uint64_t off, unsigned char *b, size_t n)
{
	char p[2000]; if (!g_path(N[i]->parent, p, sizeof p)) return -ENAMETOOLONG;
	size_t k = 0;
	while (k < n) { uint64_t z = n - k; int rc = gp_camera_file_read(CAM, p, G_RAW(i), GP_FILE_TYPE_NORMAL, off + k, (char *)b + k, &z, GC);
		if (rc < 0) return k ? -EIO : -ENOSYS;
		if (!z || z > n - k) break;
		k += z; }
	return (ssize_t)k;
}
static int gh_size(void *priv, uint64_t *s) { way *w = priv; *s = w->max; return GP_OK; }
static int gh_read(void *priv, unsigned char *d, uint64_t *l) { way *w = priv; ssize_t r; if (quitting) return GP_ERROR_CANCEL; do r = pread(w->fd, d, *l, (off_t)w->n); while (r < 0 && errno == EINTR); if (r < 0) return GP_ERROR_IO_READ; w->n += (uint64_t)r; *l = (uint64_t)r; return GP_OK; }
static int gh_write(void *priv, unsigned char *d, uint64_t *l) { if (quitting) return GP_ERROR_CANCEL; return way_write(priv, d, *l) ? GP_ERROR_IO_WRITE : GP_OK; }
static CameraFileHandler GH = { gh_size, gh_read, gh_write };
static int ptp_get(int i, int fd, uint64_t *got)
{
	char p[2000]; if (!g_path(N[i]->parent, p, sizeof p)) return -ENAMETOOLONG;
	way w = { fd, 0, N[i]->size + (1u << 20) }; CameraFile *f = NULL; if (gp_file_new_from_handler(&f, &GH, &w) < 0) return -ENOMEM;
	int rc = gp_camera_file_get(CAM, p, G_RAW(i), GP_FILE_TYPE_NORMAL, f, GC);
	if (rc >= 0 && !w.n && N[i]->size) { const char *d = NULL; unsigned long z = 0; if (gp_file_get_data_and_size(f, &d, &z) >= 0 && d && z && way_write(&w, d, z)) rc = GP_ERROR; }   /* (a driver that kept it in memory) */
	gp_file_unref(f); *got = w.n; return g_errno(rc);
}
static int ptp_put(int dir, const char *name, int fd, uint64_t size, uint32_t *id)
{
	char p[2000]; if (!g_path(dir, p, sizeof p)) return -ENAMETOOLONG;
	way w = { fd, 0, size }; CameraFile *f = NULL; if (gp_file_new_from_handler(&f, &GH, &w) < 0) return -ENOMEM;
	int rc = gp_camera_folder_put_file(CAM, p, name, GP_FILE_TYPE_NORMAL, f, GC); gp_file_unref(f); *id = pid_next++; return g_errno(rc);
}
static int ptp_mkdir(int dir, const char *name, uint32_t *id)
{
	char p[2000]; if (!g_path(dir, p, sizeof p)) return -ENAMETOOLONG;
	*id = pid_next++; return g_errno(gp_camera_folder_make_dir(CAM, p, name, GC));
}
static int ptp_del(int i)
{
	char p[2000]; if (!g_path(N[i]->parent, p, sizeof p)) return -ENAMETOOLONG;
	return g_errno(N[i]->dir ? gp_camera_folder_remove_dir(CAM, p, G_RAW(i), GC) : gp_camera_file_delete(CAM, p, G_RAW(i), GC));
}
static int ptp_norename(int i, const char *n) { (void)i; (void)n; return -EXDEV; }   /* (PTP has no renaming: copied, then deleted) */
static int ptp_nomove(int i, int d) { (void)i; (void)d; return -EXDEV; }
static void ptp_close(void) { if (CAM) { gp_camera_exit(CAM, GC); gp_camera_unref(CAM); } CAM = NULL; }
static const struct backend BPTP = { ptp_open, ptp_storages, ptp_list, ptp_part, ptp_get, ptp_put, ptp_mkdir, ptp_del, ptp_norename, ptp_nomove, ptp_close };

/* ---------------------------------------------------------------- the folders' lists */
/* (U held) folder d's list into the table: what was there keeps its number, what is gone is gone, what waits to be sent stays */
static int merge(int d, items *L)
{
	int rc = 0; pthread_mutex_lock(&T);
	char *seen = calloc((size_t)nN + 1, 1); int n0 = nN;
	if (!seen) { pthread_mutex_unlock(&T); return -ENOMEM; }
	for (int k = 0; k < L->n; k++) {
		item *x = &L->v[k]; char nm[260], base[260]; name_ok(x->name, nm, sizeof nm); snprintf(base, sizeof base, "%s", nm);
		int i = -1;
		for (int c = 1; c < 10000; c++) {
			i = find(d, nm);
			if (i < 0 || (i < n0 && !seen[i] && N[i]->dir == x->dir && (N[i]->id || d == 0))) break;   /* (a new name, or the same file as before) */
			if (i < n0 && !seen[i] && !N[i]->id) break;   /* (the device has one of the name of a file that waits: the waiting one stays) */
			const char *dot = x->dir ? NULL : strrchr(base, '.'); if (dot == base) dot = NULL;
			int bl = dot ? (int)(dot - base) : (int)strlen(base); if (bl > 235 - (dot ? (int)strlen(dot) : 0)) bl = 200;
			snprintf(nm, sizeof nm, "%.*s (%d)%.30s", bl, base, c + 1, dot ? dot : ""); i = -1;
		}
		if (i >= 0 && i < n0 && !N[i]->id && d) { seen[i] = 1; continue; }
		if (i < 0 && (i = node_new(d, nm)) < 0) { rc = -ENOMEM; break; }
		if (i < n0) seen[i] = 1;
		node *n = N[i]; int moved = n->id && n->id != x->id && B == &BMTP;
		n->dir = x->dir; n->storage = x->storage; n->id = x->id; n->mtime = x->mtime;
		if (!n->dirty) { if ((moved || n->size != x->size) && n->spool >= 0 && !n->opens) { close(n->spool); n->spool = -1; } n->size = x->size; }
		if (moved) n->loaded = 0;
		free(n->raw); n->raw = x->raw && strcmp(x->raw, nm) ? x->raw : NULL; if (n->raw) x->raw = NULL;
	}
	if (!rc) for (int k = N[d]->nkid; k-- > 0; ) { int i = N[d]->kid[k]; if (i < n0 && !seen[i] && N[i]->id) node_kill(i); }
	if (!rc) N[d]->loaded = time(NULL);
	free(seen); pthread_mutex_unlock(&T); return rc;
}
/* folder d's list no older than age seconds (or the list there is, while nothing is allowed yet) */
static int load(int d, int age)
{
	pthread_mutex_lock(&T); time_t l = N[d]->loaded; int dead = N[d]->dead, dir = N[d]->dir; pthread_mutex_unlock(&T);
	if (dead) return -ENOENT;
	if (!dir) return -ENOTDIR;
	if (d == 0 || !ready) return 0;   /* (the storages: the watcher's) */
	if (l && time(NULL) - l <= age) return 0;
	pthread_mutex_lock(&U); int rc = 0;
	if (!(N[d]->loaded && time(NULL) - N[d]->loaded <= age) && !N[d]->dead) { items L = { 0 }; rc = B->list(d, &L); if (!rc) rc = merge(d, &L); items_free(&L); }
	pthread_mutex_unlock(&U); return rc;
}
static int relist(int d) { items L = { 0 }; int rc = B->list(d, &L); if (!rc) rc = merge(d, &L); items_free(&L); return rc; }   /* (U held) */
static void space_again(void) { items L = { 0 }; B->storages(&L); items_free(&L); }   /* (U held) */

/* ---------------------------------------------------------------- pieces and whole files */
static struct { int i; uint64_t w, used; ssize_t n; unsigned char *b; } W[NWIN]; static uint64_t wused;
static void win_drop(int i) { for (int k = 0; k < NWIN; k++) if (W[k].i == i) W[k].i = -1; }
/* (U held) the whole file into a nameless one */
static int fetch(int i)
{
	node *n = N[i]; if (n->spool >= 0) return 0;
	int fd = spool_new(); if (fd < 0) return -errno;
	uint64_t got = 0; int rc = 0;
	if (n->id) { if (!room_for(fd, n->size)) rc = -ENOSPC; else rc = B->get(i, fd, &got); }
	if (rc) { close(fd); return rc; }
	pthread_mutex_lock(&T); n->spool = fd; if (n->id) n->size = got; pthread_mutex_unlock(&T); return 0;
}
static ssize_t read_at(int i, char *b, size_t n, off_t off)
{
	node *x = N[i]; pthread_mutex_lock(&T); int sp = x->spool; uint64_t size = x->size; pthread_mutex_unlock(&T);
	if (sp < 0) {
		pthread_mutex_lock(&U);
		if (x->spool < 0 && x->id && size) {
			size_t done = 0; int whole = 0, er = 0;
			while (done < n && (uint64_t)off + done < size) {
				uint64_t w = ((uint64_t)off + done) / WIN; int s = -1, old = 0;
				for (int k = 0; k < NWIN; k++) { if (W[k].i == i && W[k].w == w) s = k; if (W[k].used < W[old].used) old = k; }
				if (s < 0) {
					s = old; W[s].i = -1; if (!W[s].b && !(W[s].b = malloc(WIN))) { er = -ENOMEM; break; }
					size_t want = size - w * WIN < WIN ? (size_t)(size - w * WIN) : WIN;
					ssize_t g = B->part(i, w * WIN, W[s].b, want);
					if (g == -ENOSYS) { whole = 1; break; } if (g < 0) { er = (int)g; break; }
					W[s].i = i; W[s].w = w; W[s].n = g;
				}
				W[s].used = ++wused; size_t o = (size_t)((uint64_t)off + done - w * WIN); if ((ssize_t)o >= W[s].n) break;
				size_t k = (size_t)W[s].n - o; if (k > n - done) k = n - done; memcpy(b + done, W[s].b + o, k); done += k;
			}
			if (!whole) { pthread_mutex_unlock(&U); return er && !done ? er : (ssize_t)done; }
		}
		int rc = x->dead && !x->id ? -EIO : fetch(i); pthread_mutex_unlock(&U); if (rc) return rc; sp = x->spool;
	}
	ssize_t r; do r = pread(sp, b, n, off); while (r < 0 && errno == EINTR);
	return r < 0 ? -errno : r;
}
static int waits(const char *name) { size_t l = strlen(name), k = strlen(".rudolf-tmp"); return l > k && !strcmp(name + l - k, ".rudolf-tmp"); }
/* (U held) the file NAME just sent into folder d, deleted again; by its name when the number the device gave for it is not its own
   (found with QEMU's, which counts on from a file it has not seen yet) */
static void drop(int d, const char *name, uint32_t id)
{
	if (B == &BMTP && m_named(id, name) && !LIBMTP_Delete_Object(MD, id)) return;
	items L = { 0 }; if (B == &BMTP) LIBMTP_Clear_Errorstack(MD);
	if (B == &BPTP) { if (item_add(&L, name, name, id, 0, 0, 0, 0)) return; } else if (B->list(d, &L)) return;
	for (int k = 0; k < L.n; k++) if (!strcmp(L.v[k].name, name)) {
		pthread_mutex_lock(&T); int i = find(d, name); if (i < 0) i = node_new(d, name); pthread_mutex_unlock(&T); if (i < 0) break;
		N[i]->id = L.v[k].id; B->del(i); pthread_mutex_lock(&T); node_kill(i); pthread_mutex_unlock(&T); break;
	}
	items_free(&L);
}
/* (U held) what was written, sent: as a new file, or in place of OVER (the device's number of the file it replaces) */
static int commit(int i, uint32_t over)
{
	node *n = N[i]; struct stat st; if (n->dead || n->spool < 0 || fstat(n->spool, &st)) return n->dead ? 0 : -EIO;
	uint64_t size = (uint64_t)st.st_size; int d = n->parent, rc; uint32_t id = 0;
	if (!can_write) return -EROFS;
	if (tot_total && size > tot_free) return -ENOSPC;
	win_drop(i); n->dirty = 0;
	if (!over) rc = B->put(d, n->name, n->spool, size, &id);
	else {
		/* beside the old one first: whatever happens on the way, one of the two is whole */
		char t[260], *keep = n->raw; snprintf(t, sizeof t, "%.230s.rudolf-new", n->name); uint32_t own = n->id;
		rc = B->put(d, t, n->spool, size, &id);
		if (!rc) {
			n->id = over; rc = B->del(i); n->id = own;
			if (rc == -ESTALE) { rc = -EIO; pthread_mutex_lock(&T); N[d]->loaded = 0; pthread_mutex_unlock(&T); }   /* (the old file is not what it was: nothing lost, read again) */
			if (rc) drop(d, t, id);
			else if (B != &BMTP || m_rename_id(id, n->name)) {   /* (a device that does not rename: sent again under its own name) */
				uint32_t id2 = 0; n->raw = NULL; rc = B->put(d, n->name, n->spool, size, &id2); n->raw = keep;
				if (!rc) { drop(d, t, id); id = id2; } else { pthread_mutex_lock(&T); N[d]->loaded = 0; pthread_mutex_unlock(&T); }   /* (it is there as NAME.rudolf-new) */
			}
		}
	}
	if (B == &BMTP) LIBMTP_Clear_Errorstack(MD);
	pthread_mutex_lock(&T);
	if (rc) { n->dirty = 1; n->refused = -rc; }
	else { n->refused = 0; n->id = id; n->storage = N[d]->storage; n->size = size; n->mtime = time(NULL); free(n->raw); n->raw = NULL; }
	pthread_mutex_unlock(&T);
	if (!rc && m_unsure) { m_unsure = 0; relist(d); }
	if (!rc) { space_again(); say("ready", NULL); }
	return rc;
}

/* ---------------------------------------------------------------- what the kernel asks */
static uid_t OWN; static gid_t OWNG; static time_t T0;
#define IX(ino) ((int)((ino) - 1))
#define INO(i) ((fuse_ino_t)(i) + 1)
static int good(fuse_ino_t ino) { return ino >= 1 && ino <= (fuse_ino_t)nN; }
static void attr(int i, struct stat *st)   /* (T held) */
{
	node *n = N[i]; memset(st, 0, sizeof *st); st->st_ino = INO(i); st->st_uid = OWN; st->st_gid = OWNG; st->st_blksize = 4096;
	st->st_mode = n->dir ? S_IFDIR | (can_write && i ? 0700 : 0500) : S_IFREG | (can_write ? 0600 : 0400); st->st_nlink = n->dir ? 2 : 1;
	uint64_t z = n->size; struct stat s; if (!n->dir && n->spool >= 0 && (n->dirty || !n->id) && !fstat(n->spool, &s)) z = (uint64_t)s.st_size;
	st->st_size = n->dir ? 4096 : (off_t)z; st->st_blocks = (blkcnt_t)((z + 511) / 512);
	st->st_mtime = st->st_ctime = st->st_atime = n->mtime > 0 ? n->mtime : n->dir ? T0 : 0;
}
static void entry(int i, struct fuse_entry_param *e) { memset(e, 0, sizeof *e); e->ino = INO(i); e->generation = 1; e->attr_timeout = e->entry_timeout = 1.0; attr(i, &e->attr); }
static void op_init(void *u, struct fuse_conn_info *c) { (void)u; c->want &= ~(unsigned)(FUSE_CAP_WRITEBACK_CACHE | FUSE_CAP_SPLICE_READ | FUSE_CAP_SPLICE_WRITE | FUSE_CAP_SPLICE_MOVE); if (c->max_write > (1u << 20)) c->max_write = 1u << 20; }
static void op_lookup(fuse_req_t r, fuse_ino_t p, const char *name)
{
	if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), rc = 0;
	for (int t = 0; t < 2; t++) {
		pthread_mutex_lock(&T); int i = N[d]->dead ? -1 : find(d, name); struct fuse_entry_param e; if (i >= 0) entry(i, &e); pthread_mutex_unlock(&T);
		if (i >= 0) { fuse_reply_entry(r, &e); return; }
		if (t || (rc = load(d, FRESH_MISS))) break;
	}
	fuse_reply_err(r, rc ? -rc : ENOENT);
}
static void op_getattr(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	(void)fi; struct stat st; if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	pthread_mutex_lock(&T); int dead = N[IX(ino)]->dead && !N[IX(ino)]->opens; attr(IX(ino), &st); pthread_mutex_unlock(&T);
	if (dead) fuse_reply_err(r, ENOENT); else fuse_reply_attr(r, &st, 1.0);
}
typedef struct { int n, k[]; } dirh;
static void op_opendir(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	int rc = load(IX(ino), FRESH); if (rc) { fuse_reply_err(r, -rc); return; }
	pthread_mutex_lock(&T); node *n = N[IX(ino)]; dirh *h = malloc(sizeof *h + (size_t)n->nkid * sizeof(int)); if (h) { h->n = n->nkid; if (n->nkid) memcpy(h->k, n->kid, (size_t)n->nkid * sizeof(int)); } pthread_mutex_unlock(&T);
	if (!h) { fuse_reply_err(r, ENOMEM); return; }
	fi->fh = (uint64_t)(uintptr_t)h; fuse_reply_open(r, fi);
}
static void dirs(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi, int plus)
{
	dirh *h = (dirh *)(uintptr_t)fi->fh; if (size > (1u << 20)) size = 1u << 20;
	char *b = malloc(size); size_t k = 0; if (!b) { fuse_reply_err(r, ENOMEM); return; }
	pthread_mutex_lock(&T);
	for (off_t o = off; o < h->n + 2; o++) {
		struct fuse_entry_param e; const char *nm; memset(&e, 0, sizeof e);
		if (o < 2) { nm = o ? ".." : "."; e.attr.st_ino = o && N[IX(ino)]->parent >= 0 ? INO(N[IX(ino)]->parent) : ino; e.attr.st_mode = S_IFDIR; }
		else { int i = h->k[o - 2]; if (N[i]->dead) continue; nm = N[i]->name; entry(i, &e); }
		size_t z = plus ? fuse_add_direntry_plus(r, b + k, size - k, nm, &e, o + 1) : fuse_add_direntry(r, b + k, size - k, nm, &e.attr, o + 1);
		if (z > size - k) break;
		k += z;
	}
	pthread_mutex_unlock(&T); fuse_reply_buf(r, b, k); free(b);
}
static void op_readdir(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi) { dirs(r, ino, size, off, fi, 0); }
static void op_readdirplus(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi) { dirs(r, ino, size, off, fi, 1); }
static void op_releasedir(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi) { (void)ino; free((void *)(uintptr_t)fi->fh); fuse_reply_err(r, 0); }

/* made ready to be written: what is on the device first, unless it is cut to nothing (U held) */
static int writable(int i, int cut)
{
	node *n = N[i]; if (!can_write) return -EROFS; if (n->dead) return -ENOENT;
	if (cut) {
		if (n->spool < 0) { int fd = spool_new(); if (fd < 0) return -errno; pthread_mutex_lock(&T); n->spool = fd; pthread_mutex_unlock(&T); }
		else if (ftruncate(n->spool, 0)) return -errno;
		pthread_mutex_lock(&T); n->dirty = 1; n->refused = 0; pthread_mutex_unlock(&T); win_drop(i); return 0;
	}
	return fetch(i);
}
static void op_open(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	if (!good(ino) || N[IX(ino)]->dir) { fuse_reply_err(r, good(ino) ? EISDIR : ENOENT); return; }
	int i = IX(ino), rc = 0;
	pthread_mutex_lock(&T); int dead = N[i]->dead; if (!dead) N[i]->opens++; pthread_mutex_unlock(&T);
	if (dead) { fuse_reply_err(r, ENOENT); return; }
	if ((fi->flags & O_ACCMODE) != O_RDONLY) { pthread_mutex_lock(&U); rc = writable(i, (fi->flags & O_TRUNC) != 0); pthread_mutex_unlock(&U); }
	if (rc) { pthread_mutex_lock(&T); N[i]->opens--; pthread_mutex_unlock(&T); fuse_reply_err(r, -rc); return; }
	fuse_reply_open(r, fi);
}
static void op_read(fuse_req_t r, fuse_ino_t ino, size_t size, off_t off, struct fuse_file_info *fi)
{
	(void)fi; char *b = malloc(size ? size : 1); if (!b) { fuse_reply_err(r, ENOMEM); return; }
	ssize_t k = read_at(IX(ino), b, size, off); if (k < 0) fuse_reply_err(r, (int)-k); else fuse_reply_buf(r, b, (size_t)k);
	free(b);
}
static void op_write(fuse_req_t r, fuse_ino_t ino, const char *buf, size_t size, off_t off, struct fuse_file_info *fi)
{
	(void)fi; node *n = N[IX(ino)]; if (n->spool < 0) { fuse_reply_err(r, EIO); return; }
	if (!room_for(n->spool, size)) { fuse_reply_err(r, ENOSPC); return; }
	size_t k = 0; while (k < size) { ssize_t w = pwrite(n->spool, buf + k, size - k, off + (off_t)k); if (w < 0 && errno == EINTR) continue; if (w <= 0) break; k += (size_t)w; }
	if (k) { pthread_mutex_lock(&T); n->dirty = 1; n->refused = 0; pthread_mutex_unlock(&T); }
	if (!k && size) fuse_reply_err(r, errno ? errno : EIO); else fuse_reply_write(r, k);
}
static int send_if_whole(int i)
{
	pthread_mutex_lock(&T); node *n = N[i]; int no = !n->dirty || n->dead || waits(n->name), was = n->refused; pthread_mutex_unlock(&T);
	if (no) return 0;
	if (was) return -was;   /* (said at its close already: not sent a second time for the same bytes) */
	pthread_mutex_lock(&U); int rc = N[i]->dirty && !N[i]->dead ? commit(i, N[i]->id) : 0; pthread_mutex_unlock(&U); return rc;
}
static void op_flush(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	/* (empty so far: a shell's "> file" closes one descriptor of it before anything is written; sent at the last close) */
	(void)fi; struct stat s; pthread_mutex_lock(&T); int sp = N[IX(ino)]->spool, empty = sp >= 0 && !fstat(sp, &s) && !s.st_size; pthread_mutex_unlock(&T);
	fuse_reply_err(r, empty ? 0 : -send_if_whole(IX(ino)));
}
static void op_release(fuse_req_t r, fuse_ino_t ino, struct fuse_file_info *fi)
{
	int i = IX(ino), failed = 0; if ((fi->flags & O_ACCMODE) != O_RDONLY) failed = send_if_whole(i);   /* (only what was written after its close) */
	pthread_mutex_lock(&T); node *n = N[i]; n->opens--;
	if (n->opens <= 0) {
		/* a new file the phone did not take is not shown as if it were there; one it has keeps what the phone has */
		if (failed && !n->id) node_kill(i); else if (failed) n->dirty = 0;
		if (n->spool >= 0 && !n->dirty && (n->id || n->dead)) { close(n->spool); n->spool = -1; }
	}
	pthread_mutex_unlock(&T); fuse_reply_err(r, 0);
}
static void op_fsync(fuse_req_t r, fuse_ino_t ino, int d, struct fuse_file_info *fi) { (void)ino; (void)d; (void)fi; fuse_reply_err(r, 0); }   /* (it is sent when it is closed) */
static void op_create(fuse_req_t r, fuse_ino_t p, const char *name, mode_t m, struct fuse_file_info *fi)
{
	(void)m; if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), rc = d == 0 ? -EACCES : !can_write ? -EROFS : strlen(name) > 250 ? -ENAMETOOLONG : load(d, FRESH_MISS); if (rc) { fuse_reply_err(r, -rc); return; }
	int fd = spool_new(); if (fd < 0) { fuse_reply_err(r, errno); return; }
	struct fuse_entry_param e; pthread_mutex_lock(&T); int i = N[d]->dead ? -2 : find(d, name);
	if (i == -1) { i = node_new(d, name); if (i >= 0) { N[i]->spool = fd; N[i]->dirty = 1; N[i]->opens = 1; N[i]->storage = N[d]->storage; N[i]->mtime = time(NULL); entry(i, &e); fd = -1; } rc = i < 0 ? -ENOSPC : 0; }
	else rc = i == -2 ? -ENOENT : -EEXIST;
	pthread_mutex_unlock(&T); if (fd >= 0) close(fd);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_create(r, &e, fi);
}
static void op_mkdir(fuse_req_t r, fuse_ino_t p, const char *name, mode_t m)
{
	(void)m; if (!good(p)) { fuse_reply_err(r, ENOENT); return; }
	int d = IX(p), i = -1, rc = d == 0 ? -EACCES : !can_write ? -EROFS : strlen(name) > 250 ? -ENAMETOOLONG : load(d, FRESH_MISS); if (rc) { fuse_reply_err(r, -rc); return; }
	struct fuse_entry_param e; uint32_t id = 0; pthread_mutex_lock(&U);
	pthread_mutex_lock(&T); if (N[d]->dead) rc = -ENOENT; else if (find(d, name) >= 0) rc = -EEXIST; pthread_mutex_unlock(&T);
	if (!rc) rc = B->mkdir(d, name, &id);
	if (!rc) { pthread_mutex_lock(&T); i = node_new(d, name); if (i < 0) rc = -ENOSPC; else { node *n = N[i]; n->dir = 1; n->id = id; n->storage = N[d]->storage; n->mtime = time(NULL); entry(i, &e); } pthread_mutex_unlock(&T); }
	pthread_mutex_unlock(&U);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_entry(r, &e);
}
static int gone(int d, const char *name, int dir)
{
	if (d == 0) return -EACCES;
	if (!can_write) return -EROFS;
	int rc = load(d, FRESH_MISS); if (rc) return rc;
	pthread_mutex_lock(&T); int i = find(d, name); int isd = i >= 0 && N[i]->dir; pthread_mutex_unlock(&T);
	if (i < 0) return -ENOENT;
	if (dir != isd) return dir ? -ENOTDIR : -EISDIR;
	if (dir && (rc = load(i, 0))) return rc;   /* (read again: the device would delete what is in it too) */
	pthread_mutex_lock(&U); rc = 0;
	if (N[i]->dead) rc = -ENOENT; else if (dir && N[i]->nkid) rc = -ENOTEMPTY; else if (N[i]->id && (rc = B->del(i)) == -ESTALE) { rc = relist(d); if (!rc) rc = N[i]->dead ? -ENOENT : B->del(i); if (rc == -ESTALE) rc = -EIO; }
	if (!rc) { win_drop(i); pthread_mutex_lock(&T); node_kill(i); pthread_mutex_unlock(&T); space_again(); }
	pthread_mutex_unlock(&U); return rc;
}
static void op_unlink(fuse_req_t r, fuse_ino_t p, const char *name) { fuse_reply_err(r, good(p) ? -gone(IX(p), name, 0) : ENOENT); }
static void op_rmdir(fuse_req_t r, fuse_ino_t p, const char *name) { fuse_reply_err(r, good(p) ? -gone(IX(p), name, 1) : ENOENT); }
/* (T held) the table's name and folder of i changed */
static int renamed(int i, int d, const char *name)
{
	char *s = strdup(name); if (!s) return -ENOMEM; node *n = N[i];
	if (d != n->parent && kid_add(d, i)) { free(s); return -ENOMEM; }
	unlink_hash(i); if (d != n->parent) { int o = n->parent; kid_del(o, i); }
	free(n->name); n->name = s; n->parent = d; link_hash(i); free(n->raw); n->raw = NULL; return 0;
}
static int do_rename(int d1, const char *n1, int d2, const char *n2, unsigned fl)
{
	if (d1 == 0 || d2 == 0) return -EACCES;
	if (!can_write) return -EROFS;
	if (fl & ~1u) return -EINVAL;   /* (only RENAME_NOREPLACE) */
	if (strlen(n2) > 250) return -ENAMETOOLONG;
	int rc = load(d1, FRESH_MISS); if (!rc) rc = load(d2, FRESH_MISS); if (rc) return rc;
	pthread_mutex_lock(&U); pthread_mutex_lock(&T); int i = find(d1, n1), o = find(d2, n2); pthread_mutex_unlock(&T);
	if (i < 0) rc = -ENOENT; else if (N[d2]->dead) rc = -ENOENT; else if (i == o) { pthread_mutex_unlock(&U); return 0; } else if (o >= 0 && (fl & 1)) rc = -EEXIST;
	else if (o >= 0 && N[o]->dir) rc = N[i]->dir ? -ENOTEMPTY : -EISDIR; else if (o >= 0 && N[i]->dir) rc = -ENOTDIR;
	for (int p = d2; !rc && p > 0; p = N[p]->parent) if (p == i) rc = -EINVAL;   /* (into itself) */
	if (rc) { pthread_mutex_unlock(&U); return rc; }
	if (!N[i]->id) {
		/* not on the phone yet: its name changed here, and sent now that it has its own */
		uint32_t over = 0; char *was = strdup(n1); int wasp = d1; if (!was) { pthread_mutex_unlock(&U); return -ENOMEM; }
		if (o >= 0) { over = N[o]->id; win_drop(o); }
		pthread_mutex_lock(&T); char hold[300]; if (o >= 0) { snprintf(hold, sizeof hold, "%.200s.rudolf-old%d", n2, o); renamed(o, d2, hold); } rc = renamed(i, d2, n2); pthread_mutex_unlock(&T);
		if (!rc && !waits(n2)) rc = commit(i, over);
		pthread_mutex_lock(&T);
		if (rc) { renamed(i, wasp, was); if (o >= 0) renamed(o, d2, n2); N[d2]->loaded = 0; }
		else { if (o >= 0) node_kill(o); if (N[i]->spool >= 0 && !N[i]->opens && !N[i]->dirty && N[i]->id) { close(N[i]->spool); N[i]->spool = -1; } }
		pthread_mutex_unlock(&T); free(was); pthread_mutex_unlock(&U); return rc;
	}
	if (d1 != d2) {
		if (o >= 0) rc = -EXDEV;   /* (over something elsewhere: copied, then deleted) */
		else if (strcmp(n1, n2) && (rc = B->rename(i, n2))) {}
		else if ((rc = B->move(i, d2)) && strcmp(n1, n2)) B->rename(i, n1);
	} else if (o >= 0) {
		/* over another file: that one out of the way first, deleted once this one has its name */
		char t[260]; snprintf(t, sizeof t, "%.230s.rudolf-old", n2);
		if (N[o]->id && (rc = B->rename(o, t))) {} else if ((rc = B->rename(i, n2))) { if (N[o]->id) B->rename(o, n2); } else if (N[o]->id) { pthread_mutex_lock(&T); free(N[o]->raw); N[o]->raw = strdup(t); pthread_mutex_unlock(&T); B->del(o); }   /* (its name there now) */
	} else rc = B->rename(i, n2);
	pthread_mutex_lock(&T); if (!rc) { if (o >= 0) node_kill(o); rc = renamed(i, d2, n2); } else N[d2]->loaded = 0; pthread_mutex_unlock(&T);
	pthread_mutex_unlock(&U); return rc;
}
static void op_rename(fuse_req_t r, fuse_ino_t p, const char *n, fuse_ino_t q, const char *m, unsigned fl) { fuse_reply_err(r, good(p) && good(q) ? -do_rename(IX(p), n, IX(q), m, fl) : ENOENT); }
static void op_setattr(fuse_req_t r, fuse_ino_t ino, struct stat *a, int set, struct fuse_file_info *fi)
{
	if (!good(ino)) { fuse_reply_err(r, ENOENT); return; }
	int i = IX(ino), rc = 0; struct stat st; pthread_mutex_lock(&T); attr(i, &st); pthread_mutex_unlock(&T);
	if (((set & FUSE_SET_ATTR_MODE) && (a->st_mode & 07777) != (st.st_mode & 07777)) || ((set & FUSE_SET_ATTR_UID) && a->st_uid != st.st_uid) || ((set & FUSE_SET_ATTR_GID) && a->st_gid != st.st_gid)) rc = -EPERM;
	if (!rc && (set & (FUSE_SET_ATTR_ATIME | FUSE_SET_ATTR_MTIME)) && !(set & (FUSE_SET_ATTR_MTIME_NOW | FUSE_SET_ATTR_SIZE))) rc = -EPERM;   /* (the phone gives its own date: said, not pretended) */
	if (!rc && (set & FUSE_SET_ATTR_SIZE)) {
		if (N[i]->dir) rc = -EISDIR;
		else {
			pthread_mutex_lock(&U); rc = writable(i, a->st_size == 0);
			if (!rc && a->st_size) { if (ftruncate(N[i]->spool, a->st_size)) rc = -errno; else N[i]->dirty = 1; }
			if (!rc && !fi && !N[i]->opens && !waits(N[i]->name)) { rc = commit(i, N[i]->id); pthread_mutex_lock(&T); if (!N[i]->opens && N[i]->id) { close(N[i]->spool); N[i]->spool = -1; N[i]->dirty = 0; } pthread_mutex_unlock(&T); }
			pthread_mutex_unlock(&U);
		}
	}
	pthread_mutex_lock(&T); attr(i, &st); pthread_mutex_unlock(&T);
	if (rc) fuse_reply_err(r, -rc); else fuse_reply_attr(r, &st, 1.0);
}
static void op_statfs(fuse_req_t r, fuse_ino_t ino)
{
	(void)ino; struct statvfs v; memset(&v, 0, sizeof v); pthread_mutex_lock(&T);
	v.f_bsize = v.f_frsize = 4096; v.f_blocks = tot_total / 4096; v.f_bfree = v.f_bavail = tot_free / 4096; v.f_namemax = 250; pthread_mutex_unlock(&T);
	fuse_reply_statfs(r, &v);
}
static const struct fuse_lowlevel_ops OPS = { .init = op_init, .lookup = op_lookup, .getattr = op_getattr, .setattr = op_setattr, .opendir = op_opendir, .readdir = op_readdir, .readdirplus = op_readdirplus,
	.releasedir = op_releasedir, .open = op_open, .read = op_read, .write = op_write, .flush = op_flush, .release = op_release, .fsync = op_fsync, .create = op_create, .mkdir = op_mkdir, .unlink = op_unlink,
	.rmdir = op_rmdir, .rename = op_rename, .statfs = op_statfs };

/* ---------------------------------------------------------------- the confinement */
#ifndef __NR_clone3
#define __NR_clone3 435
#endif
#ifndef __NR_rseq
#define __NR_rseq 334
#endif
#define SC_NR offsetof(struct seccomp_data, nr)
#define SC_ARG(i) (offsetof(struct seccomp_data, args) + 8 * (i))   /* (little-endian: the low 32 bits) */
static const int CALLS_OK[] = {
	__NR_read, __NR_write, __NR_readv, __NR_writev, __NR_pread64, __NR_pwrite64, __NR_lseek, __NR_close, __NR_fstat, __NR_newfstatat, __NR_statx,
	__NR_openat, __NR_readlinkat, __NR_getdents64, __NR_faccessat, __NR_faccessat2, __NR_statfs, __NR_fstatfs, __NR_ftruncate, __NR_fcntl, __NR_dup, __NR_dup3,
	__NR_brk, __NR_munmap, __NR_mremap, __NR_madvise, __NR_futex, __NR_set_robust_list, __NR_rseq, __NR_exit, __NR_exit_group, __NR_restart_syscall,
	__NR_rt_sigreturn, __NR_rt_sigprocmask, __NR_rt_sigaction, __NR_sigaltstack, __NR_clock_gettime, __NR_clock_getres, __NR_clock_nanosleep, __NR_nanosleep, __NR_gettimeofday,
	__NR_getrandom, __NR_gettid, __NR_getpid, __NR_getuid, __NR_geteuid, __NR_getgid, __NR_getegid, __NR_sched_yield, __NR_sched_getaffinity, __NR_uname, __NR_sysinfo,
	__NR_ppoll, __NR_epoll_create1, __NR_epoll_ctl, __NR_epoll_pwait, __NR_eventfd2, __NR_timerfd_create, __NR_timerfd_settime, __NR_pipe2,
	__NR_sendmsg, __NR_recvmsg, __NR_recvfrom, __NR_bind, __NR_setsockopt, __NR_getsockopt, __NR_getsockname,
#ifdef __NR_open   /* (x86-64's older names for the same) */
	__NR_open, __NR_stat, __NR_lstat, __NR_access, __NR_readlink, __NR_poll, __NR_epoll_wait, __NR_dup2, __NR_pipe, __NR_time,
#endif
#ifdef PHONEFS_TEST   /* (the host test's stand-in devices are folders: what changes them) */
	__NR_unlinkat, __NR_mkdirat, __NR_renameat2,
#ifdef __NR_unlink
	__NR_unlink, __NR_mkdir, __NR_rmdir, __NR_rename,
#endif
#endif
};
static int seccomp_install(void)
{
	struct sock_filter p[260]; int k = 0;
	const uint32_t NO = SECCOMP_RET_ERRNO | (EPERM & SECCOMP_RET_DATA);
#define ST(c, v) (p[k++] = (struct sock_filter)BPF_STMT(c, v))
#define JMP(op, v, t, f) (p[k++] = (struct sock_filter)BPF_JUMP(BPF_JMP | (op) | BPF_K, v, t, f))
#define RET(v) ST(BPF_RET | BPF_K, v)
#define LD(o) ST(BPF_LD | BPF_W | BPF_ABS, o)
	LD(offsetof(struct seccomp_data, arch)); JMP(BPF_JEQ, CF_ARCH, 1, 0); RET(SECCOMP_RET_KILL_PROCESS);
	LD(SC_NR);
#ifdef __x86_64__
	JMP(BPF_JGE, CF_X32_BIT, 0, 1); RET(NO);
#endif
	for (size_t i = 0; i < sizeof CALLS_OK / sizeof *CALLS_OK; i++) { JMP(BPF_JEQ, (uint32_t)CALLS_OK[i], 0, 1); RET(SECCOMP_RET_ALLOW); }
	/* a thread, never a process (clone3: the filter before this one) */
	JMP(BPF_JEQ, __NR_clone3, 0, 1); RET(SECCOMP_RET_ALLOW);
	JMP(BPF_JEQ, __NR_clone, 0, 4); LD(SC_ARG(0)); JMP(BPF_JSET, 0x00010000u /* CLONE_THREAD */, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	/* memory: never executable */
	JMP(BPF_JEQ, __NR_mmap, 1, 0); JMP(BPF_JEQ, __NR_mprotect, 0, 4); LD(SC_ARG(2)); JMP(BPF_JSET, PROT_EXEC, 0, 1); RET(NO); RET(SECCOMP_RET_ALLOW);
	/* ioctl: a USB device's only ('U': usbdevice_fs.h); which device: Landlock and who owns its node */
	JMP(BPF_JEQ, __NR_ioctl, 0, 5); LD(SC_ARG(1)); ST(BPF_ALU | BPF_AND | BPF_K, 0xff00u); JMP(BPF_JEQ, 0x5500u, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	/* a socket: only the kernel's device messages (libusb's hot-plug listener, which it cannot start without) */
	JMP(BPF_JEQ, __NR_socket, 0, 6); LD(SC_ARG(0)); JMP(BPF_JEQ, AF_NETLINK, 0, 3); LD(SC_ARG(2)); JMP(BPF_JEQ, NETLINK_KOBJECT_UEVENT, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	/* prctl: a thread's name */
	JMP(BPF_JEQ, __NR_prctl, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, PR_SET_NAME, 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	/* a signal: to itself (a thread cancelled at the end, abort) */
	JMP(BPF_JEQ, __NR_tgkill, 0, 4); LD(SC_ARG(0)); JMP(BPF_JEQ, (uint32_t)getpid(), 0, 1); RET(SECCOMP_RET_ALLOW); RET(NO);
	RET(NO);
#undef ST
#undef JMP
#undef RET
#undef LD
	/* clone3's arguments cannot be read by a filter: it is "not there", and glibc uses clone. In a filter of its own, put on without the
	   log: every start would otherwise write a refusal that is none */
	struct sock_filter c3[] = { BPF_STMT(BPF_LD | BPF_W | BPF_ABS, SC_NR), BPF_JUMP(BPF_JMP | BPF_JEQ | BPF_K, __NR_clone3, 0, 1), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ERRNO | ENOSYS), BPF_STMT(BPF_RET | BPF_K, SECCOMP_RET_ALLOW) };
	struct sock_fprog f3 = { sizeof c3 / sizeof *c3, c3 }; if (syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &f3)) return -1;
	struct sock_fprog fp = { (unsigned short)k, p };
	if (!syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, SECCOMP_FILTER_FLAG_LOG, &fp)) return 0;
	return syscall(SYS_seccomp, SECCOMP_SET_MODE_FILTER, 0, &fp) ? -1 : 0;
}
static void confine(void)
{
	struct rlimit z = { 0, 0 }, mem = { 1536ULL << 20, 1536ULL << 20 }, files = { 256, 256 };
	setrlimit(RLIMIT_CORE, &z); setrlimit(RLIMIT_AS, &mem); setrlimit(RLIMIT_NOFILE, &files);
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("could not confine itself (no_new_privs: %s)", strerror(errno));
#ifndef PHONEFS_TEST
	if (!geteuid()) die("refusing to talk to a phone as root (the drives helper starts it as phonefs)");
#endif
	cf_caps_bound(0); cf_caps(0);
	struct cf_rule R[8] = { { "/sys", CF_R }, { "/dev/bus/usb", CF_FS_READ_DIR }, { usb_node, CF_FS_READ_FILE | CF_FS_WRITE_FILE | CF_FS_IOCTL_DEV } }; int n = 3;
	if (*drv) { R[n++] = (struct cf_rule){ drv, CF_R }; R[n++] = (struct cf_rule){ iod, CF_R }; }
#ifdef PHONEFS_TEST
	if (getenv("RUDOLF_PHONEFS_DIR")) R[n++] = (struct cf_rule){ getenv("RUDOLF_PHONEFS_DIR"), CF_W };   /* (the host test's stand-in device: a folder) */
#endif
	int ll = cf_landlock(R, n, "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL);
	if (ll < 0) die("could not confine itself (Landlock: %s)", strerror(errno));
	if (ll == 1) fprintf(stderr, "phonefs: this kernel has no Landlock: confined by seccomp alone\n");
	if (seccomp_install()) die("could not confine itself (seccomp: %s)", strerror(errno));
}
static int confine_test(void)
{
#define TRY(what, expr) do { errno = 0; long v_ = (long)(expr); printf("%s: %s\n", what, v_ < 0 ? strerror(errno) : "ALLOWED"); } while (0)
	TRY("open /etc/passwd", open("/etc/passwd", O_RDONLY)); TRY("open /persist", open("/persist", O_RDONLY | O_DIRECTORY)); TRY("open /home", open("/home", O_RDONLY | O_DIRECTORY));
	TRY("make a file in /tmp", open("/tmp/phonefs-try", O_RDWR | O_CREAT, 0600)); TRY("open /proc/1/environ", open("/proc/1/environ", O_RDONLY)); TRY("write in /sys", open("/sys/kernel/uevent_seqnum", O_WRONLY));
	TRY("internet socket", socket(AF_INET, SOCK_STREAM, 0)); TRY("unix socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("exec", execve("/bin/true", (char *[]){ "true", NULL }, NULL));
	TRY("signal init", kill(1, 0)); TRY("executable memory", mmap(NULL, 4096, PROT_READ | PROT_WRITE | PROT_EXEC, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0) == MAP_FAILED ? -1 : 0);
	TRY("terminal ioctl", ioctl(0, 0x5401, NULL)); TRY("ptrace", syscall(SYS_ptrace, 0, 0, 0, 0)); TRY("mount", syscall(SYS_mount, "a", "/mnt", "tmpfs", 0, NULL));
	fflush(stdout); return 0;
}

/* ---------------------------------------------------------------- */
static int BUS, DEV; static int failed;
/* opens the device, waits for "Allow" on the phone, then looks at its storages now and again (a card put in or taken out) */
static void *watcher(void *a)
{
	(void)a; char why[300] = ""; say("opening", NULL);
	pthread_mutex_lock(&U); int rc = B->open(BUS, DEV, why, sizeof why); pthread_mutex_unlock(&U);
	if (rc) { failed = 1; say("failed", why); fuse_session_exit(SE); syscall(SYS_tgkill, getpid(), getpid(), SIGTERM); return NULL; }
	for (int t = 0; !quitting; t++) {
		if (!ready || t % 15 == 0) {
			pthread_mutex_lock(&U); items L = { 0 }; int n = B->storages(&L);
			if (B == &BPTP && n && ready) {}   /* (a camera's numbers are made here: its storages are not read again) */
			else if (n > 0) merge(0, &L);
			items_free(&L); pthread_mutex_unlock(&U);
			if (n > 0) ready = 1;
			say(ready ? "ready" : "allow", NULL);
		}
		struct timespec w = { 2, 0 }; nanosleep(&w, NULL);
	}
	return NULL;
}
static void on_term(int s) { (void)s; quitting = 1; if (SE) fuse_session_exit(SE); }

int main(int argc, char **argv)
{
	if (argc != 4 || (strcmp(argv[1], "mtp") && strcmp(argv[1], "ptp") && strcmp(argv[1], "confine-test"))) { fprintf(stderr, "usage: rudolf-phonefs mtp|ptp|confine-test BUS DEV (started by the drives helper)\n"); return 2; }
	BUS = atoi(argv[2]); DEV = atoi(argv[3]); if (BUS < 1 || BUS > 999 || DEV < 1 || DEV > 999) return 2;
	snprintf(usb_node, sizeof usb_node, "/dev/bus/usb/%03d/%03d", BUS, DEV);
	umask(077); signal(SIGPIPE, SIG_IGN); setlocale(LC_CTYPE, "C.UTF-8");   /* (file names are UTF-8: libgphoto2 asks the locale) */
	/* what is loaded on demand, loaded now: nothing can be opened after confine() */
	if (!dlopen("libgcc_s.so.1", RTLD_NOW | RTLD_GLOBAL)) {}   /* (a thread's cancelling) */
	iconv_t i1 = iconv_open("UTF-16LE", "UTF-8"), i2 = iconv_open("UTF-8", "UTF-16LE"), i3 = iconv_open("UCS-2LE", "UTF-8"), i4 = iconv_open("UTF-8", "UCS-2LE"); (void)i3; (void)i4;   /* (kept open, so they stay loaded) */
	if (i1 == (iconv_t)-1 || i2 == (iconv_t)-1) die("no UTF-16 (glibc's gconv)");
	if (!strcmp(argv[1], "confine-test")) { printf("uid %u gid %u groups %d landlock %d\n", getuid(), getgid(), getgroups(0, NULL), cf_landlock_abi()); confine(); return confine_test(); }
	B = !strcmp(argv[1], "ptp") ? &BPTP : &BMTP;
	if (B == &BPTP) ptp_load(); else LIBMTP_Init();
	/* who the folder belongs to, from the helper ("O UID GID") */
	char b[64]; int fd, nf = 0; ssize_t n = rr_recv(CTL_FD, b, sizeof b - 1, &fd, &nf, 0); unsigned u = 0, g = 0; if (n > 0) b[n] = 0; else b[0] = 0;
	if (sscanf(b, "O %u %u", &u, &g) != 2 || u < 1000 || g < 1000) die("started without its helper");
	OWN = u; OWNG = g; T0 = time(NULL);
	for (int i = 0; i < NH; i++) H[i] = -1;
	for (int i = 0; i < NWIN; i++) W[i].i = -1;
	if (node_new(-1, "") != 0) die("out of memory");
	N[0]->dir = 1; N[0]->id = 1; N[0]->loaded = 1;
	confine();

	char *av[] = { "rudolf-phonefs", NULL }; struct fuse_args args = FUSE_ARGS_INIT(1, av);
	if (!(SE = fuse_session_new(&args, &OPS, sizeof OPS, NULL)) || fuse_session_mount(SE, "/dev/fd/3")) die("the folder could not be served");
	sigset_t s, old; sigemptyset(&s); sigaddset(&s, SIGTERM); pthread_sigmask(SIG_BLOCK, &s, &old);
	pthread_t w; if (pthread_create(&w, NULL, watcher, NULL)) die("no thread");
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = on_term; sigaction(SIGTERM, &sa, NULL);
	pthread_sigmask(SIG_SETMASK, &old, NULL);
	struct fuse_loop_config *lc = fuse_loop_cfg_create(); fuse_loop_cfg_set_clone_fd(lc, 0); fuse_loop_cfg_set_idle_threads(lc, 3); fuse_loop_cfg_set_max_threads(lc, 8);
	fuse_session_loop_mt(SE, lc); quitting = 1;
	/* the device let go of as it should be (the helper stops this program if it takes too long) */
	pthread_mutex_lock(&U); if (!failed) B->close(); pthread_mutex_unlock(&U);
	_exit(failed ? 3 : 0);
}
