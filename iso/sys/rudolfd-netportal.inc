/* rudolfd-netportal.inc: networks that ask you to sign in first (captive portals). Rudolf OS 1.6.3, docs/plan-1.6.3.md Part 24
   (the owner, 2026-12-04: Oracle's "Connect to network" on the Vivobook, "an issue that needs to be prioritized").
   Included by rudolfd.c. GPL-2.0-or-later.

   When the network this computer uses changes (the interface carrying the default route, or its address), when the person
   asks (POST net/portal?check=1), every 5 minutes while a sign-in is waiting (every 10 s while the sign-in window is open:
   POST net/portal?fast=1) and every 2 minutes while there is no internet, one plain HTTP request is made, by a child of
   rudolfd that has become "nobody" first, over the network's own DNS (/etc/resolv.conf):
     Firefox's  http://detectportal.firefox.com/success.txt   "success"      (the owner, 2026-12-04 07:11 CST: the main one)
     Ubuntu's   http://connectivity-check.ubuntu.com/          an empty 204   (its back-up: asked only when Firefox's gave nothing)
   Three answers: online (the known answer); signin (a redirect, any other answer, or the name given a private address by the
   network's DNS: the page it was sent to kept, an http(s) address only); none (no name, no connection, no answer in 8 s).
   The request has no cookies and no identifier; its user agent says what it is; nothing that comes back is followed or run:
   only compared, and a redirect's address kept for the sign-in window to open. RUN/netportal.json holds the state; a change
   is said to the desktop (RUN/events: "netportal STATE") and in the health log. Settings › Privacy can turn it off
   (PERSIST/etc/rudolf-netcheck-off: no check is made, the state is "off").
   (Test only: RUDOLFD_NETCHECK="URL|EXPECT[;URL|EXPECT]", EXPECT "204" or a text, in place of the two above.)

   1.6.4 (docs/plan-1.6.4.md Part 16, item 1; the owner, 2026-12-07: the ThinkPad on a phone's hotspot said "Connected" and
   nothing reached the internet): with "none", one reason ("why"), found by the same child from what its own request met, the
   way a terminal finds it (no other address asked, nothing more sent):
     noroute  no way out: the connection's own "network is unreachable" at once (no default route), or the name server has
              none; also an adapter that is up with an address but no default route (checked, so that it can be said)
     refused  the request was refused at once (within 2.5 s: "unreachable" from the gateway, or a reset): the network
              itself does not pass traffic (a phone's hotspot without hotspot data, a network that blocks this computer)
     nodns    the network's name service gave no address for the check's name (no answer, or a failure)
     timeout  nothing answered in 8 s (a weak signal, or a network that drops traffic; "unreachable" after the 2.5 s too:
              the gateway itself did not answer)
   The worst of the two addresses' reasons is kept (noroute, refused, nodns, timeout, in that order). What it cannot tell:
   a name server beyond a gateway that refuses everything is "nodns", not "refused" (the name is asked first, and nothing
   else is sent to find out). Kept in RUN/netportal.json as "why" ("" unless the state is none on a network), said in the
   health log and to the desktop ("netportal none" again when only the reason changed). */
#include <netdb.h>
#define NP_STATE RUN "/netportal.json"
#define NP_OFF PERSIST "/etc/rudolf-netcheck-off"
#define NP_NOW RUN "/netportal-now"
#define NP_FAST RUN "/netportal-fast"
static struct { char net[160], state[12], url[1100], why[10]; time_t at, next, checked; pid_t pid; int fd, nr; char buf[1400]; size_t n; } np = { .fd = -1 };
/* 1.6.4 (Part 16): the reasons, the worst first (np_one's *why: an index here, 0 none) */
static const char *const NP_WHY[] = { "", "noroute", "refused", "nodns", "timeout" };
enum { NPW_NONE, NPW_NOROUTE, NPW_REFUSED, NPW_NODNS, NPW_TIMEOUT };
static void np_worse(int *why, int w) { if (w && (!*why || w < *why)) *why = w; }
static double np_now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }
/* the name wasn't found: is there a way to the network's name server at all? (a UDP socket's connect: nothing is sent) */
static int np_dns_why(void)
{
	FILE *f = fopen("/etc/resolv.conf", "r"); char l[256], a[64]; int w = NPW_NODNS;
	if (!f) return w;
	while (fgets(l, sizeof l, f)) {
		if (sscanf(l, " nameserver %63s", a) != 1) continue;
		struct sockaddr_in s4 = { .sin_family = AF_INET, .sin_port = htons(53) }; struct sockaddr_in6 s6 = { .sin6_family = AF_INET6, .sin6_port = htons(53) };
		int six = inet_pton(AF_INET, a, &s4.sin_addr) != 1;
		if (six && inet_pton(AF_INET6, a, &s6.sin6_addr) != 1) continue;
		int u = socket(six ? AF_INET6 : AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0); if (u < 0) break;
		if (connect(u, six ? (struct sockaddr *)&s6 : (struct sockaddr *)&s4, six ? sizeof s6 : sizeof s4) && errno == ENETUNREACH) w = NPW_NOROUTE;
		close(u); break;   /* (the first name server: the one asked first) */
	}
	fclose(f); return w;
}

/* ---- the check, in the child (already "nobody") ---- */
static int np_private(const struct sockaddr *sa)
{
	if (sa->sa_family == AF_INET) {
		uint32_t a = ntohl(((const struct sockaddr_in *)sa)->sin_addr.s_addr);
		return (a >> 24) == 10 || (a >> 24) == 127 || (a >> 24) == 0 || (a >> 20) == (172u << 4 | 1) || (a >> 16) == (192u << 8 | 168) ||
		       (a >> 16) == (169u << 8 | 254) || (a >> 22) == (100u << 2 | 1);   /* 10/8 127/8 0/8 172.16/12 192.168/16 169.254/16 100.64/10 */
	}
	if (sa->sa_family == AF_INET6) {
		const unsigned char *b = ((const struct sockaddr_in6 *)sa)->sin6_addr.s6_addr;
		static const unsigned char lo[16] = {0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1};
		return !memcmp(b, lo, 16) || (b[0] & 0xfe) == 0xfc || (b[0] == 0xfe && (b[1] & 0xc0) == 0x80);
	}
	return 1;
}
/* an address fit to open in the sign-in window: http(s), printable, not this computer's own */
static int np_url_ok(const char *u)
{
	if (strncmp(u, "http://", 7) && strncmp(u, "https://", 8)) return 0;
	if (strlen(u) > 1000) return 0;
	for (const unsigned char *c = (const unsigned char *)u; *c; c++) if (*c <= 0x20 || *c >= 0x7f || *c == '"' || *c == '\\') return 0;
	const char *h = strstr(u, "://") + 3;
	if (!strncmp(h, "localhost", 9) || !strncmp(h, "127.", 4) || !strncmp(h, "[::1]", 5) || !strncmp(h, "0.", 2)) return 0;
	return 1;
}
/* one check: 2 online, 1 sign-in (url filled when the network said where), 0 nothing (*why: what it met, 1.6.4 Part 16) */
static int np_one(const char *url, const char *expect, char *out, size_t on, int *why)
{
	out[0] = 0; *why = NPW_NONE;
	if (strncmp(url, "http://", 7)) return 0;
	char host[256], port[8] = "80", path[512] = "/";
	const char *h = url + 7, *sl = strchr(h, '/'); size_t hl = sl ? (size_t)(sl - h) : strlen(h);
	if (!hl || hl >= sizeof host) return 0;
	memcpy(host, h, hl); host[hl] = 0; if (sl) snprintf(path, sizeof path, "%s", sl);
	char *co = strrchr(host, ':'); if (co) { snprintf(port, sizeof port, "%s", co + 1); *co = 0; }
	struct addrinfo hint = { .ai_socktype = SOCK_STREAM }, *ai = NULL;
	if (getaddrinfo(host, port, &hint, &ai) || !ai) { *why = np_dns_why(); return 0; }
	/* the network's DNS gave the check's name an address of its own: a portal's (the tests' own stand-in, on 127.0.0.1, apart) */
	int lo = ai->ai_family == AF_INET && (ntohl(((struct sockaddr_in *)ai->ai_addr)->sin_addr.s_addr) >> 24) == 127;
	if (np_private(ai->ai_addr) && !(lo && getenv("RUDOLFD_NETCHECK"))) { freeaddrinfo(ai); return 1; }
	int s = -1;
	for (struct addrinfo *a = ai; a && s < 0; a = a->ai_next) {
		s = socket(a->ai_family, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0); if (s < 0) continue;
		double t0 = np_now();
		if (connect(s, a->ai_addr, a->ai_addrlen) && errno != EINPROGRESS) {
			np_worse(why, errno == ENETUNREACH ? NPW_NOROUTE : errno == EHOSTUNREACH || errno == ECONNREFUSED || errno == EACCES || errno == EPERM ? NPW_REFUSED : NPW_TIMEOUT);
			close(s); s = -1; continue;
		}
		struct pollfd p = { s, POLLOUT, 0 }; int e = 0; socklen_t el = sizeof e;
		int pr = poll(&p, 1, 8000);
		if (pr != 1 || getsockopt(s, SOL_SOCKET, SO_ERROR, &e, &el) || e) {
			/* (refused at once: the gateway's "unreachable", or a reset; later than 2.5 s: the gateway itself did not answer) */
			int fast = np_now() - t0 < 2.5;
			np_worse(why, pr == 1 && fast && (e == EHOSTUNREACH || e == ENETUNREACH || e == ECONNREFUSED || e == EACCES || e == EPERM) ? NPW_REFUSED : NPW_TIMEOUT);
			close(s); s = -1;
		}
	}
	if (s >= 0) *why = NPW_NONE;   /* (one of its addresses answered) */
	freeaddrinfo(ai);
	if (s < 0) return 0;
	char q[1100]; int ql = snprintf(q, sizeof q, "GET %s HTTP/1.1\r\nHost: %s%s%s\r\nUser-Agent: Rudolf OS network check\r\nAccept: */*\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n", path, host, co ? ":" : "", co ? port : "");
	if (ql <= 0 || (size_t)ql >= sizeof q) { close(s); return 0; }
	for (int off = 0; off < ql; ) { struct pollfd p = { s, POLLOUT, 0 }; if (poll(&p, 1, 8000) != 1) { close(s); return 0; } ssize_t w = write(s, q + off, (size_t)(ql - off)); if (w <= 0) { close(s); return 0; } off += (int)w; }
	static char b[16384]; size_t n = 0;
	int rst = 0;
	for (;;) { struct pollfd p = { s, POLLIN, 0 }; if (poll(&p, 1, 8000) != 1) break; ssize_t k = read(s, b + n, sizeof b - 1 - n); if (k < 0 && errno == ECONNRESET) rst = 1; if (k <= 0) break; n += (size_t)k; if (n >= sizeof b - 1) break; }
	close(s); b[n] = 0;
	if (!n) { *why = rst ? NPW_REFUSED : NPW_TIMEOUT; return 0; }   /* (a connection, but no answer: dropped, or cut) */
	int code = 0; if (sscanf(b, "HTTP/%*s %d", &code) != 1) return 1;   /* (an answer, but not HTTP: something of the network's) */
	char *body = strstr(b, "\r\n\r\n"); body = body ? body + 4 : b + n;
	if (!strcmp(expect, "204")) { if (code == 204) return 2; }
	else if (code == 200) { while (*body == ' ' || *body == '\t') body++; size_t el = strlen(expect); if (!strncmp(body, expect, el) && (!body[el] || body[el] == '\n' || body[el] == '\r')) return 2; }
	if (code >= 300 && code < 400) {
		/* the redirect's Location (a header's name in any case), kept if it is fit to open */
		for (char *l = strstr(b, "\r\n"); l && l < body; l = strstr(l + 2, "\r\n")) {
			if (!strncasecmp(l + 2, "Location:", 9)) { char *v = l + 11; while (*v == ' ') v++; char *e = strstr(v, "\r\n"); size_t vl = e ? (size_t)(e - v) : strlen(v);
				if (vl < on) { memcpy(out, v, vl); out[vl] = 0; if (!np_url_ok(out)) out[0] = 0; } break; }
		}
	}
	return 1;
}
/* the child: Firefox's, then Ubuntu's only when Firefox's gave nothing; one line out: STATE WHY URL (WHY "-" unless none) */
static void np_child(int w)
{
	alarm(40);
	const char *t = getenv("RUDOLFD_NETCHECK");
	char list[700]; snprintf(list, sizeof list, "%s", t && *t ? t : "http://detectportal.firefox.com/success.txt|success;http://connectivity-check.ubuntu.com/|204");
	char url[1100] = ""; int r = 0, why = NPW_NONE;
	for (char *sv = NULL, *e = strtok_r(list, ";", &sv); e && !r; e = strtok_r(NULL, ";", &sv)) {
		char *bar = strchr(e, '|'); if (!bar) continue; *bar = 0;
		int w = NPW_NONE; r = np_one(e, bar + 1, url, sizeof url, &w); np_worse(&why, w);
	}
	if (!r && !why) why = NPW_TIMEOUT;   /* (nothing usable came back) */
	char o[1200]; int n = snprintf(o, sizeof o, "%s %s %s\n", r == 2 ? "online" : r == 1 ? "signin" : "none", r ? "-" : NP_WHY[why], url);
	if (n > 0 && write(w, o, (size_t)n) < 0) {}
	_exit(0);
}

/* ---- in rudolfd ---- */
/* which network this is: the interface carrying the default route and its addresses ("" when there is none). 1.6.4 (Part 16):
   with no default route, an adapter of this computer's own (not a bridge or other virtual one; the tests' stand-in apart) that
   is up and has an address of the network's (not 169.254/16): connected, but no way out; 1 is returned then */
static int np_network(char *out, size_t on)
{
	out[0] = 0; char ifn[32] = ""; FILE *f = fopen("/proc/net/route", "r"); char l[256]; unsigned long dst; unsigned met, best = ~0u;
	if (f) { while (fgets(l, sizeof l, f)) { char i[32]; if (sscanf(l, "%31s %lx %*x %*x %*d %*d %u", i, &dst, &met) == 3 && dst == 0 && strcmp(i, "lo") && met < best) { best = met; snprintf(ifn, sizeof ifn, "%s", i); } } fclose(f); }
	int nr = 0;
	if (!ifn[0]) {
		struct ifaddrs *ia = NULL; if (getifaddrs(&ia)) return 0;
		for (struct ifaddrs *a = ia; a && !ifn[0]; a = a->ifa_next) {
			if (!a->ifa_addr || a->ifa_addr->sa_family != AF_INET || !strcmp(a->ifa_name, "lo") || (a->ifa_flags & (IFF_UP | IFF_RUNNING | IFF_LOOPBACK)) != (IFF_UP | IFF_RUNNING)) continue;
			uint32_t v = ntohl(((struct sockaddr_in *)a->ifa_addr)->sin_addr.s_addr);
			if ((v >> 16) == (169u << 8 | 254) || (v >> 24) == 127 || !safe_word(a->ifa_name, 16)) continue;
			char p[96]; snprintf(p, sizeof p, "/sys/class/net/%s/device", a->ifa_name);
			if (access(p, F_OK) && !getenv("RUDOLFD_NETCHECK")) continue;
			snprintf(ifn, sizeof ifn, "%s", a->ifa_name); nr = 1;
		}
		freeifaddrs(ia);
		if (!ifn[0]) return 0;
	}
	size_t n = (size_t)snprintf(out, on, "%s", ifn);
	struct ifaddrs *ia = NULL; if (getifaddrs(&ia)) return nr;
	for (struct ifaddrs *a = ia; a; a = a->ifa_next) {
		if (!a->ifa_addr || strcmp(a->ifa_name, ifn) || a->ifa_addr->sa_family != AF_INET) continue;
		char s[64]; inet_ntop(AF_INET, &((struct sockaddr_in *)a->ifa_addr)->sin_addr, s, sizeof s);
		if (n + strlen(s) + 2 < on) n += (size_t)snprintf(out + n, on - n, " %s", s);
	}
	freeifaddrs(ia);
	return nr;
}
/* 1.6.4 (Part 16): the reason in the health log's words */
static const char *np_why_words(const char *w)
{
	return !strcmp(w, "refused") ? "it refuses to pass traffic to the internet (a phone's hotspot whose plan has no hotspot data, or a network that blocks this computer)" :
	       !strcmp(w, "nodns") ? "its name service gives no answer" : !strcmp(w, "noroute") ? "it gave no way out to the internet (no default route)" :
	       !strcmp(w, "timeout") ? "nothing answered in 8 s (a weak signal, or a network that drops traffic)" : "";
}
static void np_write(void)
{
	str s = {0}; sadd(&s, "{\"state\":\"%s\",\"url\":", np.state[0] ? np.state : "none"); sjson(&s, np.url);
	sadd(&s, ",\"since\":%lld,\"network\":", (long long)np.at); sjson(&s, np.net);
	sadd(&s, ",\"why\":"); sjson(&s, !strcmp(np.state, "none") ? np.why : ""); sadd(&s, ",\"checked\":%lld}", (long long)np.checked);   /* (1.6.4: when the last answer came, so that who asked can tell a new one) */
	char t[64]; snprintf(t, sizeof t, "%s.t", NP_STATE); if (!write_str(t, s.b)) rename(t, NP_STATE);
	free(s.b);
}
static void np_said(const char *st)
{
	int f = open(RUN "/events", O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644);
	if (f >= 0) { char l[40]; int n = snprintf(l, sizeof l, "netportal %s\n", st); if (write(f, l, (size_t)n) < 0) {} close(f); }
}
static void np_start(void)
{
	int p[2]; if (pipe2(p, O_CLOEXEC)) return;
	pid_t c = fork();
	if (c < 0) { close(p[0]); close(p[1]); return; }
	if (!c) {
		close(p[0]);
		for (int fd = 3; fd < 1024; fd++) if (fd != p[1]) close(fd);
		struct passwd *nw = getpwnam("nobody"); uid_t u = nw ? nw->pw_uid : 65534; gid_t g = nw ? nw->pw_gid : 65534;
		ld_privfds_close();   /* (1.6.4 Part 11, item 5: the child cannot ask rudolf-launchd or rudolf-rootd) */
		if (geteuid() == 0 && (setgroups(0, NULL) || setgid(g) || setuid(u))) _exit(126);   /* (never as root) */
		np_child(p[1]);
	}
	close(p[1]); np.pid = c; np.fd = p[0]; np.n = 0;
	fcntl(np.fd, F_SETFL, O_NONBLOCK);
}
static void np_done(void)
{
	np.buf[np.n] = 0; close(np.fd); np.fd = -1;
	if (np.pid > 0) waitpid(np.pid, NULL, 0);   /* (gone already when the main loop's reap took it: ECHILD at once) */
	np.pid = 0;
	char st[12] = "none", why[10] = "", url[1100] = ""; if (sscanf(np.buf, "%11s %9s %1099s", st, why, url) < 1) snprintf(st, sizeof st, "none");
	if (strcmp(st, "online") && strcmp(st, "signin")) snprintf(st, sizeof st, "none");
	if (!np_url_ok(url)) url[0] = 0;
	/* (1.6.4 Part 16: the reason, one of the four words only, and only with none; a child that said nothing: timeout) */
	int wk = 0; for (int i = 1; i < (int)(sizeof NP_WHY / sizeof *NP_WHY); i++) if (!strcmp(why, NP_WHY[i])) wk = i;
	if (strcmp(st, "none")) why[0] = 0; else snprintf(why, sizeof why, "%s", NP_WHY[wk ? wk : NPW_TIMEOUT]);
	time_t now = np.checked = time(NULL); int changed = strcmp(st, np.state) != 0, wchanged = strcmp(why, np.why) != 0;
	if (changed) { snprintf(np.state, sizeof np.state, "%s", st); np.at = now; }
	snprintf(np.url, sizeof np.url, "%s", url); snprintf(np.why, sizeof np.why, "%s", why);
	np_write();
	if (changed || wchanged) {
		np_said(st);
		if (!strcmp(st, "signin")) health_add("network", "this network (%s) asks you to sign in first", np.net);
		else if (!strcmp(st, "online")) health_add("network", "the network (%s) reaches the internet", np.net);
		else if (why[0]) health_add("network", "connected to the network (%s), but no internet: %s", np.net, np_why_words(why));
	}
	int fast = !access(NP_FAST, F_OK); struct stat fs;
	if (fast && !stat(NP_FAST, &fs) && now - fs.st_mtime > 600) { unlink(NP_FAST); fast = 0; }   /* (a sign-in window's ask lasts 10 minutes) */
	np.next = now + (!strcmp(st, "signin") ? (fast ? 10 : 300) : !strcmp(st, "none") ? 120 : 1800);
}
static void netportal_tick(void)
{
	if (np.fd >= 0) {
		if (np.n >= sizeof np.buf - 1) { np_done(); return; }
		ssize_t k = read(np.fd, np.buf + np.n, sizeof np.buf - 1 - np.n);
		if (k > 0) np.n += (size_t)k;
		if (k == 0 || (k > 0 && np.n >= sizeof np.buf - 1) || (k < 0 && errno != EAGAIN)) np_done();   /* (the child's end: its line, or nothing) */
		return;
	}
	time_t now = time(NULL);
	if (!access(NP_OFF, F_OK)) { if (strcmp(np.state, "off")) { snprintf(np.state, sizeof np.state, "off"); np.url[0] = 0; np.why[0] = 0; np.at = now; np_write(); np_said("off"); } return; }
	if (!strcmp(np.state, "off")) { np.state[0] = 0; np.next = 0; }
	char net[160]; int nr = np_network(net, sizeof net);
	int asked = !access(NP_NOW, F_OK); if (asked) unlink(NP_NOW);
	if (strcmp(net, np.net) || nr != np.nr) {   /* (another network, or none, or its way out gained or lost: checked 2 s after it settles) */
		snprintf(np.net, sizeof np.net, "%s", net); np.nr = nr;
		if (!net[0]) { if (strcmp(np.state, "none") || np.why[0]) { snprintf(np.state, sizeof np.state, "none"); np.url[0] = 0; np.why[0] = 0; np.at = now; np_write(); np_said("none"); } np.next = 0; return; }
		np.next = now + 2; return;
	}
	if (!net[0]) return;
	if (!access(NP_FAST, F_OK) && !strcmp(np.state, "signin") && np.next > now + 10) np.next = now + 10;
	if (asked || (np.next && now >= np.next)) { np.next = now + 60; np_start(); }
}
/* GET net/portal: the state (1.6.4 Part 16: with "why", the reason when it is none on a network). POST net/portal?check=1 (check now), ?fast=1 (the sign-in window is open: every 10 s for up to 10
   minutes), ?on=0|1 (Settings › Privacy: the whole computer's; either way only fewer or the usual requests, never another address) */
static void api_netportal(struct req *r)
{
	if (!strcmp(r->method, "POST")) {
		const char *c = qparam(r->query, "check"), *f = qparam(r->query, "fast"), *on = qparam(r->query, "on");
		if (on && *on) {
			if (*on == '0') { mkdir(PERSIST "/etc", 0755); write_str(NP_OFF, "off\n"); } else { unlink(NP_OFF); write_str(NP_NOW, "1"); }
		}
		if (f && *f == '1') { write_str(NP_FAST, "1"); write_str(NP_NOW, "1"); }
		if (c && *c == '1') write_str(NP_NOW, "1");
		reply_ok(r->fd, "ok"); return;
	}
	char *t = slurp(NP_STATE, NULL);
	str s = {0}; sadd(&s, "{\"ok\":true,\"check\":%s,\"portal\":%s}", access(NP_OFF, F_OK) ? "true" : "false", t && *t == '{' ? t : "{\"state\":\"none\",\"url\":\"\",\"since\":0,\"network\":\"\",\"why\":\"\"}");
	free(t); reply_json(r->fd, &s);
}
