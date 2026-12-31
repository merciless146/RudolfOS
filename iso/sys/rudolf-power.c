/*
 * power - the root helper for power and the clock (Rudolf OS 1.6.1, docs/plan-1.6.1.md Part 11):
 * /usr/lib/rudolf/root/power, run by rudolf-rootd for rudolfd (or by rudolfd itself while it is root and was not
 * started by rudolf-rootd).
 *
 *   power off|reboot [T]      /usr/lib/rudolf/shutdown off|reboot T (its output in /run/rudolf/shutdown.out), then as
 *                             before 1.4.5 if it could not finish: Chromium stopped, sync, every file system read-only,
 *                             the computer turned off or restarted. T: the desktop's own steps' times (a-z 0-9 = ,)
 *   power wakealarm N         the real-time clock wakes the computer after N seconds (1-60: the hardware check)
 *   power sleep               the computer sleeps (mem into /sys/power/state); the kernel's refusal said on standard
 *                             output (status 1)
 *   power status              /usr/lib/rudolf/power status   (System Settings › Power and battery)
 *   power set KEY=VALUE...    /usr/lib/rudolf/power set ... (the script checks each key and value against its choices;
 *                             here: lower-case letters, digits, "_" and "=" only, at most 100 each, at most 30)
 *   power apply               /usr/lib/rudolf/power apply (at rudolfd's start)
 *   power brightness-step up|down   /usr/lib/rudolf/hotkey brightness up|down, as the keys
 *   power backlight VALUE     the screen's backlight (/sys/class/backlight/NAME/brightness) set to VALUE, 0 to its
 *                             max_brightness (rudolfd works VALUE out from the percentage, as before)
 *   power dropcache           clean cached files dropped (/proc/sys/vm/drop_caches 1)
 *   power priority on|off     /usr/lib/rudolf/desktop-priority on|off (Task Manager)
 *   power clock-set MS [windows]   the clock set to MS milliseconds since 1970, then the hardware clock (rtc_put, below)
 *   power timezone ZONE       the system's time zone (1.6.4): ZONE an IANA name that the shipped zone list has
 *                             (/usr/share/zoneinfo/ZONE, a file there, never a path out of it); /etc/localtime a link to
 *                             it and /etc/timezone its name, and on an installed Rudolf OS /persist/etc/rudolf-timezone
 *                             (rudolf-init puts it back at the next start). "unchanged" when it already is
 *   power clock-sync [windows]   the clock from the internet (BusyBox ntpd: pool.ntp.org, else time.google.com), then
 *                             the hardware clock; "ok EPOCH" or "fail EPOCH" in /run/rudolf/time-sync, as before
 *   power clock-write [windows]   the hardware clock alone, from the system's (1.6.5: the time zone changed)
 *   power clock-start         (1.6.5, rudolf-init, once a start, after the time zone) a hardware clock Rudolf OS left in local time
 *                             was read as UTC a moment ago: the system's clock put right
 *                             "windows": rudolfd found Windows in the firmware's start-up list
 *
 * Everything is checked again here, whatever rudolfd checked. Programs are run with their arguments as they are, never
 * a command line for a shell, with no environment but PATH. A refusal is said in the health log (Security).
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include "rudolf-root.h"
#include <ctype.h>
#include <dirent.h>
#include <sys/reboot.h>
#include <sys/time.h>
#include <sys/wait.h>

#define SYSFS  rr_env("RR_TEST_SYS", "/sys")
#define PROCFS rr_env("RR_TEST_PROC", "/proc")
#define LIB    rr_env("RR_TEST_LIB", "/usr/lib/rudolf")
#define RUNDIR rr_env("RR_TEST_RUN", "/run/rudolf")
#define ETCDIR rr_env("RR_TEST_ETC", "/etc")
#define PERSISTDIR rr_env("RR_TEST_PERSIST", "/persist")
#define ZONEDIR rr_env("RR_TEST_ZONEINFO", "/usr/share/zoneinfo")
/* where the system's commands this helper runs are looked for (never the caller's PATH) */
#ifdef RR_TEST
/* (host tests: only in RR_TEST_BIN, where stand-ins answer for them: a host test must never run the real umount -a -r) */
#define CMD_DIRS rr_env("RR_TEST_BIN", "/nonexistent")
#else
#define CMD_DIRS "/usr/sbin:/usr/bin:/sbin:/bin"
#endif
static const char *path_env(void) { return RR_PATH; }
static int find_cmd(const char *name, char *out, size_t on)
{
	char dirs[PATH_MAX]; snprintf(dirs, sizeof dirs, "%s", CMD_DIRS); char *sv = NULL;
	for (char *d = strtok_r(dirs, ":", &sv); d; d = strtok_r(NULL, ":", &sv)) { snprintf(out, on, "%s/%s", d, name); if (!access(out, X_OK)) return 0; }
	return -1;
}

static int refuse(const char *what, const char *arg)
{
	char a[80]; size_t k = 0; for (const char *c = arg ? arg : ""; *c && k < sizeof a - 1; c++) a[k++] = isprint((unsigned char)*c) ? *c : '?';
	a[k] = 0;
	rr_health("security", "the power helper refused %s (%s)", what, a);
	fprintf(stderr, "refused: %s\n", what); return 2;
}
/* a program run and waited for: its status (127: not started). argv[0]: a full path, or a command looked for in
   CMD_DIRS. out/err: -1 to keep this helper's own, -2 for /dev/null */
static int run_prog(char *const argv[], int out, int err)
{
	char exe[PATH_MAX]; if (argv[0][0] == '/') snprintf(exe, sizeof exe, "%s", argv[0]); else if (find_cmd(argv[0], exe, sizeof exe)) return 127;
	pid_t p = fork(); if (p < 0) return 127;
	if (p == 0) {
		int nul = open("/dev/null", O_RDWR | O_CLOEXEC);
		if (out == -2) out = nul;
		if (err == -2) err = nul;
		if (out >= 0 && dup2(out, 1) < 0) _exit(127);
		if (err >= 0 && dup2(err, 2) < 0) _exit(127);
		if (nul >= 0) dup2(nul, 0);
		char *env[] = { (char *)path_env(), NULL };
		execve(exe, argv, env); _exit(127);
	}
	int st = 0; while (waitpid(p, &st, 0) < 0) if (errno != EINTR) return 127;
	return WIFEXITED(st) ? WEXITSTATUS(st) : 128 + WTERMSIG(st);
}
/* a program of Rudolf OS's own (in LIB) in place of this helper: its output and status are the caller's */
static int exec_lib(const char *prog, char *const args[])
{
	char path[PATH_MAX]; snprintf(path, sizeof path, "%s/%s", LIB, prog);
	char *argv[40]; int a = 0; argv[a++] = path; for (int i = 0; args[i] && a < 39; i++) argv[a++] = args[i]; argv[a] = NULL;
	char *env[] = { (char *)path_env(), NULL };
	execve(path, argv, env); fprintf(stderr, "%s could not be started: %s\n", prog, strerror(errno)); return 127;
}
static int write_file(const char *p, const char *v)
{
	int f = open(p, O_WRONLY | O_CLOEXEC); if (f < 0) return -1;
	ssize_t n = write(f, v, strlen(v)); int e = errno; close(f); errno = e; return n == (ssize_t)strlen(v) ? 0 : -1;
}
static int digits(const char *s, size_t max) { size_t n = s ? strlen(s) : 0; return n && n <= max && strspn(s, "0123456789") == n; }
static int word_ok(const char *s, size_t max, const char *chars) { size_t n = s ? strlen(s) : 0; return n <= max && strspn(s, chars) == n; }
/* the screen's backlight, as rudolfd finds it (the first one; an intel or amdgpu one before others) */
static int backlight_dir(char *out, size_t n)
{
	char base[PATH_MAX]; snprintf(base, sizeof base, "%s/class/backlight", SYSFS);
	DIR *d = opendir(base); struct dirent *e; int ok = 0;
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		snprintf(out, n, "%s/%s", base, e->d_name); ok = 1;
		if (strstr(e->d_name, "intel") || strstr(e->d_name, "amdgpu")) break;
	}
	if (d) closedir(d);
	return ok;
}
/* 1.6.4 (the owner's ThinkPad, 2026-12-19: YouTube stopped every video after about a minute, "ump.spsrejectfailure": its servers
   refused this Chromium's bot check. Rudolf OS never told the system its time zone, so every Chromium ran on UTC from a US home
   network, the mark of a server's browser; a Chromium told America/Chicago played on. The clock's own setting, S.tz, is now the
   system's too: rudolfd asks for it here.) A zone is a name in the shipped list: letters, digits and - _ + / only, parts that do
   not start with a dot, at most 64, and a regular file in ZONEDIR (no link out of it). */
static int zone_ok(const char *z, char *file, size_t fn)
{
	size_t n = z ? strlen(z) : 0;
	if (!n || n > 64 || strspn(z, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_+/") != n) return 0;
	if (z[0] == '/' || z[n - 1] == '/' || strstr(z, "//")) return 0;
	for (const char *c = z; c; c = strchr(c, '/')) { if (*c == '/') c++; if (*c == '.' || *c == '-') return 0; }
	if (!strncmp(z, "posix/", 6) || !strncmp(z, "right/", 6)) return 0;
	snprintf(file, fn, "%s/%s", ZONEDIR, z);
	struct stat st; if (lstat(file, &st) || !S_ISREG(st.st_mode)) return 0;
	char rz[PATH_MAX], rf[PATH_MAX]; if (!realpath(ZONEDIR, rz) || !realpath(file, rf)) return 0;
	size_t rl = strlen(rz); if (strncmp(rf, rz, rl) || rf[rl] != '/') return 0;
	char hd[5] = {0}; int f = open(file, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f < 0) return 0;
	ssize_t r = read(f, hd, 4); close(f); return r == 4 && !memcmp(hd, "TZif", 4);
}
/* a small file written whole (a new file renamed over the old one) */
static int put_file(const char *dir, const char *name, const char *v)
{
	char p[PATH_MAX], t[PATH_MAX]; snprintf(p, sizeof p, "%s/%s", dir, name); snprintf(t, sizeof t, "%s/.%s.new", dir, name);
	unlink(t); int f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0644); if (f < 0) return -1;
	ssize_t w = write(f, v, strlen(v)); int ok = w == (ssize_t)strlen(v) && !fsync(f); close(f);
	if (!ok || rename(t, p)) { unlink(t); return -1; }
	return 0;
}
static int set_timezone(const char *z)
{
	char file[PATH_MAX]; if (!zone_ok(z, file, sizeof file)) return refuse("a time zone that is not in the zone list", z ? z : "");
	char lt[PATH_MAX], cur[PATH_MAX]; snprintf(lt, sizeof lt, "%s/localtime", ETCDIR);
	ssize_t cl = readlink(lt, cur, sizeof cur - 1); int same = cl > 0 && (size_t)cl < sizeof cur && (cur[cl] = 0, !strcmp(cur, file));
	if (!same) {
		char t[PATH_MAX]; snprintf(t, sizeof t, "%s/.localtime.new", ETCDIR); unlink(t);
		if (symlink(file, t) || rename(t, lt)) { unlink(t); fprintf(stderr, "the time zone could not be set: %s\n", strerror(errno)); return 1; }
	}
	char v[80]; snprintf(v, sizeof v, "%s\n", z);
	if (put_file(ETCDIR, "timezone", v)) {}
	char pf[PATH_MAX]; snprintf(pf, sizeof pf, "%s/persistent", RUNDIR);
	if (!access(pf, F_OK)) { char d[PATH_MAX]; snprintf(d, sizeof d, "%s/etc", PERSISTDIR); mkdir(d, 0755); if (put_file(d, "rudolf-timezone", v)) {} }
	printf("%s\n", same ? "unchanged" : "set"); return 0;
}
static void time_note(int ok)
{
	char p[PATH_MAX], v[64]; snprintf(p, sizeof p, "%s/time-sync", RUNDIR); snprintf(v, sizeof v, "%s %lld\n", ok ? "ok" : "fail", (long long)time(NULL));
	int f = open(p, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, v, strlen(v)) < 0) {} close(f); }
}

/* 1.6.5 (the owner's Asus, 2026-12-31, the first real dual boot: Windows said 6:46 at 0:46) the computer's own clock (the RTC) holds a date and
   a time and no word of whose: Rudolf OS writes UTC, Windows reads and writes local time, so after Rudolf OS had run Windows was wrong by the
   time zone. With Windows on the computer it is kept in local time now, as Windows has it.
   - What is known is two words in PERSIST/etc/rudolf-rtc ("left utc|local": how Rudolf OS wrote it last; "found utc|local": how another system had
     written it since). Found wins: a Windows told to keep UTC (RealTimeIsUniversal), and a Windows no firmware entry names, are followed. It is
     found when the time from the internet comes: the clock as it is then is off by nothing (UTC) or by the time zone (local), or by neither (a
     clock that lost its time, a time zone changed meanwhile: nothing learned).
   - "off SECONDS" beside "left local": how far from UTC that was. The clock still there is what Rudolf OS itself wrote, not another system's
     doing (the review of #1688: London's winter time is UTC, and the first start in summer took it for a Windows told to keep UTC).
   - The time zone not known (a stick started for the first time) and Windows there: the clock is not written at all.
   - Without Windows, and nothing found: UTC, as always. */
static void rtc_path(char *p, size_t n)
{
	char pf[PATH_MAX]; snprintf(pf, sizeof pf, "%s/persistent", RUNDIR);
	if (!access(pf, F_OK)) snprintf(p, n, "%s/etc", PERSISTDIR); else snprintf(p, n, "%s", RUNDIR);
}
static char rtc_left, rtc_found;   /* 'u', 'l', or 0: not known */
static long rtc_off; static int rtc_offk;   /* (left local: its seconds from UTC; known?) */
static void rtc_read(void)
{
	char d[PATH_MAX - 16], p[PATH_MAX], b[80] = ""; rtc_path(d, sizeof d); snprintf(p, sizeof p, "%s/rudolf-rtc", d); rtc_left = rtc_found = 0; rtc_offk = 0;
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f < 0) return;
	ssize_t n = read(f, b, sizeof b - 1); close(f); b[n > 0 ? n : 0] = 0;
	if (strstr(b, "left local")) rtc_left = 'l'; else if (strstr(b, "left utc")) rtc_left = 'u';
	if (strstr(b, "found local")) rtc_found = 'l'; else if (strstr(b, "found utc")) rtc_found = 'u';
	const char *o = strstr(b, "off "); if (rtc_left == 'l' && o && sscanf(o + 4, "%ld", &rtc_off) == 1) rtc_offk = 1;
}
static void rtc_keep(void)
{
	char d[PATH_MAX - 16], v[80], o[32] = ""; rtc_path(d, sizeof d); if (rtc_left == 'l' && rtc_offk) snprintf(o, sizeof o, "off %ld\n", rtc_off);
	const char *l = rtc_left == 'l' ? "left local\n" : rtc_left == 'u' ? "left utc\n" : "", *f = rtc_found == 'l' ? "found local\n" : rtc_found == 'u' ? "found utc\n" : "";
	snprintf(v, sizeof v, "%s%s%s", l, o, f); if (put_file(d, "rudolf-rtc", v)) {}
}
/* is the time zone known (ETC/localtime, which set_timezone makes)? This process's own local time follows it from here on */
static int zone_known(void)
{
	char p[PATH_MAX - 8], tz[PATH_MAX]; snprintf(p, sizeof p, "%s/localtime", ETCDIR); struct stat st; if (stat(p, &st) || !S_ISREG(st.st_mode)) return 0;
	snprintf(tz, sizeof tz, ":%s", p); setenv("TZ", tz, 1); tzset(); return 1;
}
/* what another system did to the clock: asked when the system's clock has just come from the internet, before ours is written */
static void rtc_learn(void)
{
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/class/rtc/rtc0/since_epoch", SYSFS); FILE *f = fopen(p, "r"); long long raw = 0; int ok = f && fscanf(f, "%lld", &raw) == 1; if (f) fclose(f);
	time_t now = time(NULL); struct tm lt; if (!ok || !zone_known() || !localtime_r(&now, &lt) || (lt.tm_gmtoff > -600 && lt.tm_gmtoff < 600)) return;   /* (on UTC there is nothing to tell apart) */
	long long du = raw - (long long)now, dl = du - lt.tm_gmtoff; char is = du > -300 && du < 300 ? 'u' : dl > -300 && dl < 300 ? 'l' : 0;
	if (rtc_left == 'l' && rtc_offk && du - rtc_off > -300 && du - rtc_off < 300) return;   /* (as we left it: nobody wrote it since) */
	/* (never written by us as far as is known: before 1.6.5 it was UTC, so local time is another system's and UTC says nothing) */
	if (is && is != (rtc_left ? rtc_left : 'u')) rtc_found = is;
}
static void rtc_put(int windows)
{
	int z = zone_known(); char to = rtc_found ? rtc_found : windows ? 'l' : 'u';
	if (to == 'l' && !z) { if (windows) return; to = 'u'; }
	char *s[] = { "hwclock", "-w", to == 'l' ? "-l" : "-u", NULL }; if (run_prog(s, -2, -2)) return;
	rtc_left = to; rtc_offk = 0; time_t now = time(NULL); struct tm lt; if (to == 'l' && localtime_r(&now, &lt)) { rtc_off = lt.tm_gmtoff; rtc_offk = 1; }
	rtc_keep();
}
/* the system's clock is right in this start (RUN/clock-right): it came from the internet, was set by hand, or was put right by clock-start. Only
   then may the hardware clock be written from it alone: one read from a clock Windows had set is off by the time zone still. (Before the review
   of #1688 only a time from the internet counted, by the last try's note: started without it, another time zone chosen, the next start was off by
   the difference of the two zones) */
static void clock_right(void)
{
	char p[PATH_MAX]; snprintf(p, sizeof p, "%s/clock-right", RUNDIR); int f = open(p, O_WRONLY | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) close(f);
}

int main(int argc, char **argv)
{
	if (argc < 2) { fprintf(stderr, "usage: power off|reboot|wakealarm|sleep|status|set|apply|brightness-step|backlight|dropcache|priority|clock-set|timezone|clock-sync|clock-write|clock-start ...\n"); return 2; }
	const char *op = argv[1]; int n = argc - 2; char **a = argv + 2;
	if (!strcmp(op, "off") || !strcmp(op, "reboot")) {
		if (n > 1 || (n == 1 && !word_ok(a[0], 200, "abcdefghijklmnopqrstuvwxyz0123456789=,"))) return refuse("a shutdown's times that are not ones", n ? a[0] : "");
		int rb = !strcmp(op, "reboot"); char *what = rb ? "reboot" : "poweroff";
		/* (as rudolfd did: the shutdown script, its output in RUN/shutdown.out; then, if it could not finish, as before 1.4.5) */
		char sh[PATH_MAX], out[PATH_MAX]; snprintf(sh, sizeof sh, "%s/shutdown", LIB); snprintf(out, sizeof out, "%s/shutdown.out", RUNDIR);
		if (!access(sh, X_OK)) { int f = open(out, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644); char *s[] = { sh, what, n ? a[0] : "", NULL }; run_prog(s, f >= 0 ? f : -2, f >= 0 ? f : -2); if (f >= 0) close(f); }
		{ char pw[PATH_MAX]; snprintf(pw, sizeof pw, "%s/power", RUNDIR); int f = open(pw, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644); if (f >= 0) { if (write(f, what, strlen(what)) < 0) {} close(f); } }
		{ char *s[] = { "pkill", "-KILL", "-f", "/opt/chromium/chrome", NULL }; run_prog(s, -2, -2); }
		sync();
		{ char *s[] = { "umount", "-a", "-r", NULL }; run_prog(s, -1, -2); }
#ifdef RR_TEST
		{ char p[PATH_MAX]; snprintf(p, sizeof p, "%s/rebooted", RUNDIR); int f = open(p, O_WRONLY | O_CREAT | O_TRUNC, 0644); if (f >= 0) { if (write(f, what, strlen(what)) < 0) {} close(f); } return 0; }
#else
		reboot(rb ? RB_AUTOBOOT : RB_POWER_OFF);
		return 1;
#endif
	}
	if (!strcmp(op, "wakealarm")) {
		if (n != 1 || !digits(a[0], 2) || atoi(a[0]) < 1 || atoi(a[0]) > 60) return refuse("a wake alarm that is not 1 to 60 seconds", n ? a[0] : "");
		char p[PATH_MAX], v[16]; snprintf(p, sizeof p, "%s/class/rtc/rtc0/wakealarm", SYSFS); snprintf(v, sizeof v, "+%d", atoi(a[0]));
		if (write_file(p, "0")) {}
		return write_file(p, v) ? 1 : 0;
	}
	if (!strcmp(op, "sleep")) {
		if (n) return refuse("arguments for sleep", a[0]);
		char p[PATH_MAX]; snprintf(p, sizeof p, "%s/power/state", SYSFS);
		if (write_file(p, "mem")) { printf("%s\n", strerror(errno)); return 1; }
		return 0;
	}
	if (!strcmp(op, "status") || !strcmp(op, "apply")) {
		if (n) return refuse("arguments for the power settings", a[0]);
		char *s[] = { (char *)op, NULL }; return exec_lib("power", s);
	}
	if (!strcmp(op, "set")) {
		if (n < 1 || n > 30) return refuse("power settings that are not one to 30 of KEY=VALUE", n ? a[0] : "");
		for (int i = 0; i < n; i++) {
			if (!*a[i] || !word_ok(a[i], 100, "abcdefghijklmnopqrstuvwxyz0123456789_=")) return refuse("a power setting with other characters", a[i]);
		}
		char *s[33]; s[0] = "set"; for (int i = 0; i < n; i++) s[1 + i] = a[i]; s[1 + n] = NULL; return exec_lib("power", s);
	}
	if (!strcmp(op, "brightness-step")) {
		if (n != 1 || (strcmp(a[0], "up") && strcmp(a[0], "down"))) return refuse("a brightness step that is not up or down", n ? a[0] : "");
		char *s[] = { "brightness", a[0], NULL }; return exec_lib("hotkey", s);
	}
	if (!strcmp(op, "backlight")) {
		if (n != 1 || !digits(a[0], 9)) return refuse("a brightness that is not a number", n ? a[0] : "");
		char bl[PATH_MAX - 32], f[PATH_MAX]; if (!backlight_dir(bl, sizeof bl)) return 1;
		snprintf(f, sizeof f, "%s/max_brightness", bl); FILE *m = fopen(f, "r"); long long mx = -1; if (m) { if (fscanf(m, "%lld", &mx) != 1) mx = -1; fclose(m); }
		long long v = atoll(a[0]); if (mx < 0 || v > mx) return refuse("a brightness over the screen's most", a[0]);
		snprintf(f, sizeof f, "%s/brightness", bl); return write_file(f, a[0]) ? 1 : 0;
	}
	if (!strcmp(op, "dropcache")) {
		if (n) return refuse("arguments for dropcache", a[0]);
		char p[PATH_MAX]; snprintf(p, sizeof p, "%s/sys/vm/drop_caches", PROCFS); return write_file(p, "1") ? 1 : 0;
	}
	if (!strcmp(op, "priority")) {
		if (n != 1 || (strcmp(a[0], "on") && strcmp(a[0], "off"))) return refuse("a desktop priority that is not on or off", n ? a[0] : "");
		char *s[] = { a[0], NULL }; return exec_lib("desktop-priority", s);
	}
	if (!strcmp(op, "clock-set")) {
		if (n < 1 || n > 2 || !digits(a[0], 15) || (n == 2 && strcmp(a[1], "windows"))) return refuse("a time that is not milliseconds since 1970", n ? a[0] : "");
		long long ms = atoll(a[0]); struct timeval tv = { (time_t)(ms / 1000), (suseconds_t)((ms % 1000) * 1000) };
#ifdef RR_TEST
		{ char p[PATH_MAX], v[40]; snprintf(p, sizeof p, "%s/clock", RUNDIR); snprintf(v, sizeof v, "%lld.%06ld", (long long)tv.tv_sec, (long)tv.tv_usec); int f = open(p, O_WRONLY | O_CREAT | O_TRUNC, 0644); if (f >= 0) { if (write(f, v, strlen(v)) < 0) {} close(f); } }
#else
		if (settimeofday(&tv, NULL)) return 1;
#endif
		clock_right(); rtc_read(); rtc_put(n == 2); return 0;
	}
	if (!strcmp(op, "clock-write")) {
		if (n > 1 || (n == 1 && strcmp(a[0], "windows"))) return refuse("arguments for clock-write", a[0]);
		char cr[PATH_MAX]; snprintf(cr, sizeof cr, "%s/clock-right", RUNDIR); if (access(cr, F_OK)) return 0;
		rtc_read(); rtc_put(n == 1); return 0;
	}
	if (!strcmp(op, "clock-start")) {
		if (n) return refuse("arguments for clock-start", a[0]);
		char m[PATH_MAX], fl[PATH_MAX]; snprintf(m, sizeof m, "%s/clock-started", RUNDIR); snprintf(fl, sizeof fl, "%s/clock-floored", RUNDIR);
		int f = open(m, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0644); if (f < 0) return 0;   /* (once a start: twice would be wrong by the time zone again) */
		close(f); rtc_read(); if ((rtc_found ? rtc_found : rtc_left) != 'l' || !access(fl, F_OK) || !zone_known()) return 0;   /* (a clock that was put to the release's day says nothing) */
#ifdef RR_TEST
		time_t now = (time_t)atoll(rr_env("RR_TEST_NOW", "0"));
#else
		time_t now = time(NULL);
#endif
		struct tm tm; if (!gmtime_r(&now, &tm)) return 1;
		tm.tm_isdst = -1; time_t is = mktime(&tm); if (is == (time_t)-1) return 1;
#ifdef RR_TEST
		clock_right(); printf("%lld\n", (long long)is);
#else
		struct timeval tv; gettimeofday(&tv, NULL); tv.tv_sec += is - now; if (settimeofday(&tv, NULL)) return 1;
		clock_right();
#endif
		return 0;
	}
	if (!strcmp(op, "timezone")) {
		if (n != 1) return refuse("a time zone request that is not one zone", n ? a[1] : "");
		return set_timezone(a[0]);
	}
	if (!strcmp(op, "clock-sync")) {
		if (n > 1 || (n == 1 && strcmp(a[0], "windows"))) return refuse("arguments for clock-sync", a[0]);
		char *s1[] = { "ntpd", "-n", "-q", "-p", "pool.ntp.org", NULL }, *s2[] = { "ntpd", "-n", "-q", "-p", "time.google.com", NULL };
		if (run_prog(s1, -2, -2) && run_prog(s2, -2, -2)) { time_note(0); return 1; }
		clock_right(); rtc_read(); rtc_learn(); rtc_put(n == 1); time_note(1); return 0;
	}
	return refuse("an unknown action", op);
}
