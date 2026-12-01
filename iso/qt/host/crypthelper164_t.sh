#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): the one encryption helper (drives-home crypt-open, crypt-close;
# iso/sys/rudolfd-crypt.inc), built for the host with -DRR_TEST on a stand-in /dev and /sys: no device mapper here, so the
# key is checked by cryptsetup and no mapping is made (RR_TEST_CRYPT_CHECKONLY; the mappings themselves: bring62_q.py in QEMU).
#   - what is refused, before cryptsetup is ever started: a name that is not a partition's, Rudolf OS's own partitions (by
#     their GPT names), a volume that is not encrypted, one that is mounted, one something else holds, no key;
#   - BitLocker (cryptsetup's own test image, BITLK_IMAGES) and a LUKS2 volume made here: the right key opens, a wrong one is
#     "That key does not open it." (3); a LUKS passphrase is never rewritten as a recovery key;
#   - the key: never in an argument or the environment of anything started (strace), never in what the helper says or its
#     error output; cryptsetup started with PATH, DM_DISABLE_UDEV and LC_ALL only, read-only;
#   - crypt-close: only rbl-PART, from a checked name.
# Needs root, gcc, cryptsetup; strace for case 6.   sh crypthelper164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc cryptsetup python3; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/cr164.XXXXXX); chmod 755 $T; trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
mkdir -p $T/dev/mapper $T/sys/class/block
printf 'RR_TEST_DEV=%s\nRR_TEST_SYS=%s\nRR_TEST_CRYPT_CHECKONLY=1\nRR_TEST_CRYPTSETUP=%s\n' $T/dev $T/sys $T/cs > $T/rr.conf
gcc -O2 -Wall -Wno-format-truncation -Wno-misleading-indentation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/dh $SYS/rudolf-drives-home.c -lz || { echo "FAIL build"; exit 1; }
# cryptsetup, through a stand-in that writes down how it was started (its arguments, its environment), then runs the real one
CS=$(command -v cryptsetup); printf '#!/bin/sh\n{ echo "ARGS $*"; env | sort | sed "s/^/ENV /"; } >> %s/cs.calls\nexec %s "$@"\n' $T $CS > $T/cs; chmod 755 $T/cs
part() { mkdir -p $T/sys/class/block/$1; ln -sf "$2" $T/dev/$1; [ -n "$3" ] && printf 'DEVTYPE=partition\nPARTNAME=%s\n' "$3" > $T/sys/class/block/$1/uevent; return 0; }
O() { : > $T/cs.calls; printf '%s\n' "$2" | $T/dh crypt-open "$1" > $T/out 2> $T/err; echo $?; }
# the volumes: a LUKS2 one made here (its passphrase 48 digits, as a recovery key would be), a plain one, BitLocker's test image
LP=111111222222333333444444555555666666777777888888
truncate -s 40M $T/luks.img; printf '%s' "$LP" | cryptsetup luksFormat -q --type luks2 --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --key-file=- $T/luks.img >/dev/null 2>&1 || echo "NOTE the LUKS2 volume could not be made"
truncate -s 4M $T/plain.img
part sdx1 $T/luks.img; part sdx2 $T/plain.img
part sdx5 $T/luks.img RUDOLFBOOT; part sdx6 $T/luks.img RUDOLFMEDIA; part sdx7 $T/luks.img RUDOLFDATA
part sdx8 $T/luks.img; part sdx9 $T/luks.img
# sdx8 "mounted": its major:minor that of the file system this test runs on; sdx9 held by another system's mapping
python3 -I -c "import os,sys; d=os.stat('/'); open(sys.argv[1],'w').write('%d:%d\n'%(os.major(d.st_dev),os.minor(d.st_dev)))" $T/sys/class/block/sdx8/dev
mkdir -p $T/sys/class/block/sdx9/holders/dm-7 $T/sys/class/block/dm-7/dm; echo luks-other > $T/sys/class/block/dm-7/dm/name

o=; for p in "sdx1/x" "../sdx1" "SDX1" "sdz1" ""; do o="$o $(O "$p" "$LP")"; done
ok "1. a name that is not a partition's, or one the kernel does not have: refused (2), cryptsetup never started" "$([ "$(echo $o)" = "2 2 2 2 2" ] && [ ! -s $T/cs.calls ] && echo 1)" "$o $(cat $T/cs.calls)"
o=; for p in sdx5 sdx6 sdx7; do o="$o $(O $p "$LP")"; grep -q "Rudolf OS's own partition" $T/out || o="$o!"; done
ok "2. Rudolf OS's own partitions (RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA, by their GPT names): refused, never opened here" "$([ "$(echo $o)" = "2 2 2" ] && [ ! -s $T/cs.calls ] && echo 1)" "$o"
r1=$(O sdx2 "$LP"); m1=$(cat $T/out); r2=$(O sdx8 "$LP"); m2=$(cat $T/out); r3=$(O sdx9 "$LP"); m3=$(cat $T/out); r4=$(O sdx1 ""); m4=$(cat $T/out)
ok "3. a volume that is not encrypted, one that is mounted, one something else holds, no key: refused, cryptsetup never started" "$([ "$r1 $r2 $r3 $r4" = "2 2 2 2" ] && echo "$m1" | grep -q 'not locked' && echo "$m2" | grep -q 'in use' && echo "$m3" | grep -q 'in use' && [ "$m4" = "No key." ] && [ ! -s $T/cs.calls ] && echo 1)" "$r1 $r2 $r3 $r4 / $m1 / $m2 / $m3 / $m4"
r1=$(O sdx1 "$LP"); m1=$(cat $T/out); c1=$(cat $T/cs.calls); r2=$(O sdx1 "$(echo $LP | sed 's/\(......\)/\1-/g; s/-$//')"); r3=$(O sdx1 "not it"); m3=$(cat $T/out)
ok "4. LUKS2: its passphrase opens it (read-only, --test-passphrase, the key on standard input); a wrong one: \"That key does not open it.\" (3); 48 digits never rewritten as BitLocker's recovery key" "$([ "$r1 $r2 $r3" = "0 3 3" ] && [ "$m1" = "opened (read-only)" ] && [ "$m3" = "That key does not open it." ] && echo "$c1" | grep -q '^ARGS open --type luks --readonly --test-passphrase --key-file=- ' && echo 1)" "$r1 $r2 $r3 / $m1 / $c1"
E=$(grep '^ENV ' $T/cs.calls | sed 's/^ENV //' | cut -d= -f1 | tr '\n' ' ')
ok "5. cryptsetup's environment: PATH, DM_DISABLE_UDEV and LC_ALL only (plus what its stand-in's shell adds), nothing of the caller's" "$(for v in $E; do case $v in PATH|DM_DISABLE_UDEV|LC_ALL|PWD|SHLVL|_|OLDPWD) ;; *) echo "$v"; esac; done | grep -q . || echo 1)" "$E"
if command -v strace >/dev/null; then
	: > $T/cs.calls; printf '%s\n' "$LP" | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st $T/dh crypt-open sdx1 > $T/out 2> $T/err
	ok "6. the key never in an argument or the environment of anything started (strace, every execve), nor in what the helper says or its error output" "$(grep -q execve $T/st && ! grep -q "$LP" $T/st && ! grep -q "$LP" $T/out $T/err $T/cs.calls && ! grep -q LEAKME $T/cs.calls && echo 1)" "$(grep -c execve $T/st) $(grep "$LP" $T/st | head -2)"
else echo "NOTE strace missing: case 6 not run"; fi
if [ -n "${BITLK_IMAGES:-}" ] && [ -f "$BITLK_IMAGES/bitlk-aes-xts-128.img" ]; then
	part sdy1 "$BITLK_IMAGES/bitlk-aes-xts-128.img"
	r1=$(O sdy1 '235818 357951 253979 013365 241120 245575 342914 591910'); c1=$(cat $T/cs.calls); r2=$(O sdy1 '111111-222222-333333-444444-555555-666666-777777-888888'); r3=$(O sdy1 'not the password')
	ok "7. BitLocker (cryptsetup's test image): its recovery key, typed with spaces, opens it, as BitLocker writes it; a wrong recovery key and a wrong password: 3" "$([ "$r1 $r2 $r3" = "0 3 3" ] && echo "$c1" | grep -q '^ARGS open --type bitlk --readonly --test-passphrase --key-file=- ' && echo 1)" "$r1 $r2 $r3 $c1"
else echo "NOTE BitLocker not tested here (BITLK_IMAGES missing)"; fi
: > $T/cs.calls; r1=$($T/dh crypt-close sdx1 2>/dev/null; echo " $?"); r2=$($T/dh crypt-close "../x" 2>/dev/null; echo " $?")
: > $T/dev/mapper/rbl-sdx1; r3=$($T/dh crypt-close sdx1 2>/dev/null; echo " $?"); c3=$(cat $T/cs.calls)
ok "8. crypt-close: nothing open is nothing done; a name that is not one refused; it closes rbl-PART only, made from the checked name" "$([ "$(echo $r1)" = "not open 0" ] && [ "$(echo $r2)" = "No such partition: ../x 2" ] && echo "$c3" | grep -q '^ARGS close rbl-sdx1$' && echo 1)" "$r1 / $r2 / $r3 / $c3"
ok "9. Bring your files' unlock is the helper's: bringfiles.sh hands the key over as it came (exec, never reading it), and closes through it" "$(B=$SYS/root/usr/lib/rudolf/bringfiles.sh; grep -q 'exec "\$CRYPT" crypt-open "\$P"' $B && grep -q '"\$CRYPT" crypt-close "\$P"' $B && ! grep -q 'read -r K' $B && ! grep -v '^[[:space:]]*#' $B | grep -q 'cryptsetup ' && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
