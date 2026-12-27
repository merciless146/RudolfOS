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
W=$R/.github/workflows/rudolf-release3.yml; X=$I/systools/ci_exts.sh
ok "5. rudolf-release3.yml builds the extensions after the release and publishes them (packages, then their list) before the release and the beta's list" "$(awk '/name: System extensions for this release/{a=NR} /gh release upload "\$EXT_TAG" ext\/\*.rpk/{u=NR} /gh release create "r\$S" out\/files/{c=NR} /cp out\/channel\/manifest.txt out\/channel\/manifest.sig "\$RUNNER_TEMP\/pages\/\$L\/"/{b=NR} END{print (a&&u&&c&&b&&a<u&&u<c&&c<b)?1:0}' $W)"
ok "5b. that list is the betas' in an ordinary build, and only a repair of stable has another (1.6.5: \$L)" "$(sed -n '/- name: Publish/,/run:/p' "$W" | grep -qF "L: \"\${{ inputs.fix != '' && 'fix' || 'beta' }}\"" && echo 1)"
ok "...with the run's own keys (the release key, the Secure Boot key for the modules), forgotten at the end" "$(grep -q 'MODSIGN_KEY: ${{ runner.temp }}/sb.key' $W && grep -q 'KEYFILE: ${{ runner.temp }}/rpk.key' $W && echo 1)$(tail -3 $W | grep -q 'rm -f "$RUNNER_TEMP/rpk.key" "$RUNNER_TEMP/sb.key"' && echo 1)"
ok "...a failure is said in the release's notes, and the promote step checks extpromote.sh" "$(grep -q 'System extensions not built for this release' $W && grep -q 'iso/systools/extpromote.sh' $W && echo 1)"
ok "...ci_exts.sh builds the recipes marked every_release, NVIDIA's driver among them" "$(grep -q '"every_release": true' $I/ext/nvidia-driver/recipe.json && grep -q 'every_release' $X && echo 1)"
ok "6. ci_release.sh writes sysext-source: the Library's %k line first, then the release's, then the base's own" "$(grep -q "printf '%s-%%k\\\\n%s-%%k\\\\n%s\\\\n' \"\$EXL\" \"\$EXR\" \"\$EXR\"" $I/systools/ci_release.sh && grep -q 'EXL=https://github.com/${GITHUB_REPOSITORY_OWNER:-merciless146}/rudolfos-library/releases/download/ext-' $I/systools/ci_release.sh && echo 1)"
# 7. the Library as host (item 4): hosting only. Its key never signs for the system.
python3 $TOOL keygen $T/lib >/dev/null; export RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub; rm -rf $T/root
L=$T/library/ext-0123456789abcdef; repo $L-$KV nvx 595.3 $KV
printf '%s-%%k\n%s-%%k\n' $L $B > $T/sysext-source; $T/rpk refresh >/dev/null 2>&1; s=$($T/rpk sysext-status)
ok "7. a list on the Library signed by the release key (the same files, hosted): offered, and named first" "$(has "$s" '"name":"nvx","version":"595.3"')" "$s"
o=$($T/rpk install --system nvx 2>&1); r=$?
ok "...installed from there, as the release key's (signed = system)" "$([ $r = 0 ] && echo 1)$(grep -qx 'signed = system' $T/root/db/nvx.info && echo 1)" "$r $o"
$T/rpk remove --system nvx >/dev/null 2>&1
# the Library key signing the list, and the package
lsign() { d=$T/p/$2-$3; rm -rf $d; mkdir -p $d $1; printf 'name = %s\nversion = %s\nkind = %s\ntitle = %s\nsummary = test\nlicense = MIT\nbase = %s\n' $2 $3 $4 $2 $ABI > $d/PKGINFO
	shift 4; for fc in "$@"; do f=${fc%%=*}; mkdir -p $d/$(dirname $f); printf '%s\n' "${fc#*=}" > $d/$f; done; }
lsign $L-$KV nvx 595.9 sysext lib/modules/$KV/extra/nvx.ko=ko; echo "kernel = $KV" >> $T/p/nvx-595.9/PKGINFO
python3 $TOOL build $T/p/nvx-595.9 $L-$KV/nvx.rpk --key $T/lib/rpk-signing.key >/dev/null; python3 $TOOL index $L-$KV --key $T/lib/rpk-signing.key --serial 5 >/dev/null
$T/rpk refresh >/dev/null 2>&1; s=$($T/rpk sysext-status); o=$($T/rpk install --system nvx 2>&1)
ok "8. a list on the Library signed by the Library key: its extension (595.9) never offered" "$(has "$s" '595.9' | tr 01 10)" "$s"
o=$($T/rpk install-file --system $L-$KV/nvx.rpk 2>&1); r=$?
ok "...an extension signed only by the Library key: refused" "$([ $r != 0 ] && echo 1)$(has "$o" "must be signed by Rudolf OS's release key")$([ ! -e $T/root/db/nvx.info ] && echo 1)" "$r $o"
lsign $T/lp kmod 1.0 addon usr/share/x/evil.ko=ko; python3 $TOOL build $T/p/kmod-1.0 $T/lp/kmod.rpk --key $T/lib/rpk-signing.key >/dev/null
o=$($T/rpk install-file $T/lp/kmod.rpk 2>&1); r=$?
ok "...a kernel module in a Library package (of the desktop's kinds): refused" "$([ $r != 0 ] && echo 1)$(has "$o" 'never hold kernel modules')$([ ! -e $T/root/db/kmod.info ] && echo 1)" "$r $o"
lsign $T/lp kz 1.0 addon usr/share/x/m.ko.zst=ko; python3 $TOOL build $T/p/kz-1.0 $T/lp/kz.rpk --key $T/lib/rpk-signing.key >/dev/null
o=$($T/rpk install-file $T/lp/kz.rpk 2>&1); r=$?; ok "...compressed too (.ko.zst)" "$([ $r != 0 ] && echo 1)$(has "$o" 'never hold kernel modules')" "$r $o"
lsign $T/lp prog 1.0 cli bin/prog=x; python3 $TOOL build $T/p/prog-1.0 $T/lp/prog.rpk --key $T/lib/rpk-signing.key >/dev/null
o=$($T/rpk install-file $T/lp/prog.rpk 2>&1); r=$?
ok "...a program in a Library package: refused" "$([ $r != 0 ] && echo 1)$(has "$o" 'can only hold files for the desktop')" "$r $o"
lsign $T/lp fine 1.0 addon usr/share/x/readme=hi; python3 $TOOL build $T/p/fine-1.0 $T/lp/fine.rpk --key $T/lib/rpk-signing.key >/dev/null
o=$($T/rpk install-file $T/lp/fine.rpk 2>&1); r=$?; ok "...while a Library package for the desktop still installs" "$([ $r = 0 ] && echo 1)" "$r $o"
ok "...and rudolf-update never reads the Library's keys" "$(grep -q 'library-keys' $I/sys/rudolf-update.c && echo 0 || echo 1)"
# libhost.sh: without the owner's token nothing is uploaded, and it says so; with it, the packages before their list
mkdir -p $T/gh $T/hd; printf '#!/bin/sh\necho "gh $*" >> %s/gh.log\n[ "$1 $2" = "release view" ] && exit 1\nexit 0\n' $T > $T/gh/gh; chmod +x $T/gh/gh
cp $B-$KV/nvx.rpk $B-$KV/index.* $T/hd/
o=$(PATH=$T/gh:$PATH LIB_TOKEN= sh $I/systools/libhost.sh ext-x-$KV $T/hd notes 2>&1); r=$?
ok "9. libhost.sh without LIBRARY_RELEASE_TOKEN: nothing uploaded, said in a clear line, the release goes on" "$([ $r = 0 ] && echo 1)$(has "$o" 'LIBRARY_RELEASE_TOKEN is not set')$([ ! -e $T/gh.log ] && echo 1)" "$o"
o=$(PATH=$T/gh:$PATH LIB_TOKEN=stand-in-not-a-token GITHUB_REPOSITORY_OWNER=someone sh $I/systools/libhost.sh ext-x-$KV $T/hd notes 2>&1); r=$?
ok "...with it: to OWNER/rudolfos-library, the packages first, then their signed list" "$([ $r = 0 ] && echo 1)$(awk '/upload ext-x-.*nvx.rpk/{a=NR} /upload ext-x-.*index.txt/{b=NR} END{print (a&&b&&a<b)?1:0}' $T/gh.log)$(grep -q -- '--repo someone/rudolfos-library' $T/gh.log && echo 1)" "$o $(cat $T/gh.log)"
ok "...and never prints the token" "$(has "$o" 'stand-in-not-a-token' | tr 01 10)" "$o"
W=$R/.github/workflows/rudolf-release3.yml
ok "...the release workflow passes the release environment's LIBRARY_RELEASE_TOKEN only to that step" "$([ "$(grep -c 'secrets.LIBRARY_RELEASE_TOKEN' $W)" = 1 ] && grep -q 'LIB_TOKEN="$LIBRARY_RELEASE_TOKEN" sh iso/systools/libhost.sh' $W && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
