/*
 * rudolf-launch - start Chromium with the Rudolf OS shell (an Isolated Web App) as the desktop.
 *
 *   rudolf-launch SHELL-ID CHROME [ARGS...]
 *
 * Chromium only opens an Isolated Web App when the browser itself asks for it: not from the command line, a
 * start-up page, a web page or an extension. rudolf-launch starts Chromium with --remote-debugging-pipe (a
 * private pipe on file descriptors 3 and 4 that only this process holds; no network port), then over that pipe:
 *   - opens isolated-app://SHELL-ID/ as a window and makes it fullscreen,
 *   - closes the starting tab,
 *   - lets the shell capture the pointer (games) without a prompt, and (1.6.3 Part 31) have its unframed window
 *     (window-management: Oracle's own Chromium shows one bar, Rudolf's),
 *   - opens the shell again whenever its window is closed.
 * It exits with Chromium. If the shell never brings the desktop up, the session's watchdog notices (no
 * heartbeat) and starts the desktop page without the shell.
 *
 *   rudolf-launch --oracle CONTROL SHELL-ID CHROME [ARGS...]      (1.5.9, docs/plan-1.5.9.md 12.3c)
 *
 * Oracle on the native desktop: one Chromium for every Oracle window, each window the shell with Oracle alone in it
 * (isolated-app://SHELL-ID/#app=browser&...: the shell passes its #... on to the desktop page, which opens Oracle in
 * one-app mode with the shell's real tabs). CONTROL is a FIFO rudolf-native writes to, one line per window:
 *   open W H X Y HASH       a window of W x H at X,Y (0 0 0 0: Chromium's choice) for isolated-app://SHELL-ID/#HASH
 * Chromium starts with no window; when the last of the shell's windows has closed, Chromium is closed and this exits.
 * (12.3c step 5) The desktop page in each window (http://127.0.0.1:8080/#app=...) gets rudolfNativeOracle(JSON), a
 * DevTools binding on this private pipe (no website tab has it): what the page tells the native desktop, as its
 * rudolfNative message handler does in WebKit, is written to standard output, one line each: "msg SESSION JSON" (SESSION:
 * the page's, for an answer). On CONTROL, "act SESSION ID" runs a notification's own action in that page (a toast's click).
 * The page's own full screen ({"op":"fs","on":1|0}, shell26.js's stand-in) is done here: its window in Chromium's full screen.
 * "mirror ACCOUNT" has every desktop page take the files an app's window saved from rudolfd's mirror (__oaMirrorIn); (1.6.0) "set
 * ACCOUNT" its settings (__oaSetIn); "close X Y W H"
 * asks the page of the window at that place to close, as its own ✕ (the frame's ✕ on the native desktop). A page closing its window
 * says so ({"op":"closing"}): the last one while a download is arriving is taken off the screen ("hide X Y W H" on standard output)
 * and its page closes once Chromium's downloads have finished and it has filed them (Chromium never asks "Download is in progress").
 * (1.6.0) Each desktop page's title (the window's title as the page has it: {"op":"title","t":...}, sent as it changes and asked for
 * once the binding is there) is written as "title X Y W H JSON-STRING", X Y W H its window's place: Rudolf's Chromium 158 left an
 * Oracle window's own title at the shell's name, which is all the native desktop saw.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static int to_chrome = -1, from_chrome = -1, next_id = 1;
static char shell_url[128], shell_target[64];
static char buf[1 << 20]; static size_t blen;
static int debug;   /* RUDOLF_LAUNCH_DEBUG=1: log the conversation with Chromium on stderr */

static void send_cmd(const char *method, const char *params)
{
	char m[1024];
	int n = snprintf(m, sizeof m, "{\"id\":%d,\"method\":\"%s\",\"params\":%s}", next_id++, method, params ? params : "{}");
	if (n <= 0 || n >= (int)sizeof m) return;
	if (debug) fprintf(stderr, "launch >> %s\n", m);
	if (write(to_chrome, m, n + 1) < 0) {}   /* messages end with a NUL byte */
}
/* the string value of "key":"..." in msg (first one), or "" */
static void field(const char *msg, const char *key, char *out, size_t n)
{
	char k[64]; snprintf(k, sizeof k, "\"%s\":\"", key);
	const char *p = strstr(msg, k); out[0] = 0;
	if (!p) return;
	p += strlen(k);
	size_t i = 0; while (*p && *p != '"' && i + 1 < n) out[i++] = *p++;
	out[i] = 0;
}
static long num_field(const char *msg, const char *key)
{
	char k[64]; snprintf(k, sizeof k, "\"%s\":", key);
	const char *p = strstr(msg, k);
	return p ? strtol(p + strlen(k), NULL, 10) : -1;
}
static int open_id, tries, ready;

/* ---- the memory each page uses, for Task Manager (Chromium does not say which process belongs to which tab).
   While rudolfd asks (it touches WANT when Task Manager looks), every 2 seconds: list the targets, attach to each
   page (the desktop and Oracle's tabs), ask for its JavaScript memory, and write {url, used} to OUT. */
/* (1.6.3: RUDOLF_TABMEM_DIR instead of /run/user/1000, for the host tests only) */
static const char *tm_dir(void) { const char *d = getenv("RUDOLF_TABMEM_DIR"); return d && *d == '/' && strlen(d) < 200 ? d : "/run/user/1000"; }
static char WANT[256], OUTF[256], OUTT[260];
static void tm_paths(void) { snprintf(WANT, sizeof WANT, "%s/rudolf-tabmem.want", tm_dir()); snprintf(OUTF, sizeof OUTF, "%s/rudolf-tabmem.json", tm_dir()); snprintf(OUTT, sizeof OUTT, "%s.tmp", OUTF); }
#define MAXT 64
static struct { char target[64], session[64], url[512]; long long used; int attach_id, heap_id, seen; } tm[MAXT];
static int tm_list_id;
static void tp_json(FILE *f);   /* (1.6.3: below) */
static long long tm_last;
static int tm_slot(const char *target)
{
	int free_i = -1;
	for (int i = 0; i < MAXT; i++) { if (!strcmp(tm[i].target, target)) return i; if (free_i < 0 && !tm[i].target[0]) free_i = i; }
	if (free_i >= 0) { memset(&tm[free_i], 0, sizeof tm[free_i]); snprintf(tm[free_i].target, sizeof tm[free_i].target, "%s", target); tm[free_i].used = -1; }
	return free_i;
}
static void tm_write(void)
{
	FILE *f = fopen(OUTT, "w"); if (!f) return;
	fprintf(f, "{\"time\":%lld,\"pages\":[", (long long)time(NULL));
	int first = 1;
	for (int i = 0; i < MAXT; i++) if (tm[i].target[0] && tm[i].used >= 0) { fprintf(f, "%s{\"url\":\"%s\",\"used\":%lld}", first ? "" : ",", tm[i].url, tm[i].used); first = 0; }
	fprintf(f, "]"); tp_json(f); fprintf(f, "}\n"); fclose(f); rename(OUTT, OUTF);   /* (1.6.3: each tab's process, tp_json) */
}
static void send_session(const char *session, const char *method, const char *params, int *id_out)
{
	char m[512];
	*id_out = next_id;
	int n = snprintf(m, sizeof m, "{\"id\":%d,\"sessionId\":\"%s\",\"method\":\"%s\",\"params\":%s}", next_id++, session, method, params ? params : "{}");
	if (n > 0 && n < (int)sizeof m && write(to_chrome, m, n + 1) < 0) {}
}
static void tm_tick(long long now)
{
	struct stat st;
	if (stat(WANT, &st) || time(NULL) - st.st_mtime > 15 || now - tm_last < 2000 || !shell_target[0]) return;
	tm_last = now;
	tm_write();
	for (int i = 0; i < MAXT; i++) tm[i].seen = 0;
	tm_list_id = next_id; send_cmd("Target.getTargets", NULL);
}
/* a reply to the memory probe: 1 when handled */
static int tm_handle(const char *msg, long id)
{
	if (id <= 0) return 0;
	if (id == tm_list_id) {
		for (const char *q = strstr(msg, "{\"targetId\""); q; q = strstr(q + 1, "{\"targetId\"")) {
			const char *e = strchr(q, '}'); if (!e) break;
			char one[1024], t[64], ty[32], url[512]; size_t n = (size_t)(e - q + 1) < sizeof one - 1 ? (size_t)(e - q + 1) : sizeof one - 1;
			memcpy(one, q, n); one[n] = 0;
			field(one, "type", ty, sizeof ty); field(one, "url", url, sizeof url); field(one, "targetId", t, sizeof t);
			if ((strcmp(ty, "webview") && strcmp(ty, "page")) || !strncmp(url, "isolated-app://", 15) || !t[0]) continue;
			int k = tm_slot(t); if (k < 0) continue;
			tm[k].seen = 1; snprintf(tm[k].url, sizeof tm[k].url, "%s", url);
			{ size_t ul = strlen(tm[k].url); while (ul && tm[k].url[ul - 1] == '\\') tm[k].url[--ul] = 0; }   /* a cut-off escape */
			if (!tm[k].session[0]) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\",\"flatten\":true}", t); tm[k].attach_id = next_id; send_cmd("Target.attachToTarget", p); }
			else send_session(tm[k].session, "Runtime.getHeapUsage", NULL, &tm[k].heap_id);
		}
		for (int i = 0; i < MAXT; i++) if (tm[i].target[0] && !tm[i].seen) tm[i].target[0] = 0;   /* gone */
		return 1;
	}
	for (int i = 0; i < MAXT; i++) {
		if (!tm[i].target[0]) continue;
		if (id == tm[i].attach_id) {
			tm[i].attach_id = 0;
			field(msg, "sessionId", tm[i].session, sizeof tm[i].session);
			if (tm[i].session[0]) send_session(tm[i].session, "Runtime.getHeapUsage", NULL, &tm[i].heap_id);
			return 1;
		}
		if (id == tm[i].heap_id) { tm[i].heap_id = 0; long long u = num_field(msg, "usedSize"); if (u >= 0) tm[i].used = u; return 1; }
	}
	return 0;
}

/* ---- (1.6.3, docs/plan-1.6.3.md Part 4) which process shows each of Oracle's tabs, and what each process holds, for a tab's
   tooltip. Chromium does not say which process shows a Controlled Frame; a trace of a shell window does: DevTools' event
   "TracingStartedInBrowser" lists every frame of that window and of its tabs (guests), each with its process ID. While Task Manager
   or a tooltip asks (WANT, as above), every 2 seconds: each shell window in turn is traced for a moment (category
   disabled-by-default-devtools.timeline, started and ended at once), its frames kept as {h: a hash of the address without its
   #part (FNV-1a; the address itself is not written), p: the process, f: the frame, up: its parent, m: a window's or a tab's own
   page}, and each of those processes' Pss and RssAnon read from /proc (the same user's processes). Written as "frames" and "mem"
   beside the pages (the desktop's Chromium: OUTF) or, for Oracle's own Chromium (--oracle: Native, the encrypted setting, Tor
   windows), into a file of its own, TPOUT, removed when this exits; rudolfd's processes reply passes both on. */
#define TPOUT "%s/rudolf-tabmem-o%d.json"
#define TPF 256
struct tpframe { unsigned h; int pid, main; char f[40], up[40]; };
static struct tpframe tp_f[TPF], tp_done[TPF]; static int tp_nf, tp_ndone = -1;
static struct { char target[64], session[80]; int attach_id; } tp_w[64]; static int tp_nw;
static int tp_cur = -1, tp_start_id, tp_end_id, tp_oracle; static long long tp_t0, tp_last, tp_at; static char tp_file[260];
static int tp_handle(const char *msg);
static void tp_write_file(void);
/* the address in a frame's "url":"..." (escapes undone), without its #part, hashed */
static unsigned tp_hash(const char *obj)
{
	const char *p = strstr(obj, "\"url\":\""); unsigned h = 2166136261u; if (!p) return 0;
	for (p += 7; *p && *p != '"'; p++) {
		unsigned c = (unsigned char)*p;
		if (c == '\\' && p[1]) { p++; c = (unsigned char)*p;
			if (c == 'u') { unsigned v = 0; for (int i = 1; i <= 4; i++) { char x = p[i]; if (!x) return 0; v = v * 16 + (x >= '0' && x <= '9' ? x - '0' : x >= 'a' && x <= 'f' ? x - 'a' + 10 : x >= 'A' && x <= 'F' ? x - 'A' + 10 : 0); }
				p += 4; if (v >= 0x80) return 0; c = v; }   /* (an address is ASCII: anything else is not matched) */
			else if (c == 'n' || c == 't' || c == 'r' || c == 'b' || c == 'f') return 0; }
		if (c == '#') break;
		h ^= c; h *= 16777619u;
	}
	return h;
}
/* the frames of a TracingStartedInBrowser event in msg, added to tp_f */
static void tp_frames(const char *msg)
{
	/* (an event's "args" come before its "name": the frames are taken from {"args":{"data":{...,"frames":[...]...}},"cat":...,
	   "name":"TracingStartedInBrowser"}, the event that names them coming after them) */
	if (!strstr(msg, "\"name\":\"TracingStartedInBrowser\"")) return;
	for (const char *fr = strstr(msg, "\"frames\":[{\"frame\":"); fr; fr = strstr(fr + 1, "\"frames\":[{\"frame\":")) {
	int n0 = tp_nf; const char *o = fr + 10;
	for (; *o == '{' && tp_nf < TPF; ) {
		/* one frame: {...} with no object inside; strings skipped so that a } in an address does not end it */
		const char *e = o + 1; int instr = 0;
		for (; *e; e++) { if (instr) { if (*e == '\\' && e[1]) e++; else if (*e == '"') instr = 0; } else if (*e == '"') instr = 1; else if (*e == '}') break; }
		if (!*e) break;
		static char one[4096]; size_t n = (size_t)(e - o + 1);
		if (n < sizeof one) {
			memcpy(one, o, n); one[n] = 0;
			struct tpframe *t = &tp_f[tp_nf]; memset(t, 0, sizeof *t);
			t->pid = (int)num_field(one, "processId"); field(one, "frame", t->f, sizeof t->f); field(one, "parent", t->up, sizeof t->up);
			t->main = strstr(one, "\"isOutermostMainFrame\":true") != NULL; t->h = tp_hash(one);
			if (t->pid > 0 && t->f[0]) tp_nf++;
		}
		o = e + 1; if (*o == ',') o++;
	}
	/* (kept only when the event they belong to is TracingStartedInBrowser: the array, its data's end, then the event's name) */
	const char *nm = strstr(o, "\"name\":\""); if (!nm || nm - o > 400 || strncmp(nm, "\"name\":\"TracingStartedInBrowser\"", 32)) tp_nf = n0;
	}
}
/* a process's Pss and RssAnon in kB (-1: not readable) */
static void tp_mem(int pid, long *pss, long *anon)
{
	char path[64], l[256]; *pss = *anon = -1;
	snprintf(path, sizeof path, "/proc/%d/smaps_rollup", pid); FILE *f = fopen(path, "r");
	if (f) { while (fgets(l, sizeof l, f)) if (!strncmp(l, "Pss:", 4)) { *pss = atol(l + 4); break; } fclose(f); }
	snprintf(path, sizeof path, "/proc/%d/status", pid); f = fopen(path, "r");
	if (f) { while (fgets(l, sizeof l, f)) if (!strncmp(l, "RssAnon:", 8)) { *anon = atol(l + 8); break; } fclose(f); }
}
/* "frames":[...],"mem":{...} of the last complete round */
static void tp_json(FILE *f)
{
	if (tp_ndone < 0) return;
	fprintf(f, ",\"ftime\":%lld,\"frames\":[", tp_at);
	for (int i = 0; i < tp_ndone; i++) fprintf(f, "%s{\"h\":%u,\"p\":%d,\"m\":%d,\"f\":\"%s\",\"up\":\"%s\"}", i ? "," : "", tp_done[i].h, tp_done[i].pid, tp_done[i].main, tp_done[i].f, tp_done[i].up);
	fprintf(f, "],\"mem\":{");
	int first = 1;
	for (int i = 0; i < tp_ndone; i++) {
		int seen = 0; for (int k = 0; k < i; k++) if (tp_done[k].pid == tp_done[i].pid) { seen = 1; break; }
		if (seen) continue;
		long pss, anon; tp_mem(tp_done[i].pid, &pss, &anon);
		fprintf(f, "%s\"%d\":[%ld,%ld]", first ? "" : ",", tp_done[i].pid, pss, anon); first = 0;
	}
	fprintf(f, "}");
}
/* the next window to trace (tp_cur), or the round is over */
static void tp_next(void)
{
	for (tp_cur++; tp_cur < tp_nw; tp_cur++) {
		if (!tp_w[tp_cur].target[0]) continue;
		if (!tp_w[tp_cur].session[0]) { if (!tp_w[tp_cur].attach_id) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\",\"flatten\":true}", tp_w[tp_cur].target); tp_w[tp_cur].attach_id = next_id; send_cmd("Target.attachToTarget", p); } return; }
		send_session(tp_w[tp_cur].session, "Tracing.start", "{\"traceConfig\":{\"includedCategories\":[\"disabled-by-default-devtools.timeline\"],\"excludedCategories\":[\"*\"]},\"transferMode\":\"ReportEvents\"}", &tp_start_id);
		return;
	}
	/* every window done */
	memcpy(tp_done, tp_f, sizeof tp_f); tp_ndone = tp_nf; tp_cur = -1; tp_at = time(NULL);
	if (tp_oracle) tp_write_file(); else tm_write();   /* (written at once: the tooltip waits for a round begun after it opened) */
}
static void tp_write_file(void)
{
	char tmp[280]; snprintf(tmp, sizeof tmp, "%s.tmp", tp_file);
	FILE *f = fopen(tmp, "w"); if (!f) return;
	fprintf(f, "{\"time\":%lld", (long long)time(NULL)); tp_json(f); fprintf(f, "}\n"); fclose(f); rename(tmp, tp_file);
}
static void tp_gone(void) { if (tp_file[0]) unlink(tp_file); }
static void fc_cleanup(void);
static void tp_sig(int sig) { if (tp_file[0]) unlink(tp_file); fc_cleanup(); signal(sig, SIG_DFL); raise(sig); }   /* (1.6.3 Part 22: a website's open question withdrawn too) */   /* (stopped by the session: as before, the file gone too) */
/* the shell windows to trace: the desktop's (shell_target) or Oracle's (o_win), set by the caller */
static void tp_set(int i, const char *target)
{
	if (i >= 64) return;
	if (strcmp(tp_w[i].target, target)) { snprintf(tp_w[i].target, sizeof tp_w[i].target, "%s", target); tp_w[i].session[0] = 0; tp_w[i].attach_id = 0; }
}
/* every 2 seconds while asked: a round over the windows (one at a time: Chromium traces one session at a time) */
static void tp_tick(long long now, int nw)
{
	struct stat st;
	if (stat(WANT, &st) || time(NULL) - st.st_mtime > 15 || now - tp_last < 2000) return;
	if (tp_cur >= 0 && now - tp_t0 < 6000) return;   /* (a round still going: a window that never answered is given up after 6 s) */
	for (int i = nw; i < tp_nw; i++) tp_w[i].target[0] = 0;
	tp_nw = nw; tp_last = now; tp_t0 = now; tp_nf = 0; tp_cur = -1; tp_start_id = tp_end_id = 0;
	if (!tp_file[0] && tp_oracle) { snprintf(tp_file, sizeof tp_file, TPOUT, tm_dir(), (int)getpid()); atexit(tp_gone); }
	tp_next();
}
/* a reply or event of the trace: 1 when handled */
static int tp_handle(const char *msg)
{
	if (tp_cur < 0 && !strstr(msg, "\"Tracing.")) {
		/* (an attachment answered after its round was given up) */
		long id = strstr(msg, "\"method\"") ? 0 : num_field(msg, "id");
		for (int i = 0; id > 0 && i < tp_nw; i++) if (tp_w[i].attach_id == id) { tp_w[i].attach_id = 0; field(msg, "sessionId", tp_w[i].session, sizeof tp_w[i].session); return 1; }
		return 0;
	}
	long id = strstr(msg, "\"method\"") ? 0 : num_field(msg, "id");
	if (id > 0) {
		for (int i = 0; i < tp_nw; i++) if (tp_w[i].attach_id == id) {
			tp_w[i].attach_id = 0; field(msg, "sessionId", tp_w[i].session, sizeof tp_w[i].session);
			if (i == tp_cur) { if (tp_w[i].session[0]) { tp_cur--; tp_next(); } else tp_next(); }   /* (attached: its trace; refused: the next one) */
			return 1;
		}
		if (id == tp_start_id) { tp_start_id = 0;
			if (strstr(msg, "\"error\"") || tp_cur < 0) { if (tp_cur >= 0) { tp_w[tp_cur].session[0] = 0; tp_next(); } return 1; }   /* (the window has gone: attached again next time) */
			send_session(tp_w[tp_cur].session, "Tracing.end", NULL, &tp_end_id); return 1; }
		if (id == tp_end_id) { tp_end_id = 0; if (strstr(msg, "\"error\"") && tp_cur >= 0) tp_next(); return 1; }
		return 0;
	}
	if (tp_cur < 0 || !tp_w[tp_cur].session[0]) return strstr(msg, "\"method\":\"Tracing.") != NULL;
	char sid[80]; field(msg, "sessionId", sid, sizeof sid);
	if (strcmp(sid, tp_w[tp_cur].session)) return strstr(msg, "\"method\":\"Tracing.") != NULL;
	if (strstr(msg, "\"method\":\"Tracing.dataCollected\"")) { tp_frames(msg); return 1; }
	if (strstr(msg, "\"method\":\"Tracing.tracingComplete\"")) { tp_next(); return 1; }
	return strstr(msg, "\"method\":\"Tracing.") != NULL;
}
static long long retry_at;
static long long now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
static void open_shell(void)
{
	char p[256]; snprintf(p, sizeof p, "{\"url\":\"%s\"}", shell_url);
	open_id = next_id; send_cmd("Target.createTarget", p);
	shell_target[0] = 0; tries++;
}

/* ---- (1.6.3, docs/plan-1.6.3.md Part 22, item 3) a website's file chooser: the desktop's own dialog, never Chromium's.
   The owner (2026-12-03, GitHub's "Upload a photo…"): a site's <input type=file> opened Chromium's own (GTK's) dialog, whose
   places are the desktop user's, not the account's, and which looks like no part of Rudolf OS. Each of Oracle's tabs (a
   Controlled Frame: a "webview" target; never the desktop's own page, http://127.0.0.1:8080, whose choosers are its own) is
   attached here, and Page.setInterceptFileChooserDialog keeps Chromium from showing a dialog. When a page opens one
   (Page.fileChooserOpened), its input's accept and multiple are read (DOM.describeNode; a folder input, webkitdirectory, is
   said not to work here) and the question goes to
   the desktop as Linux apps' do: a request file in /run/rudolf/portal/req ({"kind":"open","site":...}), drawn by the desktop
   page on Chromium and by a page of one action on Native (linux26.js lxPortal), answered through rudolfd into
   /run/rudolf/portal/resp. The files chosen are handed to the input (DOM.setFileInputFiles) only when each is a regular file (a
   folder, for a folder input) in one of the account's own folders as they are on disk, /home/rudolf/{Desktop,Documents,Downloads,
   Music,Pictures,Videos}: written in full (realpath gives the same path back: no "..", no "." and no link anywhere on the way),
   no hidden name on the way (Downloads/.quarantine, .incoming), and readable here. Anything else is refused and said (a
   notification); the input then stays as it was. A tab that goes away, or a page that leaves, withdraws its question.
   (Test only: RUDOLF_PORTAL_DIR and RUDOLF_FC_HOME in place of /run/rudolf/portal and /home/rudolf, RUDOLF_FC_DESK in place of the
   desktop's address.) */
#define FCT 128
#define FCQ 16
static struct { char target[64], session[80], host[200]; int attach_id, want, on; } fc_t[FCT];
static struct { char rid[40], session[80], host[200]; long node; int desc_id, set_id, dir, asked; } fc_q[FCQ];
static unsigned fc_seq; static int fc_set_last;
static const char *fc_env(const char *k, const char *def) { const char *v = getenv(k); return v && *v == '/' && strlen(v) < 200 ? v : def; }
static const char *fc_desk(void) { const char *v = getenv("RUDOLF_FC_DESK"); return v && !strncmp(v, "http://127.0.0.1:", 17) && strlen(v) < 60 ? v : "http://127.0.0.1:8080"; }
/* the desktop's own page (its address, then nothing, "/", "#" or "?") */
static int fc_is_desk(const char *url)
{
	const char *d = fc_desk(); size_t n = strlen(d);
	return !strncmp(url, d, n) && (!url[n] || url[n] == '/' || url[n] == '#' || url[n] == '?');
}
/* JSON: a string with its quotes, escaped */
static void fc_jstr(char **o, size_t *on, size_t *cap, const char *s)
{
	size_t need = *on + strlen(s) * 6 + 3;
	if (need > *cap) { size_t c = need * 2; char *n = realloc(*o, c); if (!n) return; *o = n; *cap = c; }
	char *p = *o + *on; *p++ = '"';
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) {
		if (*c == '"' || *c == '\\') { *p++ = '\\'; *p++ = (char)*c; }
		else if (*c < 0x20 || *c == 0x7f) p += sprintf(p, "\\u%04x", *c);
		else *p++ = (char)*c;
	}
	*p++ = '"'; *p = 0; *on = (size_t)(p - *o);
}
static void fc_cat(char **o, size_t *on, size_t *cap, const char *s)
{
	size_t l = strlen(s); if (*on + l + 1 > *cap) { size_t c = (*on + l + 1) * 2; char *n = realloc(*o, c); if (!n) return; *o = n; *cap = c; }
	memcpy(*o + *on, s, l + 1); *on += l;
}
/* a JSON string starting at p (its opening quote) decoded into out (UTF-8); the character after its closing quote, or NULL */
static const char *fc_unstr(const char *p, char *out, size_t n)
{
	if (*p != '"') return NULL;
	p++; size_t o = 0;
	for (; *p && *p != '"'; p++) {
		unsigned c = (unsigned char)*p;
		if (c == '\\') {
			p++; if (!*p) return NULL;
			switch (*p) { case 'n': c = '\n'; break; case 't': c = '\t'; break; case 'r': c = '\r'; break; case 'b': c = '\b'; break; case 'f': c = '\f'; break;
			case 'u': { c = 0; for (int i = 1; i <= 4; i++) { char h = p[i]; if (!h) return NULL; c = c * 16 + (unsigned)(h >= '0' && h <= '9' ? h - '0' : h >= 'a' && h <= 'f' ? h - 'a' + 10 : h >= 'A' && h <= 'F' ? h - 'A' + 10 : 0); } p += 4;
				if (c >= 0xd800 && c < 0xdc00 && p[1] == '\\' && p[2] == 'u') { unsigned d = 0; for (int i = 3; i <= 6; i++) { char h = p[i]; if (!h) return NULL; d = d * 16 + (unsigned)(h >= '0' && h <= '9' ? h - '0' : h >= 'a' && h <= 'f' ? h - 'a' + 10 : h >= 'A' && h <= 'F' ? h - 'A' + 10 : 0); }
					if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); p += 6; } }
				break; }
			default: c = (unsigned char)*p; }
			if (c == 0) return NULL;   /* (a NUL inside: never a path) */
			if (o + 5 >= n) return NULL;
			if (c < 0x80) out[o++] = (char)c;
			else if (c < 0x800) { out[o++] = (char)(0xc0 | c >> 6); out[o++] = (char)(0x80 | (c & 0x3f)); }
			else if (c < 0x10000) { out[o++] = (char)(0xe0 | c >> 12); out[o++] = (char)(0x80 | ((c >> 6) & 0x3f)); out[o++] = (char)(0x80 | (c & 0x3f)); }
			else { out[o++] = (char)(0xf0 | c >> 18); out[o++] = (char)(0x80 | ((c >> 12) & 0x3f)); out[o++] = (char)(0x80 | ((c >> 6) & 0x3f)); out[o++] = (char)(0x80 | (c & 0x3f)); }
			continue;
		}
		if (o + 1 >= n) return NULL;
		out[o++] = (char)c;
	}
	if (*p != '"') return NULL;
	out[o] = 0; return p + 1;
}
/* scheme://host of an address (the site that asks, as the dialog names it) */
static void fc_host(const char *url, char *out, size_t n)
{
	out[0] = 0; const char *s = strstr(url, "://"); if (!s) return; s += 3;
	size_t i = 0; while (s[i] && s[i] != '/' && s[i] != '?' && s[i] != '#' && s[i] != '\\' && i + 1 < n) { out[i] = s[i]; i++; } out[i] = 0;
	char *at = strrchr(out, '@'); if (at) memmove(out, at + 1, strlen(at + 1) + 1);   /* (never a user name or password from the address) */
}
/* a path handed to a website: one of the account's own folders as on disk (see above) */
static const char *const FC_DIRS[] = { "Desktop", "Documents", "Downloads", "Music", "Pictures", "Videos", NULL };
static int fc_path_ok(const char *p, int dir)
{
	const char *home = fc_env("RUDOLF_FC_HOME", "/home/rudolf"); size_t hl = strlen(home);
	if (strlen(p) >= 4000 || strncmp(p, home, hl) || p[hl] != '/') return 0;
	const char *rest = p + hl + 1; int top = -1;
	for (int i = 0; FC_DIRS[i]; i++) { size_t l = strlen(FC_DIRS[i]); if (!strncmp(rest, FC_DIRS[i], l) && (rest[l] == '/' || (!rest[l] && dir))) { top = i; break; } }
	if (top < 0) return 0;
	for (const char *c = rest; *c; ) { if (*c == '/') return 0; if (*c == '.') return 0;   /* (an empty part, or one starting with a dot: "..", ".", hidden) */
		const char *e = strchr(c, '/'); if (!e) break; c = e + 1; }
	char *rp = realpath(p, NULL); int same = rp && !strcmp(rp, p); free(rp);
	if (!same) return 0;
	struct stat st; if (stat(p, &st) || (dir ? !S_ISDIR(st.st_mode) : !S_ISREG(st.st_mode))) return 0;
	return access(p, R_OK) == 0;
}
/* %XX undone in a file:// address's path; 0 when it is not one */
static int fc_uri_path(const char *u, char *out, size_t n)
{
	if (strncmp(u, "file://", 7)) return 0;
	const char *p = u + 7; if (*p != '/') return 0;
	size_t o = 0;
	for (; *p; p++) {
		if (o + 1 >= n) return 0;
		if (*p == '%') { unsigned v; if (!isxdigit((unsigned char)p[1]) || !isxdigit((unsigned char)p[2]) || sscanf(p + 1, "%2x", &v) != 1 || !v) return 0; out[o++] = (char)v; p += 2; }
		else if (*p == '?' || *p == '#') return 0;
		else out[o++] = *p;
	}
	out[o] = 0; return 1;
}
static void fc_reqpath(char *f, size_t n, const char *sub, const char *rid) { snprintf(f, n, "%s/%s/%s.json", fc_env("RUDOLF_PORTAL_DIR", "/run/rudolf/portal"), sub, rid); }
static int fc_write_req(const char *rid, const char *json)
{
	char f[300], t[310]; fc_reqpath(f, sizeof f, "req", rid); snprintf(t, sizeof t, "%s.tmp", f);
	int fd = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0600); if (fd < 0) return -1;
	size_t l = strlen(json); int ok = write(fd, json, l) == (ssize_t)l; close(fd);
	if (!ok || rename(t, f)) { unlink(t); return -1; }
	return 0;
}
/* said to the person (a notification, through the same folder) */
static void fc_say(const char *title, const char *body)
{
	char *j = NULL; size_t n = 0, cap = 0; fc_cat(&j, &n, &cap, "{\"app\":\"\",\"kind\":\"notify\",\"title\":"); fc_jstr(&j, &n, &cap, title);
	fc_cat(&j, &n, &cap, ",\"body\":"); fc_jstr(&j, &n, &cap, body); fc_cat(&j, &n, &cap, "}");
	char rid[40]; snprintf(rid, sizeof rid, "wn%ld-%u", (long)getpid(), ++fc_seq); if (j && fc_write_req(rid, j)) fprintf(stderr, "rudolf-launch: %s: %s\n", title, body); free(j);
}
static void fc_withdraw(int i)
{
	if (fc_q[i].rid[0]) { char f[300]; fc_reqpath(f, sizeof f, "req", fc_q[i].rid); unlink(f); fc_reqpath(f, sizeof f, "resp", fc_q[i].rid); unlink(f); }
	memset(&fc_q[i], 0, sizeof fc_q[i]);
}
static void fc_cleanup(void) { for (int i = 0; i < FCQ; i++) if (fc_q[i].session[0]) fc_withdraw(i); }
static void fc_session_send(const char *session, const char *method, const char *params, int *id)
{
	size_t l = strlen(params) + strlen(session) + strlen(method) + 80; char *m = malloc(l); if (!m) return;
	*id = next_id; int n = snprintf(m, l, "{\"id\":%d,\"sessionId\":\"%s\",\"method\":\"%s\",\"params\":%s}", next_id++, session, method, params);
	if (debug) fprintf(stderr, "launch >> %.400s\n", m);
	if (n > 0 && (size_t)n < l && write(to_chrome, m, (size_t)n + 1) < 0) {}
	free(m);
}
static void fc_intercept(int k)
{
	int id; char p[40]; snprintf(p, sizeof p, "{\"enabled\":%s}", fc_t[k].want ? "true" : "false");
	fc_session_send(fc_t[k].session, "Page.setInterceptFileChooserDialog", p, &id); fc_t[k].on = fc_t[k].want;
}
/* a target appearing or changing (not taken: the others see it too) */
static void fc_target(const char *msg)
{
	char ty[32], t[64], url[1024]; field(msg, "type", ty, sizeof ty); field(msg, "targetId", t, sizeof t); field(msg, "url", url, sizeof url);
	if (strcmp(ty, "webview") || !t[0]) return;
	int k = -1, fr = -1; for (int i = 0; i < FCT; i++) { if (!strcmp(fc_t[i].target, t)) { k = i; break; } if (fr < 0 && !fc_t[i].target[0]) fr = i; }
	int want = !fc_is_desk(url);
	if (k < 0) {
		if (!want || fr < 0) return;
		k = fr; memset(&fc_t[k], 0, sizeof fc_t[k]); snprintf(fc_t[k].target, sizeof fc_t[k].target, "%s", t);
		char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\",\"flatten\":true}", t); fc_t[k].attach_id = next_id; send_cmd("Target.attachToTarget", p);
	}
	fc_t[k].want = want; fc_host(url, fc_t[k].host, sizeof fc_t[k].host);
	if (fc_t[k].session[0] && fc_t[k].on != want) fc_intercept(k);
}
static void fc_gone_session(const char *sid) { for (int i = 0; i < FCQ; i++) if (fc_q[i].session[0] && !strcmp(fc_q[i].session, sid)) fc_withdraw(i); }
/* the accept attribute's types as the desktop's dialog's patterns, and the folder it opens in ("" when mixed or unknown) */
static void fc_patterns(const char *accept, char **j, size_t *n, size_t *cap, const char **folder)
{
	static const struct { const char *t, *x; } M[] = {
		{"image/*", "png jpg jpeg gif webp bmp svg avif heic heif"}, {"audio/*", "mp3 ogg oga wav flac m4a aac opus"}, {"video/*", "mp4 webm mkv mov m4v ogv avi"},
		{"image/png", "png"}, {"image/jpeg", "jpg jpeg"}, {"image/jpg", "jpg jpeg"}, {"image/gif", "gif"}, {"image/webp", "webp"}, {"image/svg+xml", "svg"}, {"image/bmp", "bmp"},
		{"image/avif", "avif"}, {"image/heic", "heic"}, {"audio/mpeg", "mp3"}, {"audio/ogg", "ogg oga"}, {"audio/wav", "wav"}, {"video/mp4", "mp4"}, {"video/webm", "webm"},
		{"application/pdf", "pdf"}, {"text/plain", "txt"}, {"text/csv", "csv"}, {"application/json", "json"}, {"application/zip", "zip"}, {"text/html", "html htm"},
		{NULL, NULL} };
	char pats[2000] = " "; int all = 0, kinds = 0; char kind = 0;
	char a[1024]; snprintf(a, sizeof a, "%s", accept);
	for (char *tok = strtok(a, ","); tok; tok = strtok(NULL, ",")) {
		while (*tok == ' ' || *tok == '\t') tok++;
		char *e = tok + strlen(tok); while (e > tok && (e[-1] == ' ' || e[-1] == '\t')) *--e = 0;
		for (char *c = tok; *c; c++) *c = (char)tolower((unsigned char)*c);
		if (!*tok) continue;
		const char *x = NULL; char one[24];
		if (*tok == '.') { size_t l = strlen(tok + 1); if (!l || l > 10 || strspn(tok + 1, "abcdefghijklmnopqrstuvwxyz0123456789") != l) { all = 1; continue; } snprintf(one, sizeof one, "%s", tok + 1); x = one; }
		else { for (int i = 0; M[i].t; i++) if (!strcmp(tok, M[i].t)) { x = M[i].x; break; } }
		if (!x) { all = 1; continue; }
		char k = !strncmp(tok, "image/", 6) ? 'i' : !strncmp(tok, "audio/", 6) ? 'a' : !strncmp(tok, "video/", 6) ? 'v' : 0;
		if (*tok == '.') { static const char *const IX[] = { "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif", "heic", "heif", NULL }; for (int z = 0; IX[z]; z++) if (!strcmp(tok + 1, IX[z])) k = 'i'; }
		if (!kinds) kind = k; else if (kind != k) kind = 0; kinds++;
		char xs[200]; snprintf(xs, sizeof xs, "%s", x);
		for (char *w = strtok_r(xs, " ", &e); w; w = strtok_r(NULL, " ", &e)) { char q[30]; snprintf(q, sizeof q, " %s ", w); if (!strstr(pats, q) && strlen(pats) + strlen(w) + 2 < sizeof pats) { strcat(pats, w); strcat(pats, " "); } }
	}
	*folder = !all && kinds ? (kind == 'i' ? "Pictures" : kind == 'a' ? "Music" : kind == 'v' ? "Videos" : "") : "";
	fc_cat(j, n, cap, ",\"patterns\":[");
	if (!all) { int first = 1; char *e; for (char *w = strtok_r(pats, " ", &e); w; w = strtok_r(NULL, " ", &e)) { char q[30]; snprintf(q, sizeof q, "*.%s", w); if (!first) fc_cat(j, n, cap, ","); first = 0; fc_jstr(j, n, cap, q); } }
	fc_cat(j, n, cap, "]");
}
/* the input described: the question written for the desktop */
static void fc_ask(int i, const char *msg)
{
	char accept[1024] = ""; int multiple = 0, dir = 0;
	const char *a = strstr(msg, "\"attributes\":[");
	if (a) {
		const char *p = a + 14; char nm[64], v[1024];
		while (*p == '"') {
			const char *q = fc_unstr(p, nm, sizeof nm); if (!q || *q != ',') break;
			const char *r = fc_unstr(q + 1, v, sizeof v); if (!r) break;
			for (char *c = nm; *c; c++) *c = (char)tolower((unsigned char)*c);
			if (!strcmp(nm, "accept")) snprintf(accept, sizeof accept, "%s", v);
			else if (!strcmp(nm, "multiple")) multiple = 1;
			else if (!strcmp(nm, "webkitdirectory")) dir = 1;
			p = r; if (*p == ',') p++;
		}
	}
	fc_q[i].dir = dir;
	/* (a folder input, webkitdirectory: Chromium takes a folder handed to it here but never lists its files inside a tab, a
	   Controlled Frame, so the site would get nothing; said instead, measured with orafile163_t.js) */
	if (dir) { fc_withdraw(i); fc_say("Folders can't be uploaded here", "This site asks for a whole folder, which Oracle cannot hand to a website yet. If the site also lets you choose files, choose those instead."); return; }
	char *j = NULL; size_t n = 0, cap = 0; const char *folder = "";
	fc_cat(&j, &n, &cap, "{\"app\":\"\",\"from\":\"oracle\",\"site\":"); fc_jstr(&j, &n, &cap, fc_q[i].host[0] ? fc_q[i].host : "a website");
	fc_cat(&j, &n, &cap, ",\"kind\":\"open\",\"title\":"); fc_jstr(&j, &n, &cap, dir ? "Choose a folder to upload" : multiple ? "Choose files to upload" : "Choose a file to upload");
	fc_cat(&j, &n, &cap, multiple && !dir ? ",\"multiple\":true" : ",\"multiple\":false"); fc_cat(&j, &n, &cap, dir ? ",\"directory\":true" : ",\"directory\":false");
	fc_cat(&j, &n, &cap, ",\"name\":\"\",\"file\":\"\",\"accept\":\"\"");
	if (!dir) fc_patterns(accept, &j, &n, &cap, &folder); else fc_cat(&j, &n, &cap, ",\"patterns\":[]");
	char fo[300] = ""; if (*folder) snprintf(fo, sizeof fo, "%s/%s", fc_env("RUDOLF_FC_HOME", "/home/rudolf"), folder);
	fc_cat(&j, &n, &cap, ",\"folder\":"); fc_jstr(&j, &n, &cap, fo); fc_cat(&j, &n, &cap, "}");
	snprintf(fc_q[i].rid, sizeof fc_q[i].rid, "w%ld-%u", (long)getpid(), ++fc_seq);
	if (!j || fc_write_req(fc_q[i].rid, j)) { fprintf(stderr, "rudolf-launch: a website's file chooser: the desktop could not be asked (%s)\n", strerror(errno)); fc_q[i].rid[0] = 0; fc_withdraw(i); }
	else fc_q[i].asked = 1;
	free(j);
}
/* the desktop answered: the files checked and handed to the input */
static void fc_answer(int i, const char *t)
{
	const char *r = strstr(t, "\"response\":"); int code = r ? atoi(r + 11) : 2;
	char *files = NULL; size_t n = 0, cap = 0; int good = 0, bad = 0;
	fc_cat(&files, &n, &cap, "{\"files\":[");
	const char *a = code == 0 ? strstr(t, "\"uris\":[") : NULL;
	for (const char *p = a ? a + 8 : NULL; p && *p == '"'; ) {
		static char u[8192], path[4096]; const char *q = fc_unstr(p, u, sizeof u); if (!q) { bad++; break; }
		if (fc_uri_path(u, path, sizeof path) && fc_path_ok(path, fc_q[i].dir)) { if (good) fc_cat(&files, &n, &cap, ","); fc_jstr(&files, &n, &cap, path); good++; }
		else { bad++; fprintf(stderr, "rudolf-launch: a website's file chooser: refused a file outside the account's folders\n"); }
		p = q; if (*p == ',') p++;
	}
	char tail[64]; snprintf(tail, sizeof tail, "],\"backendNodeId\":%ld}", fc_q[i].node); fc_cat(&files, &n, &cap, tail);
	if (good && !bad && files) { fc_session_send(fc_q[i].session, "DOM.setFileInputFiles", files, &fc_q[i].set_id); fc_set_last = fc_q[i].set_id; }
	if (bad) fc_say("Not uploaded", "Websites are given files from your own folders only (Desktop, Documents, Downloads, Music, Pictures and Videos): nothing was given to the site.");
	free(files);
	memset(&fc_q[i], 0, sizeof fc_q[i]);   /* (answered: its files gone already, by rudolfd and the read above) */
}
/* every pass: the answers that have come */
static void fc_tick(void)
{
	for (int i = 0; i < FCQ; i++) {
		if (!fc_q[i].asked || !fc_q[i].rid[0]) continue;
		char f[300]; fc_reqpath(f, sizeof f, "resp", fc_q[i].rid);
		int fd = open(f, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
		if (fd < 0) { char q[300]; fc_reqpath(q, sizeof q, "req", fc_q[i].rid); if (access(q, F_OK) && access(f, F_OK)) { fc_q[i].rid[0] = 0; memset(&fc_q[i], 0, sizeof fc_q[i]); } continue; }   /* (its question taken away unanswered) */
		static char t[70000]; ssize_t l = read(fd, t, sizeof t - 1); close(fd); unlink(f);
		if (l < 0) l = 0;
		t[l] = 0; fc_answer(i, t);
	}
}
static int fc_busy(void) { for (int i = 0; i < FCQ; i++) if (fc_q[i].asked) return 1; return 0; }
/* a reply or an event of the tabs attached here: 1 when it was this part's */
static int fc_handle(const char *msg)
{
	if (strstr(msg, "\"method\":\"Target.targetCreated\"") || strstr(msg, "\"method\":\"Target.targetInfoChanged\"")) { fc_target(msg); return 0; }
	if (strstr(msg, "\"method\":\"Target.targetDestroyed\"")) { char t[64]; field(msg, "targetId", t, sizeof t);
		for (int k = 0; k < FCT; k++) if (fc_t[k].target[0] && !strcmp(fc_t[k].target, t)) { if (fc_t[k].session[0]) fc_gone_session(fc_t[k].session); memset(&fc_t[k], 0, sizeof fc_t[k]); }
		return 0; }
	if (strstr(msg, "\"method\":\"Target.detachedFromTarget\"")) { char s[80]; field(msg, "sessionId", s, sizeof s);
		for (int k = 0; k < FCT; k++) if (fc_t[k].session[0] && !strcmp(fc_t[k].session, s)) { fc_gone_session(s); fc_t[k].session[0] = 0; fc_t[k].on = 0; }
		return 0; }
	long id = strstr(msg, "\"method\"") ? 0 : num_field(msg, "id");
	if (id > 0) {
		for (int k = 0; k < FCT; k++) if (fc_t[k].attach_id == id) {
			fc_t[k].attach_id = 0; field(msg, "sessionId", fc_t[k].session, sizeof fc_t[k].session);
			if (fc_t[k].session[0]) { int q; fc_session_send(fc_t[k].session, "Page.enable", "{}", &q); fc_t[k].on = !fc_t[k].want; fc_intercept(k); }
			return 1; }
		if (id == fc_set_last) { fc_set_last = 0; if (strstr(msg, "\"error\"")) fprintf(stderr, "rudolf-launch: a website's file chooser: the files could not be given to the page: %.300s\n", msg); return 1; }
		for (int i = 0; i < FCQ; i++) {
			if (fc_q[i].desc_id == id) { fc_q[i].desc_id = 0; if (strstr(msg, "\"error\"")) fc_withdraw(i); else fc_ask(i, msg); return 1; }
		}
		return 0;
	}
	char sid[80]; field(msg, "sessionId", sid, sizeof sid); if (!sid[0]) return 0;
	int k = -1; for (int i = 0; i < FCT; i++) if (fc_t[i].session[0] && !strcmp(fc_t[i].session, sid)) { k = i; break; }
	if (k < 0) return 0;
	if (strstr(msg, "\"method\":\"Page.fileChooserOpened\"")) {
		long node = num_field(msg, "backendNodeId");
		if (!fc_t[k].on || node <= 0) return 1;
		for (int i = 0; i < FCQ; i++) if (fc_q[i].session[0] && !strcmp(fc_q[i].session, sid)) return 1;   /* (one question at a time from a tab) */
		int i = -1; for (int x = 0; x < FCQ; x++) if (!fc_q[x].session[0]) { i = x; break; }
		if (i < 0) return 1;
		memset(&fc_q[i], 0, sizeof fc_q[i]); snprintf(fc_q[i].session, sizeof fc_q[i].session, "%s", sid); snprintf(fc_q[i].host, sizeof fc_q[i].host, "%s", fc_t[k].host); fc_q[i].node = node;
		char p[64]; snprintf(p, sizeof p, "{\"backendNodeId\":%ld}", node); fc_session_send(sid, "DOM.describeNode", p, &fc_q[i].desc_id);
		return 1;
	}
	/* (the page left: its question goes) */
	if (strstr(msg, "\"method\":\"Page.frameNavigated\"") && !strstr(msg, "\"parentId\"")) fc_gone_session(sid);
	return 1;
}
/* ---- (1.6.4, docs/plan-1.6.4.md Part 6, item 2) Inspect: Chromium's developer tools for ONE of Oracle's tabs, in a window of
   their own, opened over this private pipe (Target.openDevTools: DevTools' bundled front end, no debugging port anywhere).
   Only the shell asks, never a page: each shell window (isolated-app://SHELL-ID/, an "app" or "page" target) is attached and
   given the binding rudolfInspect, which only the shell's own page has (not the desktop's page and not a website: each is a
   target of its own). The shell, asked by the desktop page (Settings › Developer › "Developer tools for websites" on; never
   Guest's tabs, a Tor window's or the encrypted setting's: iso/shell/shell.js's op "inspect"), puts a new random word into the
   tab's isolated world (the shell's own world in that page: the page's scripts cannot see or set it) and calls rudolfInspect with
   it. Here the window's own tabs (webview targets whose parent is that window; never the desktop's page, 127.0.0.1:8080) are
   attached for a moment, and the one whose world named after the shell (isolated-app://SHELL-ID) holds that word gets the
   developer tools; every other is let go untouched. One request at a time, 5 seconds at most; a word is used once.
   Never in a Tor window's Chromium (its proxy is Tor's: refused here as well as by the shell). */
#define INW 64
#define INC 24
static struct { char target[64], session[80]; int attach_id; } in_w[INW];
static struct { char target[64], session[80]; int attach_id, eval_id; } in_c[INC];
static char in_nonce[40], in_win[64], in_used[8][40]; static int in_list_id, in_nc, in_open_id, in_tor, in_nused; static long long in_at;
/* (1.6.4, docs/plan-1.6.4.md Part 21, item 12) the decoders Chromium's GPU information lists (chrome://gpu's "Video
   Acceleration Information"), asked once at start (SystemInfo.getInfo): whether any is AV1. Kept for this run; given to each
   shell window by its rudolfGpu binding, asked for by the shell's fp.js script (iso/shell/shell.js). */
static int gpu_id, gpu_known, gpu_av1;
static int gpu_json_has_av1(const char *msg)
{
	const char *p = strstr(msg, "\"videoDecoding\""); if (!p) return 0;
	p = strchr(p, '['); if (!p) return 0;
	const char *e = strchr(p, ']'); if (!e) return 0;
	for (const char *q = p; q < e; q++) if (e - q >= 9 && !strncmp(q, "\"profile\"", 9)) {
		const char *v = q + 9; while (v < e && (*v == ' ' || *v == '\t' || *v == '\n' || *v == '\r')) v++;
		if (v >= e || *v != ':') continue;
		v++;
		while (v < e && (*v == ' ' || *v == '\t' || *v == '\n' || *v == '\r')) v++;
		if (v >= e || *v != '"') continue;
		v++;
		if (e - v >= 3 && (v[0] == 'a' || v[0] == 'A') && (v[1] == 'v' || v[1] == 'V') && v[2] == '1') return 1;
	}
	return 0;
}
static void gpu_push(const char *sid)
{
	if (!sid || !sid[0] || !gpu_known) return;
	char e[96], p[256]; snprintf(e, sizeof e, "window.__rudolfGpu&&window.__rudolfGpu(%d);0", gpu_av1 ? 1 : 0);
	snprintf(p, sizeof p, "{\"expression\":\"%.90s\"}", e);
	int q; send_session(sid, "Runtime.evaluate", p, &q);
}
static int in_is_shell(const char *url) { size_t n = strlen(shell_url); return n && !strncmp(url, shell_url, n); }
static void in_done(const char *why)
{
	for (int i = 0; i < in_nc; i++) if (in_c[i].session[0]) {
		int q; send_session(in_c[i].session, "Runtime.disable", NULL, &q);
		char p[128]; snprintf(p, sizeof p, "{\"sessionId\":\"%.79s\"}", in_c[i].session); send_cmd("Target.detachFromTarget", p); }
	if (why) fprintf(stderr, "rudolf-launch: Inspect: %s\n", why);
	memset(in_c, 0, sizeof in_c); in_nc = 0; in_nonce[0] = 0; in_win[0] = 0; in_list_id = 0; in_at = 0;
}
static void in_tick(long long now) { if (in_nonce[0] && now - in_at > 5000) in_done("no tab of that window holds the word (timed out)"); }
static int in_handle(const char *msg)
{
	char t[64], ty[32], url[512];
	int ev = strstr(msg, "\"method\"") != NULL; long id = ev ? 0 : num_field(msg, "id");
	if (id > 0 && id == gpu_id) { gpu_id = 0;
		if (strstr(msg, "\"error\":{")) { if (debug) fprintf(stderr, "launch: GPU information: %.200s\n", msg); return 1; }
		gpu_known = 1; gpu_av1 = gpu_json_has_av1(msg);
		if (debug) fprintf(stderr, "launch: GPU AV1 decoder: %s\n", gpu_av1 ? "yes" : "no");
		for (int i = 0; i < INW; i++) if (in_w[i].session[0]) gpu_push(in_w[i].session);
		return 1; }
	if (ev && (strstr(msg, "\"method\":\"Target.targetCreated\"") || strstr(msg, "\"method\":\"Target.targetInfoChanged\""))) {
		field(msg, "type", ty, sizeof ty); field(msg, "url", url, sizeof url); field(msg, "targetId", t, sizeof t);
		if (t[0] && (!strcmp(ty, "app") || !strcmp(ty, "page")) && in_is_shell(url)) {
			int k = -1, f = -1; for (int i = 0; i < INW; i++) { if (!strcmp(in_w[i].target, t)) k = i; if (f < 0 && !in_w[i].target[0]) f = i; }
			if (k < 0 && f >= 0) { snprintf(in_w[f].target, sizeof in_w[f].target, "%s", t); in_w[f].session[0] = 0;
				char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\",\"flatten\":true}", t); in_w[f].attach_id = next_id; send_cmd("Target.attachToTarget", p); }
			/* (given again as the window's page changes: a binding given before the shell's own page had committed was not there) */
			else if (k >= 0 && in_w[k].session[0]) { int q; send_session(in_w[k].session, "Runtime.addBinding", "{\"name\":\"rudolfInspect\"}", &q); send_session(in_w[k].session, "Runtime.addBinding", "{\"name\":\"rudolfGpu\"}", &q); } }
		return 0;   /* (the others see it too) */
	}
	if (ev && strstr(msg, "\"method\":\"Target.targetDestroyed\"")) { field(msg, "targetId", t, sizeof t);
		for (int i = 0; i < INW; i++) if (t[0] && !strcmp(in_w[i].target, t)) memset(&in_w[i], 0, sizeof in_w[i]);
		return 0; }
	if (id > 0) {
		for (int i = 0; i < INW; i++) if (in_w[i].attach_id == id) { in_w[i].attach_id = 0; field(msg, "sessionId", in_w[i].session, sizeof in_w[i].session);
			if (in_w[i].session[0]) { int q; send_session(in_w[i].session, "Runtime.addBinding", "{\"name\":\"rudolfInspect\"}", &q); send_session(in_w[i].session, "Runtime.addBinding", "{\"name\":\"rudolfGpu\"}", &q); gpu_push(in_w[i].session); }
			if (debug) fprintf(stderr, "launch: Inspect: shell window %s attached (%s)\n", in_w[i].target, in_w[i].session);
			return 1; }
		if (id == in_list_id) { in_list_id = 0;
			for (const char *q = strstr(msg, "{\"targetId\""); q && in_nc < INC; q = strstr(q + 1, "{\"targetId\"")) {
				const char *e = strchr(q, '}'); if (!e) break;
				char one[1400], par[64]; size_t n = (size_t)(e - q + 1) < sizeof one - 1 ? (size_t)(e - q + 1) : sizeof one - 1; memcpy(one, q, n); one[n] = 0;
				field(one, "type", ty, sizeof ty); field(one, "url", url, sizeof url); field(one, "targetId", t, sizeof t); field(one, "parentId", par, sizeof par);
				if (strcmp(ty, "webview") || !t[0] || strcmp(par, in_win) || fc_is_desk(url) || in_is_shell(url)) continue;
				snprintf(in_c[in_nc].target, sizeof in_c[0].target, "%s", t);
				char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\",\"flatten\":true}", t); in_c[in_nc].attach_id = next_id; send_cmd("Target.attachToTarget", p); in_nc++;
			}
			if (!in_nc) in_done("that window has no tabs");
			return 1; }
		if (id == in_open_id) { in_open_id = 0; if (strstr(msg, "\"error\"")) fprintf(stderr, "rudolf-launch: Inspect: Chromium did not open its tools: %.200s\n", msg); return 1; }
		for (int i = 0; i < in_nc; i++) {
			if (in_c[i].attach_id == id) { in_c[i].attach_id = 0; field(msg, "sessionId", in_c[i].session, sizeof in_c[i].session);
				if (in_c[i].session[0]) { int q; send_session(in_c[i].session, "Runtime.enable", NULL, &q); } return 1; }
			if (in_c[i].eval_id == id) { in_c[i].eval_id = 0; char v[48];
				field(msg, "value", v, sizeof v);
				if (in_nonce[0] && v[0] && !strcmp(v, in_nonce)) {
					char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", in_c[i].target); in_open_id = next_id; send_cmd("Target.openDevTools", p);
					in_done(NULL); }
				return 1; }
		}
		return 0;
	}
	if (ev && strstr(msg, "\"method\":\"Runtime.bindingCalled\"") && strstr(msg, "\"name\":\"rudolfGpu\"")) {
		char sid[80]; field(msg, "sessionId", sid, sizeof sid);
		for (int i = 0; i < INW; i++) if (sid[0] && in_w[i].session[0] && !strcmp(in_w[i].session, sid)) { gpu_push(sid); break; }
		return 1;
	}
	if (ev && strstr(msg, "\"method\":\"Runtime.bindingCalled\"") && strstr(msg, "\"name\":\"rudolfInspect\"")) {
		char sid[80], w[48]; field(msg, "sessionId", sid, sizeof sid); field(msg, "payload", w, sizeof w);
		int k = -1; for (int i = 0; i < INW; i++) if (sid[0] && in_w[i].session[0] && !strcmp(in_w[i].session, sid)) k = i;
		if (k < 0) return 1;   /* (not a shell window's: nothing) */
		if (strlen(w) != 32 || strspn(w, "0123456789abcdef") != 32) { fprintf(stderr, "rudolf-launch: Inspect: refused (not a word of the shell's)\n"); return 1; }
		if (in_tor) { fprintf(stderr, "rudolf-launch: Inspect: refused (a Tor window's Chromium)\n"); return 1; }
		for (int i = 0; i < 8; i++) if (!strcmp(in_used[i], w)) { fprintf(stderr, "rudolf-launch: Inspect: refused (that word was used)\n"); return 1; }
		if (in_nonce[0]) { fprintf(stderr, "rudolf-launch: Inspect: one at a time\n"); return 1; }
		snprintf(in_used[in_nused++ % 8], sizeof in_used[0], "%s", w);
		snprintf(in_nonce, sizeof in_nonce, "%s", w); snprintf(in_win, sizeof in_win, "%s", in_w[k].target); in_at = now_ms();
		in_list_id = next_id; send_cmd("Target.getTargets", NULL);
		return 1;
	}
	/* a tab's worlds, while it is looked at: the shell's (named after its origin, isolated) is asked for the word */
	if (ev && in_nc && strstr(msg, "\"sessionId\"")) {
		char sid[80]; field(msg, "sessionId", sid, sizeof sid); int k = -1;
		for (int i = 0; i < in_nc; i++) if (in_c[i].session[0] && !strcmp(in_c[i].session, sid)) k = i;
		if (k < 0) return 0;
		if (strstr(msg, "\"method\":\"Runtime.executionContextCreated\"")) {
			char nm[200], aty[24], org[160]; field(msg, "name", nm, sizeof nm); field(msg, "type", aty, sizeof aty);
			snprintf(org, sizeof org, "%s", shell_url); { size_t n = strlen(org); if (n && org[n - 1] == '/') org[n - 1] = 0; }
			long cid = num_field(msg, "id");
			if (cid > 0 && !strcmp(aty, "isolated") && !strcmp(nm, org) && !in_c[k].eval_id) {
				char p[200]; snprintf(p, sizeof p, "{\"expression\":\"typeof window.__rudolfInspect=='string'?window.__rudolfInspect:''\",\"contextId\":%ld,\"returnByValue\":true}", cid);
				send_session(in_c[k].session, "Runtime.evaluate", p, &in_c[k].eval_id); }
		}
		return 1;   /* (the tab's other events while it is looked at: nobody else's) */
	}
	return 0;
}
static void handle(const char *msg)
{
	char v[256], t[64];
	if (debug) fprintf(stderr, "launch << %.300s\n", msg);
	if (tp_handle(msg)) return;   /* (1.6.3: the trace of the shell's frames) */
	if (tm_handle(msg, strstr(msg, "\"method\"") ? 0 : num_field(msg, "id"))) return;
	if (strstr(msg, "\"sessionId\"")) return;   /* events from the pages attached for the memory probe */
	/* Chromium refused (not ready yet): try again in a second, for up to a minute */
	if (open_id && num_field(msg, "id") == open_id && strstr(msg, "\"error\"")) {
		if (tries < 60) retry_at = now_ms() + 1000; else fprintf(stderr, "rudolf-launch: the shell could not be opened\n");
		return;
	}
	/* the shell's window: make it fullscreen and close the starting tab */
	if (strstr(msg, "\"targetId\"") && strstr(msg, "\"result\"") && !strstr(msg, "\"targetInfo\"") && !strstr(msg, "\"targetInfos\"")) {
		field(msg, "targetId", t, sizeof t);
		if (t[0] && !shell_target[0]) {
			snprintf(shell_target, sizeof shell_target, "%s", t);
			char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\"}", shell_target);
			send_cmd("Browser.getWindowForTarget", p);
		}
		return;
	}
	/* the list of targets (asked for once the shell exists): close the ordinary tabs */
	if (strstr(msg, "\"targetInfos\"")) {
		for (const char *q = strstr(msg, "{\"targetId\""); q; q = strstr(q + 1, "{\"targetId\"")) {
			const char *e = strchr(q, '}'); if (!e) break;
			char one[1024]; size_t n = (size_t)(e - q + 1) < sizeof one - 1 ? (size_t)(e - q + 1) : sizeof one - 1;
			memcpy(one, q, n); one[n] = 0;
			char ty[32], url[512]; field(one, "type", ty, sizeof ty); field(one, "url", url, sizeof url); field(one, "targetId", t, sizeof t);
			if (!strcmp(ty, "page") && strncmp(url, "isolated-app://", 15) && strncmp(url, "devtools://", 11) && t[0]) {
				char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\"}", t); send_cmd("Target.closeTarget", p);
			}
		}
		return;
	}
	long wid = num_field(msg, "windowId");
	if (wid > 0 && strstr(msg, "\"result\"") && strstr(msg, "\"bounds\"")) {
		char p[160]; snprintf(p, sizeof p, "{\"windowId\":%ld,\"bounds\":{\"windowState\":\"fullscreen\"}}", wid);
		send_cmd("Browser.setWindowBounds", p);
		send_cmd("Target.getTargets", NULL);
		return;
	}
	/* targets appearing: close any ordinary tab (the starting about:blank, a new-tab page) */
	if (strstr(msg, "\"method\":\"Target.targetCreated\"") || strstr(msg, "\"method\":\"Target.targetInfoChanged\"")) {
		field(msg, "type", v, sizeof v);
		char url[512]; field(msg, "url", url, sizeof url);
		field(msg, "targetId", t, sizeof t);
		if (!ready && !strcmp(v, "page") && strstr(msg, "Target.targetInfoChanged")) { ready = 1; open_shell(); return; }
		if (!strcmp(v, "page") && t[0] && strncmp(url, "isolated-app://", 15) && strncmp(url, "devtools://", 11) && shell_target[0]) {
			char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\"}", t);
			send_cmd("Target.closeTarget", p);
		}
		return;
	}
	/* the shell's window was closed: open it again */
	if (strstr(msg, "\"method\":\"Target.targetDestroyed\"")) {
		field(msg, "targetId", t, sizeof t);
		if (shell_target[0] && !strcmp(t, shell_target)) { fprintf(stderr, "rudolf-launch: the shell was closed, opening it again\n"); open_shell(); }
	}
}

/* ---- Oracle's windows (--oracle) */
static int oracle, o_had, o_n; static char o_id[64];
static struct { char target[64]; } o_win[64];
static struct { char params[1400]; int id, tries; long long at; } o_q[32]; static int o_nq; static long long o_close_at;   /* (1.6.0 Part 21: when Chromium closes after "logout") */
/* the desktop pages attached for their messages (12.3c step 5) */
static struct { char target[64], parent[64], session[80]; int attach_id; char title[600]; } o_pg[64]; static int o_npg;
/* (1.6.0) the titles waiting for their window's place */
static struct { int id; char title[600]; } o_tq[16];
/* (1.6.1 Part 25) a page's progress (a number 0-100, busy, or "-": done), with its window's place, for its minimized taskbar button */
static struct { int id; char v[8]; } o_pq[16];
/* a JSON string's literal at key, quotes and escapes as they are ("" when none) */
static int raw_str(const char *msg, const char *key, char *out, size_t n)
{
	char k[64]; snprintf(k, sizeof k, "\"%s\":\"", key); const char *p = strstr(msg, k); if (!p) return -1; p += strlen(k) - 1;
	size_t o = 0; out[o++] = *p++;
	for (; *p && o + 3 < n; p++) { if (*p == '\\' && p[1]) { out[o++] = *p++; out[o++] = *p; continue; } out[o++] = *p; if (*p == '"') break; }
	if (out[o - 1] != '"' || o < 2) { out[0] = 0; return -1; }
	out[o] = 0; return 0;
}
static void o_title(int k)
{
	if (!o_pg[k].parent[0]) return;
	for (int i = 0; i < 16; i++) if (!o_tq[i].id) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", o_pg[k].parent);
		o_tq[i].id = next_id; snprintf(o_tq[i].title, sizeof o_tq[i].title, "%s", o_pg[k].title); send_cmd("Browser.getWindowForTarget", p); return; }
}
static void o_prog(int k, const char *v)
{
	if (!o_pg[k].parent[0]) return;
	for (int i = 0; i < 16; i++) if (!o_pq[i].id) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", o_pg[k].parent);
		o_pq[i].id = next_id; snprintf(o_pq[i].v, sizeof o_pq[i].v, "%s", v); send_cmd("Browser.getWindowForTarget", p); return; }
}
/* (12.3c) downloads in progress: Chromium is not closed under them when Oracle's last window closes (on Standard Chromium never
   closes): that window goes from the screen, and its page closes once they have finished and it has filed them */
static struct { char guid[64]; } o_dl[32]; static int o_ndl, o_hide_id; static char o_defer[80];
/* (a window's frame ✕ on the native desktop: its page asked to close, found by the window's place: "close X Y W H") */
static struct { int x, y, w, h, act; } o_cl;   /* (act: 0 close; 1.6.3 Part 29, item 5: 1 hold, 2 wake) */ static struct { char target[64]; int id; } o_clq[64]; static int o_ncl;
static void o_send(int i) { o_q[i].id = next_id; o_q[i].tries++; send_cmd("Target.createTarget", o_q[i].params); }
static void o_line(char *l)
{
	/* (a toast's click: the notification's own action in the page that sent it) */
	char sid[80], nid[48];
	if (sscanf(l, "act %79s %47s", sid, nid) == 2) {
		if (strspn(sid, "0123456789ABCDEFabcdef") != strlen(sid) || strspn(nid, "0123456789.") != strlen(nid)) return;
		char p[200]; snprintf(p, sizeof p, "{\"expression\":\"window.__oaToastAct&&__oaToastAct('%s')\",\"userGesture\":true}", nid);
		int k; send_session(sid, "Runtime.evaluate", p, &k); return;
	}
	/* (the files an app's window saved, in rudolfd's mirror: every desktop page here takes them, 12.3c) */
	char mid[64];
	if (sscanf(l, "mirror %63s", mid) == 1) {
		if (strspn(mid, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") != strlen(mid)) return;
		char p[200]; snprintf(p, sizeof p, "{\"expression\":\"window.__oaMirrorIn&&__oaMirrorIn('%s')\"}", mid);
		for (int i = 0; i < o_npg; i++) if (o_pg[i].session[0]) { int k; send_session(o_pg[i].session, "Runtime.evaluate", p, &k); }
		return;
	}
	/* (1.6.0 Part 21) "webclear": an account deleted on the native desktop: every desktop page clears the websites listed in rudolfd's
	   copy (__oaWebClearIn, tabs26.js); "logout": the account signed out: each page saves its tabs and clears Guest's websites
	   (__oaLogout), then Chromium closes, as every window does when signing out on Standard */
	if (!strcmp(l, "webclear") || !strcmp(l, "logout")) {
		const char *p = !strcmp(l, "logout") ? "{\"expression\":\"window.__oaLogout&&__oaLogout()\"}" : "{\"expression\":\"window.__oaWebClearIn&&__oaWebClearIn()\"}";
		for (int i = 0; i < o_npg; i++) if (o_pg[i].session[0]) { int k; send_session(o_pg[i].session, "Runtime.evaluate", p, &k); }
		if (!strcmp(l, "logout")) o_close_at = now_ms() + 2500;
		return;
	}
	/* (1.6.5: the desktop, the taskbar, a frame or another program's window was pressed while Oracle was in front: a menu in its page closes,
	   as on Standard, where one page is all of the screen; tabs26.js __oaPressed) */
	if (!strcmp(l, "press")) {
		for (int i = 0; i < o_npg; i++) if (o_pg[i].session[0]) { int k; send_session(o_pg[i].session, "Runtime.evaluate", "{\"expression\":\"window.__oaPressed&&__oaPressed()\"}", &k); }
		return;
	}
	/* (1.6.0, the owner's report 3: an app window saved its settings; every desktop page here takes them from rudolfd's copy) */
	if (sscanf(l, "set %63s", mid) == 1) {
		if (strspn(mid, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") != strlen(mid)) return;
		char p[200]; snprintf(p, sizeof p, "{\"expression\":\"window.__oaSetIn&&__oaSetIn('%s')\"}", mid);
		for (int i = 0; i < o_npg; i++) if (o_pg[i].session[0]) { int k; send_session(o_pg[i].session, "Runtime.evaluate", p, &k); }
		return;
	}
	int cx, cy, cw, ch, act = -1;
	/* (1.6.3, docs/plan-1.6.3.md Part 29, item 5: "hold X Y W H" / "wake X Y W H": the window at that place is in a workspace being
	   suspended or restored; its page's tabs sleep (__oaWsHold(1)), or its shown tab wakes (__oaWsHold(0)), found as "close" finds it) */
	if (sscanf(l, "close %d %d %d %d", &cx, &cy, &cw, &ch) == 4) act = 0;
	else if (sscanf(l, "hold %d %d %d %d", &cx, &cy, &cw, &ch) == 4) act = 1;
	else if (sscanf(l, "wake %d %d %d %d", &cx, &cy, &cw, &ch) == 4) act = 2;
	if (act >= 0) {
		o_cl.x = cx; o_cl.y = cy; o_cl.w = cw; o_cl.h = ch; o_cl.act = act; o_ncl = 0;
		for (int i = 0; i < o_n && o_ncl < 64; i++) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", o_win[i].target);
			memcpy(o_clq[o_ncl].target, o_win[i].target, sizeof o_clq[0].target); o_clq[o_ncl++].id = next_id; send_cmd("Browser.getWindowForTarget", p); }
		return;
	}
	unsigned w, h; int x, y; char hash[1100] = "";
	if (sscanf(l, "open %u %u %d %d %1099s", &w, &h, &x, &y, hash) < 4) return;
	/* (the hash as rudolf-native escapes it: letters, digits and the URL's own punctuation only) */
	for (const char *c = hash; *c; c++) if (!strchr("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%&=._-~+", *c)) return;
	if (o_nq >= 32) return;
	char g[160] = ""; if (w >= 200 && h >= 150 && w < 20000 && h < 20000) snprintf(g, sizeof g, ",\"left\":%d,\"top\":%d,\"width\":%u,\"height\":%u", x, y, w, h);
	o_defer[0] = 0;   /* (a new window: the one going may close as any) */
	snprintf(o_q[o_nq].params, sizeof o_q[0].params, "{\"url\":\"isolated-app://%s/%s%s\",\"newWindow\":true%s}", o_id, hash[0] ? "#" : "", hash, g);
	o_q[o_nq].tries = 0; o_q[o_nq].at = 0; o_q[o_nq].id = 0;
	if (ready) o_send(o_nq);
	o_nq++;
}
/* (12.3c step 5) the desktop page's own full screen (shell26.js's stand-in fills the page, which is the window): its window, the
   shell's (the page's parent target), in Chromium's full screen, so the window manager gives it the screen as on Standard */
static struct { int id, on; } o_fs[8];
static void o_fullscreen(const char *sid, int on)
{
	for (int i = 0; i < o_npg; i++) if (!strcmp(o_pg[i].session, sid) && o_pg[i].parent[0]) {
		for (int k = 0; k < 8; k++) if (!o_fs[k].id) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\"}", o_pg[i].parent); o_fs[k].id = next_id; o_fs[k].on = on; send_cmd("Browser.getWindowForTarget", p); return; }
		return;
	}
}
/* a JSON string's value at key (its escapes undone): the binding's payload */
static int json_str(const char *msg, const char *key, char *out, size_t n)
{
	char k[64]; snprintf(k, sizeof k, "\"%s\":\"", key); const char *p = strstr(msg, k); if (!p) return -1; p += strlen(k);
	size_t o = 0;
	for (; *p && *p != '"' && o + 4 < n; p++) {
		if (*p != '\\') { out[o++] = *p; continue; }
		p++; if (!*p) break;
		switch (*p) { case 'n': out[o++] = ' '; break; case 't': out[o++] = ' '; break; case 'r': break; case 'b': case 'f': break;
		case 'u': { unsigned c = 0; for (int i = 1; i <= 4; i++) { char h = p[i]; c = c * 16 + (h >= '0' && h <= '9' ? h - '0' : h >= 'a' && h <= 'f' ? h - 'a' + 10 : h >= 'A' && h <= 'F' ? h - 'A' + 10 : 0); if (!h) return -1; } p += 4;
			/* (kept as the escape it was: the payload is JSON itself, read again by rudolf-native) */
			o += snprintf(out + o, n - o, "\\u%04x", c); break; }
		default: out[o++] = *p; }
	}
	out[o] = 0; return 0;
}
static int o_win_slot(const char *t, int add)
{
	for (int i = 0; i < o_n; i++) if (!strcmp(o_win[i].target, t)) return i;
	if (!add || o_n >= 64) return -1;
	snprintf(o_win[o_n].target, sizeof o_win[0].target, "%s", t); return o_n++;
}
static int o_handle(const char *msg)
{
	char t[64], ty[32], url[512];
	if (debug) fprintf(stderr, "launch << %.300s\n", msg);
	long id = strstr(msg, "\"method\"") ? 0 : num_field(msg, "id");
	/* (12.3c step 5) a desktop page attached: its binding; what it calls goes to standard output */
	for (int i = 0; id > 0 && i < o_npg; i++) if (o_pg[i].attach_id == id) {
		char sid[80]; field(msg, "sessionId", sid, sizeof sid); o_pg[i].attach_id = 0; snprintf(o_pg[i].session, sizeof o_pg[i].session, "%s", sid);
		if (sid[0]) { int k; send_session(sid, "Runtime.addBinding", "{\"name\":\"rudolfNativeOracle\"}", &k);
			/* (1.6.0: its title, said before the binding was there) */
			send_session(sid, "Runtime.evaluate", "{\"expression\":\"window.__oaTitleAgain&&__oaTitleAgain()\"}", &k); }
		return 1;
	}
	for (int k = 0; id > 0 && k < 8; k++) if (o_fs[k].id == id) {
		long wid = num_field(msg, "windowId"); o_fs[k].id = 0;
		if (wid > 0) { char p[160]; snprintf(p, sizeof p, "{\"windowId\":%ld,\"bounds\":{\"windowState\":\"%s\"}}", wid, o_fs[k].on ? "fullscreen" : "normal"); send_cmd("Browser.setWindowBounds", p); }
		return 1;
	}
	for (int i = 0; id > 0 && i < 16; i++) if (o_tq[i].id == id) {   /* (1.6.0: a page's title, with its window's place) */
		o_tq[i].id = 0; const char *b = strstr(msg, "\"bounds\"");
		if (b) { printf("title %ld %ld %ld %ld %s\n", num_field(b, "left"), num_field(b, "top"), num_field(b, "width"), num_field(b, "height"), o_tq[i].title); fflush(stdout); }
		return 1;
	}
	for (int i = 0; id > 0 && i < 16; i++) if (o_pq[i].id == id) {   /* (1.6.1 Part 25: a page's progress, with its window's place) */
		o_pq[i].id = 0; const char *b = strstr(msg, "\"bounds\"");
		if (b) { printf("prog %ld %ld %ld %ld %s\n", num_field(b, "left"), num_field(b, "top"), num_field(b, "width"), num_field(b, "height"), o_pq[i].v); fflush(stdout); }
		return 1;
	}
	if (id > 0 && o_hide_id && id == o_hide_id) {   /* (the window that goes from the screen while Chromium finishes its downloads) */
		o_hide_id = 0; const char *b = strstr(msg, "\"bounds\"");
		if (b) { printf("hide %ld %ld %ld %ld\n", num_field(b, "left"), num_field(b, "top"), num_field(b, "width"), num_field(b, "height")); fflush(stdout); }
		return 1;
	}
	for (int i = 0; id > 0 && i < o_ncl; i++) if (o_clq[i].id == id) {   /* (the window asked to close: is it this one?) */
		o_clq[i].id = 0; const char *b = strstr(msg, "\"bounds\"");
		if (b && labs(num_field(b, "left") - o_cl.x) <= 2 && labs(num_field(b, "top") - o_cl.y) <= 2 && labs(num_field(b, "width") - o_cl.w) <= 2 && labs(num_field(b, "height") - o_cl.h) <= 2) {
			int done = 0;
			const char *ex = o_cl.act == 1 ? "{\"expression\":\"window.__oaWsHold&&__oaWsHold(1)\"}" : o_cl.act == 2 ? "{\"expression\":\"window.__oaWsHold&&__oaWsHold(0)\"}"
				: "{\"expression\":\"window.__oneAppClose?(window.__oneAppClose(),1):window.close()\",\"userGesture\":true}";
			for (int k = 0; k < o_npg; k++) if (!strcmp(o_pg[k].parent, o_clq[i].target) && o_pg[k].session[0]) { int q;
				send_session(o_pg[k].session, "Runtime.evaluate", ex, &q); done = 1; }
			if (!done && o_cl.act == 0) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", o_clq[i].target); send_cmd("Target.closeTarget", p); }
			o_ncl = 0; }
		return 1;
	}
	if (strstr(msg, "\"method\":\"Runtime.bindingCalled\"") && strstr(msg, "\"name\":\"rudolfNativeOracle\"") && strstr(msg, "\\\"op\\\":\\\"closing\\\"")) {
		/* (a page closing its window: the last one while a download is arriving goes from the screen instead, and its page stays until
		   the downloads are in, as on Standard, where Chromium never closes; otherwise it closes now) */
		char sid[80]; field(msg, "sessionId", sid, sizeof sid); int k = -1; for (int i = 0; i < o_npg; i++) if (!strcmp(o_pg[i].session, sid)) k = i;
		if (k >= 0 && o_ndl > 0 && o_n <= 1 && o_pg[k].parent[0]) {
			fprintf(stderr, "rudolf-launch: Oracle's last window closed with %d download(s) in progress: Chromium waits for them\n", o_ndl);
			snprintf(o_defer, sizeof o_defer, "%s", sid); int q; send_session(sid, "Runtime.evaluate", "{\"expression\":\"window.__oaCloseLater&&__oaCloseLater()\"}", &q);
			char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%.63s\"}", o_pg[k].parent); o_hide_id = next_id; send_cmd("Browser.getWindowForTarget", p);
		} else if (sid[0]) { int q; send_session(sid, "Runtime.evaluate", "{\"expression\":\"window.__oaCloseNow&&__oaCloseNow()\"}", &q); }
		return 1;
	}
	if (strstr(msg, "\"method\":\"Runtime.bindingCalled\"") && strstr(msg, "\"name\":\"rudolfNativeOracle\"")) {
		static char pl[16384]; char sid[80]; field(msg, "sessionId", sid, sizeof sid);
		if (sid[0] && !json_str(msg, "payload", pl, sizeof pl) && pl[0] == '{') {
			if (strstr(pl, "\"op\":\"fs\"")) o_fullscreen(sid, strstr(pl, "\"on\":1") != NULL);   /* (the page's own full screen: here) */
			else if (strstr(pl, "\"op\":\"title\"")) {   /* (1.6.0: its title, with its window's place) */
				char ti[600]; for (int k = 0; k < o_npg; k++) if (!strcmp(o_pg[k].session, sid)) { if (!raw_str(pl, "t", ti, sizeof ti)) { snprintf(o_pg[k].title, sizeof o_pg[k].title, "%s", ti); o_title(k); } break; } }
			else if (strstr(pl, "\"op\":\"prog\"")) {   /* (1.6.1 Part 25: its progress, with its window's place: digits, busy, or nothing) */
				char pv[16] = "", v[8] = "-"; raw_str(pl, "v", pv, sizeof pv); size_t n = strlen(pv);
				if (n >= 2 && n - 2 < 4 && strspn(pv + 1, "0123456789") == n - 2 && n > 2) { memcpy(v, pv + 1, n - 2); v[n - 2] = 0; if (atoi(v) > 100) snprintf(v, sizeof v, "100"); }
				else if (!strcmp(pv, "\"busy\"")) snprintf(v, sizeof v, "busy");
				for (int k = 0; k < o_npg; k++) if (!strcmp(o_pg[k].session, sid)) { o_prog(k, v); break; } }
			else { printf("msg %s %s\n", sid, pl); fflush(stdout); } }
		return 1;
	}
	if (strstr(msg, "\"sessionId\"") && !strstr(msg, "\"method\":\"Target.")) return 1;   /* (the attached pages' own events) */
	/* (downloads: begun, then finished or cancelled) */
	if (strstr(msg, "\"method\":\"Browser.downloadWillBegin\"")) { char g[64]; field(msg, "guid", g, sizeof g); if (g[0] && o_ndl < 32) snprintf(o_dl[o_ndl++].guid, sizeof o_dl[0].guid, "%s", g); return 1; }
	if (strstr(msg, "\"method\":\"Browser.downloadProgress\"")) { char g[64], stt[24]; field(msg, "guid", g, sizeof g); field(msg, "state", stt, sizeof stt);
		if (strcmp(stt, "inProgress")) for (int i = 0; i < o_ndl; i++) if (!strcmp(o_dl[i].guid, g)) { o_dl[i] = o_dl[--o_ndl]; break; }
		if (!o_ndl && o_defer[0]) { int q; fprintf(stderr, "rudolf-launch: the downloads have finished: Oracle's page files them and closes\n");
			send_session(o_defer, "Runtime.evaluate", "{\"expression\":\"window.__oaCloseWhenDone&&__oaCloseWhenDone()\"}", &q); o_defer[0] = 0; }
		return 1; }
	for (int i = 0; id > 0 && i < o_nq; i++) if (o_q[i].id == id) {
		if (strstr(msg, "\"error\"") && o_q[i].tries < 60) { o_q[i].at = now_ms() + 1000; return 1; }
		memmove(&o_q[i], &o_q[i + 1], (o_nq - i - 1) * sizeof o_q[0]); o_nq--; return 1;
	}
	if (strstr(msg, "\"method\":\"Target.targetCreated\"") || strstr(msg, "\"method\":\"Target.targetInfoChanged\"")) {
		field(msg, "type", ty, sizeof ty); field(msg, "url", url, sizeof url); field(msg, "targetId", t, sizeof t);
		if (!t[0]) return 1;
		if (!strncmp(url, "isolated-app://", 15) && (!strcmp(ty, "page") || !strcmp(ty, "app"))) { if (o_win_slot(t, 1) >= 0) o_had = 1; }
		else if (!strcmp(ty, "webview") && !strncmp(url, "http://127.0.0.1:8080/#app=", 27)) {   /* (a window's desktop page: attached once) */
			int k = -1; for (int i = 0; i < o_npg; i++) if (!strcmp(o_pg[i].target, t)) k = i;
			if (k < 0 && o_npg < 64) { k = o_npg++; snprintf(o_pg[k].target, sizeof o_pg[0].target, "%s", t); o_pg[k].session[0] = 0; o_pg[k].title[0] = 0; field(msg, "parentId", o_pg[k].parent, sizeof o_pg[k].parent);
				char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\",\"flatten\":true}", t); o_pg[k].attach_id = next_id; send_cmd("Target.attachToTarget", p); }
			}
		else if (!strcmp(ty, "page") && strncmp(url, "devtools://", 11)) { char p[128]; snprintf(p, sizeof p, "{\"targetId\":\"%s\"}", t); send_cmd("Target.closeTarget", p); }
		return 1;
	}
	if (strstr(msg, "\"method\":\"Target.targetDestroyed\"")) {
		field(msg, "targetId", t, sizeof t); int k = o_win_slot(t, 0);
		for (int i = 0; i < o_npg; i++) if (!strcmp(o_pg[i].target, t)) { o_pg[i] = o_pg[--o_npg]; break; }
		if (k >= 0) { o_win[k] = o_win[--o_n];
			/* the last of Oracle's windows: Chromium goes with it (the native desktop's memory is the point) */
			if (!o_n && o_had && !o_nq) send_cmd("Browser.close", NULL); }
		return 1;
	}
	return 0;
}

int main(int argc, char **argv)
{
	const char *ctl = NULL;
	if (argc > 1 && !strcmp(argv[1], "--oracle")) { if (argc < 5) { fprintf(stderr, "usage: rudolf-launch --oracle CONTROL SHELL-ID CHROME [ARGS...]\n"); return 2; }
		oracle = 1; ctl = argv[2]; argv += 2; argc -= 2; }
	if (argc < 3) { fprintf(stderr, "usage: rudolf-launch SHELL-ID CHROME [ARGS...]\n"); return 2; }
	const char *id = argv[1];
	if (strlen(id) != 56 || strspn(id, "abcdefghijklmnopqrstuvwxyz234567") != 56) { fprintf(stderr, "rudolf-launch: bad shell ID\n"); return 2; }
	snprintf(shell_url, sizeof shell_url, "isolated-app://%s/", id); snprintf(o_id, sizeof o_id, "%s", id);
	int cfd = -1, cfw = -1; (void)cfw;
	if (oracle) { cfd = open(ctl, O_RDONLY | O_NONBLOCK | O_CLOEXEC); cfw = open(ctl, O_WRONLY | O_NONBLOCK | O_CLOEXEC);   /* (kept open: no end of file between writers) */
		struct stat st; if (cfd < 0 || fstat(cfd, &st) || !S_ISFIFO(st.st_mode)) { fprintf(stderr, "rudolf-launch: %s is not a FIFO\n", ctl); return 2; } }
	debug = getenv("RUDOLF_LAUNCH_DEBUG") != NULL; tm_paths();
	for (int i = 2; i < argc; i++) if (!strncmp(argv[i], "--proxy-server=socks5://127.0.0.1:9050", 38)) in_tor = 1;   /* (1.6.4 Part 6: a Tor window's Chromium never inspects) */
	int a[2], b[2];
	if (pipe(a) || pipe(b)) { perror("pipe"); return 1; }
	pid_t pid = fork();
	if (pid < 0) { perror("fork"); return 1; }
	if (pid == 0) {
		/* Chromium reads commands on fd 3 and writes replies and events on fd 4 */
		/* move both ends out of the way first: the pipes may already be numbered 3 and 4 */
		int r = fcntl(a[0], F_DUPFD, 10), w = fcntl(b[1], F_DUPFD, 10);
		if (r < 0 || w < 0) _exit(127);
		close(a[0]); close(a[1]); close(b[0]); close(b[1]);
		if (dup2(r, 3) < 0 || dup2(w, 4) < 0) _exit(127);
		close(r); close(w);
		char **args = calloc(argc + 5, sizeof *args); int n = 0;
		for (int i = 2; i < argc; i++) args[n++] = argv[i];
		args[n++] = "--remote-debugging-pipe";
		/* 1.4.2: the pipe makes Chromium report itself as controlled by automation (navigator.webdriver true), and
		   Google's sign-in refuses such a browser ("This browser or app may not be secure"). Oracle's tabs are
		   the person's own browsing: the pipe only opens the shell, so pages are not told. */
		args[n++] = "--disable-blink-features=AutomationControlled";
		if (oracle) args[n++] = "--no-startup-window"; else args[n++] = "about:blank";
		args[n] = NULL;
		execv(args[0], args);
		perror("rudolf-launch: exec"); _exit(127);
	}
	close(a[0]); close(b[1]);
	to_chrome = a[1]; from_chrome = b[0];
	signal(SIGPIPE, SIG_IGN);
	/* forward TERM and INT to Chromium so the session can stop it as before */
	struct sigaction sa = {0}; sa.sa_handler = SIG_IGN;
	sigaction(SIGHUP, &sa, NULL);
	long long t0 = now_ms();
	send_cmd("Target.setDiscoverTargets", "{\"discover\":true}");   /* the shell is opened once the first page has loaded */
	/* the shell captures the pointer for games without Chromium asking the person first */
	{
		char p[256];
		snprintf(p, sizeof p, "{\"permission\":{\"name\":\"pointer-lock\"},\"setting\":\"granted\",\"origin\":\"isolated-app://%s\"}", id);
		send_cmd("Browser.setPermission", p);
		/* 1.6.3 (Part 31): Oracle's own Chromium shows one bar. The shell's manifest asks for an unframed window
		   (display_override "unframed", the mode the plan calls "borderless"; Isolated Web Apps only), which
		   Chromium gives only to an app granted "window-management": without it the window keeps Chromium's own
		   strip (with its ⋮ and "Uninstall Rudolf OS…") under Rudolf's title bar. Granted here, to the shell's origin
		   alone, as pointer-lock is; nothing else of the shell's permissions widens (shellbar163_t.sh checks). */
		snprintf(p, sizeof p, "{\"permission\":{\"name\":\"window-management\"},\"setting\":\"granted\",\"origin\":\"isolated-app://%s\"}", id);
		send_cmd("Browser.setPermission", p);
	}
	tp_oracle = oracle;
	signal(SIGTERM, tp_sig); signal(SIGINT, tp_sig); atexit(fc_cleanup);   /* (1.6.3 Part 22: both ways; tp_sig removes Oracle's file only when it has one) */
	if (oracle) { ready = 1;   /* (no starting page to wait for: Chromium answers the first window when it can, retried) */
		send_cmd("Browser.setDownloadBehavior", "{\"behavior\":\"default\",\"eventsEnabled\":true}"); }   /* (where the policy says; told of each one) */
	gpu_id = next_id; send_cmd("SystemInfo.getInfo", NULL);   /* (1.6.4 Part 21, item 12: read the card's decoders once) */
	static char cbuf[4096]; size_t cl = 0;
	for (;;) {
		struct pollfd pfs[2] = {{from_chrome, POLLIN, 0}, {cfd, POLLIN, 0}};
		int r = poll(pfs, oracle ? 2 : 1, fc_busy() ? 200 : 1000); struct pollfd pf = pfs[0];
		if (r < 0 && errno == EINTR) continue;
		if (oracle && r > 0 && (pfs[1].revents & POLLIN)) {
			ssize_t g = read(cfd, cbuf + cl, sizeof cbuf - 1 - cl);
			if (g > 0) { cl += g; cbuf[cl] = 0; char *e; while ((e = memchr(cbuf, '\n', cl))) { *e = 0; o_line(cbuf); cl -= (size_t)(e + 1 - cbuf); memmove(cbuf, e + 1, cl); } if (cl >= sizeof cbuf - 1) cl = 0; }
		}
		if (r > 0 && (pf.revents & (POLLIN | POLLHUP))) {
			ssize_t got = read(from_chrome, buf + blen, sizeof buf - blen - 1);
			if (got <= 0) break;                     /* Chromium has gone */
			blen += got;
			size_t start = 0;
			for (size_t i = 0; i < blen; i++) if (buf[i] == 0) { if (in_handle(buf + start)) {} else if (fc_handle(buf + start)) {} else if (oracle && tp_handle(buf + start)) {} else if (!oracle || !o_handle(buf + start)) { if (!oracle) handle(buf + start); } start = i + 1; }
			memmove(buf, buf + start, blen - start); blen -= start;
			if (blen >= sizeof buf - 1) blen = 0;        /* a message too large to matter (none expected) */
		}
		if (oracle && o_close_at && now_ms() >= o_close_at) { o_close_at = 0; o_nq = 0; send_cmd("Browser.close", NULL); }   /* (signed out: "logout") */
		if (oracle) { for (int i = 0; i < o_nq; i++) if (!o_q[i].id || (o_q[i].at && now_ms() >= o_q[i].at)) { o_q[i].at = 0; o_send(i); }
			for (int i = 0; i < o_n; i++) { tp_set(i, o_win[i].target); }
			tp_tick(now_ms(), o_n); }   /* (1.6.3: Oracle's windows' frames) */
		else {
		if (retry_at && now_ms() >= retry_at) { retry_at = 0; open_shell(); }
		tm_tick(now_ms());
		if (shell_target[0]) { tp_set(0, shell_target); tp_tick(now_ms(), 1); }   /* (1.6.3: the shell's frames, for a tab's tooltip) */
		if (!ready && now_ms() - t0 > 20000 && !open_id) { ready = 1; open_shell(); }   /* no page event: try anyway */
		}
		in_tick(now_ms());   /* (1.6.4 Part 6: Inspect's 5 seconds) */
		fc_tick();   /* (1.6.3 Part 22: the desktop's answers to websites' file choosers) */
		int st;
		if (waitpid(pid, &st, WNOHANG) == pid) return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
	}
	int st = 0; waitpid(pid, &st, 0);
	return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
