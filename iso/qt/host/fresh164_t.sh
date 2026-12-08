#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 12): a fresh confirmation for the requests that reach the system (rudolfd-fresh.inc). Each request on
# the list is refused without an administrator's one-time permission for it, accepted with one, refused with another request's or
# an expired one; the switch's off refused without the prompt; the requests that carry an administrator's (or the account's own)
# password in their body as before. Through api() itself (fixtures/freshapi.c: rudolfd.c, each request a process of its own),
# accounts made as the page makes them (fixtures/deskls.js: Ann an administrator, Bob a standard account).
# Needs root (a private mount namespace for /run and /persist) and node.   sh fresh164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FR164_INNER" ] && exec env FR164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/fresh164.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
trap 'umount /persist 2>/dev/null; rm -rf $T' EXIT
mkdir -p $T/root
printf '#!/bin/sh\necho "$*" >> %s/updates.log\n[ "$1 $2" = "developer on" ] && echo "Developer mode is on." || echo "Developer mode is off."\n' $T > $T/root/updates
printf '#!/bin/sh\necho "$*" >> %s/rpk.log\necho "key added"\n' $T > $T/rpk; chmod 755 $T/root/updates $T/rpk
for L in 3 60; do gcc -O2 -w -DFRESH_TTL=$L -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/rpk\"" -DRU_BIN="\"$T/rpk\"" -o $T/t$L $HERE/fixtures/freshapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }; done; cp $T/t3 $T/t
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
APW=$(node -e "console.log(require('$T/keys.json').Ann.pw)"); BPW=$(node -e "console.log(require('$T/keys.json').Bob.pw)")
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { $T/t $T/ls.json "$@"; }
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }
grant() { body "$2" "$3"; t "POST fresh/grant?for=$1 <$T/b" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
H=/persist/var/log/health.log; FR=/persist/.factory-reset
: > $T/e

o=$(t "GET fresh/switch"); ok "1. the switch: on by default (no file)" "$(has "$o" '200')$(has "$o" '"on":true')" "$o"
o=$(t "POST factory-reset <$T/e")
ok "2. a request on the list with no permission (factory-reset): 403, the request's name and what it does said, nothing done" "$(has "$o" '403')$(has "$o" '"fresh":"factory-reset"')$(has "$o" '"why":"Erase all saved data')$([ ! -e $FR ] && echo 1)" "$o"
o=$(t "POST fresh/grant?for=factory-reset <$T/e"); ok "3. a permission asked for with no password: refused" "$(has "$o" '403')$(has "$o" '"ok":false')" "$o"
body Bob "$BPW"; o=$(t "POST fresh/grant?for=factory-reset <$T/b"); ok "4. ...by a standard account with its own right password: refused" "$(has "$o" '403')$(has "$o" 'only an administrator')" "$o"
body Ann wrong; o=$(t "POST fresh/grant?for=factory-reset <$T/b"); ok "5. ...an administrator with a wrong password: refused (counted as the sign-in counts)" "$(has "$o" '403')$(has "$o" 'Wrong password')" "$o"
body Ann "$APW"; o=$(t "POST fresh/grant?for=power <$T/b"); ok "6. ...for a request that is not on the list: 400" "$(has "$o" '400')" "$o"
o=$(t "GET fresh/grant?for=factory-reset"); ok "7. ...with GET: 405" "$(has "$o" '405')" "$o"
G=$(grant factory-reset Ann "$APW")
ok "8. an administrator with the password: a one-time permission (64 hex characters), said in the health log" "$([ ${#G} = 64 ] && echo 1)$(grep -q 'Erase all saved data on this computer (factory reset): allowed by Ann' $H && echo 1)" "$G $(tail -2 $H)"
ok "9. ...kept root-only, under the SHA-256 of the permission: the permission itself is written nowhere" "$([ "$(stat -c %a /run/rudolf/fresh)" = 700 ] && echo 1)$([ "$(ls /run/rudolf/fresh | wc -l)" = 1 ] && echo 1)$(! grep -rq "$G" /run/rudolf /persist && echo 1)$(! grep -q "$APW" $H && echo 1)" "$(ls -la /run/rudolf/fresh)"
o=$(t "POST factory-reset <$T/e !$G"); ok "10. factory-reset with it: done (200, the reset marked)" "$(has "$o" '200')$([ -e $FR ] && echo 1)" "$o"
rm -f $FR; o=$(t "POST factory-reset <$T/e !$G"); ok "11. ...the same permission again: refused (one request only), nothing done" "$(has "$o" '403')$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1)" "$o"
G2=$(grant sys/rollback Ann "$APW"); o=$(t "POST factory-reset <$T/e !$G2")
ok "12. a permission given for another request (sys/rollback) used for factory-reset: refused, nothing done, said in the health log" "$(has "$o" '403')$([ ! -e $FR ] && echo 1)$(grep -q 'was given for another request' $H && echo 1)" "$o"
o=$(t "POST sys/rollback <$T/e !$G2"); ok "13. ...and it is used up by that: its own request refused with it too" "$(has "$o" '403')$(has "$o" '"fresh":"sys/rollback"')" "$o"
G3=$(grant factory-reset Ann "$APW"); timeout 4 tail -f /dev/null
o=$(t "POST factory-reset <$T/e !$G3"); ok "14. an expired permission (this build's lasts 3 s; rudolfd's, 2 minutes): refused, the page told to ask again" "$(has "$o" '403')$(has "$o" 'ended')$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1)" "$o"
o=$(t "POST factory-reset <$T/e !0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"; t "POST factory-reset <$T/e !../../etc/passwd")
ok "15. a made-up permission, and one that is not hex: refused" "$([ "$(echo "$o" | grep -c '403')" = 2 ] && echo 1)$([ ! -e $FR ] && echo 1)" "$o"
o=$(t "GET factory-reset"); ok "16. a GET is never asked about (factory-reset's GET: its own 400 \"use POST\")" "$(has "$o" '400')$(has "$o" 'use POST')" "$o"
o=$(t "POST ping <$T/e"; t "POST heartbeat <$T/e"); ok "17. requests not on the list: answered as before" "$([ "$(echo "$o" | grep -c '200')" = 2 ] && echo 1)" "$o"
# the requests that carry an administrator's name and password in their body (Developer mode, a package key)
K=UqTqXIW8vtITjwoMix+MkFVZ0GAee9+kOS1WBIs/3mo=; KQ=$(node -e "console.log(encodeURIComponent('$K'))")
o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/e")
ok "18. Developer mode on with nothing: refused before its own code (403 with fresh), nothing asked of root" "$(has "$o" '403')$(has "$o" '"fresh":"sys/developer"')$([ ! -e $T/updates.log ] && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/b")
ok "19. ...with an administrator's name and password in its body (as since 1.6.3): done, no separate permission needed" "$(has "$o" '200')$(grep -qx "developer on $K https://dev.example/rudolf" $T/updates.log && echo 1)" "$o"
body Ann wrong; o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/b")
ok "20. ...a wrong one: refused (403), root not asked again" "$(has "$o" '403')$([ "$(grep -c 'developer on' $T/updates.log)" = 1 ] && echo 1)" "$o"
o=$(t "POST sys/developer?on=0 <$T/e"); ok "21. Developer mode off: not on the list (needs nothing, as before)" "$(has "$o" '200')$(grep -qx 'developer off' $T/updates.log && echo 1)" "$o"
o=$(t "POST pkg/key?v=$KQ <$T/e"); ok "22. trusting a package key with nothing: refused before rpk" "$(has "$o" '"fresh":"pkg/key"')$([ ! -e $T/rpk.log ] && echo 1)" "$o"
GP=$(grant pkg/key Ann "$APW"); o=$(t "POST pkg/key?v=$KQ <$T/e !$GP")
ok "23. ...with a permission for it only: let through to its own code, which still wants the password in its body (as since 1.6.3)" "$(has "$o" '403')$([ "$(has "$o" '"fresh"')" = 0 ] && echo 1)$([ ! -e $T/rpk.log ] && echo 1)" "$o"
# what the query decides
o=$(t "POST devlink/allow?on=0 <$T/e"); ok "24. the development link disallowed (on=0): not on the list" "$([ "$(has "$o" '"fresh"')" = 0 ] && echo 1)" "$o"
o=$(t "POST devlink/allow?on=1 <$T/e"; t "POST devlink/change?on=1 <$T/e"; t "POST devlink/on?repo=a/b <$T/e"; t "POST sys/beta?on=1 <$T/e")
ok "25. allowed, allowed to change, switched on, beta versions on: each refused without it" "$([ "$(echo "$o" | grep -c '"fresh"')" = 4 ] && echo 1)" "$o"
# the account's own password (its security keys, a new file key): its own code checks it
body Bob "$BPW"; o=$(t "POST desktop/keys/add <$T/b"; t "POST home/rekey?acct=uBobC3d4 <$T/b")
ok "26. a security key added, a new file key, with the account's own name and password: past the question, to their own code" "$([ "$(echo "$o" | grep -c '"fresh"')" = 0 ] && echo 1)" "$o"
o=$(t "POST desktop/keys/add <$T/e"; t "POST desktop/keys/remove <$T/e"; t "POST home/rekey?acct=uBobC3d4 <$T/e")
ok "27. ...without them: refused (fresh)" "$([ "$(echo "$o" | grep -c '"fresh"')" = 3 ] && echo 1)" "$o"
o=$(t "POST secureboot/prepare <$T/e"; t "POST secureboot/cancel <$T/e"; t "POST install?disk=sdb&confirm=sdb <$T/e"; t "POST mkstick?disk=sdb&confirm=sdb <$T/e"; t "POST bootmenu/set?default=x.conf <$T/e"; t "POST update <$T/e"; t "POST rollback <$T/e"; t "POST sys/set?k=auto&v=0 <$T/e"; t "POST keepfiles <$T/e"; t "POST bootfiles?image=/home/rudolf/x.iso <$T/e")
ok "28. Secure Boot, installing, a stick, the boot menu, the page's update and roll back, update settings, keep files, boot files: each refused without it" "$([ "$(echo "$o" | grep -c '"fresh"')" = 10 ] && echo 1)" "$o"
# the native apps' prompt: desktop/admin with "for"
printf 'uAnnA1b2\nAnn\nadmin\n' > /run/rudolf/native-session; chmod 600 /run/rudolf/native-session
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1],why:'x',for:'factory-reset'}))" "$APW" > $T/b; o=$(t "POST desktop/admin <$T/b")
GN=$(echo "$o" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p')
ok "29. the native apps' prompt (desktop/admin with \"for\"): allowed, with a permission for that request" "$(has "$o" '200')$([ ${#GN} = 64 ] && echo 1)" "$o"
o=$(t "POST factory-reset <$T/e !$GN"); ok "30. ...which factory-reset takes" "$(has "$o" '200')$([ -e $FR ] && echo 1)" "$o"; rm -f $FR
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1],why:'x'}))" "$APW" > $T/b; o=$(t "POST desktop/admin <$T/b")
ok "31. ...without \"for\": allowed, as before (no permission given)" "$(has "$o" '200')$([ "$(has "$o" '"grant"')" = 0 ] && echo 1)" "$o"
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:'wrong',why:'x',for:'factory-reset'}))" > $T/b; o=$(t "POST desktop/admin <$T/b")
ok "32. ...a wrong password with \"for\": refused, no permission" "$(has "$o" '403')$([ "$(has "$o" '"grant"')" = 0 ] && echo 1)" "$o"
# the switch
o=$(t "POST fresh/switch?on=0 <$T/e"); ok "33. the switch off with nothing: refused (it is on the list), still on" "$(has "$o" '"fresh":"fresh/switch"')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1)" "$o"
GS=$(grant factory-reset Ann "$APW"); o=$(t "POST fresh/switch?on=0 <$T/e !$GS"); ok "34. ...with another request's permission: refused" "$(has "$o" '403')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1)" "$o"
GS=$(grant fresh/switch Ann "$APW"); o=$(t "POST fresh/switch?on=0 <$T/e !$GS")
ok "35. ...with its own: off, said in the health log with who" "$(has "$o" '200')$(grep -qx off /persist/etc/rudolf-fresh && echo 1)$(grep -q 'Ask again before system changes was turned off by Ann' $H && echo 1)" "$o"
o=$(t "GET fresh/switch"; t "POST factory-reset <$T/e"); ok "36. off: the requests behave as in 1.6.3 (factory-reset with nothing: done)" "$(has "$o" '"on":false')$(has "$o" '200 OK|{"ok":true,"message":"all saved')$([ -e $FR ] && echo 1)" "$o"; rm -f $FR
o=$(t "POST fresh/switch?on=1 <$T/e"; t "GET fresh/switch"); ok "37. on again: needs nothing" "$(has "$o" '"on":true')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1)$(grep -q 'Ask again before system changes was turned on' $H && echo 1)" "$o"
o=$(t "POST factory-reset <$T/e"); ok "38. ...and asked again" "$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1)" "$o"
# a limit on how many wait at once (permissions that last a minute here)
rm -rf /run/rudolf/fresh; cp $T/t60 $T/t; i=0; while [ $i -lt 16 ]; do grant install Ann "$APW" > /dev/null; i=$((i+1)); done
body Ann "$APW"; o=$(t "POST fresh/grant?for=install <$T/b"); ok "39. at most 16 permissions waiting at once (the 17th refused)" "$(has "$o" '500')$([ "$(ls /run/rudolf/fresh | wc -l)" = 16 ] && echo 1)" "$o"
for f in /run/rudolf/fresh/*; do echo "install 1 Ann" > $f; done   # (all of them ended long ago)
o=$(t "POST fresh/grant?for=install <$T/b"); ok "40. ...the ended ones cleared when the next is asked for" "$(has "$o" '200')$([ "$(ls /run/rudolf/fresh | wc -l)" = 1 ] && echo 1)" "$o"
echo "fresh164: $((N-F))/$N passed"; [ $F = 0 ]
