#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 25): an account's folder answers the account signed in, and nobody else without an administrator's
# permission. rudolfd's home/* requests (fixtures/homesessapi.c: rudolfd.c's own code) on a real ext4 drive with the encrypt feature,
# the page's accounts made as the page makes them (fixtures/deskls.js: Ann an administrator, Bob a standard account, their real
# folder keys):
#   - nobody signed in (the sign-in screen's moment, its housekeeping, the older checks): nothing refused;
#   - an account signed in: its own folder answered, another account's refused (403) for every request that names one;
#   - home/admit: an administrator's permission, only for the administrator signed in, its password checked by rudolfd; the answer
#     taken once; it lasts until the folder is locked or the session ends; it never opens a locked folder;
#   - Guest signed in: no account's folder;
#   - the downloads store never gives two accounts whose ids differ only in case one folder, and says so in the security log.
# Needs root (a loop device and a private mount namespace) and node.   sh homesess163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$HS163_INNER" ] && exec env HS163_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/homesess163.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist /home/rudolf; mount -t tmpfs none /persist; mount -t tmpfs none /home/rudolf
touch /run/rudolf/persistent
trap 'umount $T/m 2>/dev/null; umount /persist /home/rudolf 2>/dev/null; rm -rf $T' EXIT
gcc -O1 -w -o $T/t $HERE/fixtures/homesessapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); APW=$(k Ann pw); BPW=$(k Bob pw)
printf %s "$(k Ann home)" > $T/ka; printf %s "$(k Bob home)" > $T/kb
truncate -s 64M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; mkdir -p $R; N=0; F=0
ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
t() { $T/t $R $T/ls.json "$@"; }
body() { node -e "process.stdout.write(JSON.stringify({n:process.argv[1],p:process.argv[2]}))" "$1" "$2" > $T/b; }
tick() { echo "$1" | sed -n 's/.*"t":"\([0-9a-f]*\)".*/\1/p'; }
H=/persist/var/log/health.log
printf 'Ann wrote this' > $T/fa; printf 'Bob wrote this' > $T/fb; printf 'changed' > $T/fx

# nobody signed in: the sign-in screen opens and fills the folders before a session exists
o=$(t "POST home/unlock?acct=$A <$T/ka" "POST home/unlock?acct=$B <$T/kb" "POST home/write?acct=$A&path=Documents/a.txt <$T/fa" "POST home/write?acct=$B&path=Documents/b.txt <$T/fb" "GET home/read?acct=$A&path=Documents/a.txt" "GET home/tree?acct=$B")
ok "1. nobody signed in: both folders made, written and read (the sign-in screen's moment, as before)" "$([ "$(echo "$o" | grep -c ' 200 ')" = 6 ] && echo 1)$(has "$o" 'Ann wrote this')" "$o"

# Bob signs in
o=$(t "POST home/unlock?acct=$B&session=1 <$T/kb")
ok "2. Bob signs in (session=1: RUN/home-session is Bob's)" "$(has "$o" ' 200 ')$(grep -qx "$B" /run/rudolf/home-session && echo 1)" "$o"
o=$(t "GET home/read?acct=$B&path=Documents/b.txt" "GET home/tree?acct=$B" "GET home/list?acct=$B&path=Documents" "GET home/stat?acct=$B&path=Documents/b.txt" "POST home/write?acct=$B&path=Documents/c.txt <$T/fx" "POST home/copy?acct=$B&from=Documents/c.txt&to=Documents/d.txt" "POST home/delete?acct=$B&path=Documents/d.txt")
ok "3. ...his own folder: read, tree, list, stat, write, copy and delete answered" "$([ "$(echo "$o" | grep -c ' 200 ')" = 7 ] && echo 1)$(has "$o" 'Bob wrote this')" "$o"
for rq in "GET home/read?acct=$A&path=Documents/a.txt" "GET home/tree?acct=$A" "GET home/list?acct=$A&path=Documents" "GET home/stat?acct=$A&path=Documents/a.txt" \
	"GET home/hash?acct=$A&path=Documents/a.txt" "GET home/link?acct=$A&path=Documents/a.txt" "GET home/recovered?acct=$A" \
	"POST home/write?acct=$A&path=Documents/a.txt <$T/fx" "POST home/append?acct=$A&path=.rudolf/events.log <$T/fx" "POST home/mkdir?acct=$A&path=Documents/x" \
	"POST home/rename?acct=$A&from=Documents/a.txt&to=Documents/z.txt" "POST home/copy?acct=$A&from=Documents/a.txt&to=Documents/y.txt" \
	"POST home/delete?acct=$A&path=Documents/a.txt" "POST home/lock?acct=$A"; do
	o=$(t "$rq"); ok "4. Bob signed in, Ann's folder refused: ${rq%%\?*}" "$(has "$o" ' 403 ')$(has "$o" "another account")" "$o"; done
ok "5. ...and Ann's file is untouched, her folder still open (her lock refused too)" "$([ "$(cat $R/$A/Documents/a.txt)" = 'Ann wrote this' ] && [ ! -e $R/$A/Documents/z.txt ] && [ ! -e $R/$A/Documents/x ] && echo 1)"
LB=$(echo "$B" | tr 'A-Z' 'a-z')
o=$(t "GET home/read?acct=$LB&path=Documents/b.txt"); ok "6. an id that differs from Bob's only in case is another account's (403)" "$(has "$o" ' 403 ')" "$o"
o=$(t "GET home"); ok "7. GET home (the sign-in screen's list) unchanged, the session named in it" "$(has "$o" ' 200 ')$(has "$o" "\"session\":\"$B\"")$(has "$o" "\"id\":\"$A\"")" "$o"
o=$(t "POST home/unlock?acct=$A <$T/ka"); ok "8. unlock still takes the folder's own key (its secret), as before" "$(has "$o" ' 200 ')" "$o"

# the administrator's permission
body Bob "$BPW"; o=$(t "POST home/admit?acct=$A <$T/b")
ok "9. home/admit with a standard account's own password: refused, no answer" "$(has "$o" ' 403 ')$([ -z "$(tick "$o")" ] && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST home/admit?acct=$A <$T/b")
ok "10. ...an administrator's password typed in Bob's session: refused (only the administrator signed in is given one)" "$(has "$o" ' 403 ')$(has "$o" 'signed in')$([ -z "$(tick "$o")" ] && echo 1)" "$o"
o=$(t "GET home/admit?acct=$A"); ok "11. ...asked with GET: refused (405)" "$(has "$o" ' 405 ')" "$o"
o=$(t "POST home/unlock?acct=$A&session=1 <$T/ka")
ok "12. Ann signs in" "$(grep -qx "$A" /run/rudolf/home-session && echo 1)" "$o"
o=$(t "GET home/read?acct=$B&path=Documents/b.txt"); ok "13. Ann signed in: Bob's folder refused without a permission" "$(has "$o" ' 403 ')" "$o"
body Ann wrong; o=$(t "POST home/admit?acct=$B <$T/b"); ok "14. ...a wrong password: refused" "$(has "$o" ' 403 ')$([ -z "$(tick "$o")" ] && echo 1)" "$o"
body Ann "$APW"; o=$(t "POST home/admit?acct=$A <$T/b"); ok "15. ...her own folder needs none (400)" "$(has "$o" ' 400 ')" "$o"
o=$(t "POST home/admit?acct=uNobody99 <$T/b"); ok "16. ...an account with no folder: 404" "$(has "$o" ' 404 ')" "$o"
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o")
ok "17. ...her password: a one-time answer (32 hex digits), said in the security log without the password" "$(has "$o" ' 200 ')$([ ${#TK} = 32 ] && echo 1)$(grep -q "administrator Ann opened the folder of the account $B" $H && echo 1)$(! grep -q "$APW" $H && echo 1)" "$o"
o=$(t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK"); ok "18. the answer lets Bob's folder through" "$(has "$o" ' 200 ')$(has "$o" 'Bob wrote this')" "$o"
o=$(t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK"); ok "19. ...once, not twice: the same answer again is refused" "$(has "$o" ' 403 ')$(has "$o" 'not accepted')" "$o"
o=$(t "GET home/tree?acct=$B" "POST home/write?acct=$B&path=Documents/from-ann.txt <$T/fx")
ok "20. ...and Bob's folder is answered for the rest of Ann's session (as the page keeps it in C:\\USERS)" "$([ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && [ -f $R/$B/Documents/from-ann.txt ] && echo 1)" "$o"
o=$(t "POST home/lock?acct=$B" "POST home/unlock?acct=$B <$T/kb" "GET home/read?acct=$B&path=Documents/b.txt")
ok "21. the permission ends with the folder's lock: opened again with its key, it is refused" "$(echo "$o" | sed -n 1p | grep -q ' 200 ' && echo "$o" | sed -n 3p | grep -q ' 403 ' && echo 1)" "$o"
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o"); o=$(t "POST home/lock?acct=$B&t=$TK")
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o"); o="$o
$(t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK")"
ok "22. a permission never opens a locked folder (Bob's locked with one; a new one for it: 423, its key is needed)" "$(echo "$o" | sed -n 2p | grep -q ' 423 ' && echo 1)" "$o"
o=$(t "POST home/unlock?acct=$B <$T/kb" "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o")
sed -i "s/ [0-9]\{10\} / 1000000000 /" /run/rudolf/home-admit/$B.t
o=$(t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK"); ok "23. an answer out of time (60 s) is refused" "$(has "$o" ' 403 ')" "$o"
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o")
o=$(t "GET home/read?acct=$B&path=Documents/b.txt&t=0123456789abcdef0123456789abcdef" "GET home/read?acct=$B&path=Documents/b.txt&t=$TK")
ok "24. a wrong answer is refused, and takes the right one with it (one try)" "$(echo "$o" | sed -n 1p | grep -q ' 403 ' && echo "$o" | sed -n 2p | grep -q ' 403 ' && echo 1)" "$o"
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o"); o=$(t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK")
cp /run/rudolf/home-session $T/s; rm /run/rudolf/home-session; cp $T/s /run/rudolf/home-session
o=$(t "GET home/read?acct=$B&path=Documents/b.txt")
ok "25. the permission ends with the session: a new sign-in (a new session file, even the same account's) is refused" "$(has "$o" ' 403 ')" "$o"
o=$(t "POST home/admit?acct=$B <$T/b"); TK=$(tick "$o"); t "GET home/read?acct=$B&path=Documents/b.txt&t=$TK" >/dev/null
o=$(t "POST home/unlock?acct=$B&session=1 <$T/kb" "POST home/unlock?acct=$A&session=1 <$T/ka" "GET home/read?acct=$B&path=Documents/b.txt")
ok "26. ...and a sign-in clears every permission (none left in RUN)" "$(echo "$o" | sed -n 3p | grep -q ' 403 ' && [ -z "$(ls -A /run/rudolf/home-admit)" ] && echo 1)" "$o $(ls -A /run/rudolf/home-admit)"

# the downloads store's account folders (item 3)
mkdir -p $R/uTwin0001 $R/utwin0001
o=$(t "DLD utwin0001" "DLD $LB" "DLD shared")
ok "27. the downloads store: two accounts whose ids differ only in case get no shared folder; one account and the shared store do" "$([ "$(echo "$o" | tr '\n' ' ')" = "DLD 0 DLD 1 DLD 1 " ] && [ ! -e /home/rudolf/Downloads/.accounts/utwin0001 ] && echo 1)" "$o"
ok "28. ...said in the security log" "$(grep -q 'uTwin0001 and utwin0001 have ids that differ only in case\|utwin0001 and uTwin0001 have ids that differ only in case' $H && echo 1)" "$(tail -3 $H)"
rmdir $R/uTwin0001 $R/utwin0001

# Guest
o=$(t "POST home/lock?acct=$A" "POST home/guest")
ok "29. Ann signs out, Guest signs in" "$([ ! -e /run/rudolf/home-session ] && [ -e /run/rudolf/guest-session ] && echo 1)" "$o"
o=$(t "POST home/unlock?acct=$B <$T/kb" "GET home/read?acct=$B&path=Documents/b.txt" "POST home/admit?acct=$B <$T/b")
ok "30. Guest signed in: an account's folder is refused, and no permission is given" "$(echo "$o" | sed -n 2p | grep -q ' 403 ' && echo "$o" | sed -n 3p | grep -q ' 403 ' && echo 1)" "$o"
rm -f /run/rudolf/guest-session
o=$(t "GET home/read?acct=$B&path=Documents/b.txt" "POST home/admit?acct=$B <$T/b")
ok "31. nobody signed in again: answered as before; a permission is not given (nothing to give it to)" "$(echo "$o" | sed -n 1p | grep -q ' 200 ' && echo "$o" | sed -n 2p | grep -q ' 409 ' && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
