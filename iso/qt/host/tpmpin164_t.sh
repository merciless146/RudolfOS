#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 4, item 5): the TPM with a PIN for an encrypted RUDOLFDATA, against swtpm (a TPM 2.0 in
# software, its TCP server). The one encryption helper's modes (drives-home crypt-tpm-pin, crypt-tpm-off, crypt-tpm-status;
# iso/sys/rudolfd-crypt.inc, built with -DRR_TEST on cryptwrite164_t.sh's stand-in /dev and /sys) and rudolf-unlock's TPM side
# (tpm-seal, tpm-status, test-pin; built with -DUNLOCK_TEST for swtpm's address, and as released):
#   - refused, nothing changed: a key that does not open it, a PIN that is not 6 to 12 digits, Secure Boot off, no TPM;
#   - set: keyslot 2 (PBKDF2) and the header's token "rudolf-tpm2" naming it, keyslots 0 and 1 untouched; neither the PIN nor
#     the secret in the header; the PIN opens it through the TPM, and is not a passphrase;
#   - tpm2-tools' own policy session (PolicyPCR over PCR 7, PolicyAuthValue, the PIN's authValue) unseals the same secret, and
#     the secret opens keyslot 2 (another implementation agrees); no password session opens it;
#   - a wrong PIN counted by the TPM (the tries left go down), the lockout (refused while locked, the passphrase still opens);
#   - PCR 7 changed (Secure Boot's keys): "changed", the PIN refused without a try counted, the passphrase opens; set again with
#     the recovery key; the other PCRs (what an update of Rudolf OS changes) leave it as it is;
#   - taken out with the passphrase (keyslot 2 and the token gone, 0 and 1 kept), never with the PIN; crypt-passphrase keeps it;
#   - the PIN and the keys on standard input only (strace: never an argument or the environment of anything started).
# Needs root, gcc, python3, cryptsetup, swtpm, tpm2-tools (strace for case 12). Ports 8633-8634.   sh tpmpin164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc cryptsetup python3 swtpm tpm2_pcrextend tpm2_unseal sha256sum; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/tp164.XXXXXX); chmod 755 $T
STP=; trap 'kill $STP 2>/dev/null; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
. $SYS/../systools/hardflags.sh
mkdir -p $T/dev/mapper $T/sys/class/block $T/sys/dev/block $T/sys/devices/sdx $T/sys/devices/virtual $T/sys/firmware/efi/efivars
cat > $T/rr.conf <<X
RR_TEST_DEV=$T/dev
RR_TEST_SYS=$T/sys
RR_TEST_CRYPTSETUP=$T/cs
RR_TEST_REC_OWN=$T/own.guid
RR_TEST_PERSIST_MM=254:0
RR_TEST_FASTKDF=1
RR_TEST_DISKTPM=$T/ul
RUDOLF_TPM_TCP=127.0.0.1:8633
X
gcc -O2 -Wall -Wno-format-truncation -Wno-misleading-indentation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/dh $SYS/rudolf-drives-home.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
gcc -O2 $HARD_STATIC -DUNLOCK_TEST -o $T/ul $SYS/rudolf-unlock.c -lpthread 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (rudolf-unlock)"; exit 1; }
gcc -O2 $HARD_STATIC -o $T/ul-rel $SYS/rudolf-unlock.c -lpthread || { echo "FAIL build (rudolf-unlock, as released)"; exit 1; }
CS=$(command -v cryptsetup); printf '#!/bin/sh\n{ echo "ARGS $*"; env | sort | sed "s/^/ENV /"; } >> %s/cs.calls\nexec %s "$@"\n' $T $CS > $T/cs; chmod 755 $T/cs
python3 -I $HERE/fixtures/mkgpt.py $T/d.img 256 esp:1:32:EFI_system_partition windows:33:40:Basic_data_partition rudolfdata:73:40:RUDOLFDATA
G3=$(python3 -I -c "import sys,uuid; f=open(sys.argv[1],'rb'); f.seek(1024+2*128+16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())" $T/d.img)
mkdir -p $T/sys/devices/sdx/queue; echo 512 > $T/sys/devices/sdx/queue/logical_block_size; ln -sfn ../../devices/sdx $T/sys/class/block/sdx; ln -sf $T/d.img $T/dev/sdx
d=$T/sys/devices/sdx/sdx3; mkdir -p $d/holders; echo 3 > $d/partition; echo $((73 * 2048)) > $d/start; echo $((40 * 2048)) > $d/size
printf 'DEVTYPE=partition\nPARTN=3\nPARTNAME=RUDOLFDATA\n' > $d/uevent; ln -sfn ../../devices/sdx/sdx3 $T/sys/class/block/sdx3; truncate -s 38M $T/p3.img; ln -sf $T/p3.img $T/dev/sdx3
mkdir -p $T/sys/devices/virtual/dm-0/dm $T/sys/devices/virtual/dm-0/slaves/sdx3; echo CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata > $T/sys/devices/virtual/dm-0/dm/uuid
echo rudolfdata > $T/sys/devices/virtual/dm-0/dm/name; ln -sfn ../../devices/virtual/dm-0 $T/sys/dev/block/254:0; ln -sfn ../../devices/virtual/dm-0 $T/sys/class/block/dm-0
echo "$G3" > $T/own.guid
SBV=$T/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c; sb() { printf '\006\000\000\000\00'"$1" > $SBV; }; sb 1
# the volume: as the installer makes it (crypt-make's keyslots 0 and 1), quickly
PW='correct horse battery'; RK=123456-234567-345678-456789-567890-678901-789012-890123; PIN=4711235; PIN2=90210733
printf '%s' "$PW" | cryptsetup luksFormat -q --type luks2 --label RUDOLFDATA --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --key-slot 0 --key-file=- $T/p3.img
printf '%s' "$PW" > $T/k0; printf '%s' "$RK" > $T/k1; cryptsetup luksAddKey -q --key-slot 1 --pbkdf pbkdf2 --pbkdf-force-iterations 1000 --key-file=$T/k0 $T/p3.img $T/k1; rm -f $T/k0 $T/k1
tpm_up() { mkdir -p $T/tpm; RUDOLF_TPM_TCP=127.0.0.1:8633 $T/ul tpm-status $T/p3.img 2>/dev/null | grep -q "chip.:true" && { echo "FAIL port 8633 is in use (another swtpm)"; exit 1; }; swtpm socket --tpm2 --tpmstate dir=$T/tpm --server type=tcp,port=8633,bindaddr=127.0.0.1 --ctrl type=tcp,port=8634,bindaddr=127.0.0.1 --flags startup-clear > $T/swtpm.log 2>&1 & STP=$!
	w8 "RUDOLF_TPM_TCP=127.0.0.1:8633 $T/ul tpm-status $T/p3.img 2>/dev/null | grep -q chip.:true" 40; }
export TPM2TOOLS_TCTI="swtpm:host=127.0.0.1,port=8633"
SET() { : > $T/cs.calls; printf '%s\n%s\n' "$1" "$2" | $T/dh crypt-tpm-pin > $T/out 2> $T/err; echo $?; }
OFF() { : > $T/cs.calls; printf '%s\n' "$1" | $T/dh crypt-tpm-off > $T/out 2> $T/err; echo $?; }
ST() { $T/dh crypt-tpm-status 2>/dev/null; }
TP() { printf '%s\n' "$1" | RUDOLF_TPM_TCP=127.0.0.1:8633 $T/ul test-pin $T/p3.img 2>$T/tperr; echo "rc=$?"; }
tp() { printf '%s' "$2" | cryptsetup open --test-passphrase --key-file=- ${3:+--key-slot $3} "$1" 2>/dev/null && echo 1 || echo 0; }
slots() { cryptsetup luksDump $T/p3.img | grep -E '^  [0-9]+: luks2' | tr -d ' ' | cut -d: -f1 | tr '\n' ' '; }
H() { sha256sum "$1" | cut -c1-16; }
ext() { tpm2_pcrextend $1:sha256=$(printf '%064x' $2) >/dev/null 2>&1; }

# ---- refused
tpm_up; h=$(H $T/p3.img)
o=$(ST); ok "1. crypt-tpm-status: a TPM, no PIN set" "$([ "$o" = '{"chip":true,"pin":false,"state":"none","left":-1}' ] && echo 1)" "$o"
r1=$(SET 'not it' $PIN); m1=$(cat $T/out); r2=$(SET "$PW" 12345); m2=$(cat $T/out); r3=$(SET "$PW" 12a4567); r4=$(SET "$PW" 1234567890123)
sb 0; r5=$(SET "$PW" $PIN); m5=$(cat $T/out); rm $SBV; r6=$(SET "$PW" $PIN); sb 1
sed -i 's/8633$/8699/' $T/rr.conf; r7=$(SET "$PW" $PIN); m7=$(cat $T/out); sed -i 's/8699$/8633/' $T/rr.conf
ok "2. crypt-tpm-pin refuses, nothing changed: a key that does not open it (3); a PIN of 5 digits, with a letter, of 13 (2); Secure Boot off or not known (2); no TPM answering (2)" "$([ "$r1 $r2 $r3 $r4 $r5 $r6 $r7" = "3 2 2 2 2 2 2" ] && echo "$m1" | grep -q 'does not open' && echo "$m2" | grep -q '6 to 12 digits' && echo "$m5" | grep -q 'Secure Boot is off' && echo "$m7" | grep -q 'no TPM 2.0' && [ "$(H $T/p3.img)" = "$h" ] && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 $r7 / $m1 / $m2 / $m5 / $m7"

# ---- set
r=$(SET "$PW" $PIN); m=$(cat $T/out); S=$(slots); J=$(cryptsetup luksDump --dump-json-metadata $T/p3.img 2>/dev/null)
ok "3. crypt-tpm-pin with the passphrase: set; keyslots 0 1 2, keyslot 2 PBKDF2; the header's token \"rudolf-tpm2\" names keyslot 2 alone" "$([ "$r" = 0 ] && [ "$m" = set ] && [ "$S" = "0 1 2 " ] && echo "$J" | python3 -c "
import json,sys; j=json.load(sys.stdin); t=[v for v in j['tokens'].values() if v['type']=='rudolf-tpm2']
assert len(t)==1 and t[0]['keyslots']==['2'] and j['keyslots']['2']['kdf']['type']=='pbkdf2' and j['keyslots']['0']['kdf']['type']=='pbkdf2'; print(1)" 2>/dev/null)" "$r $m / $S / $(cat $T/err) / $(echo "$J" | head -c 300)"
o=$(ST); ok "4. crypt-tpm-status: set, ready, the TPM's tries left" "$(echo "$o" | grep -Eq '^\{"chip":true,"pin":true,"state":"ok","left":[0-9]+\}$' && echo 1)" "$o"
o=$(TP $PIN); ok "5. the PIN opens it through the TPM (keyslot 2); the PIN is not a passphrase of any keyslot; the passphrase and the recovery key still open 0 and 1" "$([ "$o" = "slot 2
rc=0" ] && [ "$(tp $T/p3.img $PIN)$(tp $T/p3.img "$PW" 0)$(tp $T/p3.img "$RK" 1)" = 011 ] && echo 1)" "$o $(cat $T/tperr)"
ok "...and neither the PIN nor the passphrase is in the header, nor in what cryptsetup was given as arguments or environment" "$(! grep -aq "$PIN\|$PW" $T/p3.img && ! grep -q "$PIN\|$PW" $T/cs.calls && echo 1)" "$(grep "$PIN" $T/cs.calls)"
# tpm2-tools: the same object, opened by its own policy session (PCR 7, the PIN's authValue); never by a password session
echo "$J" | python3 -c "
import json,sys,base64; j=json.load(sys.stdin); t=[v for v in j['tokens'].values() if v['type']=='rudolf-tpm2'][0]; b=base64.b64decode(t['rudolf_tpm2_blob'])
n=int.from_bytes(b[0:2],'big'); open('$T/priv','wb').write(b[:2+n]); open('$T/pub','wb').write(b[2+n:])"
U=$(cryptsetup luksUUID $T/p3.img); AV=$(python3 -c "import hashlib,sys; print(hashlib.sha256(b'rudolf-os disk pin\0'+sys.argv[1].encode()+b'\0'+sys.argv[2].encode()).hexdigest())" "$U" $PIN)
tt() { tpm2_flushcontext -t >/dev/null 2>&1; tpm2_flushcontext -s >/dev/null 2>&1
	tpm2_createprimary -Q -C o -G ecc256:aes128cfb -g sha256 -a 'fixedtpm|fixedparent|sensitivedataorigin|userwithauth|noda|restricted|decrypt' -c $T/prim.ctx && tpm2_load -Q -C $T/prim.ctx -u $T/pub -r $T/priv -c $T/obj.ctx; }
tt 2>$T/tt.err; tpm2_flushcontext -t >/dev/null 2>&1; l0=$(RUDOLF_TPM_TCP=127.0.0.1:8633 $T/ul tpm-status $T/p3.img)
ok "6. the sealed object: a password session with the PIN's authValue does not open it (no userWithAuth)" "$(tpm2_unseal -c $T/obj.ctx -p hex:$AV >/dev/null 2>&1 || echo 1)" "$(cat $T/tt.err)"
tpm2_dictionarylockout -Q -c >/dev/null 2>&1
tpm2_flushcontext -t >/dev/null 2>&1; tt; tpm2_flushcontext -t >/dev/null 2>&1
tpm2_startauthsession -Q --policy-session -S $T/s.ctx && tpm2_policypcr -Q -S $T/s.ctx -l sha256:7 && tpm2_policyauthvalue -Q -S $T/s.ctx && tpm2_unseal -c $T/obj.ctx -p session:$T/s.ctx+hex:$AV -o $T/secret 2>$T/tt.err
tpm2_flushcontext $T/s.ctx >/dev/null 2>&1; tpm2_flushcontext -t >/dev/null 2>&1
SH=$(od -An -tx1 -v $T/secret 2>/dev/null | tr -d ' \n'); rm -f $T/secret
ok "7. tpm2-tools' own policy session (PolicyPCR over PCR 7, PolicyAuthValue with the PIN's authValue) unseals 32 bytes, whose hex opens keyslot 2 alone (another implementation agrees)" "$([ ${#SH} = 64 ] && [ "$(tp $T/p3.img $SH 2)$(tp $T/p3.img $SH 0)" = 10 ] && echo 1)" "$SH $(cat $T/tt.err)"
rm -f $T/priv $T/pub

# ---- wrong PINs and the lockout
tpm2_dictionarylockout -Q -c >/dev/null 2>&1; l0=$(ST | sed 's/.*"left":\([0-9-]*\).*/\1/')
o=$(TP 1234567); l1=$(ST | sed 's/.*"left":\([0-9-]*\).*/\1/')
ok "8. a wrong PIN: refused (3) and counted by the TPM (one try fewer left)" "$([ "$o" = rc=3 ] && [ "$l1" = $((l0 - 1)) ] && echo 1)" "$o $l0 $l1 $(cat $T/tperr)"
i=0; while [ $i -lt 40 ] && [ "$(TP 1234567)" = rc=3 ]; do i=$((i+1)); done; o=$(TP $PIN); s=$(ST)
ok "9. the lockout: after the TPM's limit of wrong PINs, even the right one refused (6), the state \"locked\"; the passphrase and the recovery key open it all the same" "$([ "$o" = rc=6 ] && echo "$s" | grep -q '"state":"locked"' && [ "$(printf '%s\n' "$PW" | $T/ul test $T/p3.img)" = 'slot 0' ] && [ "$(printf '%s\n' "$RK" | $T/ul test $T/p3.img)" = 'slot 1' ] && echo 1)" "$o $i $s"
tpm2_dictionarylockout -Q -c >/dev/null 2>&1; o=$(TP $PIN)
ok "...and once the lockout is over (here: cleared by the TPM's lockout hierarchy, as time does) the PIN opens it again" "$([ "$o" = "slot 2
rc=0" ] && echo 1)" "$o"

# ---- what moves PCR 7, and what does not
for p in 0 1 2 3 4 5 8 9 11 12 14; do ext $p 3; done; o=$(TP $PIN); s=$(ST)
ok "10. the other PCRs changed (firmware, the boot loader, Rudolf OS's own start-up files and kernel, the MOK list: what an update changes): still ready, the PIN opens it" "$(echo "$s" | grep -q '"state":"ok"' && [ "$o" = "slot 2
rc=0" ] && echo 1)" "$s / $o"
l0=$(ST | sed 's/.*"left":\([0-9-]*\).*/\1/'); ext 7 1; s=$(ST); o=$(TP $PIN); l1=$(ST | sed 's/.*"left":\([0-9-]*\).*/\1/')
ok "11. PCR 7 changed (Secure Boot's keys or its revocation list): \"changed\"; the PIN refused (4) without a try counted; the passphrase opens it" "$(echo "$s" | grep -q '"state":"changed"' && [ "$o" = rc=4 ] && [ "$l0" = "$l1" ] && [ "$(printf '%s\n' "$PW" | $T/ul test $T/p3.img)" = 'slot 0' ] && echo 1)" "$s / $o / $l0 $l1 $(cat $T/tperr)"
r=$(SET "$(echo $RK | tr -d -)" $PIN2); m=$(cat $T/out); o=$(TP $PIN2); o2=$(TP $PIN); s=$(ST)
ok "...set again with the recovery key (typed without its dashes): a new PIN, sealed to PCR 7 as it is now; ready; one keyslot 2 and one token, the old PIN refused" "$([ "$r" = 0 ] && [ "$m" = set ] && [ "$o" = "slot 2
rc=0" ] && [ "$o2" = rc=3 ] && echo "$s" | grep -q '"state":"ok"' && [ "$(slots)" = "0 1 2 " ] && [ "$(cryptsetup luksDump --dump-json-metadata $T/p3.img | grep -o 'rudolf-tpm2' | wc -l)" = 1 ] && echo 1)" "$r $m / $o / $o2 / $s"

# ---- keys on standard input only; the program as released
if command -v strace >/dev/null; then
	printf '%s\n%s\n' "$PW" $PIN | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st $T/dh crypt-tpm-pin > $T/o 2> $T/e
	ok "12. crypt-tpm-pin: the passphrase, the PIN and the TPM's secret never in an argument or the environment of anything it starts (strace), nor in its answers" "$([ "$(cat $T/o)" = set ] && ! grep -q "$PW\|$PIN" $T/st && [ "$(grep -c LEAKME $T/st)" = 1 ] && ! grep -q "$PIN\|$PW" $T/e && grep -q 'tpm-seal' $T/st && grep -q 'luksAddKey' $T/st && echo 1)" "$(cat $T/o) $(grep -c execve $T/st)"
else ok "12. (strace missing: skipped)" 1 ""; fi
o=$(strings $T/ul-rel | grep -c 'RUDOLF_TPM_TCP\|RUDOLF_TPM_DEV')
ok "13. rudolf-unlock as released has no test switches for the TPM (only /dev/tpmrm0)" "$([ "$o" = 0 ] && strings $T/ul-rel | grep -q '^/dev/tpmrm0$' && echo 1)" "$o"

# ---- crypt-passphrase keeps it; taken out
printf '%s\n%s' "$PW" "a newer passphrase" | $T/dh crypt-passphrase > $T/out 2>&1; m=$(cat $T/out); o=$(TP $PIN)
ok "14. Change the passphrase with a PIN set: keyslot 2 and its token kept, the PIN opens it still" "$([ "$m" = changed ] && [ "$(slots)" = "0 1 2 " ] && [ "$o" = "slot 2
rc=0" ] && echo 1)" "$m / $(slots) / $o"
PW="a newer passphrase"; h=$(H $T/p3.img)
r1=$(OFF 'not it'); r2=$(OFF $PIN); r3=$(OFF "$SH")
ok "15. crypt-tpm-off refuses, nothing changed: a key that opens nothing (3), the PIN, the TPM's own secret (3: the passphrase or the recovery key only)" "$([ "$r1 $r2 $r3" = "3 3 3" ] && [ "$(H $T/p3.img)" = "$h" ] && echo 1)" "$r1 $r2 $r3"
r=$(OFF "$PW"); m=$(cat $T/out); s=$(ST); o=$(TP $PIN)
ok "16. crypt-tpm-off with the passphrase: off; keyslot 2 and the token gone, 0 and 1 kept; the state \"none\"; the PIN opens nothing (7)" "$([ "$r" = 0 ] && [ "$m" = off ] && [ "$(slots)" = "0 1 " ] && ! cryptsetup luksDump --dump-json-metadata $T/p3.img | grep -q rudolf-tpm2 && echo "$s" | grep -q '"pin":false,"state":"none"' && [ "$o" = rc=7 ] && [ "$(tp $T/p3.img "$PW" 0)$(tp $T/p3.img "$RK" 1)" = 11 ] && echo 1)" "$r $m / $(slots) / $s / $o"
kill $STP; wait $STP 2>/dev/null; STP=
o=$(ST); ok "17. crypt-tpm-status with no TPM answering: no chip, nothing set" "$(echo "$o" | grep -q '"chip":false,"pin":false' && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
