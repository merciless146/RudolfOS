#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 10, item 1): Debian's services in Task Manager, without a Debian: the reader of what Debian says (rudolf-svchook.h)
# under AddressSanitizer and UBSan, and rudolfd's requests (rudolfd-debsvc.inc) through api() itself with a stand-in for rudolf-debian: who may
# stop a service, and that a name is never an option, a path or a command. The real thing in a real Debian: debsvc165_t.sh.
# Needs root (a private mount namespace for /run and /persist) and node.   sh debsvclist165_t.sh [HOW-MANY]
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DL_INNER" ] && exec env DL_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/debsvclist165.XXXXXX); N=0; F=0
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent; trap 'umount /persist 2>/dev/null; rm -rf "$T"' EXIT
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(printf '%s' "${3:-}" | head -c 800)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
gcc -g -O1 -w -fsanitize=address,undefined -fno-sanitize-recover=all -o "$T/l" "$HERE/fixtures/svclist.c" -lcrypto -ldl 2>"$T/cc" || { head -20 "$T/cc"; echo "FAIL build the reader"; exit 1; }
python3 - "$T" <<'P'
import sys; T = sys.argv[1]
open(T + '/good', 'wb').write('redis-server.service\tactive\trunning\t1790000000\t1\tAdvanced key-value store\na@b\\x2dc.timer\tactive\twaiting\t5\t0\t\u00dcbung \u65e5\nold.service\tinactive\tdead\t0\t0\t\n'.encode())
open(T + '/evil', 'wb').write(b'h.service\tactive\trunning\t-5\t7\t<img src=x onerror=alert(1)>"\\ \x1b[31m \xff\xc0\xaf \xed\xa0\x80 \xe2\x80\xaeevil \xc2\x85\n')
P
printf '%s\tactive\trunning\t1\t1\tx\n' '--now.service' '../../etc/x.service' 'a b.service' 'a;reboot.service' 'a.socket' '.service' "a'b.service" '<b>.service' '$(x).service' > "$T/bad"; printf 'a.service\tACTIVE\trunning\t1\t1\tx\na.service\tactive\t<b>\t1\t1\tx\na.service\tactive\trunning\t1\t1\n\n\t\t\t\t\t\n' >> "$T/bad"
o=$("$T/l" rows < "$T/good"); ok "1. the list as it is meant: three rows, with their words" "$(printf '%s' "$o" | python3 -c "
import json,sys; j=json.load(sys.stdin); print(1 if [x['unit'] for x in j]==['redis-server.service','a@b\\\\x2dc.timer','old.service'] and j[0]['enabled'] and j[0]['since']==1790000000 and j[1]['sub']=='waiting' and j[1]['desc']=='Übung 日' and not j[2]['enabled'] and not j[2]['own'] else 0)")" "$o"
o=$("$T/l" rows < "$T/bad"); ok "2. names that are an option, a path, two words, a command or another kind, and lines of another shape: none is shown" "$([ "$o" = '[]' ] && echo 1)" "$o"
o=$("$T/l" rows < "$T/evil"); ok "3. a description that would steer: whole JSON, its control characters, broken letters and turning marks each a ?" "$(printf '%s' "$o" | python3 -c "
import json,sys; j=json.load(sys.stdin); d=j[0]['desc']; print(1 if len(j)==1 and j[0]['since']==0 and not j[0]['enabled'] and d.startswith('<img src=x onerror=alert(1)>\"\\\\ ?[31m ') and all(c>=' ' and c not in '\u202e\x85' for c in d) else 0)")" "$o"
awk 'BEGIN{for(i=0;i<1000;i++) printf "s%d.service\tactive\trunning\t1\t0\tx\n", i}' > "$T/many"; n=$("$T/l" rows < "$T/many" | grep -o '"unit"' | wc -l); ok "4. a thousand services: 200 are shown" "$([ "$n" = 200 ] && echo 1)" "$n"
cat "$T/good" "$T/evil" > "$T/mix"; o=$("$T/l" fuzz 165 "${1:-200000}" < "$T/mix" 2>&1); r=$?; ok "5. broken lists: $(echo "$o" | tail -1 | head -c 60), nothing read or written out of bounds, each name one that is allowed" "$([ $r = 0 ] && echo 1)" "$o"
# ---- rudolfd's requests
cat > "$T/deb" <<S
#!/bin/sh
for a; do printf '[%s]' "\$a"; done >> $T/asked; echo >> $T/asked
case "\$1 \$3" in "services "*) echo '{"ok":true,"running":true,"services":[]}';; *slow.service) exit 2;; *no.service) echo 'it did not: <b>' >&2; exit 1;; esac
S
chmod 755 "$T/deb"; gcc -O1 -w -DDEBIAN_BIN="\"$T/deb\"" -o "$T/t" "$HERE/fixtures/freshapi.c" -lz 2>"$T/cc" || { cat "$T/cc"; echo "FAIL build rudolfd"; exit 1; }
node "$HERE/fixtures/deskls.js" "$T/ls.json" "$T/keys.json" || { echo "FAIL node"; exit 1; }
pw() { node -e "const k=require('$T/keys.json')['$1'];process.stdout.write(JSON.stringify({n:'$1',p:k.pw}))" > "$T/b"; }
t() { "$T/t" "$T/ls.json" "$@"; }; : > "$T/asked"; : > "$T/e"
o=$(t "GET debian/services"); ok "6. the list needs nobody, and is rudolf-debian's answer" "$(has "$o" 200 && has "$o" '"services":[]' && [ "$(cat "$T/asked")" = '[services]' ] && echo 1)" "$o"
: > "$T/asked"; o=$(t "POST debian/service?do=stop&unit=redis-server.service <$T/e"); ok "7. a service of Debian's root, stopped with the page's token alone: 403, the permission it needs is named, and rudolf-debian is not asked" "$(has "$o" 403 && has "$o" '"fresh":"debian/service"' && [ ! -s "$T/asked" ] && echo 1)" "$o $(cat "$T/asked")"
pw Bob; o=$(t "POST fresh/grant?for=debian/service <$T/b"); ok "8. ...a standard account's own password does not give it" "$(has "$o" 403 && has "$o" 'only an administrator' && echo 1)" "$o"
g() { pw Ann; t "POST fresh/grant?for=debian/service <$T/b" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
G=$(g); o=$(t "POST debian/service?do=stop&unit=redis-server.service <$T/e !$G" "POST debian/service?do=stop&unit=redis-server.service <$T/e !$G"); ok "9. ...an administrator's does, for one request: done, and the second is refused" "$([ "$(echo "$o" | grep -c ' 200 ')" = 1 ] && [ "$(echo "$o" | grep -c ' 403 ')" = 1 ] && [ "$(cat "$T/asked")" = '[service][stop][redis-server.service]' ] && echo 1)" "$o $(cat "$T/asked")"
: > "$T/asked"; o=$(t "POST debian/service-own?do=restart&unit=mine@1.service <$T/e"); ok "10. one of the person's own: nobody else is asked, and it is only ever asked for as theirs (--user)" "$(has "$o" 200 && [ "$(cat "$T/asked")" = '[service][restart][mine@1.service][--user]' ] && echo 1)" "$o $(cat "$T/asked")"
: > "$T/asked"; bad=; for q in 'do=stop&unit=--now' 'do=stop&unit=-H' 'do=stop&unit=../x.service' 'do=stop&unit=%2Fetc%2Fx.service' 'do=stop&unit=a%20b.service' 'do=stop&unit=a%0Ab.service' "do=stop&unit=a'b.service" 'do=stop&unit=a;b.service' 'do=stop&unit=$(x).service' 'do=stop&unit=' 'do=stop' 'do=enable&unit=a.service' 'do=&unit=a.service' "do=stop&unit=$(head -c 300 /dev/zero | tr '\0' a).service"; do o=$(t "POST debian/service-own?$q <$T/e"); has "$o" ' 400 ' || bad="$bad [$q: $o]"; done
ok "11. a name that is an option, a path, two words or a command, and another verb: refused before rudolf-debian" "$([ -z "$bad" ] && [ ! -s "$T/asked" ] && echo 1)" "$bad $(cat "$T/asked")"
o=$(t "POST debian/service-own?do=stop&unit=slow.service <$T/e" "POST debian/service-own?do=stop&unit=no.service <$T/e" "GET debian/service-own?do=stop&unit=a.service" "POST debian/services <$T/e" "POST debian/servicex <$T/e"); ok "12. still at it: busy; not done: 409 and why; a GET changes nothing" "$(has "$o" '"message":"busy"' && has "$o" ' 409 ' && has "$o" 'it did not: <b>' && [ "$(echo "$o" | grep -c ' 405 ')" = 1 ] && [ "$(echo "$o" | grep -c ' 400 ')" = 1 ] && [ "$(echo "$o" | grep -c ' 404 ')" = 1 ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ "$F" = 0 ]
