/* rudolf-files' own parts share these (files.c, files_group.c, files_disk.c, files_addr.c, files_find.c, files_name.c): an entry of a folder, and what puts a folder's entries into groups. GPL-2.0-or-later. */
#ifndef FILES_H
#define FILES_H
#include <time.h>
#include <glib.h>
typedef GPtrArray Path;   /* a place, as its parts (char *): "C:", "USERS", "ANN", ... */
typedef struct { char *n, *v; const char *type, *icon; int d, kids, disk; double s, m; char *low, *sub; Path *at; int hid, bad; const char *mark; char *to; int far; char *in; } Ent;   /* m: when it was changed, as the disk has it (ms; 0: not known); n: the name as it is (in Recent, the whole path: two may have one name); v: as it is shown (n when the same); kids: how many are in a folder, -1 not asked yet; at, sub: in Recent, where it is, and its folder as it is shown;
   hid: it is in the list because hidden files are shown (Part 18, item 1); bad: why it is not to be opened (BAD_); mark: what is written after its name (" 🔒"), NULL: nothing; to: where a link leads, on the disk;
   far: what a search found that is no file of the home's own paths: at: the folder it is in, or itself, as a place; in: what to choose there (FAR_HID), or the drive (FAR_DRV) */
enum { FAR_NO, FAR_HID, FAR_DRV };
enum { BAD_NO, BAD_SECRET, BAD_LINK, BAD_READ };
/* the groups (1.6.5 Part 18, item 6 a; xgroup165.js). s: the place of its first row among those listed; n: how many are in it; shut: folded, none of them listed */
typedef struct { char *id, *name; int s, n, shut; } Grp;
enum { GR_NONE, GR_TYPE, GR_DATE, GR_SIZE, GR_ALL };
const char *gr_key(int by);     /* as the page keeps it: "", "type", "date", "size" */
const char *gr_label(int by);   /* "No groups", "Type"... */
int gr_of(const char *key);     /* (what is not known: none) */
/* E's entries, in their order, put into their groups: those listed (not E's own references), the groups to *G. SK, SD: the folder's order (SORTS' place) and
   its direction; FF: folders first; FOLDED: the folded groups' ids, one of them opened when something chosen (SEL, by name) is in it: *OPENED then 1; NOW: seconds */
GPtrArray *gr_make(GPtrArray *e, int by, int sk, int sd, int ff, GHashTable *folded, GHashTable *sel, time_t now, GPtrArray **g, int *opened);
/* what rudolfd lists, read as it comes (files_disk.c): an item, and what is said once of them all (free: -1, not said) */
typedef struct { const char *n, *bad, *to; int d; double s, m; } LItem;
typedef struct { int more; double total, free; } LLast;
typedef void (*ListFn)(const LItem *i, void *x);
int list_json(const char *t, size_t n, ListFn cb, void *x, LLast *last);
/* a place known by where it is on the disk: a hidden folder of the home, or what a link leads to outside of it (one that can only be looked at) */
int is_disk(Path *p);
int is_hidp(Path *p);
int is_typed(Path *p);                               /* one whose address was typed, /usr/share */
Path *disk_new(int hidden, Path *from, const char *root, const char *label);   /* (hidden: 1 a hidden folder, 0 what a link leads to, 2 an address that was typed; from: the folder of the home it was opened from; add the folders below ROOT to it) */
Path *disk_from(Path *p);
char *disk_at(Path *p);                              /* where it is on the disk */
const char *disk_base(const char *at);               /* the last name of a path on the disk */
int disk_in(const char *at, const char *root);       /* AT is ROOT or below it */
char *name_key(const char *s);                       /* a name as strcmp puts it into the order names have there (the page's localeCompare) */
/* an address as it was typed (files_addr.c). AD_PATH: P, a path of the home's, its names as they were typed; AD_DISK: a place on the disk; AD_HID: a hidden folder HID (and those under
   it) in P (NULL: in the folder shown); AD_NET: a share's */
enum { AD_PATH, AD_DISK, AD_HID, AD_NET };
typedef struct { int kind; Path *p; GPtrArray *hid; char *disk; } Addr;
char *addr_clean(const char *t);
int addr_read(const char *t, const char *me, int oldc, int hidden, int homed, int usered, Addr *o);   /* (T: cleaned; the kind) */
void addr_free(Addr *a);
int addr_fit(const char *n, const char *typed, const char *up);
/* a text of the page's in the account's language with its {letters} filled in (the page's xlT): K, the letters; then as many strings. An {x} that is not among them stays (files_group.c) */
char *words(const char *en, const char *k, ...) G_GNUC_NULL_TERMINATED;
/* a search (files_find.c). LOW: what was typed, by find_low; TYPE, WHEN: places in the page's two lists; an item of a folder that is gone through */
char *find_low(const char *s);
int find_name(const char *name, const char *low);
double find_since(int when, time_t now);
int find_pass(int type, double since, const char *name, int d, double m);
typedef struct { char *n; int d, own, k, len, at; double s, m; } FItem;   /* own: which of the desktop's own folders it is, from 1 (0: none); the others: find_order's */
void find_order(GPtrArray *l, int how);
void fitem_free(gpointer p);
/* the names of what is made or renamed (files_name.c), by the page's rules */
char *name_next(const char *base, int k);            /* the K-th name tried for a new one: BASE, "BASE - Copy", "BASE - Copy 2"... */
int name_ok(const char *n);
char *name_safe(const char *n);
char *name_gate(const char *n, int unk, int gb, int flash);   /* why a file may not have that name, or NULL */
#endif
