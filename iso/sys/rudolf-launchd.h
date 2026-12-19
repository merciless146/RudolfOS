/*
 * rudolf-launchd.h - what rudolf-launchd and rudolfd share (Rudolf OS 1.6.4, docs/plan-1.6.4.md Part 11, item 5).
 *
 * rudolf-launchd starts the accounts' programs (Steam, Proton, Flatpak and Linux apps, the Terminal, emulators) as the
 * account's own Linux user, from a process that never had rudolfd's or the root helpers' system-call filters, so the
 * programs have none of them (a filter is inherited by every process started under it, and can never be left).
 * rudolf-rootd starts it before rudolfd and before anything is confined, with one end of a socket pair; rudolfd gets the
 * other end (RUDOLF_LAUNCHD_FD, as RUDOLF_ROOTD_FD). Nothing else can reach it: no socket in the file system, no port.
 *
 * Each request on a socket pair of its own, made by rudolfd: the request is written into one end first, then that end's
 * twin is passed over the first socket ("c" with the descriptor), so the launcher reads a request that is already there
 * and is never held waiting for one. Requests, each a run of zero-ended strings:
 *   "RLQ1" UID KIND CWD NARGS ARG... NENV ENV...    start a program, with three descriptors: its stdin, stdout, stderr
 *   "RLE1" UID SIGNAL                               end the account's programs (at sign-out): SIGTERM or SIGKILL only
 * Answers on the same pair, each a struct rl_answer:
 *   "RLA1" st=0 pid=PID, with the program's pidfd (SCM_RIGHTS); or st=254 (refused) / 253 (not started), err=errno
 *   "RLX1" st=its exit status as a shell gives it (0-255, 128+N for signal N; 253: it could not be started: the reason
 *          is the last line of its stderr), pid=PID, err=the raw wait status; then the pair is closed
 *   "RLE1" st=0, pid=how many programs were signalled
 * Refused (the launcher reads the accounts itself, never from rudolfd): uid 0; a uid that is not an account's own Linux
 * user (acctUID in /etc/passwd with that uid, 1000 or more, a group other than root's); an argv[0] that is not an absolute
 * path; an environment that sets LD_PRELOAD, LD_LIBRARY_PATH or LD_AUDIT; and anything malformed.
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#ifndef RUDOLF_LAUNCHD_H
#define RUDOLF_LAUNCHD_H
#include "rudolf-root.h"
#include <stdint.h>
#include <grp.h>
#include <signal.h>
#include <sys/types.h>

#define RL_PATH     "/usr/lib/rudolf/rudolf-launchd"   /* root:root 0700 */
#define RL_START    "RLQ1"
#define RL_END      "RLE1"
#define RL_ANSWER   "RLA1"
#define RL_EXIT     "RLX1"
#define RL_MAXARGS  256
#define RL_MAXENV   256
#define RL_MAXG     64
#define RL_UID_MIN  1000
struct rl_answer { char magic[4]; int32_t st, pid, err; };

/* an account's own Linux user, read from /etc/passwd and /etc/group by the caller itself: its name (acctUID), its group,
   its other groups (root's never), its home and shell. 0, or -1 with why. */
typedef struct { unsigned uid; gid_t gid; gid_t g[RL_MAXG]; int ng; char name[32], home[256], shell[128]; } rl_acct;
RR_FN int rl_digits(const char *s, unsigned long *v)
{
	if (!s || !*s || strlen(s) > 9) return 0;
	unsigned long x = 0; for (const char *c = s; *c; c++) { if (*c < '0' || *c > '9') return 0; x = x * 10 + (unsigned long)(*c - '0'); }
	*v = x; return 1;
}
/* one line of f into l: 1, 0 at the end; a line longer than n (never one of Rudolf's own) is skipped whole */
RR_FN int rl_line(FILE *f, char *l, size_t n)
{
	while (fgets(l, (int)n, f)) {
		if (strchr(l, '\n') || feof(f)) return 1;
		int c; while ((c = fgetc(f)) != EOF && c != '\n') {}
	}
	return 0;
}
/* line's fields split at ':' into f (at most n); how many */
RR_FN int rl_fields(char *l, char **f, int n)
{
	int k = 0; l[strcspn(l, "\n")] = 0;
	for (char *p = l; k < n; ) { f[k++] = p; char *q = strchr(p, ':'); if (!q) break; *q = 0; p = q + 1; }
	return k;
}
RR_FN int rl_account(unsigned uid, rl_acct *a, char *why, size_t wn)
{
	memset(a, 0, sizeof *a);
	if (uid == 0) { snprintf(why, wn, "uid 0"); return -1; }
	if (uid < RL_UID_MIN) { snprintf(why, wn, "uid %u: a system user, not an account's", uid); return -1; }
	char want[32]; snprintf(want, sizeof want, "acct%u", uid);
	FILE *f = fopen(rr_env("RR_TEST_PASSWD", "/etc/passwd"), "re"); if (!f) { snprintf(why, wn, "the users' list cannot be read"); return -1; }
	char l[4096]; int found = 0;
	while (!found && rl_line(f, l, sizeof l)) {
		char *fd[7]; unsigned long u, g;
		if (rl_fields(l, fd, 7) != 7 || !rl_digits(fd[2], &u) || u != uid) continue;
		found = -1;   /* (the first line with this uid decides) */
		if (strcmp(fd[0], want) || !rl_digits(fd[3], &g) || !g || strlen(fd[5]) >= sizeof a->home || fd[5][0] != '/' || strlen(fd[6]) >= sizeof a->shell) break;
		a->uid = uid; a->gid = (gid_t)g; snprintf(a->name, sizeof a->name, "%s", want); snprintf(a->home, sizeof a->home, "%s", fd[5]); snprintf(a->shell, sizeof a->shell, "%s", fd[6]);
		found = 1;
	}
	fclose(f);
	if (found != 1) { snprintf(why, wn, found ? "uid %u is not an account's own Linux user (%s)" : "uid %u is no user", uid, want); return -1; }
	a->g[a->ng++] = a->gid;
	if ((f = fopen(rr_env("RR_TEST_GROUP", "/etc/group"), "re"))) {
		while (a->ng < RL_MAXG && rl_line(f, l, sizeof l)) {
			char *fd[4]; unsigned long g;
			if (rl_fields(l, fd, 4) != 4 || !rl_digits(fd[2], &g) || !g) continue;   /* (never root's group) */
			int in = 0; for (char *s = fd[3], *e; s && *s && !in; s = e ? e + 1 : NULL) { e = strchr(s, ','); size_t L = e ? (size_t)(e - s) : strlen(s); in = L == strlen(want) && !strncmp(s, want, L); }
			int have = 0; for (int i = 0; i < a->ng; i++) if (a->g[i] == (gid_t)g) have = 1;
			if (in && !have) a->g[a->ng++] = (gid_t)g;
		}
		fclose(f);
	}
	return 0;
}
/* the rest of a start request's refusals (the account is rl_account's) */
RR_FN int rl_env_bad(const char *e)
{
	static const char *const NO[] = { "LD_PRELOAD=", "LD_LIBRARY_PATH=", "LD_AUDIT=", NULL };
	for (int i = 0; NO[i]; i++) if (!strncmp(e, NO[i], strlen(NO[i]))) return 1;
	return 0;
}
RR_FN int rl_check(char *const argv[], char *const env[], const char *cwd, const char *kind, char *why, size_t wn)
{
	if (!kind || !rr_name_ok(kind)) { snprintf(why, wn, "a malformed kind"); return -1; }
	if (!argv || !argv[0] || argv[0][0] != '/') { snprintf(why, wn, "a program that is not an absolute path (%.80s)", argv && argv[0] ? argv[0] : ""); return -1; }
	if (!cwd || cwd[0] != '/') { snprintf(why, wn, "a working folder that is not an absolute path"); return -1; }
	for (int i = 0; env && env[i]; i++) {
		const char *q = strchr(env[i], '=');
		if (!q || q == env[i]) { snprintf(why, wn, "a malformed environment"); return -1; }
		if (rl_env_bad(env[i])) { snprintf(why, wn, "an environment that sets %.*s", (int)(q - env[i]), env[i]); return -1; }
	}
	return 0;
}
/* in the child: become the account's user for good (as rudolfd-games.inc's gf_become): its groups without root's, its
   group, its user, and root not to be had back. 0, or -1. */
RR_FN int rl_become(const rl_acct *a)
{
	if (!a->uid || !a->gid) return -1;
	if (setgroups((size_t)a->ng, a->g) || setresgid(a->gid, a->gid, a->gid) || setresuid(a->uid, a->uid, a->uid)) return -1;
	uid_t r, e, s; gid_t gr, ge, gs;
	if (getresuid(&r, &e, &s) || r != a->uid || e != a->uid || s != a->uid) return -1;
	if (getresgid(&gr, &ge, &gs) || !gr || !ge || !gs) return -1;
	gid_t g[RL_MAXG + 1]; int n = getgroups(RL_MAXG + 1, g); if (n < 0) return -1;
	for (int i = 0; i < n; i++) if (!g[i]) return -1;
	if (!setresuid(0, 0, 0) || !setuid(0) || !setgid(0)) return -1;   /* (root cannot be had back) */
	return 0;
}
/* the environment the program gets: the request's, with USER and LOGNAME the account's, and HOME, SHELL and PATH from the
   account when the request has none (as su gave them). Into out (at most n-1 entries, NULL-ended); buf holds the
   additions. */
RR_FN void rl_env_make(const rl_acct *a, char *const env[], char **out, int n, char buf[4][300])
{
	int k = 0, home = 0, shell = 0, path = 0;
	for (int i = 0; env && env[i] && k < n - 6; i++) {   /* (room for the five below and the NULL) */
		if (!strncmp(env[i], "USER=", 5) || !strncmp(env[i], "LOGNAME=", 8)) continue;
		if (!strncmp(env[i], "HOME=", 5)) home = 1;
		if (!strncmp(env[i], "SHELL=", 6)) shell = 1;
		if (!strncmp(env[i], "PATH=", 5)) path = 1;
		out[k++] = env[i];
	}
	snprintf(buf[0], 300, "USER=%s", a->name); out[k++] = buf[0];
	snprintf(buf[1], 300, "LOGNAME=%s", a->name); out[k++] = buf[1];
	if (!home) { snprintf(buf[2], 300, "HOME=%s", a->home); out[k++] = buf[2]; }
	if (!shell) { snprintf(buf[3], 300, "SHELL=%s", *a->shell ? a->shell : "/bin/sh"); out[k++] = buf[3]; }
	if (!path) out[k++] = "PATH=/usr/local/bin:/usr/bin:/bin";
	out[k] = NULL;
}
#endif
