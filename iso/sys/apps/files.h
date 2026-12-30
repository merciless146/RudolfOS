/* rudolf-files' own parts share these (files.c, files_group.c): an entry of a folder, and what puts a folder's entries into groups. GPL-2.0-or-later. */
#ifndef FILES_H
#define FILES_H
#include <glib.h>
typedef GPtrArray Path;   /* a place, as its parts (char *): "C:", "USERS", "ANN", ... */
typedef struct { char *n, *v; const char *type, *icon; int d, kids, disk; double s, m; char *low, *sub; Path *at; } Ent;   /* m: when it was changed, as the disk has it (ms; 0: not known); n: the name as it is (in Recent, the whole path: two may have one name); v: as it is shown (n when the same); kids: how many are in a folder, -1 not asked yet; at, sub: in Recent, where it is, and its folder as it is shown */
/* the groups (1.6.5 Part 18, item 6 a; xgroup165.js). s: the place of its first row among those listed; n: how many are in it; shut: folded, none of them listed */
typedef struct { char *id, *name; int s, n, shut; } Grp;
enum { GR_NONE, GR_TYPE, GR_DATE, GR_SIZE, GR_ALL };
const char *gr_key(int by);     /* as the page keeps it: "", "type", "date", "size" */
const char *gr_label(int by);   /* "No groups", "Type"... */
int gr_of(const char *key);     /* (what is not known: none) */
/* E's entries, in their order, put into their groups: those listed (not E's own references), the groups to *G. SK, SD: the folder's order (SORTS' place) and
   its direction; FF: folders first; FOLDED: the folded groups' ids, one of them opened when something chosen (SEL, by name) is in it: *OPENED then 1; NOW: seconds */
GPtrArray *gr_make(GPtrArray *e, int by, int sk, int sd, int ff, GHashTable *folded, GHashTable *sel, time_t now, GPtrArray **g, int *opened);
#endif
