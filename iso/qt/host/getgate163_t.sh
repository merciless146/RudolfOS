#!/bin/sh
# 1.6.3 (N39, the hardware session of 2026-11-29, the Vivobook on 1.6.3.261129): Settings › Update and recovery said "The system
# extensions could not be read." although rpk sysext-status, run as root, answered. rudolfd's api() answers every GET it has
# not handled yet with 400 "use POST" (its "---- actions ----" line), and the requests below were handed on only after it:
# each of their GETs was refused before its own code read it (on Chromium and Native alike; the tests' stand-ins for rudolfd
# answered them, so no page test saw it). Through api() itself (fixtures/apiroute.c, rudolfd.c compiled with stand-ins for
# rpk, the extensions', graphics driver's and game mode's scripts): each GET the page and the native apps make is answered by
# its own code, and each action sent as a GET is still refused without anything run. No root needed.
#   sh getgate163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/getgate163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { s=$1; shift; for x in "$@"; do case "$s" in *"$x"*) ;; *) echo 0; return;; esac; done; echo 1; }   # (every one of them in it)
for s in fakerpk fakesx fakegpu fakegm; do printf '#!/bin/sh\necho "%s $*" >> %s/ran.log\necho "{\\"ok\\":true,\\"by\\":\\"%s $1\\"}"\n' $s $T $s > $T/$s; chmod 755 $T/$s; done
printf '#!/bin/sh\necho "fakegpu $*" >> %s/ran.log\n[ "$1" = licence ] && echo "Licence text" || echo "{\\"ok\\":true,\\"by\\":\\"fakegpu $1\\"}"\n' $T > $T/fakegpu
gcc -O1 -w -DSX_RPK="\"$T/fakerpk\"" -DSX_SH="\"$T/fakesx\"" -DGPU_SH="\"$T/fakegpu\"" -DGM_SH="\"$T/fakegm\"" -o $T/api $HERE/fixtures/apiroute.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
api() { $T/api "$@"; }

# the GETs (settings_upd.c, sysext60.js; keyring60.js; the Oracle's passwords; gpudrv61.js; game mode)
o=$(api "GET sysext/status"); ok "1. GET sysext/status: rpk sysext-status's answer (Settings › Update and recovery › System extensions)" "$(has "$o" '200 OK' '"by":"fakerpk sysext-status"')" "$o"
o=$(api "GET keyring/list"); ok "2. GET keyring/list: the keyring's answer, not 400 \"use POST\"" "$(has "$o" '200 OK' '"signedIn":')" "$o"
o=$(api "GET oracle/pw/list"); ok "3. GET oracle/pw/list: the passwords' answer, not 400 \"use POST\"" "$(has "$o" '200 OK' '"signedIn":')" "$o"
o=$(api "GET gpu/driver" "GET gpu/driver/licence"); ok "4. GET gpu/driver and gpu/driver/licence: the graphics driver script's answers" "$(has "$o" '"by":"fakegpu status"' 'Licence text')" "$o"
o=$(api "GET game/status"); ok "5. GET game/status: game mode's answer" "$(has "$o" '200 OK' '"by":"fakegm status"')" "$o"
o=$(api "GET sysext/status" "GET keyring/list" "GET oracle/pw/list" "GET gpu/driver" "GET game/status"); ok "6. none of them answered 400 \"use POST\"" "$(has "$o" 'use POST' | tr 01 10)" "$o"

# the actions still need POST: refused as GETs, nothing run
: > $T/ran.log
o=$(api "GET sysext/install?name=usbprint" "GET sysext/skip-once" "GET gpu/driver/set?to=nvidia" "GET gpu/driver/ack" "GET game/on?src=page&kind=page" "GET game/set?enabled=0" "GET oracle/pw/get" "GET oracle/pw/del")
ok "7. their actions sent as GETs are refused (405 or 404), as before" "$([ "$(echo "$o" | grep -cE '^HTTP/1.1 40[45] ')" = 8 ] && echo 1)" "$o"
o2=$(api "GET keyring/forget?id=x"); ok "...keyring/forget as a GET: at most the list (nobody signed in here), nothing removed" "$(has "$o2" '"items":[]' | grep -q 1 && ! echo "$o2" | grep -q removed && echo 1)" "$o2"
ok "...and nothing was run for them" "$([ ! -s $T/ran.log ] && echo 1)" "$(cat $T/ran.log)"
# what api() keeps for POST only stays so
o=$(api "GET proc/end?pid=1"); ok "8. a request only POST may make is still refused as a GET (400 \"use POST\")" "$(has "$o" '400' 'use POST')" "$o"
# (the follow-up: the reads below api()'s line that the page also asks with a GET -- the hardware session's list)
for q in accounts/users sys/stable print/usb orawin/session torwin/session web/fedcm audio audio/mics ai/facts; do
	o=$(api "GET $q"); ok "9. GET $q reaches its own code (whatever it answers, not 400 \"use POST\")" "$(echo "$o" | grep -q 'use POST' || echo 1)" "$o"; done
o=$(api "GET audio?card=1" "GET audio/mic?name=x" "GET sys/check" "GET sys/tostable" "GET accounts/userx")
ok "10. ...while the actions beside them stay POST only: choosing a sound card or a microphone, an update check, going back to stable" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400 .*|.*use POST')" = 5 ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
