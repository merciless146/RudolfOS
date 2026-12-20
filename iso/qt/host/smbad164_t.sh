#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 23, item 5): rudolf-smbad, how other computers find this one while it shares, against another
# computer on a veth pair (fixtures/smbad_client.py): multicast DNS (probing, a taken name, announcing, multicast and one-shot
# answers, goodbyes), WS-Discovery (Hello, Probe, Resolve, Bye) and the metadata over HTTP (Windows' Network); only private
# senders answered; hostile packets survived; confined (no capabilities, no new privileges, Landlock, the system-call filter
# on). Needs root (network namespaces), gcc, python3, ip, nsenter, setpriv.
#   sh smbad164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 ip nsenter setpriv unshare; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -z "$SMBAD_INNER" ] && exec env SMBAD_INNER=1 unshare -n -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/smbad.XXXXXX); chmod 755 $T
gcc -O2 -Wall -o $T/smbad $SYS/rudolf-smbad.c 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
cp $HERE/fixtures/smbad_client.py $T/c.py
N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
j() { python3 -c "import json,sys; d=json.load(open('$1')); v=eval(sys.argv[1]); print(1 if v is True else 0 if v is False else v)" "$2" 2>/dev/null; }
w() { timeout "$1" tail -f /dev/null; }
ip link set lo up
unshare -n timeout 120 tail -f /dev/null & HP=$!; w 0.3
ip link add veth0 type veth peer name veth1 && ip link set veth1 netns $HP || { echo "SKIP: no veth"; exit 0; }
ip addr add 192.168.77.1/24 dev veth0; ip link set veth0 up; ip route add 224.0.0.0/4 dev veth0
nsenter -t $HP -n sh -c 'ip link set lo up; ip addr add 192.168.77.2/24 dev veth1; ip addr add 100.64.0.5/24 dev veth1; ip link set veth1 up; ip route add 224.0.0.0/4 dev veth1'
C() { nsenter -t $HP -n python3 -I $T/c.py "$@"; }
w 1.5   # (the link's address settles)

C listen 4 $T/listen.json & LP=$!; w 0.5
setpriv --reuid=65534 --regid=65534 --clear-groups env RUDOLF_SMBAD_CONFINE=on $T/smbad veth0 Rudolf 2>$T/err & SP=$!
w 1
st=$(cat /proc/$SP/status 2>/dev/null)
ok "1. running as the share user, no capabilities, no new privileges, the system-call filter on (Seccomp 2)" "$(echo "$st" | grep -q '^Uid:	65534' && echo 1)$(echo "$st" | grep -q '^CapEff:	0000000000000000' && echo 1)$(echo "$st" | grep -q '^NoNewPrivs:	1' && echo 1)$(echo "$st" | grep -q '^Seccomp:	2' && echo 1)" "$(echo "$st" | grep -E 'Uid|CapEff|NoNew|Seccomp') $(cat $T/err)"
wait $LP
ok "2. probes first (three, for Rudolf.local and its instance), the other computer's answer for rudolf.local seen" "$(j $T/listen.json "sum(1 for p in d['probes'] if 'Rudolf.local' in p)>=1 and d['answered_probe']")" "$(cat $T/listen.json | head -c 600)"
ok "3. ...so it probes for Rudolf-2.local (three times) and announces that, with the A record 192.168.77.1, never Rudolf.local" "$(j $T/listen.json "sum(1 for p in d['probes'] if 'Rudolf-2.local' in p)==3 and any(['Rudolf-2.local',1,120] in a for a in d['announce']) and not any(r[0]=='Rudolf.local' for a in d['announce'] for r in a)")" "$(j $T/listen.json "d['announce']")"
U=$(j $T/listen.json "__import__('re').search(r'<wsa:Address>urn:uuid:([0-9a-f-]{36})</wsa:Address>', d['hello'] or '').group(1)")
ok "4. WS-Discovery's Hello at the start: a device and a computer, its metadata at http://192.168.77.1:5357/UUID" "$([ -n "$U" ] && echo 1)$(j $T/listen.json "'wsdp:Device pub:Computer' in d['hello'] and 'http://192.168.77.1:5357/' in d['hello']")" "$(j $T/listen.json "d['hello']" | head -c 400)"

C ask Rudolf-2 "$U" $T/ask.json
ok "5. _smb._tcp.local PTR: the instance, with its SRV (port 445, Rudolf-2.local), TXT and A added" "$(j $T/ask.json "any(r['type']==12 and r['v']=='Rudolf-2._smb._tcp.local' for r in d['ptr']) and any(r['type']==33 and r['v']=={'port':445,'target':'Rudolf-2.local'} for r in d['ptr']) and any(r['type']==1 and r['v']=='192.168.77.1' for r in d['ptr']) and any(r['type']==16 for r in d['ptr'])")" "$(j $T/ask.json "d['ptr']")"
ok "6. a one-shot query (not from port 5353): answered by unicast, its id and question back, TTL 10, no cache-flush bit" "$(j $T/ask.json "d['legacy']['id']==0x4242 and d['legacy']['q'][0][0].lower()=='rudolf-2.local' and d['legacy']['rr'][0]['ttl']==10 and d['legacy']['rr'][0]['class']==1 and d['legacy']['rr'][0]['v']=='192.168.77.1'")" "$(j $T/ask.json "d['legacy']")"
ok "7. the instance's SRV and TXT, and _services._dns-sd._udp.local" "$(j $T/ask.json "any(r['type']==33 for r in d['srv']) and any(r['type']==16 for r in d['srv']) and any(r['v']=='_smb._tcp.local' for r in d['svc'])")" "$(j $T/ask.json "[d['srv'],d['svc']]")"
ok "8. the taken name (rudolf.local) is not answered by this computer" "$(j $T/ask.json "d['old_name'] is None")" "$(j $T/ask.json "d['old_name']")"
ok "9. a sender that is not private (100.64.0.5) gets no answer" "$(j $T/ask.json "d['public'] is None")" "$(j $T/ask.json "d['public']")"
ok "10. after a pointer loop, a forward pointer, labels past the end, 70 questions, a truncated header, a dotted label and 300 random packets: still answering" "$(j $T/ask.json "d['after_bad'] and d['after_bad']['id']==0x5151")$(kill -0 $SP 2>/dev/null && echo 1)" "$(j $T/ask.json "d['after_bad']")"
ok "11. WS-Discovery Probe for a device: ProbeMatches, related to the probe, the endpoint and its metadata address" "$(j $T/ask.json "'/discovery/ProbeMatches<' in d['probe']['reply'] and ('<wsa:RelatesTo>%s</wsa:RelatesTo>' % d['probe']['mid']) in d['probe']['reply'] and 'urn:uuid:$U' in d['probe']['reply'] and 'http://192.168.77.1:5357/$U' in d['probe']['reply']")" "$(j $T/ask.json "d['probe']" | head -c 500)"
ok "12. a Probe for a printer: no answer; one with no types: answered" "$(j $T/ask.json "d['probe_printer'] is None and d['probe_any'] and 'ProbeMatches' in d['probe_any']")" "$(j $T/ask.json "[d['probe_printer'], (d['probe_any'] or '')[:100]]")"
ok "13. a MessageID with markup in it: never answered (nothing of it copied into a reply)" "$(j $T/ask.json "d['probe_evil'] is None")" "$(j $T/ask.json "d['probe_evil']")"
ok "14. Resolve for this endpoint: ResolveMatches; for another: nothing" "$(j $T/ask.json "'/discovery/ResolveMatches<' in d['resolve']['reply'] and d['resolve']['mid'] in d['resolve']['reply'] and d['resolve_other'] is None")" "$(j $T/ask.json "[d['resolve'], d['resolve_other']]" | head -c 400)"
ok "15. after 100 random datagrams and a 60 KB one on 3702: still answering Probes" "$(j $T/ask.json "d['probe_after_bad'] and 'ProbeMatches' in d['probe_after_bad']")$(kill -0 $SP 2>/dev/null && echo 1)" ""
ok "16. the metadata (WS-Transfer Get): 200, related to the request, the computer Rudolf-2 in WORKGROUP" "$(j $T/ask.json "d['get']['reply'].startswith('HTTP/1.1 200') and ('<wsa:RelatesTo>%s</wsa:RelatesTo>' % d['get']['mid']) in d['get']['reply'] and '<pub:Computer>Rudolf-2/Workgroup:WORKGROUP</pub:Computer>' in d['get']['reply']")" "$(j $T/ask.json "d['get']['reply']" | head -c 500)"
ok "17. another path, a 1 GB body announced, a 20 KB header: 400 or closed, never the metadata" "$(j $T/ask.json "all(('200 OK' not in d[k]) for k in ('get_badpath','get_huge','get_long')) and d['get_badpath'].startswith('HTTP/1.1 400')")" "$(j $T/ask.json "[d['get_badpath'][:40], d['get_huge'][:40], d['get_long'][:40]]")"
ok "18. five slow connections: the fifth closed at once, the four after about five seconds; then answered again" "$(j $T/ask.json "isinstance(d['slow'][0],float) and d['slow'][0]<1 and all(isinstance(x,float) and 4<=x<=7 for x in d['slow'][1:]) and d['get_after'].startswith('HTTP/1.1 200')")" "$(j $T/ask.json "d['slow']")"
ok "19. no refusal by its own filter on the way (the kernel's log aside: nothing failed in its error output)" "$([ ! -s $T/err ] || ! grep -qi 'landlock\|denied\|not permitted' $T/err && echo 1)" "$(cat $T/err)"

C bye 3 $T/bye.json & BP=$!; w 0.5; kill -TERM $SP
for i in $(seq 1 30); do kill -0 $SP 2>/dev/null || break; w 0.1; done
wait $SP; rc=$?; wait $BP
ok "20. stopped (SIGTERM): goodbyes, every record with TTL 0, and WS-Discovery's Bye; it exits at once, status 0" "$(j $T/bye.json "any(len(a)==5 and all(r[2]==0 for r in a) for a in d['mdns']) and d['bye'] and 'urn:uuid:$U' in d['bye']")$([ $rc = 0 ] && echo 1)" "rc=$rc $(cat $T/bye.json | head -c 400)"
kill $HP 2>/dev/null; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
