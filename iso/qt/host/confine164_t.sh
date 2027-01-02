#!/bin/sh
# 1.6.4 Part 11, items 1 and 2 (was Part 20): rudolfd's confinement, every request's own test, and "log" the build's default.
#   - the lists read from the source are complete (winapi.py --audit: every request rudolfd has, down to the sub-requests of
#     its prefixes, is asked for by a window or named, with where it is asked from, as one only root or nothing asks for;
#     every path a window's list has is one of rudolfd's requests; every place in the page whose path is a variable is
#     reviewed);
#   - every request in the narrow list (rudolfd-confine-pure.h: CONFINE_PURE, and CONFINE_ROOTD through rudolf-rootd) run
#     with the switch off, then on, then log: the same answer (its status, and its JSON's names or its text) each time; with
#     "on" its connection's process was the narrow one (it answered from inside the confinement, not around it); with
#     "log" nothing it did is written down as what "on" would refuse (confine.log);
#   - each window's requests made as that window with the switch on: none refused (a request a window's code makes is in
#     its list, so "on" can never refuse what works today);
#   - the build's default is "log" (no switch anywhere: rudolfd starts in log mode and says so), and the file and the
#     start-up option still turn it off.
# In a private mount namespace (port 8080 must be free). Stops only what it started. Needs root, gcc, curl, python3.
#   sh confine164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$CF_INNER" ] && exec env CF_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; ISO=$HERE/../..; T=$(mktemp -d /tmp/cf164.XXXXXX); chmod 755 $T
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
RDP=
trap 'for p in $RDP; do kill $p 2>/dev/null; done; umount -l /usr/share/rudolf/www /home/rudolf /persist /run 2>/dev/null; rm -rf $T' EXIT

# ---- 1. the lists are complete
o=$(python3 $ISO/systools/winapi.py --audit 2>&1)
ok "1. every request rudolfd has (and its prefixes' sub-requests) is asked for by a window or named as root's or no one's, with where; every window's path is a request of rudolfd's; every page call whose path is a variable is reviewed" "$(echo "$o" | tail -1 | grep -q '^winapi audit: complete' && echo 1)" "$o"
echo "   ($(echo "$o" | tail -1))"
o=$(python3 $ISO/systools/winapi.py 2>&1); ok "...and rudolfd-winapi.h is current" "$(echo "$o" | grep -q '^winapi: current' && echo 1)" "$o"
o=$(python3 $ISO/systools/confinepure.py 2>&1); ok "...and rudolfd-confine-pure.h is current" "$(echo "$o" | grep -q '^confinepure: current' && echo 1)" "$o"

# ---- the real rudolfd
mount -t tmpfs none /run; mkdir -p /run/rudolf /run/user/1000 /usr/share/rudolf/www /home/rudolf /persist
mount --bind $ISO/www /usr/share/rudolf/www; mount -t tmpfs none /home/rudolf; mount -t tmpfs none /persist; mkdir -p /persist/etc /persist/var/log /persist/accounts
printf '#!/bin/sh\nexit 0\n' > $T/ru; chmod 755 $T/ru
gcc -O2 -w -DRU_BIN="\"$T/ru\"" -o $T/rudolfd $SYS/rudolfd.c -lz && gcc -O2 -w -DRR_TEST -o $T/rudolf-rootd $SYS/rudolf-rootd.c || { echo "FAIL build rudolfd"; exit 1; }
# rudolf-rootd's helpers here answer as the real ones' shape (a JSON object), and write down which process asked
mkdir -p $T/rh; chmod 755 $T/rh
# (1.6.4 Part 11, item 3: and each runs a 32-bit program first, as Steam's and Wine's are started -- the Vivobook's log
#  showed the helpers' filter had no 32-bit list, so "on" refused every 32-bit call: it must run, with acct still refused.
#  A probe that cannot even exit (every 32-bit call refused) is stopped after 5 s. Built with no C library (gcc -m32 -nostdlib), so no 32-bit libraries are needed; without gcc's 32-bit support, skipped)
printf '%s\n' 'static int sc(int n,int a,int b,int c){int r;__asm__ volatile("int $0x80":"=a"(r):"a"(n),"b"(a),"c"(b),"d"(c):"memory");return r;}' \
	'void _start(void){int ok=sc(45,0,0,0)>0&&sc(33,(int)"/",0,0)==0;int ac=sc(51,0,0,0);sc(4,1,(int)(ok?"ok32 ":"BAD32 "),ok?5:6);sc(4,1,(int)(ac==-1?"acct-refused\n":"acct-allowed\n"),13);sc(1,ok?0:1,0,0);for(;;);}' > $T/p32.c
gcc -m32 -nostdlib -static -fno-pie -no-pie -O1 -o $T/p32 $T/p32.c 2>/dev/null && chmod 755 $T/p32 || rm -f $T/p32
for h in drives updates accounts power network devices procs logs screen sound vpn fprint fwupd; do
	printf '#!/bin/sh\n[ -x %s/p32 ] && timeout 5 %s/p32 > %s/p32.%s 2>&1\necho "{\\"ok\\":true,\\"helper\\":\\"%s\\",\\"slot\\":\\"a\\",\\"devices\\":[]}"\n' $T $T $T $h $h > $T/rh/$h; chmod 700 $T/rh/$h; done
mkdir -p $T/cg; : > $T/cg/cgroup.procs
start() { : > $T/rd.log; rm -f /persist/var/log/health.log /run/rudolf/health.log /run/rudolf/winapi-refused /persist/var/log/confine.log /run/rudolf/confine.log; env $1 RUDOLFD_DESKTOP_CG=$T/cg RUDOLFD_DESKTOP_UID=65534 RR_TEST_DIR=$T/rh $2 > $T/rd.log 2>&1 & RDP=$!
	w8 'curl -s http://127.0.0.1:8080/favicon.png -o /dev/null' 60; TOK=$(curl -s http://127.0.0.1:8080/ | sed -n 's/.*token"*:"\([0-9a-f]*\)".*/\1/p' | head -1); }
stop() { kill $RDP 2>/dev/null; wait $RDP 2>/dev/null; RDP=; w8 '! curl -s -o /dev/null http://127.0.0.1:8080/favicon.png' 40; }
health() { cat /persist/var/log/health.log /run/rudolf/health.log 2>/dev/null; }
clog() { cat /persist/var/log/confine.log /run/rudolf/confine.log 2>/dev/null; }

# the narrow requests, each with what it is asked with: GET, and POST where the request is a POST (never one that changes the
# computer beyond rudolfd's own test folders here: the helpers above only answer; memory/dropcache is asked with GET, which it
# refuses the same either way, so this test never drops the host's caches)
python3 - "$SYS/rudolfd-confine-pure.h" > $T/reqs <<'EOF'
import re, sys
s = open(sys.argv[1]).read()
def L(n): return re.findall(r'"([^"]+)"', s.split(n + '[]')[1].split('NULL')[0])
# a prefix's request: one of its real sub-requests (rudolfd's own code), so the request goes past the prefix's check
SUB = {'download/*': 'download/x.txt', 'oracle/saved/*': 'oracle/saved/list', 'portal/*': 'portal/status', 'rapp/net/*': 'rapp/net/list',
       'fp/*': 'fp/status', 'fw/*': 'fw/list', 'fresh/*': 'fresh/switch', 'tt/*': 'tt/places',   # (1.6.4 Part 1, item 5)
       'phones/*': 'phones/open?dev=001-250',   # (1.6.4 Part 20, item 6: no such phone: refused each time)
       'discs/*': 'discs/toc?dev=sr0',   # (1.6.4 Part 18: the helper here hands no drive over: 409 each time)
       'crypt/*': 'crypt/status',   # (1.6.4 Part 4: read-only; the helper here answers with no drive)
       'oauth/*': 'oauth/wait?wait=00112233445566778899aabbccddeeff',   # (1.6.5 Part 14, item 1b: nobody signed in here: refused each time)
       'mail/*': 'mail/folders?id=0011223344556677',   # (1.6.5 Part 12: nobody signed in here: refused each time)
       'share/*': 'share/served'}   # (1.6.4 Part 23: read-only; nobody signed in here: refused each time)
POST = {'clientlog': 'cf164 from a narrow request', 'memory/iam': '{"pid":1}', 'desktop/engine': '', 'apps/run': '{}', 'wine/decline': '{}',
        'native/run': '{}', 'events': '{"e":"cf164"}', 'heartbeat': '', 'speedtest': '', 'check': '',
        'fresh/*': ''}   # (1.6.4 Part 12: POST fresh/switch is the switch off, refused without an administrator's permission: nothing changes)
for k, kind in (('CONFINE_PURE', 'pure'), ('CONFINE_ROOTD', 'rootd')):
    for n in L(k):
        p = SUB.get(n, n)
        if p.endswith('*'): print('UNMAPPED', kind, n); continue
        print(kind, 'GET', p, '-')
        if n in POST: print(kind, 'POST', p, POST[n] or '-')
EOF
ok "2. every narrow request (CONFINE_PURE and CONFINE_ROOTD) has its test here (a prefix: one of its real sub-requests)" "$(! grep -q UNMAPPED $T/reqs && [ $(grep -c . $T/reqs) -ge 50 ] && echo 1)" "$(grep UNMAPPED $T/reqs) $(grep -c . $T/reqs)"
# its answer, made comparable: the status, and the JSON's names (top two levels) or the text without its numbers
ask() { # kind method path body -> one line
	if [ "$2" = POST ]; then b=$4; [ "$b" = - ] && b=; c=$(curl -s -m 30 -o $T/body -w '%{http_code}' -X POST -H "X-Rudolf-Token: $TOK" --data "$b" "http://127.0.0.1:8080/api/$3")
	else c=$(curl -s -m 30 -o $T/body -w '%{http_code}' -H "X-Rudolf-Token: $TOK" "http://127.0.0.1:8080/api/$3"); fi
	echo "$c $(python3 -c '
import json, re, sys
s = open(sys.argv[1], errors="replace").read()
try:
    j = json.loads(s)
    def names(v, d):
        if isinstance(v, dict): return "{" + ",".join(sorted(k + (":" + names(v[k], d + 1) if d < 1 else "") for k in v)) + "}"
        if isinstance(v, list): return "[" + (names(v[0], d + 1) if v and d < 1 else "") + "]"
        return type(v).__name__
    print(names(j, 0))
except Exception: print(re.sub(r"[0-9]+", "N", s.strip())[:160].replace("\n", " "))
' $T/body)"; }
walk() { # mode kinds -> $T/ans.MODE
	: > $T/ans.$1; while read -r k mt p b; do case " $2 " in *" $k "*) ;; *) continue;; esac; echo "$k $mt $p => $(ask $k $mt $p $b)" >> $T/ans.$1; done < $T/reqs; }
# (a narrow request's process: the connection's, a child of rudolfd; its filters read while it waits on events/wait)
narrowed() { M=$RDP; for try in 1 2 3; do rm -f /run/rudolf/events
	curl -s -m 30 -H "X-Rudolf-Token: $TOK" "http://127.0.0.1:8080/api/events/wait" > /dev/null & HP=$!
	# (the wait ends at once when an event is already there, as rudolfd's own start may leave one: then asked again)
	w8 "[ -n \"\$(pgrep -P $M rudolfd)\" ] || ! kill -0 $HP 2>/dev/null" 40; f=
	for C in $(pgrep -P $M rudolfd); do f=$(grep '^Seccomp_filters:' /proc/$C/status 2>/dev/null | cut -f2); [ -n "$f" ] && break; done
	kill $HP 2>/dev/null; wait $HP 2>/dev/null; [ -n "$f" ] && { echo "$f"; return; }; done; }

for md in off on log; do start "RUDOLFD_CONFINE=$md" "$T/rudolfd"; [ $md = on ] && NF=$(narrowed); walk $md pure; stop; done
d=$(diff $T/ans.off $T/ans.on)
ok "3. every narrow request answers the same with the switch on as off (each one's status and its answer's shape; $(grep -c . $T/ans.off) asked)" "$([ -z "$d" ] && [ -s $T/ans.off ] && echo 1)" "$d"
ok "...with \"on\" from inside the narrow confinement (its process: two filters)" "$([ "$NF" = 2 ] && echo 1)" "filters=$NF"
d=$(diff $T/ans.off $T/ans.log)
ok "...and the same with \"log\"" "$([ -z "$d" ] && echo 1)" "$d"
start "RUDOLFD_CONFINE=log" "$T/rudolfd"; walk log2 pure; timeout 3 tail -f /dev/null; stop
ok "...and with \"log\" none of them made anything \"on\" would refuse (confine.log has only rudolfd's start)" "$(! clog | grep -vq 'confinement log, Landlock ABI' && echo 1)" "$(clog | grep -v 'confinement log' | head -5)"
for md in off on; do rm -f $T/p32.*; start "RUDOLFD_CONFINE=$md" "$T/rudolf-rootd $T/rudolfd"; walk r$md rootd; stop; done
d=$(diff $T/ans.roff $T/ans.ron)
ok "4. through rudolf-rootd, every request narrow with it (CONFINE_ROOTD) answers the same on as off ($(grep -c . $T/ans.roff) asked)" "$([ -z "$d" ] && [ -s $T/ans.roff ] && echo 1)" "$d"
if [ -x $T/p32 ]; then P32=$(cat $T/p32.* 2>/dev/null | sort | uniq -c | sed 's/^ *//')
ok "...and a 32-bit program a helper starts runs with \"on\" (read, brk, access, write), with acct still refused ($(ls $T/p32.* 2>/dev/null | wc -l) helpers)" "$([ -n "$P32" ] && ! cat $T/p32.* | grep -qv '^ok32 acct-refused$' && echo 1)" "$(for f in $T/p32.*; do echo "${f##*.}: $(cat $f | tr -d '\n')"; done)"
else echo "SKIP ...a 32-bit program a helper starts (no 32-bit support in gcc here)"; fi

# ---- each window's own requests, as that window, with the switch on: none refused
cp /usr/bin/python3 $T/rudolf-native; cp /usr/bin/python3 $T/rudolf-settings; chmod 755 $T/rudolf-native $T/rudolf-settings
cp /usr/bin/python3 $T/rudolf-files; chmod 755 $T/rudolf-files
cat > $T/cl.py <<'EOF'
import os, sys, time, urllib.request, urllib.error
tok, out, paths = sys.argv[1], sys.argv[2], sys.argv[3]
os.setgid(65534); os.setuid(65534)
open(out + '.pid', 'w').write(str(os.getpid()))
while not os.path.exists(out + '.go'): time.sleep(.05)
r = []
for p in open(paths).read().split():
    q = urllib.request.Request('http://127.0.0.1:8080/api/' + p, headers={'X-Rudolf-Token': tok})
    try: c = urllib.request.urlopen(q, timeout=10).status; b = ''
    except urllib.error.HTTPError as e: c = e.code; b = e.read().decode('utf8', 'replace')[:120]
    except Exception as e: c = 0; b = str(e)[:80]
    r.append(f'{c} {p} {b}')
open(out, 'w').write('\n'.join(r) + '\n')
EOF
chmod 644 $T/cl.py; chmod 777 $T
# (only requests that read: a window's list has requests that change the computer, which are its own and are refused or
# answered by their own checks; only whether the window check lets them through is asked, so GET is enough)
# (what each window asks for is read again from its code here, not from rudolfd-winapi.h: a list built into rudolfd that has
# fallen behind its window's code is refused here, as "on" would refuse it)
python3 - $ISO/systools $SYS/rudolfd-confine-pure.h $T <<'EOF'
import re, sys
sys.path.insert(0, sys.argv[1]); import winapi
pure = open(sys.argv[2]).read(); T = sys.argv[3]
narrow = re.findall(r'"([^"]+)"', pure.split('CONFINE_PURE[]')[1].split('NULL')[0])
# the narrow ones a window asks for (their process is the narrow one, and the window check runs inside it)
for w, got in (('page', winapi.page_paths()), ('shell', winapi.shell_paths()), ('apps', winapi.apps_paths()), ('files', winapi.apps_paths('files'))):
    ps = sorted(p for p in got if not p.endswith('*') and any(p == x or (x.endswith('*') and p.startswith(x[:-1])) for x in narrow))
    ps = [p for p in ps if p not in ('events/wait', 'memory/dropcache')]   # (the 25 s wait; the host's caches)
    open(f'{T}/w.{w}', 'w').write('\n'.join(ps) + '\n')
EOF
start "RUDOLFD_CONFINE=on" "$T/rudolfd"
for w in page shell apps files; do
	exe=python3; [ $w = shell ] && exe=$T/rudolf-native; [ $w = apps ] && exe=$T/rudolf-settings; [ $w = files ] && exe=$T/rudolf-files   # (1.6.4, Track NF: its own list)
	rm -f $T/w.out.$w*; env PYTHONHOME=/usr $exe $T/cl.py "$TOK" $T/w.out.$w $T/w.$w > $T/w.err 2>&1 & W=$!
	w8 "[ -s $T/w.out.$w.pid ]" 40; cat $T/w.out.$w.pid >> $T/cg/cgroup.procs; echo >> $T/cg/cgroup.procs; touch $T/w.out.$w.go; wait $W
done
stop
r=$(cat $T/w.out.page $T/w.out.shell $T/w.out.apps $T/w.out.files 2>/dev/null | grep '^403 .*does not use')
ok "5. each window's narrow requests, made as that window (the page, the native shell, a native app, the native File Explorer) with the switch on: none refused by the window check ($(cat $T/w.page $T/w.shell $T/w.apps $T/w.files | grep -c .) asked)" "$([ -z "$r" ] && [ -s $T/w.out.page ] && [ -s $T/w.out.shell ] && [ -s $T/w.out.apps ] && [ -s $T/w.out.files ] && echo 1)" "$r $(cat $T/w.err)"
ok "...and none of them noted in the confinement's log" "$(! clog | grep -q 'asked for' && echo 1)" "$(clog | grep 'asked for' | head -5)"

# ---- 6. the build's default: log
o=$(for f in rudolfd-confine.inc rudolf-rootd.c rudolf-fprint.c rudolf-fwupd.c; do sed -n 's/^#define RUDOLFD_CONFINE "\([a-z]*\)".*/\1/p' $SYS/$f; done | sort -u | tr '\n' ' ' | sed 's/ $//')
start "" "$T/rudolfd"; M=$RDP
ok "6. the build's default is \"log\" (rudolfd, rudolf-rootd, rudolf-fprint and rudolf-fwupd alike): with no switch anywhere rudolfd starts in log mode (layer 1 logging, one filter) and says so in the health log and confine.log" "$([ "$o" = log ] && [ "$(grep '^Seccomp:' /proc/$M/status | cut -f2)" = 2 ] && health | grep -q "rudolfd's confinement is log" && clog | grep -q 'confinement log' && echo 1)" "default=$o $(grep '^Seccomp' /proc/$M/status) $(health | tail -1)"
c=$(curl -s -o /dev/null -w '%{http_code}' -H "X-Rudolf-Token: $TOK" http://127.0.0.1:8080/api/stats)
ok "...and a request that starts programs still answers (log never refuses)" "$([ "$c" = 200 ] && echo 1)" "$c"
stop
echo off > /persist/etc/rudolf-confine; start "" "$T/rudolfd"; M=$RDP
ok "7. never a dead end: /persist/etc/rudolf-confine \"off\" still turns it off (Recovery Mode can set it)" "$([ "$(grep '^Seccomp:' /proc/$M/status | cut -f2)" = 0 ] && echo 1)" "$(grep '^Seccomp' /proc/$M/status)"
stop; rm -f /persist/etc/rudolf-confine
start "RUDOLFD_CONFINE=off" "$T/rudolfd"; M=$RDP
ok "...and so does the start-up option's word (here the environment's, read last the same way)" "$([ "$(grep '^Seccomp:' /proc/$M/status | cut -f2)" = 0 ] && ! health | grep -q confinement && echo 1)" "$(grep '^Seccomp' /proc/$M/status)"
stop

echo "$((N-F))/$N passed"; [ $F = 0 ]
