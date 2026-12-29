/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2):
 * USB devices held while the screen is locked, and a new keyboard asked about (/usr/lib/rudolf/usbhold, through the
 * devices helper: rudolf-devices.c "usb").
 *
 *   GET  usb/hold                 {"locked","asker","keyboard","held":[{"dev","name"}],"ask":{"dev","name","id","kind"}|null,
 *                                 "kept":[{"id","name"}]}   (1.6.5: with no keyboard waiting, "ask" is a network adapter that does:
 *                                 "net":true and net/adapters' fields; answered with net/adapter/allow|deny)
 *   POST usb/hold/lock            the page's lock screen is up: new USB devices wait (the native desktop's desktop/lock does
 *                                 this itself)
 *   POST usb/hold/unlock          the page's account unlocked: the held devices let in, {"in":["NAME (KIND)"],"asked":[...]},
 *                                 each said in System health (Hardware). Refused (423) while the native desktop's screen is
 *                                 locked: its own desktop/unlock, which checks the password here, lets them in
 *   POST usb/hold/asker?on=1|0    the desktop can ask "A new keyboard was plugged in: allow it?" (its dialog is loaded), or
 *                                 no longer can (a keyboard that waits is then let in, as before)
 *   POST usb/hold/allow?dev=DEV   the answer yes (the device is kept: vendor, product, serial); deny?dev=DEV the answer no
 *   POST usb/hold/forget?id=ID    a kept keyboard no longer let in by itself
 *
 * The question is answered with the pointer or a keyboard already in, never by the new keyboard (it is not let in until
 * the answer), so it needs no administrator. */
static int usbdev_arg_ok(const char *a)   /* as rudolf-devices.c's usbdev_ok */
{
	if (!a || !*a || strlen(a) > 31 || !isdigit((unsigned char)a[0])) return 0;
	const char *d = strchr(a, '-'); if (!d || !isdigit((unsigned char)d[1])) return 0;
	for (const char *c = a; *c; c++) if (!isdigit((unsigned char)*c) && *c != '-' && *c != '.') return 0;
	return !strchr(d + 1, '-') && !strstr(a, "..") && a[strlen(a) - 1] != '.';
}
static int usbid_arg_ok(const char *a)
{
	if (!a || !*a || strlen(a) > 80) return 0;
	for (const char *c = a; *c; c++) if (!isalnum((unsigned char)*c) && !strchr(":._-", *c)) return 0;
	return 1;
}
static char *usbhold_out(const char *w, const char *a)
{
	char cmd[160]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/usbhold %s%s%s 2>&1", w, a ? " " : "", a ? a : "");
	const char *av[] = { "devices", "usb", w, a, NULL };
	return root_dev_out(av, 1, cmd);
}
/* the lock: new devices wait (the native desktop's desktop/lock, and the page's usb/hold/lock) */
static void usbhold_lock(void) { free(usbhold_out("lock", NULL)); }
/* the unlock: the held devices let in, each said in System health; the helper's JSON (the caller frees it) */
static char *usbhold_unlock(void)
{
	char *o = usbhold_out("unlock", NULL); if (o) trim(o);
	if (!o || *o != '{') return o;
	const char *in = dj_get(o, "in"), *as = dj_get(o, "asked");
	for (int i = 0; in && i < 32; i++) { const char *e = dj_at(in, i); if (!e) break; char *s = dj_str(e);
		if (s) health_add("hardware", "plugged in while the screen was locked, let in when it was unlocked: %.120s", s);
		free(s); }
	for (int i = 0; as && i < 32; i++) { const char *e = dj_at(as, i); if (!e) break; char *s = dj_str(e);
		if (s) health_add("hardware", "plugged in while the screen was locked, asked about when it was unlocked: %.120s", s);
		free(s); }
	return o;
}
static void api_usbhold(struct req *r, const char *what, int post)
{
	if (!post && !*what) { reply_out_json(r, netad_ask(usbhold_out("json", NULL)), "the USB devices' state is not known"); return; }
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	if (!strcmp(what, "lock")) { char *o = usbhold_out("lock", NULL); if (o) trim(o);
		if (!o || strcmp(o, "locked")) reply_err(r->fd, 500, o && *o ? o : "that did not work"); else reply_ok(r->fd, "locked"); free(o); return; }
	if (!strcmp(what, "unlock")) {
		char lp[300]; dpath(lp, sizeof lp, "native-locked");
		if (!access(lp, F_OK)) { reply_err(r->fd, 423, "the screen is locked"); return; }
		char *o = usbhold_unlock();
		if (!o || *o != '{') { reply_err(r->fd, 500, o && *o ? o : "that did not work"); free(o); return; }
		reply(r->fd, 200, "application/json", o, strlen(o), NULL); free(o); return;
	}
	if (!strcmp(what, "asker")) {
		const char *on = qparam(r->query, "on"); if (!on || (strcmp(on, "1") && strcmp(on, "0"))) { reply_err(r->fd, 400, "on=1|0"); return; }
		char *o = usbhold_out("asker", *on == '1' ? "on" : "off"); if (o) trim(o);
		if (!o || strcmp(o, *on == '1' ? "on" : "off")) reply_err(r->fd, 500, o && *o ? o : "that did not work"); else reply_ok(r->fd, o); free(o); return;
	}
	if (!strcmp(what, "allow") || !strcmp(what, "deny")) {
		const char *d = qparam(r->query, "dev"); if (!usbdev_arg_ok(d)) { reply_err(r->fd, 400, "bad device"); return; }
		char *o = usbhold_out(what, d); if (o) trim(o);
		if (!o || (strcmp(o, "allowed") && strcmp(o, "not allowed"))) { reply_err(r->fd, o && strstr(o, "not asked") ? 409 : 500, o && *o ? o : "that did not work"); free(o); return; }
		health_add("hardware", !strcmp(what, "allow") ? "a new keyboard was allowed (USB %.31s)" : "a new keyboard was not allowed (USB %.31s)", d);
		reply_ok(r->fd, o); free(o); return;
	}
	if (!strcmp(what, "forget")) {
		const char *id = qparam(r->query, "id"); if (!usbid_arg_ok(id)) { reply_err(r->fd, 400, "bad keyboard"); return; }
		char *o = usbhold_out("forget", id); if (o) trim(o);
		if (!o || strcmp(o, "forgotten")) reply_err(r->fd, 500, o && *o ? o : "that did not work"); else { health_add("hardware", "a kept keyboard was forgotten"); reply_ok(r->fd, o); } free(o); return;
	}
	reply_err(r->fd, 404, "unknown USB action");
}
