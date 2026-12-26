#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 12): a fresh confirmation for the requests that reach the system (rudolfd-fresh.inc). Each request on
# the list is refused without an administrator's one-time permission for it, accepted with one, refused with another request's or
# an expired one; the switch's off refused without the prompt; the requests that carry an administrator's (or the account's own)
# password in their body as before. Through api() itself (fixtures/freshapi.c: rudolfd.c, each request a process of its own),
# accounts made as the page makes them (fixtures/deskls.js: Ann an administrator, Bob a standard account).
# Step 2 (41 and on): the accounts' record in rudolfd's storage copy (lsync), each change kept only with the permission it needs.
# 1.6.5 (73 and on): a new password of at least 8 characters, measured by rudolfd; accounts with a shorter one as before.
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
ok "2. a request on the list with no permission (factory-reset): 403, the request's name and what it does said, nothing done" "$(has "$o" '403')$(has "$o" '"fresh":"factory-reset"')$(has "$o" '"why":"Erase all saved data')$([ ! -e $FR ] && echo 1 || echo 0)" "$o"
o=$(t "POST fresh/grant?for=factory-reset <$T/e"); ok "3. a permission asked for with no password: refused" "$(has "$o" '403')$(has "$o" '"ok":false')" "$o"
body Bob "$BPW"; o=$(t "POST fresh/grant?for=factory-reset <$T/b"); ok "4. ...by a standard account with its own right password: refused" "$(has "$o" '403')$(has "$o" 'only an administrator')" "$o"
body Ann wrong; o=$(t "POST fresh/grant?for=factory-reset <$T/b"); ok "5. ...an administrator with a wrong password: refused (counted as the sign-in counts)" "$(has "$o" '403')$(has "$o" 'Wrong password')" "$o"
body Ann "$APW"; o=$(t "POST fresh/grant?for=power <$T/b"); ok "6. ...for a request that is not on the list: 400" "$(has "$o" '400')" "$o"
o=$(t "GET fresh/grant?for=factory-reset"); ok "7. ...with GET: 405" "$(has "$o" '405')" "$o"
G=$(grant factory-reset Ann "$APW")
ok "8. an administrator with the password: a one-time permission (64 hex characters), said in the health log" "$([ ${#G} = 64 ] && echo 1 || echo 0)$(grep -q 'Erase all saved data on this computer (factory reset): allowed by Ann' $H && echo 1 || echo 0)" "$G $(tail -2 $H)"
ok "9. ...kept root-only, under the SHA-256 of the permission: the permission itself is written nowhere" "$([ "$(stat -c %a /run/rudolf/fresh)" = 700 ] && echo 1 || echo 0)$([ "$(ls /run/rudolf/fresh | wc -l)" = 1 ] && echo 1 || echo 0)$(! grep -rq "$G" /run/rudolf /persist && echo 1 || echo 0)$(! grep -q "$APW" $H && echo 1 || echo 0)" "$(ls -la /run/rudolf/fresh)"
o=$(t "POST factory-reset <$T/e !$G"); ok "10. factory-reset with it: done (200, the reset marked)" "$(has "$o" '200')$([ -e $FR ] && echo 1 || echo 0)" "$o"
rm -f $FR; o=$(t "POST factory-reset <$T/e !$G"); ok "11. ...the same permission again: refused (one request only), nothing done" "$(has "$o" '403')$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1 || echo 0)" "$o"
G2=$(grant sys/rollback Ann "$APW"); o=$(t "POST factory-reset <$T/e !$G2")
ok "12. a permission given for another request (sys/rollback) used for factory-reset: refused, nothing done, said in the health log" "$(has "$o" '403')$([ ! -e $FR ] && echo 1 || echo 0)$(grep -q 'was given for another request' $H && echo 1 || echo 0)" "$o"
o=$(t "POST sys/rollback <$T/e !$G2"); ok "13. ...and it is used up by that: its own request refused with it too" "$(has "$o" '403')$(has "$o" '"fresh":"sys/rollback"')" "$o"
G3=$(grant factory-reset Ann "$APW"); timeout 4 tail -f /dev/null
o=$(t "POST factory-reset <$T/e !$G3"); ok "14. an expired permission (this build's lasts 3 s; rudolfd's, 2 minutes): refused, the page told to ask again" "$(has "$o" '403')$(has "$o" 'ended')$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1 || echo 0)" "$o"
o=$(t "POST factory-reset <$T/e !0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"; t "POST factory-reset <$T/e !../../etc/passwd")
ok "15. a made-up permission, and one that is not hex: refused" "$([ "$(echo "$o" | grep -c '403')" = 2 ] && echo 1 || echo 0)$([ ! -e $FR ] && echo 1 || echo 0)" "$o"
o=$(t "GET factory-reset"); ok "16. a GET is never asked about (factory-reset's GET: its own 400 \"use POST\")" "$(has "$o" '400')$(has "$o" 'use POST')" "$o"
o=$(t "POST ping <$T/e"; t "POST heartbeat <$T/e"); ok "17. requests not on the list: answered as before" "$([ "$(echo "$o" | grep -c '200')" = 2 ] && echo 1 || echo 0)" "$o"
# the requests that carry an administrator's name and password in their body (Developer mode, a package key)
K=UqTqXIW8vtITjwoMix+MkFVZ0GAee9+kOS1WBIs/3mo=; KQ=$(node -e "console.log(encodeURIComponent('$K'))")
o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/e")
ok "18. Developer mode on with nothing: refused before its own code (403 with fresh), nothing asked of root" "$(has "$o" '403')$(has "$o" '"fresh":"sys/developer"')$(! grep -q developer $T/updates.log 2>/dev/null && echo 1 || echo 0)" "$o"
body Ann "$APW"; o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/b")
ok "19. ...with an administrator's name and password in its body (as since 1.6.3): done, no separate permission needed" "$(has "$o" '200')$(grep -qx "developer on $K https://dev.example/rudolf" $T/updates.log && echo 1 || echo 0)" "$o"
body Ann wrong; o=$(t "POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf <$T/b")
ok "20. ...a wrong one: refused (403), root not asked again" "$(has "$o" '403')$([ "$(grep -c 'developer on' $T/updates.log)" = 1 ] && echo 1 || echo 0)" "$o"
o=$(t "POST sys/developer?on=0 <$T/e"); ok "21. Developer mode off: not on the list (needs nothing, as before)" "$(has "$o" '200')$(grep -qx 'developer off' $T/updates.log && echo 1 || echo 0)" "$o"
o=$(t "POST pkg/key?v=$KQ <$T/e"); ok "22. trusting a package key with nothing: refused before rpk" "$(has "$o" '"fresh":"pkg/key"')$([ ! -e $T/rpk.log ] && echo 1 || echo 0)" "$o"
GP=$(grant pkg/key Ann "$APW"); o=$(t "POST pkg/key?v=$KQ <$T/e !$GP")
ok "23. ...with a permission for it only: let through to its own code, which still wants the password in its body (as since 1.6.3)" "$(has "$o" '403')$([ "$(has "$o" '"fresh"')" = 0 ] && echo 1 || echo 0)$([ ! -e $T/rpk.log ] && echo 1 || echo 0)" "$o"
# what the query decides
o=$(t "POST devlink/allow?on=0 <$T/e"); ok "24. the development link disallowed (on=0): not on the list" "$([ "$(has "$o" '"fresh"')" = 0 ] && echo 1 || echo 0)" "$o"
o=$(t "POST devlink/allow?on=1 <$T/e"; t "POST devlink/change?on=1 <$T/e"; t "POST devlink/on?repo=a/b <$T/e"; t "POST sys/beta?on=1 <$T/e")
ok "25. allowed, allowed to change, switched on, beta versions on: each refused without it" "$([ "$(echo "$o" | grep -c '"fresh"')" = 4 ] && echo 1 || echo 0)" "$o"
# the account's own password (its security keys, a new file key): its own code checks it
body Bob "$BPW"; o=$(t "POST desktop/keys/add <$T/b"; t "POST home/rekey?acct=uBobC3d4 <$T/b")
ok "26. a security key added, a new file key, with the account's own name and password: past the question, to their own code" "$([ "$(echo "$o" | grep -c '"fresh"')" = 0 ] && echo 1 || echo 0)" "$o"
o=$(t "POST desktop/keys/add <$T/e"; t "POST desktop/keys/remove <$T/e"; t "POST home/rekey?acct=uBobC3d4 <$T/e")
ok "27. ...without them: refused (fresh)" "$([ "$(echo "$o" | grep -c '"fresh"')" = 3 ] && echo 1 || echo 0)" "$o"
o=$(t "POST secureboot/prepare <$T/e"; t "POST secureboot/cancel <$T/e"; t "POST install?disk=sdb&confirm=sdb <$T/e"; t "POST mkstick?disk=sdb&confirm=sdb <$T/e"; t "POST bootmenu/set?default=x.conf <$T/e"; t "POST update <$T/e"; t "POST rollback <$T/e"; t "POST sys/set?k=auto&v=0 <$T/e"; t "POST keepfiles <$T/e"; t "POST bootfiles?image=/home/rudolf/x.iso <$T/e")
ok "28. Secure Boot, installing, a stick, the boot menu, the page's update and roll back, update settings, keep files, boot files: each refused without it" "$([ "$(echo "$o" | grep -c '"fresh"')" = 10 ] && echo 1 || echo 0)" "$o"
# the native apps' prompt: desktop/admin with "for"
printf 'uAnnA1b2\nAnn\nadmin\n' > /run/rudolf/native-session; chmod 600 /run/rudolf/native-session
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1],why:'x',for:'factory-reset'}))" "$APW" > $T/b; o=$(t "POST desktop/admin <$T/b")
GN=$(echo "$o" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p')
ok "29. the native apps' prompt (desktop/admin with \"for\"): allowed, with a permission for that request" "$(has "$o" '200')$([ ${#GN} = 64 ] && echo 1 || echo 0)" "$o"
o=$(t "POST factory-reset <$T/e !$GN"); ok "30. ...which factory-reset takes" "$(has "$o" '200')$([ -e $FR ] && echo 1 || echo 0)" "$o"; rm -f $FR
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1],why:'x'}))" "$APW" > $T/b; o=$(t "POST desktop/admin <$T/b")
ok "31. ...without \"for\": allowed, as before (no permission given)" "$(has "$o" '200')$([ "$(has "$o" '"grant"')" = 0 ] && echo 1 || echo 0)" "$o"
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:'wrong',why:'x',for:'factory-reset'}))" > $T/b; o=$(t "POST desktop/admin <$T/b")
ok "32. ...a wrong password with \"for\": refused, no permission" "$(has "$o" '403')$([ "$(has "$o" '"grant"')" = 0 ] && echo 1 || echo 0)" "$o"
# the switch
o=$(t "POST fresh/switch?on=0 <$T/e"); ok "33. the switch off with nothing: refused (it is on the list), still on" "$(has "$o" '"fresh":"fresh/switch"')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1 || echo 0)" "$o"
GS=$(grant factory-reset Ann "$APW"); o=$(t "POST fresh/switch?on=0 <$T/e !$GS"); ok "34. ...with another request's permission: refused" "$(has "$o" '403')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1 || echo 0)" "$o"
GS=$(grant fresh/switch Ann "$APW"); o=$(t "POST fresh/switch?on=0 <$T/e !$GS")
ok "35. ...with its own: off, said in the health log with who" "$(has "$o" '200')$(grep -qx off /persist/etc/rudolf-fresh && echo 1 || echo 0)$(grep -q 'Ask again before system changes was turned off by Ann' $H && echo 1 || echo 0)" "$o"
o=$(t "GET fresh/switch"; t "POST factory-reset <$T/e"); ok "36. off: the requests behave as in 1.6.3 (factory-reset with nothing: done)" "$(has "$o" '"on":false')$(has "$o" '200 OK|{"ok":true,"message":"all saved')$([ -e $FR ] && echo 1 || echo 0)" "$o"; rm -f $FR
o=$(t "POST fresh/switch?on=1 <$T/e"; t "GET fresh/switch"); ok "37. on again: needs nothing" "$(has "$o" '"on":true')$([ ! -e /persist/etc/rudolf-fresh ] && echo 1 || echo 0)$(grep -q 'Ask again before system changes was turned on' $H && echo 1 || echo 0)" "$o"
o=$(t "POST factory-reset <$T/e"); ok "38. ...and asked again" "$(has "$o" '"fresh":"factory-reset"')$([ ! -e $FR ] && echo 1 || echo 0)" "$o"
# a limit on how many wait at once (permissions that last a minute here)
rm -rf /run/rudolf/fresh; cp $T/t60 $T/t; i=0; while [ $i -lt 16 ]; do grant install Ann "$APW" > /dev/null; i=$((i+1)); done
body Ann "$APW"; o=$(t "POST fresh/grant?for=install <$T/b"); ok "39. at most 16 permissions waiting at once (the 17th refused)" "$(has "$o" '500')$([ "$(ls /run/rudolf/fresh | wc -l)" = 16 ] && echo 1 || echo 0)" "$o"
for f in /run/rudolf/fresh/*; do echo "install 1 Ann" > $f; done   # (all of them ended long ago)
o=$(t "POST fresh/grant?for=install <$T/b"); ok "40. ...the ended ones cleared when the next is asked for" "$(has "$o" '200')$([ "$(ls /run/rudolf/fresh | wc -l)" = 1 ] && echo 1 || echo 0)" "$o"
# ---- step 2: the accounts' record (lsync), rudolfd's copy compared with what is sent (fixtures/freshacct.js) ----
rm -rf /run/rudolf/fresh; cp $T/t3 $T/t; node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
mk() { node $HERE/fixtures/freshacct.js $T/ls.json "$@" > $T/lb || echo "FAIL freshacct $*"; [ -n "$NOMS" ] || ms; }
# (1.6.5: the new passwords just made shown to rudolfd beside their hashes, as the page does: accounts/newpw)
ms() { while IFS= read -r l; do printf %s "$l" > $T/np; t "POST accounts/newpw <$T/np"; done < $T/ls.json.pw > $T/ms; }
names() { node -e "const L=require('$T/ls.json'),u=JSON.parse(L.data.bd95user||'{\"accts\":[]}');console.log((u.accts||[u]).map(a=>a.n+':'+a.r).join(','))"; }
hof() { node -e "const L=require('$T/ls.json'),u=JSON.parse(L.data.bd95user);console.log(((u.accts||[u]).find(a=>a.n=='$1')||{}).h||'')"; }
noted() { node -e "const L=require('$T/ls.json');console.log(L.data.bd95note===require('fs').readFileSync('$T/ls.json.note','utf8')?1:0)"; }
gen() { node -e "console.log(require('$T/ls.json').gen)"; }
held() { echo "$(has "$1" '"held":true')$(has "$1" "\"fresh\":\"$2\"")"; }
B0=$(names)
mk full same; o=$(t "POST lsync <$T/lb"); ok "41. lsync with the record unchanged: saved, nothing asked" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)$(noted)" "$o"
mk full make Eve eve-pw-12 user; PG=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$T/lb')).gen)"); o=$(t "POST lsync <$T/lb")
ok "42. an account made (whole storage sent) with no permission: the rest saved, the record kept as it was, the page told what to ask for" "$(has "$o" '200')$(held "$o" accounts/change)$(has "$o" '"why":"Make the account Eve"')$([ "$(names)" = "$B0" ] && echo 1 || echo 0)$(noted)" "$o $(names)"
ok "43. ...numbered past the page's (its next start takes the copy's record back), said in the health log" "$([ "$(gen)" -gt "$PG" ] && echo 1 || echo 0)$(grep -q 'a change to the accounts was not kept (Make the account Eve): no permission came with it' $H && echo 1 || echo 0)" "$(gen) $PG"
mk part make Eve eve-pw-12 admin; o=$(t "POST lsync <$T/lb")
ok "44. ...the same with the keys changed only (the native desktop's way): the record held, the other key saved" "$(held "$o" accounts/change)$(has "$o" '(an administrator)')$([ "$(names)" = "$B0" ] && echo 1 || echo 0)$(noted)" "$o $(names)"
o=$(body Mal mal; t "POST fresh/grant?for=factory-reset <$T/b"); ok "45. ...so the administrator a script would have added gets no permission" "$(has "$o" '403')" "$o"
GA=$(grant accounts/change Ann "$APW"); mk full make Eve eve-pw-12 user; o=$(t "POST lsync <$T/lb !$GA")
ok "46. with an administrator's permission for the accounts: made, said in the health log" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)$(names | grep -q 'Eve:user' && echo 1 || echo 0)$(grep -q 'the accounts were changed (Make the account Eve), allowed by Ann' $H && echo 1 || echo 0)" "$o $(names)"
GB=$(grant accounts/own Bob "$BPW")
ok "47. an account's own permission, with its own name and password (a standard account): given" "$([ ${#GB} = 64 ] && echo 1 || echo 0)$(grep -q 'Change your own password: allowed by uBobC3d4' $H && echo 1 || echo 0)" "$GB"
mk part role Bob admin; o=$(t "POST lsync <$T/lb !$GB")
ok "48. ...which cannot make Bob an administrator: held, said why" "$(held "$o" accounts/change)$(names | grep -q 'Bob:user' && echo 1 || echo 0)$(grep -q "for an account's own password, not an administrator's" $H && echo 1 || echo 0)" "$o $(names)"
BH=$(hof Bob); mk part pw Bob bob-new-12; o=$(t "POST lsync <$T/lb")
ok "49. Bob's own password changed with no permission: held, asks for Bob's own" "$(held "$o" accounts/own)$(has "$o" 'Change the password of Bob')$([ "$(hof Bob)" = "$BH" ] && echo 1 || echo 0)" "$o"
GB=$(grant accounts/own Bob "$BPW"); AH=$(hof Ann); mk part pw Ann ann-new-12; o=$(t "POST lsync <$T/lb !$GB")
ok "50. Bob's own permission used for Ann's password: held" "$(held "$o" accounts/own)$([ "$(hof Ann)" = "$AH" ] && echo 1 || echo 0)$(grep -q "was for another account's own password" $H && echo 1 || echo 0)" "$o"
GB=$(grant accounts/own Bob "$BPW"); mk part pw Bob bob-new-12; o=$(t "POST lsync <$T/lb !$GB")
ok "51. ...and for Bob's own: kept (no administrator needed)" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)$([ "$(hof Bob)" != "$BH" ] && echo 1 || echo 0)" "$o"
body Bob wrong; o=$(t "POST fresh/grant?for=accounts/own <$T/b"); ok "52. an own permission with a wrong password: refused" "$(has "$o" '403')$(has "$o" 'Wrong password')" "$o"
o=$(body Bob bob-new-12; t "POST fresh/grant?for=accounts/change <$T/b"); ok "53. a standard account asking for the administrator's: refused" "$(has "$o" '403')$(has "$o" 'only an administrator')" "$o"
node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1],why:'x',for:'accounts/own'}))" "$APW" > $T/b; o=$(t "POST desktop/admin <$T/b")
ok "54. the native administrator's prompt never gives an own permission (400)" "$(has "$o" '400')$([ "$(has "$o" '"grant"')" = 0 ] && echo 1 || echo 0)" "$o"
GA=$(grant accounts/change Ann "$APW"); BH=$(hof Bob); mk full pw Bob reset-by-ann; o=$(t "POST lsync <$T/lb !$GA")
ok "55. an administrator resetting another account's password, with the administrator's permission: kept" "$(has "$o" '200')$([ "$(hof Bob)" != "$BH" ] && echo 1 || echo 0)" "$o"
mk full role Bob admin; o=$(t "POST lsync <$T/lb"); ok "56. Bob made an administrator with nothing: held" "$(held "$o" accounts/change)$(has "$o" 'Make Bob an administrator')$(names | grep -q 'Bob:user' && echo 1 || echo 0)" "$o"
mk part remove Eve; o=$(t "POST lsync <$T/lb"); ok "57. an account removed with nothing: held" "$(held "$o" accounts/change)$(has "$o" 'Remove the account Eve')$(names | grep -q 'Eve:' && echo 1 || echo 0)" "$o"
mk part drop; o=$(t "POST lsync <$T/lb"); mk full drop; o2=$(t "POST lsync <$T/lb")
ok "58. the record deleted (part's del, or whole storage without it): held both ways, every account still there" "$(held "$o" accounts/change)$(held "$o2" accounts/change)$(has "$o" 'Remove every account')$(names | grep -q 'Ann:admin' && echo 1 || echo 0)" "$o $o2"
mk full rename Bob Robert; o=$(t "POST lsync <$T/lb"); mk part last Ann; o2=$(t "POST lsync <$T/lb")
ok "59. a name changed, a sign-in's own update (keys, last sign-in): nothing asked" "$(has "$o" '200')$(has "$o2" '200')$([ "$(echo "$o$o2" | grep -c '"held"')" = 0 ] && echo 1 || echo 0)$(names | grep -q 'Robert:user' && echo 1 || echo 0)" "$o $o2"
GA=$(grant accounts/change Ann "$APW"); mk full same; o=$(t "POST lsync <$T/lb !$GA"); mk full remove Eve; o2=$(t "POST lsync <$T/lb !$GA")
ok "60. a permission sent with a save that needs none is not used up by it" "$(has "$o" '200')$(has "$o2" '200')$([ "$(has "$o2" '"held"')" = 0 ] && echo 1 || echo 0)$([ "$(names | grep -c 'Eve:')" = 0 ] && echo 1 || echo 0)" "$o $o2"
GX=$(grant factory-reset Ann "$APW"); mk full make Zed zed-pw-12 user; o=$(t "POST lsync <$T/lb !$GX")
ok "61. another request's permission (factory-reset): held" "$(held "$o" accounts/change)$(grep -q 'was given for another request' $H && echo 1 || echo 0)" "$o"
GA=$(grant accounts/change Ann "$APW"); timeout 4 tail -f /dev/null; o=$(t "POST lsync <$T/lb !$GA"); ok "62. an ended one: held" "$(held "$o" accounts/change)$(grep -q 'not kept (Make the account Zed): the permission it carried had ended' $H && echo 1 || echo 0)" "$o"
o=$(t "POST accounts/change <$T/e"; t "POST accounts/own <$T/e"); ok "63. the two permissions' names are never asked of a request with that path" "$([ "$(echo "$o" | grep -c '"fresh"')" = 0 ] && echo 1 || echo 0)" "$o"
GS=$(grant fresh/switch Ann "$APW"); t "POST fresh/switch?on=0 <$T/e !$GS" > /dev/null; mk part make Zed zed-pw-12 user; o=$(t "POST lsync <$T/lb")
ok "64. Ask again off: the accounts change as in 1.6.3" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)$(names | grep -q 'Zed:user' && echo 1 || echo 0)" "$o"
t "POST fresh/switch?on=1 <$T/e" > /dev/null
# the first accounts: a new computer's record (one administrator "admin", password "admin", the older hash), and no record at all
node -e "const h=require('crypto').createHash('sha256').update('bd95:admin').digest('hex');require('fs').writeFileSync('$T/ls.json',JSON.stringify({gen:3,data:{bd95user:JSON.stringify({accts:[{n:'admin',h,r:'admin'}]})}}))"
mk full setup admin Owner owner-pw-1; o=$(t "POST lsync <$T/lb")
ok "65. the setup's first account (a11y25.js: the new computer's record renamed and its password set, in one save): nothing asked" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)$(names | grep -q 'Owner:admin' && echo 1 || echo 0)" "$o"
mk full pw Owner owner-pw-2; o=$(t "POST lsync <$T/lb"); ok "65b. ...after which its own password changed with nothing: held" "$(held "$o" accounts/own)" "$o"
mk full make Kid kid-pw-12 user; o=$(t "POST lsync <$T/lb"); ok "66. ...after which the record is guarded (an account made: held)" "$(held "$o" accounts/change)" "$o"
echo '{"gen":1,"data":{"x":"1"}}' > $T/ls.json; mk part make First first-pw admin; o=$(t "POST lsync <$T/lb")
ok "67. no record yet: the first account kept" "$(has "$o" '200')$(names | grep -q 'First:admin' && echo 1 || echo 0)" "$o"
# accounts from before ids, and the page's older password hash
node $HERE/fixtures/freshacct.js $T/ls.json full legacy First old-pw > $T/lb && node -e "const f=require('fs'),b=JSON.parse(f.readFileSync('$T/lb'));delete b.part;f.writeFileSync('$T/ls.json',JSON.stringify(b))"; mk full noid; o=$(t "POST lsync <$T/lb")
ok "68. ids taken away (an older record): the same accounts, by their password, nothing asked" "$(has "$o" '200')$([ "$(has "$o" '"held"')" = 0 ] && echo 1 || echo 0)" "$o"
GL=$(grant accounts/own First old-pw); mk part pw First new-p2-12; o=$(t "POST lsync <$T/lb !$GL")
ok "69. an older hash moved to the new one at a sign-in (core25.js pwCheck): its own permission from the old password, kept" "$([ ${#GL} = 64 ] && echo 1 || echo 0)$(has "$o" '200')$(hof First | grep -q '^p2\$' && echo 1 || echo 0)" "$GL $o"
mk full rename First Primo; o=$(t "POST lsync <$T/lb"); ok "70. ...and renamed with no id: the same account, nothing asked" "$(has "$o" '200')$(names | grep -q 'Primo:admin' && echo 1 || echo 0)" "$o"
# roles as the page reads them (an administrator or not), and the entries it drops when it starts (no name or no password)
node -e "require('fs').writeFileSync('$T/ls.json',JSON.stringify({gen:9,data:{bd95user:JSON.stringify({accts:[{n:'Ann',h:'p2\$a\$b',r:'admin',id:'uA'},{n:'Cy',h:'p2\$c\$d',id:'uC'},{n:'Ghost',h:'',r:'user',id:'uG'}]})}}))"
mk full role Cy user; o=$(t "POST lsync <$T/lb"); mk full remove Ghost; o2=$(t "POST lsync <$T/lb")
ok "71. a role read as the page reads it (none to \"user\"), and an entry with no password dropped as the page drops it: nothing asked" "$(has "$o" '200')$(has "$o2" '200')$([ "$(echo "$o$o2" | grep -c '"held"')" = 0 ] && echo 1 || echo 0)" "$o $o2"
mk full role Cy admin; o=$(t "POST lsync <$T/lb"); ok "72. ...but that account made an administrator: held" "$(held "$o" accounts/change)" "$o"
# ---- 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): a new password is at least 8 characters, and nobody with a shorter one is locked out ----
rm -rf /run/rudolf/fresh /run/rudolf/newpw; ANN_PW=abcd BOB_PW=k node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
# (accounts from before the rule: an administrator with 4 characters, a standard account with 1, one with 4 in the page's older hash)
direct() { node $HERE/fixtures/freshacct.js $T/ls.json full "$@" > $T/lb && node -e "const f=require('fs'),b=JSON.parse(f.readFileSync('$T/lb'));f.writeFileSync('$T/ls.json',JSON.stringify(b))"; }
direct make Lee x user; direct legacy Lee wxyz
short() { echo "$(has "$1" '"held":true')$(has "$1" '"short":true')"; }
kept() { echo "$(has "$1" '200')$([ "$(has "$1" '"held"')" = 0 ] && echo 1 || echo 0)"; }
np() { node -e "process.stdout.write(JSON.stringify(Object.assign(JSON.parse(require('fs').readFileSync('$T/ls.json.pw','utf8').split('\n')[0]),JSON.parse(process.argv[1]||'{}'))))" "$1" > $T/np; t "POST accounts/newpw <$T/np"; }
body Ann abcd; o=$(t "POST desktop/admin <$T/b"; t "POST fresh/grant?for=factory-reset <$T/b"; t "POST desktop/login <$T/b")
ok "73. an administrator whose password has 4 characters: the prompt, a permission and the native sign-in take it as before" "$([ "$(echo "$o" | grep -c '200')" = 3 ] && echo 1 || echo 0)" "$o"
body Bob k; # (its files are on the disk, which a tmpfs cannot encrypt: the sign-in gets as far as opening them, past the password)
o=$(t "POST desktop/login <$T/b" | sed 's/500 Error.*Your files could not be opened.*/200 past the password/'; t "POST fresh/grant?for=accounts/own <$T/b"); ok "74. ...a standard account's of 1 character: its password opens the sign-in, and confirms for itself" "$([ "$(echo "$o" | grep -c '200')" = 2 ] && echo 1 || echo 0)" "$o"
mk part last Ann; o=$(t "POST lsync <$T/lb"); mk full last Bob; o2=$(t "POST lsync <$T/lb"); mk full rename Bob Rob; o3=$(t "POST lsync <$T/lb"); mk full rename Rob Bob; t "POST lsync <$T/lb" > /dev/null
ok "75. ...and their record saved (a sign-in's own update, a new name): nothing asked, nothing held" "$(kept "$o")$(kept "$o2")$(kept "$o3")" "$o $o2 $o3"
GA=$(grant accounts/change Ann abcd); mk part role Bob admin; o=$(t "POST lsync <$T/lb !$GA"); GA=$(grant accounts/change Ann abcd); mk full make New 'eight888' user; o2=$(t "POST lsync <$T/lb !$GA")
ok "76. ...a role changed, another account made beside them: kept, theirs not measured" "$(kept "$o")$(kept "$o2")$(names | grep -q 'Bob:admin.*New:user' && echo 1 || echo 0)" "$o $o2 $(names)"
NOMS=1; mk part pw Lee wxyz; o=$(np '{"own":"Lee"}'); GL=$(grant accounts/own Lee wxyz); o2=$(t "POST lsync <$T/lb !$GL")
ok "77. a password of 4 characters moved from the page's older hash at a sign-in: measured as the account's own, kept" "$(has "$o" 200)$(kept "$o2")$(hof Lee | grep -q '^p2\$' && echo 1 || echo 0)" "$o $o2"
mk part pw Lee other; o=$(np '{"own":"Lee"}'); o2=$(np '{"own":"Nobody"}'); ok "78. ...but only its own: another short one under its name, or under nobody's, is refused (counted as a wrong sign-in)" "$(has "$o" 403)$(has "$o2" 403)" "$o $o2"
body Ann abcd; t "POST desktop/admin <$T/b" > /dev/null   # (a right one: the count of wrong ones begins again)
mk part pw Bob seven77; o=$(np); ok "79. a new password of 7: refused, said how many" "$(has "$o" 400)$(has "$o" 'at least 8 characters')" "$o"
GB=$(grant accounts/own Bob k); o=$(t "POST lsync <$T/lb !$GB"); GA=$(grant accounts/change Ann abcd); o2=$(t "POST lsync <$T/lb !$GA"); GO=$(grant accounts/own Bob k)
ok "80. ...and sent in the record all the same, with Bob's own permission and with an administrator's: held, the old password stays" "$(short "$o")$(short "$o2")$([ ${#GO} = 64 ] && echo 1 || echo 0)$(grep -q 'the new password of Bob was not shown to be at least 8 characters long' $H && echo 1 || echo 0)" "$o $o2"
mk part pw Bob eight888; o=$(np); GB=$(grant accounts/own Bob k); o2=$(t "POST lsync <$T/lb !$GB"); o3=$(body Bob eight888; t "POST fresh/grant?for=accounts/own <$T/b"; body Bob k; t "POST fresh/grant?for=accounts/own <$T/b")
ok "81. one of 8: measured, kept, and it is the account's from then on (the old one no more)" "$(has "$o" 200)$(kept "$o2")$(has "$o3" 200)$(has "$o3" 403)" "$o $o2 $o3"
mk part pw Bob "$(node -e 'console.log("e\u0301".repeat(7))')"; o=$(np); mk part pw Bob "$(node -e 'console.log("e\u0301".repeat(7)+"\u{1F469}\u200D\u{1F4BB}")')"; o2=$(np)
ok "82. counted as a person counts: 7 letters with accents typed apart refused, an emoji of three parts makes the 8th" "$(has "$o" 400)$(has "$o2" 200)" "$o $o2"
mk part pw Bob nine99999; o=$(np '{"p":"nine99998"}'); GB=$(grant accounts/own Bob eight888); o2=$(t "POST lsync <$T/lb !$GB")
ok "83. a hash shown with another password: refused, and the record with it held" "$(has "$o" 400)$(short "$o2")" "$o $o2"
GS=$(grant fresh/switch Ann abcd); t "POST fresh/switch?on=0 <$T/e !$GS" > /dev/null; mk full make Kid kid user; o=$(np); o1=$(t "POST lsync <$T/lb"); mk full make Kid kid-1234 user; o2=$(np); o3=$(t "POST lsync <$T/lb")
ok "84. Ask again before system changes off: the length still counts (3 held, 8 kept)" "$(has "$o" 400)$(short "$o1")$(has "$o2" 200)$(kept "$o3")$(names | grep -q 'Kid:user' && echo 1 || echo 0)" "$o $o1 $o2 $o3"
t "POST fresh/switch?on=1 <$T/e" > /dev/null
mk full make Pat pat admin; GA=$(grant accounts/change Ann abcd); o=$(t "POST lsync <$T/lb !$GA"); GR=$(grant accounts/restore Bob eight888); GR2=$(grant accounts/restore Kid kid-1234); o2=$(t "POST lsync <$T/lb !$GR")
ok "85. a backup's accounts, an old password of 3 among them: held with the permission to change accounts, kept with an administrator's to restore; a standard account gets none" "$(short "$o")$(kept "$o2")$([ -z "$GR2" ] && echo 1 || echo 0)$(names | grep -q 'Pat:admin' && echo 1 || echo 0)$(grep -q "the accounts were replaced with a backup's" $H && echo 1 || echo 0)" "$o $o2 $GR2"
ok "86. what is written down: root's file, no password, no hash, only what it was made to" "$([ "$(stat -c '%a %u' /run/rudolf/newpw)" = '600 0' ] && echo 1 || echo 0)$([ -z "$(tr -d '0-9a-f\n' < /run/rudolf/newpw)" ] && echo 1 || echo 0)$(! grep -rqE 'eight888|kid-1234|seven77|p2\$' /run/rudolf/newpw $H && echo 1 || echo 0)" "$(cat /run/rudolf/newpw)"
node -e "const c=require('crypto');let s='';for(let i=0;i<64;i++)s+=c.createHash('sha256').update('x'+i).digest('hex')+'\n';require('fs').writeFileSync('/run/rudolf/newpw',s)"
mk part pw Bob bounded99; o=$(np); GB=$(grant accounts/own Bob eight888); o2=$(t "POST lsync <$T/lb !$GB"); ok "87. ...and it never grows past 64: the oldest goes, the newest counts" "$(has "$o" 200)$(kept "$o2")$([ "$(wc -l < /run/rudolf/newpw)" = 64 ] && echo 1 || echo 0)" "$o $o2 $(wc -l < /run/rudolf/newpw)"
node -e "const h=require('crypto').createHash('sha256').update('bd95:admin').digest('hex');require('fs').writeFileSync('$T/ls.json',JSON.stringify({gen:3,data:{bd95user:JSON.stringify({accts:[{n:'admin',h,r:'admin'}]})}}))"
mk full setup admin Owner own1; o=$(t "POST lsync <$T/lb"); o2=$(grant accounts/own Owner own1)
ok "88. the first account of a new computer is never held (a backup restored there, or an answer lost on the way): a setup always ends with a way in" "$(kept "$o")$([ ${#o2} = 64 ] && echo 1 || echo 0)" "$o $o2"
o=$(t "GET accounts/newpw"; printf '{"h":"x","p":"longenough"}' > $T/b; t "POST accounts/newpw <$T/b"; t "POST accounts/newpw <$T/e"); ok "89. GET, a hash that is not one, nothing at all: 400" "$([ "$(echo "$o" | grep -c '400')" = 3 ] && echo 1 || echo 0)" "$o"
o=$(t "GET fresh/switch"); ok "90. the page is told the rule is there (pwmin)" "$(has "$o" '"pwmin":8')" "$o"
mk full make Day day-12345 user; ms; GN=$(grant accounts/change Owner own1); o=$(t "POST lsync <$T/lb !$GN"); mk full first Day; o2=$(t "POST lsync <$T/lb")
ok "91. (1.6.5, the setup's everyday account) a standard account made with the administrator's permission, then moved to the front of the record: nothing more asked, both kept as they were" "$(kept "$o")$(kept "$o2")$([ "$(names | tr '\n' ' ' | grep -c 'Day:user.*Owner:admin')" = 1 ] && echo 1 || echo 0)" "$o $o2 $(names)"
echo "fresh164: $((N-F))/$N passed"; [ $F = 0 ]
