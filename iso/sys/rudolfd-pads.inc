/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 28, item 1d; track C2):
 * game controllers, through the devices helper (rudolf-devices.c "pads": /usr/lib/rudolf/pads).
 *
 *   GET  pads/list                    {"ok":true,"pads":[{"id":"event7","player":1,"name","kind","vp","bus","battery":80|null,
 *                                     "charging","lights"}]}: the controllers connected, and nothing else (no other input
 *                                     device, no path)
 *   POST pads/led?dev=eventN&player=N controller eventN is player N (1 to 8; 0: its player lights off): its own player lights set
 *                                     ("set", or "no lights" when its driver has none); anything not a controller refused (400)
 *
 * The notifications ("Controller connected") come from udev's own event (pad lines in the events), not from here. Neither
 * request opens a controller or gives anything to an account: the raw devices stay joyperm's (item 1a). */
static int padev_arg_ok(const char *a)   /* as rudolf-devices.c's padev_ok */
{
	if (!a || strncmp(a, "event", 5)) return 0;
	size_t n = strlen(a + 5); return n >= 1 && n <= 4 && strspn(a + 5, "0123456789") == n;
}
static void api_pads(struct req *r, const char *what, int post)
{
	if (!strcmp(what, "list")) {
		if (post) { reply_err(r->fd, 405, "GET"); return; }
		const char *av[] = { "devices", "pads", "json", NULL };
		reply_out_json(r, root_dev_out(av, 0, "/usr/lib/rudolf/pads json 2>/dev/null"), "the game controllers are not known"); return;
	}
	if (!strcmp(what, "led")) {
		if (!post) { reply_err(r->fd, 405, "POST"); return; }
		const char *d = qparam(r->query, "dev"), *pl = qparam(r->query, "player");
		if (!padev_arg_ok(d)) { reply_err(r->fd, 400, "not a controller"); return; }
		if (!pl || strlen(pl) != 1 || pl[0] < '0' || pl[0] > '8') { reply_err(r->fd, 400, "a player is 0 to 8"); return; }
		char cmd[96]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/pads led %s %s 2>&1", d, pl);
		const char *av[] = { "devices", "pads", "led", d, pl, NULL };
		char *o = root_dev_out(av, 1, cmd); if (o) trim(o);
		if (o && (!strcmp(o, "set") || !strcmp(o, "no lights"))) reply_ok(r->fd, o);
		else reply_err(r->fd, o && strstr(o, "not a controller") ? 400 : 500, o && *o ? o : "that did not work");
		free(o); return;
	}
	reply_err(r->fd, 404, "unknown controllers request");
}
