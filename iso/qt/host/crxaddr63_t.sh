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

echo "$P/$((P+F)) passed"; [ $F = 0 ]
