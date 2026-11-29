#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2): the extensions' update address in rudolfd -- a second loopback-only listener
# with no token, because Chromium's force-install cannot send one, whose whole vocabulary is two CRX files and their
# update.xml. This asks the route the things a request must NOT be able to reach (../, other names, the API, other
# methods, a listing) and checks the server around it: loopback only, no writes, no root calls, no API dispatch.
#   sh crxaddr63_t.sh          (needs gcc for the route; the rest is text)
HERE=$(cd "$(dirname "$0")" && pwd); SRC=$HERE/../../sys/rudolfd.c; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
[ -f "$SRC" ] || { echo "SKIP: no rudolfd.c"; exit 0; }

# 1-3. the route exists, is the only thing that decides, and the server around it is loopback only and cannot write
grep -q 'static const char \*ext_file_for(const char \*method, const char \*path)' "$SRC"; ok "1. the update address's route is in rudolfd.c" $?
grep -q 'htons(EXTPORT)).*INADDR_LOOPBACK\|htons(EXTPORT), .sin_addr.s_addr = htonl(INADDR_LOOPBACK)' "$SRC"; ok "2. its socket is bound to loopback only, on a port of its own (EXTPORT)" $?
grep -q 'define EXTPORT  8731' "$SRC" && ! grep -q 'htons(8080).*EXTPORT' "$SRC"; ok "3. the API's 8080 and the update address's port are two different listeners" $?

# 4-8. what the server can do: read those files, and nothing else. (Its body, from its name to handle()'s.)
sed -n '/^static void serve_ext(int fd)$/,/^static void handle(int fd)$/p' "$SRC" > $W/serve.c
[ -s $W/serve.c ]; ok "4. serve_ext() is a function of its own" $?
! grep -Eq '\b(root_job|root_call|root_have|system|popen|exec[lv]p?e?|fork)\(' $W/serve.c; ok "5. it starts nothing and runs nothing as root" $?
! grep -Eq '\b(write|unlink|rename|mkdir|open)\([^)]*O_WRONLY|O_CREAT|O_TRUNC' $W/serve.c; ok "6. it writes nothing (no file is created, changed or removed)" $?
grep -q 'O_RDONLY | O_CLOEXEC | O_NOFOLLOW' $W/serve.c && grep -q 'S_ISREG' $W/serve.c; ok "7. it reads a regular file, without following a link" $?
! grep -q '\bapi(\|api_\w*(' $W/serve.c; ok "8. it never dispatches to the API" $?
# ...and it has exactly two answers: a file, or the same "not here". No other status, no explanation of what went wrong,
# so a prober cannot learn which of its guesses was closer (and a head too long to be a request gets that same answer).
! grep -Eq 'reply\(fd, (400|403|405|409|413|500|503)' $W/serve.c && [ "$(grep -c 'reply(fd, 404, "text/plain", no' $W/serve.c)" -ge 4 ]; ok "8b. every non-answer is the same 404 \"not here\" (no 400, no 403, nothing else)" $?
! grep -q 'r\.fd = fd' $W/serve.c; ok "8c. nothing unused is carried into it (no request fields it never reads)" $?
awk '/^static const char \*ext_file_for\(const char \*method, const char \*path\)$/{f=1} f{print} f&&/^}$/{exit}' "$SRC" > $W/route.h
[ -s $W/route.h ] && grep -q 'strcmp(method, "GET")' $W/route.h; ok "9. only GET is answered (the route refuses every other method)" $?

# 10. nothing in the file can build a path of its own: the name comes from the three exact strings
grep -c 'ext_file_for(r.method, r.path)' $W/serve.c | grep -qx 1; ok "10. the file served is the route's answer, never the request's text" $?

# 11. the route itself, compiled against every request it must refuse
if command -v gcc >/dev/null; then
	cat > $W/t.c <<'C'
#include <stdio.h>
#include <string.h>
#include "route.h"
static int bad = 0;
static void ck(const char *m, const char *p, const char *want)
{
	const char *g = ext_file_for(m, p);
	const char *w = want ? want : "(nothing)";
	int same = want ? (g && !strcmp(g, want)) : !g;
	if (!same) { bad++; printf("FAIL route: %s %s gave %s, not %s\n", m, p, g ? g : "(nothing)", w); }
}
int main(void)
{
	ck("GET", "/ext/update.xml", "update.xml");
	ck("GET", "/ext/ruffle.crx", "ruffle.crx");
	ck("GET", "/ext/frames.crx", "frames.crx");
	/* everything a request must not reach through this port */
	ck("POST", "/ext/update.xml", NULL);
	ck("HEAD", "/ext/update.xml", NULL);
	ck("PUT", "/ext/ruffle.crx", NULL);
	ck("get", "/ext/update.xml", NULL);
	ck("GET", "/ext/", NULL);
	ck("GET", "/ext", NULL);
	ck("GET", "/", NULL);
	ck("GET", "", NULL);
	ck("GET", "/api/ping", NULL);
	ck("GET", "/api/drives", NULL);
	ck("GET", "/ext/../etc/passwd", NULL);
	ck("GET", "/ext/..%2fupdate.xml", NULL);
	ck("GET", "/ext//update.xml", NULL);
	ck("GET", "/ext/update.xml/", NULL);
	ck("GET", "/ext/update.xml?x=1", NULL);   /* defence in depth: req_head strips the query first (Chromium appends "?x=<id>%3D<ver>%26uc") */
	ck("GET", "/ext/../../usr/lib/rudolf/ext/update.xml", NULL);
	ck("GET", "/ext/update.xml.", NULL);
	ck("GET", "/ext/UPDATE.XML", NULL);
	ck("GET", "/ext/other.crx", NULL);
	ck("GET", "/ext/ruffle.crx.json", NULL);
	ck("GET", "/ext/../../run/rudolf/token", NULL);
	ck("GET", "/ext/update.xml%00.crx", NULL);
	return bad ? 1 : 0;
}
C
	( cd $W && gcc -O1 -o t t.c -I. 2>$W/gcc.err ) && $W/t > $W/route.out 2>&1; R=$?
	[ $R = 0 ] || cat $W/route.out $W/gcc.err
	ok "11. the route answers its three names and refuses 20 other requests (../, the API, a listing, other methods, other files; a query is cut off before the route by req_head, so '?x=...' reaches the same file and can never choose another)" $R
else
	echo "SKIP 11 (no gcc here; CI has it)"
fi

# 12. and rudolfd itself still builds with the second listener in it (the whole file, as mkrootfs.sh builds it)
if command -v gcc >/dev/null; then
	gcc -O2 -w -o $W/rudolfd "$SRC" -lz > $W/cc 2>&1; R=$?
	[ $R = 0 ] || tail -8 $W/cc
	ok "12. rudolfd.c compiles with the update address in it" $R
else
	echo "SKIP 12 (no gcc here; CI has it)"
fi

# 13-17. the process that reads a stranger's bytes holds nothing. The port has no token, so any local process can connect:
# after accept the child is an unprivileged user with no descriptor of the daemon's but the connection, and no more than
# EXT_KIDS_MAX of them run at once (a local program cannot make the daemon fork without limit).
awk '/^#define EXT_KIDS_MAX 8$/{f=1} /^static void reap/{f=0} f{print}' "$SRC" > $W/kids.h
[ -s $W/kids.h ] && grep -q 'ext_kids_live' $W/kids.h; ok "13. the update address's children are counted, with a cap of their own (EXT_KIDS_MAX)" $?
grep -q 'getpwnam("nobody")' $W/kids.h && grep -q 'setgroups(0, NULL) || setgid(g) || setuid(u)' $W/kids.h && grep -q '_exit(126)' $W/kids.h
ok "14. in the child, an unprivileged user -- and nothing served at all if it cannot drop" $?
grep -q 'for (int fd = 3; fd < 1024; fd++) if (fd != keep) close(fd);' $W/kids.h; ok "15. and every descriptor the daemon had is closed but the connection" $?
grep -q 'ext_drop(c2); serve_ext(c2);' "$SRC" && ! grep -q 'close(s); close(sx);' "$SRC"
ok "16. the drop is in the child and comes before a byte is read (serve_ext), and it is the one close: nothing closes s or sx by hand beside it" $?
grep -q 'ext_kids_live() >= EXT_KIDS_MAX' "$SRC" && grep -q 'if (p2 > 0) ext_kids_add(p2);' "$SRC" && grep -q 'waitpid(-1, NULL, WNOHANG)) > 0) ext_kids_gone(p);' "$SRC"
ok "17. at the cap a connection is closed unserved, each child is counted, and reaping frees its place" $?
if command -v gcc >/dev/null; then
	cat > $W/k.c <<'C'
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <pwd.h>
#include <grp.h>
#include "kids.h"
int main(void)
{
	ext_kids_add(11); ext_kids_add(12); if (ext_kids_live() != 2) return 1;
	ext_kids_gone(12); if (ext_kids_live() != 1) return 2;
	ext_kids_gone(99); if (ext_kids_live() != 1) return 3;
	for (int i = 0; i < EXT_KIDS_MAX + 4; i++) ext_kids_add(100 + i);
	if (ext_kids_live() != EXT_KIDS_MAX) return 4;
	ext_kids_gone(100); ext_kids_add(200); if (ext_kids_live() != EXT_KIDS_MAX) return 5;
	return 0;
}
C
	gcc -O1 -w -I$W -o $W/k $W/k.c > $W/kcc 2>&1 && $W/k; R=$?
	[ $R = 0 ] || cat $W/kcc
	ok "18. eight at once and no ninth place, and a reaped child's place is free again (the counting, compiled)" $R
else
	echo "SKIP 18 (no gcc here; CI has it)"
fi


# 19-20. (1.6.3, the security review) one deadline for the whole request: a byte every 0.4 s used to keep a child for as long
# as the bytes came (10 s for each read), so 8 slow connections held the port. serve_ext itself, compiled from rudolfd.c with
# the deadline at 1.5 s (EXT_HEAD_MS, 5 s in the release), on one end of a socket pair.
if command -v gcc >/dev/null; then
	cat > $W/dl.c <<'C'
#define main rudolfd_main
#include "RDSRC"
#undef main
#include <sys/socket.h>
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec / 1e9; }
int main(int argc, char **argv)
{
	int sv[2]; if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv)) return 2;
	pid_t p = fork();
	if (p == 0) { close(sv[0]); const char *m = argv[1][0] == 's' ? "GET /update.xml HTTP/1.1\r\nHost: x\r\nX: " : "";
		if (*m && write(sv[1], m, strlen(m))) {} for (int i = 0; i < 40; i++) { if (write(sv[1], "a", 1) != 1) break; usleep(400000); } _exit(0); }
	close(sv[1]); double t0 = now(); serve_ext(sv[0]); double t = now() - t0; kill(p, SIGKILL); waitpid(p, NULL, 0);
	printf("%.2f\n", t); return 0;
}
C
	sed -i "s|RDSRC|$SRC|" $W/dl.c
	gcc -O1 -w -DEXT_HEAD_MS=1500 -o $W/dl $W/dl.c -lz > $W/dlcc 2>&1; R=$?
	[ $R = 0 ] || tail -5 $W/dlcc
	t=$($W/dl slow 2>/dev/null); awk -v t="$t" 'BEGIN{exit !(t != "" && t >= 1.3 && t < 3)}'
	ok "19. a request that trickles in a byte at a time: let go at the deadline, though the bytes keep coming" $? "$t s"
	grep -q 'SO_SNDTIMEO' $W/serve.c; ok "20. ...and the answer has a deadline of its own (a peer that never reads it does not hold the child)" $?
else
	echo "SKIP 19-20 (no gcc here; CI has it)"
fi
echo "$P/$((P+F)) passed"; [ $F = 0 ]
