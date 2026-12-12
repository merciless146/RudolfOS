#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 15, item 7): rudolfd checks the administrator itself for Developer mode (sys/developer?on=1)
# and for trusting a package signing key (pkg/key), as for beta versions and the development link: the administrator's name
# and password in the request's body (desk_admin_check, with its lockout), not only the desktop's prompt. rudolfd's own code
# (fixtures/admincheckapi.c), its root helper and rpk stood in, accounts made as the page makes them (fixtures/deskls.js).
# Needs root (a private mount namespace for /run and /persist) and node.   sh admincheck163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$AC163_INNER" ] && exec env AC163_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/admincheck163.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
trap 'umount /persist 2>/dev/null; rm -rf $T' EXIT
mkdir -p $T/root
printf '#!/bin/sh\necho "$*" >> %s/updates.log\n[ "$1 $2" = "developer on" ] && echo "Developer mode is on." || echo "Developer mode is off."\n' $T > $T/root/updates
printf '#!/bin/sh\necho "$*" >> %s/rpk.log\necho "key added"\n' $T > $T/rpk; chmod 755 $T/root/updates $T/rpk
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/rpk\"" -o $T/t $HERE/fixtures/admincheckapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
APW=$(node -e "console.log(require('$T/keys.json').Ann.pw)"); BPW=$(node -e "console.log(require('$T/keys.json').Bob.pw)")
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { $T/t $T/ls.json "$@"; }
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }
H=/persist/var/log/health.log
K=UqTqXIW8vtITjwoMix+MkFVZ0GAee9+kOS1WBIs/3mo=; KQ=$(node -e "console.log(encodeURIComponent('$K'))")
ON="POST sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf"
: > $T/b; o=$(t "$ON <$T/b")
ok "1. Developer mode on with no administrator's password: refused (403), nothing asked of root" "$(has "$o" '403')$([ ! -e $T/updates.log ] && echo 1)" "$o"
body Bob "$BPW"; o=$(t "$ON <$T/b")
ok "2. ...a standard account with its own right password: refused" "$(has "$o" '403')$([ ! -e $T/updates.log ] && echo 1)" "$o"
body Ann wrong; o=$(t "$ON <$T/b")
ok "3. ...an administrator with a wrong password: refused" "$(has "$o" '403')$([ ! -e $T/updates.log ] && echo 1)" "$o"
o=$(t "GET sys/developer?on=1&key=$KQ&url=https://dev.example/rudolf")
ok "4. ...asked with GET: refused (405)" "$(has "$o" '405')$([ ! -e $T/updates.log ] && echo 1)" "$o"
body Ann "$APW"; o=$(t "$ON <$T/b")
ok "5. ...an administrator with the password: on (root asked: developer on KEY URL), said in the health log" "$(has "$o" '200')$(grep -qx "developer on $K https://dev.example/rudolf" $T/updates.log && echo 1)$(grep -q 'Developer mode was turned on by Ann' $H && echo 1)" "$o $(cat $T/updates.log)"
grep -q "$APW" $H 2>/dev/null; ok "...the password is not in the health log" "$([ $? != 0 ] && echo 1)"
: > $T/b; o=$(t "POST sys/developer?on=0 <$T/b")
ok "6. off needs nothing (as beta versions off)" "$(has "$o" '200')$(grep -qx 'developer off' $T/updates.log && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST sys/developer?on=1&key=short&url=https://dev.example/x <$T/b")
ok "7. a bad key is refused before the password is looked at" "$(has "$o" '400')" "$o"
# pkg/key
KEYQ="POST pkg/key?v=$KQ"
: > $T/b; o=$(t "$KEYQ <$T/b"); ok "8. trusting a package key with no password: refused, rpk not run" "$(has "$o" '403')$([ ! -e $T/rpk.log ] && echo 1)" "$o"
body Bob "$BPW"; o=$(t "$KEYQ <$T/b"); ok "9. ...a standard account: refused" "$(has "$o" '403')$([ ! -e $T/rpk.log ] && echo 1)" "$o"
o=$(t "GET pkg/key?v=$KQ"); ok "10. ...asked with GET: refused (405)" "$(has "$o" '405')$([ ! -e $T/rpk.log ] && echo 1)" "$o"
body Ann "$APW"; o=$(t "$KEYQ <$T/b")
ok "11. ...an administrator with the password: rpk key add KEY, said in the health log" "$(has "$o" '200')$(grep -qx "key add $K" $T/rpk.log && echo 1)$(grep -q 'package signing key was trusted by Ann' $H && echo 1)" "$o $(cat $T/rpk.log 2>/dev/null)"
: > $T/b; o=$(t "POST pkg/source?op=add&v=https://pkgs.example/r <$T/b")
ok "12. a package source (its packages still need a trusted key) as before: no password asked" "$(has "$o" '200')$(grep -q 'source add https://pkgs.example/r' $T/rpk.log && echo 1)" "$o"
# install/beside (1.6.3 Part 12, item 3): the plan as a GET, the install and the removal only with the disk's name twice and an
# administrator's password; the drives helper stood in (it records what it was asked)
printf '#!/bin/sh\necho "$*" >> %s/drives.log\n[ "$1" = beside-plan ] && printf "Install beside...\\npart 5 1 2 esp RUDOLFBOOT\\nThe plan can be done. Nothing was written.\\n"\n[ "$1" = shrink-plan ] && printf "part 7 1 2 30720\\nmin 16\\nmax 29\\nThe plan can be done.\\n"\n[ "$1 $2" = "shrink-ask 40" ] && { echo "Rudolf OS'"'"'s partition can be made from 16 GB to 29 GB, not 40 GB. Nothing was changed."; exit 5; }\n[ "$1" = shrink-ask ] && printf "asked %%s\\nRestart, and choose Recovery mode.\\n" "$2"\n[ "$1" = shrink-cancel ] && printf "cancelled\\n"\nexit 0\n' $T > $T/root/drives; chmod 755 $T/root/drives
dl() { timeout 3 sh -c "until grep -q -- '$1' $T/drives.log 2>/dev/null; do sleep 0.2; done" 2>/dev/null; grep -c -- "$1" $T/drives.log 2>/dev/null; }
o=$(t "GET install/beside-plan?disk=nvme0n1&size=40")
ok "14. install/beside-plan: a GET, the drives helper asked for the plan (beside-plan DISK SIZE), the plan and whether it can be done answered" "$(has "$o" '200')$(has "$o" '"can":true')$(grep -qx 'beside-plan nvme0n1 40' $T/drives.log && echo 1)" "$o"
: > $T/b; o=$(t "POST install/beside?disk=nvme0n1&confirm=nvme0n1 <$T/b")
ok "15. install/beside with no administrator's password: refused (403), nothing asked of the drives helper" "$(has "$o" '403')$(! grep -q 'beside-install' $T/drives.log && echo 1)" "$o"
body Bob "$BPW"; o=$(t "POST install/beside?disk=nvme0n1&confirm=nvme0n1 <$T/b")
ok "16. ...a standard account with its own right password: refused" "$(has "$o" '403')$(! grep -q 'beside-install' $T/drives.log && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST install/beside?disk=nvme0n1&confirm=sda <$T/b"; t "POST install/beside?disk=nvme0n1&confirm=nvme0n1&size=0x <$T/b"; t "GET install/beside?disk=nvme0n1&confirm=nvme0n1"; t "POST install/beside?disk=../x&confirm=../x <$T/b")
ok "17. ...the disk's name not sent twice, a size that is not a whole number, a GET, a name that is not one: each refused, nothing asked" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 4 ] && ! grep -q 'beside-install' $T/drives.log && echo 1)" "$o"
o=$(t "POST install/beside?disk=nvme0n1&confirm=nvme0n1&size=40 <$T/b")
ok "18. ...an administrator with the password: started (beside-install DISK SIZE, as a job), said in the health log, the password not in it" "$(has "$o" '200')$([ "$(dl 'beside-install nvme0n1 40')" = 1 ] && echo 1)$(grep -q 'Install beside the other systems on nvme0n1 asked by Ann' $H && echo 1)$(! grep -q "$APW" $H && echo 1)" "$o $(cat $T/drives.log)"
timeout 3 sh -c "until [ -e /run/rudolf/job.status ]; do sleep 0.2; done"; o=$(t "POST install/beside-remove?disk=sda&confirm=sda <$T/b"; t "POST install/beside-remove?disk=sda&confirm=sda&size=5 <$T/b")
ok "19. install/beside-remove with the password: started (beside-remove DISK); a size with it refused" "$(has "$o" '200')$([ "$(dl 'beside-remove sda')" = 1 ] && echo 1)$(has "$o" '400')" "$o"
# 1.6.4 Part 9, item 1: Make Rudolf OS larger (install/grow-plan, install/grow)
o=$(t "GET install/grow-plan")
ok "20. install/grow-plan: a GET, the drives helper asked for the plan (grow-plan, no drive named), the plan and whether it can be done answered" "$(has "$o" '200')$(has "$o" '"can":')$(grep -qx 'grow-plan' $T/drives.log && echo 1)" "$o"
timeout 3 sh -c "until [ -e /run/rudolf/job.status ]; do sleep 0.2; done"
: > $T/b; o=$(t "POST install/grow?size=2 <$T/b"); body Bob "$BPW"; o="$o $(t "POST install/grow?size=2 <$T/b")"
ok "21. install/grow without an administrator's password, or with a standard account's: refused (403), nothing asked" "$([ "$(echo "$o" | grep -o 'HTTP/1.1 403' | wc -l)" = 2 ] && ! grep -q 'grow-apply' $T/drives.log && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST install/grow?size=0 <$T/b"; t "POST install/grow?size=1x <$T/b"; t "POST install/grow <$T/b"; t "GET install/grow?size=2")
ok "22. ...a size that is not a whole number of GB or max, none, a GET: each refused (400), nothing asked" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 4 ] && ! grep -q 'grow-apply' $T/drives.log && echo 1)" "$o"
o=$(t "POST install/grow?size=max <$T/b")
ok "23. ...an administrator with the password: started (grow-apply max, as a job), said in the health log, the password not in it" "$(has "$o" '200')$([ "$(dl 'grow-apply max')" = 1 ] && echo 1)$(grep -q 'Make Rudolf OS larger (max GB) asked by Ann' $H && echo 1)$(! grep -q "$APW" $H && echo 1)" "$o $(cat $T/drives.log)"
# 1.6.4 Part 5, item 2: Make Rudolf OS smaller (install/shrink-plan, install/shrink, install/shrink-cancel)
o=$(t "GET install/shrink-plan"); o2=$(t RECOVERY "GET install/shrink-plan")
ok "24. install/shrink-plan: a GET, the drives helper asked (shrink-plan); whether this start is Recovery mode said" "$(has "$o" '200')$(has "$o" '"recovery":false')$(has "$o2" '"recovery":true')$(has "$o2" '"can":true')$(grep -qx 'shrink-plan' $T/drives.log && echo 1)" "$o / $o2"
body Ann "$APW"; o=$(t "POST install/shrink?size=20 <$T/b")
ok "25. install/shrink outside Recovery mode, even an administrator's: refused (403, Recovery mode only), nothing asked" "$(has "$o" '403')$(has "$o" 'Recovery mode only')$(! grep -q 'shrink-ask' $T/drives.log && echo 1)" "$o"
: > $T/b; o=$(t RECOVERY "POST install/shrink?size=20 <$T/b"); body Bob "$BPW"; o="$o $(t RECOVERY "POST install/shrink?size=20 <$T/b")"
ok "26. ...in Recovery mode without an administrator's password, or with a standard account's: refused (403), nothing asked" "$([ "$(echo "$o" | grep -o 'HTTP/1.1 403' | wc -l)" = 2 ] && ! grep -q 'shrink-ask' $T/drives.log && echo 1)" "$o"
body Ann "$APW"; o=$(t RECOVERY "POST install/shrink?size=0 <$T/b"; t RECOVERY "POST install/shrink?size=max <$T/b"; t RECOVERY "POST install/shrink <$T/b"; t RECOVERY "GET install/shrink?size=20")
ok "27. ...a size that is not a whole number of GB (0, max), none, a GET: each refused (400), nothing asked" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 4 ] && ! grep -q 'shrink-ask' $T/drives.log && echo 1)" "$o"
o=$(t RECOVERY "POST install/shrink?size=20 <$T/b"); o2=$(t RECOVERY "POST install/shrink?size=40 <$T/b")
ok "28. ...an administrator in Recovery mode: asked (shrink-ask 20), ok, said in the health log, the password not in it; shrink.sh's refusal (40) answered ok:false with its words as the error" "$(has "$o" '"ok":true')$([ "$(dl 'shrink-ask 20')" = 1 ] && echo 1)$(grep -q 'Make Rudolf OS smaller (to 20 GB, at the next start in Recovery mode) asked by Ann' $H && echo 1)$(! grep -q "$APW" $H && echo 1)$(has "$o2" '"ok":false')$(has "$o2" '"error":"Rudolf OS')" "$o / $o2"
: > $T/b; o=$(t "POST install/shrink-cancel <$T/b"); body Ann "$APW"; o2=$(t "POST install/shrink-cancel <$T/b")
ok "29. install/shrink-cancel: without an administrator's password refused (403); with it, in any mode, cancelled (shrink-cancel)" "$(has "$o" '403')$(has "$o2" '"ok":true')$([ "$(dl 'shrink-cancel')" = 1 ] && echo 1)" "$o / $o2"
# the lockout: too many wrong passwords
body Ann wrong; for i in 1 2 3 4 5 6 7 8 9 10; do o=$(t "$KEYQ <$T/b"); done
ok "13. many wrong passwords: the administrator check's lockout (429)" "$(has "$o" '429')" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
