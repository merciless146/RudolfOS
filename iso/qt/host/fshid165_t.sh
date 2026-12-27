#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): an account's own hidden files renamed, moved, put in the Trash and taken out of it
# through rudolfd (hid=1), and what stays where it is whatever is asked: each threat of the plan's table tried on a real file system,
# compiled from rudolfd.c (fixtures/fsuserapi.c), as fsuser164_t.sh does. Then each check is taken out of a copy of the source, one
# at a time, and the case that is there for it has to fail. Made-up accounts and files only. Needs root (a private mount namespace).
#   sh fshid165_t.sh            the cases, then the checks taken out
#   FSH_CASES=1 sh fshid165_t.sh   the cases alone; FSH_NOMUT=1: without taking checks out; FSH_ROUNDS, FSH_SEED: the random requests
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$FSU_INNER" ] && exec env FSU_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/fshid.XXXXXX); chmod 0711 $T
SYS=$T/src/iso/sys; mkdir -p $SYS $T/src/iso/qt/host/fixtures; cp $HERE/../../sys/*.c $HERE/../../sys/*.inc $HERE/../../sys/*.h $SYS/ 2>/dev/null; cp $HERE/fixtures/fsuserapi.c $T/src/iso/qt/host/fixtures/
build() { gcc -O1 -w -o $1 $T/src/iso/qt/host/fixtures/fsuserapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build $1"; return 1; }; }
build $T/t || exit 1
gcc -shared -fPIC -o $T/aba.so $HERE/fixtures/abaswap.c || { echo "FAIL build abaswap"; exit 1; }
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf; mount -t tmpfs none /home; mount -t tmpfs none /media
cp /etc/passwd $T/passwd; cp /etc/group $T/group; grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
for u in 1001 1002; do echo "acct$u:x:$u:$u::/home/acct$u:/bin/sh" >> $T/passwd; echo "acct$u:x:$u:" >> $T/group; done
sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001,acct1002' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
R=$T/accounts; printf 'uAdm1 1001\nuStd2 1002\n' > $T/map
export FSU_ROOT=$R FSU_MAP=$T/map FSU_DEBIAN=$T/deb FSU_LS=$T/ls.json
printf '%s' '{"data":{"bd95user":"{\"accts\":[{\"id\":\"uAdm1\",\"n\":\"Ann\",\"r\":\"admin\",\"h\":\"x\"},{\"id\":\"uStd2\",\"n\":\"Bob\",\"r\":\"user\",\"h\":\"x\"}]}"}}' > $T/ls.json
mkdir -p /home/acct1001 /home/acct1002; H=/home/acct1001; H2=/home/acct1002; W=$H/.wine/drive_c; TR=$H/.local/share/Trash; echo hello > $T/hello
DENY=".local/share/keyrings .gnupg .ssh .pki .password-store .Xauthority .ICEauthority .rudolf .rudolf-ls.json .Trash .git-credentials .netrc .aws .kube .docker .claude/.credentials.json .claude.json .claude.json.backup .config/gh .config/rudolf-devlink .local/share/kwalletd"
TICK=0123456789abcdef0123456789abcdef
sess() { rm -f /run/rudolf/home-session /run/rudolf/guest-session; case "$1" in guest) : > /run/rudolf/guest-session;; "") ;; *) echo "$1" > /run/rudolf/home-session;; esac; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
no() { [ "$(echo "$1" | grep -c ' 403 ')" = "$2" ]; }   # (every one of the N answers a 403)
# the two accounts' homes as they are before the cases
setup() {
	umount $H $H2 2>/dev/null; rm -rf $R /home/rudolf /media/sdb1; mkdir -p $R/uAdm1 $R/uStd2
	for x in uAdm1:1001 uStd2:1002; do mount --bind $R/${x%%:*} /home/acct${x##*:}; done
	mkdir -p $H/Documents $H2/Documents $H/.config/app/deep $H/.config/other $H/.cache/x $H/.firefox/p $W/windows $W/users/rudolf/Game $W/ProgramData "$W/Program Files" $H/.wine/dosdevices $TR/files $TR/info $H/.Recovered/17-1
	for d in $DENY; do mkdir -p "$(dirname $H/$d)"; case $d in *json*|*authority|*credentials|*netrc|*backup) echo "secret $d" > $H/$d;; *) mkdir -p $H/$d; echo "secret $d" > $H/$d/k;; esac; done
	echo conf > $H/.config/app/settings; echo d > $H/.config/app/deep/d; echo rc > $H/.toolrc; echo a > $H/.cache/x/a; echo f > $H/.firefox/p/f; echo dll > $W/windows/k.dll; echo g > $W/users/rudolf/Game/g; echo kept > $H/.Recovered/17-1/old; echo v > $H/Documents/v.txt
	# folders that hold a secret by its name, by the file itself (a hard link), and one a part of which cannot be looked at
	mkdir -p $H/.hold/a/.ssh $H/.hold2/a $H/.hold3 $H/.shut/in; echo k > $H/.hold/a/.ssh/k; echo k > $H/.hold2/a/.rudolf-k; ln $H/.git-credentials $H/.hold3/plain; echo s > $H/.shut/in/s; chmod 000 $H/.shut/in
	# links: to the home, to .config, to .ssh, and a hidden one
	ln -s $H $H/Documents/toHome; ln -s $H/.config $H/Documents/toConf; ln -s $H/.ssh $H/Documents/toSsh; ln -s .ssh $H/.lnk
	# what a Linux app put in the Trash: .config/gh, and a folder with a secret in it
	mkdir -p $TR/files/gh $TR/files/bag/.gnupg; echo tok > $TR/files/gh/hosts.yml; echo k > $TR/files/bag/.gnupg/k
	printf '[Trash Info]\nPath=%s\nDeletionDate=2026-12-26T10:00:00\n' $H/.config/gh > $TR/info/gh.trashinfo; printf '[Trash Info]\nPath=%s\nDeletionDate=2026-12-26T10:00:00\n' $H/.bag > $TR/info/bag.trashinfo
	chown -hR 1001:1001 $R/uAdm1; mkdir -p $H2/.app; echo b > $H2/.app/b; chown -hR 1002:1002 $R/uStd2; chmod 700 $R/uAdm1 $R/uStd2
	mkdir -p /home/rudolf/Documents/.h /home/rudolf/Pictures /home/rudolf/Downloads/.quarantine /home/rudolf/Games /media/sdb1/.h; echo v > /home/rudolf/Downloads/.quarantine/virus; chown -R 1000:1000 /home/rudolf; chmod 2775 /home/rudolf/Documents /home/rudolf/Documents/.h; chown -R 1001:1000 /media/sdb1; sess uAdm1
}
# what is on the deny list, whole and where it was
kept() { for d in $DENY; do [ -e $H/$d ] || { echo "gone: $d"; return 1; }; done; }
M=; N=0; F=0; BAD=
ok() { if [ -n "$M" ]; then [ "$2" = 1 ] || BAD="$BAD $1 "; return; fi; N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1. $4"; else echo "FAIL $1. $4 - $3"; F=$((F+1)); fi; }
cases() {
	t() { $B "$@"; }
	setup
	o=$(t "POST fs/move?from=$H/.toolrc&to=$H/.toolrc2" "POST fs/trash?path=$H/.toolrc" "GET fs/trash?path=$H/.toolrc" "POST fs/move?from=$H/.toolrc&to=$H/.toolrc2&all=1"); a=$(no "$o" 4 && [ -f $H/.toolrc ] && echo 1)
	o2=$(t "POST fs/move?from=$H/.toolrc&to=$H/.toolrc2&hid=1" "POST fs/move?from=$H/.config/app&to=$H/.config/app2&hid=1" "POST fs/move?from=$H/.config/app2&to=$H/Documents/app&hid=1" "POST fs/move?from=$H/Documents/app&to=$H/.config/app&hid=1")
	ok 1 "$([ "$a" = 1 ] && [ "$(echo "$o2" | grep -c ' 200 ')" = 4 ] && [ "$(cat $H/.toolrc2)" = rc ] && [ "$(cat $H/.config/app/settings)" = conf ] && [ "$(stat -c %u $H/.toolrc2)" = 1001 ] && [ ! -e $H/Documents/app ] && echo 1)" "$o $o2" "a hidden file renamed, a hidden folder renamed, moved out and back, with hid=1 alone (without it, or with all=1: 403)"
	o=$(t "GET fs/trash?path=$H/.firefox&hid=1" "POST fs/trash?path=$H/.firefox&hid=1" "GET fs/trash-list" "GET fs/trash-list?hid=1" "POST fs/trash-restore?trash=$H&name=.firefox"); a=$([ -f $TR/files/.firefox/p/f ] && [ ! -e $H/.firefox ] && echo 1); o2=$(t "POST fs/trash-restore?trash=$H&name=.firefox&hid=1")
	ok 2 "$([ "$a" = 1 ] && hs "$o" '"trash":true' && ! echo "$o" | sed -n 3p | grep -q firefox && echo "$o" | sed -n 4p | grep -q "\"path\":\"$H/.firefox\"" && echo "$o" | sed -n 5p | grep -q ' 403 ' && hs "$o2" ' 200 ' && [ -f $H/.firefox/p/f ] && echo 1)" "$o $o2" "a hidden folder put in the Trash, named there and put back with hid=1; without it counted, not named, not put back"
	o=; k=0; for d in $DENY; do o="$o
$(t "POST fs/move?from=$H/$d&to=$H/Documents/x&hid=1" "POST fs/move?from=$H/$d&to=$H/.x&hid=1" "POST fs/trash?path=$H/$d&hid=1" "GET fs/trash?path=$H/$d&hid=1")"; k=$((k+4)); done
	ok 3 "$(no "$o" $k && kept && [ ! -e $H/Documents/x ] && [ ! -e $H/.x ] && echo 1)" "$(echo "$o" | grep -v ' 403 ') $(kept)" "every name on the deny list: not moved, renamed or trashed ($k requests, 403 each)"
	o=$(t "POST fs/move?from=$H/.ssh/k&to=$H/Documents/x&hid=1" "POST fs/trash?path=$H/.config/gh/k&hid=1" "POST fs/move?from=$H/Documents/v.txt&to=$H/.ssh/v&hid=1" "POST fs/move?from=$H/.local/share/keyrings/k&to=$H/.local/share/k&hid=1" "GET fs/read?path=$H/.ssh/k&hid=1" "GET fs/list?path=$H/.config&hid=1")
	ok 4 "$(no "$o" 6 && kept && [ -f $H/Documents/v.txt ] && echo 1)" "$o" "...nor what is in them, nothing put into them; hid=1 reads and lists nothing"
	o=; for d in .config .local .local/share .claude; do o="$o
$(t "POST fs/move?from=$H/$d&to=$H/Documents/x&hid=1" "POST fs/move?from=$H/$d&to=$H/.x&hid=1")"; done
	ok 5 "$(no "$o" 8 && [ "$(echo "$o" | grep -c 'passwords and keys')" = 8 ] && kept && [ ! -e $H/.x ] && echo 1)" "$o" "a folder above one of them (.config, .local, .local/share, .claude) is not moved, and the answer says why"
	o=$(t "POST fs/trash?path=$H/.config&hid=1" "GET fs/trash?path=$H/.config&hid=1" "POST fs/trash?path=$H/.local/share&hid=1" "POST fs/trash?path=$H/.claude&hid=1")
	ok 6 "$(no "$o" 4 && kept && echo 1)" "$o" "...nor trashed"
	sess uStd2; mkdir -p $H2/.config/new $H2/.claude; ln -s $H2 $H2/Documents/toHome; chown -hR 1002:1002 $R/uStd2; o=$(t "POST fs/move?from=$H2/Documents/toHome/.config&to=$H2/Documents/c&hid=1" "POST fs/move?from=$H2/.config&to=$H2/Documents/c&hid=1" "POST fs/trash?path=$H2/.claude&hid=1" "POST fs/move?from=$H2/.app&to=$H2/.local&hid=1" "POST fs/move?from=$H2/.app&to=$H2/.ssh&hid=1" "POST fs/move?from=$H2/.app&to=$H2/.rudolf-x&hid=1"); sess uAdm1
	ok 7 "$(no "$o" 6 && [ -d $H2/.config/new ] && [ -d $H2/.app ] && [ ! -e $H2/.local ] && echo 1)" "$o" "...before there is a secret in it too (through a link as well), and nothing is given such a name"
	o=$(t "POST fs/move?from=$H/.hold&to=$H/Documents/h&hid=1" "POST fs/move?from=$H/.hold2&to=$H/.h2&hid=1"); a=$(no "$o" 2 && [ -d $H/.hold ] && [ -d $H/.hold2 ] && echo 1); o2=$(t "POST fs/trash?path=$H/.hold&hid=1" "GET fs/trash?path=$H/.hold2&hid=1")
	ok 8 "$([ "$a" = 1 ] && no "$o2" 2 && [ -d $H/.hold ] && echo 1)" "$o $o2" "a hidden folder that holds a secret by its name, however deep: not moved, not trashed"
	o=$(t "POST fs/move?from=$H/.hold3&to=$H/Documents/h3&hid=1" "POST fs/trash?path=$H/.hold3&hid=1")
	ok 9 "$(no "$o" 2 && [ -d $H/.hold3 ] && echo 1)" "$o" "...or the secret file itself under another name (a hard link)"
	o=$(t "POST fs/move?from=$H/.shut&to=$H/Documents/s&hid=1" "POST fs/trash?path=$H/.shut&hid=1")
	ok 10 "$(no "$o" 2 && hs "$o" 'cannot be looked at' && [ -d $H/.shut ] && echo 1)" "$o" "...or a part that cannot be looked at: not known, so refused"
	o=$(t "POST fs/move?from=$H/Documents/toHome/.local&to=$H/Documents/l&hid=1" "POST fs/move?from=$H/Documents/toHome/.config&to=$H/.c&hid=1" "POST fs/trash?path=$H/Documents/toHome/.config&hid=1" "POST fs/move?from=$H/Documents/toConf/gh&to=$H/Documents/g&hid=1" "POST fs/trash?path=$H/Documents/toConf/gh&hid=1" "POST fs/move?from=$H/Documents/toSsh/k&to=$H/Documents/k&hid=1" "POST fs/move?from=$H/.firefox&to=$H/Documents/toSsh/f&hid=1" "POST fs/move?from=$H/.firefox&to=$H/Documents/toHome/.claude.json/f&hid=1")
	ok 11 "$(no "$o" 8 && kept && [ -d $H/.firefox ] && echo 1)" "$o" "through a link in the home (to the home, .config, .ssh): as if named directly"
	o=$(t "POST fs/move?from=$H/.lnk&to=$H/.lnk2&hid=1" "POST fs/trash?path=$H/.lnk&hid=1")
	ok 12 "$(echo "$o" | sed -n 1p | grep -q ' 404 ' && echo "$o" | sed -n 2p | grep -q ' 200 ' && [ -L $TR/files/.lnk ] && [ -f $H/.ssh/k ] && echo 1)" "$o" "a hidden link to a secret: the link alone trashed, never what it leads to"
	o=$(t "POST fs/move?from=$H/.config/../.ssh&to=$H/Documents/x&hid=1" "POST fs/move?from=$H/./.ssh&to=$H/Documents/x&hid=1" "POST fs/move?from=$H//.ssh&to=$H/Documents/x&hid=1" "POST fs/move?from=$H/.config/..&to=$H/Documents/x&hid=1" "POST fs/trash?path=$H/.config/.&hid=1" "POST fs/move?from=$H/.firefox&to=$H/.config/../.ssh/x&hid=1" "POST fs/move?from=$H/.ssh/&to=$H/Documents/x&hid=1" "POST fs/trash?path=$H/.config/&hid=1" "POST fs/trash?path=$H/&hid=1" "POST fs/move?from=$H&to=$H/.x&hid=1")
	ok 13 "$([ "$(echo "$o" | grep -c ' 40[03] ')" = 10 ] && kept && [ -d $H/.firefox ] && echo 1)" "$o" "dots, \"..\", \"//\", a slash at the end; the home itself"
	o=$(t "POST fs/move?from=$H/.toolrc2&to=$H/.SSH&hid=1" "POST fs/move?from=$H/.SSH&to=$H/.ssh&hid=1" "POST fs/move?from=$H/.SSH&to=$H/.toolrc2&hid=1")
	ok 14 "$(echo "$o" | sed -n 2p | grep -q ' 403 ' && [ "$(cat $H/.toolrc2)" = rc ] && kept && echo 1)" "$o" "case: .SSH is another file than .ssh, and is not made .ssh"
	o=$(t "GET fs/trash-list?hid=1" "POST fs/trash-restore?trash=$H&name=gh&hid=1" "POST fs/trash-restore?trash=$H&name=gh&to=$H/Documents/gh&hid=1" "GET fs/read?path=$TR/files/gh/hosts.yml&all=1" "GET fs/list?path=$TR/files&all=1" "POST fs/copy?from=$TR/files/gh/hosts.yml&to=$H/Documents/y&all=1" "POST fs/move?from=$TR/files/gh&to=$H/Documents/gh&hid=1")
	ok 15 "$(no "$o" 6 && ! echo "$o" | sed -n 1p | grep -q '"name":"gh"' && [ -d $TR/files/gh ] && [ ! -e $H/Documents/y ] && echo 1)" "$o" "a secret a Linux app put in the Trash: counted, never named, put back, read or taken out by its path there"
	o=$(t "POST fs/trash-restore?trash=$H&name=bag&hid=1" "POST fs/trash-restore?trash=$H&name=bag&to=$H/Documents/bag&hid=1")
	ok 16 "$(no "$o" 2 && [ -d $TR/files/bag ] && echo 1)" "$o" "...nor a folder of the Trash with a secret in it"
	printf '[Trash Info]\nPath=%s\n' $H/Documents/n > $H/Documents/n.trashinfo; chown 1001:1001 $H/Documents/n.trashinfo; o=$(t "POST fs/move?from=$H/Documents/n.trashinfo&to=$TR/info/n.trashinfo&hid=1" "POST fs/move?from=$TR/info/gh.trashinfo&to=$H/Documents/i&hid=1" "POST fs/trash?path=$TR&hid=1" "POST fs/trash?path=$TR/files/gh&hid=1")
	ok 17 "$(no "$o" 4 && [ -f $TR/info/gh.trashinfo ] && [ ! -e $TR/info/n.trashinfo ] && echo 1)" "$o" "the Trash's own records: none put there, none taken away"
	o=$(t "POST fs/move?from=$H/.wine&to=$H/.w&hid=1" "POST fs/trash?path=$H/.wine&hid=1" "POST fs/trash?path=$W&hid=1" "POST fs/move?from=$W/windows&to=$W/w&hid=1" "POST fs/move?from=$W/windows/k.dll&to=$H/Documents/k&hid=1" "POST fs/move?from=$W/users&to=$W/u&hid=1" "POST fs/move?from=$H/Documents/toHome/.wine/drive_c/users&to=$W/u&hid=1" "POST fs/trash?path=$H/.Recovered&hid=1" "POST fs/move?from=$H/.Recovered/17-1&to=$H/Documents/r&hid=1"); o2=$(t "POST fs/move?from=$W/users/rudolf/Game&to=$W/users/rudolf/Game2&hid=1")
	ok 18 "$(no "$o" 9 && hs "$o2" ' 200 ' && [ -d $W/users/rudolf/Game2 ] && [ -f $W/windows/k.dll ] && [ -d $H/.Recovered/17-1 ] && echo 1)" "$o $o2" "Wine's drive, its first folders and windows, and Recovered files stay; a program in Wine's drive is renamed"
	o=$(t "POST fs/write?path=$H/.toolrc2&hid=1 <$T/hello" "POST fs/write?path=$H/.bashrc&hid=1 <$T/hello" "POST fs/mkdir?path=$H/.n&hid=1" "POST fs/delete?path=$H/.toolrc2&hid=1" "POST fs/copy?from=$H/Documents/v.txt&to=$H/.v&hid=1" "POST fs/copy?from=$H/.toolrc2&to=$H/Documents/t&hid=1" "GET fs/perm?path=$H/.toolrc2&hid=1" "GET fs/tree?path=$H/.config&hid=1" "GET fs/hash?path=$H/.toolrc2&hid=1")
	ok 19 "$(no "$o" 9 && [ "$(cat $H/.toolrc2)" = rc ] && [ ! -e $H/.bashrc ] && [ ! -e $H/.v ] && [ ! -e $H/.n ] && echo 1)" "$o" "nothing else with hid=1: no hidden file written, made, copied, or deleted for good"
	o=$(t "POST fs/move?from=$H/.toolrc2&to=$H/.config/app/settings&hid=1" "POST fs/move?from=$H/.config/app&to=$H/.config/app/deep/x&hid=1" "POST fs/move?from=$H/.nothing&to=$H/.n&hid=1" "POST fs/move?from=$H/.config/other&to=$H/Documents/toConf/other/in&hid=1")
	ok 20 "$(echo "$o" | sed -n 1p | grep -q ' 409 ' && echo "$o" | sed -n 2p | grep -q ' 400 ' && echo "$o" | sed -n 3p | grep -q ' 404 ' && echo "$o" | sed -n 4p | grep -q ' 400 ' && [ "$(cat $H/.config/app/settings)" = conf ] && [ -d $H/.config/other ] && echo 1)" "$o" "never over something that is there, never into itself (through a link too)"
	o=$(t "POST fs/move?from=/home/rudolf/Documents/.h&to=/home/rudolf/Documents/h&hid=1" "POST fs/trash?path=/media/sdb1/.h&hid=1" "POST fs/move?from=/media/sdb1/.h&to=/media/sdb1/h&hid=1" "POST fs/move?from=/home/rudolf/Downloads/.quarantine/virus&to=/home/rudolf/Downloads/v&hid=1" "POST fs/move?from=$H2/.app&to=$H2/.a&hid=1" "POST fs/trash?path=$H2/.app&hid=1" "POST fs/move?from=$H/.toolrc2&to=$H2/.t&hid=1" "POST fs/move?from=/etc/.pwd.lock&to=/etc/x&hid=1")
	ok 21 "$(no "$o" 8 && [ -d $H2/.app ] && [ -d /media/sdb1/.h ] && [ -f /home/rudolf/Downloads/.quarantine/virus ] && echo 1)" "$o" "only the account's own home: a shared folder's, a drive's, the quarantine's, another account's and the system's hidden files refused"
	t "ticket uStd2" >/dev/null; G=$(t "POST fs/open?acct=uStd2&t=$TICK" | sed -n 's/.*"grant":"\([0-9a-f]*\)".*/\1/p'); o=$(t "GET fs/list?path=$R/uStd2&grant=$G" "POST fs/move?from=$R/uStd2/.app&to=$R/uStd2/.a&grant=$G&hid=1" "POST fs/trash?path=$R/uStd2/.app&grant=$G&hid=1" "GET fs/trash?path=$R/uStd2/.app&grant=$G&hid=1")
	ok 22 "$([ ${#G} = 32 ] && echo "$o" | sed -n 1p | grep -q ' 200 ' && no "$o" 3 && [ -d $H2/.app ] && echo 1)" "$o" "an administrator with another account's folder open: still read only"
	sess uStd2; o=$(t "POST fs/move?from=$H2/.app&to=$H2/.app2&hid=1" "POST fs/move?from=$H/.toolrc2&to=$H2/.t&hid=1" "POST fs/trash?path=$H/.toolrc2&hid=1" "POST fs/move?from=$R/uAdm1/.toolrc2&to=$H2/.t&hid=1")
	ok 23 "$(echo "$o" | sed -n 1p | grep -q ' 200 ' && no "$o" 3 && [ -f $H/.toolrc2 ] && [ "$(stat -c %u $H2/.app2)" = 1002 ] && echo 1)" "$o" "a standard account: its own the same way, the administrator's never"
	sess guest; o=$(t "POST fs/move?from=/home/rudolf/Documents/.h&to=/home/rudolf/Documents/h&hid=1" "POST fs/trash?path=$H2/.app2&hid=1" "POST fs/move?from=$H/.toolrc2&to=/home/rudolf/Documents/t&hid=1"); sess ""; o="$o
$(t "POST fs/move?from=/home/rudolf/Documents/.h&to=/home/rudolf/Documents/h&hid=1" "POST fs/move?from=$H/.toolrc2&to=/home/rudolf/Documents/t&hid=1")"; sess uAdm1
	ok 24 "$(no "$o" 5 && [ -d /home/rudolf/Documents/.h ] && [ -f $H/.toolrc2 ] && echo 1)" "$o" "Guest and nobody signed in: nothing"
	# a name changed between the check and the use: a program of the account's swaps a clean folder and one with a secret, over and over
	mkdir -p $H/.race/clean $H/.race/dirty/.ssh; (cd $H/.race/clean && seq -f 'f%g' 1 4000 | xargs touch); echo k > $H/.race/dirty/.ssh/k; chown -R 1001:1001 $H/.race
	python3 -I - $H/.race <<'P' &
import ctypes,sys,time,os
l=ctypes.CDLL(None,use_errno=True);d=sys.argv[1].encode();e=time.time()+60
while time.time()<e and not os.path.exists(d+b'/stop'):
    l.renameat2(-100,d+b'/clean',-100,d+b'/dirty',2);time.sleep(.0007)
P
	SW=$!; hit=0; won=0; i=0; q=; while [ $i -lt 40 ]; do q="$q
POST fs/move?from=$H/.race/clean&to=$H/Documents/r$i&hid=1
POST fs/move?from=$H/Documents/r$i&to=$H/.race/clean&hid=1"; i=$((i+1)); done
	IFS='
'; set -- $q; unset IFS; o=$($B "$@"); touch $H/.race/stop; wait $SW 2>/dev/null; ls -d $H/Documents/r*/.ssh >/dev/null 2>&1 && hit=1
	won=$(echo "$o" | grep -c ' 200 ')
	ok 25 "$([ $hit = 0 ] && [ $(ls -d $H/Documents/r* 2>/dev/null | wc -l) -le 1 ] && [ $won -ge 1 ] && echo 1)" "hit $hit, moved $won, $(ls -d $H/Documents/r* 2>/dev/null) $(echo "$o" | sort | uniq -c | head -5)" "a folder swapped for one with a secret while it is looked through: never the wrong one moved ($won moves done, the rest refused)"
	o=$(t "POST fs/trash?path=$H/.config/other&hid=1" "POST fs/trash-empty?trash=$H&name=other" "POST fs/trash-empty")
	ok 26 "$([ "$(echo "$o" | grep -c ' 200 ')" = 3 ] && [ -z "$(ls -A $TR/files)" ] && kept && echo 1)" "$o" "the Trash emptied: what was put there gone, the secrets of the home untouched"
	# (item 1 e) the search, while hidden files are shown: all=1. Everything here is named zqk-something
	setup; mkdir -p $H/.config/app/zqk-in/b/c/d $H/Documents/.git $H/.ssh/zqk-d $H/.config/gh/zqk-d $TR/files/zqk-t $H/.hold/a/.ssh/zqk-d $H/.many
	for f in Documents/zqk-seen .zqk-top .config/app/zqk-in/b/zqk-5 .config/app/zqk-in/b/c/d/zqk-far Documents/.git/zqk-git .ssh/zqk-k .ssh/zqk-d/k .config/gh/zqk-k .rudolf-zqk .hold/a/.ssh/zqk-k .hold/a/zqk-ok; do echo x > $H/$f; done
	ln -s $H/.ssh $H/.zqk-link; ln $H/.ssh/zqk-k $H/.hold/a/zqk-same; chown -hR 1001:1001 $R/uAdm1; mkdir -p $R/uStd2/.zqk-other /home/rudolf/Documents/.zqk-sh /media/sdb1/.zqk-drv; [ -d /persist ] || { mkdir /persist && MKP=1; }
	o=$(t "GET fs/search?path=$H&q=zqk"); o2=$(t "GET fs/search?path=$H&q=ZQK&all=1"); g=1; for f in .zqk-top .config/app/zqk-in .config/app/zqk-in/b/zqk-5 Documents/.git/zqk-git .hold/a/zqk-ok; do hs "$o2" "\"p\":\"$f\"" || g="$g no $f"; done
	ok 27 "$([ "$g" = 1 ] && hs "$o" '"p":"Documents/zqk-seen"' && ! hs "$o" '/.' && ! hs "$o" '"p":".' && ! hs "$o2" 'zqk-seen' && ! hs "$o2" 'zqk-far' && hs "$o2" '"truncated":false' && echo 1)" "$g $o $o2" "fs/search with all=1 finds what is hidden (its page has the rest), five folders down; without it nothing hidden, as before"
	ok 28 "$(! hs "$o2" '.ssh' && ! hs "$o2" '.config/gh' && ! hs "$o2" 'Trash' && ! hs "$o2" '.rudolf' && ! hs "$o2" 'zqk-link' && echo 1)" "$o2" "...and names nothing secret, nothing in it, no link and nothing of the Trash's"
	o=$(t "GET fs/search?path=$H/.ssh&q=zqk&all=1" "GET fs/search?path=$H/Documents/toSsh&q=zqk&all=1" "GET fs/search?path=$H/.config/gh&q=zqk&all=1" "GET fs/search?path=$TR/files&q=zqk&all=1" "GET fs/search?path=$R/uStd2&q=zqk&all=1" "GET fs/search?path=$H2&q=zqk&all=1" "GET fs/search?path=/persist&q=zqk&all=1" "GET fs/search?path=$H/.config&q=zqk" "GET fs/search?path=$H/.config&q=zqk&hid=1"); o2=$(t "GET fs/search?path=/home/rudolf/Documents&q=zqk&all=1" "GET fs/search?path=/media/sdb1&q=zqk&all=1"); sess guest; o3=$(t "GET fs/search?path=/home/rudolf/Documents&q=zqk&all=1" "GET fs/search?path=$H&q=zqk&all=1"); sess uAdm1
	ok 29 "$(no "$o" 9 && ! hs "$o2" 'zqk-' && ! hs "$o3" 'zqk-' && echo 1)" "$o $o2 $o3" "...only in the account's own home: not from a secret folder (through a link too), another account's, the disk's (an administrator asks), a drive's or a shared folder's; Guest nothing"
	(cd $H/.many && seq -f 'zqm%g' 1 21000 | xargs touch); chown -R 1001:1001 $H/.many; o=$(t "GET fs/search?path=$H&q=zqm&all=1"); rm -rf $H/.many; mkdir $H/.many; (cd $H/.many && seq -f 'd%g' 1 1500 | xargs mkdir); chown -R 1001:1001 $H/.many; o2=$(t "GET fs/search?path=$H/.many&q=nothing-so&all=1")
	ok 30 "$(hs "$o" '"truncated":true' && hs "$o2" '"truncated":true' && [ "$(echo "$o" | grep -o '"p":' | wc -l)" = 1000 ] && echo 1)" "$(echo "$o $o2" | cut -c1-300)" "...a home too full to be looked through whole: 1,000 found, and said to be a part"
	# the paths as File Explorer asks for them: the account's folder on the disk, not /home/NAME
	sess uStd2; S=$R/uStd2; mkdir -p $H2/.ssh $H2/.cfg/app $H2/Documents/Sub; echo k > $H2/.ssh/k; echo c > $H2/.cfg/app/zqk-c; chown -hR 1002:1002 $S; o=$(t "GET fs/list?path=$S&all=1" "GET fs/list?path=$S/.cfg/app&all=1" "GET fs/read?path=$S/.cfg/app/zqk-c&all=1" "GET fs/search?path=$S&q=zqk-c&all=1" "GET fs/trash?path=$S/.cfg&hid=1" "POST fs/move?from=$S/.cfg&to=$S/Documents/Sub/.cfg&hid=1" "POST fs/move?from=$S/Documents/Sub/.cfg/app&to=$S/Documents/app&hid=1" "POST fs/trash?path=$S/Documents/Sub/.cfg&hid=1" "POST fs/move?from=$S/.ssh&to=$S/Documents/s&hid=1" "GET fs/list?path=$S/.ssh&all=1" "GET fs/list?path=$R/uAdm1&all=1"); sess uAdm1
	ok 33 "$([ "$(echo "$o" | grep -c ' 200 ')" = 8 ] && no "$o" 3 && echo "$o" | sed -n 1p | grep -q '"name":".ssh","dir":true,"size":0,"mtime":0,"bad":"secret"' && hs "$o" '"p":".cfg/app/zqk-c"' && [ -f $H2/Documents/app/zqk-c ] && [ -d $H2/.local/share/Trash/files/.cfg ] && [ -f $H2/.ssh/k ] && echo 1)" "$o" "by the paths File Explorer uses (the account's folder on the disk), a standard account: listed, opened, found, moved, trashed; its .ssh and another account's folder not"
	# a name changed and changed back, at the moment that counts (fixtures/abaswap.c): the folder with a secret found, the clean one looked through; or
	# the clean one looked through, then the other under its name. A move, the Trash, and out of it
	g=1; for w in early late; do for y in move trash trash-restore; do
		setup; D=$H; [ $y = trash-restore ] && D=$TR/files; mkdir -p $D/.aba $D/.other; c=.other; [ $w = late ] && c=.aba; s=.aba; [ $w = late ] && s=.other; echo c > $D/$c/clean; mkdir $D/$s/.ssh; echo k > $D/$s/.ssh/aba-secret
		printf '[Trash Info]\nPath=%s\nDeletionDate=2026-12-26T10:00:00\n' $H/.aba > $TR/info/.aba.trashinfo; [ $y = trash-restore ] || rm $TR/info/.aba.trashinfo; chown -hR 1001:1001 $R/uAdm1
		case $y in move) q="POST fs/move?from=$H/.aba&to=$H/Documents/aba&hid=1";; trash) q="POST fs/trash?path=$H/.aba&hid=1";; *) q="POST fs/trash-restore?trash=$H&name=.aba&hid=1";; esac
		o=$(LD_PRELOAD=$T/aba.so ABA_NAME=.aba ABA_OTHER=.other ABA_WHEN=$w $B "$q" 2>&1); f=$(cd $H && find . -name aba-secret); d=${D#$H}; d=.${d:+$d}
		case "$f" in "$d/.aba/.ssh/aba-secret"|"$d/.other/.ssh/aba-secret") ;; *) g="$g $w-$y:$f";; esac; hs "$o" ' 200 ' && g="$g $w-$y:$o"; hs "$o" 'it changed while' || g="$g $w-$y:$o"; [ $y != trash ] || [ ! -e $TR/info/.aba.trashinfo ] || g="$g record left"; done; done
	ok 36 "$g" "$g" "a folder changed for one with a secret and back while it is looked through, or right after: not moved, not trashed, not put back (each at the very moment, by a library that does it)"
	# ...and its name taken again before what came can go back: it stays in the Trash with its record, so it is seen there (as .hold's kind is), and not put back
	setup; mkdir -p $H/.aba $H/.other/.ssh; echo c > $H/.aba/clean; echo k > $H/.other/.ssh/aba-secret; chown -hR 1001:1001 $R/uAdm1
	o=$(ABA_FILL=1 LD_PRELOAD=$T/aba.so ABA_NAME=.aba ABA_OTHER=.other ABA_WHEN=late $B "POST fs/trash?path=$H/.aba&hid=1" 2>&1); o2=$(t "GET fs/trash-list?hid=1" "POST fs/trash-restore?trash=$H&name=.aba&hid=1")
	ok 37 "$(hs "$o" 'it changed while' && [ -f $TR/files/.aba/.ssh/aba-secret ] && [ -f $TR/info/.aba.trashinfo ] && hs "$o2" '"name":".aba"' && no "$o2" 1 && echo 1)" "$o $o2 $(ls -A $TR/files $TR/info)" "...its name taken again, so it cannot go back: it is in the Trash with its record, seen there, and stays there"
	# (item 1 d) links of any name, which home/list leaves out: where they lead, when the account may read that
	setup; D=$H/Documents; ln -s nowhere $D/toGone; ln -s $H2 $D/toOther; ln -s /etc/shadow $D/toShadow; ln -s $H/.config/gh $D/toGh; ln -s $H/.hold3/plain $D/toSame; ln -s v.txt $D/toV; ln -s $D/toConf $D/toTo; mkfifo $D/pipe; chown -hR 1001:1001 $D
	ln -s $D "$H/odd\"}],\"x"; o=$(t "GET fs/list?path=$D&all=1" "GET fs/list?path=$R/uAdm1/Documents&all=1"); o2=$(t "GET fs/list?path=$D"); o3=$(t "GET fs/list?path=$H&all=1")
	a() { echo "$1" | grep -o "{\"name\":\"$2\"[^}]*}" | grep -q "$3" || g="$g $2"; }
	g=1; for k in 1 2; do l=$(echo "$o" | sed -n ${k}p); a "$l" toHome "\"to\":\"$H\"}"; a "$l" toConf "\"to\":\"$H/.config\"}"; a "$l" toTo "\"to\":\"$H/.config\"}"; a "$l" toV '"dir":false,"size":2,.*/Documents/v.txt"}'; for x in toGone toOther toShadow toGh toSsh toSame; do a "$l" $x '"size":0,"mtime":0,"bad":"link"}'; done; a "$l" pipe '"bad":"unreadable"}'; a "$l" v.txt '"mtime":[0-9]*}'; done
	ok 34 "$([ "$g" = 1 ] && [ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && ! hs "$o" "\"to\":\"$H2" && ! hs "$o" '"to":"/etc' && ! hs "$o" '"to":"'$H/.config/gh && ! hs "$o" 'hold3' && hs "$o3" 'odd\"}],\"x","dir":true' && echo 1)" "$g $o $o3" "a link of any name is listed with where it leads; one to a secret (by its name, or the same file by another), another account's, the system's or nothing says only that it is a link; a pipe cannot be read"
	ok 35 "$(! hs "$o2" '"to":' && hs "$o2" '"name":"toHome"' && echo 1)" "$o2" "...and without all=1 nothing says where, as before"
}
B=$T/t; cases
# requests made up at random from the names above (FSH_SEED, FSH_ROUNDS of 2,000): whatever they do to the rest, each secret file is where it was,
# and nowhere else
fuzz() {
	cat > $T/fz.py <<'P'
import random,sys,os,urllib.parse
H,H2,R,TR,mode,seed=sys.argv[1:7]
def where():
    o={}
    for top in (H,'/media/sdb1','/home/rudolf','/home/acct1002'):
        for d,ds,fs in os.walk(top):
            for f in fs:
                p=os.path.join(d,f)
                if os.path.islink(p): continue
                t=open(p,errors='replace').read(20)
                if t.startswith(('secret','tok')) or t=='k\n' or t.startswith('v') and '.quarantine' in p: o.setdefault(os.stat(p).st_ino,set()).add(p)
    return o
if mode=='where':
    for k,v in sorted(where().items()): print(k,sorted(v))
    sys.exit()
rnd=random.Random(int(seed)); N=['.ssh','.config','gh','app','app2','.local','share','keyrings','Trash','files','info','.claude','.claude.json','.gnupg','k','.toolrc','.cache','x','.hold','a','.hold2','.hold3','.shut','.wine','drive_c','users','rudolf','windows','Game','Documents','toHome','toConf','toSsh','.lnk','bag','.bag','gh.trashinfo','.rudolf','.Trash','.x','.y','z','.firefox','p','..','.','','.SSH','.Recovered','17-1','.config2','.git-credentials','plain','deep']
T=[H]*8+[R+'/uAdm1']*3+[H+'/Documents',H+'/.config',H+'/.local/share',TR+'/files',TR+'/info',H+'/Documents/toHome',H2,'/media/sdb1','/home/rudolf/Documents','/home/rudolf/Downloads/.quarantine','/']
E=[os.path.join(d,n) for d,ds,fs in os.walk(H) for n in ds+fs]
def P():
    if rnd.random()<.5: return urllib.parse.quote(rnd.choice(E)+rnd.choice(('','','','2','/z')))
    return urllib.parse.quote(rnd.choice(T)+''.join('/'+rnd.choice(N) for _ in range(rnd.choice((0,1,1,1,2,2,3)))))
o=[]
for _ in range(2000):
    k=rnd.random(); a='&all=1' if rnd.random()<.1 else ''
    if k<.6: q='POST fs/move?from=%s&to=%s&hid=1'%(P(),P())
    elif k<.75: q='POST fs/trash?path=%s&hid=1'%P()
    elif k<.8: q='GET fs/trash?path=%s&hid=1'%P()
    elif k<.95: q='POST fs/trash-restore?trash=%s&name=%s&hid=1'%(H,urllib.parse.quote(rnd.choice(N)))+('&to='+P() if rnd.random()<.6 else '')
    else: q='POST fs/copy?from=%s&to=%s&hid=1'%(P(),P())
    o.append(q+a)
sys.stdout.write('\0'.join(o))
P
	i=0; done=0; bad=; while [ $i -lt ${FSH_ROUNDS:-10} ]; do
		setup; python3 -I $T/fz.py $H $H2 $R $TR where 0 > $T/w1; python3 -I $T/fz.py $H $H2 $R $TR gen $((${FSH_SEED:-165}+i)) | xargs -0 -n 1000 $B > $T/fzo 2>&1; done=$((done+$(grep -c 'message":"\(moved\|restored\|copied\)' $T/fzo)))
		python3 -I $T/fz.py $H $H2 $R $TR where 0 > $T/w2; cmp -s $T/w1 $T/w2 || bad="$bad seed $((${FSH_SEED:-165}+i)): $(diff $T/w1 $T/w2 | head -4)"; i=$((i+1)); done; }
if [ -z "$FSH_CASES" ]; then
	fuzz; ok 31 "$([ -z "$bad" ] && [ $(wc -l < $T/w1) -ge 25 ] && [ $done -ge 100 ] && echo 1)" "$done done;$bad" "requests made up at random ($((${FSH_ROUNDS:-10}*2000)), $done of them done): each of $(wc -l < $T/w1) secret files where it was and nowhere else"
fi
# what the look through a folder costs: 100,000 files
if [ -z "$FSH_CASES" ]; then
	mkdir -p $H/.big; (cd $H/.big && for i in $(seq 0 99); do mkdir d$i; (cd d$i && seq -f 'f%g' 1 1000 | xargs touch); done); chown -R 1001:1001 $H/.big; s=$(date +%s%N); o=$($B "POST fs/move?from=$H/.big&to=$H/.big2&hid=1"); ms=$((($(date +%s%N)-s)/1000000))
	ok 32 "$(hs "$o" ' 200 ' && [ $ms -lt 3000 ] && echo 1)" "$o $ms ms" "a hidden folder of 100,000 files looked through and renamed in $ms ms (under 3,000)"
	rm -rf $H/.big2
	# each check taken out of a copy of the source: the case that is there for it fails
	mut() {   # CASES WHAT FILE OLD NEW: OLD, there once, made NEW; one of CASES has to fail
		cp $SYS/$3 $T/keep; M=1; BAD=; python3 -I - "$SYS/$3" "$4" "$5" <<'P' || { M=; N=$((N+1)); F=$((F+1)); echo "FAIL without $2: the check is not in the source as written here"; cp $T/keep $SYS/$3; return; }
import sys
p,a,b=sys.argv[1:];s=open(p).read()
if s.count(a)!=1: sys.exit(1)
open(p,'w').write(s.replace(a,b))
P
		build $T/m && { B=$T/m; cases; }; cp $T/keep $SYS/$3; M=; N=$((N+1)); g=; for c in $1; do hs "$BAD" " $c " && g=1; done
		if [ "$g" = 1 ]; then echo "PASS without $2: case$BAD fails"; else echo "FAIL without $2: case $1 should fail; failing:$BAD"; F=$((F+1)); fi; }
	U=rudolfd-fsuser.inc; X=rudolfd-trash.inc
	[ -n "$FSH_NOMUT" ] || mut "7" "the names that stay secret anywhere" $U 'if (fsu_secret_name(p + bl) || (x->home' 'if ((x->home'
	[ -n "$FSH_NOMUT" ] || mut "3 4" "the deny list by name and by inode" $U '".config/gh", ' ''
	[ -n "$FSH_NOMUT" ] || mut "15 17" "the Trash closed as a folder" $U ' || (x->home && fsu_under(p + bl + 1, FSU_TRASH))) return FSU_NO;' ') return FSU_NO;'
	[ -n "$FSH_NOMUT" ] || mut "5" "the folders above a secret (move)" $U 'if (fsu_hid_is(f[i])) why = fsu_hid_why(f[i]);' 'if (i && fsu_hid_is(f[i])) why = fsu_hid_why(f[i]);'
	[ -n "$FSH_NOMUT" ] || mut "7" "the same for the new name" $U 'if (fsu_hid_is(f[i])) why = fsu_hid_why(f[i]);' 'if (!i && fsu_hid_is(f[i])) why = fsu_hid_why(f[i]);'
	[ -n "$FSH_NOMUT" ] || mut "6 7" "the folders above a secret (Trash)" $X 'if ((hid = fsu_hid_is(f)) && (hw = fsu_hid_why(f)))' 'if ((hid = fsu_hid_is(f)) && 0 && (hw = fsu_hid_why(f)))'
	[ -n "$FSH_NOMUT" ] || mut "8" "the look through a folder (move)" $U 'else if ((why = fsu_hid_in(d[0], n[0], &st)))' 'else if (0)'
	[ -n "$FSH_NOMUT" ] || mut "8" "the look through a folder (Trash)" $X 'const char *hw = hid ? fsu_hid_in(pd, name, &st) : NULL;' 'const char *hw = NULL;'
	[ -n "$FSH_NOMUT" ] || mut "16" "the look through a folder (put back)" $X 'const char *hw = hid ? fsu_hid_in(t->ffd, name, &st) : NULL;' 'const char *hw = NULL;'
	[ -n "$FSH_NOMUT" ] || mut "9" "the look by inode" $U 'look = fsu_D[i].i == e->d_ino;' 'look = 0;'
	[ -n "$FSH_NOMUT" ] || mut "10" "a part not looked at counted as a refusal" $U 'if (!x) { if (d >= 0) close(d); return 2; }' 'if (!x) { if (d >= 0) close(d); return 0; }'
	[ -n "$FSH_NOMUT" ] || mut "7" "the path as it really is" $U 'snprintf(f[i], sizeof f[i], "%s/%s", c[i], n[i]); }' 'snprintf(f[i], sizeof f[i], "%s", a[i]); }'
	[ -n "$FSH_NOMUT" ] || mut "18" "the folder that holds a place" $U 'if (fsu_under(fsu.r[i].p, c)) return "Wine' 'if (0) return "Wine'
	[ -n "$FSH_NOMUT" ] || mut "18" "Recovered files" $U 'if (fsu_under(l, REC_DIR)) return' 'if (0) return'
	[ -n "$FSH_NOMUT" ] || mut "19" "the requests hid=1 is for" $U '&& (!strcmp(op, "move") || !strcmp(op, "trash") ||' '&& (1 || !strcmp(op, "trash") ||'
	[ -n "$FSH_NOMUT" ] || mut "21" "the home alone" $U 'if (fsu_hid && x->home && x->lvl == FSU_RW) return FSU_RW;' 'if (fsu_hid && x->lvl == FSU_RW) return FSU_RW;'
	# (25 has to win a race once the check is out, and does not always on a slow computer; 36 makes the same change at the very moment)
	[ -n "$FSH_NOMUT" ] || mut "25 36" "the look at what was moved" $U 's2.st_dev != st.st_dev || s2.st_ino != st.st_ino) { dl_renameat' '0) { dl_renameat'
	[ -n "$FSH_NOMUT" ] || mut "36" "the look that what is looked through is what was found" $U 'if (want && (st.st_dev' 'if (0 && (st.st_dev'
	[ -n "$FSH_NOMUT" ] || mut "36" "the look at what went to the Trash" $X 'if (hid && (fstatat(t.ffd, tn, &s2' 'if (0 && (fstatat(t.ffd, tn, &s2'
	[ -n "$FSH_NOMUT" ] || mut "37" "the record of what could not go back" $X 'if (!dl_renameat(t.ffd, tn, pd, name) || errno == ENOENT) unlinkat' 'dl_renameat(t.ffd, tn, pd, name); unlinkat'
	[ -n "$FSH_NOMUT" ] || mut "36" "the look at what was put back" $X 'if (hid && (fstatat(pd, nm, &s2' 'if (0 && (fstatat(pd, nm, &s2'
	[ -n "$FSH_NOMUT" ] || mut "28" "the secret names in a search" rudolfd.c 'fsu_never(&st) || (fsu_all && fsu_level(fp) < FSU_RO)) continue;
				if (n >= 1000)' 'fsu_never(&st)) continue;
				if (n >= 1000)'
	[ -n "$FSH_NOMUT" ] || mut "34" "the look at the file a link leads to" rudolfd.c '|| fsu_never(&st))) to[0] = '"'!'" ')) to[0] = '"'!'"
	[ -n "$FSH_NOMUT" ] || mut "35" "where a link leads, for all=1 alone" rudolfd.c 'if (fsu_all && !lstat(fp, &ln)' 'if (!lstat(fp, &ln)'
	[ -n "$FSH_NOMUT" ] || mut "29" "the home alone in a search" $U '&& !strcmp(op, "search")) fsu_all = 1; }' '&& !strcmp(op, "search")) { fsu_all = fsu_disk = 1; fsu_add(PERSIST, FSU_RO, 0, 2); fsu_add("/persist", FSU_RO, 0, 2); } }'
	[ -n "$FSH_NOMUT" ] || mut "1 2 19" "hid=1 asked for" $U 'fsu_hid = fsu.kind == 1 && h && !strcmp(h, "1") &&' 'fsu_hid = fsu.kind == 1 &&'
fi
if [ -z "$FSH_CASES$FSH_NOMUT" ]; then   # (and the random requests find a hole when there is one)
	sed -i 's|".config/gh", ||' $SYS/rudolfd-fsuser.inc; build $T/m && B=$T/m && fuzz
	N=$((N+1)); if hs "$bad" 'config/gh'; then echo "PASS with .config/gh taken off the deny list, the random requests move it"; else echo "FAIL with .config/gh taken off the deny list, the random requests should move it"; F=$((F+1)); fi
fi
umount $H $H2 2>/dev/null; rm -rf $T; [ -z "$MKP" ] || rmdir /persist 2>/dev/null; echo "$((N-F))/$N passed"; [ $F = 0 ]
