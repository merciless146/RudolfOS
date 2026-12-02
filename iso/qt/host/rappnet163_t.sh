#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 20, item 6): rudolfd's record of which .RAPP apps may use the internet (rapp/net,
# rudolfd-rappnet.inc), compiled from rudolfd.c itself (fixtures/rappnetapi.c), in a private mount namespace with its own /run
# and a /persist of its own: nobody signed in (and the guest) has no choices and cannot make one; an account allows, takes
# back and lists its own; the frame (www/lib/rapp-frame.html) is served closed (no connect-src, pictures only from data: and
# blob:, no frames, no forms) unless the account signed in now allowed that app, and then with https: and wss: only, without
# the file's own closed copy; another account's choice is never used; a name cannot add a line to the record.
# Needs root (a mount namespace) and zlib's headers.   sudo sh rappnet163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$RN_INNER" ] && exec env RN_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; F=$HERE/../../www/lib/rapp-frame.html; T=$(mktemp -d /tmp/rn163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; FL=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; FL=$((FL+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
not() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
P=$T/persist; mkdir -p $P/etc
gcc -O1 -w ${ZINC:+-I$ZINC} -DPERSIST="\"$P\"" -o $T/api $HERE/fixtures/rappnetapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf
A=$(printf 'org.rudolf.snake\nhtml' | sha256sum | cut -c1-64); B=$(printf 'other\nx' | sha256sum | cut -c1-64)
o=$($T/api get); p=$($T/api post allow "key=$A&name=Snake")
ok "1. nobody signed in: no choices, and none can be made (409)" "$(has "$o" '{"ok":true,"signedIn":false,"items":[]}')$(has "$p" '409')" "$o $p"
echo guest > /run/rudolf/home-session; o=$($T/api get); p=$($T/api post allow "key=$A")
ok "2. the guest: the same" "$(has "$o" '"signedIn":false')$(has "$p" '409')" "$o $p"
echo ann > /run/rudolf/home-session
o=$($T/api get); p=$($T/api post allow "key=ABC&name=x"); q=$($T/api post allow "key=$(echo $A | tr a-f A-F)"); g=$($T/api getwhat allow)
ok "3. an account: none yet; a key that is not 64 lower-case hex digits refused (400); allow only by POST (405)" "$(has "$o" '"signedIn":true,"items":[]')$(has "$p" '400')$(has "$q" '400')$(has "$g" '405')" "$o | $p | $q | $g"
ok "4. the closed frame: the file's own policy is rudolfd's closed one, word for word (RAPP_META), so the two cannot drift" "$(grep -q "$(sed -n 's/^#define RAPP_CSP_OFF "\(.*\)" \\$/\1/p' $SYS/rudolfd-rappnet.inc)" $F && echo 1)$(grep -c 'http-equiv="Content-Security-Policy"' $F | grep -qx 1 && echo 1)"
f=$($T/api frame $F "k=$A"); h=$(printf '%s' "$f" | sed -n '1,/^\r$/p'); b=$(printf '%s' "$f" | sed '1,/^\r$/d')
ok "5. not allowed: the frame served closed (sandboxed, connect-src 'none', pictures, media, fonts from data: and blob:, no frames, no forms) and its own copy kept" "$(has "$h" "Content-Security-Policy: sandbox allow-scripts allow-forms allow-modals; default-src 'none'")$(has "$h" "connect-src 'none'")$(has "$h" "img-src data: blob:;")$(has "$h" "frame-src 'none'")$(has "$h" "form-action 'none'")$(not "$h" 'https:')$(has "$b" "connect-src 'none'")" "$h"
p=$($T/api post allow "key=$A&name=Snake"); o=$($T/api get)
ok "6. allowed: kept, and listed with its name" "$(has "$p" '200')$(has "$o" "{\"key\":\"$A\",\"name\":\"Snake\",\"allow\":true,\"at\":")" "$p $o"
f=$($T/api frame $F "k=$A"); h=$(printf '%s' "$f" | sed -n '1,/^\r$/p'); b=$(printf '%s' "$f" | sed '1,/^\r$/d')
ok "7. its frame: https: and wss: only (no http:, so never rudolfd or the desktop's page), still sandboxed, no frames or forms; the closed copy left out" "$(has "$h" "connect-src https: wss:;")$(has "$h" "img-src data: blob: https:;")$(not "$h" 'http:')$(not "$h" "connect-src 'none'")$(has "$h" 'sandbox allow-scripts allow-forms allow-modals;')$(has "$h" "frame-src 'none'")$(has "$h" "form-action 'none'")$(not "$b" 'http-equiv="Content-Security-Policy"')$(has "$b" 'securitypolicyviolation')" "$h"
f=$($T/api frame $F "k=$B"); f2=$($T/api frame $F ""); f3=$($T/api frame $F "k=../$A")
ok "8. another app's key, none, or a bad one: closed" "$(has "$f" "connect-src 'none'")$(has "$f2" "connect-src 'none'")$(has "$f3" "connect-src 'none'")$(not "$f$f2$f3" 'connect-src https:')"
p=$($T/api post revoke "key=$A"); o=$($T/api get); f=$($T/api frame $F "k=$A")
ok "9. taken back: kept as not allowed (asked once), its name kept, and the frame closed again" "$(has "$p" '200')$(has "$o" '"name":"Snake","allow":false')$(has "$f" "connect-src 'none'")$(not "$f" 'connect-src https:')" "$o"
$T/api post allow "key=$A" >/dev/null; echo bob > /run/rudolf/home-session; o=$($T/api get); f=$($T/api frame $F "k=$A")
ok "10. another account: ann's choice is not bob's (none listed, the frame closed)" "$(has "$o" '"signedIn":true,"items":[]')$(has "$f" "connect-src 'none'")" "$o"
$T/api post revoke "key=$A&name=Mine" >/dev/null; echo ann > /run/rudolf/home-session; o=$($T/api get)
ok "11. ...and bob's is not ann's" "$(has "$o" '"name":"Snake","allow":true')$(not "$o" 'Mine')" "$o"
nm='Evil%09app%0Aff%09A%090%09x%22%3Cb%3E'; $T/api post allow "key=$B&name=$nm" >/dev/null; o=$($T/api get)
ok "12. a name with tabs, a line and markup: one line in the record (two apps), the name JSON-escaped" "$([ "$(wc -l < $P/etc/appnet/ann)" = 2 ] && echo 1)$(has "$o" '"name":"Evil app ')$(has "$o" 'x\"<b>')$(awk -F'\t' 'NF!=4{b=1} END{print b?0:1}' $P/etc/appnet/ann)" "$o $(cat -A $P/etc/appnet/ann)"
ok "13. kept as root's own: the folder 0700, the file 0600" "$([ "$(stat -c %a $P/etc/appnet)" = 700 ] && echo 1)$([ "$(stat -c %a $P/etc/appnet/ann)" = 600 ] && echo 1)"
ok "14. read in the source: the account is the one signed in (HOME_SESSION), never one the request names; the frame's policy only by rudolfd" "$(grep -q 'qparam(r->query, "acct")' $SYS/rudolfd-rappnet.inc || echo 1)$(grep -q 'slurp(HOME_SESSION' $SYS/rudolfd-rappnet.inc && echo 1)$(grep -q 'PATH_ENDS("/lib/rapp-frame.html")) { rapp_frame_serve' $SYS/rudolfd.c && echo 1)"
echo "$((N-FL))/$N passed"; [ $FL = 0 ]
