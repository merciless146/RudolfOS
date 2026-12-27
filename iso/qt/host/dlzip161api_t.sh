#!/bin/sh
# 1.6.1: rudolfd's dl/zip (what is inside a ZIP kept on the disk), dl/unzip (Extract here, a job; Cancel), dl/unzipped (the
# whole result) and dl/home's "unzip" while one runs, compiled from rudolfd.c (fixtures/dlzipapi.c) with dlzip.sh; refused: other
# places, names with "/", "..", control characters, a link, an account's folder that is a link, a folder, not a ZIP, GET for
# unzip. Made-up ZIPs. Needs root (a private /run/rudolf, the desktop user, uid 1000, to unpack as).   sh dlzip161api_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DLZ_INNER" ] && exec env DLZ_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/dlzip161api.XXXXXX); trap 'rm -rf $T' EXIT; chmod 755 $T
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf
U1000=$(getent passwd 1000 | cut -d: -f1)
if [ -z "$U1000" ]; then [ -n "$CI" ] && useradd -u 1000 -M -s /usr/sbin/nologin rudolfzip && U1000=rudolfzip || { echo "SKIP: no user with uid 1000 (the desktop user's)"; exit 0; }; fi
export DLZIP_USER=$U1000 DLZIP_MARGIN_KB=0
gcc -O1 -w -o $T/t $HERE/fixtures/dlzipapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
cp $HERE/../../sys/root/usr/lib/rudolf/dlzip.sh $T/dlzip.sh
S=$T/dl; A=$S/.accounts/u-ann; mkdir -p $A $S/.accounts/u-bob /tmp/dlz-elsewhere-$$; chown -R 1000:1000 $S; chmod 700 $S/.accounts $A
python3 -I - $A <<'EOF'
import sys, zipfile, os
d = sys.argv[1]
with zipfile.ZipFile(d + '/game.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('Made Up Game/', ''); z.writestr('Made Up Game/readme.txt', 'Read me\n'); z.writestr('Made Up Game/data/level.dat', os.urandom(4000))
    z.writestr('Made Up Game/"quoted" name.txt', 'q\n')
with zipfile.ZipFile(d + '/many.zip', 'w') as z:
    for k in range(20003): z.writestr('f/%05d.txt' % k, 'x')
open(d + '/notzip.zip', 'w').write('not a zip\n')
# 1.6.5 (track A2 item 10): a ZIP protected by a password (the flag of its entries set; only the flag is read)
with zipfile.ZipFile(d + '/locked.zip', 'w') as z:
    z.writestr('a.txt', 'a'); z.writestr('b.txt', 'b')
b = bytearray(open(d + '/locked.zip', 'rb').read()); i = b.find(b'PK\x01\x02')
while i >= 0: b[i+8] |= 1; i = b.find(b'PK\x01\x02', i + 4)
open(d + '/locked.zip', 'wb').write(bytes(b))
EOF
cp $A/game.zip /tmp/dlz-elsewhere-$$/game.zip; ln -s /tmp/dlz-elsewhere-$$/game.zip $A/link.zip; mkdir $A/folder.zip; ln -s /tmp/dlz-elsewhere-$$ $S/.accounts/u-evil
chown -R 1000:1000 $A; trap 'rm -rf $T /tmp/dlz-elsewhere-$$' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
t() { $T/t $S $T/dlzip.sh "$@"; }
o=$(t 'GET zip?name=game.zip&acct=u-ann')
ok "1. dl/zip: what is inside (names, sizes, folders, nested), the totals" "$(echo "$o" | grep -q '^HTTP/1.1 200 OK|{"ok":true,"items":\[{"name":"Made Up Game/","size":0,"dir":true},' && echo "$o" | grep -q '{"name":"Made Up Game/data/level.dat","size":4000,"dir":false}' && echo "$o" | grep -q '"name":"Made Up Game/\\"quoted\\" name.txt"' && echo "$o" | grep -q '"more":false,"total":4,"bytes":4010}' && echo 1)" "$o"
o=$(DLZIPAPI_RAW=$T/raw t 'GET zip?name=many.zip&acct=u-ann'); c=$(grep -o '"name":' $T/raw | wc -l)
ok "2. ...at most 20,000 entries, then more" "$([ "$c" = 20000 ] && grep -q '"more":true,"total":20003,"bytes":20003}$' $T/raw && echo 1)" "$c $(tail -c 100 $T/raw)"
o=$(t 'GET zip?name=../game.zip&acct=u-ann' 'GET zip?name=.hidden&acct=u-ann' 'GET zip?name=game.zip&acct=U-Ann' 'GET zip?name=game.zip&acct=' 'GET zip?name=a%0Ab.zip&acct=u-ann' 'GET zip?name=game.zip&acct=../u-ann')
ok "3. names with / or .., hidden ones, control characters, a bad account or none: refused" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 6 ] && echo 1)" "$o"
o=$(t 'GET zip?name=link.zip&acct=u-ann' 'GET zip?name=game.zip&acct=u-evil')
ok "4. a link to a ZIP elsewhere, an account's folder that is a link: refused" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 403')" = 2 ] && echo 1)" "$o"
o=$(t 'GET zip?name=folder.zip&acct=u-ann' 'GET zip?name=gone.zip&acct=u-ann' 'GET zip?name=notzip.zip&acct=u-ann')
ok "5. a folder, a file not there: not found; not a ZIP: said so" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 404' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 404' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 422 .*not a ZIP archive' && echo 1)" "$o"
o=$(t 'GET zip?name=locked.zip&acct=u-ann')
ok "5b. a ZIP protected by a password: said so in dlzip.sh's words, passed on whole (1.6.5, track A2 item 10)" "$(echo "$o" | grep -q '^HTTP/1.1 422 .*This archive is protected by a password\. Rudolf OS cannot open password-protected ZIP files yet\.' && echo 1)" "$o"
o=$(t 'GET unzip?name=game.zip&acct=u-ann' 'POST unzip?name=link.zip&acct=u-ann' 'POST unzip?stop=1')
ok "6. dl/unzip: GET refused, a link refused, Cancel with nothing running refused" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 409' && echo 1)" "$o"
o=$(t 'POST unzip?name=game.zip&acct=u-ann' 'GET home?acct=u-ann' 'GET home?acct=u-bob' wait 'GET unzipped' 'GET home?acct=u-ann')
ok "7. Extract here: a job started; dl/home says unzip for that account only" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q '"unzip":true}$' && ! echo "$o" | sed -n 3p | grep -q unzip && echo 1)" "$o"
ok "8. dl/unzipped: the folders and every file (its path inside, its name on the disk, its size), how it ended" "$(echo "$o" | sed -n 5p | grep -q '"dirs":\["Made Up Game","Made Up Game/data"\]' && echo "$o" | sed -n 5p | grep -q '{"path":"Made Up Game/data/level.dat","disk":"level.dat","size":4000}' && echo "$o" | sed -n 5p | grep -q '"end":"done 3 4010"}' && echo 1)" "$(echo "$o" | sed -n 5p)"
ok "9. ...the files flat in the account's folder, the desktop user's, the hidden folder gone" "$([ -f $A/level.dat ] && [ -f $A/readme.txt ] && [ "$(stat -c %u $A/level.dat)" = 1000 ] && [ -z "$(ls -A $A | grep '^\.')" ] && echo 1)" "$(ls -lA $A)"
ok "10. ...until the page has taken the result, dl/home still says unzip" "$(echo "$o" | sed -n 6p | grep -q '"unzip":true}$' && echo 1)" "$(echo "$o" | sed -n 6p)"
o=$(t 'POST unzipped' 'GET home?acct=u-ann' 'GET unzipped')
ok "11. taken: forgotten (dl/home lists them as before)" "$(echo "$o" | sed -n 2p | grep -q '"name":"level.dat"' && ! echo "$o" | sed -n 2p | grep -q unzip && echo "$o" | sed -n 3p | grep -q '"files":\[\],"end":""}' && echo 1)" "$o"
o=$(t 'POST unzip?name=many.zip&acct=u-ann' 'POST unzip?name=game.zip&acct=u-ann' 'POST unzip?stop=1' wait 'GET unzipped')
ok "12. a second one while one runs: busy; Cancel stops it" "$(echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 409' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 5p | grep -q '"end":"stopped ' && [ -z "$(ls -A $A | grep '^\.')" ] && echo 1)" "$o"
ok "13. the request file is root's and gone; the ZIP is never changed" "$([ ! -e /run/rudolf/dlzip.list ] && cmp -s $A/game.zip /tmp/dlz-elsewhere-$$/game.zip && echo 1)"
ok "14. an account folder that is a link: its target not given to the desktop user (lchown)" "$([ "$(stat -c %u /tmp/dlz-elsewhere-$$)" = 0 ] && echo 1)"
ok "15. no command line made from a name (rudolfd-dlzip.inc: exec arguments, a fixed command for the job)" "$(! grep -n 'run(\|system(\|popen(' $HERE/../../sys/rudolfd-dlzip.inc >/dev/null && echo 1)" "$(grep -n 'run(\|system(\|popen(' $HERE/../../sys/rudolfd-dlzip.inc)"
# (1.6.3 Part 10, item 1: a ZIP at a path the account may read, not only the account's Downloads folder)
t 'POST unzipped' >/dev/null
O=$T/beside; rm -rf $O; mkdir -p $O; cp $A/game.zip $O/game.zip; chown -R 1000:1000 $O; ln -s /etc/hostname $O/etc.zip
o=$(t "GET zip?path=$O/game.zip")
ok "16. dl/zip: a ZIP at a path outside Downloads is listed as the same answer" "$(echo "$o" | grep -q '^HTTP/1.1 200 OK|{"ok":true,"items":\[{"name":"Made Up Game/","size":0,"dir":true},' && echo "$o" | grep -q '"more":false,"total":4,"bytes":4010}$' && echo 1)" "$o"
o=$(t 'GET zip?path=game.zip' "GET zip?path=$T/gone-$$.zip" "GET zip?path=$O" 'GET zip?path=/etc/hostname' "GET zip?path=$O/etc.zip")
ok "17. ...a path that is not absolute, one not there, a folder, one outside the account's places, a link to one: refused" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 404' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 404' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 5p | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
o=$(t "POST unzip?path=$O/game.zip" wait 'GET unzipped' 'GET home?acct=u-ann')
ok "18. dl/unzip: a ZIP at a path unpacks into a new folder beside it, named after it, as the desktop user" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 3p | grep -q "\"dest\":\"$O/game\"" && echo "$o" | sed -n 3p | grep -q '"end":"done 3 4010"}' && [ -f "$O/game/Made Up Game/data/level.dat" ] && [ -d "$O/game/Made Up Game/data" ] && [ -f "$O/game.zip" ] && [ "$(stat -c %u "$O/game/Made Up Game/data/level.dat")" = 1000 ] && echo 1)" "$o $(ls -ln $O)"
ok "19. ...each folder and file with its path in that folder" "$(echo "$o" | sed -n 3p | grep -q '"dirs":\["Made Up Game","Made Up Game/data"\]' && echo "$o" | sed -n 3p | grep -q '{"path":"Made Up Game/data/level.dat","disk":"Made Up Game/data/level.dat","size":4000}' && echo 1)" "$(echo "$o" | sed -n 3p)"
ok "20. ...no account is marked as unzipping, and the Downloads folder is not touched" "$(! echo "$o" | sed -n 4p | grep -q unzip && [ ! -e "$A/game" ] && echo 1)" "$(echo "$o" | sed -n 4p)"
o=$(t "POST unzip?path=$O/game.zip" wait 'GET unzipped')
ok "21. ...a second time: the next free folder beside it (game (2))" "$([ -d "$O/game (2)" ] && echo "$o" | sed -n 3p | grep -q "\"dest\":\"$O/game (2)\"" && [ -f "$O/game (2)/Made Up Game/readme.txt" ] && echo 1)" "$o $(ls $O)"
o=$(t "GET unzip?path=$O/game.zip" 'POST unzip?path=relative.zip' 'POST unzip?path=/')
ok "22. dl/unzip: GET refused; a relative path and the root refused" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
# (1.6.3 Part 10, item 1, security: an account's Downloads is the signed-in account's own -- never only a name of the right
# shape, which any window could say -- and a path never leads into one of the hidden folders the accounts' files live in)
cp $A/game.zip $S/.accounts/u-bob/game.zip; chown 1000:1000 $S/.accounts/u-bob/game.zip
echo u-ann > /run/rudolf/home-session
o=$(t 'GET home?acct=u-bob' 'GET home?acct=u-ann' 'GET zip?name=game.zip&acct=u-bob' 'GET read?name=game.zip&acct=u-bob&from=home')
ok "23. signed in as u-ann: another account's Downloads (its list, its ZIP, its bytes) refused; u-ann's own listed" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q 'game.zip' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
o=$(t "GET zip?path=$S/.accounts/u-bob/game.zip")
ok "24. ...and never by path: the hidden store is not a place a path may name" "$(echo "$o" | grep -q '^HTTP/1.1 403' && [ -f "$S/.accounts/u-bob/game.zip" ] && echo 1)" "$o"
o=$(t 'GET home?acct=guest' 'GET home?acct=shared')
ok "25. ...while the guest's store and the shared one stay reachable: they are nobody's own" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && echo 1)" "$o"
rm -f /run/rudolf/home-session
o=$(t 'GET home?acct=u-bob')
ok "26. nobody signed in (the sign-in screen): as before, so its housekeeping and the checks still run" "$(echo "$o" | grep -q '^HTTP/1.1 200' && echo 1)" "$o"
# (1.6.3 Part 10, item 1: by path, the antivirus and its quarantine only ever touch the folder the extraction made)
o=$(t "GET read?path=$O/game (2)/Made Up Game/readme.txt" "POST file?path=$O/game (2)/Made Up Game/readme.txt&to=quar")
ok "27. the antivirus reads a file inside the extraction's folder, and quarantines it there" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 1p | grep -q 'Read me' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q '"name":"readme.txt"' && [ ! -e "$O/game (2)/Made Up Game/readme.txt" ] && echo 1)" "$o $(ls $S)"
o=$(t "GET read?path=$A/game.zip" "POST file?path=$A/game.zip&to=del" "GET read?path=$O/game/Made Up Game/readme.txt")
ok "28. ...and nothing outside it: a file elsewhere (an older extraction's folder too) refused, and still there" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 403' && [ -f "$A/game.zip" ] && [ -f "$O/game/Made Up Game/readme.txt" ] && echo 1)" "$o"
# (the folder an extraction made is the extraction's account's: another account signing in does not inherit it)
echo u-bob > /run/rudolf/home-session
o=$(t "GET read?path=$O/game (2)/Made Up Game/data/level.dat")
ok "29. ...and another account's extraction is not this one's, though the record is fresh" "$(echo "$o" | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
rm -f /run/rudolf/home-session
o=$(t "GET read?path=$O/game (2)/Made Up Game/data/level.dat")
ok "30. ...while the same session that unpacked it (here: nobody) still reads it" "$(echo "$o" | grep -q '^HTTP/1.1 200' && echo 1)" "$o"
# (1.6.3, the security review of 2026-11-29: rudolfd is root, and the folder the extraction made is the desktop user's. Between
# rudolfd's check of a path and its use, a program of the desktop user's could swap a folder on the way for a link -- and rudolfd
# would read, delete or move, and give to the desktop user, whatever the link names. Now each file is reached by descriptor and
# a link anywhere on the way is refused. DLZIPAPI_SWAP (fixtures/dlzipapi.c) makes that swap right after the check, every time.)
X=/tmp/dlz-outside-$$; mkdir -p $X; chmod 700 $X; trap 'rm -rf $T /tmp/dlz-elsewhere-$$ $X' EXIT
D="$O/game (2)/Made Up Game/data"
put() { for f in level.dat victim.dat; do echo ROOTS-OWN-SECRET > $X/$f; chown 0:0 $X/$f; echo inside > "$D/$f"; chown 1000:1000 "$D/$f"; done; }
back() { [ -L "$D" ] && rm -f "$D"; [ -d "$D.real" ] && mv "$D.real" "$D"; }
sw() { DLZIPAPI_SWAP="$D|$X" $T/t $S $T/dlzip.sh "$@"; r=$?; back; return $r; }
put; o=$(sw "GET read?path=$D/level.dat")
ok "31. a folder swapped for a link to root's files between the check and the read: refused, root's file not read" "$(! echo "$o" | grep -q ROOTS-OWN && echo "$o" | grep -q '^HTTP/1.1 404' && echo 1)" "$o"
put; o=$(sw "POST file?path=$D/victim.dat&to=quar")
ok "32. ...before it is quarantined: refused, root's file not moved nor given to the desktop user" "$(echo "$o" | grep -q '^HTTP/1.1 404' && [ -f $X/victim.dat ] && [ "$(stat -c %u $X/victim.dat)" = 0 ] && ! grep -rqs ROOTS-OWN $S/.quarantine && echo 1)" "$o $(ls -ln $X)"
put; o=$(sw "POST file?path=$D/victim.dat&to=del")
ok "33. ...before it is deleted: refused, root's file still there" "$(echo "$o" | grep -q '^HTTP/1.1 404' && [ -f $X/victim.dat ] && echo 1)" "$o $(ls -ln $X)"
put; o=$(t "GET read?path=$D/level.dat" "POST file?path=$D/victim.dat&to=quar")
q=$(echo "$o" | sed -n 2p | sed 's/.*"name":"\([^"]*\)".*/\1/')
ok "34. ...while with nothing swapped the same requests work, and the quarantined file is the desktop user's" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200.*inside' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && [ "$(stat -c %u "$S/.quarantine/$q")" = 1000 ] && [ ! -L "$S/.quarantine/$q" ] && echo 1)" "$o"
ln -s $X/level.dat "$D/lnk.dat"
o=$(t "GET read?path=$D/lnk.dat")
ok "35. a link inside the folder (to root's file) is never followed" "$(! echo "$o" | grep -q ROOTS-OWN && echo "$o" | grep -q '^HTTP/1.1 40[34]' && echo 1)" "$o"
# (1.6.3, the security review: Guest binds no folder, so it made no session, and while Guest was signed in every account's
# Downloads and desktop could be named. Its sign-in now says so: home/guest, and RUN/guest-session until an account signs in.)
rm -f /run/rudolf/home-session /run/rudolf/guest-session
o=$(t 'GET home/guest' 'POST home/guest' 'GET home?acct=u-bob' 'GET home?acct=u-ann' 'GET home?acct=guest' 'GET home?acct=shared' 'GET zip?name=game.zip&acct=u-bob')
ok "36. Guest signs in: every account's Downloads (its list, its ZIP) refused; the guest's and the shared one's still reachable" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 5p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 6p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 7p | grep -q '^HTTP/1.1 403' && [ "$(stat -c %a /run/rudolf/guest-session)" = 600 ] && echo 1)" "$o"
o=$(DLZIPAPI_INSTALLED=1 $T/t $S $T/dlzip.sh 'POST home/guest?end=1' 'GET home?acct=u-bob')
ok "37. ...installed: a request cannot take it back (any window could send one)" "$(echo "$o" | sed -n 1p | grep -q 'kept until an account signs in' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && [ -f /run/rudolf/guest-session ] && echo 1)" "$o"
echo u-ann > /run/rudolf/home-session
o=$(t 'GET home?acct=u-ann' 'GET home?acct=u-bob' 'POST home/guest')
ok "38. ...an account signed in is that account, not the guest; and Guest cannot be claimed over it" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 409' && echo 1)" "$o"
rm -f /run/rudolf/home-session
o=$(t 'POST home/guest?end=1' 'GET home?acct=u-bob')
ok "39. ...live: the guest's sign-out ends it, and the sign-in screen is as before" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200.*ended' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && [ ! -e /run/rudolf/guest-session ] && echo 1)" "$o"
ok "40. an account's sign-in removes the guest's marker (home_bind)" "$(grep -q 'home_unbind(); unlink(GUEST_SESSION);' $HERE/../../sys/rudolfd-home.inc && echo 1)"
# (1.6.3, the security review, later on 2026-11-29: Downloads' own requests by name -- keep, quarantine, release, copy,
# rename, delete, read, the lists, dl/link, clear -- built a path under Downloads and used it as root. Every folder there is
# the desktop user's, so a program of theirs could make .accounts/ACCT, .quarantine or .incoming a link to any folder (no race
# needed): root then deleted, moved, read or gave away that folder's files, and chown() gave the linked folder itself to the
# desktop user. Now each folder is reached with no link on the way and each file is never a link.)
rm -f /run/rudolf/guest-session; echo u-ann > /run/rudolf/home-session
L=$T/dl2; X2=$T/rootfiles; rm -rf $L $X2; mkdir -p $L/.accounts $L/.incoming $X2; chown -R 1000:1000 $L
for f in victim keepme copyme readme listed; do echo ROOT-$f > $X2/$f; done; chown -R 0:0 $X2; chmod 755 $X2
t2() { $T/t $L $T/dlzip.sh "$@"; }
ln -s $X2 $L/.accounts/u-ann
o=$(t2 'POST file?name=victim&acct=u-ann&from=home&to=del' 'POST file?name=keepme&acct=u-ann&from=home&to=quar' 'POST file?name=copyme&acct=u-ann&from=home&to=copy' 'POST file?name=keepme&acct=u-ann&from=home&to=rename&as=x' 'GET read?name=readme&acct=u-ann&from=home' 'GET home?acct=u-ann' "GET link?path=$L/.accounts/u-ann/readme")
ok "41. an account's folder made a link to root's: delete, quarantine, copy, rename, read, its list and a link to a file all refused" "$([ -z "$(echo "$o" | grep '^HTTP/1.1 200' | grep -v '"items":\[\]')" ] && ! echo "$o" | grep -q 'ROOT-\|"listed"' && [ "$(ls $X2 | wc -l)" = 5 ] && [ -z "$(find $X2 ! -user 0)" ] && echo 1)" "$o $(ls -ln $X2)"
o=$(t2 'POST clear?acct=u-ann')
ok "42. ...and clearing that account's folder removes the link, never root's files behind it" "$([ "$(ls $X2 | wc -l)" = 5 ] && [ ! -e $L/.accounts/u-ann ] && echo 1)" "$o $(ls -ln $X2 $L/.accounts)"
mkdir $L/.accounts/u-ann; echo mine > $L/.accounts/u-ann/mine.txt; chown -R 1000:1000 $L/.accounts/u-ann
ln -s $X2 $L/.quarantine
o=$(t2 'POST file?name=mine.txt&acct=u-ann&from=home&to=quar' 'GET quarantine' 'POST file?name=listed&acct=u-ann&from=quarantine&to=del' 'POST file?name=listed&to=release&acct=u-ann')
ok "43. the quarantine made a link to root's folder: that folder is never given to the desktop user, nothing moved in or out of it" "$([ "$(stat -c %u $X2)" = 0 ] && [ "$(ls $X2 | wc -l)" = 5 ] && [ -f $L/.accounts/u-ann/mine.txt ] && ! echo "$o" | grep -q '"listed"' && [ -z "$(echo "$o" | grep '^HTTP/1.1 200' | grep -v '"items":\[\]')" ] && echo 1)" "$o $(ls -lnd $X2)"
rm $L/.quarantine; rm -rf $L/.incoming; ln -s $X2 $L/.incoming
o=$(t2 'GET incoming' 'POST file?name=keepme&to=keep&acct=u-ann' 'GET read?name=readme&acct=u-ann')
ok "44. ...the incoming folder made a link: not listed, kept from, nor read" "$(! echo "$o" | grep -q 'ROOT-\|"keepme"' && [ -f $X2/keepme ] && [ ! -e $L/.accounts/u-ann/keepme ] && echo 1)" "$o"
rm $L/.incoming; mkdir $L/.incoming; ln -s $X2/readme $L/.accounts/u-ann/evil.txt; chown -h 1000:1000 $L/.accounts/u-ann/evil.txt
o=$(t2 "GET link?path=$L/.accounts/u-ann/evil.txt" 'GET read?name=evil.txt&acct=u-ann&from=home' 'POST file?name=evil.txt&acct=u-ann&from=home&to=copy')
ok "45. a file that is a link to root's file: no link to it, not read, not copied" "$(! echo "$o" | grep -q 'ROOT-' && [ -z "$(echo "$o" | grep '^HTTP/1.1 200')" ] && echo 1)" "$o"
rm $L/.accounts/u-ann/evil.txt; echo dl > $L/.incoming/new.bin; chown 1000:1000 $L/.incoming/new.bin
o=$(t2 'POST file?name=new.bin&to=keep&acct=u-ann' 'POST file?name=new.bin&acct=u-ann&from=home&to=copy' 'POST file?name=new.bin&acct=u-ann&from=home&to=rename&as=named.bin' 'POST file?name=named.bin&acct=u-ann&from=home&to=rename&as=new (2).bin' 'POST file?name=mine.txt&acct=u-ann&from=home&to=quar' 'POST file?name=mine.txt&to=release&acct=u-ann' "GET link?path=$L/.accounts/u-ann/named.bin" 'GET home?acct=u-ann' 'GET read?name=named.bin&acct=u-ann&from=home' 'POST file?name=named.bin&acct=u-ann&from=home&to=del')
ok "46. ...while every request works as before on the folders as they should be (keep, copy, rename, a name taken, quarantine, release, a link, the list, read, delete)" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 2p | grep -q '"name":"new (2).bin"' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 409' && echo "$o" | sed -n 5p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 6p | grep -q '"name":"mine.txt"' && echo "$o" | sed -n 7p | grep -q '"url":"/dlf/' && echo "$o" | sed -n 8p | grep -q '"named.bin"' && echo "$o" | sed -n 9p | grep -q '^HTTP/1.1 200.*dl' && echo "$o" | sed -n 10p | grep -q 'deleted' && [ "$(stat -c %u "$L/.accounts/u-ann/new (2).bin")" = 1000 ] && [ "$(stat -c %u $L/.quarantine)" = 1000 ] && [ ! -e $L/.accounts/u-ann/named.bin ] && echo 1)" "$o"
o=$(t2 "GET link?path=$L/.accounts/u-bob/x")
ok "47. dl/link to another account's file: refused (the account check this request had missed)" "$(echo "$o" | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
rm -f /run/rudolf/home-session
# (1.6.3 Part 10, item 1's last step: a ZIP in the account's own files -- in the page, never on the disk -- written into that
# account's Downloads folder by dl/put, so it is listed and extracted on the disk like any other)
echo u-ann > /run/rudolf/home-session; L3=$T/dl3; rm -rf $L3; mkdir -p $L3/.accounts; chown -R 1000:1000 $L3
cp $A/game.zip $T/body.zip; printf 'not a zip at all, but long enough' > $T/notzip.bin
p3() { DLZIPAPI_BODY=$1 $T/t $L3 $T/dlzip.sh "$2"; }
o=$(p3 $T/body.zip 'POST put?acct=u-ann&name=game.zip'); o2=$(p3 $T/body.zip 'POST put?acct=u-ann&name=game.zip')
ok "48. dl/put: the ZIP's bytes become a new file in the account's own Downloads, the desktop user's; a second time, the next free name" "$(echo "$o" | grep -q '^HTTP/1.1 200.*"name":"game.zip"' && echo "$o2" | grep -q '"name":"game (2).zip"' && cmp -s $T/body.zip $L3/.accounts/u-ann/game.zip && [ "$(stat -c %u $L3/.accounts/u-ann/game.zip)" = 1000 ] && echo 1)" "$o $o2"
o=$(DLZIPAPI_BODY=$T/body.zip $T/t $L3 $T/dlzip.sh 'GET zip?name=game.zip&acct=u-ann' 'POST unzip?name=game.zip&acct=u-ann' wait 'GET unzipped')
ok "49. ...and it is then listed and extracted on the disk like any download" "$(echo "$o" | sed -n 1p | grep -q '"total":4' && echo "$o" | sed -n 4p | grep -q '"end":"done 3 4010"' && echo 1)" "$o"
$T/t $L3 $T/dlzip.sh 'POST unzipped' >/dev/null
o=$(p3 $T/body.zip 'GET put?acct=u-ann&name=x.zip'; p3 $T/body.zip 'POST put?acct=u-bob&name=x.zip'; p3 $T/body.zip 'POST put?acct=shared&name=x.zip'; p3 $T/body.zip 'POST put?acct=u-ann&name=x.exe'; p3 $T/body.zip 'POST put?acct=u-ann&name=../x.zip'; p3 $T/notzip.bin 'POST put?acct=u-ann&name=x.zip')
ok "50. refused: GET, another account, the shared folder, a name not .zip or with a slash, bytes that are not a ZIP's" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 5p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 6p | grep -q '^HTTP/1.1 422' && [ ! -e $L3/.accounts/u-ann/x.zip ] && [ ! -e $L3/.accounts/u-bob ] && echo 1)" "$o"
# (1.6.4 Part 29) a RAR or a 7-Zip the same way, by its name and its first bytes together
printf 'Rar!\032\007\001\000made-up-rar-bytes-----' > $T/body.rar; printf '7z\274\257\047\034made-up-7z-bytes-----------------' > $T/body.7z
o=$(p3 $T/body.rar 'POST put?acct=u-ann&name=small.rar'; p3 $T/body.7z 'POST put?acct=u-ann&name=small.7z'; p3 $T/body.zip 'POST put?acct=u-ann&name=liar.rar'; p3 $T/body.rar 'POST put?acct=u-ann&name=liar.7z'; p3 $T/body.rar 'POST put?acct=u-ann&name=liar.zip')
ok "50b. dl/put: a RAR's and a 7-Zip's bytes under their own names; another kind's bytes under that name refused" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200.*"name":"small.rar"' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200.*"name":"small.7z"' && [ "$(echo "$o" | sed -n 3,5p | grep -c '^HTTP/1.1 422')" = 3 ] && cmp -s $T/body.rar $L3/.accounts/u-ann/small.rar && [ ! -e $L3/.accounts/u-ann/liar.rar ] && echo 1)" "$o"
X3=$T/root3; mkdir -p $X3; echo ROOT > $X3/keep.txt; chown -R 0:0 $X3; mv $L3/.accounts/u-ann $L3/.accounts/u-ann.real; ln -s $X3 $L3/.accounts/u-ann
o=$(p3 $T/body.zip 'POST put?acct=u-ann&name=evil.zip')
ok "51. ...and never through a link: the account's folder made a link to root's, nothing written there" "$(echo "$o" | grep -q '^HTTP/1.1 500' && [ ! -e $X3/evil.zip ] && [ "$(ls $X3)" = keep.txt ] && echo 1)" "$o $(ls -ln $X3)"
rm $L3/.accounts/u-ann; mv $L3/.accounts/u-ann.real $L3/.accounts/u-ann; ln -s $X3/keep.txt $L3/.accounts/u-ann/link.zip
o=$(p3 $T/body.zip 'POST put?acct=u-ann&name=link.zip')
ok "52. ...nor over a link there: a link where the name would be gets a new name beside it, its target untouched" "$(echo "$o" | grep -q '"name":"link (2).zip"' && [ "$(cat $X3/keep.txt)" = ROOT ] && echo 1)" "$o"
rm -f /run/rudolf/home-session
# (the owner's laptop, 2026-11-29: Downloads belongs to the signed-in account's own Linux user, acct1001, not to 1000 -- every
# request by name was refused there, since #788 asked for 1000 only)
echo u-ann > /run/rudolf/home-session; L4=$T/dl4; rm -rf $L4; mkdir -p $L4/.incoming; echo dl > $L4/.incoming/n.bin; chown -R 1001:1001 $L4
o=$($T/t $L4 $T/dlzip.sh 'GET incoming' 'POST file?name=n.bin&to=keep&acct=u-ann')
ok "53. a Downloads that is a per-account Linux user's (1001): listed and kept from, as the desktop user's is" "$(echo "$o" | sed -n 1p | grep -q '"name":"n.bin"' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 200' && echo 1)" "$o"
chown 0:0 $L4; ln -s /etc $T/etclink; o=$(DLZIPAPI_X=1 $T/t $T/etclink $T/dlzip.sh 'GET incoming')
ok "54. ...while a system folder reached through a link is still refused" "$(! echo "$o" | grep -q '"name":' && echo 1)" "$o"
rm -f /run/rudolf/home-session
# 1.6.3 Part 26, item 2: what an extraction left out, for the window's summary -- a link -- and a long
# name kept whole on the disk (it was "file.ext" past 200 letters)
t 'POST unzipped' >/dev/null
LONG=$(python3 -c "print('a very long name ' * 13 + 'end')")
python3 -I - $A "$LONG" <<'EOF2'
import sys, zipfile
d, long = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(d + '/said.zip', 'w') as z:
    z.writestr('ok.txt', 'fine'); z.writestr(long + '.txt', 'long')
    i = zipfile.ZipInfo('a link'); i.create_system = 3; i.external_attr = (0o120777 << 16); z.writestr(i, '/etc/passwd')
EOF2
chown 1000:1000 $A/said.zip
o=$(t 'POST unzip?name=said.zip&acct=u-ann' wait 'GET unzipped')
ok "55. dl/unzipped says what was left out: one link (and none skipped: the names left out are dlzip161_t.sh's, BusyBox's)" "$(echo "$o" | tail -1 | grep -q '"skipped":0,"links":1,' && echo 1)" "$(echo "$o" | tail -1 | head -c 300) $(grep -v "^file" /run/rudolf/dlzip.files 2>/dev/null)"
ok "56. ...and a name of $(printf %s "$LONG.txt" | wc -c) letters is kept whole on the disk" "$([ -f "$A/$LONG.txt" ] && echo "$o" | tail -1 | grep -q "\"disk\":\"$LONG.txt\"" && echo 1)" "$(ls $A | head -20)"
# 1.6.3 Part 26, item 6: a damaged ZIP named as damaged in its list, and its extraction refused with nothing written
t 'POST unzipped' >/dev/null
python3 -I - $A <<'EOF2'
import sys, zipfile
d = sys.argv[1]
with zipfile.ZipFile(d + '/dmg.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('first.txt', 'hello world ' * 100); z.writestr('second.txt', 'second')
b = bytearray(open(d + '/dmg.zip', 'rb').read()); b[30 + len('first.txt') + 10] ^= 1; open(d + '/dmg.zip', 'wb').write(bytes(b))
EOF2
chown 1000:1000 $A/dmg.zip; ls $A > $T/before
o=$(t 'GET zip?name=dmg.zip&acct=u-ann' 'GET zip?name=game.zip&acct=u-ann')
ok "57. dl/zip names a damaged ZIP as damaged (how many, which); a whole one says nothing of it" "$(echo "$o" | sed -n 1p | grep -q '"damaged":1,"damagedNames":"first.txt"}$' && ! echo "$o" | sed -n 2p | grep -q damaged && echo 1)" "$o"
o=$(t 'POST unzip?name=dmg.zip&acct=u-ann' wait 'GET unzipped'); ls $A > $T/after
ok "58. ...its extraction ends in an error naming it, and nothing of it is in the folder" "$(echo "$o" | tail -1 | grep -q '"end":"error This ZIP is damaged: 1 file(s) in it fail their checksum (first.txt). Nothing was extracted."' && cmp -s $T/before $T/after && echo 1)" "$o $(diff $T/before $T/after)"
t 'POST unzipped' >/dev/null
# (1.6.4 Part 29) an archive named in the signed-in account's own folder (/persist/accounts/ID/Documents/...: where the page's
# files on the disk are) is read where Linux programs see that folder, /home/rudolf/Documents; another account's, a folder that
# is not one of those, or nobody signed in: not read. (/home is this check's own here: a tmpfs in its mount namespace.)
mount -t tmpfs none /home && mkdir -p /home/rudolf/Documents && cp $A/game.zip /home/rudolf/Documents/own.zip && chown -R 1000:1000 /home/rudolf
echo u-ann > /run/rudolf/home-session
o=$(t 'GET zip?path=/persist/accounts/u-ann/Documents/own.zip')
ok "59. an archive in the signed-in account's Documents, named by the account's folder: listed" "$(echo "$o" | grep -q '^HTTP/1.1 200 OK|{"ok":true,"items":\[{"name":"Made Up Game/"' && echo 1)" "$o"
o=$(t 'GET zip?path=/persist/accounts/u-bob/Documents/own.zip' 'GET zip?path=/persist/accounts/u-ann/.rudolf/own.zip' 'GET zip?path=/persist/accounts/u-ann/Documents/../Documents/own.zip' 'GET zip?path=/persist/accounts/u-ann/Other/own.zip')
ok "60. ...another account's folder, a hidden one, a path with .., a folder Linux programs do not see: none read" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 40[34]')" = 4 ] && echo 1)" "$o"
rm -f /run/rudolf/home-session; o=$(t 'GET zip?path=/persist/accounts/u-ann/Documents/own.zip')
ok "61. ...and with nobody signed in: not read" "$(echo "$o" | grep -q '^HTTP/1.1 40[34]' && echo 1)" "$o"
# 1.6.5 (track A2 item 11): a preview -- dl/zip's entry= gives the first len bytes of one file in it -- and Extract selected -- dl/unzip
# with the names in its body, one a line (dlzip.sh's request file, never a command line)
P2=$T/sel; rm -rf $P2; mkdir -p $P2; cp $A/game.zip $P2/game.zip; cp $A/locked.zip $P2/locked.zip; chown -R 1000:1000 $P2
o=$(t "GET zip?path=$P2/game.zip&entry=Made%20Up%20Game/readme.txt")
ok "62. dl/zip entry=: one file's own bytes, read as the desktop user" "$(echo "$o" | grep -q '^HTTP/1.1 200 OK|Read me $' && echo 1)" "$o"
o=$(DLZIPAPI_RAW=$T/raw t "GET zip?path=$P2/game.zip&entry=Made%20Up%20Game/data/level.dat&len=100"); n=$(wc -c < $T/raw)
ok "63. ...at most len bytes (100 of 4,000)" "$(echo "$o" | grep -q '^HTTP/1.1 200' && [ "$n" = 100 ] && echo 1)" "$n $o"
o=$(t "GET zip?path=$P2/game.zip&entry=Made%20Up%20Game/" "GET zip?path=$P2/game.zip&entry=a%0Ab.txt" "GET zip?path=$P2/game.zip&entry=" "GET zip?path=$P2/game.zip&entry=Made%20Up%20Game/*.txt" "GET zip?path=$P2/locked.zip&entry=a.txt")
ok "64. ...a folder, a control character, no name: refused; a pattern is no name of the ZIP; a ZIP protected by a password: said" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 3p | grep -q '^HTTP/1.1 400' && echo "$o" | sed -n 4p | grep -q '^HTTP/1.1 422 .*That file is not in the archive\.' && echo "$o" | sed -n 5p | grep -q '^HTTP/1.1 422 .*protected by a password' && echo 1)" "$o"
printf 'Made Up Game/readme.txt\n' > $T/names
o=$(DLZIPAPI_BODY=$T/names t "POST unzip?path=$P2/game.zip" wait 'GET unzipped')
ok "65. dl/unzip with names: only the file chosen, in a folder beside the ZIP" "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 3p | grep -q '"files":\[{"path":"Made Up Game/readme.txt","disk":"Made Up Game/readme.txt","size":8}\],"end":"done 1 8"' && [ "$(find "$P2/game" -type f | wc -l)" = 1 ] && [ -f "$P2/game/Made Up Game/readme.txt" ] && echo 1)" "$o $(find $P2/game)"
ok "66. ...the request file is gone, and so is the list of names it was given" "$([ ! -e /run/rudolf/dlzip.list ] && [ -z "$(ls -A /tmp | grep '^\.dlzip-names')" ] && echo 1)" "$(ls -A /tmp /run/rudolf)"
t 'POST unzipped' >/dev/null
printf 'Made Up Game/readme.txt\nMade Up Game/not-there.txt\n' > $T/names
o=$(DLZIPAPI_BODY=$T/names t "POST unzip?path=$P2/game.zip" wait 'GET unzipped')
ok "67. ...a name the ZIP does not hold: nothing extracted, said" "$(echo "$o" | sed -n 3p | grep -q '"end":"error 1 of the files chosen are not files of this ZIP: nothing was extracted."' && [ ! -e "$P2/game (2)" ] && echo 1)" "$o"
t 'POST unzipped' >/dev/null
printf 'Made Up Game/\n' > $T/n1; printf 'a\tb.txt\n' > $T/n2; printf '\n\n' > $T/n3
o=$(DLZIPAPI_BODY=$T/n1 t "POST unzip?path=$P2/game.zip"; DLZIPAPI_BODY=$T/n2 t "POST unzip?path=$P2/game.zip"; DLZIPAPI_BODY=$T/n3 t "POST unzip?path=$P2/game.zip")
ok "68. ...a folder, a control character, nothing chosen: refused before any job" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 3 ] && [ ! -e /run/rudolf/dlzip.list ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
