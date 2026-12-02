#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 20, item 7): rudolfd's saved web pages (rudolfd-saved.inc), compiled from rudolfd.c itself
# (fixtures/savedapi.c), in a private mount namespace with its own /run: a page's folder made (an unguessable id), its files kept
# (lower case, names checked, never "..", never a name starting with ".", never over the limits), served back from /sp/ID/ with
# the sandbox (no allow-same-origin) and a policy that loads only its own folder and https:; nothing above its folder, no link
# followed (a link put there by hand is not served), another account's page neither served nor changed, the oldest folders
# removed past four, a page dropped; and, read in rudolfd.c, /sp/ is the desktop's only (the peer check) and runs narrow.
# Needs root (a mount namespace) and zlib's headers.   sudo sh savedpage163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$SP_INNER" ] && exec env SP_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/sp163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; FL=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; FL=$((FL+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
not() { case "$1" in *"$2"*) echo 0;; *) echo 1;; esac; }
gcc -O1 -w ${ZINC:+-I$ZINC} -o $T/api $HERE/fixtures/savedapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf; echo ann > /run/rudolf/home-session
id1() { printf '%s' "$1" | sed -n 's/.*"id":"\([0-9a-f]*\)".*/\1/p'; }
o=$($T/api new); I=$(id1 "$o")
ok "1. a page's folder: an id of 32 hex digits, its address /sp/ID/, root's only (0700)" "$(has "$o" '200')$([ ${#I} = 32 ] && echo 1)$(has "$o" "\"url\":\"/sp/$I/\"")$([ "$(stat -c %a /run/rudolf/sp/$I)" = 700 ] && echo 1)" "$o"
printf '<!doctype html><title>Saved</title><script src="page_files/app.js"></script>' > $T/p.html; printf 'document.title="ran"' > $T/a.js; printf 'secret' > $T/s.txt
a=$($T/api put $I PAGE.HTML $T/p.html); b=$($T/api put $I Page_Files/App.JS $T/a.js); c=$($T/api put $I page.html $T/p.html)
ok "2. its files kept, in lower case (C: ignores case); the same name twice refused (409)" "$(has "$a" '200')$(has "$b" '200')$(has "$c" '409')$([ -f /run/rudolf/sp/$I/page_files/app.js ] && echo 1)" "$a $b $c"
r=""; for p in ../x .acct a/../b /etc/passwd 'a//b' '' "x$(printf '\t')y" 'a/b/c/d/e/f/g/h.js' 'a/.hidden' 'é.txt'; do r="$r$(has "$($T/api put $I "$p" $T/s.txt)" '400')"; done
ok "3. a name that is not the folder's refused (400): .., a dot name, an absolute one, empty parts, a tab, too deep, not plain letters" "$r" "$r"
f=$($T/api serve /sp/$I/page.html); h=$(printf '%s' "$f" | sed -n '1,/^\r$/p'); bd=$(printf '%s' "$f" | sed '1,/^\r$/d')
ok "4. served back: text/html, with the sandbox (scripts only, no allow-same-origin)" "$(has "$h" '200 OK')$(has "$h" 'Content-Type: text/html')$(has "$h" 'Content-Security-Policy: sandbox allow-scripts;')$(not "$h" 'allow-same-origin')$(has "$bd" 'page_files/app.js')" "$h"
ok "5. ...its policy: only its own folder (this address and path) and https:/wss:, never http: (rudolfd, the desktop, another page)" "$(has "$h" "default-src http://127.0.0.1:8080/sp/$I/ http://localhost:8080/sp/$I/ https: data: blob:")$(has "$h" "connect-src http://127.0.0.1:8080/sp/$I/ http://localhost:8080/sp/$I/ https: wss:;")$(not "$h" ' http: ')$(not "$h" "'self'")$(has "$h" "object-src 'none'")" "$h"
g=$($T/api serve /sp/$I/PAGE_FILES/APP.JS); g2=$($T/api serve /sp/$I/page_files/app%2ejs)
ok "6. a file beside it, by any case and escaped: its bytes" "$(has "$g" 'document.title="ran"')$(has "$g" 'text/javascript')$(has "$g2" 'document.title="ran"')" "$g"
r=""; for p in /sp/$I/../x /sp/$I/%2e%2e/x /sp/$I/.acct /sp/$I/.used /sp/$I/ /sp/$I /sp/zz/page.html /sp/$I/page_files /sp/$I/nothing.html; do r="$r$(has "$($T/api serve "$p")" '200 OK' | tr 01 10)"; done
ok "7. nothing above its folder, nothing of rudolfd's own (.acct, .used), no folder listed, no other id" "$r" "$r"
mkdir -p /run/rudolf/sp/$I/lnk; ln -s /etc/passwd /run/rudolf/sp/$I/pw.txt; ln -s /etc /run/rudolf/sp/$I/etcdir; echo x > $T/x
p1=$($T/api serve /sp/$I/pw.txt); p2=$($T/api serve /sp/$I/etcdir/passwd); p3=$($T/api put $I etcdir/new.txt $T/x); p4=$($T/api put $I pw.txt $T/x)
ok "8. no link followed, served or written through (links put there by hand)" "$(not "$p1$p2" 'root:')$(not "$p1" '200 OK')$(not "$p2" '200 OK')$(not "$p3" '200')$(not "$p4" '"ok":true')$([ ! -e /etc/new.txt ] && echo 1)" "$p1 | $p2 | $p3 | $p4"
echo bob > /run/rudolf/home-session; s=$($T/api serve /sp/$I/page.html); w=$($T/api put $I more.txt $T/x); d=$($T/api drop $I)
ok "9. another account: ann's page neither served nor changed nor dropped" "$(has "$s" '404')$(has "$w" '403')$(has "$d" '403')$([ -d /run/rudolf/sp/$I ] && echo 1)" "$s $w $d"
echo ann > /run/rudolf/home-session
head -c 25200000 /dev/zero > $T/big; big=$($T/api put $I big.bin $T/big)
ok "10. past the folder's limit (24 MB): refused (413)" "$(has "$big" '413')" "$big"
J=$(id1 "$($T/api new)"); touch -d '2 minutes ago' /run/rudolf/sp/$I; for k in 1 2 3; do $T/api new >/dev/null; touch -d "$k seconds ago" /run/rudolf/sp/* 2>/dev/null; done
ok "11. at most four pages' folders: the oldest removed first" "$([ "$(ls /run/rudolf/sp | wc -l)" -le 4 ] && echo 1)$([ ! -d /run/rudolf/sp/$I ] && echo 1)" "$(ls /run/rudolf/sp)"
K=$(id1 "$($T/api new)"); d=$($T/api drop $K)
ok "12. a page dropped: its folder gone" "$(has "$d" '200')$([ ! -d /run/rudolf/sp/$K ] && echo 1)" "$d"
g=$($T/api get new)
ok "13. only POST makes or changes one (405)" "$(has "$g" '405')" "$g"
ok "14. read in rudolfd.c: /sp/ is the desktop's only (the peer check), and runs narrow with the check done first" "$(grep -q 'if (!strncmp(r.path, "/sp/", 4)) { int pd = peer_desktop(fd); if (!pd) { peer_refused' $SYS/rudolfd.c && echo 1)$(grep -q '!strncmp(path, "/sp/", 4)) { peer_desktop(fd)' $SYS/rudolfd-confine.inc && echo 1)"
echo "$((N-FL))/$N passed"; [ $FL = 0 ]
