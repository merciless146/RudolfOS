/* compsw165_t.sh's program: compswitch.h asked and told by itself, one command a process, as a start of the desktop would.
 *   compswt wanted [ACCT] | look [ACCT] | started | ok | failed WHY | stopped | again | words WHY | run WHY|ok|long|leave   (run: wanted, started, then so; refused0: refused before it was right)
 *   compswt guard SECS   (compguard.h with the stand-in: what the keeper says, each with its time)   GPL-2.0-or-later. */
#ifndef COMP_CORE
#define COMP_CORE 2
#endif
#include "compswitch.h"
#ifdef GUARD
#include "compguard.h"
#include "compstand.inc"
#endif
static void show(void) { CompState s; int r = comp_read(&s); if (r != 1) printf(" | %s\n", r ? "bad" : "none"); else printf(" | %c %d %d %s\n", s.st, s.fails, s.rest, COMP_WHY[s.why][0] ? COMP_WHY[s.why] : "-"); }
int main(int argc, char **argv)
{
	const char *c = argc > 1 ? argv[1] : "", *a = argc > 2 ? argv[2] : "", *why = "";
	if (!strcmp(c, "wanted")) { int w = comp_wanted(*a ? atoi(a) : -1, &why); printf("%d %s", w, *why ? why : "-"); show(); }
	else if (!strcmp(c, "look")) { static const char *const L[] = { "off", "next", "starting", "on" }; int n = 0, k = comp_look(*a ? atoi(a) : -1, &why, &n); printf("%s %s %d", L[k], *why ? why : "-", n); show(); }
	else if (!strcmp(c, "again")) { printf("%d", comp_again()); show(); }
	else if (!strcmp(c, "words")) puts(comp_words(a));
	else if (!strcmp(c, "failed")) { printf("%d", comp_failed(a)); show(); }
	else if (!strcmp(c, "run")) {
		int w = comp_wanted(-1, &why); if (!w) { printf("no %s", why); show(); return 0; }
		if (comp_started()) { printf("not started"); show(); return 0; }
		if (!strcmp(a, "leave")) {}
		else if (!strcmp(a, "ok")) comp_ok();
		else if (!strcmp(a, "long")) { comp_ok(); comp_t0 -= COMP_LONG_S; comp_ok(); }
		else if (!strcmp(a, "stop")) comp_stopped();
		else if (!strcmp(a, "refused0")) comp_failed("refused");   /* (before it was right) */
		else { comp_ok(); comp_failed(a); }
		printf("ran"); show();
	}
#ifdef GUARD
	else if (!strcmp(c, "guard")) {
		int fd = cg_open(comp_body); long long t0 = comp_mono(), end = t0 + atoi(a); cg_tell(fd, 'S'); struct pollfd p = { fd, POLLIN, 0 };
		while (comp_mono() < end) { char b; if (poll(&p, 1, 200) == 1 && recv(fd, &b, 1, 0) == 1) { if (b == 'K' || b == 'L' || b == 'Q') printf("%c %lld\n", b, comp_mono() - t0); else printf("%s %lld\n", COMP_WHY[b - 'a'], comp_mono() - t0); fflush(stdout); } }
	}
#endif
	else return 2;
	return 0;
}
