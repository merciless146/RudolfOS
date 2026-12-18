/* (included by rudolfd.c after rudolfd-fsuser.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20,
 * item 3): a file's or a folder's permissions, for File Explorer's Properties
 *
 *   GET  fs/perm?path=P[&grant=G]   {"ok":true,"path":P,"dir","link","perms":true,"mode":"0644","owner":{"uid","user","account"},
 *                                   "group":{"gid","group","account"},"mine","you":{"read","write","run"},"change":"own"|"admin"|"no",
 *                                   "why","owners":[...],"groups":[...]}
 *                                   perms false: the drive has none of its own (FAT, exFAT, NTFS, a network share), or it is a link ("why").
 *                                   change: own: the account may (its own file); admin: after the administrator prompt; no: "why".
 *                                   owners: whom an administrator may give it to; groups: {"group","account","own"}, "own" true: one the
 *                                   account may give its own file to without the prompt
 *   POST fs/perm?path=P             body {"mode":"0640","group":NAME,"owner":NAME} (one of them or more) and, for what needs an
 *                                   administrator, "n" and "p", its name and password (or "fp:" and a finger's answer). Answers as the
 *                                   GET does, as it is afterwards. Without the administrator's answer 403 {"ok":false,"error",
 *                                   "prompt":"admin"}: the page asks and sends it again
 *
 * The account's own files: changed by the child that became the account's user (rudolfd-fsuser.inc), so the kernel decides. Anything
 * else (another's or root's file, another owner, a group the account is not in) after an administrator's name and password, checked
 * here each time (desk_admin_check: its lockout and log). An account signed in may have an administrator type them; Guest and
 * nobody signed in change nothing (every Guest is the same Linux user).
 *
 * What root does then, and no more: the child, still the account's user, opens the file (O_PATH, the last name never followed),
 * checks where it really is (fsu_fd_ok: the places, the never-shown ones by name and by device and inode) and hands over that
 * descriptor (as rudolfd-drop.inc does). Root changes that one open file and never a path, so nothing swapped in meanwhile is
 * reached. A file with a second name (a hard link) is left alone: its other name may be in a place never shown.
 *
 * Only where File Explorer may write: never /usr, /etc, /opt, Debian's or the apps' folders, nor another account's folder (read
 * only, whoever asks), nor the folders Rudolf OS sets up itself (the home, the shared folders, /media). Only read, write and run
 * for the owner, the group and everyone: no set-user, set-group or sticky bit can be given; a folder keeps those it has, a changed
 * file loses them. The owner and the group: an account of this computer or the desktop's own user, never root or a device group. */
#include <sys/vfs.h>
typedef struct { unsigned uid, gid; char user[32], acct[80]; } fsp_who_t;   /* (gid: its own group's, looked up by name; -1: none) */
static fsp_who_t fsp_W[AU_MAX + 1]; static int fsp_nW;   /* (the users a file may be given to: the accounts' and the desktop's) */
static fsu_di_t fsp_F[FSU_MAXR]; static int fsp_nF;       /* (the folders Rudolf OS sets up, by device and inode) */
enum { FSP_OWN = 0, FSP_ADMIN = 1, FSP_NO = 2 };
typedef struct {
	int fd; struct stat st; int perms, change; const char *why;   /* (the file as it is, and who may change it) */
} fsp_t;
typedef struct { int has_mode, has_uid, has_gid; mode_t mode; uid_t uid; gid_t gid; } fsp_want_t;

/* as root, before the child: what it may not be able to read itself */
static void fsp_setup(void)
{
	fsp_nW = fsp_nF = 0;
	struct passwd *pw = getpwnam("rudolf"); fsp_who_t *w = &fsp_W[fsp_nW++];
	memset(w, 0, sizeof *w); w->uid = pw ? pw->pw_uid : (unsigned)home_uid; snprintf(w->user, sizeof w->user, "rudolf");
	if (au_on) {
		static au_ent e[AU_MAX]; int n = au_read(e, AU_MAX);
		for (int i = 0; i < n; i++) { if (e[i].retired) continue; w = &fsp_W[fsp_nW++]; memset(w, 0, sizeof *w); w->uid = e[i].uid; au_name(w->uid, w->user, sizeof w->user); snprintf(w->acct, sizeof w->acct, "%.79s", e[i].id); }
	}
	/* (1.6.4, the review of #1330: each one's group by its name, never taken to be its user's number) */
	for (int i = 0; i < fsp_nW; i++) { struct group *gr = getgrnam(fsp_W[i].user); fsp_W[i].gid = gr ? (unsigned)gr->gr_gid : (unsigned)-1; }
	for (int i = 0; i < fsu.nr; i++) if (fsu.r[i].lvl == FSU_RW && !fsu_under(fsu.r[i].p, SHARES_DIR)) fsu_di_add(fsp_F, &fsp_nF, FSU_MAXR, fsu.r[i].p);
}
static const fsp_who_t *fsp_uid(unsigned uid) { for (int i = 0; i < fsp_nW; i++) if (fsp_W[i].uid == uid) return &fsp_W[i]; return NULL; }
static const fsp_who_t *fsp_gid(unsigned gid) { for (int i = 0; gid != (unsigned)-1 && i < fsp_nW; i++) if (fsp_W[i].gid == gid) return &fsp_W[i]; return NULL; }
static const fsp_who_t *fsp_user(const char *n) { for (int i = 0; n && i < fsp_nW; i++) if (!strcmp(fsp_W[i].user, n)) return &fsp_W[i]; return NULL; }
static int fsp_in_group(gid_t g) { if (g == fsu.gid) return 1; for (int i = 0; i < fsu.ng; i++) if (fsu.g[i] == g) return 1; return 0; }

/* the file systems that keep an owner, a group and a mode for each file; NULL, or why this one has none */
static const char *fsp_fs(int fd, int *ro)
{
	struct statfs s; *ro = 0; if (fstatfs(fd, &s)) return "this drive's permissions cannot be read";
	*ro = (s.f_flags & 1 /* ST_RDONLY */) != 0;
	if (fsu_phone_fd(&s, fd)) return "a phone tells nothing of its files' permissions: everything on it opens for the account it was opened for";   /* (item 6) */
	if (fsu_cloud_fd(&s, fd)) return "a cloud keeps who may see its files on its own server: they are shared there, on its website";   /* (item 8) */
	switch ((unsigned long)s.f_type & 0xffffffffUL) {
	case 0xEF53UL: case 0x9123683EUL: case 0x58465342UL: case 0xF2F52010UL: case 0xCA451A4EUL: case 0x3153464AUL:   /* ext2-4, btrfs, xfs, f2fs, bcachefs, jfs */
	case 0x482BUL: case 0x01021994UL: case 0x858458F6UL: case 0x794C7630UL: case 0x73717368UL: case 0xE0F5E1E2UL: return NULL;   /* HFS+, tmpfs, ramfs, overlay, squashfs, erofs */
	case 0xFF534D42UL: case 0xFE534D42UL: case 0x6969UL: case 0x517BUL: case 0x01021997UL: return "a network share keeps its permissions on the computer it is on: they are changed there";   /* cifs, smb2, nfs, smb, 9p */
	}
	return "this drive has no permissions of its own (FAT, exFAT and NTFS have none): everything on it opens for the account it was opened for";
}
/* in the child (the account's user): PATH opened, never followed, and checked; 0, or answered */
static int fsp_open(struct req *r, const char *path, int set, fsp_t *f)
{
	memset(f, 0, sizeof *f); f->fd = -1; f->change = FSP_NO;
	if (!path || strstr(path, ".rudolf-tmp") || !fsu_lex(path) || fsu_level(path) < FSU_RO) { reply_err(r->fd, 403, "not a place this account can reach"); return -1; }
	f->fd = open(path, O_PATH | O_NOFOLLOW | O_CLOEXEC);
	if (f->fd < 0 || fstat(f->fd, &f->st)) { int e = errno; if (f->fd >= 0) close(f->fd); reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 404, e == EACCES || e == EPERM ? "this account may not look in the folder it is in" : "not found"); return -1; }
	/* (what it really is: its folder's links resolved, the never-shown places, a second mount of one) */
	if (!fsu_fd_ok(f->fd, FSU_RO)) { close(f->fd); reply_err(r->fd, 403, "not a place this account can reach"); return -1; }
	int rw = fsu_level(path) == FSU_RW && fsu_fd_ok(f->fd, FSU_RW), ro = 0;
	if (S_ISLNK(f->st.st_mode)) { f->why = "a link has no permissions of its own: what it leads to has"; goto out; }
	if ((f->why = fsp_fs(f->fd, &ro))) goto out;
	f->perms = 1;
	if (*fsu.other) f->why = "another account's folder is read only";
	else if (!rw) f->why = "this is part of the system, or of an app: it is read only here";
	else if (ro) f->why = "this drive is read only";
	else if (fsu.kind != 1) f->why = fsu.kind == 2 ? "Guest cannot change permissions" : "nobody is signed in";
	else if (fsu_di_in(fsp_F, fsp_nF, &f->st)) f->why = "Rudolf OS sets this folder up itself: what is in it can be changed";
	else if (!S_ISREG(f->st.st_mode) && !S_ISDIR(f->st.st_mode)) f->why = "only a file's or a folder's permissions can be changed";
	else if (f->st.st_uid == fsu.uid) f->change = FSP_OWN;
	else if (S_ISREG(f->st.st_mode) && f->st.st_nlink > 1) f->why = "this file has a second name somewhere else (a hard link), so only its owner can change it";
	else f->change = FSP_ADMIN;
out:
	if (set && f->change == FSP_NO) { reply_err(r->fd, *fsu.other || fsu.kind != 1 || (f->perms && !rw) ? 403 : 409, f->why); close(f->fd); return -1; }
	return 0;
}

/* ---- the answer */
static void fsp_reply(struct req *r, const char *path, const fsp_t *f)
{
	const struct stat *s = &f->st; str o = {0}; char l[64]; struct passwd *pw; struct group *gr; const fsp_who_t *w;
	sadd(&o, "{\"ok\":true,\"path\":"); sjson(&o, path);
	sadd(&o, ",\"dir\":%s,\"link\":%s,\"perms\":%s", S_ISDIR(s->st_mode) ? "true" : "false", S_ISLNK(s->st_mode) ? "true" : "false", f->perms ? "true" : "false");
	if (f->perms) {
		snprintf(l, sizeof l, "/proc/self/fd/%d", f->fd);
		sadd(&o, ",\"mode\":\"%04o\",\"owner\":{\"uid\":%u,\"user\":", (unsigned)(s->st_mode & 07777), (unsigned)s->st_uid);
		w = fsp_uid(s->st_uid); pw = w ? NULL : getpwuid(s->st_uid); sjson(&o, w ? w->user : pw ? pw->pw_name : "");
		sadd(&o, ",\"account\":"); sjson(&o, w ? w->acct : "");
		sadd(&o, "},\"group\":{\"gid\":%u,\"group\":", (unsigned)s->st_gid);
		w = fsp_gid(s->st_gid); gr = w ? NULL : getgrgid(s->st_gid); sjson(&o, w ? w->user : gr ? gr->gr_name : "");
		sadd(&o, ",\"account\":"); sjson(&o, w ? w->acct : "");
		/* (asked of the kernel, as the account's user: what it may do, whichever of the three it goes by) */
		sadd(&o, "},\"mine\":%s,\"you\":{\"read\":%s,\"write\":%s,\"run\":%s}", s->st_uid == fsu.uid ? "true" : "false",
			access(l, R_OK) ? "false" : "true", access(l, W_OK) ? "false" : "true", access(l, X_OK) ? "false" : "true");
	}
	sadd(&o, ",\"change\":\"%s\"", f->change == FSP_OWN ? "own" : f->change == FSP_ADMIN ? "admin" : "no");
	if (f->why) { sadd(&o, ",\"why\":"); sjson(&o, f->why); }
	if (f->change != FSP_NO) for (int k = 0; k < 2; k++) {
		sadd(&o, k ? "],\"groups\":[" : ",\"owners\":[");
		for (int i = 0, n = 0; i < fsp_nW; i++) {
			if (k && fsp_W[i].gid == (unsigned)-1) continue;   /* (no group of that name: not offered) */
			sadd(&o, "%s{\"%s\":", n++ ? "," : "", k ? "group" : "user"); sjson(&o, fsp_W[i].user); sadd(&o, ",\"account\":"); sjson(&o, fsp_W[i].acct);
			if (k) sadd(&o, ",\"own\":%s", f->change == FSP_OWN && fsp_in_group(fsp_W[i].gid) ? "true" : "false");
			sadd(&o, "}");
		}
		if (k) sadd(&o, "]");
	}
	sadd(&o, "}"); reply_json(r->fd, &o);
}

/* ---- the change */
/* the body's mode, owner and group; NULL, or what is wrong */
static const char *fsp_want(struct req *r, fsp_want_t *w)
{
	memset(w, 0, sizeof *w); const char *e = NULL;
	if (!r->body || !r->blen || r->body[0] != '{') return "a body {\"mode\",\"group\",\"owner\"}: one of them or more";
	char *m = dbody_field(r, "mode"), *o = dbody_field(r, "owner"), *g = dbody_field(r, "group"); const fsp_who_t *x;
	if (m) {
		const char *d = strlen(m) == 4 && *m == '0' ? m + 1 : m;
		if (strlen(d) != 3 || strspn(d, "01234567") != 3) e = "mode: three digits, 0 to 7 each (read 4, write 2, run 1, for the owner, the group and everyone)";
		else { w->has_mode = 1; w->mode = (mode_t)strtol(d, NULL, 8); }
	}
	if (!e && o) { if (!(x = fsp_user(o))) e = "owner: an account of this computer"; else { w->has_uid = 1; w->uid = x->uid; } }
	if (!e && g) { if (!(x = fsp_user(g)) || x->gid == (unsigned)-1) e = "group: an account of this computer, or rudolf (every account)"; else { w->has_gid = 1; w->gid = x->gid; } }   /* (1.6.4: its group by name, as fsp_setup found it) */
	if (!e && !m && !o && !g) e = "a body {\"mode\",\"group\",\"owner\"}: one of them or more";
	free(m); free(o); free(g); return e;
}
/* the open file FD changed, as whoever runs this; 0 or errno. The owner first: the kernel takes a file's set-user and set-group
   bits away then, and the mode, always written, never has them for a file (a folder keeps the ones it has) */
static int fsp_apply(int fd, const struct stat *st, const fsp_want_t *w)
{
	char l[64]; snprintf(l, sizeof l, "/proc/self/fd/%d", fd);
	uid_t u = w->has_uid && w->uid != st->st_uid ? w->uid : (uid_t)-1; gid_t g = w->has_gid && w->gid != st->st_gid ? w->gid : (gid_t)-1;
	if ((u != (uid_t)-1 || g != (gid_t)-1) && fchownat(fd, "", u, g, AT_EMPTY_PATH)) return errno;
	mode_t m = (w->has_mode ? w->mode : st->st_mode & 0777) | (S_ISDIR(st->st_mode) ? st->st_mode & 07000 : 0);
	return chmod(l, m) ? errno : 0;
}
static void fsp_fail(struct req *r, int e)
{
	reply_err(r->fd, e == EPERM || e == EACCES ? 403 : e == EROFS ? 409 : 500, e == EPERM || e == EACCES ? "the drive refused the change (the file may be protected against changes)" : e == EROFS ? "this drive is read only" : strerror(e));
}
/* in the child: fs/perm's GET, and a POST the account may do itself; else the open file handed to rudolfd (SV) */
static void fsp_child(struct req *r, int set, const fsp_want_t *w, int sv)
{
	const char *path = qparam(r->query, "path"); fsp_t f; if (fsp_open(r, path, set, &f)) return;
	if (!set) { fsp_reply(r, path, &f); return; }
	int own = f.change == FSP_OWN && (!w->has_uid || w->uid == f.st.st_uid) && (!w->has_gid || w->gid == f.st.st_gid || fsp_in_group(w->gid));
	if (!own) {
		if (S_ISREG(f.st.st_mode) && f.st.st_nlink > 1) { reply_err(r->fd, 409, "this file has a second name somewhere else (a hard link): only its permissions can be changed, not its owner"); return; }
		drop_send(sv, f.fd, 0); return;
	}
	int e = fsp_apply(f.fd, &f.st, w); if (e) { fsp_fail(r, e); return; }
	close(f.fd); if (!fsp_open(r, path, 0, &f)) fsp_reply(r, path, &f);
}
/* where a change was, for the security log: never the file's name (the log is outside the accounts' encrypted folders) */
static void fsp_place(const char *p, char *o, size_t n)
{
	size_t ml = strlen(FSU_MEDIA);
	if (fsu_under(p, FSU_MEDIA) && p[ml]) snprintf(o, n, "on the drive %.*s", (int)strcspn(p + ml + 1, "/"), p + ml + 1);
	else snprintf(o, n, "%s", fsu_under(p, fsu_shared_top) ? "in a shared folder" : "in the account's folder");
}
/* in rudolfd's own process (root), with the file the child opened and checked: the administrator's answer, then that one file */
static int fsp_admin(struct req *r, int fd, const fsp_want_t *w)
{
	char *an = dbody_field(r, "n"), *ap = dbody_field(r, "p"), why[200] = "";
	int adm = an && ap && *an && *ap ? desk_admin_check(an, ap, why, sizeof why) : -1; dfree_secret(ap);
	if (adm) {
		free(an); str o = {0}; sadd(&o, "{\"ok\":false,\"error\":"); sjson(&o, adm > 0 && *why ? why : "only an administrator can change this: it is not this account's own");
		sadd(&o, ",\"prompt\":\"admin\"}"); reply(r->fd, adm == 429 ? 429 : 403, "application/json", o.b, o.n, NULL); free(o.b); return -1;
	}
	char who[64]; size_t i = 0; for (; an[i] && i < sizeof who - 1; i++) who[i] = (unsigned char)an[i] >= ' ' && an[i] != 0x7f ? an[i] : '_'; who[i] = 0; free(an);
	/* (looked at again here: the password takes a moment, and only what it is now counts) */
	struct stat st; int ro;
	if (fstat(fd, &st) || (!S_ISREG(st.st_mode) && !S_ISDIR(st.st_mode)) || (S_ISREG(st.st_mode) && st.st_nlink != 1) || !fsu_fd_ok(fd, FSU_RW)
		|| fsu_di_in(fsp_F, fsp_nF, &st) || fsp_fs(fd, &ro) || ro) { reply_err(r->fd, 409, "it changed meanwhile: try again"); return -1; }
	int e = fsp_apply(fd, &st, w); if (e) { fsp_fail(r, e); return -1; }
	char pl[300]; fsp_place(qparam(r->query, "path"), pl, sizeof pl);
	health_add("security", "the permissions of a %s %s were changed for the account %.80s, with the administrator %s's permission", S_ISDIR(st.st_mode) ? "folder" : "file", pl, fsu.acct, who);
	return 0;
}
/* fs/perm (api_fs: the places and the user set up already) */
static void fsp_req(struct req *r, int set)
{
	fsp_want_t w; memset(&w, 0, sizeof w); int sv[2]; fsp_setup();
	if (set) { const char *bad = fsp_want(r, &w); if (bad) { reply_err(r->fd, 400, bad); return; } }
	for (int pass = 0; pass < 2; pass++) {   /* (after an administrator's change: once more, as the user, only to answer) */
		if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sv)) { reply_err(r->fd, 500, "could not start"); return; }
		pid_t c = fork(); if (c < 0) { close(sv[0]); close(sv[1]); reply_err(r->fd, 500, "could not start"); return; }
		if (!c) {
			close(sv[0]);
			if (fsu_become()) reply_err(r->fd, 500, "could not act as the account's own user"); else fsp_child(r, set && !pass, &w, sv[1]);
			_exit(0);
		}
		close(sv[1]); int e = 0, fd = drop_recv(sv[0], &e), ws; close(sv[0]);
		while (waitpid(c, &ws, 0) < 0 && errno == EINTR) {}
		if (fd < 0) return;   /* (the child answered) */
		int bad = fsp_admin(r, fd, &w); close(fd); if (bad) return;
	}
}
