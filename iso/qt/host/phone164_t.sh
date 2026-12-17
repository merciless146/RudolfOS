#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras by USB. The whole chain: rudolfd's own code (fixtures/fxdriveapi.c:
# phones, phones/open, phones/close, fs/...), the real drives helper (built with -DRR_TEST over a stand-in /sys and /dev), the real
# rudolf-phonefs as its own user (955), confined, on a real FUSE mount, talking to
#   a phone    fixtures/mtpstub.c in libmtp's place: "Allow access" answered or not, a cable pulled out, a hostile device
#   a camera   libgphoto2 itself, with its own "Directory Browse" driver on a folder (PTP over USB needs a camera)
# (the real libmtp with a real MTP device on the release's way of starting: phone164_q.py, QEMU's usb-mtp.)
# Accounts: Ann an administrator (1001), Bob a standard account (1002). Needs root (a private mount namespace), /dev/fuse, node, gcc and
# libmtp-dev, libgphoto2-dev, libfuse3-dev.   sh phone164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -c /dev/fuse ] || { echo "SKIP: needs /dev/fuse"; exit 0; }
for t in node gcc pkg-config python3; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
pkg-config --exists libmtp libgphoto2 fuse3 || { echo "FAIL libmtp's, libgphoto2's or libfuse3's headers are missing"; exit 1; }
[ -z "$PH_INNER" ] && exec env PH_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/phone164.XXXXXX); chmod 0711 $T
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1200)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
nap() { timeout "$1" tail -f /dev/null; }
. $HERE/../../systools/hardflags.sh
gcc -O2 $HARD -Wall -DPHONEFS_TEST -o $T/phonefs $SYSD/rudolf-phonefs.c $(pkg-config --cflags --libs libmtp libgphoto2 fuse3) -ldl -lpthread 2>$T/cc || { cat $T/cc; echo "FAIL build (phonefs)"; exit 1; }
[ -s $T/cc ] && { cat $T/cc; echo "FAIL a warning in phonefs"; F=1; }
python3 $HERE/../../systools/hardcheck.py $T/phonefs >$T/hc 2>&1; ok "0. rudolf-phonefs is built hardened" "$(hs "$(cat $T/hc)" 'hardened (' && echo 1)" "$(cat $T/hc)"
mkdir -p $T/lib $T/root $T/stub; gcc -shared -fPIC -O1 -w -Wl,-soname,libmtp.so.9 -o $T/lib/libmtp.so.9 $HERE/fixtures/mtpstub.c || { echo "FAIL build (stand-in phone)"; exit 1; }
gcc -O1 -w -o $T/real $SYSD/rudolf-phonefs.c $(pkg-config --cflags --libs libmtp libgphoto2 fuse3) -ldl -lpthread   # (as a release has it: no test places)
chmod 755 $T/lib $T/phonefs $T/real $T/lib/*

mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /media; mkdir -p /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log; touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map

# ---- what is plugged in: a stand-in /sys and /dev
S=$T/sys/bus/usb/devices; mkdir -p $S $T/dev/bus/usb/001
dev() { d=$S/$1; mkdir -p $d; echo $2 > $d/idVendor; echo $3 > $d/idProduct; echo 1 > $d/busnum; echo $4 > $d/devnum; echo 1 > $d/authorized; printf '%s' "$5" > $d/manufacturer; printf '%s' "$6" > $d/product; : > $T/dev/bus/usb/001/$(printf %03d $4); chmod 664 $T/dev/bus/usb/001/$(printf %03d $4); }
itf() { mkdir -p $S/$1/$1:1.$2; echo $3 > $S/$1/$1:1.$2/bInterfaceClass; echo $4 > $S/$1/$1:1.$2/bInterfaceSubClass; echo $5 > $S/$1/$1:1.$2/bInterfaceProtocol; [ -n "$6" ] && echo "$6" > $S/$1/$1:1.$2/interface; return 0; }
dev 1-1 18d1 4ee2 5 Google 'Pixel 8 "Pro"'; itf 1-1 0 06 01 01 MTP; itf 1-1 1 ff 42 01 'ADB Interface'
dev 1-2 04a9 32da 6 'Canon' 'Canon EOS R6'; itf 1-2 0 06 01 01
dev 1-3 18d1 4ee7 7 Google 'Pixel 7'; itf 1-3 0 ff 42 01 'ADB Interface'
dev 1-4 0781 5567 8 SanDisk Cruzer; itf 1-4 0 08 06 50
dev 1-5 041e 4128 9 Creative 'ZEN'; itf 1-5 0 ff 00 00
dev 1-6 22b8 2e82 10 Motorola 'held'; echo 0 > $S/1-6/authorized
printf '041E:4128\n' > $T/ids
PF=$T/phone; mkdir -p $PF/s/'Internal shared storage'/DCIM/Camera "$PF/s/SD card"
I="$PF/s/Internal shared storage"; head -c 5000000 /dev/urandom > "$I/DCIM/Camera/big.jpg"; echo hello > "$I/note.txt"; : > "$I/empty.dat"; touch -d '2024-05-06 07:08:09' "$I/note.txt"; chown -R 955:955 $PF; chmod 755 $PF
CAM=$T/camera; mkdir -p $CAM/DCIM/100CANON; head -c 3000000 /dev/urandom > $CAM/DCIM/100CANON/IMG_0001.JPG; chown -R 955:955 $CAM
conf() { printf 'RR_TEST_SYS=%s\nRR_TEST_DEV=%s\nRR_TEST_LIB=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_PHONEFS=%s\nRR_TEST_PHONE_IDS=%s\nRR_TEST_HOMEROOT=%s\nRR_TEST_HOME=/home/rudolf\nRR_TEST_DIR=%s\nRUDOLF_PHONEFS_DIR=%s\n' $T/sys $T/dev $T/sh $T/map $T/health $T/phonefs $T/ids $T/accounts $T/root "$1" > $T/rr.conf; shift; for x in "$@"; do echo "$x" >> $T/rr.conf; done; }
phone() { conf $PF "LD_LIBRARY_PATH=$T/lib" "PHONEFS_STUB=$PF"; }; camera() { conf $CAM "RUDOLF_PHONEFS_PORT=disk:$CAM"; }
mkdir -p $T/sh; printf '#!/bin/sh\necho "devplug $*" >> %s/devplug.log\n' $T > $T/sh/devplug; chmod 755 $T/sh/devplug
printf '#!/bin/sh\necho "$* open=$(ls /run/rudolf/phones 2>/dev/null | wc -l)" >> %s/home.log; echo locked\n' $T > $T/root/drives-home; chmod 755 $T/root/drives-home
gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYSD/rudolf-drives.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (helper)"; exit 1; }
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -DPHONE_USB="\"$S\"" -DPH_IDS="\"$T/ids\"" -o $T/t $HERE/fixtures/fxdriveapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
gcc -O1 -w -o $T/w $HERE/fixtures/fsuserapi.c -lz || { echo "FAIL build (watch)"; exit 1; }
mount -t tmpfs none /home; R=$T/accounts
for x in $A:1001 $B:1002; do d=$R/${x%%:*}; u=${x##*:}; mkdir -p $d/Pictures /home/acct$u; chown -R $u:$u $d; chmod 700 $d; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Downloads; chown -R 1000:1000 /home/rudolf
t() { FSU_MAP=$T/map $T/t $R $T/ls.json "$@" 2>>$T/err; }
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups sh -c "$*" 2>&1; }
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; nap 1.1; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
st() { for i in $(seq 100); do o=$(t "GET phones"); hs "$o" "\"dev\":\"001-$1\",$(echo "$o" | sed "s/.*\"dev\":\"001-$1\",//; s/\"state\".*//" | head -1)\"state\":\"$2\"" && return 0; nap 0.1; done; return 1; }
gone() { for i in $(seq 100); do [ -e /run/rudolf/phones/$1 ] || return 0; nap 0.1; done; return 1; }
trap 'for f in /run/rudolf/phones/0*; do case "$f" in *.state|*"*") ;; *) $T/root/drives phone-close ${f##*/} 2>/dev/null; kill $(sed "s/.*\"pid\":\([0-9]*\).*/\1/" $f 2>/dev/null) 2>/dev/null;; esac; done; nap 1; rm -rf $T' EXIT
M=/media/phone-Google-Pixel-8-Pro; phone; rm -f $PF/allow

# ---- A. seen, and who may open one
sess ""; o=$(t "GET phones")
ok "1. the phone (MTP), the camera (PTP) and an old player of libmtp's list are seen, by the kernel's records; a phone with only USB debugging, a USB stick and a device that waits (plugged in while locked) are not" \
	"$([ "$(echo "$o" | grep -o '"dev":' | wc -l)" = 3 ] && hs "$o" '"dev":"001-005","name":"Google Pixel 8 Pro","id":"18d1:4ee2","kind":"phone","how":"mtp","state":"closed"' && hs "$o" '"name":"Canon EOS R6","id":"04a9:32da","kind":"camera","how":"ptp"' && hs "$o" '"name":"Creative ZEN"' && [ ! -e $PF/log ] && echo 1)" "$o"
o=$(t "POST phones/open?dev=001-005" "GET phones/open?dev=001-005" "POST phones/open?dev=../../x" "POST phones/open" "POST phones/erase?dev=001-005")
ok "2. nobody signed in: not opened (403); GET refused (405); what is not a phone's number: 400; another request: 404" "$([ "$(echo "$o" | cut -d' ' -f2 | tr '\n' ' ')" = '403 405 400 400 404 ' ] && echo 1)" "$o"
$T/root/drives phone-open 001-005 2>$T/e; a=$?; $T/root/drives phone-open '001-005;x' 2>>$T/e; b=$?; $T/root/drives phone-open 2>>$T/e; c=$?
ok "3. ...the helper refuses by itself too" "$([ "$a$b$c" = 222 ] && echo 1)" "$a$b$c $(cat $T/e)"
sess $A; o=$(t "POST phones/open?dev=001-007" "POST phones/open?dev=001-008" "POST phones/open?dev=001-010" "POST phones/open?dev=001-099")
ok "4. Ann signed in: a device that is no phone, one that waits, one that is not there: 404, nothing opened" "$([ "$(echo "$o" | grep -c ' 404 ')" = 4 ] && [ -z "$(ls /media)" ] && echo 1)" "$o"
mkdir -p /run/rudolf/usbhold; : > /run/rudolf/usbhold/locked; o=$(t "POST phones/open?dev=001-005" "GET phones"); $T/root/drives phone-open 001-005 2>$T/e; a=$?; rm /run/rudolf/usbhold/locked
ok "5. the screen locked: 423, and the helper refuses by itself (4); nothing was asked of the phone" "$(hs "$o" ' 423 ' && hs "$o" '"locked":true' && [ $a = 4 ] && [ ! -e $PF/log ] && echo 1)" "$o $a"

# ---- B. the phone opened by Ann
o=$(t "POST phones/open?dev=001-005"); st 005 allow; o2=$(t "GET phones" "GET fs/list?path=$M")
ok "6. opened: its folder at once, the state \"allow\" and the folder empty until the question on the phone is answered" "$(hs "$o" ' 200 ' && hs "$o" "\"path\":\"$M\"" && hs "$o2" '"state":"allow"' && hs "$o2" '"items":[]' && echo 1)" "$o $o2 $(cat $T/err)"
P=$(pgrep -f "^rudolf-phonefs mtp 001 005"); s=$(cat /proc/$P/status 2>/dev/null)
ok "7. its program runs as 955, with no groups, no capabilities, no new privileges and a filter, and holds only its folder, its keeper and the phone" "$(echo "$s" | grep -q '^Uid:	955	955	955	955' && echo "$s" | grep -q '^Gid:	955	955	955	955' && echo "$s" | grep -Eq '^Groups:[ 	]*$' && [ "$(echo "$s" | grep -E '^Cap(Prm|Eff|Inh|Amb)' | grep -vc 0000000000000000)" = 0 ] && echo "$s" | grep -q 'NoNewPrivs:	1' && echo "$s" | grep -q 'Seccomp:	2' && echo 1)" "$P $s"
: > $PF/allow; st 005 ready
o=$(t "GET phones" "GET fs/list?path=$M" "GET fs/list?path=$M/Internal shared storage" "GET fs/list?path=/media")
ok "8. \"Allow\" answered on the phone: its storages, files, sizes and dates in File Explorer's own list, /media has it" "$(hs "$o" '"state":"ready"' && hs "$o" '"storages":["Internal shared storage","SD card"]' && hs "$o" '"total":137438953472,"free":68719476736' && hs "$o" "\"name\":\"note.txt\",\"dir\":false,\"size\":6,\"mtime\":$(stat -c %Y "$I/note.txt")000" && hs "$o" '"name":"phone-Google-Pixel-8-Pro","dir":true' && echo 1)" "$o"
o=$(stat -f -c %T $M 2>&1; ls $M 2>&1; as 1002 "ls $M; cat '$M/Internal shared storage/note.txt'"; as 1000 "ls $M"; as 955 "ls $M"; grep " $M " /proc/mounts)
ok "9. only Ann's programs see into it: not Bob's, the desktop's user, the phone's own program, nor root; no set-user-ID, device or program from it" "$([ "$(echo "$o" | grep -c 'ermission denied')" = 5 ] && hs "$o" 'fuse.rudolf-phone rw,nosuid,nodev,noexec' && ! hs "$o" allow_other && echo 1)" "$o"
sess $B; o=$(t "GET fs/list?path=$M" "GET phones"); sess $A
ok "10. ...nor File Explorer's requests with Bob signed in, whose list does not say where it is" "$(hs "$o" ' 403 ' && ! hs "$o" "$M" && echo 1)" "$o"
gone 001-005; t SYNC >/dev/null; gone 001-005; ok "11. another sign-in closes it: unmounted, its folder gone, the phone let go of, its device file given back" "$([ ! -e $M ] && ! grep -q rudolf-phone /proc/mounts && grep -q '^release' $PF/log && [ "$(stat -c %u $T/dev/bus/usb/001/005)" = 0 ] && ! pgrep -f '^rudolf-phonefs mtp' >/dev/null && echo 1)" "$(ls -la /media /run/rudolf/phones; cat $PF/log)"
t "POST phones/open?dev=001-005" >/dev/null; st 005 ready; X="$M/Internal shared storage"; rm -f $PF/log
o=$(as 1001 "sha256sum < '$X/DCIM/Camera/big.jpg'; tail -c 100001 '$X/DCIM/Camera/big.jpg' | sha256sum; cat '$X/note.txt'; wc -c < '$X/empty.dat'")
ok "12. read whole and in part, by any of her programs, in pieces" "$([ "$(echo "$o" | sed -n 1p)" = "$(sha256sum < "$I/DCIM/Camera/big.jpg")" ] && [ "$(echo "$o" | sed -n 2p)" = "$(tail -c 100001 "$I/DCIM/Camera/big.jpg" | sha256sum)" ] && hs "$o" hello && ! grep -q whole $PF/log 2>/dev/null && echo 1)" "$o"
o=$(t "POST fs/copy?from=$X/DCIM/Camera/big.jpg&to=/home/acct1001/Pictures/big.jpg" "POST fs/copy?from=/home/acct1001/Pictures/big.jpg&to=$X/DCIM/back.jpg" "GET fs/hash?path=$X/DCIM/back.jpg")
ok "13. File Explorer's copy, from the phone and back to it: the same bytes; sent once, under its own name" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && cmp -s "$I/DCIM/Camera/big.jpg" $R/$A/Pictures/big.jpg && cmp -s "$I/DCIM/Camera/big.jpg" "$I/DCIM/back.jpg" && [ "$(grep -c ^send $PF/log)" = 1 ] && [ -z "$(find "$I" -name '*rudolf*')" ] && [ "$(stat -c %U $R/$A/Pictures/big.jpg)" = acct1001 ] && echo 1)" "$o $(cat $PF/log)"
rm -f $PF/log; head -c 700000 /dev/urandom > $T/p1; head -c 800 /dev/urandom > $T/p2; cat $T/p1 $T/p2 > $T/whole
o=$(t "POST fs/write?path=$X/pieces.bin&part=0 <$T/p1" "POST fs/write?path=$X/pieces.bin&part=700000&final=1 <$T/p2" "POST fs/write?path=$X/note.txt <$T/p2")
ok "14. File Explorer's writing in pieces, and over a file that is there: whole, nothing left beside it" "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && cmp -s $T/whole "$I/pieces.bin" && cmp -s $T/p2 "$I/note.txt" && [ "$(ls "$I" | tr '\n' ' ')" = 'DCIM empty.dat note.txt pieces.bin ' ] && echo 1)" "$o $(ls "$I") $(cat $PF/log)"
o=$(t "POST fs/mkdir?path=$X/New" "POST fs/move?from=$X/pieces.bin&to=$X/New/moved.bin" "POST fs/move?from=$X/New&to=$X/Renamed" "POST fs/delete?path=$X/Renamed" "POST fs/delete?path=$X/Renamed/moved.bin" "POST fs/delete?path=$X/Renamed" "GET fs/list?path=$X" "POST fs/delete?path=$M")
ok "15. a folder made, a file moved into it, the folder renamed; a folder with something in it not deleted (MTP would take it all), then emptied and deleted; the phone's folder itself never" "$([ "$(echo "$o" | cut -d' ' -f2 | tr '\n' ' ')" = '200 200 200 500 200 200 200 403 ' ] && [ "$(ls "$I" | tr '\n' ' ')" = 'DCIM empty.dat note.txt ' ] && echo 1)" "$o $(ls "$I")"
o=$(as 1001 "cd '$X'; echo one > a; echo two >> a; mv a b; echo three > c; mv -f c b; cat b; cp -r DCIM '../SD card/'; ls '../SD card/DCIM/Camera'; truncate -s 2 b; wc -c < b; ln -s /etc/passwd l; chmod 777 b; mknod d p; touch -d 2020-01-01 b; rm -r '../SD card/DCIM'; mkdir ../x; echo z > ../y; ls .. | wc -l")
ok "16. Linux programs: made, added to, renamed, put over another, cut, copied with folders, deleted; a link, a mode, a pipe, a date refused (a phone keeps none); nothing at the top, where its storages are" "$(hs "$o" three && hs "$o" big.jpg && [ "$(echo "$o" | grep -c '^2$')" = 2 ] && [ "$(echo "$o" | grep -Ec 'ln:.*(not permitted|not implemented)|chmod:.*not permitted|mknod:|touch:.*not permitted|mkdir:.*denied|y: .*enied')" = 6 ] && [ "$(wc -c < "$I/b")" = 2 ] && [ -z "$(ls "$PF/s/SD card")" ] && [ ! -e "$I/a" ] && [ ! -e "$I/c" ] && echo 1)" "$o $(ls "$I")"
o=$(t "GET fs/trash?path=$X/b" "POST fs/trash?path=$X/b" "GET fs/perm?path=$X/b" "GET fs/trash-list" "GET fs/places"); ls -A "$PF/s/Internal shared storage" > $T/l
ok "17. no Trash on a phone (Delete is final, said first), no permissions, and no Trash folder made on it" "$(hs "$(echo "$o" | sed -n 1p)" '"trash":false,"final":true,"why":"a phone has no Trash' && hs "$(echo "$o" | sed -n 2p)" ' 409 ' && hs "$(echo "$o" | sed -n 3p)" '"perms":false' && ! grep -q Trash $T/l && echo 1)" "$o"
echo "$X" > $T/wb; FSU_ROOT=$R FSU_MAP=$T/map FSU_LS=$T/ls.json timeout 5 $T/w "watch $T/wo - $T/wb" & nap 2; as 1001 "echo seen > '$X/watched.txt'"; wait $!; kill $(cat $T/wo.pid) 2>/dev/null; rm -f "$I/watched.txt"
ok "17b. File Explorer's live updates: what this computer changes there is told, and that the phone's own changes are not (remote)" "$(hs "$(cat $T/wo)" '"remote":true' && hs "$(cat $T/wo)" 'watched.txt' && echo 1)" "$(cat $T/wo)"

# ---- C. when the phone does less, or fails
: > $PF/norename; : > $PF/nopart; : > $PF/nomove; echo old > "$I/v.txt"; chown 955:955 "$I/v.txt"; nap 6; rm -f $PF/log
o=$(as 1001 "cd '$X'; ls >/dev/null; cat v.txt; echo new > v.txt; cat v.txt; mv v.txt w.txt; cat w.txt; mv w.txt DCIM/; cat DCIM/w.txt; sha256sum < DCIM/Camera/big.jpg"); n=$(grep -c whole $PF/log)
ok "18. a phone that cannot rename, move or be read in pieces: the same for her programs (copied, then deleted; read whole)" "$([ "$(echo "$o" | grep -v '^mv: preserving times' | head -4 | tr '\n' ' ')" = 'old new new new ' ] && [ "$(grep -c '^send.*v.txt$' $PF/log)" = 1 ] && hs "$o" "$(sha256sum < "$I/DCIM/Camera/big.jpg")" && [ "$n" -ge 2 ] && [ ! -e "$I/v.txt" ] && [ ! -e "$I/w.txt" ] && [ -z "$(find "$I" -name '*rudolf*')" ] && echo 1)" "$o $(cat $PF/log)"
rm -f $PF/norename $PF/nopart $PF/nomove; echo keep > "$I/keep.txt"; chown 955:955 "$I/keep.txt"; nap 6; as 1001 "ls '$X'" >/dev/null; head -c 300000 /dev/urandom > $R/$A/Pictures/h.bin; chown 1001:1001 $R/$A/Pictures/h.bin; : > $PF/halfsend
o=$(as 1001 "cp /home/acct1001/Pictures/h.bin '$X/keep.txt' || echo said; cp /home/acct1001/Pictures/h.bin '$X/half.bin' || echo said2; ls '$X'"; t "POST fs/copy?from=/home/acct1001/Pictures/h.bin&to=$X/half2.bin"); rm -f $PF/halfsend
ok "19. a file cut off on its way: said (by the close, and by File Explorer's copy), the half not left there, and the file it was to replace still whole" "$(hs "$o" said && hs "$o" said2 && hs "$o" ' 500 ' && [ "$(cat "$I/keep.txt")" = keep ] && [ ! -e "$I/half.bin" ] && [ ! -e "$I/half2.bin" ] && ! hs "$o" half.bin$'\n'x && [ -z "$(find "$I" -name '*rudolf*')" ] && echo 1)" "$o $(ls "$I")"
: > $PF/full; nap 31; o=$(as 1001 "cp /home/acct1001/Pictures/h.bin '$X/f.bin' || echo said"); rm -f $PF/full
ok "20. a full phone: no space, said before anything is sent" "$(hs "$o" 'No space left' && [ ! -e "$I/f.bin" ] && echo 1)" "$o"
: > $PF/evil; nap 6; o=$(t "GET fs/list?path=$X"); o2=$(as 1001 "cd '$X'; ls -A | cat -A; find . -type l | wc -l; cat 'more than said.bin' | wc -c; cat '.._.._.._etc_cron.d_x'"); nap 6; as 1001 "ls '$X'" >/dev/null; rm -f $PF/evil
ok "21. a hostile phone: names with \"/\", \"..\", control characters or broken UTF-8 made harmless, two of a name told apart, none longer than 250; a file that sends more than it said cut off; nothing outside" \
	"$(! hs "$o2" $'\t' && hs "$o2" 'a_b' && hs "$o2" 'twice (2).txt' && hs "$o2" 'twice (3).txt' && hs "$o2" '.._.._.._etc_cron.d_x' && [ "$(echo "$o2" | awk 'length($0)>252' | wc -l)" = 0 ] && grep -q '^cut' $PF/log && [ ! -e /etc/cron.d/x ] && python3 -c 'import json,sys; json.loads(sys.argv[1].split("|",1)[1])' "$o" && pgrep -f "^rudolf-phonefs mtp" >/dev/null && echo 1)" "$o2 $(cat $PF/log)"

# ---- D. closed
as 1001 "exec 9< '$X/DCIM/Camera/big.jpg'; timeout 4 tail -f /dev/null" & nap 1; o=$(t "POST phones/close?dev=001-005" "GET phones"); wait $!
ok "22. closing while a file on it is open: 409, still there" "$(hs "$o" ' 409 ' && hs "$o" '"state":"ready"' && echo 1)" "$o"
rm -f $PF/log; o=$(t "POST phones/close?dev=001-005" "GET phones" "GET fs/list?path=$M"); ok "23. then closed, the phone let go of as it should be: safe to take out" "$(hs "$o" 'safe to remove' && hs "$o" '"state":"closed"' && hs "$o" ' 40[34] ' || { [ ! -e $M ] && grep -q '^release' $PF/log && hs "$o" 'safe to remove' && echo 1; })" "$o $(cat $PF/log)"
t "POST phones/open?dev=001-005" >/dev/null; st 005 ready; as 1001 "exec 9< '$X/DCIM/Camera/big.jpg'; timeout 8 tail -f /dev/null; head -c 10 <&9" > $T/o9 & nap 1; : > $T/home.log
$T/root/drives home-lock $A >/dev/null; o=$(cat $T/home.log)
ok "24. a sign-out closes it before the account's folder is locked, with a file on it open or not: nothing of it left, no nameless file holds the folder's key" "$(hs "$o" "lock $A open=0" && ! pgrep -f '^rudolf-phonefs' >/dev/null && [ ! -e $M ] && echo 1)" "$o $(ls /run/rudolf/phones)"
t "POST phones/open?dev=001-005" >/dev/null; st 005 ready; : > $PF/slow; as 1001 "cp /home/acct1001/Pictures/h.bin '$X/slow.bin'" > $T/o8 & nap 1.2; mv $S/1-1 $T/1-1; rm $T/dev/bus/usb/001/005; gone 001-005; r=$?; wait $!; rm -f $PF/slow
ok "25. unplugged in the middle of a copy: the copy ends with an error at once, the folder is gone, no phone in the list" "$([ $r = 0 ] && [ -s $T/o8 ] && [ ! -e $M ] && ! hs "$(t "GET phones")" 001-005 && ! pgrep -f '^rudolf-phonefs' >/dev/null && grep -q '"a":"remove","dev":"001-005"' /run/rudolf/events && echo 1)" "$r $(cat $T/o8) $(ls /media)"
mv $T/1-1 $S/1-1; : > $T/dev/bus/usb/001/005; rm -f "$I/slow.bin"; t "POST phones/open?dev=001-005" >/dev/null; st 005 ready; : > $PF/die; as 1001 "ls '$X/DCIM'" > $T/o7; gone 001-005; rm -f $PF/die; o=$(t "GET phones")
ok "26. its program crashes: an error, never a wait without end; the list says why, and it can be opened again" "$([ -s $T/o7 ] && [ ! -e $M ] && hs "$o" '"state":"failed","why":"the program that talks to the phone stopped' && t "POST phones/open?dev=001-005" >/dev/null && st 005 ready && echo 1)" "$(cat $T/o7) $o"
t "POST phones/close?dev=001-005" >/dev/null; : > $PF/noopen; t "POST phones/open?dev=001-005" >/dev/null; st 005 failed; o=$(t "GET phones"); rm -f $PF/noopen
ok "27. a phone that does not answer: \"failed\", with what to do" "$(hs "$o" 'unlock it, choose File transfer' && [ ! -e $M ] && echo 1)" "$o"
sess guest; o=$(t "POST phones/open?dev=001-005"); st 005 ready; o2=$(as 1000 "ls $M"; t "GET fs/list?path=$M" "POST phones/close?dev=001-005")
ok "28. Guest opens a phone as it does a USB stick, for the desktop's user" "$(hs "$o" ' 200 ' && hs "$o2" 'SD card' && hs "$o2" 'safe to remove' && echo 1)" "$o $o2"

# ---- E. a camera (libgphoto2 itself)
sess $A; camera; C=/media/phone-Canon-EOS-R6; o=$(t "POST phones/open?dev=001-006"); st 006 ready; o2=$(as 1001 "ls $C; find $C -name '*.JPG'")
p=$(echo "$o2" | grep JPG); o3=$(t "POST fs/copy?from=$p&to=/home/acct1001/Pictures/img.jpg" "POST fs/delete?path=$p" "GET phones")
ok "29. a camera: its pictures listed, copied (the same bytes) and deleted through libgphoto2, under the same confinement" "$(hs "$o" ' 200 ' && [ -n "$p" ] && [ "$(echo "$o3" | grep -c ' 200 ')" = 3 ] && [ "$(stat -c %s $R/$A/Pictures/img.jpg)" = 3000000 ] && [ ! -e $CAM/DCIM/100CANON/IMG_0001.JPG ] && echo 1)" "$o $o2 $o3 $(cat /run/rudolf/phones/*.state)"
t "POST phones/close?dev=001-006" >/dev/null

# ---- F. the confinement
o=$(cd / && setpriv --reuid 955 --regid 955 --clear-groups $T/phonefs confine-test 001 005 </dev/null 2>&1); o2=$($T/real confine-test 001 005 2>&1)
ok "30. the program's confinement: files, /proc, sockets, programs, processes, signals, executable memory, other ioctls, ptrace and mount all refused; as root it does not run at all" "$([ "$(echo "$o" | grep -c ': ')" -ge 15 ] && ! hs "$o" ALLOWED && hs "$o2" 'refusing to talk to a phone as root' && echo 1)" "$o $o2"
ok "31. in System health: what was opened and for whom, no file's name" "$(grep -q 'Google Pixel 8 Pro (USB 18d1:4ee2) opened' $T/health && ! grep -q 'jpg\|note.txt' $T/health && echo 1)" "$(cat $T/health)"
echo "phone164: $((N-F))/$N"; [ $F = 0 ]
