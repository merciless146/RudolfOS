/* (included by rudolfd.c before api_debian, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 10, item 1):
 * the services inside Debian, for Task Manager's System tab.
 *   GET  debian/services                     {"running","services":[{unit, own, active, sub, since, enabled, desc}],"incomplete"}: what was started
 *                                            since Debian started, and what the account enabled. Debian is never started for it
 *   POST debian/service?do=stop|restart&unit=NAME       one of Debian's root's: on the list of rudolfd-fresh.inc, so answered only with an
 *                                            administrator's permission given for it (in the Terminal the same needs sudo)
 *   POST debian/service-own?do=...&unit=NAME one of the person's own (systemctl --user): nobody else is asked
 * {"message":"done"}, or "busy": it still ends by itself (a service may take its time). The work is rudolf-debian's (rudolf-svchook.h), inside Debian,
 * as its root or its person there; the name is checked there too, and is one argument, never part of a command. What Debian answers is a
 * stranger's text: rudolf-debian lets through only the shape above. */
static int debsvc_word(const char *v, const char *more, size_t max) { size_t l = v ? strlen(v) : 0, i = 0; if (!l || l >= max || (!isalnum((unsigned char)*v) && *v != '_')) return 0; while (i < l && (isalnum((unsigned char)v[i]) || strchr(more, v[i]))) i++; return i == l; }
static void api_debsvc(struct req *r, const char *what)
{
	int post = !strcmp(r->method, "POST"), own = !strcmp(what, "-own");
	if (!strcmp(what, "s")) {
		if (post) { reply_err(r->fd, 405, "GET"); return; }
		if (debian_locked()) { reply_err(r->fd, 423, "Debian is in the encrypted folder, which opens at sign-in"); return; }
		reply_cmd_json(r, DEBIAN_BIN " services 2>/dev/null", "could not list Debian's services"); return;
	}
	if (*what && !own) { reply_err(r->fd, 404, "unknown Debian action"); return; }
	if (!post) { reply_err(r->fd, 405, "POST"); return; }
	char op[12] = "", unit[210] = ""; const char *q = qparam(r->query, "do"); if (q) snprintf(op, sizeof op, "%s", q);
	q = qparam(r->query, "unit"); if (!debsvc_word(q, ":-_.\\@", 200)) { reply_err(r->fd, 400, "not a service's name"); return; } snprintf(unit, sizeof unit, "%s", q);
	if (strcmp(op, "stop") && strcmp(op, "restart")) { reply_err(r->fd, 400, "do=stop or do=restart"); return; }
	char a0[] = "rudolf-debian", a1[] = "service", a4[] = "--user"; char *argv[] = {a0, a1, op, unit, own ? a4 : NULL, NULL};
	int p[2]; if (pipe2(p, O_CLOEXEC)) { reply_err(r->fd, 500, "could not ask Debian"); return; }
	pid_t c = fork();
	if (!c) { int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); } dup2(p[1], 2); execv(DEBIAN_BIN, argv); _exit(127); }
	close(p[1]); char why[600] = ""; size_t n = 0; ssize_t g; while (c > 0 && n < sizeof why - 1 && (g = read(p[0], why + n, sizeof why - 1 - n)) > 0) n += (size_t)g;
	close(p[0]); why[n] = 0; trim(why); int st = 1; if (c > 0) waitpid(c, &st, 0); int rc = c > 0 && WIFEXITED(st) ? WEXITSTATUS(st) : 1;
	if (rc == 2) reply_ok(r->fd, "busy"); else if (rc) reply_err(r->fd, 409, *why ? why : "it did not work"); else reply_ok(r->fd, "done");
}
