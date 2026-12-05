#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 33; the owner, 2026-12-03): Debian's setup installs the starting tools ticked on its page, as
# names from ONE fixed list in Rudolf OS (rudolf-debian.c's TOOLS): anything not on it refused before apt (before setup starts
# at all), never passed to apt, so a page cannot have setup install something else as root.
#   A. rudolf-debian: "tools" is the list (the page's, through rudolfd's debian/tools); "setup PW --tools FILE" with a name not on
#      it refused before anything (the password file not left behind)
#   B. rudolfd (compiled from rudolfd.c with a stand-in rudolf-debian, in a private mount namespace: /run/rudolf a tmpfs of
#      the test's): debian/setup?tools=ID,ID... hands setup the ids in a file of their own; anything but short [a-z0-9-] names
#      refused (400) with nothing started and the password file removed; debian/tools gives rudolf-debian's own list
#   C. real Debian 13 (Debian's minimal image, as mkdebian.sh takes it) in a chroot, the install step from rudolf-debian.c itself
#      (fixtures/debtools.c), a stand-in APT repository on the runner (no Debian mirror needed): the chosen ones installed, from
#      the list's own package names only, --no-install-recommends; one not to be had: the others installed, it said, with the
#      line that adds it later; all already there: apt not run; no network: Debian still ready, what was not installed said
# Needs root, gcc, dpkg-deb, git, python3.   sh debtools163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc dpkg-deb git python3 unshare; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$HERE/../..; SYS=$ISO/sys
if [ -z "$DT_INNER" ]; then
	T=$(mktemp -d /tmp/debtools163.XXXXXX); export T
	DT_INNER=1 unshare -m sh "$0" "$@"; rc=$?
	for m in dev/pts dev proc; do umount -l $T/r/$m 2>/dev/null; done; rm -rf $T; exit $rc
fi
R=$T/r
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 900)}"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
gcc -O1 -w -o $T/rudolf-debian $SYS/rudolf-debian.c -lcrypto -ldl 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-debian"; exit 1; }
gcc -O1 -w -o $T/debtools $HERE/fixtures/debtools.c -lcrypto -ldl 2>$T/cc || { cat $T/cc; echo "FAIL build the fixture"; exit 1; }
gcc -O1 -w -DDEBIAN_BIN="\"$T/standin\"" -o $T/api $HERE/fixtures/debtoolsapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build rudolfd"; exit 1; }

# ---- A. rudolf-debian's list, and a name not on it
$T/rudolf-debian tools > $T/tools.json
python3 - $T/tools.json > $T/py 2>&1 <<'PY'
import json, sys
t = json.load(open(sys.argv[1]))['tools']; d = {x['id']: x for x in t}
assert [x['id'] for x in t if x['default']] == ['sudo', 'curl', 'nano', 'less'], t
assert [x['id'] for x in t if not x['default']] == ['git', 'wget', 'ssh', 'python3', 'build-essential', 'htop', 'man'], t
assert d['curl']['packages'] == ['curl', 'ca-certificates'] and d['ssh']['packages'] == ['openssh-client'] and d['python3']['packages'] == ['python3', 'python3-pip'] and d['man']['packages'] == ['man-db']
assert all(x['label'] and x['line'] and x['download'] > 0 and x['disk'] > 0 for x in t)
print('ok')
PY
ok "A. rudolf-debian tools: the one list (ticked: sudo, curl and ca-certificates, nano, less; then git, wget, ssh, python3 and pip, build-essential, htop, man-db), each with its line and sizes" $(grep -qx ok $T/py; echo $?) "$(cat $T/py)"
printf 'secret-pw\n' > $T/pw; printf 'htop\nhtop;rm -rf /\n' > $T/ids
o=$($T/rudolf-debian setup $T/pw --tools $T/ids 2>&1); rc=$?
ok "A. setup with a name not on the list: refused before anything (not even the data partition's check), the password file not left" $([ $rc = 1 ] && has "$o" 'refused' && has "$o" 'not one of the starting tools' && ! has "$o" 'data partition' && [ ! -e $T/pw ] && [ ! -e $T/ids ]; echo $?) "rc=$rc $o"
printf 'secret-pw\n' > $T/pw; o=$($T/rudolf-debian setup $T/pw --tools 2>&1); rc=$?
ok "A. setup --tools without its file: refused" $([ $rc = 1 ] && has "$o" 'setup PASSWORD-FILE [--tools FILE]'; echo $?) "rc=$rc $o"

# ---- B. rudolfd's side (a private mount namespace: this test's /run/rudolf and a stand-in rudolf-debian)
mkdir -p /run/rudolf && mount -t tmpfs none /run/rudolf || { echo "FAIL a /run/rudolf of the test's"; exit 1; }
cat > $T/standin <<EOF
#!/bin/sh
case "\$1" in
tools) exec $T/rudolf-debian tools ;;
setup) { echo "ARGS \$*"; [ "\$3" = --tools ] && sed 's/^/ID /' "\$4"; } >> $T/standin.log; rm -f "\$2" "\$4"; echo "done Debian 13 is ready" ;;
esac
EOF
chmod 755 $T/standin
waitjob() { i=0; while [ $i -lt 100 ] && [ ! -e /run/rudolf/job.status ]; do timeout 0.1 tail -f /dev/null; i=$((i+1)); done; }
printf 'linux-pw' > $T/b
o=$($T/api "POST debian/setup?tools=sudo,curl,htop <$T/b"); waitjob
ok "B. debian/setup?tools=sudo,curl,htop: started; setup given the password file and the ids in a file of their own, one a line" $(has "$o" '200' && grep -qx "ARGS setup /run/rudolf/debian.pw --tools /run/rudolf/debian.tools" $T/standin.log && [ "$(grep '^ID' $T/standin.log | tr '\n' ' ')" = "ID sudo ID curl ID htop " ]; echo $?) "$o $(cat $T/standin.log)"
: > $T/standin.log; o=$($T/api "POST debian/setup <$T/b"); waitjob
ok "B. debian/setup with nothing ticked: setup as before (no --tools)" $(has "$o" '200' && grep -qx "ARGS setup /run/rudolf/debian.pw" $T/standin.log; echo $?) "$o $(cat $T/standin.log)"
for q in 'htop;rm%20-rf%20/' 'HTOP' 'htop,,curl' 'htop,' ',htop' 'a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q' 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' '../x' 'htop%0acurl'; do
	: > $T/standin.log; rm -f /run/rudolf/job.status /run/rudolf/job.name
	o=$($T/api "POST debian/setup?tools=$q <$T/b"); timeout 1 tail -f /dev/null
	ok "B. debian/setup?tools=$q: refused (400), nothing started, the password file removed" $(has "$o" '400' && [ ! -s $T/standin.log ] && [ ! -e /run/rudolf/debian.pw ] && [ ! -e /run/rudolf/debian.tools ] && [ ! -e /run/rudolf/job.name ]; echo $?) "$o $(cat $T/standin.log)"
done
o=$($T/api "GET debian/tools")
ok "B. debian/tools: rudolf-debian's own list, for the page" $(has "$o" '200' && has "$o" '"id":"build-essential","packages":["build-essential"]' && has "$o" '"id":"sudo"'; echo $?) "$o"
umount /run/rudolf

# ---- C. real Debian 13 in a chroot, a stand-in APT repository
SRC=${DEBIAN_ARTIFACTS:-$T/art}
if [ ! -f "$SRC/trixie/oci/blobs/rootfs.tar.gz" ]; then
	git clone -q --depth 1 --branch dist-amd64 --filter=blob:none --sparse https://github.com/debuerreotype/docker-debian-artifacts "$SRC" 2>/dev/null && git -C "$SRC" sparse-checkout set trixie 2>/dev/null || { echo "SKIP C: Debian's image could not be fetched"; echo "$((N-F))/$N passed"; [ $F = 0 ]; exit $?; }
fi
mkdir -p $R && tar -C $R --numeric-owner -xzf $SRC/trixie/oci/blobs/rootfs.tar.gz || { echo "FAIL the image"; exit 1; }
mount --bind /proc $R/proc && mount --bind /dev $R/dev && mount --bind /dev/pts $R/dev/pts || { echo "SKIP C: cannot bind /proc and /dev"; exit 0; }
# the stand-in repository: htop and wget (stand-ins of the same names), in /repo inside Debian, trusted as a file
mkdir -p $R/repo
for p in htop wget; do
	d=$T/pkg-$p; mkdir -p $d/DEBIAN $d/usr/bin
	printf 'Package: %s\nVersion: 99.0\nArchitecture: all\nMaintainer: Rudolf OS test <t@example.invalid>\nDescription: stand-in %s for the test\n' $p $p > $d/DEBIAN/control
	printf '#!/bin/sh\necho stand-in %s\n' $p > $d/usr/bin/$p; chmod 755 $d/usr/bin/$p
	dpkg-deb --root-owner-group --build $d $R/repo/$p.deb >/dev/null || { echo "FAIL the stand-in package $p"; exit 1; }
done
python3 - $R/repo <<'PY'
import hashlib, os, subprocess, sys
d = sys.argv[1]; out = []
for f in sorted(os.listdir(d)):
    if not f.endswith('.deb'): continue
    p = os.path.join(d, f); b = open(p, 'rb').read()
    ctl = subprocess.run(['dpkg-deb', '-f', p], capture_output=True, text=True).stdout.strip()
    out.append(ctl + f'\nFilename: ./{f}\nSize: {len(b)}\nSHA256: {hashlib.sha256(b).hexdigest()}\n')
open(os.path.join(d, 'Packages'), 'w').write('\n'.join(out))
PY
rm -f $R/etc/apt/sources.list.d/*; echo 'deb [trusted=yes] file:/repo ./' > $R/etc/apt/sources.list
inst() { chroot $R dpkg-query -W -f='${db:Status-Status}' "$1" 2>/dev/null | grep -qx installed; }
run() { : > $T/ran.log; printf "$1" > $T/ids; $T/debtools $R $T/ids > $T/out 2>&1; echo $? > $T/rc; }
run 'htop\nman\n'
o=$(cat $T/out)
ok "C. htop and man-db chosen (the repository has htop only): htop installed, as Debian's root" $(inst htop && [ "$(chroot $R htop)" = "stand-in htop" ]; echo $?) "$o"
ok "C. ...the step said, and what was not installed said, with the line that adds it later" $(has "$o" 'step Installing your starting tools' && has "$o" 'tools missing man-db (manual pages)' && has "$o" 'tools later sudo apt install man-db' && has "$o" 'result 1'; echo $?) "$o"
ok "C. ...apt given only the list's package names, without recommends (both at once, then one at a time to find which failed)" $(grep -qx '/usr/bin/env DEBIAN_FRONTEND=noninteractive /usr/bin/apt-get install -y --no-install-recommends htop man-db' $T/ran.log && grep -qx '/usr/bin/env DEBIAN_FRONTEND=noninteractive /usr/bin/apt-get update' $T/ran.log && [ -z "$(grep 'apt-get install' $T/ran.log | sed 's/.*--no-install-recommends//' | tr ' ' '\n' | grep -v '^$' | grep -vx 'htop\|man-db')" ]; echo $?) "$(cat $T/ran.log)"
run 'htop\n'
ok "C. chosen again when already there: apt not run at all (no network needed)" $(has "$(cat $T/out)" 'tools all there' && ! grep -q apt-get $T/ran.log; echo $?) "$(cat $T/out; cat $T/ran.log)"
run 'htop\nnot-a-tool\n'
ok "C. a name not on the list: refused, and nothing run in Debian" $([ "$(cat $T/rc)" = 1 ] && has "$(cat $T/out)" 'not one of the starting tools' && [ ! -s $T/ran.log ]; echo $?) "$(cat $T/out; cat $T/ran.log)"
echo 'deb [trusted=yes] http://127.0.0.1:9/ ./' > $R/etc/apt/sources.list
run 'wget\nhtop\n'
o=$(cat $T/out)
ok "C. no network: Debian still ready; wget not installed, said, with 'sudo apt install wget'; htop (there already) not named" $(! inst wget && chroot $R /bin/true && has "$o" 'tools missing wget' && has "$o" 'tools later sudo apt install wget' && ! has "$o" 'later sudo apt install wget htop' && has "$o" 'result 1'; echo $?) "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
