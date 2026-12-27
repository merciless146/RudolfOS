#!/bin/sh
# 1.5.6 (plan stage 1): rudolfd's home/* requests on a real ext4 drive with the encrypt feature, as RUDOLFDATA has:
# an account's folder is made with its key's policy, opens with that key only, is unreadable after home/lock; paths
# never leave it (.., links, absolute paths); writes are atomic and refuse an out-of-date base version; large files go
# in pieces; rename, copy and delete; the binds for Linux apps. Compiled from rudolfd.c. Needs root (a loop device and
# a private mount namespace).   sh homeapi_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$HAT_INNER" ] && exec env HAT_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/homeapi.XXXXXX)
mount -t tmpfs none /run; mkdir -p /run/rudolf
# 1.6.1 (docs/plan-1.6.1.md Part 11, drives part 2): HAT_VIA=helper runs every check with the unlock, the lock and the
# binds done by the drives helper and drives-home (built with -DRR_TEST, as roothelpers161_t.sh builds the helpers),
# as rudolfd does on the system: the same answers and the same files, check for check
RDIR=; [ "$HAT_VIA" = helper ] && { RDIR="-DRD_ROOT_DIR=\"$T/root\""; mkdir -p $T/root; echo "(through the drives helper and drives-home)"; }
gcc -O1 -w $RDIR -o $T/t $HERE/fixtures/homeapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
# (1.6.4: also with a home listing limit of 40, for checks 30-34; built here, before the binds cover /home)
gcc -O1 -w $RDIR -DHOME_TREE_LIM=40 -o $T/t40 $HERE/fixtures/homeapi.c -lz >$T/cc40 2>&1 || { echo "FAIL build (limit 40): $(head -c 600 $T/cc40)"; exit 1; }
# (1.6.4: the kept rest of the tree lasting 2 s, for check 40)
gcc -O1 -w $RDIR -DHOME_TC_LIFE=2 -o $T/t2 $HERE/fixtures/homeapi.c -lz >$T/cc2 2>&1 || { echo "FAIL build (life 2): $(head -c 600 $T/cc2)"; exit 1; }
truncate -s 96M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
if [ "$HAT_VIA" = helper ]; then
	CF="-O1 -w -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
	gcc $CF -o $T/root/drives $HERE/../../sys/rudolf-drives.c && gcc $CF -o $T/root/drives-home $HERE/../../sys/rudolf-drives-home.c -lz || { echo "FAIL build the helpers"; exit 1; }
	chmod 700 $T/root/drives $T/root/drives-home
	# (the helpers get no environment from rudolfd: what BIND says for this request goes into their configuration)
	t() { printf 'RR_TEST_DIR=%s\nRR_TEST_HOMEROOT=%s\nRR_TEST_NOBIND=%s\nRR_TEST_AUON=0\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\n' $T/root $R "$([ -n "$BIND" ] && echo 0 || echo 1)" $T/aumap $T/rrhealth > $T/rr.conf; $T/t $R "$@"; }
else t() { $T/t $R "$@"; }; fi
K1=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n'); K2=$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')
printf %s "$K1" > $T/k1; printf %s "$K2" > $T/k2; printf 'Dear diary' > $T/a; head -c 300000 /dev/urandom > $T/big; printf 'v2' > $T/b
o=$(t "POST home/unlock?acct=u-boss <$T/k1")
ok "1. the first unlock makes the account's folder (and says made)" "$(has "$o" '"message":"made"')" "$o"
ok "2. ...encrypted with the key's policy, with the usual folders" "$([ -d $R/u-boss/Documents ] && [ -d $R/u-boss/.Trash ] && [ "$(stat -c %u $R/u-boss/Documents)" = 1000 ] && echo 1)" "$(ls -la $R/u-boss)"
o=$(t "POST home/write?acct=u-boss&path=Documents/diary.txt&base=new <$T/a" "GET home/read?acct=u-boss&path=Documents/diary.txt")
ok "3. a file is written and read back" "$(has "$o" "Dear diary")" "$o"
V=$(echo "$o" | head -1 | sed 's/.*"v":"\([^"]*\)".*/\1/')
o=$(t "POST home/write?acct=u-boss&path=Documents/diary.txt&base=new <$T/b")
ok "4. base=new refuses to replace an existing file" "$(has "$o" "409")" "$o"
o=$(t "POST home/write?acct=u-boss&path=Documents/diary.txt&base=$V <$T/b" "POST home/write?acct=u-boss&path=Documents/diary.txt&base=$V <$T/a" "GET home/read?acct=u-boss&path=Documents/diary.txt")
ok "5. a write with the current version replaces it; one with an old version is refused (conflict)" "$([ "$(echo "$o" | sed -n 1p | grep -c '200 OK')" = 1 ] && [ "$(echo "$o" | sed -n 2p | grep -c '"conflict":true')" = 1 ] && echo "$o" | sed -n 3p | grep -q '|v2$' && echo 1)" "$o"
o=$(t "POST home/write?acct=u-boss&path=Pictures/big.bin&part=1 <$T/big" "POST home/write?acct=u-boss&path=Pictures/big.bin&part=1 <$T/big" "POST home/write?acct=u-boss&path=Pictures/big.bin&final=1")
ok "6. a large file in pieces arrives whole, with no piece file left" "$([ "$(stat -c %s $R/u-boss/Pictures/big.bin)" = 600000 ] && [ -z "$(ls -A $R/u-boss/Pictures | grep rudolf-part)" ] && echo 1)" "$o $(ls -la $R/u-boss/Pictures)"
o=$(t "GET home/tree?acct=u-boss")
ok "7. tree lists every folder and file with size and version" "$(echo "$o" | sed 's/^[^|]*|//' | python3 -c 'import json,sys; j=json.load(sys.stdin); p={i["p"]:i for i in j["items"]}; print(1 if p["Documents/diary.txt"]["s"]==2 and p["Pictures/big.bin"]["s"]==600000 and p["Documents"]["d"]==1 and "v" in p["Documents/diary.txt"] else 0)')" "$o"
for bad in "../u-x/a" "/etc/passwd" "Documents/../../x" "Documents//x" "./a" "a/./b"; do
	o=$(t "GET home/read?acct=u-boss&path=$bad"); ok "8. a bad path is refused: $bad" "$(has "$o" "400")" "$o"; done
ln -s /etc $R/u-boss/Documents/link; mkdir -p $R/u-boss/Music; ln -s ../../ $R/u-boss/Music/up
o=$(t "GET home/read?acct=u-boss&path=Documents/link/hostname" "GET home/list?acct=u-boss&path=Music/up" "POST home/write?acct=u-boss&path=Documents/link/x&mkdirs=1 <$T/a")
ok "9. links are never followed (reading, listing, writing through one)" "$([ "$(echo "$o" | grep -c ' 404 ')" = 3 ] && [ ! -e /etc/x ] && echo 1)" "$o"
o=$(t "GET home/tree?acct=u-boss&path=Documents"); ok "10. links are not listed" "$([ "$(has "$o" '"Documents/link"')" = 0 ] && echo 1)" "$o"
o=$(t "POST home/mkdir?acct=u-boss&path=Documents/Work/2026" "POST home/rename?acct=u-boss&from=Documents/diary.txt&to=Documents/Work/2026/diary.txt" "POST home/copy?acct=u-boss&from=Documents/Work&to=Desktop/Work%20copy" "POST home/copy?acct=u-boss&from=Documents/Work&to=Documents/Work/inside")
ok "11. mkdir, rename and copy (a folder, recursively); a folder is not copied into itself" "$([ -f $R/u-boss/Documents/Work/2026/diary.txt ] && [ "$(cat "$R/u-boss/Desktop/Work copy/2026/diary.txt")" = v2 ] && echo "$o" | sed -n 4p | grep -q ' 400 ' && echo 1)" "$o"
# (1.6.5, desktop/home56.js 'mv': File Explorer does not show names with a dot or links; the rename it asks for takes them along, to .Trash and back too)
mkdir -p $R/u-boss/Hk/.git $R/u-boss/Hk/s; echo c > $R/u-boss/Hk/.git/config; echo e > $R/u-boss/Hk/.env; echo m > $R/u-boss/Hk/s/m.txt; ln -s s/m.txt $R/u-boss/Hk/lnk; ln -s /nowhere $R/u-boss/Hk/s/.dead
o=$(t "POST home/rename?acct=u-boss&from=Hk&to=Hk2" "POST home/mkdir?acct=u-boss&path=HkIn" "POST home/rename?acct=u-boss&from=Hk2&to=HkIn/Hk" "POST home/rename?acct=u-boss&from=HkIn/Hk&to=.Trash/hk1/Hk" "POST home/rename?acct=u-boss&from=.Trash/hk1/Hk&to=Hk")
ok "11b. a folder renamed, moved, put in .Trash and back: its hidden files and its links are in it" "$([ "$(echo "$o" | grep -c ' 200 ')" = 5 ] && [ "$(cat $R/u-boss/Hk/.git/config $R/u-boss/Hk/.env $R/u-boss/Hk/lnk | tr -d '\n')" = cem ] && [ "$(readlink $R/u-boss/Hk/s/.dead)" = /nowhere ] && [ ! -e $R/u-boss/Hk2 ] && [ ! -e $R/u-boss/HkIn/Hk ] && echo 1)" "$o"
rm -rf $R/u-boss/Hk $R/u-boss/HkIn
o=$(t "POST home/rename?acct=u-boss&from=Pictures/big.bin&to=Desktop/Work%20copy" "POST home/delete?acct=u-boss&path=Desktop/Work%20copy" "POST home/delete?acct=u-boss&path=")
ok "12. rename onto an existing name is refused without replace=1; delete removes a folder; the account's folder itself cannot be deleted" "$(echo "$o" | sed -n 1p | grep -q ' 409 ' && [ ! -e "$R/u-boss/Desktop/Work copy" ] && echo "$o" | sed -n 3p | grep -q ' 400 ' && [ -d $R/u-boss ] && echo 1)" "$o"
o=$(t "POST home/unlock?acct=u-kid <$T/k2" "POST home/write?acct=u-kid&path=Documents/kid.txt <$T/a" "GET home/read?acct=u-kid&path=../u-boss/Documents/Work/2026/diary.txt")
ok "13. a second account has its own folder; it cannot reach the first" "$([ -f $R/u-kid/Documents/kid.txt ] && echo "$o" | sed -n 3p | grep -q ' 400 ' && echo 1)" "$o"
o=$(t "POST home/unlock?acct=u-kid <$T/k1"); ok "14. another account's key does not open it" "$(has "$o" "403")" "$o"
o=$(t "GET home/read?acct=u-boss&path=Documents/Work/2026/diary.txt"); ok "15. ...and the right account stays open (its key was not taken out)" "$(has "$o" "|v2")" "$o"
# 1.6.0 (plan Part 22): Oracle's websites in a folder of their own beside the home folder, the desktop user's, under the same key
ok "15a. the first unlock also makes the account's Oracle folder ($T/m/oracle/u-boss): the desktop user's (1000), 0700" "$([ -d $T/m/oracle/u-boss ] && [ "$(stat -c %u:%a $T/m/oracle/u-boss)" = 1000:700 ] && [ "$(stat -c %a $T/m/oracle)" = 711 ] && echo 1)" "$(ls -la $T/m/oracle 2>&1)"
mkdir -p $T/m/oracle/u-boss/chromium/Default; echo 'session=sess-secret-77' > $T/m/oracle/u-boss/chromium/Default/Cookies
ok "15b. ...a second account's Oracle folder is its own" "$([ -d $T/m/oracle/u-kid ] && [ ! -e $T/m/oracle/u-kid/chromium ] && echo 1)"
o=$(t "POST home/lock?acct=u-boss" "GET home/read?acct=u-boss&path=Documents/Work/2026/diary.txt" "GET home")
ok "15c. after lock, the Oracle folder's names and contents are unreadable too, also to root (the same key)" "$([ ! -e $T/m/oracle/u-boss/chromium ] && ! grep -rqa 'sess-secret' $T/m/oracle/u-boss 2>/dev/null && echo 1)" "$(ls $T/m/oracle/u-boss | head -3)"
o=$(t "POST home/unlock?acct=u-boss <$T/k1")
ok "15d. unlocked again: the websites' data is back, nothing made again" "$(grep -q sess-secret-77 $T/m/oracle/u-boss/chromium/Default/Cookies && echo 1)" "$o"
exec 7< $T/m/oracle/u-boss/chromium/Default/Cookies
o=$(t "POST home/lock?acct=u-boss")
ok "15e. locked with a file still open (Oracle's Chromium closing): said, the open file still readable" "$([ "$(has "$o" 'still open')" = 1 ] && head -c 40 <&7 | grep -q sess-secret && echo 1)" "$o"
exec 7<&-; sleep 5
ok "15f. ...once it is closed, the key is wiped by itself (asked again in the background): names unreadable" "$([ ! -e $T/m/oracle/u-boss/chromium ] && echo 1)" "$(ls $T/m/oracle/u-boss | head -3)"
o=$(t "POST home/unlock?acct=u-boss <$T/k1")
# the choice "Keep my websites encrypted" (Part 22 item 5), kept in the encrypted home folder
o=$(t "OWG u-kid"); ok "15g. unset, and no Oracle profile yet: -1 (each desktop's own default)" "$(has "$o" 'OWG -1')" "$o"
o=$(t "OWG u-boss"); ok "15h. unset, but the Oracle folder holds a profile: on (a choice file removed from the drive does not turn it off)" "$(has "$o" 'OWG 1')" "$o"
o=$(t "OWS u-boss?off" "OWG u-boss"); ok "15i. turned off: kept in the home folder's .rudolf, read back" "$([ "$(has "$o" 'OWG 0')" = 1 ] && [ "$(cat $R/u-boss/.rudolf/oracle-websites)" = off ] && echo 1)" "$o"
ln -s $T/planted $R/u-boss/.rudolf/oracle-websites.t; o=$(t "OWS u-boss?on" "OWG u-boss")
ok "15j. a link the account planted is not followed (written in its place), turned on again" "$([ ! -e $T/planted ] && [ "$(has "$o" 'OWG 1')" = 1 ] && [ ! -L $R/u-boss/.rudolf/oracle-websites ] && echo 1)" "$o"
o=$(t "POST home/lock?acct=u-boss" "GET home/read?acct=u-boss&path=Documents/Work/2026/diary.txt" "GET home")
ok "16. after lock, the folder is refused (423)" "$(echo "$o" | sed -n 2p | grep -q ' 423 ' && echo 1)" "$o"
ok "17a. ...the websites choice too: unreadable while locked (-1)" "$(has "$(t "OWG u-boss")" 'OWG -1')"
ok "17. ...and its names and contents are unreadable on the disk, also to root" "$([ ! -e $R/u-boss/Documents ] && ! grep -rqa 'Dear diary\|v2' $R/u-boss 2>/dev/null && echo 1)" "$(ls $R/u-boss | head -3)"
ok "18. GET home lists the accounts, open or locked" "$(echo "$o" | sed -n 3p | grep -q '"id":"u-boss","unlocked":false' && echo "$o" | sed -n 3p | grep -q '"id":"u-kid","unlocked":true' && echo 1)" "$o"
o=$(t "POST home/unlock?acct=u-boss <$T/k1" "GET home/read?acct=u-boss&path=Documents/Work/2026/diary.txt")
ok "19. unlocked again with its key (not made again), the files are back" "$([ "$(has "$o" "|v2")" = 1 ] && echo "$o" | sed -n 1p | grep -q '"message":"unlocked"' && echo 1)" "$o"
o=$(t "POST home/unlock?acct=../x <$T/k1" "POST home/unlock?acct=guest <$T/k1" "POST home/unlock?acct=u-boss <$T/a")
ok "20. bad accounts and bad keys are refused" "$([ "$(echo "$o" | grep -c ' 400 ')" = 3 ] && echo 1)" "$o"
# the binds for Linux apps (a private /home here)
mount -t tmpfs none /home; mkdir -p /home/rudolf/Documents; echo old > /home/rudolf/Documents/old.txt
o=$(BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1")
ok "21. session=1: Linux apps' Documents is the account's" "$([ -d /home/rudolf/Documents/Work/2026 ] && [ ! -e /home/rudolf/Documents/old.txt ] && grep -q u-boss /run/rudolf/home-session && echo 1)" "$o $(ls /home/rudolf/Documents)"
o=$(BIND=1 t "POST home/lock?acct=u-boss")
ok "22. lock: the binds go, and what was there before is back" "$([ -f /home/rudolf/Documents/old.txt ] && [ ! -e /run/rudolf/home-session ] && echo 1)" "$o"
# stage 2: a large download moved in (across file systems here, as across the vault's encryption: copied), and links
mkdir -p /home/rudolf/Downloads/.accounts/u-boss /home/rudolf/Downloads/.accounts/u-kid; head -c 2000000 /dev/urandom > /home/rudolf/Downloads/.accounts/u-boss/movie.mp4; echo x > /home/rudolf/Downloads/.accounts/u-kid/theirs.txt
o=$(t "POST home/unlock?acct=u-boss <$T/k1" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-boss/movie.mp4&to=Downloads/MOVIE.MP4")
ok "23. adopt: a large download moves into the account's Downloads (copied across file systems, the original gone)" "$([ "$(stat -c %s $R/u-boss/Downloads/MOVIE.MP4 2>/dev/null)" = 2000000 ] && [ ! -e /home/rudolf/Downloads/.accounts/u-boss/movie.mp4 ] && echo 1)" "$o"
o=$(t "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-kid/theirs.txt&to=Documents/x" "POST home/adopt?acct=u-boss&from=/etc/hostname&to=Documents/x" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.incoming/x&to=Documents/x")
ok "24. adopt refuses another account's download and anything outside Downloads" "$([ "$(echo "$o" | grep -c ' 400 ')" = 3 ] && [ -e /home/rudolf/Downloads/.accounts/u-kid/theirs.txt ] && echo 1)" "$o"
# 1.6.4 Part 20, item 1 (C:\'s move into the home): keep=1 copies, the original left for the accounts whose C:\ still names it
head -c 1500000 /dev/urandom > /home/rudolf/Downloads/.accounts/u-boss/game.zip; head -c 1600000 /dev/urandom > /home/rudolf/Downloads/SHARED.ZIP
o=$(t "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-boss/game.zip&to=Drive C/PROGRAMS/GAME.ZIP&keep=1" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/SHARED.ZIP&to=Drive C/SHARED.ZIP&keep=1")
ok "24b. adopt keep=1: copied into the folder, the same bytes, and the original still there (the account's own and the store's top)" "$(cmp -s $R/u-boss/"Drive C"/PROGRAMS/GAME.ZIP /home/rudolf/Downloads/.accounts/u-boss/game.zip && cmp -s $R/u-boss/"Drive C"/SHARED.ZIP /home/rudolf/Downloads/SHARED.ZIP && echo 1)" "$o"
ln -s /etc/hostname /home/rudolf/Downloads/.accounts/u-boss/link.txt
o=$(t "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-kid/theirs.txt&to=Documents/y&keep=1" "POST home/adopt?acct=u-boss&from=/etc/hostname&to=Documents/y&keep=1" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-boss/../u-kid/theirs.txt&to=Documents/y&keep=1" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-boss/link.txt&to=Documents/y&keep=1")
ok "24c. keep=1 reaches nothing a move could not: another account's download, outside Downloads, .., a link (all refused, nothing copied)" "$([ "$(echo "$o" | grep -c ' 40[04] ')" = 4 ] && [ ! -e $R/u-boss/Documents/y ] && echo 1)" "$o"
rm -f /home/rudolf/Downloads/.accounts/u-boss/link.txt /home/rudolf/Downloads/.accounts/u-boss/game.zip /home/rudolf/Downloads/SHARED.ZIP
o=$(t "GET home/link?acct=u-boss&path=Downloads/MOVIE.MP4" "GET home/link?acct=u-boss&path=Downloads/NONE.MP4")
id=$(echo "$o" | sed -n 1p | sed 's/.*\/dlf\/\([0-9a-f]*\).*/\1/')
ok "25. link: a /dlf/ link holding the account and the path (walked again when used), not a resolved path" "$([ "$(cat /run/rudolf/dlf/$id 2>/dev/null)" = "home:u-boss:Downloads/MOVIE.MP4" ] && echo "$o" | sed -n 2p | grep -q ' 404 ' && echo 1)" "$o"
# 1.5.6: Downloads joins the binds. The downloads store (here a link into another folder, as the encrypted folder is)
# gets its own bind, /run/rudolf/dl, so Chromium's .incoming and the files Linux apps saved before stay reachable
DS=$T/m/vaultdl; mkdir -p $DS/.incoming $DS/.accounts/u-boss; echo partial > $DS/.incoming/x.crdownload; echo linux > $DS/LINUX.TXT
rm -rf /home/rudolf/Downloads; ln -s $DS /home/rudolf/Downloads
o=$(BOOT=1 BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1")
ok "25b. session=1: Linux apps' Downloads is the account's own (MOVIE.MP4), the store is at /run/rudolf/dl" "$([ -f /home/rudolf/Downloads/MOVIE.MP4 ] && [ ! -e /home/rudolf/Downloads/LINUX.TXT ] && [ -f /run/rudolf/dl/.incoming/x.crdownload ] && [ -f /run/rudolf/dl/LINUX.TXT ] && [ -d /run/rudolf/dl/.quarantine ] && echo 1)" "$o $(ls -A /home/rudolf/Downloads) / $(ls -A /run/rudolf/dl)"
o=$(BIND=1 t "GET home")
ok "25b2. a later request (its own process in rudolfd) still knows Downloads is bound: it reads the mounts" "$(echo "$o" | grep -q '"downloadsBound":true' && echo 1)" "$o"
echo new > /run/rudolf/dl/.accounts/u-boss/new.bin   # (DS itself is covered by the account's bind now)
o=$(BIND=1 t "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/.accounts/u-boss/new.bin&to=Downloads/NEW.BIN" "POST home/adopt?acct=u-boss&from=/home/rudolf/Downloads/LINUX.TXT&to=Downloads/LINUX.TXT")
ok "25c. ...the desktop's paths (/home/rudolf/Downloads/.accounts/..., and the top) still reach the store: adopt works" "$([ -f $R/u-boss/Downloads/NEW.BIN ] && [ -f $R/u-boss/Downloads/LINUX.TXT ] && [ ! -e /run/rudolf/dl/LINUX.TXT ] && echo 1)" "$o"
o=$(BOOT=1 BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1")
ok "25d. rudolfd started again in the session: the binds are made again, not stacked" "$([ "$(grep -c ' /home/rudolf/Downloads \| '$DS' ' /proc/self/mounts)" -le 1 ] && [ -f /home/rudolf/Downloads/NEW.BIN ] && [ -f /run/rudolf/dl/.incoming/x.crdownload ] && echo 1)" "$(grep -E 'rudolf|vaultdl' /proc/self/mounts)"
o=$(BIND=1 t "POST home/lock?acct=u-boss")
ok "25e. lock: Downloads is the store again, its bind at /run/rudolf/dl stays" "$([ -f /home/rudolf/Downloads/.incoming/x.crdownload ] && [ ! -e /home/rudolf/Downloads/NEW.BIN ] && [ -f /run/rudolf/dl/.incoming/x.crdownload ] && echo 1)" "$o $(ls -A /home/rudolf/Downloads)"
# the Vivobook: at start-up Downloads is in the locked encrypted folder, so its name is not found yet
umount -l /run/rudolf/dl; rmdir /run/rudolf/dl; mv $DS $DS.locked
o=$(BOOT=1 BIND=1 t "GET home")
ok "25f. Downloads not found at the start (locked): /run/rudolf/dl is a link to Downloads, and Downloads is not bound" "$([ -L /run/rudolf/dl ] && [ "$(readlink /run/rudolf/dl)" = /home/rudolf/Downloads ] && echo "$o" | grep -q '"downloadsBound":false' && echo 1)" "$o $(ls -la /run/rudolf)"
mv $DS.locked $DS
BOOT=1 BIND=1 t "GET home" >/dev/null   # (vault/unlock calls dl_home_boot)
o=$(BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1" "GET home")
ok "25g. once it is found (unlocked): the link becomes the bind, and Downloads joins the account's binds" "$([ -d /run/rudolf/dl ] && [ ! -L /run/rudolf/dl ] && [ -f /run/rudolf/dl/.incoming/x.crdownload ] && [ -f /home/rudolf/Downloads/NEW.BIN ] && echo "$o" | grep -q '"downloadsBound":true' && echo 1)" "$o $(ls -la /run/rudolf)"
# the top of the store (Linux apps' Downloads before): identical copies go; with one account folder the rest moves in
echo new > /run/rudolf/dl/NEW.BIN; echo other > /run/rudolf/dl/OTHER.TXT; echo part > /run/rudolf/dl/x.iso.crdownload
o=$(BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1" 2>&1)
ok "25h. sign-in with Downloads bound: the identical copy at the top goes; OTHER.TXT stays (two account folders); the partial stays" "$([ ! -e /run/rudolf/dl/NEW.BIN ] && [ -f /run/rudolf/dl/OTHER.TXT ] && [ -f /run/rudolf/dl/x.iso.crdownload ] && [ -f $R/u-boss/Downloads/NEW.BIN ] && echo 1)" "$o $(ls -A /run/rudolf/dl)"
mv $R/u-kid $T/kid.aside; echo diff > /run/rudolf/dl/new.bin; mkdir -p $R/u-boss/Downloads/.accounts/u-boss
o=$(BIND=1 t "POST home/unlock?acct=u-boss&session=1 <$T/k1" 2>&1)
ok "25i. ...with one account folder: OTHER.TXT moves in, a different new.bin gets a free name (new (2).bin), an empty stray .accounts goes, and rudolfd says so" "$([ -f $R/u-boss/Downloads/OTHER.TXT ] && [ "$(cat "$R/u-boss/Downloads/new (2).bin")" = diff ] && [ "$(cat $R/u-boss/Downloads/NEW.BIN)" = new ] && [ ! -e /run/rudolf/dl/OTHER.TXT ] && [ -f /run/rudolf/dl/x.iso.crdownload ] && [ ! -e $R/u-boss/Downloads/.accounts ] && echo "$o" | grep -q '1 files moved in\|2 files moved in' && echo 1)" "$o $(ls -A $R/u-boss/Downloads) / $(ls -A /run/rudolf/dl)"
mv $T/kid.aside $R/u-kid
# the wizard gives a file in the account's folder; Linux sees it under /home/rudolf (home_linux_path)
o=$(BIND=1 t "LP $R/u-boss/Downloads/a b.deb" "LP $R/u-boss/Documents/x/y.deb" "LP $R/u-boss/Desktop/z.deb" "LP $R/u-kid/Downloads/k.deb" "LP $R/u-boss/Downloads/../../u-kid/Downloads/k.deb" "LP /etc/passwd")
ok "25j. a file in the signed-in account's Downloads, Documents or Desktop (Part 22, item 5: shared into Debian) -> /home/rudolf/...; another account, .. and other paths are not" "$([ "$(echo "$o" | tr '\n' '|')" = "LP /home/rudolf/Downloads/a b.deb|LP /home/rudolf/Documents/x/y.deb|LP /home/rudolf/Desktop/z.deb|LP -|LP -|LP -|" ] && echo 1)" "$o"
# 1.5.6: home/hash (File Explorer's Find duplicates): a file's SHA-256, read in place; never a link, a folder or outside
cp $T/big $T/m/accounts/u-boss/Pictures/dup.bin 2>/dev/null || t "POST home/write?acct=u-boss&path=Pictures/dup.bin&base=new <$T/big" >/dev/null
o=$(t "GET home/hash?acct=u-boss&path=Pictures/dup.bin" "GET home/hash?acct=u-boss&path=Pictures" "GET home/hash?acct=u-boss&path=../u-kid/Documents/x")
ok "25k. home/hash gives the file's SHA-256; a folder and a path outside the account are refused" "$(echo "$o" | sed -n 1p | grep -q "\"sha256\":\"$(sha256sum $T/big | cut -c1-64)\"" && [ "$(echo "$o" | sed -n 2,3p | grep -c ' 40[04] ')" = 2 ] && echo 1)" "$o"
# 1.5.6: the desktop's account ids have capitals (u and 8 letters and digits): such a folder is made and opened (QEMU
# t156: uQppGToP7 got "bad account" and never moved to the disk). (1.6.3 Part 25: u-boss signs out first -- the move is made
# before the account's session exists, and while u-boss is signed in another account's folder is refused: home164_t.sh)
BIND=1 t "POST home/lock?acct=u-boss" >/dev/null
o=$(t "POST home/unlock?acct=uQppGToP7 <$T/k2" "POST home/write?acct=uQppGToP7&path=Documents/x.txt&base=new <$T/a" "GET home/read?acct=uQppGToP7&path=Documents/x.txt" "POST home/lock?acct=uQppGToP7" "POST home/unlock?acct=u/../x <$T/k2")
ok "25l. an account id with capitals is a folder of its own (made, written, read); a path in its place is still refused" "$(echo "$o" | grep -q "\"made\"" && [ "$(echo "$o" | grep -c "Dear diary")" = 1 ] && echo "$o" | tail -1 | grep -q ' 400 ' && echo 1)" "$o"
# ...and its large download, kept in Downloads/.accounts/<the id in lower case> (dlAcct()), moves in (QEMU t156: "bad path"
# stopped the whole move)
mkdir -p /home/rudolf/Downloads/.accounts/uqppgtop7; head -c 300000 /dev/urandom > /home/rudolf/Downloads/.accounts/uqppgtop7/big.bin
o=$(t "POST home/unlock?acct=uQppGToP7 <$T/k2" "POST home/adopt?acct=uQppGToP7&from=/home/rudolf/Downloads/.accounts/uqppgtop7/big.bin&to=Downloads/BIG.BIN" "POST home/lock?acct=uQppGToP7")
ok "25m. an account id with capitals: its large download (in the lower-case folder) moves in" "$(echo "$o" | sed -n 2p | grep -q ' 200 ' && [ ! -e /home/rudolf/Downloads/.accounts/uqppgtop7/big.bin ] && echo 1)" "$o"
# 1.5.7 (plan stage 1): the desktop's Event Viewer events are appended to .rudolf/events.log in the account's folder
printf '2026-11-10T10:00:00Z sys one' > $T/e1; printf '2026-11-10T10:00:01Z fw two\n' > $T/e2
o=$(t "POST home/unlock?acct=u-boss <$T/k1" "POST home/append?acct=u-boss&path=.rudolf/events.log <$T/e1" "POST home/append?acct=u-boss&path=.rudolf/events.log <$T/e2")
ok "26a. append adds lines to .rudolf/events.log (a missing newline is added), owned by the account" "$([ "$(cat $R/u-boss/.rudolf/events.log)" = "$(printf '2026-11-10T10:00:00Z sys one\n2026-11-10T10:00:01Z fw two')" ] && [ "$(stat -c %u%a $R/u-boss/.rudolf/events.log)" = 1000600 ] && echo 1)" "$o $(cat $R/u-boss/.rudolf/events.log)"
o=$(t "POST home/append?acct=u-boss&path=Documents/diary.txt <$T/e1" "POST home/append?acct=u-boss&path=.rudolf/x.txt <$T/e1" "POST home/append?acct=u-boss&path=.rudolf/a/b.log <$T/e1" "POST home/append?acct=u-boss&path=.rudolf/.x.log <$T/e1" "POST home/append?acct=u-boss&path=.rudolf/../a.log <$T/e1")
ok "26b. append writes only .rudolf/*.log" "$([ "$(echo "$o" | grep -c ' 400 ')" = 5 ] && echo 1)" "$o"
ln -s /etc/hostname $R/u-boss/.rudolf/link.log
o=$(t "POST home/append?acct=u-boss&path=.rudolf/link.log <$T/e1"); ok "26c. ...never through a link" "$(has "$o" " 409 ")" "$o"
head -c 270000 /dev/zero | tr '\0' x > $R/u-boss/.rudolf/events.log
o=$(t "POST home/append?acct=u-boss&path=.rudolf/events.log <$T/e2")
ok "26d. past 256 KiB the log moves to events.log.1 and a new one starts" "$([ "$(stat -c %s $R/u-boss/.rudolf/events.log.1)" = 270000 ] && [ "$(cat $R/u-boss/.rudolf/events.log)" = '2026-11-10T10:00:01Z fw two' ] && echo 1)" "$o"
o=$(t "POST home/lock?acct=u-boss" "POST home/append?acct=u-boss&path=.rudolf/events.log <$T/e2")
ok "26e. a locked folder is not written (423)" "$(echo "$o" | sed -n 2p | grep -q ' 423 ' && echo 1)" "$o"
# 1.5.7 (plan stage 4): what a background task deletes is kept in .Recovered for 7 days; the Trash gives it back
o=$(t "POST home/unlock?acct=u-boss <$T/k1" "POST home/mkdir?acct=u-boss&path=Documents/Rec" "POST home/write?acct=u-boss&path=Documents/Rec/keep.txt <$T/a" "POST home/delete?acct=u-boss&path=Documents/Rec/keep.txt&recover=the%20desktop's%20sync")
ok "27a. delete with recover: the file leaves its place for .Recovered/<id>/, with where it was and why" "$([ ! -e $R/u-boss/Documents/Rec/keep.txt ] && [ "$(cat $R/u-boss/.Recovered/*/keep.txt)" = 'Dear diary' ] && grep -qx 'Documents/Rec/keep.txt' $R/u-boss/.Recovered/*/.from && echo "$o" | tail -1 | grep -q '"recovered"' && echo 1)" "$o $(ls -laR $R/u-boss/.Recovered)"
ok "27b. ...and the health log says so" "$(grep -q '"k":"recover".*Documents/Rec/keep.txt was deleted by the desktop.s sync and kept in Recovered for 7 days' /run/rudolf/health.log && echo 1)" "$(tail -2 /run/rudolf/health.log)"
o=$(t "GET home/recovered?acct=u-boss"); ID=$(echo "$o" | sed -n 's/.*"id":"\([0-9a-f-]*\)".*/\1/p' | head -1)
ok "27c. home/recovered lists it: where it was, why, its size" "$(echo "$o" | grep -q '"from":"Documents/Rec/keep.txt"' && echo "$o" | grep -q '"why":"the desktop.s sync"' && echo "$o" | grep -q '"name":"keep.txt","d":0,"s":10' && echo 1)" "$o"
rm -rf $R/u-boss/Documents/Rec
o=$(t "POST home/restore?acct=u-boss&id=$ID" "GET home/recovered?acct=u-boss")
ok "27d. restore puts it back where it was, making the folder again; it leaves Recovered" "$([ "$(cat $R/u-boss/Documents/Rec/keep.txt)" = 'Dear diary' ] && echo "$o" | sed -n 1p | grep -q '"path":"Documents/Rec/keep.txt"' && echo "$o" | sed -n 2p | grep -q '"items":\[\]' && echo 1)" "$o"
o=$(t "POST home/delete?acct=u-boss&path=Documents/Rec/keep.txt&recover=sync" "POST home/write?acct=u-boss&path=Documents/Rec/keep.txt <$T/b" "GET home/recovered?acct=u-boss"); ID=$(echo "$o" | sed -n 's/.*"id":"\([0-9a-f-]*\)".*/\1/p' | head -1)
o=$(t "POST home/restore?acct=u-boss&id=$ID")
ok "27e. a new file in its place stays; the recovered one comes back beside it as keep (2).txt" "$([ "$(cat $R/u-boss/Documents/Rec/keep.txt)" = v2 ] && [ "$(cat "$R/u-boss/Documents/Rec/keep (2).txt")" = 'Dear diary' ] && echo "$o" | grep -q '"path":"Documents/Rec/keep (2).txt"' && echo 1)" "$o"
o=$(t "POST home/delete?acct=u-boss&path=Documents/Rec&recover=sync" "GET home/recovered?acct=u-boss"); ID=$(echo "$o" | sed -n 's/.*"id":"\([0-9a-f-]*\)".*/\1/p' | head -1)
ok "27f. a folder is kept whole (its size is its files')" "$(echo "$o" | sed -n 2p | grep -q '"name":"Rec","d":1,"s":12' && echo 1)" "$o"
o=$(t "POST home/forget?acct=u-boss&id=$ID" "GET home/recovered?acct=u-boss")
ok "27g. forget deletes it at once" "$([ -z "$(ls $R/u-boss/.Recovered)" ] && echo "$o" | sed -n 2p | grep -q '"items":\[\]' && echo 1)" "$o"
OLD=$(( $(date +%s) - 8*86400 )); mkdir -p $R/u-boss/.Recovered/$OLD-abcd/x; echo 'Documents/x' > $R/u-boss/.Recovered/$OLD-abcd/.from
NEW=$(( $(date +%s) - 6*86400 )); mkdir -p $R/u-boss/.Recovered/$NEW-abcd/y; printf 'Documents/y\nsync\n' > $R/u-boss/.Recovered/$NEW-abcd/.from
o=$(t "GET home/recovered?acct=u-boss")
ok "27h. after 7 days it is deleted; 6 days old stays" "$([ ! -e $R/u-boss/.Recovered/$OLD-abcd ] && [ -d $R/u-boss/.Recovered/$NEW-abcd ] && echo 1)" "$o $(ls $R/u-boss/.Recovered)"
o=$(t "POST home/restore?acct=u-boss&id=../x" "POST home/restore?acct=u-boss&id=99-zz" "POST home/delete?acct=u-boss&path=.Recovered&recover=sync" "POST home/forget?acct=u-boss&id=1-abcd")
ok "27i. bad ids, Recovered itself and missing items are refused" "$(echo "$o" | sed -n 1p | grep -q ' 400 ' && echo "$o" | sed -n 2p | grep -q ' 400 ' && echo "$o" | sed -n 3p | grep -q ' 400 ' && echo "$o" | sed -n 4p | grep -q ' 404 ' && [ -d $R/u-boss/.Recovered ] && echo 1)" "$o"
o=$(t "POST home/write?acct=u-boss&path=Documents/gone.txt <$T/a" "POST home/delete?acct=u-boss&path=Documents/gone.txt")
ok "27j. a delete without recover (the person's own) is for good" "$([ ! -e $R/u-boss/Documents/gone.txt ] && ! grep -rqs 'gone.txt' $R/u-boss/.Recovered && echo 1)" "$o"
# 1.6.4 (the owner's ThinkPad, 2026-12-19: Downloads, Documents, Games and the Desktop never listed: a project folder of 225,165 files
# came first and the walk stopped at its limit). Built again with a limit of 40: a folder of 60 files alone passes it.
t40() { $T/t40 $R "$@"; }
U=$R/u-boss; mkdir -p "$U/AAA Project" "$U/.cache" "$U/Downloads" "$U/Games" "$U/Desktop"
for i in $(seq 1 60); do : > "$U/AAA Project/f$i"; done; for i in 1 2 3 4 5; do : > "$U/.cache/c$i"; done
printf 'pic' > "$U/Downloads/AURORA.JPG"; printf 'deb' > "$U/Downloads/FREEBUFF.DEB"; printf 'g' > "$U/Games/game.bin"; printf 'l' > "$U/Desktop/note.txt"
o=$(t40 "GET home/tree?acct=u-boss&nodot=1")
ok "30. a folder larger than the limit: the desktop's own folders are listed all the same (Downloads, Games, Desktop: walked first)" "$([ "$(has "$o" '"Downloads/AURORA.JPG"')" = 1 ] && [ "$(has "$o" '"Downloads/FREEBUFF.DEB"')" = 1 ] && [ "$(has "$o" '"Games/game.bin"')" = 1 ] && [ "$(has "$o" '"Desktop/note.txt"')" = 1 ] && echo 1)" "$(echo "$o" | head -c 900)"
ok "31. ...and the listing says it was cut short (more: true)" "$(has "$o" '"more":true')" "$(echo "$o" | tail -c 200)"
ok "32. nodot=1: nothing whose name starts with a dot (.cache, .Trash, .rudolf)" "$([ "$(has "$o" '".cache')" = 0 ] && [ "$(has "$o" '".Trash')" = 0 ] && [ "$(has "$o" '"p":".rudolf')" = 0 ] && echo 1)" "$(echo "$o" | head -c 600)"
# (the functions check of 2026-12-24: File Explorer shows a part of such a folder and must say of how many)
o=$(t40 "GET home/list?acct=u-boss&path=AAA%20Project&nodot=1")
ok "32b. home/list of one folder past the limit: 40 of them, more: true, and total: all 60" "$([ "$(echo "$o" | grep -o '"p":' | wc -l)" = 40 ] && [ "$(has "$o" '"more":true,"total":60}')" = 1 ] && echo 1)" "$(echo "$o" | tail -c 200)"
: > "$U/AAA Project/.dot"; ln -sf f1 "$U/AAA Project/alink"
o=$(t40 "GET home/list?acct=u-boss&path=AAA%20Project&nodot=1" "GET home/list?acct=u-boss&path=AAA%20Project" "GET home/tree?acct=u-boss&path=AAA%20Project&nodot=1" "GET home/list?acct=u-boss&path=Games&nodot=1"); rm -f "$U/AAA Project/.dot" "$U/AAA Project/alink"
ok "32c. ...what the listing leaves out is not counted (a hidden name with nodot, a link); a whole tree and a folder under the limit give no total" "$([ "$(has "$o" '"total":60}')" = 1 ] && [ "$(has "$o" '"total":61}')" = 1 ] && [ "$(echo "$o" | grep -o '"total"' | wc -l)" = 2 ] && echo 1)" "$(echo "$o" | grep -o '"more".*')"
o=$(t "GET home/tree?acct=u-boss")
ok "33. without nodot (other callers): hidden names listed as before, nothing cut short under the usual limit" "$([ "$(has "$o" '".cache/c1"')" = 1 ] && [ "$(has "$o" '"more":false')" = 1 ] && [ "$(has "$o" '"Downloads/AURORA.JPG"')" = 1 ] && echo 1)" "$(echo "$o" | head -c 600)"
o=$(t "GET home/tree?acct=u-boss&path=AAA%20Project&nodot=1"); ok "34. a sub-folder asked for: its own files, none of the desktop's folders mixed in" "$([ "$(has "$o" '"AAA Project/f60"')" = 1 ] && [ "$(has "$o" '"Downloads/')" = 0 ] && echo 1)" "$(echo "$o" | head -c 400)"
# 1.6.4 (the owner's Vivobook, 2026-12-20: each File Explorer window took 6 s on the native desktop, reading a folder of 238,334 files
# first): part=first (the desktop's own folders and the files at the top) and part=rest (every other folder), the rest kept 30 s
printf 'top' > "$U/top.txt"; mkdir -p "$U/Zed"; printf 'z' > "$U/Zed/z1"; mkdir -p "$U/Drive C"; printf 'c' > "$U/Drive C/WELCOME.HTM"; mkdir -p "$U/Programs"; printf 'p' > "$U/Programs/P.LUA"   # (C:\, the account's own since Part 20: one of the desktop's folders)
PL() { echo "$1" | tail -1 | sed 's/^[^|]*|//' | python3 -c 'import json,sys;print("\n".join(sorted(i["p"] for i in json.load(sys.stdin)["items"])))' 2>/dev/null; }
JQ() { echo "$1" | tail -1 | sed 's/^[^|]*|//' | python3 -c "import json,sys; j=json.load(sys.stdin); P=set(i['p'] for i in j['items']); print(1 if ($2) else 0)" 2>/dev/null; }
of=$(t "GET home/tree?acct=u-boss&nodot=1&part=first"); orr=$(t "GET home/tree?acct=u-boss&nodot=1&part=rest"); oa=$(t "GET home/tree?acct=u-boss&nodot=1")
ok "35. part=first: the desktop's own folders whole and the files at the top; no other folder" "$(JQ "$of" "'Downloads/FREEBUFF.DEB' in P and 'Desktop/note.txt' in P and 'top.txt' in P and 'Drive C/WELCOME.HTM' in P and 'Programs/P.LUA' in P and 'Zed' not in P and 'AAA Project' not in P and not any(p.startswith('AAA Project/') for p in P)")" "$(echo "$of" | head -c 500)"
ok "36. part=rest: every other folder whole; none of the first's" "$(JQ "$orr" "'Zed/z1' in P and 'AAA Project/f60' in P and 'Zed' in P and 'top.txt' not in P and not any(p.split('/')[0] in ('Desktop','Documents','Downloads','Music','Pictures','Videos','Games','Drive C','Programs') for p in P)")" "$(echo "$orr" | head -c 500)"
a=$(PL "$of"); b=$(PL "$orr"); c=$(PL "$oa")
ok "37. the two together are the whole tree, nothing twice" "$([ -n "$c" ] && [ "$(printf '%s\n%s\n' "$a" "$b" | sort)" = "$(printf '%s\n' "$c" | sort)" ] && [ -z "$(printf '%s\n%s\n' "$a" "$b" | sort | uniq -d)" ] && echo 1)" "first $(echo "$a" | wc -l), rest $(echo "$b" | wc -l), all $(echo "$c" | wc -l)"
: > "$U/Zed/z2"; o=$(t "GET home/tree?acct=u-boss&nodot=1&part=rest")
ok "38. the rest is kept (root's alone, in RUN); a file another program made since is not seen within its 30 s" "$([ -f /run/rudolf/home-tree/u-boss.rest ] && [ "$(stat -c %a /run/rudolf/home-tree/u-boss.rest)" = 600 ] && [ "$(JQ "$o" "'Zed/z2' not in P and 'Zed/z1' in P")" = 1 ] && echo 1)" "$(ls -la /run/rudolf/home-tree 2>&1)"
o=$(t "POST home/mkdir?acct=u-boss&path=Zed/sub" "GET home/tree?acct=u-boss&nodot=1&part=rest")
ok "39. a change through rudolfd (a folder made) throws it away: the next rest is read afresh (z2 and sub seen)" "$(JQ "$o" "'Zed/z2' in P and 'Zed/sub' in P")" "$(echo "$o" | head -c 400)"
: > "$U/Zed/z3"; $T/t2 $R "GET home/tree?acct=u-boss&nodot=1&part=rest" >/dev/null; : > "$U/Zed/z4"; timeout 3 tail -f /dev/null; o=$($T/t2 $R "GET home/tree?acct=u-boss&nodot=1&part=rest")
ok "40. ...and it lasts its time only (built with 2 s: read afresh after)" "$(JQ "$o" "'Zed/z4' in P")" "$(echo "$o" | head -c 300)"
o=$(t "GET home/tree?acct=u-boss&part=bogus" "GET home/tree?acct=u-boss&nodot=1&part=rest&path=Zed" "GET home/list?acct=u-boss&part=first")
ok "41. part is first or rest, of the whole folder's tree only (400 otherwise)" "$([ "$(echo "$o" | grep -c ' 400 ')" = 3 ] && echo 1)" "$o"
rm -rf "$U/Zed" "$U/top.txt"
# (1.6.5, docs/plan-1.6.5.md Part 18, item 7: the steps by which File Explorer replaces a file, xsame165.js; its stand-in, fixtures/xsame_rd.py, answers alike)
mkdir -p "$U/Rep/a"; printf 'the old one' > "$U/Rep/A.txt"; printf 'the new one' > "$U/Rep/a/A.txt"; touch -d '2025-01-02 03:04:05.123456789' "$U/Rep/a/A.txt"
o=$(t "POST home/rename?acct=u-boss&from=Rep/a/A.txt&to=Rep/A.txt" "POST home/copy?acct=u-boss&from=Rep/a/A.txt&to=Rep/A.txt")
ok "43. a rename or a copy onto a file that is there is refused (409), the file as it was" "$([ "$(echo "$o" | grep -c ' 409 ')" = 2 ] && [ "$(cat "$U/Rep/A.txt")" = "the old one" ] && [ "$(cat "$U/Rep/a/A.txt")" = "the new one" ] && echo 1)" "$o"
o=$(t "POST home/copy?acct=u-boss&from=Rep/a/A.txt&to=.Trash/new-x/1" "GET home/hash?acct=u-boss&path=Rep/a/A.txt" "GET home/hash?acct=u-boss&path=.Trash/new-x/1" "GET home/stat?acct=u-boss&path=Rep/A.txt" "GET home/stat?acct=u-boss&path=Rep/none" "POST home/rename?acct=u-boss&from=Rep/A.txt&to=.Trash/st1/A.txt" "POST home/rename?acct=u-boss&from=.Trash/new-x/1&to=Rep/A.txt" "POST home/delete?acct=u-boss&path=.Trash/new-x")
ok "44. a file replaced step by step: copied beside, the same SHA-256, the old one into the Trash, the new one to its name with its own date to the nanosecond; nothing left half-way" "$([ "$(echo "$o" | grep -c ' 200 ')" = 7 ] && [ "$(echo "$o" | grep -c ' 404 ')" = 1 ] && [ "$(echo "$o" | grep -o '"sha256":"[0-9a-f]*"' | sort -u | wc -l)" = 1 ] && [ "$(cat "$U/Rep/A.txt")" = "the new one" ] && [ "$(cat "$U/.Trash/st1/A.txt")" = "the old one" ] && [ "$(stat -c %y "$U/Rep/A.txt")" = "$(stat -c %y "$U/Rep/a/A.txt")" ] && [ ! -e "$U/.Trash/new-x" ] && echo 1)" "$o"
o=$(t "POST home/rename?acct=u-boss&from=.Trash/st1/A.txt&to=Rep/A.txt" "POST home/rename?acct=u-boss&from=Rep/A.txt&to=.Trash/st2/A.txt" "POST home/rename?acct=u-boss&from=.Trash/st1/A.txt&to=Rep/A.txt")
ok "45. ...and Undo: refused while the new one has the name, the old one back once it is away" "$([ "$(echo "$o" | sed -n 1p | grep -c ' 409 ')" = 1 ] && [ "$(cat "$U/Rep/A.txt")" = "the old one" ] && [ "$(cat "$U/.Trash/st2/A.txt")" = "the new one" ] && echo 1)" "$o"
rm -rf "$U/Rep" "$U/.Trash/st1" "$U/.Trash/st2"
rm -rf "$U/AAA Project" "$U/.cache" "$U/Downloads/AURORA.JPG" "$U/Downloads/FREEBUFF.DEB" "$U/Games/game.bin" "$U/Desktop/note.txt"
o=$(BIND=1 t "POST home/lock?acct=u-boss")
ok "42. the folder's lock throws the kept rest away (no file names left in RUN)" "$([ ! -e /run/rudolf/home-tree/u-boss.rest ] && echo 1)" "$(ls -la /run/rudolf/home-tree 2>&1)"
if [ "$HAT_VIA" = helper ]; then
	# (1.6.1: the checks above went through the helper: with a drives helper that only fails, the unlock fails)
	mv $T/root/drives $T/root/drives.real; printf '#!/bin/sh\necho "the stand-in helper"\nexit 200\n' > $T/root/drives; chmod 700 $T/root/drives
	o=$(t "POST home/unlock?acct=u-boss <$T/k1"); mv $T/root/drives.real $T/root/drives
	ok "28. (through the helper) a failing drives helper fails the unlock: its answer is the one given" "$(echo "$o" | grep -q ' 500 .*the stand-in helper' && echo 1)" "$o"
	o=$(t "POST home/unlock?acct=guest <$T/k1"); ok "29. (through the helper) the guest: 400 bad account, as before, not said as an attack" "$(echo "$o" | grep -q ' 400 .*bad account' && ! grep -qs refused $T/rrhealth && echo 1)" "$o $(cat $T/rrhealth 2>&1)"
fi
umount /run/rudolf/dl 2>/dev/null; umount -R /home; umount $T/m; rm -rf $T
echo "$((N-F))/$N passed"; [ $F = 0 ]
