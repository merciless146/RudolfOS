/*
 * native-compsw.inc - rudolf-native's side of the compositor's switch (1.6.5, docs/plan-1.6.5.md Part 11, item 4): when it is started,
 * what is done and said when it fails. The rules are compswitch.h's, the process and who watches it compguard.h's; what is drawn is
 * native-comp.inc's comp_body() (task CD), or the tests' stand-in's. Included twice: near the top for its names, before main() for the rest.
 * With COMP_CORE 0 there is nothing here at all: the program is the same, byte for byte. GPL-2.0-or-later.
 */
#ifndef CS_NAMES
#define CS_NAMES
#include "compswitch.h"
typedef struct { double x, y, w, h, s, r; unsigned win; int zero; } NcThumb;   /* a window's picture made small (comp_thumbs): its place on the screen, its scale; r: how round its corners are, where it lies over another's */
#if COMP_CORE
static void cs_set(JV *v); static void cs_state(GString *s); static void cs_early(void); static void cs_begin(void);
#ifndef COMP_STANDIN
#include "native-comp.inc"   /* (what the lock screen, the screen saver and the magnifier tell it) */
#endif
#else
#define cs_set(v) ((void)0)
#define cs_state(s) ((void)0)
#define cs_early() ((void)0)
#define cs_begin() ((void)0)
#endif
#if !COMP_CORE || defined(COMP_STANDIN)
#define comp_lock() ((void)0)
#define comp_drawn() ((void)0)
#define comp_unlock() ((void)0)
#define comp_listed() ((void)0)
#define comp_full() ((void)0)
#define comp_shading() 0
#define comp_shades() ((void)0)
#define comp_mag(cr, f, x, y, w, h) 0
#define comp_hid(w) 0
#define comp_thumbs(k, w, solid, in, n, t) ((void)(in), (void)(t))
#define comp_thumbed(k, f) 0
#endif
#elif COMP_CORE
#include "compguard.h"
#include <glib-unix.h>
static int CS_FD = -1, CS_ON, CS_READY, CS_ACCT = -1, CS_SAY, CS_NOTED, CS_REF;   /* CS_REF: refused: not asked for again by this process */ static char CS_WHY[16] = "";
static void cs_fail(int why);
#ifdef COMP_STANDIN
#include COMP_STANDIN     /* (the tests' stand-in: iso/qt/host/fixtures/compstand.inc) */
#define comp_share() 0
#define comp_ready(first) ((void)0)
#define comp_pops_end() ((void)0)
#else
#include "native-comp.inc"
#endif
static gpointer cs_health_thread(gpointer p) { char *j = p; http("POST", "/api/health", j, strlen(j), NULL); g_free(j); return NULL; }
static void cs_health(const char *m)
{
	fprintf(stderr, "rudolf-native: %s\n", m); GString *j = g_string_new("{\"k\":\"browser\",\"m\":"); json_esc(j, m); g_string_append(j, "}");
	g_thread_unref(g_thread_new("comp-health", cs_health_thread, g_string_free(j, FALSE)));
}
/* what the person is told: once, signed in and not over the lock screen (else at the next sign-in or unlock), and kept in the bell's list */
static void cs_tell(void)
{
	if (!CS_SAY || !USER_ID[0] || LOCKED) return;
	const char *t = "The desktop's compositor was turned off", *b = CS_SAY > 1
		? "It failed twice in a row, so it stays off until you turn it on again in Settings › Display, or Rudolf OS is updated. Your windows are as they were; only see-through and fading effects are missing."
		: "It failed, so the desktop draws without it. Your windows are as they were; only see-through and fading effects are missing. Rudolf OS tries it once more at the start after the next one.";
	CS_SAY = 0; char at[40]; snprintf(at, sizeof at, "%.0f", g_get_real_time() / 1000.0); const char *f[4] = { t, b, "info", at };
	nt_notef(fget_note4, (void *)f); if (!S.dnd && !S.nmute) toast_text(t, b, 12000);
}
/* it failed: this process never waits for it, and nothing of the desktop's is closed. X has undone the redirection already */
static void cs_fail(int why)
{
	CS_ON = 0; CS_NOTED = 1; snprintf(CS_WHY, sizeof CS_WHY, "%s", COMP_WHY[why]); if (CS_FD >= 0) cg_tell(CS_FD, 'X'); comp_pops_end();
	int c = comp_failed(COMP_WHY[why]); CompState s; int n = comp_read(&s) == 1 ? s.fails : 1; char m[380];
	if (c) { CS_SAY = n >= COMP_FAILS_MAX ? 2 : 1;
		snprintf(m, sizeof m, "the desktop's compositor was turned off: %s. The desktop draws without it, and nothing was closed. %s", comp_words(COMP_WHY[why]),
			n >= COMP_FAILS_MAX ? "It failed twice in a row, so it stays off until it is turned on again (Settings › Display) or Rudolf OS is updated" : "It stays off at the next start, and is tried again at the one after it"); }
	else { CS_REF = 1; snprintf(m, sizeof m, "the desktop's compositor is not used: %s", comp_words(COMP_WHY[why])); }
	cs_health(m); if (SIGN && gtk_widget_get_visible(SIGN)) wm_restack();   /* (the sign-in or lock screen above everything, whatever the order was) */
	gdk_window_invalidate_rect(gtk_widget_get_window(DESK), NULL, TRUE); frames_redraw(); bar_redraw(); cs_tell(); state_write();
}
static gboolean cs_word(gint fd, GIOCondition c, gpointer d)
{
	(void)c; (void)d; char b[8]; ssize_t n = recv(fd, b, sizeof b, 0);
	if (n < 0 && (errno == EAGAIN || errno == EINTR)) return G_SOURCE_CONTINUE;
	if (n <= 0) { close(fd); CS_FD = -1; if (CS_ON) cs_fail(CW_ERROR); return G_SOURCE_REMOVE; }   /* (the keeper has gone, and the compositor with it) */
	for (ssize_t i = 0; i < n; i++) {
		if ((b[i] == 'K' || b[i] == 'L') && CS_ON) { comp_ok(); snprintf(CS_WHY, sizeof CS_WHY, "ok"); state_write(); }
		else if (b[i] > 'a' && b[i] < 'a' + CW_N && CS_ON) cs_fail(b[i] - 'a');
	}
	return G_SOURCE_CONTINUE;
}
static void cs_apply(void)
{
	if (!CS_READY) return;
	const char *why = ""; int w = comp_wanted(CS_ACCT, &why);
	if (w && !CS_ON) {
		if (CS_REF) why = "refused";
		else if (CS_FD < 0) why = "error";
		else if (comp_started()) why = "state";
		else if (comp_ready(0), cg_tell(CS_FD, 'S')) { comp_failed("refused"); why = "error"; }
		else { CS_ON = 1; why = "started"; }
	} else if (w) why = CS_WHY;
	else if (CS_ON) { comp_pops_end(); CS_ON = 0; cg_tell(CS_FD, 'X'); comp_stopped(); }
	if (strcmp(CS_WHY, why)) { snprintf(CS_WHY, sizeof CS_WHY, "%s", why); fprintf(stderr, "rudolf-native: compositor: %s\n", why); state_write(); }
	/* (off because of what happened at an earlier start: said once in the health log) */
	if (!CS_ON && !CS_NOTED && comp_why(why) >= CW_STATE && strcmp(why, "started")) { CS_NOTED = 1; char m[300]; snprintf(m, sizeof m, "the desktop's compositor is off at this start: %s%s", comp_why(why) >= CW_CRASH ? "last time " : "", comp_words(why)); cs_health(m); }
	cs_tell();
}
/* the account's setting "compos" (true or false; not there: not chosen), with every other setting: at the sign-in, and when Settings saves */
static void cs_set(JV *v) { CS_ACCT = USER_ID[0] && v && v->t == 1 ? (v->n ? 1 : 0) : -1; cs_apply(); }
static void cs_state(GString *s) { g_string_append_printf(s, "compositor %d %s\n", CS_ON, CS_WHY[0] ? CS_WHY : "-"); }
/* the keeper, before there is a thread, GTK or X here; none when the kernel's word or root's file says off: nothing can turn it on then */
static void cs_early(void) { const char *w = ""; comp_wanted(1, &w); int k = comp_why(w); if ((!*w || k > CW_FILE) && !comp_share()) CS_FD = cg_open(comp_body); }
static void cs_begin(void) { if (CS_FD >= 0) g_unix_fd_add(CS_FD, G_IO_IN | G_IO_HUP | G_IO_ERR, cs_word, NULL); comp_ready(1); CS_READY = 1; cs_apply(); }
#endif
