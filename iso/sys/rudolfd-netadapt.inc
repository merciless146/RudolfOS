/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 22; the owner,
 * 2026-12-28): a network adapter plugged in by USB waits for an answer (/usr/lib/rudolf/netplug, through the network helper).
 *
 *   GET  net/adapters                {"ok","adapters":[{"dev","if","usb","id","name","maker","kind","mac","allowed":"yes"|"no"|"new"|
 *                                    "builtin","held","local","internet"}],"ask":one of them|null}
 *   POST net/adapter/allow?dev=DEV   let it use the network: an administrator's, each time (rudolfd-fresh.inc, FR_ALWAYS)
 *   POST net/adapter/deny?dev=DEV    not, or no longer: anyone's who is signed in, as it only takes away
 *   POST net/adapter/local?dev=DEV   without internet, use it for its own devices (a printer's cable): an administrator's
 *   POST net/adapter/nolocal?dev=DEV no longer
 * The question itself is asked with usb/hold's (rudolfd-usbhold.inc: "ask" with "net":true), by both desktops. */
static int netad_dev_ok(const char *d)
{
	if (!d || !*d || strlen(d) > 31 || *d == '-') return 0;
	for (; *d; d++) if (!isalnum((unsigned char)*d) && !strchr("._-", *d)) return 0;
	return 1;
}
static char *netad_list(void)
{
	const char *av[] = { "network", "adapters", NULL }; char *o = root_net_try(av, 0); if (!o) o = run_out("/usr/lib/rudolf/netplug adapters 2>/dev/null");
	if (o) trim(o); if (!o || *o != '{') { free(o); return NULL; } return o;
}
/* usb/hold's answer O with the adapter that waits as its question, when no keyboard does (O is freed) */
static char *netad_ask(char *o)
{
	char *at = o ? strstr(o, "\"ask\":null") : NULL; if (!at) return o;
	char *l = netad_list(); const char *a = l ? dj_get(l, "ask") : NULL; const char *end = l ? l + strlen(l) - 1 : NULL;   /* ("ask" is the last: its object ends before the last brace) */
	if (a && *a == '{' && end > a) { str s = {0}; sadd(&s, "%.*s\"ask\":{\"net\":true,", (int)(at - o), o); sadd(&s, "%.*s", (int)(end - a - 1), a + 1); sadd(&s, "%s", at + 10); free(o); o = s.b; }
	free(l); return o;
}
static int api_netad(struct req *r, const char *p, int post)
{
	if (!strcmp(p, "net/adapters")) { char *l = netad_list(); if (!l) { reply_err(r->fd, 500, "the network adapters are not known"); return 1; } str s = {0}; sadd(&s, "%s", l); free(l); reply_json(r->fd, &s); return 1; }
	if (strncmp(p, "net/adapter/", 12)) return 0;
	const char *w = p + 12, *d = qparam(r->query, "dev"); static const char *const W[] = { "allow", "allowed", "deny", "not allowed", "local", "local", "nolocal", "nolocal" };
	if (!post) { reply_err(r->fd, 405, "POST"); return 1; }
	int k = 0; while (k < 8 && strcmp(w, W[k])) k += 2; if (k == 8) { reply_err(r->fd, 404, "unknown adapter action"); return 1; }
	if (!netad_dev_ok(d)) { reply_err(r->fd, 400, "bad device"); return 1; }
	char dv[32]; snprintf(dv, sizeof dv, "%s", d); char cmd[128]; snprintf(cmd, sizeof cmd, "/usr/lib/rudolf/netplug %s %s 2>&1", W[k], dv);   /* (letters, digits and ._- only: netad_dev_ok) */
	const char *av[] = { "network", "adapter", W[k], dv, NULL }; char *o = root_net_try(av, 1); if (!o) o = run_out(cmd);
	if (o) trim(o);
	if (!o || strcmp(o, W[k + 1])) { reply_err(r->fd, o && strstr(o, "not plugged in") ? 409 : 500, o && *o ? o : "that did not work"); free(o); return 1; }
	static const char *const SAY[] = { "a network adapter was allowed (%.31s)", "a network adapter was not allowed (%.31s)", "a wired connection without internet may be used for its own devices (%.31s)", "a wired connection without internet is no longer used for its own devices (%.31s)" };
	health_add("hardware", SAY[k / 2], dv); reply_ok(r->fd, o); free(o); return 1;
}
