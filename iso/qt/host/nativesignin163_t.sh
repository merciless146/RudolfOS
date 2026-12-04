#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 24): the native desktop's way to the sign-in window (rudolf-native.c): open_extra gives Oracle's
# new window "&signin=PART" only for a part of the sign-in window's exact form ("priv-signin-" and 4 to 20 letters or digits), never
# with a private one's "&priv=1" beside it, and only with an address; portal_signin's part is of that form. Read from the source,
# compiled with GLib.   sh nativesignin163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); C=$HERE/../../sys/rudolf-native.c; T=$(mktemp -d); trap 'rm -rf $T' EXIT
command -v gcc >/dev/null && pkg-config --exists glib-2.0 || { echo "SKIP: needs gcc and GLib"; exit 0; }
{ echo '#include <glib.h>'; echo '#include <string.h>'; echo '#include <stdio.h>'
  awk '/^static int signin_part_ok\(const char \*p\)$/,/^}$/' $C; awk '/^static char \*open_extra\(const char \*url, const char \*priv, const char \*signin\)$/,/^}$/' $C
  cat <<'M'
static int N, F; static void ok(const char *n, int c, const char *d) { N++; if (c) printf("PASS %s\n", n); else { F++; printf("FAIL %s - %s\n", n, d ? d : ""); } }
static char *ex(const char *u, const char *p, const char *s) { char *e = open_extra(u, p, s); return e ? e : g_strdup("(none)"); }
int main(void) {
	char *a = ex("http://10.0.0.1/login?x=1", "", "priv-signin-abcd1234ef");
	ok("1. a sign-in window: its address and &signin=PART", !strcmp(a, "&url=http%3A%2F%2F10.0.0.1%2Flogin%3Fx%3D1&signin=priv-signin-abcd1234ef"), a);
	char *b = ex("http://x/", "1", "priv-signin-abcd1234ef");
	ok("2. never &priv=1 beside it", !strstr(b, "priv=1") && strstr(b, "&signin=priv-signin-abcd1234ef"), b);
	const char *bad[] = {"priv-signin-ABC123", "priv-signin-ab", "priv-signin-abc/../x", "priv-u1-x", "persist:web-u1", "priv-signin-abcdefghijklmnopqrstu", "priv-signin-abc&url=x", NULL}; int r = 1; char *w = NULL;
	for (int i = 0; bad[i]; i++) { char *e = ex("http://x/", "", bad[i]); if (strstr(e, "signin")) { r = 0; w = e; } else g_free(e); }
	ok("3. a part not of that exact form is never passed on", r, w);
	char *c = ex("http://x/", "1", ""); ok("4. a private window's as before", !strcmp(c, "&url=http%3A%2F%2Fx%2F&priv=1"), c);
	char *d = ex("javascript:alert(1)", "", "priv-signin-abcd1234ef"); ok("5. no address fit to open: nothing at all", !strcmp(d, "(none)"), d);
	printf("%d/%d passed\n", N - F, N); return F != 0; }
M
} > $T/t.c
grep -q 'part\[12 + i\] = "abcdefghijklmnopqrstuvwxyz0123456789"\[g_random_int_range(0, 36)\]; part\[22\] = 0;' $C && echo "PASS 6. portal_signin's part: priv-signin- and 10 letters or digits" || { echo "FAIL 6. portal_signin's part"; exit 1; }
gcc -O2 -w -o $T/t $T/t.c $(pkg-config --cflags --libs glib-2.0) && $T/t
