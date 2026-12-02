#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 19, item 1): the system extensions built with every release. rpk (built from sys/rpk.c)
# with throw-away keys made here: sysext-source's "%k" line names the list for this computer's kernel (ext-ABI16-KVER), the
# one built by hand for the base after it; another kernel's list is not read; a kernel name that is not a plain name is not
# put in a web address. systools/extpromote.sh: a beta is promoted only when every extension stable has is built for it.
# The release workflow's own steps (ci_exts.sh, the publishing order, the notes) are checked by reading them.
# Needs mksquashfs and python3's cryptography.   sh extrel163_t.sh
command -v mksquashfs >/dev/null || { echo "SKIP: needs mksquashfs (squashfs-tools)"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); I=$HERE/../..; TOOL=$I/pkgtools/rpk-tool.py; R=$I/..
T=$(mktemp -d /tmp/extrel163.XXXXXX); trap 'rm -rf $T' EXIT
gcc -O2 -o $T/rpk $I/sys/rpk.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
python3 $TOOL keygen $T/sys >/dev/null || { echo "FAIL keygen"; exit 1; }
KV=6.18.9-test; ABI=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef; mkdir -p $T/top
echo $ABI > $T/abi
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/nolib RPK_SOURCES=$T/sources
export RPK_BASE_ABI=$T/abi RPK_KERNEL=$KV RPK_HEALTH=$T/health RPK_SYSEXT_SOURCE=$T/sysext-source
printf '#!/bin/sh\nexit 0\n' > $T/health; chmod +x $T/health; : > $T/sources
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
# repo DIR NAME VERSION [KERNEL]: an extension signed by the system key, listed in DIR's signed list
repo() { d=$T/p/$2-$3; rm -rf $d; mkdir -p $d $1/x
	printf 'name = %s\nversion = %s\nkind = sysext\ntitle = %s\nsummary = test\nlicense = MIT\nbase = %s\n' $2 $3 $2 $ABI > $d/PKGINFO
	if [ -n "$4" ]; then echo "kernel = $4" >> $d/PKGINFO; mkdir -p $d/lib/modules/$4/extra; echo ko > $d/lib/modules/$4/extra/$2.ko; else mkdir -p $d/usr/bin; echo x > $d/usr/bin/$2; fi
	python3 $TOOL build $d $1/$2.rpk --key $T/sys/rpk-signing.key >/dev/null && python3 $TOOL index $1 --key $T/sys/rpk-signing.key --serial 1 >/dev/null; }
B=$T/rel/ext-0123456789abcdef
repo $B-$KV nvx 595.1 $KV; repo $B-6.18.8-test nvx 595.2 6.18.8-test; repo $B usbx 1.0
printf '%s-%%k\n%s\n' $B $B > $T/sysext-source
$T/rpk refresh >/dev/null 2>&1; s=$($T/rpk sysext-status)
ok "1. sysext-source's %k line: the list for this computer's kernel is read, and the one built by hand for the base" "$(has "$s" '"name":"nvx","version":"595.1"')$(has "$s" '"name":"usbx","version":"1.0"')" "$s"
ok "...not another kernel's (595.2 is for 6.18.8: never offered here)" "$(has "$s" '595.2' | tr 01 10)" "$s"
o=$($T/rpk install --system nvx 2>&1); r=$?
ok "...and it installs from there: the build for this kernel" "$([ $r = 0 ] && echo 1)$(grep -qx 'kernel = '$KV $T/root/db/nvx.info && echo 1)" "$r $o"
s=$(RPK_KERNEL=6.18.8-test $T/rpk sysext-status 2>&1); o=$(RPK_KERNEL=6.18.8-test $T/rpk refresh 2>&1); s=$(RPK_KERNEL=6.18.8-test $T/rpk sysext-status)
ok "2. with RPK_KERNEL set to another kernel (rudolf-update, for the slot it installs), that kernel's list" "$(has "$s" '"name":"nvx","version":"595.2"')" "$o $s"
s=$(RPK_KERNEL='../../x' $T/rpk sysext-status); o=$(RPK_KERNEL='a/b' $T/rpk refresh 2>&1)
av=$(printf '%s' "$s" | python3 -c "import json,sys;print(' '.join(p['name'] for p in json.load(sys.stdin)['available']))")
ok "3. a kernel name that is not a plain name is never put in the address (only the base's list is read)" "$([ "$av" = usbx ] && echo 1)$(has "$o" '..' | tr 01 10)" "$av / $o"
# extpromote.sh
P=$I/systools/extpromote.sh; printf 'tag ext-x\nbuilt nvidia-driver 595.112.07 214958080 2700s\n' > $T/old.txt
printf 'tag ext-y\nkept nvidia-driver 595.112.07\n' > $T/new1.txt; printf 'tag ext-y\nfailed nvidia-driver 595.112.07 nvidia: the kernel tree is 6.18.10-rudolf, not 6.18.11-rudolf\n' > $T/new2.txt
o1=$(sh $P $T/old.txt $T/new1.txt); r1=$?; o2=$(sh $P $T/old.txt $T/new2.txt); r2=$?; o3=$(sh $P $T/old.txt $T/none.txt); r3=$?; o4=$(sh $P $T/none.txt $T/new2.txt); r4=$?
ok "4. promote: stable's extensions built for the new release too: allowed" "$([ $r1 = 0 ] && echo 1)" "$r1 $o1"
ok "...one that failed for it: refused, saying which and why" "$([ $r2 = 1 ] && echo 1)$(has "$o2" 'nvidia-driver (nvidia: the kernel tree is')" "$r2 $o2"
ok "...a release with no extensions.txt (its extensions step never finished): refused" "$([ $r3 = 1 ] && echo 1)$(has "$o3" 'no extensions.txt')" "$r3 $o3"
ok "...stable has none (before Part 19): nothing to lose, allowed" "$([ $r4 = 0 ] && echo 1)" "$r4 $o4"
# the release workflow, read
W=$R/.github/workflows/rudolf-release.yml; X=$I/systools/ci_exts.sh
ok "5. rudolf-release.yml builds the extensions after the release and publishes them (packages, then their list) before the release and the beta's list" "$(awk '/name: System extensions for this release/{a=NR} /gh release upload "\$EXT_TAG" ext\/\*.rpk/{u=NR} /gh release create "r\$S" out\/files/{c=NR} /cp out\/channel\/manifest.txt out\/channel\/manifest.sig "\$RUNNER_TEMP\/pages\/beta/{b=NR} END{print (a&&u&&c&&b&&a<u&&u<c&&c<b)?1:0}' $W)"
ok "...with the run's own keys (the release key, the Secure Boot key for the modules), forgotten at the end" "$(grep -q 'MODSIGN_KEY: ${{ runner.temp }}/sb.key' $W && grep -q 'KEYFILE: ${{ runner.temp }}/rpk.key' $W && echo 1)$(tail -3 $W | grep -q 'rm -f "$RUNNER_TEMP/rpk.key" "$RUNNER_TEMP/sb.key"' && echo 1)"
ok "...a failure is said in the release's notes, and the promote step checks extpromote.sh" "$(grep -q 'System extensions not built for this release' $W && grep -q 'iso/systools/extpromote.sh' $W && echo 1)"
ok "...ci_exts.sh builds the recipes marked every_release, NVIDIA's driver among them" "$(grep -q '"every_release": true' $I/ext/nvidia-driver/recipe.json && grep -q 'every_release' $X && echo 1)"
ok "6. ci_release.sh writes sysext-source with the %k line first, the base's own second" "$(grep -q "printf '%s-%%k\\\\n%s\\\\n' \"\$EXR\" \"\$EXR\"" $I/systools/ci_release.sh && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
