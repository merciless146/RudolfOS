#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, step 2): full-disk encryption's requests and the running system on an encrypted RUDOLFDATA.
#   1. rudolfd (rudolfd-fde.inc), through api() itself (fixtures/freshapi.c), with a stand-in drives helper that says how it was
#      called and what reached its standard input: Install here with encrypt=1 (the passphrase only on the job's standard input,
#      never an argument, a file or a log; too short or not one line refused before anything starts), the recovery key shown and
#      typed back (install/recovery-key, install/recovery-test), crypt/status from /etc/rudolf/persist-raw, Check the recovery key,
#      Change the passphrase (on the fresh-confirmation list; the current key and the new one on two lines of standard input);
#   2. the drives helper (rudolf-drives.c, -DRR_TEST): install-encrypt runs install.sh --encrypt DISK [IMAGE] with the caller's
#      standard input and nothing of its environment; the crypt-* forwards' refusals;
#   3. the running system's readers of /etc/rudolf/persist, which is the mapping on an encrypted drive: the drive comes from
#      persist-raw (espcheck, bootfiles.sh, besiderm.sh, rudolfd's firmware entry, rudolf-update, Format's rule).
#   4. (1.6.4 Part 4, item 5) the TPM with a PIN: crypt/status's "tpm" (the helper's crypt-tpm-status, checked), crypt/tpm-pin and
#      crypt/tpm-off (the keys on the helper's standard input; on the fresh-confirmation list), the drives helper's forwards.
# Needs root (a private mount namespace for /run, /persist and /etc/rudolf), gcc and node.   sh fdereq164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc node unshare; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -z "$FDE164_INNER" ] && exec env FDE164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIB=$SYS/root/usr/lib/rudolf; T=$(mktemp -d /tmp/fde164.XXXXXX); chmod 755 $T
mkdir -p /etc/rudolf; mount -t tmpfs none /run; mkdir -p /run/rudolf /persist/etc; mount -t tmpfs none /persist; mkdir -p /persist/etc; mount -t tmpfs none /etc/rudolf
touch /run/rudolf/persistent
trap 'umount /persist /etc/rudolf 2>/dev/null; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }

# ---- 1. rudolfd's requests
PW='correct horse battery'; RK=123456-234567-345678-456789-567890-678901-789012-890123; OLD='the old one'; NEW='a new passphrase'
mkdir -p $T/root
cat > $T/root/drives <<X
#!/bin/sh
echo "ARGS \$*|leak=\$LEAKME" >> $T/calls
IFS= read -r L1; IFS= read -r L2; printf '%s|%s\n' "\$L1" "\$L2" > $T/stdin.\$1
case \$1 in
install-encrypt) echo "Installing (encrypted) on \$2"; exit 0;;
crypt-recovery-show) [ -e $T/haskey ] && { echo "recovery $RK"; exit 0; }; echo "No recovery key is waiting to be shown."; exit 2;;
crypt-test-recovery) [ "\$L1" = "$RK" ] && { echo "The recovery key opens it."; exit 0; }; echo "That is not the recovery key."; exit 3;;
crypt-passphrase) [ "\$L1" = "$OLD" ] && { echo "changed"; exit 0; }; echo "That key does not open it."; exit 3;;
crypt-tpm-status) cat $T/tpmstate 2>/dev/null || echo '{"chip":true,"pin":false,"state":"none","left":-1}'; exit \$(cat $T/tpmrc 2>/dev/null || echo 0);;
crypt-tpm-pin) [ "\$L1" = "$OLD" ] && { echo "set"; exit 0; }; echo "That key does not open it."; exit 3;;
crypt-tpm-off) [ "\$L1" = "$OLD" ] && { echo "off"; exit 0; }; echo "That key does not open it."; exit 3;;
esac
echo "other"; exit 0
X
chmod 755 $T/root/drives; : > $T/calls
gcc -O2 -w -DFRESH_TTL=60 -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/root/drives\"" -DRU_BIN="\"$T/root/drives\"" -o $T/t $HERE/fixtures/freshapi.c -lz 2>$T/cc || { cat $T/cc | tail -5; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
APW=$(node -e "console.log(require('$T/keys.json').Ann.pw)")
t() { env LEAKME=x $T/t $T/ls.json "$@"; }
js() { node -e 'const o={}; for (let i = 1; i < process.argv.length; i += 2) o[process.argv[i]] = process.argv[i + 1]; process.stdout.write(JSON.stringify(o))' "$@" > $T/b; }
grant() { node -e "process.stdout.write(JSON.stringify({n:'Ann',p:process.argv[1]}))" "$APW" > $T/g; t "POST fresh/grant?for=$1 <$T/g" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'; }
jobwait() { i=0; while [ ! -e /run/rudolf/job.status ] && [ $i -lt 50 ]; do timeout 0.1 tail -f /dev/null; i=$((i + 1)); done; }
: > $T/e
echo off > /persist/etc/rudolf-fresh   # (the fresh confirmation itself: fresh164_t.sh; on again for case 9)

js k "$PW"; rm -f /run/rudolf/job.*; o=$(t "POST install?disk=sdb&confirm=sdb&encrypt=1 <$T/b"); jobwait
ok "1. Install here, encrypted: 200; the job is install-encrypt sdb, the passphrase only on its standard input (its first line), not in its arguments or environment, nor in the job's log or the health log" "$(has "$o" '200')$(has "$o" installing)$(grep -qx 'ARGS install-encrypt sdb |leak=' $T/calls && echo 1 || echo 0)$([ "$(cat $T/stdin.install-encrypt)" = "$PW|" ] && echo 1 || echo 0)$(grep -q "$PW" $T/calls /run/rudolf/job.log /persist/var/log/health.log 2>/dev/null && echo 0 || echo 1)$([ "$(cat /run/rudolf/job.name)" = install ] && [ "$(cat /run/rudolf/job.status)" = 0 ] && echo 1 || echo 0)" "$o / $(cat $T/calls) / $(cat $T/stdin.install-encrypt 2>&1)"
: > $T/calls; rm -f /run/rudolf/job.*
js k short; o1=$(t "POST install?disk=sdb&confirm=sdb&encrypt=1 <$T/b"); printf '{"k":"two\\nlines here"}' > $T/b; o2=$(t "POST install?disk=sdb&confirm=sdb&encrypt=1 <$T/b")
o3=$(t "POST install?disk=sdb&confirm=sdb&encrypt=1 <$T/e"); js k "$PW"; o4=$(t "POST install?disk=sdb&confirm=sdc&encrypt=1 <$T/b")
ok "2. refused before anything starts: a passphrase under 8 characters, one of two lines, none, the disk not confirmed" "$(has "$o1" '400')$(has "$o1" 'too short')$(has "$o2" '400')$(has "$o3" '400')$(has "$o4" '400')$([ ! -s $T/calls ] && [ ! -e /run/rudolf/job.name ] && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $(cat $T/calls)"
js k "$PW"; o=$(t "POST install?disk=sdb&confirm=sdb <$T/b"); jobwait
ok "3. Install here without encrypt=1: the install as before (drives install), whatever the body carried" "$(has "$o" '200')$(grep -qx 'ARGS install sdb |leak=' $T/calls && echo 1 || echo 0)$([ "$(cat $T/stdin.install)" = "|" ] && echo 1 || echo 0)" "$o / $(cat $T/calls)"
: > $T/calls; rm -f $T/haskey; o1=$(t "POST install/recovery-key <$T/e"); touch $T/haskey; o2=$(t "POST install/recovery-key <$T/e"); o3=$(t "GET install/recovery-key")
ok "4. install/recovery-key: none waiting 404; the key the install kept (the helper's crypt-recovery-show) as JSON; a GET refused" "$(has "$o1" '404')$(has "$o2" '200')$(has "$o2" "\"key\":\"$RK\"")$(has "$o3" '400')$(grep -c 'ARGS crypt-recovery-show|' $T/calls | grep -qx 2 && echo 1 || echo 0)" "$o1 / $o2 / $o3"
: > $T/calls; js k "$RK"; o1=$(t "POST install/recovery-test?disk=nvme0n1 <$T/b"); s1=$(cat $T/stdin.crypt-test-recovery); o2=$(t "POST install/recovery-test?disk=sdb <$T/b")
js k "$PW"; o3=$(t "POST install/recovery-test?disk=sdb <$T/b"); js k "$RK"; o4=$(t "POST install/recovery-test?disk=../sdb <$T/b"); o5=$(t "POST install/recovery-test <$T/b")
ok "5. install/recovery-test: partition 3 of the disk named (nvme0n1p3, sdb3), the key on standard input only; a wrong key 403; a disk that is not one, or none: 400, the helper not asked" "$(has "$o1" '200')$(has "$o2" '200')$(has "$o3" '403')$(has "$o4" '400')$(has "$o5" '400')$(grep -qx 'ARGS crypt-test-recovery nvme0n1p3|leak=' $T/calls && grep -qx 'ARGS crypt-test-recovery sdb3|leak=' $T/calls && [ "$(grep -c crypt-test-recovery $T/calls)" = 3 ] && echo 1 || echo 0)$([ "$s1" = "$RK|" ] && echo 1 || echo 0)$(grep -q "$RK\|$PW" $T/calls /persist/var/log/health.log && echo 0 || echo 1)" "$o1 / $o2 / $o3 / $o4 / $o5 / $(cat $T/calls)"
o1=$(t "GET crypt/status"); echo /dev/nvme0n1p3 > /etc/rudolf/persist-raw; echo /dev/mapper/rudolfdata > /etc/rudolf/persist; o2=$(t "GET crypt/status")
echo '/dev/x;y' > /etc/rudolf/persist-raw; o3=$(t "GET crypt/status"); rm -f /etc/rudolf/persist-raw /etc/rudolf/persist
ok "6. crypt/status (a GET): not encrypted with no persist-raw; encrypted, its partition named, with one; a name that is not one taken as none" "$(has "$o1" '"encrypted":false')$(has "$o2" '"encrypted":true,"part":"nvme0n1p3"')$(has "$o3" '"encrypted":false')" "$o1 / $o2 / $o3"
: > $T/calls; js k "$RK"; o1=$(t "POST crypt/test-recovery <$T/b"); js k nope; o2=$(t "POST crypt/test-recovery <$T/b")
ok "7. Check the recovery key (crypt/test-recovery): the helper's crypt-test-recovery with no partition (the running system's), the key on standard input; a wrong one 403" "$(has "$o1" '200')$(has "$o2" '403')$(grep -qx 'ARGS crypt-test-recovery|leak=' $T/calls && echo 1 || echo 0)" "$o1 / $o2 / $(cat $T/calls)"
: > $T/calls; js k "$OLD" new "$NEW"; o1=$(t "POST crypt/passphrase <$T/b"); s1=$(cat $T/stdin.crypt-passphrase)
js k nope new "$NEW"; o2=$(t "POST crypt/passphrase <$T/b"); js k "$OLD" new short; o3=$(t "POST crypt/passphrase <$T/b"); js k "$OLD"; o4=$(t "POST crypt/passphrase <$T/b")
ok "8. Change the passphrase (crypt/passphrase): the current key and the new one on two lines of standard input, never arguments; a wrong current key 403; a new one under 8 characters, or none: 400, the helper not asked" "$(has "$o1" '200')$(has "$o1" changed)$([ "$s1" = "$OLD|$NEW" ] && echo 1 || echo 0)$(has "$o2" '403')$(has "$o3" '400')$(has "$o4" '400')$([ "$(grep -c crypt-passphrase $T/calls)" = 2 ] && echo 1 || echo 0)$(grep -q "$OLD\|$NEW" $T/calls /persist/var/log/health.log && echo 0 || echo 1)$(grep -q 'passphrase of Rudolf OS.s encrypted partition was changed' /persist/var/log/health.log && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $(cat $T/calls)"
rm -f /persist/etc/rudolf-fresh; : > $T/calls; js k "$OLD" new "$NEW"; o1=$(t "POST crypt/passphrase <$T/b"); G=$(grant crypt/passphrase); o2=$(t "POST crypt/passphrase <$T/b !$G")
o3=$(t "POST install?disk=sdb&confirm=sdb&encrypt=1 <$T/b"); o4=$(t "POST crypt/test-recovery <$T/b"); o5=$(t "POST install/recovery-key <$T/e")
ok "9. with the fresh confirmation on: Change the passphrase and an encrypted install refused without an administrator's permission, done with one; Check the recovery key and the key's page are not on the list" "$(has "$o1" '"fresh":"crypt/passphrase"')$(has "$o2" '200')$(has "$o3" '"fresh":"install"')$([ "$(has "$o4" '"fresh"')$(has "$o5" '"fresh"')" = 00 ] && echo 1 || echo 0)$([ "$(grep -c crypt-passphrase $T/calls)" = 1 ] && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $o5"

# ---- 2. the drives helper
mkdir -p $T/h/sys/block/sdb $T/h/lib $T/h/run $T/h/root $T/h/media $T/h/accounts
printf '#!/bin/sh\necho "inst $*|uid=$(id -u)|leak=$LEAKME" >> %s/hcalls\nIFS= read -r L; echo "stdin=$L" >> %s/hcalls\n' $T $T > $T/h/lib/install.sh; chmod 755 $T/h/lib/install.sh
cat > $T/h/rr.conf <<X
RR_TEST_SYS=$T/h/sys
RR_TEST_LIB=$T/h/lib
RR_TEST_MEDIA=$T/h/media
RR_TEST_RUN=$T/h/run
RR_TEST_HEALTH=$T/h/health.log
RR_TEST_DIR=$T/h/root
RR_TEST_HOMEROOT=$T/h/accounts
X
gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/h/rr.conf\"" -o $T/drives $SYS/rudolf-drives.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (helper)"; exit 1; }
printf '#!/bin/sh\necho "dh $*|leak=$LEAKME" >> %s/hcalls\nIFS= read -r L; echo "stdin=$L" >> %s/hcalls\nexit 3\n' $T $T > $T/h/root/drives-home; chmod 755 $T/h/root/drives-home
DR() { : > $T/hcalls; printf '%s\n' "$2" | env LEAKME=x $T/drives $1 > $T/out 2>&1; echo $?; }
r=$(DR "install-encrypt sdb" "$PW"); c=$(cat $T/hcalls)
ok "10. drives install-encrypt DISK: install.sh --encrypt /dev/DISK, as root, the passphrase on its standard input, nothing of the caller's environment; said in the health log without it" "$([ $r = 0 ] && [ "$c" = "$(printf 'inst --encrypt /dev/sdb|uid=0|leak=\nstdin=%s' "$PW")" ] && grep -q 'Install (encrypted): /dev/sdb is being written' $T/h/health.log && ! grep -q "$PW" $T/h/health.log && echo 1)" "$r $c"
r1=$(DR "crypt-test-recovery" "$RK"); c1=$(cat $T/hcalls); r2=$(DR "crypt-test-recovery sdb3" "$RK"); c2=$(cat $T/hcalls); r3=$(DR "crypt-recovery-show" ""); c3=$(cat $T/hcalls); r4=$(DR "crypt-passphrase" "$OLD"); c4=$(cat $T/hcalls)
ok "11. drives crypt-test-recovery [PART], crypt-recovery-show, crypt-passphrase: drives-home's own mode, the key on its standard input, its status passed back" "$([ "$r1 $r2 $r3 $r4" = "3 3 3 3" ] && [ "$c1" = "$(printf 'dh crypt-test-recovery|leak=\nstdin=%s' "$RK")" ] && [ "$c2" = "$(printf 'dh crypt-test-recovery sdb3|leak=\nstdin=%s' "$RK")" ] && echo "$c3" | grep -qx 'dh crypt-recovery-show|leak=' && echo "$c4" | grep -qx 'dh crypt-passphrase|leak=' && echo 1)" "$r1 $r2 $r3 $r4 / $c1 / $c2 / $c3 / $c4"
o=; for a in "crypt-passphrase sdb3" "crypt-recovery-show x" "crypt-test-recovery sd;b3" "crypt-test-recovery sdb3 x" "crypt-test-recovery ../sdb3" "crypt-make sdb3" "crypt-resize" "crypt-open-new sdb3" "install-encrypt sdb3"; do r=$(DR "$a" "$PW"); o="$o $r$( [ -s $T/hcalls ] && echo C)"; done
ok "12. refused, nothing started: arguments these modes do not take, a partition name that is not one, the writing modes rudolfd never asks for (crypt-make, crypt-resize, crypt-open-new: the installer's own), install-encrypt on a partition" "$([ "$(echo $o)" = "2 2 2 2 2 2 2 2 2" ] && echo 1)" "$o"
o=$(sed -n '/install-encrypt.*--encrypt/p' $SYS/rudolf-drives.c)
ok "13. the passphrase is never one of install.sh's arguments: the helper's install-encrypt passes --encrypt, the disk and the image only" "$(echo "$o" | grep -q 'char \*s\[\] = { "--encrypt", d, \*img ? img : NULL, NULL }' && echo 1)" "$o"

# ---- 3. the running system's readers: the drive from persist-raw, /etc/rudolf/persist being the mapping
echo /dev/mapper/rudolfdata > /etc/rudolf/persist; echo /dev/nvme0n1p3 > /etc/rudolf/persist-raw; echo /dev/nvme0n1p1 > /etc/rudolf/media
o1=$(sh -c "BF_LIB=1 BF_NOHEALTH=1; . $LIB/bootfiles.sh; mount -t tmpfs none /persist; sys_disk; umount /persist"); rm /etc/rudolf/persist-raw; echo /dev/sda3 > /etc/rudolf/persist
o2=$(sh -c "BF_LIB=1 BF_NOHEALTH=1; . $LIB/bootfiles.sh; mount -t tmpfs none /persist; sys_disk; umount /persist")
ok "14. bootfiles.sh: the drive Rudolf OS keeps its files on is persist-raw's (nvme0n1) on an encrypted drive, persist's (sda) as before otherwise" "$([ "$o1" = /dev/nvme0n1 ] && [ "$o2" = /dev/sda ] && echo 1)" "$o1 / $o2"
F2=$(awk '/^per_raw\(\)/{print}' $LIB/espcheck)
o1=$(sh -c "$F2; echo /dev/mapper/rudolfdata > /etc/rudolf/persist; echo /dev/vda3 > /etc/rudolf/persist-raw; per_raw; rm /etc/rudolf/persist-raw; per_raw")
ok "15. espcheck: per_raw is persist-raw when there is one (the encrypted drive's partition), else persist; its two readers use it" "$([ "$(echo $o1)" = "/dev/vda3 /dev/mapper/rudolfdata" ] && [ "$(grep -c '\$(per_raw)' $LIB/espcheck)" = 2 ] && ! grep -q 'cat /etc/rudolf/persist 2' $LIB/espcheck && echo 1)" "$o1 / $F2"
truncate -s 64M $T/dk.img; echo /dev/mapper/rudolfdata > /etc/rudolf/persist; echo "${T}/dk.img3" > /etc/rudolf/persist-raw
o=$(env BESIDE_MEDIA=/dev/sr0 BESIDE_ETC=/etc/rudolf sh $LIB/besiderm.sh $T/dk.img --yes 2>&1; echo "rc=$?")
ok "16. besiderm.sh (Remove Rudolf OS): the drive whose encrypted RUDOLFDATA is in use (persist-raw) refused (3), nothing changed; a partition opened as an encrypted one (its holders) counted as in use" "$(echo "$o" | grep -q 'rc=3' && echo "$o" | grep -q 'Rudolf OS is running from' && grep -q '/holders 2>/dev/null' $LIB/besiderm.sh && echo 1)" "$o"
o=$(sed -n '/persist-raw/,+3p' $SYS/rudolfd.c | head -6)
ok "17. rudolfd's firmware entry (boot_entry_run) and rudolf-update's \"is this the computer's own drive\" take persist-raw first; Format's rule refuses persist-raw's drive too" "$(echo "$o" | grep -q 'slurp("/etc/rudolf/persist-raw"' && grep -q '"/etc/rudolf/persist-raw"' $SYS/rudolf-update.c && grep -q '%s/persist-raw' $SYS/rudolf-fmtcheck.h && echo 1)" "$o"

# ---- 4. the TPM with a PIN (1.6.4 Part 4, item 5)
echo off > /persist/etc/rudolf-fresh; rm -f /etc/rudolf/persist-raw; : > $T/calls; o1=$(t "GET crypt/status")
echo /dev/nvme0n1p3 > /etc/rudolf/persist-raw; o2=$(t "GET crypt/status"); c2=$(cat $T/calls)
echo '{"chip":true,"pin":true,"state":"changed","left":31}' > $T/tpmstate; o3=$(t "GET crypt/status")
echo '{"chip":true,"pin":true,"state":"unbound","left":3}' > $T/tpmstate; o6=$(t "GET crypt/status")
echo '{"chip":true,"pin":true,"state":"ok","left":3},"x":"<b>"' > $T/tpmstate; o4=$(t "GET crypt/status"); rm -f $T/tpmstate; echo 5 > $T/tpmrc; o5=$(t "GET crypt/status"); rm -f $T/tpmrc
ok "18. crypt/status with the TPM's state: null when not encrypted (the helper not asked); the helper's crypt-tpm-status as it is (none; changed, 31 tries left; unbound, 1.6.5); anything else it says, or a failure, null" "$(has "$o1" '"tpm":null')$([ "$(echo "$c2" | grep -c crypt-tpm-status)" = 1 ] && echo 1 || echo 0)$(has "$o2" '"tpm":{"chip":true,"pin":false,"state":"none","left":-1}}')$(has "$o3" '"tpm":{"chip":true,"pin":true,"state":"changed","left":31}}')$(has "$o6" '"tpm":{"chip":true,"pin":true,"state":"unbound","left":3}}' | tr 0 x | sed 's/^1$//')$(has "$o4" '"tpm":null}')$(has "$o5" '"tpm":null}')$(has "$o4" '<b>' | tr 1 0 | sed 's/^0$/1/')" "$o1 / $o2 / $o3 / $o4 / $o5 / $c2"
: > $T/calls; js k "$OLD" pin 4711235; o1=$(t "POST crypt/tpm-pin <$T/b"); s1=$(cat $T/stdin.crypt-tpm-pin)
js k nope pin 4711235; o2=$(t "POST crypt/tpm-pin <$T/b"); n=0; for p in 12345 1234567890123 12a4567 ''; do js k "$OLD" pin "$p"; o=$(t "POST crypt/tpm-pin <$T/b"); case $o in *400*) n=$((n+1));; esac; done
js k "$OLD"; o3=$(t "POST crypt/tpm-off <$T/b"); s3=$(cat $T/stdin.crypt-tpm-off); js k nope; o4=$(t "POST crypt/tpm-off <$T/b"); o5=$(t "POST crypt/tpm-off <$T/e")
ok "19. crypt/tpm-pin: the current key and the PIN on two lines of the helper's standard input, never arguments; a wrong key 403; a PIN that is not 6 to 12 digits, or none, 400 before the helper is asked; crypt/tpm-off with the key alone, 403 wrong, 400 none; neither key nor PIN in the calls or the health log" "$(has "$o1" '200')$(has "$o1" '"set"')$([ "$s1" = "$OLD|4711235" ] && echo 1 || echo 0)$(has "$o2" '403')$([ $n = 4 ] && echo 1 || echo 0)$(has "$o3" '200')$([ "$s3" = "$OLD|" ] && echo 1 || echo 0)$(has "$o4" '403')$(has "$o5" '400')$([ "$(grep -c 'crypt-tpm-pin' $T/calls) $(grep -c 'crypt-tpm-off' $T/calls)" = "2 2" ] && echo 1 || echo 0)$(grep -q "$OLD\|4711235" $T/calls /persist/var/log/health.log && echo 0 || echo 1)$(grep -q 'TPM with a PIN for Rudolf OS.s encrypted partition was set' /persist/var/log/health.log && echo 1 || echo 0)" "$o1 / $o2 / $n / $o3 / $o4 / $o5 / $(cat $T/calls)"
rm -f /persist/etc/rudolf-fresh; : > $T/calls; js k "$OLD" pin 4711235; o1=$(t "POST crypt/tpm-pin <$T/b"); js k "$OLD"; o2=$(t "POST crypt/tpm-off <$T/b"); o3=$(t "GET crypt/status")
G=$(grant crypt/tpm-pin); js k "$OLD" pin 4711235; o4=$(t "POST crypt/tpm-pin <$T/b !$G")
ok "20. with the fresh confirmation on: crypt/tpm-pin and crypt/tpm-off refused without an administrator's permission (the helper not asked), done with one; crypt/status is not on the list" "$(has "$o1" '"fresh":"crypt/tpm-pin"')$(has "$o2" '"fresh":"crypt/tpm-off"')$(has "$o3" '"fresh"' | tr 01 10)$(has "$o4" '200')$([ "$(grep -c 'crypt-tpm-pin\|crypt-tpm-off' $T/calls)" = 1 ] && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $(cat $T/calls)"
r1=$(DR "crypt-tpm-pin" "$OLD"); c1=$(cat $T/hcalls); r2=$(DR "crypt-tpm-off" "$OLD"); c2=$(cat $T/hcalls); r3=$(DR "crypt-tpm-status" ""); c3=$(cat $T/hcalls); r4=$(DR "crypt-tpm-pin sdb3" "$OLD"); r5=$(DR "crypt-tpm-status x" "")
ok "21. drives crypt-tpm-pin, crypt-tpm-off, crypt-tpm-status: drives-home's own modes, the key on its standard input, its status passed back; with an argument refused (2), nothing started" "$([ "$r1 $r2 $r3 $r4 $r5" = "3 3 3 2 2" ] && [ "$c1" = "$(printf 'dh crypt-tpm-pin|leak=\nstdin=%s' "$OLD")" ] && echo "$c2" | grep -qx 'dh crypt-tpm-off|leak=' && echo "$c3" | grep -qx 'dh crypt-tpm-status|leak=' && echo 1)" "$r1 $r2 $r3 $r4 $r5 / $c1 / $c2 / $c3"
echo "$((N-F))/$N passed"; [ $F = 0 ]
