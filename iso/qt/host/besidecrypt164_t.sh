#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, items 1 and 3): growing an encrypted RUDOLFDATA, and encryption beside another system --
# the requests, the drives helper and the scripts' refusals (the real thing, on a device mapper: besidecrypt164_q.sh).
#   1. rudolfd (through api() itself, fixtures/freshapi.c, with a stand-in drives helper that says how it was called and what
#      reached its standard input): install/beside?…&encrypt=1 (the passphrase only on the job's standard input, beside the
#      administrator's name and password; too short, not one line or none refused before anything starts; encrypt=1 never for
#      Remove); install/grow with "k" when /etc/rudolf/persist-raw says RUDOLFDATA is encrypted (none: 400), and as before when
#      it is not (the body's "k" never passed on); install/recovery-test?disk=D&part=N (partition N, 1 to 128);
#   2. the drives helper (rudolf-drives.c, -DRR_TEST): beside-install-encrypt DISK [GB] runs install.sh beside --encrypt with
#      the caller's standard input; grow-apply hands its standard input to grow.sh;
#   3. grow.sh on an encrypted RUDOLFDATA (a drive's image, the encryption helper stood in for): the plan says so; apply with no
#      key (2), a wrong key (3: the helper asked once, before anything is written), no partition known or no helper (6) changes
#      nothing; with the key the helper proves it first, then the table is grown; the key only ever on the helper's standard
#      input, never its arguments;
#   4. besideinst.sh --encrypt: a short passphrase, or no encryption tools, refused before anything (2).
# Needs root (a private mount namespace for /run, /persist and /etc/rudolf), gcc, python3 and node.   sh besidecrypt164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc node unshare python3 cryptsetup; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
[ -z "$BC164_INNER" ] && exec env BC164_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; LIB=$SYS/root/usr/lib/rudolf; T=$(mktemp -d /tmp/bc164.XXXXXX); chmod 755 $T
mkdir -p /etc/rudolf; mount -t tmpfs none /run; mkdir -p /run/rudolf /persist/etc; mount -t tmpfs none /persist; mkdir -p /persist/etc; mount -t tmpfs none /etc/rudolf
touch /run/rudolf/persistent
trap 'umount /persist /etc/rudolf 2>/dev/null; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }

# ---- 1. rudolfd's requests
PW='correct horse battery'; RK=123456-234567-345678-456789-567890-678901-789012-890123
mkdir -p $T/root
cat > $T/root/drives <<X
#!/bin/sh
echo "ARGS \$*|leak=\$LEAKME" >> $T/calls
IFS= read -r L1; IFS= read -r L2; printf '%s|%s\n' "\$L1" "\$L2" > $T/stdin.\$1
case \$1 in
crypt-test-recovery) [ "\$L1" = "$RK" ] && { echo "The recovery key opens it."; exit 0; }; echo "That is not the recovery key."; exit 3;;
esac
echo "other"; exit 0
X
chmod 755 $T/root/drives; : > $T/calls
gcc -O2 -w -DFRESH_TTL=60 -DRD_ROOT_DIR="\"$T/root\"" -DRPK_BIN="\"$T/root/drives\"" -DRU_BIN="\"$T/root/drives\"" -o $T/t $HERE/fixtures/freshapi.c -lz 2>$T/cc || { cat $T/cc | tail -5; echo "FAIL build"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
APW=$(node -e "console.log(require('$T/keys.json').Ann.pw)")
t() { env LEAKME=x $T/t $T/ls.json "$@"; }
js() { node -e 'const o={}; for (let i = 1; i < process.argv.length; i += 2) o[process.argv[i]] = process.argv[i + 1]; process.stdout.write(JSON.stringify(o))' "$@" > $T/b; }
jobwait() { i=0; while [ ! -e /run/rudolf/job.status ] && [ $i -lt 50 ]; do timeout 0.1 tail -f /dev/null; i=$((i + 1)); done; }
logs() { cat $T/calls /run/rudolf/job.log /persist/var/log/health.log 2>/dev/null; }
: > $T/e
echo off > /persist/etc/rudolf-fresh   # (the fresh confirmation itself: fresh164_t.sh)

js n Ann p "$APW" k "$PW"; rm -f /run/rudolf/job.*; o=$(t "POST install/beside?disk=sdb&confirm=sdb&size=5&encrypt=1 <$T/b"); jobwait
ok "1. Install beside, encrypted: 200; the job is beside-install-encrypt sdb 5, the passphrase only on its standard input, in no argument, environment, job log or health log" "$(has "$o" '200')$(has "$o" installing)$(grep -qx 'ARGS beside-install-encrypt sdb 5|leak=' $T/calls && echo 1 || echo 0)$([ "$(cat $T/stdin.beside-install-encrypt)" = "$PW|" ] && echo 1 || echo 0)$(logs | grep -q "$PW" && echo 0 || echo 1)$([ "$(cat /run/rudolf/job.name)" = install ] && echo 1 || echo 0)$(grep -q 'Install beside the other systems, RUDOLFDATA encrypted, on sdb asked by Ann' /persist/var/log/health.log && echo 1 || echo 0)" "$o / $(cat $T/calls) / $(cat $T/stdin.beside-install-encrypt 2>&1)"
: > $T/calls; rm -f /run/rudolf/job.*
js n Ann p "$APW" k short; o1=$(t "POST install/beside?disk=sdb&confirm=sdb&encrypt=1 <$T/b")
printf '{"n":"Ann","p":"%s","k":"two\\nlines here"}' "$APW" > $T/b; o2=$(t "POST install/beside?disk=sdb&confirm=sdb&encrypt=1 <$T/b")
js n Ann p "$APW"; o3=$(t "POST install/beside?disk=sdb&confirm=sdb&encrypt=1 <$T/b")
js n Ann p "$APW" k "$PW"; o4=$(t "POST install/beside-remove?disk=sdb&confirm=sdb&encrypt=1 <$T/b"); o5=$(t "POST install/beside?disk=sdb&confirm=sdb&encrypt=yes <$T/b")
js n Ann p wrong k "$PW"; o6=$(t "POST install/beside?disk=sdb&confirm=sdb&encrypt=1 <$T/b")
ok "2. refused before anything starts: a passphrase under 8 characters, one of two lines, none; encrypt=1 for Remove, encrypt= not 1; a wrong administrator's password" "$(has "$o1" '400')$(has "$o1" 'too short')$(has "$o2" '400')$(has "$o3" '400')$(has "$o4" '400')$(has "$o5" '400')$(has "$o6" '403')$([ ! -s $T/calls ] && [ ! -e /run/rudolf/job.name ] && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $o5 / $o6 / $(cat $T/calls)"
js n Ann p "$APW" k "$PW"; o=$(t "POST install/beside?disk=sdb&confirm=sdb <$T/b"); jobwait
ok "3. Install beside without encrypt=1: as before (beside-install), the body's \"k\" passed to nothing" "$(has "$o" '200')$(grep -qx 'ARGS beside-install sdb|leak=' $T/calls && echo 1 || echo 0)$([ "$(cat $T/stdin.beside-install)" = "|" ] && echo 1 || echo 0)" "$o / $(cat $T/calls)"
: > $T/calls; rm -f /run/rudolf/job.*
echo /dev/mapper/rudolfdata > /etc/rudolf/persist; echo /dev/nvme0n1p7 > /etc/rudolf/persist-raw
js n Ann p "$APW"; o1=$(t "POST install/grow?size=max <$T/b")
js n Ann p "$APW" k "$PW"; o2=$(t "POST install/grow?size=2 <$T/b"); jobwait
ok "4. Make Rudolf OS larger, encrypted (persist-raw): no key 400, nothing started; with the key, the job grow-apply 2 and the key only on its standard input" "$(has "$o1" '400')$(has "$o1" 'encrypted')$(has "$o2" '200')$(has "$o2" growing)$(grep -qx 'ARGS grow-apply 2|leak=' $T/calls && [ "$(grep -c ARGS $T/calls)" = 1 ] && echo 1 || echo 0)$([ "$(cat $T/stdin.grow-apply)" = "$PW|" ] && echo 1 || echo 0)$(logs | grep -q "$PW" && echo 0 || echo 1)$([ "$(cat /run/rudolf/job.name)" = grow ] && echo 1 || echo 0)" "$o1 / $o2 / $(cat $T/calls)"
: > $T/calls; rm -f /run/rudolf/job.* /etc/rudolf/persist-raw; echo /dev/sda7 > /etc/rudolf/persist
o=$(t "POST install/grow?size=max <$T/b"); jobwait
ok "5. ...not encrypted: as before (grow-apply max), the body's \"k\" passed to nothing" "$(has "$o" '200')$(grep -qx 'ARGS grow-apply max|leak=' $T/calls && echo 1 || echo 0)$([ "$(cat $T/stdin.grow-apply)" = "|" ] && echo 1 || echo 0)" "$o / $(cat $T/calls)"
: > $T/calls; js k "$RK"
o1=$(t "POST install/recovery-test?disk=sdb&part=7 <$T/b"); o2=$(t "POST install/recovery-test?disk=nvme0n1&part=7 <$T/b"); o3=$(t "POST install/recovery-test?disk=sdb <$T/b")
o4=$(t "POST install/recovery-test?disk=sdb&part=0 <$T/b"); o5=$(t "POST install/recovery-test?disk=sdb&part=129 <$T/b"); o6=$(t "POST install/recovery-test?disk=sdb&part=7x <$T/b"); o7=$(t "POST install/recovery-test?disk=sdb&part=0007 <$T/b")
ok "6. install/recovery-test: part=N names partition N of the disk (sdb7, nvme0n1p7), none partition 3 as before; 0, over 128, not a number: 400, the helper not asked" "$(has "$o1" '200')$(has "$o2" '200')$(has "$o3" '200')$(has "$o4" '400')$(has "$o5" '400')$(has "$o6" '400')$(has "$o7" '400')$(grep -qx 'ARGS crypt-test-recovery sdb7|leak=' $T/calls && grep -qx 'ARGS crypt-test-recovery nvme0n1p7|leak=' $T/calls && grep -qx 'ARGS crypt-test-recovery sdb3|leak=' $T/calls && [ "$(grep -c ARGS $T/calls)" = 3 ] && echo 1 || echo 0)" "$o1 / $o2 / $o3 / $o4 / $o5 / $o6 / $o7 / $(cat $T/calls)"

# ---- 2. the drives helper
mkdir -p $T/h/sys/block/sdb $T/h/lib $T/h/run $T/h/root $T/h/media $T/h/accounts
for s in install.sh grow.sh; do printf '#!/bin/sh\necho "%s $*|uid=$(id -u)|leak=$LEAKME" >> %s/hcalls\nIFS= read -r L; echo "stdin=$L" >> %s/hcalls\n' $s $T $T > $T/h/lib/$s; chmod 755 $T/h/lib/$s; done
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
DR() { : > $T/hcalls; printf '%s\n' "$2" | env LEAKME=x $T/drives $1 > $T/out 2>&1; echo $?; }
r1=$(DR "beside-install-encrypt sdb" "$PW"); c1=$(cat $T/hcalls); r2=$(DR "beside-install-encrypt sdb 5" "$PW"); c2=$(cat $T/hcalls)
r3=$(DR "beside-install-encrypt sdb 0" "$PW"); r4=$(DR "beside-install-encrypt sdb1" "$PW"); r5=$(DR "beside-install-encrypt sdb 5 6" "$PW")
ok "7. drives beside-install-encrypt DISK [GB]: install.sh beside --encrypt /dev/DISK [--size GB], as root, the passphrase on its standard input, nothing of the caller's environment; a size or a disk that is not one refused, nothing started" "$([ "$r1 $r2" = "0 0" ] && [ "$c1" = "$(printf 'install.sh beside --encrypt /dev/sdb|uid=0|leak=\nstdin=%s' "$PW")" ] && [ "$c2" = "$(printf 'install.sh beside --encrypt /dev/sdb --size 5|uid=0|leak=\nstdin=%s' "$PW")" ] && [ "$r3$r4$r5" = 222 ] && grep -q 'Install beside (RUDOLFDATA encrypted): /dev/sdb' $T/h/health.log && ! grep -q "$PW" $T/h/health.log && echo 1)" "$r1 $r2 $r3 $r4 $r5 / $c1 / $c2"
r=$(DR "grow-apply 3" "$PW"); c=$(cat $T/hcalls)
ok "8. drives grow-apply: grow.sh apply with the caller's standard input (the key, when encrypted), never in its arguments" "$([ $r = 0 ] && [ "$c" = "$(printf 'grow.sh apply 3|uid=0|leak=\nstdin=%s' "$PW")" ] && echo 1)" "$r / $c"

# ---- 3. grow.sh on an encrypted RUDOLFDATA, the helper stood in for (its own tests: cryptwrite164_t.sh, cryptwrite164_q.sh)
gcc -O2 -Wall -Werror -o $T/gptadd $SYS/rudolf-gptadd.c && gcc -O2 -Wall -Werror -o $T/gpt $SYS/rudolf-gpt.c || { echo "FAIL build (gpt)"; exit 1; }
python3 -I $HERE/fixtures/mkgpt.py $T/d.img 4096 esp:1:100:EFI_system_partition windows:117:300:Basic_data_partition esp:1500:32:RUDOLFBOOT linux:1532:16:RUDOLFMEDIA rudolfdata:1548:300:RUDOLFDATA
python3 -I -c "import sys,uuid;f=open(sys.argv[1],'rb');f.seek(1024+4*128+16);print(str(uuid.UUID(bytes_le=f.read(16))).upper())" $T/d.img > $T/rec
cat > $T/dh <<X
#!/bin/sh
echo "dh \$*" >> $T/dhcalls; IFS= read -r L; echo "stdin=\$L" >> $T/dhcalls
[ "\$1" = crypt-resize ] && [ "\$L" = "$PW" ] && { echo "resized 1"; exit 0; }
echo "That key does not open it."; exit 3
X
chmod 755 $T/dh
GE() { : > $T/dhcalls; env GROW_GPT=$T/gpt GROW_GPTADD=$T/gptadd GROW_GUID=$T/rec GROW_NOHEALTH=1 GROW_TESTIMG=$T/d.img GROW_PERSIST=/dev/mapper/rudolfdata GROW_RAW=/dev/loop9p5 GROW_CRYPT=$T/dh "$@" 2>&1; echo "rc=$?"; }
c0=$(cksum < $T/d.img)
o=$(GE sh $LIB/grow.sh plan </dev/null)
ok "9. grow.sh plan, encrypted: RUDOLFDATA (its partition, not its mapping) found on the drive's table, said to be encrypted, the key said to be asked for; the helper not asked" "$(echo "$o" | grep -q '^part 5 3170304 3784703 300$' && echo "$o" | grep -q 'partition 5 of .*, encrypted) is 300 MiB\|partition 5 of .*, encrypted) is 0.3 GB' && echo "$o" | grep -q 'passphrase or the recovery key is asked' && echo "$o" | grep -q 'rc=0$' && [ ! -s $T/dhcalls ] && echo 1)" "$o"
o1=$(GE sh $LIB/grow.sh apply 1 </dev/null); k1=$(cat $T/dhcalls)
o2=$(printf '%s\n' 'not it' | GE sh $LIB/grow.sh apply 1); k2=$(cat $T/dhcalls)
o3=$(printf '%s\n' "$PW" | GE env GROW_RAW= sh $LIB/grow.sh apply 1); o4=$(printf '%s\n' "$PW" | GE env GROW_CRYPT=$T/none sh $LIB/grow.sh apply 1)
ok "10. apply, encrypted: no key refused (2, the helper not asked); a wrong key refused (3: the helper asked once, crypt-resize, the key on its standard input); no partition known, or no helper: 6; the drive unchanged" "$(echo "$o1" | grep -q 'rc=2$' && [ -z "$k1" ] && echo "$o2" | grep -q 'rc=3$' && echo "$o2" | grep -q 'Nothing was changed' && [ "$k2" = "$(printf 'dh crypt-resize\nstdin=not it')" ] && echo "$o3" | grep -q 'rc=6$' && echo "$o4" | grep -q 'rc=6$' && [ "$(cksum < $T/d.img)" = "$c0" ] && echo 1)" "$o1 / $o2 / $k2 / $o3 / $o4"
o=$(printf '%s\n' "$PW" | GE env GROW_STOP=table sh $LIB/grow.sh apply 1); k=$(cat $T/dhcalls)
ok "11. apply with the key: the helper proves it (crypt-resize, before the table), then the table's entry is grown (1324 MiB); the key never in the helper's arguments, nor in grow.sh's output" "$(echo "$o" | grep -q 'rc=8$' && [ "$k" = "$(printf 'dh crypt-resize\nstdin=%s' "$PW")" ] && [ "$($T/gpt list $T/d.img 1 | awk '$1=="part" && $2==5{print ($4 - $3 + 1) / 2048}')" = 1324 ] && ! echo "$o" | grep -q "$PW" && echo 1)" "$o / $k"
o=$(sed -n '/^apply)/,/^finish)/p' $LIB/grow.sh)
ok "12. grow.sh hands the key to the helper with printf (a built-in, never a command's arguments), reads it before anything else, and has standard input /dev/null after" "$(printf '%s\n' "$o" | grep -q "IFS= read -r K || true; exec 0</dev/null" && [ "$(printf '%s\n' "$o" | grep -c "printf '%s\\\\n' \"\$K\" | \"\$CRYPT\" crypt-resize")" = 2 ] && [ "$(printf '%s\n' "$o" | grep -v "printf '%s" | grep -v '\[ -n "\$K" \]' | grep -c '"\$K"')" = 0 ] && echo 1)" "$(printf '%s\n' "$o" | grep -n 'K' | head -8)"

# ---- 4. besideinst.sh --encrypt's own refusals (the install itself: besidecrypt164_q.sh)
o1=$(printf '%s\n' short | sh $LIB/besideinst.sh --encrypt /dev/sdz 2>&1; echo "rc=$?")
o2=$(printf '%s\n' "$PW" | env RUDOLF_CRYPT=$T/none sh $LIB/besideinst.sh --encrypt /dev/sdz 2>&1; echo "rc=$?")
o3=$(printf '%s\n' "$PW" | env RUDOLF_CRYPT=$T/dh sh $LIB/besideinst.sh --encrypt 2>&1; echo "rc=$?")
ok "13. install.sh beside --encrypt: a passphrase under 8 characters, no encryption tools, no disk: refused (2) before the plan, nothing written; the passphrase in none of it" "$(echo "$o1" | grep -q 'too short' && echo "$o1" | grep -q 'rc=2$' && echo "$o2" | grep -q 'encryption tools are missing' && echo "$o2" | grep -q 'rc=2$' && echo "$o3" | grep -q 'usage: install.sh beside \[--encrypt\]' && echo "$o3" | grep -q 'rc=2$' && ! echo "$o1$o2$o3" | grep -q "$PW" && echo 1)" "$o1 / $o2 / $o3"
echo "$((N-F))/$N passed"; [ $F = 0 ]
