#!/bin/bash
# 1.6.3 (docs/plan-1.6.3.md Part 19, item 2): system extensions kept with every update, on stand-in slots. rudolf-update
# (built from sys/rudolf-update.c) and rpk (sys/rpk.c) with a throw-away key made here standing in for the release key;
# releases served on 127.0.0.1:8622 (python's http.server); the extensions' lists are folders named as the base's
# sysext-source names them ("%k": the kernel). A computer on slot a with an extension installed for its kernel:
#   - an update to a release with another kernel whose build is not published: held (nothing scheduled), the reason in
#     held.txt, rudolf-update status ("held") and the health log;
#   - a tampered build (not the signed list's SHA-256) and one signed by another key: refused, held;
#   - the build published: staged in the new slot's ext/ before it is made ready, the running slot's own build kept;
#   - the new slot's first start (sysext assemble, in a private mount namespace) puts its own build in place; a roll-back
#     to slot a puts a's back (the extensions that fit the slot it goes back to);
#   - "Update anyway, using the open driver until it is ready": downloaded without it; ext-catchup gets it once published.
# The updates helper and rudolfd's sys/anyway are read. Needs root (loop devices), mksquashfs, python3's cryptography.
#   sudo bash extupdate163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v mksquashfs >/dev/null || { echo "SKIP: needs mksquashfs (squashfs-tools)"; exit 0; }
[ -z "$XU_INNER" ] && exec env XU_INNER=1 unshare -m bash "$0" "$@"
set -u; cd "$(dirname "$0")"; I=$(cd ../.. && pwd); TOOL=$I/pkgtools/rpk-tool.py; SX=$I/sys/root/usr/lib/rudolf/sysext
T=$(mktemp -d /tmp/extupd163.XXXXXX); P=0; F=0; SRV=""
trap '[ -n "$SRV" ] && kill $SRV 2>/dev/null; for m in $(grep " $T/" /proc/mounts | cut -d" " -f2 | sort -r); do umount -l $m 2>/dev/null; done; rm -rf "$T"' EXIT
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $(echo "$3" | head -c 900)}"; fi; }
gcc -O2 -w -o $T/ru $I/sys/rudolf-update.c -lcrypto -ldl && gcc -O2 -w -o $T/rpk $I/sys/rpk.c -lcrypto || { echo "FAIL build"; exit 1; }
python3 $TOOL keygen $T/k >/dev/null && python3 $TOOL keygen $T/other >/dev/null || { echo "FAIL keygen"; exit 1; }
cp $T/k/rpk-signing.pub $T/keys
K1=6.18.9-test; K2=6.18.10-test; ABI=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef; A16=${ABI:0:16}
EXT=$T/srv/ext; mkdir -p $EXT
# the bases: the running one (TOP, as sysext assemble sees it) and the new release's (its files read by rudolf-update)
TOP=$T/top; NB=$T/newbase
for b in $TOP $NB; do mkdir -p $b/usr/bin $b/usr/share/rudolf $b/usr/lib/rudolf $b/lib/firmware; echo $ABI > $b/usr/share/rudolf/base-abi
	printf '%s/ext-%s-%%k\n%s/ext-%s\n' $EXT $A16 $EXT $A16 > $b/usr/share/rudolf/sysext-source; done
mkdir -p $TOP/lib/modules/$K1/kernel $TOP/lib/modules/$K2/kernel
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/keys RPK_LIBRARY_KEYS=$T/nolib RPK_SOURCES=$T/nosources
export RPK_BASE_ABI=$TOP/usr/share/rudolf/base-abi RPK_KERNEL=$K1 RPK_HEALTH=$T/health RPK_SYSEXT_SOURCE=$TOP/usr/share/rudolf/sysext-source
printf '#!/bin/sh\n[ "$1" = --health ] && shift\necho "$*" >> %s/hlog\n' $T > $T/health; chmod +x $T/health; : > $T/hlog
# ext NAME VERSION KERNEL KEY: an extension with a kernel module for KERNEL, signed by KEY, into its kernel's list
ext() { local d=$T/p/$1-$3; rm -rf $d; mkdir -p $d/lib/modules/$3/extra $EXT/ext-$A16-$3
	printf 'name = %s\nversion = %s\nkind = sysext\ntitle = %s\nsummary = test\nlicense = MIT\nbase = %s\nkernel = %s\n' $1 $2 $1 $ABI $3 > $d/PKGINFO
	echo "ko for $3" > $d/lib/modules/$3/extra/$1.ko
	python3 $TOOL build $d $EXT/ext-$A16-$3/$1.rpk --key $T/$4/rpk-signing.key >/dev/null && python3 $TOOL index $EXT/ext-$A16-$3 --key $T/k/rpk-signing.key --serial $(date +%s%N | cut -c1-12) >/dev/null; }
# rel SERIAL VERSION KERNEL: layers (squashfs superblocks over random bytes: nothing mounts them), signed list
sqfs() { python3 -c "
import sys,os,struct
h=bytearray(96);h[0:4]=b'hsqs';struct.pack_into('<I',h,12,1048576);struct.pack_into('<H',h,20,4);struct.pack_into('<HH',h,28,4,0);struct.pack_into('<Q',h,40,96+20000)
open(sys.argv[1],'wb').write(bytes(h)+os.urandom(20000))" "$1"; }
rel() { rm -rf $T/l; mkdir -p $T/l; for n in base chromium desktop modules; do sqfs $T/l/$n.sfs; done; head -c 20000 /dev/urandom > $T/l/vmlinuz
	python3 $I/systools/make_release.py --key $T/k/rpk-signing.key --layers $T/l --kernel $T/l/vmlinuz --out $T/o$1 --serial $1 --version $2 --kernel-version $3 >/dev/null || echo "make_release failed"
	mkdir -p $T/srv/RudolfOS/stable $T/srv/RudolfOS/files; cp $T/o$1/channel/* $T/srv/RudolfOS/stable/; cp -r $T/o$1/files/* $T/srv/RudolfOS/files/; }
PORT=8622; (cd $T/srv 2>/dev/null || mkdir -p $T/srv; cd $T/srv && exec python3 -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1) & SRV=$!
rel 2026120101 1.6.3 $K1
for i in $(seq 30); do python3 -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:$PORT/RudolfOS/stable/manifest.txt')" 2>/dev/null && break; timeout 0.3 tail -f /dev/null; done
OFF=http://127.0.0.1:$PORT/RudolfOS
mkdir -p $T/media/rudolf $T/sys; printf 'serial 2026110100\nversion 1.6.2\n' > $T/media/rudolf/release
for n in base chromium desktop modules; do sqfs $T/media/rudolf/$n.sfs; done
echo disc > $T/slot; echo "rudolf.boot=uefi" > $T/cmd; printf "/dev/nvme0n1 $T/media iso9660 ro 0 0\n/dev/nvme0n1p3 /persist ext4 rw 0 0\n" > $T/mounts; printf "url=$OFF/stable\n" > $T/conf
run() { RU_NOAUTOFETCH=1 RU_NOESP=1 RU_NOSLOTEFI=1 RU_OFFICIAL_URL=$OFF/stable RU_SYSD=$T/sys RU_MEDIA=$T/media RU_CONF=$T/conf RU_KEYS=$T/keys RU_EXTRA=$T/extra \
	RU_SLOT=$T/slot RU_CMDLINE=$T/cmd RU_MOUNTS=$T/mounts RU_SYSBLOCK=$T/sysblock RU_RPK=$T/rpk RU_RPK_ROOT=$T/root RU_EXT_BASE=$NB "$@" 2>&1; }
st() { sed -n "s/^$1=//p" $T/sys/state 2>/dev/null; }
started() { echo "$1" > $T/slot; run $T/ru boot-ok >/dev/null; }
# slot a: release 1 (kernel K1), no extension yet; then the extension installed for K1
o=$(run $T/ru download); started a
ok "0. setup: release 1 (Linux $K1) on slot a, with no extension: as before" "$([ "$(st good)" = a ] && echo 0)" "$o"
ext nvx 595.1 $K1 k; o=$($T/rpk install-file --system $EXT/ext-$A16-$K1/nvx.rpk 2>&1)
ok "...and the extension nvx installed for $K1" "$(grep -qx "kernel = $K1" $T/root/db/nvx.info && echo 0)" "$o"
# 1. release 2 (kernel K2), its build not published: held
rel 2026120102 1.6.3.1 $K2; o=$(run $T/ru download); rc=$?
ok "1. an update to a release with another kernel whose build of nvx is not published: held, nothing scheduled" "$([ $rc = 10 ] && [ -z "$(st next)" ] && [ ! -e $T/sys/b/complete ] && [ ! -e $T/sys/b.new ] && echo 0)" "$rc $o"
ok "...it says why, and how to update anyway" "$(echo "$o" | grep -q "Held: Rudolf OS 1.6.3.1 is not installed yet, so that it does not start without nvx: nvx: no build for Linux $K2 on this base is published yet" && echo "$o" | grep -q 'Update anyway' && echo 0)" "$o"
j=$(run $T/ru status | python3 -c "import json,sys;h=json.load(sys.stdin)['held'];print(h['serial'],h['names'],h['anyway'],h['why'])")
ok "...Settings sees it (status: held, its serial, the extension, why)" "$([ "$j" = "2026120102 nvx False nvx: no build for Linux $K2 on this base is published yet" ] && echo 0)" "$j"
ok "...the health log says it once (the next check does not repeat it)" "$(run $T/ru download >/dev/null; [ "$(grep -c 'the update to 1.6.3.1 waits' $T/sys/health.log)" = 1 ] && echo 0)" "$(cat $T/sys/health.log 2>&1)"
ok "...the running slot keeps its own build (for a roll-back to it)" "$(cmp -s $T/sys/a/ext/nvx.rpk $T/root/store/nvx.rpk && echo 0)"
# 2. a tampered build, and one signed by another key
ext nvx 595.1 $K2 k; printf 'x' | dd of=$EXT/ext-$A16-$K2/nvx.rpk bs=1 seek=300 conv=notrunc 2>/dev/null
o=$(run $T/ru download); rc=$?
ok "2. a tampered build (not the SHA-256 its signed list gives): refused, held" "$([ $rc = 10 ] && [ -z "$(st next)" ] && echo "$o" | grep -q 'nvx: the download does not match the signed list' && echo 0)" "$rc $o"
ext nvx 595.1 $K2 other; o=$(run $T/ru download); rc=$?
ok "...one signed by a key that is not the release key: refused, held" "$([ $rc = 10 ] && [ -z "$(st next)" ] && echo "$o" | grep -q "nvx: the signature is not from a trusted key" && echo 0)" "$rc $o"
ext nvx 595.1 $K1 k; mkdir -p $EXT/ext-$A16-$K2; cp $EXT/ext-$A16-$K1/nvx.rpk $EXT/ext-$A16-$K1/index.* $EXT/ext-$A16-$K2/
o=$(run $T/ru download); rc=$?
ok "...one built for another kernel listed under this one: refused, held" "$([ $rc = 10 ] && echo "$o" | grep -q "nvx: it was built for Linux $K1, this computer runs $K2" && echo 0)" "$rc $o"
# 3. published: staged before the switch
ext nvx 595.1 $K2 k; o=$(run $T/ru download); rc=$?
ok "3. its build published: downloaded, staged in the new slot before it is ready, the hold lifted" "$([ $rc = 0 ] && [ "$(st next)" = b ] && [ -f $T/sys/b/ext/nvx.rpk ] && [ -e $T/sys/b/complete ] && [ ! -e $T/sys/held.txt ] && echo 0)" "$rc $o"
ok "...it says so" "$(echo "$o" | grep -q 'system extension nvx 595.1: its build for the new release is ready' && echo "$o" | grep -q 'Ready: Rudolf OS 1.6.3.1' && echo 0)" "$o"
ok "...the staged file is the published build for $K2 (byte for byte)" "$(cmp -s $T/sys/b/ext/nvx.rpk $EXT/ext-$A16-$K2/nvx.rpk && echo 0)"
# 4. the first start of slot b: its own build put in place by sysext assemble; a roll-back to a: a's
mkdir -p $T/bin; printf '#!/bin/sh\nexit 0\n' > $T/bin/depmod; chmod +x $T/bin/depmod
asm() { rm -rf $T/run; mkdir -p $T/run; echo $1 > $T/sl; RPK_KERNEL=$2 SYSEXT_TOP=$TOP SYSEXT_RUN=$T/run/ext SYSEXT_RPK=$T/rpk SYSEXT_KVER=$2 SYSEXT_HEALTH="$T/health extension" \
	SYSEXT_CMDLINE=$T/cmd SYSEXT_TEST_PATH=$T/bin SYSEXT_SLOTF=$T/sl SYSEXT_SYSD=$T/sys unshare -m sh -c "sh $SX assemble; cat $TOP/lib/modules/$2/extra/nvx.ko 2>&1" 2>&1; }
good() { SYSEXT_RUN=$T/run/ext sh $SX good; }   # (the desktop answered at that start)
o=$(asm b $K2); good
ok "4. slot b's first start (Linux $K2): its own build put in place and used (the module for $K2 laid over)" "$(grep -qx "kernel = $K2" $T/root/db/nvx.info && echo "$o" | grep -qx "ko for $K2" && grep -q '^nvx	595.1	in-use' $T/run/ext/state && echo 0)" "$o $(cat $T/run/ext/state 2>&1)"
ok "...said in the health log" "$(grep -q "the system extension nvx: this system's own build put in place" $T/hlog && echo 0)" "$(cat $T/hlog)"
started b; run $T/ru rollback >/dev/null; o=$(asm a $K1); good
ok "...a roll-back to slot a (Linux $K1): a's own build back in place and used" "$([ "$(st good)" = a ] && grep -qx "kernel = $K1" $T/root/db/nvx.info && echo "$o" | grep -qx "ko for $K1" && echo 0)" "$(st good) $o"
echo "rudolf.boot=uefi rudolf.recovery=1" > $T/cmd; o=$(asm a $K1); echo "rudolf.boot=uefi" > $T/cmd
ok "...Recovery mode uses no extension (and puts none in place)" "$(grep -q '^start	Recovery mode starts without system extensions' $T/run/ext/state && ! echo "$o" | grep -q "^ko for" && echo 0)" "$o"
# 5. Update anyway
echo a > $T/slot; rel 2026120103 1.6.3.2 $K1-2; mkdir -p $TOP/lib/modules/$K1-2/kernel; o=$(run $T/ru download); rc=$?
o2=$(run $T/ru anyway); o3=$(run $T/ru download); rc3=$?
ok "5. Update anyway, using the open driver until it is ready: held, then downloaded without it" "$([ $rc = 10 ] && [ $rc3 = 0 ] && [ "$(st next)" = b ] && [ ! -e $T/sys/b/ext/nvx.rpk ] && echo "$o3" | grep -q 'Updating anyway, as asked' && echo 0)" "$rc $rc3 $o2 $o3"
ok "...for that release only (the setting names its serial)" "$(grep -qx 'extanyway=2026120103' $T/conf && echo 0)" "$(cat $T/conf)"
started b; o=$(RPK_KERNEL=$K1-2 run $T/ru ext-catchup); rc=$?
ok "...after the switch, ext-catchup: not published yet, said" "$([ $rc = 1 ] && echo "$o" | grep -q 'Not published yet' && echo 0)" "$rc $o"
ext nvx 595.1 $K1-2 k; o=$(RPK_KERNEL=$K1-2 run $T/ru ext-catchup); rc=$?
ok "...published: kept in the running slot, in use after the next restart" "$([ $rc = 0 ] && [ -f $T/sys/b/ext/nvx.rpk ] && echo "$o" | grep -q 'Ready: nvx' && echo 0)" "$rc $o"
o=$(asm b $K1-2); good; ok "...and put in place at that restart" "$(grep -qx "kernel = $K1-2" $T/root/db/nvx.info && echo 0)" "$o"
# 6. the request path, read
U=$I/sys/rudolf-updates.c; D=$I/sys/rudolfd.c
ok "6. the updates helper allows anyway (no argument), said in the health log; rudolfd's POST sys/anyway runs it, then the download job" \
	"$(grep -q '"boot-ok", "anyway", NULL' $U && grep -q '"to-stable", "anyway", NULL' $U && grep -q 'if (!strcmp(w, "anyway") && post)' $D && echo 0)"
echo "$P/$((P+F)) passed"; [ $F = 0 ]
