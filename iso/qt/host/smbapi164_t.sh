#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 23, step 2; the owner's decisions of 2026-12-20): rudolfd's share/... requests (rudolfd-smb.inc)
# through api() itself (fixtures/smbapi.c), with stand-in root helpers "smb" and "network" that write down what they are given:
# an administrator's approval each time (whatever Settings' switch says), the share password only on the helper's standard input,
# the account's own folders as its home's paths, the default route's network only (never a VPN's), the firewall opened and closed
# with the server, the network marked private (asked on first share; the gateway's address with the Wi-Fi's name; a public one
# never shares; leaving it stops sharing), the drop-down's stop at the lock (and start again at unlock) or at sign-out only, and sign-out stopping it.
# Accounts: Ann an administrator (1001), Bob a standard account (1002). Needs root (a private mount namespace) and node.
#   sh smbapi164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in node gcc; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -z "$SMB_INNER" ] && exec env SMB_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/smbapi.XXXXXX); chmod 755 $T
mkdir -p $T/root
# the stand-in helpers: each call's words, and its standard input, written down; smb answers as the real one does
cat > $T/root/smb <<EOF
#!/bin/sh
in=\$(cat); printf '%s\n' "\$*" >> $T/smb.log; printf '%s\n--\n' "\$in" >> $T/smb.in
case "\$1" in
start) echo running > $T/state; echo '{"running":true,"pid":4242,"shares":1}';;
stop) rm -f $T/state; echo '{"running":false}';;
status) [ -f $T/state ] && echo '{"running":true,"pid":4242}' || echo '{"running":false,"pid":0}';;
passwd) [ \${#in} -ge 8 ] || exit 2; : > $T/pw; echo '{"password":true}';;
check) [ -f $T/pw ] && echo '{"password":true}' || echo '{"password":false}';;
esac
EOF
printf '#!/bin/sh\nif [ "$1" = metered-state ]; then cat %s/netstate; exit 0; fi\necho "$*" >> %s/network.log\n' $T $T > $T/root/network; chmod 755 $T/root/smb $T/root/network
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/t $HERE/fixtures/smbapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log /persist/etc; touch /run/rudolf/persistent
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); APW=$(k Ann pw); printf '%s 1001\n%s 1002\n' "$A" "$(k Bob id)" > $T/map
# the network: the default route on eth0 (as a home network), or on tun0 (a VPN)
printf 'Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT\neth0\t00000000\t0128A8C0\t0003\t0\t0\t0\t00000000\t0\t0\t0\n' > $T/route
printf 'Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT\ntun0\t00000000\t00000000\t0001\t0\t0\t0\t00000000\t0\t0\t0\n' > $T/route-vpn
# its gateway (192.168.40.1) and what netplug says of it: the home Wi-Fi "Hearth"
arp() { printf 'IP address       HW type     Flags       HW address            Mask     Device\n192.168.40.1     0x1         0x2         %s     *        eth0\n192.168.40.23    0x1         0x2         02:11:22:33:44:55     *        eth0\n192.168.40.24    0x1         0x0         00:00:00:00:00:00     *        eth0\n' "$1" > $T/arp; }
arp AA:BB:CC:DD:EE:01
echo '{"ok":true,"connected":true,"if":"eth0","kind":"wifi","key":"wifi:Hearth","name":"Hearth","metered":false}' > $T/netstate
echo 0123456789abcdef0123456789abcdef > $T/machine-id
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { FSU_MAP=$T/map SMB_ROUTE=${ROUTE:-$T/route} SMB_ARP=$T/arp SMB_PROF=$T/netprofile SMB_HOSTF=$T/computer-name SMB_MID=$T/machine-id SMB_STOPON=$T/stopon $T/t $T/home $T/ls.json "$@" 2>>$T/err; }
grant() { node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1]}))" "$APW" > $T/gb; t "POST fresh/grant?for=$1 <$T/gb" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
TAB=$(printf '\t')
printf 'name ann\nshare Docs%sDocuments%s0%s0\n' "$TAB" "$TAB" "$TAB" > $T/b0
printf 'name ann\nnetwork private\nshare Docs%sDocuments%s0%s0\n' "$TAB" "$TAB" "$TAB" > $T/b1
printf 'name ann\npassword Corr3ct horse!\nshare Docs%sDocuments%s0%s0\nshare Pics%sPictures/2026%s1%s0\nshare Open%sMusic%s1%s1\n' "$TAB" "$TAB" "$TAB" "$TAB" "$TAB" "$TAB" "$TAB" "$TAB" "$TAB" > $T/b2
: > $T/e

o=$(t "GET share/served"); ok "1. nobody signed in: refused (sharing is an account's)" "$(has "$o" '403')" "$o"
echo "$A" > /run/rudolf/home-session
o=$(t "POST share/serve <$T/b2"); ok "2. share/serve without an administrator's approval: 403, nothing started" "$(has "$o" '403')$(has "$o" '"fresh":"share/serve"')$([ ! -s $T/smb.log ] && echo 1)" "$o"
echo off > /persist/etc/rudolf-fresh
o=$(t "POST share/serve <$T/b2"); ok "3. ...the same with Settings' 'Ask again' switch off (the owner: approval each time)" "$(has "$o" '403')$([ ! -s $T/smb.log ] && echo 1)" "$o"
rm -f /persist/etc/rudolf-fresh
for bad in 'share Up\t../Bob\t0\t0' 'share Hid\t.ssh\t0\t0' 'share Abs\t/etc\t0\t0' 'share Var\tDocuments/%H\t0\t0' 'share X\tDocuments\t2\t0' 'something else'; do
  printf "name ann\n%b\n" "$bad" > $T/bb; G=$(grant share/serve); o=$(t "POST share/serve <$T/bb !$G"); [ "$(has "$o" '400')" = 1 ] || { echo "  (accepted: $bad: $o)"; BADOK=0; }
done
ok "4. refused (400) with approval: .. out of the home, a hidden folder, an absolute path, a Samba variable, RW not 0/1, an unknown line" "${BADOK:-1}$([ ! -s $T/smb.log ] && echo 1)" "$(cat $T/smb.log 2>/dev/null)"
G=$(grant share/serve); o=$(t "POST share/serve <$T/b0 !$G")
ok "5a. a network never marked (the owner: ask on first share): 409, asked by name, nothing started, nothing kept" "$(has "$o" '409')$(has "$o" '"ask":"network"')$(has "$o" '"network":"Hearth"')$([ ! -s $T/smb.log ] && echo 1)$([ ! -e $T/netprofile ] && echo 1)" "$o"
o=$(t "GET share/network"); ok "5b. share/network: the network, not marked" "$(has "$o" '"name":"Hearth"')$(has "$o" '"profile":""')$(has "$o" '"connected":true')" "$o"
G=$(grant share/serve); o=$(t "POST share/serve <$T/b1 !$G")
ok "5c. ...answered private in the approval: kept (the Wi-Fi's name and its gateway's address together)" "$(grep -qx "private${TAB}wifi:Hearth|gw:aa:bb:cc:dd:ee:01" $T/netprofile && echo 1)" "$(cat $T/netprofile 2>/dev/null)"
ok "5. a share with a password, no share password set yet: 409, asked for first; the server not started" "$(has "$o" '409')$(has "$o" 'share password first')$(! grep -q '^start' $T/smb.log && echo 1)" "$o"
: > $T/smb.log; : > $T/smb.in
G=$(grant share/serve); o=$(t "POST share/serve <$T/b2 !$G")
ok "6. approved, with a share password: served (200, running, three shares listed by their folders in the home)" "$(has "$o" '200')$(has "$o" '"running":true')$(has "$o" '"path":"Pictures/2026"')$(has "$o" '"guest":true')$(has "$o" '"iface":"eth0"')" "$o"
ok "7. the share password went to the helper's standard input only (never its arguments)" "$(grep -q '^passwd acct1001$' $T/smb.log && echo 1)$(grep -q 'Corr3ct horse!' $T/smb.in && echo 1)$(! grep -q 'Corr3ct' $T/smb.log && echo 1)$(! grep -rq 'Corr3ct' /run/rudolf /persist 2>/dev/null && echo 1)" "$(cat $T/smb.log)"
ok "8. the helper given the account's own paths, on the default route's network" "$(grep -q '^iface eth0$' $T/smb.in && echo 1)$(grep -q "^share Docs${TAB}/home/acct1001/Documents${TAB}0${TAB}0$" $T/smb.in && echo 1)$(grep -q "^share Pics${TAB}/home/acct1001/Pictures/2026${TAB}1${TAB}0$" $T/smb.in && echo 1)$(grep -q "^start acct1001$" $T/smb.log && echo 1)" "$(cat $T/smb.in)"
ok "9. the firewall opened for that network only (network firewall smb on eth0), and said in the health log" "$(grep -q '^firewall smb on eth0$' $T/network.log && echo 1)$(grep -q 'sharing 3 folders on eth0 (allowed by Ann)' /persist/var/log/health.log && echo 1)" "$(cat $T/network.log) $(tail -2 /persist/var/log/health.log)"
o=$(t "GET share/served"); ok "10. share/served: the list, the sign-in name, the network, the setting (sign-out by default)" "$(has "$o" '"user":"ann"')$(has "$o" '"stopon":"signout"')$(has "$o" '"password":true')" "$o"
: > $T/smb.log; o=$(t LOCK); ok "11. the screen locks with the setting at sign-out: sharing goes on" "$(! grep -q stop $T/smb.log && echo 1)" "$(cat $T/smb.log)"
o=$(t "POST share/stopon?v=lock"); ok "12. the drop-down set to 'when the screen locks'" "$(has "$o" '"stopon":"lock"')" "$o"
: > $T/smb.log; : > $T/network.log; : > $T/smb.in; t LOCK >/dev/null; o=$(t "GET share/served")
ok "13. ...the screen locks: the server stopped, the firewall closed, the list kept (paused)" "$(grep -q '^stop acct1001$' $T/smb.log && echo 1)$(grep -q '^firewall smb off$' $T/network.log && echo 1)$(has "$o" '"paused":true')$(has "$o" '"path":"Documents"')" "$o $(cat $T/smb.log)"
: > $T/smb.log; : > $T/network.log; t UNLOCK >/dev/null; o=$(t "GET share/served")
ok "14. ...unlocked: started again with the same list, without asking again, the firewall opened again" "$(grep -q '^start acct1001$' $T/smb.log && echo 1)$(grep -q "^share Pics${TAB}/home/acct1001/Pictures/2026" $T/smb.in && echo 1)$(grep -q '^firewall smb on eth0$' $T/network.log && echo 1)$(has "$o" '"paused":false')" "$o"
o=$(t "POST share/stopon?v=never"); ok "15. the drop-down takes only its two choices" "$(has "$o" '400')" "$o"
: > $T/smb.log; : > $T/network.log; o=$(t "POST share/unserve")
ok "16. share/unserve: stopped, the firewall closed, the list gone; no approval needed" "$(has "$o" '"running":false')$(grep -q '^stop acct1001$' $T/smb.log && echo 1)$(grep -q '^firewall smb off$' $T/network.log && echo 1)$([ ! -e /run/rudolf/smb-session-1001 ] && echo 1)" "$o"
G=$(grant share/serve); t "POST share/serve <$T/b2 !$G" >/dev/null; : > $T/smb.log; : > $T/network.log; t "SIGNOUT 1001" >/dev/null
ok "17. sign-out stops it: the server, the firewall, the list" "$(grep -q '^stop acct1001$' $T/smb.log && echo 1)$(grep -q '^firewall smb off$' $T/network.log && echo 1)$([ ! -e /run/rudolf/smb-session-1001 ] && echo 1)$(grep -q 'the account signed out' /persist/var/log/health.log && echo 1)" "$(cat $T/smb.log)"
: > $T/smb.log; G=$(grant share/serve); o=$(ROUTE=$T/route-vpn t "POST share/serve <$T/b2 !$G")
ok "18. reached through a VPN: refused (409, said why), nothing left running, the firewall not opened" "$(has "$o" '409')$(has "$o" 'VPN')$(! grep -q '^start' $T/smb.log && echo 1)$(! grep -q 'smb on' $T/network.log && echo 1)" "$o"
printf 'Short' > $T/p1; printf 'Another g00d one\nx' > $T/p2; printf 'Another g00d one' > $T/p3
G=$(grant share/password); o1=$(t "POST share/password <$T/p1 !$G"); G=$(grant share/password); o2=$(t "POST share/password <$T/p2 !$G"); o3=$(t "POST share/password <$T/p3")
: > $T/smb.in; G=$(grant share/password); o4=$(t "POST share/password <$T/p3 !$G")
ok "19. share/password: too short and two lines refused; without approval 403; with it, to the helper's standard input" "$(has "$o1" '400')$(has "$o2" '400')$(has "$o3" '403')$(has "$o4" '200')$(grep -q 'Another g00d one' $T/smb.in && echo 1)" "$o1 | $o2 | $o3 | $o4"
G=$(grant share/serve); t "POST share/serve <$T/b2 !$G" >/dev/null; : > $T/smb.log; : > $T/network.log
o=$(t TICK; t "GET share/served"); ok "20. the 10-second check, on the same network: sharing goes on" "$(has "$o" '"running":true')$(! grep -q stop $T/smb.log && echo 1)$(has "$o" '"network":"Hearth"')" "$o"
arp AA:BB:CC:DD:EE:99; t TICK >/dev/null; o=$(t "GET share/served")
ok "21. a Wi-Fi of the same name with another gateway (a café's 'Hearth'): sharing stopped at the check, the firewall closed" "$(grep -q '^stop acct1001$' $T/smb.log && echo 1)$(grep -q '^firewall smb off$' $T/network.log && echo 1)$(has "$o" '"shares":[]')$(grep -q 'left the network it was allowed on' /persist/var/log/health.log && echo 1)" "$o"
G=$(grant share/serve); o=$(t "POST share/serve <$T/b2 !$G"); ok "22. ...and that network is asked about again (not the home's mark)" "$(has "$o" '"ask":"network"')" "$o"
arp AA:BB:CC:DD:EE:01; G=$(grant share/serve); t "POST share/serve <$T/b2 !$G" >/dev/null; : > $T/smb.log
o=$(t "POST share/network?v=public"); o2=$(t "GET share/served")
ok "23. marked public (no approval needed): sharing on it stops at once" "$(has "$o" '"profile":"public"')$(grep -q '^stop acct1001$' $T/smb.log && echo 1)$(has "$o2" '"shares":[]')" "$o $o2"
G=$(grant share/serve); o=$(t "POST share/serve <$T/b1 !$G"); ok "24. a network marked public never shares, even with an approval answering private" "$(has "$o" '409')$(has "$o" '"public":true')$(grep -q "^public${TAB}" $T/netprofile && echo 1)" "$o"
o=$(t "POST share/network?v=private"); ok "25. marking it private: an administrator's approval each time (403 without)" "$(has "$o" '403')$(has "$o" '"fresh":"share/network"')" "$o"
echo off > /persist/etc/rudolf-fresh; o=$(t "POST share/network?v=private"); rm -f /persist/etc/rudolf-fresh
G=$(grant share/network); o2=$(t "POST share/network?v=private !$G")
ok "26. ...also with Settings' switch off; with one: private" "$(has "$o" '403')$(has "$o2" '"profile":"private"')" "$o | $o2"
o=$(t "POST share/network?v=forget"); o2=$(t "POST share/network?v=home"); ok "27. forget: asked about again; only private, public or forget" "$(has "$o" '"profile":""')$(has "$o2" '400')$(! grep -q Hearth $T/netprofile && echo 1)" "$o | $o2"
o=$(ROUTE=$T/route-vpn t "POST share/network?v=public"); ok "28. a VPN is not a network to mark" "$(has "$o" '409')" "$o"
HX=$(python3 -c "
h=2166136261
for c in b'0123456789abcdef0123456789abcdef': h=((h^c)*16777619)&0xffffffff
print('Rudolf-%04X'%((h>>16)^(h&0xffff)))")
: > $T/smb.in; G=$(grant share/serve); o=$(t "POST share/serve <$T/b1 !$G")
ok "29. the computer's name for the helper (and the finder): Rudolf- and four hex digits from the machine id's hash, never the id" "$(grep -qx "host $HX" $T/smb.in && echo 1)$(has "$o" "\"computer\":\"$HX\"")$(! grep -q 0123456789abcdef $T/smb.in && echo 1)" "$(head -3 $T/smb.in) $o"
echo 'Ann-Laptop' > $T/computer-name; t "POST share/unserve" >/dev/null; : > $T/smb.in; G=$(grant share/serve); t "POST share/serve <$T/b1 !$G" >/dev/null
echo 'bad name!' > $T/computer-name; o=$(t "GET share/served")
ok "30. a name in Settings' file is used (Ann-Laptop); one that is not a computer name is not (the hash's again)" "$(grep -qx 'host Ann-Laptop' $T/smb.in && echo 1)$(has "$o" "\"computer\":\"$HX\"")" "$(head -3 $T/smb.in) $o"
# "only these computers" (the owner, 2026-12-20); sharing is on (30) on Hearth
o=$(t "GET share/allow"); ok "31. share/allow: any computer by default, none listed, the computers seen on this network (a complete ARP entry only)" "$(has "$o" '"mode":"any"')$(has "$o" '"computers":[]')$(has "$o" '"mac":"02:11:22:33:44:55","ip":"192.168.40.23"')$(! has "$o" '00:00:00:00:00:00' | grep -q 1 && echo 1)" "$o"
: > $T/network.log; o=$(t "POST share/allow/only")
ok "32. only these computers (fewer computers: no approval): the firewall at once, nobody yet (none)" "$(has "$o" '"mode":"only"')$(grep -qx 'firewall smb on eth0 none' $T/network.log && echo 1)" "$o $(cat $T/network.log)"
printf '02:11:22:33:44:55\tAnn'"'"'s phone' > $T/a1; o=$(t "POST share/allow/add <$T/a1")
ok "33. adding a computer (more computers): an administrator's approval each time (403 without)" "$(has "$o" '403')$(has "$o" '"fresh":"share/allow/add"')" "$o"
: > $T/network.log; G=$(grant share/allow/add); o=$(t "POST share/allow/add <$T/a1 !$G")
ok "34. ...with it: listed with its name, the firewall lets that address in" "$(has "$o" '"mac":"02:11:22:33:44:55","label":"Ann'"'"'s phone"')$(grep -qx 'firewall smb on eth0 02:11:22:33:44:55' $T/network.log && echo 1)$(grep -q 'computer 02:11:22:33:44:55 allowed on Hearth (allowed by Ann)' /persist/var/log/health.log && echo 1)" "$o $(cat $T/network.log)"
for b in 'not-a-mac' '01:00:5e:00:00:fb' 'ff:ff:ff:ff:ff:ff' "02:11:22:33:44:66\t$(printf 'x%.0s' $(seq 1 41))" "02:11:22:33:44:66\tbad$(printf '\001')"; do printf "$b" > $T/ab; G=$(grant share/allow/add); o=$(t "POST share/allow/add <$T/ab !$G"); has "$o" '400' | grep -q 1 || BADA="$BADA [$b: $o]"; done
ok "35. refused (400): not an address, a group address, broadcast, a name over 40 characters, a control character in it" "$([ -z "$BADA" ] && echo 1)" "$BADA"
printf '02:AA:BB:CC:DD:EE\tDesk PC' > $T/a2; G=$(grant share/allow/add); t "POST share/allow/add <$T/a2 !$G" >/dev/null
: > $T/network.log; o=$(t "POST share/allow/remove?mac=02:11:22:33:44:55")
ok "36. remove (fewer: no approval): the list and the firewall at once; an address given in capitals is kept in small letters" "$(has "$o" '"mac":"02:aa:bb:cc:dd:ee"')$(! has "$o" '02:11:22:33:44:55' | grep -q 1 && echo 1)$(grep -qx 'firewall smb on eth0 02:aa:bb:cc:dd:ee' $T/network.log && echo 1)" "$o $(cat $T/network.log)"
o=$(t "POST share/allow/any"); : > $T/network.log; G=$(grant share/allow/any); o2=$(t "POST share/allow/any !$G")
ok "37. back to any computer (more): approval each time; with it, the firewall without a list, the list kept for later" "$(has "$o" '403')$(has "$o2" '"mode":"any"')$(has "$o2" '02:aa:bb:cc:dd:ee')$(grep -qx 'firewall smb on eth0' $T/network.log && echo 1)" "$o | $o2 | $(cat $T/network.log)"
t "POST share/allow/only" >/dev/null; t LOCK >/dev/null; echo lock > $T/stopon; : > $T/network.log; t "POST share/stopon?v=lock" >/dev/null; t LOCK >/dev/null; t UNLOCK >/dev/null
ok "38. started again (unlock): the list applied with it" "$(grep -qx 'firewall smb on eth0 02:aa:bb:cc:dd:ee' $T/network.log && echo 1)" "$(cat $T/network.log)"
arp AA:BB:CC:DD:EE:77; o=$(t "GET share/allow")
ok "39. another network (another gateway): its own setting, any computer, nothing listed" "$(has "$o" '"mode":"any"')$(has "$o" '"computers":[]')" "$o"
# the computer's name (Settings' sharing page); sharing is on (38) on Hearth
rm -f $T/computer-name; o=$(t "GET share/computer"); ok "40. share/computer: the default (Rudolf-XXXX from the machine id's hash), not chosen" "$(has "$o" "\"computer\":\"$HX\"")$(has "$o" '"chosen":false')" "$o"
printf 'Den-PC' > $T/cn; o=$(t "POST share/computer <$T/cn"); ok "41. changing it: an administrator's (403 without)" "$(has "$o" '403')$(has "$o" '"fresh":"share/computer"')$([ ! -e $T/computer-name ] && echo 1)" "$o"
: > $T/smb.in; : > $T/smb.log; G=$(grant share/computer); o=$(t "POST share/computer <$T/cn !$G")
ok "42. ...with one: kept, chosen, and sharing started again under it (the helper given host Den-PC)" "$(has "$o" '"computer":"Den-PC","chosen":true')$(grep -qx 'Den-PC' $T/computer-name && echo 1)$(grep -qx 'host Den-PC' $T/smb.in && echo 1)$(grep -q '^start acct1001$' $T/smb.log && echo 1)" "$o $(head -2 $T/smb.in)"
for b in '-Den' 'Den PC' 'Sixteen-Letters1' 'Dën'; do printf '%s' "$b" > $T/cb; G=$(grant share/computer); o=$(t "POST share/computer <$T/cb !$G"); has "$o" '400' | grep -q 1 || BADC="$BADC [$b: $o]"; done
ok "43. refused (400): a leading hyphen, a space, 16 characters, a letter outside a-z" "$([ -z "$BADC" ] && grep -qx 'Den-PC' $T/computer-name && echo 1)" "$BADC"
: > $T/cn0; G=$(grant share/computer); o=$(t "POST share/computer <$T/cn0 !$G")
ok "44. an empty name: back to the default" "$(has "$o" "\"computer\":\"$HX\",\"chosen\":false")$([ ! -e $T/computer-name ] && echo 1)" "$o"
umount /persist 2>/dev/null; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
