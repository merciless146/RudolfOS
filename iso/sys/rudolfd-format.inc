/* 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick; the owner, 2026-12-02: "a regular Rudolf user may format a USB stick.
 * Admin access is not required for that"; not the Guest session). Included by rudolfd.c after rudolfd-home.inc (HOME_SESSION),
 * rudolfd-dlzip.inc (GUEST_SESSION) and rudolfd-desktop.inc (Native's session).
 *
 *   GET  drives/format-info?dev=DISK   what DISK holds and whether it may be formatted:
 *        {"ok":true,"can":true|false,"why":"...","guest":false,"busy":"","stick":{...the drives helper's format-info...}}
 *   POST drives/format?dev=DISK&fs=fat32|exfat|ntfs|ext4&label=NAME&mode=quick|zero[&confirm=rescue]
 *        the drives helper's format as a job (job name "format": GET job for its log and its PROGRESS lines)
 *
 * Who: any account signed in, standard or administrator, with no administrator's password; never the Guest session (rudolfd's
 * own record of it: GUEST_SESSION, or Native's session as guest), refused here (403) and by the helper. With no account recorded
 * as signed in (a stick before its setup, or an older account whose files are not on the disk, which rudolfd is not told of)
 * the Guest refusal is the only one, as for the other requests of the signed-in desktop.
 * What: rudolf-fmtcheck.h's rule (a removable whole drive, not the one Rudolf OS runs from, not the one holding this computer's
 * RUDOLFDATA, nothing of it in use by the system), checked here and again by the drives helper with the EFI system partition
 * this computer started from; then the helper's own answer (format-info) is asked for and followed: a Rudolf OS stick only
 * with confirm=rescue (409 with "need":"rescue" otherwise, the page's question first); never while another job runs (409, which).
 * The name: rudolf-fmtcheck.h's fmt_label (FAT32 and exFAT 11, ext4 16, NTFS 32 characters; FAT32's in capitals). */
#include "rudolf-fmtcheck.h"
#ifndef FMT_SYS
#define FMT_SYS "/sys"
#endif
#ifndef FMT_ETC
#define FMT_ETC "/etc/rudolf"
#endif
#ifndef FMT_MOUNTS
#define FMT_MOUNTS "/proc/mounts"
#endif
#ifndef FMT_SWAPS
#define FMT_SWAPS "/proc/swaps"
#endif
/* the job running now, in words (for "busy: ..."), "" when none */
static void fmt_busy(char *o, size_t n)
{
	o[0] = 0; if (!job_running()) return;
	static const char *what[][2] = {{"drive-copy", "copying files onto a drive"}, {"bring-copy", "copying files for Bring your files"}, {"bring-take", "bringing in your files from Windows"},
		{"mkstick", "making a Rudolf OS USB stick"}, {"install", "installing Rudolf OS on a drive"}, {"bootfiles", "writing new boot files"},
		{"keepfiles", "setting up a drive to keep your files"}, {"system-update", "updating the system"}, {"vault", "encrypting or decrypting your files"},
		{"format", "formatting a drive"}, {"grow", "making Rudolf OS larger"}};
	char *jn = slurp(RUN "/job.name", NULL); if (jn) jn[strcspn(jn, "\r\n")] = 0;
	const char *w = NULL; for (size_t i = 0; jn && i < sizeof what / sizeof what[0]; i++) if (!strcmp(jn, what[i][0])) w = what[i][1];
	if (w) snprintf(o, n, "%s", w); else snprintf(o, n, "another job (%.40s)", jn && *jn ? jn : "unnamed");
	free(jn);
}
/* 1 in the Guest session; who: the account signed in ("" when none is recorded) */
static int fmt_who(char *who, size_t wn)
{
	who[0] = 0; char *c = slurp(HOME_SESSION, NULL);
	if (c) { trim(c); if (*c) { int g = !strcmp(c, "guest"); snprintf(who, wn, "%s", c); free(c); return g; } free(c); }
	if (!access(GUEST_SESSION, F_OK)) return 1;
	dsess s; int in = dsess_read(&s), g = in && !strcmp(s.id, "guest");
	if (in && !g) snprintf(who, wn, "%s", s.id);
	explicit_bzero(&s, sizeof s); return g;
}
/* the drives helper's "why" from its JSON (format.sh --info: quotes and backslashes already taken out) */
static void fmt_helper_why(const char *j, char *o, size_t n)
{
	o[0] = 0; const char *p = j ? strstr(j, "\"why\":\"") : NULL; if (!p) return;
	p += 7; size_t k = strcspn(p, "\""); snprintf(o, n, "%.*s", (int)(k < n - 1 ? k : n - 1), p);
}
static void api_format(struct req *r, const char *p, int post)
{
	int info = !strcmp(p, "drives/format-info");
	char dev[20]; { const char *d = qparam(r->query, "dev"); if (!d || !rr_dev_ok(d, 16)) { reply_err(r->fd, 400, "dev: a drive's name, such as sdb"); return; } snprintf(dev, sizeof dev, "%s", d); }
	char who[80], why[320] = "", busy[120]; int guest = fmt_who(who, sizeof who);
	struct fmt_where w = { FMT_SYS, FMT_ETC, FMT_MOUNTS, FMT_SWAPS, RUN };
	int bad = guest ? (snprintf(why, sizeof why, "the Guest session cannot format drives: sign in with an account"), 1) : fmt_refused(&w, dev, why, sizeof why);
	fmt_busy(busy, sizeof busy);
	if (info) {
		const char *av[] = { "drives", "format-info", dev, NULL }; char *o = root_out(av, 0); if (o) trim(o);
		int hj = o && *o == '{', hc = hj && strstr(o, "\"can\":true");
		if (!bad && !hc) { bad = 1; if (hj) fmt_helper_why(o, why, sizeof why); if (!*why) snprintf(why, sizeof why, "the drives helper did not answer"); }
		str s = {0}; sadd(&s, "{\"ok\":true,\"can\":%s,\"why\":", bad ? "false" : "true"); sjson(&s, bad ? why : "");
		sadd(&s, ",\"guest\":%s,\"busy\":", guest ? "true" : "false"); sjson(&s, busy); sadd(&s, ",\"stick\":%s}", hj ? o : "null");
		free(o); reply_json(r->fd, &s); return;
	}
	if (!post) { reply_err(r->fd, 405, "use POST"); return; }
	if (guest) { reply_err(r->fd, 403, why); return; }
	char fs[8], mode[8], label[40], lb[40], cf[12];
	{ const char *v = qparam(r->query, "fs"); if (!fmt_fs_ok(v)) { reply_err(r->fd, 400, "fs: fat32, exfat, ntfs or ext4"); return; } snprintf(fs, sizeof fs, "%s", v); }
	{ const char *v = qparam(r->query, "mode"); if (v && *v && strcmp(v, "quick") && strcmp(v, "zero")) { reply_err(r->fd, 400, "mode: quick or zero"); return; } snprintf(mode, sizeof mode, "%s", v && *v ? v : "quick"); }
	{ const char *v = qparam(r->query, "label"); if (v && strlen(v) >= sizeof label) { char m[120]; snprintf(m, sizeof m, "the name is longer than %zu characters, the most this file system allows", fmt_label_max(fs)); reply_err(r->fd, 400, m); return; } snprintf(label, sizeof label, "%s", v && *v ? v : "USB STICK"); }
	{ const char *v = qparam(r->query, "confirm"); if (v && *v && strcmp(v, "rescue")) { reply_err(r->fd, 400, "confirm: rescue (for a Rudolf OS stick), or nothing"); return; } snprintf(cf, sizeof cf, "%s", v ? v : ""); }
	char lw[200]; if (!fmt_label(fs, label, lb, sizeof lb, lw, sizeof lw)) { reply_err(r->fd, 400, lw); return; }
	if (bad) { reply_err(r->fd, 403, why); return; }
	if (*busy) { char m[200]; snprintf(m, sizeof m, "busy: Rudolf OS is still %s. Format the drive when it is finished.", busy); reply_err(r->fd, 409, m); return; }
	/* the helper's answer: the EFI system partition, whether it is a Rudolf OS stick */
	const char *av[] = { "drives", "format-info", dev, NULL }; char *o = root_out(av, 0); if (o) trim(o);
	if (!o || *o != '{') { free(o); reply_err(r->fd, 500, "the drives helper did not answer"); return; }
	if (!strstr(o, "\"can\":true")) { fmt_helper_why(o, why, sizeof why); free(o); reply_err(r->fd, 403, *why ? why : "this drive may not be formatted"); return; }
	int rudolf = strstr(o, "\"rudolf\":true") != NULL; free(o);
	if (rudolf && strcmp(cf, "rescue")) {
		str e = {0}; sadd(&e, "{\"ok\":false,\"need\":\"rescue\",\"error\":");
		sjson(&e, "This stick can start this computer when its own drive cannot (Recovery mode). Format it anyway?"); sadd(&e, "}");
		reply(r->fd, 409, "application/json", e.b, e.n, NULL); free(e.b); return;
	}
	health_add("disk", "Format of %s (%s, %s, named \"%s\")%s asked by %.60s", dev, fs, !strcmp(mode, "zero") ? "every byte" : "quick", lb, rudolf ? ", a Rudolf OS stick," : "", *who ? who : "(no account recorded as signed in)");
	const char *jv[] = { "drives", "format", dev, fs, mode, lb, rudolf ? "rescue" : NULL, NULL };
	root_job("format", jv); reply_ok(r->fd, "formatting");
}
