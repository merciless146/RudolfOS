#!/bin/sh
# 1.6.4: the path mode's roots (docs/plan-1.6.4.md, Part 5's decision of 2026-11-29) -- dl/zip?path= is read as the desktop
# user, so its roots are the desktop user's places (/home/rudolf, the drives, /tmp); a signed-in account's Linux home
# (/home/acct<uid>, its user's, 0700) is not one of them. Cases: that home refused for its own account and for a second
# one, a link under a root into it refused by its real path, the same ZIP under /home/rudolf/Documents listed,
# DLZIP_ROOTS naming a folder (a ZIP there listed, one outside it refused), and the account's home 0700 and its user's --
# with the account helper's own lines grepped, so a change there fails this too. Made-up homes and ZIPs. Needs root (a
# private /run/rudolf and a tmpfs of its own over /home/rudolf).   sh dlzip164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$DLZ_INNER" ] && exec env DLZ_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/dlzip164.XXXXXX); ROOT=/opt/dlz164-root-$$; OUT=/opt/dlz164-out-$$
MADE_RUDOLF=0; MADE_ACCT=0
cleanup() {
	rm -rf "$T" "$ROOT" "$OUT"
	umount /home/rudolf 2>/dev/null
	[ "$MADE_RUDOLF" = 1 ] && rmdir /home/rudolf 2>/dev/null
	[ "$MADE_ACCT" = 1 ] && rm -rf /home/acct1001 /home/acct1002
}
trap cleanup EXIT
chmod 755 "$T"
# (a real computer's own account homes are never written to: these two names are this run's, and not there already)
if [ -e /home/acct1001 ] || [ -e /home/acct1002 ]; then echo "SKIP: /home/acct1001 or acct1002 is already there"; exit 0; fi
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf
U1000=$(getent passwd 1000 | cut -d: -f1)
if [ -z "$U1000" ]; then [ -n "$CI" ] && useradd -u 1000 -M -s /usr/sbin/nologin rudolfzip && U1000=rudolfzip || { echo "SKIP: no user with uid 1000 (the desktop user's)"; exit 0; }; fi
export DLZIP_USER=$U1000 DLZIP_MARGIN_KB=0
unset DLZIP_ROOTS
gcc -O1 -w -o "$T/t" "$HERE/fixtures/dlzipapi.c" -lz 2>"$T/cc" || { cat "$T/cc"; echo "FAIL build"; exit 1; }
cp "$HERE/../../sys/root/usr/lib/rudolf/dlzip.sh" "$T/dlzip.sh"
S=$T/dl; A=$S/.accounts/u-ann; mkdir -p "$A"; chown -R 1000:1000 "$S"
python3 -I - "$A" <<'EOF'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1] + '/game.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('Made Up Game/', ''); z.writestr('Made Up Game/readme.txt', 'Read me\n')
EOF
# (the desktop user's own home, over a tmpfs of this run's: the root the path mode does have)
[ -e /home/rudolf ] || MADE_RUDOLF=1
mkdir -p /home/rudolf
mount -t tmpfs none /home/rudolf || { echo "SKIP: /home/rudolf cannot be a tmpfs here"; exit 0; }
D=/home/rudolf/Documents; mkdir -p "$D"; chown -R 1000:1000 /home/rudolf
cp "$A/game.zip" "$D/game.zip"; chown 1000:1000 "$D/game.zip"
# (an account's Linux home: its user's, 0700, as rudolfd-users.inc's accounts makes it, repeated in case 6 below)
mkdir -p /home/acct1001 /home/acct1002; MADE_ACCT=1
chown 1001:1001 /home/acct1001; chmod 0700 /home/acct1001
chown 1002:1002 /home/acct1002; chmod 0700 /home/acct1002
cp "$A/game.zip" /home/acct1001/x.zip; chown 1001:1001 /home/acct1001/x.zip; chmod 600 /home/acct1001/x.zip
cp "$A/game.zip" /home/acct1002/x.zip; chown 1002:1002 /home/acct1002/x.zip; chmod 600 /home/acct1002/x.zip
ln -s /home/acct1001/x.zip "$D/into-acct.zip"
mkdir -p "$ROOT" "$OUT"; cp "$A/game.zip" "$ROOT/game.zip"; cp "$A/game.zip" "$OUT/game.zip"
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
t() { "$T/t" "$S" "$T/dlzip.sh" "$@"; }
listed() { echo "$1" | grep -q '^HTTP/1.1 200 OK|{"ok":true,"items":\[{"name":"Made Up Game/","size":0,"dir":true},' && echo "$1" | grep -q '"more":false,"total":2,"bytes":8}$'; }
o=$(t 'GET zip?path=/home/acct1001/x.zip' 'GET zip?path=/home/acct1002/x.zip')
ok "1. a signed-in account's own Linux home, and a second account's: refused, the ZIP untouched" \
  "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 403' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && cmp -s /home/acct1001/x.zip "$A/game.zip" && cmp -s /home/acct1002/x.zip "$A/game.zip" && echo 1)" "$o"
o=$(t "GET zip?path=$D/into-acct.zip")
ok "2. a link under a root into that home: refused by its real path" "$(echo "$o" | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
o=$(t "GET zip?path=$D/game.zip")
ok "3. the same ZIP under the desktop user's Documents: listed, the same answer as Downloads" "$(listed "$o" && echo 1)" "$o"
o=$(DLZIP_ROOTS=$ROOT t "GET zip?path=$ROOT/game.zip"; DLZIP_ROOTS=$ROOT t "GET zip?path=$OUT/game.zip")
ok "4. DLZIP_ROOTS names a folder: a ZIP there listed, one outside it refused" \
  "$(echo "$o" | sed -n 1p | grep -q '^HTTP/1.1 200' && echo "$o" | sed -n 1p | grep -q '"more":false,"total":2,"bytes":8}$' && echo "$o" | sed -n 2p | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
ok "5. the account's home is 0700 and its own user's (uid 1001, and 1002)" \
  "$([ "$(stat -c %a /home/acct1001)" = 700 ] && [ "$(stat -c %u /home/acct1001)" = 1001 ] && [ "$(stat -c %a /home/acct1002)" = 700 ] && [ "$(stat -c %u /home/acct1002)" = 1002 ] && echo 1)" "$(stat -c '%a %u %n' /home/acct1001 /home/acct1002)"
ok "6. ...and the account helper still makes it so (rudolfd-users.inc: mkdir(h, 0700), chown, chmod(h, 0700))" \
  "$(grep -q 'mkdir(h, 0700)' "$HERE/../../sys/rudolfd-users.inc" && grep -q 'chmod(h, 0700)' "$HERE/../../sys/rudolfd-users.inc" && echo 1)" "$(grep -n 'mkdir(h, 0700)\|chmod(h, 0700)' "$HERE/../../sys/rudolfd-users.inc")"
echo "$((N-F))/$N passed"; [ $F = 0 ]
