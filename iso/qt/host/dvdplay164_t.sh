#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, item 6): the Media Player's "Get it" installing "DVD playback (libdvdcss)" through rudolfd's
# discs/playback (rudolfd-discs.inc), through api() itself (fixtures/freshapi.c: rudolfd.c, each request a process of its own; Part
# 12's fresh confirmation on, as on a real system), with stand-ins for rpk and rudolf-dvdcss that write down what they were asked.
# Checks: what the Library offers and what is built, read without a password (GET); installing and removing refused without an
# administrator's name and password (no body, a standard account's own, a wrong one), nothing run; with them, one job: the
# Library's index refreshed, then rpk install --dvdcss rudolf-dvdcss (never without --dvdcss), ending 0 only once the library is
# built; installed already and current, built again (a failed build), not installed again; an update installed; the job refused
# while another runs; removal through rpk; who asked said in the security log; GET never installs; no builder: 404; and the
# lists (confinepure.py: discs/playback starts programs and is never narrow, the rest of discs/ still is; winapi.py: the page
# asks for it; Part 12's list has it).
# Needs root (a private mount namespace for /run and /persist) and node.   sh dvdplay164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DP164_INNER" ] && exec env DP164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$HERE/../../..; T=$(mktemp -d /tmp/dvdplay164.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
trap 'umount /persist 2>/dev/null; rm -rf $T' EXIT
# rpk's stand-in: $T/pkg is none (no index), avail or inst; $T/upd an update the Library offers
cat > $T/rpk <<EOF
#!/bin/sh
echo "\$*" >> $T/rpk.log
S=\$(cat $T/pkg 2>/dev/null || echo none)
case "\$1" in
refresh) echo "Refreshed.";;
info) [ "\$2" = rudolf-dvdcss ] || exit 1
	case \$S in
	none) echo 'rpk: no package called "rudolf-dvdcss"' >&2; exit 1;;
	avail) printf 'name       rudolf-dvdcss\nversion    %s\nkind       dvdcss\ntitle      DVD playback (libdvdcss)\n(not installed)\n' "\$(cat $T/upd 2>/dev/null || echo 1.4.3-1)";;
	inst) printf 'name       rudolf-dvdcss\nversion    1.4.3-1\nkind       dvdcss\ndvdcss     1.4.3\n'; [ -f $T/upd ] && printf 'update     %s\n' "\$(cat $T/upd)";;
	esac;;
install) [ "\$2" = --dvdcss ] || { echo "an administrator installs it"; exit 1; }; echo inst > $T/pkg; rm -f $T/upd; $T/dvdcss build; exit 0;;
remove) echo avail > $T/pkg; $T/dvdcss remove;;
esac
EOF
cat > $T/dvdcss <<EOF
#!/bin/sh
echo "\$*" >> $T/dvdcss.log
case "\$1" in
status) if [ -f $T/built ]; then echo '{"ok":true,"installed":true,"version":"1.4.3","package":"1.4.3-1","built":1765500000,"sha256":"'\$(printf %064d 7)'","last":""}'
	else echo '{"ok":true,"installed":false,"version":"","package":"","built":0,"sha256":"","last":"'\$(cat $T/last 2>/dev/null)'"}'; fi;;
build) [ -f $T/buildfail ] && { echo "1765500000 refused: the download is not the pinned SHA-256" > $T/last; echo "refused: the download is not the pinned SHA-256"; exit 1; }; touch $T/built; echo "built";;
remove) rm -f $T/built;;
esac
EOF
chmod 755 $T/rpk $T/dvdcss
gcc -O2 -w -DFRESH_TTL=60 -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/rpk\"" -DRU_BIN="\"$T/rpk\"" -DDVDCSS_RPK="\"$T/rpk\"" -DDVDCSS_BIN="\"$T/dvdcss\"" -o $T/t $HERE/fixtures/freshapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/rpk\"" -DRU_BIN="\"$T/rpk\"" -DDVDCSS_RPK="\"$T/rpk\"" -DDVDCSS_BIN="\"$T/none\"" -o $T/t0 $HERE/fixtures/freshapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mkdir -p $T/root; node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
APW=$(node -e "console.log(require('$T/keys.json').Ann.pw)"); BPW=$(node -e "console.log(require('$T/keys.json').Bob.pw)")
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { $T/t $T/ls.json "$@"; }
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }
J=/run/rudolf; H=/persist/var/log/health.log
jobwait() { i=0; while [ ! -e $J/job.status ] && [ $i -lt 100 ]; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done; cat $J/job.status 2>/dev/null; }
installs() { awk '/^install/{n++}END{print n+0}' $T/rpk.log 2>/dev/null || echo 0; }
: > $T/e

o=$(t "GET discs/playback")
ok "1. what is offered, with no Library index yet: nothing offered, nothing built, where it would come from (no password needed)" "$(has "$o" '200')$(has "$o" '"offered":false')$(has "$o" '"installed":false,"version":""')$(has "$o" '"from":"download.videolan.org"')$(has "$o" '"job":false')" "$o"
echo avail > $T/pkg; o=$(t "GET discs/playback")
ok "2. ...the Library offers it: its version, not installed, nothing built" "$(has "$o" '"offered":true,"installed":false,"version":"1.4.3-1"')$(has "$o" '"built":{"ok":true,"installed":false')" "$o"
o=$(t "GET discs/playback?op=install"); timeout 0.5 tail -f /dev/null
ok "3. a GET with op=install only reads: nothing installed, no job" "$(has "$o" '200')$([ "$(installs)" = 0 ] && echo 1 || echo 0)$([ ! -e $J/job.name ] && echo 1 || echo 0)" "$o $(cat $T/rpk.log 2>/dev/null)"
o=$(t "POST discs/playback?op=install <$T/e")
ok "4. installing with nothing: refused before its own code (Part 12's list: 403 with fresh), no job" "$(has "$o" '403')$(has "$o" '"fresh":"discs/playback"')$(has "$o" 'Install or remove DVD playback (libdvdcss)')$([ "$(installs)" = 0 ] && echo 1 || echo 0)$([ ! -e $J/job.name ] && echo 1 || echo 0)" "$o"
body Bob "$BPW"; o=$(t "POST discs/playback?op=install <$T/b")
ok "5. ...a standard account with its own right password: refused, no job" "$(has "$o" '403')$([ ! -e $J/job.name ] && echo 1 || echo 0)" "$o"
body Ann wrong; o=$(t "POST discs/playback?op=install <$T/b")
ok "6. ...an administrator with a wrong password: refused, no job" "$(has "$o" '403')$(has "$o" 'Wrong password')$([ ! -e $J/job.name ] && echo 1 || echo 0)" "$o"
body Ann "$APW"; o=$(t "POST discs/playback?op=build <$T/b"; t "POST discs/playback <$T/b")
ok "7. ...an op that is neither install nor remove: 400 twice, no job" "$([ "$(echo "$o" | grep -c '400')" = 2 ] && echo 1 || echo 0)$([ ! -e $J/job.name ] && echo 1 || echo 0)" "$o"
o=$(t "POST discs/playback?op=install <$T/b"); st=$(jobwait)
ok "8. an administrator's name and password: one job (dvdcss): the index refreshed, then rpk install --dvdcss rudolf-dvdcss, built, ended 0" "$(has "$o" '200')$([ "$(cat $J/job.name)" = dvdcss ] && echo 1 || echo 0)$([ "$st" = 0 ] && echo 1 || echo 0)$([ "$(grep -v '^info' $T/rpk.log | tr '\n' '|')" = 'refresh|install --dvdcss rudolf-dvdcss|' ] && echo 1 || echo 0)$(grep -qx build $T/dvdcss.log && echo 1 || echo 0)$(grep -q 'DVD playback is ready.' $J/job.log && echo 1 || echo 0)" "$o st=$st $(cat $T/rpk.log | tr '\n' '|') $(cat $J/job.log)"
ok "9. ...said in the security log: who, and that it is fetched from VideoLAN" "$(grep -q 'DVD playback (libdvdcss) installed by Ann: its source is fetched from download.videolan.org' $H && echo 1 || echo 0)$(! grep -q "$APW" $H && echo 1 || echo 0)" "$(tail -3 $H)"
o=$(t "GET discs/playback")
ok "10. afterwards: the package installed (libdvdcss 1.4.3), the library built, no job running" "$(has "$o" '"offered":true,"installed":true,"version":"1.4.3-1","update":"","libdvdcss":"1.4.3"')$(has "$o" '"built":{"ok":true,"installed":true,"version":"1.4.3"')$(has "$o" '"job":false')" "$o"
rm -f $J/job.status; o=$(t "GET discs/playback"); o2=$(t "POST discs/playback?op=remove <$T/b")
ok "11. while its job runs: GET says so, and another install or remove is refused (409)" "$(has "$o" '"job":true')$(has "$o2" '409')" "$o | $o2"
echo 0 > $J/job.status; : > $T/rpk.log; : > $T/dvdcss.log; rm -f $T/built; touch $T/buildfail
o=$(t "POST discs/playback?op=install <$T/b"); st=$(jobwait)
ok "12. installed but not built (a build that failed): built again, not installed again; the failure ends the job 1, with why" "$(has "$o" '200')$([ "$st" = 1 ] && echo 1 || echo 0)$([ "$(installs)" = 0 ] && echo 1 || echo 0)$(grep -qx build $T/dvdcss.log && echo 1 || echo 0)$(grep -q 'not the pinned SHA-256' $J/job.log && echo 1 || echo 0)" "st=$st $(cat $T/rpk.log | tr '\n' '|') $(cat $J/job.log)"
o=$(t "GET discs/playback"); ok "13. ...GET tells the package installed, the library not built, and the build's last word" "$(has "$o" '"installed":true,"version":"1.4.3-1"')$(has "$o" '"built":{"ok":true,"installed":false')$(has "$o" 'not the pinned SHA-256')" "$o"
rm -f $T/buildfail; echo 1.6.0-1 > $T/upd; : > $T/rpk.log
o=$(t "GET discs/playback"); o2=$(t "POST discs/playback?op=install <$T/b"); st=$(jobwait)
ok "14. an update the Library offers: said (update), and installing it goes through rpk install --dvdcss" "$(has "$o" '"update":"1.6.0-1"')$([ "$st" = 0 ] && echo 1 || echo 0)$(grep -qx 'install --dvdcss rudolf-dvdcss' $T/rpk.log && echo 1 || echo 0)" "$o st=$st $(cat $T/rpk.log | tr '\n' '|')"
: > $T/rpk.log; o=$(t "POST discs/playback?op=remove <$T/b"); st=$(jobwait)
ok "15. removed by an administrator: rpk remove rudolf-dvdcss, the library gone, said in the security log" "$(has "$o" '200')$([ "$st" = 0 ] && echo 1 || echo 0)$(grep -qx 'remove rudolf-dvdcss' $T/rpk.log && echo 1 || echo 0)$([ ! -e $T/built ] && echo 1 || echo 0)$(grep -q 'DVD playback (libdvdcss) removed by Ann' $H && echo 1 || echo 0)" "$o st=$st"
o=$(t "POST discs/playback?op=remove <$T/e"); ok "16. removing with nothing: refused (fresh)" "$(has "$o" '"fresh":"discs/playback"')" "$o"
: > $T/rpk.log; o=$(t "POST pkg/install?name=rudolf-dvdcss <$T/e"); jobwait >/dev/null
ok "17. the Packages app's ordinary install never gives --dvdcss (rpk refuses it there: dvdcss164_t.sh)" "$(has "$o" '200')$(! grep -q -- '--dvdcss' $J/job.sh && echo 1 || echo 0)$(grep -q 'rpk install rudolf-dvdcss' $J/job.sh && echo 1 || echo 0)" "$o $(cat $J/job.sh)"
o=$($T/t0 $T/ls.json "GET discs/playback" "POST discs/playback?op=install <$T/b"); ok "18. no builder in this Rudolf OS: 404, nothing run" "$([ "$(echo "$o" | grep -c '404')" = 2 ] && echo 1 || echo 0)" "$o"
P=$TOP/iso/sys/rudolfd-confine-pure.h
st=$(awk '/CONFINE_START/,/NULL/' $P); rt=$(awk '/CONFINE_ROOTD/,/NULL/' $P)
ok "19. confinepure: discs/playback starts programs, never narrow; discs/* still narrow with rudolf-rootd; the list current" "$(has "$st" '"discs/playback"')$(has "$rt" '"discs/*"')$(python3 $TOP/iso/systools/confinepure.py >/dev/null && echo 1 || echo 0)" "$(python3 $TOP/iso/systools/confinepure.py)"
ok "20. winapi: the page asks for discs/playback (Native's Media Player may), the list current; Part 12's list has it" "$(grep -q '"discs/playback"' $TOP/iso/sys/rudolfd-winapi.h && echo 1 || echo 0)$(python3 $TOP/iso/systools/winapi.py >/dev/null && echo 1 || echo 0)$(grep -q '{ "discs/playback", FQ_ALL, FR_ADMIN' $TOP/iso/sys/rudolfd-fresh.inc && echo 1 || echo 0)" "$(python3 $TOP/iso/systools/winapi.py)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
