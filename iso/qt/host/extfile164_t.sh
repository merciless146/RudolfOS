#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 2): a system extension from a file. rpk (built from sys/rpk.c) with throw-away keys made
# here (a "system" key standing in for the release key, a Library key, a key added with "rpk key add", a stranger's key),
# /usr/lib/rudolf/sysext over a stand-in system root in a private mount namespace, and rudolfd's sysext/file requests
# (fixtures/sysextapi.c with the real rpk): rpk sysext-look (every check of an install, what it holds, nothing written),
# rpk ext add (the question; --yes for scripts; root only; --sha the very file), one signed by another key, one byte
# changed, another base or kernel, one replacing a file of Rudolf OS's own (/usr/bin/rudolf-settings) or another
# extension's, applied at the next start and seen in the list, one whose apply fails left out with the computer started,
# removal, the security log (the key, the files), the boot entry Start without system extensions; and Settings' row of it, the
# page's (desktop/sysext60.js, qt/shell2/extfile164_t.js) against the native one (sys/apps/settings_upd.c), the same words and
# the same three requests. Never the release key.
# Needs root (loop devices, mount namespaces), mksquashfs and python3's cryptography.   sh extfile164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v mksquashfs >/dev/null || { echo "SKIP: needs mksquashfs (squashfs-tools)"; exit 0; }
[ -z "$XF_INNER" ] && exec env XF_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); I=$HERE/../..; TOOL=$I/pkgtools/rpk-tool.py; SX=$I/sys/root/usr/lib/rudolf/sysext
T=$(mktemp -d /tmp/extfile164.XXXXXX); chmod 755 $T
trap 'for m in $(grep " $T/" /proc/mounts | cut -d" " -f2 | sort -r); do umount -l $m 2>/dev/null; done; rm -rf $T' EXIT
gcc -O2 -o $T/rpk $I/sys/rpk.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
for k in sys lib added stranger; do python3 $TOOL keygen $T/$k >/dev/null; done
KV=6.18.67-test; ABI=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
TOP=$T/top; mkdir -p $TOP/usr/bin $TOP/usr/share/rudolf $TOP/usr/lib/rudolf $TOP/lib/firmware $TOP/lib/modules/$KV/kernel
echo base > $TOP/usr/bin/base-tool; echo settings > $TOP/usr/bin/rudolf-settings; echo $ABI > $TOP/usr/share/rudolf/base-abi
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources
export RPK_BASE_ABI=$TOP/usr/share/rudolf/base-abi RPK_KERNEL=$KV RPK_HEALTH=$T/health RPK_SYSROOT=$TOP RPK_SYSEXT_RUN=$T/run/ext
export SYSEXT_TOP=$TOP SYSEXT_RUN=$T/run/ext SYSEXT_RPK=$T/rpk SYSEXT_KVER=$KV SYSEXT_HEALTH="$T/health extension" SYSEXT_CMDLINE=$T/cmdline SYSEXT_TEST_PATH=$T/bin
printf '#!/bin/sh\n[ "$1" = --health ] && shift\necho "$*" >> %s/hlog\n' $T > $T/health; chmod +x $T/health; : > $T/hlog
mkdir -p $T/bin; printf '#!/bin/sh\necho "depmod $*" >> %s/depmod.log\n' $T > $T/bin/depmod; chmod +x $T/bin/depmod
echo quiet > $T/cmdline; : > $T/sources
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
no() { [ "$1" = 1 ] && echo 0 || echo 1; }
# mk NAME VERSION KEY "PKGINFO lines" FILE=CONTENT...   an extension laid out and signed (the base ABI unless given)
mk() { n=$1; v=$2; k=$3; extra=$4; shift 4; d=$T/p/$n-$v; rm -rf $d; mkdir -p $d
	printf 'name = %s\nversion = %s\nkind = %s\ntitle = %s extension\nsummary = test\nlicense = MIT\n' $n $v "${KIND:-sysext}" $n > $d/PKGINFO
	case "$extra" in *base*) ;; *) echo "base = $ABI" >> $d/PKGINFO;; esac; [ -n "$extra" ] && printf '%s\n' "$extra" >> $d/PKGINFO
	for fc in "$@"; do f=${fc%%=*}; mkdir -p $d/$(dirname $f); printf '%s\n' "${fc#*=}" > $d/$f; case $f in *.start|usr/bin/*) chmod 755 $d/$f;; esac; done
	python3 $TOOL build $d $T/$n-$v.rpk --key $T/$k/rpk-signing.key >/dev/null || echo "mk $n failed"; }
asm() { rm -rf $T/run; mkdir -p $T/run; unshare -m sh -c "sh $SX assemble; $1" 2>&1; }
state() { cat $T/run/ext/state 2>/dev/null; }
nothing() { [ -z "$(ls $T/root/db $T/root/store 2>/dev/null | grep -v '^$\|:$')" ] && echo 1 || echo 0; }

# 1. the look: every check, what it holds, nothing written
mk hello 1.0 sys "kernel = $KV" usr/bin/hello-ext=hello usr/share/hello/readme=r lib/firmware/hello.bin=fw lib/modules/$KV/extra/hello.ko=ko usr/lib/rudolf/ext.d/hello.start='echo started > '$T'/hello.mark'
o=$($T/rpk sysext-look $T/hello-1.0.rpk 2>$T/err); r=$?
ok "1. rpk sysext-look: a good extension, what it holds (files, kernel modules, start script, the key, its SHA-256)" "$([ $r = 0 ] && echo 1)$(has "$o" '"ok":true,"name":"hello","version":"1.0"')$(has "$o" '"files":5,"modules":1,"start":true')$(has "$o" "\"key\":\"$(cat $T/sys/rpk-signing.pub)\"")$(has "$o" '"releaseKey":true')$(has "$o" "\"sha256\":\"$(sha256sum $T/hello-1.0.rpk | cut -c1-64)\"")$(has "$o" '"/usr/bin/hello-ext"')$(has "$o" '"installed":null')" "$r $o $(cat $T/err)"
ok "...and nothing written (no package stored, nothing in the list)" "$(nothing)$([ ! -e $T/root/sysext/files/hello ] && echo 1)" "$(ls -R $T/root)"
# 2. rpk ext add: the question
o=$(echo n | $T/rpk ext add $T/hello-1.0.rpk 2>&1); r=$?
ok "2. rpk ext add from a script without --yes: says what it holds, installs nothing (no one was asked)" "$([ $r != 0 ] && echo 1)$(has "$o" 'hello extension 1.0')$(has "$o" "signed by Rudolf OS's release key")$(has "$o" '5 files')$(has "$o" 'kernel modules')$(has "$o" 'start script')$(has "$o" 'Add --yes')$(nothing)" "$r $o"
o=$(script -qec "sh -c 'echo n | $T/rpk ext add $T/hello-1.0.rpk'" /dev/null 2>&1 </dev/null); o2=$(printf 'n\n' > $T/ans; script -qec "$T/rpk ext add $T/hello-1.0.rpk" /dev/null < $T/ans 2>&1)
ok "...on a terminal it asks, and No installs nothing" "$(has "$o2" 'Install it?')$(has "$o2" 'Not installed.')$(nothing)" "$o2"
o=$(env -u RPK_ROOT setpriv --reuid=65534 --regid=65534 --clear-groups $T/rpk ext add --yes $T/hello-1.0.rpk 2>&1); r=$?
ok "...not root: refused (an administrator adds a system extension; the page's way is Settings)" "$([ $r != 0 ] && echo 1)$(has "$o" 'run rpk ext add as root')$(nothing)" "$r $o"
cp $T/hello-1.0.rpk $T/hello-copy.rpk; o=$($T/rpk ext add --yes --sha $(printf '%064d' 0) $T/hello-copy.rpk 2>&1); r=$?
ok "...--sha: another file than the one shown is refused" "$([ $r != 0 ] && echo 1)$(has "$o" 'the file changed after it was checked')$(nothing)" "$r $o"
o=$($T/rpk ext add --yes $T/hello-1.0.rpk 2>&1); r=$?
ok "3. rpk ext add --yes: installed, in use after the next restart" "$([ $r = 0 ] && echo 1)$(has "$o" 'Installed the system extension hello 1.0')$(grep -qx 'signed = system' $T/root/db/hello.info && echo 1)" "$r $o"
ok "...the security log: from a file, the key that signed it, its files (all listed)" "$(grep -q "^extension installed the system extension hello 1.0 from a file (in use after a restart; signed by the release key $(cut -c1-12 $T/sys/rpk-signing.pub)..., 5 files, kernel modules, a start script, listed in $T/root/sysext/files/hello)" $T/hlog && echo 1)$(grep -qx /usr/bin/hello-ext $T/root/sysext/files/hello && grep -qx /lib/modules/$KV/extra/hello.ko $T/root/sysext/files/hello && echo 1)" "$(cat $T/hlog; cat $T/root/sysext/files/hello)"
o=$(asm "cat $TOP/usr/bin/hello-ext $TOP/lib/firmware/hello.bin $TOP/usr/bin/base-tool")
s=$(RPK_SYSEXT_STATE=$T/run/ext/state $T/rpk sysext-status)
ok "...applied at the next start (its files over the base, the start script ran) and in Settings' list, in use" "$(has "$o" "hello
fw
base")$([ -e $T/hello.mark ] && echo 1)$(state | grep -q '^hello	1.0	in-use' && echo 1)$(has "$s" '"name":"hello","version":"1.0"')$(has "$s" '"state":"in-use"')" "$o $(state) $s"
sh $SX good >/dev/null
# 4. refused, before anything is written
for k in lib added stranger; do mk k$k 1.0 $k "" usr/bin/k$k=x; done; $T/rpk key add "$(cat $T/added/rpk-signing.pub)" >/dev/null
o1=$($T/rpk sysext-look $T/klib-1.0.rpk 2>/dev/null); o2=$($T/rpk ext add --yes $T/kadded-1.0.rpk 2>&1); o3=$($T/rpk ext add --yes $T/kstranger-1.0.rpk 2>&1)
ok "4. signed by a Library key, a key added with rpk key add, or anyone else's: refused, nothing written" "$(has "$o1" '"ok":false')$(has "$o1" "release key")$(has "$o2" "release key")$(has "$o3" 'not from a trusted key')$(has "$o3" 'Nothing was installed')$([ "$(ls $T/root/db)" = "hello.info" ] && echo 1)" "$o1 / $o2 / $o3"
cp $T/hello-1.0.rpk $T/bad.rpk; sz=$(stat -c %s $T/bad.rpk); off=$((sz / 3)); b=$(dd if=$T/bad.rpk bs=1 skip=$off count=1 2>/dev/null | od -An -tu1 | tr -d ' ')
printf "$(printf '\\%03o' $(((b + 1) % 256)))" | dd of=$T/bad.rpk bs=1 seek=$off conv=notrunc 2>/dev/null; : > $T/hlog
mv $T/root/db/hello.info $T/hello.info.keep; mv $T/root/store/hello.rpk $T/hello.rpk.keep
o=$($T/rpk sysext-look $T/bad.rpk 2>/dev/null); o2=$($T/rpk ext add --yes $T/bad.rpk 2>&1)
ok "5. one byte changed: refused before anything is written (the look and ext add), said in the security log" "$(has "$o" '"ok":false,"why":"the signature is not from a trusted key"')$(has "$o2" 'Nothing was installed')$(nothing)$(grep -q 'refused a system extension from a file before anything was written' $T/hlog && echo 1)" "$o / $o2 / $(cat $T/hlog)"
mv $T/hello.info.keep $T/root/db/hello.info; mv $T/hello.rpk.keep $T/root/store/hello.rpk
mk oth 1.0 sys "base = ffff" usr/bin/oth=x; mk kold 1.0 sys "kernel = 6.1.0-old" lib/modules/6.1.0-old/extra/x.ko=ko
o1=$($T/rpk ext add --yes $T/oth-1.0.rpk 2>&1); o2=$($T/rpk sysext-look $T/kold-1.0.rpk 2>/dev/null)
ok "6. built for another base, or another kernel: refused" "$(has "$o1" 'built for another Rudolf OS base')$(has "$o2" 'built for Linux 6.1.0-old')$([ ! -e $T/root/db/oth.info ] && [ ! -e $T/root/db/kold.info ] && echo 1)" "$o1 / $o2"
mk rset 1.0 sys "" usr/bin/rset-helper=x usr/bin/rudolf-settings=evil
o=$($T/rpk ext add --yes $T/rset-1.0.rpk 2>&1); o2=$($T/rpk sysext-look $T/rset-1.0.rpk 2>/dev/null)
ok "7. one that would replace /usr/bin/rudolf-settings: refused (an extension adds, never replaces)" "$(has "$o" 'it would replace /usr/bin/rudolf-settings, which Rudolf OS itself has')$(has "$o2" '"ok":false')$([ ! -e $T/root/db/rset.info ] && echo 1)" "$o / $o2"
mk sneak 1.0 sys "" usr/bin/hello-ext=evil; o=$(asm "$T/rpk ext add --yes $T/sneak-1.0.rpk 2>&1")
ok "...and one with a file an extension in use has" "$(has "$o" 'the system extension hello already has /usr/bin/hello-ext')$([ ! -e $T/root/db/sneak.info ] && echo 1)" "$o"
mk hello 1.1 sys "kernel = $KV" usr/bin/hello-ext=hello2 lib/firmware/hello.bin=fw lib/modules/$KV/extra/hello.ko=ko usr/lib/rudolf/ext.d/hello.start='echo started > '$T'/hello.mark'
o=$(asm "$T/rpk sysext-look $T/hello-1.1.rpk 2>/dev/null; $T/rpk ext add --yes $T/hello-1.1.rpk 2>&1")
ok "...but its own update, while it is in use, is not a clash (the base is read under the extensions)" "$(has "$o" '"installed":"1.0"')$(has "$o" 'Installed the system extension hello 1.1')$(grep -q 'updated the system extension hello from 1.0 to 1.1 from a file' $T/hlog && echo 1)" "$o"
KIND=app mk anapp 1.0 sys "" bin/x=x; o=$($T/rpk ext add --yes $T/anapp-1.0.rpk 2>&1)
ok "...and a package that is not a system extension" "$(has "$o" 'it is not a system extension')$([ ! -e $T/root/db/anapp.info ] && echo 1)" "$o"
# 8. one whose apply fails: left out, the computer started without it, said once
mk good 1.0 sys "" usr/bin/good-tool=good; $T/rpk ext add --yes $T/good-1.0.rpk >/dev/null 2>&1
printf 'x' | dd of=$T/root/store/hello.rpk bs=1 seek=300 conv=notrunc 2>/dev/null; : > $T/hlog
o=$(asm "cat $TOP/usr/bin/good-tool; ls $TOP/usr/bin")
sh $SX good >/dev/null
ok "8. one whose apply fails is left out; the start goes on with the others, and says why" "$(has "$o" good)$(has "$o" hello-ext | tr 01 10)$(state | grep -q '^hello	1.1	left-out	' && echo 1)$(state | grep -q '^good	1.0	in-use' && echo 1)$(grep -q 'left out the system extension hello 1.1' $T/hlog && echo 1)" "$o $(state) $(cat $T/hlog)"
# 8b. an overlay that cannot be made (a stand-in mount refusing overlayfs): its extensions left out, not shown in use
printf '#!/bin/sh\ncase " $* " in *" -t overlay "*) exit 32;; esac\nexec %s "$@"\n' "$(command -v mount)" > $T/bin/mount; chmod 755 $T/bin/mount; : > $T/hlog
o=$(asm "ls $TOP/usr/bin"); rm -f $T/bin/mount
ok "8b. an overlay that cannot be made: the extensions with files there left out (said), the start goes on" "$(has "$o" good-tool | tr 01 10)$(has "$o" base-tool)$(state | grep -q '^good	1.0	left-out	its files could not be laid over /usr' && echo 1)$(grep -q 'left out the system extension good 1.0: its files could not be laid over /usr' $T/hlog && echo 1)" "$o $(state) $(cat $T/hlog)"
o=$(asm "ls $TOP/usr/bin"); ok "...and used again at the next start that can" "$(has "$o" good-tool)$(state | grep -q '^good	1.0	in-use' && echo 1)" "$o $(state)"
# 9. the boot entry
E=$I/boot/sb/loader/entries/rudolf-noext.conf
ok "9. the boot menu's Start without system extensions: its own entry, the initramfs turns it into rudolf.noext=1" "$(grep -qx 'title Start without system extensions' $E && grep -qx 'efi /EFI/rudolf/rudolf.efi' $E && echo 1)$(grep -q 'rudolf-noext\*) CMD="$CMD rudolf.noext=1"' $I/initramfs/init && echo 1)" "$(cat $E)"
echo "quiet rudolf.noext=1" > $T/cmdline; o=$(asm "ls $TOP/usr/bin"); echo quiet > $T/cmdline
ok "...and such a start uses none of them, saying so" "$(has "$o" good-tool | tr 01 10)$(state | grep -q 'rudolf.noext=1' && echo 1)$(state | grep -q '^good	1.0	left-out' && echo 1)" "$o $(state)"
o=$(asm "ls $TOP/usr/bin"); ok "...the next start uses them again" "$(has "$o" good-tool)" "$o"
# 10. removal
$T/rpk remove --system good >/dev/null; $T/rpk remove --system hello >/dev/null; o=$(asm "ls $TOP/usr/bin")
ok "10. removed: gone at the next start, its list of files too" "$(has "$o" good-tool | tr 01 10)$([ ! -e $T/root/sysext/files/good ] && [ ! -e $T/root/sysext/files/hello ] && echo 1)$(nothing)" "$o $(ls -R $T/root)"
# 11. rudolfd: sysext/file/look, install, forget (fixtures/sysextapi.c, with this rpk)
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
gcc -O1 -w -DSX_RPK="\"$T/rpk\"" -DSX_SH="\"$SX\"" -o $T/api $HERE/fixtures/sysextapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build of the API"; exit 1; }
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json >/dev/null || { echo "FAIL node"; exit 1; }
api() { $T/api $T/ls.json "$@"; }; KF=/persist/pkg/tmp/sysext-file.rpk
o=$(api "POST sysext/file/look <$T/hello-1.0.rpk"); ID=$(sha256sum $T/hello-1.0.rpk | cut -c1-64)
ok "11. rudolfd: look at a file (no password: it changes nothing): what it holds, kept for Install (root's alone)" "$(has "$o" '200 OK')$(has "$o" '"name":"hello"')$(has "$o" "\"sha256\":\"$ID\"")$([ "$(stat -c %a:%U $KF 2>/dev/null)" = 600:root ] && echo 1)$(nothing)" "$o"
o=$(api "POST sysext/file/look <$T/bad.rpk"); ok "...one byte changed: 422 Refused, and the file not kept" "$(has "$o" '422')$(has "$o" 'Refused: the signature is not from a trusted key')$([ ! -e $KF ] && echo 1)" "$o"
o=$(api "POST sysext/file/look <$T/rset-1.0.rpk"); ok "...one that would replace Rudolf OS's own file: refused" "$(has "$o" '422')$(has "$o" 'would replace /usr/bin/rudolf-settings')" "$o"
api "POST sysext/file/look <$T/hello-1.0.rpk" >/dev/null
printf '{"n":"Bob","p":"bob-pass"}' > $T/b; o=$(api "POST sysext/file/install?id=$ID <$T/b"); printf '{"n":"Ann","p":"wrong"}' > $T/b; o2=$(api "POST sysext/file/install?id=$ID <$T/b" "POST sysext/file/install?id=$ID")
ok "...Install needs an administrator's password: a standard account, a wrong password or none refused, the file kept" "$(has "$o" '403')$(has "$o" 'only an administrator')$(has "$o2" 'Wrong password')$([ -e $KF ] && echo 1)$(nothing)" "$o / $o2"
printf '{"n":"Ann","p":"pw-ann \303\274"}' > $T/b; o=$(api "POST sysext/file/install?id=../x <$T/b"); ok "...a bad id is refused" "$(has "$o" '400')" "$o"
o=$(api "POST sysext/file/install?id=$ID <$T/b"); for i in $(seq 1 50); do [ -e /run/rudolf/job.status ] && break; timeout 0.2 tail -f /dev/null; done
ok "...an administrator: installed as a job by rpk ext add --sha (that very file), in the health log, the file gone" "$(has "$o" '200')$([ "$(cat /run/rudolf/job.status 2>/dev/null)" = 0 ] && echo 1)$([ -e $T/root/db/hello.info ] && echo 1)$(grep -q 'installation of a system extension from a file (SHA-256 '$(echo $ID | cut -c1-16)'...) asked by Ann' /persist/var/log/health.log && echo 1)$([ ! -e $KF ] && [ ! -e /persist/pkg/tmp/sysext-file-installing.rpk ] && echo 1)" "$o $(cat /run/rudolf/job.log 2>/dev/null) $(cat /persist/var/log/health.log)"
rm -f /run/rudolf/job.name /run/rudolf/job.status
api "POST sysext/file/look <$T/good-1.0.rpk" >/dev/null; GID=$(sha256sum $T/good-1.0.rpk | cut -c1-64); mk good 1.0 stranger "" usr/bin/good-tool=other; cp $T/good-1.0.rpk $KF
o=$(api "POST sysext/file/install?id=$GID <$T/b"); for i in $(seq 1 50); do [ -e /run/rudolf/job.status ] && break; timeout 0.2 tail -f /dev/null; done
ok "...the kept file swapped after the look: rpk refuses it (another SHA-256), nothing installed" "$([ "$(cat /run/rudolf/job.status 2>/dev/null)" != 0 ] && echo 1)$([ ! -e $T/root/db/good.info ] && echo 1)" "$o $(cat /run/rudolf/job.status 2>/dev/null)"
rm -f /run/rudolf/job.name /run/rudolf/job.status
api "POST sysext/file/look <$T/hello-1.0.rpk" >/dev/null; o=$(api "POST sysext/file/forget"); o2=$(api "POST sysext/file/install?id=$ID <$T/b")
ok "...Cancel forgets the file; Install then has nothing to install" "$(has "$o" '200')$([ ! -e $KF ] && echo 1)$(has "$o2" '409')$(has "$o2" 'choose it again')" "$o / $o2"
ok "12. Part 12's fresh confirmation covers installing (from the list or a file) and removing an extension" "$(for n in sysext/install sysext/remove sysext/file/install; do grep -q "{ \"$n\", FQ_ALL, FR_ADMIN," $I/sys/rudolfd-fresh.inc && printf 1 || printf 0; done)"
# 13. the native page's rows against the web one (Chromium's row is the baseline): the same button, the same window, the same
# words and the same three requests, in desktop/sysext60.js and sys/apps/settings_upd.c
W=$I/../desktop/sysext60.js; NP=$I/sys/apps/settings_upd.c
pw() { grep -qF "$1" $W && printf 1 || printf 0; }; nw() { grep -qF "$1" $NP && printf 1 || printf 0; }; same() { printf '%s%s' "$(pw "$1")" "$(nw "$1")"; }
o="$(same 'Install from a file…')$(same 'Install a system extension from a file')$(same 'sysext/file/look')$(same 'sysext/file/install?id=')$(same 'sysext/file/forget')$(same 'Install the system extension ')"
ok "13. the native row as the web one: the same button and window, the same three requests (look, install by its SHA-256, forget)" "$o" "$(for w in 'Install from a file…' 'Install a system extension from a file' 'sysext/file/look' 'sysext/file/install?id=' 'sysext/file/forget' 'Install the system extension '; do printf '%s page=%s native=%s | ' "$w" "$(pw "$w")" "$(nw "$w")"; done)"
o="$(same 'What it holds: ')$(same 'Kernel modules:')$(same 'Starts:')$(same 'Signed by:')$(same 'Rudolf OS'\''s release key')$(same 'this one is an update: it takes its place.')$(same '(and ')$(same 'Cancelled: nothing was installed.')"
ok "...and the same words: what it holds (the list and how many more, the first 12), its kernel modules, its start script, the key, the version installed now, and Cancel" "$o$(grep -q 'slice(0,12)' $W && printf 1 || printf 0)$(grep -q 'shown < 12' $NP && printf 1 || printf 0)" "$(for w in 'What it holds: ' 'Kernel modules:' 'Starts:' 'Signed by:' "Rudolf OS's release key"   'this one is an update: it takes its place.' '(and ' 'Cancelled: nothing was installed.'; do printf '%s page=%s native=%s | ' "$w" "$(pw "$w")" "$(nw "$w")"; done)"
ok "...and the plain words about the risk, the same sentence on both" "$(same "An extension runs inside Rudolf OS's own read-only base, with the system's rights. Only one signed by this project's key is accepted; a file from anywhere else is refused, and a copy changed by one byte is refused before anything is written.")"
ok "...and it is an administrator's, as the list's Install… is (a standard account's and Guest's is off)" "$(grep -qF "'.sxi','.sxf','.sxo','.sxx','.sxa'" $W && printf 1 || printf 0)$(grep -qF '!strcmp(lb, rui_tr(L[1]))' $NP && printf 1 || printf 0)$(grep -qF '!strcmp(lb, rui_tr(L[3]))' $NP && printf 1 || printf 0)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
