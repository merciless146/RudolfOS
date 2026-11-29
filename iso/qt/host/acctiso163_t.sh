#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 10, item 1, made the rule everywhere): a request that names an account and then acts on that
# account's things -- its Downloads, the files of its encrypted folder, its websites' setting, its desktop's icons, widgets and
# wallpaper, its fingerprints and security keys, the files brought in for it, the disc images it downloaded -- must name the
# account that is signed in, never merely a name of the right shape, which any page of the desktop may say.
# Two halves: the rule itself, compiled and asked the session values a start can have; and every one of those requests asking
# it, after it has read the name (a guard that ran too late would have acted already).
#   sh acctiso163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); S=sys; SRC=$HERE/../../$S/rudolfd.c; DLZ=$HERE/../../$S/rudolfd-dlzip.inc
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1"; F=$((F+1)); fi; }
for f in "$SRC" "$DLZ"; do [ -f "$f" ] || { echo "SKIP: ${f##*/} is not there"; exit 0; }; done

# ---- the rule, on its own
awk '/^static int acct_same\(const char \*acct, const char \*sess\)$/{f=1} f{print} f&&/^}$/{exit}' "$DLZ" > $W/same.h
[ -s $W/same.h ]; ok "1. the rule is a function of its own: the account a request names, and the account signed in" $?
if command -v gcc >/dev/null; then
	cat > $W/t.c <<'C'
#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include "same.h"
static int bad;
static void ck(const char *a, const char *s, int want)
{
	int g = acct_same(a, s);
	if (g != want) { printf("   acct=%s sess=%s gave %d, wanted %d\n", a ? a : "(null)", s ? s : "(null)", g, want); bad = 1; }
}
int main(void)
{
	ck("anna", "anna", 1); ck("Anna", "anna", 1); ck("ANNA", "Anna", 1);      /* the page lower-cases, the session may not */
	ck("anna", "bob", 0); ck("anna", "ann", 0); ck("ann", "anna", 0);         /* another account, and near misses */
	ck("anna", "", 1); ck("anna", NULL, 1);                                  /* the sign-in screen: no session yet */
	ck(NULL, "anna", 1); ck("", "anna", 1);                                  /* a request that names none */
	ck("guest", "bob", 1); ck("shared", "bob", 1);                           /* nobody's, as before */
	return bad;
}
C
	gcc -O1 -w -I$W -o $W/t $W/t.c 2>$W/cc && $W/t; r=$?
	[ $r = 0 ] || cat $W/cc
	ok "2. an account is itself in any case; another is not; nothing signed in is the sign-in screen; guest and shared stay nobody's" $?
else echo "SKIP 2: no gcc"; fi
grep -q 'static int dlz_acct_mine(const char \*acct) { return acct_mine(acct); }' "$DLZ"
ok "3. the Downloads' own check (1.6.3 Part 10, item 1) is this function now, not a second copy of the rule" $?

# ---- every request that names an account asks it, after reading the name
# asks FILE "read the account" "the refusal it must contain" -- the guard has to come after the read and before the acting
asks() {
	f=$1; read=$2; msg=$3
	grep -qF -- "$msg" "$f" || { echo "   no guard: $msg (${f##*/})"; return 1; }
	lr=$(grep -nF -- "$read" "$f" | head -1 | cut -d: -f1); lg=$(grep -nF -- "$msg" "$f" | head -1 | cut -d: -f1)
	[ -n "$lr" ] && [ -n "$lg" ] && [ "$lg" -gt "$lr" ] || { echo "   the guard comes before the name is read (${f##*/})"; return 1; }
	grep -q 'acct_mine(' "$f" || { echo "   no acct_mine in ${f##*/}"; return 1; }
}
asks $HERE/../../$S/rudolfd-home.inc 'const char *a = qparam(r->query, "acct")' "another account's folder is not yours"
ok "4. the files of an account's encrypted folder (open, lock, read, write, every request there)" $?
asks $HERE/../../$S/rudolfd-desktop.inc 'if (!home_acct_ok(acct) || !strcmp(acct, "guest"))' "another account's websites' setting is not yours"
ok "5. an account's websites kept encrypted with it (read, and the password to turn it off)" $?
asks $HERE/../../$S/rudolfd-desktop.inc 'const char *a = qparam(r->query, "acct")' "another account's desktop is not yours"
ok "6. the desktop's own state: its app catalogue, its icons, its widgets, its wallpaper" $?
grep -c "another account's desktop is not yours" $HERE/../../$S/rudolfd-desktop.inc | grep -qx 5
ok "6b. all five of them, read and written (the catalogue, the icons, the widgets, the wallpaper)" $?
asks $HERE/../../$S/rudolfd-fido.inc 'const char *acct = qparam(r->query, "acct")' "another account's security keys are not yours"
ok "7. the security keys that open an account's files" $?
grep -q 'acct\[0\] = 0; }   /\* (1.6.3 Part 10, item 1.s rule: another account.s fingers are not listed)' $HERE/../../$S/rudolfd-fprint.inc \
	&& grep -q 'acct_mine(acct)' $HERE/../../$S/rudolfd-fprint.inc
ok "8. the fingerprints that open an account's files (another account's are not even listed)" $?
asks $HERE/../../$S/rudolfd-bring.inc 'const char *a = qparam(r->query, "acct")' "another account's files are not yours to bring in"
ok "9. the files brought in from an old computer, into an account" $?
grep -q '!dl_acct_ok(aq) || !acct_mine(aq)' "$SRC" && grep -q 'acct_mine(aq)' "$SRC"
ok "10. the disc images listed for an account's Downloads (install/images: another account's names are not even listed)" $?
grep -c "another account's Downloads is not yours" "$SRC" | grep -Eq '^(4|5)$'
ok "11. and Downloads itself, every request there (the four of Part 10, item 1, and the images' list)" $?
echo "$(( N - F ))/$N passed"; [ $F = 0 ] || { echo "FAILED $F"; exit 1; }
