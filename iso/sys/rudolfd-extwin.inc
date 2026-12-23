/* (included by rudolfd.c, after rudolfd-webmount.inc: owm_session, owm_at, owm_openat2) ---------- 1.6.3 (docs/plan-1.6.3.md
 * Part 7, step 3): the Chromium window opened from Oracle, where extensions run.
 * Oracle's tabs and the desktop's own Chromium run no extension of the person's (the machine's policy, Part 7 step 2). A Chromium
 * window opened from Oracle (☰ › Open in a Chromium window, a tab's menu, Settings › Oracle › Extensions) is a Chromium of its
 * own: the account's own profile (never the desktop's), Chromium's own window, tab strip and address bar, where Chromium's password
 * manager and extensions work as in Chrome, under a policy of its own:
 *   - every extension refused but the vetted list (/usr/share/rudolf/ext-vetted.txt, in the base layer: the start-up checks that
 *     layer against the release list signed by the release key, and no list is read from anywhere else, so a list put on the
 *     drive is never read) and, when an administrator allowed it (Settings › Oracle › Extensions), any from the Chrome Web Store;
 *     each from the Web Store, signed by Google, updated by Chromium's own updater; Ruffle forced as everywhere when its CRX is
 *     built; no unpacked extension, no developer mode, no other kind of item;
 *   - for every extension, runtime_blocked_hosts: this computer's own addresses (localhost, 127.0.0.1, [::1] and every
 *     *.localhost), where rudolfd and the desktop's pages are: no extension ever reaches them;
 *   - native messaging refused, except KeePassXC-Browser's host for KeePassXC from Flathub, when it is installed;
 *   - Guest none; no Tor (an .onion address is refused, and a Tor window never offers the window); a private Oracle window opens
 *     Chromium's incognito window, where an extension runs only if the person allowed it there, as in Chrome.
 * The policy reaches this window only: its folder (RUN/extwin-pol, root's, made again at each opening from the machine's folder
 * and this file) is mounted over the machine's (/etc/chromium/policies/managed) in a mount namespace of this start's own, as extns
 * does for the desktop page, so no other window sees it. The profile: in the account's encrypted Oracle folder (Part 22's, locked
 * at sign-out), "extwin", when the account keeps its websites encrypted; else the desktop user's ~/.config/rudolf-extwin/ID. It is
 * closed at sign-out, before the account's key is taken out.
 *   GET  oracle/ext?acct=ID     {"ok","vetted":[{id,name,kind,mb,what,installed}],"any","running","keepassxc","encrypted"}
 *   POST oracle/ext?acct=ID&any=0|1   the administrator's switch (the body {"n","p"}: an administrator's name and password)
 *   POST oracle/extwin?acct=ID&url=U[&private=1]   the window (or a new tab in it): the account signed in now only
 * The window is started by root (the drives helper's ext-window, or rudolfd itself while it is root): the mount needs it; Chromium
 * runs as the desktop's user, in the desktop's memory group, as the browser window does. EXW_* (tests): other places. */
#include <sched.h>
#define EXW_KPX_ID "oboonakemofpalcgghocfoadofidjkkk"
#define EXW_KPX_HOST "org.keepassxc.keepassxc_browser"
static char exw_pol[300] = RUN "/extwin-pol", exw_mad[300] = "/etc/chromium/policies/managed", exw_ruf[300] = "/usr/lib/rudolf/ext/policy-ruffle.json",
	exw_vet[300] = "/usr/share/rudolf/ext-vetted.txt", exw_conf[300] = PERSIST "/etc/rudolf/extwin.conf", exw_chrome[300] = "/opt/chromium/chrome",
	exw_kpx[300] = "/var/lib/flatpak/app/org.keepassxc.KeePassXC", exw_kpxproxy[300] = "/usr/lib/rudolf/keepassxc-proxy", exw_clear[300] = "/home/rudolf/.config/rudolf-extwin";
struct exw_ext { char id[33], name[64], kind[48], mb[8], what[400]; };
/* a Chrome Web Store id: 32 letters a to p */
static int exw_id_ok(const char *s) { if (!s || strlen(s) != 32) return 0; for (const char *c = s; *c; c++) if (*c < 'a' || *c > 'p') return 0; return 1; }
/* the vetted list, from the system only: N entries */
static int exw_vetted(struct exw_ext *o, int max)
{
	FILE *f = fopen(exw_vet, "re"); if (!f) return 0;
	char l[1024]; int n = 0;
	while (n < max && fgets(l, sizeof l, f)) {
		l[strcspn(l, "\r\n")] = 0;
		if (l[0] == '#' || !l[0]) continue;
		char *F[5]; int k = 0; for (char *p = l, *e; k < 5 && p; p = e ? e + 1 : NULL) { e = strchr(p, '\t'); if (e) *e = 0; F[k++] = p; }
		if (k != 5 || !exw_id_ok(F[0])) continue;
		snprintf(o[n].id, sizeof o[n].id, "%s", F[0]); snprintf(o[n].name, sizeof o[n].name, "%s", F[1]); snprintf(o[n].kind, sizeof o[n].kind, "%s", F[2]);
		snprintf(o[n].mb, sizeof o[n].mb, "%s", strspn(F[3], "0123456789") == strlen(F[3]) && *F[3] ? F[3] : "?"); snprintf(o[n].what, sizeof o[n].what, "%s", F[4]);
		for (char *c = o[n].name; *c; c++) if ((unsigned char)*c < 32 || *c == '"' || *c == '\\') *c = ' ';
		n++;
	}
	fclose(f); return n;
}
/* the administrator's switch: any extension from the Chrome Web Store */
static int exw_any(void) { char *c = slurp(exw_conf, NULL); int on = c && strstr(c, "any=1"); free(c); return on; }
static int exw_kpx_have(void) { struct stat st; return !stat(exw_kpx, &st) && S_ISDIR(st.st_mode); }
/* Ruffle (and whatever else the machine's policy forces, never the web frames extension: policy-ruffle.json names it not) */
static int exw_forced(char ids[][33], int max)
{
	char *p = slurp(exw_ruf, NULL); int n = 0; if (!p) return 0;
	for (char *q = p; n < max && (q = strstr(q, "\"force_installed\"")); q++) {
		/* the nearest "<32 letters a-p>" before it */
		for (char *b = q; b > p + 33; b--) if (b[0] == '"' && b[-33] == '"') { char id[33]; memcpy(id, b - 32, 32); id[32] = 0; if (exw_id_ok(id)) { int dup = 0; for (int i = 0; i < n; i++) dup |= !strcmp(ids[i], id); if (!dup) snprintf(ids[n++], 33, "%s", id); break; } }
	}
	free(p); return n;
}
static void exw_hosts(str *s) { sadd(s, "[\"*://localhost\",\"*://*.localhost\",\"*://127.0.0.1\",\"*://[::1]\",\"*://0.0.0.0\"]"); }
/* the policy's text: what this window allows */
static void exw_policy_text(str *s)
{
	struct exw_ext v[40]; int nv = exw_vetted(v, 40), any = exw_any(), kpx = exw_kpx_have();
	char f[8][33]; int nf = exw_forced(f, 8);
	sadd(s, "{\"ExtensionSettings\":{\"*\":{\"installation_mode\":\"%s\",\"runtime_blocked_hosts\":", any ? "allowed" : "blocked"); exw_hosts(s);
	sadd(s, ",\"blocked_install_message\":\"Rudolf OS allows the extensions in Settings > Oracle > Extensions here. An administrator can allow any other.\"}");
	for (int i = 0; i < nv; i++) { sadd(s, ",\"%s\":{\"installation_mode\":\"allowed\",\"runtime_blocked_hosts\":", v[i].id); exw_hosts(s); sadd(s, "}"); }
	for (int i = 0; i < nf; i++) { sadd(s, ",\"%s\":{\"installation_mode\":\"force_installed\",\"update_url\":\"http://127.0.0.1:8731/ext/update.xml\",\"runtime_blocked_hosts\":", f[i]); exw_hosts(s); sadd(s, "}"); }
	sadd(s, "},\"ExtensionAllowedTypes\":[\"extension\"],\"BlockExternalExtensions\":true,\"ExtensionDeveloperModeSettings\":1,");
	sadd(s, "\"NativeMessagingBlocklist\":[\"*\"],\"NativeMessagingAllowlist\":[%s],\"NativeMessagingUserLevelHosts\":true}\n", kpx ? "\"" EXW_KPX_HOST "\"" : "");
}
/* the policy's folder, made again: the machine's files (its downloads, the shell's, anything else) but its extension policy, and
   this window's (rudolf-ext.json). Root's folder, never a link; 0 or -1 with why */
static int exw_policy(char *why, size_t wn)
{
	struct stat st; mkdir(exw_pol, 0755);
	if (lstat(exw_pol, &st) || !S_ISDIR(st.st_mode) || st.st_uid != geteuid() || (st.st_mode & 022)) { snprintf(why, wn, "the window's policy folder is not root's own"); return -1; }
	int d = open(exw_pol, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) { snprintf(why, wn, "the window's policy folder cannot be opened"); return -1; }
	{ DIR *x = fdopendir(dup(d)); struct dirent *e; while (x && (e = readdir(x))) if (e->d_name[0] != '.') unlinkat(d, e->d_name, 0); if (x) closedir(x); }
	int m = open(exw_mad, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
	if (m >= 0) { DIR *x = fdopendir(dup(m)); struct dirent *e;
		while (x && (e = readdir(x))) { size_t L = strlen(e->d_name);
			if (e->d_name[0] == '.' || L < 6 || L > 100 || strcmp(e->d_name + L - 5, ".json") || !strcmp(e->d_name, "rudolf-ext.json")) continue;
			int in = openat(m, e->d_name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC); struct stat s2; if (in < 0) continue;
			if (fstat(in, &s2) || !S_ISREG(s2.st_mode) || s2.st_size > 1 << 20) { close(in); continue; }
			int out = openat(d, e->d_name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); char b[8192]; ssize_t k;
			while (out >= 0 && (k = read(in, b, sizeof b)) > 0) if (write(out, b, (size_t)k) != k) break;
			close(in); if (out >= 0) close(out); }
		if (x) closedir(x);
		close(m); }
	str s = {0}; exw_policy_text(&s);
	int f = openat(d, "rudolf-ext.json", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
	int ok = f >= 0 && write(f, s.b, s.n) == (ssize_t)s.n; if (f >= 0) close(f); free(s.b); fchmod(d, 0755); close(d);
	if (!ok) { snprintf(why, wn, "the window's policy could not be written"); return -1; }
	return 0;
}
static int exw_running(void) { return run("pgrep -f 'chrom[e].*--class=RudolfExt' >/dev/null 2>&1") == 0; }
/* the account whose window runs now ("" when none) */
static void exw_owner(char *o, size_t n) { o[0] = 0; if (!exw_running()) return; char *a = slurp(RUN "/extwin.acct", NULL); if (a) { trim(a); if (home_acct_ok(a)) snprintf(o, n, "%s", a); free(a); } }
/* the window closed (sign-out, before the account's key is taken out) */
static void exw_close(const char *acct)
{
	char o[80]; exw_owner(o, sizeof o); if (acct && *o && strcmp(o, acct)) return;
	if (!exw_running()) return;
	run("pkill -f 'chrom[e].*--class=RudolfExt'; for i in 1 2 3 4 5 6 7 8; do pgrep -f 'chrom[e].*--class=RudolfExt' >/dev/null || break; sleep 1; done; pkill -9 -f 'chrom[e].*--class=RudolfExt'");
	unlink(RUN "/extwin.acct");
}
/* an address the window may open: http(s) (never an .onion one), or Chromium's own page of an extension (chrome://extensions/?id=ID) */
static int exw_url_ok(const char *u)
{
	if (!u) return 0;
	if (!strcmp(u, "chrome://extensions/")) return 1;
	if (!strncmp(u, "chrome://extensions/?id=", 24)) return exw_id_ok(u + 24);
	if (!web_url_ok(u)) return 0;
	const char *h = strstr(u, "://") + 3; size_t n = strcspn(h, "/?#"); char host[300]; snprintf(host, sizeof host, "%.*s", (int)(n < 299 ? n : 299), h);
	char *at = strrchr(host, '@'); const char *hh = at ? at + 1 : host; char hn[300]; snprintf(hn, sizeof hn, "%s", hh); char *c = hn[0] == '[' ? NULL : strrchr(hn, ':'); if (c) *c = 0;
	size_t L = strlen(hn); while (L && hn[L - 1] == '.') hn[--L] = 0;
	if (L >= 6 && !strcasecmp(hn + L - 6, ".onion")) return 0;
	return 1;
}
/* the account's profile: in its encrypted Oracle folder (made the desktop user's, 0700, under the home folder's key) when it keeps
   its websites encrypted; else the clear one, made by the window's own user. 0 with the path, or an HTTP status with why */
static int exw_profile(const char *id, char *p, size_t pn, int *enc, char *why, size_t wn)
{
	*enc = owenc_get(id) == 1;
	if (!*enc) { snprintf(p, pn, "%s/%s", exw_clear, id); return 0; }
	char wp[400]; if (!oweb_ready(id, wp, sizeof wp)) { snprintf(why, wn, "your encrypted folder is not open"); return 409; }
	unsigned char hid[FSCRYPT_KEY_IDENTIFIER_SIZE], sid[FSCRYPT_KEY_IDENTIFIER_SIZE];
	int hd = home_root_fd(id), hp = hd >= 0 ? home_policy_id(hd, hid) : -1; if (hd >= 0) close(hd);
	int wfd = owm_openat2(AT_FDCWD, wp, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS);
	int t = wfd >= 0 && hp == 1 ? owm_at(wfd, "extwin", 1, 0) : -1; if (wfd >= 0) close(wfd);
	if (t < 0 || home_policy_id(t, sid) != 1 || memcmp(sid, hid, sizeof hid)) { if (t >= 0) close(t); snprintf(why, wn, "your encrypted folder for the window could not be opened"); return 409; }
	close(t); snprintf(p, pn, "%s/extwin", wp); return 0;
}
/* the window: started (root: the mount), or the address given to the running one. 0, or an HTTP status with why */
static int exw_open(const char *acct, int priv, const char *url, char *why, size_t wn)
{
	char id[80]; why[0] = 0;
	if (!home_acct_ok(acct) || !strcmp(acct, "guest") || !strcmp(acct, "shared")) { snprintf(why, wn, "Guest has no Chromium window: extensions are for accounts"); return 403; }
	if (!owm_session(acct, id, sizeof id)) { snprintf(why, wn, "only the account signed in now"); return 403; }
	if (!exw_url_ok(url)) { snprintf(why, wn, "that address cannot be opened in a Chromium window"); return 400; }
	if (access(exw_chrome, X_OK)) { snprintf(why, wn, "this computer has no Rudolf Chromium"); return 409; }
	char o[80]; exw_owner(o, sizeof o); if (*o && strcmp(o, id)) { snprintf(why, wn, "another account's Chromium window is still open"); return 409; }
	char prof[500]; int enc = 0, st = exw_profile(id, prof, sizeof prof, &enc, why, wn); if (st) return st;
	if (exw_policy(why, wn)) return 500;
	struct passwd *pw = getpwnam("rudolf"); if (!pw) { snprintf(why, wn, "the desktop's user is missing"); return 500; }
	char *env = slurp(RUN "/session.env", NULL), *gl = slurp(RUN "/glflags", NULL), *px = slurp(RUN "/proxy", NULL);
	if (gl) gl[strcspn(gl, "\n")] = 0;
	if (px) px[strcspn(px, "\n ")] = 0;
	int kpx = exw_kpx_have();
	pid_t c = fork();
	if (c < 0) { free(env); free(gl); free(px); snprintf(why, wn, "the window could not be started"); return 500; }
	if (c == 0) {
		setsid(); int nul = open("/dev/null", O_RDWR); int lg = open(RUN "/extwin.log", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0600);
		if (nul >= 0) dup2(nul, 0);
		dup2(lg >= 0 ? lg : nul, 1); dup2(lg >= 0 ? lg : nul, 2);
		for (int i = 3; i < 1024; i++) close(i);
		FILE *cg = fopen("/sys/fs/cgroup/desktop/cgroup.procs", "w"); if (cg) { fprintf(cg, "%d\n", (int)getpid()); fclose(cg); }
		/* the policy: this start's own mount namespace, the window's folder over the machine's, read-only; nothing else sees it */
		mkdir("/etc/chromium", 0755); mkdir("/etc/chromium/policies", 0755); mkdir(exw_mad, 0755);
		if (unshare(CLONE_NEWNS) || mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL) || mount(exw_pol, exw_mad, NULL, MS_BIND, NULL)
			|| mount(NULL, exw_mad, NULL, MS_BIND | MS_REMOUNT | MS_RDONLY | MS_NOSUID | MS_NODEV | MS_NOEXEC, NULL)) { fprintf(stderr, "extwin: the policy could not be mounted: %s\n", strerror(errno)); _exit(125); }
		ld_privfds_close();   /* (1.6.4 Part 11, item 5: the child cannot ask rudolf-launchd or rudolf-rootd) */
		if (initgroups(pw->pw_name, pw->pw_gid) || setgid(pw->pw_gid) || setuid(pw->pw_uid) || !getuid()) _exit(126);
		clearenv(); setenv("HOME", pw->pw_dir, 1); setenv("USER", pw->pw_name, 1); setenv("PATH", "/usr/bin:/bin", 1); setenv("FONTCONFIG_FILE", "/etc/fonts/fonts.conf", 1);
		setenv("GOOGLE_API_KEY", "no", 1); setenv("GOOGLE_DEFAULT_CLIENT_ID", "no", 1); setenv("GOOGLE_DEFAULT_CLIENT_SECRET", "no", 1);
		for (char *e = env ? strtok(env, " \n") : NULL; e; e = strtok(NULL, " \n")) { char *q = strchr(e, '='); if (q && q > e) { *q = 0; if (strcmp(e, "LD_PRELOAD") && strcmp(e, "LD_LIBRARY_PATH")) setenv(e, q + 1, 1); } }
		/* the profile (the clear one made here, as the window's own user), and KeePassXC's host, the only native messaging allowed */
		if (!enc) { char pp[300]; snprintf(pp, sizeof pp, "%s", exw_clear); char *sl = strrchr(pp, '/'); if (sl) { *sl = 0; mkdir(pp, 0700); } mkdir(exw_clear, 0700); mkdir(prof, 0700); }
		{ char nm[600], f[700]; snprintf(nm, sizeof nm, "%s/NativeMessagingHosts", prof); snprintf(f, sizeof f, "%s/" EXW_KPX_HOST ".json", nm);
			if (kpx) { mkdir(nm, 0700); FILE *m = fopen(f, "we"); if (m) { fprintf(m, "{\"name\":\"" EXW_KPX_HOST "\",\"description\":\"KeePassXC (Flathub), for KeePassXC-Browser\",\"path\":\"%s\",\"type\":\"stdio\",\"allowed_origins\":[\"chrome-extension://" EXW_KPX_ID "/\"]}\n", exw_kpxproxy); fclose(m); } }
			else unlink(f); }
		/* (1.6.4 Part 21, item 16: its spelling dictionaries from this computer) */
		if (!strchr(prof, '\'') && !access("/usr/lib/rudolf/spell", X_OK)) { char sc[600]; snprintf(sc, sizeof sc, "/usr/lib/rudolf/spell link '%s'", prof); if (system(sc)) {} }
		char ud[600]; snprintf(ud, sizeof ud, "--user-data-dir=%s", prof);
		char *a[40]; int k = 0; a[k++] = exw_chrome; a[k++] = "--class=RudolfExt"; a[k++] = ud; a[k++] = "--no-first-run"; a[k++] = "--no-default-browser-check"; a[k++] = "--gaia-url=https://127.0.0.1:1";   /* (1.6.4 Part 21, item 16: the session's QUIET) */
		a[k++] = "--password-store=basic"; a[k++] = "--disable-session-crashed-bubble"; a[k++] = "--disable-features=Translate,MediaRouter,AutofillServerCommunication,Vulkan"; a[k++] = "--disable-vulkan-surface";
		if (priv) a[k++] = "--incognito";
		char *g2 = gl; for (char *t = g2 ? strtok(g2, " ") : NULL; t && k < 34; t = strtok(NULL, " ")) if (!strncmp(t, "--", 2) && !strstr(t, "extension") && !strstr(t, "user-data-dir")) a[k++] = t;
		char pxa[300]; if (px && *px) { snprintf(pxa, sizeof pxa, "--proxy-server=%s", px); a[k++] = pxa; }
		a[k++] = (char *)url; a[k] = NULL;
		execv(exw_chrome, a); _exit(127);
	}
	free(env); free(gl); free(px);
	{ char b[100]; snprintf(b, sizeof b, "%s\n", id); write_str(RUN "/extwin.acct", b); }
	health_add("browser", "a Chromium window with extensions opened for %.80s (%s%s)", id, enc ? "its encrypted profile" : "its profile", priv ? ", incognito" : "");
	return 0;
}
/* GET and POST oracle/ext?acct=ID */
static void api_exw_list(struct req *r, int post)
{
	const char *a = qparam(r->query, "acct"); char acct[80]; snprintf(acct, sizeof acct, "%s", a ? a : "");
	if (!home_acct_ok(acct) || !strcmp(acct, "shared")) { reply_err(r->fd, 400, "acct?"); return; }
	/* (stricter than acct_mine, which lets the sign-in screen through: what an account installed is said to it alone, signed in) */
	char sid[80]; int guest = !strcmp(acct, "guest");
	if (!acct_mine(acct) || (!guest && !owm_session(acct, sid, sizeof sid))) { reply_err(r->fd, 403, "only the account signed in now"); return; }
	if (post) {
		const char *v = qparam(r->query, "any"); if (!v || (strcmp(v, "0") && strcmp(v, "1"))) { reply_err(r->fd, 400, "any=0|1"); return; }
		char *an = dbody_field(r, "n"), *ap = dbody_field(r, "p"), why[200] = "";
		int adm = an && ap ? desk_admin_check(an, ap, why, sizeof why) : -1; dfree_secret(ap);
		if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
		if (access(RUN "/persistent", F_OK)) { free(an); reply_err(r->fd, 409, "settings are kept only on an installed Rudolf OS"); return; }
		mkdir(PERSIST "/etc/rudolf", 0755);
		char t[320]; snprintf(t, sizeof t, "%s.new", exw_conf); int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644);
		if (f < 0 || dprintf(f, "any=%s\n", v) < 0 || fsync(f)) { if (f >= 0) close(f); free(an); reply_err(r->fd, 500, "could not save"); return; }
		close(f); rename(t, exw_conf);
		health_add("security", "%.80s %s any extension from the Chrome Web Store in Chromium windows opened from Oracle", an, *v == '1' ? "allowed" : "stopped allowing");
		free(an);
	}
	char prof[500] = "", why[200]; int enc = 0;
	int have = !guest && !exw_profile(acct, prof, sizeof prof, &enc, why, sizeof why);
	struct exw_ext v[40]; int nv = exw_vetted(v, 40); char o[80]; exw_owner(o, sizeof o);
	str s = {0}; sadd(&s, "{\"ok\":true,\"guest\":%s,\"any\":%s,\"running\":%s,\"keepassxc\":%s,\"encrypted\":%s,\"vetted\":[", guest ? "true" : "false", exw_any() ? "true" : "false",
		*o && !strcmp(o, acct) ? "true" : "false", exw_kpx_have() ? "true" : "false", enc ? "true" : "false");
	for (int i = 0; i < nv; i++) {
		int inst = 0;
		if (have) { char ep[700]; snprintf(ep, sizeof ep, "%.499s/Default/Extensions/%.32s", prof, v[i].id);
			int fd = owm_openat2(AT_FDCWD, ep, O_RDONLY | O_DIRECTORY | O_NOFOLLOW, RESOLVE_NO_SYMLINKS | RESOLVE_NO_MAGICLINKS); if (fd >= 0) { inst = 1; close(fd); } }
		sadd(&s, "%s{\"id\":\"%s\",\"name\":", i ? "," : "", v[i].id); sjson(&s, v[i].name); sadd(&s, ",\"kind\":"); sjson(&s, v[i].kind);
		sadd(&s, ",\"mb\":"); sjson(&s, v[i].mb); sadd(&s, ",\"what\":"); sjson(&s, v[i].what); sadd(&s, ",\"installed\":%s}", inst ? "true" : "false");
	}
	sadd(&s, "]}"); reply_json(r->fd, &s);
}
static void api_exw_open(struct req *r, int post)
{
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	const char *a = qparam(r->query, "acct"); char acct[80]; snprintf(acct, sizeof acct, "%s", a ? a : "");
	const char *u = qparam(r->query, "url"); char url[2048]; snprintf(url, sizeof url, "%s", u ? u : "");
	const char *pv = qparam(r->query, "private"); int priv = pv && !strcmp(pv, "1");
	if (!strcmp(acct, "guest")) { reply_err(r->fd, 403, "Guest has no Chromium window: extensions are for accounts"); return; }
	if (!home_acct_ok(acct) || !strcmp(acct, "shared")) { reply_err(r->fd, 400, "acct?"); return; }
	/* (the account signed in now, checked here too -- stricter than acct_mine, which lets the sign-in screen through -- before the
	   drives helper is asked, which checks it again) */
	char sid[80]; if (!acct_mine(acct) || !owm_session(acct, sid, sizeof sid)) { reply_err(r->fd, 403, "only the account signed in now"); return; }
	if (!exw_url_ok(url)) { reply_err(r->fd, 400, "that address cannot be opened in a Chromium window"); return; }
	char why[300] = ""; int st;
	if (root_have("drives-home")) {
		const char *av[] = { "drives", "ext-window", acct, priv ? "1" : "0", url, NULL }; char o[300];
		int s = root_home_ask(av, NULL, 0, o, sizeof o);
		st = s ? root_home_http(s) : 0; snprintf(why, sizeof why, "%s", s ? (*o && s >= 100 && s <= 252 ? o : "the drives helper did not run") : "");
	} else st = exw_open(acct, priv, url, why, sizeof why);
	if (st) { reply_err(r->fd, st, why); return; }
	reply_ok(r->fd, "opened");
}
