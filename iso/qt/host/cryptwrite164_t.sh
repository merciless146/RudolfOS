#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 4, step 2): the one encryption helper's modes that write a volume (drives-home
# crypt-make, crypt-resize, crypt-passphrase, crypt-test-recovery; iso/sys/rudolfd-crypt.inc), built for the host with -DRR_TEST
# on a stand-in /dev and /sys: a drive's image with a GPT (Windows, RUDOLFDATA, and a second RUDOLFDATA of another install),
# its partitions as image files, and /persist's mapping as the kernel shows it. No device mapper is needed here: the header's
# work is cryptsetup's on the files (the mapping's resize itself: cryptwrite164_q.sh, in QEMU).
#   - Rudolf OS's partition found by what it is: the GPT entry named RUDOLFDATA whose unique GUID is the one recorded, the
#     table's two checksums right, the kernel's partition that entry; anything else refused before cryptsetup starts;
#   - crypt-make: LUKS2, labelled RUDOLFDATA, the passphrase in keyslot 0 and a recovery key made here (48 digits, 8 groups of
#     6) in keyslot 1, each opening only its own; said once, never twice the same;
#   - crypt-passphrase: with the passphrase (changed in its keyslot) and with the recovery key (a forgotten passphrase); the
#     recovery key's keyslot kept; a wrong key changes nothing;
#   - crypt-test-recovery: the recovery key, with or without its dashes, opens; the passphrase is not taken for it;
#   - every key on standard input only: never in an argument or the environment of anything started (strace), never in
#     the helper's error output; the recovery key in its answer once, at crypt-make only.
# Needs root, gcc, python3, cryptsetup; strace for case 9.   sh cryptwrite164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc cryptsetup python3 sha256sum; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/cw164.XXXXXX); chmod 755 $T; trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
mkdir -p $T/dev/mapper $T/sys/class/block $T/sys/dev/block $T/sys/devices/sdx $T/sys/devices/virtual
cat > $T/rr.conf <<X
RR_TEST_DEV=$T/dev
RR_TEST_SYS=$T/sys
RR_TEST_CRYPTSETUP=$T/cs
RR_TEST_REC_OWN=$T/own.guid
RR_TEST_REC_INST=$T/inst.guid
RR_TEST_REC_KEY=$T/rk
RR_TEST_PERSIST_MM=254:0
RR_TEST_FASTKDF=1
X
gcc -O2 -Wall -Wno-format-truncation -Wno-misleading-indentation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/dh $SYS/rudolf-drives-home.c -lz || { echo "FAIL build"; exit 1; }
CS=$(command -v cryptsetup); printf '#!/bin/sh\n{ echo "ARGS $*"; env | sort | sed "s/^/ENV /"; } >> %s/cs.calls\nexec %s "$@"\n' $T $CS > $T/cs; chmod 755 $T/cs
# the drive: an ESP, Windows, RUDOLFDATA (3), and another install's RUDOLFDATA (4); each partition's content its own file
python3 -I $HERE/fixtures/mkgpt.py $T/d.img 256 esp:1:32:EFI_system_partition windows:33:40:Basic_data_partition rudolfdata:73:40:RUDOLFDATA rudolfdata:113:40:RUDOLFDATA
python3 -I $HERE/fixtures/mkgpt.py $T/bad.img 256 --bad-entries esp:1:32:EFI_system_partition windows:33:40:Basic_data_partition rudolfdata:73:40:RUDOLFDATA
guid() { python3 -I - "$1" "$2" <<'X'
import sys, uuid
f = open(sys.argv[1], 'rb'); f.seek(1024 + (int(sys.argv[2]) - 1) * 128 + 16); print(str(uuid.UUID(bytes_le=f.read(16))).upper())
X
}
G3=$(guid $T/d.img 3); G4=$(guid $T/d.img 4)
disk() { mkdir -p $T/sys/devices/$1/queue; echo 512 > $T/sys/devices/$1/queue/logical_block_size; ln -sfn ../../devices/$1 $T/sys/class/block/$1; ln -sf "$2" $T/dev/$1; }
part() {   # part DISK N START_MIB SIZE_MIB NAME FILE
	d=$T/sys/devices/$1/$1$2; mkdir -p $d/holders; echo $2 > $d/partition; echo $(($3 * 2048)) > $d/start; echo $(($4 * 2048)) > $d/size
	printf 'DEVTYPE=partition\nPARTN=%s\nPARTNAME=%s\n' $2 "$5" > $d/uevent; ln -sfn ../../devices/$1/$1$2 $T/sys/class/block/$1$2
	[ -f "$6" ] || truncate -s $(($4 - 2))M "$6"; ln -sf "$6" $T/dev/$1$2; }
disk sdx $T/d.img; part sdx 2 33 40 Basic_data_partition $T/p2.img; part sdx 3 73 40 RUDOLFDATA $T/p3.img; part sdx 4 113 40 RUDOLFDATA $T/p4.img
disk sdy $T/bad.img; part sdy 3 73 40 RUDOLFDATA $T/q3.img
disk sdz $T/d.img; part sdz 3 74 40 RUDOLFDATA $T/r3.img   # (the kernel's partition is not the table's entry: one MiB off)
# /persist's mapping as the kernel shows it: dm-0 (254:0), a LUKS2 crypt target over sdx3
own() { rm -rf $T/sys/devices/virtual/dm-0; mkdir -p $T/sys/devices/virtual/dm-0/dm $T/sys/devices/virtual/dm-0/slaves/$1
	echo "$2" > $T/sys/devices/virtual/dm-0/dm/uuid; echo rudolfdata > $T/sys/devices/virtual/dm-0/dm/name
	ln -sfn ../../devices/virtual/dm-0 $T/sys/dev/block/254:0; ln -sfn ../../devices/virtual/dm-0 $T/sys/class/block/dm-0; }
own sdx3 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata
PW='correct horse battery'
H() { sha256sum "$1" | cut -c1-16; }   # (a partition's every byte: "nothing changed")
M() { : > $T/cs.calls; printf '%s\n' "$2" | $T/dh crypt-make "$1" > $T/out 2> $T/err; echo $?; }
P() { : > $T/cs.calls; printf '%s' "$1" | $T/dh crypt-passphrase > $T/out 2> $T/err; echo $?; }
R() { : > $T/cs.calls; printf '%s\n' "$1" | $T/dh crypt-test-recovery > $T/out 2> $T/err; echo $?; }
tp() { printf '%s' "$2" | cryptsetup open --test-passphrase --key-file=- ${3:+--key-slot $3} "$1" 2>/dev/null && echo 1 || echo 0; }   # (does the key open it: 1 or 0)

# ---- crypt-make: refused before cryptsetup starts
echo "$G3" > $T/inst.guid; h=$(H $T/p3.img)
o=; for p in "sdx3/x" "../sdx3" "SDX3" "sdq9" ""; do o="$o $(M "$p" "$PW")"; done
ok "1. crypt-make: a name that is not a partition's, or one the kernel does not have: refused (2), cryptsetup never started" "$([ "$(echo $o)" = "2 2 2 2 2" ] && [ ! -s $T/cs.calls ] && echo 1)" "$o $(cat $T/cs.calls)"
r1=$(M sdx2 "$PW"); m1=$(cat $T/out); rm $T/inst.guid; r2=$(M sdx3 "$PW"); m2=$(cat $T/out); echo "$G4" > $T/inst.guid; r3=$(M sdx3 "$PW"); m3=$(cat $T/out)
echo "$G3" > $T/inst.guid; r4=$(M sdy3 "$PW"); m4=$(cat $T/out); r5=$(M sdz3 "$PW"); m5=$(cat $T/out); r6=$(M sdx3 "short"); m6=$(cat $T/out)
mkdir -p $T/sys/devices/sdx/sdx3/holders/dm-9; r7=$(M sdx3 "$PW"); m7=$(cat $T/out); rmdir $T/sys/devices/sdx/sdx3/holders/dm-9
ok "2. crypt-make refuses, nothing started and nothing written: a partition not named RUDOLFDATA; no install record; another install's RUDOLFDATA (its GUID not the one recorded); a table whose checksum is wrong; the kernel's partition not the table's entry; a passphrase under 8; one held" "$([ "$r1 $r2 $r3 $r4 $r5 $r6 $r7" = "2 2 2 2 2 2 2" ] && echo "$m1" | grep -q 'not Rudolf OS.s partition' && echo "$m2" | grep -q 'did not record' && echo "$m3" | grep -q 'not the one recorded' && echo "$m4" | grep -q 'does not check' && echo "$m5" | grep -q 'kernel has it is not' && echo "$m6" | grep -q 'too short' && echo "$m7" | grep -q 'in use' && [ ! -s $T/cs.calls ] && [ "$(H $T/p3.img)" = "$h" ] && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 $r7 / $m1 / $m2 / $m3 / $m4 / $m5 / $m6 / $m7"

# ---- crypt-make: made
r=$(M sdx3 "$PW"); out=$(cat $T/out); RK=$(sed -n 's/^recovery //p' $T/out); calls=$(cat $T/cs.calls)
ok "3. crypt-make: LUKS2, labelled RUDOLFDATA; answers the recovery key (8 groups of 6 digits) once, its UUID, then \"made\"" "$([ "$r" = 0 ] && [ "$(echo "$out" | wc -l)" = 3 ] && [ "$(echo "$out" | tail -1)" = made ] && [ "$(sed -n 's/^uuid //p' $T/out)" = "$(cryptsetup luksUUID $T/p3.img)" ] && echo "$RK" | grep -Eq '^[0-9]{6}(-[0-9]{6}){7}$' && cryptsetup luksDump $T/p3.img | grep -q '^Version:[[:space:]]*2' && cryptsetup luksDump $T/p3.img | grep -q '^Label:[[:space:]]*RUDOLFDATA' && echo 1)" "$r / $out / $(cat $T/err)"
ok "4. the passphrase opens keyslot 0 and not 1; the recovery key keyslot 1 and not 0; nothing else opens it" "$([ "$(tp $T/p3.img "$PW" 0)$(tp $T/p3.img "$PW" 1)$(tp $T/p3.img "$RK" 1)$(tp $T/p3.img "$RK" 0)$(tp $T/p3.img 'not it')" = 10100 ] && echo 1)" "$(tp $T/p3.img "$PW" 0)$(tp $T/p3.img "$PW" 1)$(tp $T/p3.img "$RK" 1)$(tp $T/p3.img "$RK" 0)"
truncate -s 0 $T/p4b.img; truncate -s 38M $T/p4b.img; ln -sf $T/p4b.img $T/dev/sdx4; echo "$G4" > $T/inst.guid; M sdx4 "$PW" >/dev/null; RK2=$(sed -n 's/^recovery //p' $T/out); echo "$G3" > $T/inst.guid
ok "5. each install's recovery key is its own (two made: two keys)" "$([ -n "$RK2" ] && [ "$RK2" != "$RK" ] && echo 1)" "$RK2"
ok "6. crypt-make's keys reach cryptsetup on standard input and /proc/self/fd/3 only (the arguments name no key)" "$(echo "$calls" | grep -q '^ARGS luksFormat -q --type luks2 --label RUDOLFDATA --key-slot 0 --key-file=- --pbkdf pbkdf2' && echo "$calls" | grep -q '^ARGS luksAddKey -q --key-slot 1 --key-file=- .* /proc/self/fd/3$' && ! echo "$calls" | grep -q "$PW" && ! echo "$calls" | grep -q "$RK" && echo 1)" "$calls"

# ---- crypt-test-recovery
echo "$G3" > $T/own.guid   # (as the install records it in /persist/etc/rudolfdata.guid)
r1=$(R "$RK"); r2=$(R "$(echo $RK | tr -d -)"); r3=$(R "$(echo $RK | tr - ' ')"); m3=$(cat $T/out); r4=$(R "$PW"); m4=$(cat $T/out); r5=$(R "$RK2"); r6=$(R "")
ok "7. crypt-test-recovery: the recovery key opens (with its dashes, without, with spaces); the passphrase, another computer's recovery key: 3; none: 2" "$([ "$r1 $r2 $r3 $r4 $r5 $r6" = "0 0 0 3 3 2" ] && echo "$m3" | grep -q 'opens Rudolf OS' && echo "$m4" | grep -q 'not this computer.s recovery key' && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 / $m3 / $m4"

# ---- crypt-passphrase
PW2='a new passphrase'; PW3='after the recovery key'
h=$(H $T/p3.img); r1=$(P "not it
$PW2"); m1=$(cat $T/out); r2=$(P "$PW
short"); m2=$(cat $T/out); r3=$(P "$PW"); m3=$(cat $T/out)
ok "8. crypt-passphrase refuses, nothing changed: a key that does not open it (3); a new passphrase under 8, one line only (2)" "$([ "$r1 $r2 $r3" = "3 2 2" ] && echo "$m1" | grep -q 'does not open' && echo "$m2" | grep -q 'too short' && [ "$(H $T/p3.img)" = "$h" ] && echo 1)" "$r1 $r2 $r3 / $m1 / $m2 / $m3"
r=$(P "$PW
$PW2"); m=$(cat $T/out)
ok "9. with the passphrase: the new one opens keyslot 0, the old one nothing; the recovery key still keyslot 1" "$([ "$r" = 0 ] && [ "$m" = changed ] && [ "$(tp $T/p3.img "$PW2" 0)$(tp $T/p3.img "$PW")$(tp $T/p3.img "$RK" 1)" = 101 ] && echo 1)" "$r $m $(cat $T/err)"
r=$(P "$(echo $RK | tr -d -)
$PW3"); m=$(cat $T/out)
ok "10. with the recovery key (the passphrase forgotten; typed without its dashes): the new passphrase in keyslot 0, the forgotten one gone; the recovery key kept" "$([ "$r" = 0 ] && [ "$m" = changed ] && [ "$(tp $T/p3.img "$PW3" 0)$(tp $T/p3.img "$PW2")$(tp $T/p3.img "$RK" 1)" = 101 ] && cryptsetup luksDump $T/p3.img | grep -Ec '^  [0-9]: luks2' | grep -qx 2 && echo 1)" "$r $m $(cat $T/err)"
# (a volume without a recovery key: its passphrase is not changed here)
own sdx4 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata; echo "$G4" > $T/own.guid
printf '%s' "$PW" | cryptsetup luksKillSlot -q --key-file=- $T/p4b.img 1 >/dev/null 2>&1; r=$(P "$PW
$PW2"); m=$(cat $T/out)
ok "11. a volume with no recovery key's keyslot: its passphrase is not changed here (5), so it never ends up with one key only by this helper" "$([ "$r" = 5 ] && echo "$m" | grep -q 'no recovery key' && [ "$(tp $T/p4b.img "$PW" 0)" = 1 ] && echo 1)" "$r $m"

# ---- which partition: the one under /persist, and only RUDOLFDATA by its GUID
echo "$G3" > $T/own.guid; own sdx3 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata
rm $T/own.guid; r1=$(R "$RK"); m1=$(cat $T/out); echo "$G4" > $T/own.guid; r2=$(R "$RK"); m2=$(cat $T/out); echo "$G3" > $T/own.guid
own sdx3 ""; rm $T/sys/devices/virtual/dm-0/dm/uuid; r3=$(R "$RK"); m3=$(cat $T/out); own sdx3 CRYPT-PLAIN-rudolfdata; r4=$(R "$RK"); m4=$(cat $T/out)
own sdx2 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata; r5=$(R "$RK"); m5=$(cat $T/out)
own sdx3 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata; mkdir $T/sys/devices/virtual/dm-0/slaves/sdx2; r6=$(R "$RK"); m6=$(cat $T/out)
own sdx3 CRYPT-LUKS2-0123456789abcdef0123456789abcdef-rudolfdata
ok "12. the running system's partition is found under /persist's mapping and checked: none recorded, another's GUID, a mapping that is not LUKS2 (6), one on a partition not RUDOLFDATA, one on two partitions: refused, cryptsetup never started" "$([ "$r1 $r2 $r3 $r4 $r5 $r6" = "2 2 6 6 2 2" ] && echo "$m1" | grep -q 'before its identity was recorded' && echo "$m2" | grep -q 'not the one recorded' && echo "$m3" | grep -q 'not encrypted' && echo "$m5" | grep -q 'not Rudolf OS.s partition' && echo "$m6" | grep -q 'not on one partition' && [ ! -s $T/cs.calls ] && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 / $m1 / $m2 / $m3 / $m4 / $m5 / $m6"
r1=$(: > $T/cs.calls; printf '' | $T/dh crypt-resize > $T/out 2>&1; echo $?); m1=$(cat $T/out)
ok "13. crypt-resize without the passphrase: refused (2), cryptsetup never started (the mapping's own resize: cryptwrite164_q.sh in QEMU)" "$([ "$r1" = 2 ] && echo "$m1" | grep -q 'passphrase or the recovery key is needed' && [ ! -s $T/cs.calls ] && echo 1)" "$r1 $m1"

# ---- the keys, everywhere they could leak
if command -v strace >/dev/null; then
	truncate -s 0 $T/p3.img; truncate -s 38M $T/p3.img
	printf '%s\n' "$PW" | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st1 $T/dh crypt-make sdx3 > $T/o1 2> $T/e1; RK=$(sed -n 's/^recovery //p' $T/o1)
	printf '%s\n%s' "$PW" "$PW2" | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st2 $T/dh crypt-passphrase > $T/o2 2> $T/e2
	printf '%s\n' "$RK" | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st3 $T/dh crypt-test-recovery > $T/o3 2> $T/e3
	printf '%s\n' "$PW2" | env LEAKME=1 strace -f -qq -s 4096 -v -e trace=execve -o $T/st4 $T/dh crypt-resize > $T/o4 2> $T/e4
	leak=; for k in "$PW" "$PW2" "$RK" "$(echo $RK | tr -d -)"; do grep -lF "$k" $T/st1 $T/st2 $T/st3 $T/st4 $T/e1 $T/e2 $T/e3 $T/e4 $T/o2 $T/o3 $T/o4 $T/cs.calls; done > $T/leak
	ok "14. no key in any execve's arguments or environment (strace, all four modes), in the helper's error output, or in any answer but crypt-make's one recovery line; the caller's environment not passed on" "$([ -n "$RK" ] && [ "$(grep -c execve $T/st1)" -ge 4 ] && [ ! -s $T/leak ] && [ "$(grep -c "$RK" $T/o1)" = 1 ] && ! grep -q LEAKME $T/cs.calls && echo 1)" "$(cat $T/leak) / $(cat $T/o1 $T/o2 $T/o3 $T/o4)"
else echo "NOTE strace missing: case 14 not run"; fi
E=$(grep '^ENV ' $T/cs.calls | sed 's/^ENV //' | cut -d= -f1 | sort -u | tr '\n' ' ')
ok "15. cryptsetup's environment: PATH, DM_DISABLE_UDEV and LC_ALL only (plus what its stand-in's shell adds)" "$(for v in $E; do case $v in PATH|DM_DISABLE_UDEV|LC_ALL|PWD|SHLVL|_|OLDPWD) ;; *) echo "$v"; esac; done | grep -q . || echo 1)" "$E"
r=$(echo $(printf "%s\n" "$PW" | $T/dh crypt-open sdx3 2>/dev/null; echo " $?"))
ok "16. crypt-open still never opens RUDOLFDATA (another system's volumes only, read-only)" "$(echo "$r" | grep -q "Rudolf OS's own partition: it is not opened here. 2" && echo 1)" "$r"

# ---- 1.6.4 (Part 4, items 1 to 3): Install here's drive, an MBR (the disc image's own table: partition 2 the EFI system
# partition, 3 RUDOLFDATA), whose entries have no name and no GUID: the installer's record "mbr:N:START:SIZE", and the running
# system's "luks:UUID"
mbr() {   # mbr FILE MIB [TYPE:START_MIB:SIZE_MIB ...]: a drive's image with an MBR (entries 1 to 4; "-" for an empty one)
	python3 -I - "$@" <<'X'
import sys, struct
f, mib = sys.argv[1], int(sys.argv[2]); b = bytearray(512); b[440:444] = b'\x12\x34\x56\x78'
for i, e in enumerate(sys.argv[3:]):
    if e == '-': continue
    t, a, n = e.split(':'); b[446 + 16 * i:462 + 16 * i] = struct.pack('<B3sB3sII', 0, b'\xfe\xff\xff', int(t, 16), b'\xfe\xff\xff', int(a) * 2048, int(n) * 2048)
b[510:512] = b'\x55\xaa'; o = open(f, 'wb'); o.truncate(mib << 20); o.write(b)
X
}
mpart() { part "$@"; sed -i 's/^PARTNAME=.*/PARTNAME=/' $T/sys/devices/$1/$1$2/uevent; }   # (an MBR partition: no name)
mbr $T/m.img 128 - ef:1:8 83:40:40; disk sdm $T/m.img; mpart sdm 2 1 8 "" $T/m2.img; mpart sdm 3 40 40 "" $T/m3.img
mbr $T/n.img 128 - ef:1:8 07:40:40; disk sdn $T/n.img; mpart sdn 3 40 40 "" $T/n3.img          # (entry 3 not Linux's: Windows' NTFS)
mbr $T/o.img 128 ee:0:127; disk sdo $T/o.img; mpart sdo 3 40 40 "" $T/o3.img                   # (a GPT's protective MBR)
disk sdv $T/m.img; mpart sdv 3 41 40 "" $T/v3.img                                                # (the kernel's partition one MiB off)
REC="mbr:3:$((40 * 2048)):$((40 * 2048))"; h=$(H $T/m3.img)
echo "mbr:3:$((41 * 2048)):$((40 * 2048))" > $T/inst.guid; r1=$(M sdm3 "$PW"); m1=$(cat $T/out)
echo "$REC" > $T/inst.guid; r2=$(M sdn3 "$PW"); m2=$(cat $T/out); r3=$(M sdo3 "$PW"); m3=$(cat $T/out); r4=$(M sdv3 "$PW"); m4=$(cat $T/out)
echo "mbr:2:$((40 * 2048)):$((40 * 2048))" > $T/inst.guid; r5=$(M sdm3 "$PW"); m5=$(cat $T/out); echo "mbr:3:x" > $T/inst.guid; r6=$(M sdm3 "$PW"); m6=$(cat $T/out)
ok "17. Install here's MBR: crypt-make refuses, nothing started or written: the record's start not the entry's; entry 3 not Linux's (0x83); a GPT's protective MBR; the kernel's partition not the entry; another partition number recorded; a record that cannot be read" "$([ "$r1 $r2 $r3 $r4 $r5 $r6" = "2 2 2 2 2 2" ] && echo "$m1" | grep -q 'not the partition the installer just made' && echo "$m2" | grep -q 'not Rudolf OS.s partition' && echo "$m3" | grep -q 'GPT drive' && echo "$m4" | grep -q 'kernel has it is not' && echo "$m5" | grep -q 'not the partition the installer just made' && echo "$m6" | grep -q 'not readable' && [ ! -s $T/cs.calls ] && [ "$(H $T/m3.img)" = "$h" ] && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 / $m1 / $m2 / $m3 / $m4 / $m5 / $m6"
echo "$REC" > $T/inst.guid; r=$(M sdm3 "$PW"); MK=$(sed -n 's/^recovery //p' $T/out); MU=$(sed -n 's/^uuid //p' $T/out)
ok "18. Install here's MBR: crypt-make by the installer's record: LUKS2, RUDOLFDATA, the passphrase in keyslot 0, a recovery key in 1, its UUID said" "$([ "$r" = 0 ] && [ "$(tail -1 $T/out)" = made ] && [ "$MU" = "$(cryptsetup luksUUID $T/m3.img)" ] && [ "$(tp $T/m3.img "$PW" 0)$(tp $T/m3.img "$MK" 1)$(tp $T/m3.img "$MK" 0)" = 110 ] && echo 1)" "$r / $(cat $T/out $T/err)"
ON() { : > $T/cs.calls; printf '%s\n' "$2" | env RR_TEST_CRYPT_CHECKONLY=1 $T/dh crypt-open-new "$1" > $T/out 2> $T/err; echo $?; }
RN() { : > $T/cs.calls; printf '%s\n' "$2" | $T/dh crypt-test-recovery "$1" > $T/out 2> $T/err; echo $?; }
r1=$(ON sdm3 "not it"); m1=$(cat $T/out); r2=$(ON sdm3 "$PW"); m2=$(cat $T/out); r3=$(ON sdm3 "$(echo $MK | tr -d -)"); r4=$(ON sdn3 "$PW"); m4=$(cat $T/out); r5=$(ON sdm2 "$PW")
ok "19. crypt-open-new (the installer fills the new partition): a wrong key 3; the passphrase or the recovery key (without its dashes) opens it as rdnew-PART; another partition than the record's: refused" "$([ "$r1 $r2 $r3 $r4 $r5" = "3 0 0 2 2" ] && echo "$m1" | grep -q 'does not open' && [ "$m2" = "opened rdnew-sdm3" ] && echo "$calls$(cat $T/cs.calls)" | grep -q 'open --type luks2 --test-passphrase --key-file=-' && echo 1)" "$r1 $r2 $r3 $r4 $r5 / $m1 / $m2 / $m4 / $(cat $T/cs.calls)"
r1=$(RN sdm3 "$MK"); m1=$(cat $T/out); r2=$(RN sdm3 "$(echo $MK | tr - ' ')"); r3=$(RN sdm3 "$PW"); m3=$(cat $T/out); r4=$(RN sdn3 "$MK")
ok "20. crypt-test-recovery PART (the installer's last page): the recovery key opens (with spaces too); the passphrase is not taken for it (3); another partition: refused" "$([ "$r1 $r2 $r3 $r4" = "0 0 3 2" ] && echo "$m1" | grep -q 'opens the new partition' && echo "$m3" | grep -q 'not the recovery key just made' && echo 1)" "$r1 $r2 $r3 $r4 / $m1 / $m3"
own sdm3 CRYPT-LUKS2-$(echo $MU | tr -d -)-rudolfdata; echo "luks:$MU" > $T/own.guid; r1=$(R "$MK"); m1=$(cat $T/out)
echo "luks:01234567-89ab-cdef-0123-456789abcdef" > $T/own.guid; r2=$(R "$MK"); m2=$(cat $T/out); echo "luks:nope" > $T/own.guid; r3=$(R "$MK"); m3=$(cat $T/out)
own sdv3 CRYPT-LUKS2-$(echo $MU | tr -d -)-rudolfdata; ln -sf $T/m3.img $T/dev/sdv3; echo "luks:$MU" > $T/own.guid; r4=$(R "$MK"); m4=$(cat $T/out)
ok "21. the running system's Install here partition, by its \"luks:UUID\" record: found and its recovery key tried; another volume's UUID, a record that cannot be read, the kernel's partition not the table's entry: refused" "$([ "$r1 $r2 $r3 $r4" = "0 2 2 2" ] && echo "$m2" | grep -q 'not the one made when' && echo "$m3" | grep -q 'before its identity was recorded' && echo "$m4" | grep -q 'kernel has it is not' && echo 1)" "$r1 $r2 $r3 $r4 / $m1 / $m2 / $m3 / $m4"
r=$(echo $(printf "%s\n" "$PW" | $T/dh crypt-open sdm3 2>/dev/null; echo " $?"))
ok "22. crypt-open never opens an MBR drive's RUDOLFDATA either (no partition name: its LUKS2 label)" "$(echo "$r" | grep -q "Rudolf OS's own partition: it is not opened here. 2" && echo 1)" "$r"

# ---- 1.6.4 (Part 4, step 2): the recovery key install.sh keeps for the installer's last page (memory, root's, 0600)
S() { $T/dh crypt-recovery-show > $T/out 2> $T/err; echo $?; }
rm -f $T/rk; r1=$(S); m1=$(cat $T/out); (umask 077; echo "$MK" > $T/rk); r2=$(S); m2=$(cat $T/out); r3=$(S); m3=$(cat $T/out)
chmod 644 $T/rk; r4=$(S); chmod 600 $T/rk; ln -sf $T/rk $T/rk2; mv $T/rk $T/rk.real; ln -sf $T/rk.real $T/rk; r5=$(S); rm -f $T/rk $T/rk2; mv $T/rk.real $T/rk
cp $T/rk $T/rk.good; echo "12345-not-a-key" > $T/rk; r6=$(S); m6=$(cat $T/out); mv $T/rk.good $T/rk
ok "23. crypt-recovery-show: the key the install kept, \"recovery KEY\", as often as asked until it is proved; none kept: 2; readable by others, a symbolic link: refused (2); not a recovery key: 5" "$([ "$r1 $r2 $r3 $r4 $r5 $r6" = "2 0 0 2 2 5" ] && [ "$m2" = "recovery $MK" ] && [ "$m3" = "$m2" ] && echo "$m1" | grep -q 'No recovery key is waiting' && ! grep -q "$MK" $T/err && echo 1)" "$r1 $r2 $r3 $r4 $r5 $r6 / $m1 / $m2 / $m6"
r1=$(RN sdm3 "$PW"); k1=$([ -s $T/rk ] && echo kept); r2=$(RN sdm3 "$MK"); k2=$([ -e $T/rk ] && echo kept || echo gone); r3=$(S)
ok "24. crypt-test-recovery PART: a wrong key leaves the kept copy; the right one removes it (overwritten first), so it is shown no more" "$([ "$r1 $k1 $r2 $k2 $r3" = "3 kept 0 gone 2" ] && echo 1)" "$r1 $k1 $r2 $k2 $r3"
echo "$((N-F))/$N passed"; [ $F = 0 ]
