#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 16, item 14): a text message is sent once, and "not sent" is said only when that is known. rudolfd's
# mobile/sms/send with a key (compiled from rudolfd.c), the modem script and the real mmcli, against the stand-in ModemManager made to
# answer late, never, with a refusal, or to die while it sends (../mmstub.c, smsend=). The stand-in counts what it was asked to send.
# No modem and no real message. The script's waits are made short (RUDOLF_SMS_WAIT, RUDOLF_SMS_ASK: 60 and 180 seconds in Rudolf OS).
# Needs root, node, dbus-daemon, mmcli, libmm-glib-dev.   [MODEM_SHELL="busybox sh"] sh smsonce165_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$SMS165_INNER" ] && exec env SMS165_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); M=$HERE/../../sys/root/usr/lib/rudolf/modem; T=$(mktemp -d /tmp/sms165.XXXXXX)
MMSTUB_HERE=$HERE/x; . $HERE/mmstub.sh
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
trap 'mmstub_down; rm -rf $T' EXIT
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-40} ]; do eval "$1" && return 0; nap 0.25; i=$((i+1)); done; return 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf $T/b $T/p; K=/run/rudolf/sms-keys
export RUDOLF_MODEM_PERSIST=$T/p RUDOLF_MODEM_LOG=$T/mlog RUDOLF_RUN=/run/rudolf RUDOLF_SMS_WAIT=2 RUDOLF_SMS_ASK=6
echo "add 0 iccid=8901260123456789012 enabled=1 report=0" > $T/init
mmstub_up $T/mm $T/init || exit 0
gcc -O2 -w -DMODEM_SH="\"${MODEM_SHELL:-sh} $M\"" -DMOBILE_RUN="\"/run/rudolf\"" -o $T/api $HERE/fixtures/mobileapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
a() { $T/api $T/ls.json /run/rudolf "$@"; }
printf '{"number":"+15552223333","text":"the secret words"}' > $T/b.json
send() { a "POST mobile/sms/send?id=0&key=$1 <$T/b.json"; }
ask() { a "GET mobile/sms/send?key=$1"; }
sends() { grep -c ' Send parts=' $MMS_D/calls; }
has() { case "$1" in *"$2"*) echo 1;; esac; }
echo uAnn > /run/rudolf/home-session

o=$(send aaaaaaaa1); o2=$(send aaaaaaaa1); o3=$(ask aaaaaaaa1)
ok "1. sent, with its key: once, and the same key asked again is answered 'sent' with the modem's number" "$([ "$(has "$o" '"state":"sent","modem":0,"id":0')" = 1 ] && [ "$o" = "$o2" ] && [ "$o" = "$o3" ] && [ "$(sends)" = 1 ] && echo 1)" "$o $o2 $o3 $(sends)"
ok "2. what is kept: root's alone, no number and no text in it" "$([ "$(stat -c %a $K)" = 700 ] && [ "$(stat -c %a $K/uAnn.aaaaaaaa1)" = 600 ] && ! grep -rq 'secret\|555222' /run/rudolf && ! grep -q 'secret\|555222' $T/mlog 2>/dev/null && echo 1)" "$(ls -laR /run/rudolf)"
mmstub_cmd "set 0 smsend=late smsms=1200"; : > $MMS_D/calls
for j in 1 2 3 4 5 6; do send bbbbbbbb1 > $T/o$j & eval "p$j=$!"; done; wait $p1 $p2 $p3 $p4 $p5 $p6
ok "3. the same key six times at the same time: one message" "$([ "$(sends)" = 1 ] && [ "$(cat $T/o? | grep -c '"state":"sent"')" = 1 ] && [ "$(cat $T/o? | grep -c '"state":"sending"')" = 5 ] && echo 1)" "$(sends) $(cat $T/o?)"
mmstub_cmd "set 0 smsms=3500"; : > $MMS_D/calls; o=$(send cccccccc1); o2=$(ask cccccccc1); w8 "ask cccccccc1 | grep -q '\"state\":\"sent\"'" 20; o3=$(ask cccccccc1)
ok "4. an answer later than the wait: 'sending', never 'not sent', and 'sent' when it comes" "$([ "$(has "$o$o2" '"failed"')" != 1 ] && [ "$(has "$o" '"state":"sending"')" = 1 ] && [ "$(has "$o3" '"state":"sent"')" = 1 ] && [ "$(sends)" = 1 ] && echo 1)" "$o $o2 $o3"
mmstub_cmd "set 0 smsend=lost"; : > $MMS_D/calls; o=$(send dddddddd1); w8 "ask dddddddd1 | grep -q unknown" 40; o2=$(ask dddddddd1); o3=$(send dddddddd1); ID=$(echo "$o2" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
ok "5. sent, and the modem never answers: 'unknown' with the modem's number, and the key starts nothing more" "$([ "$(has "$o" '"state":"sending"')" = 1 ] && [ "$(has "$o2" '"state":"unknown"')" = 1 ] && [ "$o2" = "$o3" ] && [ -n "$ID" ] && [ "$(sends)" = 1 ] && echo 1)" "$o $o2 $o3"
o=$(a "GET mobile/sms?id=0"); ok "...whose own list says what became of it (the Messages app reads it there)" "$(echo "$o" | sed 's/^HTTP[^|]*|//' | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).messages.some(x=>x.id==$ID&&x.sms.properties.state=='sent')?1:0))")" "$o"
mmstub_cmd "set 0 smsend=busy"; o=$(send eeeeeeee1)
ok "6. refused because the network's time ran out: not known" "$(has "$o" '"state":"unknown"')" "$o"
mmstub_cmd "set 0 smsend=ok reg=searching"; : > $MMS_D/calls; o=$(send ffffffff1); o2=$(send ffffffff1)
ok "7. the modem says no: 'failed', with its reason, and the key starts nothing more" "$([ "$(has "$o" '"state":"failed"')" = 1 ] && [ "$(has "$o" 'not registered')" = 1 ] && [ "$o" = "$o2" ] && [ "$(sends)" = 1 ] && echo 1)" "$o $o2"
mmstub_cmd "set 0 reg=home"; : > $MMS_D/calls; o=$(a "POST mobile/sms/send?id=9&key=gggggggg1 <$T/b.json"); ok "8. no such modem: never asked, 'failed'" "$([ "$(has "$o" '"state":"failed"')" = 1 ] && [ "$(has "$o" 'no such modem')" = 1 ] && [ "$(sends)" = 0 ] && echo 1)" "$o"
echo uBob > /run/rudolf/home-session; o=$(ask aaaaaaaa1); : > $MMS_D/calls; o2=$(send aaaaaaaa1)
ok "9. another account: told nothing of that key, and its own message with the same one is its own" "$([ "$(has "$o" '"state":"none"')" = 1 ] && [ "$(has "$o" '"id"')" != 1 ] && [ "$(has "$o2" '"state":"sent"')" = 1 ] && [ "$(sends)" = 1 ] && echo 1)" "$o $o2"
echo '../../x' > /run/rudolf/home-session; o=$(send hhhhhhhh1); ok "...a session that names no account is kept apart, inside the folder" "$([ -e $K/_.hhhhhhhh1 ] && echo 1)" "$o $(ls $K)"
echo uAnn > /run/rudolf/home-session; : > $MMS_D/calls
o=$(a "POST mobile/sms/send?id=0&key=..%2fabcdefgh <$T/b.json" "POST mobile/sms/send?id=0&key=short <$T/b.json" "GET mobile/sms/send?key=a.b.c.d.e.f" "GET mobile/sms/send?key=$(printf 'a%.0s' $(seq 65))" "POST mobile/sms/send?id=0&key=;reboot;aaaa <$T/b.json")
ok "10. a key that is not one: refused, nothing sent" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 5 ] && [ "$(sends)" = 0 ] && echo 1)" "$o"
o=$(ask zzzzzzzz9); o2=$(a "GET mobile/sms/send?id=0"); ok "11. looking up never sends: a key not seen is 'none'; without a key, POST" "$([ "$(has "$o" '"state":"none"')" = 1 ] && [ "$(has "$o2" 'HTTP/1.1 405')" = 1 ] && [ "$(sends)" = 0 ] && [ ! -e $K/uAnn.zzzzzzzz9 ] && echo 1)" "$o $o2"
i=0; while [ $i -lt 230 ]; do : > $K/uAnn.old$(printf %05d $i); i=$((i+1)); done; touch -d '2 hours ago' $K/uAnn.old*; o=$(send iiiiiiii1)
ok "12. an account's newest 200 are kept, and no other account's are touched" "$([ "$(ls $K | grep -c '^uAnn\.')" = 200 ] && [ -e $K/uAnn.iiiiiiii1 ] && [ -e $K/uAnn.dddddddd1 ] && [ -e $K/uBob.aaaaaaaa1 ] && echo 1)" "$(ls $K | grep -c '^uAnn\.') $(ls $K | grep -v old)"
echo "sending 0 3 " > $K/uAnn.jjjjjjjj1; o=$(ask jjjjjjjj1); touch -d '5 minutes ago' $K/uAnn.jjjjjjjj1; o2=$(ask jjjjjjjj1)
ok "13. left at 'sending' by a service that went away: 'unknown' after its time, never 'not sent'" "$([ "$(has "$o" '"state":"sending"')" = 1 ] && [ "$(has "$o2" '"state":"unknown"')" = 1 ] && echo 1)" "$o $o2"
: > $MMS_D/calls; printf '{"number":"+15550000001","text":"one"}' > $T/b1.json; printf '{"number":"+15550000002","text":"three"}' > $T/b2.json
a "POST mobile/sms/send?id=0&key=kkkkkkkk1 <$T/b1.json" > $T/o1 & p1=$!; a "POST mobile/sms/send?id=0&key=kkkkkkkk2 <$T/b2.json" > $T/o2 & p2=$!; wait $p1 $p2
ok "14. two messages at the same time: each its own number and text" "$(grep -q 'number=+15550000001 text-length=3 ' $MMS_D/calls && grep -q 'number=+15550000002 text-length=5 ' $MMS_D/calls && [ "$(sends)" = 2 ] && echo 1)" "$(mmstub_log)"
mmstub_cmd "set 0 smsend=lost"; o=$(a "POST mobile/sms/send?id=0 <$T/b.json"); mmstub_cmd "set 0 smsend=ok"; o2=$(a "POST mobile/sms/send?id=0 <$T/b.json")
ok "15. without a key: as before, but an answer that did not come is not called 'not sent'" "$([ "$(has "$o" '|{"ok":false')" = 1 ] && [ "$(has "$o" 'may have been sent')" = 1 ] && [ "$(has "$o" 'not sent')" != 1 ] && [ "$(has "$o2" '"ok":true,"id":')" = 1 ] && ! ls /run/rudolf/sms/own* >/dev/null 2>&1 && echo 1)" "$o $o2"
mmstub_cmd "set 0 smsend=die"; o=$(send llllllll1); w8 "ask llllllll1 | grep -q unknown" 30; o2=$(ask llllllll1); o3=$(send mmmmmmmm1)
ok "16. ModemManager goes away while it sends: not known; the next message, with none there: 'failed'" "$([ "$(has "$o$o2" '"failed"')" != 1 ] && [ "$(has "$o2" '"state":"unknown"')" = 1 ] && [ "$(has "$o3" '"state":"failed"')" = 1 ] && echo 1)" "$o $o2 $o3"
nap 7; ok "17. nothing left behind: no number, no text, no file of the script's" "$(! grep -rq 'secret\|555222' /run/rudolf && ! ls /run/rudolf/sms-req* /run/rudolf/sms/o* $K/.n* >/dev/null 2>&1 && echo 1)" "$(ls -aR /run/rudolf | head -40)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
