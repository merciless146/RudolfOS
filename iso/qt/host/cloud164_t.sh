#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage, WebDAV and Nextcloud. The whole chain: rudolfd's own code (fixtures/fxdriveapi.c:
# cloud, cloud/add, cloud/login, cloud/open, cloud/close, cloud/remove, fs/...), the real drives helper (built with -DRR_TEST), the real
# rudolf-davfs (built with -DDAVFS_TEST: it then takes the test's own certificate authority) as its own user (957), confined, on a real FUSE
# mount, talking HTTPS to a stand-in cloud (fixtures/davserver.py: WebDAV, and Nextcloud's sign-in through the browser and app passwords).
# The keyring is a stand-in rudolf-portal (a file a key, the account's own). Accounts: Ann an administrator (1001), Bob a standard account
# (1002). Needs root (a private mount namespace), /dev/fuse, node, gcc, python3, openssl and libfuse3-dev.   sh cloud164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -c /dev/fuse ] || { echo "SKIP: needs /dev/fuse"; exit 0; }
for t in node gcc pkg-config python3 openssl setpriv su; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
pkg-config --exists fuse3 || { echo "FAIL libfuse3's headers are missing"; exit 1; }
[ -e /usr/lib/x86_64-linux-gnu/libcurl.so.4 ] || [ -e /usr/lib/aarch64-linux-gnu/libcurl.so.4 ] || ldconfig -p | grep -q 'libcurl.so.4 ' || { echo "FAIL libcurl.so.4 is missing"; exit 1; }
[ -z "$CL_INNER" ] && exec env CL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYSD=$HERE/../../sys; T=$(mktemp -d /tmp/cloud164.XXXXXX); chmod 0711 $T
N=0; F=0; P1=${CL_PORT:-8643}; P2=$((P1 + 1)); P3=$((P1 + 2))
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 1500)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
nap() { timeout "$1" tail -f /dev/null; }
. $HERE/../../systools/hardflags.sh
LISTS=$(python3 $HERE/../../systools/confinepure.py 2>&1; python3 $HERE/../../systools/winapi.py 2>&1)   # (read now: /home is covered below)
unset HTTPS_PROXY HTTP_PROXY https_proxy http_proxy ALL_PROXY NO_PROXY no_proxy
gcc -O2 $HARD -Wall -Wextra -DDAVFS_TEST -o $T/davfs $SYSD/rudolf-davfs.c $(pkg-config --cflags --libs fuse3) -ldl -lpthread 2>$T/cc || { cat $T/cc; echo "FAIL build (davfs)"; exit 1; }
[ -s $T/cc ] && { cat $T/cc; echo "FAIL a warning in rudolf-davfs"; F=1; }
gcc -O2 $HARD -s -o $T/real $SYSD/rudolf-davfs.c $(pkg-config --cflags --libs fuse3) -ldl -lpthread 2>/dev/null   # (as a release has it)
python3 $HERE/../../systools/hardcheck.py $T/real >$T/hc 2>&1; ok "0. rudolf-davfs is built hardened, as a release builds it" "$(hs "$(cat $T/hc)" 'hardened (' && echo 1)" "$(cat $T/hc)"
chmod 755 $T/davfs $T/real

# ---- certificates: the test's authority and the server's; a second server with one made by itself
cd $T && openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 2 -subj "/CN=Rudolf test authority" 2>/dev/null \
 && openssl req -newkey rsa:2048 -nodes -keyout srv.key -out srv.csr -subj "/CN=localhost" 2>/dev/null \
 && printf 'subjectAltName=DNS:localhost,IP:127.0.0.1\n' > ext && openssl x509 -req -in srv.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out srv.crt -days 2 -extfile ext 2>/dev/null \
 && openssl req -x509 -newkey rsa:2048 -nodes -keyout self.key -out self.crt -days 2 -subj "/CN=localhost" -addext 'subjectAltName=DNS:localhost' 2>/dev/null || { echo "FAIL openssl"; exit 1; }
cd - >/dev/null; chmod 644 $T/ca.crt
export RUDOLF_DAVFS_CA=$T/ca.crt

mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /media; mkdir -p /persist; mount -t tmpfs none /persist; mkdir -p /persist/var/log; touch /run/rudolf/persistent
cp /etc/passwd $T/passwd; cp /etc/group $T/group
grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
cp /etc/shadow $T/shadow 2>/dev/null || : > $T/shadow; for u in 1001 1002; do echo "acct$u:*:19000:0:99999:7:::" >> $T/shadow; done; chmod 600 $T/shadow   # (su asks PAM about the account)
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group; mount --bind $T/shadow /etc/shadow
node $HERE/fixtures/deskls.js $T/ls.json $T/keys.json || { echo "FAIL node"; exit 1; }
k() { node -e "console.log(require('$T/keys.json')[process.argv[1]][process.argv[2]])" "$1" "$2"; }
A=$(k Ann id); B=$(k Bob id); printf '%s 1001\n%s 1002\n' "$A" "$B" > $T/map

# ---- the stand-in keyring (rudolf-portal's --keyring-store/-lookup/-clear, run as the account's user): a file a key in its own folder
mkdir -p $T/kr/1001 $T/kr/1002; chown 1001 $T/kr/1001; chown 1002 $T/kr/1002; chmod 700 $T/kr/*; chmod 711 $T/kr
cat > $T/rp <<EOF
#!/bin/sh
D=$T/kr/\$(id -u); [ -d "\$D" ] || exit 1
case "\$1" in
--keyring-store) case "\$2" in cloud-????????????????) ;; *) exit 2;; esac; IFS= read -r s; printf '%s' "\$s" > "\$D/\$2"; printf '%s' "\$3" > "\$D/\$2.label";;
--keyring-lookup) [ -f "\$D/\$2" ] || exit 1; cat "\$D/\$2"; echo;;
--keyring-clear) rm -f "\$D/\$2" "\$D/\$2.label";;
*) exit 2;;
esac
EOF
chmod 755 $T/rp; : > /run/rudolf/acct-session.env

# ---- the stand-in clouds: the good one (P1), one with a certificate it made itself (P2); P3 answers nothing
for p in $P1 $P2; do curl -sk --noproxy '*' -m 2 -o /dev/null https://localhost:$p/ && { echo "FAIL port $p is in use (CL_PORT=N: another)"; exit 1; }; done
mkdir -p $T/srv/ann/Docs $T/srv/bob; echo hello > $T/srv/ann/Docs/a.txt; head -c 9000000 /dev/urandom > $T/srv/ann/big.bin; mkdir $T/srv/ann/Empty
python3 $HERE/fixtures/davserver.py $P1 $T/srv.crt $T/srv.key $T/srv ann:pw-ann bob:pw-bob > $T/s1.log 2>&1 & S1=$!
python3 $HERE/fixtures/davserver.py $P2 $T/self.crt $T/self.key $T/srv2 ann:pw-ann > $T/s2.log 2>&1 & S2=$!
for i in $(seq 50); do grep -q ready $T/s1.log && grep -q ready $T/s2.log && break; nap 0.2; done
C="https://localhost:$P1"; cu() { curl -sk --noproxy '*' "$@"; }
mode() { cu -X POST "$C/_t/mode?m=$1" >/dev/null; }

# ---- rudolfd's code and the drives helper
conf() { printf 'RR_TEST_HOMEROOT=%s\nRR_TEST_HOME=/home/rudolf\nRR_TEST_DIR=%s\nRR_TEST_AUMAP=%s\nRR_TEST_HEALTH=%s\nRR_TEST_DAVFS=%s\nRR_TEST_DAVFS_UID=957\nRUDOLF_DAVFS_CA=%s\nRR_TEST_SH=%s\nRR_TEST_DAVFS_LOG=%s\n' $T/accounts $T/root $T/map $T/health $T/davfs $T/ca.crt $T/sh $T/davfs.log > $T/rr.conf; }
conf; mkdir -p $T/root $T/sh
printf '#!/bin/sh\necho "$* open=$(ls /run/rudolf/clouds 2>/dev/null | grep -vc state)" >> %s/home.log; echo locked\n' $T > $T/root/drives-home; chmod 755 $T/root/drives-home
gcc -O2 -w -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYSD/rudolf-drives.c 2>$T/cc || { tail -5 $T/cc; echo "FAIL build (helper)"; exit 1; }
gcc -O1 -w -DRD_ROOT_DIR="\"$T/root\"" -DDAVFS_BIN="\"$T/davfs\"" -DAU_PORTAL="\"$T/rp\"" -o $T/t $HERE/fixtures/fxdriveapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
mount -t tmpfs none /home; R=$T/accounts
for x in $A:1001 $B:1002; do d=$R/${x%%:*}; u=${x##*:}; mkdir -p $d/Documents /home/acct$u; chown -R $u:$u $d; chmod 700 $d; mount --bind $d /home/acct$u; done
mkdir -p /home/rudolf/Downloads; chown -R 1000:1000 /home/rudolf
t() { FSU_MAP=$T/map $T/t $R $T/ls.json "$@" 2>>$T/err; }
as() { u=$1; shift; setpriv --reuid $u --regid $u --clear-groups sh -c "$*" 2>&1; }
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; nap 1.1; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
body() { f=$(mktemp $T/body.XXXXXX); printf '%s' "$1" > $f; echo "$f"; }
jf() { echo "$1" | sed -n "s/.*\"$2\":\"\([^\"]*\)\".*/\1/p" | head -1; }
st() { for i in $(seq 150); do so=$(t "GET cloud"); hs "$so" "\"id\":\"$1\"" && echo "$so" | tr '{' '\n' | grep "\"id\":\"$1\"" | grep -q "\"state\":\"$2\"" && return 0; nap 0.1; done; return 1; }
gone() { for i in $(seq 100); do [ -e /run/rudolf/clouds/$1 ] || return 0; nap 0.1; done; return 1; }
trap 'for f in /run/rudolf/clouds/????????????????; do [ -e "$f" ] && $T/root/drives cloud-close ${f##*/} 2>/dev/null; done; kill $S1 $S2 2>/dev/null; nap 1; [ -n "$CL_KEEP" ] || rm -rf $T' EXIT

# ---- A. rudolf-davfs alone, confined
o=$(as 957 "$T/davfs confine-test $C/")
ok "1. rudolf-davfs confines itself as its own user: threads, no file but the name service's, TCP only to the cloud's port (Landlock), no local, raw or packet socket, no new process, no program, no executable memory, no ptrace, no mount" \
	"$(hs "$o" 'uid 957' && hs "$o" 'open /etc/passwd: Permission denied' && hs "$o" 'open /home: Permission denied' && hs "$o" 'open /etc/hosts: ALLOWED' && hs "$o" 'make a file in /tmp: Permission denied' \
	&& hs "$o" 'unix socket: Operation not permitted' && hs "$o" 'raw socket: Operation not permitted' && hs "$o" 'packet socket: Operation not permitted' && hs "$o" 'connect to another port: Permission denied' \
	&& hs "$o" 'listen on a port: Permission denied' && hs "$o" 'fork: Operation not permitted' && hs "$o" 'exec: Operation not permitted' && hs "$o" 'executable memory: Operation not permitted' \
	&& hs "$o" 'ptrace: Operation not permitted' && hs "$o" 'mount: Operation not permitted' && hs "$o" 'groups 0 landlock' && hs "$o" 'a thread: ALLOWED' && [ "$(echo "$o" | grep -c ALLOWED)" = 2 ] && echo 1)" "$o"
o=$(printf 'ann\npw-ann\n' | as 65534 "$T/real probe $C/remote.php/dav/files/ann/" ; printf 'ann\npw-ann\n' | as 65534 "RUDOLF_DAVFS_CA=$T/ca.crt $T/real probe $C/remote.php/dav/files/ann/")
ok "2. a release's rudolf-davfs trusts only the system's authorities: the test's own (named in its environment) is not taken" "$([ "$(echo "$o" | grep -c '"why":"certificate"')" = 2 ] && echo 1)" "$o"
o=$(as 65534 "$T/davfs probe http://localhost:$P1/x" </dev/null; as 65534 "$T/davfs probe 'https://u:p@localhost:$P1/'" </dev/null; as 65534 "$T/davfs probe 'https://localhost:$P1/a/../b/'" </dev/null; $T/davfs probe x 2>&1 </dev/null; echo "rc=$?")
ok "3. plain http, a name and password in the address, a path with .. : refused before anything is sent" "$([ "$(echo "$o" | grep -c '"why":"http"')" -ge 3 ] && ! cu "$C/_t/log" | grep -q ' /a/\| /x ' && echo 1)" "$o"

# ---- B. who may
sess ""; o=$(t "GET cloud" "POST cloud/add?kind=webdav&url=$C/dav/ann/ <$(body 'ann
pw-ann')" "POST cloud/login?url=localhost:$P1")
ok "4. nobody signed in: no clouds; nothing added (403)" "$(hs "$o" '"who":"nobody","clouds":[]' && [ "$(echo "$o" | grep -c ' 403 ')" = 2 ] && echo 1)" "$o"
sess guest; o=$(t "GET cloud" "POST cloud/add?kind=webdav&url=$C/dav/ann/ <$(body 'ann
pw-ann')" "POST cloud/login?url=localhost:$P1")
ok "5. Guest: none kept, none added (403: Guest keeps no clouds)" "$(hs "$o" '"who":"guest","clouds":[]' && [ "$(echo "$o" | grep -c 'Guest keeps no clouds')" = 2 ] && echo 1)" "$o"

# ---- C. Ann adds a WebDAV folder
sess $A; o=$(t "POST cloud/add?kind=webdav&url=http://localhost:$P1/dav/ann/ <$(body 'ann
pw-ann')" "POST cloud/add?kind=webdav&url=$C/dav/ann/ <$(body 'ann
wrong')" "POST cloud/add?kind=webdav&url=$C/dav/nobody/ <$(body 'ann
pw-ann')" "POST cloud/add?kind=webdav&url=https://localhost:$P2/dav/ann/ <$(body 'ann
pw-ann')" "POST cloud/add?kind=webdav&url=https://localhost:$P3/dav/ann/ <$(body 'ann
pw-ann')" "POST cloud/add?kind=webdav&url=https://no-such-host.invalid/dav/ <$(body 'ann
pw-ann')" "POST cloud/add?kind=webdav&url=$C/dav/ann/ <$(body 'ann')" "POST cloud/add?kind=ftp&url=$C/dav/ann/ <$(body 'ann
pw-ann')")
ok "6. what is not added, and why: plain http (400 http), a wrong password (401 password), a folder that is not there or not the name's (403/404), a certificate it made itself (certificate), nothing answering (noanswer), no such server (name), no password, another kind (400)" \
	"$(hs "$o" '"why":"http"' && hs "$o" '"why":"password"' && hs "$o" '"why":"denied"' && hs "$o" '"why":"certificate"' && hs "$o" '"why":"noanswer"' && hs "$o" '"why":"name"' && [ "$(echo "$o" | grep -c ' 400 ')" -ge 3 ] && [ ! -e $R/$A/.config/rudolf/clouds ] && ! ls $T/kr/1001 | grep -q . && echo 1)" "$o"
o=$(t "POST cloud/add?kind=webdav&url=$C/dav/ann&name=My files <$(body 'ann
pw-ann')"); ID=$(jf "$o" id)
ok "7. added: tried first, then kept (its id, kind webdav, its name, the address made a folder's)" "$(hs "$o" ' 200 ' && hs "$o" '"kind":"webdav","name":"My files"' && hs "$o" "\"server\":\"$C/dav/ann/\"" && hs "$o" '"state":"closed"' && [ ${#ID} = 16 ] && echo 1)" "$o"
f=$(as 1001 "cat $R/$A/.config/rudolf/clouds"); kr=$(cat $T/kr/1001/cloud-$ID 2>/dev/null)
ok "8. the password is in Ann's keyring alone (cloud-ID, labelled), never in her list of clouds (her own file, 0600), rudolfd's files, the health log or an answer" \
	"$([ "$kr" = pw-ann ] && hs "$(cat $T/kr/1001/cloud-$ID.label)" "Cloud My files (ann at localhost:$P1)" && hs "$f" "$ID	webdav	My files	$C/dav/ann/	$C/dav/ann/	ann" && [ "$(stat -c %a:%U $R/$A/.config/rudolf/clouds)" = 600:acct1001 ] \
	&& ! grep -rqs pw-ann /run/rudolf $R/$A $T/health $T/err && ! hs "$o" pw-ann && echo 1)" "$f | $kr | found in: $(grep -rls pw-ann /run/rudolf $R/$A $T/health $T/err | tr "\n" " ") | $(grep -rhs -o ".\{0,80\}pw-ann.\{0,20\}" /run/rudolf $R/$A $T/health $T/err | head -3 | sed "s/pw-ann/<pw>/")"
o=$(t "GET cloud"); sess $B; o2=$(t "GET cloud"); sess $A
ok "9. GET cloud: Ann's cloud for Ann; Bob sees none of hers" "$(hs "$o" "\"id\":\"$ID\"" && hs "$o2" '"who":"account","clouds":[]' && echo 1)" "$o $o2"

# ---- D. opened
o=$(t "POST cloud/open?id=$ID"); M=$(jf "$o" path); st $ID ready; r=$?
ok "10. opened: a folder at /media/cloud-My-files at once, ready once the server answered (with its space)" "$([ $r = 0 ] && [ "$M" = /media/cloud-My-files ] && hs "$(t "GET cloud")" '"total":10737418240' && echo 1)" "$o $(t 'GET cloud')"
o=$(as 1001 "ls -A $M; cat $M/Docs/a.txt"); o2=$(ls $M 2>&1; as 1002 "ls $M" ; as 957 "ls $M"); P=$(sed 's/.*"pid":\([0-9]*\).*/\1/' /run/rudolf/clouds/$ID); D=$(pgrep -f '^rudolf-davfs mount' | head -1); s=$(cat /proc/$D/status 2>/dev/null)
x1=$(hs "$o" 'Docs' && hs "$o" 'Empty' && hs "$o" 'big.bin' && hs "$o" 'hello' && echo r); x2=$([ "$(echo "$o2" | grep -c 'Permission denied')" = 3 ] && echo d)
x3=$(hs "$s" 'Uid:	957	957	957	957' && hs "$s" 'CapEff:	0000000000000000' && hs "$s" 'CapPrm:	0000000000000000' && hs "$s" 'NoNewPrivs:	1' && hs "$s" 'Seccomp:	2' && echo u)
x4=$([ -z "$(echo "$s" | sed -n 's/^Groups:[[:space:]]*//p')" ] && echo g); x5=$(grep -q 'fuse.rudolf-cloud .*nosuid,nodev,noexec' /proc/mounts && echo m)
ok "11. Ann's user reads it; root, Bob and rudolf-davfs's own user are not let in (no allow_other); rudolf-davfs runs as davfs (957), no capabilities, no groups, no_new_privs, seccomp; the folder nosuid, nodev, noexec" \
	"$([ "$x1$x2$x3$x4$x5" = rdugm ] && echo 1)" "$x1$x2$x3$x4$x5 | $o | $o2 | $(grep cloud /proc/mounts)"
as 1001 "dd if=$M/big.bin bs=1M skip=5 count=2 2>/dev/null" | cmp - $(dd if=$T/srv/ann/big.bin bs=1M skip=5 count=2 2>/dev/null > $T/p; echo $T/p) >/dev/null; a=$?; as 1001 "cat $M/big.bin" | cmp -s - $T/srv/ann/big.bin; b=$?
n=$(cu "$C/_t/log" | grep -c "^GET /dav/ann/big.bin")
ok "12. read in pieces (Range, 4 MB each): a piece in the middle, then the whole file, both the same as the cloud's" "$([ $a$b = 00 ] && [ $n -ge 3 ] && [ $n -le 6 ] && echo 1)" "$a$b $n"
head -c 6000000 /dev/urandom > $T/up.bin; chmod 644 $T/up.bin
o=$(as 1001 "cp $T/up.bin $M/Docs/up.bin && echo copied; mkdir $M/Docs/New && echo made; echo two > $M/Docs/New/b.txt; mv $M/Docs/New/b.txt $M/Docs/New/c.txt && echo moved; mv $M/Docs/New $M/Moved && echo renamed; rmdir $M/Moved 2>&1; rm $M/Moved/c.txt && rmdir $M/Moved && echo removed; echo over > $M/Docs/a.txt; cat $M/Docs/a.txt")
ok "13. written, made, moved, renamed and deleted as on a drive: a file whole when closed (PUT), MKCOL, MOVE, DELETE; a folder with something in it is not deleted (ENOTEMPTY), as everywhere" \
	"$(hs "$o" copied && hs "$o" made && hs "$o" moved && hs "$o" renamed && hs "$o" 'Directory not empty' && hs "$o" removed && cmp -s $T/up.bin $T/srv/ann/Docs/up.bin && [ ! -e $T/srv/ann/Moved ] && [ "$(cat $T/srv/ann/Docs/a.txt)" = over ] && hs "$o" 'over' && echo 1)" "$o $(ls -R $T/srv/ann)"
o=$(as 1001 "printf x > '$M/Docs/w.rudolf-tmp'; mv '$M/Docs/w.rudolf-tmp' '$M/Docs/w.txt'; cat '$M/Docs/w.txt'")
ok "14. a file File Explorer writes as NAME.rudolf-tmp is sent once, under its own name" "$([ "$o" = x ] && [ -f $T/srv/ann/Docs/w.txt ] && cu "$C/_t/log" | grep -q '^PUT /dav/ann/Docs/w.txt' && ! cu "$C/_t/log" | grep -q '^PUT /dav/ann/Docs/w.rudolf-tmp' && echo 1)" "$o $(cu "$C/_t/log" | grep 'w\.')"
o=$(t "GET fs/list?path=$M/Docs" "GET fs/read?path=$M/Docs/w.txt" "GET fs/trash?path=$M/Docs/w.txt" "POST fs/trash?path=$M/Docs/w.txt" "GET fs/perm?path=$M/Docs/w.txt" "POST fs/delete?path=$M/Docs/w.txt" "GET fs/places")
ok "15. File Explorer's own requests, as Ann's user: listed, read; no Trash (Delete is final, said), no permissions (said), deleted" \
	"$(hs "$o" '"name":"up.bin"' && hs "$o" 'a cloud has no Trash here' && hs "$o" '"perms":false' && hs "$o" 'a cloud keeps who may see its files' && [ ! -e $T/srv/ann/Docs/w.txt ] && echo 1)" "$o"
sess $B; o=$(t "GET fs/list?path=$M/Docs"); sess $A
ok "16. ...and for Bob, nothing of it (403)" "$(hs "$o" ' 403 ' || hs "$o" ' 404 ' && echo 1)" "$o"

# ---- E. what a hostile server says
mode hostile; nap 11; o=$(as 1001 "ls -A $M/Docs | cat -A; find $M -maxdepth 2 | wc -l"); mode normal
ok "17. a hostile server's list: another server's, a parent's and a deeper one's names never shown; \"/\", \"..\", a tab made harmless; a name with a zero byte left out" \
	"$(hs "$o" 'a_b$' && hs "$o" '_2$' && hs "$o" 'tab_name$' && ! hs "$o" 'nul' && ! hs "$o" 'passwd' && ! hs "$o" 'deep' && ! hs "$o" 'file$' && echo 1)" "$o"

# ---- F. closed, failed, signed out
o=$(as 1001 "sh -c 'exec 3<$M/Docs/a.txt; timeout 3 tail -f /dev/null'" >/dev/null & nap 0.5; t "POST cloud/close?id=$ID"); nap 3
ok "18. not closed while a file in it is open (409)" "$(hs "$o" ' 409 ' && [ -e /run/rudolf/clouds/$ID ] && echo 1)" "$o"
o=$(t "POST cloud/close?id=$ID" "GET cloud"); gone $ID; r=$?
ok "19. closed: unmounted, its folder and records gone, its program ended" "$([ $r = 0 ] && hs "$o" 'closed' && [ ! -e $M ] && ! pgrep -f '^rudolf-davfs mount' >/dev/null && echo 1)" "$o"
t "POST cloud/open?id=$ID" >/dev/null; st $ID ready; mode down; o=$(as 1001 "cat $M/big.bin >/dev/null"); st $ID offline && o="$o OFF"; o="$o $(t 'GET cloud')"; mode normal; st $ID ready; r=$?
ok "20. the cloud stops answering: the open file's read fails, the cloud is \"offline\" (said why) and asked again every 10 s; back again: ready, the folder never closed" "$(hs "$o" 'Input/output error' && hs "$o" OFF && [ $r = 0 ] && as 1001 "test -d $M/Docs" && echo 1)" "$o"
mode revoked-all; nap 11; as 1001 "ls $M/Docs" >/dev/null; st $ID failed; r=$?; o=$(t "GET cloud"); mode normal
ok "20b. the sign-in refused while open (a password changed): failed, why \"password\", the folder taken away" "$([ $r = 0 ] && hs "$o" '"state":"failed","why":"password"' && [ ! -e $M ] && echo 1)" "$o"
t "POST cloud/open?id=$ID" >/dev/null; st $ID ready; o=$(as 1001 "sh -c 'exec 3<$M/Docs/a.txt; timeout 2 tail -f /dev/null'" >/dev/null & nap 0.4; $T/root/drives home-lock $A); gone $ID; r=$?; nap 2
ok "21. a sign-out closes it before the account's folder is locked, with a file in it open or not" "$([ $r = 0 ] && [ ! -e $M ] && grep -q "lock $A open=0" $T/home.log && echo 1)" "$(cat $T/home.log) $o"
t "POST cloud/open?id=$ID" >/dev/null; st $ID ready; sess $B; $T/root/drives drive-owner >/dev/null 2>&1; gone $ID; r=$?; sess $A
ok "22. another sign-in closes it" "$([ $r = 0 ] && [ ! -e $M ] && echo 1)" "$(ls /run/rudolf/clouds)"

# ---- G. the helper by itself
printf '%s\nann\npw\n' "$C/dav/ann/" | $T/root/drives cloud-open 0123456789abcdef x 2>/dev/null; a=$?; sess ""; printf '%s\nann\npw\n' "$C/dav/ann/" | $T/root/drives cloud-open 0123456789abcdef x 2>/dev/null; b=$?; sess $A
printf 'http://localhost/\nann\npw\n' | $T/root/drives cloud-open 0123456789abcdef x 2>/dev/null; c=$?; printf '%s\nann\npw\n' "$C/" | $T/root/drives cloud-open ../x x 2>/dev/null; d=$?
printf '%s\nann\npw\n' "$C/" | $T/root/drives cloud-open 0123456789abcdef 'a/b' 2>/dev/null; e=$?
ok "23. the drives helper refuses by itself: nobody signed in, http, an id or a name that is not one (a cloud opened for whoever is signed in, never for whom rudolfd names)" "$([ "$b$c$d$e" = 2222 ] && echo 1)" "$a $b$c$d$e"
$T/root/drives cloud-close 0123456789abcdef >/dev/null 2>&1; rm -f /run/rudolf/clouds/0123456789abcdef.state

# ---- H. the list file changed by a program of Ann's: a changed address finds no password
cp $R/$A/.config/rudolf/clouds $T/keep; sed -i "s#$C/dav/ann/	ann#https://evil.example/dav/	ann#" $R/$A/.config/rudolf/clouds; o=$(t "GET cloud" "POST cloud/open?id=$ID"); cp $T/keep $R/$A/.config/rudolf/clouds; chown 1001:1001 $R/$A/.config/rudolf/clouds
ok "24. a line of the list changed (another address for the same id): not listed, not opened: the password is never sent elsewhere" "$(hs "$o" '"clouds":[]' && hs "$o" ' 404 ' && echo 1)" "$o"
ln -sf /etc/shadow $T/shadowlink; mv $R/$A/.config/rudolf/clouds $T/keep2; ln -s /etc/shadow $R/$A/.config/rudolf/clouds; o=$(t "GET cloud"); rm $R/$A/.config/rudolf/clouds; mv $T/keep2 $R/$A/.config/rudolf/clouds
ok "25. the list as a link to root's file: not read (it is read as Ann's user, never followed)" "$(hs "$o" '"clouds":[]' && ! hs "$o" 'root' && echo 1)" "$o"

# ---- I. Nextcloud: signed in through the browser
o=$(t "POST cloud/login?url=localhost:$P1&name=Work"); L=$(jf "$o" login); PO=$(jf "$o" poll); FL=${L##*/}
ok "26. Nextcloud's sign-in: the address to open in Oracle (on the same server), and a number to ask with; the poll token stays with rudolfd" "$(hs "$o" "\"login\":\"$C/login/v2/flow/" && [ ${#PO} = 32 ] && ! hs "$o" token && [ "$(stat -c %a /run/rudolf/cloud-login)" = 700 ] && echo 1)" "$o"
o=$(t "GET cloud/login?poll=$PO"); sess $B; o2=$(t "GET cloud/login?poll=$PO"); sess $A
ok "27. not yet said yes: done false; another account asking with the number: 403" "$(hs "$o" '"done":false' && hs "$o2" ' 403 ' && echo 1)" "$o $o2"
cu "$C/_t/approve?flow=$FL&user=ann" >/dev/null; o=$(t "GET cloud/login?poll=$PO"); NID=$(jf "$o" id); APW=$(cat $T/kr/1001/cloud-$NID 2>/dev/null)
ok "28. once said yes in the browser: added as Nextcloud (its WebDAV folder found from the server's answer), an app password in the keyring, never Ann's own password" \
	"$(hs "$o" '"done":true' && hs "$o" '"kind":"nextcloud","name":"Work"' && [ ${#APW} -gt 40 ] && [ "$APW" != pw-ann ] && hs "$(as 1001 "cat $R/$A/.config/rudolf/clouds")" "$C/remote.php/dav/files/ann/" && [ ! -e /run/rudolf/cloud-login/$PO ] && ! grep -rqs "$APW" /run/rudolf $R/$A $T/health $T/err && echo 1)" "$o"
o=$(t "GET cloud/login?poll=$PO" "POST cloud/open?id=$NID"); NM=/media/cloud-Work; st $NID ready; o2=$(as 1001 "cat $NM/Docs/a.txt")
ok "29. the number used once (410 after); the Nextcloud opened with its app password" "$(hs "$o" ' 410 ' && [ "$o2" = over ] && cu "$C/_t/log" | grep -q "^PROPFIND /remote.php/dav/files/ann/ ann" && echo 1)" "$o $o2"
o=$(t "POST cloud/remove?id=$NID" "GET cloud"); a=$(cu "$C/_t/apps")
ok "30. removed: closed, forgotten, out of the keyring, and the app password given back to Nextcloud" "$(hs "$o" removed && ! hs "$o" "\"id\":\"$NID\"" && [ ! -e $T/kr/1001/cloud-$NID ] && [ "$a" = '[]' ] && [ ! -e $NM ] && echo 1)" "$o $a"
mode otherhost; o=$(t "POST cloud/login?url=localhost:$P1"); mode normal
ok "31. a Nextcloud that sends the sign-in elsewhere (another server's poll address): refused" "$(hs "$o" '"why":"proto"' && ! hs "$o" evil && echo 1)" "$o"
o=$(t "GET cloud/login?poll=0123456789abcdef0123456789abcdef" "GET cloud/login?poll=../../x" "POST cloud/login?url=http://localhost:$P1")
ok "32. an unknown or expired number (410), one that is not a number (400), plain http (400)" "$(hs "$o" ' 410 ' && [ "$(echo "$o" | grep -c ' 400 ')" = 2 ] && echo 1)" "$o"

# ---- J. removed; the lists
o=$(t "POST cloud/remove?id=$ID" "GET cloud");
ok "33. the WebDAV cloud removed: its password out of the keyring, its line gone" "$(hs "$o" removed && hs "$o" '"clouds":[]' && [ ! -e $T/kr/1001/cloud-$ID ] && echo 1)" "$o"
o=$LISTS
ok "34. rudolfd's lists are current (confinepure.py, winapi.py)" "$(echo "$o" | grep -q '^confinepure: current' && echo "$o" | grep -q '^winapi: current' && echo 1)" "$o"
echo "$((N - F))/$N passed"; [ $F = 0 ]
