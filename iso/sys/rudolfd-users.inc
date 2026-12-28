/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.5.9 (plan 15.3): each account is its own Linux user
 * Until 1.5.9 every account's Linux apps ran as the desktop's user (rudolf, 1000), so they could read every account's
 * files. Now each account (the page's bd95user list, from the lsync copy) has a Linux user of its own, acctUID with uid
 * 1001 and up, made when the account appears and removed when it goes (au_sync, after each lsync). Its uid is kept in
 * AU_MAP ("ID UID [moved]"; a removed account's line becomes "-ID UID", so a uid is never given again). The root file
 * system's /etc is in RAM, so rudolfd writes the users into /etc/passwd, group and shadow at every start (au_install).
 *
 * The account's folder (/persist/accounts/ID, encrypted with its key) belongs to its user, 0700. At sign-in with the
 * files on the disk (home_bind) the account's session starts (au_session_start): the folder at /home/acctUID (its
 * HOME), /run/user/UID, its own session D-Bus and the desktop portal as that user, and RUN/acct-session.env, which the
 * Linux apps and Flatpak apps rudolfd starts take (au_app_user: they run as the account's user). Signing out
 * (home_unbind) stops every program of that user (au_session_stop). Sound: the desktop's PulseAudio (one sound server
 * owns the sound card) offers a second socket, RUN/pulse/native, to the audio group, which account users are in, as
 * they are in video and input and the devices' group 1000 (cameras, controllers, the ADB phone).
 * The move of existing computers (au_migrate, once per account at start): what the desktop's user owned in the
 * account's folder becomes the account user's (ownership only, nothing copied), logged in the health log; what
 * cannot be moved is named there (Accounts) and in System health.
 * Second step (1.5.9): the display is the account user's only while it is signed in (au_xaccess: X's "localuser"
 * access, as the session gives it to root and the desktop's user; X runs with authorization, no longer -ac); Debian
 * and Wine run as it (rudolf-debian maps Debian's "rudolf" onto the account's user, with the account's folder as its
 * home); Library packages too (rpk run, POST pkg/exec). Not as the account's user: the Chromium window for websites
 * on Lite (part of the desktop). */
#ifndef AU_MAP_DEF
#define AU_MAP_DEF PERSIST "/etc/rudolf/account-users"
#endif
#define AU_FIRST 1001
#define AU_LAST 59999
#define AU_MAX 256
static int au_on;   /* rudolfd's main turns it on; host fixtures choose */
static char au_etc[256] = "/etc", au_map[256] = AU_MAP_DEF, au_homes[256] = "/home", au_runuser[256] = "/run/user";
typedef struct { char id[80]; unsigned uid; int retired, moved; } au_ent;

static void au_name(unsigned uid, char *o, size_t n) { snprintf(o, n, "acct%u", uid); }
static int au_read(au_ent *e, int max)
{
	char *t = slurp(au_map, NULL); if (!t) return 0;
	int n = 0; char *save = NULL;
	for (char *l = strtok_r(t, "\n", &save); l && n < max; l = strtok_r(NULL, "\n", &save)) {
		char id[80] = "", fl[16] = ""; unsigned u = 0; int ret = *l == '-';
		if (sscanf(l + ret, "%79s %u %15s", id, &u, fl) < 2 || u < AU_FIRST || u > AU_LAST || !home_acct_ok(id)) continue;
		snprintf(e[n].id, sizeof e[n].id, "%s", id); e[n].uid = u; e[n].retired = ret; e[n].moved = !strcmp(fl, "moved"); n++;
	}
	free(t); return n;
}
static int au_write(const au_ent *e, int n)
{
	char d[300]; snprintf(d, sizeof d, "%s", au_map); char *sl = strrchr(d, '/'); if (sl) { *sl = 0; mkdir(d, 0755); }
	str s = {0}; sadd(&s, "%s", "");
	for (int i = 0; i < n; i++) sadd(&s, "%s%s %u%s\n", e[i].retired ? "-" : "", e[i].id, e[i].uid, e[i].moved && !e[i].retired ? " moved" : "");
	char t[320]; snprintf(t, sizeof t, "%s.tmp", au_map);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644), ok = f >= 0 && write(f, s.b, s.n) == (ssize_t)s.n && !fsync(f);
	if (f >= 0) close(f);
	free(s.b); if (!ok || rename(t, au_map)) { unlink(t); return -1; }
	return 0;
}
static const au_ent *au_find(const au_ent *e, int n, const char *id) { for (int i = 0; i < n; i++) if (!e[i].retired && !strcmp(e[i].id, id)) return &e[i]; return NULL; }
/* the account's uid, 0 when it has none */
static unsigned au_uid(const char *id)
{
	if (!au_on || !home_acct_ok(id)) return 0;
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX); const au_ent *x = au_find(e, n, id); return x ? x->uid : 0;
}

/* ---- /etc: a line of each file kept or replaced (name:...), the others as they are */
static int au_etc_edit(const char *file, const char *name, const char *line, int mode)
{
	char p[300], t[320]; snprintf(p, sizeof p, "%s/%s", au_etc, file); snprintf(t, sizeof t, "%s.rudolfd", p);
	char *c = slurp(p, NULL); str s = {0}; sadd(&s, "%s", ""); size_t nl = strlen(name); int had = 0;
	for (char *l = c; l && *l; ) {
		char *e = strchr(l, '\n'); size_t L = e ? (size_t)(e - l) : strlen(l);
		if (L > nl && !strncmp(l, name, nl) && l[nl] == ':') { had = 1; if (line) sadd(&s, "%s\n", line); }
		else sadd(&s, "%.*s\n", (int)L, l);
		l = e ? e + 1 : l + L;
	}
	if (!had && line) sadd(&s, "%s\n", line);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, mode), ok = f >= 0 && write(f, s.b, s.n) == (ssize_t)s.n;
	if (f >= 0) { if (fchmod(f, mode)) {} close(f); }
	free(c); free(s.b);
	if (!ok || rename(t, p)) { unlink(t); return -1; }
	return 0;
}
/* a supplementary group's members: NAME added (add) or taken out */
static int au_group_member(const char *group, const char *name, int add)
{
	char p[300]; snprintf(p, sizeof p, "%s/group", au_etc); char *c = slurp(p, NULL); if (!c) return -1;
	size_t gl = strlen(group); char *line = NULL;
	for (char *l = c; l && *l; ) { char *e = strchr(l, '\n'); size_t L = e ? (size_t)(e - l) : strlen(l);
		if (L > gl && !strncmp(l, group, gl) && l[gl] == ':') { line = strndup(l, L); break; }
		l = e ? e + 1 : l + L; }
	free(c); if (!line) return -1;
	/* group:x:gid:a,b,c */
	char *m = line; for (int k = 0; k < 3 && m; k++) { m = strchr(m, ':'); if (m) m++; }
	if (!m) { free(line); return -1; }
	str s = {0}; sadd(&s, "%.*s", (int)(m - line), line); int first = 1, had = 0;
	char *save = NULL; char *mem = strdup(m);
	for (char *x = strtok_r(mem, ",", &save); x; x = strtok_r(NULL, ",", &save)) {
		if (!strcmp(x, name)) { had = 1; if (!add) continue; }
		sadd(&s, "%s%s", first ? "" : ",", x); first = 0;
	}
	if (add && !had) sadd(&s, "%s%s", first ? "" : ",", name);
	int r = au_etc_edit("group", group, s.b, 0644);
	free(mem); free(s.b); free(line); return r;
}
static const char *const AU_GROUPS[] = { "audio", "video", "input", "rudolf", NULL };   /* (rudolf: the devices' group 1000) */
static int au_install(const au_ent *x)
{
	char nm[32], pl[700], gl[100], sl[100]; au_name(x->uid, nm, sizeof nm);
	snprintf(pl, sizeof pl, "%s:x:%u:%u:Rudolf OS account %s:%s/%s:/bin/sh", nm, x->uid, x->uid, x->id, au_homes, nm);
	snprintf(gl, sizeof gl, "%s:x:%u:", nm, x->uid); snprintf(sl, sizeof sl, "%s:*:19000:0:99999:7:::", nm);
	int r = au_etc_edit("passwd", nm, pl, 0644) | au_etc_edit("group", nm, gl, 0644) | au_etc_edit("shadow", nm, sl, 0600);
	for (int i = 0; AU_GROUPS[i]; i++) au_group_member(AU_GROUPS[i], nm, 1);
	return r;
}
static void au_uninstall(unsigned uid)
{
	char nm[32]; au_name(uid, nm, sizeof nm);
	au_etc_edit("passwd", nm, NULL, 0644); au_etc_edit("group", nm, NULL, 0644); au_etc_edit("shadow", nm, NULL, 0600);
	for (int i = 0; AU_GROUPS[i]; i++) au_group_member(AU_GROUPS[i], nm, 0);
}

/* ---- every program of a user stopped (TERM, then KILL after 3 s) */
static int au_kill_user(unsigned uid)
{
	int left = 0;
	for (int round = 0; round < 2; round++) {
		DIR *d = opendir("/proc"); struct dirent *e; left = 0;
		while (d && (e = readdir(d))) {
			int pid = atoi(e->d_name); if (pid <= 1 || pid == getpid()) continue;
			char p[64]; struct stat st; snprintf(p, sizeof p, "/proc/%d", pid);
			if (stat(p, &st) || st.st_uid != uid) continue;
			kill(pid, round ? SIGKILL : SIGTERM); left++;
		}
		if (d) closedir(d);
		if (!left) break;
		if (!round) for (int i = 0; i < 30; i++) { usleep(100000); DIR *d2 = opendir("/proc"); int any = 0; while (d2 && (e = readdir(d2))) { int pid = atoi(e->d_name); char p[64]; struct stat st; snprintf(p, sizeof p, "/proc/%d", pid); if (pid > 1 && !stat(p, &st) && st.st_uid == uid) { any = 1; break; } } if (d2) closedir(d2); if (!any) { left = 0; break; } }
		if (!left) break;
	}
	return left;
}

/* ---- the account's folder becomes its user's: what the desktop's user (1000) owns, ownership only */
static int au_mv_n, au_mv_fail, au_mv_to; static char au_mv_err[200];
static int au_mv_one(const char *p, const struct stat *st, int fl, struct FTW *fw)
{
	(void)fl; (void)fw;
	if (st->st_uid != 1000 && st->st_gid != 1000) return 0;
	if (lchown(p, st->st_uid == 1000 ? (uid_t)au_mv_to : st->st_uid, st->st_gid == 1000 ? (gid_t)au_mv_to : st->st_gid)) { if (!au_mv_fail++) snprintf(au_mv_err, sizeof au_mv_err, "%s", strerror(errno)); }
	else au_mv_n++;
	return 0;
}
static int au_move_folder(const char *id, unsigned uid, int *moved)
{
	char d[400]; snprintf(d, sizeof d, "%s/%s", home_root, id);
	au_mv_n = au_mv_fail = 0; au_mv_to = (int)uid; au_mv_err[0] = 0;
	int r = nftw(d, au_mv_one, 32, FTW_PHYS | FTW_MOUNT);
	struct stat st; if (!stat(d, &st) && st.st_uid == uid) { if (chmod(d, 0700)) au_mv_fail++; }
	if (moved) *moved = au_mv_n;
	return r || au_mv_fail ? -1 : 0;
}

/* ---- the users as the accounts are: after each lsync, and at start */
/* the page's accounts (not the guest), in its order: their ids into ids; how many (-1: the page's list was not read) */
static int au_page_ids(char (*ids)[80], int max)
{
	dls l; if (!dls_open(&l)) return -1;
	char *list = dls_accounts(&l); dls_close(&l); if (!list) return -1;
	int ni = 0;
	for (int i = 0; ni < max; i++) {
		const char *a = dj_at(list, i); if (!a) break;
		char *role = dj_str(dj_get(a, "r")); int guest = role && !strcmp(role, "guest"); free(role); if (guest) continue;
		char id[80]; dacct_id(a, id, sizeof id); if (!home_acct_ok(id) || !strcmp(id, "guest") || !strcmp(id, "shared")) continue;
		snprintf(ids[ni++], 80, "%s", id);
	}
	free(list); return ni;
}
static void know_acct_gone(const char *acct);   /* rudolfd-know.inc (1.6.1 Part 27) */
/* the users as those accounts are (1.6.1: in the accounts helper, rudolf-accounts.c; by rudolfd itself without it) */
static int au_sync_ids(char (*ids)[80], int ni)
{
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX), changed = 0; unsigned next = AU_FIRST;
	for (int i = 0; i < n; i++) if (e[i].uid >= next) next = e[i].uid + 1;
	for (int k = 0; k < ni; k++) {
		const char *id = ids[k];
		if (!au_find(e, n, id) && n < AU_MAX && next <= AU_LAST) {
			memset(&e[n], 0, sizeof e[n]); snprintf(e[n].id, sizeof e[n].id, "%s", id); e[n].uid = next++;
			/* a new account: nothing to move (its folder is made by its user) */
			char d[400]; struct stat st; snprintf(d, sizeof d, "%s/%s", home_root, id); e[n].moved = stat(d, &st) != 0;
			if (au_install(&e[n])) health_add("account", "the Linux user for the account %.80s could not be written", id);
			else health_add("account", "the account %.80s has its own Linux user (acct%u)", id, e[n].uid);
			n++; changed = 1;
		}
	}
	/* accounts that are gone: their user stops, and is removed (its uid not given again) */
	for (int i = 0; i < n; i++) {
		if (e[i].retired) continue;
		int still = 0; for (int k = 0; k < ni; k++) if (!strcmp(ids[k], e[i].id)) still = 1;
		if (still) continue;
		au_kill_user(e[i].uid); au_uninstall(e[i].uid); e[i].retired = 1; changed = 1;
		oweb_remove(e[i].id);   /* (1.6.0 Part 22) its encrypted Oracle folder too */
		know_acct_gone(e[i].id);   /* (1.6.1 Part 27) and anything of Blitzen's of it left outside its folder */
		fp_acct_gone(e[i].id);   /* (1.6.3 Part 2) and its fingerprints */
		health_add("account", "the account %.80s was removed, and its Linux user (acct%u) with it", e[i].id, e[i].uid);
	}
	if (changed && au_write(e, n)) health_add("account", "the list of the accounts' Linux users could not be kept");
	return changed;
}
/* (1.6.1) whether au_sync_ids would change anything: the account list read here (anyone may), so that the helper is
   asked only when an account came or went, not at every save of the page's storage */
static int au_sync_needed(char (*ids)[80], int ni)
{
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX); unsigned next = AU_FIRST;
	for (int i = 0; i < n; i++) if (e[i].uid >= next) next = e[i].uid + 1;
	for (int k = 0; k < ni; k++) if (!au_find(e, n, ids[k]) && n < AU_MAX && next <= AU_LAST) return 1;
	for (int i = 0; i < n; i++) { if (e[i].retired) continue; int still = 0; for (int k = 0; k < ni; k++) if (!strcmp(ids[k], e[i].id)) still = 1; if (!still) return 1; }
	return 0;
}
static int au_sync(void)
{
	if (!au_on) return 0;
	char ids[AU_MAX][80]; int ni = au_page_ids(ids, AU_MAX); if (ni < 0) return 0;
	if (root_have("accounts")) { int r = au_sync_needed(ids, ni) ? root_accounts("sync", ids, ni) : 0; if (r != -2) return r; }   /* (1.6.1 Part 11: rudolfd-roothome.inc) */
	return au_sync_ids(ids, ni);
}
/* at start: the users into /etc, then the move of existing accounts' folders (once each) */
static void au_start_users(void);
static void au_start(void)
{
	if (!au_on) return;
	if (root_have("accounts")) { char ids[AU_MAX][80]; int ni = au_page_ids(ids, AU_MAX); if (root_accounts("start", ids, ni) != -2) return; }   /* (1.6.1 Part 11) */
	au_sync();
	au_start_users();
}
static void au_start_users(void)
{
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX), changed = 0;
	for (int i = 0; i < n; i++) {
		if (e[i].retired) continue;
		au_install(&e[i]);
		if (e[i].moved) continue;
		char d[400]; struct stat st; snprintf(d, sizeof d, "%s/%s", home_root, e[i].id);
		if (stat(d, &st)) continue;   /* (not on the disk: nothing to move) */
		int k = 0;
		if (au_move_folder(e[i].id, e[i].uid, &k)) {
			health_add("account", "the files of the account %.80s could not all be given to its Linux user (acct%u): %d moved, %d not (%s); they stay readable to the account", e[i].id, e[i].uid, k, au_mv_fail, au_mv_err[0] ? au_mv_err : "?");
			char f[300]; snprintf(f, sizeof f, RUN "/account-move-failed"); write_str(f, e[i].id);
		} else { e[i].moved = 1; changed = 1; health_add("account", "the account %.80s's files belong to its own Linux user (acct%u) now: %d moved", e[i].id, e[i].uid, k); }
	}
	if (changed) au_write(e, n);
}

/* ---- the display (1.5.9, 15.3's second step): given to the account's user at sign-in, taken back at sign-out */
static char au_display[256] = "/usr/bin/rudolf-display";   /* (host fixtures choose) */
static int au_xaccess(const char *user, int allow)
{
	if (access(au_display, X_OK)) return 0;
	char c[500]; snprintf(c, sizeof c, "DISPLAY=:0 XAUTHORITY=" RUN "/xauth timeout 5 %s --%s %s >/dev/null 2>&1", au_display, allow ? "xallow" : "xdeny", user);
	int r = run(c);
	if (r) health_add("account", "the display could not be %s the Linux user %s", allow ? "given to" : "taken from", user);
	return r;
}

/* ---- the account's session: at sign-in with its files on the disk (home_bind), until sign-out (home_unbind) */
#define AU_ENV RUN "/acct-session.env"
#ifndef AU_KEYRING
#define AU_KEYRING "/usr/lib/rudolf/keyring"
#endif
#ifndef AU_DBUS
#define AU_DBUS "/usr/bin/dbus-daemon"   /* (1.6.4 Part 11, item 5: host tests choose stand-ins for the session's programs) */
#endif
#ifndef AU_PORTAL_PROG
#define AU_PORTAL_PROG "/usr/bin/rudolf-portal"
#endif
#ifndef AU_KEYRING_DAEMON
#define AU_KEYRING_DAEMON "/usr/bin/gnome-keyring-daemon"
#endif
/* 1.6.2 Part 14 (the owner's Vivobook, 2026-11-22: Steam hard to shut down; rudolf-steamquit.h): Steam asked to quit as Steam quits itself
   ("steam -shutdown" inside its Flatpak, as the account's user, in its session) before the account's programs are stopped, and given up
   to 15 s; whatever is left of it then goes with the rest (au_kill_user: TERM, then KILL) */
#include "rudolf-steamquit.h"
#ifndef AU_FLATPAK
#define AU_FLATPAK "/usr/bin/flatpak"   /* (1.6.4 Part 11, item 5: a program the launcher starts is named by its absolute path) */
#endif
#ifndef AU_PROC
#define AU_PROC "/proc"
#endif
static void au_steam_quit(unsigned uid)
{
	int these[512], n = sq_pids(AU_PROC, uid, these, 512, NULL); if (!n) return; if (n > 512) n = 512;
	mkdir(RUN "/apps", 0755);   /* (its log beside the one apps/run keeps) */
	/* (1.6.4 Part 11, item 5: through rudolf-launchd, no shell; was su ... -c 'exec timeout 10 flatpak run ...': ld_run's 10 s,
	   past which it is let run, as this is a narrow request's (home/lock): the account's programs are ended next) */
	const char *av[] = { AU_FLATPAK, "run", "--command=steam", SQ_APP, "-shutdown", NULL };
	ld_run(uid, "steam-quit", av, AU_ENV, RUN "/apps/" SQ_APP ".log", 10000, 0);
	for (int i = 0; i < 150 && (n = sq_left(AU_PROC, uid, these, n)); i++) usleep(100000);
	if (n) health_add("account", "Steam did not quit within 15 s at sign-out: ended with the account's other programs");
}
static void shares_stop_uid(unsigned uid);   /* rudolfd-shares.inc (1.6.2 Part 35) */
static void smb_stop_uid(unsigned uid);   /* rudolfd-smb.inc (1.6.4 Part 23) */
/* au_keep (rudolfd-home.inc): the same account bound again (rudolfd started again in its session): its programs go on */
static void au_session_stop(const char *id)
{
	if (au_keep) return;
	unsigned uid = au_uid(id); if (!uid) { unlink(AU_ENV); return; }
	au_steam_quit(uid);   /* (1.6.2 Part 14: while its session is there to run it in) */
	shares_stop_uid(uid);   /* (1.6.2 Part 35: its network shares closed first) */
	smb_stop_uid(uid);   /* (1.6.4 Part 23: and what it shared, stopped) */
	unlink(AU_ENV);
	{ char c[200]; snprintf(c, sizeof c, "rm -rf " RUN "/cursor " RUN "/cursor.size"); if (run(c)) {} }   /* (1.6.4 Part 24: the desktop's copy of its cursor theme) */
	char xn[32]; au_name(uid, xn, sizeof xn); au_xaccess(xn, 0);
	int left = au_kill_user(uid);
	if (left) health_add("account", "%d programs of the account %.80s did not stop at sign-out", left, id);
	/* (1.6.4 Part 11, item 5: and what rudolf-launchd started for it, their sessions: set-user-ID programs in them too; the
	   end by uid above stays, for Steam's and the apps' processes that left their session. In drives-home there is no
	   launcher: rudolfd asks it after the lock, root_home_lock) */
	if (!root_home_here) ld_end_account(uid, SIGTERM);
	char nm[32], h[300], rd[300]; au_name(uid, nm, sizeof nm); snprintf(h, sizeof h, "%s/%s", au_homes, nm); snprintf(rd, sizeof rd, "%s/%u", au_runuser, uid);
	if (!home_nobind) umount2(h, MNT_DETACH);
	char c[400]; snprintf(c, sizeof c, "rm -rf '%s'", rd); run(c);
}
/* ---- 1.6.4 (docs/plan-1.6.4.md Part 24): the session's cursors ------------------------------------------------
 * The account's cursor settings (cpst, cwait, ccol, ctip, ctipm, csize, accent) are the page's, in the lsync copy; the theme is
 * drawn from the same shapes into the account's own ~/.local/share/icons/rudolf-cursor by rudolf-cursor, run as that account's
 * user (its own Xcursor files, nothing downloaded), and a copy of it is made for the desktop: rudolf-native, which runs as the
 * desktop user and cannot read the account's 0700 home, draws its root, edge and busy cursors from it by name, and GTK the rest.
 * That copy is RUN/cursor/rudolf-cursor, a theme named as Xcursor looks one up (XCURSOR_PATH's entry RUN/cursor, the name
 * rudolf-cursor, then cursors/), so both the desktop's and the session's own lookups find the same files.
 * XCURSOR_THEME and XCURSOR_SIZE go into the session's environment for the account's Linux apps; Flatpak gets the folder
 * read-only and the theme's name. All of them today's (Classic, black, system size) and there is no theme, as before. */
#ifndef AU_CURSOR
#define AU_CURSOR "/usr/bin/rudolf-cursor"
#endif
#define AU_CURSOR_THEME "rudolf-cursor"   /* (the theme's own folder in an icons folder, and what XCURSOR_THEME names) */
static void au_pick(const char *set, const char *key, const char *const *ok, int n, char *out, size_t on, const char *def)
{
	snprintf(out, on, "%s", def);
	const char *v = set ? dj_get(set, key) : NULL; if (!v) return;
	if (*dj_ws(v) == '"') { char *t = dj_str(v); if (t) { for (int i = 0; i < n; i++) if (!strcmp(t, ok[i])) snprintf(out, on, "%s", t); free(t); } return; }
	int k = atoi(dj_ws(v)); if (k >= 16 && k <= 96) snprintf(out, on, "%d", k);
}
static void au_env_cursor(int on, int size)
{
	char *ev = slurp(AU_ENV, NULL); if (!ev) return;
	str n = {0};
	for (char *p = ev; *p; ) {
		char *q = strchr(p, '\n'); size_t L = q ? (size_t)(q - p) : strlen(p);
		if (!(L > 8 && !strncmp(p, "XCURSOR_", 8))) sadd(&n, "%.*s\n", (int)L, p);
		p += L; if (*p == '\n') p++;
	}
	if (on) sadd(&n, "XCURSOR_THEME=" AU_CURSOR_THEME "\nXCURSOR_SIZE=%d\n", size > 0 ? size : 24);
	free(ev);
	char t[300]; snprintf(t, sizeof t, "%s.tmp", AU_ENV); int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	if (f >= 0) { if (write(f, n.b, n.n) < 0) {} close(f); rename(t, AU_ENV); }
	free(n.b);
}
static void au_cursor_theme(const char *id)
{
	unsigned uid = au_uid(id); if (!uid || home_nobind) { au_env_cursor(0, 0); return; }
	char style[16] = "classic", wait[16] = "hourglass", col[8] = "black", tip[8] = "red", mode[10] = "normal", size[8] = "system", accent[8] = "#000000";
	if (access(AU_CURSOR, X_OK)) return;   /* (a root without the writer: today's cursors) */
	dls l;
	if (dls_open(&l)) {
		char key[160]; snprintf(key, sizeof key, "bd95set:%s", id);
		char *set = dls_get(&l, key);
		if (set) {
			static const char *const st[] = { "classic", "slim", "rounded", "outline" };
			static const char *const wt[] = { "hourglass", "ring", "dots", "prog" };
			static const char *const cl[] = { "black", "white", "yellow", "tip" };
			static const char *const tp[] = { "red", "theme" };
			static const char *const md[] = { "normal", "negative", "comp" };
			au_pick(set, "cpst", st, 4, style, sizeof style, "classic");
			au_pick(set, "cwait", wt, 4, wait, sizeof wait, "hourglass");
			au_pick(set, "ccol", cl, 4, col, sizeof col, "black");
			au_pick(set, "ctip", tp, 2, tip, sizeof tip, "red");
			au_pick(set, "ctipm", md, 3, mode, sizeof mode, "normal");
			au_pick(set, "csize", NULL, 0, size, sizeof size, "system");
			const char *a = dj_get(set, "accent"); char *s = a ? dj_str(a) : NULL;
			if (s && s[0] == '#' && strlen(s) == 7) { int ok = 1; for (int i = 1; i < 7; i++) if (!isxdigit((unsigned char)s[i])) ok = 0; if (ok) snprintf(accent, sizeof accent, "%s", s); }
			free(s); free(set);
		}
		dls_close(&l);
	}
	int custom = strcmp(style, "classic") || strcmp(wait, "hourglass") || strcmp(col, "black") || strcmp(tip, "red") || strcmp(mode, "normal") || strcmp(size, "system");
	char c[1500];
	/* (the desktop's copy: root makes the theme's own folder, in the icons folder `XCURSOR_PATH` names, and gives it to the
	   account's own user, who draws the theme into it again with the settings above. Root never reads the account's home, so a
	   link the account puts there, between a check and a copy, is no way to root's files or to /run's room; and the icons folder
	   holding this one is root's, so this one cannot be swapped for a link either) */
	snprintf(c, sizeof c, "rm -rf " RUN "/cursor " RUN "/cursor.size && mkdir -p " RUN "/cursor/" AU_CURSOR_THEME " && chown %u:%u " RUN "/cursor/" AU_CURSOR_THEME, uid, uid);
	if (run(c)) health_add("account", "the desktop's cursor folder could not be made for the account %.80s", id);
	{	/* (1.6.4 Part 11, item 5: as the account's user through rudolf-launchd, no shell; umask 022 as before: the launcher's) */
		const char *av[] = { AU_CURSOR, "write", "--out", RUN "/cursor/" AU_CURSOR_THEME, "--style", style, "--wait", wait, "--col", col, "--tip", tip, "--mode", mode, "--accent", accent, "--size", size, NULL };
		if (ld_run(uid, "cursor", av, AU_ENV, RUN "/cursor.log", 120000, 1)) health_add("account", "the cursor theme could not be written for the account %.80s", id);
	}
	/* (the desktop's own copy is the account's files: readable by the user that runs the desktop through the writer's own
	   umask 022 above, never through root: a root "chmod -R" over a folder the account owns would make world-readable any
	   file the account hard-links into it, rudolfd's own files on /run among them -- Claude's review, 2026-12-06) */
	int have = !access(RUN "/cursor/" AU_CURSOR_THEME "/cursors/left_ptr", R_OK);
	/* (the size Native gives GTK's cursors, 0 when it is the system's) */
	if (have) {
		char v[16]; int n = snprintf(v, sizeof v, "%d", strcmp(size, "system") ? atoi(size) : 0);
		int f = open(RUN "/cursor.size", O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
		if (f >= 0) { if (write(f, v, (size_t)n) < 0) {} close(f); }
	}
	au_env_cursor(have, atoi(size));
	/* (1.6.4 Part 24: its own Flatpak apps get the theme folder and Xcursor's names for it, as the account's own setting
	   (--user, run as the account): no one else's apps, and gone again with all of the settings the system's) */
	if (!access("/usr/bin/flatpak", F_OK)) {
		char xs[40]; snprintf(xs, sizeof xs, "--env=XCURSOR_SIZE=%d", atoi(size) ? atoi(size) : 24);
		const char *on[] = { "/usr/bin/flatpak", "override", "--user", "--filesystem=xdg-data/icons/" AU_CURSOR_THEME ":ro", "--env=XCURSOR_THEME=" AU_CURSOR_THEME, xs, NULL };
		const char *off[] = { "/usr/bin/flatpak", "override", "--user", "--nofilesystem=xdg-data/icons/" AU_CURSOR_THEME, "--unset-env=XCURSOR_THEME", "--unset-env=XCURSOR_SIZE", NULL };
		if (ld_run(uid, "flatpak-override", custom ? on : off, AU_ENV, NULL, 120000, 1)) {}
	}
}
static void au_session_progs(const char *id);
static int au_session_start(const char *id)
{
	unsigned uid = au_uid(id); if (!uid) return 0;
	char nm[32], h[300], src[400], rd[300]; au_name(uid, nm, sizeof nm);
	snprintf(h, sizeof h, "%s/%s", au_homes, nm); snprintf(src, sizeof src, "%s/%s", home_root, id); snprintf(rd, sizeof rd, "%s/%u", au_runuser, uid);
	/* (a folder made before its user existed: its user's now, quickly, as the start would) */
	{ struct stat st; if (!stat(src, &st) && st.st_uid != uid) { int k; au_move_folder(id, uid, &k); } }
	/* (the same session again: rudolfd was started again while the account was signed in) */
	if (au_keep) { char *ev = slurp(AU_ENV, NULL); char want[340]; snprintf(want, sizeof want, "HOME=%s\n", h); int same = ev && strstr(ev, want); free(ev); if (same) return 0; }
	mkdir(h, 0700); if (chown(h, uid, uid)) {} chmod(h, 0700);
	if (!home_nobind && mount(src, h, NULL, MS_BIND, NULL)) { health_add("account", "the account %.80s's folder could not be its Linux user's home (%s)", id, strerror(errno)); return -1; }
	mkdir(au_runuser, 0755); mkdir(rd, 0700); if (chown(rd, uid, uid)) {} chmod(rd, 0700);
	str e = {0};
	/* (1.6.0, Part 14: with the keyring, the desktop is also named GNOME's, after Rudolf: Electron and Chromium-based apps
	   keep their sign-ins in the Secret Service only for desktops they know, else in a plain file) */
	int kr = !home_nobind && !access(AU_KEYRING_DAEMON, X_OK) && !access(AU_KEYRING, X_OK);
	sadd(&e, "DISPLAY=:0\nHOME=%s\nUSER=%s\nLOGNAME=%s\nXDG_RUNTIME_DIR=%s\nXDG_CURRENT_DESKTOP=%s\nPULSE_SERVER=unix:" RUN "/pulse/native\n", h, nm, nm, rd, kr ? "Rudolf:GNOME" : "Rudolf");
	char t[300]; snprintf(t, sizeof t, "%s.tmp", AU_ENV); int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	if (f >= 0) { if (write(f, e.b, e.n) < 0) {} close(f); rename(t, AU_ENV); }
	free(e.b);
	au_xaccess(nm, 1);   /* (its programs may use the display: the Linux apps' windows) */
	au_cursor_theme(id);   /* (1.6.4 Part 24: its cursor theme, for its programs and for the desktop) */
	/* (1.6.4 Part 11, item 5: its D-Bus, portal and keyring through rudolf-launchd, outside every filter of Rudolf OS's: in
	   drives-home, which has no launcher and runs inside the drives helper's filter, rudolfd starts them once the unlock
	   has answered, root_home_unlock and root_home_bind) */
	if (!root_home_here) au_session_progs(id);
	return 0;
}
/* 1.6.4 (Part 11, item 5): the account's session's own programs: its D-Bus, the desktop portal on it, its keyring. Started by
   rudolfd through rudolf-launchd, so that they and what they start (the Flatpak portal, the apps it starts for Steam, Discord
   and the rest) carry no filter of Rudolf OS's: Steam's Flatpak very likely starts its games and its web helper through the
   portal this bus starts. Only for the account signed in now (the session's file has its home) and only once a session: the
   file has the bus's address once it is started (a sign-in again with the session kept, au_keep, finds it there). */
static void au_session_progs(const char *id)
{
	unsigned uid = au_uid(id); if (!uid || home_nobind) return;
	char nm[32], h[300], rd[300]; au_name(uid, nm, sizeof nm); snprintf(h, sizeof h, "%s/%s", au_homes, nm); snprintf(rd, sizeof rd, "%s/%u", au_runuser, uid);
	char *ev = slurp(AU_ENV, NULL); if (!ev) return;
	char want[340]; snprintf(want, sizeof want, "\nHOME=%s\n", h);
	int mine = strstr(ev, want) != NULL, bus = strstr(ev, "\nDBUS_SESSION_BUS_ADDRESS=") != NULL;
	if (!mine || bus) { free(ev); return; }
	/* its own session D-Bus, and the desktop portal on it (file dialogs, links, notifications) */
	if (!access(AU_DBUS, X_OK)) {
		/* (2026-11-17, the owner's Vivobook: Discord showed no window) with the session's settings: what the bus starts on demand
		   gets the bus's own environment, so it is started with the session's file (Flatpak's portal ran with no
		   XDG_RUNTIME_DIR, looked for the running apps in the wrong folder and refused every app's request to start its own
		   processes: "Could not find requesting pid", Discord's, Electron's through zypak, which then waited for ever) */
		char ad[340]; snprintf(ad, sizeof ad, "--address=unix:path=%s/bus", rd);
		const char *av[] = { AU_DBUS, "--session", "--fork", "--nopidfile", ad, NULL };
		if (!ld_run(uid, "session-bus", av, AU_ENV, NULL, 30000, 0)) {
			str n = {0}; sadd(&n, "%sDBUS_SESSION_BUS_ADDRESS=unix:path=%s/bus\n", ev, rd);
			char t[300]; snprintf(t, sizeof t, "%s.tmp", AU_ENV); int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
			if (f >= 0) { bus = write(f, n.b, n.n) == (ssize_t)n.n; close(f); if (!bus || rename(t, AU_ENV)) { unlink(t); bus = 0; } }
			free(n.b);
		}
	}
	free(ev);
	if (!bus) return;
	if (!access(AU_PORTAL_PROG, X_OK)) {
		/* 1.6.0: its portal leaves its questions for the desktop beside the desktop user's: the folders take every user's
		   files (sticky and not listable; each request is its owner's only, 0600; rudolfd answers each to the user whose
		   portal asked). They were the desktop user's alone, so the account's requests were lost: Debian's xdg-open
		   (Claude's "Continue with Google"), its Flatpak apps' links and file dialogs did nothing. */
		mkdir(RUN "/portal", 0755); mkdir(RUN "/portal/req", 01733); mkdir(RUN "/portal/resp", 01733);
		if (chmod(RUN "/portal/req", 01733) || chmod(RUN "/portal/resp", 01733)) health_add("account", "the portal's folders could not be opened to the account's programs (%s)", strerror(errno));
		char lg[200]; snprintf(lg, sizeof lg, RUN "/portal-%u.log", uid);
		const char *av[] = { AU_PORTAL_PROG, NULL };
		ld_run(uid, "portal", av, AU_ENV, lg, 0, 0);
	}
	/* 1.6.0 (Part 14): the keyring for its Linux apps (the Secret Service), as its user, in its own folder (the desktop is
	   named GNOME's too then: au_session_start's kr) */
	if (!access(AU_KEYRING_DAEMON, X_OK) && !access(AU_KEYRING, X_OK)) {
		char lg[200]; snprintf(lg, sizeof lg, RUN "/keyring-%u.log", uid);
		const char *av[] = { AU_KEYRING, "start", NULL };
		ld_run(uid, "keyring", av, AU_ENV, lg, 0, 0);
	}
}
/* (1.6.4 Part 11, item 5) rudolfd's side of what drives-home does to a session (rudolfd-roothome.inc): the account signed in
   before (into was, "" for none); Steam asked to quit through the launcher before a sign-out (drives-home's own ask then finds
   it gone); and, once drives-home has ended that session (another sign-in, or the lock), what rudolf-launchd started for the
   account ended too, their sessions: drives-home ended the account's programs by uid already (au_session_stop) */
static void au_session_was(char *was, size_t n)
{
	char *cur = slurp(HOME_SESSION, NULL); if (cur) trim(cur);
	snprintf(was, n, "%s", cur && home_acct_ok(cur) ? cur : ""); free(cur);
}
static void au_session_quit(const char *was)
{
	unsigned uid = *was ? au_uid(was) : 0; if (uid && !home_nobind) au_steam_quit(uid);
}
static void au_session_gone(const char *was)
{
	if (!*was) return;
	char now[80]; au_session_was(now, sizeof now); if (!strcmp(now, was)) return;
	unsigned uid = au_uid(was); if (uid) ld_end_account(uid, SIGTERM);
}
/* who runs a Linux app now: the signed-in account's user and its session's environment, else the desktop's */
static void au_app_user(char *user, size_t un, char *env, size_t en)
{
	snprintf(user, un, "rudolf"); snprintf(env, en, RUN "/session.env");
	if (!au_on || access(AU_ENV, R_OK)) return;
	char *cur = slurp(HOME_SESSION, NULL); if (!cur) return; trim(cur);
	unsigned uid = au_uid(cur); free(cur); if (!uid) return;
	au_name(uid, user, un); snprintf(env, en, AU_ENV);
}

/* 1.6.0 (plan Part 14): Settings › Privacy › Saved passwords for apps. GET keyring/list: what the signed-in account's
   keyring and its Flatpak apps' secrets hold (names only; rudolf-portal --keyring-list, run as the account's user in
   its session); POST keyring/forget?id=ID: one removed. Nobody signed in (or the guest): nothing to list. */
#ifndef AU_PORTAL
#define AU_PORTAL "/usr/bin/rudolf-portal"
#endif
static int au_keyring_id_ok(const char *id)
{
	size_t n = id ? strlen(id) : 0; if (!n || n > 300 || strstr(id, "..")) return 0;
	for (const char *c = id; *c; c++) if (!isalnum((unsigned char)*c) && !strchr("_./:-", *c)) return 0;
	return !strncmp(id, "app:", 4) || !strncmp(id, "/org/freedesktop/secrets/collection/", 36);
}
/* (1.6.4 Part 11, item 5) rudolf-portal --keyring-list, or --keyring-forget ID (checked: au_keyring_id_ok), as the account's
   user AU (acctUID, au_app_user's) in its session (AE): through rudolf-launchd, no shell (the id was the shell's $0). Its
   output (the forget's errors with it, the list's not), as the command line's was. Also the accounts helper's (rudolf-accounts.c) */
static char *au_keyring_run(const char *au, const char *ae, const char *forget)
{
	unsigned long u = 0; if (strncmp(au, "acct", 4) || !rl_digits(au + 4, &u) || u < AU_FIRST || u > AU_LAST) return strdup("");
	const char *ls[] = { AU_PORTAL, "--keyring-list", NULL }, *fg[] = { AU_PORTAL, "--keyring-forget", forget, NULL };
	return ld_run_out((unsigned)u, forget ? "keyring-forget" : "keyring-list", forget ? fg : ls, ae, forget != NULL, 60000, NULL);
}
static void api_keyring(struct req *r, const char *what, int post)
{
	char au[32], ae[160]; au_app_user(au, sizeof au, ae, sizeof ae);
	if (!strcmp(au, "rudolf")) { if (post) reply_err(r->fd, 409, "no account is signed in"); else { str s = {0}; sadd(&s, "{\"ok\":true,\"signedIn\":false,\"keyring\":false,\"items\":[]}"); reply_json(r->fd, &s); } return; }
	if (!post && !strcmp(what, "list")) {
		const char *ka[] = { "accounts", "keyring-list", NULL };
		char *o = root_have("accounts") ? root_out(ka, 0) : au_keyring_run(au, ae, NULL); trim(o);   /* (1.6.1 Part 11: the accounts helper, as the account's user) */
		static const char OK[] = "{\"ok\":true,";
		if (strncmp(o, OK, sizeof OK - 1) || o[strlen(o) - 1] != '}') { free(o); reply_err(r->fd, 500, "the keyring could not be read"); return; }
		str s = {0}; sadd(&s, "{\"ok\":true,\"signedIn\":true,%s", o + sizeof OK - 1); free(o); reply_json(r->fd, &s); return;
	}
	if (post && !strcmp(what, "forget")) {
		const char *id = qparam(r->query, "id");
		if (!au_keyring_id_ok(id)) { reply_err(r->fd, 400, "id: one of the list's"); return; }
		const char *ka[] = { "accounts", "keyring-forget", id, NULL };
		char *o = root_have("accounts") ? root_out(ka, 0) : au_keyring_run(au, ae, id); trim(o); int ok = !strncmp(o, "{\"ok\":true", 10);   /* (1.6.1 Part 11) */
		if (!ok) { reply_err(r->fd, 500, *o ? o : "it could not be removed"); free(o); return; }
		free(o); health_add("account", "a saved password for apps was removed (Settings › Privacy)"); reply_ok(r->fd, "removed"); return;
	}
	reply_err(r->fd, 404, "unknown keyring action");
}

/* p is below SUB in the signed-in account's home (its session running): Wine's prefix, the icons Wine makes */
static int au_home_has(const char *p, const char *sub)
{
	if (!au_on || !p || strstr(p, "/../") || access(AU_ENV, R_OK)) return 0;
	char *ev = slurp(AU_ENV, NULL); if (!ev) return 0;
	char *h = strstr(ev, "\nHOME="); int ok = 0;
	if (h) { h += 6; char *e = strchr(h, '\n'); if (e) *e = 0;
		char want[400]; snprintf(want, sizeof want, "%s%s", h, sub);
		size_t l = strlen(want); ok = *h == '/' && !strncmp(p, want, l); }
	free(ev); return ok;
}

/* 1.6.5: P is below the signed-in account's Linux home: *rel, the rest of it */
static int au_home_rel(const char *p, const char **rel)
{
	if (!au_on || !p) return 0;
	char *ev = slurp(AU_ENV, NULL), *h = ev ? strstr(ev, "\nHOME=") : NULL; int ok = 0;
	if (h) { h += 6; h[strcspn(h, "\n")] = 0; size_t l = strlen(h); ok = *h == '/' && l > 1 && !strncmp(p, h, l) && p[l] == '/' && p[l + 1]; if (ok) *rel = p + l + 1; }
	free(ev); return ok;
}

/* 1.6.5 (Open in Terminal: rudolfd.c term_folder, which looked at IN's names): IN, a folder of the signed-in account's by either of its names
   (HOME_ROOT/ID, its Linux user's HOME) or that folder itself, as Debian names it. Debian's home is the account's whole folder while its Linux user is
   there (rudolf-debian acct_mode, the same file); else only the folders rudolfd binds for Linux apps are in it (HOME_BIND) */
static int au_term_dir(const char *in, char *out, size_t n)
{
	char *ev = au_on ? slurp(AU_ENV, NULL) : NULL, *h = ev ? strstr(ev, "\nHOME=") : NULL, *cur = slurp(HOME_SESSION, NULL); int ok = 0;
	char own[400] = ""; if (cur) trim(cur); if (cur && home_acct_ok(cur)) snprintf(own, sizeof own, "%s/%s", home_root, cur);
	if (h) {
		h += 6; h[strcspn(h, "\n")] = 0; const char *top[2] = { own, h };
		for (int i = 0; i < 2 && !ok; i++) { size_t l = strlen(top[i]); if (l > 1 && !strncmp(in, top[i], l) && (!in[l] || in[l] == '/')) ok = (size_t)snprintf(out, n, "/home/rudolf%s", in + l) < n; }
	} else {
		char w[PATH_MAX + 2]; size_t l = strlen(in);
		if (!strncmp(in, "/home/rudolf/", 13)) { for (int i = 0; HOME_BIND[i] && !ok; i++) { size_t bl = strlen(HOME_BIND[i]); if (!strncmp(in + 13, HOME_BIND[i], bl) && (!in[13 + bl] || in[13 + bl] == '/')) ok = (size_t)snprintf(out, n, "%s", in) < n; } }
		else if (l + 1 < sizeof w) { snprintf(w, sizeof w, "%s/", in); if (home_linux_path(w, out, n) && strlen(out) + 1 < n) { out[strlen(out) - 1] = 0; ok = 1; } }
	}
	free(ev); free(cur); return ok;
}

/* GET accounts/users: each account's Linux user (System health) */
static void api_account_users(struct req *r)
{
	au_ent e[AU_MAX]; int n = au_read(e, AU_MAX); char *cur = slurp(HOME_SESSION, NULL); if (cur) trim(cur);
	char *mf = slurp(RUN "/account-move-failed", NULL); if (mf) trim(mf);
	str s = {0}; sadd(&s, "{\"ok\":true,\"on\":%s,\"users\":[", au_on ? "true" : "false"); int k = 0;
	for (int i = 0; i < n; i++) { if (e[i].retired) continue; char nm[32]; au_name(e[i].uid, nm, sizeof nm);
		sadd(&s, "%s{\"id\":", k++ ? "," : ""); sjson(&s, e[i].id); sadd(&s, ",\"uid\":%u,\"user\":\"%s\",\"moved\":%s,\"signedIn\":%s}", e[i].uid, nm,
			e[i].moved ? "true" : "false", cur && !strcmp(cur, e[i].id) && !access(AU_ENV, F_OK) ? "true" : "false"); }
	sadd(&s, "],\"moveFailed\":"); sjson(&s, mf ? mf : ""); sadd(&s, "}"); free(cur); free(mf); reply_json(r->fd, &s);
}
