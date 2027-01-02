/* iso/qt/host/debsvcunit165_t.sh's program: rudolf-svcunit.h's readers asked what they make of a text.
 *   svcunit checks            fixed cases      svcunit cal SPEC AFTER     the next time (seconds), or "bad"
 *   svcunit span TEXT         microseconds     svcunit fuzz SEED N FILE... broken copies of the files read whole, N of them
 * GPL-2.0-or-later */
#define _GNU_SOURCE
#include "../../../sys/rudolf-svcunit.h"
static int n, bad; static char got[2000];
static void ok(const char *what, int y) { n++; if (!y) { bad++; printf("FAIL %s - %s\n", what, got); } }
static const char *cmd(const char *s, char *const *env)
{
	su_cmd c; got[0] = 0; int r, k = 0;
	while ((r = su_cmd_next(&s, &c)) > 0) { if (!c.lit && su_vars(&c.w, env)) { strcat(got, "!"); break; } if (k++) strcat(got, " ; "); if (c.ign) strcat(got, "-"); if (c.full) strcat(got, "+"); if (c.arg0) strcat(got, "@"); for (int i = 0; i < c.w.n; i++) { strcat(got, "["); strncat(got, c.w.v[i], 300); strcat(got, "]"); } su_words_free(&c.w); }
	if (r < 0) strcat(got, "broken"); return got;
}
static su_unit unit(const char *name, const char *t) { su_unit u; memset(&u, 0, sizeof u); snprintf(u.name, sizeof u.name, "%s", name); su_parse(&u, t, strlen(t), "test"); return u; }
static int nodev(const char *p) { return !strcmp(p, "/dev/null"); }
static const char *refused(const char *t, int user) { su_unit u = unit("a.service", t); got[0] = 0; if (!su_refuse(&u, user, nodev, got, sizeof got)) strcpy(got, "no"); su_free(&u); return got; }
static unsigned rs; static unsigned rnd(void) { rs = rs * 1103515245u + 12345u; return rs >> 8 & 0xffffff; }
static void read_whole(su_unit *u)
{
	su_spec x = {u->name, "/root", "root", "0", "0", "/run", "/var/lib", "/var/cache", "/var/log", "/etc", "h"}; char w[500], big[900]; char *env[] = {"A=1 2  3", "B=", "LONG=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", NULL};
	su_refuse(u, 0, nodev, w, sizeof w); su_refuse(u, 1, nodev, w, sizeof w); su_undone(u, 0, big, sizeof big); su_undone(u, 1, w, sizeof w);
	for (int i = 0; i < u->n; i++) { char b; char *e = su_expand(u->kv[i].val, &x, &b); const char *s = e ? e : u->kv[i].val; su_cmd c; while (su_cmd_next(&s, &c) > 0) { su_vars(&c.w, env); su_words_free(&c.w); } free(e);
		su_words q; if (su_split(u->kv[i].val, &q) >= 0) su_words_free(&q); su_time(u->kv[i].val); su_cal k; if (!su_cal_parse(u->kv[i].val, &k)) su_cal_next(&k, (time_t)rnd() * 97); }
}
int main(int argc, char **argv)
{
	if (argc == 4 && !strcmp(argv[1], "cal")) { su_cal c; if (su_cal_parse(argv[2], &c)) puts("bad"); else printf("%lld\n", (long long)su_cal_next(&c, atoll(argv[3]))); return 0; }
	if (argc == 3 && !strcmp(argv[1], "span")) { printf("%lld\n", su_time(argv[2])); return 0; }
	if (argc > 4 && !strcmp(argv[1], "fuzz")) {
		rs = (unsigned)atoi(argv[2]); int reads = atoi(argv[3]), nf = argc - 4; static char b[SU_MAXFILE * 2];
		static const char *const BITS[] = {"\\", "\"", "'", "%", "%i", "${", "$", "}", "[", "]", "=", "\n", "\\\n", ";", "\0", "\xff", "@", "*", "..", "/", ",", "99999999999999999999", "-", ":", "ExecStart=", "[Service]\n", "OnCalendar=", "Mon..", "*-*-* *:*:*/0", "\\x", "\\7"};
		for (int i = 0; i < reads; i++) { FILE *f = fopen(argv[4 + i % nf], "rb"); if (!f) return 2; size_t l = fread(b, 1, SU_MAXFILE, f); fclose(f);
			for (unsigned k = rnd() % 12 + 1; k; k--) { size_t at = l ? rnd() % l : 0; const char *s = BITS[rnd() % (sizeof BITS / sizeof *BITS)]; size_t m = strlen(s); if (!m) m = 1; switch (rnd() % 4) { case 0: if (l) b[at] = (char)rnd(); break; case 1: l = at; break; case 2: if (l + m < sizeof b) { memmove(b + at + m, b + at, l - at); memcpy(b + at, s, m); l += m; } break; default: if (at + m <= l) memcpy(b + at, s, m); } }
			su_unit u; memset(&u, 0, sizeof u); snprintf(u.name, sizeof u.name, "%s", i % 3 ? "a@b-c\\x2fd.service" : "x.timer"); char *h = malloc(l ? l : 1); memcpy(h, b, l); su_parse(&u, h, l, "fuzz"); free(h); read_whole(&u); su_free(&u); }
		printf("%d read\n", reads); return 0;
	}
	char *env[] = {"ONE=1", "TWO=a  b", "EMPTY=", NULL};
#define C(t, w) ok("command " t, !strcmp(cmd(t, env), w))
	C("/bin/a b  c", "[/bin/a][b][c]"); C("/bin/a \"b c\" 'd \"e' f\\x20g", "[/bin/a][b c][d \"e][f g]"); C("-/bin/a", "-[/bin/a]"); C("@/bin/a x y", "@[/bin/a][x][y]"); C("+-/bin/a", "-+[/bin/a]"); C("/bin/a $TWO ${TWO} x${ONE}y $ONE", "[/bin/a][a][b][a  b][x1y][1]");
	C("/bin/a $NONE ${NONE} $EMPTY", "[/bin/a][]"); C(":/bin/a $ONE ${ONE}", "[/bin/a][$ONE][${ONE}]"); C("/bin/a $$HOME x$$ $", "[/bin/a][$HOME][x$][$]"); C("/bin/a ; /bin/b c", "[/bin/a] ; [/bin/b][c]"); C("/bin/a \\; ';'", "[/bin/a][;][;]"); C("/bin/a \"b", "broken"); C("/bin/a \\", "broken"); C("/bin/a \\d+", "[/bin/a][\\d+]"); C("-", "broken"); C("", "");
	{ su_unit u = unit("x.service", "# c\nlost=1\n[Unit]\nDescription = A b \n[Service]\nExecStart=/a \\\n# between\n  --b\\\n\n; c\nEnvironment=A=1\nEnvironment=B=2\nAfter\n[Install]\nWantedBy=x\n"); const char *v[9]; snprintf(got, sizeof got, "%d", u.n);
	  ok("a file's keys, a line gone on with, comments between", u.n == 5 && !strcmp(su_get(&u, "Unit", "Description"), "A b") && !strncmp(su_get(&u, "Service", "ExecStart"), "/a ", 3) && strstr(su_get(&u, "Service", "ExecStart"), "--b") && su_list(&u, "Service", "Environment", v, 9) == 2);
	  su_parse(&u, "[Service]\nEnvironment=\nEnvironment=C=3\n", 39, "drop-in"); ok("an empty value takes back those before it", su_list(&u, "Service", "Environment", v, 9) == 1 && !strcmp(v[0], "C=3")); su_free(&u); }
	{ su_unit u; memset(&u, 0, sizeof u); ok("a file with a zero byte is refused", su_parse(&u, "[Unit]\na=\0b\n", 12, "z") < 0 && *u.bad); su_free(&u); }
	ok("names", su_name_ok("a.service") && su_name_ok("a@b\\x2d.service") && !su_name_ok("../a.service") && !su_name_ok("a/b.service") && !su_name_ok("-a.service") && !su_name_ok(".service") && !su_name_ok("a.exe") && !su_name_ok("a b.service") && !su_name_ok(""));
	{ su_spec x = {"foo@b-c.service", "/h", "u", "1", "2", "/run", "/s", "/c", "/l", "/e", "host"}; char b = 0; char *e = su_expand("%n|%N|%p|%i|%I|%%|%h|%t|%H", &x, &b); snprintf(got, sizeof got, "%s", e ? e : "-"); ok("%-words", !strcmp(got, "foo@b-c.service|foo@b-c|foo|b-c|b/c|%|/h|/run|host")); free(e); ok("an unknown %-word is refused, and named", !su_expand("a%z", &x, &b) && b == 'z'); ok("a % at the end is refused", !su_expand("a%", &x, &b)); }
#define R(t, u, w) ok("refused " t, strstr(refused(t, u), w) != NULL)
#define E "[Service]\nExecStart=/bin/a\n"
	R(E, 0, "no"); R(E "AmbientCapabilities=CAP_CHOWN CAP_NET_ADMIN", 0, "CAP_NET_ADMIN"); R(E "CapabilityBoundingSet=CAP_SYS_TIME", 0, "CAP_SYS_TIME"); R(E "CapabilityBoundingSet=~CAP_SYS_TIME", 0, "no"); R(E "CapabilityBoundingSet=CAP_NET_BIND_SERVICE", 0, "no"); R(E "AmbientCapabilities=CAP_NET_RAW\nAmbientCapabilities=", 0, "no");
	R(E "DeviceAllow=/dev/kvm rw", 0, "/dev/kvm"); R(E "DeviceAllow=/dev/null rw", 0, "no"); R(E "DeviceAllow=char-rtc", 0, "char-rtc"); R(E "Type=dbus\nBusName=a.b", 0, "D-Bus"); R(E "DynamicUser=yes", 0, "DynamicUser"); R(E "User=x", 1, "never as another"); R(E "User=x", 0, "no"); R(E "ExecStart=/bin/b", 0, "more than one"); R(E "Type=oneshot\nExecStart=/bin/b", 0, "no"); R("[Service]\nType=simple", 0, "nothing to start");
	R("[Unit]\nRequires=a.socket\n" E, 0, "a.socket"); R("[Unit]\nWants=a.socket\n" E, 0, "no"); R("[Service]\nExecStart=-/usr/lib/systemd/systemd-x", 0, "part of systemd"); R(E "RootImage=/x", 0, "RootImage"); R(E "TTYPath=/dev/tty1", 0, "console");
	printf("%d/%d\n", n - bad, n); return bad != 0;
}
