/* 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): a spinning disk for QEMU, for what cannot be measured on a runner's SSD. An NBD server over a
 * file: the bytes are the file's, the time each request takes is a disk's own: the head's way there, the platter's turn, the bytes under
 * the head, a buffer that reads on, a write cache, and the disk choosing the nearest of the requests it holds (NCQ), as a real one does.
 * Tests only, never part of a release (sb/disk165_q.py).
 *   slowdisk165 FILE SOCKET [CONTROL]   CONTROL, a file: "fast" in it, no waiting (starting the system), anything else, a disk
 *                                       (a computer's 7200 rpm disk: 1 to 15 ms of the head's way, 8.5 on average; 120 MB/s; 32 MB of cache)
 *   FILE's length stands for the whole disk: its two ends are as far apart as a real one's.
 *   gcc -O2 -Wall -pthread -o slowdisk165 slowdisk165.c -lm                                             GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <endian.h>
#include <fcntl.h>
#include <math.h>
#include <pthread.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <time.h>
#include <unistd.h>

#define RATE 120e3            /* bytes a ms under the head */
#define TURN (60000. / 7200)  /* ms a turn */
#define CACHE (32 << 20)      /* written data the disk holds */
#define AHEAD (8 << 20)       /* what it reads on by itself */
#define BUS 300e3             /* bytes a ms over the cable */
enum { READ = 0, WRITE = 1, DISC = 2, FLUSH = 3 };
typedef struct req { struct req *next; int type, fua, cached; char h[8]; uint64_t off, len, no; double came; char *buf; } req;
static req *Q; static uint64_t NO, DIRTY; static int FD, C = -1, FAST, GONE; static double SIZE;
static double HEAD_AT, HEAD_T; static int LAST_READ;   /* where the head is, since when; its last work a read: it reads on */
static pthread_mutex_t L = PTHREAD_MUTEX_INITIALIZER; static pthread_cond_t MORE = PTHREAD_COND_INITIALIZER;

static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e3 + t.tv_nsec / 1e6; }
static void until(double ms) { struct timespec t = { (time_t)(ms / 1e3), (long)(fmod(ms, 1e3) * 1e6) }; while (clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &t, NULL)) ; }
static int all(int wr, void *p, size_t n) { char *b = p; while (n) { ssize_t k = wr ? send(C, b, n, MSG_NOSIGNAL) : recv(C, b, n, 0); if (k <= 0) return -1; b += k; n -= k; } return 0; }
static void put32(char *p, uint32_t v) { v = htobe32(v); memcpy(p, &v, 4); }
static void put64(char *p, uint64_t v) { v = htobe64(v); memcpy(p, &v, 8); }
static uint64_t get64(const char *p) { uint64_t v; memcpy(&v, p, 8); return be64toh(v); }
static uint32_t get32(const char *p) { uint32_t v; memcpy(&v, p, 4); return be32toh(v); }

/* when a request would be done, were it begun at t */
static double done_at(const req *r, double t)
{
	double off = r->off, bytes = r->len / RATE;
	if (t - HEAD_T < 2) t = fmax(HEAD_T, fmin(t, r->came));   /* (it was here before the last one ended: begun there and then, not when this program woke) */
	if (r->type == READ && LAST_READ && off >= HEAD_AT - (2 << 20) && off <= HEAD_AT + fmin((t - HEAD_T) * RATE, AHEAD)) {   /* read on already, or being read */
		double there = HEAD_T + (off + r->len - HEAD_AT) / RATE; return fmax(t + r->len / BUS, there); }
	double d = fabs(off - HEAD_AT) / SIZE, at = d < 1e-9 ? t : t + 1 + 14 * sqrt(d);   /* (over a disk's length: 8.5 ms on average) */
	double w = off / (RATE * TURN) - at / TURN; w -= floor(w); if (w > .995) w = 0;     /* the turn until it is under the head */
	return at + w * TURN + bytes;
}
static void reply(req *r) { char h[16]; put32(h, 0x67446698); put32(h + 4, 0); memcpy(h + 8, r->h, 8); if (all(1, h, 16) || (r->type == READ && all(1, r->buf, r->len))) GONE = 1; }
static void drop(req *r) { req **p = &Q; while (*p != r) p = &(*p)->next; *p = r->next; free(r->buf); free(r); }

/* the disk itself: one arm; everything is answered from here, in the order the disk ends it */
static void *disk(void *a)
{
	(void)a; pthread_mutex_lock(&L);
	for (;;) {
		if (GONE) break;
		double t = now(); int again = 0;
		for (req *r = Q, *n; r; r = n) { n = r->next;   /* a write goes into the cache while there is room; a flush waits for what came before it */
			if (r->type == WRITE && !r->cached && !r->fua && (FAST || DIRTY + r->len <= CACHE)) { r->cached = 1; DIRTY += r->len; reply(r); again = 1; }
			if (r->type == FLUSH) { int wait = 0; for (req *o = Q; o; o = o->next) if (o->type == WRITE && o->no < r->no) wait = 1; if (!wait) { reply(r); drop(r); again = 1; } } }
		req *b = NULL; double best = 1e300, end = 0;
		for (req *r = Q; r; r = r->next) if (r->type != FLUSH) {
			double e = done_at(r, t), cost = e - t - (t - r->came) / 40;    /* (the nearest; what waited long comes before it) */
			if (r->cached) { int hurry = DIRTY > CACHE / 2; for (req *o = Q; o && !hurry; o = o->next) if (o->type == FLUSH) hurry = 1; if (!hurry) cost += 4; }   /* (its own writing can wait a little) */
			if (cost < best) { best = cost; b = r; end = e; } }
		if (!b) { if (!again) pthread_cond_wait(&MORE, &L); continue; }
		if (!FAST) { pthread_mutex_unlock(&L); until(end); pthread_mutex_lock(&L); }
		if (!(b->type == READ && LAST_READ && b->off >= HEAD_AT - (2 << 20) && b->off + b->len <= HEAD_AT)) {   /* (from the buffer: the head stays) */
			HEAD_AT = b->off + b->len; HEAD_T = FAST ? now() : end; }
		LAST_READ = b->type == READ;
		if (b->cached) DIRTY -= b->len; else reply(b);
		drop(b);
	}
	pthread_mutex_unlock(&L); return NULL;
}
static void *watch(void *f) { for (;;) { char b[8] = ""; int d = open(f, O_RDONLY); if (d >= 0) { if (read(d, b, 4) < 0) b[0] = 0; close(d); } FAST = !strncmp(b, "fast", 4); usleep(200000); } return NULL; }

static int hello(uint64_t size)
{
	char b[1024]; memcpy(b, "NBDMAGICIHAVEOPT", 16); b[16] = 0; b[17] = 3; if (all(1, b, 18) || all(0, b, 4)) return -1;
	int nozero = get32(b) & 2; uint16_t fl = htobe16(1 | 4 | 8);   /* (flags; flush; FUA) */
	for (;;) {
		if (all(0, b, 16)) return -1;
		uint32_t opt = get32(b + 8), n = get32(b + 12); char d[4096]; if (n > sizeof d || all(0, d, n)) return -1;
		if (opt == 1) { put64(b, size); memcpy(b + 8, &fl, 2); memset(b + 10, 0, 124); return all(1, b, nozero ? 10 : 134); }
		char h[20]; put64(h, 0x3e889045565a9ULL); put32(h + 8, opt); put32(h + 16, 0);
		if (opt == 7 || opt == 6) {
			put32(h + 12, 3); put32(h + 16, 12); b[0] = b[1] = 0; put64(b + 2, size); memcpy(b + 10, &fl, 2); if (all(1, h, 20) || all(1, b, 12)) return -1;
			put32(h + 12, 1); put32(h + 16, 0); if (all(1, h, 20)) return -1; if (opt == 7) return 0; continue; }
		put32(h + 12, opt == 2 ? 1 : 0x80000001u); if (all(1, h, 20)) return -1;
		if (opt == 2) return -1;
	}
}
int main(int argc, char **argv)
{
	struct stat st; pthread_t t; if (argc < 3 || (FD = open(argv[1], O_RDWR)) < 0 || fstat(FD, &st)) { fprintf(stderr, "slowdisk165 FILE SOCKET [CONTROL]\n"); return 2; }
	SIZE = st.st_size; signal(SIGPIPE, SIG_IGN);
	struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", argv[2]); unlink(argv[2]);
	int s = socket(AF_UNIX, SOCK_STREAM, 0); if (bind(s, (void *)&a, sizeof a) || listen(s, 4)) { perror(argv[2]); return 2; }
	if (argc > 3) pthread_create(&t, NULL, watch, argv[3]);
	for (;;) {
		C = accept(s, NULL, NULL); if (C < 0) return 1;
		if (hello(st.st_size)) { close(C); continue; }
		GONE = 0; DIRTY = 0; pthread_create(&t, NULL, disk, NULL);
		for (;;) {
			char h[28]; if (all(0, h, 28) || get32(h) != 0x25609513) break;
			req *r = calloc(1, sizeof *r); r->type = (uint8_t)h[7]; r->fua = h[5] & 1; memcpy(r->h, h + 8, 8); r->off = get64(h + 16); r->len = get32(h + 24);
			if (r->type == DISC || r->type > FLUSH || r->len > (64 << 20)) { free(r); break; }
			if (r->type == READ) { r->buf = malloc(r->len); if (pread(FD, r->buf, r->len, r->off) != (ssize_t)r->len) memset(r->buf, 0, r->len); }
			if (r->type == WRITE) { char *b = malloc(r->len); if (all(0, b, r->len) || pwrite(FD, b, r->len, r->off) != (ssize_t)r->len) { free(b); free(r); break; } free(b); }
			pthread_mutex_lock(&L); r->came = now(); r->no = ++NO; r->next = Q; Q = r; pthread_cond_signal(&MORE); pthread_mutex_unlock(&L);
		}
		pthread_mutex_lock(&L); GONE = 1; pthread_cond_signal(&MORE); pthread_mutex_unlock(&L); pthread_join(t, NULL); while (Q) drop(Q); close(C);
	}
}
