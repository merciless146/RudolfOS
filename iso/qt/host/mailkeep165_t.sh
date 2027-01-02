#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 12, step 2): Dasher's mail accounts, against a stand-in mail server only (fixtures/mailserver.py). The whole chain as a
# computer has it: rudolfd's own requests (fixtures/fxdriveapi.c: mail...), rudolf-rootd with its confinement ON, the accounts helper (the keeper), a RELEASE
# build of rudolf-mail as its own user (963), the real rudolf-portal on real gnome-keyring-daemons, an account each. The checks: mailkeep165_t.py.
# In mount, network and process namespaces of its own: mail.example.com is the stand-in on its real ports, whose authority is the test's; nothing leaves
# this computer, and every name and password is made up. Ann an administrator (1001), Bob (1002). Then each protection is taken out of the keeper or
# rudolfd in turn, and its check has to fail.
# Needs root, gcc, node, python3, openssl, libssl-dev, gnome-keyring, dbus, libglib2.0-dev, zlib1g-dev, iproute2.   sh mailkeep165_t.sh   (MK_ONLY=1: none taken out; MK_SAN=1: nor then,
# and the keeper with AddressSanitizer and UBSan)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in node gcc pkg-config python3 openssl setpriv su ip gnome-keyring-daemon dbus-daemon; do command -v $t >/dev/null || { echo "FAIL: needs $t"; exit 1; }; done
[ -z "$MK_INNER" ] && exec env MK_INNER=1 unshare -m -n -p -f --kill-child --mount-proc sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/mailkeep165.XXXXXX); chmod 0711 $T; PIDS=
nap() { timeout "$1" tail -f /dev/null; }
unset HTTPS_PROXY HTTP_PROXY https_proxy http_proxy ALL_PROXY NO_PROXY no_proxy
ip link set lo up; . $HERE/../../systools/hardflags.sh

# ---- the places
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mkdir -p /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log /persist/etc; touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group; cp /etc/shadow $T/shadow 2>/dev/null || : > $T/shadow
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::$T/h/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; echo "acct$u:*:19000:0:99999:7:::" >> $T/shadow; done; chmod 600 $T/shadow
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group; mount --bind $T/shadow /etc/shadow
printf '127.0.0.1 localhost mail.example.com self.example.com other.example.com\n' > $T/hosts; mount --bind $T/hosts /etc/hosts
(cd $T && openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 2 -subj "/CN=Rudolf test authority" && openssl req -newkey rsa:2048 -nodes -keyout srv.key -out srv.csr -subj "/CN=mail.example.com" \
 && printf 'subjectAltName=DNS:mail.example.com\n' > ext && openssl x509 -req -in srv.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out srv.crt -days 2 -extfile ext \
 && openssl req -x509 -newkey rsa:2048 -nodes -keyout self.key -out self.crt -days 2 -subj "/CN=self.example.com" -addext subjectAltName=DNS:self.example.com \
 && openssl req -x509 -newkey rsa:2048 -nodes -keyout self2.key -out self2.crt -days 2 -subj "/CN=self.example.com" -addext subjectAltName=DNS:self.example.com) >$T/ssl.log 2>&1 || { cat $T/ssl.log; echo "FAIL openssl"; exit 1; }
chmod 644 $T/ca.crt; mount --bind $T/ca.crt /etc/ssl/certs/ca-certificates.crt
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map; R=$T/accounts; mkdir -p $T/root

# ---- the programs: the sources are copied, so that a protection can be taken out of the copy (build: mailkeep165_t.py runs it again then)
mkdir -p $T/iso/sys $T/iso/qt/host $T/tools; cp $SYSD/*.c $SYSD/*.h $SYSD/*.inc $T/iso/sys/; cp -r $SYSD/root $T/iso/sys/root; cp -r $HERE/fixtures $T/iso/qt/host/fixtures; cp $HERE/../../systools/hardcheck.py $T/tools/; echo on > $T/confine
printf 'RR_TEST_HOMEROOT=%s\nRR_TEST_DIR=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_MAIL=%s\nRR_TEST_CONFINE_FILE=%s\nRR_TEST_MAIL_LOG=%s\nRR_TEST_LAUNCHD=/nonexistent\nRR_TEST_MAIL_OFFER=1\n' $R $T/root $T/map $T/health $T/rudolf-mail $T/confine $T/mail.log > $T/rr.conf
printf 'const char *__asan_default_options(void) { return "detect_leaks=0:log_path=%s/san"; }\nconst char *__ubsan_default_options(void) { return "log_path=%s/san"; }\n' $T $T > $T/san.h
cat > $T/build <<EOB
[ -z "\$MK_SAN" ] || SAN="-g -fsanitize=address,undefined -static-libasan -fno-sanitize-recover=all -include $T/san.h"
set -e; cd $T; S=\${1:-$T/iso}; D=\${2:-$T}; mkdir -p \$D/root
gcc -O1 -w \$SAN -DRR_TEST -DRR_TEST_CONF='"$T/rr.conf"' -DAU_PORTAL='"$T/rp"' -o \$D/root/accounts \$S/sys/rudolf-accounts.c -lz; chmod 700 \$D/root/accounts
gcc -O1 -w -DMAIL_OFFER=1 -DRD_ROOT_DIR='"$T/root"' -DAU_PORTAL='"$T/rp"' -o \$D/t \$S/qt/host/fixtures/fxdriveapi.c -lz
gcc -O1 -w -DRD_ROOT_DIR='"$T/root"' -o \$D/t.off \$S/qt/host/fixtures/fxdriveapi.c -lz   # (as rudolfd is built: MAIL_OFFER 0)
EOB
gcc -O2 $HARD -Wall -Wextra -Werror -o $T/rudolf-mail $T/iso/sys/rudolf-mail.c -lssl -lcrypto && gcc -O1 -w -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/rootd $T/iso/sys/rudolf-rootd.c && gcc -O1 -w -o $T/rp $T/iso/sys/rudolf-portal.c $(pkg-config --cflags --libs gio-2.0 gio-unix-2.0) -lcrypto && sh $T/build || { echo "FAIL build"; exit 1; }
python3 $T/tools/hardcheck.py $T/rudolf-mail | grep -q 'hardened (' || { echo "FAIL rudolf-mail is not built hardened"; exit 1; }
chmod 755 $T/rudolf-mail $T/rp

# ---- the accounts: their folders, session buses and keyrings
mkdir -p /run/user $T/h; chmod 711 $T/h
for x in $A:1001 $B:1002; do d=$R/${x%%:*}; u=${x##*:}; mkdir -p $d $T/h/acct$u /run/user/$u; chown $u:$u $d /run/user/$u; chmod 700 $d /run/user/$u; mount --bind $d $T/h/acct$u
	cat > $T/bus$u.conf <<EOC
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><keep_umask/><listen>unix:path=/run/user/$u/bus</listen><auth>EXTERNAL</auth>
<policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOC
	chmod 644 $T/bus$u.conf; printf 'HOME=%s\nXDG_RUNTIME_DIR=/run/user/%s\nDBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/%s/bus\n' $T/h/acct$u $u $u > $T/env.$u
	setpriv --reuid $u --regid $u --clear-groups env -i PATH=$PATH dbus-daemon --config-file=$T/bus$u.conf --nofork --nopidfile > $T/bus$u.log 2>&1 & PIDS="$PIDS $!"
done
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups env -i PATH=$PATH HOME=$T/h/acct$u XDG_RUNTIME_DIR=/run/user/$u DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$u/bus "$@"; }
nap 0.5; for u in 1001 1002; do as $u sh $T/iso/sys/root/usr/lib/rudolf/keyring start > $T/kr$u.log 2>&1 & PIDS="$PIDS $!"; done
for u in 1001 1002; do for i in $(seq 80); do as $u $T/rp --keyring-all mail >/dev/null 2>&1 && break; nap 0.25; done; done
trap 'kill $PIDS 2>/dev/null; nap 0.5; umount -l $T/h/acct1001 $T/h/acct1002 2>/dev/null; [ -n "$MK_KEEP" ] || rm -rf $T' EXIT   # (its own process namespace ends with it: nothing of it is left)
python3 $HERE/mailkeep165_t.py $T $A $B
