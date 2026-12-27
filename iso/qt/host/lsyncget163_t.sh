#!/bin/sh
# 1.6.3 (the owner's ThinkPad, 2026-12-04: the native Settings "could not read" the account's settings, HTTP 400, and on the release before
# saved its one change over all of them): rudolfd's GET lsync?key=K (one value of the page's storage copy, 1.6.0 Part 12, asked by the
# native Settings, the native shell's quick settings and title bars, Oracle's pages) was below api()'s "use POST" line since it was added.
# rudolfd's own api() (fixtures/lsyncget.c), in a mount namespace of its own (/home/rudolf a tmpfs with a storage copy):
#   1. GET lsync?key=bd95set:ID: the account's settings (not 400 "use POST")
#   2. a key that is not there: null, 200 (the native Settings then takes the last settings, as the page does)
#   3. the accounts' record (bd95user: password hashes, sealed keys) and the password vault: refused (403), as desktop/accounts gives no hash
#   4. lsync without a key: 400 ("key"), never the whole copy
#   5. (1.6.4 Part 25) a part setting or deleting one of the page's own keys (__rudolf_ls_*): refused, the copy unchanged
#   6. ...a value that only mentions them: kept
#   7. (1.6.5) 8 parts sent at the same moment, 6 times: no key lost
#   8. (1.6.5 Part 11) GET desktop/settings: the compositor's setting reaches the native shell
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
# 1.6.4 (docs/plan-1.6.4.md Part 25): the page's own keys (__rudolf_ls_gen, the marks __rudolf_ls_d:KEY of changes not yet sent) are never
# kept in the copy: a part naming one, set or deleted, is refused, and the copy is unchanged; a value that only mentions them is kept
c0=$(cat /home/rudolf/.rudolf-ls.json)
a=$($T/t POST '' '{"gen":8,"part":1,"set":{"__rudolf_ls_d:bd95note":"t1","bd95note":"x"},"del":[]}'); b=$($T/t POST '' '{"gen":8,"part":1,"set":{},"del":["__rudolf_ls_gen"]}')
ok "5. a part setting or deleting one of the page's own keys: refused (400), the copy unchanged" "$(echo "$a" | grep -q '^HTTP/1.[01] 400' && echo "$b" | grep -q '^HTTP/1.[01] 400' && [ "$(cat /home/rudolf/.rudolf-ls.json)" = "$c0" ] && echo 1)" "$a / $b"
o=$($T/t POST '' '{"gen":8,"part":1,"set":{"bd95note":"about __rudolf_ls_d: marks"},"del":[]}')
ok "6. a part whose value only mentions them: kept (200)" "$(echo "$o" | grep -q '^HTTP/1.[01] 200' && grep -q 'about __rudolf_ls_d: marks' /home/rudolf/.rudolf-ls.json && ! grep -q '"__rudolf_ls_' /home/rudolf/.rudolf-ls.json && echo 1)" "$o"
# 1.6.5 (docs/plan-1.6.5.md Part 16, item 8: lsrace164_t.js 5 and 6 failing now and then on GitHub): rudolfd itself loses nothing when
# windows send at the same moment. Each request is a process of its own; 8 of them started together, each with 25 keys of its own, 6
# rounds: every key of every round in the copy, the copy always whole JSON, no temporary file left (lsync_merge reads and writes under
# its lock). (The loss was the test's stand-in rudolfd, same_rd.py; its own check: iso/qt/native/lsrd165_t.py.)
miss=""; for rnd in 1 2 3 4 5 6; do
  for w in 1 2 3 4 5 6 7 8; do b=$(python3 -c "import json,sys; print(json.dumps({'gen':9,'part':1,'set':{'cc%s:%s:%d' % (sys.argv[1], sys.argv[2], i): 'v%d' % i for i in range(25)},'del':[]}))" $rnd $w); LSG_SLOW=1 $T/t POST '' "$b" > $T/cc.$rnd.$w & done; wait
  m=$(python3 -c "
import json,sys; d=json.load(open('/home/rudolf/.rudolf-ls.json'))['data']
print(sum(1 for w in range(1,9) for i in range(25) if d.get('cc%s:%d:%d' % (sys.argv[1], w, i)) != 'v%d' % i))" $rnd 2>&1)
  [ "$m" = 0 ] || miss="$miss round $rnd: $m missing;"
done
ok "7. 8 windows sending 25 keys each at the same moment, 6 rounds: all 1200 keys kept, the copy whole, no temporary file left" "$([ -z "$miss" ] && ! ls /home/rudolf/.rudolf-ls.json.tmp >/dev/null 2>&1 && ! grep -L '200' $T/cc.* | grep -q . && echo 1)" "$miss $(grep -L 200 $T/cc.* | head -2 | xargs cat 2>/dev/null)"
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4): GET desktop/settings gives the native shell the account's "Use the desktop's compositor" as Settings
# saved it, and nothing when it was never chosen (its keys are a list: one not in it never reaches the shell)
printf 'umx6abc\nann\nadmin\n' > /run/rudolf/native-session; m=""; for v in '"compos":true,' '"compos":false,' ''; do python3 -c "import json,sys; json.dump({'gen':7,'data':{'bd95set:umx6abc':'{'+sys.argv[1]+'\"tb\":\"top\",\"nobodys\":1}'}}, open('/home/rudolf/.rudolf-ls.json','w'))" "$v"
  m="$m|$(LSG_PATH=/api/desktop/settings $T/t GET '' | sed 's/.*"s":\({[^}]*}\).*/\1/')"; done
ok "8. GET desktop/settings: compos as it was saved, not there when never chosen, and no key that is not in the list" "$([ "$m" = '|{"tb":"top","compos":true}|{"tb":"top","compos":false}|{"tb":"top"}' ] && echo 1)" "$m"
echo "$((N-F))/$N passed"; [ $F = 0 ]
