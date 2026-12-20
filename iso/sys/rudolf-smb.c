/* rudolf-smb - sharing a folder with other computers on the network: the "smb" root helper for rudolfd (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 23; the owner's decisions of 2026-12-20). GPL-2.0-or-later.
 *
 *   smb start ACCT     the account's shares served (stdin: the lines below); a server already running for it is restarted
 *   smb stop ACCT      its server stopped, its settings taken away
 *   smb status ACCT    {"running":true|false,"pid":N,"shares":N}
 *   smb passwd ACCT    the account's share password set (stdin: one line, the password; never an argument, a file or a log)
 *   smb check ACCT     whether a share password is set: {"password":true|false}
 *
 * start's lines (each checked here again: this helper never trusts rudolfd):
 *   name NAME                     the name the other computer signs in with ([a-z0-9._-], 1-32, not a system name)
 *   iface IFACE                   the network the server listens on only (an interface's name); no other is ever served
 *   share NAME<TAB>PATH<TAB>RW<TAB>GUEST
 *                                 NAME [A-Za-z0-9 _-] 1-40; PATH a folder inside the account's own home (/home/ACCT/...),
 *                                 not the home itself, no hidden name on the way, no link anywhere on it, owned by the
 *                                 account; RW 0|1; GUEST 0|1 (a guest share is read-only, whatever RW says). At most 16.
 *
 * The server is Samba's smbd (the owner, 2026-12-20: "Samba", over the kernel's ksmbd: a bug in it stays in one confined
 * program). How it is held:
 *   - SMB 3 only (never SMB 1 or 2), signing required, encryption required; NTLMv2 only; no printers, no NetBIOS, no home
 *     shares, no user shares; listening on the one network given (bind interfaces only), on port 445.
 *   - Files are read and written as the account's own Linux user (force user/group): a client reaches nothing the account
 *     could not. Hidden names (.ssh, .config, ...) are never shown or reached (veto files); links are never followed (wide
 *     links and follow symlinks off), so nothing outside the shared folder can be reached through one.
 *   - The other computer signs in with the account's share password, set here from standard input and kept hashed in
 *     Samba's own passdb (its NT hash, MD4: the plan says so), in PERSIST/var/lib/rudolf-smb/ACCT; never the account's
 *     Rudolf OS password. Guests only for a share marked guest, and then read-only.
 *   - smbd runs confined: its capabilities cut to what it needs to act as the account and to listen (setuid, setgid,
 *     net_bind_service, dac_read_search to reach the account's 0700 home before it becomes the account), no_new_privs,
 *     and with the confinement switch on Landlock: the system read and run, its own folders written, each shared folder
 *     read (or written, for a read-and-write share), nothing else of the account's home or any other.
 * The firewall's opening (port 445, the local network only, never a public one) and when sharing stops (sign-out, or the
 * screen's lock as Settings says) are rudolfd's (rudolfd-smb.inc); this helper only starts and stops the server.
 *
 * Tests: iso/qt/host/smbserve164_t.sh builds it with -DRR_TEST and runs a real smbclient against it. */
#define _GNU_SOURCE
#include "rudolf-root.h"
#include "rudolf-confine.h"
#include <ctype.h>
#include <dirent.h>
#include <grp.h>
#include <pwd.h>
#include <signal.h>
#include <sys/wait.h>
#include <sys/stat.h>
#include <time.h>
#ifndef RUDOLFD_CONFINE
#define RUDOLFD_CONFINE "log"
#endif
#define SMB_MAXSHARES 16
#define SMB_LINE 1200

static const char *run_dir(void) { return rr_env("RR_TEST_SMB_RUN", "/run/rudolf/smb"); }
static const char *keep_dir(void) { static char k[300]; snprintf(k, sizeof k, "%s", rr_env("RR_TEST_SMB_KEEP", access("/persist", F_OK) ? "/run/rudolf/smb-keep" : "/persist/var/lib/rudolf-smb")); return k; }
static const char *homes(void) { return rr_env("RR_TEST_SMB_HOMES", "/home"); }
static const char *smbd_bin(void) { return rr_env("RR_TEST_SMBD", "/usr/sbin/smbd"); }
static const char *pdb_bin(void) { return rr_env("RR_TEST_PDBEDIT", "/usr/bin/pdbedit"); }
static const char *port(void) { return rr_env("RR_TEST_SMB_PORT", "445"); }
static const char *smb_user(void) { return rr_env("RR_TEST_SMB_USER", "rudolf-smb"); }   /* (the Linux user Samba's passdb names: no login, no home) */
static const char *confine_mode(void) { return rr_env("RR_TEST_SMB_CONFINE", ""); }
static const char *smbad_bin(void) { return rr_env("RR_TEST_SMBAD", "/usr/lib/rudolf/rudolf-smbad"); }   /* (1.6.4 Part 23: being found on the network) */

static void die(int code, const char *m) { fprintf(stderr, "%s\n", m); exit(code); }

/* ---- what is checked ---- */
static int acct_ok(const char *a)
{
	if (strncmp(a, "acct", 4) || strlen(a) < 5 || strlen(a) > 10) return 0;
	for (const char *p = a + 4; *p; p++) if (!isdigit((unsigned char)*p)) return 0;
	return 1;
}
static int name_ok(const char *n)
{
	size_t L = strlen(n); if (L < 1 || L > 32) return 0;
	for (const char *p = n; *p; p++) if (!(islower((unsigned char)*p) || isdigit((unsigned char)*p) || strchr("._-", *p))) return 0;
	static const char *const BAD[] = { "root", "nobody", "guest", "admin", "administrator", "rudolf", "rudolf-smb", "daemon", "bin", "sys", NULL };
	for (int i = 0; BAD[i]; i++) if (!strcmp(n, BAD[i])) return 0;
	return n[0] != '.' && n[0] != '-';
}
static int iface_ok(const char *i)
{
	size_t L = strlen(i); if (L < 1 || L > 15) return 0;
	for (const char *p = i; *p; p++) if (!(isalnum((unsigned char)*p) || *p == '-' || *p == '_' || *p == '.')) return 0;
	char p[300]; snprintf(p, sizeof p, "%s/%s", rr_env("RR_TEST_SMB_NETDIR", "/sys/class/net"), i);
	return !access(p, F_OK);
}
/* the computer's name on the network (mDNS's HOST.local, WS-Discovery's, Samba's NetBIOS-length limit): 1 to 15 letters, digits
   and inner hyphens */
static int host_ok(const char *h)
{
	size_t L = strlen(h);
	return L && L <= 15 && strspn(h, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-") == L && h[0] != '-' && h[L - 1] != '-';
}
static int sharename_ok(const char *n)
{
	size_t L = strlen(n); if (L < 1 || L > 40 || n[0] == ' ' || n[L - 1] == ' ') return 0;
	for (const char *p = n; *p; p++) if (!(isalnum((unsigned char)*p) || *p == ' ' || *p == '_' || *p == '-')) return 0;
	static const char *const BAD[] = { "global", "homes", "printers", "print$", "ipc$", NULL };
	for (int i = 0; BAD[i]; i++) if (!strcasecmp(n, BAD[i])) return 0;
	return 1;
}
/* a folder inside the account's home, not the home itself; every name on the way plain (no hidden, no ..), no link
   anywhere on it (realpath gives it back unchanged), a folder, the account's own */
static int path_ok(const char *p, const char *home, uid_t uid)
{
	size_t hl = strlen(home);
	if (strlen(p) > 900 || strncmp(p, home, hl) || p[hl] != '/' || !p[hl + 1] || strstr(p, "//") || strstr(p, "/.") || p[strlen(p) - 1] == '/') return 0;
	for (const char *c = p; *c; c++) if ((unsigned char)*c < 0x20 || *c == '\\' || *c == '%' || *c == '"') return 0;   /* (no smb.conf variables, quotes or control characters) */
	char r[PATH_MAX]; if (!realpath(p, r) || strcmp(r, p)) return 0;
	struct stat st; if (lstat(p, &st) || !S_ISDIR(st.st_mode) || st.st_uid != uid) return 0;
	return 1;
}

struct share { char n[48], p[920]; int rw, guest; };
struct conf { char acct[16], name[40], iface[20], home[300], host[16]; uid_t uid; gid_t gid; struct share s[SMB_MAXSHARES]; int ns; };

static void acct_load(struct conf *c, const char *acct)
{
	if (!acct_ok(acct)) die(2, "not an account");
	snprintf(c->acct, sizeof c->acct, "%s", acct);
	struct passwd *pw = getpwnam(acct); if (!pw || pw->pw_uid < 1001 || pw->pw_uid > 60000) die(2, "no such account");
	c->uid = pw->pw_uid; c->gid = pw->pw_gid; snprintf(c->home, sizeof c->home, "%s/%s", homes(), acct);
}
static void paths(const char *acct, const char *what, char *o, size_t n) { snprintf(o, n, "%s/%s%s", run_dir(), acct, what); }

/* ---- smb.conf ---- */
static int write_conf(const struct conf *c, int serve)
{
	char d[400], f[440], t[460], keep[400];
	paths(c->acct, ".d", d, sizeof d); snprintf(keep, sizeof keep, "%s/%s", keep_dir(), c->acct);
	mkdir(run_dir(), 0700); mkdir(d, 0700);
	const char *sub[] = { "lock", "state", "cache", "pid", "ncalrpc", "log", NULL };
	for (int i = 0; sub[i]; i++) { char s[500]; snprintf(s, sizeof s, "%s/%s", d, sub[i]); mkdir(s, 0700); }
	char kp[300]; snprintf(kp, sizeof kp, "%s", keep_dir()); char *sl = kp; while ((sl = strchr(sl + 1, '/'))) { *sl = 0; mkdir(kp, 0755); *sl = '/'; } mkdir(kp, 0700); mkdir(keep, 0700);
	int guest = 0; for (int i = 0; i < c->ns; i++) guest |= c->s[i].guest;
	paths(c->acct, ".conf", f, sizeof f); snprintf(t, sizeof t, "%s.new", f);
	FILE *o = fopen(t, "w"); if (!o) return -1; fchmod(fileno(o), 0600);
	char map[460]; paths(c->acct, ".map", map, sizeof map);
	fprintf(o, "# Rudolf OS's share server for %s (rudolf-smb): written here, never edited\n[global]\n", c->acct);
	/* (signing and encryption need a session key, which a guest has not: with a guest share they are required share by share
	   instead -- every share with a password still requires both -- and the guest share alone has neither) */
	fprintf(o, "  server role = standalone server\n  server min protocol = SMB3\n  server signing = %s\n  server smb encrypt = %s\n", guest ? "default" : "mandatory", guest ? "if_required" : "required");
	fprintf(o, "  ntlm auth = ntlmv2-only\n  lanman auth = no\n  disable netbios = yes\n  smb ports = %s\n", port());
	if (serve) fprintf(o, "  interfaces = %s\n  bind interfaces only = yes\n", c->iface);
	if (serve && c->host[0]) fprintf(o, "  netbios name = %s\n", c->host);   /* (the name other computers are shown: rudolf-smbad's too) */
	else fprintf(o, "  interfaces = 127.0.0.1\n  bind interfaces only = yes\n");
	fprintf(o, "  load printers = no\n  printing = bsd\n  printcap name = /dev/null\n  disable spoolss = yes\n  usershare max shares = 0\n");
	fprintf(o, "  passdb backend = tdbsam:%s/passdb.tdb\n  private dir = %s\n  username map = %s\n", keep, keep, map);
	fprintf(o, "  lock directory = %s/lock\n  state directory = %s/state\n  cache directory = %s/cache\n  pid directory = %s/pid\n  ncalrpc dir = %s/ncalrpc\n", d, d, d, d, d);
	fprintf(o, "  log file = %s/log/smbd.log\n  logging = file\n  max log size = 500\n  log level = 1\n", d);
	fprintf(o, "  map to guest = %s\n  guest account = %s\n  restrict anonymous = 2\n", guest ? "Bad User" : "Never", smb_user());
	fprintf(o, "  unix extensions = no\n  wide links = no\n  follow symlinks = no\n  allow insecure wide links = no\n  hide dot files = yes\n  veto files = /.*/\n  delete veto files = no\n");
	fprintf(o, "  server multi channel support = no\n  dns proxy = no\n  host msdfs = no\n  smb1 unix extensions = no\n  server services = smb\n");
	for (int i = 0; serve && i < c->ns; i++) {
		const struct share *s = &c->s[i]; int ro = s->guest || !s->rw;
		struct group *g = getgrgid(c->gid);
		fprintf(o, "\n[%s]\n  path = %s\n  read only = %s\n  force user = %s\n", s->n, s->p, ro ? "yes" : "no", c->acct);
		if (g && g->gr_name && strspn(g->gr_name, "abcdefghijklmnopqrstuvwxyz0123456789_-") == strlen(g->gr_name)) fprintf(o, "  force group = %s\n", g->gr_name);
		fprintf(o, "  create mask = 0644\n  directory mask = 0755\n  browseable = yes\n");
		if (s->guest) fprintf(o, "  guest ok = yes\n  guest only = yes\n  server smb encrypt = off\n");
		else fprintf(o, "  guest ok = no\n  valid users = %s\n  server smb encrypt = required\n", smb_user());
	}
	if (fclose(o)) return -1;
	/* (the name the other computer signs in with, mapped to the share user Samba's passdb has) */
	char mt[480]; snprintf(mt, sizeof mt, "%s.new", map); FILE *m = fopen(mt, "w"); if (!m) return -1; fchmod(fileno(m), 0600);
	fprintf(m, "%s = %s\n", smb_user(), c->name[0] ? c->name : smb_user()); if (fclose(m) || rename(mt, map)) return -1;
	return rename(t, f);
}

/* ---- confinement: what smbd and pdbedit run in ---- */
static void confine(const struct conf *c, int serve)
{
	uint64_t keep = serve ? ((1ULL << CAP_SETUID) | (1ULL << CAP_SETGID) | (1ULL << CAP_NET_BIND_SERVICE) | (1ULL << CAP_DAC_READ_SEARCH)) : 0;
	if (cf_caps(keep) < 0 && errno != EPERM) _exit(126);
	prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
	const char *cm = confine_mode(); int m = *cm ? cf_mode_parse(cm) : cf_mode_read(RUDOLFD_CONFINE, "/persist/etc/rudolf-confine");
	if (m != CF_ON) return;
	char d[400], keep_d[400]; paths(c->acct, ".d", d, sizeof d); snprintf(keep_d, sizeof keep_d, "%s/%s", keep_dir(), c->acct);
	struct cf_rule r[SMB_MAXSHARES + 12]; int n = 0;
	r[n++] = (struct cf_rule){ "/usr", CF_R | CF_FS_EXECUTE }; r[n++] = (struct cf_rule){ "/etc", CF_R };
	r[n++] = (struct cf_rule){ "/lib", CF_R | CF_FS_EXECUTE }; r[n++] = (struct cf_rule){ "/lib64", CF_R | CF_FS_EXECUTE };
	r[n++] = (struct cf_rule){ run_dir(), CF_W | CF_FS_MAKE_SOCK }; r[n++] = (struct cf_rule){ keep_d, CF_W };   /* (Samba's messaging: sockets in its lock folder) */
	r[n++] = (struct cf_rule){ "/proc", CF_R }; r[n++] = (struct cf_rule){ "/sys/devices/system/cpu", CF_R };
	r[n++] = (struct cf_rule){ "/dev/null", CF_WF }; r[n++] = (struct cf_rule){ "/dev/urandom", CF_R };
	for (int i = 0; serve && i < c->ns; i++) r[n++] = (struct cf_rule){ c->s[i].p, (c->s[i].rw && !c->s[i].guest) ? CF_W : CF_R };
	if (cf_landlock(r, n, "", CF_SCOPE_SIGNAL, 0, NULL) < 0) { rr_health("security", "the share server could not confine itself (Landlock: %s): not started", strerror(errno)); _exit(126); }
}

static pid_t pid_of(const char *acct)
{
	char d[400], p[460]; paths(acct, ".d", d, sizeof d); snprintf(p, sizeof p, "%s/pid/smbd.pid", d);
	FILE *f = fopen(p, "r"); if (!f) return 0; long v = 0; if (fscanf(f, "%ld", &v) != 1) v = 0; fclose(f);
	if (v <= 1) return 0;
	/* (smbd's own, still running: its program is smbd) */
	char e[64], x[PATH_MAX]; snprintf(e, sizeof e, "/proc/%ld/exe", v); ssize_t k = readlink(e, x, sizeof x - 1); if (k <= 0) return 0; x[k] = 0;
	char want[PATH_MAX]; if (!realpath(smbd_bin(), want)) snprintf(want, sizeof want, "%s", smbd_bin());
	return strcmp(x, want) ? 0 : (pid_t)v;
}

/* the finder (rudolf-smbad) the helper started for ACCT, still running: its pid, else 0 */
static pid_t smbad_pid(const char *acct)
{
	char d[400], p[460]; paths(acct, ".d", d, sizeof d); snprintf(p, sizeof p, "%s/pid/smbad.pid", d);
	FILE *f = fopen(p, "r"); if (!f) return 0; long v = 0; if (fscanf(f, "%ld", &v) != 1) v = 0; fclose(f);
	if (v <= 1) return 0;
	char e[64], x[PATH_MAX]; snprintf(e, sizeof e, "/proc/%ld/exe", v); ssize_t k = readlink(e, x, sizeof x - 1); if (k <= 0) return 0; x[k] = 0;
	char want[PATH_MAX]; if (!realpath(smbad_bin(), want)) snprintf(want, sizeof want, "%s", smbad_bin());
	return strcmp(x, want) ? 0 : (pid_t)v;
}
static void smbad_stop(const char *acct)
{
	pid_t p = smbad_pid(acct);
	if (p > 0) {   /* (SIGTERM: it says goodbye, mDNS and WS-Discovery, then exits) */
		char pp[64]; snprintf(pp, sizeof pp, "/proc/%d", (int)p); kill(p, SIGTERM);
		for (int i = 0; i < 30 && !access(pp, F_OK); i++) usleep(100000);
		if (!access(pp, F_OK)) kill(p, SIGKILL);
	}
	char d[400], f[460]; paths(acct, ".d", d, sizeof d); snprintf(f, sizeof f, "%s/pid/smbad.pid", d); unlink(f);
}
/* the finder started beside smbd: as the share user (no capabilities, no new privileges), its own session; it confines itself
   further once its sockets are bound (rudolf-smbad.c). Not finding it, or its failing, does not stop the sharing. */
static void smbad_start(const struct conf *c)
{
	if (access(smbad_bin(), X_OK)) return;
	struct passwd *pw = getpwnam(smb_user()); if (!pw || !pw->pw_uid) return;
	uid_t u = pw->pw_uid; gid_t g = pw->pw_gid;
	char d[400], pf[460]; paths(c->acct, ".d", d, sizeof d); snprintf(pf, sizeof pf, "%s/pid/smbad.pid", d);
	pid_t a = fork(); if (a < 0) return;
	if (!a) {
		setsid(); pid_t b = fork();
		if (b) { if (b > 0) { FILE *o = fopen(pf, "w"); if (o) { fprintf(o, "%d\n", (int)b); fclose(o); } } _exit(b < 0); }
		int nul = open("/dev/null", O_RDWR | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); }
		char lg[460]; snprintf(lg, sizeof lg, "%s/log/smbad.log", d); int l = open(lg, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0600); if (l >= 0) dup2(l, 2);
		for (int fd = 3; fd < 256; fd++) close(fd);
		if (setgroups(0, NULL) || setgid(g) || setuid(u) || !setuid(0)) _exit(126);
		prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
		char *argv[] = { (char *)smbad_bin(), (char *)c->iface, (char *)c->host, NULL }, *env[] = { RR_PATH, "LANG=C.UTF-8", NULL, NULL };
		const char *cm = confine_mode(); char ce[80]; if (*cm) { snprintf(ce, sizeof ce, "RUDOLF_SMBAD_CONFINE=%s", cm); env[2] = ce; }
		execve(smbad_bin(), argv, env); _exit(127);
	}
	int st = 0; while (waitpid(a, &st, 0) < 0 && errno == EINTR) {}
}

static void stop(const char *acct)
{
	smbad_stop(acct);
	pid_t p = pid_of(acct);
	if (p > 0) {
		/* (smbd takes its pid file away as it begins to stop: it is waited for by its process, not its file) */
		char pp[64]; snprintf(pp, sizeof pp, "/proc/%d", (int)p);
		kill(p, SIGTERM);
		for (int i = 0; i < 50 && !access(pp, F_OK); i++) usleep(100000);
		if (!access(pp, F_OK)) { kill(p, SIGKILL); for (int i = 0; i < 20 && !access(pp, F_OK); i++) usleep(100000); }
	}
	char f[460]; paths(acct, ".conf", f, sizeof f); unlink(f); paths(acct, ".map", f, sizeof f); unlink(f);
}

static int start(struct conf *c)
{
	char line[SMB_LINE]; int named = 0;
	while (fgets(line, sizeof line, stdin)) {
		size_t L = strlen(line); if (L && line[L - 1] == '\n') line[--L] = 0; else if (L == sizeof line - 1) die(2, "a line too long");
		if (!strncmp(line, "name ", 5)) { if (!name_ok(line + 5)) die(2, "not a name for signing in"); snprintf(c->name, sizeof c->name, "%s", line + 5); named = 1; }
		else if (!strncmp(line, "host ", 5)) { if (!host_ok(line + 5)) die(2, "not a computer name"); snprintf(c->host, sizeof c->host, "%s", line + 5); }
		else if (!strncmp(line, "iface ", 6)) { if (!iface_ok(line + 6)) die(2, "no such network"); snprintf(c->iface, sizeof c->iface, "%s", line + 6); }
		else if (!strncmp(line, "share ", 6)) {
			if (c->ns >= SMB_MAXSHARES) die(2, "too many shared folders");
			char *f[4]; char *q = line + 6; int k = 0; f[k++] = q; while (k < 4 && (q = strchr(q, '\t'))) { *q++ = 0; f[k++] = q; }
			if (k != 4 || strchr(f[3], '\t')) die(2, "a share line is not NAME, PATH, RW, GUEST");
			struct share *s = &c->s[c->ns];
			if (!sharename_ok(f[0])) die(2, "not a share's name");
			if (!path_ok(f[1], c->home, c->uid)) die(2, "not a folder of the account's own");
			if ((strcmp(f[2], "0") && strcmp(f[2], "1")) || (strcmp(f[3], "0") && strcmp(f[3], "1"))) die(2, "RW and GUEST are 0 or 1");
			for (int i = 0; i < c->ns; i++) if (!strcasecmp(c->s[i].n, f[0])) die(2, "two shares with one name");
			snprintf(s->n, sizeof s->n, "%s", f[0]); snprintf(s->p, sizeof s->p, "%s", f[1]); s->guest = f[3][0] == '1'; s->rw = f[2][0] == '1' && !s->guest;
			c->ns++;
		}
		else if (L) die(2, "not a line this helper knows");
	}
	if (!named || !c->iface[0] || !c->ns) die(2, "a name, a network and a share are needed");
	if (!c->host[0]) snprintf(c->host, sizeof c->host, "Rudolf");
	stop(c->acct);
	if (write_conf(c, 1)) die(1, "the server's settings could not be written");
	char f[460]; paths(c->acct, ".conf", f, sizeof f);
	pid_t a = fork(); if (a < 0) die(1, "fork");
	if (!a) {
		setsid(); pid_t b = fork(); if (b) _exit(b < 0 ? 1 : 0);
		int nul = open("/dev/null", O_RDWR | O_CLOEXEC); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); }
		for (int fd = 3; fd < 256; fd++) close(fd);
		confine(c, 1);
		char *argv[] = { (char *)smbd_bin(), "--foreground", "--no-process-group", "-s", f, NULL }, *env[] = { RR_PATH, "LANG=C.UTF-8", NULL };
		execve(smbd_bin(), argv, env); _exit(127);
	}
	int st = 0; while (waitpid(a, &st, 0) < 0 && errno == EINTR) {}
	for (int i = 0; i < 100; i++) { if (pid_of(c->acct) > 0) { usleep(200000); if (pid_of(c->acct) > 0) { smbad_start(c); for (int k = 0; k < 20 && smbad_pid(c->acct) <= 0; k++) usleep(50000); printf("{\"running\":true,\"pid\":%d,\"shares\":%d,\"found\":%s}\n", (int)pid_of(c->acct), c->ns, smbad_pid(c->acct) > 0 ? "true" : "false"); return 0; } } usleep(100000); }
	stop(c->acct); die(1, "the share server did not start");
	return 1;
}

static int passwd(struct conf *c)
{
	char pw[200]; if (!fgets(pw, sizeof pw, stdin)) die(2, "no password");
	size_t L = strlen(pw); if (L && pw[L - 1] == '\n') pw[--L] = 0;
	if (L < 8 || L > 127) die(2, "a share password is 8 to 127 characters");
	for (size_t i = 0; i < L; i++) if ((unsigned char)pw[i] < 0x20 || pw[i] == 0x7f) die(2, "no control characters in a password");
	int running = pid_of(c->acct) > 0; char f[460]; paths(c->acct, ".conf", f, sizeof f);
	if (!running && write_conf(c, 0)) die(1, "the server's settings could not be written");
	int in[2]; if (pipe2(in, O_CLOEXEC)) die(1, "pipe");
	pid_t k = fork(); if (k < 0) die(1, "fork");
	if (!k) {
		int nul = open("/dev/null", O_RDWR | O_CLOEXEC); dup2(in[0], 0); if (nul >= 0) { dup2(nul, 1); dup2(nul, 2); }
		confine(c, 0);
		char *argv[] = { (char *)pdb_bin(), "-s", f, "-a", "-t", "-u", (char *)smb_user(), NULL }, *env[] = { RR_PATH, "LANG=C.UTF-8", NULL };
		execve(pdb_bin(), argv, env); _exit(127);
	}
	close(in[0]); char two[420]; int n = snprintf(two, sizeof two, "%s\n%s\n", pw, pw);
	if (write(in[1], two, (size_t)n) != n) {}
	memset(two, 0, sizeof two); memset(pw, 0, sizeof pw); close(in[1]);
	int st = 0; while (waitpid(k, &st, 0) < 0 && errno == EINTR) {}
	if (!running) { paths(c->acct, ".conf", f, sizeof f); unlink(f); }
	if (!WIFEXITED(st) || WEXITSTATUS(st)) die(1, "the share password could not be kept");
	printf("{\"password\":true}\n"); return 0;
}

int main(int argc, char **argv)
{
	umask(077);
	if (argc != 3) die(2, "usage: smb start|stop|status|passwd|check ACCT");
	struct conf *c = calloc(1, sizeof *c); if (!c) return 1;
	acct_load(c, argv[2]);
	if (!strcmp(argv[1], "start")) return start(c);
	if (!strcmp(argv[1], "stop")) { stop(c->acct); printf("{\"running\":false}\n"); return 0; }
	if (!strcmp(argv[1], "status")) { pid_t p = pid_of(c->acct); printf("{\"running\":%s,\"pid\":%d}\n", p > 0 ? "true" : "false", (int)p); return 0; }
	if (!strcmp(argv[1], "passwd")) return passwd(c);
	if (!strcmp(argv[1], "check")) { char p[500]; snprintf(p, sizeof p, "%s/%s/passdb.tdb", keep_dir(), c->acct); printf("{\"password\":%s}\n", access(p, F_OK) ? "false" : "true"); return 0; }
	die(2, "not a command this helper knows");
}
