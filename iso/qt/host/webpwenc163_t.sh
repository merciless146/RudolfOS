#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 5, step 2: proof 3): where Oracle's own password manager keeps an account's passwords when
# "Keep my websites encrypted with my account" is on and its tabs are the page's own (step 1's mount). Its store is the
# account's login keyring (rudolf-portal --webpw, the real gnome-keyring-daemon, started by /usr/lib/rudolf/keyring in the
# account's home), so this checks, on a real ext4 drive with the encrypt feature and rudolfd's own sign-in and sign-out:
#   - a password kept lands in the account's encrypted home folder (~/.local/share/keyrings), its user's only (0700);
#   - nothing of it anywhere else on the drive: not in the account's Oracle folder, not in its websites' mount in the desktop's
#     browser, not in that browser's profile -- with the setting on and with it off, the same place;
#   - signed out (the keyring stopped with the account's programs, then the key taken out), nothing of it is readable on the
#     drive, also to root; signed in again, it is there again.
# Made-up passwords only. Needs root (a loop device, a private mount namespace) and gnome-keyring-daemon, dbus-daemon and
# rudolf-portal's libraries (CI: apt-get install gnome-keyring dbus libglib2.0-dev libssl-dev).   sh webpwenc163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v gnome-keyring-daemon >/dev/null && command -v dbus-daemon >/dev/null && command -v setpriv >/dev/null || { echo "SKIP: gnome-keyring-daemon, dbus-daemon or setpriv is not here (CI installs them)"; exit 0; }
[ -z "$WPE_INNER" ] && exec env WPE_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); KR=$HERE/../../sys/root/usr/lib/rudolf/keyring; T=$(mktemp -d /tmp/webpwenc.XXXXXX); chmod 755 $T
# (2026-11-30: the account's user, 1000, runs the keyring script, and on GitHub's runner image of 2026-11-22 it can no longer
# read the checkout under /home/runner, mode 750: "cannot open .../keyring: Permission denied". A copy in this test's own
# folder (755) is what it runs; the script itself is unchanged.)
cp $KR $T/keyring && chmod 755 $T/keyring && KR=$T/keyring
PIDS=; stop() { for p in $PIDS; do kill $p 2>/dev/null; done; PIDS=; timeout 1 tail -f /dev/null; }
trap 'stop; grep -F " $T/" /proc/self/mountinfo | cut -d" " -f5 | sort -r | while read -r M; do umount -l "$(printf "$M")" 2>/dev/null; done; umount -l $T/m 2>/dev/null; rm -rf $T' EXIT
mkdir -p /run/rudolf && mount -t tmpfs none /run/rudolf || { echo "FAIL: no tmpfs for /run/rudolf"; exit 1; }
gcc -O1 -w -o $T/fix $HERE/fixtures/webmount163.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build the fixture"; exit 1; }
gcc -O2 -w -o $T/rp $HERE/../../sys/rudolf-portal.c $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto 2>$T/cc2 || { cat $T/cc2; echo "FAIL: rudolf-portal does not build"; exit 1; }
truncate -s 128M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
R=$T/m/accounts; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 600)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-120} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
# the desktop's browser's profile (the shell's storage as Chromium makes it), the account, its key
P=$T/prof; KEY='iBw4gKKLGv6/+Dq5d6hFwFT4QyFRJrXtWxgKfGH65sJI='; mkdir -p "$P/Default/Storage/ext/$KEY/def"; chown -R 1000:1000 $P; chmod 700 $P
A=uAnn4321; head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n' > $T/k
t() { WEBPROF=$P WEBUID=1000 $T/fix $R "$@"; }
# the account's session as rudolfd starts it: its own bus and keyring, as its user (here 1000, the folder's owner), HOME its folder
session() {
	RT=$T/rt; rm -rf $RT; mkdir -m 700 $RT; chown 1000:1000 $RT
	printf '<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">\n<busconfig><type>session</type><keep_umask/><listen>unix:path=%s/bus</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>\n' $RT > $T/bus.conf; chmod 644 $T/bus.conf
	S="setpriv --reuid=1000 --regid=1000 --clear-groups env -i PATH=$PATH HOME=$R/$A XDG_RUNTIME_DIR=$RT DBUS_SESSION_BUS_ADDRESS=unix:path=$RT/bus"
	$S dbus-daemon --config-file=$T/bus.conf --fork --nopidfile --print-pid > $T/dpid; PIDS="$PIDS $(cat $T/dpid)"
	$S sh $KR start > $T/kr.log 2>&1 & PIDS="$PIDS $!"
	w8 "$S gdbus call --session -d org.freedesktop.DBus -o /org/freedesktop/DBus -m org.freedesktop.DBus.NameHasOwner org.freedesktop.secrets 2>/dev/null | grep -q true" 240
}
o=$(t "UNLOCK $A $T/k" "OWS $A on" "POST oracle/inpage?acct=$A")
ok "1. signed in with the setting on: the account's websites are mounted in the desktop's browser (step 1)" "$(echo "$o" | grep -q ' 200 ' && echo 1)" "$o"
session || { echo "FAIL: the keyring did not start - $(cat $T/kr.log)"; exit 1; }
o=$(printf 'https://shop.example\nann@example.com\nMade-up-Pass-63-on!\n' | $S timeout 10 $T/rp --webpw set 2>&1)
ok "2. Oracle's password manager keeps a password (rudolf-portal --webpw, the account's keyring)" "$(echo "$o" | grep -q '"ok":true' && echo 1)" "$o"
o=$(printf 'https://shop.example\nann@example.com\n' | $S timeout 10 $T/rp --webpw get 2>&1)
ok "3. ...and gives it back for that site and user" "$([ "$o" = 'Made-up-Pass-63-on!' ] && echo 1)" "$o"
KF=$R/$A/.local/share/keyrings
ok "4. it is in the account's encrypted home folder (~/.local/share/keyrings), its user's only (0700)" "$(grep -rqa 'Made-up-Pass-63-on' $KF && [ "$(stat -c %u:%a $KF)" = 1000:700 ] && echo 1)" "$(ls -la $KF 2>&1)"
ok "5. ...and nowhere else on the drive: not in the Oracle folder, nor its websites' mount" "$([ -z "$(grep -rla 'Made-up-Pass-63-on' $T/m 2>/dev/null | grep -v "^$KF/")" ] && echo 1)" "$(grep -rla 'Made-up-Pass-63-on' $T/m 2>/dev/null)"
ok "6. ...nor in the desktop's browser's profile" "$(! grep -rqa 'Made-up-Pass-63-on\|shop\.example' $P && echo 1)" "$(grep -rla 'Made-up-Pass' $P)"
# the setting off: the same store, the same place
o=$(t "OWS $A off"); printf 'https://bank.example\nann\nMade-up-Pass-63-off!\n' | $S timeout 10 $T/rp --webpw set >/dev/null 2>&1
ok "7. with the setting off, the same place (the keyring), nothing in the Oracle folder" "$(grep -rqa 'Made-up-Pass-63-off' $KF && ! grep -rqa 'Made-up-Pass-63-off' $T/m/oracle && echo 1)" "$o"
t "OWS $A on" >/dev/null
# sign-out: the account's programs stop (its keyring with them), then the key is taken out
stop; o=$(t "LOCK $A")
ok "8. signed out: no password readable anywhere on the drive, also to root" "$(! grep -rqa 'Made-up-Pass-63' $T/m 2>/dev/null && [ ! -e $KF ] && echo 1)" "$o $(ls $R/$A 2>&1 | head -3)"
ok "9. ...nor in the desktop's browser (its websites' folder sealed)" "$(! grep -rqa 'Made-up-Pass-63' $P 2>/dev/null && echo 1)"
o=$(t "UNLOCK $A $T/k" "POST oracle/inpage?acct=$A"); session
o2=$(printf 'https://shop.example\nann@example.com\n' | $S timeout 10 $T/rp --webpw get 2>&1)
ok "10. signed in again: the password is there again" "$([ "$o2" = 'Made-up-Pass-63-on!' ] && echo 1)" "$o $o2"
stop; t "LOCK $A" >/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
