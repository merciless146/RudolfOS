/* (included by rudolfd.c after rudolfd-shares.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md
 * Part 23, step 2; the owner's decisions of 2026-12-20): sharing a folder with other computers on the network.
 *
 *   GET  share/served               {"ok":true,"running":B,"paused":B,"shares":[{"name","path","rw","guest"}],"user","iface",
 *                                   "addr","password":B,"stopon":"signout"|"lock"} for the signed-in account ("path" relative to
 *                                   its home, as it was asked for)
 *   POST share/serve                an administrator's approval each time (fresh "share/serve", asked whatever Settings' switch
 *                                   says: the owner, "every account, with an administrator's approval each time"). The body,
 *                                   lines: "name NAME" (what the other computer signs in with), "password P" (optional: the
 *                                   share password set first; needed once before any share that is not a guest's), and
 *                                   "share NAME<TAB>FOLDER<TAB>RW<TAB>GUEST" (FOLDER relative to the account's home, as
 *                                   "Documents/Taxes"), at most 16. The server listens on the network of the default route
 *                                   only (never a VPN's, a cellular one or a hotspot's), and the firewall lets that network's
 *                                   private addresses reach port 445 only. {"ok":true,...} as served answers.
 *   POST share/unserve              stopped: the server, the firewall's opening, the session's list. Needs nothing.
 *   POST share/password             body: the share password alone (8-127 characters); an administrator's approval each time
 *                                   (fresh "share/password")
 *   GET  share/stopon               {"stopon":"signout"|"lock"}: Settings' drop-down (the owner: default sign-out)
 *   POST share/stopon?v=signout|lock
 * When sharing stops: always at sign-out (au_session_stop: smb_stop_uid); at the screen's lock too when the drop-down says
 * "lock" (smb_lock: stopped, the list kept, "paused"), and started again at unlock with the same list (smb_unlock: the
 * administrator approved it for this session). The share password and the list are the account's; the password never leaves
 * the request's body for anything but the helper's standard input.
 * The server itself is the root helper "smb" (rudolf-smb.c), which checks everything again. Host test: iso/qt/host/smbapi164_t.sh. */
#include <ifaddrs.h>
#define SMB_SESS RUN "/smb-session"
#ifndef HOMES_ROOT_FOR_SMB
#define HOMES_ROOT_FOR_SMB "/home"   /* (the accounts' homes: /home/acctNNNN) */
#endif
#ifndef SMB_STOPON
#define SMB_STOPON PERSIST "/etc/rudolf-share-stop"
#endif
static char smb_stopon_file[300] = SMB_STOPON, smb_route[300] = "/proc/net/route";   /* (host tests change them) */
static int smb_stop_on_lock(void) { char *t = slurp(smb_stopon_file, NULL); int l = t && !strncmp(t, "lock", 4); free(t); return l; }

/* the helper, with INPUT on its standard input and its standard output back (NULL: it could not run); *rc its exit status */
static char *smb_helper(const char *verb, const char *acct, const char *input, int *rc)
{
	const char *av[] = { "smb", verb, acct, NULL };
	int in[2], out[2]; *rc = -1;
	if (pipe2(in, O_CLOEXEC)) return NULL;
	if (pipe2(out, O_CLOEXEC)) { close(in[0]); close(in[1]); return NULL; }
	size_t n = input ? strlen(input) : 0;
	if (n > 60000 || (n && write(in[1], input, n) != (ssize_t)n)) { close(in[0]); close(in[1]); close(out[0]); close(out[1]); return NULL; }
	close(in[1]);
	*rc = root_call(av, in[0], out[1], 2); close(in[0]); close(out[1]);
	str s = {0}; sadd(&s, "%s", ""); char b[4096]; ssize_t k;
	while (s.n < 65536 && (k = read(out[0], b, sizeof b)) > 0) sadd(&s, "%.*s", (int)k, b);
	close(out[0]); return s.b;
}
/* the network sharing listens on: the default route's interface, if it is a home network's (no VPN, cellular, hotspot) */
static int smb_iface(char *ifc, size_t n, char *addr, size_t an)
{
	ifc[0] = 0; addr[0] = 0;
	FILE *f = fopen(smb_route, "r"); if (!f) return -1;
	char line[256], nm[32]; unsigned long dst, gw, mask; unsigned flags; int best = 0;
	if (!fgets(line, sizeof line, f)) { fclose(f); return -1; }
	while (fgets(line, sizeof line, f)) {
		if (sscanf(line, "%31s %lx %lx %x %*d %*d %*d %lx", nm, &dst, &gw, &flags, &mask) != 5) continue;
		if (dst || mask || !(flags & 1)) continue;   /* (the default route, up) */
		if (!strncmp(nm, "tun", 3) || !strncmp(nm, "wg", 2) || !strncmp(nm, "ppp", 3) || !strncmp(nm, "wwan", 4) || !strncmp(nm, "lo", 2)) { best = -2; continue; }
		snprintf(ifc, n, "%s", nm); best = 1; break;
	}
	fclose(f);
	if (best != 1) return best ? best : -1;
	/* (the hotspot's own interface is not a home network: Settings' hotspot hands it out) */
	char *h = slurp(RUN "/firewall-hotspot", NULL); if (h) { trim(h); if (!strcmp(h, ifc)) { free(h); ifc[0] = 0; return -3; } free(h); }
	/* its first IPv4 address, for "\\ADDR\NAME" in the Sharing tab */
	struct ifaddrs *ia = NULL;
	if (!getifaddrs(&ia)) { for (struct ifaddrs *x = ia; x; x = x->ifa_next) if (x->ifa_addr && x->ifa_addr->sa_family == AF_INET && !strcmp(x->ifa_name, ifc)) { inet_ntop(AF_INET, &((struct sockaddr_in *)x->ifa_addr)->sin_addr, addr, (socklen_t)an); break; } freeifaddrs(ia); }
	return 0;
}
static void smb_fw(const char *ifc)
{
	if (ifc && *ifc) { const char *a[] = { "network", "firewall", "smb", "on", ifc, NULL }; root_run(a); }
	else { const char *a[] = { "network", "firewall", "smb", "off", NULL }; root_run(a); }
}
/* a folder of the account's, as the page names it (relative to its home): plain names only */
static int smb_rel_ok(const char *rel)
{
	size_t L = strlen(rel); if (!L || L > 400 || rel[0] == '/' || rel[L - 1] == '/' || strstr(rel, "//")) return 0;
	const char *p = rel;
	while (*p) { if (*p == '.') return 0; size_t k = strcspn(p, "/"); for (size_t i = 0; i < k; i++) if ((unsigned char)p[i] < 0x20 || strchr("\\%\"\t", p[i])) return 0; p += k; if (*p == '/') p++; }
	return 1;
}
static void smb_sess_path(unsigned uid, char *p, size_t n) { snprintf(p, n, SMB_SESS "-%u", uid); }

static void smb_reply(struct req *r, unsigned uid, const char *acct)
{
	char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL);
	int rc; char *st = smb_helper("status", acct, NULL, &rc), *pw = smb_helper("check", acct, NULL, &rc);
	int running = st && strstr(st, "\"running\":true"); int paused = t && strstr(t, "\npaused 1");
	str s = {0}; sadd(&s, "{\"ok\":true,\"running\":%s,\"paused\":%s,\"password\":%s,\"stopon\":\"%s\",\"shares\":[", running ? "true" : "false", paused ? "true" : "false",
		pw && strstr(pw, "\"password\":true") ? "true" : "false", smb_stop_on_lock() ? "lock" : "signout");
	free(st); free(pw);
	char user[40] = "", ifc[20] = "", addr[64] = ""; int n = 0;
	for (char *sv = NULL, *l = t ? strtok_r(t, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strncmp(l, "name ", 5)) snprintf(user, sizeof user, "%s", l + 5);
		else if (!strncmp(l, "iface ", 6)) snprintf(ifc, sizeof ifc, "%s", l + 6);
		else if (!strncmp(l, "addr ", 5)) snprintf(addr, sizeof addr, "%s", l + 5);
		else if (!strncmp(l, "rel ", 4)) {
			char *f[4] = {0}; int k = 0; for (char *q = l + 4, *sv2 = NULL, *y = strtok_r(q, "\t", &sv2); y && k < 4; y = strtok_r(NULL, "\t", &sv2)) f[k++] = y;
			if (k == 4) { sadd(&s, "%s{\"name\":", n++ ? "," : ""); sjson(&s, f[0]); sadd(&s, ",\"path\":"); sjson(&s, f[1]); sadd(&s, ",\"rw\":%s,\"guest\":%s}", f[2][0] == '1' ? "true" : "false", f[3][0] == '1' ? "true" : "false"); }
		}
	}
	free(t);
	sadd(&s, "],\"user\":"); sjson(&s, user); sadd(&s, ",\"iface\":"); sjson(&s, ifc); sadd(&s, ",\"addr\":"); sjson(&s, addr); sadd(&s, "}");
	reply_json(r->fd, &s);
}

/* the helper's input from the session's list (its "rel" lines made the account's paths), and the network as it is now */
static int smb_start_from(const char *sess, const char *acct, char *ifc, size_t ifn, char *addr, size_t an, char *why, size_t wn)
{
	int w = smb_iface(ifc, ifn, addr, an);
	if (w) { snprintf(why, wn, "%s", w == -2 ? "This computer reaches the network through a VPN or a mobile connection: sharing is only on a home network." : w == -3 ? "Sharing is not offered on the hotspot this computer makes." : "This computer is not connected to a network."); return -1; }
	str in = {0}; sadd(&in, "iface %s\n", ifc);
	char *t = strdup(sess); if (!t) return -1;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strncmp(l, "name ", 5)) sadd(&in, "%s\n", l);
		else if (!strncmp(l, "rel ", 4)) {
			char *f[4] = {0}; int k = 0; char *q = l + 4; f[k++] = q; while (k < 4 && (q = strchr(q, '\t'))) { *q++ = 0; f[k++] = q; }
			if (k == 4) sadd(&in, "share %s\t%s/%s/%s\t%s\t%s\n", f[0], HOMES_ROOT_FOR_SMB, acct, f[1], f[2], f[3]);
		}
	}
	free(t);
	/* (the account's folder: /home/ACCT; the helper checks each path is inside it) */
	int rc; char *o = smb_helper("start", acct, in.b, &rc); free(in.b);
	if (rc) { snprintf(why, wn, "%s", rc == 2 ? "A shared folder is not one of this account's own (or its name is not allowed)." : "The share server did not start."); free(o); return -1; }
	free(o); smb_fw(ifc); return 0;
}

static void smb_stop(const char *acct, unsigned uid, int keep_list)
{
	int rc; free(smb_helper("stop", acct, NULL, &rc)); smb_fw(NULL);
	char sp[200]; smb_sess_path(uid, sp, sizeof sp);
	if (!keep_list) unlink(sp);
}
/* sign-out (au_session_stop) */
static void smb_stop_uid(unsigned uid)
{
	char sp[200]; smb_sess_path(uid, sp, sizeof sp); if (access(sp, F_OK)) return;
	char acct[32]; au_name(uid, acct, sizeof acct); smb_stop(acct, uid, 0);
	health_add("network", "sharing stopped: the account signed out");
}
/* the screen's lock and unlock (rudolfd-desktop.inc's desktop/lock and desktop/unlock): only when Settings says "lock" */
static void smb_lock(void)
{
	if (!smb_stop_on_lock()) return;
	char acct0[80]; unsigned uid = shares_cur(acct0, sizeof acct0); if (!*acct0) return;
	char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL); if (!t) return;
	if (!strstr(t, "\npaused 1")) { char acct[32]; au_name(uid, acct, sizeof acct); smb_stop(acct, uid, 1); str s = {0}; sadd(&s, "%spaused 1\n", t); write_str(sp, s.b); free(s.b); health_add("network", "sharing paused: the screen locked"); }
	free(t);
}
static void smb_unlock(void)
{
	char acct0[80]; unsigned uid = shares_cur(acct0, sizeof acct0); if (!*acct0) return;
	char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL); if (!t) return;
	char *p = strstr(t, "\npaused 1\n");
	if (p) {
		memmove(p + 1, p + 10, strlen(p + 10) + 1); write_str(sp, t);
		char acct[32], ifc[20], addr[64], why[200]; au_name(uid, acct, sizeof acct);
		if (smb_start_from(t, acct, ifc, sizeof ifc, addr, sizeof addr, why, sizeof why)) { health_add("network", "sharing did not start again after the lock: %s", why); unlink(sp); }
		else health_add("network", "sharing started again: the screen unlocked");
	}
	free(t);
}

static void smb_api(struct req *r, const char *what, int post)
{
	char acct0[80]; unsigned uid = shares_cur(acct0, sizeof acct0);
	if (!*acct0) { reply_err(r->fd, 403, "sharing is for a signed-in account"); return; }
	char acct[32]; au_name(uid, acct, sizeof acct);
	if (!strcmp(what, "served")) { if (post) { reply_err(r->fd, 400, "use GET"); return; } smb_reply(r, uid, acct); return; }
	if (!strcmp(what, "stopon")) {
		if (post) {
			const char *v = qparam(r->query, "v"); if (!v || (strcmp(v, "lock") && strcmp(v, "signout"))) { reply_err(r->fd, 400, "lock or signout"); return; }
			if (write_str(smb_stopon_file, v)) { reply_err(r->fd, 500, "the setting could not be kept"); return; }
		}
		str s = {0}; sadd(&s, "{\"ok\":true,\"stopon\":\"%s\"}", smb_stop_on_lock() ? "lock" : "signout"); reply_json(r->fd, &s); return;
	}
	if (!post) { reply_err(r->fd, 400, "use POST"); return; }
	if (!strcmp(what, "unserve")) { smb_stop(acct, uid, 0); health_add("network", "sharing stopped"); smb_reply(r, uid, acct); return; }
	if (!strcmp(what, "password")) {
		if (!r->body || r->blen < 8 || r->blen > 127 || memchr(r->body, '\n', r->blen)) { reply_err(r->fd, 400, "a share password is 8 to 127 characters, on one line"); return; }
		char pw[130]; memcpy(pw, r->body, r->blen); pw[r->blen] = '\n'; pw[r->blen + 1] = 0;
		int rc; char *o = smb_helper("passwd", acct, pw, &rc); explicit_bzero(pw, sizeof pw); free(o);
		if (rc) { reply_err(r->fd, rc == 2 ? 400 : 500, rc == 2 ? "that password cannot be used (8 to 127 characters, no control characters)" : "the share password could not be kept"); return; }
		health_add("network", "the share password was set (allowed by %s)", fresh_who[0] ? fresh_who : "an administrator"); smb_reply(r, uid, acct); return;
	}
	if (!strcmp(what, "serve")) {
		if (!r->body || !r->blen || r->blen > 32768 || memchr(r->body, 0, r->blen)) { reply_err(r->fd, 400, "what to share?"); return; }
		char *b = strndup(r->body, r->blen); if (!b) { reply_err(r->fd, 500, "memory"); return; }
		str sess = {0}; sadd(&sess, "%s", ""); char pw[130] = ""; int shares = 0, guestonly = 1, named = 0;
		for (char *sv = NULL, *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			if (!strncmp(l, "name ", 5) && strlen(l + 5) <= 32) { sadd(&sess, "%s\n", l); named = 1; }
			else if (!strncmp(l, "password ", 9) && strlen(l + 9) >= 8 && strlen(l + 9) <= 127) snprintf(pw, sizeof pw, "%s\n", l + 9);
			else if (!strncmp(l, "share ", 6)) {
				char *f[4] = {0}; int k = 0; char *q = l + 6; f[k++] = q; while (k < 4 && (q = strchr(q, '\t'))) { *q++ = 0; f[k++] = q; }
				if (k != 4 || !smb_rel_ok(f[1]) || strlen(f[0]) > 40 || (strcmp(f[2], "0") && strcmp(f[2], "1")) || (strcmp(f[3], "0") && strcmp(f[3], "1"))) { free(b); free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 400, "a share is NAME, FOLDER, RW, GUEST"); return; }
				sadd(&sess, "rel %s\t%s\t%s\t%s\n", f[0], f[1], f[2], f[3]); shares++; if (f[3][0] != '1') guestonly = 0;
			}
			else { free(b); free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 400, "not a line sharing knows"); return; }
		}
		free(b);
		if (!named || !shares || shares > 16) { free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 400, "a name and 1 to 16 folders are needed"); return; }
		int rc;
		if (pw[0]) { char *o = smb_helper("passwd", acct, pw, &rc); explicit_bzero(pw, sizeof pw); free(o); if (rc) { free(sess.b); reply_err(r->fd, 400, "that share password cannot be used (8 to 127 characters)"); return; } }
		if (!guestonly) { char *o = smb_helper("check", acct, NULL, &rc); int has = o && strstr(o, "\"password\":true"); free(o); if (!has) { free(sess.b); reply_err(r->fd, 409, "set a share password first: the other computer signs in with it"); return; } }
		char ifc[20], addr[64], why[200];
		if (smb_start_from(sess.b, acct, ifc, sizeof ifc, addr, sizeof addr, why, sizeof why)) { free(sess.b); smb_stop(acct, uid, 0); reply_err(r->fd, 409, why); return; }
		sadd(&sess, "iface %s\naddr %s\n", ifc, addr);
		char sp[200]; smb_sess_path(uid, sp, sizeof sp); mkdir(RUN, 0755);
		if (write_str(sp, sess.b)) {} chmod(sp, 0600); free(sess.b);
		health_add("network", "sharing %d folder%s on %s (allowed by %s)", shares, shares == 1 ? "" : "s", ifc, fresh_who[0] ? fresh_who : "an administrator");
		smb_reply(r, uid, acct); return;
	}
	reply_err(r->fd, 404, "no such request");
}
