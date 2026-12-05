#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-04 19:41 CST: fifteen of the Linux apps' requests waited half an hour for the desktop, then were
# handed over at once and opened fifteen Oracle windows): rudolfd's portal/poll (compiled from rudolfd.c: fixtures/portalold.c) in a
# mount namespace of its own (/run/rudolf, /persist):
#   1. a request of the last 5 minutes is listed, as before
#   2. one older than 5 minutes is not: answered as cancelled ({"response":1}, for its own Linux user, as an answer is), its request gone
#   3. said once in the health log; a program's message that it did not start (lxfail-, nobody's answer) is left as it was
# Needs root (unshare), gcc.   sh portalold163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$PO163_INNER" ] && exec env PO163_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
gcc -O2 -w -o $T/t $HERE/fixtures/portalold.c -lz -lcrypto 2>$T/cc || gcc -O2 -w -o $T/t $HERE/fixtures/portalold.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mkdir -p /run/rudolf /persist; mount -t tmpfs none /run/rudolf; mount -t tmpfs none /persist; mkdir -p /run/rudolf/portal/req /run/rudolf/portal/resp /persist/var/log; touch /run/rudolf/persistent
R=/run/rudolf/portal
echo '{"kind":"uri","uri":"https://example.org/"}' > $R/req/2651-1.json; touch -d '-31 minutes' $R/req/2651-1.json; chown 1002:1002 $R/req/2651-1.json
echo '{"kind":"open","title":"Choose"}' > $R/req/2651-3.json; touch -d '-6 minutes' $R/req/2651-3.json
echo '{"kind":"uri","uri":"https://example.com/"}' > $R/req/2651-5.json
echo '{"kind":"lxfail","name":"x"}' > $R/req/lxfail-1.json; touch -d '-40 minutes' $R/req/lxfail-1.json
o=$($T/t)
ok "1. a request of the last 5 minutes is listed" "$(echo "$o" | grep -q '"id":"2651-5"' && echo 1)" "$o"
ok "2. older than 5 minutes: not listed, answered as cancelled (for its own Linux user), its request gone" "$(! echo "$o" | grep -q '2651-1\|2651-3' && [ "$(cat $R/resp/2651-1.json)" = '{"response":1}' ] && [ "$(cat $R/resp/2651-3.json)" = '{"response":1}' ] && [ "$(stat -c %u $R/resp/2651-1.json)" = 1002 ] && [ ! -e $R/req/2651-1.json ] && [ ! -e $R/req/2651-3.json ] && echo 1)" "$o / $(ls -ln $R/resp $R/req)"
ok "3. said in the health log (2 of them); a program's message that it did not start is left as it was" "$(grep -q '2 of the Linux apps' /persist/var/log/health.log && [ -e $R/req/lxfail-1.json ] && echo "$o" | grep -q lxfail-1 && echo 1)" "$(cat /persist/var/log/health.log 2>&1) / $o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
