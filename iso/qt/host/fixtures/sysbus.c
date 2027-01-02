/* iso/qt/host/debsysbus165_t.sh's program: rudolf-sysbus.c's readers under AddressSanitizer and UBSan, without its processes.
 *   sysbus msgs SEED N     a program's messages and sign-ins, whole and broken: all that is answered must be D-Bus as its signature says
 *   sysbus bluez SEED N    BlueZ's list, whole and broken: what is made of it as well; the whole one is printed first, as lines
 *   sysbus walls | gwalls  what each of the two processes can still do once it has its walls (run as root)
 * GPL-2.0-or-later */
#define SB_NOMAIN
#include "../../../sys/rudolf-sysbus.c"
static unsigned long long R; static unsigned rnd(unsigned n) { R ^= R << 13; R ^= R >> 7; R ^= R << 17; return (unsigned)(R % n); }
static void bad(const char *w) { printf("BAD %s\n", w); exit(1); }
/* each message in B is whole, and its body is what its signature says, to the last byte; how many */
static int check(const unsigned char *b, size_t n)
{
	int k = 0;
	while (n) {
		long l = m_len(b, n); if (l <= 0 || (size_t)l > n) bad("a message of ours that is not whole");
		dmsg m; if (m_read(&m, b, (size_t)l)) bad("a message of ours that is none");
		rd r = { m.body, m.blen, 0, m.le, 0 }; for (const char *s = m.sig; *s; s += sig_one(s, 0)) { if (!sig_one(s, 0)) bad("a signature of ours"); r_skip(&r, s, 0); }
		if (r.bad || r.p != r.n) bad("a body of ours that is not its signature's");
		b += l; n -= (size_t)l; k++;
	}
	return k;
}
static char *sample(void)
{
	wb w = {0}; f_login(&w); f_line(&w, "S\t" BZN "\t/"); f_line(&w, "O\t/org/bluez/hci0"); f_line(&w, "I\torg.bluez.Adapter1"); f_line(&w, "P\tUUIDs\tas\ta\x1f""bb"); f_line(&w, "P\tPowered\tb\t1"); f_line(&w, "I\torg.bluez.Empty1");
	f_line(&w, "S\t" NMN "\t/org/freedesktop"); f_line(&w, "O\t/org/freedesktop/NetworkManager"); f_line(&w, "I\t" NMN); f_line(&w, "P\tState\tu\t70"); f_line(&w, "P\tStateReason\t(uu)\t1\x1f""2"); f_line(&w, "P\tConnectivity\tu\t4"); f_line(&w, "P\tDevices\tao\t"); f_line(&w, "P\tQ\tq\t7"); f_line(&w, "P\tY\ty\t7"); f_line(&w, "P\tI\ti\t-1");
	f_line(&w, "S\t" UDN "\t/org/freedesktop/UDisks2"); f_line(&w, "O\t/org/freedesktop/UDisks2/Manager"); f_line(&w, "I\t" UDN ".Manager"); f_line(&w, "P\tDevice\tay\t/dev/x"); f_line(&w, "P\tSymlinks\taay\t/a\x1f/b"); f_line(&w, "P\tSize\tt\t18446744073709551615");
	w_raw(&w, "", 1); return (char *)w.b;
}
static unsigned char OUT[1 << 21];
static size_t out(int f) { size_t n = 0; ssize_t g; while (n < sizeof OUT && (g = recv(f, OUT + n, sizeof OUT - n, MSG_DONTWAIT)) > 0) n += (size_t)g; return n; }
static void call(wb *w, const char *dest, const char *path, const char *iface, const char *mem, const char *sig, const char *a, const char *b)
{
	wb y = {0}; if (a) { if (*sig == 'u') w_u32(&y, (uint32_t)atoi(a)); else w_str(&y, a); } if (b) w_str(&y, b); w_msg(w, 1, 0, 1 + rnd(1000), 0, path, iface, mem, NULL, dest, NULL, sig, &y); free(y.b);
}
static void msgs(long n)
{
	static const char *const D[] = { BUS, BZN, NMN, UDN, LGN, ":1.1", "org.example.No", NULL }, *const P[] = { "/", "/org/freedesktop", "/org/freedesktop/DBus", "/org/bluez/hci0", "/org/freedesktop/NetworkManager", "/org/freedesktop/UDisks2", "/org/freedesktop/UDisks2/Manager", "/org/freedesktop/login1", "/org/freedesktop/login1/session/self", "/x" },
		*const M[] = { "Hello", "ListNames", "GetAll", "Get", "GetManagedObjects", "Introspect", "AddMatch", "RemoveMatch", "GetNameOwner", "GetConnectionCredentials", "GetConnectionUnixUser", "RequestName", "ListSessions", "ListUsers", "ListSeats", "GetSession", "GetUser", "GetDevices", "GetBlockDevices", "state", "PowerOff", "Pair", "Ping", "GetPermissions", "ListInhibitors", "CanReboot", "StartServiceByName" },
		*const A[] = { "", BUS, BZN, NMN, UDN ".Manager", LGN ".Session", "type='signal'", "type='signal',sender='" BZN "',arg0='x\\'y'", "org.bluez.Adapter1", "1", "1000" }, *const Q[] = { "State", "UUIDs", "User", "Sessions", "Symlinks", "Features", "x" };
	long said = 0, lines = 0; ACCT = 1001; snap_read(&NOW, sample()); ready = 1; NC = 1; C[0].fd = -1; int s[2] = { -1, -1 };
	for (long i = 0; i < n; i++) {
		if (C[0].fd < 0) { if (s[1] >= 0) close(s[1]); if (socketpair(AF_UNIX, SOCK_STREAM, 0, s)) bad("sockets"); memset(&C[0], 0, sizeof C[0]); C[0].fd = s[0]; C[0].uid = rnd(2) ? 1001 : 200000; int z = 1 << 20; setsockopt(s[0], SOL_SOCKET, SO_SNDBUF, &z, sizeof z); }
		cli *c = &C[0]; wb w = {0};
		if (c->st < ST_ON) { static const char *const X[] = { "AUTH EXTERNAL 31303030\r\n", "AUTH EXTERNAL\r\n", "DATA\r\n", "NEGOTIATE_UNIX_FD\r\n", "BEGIN\r\n", "AUTH\r\n", "CANCEL\r\n", "AUTH EXTERNAL 30\r\nNEGOTIATE_UNIX_FD\r\nBEGIN\r\n", "x\r\n" }; if (c->st == ST_NUL) w_raw(&w, "", 1); const char *x = X[rnd(9)]; w_raw(&w, x, strlen(x)); }
		else for (int k = 1 + (int)rnd(3); k; k--) {
			const char *m = c->st == ST_ON && rnd(4) ? "Hello" : M[rnd(sizeof M / sizeof *M)]; int props = !strncmp(m, "GetAll", 6) || !strcmp(m, "Get"); w_align(&w, 1);
			wb one = {0}; call(&one, c->st == ST_ON ? BUS : D[rnd(8)], P[rnd(10)], props ? PROPS : rnd(3) ? NULL : A[rnd(11)], m, !strcmp(m, "Get") ? "ss" : !strcmp(m, "GetUser") ? "u" : rnd(5) ? "s" : "", A[rnd(11)], !strcmp(m, "Get") ? Q[rnd(7)] : NULL);
			w_raw(&w, one.b, one.n); free(one.b);
		}
		if (rnd(3)) { int k = (int)rnd(4); while (k--) { unsigned at = rnd((unsigned)w.n); switch (rnd(4)) { case 0: w.b[at] = (unsigned char)rnd(256); break; case 1: w.b[at] ^= (unsigned char)(1u << rnd(8)); break; case 2: w.b[at] = 0xff; break; default: w.n = at ? at : 1; } } }
		unsigned char *e = malloc(c->il + w.n); if (c->il) memcpy(e, c->in, c->il); memcpy(e + c->il, w.b, w.n); free(c->in); c->in = e; c->il += w.n; c->ic = c->il; free(w.b);   /* (its bytes alone, so that one read past them is seen) */
		int was = c->st; cli_work(c); size_t g = out(s[1]); if (was >= ST_ON) said += check(OUT, g); else lines += g > 0;
		if (c->fd >= 0 && c->il > 70000) cli_end(c);
	}
	printf("%ld answers, each whole; %ld sign-in lines\n", said, lines);
}
static void var(wb *w, const char *k, const char *s, const char *v) { w_align(w, 8); w_str(w, k); w_var(w, s, v); }
static void dev(wb *w, const char *path, const char *name, int paired)
{
	w_align(w, 8); w_str(w, path); warr o = w_arr(w, 8); w_align(w, 8); w_str(w, "org.bluez.Device1"); warr p = w_arr(w, 8);
	var(w, "Name", "s", name); var(w, "RSSI", "q", "9"); var(w, "Appearance", "q", "961"); var(w, "UUIDs", "as", "0000110b-0000-1000-8000-00805f9b34fb\x1f""0000110e-0000-1000-8000-00805f9b34fb"); w_align(w, 8); w_str(w, "ManufacturerData"); w_sig(w, "a{qv}"); warr d = w_arr(w, 8); w_align(w, 8); { unsigned short q = 76; w_raw(w, &q, 2); } w_var(w, "ay", "secret"); w_end(w, d);
	var(w, "Paired", "b", paired ? "1" : "0"); var(w, "Adapter", "o", "/org/bluez/hci0"); w_end(w, p); w_align(w, 8); w_str(w, "org.bluez.Battery1"); p = w_arr(w, 8); var(w, "Percentage", "y", "80"); w_end(w, p);
	w_align(w, 8); w_str(w, "org.bluez.MediaControl1"); p = w_arr(w, 8); var(w, "Player", "o", "/org/bluez/hci0/p"); w_end(w, p); w_end(w, o);
}
static void bluez(long n)
{
	wb b = {0}; warr a = w_arr(&b, 8); w_align(&b, 8); w_str(&b, "/org/bluez/hci0"); warr o = w_arr(&b, 8); w_align(&b, 8); w_str(&b, "org.bluez.Adapter1"); warr p = w_arr(&b, 8); var(&b, "Address", "s", "00:11:22:33:44:55"); var(&b, "Powered", "b", "1"); w_end(&b, p); w_end(&b, o);
	dev(&b, "/org/bluez/hci0/dev_1", "Mine\t\n\x1f\xff\xc0\xaf \xe6\x97\xa5", 1); dev(&b, "/org/bluez/hci0/dev_2", "NEIGHBOUR", 0); w_end(&b, a);
	long ok = 0;
	for (long i = 0; i <= n; i++) {
		size_t l = b.n; unsigned char *e = malloc(l); memcpy(e, b.b, l); if (i) for (int k = 1 + (int)rnd(4); k; k--) { unsigned at = rnd((unsigned)l); if (rnd(5)) e[at] = rnd(2) ? (unsigned char)rnd(256) : e[at] ^ (unsigned char)(1u << rnd(8)); else l = at ? at : 1; }
		wb w = {0}; rd r = { e, l, 0, 1, 0 }; f_line(&w, "S\t" BZN "\t/"); size_t at = w.n; if (f_bluez(&w, &r)) w.n = at; else ok++;
		w_raw(&w, "", 1); if (!i) printf("%s", (char *)w.b);
		for (char *q = (char *)w.b; *q; q++) if ((unsigned char)*q < 32 && !strchr("\t\n\x1f", *q)) bad("a control character let through");
		snap s; snap_read(&s, (char *)w.b); wb z = {0}, m = {0}; warr t = w_arr(&z, 8); for (int k = 0; k < s.n;) { w_align(&z, 8); w_str(&z, s.r[k].path); k = w_ifaces(&z, &s, k); } w_end(&z, t);
		w_msg(&m, 2, 1, 1, 1, NULL, NULL, NULL, NULL, ":1.100", ":1.1", "a{oa{sa{sv}}}", &z); check(m.b, m.n); free(z.b); free(m.b); snap_free(&s); free(e);
	}
	printf("%ld of %ld broken lists could still be read, each answer whole\n", ok - 1, n); free(b.b);
}
static void walls(int g)
{
	int s[2]; if (socketpair(AF_UNIX, SOCK_STREAM, 0, s)) bad("sockets"); int e = open("/etc/hostname", O_RDONLY); if (e >= 0) close(e);
	if (g ? gather_walls() : serve_walls()) bad("no walls");
	char o[600]; int n = 0, r;
#define TRY(w, x) errno = 0, r = (int)(x), n += snprintf(o + n, sizeof o - (size_t)n, "%s=%d ", w, r >= 0)
	TRY("read-etc", open("/etc/hostname", O_RDONLY)); TRY("read-shadow", open("/etc/shadow", O_RDONLY)); TRY("write-etc", open("/etc/rudolf-test", O_WRONLY | O_CREAT, 0600)); TRY("read-sys", open("/sys/class/net", O_RDONLY | O_DIRECTORY)); TRY("write-sys", open("/sys/class/net/lo/mtu", O_WRONLY));
	TRY("unix-socket", socket(AF_UNIX, SOCK_STREAM, 0)); TRY("fork", syscall(SYS_clone, SIGCHLD, 0, 0, 0, 0)); TRY("exec", execl("/bin/true", "true", (char *)NULL)); TRY("kill", kill(getppid(), 0)); TRY("ptrace", syscall(SYS_ptrace, 16, getppid(), 0, 0)); TRY("mount", syscall(SYS_mount, "x", "/mnt", "tmpfs", 0, 0)); TRY("root-again", setresuid(0, 0, 0)); TRY("setns", syscall(SYS_setns, 0, 0)); TRY("say", send(s[0], "x", 1, 0));
	(void)!write(1, o, (size_t)n); (void)!write(1, "\n", 1); _exit(0);
}
int main(int argc, char **argv) { R = argc > 2 ? strtoull(argv[2], NULL, 10) * 2654435761u + 1 : 1; long n = argc > 3 ? atol(argv[3]) : 1000; if (argc < 2) return 2; if (strstr(argv[1], "walls")) walls(*argv[1] == 'g'); if (!strcmp(argv[1], "msgs")) msgs(n); else bluez(n); return 0; }
