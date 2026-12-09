/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 13, item 3):
 * firmware updates kept from breaking Recovery.
 *
 * A firmware update can stop Recovery (and the normal start) from starting in two known ways: a Secure Boot revocation
 * (the UEFI dbx, or shim's SBAT level) that revokes the shim, boot menu or kernel bundle Rudolf OS starts through, and a
 * firmware (BIOS) update that resets Secure Boot's keys, shim's list of enrolled keys (MokList) or the boot entries.
 *
 *   GET  fw/guard[?fresh=1]   {"ok":true,"uefi":BOOL,"secureboot":"on"|"off"|"setup"|"unknown","mok":BOOL|null,
 *                             "firmware":{"vendor","version","date","esrt"},"recovery":"official"|"other"|"missing"|"unknown",
 *                             "guard":ESPCHECK-GUARD|null,"update":{"at","from","to","lines":[...]}|null}
 *                             "guard": the drive's start-up files (shim, MokManager, the boot menu, rudolf.efi, recovery.efi)
 *                             against the firmware's own revocation lists now (espcheck guard, rudolf-sbguard; kept 10 minutes);
 *                             "update": what the first start after the last firmware update found and did (below)
 *   POST fw/guard/check?kind=dbx|sbat   (the update in the body: a dbx update, an SBAT level; at most 4 MB)
 *   POST fw/guard/check?kind=firmware   (no body: a firmware (BIOS) update itself, whose lists cannot be read beforehand)
 *                             {"ok":true,"kind","allowed":BOOL,"why":"…","guard":ESPCHECK-GUARD|null}: would this update
 *                             leave Rudolf OS and Recovery able to start? fw_guard_allows below, the one gate.
 *
 * There is still no request, and no helper, that applies a firmware or revocation update (the fwupd helper runs fwupdtool's
 * get-devices and get-updates only; 1.6.3 Part 32's page stays read-only): fw_guard_allows is the check such a way must
 * pass first, and the check the page offers for an update file now. A firmware update itself cannot be read beforehand,
 * so it is allowed only while the files start today and Recovery is the official one, and what it may change is checked
 * at the first start after it:
 *
 * At each start (fwg_start, before the firmware entry is kept right): the firmware's identity (DMI's vendor, version and
 * date; the ESRT's system firmware version) is compared with the last start's (PERSIST/etc/rudolf-firmware). When it
 * changed, the firmware was updated, and this start:
 *   - checks Rudolf OS's firmware entry and puts it back (boot_entry_run: made again, put first) when it is missing or wrong;
 *   - says when Secure Boot is off, or has no platform key (Setup Mode), where it was on: turned on again in the
 *     firmware's setup, it is not something a program may do;
 *   - says when Rudolf OS's key is no longer in shim's list (MokListRT) where it was: shim's MokManager enrolls it again
 *     (Settings › Security › Prepare Secure Boot, then the next start), never a program alone;
 *   - checks the start-up files against the firmware's lists now (espcheck guard), and that Recovery is the official one.
 * Each line goes to System health ("boot") and into PERSIST/etc/rudolf-firmware-update.json for the page. A computer
 * started from a USB stick (no RUDOLFDATA) keeps no record. */
static char fwg_dmi[256] = "/sys/class/dmi/id", fwg_esrt[256] = "/sys/firmware/efi/esrt/entries";
static char fwg_seen[256] = PERSIST "/etc/rudolf-firmware", fwg_upd[256] = PERSIST "/etc/rudolf-firmware-update.json";
static char fwg_cache[256] = RUN "/fwguard.json", fwg_body[256] = RUN "/fwguard-update", fwg_esp[256] = "/usr/lib/rudolf/espcheck";
static char fwg_persist[256] = RUN "/persistent";   /* (host tests change them all) */
static int (*fwg_entry)(int, str *) = boot_entry_run;   /* (and this: the firmware entry is bootentry60_t.sh's to test) */
#define FWG_KEEP 600
#define FWG_MAX (4u << 20)

static void fwg_read1(const char *dir, const char *f, char *o, size_t on)
{
	char p[600]; snprintf(p, sizeof p, "%s/%.80s", dir, f); char *v = slurp(p, NULL); o[0] = 0;
	if (v) { trim(v); size_t k = 0; for (char *c = v; *c && k + 1 < on; c++) if ((unsigned char)*c >= 0x20 && *c != '"' && *c != '\\' && *c != '=') o[k++] = *c; o[k] = 0; }
	free(v);
}
struct fwg_id { char vendor[80], version[80], date[40], esrt[40]; };
static void fwg_ident(struct fwg_id *id)
{
	fwg_read1(fwg_dmi, "bios_vendor", id->vendor, sizeof id->vendor); fwg_read1(fwg_dmi, "bios_version", id->version, sizeof id->version);
	fwg_read1(fwg_dmi, "bios_date", id->date, sizeof id->date); id->esrt[0] = 0;
	DIR *d = opendir(fwg_esrt); struct dirent *e;
	while (d && (e = readdir(d))) {   /* (the system firmware's entry: fw_type 1) */
		if (e->d_name[0] == '.') continue;
		char p[600], t[16]; snprintf(p, sizeof p, "%s/%.255s", fwg_esrt, e->d_name); fwg_read1(p, "fw_type", t, sizeof t);
		if (!strcmp(t, "1")) { fwg_read1(p, "fw_version", id->esrt, sizeof id->esrt); break; }
	}
	if (d) closedir(d);
}
static void fwg_idtext(const struct fwg_id *id, char *o, size_t on)
{
	snprintf(o, on, "%s%s%s%s%s%s", id->vendor, *id->vendor ? " " : "", id->version, *id->date ? " (" : "", id->date, *id->date ? ")" : "");
	if (*id->esrt) { size_t k = strlen(o); snprintf(o + k, on - k, "%sfirmware %s", *o ? ", " : "", id->esrt); }
	if (!*o) snprintf(o, on, "unknown");
}
/* Secure Boot: "on", "off", "setup" (no platform key: anything starts, and the keys may be replaced), "unknown" (no UEFI) */
static const char *fwg_sb(void)
{
	if (access(EFIV, F_OK)) return "unknown";
	size_t l = 0; unsigned char *s = efivar("SetupMode-" GLOBALG, &l); int setup = s && l >= 1 && s[0] == 1; free(s);
	if (setup) return "setup";
	s = efivar("SecureBoot-" GLOBALG, &l); int on = s && l >= 1 && s[0] == 1; free(s);
	return on ? "on" : "off";
}
/* the drive's start-up files against the lists (espcheck guard): its JSON, or NULL; *rc 0 none revoked, 1 one, 2 cannot tell */
static char *fwg_guard(const char *kind, const char *file, int *rc)
{
	char cmd[700];
	if (kind) snprintf(cmd, sizeof cmd, "%s guard %s %s 2>/dev/null", fwg_esp, kind, file); else snprintf(cmd, sizeof cmd, "%s guard 2>/dev/null", fwg_esp);
	char *o = run_out(cmd); const char *j = o ? dj_ws(o) : NULL;
	if (!j || *j != '{' || !dj_end(j, 0)) { free(o); *rc = 2; return NULL; }
	*rc = !dj_true(dj_get(j, "ok")) ? 2 : dj_true(dj_get(j, "safe")) ? 0 : 1;
	if (*rc == 1) {   /* (a file that could not be read makes "safe" false without a revoked one: that is "cannot tell") */
		const char *fs = dj_get(j, "files"); int rev = 0;
		for (int i = 0; fs && i < 16; i++) { const char *f = dj_at(fs, i); if (!f) break; if (dj_true(dj_get(f, "revoked"))) rev = 1; }
		if (!rev) *rc = 2;
	}
	if (o != j) memmove(o, j, strlen(j) + 1);
	return o;
}
/* what is revoked, in words: "recovery.efi (its hash … is in the forbidden list); …" */
static void fwg_revoked(const char *g, str *o)
{
	static const struct { const char *n, *w; } N[] = { {"shim", "shim (the first program the computer starts)"}, {"mokmanager", "MokManager"}, {"menu", "the boot menu"},
		{"start", "Rudolf OS's start-up file (rudolf.efi)"}, {"recovery", "Recovery (recovery.efi)"} };
	const char *fs = g ? dj_get(g, "files") : NULL; int k = 0;
	for (int i = 0; fs && i < 16; i++) {
		const char *f = dj_at(fs, i); if (!f) break;
		if (!dj_true(dj_get(f, "revoked")) && !dj_get(f, "error")) continue;
		char *n = dj_str(dj_get(f, "name")), *w = dj_str(dj_at(dj_get(f, "why"), 0)), *er = dj_str(dj_get(f, "error")); const char *nm = n ? n : "?";
		for (size_t t = 0; t < sizeof N / sizeof *N; t++) if (n && !strcmp(n, N[t].n)) nm = N[t].w;
		sadd(o, "%s%s (%s)", k++ ? "; " : "", nm, w ? w : er ? er : "revoked");
		free(n); free(w); free(er);
	}
}
static const char *fwg_recovery(void)
{
	char cmd[300]; snprintf(cmd, sizeof cmd, "%s status 2>/dev/null", fwg_esp); char *o = run_out(cmd), *r = o ? strstr(o, "recovery=") : NULL;
	const char *v = !r ? "unknown" : !strncmp(r + 9, "official", 8) ? "official" : !strncmp(r + 9, "other", 5) ? "other" : !strncmp(r + 9, "missing", 7) ? "missing" : "unknown";
	free(o); return v;
}
/* The gate: may an update of KIND (FILE: a dbx update or an SBAT level; none for "firmware") be applied? 1 yes, 0 no, with
   WHY in words. Every way that applies a firmware or revocation update goes through here first. G: the check's JSON. */
static int fw_guard_allows(const char *kind, const char *file, char *why, size_t wn, char **g)
{
	int rc = 2; *g = NULL;
	if (!strcmp(kind, "dbx") || !strcmp(kind, "sbat")) {
		*g = fwg_guard(kind, file, &rc);
		if (rc == 0) { snprintf(why, wn, "Rudolf OS, its boot menu and Recovery would still start after this update: nothing they start through is in it."); return 1; }
		if (rc == 1) { str o = {0}; fwg_revoked(*g, &o); snprintf(why, wn, "This update would stop the computer from starting Rudolf OS: it revokes %s. It is refused until a Rudolf OS update brings start-up files it does not revoke.", o.b ? o.b : "a start-up file"); free(o.b); return 0; }
		char *w = *g ? dj_str(dj_get(*g, "why")) : NULL;
		snprintf(why, wn, "This update could not be checked (%s), so it is refused: an update that is not known to spare Rudolf OS's start-up files is not applied.", w && *w ? w : "the drive's start-up files or the update could not be read");
		free(w); return 0;
	}
	if (!strcmp(kind, "firmware")) {
		*g = fwg_guard(NULL, NULL, &rc); const char *rv = fwg_recovery();
		if (rc == 1) { str o = {0}; fwg_revoked(*g, &o); snprintf(why, wn, "The firmware's own lists already revoke %s: put back the official start-up files first (Settings › Update and recovery).", o.b ? o.b : "a start-up file"); free(o.b); return 0; }
		if (rc == 2) { snprintf(why, wn, "The drive's start-up files could not be checked, so a firmware update is not started from here."); return 0; }
		if (strcmp(rv, "official")) { snprintf(why, wn, "Recovery on this drive is %s, not the official one: put back the official start-up files first (Settings › Update and recovery), so Recovery can start if the update goes wrong.", rv); return 0; }
		snprintf(why, wn, "Rudolf OS and Recovery start today. A firmware update can reset Secure Boot's keys and the boot entries: the first start after it checks them, puts back Rudolf OS's entry and says what is left to do.");
		return 1;
	}
	snprintf(why, wn, "kind: dbx, sbat or firmware"); return 0;
}
/* at each start (main, before boot_entry_ensure): the firmware's identity, and the checks after a firmware update */
static void fwg_start(void)
{
	if (access(fwg_persist, F_OK)) return;   /* (a USB stick's start: no record kept) */
	struct fwg_id id; fwg_ident(&id); const char *sb = fwg_sb(); int mok = sb_enrolled();
	char now[400]; fwg_idtext(&id, now, sizeof now);
	char *old = slurp(fwg_seen, NULL), was[400] = "", osb[16] = "", *f;
	int omok = -1;
	if (old && (f = strstr(old, "id="))) sscanf(f + 3, "%399[^\n]", was);
	if (old && (f = strstr(old, "\nsb="))) sscanf(f + 4, "%15[a-z]", osb);
	if (old && (f = strstr(old, "\nmok="))) omok = atoi(f + 5);
	{ str s = {0}; sadd(&s, "id=%s\nsb=%s\nmok=%d\n", now, sb, mok); char tp[300]; snprintf(tp, sizeof tp, "%s.tmp", fwg_seen);
	  if (!write_str(tp, s.b)) { if (rename(tp, fwg_seen)) unlink(tp); } free(s.b); }
	int changed = old && *was && strcmp(was, now) && strcmp(now, "unknown");
	free(old);
	if (!changed) return;
	str L = {0}; int nl = 0;
#define LINE(...) do { char _b[700]; snprintf(_b, sizeof _b, __VA_ARGS__); health_add("boot", "after the firmware update: %s", _b); sadd(&L, "%s", nl++ ? "," : ""); sjson(&L, _b); } while (0)
	health_add("boot", "the firmware was updated: %s, before %s", now, was);
	/* the firmware entry */
	{ str rep = {0}; int r = fwg_entry(2, &rep);
	  if (r == 2) { free(rep.b); rep = (str){0}; r = fwg_entry(0, &rep);
		if (!r) LINE("Rudolf OS's firmware entry was missing or wrong, and was put back first in the boot order");
		else { char *e = NULL; if (rep.b) { trim(rep.b); e = strrchr(rep.b, '\n'); e = e ? e + 1 : rep.b; } LINE("Rudolf OS's firmware entry could not be put back (%s): add it in the firmware's setup (\\EFI\\BOOT\\BOOTX64.EFI on this drive), or start Recovery from a Rudolf OS USB stick", e && *e ? e : "the firmware did not keep it"); } }
	  else if (!r) LINE("Rudolf OS's firmware entry is still there and first");
	  free(rep.b); }
	/* Secure Boot and the key */
	if (!strcmp(osb, "on") && strcmp(sb, "on"))
		LINE(!strcmp(sb, "setup") ? "Secure Boot has no platform key now (the update reset its keys): restore the factory keys and turn Secure Boot on in the firmware's setup"
			: "Secure Boot is off now (the update may have reset it): turn it on again in the firmware's setup");
	if (omok == 1 && !mok)
		LINE("Rudolf OS's key is no longer enrolled in shim's list (the update cleared it): Settings › Security › Prepare Secure Boot, then MokManager enrolls it at the next start; with Secure Boot on, Rudolf OS and Recovery need it");
	/* the revocation lists now, and Recovery */
	{ int rc; char *g = fwg_guard(NULL, NULL, &rc);
	  if (rc == 1) { str o = {0}; fwg_revoked(g, &o); LINE("the firmware's revocation lists now revoke %s: Settings › Update and recovery › Put back the official start-up files, once a release has ones they do not revoke", o.b ? o.b : "a start-up file"); free(o.b); }
	  else if (rc == 0) LINE("the start-up files and Recovery are not revoked by the firmware's lists");
	  free(g); }
	{ const char *rv = fwg_recovery(); if (strcmp(rv, "official") && strcmp(rv, "unknown")) LINE("Recovery on this drive is %s: Settings › Update and recovery › Put back the official start-up files", rv); }
#undef LINE
	str j = {0}; sadd(&j, "{\"at\":%lld,\"from\":", (long long)time(NULL)); sjson(&j, was); sadd(&j, ",\"to\":"); sjson(&j, now); sadd(&j, ",\"lines\":[%s]}\n", L.b ? L.b : "");
	char tp[300]; snprintf(tp, sizeof tp, "%s.tmp", fwg_upd); if (!write_str(tp, j.b)) { if (rename(tp, fwg_upd)) unlink(tp); }
	free(j.b); free(L.b); unlink(fwg_cache);
}
static void api_fwguard(struct req *r, const char *what, int post)
{
	if (!*what) {
		if (post) { reply_err(r->fd, 405, "GET (fw/guard/check to check an update)"); return; }
		char *fresh = qparam(r->query, "fresh"); int again = fresh && *fresh == '1';
		struct stat st; char *g = NULL;
		if (!again && !stat(fwg_cache, &st) && time(NULL) - st.st_mtime <= FWG_KEEP) g = slurp(fwg_cache, NULL);
		if (!g) { int rc; g = fwg_guard(NULL, NULL, &rc); if (g) { char tp[300]; snprintf(tp, sizeof tp, "%s.tmp", fwg_cache); if (!write_str(tp, g)) { if (rename(tp, fwg_cache)) unlink(tp); } } }
		struct fwg_id id; fwg_ident(&id); const char *sb = fwg_sb();
		str o = {0}; sadd(&o, "{\"ok\":true,\"uefi\":%s,\"secureboot\":\"%s\",\"mok\":%s,\"firmware\":{\"vendor\":", access(EFIV, F_OK) ? "false" : "true", sb, strcmp(sb, "unknown") ? sb_enrolled() ? "true" : "false" : "null");
		sjson(&o, id.vendor); sadd(&o, ",\"version\":"); sjson(&o, id.version); sadd(&o, ",\"date\":"); sjson(&o, id.date); sadd(&o, ",\"esrt\":"); sjson(&o, id.esrt);
		sadd(&o, "},\"recovery\":\"%s\",\"guard\":%s,\"update\":", fwg_recovery(), g && *g == '{' ? g : "null");
		char *u = slurp(fwg_upd, NULL); const char *uj = u ? dj_ws(u) : NULL;
		if (uj && *uj == '{' && dj_end(uj, 0)) { size_t l = strlen(uj); while (l && (uj[l - 1] == '\n' || uj[l - 1] == ' ')) l--; sadd(&o, "%.*s}", (int)l, uj); } else sadd(&o, "null}");
		free(u); free(g); reply_json(r->fd, &o); return;
	}
	if (strcmp(what, "check")) { reply_err(r->fd, 404, "fw/guard or fw/guard/check"); return; }
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	char *kind = qparam(r->query, "kind");
	if (!kind || (strcmp(kind, "dbx") && strcmp(kind, "sbat") && strcmp(kind, "firmware"))) { reply_err(r->fd, 400, "kind: dbx, sbat or firmware"); return; }
	int file = strcmp(kind, "firmware") != 0;
	if (file && (!r->body || !r->blen)) { reply_err(r->fd, 400, "the update is the request's body"); return; }
	if (!file && r->blen) { reply_err(r->fd, 400, "a firmware update is checked with no body"); return; }
	if (r->blen > FWG_MAX) { reply_err(r->fd, 413, "an update of at most 4 MB"); return; }
	if (file) {
		unlink(fwg_body); int f = open(fwg_body, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600);
		if (f < 0 || write(f, r->body, r->blen) != (ssize_t)r->blen) { if (f >= 0) close(f); unlink(fwg_body); reply_err(r->fd, 500, "the update could not be kept to be checked"); return; }
		close(f);
	}
	char why[900], *g = NULL; int yes = fw_guard_allows(kind, fwg_body, why, sizeof why, &g);
	if (file) unlink(fwg_body);
	str o = {0}; sadd(&o, "{\"ok\":true,\"kind\":\"%s\",\"allowed\":%s,\"why\":", kind, yes ? "true" : "false"); sjson(&o, why);
	sadd(&o, ",\"guard\":%s}", g && *g == '{' ? g : "null"); free(g);
	health_add("boot", "an update of kind %s was checked against the start-up files: %s", kind, yes ? "allowed" : "refused");
	reply_json(r->fd, &o);
}
