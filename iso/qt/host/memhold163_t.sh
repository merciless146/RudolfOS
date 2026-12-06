#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 29, item 5): a suspended workspace's programs held and let go, and the confinement of it.
#   A. rudolf-memguard --hold/--release/--held on stand-in apps (a Flatpak sandbox, a Wine program under a stand-in Debian keeper):
#      an app whose windows are all in the workspace is held (frozen in a group of its own as root, else stopped), one with a window
#      in another workspace is kept; an app with a process that is not the account's is never touched; another account's uid sees
#      nothing of this one's; let go puts each process back where it was; only an account's own user (1001 and up) outside the test.
#   B. rudolfd's apps/hold, apps/release and apps/held (fixtures/wsholdapi.c: rudolfd.c's own code, a stand-in memguard): the
#      account's uid from the session, never the request; Guest and nobody signed in refused; every window line checked.
#   sh memhold163_t.sh   (gcc, python3; as root it also checks the freezer and the memory pushed out, when there is swap)
# It stops only processes it started itself.
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d); TREE=$HERE/fixtures/proctree.py; chmod 755 $T
gcc -O2 -w -o $T/mg $SYS/rudolf-memguard.c || { echo "FAIL build"; exit 1; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
PIDS=""; trap 'for p in $PIDS; do kill -CONT $p; kill -9 $p; done 2>/dev/null; pkill -CONT -f "$TREE" 2>/dev/null; pkill -9 -f "$TREE" 2>/dev/null; rmdir /sys/fs/cgroup/rudolf-hold/u*-ws* /sys/fs/cgroup/unified/rudolf-hold/u*-ws* 2>/dev/null; rm -rf $T' EXIT
ME=$(id -u); ROOT=0; [ "$ME" = 0 ] && ROOT=1
PY=$(readlink -f "$(command -v python3)")
st() { sed 's/.*) \(.\).*/\1/' /proc/$1/stat 2>/dev/null; }
cg() { sed -n 's/^0:://p' /proc/$1/cgroup 2>/dev/null; }
# a stand-in app holding memory, as uid $1 (root only: another uid)
hog() { if [ "$1" != "$ME" ]; then setpriv --reuid=$1 --regid=$1 --clear-groups $PY -c "import time;a=bytearray($2<<20)
for i in range(0,len(a),4096): a[i]=1
time.sleep(600)" & else $PY -c "import time;a=bytearray($2<<20)
for i in range(0,len(a),4096): a[i]=1
time.sleep(600)" & fi; P=$!; PIDS="$PIDS $P"; }
sandbox() { mkdir -p $T/run/$1/.flatpak/$2; echo $3 > $T/run/$1/.flatpak/$2/pid; printf '[Application]\nname=%s\n' "$4" > $T/run/$1/.flatpak/$2/info; }
# the account (this test's own uid) has Painter (one window, in workspace 2) and Chat (windows in workspaces 2 and 3)
hog $ME 60; A=$P; hog $ME 20; C=$P
sandbox $ME 1 $A com.example.Painter; sandbox $ME 2 $C com.example.Chat
# and a Windows program under a stand-in Debian keeper
PT_PY=$PY $PY $TREE '{"n":"debian-init","c":[{"n":"wineserver","m":2},{"n":"Atlas.exe","a":"C:\\users\\rudolf\\Atlas\\Atlas.exe","m":30,"c":[{"n":"helper.exe","a":"C:\\users\\rudolf\\Atlas\\helper.exe","m":5}]}]}' >/dev/null 2>&1 & K=$!; PIDS="$PIDS $K"
sleep 2
printf 'I\t1c00003\t0\tPainter\tpainter\t0\tA picture\nI\t1c00009\t0\tChat\tchat\t0\tChat\nI\t2a00001\t0\tatlas.exe\tatlas.exe\t0\tAtlas\nO\t1e00005\t0\tChat\tchat\t0\tChat 2\n' > $T/req
run() { MG_TEST=1 MG_RUNUSER=$T/run MG_KEEPER=$K MG_HOLDDIR=$T/hold $T/mg "$@"; }
J() { echo "$O" | python3 -c "import json,sys;j=json.load(sys.stdin);h={x['name']:x for x in j.get('held',[])};k={x['name']:x for x in j.get('kept',[])};print($1)"; }
O=$(run --hold $ME ws2 $T/req)
ok "1. the workspace's apps held: Painter (Flatpak) and Atlas.exe (Wine, with its helper); Chat kept (a window in another workspace)" "$(J "1 if sorted(h)==['Atlas.exe','Painter'] and k.get('Chat',{}).get('why')=='it has windows in another workspace' and h['Atlas.exe']['processes']==2 else 0")" "$O"
W=$(J "[x for x in h.values() if x['kind']=='wine'][0]['id'].split(':')[1]")
if [ $ROOT = 1 ] && [ "$(J "j['mode']")" = freeze ]; then
	ok "2. (root) frozen by the kernel's freezer in a group of their own; Chat and wineserver run on" "$(J "1 if j['frozen'] else 0")$( [ "$(cg $A)" = /rudolf-hold/u$ME-ws2 ] && [ "$(cg $W)" = /rudolf-hold/u$ME-ws2 ] && [ "$(cg $C)" != /rudolf-hold/u$ME-ws2 ] && echo)" "$O $(cg $A)"
	if [ "$(sed -n 2p /proc/swaps)" ]; then ok "2b. (root, with swap) their memory pushed out" "$(J "1 if j['pagedOut'] and j['after']<j['before']//2 else 0")" "$O"; fi
else
	ok "2. stopped (no freezer here): Painter and Atlas.exe stopped, Chat runs on" "$( [ "$(st $A)" = T ] && [ "$(st $W)" = T ] && [ "$(st $C)" != T ] && echo 1)" "$(st $A) $(st $W) $(st $C) $O"
fi
O2=$(run --hold $ME ws2 $T/req)
ok "3. the same workspace held twice is refused" "$(echo "$O2" | grep -q '"ok":false' && echo 1)" "$O2"
O2=$(run --held $ME); ok "4. --held lists it" "$(echo "$O2" | grep -q '"held":\["ws2"\]' && echo 1)" "$O2"
O2=$(run --release $(($ME + 7)) ws2); ok "5. another account's user lets nothing go" "$(echo "$O2" | grep -q '"processes":0' && [ -e $T/hold/u$ME-ws2 ] && echo 1)" "$O2"
O2=$(run --release $ME ws2); sleep 0.3
ok "6. let go: every process runs again, back in its own group; nothing kept" "$(echo "$O2" | grep -q '"processes":3' && [ "$(st $A)" != T ] && [ "$(st $W)" != T ] && [ "$(cg $A)" = "$(cg $C)" ] && [ ! -e $T/hold/u$ME-ws2 ] && echo 1)" "$O2 $(st $A) $(cg $A) $(cg $C)"
# another account's uid sees none of this one's apps
O=$(run --hold $(($ME + 7)) ws2 $T/req)
ok "7. another account's uid: none of this account's sandboxes is looked at, nothing held" "$(J "1 if not h and j['ok'] else 0")$( [ "$(st $A)" != T ] && echo)" "$O"
# an app with a process that is not the account's: never touched
if [ $ROOT = 1 ]; then hog 65534 10; X=$P; sleep 1; else X=$(for d in /proc/[0-9]*; do p=${d#/proc/}; [ "$p" -gt 1 ] && [ "$(stat -c %u $d)" != "$ME" ] && echo $p && break; done); fi
sandbox $ME 3 $X org.example.Other
printf 'I\t3a00001\t0\tOther\tother\t0\tOther\n' > $T/req2
O=$(run --hold $ME ws3 $T/req2)
ok "8. an app with a process that is another user's is not held (\"not this account's\"), and that process runs on" "$(J "1 if not h and k.get('Other',{}).get('why')==\"not this account's\" else 0")$( [ "$(st $X)" != T ] && echo)" "$O"
rm -rf $T/run/$ME/.flatpak/3
# release all
run --hold $ME ws4 $T/req >/dev/null; O2=$(run --release $ME all); sleep 0.3
ok "9. --release all lets every held workspace go" "$(echo "$O2" | grep -q '"processes":3' && [ "$(st $A)" != T ] && [ -z "$(ls $T/hold 2>/dev/null | grep u$ME)" ] && echo 1)" "$O2"
# outside the test: only an account's own user, a workspace's tag
O2=$($T/mg --held 0); O3=$($T/mg --held 1000); O4=$($T/mg --release 1005 "ws2;x"); O5=$($T/mg --hold 1005 ../x $T/req)
ok "10. outside the test: root (0) and the desktop's user (1000) refused, a tag that is not ws1-ws9 refused" "$(printf '%s\n' "$O2" "$O3" "$O4" "$O5" | grep -c '"ok":false' | grep -qx 4 && echo 1)" "$O2 $O3 $O4 $O5"
ok "11. the state file is root's own, read only when this program wrote it (owner and 0600 checked)" "$(grep -q 'sst.st_uid != geteuid() || (sst.st_mode & 077)' $SYS/rudolf-memguard.c && echo 1)" ""

# ---- B. rudolfd's requests (a stand-in memguard says what it was asked)
cat > $T/smg <<EOF
#!/bin/sh
echo "\$*" >> $T/smg.log; [ "\$1" = --hold ] && cp "\$4" $T/smg.req
case "\$1" in --hold) echo '{"ok":true,"tag":"ws'"'"'x'"'"'","held":[{"id":"flatpak:a","name":"A","kind":"flatpak","processes":1,"before":100}],"kept":[],"before":100,"after":10,"swap":90,"pagedOut":true,"frozen":true}';;
--release) echo '{"ok":true,"processes":1}';; --held) echo '{"ok":true,"held":["ws2"]}';; esac
EOF
chmod 755 $T/smg; mkdir -p $T/hd
gcc -O1 -w -DWSH_MG="\"$T/smg\"" -DWSH_DIR="\"$T/hd\"" -DWSH_SESSION="\"$T/sess\"" -o $T/api $HERE/fixtures/wsholdapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
printf 'alice 1005\nbob 1006\n' > $T/aumap
A() { $T/api $T/aumap "$@" 2>/dev/null; }
printf 'I\t1c00003\tPainter\tpainter\nO\t1e00005\tChat\tchat\n' > $T/b1
rm -f $T/sess; O=$(A "POST apps/hold?ws=2 <$T/b1" "GET apps/held")
ok "12. nobody signed in: hold refused (403), nothing held, memguard not run" "$(echo "$O" | head -1 | grep -q ' 403 ' && echo "$O" | sed -n 2p | grep -q '"held":\[\]' && [ ! -e $T/smg.log ] && echo 1)" "$O"
echo guest > $T/sess; O=$(A "POST apps/hold?ws=2 <$T/b1"); ok "13. Guest (no Linux user of its own): refused" "$(echo "$O" | grep -q ' 403 ' && [ ! -e $T/smg.log ] && echo 1)" "$O"
echo alice > $T/sess; O=$(A "POST apps/hold?ws=2&uid=1006&acct=bob <$T/b1")
ok "14. the signed-in account's user (alice, 1005) from the session, never the request's (uid=, acct=)" "$(echo "$O" | grep -q ' 200 ' && grep -q '^--hold 1005 ws2 ' $T/smg.log && echo 1)" "$O $(cat $T/smg.log)"
ok "15. memguard gets the windows as /run/rudolf/windows has them, in a file of the test's folder (0600), removed after" "$(printf 'I\t1c00003\t0\tPainter\tpainter\t0\t\nO\t1e00005\t0\tChat\tchat\t0\t\n' | cmp -s - $T/smg.req && [ -z "$(ls $T/hd)" ] && echo 1)" "$(cat -A $T/smg.req)"
printf 'I\tzz\tPainter\tpainter\n' > $T/b2; printf 'I\t1c\tPa\tin\tter\n' > $T/b3; printf 'I\t1c\tPa\033inter\tp\n' > $T/b4; python3 -c "print('\n'.join('O\t%x\tc\ti'%i for i in range(65)))" > $T/b5; printf 'X\t1c\ta\tb\n' > $T/b6
: > $T/smg.log; O=$(A "POST apps/hold?ws=2 <$T/b2" "POST apps/hold?ws=2 <$T/b3" "POST apps/hold?ws=2 <$T/b4" "POST apps/hold?ws=2 <$T/b5" "POST apps/hold?ws=2 <$T/b6" "POST apps/hold?ws=7 <$T/b1" "POST apps/hold?ws=all <$T/b1" "GET apps/hold?ws=2" "POST apps/release?ws=x")
ok "16. refused: an id not hex, a fourth field, a control character, 65 lines, a kind not I or O, ws=7, ws=all for hold, GET, release ws=x" "$(echo "$O" | grep -c ' 40[05] ' | grep -qx 9 && [ ! -s $T/smg.log ] && echo 1)" "$O"
printf 'O\t1e00005\tChat\tchat\n' > $T/b7; O=$(A "POST apps/hold?ws=3 <$T/b7"); ok "17. no window of the workspace from outside the page: nothing to hold, memguard not run" "$(echo "$O" | grep -q '"held":\[\]' && [ ! -s $T/smg.log ] && echo 1)" "$O"
O=$(A "POST apps/release?ws=all" "POST apps/release?ws=2" "GET apps/held")
ok "18. release all, release one, held: each the account's user (1005)" "$(grep -q '^--release 1005 all' $T/smg.log && grep -q '^--release 1005 ws2' $T/smg.log && grep -q '^--held 1005' $T/smg.log && echo "$O" | grep -c ' 200 ' | grep -qx 3 && echo 1)" "$O $(cat $T/smg.log)"
ok "19. confinement: apps/hold, apps/release and apps/held run a program, so never in the narrow list (rudolfd-confine-pure.h)" "$(python3 -c "
import re;s=open('$SYS/rudolfd-confine-pure.h').read();p=s.split('CONFINE_ROOTD')[0];print(0 if re.search(r'\"apps/(hold|release|held)\"',p) else 1)")" ""
echo "$N checks, $F failed"; [ $F = 0 ]
