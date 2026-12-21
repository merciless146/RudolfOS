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
 *   GET  share/network              {"ok":true,"connected":B,"iface","name","profile":"private"|"public"|""}: the network sharing
 *                                   would use, and how it is marked (Part 23 item 5; the owner, 2026-12-20: "Ask on first share")
 *   POST share/network?v=private    marked private: an administrator's approval each time (fresh "share/network")
 *   POST share/network?v=public|forget   marked public, or the mark forgotten: needs nothing (both only take sharing away); sharing
 *                                   on that network stops at once
 * A network is known by what netplug calls it (the Wi-Fi's name, or the adapter) and its gateway's hardware address together, so
 * a café's Wi-Fi with a home network's name is another network. Kept in PERSIST/etc/rudolf-netprofile ("private<TAB>KEY" or
 * "public<TAB>KEY"). A network marked public never shares; one never marked is asked about in share/serve's own approval: its
 * body says "network private" (or "network public", kept, and refused) and without that line the answer is 409 with
 * "ask":"network" and the network's name. While sharing, every 10 s (smb_tick): if the default route is no longer the network
 * that was approved (another Wi-Fi, a VPN, unplugged) or it was marked public, sharing stops.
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
/* the computer's name on the network while it shares (rudolf-smbad's HOST.local and WS-Discovery's, Samba's NetBIOS name): the
   one in this file when there is one (1 to 15 letters, digits and inner hyphens: Settings' sharing page writes it), else
   "Rudolf-" and four hex digits from a hash of the machine id (never the id itself), so that two Rudolf OS computers on one
   network are two names */
#ifndef SMB_HOSTFILE
#define SMB_HOSTFILE PERSIST "/etc/rudolf-computer-name"
#endif
static char smb_host_file[300] = SMB_HOSTFILE, smb_mid_file[300] = "/etc/machine-id";
static void smb_host(char *o, size_t n)
{
	char *t = slurp(smb_host_file, NULL);
	if (t) { t[strcspn(t, "\r\n")] = 0; size_t L = strlen(t);
		if (L && L <= 15 && strspn(t, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-") == L && t[0] != '-' && t[L - 1] != '-') { snprintf(o, n, "%s", t); free(t); return; }
		free(t); }
	uint32_t h = 2166136261u; char *m = slurp(smb_mid_file, NULL);
	for (const char *c = m ? m : ""; *c && *c != '\n'; c++) h = (h ^ (unsigned char)*c) * 16777619u;
	free(m); snprintf(o, n, "Rudolf-%04X", (unsigned)((h >> 16) ^ (h & 0xffff)));
}
#ifndef SMB_NETPROFILE
#define SMB_NETPROFILE PERSIST "/etc/rudolf-netprofile"
#endif
static char smb_stopon_file[300] = SMB_STOPON, smb_route[300] = "/proc/net/route", smb_arp[300] = "/proc/net/arp", smb_prof_file[300] = SMB_NETPROFILE;   /* (host tests change them) */
static unsigned long smb_gw;   /* (the default route's gateway, as smb_iface last found it) */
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
		smb_gw = gw;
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
/* ---- "only these computers" (the owner, 2026-12-20): for each network (its key, as smb_net), "any" computer on it (the
   default) or only the hardware addresses listed. PERSIST/etc/rudolf-share-allow: "only<TAB>KEY" and "mac<TAB>KEY<TAB>MAC<TAB>LABEL"
   lines. The firewall's smb chain lets in only those addresses (rudolf-network's firewall smb on IF MAC,...|none). */
#ifndef SMB_ALLOW
#define SMB_ALLOW PERSIST "/etc/rudolf-share-allow"
#endif
#define SMB_ALLOW_MAX 32
static char smb_allow_file[300] = SMB_ALLOW;
static int smb_mac_ok(const char *m)
{
	if (strlen(m) != 17) return 0;
	for (int i = 0; i < 17; i++) { char c = m[i]; if (i % 3 == 2 ? c != ':' : !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return 0; }
	return strcmp(m, "00:00:00:00:00:00") && strcmp(m, "ff:ff:ff:ff:ff:ff") && !(strtol(m, NULL, 16) & 1);   /* (one computer's: not a group address) */
}
/* KEY's setting: 1 only the listed (their addresses in o as a,b,c, or "none"), 0 any computer */
static int smb_allow_of(const char *key, char *o, size_t n)
{
	o[0] = 0; char *t = slurp(smb_allow_file, NULL); if (!t) return 0;
	int only = 0; size_t used = 0;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strncmp(l, "only\t", 5) && !strcmp(l + 5, key)) only = 1;
		else if (!strncmp(l, "mac\t", 4)) {
			char *k = l + 4, *m = strchr(k, '\t'); if (!m) continue; *m++ = 0; char *e = strchr(m, '\t'); if (e) *e = 0;
			if (strcmp(k, key) || !smb_mac_ok(m) || used + 19 > n) continue;
			used += (size_t)snprintf(o + used, n - used, "%s%s", used ? "," : "", m);
		}
	}
	free(t); if (only && !o[0]) snprintf(o, n, "none");
	return only;
}
/* the file again: KEY's mode set (mode -1: kept), MAC added with LABEL or removed; the other networks' lines kept */
static int smb_allow_set(const char *key, int mode, const char *add, const char *label, const char *del)
{
	char *t = slurp(smb_allow_file, NULL); str s = {0}; sadd(&s, "%s", ""); int only = 0, n = 0, lines = 0;
	for (char *sv = NULL, *l = t ? strtok_r(t, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
		if (++lines > 2000) break;
		if (!strncmp(l, "only\t", 5)) { if (!strcmp(l + 5, key)) { only = 1; continue; } sadd(&s, "%s\n", l); continue; }
		if (strncmp(l, "mac\t", 4)) continue;
		char c[600]; snprintf(c, sizeof c, "%s", l + 4); char *m = strchr(c, '\t'); if (!m) continue; *m++ = 0; char *e = strchr(m, '\t'); if (e) *e = 0;
		if (!strcmp(c, key)) { if ((add && !strcmp(m, add)) || (del && !strcmp(m, del))) continue; n++; }
		sadd(&s, "%s\n", l);
	}
	free(t);
	if (add) { if (n >= SMB_ALLOW_MAX) { free(s.b); return -2; } sadd(&s, "mac\t%s\t%s\t%s\n", key, add, label ? label : ""); }
	if (mode == 1 || (mode < 0 && only)) sadd(&s, "only\t%s\n", key);
	int rc = write_str(smb_allow_file, s.b); free(s.b); return rc;
}
static void smb_fw_key(const char *ifc, const char *key)
{
	if (!ifc || !*ifc) { const char *a[] = { "network", "firewall", "smb", "off", NULL }; root_run(a); return; }
	char macs[SMB_ALLOW_MAX * 18 + 8];
	if (key && smb_allow_of(key, macs, sizeof macs)) { const char *a[] = { "network", "firewall", "smb", "on", ifc, macs, NULL }; root_run(a); }
	else { const char *a[] = { "network", "firewall", "smb", "on", ifc, NULL }; root_run(a); }
}
static void smb_fw(const char *ifc) { smb_fw_key(ifc, NULL); }
/* a JSON string field of netplug's (its values carry no quotes or backslashes: netplug's clean) */
static void smb_jstr(const char *o, const char *k, char *v, size_t n)
{
	v[0] = 0; if (!o) return; char pat[40]; snprintf(pat, sizeof pat, "\"%s\":\"", k);
	const char *p = strstr(o, pat); if (!p) return; p += strlen(pat); size_t L = strcspn(p, "\""); if (L >= n) L = n - 1; memcpy(v, p, L); v[L] = 0;
}
/* the network IFC is on: netplug's key for it and its gateway's hardware address (from the ARP table), and its name for the
   page. -1: it cannot be told (no gateway address known yet) */
static int smb_net(const char *ifc, char *key, size_t kn, char *name, size_t nn)
{
	key[0] = 0; name[0] = 0; if (!ifc || !*ifc || !smb_gw) return -1;
	char gws[20]; unsigned long g = smb_gw; snprintf(gws, sizeof gws, "%lu.%lu.%lu.%lu", g & 255, (g >> 8) & 255, (g >> 16) & 255, (g >> 24) & 255);
	char mac[24] = ""; FILE *f = fopen(smb_arp, "r");
	if (f) {
		char line[256], ip[48], hw[48], dev[32]; unsigned fl;
		if (fgets(line, sizeof line, f)) {
			while (fgets(line, sizeof line, f))
				if (sscanf(line, "%47s %*s %x %47s %*s %31s", ip, &fl, hw, dev) == 4 && !strcmp(ip, gws) && !strcmp(dev, ifc) && (fl & 2) && strcmp(hw, "00:00:00:00:00:00")) { snprintf(mac, sizeof mac, "%s", hw); break; }
		}
		fclose(f);
	}
	if (!mac[0]) return -1;
	const char *av[] = { "network", "metered-state", NULL }; char *o = root_out(av, 0);   /* (root_out: a child that only asks rudolf-rootd, so the share requests stay in the narrow confinement) */
	char nk[80] = "", nif[20] = ""; smb_jstr(o, "key", nk, sizeof nk); smb_jstr(o, "if", nif, sizeof nif); smb_jstr(o, "name", name, nn); free(o);
	if (strcmp(nif, ifc)) { snprintf(nk, sizeof nk, "if:%s", ifc); name[0] = 0; }
	for (char *c = mac; *c; c++) *c = (char)tolower((unsigned char)*c);
	snprintf(key, kn, "%s|gw:%s", nk, mac);
	for (char *c = key; *c; c++) if ((unsigned char)*c < 0x20) *c = '?';
	if (!name[0]) snprintf(name, nn, "%s", ifc);
	return 0;
}
/* how KEY is marked: 'p' private, 'u' public, 0 never */
static int smb_prof(const char *key)
{
	char *t = slurp(smb_prof_file, NULL); int m = 0; if (!t) return 0;
	for (char *sv = NULL, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		char *tab = strchr(l, '\t'); if (!tab || strcmp(tab + 1, key)) continue;
		*tab = 0; m = !strcmp(l, "private") ? 'p' : !strcmp(l, "public") ? 'u' : 0;
	}
	free(t); return m;
}
/* KEY marked M ('p', 'u', or 0 to forget it); the file's other networks kept */
static int smb_prof_set(const char *key, int m)
{
	char *t = slurp(smb_prof_file, NULL); str s = {0}; sadd(&s, "%s", ""); int n = 0;
	for (char *sv = NULL, *l = t ? strtok_r(t, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
		char *tab = strchr(l, '\t'); if (!tab || !strcmp(tab + 1, key) || ++n > 200) continue;
		sadd(&s, "%s\n", l);
	}
	free(t);
	if (m) sadd(&s, "%s\t%s\n", m == 'p' ? "private" : "public", key);
	int rc = write_str(smb_prof_file, s.b); free(s.b); return rc;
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
	char user[40] = "", ifc[20] = "", addr[64] = "", netname[80] = ""; int n = 0;
	for (char *sv = NULL, *l = t ? strtok_r(t, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strncmp(l, "name ", 5)) snprintf(user, sizeof user, "%s", l + 5);
		else if (!strncmp(l, "iface ", 6)) snprintf(ifc, sizeof ifc, "%s", l + 6);
		else if (!strncmp(l, "addr ", 5)) snprintf(addr, sizeof addr, "%s", l + 5);
		else if (!strncmp(l, "netname ", 8)) snprintf(netname, sizeof netname, "%s", l + 8);
		else if (!strncmp(l, "rel ", 4)) {
			char *f[4] = {0}; int k = 0; for (char *q = l + 4, *sv2 = NULL, *y = strtok_r(q, "\t", &sv2); y && k < 4; y = strtok_r(NULL, "\t", &sv2)) f[k++] = y;
			if (k == 4) { sadd(&s, "%s{\"name\":", n++ ? "," : ""); sjson(&s, f[0]); sadd(&s, ",\"path\":"); sjson(&s, f[1]); sadd(&s, ",\"rw\":%s,\"guest\":%s}", f[2][0] == '1' ? "true" : "false", f[3][0] == '1' ? "true" : "false"); }
		}
	}
	free(t);
	sadd(&s, "],\"user\":"); sjson(&s, user); sadd(&s, ",\"iface\":"); sjson(&s, ifc); sadd(&s, ",\"addr\":"); sjson(&s, addr); sadd(&s, ",\"network\":"); sjson(&s, netname); { char hn[20]; smb_host(hn, sizeof hn); sadd(&s, ",\"computer\":"); sjson(&s, hn); } sadd(&s, "}");
	reply_json(r->fd, &s);
}

/* the helper's input from the session's list (its "rel" lines made the account's paths), and the network as it is now */
static int smb_start_from(const char *sess, const char *acct, char *ifc, size_t ifn, char *addr, size_t an, char *why, size_t wn)
{
	int w = smb_iface(ifc, ifn, addr, an);
	if (w) { snprintf(why, wn, "%s", w == -2 ? "This computer reaches the network through a VPN or a mobile connection: sharing is only on a home network." : w == -3 ? "Sharing is not offered on the hotspot this computer makes." : "This computer is not connected to a network."); return -1; }
	/* the network approved (the session's "net" line) is still the one in use, and still marked private */
	char key[200], nm[80], want[220];
	if (smb_net(ifc, key, sizeof key, nm, sizeof nm) || (snprintf(want, sizeof want, "\nnet %s\n", key), !strstr(sess, want)) || smb_prof(key) != 'p') {
		snprintf(why, wn, "%s", "This computer is no longer on the network sharing was allowed on, or that network is not marked private."); return -1; }
	char hn[20]; smb_host(hn, sizeof hn);
	str in = {0}; sadd(&in, "iface %s\nhost %s\n", ifc, hn);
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
	free(o); smb_fw_key(ifc, key); return 0;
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
	/* the computer's name on the network (Settings' sharing page, item 8): GET share/computer {"computer","chosen":B}; POST
	   share/computer with the name as the body (1 to 15 letters, digits, inner hyphens), or an empty body for the default
	   (Rudolf-XXXX): an administrator's (fresh "share/computer"; it is the whole computer's). Sharing now starts again with it. */
	if (!strcmp(what, "computer")) {
		if (post) {
			char b[32] = ""; if (r->body && r->blen < sizeof b) { memcpy(b, r->body, r->blen); b[r->blen] = 0; } else if (r->blen) { reply_err(r->fd, 400, "a computer name is 15 characters at most"); return; }
			b[strcspn(b, "\r\n")] = 0; size_t L = strlen(b);
			if (L && (L > 15 || strspn(b, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-") != L || b[0] == '-' || b[L - 1] == '-')) {
				reply_err(r->fd, 400, "a computer name is 1 to 15 letters, digits and hyphens (not first or last)"); return; }
			if (L ? write_str(smb_host_file, b) : (unlink(smb_host_file) && errno != ENOENT)) { reply_err(r->fd, 500, "the name could not be kept"); return; }
			char hn[20]; smb_host(hn, sizeof hn); health_add("network", "the computer's name on the network: %s (allowed by %s)", hn, fresh_who[0] ? fresh_who : "an administrator");
			/* (sharing now: started again, so that Samba and the finder say the new name) */
			char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL);
			if (t && strstr(t, "\nnet ") && !strstr(t, "\npaused 1")) { char ifc[20], addr[64], why[200];
				if (smb_start_from(t, acct, ifc, sizeof ifc, addr, sizeof addr, why, sizeof why)) { health_add("network", "sharing did not start again with the new name: %s", why); smb_stop(acct, uid, 0); } }
			free(t);
		}
		char hn[20]; smb_host(hn, sizeof hn); char *f = slurp(smb_host_file, NULL); int chosen = f && !strncmp(f, hn, strlen(hn)); free(f);
		str s = {0}; sadd(&s, "{\"ok\":true,\"computer\":"); sjson(&s, hn); sadd(&s, ",\"chosen\":%s}", chosen ? "true" : "false"); reply_json(r->fd, &s); return;
	}
	/* "only these computers": GET share/allow; POST share/allow/only, /any, /add (body "MAC<TAB>LABEL"), /remove?mac=MAC. Any and
	   add let more computers in: an administrator's approval each time (rudolfd-fresh.inc, FR_ALWAYS); only and remove let fewer:
	   free. A change while sharing on that network reaches the firewall at once. */
	if (!strcmp(what, "allow") || !strncmp(what, "allow/", 6)) {
		char ifc[20], addr[64], key[200] = "", nm[80] = ""; int w = smb_iface(ifc, sizeof ifc, addr, sizeof addr), known = !w && !smb_net(ifc, key, sizeof key, nm, sizeof nm);
		if (!known) { reply_err(r->fd, 409, "this computer is not on a network it can tell: the list is a network's own"); return; }
		const char *op = what[5] == '/' ? what + 6 : "";
		if (*op && !post) { reply_err(r->fd, 400, "use POST"); return; }
		int rc = 0;
		if (!strcmp(op, "only")) rc = smb_allow_set(key, 1, NULL, NULL, NULL);
		else if (!strcmp(op, "any")) rc = smb_allow_set(key, 0, NULL, NULL, NULL);
		else if (!strcmp(op, "add")) {
			char b[200] = ""; if (r->body && r->blen < sizeof b) { memcpy(b, r->body, r->blen); b[r->blen] = 0; }
			char *lab = strchr(b, '\t'); if (lab) *lab++ = 0; else lab = "";
			for (char *c = b; *c; c++) if (*c >= 'A' && *c <= 'F') *c += 32;
			int lok = strlen(lab) <= 40; for (const unsigned char *c = (const unsigned char *)lab; *c; c++) if (*c < 0x20 || *c == 0x7f) lok = 0;
			if (!smb_mac_ok(b) || !lok) { reply_err(r->fd, 400, "a computer's hardware address (aa:bb:cc:dd:ee:ff) and a name of 40 characters at most"); return; }
			rc = smb_allow_set(key, -1, b, lab, NULL);
			if (rc == -2) { reply_err(r->fd, 409, "at most 32 computers on one network's list"); return; }
			if (!rc) health_add("network", "sharing: the computer %s allowed on %s (allowed by %s)", b, nm, fresh_who[0] ? fresh_who : "an administrator");
		} else if (!strcmp(op, "remove")) {
			const char *m = qparam(r->query, "mac"); char mm[20] = ""; if (m && strlen(m) < sizeof mm) { snprintf(mm, sizeof mm, "%s", m); for (char *c = mm; *c; c++) if (*c >= 'A' && *c <= 'F') *c += 32; }
			if (!smb_mac_ok(mm)) { reply_err(r->fd, 400, "a computer's hardware address"); return; }
			rc = smb_allow_set(key, -1, NULL, NULL, mm);
		} else if (*op) { reply_err(r->fd, 404, "no such request"); return; }
		if (rc) { reply_err(r->fd, 500, "the list could not be kept"); return; }
		if (!strcmp(op, "any")) health_add("network", "sharing: any computer on %s may connect again (allowed by %s)", nm, fresh_who[0] ? fresh_who : "an administrator");
		/* (sharing on this network now: the firewall at once) */
		if (*op) { char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL);
			if (t) { char want[220]; snprintf(want, sizeof want, "\nnet %s\n", key); if (strstr(t, want) && !strstr(t, "\npaused 1")) smb_fw_key(ifc, key); free(t); } }
		/* the reply: the setting, the list, and the computers this one has seen on the network lately (its ARP table) */
		char macs[SMB_ALLOW_MAX * 18 + 8]; int only = smb_allow_of(key, macs, sizeof macs);
		str s = {0}; sadd(&s, "{\"ok\":true,\"network\":"); sjson(&s, nm); sadd(&s, ",\"mode\":\"%s\",\"computers\":[", only ? "only" : "any");
		{ char *t = slurp(smb_allow_file, NULL); int f = 1;
		  for (char *sv = NULL, *l = t ? strtok_r(t, "\n", &sv) : NULL; l; l = strtok_r(NULL, "\n", &sv)) {
			if (strncmp(l, "mac\t", 4)) continue;
			char *k = l + 4, *m = strchr(k, '\t'); if (!m) continue; *m++ = 0; char *lb = strchr(m, '\t'); if (lb) *lb++ = 0; else lb = "";
			if (strcmp(k, key) || !smb_mac_ok(m)) continue;
			sadd(&s, "%s{\"mac\":\"%s\",\"label\":", f ? "" : ",", m); sjson(&s, lb); sadd(&s, "}"); f = 0;
		  } free(t); }
		sadd(&s, "],\"seen\":[");
		{ FILE *f = fopen(smb_arp, "r"); int first = 1, cnt = 0; char line[256];
		  if (f && fgets(line, sizeof line, f)) while (fgets(line, sizeof line, f) && cnt < 64) {
			char ip[48], hw[48], dev[32]; unsigned fl;
			if (sscanf(line, "%47s %*s %x %47s %*s %31s", ip, &fl, hw, dev) != 4 || !(fl & 2) || strcmp(dev, ifc)) continue;
			for (char *c = hw; *c; c++) *c = (char)tolower((unsigned char)*c);
			if (!smb_mac_ok(hw)) continue;
			sadd(&s, "%s{\"mac\":\"%s\",\"ip\":", first ? "" : ",", hw); sjson(&s, ip); sadd(&s, "}"); first = 0; cnt++;
		  }
		  if (f) fclose(f); }
		sadd(&s, "]}"); reply_json(r->fd, &s); return;
	}
	if (!strcmp(what, "network")) {
		char ifc[20], addr[64], key[200] = "", nm[80] = ""; int w = smb_iface(ifc, sizeof ifc, addr, sizeof addr), known = !w && !smb_net(ifc, key, sizeof key, nm, sizeof nm);
		if (post) {
			const char *v = qparam(r->query, "v"); int m = !v ? -1 : !strcmp(v, "private") ? 'p' : !strcmp(v, "public") ? 'u' : !strcmp(v, "forget") ? 0 : -1;
			if (m < 0) { reply_err(r->fd, 400, "private, public or forget"); return; }
			if (!known) { reply_err(r->fd, 409, w == -2 ? "a VPN or a mobile connection is never a private network" : w == -3 ? "the hotspot this computer makes is not a network to mark" : "this computer cannot tell which network it is on"); return; }
			if (smb_prof_set(key, m)) { reply_err(r->fd, 500, "the network's mark could not be kept"); return; }
			if (m == 'p') health_add("network", "the network %s marked private (allowed by %s)", nm, fresh_who[0] ? fresh_who : "an administrator");
			else health_add("network", "the network %s %s", nm, m == 'u' ? "marked public" : "forgotten (asked about again)");
			if (m != 'p') {   /* sharing on it stops at once */
				char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL);
				if (t) { char want[220]; snprintf(want, sizeof want, "\nnet %s\n", key); if (strstr(t, want)) { smb_stop(acct, uid, 0); health_add("network", "sharing stopped: its network is no longer marked private"); } free(t); }
			}
		}
		int p = known ? smb_prof(key) : 0;
		str s = {0}; sadd(&s, "{\"ok\":true,\"connected\":%s,\"iface\":", known ? "true" : "false"); sjson(&s, known ? ifc : ""); sadd(&s, ",\"name\":"); sjson(&s, nm);
		sadd(&s, ",\"profile\":\"%s\"}", p == 'p' ? "private" : p == 'u' ? "public" : ""); reply_json(r->fd, &s); return;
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
		str sess = {0}; sadd(&sess, "\n"); char pw[130] = ""; int shares = 0, guestonly = 1, named = 0, answer = 0;
		for (char *sv = NULL, *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			if (!strncmp(l, "name ", 5) && strlen(l + 5) <= 32) { sadd(&sess, "%s\n", l); named = 1; }
			else if (!strcmp(l, "network private")) answer = 'p';
			else if (!strcmp(l, "network public")) answer = 'u';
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
		/* the network (item 5): marked private, or answered so in this approval; never one marked public */
		char ifc[20], addr[64], why[200], key[200], netname[80];
		int w = smb_iface(ifc, sizeof ifc, addr, sizeof addr);
		if (w) { free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 409, w == -2 ? "This computer reaches the network through a VPN or a mobile connection: sharing is only on a home network." : w == -3 ? "Sharing is not offered on the hotspot this computer makes." : "This computer is not connected to a network."); return; }
		if (smb_net(ifc, key, sizeof key, netname, sizeof netname)) { free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 409, "This computer could not yet tell which network it is on: try again in a moment."); return; }
		int prof = smb_prof(key);
		if (!prof && answer) { if (smb_prof_set(key, answer)) { free(sess.b); explicit_bzero(pw, sizeof pw); reply_err(r->fd, 500, "the network's mark could not be kept"); return; }
			health_add("network", "the network %s marked %s (allowed by %s)", netname, answer == 'p' ? "private" : "public", fresh_who[0] ? fresh_who : "an administrator"); prof = answer; }
		if (!prof) {
			free(sess.b); explicit_bzero(pw, sizeof pw);
			str e = {0}; sadd(&e, "{\"ok\":false,\"ask\":\"network\",\"network\":"); sjson(&e, netname);
			sadd(&e, ",\"error\":\"Is this a private network (your home or work), where the other computers are ones you trust? Sharing is never on a public network.\"}");
			reply(r->fd, 409, "application/json", e.b, e.n, NULL); free(e.b); return;
		}
		if (prof != 'p') { free(sess.b); explicit_bzero(pw, sizeof pw); str e = {0}; sadd(&e, "{\"ok\":false,\"public\":true,\"network\":"); sjson(&e, netname);
			sadd(&e, ",\"error\":\"This network is marked public: folders are never shared on it. Mark it private in Settings if it is your home or work network.\"}");
			reply(r->fd, 409, "application/json", e.b, e.n, NULL); free(e.b); return; }
		sadd(&sess, "net %s\nnetname %s\n", key, netname);
		int rc;
		if (pw[0]) { char *o = smb_helper("passwd", acct, pw, &rc); explicit_bzero(pw, sizeof pw); free(o); if (rc) { free(sess.b); reply_err(r->fd, 400, "that share password cannot be used (8 to 127 characters)"); return; } }
		if (!guestonly) { char *o = smb_helper("check", acct, NULL, &rc); int has = o && strstr(o, "\"password\":true"); free(o); if (!has) { free(sess.b); reply_err(r->fd, 409, "set a share password first: the other computer signs in with it"); return; } }
		if (smb_start_from(sess.b, acct, ifc, sizeof ifc, addr, sizeof addr, why, sizeof why)) { free(sess.b); smb_stop(acct, uid, 0); reply_err(r->fd, 409, why); return; }
		sadd(&sess, "iface %s\naddr %s\n", ifc, addr);
		char sp[200]; smb_sess_path(uid, sp, sizeof sp); mkdir(RUN, 0755);
		if (write_str(sp, sess.b)) {} chmod(sp, 0600); free(sess.b);
		health_add("network", "sharing %d folder%s on %s (allowed by %s)", shares, shares == 1 ? "" : "s", ifc, fresh_who[0] ? fresh_who : "an administrator");
		smb_reply(r, uid, acct); return;
	}
	reply_err(r->fd, 404, "no such request");
}
/* every 10 s while sharing: the network approved still the one in use (another Wi-Fi, a VPN, a cable unplugged, or marked public
   since: sharing stops) */
static void smb_tick(void)
{
	static time_t last; time_t now = time(NULL); if (now - last < 10) return; last = now;
	char acct0[80]; unsigned uid = shares_cur(acct0, sizeof acct0); if (!*acct0) return;
	char sp[200]; smb_sess_path(uid, sp, sizeof sp); char *t = slurp(sp, NULL); if (!t) return;
	if (!strstr(t, "\npaused 1")) {
		char ifc[20], addr[64], key[200], nm[80], want[220]; int ok = !smb_iface(ifc, sizeof ifc, addr, sizeof addr) && !smb_net(ifc, key, sizeof key, nm, sizeof nm);
		if (ok) { snprintf(want, sizeof want, "\nnet %s\n", key); ok = strstr(t, want) && smb_prof(key) == 'p'; }
		if (!ok) { char acct[32]; au_name(uid, acct, sizeof acct); smb_stop(acct, uid, 0); health_add("network", "sharing stopped: this computer left the network it was allowed on"); }
	}
	free(t);
}
