#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-04: the native Settings "could not read" the account's settings, HTTP 400, and on the release before
# saved its one change over all of them): rudolfd's GET lsync?key=K (one value of the page's storage copy, 1.6.0 Part 12, asked by the
# native Settings, the native shell's quick settings and title bars, Oracle's pages) was below api()'s "use POST" line since it was added.
# rudolfd's own api() (fixtures/lsyncget.c), in a mount namespace of its own (/home/rudolf a tmpfs with a storage copy):
#   1. GET lsync?key=bd95set:ID: the account's settings (not 400 "use POST")
#   2. a key that is not there: null, 200 (the native Settings then takes the last settings, as the page does)
#   3. the accounts' record (bd95user: password hashes, sealed keys) and the password vault: refused (403), as desktop/accounts gives no hash
#   4. lsync without a key: 400 ("key"), never the whole copy
# Needs root (unshare), gcc.   sh lsyncget163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$LSG163_INNER" ] && exec env LSG163_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 500)"; F=$((F+1)); fi; }
gcc -O2 -w -o $T/t $HERE/fixtures/lsyncget.c -lz -lcrypto 2>$T/cc || gcc -O2 -w -o $T/t $HERE/fixtures/lsyncget.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mkdir -p /home /run/rudolf /persist; mount -t tmpfs none /home; mount -t tmpfs none /run/rudolf; mount -t tmpfs none /persist; mkdir -p /home/rudolf
python3 -c "import json; json.dump({'gen':7,'data':{'bd95set:umx6abc':json.dumps({'tz':'America/Chicago','bg':'#123456'}),'bd95user':json.dumps({'accts':[{'n':'john','p':'p2\$salt\$hash'}]}),'bd95vault':'{\"x\":1}'}}, open('/home/rudolf/.rudolf-ls.json','w'))"
o=$($T/t GET 'key=bd95set%3Aumx6abc')
ok "1. GET lsync?key=bd95set:ID: the account's settings" "$(echo "$o" | grep -q '^HTTP/1.[01] 200' && echo "$o" | grep -q 'America/Chicago' && echo 1)" "$o"
o=$($T/t GET 'key=bd95set%3Anobody')
ok "2. a key that is not there: null, 200" "$(echo "$o" | grep -q '^HTTP/1.[01] 200' && echo "$o" | grep -q '"v":null' && echo 1)" "$o"
a=$($T/t GET 'key=bd95user'); b=$($T/t GET 'key=bd95vault')
ok "3. the accounts' record and the password vault: refused (403), no hash given" "$(echo "$a" | grep -q '^HTTP/1.[01] 403' && echo "$b" | grep -q '^HTTP/1.[01] 403' && ! echo "$a$b" | grep -q 'p2\$' && echo 1)" "$a / $b"
o=$($T/t GET '' )
ok "4. lsync without a key: 400 (key), not the copy" "$(echo "$o" | grep -q '^HTTP/1.[01] 400' && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
